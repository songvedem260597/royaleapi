'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const { buildLiveClanPayloadFromWarStats } = require('./scripts/build-live-clan-snapshot.cjs');

test('buildLiveClanPayloadFromWarStats builds verified 138-5 schema 2.3 payload and flags newcomers', () => {
  const payload = buildLiveClanPayloadFromWarStats({
    clan: {
      tag: '#GYQJL9GV',
      name: 'WinterTime',
      description: 'WinterTime official description',
      clanScore: 134954,
      clanWarTrophies: 2549,
      requiredTrophies: 10000,
      memberList: [
        { tag: '#2CJUYCPV', name: 'Tobi', role: 'elder', lastSeen: '20261213T205540.000Z', trophies: 14000, donations: 917, donationsReceived: 624 },
        { tag: '#VP8YP2G8V', name: 'HeyyStuPiD', role: 'member', lastSeen: '20261211T100000.000Z', trophies: 10500, donations: 40, donationsReceived: 80 }
      ]
    },
    currentRiverRace: { clan: { tag: '#GYQJL9GV', participants: [{ tag: '#2CJUYCPV', decksUsed: 16, fame: 3100 }] } },
    riverRaceLog: {
      items: [{
        seasonId: 138, sectionIndex: 4, createdDate: '20261207T095704.000Z',
        standings: [{
          rank: 1, trophyChange: 100,
          clan: { tag: '#GYQJL9GV', fame: 77400, clanScore: 2449, repairPoints: 0, participants: [{ tag: '#2CJUYCPV', decksUsed: 16, fame: 3100, repairPoints: 0, boatAttacks: 0 }] }
        }]
      }]
    },
    meta: { source: 'official-api', cache: 'hit', refreshedAt: '2026-12-13T21:46:21.202Z' }
  }, { now: '2026-12-13T21:50:00.000Z' });

  assert.equal(payload.schemaVersion, '2.3');
  assert.equal(payload.clanScore, 134954);
  assert.equal(payload.clanWarTrophies, 2549);
  assert.equal(payload.warSeasonsMeta[0].season, '138-5');
  assert.equal(payload.warSeasonsMeta[0].date, '2026-12-07');
  assert.equal(payload.warSeasonsMeta[0].aggregatesVerified, true);
  assert.equal(payload.members.length, 2);
  assert.equal(payload.members[0].warParticipation, 100);
  assert.equal(payload.members[0].warFame, 3100);
  assert.equal(payload.members[0].decksThisWeek, 16);
  assert.equal(payload.members[1].trackerStatus, 'Mới vào');
  assert.equal(payload.members[1].warParticipation, null);
  assert.equal(payload.members[1].warFame, null);
});

test('production fetchClan falls back to hourly war-audit-data live snapshot before static fixture', () => {
  const app = fs.readFileSync('app.js', 'utf8');
  assert.match(app, /war-audit-data\/live-clan-data\.json/);
  const proxyIdx = app.indexOf("'https://codexpro.muatenmien.store/api/royale-proxy/clans/%23GYQJL9GV?t=' + ts");
  const liveSnapIdx = app.indexOf("liveClanSnapshotUrl + '?t=' + ts", proxyIdx);
  const staticIdx = app.indexOf("'./wintertime-data.json?t=' + ts", proxyIdx);
  assert.ok(proxyIdx > 0 && liveSnapIdx > proxyIdx && staticIdx > liveSnapIdx);
});
