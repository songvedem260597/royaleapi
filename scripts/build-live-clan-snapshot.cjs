'use strict';

// Build a verified WinterTime live clan snapshot (schemaVersion 2.3) directly
// from WarStats mirrored Clash Royale Official API (/api/clan/GYQJL9GV) when
// RoyaleTrack CSV is unavailable or rate-limited (HTTP 503 / 403).

const fs = require('node:fs');
const path = require('node:path');

const MONTH_BASE = { year: 2026, month: 9, season: 137 }; // October 2026 (UTC, 0-based month)
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const CLOSE_HOUR_UTC = 10;
const VALID_TAG_RE = /^#[0289PYLQGRJCUV]{3,12}$/;

const HISTORICAL_WAR_SEASONS = [
  { season: '137-4', date: '2026-11-02', rank: 1, clanFame: 60500, clanDecks: 355 },
  { season: '137-3', date: '2026-10-26', rank: 1, clanFame: 10000, clanDecks: 416 },
  { season: '137-2', date: '2026-10-19', rank: 1, clanFame: 10000, clanDecks: 427 },
  { season: '137-1', date: '2026-10-12', rank: 1, clanFame: 10000, clanDecks: 415 },
  { season: '136-4', date: '2026-10-05', rank: 1, clanFame: 53600, clanDecks: 328 },
  { season: '136-3', date: '2026-09-28', rank: 2, clanFame: 9971, clanDecks: 258 },
  { season: '136-2', date: '2026-09-21', rank: 1, clanFame: 9348, clanDecks: 215 },
  { season: '136-1', date: '2026-09-14', rank: 1, clanFame: 10000, clanDecks: 208 },
  { season: '135-5', date: '2026-09-07', rank: 2, clanFame: 26850, clanDecks: 165 },
  { season: '135-4', date: '2026-08-31', rank: 2, clanFame: 7704, clanDecks: 188 }
];

function firstMondayUtc(year, month) {
  const d = new Date(Date.UTC(year, month, 1));
  return Date.UTC(year, month, 1 + ((8 - d.getUTCDay()) % 7));
}

function lastCompletedMondayUtc(now) {
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Invalid war calendar timestamp');
  const monday = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() - ((date.getUTCDay() + 6) % 7),
    CLOSE_HOUR_UTC
  );
  return monday <= date.getTime() ? monday : monday - WEEK_MS;
}

function seasonForClose(closedAt) {
  const date = new Date(closedAt);
  let year = date.getUTCFullYear();
  let month = date.getUTCMonth();
  let first = firstMondayUtc(year, month);
  if (closedAt - first < WEEK_MS) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
    first = firstMondayUtc(year, month);
  }
  const season = MONTH_BASE.season + (year - MONTH_BASE.year) * 12 + month - MONTH_BASE.month;
  const section = Math.round((closedAt - first) / WEEK_MS);
  return `${season}-${section}`;
}

function buildWarSeasonsMeta({ now = new Date(), count = 10, historicalSeasons = HISTORICAL_WAR_SEASONS } = {}) {
  const last = lastCompletedMondayUtc(now);
  const historyByDate = new Map(
    historicalSeasons
      .filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date))
      .map(x => [x.date, x])
  );
  return Array.from({ length: count }, (_, i) => {
    const completed = last - i * WEEK_MS;
    const date = new Date(completed).toISOString().slice(0, 10);
    const season = seasonForClose(completed);
    const historical = historyByDate.get(date);
    return {
      season,
      date,
      rank: null,
      clanFame: null,
      clanDecks: null,
      calendarDerived: true,
      aggregatesVerified: false,
      legacyAggregates:
        historical && historical.season === season
          ? {
              rank: historical.rank,
              clanFame: historical.clanFame,
              clanDecks: historical.clanDecks,
              source: 'legacy-unverified'
            }
          : null
    };
  });
}

function parseApiTimestampMs(value) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(?:\.\d{1,3})?Z$/.exec(String(value || ''));
  if (!m) return null;
  const ts = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isFinite(ts) ? ts : null;
}

function extractVerifiedEntries(payload, cleanTagWithHash) {
  const riverRaceLog = payload?.riverRaceLog;
  const meta = payload?.meta;
  if (meta?.source !== 'official-api' || !Array.isArray(riverRaceLog?.items)) return null;
  return riverRaceLog.items.flatMap(item => {
    if (
      !Number.isInteger(item.seasonId) ||
      !Number.isInteger(item.sectionIndex) ||
      !Array.isArray(item.standings) ||
      !/^\d{8}T\d{6}/.test(String(item.createdDate || ''))
    ) {
      return [];
    }
    const entry = item.standings.find(s => String(s?.clan?.tag || '').toUpperCase() === cleanTagWithHash);
    if (!entry || !Number.isInteger(entry.rank) || entry.rank < 1 || entry.rank > 5) return [];
    const clan = entry.clan || {};
    const date = `${item.createdDate.slice(0, 4)}-${item.createdDate.slice(4, 6)}-${item.createdDate.slice(6, 8)}`;
    const participants = Array.isArray(clan.participants) ? clan.participants : null;
    const memberContributions =
      participants
        ?.map(p => ({
          tag: typeof p.tag === 'string' ? p.tag.toUpperCase() : null,
          fame: Number.isFinite(p.fame) && p.fame >= 0 ? p.fame : null,
          repair: Number.isFinite(p.repairPoints) ? p.repairPoints : null,
          boatAttacks: Number.isFinite(p.boatAttacks) ? p.boatAttacks : null,
          decks: Number.isFinite(p.decksUsed) && p.decksUsed >= 0 ? p.decksUsed : null
        }))
        .filter(p => p.tag && VALID_TAG_RE.test(p.tag)) ?? [];
    const playedDecks =
      participants && participants.every(p => Number.isFinite(p.decksUsed))
        ? participants.reduce((sum, p) => sum + p.decksUsed, 0)
        : null;
    const participantFame =
      participants?.length > 0 && participants.every(p => Number.isFinite(p.fame) && p.fame >= 0)
        ? participants.reduce((sum, p) => sum + p.fame, 0)
        : null;
    return [
      {
        season: `${item.seasonId}-${item.sectionIndex + 1}`,
        date,
        rank: entry.rank,
        clanFame: Number.isFinite(clan.fame) ? clan.fame : null,
        clanMedals: participantFame,
        clanMedalsVerified: participantFame != null,
        clanDecks: playedDecks,
        memberContributions,
        participants: participants?.length ?? null,
        trophyChange: Number.isFinite(entry.trophyChange) ? entry.trophyChange : null,
        warTrophiesAtRace: Number.isFinite(clan.clanScore) ? clan.clanScore : null,
        repairPoints: Number.isFinite(clan.repairPoints) ? clan.repairPoints : null,
        source: 'WarStats official-api cache',
        observedAt: meta.refreshedAt || null
      }
    ];
  });
}

function mergeVerifiedWarResults(calendarWeeks, entries) {
  const map = new Map((entries || []).map(e => [`${e.season}:${e.date}`, e]));
  return calendarWeeks.map(week => {
    const match = map.get(`${week.season}:${week.date}`);
    if (!match) {
      return {
        ...week,
        rank: null,
        clanFame: null,
        clanMedals: null,
        clanMedalsVerified: false,
        clanDecks: null,
        aggregatesVerified: false,
        warResultSource: 'unavailable'
      };
    }
    return {
      ...week,
      rank: match.rank,
      clanFame: match.clanFame,
      clanMedals: match.clanMedals,
      clanMedalsVerified: match.clanMedalsVerified,
      clanDecks: match.clanDecks,
      warParticipants: match.participants,
      trophyChange: match.trophyChange,
      warTrophiesAtRace: match.warTrophiesAtRace,
      repairPoints: match.repairPoints,
      aggregatesVerified: true,
      warResultSource: match.source,
      warResultObservedAt: match.observedAt
    };
  });
}

function buildVerifiedPlayerWars(weeks, entries, playerTag, clanName) {
  const cleanTag = '#' + String(playerTag || '').replace(/^#/, '').toUpperCase();
  const officialByWeek = new Map((entries || []).map(e => [`${e.season}:${e.date}`, e]));
  const history = weeks.map(week => {
    const official = officialByWeek.get(`${week.season}:${week.date}`);
    const p = official?.memberContributions?.find(x => x.tag === cleanTag);
    const decks = p?.decks ?? null;
    const fame = p?.fame ?? null;
    const repair = p?.repair ?? null;
    return {
      season: week.season,
      date: week.date,
      rank: week.aggregatesVerified === true ? week.rank : null,
      clan: clanName,
      decks,
      fame,
      repair,
      boatAttacks: p?.boatAttacks ?? null,
      total: fame == null ? null : fame + (repair ?? 0),
      fameVerified: fame != null,
      decksVerified: p?.decks != null,
      recordedInWarLog: Boolean(p),
      warLogAvailable: Boolean(official?.memberContributions),
      source: p ? 'WarStats mirrored official API participant' : 'unavailable',
      movingAvg: null
    };
  });
  return {
    history,
    verifiedDeckHistory: history.map(h => (h.decksVerified ? h.decks : null)),
    verifiedFameHistory: history.map(h => (h.fameVerified ? h.fame : null)),
    recordedWeeks: history.filter(h => h.recordedInWarLog).length,
    officialCoverage: history.filter(h => h.warLogAvailable).length
  };
}

function loadBundledTopMetaDecks() {
  try {
    const file = path.join(__dirname, '..', 'wintertime-data.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(data?.topMetaDecks) && data.topMetaDecks.length) {
      return data.topMetaDecks;
    }
  } catch {}
  return [];
}

function buildLiveClanPayloadFromWarStats(apiPayload, {
  cleanTag = 'GYQJL9GV',
  now = new Date(),
  topMetaDecks = null,
  existingSnapshots = []
} = {}) {
  const tagWithHash = '#' + String(cleanTag || 'GYQJL9GV').replace(/^#/, '').toUpperCase();
  const clan = apiPayload?.clan;
  if (
    apiPayload?.meta?.source !== 'official-api' ||
    String(clan?.tag || '').toUpperCase() !== tagWithHash ||
    !Array.isArray(clan?.memberList) ||
    !clan.memberList.length
  ) {
    throw new Error('Invalid WarStats clan API payload');
  }
  const entries = extractVerifiedEntries(apiPayload, tagWithHash);
  if (!entries || !entries.length) {
    throw new Error('Missing verified WarStats riverRaceLog entries');
  }
  const nowDate = now instanceof Date ? now : new Date(now);
  const warSeasonsMeta = mergeVerifiedWarResults(
    buildWarSeasonsMeta({ now: nowDate }),
    entries
  );
  const clanName = tagWithHash === '#GYQJL9GV' ? 'WinterTime' : (clan.name || tagWithHash);
  const refMs = Date.parse(apiPayload?.meta?.refreshedAt || '') || nowDate.getTime();
  const currentRaceClan =
    String(apiPayload?.currentRiverRace?.clan?.tag || '').toUpperCase() === tagWithHash
      ? apiPayload.currentRiverRace.clan
      : null;
  const hasCurrentParticipants = Array.isArray(currentRaceClan?.participants);
  const currentDecksByTag = new Map();
  if (hasCurrentParticipants) {
    for (const p of currentRaceClan.participants) {
      const pTag = typeof p?.tag === 'string' ? p.tag.toUpperCase() : '';
      if (VALID_TAG_RE.test(pTag) && Number.isFinite(p.decksUsed) && p.decksUsed >= 0) {
        currentDecksByTag.set(pTag, p.decksUsed);
      }
    }
  }

  const members = clan.memberList.map(raw => {
    const name = String(raw?.name || '').trim();
    const tag = '#' + String(raw?.tag || '').trim().replace(/^#/, '').toUpperCase();
    const rawRole = String(raw?.role || 'member');
    const role = rawRole === 'leader' ? 'leader' : rawRole === 'coLeader' ? 'coLeader' : rawRole === 'elder' ? 'elder' : 'member';
    const roleLabel = role === 'leader' ? 'Thủ lĩnh' : role === 'coLeader' ? 'Phó thủ lĩnh' : role === 'elder' ? 'Trưởng lão' : 'Thành viên';
    const seenMs = parseApiTimestampMs(raw?.lastSeen);
    const daysOffline = seenMs != null ? Math.max(0, Math.floor((refMs - seenMs) / DAY_MS)) : 0;
    const donations = Number.isFinite(Number(raw?.donations)) ? Number(raw.donations) : 0;
    const donationsReceived = Number.isFinite(Number(raw?.donationsReceived)) ? Number(raw.donationsReceived) : 0;
    const trophies = Number.isFinite(Number(raw?.trophies)) ? Number(raw.trophies) : 0;
    const decksThisWeek = currentDecksByTag.has(tag) ? currentDecksByTag.get(tag) : (hasCurrentParticipants ? 0 : null);
    const playerWar = buildVerifiedPlayerWars(warSeasonsMeta, entries, tag, clanName);
    const verifiedDecks = playerWar.verifiedDeckHistory.filter(d => Number.isFinite(d));
    const verifiedFame = playerWar.verifiedFameHistory.filter(f => Number.isFinite(f));
    const warParticipation = verifiedDecks.length
      ? Math.round((verifiedDecks.reduce((sum, d) => sum + d, 0) / (verifiedDecks.length * 16)) * 100)
      : null;
    const warFame = verifiedFame.length
      ? Math.round(verifiedFame.reduce((sum, f) => sum + f, 0) / verifiedFame.length)
      : null;
    const trackerStatus = playerWar.recordedWeeks === 0
      ? 'Mới vào'
      : warParticipation >= 75
        ? 'Đáng tin'
        : warParticipation >= 35
          ? 'Cần theo dõi'
          : 'Bỏ war';

    return {
      name,
      tag,
      role,
      roleLabel,
      trackerStatus,
      trophies,
      daysOffline,
      donations,
      donationsReceived,
      warParticipation,
      warFame,
      decksThisWeek,
      warDecksHistory: playerWar.verifiedDeckHistory,
      warDecksVerifiedHistory: playerWar.verifiedDeckHistory,
      warFameVerifiedHistory: playerWar.verifiedFameHistory,
      verifiedWarWeeks: playerWar.recordedWeeks,
      warLogCoverage: playerWar.officialCoverage,
      recentWars: verifiedDecks.slice(0, 5).map(x => `${x}/16`),
      cw2History: playerWar.history
    };
  });

  const clanScore = Number.isFinite(clan.clanScore) ? clan.clanScore : null;
  const clanWarTrophies = Number.isFinite(clan.clanWarTrophies) ? clan.clanWarTrophies : null;
  const knownWarFame = members.map(m => m.warFame).filter(Number.isFinite);
  const avgWarFame = knownWarFame.length
    ? Math.round(knownWarFame.reduce((s, n) => s + n, 0) / knownWarFame.length)
    : null;
  const todayKey = nowDate.toISOString().slice(0, 10);
  const snapshots = [
    ...(Array.isArray(existingSnapshots) ? existingSnapshots : []).filter(s => s && s.date !== todayKey),
    {
      date: todayKey,
      season: warSeasonsMeta[0]?.season ?? null,
      membersCount: members.length,
      clanScore,
      clanWarTrophies,
      avgWarFame
    }
  ].slice(-90);

  return {
    ok: true,
    schemaVersion: '2.3',
    source: 'WarStats mirrored Clash Royale API (Clan + Current River Race + River Race Log)',
    warHistoryQuality: {
      dates: 'official-race-log-when-available; calendar-fallback',
      fame: 'individual-partial-verified',
      clanFame: 'boat-progress-capped-in-normal-weeks',
      clanMedals: 'sum-of-official-participant-fame',
      aggregates: 'verified-per-race',
      latestCompletedWeek: warSeasonsMeta[0]?.date || null
    },
    warLogSource: 'WarStats mirrored Clash Royale API',
    warLogRefreshedAt: apiPayload.meta.refreshedAt || null,
    warLogStale: false,
    fieldSources: {
      members: 'WarStats mirrored official Clan API',
      clanScore: 'WarStats mirrored official Clan API',
      clanWarTrophies: 'WarStats mirrored official Clan API',
      historicalFame: 'individual Fame + decks matched by tag and completed race date (WarStats official-api mirror); missing is unknown',
      ranking: 'WarStats mirrored official River Race Log',
      metaDecks: 'bundled RoyaleTrack Meta snapshot',
      requiredTrophies: 'WarStats mirrored official Clan API',
      description: 'WarStats mirrored official Clan API'
    },
    updatedAt: nowDate.toISOString(),
    tag: tagWithHash,
    name: clanName,
    description: typeof clan.description === 'string' ? clan.description : '',
    clanScore,
    clanWarTrophies,
    requiredTrophies: Number.isFinite(clan.requiredTrophies) ? clan.requiredTrophies : 10000,
    membersCount: members.length,
    warSeasonsMeta,
    topMetaDecks: Array.isArray(topMetaDecks) ? topMetaDecks : loadBundledTopMetaDecks(),
    snapshots,
    members,
    memberList: members
  };
}

async function fetchLiveClanSnapshot({ cleanTag = 'GYQJL9GV', existingSnapshots = [] } = {}) {
  const tagNoHash = String(cleanTag || 'GYQJL9GV').replace(/^#/, '').toUpperCase();
  const response = await fetch(`https://www.warstats.info/api/clan/${encodeURIComponent(tagNoHash)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(15_000),
    redirect: 'error'
  });
  if (!response.ok) throw new Error(`WarStats clan API HTTP ${response.status}`);
  const apiPayload = await response.json();
  return buildLiveClanPayloadFromWarStats(apiPayload, { cleanTag: tagNoHash, existingSnapshots });
}

module.exports = {
  buildWarSeasonsMeta,
  buildLiveClanPayloadFromWarStats,
  fetchLiveClanSnapshot
};

if (require.main === module) {
  let prevSnapshots = [];
  const prevIdx = process.argv.indexOf('--previous-live');
  if (prevIdx >= 0 && process.argv[prevIdx + 1]) {
    try {
      const prev = JSON.parse(fs.readFileSync(process.argv[prevIdx + 1], 'utf8'));
      if (Array.isArray(prev?.snapshots)) prevSnapshots = prev.snapshots;
    } catch {}
  }
  fetchLiveClanSnapshot({ existingSnapshots: prevSnapshots })
    .then(payload => {
      process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    })
    .catch(err => {
      console.error(err?.message || err);
      process.exitCode = 1;
    });
}
