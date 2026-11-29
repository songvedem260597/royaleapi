(function initWintertimeWarEvaluation(root) {
  "use strict";
  const valid = v => v != null && v !== "" && Number.isFinite(Number(v));
  const format = v => valid(v) ? Number(v).toLocaleString("en-US") : "—";
  const DAY = 86_400_000;
  const tagPattern = /^#[0289PYLQGRJCUV]{3,12}$/;
  const evidenceSource = 'WarStats mirrored Clash Royale API';
  const isNewJoin = member => String(member?.trackerStatus || '').trim().toLowerCase() === 'mới vào';
  const isoTime = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT/.test(s) ? Date.parse(s) : NaN;

  function reviewPriorClan(member) {
    const unknown = text => ({ priority: false, summary: text });
    const evidence = member?.priorClanWar;
    const currentTag = member?.currentClanTag;
    if (!tagPattern.test(currentTag) || !tagPattern.test(member?.tag) ||
        evidence?.memberTag !== member.tag || evidence?.currentClanTag !== currentTag) {
      return unknown('Chưa có dữ liệu xác minh về War ở clan trước.');
    }
    const at = member.priorClanAuditAsOf ? isoTime(member.priorClanAuditAsOf) : Date.now();
    const checked = isoTime(evidence.checkedAt);
    if (!Number.isFinite(at) || !Number.isFinite(checked) || checked > at + 300_000 || at - checked > 14 * DAY) {
      return unknown('Dữ liệu kiểm tra clan trước đã cũ hoặc chưa xác minh được thời điểm.');
    }
    if (evidence.result === 'source-unavailable') return unknown('Chưa lấy được lịch sử War ở clan trước · Để diện cần xem xét.');
    if (!tagPattern.test(evidence.clanTag) || evidence.clanTag === currentTag || evidence.source !== evidenceSource) {
      return unknown('Chưa rõ clan trước (API chỉ lưu ~30 trận gần nhất) · Để diện cần xem xét.');
    }
    const joined = isoTime(evidence.firstObservedInCurrentAt);
    const firstOld = isoTime(evidence.firstObservedInPriorAt);
    const lastOld = isoTime(evidence.lastObservedInPriorAt);
    if (![joined, firstOld, lastOld].every(Number.isFinite) || firstOld > lastOld || lastOld >= joined ||
        joined > checked || at - joined > 14 * DAY) {
      return unknown('Chưa xác minh đủ khoảng thời gian ở clan trước.');
    }
    const club = String(evidence.clanName || evidence.clanTag).slice(0, 64);
    const context = { clanTag: evidence.clanTag, clanName: club, priority: false };
    const rows = Array.isArray(evidence.wars) ? evidence.wars : [];
    const [newest, older] = rows;
    const t1 = isoTime(newest?.endedAt), t0 = isoTime(older?.endedAt);
    const day = ms => Math.floor(ms / DAY);
    if (rows.length !== 2 || !newest?.season || !older?.season || newest.season === older.season ||
        ![t0, t1].every(Number.isFinite) || day(t1) - day(t0) !== 7 ||
        t1 > lastOld || day(joined) - day(t1) >= 7 || firstOld > t0 - 7 * DAY + 3_600_000 ||
        !rows.every(r => r.recordedInWarLog === true && r.decksVerified === true && Number.isInteger(r.decks) && r.decks >= 0)) {
      return { ...context, summary: `Clan trước: ${club}. Chưa xác minh đủ 2 kỳ War liên tiếp; không tính kỳ thiếu dữ liệu thành 0 Deck.` };
    }
    const priority = newest.decks === 0 && older.decks === 0;
    const dates = rows.map(r => r.endedAt.slice(0, 10).split('-').reverse().join('/'));
    return { ...context, priority, verifiedWars: rows.map((row, i) => ({ date: dates[i], decks: row.decks })),
      summary: `Clan trước: ${club} · ${dates[1]}: ${older.decks} Deck · ${dates[0]}: ${newest.decks} Deck.` +
        (priority ? ' Ưu tiên theo dõi/xét Kick; Leader kiểm tra lại nghỉ phép trước khi quyết định.' : '') };
  }

  function kickReviewCandidates(members) {
    const priority = (Array.isArray(members) ? members : []).filter(m => m?.warEvaluation?.priorClanKickPriority === true);
    const regular = (Array.isArray(members) ? members : []).filter(m => m?.status === 'kick' && m?.warEvaluation?.priorClanKickPriority !== true);
    return [...priority, ...regular];
  }

  // Grade using EVERY verified WinterTime War Log participation available
  // for this individual (not the latest race or a fixed five/ten-race window).
  // Historical gaps are UNKNOWN, not zero. The source does not include an
  // independently verified join date, so never claim complete tenure coverage.
  // Two consecutive fully documented zero-Deck races still trigger review.
  function evaluate(member) {
    const rows = Array.isArray(member?.cw2History) ? member.cw2History : [];
    const latest = rows[0] ?? null, prev = rows[1] ?? null;
    const hasVerifiedFame = row => row?.recordedInWarLog === true &&
      row?.fameVerified === true && valid(row.fame) && Number(row.fame) >= 0;
    const verifiedRows = rows.filter(hasVerifiedFame);
    const verifiedWeeks = verifiedRows.length;
    const averageFame = verifiedWeeks
      ? verifiedRows.reduce((total, row) => total + Number(row.fame), 0) / verifiedWeeks
      : null;
    const actualFame = hasVerifiedFame(latest) ? Number(latest.fame) : null;
    const actualDecks = latest?.recordedInWarLog === true &&
      latest?.decksVerified === true && valid(latest.decks) ? Number(latest.decks) : null;
    const bothDocumentedZero = Boolean(latest?.decksVerified && prev?.decksVerified &&
      latest?.recordedInWarLog && prev?.recordedInWarLog &&
      valid(latest.decks) && valid(prev.decks) && Number(latest.decks) === 0 && Number(prev.decks) === 0);
    const firstVerifiedSeason = verifiedRows[verifiedWeeks - 1]?.season || null;
    const latestVerifiedSeason = verifiedRows[0]?.season || null;
    const priorClanReview = !bothDocumentedZero && averageFame == null && isNewJoin(member)
      ? reviewPriorClan(member) : null;
    const priorClanKickPriority = priorClanReview?.priority === true;

    const reason = bothDocumentedZero
      ? "2 kỳ War đã kết thúc liên tiếp (" + latest.season + ", " + prev.season +
        ") đều ghi nhận 0 Deck; kiểm tra báo nghỉ phép và thời điểm gia nhập"
      : priorClanKickPriority ? priorClanReview.summary : averageFame == null
        ? "Không có Fame cá nhân được xác minh trong War Log; chưa thể xếp loại. Kỳ thiếu bản ghi không đồng nghĩa 0 Fame."
        : "Fame trung bình " + format(Math.round(averageFame)) + " qua " + verifiedWeeks +
          " kỳ War đã xác minh của cá nhân" +
          (firstVerifiedSeason ? " (từ " + firstVerifiedSeason + " đến " + latestVerifiedSeason + ")" : "") +
          "; kỳ gần nhất " + (latest?.season || "—") + ": " + format(actualFame) +
          " Fame, " + format(actualDecks) + " Deck." +
          " Chưa có ngày gia nhập được xác minh; các kỳ không có bản ghi không tính là 0." +
          " Ngưỡng Ưu tú ≥1.600, Trung bình >400, Cảnh báo ≤400.";

    const status = bothDocumentedZero ? "kick"
      : priorClanKickPriority ? "warning" : averageFame == null ? "unknown"
      : averageFame >= 1600 ? "good"
      : averageFame > 400 ? "average" : "warning";
    const labels = {
      kick: "Đề xuất xét Kick", unknown: "Chưa đủ dữ liệu",
      good: "Ưu tú", average: "Trung bình", warning: "Cảnh báo"
    };
    return {
      status, statusLabel: priorClanKickPriority ? 'Cảnh báo · Ưu tiên xét Kick' : labels[status], reason,
      averageFame, averagedWarWeeks: verifiedWeeks,
      firstVerifiedSeason, latestVerifiedSeason,
      latestFame: actualFame, latestDecks: actualDecks,
      latestSeason: latest?.season || null,
      verifiedWeeks, twoVerifiedZeroDecks: bothDocumentedZero,
      priorClanReview, priorClanKickPriority,
      decisionRequiresOfficer: bothDocumentedZero || priorClanKickPriority
    };
  }

  // Weekly podium remains based on the latest verified race alone.
  function rankByLatestWar(members) {
    return (Array.isArray(members) ? members : []).filter(m=>Number.isFinite(m?.warEvaluation?.latestFame))
      .slice().sort((a,b)=>b.warEvaluation.latestFame - a.warEvaluation.latestFame
        || (b.warEvaluation.latestDecks??-1) - (a.warEvaluation.latestDecks??-1)
        || String(a.tag).localeCompare(String(b.tag)));
  }
  const api={evaluate,isNewJoin,kickReviewCandidates,rankByLatestWar};
  root.WintertimeWarEvaluation=api;
  if (typeof module !== "undefined" && module.exports) module.exports=api;
})(typeof window === "undefined" ? globalThis : window);
