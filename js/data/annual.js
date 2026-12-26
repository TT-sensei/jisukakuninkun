// 年間予定と祝日。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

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
