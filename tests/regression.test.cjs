const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");
// CSSは画面用（base/workspace）と印刷用（print）に分かれている。
// 旧styles.css相当は base+print、旧workspace.css相当は workspace+print。
const readBaseCss = () => read("css/base.css") + "\n" + read("css/print.css");
const readWorkspaceCss = () => read("css/workspace.css") + "\n" + read("css/print.css");
// JSは機能ごとに分かれている。index.htmlの読み込み順どおりに読む。
const scriptOrder = () => [...read("index.html").matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
const readScripts = (prefix) => scriptOrder().filter((src) => src.startsWith(prefix)).map(read).join("\n");
const loadScripts = (context, prefix) => {
  for (const src of scriptOrder().filter((name) => name.startsWith(prefix))) {
    vm.runInContext(read(src), context, { filename: src });
  }
};

function makeContext() {
  const values = new Map();
  const writes = [];
  const classes = new Set();
  const saveStatus = { textContent: "" };
  const document = {
    getElementById(id) {
      return id === "saveStatus" ? saveStatus : null;
    },
    body: {
      classList: {
        add(value) { classes.add(value); },
        contains(value) { return classes.has(value); }
      }
    },
    documentElement: { dataset: {} },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };
  const context = {
    console,
    URL,
    TextEncoder,
    TextDecoder,
    atob,
    btoa,
    localStorage: {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) {
        writes.push([key, String(value)]);
        values.set(key, String(value));
      },
      removeItem(key) { values.delete(key); }
    },
    document,
    navigator: {},
    CustomEvent: function CustomEvent(type) { this.type = type; },
    addEventListener(type, handler) {
      (context.__listeners[type] = context.__listeners[type] || []).push(handler);
    },
    dispatchEvent(event) { context.__dispatched.push(event.type); },
    alert() {},
    confirm() { return true; },
    setTimeout,
    clearTimeout,
    __values: values,
    __writes: writes,
    __listeners: {},
    __dispatched: [],
    __classes: classes,
    __saveStatus: saveStatus
  };
  context.window = context;
  context.location = { href: "https://example.test/", hash: "" };
  vm.createContext(context);
  loadScripts(context, "js/data/");
  return context;
}

test("normalizes invalid dates and damaged cell/calendar/timetable values", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 6,
    meta: { weekStart: "2026-99-99" },
    settings: {},
    cells: {
      "2026-10-12": {
        p1: "damaged",
        p2: { subject: "not-a-subject", unit: "x" },
        leaving: { time: "99:99" }
      }
    },
    calendar: {
      annual: [
        null,
        { startDate: "2026-99-99", endDate: "2026-99-99", name: "invalid", kind: "holiday" },
        { startDate: "2026-10-12", name: "Event A" },
        { startDate: "2026-10-13", name: "Event B" }
      ]
    },
    timetable: { 0: { 1: "not-a-subject" } }
  });

  assert.equal(plan.isValidISODate(state.meta.weekStart), true);
  assert.equal(plan.isValidISODate("2026-99-99"), false);
  assert.equal(plan.getCell(state, "2026-10-12", "p1").kind, "lesson");
  assert.equal(plan.getCell(state, "2026-10-12", "p2").subject, "");
  assert.equal(plan.getCell(state, "2026-10-12", "leaving").time, "");
  assert.equal(state.calendar.annual.length, 2);
  assert.equal(new Set(state.calendar.annual.map((entry) => entry.id)).size, 2);
  assert.equal(state.timetable[0][1], "");
});

test("validates JSON imports before allowing state replacement", () => {
  const context = makeContext();
  vm.runInContext(read("js/file.js"), context, { filename: "js/file.js" });
  const validate = vm.runInContext("validateWeeklyPlanImport", context);
  const valid = {
    version: 6,
    meta: { weekStart: "2026-10-12" },
    settings: {},
    cells: { "2026-10-12": {} },
    timetable: {},
    calendar: { annual: [] }
  };

  assert.doesNotThrow(() => validate(valid));
  assert.throws(() => validate({}), /基本情報/);
  assert.throws(() => validate({ ...valid, meta: { weekStart: "2026-99-99" } }), /開始日/);
  assert.throws(() => validate({ ...valid, version: 999 }), /新しい形式/);
});

test("shared URL opens read-only without overwriting local storage", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const local = plan.defaultState();
  const dateKey = local.meta.weekStart;
  local.cells[dateKey] = {
    p1: { kind: "lesson", subject: "算数", unit: "local unit", note: "", absent: false }
  };
  context.localStorage.setItem("tt-sensei-weekly-plan-v2", JSON.stringify(local));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/share.js"), context, { filename: "js/share.js" });

  const localStorageBefore = context.localStorage.getItem("tt-sensei-weekly-plan-v2");
  const current = context.WEEKLY_STATE.state;
  const originalGrade = current.meta.gradeClass;
  const originalUnit = plan.getCell(current, dateKey, "p1").unit;

  current.meta.gradeClass = "shared grade";
  plan.getCell(current, dateKey, "p1").unit = "shared unit";
  plan.setWeekNotice(current, "shared notice", dateKey);
  const shareURL = context.WEEKLY_SHARE.createShareURL();
  current.meta.gradeClass = originalGrade;
  plan.getCell(current, dateKey, "p1").unit = originalUnit;
  context.location.hash = new URL(shareURL).hash;

  assert.equal(context.WEEKLY_SHARE.loadShareStateFromURL(), "view");
  assert.equal(context.__classes.has("share-view"), true);
  assert.equal(context.WEEKLY_STATE.state.meta.gradeClass, "shared grade");
  assert.equal(
    plan.getCell(context.WEEKLY_STATE.state, dateKey, "p1").unit,
    "shared unit"
  );
  assert.equal(plan.getWeekNotice(context.WEEKLY_STATE.state, dateKey), "shared notice");
  assert.equal(context.localStorage.getItem("tt-sensei-weekly-plan-v2"), localStorageBefore);

  context.WEEKLY_STATE.queueSave();
  assert.equal(context.localStorage.getItem("tt-sensei-weekly-plan-v2"), localStorageBefore);
});


test("print CSS allows page flow, repeats table headings, and avoids clipping the sheet", () => {
  const css = readBaseCss();
  assert.match(css, /\.print-sheet\s*\{[^}]*max-height:\s*none\s*!important/s);
  assert.match(css, /\.print-sheet\s*\{[^}]*break-inside:\s*auto\s*!important/s);
  assert.match(css, /\.weekly-table thead\s*\{\s*display:\s*table-header-group/s);
  assert.match(css, /\.weekly-table tr\s*\{\s*break-inside:\s*avoid/s);
  assert.doesNotMatch(css, /--holiday-band-height:\s*(?:170|175)mm\s*!important/);
  const render = read("js/render.js");
  // 休業日はJSで高さを測る帯ではなく、rowspan結合セルで表示する
  assert.match(render, /holiday-merged-cell/);
  assert.match(render, /rowspan="/);
});


test("custom schedule rows can be added, ordered, renamed, and stay outside lesson-hour counts", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: {
      weekdays: [1],
      periodCount: 2,
      visible: { p1: true, p2: true, "custom-cleaning": true },
      labels: { "custom-cleaning": "そうじ" },
      customRows: [{ id: "custom-cleaning", type: "text", defaultLabel: "新しい行" }],
      rowOrder: ["event", "morning", "p2", "custom-cleaning", "p1"]
    },
    cells: {
      "2026-10-12": {
        p1: { subject: "国語", unit: "物語文" },
        p2: { subject: "算数", unit: "分数" },
        "custom-cleaning": { text: "清掃" }
      }
    }
  });

  const rows = Array.from(plan.getVisibleRows(state), row => row.id);
  assert.ok(rows.indexOf("p2") < rows.indexOf("custom-cleaning"));
  assert.ok(rows.indexOf("custom-cleaning") < rows.indexOf("p1"));
  assert.equal(plan.getRowDef("custom-cleaning", state).type, "text");
  assert.equal(state.settings.labels["custom-cleaning"], "そうじ");

  const counts = context.WEEKLY_RENDER.calculateSubjectCounts(state);
  assert.equal(counts["国語"], 1);
  assert.equal(counts["算数"], 1);
  assert.equal(Object.values(counts).reduce((sum, n) => sum + n, 0), 2);
});

test("unit-name suggestions include earlier weeks and ignore blank entries", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const state = context.WEEKLY_PLAN.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: {},
    cells: {
      "2026-10-05": { p1: { subject: "国語", unit: "物語文を読む" } },
      "2026-10-12": { p2: { subject: "算数", unit: "分数の計算" }, p3: { subject: "理科", unit: "" } }
    }
  });
  const suggestions = Array.from(context.WEEKLY_RENDER.collectUnitSuggestions(state));
  assert.ok(suggestions.includes("物語文を読む"));
  assert.ok(suggestions.includes("分数の計算"));
  assert.equal(suggestions.includes(""), false);
});


test("bulk unit placement fills only truly empty visible lesson slots and skips holidays", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: {
      weekdays: [1, 2, 3],
      periodCount: 2,
      visible: { p1: true, p2: true },
      customRows: [],
      rowOrder: plan.ROW_DEFS.map(row => row.id)
    },
    cells: {
      "2026-10-12": {
        p1: { subject: "算数", unit: "既存の単元", note: "", absent: false },
        p2: { subject: "", unit: "", note: "メモだけ", absent: false }
      },
      "2026-10-13": {
        p1: { subject: "", unit: "", note: "", absent: false }
      },
      "2026-10-14": {
        p2: { subject: "国語", unit: "物語", note: "", absent: false }
      }
    },
    calendar: { annual: [{ id: "holiday-test", startDate: "2026-10-13", endDate: "2026-10-13", kind: "holiday", name: "祝日" }] }
  });

  const placed = plan.fillEmptyLessonSlots(state, "理科", "水のすがた", 3);
  assert.deepEqual(Array.from(placed, item => [item.dateKey, item.rowId]), [["2026-10-14", "p1"]]);
  assert.equal(plan.getCell(state, "2026-10-12", "p1").unit, "既存の単元");
  assert.equal(plan.getCell(state, "2026-10-12", "p2").note, "メモだけ");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").subject, "");
  assert.equal(plan.getCell(state, "2026-10-14", "p1").subject, "理科");
  assert.equal(plan.getCell(state, "2026-10-14", "p1").unit, "水のすがた");
  assert.deepEqual(Array.from(plan.fillEmptyLessonSlots(state, "無効な教科", "単元", 2)), []);
});


test("previous-week lesson copy fills empty cells only and skips absences and holidays", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: { weekdays: [1, 2], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      "2026-10-05": {
        p1: { subject: "国語", unit: "物語", note: "前週メモ", absent: false },
        p2: { subject: "算数", unit: "分数", note: "", absent: false }
      },
      "2026-10-06": {
        p1: { subject: "理科", unit: "水のすがた", note: "", absent: false },
        p2: { subject: "体育", unit: "走り幅跳び", note: "", absent: true }
      },
      "2026-10-12": {
        p1: { subject: "社会", unit: "歴史", note: "", absent: false }
      }
    },
    calendar: { annual: [{ id: "holiday-copy", startDate: "2026-10-13", endDate: "2026-10-13", kind: "holiday", name: "祝日" }] }
  });
  const copied = plan.copyPreviousWeekLessons(state);
  assert.deepEqual(Array.from(copied, item => [item.dateKey, item.rowId]), [
    ["2026-10-12", "p2"]
  ]);
  assert.equal(plan.getCell(state, "2026-10-12", "p1").subject, "社会");
  assert.equal(plan.getCell(state, "2026-10-12", "p2").subject, "算数");
  assert.equal(plan.getCell(state, "2026-10-12", "p2").unit, "分数");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").subject, "");
});


test("monthly and school-year counts include saved weeks and exclude absences and holidays", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      "2026-04-06": { p1: { subject: "国語", unit: "春", absent: false } },
      "2026-10-05": { p1: { subject: "算数", unit: "分数", absent: false }, p2: { subject: "国語", unit: "物語", absent: true } },
      "2026-10-12": { p1: { subject: "理科", unit: "水", absent: false }, p2: { subject: "算数", unit: "計算", absent: false } },
      "2026-10-13": { p1: { subject: "国語", unit: "物語", absent: false } },
      "2026-11-02": { p1: { subject: "社会", unit: "歴史", absent: false } }
    },
    calendar: { annual: [{ id: "hour-count-holiday", startDate: "2026-10-13", endDate: "2026-10-13", kind: "holiday", name: "祝日" }] }
  });
  const month = context.WEEKLY_RENDER.calculateSubjectCountsForRange(state, "2026-10-01", "2026-10-31");
  assert.equal(month["算数"], 2);
  assert.equal(month["理科"], 1);
  assert.equal(month["国語"], undefined);
  assert.equal(month["社会"], undefined);
  const yearToDate = context.WEEKLY_RENDER.calculateSubjectCountsForRange(state, "2026-04-01", "2026-10-18");
  assert.equal(yearToDate["国語"], 1);
  assert.equal(yearToDate["算数"], 2);
  assert.equal(yearToDate["理科"], 1);
  assert.equal(yearToDate["社会"], undefined);
});


test("moving a lesson transfers its contents only to an empty visible slot", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: { weekdays: [1, 2, 3], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      "2026-10-12": { p1: { subject: "算数", unit: "分数", note: "復習する", absent: false } },
      "2026-10-13": { p2: { subject: "国語", unit: "物語", note: "", absent: false } }
    },
    calendar: { annual: [{ id: "move-holiday", startDate: "2026-10-14", endDate: "2026-10-14", kind: "holiday", name: "祝日" }] }
  });
  const moved = plan.moveLessonToEmptySlot(state, "2026-10-12", "p1", "2026-10-13", "p1");
  assert.equal(moved.ok, true);
  assert.equal(plan.getCell(state, "2026-10-12", "p1").subject, "");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").subject, "算数");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").unit, "分数");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").note, "復習する");

  const occupied = plan.moveLessonToEmptySlot(state, "2026-10-13", "p1", "2026-10-13", "p2");
  assert.equal(occupied.ok, false);
  assert.equal(plan.getCell(state, "2026-10-13", "p2").subject, "国語");
  const holiday = plan.moveLessonToEmptySlot(state, "2026-10-13", "p1", "2026-10-14", "p1");
  assert.equal(holiday.ok, false);
  assert.equal(plan.getCell(state, "2026-10-13", "p1").subject, "算数");
});


test("annual standard hours normalize safely and compare with saved year-to-date lesson counts", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: {
      weekdays: [1, 2, 3, 4, 5],
      periodCount: 2,
      visible: { p1: true, p2: true },
      annualHours: { "国語": "175", "算数": 175.4, "理科": -2, "社会": 5000, "音楽": "bad" }
    },
    cells: {
      "2026-10-12": { p1: { subject: "国語", unit: "物語", absent: false }, p2: { subject: "算数", unit: "分数", absent: false } },
      "2026-10-13": { p1: { subject: "国語", unit: "物語", absent: false } }
    }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(state.settings.annualHours)), { "国語": 175, "算数": 175 });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const counts = context.WEEKLY_RENDER.calculateSubjectCountsForRange(state, "2026-04-01", "2026-10-18");
  assert.equal(counts["国語"], 2);
  assert.equal(counts["算数"], 1);
  assert.match(context.WEEKLY_RENDER.renderAnnualTargetSummary(state, counts), /あと 173時間/);
  assert.match(context.WEEKLY_RENDER.renderAnnualTargetSummary(state, counts), /あと 174時間/);
  assert.doesNotMatch(context.WEEKLY_RENDER.renderAnnualTargetSummary(state, counts), /社会/);
});


test("annual holiday importer is available and keeps manual annual planning support", () => {
  const render = read("js/render.js");
  const editor = readScripts("js/editor/");
  assert.ok(render.includes("annualImportHolidays"));
  assert.ok(render.includes("祝日を自動登録"));
  assert.ok(editor.includes("importNationalHolidaysToState"));
  assert.ok(editor.includes("手動での祝日登録"));
  assert.equal(editor.includes("mati0516"), false, "外部の祝日データ取得はしない");
});


test("annual CSV import validates all rows and skips exact duplicates without overwriting existing entries", () => {
  const context = makeContext();
  const alerts = [];
  context.alert = (message) => alerts.push(String(message));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  loadScripts(context, "js/editor/");
  const state = context.WEEKLY_STATE.state;
  state.calendar.annual.push(context.WEEKLY_PLAN.createAnnualEntry({
    startDate: "2026-04-06", endDate: "2026-04-06", kind: "event", name: "始業式"
  }));

  const result = context.WEEKLY_EDITOR.importAnnualCSVText(
    "startDate,endDate,kind,name\r\n2026-04-06,,event,始業式\r\n2026-04-07,,event,入学式\r\n"
  );
  assert.equal(result.ok, true);
  assert.equal(result.imported, 1);
  assert.equal(result.skipped, 1);
  assert.equal(state.calendar.annual.length, 2);
  assert.equal(state.calendar.annual[1].name, "入学式");

  const before = state.calendar.annual.length;
  const invalid = context.WEEKLY_EDITOR.importAnnualCSVText(
    "startDate,endDate,kind,name\r\n2026-04-08,,event,遠足\r\n2026-99-99,,event,壊れた日付\r\n"
  );
  assert.equal(invalid.ok, false);
  assert.equal(state.calendar.annual.length, before, "invalid CSV must not partially import rows");
  assert.match(alerts.at(-1), /行目/);
});

test("annual CSV parser supports Japanese headers and quoted commas", () => {
  const context = makeContext();
  loadScripts(context, "js/editor/");
  const parsed = context.WEEKLY_EDITOR.parseAnnualCSV(
    "開始日,終了日,種類,名称\n2026-05-01,,行事,\"遠足, 校外学習\"\n"
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, "遠足, 校外学習");
  assert.equal(parsed[0].kind, "event");
});


test("annual CSV export round-trips Japanese names, commas, and quotes", () => {
  const context = makeContext();
  loadScripts(context, "js/editor/");
  const entries = [
    { startDate: "2026-04-07", endDate: "2026-04-07", kind: "event", name: '入学式, "歓迎"' },
    { startDate: "2026-04-29", endDate: "2026-04-29", kind: "holiday", name: "昭和の日" }
  ];
  const csv = context.WEEKLY_EDITOR.serializeAnnualCSV(entries);
  assert.match(csv, /開始日,終了日,種類,名称/);
  assert.match(csv, /"入学式, ""歓迎"""/);
  const parsed = context.WEEKLY_EDITOR.parseAnnualCSV(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, '入学式, "歓迎"');
  assert.equal(parsed[0].endDate, "2026-04-07");
  assert.equal(parsed[1].kind, "holiday");
});


test("desktop/tablet workbench renders focused panels and preserves selected tab", () => {
  const context = makeContext();
  const panel = {
    dataset: { activePane: "hours" },
    innerHTML: "",
    querySelectorAll() { return []; }
  };
  const getElementById = context.document.getElementById.bind(context.document);
  context.document.getElementById = (id) => id === "editorPanel" ? panel : getElementById(id);

  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/drive.js"), context, { filename: "js/drive.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });

  context.WEEKLY_RENDER.renderSidebar(context.WEEKLY_STATE.state, null);

  assert.equal(panel.dataset.activePane, "hours");
  assert.ok(panel.innerHTML.indexOf("dashboard-detail") < panel.innerHTML.indexOf("bulk-unit-card"),
    "selected-cell editing should appear before bulk tools in the Input view");
  for (const tab of ["input", "bulk", "hours", "schedule", "settings"]) {
    assert.match(panel.innerHTML, new RegExp('data-dashboard-tab="' + tab + '"'));
    assert.match(panel.innerHTML, new RegExp('data-dashboard-group="' + tab + '"'));
  }
});

test("desktop-first workspace keeps core control IDs and loads its layout layer last", () => {
  const html = read("index.html");
  const styles = readWorkspaceCss();
  const editor = readScripts("js/editor/");
  const app = read("js/app.js");

  assert.ok(html.indexOf('href="css/base.css"') < html.indexOf('href="css/workspace.css"'));
  assert.ok(html.indexOf('href="css/workspace.css"') < html.indexOf('href="css/print.css"'));
  for (const id of ["prevWeek", "nextWeek", "todayButton", "annualButton", "timetableButton",
    "openSettingsHeader", "newWeekButton", "shareButton", "printButton", "shareInfo", "aiDiffModal"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing existing control " + id);
  }
  assert.match(styles, /grid-template-columns: minmax\(0, 2\.05fr\) minmax\(370px, \.95fr\)/);
  assert.match(styles, /max-width: 1250px/);
  assert.match(editor, /data-dashboard-tab/);
  // JSON保存・読み込みは保存・設定タブへ一本化し、ヘッダーには置かない
  assert.doesNotMatch(html, /id="importButton"|id="exportButton"/);
  assert.match(app, /shareGroup\.insertBefore\(button, shareButton\)/);
});


test("Enter navigation advances cells while preserving IME conversion behavior", () => {
  const context = makeContext();
  const listeners = {};
  const editorPanel = { dataset: {}, querySelectorAll() { return []; } };
  const settingsPanel = { scrollTop: 450 };
  const cells = [];
  const makeCell = (date, rowId) => {
    const cell = {
      dataset: { date, rowId },
      classList: { remove() {}, add() {} },
      querySelector(selector) {
        if (selector === ".inline-subject, .inline-text, .inline-unit, .inline-time") return this.field;
        if (selector === ".inline-subject") return this.subjectField;
        if (selector === ".inline-unit") return this.field;
        if (selector === ".inline-text, .inline-time") return this.field;
        return null;
      }
    };
    const field = {
      focused: false,
      selected: false,
      dataset: {},
      matches(selector) { return selector.includes(".inline-unit") || selector.includes(".inline-text"); },
      focus() { this.focused = true; },
      select() { this.selected = true; },
      closest(selector) { return selector === ".plan-cell" ? cell : null; }
    };
    const subjectField = {
      focused: false,
      focus() { this.focused = true; },
      matches() { return false; },
      closest(selector) { return selector === ".plan-cell" ? cell : null; }
    };
    cell.field = field;
    cell.subjectField = subjectField;
    cells.push(cell);
    return cell;
  };
  const firstCell = makeCell("2026-10-12", "p1");
  const secondCell = makeCell("2026-10-13", "p1");
  const thirdCell = makeCell("2026-10-14", "p1");

  context.document.getElementById = (id) => id === "editorPanel" ? editorPanel : null;
  context.document.querySelectorAll = () => cells;
  context.document.querySelector = (selector) => selector === ".settings-panel" ? settingsPanel : null;
  context.document.addEventListener = (type, handler) => { listeners[type] = handler; };
  context.CSS = { escape: (value) => value };
  const planState = context.WEEKLY_PLAN.defaultState();
  planState.meta.weekStart = "2026-10-12";
  context.WEEKLY_STATE = { state: planState, queueSave() {} };
  context.WEEKLY_RENDER = { renderSidebar() {}, renderPreview() {}, renderSummary() {}, updatePrintLessonView() {} };
  loadScripts(context, "js/editor/");
  context.WEEKLY_EDITOR.bindEditorEvents();

  let prevented = false;
  listeners.keydown({
    key: "Enter", isComposing: true, keyCode: 229, shiftKey: false,
    target: firstCell.field, preventDefault() { prevented = true; }
  });
  assert.equal(prevented, false, "IME conversion Enter must not be intercepted");
  assert.equal(secondCell.field.focused, false);

  listeners.keydown({
    key: "Enter", isComposing: false, keyCode: 13, shiftKey: false,
    target: firstCell.field, preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(secondCell.subjectField.focused, true, "a blank lesson should request its subject first");
  assert.equal(secondCell.field.focused, false);
  assert.equal(settingsPanel.scrollTop, 0, "selecting a cell should return the workbench to the editor at the top");
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().dateKey, "2026-10-13");
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().rowId, "p1");

  secondCell.subjectField.focused = false;
  secondCell.field.focused = false;
  secondCell.field.selected = false;
  context.WEEKLY_PLAN.getCell(planState, "2026-10-13", "p1").subject = "算数";
  prevented = false;
  listeners.keydown({
    key: "Enter", isComposing: false, keyCode: 13, shiftKey: false,
    target: firstCell.field, preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(secondCell.field.focused, true, "a prefilled lesson should go straight to its unit input");
  assert.equal(secondCell.subjectField.focused, false);
  assert.equal(secondCell.field.selected, true);

  prevented = false;
  listeners.keydown({
    key: "Enter", isComposing: false, keyCode: 13, shiftKey: true,
    target: thirdCell.field, preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(secondCell.field.focused, true);
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().dateKey, "2026-10-13");
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().rowId, "p1");
});


test("choosing a subject preserves the grid DOM while absence still rerenders the cell", () => {
  const context = makeContext();
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  loadScripts(context, "js/editor/");
  context.CSS = { escape: (value) => value };

  let previewRenders = 0;
  let printUpdates = 0;
  context.WEEKLY_RENDER.renderPreview = () => { previewRenders += 1; };
  context.WEEKLY_RENDER.renderSidebar = () => {};
  context.WEEKLY_RENDER.renderSummary = () => {};
  context.WEEKLY_RENDER.updatePrintLessonView = () => { printUpdates += 1; };

  const dateKey = context.WEEKLY_STATE.state.meta.weekStart;
  const unitInput = {
    focused: false,
    selected: false,
    focus() { this.focused = true; },
    select() { this.selected = true; }
  };
  const cellEl = {
    dataset: { date: dateKey, rowId: "p1" },
    classList: { toggle() {} },
    style: { setProperty() {} },
    querySelector(selector) { return selector === ".inline-unit" ? unitInput : null; },
    closest(selector) { return selector === ".plan-cell" ? this : null; }
  };
  const select = { value: "国語", closest() { return cellEl; } };

  context.updateInlineSubject(select);

  const savedCell = context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p1");
  assert.equal(savedCell.subject, "国語");
  assert.equal(savedCell.absent, false);
  assert.equal(previewRenders, 0, "a normal subject choice must not rebuild the weekly grid");
  assert.equal(printUpdates, 1, "the print-only cell content should be updated in place");
  assert.equal(unitInput.focused, true, "choosing a subject should continue directly into unit entry");
  assert.equal(unitInput.selected, true);
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().dateKey, dateKey);
  assert.equal(context.WEEKLY_EDITOR.getSelectedCell().rowId, "p1");

  const absent = { value: "__absent__", closest() { return cellEl; } };
  context.updateInlineSubject(absent);
  assert.equal(context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p1").absent, true);
  assert.equal(previewRenders, 1, "absence changes the cell structure and must rebuild the grid");
});


test("save status distinguishes failures, read-only sharing, working, and success", () => {
  const context = makeContext();
  const classes = new Set();
  const indicator = {
    dataset: {},
    classList: {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      }
    }
  };
  const status = {
    textContent: "",
    closest(selector) { return selector === ".status-dot" ? indicator : null; }
  };
  context.document.getElementById = (id) => id === "saveStatus" ? status : null;
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });

  context.setSaveStatus("保存できませんでした");
  assert.equal(indicator.dataset.state, "error");
  assert.ok(classes.has("is-error"));
  assert.ok(!classes.has("is-success"));

  context.setSaveStatus("共有データを表示中（端末には保存されません）");
  assert.equal(indicator.dataset.state, "neutral");
  assert.ok(classes.has("is-neutral"));
  assert.ok(!classes.has("is-error"));

  context.setSaveStatus("変更中…");
  assert.equal(indicator.dataset.state, "working");
  assert.ok(classes.has("is-working"));

  context.setSaveStatus("保存済み");
  assert.equal(indicator.dataset.state, "success");
  assert.equal(status.textContent, "保存済み");
  assert.ok(classes.has("is-success"));
});


test("side-panel subject choice preserves the grid and focuses the unit editor", () => {
  const context = makeContext();
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  loadScripts(context, "js/editor/");
  context.CSS = { escape: (value) => value };

  let previewRenders = 0;
  let sidebarRenders = 0;
  let summaryRenders = 0;
  const panel = { dataset: {}, scrollTop: 400 };
  const sideUnit = {
    focused: false, selected: false, disabled: false,
    focus() { this.focused = true; },
    select() { this.selected = true; }
  };
  const subjectControl = { value: "" };
  const cellEl = {
    dataset: { date: context.WEEKLY_STATE.state.meta.weekStart, rowId: "p1" },
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    querySelector(selector) {
      return selector === '[data-cell-field="subject"]' ? subjectControl : null;
    }
  };
  context.document.getElementById = (id) => {
    if (id === "editorPanel") return panel;
    if (id === "sideUnit") return sideUnit;
    return null;
  };
  context.document.querySelector = (selector) => {
    if (selector === ".settings-panel") return panel;
    if (selector.startsWith(".plan-cell[data-date=")) return cellEl;
    return null;
  };
  context.document.querySelectorAll = () => [];
  context.WEEKLY_STATE.queueSave = () => {};
  context.WEEKLY_RENDER.renderPreview = () => { previewRenders += 1; };
  context.WEEKLY_RENDER.renderSidebar = () => { sidebarRenders += 1; };
  context.WEEKLY_RENDER.renderSummary = () => { summaryRenders += 1; };
  context.WEEKLY_RENDER.updatePrintLessonView = () => {};

  const dateKey = context.WEEKLY_STATE.state.meta.weekStart;
  context.selectCell(dateKey, "p1");
  previewRenders = 0;
  sidebarRenders = 0;
  summaryRenders = 0;

  context.updateSelectedLessonField("subject", "算数");
  assert.equal(context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p1").subject, "算数");
  assert.equal(previewRenders, 0, "normal subject changes should not rebuild the weekly grid");
  assert.equal(sidebarRenders, 1);
  assert.equal(summaryRenders, 1);
  assert.equal(sideUnit.focused, true);
  assert.equal(sideUnit.selected, true, "existing unit text should be ready for replacement");

  sideUnit.focused = false;
  sideUnit.selected = false;
  context.updateSelectedLessonField("subject", "__absent__");
  assert.equal(context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p1").absent, true);
  assert.equal(previewRenders, 1, "absence should re-render because the cell layout changes");
  assert.equal(sideUnit.focused, false);
});


test("bulk unit update replaces every matching subject in the current week only", () => {
  const context = makeContext();
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  loadScripts(context, "js/editor/");
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-10-12" },
    settings: {
      weekdays: [1, 2, 3],
      periodCount: 2,
      visible: { p1: true, p2: true },
      customRows: [],
      rowOrder: plan.ROW_DEFS.map(row => row.id)
    },
    cells: {
      "2026-10-12": {
        p1: { subject: "算数", unit: "分数", note: "残すメモ", absent: false },
        p2: { subject: "国語", unit: "物語", note: "", absent: false }
      },
      "2026-10-13": {
        p1: { subject: "算数", unit: "割合", note: "", absent: false },
        p2: { subject: "", unit: "", note: "", absent: true }
      },
      "2026-10-14": {
        p1: { subject: "理科", unit: "水のすがた", note: "", absent: false },
        p2: { subject: "算数", unit: "小数", note: "", absent: false }
      }
    },
    calendar: { annual: [{ id: "holiday-test", startDate: "2026-10-14", endDate: "2026-10-14", kind: "holiday", name: "祝日" }] }
  });

  let queued = 0;
  let rerenders = 0;
  let confirmation = "";
  const controls = {
    bulkUnitSubject: { value: "算数" },
    bulkUnitName: { value: "分数のわり算" }
  };
  context.document.getElementById = (id) => controls[id] || null;
  context.WEEKLY_STATE = { state, queueSave() { queued += 1; } };
  context.WEEKLY_RENDER = {
    renderSummary() {},
    renderSidebar() {},
    updatePrintLessonView() {}
  };
  context.confirm = (message) => { confirmation = message; return true; };
  context.window.confirm = context.confirm;
  context.renderAllWithSelection = () => { rerenders += 1; };
  context.setSaveStatus = () => {};

  context.placeBulkUnit();

  assert.match(confirmation, /算数 2コマ/);
  assert.match(confirmation, /上書き/);
  assert.equal(plan.getCell(state, "2026-10-12", "p1").unit, "分数のわり算");
  assert.equal(plan.getCell(state, "2026-10-13", "p1").unit, "分数のわり算");
  assert.equal(plan.getCell(state, "2026-10-12", "p1").note, "残すメモ");
  assert.equal(plan.getCell(state, "2026-10-12", "p2").unit, "物語", "other subjects must not change");
  assert.equal(plan.getCell(state, "2026-10-14", "p2").unit, "小数", "holiday lessons must not change");
  assert.equal(plan.getCell(state, "2026-10-13", "p2").absent, true, "absence cells must not change");
  assert.equal(queued, 1);
  assert.equal(rerenders, 1);
});


test("print settings default safely for old data and reject invalid values", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const old = plan.normalizeState({ version: 7, meta: { weekStart: "2026-12-21" }, settings: {}, cells: {} });
  assert.equal(old.settings.printFontSize, "normal");
  assert.equal(old.settings.printMargin, "normal");
  assert.equal(old.settings.holidayDisplay, "band");
  assert.equal(old.settings.printTheme, "pink");
  assert.equal(Object.hasOwn(old.settings, "lessonCellStyle"), false);

  const invalid = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-12-21" },
    settings: { printFontSize: "huge", printMargin: "wide", holidayDisplay: "dots", printTheme: "rainbow", lessonCellStyle: "full", showShareQR: true },
    cells: {}
  });
  assert.equal(invalid.settings.printFontSize, "normal");
  assert.equal(invalid.settings.printMargin, "normal");
  assert.equal(invalid.settings.holidayDisplay, "band");
  assert.equal(invalid.settings.printTheme, "pink");
  assert.equal(Object.hasOwn(invalid.settings, "lessonCellStyle"), false);
  assert.equal(Object.hasOwn(invalid.settings, "showShareQR"), false);

  const chosen = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-12-21" },
    settings: { printFontSize: "large", printMargin: "narrow", holidayDisplay: "stripe", printTheme: "blue" },
    cells: {}
  });
  assert.equal(chosen.settings.printFontSize, "large");
  assert.equal(chosen.settings.printMargin, "narrow");
  assert.equal(chosen.settings.holidayDisplay, "stripe");
  assert.equal(chosen.settings.printTheme, "blue");
});

test("print illustration defaults to auto, resolves monthly/event/none, and survives share payloads", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;

  assert.equal(plan.printMotifs().length, 49);
  assert.equal(plan.printMotifsForMonth(12).length, 3);
  assert.equal(plan.printEventMotifs().length, 13);
  assert.equal(new Set(plan.printMotifs().map((motif) => motif.id)).size, 49);

  // 旧データ（項目なし）と不正値は自動になる
  const old = plan.normalizeState({ version: 7, meta: { weekStart: "2026-12-21" }, settings: {}, cells: {} });
  assert.equal(old.settings.printIllustration, "auto");
  // 12月は自動で12月の1つ目（クリスマスツリー）で固定
  assert.equal(plan.resolvePrintIllustration(old).id, "tree");

  // 自動はその月の1つ目で固定する（1月はどの週も門松）。
  // 2つ目・3つ目は設定で選べる（下の特定モチーフの確認と同じ仕組み）。
  const january = ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"].map((weekStart) =>
    plan.resolvePrintIllustration(
      plan.normalizeState({ version: 7, meta: { weekStart }, settings: {}, cells: {} })).id);
  assert.deepEqual(january, ["kadomatsu", "kadomatsu", "kadomatsu", "kadomatsu"]);
  const daruma = plan.normalizeState({
    version: 7, meta: { weekStart: "2027-01-04" },
    settings: { printIllustration: "daruma" }, cells: {}
  });
  assert.equal(plan.resolvePrintIllustration(daruma).id, "daruma");

  const invalid = plan.normalizeState({
    version: 7, meta: { weekStart: "2026-12-21" },
    settings: { printIllustration: "not-a-motif" }, cells: {}
  });
  assert.equal(invalid.settings.printIllustration, "auto");

  // 特定モチーフは月が変わってもそのまま出る
  const bus = plan.normalizeState({
    version: 7, meta: { weekStart: "2027-01-04" },
    settings: { printIllustration: "bus" }, cells: {}
  });
  assert.equal(bus.settings.printIllustration, "bus");
  assert.equal(plan.resolvePrintIllustration(bus).id, "bus");

  const none = plan.normalizeState({
    version: 7, meta: { weekStart: "2026-12-21" },
    settings: { printIllustration: "none" }, cells: {}
  });
  assert.equal(plan.resolvePrintIllustration(none), null);

  // 週をまたぐ場合は木曜の月で判定する（2026-11-30の週は12月）
  const spanning = plan.normalizeState({ version: 7, meta: { weekStart: "2026-11-30" }, settings: {}, cells: {} });
  assert.equal(plan.printIllustrationMonth(spanning), 12);
  assert.equal(plan.resolvePrintIllustration(spanning).group, "12月");

  // 共有ペイロードに設定が乗り、授業メモは入らない
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/share.js"), context, { filename: "js/share.js" });
  const shared = plan.normalizeState({
    version: 7, meta: { weekStart: "2026-12-21" },
    settings: { printIllustration: "bus" },
    cells: { "2026-12-21": { p1: { kind: "lesson", subject: "算数", unit: "比例", note: "秘密のメモ" } } }
  });
  context.WEEKLY_STATE.replaceState(shared, true, false);
  const payload = vm.runInContext("buildSharePayload()", context);
  assert.equal(payload.settings.printIllustration, "bus");
  assert.equal(JSON.stringify(payload).includes("秘密のメモ"), false);
});

test("week label counts the week containing the 1st as week 1", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const formatWeekLabel = context.WEEKLY_RENDER.formatWeekLabel;
  assert.equal(formatWeekLabel("2026-12-21"), "12月4週");
  assert.equal(formatWeekLabel("2026-11-30"), "12月1週");
  assert.equal(formatWeekLabel("2026-12-28"), "12月5週");
  assert.equal(formatWeekLabel("2027-01-04"), "1月1週");
  assert.equal(formatWeekLabel("2026-09-28"), "10月1週");
});

test("print fit estimate keeps a full week on one A4 page", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const render = context.WEEKLY_RENDER;

  for (const orientation of ["portrait", "landscape"]) {
    const state = plan.normalizeState({
      version: 7,
      meta: { weekStart: "2026-12-21" },
      settings: { printOrientation: orientation, periodCount: 7 },
      cells: {}
    });
    state.settings.visible.p7 = true;
    const printable = (orientation === "portrait" ? 297 : 210) - 14;
    const scale = render.printScaleForState(state);
    assert.ok(scale <= 1, orientation + " scale should not exceed normal");
    assert.ok(render.estimatePrintHeightMm(state) * scale <= printable + 0.001,
      orientation + " estimated height should fit one page");
  }

  const large = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-12-21" },
    settings: { printFontSize: "large", periodCount: 6 },
    cells: {}
  });
  assert.ok(render.printScaleForState(large) > 1, "large font should scale up when it fits");
});

test("AI input parses fenced JSON and applies lessons, text rows, and notice", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2027-01-11" },
    settings: {},
    cells: {}
  });
  const text = [
    "週案を作りました。",
    "```json",
    JSON.stringify({
      "週の開始日": "2027-01-11",
      "授業": [
        { "日付": "2027-01-11", "時間目": 1, "教科": "算数", "単元": "比例と反比例" },
        { "日付": "2027-01-12", "時間目": 3, "教科": "体育", "単元": "跳び箱運動", "欠課": true }
      ],
      "朝": { "2027-01-11": "読書" },
      "持ち物": { "2027-01-12": "体操着" },
      "下校": { "2027-01-11": "15:30" },
      "お知らせ": "来週の持ち物を確認してください。"
    }),
    "```"
  ].join("\n");

  const data = plan.parseAIInputText(text);
  const result = plan.validateAIInput(data, state);
  assert.equal(result.errors.length, 0);
  assert.equal(plan.countAIInputOverwrites(state, result.plan), 0);
  const applied = plan.applyAIInput(state, result.plan);
  assert.equal(applied.lessons, 2);
  assert.equal(applied.texts, 3);
  assert.equal(applied.notice, true);
  assert.equal(plan.getCell(state, "2027-01-11", "p1").subject, "算数");
  assert.equal(plan.getCell(state, "2027-01-11", "p1").unit, "比例と反比例");
  assert.equal(plan.getCell(state, "2027-01-12", "p3").absent, true);
  assert.equal(plan.getCell(state, "2027-01-11", "morning").text, "読書");
  assert.equal(plan.getCell(state, "2027-01-12", "items").text, "体操着");
  assert.equal(plan.getCell(state, "2027-01-11", "leaving").time, "15:30");
  assert.equal(plan.getWeekNotice(state), "来週の持ち物を確認してください。");
});

test("AI input validation lists unknown subjects, out-of-range dates, and bad periods", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2027-01-11" },
    settings: {},
    cells: {}
  });
  const result = plan.validateAIInput({
    "週の開始日": "2027-01-11",
    "授業": [
      { "日付": "2027-01-11", "時間目": 1, "教科": "英語", "単元": "Unit 7" },
      { "日付": "2027-01-20", "時間目": 2, "教科": "算数", "単元": "分数" },
      { "日付": "2027-01-12", "時間目": 9, "教科": "国語", "単元": "物語" },
      { "日付": "2027-01-12", "時間目": 7, "教科": "国語", "単元": "物語" }
    ],
    "宿題": { "2027-01-11": "漢字ドリル" },
    "下校": { "2027-01-11": "午後3時半" }
  }, state);

  assert.ok(result.errors.some((message) => message.includes("教科「英語」は使えません")));
  assert.ok(result.errors.some((message) => message.includes("範囲外")));
  assert.ok(result.errors.some((message) => message.includes("1〜8の整数")));
  assert.ok(result.errors.some((message) => message.includes("7時間目は週案に表示されていません")));
  assert.ok(result.errors.some((message) => message.includes("知らない項目「宿題」")));
  assert.ok(result.errors.some((message) => message.includes("下校時刻")));
  // Nothing is applied when validation fails; the plan only holds valid entries.
  assert.equal(result.plan.lessons.length, 1);
});

test("AI input overwrite count and week move use the target week", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2027-01-11" },
    settings: {},
    cells: {
      "2027-01-18": {
        p1: { kind: "lesson", subject: "国語", unit: "物語", note: "", absent: false },
        items: { kind: "text", text: "習字道具" }
      }
    }
  });
  plan.setWeekNotice(state, "既存のお知らせ", "2027-01-18");

  const result = plan.validateAIInput({
    "週の開始日": "2027-01-18",
    "授業": [
      { "日付": "2027-01-18", "時間目": 1, "教科": "算数", "単元": "分数" },
      { "日付": "2027-01-18", "時間目": 2, "教科": "理科", "単元": "てこ" }
    ],
    "持ち物": { "2027-01-18": "体操着" },
    "お知らせ": "新しいお知らせ"
  }, state);

  assert.equal(result.errors.length, 0);
  assert.equal(result.plan.weekStart, "2027-01-18");
  // p1, items, and the notice already have content; p2 is empty.
  assert.equal(plan.countAIInputOverwrites(state, result.plan), 3);
  plan.applyAIInput(state, result.plan);
  assert.equal(state.meta.weekStart, "2027-01-18");
  assert.equal(plan.getCell(state, "2027-01-18", "p1").subject, "算数");
  assert.equal(plan.getWeekNotice(state), "新しいお知らせ");
});

test("AI input example validates and prompt embeds the current week and subjects", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2027-01-11" },
    settings: {},
    cells: {}
  });

  const example = plan.buildAIInputExample(state);
  assert.equal(plan.validateAIInput(example, state).errors.length, 0);
  const prompt = plan.buildAIInputPrompt(state);
  assert.ok(prompt.includes("2027-01-11"));
  assert.ok(prompt.includes("2027-01-15"));
  assert.ok(prompt.includes("外国語"));
  assert.ok(prompt.includes("出力はJSONだけ"));
  assert.throws(() => plan.parseAIInputText("JSONはありません"), /JSONが見つかりません/);
  assert.throws(() => plan.parseAIInputText(""), /空です/);
});


test("initial hours prevent double counting and old JSON defaults to zero", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-12-21" },
    settings: {
      weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true },
      annualHours: { "算数": 175 },
      initialHours: { "算数": 100 },
      initialHoursDate: "2026-12-18"
    },
    cells: {
      "2026-12-17": { p1: { subject: "算数" } },
      "2026-12-18": { p1: { subject: "算数" } },
      "2026-12-21": { p1: { subject: "算数" } }
    }
  });
  const entry = plan.summarizeAnnualHours(state).bySubject["算数"];
  assert.equal(entry.initial, 100);
  assert.equal(entry.done, 100, "基準日以前のコマは期首累計と二重計上しない");
  assert.equal(entry.planned, 1);
  assert.equal(entry.total, 101);
  assert.deepEqual(Array.from(entry.terms), [0, 101, 0], "期首累計は基準日の学期に入る");

  const old = plan.normalizeState({
    version: 6, meta: { weekStart: "2026-12-21" }, settings: {},
    cells: { "2026-12-21": { p1: { subject: "算数" } } }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(old.settings.initialHours)), {});
  assert.equal(old.settings.initialHoursDate, "");
  assert.equal(old.settings.termSystem, "3");
  assert.deepEqual(JSON.parse(JSON.stringify(old.dayTypes)), {});
  assert.equal(plan.summarizeAnnualHours(old).bySubject["算数"].total, 1);
});

test("term config supports 3-term and 2-term systems with editable starts", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const base = {
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true } },
    cells: {
      "2026-05-11": { p1: { subject: "国語" } },
      "2026-11-09": { p1: { subject: "国語" } },
      "2027-02-08": { p1: { subject: "国語" } }
    }
  };
  const three = plan.normalizeState(base);
  const summary3 = plan.summarizeAnnualHours(three);
  assert.deepEqual(Array.from(summary3.bySubject["国語"].terms), [1, 1, 1]);
  assert.equal(summary3.currentTermIndex, 1);
  assert.equal(summary3.config.yearEnd, "2027-03-31");

  const two = plan.normalizeState({
    ...base,
    settings: { ...base.settings, termSystem: "2", termStarts: { term1: "2026-04-01", term2: "2026-10-15" }, yearEndDate: "2027-03-25" }
  });
  const summary2 = plan.summarizeAnnualHours(two);
  assert.deepEqual(Array.from(summary2.config.terms, (term) => term.label), ["前期", "後期"]);
  assert.deepEqual(Array.from(summary2.bySubject["国語"].terms), [1, 2]);
  assert.equal(summary2.config.yearEnd, "2027-03-25");
});

test("done and planned hours split at the displayed week", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true } },
    cells: {
      "2026-12-14": { p1: { subject: "理科" } },
      "2026-12-21": { p1: { subject: "理科" } },
      "2027-01-11": { p1: { subject: "理科" } }
    }
  });
  const entry = plan.summarizeAnnualHours(state).bySubject["理科"];
  assert.equal(entry.done, 1);
  assert.equal(entry.planned, 2, "表示中の週と将来の週は予定");
  assert.equal(entry.total, 3);
});

test("pace uses remaining weeks excluding full closure weeks and timetable counts", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2027-03-01" },
    settings: {
      weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true },
      annualHours: { "算数": 20 }
    },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" }, 3: { 1: "算数" }, 4: { 1: "算数" } },
    cells: { "2027-02-22": { p1: { subject: "算数" } } },
    calendar: { annual: [
      { id: "spring", startDate: "2027-03-15", endDate: "2027-03-19", kind: "closure", name: "春休み" },
      { id: "one-day", startDate: "2027-03-10", endDate: "2027-03-10", kind: "closure", name: "臨時休業" }
    ] }
  });
  // 翌週から3/31まで: 3/8, 3/15(休業で全曜日休み), 3/22, 3/29 の4週中3週
  assert.equal(plan.remainingSchoolWeeks(state), 3);
  const summary = plan.summarizeAnnualHours(state);
  const pace = plan.paceForSubject(state, summary, "算数", 3, plan.timetableWeeklyCounts(state));
  assert.equal(pace.remaining, 19);
  assert.equal(pace.weeklyTimetable, 4);
  assert.equal(pace.judgement, "要調整");

  state.settings.annualHours["算数"] = 13;
  const pace2 = plan.paceForSubject(state, summary, "算数", 3, plan.timetableWeeklyCounts(state));
  assert.equal(pace2.judgement, "順調", "週4コマ必要 = 時間割どおり");
  state.settings.annualHours["算数"] = 15;
  const pace3 = plan.paceForSubject(state, summary, "算数", 3, plan.timetableWeeklyCounts(state));
  assert.equal(pace3.judgement, "やや多め");
  assert.equal(plan.paceForSubject(state, summary, "国語", 3, {}), null, "標準時数未登録は対象外");
});

test("absence keeps the original subject and old absence data still reads", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      "2026-12-21": {
        p1: { subject: "国語", unit: "物語", note: "行事のため", absent: false },
        p2: { subject: "", unit: "", note: "", absent: true }
      }
    }
  });
  const cell = plan.getCell(state, "2026-12-21", "p1");
  plan.applyLessonSubjectChoice(cell, "__absent__");
  assert.equal(cell.status, "absent");
  assert.equal(cell.originalSubject, "国語");
  assert.equal(plan.lessonStatusLabel(cell), "欠課（国語）");
  assert.equal(cell.note, "行事のため", "メモは欠課の理由として残る");
  assert.equal(plan.countLessonsInWeek(state)["国語"], undefined, "欠課は時数に数えない");

  const oldAbsent = plan.getCell(state, "2026-12-21", "p2");
  assert.equal(oldAbsent.status, "absent");
  assert.equal(plan.lessonStatusLabel(oldAbsent), "欠課", "元教科なしの旧データは「欠課」のみ");

  plan.setLessonStatus(cell, "normal");
  assert.equal(cell.subject, "国語", "通常に戻すと元の教科へ戻る");
  assert.equal(cell.unit, "物語");
});

test("transfer lessons count toward the implemented subject", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true } },
    cells: { "2026-12-21": { p1: { subject: "国語", unit: "物語" } } }
  });
  const cell = plan.getCell(state, "2026-12-21", "p1");
  plan.applyLessonSubjectChoice(cell, "__transfer__");
  assert.equal(cell.originalSubject, "国語");
  plan.applyLessonSubjectChoice(cell, "算数");
  assert.equal(cell.status, "transfer", "教科の選び直しは実施教科の変更");
  assert.equal(cell.subject, "算数");
  assert.equal(plan.lessonStatusLabel(cell), "振替（国語から）");
  const counts = plan.countLessonsInWeek(state);
  assert.equal(counts["算数"], 1);
  assert.equal(counts["国語"], undefined);

  const roundTrip = plan.normalizeState(JSON.parse(JSON.stringify(state)));
  const restored = plan.getCell(roundTrip, "2026-12-21", "p1");
  assert.equal(restored.status, "transfer");
  assert.equal(restored.originalSubject, "国語");
});

test("transfer and absence can be cancelled from the subject choice", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true } },
    cells: { "2026-12-21": {
      p1: { subject: "国語", unit: "物語" },
      p2: { subject: "算数", unit: "割合" }
    } }
  });
  const cell = plan.getCell(state, "2026-12-21", "p1");

  // 「振替を解除」で実施教科のまま通常に戻り、印と元の教科が消える。
  plan.applyLessonSubjectChoice(cell, "__transfer__");
  plan.applyLessonSubjectChoice(cell, "理科");
  plan.applyLessonSubjectChoice(cell, "__normal__");
  assert.equal(cell.status, "normal");
  assert.equal(cell.subject, "理科");
  assert.equal(cell.originalSubject, "");
  assert.equal(plan.lessonStatusLabel(cell), "");
  assert.equal(plan.countLessonsInWeek(state)["理科"], 1);

  // 元の教科を選び直しても振替は解除される。
  plan.applyLessonSubjectChoice(cell, "国語");
  plan.applyLessonSubjectChoice(cell, "__transfer__");
  plan.applyLessonSubjectChoice(cell, "算数");
  assert.equal(cell.status, "transfer");
  plan.applyLessonSubjectChoice(cell, "国語");
  assert.equal(cell.status, "normal", "元の教科の選び直しは振替の解除");
  assert.equal(cell.subject, "国語");
  assert.equal(cell.originalSubject, "");

  // 欠課も「欠課を解除」で元の教科のまま通常に戻る。
  const absentCell = plan.getCell(state, "2026-12-21", "p2");
  plan.applyLessonSubjectChoice(absentCell, "__absent__");
  assert.equal(absentCell.status, "absent");
  assert.equal(plan.countLessonsInWeek(state)["算数"], undefined);
  plan.applyLessonSubjectChoice(absentCell, "__normal__");
  assert.equal(absentCell.status, "normal");
  assert.equal(absentCell.absent, false);
  assert.equal(absentCell.subject, "算数");
  assert.equal(absentCell.unit, "割合");
  assert.equal(plan.countLessonsInWeek(state)["算数"], 1);
});

test("closure annual entries behave like holidays and round-trip through CSV", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true } },
    cells: { "2026-12-24": { p1: { subject: "算数" } } },
    calendar: { annual: [
      { id: "winter", startDate: "2026-12-24", endDate: "2027-01-07", kind: "closure", name: "冬休み" }
    ] }
  });
  assert.equal(state.calendar.annual[0].kind, "closure");
  assert.equal(plan.getAnnualHolidayForDate(state, "2026-12-24").name, "冬休み");
  assert.equal(plan.countLessonsInWeek(state)["算数"], undefined, "休業日は数えない");
  assert.match(plan.getAnnualEventTextForDate(state, "2026-12-24"), /冬休み（休業）/);

  loadScripts(context, "js/editor/");
  const csv = context.WEEKLY_EDITOR.serializeAnnualCSV(state.calendar.annual);
  assert.match(csv, /休業/);
  const parsed = context.WEEKLY_EDITOR.parseAnnualCSV(csv);
  assert.equal(parsed[0].kind, "closure");
  assert.equal(parsed[0].endDate, "2027-01-07");
});

test("committee club and event subjects are excluded from hours by default", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 3, visible: { p1: true, p2: true, p3: true } },
    cells: {
      "2026-12-21": {
        p1: { subject: "委員会" },
        p2: { subject: "クラブ" },
        p3: { subject: "算数" }
      }
    }
  });
  assert.equal(plan.isCountedSubject(state, "委員会"), false);
  assert.equal(plan.isCountedSubject(state, "算数"), true);
  const counts = plan.countLessonsInWeek(state);
  assert.equal(counts["委員会"], undefined);
  assert.equal(counts["クラブ"], undefined);
  assert.equal(counts["算数"], 1);

  state.settings.countSubjects["委員会"] = true;
  assert.equal(plan.countLessonsInWeek(state)["委員会"], 1, "設定で集計対象にできる");

  const timetable = read("js/timetable.js");
  assert.doesNotMatch(timetable, /!\[.委員会., .クラブ., .行事.\]\.includes/,
    "時間割登録で委員会・クラブ・行事を選べる");
});

test("day types normalize, render in the event row, and survive JSON round-trip", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { event: true, p1: true } },
    dayTypes: { "2026-12-22": "短縮日課", "bad-date": "午前授業", "2026-12-23": "  " },
    cells: {}
  });
  assert.deepEqual(JSON.parse(JSON.stringify(state.dayTypes)), { "2026-12-22": "短縮日課" });
  plan.setDayType(state, "2026-12-23", "午前授業");
  assert.equal(plan.getDayType(state, "2026-12-23"), "午前授業");
  plan.setDayType(state, "2026-12-23", "");
  assert.equal(plan.getDayType(state, "2026-12-23"), "");

  const preview = { innerHTML: "" };
  const getElementById = context.document.getElementById.bind(context.document);
  context.document.getElementById = (id) => id === "planPreview" ? preview : getElementById(id);
  context.document.documentElement = { dataset: {}, style: { setProperty() {} } };
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  context.WEEKLY_RENDER.renderPreview(state);
  assert.match(preview.innerHTML, /day-type-badge[^<]*<[^>]*>短縮日課|短縮日課/);
  assert.ok(preview.innerHTML.includes("短縮日課"));
});

test("hours cards show done planned terms pace and definition", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {
      weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true },
      annualHours: { "算数": 175 },
      initialHours: { "算数": 100 }, initialHoursDate: "2026-12-18"
    },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" }, 3: { 1: "算数" }, 4: { 1: "算数" }, 5: { 1: "算数" } },
    cells: { "2026-12-21": { p1: { subject: "算数" } } }
  });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const html = context.WEEKLY_RENDER.renderHoursCards(state);
  assert.match(html, /年度累計（実施）100時間/);
  assert.match(html, /予定込み見込み 101時間/);
  assert.match(html, /残り（予定込み見込み基準）：<strong>あと 74時間<\/strong>/);
  assert.match(html, /残り（実施基準）：あと 75時間/);
  assert.match(html, /2学期 <strong>101<\/strong>/);
  assert.match(html, /term-chip current/);
  assert.match(html, /集計の定義/);
  assert.match(html, /集計対象外：委員会・クラブ・行事/);
});

function makeAnnualUnitsEditorContext(state, confirmAnswers) {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  context.WEEKLY_STATE = { state, queueSave() {} };
  context.setSaveStatus = function() {};
  context.__alerts = [];
  context.alert = function(message) { context.__alerts.push(String(message)); };
  context.__confirmAnswers = (confirmAnswers || []).slice();
  context.__confirmCalls = 0;
  context.confirm = function() {
    context.__confirmCalls += 1;
    return context.__confirmAnswers.length ? context.__confirmAnswers.shift() : true;
  };
  loadScripts(context, "js/editor/");
  return context;
}

test("annual units import parses fenced multi-subject JSON and summarizes hours against the target", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { annualHours: { "算数": 175 } },
    cells: {}
  });
  const text = [
    "年間単元を作りました。",
    "```json",
    JSON.stringify([
      { "教科": "算数", "単元": [
        { "単元名": "拡大図と縮図", "目安の月": 12, "時数": 10 },
        { "単元名": "比例と反比例", "目安の月": 11, "時数": 16 },
        { "単元名": "場合の数", "目安の月": 1 }
      ] },
      { "教科": "国語", "単元": [
        { "単元名": "鳥獣戯画を読む", "目安の月": 12, "時数": 8 }
      ] }
    ]),
    "```"
  ].join("\n");

  const result = plan.validateAnnualUnits(plan.parseAnnualUnitsText(text));
  assert.equal(result.errors.length, 0);
  const applied = plan.applyAnnualUnits(state, result.plan, "replace");
  assert.equal(applied.units, 4);
  // 目安の月順（年度の月順）に並ぶ
  assert.deepEqual(
    Array.from(state.annualUnits["算数"], (unit) => unit.name),
    ["比例と反比例", "拡大図と縮図", "場合の数"]
  );
  const summary = plan.summarizeAnnualUnits(state);
  const math = summary.find((entry) => entry.subject === "算数");
  assert.equal(math.count, 3);
  assert.equal(math.hoursTotal, 26);
  assert.equal(math.hoursKnownCount, 2);
  assert.equal(math.target, 175);

  // 1教科分のオブジェクト形式も受け付ける
  const single = plan.validateAnnualUnits({
    "教科": "理科",
    "単元": [{ "単元名": "てこのはたらき", "目安の月": 12, "時数": 9 }]
  });
  assert.equal(single.errors.length, 0);
  assert.equal(single.plan.subjects[0].subject, "理科");
});

test("annual units validation lists every error and a failed import changes nothing", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const result = plan.validateAnnualUnits([
    { "教科": "英語", "単元": [{ "単元名": "Unit 7", "目安の月": 12 }] },
    { "教科": "算数", "単元": [
      { "単元名": "比例と反比例", "目安の月": 13 },
      { "単元名": "", "目安の月": 12 },
      { "単元名": "拡大図と縮図", "目安の月": 12, "時数": -2 },
      { "単元名": "場合の数", "目安の月": 1, "備考": "x" },
      { "単元名": "場合の数", "目安の月": 1 }
    ], "学年": 6 },
    { "教科": "国語", "単元": [] }
  ]);
  assert.ok(result.errors.some((message) => message.includes("教科「英語」は使えません")));
  assert.ok(result.errors.some((message) => message.includes("「目安の月」は4〜3の範囲")));
  assert.ok(result.errors.some((message) => message.includes("「単元名」がありません")));
  assert.ok(result.errors.some((message) => message.includes("「時数」は1〜500")));
  assert.ok(result.errors.some((message) => message.includes("知らない項目「備考」")));
  assert.ok(result.errors.some((message) => message.includes("知らない項目「学年」")));
  assert.ok(result.errors.some((message) => message.includes("重複しています")));
  assert.ok(result.errors.some((message) => message.includes("「単元」が空です")));

  // 一部だけ正しくても、エラーがあれば既存の取り込みは変わらない
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: {},
    annualUnits: { "算数": [{ name: "既存の単元", month: 12, hours: 5 }] }
  });
  const editor = makeAnnualUnitsEditorContext(state, []);
  const imported = editor.WEEKLY_EDITOR.importAnnualUnitsText(JSON.stringify([
    { "教科": "国語", "単元": [{ "単元名": "鳥獣戯画を読む", "目安の月": 12 }] },
    { "教科": "算数", "単元": [{ "単元名": "比例と反比例", "目安の月": 13 }] }
  ]));
  assert.equal(imported.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(state.annualUnits)), {
    "算数": [{ name: "既存の単元", month: 12, hours: 5 }]
  });
});

test("annual units re-import asks replace or append and can be cancelled", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: {}
  });
  const editor = makeAnnualUnitsEditorContext(state, []);
  const first = editor.WEEKLY_EDITOR.importAnnualUnitsText(JSON.stringify({
    "教科": "算数",
    "単元": [
      { "単元名": "比例と反比例", "目安の月": 11, "時数": 16 },
      { "単元名": "拡大図と縮図", "目安の月": 12, "時数": 10 }
    ]
  }));
  assert.equal(first.ok, true);
  assert.equal(editor.__confirmCalls, 0, "first import needs no confirmation");

  // 置き換え
  editor.__confirmAnswers = [true];
  const replaced = editor.WEEKLY_EDITOR.importAnnualUnitsText(JSON.stringify({
    "教科": "算数",
    "単元": [{ "単元名": "場合の数", "目安の月": 1, "時数": 8 }]
  }));
  assert.equal(replaced.ok, true);
  assert.equal(replaced.applied.mode, "replace");
  assert.deepEqual(Array.from(state.annualUnits["算数"], (unit) => unit.name), ["場合の数"]);

  // 追加（重複は除く）
  editor.__confirmAnswers = [false, true];
  const appended = editor.WEEKLY_EDITOR.importAnnualUnitsText(JSON.stringify({
    "教科": "算数",
    "単元": [
      { "単元名": "場合の数", "目安の月": 1, "時数": 8 },
      { "単元名": "データの調べ方", "目安の月": 2, "時数": 10 }
    ]
  }));
  assert.equal(appended.ok, true);
  assert.equal(appended.applied.mode, "append");
  assert.equal(appended.applied.units, 1);
  assert.equal(appended.applied.skipped, 1);
  assert.deepEqual(
    Array.from(state.annualUnits["算数"], (unit) => unit.name),
    ["場合の数", "データの調べ方"]
  );

  // キャンセル
  editor.__confirmAnswers = [false, false];
  const cancelled = editor.WEEKLY_EDITOR.importAnnualUnitsText(JSON.stringify({
    "教科": "算数",
    "単元": [{ "単元名": "比例と反比例", "目安の月": 11 }]
  }));
  assert.equal(cancelled.ok, false);
  assert.equal(cancelled.cancelled, true);
  assert.deepEqual(
    Array.from(state.annualUnits["算数"], (unit) => unit.name),
    ["場合の数", "データの調べ方"]
  );
});

test("unit suggestions put the displayed month and subject annual units first", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: {
      "2026-12-21": {
        p1: { subject: "算数", unit: "過去の算数単元" },
        p2: { subject: "国語", unit: "過去の国語単元" }
      }
    },
    annualUnits: {
      "算数": [
        { name: "対称な図形", month: 4 },
        { name: "比例と反比例", month: 11 },
        { name: "拡大図と縮図", month: 12 },
        { name: "場合の数", month: 1 }
      ],
      "国語": [
        { name: "漢字の広場", month: 11 },
        { name: "鳥獣戯画を読む", month: 12 }
      ]
    }
  });

  // 表示中の週は12月。算数の候補は12月→前後の月（11月・1月）→算数の他の月→他教科→過去の入力
  assert.deepEqual(Array.from(context.WEEKLY_RENDER.collectUnitSuggestions(state, "算数")), [
    "拡大図と縮図",
    "比例と反比例",
    "場合の数",
    "対称な図形",
    "鳥獣戯画を読む",
    "漢字の広場",
    "過去の算数単元"
  ]);
  // 教科を問わない候補も、表示中の月の単元が先頭に来る
  const shared = Array.from(context.WEEKLY_RENDER.collectUnitSuggestions(state));
  assert.deepEqual(shared.slice(0, 2), ["鳥獣戯画を読む", "拡大図と縮図"]);
  assert.ok(shared.indexOf("拡大図と縮図") < shared.indexOf("過去の算数単元"));

  // 教科ごとのdatalistが用意され、入力欄は教科に合った候補を指す
  const lists = context.WEEKLY_RENDER.renderUnitSuggestionList(state);
  assert.ok(lists.includes('id="unitSuggestions"'));
  assert.ok(lists.includes('id="unitSuggestions-算数"'));
  assert.equal(context.WEEKLY_RENDER.unitSuggestionListId("算数"), "unitSuggestions-算数");
  assert.equal(context.WEEKLY_RENDER.unitSuggestionListId(""), "unitSuggestions");
});

test("annual units default to empty for old data, drop damaged entries, and round-trip through JSON", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const old = plan.normalizeState({
    version: 7,
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: { "2026-12-21": {} }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(old.annualUnits)), {});

  const damaged = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: {},
    annualUnits: {
      "算数": [
        { name: "", month: 12 },
        { name: "月が不正", month: 13 },
        { name: "拡大図と縮図", month: 12, hours: "x" },
        { name: "拡大図と縮図", month: 12 },
        null
      ],
      "英語": [{ name: "Unit 7", month: 12 }]
    }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(damaged.annualUnits)), {
    "算数": [{ name: "拡大図と縮図", month: 12 }]
  });

  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: {},
    annualUnits: { "算数": [{ name: "比例と反比例", month: 11, hours: 16 }] }
  });
  const roundTripped = plan.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(JSON.parse(JSON.stringify(roundTripped.annualUnits)), {
    "算数": [{ name: "比例と反比例", month: 11, hours: 16 }]
  });
});

test("shared URL never carries annual units and keeps the viewer's own units", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const local = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: { "2026-12-21": { p1: { subject: "算数", unit: "拡大図と縮図" } } },
    annualUnits: { "算数": [{ name: "端末だけの年間単元", month: 12, hours: 10 }] }
  });
  context.localStorage.setItem("tt-sensei-weekly-plan-v2", JSON.stringify(local));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/share.js"), context, { filename: "js/share.js" });

  const shareURL = context.WEEKLY_SHARE.createShareURL();
  const encoded = new URL(shareURL).hash.replace("#share-view=", "");
  const decoded = Buffer.from(encoded.replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8");
  assert.equal(decoded.includes("annualUnits"), false);
  assert.equal(decoded.includes("端末だけの年間単元"), false);

  context.location.hash = new URL(shareURL).hash;
  assert.equal(context.WEEKLY_SHARE.loadShareStateFromURL(), "view");
  assert.deepEqual(JSON.parse(JSON.stringify(context.WEEKLY_STATE.state.annualUnits)), {
    "算数": [{ name: "端末だけの年間単元", month: 12, hours: 10 }]
  });
});

test("annual units prompt and example are concrete and the list shows month relation and hours", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21", gradeClass: "6-1" },
    settings: { annualHours: { "算数": 175 } },
    cells: {},
    annualUnits: {
      "算数": [
        { name: "比例と反比例", month: 11, hours: 16 },
        { name: "拡大図と縮図", month: 12, hours: 10 },
        { name: "場合の数", month: 1 }
      ]
    }
  });

  assert.equal(plan.validateAnnualUnits(plan.buildAnnualUnitsExample()).errors.length, 0);
  const prompt = plan.buildAnnualUnitsPrompt(state);
  assert.ok(prompt.includes("年間指導計画"));
  assert.ok(prompt.includes("PDF"));
  assert.ok(prompt.includes("単元名・目安の月・時数と、書かれていれば1時間ごとの学習内容を抜き出して"));
  assert.ok(prompt.includes("推測で足さないで"));
  assert.ok(prompt.includes("外国語"));
  assert.ok(prompt.includes('"目安の月": 11'));
  assert.ok(prompt.includes("出力はJSONだけ"));

  const list = context.WEEKLY_RENDER.renderAnnualUnitsList(state);
  assert.ok(list.includes("表示中の週は12月"));
  assert.ok(list.includes("今月の目安"));
  assert.ok(list.includes("前の月の目安"));
  assert.ok(list.includes("これからの目安"));
  assert.ok(list.includes("単元の時数合計 26時間（時数が入っている2単元分）／年間標準時数 175時間（差 149時間）"));
  assert.ok(list.includes('data-annual-unit-delete="算数"'));
  assert.ok(list.includes('data-annual-units-delete-subject="算数"'));

  const cards = context.WEEKLY_RENDER.renderHoursCards(state);
  assert.ok(cards.includes("年間単元：3単元・単元の時数合計 26時間（時数が入っている2単元分）／年間標準時数 175時間（差 149時間）"));

  // 削除（単元ごと・教科ごと）
  assert.equal(plan.removeAnnualUnit(state, "算数", "場合の数", 1), true);
  assert.equal(state.annualUnits["算数"].length, 2);
  assert.equal(plan.removeAnnualUnitsSubject(state, "算数"), 2);
  assert.deepEqual(JSON.parse(JSON.stringify(state.annualUnits)), {});
});

test("setup guide shows only for a brand-new state, not for existing data", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  assert.equal(plan.defaultState().settings.setupGuideSeen, false);
  assert.equal(plan.normalizeState({}).settings.setupGuideSeen, false);
  const legacy = plan.normalizeState({
    version: 6,
    meta: { weekStart: "2026-12-21", school: "テスト小" },
    settings: {},
    cells: { "2026-12-21": { p1: { subject: "国語", unit: "漢字" } } }
  });
  assert.equal(legacy.settings.setupGuideSeen, true, "既存ユーザーに突然案内を出さない");
  const seen = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { setupGuideSeen: false },
    cells: {}
  });
  assert.equal(seen.settings.setupGuideSeen, false, "明示的に未表示ならそのまま");
  assert.equal(plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { lastExportedAt: "not-a-date" },
    cells: {}
  }).settings.lastExportedAt, "");
});

test("preview counts for previous-week copy and timetable apply match the applied result", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { visible: { sat: false, sun: false } },
    cells: {
      "2026-12-14": { p1: { subject: "国語", unit: "漢字" }, p2: { subject: "算数", unit: "割合" } },
      "2026-12-21": { p2: { subject: "理科", unit: "てこ" } }
    }
  });
  const preview = plan.previewPreviousWeekLessons(state);
  assert.equal(preview.length, 1, "埋まっているコマは対象外");
  assert.equal(plan.isDisplayedWeekEmpty(state), false);
  assert.equal(plan.copyPreviousWeekLessons(state).length, preview.length);

  const empty = plan.normalizeState({ meta: { weekStart: "2026-12-21" }, settings: {}, cells: {} });
  assert.equal(plan.isDisplayedWeekEmpty(empty), true);
  const template = plan.makeTimetableTemplate();
  template[1][1] = "国語";
  template[1][2] = "算数";
  template[2][1] = "体育";
  const targets = plan.previewTimetableApply(empty, template);
  assert.equal(targets.length, 3);
  assert.equal(plan.applyTimetableToWeekData(empty, template).length, 3);
  assert.equal(plan.previewTimetableApply(empty, template).length, 0, "反映後は対象なし");
  assert.equal(plan.isDisplayedWeekEmpty(empty), false);
});

test("AI input diff lists before/after and flags overwrites", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: { "2026-12-21": { p1: { subject: "国語", unit: "漢字" } } }
  });
  plan.setWeekNotice(state, "古いお知らせ");
  const result = plan.validateAIInput({
    "週の開始日": "2026-12-21",
    "授業": [
      { "日付": "2026-12-21", "時間目": 1, "教科": "算数", "単元": "割合" },
      { "日付": "2026-12-21", "時間目": 2, "教科": "理科", "単元": "てこ" }
    ],
    "お知らせ": "新しいお知らせ"
  }, state);
  assert.equal(result.errors.length, 0);
  const diff = plan.buildAIInputDiff(state, result.plan);
  assert.equal(diff.length, 3);
  const first = diff.find((entry) => entry.label.includes("1時間目"));
  assert.equal(first.overwrite, true);
  assert.ok(first.before.includes("国語"));
  assert.ok(first.after.includes("算数"));
  const second = diff.find((entry) => entry.label.includes("2時間目"));
  assert.equal(second.overwrite, false);
  assert.equal(second.before, "（空）");
  assert.equal(diff.find((entry) => entry.label === "お知らせ").overwrite, true);
  // 同じ内容なら差分なし
  plan.applyAIInput(state, result.plan);
  assert.equal(plan.buildAIInputDiff(state, result.plan).length, 0);
});

test("backup reminder and new school year reset keep settings but clear data", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2027-03-15", school: "テスト小", grade: "6年1組", teacher: "先生" },
    settings: {
      annualHours: { "国語": 175 },
      initialHours: { "国語": 100 },
      initialHoursDate: "2026-09-01",
      termStarts: { term1: "2026-04-01", term2: "2026-09-01", term3: "2027-01-08" },
      yearEndDate: "2027-03-31",
      lastExportedAt: "2027-01-01T00:00:00.000Z"
    },
    cells: { "2027-03-15": { p1: { subject: "国語", unit: "漢字" } } },
    calendar: { annual: [{ id: "a", date: "2027-03-20", name: "卒業式", kind: "event" }] },
    annualUnits: { "算数": [{ name: "割合", month: 11, hours: 10 }] },
    timetable: { 1: { 1: "国語" } }
  });
  assert.equal(plan.backupReminderStatus(state, new Date("2027-01-20T00:00:00Z")).due, false);
  assert.equal(plan.backupReminderStatus(state, new Date("2027-02-15T00:00:00Z")).due, true, "30日以上で促す");
  const never = plan.normalizeState({ meta: { weekStart: "2027-03-15" }, settings: {}, cells: {} });
  assert.equal(plan.backupReminderStatus(never, new Date("2027-03-15T00:00:00Z")).due, true);

  const next = plan.buildNewSchoolYearState(state);
  assert.equal(plan.schoolYearOfDate(next.meta.weekStart), 2027);
  assert.equal(next.meta.school, "テスト小");
  assert.equal(next.settings.annualHours["国語"], 175);
  assert.equal(next.timetable[1][1], "国語");
  assert.deepEqual(JSON.parse(JSON.stringify(next.settings.initialHours)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(next.annualUnits)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(next.calendar.annual)), []);
  assert.equal(plan.isDisplayedWeekEmpty(next), true);
  assert.equal(next.settings.setupGuideSeen, true);
  const config = plan.getTermConfig(next);
  assert.equal(config.schoolYear, 2027);
  assert.equal(config.yearStart, "2027-04-01");
});

test("school year switches in April and hours split across the year boundary", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  assert.equal(plan.schoolYearOfDate("2027-03-31"), 2026);
  assert.equal(plan.schoolYearOfDate("2027-04-01"), 2027);
  const state = plan.normalizeState({
    meta: { weekStart: "2027-03-29" },
    settings: {},
    cells: {
      "2027-03-31": { p1: { subject: "国語", unit: "まとめ" } },
      "2027-04-01": { p1: { subject: "国語", unit: "はじめ" }, p2: { subject: "算数", unit: "数" } }
    }
  });
  assert.equal(plan.countLessonsInRange(state, "2026-04-01", "2027-03-31")["国語"], 1);
  assert.equal(plan.countLessonsInRange(state, "2027-04-01", "2028-03-31")["国語"], 1);
  assert.equal(plan.countLessonsInRange(state, "2027-04-01", "2028-03-31")["算数"], 1);
  const dates = plan.getWeekDatesFromState(state).map((date) => plan.toISODate(date));
  assert.ok(dates.includes("2027-03-29") && dates.includes("2027-04-02"), "年度をまたぐ週が取れる");
});

test("hundreds of annual entries and very long texts stay usable", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const annual = [];
  for (let i = 0; i < 400; i += 1) {
    const month = String((i % 12) + 1).padStart(2, "0");
    const day = String((i % 28) + 1).padStart(2, "0");
    annual.push({ id: "e" + i, date: "2026-" + month + "-" + day, name: "行事" + i, kind: i % 10 === 0 ? "holiday" : "event" });
  }
  const longUnit = "とても長い単元名".repeat(30);
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {},
    cells: { "2026-12-21": { p1: { subject: "国語", unit: longUnit, note: "メモ".repeat(200) } } },
    calendar: { annual }
  });
  assert.equal(state.calendar.annual.length, 400);
  assert.ok(plan.getAnnualEntriesForDate(state, "2026-12-21").length >= 0);
  assert.equal(plan.getCell(state, "2026-12-21", "p1").unit, longUnit);
  const roundTrip = plan.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(roundTrip.calendar.annual.length, 400);
  assert.equal(roundTrip.settings.setupGuideSeen, true);
});

test("old-version JSON migrates with defaults for new fields", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const old = {
    version: 2,
    meta: { weekStart: "2025-04-07", school: "旧小学校", grade: "5年2組", teacher: "旧先生", notice: "旧お知らせ" },
    settings: { periodCount: 6, printOrientation: "landscape" },
    cells: { "2025-04-07": { p1: { subject: "算数", unit: "整数" }, event: { text: "始業式" } } },
    timetable: { 1: { 1: "算数" } },
    calendar: { annual: [{ id: "x", date: "2025-04-08", name: "入学式", kind: "event" }] }
  };
  const state = plan.normalizeState(old);
  assert.equal(state.meta.school, "旧小学校");
  assert.equal(plan.getWeekNotice(state), "旧お知らせ");
  assert.equal(plan.getCell(state, "2025-04-07", "p1").subject, "算数");
  assert.equal(state.settings.setupGuideSeen, true);
  assert.equal(state.settings.lastExportedAt, "");
  assert.deepEqual(JSON.parse(JSON.stringify(state.annualUnits)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(state.dayTypes)), {});
  assert.equal(state.settings.printOrientation, "landscape");
});

test("share confirmation, settings sections and print safeguards are wired", () => {
  const html = read("index.html");
  const share = read("js/share.js");
  const render = read("js/render.js");
  const editor = readScripts("js/editor/");
  const styles = readWorkspaceCss();
  assert.match(html, /id="shareInfo"/);
  assert.match(html, /id="aiDiffApply"/);
  assert.match(share, /openShareConfirm/);
  assert.match(share, /読み取り専用/);
  assert.match(share, /URLの長さ/);
  assert.match(share, /delete sharedSettings\.lastExportedAt/);
  // 生成時の自動コピーはしない（コピーは明示ボタンだけ）
  const openShare = share.slice(share.indexOf("function openShareConfirm"), share.indexOf("function copyShareURL"));
  assert.doesNotMatch(openShare, /clipboard|execCommand/);
  for (const group of ["basic", "display", "hours", "print"]) {
    assert.match(render, new RegExp('data-settings-group="' + group + '"'));
  }
  assert.match(render, /setup-guide-step/);
  assert.match(render, /empty-week-guide/);
  assert.match(render, /bulkTimetableApply/);
  assert.match(render, /annual-derived-mark/);
  assert.doesNotMatch(render, /年間予定：/);
  assert.match(editor, /buildAIInputDiff/);
  assert.match(editor, /openCopyWeekModal/);
  assert.match(editor, /previewWeekCopy/);
  assert.match(styles, /settings-group-tab\.active/);
  assert.match(styles, /break-inside: avoid/);
  assert.match(styles, /\.setup-guide-step span/);
});

test("shared URL never carries lesson notes, absence reasons or hour settings", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const local = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: {
      annualHours: { "国語": 175 },
      initialHours: { "国語": 80 },
      initialHoursDate: "2026-12-01"
    },
    cells: {
      "2026-12-21": { p1: { subject: "国語", unit: "漢字", note: "秘密の授業メモ" } },
      "2026-12-22": {
        p2: { subject: "算数", status: "absent", absent: true, originalSubject: "算数", note: "欠課の理由メモ" }
      }
    }
  });
  context.localStorage.setItem("tt-sensei-weekly-plan-v2", JSON.stringify(local));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/share.js"), context, { filename: "js/share.js" });

  const shareURL = context.WEEKLY_SHARE.createShareURL();
  const encoded = new URL(shareURL).hash.replace("#share-view=", "");
  const decoded = Buffer.from(encoded.replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8");
  assert.equal(decoded.includes("秘密の授業メモ"), false);
  assert.equal(decoded.includes("欠課の理由メモ"), false);
  const payload = JSON.parse(decoded);
  assert.equal("note" in payload.cells["2026-12-21"].p1, false);
  assert.equal("note" in payload.cells["2026-12-22"].p2, false);
  assert.equal(payload.cells["2026-12-21"].p1.unit, "漢字");
  assert.equal("annualHours" in payload.settings, false);
  assert.equal("initialHours" in payload.settings, false);
  assert.equal("initialHoursDate" in payload.settings, false);

  // 端末側のメモ・時数設定は消えない
  const state = context.WEEKLY_STATE.state;
  assert.equal(plan.getCell(state, "2026-12-21", "p1").note, "秘密の授業メモ");
  assert.equal(state.settings.annualHours["国語"], 175);

  // 旧形式（メモ・時数入り）の共有URLも今までどおり開ける
  const legacy = JSON.parse(decoded);
  legacy.cells["2026-12-21"].p1.note = "旧URLのメモ";
  legacy.settings.annualHours = { "国語": 175 };
  const legacyEncoded = Buffer.from(JSON.stringify(legacy), "utf8").toString("base64")
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  context.location.hash = "#share-view=" + legacyEncoded;
  assert.equal(context.WEEKLY_SHARE.loadShareStateFromURL(), "view");
  assert.equal(plan.getCell(context.WEEKLY_STATE.state, "2026-12-21", "p1").unit, "漢字");
});

test("a save in another tab is imported instead of being overwritten", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const local = plan.normalizeState({
    meta: { weekStart: "2026-12-28", schoolName: "", teacherName: "" },
    settings: {},
    cells: {}
  });
  context.localStorage.setItem("tt-sensei-weekly-plan-v2", JSON.stringify(local));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });

  const handlers = context.__listeners.storage || [];
  assert.equal(handlers.length, 1);

  // 別タブが学校名を保存した想定
  const otherTab = JSON.parse(JSON.stringify(local));
  otherTab.meta.weekStart = "2026-12-21";
  otherTab.meta.schoolName = "別タブで入力した学校名";
  const event = {
    key: "tt-sensei-weekly-plan-v2",
    newValue: JSON.stringify(otherTab)
  };
  handlers.forEach((handler) => handler(event));
  assert.equal(context.WEEKLY_STATE.state.meta.schoolName, "別タブで入力した学校名");
  // 見ている週はそのまま
  assert.equal(context.WEEKLY_STATE.state.meta.weekStart, "2026-12-28");
  assert.ok(context.__dispatched.includes("weekly-plan:state"));

  // このタブで保存しても別タブの入力が消えない
  context.WEEKLY_STATE.state.meta.teacherName = "このタブの先生";
  context.WEEKLY_STATE.saveLocalState();
  const stored = JSON.parse(context.__values.get("tt-sensei-weekly-plan-v2"));
  assert.equal(stored.meta.schoolName, "別タブで入力した学校名");
  assert.equal(stored.meta.teacherName, "このタブの先生");

  // 編集中（保存待ちの間）は取り込まず、入力を消さない
  context.WEEKLY_STATE.state.meta.teacherName = "編集中の名前";
  context.WEEKLY_STATE.queueSave();
  const newer = JSON.parse(JSON.stringify(otherTab));
  newer.meta.schoolName = "さらに新しい学校名";
  handlers.forEach((handler) => handler({
    key: "tt-sensei-weekly-plan-v2",
    newValue: JSON.stringify(newer)
  }));
  assert.equal(context.WEEKLY_STATE.state.meta.teacherName, "編集中の名前");
  assert.equal(context.WEEKLY_STATE.state.meta.schoolName, "別タブで入力した学校名");
});

test("auto backups keep the latest five, restore, and abort when saving fails", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const local = plan.normalizeState({
    meta: { weekStart: "2026-12-21", gradeClass: "6-1" },
    cells: { "2026-12-21": { p1: { subject: "算数", unit: "比例" } } }
  });
  context.localStorage.setItem("tt-sensei-weekly-plan-v2", JSON.stringify(local));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  const stateApi = context.WEEKLY_STATE;

  for (let i = 1; i <= 7; i += 1) {
    stateApi.state.meta.gradeClass = "控え" + i;
    assert.equal(stateApi.createAutoBackup("テスト" + i), true);
  }
  const backups = stateApi.listAutoBackups();
  assert.equal(backups.length, 5, "直近5件だけ残る");
  assert.equal(backups[0].reason, "テスト7");
  assert.equal(backups[4].reason, "テスト3");

  // 復元すると、その時点の内容に戻り、復元前の状態も控えに残る
  stateApi.state.meta.gradeClass = "復元前の今";
  const target = backups.find((entry) => entry.reason === "テスト5");
  const result = stateApi.restoreAutoBackup(target.id);
  assert.equal(result.ok, true);
  assert.equal(stateApi.state.meta.gradeClass, "控え5");
  assert.equal(stateApi.listAutoBackups()[0].reason, "控えからの復元の前");
  assert.equal(stateApi.listAutoBackups()[0].state.meta.gradeClass, "復元前の今");
  assert.equal(JSON.parse(context.localStorage.getItem("tt-sensei-weekly-plan-v2")).meta.gradeClass, "控え5");

  // 控えを保存できないときは知らせて false（呼び出し側が中止する）
  const alerts = [];
  context.alert = (message) => alerts.push(String(message));
  const originalSetItem = context.localStorage.setItem;
  context.localStorage.setItem = () => { throw new Error("quota"); };
  assert.equal(stateApi.ensureAutoBackup("週を空にする前"), false);
  assert.match(alerts.at(-1), /控え（自動バックアップ）を保存できませんでした/);
  assert.match(alerts.at(-1), /操作は中止しました/);
  context.localStorage.setItem = originalSetItem;

  // 破壊的操作の直前に控えを取る配線
  assert.match(read("js/file.js"), /ensureAutoBackup\("JSON読み込みの前"\)/);
  assert.match(read("js/app.js"), /ensureAutoBackup\("週を空にする前"\)/);
  assert.match(readScripts("js/editor/"), /ensureAutoBackup\("年度更新の前"\)/);
  assert.match(readScripts("js/editor/"), /ensureAutoBackup\("行「" \+ label \+ "」の削除の前"\)/);
  assert.match(read("js/render.js"), /data-auto-backup-restore/);
  assert.match(read("js/render.js"), /直近5件/);
});

test("national holidays come from the embedded Cabinet Office data without overwriting manual entries", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  // 内閣府CSV（2026-12-24取得）の実データと一致すること
  assert.equal(plan.NATIONAL_HOLIDAYS["2026-09-22"], "休日", "国民の休日");
  assert.equal(plan.NATIONAL_HOLIDAYS["2026-05-06"], "休日", "振替休日");
  assert.equal(plan.NATIONAL_HOLIDAYS["2027-03-22"], "休日");
  assert.equal(plan.NATIONAL_HOLIDAYS_COVERAGE_END, "2027-11-23");

  const year2026 = plan.nationalHolidaysForSchoolYear(2026);
  assert.equal(year2026.complete, true, "2026年度は2027-03-31まで収録済み");
  assert.ok(year2026.entries.some((entry) => entry.date === "2027-03-21" && entry.name === "春分の日"));
  assert.equal(year2026.entries.some((entry) => entry.date === "2026-03-20"), false, "前年度分は含めない");

  const year2027 = plan.nationalHolidaysForSchoolYear(2027);
  assert.equal(year2027.complete, false, "2027年度後半は未収録として知らせる");
  assert.equal(year2027.entries.at(-1).date, "2027-11-23");
  assert.equal(plan.nationalHolidaysForSchoolYear(2030).entries.length, 0, "推測で日付を作らない");

  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    cells: { "2026-12-21": {} },
    calendar: { annual: [
      { id: "manual-event", startDate: "2026-09-21", endDate: "2026-09-21", kind: "event", name: "手入力の行事" },
      { id: "manual-holiday", startDate: "2026-11-03", endDate: "2026-11-03", kind: "holiday", name: "手入力の祝日名" }
    ] }
  });
  const result = plan.importNationalHolidaysToState(state, 2026);
  assert.equal(result.added, result.total - 1, "手入力の祝日がある日だけ追加しない");
  assert.equal(result.skipped, 1);
  const manualEvent = state.calendar.annual.find((entry) => entry.id === "manual-event");
  assert.equal(manualEvent.name, "手入力の行事", "手入力の行事は上書きしない");
  const manualHoliday = state.calendar.annual.filter((entry) => entry.startDate === "2026-11-03");
  assert.equal(manualHoliday.length, 1);
  assert.equal(manualHoliday[0].name, "手入力の祝日名");
  // 2回目は何も増えない
  const again = plan.importNationalHolidaysToState(state, 2026);
  assert.equal(again.added, 0);
});

test("year-end forecast follows the timetable pace without double-counting planned weeks", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const cells = {
    "2027-02-22": { p1: { subject: "算数" } }, // 実施 1
    "2027-03-01": { p1: { subject: "算数" } }  // 表示中の週の予定 1
  };
  // 翌週（3/8の週）は月〜金すべて予定済み → その週は二重に足さない
  for (const dateKey of ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12"]) {
    cells[dateKey] = { p1: { subject: "算数" } };
  }
  const state = plan.normalizeState({
    meta: { weekStart: "2027-03-01" },
    settings: {
      weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true },
      annualHours: { "算数": 20, "国語": 0 }
    },
    timetable: {
      1: { 1: "算数" }, 2: { 1: "算数" }, 3: { 1: "算数" }, 4: { 1: "算数" }, 5: { 1: "算数" }
    },
    cells,
    calendar: { annual: [
      { id: "holiday", startDate: "2027-03-17", endDate: "2027-03-17", kind: "holiday", name: "祝日" }
    ] }
  });
  const summary = plan.summarizeAnnualHours(state);
  const forecast = plan.forecastForSubject(state, summary, "算数", plan.timetableWeeklyCounts(state));
  // 残りの週は 3/8・3/15・3/22・3/29 の4週。予定込み見込みは 1+1+5=7時間。
  // 追加分: 3/8週 0（予定済み）、3/15週 4（祝日1日を除く）、3/22週 5、3/29週 3（3/31まで）
  assert.equal(forecast.remainingWeeks, 4);
  assert.equal(forecast.plannedTotal, 7);
  assert.equal(forecast.added, 12);
  assert.equal(forecast.projected, 19);
  assert.equal(forecast.diff, -1, "このペースだと年度末に−1時間");
  assert.equal(plan.forecastForSubject(state, summary, "理科", {}), null, "標準時数未登録は対象外");

  // 時数カードは不足している教科が上、計算方法も表示する
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const html = context.WEEKLY_RENDER.renderHoursCards(state);
  assert.match(html, /このペースだと年度末に −1時間/);
  assert.match(html, /計算方法：予定込み見込み 7時間 ＋ 残り4週を時間割どおり（週5コマ、予定済みのコマは除く）で ＋12時間/);
  const cardNames = Array.from(html.matchAll(/hours-card-name"><i[^>]*><\/i>([^<]+)</g), (m) => m[1]);
  assert.deepEqual(cardNames.slice(0, 2), ["算数", "国語"], "不足している算数が国語より上");
});

test("make next week previews timetable, annual unit candidates and events without overwriting input", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 2, visible: { p1: true, p2: true } },
    timetable: { 1: { 1: "算数", 2: "国語" }, 2: { 1: "算数" } },
    annualUnits: {
      "算数": [{ name: "割合", month: 12 }, { name: "比例と反比例", month: 11 }],
      "国語": [{ name: "鳥獣戯画を読む", month: 1 }]
    },
    cells: {
      // 来週（12/28の週）月曜1時間目は入力済み → 上書きしない
      "2026-12-28": { p1: { subject: "理科", unit: "てこのはたらき" } },
      // 火曜1時間目は単元名だけ入力済み → 教科は入っても単元名は上書きしない
      "2026-12-29": { p1: { subject: "", unit: "自分で入れた単元" } }
    },
    calendar: { annual: [
      { id: "new-year", startDate: "2027-01-01", endDate: "2027-01-01", kind: "holiday", name: "元日" },
      { id: "event", startDate: "2026-12-30", endDate: "2026-12-30", kind: "event", name: "大掃除" }
    ] }
  });

  const preview = plan.buildNextWeekPlan(state);
  assert.equal(preview.weekStart, "2026-12-28");
  assert.equal(state.meta.weekStart, "2026-12-21", "下見では元の週を変えない");
  // 時間割の反映先: 月2(国語)・火1(算数)。月1は入力済みで対象外
  assert.equal(preview.timetableTargets.length, 2);
  // 単元候補: 月2 国語（1月の目安）、火1は単元入力済みで候補なし
  assert.equal(preview.unitCandidates.length, 1);
  assert.equal(preview.unitCandidates[0].subject, "国語");
  assert.equal(preview.unitCandidates[0].unit, "鳥獣戯画を読む");
  assert.deepEqual(Array.from(preview.events, (entry) => entry.name), ["大掃除", "元日"]);

  const applied = plan.applyNextWeekPlan(state, { timetable: true, units: true });
  assert.equal(state.meta.weekStart, "2026-12-28");
  assert.equal(applied.timetableApplied, 2);
  assert.equal(applied.unitsApplied, 1);
  assert.equal(plan.getCell(state, "2026-12-28", "p1").subject, "理科", "入力済みは上書きしない");
  assert.equal(plan.getCell(state, "2026-12-28", "p1").unit, "てこのはたらき");
  assert.equal(plan.getCell(state, "2026-12-28", "p2").subject, "国語");
  assert.equal(plan.getCell(state, "2026-12-28", "p2").unit, "鳥獣戯画を読む");
  assert.equal(plan.getCell(state, "2026-12-29", "p1").subject, "算数");
  assert.equal(plan.getCell(state, "2026-12-29", "p1").unit, "自分で入れた単元", "単元名は上書きしない");

  // 画面の配線（順番に確認する）
  const editor = readScripts("js/editor/");
  assert.match(editor, /1\/3 時間割の反映/);
  assert.match(editor, /2\/3 年間単元の候補/);
  assert.match(editor, /3\/3 行事の確認/);
  assert.match(read("js/render.js"), /id="makeNextWeek"/);
});

test("print check lists empty subjects and units, and long weeks with 8 periods stay intact", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const render = context.WEEKLY_RENDER;

  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      "2026-12-21": {
        p1: { subject: "算数", unit: "" },
        p2: { subject: "", unit: "" }
      },
      "2026-12-22": {
        p1: { subject: "国語", unit: "物語文" },
        p2: { subject: "体育", status: "absent", absent: true, originalSubject: "体育" }
      }
    }
  });
  const warnings = plan.collectPrintWarnings(state);
  assert.equal(warnings.length, 2, "欠課は数えない");
  assert.deepEqual(Array.from(warnings, (w) => w.kind), ["unit", "subject"]);
  assert.match(warnings[0].label, /12\/21（月） 1時間目（算数）/);

  // 印刷ボタンは確認を出してから印刷する（そのまま印刷もできる）
  const app = read("js/app.js");
  assert.match(app, /function requestPrint\(\)/);
  assert.match(app, /印刷前の確認/);
  assert.match(app, /このまま印刷しますか？/);
  assert.match(app, /addEventListener\("click", requestPrint\)/);

  // 長いお知らせ＋8時間目まで入れた週：A4縦・横とも縮小の下限で止まり、内容は切らない
  for (const orientation of ["portrait", "landscape"]) {
    const longCells = {};
    for (const dateKey of ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]) {
      longCells[dateKey] = {
        event: { text: "とても長い行事予定の説明文です。".repeat(4) },
        items: { text: "持ち物がたくさんあります。".repeat(4) }
      };
      for (let period = 1; period <= 8; period += 1) {
        longCells[dateKey]["p" + period] = {
          subject: "算数", unit: "とても長い単元名の説明がここに入ります。".repeat(2)
        };
      }
    }
    const longState = plan.normalizeState({
      meta: { weekStart: "2026-12-21", notices: { "2026-12-21": "長いお知らせです。".repeat(40) } },
      settings: { printOrientation: orientation, periodCount: 8 },
      cells: longCells
    });
    longState.settings.visible.p7 = true;
    longState.settings.visible.p8 = true;
    const scale = render.printScaleForState(longState);
    assert.ok(scale >= 0.78, orientation + " 縮小の下限を下回らない（文字を潰さない）");
    assert.ok(Number.isFinite(render.estimatePrintHeightMm(longState)));
    assert.equal(plan.collectPrintWarnings(longState).length, 0);
  }
  // 収まらない場合は行の境目で次ページへ流れるCSS（内容を切らない）
  const css = readBaseCss();
  assert.match(css, /\.print-sheet\s*\{[^}]*max-height:\s*none\s*!important/s);
  assert.match(css, /\.weekly-table tr\s*\{\s*break-inside:\s*avoid/s);
});

test("print layout does not carry the screen two-column grid into the page", () => {
  const workspaceCss = readWorkspaceCss();
  const printBlock = workspaceCss.slice(workspaceCss.indexOf("@media print"));
  assert.match(printBlock, /\.workspace\s*\{[^}]*display:\s*block/s,
    "横印刷でシートが左の列だけに寄らないよう、印刷では1列にする");
});

test("next-week unit candidates advance by entered hours, mid-week, ignoring absences", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  // 算数: 「割合」3時間 →「比例と反比例」2時間 →「拡大図と縮図」時数なし
  // それまでに割合を2コマ入力済み（欠課1コマは数えない）ので、
  // 来週は 割合(3コマ目) → 比例と反比例 ×2 → 拡大図と縮図 の順に切り替わる。
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3, 4, 5], periodCount: 1, visible: { p1: true } },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" }, 3: { 1: "算数" }, 4: { 1: "算数" }, 5: { 1: "算数" } },
    annualUnits: {
      "算数": [
        { name: "割合", month: 11, hours: 3 },
        { name: "比例と反比例", month: 12, hours: 2 },
        { name: "拡大図と縮図", month: 1 }
      ],
      "国語": [{ name: "鳥獣戯画を読む", month: 1 }]
    },
    cells: {
      "2026-12-14": { p1: { subject: "算数", unit: "割合" } },
      "2026-12-15": { p1: { subject: "算数", unit: "割合" } },
      // 欠課は数えない（数えると割合が3コマに達して最初から次へ進んでしまう）
      "2026-12-16": { p1: { subject: "算数", unit: "割合", status: "absent", absent: true, originalSubject: "算数" } },
      // 前年度の入力は数えない
      "2026-03-16": { p1: { subject: "算数", unit: "割合" } }
    }
  });
  const preview = plan.buildNextWeekPlan(state);
  assert.deepEqual(Array.from(preview.unitCandidates, (c) => c.unit),
    ["割合", "比例と反比例", "比例と反比例", "拡大図と縮図", "拡大図と縮図"],
    "hoursに達したら週の途中でも次の単元へ、hoursが無い単元は続きを出す");

  // すでに対象の週へ入力済みの単元も、その順番で数える
  const state2 = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2, 3], periodCount: 1, visible: { p1: true } },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" }, 3: { 1: "算数" } },
    annualUnits: {
      "算数": [{ name: "割合", month: 11, hours: 2 }, { name: "比例と反比例", month: 12, hours: 2 }]
    },
    cells: {
      "2026-12-14": { p1: { subject: "算数", unit: "割合" } },
      // 来週の月曜は入力済み（割合2コマ目）→ 火曜からは次の単元
      "2026-12-28": { p1: { subject: "算数", unit: "割合" } }
    }
  });
  const preview2 = plan.buildNextWeekPlan(state2);
  assert.deepEqual(Array.from(preview2.unitCandidates, (c) => c.dateKey + ":" + c.unit),
    ["2026-12-29:比例と反比例", "2026-12-30:比例と反比例"]);

  // 最後の単元まで終わっていたら候補は出さない（終わった単元を繰り返さない）
  const state3 = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2], periodCount: 1, visible: { p1: true } },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" } },
    annualUnits: { "算数": [{ name: "割合", month: 11, hours: 1 }] },
    cells: { "2026-12-14": { p1: { subject: "算数", unit: "割合" } } }
  });
  assert.equal(plan.buildNextWeekPlan(state3).unitCandidates.length, 0);
});

test("print check does not warn about no-lesson slots when the timetable is registered", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  // 月曜は1時間目だけ時間割に登録（2時間目は授業なし）、火曜は時間割未登録。
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1, 2], periodCount: 2, visible: { p1: true, p2: true } },
    timetable: { 1: { 1: "算数" } },
    cells: {
      // 月1: 時間割にあるのに入力なし → 警告する。月2: 授業がないコマ → 警告しない
      "2026-12-21": { p1: { subject: "", unit: "" }, p2: { subject: "", unit: "" } },
      // 火曜は時間割が無いので、空きコマは今までどおり知らせる
      "2026-12-22": { p1: { subject: "国語", unit: "物語文" }, p2: { subject: "", unit: "" } }
    }
  });
  const warnings = plan.collectPrintWarnings(state);
  assert.deepEqual(Array.from(warnings, (w) => w.dateKey + " " + w.rowId),
    ["2026-12-21 p1", "2026-12-22 p2"]);

  // 単元名だけ入っているコマは、時間割で空いていても知らせる
  const state2 = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { weekdays: [1], periodCount: 2, visible: { p1: true, p2: true } },
    timetable: { 1: { 1: "算数" } },
    cells: {
      "2026-12-21": {
        p1: { subject: "算数", unit: "割合" },
        p2: { subject: "", unit: "単元だけ入れた" }
      }
    }
  });
  assert.deepEqual(Array.from(plan.collectPrintWarnings(state2), (w) => w.kind), ["subject"]);
});

test("right panel collapses the setup guide and week check, with input fields first", () => {
  const context = makeContext();
  const panel = { dataset: { activePane: "input" }, innerHTML: "", querySelectorAll() { return []; } };
  const getElementById = context.document.getElementById.bind(context.document);
  context.document.getElementById = (id) => id === "editorPanel" ? panel : getElementById(id);
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/drive.js"), context, { filename: "js/drive.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });

  const state = context.WEEKLY_STATE.state;
  state.settings.setupGuideSeen = false;
  const dateKey = state.meta.weekStart;
  context.WEEKLY_RENDER.renderSidebar(state, { dateKey, rowId: "p1" });

  assert.match(panel.innerHTML, /<details class="setup-guide"/, "初回案内は折りたたみ");
  assert.doesNotMatch(panel.innerHTML, /<details class="setup-guide" open/, "初回案内は閉じた状態で出す");
  assert.match(panel.innerHTML, /<details class="dashboard-hero"/, "今週の確認は折りたたみ");
  assert.doesNotMatch(panel.innerHTML, /<details class="dashboard-hero" open/, "今週の確認は閉じた状態で出す");
  assert.ok(panel.innerHTML.indexOf('id="sideUnit"') < panel.innerHTML.indexOf("subject-quick-grid"),
    "単元名の入力欄が教科ボタンより先に見える");
  assert.ok(panel.innerHTML.indexOf('id="sideUnit"') < panel.innerHTML.indexOf('id="sideStatus"'),
    "単元名の入力欄がコマの状態より先に見える");
  assert.doesNotMatch(panel.innerHTML, /testHighlight/, "強調表示のボタンは置かない");
  assert.match(panel.innerHTML, /<details class="lesson-move-tool"/, "移動は折りたたみ");
});

test("subject stamp fills lesson cells repeatedly and view mode separates input from print preview", () => {
  const context = makeContext();
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  loadScripts(context, "js/editor/");
  context.CSS = { escape: (value) => value };

  const bar = {
    dataset: {}, innerHTML: "",
    classList: { toggle() {} },
    querySelectorAll() { return []; }
  };
  const panel = { dataset: {}, scrollTop: 0 };
  const cellEl = {
    dataset: { date: context.WEEKLY_STATE.state.meta.weekStart, rowId: "p1" },
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    querySelector() { return null; }
  };
  context.document.getElementById = (id) => {
    if (id === "subjectStampBar") return bar;
    if (id === "editorPanel") return panel;
    return null;
  };
  context.document.querySelector = (selector) => {
    if (selector === ".settings-panel") return panel;
    if (selector.startsWith(".plan-cell[data-date=")) return cellEl;
    return null;
  };
  context.document.querySelectorAll = () => [];
  context.WEEKLY_STATE.queueSave = () => {};
  context.WEEKLY_RENDER.renderPreview = () => {};
  context.WEEKLY_RENDER.renderSidebar = () => {};
  context.WEEKLY_RENDER.renderSummary = () => {};
  context.WEEKLY_RENDER.updatePrintLessonView = () => {};

  context.WEEKLY_EDITOR.bindEditorEvents();
  assert.equal((bar.innerHTML.match(/data-subject-stamp=/g) || []).length, 16, "6年では生活を除く16教科");
  assert.doesNotMatch(bar.innerHTML, /data-subject-stamp="生活"/);
  assert.equal(context.WEEKLY_EDITOR.getViewMode(), "input");

  const dateKey = context.WEEKLY_STATE.state.meta.weekStart;
  context.WEEKLY_EDITOR.setArmedSubjectStamp("算数");
  assert.equal(context.WEEKLY_EDITOR.stampSubjectToCell(dateKey, "p1"), true);
  assert.equal(context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p1").subject, "算数");
  assert.equal(context.WEEKLY_EDITOR.getArmedSubjectStamp(), "算数", "連続して押せるよう保持する");
  assert.equal(context.WEEKLY_EDITOR.stampSubjectToCell(dateKey, "event"), false, "授業以外のコマには入れない");

  // 欠課のコマに押すと通常に戻って教科が入る。単元名は消えない
  const absentCell = context.WEEKLY_PLAN.getCell(context.WEEKLY_STATE.state, dateKey, "p2");
  absentCell.unit = "割合";
  context.WEEKLY_PLAN.applyLessonSubjectChoice(absentCell, "__absent__");
  context.WEEKLY_RENDER.renderPreview = () => {};
  assert.equal(context.WEEKLY_EDITOR.stampSubjectToCell(dateKey, "p2"), true);
  assert.equal(absentCell.subject, "算数");
  assert.equal(absentCell.absent, false);
  assert.equal(absentCell.unit, "割合");

  // 印刷プレビューへ切り替えるとスタンプは解除される
  context.WEEKLY_EDITOR.setViewMode("print");
  assert.equal(context.WEEKLY_EDITOR.getViewMode(), "print");
  assert.equal(context.WEEKLY_EDITOR.getArmedSubjectStamp(), "");
  assert.equal(context.document.body.dataset.viewMode, "print");
  context.WEEKLY_EDITOR.setViewMode("input");
  assert.equal(context.document.body.dataset.viewMode, "input");

  // 画面の配線とCSS（入力は飾りなし・詰める、印刷プレビューは印刷の見た目）
  const html = read("index.html");
  assert.match(html, /data-view-mode-button="input"/);
  assert.match(html, /data-view-mode-button="print"/);
  assert.match(html, /id="subjectStampBar"/);
  assert.doesNotMatch(html, /Enterで次へ/, "入力画面の説明文は置かない");
  const css = readWorkspaceCss();
  assert.match(css, /body\[data-view-mode="input"\]:not\(\.share-view\) \.plan-decoration/);
  assert.match(css, /@media screen and \(max-height: 850px\)/);
  assert.match(css, /body\[data-view-mode="input"\]:not\(\.share-view\) \.row-lesson \.plan-cell \{\s*height: 59px;/);
  assert.match(css, /preview-panel:not\(:has\(\.empty-week-guide\)\) \.row-lesson \.plan-cell \{\s*height: 64px;/, "入力が始まった週はコマを緩める");
  assert.match(css, /body\[data-view-mode="input"\]:not\(\.share-view\) \.inline-subject \{[^}]*border-radius: 999px;/, "教科は帯ではなくピル");
  assert.match(css, /body\[data-view-mode="input"\]:not\(\.share-view\) \.notice-footer \{[^}]*margin-top: 18px;[^}]*border-radius: 14px;/, "お知らせは表と離れた別枠");
  assert.match(css, /body\[data-view-mode="print"\]:not\(\.share-view\) \.print-lesson \{\s*display: flex !important;/);
  assert.match(css, /@media print \{\s*\.subject-stamp-bar/);
  const editor = readScripts("js/editor/");
  assert.doesNotMatch(editor, /testHighlight/);
});

test("week copy reuses any saved week by category, without notes or absence marks", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    version: 7,
    meta: {
      weekStart: "2026-12-21",
      notices: { "2026-12-07": "古いお知らせ", "2026-12-21": "今週のお知らせ" }
    },
    settings: { weekdays: [1, 2], periodCount: 2, visible: { p1: true, p2: true } },
    cells: {
      // 2週前（任意週の再利用元）
      "2026-12-07": {
        event: { text: "行事はコピーしない" },
        morning: { text: "読書" },
        p1: { subject: "国語", unit: "漢字", note: "秘密のメモ", status: "transfer", originalSubject: "算数" },
        p2: { subject: "体育", unit: "跳び箱", note: "欠課の理由", status: "absent", absent: true, originalSubject: "体育" },
        items: { text: "体操着" },
        leaving: { time: "15:30" }
      },
      "2026-12-08": {
        p1: { subject: "算数", unit: "割合" },
        items: { text: "水筒" },
        leaving: { time: "14:40" }
      },
      // 前週（空に近い週は候補に出るが、2週前より新しい順で先に来る）
      "2026-12-14": { morning: { text: "学習" } },
      // 今週：月曜1時間目と持ち物は入力済み、火曜は祝日
      "2026-12-21": {
        p1: { subject: "理科", unit: "てこ" },
        items: { text: "絵の具セット" }
      }
    },
    calendar: { annual: [{ id: "holiday-copy-week", startDate: "2026-12-22", endDate: "2026-12-22", kind: "holiday", name: "祝日" }] }
  });

  // 候補は入力のある週だけ・新しい順・表示中の週は除く
  const weeks = plan.listCopyableWeeks(state);
  assert.deepEqual(Array.from(weeks, week => week.weekStart), ["2026-12-14", "2026-12-07"]);
  assert.equal(weeks[1].counts.lessons, 2, "欠課コマは数えない");
  assert.equal(weeks[1].counts.items, 2);
  assert.equal(weeks[1].counts.leaving, 2);
  assert.equal(weeks[1].counts.notice, 1);

  // 初期値（お知らせオフ・上書きなし）: 空いているところだけ
  const preview = plan.previewWeekCopy(state, "2026-12-07", {});
  assert.equal(preview.byCategory.lessons, 0, "入力済み・祝日・欠課元は対象外");
  assert.equal(preview.byCategory.life, 1, "朝だけ入る");
  assert.equal(preview.byCategory.items, 0, "入力済みの持ち物は上書きしない");
  assert.equal(preview.byCategory.leaving, 1);
  assert.equal(preview.byCategory.notice, 0, "お知らせは初期値オフ");
  assert.equal(preview.overwrites, 0);

  // お知らせと上書きを選んだ場合
  const full = plan.previewWeekCopy(state, "2026-12-07", { notice: true, overwrite: true });
  assert.equal(full.byCategory.lessons, 1, "振替元は実施教科で上書きできる");
  assert.equal(full.byCategory.items, 1);
  assert.equal(full.byCategory.notice, 1);
  assert.equal(full.overwrites, 3, "授業・持ち物・お知らせの3件が上書き");
  const applied = plan.copyWeek(state, "2026-12-07", { notice: true, overwrite: true });
  assert.equal(applied.total, full.total, "プレビューと実行の件数が一致する");
  const mondayP1 = plan.getCell(state, "2026-12-21", "p1");
  assert.equal(mondayP1.subject, "国語");
  assert.equal(mondayP1.unit, "漢字");
  assert.equal(mondayP1.note, "", "授業メモは複製しない");
  assert.equal(mondayP1.status, "normal", "振替の印は複製しない");
  assert.equal(plan.getCell(state, "2026-12-21", "morning").text, "読書");
  assert.equal(plan.getCell(state, "2026-12-21", "items").text, "体操着");
  assert.equal(plan.getCell(state, "2026-12-21", "leaving").time, "15:30");
  assert.equal(plan.getCell(state, "2026-12-21", "event").text, "", "行事予定は複製しない");
  assert.equal(plan.getCell(state, "2026-12-22", "p1").subject, "", "祝日には入れない");
  assert.equal(plan.getWeekNotice(state), "古いお知らせ");

  // 同じ週・不正な週からはコピーしない
  assert.equal(plan.previewWeekCopy(state, "2026-12-21", { notice: true, overwrite: true }).total, 0);
  assert.equal(plan.previewWeekCopy(state, "not-a-date", {}).total, 0);

  // 画面の配線
  const html = read("index.html");
  const editor = readScripts("js/editor/");
  const render = read("js/render.js");
  assert.match(html, /id="copyWeekModal"/);
  assert.match(html, /id="copyWeekApply"/);
  assert.match(editor, /listCopyableWeeks/);
  assert.match(editor, /ensureAutoBackup\("週のコピーの前"\)/, "実行前に控えを残す");
  assert.match(editor, /notice: false, overwrite: false/, "初期値は安全側");
  assert.match(render, /前の週からコピー/);
});


test("annual units import accepts per-period lesson contents and keeps old format readable", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;

  const withContents = plan.validateAnnualUnits({
    "教科": "算数",
    "単元": [
      { "単元名": "比例と反比例", "目安の月": 11, "時数": 4,
        "学習内容": ["比例の関係を調べる", "比例の式を立てる", "", "比例のグラフをかく"] },
      { "単元名": "拡大図と縮図", "目安の月": 12, "時数": 10 }
    ]
  });
  assert.equal(withContents.errors.length, 0);
  assert.deepEqual(
    JSON.parse(JSON.stringify(withContents.plan.subjects[0].units[0].contents)),
    ["比例の関係を調べる", "比例の式を立てる", "", "比例のグラフをかく"]);

  // 旧形式（学習内容なし）もそのまま読める
  const legacy = plan.validateAnnualUnits({
    "教科": "算数",
    "単元": [{ "単元名": "比例と反比例", "目安の月": 11, "時数": 16 }]
  });
  assert.equal(legacy.errors.length, 0);
  assert.equal(legacy.plan.subjects[0].units[0].contents, undefined);

  // 壊れた学習内容はエラー一覧に出て、何も反映しない前提になる
  const broken = plan.validateAnnualUnits({
    "教科": "算数",
    "単元": [{ "単元名": "比例", "目安の月": 11, "学習内容": "文字列はだめ" }]
  });
  assert.ok(broken.errors.some((error) => error.includes("「学習内容」は1時間ごとの内容を並べた")));
  const brokenItem = plan.validateAnnualUnits({
    "教科": "算数",
    "単元": [{ "単元名": "比例", "目安の月": 11, "学習内容": [123] }]
  });
  assert.ok(brokenItem.errors.some((error) => error.includes("200文字以内の文字列")));

  // 保存データの正規化でも学習内容が残り、末尾の空要素は落とす
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    annualUnits: { "算数": [{ name: "比例", month: 11, hours: 4, contents: ["a", "", "c", "", ""] }] }
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(state.annualUnits["算数"][0].contents)), ["a", "", "c"]);

  const prompt = plan.buildAnnualUnitsPrompt(state);
  assert.ok(prompt.includes("「学習内容」：1時間ごとの学習内容"));
  assert.ok(prompt.includes("推測で足さないで"));
  assert.ok(JSON.stringify(plan.buildAnnualUnitsExample()).includes("学習内容"));
});

test("lesson contents fill automatically from annual units by period", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { periodCount: 6 },
    annualUnits: {
      "算数": [
        { name: "比例と反比例", month: 12, hours: 3,
          contents: ["比例の関係を調べる", "比例の式を立てる", "比例のグラフをかく"] },
        { name: "拡大図と縮図", month: 12, hours: 2, contents: ["拡大図をかく", "縮図をかく"] }
      ]
    },
    cells: {
      // 前週に1コマ入力済みなので、候補は2時間目から始まる
      "2026-12-14": { p1: { subject: "算数", unit: "比例と反比例" } },
      "2026-12-21": { p1: { subject: "算数", unit: "" }, p2: { subject: "算数", unit: "" } },
      "2026-12-22": { p1: { subject: "算数", unit: "" } }
    }
  });

  const candidates = plan.collectAnnualUnitCandidatesForWeek(state);
  assert.deepEqual(
    JSON.parse(JSON.stringify(candidates.map((c) => [c.unit, c.periodIndex, c.content]))),
    [
      ["比例と反比例", 2, "比例の式を立てる"],
      ["比例と反比例", 3, "比例のグラフをかく"],
      ["拡大図と縮図", 1, "拡大図をかく"]
    ]);

  // 単元名を入れたコマへ学習内容と進み具合が入る。書き換えても年間単元側は変わらない
  const cell = plan.getCell(state, "2026-12-21", "p1");
  cell.unit = "比例と反比例";
  const applied = plan.applyAnnualUnitToCell(state, "2026-12-21", "p1", { replaceContent: true });
  assert.equal(applied.periodIndex, 2);
  assert.equal(cell.content, "比例の式を立てる");
  assert.equal(cell.unitPeriod, 2);
  assert.equal(cell.unitTotal, 3);
  cell.content = "先生が書き換えた内容";
  assert.equal(state.annualUnits["算数"][0].contents[1], "比例の式を立てる");

  // 一括で入れると時間目の順に学習内容が割り当たる
  const bulkState = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    annualUnits: {
      "算数": [{ name: "比例と反比例", month: 12, hours: 3,
        contents: ["1時間目", "2時間目", "3時間目"] }]
    },
    cells: {
      "2026-12-21": { p1: { subject: "算数", unit: "" }, p2: { subject: "算数", unit: "" } },
      "2026-12-22": { p1: { subject: "算数", unit: "" } }
    }
  });
  const assigned = plan.assignAnnualUnitToCells(bulkState, "算数", "比例と反比例", [
    { dateKey: "2026-12-21", rowId: "p1" },
    { dateKey: "2026-12-21", rowId: "p2" },
    { dateKey: "2026-12-22", rowId: "p1" }
  ]);
  assert.equal(assigned, 3);
  assert.equal(plan.getCell(bulkState, "2026-12-21", "p2").content, "2時間目");
  assert.equal(plan.getCell(bulkState, "2026-12-22", "p1").unitPeriod, 3);

  // 来週を作ると学習内容も入る
  const nextState = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { periodCount: 6 },
    timetable: { 1: { 1: "算数" }, 2: { 1: "算数" } },
    annualUnits: {
      "算数": [{ name: "比例と反比例", month: 12, hours: 3,
        contents: ["比例の関係を調べる", "比例の式を立てる", "比例のグラフをかく"] }]
    },
    cells: {}
  });
  const result = plan.applyNextWeekPlan(nextState, { timetable: true, units: true });
  assert.equal(result.unitsApplied, 2);
  assert.equal(plan.getCell(nextState, "2026-12-28", "p1").content, "比例の関係を調べる");
  assert.equal(plan.getCell(nextState, "2026-12-29", "p1").content, "比例の式を立てる");
  assert.equal(plan.getCell(nextState, "2026-12-29", "p1").unitPeriod, 2);
});

test("unit progress labels count entered cells, skip absences, and fall back to stored period", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    annualUnits: {
      "算数": [
        { name: "比例と反比例", month: 12, hours: 3, contents: ["a", "b", "c"] },
        { name: "場合の数", month: 1 }
      ]
    },
    cells: {
      "2026-12-14": { p1: { subject: "算数", unit: "比例と反比例" } },
      "2026-12-21": {
        p1: { subject: "算数", unit: "比例と反比例" },
        p2: { subject: "算数", unit: "比例と反比例", status: "absent", absent: true },
        p3: { subject: "算数", unit: "比例と反比例" },
        p4: { subject: "算数", unit: "場合の数" },
        p5: { subject: "国語", unit: "漢字", unitPeriod: 5, unitTotal: 0 }
      }
    }
  });

  const map = plan.unitProgressMapForWeek(state);
  assert.equal(map["2026-12-21|p1"].label, "2/3");
  assert.equal(map["2026-12-21|p2"], undefined, "欠課は数えない・出さない");
  assert.equal(map["2026-12-21|p3"].label, "3/3");
  assert.equal(map["2026-12-21|p4"].label, "1時間目", "時数が無ければ何時間目かだけ");
  assert.equal(map["2026-12-21|p5"].label, "5時間目", "年間単元が無い共有表示では残した値を使う");
  assert.equal(plan.unitProgressForCell(state, "2026-12-21", "p3").index, 3);
});

test("confirmed unit progress shifts candidates and is cleared on year reset", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { periodCount: 6 },
    annualUnits: {
      "算数": [
        { name: "比例と反比例", month: 11, hours: 3, contents: ["a", "b", "c"] },
        { name: "拡大図と縮図", month: 12, hours: 2, contents: ["d", "e"] }
      ]
    },
    // 入力を始める前に「比例と反比例」の2時間目まで進んでいた
    unitProgress: { "算数": { unitName: "比例と反比例", month: 11, doneCount: 2 } },
    cells: {
      "2026-12-21": { p1: { subject: "算数", unit: "" }, p2: { subject: "算数", unit: "" } }
    }
  });

  const candidates = plan.collectAnnualUnitCandidatesForWeek(state);
  assert.deepEqual(
    JSON.parse(JSON.stringify(candidates.map((c) => [c.unit, c.periodIndex, c.content]))),
    [["比例と反比例", 3, "c"], ["拡大図と縮図", 1, "d"]],
    "確定分に実入力を足して続きを決める");

  const info = plan.nextAnnualUnitInfo(state, "算数");
  assert.equal(info.unitName, "比例と反比例");
  assert.equal(info.periodIndex, 3);

  const entered = plan.enteredUnitSummary(state, "算数");
  assert.equal(entered.total, 0);

  // 壊れた進捗確定は落とし、年度更新と教科削除で消える
  const damaged = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    unitProgress: { "算数": { unitName: "", doneCount: 3 }, "国語": { unitName: "漢字", doneCount: -2 } }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(damaged.unitProgress)),
    { "国語": { unitName: "漢字", month: 0, doneCount: 0 } });

  const nextYear = plan.buildNewSchoolYearState(state);
  assert.deepEqual(JSON.parse(JSON.stringify(nextYear.unitProgress)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(nextYear.annualUnits)), {});

  plan.removeAnnualUnitsSubject(state, "算数");
  assert.deepEqual(JSON.parse(JSON.stringify(state.unitProgress)), {});
});

test("undo and redo cover edits and big operations, ignore week navigation, and reset on other-tab save", () => {
  const context = makeContext();
  const timers = [];
  context.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  context.clearTimeout = () => {};
  const flushTimers = () => { timers.splice(0).forEach((fn) => fn()); };
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  const plan = context.WEEKLY_PLAN;
  const weeklyState = context.WEEKLY_STATE;
  const dateKey = weeklyState.state.meta.weekStart;

  assert.equal(weeklyState.historyStatus().canUndo, false);

  // 連続入力はまとめて1手になる
  plan.getCell(weeklyState.state, dateKey, "p1").unit = "比";
  weeklyState.queueSave();
  plan.getCell(weeklyState.state, dateKey, "p1").unit = "比例";
  weeklyState.queueSave();
  flushTimers();
  assert.equal(weeklyState.historyStatus().undoCount, 1);
  assert.equal(weeklyState.undoHistory(), true);
  assert.equal(plan.getCell(weeklyState.state, dateKey, "p1").unit, "");
  assert.equal(weeklyState.redoHistory(), true);
  assert.equal(plan.getCell(weeklyState.state, dateKey, "p1").unit, "比例");

  // 大きな操作（週を空にする相当）も1手で戻る
  flushTimers();
  weeklyState.state.cells[dateKey] = {};
  weeklyState.queueSave();
  flushTimers();
  assert.equal(weeklyState.undoHistory(), true);
  assert.equal(plan.getCell(weeklyState.state, dateKey, "p1").unit, "比例");

  // 週の移動だけでは履歴に積まない
  const undoCountBeforeNav = weeklyState.historyStatus().undoCount;
  weeklyState.shiftWeek(1);
  flushTimers();
  assert.equal(weeklyState.historyStatus().undoCount, undoCountBeforeNav);

  // 別タブの保存を取り込んだら履歴を捨て、相手の入力を消さない
  const otherTab = JSON.parse(JSON.stringify(weeklyState.state));
  otherTab.meta.schoolName = "別タブの学校";
  const storageHandlers = context.__listeners.storage || [];
  assert.equal(storageHandlers.length, 1);
  storageHandlers[0]({
    key: "tt-sensei-weekly-plan-v2",
    newValue: JSON.stringify(otherTab)
  });
  assert.equal(weeklyState.state.meta.schoolName, "別タブの学校");
  assert.equal(weeklyState.historyStatus().canUndo, false);
  assert.equal(weeklyState.undoHistory(), false);
  assert.equal(weeklyState.state.meta.schoolName, "別タブの学校");
});

test("shared URL carries lesson contents and progress but not notes or unit progress settings", () => {
  const context = makeContext();
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/share.js"), context, { filename: "js/share.js" });
  const plan = context.WEEKLY_PLAN;
  const state = context.WEEKLY_STATE.state;
  state.meta.weekStart = "2026-12-21";
  state.annualUnits = {
    "算数": [{ name: "比例と反比例", month: 12, hours: 3, contents: ["a", "b", "c"] }]
  };
  state.unitProgress = { "算数": { unitName: "比例と反比例", month: 12, doneCount: 1 } };
  state.cells["2026-12-21"] = {
    p1: { kind: "lesson", subject: "算数", unit: "比例と反比例",
      content: "比例の式を立てる", note: "先生用メモ", absent: false, status: "normal" }
  };

  const url = context.WEEKLY_SHARE.createShareURL();
  const encoded = new URL(url).hash.replace("#share-view=", "");
  const payload = JSON.parse(Buffer.from(
    encoded.replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8"));
  const sharedCell = payload.cells["2026-12-21"].p1;
  assert.equal(sharedCell.content, "比例の式を立てる", "学習内容は共有する");
  assert.equal(sharedCell.note, undefined, "授業メモは共有しない");
  assert.equal(sharedCell.unitPeriod, 2, "確定分1＋実入力1で2時間目");
  assert.equal(sharedCell.unitTotal, 3);
  assert.equal(payload.unitProgress, undefined, "進捗確定の設定は共有しない");
  assert.equal(payload.annualUnits, undefined, "年間単元は共有しない");
});

test("help popovers, history buttons and print toggles are wired", () => {
  const index = read("index.html");
  const editor = readScripts("js/editor/");
  const render = read("js/render.js");
  const app = read("js/app.js");
  const styles = readBaseCss();

  assert.match(index, /id="undoButton"/);
  assert.match(index, /id="redoButton"/);
  assert.match(index, /id="helpPopover"/);
  assert.match(editor, /const HELP_TOPICS/);
  for (const topic of ["nextWeek", "bulkUnit", "hours", "dayType", "aiInput",
      "annualUnits", "unitProgress", "dataBackup", "undo"]) {
    assert.ok(editor.includes(topic + ": {"), topic + " の説明がある");
  }
  assert.match(editor, /data-help-topic/);
  assert.match(render, /helpButton\("annualUnits"/);
  assert.match(render, /data-unit-progress-save/);
  assert.match(render, /id="sideContent"/);
  assert.match(render, /name="showLessonContentInPrint"/);
  assert.match(render, /name="showUnitProgressInPrint"/);
  assert.match(app, /weekly-plan:history/);
  assert.match(styles, /\.inline-lesson-meta \.unit-progress/);
  assert.match(styles, /\.print-sheet\.hide-lesson-content \.print-content/);
  assert.match(styles, /\.help-popover-head strong/);
});

test("print height estimate accounts for long lesson contents and display toggles", () => {
  const context = makeContext();
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const plan = context.WEEKLY_PLAN;
  const render = context.WEEKLY_RENDER;
  const base = {
    meta: { weekStart: "2026-12-21" },
    settings: { periodCount: 6 },
    cells: {
      "2026-12-21": { p1: { subject: "算数", unit: "比例と反比例", content: "短い内容" } }
    }
  };
  const shortState = plan.normalizeState(JSON.parse(JSON.stringify(base)));
  const longState = plan.normalizeState(JSON.parse(JSON.stringify(base)));
  plan.getCell(longState, "2026-12-21", "p1").content =
    "とても長い学習内容です。".repeat(12);
  assert.ok(render.estimatePrintHeightMm(longState) >
    render.estimatePrintHeightMm(shortState));

  const hiddenState = plan.normalizeState(JSON.parse(JSON.stringify(base)));
  plan.getCell(hiddenState, "2026-12-21", "p1").content =
    "とても長い学習内容です。".repeat(12);
  hiddenState.settings.showLessonContentInPrint = false;
  hiddenState.settings.showUnitProgressInPrint = false;
  assert.ok(render.estimatePrintHeightMm(hiddenState) <
    render.estimatePrintHeightMm(longState));
});


test("right-panel unit and content dropdowns link annual units, past units and free text", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const state = plan.normalizeState({
    meta: { weekStart: "2026-12-21" },
    settings: { periodCount: 6, setupGuideSeen: true },
    annualUnits: {
      "算数": [
        { name: "比例と反比例", month: 12, hours: 3,
          contents: ["比例の関係を調べる", "比例の式を立てる", "比例のグラフをかく"] },
        { name: "拡大図と縮図", month: 1, hours: 2 }
      ],
      "国語": [{ name: "漢字の広場", month: 12, hours: 3 }]
    },
    unitProgress: { "算数": { unitName: "比例と反比例", month: 12, doneCount: 1 } },
    cells: {
      "2026-12-14": {
        p1: { subject: "算数", unit: "割合" },
        p2: { subject: "国語", unit: "物語" }
      },
      "2026-12-21": {
        p1: { subject: "算数", unit: "比例と反比例", content: "比例の式を立てる", unitPeriod: 2, unitTotal: 3 },
        p2: { subject: "算数", unit: "", content: "" },
        p3: { subject: "国語", unit: "漢字の広場", content: "手で入れた内容" }
      }
    }
  });

  const cell = plan.getCell(state, "2026-12-21", "p1");
  const options = plan.lessonDetailSelectOptions(state, cell);
  assert.deepEqual(
    JSON.parse(JSON.stringify(options.unitOptions.map((option) => [option.value, option.source, option.selected]))),
    [
      ["比例と反比例", "annual", true],
      ["拡大図と縮図", "annual", false],
      ["割合", "past", false]
    ],
    "年間単元の後ろに同じ教科の過去単元だけが出る");
  assert.match(options.unitOptions[0].label, /12月・全3時間・確定1・入力1/);
  assert.deepEqual(
    JSON.parse(JSON.stringify(options.contentOptions.map((option) => [option.value, option.label, option.selected]))),
    [
      ["1", "1時間目：比例の関係を調べる", false],
      ["2", "2時間目：比例の式を立てる", true],
      ["3", "3時間目：比例のグラフをかく", false]
    ]);

  // 学習内容をプルダウンで選び直せる。書き換えた内容は入力中として残る。
  const reselected = plan.applyLessonContentChoice(state, "2026-12-21", "p1", "3");
  assert.equal(reselected.content, "比例のグラフをかく");
  assert.equal(cell.content, "比例のグラフをかく");
  assert.equal(cell.unitPeriod, 3);
  cell.content = "先生が書き換えた内容";
  const customContent = plan.lessonDetailSelectOptions(state, cell);
  assert.equal(customContent.contentOptions[0].value, "__custom__");
  assert.equal(customContent.contentOptions[0].selected, true);

  // 単元を変えると学習内容が連動し、年間単元に無い単元では古い内容を残さない。
  const target = plan.getCell(state, "2026-12-21", "p2");
  plan.applyLessonUnitChoice(state, "2026-12-21", "p2", "比例と反比例", "");
  assert.equal(target.content, "比例のグラフをかく", "確定1＋入力済み1の次は3時間目");
  assert.equal(target.unitPeriod, 3);
  plan.applyLessonUnitChoice(state, "2026-12-21", "p2", "割合", "比例と反比例");
  assert.equal(target.unit, "割合");
  assert.equal(target.content, "", "ずれた学習内容を残さない");
  target.content = "割合の手入力";
  plan.applyLessonUnitChoice(state, "2026-12-21", "p2", "割合", "割合");
  assert.equal(target.content, "割合の手入力", "同じ単元名のままなら手入力を守る");
  plan.applyLessonUnitChoice(state, "2026-12-21", "p2", "", "割合");
  assert.equal(target.content, "");

  // 教科を変えると候補も切り替わり、学習内容リストが無い単元はその旨が分かる。
  const japanese = plan.getCell(state, "2026-12-21", "p3");
  const japaneseOptions = plan.lessonDetailSelectOptions(state, japanese);
  assert.deepEqual(
    JSON.parse(JSON.stringify(japaneseOptions.unitOptions.map((option) => option.value))),
    ["漢字の広場", "物語"]);
  const switchedOptions = plan.lessonDetailSelectOptions(state,
    { subject: "国語", unit: "比例と反比例", content: "比例のグラフをかく" },
    { dateKey: "2026-12-21", rowId: "p1" });
  assert.equal(switchedOptions.unitOptions[0].source, "current",
    "教科変更直後の単元は過去の入力ではなく入力中として出す");
  assert.equal(japaneseOptions.hasContents, false);
  assert.deepEqual(JSON.parse(JSON.stringify(japaneseOptions.contentOptions)), []);

  // 右パネルにはプルダウンと自由入力欄が並び、欠課では編集部品が止まる。
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/drive.js"), context, { filename: "js/drive.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  const panel = { dataset: { activePane: "input" }, innerHTML: "", querySelector() { return null; }, querySelectorAll() { return []; } };
  const getElementById = context.document.getElementById.bind(context.document);
  context.document.getElementById = (id) => id === "editorPanel" ? panel : getElementById(id);
  context.WEEKLY_RENDER.renderSidebar(state, { dateKey: "2026-12-21", rowId: "p1" });
  assert.ok(panel.innerHTML.indexOf('id="sideUnitSelect"') < panel.innerHTML.indexOf('id="sideUnit"'));
  assert.ok(panel.innerHTML.indexOf('id="sideContentSelect"') < panel.innerHTML.indexOf('id="sideContent"'));
  assert.match(panel.innerHTML, /比例と反比例（12月・全3時間/);
  assert.match(panel.innerHTML, /3時間目：比例のグラフをかく/);
  assert.match(panel.innerHTML, /直接入力もできます/);
  assert.match(panel.innerHTML, /直接入力・書き換えもできます/);

  context.WEEKLY_RENDER.renderSidebar(state, { dateKey: "2026-12-21", rowId: "p3" });
  assert.match(panel.innerHTML, /id="sideContentSelect"[^>]* disabled/);
  assert.match(panel.innerHTML, /この単元に学習内容リストがありません。下の欄へ直接入力できます。/);

  plan.applyLessonSubjectChoice(cell, "__absent__");
  context.WEEKLY_RENDER.renderSidebar(state, { dateKey: "2026-12-21", rowId: "p1" });
  assert.match(panel.innerHTML, /id="sideUnitSelect"[^>]* disabled/);
  assert.match(panel.innerHTML, /id="sideContentSelect"[^>]* disabled/);

  const editor = readScripts("js/editor/");
  const styles = readBaseCss();
  assert.match(editor, /target\.id === "sideUnitSelect"/);
  assert.match(editor, /target\.id === "sideContentSelect"/);
  assert.match(editor, /syncSideDetailSelects\(\)/);
  assert.match(styles, /body\.share-view \.settings-panel/);
});

test("layout budget keeps period 6 inside 1366x768 in input mode", () => {
  // 実ブラウザ実測は tests/layout-check.mjs（CIでも実行）。
  // ここではCSSの高さ予算ブロックの値から検算し、実測とずれる変更を止める。
  const css = read("css/workspace.css");
  const budget = css.slice(css.lastIndexOf("高さ予算"));
  const px = (pattern, label) => {
    const match = budget.match(pattern);
    assert.ok(match, label + " が高さ予算ブロックにありません");
    return Number(match[1]);
  };
  // ヘッダーの操作群が2行に折り返すと約40px増えて予算を超える
  assert.match(budget, /\.header-actions \{[^}]*grid-template-columns: auto auto auto auto;/);
  assert.match(budget, /\.action-group-label \{\s*display: none;/);
  const date = px(/\.date-head \{\s*height: (\d+)px;/, "日付行");
  const event = px(/\.row-event \.plan-cell \{\s*height: (\d+)px;/, "行事行");
  const small = px(/\.row-morning \.plan-cell,[\s\S]*?height: (\d+)px;/, "朝・中休み・昼の行");
  const lesson = px(/\.row-lesson \.plan-cell \{\s*height: (\d+)px;/, "授業コマ（空週）");
  const lessonFilled = px(/preview-panel:not\(:has\(\.empty-week-guide\)\) \.row-lesson \.plan-cell \{\s*height: (\d+)px;/, "授業コマ（入力済み週）");
  // 行事・朝の行は中身（2行のラベル・入力欄）で実測32px・27pxまで伸びる
  const rowsEmpty = date + 32 + 27 + lesson * 6 + small + small * 2;
  const rowsFilled = date + 32 + 27 + lessonFilled * 6 + small + small * 2;
  // 表の上端の実測値（2026-12-26、1366×768、空週235px・入力済み週196px）
  assert.ok(235 + rowsEmpty <= 768, "空週で6校時下端が768pxを超えます: " + (235 + rowsEmpty));
  assert.ok(196 + rowsFilled <= 768, "入力済み週で6校時下端が768pxを超えます: " + (196 + rowsFilled));
  // 学習内容入りのコマの中身（教科＋単元＋学習内容）がコマ高さに収まること
  const subject = px(/\.inline-subject \{\s*height: (\d+)px;/, "教科欄");
  const unit = px(/\.inline-unit \{\s*height: (\d+)px;/, "単元欄");
  const meta = px(/\.inline-lesson-meta \{\s*min-height: (\d+)px;/, "学習内容の行");
  assert.ok(subject + unit + meta + 10 <= lessonFilled, "学習内容入りのコマの中身がはみ出します");

  // 実機の表示領域650px向けの、もう一段の予算（max-height: 700px）
  const compact = css.slice(css.lastIndexOf("実機の表示領域"));
  assert.match(compact, /@media screen and \(max-height: 700px\)/);
  assert.match(compact, /\.plan-heading \{\s*display: none;/);
  const px650 = (pattern, label) => {
    const match = compact.match(pattern);
    assert.ok(match, label + " が650px予算ブロックにありません");
    return Number(match[1]);
  };
  const lesson650 = px650(/\.row-lesson \.plan-cell \{\s*height: (\d+)px;/, "授業コマ（650px・空週）");
  const lessonFilled650 = px650(/preview-panel:not\(:has\(\.empty-week-guide\)\) \.row-lesson \.plan-cell \{\s*height: (\d+)px;/, "授業コマ（650px・入力済み週）");
  assert.ok(lesson650 < lesson && lessonFilled650 < lessonFilled, "650pxではコマを一段低くします");
  // 実測（2026-12-26、1366×650）: 空週646px・入力済み週636px。
  // 行の高さが増えたら実測も超えるので、予算値そのものを上限で止める。
  assert.ok(lesson650 <= 48 && lessonFilled650 <= 51, "650pxのコマ高さ予算を超えています");
});

test("subjects are filtered by grade, adjustable in settings, and entered subjects stay", () => {
  const context = makeContext();
  const plan = context.WEEKLY_PLAN;
  const ids = (state, extra) => plan.visibleSubjects(state, extra).map((s) => s.id);

  const grade6 = plan.normalizeState({ meta: { gradeClass: "6-1" } });
  assert.ok(!ids(grade6).includes("生活"), "6年に生活は出ない");
  assert.ok(ids(grade6).includes("家庭") && ids(grade6).includes("委員会"));

  const grade2 = plan.normalizeState({ meta: { gradeClass: "2年1組" } });
  assert.ok(ids(grade2).includes("生活"));
  for (const hidden of ["社会", "理科", "家庭", "外国語", "総合", "委員会", "クラブ"]) {
    assert.ok(!ids(grade2).includes(hidden), "2年に" + hidden + "は出ない");
  }

  const grade3 = plan.normalizeState({ meta: { gradeClass: "3-2" } });
  assert.ok(ids(grade3).includes("理科") && ids(grade3).includes("外国語") && ids(grade3).includes("総合"));
  assert.ok(!ids(grade3).includes("家庭") && !ids(grade3).includes("委員会") && !ids(grade3).includes("生活"));

  const unknown = plan.normalizeState({ meta: { gradeClass: "" } });
  assert.equal(ids(unknown).length, plan.SUBJECTS.length, "学年未設定は全教科");

  // 設定で調整できる（上書きが標準構成より優先される）
  const adjusted = plan.normalizeState({
    meta: { gradeClass: "6-1" },
    settings: { subjectVisibility: { "生活": true, "家庭": false } }
  });
  assert.ok(ids(adjusted).includes("生活"));
  assert.ok(!ids(adjusted).includes("家庭"));

  // 入力済みの教科は、絞り込みでも選択肢に残る
  const entered = plan.normalizeState({ meta: { gradeClass: "6-1" } });
  const dateKey = Object.keys(entered.cells)[0];
  entered.cells[dateKey].p1 = plan.createLessonCell("生活", "あさがお");
  assert.ok(ids(entered).includes("生活"), "入力済みの生活は残る");
  assert.ok(ids(grade6, ["生活"]).includes("生活"), "指定した教科は残る");

  // 旧データ（subjectVisibilityなし）はデフォルトで読める
  const legacy = plan.normalizeState(JSON.parse(JSON.stringify(grade6)));
  assert.equal(Object.keys(legacy.settings.subjectVisibility).length, 0);

  // 設定画面と配線
  const render = read("js/render.js");
  assert.match(render, /data-subject-visible/);
  assert.match(render, /表示する教科/);
  const editor = readScripts("js/editor/");
  assert.match(editor, /data-subject-visible|dataset\.subjectVisible/);
  assert.match(editor, /subjectVisibilityReset/);
});
