// 年間予定モーダル・CSV・行の設定。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

function openAnnualModal() {
  const modal = document.getElementById("annualModal");
  if (!modal) return;
  WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  modal.classList.remove("hidden");
}

function closeAnnualModal() {
  const modal = document.getElementById("annualModal");
  if (modal) modal.classList.add("hidden");
}

function addAnnualEntry() {
  const startDate = document.getElementById("annualStartDate")?.value || "";
  const endDate = document.getElementById("annualEndDate")?.value || "";
  const kind = document.getElementById("annualKind")?.value || "event";
  const name = (document.getElementById("annualName")?.value || "").trim();

  if (!startDate) {
    alert("開始日を入力してください。");
    return;
  }
  if (!name) {
    alert("名称を入力してください。");
    return;
  }
  if (endDate && endDate < startDate) {
    alert("終了日は開始日以降にしてください。");
    return;
  }

  WEEKLY_STATE.state.calendar.annual.push(WEEKLY_PLAN.createAnnualEntry({
    startDate,
    endDate: endDate || startDate,
    kind,
    name
  }));

  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  setSaveStatus("年間予定を追加しました");
}

function importNationalHolidays() {
  const selectedWeek = WEEKLY_PLAN.fromISODate(WEEKLY_STATE.state.meta.weekStart);
  const schoolYear = selectedWeek.getMonth() >= 3 ? selectedWeek.getFullYear() : selectedWeek.getFullYear() - 1;
  // 祝日は内閣府の公表データを同梱した一覧から取り込む（外部取得はしない）。
  // 日付を推測で作らず、収録範囲を超える年度は未収録の期間を知らせる。
  const result = WEEKLY_PLAN.importNationalHolidaysToState(WEEKLY_STATE.state, schoolYear);
  if (!result.total) {
    alert(schoolYear + "年度の祝日は、内閣府データの収録範囲（" +
      result.coverageEnd + "まで）にありません。\n" +
      "推測では登録しないので、手動での祝日登録を利用してください。");
    return;
  }
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  setSaveStatus("祝日を" + result.added + "件登録しました");
  const incompleteNote = result.complete ? "" :
    "\n※内閣府データの収録は" + result.coverageEnd + "までのため、それより後の祝日はまだ登録されていません。公表されたら、もう一度このボタンを押してください。";
  alert((result.added
    ? schoolYear + "年度の祝日を" + result.added + "件登録しました。手入力の行事・祝日は変更していません。"
    : schoolYear + "年度の祝日はすでに登録済みです。追加はありませんでした。") + incompleteNote);
  return result;
}

function parseAnnualCSVRows(text) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some(function(value) { return value.trim() !== ""; })) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("CSVの引用符が閉じられていません。");
  row.push(field);
  if (row.some(function(value) { return value.trim() !== ""; })) rows.push(row);
  return rows;
}

function parseAnnualCSV(text) {
  const rows = parseAnnualCSVRows(text);
  if (rows.length < 2) throw new Error("CSVに予定データがありません。テンプレートの見出しとデータ行を確認してください。");
  const header = rows[0].map(function(value) { return value.trim().toLowerCase(); });
  const findColumn = function(names) {
    return header.findIndex(function(value) { return names.includes(value); });
  };
  const startIndex = findColumn(["startdate", "開始日", "開始"]);
  const endIndex = findColumn(["enddate", "終了日", "終了"]);
  const kindIndex = findColumn(["kind", "種類", "区分"]);
  const nameIndex = findColumn(["name", "名称", "行事名", "予定"]);
  if (startIndex < 0 || nameIndex < 0) {
    throw new Error("CSVの見出しに「開始日」と「名称」が必要です。テンプレートを使うと確実です。");
  }

  return rows.slice(1).map(function(values, index) {
    const startDate = String(values[startIndex] || "").trim();
    const endDate = String(endIndex >= 0 ? values[endIndex] || "" : "").trim() || startDate;
    const rawKind = String(kindIndex >= 0 ? values[kindIndex] || "" : "").trim().toLowerCase();
    const name = String(values[nameIndex] || "").trim();
    if (!WEEKLY_PLAN.isValidISODate(startDate)) {
      throw new Error((index + 2) + "行目：開始日が正しくありません（YYYY-MM-DD）。");
    }
    if (!WEEKLY_PLAN.isValidISODate(endDate) || endDate < startDate) {
      throw new Error((index + 2) + "行目：終了日は開始日以降の日付にしてください。");
    }
    if (!name) throw new Error((index + 2) + "行目：名称が空欄です。");
    let kind = "event";
    if (["祝日", "holiday"].includes(rawKind)) kind = "holiday";
    else if (["休業", "長期休業", "closure"].includes(rawKind)) kind = "closure";
    else if (["", "行事", "event"].includes(rawKind)) kind = "event";
    else throw new Error((index + 2) + "行目：種類は「行事」「祝日」「休業」のいずれかにしてください。");
    return { startDate: startDate, endDate: endDate, kind: kind, name: name };
  });
}

function importAnnualCSVText(text) {
  let entries;
  try {
    entries = parseAnnualCSV(text);
  } catch (error) {
    alert(error.message || "CSVを読み込めませんでした。");
    return { ok: false, imported: 0, skipped: 0, error: error.message || "CSVを読み込めませんでした。" };
  }

  const existing = new Set(WEEKLY_STATE.state.calendar.annual.map(function(entry) {
    return [entry.startDate, entry.endDate || entry.startDate, entry.kind, entry.name].join("|");
  }));
  let imported = 0;
  let skipped = 0;
  entries.forEach(function(entry) {
    const key = [entry.startDate, entry.endDate, entry.kind, entry.name].join("|");
    if (existing.has(key)) {
      skipped += 1;
      return;
    }
    existing.add(key);
    WEEKLY_STATE.state.calendar.annual.push(WEEKLY_PLAN.createAnnualEntry(entry));
    imported += 1;
  });

  if (imported) {
    WEEKLY_STATE.queueSave();
    renderAllWithSelection();
    WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  }
  setSaveStatus(imported + "件の年間予定を追加しました");
  alert(imported + "件の年間予定を追加しました。" + (skipped ? "\n重複する" + skipped + "件はスキップしました。" : "") + "\n既存の予定は変更していません。");
  return { ok: true, imported: imported, skipped: skipped };
}


function serializeAnnualCSV(entries) {
  const escapeField = function(value) {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  };
  const rows = [["開始日", "終了日", "種類", "名称"]];
  (Array.isArray(entries) ? entries : []).slice().sort(function(a, b) {
    return String(a.startDate || "").localeCompare(String(b.startDate || "")) ||
      String(a.name || "").localeCompare(String(b.name || ""), "ja");
  }).forEach(function(entry) {
    rows.push([
      entry.startDate || "",
      entry.endDate && entry.endDate !== entry.startDate ? entry.endDate : "",
      entry.kind === "closure" ? "休業" : entry.kind === "holiday" ? "祝日" : "行事",
      entry.name || ""
    ]);
  });
  return rows.map(function(row) { return row.map(escapeField).join(","); }).join("\r\n") + "\r\n";
}

function downloadAnnualCSVExport() {
  const selectedWeek = WEEKLY_PLAN.fromISODate(WEEKLY_STATE.state.meta.weekStart);
  const schoolYear = selectedWeek.getMonth() >= 3 ? selectedWeek.getFullYear() : selectedWeek.getFullYear() - 1;
  const csv = serializeAnnualCSV(WEEKLY_STATE.state.calendar.annual || []);
  const blob = new Blob([String.fromCharCode(0xFEFF), csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "年間予定_" + schoolYear + "年度.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function downloadAnnualCSVTemplate() {
  const csv = "startDate,endDate,kind,name\r\n";
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "年間予定テンプレート.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function handleAnnualCSVFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    importAnnualCSVText(text);
  } catch (error) {
    alert("CSVファイルを読み込めませんでした。文字コードとファイル形式を確認してください。");
  } finally {
    const input = document.getElementById("annualCSVInput");
    if (input) input.value = "";
  }
}

function saveAnnualEntry(id) {
  const entry = WEEKLY_STATE.state.calendar.annual.find(function(item) {
    return item.id === id;
  });
  const card = document.querySelector('.annual-item[data-annual-id="' + CSS.escape(id) + '"]');
  if (!entry || !card) return;

  const getField = function(name) {
    const el = card.querySelector('[data-annual-field="' + CSS.escape(name) + '"]');
    return el ? el.value : "";
  };

  const startDate = getField("startDate");
  const endDate = getField("endDate") || startDate;
  const rawKind = getField("kind");
  const kind = ["holiday", "closure"].includes(rawKind) ? rawKind : "event";
  const name = getField("name").trim();

  if (!startDate || !name) {
    alert("開始日と名称を入力してください。");
    return;
  }
  if (endDate < startDate) {
    alert("終了日は開始日以降にしてください。");
    return;
  }

  entry.startDate = startDate;
  entry.endDate = endDate;
  entry.kind = kind;
  entry.name = name;

  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  setSaveStatus("年間予定を更新しました");
}

function deleteAnnualEntry(id) {
  const entry = WEEKLY_STATE.state.calendar.annual.find(function(item) {
    return item.id === id;
  });
  if (!entry) return;

  if (!confirm("「" + entry.name + "」を年間予定から削除します。よろしいですか？")) return;

  WEEKLY_STATE.state.calendar.annual = WEEKLY_STATE.state.calendar.annual.filter(function(item) {
    return item.id !== id;
  });

  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  WEEKLY_RENDER.renderAnnualModal(WEEKLY_STATE.state);
  setSaveStatus("年間予定を削除しました");
}

function setWeekday(value, checked) {
  const next = new Set(WEEKLY_STATE.state.settings.weekdays);
  if (checked) next.add(value);
  else next.delete(value);

  if (!next.size) {
    alert("少なくとも1つの曜日を表示してください。");
    return renderSettingsModalSafe();
  }

  WEEKLY_STATE.state.settings.weekdays = Array.from(next).sort(function(a, b) { return a - b; });
  if (!checked && selectedCell && selectedCell.dateKey !== "__week__" &&
      WEEKLY_PLAN.fromISODate(selectedCell.dateKey).getDay() === value) {
    selectedCell = null;
  }
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}

function setPeriodCount(value) {
  const count = Math.min(8, Math.max(1, Number(value) || 6));
  // Period count controls the available range; preserve each period's visibility preference
  // so temporarily reducing the range does not erase the user's row settings.
  WEEKLY_STATE.state.settings.periodCount = count;
  if (selectedCell) {
    const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
    if (row && row.type === "lesson" && row.period > count) selectedCell = null;
  }
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}

function setRowVisible(rowId, checked) {
  WEEKLY_STATE.state.settings.visible[rowId] = checked;
  if (!checked && selectedCell && selectedCell.rowId === rowId) selectedCell = null;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}

function setRowLabel(labelKey, value) {
  const row = WEEKLY_PLAN.getRowDef(labelKey, WEEKLY_STATE.state);
  const fallback = WEEKLY_PLAN.DEFAULT_LABELS[labelKey] || (row && row.defaultLabel) || "予定";
  WEEKLY_STATE.state.settings.labels[labelKey] = String(value || fallback).trim().slice(0, 40) || fallback;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}

function moveRow(rowId, direction) {
  const settings = WEEKLY_STATE.state.settings;
  const order = settings.rowOrder;
  const index = order.indexOf(rowId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}

function addCustomRow(type) {
  const state = WEEKLY_STATE.state;
  if (!Array.isArray(state.settings.customRows)) state.settings.customRows = [];
  if (state.settings.customRows.length >= 30) {
    alert("自由な行は30行まで追加できます。");
    return;
  }
  let id;
  do { id = "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6); }
  while (WEEKLY_PLAN.getRowDef(id, state));
  const label = type === "time" ? "時刻" : "新しい行";
  state.settings.customRows.push({ id, type: type === "time" ? "time" : "text", labelKey: id, defaultLabel: label, custom: true });
  state.settings.visible[id] = true;
  state.settings.labels[id] = label;
  const insertAt = state.settings.rowOrder.indexOf("items");
  if (insertAt >= 0) state.settings.rowOrder.splice(insertAt, 0, id);
  else state.settings.rowOrder.push(id);
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
  const field = document.querySelector('[data-row-label="' + CSS.escape(id) + '"]');
  if (field) { field.focus(); field.select(); }
}

function removeCustomRow(rowId) {
  const state = WEEKLY_STATE.state;
  const row = (state.settings.customRows || []).find(item => item.id === rowId);
  if (!row) return;
  const label = state.settings.labels[rowId] || row.defaultLabel;
  if (!confirm("「" + label + "」の行と、その行に入力した内容をすべて削除します。よろしいですか？")) return;
  if (!WEEKLY_STATE.ensureAutoBackup("行「" + label + "」の削除の前")) return;
  state.settings.customRows = state.settings.customRows.filter(item => item.id !== rowId);
  state.settings.rowOrder = state.settings.rowOrder.filter(id => id !== rowId);
  delete state.settings.visible[rowId];
  delete state.settings.labels[rowId];
  Object.keys(state.cells || {}).forEach(dateKey => { if (state.cells[dateKey]) delete state.cells[dateKey][rowId]; });
  if (selectedCell && selectedCell.rowId === rowId) selectedCell = null;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  renderSettingsModalSafe();
}
