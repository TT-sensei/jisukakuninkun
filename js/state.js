const STORAGE_KEY = "tt-sensei-weekly-plan-v2";
const AUTO_BACKUP_KEY = STORAGE_KEY + "-auto-backups";
const AUTO_BACKUP_LIMIT = 5;

function loadLocalState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.warn("端末保存データを読み込めませんでした", error);
    setSaveStatus("端末保存を利用できません");
    return WEEKLY_PLAN.defaultState();
  }

  if (!raw) return WEEKLY_PLAN.defaultState();

  try {
    return WEEKLY_PLAN.normalizeState(JSON.parse(raw));
  } catch (error) {
    console.warn("週案データの読み込みに失敗しました", error);
    // Keep a recovery copy before a later successful save replaces the damaged record.
    try {
      if (!localStorage.getItem(STORAGE_KEY + "-recovery")) {
        localStorage.setItem(STORAGE_KEY + "-recovery", raw);
      }
    } catch (backupError) {
      console.warn("週案データの復旧用コピーを保存できませんでした", backupError);
    }
    setSaveStatus("保存データに問題があります（復旧用コピーを保持しました）");
    return WEEKLY_PLAN.defaultState();
  }
}

let appState = loadLocalState();
let persistenceSuspended = false;


// ---- もどす・すすむ（取り消し・やり直し） ----
// 状態全体のスナップショットを履歴に積む。入力の連続（キー入力など）は
// 短い間隔でまとめて1手にし、「週を空にする」やコピーのような大きな操作も
// 1手で戻せるようにする。自動バックアップ（控え）とは別の仕組みで、
// 控えは今までどおり破壊的な操作の直前に残す。
// 週の移動だけでは履歴に積まない（もどすで週を行き来しないため）。
// 別タブの保存を取り込んだときは履歴を捨てる（相手の入力を消さないため）。
const HISTORY_LIMIT = 30;
const HISTORY_TOTAL_CHARS_LIMIT = 6000000;
const HISTORY_BURST_MS = 1000;
let undoStack = [];
let redoStack = [];
let historySnapshot = JSON.stringify(appState);
let historyBurstTimer = null;

function snapshotWithoutWeekStart(snapshot) {
  try {
    const parsed = JSON.parse(snapshot);
    if (parsed && parsed.meta) delete parsed.meta.weekStart;
    return JSON.stringify(parsed);
  } catch (error) {
    return snapshot;
  }
}

function trimHistoryStack(stack) {
  while (stack.length > HISTORY_LIMIT) stack.shift();
  let total = stack.reduce(function(sum, entry) { return sum + entry.length; }, 0);
  while (stack.length > 1 && total > HISTORY_TOTAL_CHARS_LIMIT) {
    total -= stack[0].length;
    stack.shift();
  }
}

function notifyHistoryChanged() {
  if (typeof window !== "undefined" && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent("weekly-plan:history"));
  }
}

function historyStatus() {
  return {
    canUndo: !persistenceSuspended && undoStack.length > 0,
    canRedo: !persistenceSuspended && redoStack.length > 0,
    undoCount: undoStack.length,
    redoCount: redoStack.length
  };
}

function resetHistory() {
  undoStack = [];
  redoStack = [];
  if (historyBurstTimer !== null) {
    clearTimeout(historyBurstTimer);
    historyBurstTimer = null;
  }
  historySnapshot = JSON.stringify(appState);
  notifyHistoryChanged();
}

// 変更が起きたことを履歴へ知らせる。queueSave から呼ばれる。
// 変更前のスナップショット（historySnapshot）を1手として積む。
function recordHistoryChange() {
  if (persistenceSuspended) return;
  const current = JSON.stringify(appState);
  if (current === historySnapshot) return;
  if (snapshotWithoutWeekStart(current) === snapshotWithoutWeekStart(historySnapshot)) {
    // 週の移動だけ。履歴には積まず、基準だけ進める。
    historySnapshot = current;
    return;
  }
  if (historyBurstTimer === null) {
    undoStack.push(historySnapshot);
    trimHistoryStack(undoStack);
    redoStack = [];
    notifyHistoryChanged();
  }
  clearTimeout(historyBurstTimer);
  historyBurstTimer = setTimeout(function() {
    historyBurstTimer = null;
    historySnapshot = JSON.stringify(appState);
  }, HISTORY_BURST_MS);
}

function applyHistorySnapshot(snapshot) {
  // スナップショットの週へ戻る。「来週を作る」のように週の移動を含む操作を
  // もどしたときに、元の週へ帰れるようにするため。
  appState = WEEKLY_PLAN.normalizeState(JSON.parse(snapshot));
  if (historyBurstTimer !== null) {
    clearTimeout(historyBurstTimer);
    historyBurstTimer = null;
  }
  historySnapshot = JSON.stringify(appState);
  saveLocalState();
  window.dispatchEvent(new CustomEvent("weekly-plan:state"));
  notifyHistoryChanged();
}

function undoHistory() {
  if (persistenceSuspended || !undoStack.length) return false;
  const current = JSON.stringify(appState);
  const previous = undoStack.pop();
  redoStack.push(current);
  trimHistoryStack(redoStack);
  applyHistorySnapshot(previous);
  setSaveStatus("もどしました");
  return true;
}

function redoHistory() {
  if (persistenceSuspended || !redoStack.length) return false;
  const current = JSON.stringify(appState);
  const next = redoStack.pop();
  undoStack.push(current);
  trimHistoryStack(undoStack);
  applyHistorySnapshot(next);
  setSaveStatus("すすみました");
  return true;
}

function saveLocalState() {
  if (persistenceSuspended) {
    setSaveStatus("共有データを表示中（端末には保存されません）");
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    setSaveStatus("保存済み");
  } catch (error) {
    console.warn("週案データの保存に失敗しました", error);
    setSaveStatus("保存できませんでした");
  }
}

// Shared URLs are read-only previews. They must never overwrite the viewer's local plan.
function replaceState(nextState, dispatch = true, persist = true) {
  const previousSnapshot = JSON.stringify(appState);
  const wasSuspended = persistenceSuspended;
  appState = WEEKLY_PLAN.normalizeState(nextState);
  persistenceSuspended = !persist;
  if (persist) {
    saveLocalState();
    if (!wasSuspended && previousSnapshot !== JSON.stringify(appState)) {
      undoStack.push(previousSnapshot);
      trimHistoryStack(undoStack);
      redoStack = [];
    }
    if (historyBurstTimer !== null) {
      clearTimeout(historyBurstTimer);
      historyBurstTimer = null;
    }
    historySnapshot = JSON.stringify(appState);
    notifyHistoryChanged();
  } else {
    setSaveStatus("共有データを表示中（端末には保存されません）");
    resetHistory();
  }
  if (dispatch) window.dispatchEvent(new CustomEvent("weekly-plan:state"));
}

function resetState() {
  replaceState(WEEKLY_PLAN.defaultState());
}

// 自動バックアップ（控え）は保存データ本体とは別のキーに置く。
// JSON書き出し・共有URLには含めず、保存形式の互換性にも影響しない。
function listAutoBackups() {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter(function(entry) {
      return entry && typeof entry === "object" && entry.id && entry.state &&
        typeof entry.state === "object";
    }).slice(0, AUTO_BACKUP_LIMIT);
  } catch (error) {
    console.warn("自動バックアップの一覧を読み込めませんでした", error);
    return [];
  }
}

// 破壊的な操作の直前に現在の状態を控える。保存できなければ false を返し、
// 呼び出し側が知らせてから操作を中止する（黙って進めない）。
function createAutoBackup(reason) {
  if (persistenceSuspended) return false;
  try {
    const entry = {
      id: "backup-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      createdAt: new Date().toISOString(),
      reason: String(reason || "自動バックアップ"),
      state: JSON.parse(JSON.stringify(appState))
    };
    const next = [entry].concat(listAutoBackups()).slice(0, AUTO_BACKUP_LIMIT);
    localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(next));
    // 書き込めたことを読み戻して確かめる（容量不足で黙って落ちる環境対策）。
    const saved = listAutoBackups();
    return saved.some(function(item) { return item.id === entry.id; });
  } catch (error) {
    console.warn("自動バックアップを保存できませんでした", error);
    return false;
  }
}

// 控えを残せないときは知らせて false。呼び出し側は操作を中止する。
function ensureAutoBackup(reason) {
  if (createAutoBackup(reason)) return true;
  alert("端末内に控え（自動バックアップ）を保存できませんでした。\n" +
    "保存領域がいっぱいの可能性があります。先にJSONを書き出してから、もう一度お試しください。\n" +
    "操作は中止しました。現在の週案は変更していません。");
  setSaveStatus("控えを保存できないため中止しました");
  return false;
}

function restoreAutoBackup(id) {
  const entry = listAutoBackups().find(function(item) { return item.id === id; });
  if (!entry) return { ok: false, reason: "not-found" };
  const restored = JSON.parse(JSON.stringify(entry.state));
  // 復元で今の状態を失わないよう、復元前にも控えを残す。
  if (!createAutoBackup("控えからの復元の前")) return { ok: false, reason: "backup-failed" };
  replaceState(restored, false);
  return { ok: true, entry: entry };
}

let saveTimer = null;
function queueSave() {
  if (persistenceSuspended) {
    setSaveStatus("共有データを表示中（端末には保存されません）");
    return;
  }
  recordHistoryChange();
  setSaveStatus("変更中…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function() {
    saveTimer = null;
    saveLocalState();
  }, 250);
}

function flushPendingSave() {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  saveLocalState();
}

if (typeof window !== "undefined" && window.addEventListener) {
  // Flush the debounce timer when mobile browsers suspend or close the page.
  window.addEventListener("pagehide", flushPendingSave);
  // 別のタブの保存を取り込み、古い内容で上書きしないようにする。
  window.addEventListener("storage", function(event) {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    if (persistenceSuspended || saveTimer !== null) return;
    try {
      const next = WEEKLY_PLAN.normalizeState(JSON.parse(event.newValue));
      next.meta.weekStart = appState.meta.weekStart; // 見ている週はそのまま
      appState = next;
      // 別タブの入力を「もどす」で消してしまわないよう、履歴は捨てる。
      resetHistory();
      window.dispatchEvent(new CustomEvent("weekly-plan:state"));
    } catch (error) {
      console.warn("別のタブの保存内容を読み込めませんでした", error);
    }
  });
}

function setSaveStatus(text) {
  const el = document.getElementById("saveStatus");
  if (!el) return;

  const message = String(text ?? "");
  el.textContent = message;

  const indicator = typeof el.closest === "function"
    ? el.closest(".status-dot")
    : el.parentElement;
  if (!indicator) return;

  let state = "success";
  if (/保存できません|端末保存を利用できません|保存データに問題|失敗|エラー|読み込めません/.test(message)) {
    state = "error";
  } else if (/共有データを表示中|端末には保存されません/.test(message)) {
    state = "neutral";
  } else if (/変更中|印刷画面を開いています/.test(message)) {
    state = "working";
  }

  if (indicator.dataset) indicator.dataset.state = state;
  if (indicator.classList && typeof indicator.classList.toggle === "function") {
    indicator.classList.toggle("is-success", state === "success");
    indicator.classList.toggle("is-error", state === "error");
    indicator.classList.toggle("is-neutral", state === "neutral");
    indicator.classList.toggle("is-working", state === "working");
  }
}

function shiftWeek(delta) {
  const monday = WEEKLY_PLAN.getMonday(WEEKLY_PLAN.fromISODate(WEEKLY_STATE.state.meta.weekStart));
  monday.setDate(monday.getDate() + delta * 7);
  appState.meta.weekStart = WEEKLY_PLAN.toISODate(monday);
  queueSave();
  window.dispatchEvent(new CustomEvent("weekly-plan:state"));
}

function setWeekStart(value) {
  if (!WEEKLY_PLAN.isValidISODate(value)) {
    setSaveStatus("日付を確認してください");
    return false;
  }
  const date = WEEKLY_PLAN.fromISODate(value);
  appState.meta.weekStart = WEEKLY_PLAN.toISODate(WEEKLY_PLAN.getMonday(date));
  queueSave();
  window.dispatchEvent(new CustomEvent("weekly-plan:state"));
  return true;
}

window.WEEKLY_STATE = {
  get state() { return appState; },
  saveLocalState,
  replaceState,
  resetState,
  queueSave,
  createAutoBackup,
  ensureAutoBackup,
  listAutoBackups,
  restoreAutoBackup,
  AUTO_BACKUP_KEY,
  shiftWeek,
  setWeekStart,
  undoHistory,
  redoHistory,
  historyStatus,
  STORAGE_KEY
};
