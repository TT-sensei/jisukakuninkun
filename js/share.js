function buildSharePayload() {
  const state = WEEKLY_STATE.state;
  const weekKeys = {};
  // 学習内容は単元名と同じ扱いで共有する。進み具合は、年間単元を含まない
  // 共有表示でも出るよう、表示中の週の分を数えてコマへ入れておく。
  const progressMap = WEEKLY_PLAN.unitProgressMapForWeek(state);
  WEEKLY_PLAN.getWeekDates(state.meta.weekStart, [0,1,2,3,4,5,6]).forEach(function(date) {
    const key = WEEKLY_PLAN.toISODate(date);
    // 授業メモ・欠課理由は先生用なので、共有URLには入れない。
    weekKeys[key] = JSON.parse(JSON.stringify(state.cells[key] || {}));
    Object.keys(weekKeys[key]).forEach(function(rowId) {
      const cell = weekKeys[key][rowId];
      if (!cell) return;
      delete cell.note;
      delete cell.absentReason;
      const progress = progressMap[key + "|" + rowId];
      if (progress && !cell.absent) {
        cell.unitPeriod = progress.index;
        cell.unitTotal = progress.total;
      }
    });
  });

  const sharedMeta = { ...state.meta };
  delete sharedMeta.notices;
  delete sharedMeta.notice;
  sharedMeta.notice = WEEKLY_PLAN.getWeekNotice(state);

  const sharedDayTypes = {};
  Object.keys(weekKeys).forEach(function(key) {
    const value = WEEKLY_PLAN.getDayType(state, key);
    if (value) sharedDayTypes[key] = value;
  });

  // 年間単元計画（annualUnits）は先生の端末内だけのものとして、共有URLには含めない。
  const sharedSettings = JSON.parse(JSON.stringify(state.settings));
  delete sharedSettings.lastExportedAt;
  delete sharedSettings.setupGuideSeen;
  delete sharedSettings.annualHours;
  delete sharedSettings.initialHours;
  delete sharedSettings.initialHoursDate;
  return {
    version: state.version,
    meta: sharedMeta,
    settings: sharedSettings,
    dayTypes: sharedDayTypes,
    calendar: {
      annual: state.calendar && Array.isArray(state.calendar.annual)
        ? JSON.parse(JSON.stringify(state.calendar.annual))
        : []
    },
    cells: weekKeys
  };
}

function encodeShareState(state) {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeShareState(encoded) {
  let base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
  while (base64.length % 4) base64 += "=";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function createShareURL() {
  const url = new URL(window.location.href);
  url.hash = "share-view=" + encodeShareState(buildSharePayload());
  return url.toString();
}

function escapeShareHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

// 共有前確認: 何が含まれるか・読み取り専用であること・URLの長さを見せてから、
// 明示的なコピーボタンでコピーする（生成時の自動コピーはしない）。
function openShareConfirm() {
  const state = WEEKLY_STATE.state;
  const url = createShareURL();
  const input = document.getElementById("shareURL");
  if (input) input.value = url;
  const info = document.getElementById("shareInfo");
  if (info) {
    const meta = state.meta || {};
    const included = [
      ["学校名", meta.schoolName],
      ["担任名", meta.teacherName],
      ["学級", meta.gradeClass],
      ["週案の内容", "表示中の週の授業（単元名・学習内容・進み具合）・行事・持ち物・下校・お知らせと年間予定"]
    ].map(function(item) {
      const value = String(item[1] || "").trim();
      return '<li><strong>' + item[0] + '</strong><span>' +
        escapeShareHTML(value || "（未設定）") + '</span></li>';
    }).join("");
    const lengthNote = url.length > 2000
      ? '<p class="share-warning">URLが' + url.length.toLocaleString("ja-JP") + '文字と長めです。メールやチャットによっては途中で切れることがあります。その場合はJSONファイルを渡す方法が確実です。</p>'
      : '<p class="share-length">URLの長さ：' + url.length.toLocaleString("ja-JP") + '文字</p>';
    info.innerHTML =
      '<p class="share-info-title">このURLに含まれる情報</p><ul class="share-info-list">' + included + '</ul>' +
      '<p class="share-readonly">授業メモ・欠課の理由は含まれません。開いた側では読み取り専用のプレビューになります。相手の端末に保存されている週案は上書きされません。ただし、URLを知っている人は誰でも内容を見られるので、送り先を確認してください。</p>' +
      lengthNote;
  }
  const modal = document.getElementById("shareModal");
  if (modal) modal.classList.remove("hidden");
  setSaveStatus("共有URLを作成しました。内容を確認してコピーしてください");
  return url;
}

function copyShareURL() {
  const input = document.getElementById("shareURL");
  const url = input && input.value ? input.value : createShareURL();
  if (input) input.value = url;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function() {
      setSaveStatus("共有URLをコピーしました");
    }).catch(function() {
      fallbackCopy(input, "共有URLを表示しました");
    });
  } else {
    fallbackCopy(input, "共有URLを表示しました");
  }
}

function fallbackCopy(input, status) {
  if (!input) return;
  input.focus();
  input.select();
  try { document.execCommand("copy"); } catch (error) {}
  setSaveStatus(status);
}

function mergeSharedWeekIntoLocal(shared) {
  const local = WEEKLY_STATE.state;
  const incoming = WEEKLY_PLAN.normalizeState(shared);
  const mergedCells = { ...(local.cells || {}) };
  const sharedWeekDates = WEEKLY_PLAN.getWeekDates(incoming.meta.weekStart, [0, 1, 2, 3, 4, 5, 6]);

  sharedWeekDates.forEach(function(date) {
    const key = WEEKLY_PLAN.toISODate(date);
    mergedCells[key] = incoming.cells && incoming.cells[key]
      ? JSON.parse(JSON.stringify(incoming.cells[key]))
      : {};
  });

  const mergedMeta = { ...local.meta, ...incoming.meta };
  delete mergedMeta.notices;
  delete mergedMeta.notice;

  // annualUnits は local のものをそのまま使う。共有データ側にあっても取り込まない。
  const merged = {
    ...local,
    version: incoming.version,
    meta: { ...mergedMeta, notices: { ...(local.meta.notices || {}) } },
    settings: JSON.parse(JSON.stringify(incoming.settings)),
    cells: mergedCells
  };

  // normalizeStateで meta.notice は notices[週] へ移るため、そちらから受け取る。
  WEEKLY_PLAN.setWeekNotice(
    merged,
    WEEKLY_PLAN.getWeekNotice(incoming, incoming.meta.weekStart),
    incoming.meta.weekStart
  );

  if (shared && Object.prototype.hasOwnProperty.call(shared, "calendar")) {
    merged.calendar = JSON.parse(JSON.stringify(incoming.calendar));
  }

  // 日課種別は共有週の分だけを差し替える。旧形式の共有URLには無いため、
  // その週の分は空として表示する（閲覧側の保存データには影響しない）。
  merged.dayTypes = { ...(local.dayTypes || {}) };
  sharedWeekDates.forEach(function(date) {
    delete merged.dayTypes[WEEKLY_PLAN.toISODate(date)];
  });
  Object.keys(incoming.dayTypes || {}).forEach(function(key) {
    merged.dayTypes[key] = incoming.dayTypes[key];
  });

  return WEEKLY_PLAN.normalizeState(merged);
}

function loadShareStateFromURL() {
  const hash = window.location.hash || "";
  const isViewShare = hash.startsWith("#share-view=");
  const isLegacyShare = hash.startsWith("#share=");
  if (!isViewShare && !isLegacyShare) return false;
  try {
    const prefix = isViewShare ? "#share-view=" : "#share=";
    const encoded = hash.slice(prefix.length);
    const shared = decodeShareState(encoded);
    // Show the shared plan in memory only. Do not persist it over the viewer's own local data.
    WEEKLY_STATE.replaceState(mergeSharedWeekIntoLocal(shared), true, false);
    // Keep the hash so refreshing the page reopens the same shared preview.
    document.body.classList.add("share-view");
    return "view";
  } catch (error) {
    console.warn("共有データを読み込めませんでした", error);
    setSaveStatus("共有URLを読み込めませんでした。端末の週案は変更していません。");
    return false;
  }
}

function bindShareEvents() {
  const shareButton = document.getElementById("shareButton");
  if (shareButton) shareButton.addEventListener("click", openShareConfirm);

  const shareClose = document.getElementById("shareClose");
  if (shareClose) shareClose.addEventListener("click", function() {
    document.getElementById("shareModal").classList.add("hidden");
  });

  const shareCopy = document.getElementById("shareCopy");
  if (shareCopy) shareCopy.addEventListener("click", copyShareURL);

  const shareURL = document.getElementById("shareURL");
  if (shareURL) shareURL.addEventListener("focus", function() { shareURL.select(); });
}


window.WEEKLY_SHARE = {
  createShareURL,
  openShareConfirm,
  copyShareURL,
  loadShareStateFromURL,
  bindShareEvents
};
