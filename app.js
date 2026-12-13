const CA = window.ClanAnalytics;

// Distinct from Clan Score: local Clan War leaderboard, not a live API field.
// Clan-reported snapshot on 17/11/2026. Do not label this number as live.
const VIETNAM_WAR_RANK_REPORT = Object.freeze({ rank: 53, asOf: '17/11/2026' });
function renderVietnamWarRankKpi() {
  return '<div class="kpi-vietnam-war-rank" title="BXH Hội chiến Việt Nam: hạng ' +
    VIETNAM_WAR_RANK_REPORT.rank + ' theo clan cập nhật ngày ' + VIETNAM_WAR_RANK_REPORT.asOf +
    '. Chưa xác minh qua API xếp hạng realtime.">' +
    '<span class="kpi-label">Hạng Hội chiến Việt Nam</span>' +
    '<strong id="kpi-vietnam-war-rank">Top ' + VIETNAM_WAR_RANK_REPORT.rank + '</strong>' +
    '<small class="kpi-source">Theo clan · 17/11</small></div>';
}

let currentClan = CA.analyzeClan(CA.generateDemoClan());
let selectedMemberTag = '#2LL9V9088';

function getFilters() {
  return {
    q: (document.getElementById('search-member')?.value || '').toLowerCase().trim(),
    status: document.getElementById('filter-status')?.value || 'all',
    sortBy: document.getElementById('sort-by')?.value || 'score'
  };
}

function formatSelectedDropdownLabel(sel, opt) {
  if (!opt) return '';
  const full = opt.textContent.trim();
  if (sel.id === 'cw2-clan-range-select') {
    return full.replace(/\s*\(#[^)]+\)/, '').replace(/\s*—\s*(\d+)\s*mùa(?:\s+gần nhất)?/, ' · $1 mùa');
  }
  if (sel.id === 'cw2-member-select') {
    const [identity, score] = full.split(/\s+—\s+/);
    const name = identity.replace(/\s*\(#[^)]+\)/, '').trim();
    return name + (score ? ' · ' + score.replace(/\s+đ$/, 'đ') : '');
  }
  return full;
}

function upgradeCustomSelects() {
  ['filter-status', 'sort-by', 'cw2-member-select', 'cw2-clan-range-select'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    let wrap = sel.closest('.custom-dropdown');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'custom-dropdown';
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.style.display = 'none';
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'custom-dropdown-trigger';
      trigger.innerHTML = '<span class="custom-dropdown-label"></span><svg class="custom-dropdown-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>';
      const menu = document.createElement('div');
      menu.className = 'custom-dropdown-menu';
      wrap.appendChild(trigger);
      wrap.appendChild(menu);
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      menu.id = 'menu-' + id;
      trigger.setAttribute('aria-controls', menu.id);
      menu.setAttribute('role', 'listbox');
      trigger.addEventListener('click', e => {
        e.stopPropagation();
        const isOpen = wrap.classList.contains('open');
        document.querySelectorAll('.custom-dropdown.open').forEach(d => {
          d.classList.remove('open');
          const t = d.querySelector('.custom-dropdown-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
        if (!isOpen) {
          wrap.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
        } else {
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
    }
    const menu = wrap.querySelector('.custom-dropdown-menu');
    const label = wrap.querySelector('.custom-dropdown-label');
    menu.innerHTML = '';
    Array.from(sel.options).forEach(opt => {
      const item = document.createElement('div');
      item.className = 'custom-dropdown-item' + (opt.value === sel.value ? ' selected' : '');
      item.dataset.value = opt.value;
      item.setAttribute('role', 'option');
      item.setAttribute('tabindex', '-1');
      item.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
      const txt = document.createElement('span');
      txt.textContent = opt.textContent;
      const chk = document.createElement('span');
      chk.className = 'check';
      chk.textContent = '✓';
      item.appendChild(txt);
      item.appendChild(chk);
      item.addEventListener('click', e => {
        e.stopPropagation();
        sel.value = opt.value;
        menu.querySelectorAll('.custom-dropdown-item').forEach(i => {
          i.classList.remove('selected');
          i.setAttribute('aria-selected', 'false');
        });
        item.classList.add('selected');
        item.setAttribute('aria-selected', 'true');
        label.textContent = formatSelectedDropdownLabel(sel, opt);
        label.title = opt.textContent;
        const selectedTrigger = wrap.querySelector('.custom-dropdown-trigger');
        if (selectedTrigger) selectedTrigger.title = opt.textContent;
        wrap.classList.remove('open');
        const trg = wrap.querySelector('.custom-dropdown-trigger');
        if (trg) trg.setAttribute('aria-expanded', 'false');
        sel.dispatchEvent(new Event('change'));
        if (trg) trg.focus();
      });
      menu.appendChild(item);
    });
    const cur = sel.options[sel.selectedIndex];
    label.textContent = formatSelectedDropdownLabel(sel, cur);
    label.title = cur?.textContent || '';
    const trigger = wrap.querySelector('.custom-dropdown-trigger');
    if (trigger) {
      trigger.setAttribute('aria-expanded', wrap.classList.contains('open') ? 'true' : 'false');
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-controls', menu.id);
    }
    menu.setAttribute('role', 'listbox');
  });
}

document.addEventListener('click', () => {
  document.querySelectorAll('.custom-dropdown.open').forEach(d => {
    d.classList.remove('open');
    const t = d.querySelector('.custom-dropdown-trigger');
    if (t) t.setAttribute('aria-expanded', 'false');
  });
});

document.addEventListener('keydown', e => {
  const wrap = e.target.closest && e.target.closest('.custom-dropdown');
  if (!wrap) return;
  const trigger = wrap.querySelector('.custom-dropdown-trigger');
  const menu = wrap.querySelector('.custom-dropdown-menu');
  if (!trigger || !menu) return;
  const items = Array.from(menu.querySelectorAll('.custom-dropdown-item'));
  const isTrigger = e.target === trigger;
  const isOpen = wrap.classList.contains('open');
  if (isTrigger) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        document.querySelectorAll('.custom-dropdown.open').forEach(d => {
          d.classList.remove('open');
          const t = d.querySelector('.custom-dropdown-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
        wrap.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
      }
      const first = items.find(i => i.classList.contains('selected')) || items[0];
      if (first) first.focus();
    } else if (e.key === 'Escape' && isOpen) {
      wrap.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    }
    return;
  }
  const idx = items.indexOf(e.target);
  if (idx === -1) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    (items[idx + 1] || items[0]).focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    (items[idx - 1] || items[items.length - 1]).focus();
  } else if (e.key === 'Home') {
    e.preventDefault();
    items[0].focus();
  } else if (e.key === 'End') {
    e.preventDefault();
    items[items.length - 1].focus();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.target.click();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    wrap.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  } else if (e.key === 'Tab') {
    wrap.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
  }
});

function renderSummary(clan) {
  const el = document.getElementById('clan-summary');
  if (!el) return;
  const avg = Math.round(clan.avgScore || 0);
  const cScore = (clan?.rawClanScore == null ? '—' : clan.rawClanScore.toLocaleString('en-US'));
  const wTrophies = (clan?.clanWarTrophies == null ? '—' : clan.clanWarTrophies.toLocaleString('en-US'));
  el.innerHTML =
    '<div class="hero-stats">' +
      '<div><span class="kpi-label">Điểm Clan (ước tính)</span><strong>' + cScore + '</strong></div>' +
      '<div><span class="kpi-label">Cúp War</span><strong>' + wTrophies + '</strong></div>' +
      '<div><span class="kpi-label">Điểm TB nội bộ</span><strong>' + avg + '/100</strong></div>' +
      '<div><span class="kpi-label">Chủ lực MVP</span><strong>' + (clan.mvpName || '—') + '</strong></div>' +
      renderVietnamWarRankKpi() +
    '</div>' +
    '<div class="health-bar"><div class="health-fill" style="width:' + avg + '%"></div></div>';
}

function renderKPIs(clan) {
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set('kpi-members', (clan.members.length) + '/50');
  set('kpi-good', clan.counts.good);
  set('kpi-warning', clan.counts.warning);
  set('kpi-kick', clan.counts.kick);
}

function statusBadge(s) {
  const map = { good: ['badge-good', 'Ưu tú'], warning: ['badge-warning', 'Cảnh báo'], kick: ['badge-kick', 'Kick'] };
  const [cls, label] = map[s] || ['badge-warning', s];
  return '<span class="badge ' + cls + '">' + label + '</span>';
}

function renderCW2Panel(member) {
  if (!member) return;
  const sel = document.getElementById('cw2-member-select');
  if (sel) {
    sel.innerHTML = currentClan.members.map(m =>
      '<option value="' + m.tag + '">' + m.name + ' (' + m.tag + ') — ' + (m.score == null ? '—' : m.score) + ' đ</option>'
    ).join('');
    sel.value = member.tag;
    upgradeCustomSelects();
  }
  const meta = document.getElementById('cw2-player-meta');
  if (meta) {
    const personalAverage = member.warEvaluation?.averageFame;
    const averageSummary = personalAverage == null ? 'Chưa đủ Fame xác minh' :
      'Fame TB ' + Math.round(personalAverage).toLocaleString('en-US') + ' · ' +
      member.warEvaluation.averagedWarWeeks + ' kỳ xác minh';
    meta.innerHTML = '<strong>' + member.name + '</strong> <span class="tag-mono">' + member.tag + '</span> ' +
      '<span class="role-badge">' + member.roleLabel + '</span> ' + statusBadge(member.status, member) +
      ' <span class="cw2-personal-average" title="Lịch sử War cá nhân hiện có; chưa xác minh ngày gia nhập Clan">' + averageSummary + '</span>';
    const previous = member.warEvaluation?.priorClanReview;
    if (previous) {
      const evidence = document.createElement('p');
      evidence.className = 'prior-clan-war-note';
      evidence.textContent = previous.summary;
      if (previous.clanTag) {
        const link = document.createElement('a');
        link.href = 'https://www.warstats.info/clan/' + encodeURIComponent(previous.clanTag.slice(1));
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'War Log clan trước ↗';
        evidence.append(' ', link);
      }
      meta.append(evidence);
    }
  }
  const link = document.getElementById('cw2-royaleapi-link');
  if (link) link.href = 'https://royaleapi.com/player/' + member.tag.replace('#', '');

  renderCW2Chart(member);
  renderCW2History(member);
}

function renderCW2Chart(member) {
  const box = document.getElementById('cw2-chart-box');
  if (!box) return;
  const hist = (member.cw2History || []).slice().reverse();
  if (!hist.some(h => h.fameVerified)) {
    box.textContent = 'Chưa có Fame cá nhân trong War Log. Thiếu bản ghi không đồng nghĩa 0 Fame.';
    return;
  }
  const W = 760, H = 240, left = 40, right = 20, topPad = 34, bottom = 45;
  const chartH = H - topPad - bottom, chartW = W - left - right;
  const maxFame = Math.max(1600, ...hist.filter(h=>h.fameVerified).map(h=>h.fame));
  const scale = x => topPad + chartH - Math.min(x, maxFame) / maxFame * chartH;
  const cellW = chartW / hist.length;
  let bars = '', labels = '';
  hist.forEach((h, i) => {
    const x = left + i * cellW + cellW * 0.14, w = cellW * 0.72;
    const present = h.fameVerified && Number.isFinite(h.fame);
    const value = present ? h.fame : null;
    const y = value == null ? topPad + chartH : scale(value);
    const color = value >= 1600 ? 'var(--accent)' : value > 400 ? '#C3CEC8' : 'var(--warn)';
    if (present) bars += '<rect x="' + x + '" y="' + y + '" width="' + w +
      '" height="' + Math.max(2, topPad + chartH - y) + '" fill="' + color + '" rx="3"/>';
    bars += '<text x="' + (x + w / 2) + '" y="' + (present ? y - 8 : topPad + chartH - 8) +
      '" class="cw2-bar-value" font-size="12" text-anchor="middle">' +
      (value == null ? '—' : value.toLocaleString('en-US')) + '</text>';
    labels += '<text x="' + (x + w / 2) + '" y="' + (H - 23) +
      '" class="cw2-bar-label" font-size="11" text-anchor="middle">' + (h.season || '') + '</text>';
    labels += '<text x="' + (x + w / 2) + '" y="' + (H - 8) +
      '" class="cw2-bar-label" font-size="10" text-anchor="middle">' +
      (h.decksVerified ? h.decks + ' Deck' : '—') + '</text>';
  });
  box.innerHTML = '<p class="meta-decks-sub">🏅 Fame cá nhân từng kỳ</p>' +
    '<svg width="100%" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' +
    bars + labels + '</svg>';
}

function renderCW2History(member) {
  const tb = document.getElementById('cw2-history-tbody');
  if (!tb) return;
  const hist = member.cw2History || [];
  const fmt = n => n == null ? '—' : Number(n).toLocaleString('en-US');
  const leagueFor = h => {
    const m = (currentClan?.warSeasons || []).find(x => x.season === h.season && x.date === h.date);
    return window.WintertimeWarHistory.leagueFromWarTrophies(m?.warTrophiesAtRace) || '—';
  };
  tb.innerHTML = hist.map(h =>
    '<tr>' +
      '<td>' + (h.season || '') + '</td>' +
      '<td>' + (h.date || '') + '</td>' +
      '<td>' + (h.rank == null ? '—' : h.rank) + '</td>' +
      '<td>' + leagueFor(h) + '</td>' +
      '<td>WinterTime</td>' +
      '<td title="' + (h.decksVerified ? 'Deck từ War Log' : 'Deck chưa xác minh từ War Log') + '">' + (h.decksVerified ? fmt(h.decks) : '—') + '</td>' +
      '<td title="' + (h.fameVerified ? 'Fame cá nhân đã xác minh' : 'Không có bản ghi Fame: không đồng nghĩa 0') + '"><strong>' + (h.fameVerified ? fmt(h.fame) : '—') + '</strong></td>' +
      '<td>' + (h.fameVerified ? fmt(h.repair) : '—') + '</td>' +
      '<td>' + (h.fameVerified ? fmt(h.boatAttacks) : '—') + '</td>' +
      '<td>' + (h.fameVerified ? fmt(h.total) : '—') + '</td>' +
    '</tr>'
  ).join('');
}

function renderTable(clan) {
  const tbody = document.getElementById('member-tbody');
  if (!tbody) return;
  const { q, status, sortBy } = getFilters();
  let rows = clan.members.filter(m => {
    if (status !== 'all' && m.status !== status) return false;
    if (q && !(m.name.toLowerCase().includes(q) || m.tag.toLowerCase().includes(q))) return false;
    return true;
  });
  rows.sort((a, b) => ((b[sortBy] ?? -1) - (a[sortBy] ?? -1)) || String(a.tag).localeCompare(String(b.tag)));
  tbody.innerHTML = rows.map((m, i) => {
    const pct = Number.isFinite(m.score) ? m.score : null;
    const decks = (m.cw2History || []).slice(0, 6).map(h => '<span class="deck-pill ' + (h.decks >= 16 ? 'deck-full' : h.decks >= 8 ? 'deck-mid' : h.decks > 0 ? 'deck-low' : 'deck-zero') + '">' + h.decks + '</span>').join('');
    return '<tr class="member-row-clickable" data-tag="' + m.tag + '">' +
      '<td>' + (i + 1) + '</td>' +
      '<td><strong>' + m.name + '</strong> <span class="tag-mono">' + m.tag + '</span></td>' +
      '<td><span class="role-badge">' + m.roleLabel + '</span>' + (m.rankReview?.status === 'promote' ? ' <span class="rank-mini rank-mini-promote" title="Đề xuất thăng lên Trưởng lão">↑ Xét thăng</span>' : m.rankReview?.status === 'demote' ? ' <span class="rank-mini rank-mini-demote" title="Cảnh báo xét giáng về Thành viên">↓ Xét giáng</span>' : '') + '</td>' +
      '<td>🏆 ' + m.trophies + '</td>' +
      '<td>' + (m.warParticipation == null ? '—' : m.warParticipation + '%') + ' · Fame TB ' + (m.warFame == null ? '—' : m.warFame) + '<div class="deck-mini-list">' + decks + '</div></td>' +
      '<td>' + m.donations + ' / ' + (m.donationsReceived || 0) + '</td>' +
      '<td><div class="score-bar"><div class="score-fill" style="width:' + (pct == null ? 0 : pct) + '%"></div></div><small>' + (pct == null ? '—' : pct + '/100') + '</small></td>' +
      '<td>' + statusBadge(m.status) + ' <small>' + (m.reason || '') + '</small> <button class="btn btn-ghost btn-sm">📊 CW2</button></td>' +
      '</tr>';
  }).join('');
  tbody.querySelectorAll('.member-row-clickable').forEach(tr => {
    tr.addEventListener('click', () => {
      selectedMemberTag = tr.dataset.tag;
      const m = currentClan.members.find(x => x.tag === selectedMemberTag);
      renderCW2Panel(m);
      document.getElementById('cw2-history-panel')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function render() {
  renderKPIs(currentClan);
  renderSummary(currentClan);
  renderTable(currentClan);
  const m = currentClan.members.find(x => x.tag === selectedMemberTag) || currentClan.members[0];
  if (m) {
    selectedMemberTag = m.tag;
    renderCW2Panel(m);
  }
  upgradeCustomSelects();
}

function showKickList() {
  const out = document.getElementById('kick-output');
  if (!out) return;
  const kicks = window.WintertimeWarEvaluation.kickReviewCandidates(currentClan.members);
  const summary = document.createElement('p');
  summary.textContent = kicks.length
    ? 'Danh sách đề xuất kiểm tra, không tự động Kick. Leader cần xác minh báo nghỉ phép và thời điểm gia nhập.'
    : 'Không có thành viên nào cần xem xét do bỏ War liên tiếp.';
  out.replaceChildren(summary);
  if (kicks.length) {
    const list = document.createElement('ul');
    for (const member of kicks) {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = member.name;
      item.append(name, ' ' + member.tag + ' — ' + (member.warEvaluation?.priorClanKickPriority ? 'Ưu tiên từ clan trước: ' : '') + (member.warEvaluation?.reason || ''));
      list.append(item);
    }
    out.append(list);
  }
  out.removeAttribute('hidden');
}

let lastUpdated = null;
function updateLastUpdatedUI(dt, details = {}) {
  const el = document.getElementById('auto-sync-text');
  if (el && dt instanceof Date) {
    const now = dt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const warDate = /^\d{4}-\d{2}-\d{2}$/.test(details.warDate || '')
      ? details.warDate.split('-').reverse().join('/') : 'chưa rõ';
    const prefix = details.fallback ? 'Dữ liệu dự phòng' : 'RoyaleTrack · CSV có thể chậm 5 phút';
    const freshness = details.stale ? ' · Lịch sử War đã cũ' : '';
    const warVerified = details.verifiedWars ? ' · War Log ' + details.verifiedWars + '/10 đã đối chiếu' : ' · Chưa có War Log xác minh';
    const fameNote = Number.isInteger(details.individualFameKnown)
      ? ' · Fame cá nhân ' + details.individualFameKnown + '/50 có bản ghi' :
      details.individualFameUnknown ? ' · Fame cá nhân chưa có' : '';
    const warStale = details.warLogStale ? ' · War Log đang dùng cache cũ' : '';
    el.textContent = prefix + ' · War ' + warDate + ' · Đồng bộ ' + now + warVerified + freshness + fameNote + warStale;
  }
}
function updateLiveIndicator(isLive) {
  const dot = document.querySelector('.auto-sync-dot, .sync-dot, .live-dot');
  if (dot) dot.style.background = isLive ? 'var(--accent)' : 'var(--warn)';
}

async function fetchClan() {
  try {
    const res = await fetch('/api/royale-proxy/clans/%23GYQJL9GV');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const raw = await res.json();
    currentClan = CA.analyzeClan(raw);
  } catch (e) {
    currentClan = CA.analyzeClan(CA.generateDemoClan());
  }
  render();
  lastUpdated = new Date();
  updateLastUpdatedUI(lastUpdated);
  updateLiveIndicator(true);
}

function bindEvents() {
  document.getElementById('btn-demo')?.addEventListener('click', fetchClan);
  document.getElementById('btn-fetch')?.addEventListener('click', fetchClan);
  document.getElementById('btn-export-kick')?.addEventListener('click', showKickList);
  ['search-member', 'filter-status', 'sort-by'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => { renderTable(currentClan); });
    el.addEventListener('change', () => { renderTable(currentClan); });
  });
  document.getElementById('cw2-member-select')?.addEventListener('change', e => {
    selectedMemberTag = e.target.value;
    const m = currentClan.members.find(x => x.tag === selectedMemberTag);
    if (m) renderCW2Panel(m);
  });
}

function init() {
  bindEvents();
  upgradeCustomSelects();
  render();
  fetchClan();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

const STORAGE_KEY = 'wintertime_analytics_db';

function saveClanDatabase(clan) {
  let snapshots = [];
  try {
    const old = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (Array.isArray(old.snapshots)) snapshots = old.snapshots;
  } catch (e) {}
  const today = new Date().toISOString().slice(0, 10);
  snapshots = snapshots.filter(s => s && s.date !== today);
  snapshots.push({ date: today, season: clan?.warSeasons?.[0]?.season || 'unknown', membersCount: clan.members.length, avgScore: clan.avgScore, mvpName: clan.mvpName });
  const db = { schemaVersion: '2.1', updatedAt: clan?.updatedAt || new Date().toISOString(), clan: { tag: '#GYQJL9GV', name: 'WinterTime', clanScore: clan?.rawClanScore ?? null, clanWarTrophies: clan?.clanWarTrophies ?? null, membersCount: clan.members.length }, warSeasonsMeta: clan?.warSeasons || [], topMetaDecks: CA.TOP_META_DECKS || [], snapshots, members: clan.members };
  window.__wintertimeDB = db;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
  return db;
}

function exportDataFile() {
  const db = saveClanDatabase(currentClan);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json;charset=utf-8' }));
  a.download = 'wintertime-data.json';
  a.click();
}

function isLatestCompletedWarWeek(warDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(warDate || '')) return false;
  const now = new Date();
  const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(),
    now.getUTCDate() - ((now.getUTCDay() + 6) % 7), 10);
  const latest = monday <= now.getTime() ? monday : monday - 7 * 86400000;
  return warDate === new Date(latest).toISOString().slice(0, 10);
}

async function syncWintertimeDataFile() {
  if (typeof location !== 'undefined' && (location.hostname === 'wintertime.site' || location.hostname === 'www.wintertime.site' || location.hostname === 'wintertime.muatenmien.store' || location.hostname.endsWith('.github.io'))) {
    return;
  }
  try {
    const f = await fetch('./wintertime-data.json');
    if (f.ok) {
      const fileData = await f.json();
      // This is only a fallback snapshot. Do not overwrite a newer live response.
      if (lastUpdated && Date.parse(currentClan?.updatedAt || '') >= Date.parse(fileData.updatedAt || '')) return;
      currentClan = CA.analyzeClan(fileData);
      saveClanDatabase(currentClan);
      render();
    }
  } catch (e) {}
}

document.getElementById('btn-save-data')?.addEventListener('click', exportDataFile);
syncWintertimeDataFile();

(function enhanceAllTimeWarAnalytics() {
  const sortSel = document.getElementById('sort-by');
  if (sortSel && !sortSel.querySelector('option[value="warFame"]')) {
    const opt = document.createElement('option');
    opt.value = 'warFame';
    opt.textContent = 'Điểm War ⚔️ (Toàn TG & Gần nhất)';
    sortSel.appendChild(opt);
    upgradeCustomSelects();
  }
  const actions = document.querySelector('#cw2-history-panel .cw2-actions');
  if (actions && !document.getElementById('cw2-clan-analytics-link')) {
    const a = document.createElement('a');
    a.id = 'cw2-clan-analytics-link';
    a.className = 'btn btn-ghost';
    a.href = 'https://royaleapi.com/player/' + (selectedMemberTag || '#2LL9V9088').replace('#', '') + '#cw2-history-chart';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Mở War 2 ↗';
    actions.appendChild(a);
  }
})();

function renderTable(clan) {
  const tbody = document.getElementById('member-tbody');
  if (!tbody) return;
  const { q, status, sortBy } = getFilters();
  let rows = clan.members.filter(m => {
    if (status !== 'all' && m.status !== status) return false;
    if (q && !(m.name.toLowerCase().includes(q) || m.tag.toLowerCase().includes(q))) return false;
    return true;
  });
  rows.sort((a, b) => ((b[sortBy] ?? -1) - (a[sortBy] ?? -1)) || String(a.tag).localeCompare(String(b.tag)));
  tbody.innerHTML = rows.map((m, i) => {
    const pct = Number.isFinite(m.score) ? m.score : null;
    const verifiedDeckCount = h => h.recordedInWarLog === true && h.decksVerified === true && h.decks != null && h.decks !== '' &&
      Number.isInteger(Number(h.decks)) && Number(h.decks) >= 0;
    const verifiedDeckRows = (m.cw2History || []).filter(verifiedDeckCount);
    const observedDecks = verifiedDeckRows.reduce((sum, h) => sum + Number(h.decks), 0);
    const decks = (m.cw2History || []).slice(0, 8).map(h => {
      const d = verifiedDeckCount(h) ? Number(h.decks) : null;
      return '<span class="deck-pill ' +
        (d == null ? 'deck-unknown' : d >= 16 ? 'deck-full' : d >= 8 ? 'deck-mid' : d > 0 ? 'deck-low' : 'deck-zero') +
        '" title="' + h.season + ': ' + (d == null ? 'Chưa có Deck xác minh' : d + ' Deck War Log') +
        '">' + (d == null ? '—' : d) + '</span>';
    }).join('');
    const hasWintertimeWar = verifiedDeckRows.length > 0 || (m.warEvaluation?.averagedWarWeeks || 0) > 0;
    const oldClan = m.warEvaluation?.priorClanReview;
    const oldWars = oldClan?.verifiedWars || [];
    const wintertimeWar = hasWintertimeWar
      ? '<strong>🏅 ' + (m.latestFame == null ? '—' : m.latestFame.toLocaleString('en-US')) + ' Fame kỳ ' + (m.warEvaluation?.latestSeason || '—') + '</strong> ' +
        '<small>(' + (verifiedDeckRows.length ? observedDecks + ' Deck đã xác minh / ' + verifiedDeckRows.length + ' kỳ' : 'Chưa xác minh số deck') +
        ' · War ' + (m.warParticipation == null ? '—' : m.warParticipation + '%') + ')</small>' +
        '<div class="deck-mini-list">' + decks + '</div>'
      : '<span class="war-row-source" data-war-source="wintertime"><strong>WinterTime:</strong> Chưa có bản ghi War</span>';
    const priorClanWar = !oldClan ? '' :
      '<span class="war-row-source" data-war-source="prior-clan"><strong>Clan cũ:</strong> ' +
      (oldWars.length ? oldWars.map(w => '<span class="war-row-race">' + w.decks + ' deck (' + w.date.slice(0, 5) + ')</span>').join(' · ')
        : 'Chưa rõ · Cần xem xét') + '</span>';
    return '<tr class="member-row-clickable' + (m.tag === selectedMemberTag ? ' member-row-active' : '') + '" data-tag="' + m.tag + '">' +
      '<td>' + (i + 1) + '</td>' +
      '<td><strong>' + m.name + '</strong> <span class="tag-mono">' + m.tag + '</span></td>' +
      '<td><span class="role-badge">' + m.roleLabel + '</span>' + (m.rankReview?.status === 'promote' ? ' <span class="rank-mini rank-mini-promote" title="Đề xuất thăng lên Trưởng lão">↑ Xét thăng</span>' : m.rankReview?.status === 'demote' ? ' <span class="rank-mini rank-mini-demote" title="Cảnh báo xét giáng về Thành viên">↓ Xét giáng</span>' : '') + '</td>' +
      '<td>🏆 ' + m.trophies + '</td>' +
      '<td>' + wintertimeWar + priorClanWar + '</td>' +
      '<td>' + m.donations + ' / ' + (m.donationsReceived || 0) + '</td>' +
      '<td><div class="score-bar"><div class="score-fill" style="width:' + (pct == null ? 0 : pct) + '%"></div></div><small>' + (pct == null ? '—' : pct + '/100') + '</small></td>' +
      '<td><div class="cell-eval">' + statusBadge(m.status, m) +
        '<span class="member-average" title="Fame trung bình từ mọi kỳ War cá nhân đã xác minh; chưa xác minh ngày gia nhập Clan">TB ' +
        (m.warEvaluation?.averageFame == null ? '—' : Math.round(m.warEvaluation.averageFame).toLocaleString('en-US') + ' Fame / ' + m.warEvaluation.averagedWarWeeks + ' kỳ') +
        '</span><button type="button" class="btn btn-ghost btn-sm" aria-label="Xem chi tiết War của thành viên">Chi tiết War</button>' +
        '<a class="btn btn-ghost btn-sm btn-war2-link" href="https://royaleapi.com/player/' + encodeURIComponent(String(m.tag || '').replace('#', '')) + '#cw2-history-chart" target="_blank" rel="noopener noreferrer" aria-label="Mở lịch sử War 2 của thành viên trên RoyaleAPI" title="Mở lịch sử Clan Wars 2 trên RoyaleAPI">War 2 ↗</a>' +
        '</div><span class="sr-only">' + String(m.reason || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</span></td>' +
      '</tr>';
  }).join('');
  tbody.querySelectorAll('.btn-war2-link').forEach(link => {
    link.addEventListener('click', e => e.stopPropagation());
  });
  tbody.querySelectorAll('.member-row-clickable').forEach(tr => {
    tr.addEventListener('click', () => {
      selectedMemberTag = tr.dataset.tag;
      const m = currentClan.members.find(x => x.tag === selectedMemberTag);
      renderCW2Panel(m);
      renderTable(currentClan);
      document.getElementById('cw2-history-panel')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}
renderTable(currentClan);

function statusBadge(s) {
  const map = {
    good: ['badge-good', 'Ưu tú'],
    warning: ['badge-warning', 'Cảnh báo'],
    average: ['badge-average', 'Trung bình'],
    unknown: ['badge-unknown', 'Chưa đủ dữ liệu'],
    kick: ['badge-kick', 'Đề xuất xét Kick']
  };
  const [cls, label] = map[s] || ['badge-warning', s];
  return '<span class="badge ' + cls + '">' + label + '</span>';
}

(function updateStatusLabels() {
  const filterSel = document.getElementById('filter-status');
  if (filterSel) {
    const optGood = filterSel.querySelector('option[value="good"]');
    const optWarn = filterSel.querySelector('option[value="warning"]');
    const optKick = filterSel.querySelector('option[value="kick"]');
    if (optGood) optGood.textContent = 'Ưu tú';
    if (optWarn) optWarn.textContent = 'Cảnh báo';
    if (optKick) optKick.textContent = 'Đề xuất xét Kick';
    upgradeCustomSelects();
  }
  if (currentClan && Array.isArray(currentClan.members)) {
    currentClan.members.forEach(m => {
      if (m.status === 'warning') m.statusLabel = m.warEvaluation?.statusLabel || 'Cảnh báo';
      else if (m.status === 'average') m.statusLabel = 'Trung bình';
      else if (m.status === 'unknown') m.statusLabel = 'Chưa đủ dữ liệu';
      else if (m.status === 'kick') m.statusLabel = 'Đề xuất xét Kick';
      else if (m.status === 'good') m.statusLabel = 'Ưu tú';
    });
    render();
  }
})();

(function enableFullAutoSync() {
  document.querySelectorAll('.nav-controls').forEach(el => el.remove());
  const updateSyncBadge = () => {
    const el = document.getElementById('auto-sync-text');
    if (el) {
      const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      el.textContent = 'Tự động đồng bộ & lưu dữ liệu · Cập nhật ' + now;
    }
  };
  updateSyncBadge();
  setInterval(() => {
    fetchClan().catch(() => {});
  }, 60000);
})();

function statusBadge(s, member) {
  if (s === 'warning' && member?.warEvaluation?.priorClanKickPriority === true) {
    return '<span class="badge badge-warning" title="Hai kỳ War liên tiếp ở clan trước ghi nhận 0 Deck">Cảnh báo · Ưu tiên xét Kick</span>';
  }
  const map = { good: ['badge-good', 'Ưu tú'], average: ['badge-average', 'Trung bình'], warning: ['badge-warning', 'Cảnh báo'], kick: ['badge-kick', 'Đề xuất xét Kick'], unknown: ['badge-unknown', 'Chưa đủ dữ liệu'] };
  const [cls, label] = map[s] || ['badge-warning', s];
  return '<span class="badge ' + cls + '">' + label + '</span>';
}

function buildPodiumCard(m, cls, crest, crown) {
  if (!m) return '';
  const ranking = m.eliteRanking;
  if (!ranking?.qualified) return '';
  return '<div class="podium-card ' + cls + '" data-tag="' + m.tag + '">' +
    '<div class="podium-rank-crest">' + crest + '</div>' +
    '<div class="podium-avatar-wrap">' + crown + '<span>' + (m.name || 'W').slice(0, 2).toUpperCase() + '</span></div>' +
    '<div class="podium-name">' + m.name + '</div>' +
    '<div class="podium-meta">' + m.roleLabel + ' · <span class="tag-mono">' + m.tag + '</span></div>' +
    '<div class="podium-fame-Main" aria-label="' + ranking.score.toFixed(1) + ' trên 100 điểm tổng hợp"><span class="podium-score-value">' + ranking.score.toFixed(1) + '</span><span class="podium-score-unit">/100 điểm tổng hợp</span></div>' +
    '<div class="podium-metrics">' +
    '<span class="podium-metric-pill">⚔️ War TB ' + Math.round(ranking.avgWarFame).toLocaleString('en-US') +
      ' Fame · ' + ranking.verifiedWeeks + '/' + ranking.windowWeeks + ' kỳ</span>' +
    '<span class="podium-metric-pill">🎁 ' + ranking.donations.toLocaleString('en-US') + ' Donate</span>' +
    '<span class="podium-metric-pill">🏆 ' + ranking.trophies.toLocaleString('en-US') + ' cúp</span>' +
    '</div></div>';
}

function renderTop3Podium(clan) {
  if (!clan || !Array.isArray(clan.members) || clan.members.length < 3) return;
  let sec = document.getElementById('top3-podium-section');
  if (!sec) {
    sec = document.createElement('section');
    sec.id = 'top3-podium-section';
    sec.className = 'podium-section';
    const ref = document.getElementById('cw2-clan-panel') || document.getElementById('cw2-history-panel') || document.querySelector('.toolbar-bento');
    if (ref && ref.parentNode) ref.parentNode.insertBefore(sec, ref);
  }
  const top = window.WintertimeEliteRanking.rankMembers(clan.members).slice(0, 3);
  sec.innerHTML = '<div class="podium-header"><span class="podium-eyebrow">★ WINTERTIME ELITE · TỔNG HỢP ★</span><h2 class="podium-title">Top 3 Thành Viên Ưu Tú</h2></div><div class="podium-stage">' +
    buildPodiumCard(top[1], 'podium-2nd', '🥈 2ND · Á QUÂN', '') +
    buildPodiumCard(top[0], 'podium-1st', '🏆 1ST · MVP CHỦ LỰC', '<span class="podium-crown">👑</span>') +
    buildPodiumCard(top[2], 'podium-3rd', '🥉 3RD · HẠNG BA', '') + '</div>';
  sec.querySelectorAll('.podium-card').forEach(c => c.addEventListener('click', () => {
    selectedMemberTag = c.dataset.tag;
    const m = currentClan.members.find(x => x.tag === selectedMemberTag);
    if (m) { renderCW2Panel(m); renderTable(currentClan); document.getElementById('cw2-history-panel')?.scrollIntoView({ behavior: 'smooth' }); }
  }));
}

function buildWeeklyWarCard(m, cls, crest, crown) {
  if (!m || !Number.isFinite(m.warEvaluation?.latestFame)) return '';
  const week = m.warEvaluation;
  return '<div class="podium-card ' + cls + '" data-tag="' + m.tag + '">' +
    '<div class="podium-rank-crest">' + crest + '</div>' +
    '<div class="podium-avatar-wrap">' + crown + '<span>' + (m.name || 'W').slice(0, 2).toUpperCase() + '</span></div>' +
    '<div class="podium-name">' + m.name + '</div>' +
    '<div class="podium-meta">' + m.roleLabel + ' · <span class="tag-mono">' + m.tag + '</span></div>' +
    '<div class="podium-fame-Main">🏅 ' + week.latestFame.toLocaleString('en-US') + ' Fame</div>' +
    '<div class="podium-metrics">' +
    '<span class="podium-metric-pill">⚔️ ' + (week.latestDecks == null ? '—' : week.latestDecks) + ' Deck</span>' +
    '<span class="podium-metric-pill">📅 ' + (week.latestSeason || 'War gần nhất') + '</span>' +
    '</div></div>';
}

function renderWeeklyWarPodium(clan) {
  if (!clan || !Array.isArray(clan.members)) return;
  let sec = document.getElementById('top3-weekly-section');
  if (!sec) {
    sec = document.createElement('section');
    sec.id = 'top3-weekly-section';
    sec.className = 'podium-section';
    const eliteSection = document.getElementById('top3-podium-section');
    if (eliteSection?.parentNode) eliteSection.parentNode.insertBefore(sec, eliteSection.nextSibling);
    else document.querySelector('main')?.prepend(sec);
  }
  const top = window.WintertimeWarEvaluation.rankByLatestWar(clan.members).slice(0, 3);
  const week = clan.warSeasons?.[0] || clan.cw2ClanHistory?.[0] || {};
  const date = /^\d{4}-\d{2}-\d{2}$/.test(week.date || '')
    ? week.date.slice(8, 10) + '/' + week.date.slice(5, 7) + '/' + week.date.slice(0, 4) : '—';
  sec.innerHTML = '<div class="podium-header"><span class="podium-eyebrow">★ WINTERTIME · WAR TUẦN ★</span>' +
    '<h2 class="podium-title">Top 3 Thành Viên War của Tuần</h2>' +
    '<p class="meta-decks-sub">Kỳ War đã kết thúc gần nhất: ' + (week.season || '—') + ' · ' + date + '</p></div>' +
    '<div class="podium-stage">' +
    buildWeeklyWarCard(top[1], 'podium-2nd', '🥈 2ND · Á QUÂN', '') +
    buildWeeklyWarCard(top[0], 'podium-1st', '🏆 1ST · WAR MVP', '<span class="podium-crown">👑</span>') +
    buildWeeklyWarCard(top[2], 'podium-3rd', '🥉 3RD · HẠNG BA', '') + '</div>';
  sec.querySelectorAll('.podium-card').forEach(card => card.addEventListener('click', () => {
    selectedMemberTag = card.dataset.tag;
    const member = currentClan.members.find(x => x.tag === selectedMemberTag);
    if (member) {
      renderCW2Panel(member);
      renderTable(currentClan);
      document.getElementById('cw2-history-panel')?.scrollIntoView({ behavior: 'smooth' });
    }
  }));
}

const _origRenderFn = render;
render = function() {
  const kpiGood = document.querySelector('.kpi-good .kpi-label');
  if (kpiGood) kpiGood.textContent = 'Thành viên Ưu tú';
  const optGood = document.querySelector('#filter-status option[value="good"]');
  if (optGood) optGood.textContent = 'Ưu tú';
  _origRenderFn();
  renderTop3Podium(currentClan);
  renderWeeklyWarPodium(currentClan);
};
render();

const kpiKickLbl = document.querySelector('.kpi-kick .kpi-label');
if (kpiKickLbl) kpiKickLbl.textContent = 'Đề xuất xét Kick';

function bindDropdownSearchInput(inp, menu, empty) {
  ['click', 'keydown'].forEach(ev => inp.addEventListener(ev, e => e.stopPropagation()));
  inp.addEventListener('input', () => {
    const q = inp.value.toLowerCase().trim();
    let vis = 0;
    menu.querySelectorAll('.custom-dropdown-item').forEach(it => {
      const ok = !q || it.textContent.toLowerCase().includes(q);
      it.style.display = ok ? '' : 'none';
      if (ok) vis++;
    });
    empty.hidden = vis > 0;
  });
}

const _baseUpgradeSelects = upgradeCustomSelects;
upgradeCustomSelects = function() {
  _baseUpgradeSelects();
  const wrap = document.getElementById('cw2-member-select')?.closest('.custom-dropdown');
  const menu = wrap?.querySelector('.custom-dropdown-menu');
  if (!menu || menu.querySelector('.custom-dropdown-search')) return;
  const sw = document.createElement('div');
  sw.className = 'custom-dropdown-search-wrap';
  sw.innerHTML = '<input type="text" class="custom-dropdown-search" placeholder="🔍 Tìm thành viên hoặc #tag..." autocomplete="off">';
  const empty = document.createElement('div');
  empty.className = 'custom-dropdown-empty';
  empty.hidden = true;
  empty.textContent = 'Không tìm thấy thành viên';
  menu.prepend(empty);
  menu.prepend(sw);
  bindDropdownSearchInput(sw.querySelector('input'), menu, empty);
};
upgradeCustomSelects();

const _prevTop3 = renderTop3Podium;
renderTop3Podium = function(clan) {
  _prevTop3(clan);
  const t = document.querySelector('#top3-podium-section .podium-title');
  if (t) t.textContent = 'Top 3 Thành Viên Ưu Tú';
};
document.querySelector('#cw2-member-select')?.closest('.custom-dropdown')?.querySelector('.custom-dropdown-trigger')?.addEventListener('click', () => {
  const inp = document.querySelector('#cw2-member-select')?.closest('.custom-dropdown')?.querySelector('.custom-dropdown-search');
  if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input')); setTimeout(() => inp.focus(), 20); }
});
currentClan = CA.analyzeClan(currentClan);
render();

function renderMetaDecks() {
  const sec = document.getElementById('meta-decks-section');
  const decks = CA.TOP_META_DECKS || [];
  if (!sec || !decks.length) return;
  sec.innerHTML = '<div class="meta-decks-head"><div><h2 class="meta-decks-title">?? Top 10 Deck Dang Meta (Top Ranked � 7 Ng�y)</h2><div class="meta-decks-sub">Ngu?n: RoyaleAPI TopRanked PvP � X?p theo Rating cao nh?t 7 ng�y qua</div></div></div><div class="meta-decks-grid">' +
    decks.map(d => '<div class="meta-deck-card"><div class="meta-deck-top"><span class="meta-deck-name"><span class="meta-deck-rank">#' + d.rank + '</span>' + d.name + '</span><a class="meta-pill" href="https://royaleapi.com/decks/stats/' + d.cards.join(',') + '" target="_blank" rel="noopener">Chi ti?t ?</a></div></div><div class="meta-cards-row">' +
      d.cards.map(c => '<div class="meta-card-slot" title="' + c + '"><img src="https://raw.githubusercontent.com/RoyaleAPI/cr-api-assets/master/cards-150/' + c + '.png" alt="' + c + '" loading="lazy"></div>').join('') + '</div></div>').join('') + '</div>';
}
renderMetaDecks();
renderTop3Podium = function(clan) {
  _prevTop3(clan);
  const t = document.querySelector('#top3-podium-section .podium-title');
  if (t) t.textContent = 'Top 3 Thành Viên Ưu Tú';
};
renderTop3Podium(currentClan);
const mhTitle = document.querySelector('#meta-decks-section .meta-decks-title');
if (mhTitle) mhTitle.textContent = '🔥 Top 10 Deck Đang Meta (Top Ranked · 7 Ngày)';
const mhSub = document.querySelector('#meta-decks-section .meta-decks-sub');
if (mhSub) mhSub.textContent = 'Nguồn: RoyaleAPI TopRanked PvP · Xếp theo Rating cao nhất 7 ngày qua';
document.querySelectorAll('#meta-decks-section .meta-deck-badges a.meta-pill').forEach(a => { a.textContent = 'Chi tiết ↗'; });
renderMetaDecks = function() {
  const sec = document.getElementById('meta-decks-section');
  const decks = CA.TOP_META_DECKS || [];
  if (!sec || !decks.length) return;
  const cdn = 'https://cdns3.royaleapi.com/cdn-cgi/image/w=150,h=180,format=auto/static/img/cards/v11-a8e42334/';
  sec.innerHTML = '<div class="meta-decks-head"><div><h2 class="meta-decks-title">🔥 Top 10 Deck Đang Meta (Ultimate Champion · 7d Rating)</h2><div class="meta-decks-sub">Nguồn: RoyaleAPI Best Clash Royale Decks (7d · 1,027,925 Games · Sort by Rating)</div></div></div><div class="meta-decks-grid">' +
    decks.map(d => '<div class="meta-deck-card"><div class="meta-deck-top"><span class="meta-deck-name"><span class="meta-deck-rank">#' + d.rank + '</span>' + d.name + '</span><div class="meta-deck-badges"><span class="meta-pill">Rating ' + d.rating + '</span><span class="meta-pill">Usage ' + (d.usage || '1.0%') + '</span><span class="meta-pill meta-pill-win">Wins ' + d.win + '%</span><span class="meta-pill meta-pill-elixir">💧 ' + d.elixir + ' · Cycle ' + d.cycle + '</span><a class="meta-pill" href="https://royaleapi.com/decks/stats/' + d.cards.join(',') + '" target="_blank" rel="noopener">Deck Stats ↗</a></div></div><div class="meta-cards-row">' +
      d.cards.map(c => '<div class="meta-card-slot" title="' + c + '"><img src="' + cdn + c + '.png" alt="' + c + '" loading="lazy"></div>').join('') + '</div></div>').join('') + '</div>';
};
renderMetaDecks();
function isKick2WeeksZero(m) {
  const h = m?.cw2History || [];
  return m?.warEvaluation?.twoVerifiedZeroDecks === true;
}
const _prevRenderTable = renderTable;
renderTable = function(clan) {
  (clan?.members || []).forEach(m => { if (isKick2WeeksZero(m)) m.statusLabel = 'Đề xuất xét Kick'; });
  _prevRenderTable(clan);
  document.querySelectorAll('#member-tbody tr[data-tag]').forEach(tr => {
    const m = clan?.members?.find(x => x.tag === tr.dataset.tag);
    const b = tr.querySelector('.badge-kick');
    if (b && isKick2WeeksZero(m)) { b.className = 'badge badge-kick badge-kick-now'; b.innerHTML = '<span class="kick-icon">⚠️</span> Xét Kick'; }
  });
};
const _prevRenderCW2 = renderCW2Panel;
renderCW2Panel = function(m) {
  if (isKick2WeeksZero(m)) m.statusLabel = 'Đề xuất xét Kick';
  _prevRenderCW2(m);
  const b = document.querySelector('#cw2-player-meta .badge-kick');
  if (b && isKick2WeeksZero(m)) { b.className = 'badge badge-kick badge-kick-now'; b.innerHTML = '<span class="kick-icon">⚠️</span> Xét Kick'; }
};
const _prevRenderMeta = renderMetaDecks;
renderMetaDecks = function() {
  _prevRenderMeta();
  const t = document.querySelector('#meta-decks-section .meta-decks-title');
  if (t) t.textContent = '🔥 Top 10 Deck Meta Season';
  const s = document.querySelector('#meta-decks-section .meta-decks-sub');
  if (s) s.textContent = 'Nguồn: RoyaleAPI';
};
renderMetaDecks();
render();
isKick2WeeksZero = function(m) {
  return m?.warEvaluation?.twoVerifiedZeroDecks === true;
};
currentClan = CA.analyzeClan(currentClan);
function renderClanCW2Panel(clan) {
  if (!clan) return;
  const panel = document.getElementById('cw2-clan-panel');
  if (!panel) return;
  const rangeSel = document.getElementById('cw2-clan-range-select');
  const limit = Number(rangeSel?.value) || 5;
  const fullHist = Array.isArray(clan.cw2ClanHistory) ? clan.cw2ClanHistory : [];
  const slice = fullHist.slice(0, limit);
  const latest = slice[0] || { season: '—', decks: 0, participants: 0, observed: 0, rank: null };


  const verifiedWars = slice.filter(x => x.verified).length;




  const meta = document.getElementById('cw2-clan-meta');
  if (meta) {
    meta.innerHTML =
      '<strong>🏰 Toàn Clan ' + (clan.name || 'WinterTime') + '</strong> ' +
      '<span class="tag-mono">' + (clan.tag || '#GYQJL9GV') + '</span> ' +
      '<span class="role-badge">🏆 ' + (window.WintertimeWarHistory.leagueFromWarTrophies(clan.clanWarTrophies) || 'Chưa rõ giải') + ' · ' + (clan.clanWarTrophies == null ? '— (chưa xác minh)' : clan.clanWarTrophies.toLocaleString('en-US')) + ' Cúp War</span> ' +
      '<span class="badge badge-good">' + (latest.rank == null ? 'Chưa có hạng xác thực' : 'Hạng #' + latest.rank + ' River Race') + '</span>';
  }



  const chartBox = document.getElementById('cw2-clan-chart-box');
  if (chartBox) {
    const hist = slice.slice().reverse();
    const W = 760, H = 184, padL = 46, padR = 20, padT = 26, padB = 34;
    const chartW = W - padL - padR, chartH = H - padT - padB;
    const maxDecks = Math.max(1, ...hist.map(h => Number(h.decks) || 0));
    const y = decks => padT + chartH - (Math.min(decks, maxDecks) / maxDecks) * chartH;
    const bw = chartW / (hist.length || 1);
    let bars = '', labels = '';
    hist.forEach((h, i) => {
      const x = padL + i * bw + bw * 0.28;
      const w = bw * 0.44;
      const decks = Number(h.decks) || 0;
      const top = y(decks);
      bars += '<rect x="' + x + '" y="' + top + '" width="' + w + '" height="' +
        (padT + chartH - top) + '" rx="5" class="cw2-bar ' + (i === hist.length - 1 ? 'cw2-bar-current' : 'cw2-bar-prior') + '"/>';
      bars += '<text x="' + (x + w / 2) + '" y="' + (top - 6) +
        '" class="cw2-bar-value" font-size="11" text-anchor="middle">' + decks + ' Deck</text>';
      labels += '<text x="' + (x + w / 2) + '" y="' + (H - 12) +
        '" class="cw2-bar-label" font-size="11" text-anchor="middle">' + (h.season || '') + '</text>';
    });
    chartBox.innerHTML = '<p class="meta-decks-sub">Tổng Deck theo từng kỳ River Race Log (WarStats · bộ nhớ đệm Clash Royale API); kỳ thiếu nguồn sẽ chỉ dùng Deck quan sát được</p>' +
      '<svg class="cw2-clan-chart" role="img" aria-label="Tổng Deck của các kỳ War đã xác minh" width="100%" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet"><line class="cw2-grid-line" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + (padT + chartH) + '" y2="' + (padT + chartH) + '"/>' + bars + labels + '</svg>';
  }

  const note = document.getElementById('clan-war-source-note');
  if (note) {
    const lastSourceSync = clan.warLogRefreshedAt && Number.isFinite(Date.parse(clan.warLogRefreshedAt))
      ? new Date(clan.warLogRefreshedAt).toLocaleString('vi-VN') : 'chưa rõ';
    note.textContent = verifiedWars + '/' + slice.length +
      ' kỳ có kết quả từ Clash Royale API qua WarStats (bộ nhớ đệm; cập nhật nguồn: ' + lastSourceSync + ')' +
      (clan.warLogStale ? ' · ĐANG DÙNG BẢN ĐỆM CŨ' : '') +
      '. Fame đóng góp = tổng fame của tất cả người tham chiến trong War Log, không bị giới hạn ở mốc thuyền 10.000. Cột Đích War dùng tiến độ thuyền (Colosseum là tuần cuối mùa). Cột Tham gia tính theo các thành viên hiện tại;' +
      ' TB/TV chia theo toàn bộ người đã tham chiến (có thể gồm người đã rời Clan).' +
      ' Fame cá nhân chỉ hiển thị khi có bản ghi xác minh cho từng thành viên; thiếu bản ghi không được tính là 0.';
  }

  const tbody = document.getElementById('cw2-clan-history-tbody');
  if (tbody) {
    tbody.innerHTML = slice.map(h =>
      '<tr>' +
        '<td>' + (h.season || '') + '</td>' +
        '<td>' + (h.date || '') + '</td>' +
        '<td>' + (h.rank == null ? '—' : Number(h.rank) === 1 ? '🥇 1' : ('#' + h.rank)) + '</td>' +
        '<td>' + (h.league || '—') + '</td>' +
        '<td>' + (h.clan || 'WinterTime') + '</td>' +
        '<td title="Số người thuộc Clan hiện tại đã đánh Deck. Tổng người tham chiến trong log: ' + (h.officialParticipants == null ? '—' : h.officialParticipants) + ' (có thể gồm thành viên đã rời Clan)">' + h.participants + '/' + h.membersCount + ' TV</td>' +
        '<td title="' + (h.officialDecks ? 'Tổng Deck lấy từ River Race Log' : 'Deck của thành viên hiện tại') + '">' + (h.decks || 0).toLocaleString('en-US') + '</td>' +
        '<td title="Tổng Fame cộng từ participants[].fame của River Race Log (không phải tiến độ thuyền)"><strong>' + (h.fame == null ? '—' : h.fame.toLocaleString('en-US')) + '</strong></td>' +
        '<td>' + (h.avgPerParticipant == null ? '—' : h.avgPerParticipant.toLocaleString('en-US')) + '</td>' +
        '<td title="Tiến độ thuyền River Race (giới hạn 10.000) hoặc tuần Colosseum">' + (h.raceTarget || 'Chưa xác minh') + '</td>' +
        '<td title="Thay đổi cúp War sau khi kết thúc kỳ"><strong>' + (h.trophyChange == null ? '—' : (h.trophyChange >= 0 ? '+' : '') + h.trophyChange + ' 🏆') + '</strong></td>' +
      '</tr>'
    ).join('');
  }
}

document.getElementById('cw2-clan-range-select')?.addEventListener('change', () => {
  renderClanCW2Panel(currentClan);
});

const _prevRenderCW2WithLink = renderCW2Panel;
renderCW2Panel = function(m) {
  _prevRenderCW2WithLink(m);
  const pLink = document.getElementById('cw2-clan-analytics-link');
  if (pLink && m?.tag) {
    pLink.href = 'https://royaleapi.com/player/' + m.tag.replace('#', '') + '#cw2-history-chart';
    pLink.textContent = 'Mở War 2 ↗';
  }
};

const _prevRenderMain = render;
render = function() {
  _prevRenderMain();
  renderClanCW2Panel(currentClan);
};

render();
fetchClan();
window.handleCardImgErr = function(img, c) {
  const base = String(c || '').replace(/-(ev1|hero)$/, '');
  const step = Number(img.dataset.fb || 0);
  if (step === 0) { img.dataset.fb = '1'; img.src = 'https://cdns3.royaleapi.com/static/img/cards/v11-a8e42334/' + c + '.png'; }
  else if (step === 1) { img.dataset.fb = '2'; img.src = 'https://cdn.jsdelivr.net/gh/RoyaleAPI/cr-api-assets@master/cards-150/' + base + '.png'; }
  else if (step === 2) { img.dataset.fb = '3'; img.src = 'https://raw.githubusercontent.com/RoyaleAPI/cr-api-assets/master/cards-150/' + base + '.png'; }
};
const metaDeckEscape = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

function renderMetaDeckCards(decks, { searchMode = false, images } = {}) {
  const px = 'https://wsrv.nl/?url=cdns3.royaleapi.com/static/img/cards/v11-a8e42334/';
  return decks.filter(d => Array.isArray(d.cards) && d.cards.length === 8 && d.cards.every(c => /^[a-z0-9-]+$/.test(c))).map(d => {
    const rank = !searchMode && d.rank != null ? '<span class="meta-deck-rank">#' + metaDeckEscape(d.rank) + '</span>' : '';
    const copy = /^(?:\d{8};){7}\d{8}$/.test(d.copy || '') ? 'https://link.clashroyale.com/deck/en?deck=' + d.copy :
      /^https:\/\/link\.clashroyale\.com\/deck\//.test(d.copyUrl || '') ? d.copyUrl : '';
    return '<div class="meta-deck-card"><div class="meta-deck-top"><span class="meta-deck-name">' + rank + metaDeckEscape(d.name) +
      '</span><div class="meta-deck-badges">' +
      (d.rating != null ? '<span class="meta-pill">Rating ' + metaDeckEscape(d.rating) + '</span>' : '') +
      (d.usage ? '<span class="meta-pill">Usage ' + metaDeckEscape(d.usage) + '</span>' : '') +
      (d.win != null ? '<span class="meta-pill meta-pill-win">Wins ' + metaDeckEscape(d.win) + '%</span>' : '') +
      (d.elixir != null ? '<span class="meta-pill meta-pill-elixir">💧 ' + metaDeckEscape(d.elixir) +
        (d.cycle != null ? ' · Cycle ' + metaDeckEscape(d.cycle) : '') + '</span>' : '') +
      (copy ? '<a class="meta-pill meta-pill-copy-deck" href="' + metaDeckEscape(copy) + '" target="_blank" rel="noopener">Copy Deck ↗</a>' : '') +
      '<a class="meta-pill" href="https://royaleapi.com/decks/stats/' + d.cards.join(',') + '" target="_blank" rel="noopener">Deck Stats ↗</a></div></div>' +
      '<div class="meta-cards-row">' + d.cards.map((card, index) => {
        const image = d.cardImages?.[index];
        const imagePath = images?.[card];
        const imgSrc = /^https:\/\//.test(image || '') ? image :
          /^\/cards\/[\w-]+\.webp\?v=\d+$/.test(imagePath || '') ? 'https://royaletrack.com' + imagePath :
          /^https:\/\/api-assets\.clashroyale\.com\/(?:cards|cardevolutions|cardheroes)\/\d+\/[\w-]+\.png$/.test(imagePath || '') ? imagePath :
          px + card + '.png&w=150&output=png';
        return '<div class="meta-card-slot" title="' + card + '"><img src="' + metaDeckEscape(imgSrc) + '" alt="' + card +
          '" loading="lazy" referrerpolicy="no-referrer" decoding="async" onerror="window.handleCardImgErr(this,\'' + card + '\')"></div>';
      }).join('') + '</div></div>';
  }).join('');
}

let metaDeckSearchView;
renderMetaDecks = function() {
  const sec = document.getElementById('meta-decks-section');
  const decks = CA.TOP_META_DECKS || [];
  if (!sec) return;
  const syncTime = lastUpdated instanceof Date ? (' · Cập nhật ' + lastUpdated.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })) : '';
  if (!sec.querySelector('[data-top-decks]')) {
    sec.innerHTML = '<div class="meta-decks-head"><div><h2 class="meta-decks-title">🔥 Deck Meta Season</h2><div class="meta-decks-sub"></div></div></div><div class="meta-decks-grid" data-top-decks></div>';
    if (typeof WintertimeDeckSearch !== 'undefined') {
      metaDeckSearchView = WintertimeDeckSearch.mount(sec, { getDecks: () => CA.TOP_META_DECKS || [], renderDecks: renderMetaDeckCards });
    }
  }
  sec.querySelector('.meta-decks-head .meta-decks-sub').textContent = 'Nguồn Top 10: RoyaleTrack Meta (cập nhật theo cache nguồn)' + syncTime;
  sec.querySelector('[data-top-decks]').innerHTML = renderMetaDeckCards(decks);
  metaDeckSearchView?.refresh();
};
renderMetaDecks();
renderSummary = function(clan) {
  const el = document.getElementById('clan-summary');
  if (!el) return;
  const avg = Math.round(clan?.avgScore || 0);
  const cScore = (clan?.rawClanScore == null ? '—' : clan.rawClanScore.toLocaleString('en-US'));
  const wTrophies = (clan?.clanWarTrophies == null ? '—' : clan.clanWarTrophies.toLocaleString('en-US'));
  el.innerHTML =
    '<div class="hero-stats">' +
      '<div><span class="kpi-label">Điểm Clan (ước tính)</span><strong>' + cScore + '</strong></div>' +
      '<div><span class="kpi-label">Cúp War</span><strong>' + wTrophies + '</strong></div>' +
      '<div><span class="kpi-label">Điểm TB nội bộ</span><strong>' + avg + '/100</strong></div>' +
      renderVietnamWarRankKpi() +
    '</div>' +
    '<div class="health-bar"><div class="health-fill" style="width:' + avg + '%"></div></div>';
};
const _prevTop3Mvp = renderTop3Podium;
renderTop3Podium = function(clan) {
  _prevTop3Mvp(clan);
  const c1 = document.querySelector('#top3-podium-section .podium-1st .podium-rank-crest');
  if (c1) c1.textContent = '🏆 1ST · MVP DẪN ĐẦU';
};
render();
(function mountWinterTimeMarquee() {
  if (document.getElementById('wt-marquee-bar')) return;
  const main = document.querySelector('.bento-main');
  if (!main) return;
  const items = [
    '❄️ Đại gia đình WinterTime: <span class="wt-marquee-grad">Chúc anh em chơi game vui vẻ, leo rank vù vù, mở rương toàn thẻ ngon!</span>',
    '<span class="wt-marquee-grad">Nhớ đánh đủ 4 Deck War nhé anh em</span>',
    '👑 Tinh thần BiG Familie: <span class="wt-marquee-grad">Thắng không kiêu, bại không cay, thả emote HEHEHEHA văn minh lịch sự!</span>',
    '🎁 Góc đồng đội: <span class="wt-marquee-grad">Chăm chỉ xin thẻ và Donate đều tay để cả Clan cùng max bài lấy Top 1 War!</span>'
  ];
  const row = items.map(t => '<span class="wt-marquee-item">' + t + '</span>').join('');
  const bar = document.createElement('div');
  bar.id = 'wt-marquee-bar';
  bar.className = 'wt-marquee-bar';
  bar.innerHTML = '<div class="wt-marquee-track">' + row + row + '</div>';
  const hero = main.querySelector('.hero');
  if (hero && hero.nextSibling) main.insertBefore(bar, hero.nextSibling);
  else main.prepend(bar);
})();
(function updateMarqueeText() {
  const track = document.querySelector('#wt-marquee-bar .wt-marquee-track');
  if (!track) return;
  const items = [
    '❄️ Đại gia đình WinterTime: <span class="wt-marquee-grad">Chúc anh em chơi game vui vẻ, leo rank vù vù, mở rương toàn thẻ ngon!</span>',
    '<span class="wt-marquee-grad">Nhớ đánh đủ 4 Deck War nhé anh em</span>',
    '👑 Tinh thần BiG Familie: <span class="wt-marquee-grad">Thắng không kiêu, bại không cay, thả emote HEHEHEHA văn minh lịch sự!</span>',
    '🎁 Góc đồng đội: <span class="wt-marquee-grad">Chăm chỉ xin thẻ và Donate đều tay để cả Clan cùng max bài lấy Top 1 War!</span>'
  ];
  const row = items.map(t => '<span class="wt-marquee-item">' + t + '</span>').join('');
  track.innerHTML = row + row;
})();
/* brand markup is static in index.html; falling-snow layer removed */
renderSummary = function(clan) {
  const el = document.getElementById('clan-summary');
  if (!el) return;
  const avg = Math.round(clan?.avgScore || 0);
  const cnt = clan?.counts || { good: 0, warning: 0, kick: 0 };
  const total = clan?.members?.length || 0;
  const cScore = (clan?.rawClanScore == null ? '—' : clan.rawClanScore.toLocaleString('en-US'));
  const wTrophies = (clan?.clanWarTrophies == null ? '—' : clan.clanWarTrophies.toLocaleString('en-US'));
  document.querySelectorAll('.kpi-grid').forEach(g => { g.style.display = 'none'; });
  el.innerHTML =
    '<div class="hero-stats hero-stats-unified">' +
      '<div><span class="kpi-label">Điểm Clan (ước tính)</span><strong id="kpi-clan-score">' + cScore + '</strong></div>' +
      '<div><span class="kpi-label">Cúp War</span><strong id="kpi-war-trophies">' + wTrophies + '</strong></div>' +
      '<div><span class="kpi-label">Điểm TB nội bộ</span><strong>' + avg + '/100</strong></div>' +
      '<div><span class="kpi-label">Thành viên WinterTime</span><strong id="kpi-members">' + total + '/50</strong></div>' +
      '<div><span class="kpi-label">Thành viên Ưu tú</span><strong id="kpi-good">' + (cnt.good || 0) + '</strong></div>' +
      '<div><span class="kpi-label">Trung bình</span><strong id="kpi-average">' + (cnt.average || 0) + '</strong></div>' +
      '<div><span class="kpi-label">Cảnh báo</span><strong id="kpi-warning">' + (cnt.warning || 0) + '</strong></div>' +
      '<div><span class="kpi-label">Đề xuất xét Kick</span><strong id="kpi-kick">' + (cnt.kick || 0) + '</strong></div>' +
      '<div><span class="kpi-label">Chưa đủ dữ liệu</span><strong id="kpi-unknown">' + (cnt.unknown || 0) + '</strong></div>' +
      renderVietnamWarRankKpi() +
    '</div>' +
    '<div class="health-bar"><div class="health-fill" style="width:' + avg + '%"></div></div>';
};
render();
let priorClanAuditPromise, priorClanAuditFetchedAt = 0;
const priorClanAuditUrl = 'https://raw.githubusercontent.com/songvedem260597/royaleapi/war-audit-data/prior-clan-war-data.json';
const liveClanSnapshotUrl = 'https://raw.githubusercontent.com/songvedem260597/royaleapi/war-audit-data/live-clan-data.json';
function priorClanAuditTimestamp(audit, now = Date.now()) {
  const at = Date.parse(audit?.checkedAt);
  return audit?.version === 1 && audit.members && typeof audit.members === 'object' && !Array.isArray(audit.members) &&
    Number.isFinite(at) && at <= now + 300_000 && now - at <= 14 * 86_400_000 ? at : -Infinity;
}
function loadPriorClanWarAudit(isExternalHost) {
  if (!priorClanAuditPromise || Date.now() - priorClanAuditFetchedAt >= 300_000) {
    priorClanAuditFetchedAt = Date.now();
    const read = url => fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(3500) })
      .then(response => response.ok ? response.json() : null).catch(() => null);
    const bundled = read('./prior-clan-war-data.json');
    priorClanAuditPromise = isExternalHost ? read(priorClanAuditUrl).then(async latest => {
      const fallback = await bundled;
      return priorClanAuditTimestamp(latest) >= priorClanAuditTimestamp(fallback) ? latest : fallback;
    }) : bundled;
  }
  return priorClanAuditPromise;
}
fetchClan = async function() {
  const ts = Date.now();
  const isExternalHost = typeof location !== 'undefined' && (location.hostname === 'wintertime.site' || location.hostname === 'www.wintertime.site' || location.hostname === 'wintertime.muatenmien.store' || location.hostname.endsWith('.github.io'));
  const priorAudit = loadPriorClanWarAudit(isExternalHost);
  const urls = isExternalHost
    ? [
        'https://codexpro.muatenmien.store/api/royale-proxy/clans/%23GYQJL9GV?t=' + ts,
        liveClanSnapshotUrl + '?t=' + ts,
        './wintertime-data.json?t=' + ts
      ]
    : [
        '/api/royale-proxy/clans/%23GYQJL9GV?t=' + ts,
        'https://codexpro.muatenmien.store/api/royale-proxy/clans/%23GYQJL9GV?t=' + ts,
        liveClanSnapshotUrl + '?t=' + ts,
        './wintertime-data.json?t=' + ts
      ];
  for (const u of urls) {
    try {
      const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const d = await r.json();
        if (d && Array.isArray(d.members) && d.members.length) {
          const isFallbackRoster = u.includes('wintertime-data.json');
          const audit = isFallbackRoster ? null : await priorAudit;
          const asOf = Date.now();
          const availableAudit = priorClanAuditTimestamp(audit, asOf) > -Infinity ? audit : null;
          const providerAudit = priorClanAuditTimestamp(d.priorClanWarAudit, asOf) > priorClanAuditTimestamp(availableAudit, asOf)
            ? d.priorClanWarAudit : availableAudit;
          currentClan = CA.analyzeClan({ ...d, priorClanAuditAsOf: new Date(asOf).toISOString(),
            priorClanWarAudit: isFallbackRoster ? null : providerAudit });
          lastUpdated = new Date();
          saveClanDatabase(currentClan);
          render();
          renderMetaDecks();
          const warDate = d.warSeasonsMeta?.[0]?.date;
          const fallback = isFallbackRoster;
          const stale = !isLatestCompletedWarWeek(warDate);
          updateLastUpdatedUI(lastUpdated, {
            warDate, fallback, stale,
            verifiedWars: (d.warSeasonsMeta || []).filter(x => x.aggregatesVerified).length,
            individualFameUnknown: d.warHistoryQuality?.fame === 'individual-unavailable',
            individualFameKnown: (d.members || []).filter(m => m.cw2History?.[0]?.fameVerified).length,
            warLogStale: Boolean(d.warLogStale)
          });
          updateLiveIndicator(!fallback && !stale && !d.warLogStale);
          return;
        }
      }
    } catch (e) {}
  }
  render();
  renderMetaDecks();
  updateLiveIndicator(false);
  updateLastUpdatedUI(new Date(), { fallback: true, stale: true, warDate: currentClan?.warSeasons?.[0]?.date });
};
fetchClan();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (!lastUpdated || (Date.now() - lastUpdated.getTime() > 15000)) {
      fetchClan();
    }
  }
});

/* ===== Mobile 60fps performance optimizer ===== */
(function optimizeMobilePerformance() {
  'use strict';
  var isMobile = false;
  try {
    isMobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
  } catch (e) { isMobile = false; }

  // (1) Remove snow layer on mobile to free GPU
  function removeSnowLayer() {
    if (!isMobile) return;
    var snow = document.getElementById('wt-snow-layer');
    if (snow && snow.parentNode) snow.parentNode.removeChild(snow);
  }

  // (2) Lazy-load + async decode all images
  function optimizeImages(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var imgs = scope.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (!img.hasAttribute('loading')) img.setAttribute('loading', 'lazy');
      if (!img.hasAttribute('decoding')) img.setAttribute('decoding', 'async');
    }
  }

  // (3) Passive listeners for smooth scrolling on iOS/Android
  function addPassiveListeners() {
    var opts = { passive: true, capture: false };
    try {
      window.addEventListener('touchstart', function () {}, opts);
      window.addEventListener('touchmove', function () {}, opts);
      window.addEventListener('scroll', function () {}, opts);
      document.addEventListener('touchstart', function () {}, opts);
      document.addEventListener('scroll', function () {}, opts);
    } catch (e) {
      window.addEventListener('touchstart', function () {}, false);
      window.addEventListener('scroll', function () {}, false);
    }
  }

  function init() {
    removeSnowLayer();
    optimizeImages(document);
    addPassiveListeners();

    // Lightweight MutationObserver to catch re-rendered images
    if (typeof MutationObserver !== 'undefined') {
      var pending = false;
      var observer = new MutationObserver(function (mutations) {
        if (pending) return;
        pending = true;
        (window.requestAnimationFrame || function (cb) { setTimeout(cb, 16); })(function () {
          pending = false;
          for (var i = 0; i < mutations.length; i++) {
            var m = mutations[i];
            if (m.addedNodes && m.addedNodes.length) {
              for (var j = 0; j < m.addedNodes.length; j++) {
                var node = m.addedNodes[j];
                if (node.nodeType === 1) {
                  if (node.tagName === 'IMG') {
                    if (!node.hasAttribute('loading')) node.setAttribute('loading', 'lazy');
                    if (!node.hasAttribute('decoding')) node.setAttribute('decoding', 'async');
                  }
                  if (node.querySelectorAll) optimizeImages(node);
                }
              }
            }
          }
        });
      });
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }

    // Re-run after full load in case of late renders
    window.addEventListener('load', function () {
      removeSnowLayer();
      optimizeImages(document);
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

/* Randomized once per page view: independent snow layers fall at different
   speeds and start from different horizontal offsets / animation phases.
   Crystal sizes, blue shades and opacities vary inside their shared SVG. */
(function randomizeTitleSnow() {
  const layers = document.querySelectorAll('#hero-title .hero-snow-layer');
  const durationBands = [[7, 9], [9.5, 12.5], [13, 16], [17, 21]];
  layers.forEach((layer, index) => {
    const band = durationBands[index] || [10, 19];
    const duration = band[0] + Math.random() * (band[1] - band[0]);
    layer.style.setProperty('--snow-duration', duration.toFixed(2) + 's');
    layer.style.setProperty('--snow-delay', (-Math.random() * duration).toFixed(2) + 's');
    layer.style.setProperty('--snow-x', Math.floor(Math.random() * 320) + 'px');
  });
})();

/* Small falling snow across desktop viewport (CodePen-style).
   A single small DOM batch; CSS owns animation, zero JS animation loops. */
(function initDesktopScreenSnow() {
  const eligible = window.matchMedia(
    '(min-width: 821px) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  const MAX_FLAKES = 36;
  let field = null;
  const random = (min, max) => min + Math.random() * (max - min);

  const setPaused = () => {
    if (field) field.classList.toggle('is-paused', document.hidden);
  };
  const create = () => {
    if (field) return;
    field = document.createElement('div');
    field.id = 'wt-screen-snow';
    field.className = 'wt-screen-snow';
    field.setAttribute('aria-hidden', 'true');

    const count = Math.min(MAX_FLAKES,
      Math.max(16, Math.round(window.innerWidth * window.innerHeight / 34000)));
    const fragments = document.createDocumentFragment();
    for (let index = 0; index < count; index++) {
      const flake = document.createElement('span');
      flake.className = 'wt-screen-flake';
      flake.style.setProperty('--snow-left', random(0, 100).toFixed(2) + '%');
      flake.style.setProperty('--snow-size', random(1.5, 3.5).toFixed(2) + 'px');
      flake.style.setProperty('--snow-opacity', random(0.24, 0.68).toFixed(2));
      flake.style.setProperty('--snow-duration', random(10, 22).toFixed(2) + 's');
      flake.style.setProperty('--snow-delay', random(-22, 0).toFixed(2) + 's');
      flake.style.setProperty('--snow-drift', random(-65, 65).toFixed(1) + 'px');
      flake.style.setProperty('--snow-color',
        Math.random() > 0.6 ? '#cbe7f6' : '#f4fbff');
      fragments.appendChild(flake);
    }
    field.appendChild(fragments);
    document.body.appendChild(field);
    setPaused();
  };
  const sync = () => {
    if (!eligible.matches) {
      if (field) {
        field.remove();
        field = null;
      }
      return;
    }
    create();
  };

  if (typeof eligible.addEventListener === 'function') {
    eligible.addEventListener('change', sync);
  } else if (typeof eligible.addListener === 'function') {
    eligible.addListener(sync);
  }
  document.addEventListener('visibilitychange', setPaused);
  sync();
})();

/* Full-height, one-third-width mobile sidebar outside the sticky header. */
(function initMobileNavigation() {
  const button = document.getElementById('mobile-nav-toggle');
  const panel = document.getElementById('mobile-side-panel');
  const closeButton = document.getElementById('mobile-side-close');
  const backdrop = document.getElementById('mobile-nav-backdrop');
  const nav = panel?.querySelector('.mobile-side-links');
  if (!button || !panel || !closeButton || !backdrop || !nav) return;

  const isOpen = () => button.getAttribute('aria-expanded') === 'true';
  const setOpen = (open, restoreFocus = false) => {
    panel.classList.toggle('is-open', open);
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    backdrop.hidden = !open;
    document.body.classList.toggle('mobile-menu-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Đóng menu điều hướng' : 'Mở menu điều hướng');
    if (open) closeButton.focus();
    else if (restoreFocus) button.focus();
  };

  button.addEventListener('click', () => setOpen(!isOpen()));
  closeButton.addEventListener('click', () => setOpen(false, true));
  backdrop.addEventListener('click', () => setOpen(false, true));
  nav.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', event => {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false, true);
    } else if (event.key === 'Tab') {
      const controls = [closeButton, ...nav.querySelectorAll('a')];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1024 && isOpen()) setOpen(false);
  });
})();
