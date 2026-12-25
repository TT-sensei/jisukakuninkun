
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
  if (!bar || bar.dataset && bar.dataset.built === "true") return;
  bar.innerHTML = '<span class="subject-stamp-label">教科</span>' +
    WEEKLY_PLAN.SUBJECTS.map(function(subject) {
      return '<button type="button" class="subject-stamp" data-subject-stamp="' +
        escapeHTML(subject.id) + '" aria-pressed="false" ' +
        'title="' + escapeHTML(subject.label) + 'を選んでコマを押すと入ります" ' +
        'style="--subject-color:' + escapeHTML(subject.color) + '">' +
        escapeHTML(subject.label) + '</button>';
    }).join("");
  if (bar.dataset) bar.dataset.built = "true";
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
  WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, selectedCell);
  highlightSelectedCell();
}

function updateMetaField(id, field) {
  const element = document.getElementById(id);
  if (!element) return;
  WEEKLY_STATE.state.meta[field] = element.value;
  WEEKLY_STATE.queueSave();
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

// ---- 前の週からコピー ----
// コピー元の週（入力のある週）と範囲を選ぶモーダル。初期値は安全側で、
// お知らせはオフ、空いているところだけに入れる（上書きしない）。
let copyWeekSelection = null;

function copyWeekRangeLabel(state, weekStart) {
  const dates = WEEKLY_PLAN.getWeekDates(weekStart, state.settings.weekdays);
  if (!dates.length) return weekStart;
  const first = formatJapaneseDate(dates[0]);
  const last = formatJapaneseDate(dates[dates.length - 1]);
  const label = WEEKLY_RENDER.formatWeekLabel(weekStart);
  return label + "（" + (first === last ? first : first + "〜" + last) + "）";
}

function defaultCopyWeekOptions() {
  return { lessons: true, life: true, items: true, leaving: true, notice: false, overwrite: false };
}

function renderCopyWeekModal() {
  const body = document.getElementById("copyWeekBody");
  const applyButton = document.getElementById("copyWeekApply");
  if (!body || !copyWeekSelection) return;
  const state = WEEKLY_STATE.state;
  const weeks = WEEKLY_PLAN.listCopyableWeeks(state);
  if (!weeks.length) {
    body.innerHTML = '<p class="copy-week-empty">コピー元にできる週がまだありません。' +
      '授業や持ち物などを入力した週があると、ここから選んでコピーできます。</p>';
    if (applyButton) applyButton.disabled = true;
    return;
  }
  if (!weeks.some(function(week) { return week.weekStart === copyWeekSelection.sourceWeekStart; })) {
    copyWeekSelection.sourceWeekStart = weeks[0].weekStart;
  }
  const options = copyWeekSelection.options;
  const preview = WEEKLY_PLAN.previewWeekCopy(state, copyWeekSelection.sourceWeekStart, options);
  const categoryLabels = { lessons: "授業", life: "生活行", items: "持ち物", leaving: "下校", notice: "お知らせ" };
  const sourceWeek = weeks.find(function(week) {
    return week.weekStart === copyWeekSelection.sourceWeekStart;
  });
  const weekOptions = weeks.map(function(week) {
    const parts = WEEKLY_PLAN.WEEK_COPY_CATEGORIES
      .filter(function(category) { return week.counts[category.id]; })
      .map(function(category) {
        return categoryLabels[category.id] + week.counts[category.id] + "件";
      }).join("・");
    return '<option value="' + escapeHTML(week.weekStart) + '"' +
      (week.weekStart === copyWeekSelection.sourceWeekStart ? " selected" : "") + '>' +
      escapeHTML(copyWeekRangeLabel(state, week.weekStart)) + "　" + escapeHTML(parts) + "</option>";
  }).join("");
  const categoryChecks = WEEKLY_PLAN.WEEK_COPY_CATEGORIES.map(function(category) {
    const available = sourceWeek ? sourceWeek.counts[category.id] : 0;
    const willCopy = preview.byCategory[category.id];
    return '<label class="copy-week-check">' +
      '<input type="checkbox" data-copy-week-category="' + category.id + '"' +
      (options[category.id] ? " checked" : "") + ">" +
      "<span>" + escapeHTML(category.label) + "</span>" +
      '<small>コピー元に' + available + "件" +
      (options[category.id] ? "／入るのは" + willCopy + "件" : "") + "</small></label>";
  }).join("");
  body.innerHTML =
    '<label class="field copy-week-source"><span>コピー元の週</span>' +
    '<select id="copyWeekSource">' + weekOptions + "</select></label>" +
    '<p class="copy-week-target">コピー先：今表示している週（' +
    escapeHTML(copyWeekRangeLabel(state, state.meta.weekStart)) + "）の、同じ曜日のところへ入ります。</p>" +
    '<div class="copy-week-categories">' + categoryChecks + "</div>" +
    '<label class="copy-week-check copy-week-overwrite">' +
    '<input type="checkbox" id="copyWeekOverwrite"' + (options.overwrite ? " checked" : "") + ">" +
    "<span>すでに入力があるところも上書きする</span>" +
    "<small>初期値はオフです。欠課・振替のコマは上書きしません</small></label>" +
    '<p class="copy-week-summary">' +
    (preview.total
      ? "コピーされるのは" + preview.total + "件です" +
        (preview.overwrites
          ? "（うち" + preview.overwrites + "件はすでに入力があるところを上書きします）"
          : "（上書きはありません）") +
        "。実行前に控え（自動バックアップ）を残すので、保存・設定タブから戻せます。"
      : "この条件でコピーできるものがありません。範囲や上書きの選択を変えてみてください。") +
    "</p>";
  if (applyButton) applyButton.disabled = !preview.total;
}

function openCopyWeekModal() {
  const modal = document.getElementById("copyWeekModal");
  if (!modal) return;
  const weeks = WEEKLY_PLAN.listCopyableWeeks(WEEKLY_STATE.state);
  copyWeekSelection = {
    sourceWeekStart: weeks.length ? weeks[0].weekStart : "",
    options: defaultCopyWeekOptions()
  };
  renderCopyWeekModal();
  modal.classList.remove("hidden");
}

function closeCopyWeekModal() {
  copyWeekSelection = null;
  const modal = document.getElementById("copyWeekModal");
  if (modal) modal.classList.add("hidden");
}

function applyCopyWeekSelection() {
  if (!copyWeekSelection) return;
  const state = WEEKLY_STATE.state;
  const preview = WEEKLY_PLAN.previewWeekCopy(
    state, copyWeekSelection.sourceWeekStart, copyWeekSelection.options);
  if (!preview.total) {
    alert("コピーできるものがありません。既存の入力は変更していません。");
    return;
  }
  const range = copyWeekRangeLabel(state, copyWeekSelection.sourceWeekStart);
  if (!confirm(range + "から" + preview.total + "件をコピーします。" +
      (preview.overwrites
        ? "\nうち" + preview.overwrites + "件は、すでに入力があるところを上書きします。"
        : "\nすでに入力があるところは上書きしません。") +
      "\n実行前に控え（自動バックアップ）を残します。実行しますか？")) {
    setSaveStatus("週のコピーをキャンセルしました");
    return;
  }
  if (!WEEKLY_STATE.ensureAutoBackup("週のコピーの前")) return;
  const result = WEEKLY_PLAN.copyWeek(
    state, copyWeekSelection.sourceWeekStart, copyWeekSelection.options);
  closeCopyWeekModal();
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  const parts = WEEKLY_PLAN.WEEK_COPY_CATEGORIES
    .filter(function(category) { return result.byCategory[category.id]; })
    .map(function(category) {
      const shortLabels = { lessons: "授業", life: "生活行", items: "持ち物", leaving: "下校", notice: "お知らせ" };
      return shortLabels[category.id] + result.byCategory[category.id] + "件";
    }).join("・");
  setSaveStatus("前の週から" + result.total + "件コピーしました（" + parts + "）");
}

function applyTimetableFromBulk() {
  const state = WEEKLY_STATE.state;
  const targets = WEEKLY_PLAN.previewTimetableApply(state, state.timetable);
  if (!targets.length) {
    alert("時間割から反映できる空きコマがありません。時間割が未登録か、今週のコマがすでに埋まっています。既存の入力は変更していません。");
    return;
  }
  if (!confirm("登録した時間割の教科を、今週の空いている" + targets.length + "コマへ反映します。\nすでに入力があるコマは上書きしません。実行しますか？")) {
    setSaveStatus("時間割の反映をキャンセルしました");
    return;
  }
  const applied = WEEKLY_PLAN.applyTimetableToWeekData(state, state.timetable);
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus("時間割を" + applied.length + "コマに反映しました");
}

function makeNextWeek() {
  const state = WEEKLY_STATE.state;
  const plan = WEEKLY_PLAN.buildNextWeekPlan(state);
  const range = plan.weekStart + "の週";
  // 1/3 時間割の反映
  if (!confirm("来週（" + range + "）を作ります。\n\n" +
      "1/3 時間割の反映：空いている" + plan.timetableTargets.length + "コマへ教科を入れます。\n" +
      "すでに入力があるコマは上書きしません。\n\n" +
      "OKで次へ進みます。キャンセルすると何も変更しません。")) {
    setSaveStatus("来週づくりをキャンセルしました");
    return;
  }
  // 2/3 年間単元の候補
  let applyUnits = false;
  if (plan.unitCandidates.length) {
    const bySubject = {};
    plan.unitCandidates.forEach(function(candidate) {
      const key = candidate.subject + "「" + candidate.unit + "」";
      bySubject[key] = (bySubject[key] || 0) + 1;
    });
    const list = Object.keys(bySubject).map(function(key) {
      return "・" + key + " ×" + bySubject[key] + "コマ";
    }).join("\n");
    const contentCount = plan.unitCandidates.filter(function(candidate) {
      return candidate.content;
    }).length;
    applyUnits = confirm("2/3 年間単元の候補：" + plan.unitCandidates.length + "コマ分があります。\n" +
      list + "\n\n単元名が空のコマにだけ入れます" +
      (contentCount ? "。うち" + contentCount + "コマには学習内容も入ります" : "") +
      "。入れますか？\nキャンセルすると単元名は入れずに次へ進みます。");
  } else {
    if (!confirm("2/3 年間単元の候補：この週に入れられる候補はありません。\n" +
        "（年間単元を取り込むと、目安の月に合う単元名を提案できます）\n\nOKで次へ進みます。")) {
      setSaveStatus("来週づくりをキャンセルしました");
      return;
    }
  }
  // 3/3 行事の確認
  const kindLabel = { holiday: "祝日", closure: "休業", event: "行事" };
  const eventList = plan.events.length
    ? plan.events.map(function(entry) {
        return "・" + entry.dateKey.slice(5).replace("-", "/") + " " +
          (kindLabel[entry.kind] || "行事") + "「" + entry.name + "」";
      }).join("\n")
    : "・登録されている行事・祝日はありません";
  if (!confirm("3/3 行事の確認：来週は" + plan.events.length + "件あります。\n" +
      eventList + "\n\nOKで来週を開いて反映します。キャンセルすると何も変更しません。")) {
    setSaveStatus("来週づくりをキャンセルしました");
    return;
  }
  const applied = WEEKLY_PLAN.applyNextWeekPlan(state, { timetable: true, units: applyUnits });
  selectedCell = null;
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus("来週を作りました（時間割" + applied.timetableApplied + "コマ" +
    (applied.unitsApplied ? "・単元名" + applied.unitsApplied + "コマ" : "") + "）");
  return applied;
}

function placeBulkUnit() {
  const subject = document.getElementById("bulkUnitSubject")?.value || "";
  const unit = (document.getElementById("bulkUnitName")?.value || "").trim();
  if (!subject) {
    alert("教科を選択してください。");
    return;
  }
  if (!unit) {
    alert("単元名を入力してください。");
    return;
  }

  const state = WEEKLY_STATE.state;
  const dates = WEEKLY_PLAN.getWeekDatesFromState(state).map(WEEKLY_PLAN.toISODate);
  const lessonRows = WEEKLY_PLAN.getVisibleRows(state).filter(function(row) {
    return row.type === "lesson";
  });
  const targets = [];

  dates.forEach(function(dateKey) {
    if (WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey)) return;
    lessonRows.forEach(function(row) {
      const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
      if (cell.subject === subject && !cell.absent) {
        targets.push({ dateKey: dateKey, rowId: row.id, cell: cell });
      }
    });
  });

  if (!targets.length) {
    alert("今週の週案に、選んだ教科の授業コマがありません。教科を確認してください。");
    return;
  }

  const subjectLabel = WEEKLY_PLAN.getSubject(subject)?.label || subject;
  const message = "今週の" + subjectLabel + " " + targets.length + "コマの単元名を、すべて「" +
    unit + "」に変更します。\n\nすでに入力されている単元名と学習内容も上書きされます。実行しますか？";
  if (typeof window.confirm === "function" && !window.confirm(message)) return;

  WEEKLY_PLAN.assignAnnualUnitToCells(state, subject, unit, targets);
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus(subjectLabel + "の単元名を" + targets.length + "コマ更新しました");
}

function updateSideLessonField(field, value) {
  if (!selectedCell || selectedCell.dateKey === "__week__") return;
  const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
  if (!row || row.type !== "lesson") return;

  const cell = WEEKLY_PLAN.getCell(
    WEEKLY_STATE.state,
    selectedCell.dateKey,
    selectedCell.rowId
  );
  const previousUnit = cell.unit;
  if (field === "unit") {
    WEEKLY_PLAN.applyLessonUnitChoice(
      WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId, value, previousUnit);
  } else {
    cell[field] = value;
  }
  WEEKLY_STATE.queueSave();

  const el = document.querySelector(
    '.plan-cell[data-date="' + CSS.escape(selectedCell.dateKey) + '"][data-row-id="' +
    CSS.escape(selectedCell.rowId) + '"]'
  );
  if (el) {
    const input = field === "unit" ? el.querySelector(".inline-unit") : null;
    if (input) input.value = cell.unit || "";
    WEEKLY_RENDER.updatePrintLessonView(el, cell);
  }
  if (field === "unit" || field === "content") {
    const sideUnit = document.getElementById("sideUnit");
    if (sideUnit && document.activeElement !== sideUnit) sideUnit.value = cell.unit || "";
    const sideContent = document.getElementById("sideContent");
    if (sideContent && (field === "unit" || document.activeElement !== sideContent)) {
      sideContent.value = cell.content || "";
    }
    syncSideDetailSelects();
  }
  WEEKLY_RENDER.renderSummary(WEEKLY_STATE.state);
}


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

let pendingAIInputPlan = null;

function closeAIInputDiffModal() {
  pendingAIInputPlan = null;
  const modal = document.getElementById("aiDiffModal");
  if (modal) modal.classList.add("hidden");
}

function escapeDiffHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function showAIInputDiffModal(plan, diff) {
  const modal = document.getElementById("aiDiffModal");
  const body = document.getElementById("aiDiffBody");
  if (!modal || !body) return false;
  pendingAIInputPlan = plan;
  const overwrites = diff.filter(function(entry) { return entry.overwrite; }).length;
  const weekMove = plan.weekStart !== WEEKLY_STATE.state.meta.weekStart
    ? '<p class="ai-diff-note">仮入力の週（' + escapeDiffHTML(plan.weekStart) + '〜）へ移動して反映します。</p>'
    : "";
  body.innerHTML =
    '<p class="ai-diff-summary">変わるのは' + diff.length + '件です' +
    (overwrites ? '（うち' + overwrites + '件はすでに入力があるところを上書きします）' : '（上書きはありません）') +
    '。内容を確認してから反映してください。</p>' + weekMove +
    '<ul class="ai-diff-list">' +
    diff.map(function(entry) {
      return '<li class="ai-diff-item' + (entry.overwrite ? " is-overwrite" : "") + '">' +
        '<span class="ai-diff-label">' + escapeDiffHTML(entry.label) +
        (entry.overwrite ? '<small>上書き</small>' : '') + '</span>' +
        '<span class="ai-diff-before">' + escapeDiffHTML(entry.before) + '</span>' +
        '<span class="ai-diff-arrow" aria-hidden="true">→</span>' +
        '<span class="ai-diff-after">' + escapeDiffHTML(entry.after) + '</span></li>';
    }).join("") + '</ul>';
  modal.classList.remove("hidden");
  return true;
}

function applyPendingAIInput() {
  if (!pendingAIInputPlan) return;
  const plan = pendingAIInputPlan;
  closeAIInputDiffModal();
  const applied = WEEKLY_PLAN.applyAIInput(WEEKLY_STATE.state, plan);
  WEEKLY_STATE.queueSave();
  const textarea = document.getElementById("aiInputText");
  if (textarea) textarea.value = "";
  clearSelection();
  const summary = "授業" + applied.lessons + "件・その他の行" + applied.texts + "件" +
    (applied.notice ? "・お知らせ" : "") + "を反映しました";
  setSaveStatus("AI仮入力を反映しました");
  alert("AI仮入力を反映しました。\n" + summary + "。\n内容を確認して、必要なところを直してください。");
}

function importAIInputText(text) {
  let data;
  try {
    data = WEEKLY_PLAN.parseAIInputText(text);
  } catch (error) {
    alert("仮入力JSONを読み込めませんでした。\n理由：" + error.message + "\n週案は変更していません。");
    return { ok: false, errors: [error.message] };
  }
  const state = WEEKLY_STATE.state;
  const result = WEEKLY_PLAN.validateAIInput(data, state);
  if (result.errors.length) {
    alert("仮入力JSONに問題があるため、反映していません。\n\n・" + result.errors.join("\n・") +
      "\n\n直してから、もう一度読み込んでください。");
    return { ok: false, errors: result.errors };
  }
  const plan = result.plan;
  const diff = WEEKLY_PLAN.buildAIInputDiff(state, plan);
  if (!diff.length) {
    alert("仮入力の内容は、今の週案と同じでした。変更はありません。");
    return { ok: true, applied: { lessons: 0, texts: 0, notice: false }, diff: diff };
  }
  if (!showAIInputDiffModal(plan, diff)) {
    // 差分モーダルが無い環境では、件数確認に落とす。
    const overwrites = diff.filter(function(entry) { return entry.overwrite; }).length;
    if (!confirm(diff.length + "件を変更します（上書き" + overwrites + "件）。続けますか？")) {
      setSaveStatus("AI仮入力をキャンセルしました");
      return { ok: false, cancelled: true, diff: diff };
    }
    pendingAIInputPlan = plan;
    applyPendingAIInput();
    return { ok: true, diff: diff };
  }
  return { ok: true, pending: true, diff: diff };
}

async function handleAIInputFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    importAIInputText(text);
  } catch (error) {
    alert("仮入力JSONファイルを読み込めませんでした。文字コードとファイル形式を確認してください。");
  } finally {
    const input = document.getElementById("aiInputFile");
    if (input) input.value = "";
  }
}

async function copyAIInputPrompt() {
  const prompt = WEEKLY_PLAN.buildAIInputPrompt(WEEKLY_STATE.state);
  try {
    await navigator.clipboard.writeText(prompt);
    setSaveStatus("AIへの頼み方をコピーしました");
    alert("AIへの頼み方をコピーしました。\n普段使っているAIに貼り付けて、週案の内容を伝えてください。返ってきたJSONをここに貼り付けると反映できます。");
  } catch (error) {
    const textarea = document.getElementById("aiInputText");
    if (textarea) {
      textarea.value = prompt;
      textarea.focus();
      textarea.select();
    }
    alert("自動でコピーできなかったため、頼み方を入力欄に表示しました。選択してコピーしてください。");
  }
}

function downloadAIInputExample() {
  const example = WEEKLY_PLAN.buildAIInputExample(WEEKLY_STATE.state);
  downloadText("AI仮入力の記入例.json", JSON.stringify(example, null, 2), "application/json;charset=utf-8");
  setSaveStatus("記入例を書き出しました");
}

function importAnnualUnitsText(text) {
  let data;
  try {
    data = WEEKLY_PLAN.parseAnnualUnitsText(text);
  } catch (error) {
    alert("年間単元JSONを読み込めませんでした。\n理由：" + error.message + "\n取り込んでいる単元は変更していません。");
    return { ok: false, errors: [error.message] };
  }
  const state = WEEKLY_STATE.state;
  const result = WEEKLY_PLAN.validateAnnualUnits(data);
  if (result.errors.length) {
    alert("年間単元JSONに問題があるため、取り込んでいません。\n\n・" + result.errors.join("\n・") +
      "\n\n直してから、もう一度取り込んでください。");
    return { ok: false, errors: result.errors };
  }
  const plan = result.plan;
  let mode = "replace";
  const existing = WEEKLY_PLAN.existingAnnualUnitSubjects(state, plan);
  if (existing.length) {
    const detail = existing.map(function(entry) {
      return entry.subject + "（すでに" + entry.existing + "単元 → 今回" + entry.incoming + "単元）";
    }).join("、");
    const replace = confirm(detail + "がすでに取り込まれています。\n\n" +
      "取り込んだ内容で置き換えますか？\n" +
      "・OK → 置き換える（その教科の既存の単元は消えます）\n" +
      "・キャンセル → 次に「追加」を選べます");
    if (!replace) {
      const append = confirm("既存の単元を残して、重複しない単元だけを追加しますか？\n" +
        "・OK → 追加する\n・キャンセル → 取り込みをやめる");
      if (!append) {
        setSaveStatus("年間単元の取り込みをキャンセルしました");
        return { ok: false, cancelled: true };
      }
      mode = "append";
    }
  }
  const applied = WEEKLY_PLAN.applyAnnualUnits(state, plan, mode);
  WEEKLY_STATE.queueSave();
  const textarea = document.getElementById("annualUnitsText");
  if (textarea) textarea.value = "";
  renderAllWithSelection();
  const contentCount = plan.subjects.reduce(function(sum, entry) {
    return sum + entry.units.reduce(function(unitSum, unit) {
      return unitSum + (Array.isArray(unit.contents)
        ? unit.contents.filter(function(text) { return String(text || "").trim(); }).length : 0);
    }, 0);
  }, 0);
  const summary = applied.subjects.join("・") + "の単元" + applied.units + "件を" +
    (applied.mode === "append" ? "追加しました" : "取り込みました") +
    (applied.skipped ? "（重複する" + applied.skipped + "件は追加していません）" : "") +
    (contentCount ? "。学習内容は" + contentCount + "件入っています" : "");
  setSaveStatus("年間単元を取り込みました");
  alert("年間単元を取り込みました。\n" + summary +
    "。\n単元名の候補と「取り込んだ年間単元」の一覧で確認できます。" +
    "\n学期の途中から使い始める場合は、一覧の「ここまで進んだ」で進捗を確定できます。");
  return { ok: true, applied: applied };
}

async function handleAnnualUnitsFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    importAnnualUnitsText(text);
  } catch (error) {
    alert("年間単元JSONファイルを読み込めませんでした。文字コードとファイル形式を確認してください。");
  } finally {
    const input = document.getElementById("annualUnitsFile");
    if (input) input.value = "";
  }
}

async function copyAnnualUnitsPrompt() {
  const prompt = WEEKLY_PLAN.buildAnnualUnitsPrompt(WEEKLY_STATE.state);
  try {
    await navigator.clipboard.writeText(prompt);
    setSaveStatus("年間単元用の頼み方をコピーしました");
    alert("年間単元用の頼み方をコピーしました。\n普段使っているAIに、教科書の年間指導計画のページやPDFと一緒に渡してください。返ってきたJSONをここに貼り付けると取り込めます。");
  } catch (error) {
    const textarea = document.getElementById("annualUnitsText");
    if (textarea) {
      textarea.value = prompt;
      textarea.focus();
      textarea.select();
    }
    alert("自動でコピーできなかったため、頼み方を入力欄に表示しました。選択してコピーしてください。");
  }
}

function downloadAnnualUnitsExample() {
  const example = WEEKLY_PLAN.buildAnnualUnitsExample();
  downloadText("年間単元の記入例.json", JSON.stringify(example, null, 2), "application/json;charset=utf-8");
  setSaveStatus("記入例を書き出しました");
}

function deleteAnnualUnit(subject, name, month) {
  if (!confirm(subject + "「" + name + "」（" + month + "月の目安）を削除しますか？")) return;
  if (WEEKLY_PLAN.removeAnnualUnit(WEEKLY_STATE.state, subject, name, month)) {
    WEEKLY_STATE.queueSave();
    renderAllWithSelection();
    setSaveStatus("年間単元を削除しました");
  }
}

function deleteAnnualUnitsSubject(subject) {
  const list = WEEKLY_STATE.state.annualUnits && WEEKLY_STATE.state.annualUnits[subject];
  const count = Array.isArray(list) ? list.length : 0;
  if (!count) return;
  if (!confirm(subject + "の年間単元" + count + "件をすべて削除しますか？\n週案に入力済みの単元名は消えません。")) return;
  WEEKLY_PLAN.removeAnnualUnitsSubject(WEEKLY_STATE.state, subject);
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus(subject + "の年間単元を削除しました");
}


function saveUnitProgress(subject) {
  const form = document.querySelector(
    '[data-unit-progress-subject="' + CSS.escape(subject) + '"]');
  if (!form) return;
  const unitSelect = form.querySelector("[data-unit-progress-unit]");
  const countInput = form.querySelector("[data-unit-progress-count]");
  const unitName = unitSelect ? String(unitSelect.value || "").trim() : "";
  const doneCount = countInput ? Number(countInput.value) : NaN;
  if (!unitName) {
    alert("単元を選んでください。");
    return;
  }
  if (!Number.isInteger(doneCount) || doneCount < 0 || doneCount > 500) {
    alert("「何時間目まで」は0〜500の整数で入力してください。");
    return;
  }
  const unit = WEEKLY_PLAN.annualUnitByName(WEEKLY_STATE.state, subject, unitName);
  if (!unit) {
    alert("その単元は年間単元の一覧にありません。画面を更新してから、もう一度お試しください。");
    return;
  }
  if (!WEEKLY_STATE.state.unitProgress ||
      typeof WEEKLY_STATE.state.unitProgress !== "object" ||
      Array.isArray(WEEKLY_STATE.state.unitProgress)) {
    WEEKLY_STATE.state.unitProgress = {};
  }
  WEEKLY_STATE.state.unitProgress[subject] = {
    unitName: unitName,
    month: unit.month,
    doneCount: doneCount
  };
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus(subject + "の進捗を確定しました（「" + unitName + "」" + doneCount + "時間目まで）");
}

function clearUnitProgress(subject) {
  if (!WEEKLY_STATE.state.unitProgress ||
      !WEEKLY_STATE.state.unitProgress[subject]) return;
  if (!confirm(subject + "の進捗の確定を消しますか？\\n週案に入力済みのコマは消えません。")) return;
  delete WEEKLY_STATE.state.unitProgress[subject];
  WEEKLY_STATE.queueSave();
  renderAllWithSelection();
  setSaveStatus(subject + "の進捗の確定を消しました");
}

function bindEditorEvents() {
  buildSubjectStampBar();
  setViewMode(document.body && document.body.dataset && document.body.dataset.viewMode === "print"
    ? "print" : "input");

  // スタンプが選ばれている間は、コマ内のプルダウンや入力欄を開かずに教科を入れる。
  document.addEventListener("mousedown", function(event) {
    if (!armedSubjectStamp || viewMode !== "input") return;
    const cell = event.target.closest ? event.target.closest(".plan-cell") : null;
    if (!cell) return;
    const row = WEEKLY_PLAN.getRowDef(cell.dataset.rowId);
    if (!row || row.type !== "lesson") return;
    if (WEEKLY_PLAN.getAnnualHolidayForDate(WEEKLY_STATE.state, cell.dataset.date)) return;
    event.preventDefault();
  });

  document.addEventListener("click", function(event) {
    const helpButton = event.target.closest("[data-help-topic]");
    if (helpButton) {
      showHelpPopover(helpButton.dataset.helpTopic, helpButton);
      return;
    }
    if (event.target.closest("#helpPopoverClose")) {
      hideHelpPopover();
      return;
    }
    if (!event.target.closest("#helpPopover")) hideHelpPopover();

    const unitProgressSave = event.target.closest("[data-unit-progress-save]");
    if (unitProgressSave) {
      saveUnitProgress(unitProgressSave.dataset.unitProgressSave);
      return;
    }
    const unitProgressClear = event.target.closest("[data-unit-progress-clear]");
    if (unitProgressClear) {
      clearUnitProgress(unitProgressClear.dataset.unitProgressClear);
      return;
    }

    const viewModeButton = event.target.closest("[data-view-mode-button]");
    if (viewModeButton) {
      setViewMode(viewModeButton.dataset.viewModeButton);
      return;
    }

    const stampButton = event.target.closest("[data-subject-stamp]");
    if (stampButton) {
      const subject = stampButton.dataset.subjectStamp;
      setArmedSubjectStamp(armedSubjectStamp === subject ? "" : subject);
      setSaveStatus(armedSubjectStamp
        ? armedSubjectStamp + "を選んでいます。コマを押すと入ります（もう一度押すと解除）"
        : "教科スタンプを解除しました");
      return;
    }

    const dashboardTab = event.target.closest("[data-dashboard-tab]");
    if (dashboardTab) {
      const editorPanel = document.getElementById("editorPanel");
      const pane = dashboardTab.dataset.dashboardTab;
      if (editorPanel && ["input", "bulk", "hours", "schedule", "settings"].includes(pane)) {
        const settingsPanel = document.querySelector(".settings-panel");
        if (settingsPanel) settingsPanel.scrollTop = 0;
        editorPanel.dataset.activePane = pane;
        editorPanel.querySelectorAll("[data-dashboard-tab]").forEach(function(button) {
          const active = button.dataset.dashboardTab === pane;
          button.classList.toggle("active", active);
          button.setAttribute("aria-pressed", active ? "true" : "false");
        });
      }
      return;
    }

    const notice = event.target.closest(".notice-footer");
    if (notice) {
      selectCell("__week__", "notice");
      if (event.target.closest(".inline-notice")) return;
      const input = notice.querySelector(".inline-notice");
      if (input) input.focus();
      return;
    }

    const cell = event.target.closest(".plan-cell");
    if (cell) {
      if (armedSubjectStamp && viewMode === "input" &&
          stampSubjectToCell(cell.dataset.date, cell.dataset.rowId)) {
        return;
      }
      selectCell(cell.dataset.date, cell.dataset.rowId);
      return;
    }

    const subjectQuick = event.target.closest("[data-subject-quick]");
    if (subjectQuick && selectedCell) {
      const row = WEEKLY_PLAN.getRowDef(selectedCell.rowId);
      if (row && row.type === "lesson") {
        updateSelectedLessonField("subject", subjectQuick.dataset.subjectQuick);
      }
      return;
    }

    if (event.target.closest("#clearCell")) {
      clearSelectedCell();
      return;
    }

    if (event.target.closest("#copyUnitWeek")) {
      copyUnitToSameSubject();
      return;
    }

    if (event.target.closest("#bulkUnitPlace")) {
      placeBulkUnit();
      return;
    }

    if (event.target.closest("#copyPreviousWeekLessons")) {
      openCopyWeekModal();
      return;
    }

    if (event.target.closest("#moveLessonButton")) {
      moveSelectedLesson();
      return;
    }

    if (event.target.closest("#openSettings")) {
      openSettingsModal();
      return;
    }

    if (event.target.closest("#sideAnnual")) {
      openAnnualModal();
      return;
    }

    if (event.target.closest("#sideTimetable")) {
      if (window.WEEKLY_TIMETABLE && WEEKLY_TIMETABLE.renderTimetableModal) WEEKLY_TIMETABLE.renderTimetableModal();
      return;
    }

    if (event.target.closest("#dashboardExport")) {
      if (window.WEEKLY_FILE && WEEKLY_FILE.exportWeeklyPlan) WEEKLY_FILE.exportWeeklyPlan();
      return;
    }

    if (event.target.closest("#dashboardImport")) {
      const input = document.getElementById("importInput");
      if (input) input.click();
      return;
    }

    if (event.target.closest("#aiPromptCopy")) {
      copyAIInputPrompt();
      return;
    }

    if (event.target.closest("#aiExampleDownload")) {
      downloadAIInputExample();
      return;
    }

    if (event.target.closest("#aiInputApply")) {
      const textarea = document.getElementById("aiInputText");
      importAIInputText(textarea ? textarea.value : "");
      return;
    }

    if (event.target.closest("#aiInputFileButton")) {
      const input = document.getElementById("aiInputFile");
      if (input) input.click();
      return;
    }

    if (event.target.closest("#annualUnitsPromptCopy")) {
      copyAnnualUnitsPrompt();
      return;
    }

    if (event.target.closest("#annualUnitsExampleDownload")) {
      downloadAnnualUnitsExample();
      return;
    }

    if (event.target.closest("#annualUnitsApply")) {
      const textarea = document.getElementById("annualUnitsText");
      importAnnualUnitsText(textarea ? textarea.value : "");
      return;
    }

    if (event.target.closest("#annualUnitsFileButton")) {
      const input = document.getElementById("annualUnitsFile");
      if (input) input.click();
      return;
    }

    const annualUnitDelete = event.target.closest("[data-annual-unit-delete]");
    if (annualUnitDelete) {
      deleteAnnualUnit(
        annualUnitDelete.dataset.annualUnitDelete,
        annualUnitDelete.dataset.annualUnitName,
        Number(annualUnitDelete.dataset.annualUnitMonth)
      );
      return;
    }

    const annualUnitsDeleteSubject = event.target.closest("[data-annual-units-delete-subject]");
    if (annualUnitsDeleteSubject) {
      deleteAnnualUnitsSubject(annualUnitsDeleteSubject.dataset.annualUnitsDeleteSubject);
      return;
    }

    const setupStep = event.target.closest("[data-setup-step]");
    if (setupStep) {
      const step = setupStep.dataset.setupStep;
      if (step === "timetable") {
        if (window.WEEKLY_TIMETABLE && WEEKLY_TIMETABLE.renderTimetableModal) WEEKLY_TIMETABLE.renderTimetableModal();
      } else if (step === "annual") {
        openAnnualModal();
      } else if (step === "hours") {
        openSettingsModal("hours");
      }
      return;
    }

    if (event.target.closest("#setupGuideSkip")) {
      dismissSetupGuide();
      return;
    }

    if (event.target.closest("#setupGuideShow")) {
      showSetupGuide();
      return;
    }

    const autoBackupRestore = event.target.closest("[data-auto-backup-restore]");
    if (autoBackupRestore) {
      restoreAutoBackupFromSettings(autoBackupRestore.dataset.autoBackupRestore);
      return;
    }

    if (event.target.closest("#newSchoolYear")) {
      startNewSchoolYear();
      return;
    }

    if (event.target.closest("#emptyWeekTimetable")) {
      applyTimetableFromBulk();
      return;
    }

    if (event.target.closest("#emptyWeekCopyPrevious")) {
      openCopyWeekModal();
      return;
    }

    if (event.target.closest("#makeNextWeek")) {
      makeNextWeek();
      return;
    }

    if (event.target.closest("#bulkTimetableApply")) {
      applyTimetableFromBulk();
      return;
    }

    const settingsGroupTab = event.target.closest("[data-settings-group-tab]");
    if (settingsGroupTab) {
      WEEKLY_RENDER.renderSettingsModal(WEEKLY_STATE.state, settingsGroupTab.dataset.settingsGroupTab);
      const dialog = document.getElementById("settingsContent");
      if (dialog) dialog.scrollTop = 0;
      return;
    }

    if (event.target.closest("#copyWeekApply")) {
      applyCopyWeekSelection();
      return;
    }

    if (event.target.closest("#copyWeekCancel, #copyWeekClose") || event.target.id === "copyWeekModal") {
      closeCopyWeekModal();
      setSaveStatus("週のコピーをキャンセルしました");
      return;
    }

    if (event.target.closest("#aiDiffApply")) {
      applyPendingAIInput();
      return;
    }

    if (event.target.closest("#aiDiffCancel, #aiDiffClose") || event.target.id === "aiDiffModal") {
      closeAIInputDiffModal();
      setSaveStatus("AI仮入力をキャンセルしました");
      return;
    }

    const rowMoveUp = event.target.closest("[data-row-move-up]");
    if (rowMoveUp) { moveRow(rowMoveUp.dataset.rowMoveUp, -1); return; }

    const rowMoveDown = event.target.closest("[data-row-move-down]");
    if (rowMoveDown) { moveRow(rowMoveDown.dataset.rowMoveDown, 1); return; }

    const rowAdd = event.target.closest("[data-row-add]");
    if (rowAdd) { addCustomRow(rowAdd.dataset.rowAdd); return; }

    const rowRemove = event.target.closest("[data-row-remove]");
    if (rowRemove) { removeCustomRow(rowRemove.dataset.rowRemove); return; }

    if (event.target.closest("#termReset")) {
      WEEKLY_STATE.state.settings.termStarts = { term1: "", term2: "", term3: "" };
      WEEKLY_STATE.state.settings.yearEndDate = "";
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      renderSettingsModalSafe();
      return;
    }

    if (event.target.closest("#settingsClose")) {
      closeSettingsModal();
      return;
    }

    if (event.target.closest("#annualImportHolidays")) {
      importNationalHolidays();
      return;
    }
    if (event.target.closest("#annualCSVTemplate")) {
      downloadAnnualCSVTemplate();
      return;
    }
    if (event.target.closest("#annualCSVExportButton")) {
      downloadAnnualCSVExport();
      return;
    }
    if (event.target.closest("#annualCSVImportButton")) {
      const input = document.getElementById("annualCSVInput");
      if (input) input.click();
      return;
    }
    if (event.target.closest("#annualAdd")) {
      addAnnualEntry();
      return;
    }

    if (event.target.closest("#annualClose")) {
      closeAnnualModal();
      return;
    }

    const annualDelete = event.target.closest("[data-annual-delete]");
    if (annualDelete) {
      deleteAnnualEntry(annualDelete.dataset.annualDelete);
      return;
    }

    const annualSave = event.target.closest("[data-annual-save]");
    if (annualSave) {
      saveAnnualEntry(annualSave.dataset.annualSave);
      return;
    }
  });

  document.addEventListener("keydown", function(event) {
    const target = event.target;
    if (event.key === "Escape" && openHelpTopic) {
      hideHelpPopover();
      return;
    }
    // もどす・すすむ。文字入力中はその欄の標準の取り消しを優先し、
    // モーダルが開いている間も受け付けない（裏側だけ変わるのを避ける）。
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.isComposing) {
      const key = String(event.key || "").toLowerCase();
      const isUndo = key === "z" && !event.shiftKey;
      const isRedo = (key === "z" && event.shiftKey) || key === "y";
      if (isUndo || isRedo) {
        const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
        const inTextField = tag === "input" || tag === "textarea" || tag === "select" ||
          (target && target.isContentEditable);
        const modalOpen = document.querySelector(
          ".settings-modal:not(.hidden), .share-modal:not(.hidden), .timetable-modal:not(.hidden)");
        if (!inTextField && !modalOpen) {
          event.preventDefault();
          if (isUndo) WEEKLY_STATE.undoHistory();
          else WEEKLY_STATE.redoHistory();
          return;
        }
      }
    }
    if (event.key === "Escape" && armedSubjectStamp) {
      setArmedSubjectStamp("");
      setSaveStatus("教科スタンプを解除しました");
      return;
    }
    // Do not intercept Enter while a Japanese IME is confirming a conversion.
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
    if (!target || !target.matches(".inline-unit, .inline-text, .inline-time")) return;
    const moved = moveToAdjacentPlanCell(target, event.shiftKey ? -1 : 1);
    if (moved) event.preventDefault();
  });

  document.addEventListener("input", function(event) {
    const target = event.target;

    if (target.matches(".inline-subject")) {
      // 教科プルダウンは change 側で処理する（input でも反映すると
      // 状態変化の検出ができず、欠課・振替の表示に描き直されない）。
      return;
    }

    if (target.matches(".inline-edit")) {
      updateInlineCellField(target);
      return;
    }

    if (target.id === "inlineNotice") {
      updateSelectedText(target.value);
      return;
    }

    if (target.id === "sideUnit") {
      updateSideLessonField("unit", target.value);
      return;
    }

    if (target.id === "sideNote") {
      updateSideLessonField("note", target.value);
      return;
    }

    if (target.id === "sideContent") {
      updateSideLessonField("content", target.value);
      return;
    }

    if (target.id === "metaGradeClass") return updateMetaField("metaGradeClass", "gradeClass");
    if (target.id === "metaSchoolName") return updateMetaField("metaSchoolName", "schoolName");
    if (target.id === "metaTeacherName") return updateMetaField("metaTeacherName", "teacherName");
    if (target.id === "metaTitle") return updateMetaField("metaTitle", "title");
  });

  document.addEventListener("change", function(event) {
    const target = event.target;

    if (target.matches(".inline-subject")) {
      updateInlineSubject(target);
      return;
    }
    if (target.id === "aiInputFile") {
      const file = target.files && target.files[0];
      handleAIInputFile(file);
      return;
    }
    if (target.id === "annualUnitsFile") {
      const file = target.files && target.files[0];
      handleAnnualUnitsFile(file);
      return;
    }
    if (target.id === "copyWeekSource") {
      if (copyWeekSelection) {
        copyWeekSelection.sourceWeekStart = target.value;
        renderCopyWeekModal();
      }
      return;
    }
    if (target.dataset && target.dataset.copyWeekCategory) {
      if (copyWeekSelection) {
        copyWeekSelection.options[target.dataset.copyWeekCategory] = !!target.checked;
        renderCopyWeekModal();
      }
      return;
    }
    if (target.id === "copyWeekOverwrite") {
      if (copyWeekSelection) {
        copyWeekSelection.options.overwrite = !!target.checked;
        renderCopyWeekModal();
      }
      return;
    }
    if (target.id === "sideUnitSelect") {
      updateSideLessonField("unit", target.value);
      return;
    }
    if (target.id === "sideContentSelect") {
      if (!selectedCell || selectedCell.dateKey === "__week__") return;
      if (!target.value) {
        updateSideLessonField("content", "");
        return;
      }
      if (target.value === "__custom__") return;
      const applied = WEEKLY_PLAN.applyLessonContentChoice(
        WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId, target.value);
      if (!applied) return;
      WEEKLY_STATE.queueSave();
      const cell = WEEKLY_PLAN.getCell(
        WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
      const sideContent = document.getElementById("sideContent");
      if (sideContent) sideContent.value = cell.content || "";
      const cellEl = document.querySelector(
        '.plan-cell[data-date="' + CSS.escape(selectedCell.dateKey) +
        '"][data-row-id="' + CSS.escape(selectedCell.rowId) + '"]');
      if (cellEl) WEEKLY_RENDER.updatePrintLessonView(cellEl, cell);
      syncSideDetailSelects();
      WEEKLY_RENDER.renderSummary(WEEKLY_STATE.state);
      return;
    }
    if (target.id === "bulkUnitSubject") {
      const bulkUnitName = document.getElementById("bulkUnitName");
      if (bulkUnitName) {
        if (typeof bulkUnitName.setAttribute === "function") bulkUnitName.setAttribute("list", WEEKLY_RENDER.unitSuggestionListId(target.value));
      }
      return;
    }
    if (target.id === "annualCSVInput") {
      const file = target.files && target.files[0];
      handleAnnualCSVFile(file);
      return;
    }

    if (target.id === "metaWeekStart") {
      if (!target.value) {
        // An empty date input must not silently jump the plan back to 1900.
        target.value = WEEKLY_STATE.state.meta.weekStart;
        return;
      }
      WEEKLY_STATE.setWeekStart(target.value);
      clearSelection();
      renderSettingsModalSafe();
      return;
    }

    if (target.dataset.weekday !== undefined) {
      setWeekday(Number(target.dataset.weekday), target.checked);
      return;
    }

    if (target.dataset.rowLabel) {
      setRowLabel(target.dataset.rowLabel, target.value);
      return;
    }

    if (target.dataset.rowVisible) {
      setRowVisible(target.dataset.rowVisible, target.checked);
      return;
    }

    if (target.dataset.annualHours) {
      const subject = target.dataset.annualHours;
      const raw = target.value.trim();
      if (!WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === subject; })) return;
      if (!WEEKLY_STATE.state.settings.annualHours || typeof WEEKLY_STATE.state.settings.annualHours !== "object") {
        WEEKLY_STATE.state.settings.annualHours = {};
      }
      if (raw === "") {
        delete WEEKLY_STATE.state.settings.annualHours[subject];
      } else {
        const hours = Number(raw);
        if (!Number.isInteger(hours) || hours < 0 || hours > 2000) {
          alert("0〜2000時間の整数で入力してください。");
          target.value = WEEKLY_STATE.state.settings.annualHours[subject] === undefined ? "" : String(WEEKLY_STATE.state.settings.annualHours[subject]);
          return;
        }
        WEEKLY_STATE.state.settings.annualHours[subject] = hours;
        target.value = String(hours);
      }
      WEEKLY_STATE.queueSave();
      // Keep the settings modal intact to preserve its scroll position while editing.
      renderAllWithSelection();
      return;
    }

    if (target.id === "sideStatus") {
      if (!selectedCell || selectedCell.dateKey === "__week__") return;
      const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
      WEEKLY_PLAN.setLessonStatus(cell, target.value);
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.id === "sideOriginalSubject") {
      if (!selectedCell || selectedCell.dateKey === "__week__") return;
      const cell = WEEKLY_PLAN.getCell(WEEKLY_STATE.state, selectedCell.dateKey, selectedCell.rowId);
      cell.originalSubject = WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === target.value; })
        ? target.value : "";
      if (cell.status === "absent") cell.subject = cell.originalSubject;
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.classList && target.classList.contains("day-type-input")) {
      WEEKLY_PLAN.setDayType(WEEKLY_STATE.state, target.dataset.dayTypeDate, target.value);
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.dataset.initialHours) {
      const subject = target.dataset.initialHours;
      const raw = target.value.trim();
      if (!WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === subject; })) return;
      if (!WEEKLY_STATE.state.settings.initialHours || typeof WEEKLY_STATE.state.settings.initialHours !== "object") {
        WEEKLY_STATE.state.settings.initialHours = {};
      }
      if (raw === "") {
        delete WEEKLY_STATE.state.settings.initialHours[subject];
      } else {
        const hours = Number(raw);
        if (!Number.isInteger(hours) || hours < 0 || hours > 2000) {
          alert("0〜2000時間の整数で入力してください。");
          target.value = WEEKLY_STATE.state.settings.initialHours[subject] === undefined ? "" : String(WEEKLY_STATE.state.settings.initialHours[subject]);
          return;
        }
        if (hours === 0) delete WEEKLY_STATE.state.settings.initialHours[subject];
        else WEEKLY_STATE.state.settings.initialHours[subject] = hours;
        target.value = String(hours);
      }
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.id === "initialHoursDate") {
      WEEKLY_STATE.state.settings.initialHoursDate =
        WEEKLY_PLAN.isValidISODate(target.value) ? target.value : "";
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.dataset.countSubject) {
      const subject = target.dataset.countSubject;
      if (!WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === subject; })) return;
      if (!WEEKLY_STATE.state.settings.countSubjects || typeof WEEKLY_STATE.state.settings.countSubjects !== "object") {
        WEEKLY_STATE.state.settings.countSubjects = {};
      }
      WEEKLY_STATE.state.settings.countSubjects[subject] = !!target.checked;
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      return;
    }

    if (target.name === "termSystem") {
      WEEKLY_STATE.state.settings.termSystem = target.value === "2" ? "2" : "3";
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      renderSettingsModalSafe();
      return;
    }

    if (target.dataset.termStart) {
      if (!WEEKLY_STATE.state.settings.termStarts || typeof WEEKLY_STATE.state.settings.termStarts !== "object") {
        WEEKLY_STATE.state.settings.termStarts = { term1: "", term2: "", term3: "" };
      }
      WEEKLY_STATE.state.settings.termStarts[target.dataset.termStart] =
        WEEKLY_PLAN.isValidISODate(target.value) ? target.value : "";
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      renderSettingsModalSafe();
      return;
    }

    if (target.id === "yearEndDate") {
      WEEKLY_STATE.state.settings.yearEndDate =
        WEEKLY_PLAN.isValidISODate(target.value) ? target.value : "";
      WEEKLY_STATE.queueSave();
      renderAllWithSelection();
      renderSettingsModalSafe();
      return;
    }

    if (target.name === "printOrientation") {
      WEEKLY_STATE.state.settings.printOrientation = target.value;
      WEEKLY_STATE.queueSave();
      updatePrintOrientationStyle();
      WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
      renderSettingsModalSafe();
      return;
    }

    if (target.name === "showLessonContentInPrint" || target.name === "showUnitProgressInPrint") {
      WEEKLY_STATE.state.settings[target.name] = target.value === "show";
      WEEKLY_STATE.queueSave();
      WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
      renderSettingsModalSafe();
      return;
    }

    if (target.name === "printFontSize" || target.name === "printMargin" || target.name === "holidayDisplay" || target.name === "printTheme") {
      WEEKLY_STATE.state.settings[target.name] = target.value;
      WEEKLY_STATE.queueSave();
      updatePrintOrientationStyle();
      WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
      renderSettingsModalSafe();
      return;
    }

  });
}

window.WEEKLY_EDITOR = {
  importAIInputText,
  importAnnualUnitsText,
  parseAnnualCSV,
  serializeAnnualCSV,
  importAnnualCSVText,
  restoreAutoBackupFromSettings,
  importNationalHolidays,
  makeNextWeek,
  openCopyWeekModal,
  applyCopyWeekSelection,
  setViewMode,
  getViewMode,
  setArmedSubjectStamp,
  getArmedSubjectStamp,
  stampSubjectToCell,
  bindEditorEvents,
  getSelectedCell,
  clearSelection,
  renderAllWithSelection
};
