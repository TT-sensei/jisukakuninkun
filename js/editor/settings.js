// 設定モーダル・キーボード移動・年度更新・控え復元。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

function openSettingsModal(group) {
  const modal = document.getElementById("settingsModal");
  if (!modal) return;
  WEEKLY_RENDER.renderSettingsModal(WEEKLY_STATE.state, group);
  modal.classList.remove("hidden");
}

function closeSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.add("hidden");
}

function renderSettingsModalSafe() {
  const modal = document.getElementById("settingsModal");
  if (!modal || modal.classList.contains("hidden")) return;
  WEEKLY_RENDER.renderSettingsModal(WEEKLY_STATE.state);
}

function getKeyboardEntryField(cellEl) {
  if (!cellEl) return null;
  const row = WEEKLY_PLAN.getRowDef(cellEl.dataset.rowId);
  if (row && row.type === "lesson") {
    const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, cellEl.dataset.date, cellEl.dataset.rowId);
    // A blank lesson needs a subject first; a pre-filled lesson can go straight to its unit.
    if (!cell.subject) return cellEl.querySelector(".inline-subject") || cellEl.querySelector(".inline-unit");
    return cellEl.querySelector(".inline-unit") || cellEl.querySelector(".inline-subject");
  }
  return cellEl.querySelector(".inline-text, .inline-time");
}

function moveToAdjacentPlanCell(element, direction) {
  const currentCell = element && element.closest(".plan-cell");
  if (!currentCell) return false;

  const cells = Array.from(document.querySelectorAll(".plan-cell[data-date][data-row-id]")).filter(function(cell) {
    return !!cell.querySelector(".inline-subject, .inline-text, .inline-unit, .inline-time");
  });
  const currentIndex = cells.indexOf(currentCell);
  if (currentIndex < 0) return false;

  const nextCell = cells[currentIndex + direction];
  if (!nextCell) return false;

  const nextField = getKeyboardEntryField(nextCell);
  if (!nextField) return false;

  selectCell(nextCell.dataset.date, nextCell.dataset.rowId);
  nextField.focus();
  if (nextField.matches(".inline-unit, .inline-text") && typeof nextField.select === "function") {
    nextField.select();
  }
  return true;
}

function dismissSetupGuide() {
  WEEKLY_STATE.state.settings.setupGuideSeen = true;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
}

function showSetupGuide() {
  WEEKLY_STATE.state.settings.setupGuideSeen = false;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  const guide = document.querySelector(".setup-guide");
  if (guide) guide.open = true;
  if (guide && typeof guide.scrollIntoView === "function") {
    guide.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function startNewSchoolYear() {
  const exportFirst = confirm(
    "新しい年度を始めます。\n\n" +
    "引き継ぐもの：時間割、表示・印刷の設定、年間標準時数、学校名・学級・先生名\n" +
    "空にするもの：週案、期首累計、年間単元、年間予定、日課種別\n\n" +
    "まず現在のデータをJSONで書き出しておくと安心です。書き出しますか？\n" +
    "・OK → 書き出してから次へ進む\n・キャンセル → 書き出さずに次へ進む"
  );
  if (exportFirst && window.WEEKLY_FILE && WEEKLY_FILE.exportWeeklyPlan) {
    WEEKLY_FILE.exportWeeklyPlan();
  }
  if (!confirm("本当に新しい年度を始めますか？\n現在の週案は空になります。書き出したJSONがあれば、読み込んで戻せます。")) {
    setSaveStatus("年度更新をキャンセルしました");
    return;
  }
  if (!WEEKLY_STATE.ensureAutoBackup("年度更新の前")) return;
  const next = WEEKLY_PLAN.buildNewSchoolYearState(WEEKLY_STATE.state);
  selectedCell = null;
  WEEKLY_STATE.replaceState(next, false);
  renderAllWithSelection();
  setSaveStatus("新しい年度を始めました");
  alert("新しい年度を始めました。\n年間予定と祝日は、年間予定画面から登録し直してください。");
}

function restoreAutoBackupFromSettings(id) {
  const entry = (WEEKLY_STATE.listAutoBackups ? WEEKLY_STATE.listAutoBackups() : [])
    .find(function(item) { return item.id === id; });
  if (!entry) {
    alert("控えが見つかりませんでした。画面を更新してから、もう一度お試しください。");
    return;
  }
  const when = new Date(entry.createdAt).toLocaleString("ja-JP", {
    year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"
  });
  if (!confirm(when + "の控え（" + entry.reason + "）に戻します。\n" +
      "今の状態も控えとして残してから戻します。続けますか？")) return;
  const result = WEEKLY_STATE.restoreAutoBackup(id);
  if (!result.ok) {
    if (result.reason === "backup-failed") {
      alert("今の状態の控えを保存できないため、復元を中止しました。先にJSONを書き出してください。");
    } else {
      alert("控えを復元できませんでした。現在の週案は変更していません。");
    }
    return;
  }
  selectedCell = null;
  renderAllWithSelection();
  setSaveStatus("控えから復元しました");
}
