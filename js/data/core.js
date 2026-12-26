// 週案データの土台（定数・正規化・コマ・行）。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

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

// 学年ごとの標準の教科構成（学習指導要領）。生活は1・2年、理科・社会・
// 総合は3年以上、外国語は3年以上（3・4年は外国語活動だが、既存データの
// 教科idは「外国語」のまま）、家庭は5・6年、委員会・クラブは4年以上。
// 学校ごとの事情に合わせ、設定（subjectVisibility）で先生が調整できる。
const GRADE_SUBJECT_IDS = {
  1: ["国語", "算数", "生活", "音楽", "図工", "体育", "道徳", "書写", "学活", "行事"],
  2: ["国語", "算数", "生活", "音楽", "図工", "体育", "道徳", "書写", "学活", "行事"],
  3: ["国語", "社会", "算数", "理科", "音楽", "図工", "体育", "道徳", "外国語", "総合", "書写", "学活", "行事"],
  4: ["国語", "社会", "算数", "理科", "音楽", "図工", "体育", "道徳", "外国語", "総合", "書写", "学活", "委員会", "クラブ", "行事"],
  5: ["国語", "社会", "算数", "理科", "音楽", "図工", "家庭", "体育", "道徳", "外国語", "総合", "書写", "学活", "委員会", "クラブ", "行事"],
  6: ["国語", "社会", "算数", "理科", "音楽", "図工", "家庭", "体育", "道徳", "外国語", "総合", "書写", "学活", "委員会", "クラブ", "行事"]
};

// 学級の表記（「6-1」「6年1組」など）から学年を取り出す。取れなければ0。
function parseGrade(gradeClass) {
  const match = String(gradeClass || "").match(/[1-6]/);
  return match ? Number(match[0]) : 0;
}

function normalizeSubjectVisibility(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  SUBJECTS.forEach(function(subject) {
    if (typeof source[subject.id] === "boolean") result[subject.id] = source[subject.id];
  });
  return result;
}

// 設定の上書きがあればそれを、無ければ学年の標準構成を使う。
// 学年が分からなければ全教科を表示する。
function isSubjectVisible(state, subjectId) {
  const overrides = state && state.settings ? state.settings.subjectVisibility : null;
  if (overrides && typeof overrides[subjectId] === "boolean") return overrides[subjectId];
  const grade = parseGrade(state && state.meta ? state.meta.gradeClass : "");
  if (!grade) return true;
  return GRADE_SUBJECT_IDS[grade].includes(subjectId);
}

// 既に入力されている教科（コマ・時間割・年間単元）。絞り込みで
// 入力済みの教科が見えなくなる事故を避けるため、選択肢に残す。
function enteredSubjectIds(state) {
  const found = new Set();
  if (!state) return found;
  Object.values(state.cells || {}).forEach(function(day) {
    Object.values(day || {}).forEach(function(cell) {
      if (cell && cell.subject) found.add(cell.subject);
      if (cell && cell.originalSubject) found.add(cell.originalSubject);
    });
  });
  Object.values(state.timetable || {}).forEach(function(day) {
    Object.values(day || {}).forEach(function(subject) {
      if (subject) found.add(subject);
    });
  });
  Object.keys(state.annualUnits || {}).forEach(function(subject) { found.add(subject); });
  return found;
}

// 教科ボタン・プルダウンに出す教科。絞り込み＋入力済み＋指定の教科。
function visibleSubjects(state, extraIds) {
  const keep = enteredSubjectIds(state);
  (extraIds || []).forEach(function(id) { if (id) keep.add(id); });
  return SUBJECTS.filter(function(subject) {
    return keep.has(subject.id) || isSubjectVisible(state, subject.id);
  });
}

// 印刷イラスト（月36個＋行事13個の自作SVGモチーフ）。
// 設定 printIllustration は "auto"（その月の1つ目で固定）/
// "none"（なし）/ モチーフid。
// 特定のモチーフを選んだ場合は、月が変わってもそのまま出す（自動に戻したい
// ときは「月のイラスト（自動）」を選び直す）。旧データに項目が無ければ auto。
function printMotifs() {
  const motifs = typeof SHUAN_MOTIFS !== "undefined" ? SHUAN_MOTIFS : [];
  return Array.isArray(motifs) ? motifs : [];
}

function normalizePrintIllustration(value) {
  const id = String(value || "");
  if (id === "none") return "none";
  return printMotifs().some(function(motif) { return motif.id === id; }) ? id : "auto";
}

// 表示中の週の月。週をまたぐ場合は木曜の月で判定する（既存の季節判定と同じ）。
function printIllustrationMonth(state) {
  const monday = fromISODate(state && state.meta ? state.meta.weekStart : "");
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  return thursday.getMonth() + 1;
}

function printMotifsForMonth(month) {
  return printMotifs().filter(function(motif) { return motif.group === month + "月"; });
}

function printEventMotifs() {
  return printMotifs().filter(function(motif) { return motif.group === "行事"; });
}

// 実際に印刷へ出すモチーフ。なしの場合は null。
function resolvePrintIllustration(state) {
  const choice = normalizePrintIllustration(
    state && state.settings ? state.settings.printIllustration : "auto");
  if (choice === "none") return null;
  if (choice !== "auto") {
    return printMotifs().find(function(motif) { return motif.id === choice; }) || null;
  }
  // 自動はその月の1つ目で固定する。2つ目・3つ目や行事の絵にしたいときは
  // 設定で選ぶ（選んだ絵は月が変わってもそのまま出る）。
  const monthly = printMotifsForMonth(printIllustrationMonth(state));
  return monthly.length ? monthly[0] : null;
}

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
      printIllustration: "auto",
      showTimeCount: true,
      annualHours: {},
      initialHours: {},
      initialHoursDate: "",
      termSystem: "3",
      termStarts: { term1: "", term2: "", term3: "" },
      yearEndDate: "",
      countSubjects: {},
      subjectVisibility: {},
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
      subjectVisibility: normalizeSubjectVisibility((source.settings || {}).subjectVisibility),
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
  state.settings.printIllustration = normalizePrintIllustration(state.settings.printIllustration);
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
