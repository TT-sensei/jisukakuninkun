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
  { id: "委員会", label: "委員会", color: "#66727e", countedDefault: false },
  { id: "クラブ", label: "クラブ", color: "#66727e", countedDefault: false },
  { id: "行事", label: "行事", color: "#66727e", countedDefault: false }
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

function normalizeCountSubjects(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  SUBJECTS.forEach(function(subject) {
    if (typeof source[subject.id] === "boolean") result[subject.id] = source[subject.id];
  });
  return result;
}

function normalizeTermStarts(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  ["term1", "term2", "term3"].forEach(function(key) {
    result[key] = isValidISODate(source[key]) ? source[key] : "";
  });
  return result;
}

function normalizeDayTypes(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  Object.keys(source).forEach(function(dateKey) {
    if (!isValidISODate(dateKey)) return;
    const text = String(source[dateKey] || "").trim().slice(0, 20);
    if (text) result[dateKey] = text;
  });
  return result;
}

// 年度の月順（4月が先頭、3月が最後）。目安の月の並び替えと前後判定に使う。
function schoolMonthIndex(month) {
  const value = Number(month);
  if (!Number.isInteger(value) || value < 1 || value > 12) return -1;
  return (value + 8) % 12;
}

function compareAnnualUnits(a, b) {
  return schoolMonthIndex(a.month) - schoolMonthIndex(b.month);
}

// 年間単元計画（先生が自分の教科書の計画をAIでJSON化して取り込んだもの）。
// 形は { 教科id: [{ name, month, hours?, contents? }] }。データ自体は同梱しない。
// contents は1時間ごとの学習内容のリスト（任意）。旧データに無ければ
// 空として読む。壊れた項目は落として残りを生かす。
function normalizeAnnualUnits(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  SUBJECTS.forEach(function(subject) {
    const list = source[subject.id];
    if (!Array.isArray(list)) return;
    const seen = new Set();
    const units = [];
    list.forEach(function(item) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return;
      const name = String(item.name || "").trim().slice(0, 100);
      const month = Number(item.month);
      if (!name || schoolMonthIndex(month) < 0) return;
      const key = name + "|" + month;
      if (seen.has(key)) return;
      seen.add(key);
      const unit = { name: name, month: month };
      const hours = Number(item.hours);
      if (item.hours !== undefined && item.hours !== null && item.hours !== "" &&
          Number.isFinite(hours) && hours > 0 && hours <= 500) {
        unit.hours = Math.round(hours * 10) / 10;
      }
      if (Array.isArray(item.contents)) {
        // 学習内容は時間目の順番が意味を持つので、空の要素も位置を保って残す。
        const contents = item.contents.slice(0, 100).map(function(entry) {
          return String(entry === null || entry === undefined ? "" : entry).trim().slice(0, 200);
        });
        while (contents.length && !contents[contents.length - 1]) contents.pop();
        if (contents.length) unit.contents = contents;
      }
      units.push(unit);
    });
    if (units.length) {
      result[subject.id] = units
        .map(function(unit, index) { return { unit: unit, index: index }; })
        .sort(function(a, b) { return compareAnnualUnits(a.unit, b.unit) || a.index - b.index; })
        .map(function(entry) { return entry.unit; })
        .slice(0, 200);
    }
  });
  return result;
}

// 進捗の確定（学期途中からの開始）。形は
// { 教科id: { unitName, month, doneCount } } で、「週案への入力を始める前に、
// その単元の何時間目まで進んでいたか」を表す。単元候補と進み具合表示では、
// 確定分に実入力のコマ数を足して続きを決める（二重に数えないため、
// 確定値には入力済みコマの分を含めない運用にする）。
function normalizeUnitProgress(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  SUBJECTS.forEach(function(subject) {
    const item = source[subject.id];
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const unitName = String(item.unitName || "").trim().slice(0, 100);
    if (!unitName) return;
    const month = Number(item.month);
    const doneCount = Number(item.doneCount);
    result[subject.id] = {
      unitName: unitName,
      month: schoolMonthIndex(month) >= 0 ? month : 0,
      doneCount: Number.isFinite(doneCount)
        ? Math.min(500, Math.max(0, Math.round(doneCount))) : 0
    };
  });
  return result;
}

function isValidExportedAt(value) {
  if (!value || typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.getFullYear() >= 2000 && date.getFullYear() <= 2100;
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
      annualHours: {},
      initialHours: {},
      initialHoursDate: "",
      termSystem: "3",
      termStarts: { term1: "", term2: "", term3: "" },
      yearEndDate: "",
      countSubjects: {},
      showLessonContentInPrint: true,
      showUnitProgressInPrint: true,
      setupGuideSeen: false,
      lastExportedAt: ""
    },
    dayTypes: {},
    annualUnits: {},
    unitProgress: {},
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
      annualHours: normalizeAnnualHours((source.settings || {}).annualHours),
      initialHours: normalizeAnnualHours((source.settings || {}).initialHours),
      initialHoursDate: isValidISODate((source.settings || {}).initialHoursDate)
        ? (source.settings || {}).initialHoursDate : "",
      termSystem: String((source.settings || {}).termSystem) === "2" ? "2" : "3",
      termStarts: normalizeTermStarts((source.settings || {}).termStarts),
      yearEndDate: isValidISODate((source.settings || {}).yearEndDate)
        ? (source.settings || {}).yearEndDate : "",
      countSubjects: normalizeCountSubjects((source.settings || {}).countSubjects),
      // 初回案内は保存データが無い初回だけ出す。既存データ（項目が無いもの）は
      // 案内済みとして扱い、既存ユーザーに突然出さない。
      setupGuideSeen: source.settings && Object.prototype.hasOwnProperty.call(source.settings, "setupGuideSeen")
        ? !!source.settings.setupGuideSeen
        : Object.keys(source).length > 0,
      lastExportedAt: isValidExportedAt((source.settings || {}).lastExportedAt)
        ? String(source.settings.lastExportedAt) : ""
    },
    dayTypes: normalizeDayTypes(source.dayTypes),
    annualUnits: normalizeAnnualUnits(source.annualUnits),
    unitProgress: normalizeUnitProgress(source.unitProgress),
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
              kind: ["holiday", "closure"].includes(item.kind) ? item.kind : "event",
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
  state.settings.showLessonContentInPrint = state.settings.showLessonContentInPrint !== false;
  state.settings.showUnitProgressInPrint = state.settings.showUnitProgressInPrint !== false;
  // 試作段階で入れた設定が残っていても、無害に落とす。
  delete state.settings.showShareQR;
  delete state.settings.lessonCellStyle;

  for (const date of getWeekDates(state.meta.weekStart, [0,1,2,3,4,5,6])) {
    const key = toISODate(date);
    if (!state.cells[key] || typeof state.cells[key] !== "object") state.cells[key] = {};
  }

  return state;
}

function createLessonCell(subject = "", unit = "", note = "", absent = false, status = "", originalSubject = "", content = "") {
  const cell = {
    kind: "lesson",
    subject: SUBJECTS.some(function(item) { return item.id === subject; }) ? subject : "",
    unit: String(unit || ""),
    // 学習内容（その時間に学ぶこと）。単元候補から自動で入り、コマ側で書き換えられる。
    content: String(content || ""),
    // 単元の何時間目か／全何時間か。表示は原則その場で数え直すが、年間単元を
    // 含まない共有表示でも進み具合が出るよう、入れた時点の値も残す。
    unitPeriod: 0,
    unitTotal: 0,
    note: String(note || ""),
    absent: false,
    status: "normal",
    originalSubject: SUBJECTS.some(function(item) { return item.id === originalSubject; }) ? originalSubject : ""
  };
  if (status === "absent" || absent) {
    cell.status = "absent";
    cell.absent = true;
    if (!cell.originalSubject) cell.originalSubject = cell.subject;
    cell.subject = cell.originalSubject;
  } else if (status === "transfer") {
    cell.status = "transfer";
  } else {
    cell.originalSubject = "";
  }
  return cell;
}

function normalizeLessonCell(source) {
  const item = source && typeof source === "object" && !Array.isArray(source) ? source : {};
  const valid = function(value) {
    const text = String(value || "");
    return SUBJECTS.some(function(entry) { return entry.id === text; }) ? text : "";
  };
  const subject = valid(item.subject);
  let originalSubject = valid(item.originalSubject);
  const content = String(item.content || "");
  const unitPeriodRaw = Number(item.unitPeriod);
  const unitPeriod = Number.isInteger(unitPeriodRaw) && unitPeriodRaw > 0 && unitPeriodRaw <= 500
    ? unitPeriodRaw : 0;
  const unitTotalRaw = Number(item.unitTotal);
  const unitTotal = Number.isFinite(unitTotalRaw) && unitTotalRaw > 0 && unitTotalRaw <= 500
    ? Math.round(unitTotalRaw * 10) / 10 : 0;
  // 旧データは absent のみ。新データは status を正とし、absent は互換用に同期する。
  let status = ["absent", "transfer"].includes(item.status) ? item.status : "normal";
  if (status === "normal" && item.absent) status = "absent";
  if (status === "absent") {
    if (!originalSubject) originalSubject = subject;
    return {
      kind: "lesson",
      subject: originalSubject,
      unit: String(item.unit || ""),
      content: content,
      unitPeriod: unitPeriod,
      unitTotal: unitTotal,
      note: String(item.note || ""),
      absent: true,
      status: "absent",
      originalSubject: originalSubject
    };
  }
  if (status === "transfer") {
    return {
      kind: "lesson",
      subject: subject,
      unit: String(item.unit || ""),
      content: content,
      unitPeriod: unitPeriod,
      unitTotal: unitTotal,
      note: String(item.note || ""),
      absent: false,
      status: "transfer",
      originalSubject: originalSubject
    };
  }
  return {
    kind: "lesson",
    subject: subject,
    unit: String(item.unit || ""),
    content: content,
    unitPeriod: unitPeriod,
    unitTotal: unitTotal,
    note: String(item.note || ""),
    absent: false,
    status: "normal",
    originalSubject: ""
  };
}

// 教科選択（通常の教科名 / __absent__ / __transfer__ / __normal__）をコマへ反映する。
// 欠課では元の教科を保持し、単元名・メモは消さない（メモは欠課の理由として使える）。
// 振替中に教科を選び直した場合は「実施する教科」の変更として扱い、元の教科を保持する。
// ただし元の教科を選び直した場合は振替の解除として扱う。
// __normal__ は欠課・振替の解除で、表示中の教科（欠課は元の教科、振替は実施教科）のまま通常に戻す。
function applyLessonSubjectChoice(cell, value) {
  if (value === "__normal__") {
    cell.status = "normal";
    cell.absent = false;
    cell.originalSubject = "";
    return cell;
  }
  if (value === "__absent__") {
    if (cell.status !== "absent") {
      cell.originalSubject = cell.status === "transfer"
        ? (cell.originalSubject || cell.subject || "")
        : (cell.subject || "");
    }
    cell.status = "absent";
    cell.absent = true;
    cell.subject = cell.originalSubject || "";
    return cell;
  }
  if (value === "__transfer__") {
    if (cell.status !== "transfer") {
      cell.originalSubject = cell.status === "absent"
        ? (cell.originalSubject || cell.subject || "")
        : (cell.subject || "");
      if (!cell.subject) cell.subject = cell.originalSubject;
    }
    cell.status = "transfer";
    cell.absent = false;
    return cell;
  }
  const subject = SUBJECTS.some(function(item) { return item.id === value; }) ? value : "";
  if (cell.status === "transfer" && subject && subject !== cell.originalSubject) {
    cell.subject = subject;
    cell.absent = false;
    return cell;
  }
  cell.status = "normal";
  cell.absent = false;
  cell.originalSubject = "";
  cell.subject = subject;
  return cell;
}

function setLessonStatus(cell, status) {
  if (status === "absent") return applyLessonSubjectChoice(cell, "__absent__");
  if (status === "transfer") return applyLessonSubjectChoice(cell, "__transfer__");
  const restored = cell.subject || cell.originalSubject || "";
  cell.status = "normal";
  cell.absent = false;
  cell.originalSubject = "";
  cell.subject = restored;
  return cell;
}

function lessonStatusLabel(cell) {
  if (!cell) return "";
  if (cell.status === "absent" || cell.absent) {
    return cell.originalSubject ? "欠課（" + cell.originalSubject + "）" : "欠課";
  }
  if (cell.status === "transfer") {
    return cell.originalSubject ? "振替（" + cell.originalSubject + "から）" : "振替";
  }
  return "";
}

function normalizeCellForRow(row, value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  if (row.type === "lesson") {
    return normalizeLessonCell(source);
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
      if (cell.absent || cell.status !== "normal" || cell.subject || String(cell.unit || "").trim() || String(cell.content || "").trim() || String(cell.note || "").trim()) continue;
      cell.subject = subject;
      cell.unit = cleanUnit;
      cell.originalSubject = "";
      applyAnnualUnitToCell(state, dateKey, rowId);
      placed.push({ dateKey: dateKey, rowId: rowId });
      if (placed.length >= limit) return placed;
    }
  }
  return placed;
}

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
      const rank = { closure: 0, holiday: 1, event: 2 };
      if (a.kind !== b.kind) return (rank[a.kind] ?? 2) - (rank[b.kind] ?? 2);
      return String(a.name).localeCompare(String(b.name), "ja");
    });
}

// 祝日（holiday）と休業（closure）はどちらも「その日は授業なし」として扱う。
function getAnnualHolidayForDate(state, dateKey) {
  return getAnnualEntriesForDate(state, dateKey).find(function(entry) {
    return entry.kind === "holiday" || entry.kind === "closure";
  }) || null;
}

function getAnnualClosureForDate(state, dateKey) {
  return getAnnualEntriesForDate(state, dateKey).find(function(entry) {
    return entry.kind === "closure";
  }) || null;
}

function getAnnualEventTextForDate(state, dateKey) {
  return getAnnualEntriesForDate(state, dateKey)
    .map(function(entry) {
      if (entry.kind === "holiday") return entry.name + "（祝日）";
      if (entry.kind === "closure") return entry.name + "（休業）";
      return entry.name;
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
    kind: ["holiday", "closure"].includes(data.kind) ? data.kind : "event",
    name: String(data.name || "").trim()
  };
}

// 日本の祝日（国民の祝日・休日）。
// 出典：内閣府「国民の祝日について」CSV
// https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv
// （2026-12-24に取得し、2024年〜2027年分をそのまま収録。収録は2027-11-23まで）
// 日付は計算や推測で作らず、この一覧にあるものだけを使う。
// 翌年分は毎年2月ごろ内閣府CSVへ追加されるため、新しい年度を使う前に
// この一覧へ取り直して追加すること（未収録の期間は画面でも知らせる）。
const NATIONAL_HOLIDAYS = {
  "2024-01-01": "元日", "2024-01-08": "成人の日", "2024-02-11": "建国記念の日",
  "2024-02-12": "休日", "2024-02-23": "天皇誕生日", "2024-03-20": "春分の日",
  "2024-04-29": "昭和の日", "2024-05-03": "憲法記念日", "2024-05-04": "みどりの日",
  "2024-05-05": "こどもの日", "2024-05-06": "休日", "2024-07-15": "海の日",
  "2024-08-11": "山の日", "2024-08-12": "休日", "2024-09-16": "敬老の日",
  "2024-09-22": "秋分の日", "2024-09-23": "休日", "2024-10-14": "スポーツの日",
  "2024-11-03": "文化の日", "2024-11-04": "休日", "2024-11-23": "勤労感謝の日",
  "2025-01-01": "元日", "2025-01-13": "成人の日", "2025-02-11": "建国記念の日",
  "2025-02-23": "天皇誕生日", "2025-02-24": "休日", "2025-03-20": "春分の日",
  "2025-04-29": "昭和の日", "2025-05-03": "憲法記念日", "2025-05-04": "みどりの日",
  "2025-05-05": "こどもの日", "2025-05-06": "休日", "2025-07-21": "海の日",
  "2025-08-11": "山の日", "2025-09-15": "敬老の日", "2025-09-23": "秋分の日",
  "2025-10-13": "スポーツの日", "2025-11-03": "文化の日", "2025-11-23": "勤労感謝の日",
  "2025-11-24": "休日", "2026-01-01": "元日", "2026-01-12": "成人の日",
  "2026-02-11": "建国記念の日", "2026-02-23": "天皇誕生日", "2026-03-20": "春分の日",
  "2026-04-29": "昭和の日", "2026-05-03": "憲法記念日", "2026-05-04": "みどりの日",
  "2026-05-05": "こどもの日", "2026-05-06": "休日", "2026-07-20": "海の日",
  "2026-08-11": "山の日", "2026-09-21": "敬老の日", "2026-09-22": "休日",
  "2026-09-23": "秋分の日", "2026-10-12": "スポーツの日", "2026-11-03": "文化の日",
  "2026-11-23": "勤労感謝の日", "2027-01-01": "元日", "2027-01-11": "成人の日",
  "2027-02-11": "建国記念の日", "2027-02-23": "天皇誕生日", "2027-03-21": "春分の日",
  "2027-03-22": "休日", "2027-04-29": "昭和の日", "2027-05-03": "憲法記念日",
  "2027-05-04": "みどりの日", "2027-05-05": "こどもの日", "2027-07-19": "海の日",
  "2027-08-11": "山の日", "2027-09-20": "敬老の日", "2027-09-23": "秋分の日",
  "2027-10-11": "スポーツの日", "2027-11-03": "文化の日", "2027-11-23": "勤労感謝の日"
};
const NATIONAL_HOLIDAYS_COVERAGE_END = "2027-11-23";

// 指定した年度（4月〜翌年3月）の祝日一覧。収録範囲を超える年度は
// complete: false になり、未収録の期間を呼び出し側が知らせる。
function nationalHolidaysForSchoolYear(schoolYear) {
  const year = Number(schoolYear);
  const start = year + "-04-01";
  const end = (year + 1) + "-03-31";
  const entries = Object.keys(NATIONAL_HOLIDAYS).sort()
    .filter(function(date) { return date >= start && date <= end; })
    .map(function(date) { return { date: date, name: NATIONAL_HOLIDAYS[date] }; });
  return {
    schoolYear: year,
    entries: entries,
    complete: end <= NATIONAL_HOLIDAYS_COVERAGE_END,
    coverageEnd: NATIONAL_HOLIDAYS_COVERAGE_END
  };
}

// 祝日を年間予定へ取り込む。手入力の予定は上書き・削除しない。
// 同じ日に祝日・休業がすでにあれば、その日は追加しない（手入力を優先）。
function importNationalHolidaysToState(state, schoolYear) {
  const result = nationalHolidaysForSchoolYear(schoolYear);
  let added = 0;
  let skipped = 0;
  result.entries.forEach(function(entry) {
    if (getAnnualHolidayForDate(state, entry.date)) {
      skipped += 1;
      return;
    }
    state.calendar.annual.push(createAnnualEntry({
      startDate: entry.date,
      endDate: entry.date,
      kind: "holiday",
      name: entry.name
    }));
    added += 1;
  });
  return {
    schoolYear: result.schoolYear,
    added: added,
    skipped: skipped,
    total: result.entries.length,
    complete: result.complete,
    coverageEnd: result.coverageEnd
  };
}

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
const AI_INPUT_LESSON_KEYS = ["日付", "時間目", "教科", "単元", "学習内容", "欠課", "メモ"];

function isPlainObjectValue(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// AIの回答をそのまま貼れるよう、コードブロック記号や前後の文章を取り除く。
// AI仮入力（オブジェクト）と年間単元（オブジェクト／配列）の両方で使う。
function parseNamedJSONText(text, emptyMessage) {
  let source = String(text || "").trim();
  if (!source) throw new Error(emptyMessage || "JSONが空です。AIの回答を貼り付けてください。");
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) source = fenced[1].trim();
  const objectStart = source.indexOf("{");
  const arrayStart = source.indexOf("[");
  let start = -1;
  let end = -1;
  if (arrayStart >= 0 && (objectStart < 0 || arrayStart < objectStart)) {
    start = arrayStart;
    end = source.lastIndexOf("]");
  } else if (objectStart >= 0) {
    start = objectStart;
    end = source.lastIndexOf("}");
  }
  if (start < 0 || end <= start) {
    throw new Error("JSONが見つかりません。{ から } までのJSONを貼り付けてください。");
  }
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch (error) {
    throw new Error("JSONの形式が正しくありません（" + error.message + "）。カンマや引用符を確認してください。");
  }
}

function parseAIInputText(text) {
  const data = parseNamedJSONText(text, "仮入力JSONが空です。AIの回答を貼り付けてください。");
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
        const content = item["学習内容"] === undefined ? null : String(item["学習内容"]);
        const note = item["メモ"] === undefined ? null : String(item["メモ"]);
        if (dateOk && periodOk) {
          const slotKey = dateKey + "|p" + period;
          if (seenLessons.has(slotKey)) {
            errors.push(where + "：" + formatAIInputDate(dateKey) + "の" + period + "時間目が重複しています。");
            return;
          }
          seenLessons.add(slotKey);
          plan.lessons.push({ dateKey: dateKey, period: period, subject: subject, unit: unit, content: content, note: note, absent: absent });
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
    if (lesson.unit !== null) cell.unit = lesson.unit;
    if (lesson.content !== null && lesson.content !== undefined) cell.content = lesson.content;
    if (lesson.note !== null) cell.note = lesson.note;
    if (lesson.absent) {
      // 教科が書かれていれば「元の教科」として保持する。
      if (lesson.subject) cell.subject = lesson.subject;
      cell.status = "normal";
      applyLessonSubjectChoice(cell, "__absent__");
    } else if (lesson.subject) {
      cell.status = "normal";
      cell.originalSubject = "";
      applyLessonSubjectChoice(cell, lesson.subject);
    } else {
      cell.absent = false;
      cell.status = "normal";
      cell.originalSubject = "";
    }
    if (!cell.absent && cell.subject && String(cell.unit || "").trim()) {
      applyAnnualUnitToCell(state, lesson.dateKey, "p" + lesson.period);
    }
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


// AI仮入力の差分。反映前に「どこが変わるか」を一覧で見せるために使う。
function describeLessonCell(cell) {
  if (!cell || (!cell.absent && !cell.subject && !String(cell.unit || "").trim() &&
      !String(cell.content || "").trim() && !String(cell.note || "").trim())) {
    return "（空）";
  }
  const parts = [];
  if (cell.absent) parts.push(lessonStatusLabel(cell) || "欠課");
  else if (cell.subject) {
    parts.push(cell.status === "transfer"
      ? cell.subject + "（" + lessonStatusLabel(cell) + "）"
      : cell.subject);
  }
  if (!cell.absent && String(cell.unit || "").trim()) parts.push("単元「" + cell.unit + "」");
  if (!cell.absent && String(cell.content || "").trim()) parts.push("学習内容「" + cell.content + "」");
  if (String(cell.note || "").trim()) parts.push("メモ「" + cell.note + "」");
  return parts.join("・") || "（空）";
}

function buildAIInputDiff(state, plan) {
  const diff = [];
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    const after = {
      subject: lesson.subject || cell.subject || "",
      unit: lesson.unit !== null ? lesson.unit : (cell.unit || ""),
      content: lesson.content !== null && lesson.content !== undefined
        ? lesson.content : (cell.content || ""),
      note: lesson.note !== null ? lesson.note : (cell.note || ""),
      absent: !!lesson.absent,
      status: lesson.absent ? "absent" : "normal",
      originalSubject: lesson.absent ? (lesson.subject || cell.subject || "") : ""
    };
    const beforeText = describeLessonCell(cell);
    const afterText = describeLessonCell(after);
    if (beforeText === afterText) return;
    diff.push({
      dateKey: lesson.dateKey,
      label: formatAIInputDate(lesson.dateKey) + " " + lesson.period + "時間目",
      before: beforeText,
      after: afterText,
      overwrite: beforeText !== "（空）"
    });
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    const current = item.rowId === "leaving" ? (cell.time || "") : (cell.text || "");
    if (String(current) === String(item.text)) return;
    diff.push({
      dateKey: item.dateKey,
      label: formatAIInputDate(item.dateKey) + " " + item.label,
      before: String(current).trim() ? String(current) : "（空）",
      after: String(item.text).trim() ? String(item.text) : "（空）",
      overwrite: String(current).trim() !== ""
    });
  });
  if (plan.notice !== null) {
    const currentNotice = getWeekNotice(state, plan.weekStart);
    if (currentNotice !== plan.notice) {
      diff.push({
        dateKey: plan.weekStart,
        label: "お知らせ",
        before: currentNotice.trim() ? currentNotice : "（空）",
        after: plan.notice.trim() ? plan.notice : "（空）",
        overwrite: currentNotice.trim() !== ""
      });
    }
  }
  return diff;
}

// バックアップ（JSON書き出し）の促し判定。しつこく出さないよう、
// 表示は保存・設定タブの中だけに留める前提の控えめな判定にする。
function backupReminderStatus(state, now) {
  const current = now && typeof now.getTime === "function" && Number.isFinite(now.getTime()) ? now : new Date();
  const last = state.settings && isValidExportedAt(state.settings.lastExportedAt)
    ? new Date(state.settings.lastExportedAt) : null;
  if (!last) {
    return { due: true, lastExportedAt: "", daysSince: null,
      message: "まだJSONを書き出していません。端末を変えるとデータは自動では引き継がれないので、一度書き出しておくと安心です。" };
  }
  const daysSince = Math.floor((current.getTime() - last.getTime()) / 86400000);
  const yearEndSoon = current.getMonth() === 2; // 3月は年度末
  if (daysSince >= 30) {
    return { due: true, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince,
      message: "最後のJSON書き出しから" + daysSince + "日たっています。念のため書き出しておくと安心です。" };
  }
  if (yearEndSoon && daysSince >= 7) {
    return { due: true, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince,
      message: "年度末です。新しい年度を始める前に、JSONを書き出しておくと安心です。" };
  }
  return { due: false, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince, message: "" };
}

// 年度更新: 設定・時間割だけ引き継ぎ、週案・期首累計・年間単元・年間予定を空にする。
// 学期区切りと年度終了日は新しい年度の初期値に戻す（空にすると自動計算される）。
function buildNewSchoolYearState(state) {
  const currentYear = schoolYearOfDate(state.meta.weekStart);
  const nextApril = new Date(currentYear + 1, 3, 1);
  // 4月1日を含む週の月曜は3月になることがあるため、4月1日以降の最初の月曜から始める。
  const firstMonday = getMonday(nextApril);
  if (firstMonday < nextApril) firstMonday.setDate(firstMonday.getDate() + 7);
  const weekStart = toISODate(firstMonday);
  const next = normalizeState(JSON.parse(JSON.stringify(state)));
  next.meta.weekStart = weekStart;
  next.meta.notices = {};
  next.meta.notice = "";
  next.cells = makeDateCells(weekStart);
  next.dayTypes = {};
  next.annualUnits = {};
  next.unitProgress = {};
  next.calendar = { annual: [] };
  next.settings.initialHours = {};
  next.settings.initialHoursDate = "";
  next.settings.termStarts = { term1: "", term2: "", term3: "" };
  next.settings.yearEndDate = "";
  next.settings.setupGuideSeen = true;
  return normalizeState(next);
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
    "- 「授業」：配列。各要素は {\"日付\": \"YYYY-MM-DD\", \"時間目\": 1, \"教科\": \"算数\", \"単元\": \"単元名\", \"学習内容\": \"その時間に学ぶこと\"} の形。欠課のコマは \"欠課\": true を付け、元の教科が分かれば \"教科\" にも書いてください（欠課の記録として残ります）。学習内容とメモは任意で、学習内容は子ども・保護者にも見える短い一文、メモは先生用です。",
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


// ---- 年間単元計画のAI取り込み ----
// 教科書会社の年間指導計画データは同梱・配布しない。先生が自分の教科書の
// 計画をAIに読ませて名前付き項目JSONにし、端末内に取り込む仕組みだけを用意する。
// 目安の月はあくまで目安で、週案への自動配置はしない（候補と目安に徹する）。
// 共有URLには含めない。JSON書き出し・読み込みには含める。
const ANNUAL_UNITS_KEYS = ["教科", "単元"];
const ANNUAL_UNIT_ITEM_KEYS = ["単元名", "目安の月", "時数", "学習内容"];

function parseAnnualUnitsText(text) {
  return parseNamedJSONText(text, "年間単元JSONが空です。AIの回答を貼り付けてください。");
}

function annualUnitsSubjectListLabel() {
  return SUBJECTS.map(function(entry) { return entry.id; }).join("」「");
}

// 全項目を検証し、問題があれば一覧で返す。エラーがある場合は何も反映しない。
// 1教科分のオブジェクトと、複数教科の配列の両方を受け付ける。
function validateAnnualUnits(data) {
  const errors = [];
  const bySubject = new Map();
  const entries = Array.isArray(data) ? data : [data];
  if (!Array.isArray(data) && !isPlainObjectValue(data)) {
    return { errors: ["年間単元JSONは { } のオブジェクトか、複数教科をまとめた [ ] の配列にしてください。"], plan: { subjects: [] } };
  }
  if (!entries.length) {
    return { errors: ["年間単元JSONが空です。「教科」と「単元」を入れてください。"], plan: { subjects: [] } };
  }

  entries.forEach(function(entry, entryIndex) {
    const where = entries.length > 1 ? (entryIndex + 1) + "件目" : "年間単元";
    if (!isPlainObjectValue(entry)) {
      errors.push(where + "：{ \"教科\": \"算数\", \"単元\": [...] } の形にしてください。");
      return;
    }
    Object.keys(entry).forEach(function(key) {
      if (!ANNUAL_UNITS_KEYS.includes(key)) {
        errors.push(where + "：知らない項目「" + key + "」があります。使える項目は「教科」「単元」です。");
      }
    });
    const subject = entry["教科"] === undefined ? "" : String(entry["教科"]).trim();
    let subjectOk = true;
    if (!subject) {
      errors.push(where + "：「教科」がありません。使える教科は「" + annualUnitsSubjectListLabel() + "」です。");
      subjectOk = false;
    } else if (!SUBJECTS.some(function(item) { return item.id === subject; })) {
      errors.push(where + "：教科「" + subject + "」は使えません。使える教科は「" +
        annualUnitsSubjectListLabel() + "」です。");
      subjectOk = false;
    }
    const label = subjectOk ? subject : where;
    if (!Array.isArray(entry["単元"])) {
      errors.push(label + "：「単元」は [ ] の配列にしてください。");
      return;
    }
    if (!entry["単元"].length) {
      errors.push(label + "：「単元」が空です。単元を1つ以上入れてください。");
      return;
    }
    if (entry["単元"].length > 200) {
      errors.push(label + "：「単元」が多すぎます（" + entry["単元"].length + "件）。200件までにしてください。");
      return;
    }
    const units = subjectOk
      ? (bySubject.get(subject) || bySubject.set(subject, []).get(subject))
      : [];
    entry["単元"].forEach(function(item, index) {
      const itemWhere = label + "の単元" + (index + 1) + "件目";
      if (!isPlainObjectValue(item)) {
        errors.push(itemWhere + "：{ \"単元名\": \"...\", \"目安の月\": 11 } の形にしてください。");
        return;
      }
      Object.keys(item).forEach(function(key) {
        if (!ANNUAL_UNIT_ITEM_KEYS.includes(key)) {
          errors.push(itemWhere + "：知らない項目「" + key + "」があります。使える項目は「単元名」「目安の月」「時数」「学習内容」です。");
        }
      });
      const name = typeof item["単元名"] === "string" ? item["単元名"].trim() : "";
      if (!name) {
        errors.push(itemWhere + "：「単元名」がありません。文字列で書いてください。");
      } else if (name.length > 100) {
        errors.push(itemWhere + "：「単元名」が長すぎます（100文字まで）。");
      }
      const monthRaw = item["目安の月"];
      const month = typeof monthRaw === "string" && /^\d{1,2}$/.test(monthRaw.trim())
        ? Number(monthRaw.trim()) : monthRaw;
      if (!Number.isInteger(month) || month < 1 || month > 12) {
        errors.push(itemWhere + "：「目安の月」は4〜3の範囲の整数（月そのもの）にしてください（例：11）。");
      }
      let hours;
      if (item["時数"] !== undefined && item["時数"] !== null && item["時数"] !== "") {
        const rawHours = typeof item["時数"] === "string" && /^\d+(\.\d+)?$/.test(item["時数"].trim())
          ? Number(item["時数"].trim()) : item["時数"];
        if (typeof rawHours !== "number" || !Number.isFinite(rawHours) || rawHours <= 0 || rawHours > 500) {
          errors.push(itemWhere + "：「時数」は1〜500の数にしてください。分からない場合は省略してください。");
        } else {
          hours = Math.round(rawHours * 10) / 10;
        }
      }
      let contents;
      if (item["学習内容"] !== undefined && item["学習内容"] !== null) {
        if (!Array.isArray(item["学習内容"])) {
          errors.push(itemWhere + "：「学習内容」は1時間ごとの内容を並べた [ ] の配列にしてください。分からない場合は省略してください。");
        } else if (item["学習内容"].length > 100) {
          errors.push(itemWhere + "：「学習内容」が多すぎます（" + item["学習内容"].length +
            "件）。100件までにしてください。");
        } else if (item["学習内容"].some(function(entry) {
          return typeof entry !== "string" || entry.trim().length > 200;
        })) {
          errors.push(itemWhere + "：「学習内容」は200文字以内の文字列を並べてください。");
        } else {
          contents = item["学習内容"].map(function(entry) { return entry.trim(); });
          while (contents.length && !contents[contents.length - 1]) contents.pop();
          if (!contents.length) contents = undefined;
        }
      }
      if (!subjectOk || !name || name.length > 100 ||
          !Number.isInteger(month) || month < 1 || month > 12) return;
      if (units.some(function(unit) { return unit.name === name && unit.month === month; })) {
        errors.push(itemWhere + "：「" + name + "」（" + month + "月）が重複しています。");
        return;
      }
      const unit = { name: name, month: month };
      if (hours !== undefined) unit.hours = hours;
      if (contents) unit.contents = contents;
      units.push(unit);
    });
  });

  const subjects = [];
  SUBJECTS.forEach(function(subject) {
    const units = bySubject.get(subject.id);
    if (!units || !units.length) return;
    subjects.push({
      subject: subject.id,
      units: units
        .map(function(unit, index) { return { unit: unit, index: index }; })
        .sort(function(a, b) { return compareAnnualUnits(a.unit, b.unit) || a.index - b.index; })
        .map(function(entry) { return entry.unit; })
    });
  });
  if (!errors.length && !subjects.length) {
    errors.push("取り込める単元がありません。「教科」と「単元」を確認してください。");
  }
  return { errors: errors, plan: { subjects: subjects } };
}

// すでに取り込まれている教科と単元数。再取り込みの確認に使う。
function existingAnnualUnitSubjects(state, plan) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  return (plan.subjects || [])
    .filter(function(entry) { return (current[entry.subject] || []).length > 0; })
    .map(function(entry) {
      return { subject: entry.subject, existing: current[entry.subject].length, incoming: entry.units.length };
    });
}

// mode: "replace" は同じ教科を置き換え、"append" は重複しない単元だけ追加する。
function applyAnnualUnits(state, plan, mode) {
  if (!state.annualUnits || typeof state.annualUnits !== "object" || Array.isArray(state.annualUnits)) {
    state.annualUnits = {};
  }
  let added = 0;
  let skipped = 0;
  (plan.subjects || []).forEach(function(entry) {
    if (mode === "append" && Array.isArray(state.annualUnits[entry.subject])) {
      const existing = state.annualUnits[entry.subject];
      entry.units.forEach(function(unit) {
        if (existing.some(function(item) { return item.name === unit.name && item.month === unit.month; })) {
          skipped += 1;
        } else {
          existing.push({ ...unit });
          added += 1;
        }
      });
    } else {
      state.annualUnits[entry.subject] = entry.units.map(function(unit) { return { ...unit }; });
      added += entry.units.length;
    }
  });
  state.annualUnits = normalizeAnnualUnits(state.annualUnits);
  return {
    subjects: (plan.subjects || []).map(function(entry) { return entry.subject; }),
    units: added,
    skipped: skipped,
    mode: mode === "append" ? "append" : "replace"
  };
}

function removeAnnualUnit(state, subject, name, month) {
  const list = state && state.annualUnits ? state.annualUnits[subject] : null;
  if (!Array.isArray(list)) return false;
  const index = list.findIndex(function(unit) {
    return unit.name === name && unit.month === Number(month);
  });
  if (index < 0) return false;
  list.splice(index, 1);
  if (!list.length) delete state.annualUnits[subject];
  if (state.unitProgress && state.unitProgress[subject] &&
      state.unitProgress[subject].unitName === name) {
    delete state.unitProgress[subject];
  }
  return true;
}

function removeAnnualUnitsSubject(state, subject) {
  if (!state || !state.annualUnits || !Array.isArray(state.annualUnits[subject])) return 0;
  const count = state.annualUnits[subject].length;
  delete state.annualUnits[subject];
  if (state.unitProgress) delete state.unitProgress[subject];
  return count;
}

// 教科ごとの年間単元まとめ。単元の時数合計と年間標準時数の突き合わせに使う。
function summarizeAnnualUnits(state) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  const targets = (state && state.settings && state.settings.annualHours) || {};
  return SUBJECTS.filter(function(subject) { return current[subject.id]; })
    .map(function(subject) {
      const units = current[subject.id];
      const withHours = units.filter(function(unit) { return unit.hours !== undefined; });
      return {
        subject: subject.id,
        units: units,
        count: units.length,
        hoursTotal: Math.round(withHours.reduce(function(sum, unit) { return sum + unit.hours; }, 0) * 10) / 10,
        hoursKnownCount: withHours.length,
        target: Object.prototype.hasOwnProperty.call(targets, subject.id) ? targets[subject.id] : null
      };
    });
}

// 表示中の週の月。週表記（○月○週）と同じく木曜日の月で数える。
function currentWeekMonth(state) {
  const monday = fromISODate(state && state.meta && isValidISODate(state.meta.weekStart)
    ? state.meta.weekStart : toISODate(getMonday()));
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  return thursday.getMonth() + 1;
}

// 目安の月と表示中の週の関係。遅れを責める言い方はしない。
function annualUnitMonthRelation(state, month) {
  const diff = schoolMonthIndex(month) - schoolMonthIndex(currentWeekMonth(state));
  if (diff === 0) return "current";
  return diff > 0 ? "future" : "past";
}

// 単元名候補の優先順位。年間単元（表示中の月→前後の月→その他の月）を
// 過去の入力より先に出す。教科が分かっている場合はその教科を優先する。
function unitSuggestionsFor(state, subjectId) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  const monthIndex = schoolMonthIndex(currentWeekMonth(state));
  const subject = SUBJECTS.some(function(item) { return item.id === subjectId; }) ? subjectId : "";
  const seen = new Set();
  const result = [];
  function push(name) {
    const text = String(name || "").trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    result.push(text);
  }
  function annualTier(onlySubject, distance) {
    SUBJECTS.forEach(function(entry) {
      if (onlySubject && entry.id !== onlySubject) return;
      (current[entry.id] || []).forEach(function(unit) {
        const diff = Math.abs(schoolMonthIndex(unit.month) - monthIndex);
        if (distance === 0 && diff !== 0) return;
        if (distance === 1 && diff !== 1) return;
        if (distance === 2 && diff <= 1) return;
        push(unit.name);
      });
    });
  }
  if (subject) {
    annualTier(subject, 0);
    annualTier(subject, 1);
    annualTier(subject, 2);
    annualTier("", 0);
    annualTier("", 1);
    annualTier("", 2);
  } else {
    annualTier("", 0);
    annualTier("", 1);
    annualTier("", 2);
  }
  const past = new Set();
  Object.keys((state && state.cells) || {}).forEach(function(dateKey) {
    const day = state.cells[dateKey] || {};
    for (let period = 1; period <= 8; period += 1) {
      const cell = day["p" + period];
      if (!cell || cell.absent || !String(cell.unit || "").trim()) continue;
      // 教科が分かっている場合は、同じ教科で使った単元名だけを後ろに足す。
      if (subject && cell.subject && cell.subject !== subject) continue;
      past.add(String(cell.unit).trim());
    }
  });
  Array.from(past).sort(function(a, b) { return a.localeCompare(b, "ja"); }).forEach(push);
  return result;
}

// 右パネルの単元・学習内容プルダウンに出す候補。
// 単元は、その教科の年間単元（目安の月・全時数・入力済み数つき）を先に、
// 過去に同じ教科で使った単元名を後ろに並べる。学習内容は、選ばれている
// 年間単元の1時間ごとのリストを何時間目か付きで出す。
function lessonDetailSelectOptions(state, cell, currentLocation) {
  const current = normalizeLessonCell(cell);
  const subject = SUBJECTS.some(function(item) { return item.id === current.subject; })
    ? current.subject : "";
  const unitName = String(current.unit || "").trim();
  const content = String(current.content || "");
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const annualUnits = subject ? (annual[subject] || []) : [];
  const summary = subject ? enteredUnitSummary(state, subject) : { counts: {} };
  const confirmed = subject ? confirmedUnitProgress(state, subject, annualUnits) : null;
  const unitOptions = [];
  const seenUnits = new Set();

  annualUnits.forEach(function(unit) {
    seenUnits.add(unit.name);
    const details = [unit.month + "月"];
    if (unit.hours !== undefined) details.push("全" + unit.hours + "時間");
    const entered = summary.counts[unit.name] || 0;
    const confirmedCount = confirmed && confirmed.unit.name === unit.name
      ? confirmed.doneCount : 0;
    if (confirmedCount && entered) details.push("確定" + confirmedCount + "・入力" + entered);
    else if (confirmedCount) details.push("進捗確定" + confirmedCount);
    else if (entered) details.push("入力済み" + entered);
    unitOptions.push({
      value: unit.name,
      label: unit.name + "（" + details.join("・") + "）",
      source: "annual",
      month: unit.month,
      hours: unit.hours === undefined ? 0 : unit.hours,
      enteredCount: entered,
      confirmedCount: confirmedCount,
      selected: unit.name === unitName
    });
  });

  if (subject) {
    const past = new Set();
    Object.keys((state && state.cells) || {}).forEach(function(dateKey) {
      const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object"
        ? state.cells[dateKey] : {};
      for (let period = 1; period <= 8; period += 1) {
        if (currentLocation && dateKey === currentLocation.dateKey &&
            "p" + period === currentLocation.rowId) continue;
        const enteredCell = normalizeLessonCell(day["p" + period]);
        const enteredUnit = String(enteredCell.unit || "").trim();
        if (!enteredUnit || enteredCell.subject !== subject || seenUnits.has(enteredUnit)) continue;
        past.add(enteredUnit);
      }
    });
    Array.from(past).sort(function(a, b) { return a.localeCompare(b, "ja"); })
      .forEach(function(name) {
        seenUnits.add(name);
        unitOptions.push({
          value: name,
          label: name + "（過去の入力）",
          source: "past",
          month: 0,
          hours: 0,
          enteredCount: summary.counts[name] || 0,
          confirmedCount: 0,
          selected: name === unitName
        });
      });
  }

  if (unitName && !seenUnits.has(unitName)) {
    unitOptions.unshift({
      value: unitName,
      label: unitName + "（入力中）",
      source: "current",
      month: 0,
      hours: 0,
      enteredCount: 0,
      confirmedCount: 0,
      selected: true
    });
  }

  const annualUnit = subject && unitName
    ? annualUnits.find(function(unit) { return unit.name === unitName; }) || null
    : null;
  const contents = annualUnit && Array.isArray(annualUnit.contents)
    ? annualUnit.contents : [];
  const hasContents = contents.some(function(entry) { return String(entry || "").trim(); });
  let selectedPeriod = 0;
  if (hasContents && content.trim()) {
    if (current.unitPeriod >= 1 &&
        String(contents[current.unitPeriod - 1] || "") === content) {
      selectedPeriod = current.unitPeriod;
    } else {
      const found = contents.findIndex(function(entry) { return String(entry || "") === content; });
      if (found >= 0) selectedPeriod = found + 1;
    }
  }
  const contentOptions = [];
  if (hasContents) {
    contents.forEach(function(entry, index) {
      const period = index + 1;
      const text = String(entry || "").trim();
      contentOptions.push({
        value: String(period),
        label: period + "時間目：" + (text || "（学習内容なし）"),
        period: period,
        content: String(entry || ""),
        disabled: !text,
        selected: period === selectedPeriod
      });
    });
    if (content.trim() && !selectedPeriod) {
      contentOptions.unshift({
        value: "__custom__",
        label: "入力中：" + content.trim(),
        period: 0,
        content: content,
        disabled: false,
        selected: true
      });
    }
  }

  return {
    subject: subject,
    unitName: unitName,
    hasAnnualUnits: annualUnits.length > 0,
    hasAnnualUnit: !!annualUnit,
    hasContents: hasContents,
    unitOptions: unitOptions,
    contentOptions: contentOptions
  };
}

function buildAnnualUnitsExample() {
  return {
    "教科": "算数",
    "単元": [
      { "単元名": "比例と反比例", "目安の月": 11, "時数": 16,
        "学習内容": ["比例の関係を調べる", "比例の式を立てる", "比例のグラフをかく"] },
      { "単元名": "拡大図と縮図", "目安の月": 12, "時数": 10 }
    ]
  };
}

function buildAnnualUnitsPrompt(state) {
  const example = JSON.stringify(buildAnnualUnitsExample(), null, 2);
  const gradeClass = state && state.meta && state.meta.gradeClass
    ? "（学級は " + state.meta.gradeClass + " です）" : "";
  return [
    "小学校の週案メーカーに読み込む「年間単元JSON」を作ってください" + gradeClass + "。",
    "",
    "私が使っている教科書の年間指導計画（教科書会社の年間指導計画のページやPDF）を添付します。その計画から、単元名・目安の月・時数と、書かれていれば1時間ごとの学習内容を抜き出してください。計画に書かれていない単元や時数、学習内容を、推測で足さないでください。",
    "",
    "形式は次のとおりです。項目名はこの日本語の名前をそのまま使ってください。",
    "- 「教科」：教科名（下の使える教科名から1つ）",
    "- 「単元」：配列。各要素は {\"単元名\": \"比例と反比例\", \"目安の月\": 11, \"時数\": 16, \"学習内容\": [\"1時間目の内容\", \"2時間目の内容\"]} の形です。",
    "- 「目安の月」：その単元を始める目安の月を、4〜3の範囲の整数で書いてください（例：11月なら 11、1月なら 1）。",
    "- 「時数」：その単元の配当時数です。計画に書かれていない場合は省略してください。",
    "- 「学習内容」：1時間ごとの学習内容を、時間目の順に並べた配列です。計画に時間ごとの内容が書かれている場合だけ入れてください。書かれていない単元では省略してください。1件は短い一文（目安は40文字以内）にしてください。",
    "- 複数教科をまとめる場合は、教科ごとのオブジェクトを [ ] の配列に入れてください。",
    "",
    "使える教科名は次のとおりです。これ以外の教科名は使わないでください。教科書の教科名が違う場合は、近いものに置き換えてください（例：「図画工作」は「図工」、「外国語活動・英語」は「外国語」、「特別の教科 道徳」は「道徳」）。",
    SUBJECTS.map(function(subject) { return subject.id; }).join("、"),
    "",
    "記入例（1教科分）：",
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
  WEEK_COPY_CATEGORIES,
  listCopyableWeeks,
  previewWeekCopy,
  copyWeek,
  previewPreviousWeekLessons,
  copyPreviousWeekLessons,
  previewTimetableApply,
  applyTimetableToWeekData,
  isDisplayedWeekEmpty,
  moveLessonToEmptySlot,
  removeCell,
  getVisibleRows,
  getSubject,
  getAnnualEntriesForDate,
  getAnnualHolidayForDate,
  getAnnualClosureForDate,
  applyLessonSubjectChoice,
  setLessonStatus,
  lessonStatusLabel,
  normalizeLessonCell,
  schoolYearOfDate,
  isCountedSubject,
  getTermConfig,
  getTermIndexForDate,
  initialHoursCutoff,
  countLessonsInRange,
  countLessonsInWeek,
  summarizeAnnualHours,
  timetableWeeklyCounts,
  remainingSchoolWeeks,
  paceForSubject,
  remainingSchoolWeekStarts,
  forecastForSubject,
  nextWeekStartOf,
  normalizeUnitProgress,
  annualUnitByName,
  annualUnitContentAt,
  unitProgressLabel,
  unitProgressMapForWeek,
  unitProgressForCell,
  applyAnnualUnitToCell,
  applyLessonUnitChoice,
  applyLessonContentChoice,
  assignAnnualUnitToCells,
  enteredUnitSummary,
  nextAnnualUnitInfo,
  collectAnnualUnitCandidatesForWeek,
  buildNextWeekPlan,
  applyNextWeekPlan,
  collectPrintWarnings,
  getDayType,
  setDayType,
  getAnnualEventTextForDate,
  getWeekNotice,
  setWeekNotice,
  createAnnualEntry,
  NATIONAL_HOLIDAYS,
  NATIONAL_HOLIDAYS_COVERAGE_END,
  nationalHolidaysForSchoolYear,
  importNationalHolidaysToState,
  parseAIInputText,
  validateAIInput,
  countAIInputOverwrites,
  buildAIInputDiff,
  applyAIInput,
  backupReminderStatus,
  buildNewSchoolYearState,
  buildAIInputExample,
  buildAIInputPrompt,
  normalizeAnnualUnits,
  schoolMonthIndex,
  parseAnnualUnitsText,
  validateAnnualUnits,
  existingAnnualUnitSubjects,
  applyAnnualUnits,
  removeAnnualUnit,
  removeAnnualUnitsSubject,
  summarizeAnnualUnits,
  currentWeekMonth,
  annualUnitMonthRelation,
  unitSuggestionsFor,
  lessonDetailSelectOptions,
  buildAnnualUnitsExample,
  buildAnnualUnitsPrompt
};
