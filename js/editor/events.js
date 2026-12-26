// 画面全体のイベント配線。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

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

    if (event.target.closest("#subjectVisibilityReset")) {
      WEEKLY_STATE.state.settings.subjectVisibility = {};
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

    if (target.dataset.subjectVisible) {
      const subject = target.dataset.subjectVisible;
      if (!WEEKLY_PLAN.SUBJECTS.some(function(item) { return item.id === subject; })) return;
      if (!WEEKLY_STATE.state.settings.subjectVisibility || typeof WEEKLY_STATE.state.settings.subjectVisibility !== "object") {
        WEEKLY_STATE.state.settings.subjectVisibility = {};
      }
      WEEKLY_STATE.state.settings.subjectVisibility[subject] = !!target.checked;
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

    if (target.name === "printFontSize" || target.name === "printMargin" || target.name === "holidayDisplay" || target.name === "printTheme" || target.name === "printIllustration") {
      WEEKLY_STATE.state.settings[target.name] = target.value;
      WEEKLY_STATE.queueSave();
      updatePrintOrientationStyle();
      WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
      renderSettingsModalSafe();
      return;
    }

  });
}
