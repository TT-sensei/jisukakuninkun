// 時数集計（期首累計・学期別・ペース・見通し）。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

// ---- 時数管理（期首累計・学期別・ペース・予定/実施） ----

function schoolYearOfDate(dateKey) {
  const date = fromISODate(isValidISODate(dateKey) ? dateKey : toISODate(new Date()));
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

function isCountedSubject(state, subjectId) {
  const subject = getSubject(subjectId);
  if (!subject) return false;
  const overrides = state && state.settings ? state.settings.countSubjects : null;
  if (overrides && typeof overrides[subjectId] === "boolean") return overrides[subjectId];
  return subject.countedDefault !== false;
}

// 学期区切りと年度終了日。未設定（空欄）の項目は表示中の週の年度から
// 一般的な区切りを自動で使う（3学期制: 4/1・9/1・翌1/8、2学期制: 4/1・10/1、
// 年度終了は翌3/31）。設定画面で変更した日付だけが保存される。
function getTermConfig(state) {
  const weekStart = state && state.meta && isValidISODate(state.meta.weekStart)
    ? state.meta.weekStart : toISODate(getMonday());
  const schoolYear = schoolYearOfDate(weekStart);
  const yearStart = schoolYear + "-04-01";
  const settings = (state && state.settings) || {};
  const yearEnd = isValidISODate(settings.yearEndDate) && settings.yearEndDate >= yearStart
    ? settings.yearEndDate : (schoolYear + 1) + "-03-31";
  const system = String(settings.termSystem) === "2" ? "2" : "3";
  const defaults = system === "2"
    ? [yearStart, schoolYear + "-10-01"]
    : [yearStart, schoolYear + "-09-01", (schoolYear + 1) + "-01-08"];
  const labels = system === "2" ? ["前期", "後期"] : ["1学期", "2学期", "3学期"];
  const saved = settings.termStarts || {};
  let starts = defaults.map(function(fallback, index) {
    const value = saved["term" + (index + 1)];
    return isValidISODate(value) ? value : fallback;
  });
  const increasing = starts.every(function(value, index) {
    return index === 0 || value > starts[index - 1];
  });
  // 前年度に設定した開始日が残っている場合は、その年度の初期値に戻す。
  const stale = starts[0] < schoolYear + "-03-01" || starts[starts.length - 1] > yearEnd;
  if (!increasing || stale) starts = defaults.slice();
  const terms = starts.map(function(start, index) {
    let end = yearEnd;
    if (index + 1 < starts.length) {
      const next = fromISODate(starts[index + 1]);
      next.setDate(next.getDate() - 1);
      end = toISODate(next);
    }
    return { id: "term" + (index + 1), label: labels[index], start: start, end: end };
  });
  return { system: system, schoolYear: schoolYear, yearStart: yearStart, yearEnd: yearEnd, terms: terms };
}

function getTermIndexForDate(state, dateKey) {
  if (!isValidISODate(dateKey)) return -1;
  const config = getTermConfig(state);
  for (let i = config.terms.length - 1; i >= 0; i -= 1) {
    if (dateKey >= config.terms[i].start) return i;
  }
  return 0;
}

// 期首累計の基準日。期首累計が1つも入っていない、または基準日が無い場合は
// 二重計上防止の除外を行わず、現行どおり全コマを数える。
function initialHoursCutoff(state) {
  const settings = (state && state.settings) || {};
  const initial = settings.initialHours || {};
  const hasInitial = SUBJECTS.some(function(subject) { return Number(initial[subject.id]) > 0; });
  if (!hasInitial || !isValidISODate(settings.initialHoursDate)) return "";
  return settings.initialHoursDate;
}

function isCountableLessonCell(state, dateKey, rowId, cell) {
  if (!cell || !cell.subject || cell.absent || cell.status === "absent") return false;
  if (!isCountedSubject(state, cell.subject)) return false;
  const date = fromISODate(dateKey);
  if (!(state.settings.weekdays || [1, 2, 3, 4, 5]).includes(date.getDay())) return false;
  const row = getRowDef(rowId, state);
  if (!row || row.type !== "lesson") return false;
  if (row.period > state.settings.periodCount) return false;
  if (state.settings.visible[rowId] === false) return false;
  if (getAnnualHolidayForDate(state, dateKey)) return false;
  return true;
}

function eachCountableLesson(state, callback) {
  Object.keys(state.cells || {}).sort().forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) return;
    const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object" ? state.cells[dateKey] : {};
    for (let period = 1; period <= 8; period += 1) {
      const rowId = "p" + period;
      const cell = normalizeLessonCell(day[rowId]);
      if (isCountableLessonCell(state, dateKey, rowId, cell)) callback(dateKey, cell);
    }
  });
}

// 期間内のコマ数（月集計など）。期首累計の基準日以前は二重計上防止のため除く。
function countLessonsInRange(state, startDate, endDate) {
  const counts = {};
  if (!isValidISODate(startDate) || !isValidISODate(endDate) || startDate > endDate) return counts;
  const cutoff = initialHoursCutoff(state);
  eachCountableLesson(state, function(dateKey, cell) {
    if (dateKey < startDate || dateKey > endDate) return;
    if (cutoff && dateKey <= cutoff) return;
    counts[cell.subject] = (counts[cell.subject] || 0) + 1;
  });
  return counts;
}

// 表示中の週のコマ数（その週の予定として数える。期首累計の除外はしない）。
function countLessonsInWeek(state) {
  const counts = {};
  getWeekDatesFromState(state).forEach(function(date) {
    const dateKey = toISODate(date);
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      const cell = getCell(state, dateKey, rowId);
      if (isCountableLessonCell(state, dateKey, rowId, cell)) {
        counts[cell.subject] = (counts[cell.subject] || 0) + 1;
      }
    }
  });
  return counts;
}

// 年度の時数まとめ。表示中の週より前＝実施、表示中の週以降＝予定。
// 期首累計は実施に含め、基準日が属する学期に入れる。
function summarizeAnnualHours(state) {
  const config = getTermConfig(state);
  const cutoff = initialHoursCutoff(state);
  const weekStart = state.meta.weekStart;
  const initial = (state.settings && state.settings.initialHours) || {};
  const bySubject = {};
  SUBJECTS.forEach(function(subject) {
    bySubject[subject.id] = {
      subject: subject.id,
      counted: isCountedSubject(state, subject.id),
      initial: Math.max(0, Number(initial[subject.id]) || 0),
      done: 0,
      planned: 0,
      terms: config.terms.map(function() { return 0; })
    };
  });
  SUBJECTS.forEach(function(subject) {
    const entry = bySubject[subject.id];
    if (!entry.counted || !entry.initial) return;
    entry.done += entry.initial;
    const baseDate = cutoff || config.yearStart;
    let termIndex = getTermIndexForDate(state, baseDate);
    if (termIndex < 0) termIndex = 0;
    if (termIndex >= entry.terms.length) termIndex = entry.terms.length - 1;
    entry.terms[termIndex] += entry.initial;
  });
  eachCountableLesson(state, function(dateKey, cell) {
    if (dateKey < config.yearStart || dateKey > config.yearEnd) return;
    if (cutoff && dateKey <= cutoff) return;
    const entry = bySubject[cell.subject];
    if (!entry) return;
    if (dateKey < weekStart) entry.done += 1;
    else entry.planned += 1;
    const termIndex = getTermIndexForDate(state, dateKey);
    if (termIndex >= 0 && termIndex < entry.terms.length) entry.terms[termIndex] += 1;
  });
  Object.keys(bySubject).forEach(function(subjectId) {
    const entry = bySubject[subjectId];
    entry.total = entry.done + entry.planned;
  });
  return {
    config: config,
    cutoff: cutoff,
    currentTermIndex: getTermIndexForDate(state, weekStart),
    bySubject: bySubject
  };
}

function timetableWeeklyCounts(state) {
  const counts = {};
  const weekdays = state.settings.weekdays || [1, 2, 3, 4, 5];
  weekdays.forEach(function(day) {
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      if (state.settings.visible["p" + period] === false) continue;
      const subject = state.timetable && state.timetable[day] ? state.timetable[day][period] : "";
      if (subject && getSubject(subject)) counts[subject] = (counts[subject] || 0) + 1;
    }
  });
  return counts;
}

// 残りの授業週数：表示中の週の翌週から年度終了日までの週のうち、
// 休業（長期休業）で表示曜日のすべてが休みになる週を除いた数。
function remainingSchoolWeekStarts(state) {
  const config = getTermConfig(state);
  const weekdays = state.settings.weekdays && state.settings.weekdays.length
    ? state.settings.weekdays : [1, 2, 3, 4, 5];
  const starts = [];
  const monday = fromISODate(state.meta.weekStart);
  monday.setDate(monday.getDate() + 7);
  while (toISODate(monday) <= config.yearEnd) {
    const dates = getWeekDates(toISODate(monday), weekdays).map(toISODate)
      .filter(function(dateKey) { return dateKey <= config.yearEnd; });
    const allClosure = dates.length > 0 && dates.every(function(dateKey) {
      return !!getAnnualClosureForDate(state, dateKey);
    });
    if (dates.length && !allClosure) starts.push(toISODate(monday));
    monday.setDate(monday.getDate() + 7);
  }
  return starts;
}

function remainingSchoolWeeks(state) {
  return remainingSchoolWeekStarts(state).length;
}

// 教科ごとのペース。残り時間は「予定込み見込み基準」（標準−見込み）。
function paceForSubject(state, summary, subjectId, remainingWeeks, weeklyCounts) {
  const target = state.settings.annualHours ? state.settings.annualHours[subjectId] : undefined;
  const entry = summary.bySubject[subjectId];
  if (target === undefined || target === null || !entry || !entry.counted) return null;
  const remaining = target - entry.total;
  const weekly = (weeklyCounts || timetableWeeklyCounts(state))[subjectId] || 0;
  let perWeek = null;
  let judgement;
  if (remaining <= 0) {
    perWeek = 0;
    judgement = remaining === 0 ? "標準時数に到達" : "標準時数を超過";
  } else if (remainingWeeks <= 0) {
    judgement = "要調整（残りの授業週がありません）";
  } else {
    perWeek = remaining / remainingWeeks;
    if (!weekly) judgement = "判定なし（時間割に登録がありません）";
    else if (perWeek <= weekly) judgement = "順調";
    else if (perWeek <= weekly * 1.2) judgement = "やや多め";
    else judgement = "要調整";
  }
  return {
    target: target,
    remaining: remaining,
    remainingWeeks: remainingWeeks,
    perWeek: perWeek,
    weeklyTimetable: weekly,
    judgement: judgement
  };
}

// 年度末の見通し。「このペース」＝登録した時間割どおりに残りの週も
// 授業が入るペースとして計算する。
// 見通し ＝ 予定込み見込み（実施＋入力済みの予定）
//          ＋ 残りの各週で「時間割のコマ数 − その週に予定済みのコマ数」の不足分
// 祝日・休業の日は時間割のコマ数から除き、休業で全曜日休みの週は残りの週に数えない。
// 予定済みの週を二重に数えないため、将来の週を入力済みでも見通しは膨らまない。
function forecastForSubject(state, summary, subjectId, weeklyCounts) {
  const target = state.settings.annualHours ? state.settings.annualHours[subjectId] : undefined;
  const entry = summary.bySubject[subjectId];
  if (target === undefined || target === null || !entry || !entry.counted) return null;
  const weekly = (weeklyCounts || timetableWeeklyCounts(state))[subjectId] || 0;
  const weekStarts = remainingSchoolWeekStarts(state);
  const weekdays = state.settings.weekdays && state.settings.weekdays.length
    ? state.settings.weekdays : [1, 2, 3, 4, 5];
  let added = 0;
  weekStarts.forEach(function(weekStart) {
    let expected = 0;
    let planned = 0;
    getWeekDates(weekStart, weekdays).forEach(function(date) {
      const dateKey = toISODate(date);
      if (dateKey > summary.config.yearEnd) return;
      if (getAnnualHolidayForDate(state, dateKey)) return;
      for (let period = 1; period <= state.settings.periodCount; period += 1) {
        const rowId = "p" + period;
        if (state.settings.visible[rowId] === false) continue;
        if (state.timetable && state.timetable[date.getDay()] &&
            state.timetable[date.getDay()][period] === subjectId) expected += 1;
        const day = state.cells && state.cells[dateKey] ? state.cells[dateKey] : {};
        const cell = normalizeLessonCell(day[rowId]);
        if (cell.subject === subjectId && isCountableLessonCell(state, dateKey, rowId, cell)) {
          planned += 1;
        }
      }
    });
    added += Math.max(0, expected - planned);
  });
  const projected = entry.total + added;
  return {
    target: target,
    plannedTotal: entry.total,
    weeklyTimetable: weekly,
    remainingWeeks: weekStarts.length,
    added: added,
    projected: projected,
    diff: projected - target
  };
}
