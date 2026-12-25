
function updatePrintOrientationStyle() {
  let style = document.getElementById("printOrientationStyle");
  if (!style) {
    style = document.createElement("style");
    style.id = "printOrientationStyle";
    document.head.appendChild(style);
  }
  const orientation = WEEKLY_STATE.state.settings.printOrientation === "landscape" ? "landscape" : "portrait";
  const margin = WEEKLY_STATE.state.settings.printMargin === "narrow" ? "4mm" : "7mm";
  style.textContent = "@media print { @page { size: A4 " + orientation + "; margin: " + margin + "; } }";
}

function currentWeekLabel() {
  const start = WEEKLY_PLAN.fromISODate(WEEKLY_STATE.state.meta.weekStart);
  const dates = WEEKLY_PLAN.getWeekDatesFromState(WEEKLY_STATE.state);
  const end = dates.length ? dates[dates.length - 1] : start;
  return WEEKLY_RENDER.formatWeekLabel(WEEKLY_STATE.state.meta.weekStart) + " " +
    (start.getMonth() + 1) + "/" + start.getDate() + "（月）〜" +
    (end.getMonth() + 1) + "/" + end.getDate() + "（" +
    ["日","月","火","水","木","金","土"][end.getDay()] + "）";
}

function updateHeader() {
  const label = document.getElementById("currentWeekLabel");
  if (label) label.textContent = currentWeekLabel();

  const todayButton = document.getElementById("todayButton");
  if (todayButton) {
    todayButton.classList.toggle("active", WEEKLY_STATE.state.meta.weekStart === WEEKLY_PLAN.toISODate(WEEKLY_PLAN.getMonday()));
  }
}

function getPreviewZoom() {
  try {
    const raw = Number(localStorage.getItem("tt-sensei-weekly-plan-preview-zoom"));
    return Number.isFinite(raw) && raw >= 70 && raw <= 110 ? raw : 90;
  } catch (error) {
    return 90;
  }
}

function applyPreviewZoom(value) {
  const zoom = Math.min(110, Math.max(70, Number(value) || 82));
  const preview = document.getElementById("planPreview");
  const input = document.getElementById("previewZoom");
  const output = document.getElementById("previewZoomValue");

  if (preview) preview.style.setProperty("--preview-zoom", String(zoom / 100));
  if (input) input.value = String(zoom);
  if (output) output.value = zoom + "%";
  if (output) output.textContent = zoom + "%";

  if (!document.body.classList.contains("share-view")) {
    try {
      localStorage.setItem("tt-sensei-weekly-plan-preview-zoom", String(zoom));
    } catch (error) {
      // Preview zoom is a convenience preference; storage failure must not break editing.
    }
  }
}

function bindPreviewZoom() {
  const input = document.getElementById("previewZoom");
  if (!input) return;

  applyPreviewZoom(getPreviewZoom());

  input.addEventListener("input", function(event) {
    applyPreviewZoom(event.target.value);
  });

  input.addEventListener("change", function(event) {
    applyPreviewZoom(event.target.value);
  });
}

function updateHistoryButtons() {
  const status = WEEKLY_STATE.historyStatus
    ? WEEKLY_STATE.historyStatus()
    : { canUndo: false, canRedo: false };
  const undoButton = document.getElementById("undoButton");
  const redoButton = document.getElementById("redoButton");
  if (undoButton) undoButton.disabled = !status.canUndo;
  if (redoButton) redoButton.disabled = !status.canRedo;
}

function renderApp() {
  updatePrintOrientationStyle();
  WEEKLY_RENDER.renderPreview(WEEKLY_STATE.state);
  WEEKLY_RENDER.renderSidebar(WEEKLY_STATE.state, WEEKLY_EDITOR.getSelectedCell());
  applyPreviewZoom(getPreviewZoom());
  updateHeader();
  updateHistoryButtons();
}

function clearCurrentWeek() {
  if (!confirm("今週の入力をすべて空にします。よろしいですか？")) return;
  if (!WEEKLY_STATE.ensureAutoBackup("週を空にする前")) return;
  const start = WEEKLY_PLAN.fromISODate(WEEKLY_STATE.state.meta.weekStart);
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    WEEKLY_STATE.state.cells[WEEKLY_PLAN.toISODate(d)] = {};
  }
  WEEKLY_PLAN.setWeekNotice(WEEKLY_STATE.state, "");
  WEEKLY_STATE.queueSave();
  window.WEEKLY_EDITOR.clearSelection();
}

function requestPrint() {
  const state = WEEKLY_STATE.state;
  const warnings = WEEKLY_PLAN.collectPrintWarnings(state);
  const notes = [];
  if (warnings.length) {
    const subjectEmpty = warnings.filter(function(w) { return w.kind === "subject"; }).length;
    const unitEmpty = warnings.length - subjectEmpty;
    const examples = warnings.slice(0, 5).map(function(w) {
      return "・" + w.label + (w.kind === "subject" ? "：教科が空" : "：単元名が空");
    }).join("\n");
    notes.push("空のコマが" + warnings.length + "件あります" +
      (subjectEmpty ? "（教科が空 " + subjectEmpty + "件" : "（") +
      (unitEmpty ? (subjectEmpty ? "・" : "") + "単元名が空 " + unitEmpty + "件" : "") + "）。\n" +
      examples + (warnings.length > 5 ? "\n・ほか" + (warnings.length - 5) + "件" : ""));
  }
  // 自動縮小の下限でも1枚に収まらない見込みなら、そのことも知らせる（内容は切らない）。
  if (window.WEEKLY_RENDER && WEEKLY_RENDER.estimatePrintHeightMm && WEEKLY_RENDER.printScaleForState) {
    const landscape = state.settings.printOrientation === "landscape";
    const printable = (landscape ? 210 : 297) - (state.settings.printMargin === "narrow" ? 8 : 14);
    const height = WEEKLY_RENDER.estimatePrintHeightMm(state) * WEEKLY_RENDER.printScaleForState(state);
    if (height > printable + 0.5) {
      notes.push("内容が多いため、自動で縮小してもA4" + (landscape ? "横" : "縦") +
        "1枚に収まらず、2枚目へ流れる見込みです。内容が切れることはありません。");
    }
  }
  if (notes.length &&
      !confirm("印刷前の確認\n\n" + notes.join("\n\n") + "\n\nこのまま印刷しますか？")) {
    setSaveStatus("印刷をキャンセルしました");
    return;
  }
  setSaveStatus("印刷画面を開いています");
  window.print();
}

function goToToday() {
  WEEKLY_STATE.setWeekStart(WEEKLY_PLAN.toISODate(WEEKLY_PLAN.getMonday()));
  if (window.WEEKLY_EDITOR && WEEKLY_EDITOR.clearSelection) WEEKLY_EDITOR.clearSelection();
  else renderApp();
}

function bindAppEvents() {
  document.getElementById("prevWeek").addEventListener("click", function() {
    WEEKLY_STATE.shiftWeek(-1);
    WEEKLY_EDITOR.clearSelection();
  });

  document.getElementById("nextWeek").addEventListener("click", function() {
    WEEKLY_STATE.shiftWeek(1);
    WEEKLY_EDITOR.clearSelection();
  });

  document.getElementById("todayButton").addEventListener("click", goToToday);

  const headerSettings = document.getElementById("openSettingsHeader");
  if (headerSettings) headerSettings.addEventListener("click", openSettingsModal);

  const annualButton = document.getElementById("annualButton");
  if (annualButton) annualButton.addEventListener("click", openAnnualModal);

  document.getElementById("newWeekButton").addEventListener("click", clearCurrentWeek);

  const undoButton = document.getElementById("undoButton");
  if (undoButton) undoButton.addEventListener("click", function() {
    WEEKLY_STATE.undoHistory();
  });
  const redoButton = document.getElementById("redoButton");
  if (redoButton) redoButton.addEventListener("click", function() {
    WEEKLY_STATE.redoHistory();
  });
  window.addEventListener("weekly-plan:history", updateHistoryButtons);

  document.getElementById("printButton").addEventListener("click", requestPrint);

  const closeShare = document.getElementById("shareClose");
  if (closeShare) closeShare.addEventListener("click", function() {
    document.getElementById("shareModal").classList.add("hidden");
  });

  window.addEventListener("weekly-plan:state", renderApp);

  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
      const modal = document.getElementById("shareModal");
      if (modal) modal.classList.add("hidden");
      const aiDiff = document.getElementById("aiDiffModal");
      if (aiDiff) aiDiff.classList.add("hidden");
      closeSettingsModal();
      closeAnnualModal();
    }
  });
}


function exposeRecoveryCopyIfAvailable() {
  const recoveryKey = STORAGE_KEY + "-recovery";
  let recoveryData = null;
  try {
    recoveryData = localStorage.getItem(recoveryKey);
  } catch (error) {
    return;
  }
  if (!recoveryData) return;

  const actions = document.querySelector(".header-actions");
  const shareButton = document.getElementById("shareButton");
  if (!actions || document.getElementById("recoveryExportButton")) return;

  const button = document.createElement("button");
  button.id = "recoveryExportButton";
  button.type = "button";
  button.className = "header-button";
  button.textContent = "復旧データ保存";
  button.title = "以前の保存データに問題があったときの復旧用コピーを書き出します";
  button.setAttribute("aria-label", "復旧用の保存データを書き出す");
  button.addEventListener("click", function() {
    let raw = null;
    try {
      raw = localStorage.getItem(recoveryKey);
    } catch (error) {
      alert("復旧用データを読み出せませんでした。端末の保存領域を確認してください。");
      return;
    }
    if (!raw) {
      button.remove();
      setSaveStatus("復旧用データは見つかりませんでした");
      return;
    }
    if (!confirm("以前の保存データの復旧用コピーを書き出します。データに破損がある場合、読み込みできないことがあります。続けますか？")) return;
    const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    downloadText("週案_復旧用データ_" + date + ".json", raw, "application/json;charset=utf-8");
    setSaveStatus("復旧用データを書き出しました");
  });
  const shareGroup = shareButton && shareButton.parentElement ? shareButton.parentElement : actions;
  if (shareButton) shareGroup.insertBefore(button, shareButton);
  else shareGroup.appendChild(button);
}

function startApp() {
  const shareMode = WEEKLY_SHARE.loadShareStateFromURL();

  if (shareMode === "view") {
    // A shared URL is a read-only preview. Do not bind editing, import, reset,
    // timetable, Drive, or week-navigation actions in this mode.
    document.body.classList.add("share-view");
    updateHistoryButtons();
    const printButton = document.getElementById("printButton");
    if (printButton) {
      printButton.addEventListener("click", function() {
        window.print();
      });
    }
    renderApp();
    return;
  }

  exposeRecoveryCopyIfAvailable();
  WEEKLY_EDITOR.bindEditorEvents();
  WEEKLY_TIMETABLE.bindTimetableEvents();
  WEEKLY_FILE.bindFileEvents();
  WEEKLY_SHARE.bindShareEvents();
  WEEKLY_DRIVE.bindDriveEvents();
  bindPreviewZoom();
  bindAppEvents();
  renderApp();
}

startApp();
