// 前の週からコピー・一括入力・来週を作る。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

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
