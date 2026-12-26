// AI仮入力の差分確認・年間単元の取り込み・進捗確定。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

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
