const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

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
    addEventListener() {},
    dispatchEvent() {},
    alert() {},
    confirm() { return true; },
    setTimeout,
    clearTimeout,
    __values: values,
    __writes: writes,
    __classes: classes,
    __saveStatus: saveStatus
  };
  context.window = context;
  context.location = { href: "https://example.test/", hash: "" };
  vm.createContext(context);
  vm.runInContext(read("js/data.js"), context, { filename: "js/data.js" });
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
  const css = read("styles.css");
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
  const editor = read("js/editor.js");
  assert.ok(render.includes("annualImportHolidays"));
  assert.ok(render.includes("祝日を自動登録"));
  assert.ok(editor.includes("https://mati0516.github.io/japan-holidays/year/"));
  assert.ok(editor.includes("WEEKLY_PLAN.getAnnualHolidayForDate(WEEKLY_STATE.state, date)"));
  assert.ok(editor.includes("手動での祝日登録"));
});


test("annual CSV import validates all rows and skips exact duplicates without overwriting existing entries", () => {
  const context = makeContext();
  const alerts = [];
  context.alert = (message) => alerts.push(String(message));
  vm.runInContext(read("js/state.js"), context, { filename: "js/state.js" });
  vm.runInContext(read("js/render.js"), context, { filename: "js/render.js" });
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
  const parsed = context.WEEKLY_EDITOR.parseAnnualCSV(
    "開始日,終了日,種類,名称\n2026-05-01,,行事,\"遠足, 校外学習\"\n"
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, "遠足, 校外学習");
  assert.equal(parsed[0].kind, "event");
});


test("annual CSV export round-trips Japanese names, commas, and quotes", () => {
  const context = makeContext();
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
  const styles = read("workspace.css");
  const editor = read("js/editor.js");
  const app = read("js/app.js");

  assert.ok(html.indexOf('href="styles.css"') < html.indexOf('href="workspace.css"'));
  for (const id of ["prevWeek", "nextWeek", "todayButton", "annualButton", "timetableButton",
    "openSettingsHeader", "newWeekButton", "importButton", "exportButton", "shareButton", "printButton"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing existing control " + id);
  }
  assert.match(styles, /grid-template-columns: minmax\(0, 2\.05fr\) minmax\(370px, \.95fr\)/);
  assert.match(styles, /max-width: 1250px/);
  assert.match(editor, /data-dashboard-tab/);
  assert.match(app, /importGroup\.insertBefore\(button, importButton\)/);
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
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
  vm.runInContext(read("js/editor.js"), context, { filename: "js/editor.js" });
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
