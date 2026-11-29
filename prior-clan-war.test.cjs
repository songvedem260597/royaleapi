const assert = require('node:assert/strict');
const { test } = require('node:test');
const { evaluate, kickReviewCandidates } = require('./war-member-evaluation.js');
const {
  findPriorClan, recentPriorRaces, validateRoster,
  mergePreviousAudit, findPriorClanFromClansnitch, earliestBattleInCurrent
} = require('./scripts/audit-prior-clan-war.cjs');

const current = '#GYQJL9GV', former = '#G8LC2QJV', memberTag = '#V209R0C02';
const auditTime = '2026-11-29T10:00:00Z';
const row = (season, day, decks = 0) => ({ season, endedAt: `2026-11-${day}T09:00:00Z`,
  decks, decksVerified: true, recordedInWarLog: true });
function member() {
  return { tag: memberTag, currentClanTag: current, trackerStatus: 'Mới vào', priorClanAuditAsOf: auditTime,
    cw2History: [], priorClanWar: { memberTag, currentClanTag: current, clanTag: former,
      clanName: 'Clan trước', source: 'WarStats mirrored Clash Royale API', checkedAt: auditTime,
      firstObservedInPriorAt: '2026-11-01T03:00:00Z', lastObservedInPriorAt: '2026-11-25T04:00:00Z',
      firstObservedInCurrentAt: '2026-11-27T06:00:00Z', wars: [row('138-3', 23), row('138-2', 16)] } };
}

test('two confirmed zero Deck races in former clan warn only and prioritize manual review', () => {
  const m = member(), result = evaluate(m);
  assert.equal(result.status, 'warning');
  assert.equal(result.priorClanKickPriority, true);
  assert.equal(result.twoVerifiedZeroDecks, false);
  assert.equal(result.averageFame, null);
  assert.equal(result.decisionRequiresOfficer, true);
  assert.deepEqual(result.priorClanReview.verifiedWars, [
    { date: '23/11/2026', decks: 0 }, { date: '16/11/2026', decks: 0 }
  ]);
  assert.match(result.reason, /16\/11\/2026: 0 Deck.*23\/11\/2026: 0 Deck/);
  const regular = { tag: '#2LL9V9088', status: 'kick' };
  const priority = { ...m, status: result.status, warEvaluation: result };
  assert.deepEqual(kickReviewCandidates([regular, priority, { status: 'warning' }]), [priority, regular]);
});

test('missing, stale, wrong-player or non-consecutive history never counts as 0 Deck', () => {
  const cases = [
    e => { e.wars[0].decks = null; },
    e => { e.wars[0].recordedInWarLog = false; },
    e => { e.wars[0].decksVerified = false; },
    e => { e.wars[1] = row('138-1', '09'); },
    e => { e.wars[1] = row('138-3', 16); },
    e => { e.memberTag = '#8VUGY0VQR'; },
    e => { e.clanTag = current; },
    e => { e.checkedAt = '2026-11-13T10:00:00Z'; },
    e => { e.lastObservedInPriorAt = '2026-11-21T10:00:00Z'; },
    e => { e.firstObservedInPriorAt = '2026-11-15T10:00:00Z'; }
  ];
  for (const change of cases) {
    const m = member();
    change(m.priorClanWar);
    assert.equal(evaluate(m).status, 'unknown');
    assert.equal(evaluate(m).priorClanKickPriority, false);
    assert.equal(evaluate(m).priorClanReview.verifiedWars, undefined);
  }
});

test('one played War, a member who is not new, or known WinterTime Fame is not flagged', () => {
  const played = member();
  played.priorClanWar.wars[0].decks = 16;
  assert.equal(evaluate(played).status, 'unknown');
  assert.match(evaluate(played).priorClanReview.summary, /16 Deck/);
  assert.equal(evaluate(played).priorClanReview.verifiedWars[0].decks, 16);
  assert.equal(evaluate({ ...member(), trackerStatus: 'Đáng tin' }).priorClanKickPriority, false);
  const known = { ...member(), cw2History: [{ fame: 2000, fameVerified: true, recordedInWarLog: true }] };
  assert.equal(evaluate(known).status, 'good');
  assert.equal(evaluate(known).priorClanKickPriority, false);
});

test('collector uses the player’s team (not opponent clan) and preserves absent participant', () => {
  const team = (tag, clanTag) => [{ tag, clan: { tag: clanTag, name: 'Clan' } }];
  const battles = [
    { battleTime: '20261127T060000.000Z', team: team(memberTag, current), opponent: team('#8VUGY0VQR', '#R00VCR2R') },
    { battleTime: '20261125T040000.000Z', team: team(memberTag, former) },
    { battleTime: '20261101T030000.000Z', team: team(memberTag, former) }
  ];
  const evidence = findPriorClan(battles, memberTag);
  assert.equal(evidence.clanTag, former);
  assert.equal(findPriorClan(battles.slice(0,1), memberTag), null);
  const race = (day, sectionIndex, participants) => ({ seasonId: 138, sectionIndex,
    createdDate: `202611${day}T090000.000Z`, standings: [{ clan: { tag: former, participants } }] });
  const encoded = JSON.stringify({ riverRaceLog: { items: [race(23, 2, []),
    race(16, 1, [{ tag: memberTag, decksUsed: 0 }]), race('09', 0, [{ tag: memberTag, decksUsed: 0 }])] }, meta: { source: 'official-api' } });
  const wars = recentPriorRaces(encoded, evidence, memberTag);
  assert.deepEqual(wars.map(w => [w.season, w.decks, w.recordedInWarLog]), [['138-3', null, false], ['138-2', 0, true]]);
});

test('scheduled audit refuses an empty, wrong-clan, or stale roster', () => {
  const roster = { tag: current, updatedAt: auditTime, members: [{ tag: memberTag }] };
  const now = Date.parse(auditTime);
  assert.doesNotThrow(() => validateRoster(roster, now));
  assert.throws(() => validateRoster({ ...roster, members: [] }, now), /Unexpected roster/);
  assert.throws(() => validateRoster({ ...roster, tag: former }, now), /Unexpected roster/);
  assert.throws(() => validateRoster(roster, now + 7 * 3_600_000), /stale/);
  assert.throws(() => validateRoster(roster, now - 10 * 60_000), /stale/);
});

test('clan payload adds the warning to the right member and does not count it as a kick', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const ctx = { window: {} };
  for (const name of ['contribution-score.js', 'war-history.js', 'war-member-evaluation.js', 'elite-ranking.js', 'clan-analytics.js']) {
    vm.runInNewContext(fs.readFileSync(name, 'utf8'), ctx, { filename: name });
  }
  const a = member();
  const result = ctx.window.ClanAnalytics.analyzeClan({ tag: current, updatedAt: auditTime,
    priorClanWarAudit: { version: 1, members: { [memberTag]: a.priorClanWar } },
    members: [{ tag: memberTag, trackerStatus: 'Mới vào', cw2History: [] },
      { tag: '#8VUGY0VQR', trackerStatus: 'Mới vào', cw2History: [] }] });
  assert.equal(result.members[0].warEvaluation.priorClanKickPriority, true);
  assert.equal(result.members[1].status, 'unknown');
  assert.equal(result.counts.warning, 1);
  assert.equal(result.counts.kick, 0);
  const refreshed = ctx.window.ClanAnalytics.analyzeClan({ tag: current, updatedAt: '2026-11-29T09:00:00Z',
    priorClanAuditAsOf: auditTime,
    priorClanWarAudit: { version: 1, members: { [memberTag]: a.priorClanWar } },
    members: [{ tag: memberTag, trackerStatus: 'Mới vào', cw2History: [] }] });
  assert.equal(refreshed.members[0].warEvaluation.priorClanKickPriority, true);
});

test('mergePreviousAudit preserves verified prior-clan data after battlelog rolls over', () => {
  const a = member();
  const prev = { version: 1, checkedAt: '2026-11-28T10:00:00Z', members: { [memberTag]: { ...a.priorClanWar, checkedAt: '2026-11-28T10:00:00Z' } } };
  const fresh = {
    [memberTag]: { memberTag, currentClanTag: current, checkedAt: auditTime, result: 'prior-clan-unverified' },
    '#8VUGY0VQR': { memberTag: '#8VUGY0VQR', currentClanTag: current, checkedAt: auditTime, result: 'prior-clan-unverified' }
  };
  const merged = mergePreviousAudit(fresh, prev, auditTime, current);
  assert.equal(merged[memberTag].clanTag, former);
  assert.equal(merged[memberTag].wars.length, 2);
  assert.equal(merged['#8VUGY0VQR'].result, 'prior-clan-unverified');
  const staleMerged = mergePreviousAudit(fresh, prev, '2026-12-20T10:00:00Z', current);
  assert.equal(staleMerged[memberTag].result, 'prior-clan-unverified');
});

test('ClanSnitch fallback extracts verified prior clan bounds without fabricating join time', () => {
  const fallback = findPriorClanFromClansnitch({
    clans: [{
      clan: { tag: former, name: 'VIET NAM NO.1' },
      lastBattleAt: '2026-11-25T14:10:44.000Z',
      history: { wars: [{ start: '2026-11-12T10:00:00.000Z', listed: true }, { start: '2026-11-19T10:00:00.000Z', listed: true }] }
    }]
  }, current);
  assert.equal(fallback.clanTag, former);
  assert.equal(fallback.firstObservedInPriorAt, '2026-11-12T10:00:00.000Z');
  assert.equal(fallback.lastObservedInPriorAt, '2026-11-25T14:10:44.000Z');
  assert.equal(earliestBattleInCurrent([
    { battleTime: '20261129T080000.000Z', team: [{ tag: memberTag, clan: { tag: current } }] },
    { battleTime: '20261127T105622.000Z', team: [{ tag: memberTag, clan: { tag: current } }] }
  ], memberTag, current), '2026-11-27T10:56:22.000Z');
});

test('unverified prior clan stays unknown and clearly indicates review needed', () => {
  const unverified = {
    tag: '#8VUGY0VQR', currentClanTag: current, trackerStatus: 'Mới vào', priorClanAuditAsOf: auditTime,
    cw2History: [],
    priorClanWar: { memberTag: '#8VUGY0VQR', currentClanTag: current, checkedAt: auditTime, result: 'prior-clan-unverified' }
  };
  const result = evaluate(unverified);
  assert.equal(result.status, 'unknown');
  assert.equal(result.priorClanKickPriority, false);
  assert.match(result.priorClanReview.summary, /cần xem xét/i);
});

test('bundled prior-clan audit flags vippromax with 2 consecutive verified 0-deck races in Lalalaland 3.0', () => {
  const fs = require('node:fs');
  const bundled = JSON.parse(fs.readFileSync('prior-clan-war-data.json', 'utf8'));
  const entry = bundled.members['#VJ0Q00JPL'];
  const result = evaluate({
    tag: '#VJ0Q00JPL', currentClanTag: current, trackerStatus: 'Mới vào',
    priorClanAuditAsOf: '2026-11-29T12:00:00Z', cw2History: [], priorClanWar: entry
  });
  assert.equal(result.status, 'warning');
  assert.equal(result.priorClanKickPriority, true);
  assert.equal(result.statusLabel, 'Cảnh báo · Ưu tiên xét Kick');
  assert.deepEqual(result.priorClanReview.verifiedWars, [
    { date: '23/11/2026', decks: 0 }, { date: '16/11/2026', decks: 0 }
  ]);
});

test('roster and CW2 panel include direct RoyaleAPI War 2 links', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync('app.js', 'utf8');
  assert.match(app, /class="btn btn-ghost btn-sm btn-war2-link"/);
  assert.match(app, /#cw2-history-chart/);
  assert.match(app, /Mở War 2 ↗/);
});

test('local sync extracts RoyaleAPI prior clan and verifies official WarStats race bounds', () => {
  const {
    extractPriorClanCandidateFromRoyaleApi,
    buildWarStatsMembershipForPriorClan,
    stableMembersFingerprint
  } = require('./scripts/local-prior-clan-sync.cjs');
  const candidate = extractPriorClanCandidateFromRoyaleApi({
    clanHistory: {
      history: [
        { clan: { tag: 'GYQJL9GV', name: 'WinterTime' }, timestamp: '2026-11-29T11:00:00Z' },
        { clan: { tag: 'GJUGC82P', name: 'Lalalaland 3.0' }, timestamp: '2026-11-11T03:46:52Z' }
      ]
    }
  }, current);
  assert.equal(candidate.clanTag, '#GJUGC82P');
  assert.equal(candidate.clanName, 'Lalalaland 3.0');

  const race = (day, sectionIndex, participants) => ({
    seasonId: 138,
    sectionIndex,
    createdDate: `202611${day}T094205.000Z`,
    standings: [{ clan: { tag: '#GJUGC82P', name: 'Lalalaland 3.0', participants } }]
  });
  const stream = JSON.stringify({
    riverRaceLog: {
      items: [
        race(23, 2, [{ tag: '#VJ0Q00JPL', decksUsed: 0 }]),
        race(16, 1, [{ tag: '#VJ0Q00JPL', decksUsed: 0 }]),
        race('09', 0, [{ tag: '#VJ0Q00JPL', decksUsed: 0 }])
      ]
    },
    meta: { source: 'official-api' }
  });
  const verified = buildWarStatsMembershipForPriorClan(
    stream, '#GJUGC82P', 'Lalalaland 3.0', '#VJ0Q00JPL', '2026-11-28T03:27:53.000Z', candidate.observedAt
  );
  assert.ok(verified);
  assert.equal(verified.wars.length, 2);
  assert.deepEqual(verified.wars.map(w => w.decks), [0, 0]);
  const evaluated = evaluate({
    tag: '#VJ0Q00JPL',
    currentClanTag: current,
    trackerStatus: 'Mới vào',
    priorClanAuditAsOf: '2026-11-29T12:00:00Z',
    cw2History: [],
    priorClanWar: {
      memberTag: '#VJ0Q00JPL',
      currentClanTag: current,
      checkedAt: '2026-11-29T11:30:00Z',
      source: 'WarStats mirrored Clash Royale API',
      ...verified.membership,
      wars: verified.wars
    }
  });
  assert.equal(evaluated.status, 'warning');
  assert.equal(evaluated.priorClanKickPriority, true);
  assert.equal(
    stableMembersFingerprint({ '#A': { checkedAt: '2026-11-29T01:00:00Z', result: 'x' } }),
    stableMembersFingerprint({ '#A': { checkedAt: '2026-11-29T02:00:00Z', result: 'x' } })
  );
});
