const WEEKLY_PLAN_VERSION = 7;

const SUBJECTS = [
  { id: "国語", label: "国語", color: "#e85b6b" },
  { id: "社会", label: "社会", color: "#e98a3a" },
  { id: "算数", label: "算数", color: "#35a6bf" },
  { id: "理科", label: "理科", color: "#32b17a" },
  { id: "生活", label: "生活", color: "#62a66c" },
  { id: "音楽", label: "音楽", color: "#c368e8" },
  { id: "図工", label: "図工", color: "#e67d45" },
  { id: "家庭", label: "家庭", color: "#ef62bf" },
  { id: "体育", label: "体育", color: "#a968e8" },
  { id: "道徳", label: "道徳", color: "#e8a63c" },
  { id: "外国語", label: "外国語", color: "#b765e0" },
  { id: "総合", label: "総合", color: "#6e6e72" },
  { id: "書写", label: "書写", color: "#e85b6b" },
  { id: "学活", label: "学活", color: "#5e78da" },
  { id: "委員会", label: "委員会", color: "#66727e" },
  { id: "クラブ", label: "クラブ", color: "#66727e" },
  { id: "行事", label: "行事", color: "#66727e" }
];

const ROW_DEFS = [
  { id: "event", type: "text", labelKey: "event", defaultLabel: "行事予定" },
  { id: "morning", type: "text", labelKey: "morning", defaultLabel: "朝" },
  { id: "p1", type: "lesson", period: 1, labelKey: null, defaultLabel: "1" },
  { id: "p2", type: "lesson", period: 2, labelKey: null, defaultLabel: "2" },
  { id: "break", type: "text", labelKey: "break", defaultLabel: "中休み" },
  { id: "p3", type: "lesson", period: 3, labelKey: null, defaultLabel: "3" },
  { id: "p4", type: "lesson", period: 4, labelKey: null, defaultLabel: "4" },
  { id: "lunch1", type: "text", labelKey: "lunch1", defaultLabel: "昼①" },
  { id: "lunch2", type: "text", labelKey: "lunch2", defaultLabel: "昼②" },
  { id: "p5", type: "lesson", period: 5, labelKey: null, defaultLabel: "5" },
  { id: "p6", type: "lesson", period: 6, labelKey: null, defaultLabel: "6" },
  { id: "p7", type: "lesson", period: 7, labelKey: null, defaultLabel: "7" },
  { id: "p8", type: "lesson", period: 8, labelKey: null, defaultLabel: "8" },
  { id: "items", type: "text", labelKey: "items", defaultLabel: "持ち物" },
  { id: "leaving", type: "time", labelKey: "leaving", defaultLabel: "下校" },
  { id: "notice", type: "text", labelKey: "notice", defaultLabel: "お知らせ" }
];

const DEFAULT_LABELS = {
  event: "行事予定",
  morning: "朝",
  break: "中休み",
  lunch1: "昼①",
  lunch2: "昼②",
  items: "持ち物",
  leaving: "下校",
  notice: "お知らせ"
};

function toISODate(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isValidISODate(value) {
  const text = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parts = text.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.getFullYear() === parts[0] &&
    date.getMonth() === parts[1] - 1 &&
    date.getDate() === parts[2];
}

function fromISODate(value) {
  const [y, m, d] = String(value).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getMonday(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getWeekDates(weekStart, weekdays = [1, 2, 3, 4, 5]) {
  const monday = getMonday(fromISODate(weekStart));
  return weekdays.map(dayIndex => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + ((dayIndex + 6) % 7));
    return d;
  });
}

function getWeekDatesFromState(state) {
  return getWeekDates(state.meta.weekStart, state.settings.weekdays);
}

function makeDateCells(weekStart) {
  const cells = {};
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(fromISODate(weekStart));
    d.setDate(d.getDate() + i);
    cells[toISODate(d)] = {};
  }
  return cells;
}

function makeTimetableTemplate() {
  const template = {};
  for (let day = 0; day <= 6; day += 1) {
    template[day] = {};
    for (let period = 1; period <= 8; period += 1) {
      template[day][period] = "";
    }
  }
  return template;
}

function normalizeAnnualHours(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  SUBJECTS.forEach(function(subject) {
    const raw = source[subject.id];
    if (raw === "" || raw === null || raw === undefined) return;
    const number = Number(raw);
    if (Number.isFinite(number) && number >= 0 && number <= 2000) result[subject.id] = Math.round(number);
  });
  return result;
}

function defaultState() {
  const monday = getMonday();
  const weekStart = toISODate(monday);
  return {
    version: WEEKLY_PLAN_VERSION,
    meta: {
      title: "週案",
      gradeClass: "6-1",
      schoolName: "",
      teacherName: "",
      weekStart,
      notices: {}
    },
    settings: {
      weekdays: [1, 2, 3, 4, 5],
      periodCount: 6,
      labels: { ...DEFAULT_LABELS },
      customRows: [],
      rowOrder: ROW_DEFS.map(row => row.id),
      visible: {
        event: true,
        morning: true,
        break: true,
        lunch1: true,
        lunch2: true,
        p1: true,
        p2: true,
        p3: true,
        p4: true,
        p5: true,
        p6: true,
        p7: false,
        p8: false,
        items: true,
        leaving: true,
        notice: true
      },
      printOrientation: "portrait",
      printFontSize: "normal",
      printMargin: "normal",
      holidayDisplay: "band",
      printTheme: "pink",
      showTimeCount: true,
      annualHours: {}
    },
    timetable: makeTimetableTemplate(),
    calendar: {
      annual: []
    },
    cells: makeDateCells(weekStart)
  };
}

function normalizeState(raw) {
  const base = defaultState();
  const source = raw && typeof raw === "object" ? raw : {};
  const state = {
    ...base,
    ...source,
    meta: { ...base.meta, ...(source.meta || {}), notices: { ...base.meta.notices, ...((source.meta || {}).notices || {}) } },
    settings: {
      ...base.settings,
      ...(source.settings || {}),
      labels: { ...base.settings.labels, ...((source.settings || {}).labels || {}) },
      customRows: normalizeCustomRows((source.settings || {}).customRows),
      rowOrder: Array.isArray((source.settings || {}).rowOrder) ? (source.settings || {}).rowOrder.map(String) : base.settings.rowOrder.slice(),
      visible: { ...base.settings.visible, ...((source.settings || {}).visible || {}) },
      annualHours: normalizeAnnualHours((source.settings || {}).annualHours)
    },
    cells: { ...base.cells, ...(source.cells || {}) },
    timetable: source.timetable && typeof source.timetable === "object"
      ? JSON.parse(JSON.stringify(source.timetable))
      : makeTimetableTemplate(),
    calendar: {
      annual: Array.isArray(source.calendar && source.calendar.annual)
        ? source.calendar.annual.map(function(entry, index) {
            const item = entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
            const startDate = normalizeAnnualDate(item.startDate || item.date);
            const endDate = normalizeAnnualDate(item.endDate || item.startDate || item.date) || startDate;
            return {
              id: String(item.id || ("annual-import-" + startDate + "-" + index)),
              startDate,
              endDate: endDate && endDate >= startDate ? endDate : startDate,
              kind: item.kind === "holiday" ? "holiday" : "event",
              name: String(item.name || item.eventName || "").trim()
            };
          }).filter(function(entry) {
            return entry.name && entry.startDate;
          })
        : []
    }
  };

  state.version = WEEKLY_PLAN_VERSION;

  // Annual event IDs must be unique; duplicates otherwise make deleting one event delete several.
  const annualIds = new Set();
  state.calendar.annual.forEach(function(entry, index) {
    if (!entry.id || annualIds.has(entry.id)) {
      entry.id = "annual-import-" + (entry.startDate || "unknown") + "-" + index;
    }
    annualIds.add(entry.id);
  });

  const requestedWeekStart = isValidISODate(state.meta.weekStart) ? state.meta.weekStart : base.meta.weekStart;
  state.meta.weekStart = toISODate(getMonday(fromISODate(requestedWeekStart)));
  state.settings.weekdays = (Array.isArray(state.settings.weekdays) ? state.settings.weekdays : [1,2,3,4,5])
    .map(Number)
    .filter(n => n >= 0 && n <= 6)
    .filter((n, i, arr) => arr.indexOf(n) === i)
    .sort((a, b) => a - b);

  if (!state.settings.weekdays.length) state.settings.weekdays = [1,2,3,4,5];

  // 旧形式の「昼」「お知らせ」を新しい構成へ引き継ぐ
  if (state.cells && Number(source.version || 0) < 6) {
    const oldNotices = [];
    Object.keys(state.cells).sort().forEach(function(dateKey) {
      const day = state.cells[dateKey] || {};
      if (day.lunch && !day.lunch1) day.lunch1 = day.lunch;
      if (day.notice && day.notice.text) oldNotices.push(day.notice.text);
      delete day.lunch;
      delete day.notice;
      state.cells[dateKey] = day;
    });
    if (!state.meta.notice && oldNotices.length) {
      state.meta.notice = oldNotices.join("\n");
    }
  }

  if (!state.meta.notices || typeof state.meta.notices !== "object" || Array.isArray(state.meta.notices)) {
    state.meta.notices = {};
  }

  Object.keys(state.meta.notices).forEach(function(key) {
    state.meta.notices[key] = String(state.meta.notices[key] || "");
  });

  // 旧形式の「お知らせ」は、現在の週のお知らせとして引き継ぐ
  if (state.meta.notice && !state.meta.notices[state.meta.weekStart]) {
    state.meta.notices[state.meta.weekStart] = String(state.meta.notice);
  }
  state.meta.notice = "";

  // セルの型を正規化する。破損・古いJSON内の文字列やnullが編集処理を壊さないようにする。
  Object.keys(state.cells).forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) {
      delete state.cells[dateKey];
      return;
    }
    const rawDay = state.cells[dateKey];
    const day = rawDay && typeof rawDay === "object" && !Array.isArray(rawDay) ? rawDay : {};
    getAllRows(state).forEach(function(row) {
      if (Object.prototype.hasOwnProperty.call(day, row.id)) {
        day[row.id] = normalizeCellForRow(row, day[row.id]);
      }
    });
    state.cells[dateKey] = day;
  });

  for (let day = 0; day <= 6; day += 1) {
    if (!state.timetable[day] || typeof state.timetable[day] !== "object") state.timetable[day] = {};
    for (let period = 1; period <= 8; period += 1) {
      const subject = String(state.timetable[day][period] || "");
      state.timetable[day][period] = SUBJECTS.some(function(item) { return item.id === subject; })
        ? subject
        : "";
    }
  }

  state.settings.customRows = normalizeCustomRows(state.settings.customRows);
  const validRowIds = getAllRows(state).map(row => row.id);
  const seenOrder = new Set();
  state.settings.rowOrder = (Array.isArray(state.settings.rowOrder) ? state.settings.rowOrder : [])
    .filter(id => validRowIds.includes(id) && !seenOrder.has(id) && seenOrder.add(id));
  validRowIds.forEach(id => { if (!seenOrder.has(id)) state.settings.rowOrder.push(id); });
  state.settings.periodCount = Math.min(8, Math.max(1, Number(state.settings.periodCount) || 6));
  state.settings.printOrientation = state.settings.printOrientation === "landscape" ? "landscape" : "portrait";
  // 印刷まわりの新設定。旧データに無ければデフォルト値で読む。
  state.settings.printFontSize = ["small", "normal", "large"].includes(state.settings.printFontSize)
    ? state.settings.printFontSize : "normal";
  state.settings.printMargin = state.settings.printMargin === "narrow" ? "narrow" : "normal";
  state.settings.holidayDisplay = state.settings.holidayDisplay === "stripe" ? "stripe" : "band";
  state.settings.printTheme = ["pink", "blue", "green", "yellow", "none"].includes(state.settings.printTheme)
    ? state.settings.printTheme : "pink";
  // 試作段階で入れた設定が残っていても、無害に落とす。
  delete state.settings.showShareQR;
  delete state.settings.lessonCellStyle;

  for (const date of getWeekDates(state.meta.weekStart, [0,1,2,3,4,5,6])) {
    const key = toISODate(date);
    if (!state.cells[key] || typeof state.cells[key] !== "object") state.cells[key] = {};
  }

  return state;
}

function createLessonCell(subject = "", unit = "", note = "", absent = false) {
  return { kind: "lesson", subject, unit, note, absent: !!absent };
}

function normalizeCellForRow(row, value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  if (row.type === "lesson") {
    const subject = String(source.subject || "");
    return {
      kind: "lesson",
      subject: SUBJECTS.some(function(item) { return item.id === subject; }) ? subject : "",
      unit: String(source.unit || ""),
      note: String(source.note || ""),
      absent: !!source.absent
    };
  }
  if (row.type === "time") {
    const time = String(source.time || "");
    return {
      kind: "time",
      time: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : ""
    };
  }
  return { kind: "text", text: String(source.text || "") };
}

function createTextCell(text = "") {
  return { kind: "text", text };
}

function createTimeCell(time = "") {
  return { kind: "time", time };
}

function getWeekNotice(state, weekStart) {
  const key = toISODate(getMonday(fromISODate(weekStart || state.meta.weekStart)));
  return state.meta && state.meta.notices ? String(state.meta.notices[key] || "") : "";
}

function setWeekNotice(state, value, weekStart) {
  if (!state.meta.notices || typeof state.meta.notices !== "object" || Array.isArray(state.meta.notices)) {
    state.meta.notices = {};
  }
  const key = toISODate(getMonday(fromISODate(weekStart || state.meta.weekStart)));
  const text = String(value ?? "");
  if (text) state.meta.notices[key] = text;
  else delete state.meta.notices[key];
}

function normalizeCustomRows(rows) {
  if (!Array.isArray(rows)) return [];
  const seen = new Set(ROW_DEFS.map(row => row.id));
  return rows.slice(0, 30).map(function(item, index) {
    const row = item && typeof item === "object" ? item : {};
    let id = String(row.id || "custom-" + (index + 1)).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    if (!id || seen.has(id)) id = "custom-" + (index + 1);
    let suffix = 2;
    while (seen.has(id)) { id = "custom-" + (index + 1) + "-" + suffix; suffix += 1; }
    seen.add(id);
    return { id, type: row.type === "time" ? "time" : "text", labelKey: id, defaultLabel: String(row.defaultLabel || row.label || "新しい行").trim().slice(0, 40) || "新しい行", custom: true };
  });
}

function getAllRows(state) {
  const custom = state && state.settings && Array.isArray(state.settings.customRows) ? state.settings.customRows : [];
  return ROW_DEFS.concat(custom);
}

function getRowDef(rowId, state) {
  const rows = getAllRows(state || (typeof window !== "undefined" && window.WEEKLY_STATE ? window.WEEKLY_STATE.state : null));
  return rows.find(row => row.id === rowId) || null;
}

function getCell(state, dateKey, rowId) {
  if (!state.cells || typeof state.cells !== "object" || Array.isArray(state.cells)) state.cells = {};
  const currentDay = state.cells[dateKey];
  const day = currentDay && typeof currentDay === "object" && !Array.isArray(currentDay)
    ? currentDay
    : (state.cells[dateKey] = {});
  const row = getRowDef(rowId, state);
  const existing = day[rowId];

  if (row) {
    if (!existing || typeof existing !== "object" || Array.isArray(existing)) {
      day[rowId] = normalizeCellForRow(row, null);
    } else {
      const normalized = normalizeCellForRow(row, existing);
      Object.keys(existing).forEach(function(key) { delete existing[key]; });
      Object.assign(existing, normalized);
      day[rowId] = existing;
    }
    return day[rowId];
  }
  if (existing && typeof existing === "object" && !Array.isArray(existing)) return existing;
  day[rowId] = createTextCell();
  return day[rowId];
}

function setCell(state, dateKey, rowId, cell) {
  if (!state.cells[dateKey]) state.cells[dateKey] = {};
  state.cells[dateKey][rowId] = cell;
}

function fillEmptyLessonSlots(state, subject, unit, requestedCount) {
  const validSubject = SUBJECTS.some(function(item) { return item.id === subject; });
  const cleanUnit = String(unit || "").trim();
  const limit = Math.max(1, Math.min(40, Math.floor(Number(requestedCount) || 1)));
  if (!validSubject || !cleanUnit) return [];

  const placed = [];
  const dates = getWeekDatesFromState(state);
  for (const date of dates) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const cell = getCell(state, dateKey, rowId);
      // Only fill truly empty slots; never overwrite existing subjects, notes, units, or absences.
      if (cell.absent || cell.subject || String(cell.unit || "").trim() || String(cell.note || "").trim()) continue;
      cell.subject = subject;
      cell.unit = cleanUnit;
      placed.push({ dateKey: dateKey, rowId: rowId });
      if (placed.length >= limit) return placed;
    }
  }
  return placed;
}

function copyPreviousWeekLessons(state) {
  const copied = [];
  const dates = getWeekDatesFromState(state);
  for (const date of dates) {
    const dateKey = toISODate(date);
    if (getAnnualHolidayForDate(state, dateKey)) continue;
    const previousDate = new Date(date);
    previousDate.setDate(previousDate.getDate() - 7);
    const previousKey = toISODate(previousDate);
    for (let period = 1; period <= state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (state.settings.visible[rowId] === false) continue;
      const sourceDay = state.cells[previousKey] && typeof state.cells[previousKey] === "object" ? state.cells[previousKey] : {};
      const source = normalizeCellForRow(getRowDef(rowId, state), sourceDay[rowId]);
      if (source.absent || !(source.subject || String(source.unit || "").trim() || String(source.note || "").trim())) continue;
      const target = getCell(state, dateKey, rowId);
      if (target.absent || target.subject || String(target.unit || "").trim() || String(target.note || "").trim()) continue;
      target.subject = source.subject;
      target.unit = source.unit;
      target.note = source.note;
      target.absent = false;
      copied.push({ dateKey: dateKey, rowId: rowId });
    }
  }
  return copied;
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
  if (source.absent || !(source.subject || String(source.unit || "").trim() || String(source.note || "").trim())) {
    return { ok: false, reason: "移動元に授業内容がありません。" };
  }
  const target = getCell(state, targetDateKey, targetRowId);
  if (target.absent || target.subject || String(target.unit || "").trim() || String(target.note || "").trim()) {
    return { ok: false, reason: "移動先は空いているコマを選んでください。既存の入力は変更していません。" };
  }

  target.subject = source.subject;
  target.unit = source.unit;
  target.note = source.note;
  target.absent = false;
  source.subject = "";
  source.unit = "";
  source.note = "";
  source.absent = false;
  return { ok: true, sourceDateKey: sourceDateKey, sourceRowId: sourceRowId, targetDateKey: targetDateKey, targetRowId: targetRowId };
}

function removeCell(state, dateKey, rowId) {
  if (state.cells[dateKey]) delete state.cells[dateKey][rowId];
}

function getVisibleRows(state) {
  const rows = getAllRows(state);
  const byId = new Map(rows.map(row => [row.id, row]));
  const order = Array.isArray(state.settings.rowOrder) ? state.settings.rowOrder : rows.map(row => row.id);
  const ordered = order.map(id => byId.get(id)).filter(Boolean);
  rows.forEach(row => { if (!order.includes(row.id)) ordered.push(row); });
  return ordered.filter(row => {
    if (row.id === "notice") return false;
    if (row.type === "lesson") return row.period <= state.settings.periodCount && state.settings.visible[row.id] !== false;
    return state.settings.visible[row.id] !== false;
  });
}

function getSubject(subjectId) {
  return SUBJECTS.find(subject => subject.id === subjectId) || null;
}

function normalizeAnnualDate(value) {
  const text = String(value || "");
  return isValidISODate(text) ? text : "";
}

function getAnnualEntriesForDate(state, dateKey) {
  const target = normalizeAnnualDate(dateKey);
  if (!target) return [];
  const annual = state.calendar && Array.isArray(state.calendar.annual) ? state.calendar.annual : [];
  return annual
    .filter(function(entry) {
      const start = normalizeAnnualDate(entry.startDate);
      const end = normalizeAnnualDate(entry.endDate || entry.startDate);
      return start && end && start <= target && target <= end;
    })
    .sort(function(a, b) {
      if (a.kind !== b.kind) return a.kind === "holiday" ? -1 : 1;
      return String(a.name).localeCompare(String(b.name), "ja");
    });
}

function getAnnualHolidayForDate(state, dateKey) {
  return getAnnualEntriesForDate(state, dateKey).find(function(entry) {
    return entry.kind === "holiday";
  }) || null;
}

function getAnnualEventTextForDate(state, dateKey) {
  return getAnnualEntriesForDate(state, dateKey)
    .map(function(entry) {
      return entry.kind === "holiday" ? entry.name + "（祝日）" : entry.name;
    })
    .filter(Boolean)
    .join("\n");
}

function createAnnualEntry(data = {}) {
  const startDate = normalizeAnnualDate(data.startDate || data.date);
  const endDate = normalizeAnnualDate(data.endDate || startDate) || startDate;
  return {
    id: String(data.id || ("annual-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8))),
    startDate,
    endDate: endDate < startDate ? startDate : endDate,
    kind: data.kind === "holiday" ? "holiday" : "event",
    name: String(data.name || "").trim()
  };
}

// ---- AI仮入力 ----
// エージェント型AIに名前付き項目のJSONで仮入力してもらうための形式。
// 丸ごとの保存データ（JSON読み込み）とは別に、その週のマスだけを対象にする。
const AI_INPUT_TEXT_ROWS = {
  "行事予定": "event",
  "朝": "morning",
  "中休み": "break",
  "昼①": "lunch1",
  "昼②": "lunch2",
  "持ち物": "items",
  "下校": "leaving"
};
const AI_INPUT_KEYS = ["週の開始日", "授業", "お知らせ"].concat(Object.keys(AI_INPUT_TEXT_ROWS));
const AI_INPUT_LESSON_KEYS = ["日付", "時間目", "教科", "単元", "欠課", "メモ"];

function isPlainObjectValue(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// AIの回答をそのまま貼れるよう、コードブロック記号や前後の文章を取り除く。
function parseAIInputText(text) {
  let source = String(text || "").trim();
  if (!source) throw new Error("仮入力JSONが空です。AIの回答を貼り付けてください。");
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) source = fenced[1].trim();
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("JSONが見つかりません。{ から } までのJSONを貼り付けてください。");
  }
  let data;
  try {
    data = JSON.parse(source.slice(start, end + 1));
  } catch (error) {
    throw new Error("JSONの形式が正しくありません（" + error.message + "）。カンマや引用符を確認してください。");
  }
  if (!isPlainObjectValue(data)) throw new Error("仮入力JSONは { } で囲まれたオブジェクトにしてください。");
  return data;
}

function formatAIInputDate(dateKey) {
  const date = fromISODate(dateKey);
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  return (date.getMonth() + 1) + "/" + date.getDate() + "（" + weekdays[date.getDay()] + "）";
}

// 全項目を検証し、問題があれば一覧で返す。エラーがある場合は何も反映しない。
function validateAIInput(data, state) {
  const errors = [];
  const plan = { weekStart: state.meta.weekStart, lessons: [], texts: [], notice: null };
  if (!isPlainObjectValue(data)) {
    return { errors: ["仮入力JSONは { } で囲まれたオブジェクトにしてください。"], plan: plan };
  }

  Object.keys(data).forEach(function(key) {
    if (!AI_INPUT_KEYS.includes(key)) {
      errors.push("知らない項目「" + key + "」があります。使える項目は「" + AI_INPUT_KEYS.join("」「") + "」です。");
    }
  });

  if (data["週の開始日"] !== undefined) {
    if (!isValidISODate(data["週の開始日"])) {
      errors.push("「週の開始日」は YYYY-MM-DD 形式の日付にしてください（例：2027-01-11）。");
    } else {
      plan.weekStart = toISODate(getMonday(fromISODate(data["週の開始日"])));
    }
  }
  const weekDates = getWeekDates(plan.weekStart, [0, 1, 2, 3, 4, 5, 6]).map(toISODate);
  const weekRangeLabel = formatAIInputDate(weekDates[0]) + "〜" + formatAIInputDate(weekDates[6]);
  const visibleWeekdays = new Set(state.settings.weekdays || [1, 2, 3, 4, 5]);

  function checkDate(value, where) {
    if (!isValidISODate(value)) {
      errors.push(where + "：日付は YYYY-MM-DD 形式にしてください（例：" + weekDates[0] + "）。");
      return false;
    }
    if (!weekDates.includes(value)) {
      errors.push(where + "：" + value + " は対象の週（" + weekRangeLabel + "）の範囲外です。");
      return false;
    }
    if (!visibleWeekdays.has(fromISODate(value).getDay())) {
      errors.push(where + "：" + formatAIInputDate(value) + " は週案に表示されていない曜日です。「週案の設定」で表示する曜日を確認してください。");
      return false;
    }
    return true;
  }

  const seenLessons = new Set();
  if (data["授業"] !== undefined) {
    if (!Array.isArray(data["授業"])) {
      errors.push("「授業」は [ ] の配列にしてください。");
    } else {
      data["授業"].forEach(function(item, index) {
        const where = "授業の" + (index + 1) + "件目";
        if (!isPlainObjectValue(item)) {
          errors.push(where + "：{ } のオブジェクトにしてください。");
          return;
        }
        Object.keys(item).forEach(function(key) {
          if (!AI_INPUT_LESSON_KEYS.includes(key)) {
            errors.push(where + "：知らない項目「" + key + "」があります。使える項目は「" + AI_INPUT_LESSON_KEYS.join("」「") + "」です。");
          }
        });
        const dateKey = item["日付"];
        const dateOk = checkDate(dateKey, where);
        const period = Number(item["時間目"]);
        let periodOk = true;
        if (!Number.isInteger(period) || period < 1 || period > 8) {
          errors.push(where + "：「時間目」は1〜8の整数にしてください。");
          periodOk = false;
        } else if (period > state.settings.periodCount || state.settings.visible["p" + period] === false) {
          errors.push(where + "：" + period + "時間目は週案に表示されていません。「週案の設定」で時間目の表示を確認してください。");
          periodOk = false;
        }
        const absent = item["欠課"] === true;
        if (item["欠課"] !== undefined && typeof item["欠課"] !== "boolean") {
          errors.push(where + "：「欠課」は true か false にしてください。");
        }
        const subject = item["教科"] === undefined ? "" : String(item["教科"]).trim();
        if (!subject && !absent) {
          errors.push(where + "：「教科」がありません。欠課のときは「欠課\": true と書いてください。");
        } else if (subject && !SUBJECTS.some(function(entry) { return entry.id === subject; })) {
          errors.push(where + "：教科「" + subject + "」は使えません。使える教科は「" +
            SUBJECTS.map(function(entry) { return entry.id; }).join("」「") + "」です。");
        }
        const unit = item["単元"] === undefined ? null : String(item["単元"]);
        const note = item["メモ"] === undefined ? null : String(item["メモ"]);
        if (dateOk && periodOk) {
          const slotKey = dateKey + "|p" + period;
          if (seenLessons.has(slotKey)) {
            errors.push(where + "：" + formatAIInputDate(dateKey) + "の" + period + "時間目が重複しています。");
            return;
          }
          seenLessons.add(slotKey);
          plan.lessons.push({ dateKey: dateKey, period: period, subject: subject, unit: unit, note: note, absent: absent });
        }
      });
    }
  }

  Object.keys(AI_INPUT_TEXT_ROWS).forEach(function(label) {
    const value = data[label];
    if (value === undefined) return;
    const rowId = AI_INPUT_TEXT_ROWS[label];
    if (!isPlainObjectValue(value)) {
      errors.push("「" + label + "」は { \"日付\": \"内容\" } の形にしてください。");
      return;
    }
    if (state.settings.visible[rowId] === false) {
      errors.push("「" + label + "」の行は週案に表示されていません。「週案の設定」で行の表示を確認してください。");
      return;
    }
    Object.keys(value).forEach(function(dateKey) {
      const where = "「" + label + "」の" + dateKey;
      if (!checkDate(dateKey, where)) return;
      let text = value[dateKey];
      if (typeof text !== "string" && typeof text !== "number") {
        errors.push(where + "：内容は文字列にしてください。");
        return;
      }
      text = String(text);
      if (rowId === "leaving" && text.trim() !== "") {
        const match = text.trim().match(/^(\d{1,2}):([0-5]\d)$/);
        if (!match || Number(match[1]) > 23) {
          errors.push(where + "：下校時刻は「15:30」のような時刻にしてください。");
          return;
        }
        text = String(Number(match[1])).padStart(2, "0") + ":" + match[2];
      }
      plan.texts.push({ dateKey: dateKey, rowId: rowId, label: label, text: text });
    });
  });

  if (data["お知らせ"] !== undefined) {
    if (typeof data["お知らせ"] !== "string") {
      errors.push("「お知らせ」は文字列にしてください。");
    } else if (state.settings.visible.notice === false) {
      errors.push("「お知らせ」は週案に表示されていません。「週案の設定」で表示を確認してください。");
    } else {
      plan.notice = data["お知らせ"];
    }
  }

  if (!errors.length && !plan.lessons.length && !plan.texts.length && plan.notice === null) {
    errors.push("反映できる項目がありません。「授業」や「持ち物」などを入れてください。");
  }
  return { errors: errors, plan: plan };
}

// 上書きになるマスの数。確認ダイアログの前提として数える。
function countAIInputOverwrites(state, plan) {
  let count = 0;
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    if (cell.absent || cell.subject || String(cell.unit || "").trim() || String(cell.note || "").trim()) count += 1;
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    const current = item.rowId === "leaving" ? cell.time : cell.text;
    if (String(current || "").trim() !== "") count += 1;
  });
  if (plan.notice !== null && getWeekNotice(state, plan.weekStart).trim() !== "") count += 1;
  return count;
}

function applyAIInput(state, plan) {
  state.meta.weekStart = plan.weekStart;
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    if (lesson.subject) cell.subject = lesson.subject;
    if (lesson.unit !== null) cell.unit = lesson.unit;
    if (lesson.note !== null) cell.note = lesson.note;
    cell.absent = !!lesson.absent;
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    if (item.rowId === "leaving") cell.time = item.text;
    else cell.text = item.text;
  });
  if (plan.notice !== null) setWeekNotice(state, plan.notice, plan.weekStart);
  return {
    lessons: plan.lessons.length,
    texts: plan.texts.length,
    notice: plan.notice !== null
  };
}

function buildAIInputExample(state) {
  const dates = getWeekDatesFromState(state).map(toISODate);
  const first = dates[0];
  const second = dates[1] || dates[0];
  return {
    "週の開始日": state.meta.weekStart,
    "授業": [
      { "日付": first, "時間目": 1, "教科": "算数", "単元": "比例と反比例" },
      { "日付": first, "時間目": 2, "教科": "国語", "単元": "鳥獣戯画を読む" },
      { "日付": second, "時間目": 1, "教科": "体育", "単元": "跳び箱運動", "欠課": false }
    ],
    "行事予定": {},
    "朝": { [first]: "読書" },
    "中休み": { [first]: "外遊び" },
    "昼①": { [first]: "給食" },
    "昼②": { [first]: "そうじ" },
    "持ち物": { [second]: "体操着" },
    "下校": { [first]: "15:30" },
    "お知らせ": "来週の持ち物を確認してください。"
  };
}

function buildAIInputPrompt(state) {
  const dates = getWeekDatesFromState(state);
  const dateList = dates.map(function(date) {
    return toISODate(date) + "（" + "日月火水木金土"[date.getDay()] + "）";
  }).join("、");
  const example = JSON.stringify(buildAIInputExample(state), null, 2);
  return [
    "小学校の週案メーカーに読み込む「AI仮入力JSON」を作ってください。",
    "",
    "対象の週：週の開始日は " + state.meta.weekStart + " です。日付は " + dateList + " の範囲で書いてください。",
    "",
    "形式は次のとおりです。項目名はこの日本語の名前をそのまま使ってください。",
    "- 「週の開始日」：週の月曜日の日付（YYYY-MM-DD）",
    "- 「授業」：配列。各要素は {\"日付\": \"YYYY-MM-DD\", \"時間目\": 1, \"教科\": \"算数\", \"単元\": \"単元名\"} の形。欠課のコマは \"欠課\": true を付けます。メモは任意で \"メモ\" に書けます。",
    "- 「行事予定」「朝」「中休み」「昼①」「昼②」「持ち物」「下校」：それぞれ {\"日付\": \"内容\"} の形。下校は \"15:30\" のような時刻です。",
    "- 「お知らせ」：保護者向けのお知らせ文（文字列）",
    "- すべての項目は任意です。分からない項目は無理に埋めず、省略してください。",
    "",
    "使える教科名は次のとおりです。これ以外の教科名は使わないでください。",
    SUBJECTS.map(function(subject) { return subject.id; }).join("、"),
    "",
    "記入例：",
    example,
    "",
    "出力はJSONだけにしてください。説明文やコードブロックは付けないでください。"
  ].join("\n");
}


window.WEEKLY_PLAN = {
  WEEKLY_PLAN_VERSION,
  SUBJECTS,
  ROW_DEFS,
  DEFAULT_LABELS,
  toISODate,
  isValidISODate,
  fromISODate,
  getMonday,
  getWeekDates,
  getWeekDatesFromState,
  defaultState,
  makeTimetableTemplate,
  normalizeState,
  createLessonCell,
  createTextCell,
  createTimeCell,
  getRowDef,
  getAllRows,
  getCell,
  setCell,
  fillEmptyLessonSlots,
  copyPreviousWeekLessons,
  moveLessonToEmptySlot,
  removeCell,
  getVisibleRows,
  getSubject,
  getAnnualEntriesForDate,
  getAnnualHolidayForDate,
  getAnnualEventTextForDate,
  getWeekNotice,
  setWeekNotice,
  createAnnualEntry,
  parseAIInputText,
  validateAIInput,
  countAIInputOverwrites,
  applyAIInput,
  buildAIInputExample,
  buildAIInputPrompt
};
