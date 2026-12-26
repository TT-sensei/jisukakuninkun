// 編集の土台（説明ポップアップ・教科スタンプ・選択・コマ編集）。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。


let selectedCell = null;

// 教科スタンプ: 教科ボタンを選んでからコマを押すと、その教科が入る。
// もう一度同じボタンを押すか Esc で解除する。連続して押せるよう、入れた後も保持する。
let armedSubjectStamp = "";

// 入力画面と印刷プレビューの切り替え。保存データには含めない表示だけの状態。
let viewMode = "input";


// その場の短い説明。長文ページは作らず、主要な操作の横の「？」から出す。
const HELP_TOPICS = {
  nextWeek: {
    title: "来週を作る",
    body: "時間割の反映 → 年間単元の候補 → 行事の確認の順に進みます。単元の候補では、進み具合に合わせて単元名と学習内容が入ります。入力済みのコマは上書きしません。"
  },
  bulkUnit: {
    title: "教科ごとの単元名を一括変更",
    body: "今週のその教科のコマ全部の単元名を変えます。年間単元にある単元なら、時間目の順に学習内容も入れ替わります。実行前に対象コマ数を確認します。"
  },
  hours: {
    title: "時数の見方",
    body: "実施は表示中の週より前と期首累計、予定は表示中の週以降です。学期別・残り・ペース（残りの授業週で割った週あたりの必要コマ数）と年度末の見通しを教科ごとに出します。欠課は数えません。"
  },
  dayType: {
    title: "日課種別",
    body: "短縮日課・午前授業などの日は、行事予定の行に表示されます。無くなるコマは自動で消えないので、欠課マークで対応してください。"
  },
  aiInput: {
    title: "AIに仮入力してもらう",
    body: "普段使っているAIに「AIへの頼み方」を渡すと、週案の仮入力JSONを作ってもらえます。返ってきたJSONを貼り付けるかファイルで読み込むと、変更内容を確認してからこの週のマスへ反映されます。設定・時間割・年間予定は変更しません。"
  },
  annualUnits: {
    title: "年間単元計画を取り込む",
    body: "教科書会社の年間指導計画のデータは、このアプリには入っていません。自分の教科書の計画のページやPDFをAIに渡し、「年間単元用の頼み方」で単元名・目安の月・時数・学習内容をJSONにしてもらって取り込みます。取り込んだ単元はこの端末の中だけに保存され、共有URLには含まれません（JSONの書き出し・読み込みには含まれます）。単元名の候補と、学習内容の自動入れ、進み具合の目安に使います。"
  },
  unitProgress: {
    title: "ここまで進んだ（進捗の確定）",
    body: "学期の途中から使い始めたときに、週案への入力を始める前に進んでいた分を確定します。確定値には入力済みコマの分を含めないでください。単元候補と進み具合は、確定分に実入力のコマ数を足して決めます。"
  },
  dataBackup: {
    title: "データを保管する",
    body: "週案はこの端末の中（ブラウザ）に自動保存されます。端末を変えたりブラウザのデータを消したりすると自動では引き継がれないので、JSONを書き出してGoogle Driveなどに保存しておくと安心です。このアプリからDriveへ直接保存するのではなく、JSONをDriveに保管する方式です。大きな操作の直前には控え（自動バックアップ）を直近5件まで残し、ここから戻せます。"
  },
  undo: {
    title: "もどす・すすむ",
    body: "入力操作を取り消し・やり直しできます。「週を空にする」やコピーのような大きな操作も1手で戻せます。キーボードでは Ctrl+Z（もどす）と Ctrl+Shift+Z または Ctrl+Y（すすむ）です。文字入力中は、その欄の標準の取り消しが優先されます。"
  }
};

let openHelpTopic = "";

function hideHelpPopover() {
  openHelpTopic = "";
  const popover = document.getElementById("helpPopover");
  if (popover) popover.classList.add("hidden");
}

function showHelpPopover(topic, button) {
  const popover = document.getElementById("helpPopover");
  const help = HELP_TOPICS[topic];
  if (!popover || !help) return;
  if (openHelpTopic === topic) {
    hideHelpPopover();
    return;
  }
  openHelpTopic = topic;
  const titleEl = document.getElementById("helpPopoverTitle");
  const bodyEl = document.getElementById("helpPopoverBody");
  if (titleEl) titleEl.textContent = help.title;
  if (bodyEl) bodyEl.textContent = help.body;
  popover.classList.remove("hidden");
  if (button && typeof button.getBoundingClientRect === "function" &&
      typeof window !== "undefined" && window.innerWidth) {
    const rect = button.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    popover.style.width = width + "px";
    popover.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + "px";
    const height = popover.offsetHeight || 140;
    const below = rect.bottom + 8;
    popover.style.top = (below + height <= window.innerHeight
      ? below
      : Math.max(8, rect.top - height - 8)) + "px";
  }
}

function getViewMode() {
  return viewMode;
}

function getArmedSubjectStamp() {
  return armedSubjectStamp;
}

function setArmedSubjectStamp(subject) {
  armedSubjectStamp = WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === subject; })
    ? subject : "";
  const bar = document.getElementById("subjectStampBar");
  if (bar && bar.querySelectorAll) {
    bar.querySelectorAll("[data-subject-stamp]").forEach(function(button) {
      const active = button.dataset && button.dataset.subjectStamp === armedSubjectStamp;
      if (button.classList) button.classList.toggle("active", !!active);
      if (typeof button.setAttribute === "function") {
        button.setAttribute("aria-pressed", active ? "true" : "false");
      }
    });
  }
  if (bar && bar.classList) bar.classList.toggle("is-armed", !!armedSubjectStamp);
  return armedSubjectStamp;
}

function buildSubjectStampBar() {
  const bar = document.getElementById("subjectStampBar");
  if (!bar) return;
  // 学年や表示設定で教科が変わるため、毎回作り直す。
  bar.innerHTML = '<span class="subject-stamp-label">教科</span>' +
    WEEKLY_PLAN.visibleSubjects(WEEKLY_STATE.state).map(function(subject) {
      return '<button type="button" class="subject-stamp" data-subject-stamp="' +
        escapeHTML(subject.id) + '" aria-pressed="false" ' +
        'title="' + escapeHTML(subject.label) + 'を選んでコマを押すと入ります" ' +
        'style="--subject-color:' + escapeHTML(subject.color) + '">' +
        escapeHTML(subject.label) + '</button>';
    }).join("");
  setArmedSubjectStamp(armedSubjectStamp);
}

function setViewMode(mode) {
  viewMode = mode === "print" ? "print" : "input";
  if (viewMode === "print") setArmedSubjectStamp("");
  if (document.body) {
    if (!document.body.dataset) document.body.dataset = {};
    document.body.dataset.viewMode = viewMode;
  }
  document.querySelectorAll("[data-view-mode-button]").forEach(function(button) {
    if (!button.dataset || !button.dataset.viewModeButton) return;
    const active = button.dataset.viewModeButton === viewMode;
    if (button.classList) button.classList.toggle("active", active);
    if (typeof button.setAttribute === "function") {
      button.setAttribute("aria-pressed", active ? "true" : "false");
    }
  });
  return viewMode;
}

// スタンプで教科を入れる。単元名・メモは消さず、欠課だったコマは通常に戻る。
// 新しい教科の年間単元に同じ単元名があれば、学習内容だけ連動させる。
function stampSubjectToCell(dateKey, rowId) {
  if (!armedSubjectStamp) return false;
  const row = WEEKLY_PLAN.getRowDef(rowId);
  if (!row || row.type !== "lesson") return false;
  if (WEEKLY_PLAN.getAnnualHolidayForDate(WEEKLY_STATE.state, dateKey)) return false;
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, dateKey, rowId);
  const statusBefore = cell.status;
  const subjectBefore = cell.subject;
  WEEKLY_PLAN.applyLessonSubjectChoice(cell, armedSubjectStamp);
  refreshUnitAfterSubjectChange(dateKey, rowId, subjectBefore);
  selectedCell = { dateKey: dateKey, rowId: rowId };
  WEEKLY_STATE.queueSave();
  if (cell.status !== statusBefore) {
    renderAllWithSelection();
    return true;
  }
  const cellEl = document.querySelector('.plan-cell[data-date="' + CSS.escape(dateKey) +
    '"][data-row-id="' + CSS.escape(rowId) + '"]');
  if (cellEl) {
    const control = cellEl.querySelector('[data-cell-field="subject"]');
    if (control) control.value = cell.subject;
    const unitInput = cellEl.querySelector(".inline-unit");
    if (unitInput && typeof unitInput.setAttribute === "function") {
      unitInput.setAttribute("list", WEEKLY_RENDER.unitSuggestionListId(cell.subject));
    }
    WEEKLY_RENDER.updatePrintLessonView(cellEl, cell);
  }
  removeEmptyWeekGuideIfFilled();
  WEEKLY_RENDER.renderSummary(WEEKLY_STATE.state);
  const editorPanel = document.getElementById("editorPanel");
  if (editorPanel) editorPanel.dataset.activePane = "input";
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, selectedCell);
  highlightSelectedCell();
  return true;
}

function getSelectedCell() {
  return selectedCell;
}

function clearSelection() {
  selectedCell = null;
  WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, null);
}

function selectCell(dateKey, rowId) {
  selectedCell = { dateKey, rowId };
  const editorPanel = document.getElementById("editorPanel");
  const settingsPanel = document.querySelector(".settings-panel");
  if (settingsPanel) settingsPanel.scrollTop = 0;
  if (editorPanel) editorPanel.dataset.activePane = "input";
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, selectedCell);
  highlightSelectedCell();
}

function highlightSelectedCell() {
  document.querySelectorAll(".plan-cell.selected-cell, .plan-cell.test-highlight").forEach(function(el) {
    el.classList.remove("selected-cell", "test-highlight");
  });
  if (!selectedCell || selectedCell.dateKey === "__week__") return;
  const selector = '.plan-cell[data-date="' + CSS.escape(selectedCell.dateKey) +
    '"][data-row-id="' + CSS.escape(selectedCell.rowId) + '"]';
  const cell = document.querySelector(selector);
  if (cell) cell.classList.add("selected-cell");
}

// 空の週の案内は、授業を入れたらその場で消す（表全体は描き直さない）。
function removeEmptyWeekGuideIfFilled() {
  if (WEEKLY_PLAN.isDisplayedWeekEmpty(WEEKLY_STATE.state)) return;
  const guide = document.querySelector(".empty-week-guide");
  if (guide && typeof guide.remove === "function") guide.remove();
}

function renderAllWithSelection() {
  buildSubjectStampBar();
  WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, selectedCell);
  highlightSelectedCell();
}

function updateMetaField(id, field) {
  const element = document.getElementById(id);
  if (!element) return;
  WEEKLY_STATE.state.meta[field] = element.value;
  WEEKLY_STATE.queueSave();
  buildSubjectStampBar();
  WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
}


// 単元名が変わったら、年間単元に合わせて学習内容と進み具合を入れる。
// 年間単元に無い単元へ変えた場合は、前の単元の学習内容を残さない。
// 学習内容はコマ側で書き換え可能で、書き換えても年間単元側には戻らない。
function handleUnitEdited(dateKey, rowId, previousUnit) {
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, dateKey, rowId);
  WEEKLY_PLAN.applyLessonUnitChoice(
    WEEKLY_STATE.state, dateKey, rowId, cell.unit, previousUnit);
  const sideContent = document.getElementById("sideContent");
  if (sideContent) sideContent.value = cell.content || "";
  syncSideDetailSelects();
}

// 教科が変わったら右パネルの候補は新しい教科のものに切り替わる。
// 単元名自体は消さないが、新しい教科の年間単元に同じ単元名があれば
// 学習内容と進み具合をその教科の計画に合わせ、無ければ進み具合だけ外す。
function refreshUnitAfterSubjectChange(dateKey, rowId, previousSubject) {
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, dateKey, rowId);
  if (cell.absent || !cell.subject || cell.subject === previousSubject) return;
  if (!String(cell.unit || "").trim()) return;
  if (WEEKLY_PLAN.annualUnitByName(WEEKLY_STATE.state, cell.subject, cell.unit)) {
    WEEKLY_PLAN.applyAnnualUnitToCell(
      WEEKLY_STATE.state, dateKey, rowId, { replaceContent: true });
  } else {
    cell.unitPeriod = 0;
    cell.unitTotal = 0;
  }
}

// 右パネルの単元・学習内容プルダウンだけを描き直す。
// 文字入力中の欄には触らないので、日本語入力やカーソル位置を邪魔しない。
function syncSideDetailSelects() {
  if (!selectedCell || selectedCell.dateKey === "__week__") return;
  const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
  if (!row || row.type !== "lesson") return;
  const unitSelect = document.getElementById("sideUnitSelect");
  const contentSelect = document.getElementById("sideContentSelect");
  if (!unitSelect && !contentSelect) return;
  const cell = WEEKLY_PLAN.getCell(
    WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
  const sideSelects = WEEKLY_RENDER.sideDetailSelects(WEEKLY_STATE.state, cell, selectedCell);
  if (unitSelect) {
    unitSelect.innerHTML = sideSelects.unitOptionsHTML;
    unitSelect.disabled = sideSelects.unitDisabled;
  }
  if (contentSelect) {
    contentSelect.innerHTML = sideSelects.contentOptionsHTML;
    contentSelect.disabled = sideSelects.contentDisabled;
  }
  const note = document.getElementById("sideContentSelectNote");
  if (note) {
    note.textContent = sideSelects.contentNote;
    note.hidden = !sideSelects.contentNote;
  }
}

function updateInlineCellField(element) {
  const cellEl = element.closest(".plan-cell");
  if (!cellEl) return;

  const rowId = cellEl.dataset.rowId;
  const dateKey = cellEl.dataset.date;
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, dateKey, rowId);
  const field = element.dataset.cellField;
  if (!field) return;

  const previousUnit = cell.unit;
  const previousSubject = cell.subject;
  if (field === "subject") {
    WEEKLY_PLAN.applyLessonSubjectChoice(cell, element.value);
    refreshUnitAfterSubjectChange(dateKey, rowId, previousSubject);
  } else {
    cell[field] = element.value;
  }
  if (field === "unit") handleUnitEdited(dateKey, rowId, previousUnit);
  WEEKLY_STATE.queueSave();

  const row = WEEKLY_PLAN.getRowDef(rowId);
  if (row && row.type === "lesson") {
    WEEKLY_RENDER.updatePrintLessonView(cellEl, cell);
  } else if (field === "text") {
    WEEKLY_RENDER.updatePrintTextView(cellEl, element.value);
  } else if (field === "time") {
    WEEKLY_RENDER.updatePrintTimeView(cellEl, element.value);
  }
}

function updateInlineSubject(element) {
  const cellEl = element.closest(".plan-cell");
  if (!cellEl) return;

  const dateKey = cellEl.dataset.date;
  const rowId = cellEl.dataset.rowId;
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, dateKey, rowId);

  const statusBefore = cell.status;
  const subjectBefore = cell.subject;
  WEEKLY_PLAN.applyLessonSubjectChoice(cell, element.value);
  refreshUnitAfterSubjectChange(dateKey, rowId, subjectBefore);
  if (cell.status !== statusBefore) {
    WEEKLY_STATE.queueSave();
    // 状態が変わるとセルの形が変わるため、表と詳細を描き直して選択を保つ。
    selectedCell = { dateKey: dateKey, rowId: rowId };
    renderAllWithSelection();
    return;
  }
  WEEKLY_STATE.queueSave();

  // Update the print representation and counts in place; rebuilding the grid would interrupt entry.
  removeEmptyWeekGuideIfFilled();
  WEEKLY_RENDER.updatePrintLessonView(cellEl, cell);
  selectCell(dateKey, rowId);
  WEEKLY_RENDER.renderSummary(WEEKLY_STATE.state);

  // Choosing a subject flows directly into unit entry, which is the common next step.
  const unitInput = cellEl.querySelector(".inline-unit");
  if (unitInput) {
    // 単元名候補を、選んだ教科の年間単元優先の候補に切り替える。
    if (typeof unitInput.setAttribute === "function") unitInput.setAttribute("list", WEEKLY_RENDER.unitSuggestionListId(cell.subject));
  }
  if (unitInput && typeof unitInput.focus === "function") {
    unitInput.focus();
    if (typeof unitInput.select === "function") unitInput.select();
  }
}

function updateSelectedLessonField(field, value) {
  if (!selectedCell) return;
  const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
  if (!row || row.type !== "lesson") return;
  const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
  const statusBefore = cell.status;

  const previousUnit = cell.unit;
  const previousSubject = cell.subject;
  if (field === "subject") {
    WEEKLY_PLAN.applyLessonSubjectChoice(cell, value);
    refreshUnitAfterSubjectChange(selectedCell.dateKey, selectedCell.rowId, previousSubject);
  } else {
    cell[field] = value;
  }
  if (field === "unit") handleUnitEdited(selectedCell.dateKey, selectedCell.rowId, previousUnit);
  WEEKLY_STATE.queueSave();

  const cellEl = document.querySelector('.plan-cell[data-date="' + CSS.escape(selectedCell.dateKey) +
    '"][data-row-id="' + CSS.escape(selectedCell.rowId) + '"]');
  if (cellEl) {
    const control = cellEl.querySelector('[data-cell-field="' + CSS.escape(field) + '"]');
    if (control) control.value = value;
    if (field === "subject") {
      const unitInput = cellEl.querySelector(".inline-unit");
      if (unitInput && typeof unitInput.setAttribute === "function") unitInput.setAttribute("list", WEEKLY_RENDER.unitSuggestionListId(cell.subject));
    }
    WEEKLY_RENDER.updatePrintLessonView(cellEl, cell);
  }

  if (cell.status !== statusBefore) {
    // 状態（通常・欠課・振替）が変わるとセルの形が変わるため、表と詳細を描き直す。
    renderAllWithSelection();
    return;
  }

  removeEmptyWeekGuideIfFilled();
  WEEKLY_RENDER.renderSummary(WEEKLY_STATE.state);
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, selectedCell);

  if (field === "subject") {
    // Keep the grid intact and continue directly to unit entry in the selected-cell editor.
    const sideUnit = document.getElementById("sideUnit");
    if (sideUnit && !sideUnit.disabled) {
      sideUnit.focus();
      if (typeof sideUnit.select === "function") sideUnit.select();
    }
  }
}

function updateSelectedText(value) {
  if (!selectedCell) return;
  if (selectedCell.rowId === "notice" && selectedCell.dateKey === "__week__") {
    WEEKLY_PLAN.setWeekNotice(WEEKLY_STATE.state, value);
    const out = document.querySelector(".notice-footer-body");
    if (out) out.innerHTML = value ? escapeHTML(value).replaceAll("\n", "<br>") : "";
  }
  WEEKLY_STATE.queueSave();
}

function clearSelectedCell() {
  if (!selectedCell) return;

  if (selectedCell.rowId === "notice" && selectedCell.dateKey === "__week__") {
    WEEKLY_PLAN.setWeekNotice(WEEKLY_STATE.state, "");
  } else {
    WEEKLY_PLAN.removeCell(WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
  }

  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
}

function copyUnitToSameSubject() {
  if (!selectedCell || selectedCell.dateKey === "__week__") return;

  const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
  if (!row || row.type !== "lesson") return;

  const source = WEEKLY_PLAN.getCell(
    WEEKLY_STATE.state,
    selectedCell.dateKey,
    selectedCell.rowId
  );

  if (source.absent || !source.subject) {
    alert("まず教科を選択してください。");
    return;
  }

  if (!source.unit) {
    alert("まず単元名を入力してください。");
    return;
  }

  const targets = [];
  WEEKLY_PLAN.getWeekDatesFromState(WEEKLY_STATE.state).forEach(function(date) {
    const key = WEEKLY_PLAN.toISODate(date);
    for (let period = 1; period <= WEEKLY_STATE.state.settings.periodCount; period += 1) {
      const rowId = "p" + period;
      if (key === selectedCell.dateKey && rowId === selectedCell.rowId) continue;
      if (WEEKLY_STATE.state.settings.visible[rowId] === false) continue;
      if (WEEKLY_PLAN.getAnnualHolidayForDate(WEEKLY_STATE.state, key)) continue;
      const target = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, key, rowId);
      if (target.absent || target.subject !== source.subject) continue;
      targets.push({ dateKey: key, rowId: rowId });
    }
  });

  const copied = WEEKLY_PLAN.assignAnnualUnitToCells(
    WEEKLY_STATE.state, source.subject, source.unit, targets);

  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus(copied + "コマに単元名と学習内容を反映しました");
}

function moveSelectedLesson() {
  if (!selectedCell || selectedCell.dateKey === "__week__") return;
  const targetDateKey = document.getElementById("moveLessonDate")?.value || "";
  const targetRowId = document.getElementById("moveLessonPeriod")?.value || "";
  const result = WEEKLY_PLAN.moveLessonToEmptySlot(
    WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId, targetDateKey, targetRowId
  );
  if (!result.ok) {
    alert(result.reason);
    return;
  }
  selectedCell = { dateKey: result.targetDateKey, rowId: result.targetRowId };
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus("授業を移動しました");
}
