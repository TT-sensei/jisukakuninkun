// 来週を作る・単元の進み具合と学習内容・単元候補。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

// ---- 金曜の「来週を作る」 ----
// 時間割の反映 → 年間単元の候補 → 行事の確認、の順に進めるための下見。
// 下見は複製した状態で行い、元の状態は変えない。入力済みのコマは上書きしない。
function nextWeekStartOf(state) {
  const monday = fromISODate(state.meta.weekStart);
  monday.setDate(monday.getDate() + 7);
  return toISODate(monday);
}


// ---- 単元の進み具合と学習内容 ----
// 年間単元にある単元について、「何時間目か」とその時間の学習内容を決める。
// 数え方は単元候補と同じで、欠課と祝日・休業の日は数えない。
// 進捗の確定（unitProgress）は「入力を始める前に進んでいた分」として、
// 実入力のコマ数に足す。確定した単元より前の単元は終わったものとして扱う。
function annualUnitByName(state, subject, unitName) {
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const name = String(unitName || "").trim();
  if (!name) return null;
  return (annual[subject] || []).find(function(unit) { return unit.name === name; }) || null;
}

function confirmedUnitProgress(state, subject, units) {
  const progress = normalizeUnitProgress(state && state.unitProgress)[subject];
  if (!progress || !units || !units.length) return null;
  const index = units.findIndex(function(unit) { return unit.name === progress.unitName; });
  if (index < 0) return null;
  return { index: index, unit: units[index], doneCount: progress.doneCount };
}

function annualUnitContentAt(unit, periodIndex) {
  if (!unit || !Array.isArray(unit.contents)) return "";
  return String(unit.contents[periodIndex - 1] || "");
}

// 対象日より前（同じ年度）に入力済みの単元コマ数を教科ごとに数える。
function enteredUnitCountsBefore(state, beforeDateKey) {
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const schoolYearStart = schoolYearOfDate(beforeDateKey) + "-04-01";
  const progress = {};
  function entryFor(subject) {
    if (!progress[subject]) progress[subject] = { counts: {}, latest: "" };
    return progress[subject];
  }
  Object.keys((state && state.cells) || {}).sort().forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) return;
    if (dateKey < schoolYearStart || dateKey >= beforeDateKey) return;
    if (getAnnualHolidayForDate(state, dateKey)) return;
    const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object"
      ? state.cells[dateKey] : {};
    for (let period = 1; period <= 8; period += 1) {
      const cell = normalizeLessonCell(day["p" + period]);
      if (!cell.subject || cell.absent || cell.status === "absent") continue;
      const name = String(cell.unit || "").trim();
      if (!name) continue;
      if (!(annual[cell.subject] || []).some(function(unit) { return unit.name === name; })) continue;
      const entry = entryFor(cell.subject);
      entry.counts[name] = (entry.counts[name] || 0) + 1;
      entry.latest = name;
    }
  });
  return progress;
}

// 次に候補にする単元と、その何時間目かを決める。
// 前回入力した単元と進捗確定の単元のうち、進んでいるほうから始める。
// どちらも無ければ目安の月が近い単元から。時数に達した単元は次へ進める。
function resolveNextAnnualUnit(state, subject, units, entry, month) {
  if (!units || !units.length) return null;
  const confirmed = confirmedUnitProgress(state, subject, units);
  const latestIndex = units.findIndex(function(unit) { return unit.name === entry.latest; });
  let index;
  if (latestIndex < 0 && !confirmed) {
    let best = 0;
    units.forEach(function(unit, i) {
      if (Math.abs(schoolMonthIndex(unit.month) - schoolMonthIndex(month)) <
          Math.abs(schoolMonthIndex(units[best].month) - schoolMonthIndex(month))) {
        best = i;
      }
    });
    index = best;
  } else {
    index = Math.max(latestIndex, confirmed ? confirmed.index : -1);
  }
  while (index < units.length) {
    const unit = units[index];
    const effective = (confirmed && index === confirmed.index ? confirmed.doneCount : 0) +
      (entry.counts[unit.name] || 0);
    if (unit.hours === undefined || effective < unit.hours) {
      return { unit: unit, index: index, periodIndex: effective + 1 };
    }
    index += 1;
  }
  return null;
}

function unitProgressLabel(index, total) {
  if (!index) return "";
  return total ? index + "/" + total : index + "時間目";
}

// 表示中の週のコマごとの進み具合。キーは "日付|行id"。
// 年間単元に無い単元は、入れた時点に残した unitPeriod があればそれを使う
// （年間単元を含まない共有表示でも進み具合が出るようにするため）。
function unitProgressMapForWeek(state) {
  const result = {};
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const weekStart = state.meta.weekStart;
  const progress = enteredUnitCountsBefore(state, weekStart);
  const counts = {};
  Object.keys(progress).forEach(function(subject) {
    counts[subject] = { ...progress[subject].counts };
  });
  const monday = getMonday(fromISODate(weekStart));
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(monday);
    date.setDate(monday.getDate() + offset);
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    const day = state.cells && state.cells[dateKey] && typeof state.cells[dateKey] === "object"
      ? state.cells[dateKey] : {};
    for (let period = 1; period <= 8; period += 1) {
      const rowId = "p" + period;
      const cell = normalizeLessonCell(day[rowId]);
      if (!cell.subject || cell.absent || cell.status === "absent") continue;
      const name = String(cell.unit || "").trim();
      if (!name) continue;
      const unit = (annual[cell.subject] || []).find(function(item) { return item.name === name; });
      if (!unit) {
        if (cell.unitPeriod > 0) {
          result[dateKey + "|" + rowId] = {
            index: cell.unitPeriod,
            total: cell.unitTotal || 0,
            label: unitProgressLabel(cell.unitPeriod, cell.unitTotal || 0),
            unitName: name
          };
        }
        continue;
      }
      if (!counts[cell.subject]) counts[cell.subject] = {};
      counts[cell.subject][name] = (counts[cell.subject][name] || 0) + 1;
      const confirmed = confirmedUnitProgress(state, cell.subject, annual[cell.subject]);
      const offsetCount = confirmed && confirmed.unit.name === name ? confirmed.doneCount : 0;
      const index = offsetCount + counts[cell.subject][name];
      const total = unit.hours === undefined ? 0 : unit.hours;
      result[dateKey + "|" + rowId] = {
        index: index,
        total: total,
        label: unitProgressLabel(index, total),
        unitName: name
      };
    }
  }
  return result;
}

function unitProgressForCell(state, dateKey, rowId) {
  if (!state || !isValidISODate(dateKey)) return null;
  const monday = toISODate(getMonday(fromISODate(dateKey)));
  if (monday === state.meta.weekStart) {
    return unitProgressMapForWeek(state)[dateKey + "|" + rowId] || null;
  }
  const day = state.cells && state.cells[dateKey] && typeof state.cells[dateKey] === "object"
    ? state.cells[dateKey] : {};
  const cell = normalizeLessonCell(day[rowId]);
  if (!cell.subject || cell.absent || cell.status === "absent") return null;
  const name = String(cell.unit || "").trim();
  if (!name) return null;
  const unit = annualUnitByName(state, cell.subject, name);
  if (!unit) {
    return cell.unitPeriod > 0 ? {
      index: cell.unitPeriod,
      total: cell.unitTotal || 0,
      label: unitProgressLabel(cell.unitPeriod, cell.unitTotal || 0),
      unitName: name
    } : null;
  }
  if (getAnnualHolidayForDate(state, dateKey)) return null;
  const schoolYearStart = schoolYearOfDate(dateKey) + "-04-01";
  let ordinal = 0;
  let reached = false;
  Object.keys(state.cells || {}).sort().forEach(function(key) {
    if (reached || !isValidISODate(key)) return;
    if (key < schoolYearStart || key > dateKey) return;
    if (getAnnualHolidayForDate(state, key)) return;
    const entryDay = state.cells[key] && typeof state.cells[key] === "object" ? state.cells[key] : {};
    for (let period = 1; period <= 8; period += 1) {
      const entry = normalizeLessonCell(entryDay["p" + period]);
      if (entry.subject === cell.subject && !entry.absent && entry.status !== "absent" &&
          String(entry.unit || "").trim() === name) {
        ordinal += 1;
      }
      if (key === dateKey && "p" + period === rowId) {
        reached = true;
        break;
      }
    }
  });
  if (!ordinal) return null;
  const annual = normalizeAnnualUnits(state.annualUnits);
  const confirmed = confirmedUnitProgress(state, cell.subject, annual[cell.subject] || []);
  const index = (confirmed && confirmed.unit.name === name ? confirmed.doneCount : 0) + ordinal;
  const total = unit.hours === undefined ? 0 : unit.hours;
  return { index: index, total: total, label: unitProgressLabel(index, total), unitName: name };
}

// コマの単元に合わせて、進み具合と学習内容を入れる。
// 学習内容はコマ側で書き換え可能で、書き換えても年間単元側には戻らない。
function applyAnnualUnitToCell(state, dateKey, rowId, options) {
  const opts = options || {};
  const cell = getCell(state, dateKey, rowId);
  const unit = annualUnitByName(state, cell.subject, cell.unit);
  if (!unit) {
    cell.unitPeriod = 0;
    cell.unitTotal = 0;
    return null;
  }
  const progress = unitProgressForCell(state, dateKey, rowId);
  const periodIndex = progress ? progress.index : 1;
  cell.unitPeriod = periodIndex;
  cell.unitTotal = unit.hours === undefined ? 0 : unit.hours;
  const content = annualUnitContentAt(unit, periodIndex);
  if (content) {
    if (opts.replaceContent || !String(cell.content || "").trim()) cell.content = content;
  } else if (opts.replaceContent) {
    cell.content = "";
  }
  return { unit: unit, periodIndex: periodIndex, content: cell.content || "" };
}

// 右パネルの単元プルダウン／文字入力から単元を決める。
// 年間単元にある単元は進み具合と学習内容を連動させ、無い単元へ変えた場合は
// 前の単元の学習内容を残さない。同じ単元名のままなら手で直した学習内容を守る。
function applyLessonUnitChoice(state, dateKey, rowId, unitName, previousUnitName) {
  const cell = getCell(state, dateKey, rowId);
  const previous = String(previousUnitName === undefined ? cell.unit : previousUnitName || "").trim();
  const unit = String(unitName || "").trim();
  cell.unit = unitName === null || unitName === undefined ? "" : String(unitName);
  if (!unit) {
    cell.content = "";
    cell.unitPeriod = 0;
    cell.unitTotal = 0;
    return null;
  }
  const applied = applyAnnualUnitToCell(state, dateKey, rowId, { replaceContent: true });
  if (applied) return applied;
  cell.unitPeriod = 0;
  cell.unitTotal = 0;
  if (unit !== previous) cell.content = "";
  return null;
}

// 右パネルの学習内容プルダウンで、年間単元の何時間目かを選ぶ。
// 学習内容そのものはコマ側へ写すだけなので、後から自由に書き換えられる。
function applyLessonContentChoice(state, dateKey, rowId, periodIndex) {
  const cell = getCell(state, dateKey, rowId);
  const unit = annualUnitByName(state, cell.subject, cell.unit);
  const period = Number(periodIndex);
  if (!unit || !Number.isInteger(period) || period < 1) return null;
  const content = annualUnitContentAt(unit, period);
  if (!String(content || "").trim()) return null;
  cell.content = content;
  cell.unitPeriod = period;
  cell.unitTotal = unit.hours === undefined ? 0 : unit.hours;
  return { unit: unit, periodIndex: period, content: content };
}

// 同じ教科のコマへ単元をまとめて入れるとき、時間目の順に学習内容を割り当てる。
// すでに入力済みの同じ単元のコマも時間目として数える。
function assignAnnualUnitToCells(state, subject, unitName, targets) {
  const unit = annualUnitByName(state, subject, unitName);
  const targetKeys = new Set((targets || []).map(function(target) {
    return target.dateKey + "|" + target.rowId;
  }));
  const weekStart = state.meta.weekStart;
  const progress = enteredUnitCountsBefore(state, weekStart);
  const entry = progress[subject] || { counts: {}, latest: "" };
  const annual = normalizeAnnualUnits(state.annualUnits);
  const confirmed = confirmedUnitProgress(state, subject, annual[subject] || []);
  let counter = (confirmed && confirmed.unit.name === unitName ? confirmed.doneCount : 0) +
    (entry.counts[unitName] || 0);
  let assigned = 0;
  const monday = getMonday(fromISODate(weekStart));
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(monday);
    date.setDate(monday.getDate() + offset);
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    for (let period = 1; period <= 8; period += 1) {
      const rowId = "p" + period;
      const cell = getCell(state, dateKey, rowId);
      if (cell.absent || cell.status === "absent") continue;
      if (targetKeys.has(dateKey + "|" + rowId)) {
        counter += 1;
        cell.unit = unitName;
        cell.unitPeriod = unit ? counter : 0;
        cell.unitTotal = unit && unit.hours !== undefined ? unit.hours : 0;
        cell.content = unit ? annualUnitContentAt(unit, counter) : "";
        assigned += 1;
      } else if (cell.subject === subject && String(cell.unit || "").trim() === unitName) {
        counter += 1;
      }
    }
  }
  return assigned;
}

// 教科ごとの実入力のまとめ（進捗確定の画面で、確定値と並べて見せる）。
function enteredUnitSummary(state, subject) {
  const weekStart = state.meta.weekStart;
  const schoolYearStart = schoolYearOfDate(weekStart) + "-04-01";
  const schoolYearEnd = (schoolYearOfDate(weekStart) + 1) + "-03-31";
  const counts = {};
  let latest = "";
  let total = 0;
  Object.keys((state && state.cells) || {}).sort().forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) return;
    if (dateKey < schoolYearStart || dateKey > schoolYearEnd) return;
    if (getAnnualHolidayForDate(state, dateKey)) return;
    const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object"
      ? state.cells[dateKey] : {};
    for (let period = 1; period <= 8; period += 1) {
      const cell = normalizeLessonCell(day["p" + period]);
      if (cell.subject !== subject || cell.absent || cell.status === "absent") continue;
      const name = String(cell.unit || "").trim();
      if (!name) continue;
      counts[name] = (counts[name] || 0) + 1;
      latest = name;
      total += 1;
    }
  });
  return { latestUnit: latest, latestCount: latest ? counts[latest] : 0, total: total, counts: counts };
}

// 表示中の週まで入力した前提で、次に候補になる単元と時間目。
function nextAnnualUnitInfo(state, subject) {
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const units = annual[subject] || [];
  if (!units.length) return null;
  const summary = enteredUnitSummary(state, subject);
  const entry = { counts: { ...summary.counts }, latest: summary.latestUnit };
  const resolved = resolveNextAnnualUnit(state, subject, units, entry, currentWeekMonth(state));
  if (!resolved) return null;
  return {
    unitName: resolved.unit.name,
    month: resolved.unit.month,
    periodIndex: resolved.periodIndex,
    total: resolved.unit.hours === undefined ? 0 : resolved.unit.hours,
    content: annualUnitContentAt(resolved.unit, resolved.periodIndex)
  };
}

// 「来週を作る」の単元候補。
// それまでに入力した同じ単元のコマ数を数え、unit.hours に達したら
// 次の単元を候補にする。週の途中でも、候補を入れた分を数えて切り替える。
// 欠課と祝日・休業の日は数えない。hours が無い単元は前回の続きを候補にする。
// 数える範囲は対象の週と同じ年度（4月〜翌3月）の、対象の週より前まで。
// 対象の週の中ですでに単元名が入力されているコマも、その順番で数える。
function collectAnnualUnitCandidatesForWeek(state) {
  const candidates = [];
  const annual = normalizeAnnualUnits(state.annualUnits);
  const month = currentWeekMonth(state);
  const weekStart = state.meta.weekStart;
  const progress = enteredUnitCountsBefore(state, weekStart);

  function progressFor(subject) {
    if (!progress[subject]) progress[subject] = { counts: {}, latest: "" };
    return progress[subject];
  }
  function recordEnteredUnit(subject, unitName) {
    const units = annual[subject] || [];
    const name = String(unitName || "").trim();
    if (!name || !units.some(function(unit) { return unit.name === name; })) return;
    const entry = progressFor(subject);
    entry.counts[name] = (entry.counts[name] || 0) + 1;
    entry.latest = name;
  }

  // 対象の週を時系列（日付順→時間目順）に見て、入力済みを数えながら候補を出す。
  const dates = getWeekDatesFromState(state).slice().sort(function(a, b) {
    return toISODate(a) < toISODate(b) ? -1 : 1;
  });
  dates.forEach(function(date) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) return;
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const cell = getCell(state, dateKey, rowId);
      if (!cell.subject || cell.absent || cell.status === "absent") continue;
      if (String(cell.unit || "").trim()) {
        // すでに入力されている単元は、そのコマの時点で数える。
        recordEnteredUnit(cell.subject, cell.unit);
        continue;
      }
      if (cell.status !== "normal") continue;
      const units = annual[cell.subject] || [];
      if (!units.length) continue;
      const resolved = resolveNextAnnualUnit(
        state, cell.subject, units, progressFor(cell.subject), month);
      if (!resolved) continue;
      candidates.push({
        dateKey: dateKey, rowId: rowId, subject: cell.subject,
        unit: resolved.unit.name, month: resolved.unit.month,
        periodIndex: resolved.periodIndex,
        total: resolved.unit.hours === undefined ? 0 : resolved.unit.hours,
        content: annualUnitContentAt(resolved.unit, resolved.periodIndex)
      });
      // 候補を入れた分も数えるので、週の途中で hours に達したら切り替わる。
      recordEnteredUnit(cell.subject, resolved.unit.name);
    }
  });
  return candidates;
}
function buildNextWeekPlan(state) {
  const weekStart = nextWeekStartOf(state);
  const clone = normalizeState(JSON.parse(JSON.stringify(state)));
  clone.meta.weekStart = weekStart;
  const timetableTargets = previewTimetableApply(clone, clone.timetable);
  applyTimetableToWeekData(clone, clone.timetable);
  const unitCandidates = collectAnnualUnitCandidatesForWeek(clone);
  const events = [];
  const seen = new Set();
  getWeekDatesFromState(clone).forEach(function(date) {
    const dateKey = toISODate(date);
    getAnnualEntriesForDate(clone, dateKey).forEach(function(entry) {
      if (seen.has(entry.id)) return;
      seen.add(entry.id);
      events.push({
        dateKey: dateKey, startDate: entry.startDate, endDate: entry.endDate,
        kind: entry.kind, name: entry.name
      });
    });
  });
  return {
    weekStart: weekStart,
    timetableTargets: timetableTargets,
    unitCandidates: unitCandidates,
    events: events
  };
}

// 確認が済んだ内容だけを反映して来週へ移動する。
// 時間割は空きコマだけ、単元候補は単元名が空のコマだけに入れる。
function applyNextWeekPlan(state, options) {
  const opts = options || {};
  const plan = buildNextWeekPlan(state);
  state.meta.weekStart = plan.weekStart;
  let timetableApplied = 0;
  let unitsApplied = 0;
  if (opts.timetable !== false) {
    timetableApplied = applyTimetableToWeekData(state, state.timetable).length;
  }
  if (opts.units) {
    plan.unitCandidates.forEach(function(candidate) {
      const cell = getCell(state, candidate.dateKey, candidate.rowId);
      if (cell.subject !== candidate.subject || cell.absent) return;
      if (String(cell.unit || "").trim()) return;
      cell.unit = candidate.unit;
      cell.unitPeriod = candidate.periodIndex || 0;
      cell.unitTotal = candidate.total || 0;
      if (candidate.content && !String(cell.content || "").trim()) {
        cell.content = candidate.content;
      }
      unitsApplied += 1;
    });
  }
  return {
    weekStart: plan.weekStart,
    timetableApplied: timetableApplied,
    unitsApplied: unitsApplied,
    events: plan.events
  };
}

// 印刷前の確認。教科や単元名が空のコマを知らせる（印刷自体は止めない）。
// 祝日・休業の日と欠課のコマは、空欄が意図どおりなので数えない。
// 時間割が登録されている曜日では、時間割でも空いているコマは
// 「授業がないコマ」として警告しない（水曜の6時間目が無い、など）。
// 時間割に教科があるのに空いているコマと、単元名だけ入っているコマは知らせる。
function collectPrintWarnings(state) {
  const warnings = [];
  const timetable = state.timetable || {};
  function timetableSubject(day, period) {
    const subject = timetable[day] && timetable[day][period]
      ? String(timetable[day][period]) : "";
    return SUBJECTS.some(function(item) { return item.id === subject; }) ? subject : "";
  }
  function weekdayHasTimetable(day) {
    for (let period = 1; period <= 8; period += 1) {
      if (timetableSubject(day, period)) return true;
    }
    return false;
  }
  getWeekDatesFromState(state).forEach(function(date) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) return;
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const day = state.cells && state.cells[dateKey] ? state.cells[dateKey] : {};
      const cell = normalizeLessonCell(day[rowId]);
      if (cell.absent || cell.status === "absent") continue;
      const label = formatAIInputDate(dateKey) + " " + period + "時間目";
      if (!cell.subject) {
        const noLessonByTimetable = weekdayHasTimetable(date.getDay()) &&
          !timetableSubject(date.getDay(), period) &&
          !String(cell.unit || "").trim() && !String(cell.note || "").trim();
        if (noLessonByTimetable) continue;
        warnings.push({ dateKey: dateKey, rowId: rowId, period: period, kind: "subject", label: label });
      } else if (!String(cell.unit || "").trim()) {
        warnings.push({ dateKey: dateKey, rowId: rowId, period: period, kind: "unit", label: label + "（" + cell.subject + "）" });
      }
    }
  });
  return warnings;
}

function getDayType(state, dateKey) {
  return state && state.dayTypes ? String(state.dayTypes[dateKey] || "") : "";
}

function setDayType(state, dateKey, value) {
  if (!isValidISODate(dateKey)) return;
  if (!state.dayTypes || typeof state.dayTypes !== "object" || Array.isArray(state.dayTypes)) {
    state.dayTypes = {};
  }
  const text = String(value || "").trim().slice(0, 20);
  if (text) state.dayTypes[dateKey] = text;
  else delete state.dayTypes[dateKey];
}
