'use strict';

// Read-only collector. Never execute site scripts or infer zero Decks from absence.
const fs = require('node:fs');
const { evaluate, isNewJoin } = require('../war-member-evaluation.js');
const { fetchLiveClanSnapshot } = require('./build-live-clan-snapshot.cjs');
const CURRENT = '#GYQJL9GV';
const DAY = 86_400_000;
const TAG = /^#[0289PYLQGRJCUV]{3,12}$/;
const SOURCE = 'WarStats mirrored Clash Royale API';

function readRsc(html) {
  return [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g)]
    .map(match => { try { return JSON.parse(match[1]); } catch { return ''; } }).join('');
}

function valueAfter(s, key, offset = 0) {
  const needle = JSON.stringify(key) + ':';
  const idx = s.indexOf(needle, offset);
  if (idx < 0) return null;
  let start = idx + needle.length;
  while (/\s/.test(s[start] || 'x')) start++;
  const open = s[start];
  if (open !== '{' && open !== '[') return null;
  const close = open === '{' ? '}' : ']';
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) {
      try { return JSON.parse(s.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

function apiTime(value) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(?:\.\d{1,3})?Z$/.exec(value || '');
  if (!m) return null;
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isFinite(t) ? t : null;
}

function findPriorClan(battles, memberTag, currentTag = CURRENT) {
  const own = [...new Map((Array.isArray(battles) ? battles : []).flatMap(b => {
    const row = b?.team?.find?.(player => player.tag === memberTag);
    const at = apiTime(b?.battleTime);
    return row && at != null ? [[at + ':' + (row.clan?.tag || ''), { at, clan: row.clan || null }]] : [];
  })).values()].sort((a, b) => a.at - b.at);
  let index = own.length - 1;
  while (index >= 0 && own[index].clan?.tag === currentTag) index--;
  const last = own[index], joined = own[index + 1];
  if (!last || !joined || !TAG.test(last.clan?.tag) || last.clan.tag === currentTag || last.at >= joined.at) return null;
  const oldTag = last.clan.tag;
  while (index > 0 && own[index - 1].clan?.tag === oldTag) index--;
  return {
    clanTag: oldTag,
    clanName: String(last.clan.name || oldTag).slice(0, 64),
    firstObservedInPriorAt: new Date(own[index].at).toISOString(),
    lastObservedInPriorAt: new Date(last.at).toISOString(),
    firstObservedInCurrentAt: new Date(joined.at).toISOString()
  };
}

function recentPriorRaces(stream, membership, memberTag) {
  const log = valueAfter(stream, 'riverRaceLog');
  const meta = valueAfter(stream, 'meta', stream.indexOf('"riverRaceLog":'));
  if (meta?.source !== 'official-api' || !Array.isArray(log?.items)) return [];
  const bounds = Date.parse(membership.lastObservedInPriorAt);
  const firstCurrent = Date.parse(membership.firstObservedInCurrentAt);
  if (!Number.isFinite(bounds) || !Number.isFinite(firstCurrent)) return [];
  const rows = log.items.flatMap(item => {
    const endedAt = apiTime(item?.createdDate);
    if (endedAt == null || endedAt >= firstCurrent || !Number.isInteger(item.seasonId) || !Number.isInteger(item.sectionIndex)) return [];
    // Keep a gap/absent participant in the two most recent weeks. Do not search further back for zeroes.
    const clan = item.standings?.find?.(place => place.clan?.tag === membership.clanTag)?.clan;
    const players = (Array.isArray(clan?.participants) ? clan.participants : []).filter(p => p.tag === memberTag);
    const decks = players.length === 1 && Number.isInteger(players[0].decksUsed) && players[0].decksUsed >= 0 ? players[0].decksUsed : null;
    return [{ season: `${item.seasonId}-${item.sectionIndex + 1}`, endedAt: new Date(endedAt).toISOString(),
      decks, recordedInWarLog: players.length === 1, decksVerified: decks != null }];
  }).sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
  return rows.slice(0, 2);
}

async function fetchChecked(url, json = false) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: 'error' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return json ? response.json() : response.text();
}

function isReusableVerifiedRecord(entry, memberTag, currentTag, nowMs) {
  if (!entry || entry.memberTag !== memberTag || entry.currentClanTag !== currentTag) return false;
  if (!TAG.test(entry.clanTag) || entry.clanTag === currentTag || entry.source !== SOURCE) return false;
  const joined = Date.parse(entry.firstObservedInCurrentAt);
  const checked = Date.parse(entry.checkedAt);
  if (!Number.isFinite(joined) || !Number.isFinite(checked)) return false;
  if (checked > nowMs + 300_000 || nowMs - checked > 14 * DAY || nowMs - joined > 14 * DAY) return false;
  return Array.isArray(entry.wars) && entry.wars.length > 0;
}

function mergePreviousAudit(freshMembers, previousAudit, checkedAt, currentTag = CURRENT) {
  const nowMs = Date.parse(checkedAt);
  const prevMap = previousAudit?.version === 1 && previousAudit.members && typeof previousAudit.members === 'object'
    ? previousAudit.members : {};
  const merged = {};
  for (const [tag, record] of Object.entries(freshMembers || {})) {
    const hasFreshVerified = TAG.test(record?.clanTag) && Array.isArray(record?.wars) && record.wars.length > 0;
    const prev = Object.hasOwn(prevMap, tag) ? prevMap[tag] : null;
    if (!hasFreshVerified && Number.isFinite(nowMs) && isReusableVerifiedRecord(prev, tag, currentTag, nowMs)) {
      merged[tag] = prev;
    } else {
      merged[tag] = record;
    }
  }
  return merged;
}

function findPriorClanFromClansnitch(payload, currentTag = CURRENT) {
  const list = Array.isArray(payload?.clans) ? payload.clans : [];
  for (const item of list) {
    const clanTag = item?.clan?.tag;
    const lastAt = Date.parse(item?.lastBattleAt);
    if (!TAG.test(clanTag) || clanTag === currentTag || !Number.isFinite(lastAt)) continue;
    const wars = Array.isArray(item?.history?.wars) ? item.history.wars : [];
    const confirmedStarts = wars
      .filter(w => w && w.listed === true && typeof w.start === 'string' && Number.isFinite(Date.parse(w.start)))
      .map(w => Date.parse(w.start));
    if (!confirmedStarts.length) continue;
    return {
      clanTag,
      clanName: String(item.clan.name || clanTag).slice(0, 64),
      firstObservedInPriorAt: new Date(Math.min(...confirmedStarts)).toISOString(),
      lastObservedInPriorAt: new Date(lastAt).toISOString(),
      firstObservedInCurrentAt: null
    };
  }
  return null;
}

function earliestBattleInCurrent(battles, memberTag, currentTag = CURRENT) {
  const times = (Array.isArray(battles) ? battles : []).flatMap(b => {
    const row = b?.team?.find?.(player => player.tag === memberTag);
    const at = apiTime(b?.battleTime);
    return row?.clan?.tag === currentTag && at != null ? [at] : [];
  });
  return times.length ? new Date(Math.min(...times)).toISOString() : null;
}

async function fetchPlayerBattlelog(tagNoHash) {
  try {
    const data = await fetchChecked(`https://www.warstats.info/api/player/${tagNoHash}`, true);
    if (Array.isArray(data?.battlelog)) return data.battlelog;
  } catch {}
  const profile = readRsc(await fetchChecked(`https://www.warstats.info/player/${tagNoHash}`));
  return valueAfter(profile, 'battlelog');
}

function parsePreviousArg(argv) {
  const idx = argv.indexOf('--previous');
  if (idx < 0 || !argv[idx + 1]) return null;
  try {
    return JSON.parse(fs.readFileSync(argv[idx + 1], 'utf8'));
  } catch {
    return null;
  }
}

async function fetchLiveRosterWithFallback() {
  try {
    const live = await fetchChecked('https://codexpro.muatenmien.store/api/royale-proxy/clans/%23GYQJL9GV', true);
    validateRoster(live);
    return live;
  } catch {
    const fallback = await fetchLiveClanSnapshot();
    validateRoster(fallback);
    return fallback;
  }
}

async function main() {
  const previousAudit = parsePreviousArg(process.argv.slice(2));
  const live = await fetchLiveRosterWithFallback();
  validateRoster(live);
  const checkedAt = new Date().toISOString();
  const clanSources = new Map();
  const members = {};
  for (const member of live.members.filter(m => TAG.test(m.tag) && isNewJoin(m) && evaluate(m).status === 'unknown')) {
    const record = { memberTag: member.tag, currentClanTag: CURRENT, checkedAt };
    try {
      const log = await fetchPlayerBattlelog(member.tag.slice(1));
      let membership = findPriorClan(log, member.tag);
      if (!membership) {
        try {
          const snitch = await fetchChecked(
            `https://clansnitch.com/api/earlier-clans?player=${encodeURIComponent(member.tag)}&clan=${encodeURIComponent(CURRENT)}`,
            true
          );
          const fallback = findPriorClanFromClansnitch(snitch, CURRENT);
          const joinedAt = earliestBattleInCurrent(log, member.tag, CURRENT);
          if (fallback && joinedAt && Date.parse(fallback.lastObservedInPriorAt) < Date.parse(joinedAt)) {
            membership = { ...fallback, firstObservedInCurrentAt: joinedAt };
          }
        } catch {}
      }
      if (!membership) { members[member.tag] = { ...record, result: 'prior-clan-unverified' }; continue; }
      if (Date.parse(checkedAt) - Date.parse(membership.firstObservedInCurrentAt) > 14 * DAY) {
        members[member.tag] = { ...record, result: 'prior-clan-unverified' }; continue;
      }
      const { clanTag } = membership;
      if (!clanSources.has(clanTag)) clanSources.set(clanTag, readRsc(await fetchChecked(`https://www.warstats.info/clan/${clanTag.slice(1)}`)));
      members[member.tag] = { ...record, ...membership, source: SOURCE,
        wars: recentPriorRaces(clanSources.get(clanTag), membership, member.tag) };
    } catch {
      members[member.tag] = { ...record, result: 'source-unavailable' };
    }
  }
  const mergedMembers = mergePreviousAudit(members, previousAudit, checkedAt, CURRENT);
  const records = Object.values(mergedMembers);
  if (records.length && records.every(m => m.result === 'source-unavailable')) {
    throw new Error('WarStats is unavailable for all candidates; leaving the previous audit in place');
  }
  console.log(JSON.stringify({ version: 1, checkedAt, members: mergedMembers }, null, 2));
}

function validateRoster(live, now = Date.now()) {
  if (live?.tag !== CURRENT || !Array.isArray(live.members) || !live.members.length || live.members.length > 50) {
    throw new Error('Unexpected roster response');
  }
  const recorded = Date.parse(live.updatedAt);
  if (!Number.isFinite(recorded) || recorded > now + 300_000 || now - recorded > 6 * 3_600_000) {
    throw new Error('Roster is stale; leaving the previous audit in place');
  }
}

module.exports = {
  readRsc, valueAfter, findPriorClan, recentPriorRaces, validateRoster,
  mergePreviousAudit, findPriorClanFromClansnitch, earliestBattleInCurrent,
  fetchLiveRosterWithFallback
};
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
