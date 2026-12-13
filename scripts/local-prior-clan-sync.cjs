'use strict';

// Local Windows background sync for WinterTime prior-clan War audits.
// Strict rule: NEVER launches Chrome or opens any visible browser window.
// Only borrows an ALREADY-RUNNING Chrome profile via CodexPro local MCP bridge
// when there is an unresolved newcomer whose 30-battle API log rolled over.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { evaluate, isNewJoin } = require('../war-member-evaluation.js');
const {
  readRsc,
  valueAfter,
  findPriorClan,
  recentPriorRaces,
  validateRoster,
  mergePreviousAudit,
  findPriorClanFromClansnitch,
  earliestBattleInCurrent,
  fetchLiveRosterWithFallback
} = require('./audit-prior-clan-war.cjs');
const { fetchLiveClanSnapshot } = require('./build-live-clan-snapshot.cjs');

const CURRENT = '#GYQJL9GV';
const REPO = 'songvedem260597/royaleapi';
const AUDIT_BRANCH = 'war-audit-data';
const AUDIT_FILE = 'prior-clan-war-data.json';
const LIVE_CLAN_FILE = 'live-clan-data.json';
const DAY = 86_400_000;
const TAG = /^#[0289PYLQGRJCUV]{3,12}$/;
const SOURCE = 'WarStats mirrored Clash Royale API';
const DEFAULT_PROFILE_ID = process.env.WINTERTIME_CHROME_PROFILE_ID || '2e7989b1-1d47-4f14-a389-7a29d44e6f7f';
const LOG_PATH = path.join(os.homedir(), '.codexpro', 'wintertime-prior-clan-sync.log');

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    fs.appendFileSync(LOG_PATH, line, 'utf8');
  } catch {}
  if (process.argv.includes('--verbose') || process.argv.includes('--dry-run')) {
    process.stderr.write(line);
  }
}

async function fetchChecked(url, json = false, timeoutMs = 12_000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return json ? response.json() : response.text();
}

function apiTime(value) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(?:\.\d{1,3})?Z$/.exec(value || '');
  if (!m) return null;
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isFinite(t) ? t : null;
}

function normalizeTag(raw) {
  const clean = '#' + String(raw || '').trim().replace(/^#/, '').toUpperCase();
  return TAG.test(clean) ? clean : null;
}

function discoverCodexProLocalBridge() {
  const home = os.homedir();
  const tokenPath = path.join(home, '.codexpro', 'http-token');
  if (!fs.existsSync(tokenPath)) return null;
  const token = fs.readFileSync(tokenPath, 'utf8').trim();
  if (!token) return null;

  const runtimeDir = path.join(home, '.codexpro', 'runtime');
  const candidates = [];
  if (fs.existsSync(runtimeDir)) {
    for (const name of fs.readdirSync(runtimeDir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const data = JSON.parse(fs.readFileSync(path.join(runtimeDir, name), 'utf8'));
        if (typeof data?.localBase === 'string' && /^http:\/\/127\.0\.0\.1:\d+$/.test(data.localBase)) {
          candidates.push({
            base: data.localBase,
            updatedAt: Date.parse(data.updatedAt) || 0
          });
        }
      } catch {}
    }
  }
  candidates.sort((a, b) => b.updatedAt - a.updatedAt);
  const bases = [...new Set([...candidates.map(c => c.base), 'http://127.0.0.1:8793', 'http://127.0.0.1:8787'])];
  return { token, bases };
}

function parseSseJson(text) {
  const lines = String(text || '').split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.startsWith('data:')) {
      try { return JSON.parse(line.slice(5).trim()); } catch {}
    }
  }
  try { return JSON.parse(text); } catch { return null; }
}

function extractMcpJsonBlock(rpcResult) {
  const text = rpcResult?.result?.content?.find?.(c => c?.type === 'text')?.text || '';
  const match = text.match(/```json\s*([\s\S]*?)```/);
  if (match) {
    try { return JSON.parse(match[1]); } catch {}
  }
  return { rawText: text };
}

async function createLocalMcpClient() {
  const cfg = discoverCodexProLocalBridge();
  if (!cfg) return null;
  for (const base of cfg.bases) {
    const url = `${base}/mcp`;
    let sessionId = null;
    const post = async (payload, timeoutMs = 20_000) => {
      const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${cfg.token}`
      };
      if (sessionId) headers['mcp-session-id'] = sessionId;
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
      sessionId = res.headers.get('mcp-session-id') || sessionId;
      const body = await res.text();
      return parseSseJson(body);
    };
    try {
      await post({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'wintertime-prior-clan-sync', version: '1.0.0' }
        }
      }, 6_000);
      let nextId = 2;
      return {
        base,
        async browserControl(args) {
          const rpc = await post({
            jsonrpc: '2.0',
            id: nextId++,
            method: 'tools/call',
            params: {
              name: 'codexpro',
              arguments: { action: 'browser_control', ...args }
            }
          }, 25_000);
          return extractMcpJsonBlock(rpc);
        }
      };
    } catch {}
  }
  return null;
}

function extractPriorClanCandidateFromRoyaleApi(payload, currentTag = CURRENT) {
  const history = Array.isArray(payload?.clanHistory?.history) ? payload.clanHistory.history : [];
  for (const item of history) {
    const clanTag = normalizeTag(item?.clan?.tag);
    if (!clanTag || clanTag === currentTag) continue;
    const ts = Date.parse(item?.timestamp);
    return {
      clanTag,
      clanName: String(item.clan.name || clanTag).slice(0, 64),
      observedAt: Number.isFinite(ts) ? new Date(ts).toISOString() : null,
      sourceHint: 'royaleapi-clan-history'
    };
  }
  const cw2Rows = Array.isArray(payload?.cw2?.rows) ? payload.cw2.rows : [];
  for (const row of cw2Rows) {
    const clanTag = normalizeTag(row?.clan_tag);
    if (!clanTag || clanTag === currentTag) continue;
    const ts = Number.isFinite(row?.log_created_date_dt) ? row.log_created_date_dt * 1000 : Date.parse(row?.log_date);
    return {
      clanTag,
      clanName: String(row.clan_name || clanTag).slice(0, 64),
      observedAt: Number.isFinite(ts) ? new Date(ts).toISOString() : null,
      sourceHint: 'royaleapi-cw2'
    };
  }
  return null;
}

function buildWarStatsMembershipForPriorClan(stream, clanTag, clanName, memberTag, joinedAtIso, hintObservedIso = null) {
  const log = valueAfter(stream, 'riverRaceLog');
  const meta = valueAfter(stream, 'meta', stream.indexOf('"riverRaceLog":'));
  const firstCurrent = Date.parse(joinedAtIso);
  if (meta?.source !== 'official-api' || !Array.isArray(log?.items) || !Number.isFinite(firstCurrent)) {
    return null;
  }

  const races = log.items.flatMap(item => {
    const endedAt = apiTime(item?.createdDate);
    if (endedAt == null || endedAt >= firstCurrent || !Number.isInteger(item.seasonId) || !Number.isInteger(item.sectionIndex)) {
      return [];
    }
    const clan = item.standings?.find?.(place => place.clan?.tag === clanTag)?.clan;
    const players = (Array.isArray(clan?.participants) ? clan.participants : []).filter(p => p.tag === memberTag);
    const decks = players.length === 1 && Number.isInteger(players[0].decksUsed) && players[0].decksUsed >= 0
      ? players[0].decksUsed : null;
    return [{
      season: `${item.seasonId}-${item.sectionIndex + 1}`,
      endedAt,
      endedAtIso: new Date(endedAt).toISOString(),
      decks,
      recordedInWarLog: players.length === 1,
      decksVerified: decks != null,
      clanName: clan?.name || clanName
    }];
  }).sort((a, b) => b.endedAt - a.endedAt);

  if (races.length < 2) return null;
  const recent2 = races.slice(0, 2);
  if (!recent2.every(r => r.recordedInWarLog && r.decksVerified)) return null;

  // Determine earliest observed timestamp in prior clan from contiguous War Log participation
  // or RoyaleAPI clan-history timestamp.
  let earliestInPrior = recent2[1].endedAt;
  for (let i = 2; i < races.length; i++) {
    const prev = races[i - 1];
    const cur = races[i];
    const dayDiff = Math.floor(prev.endedAt / DAY) - Math.floor(cur.endedAt / DAY);
    if (dayDiff === 7 && cur.recordedInWarLog) {
      earliestInPrior = cur.endedAt;
    } else {
      break;
    }
  }
  const hintMs = Date.parse(hintObservedIso || '');
  if (Number.isFinite(hintMs) && hintMs < earliestInPrior) {
    earliestInPrior = hintMs;
  }

  const membership = {
    clanTag,
    clanName: String(recent2[0].clanName || clanName || clanTag).slice(0, 64),
    firstObservedInPriorAt: new Date(earliestInPrior).toISOString(),
    lastObservedInPriorAt: recent2[0].endedAtIso,
    firstObservedInCurrentAt: joinedAtIso
  };
  return {
    membership,
    wars: recent2.map(r => ({
      season: r.season,
      endedAt: r.endedAtIso,
      decks: r.decks,
      recordedInWarLog: true,
      decksVerified: true
    }))
  };
}

async function queryRoyaleApiViaRunningChrome(tags, currentTag = CURRENT) {
  if (!tags.length) return { usedChrome: false, reason: 'no-unresolved-tags', results: {} };
  const mcp = await createLocalMcpClient();
  if (!mcp) return { usedChrome: false, reason: 'codexpro-bridge-offline', results: {} };

  // STRICT SAFETY: Only query list_tabs on already-running Chrome profile.
  // Never spawn Chrome or activate/focus any window.
  const tabsRes = await mcp.browserControl({
    browser_action: 'list_tabs',
    profile_id: DEFAULT_PROFILE_ID
  });
  const tabs = Array.isArray(tabsRes?.tabs) ? tabsRes.tabs : [];
  if (!tabs.length) {
    return { usedChrome: false, reason: 'chrome-not-running', results: {} };
  }

  let targetTab = tabs.find(t => typeof t.url === 'string' && /^https:\/\/royaleapi\.com\//i.test(t.url));
  let openedTempTabId = null;

  try {
    if (!targetTab) {
      const firstTagNoHash = tags[0].slice(1);
      const openRes = await mcp.browserControl({
        browser_action: 'open_tab',
        profile_id: DEFAULT_PROFILE_ID,
        url: `https://royaleapi.com/player/${firstTagNoHash}`,
        active: false
      });
      if (!openRes?.target_id) {
        return { usedChrome: false, reason: 'open-background-tab-failed', results: {} };
      }
      openedTempTabId = openRes.target_id;
      // Wait for page load / Cloudflare check without ever focusing the tab
      for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const probe = await mcp.browserControl({
          browser_action: 'evaluate',
          profile_id: DEFAULT_PROFILE_ID,
          target_id: String(openedTempTabId),
          expression: '({ title: document.title, ready: document.readyState })'
        });
        const title = String(probe?.value?.title || '');
        if (title && !/just a moment|attention required/i.test(title) && probe?.value?.ready === 'complete') {
          break;
        }
      }
    }

    const tabId = String(openedTempTabId || targetTab.id);
    const cleanTags = tags.map(t => t.slice(1));
    const currentNoHash = currentTag.slice(1);
    const expr = `(async () => {
      const tags = ${JSON.stringify(cleanTags)};
      const current = ${JSON.stringify(currentNoHash)};
      if (/just a moment|attention required/i.test(document.title || '')) {
        return { blocked: true, title: document.title };
      }
      const out = {};
      for (const tag of tags) {
        const entry = {};
        try {
          const r1 = await fetch('/data/player/clan_history/?player_tag=' + encodeURIComponent(tag) + '&clan_tag=' + encodeURIComponent(current), { credentials: 'include' });
          entry.clanHistory = r1.ok ? await r1.json() : { status: r1.status };
        } catch (e) { entry.clanHistoryErr = String(e); }
        try {
          const r2 = await fetch('/player/' + encodeURIComponent(tag), { credentials: 'include' });
          if (r2.ok) {
            const html = await r2.text();
            const m = html.match(/loadClanWars2History\\s*\\(\\s*\\{[\\s\\S]*?token\\s*:\\s*['"]([^'"]+)['"]/);
            if (m && m[1]) {
              const r3 = await fetch('/player/cw2_history/' + encodeURIComponent(tag) + '?clan_tag=' + encodeURIComponent(current), {
                credentials: 'include',
                headers: { Authorization: 'Bearer ' + m[1] }
              });
              if (r3.ok) {
                const j = await r3.json();
                entry.cw2 = { success: Boolean(j.success), rows: Array.isArray(j.rows) ? j.rows.slice(0, 6) : [] };
              }
            }
          }
        } catch (e) { entry.cw2Err = String(e); }
        out['#' + tag] = entry;
      }
      return { blocked: false, results: out };
    })()`;

    const evalRes = await mcp.browserControl({
      browser_action: 'evaluate',
      profile_id: DEFAULT_PROFILE_ID,
      target_id: tabId,
      expression: expr
    });
    const val = evalRes?.value;
    if (!val || val.blocked) {
      return { usedChrome: true, reason: 'royaleapi-challenged', results: {} };
    }
    return { usedChrome: true, reusedTab: !openedTempTabId, reason: 'ok', results: val.results || {} };
  } finally {
    if (openedTempTabId) {
      try {
        await mcp.browserControl({
          browser_action: 'close_tab',
          profile_id: DEFAULT_PROFILE_ID,
          target_id: String(openedTempTabId)
        });
      } catch {}
    }
  }
}

function stableMembersFingerprint(members) {
  const clean = {};
  for (const tag of Object.keys(members || {}).sort()) {
    const entry = members[tag];
    if (!entry || typeof entry !== 'object') continue;
    const copy = { ...entry };
    delete copy.checkedAt;
    clean[tag] = copy;
  }
  return JSON.stringify(clean);
}

async function fetchRemoteBranchJson(fileName) {
  try {
    const raw = execFileSync(
      'gh',
      ['api', `repos/${REPO}/contents/${fileName}?ref=${AUDIT_BRANCH}`],
      { encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const meta = JSON.parse(raw);
    const content = JSON.parse(Buffer.from(meta.content, 'base64').toString('utf8'));
    return { sha: meta.sha, data: content };
  } catch {
    return { sha: null, data: null };
  }
}

async function fetchRemoteAuditSnapshot() {
  return fetchRemoteBranchJson(AUDIT_FILE);
}

function publishBranchJson(fileName, message, payloadObj, sha) {
  const b64 = Buffer.from(JSON.stringify(payloadObj, null, 2) + '\n', 'utf8').toString('base64');
  const body = JSON.stringify({
    message,
    content: b64,
    branch: AUDIT_BRANCH,
    ...(sha ? { sha } : {})
  });
  const out = execFileSync(
    'gh',
    ['api', '-X', 'PUT', `repos/${REPO}/contents/${fileName}`, '--input', '-'],
    { input: body, encoding: 'utf8', timeout: 25_000, stdio: ['pipe', 'pipe', 'pipe'] }
  );
  return JSON.parse(out)?.commit?.sha || null;
}

function publishAuditSnapshot(payloadObj, sha) {
  return publishBranchJson(AUDIT_FILE, 'Refresh verified prior-clan War data (local sync)', payloadObj, sha);
}

function liveRosterFingerprint(roster) {
  if (!roster || !Array.isArray(roster.members)) return '';
  return JSON.stringify({
    season: roster.warSeasonsMeta?.[0]?.season || null,
    warLogRefreshedAt: roster.warLogRefreshedAt || null,
    clanScore: roster.clanScore ?? null,
    clanWarTrophies: roster.clanWarTrophies ?? null,
    members: roster.members.map(m => [m.tag, m.role, m.trophies, m.donations, m.decksThisWeek, m.warFame])
  });
}

async function fetchPlayerBattlelog(tagNoHash) {
  try {
    const data = await fetchChecked(`https://www.warstats.info/api/player/${tagNoHash}`, true);
    if (Array.isArray(data?.battlelog)) return data.battlelog;
  } catch {}
  const profile = readRsc(await fetchChecked(`https://www.warstats.info/player/${tagNoHash}`));
  return valueAfter(profile, 'battlelog');
}

async function runSync({ dryRun = false, ignorePrevious = false } = {}) {
  const remote = ignorePrevious ? { sha: null, data: null } : await fetchRemoteAuditSnapshot();
  const remoteLive = await fetchRemoteBranchJson(LIVE_CLAN_FILE);
  const live = await fetchLiveRosterWithFallback();
  validateRoster(live);

  const checkedAt = new Date().toISOString();
  const clanSources = new Map();
  const battlelogs = new Map();
  const members = {};

  const candidates = live.members.filter(m => TAG.test(m.tag) && isNewJoin(m) && evaluate(m).status === 'unknown');
  for (const member of candidates) {
    const record = { memberTag: member.tag, currentClanTag: CURRENT, checkedAt };
    try {
      const log = await fetchPlayerBattlelog(member.tag.slice(1));
      battlelogs.set(member.tag, log);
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
      if (!membership || Date.parse(checkedAt) - Date.parse(membership.firstObservedInCurrentAt) > 14 * DAY) {
        members[member.tag] = { ...record, result: 'prior-clan-unverified' };
        continue;
      }
      const { clanTag } = membership;
      if (!clanSources.has(clanTag)) {
        clanSources.set(clanTag, readRsc(await fetchChecked(`https://www.warstats.info/clan/${clanTag.slice(1)}`)));
      }
      members[member.tag] = {
        ...record,
        ...membership,
        source: SOURCE,
        wars: recentPriorRaces(clanSources.get(clanTag), membership, member.tag)
      };
    } catch {
      members[member.tag] = { ...record, result: 'source-unavailable' };
    }
  }

  let merged = mergePreviousAudit(members, remote.data, checkedAt, CURRENT);

  // Only consult ALREADY-RUNNING Chrome (never launch Chrome) for newcomers still unresolved
  const unresolvedTags = Object.entries(merged)
    .filter(([, rec]) => !TAG.test(rec?.clanTag) || !Array.isArray(rec?.wars) || !rec.wars.length)
    .map(([tag]) => tag);

  let chromeSummary = { usedChrome: false, reason: 'none-needed' };
  if (unresolvedTags.length) {
    const chromeLookup = await queryRoyaleApiViaRunningChrome(unresolvedTags, CURRENT);
    chromeSummary = {
      usedChrome: chromeLookup.usedChrome,
      reusedTab: Boolean(chromeLookup.reusedTab),
      reason: chromeLookup.reason
    };
    for (const tag of unresolvedTags) {
      const candidate = extractPriorClanCandidateFromRoyaleApi(chromeLookup.results[tag], CURRENT);
      if (!candidate) continue;
      const joinedAt = earliestBattleInCurrent(battlelogs.get(tag), tag, CURRENT);
      if (!joinedAt || Date.parse(checkedAt) - Date.parse(joinedAt) > 14 * DAY) continue;
      try {
        if (!clanSources.has(candidate.clanTag)) {
          clanSources.set(
            candidate.clanTag,
            readRsc(await fetchChecked(`https://www.warstats.info/clan/${candidate.clanTag.slice(1)}`))
          );
        }
        const verified = buildWarStatsMembershipForPriorClan(
          clanSources.get(candidate.clanTag),
          candidate.clanTag,
          candidate.clanName,
          tag,
          joinedAt,
          candidate.observedAt
        );
        if (verified) {
          merged[tag] = {
            memberTag: tag,
            currentClanTag: CURRENT,
            checkedAt,
            ...verified.membership,
            source: SOURCE,
            wars: verified.wars
          };
        }
      } catch {}
    }
  }

  const output = { version: 1, checkedAt, members: merged };
  const changed = stableMembersFingerprint(merged) !== stableMembersFingerprint(remote.data?.members);
  let publishedSha = null;
  if (!dryRun && changed) {
    publishedSha = publishAuditSnapshot(output, remote.sha);
  }
  let livePublishedSha = null;
  try {
    const freshLive = await fetchLiveClanSnapshot({
      existingSnapshots: Array.isArray(remoteLive.data?.snapshots) ? remoteLive.data.snapshots : []
    });
    const liveChanged = liveRosterFingerprint(freshLive) !== liveRosterFingerprint(remoteLive.data);
    if (!dryRun && liveChanged) {
      livePublishedSha = publishBranchJson(
        LIVE_CLAN_FILE,
        'Refresh verified live WinterTime clan snapshot (local sync)',
        freshLive,
        remoteLive.sha
      );
    }
  } catch {}
  logLine(
    `candidates=${candidates.length} unresolved=${unresolvedTags.length} chrome=${chromeSummary.reason} changed=${changed} published=${publishedSha || 'skip'} livePublished=${livePublishedSha || 'skip'}`
  );
  return { output, changed, publishedSha, livePublishedSha, chromeSummary };
}

module.exports = {
  extractPriorClanCandidateFromRoyaleApi,
  buildWarStatsMembershipForPriorClan,
  stableMembersFingerprint,
  runSync
};

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  const ignorePrevious = process.argv.includes('--ignore-previous');
  runSync({ dryRun, ignorePrevious })
    .then(res => {
      if (dryRun || process.argv.includes('--verbose')) {
        console.log(JSON.stringify(res, null, 2));
      }
    })
    .catch(err => {
      logLine(`ERROR: ${err?.message || err}`);
      process.exitCode = 1;
    });
}
