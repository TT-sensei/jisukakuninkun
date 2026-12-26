// 週のコピー・時間割反映・コマ移動。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

// ---- 週のコピー（前週・過去週の再利用） ----
// コピーできる範囲は5つ。お知らせだけ初期値オフ（古い連絡が残る事故防止）。
// 欠課・振替の印と授業メモは複製しない。行事予定は年間予定から
// 自動反映されるものなので対象に含めない。
const WEEK_COPY_CATEGORIES = [
  { id: "lessons", label: "授業コマ（教科・単元・学習内容）" },
  { id: "life", label: "朝・中休み・昼などの生活行" },
  { id: "items", label: "持ち物" },
  { id: "leaving", label: "下校" },
  { id: "notice", label: "お知らせ" }
];

function normalizeWeekCopyOptions(options) {
  const source = options && typeof options === "object" ? options : {};
  return {
    lessons: source.lessons !== false,
    life: source.life !== false,
    items: source.items !== false,
    leaving: source.leaving !== false,
    notice: source.notice === true,
    overwrite: source.overwrite === true
  };
}

// 行がどのコピー範囲に入るか。null は対象外（行事予定・お知らせ行そのもの）。
function weekCopyCategoryOfRow(row) {
  if (!row) return null;
  if (row.type === "lesson") return "lessons";
  if (row.id === "items") return "items";
  if (row.id === "leaving") return "leaving";
  if (row.id === "event" || row.id === "notice") return null;
  return "life";
}

function weekCopySourceCell(state, dateKey, row) {
  const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object"
    ? state.cells[dateKey] : {};
  return normalizeCellForRow(row, day[row.id]);
}

// コピー元のセルに複製できる中身があるか。
// 欠課のコマは複製しない（実施していない授業を持ち込まない）。
// 振替は実施した教科・単元だけを通常のコマとして複製する。
function weekCopySourceHasContent(row, cell) {
  if (row.type === "lesson") {
    if (cell.absent || cell.status === "absent") return false;
    return !!(cell.subject || String(cell.unit || "").trim() || String(cell.content || "").trim());
  }
  if (row.type === "time") return !!cell.time;
  return !!String(cell.text || "").trim();
}

function weekCopyTargetIsEmpty(row, cell) {
  if (row.type === "lesson") {
    return !cell.absent && cell.status === "normal" &&
      !cell.subject && !String(cell.unit || "").trim() &&
      !String(cell.content || "").trim() && !String(cell.note || "").trim();
  }
  if (row.type === "time") return !cell.time;
  return !String(cell.text || "").trim();
}

// 表示中の週へ、コピー元週から複製できる項目を数える（実行前の確認用）。
// 曜日どうしで対応付ける（月曜は月曜へ）。休日の日には入れない。
// 既定では空いているところだけに入れ、上書きは overwrite を選んだときだけ。
// ただし欠課・振替のコマは、上書きを選んでも記録を消さないよう対象外にする。
function collectWeekCopy(state, sourceWeekStart, options) {
  const opts = normalizeWeekCopyOptions(options);
  const entries = [];
  if (!isValidISODate(sourceWeekStart)) return entries;
  const sourceMonday = getMonday(fromISODate(sourceWeekStart));
  const targetMonday = getMonday(fromISODate(state.meta.weekStart));
  if (toISODate(sourceMonday) === toISODate(targetMonday)) return entries;
  const rows = getVisibleRows(state).filter(function(row) {
    const category = weekCopyCategoryOfRow(row);
    return category && opts[category];
  });
  for (const date of getWeekDatesFromState(state)) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    const offset = Math.round((date - targetMonday) / 86400000);
    const sourceDate = new Date(sourceMonday);
    sourceDate.setDate(sourceDate.getDate() + offset);
    const sourceKey = toISODate(sourceDate);
    for (const row of rows) {
      const source = weekCopySourceCell(state, sourceKey, row);
      if (!weekCopySourceHasContent(row, source)) continue;
      const target = getCell(state, dateKey, row.id);
      if (row.type === "lesson" && (target.absent || target.status !== "normal")) continue;
      const empty = weekCopyTargetIsEmpty(row, target);
      if (!empty && !opts.overwrite) continue;
      const entry = {
        category: weekCopyCategoryOfRow(row),
        dateKey: dateKey,
        rowId: row.id,
        overwrite: !empty
      };
      if (row.type === "lesson") {
        entry.subject = source.subject;
        entry.unit = source.unit;
        entry.content = source.content || "";
        entry.unitPeriod = source.unitPeriod || 0;
        entry.unitTotal = source.unitTotal || 0;
      } else if (row.type === "time") {
        entry.time = source.time;
      } else {
        entry.text = source.text;
      }
      entries.push(entry);
    }
  }
  if (opts.notice) {
    const sourceNotice = getWeekNotice(state, toISODate(sourceMonday));
    if (sourceNotice.trim()) {
      const targetNotice = getWeekNotice(state);
      const empty = !targetNotice.trim();
      if (empty || opts.overwrite) {
        entries.push({
          category: "notice",
          dateKey: state.meta.weekStart,
          rowId: "notice",
          text: sourceNotice,
          overwrite: !empty
        });
      }
    }
  }
  return entries;
}

function previewWeekCopy(state, sourceWeekStart, options) {
  const entries = collectWeekCopy(state, sourceWeekStart, options);
  const byCategory = {};
  WEEK_COPY_CATEGORIES.forEach(function(category) { byCategory[category.id] = 0; });
  let overwrites = 0;
  entries.forEach(function(entry) {
    byCategory[entry.category] += 1;
    if (entry.overwrite) overwrites += 1;
  });
  return { entries: entries, total: entries.length, overwrites: overwrites, byCategory: byCategory };
}

function copyWeek(state, sourceWeekStart, options) {
  const preview = previewWeekCopy(state, sourceWeekStart, options);
  preview.entries.forEach(function(entry) {
    if (entry.category === "notice") {
      setWeekNotice(state, entry.text);
      return;
    }
    const target = getCell(state, entry.dateKey, entry.rowId);
    if (entry.category === "lessons") {
      target.subject = entry.subject;
      target.unit = entry.unit;
      target.content = entry.content || "";
      target.unitPeriod = entry.unitPeriod || 0;
      target.unitTotal = entry.unitTotal || 0;
      target.note = "";
      target.absent = false;
      target.status = "normal";
      target.originalSubject = "";
    } else if (entry.category === "leaving" || target.kind === "time") {
      target.time = entry.time;
    } else {
      target.text = entry.text;
    }
  });
  return preview;
}

// コピー元にできる週の一覧。表示中の週を除き、入力のある週だけを新しい順に。
// 件数は「その週から複製できる中身」の数で、範囲ごとの内訳も持つ。
function listCopyableWeeks(state) {
  const currentMonday = toISODate(getMonday(fromISODate(state.meta.weekStart)));
  const mondays = new Set();
  Object.keys(state.cells || {}).forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) return;
    mondays.add(toISODate(getMonday(fromISODate(dateKey))));
  });
  Object.keys((state.meta && state.meta.notices) || {}).forEach(function(key) {
    if (!isValidISODate(key)) return;
    mondays.add(toISODate(getMonday(fromISODate(key))));
  });
  const rows = getVisibleRows(state).filter(function(row) {
    return weekCopyCategoryOfRow(row);
  });
  const weeks = [];
  mondays.forEach(function(mondayKey) {
    if (mondayKey === currentMonday) return;
    const monday = fromISODate(mondayKey);
    const counts = {};
    WEEK_COPY_CATEGORIES.forEach(function(category) { counts[category.id] = 0; });
    for (const date of getWeekDates(state.meta.weekStart, state.settings.weekdays)) {
      const offset = Math.round((date - getMonday(fromISODate(state.meta.weekStart))) / 86400000);
      const sourceDate = new Date(monday);
      sourceDate.setDate(sourceDate.getDate() + offset);
      const sourceKey = toISODate(sourceDate);
      for (const row of rows) {
        const source = weekCopySourceCell(state, sourceKey, row);
        if (weekCopySourceHasContent(row, source)) {
          counts[weekCopyCategoryOfRow(row)] += 1;
        }
      }
    }
    if (getWeekNotice(state, mondayKey).trim()) counts.notice = 1;
    const total = Object.values(counts).reduce(function(sum, value) { return sum + value; }, 0);
    if (total > 0) weeks.push({ weekStart: mondayKey, counts: counts, total: total });
  });
  weeks.sort(function(a, b) { return a.weekStart < b.weekStart ? 1 : -1; });
  return weeks;
}

// 旧来の前週コピー（授業だけ・空きコマだけ）。互換のために残す。
function previousWeekStartOf(state) {
  const monday = getMonday(fromISODate(state.meta.weekStart));
  monday.setDate(monday.getDate() - 7);
  return toISODate(monday);
}

function previewPreviousWeekLessons(state) {
  return collectWeekCopy(state, previousWeekStartOf(state), {
    lessons: true, life: false, items: false, leaving: false, notice: false
  }).map(function(entry) {
    return { dateKey: entry.dateKey, rowId: entry.rowId, subject: entry.subject, unit: entry.unit };
  });
}

function copyPreviousWeekLessons(state) {
  const result = copyWeek(state, previousWeekStartOf(state), {
    lessons: true, life: false, items: false, leaving: false, notice: false
  });
  return result.entries.map(function(entry) {
    return { dateKey: entry.dateKey, rowId: entry.rowId };
  });
}

// 時間割の反映先を、実際に変える前に数える（確認ダイアログの件数表示用）。
function collectTimetableApplyTargets(state, template) {
  const source = template && typeof template === "object" ? template : (state.timetable || {});
  const targets = [];
  getWeekDatesFromState(state).forEach(function(date) {
    const dateKey = toISODate(date);
    const day = date.getDay();
    if (getAnnualHolidayForDate(state, dateKey)) return;
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const subject = source[day] && source[day][period] ? String(source[day][period]) : "";
      if (!subject || !SUBJECTS.some(function(item) { return item.id === subject; })) continue;
      const cell = getCell(state, dateKey, rowId);
      if (cell.absent || cell.status !== "normal" || cell.subject) continue;
      targets.push({ dateKey: dateKey, rowId: rowId, subject: subject });
    }
  });
  return targets;
}

function previewTimetableApply(state, template) {
  return collectTimetableApplyTargets(state, template);
}

function applyTimetableToWeekData(state, template) {
  const targets = collectTimetableApplyTargets(state, template);
  targets.forEach(function(target) {
    getCell(state, target.dateKey, target.rowId).subject = target.subject;
  });
  return targets;
}

// 表示中の週に授業が1コマも入っていないか（空の週の導線表示用）。
function isDisplayedWeekEmpty(state) {
  const dates = getWeekDatesFromState(state);
  for (const date of dates) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const cell = getCell(state, dateKey, rowId);
      if (cell.absent || cell.subject || String(cell.unit || "").trim()) return false;
    }
  }
  return true;
}

function moveLessonToEmptySlot(state, sourceDateKey, sourceRowId, targetDateKey, targetRowId) {
  if (!isValidISODate(sourceDateKey) || !isValidISODate(targetDateKey)) return { ok: false, reason: "日付が正しくありません。" };
  const sourceRow = getRowDef(sourceRowId, state);
  const targetRow = getRowDef(targetRowId, state);
  if (!sourceRow || !targetRow || sourceRow.type !== "lesson" || targetRow.type !== "lesson") {
    return { ok: false, reason: "授業のコマを選んでください。" };
  }
  if (sourceRow.period > state.settings.periodCount || targetRow.period > state.settings.periodCount ||
      state.settings.visible[sourceRowId] === false || state.settings.visible[targetRowId] === false) {
    return { ok: false, reason: "表示されている授業コマを選んでください。" };
  }
  if (!state.settings.weekdays.includes(fromISODate(targetDateKey).getDay())) {
    return { ok: false, reason: "移動先の曜日は週案に表示されていません。" };
  }
  if (sourceDateKey === targetDateKey && sourceRowId === targetRowId) {
    return { ok: false, reason: "移動元と同じコマです。" };
  }
  if (getAnnualHolidayForDate(state, targetDateKey)) return { ok: false, reason: "祝日には移動できません。" };

  const source = getCell(state, sourceDateKey, sourceRowId);
  if (source.absent || !(source.subject || String(source.unit || "").trim() || String(source.content || "").trim() || String(source.note || "").trim())) {
    return { ok: false, reason: "移動元に授業内容がありません。" };
  }
  const target = getCell(state, targetDateKey, targetRowId);
  if (target.absent || target.status !== "normal" || target.subject || String(target.unit || "").trim() || String(target.content || "").trim() || String(target.note || "").trim()) {
    return { ok: false, reason: "移動先は空いているコマを選んでください。既存の入力は変更していません。" };
  }

  target.subject = source.subject;
  target.unit = source.unit;
  target.content = source.content || "";
  target.unitPeriod = source.unitPeriod || 0;
  target.unitTotal = source.unitTotal || 0;
  target.note = source.note;
  target.absent = false;
  target.status = source.status === "transfer" ? "transfer" : "normal";
  target.originalSubject = target.status === "transfer" ? (source.originalSubject || "") : "";
  source.subject = "";
  source.unit = "";
  source.content = "";
  source.unitPeriod = 0;
  source.unitTotal = 0;
  source.note = "";
  source.absent = false;
  source.status = "normal";
  source.originalSubject = "";
  return { ok: true, sourceDateKey: sourceDateKey, sourceRowId: sourceRowId, targetDateKey: targetDateKey, targetRowId: targetRowId };
}

function removeCell(state, dateKey, rowId) {
  if (state.cells[dateKey]) delete state.cells[dateKey][rowId];
}
