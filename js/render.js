
function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatJapaneseDate(date) {
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  return (date.getMonth() + 1) + "/" + date.getDate() + "（" + weekdays[date.getDay()] + "）";
}

function formatWeekLabel(weekStart) {
  // 学校の「○月○週」表記。その月の1日を含む週を第1週とする。
  // 週の木曜日が属する月で数えると、月またぎの週でも一貫する
  // （例: 12/21の週は木曜が12/24なので12月4週、11/30の週は12月1週）。
  const monday = WEEKLY_PLAN.fromISODate(weekStart);
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  const weekOfMonth = Math.ceil(thursday.getDate() / 7);
  return (thursday.getMonth() + 1) + "月" + weekOfMonth + "週";
}

function formatWeekDateRange(state) {
  const dates = WEEKLY_PLAN.getWeekDatesFromState(state);
  if (!dates.length) return "";
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (dates.length === 1) return formatJapaneseDate(first);
  return formatJapaneseDate(first) + "〜" + formatJapaneseDate(last);
}

// 印刷レイアウトの高さ見積もり（mm）。styles.css の印刷用行高と対応させる。
// 1枚に収めるための自動縮小率（--print-scale）を決めるために使う。
const PRINT_LAYOUT_MM = {
  portrait: { heading: 18, dateHead: 9, event: 9, text: 7, lesson: 20, items: 15, time: 8, notice: 43, padding: 10, pageHeight: 297 },
  landscape: { heading: 18, dateHead: 8, event: 7, text: 5.5, lesson: 13, items: 11, time: 6.5, notice: 34, padding: 12, pageHeight: 210 }
};

function estimatePrintHeightMm(state) {
  const landscape = state.settings.printOrientation === "landscape";
  const layout = PRINT_LAYOUT_MM[landscape ? "landscape" : "portrait"];
  let height = layout.heading + layout.dateHead + layout.padding;
  const dates = WEEKLY_PLAN.getWeekDatesFromState(state);
  // 1マスの横幅で折り返す行数を見込む。長い単元名・行事名・持ち物でも
  // 高さ見積もりが実物から大きくずれないようにする。
  const charsPerLine = Math.max(6, Math.floor((landscape ? 68 : 48) / Math.max(1, dates.length)));
  const lineMm = landscape ? 4.2 : 4.6;
  function wrappedLines(text) {
    return String(text || "").split("\n").reduce(function(sum, line) {
      return sum + Math.max(1, Math.ceil(line.length / charsPerLine));
    }, 0);
  }
  WEEKLY_PLAN.getVisibleRows(state).forEach(function(row) {
    let base;
    if (row.type === "lesson") base = layout.lesson;
    else if (row.id === "event") base = layout.event;
    else if (row.id === "items") base = layout.items;
    else if (row.type === "time") base = layout.time;
    else base = layout.text;
    let extra = 0;
    dates.forEach(function(date) {
      const dateKey = WEEKLY_PLAN.toISODate(date);
      if (WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey)) return;
      const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
      let lines = 1;
      if (row.type === "lesson") {
        // 教科の帯1行＋単元名の折り返し＋進み具合と学習内容（小さい文字）
        lines = 1 + (cell.absent ? 0 : wrappedLines(cell.unit || ""));
        let smallLines = 0;
        if (!cell.absent && state.settings.showUnitProgressInPrint !== false &&
            String(cell.unit || "").trim()) {
          smallLines += 1;
        }
        if (!cell.absent && state.settings.showLessonContentInPrint !== false &&
            String(cell.content || "").trim()) {
          smallLines += wrappedLines(cell.content || "");
        }
        extra = Math.max(extra,
          Math.max(0, lines - 3) * lineMm + smallLines * lineMm * 0.82);
      } else if (row.type === "text") {
        const annualText = row.id === "event"
          ? WEEKLY_PLAN.getAnnualEntriesForDate(state, dateKey)
              .filter(function(entry) { return entry.kind === "event"; })
              .map(function(entry) { return entry.name; }).join("\n")
          : "";
        const dayType = row.id === "event" ? WEEKLY_PLAN.getDayType(state, dateKey) : "";
        const text = [dayType, annualText, cell.text || ""].filter(Boolean).join("\n");
        lines = text ? wrappedLines(text) : 1;
        const baseLines = row.id === "items" ? 3 : row.id === "event" ? 2 : 1;
        extra = Math.max(extra, Math.max(0, lines - baseLines) * lineMm);
      }
    });
    // 極端に長い内容で見積もりが暴れないよう、1行あたりの追加は上限を設ける。
    height += base + Math.min(extra, layout.lesson);
  });
  if (state.settings.visible.notice !== false) {
    // お知らせ本文が長い場合は行数ぶんの高さを見込む（1行 約4.9mm）。
    const noticeText = WEEKLY_PLAN.getWeekNotice(state);
    const noticeCharsPerLine = landscape ? 72 : 48;
    const lines = noticeText.split("\n").reduce(function(sum, line) {
      return sum + Math.max(1, Math.ceil(line.length / noticeCharsPerLine));
    }, 0);
    height += Math.max(layout.notice, 21 + lines * 5.1);
  }
  return height;
}

function printScaleForState(state) {
  const desired = { small: 0.9, normal: 1, large: 1.12 }[state.settings.printFontSize] || 1;
  const layout = PRINT_LAYOUT_MM[state.settings.printOrientation === "landscape" ? "landscape" : "portrait"];
  const marginMm = state.settings.printMargin === "narrow" ? 4 : 7;
  const printable = layout.pageHeight - marginMm * 2;
  const fit = printable / estimatePrintHeightMm(state);
  // 収まらない場合は自動で縮小するが、文字が極端に小さくならないよう
  // 下限を設ける。下限でも収まらない場合は無理に潰さず、行の境目で
  // 2枚目へ流れる（内容は切らない）ことを許容する。
  return Math.max(0.78, Math.min(desired, fit));
}


function printDecoration(state, side) {
  // 印刷シートの見出し左右に出すイラスト（月・行事の自作SVGモチーフ）。
  // 入力画面ではCSSで隠す。右側は少し小さく左右反転して添える。
  const motif = WEEKLY_PLAN.resolvePrintIllustration(state);
  if (!motif) {
    return '<div class="plan-decoration plan-decoration-' + side + '" aria-hidden="true"></div>';
  }
  return '<div class="plan-decoration plan-decoration-' + side +
    '" data-print-illustration="' + escapeHTML(motif.id) + '" aria-hidden="true">' +
    motif.svg + '</div>';
}

// 設定画面のイラスト選択。自動・なし・その月の3つ・行事13個を
// サムネイル付きで並べる。特定のイラストを選んだ場合は月が変わっても
// そのまま出るため、今月の候補に無い選択中モチーフも先頭に残す。
function printIllustrationOptions(state) {
  const choice = WEEKLY_PLAN.normalizePrintIllustration(state.settings.printIllustration);
  const month = WEEKLY_PLAN.printIllustrationMonth(state);
  const monthly = WEEKLY_PLAN.printMotifsForMonth(month);
  const events = WEEKLY_PLAN.printEventMotifs();
  const shown = new Set(monthly.concat(events).map(function(motif) { return motif.id; }));
  const selectedElsewhere = choice !== "auto" && choice !== "none" && !shown.has(choice)
    ? WEEKLY_PLAN.printMotifs().filter(function(motif) { return motif.id === choice; })
    : [];

  function tile(value, label, svg) {
    return '<label class="print-illustration-option">' +
      '<input type="radio" name="printIllustration" value="' + escapeHTML(value) + '"' +
      (choice === value ? " checked" : "") + '>' +
      '<span class="print-illustration-thumb">' + (svg || "") + '</span>' +
      '<span class="print-illustration-name">' + escapeHTML(label) + '</span></label>';
  }
  function group(label, motifs) {
    if (!motifs.length) return "";
    return '<div class="print-illustration-group"><span class="print-illustration-group-label">' +
      escapeHTML(label) + '</span><div class="print-illustration-grid">' +
      motifs.map(function(motif) { return tile(motif.id, motif.name, motif.svg); }).join("") +
      '</div></div>';
  }

  // 自動のサムネイルは、実際に印刷へ出る絵（その月の1つ目で固定）。
  const autoMotif = monthly.length ? monthly[0] : null;
  return '<div class="print-illustration-groups">' +
    '<div class="print-illustration-grid print-illustration-grid-main">' +
      tile("auto", "月のイラスト（自動）", autoMotif ? autoMotif.svg : "") +
      tile("none", "なし", "") +
    '</div>' +
    group("選択中", selectedElsewhere) +
    group(month + "月のイラスト", monthly) +
    group("行事のイラスト", events) +
    '</div>';
}

// その場の短い説明を開く「？」ボタン。説明文は editor.js の HELP_TOPICS にある。
function helpButton(topic, label) {
  return '<button type="button" class="help-button" data-help-topic="' + escapeHTML(topic) +
    '" aria-label="' + escapeHTML(label || "説明") + '" aria-haspopup="true">？</button>';
}

function subjectBandLabel(subjectId) {
  if (!subjectId) return "";
  const subject = WEEKLY_PLAN.getSubject(subjectId);
  if (!subject) return "";
  return '<span class="subject-name">' + escapeHTML(subject.label) + "</span>";
}


// 単元名候補。年間単元が取り込まれていれば、表示中の週の月（前後の月も含む）に
// 合う単元を先頭に出し、過去の入力はその後ろに続ける。
// datalistは入力欄ごとに切り替えられるため、教科ごとの候補も用意する。
function collectUnitSuggestions(state, subjectId) {
  return WEEKLY_PLAN.unitSuggestionsFor(state, subjectId || "");
}

function unitSuggestionListId(subjectId) {
  return subjectId ? "unitSuggestions-" + subjectId : "unitSuggestions";
}

function renderUnitSuggestionList(state) {
  const shared = '<datalist id="unitSuggestions">' + collectUnitSuggestions(state).map(function(value) {
    return '<option value="' + escapeHTML(value) + '"></option>';
  }).join("") + '</datalist>';
  const perSubject = WEEKLY_PLAN.SUBJECTS.map(function(subject) {
    return '<datalist id="' + escapeHTML(unitSuggestionListId(subject.id)) + '">' +
      collectUnitSuggestions(state, subject.id).map(function(value) {
        return '<option value="' + escapeHTML(value) + '"></option>';
      }).join("") + '</datalist>';
  }).join("");
  return shared + perSubject;
}

function unitInputPlaceholder(state, subjectId) {
  return "単元名";
}

function renderLessonCell(state, dateKey, row, progressMap) {
  const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
  const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey);
  const subject = WEEKLY_PLAN.getSubject(cell.subject);
  const subjectOptions = '<option value="">教科</option>' +
    '<option value="__absent__"' + (cell.absent ? " selected" : "") + '>欠課</option>' +
    (cell.status === "transfer"
      ? '<option value="__normal__">振替を解除</option>'
      : '<option value="__transfer__">振替にする</option>') +
    WEEKLY_PLAN.visibleSubjects(state, [cell.subject, cell.originalSubject]).map(function(item) {
      return '<option value="' + escapeHTML(item.id) + '"' +
        (cell.subject === item.id ? " selected" : "") + ">" +
        escapeHTML(item.label) + "</option>";
    }).join("");

  if (holiday || cell.absent) {
    const statusLabel = WEEKLY_PLAN.lessonStatusLabel(cell) || "欠課";
    const absenceOptions = '<option value="__absent__" selected>' + escapeHTML(statusLabel) + '</option>' +
      '<option value="__normal__">欠課を解除</option>' +
      '<option value="__transfer__">振替にする</option>' +
      WEEKLY_PLAN.visibleSubjects(state, [cell.subject, cell.originalSubject]).map(function(item) {
        return '<option value="' + escapeHTML(item.id) + '">' +
          escapeHTML(item.label) + "</option>";
      }).join("");
    const absenceLabel = cell.absent && !holiday
      ? '<select class="inline-edit inline-subject absence-status-select" data-cell-field="subject" aria-label="欠課の解除">' +
          absenceOptions +
        '</select>' +
        (cell.note ? '<div class="absence-reason">' + escapeHTML(cell.note) + '</div>' : '') +
        '<div class="print-lesson"><div class="print-subject"><span class="subject-name absence-name">' + escapeHTML(statusLabel) + '</span></div><div class="print-unit"></div><div class="print-progress" hidden></div><div class="print-content" hidden></div></div>'
      : '<div class="print-lesson"><div class="print-subject"></div><div class="print-unit"></div><div class="print-progress" hidden></div><div class="print-content" hidden></div></div>';
    return '<td class="plan-cell lesson-cell ' + (holiday ? "holiday-day " : "") + (cell.absent ? "absence-cell " : "") + (cell.subject || cell.unit ? "has-content" : "is-empty") +
      '" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '" style="--subject-color:' +
      escapeHTML(subject ? subject.color : "#b8c0c5") + '">' +
        absenceLabel +
      '</td>';
  }

  const transferLabel = cell.status === "transfer" ? WEEKLY_PLAN.lessonStatusLabel(cell) : "";
  const progress = progressMap ? progressMap[dateKey + "|" + row.id] : null;
  const progressLabel = progress ? progress.label : "";
  const contentText = String(cell.content || "").trim();
  const metaText = [progressLabel, contentText].filter(Boolean).join("・");
  return '<td class="plan-cell lesson-cell ' + (cell.subject ? "has-subject " : "") + (cell.status === "transfer" ? "transfer-cell " : "") + (cell.subject || cell.unit || contentText ? "has-content" : "is-empty") +
    '" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '" style="--subject-color:' +
    escapeHTML(subject ? subject.color : "#b8c0c5") + '">' +
      (transferLabel ? '<div class="transfer-badge">' + escapeHTML(transferLabel) + '</div>' : '') +
      '<div class="inline-lesson">' +
        '<select class="inline-edit inline-subject" data-cell-field="subject" aria-label="教科">' +
          subjectOptions +
        '</select>' +
        '<input class="inline-edit inline-unit" data-cell-field="unit" type="text" value="' + escapeHTML(cell.unit || "") +
          '" placeholder="' + escapeHTML(unitInputPlaceholder(state, cell.subject)) + '" aria-label="単元名" list="' +
          escapeHTML(unitSuggestionListId(cell.subject)) + '">' +
        '<div class="inline-lesson-meta"' + (metaText ? ' title="' + escapeHTML(metaText) + '"' : ' hidden') + '>' +
          (progressLabel ? '<span class="unit-progress">' + escapeHTML(progressLabel) + '</span>' : '') +
          (contentText ? '<span class="inline-content">' + escapeHTML(contentText) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="print-lesson">' +
        '<div class="print-subject">' + subjectBandLabel(cell.subject) + '</div>' +
        (transferLabel ? '<div class="print-transfer">' + escapeHTML(transferLabel) + '</div>' : '<div class="print-transfer" hidden></div>') +
        '<div class="print-unit">' + escapeHTML(cell.unit || "") + '</div>' +
        '<div class="print-progress"' + (progressLabel ? '' : ' hidden') + '>' + escapeHTML(progressLabel) + '</div>' +
        '<div class="print-content"' + (contentText ? '' : ' hidden') + '>' + escapeHTML(contentText) + '</div>' +
      '</div>' +
    '</td>';
}

function renderTextCell(state, dateKey, row, options) {
  const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
  const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey);
  const annualEntries = row.id === "event" ? WEEKLY_PLAN.getAnnualEntriesForDate(state, dateKey) : [];
  const annualEventText = annualEntries.filter(function(entry) { return entry.kind === "event"; })
    .map(function(entry) { return entry.name; }).join("\n");
  const dayType = row.id === "event" ? WEEKLY_PLAN.getDayType(state, dateKey) : "";
  const manualText = cell.text || "";
  const displayText = [dayType, annualEventText, manualText].filter(Boolean).join("\n");

  if (holiday) {
    // 休日名は結合セル（renderWeekTable）の大きな文字で表示する。
    // 授業行が無い構成では結合できないため、行事予定のセルに名前を出す。
    const holidayText = row.id === "event"
      ? [annualEntries.filter(function(entry) { return entry.kind === "event"; }).map(function(entry) { return entry.name; }).join("\n"), manualText].filter(Boolean).join("\n")
      : "";
    const holidayBand = row.id === "event" && !(options && options.holidayMerged)
      ? '<div class="holiday-inline-label">' + escapeHTML(holiday.name) + '</div>'
      : '';
    return '<td class="plan-cell text-cell holiday-day ' + (holidayText ? "has-content" : "is-empty") +
      '" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '">' +
        holidayBand +
        (holidayText ? '<div class="holiday-manual-text">' + escapeHTML(holidayText).replaceAll("\n", "<br>") + '</div>' : '') +
        '<div class="print-text">' + (holidayText ? escapeHTML(holidayText).replaceAll("\n", "<br>") : '') + '</div>' +
      '</td>';
  }

  return '<td class="plan-cell text-cell ' + (displayText ? "has-content" : "is-empty") +
    '" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '">' +
      (dayType ? '<div class="day-type-badge">' + escapeHTML(dayType) + '</div>' : '') +
      (annualEventText ? '<div class="annual-derived"><span class="annual-derived-mark">年間</span>' + escapeHTML(annualEventText).replaceAll("\n", "<br>") + '</div>' : '') +
      '<input class="inline-edit inline-text" data-cell-field="text" type="text" value="' + escapeHTML(manualText) +
        '" placeholder="' + (annualEventText ? "今週の行事を追加" : "") + '" aria-label="' + escapeHTML(row.defaultLabel) + '">' +
      '<div class="print-text">' + ([dayType, annualEventText, manualText].filter(Boolean).join("\n") ? escapeHTML([dayType, annualEventText, manualText].filter(Boolean).join("\n")).replaceAll("\n", "<br>") : "") + '</div>' +
    '</td>';
}

function renderTimeCell(state, dateKey, row) {
  const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
  const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey);
  const time = cell.time || "";

  if (holiday) {
    return '<td class="plan-cell time-cell holiday-day is-empty" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '">' +
      '<div class="print-time"></div></td>';
  }

  return '<td class="plan-cell time-cell ' + (time ? "has-content" : "is-empty") +
    '" data-date="' + escapeHTML(dateKey) + '" data-row-id="' + row.id + '">' +
      '<input class="inline-edit inline-time" data-cell-field="time" type="time" value="' + escapeHTML(time) +
        '" aria-label="' + escapeHTML(state.settings.labels[row.labelKey] || state.settings.labels[row.id] || row.defaultLabel) + '">' +
      '<div class="print-time">' + escapeHTML(time) + '</div>' +
    '</td>';
}

function updatePrintLessonView(cellEl, cell) {
  if (!cellEl) return;
  const subject = WEEKLY_PLAN.getSubject(cell.subject);
  cellEl.style.setProperty("--subject-color", subject ? subject.color : "#b8c0c5");
  cellEl.classList.toggle("absence-cell", !!cell.absent);
  cellEl.classList.toggle("transfer-cell", cell.status === "transfer");
  const subjectEl = cellEl.querySelector(".print-subject");
  const unitEl = cellEl.querySelector(".print-unit");
  const transferEl = cellEl.querySelector(".print-transfer");
  if (subjectEl) {
    subjectEl.innerHTML = cell.absent
      ? '<span class="subject-name absence-name">' + escapeHTML(WEEKLY_PLAN.lessonStatusLabel(cell) || "欠課") + '</span>'
      : subjectBandLabel(cell.subject);
  }
  if (transferEl) {
    const label = cell.status === "transfer" ? WEEKLY_PLAN.lessonStatusLabel(cell) : "";
    transferEl.textContent = label;
    transferEl.hidden = !label;
  }
  if (unitEl) unitEl.textContent = cell.absent ? "" : (cell.unit || "");
  const state = typeof WEEKLY_STATE !== "undefined" ? WEEKLY_STATE.state : null;
  const progress = state && !cell.absent
    ? WEEKLY_PLAN.unitProgressForCell(state, cellEl.dataset.date, cellEl.dataset.rowId)
    : null;
  const progressLabel = progress ? progress.label : "";
  const contentText = cell.absent ? "" : String(cell.content || "").trim();
  const progressEl = cellEl.querySelector(".print-progress");
  if (progressEl) {
    progressEl.textContent = progressLabel;
    progressEl.hidden = !progressLabel;
  }
  const contentEl = cellEl.querySelector(".print-content");
  if (contentEl) {
    contentEl.textContent = contentText;
    contentEl.hidden = !contentText;
  }
  const metaEl = cellEl.querySelector(".inline-lesson-meta");
  if (metaEl) {
    const metaText = [progressLabel, contentText].filter(Boolean).join("・");
    metaEl.hidden = !metaText;
    if (metaText) metaEl.title = metaText;
    metaEl.innerHTML =
      (progressLabel ? '<span class="unit-progress">' + escapeHTML(progressLabel) + '</span>' : '') +
      (contentText ? '<span class="inline-content">' + escapeHTML(contentText) + '</span>' : '');
  }
  cellEl.classList.toggle("has-subject", !!cell.subject && !cell.absent);
  cellEl.classList.toggle("has-content", !!(cell.subject || cell.unit || cell.content || cell.note) && !cell.absent);
  cellEl.classList.toggle("is-empty", !(cell.subject || cell.unit || cell.content || cell.note) || !!cell.absent);
}

function updatePrintTextView(cellEl, text) {
  if (!cellEl) return;
  const dateKey = cellEl.dataset.date;
  const rowId = cellEl.dataset.rowId;
  const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(WEEKLY_STATE.state, dateKey);
  const derived = rowId === "event"
    ? WEEKLY_PLAN.getAnnualEntriesForDate(WEEKLY_STATE.state, dateKey)
        .filter(function(entry) { return entry.kind === "event"; })
        .map(function(entry) { return entry.name; })
        .join("\n")
    : "";
  const dayType = rowId === "event" ? WEEKLY_PLAN.getDayType(WEEKLY_STATE.state, dateKey) : "";
  const displayText = rowId === "event"
    ? [dayType, derived, text].filter(Boolean).join("\n")
    : (text || "");
  const out = cellEl.querySelector(".print-text");
  if (out) out.innerHTML = displayText ? escapeHTML(displayText).replaceAll("\n", "<br>") : "";
  cellEl.classList.toggle("has-content", !!displayText);
  cellEl.classList.toggle("is-empty", !displayText);
}

function updatePrintTimeView(cellEl, time) {
  if (!cellEl) return;
  const out = cellEl.querySelector(".print-time");
  if (out) out.textContent = time || "";
  cellEl.classList.toggle("has-content", !!time);
  cellEl.classList.toggle("is-empty", !time);
}

function renderWeekTable(state) {
  const dates = WEEKLY_PLAN.getWeekDatesFromState(state);
  const rows = WEEKLY_PLAN.getVisibleRows(state);
  const progressMap = WEEKLY_PLAN.unitProgressMapForWeek(state);
  const label = state.settings.labels;
  const dayHeaders = dates.map(function(date) {
    const key = WEEKLY_PLAN.toISODate(date);
    const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, key);
    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
    return '<th class="date-head ' + (holiday ? "holiday-day holiday-date-head" : "") + '">' +
      '<div class="date-line"><span class="date-number">' + date.getDate() + '日</span>' +
      '<span class="date-week">（' + weekdays[date.getDay()] + "）</span></div>" +
      '</th>';
  }).join("");

  // 休業日・祝日は、先頭行から最後の授業行までを縦に結合し、
  // 大きな文字で表示する（Canva版学習予定表の「冬休み！」の形）。
  // 結合セルにすることで画面・印刷のどちらでも高さが正確に合う。
  const lastLessonIndex = rows.reduce(function(found, row, index) {
    return row.type === "lesson" ? index : found;
  }, -1);

  const body = rows.map(function(row, rowIndex) {
    const rowLabel = row.type === "lesson" ? row.defaultLabel : (label[row.labelKey] || label[row.id] || row.defaultLabel);
    const cells = dates.map(function(date) {
      const key = WEEKLY_PLAN.toISODate(date);
      const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, key);
      if (holiday && lastLessonIndex >= 0 && rowIndex <= lastLessonIndex) {
        if (rowIndex > 0) return "";
        const manualEvent = WEEKLY_PLAN.getCell(state, key, "event");
        const extraText = [
          WEEKLY_PLAN.getAnnualEntriesForDate(state, key)
            .filter(function(entry) { return entry.kind === "event"; })
            .map(function(entry) { return entry.name; }).join("\n"),
          manualEvent && manualEvent.text ? manualEvent.text : ""
        ].filter(Boolean).join("\n");
        return '<td class="plan-cell holiday-merged-cell holiday-day" rowspan="' + (lastLessonIndex + 1) +
          '" data-date="' + escapeHTML(key) + '" data-row-id="' + row.id + '">' +
          '<div class="holiday-band"><div class="holiday-band-label">' + escapeHTML(holiday.name) + '</div>' +
          (extraText ? '<div class="holiday-manual-text">' + escapeHTML(extraText).replaceAll("\n", "<br>") + '</div>' : '') +
          '</div></td>';
      }
      if (row.type === "lesson") return renderLessonCell(state, key, row, progressMap);
      if (row.type === "time") return renderTimeCell(state, key, row);
      return renderTextCell(state, key, row, { holidayMerged: lastLessonIndex >= 0 });
    }).join("");
    const rowLabelHTML = row.id === "event" && rowLabel === "行事予定"
      ? "行事<br>予定"
      : escapeHTML(rowLabel);
    return '<tr class="plan-row row-' + row.type + ' row-' + row.id + '" data-row-id="' + row.id + '">' +
      '<th class="row-label">' + rowLabelHTML + "</th>" + cells + "</tr>";
  }).join("");

  return '<table class="weekly-table"><thead><tr class="head-row">' +
    '<th class="corner-head"><div class="plan-mini-title">' + escapeHTML(state.meta.gradeClass || "") + "</div></th>" +
    dayHeaders + '</tr></thead><tbody>' + body + "</tbody></table>";
}

function calculateSubjectCounts(state) {
  return WEEKLY_PLAN.countLessonsInWeek(state);
}

function calculateSubjectCountsForRange(state, startDate, endDate) {
  return WEEKLY_PLAN.countLessonsInRange(state, startDate, endDate);
}

function formatPaceNumber(value) {
  if (value === null || value === undefined) return "—";
  return (Math.round(value * 10) / 10).toString();
}

// 時数タブの教科カード。実施（表示中の週より前＋期首累計）と
// 予定（表示中の週以降）を分け、学期別・残り・ペースを1枚で読める形にする。
function renderHoursCards(state) {
  const summary = WEEKLY_PLAN.summarizeAnnualHours(state);
  const config = summary.config;
  const remainingWeeks = WEEKLY_PLAN.remainingSchoolWeeks(state);
  const weeklyCounts = WEEKLY_PLAN.timetableWeeklyCounts(state);
  const targets = state.settings.annualHours || {};
  const annualUnitsBySubject = {};
  WEEKLY_PLAN.summarizeAnnualUnits(state).forEach(function(entry) {
    annualUnitsBySubject[entry.subject] = entry;
  });
  const subjects = WEEKLY_PLAN.SUBJECTS.filter(function(subject) {
    if (!WEEKLY_PLAN.isCountedSubject(state, subject.id)) return false;
    const entry = summary.bySubject[subject.id];
    return Object.prototype.hasOwnProperty.call(targets, subject.id) ||
      entry.done > 0 || entry.planned > 0 || entry.initial > 0 ||
      !!annualUnitsBySubject[subject.id];
  });
  const excluded = WEEKLY_PLAN.visibleSubjects(state).filter(function(subject) {
    return !WEEKLY_PLAN.isCountedSubject(state, subject.id);
  }).map(function(subject) { return subject.label; });

  const definition =
    '<p class="hours-definition">集計の定義：表示中の週より前の週は「実施」、表示中の週と将来の週は「予定」として数えます。' +
    '欠課・祝日・休業・非表示の曜日や時間目・集計対象外の教科は数えません。振替は実施する教科で数えます。' +
    (summary.cutoff
      ? '期首累計は' + escapeHTML(summary.cutoff) + 'までの実施分として加え、その日以前のコマは二重計上を避けるため集計しません。'
      : (Object.values(state.settings.initialHours || {}).some(function(value) { return Number(value) > 0; })
        ? '期首累計が入力されていますが基準日が未設定のため、コマの除外はしていません。二重計上を避けるには「週案の設定」で基準日も入力してください。'
        : '期首累計（年度途中から使い始めた場合の既実施時数）は「週案の設定」で登録できます。')) +
    '</p>';

  if (!subjects.length) {
    return definition +
      '<p class="dashboard-settings-note">年間標準時数は未設定です。「週案の設定」から学校・学年の標準時数を登録すると、年度累計と残りの目安を確認できます。</p>' +
      (excluded.length ? '<p class="dashboard-settings-note">集計対象外：' + escapeHTML(excluded.join("・")) + '（設定で変更できます）</p>' : '');
  }

  // 不足している教科を上に並べる（見通しの差が小さい順）。
  // 標準時数が未登録で見通しを出せない教科は後ろに、元の教科順で置く。
  const forecasts = {};
  subjects.forEach(function(subject) {
    forecasts[subject.id] = WEEKLY_PLAN.forecastForSubject(state, summary, subject.id, weeklyCounts);
  });
  const sortedSubjects = subjects.slice().sort(function(a, b) {
    const fa = forecasts[a.id];
    const fb = forecasts[b.id];
    if (fa && fb) return fa.diff - fb.diff;
    if (fa) return -1;
    if (fb) return 1;
    return 0;
  });

  const cards = sortedSubjects.map(function(subject) {
    const entry = summary.bySubject[subject.id];
    const hasTarget = Object.prototype.hasOwnProperty.call(targets, subject.id);
    const target = hasTarget ? targets[subject.id] : null;
    const pace = WEEKLY_PLAN.paceForSubject(state, summary, subject.id, remainingWeeks, weeklyCounts);
    const donePercent = target > 0 ? Math.min(100, entry.done / target * 100) : 0;
    const plannedPercent = target > 0
      ? Math.max(0, Math.min(100 - donePercent, entry.planned / target * 100)) : 0;
    const remainingPlannedBasis = target === null ? null : target - entry.total;
    const remainingDoneBasis = target === null ? null : target - entry.done;
    const remainingText = function(value) {
      if (value === null) return "—";
      if (value > 0) return "あと " + value + "時間";
      if (value === 0) return "標準時数に到達";
      return Math.abs(value) + "時間超過";
    };
    const termChips = config.terms.map(function(term, index) {
      const current = index === summary.currentTermIndex;
      return '<span class="term-chip' + (current ? " current" : "") + '"' +
        (current ? ' aria-current="true"' : "") + '>' + escapeHTML(term.label) + ' <strong>' +
        entry.terms[index] + '</strong>' + (current ? '<small>表示中の週</small>' : '') + '</span>';
    }).join("");
    const paceLine = pace
      ? '<div class="hours-pace"><span class="pace-judgement">' + escapeHTML(pace.judgement) + '</span>' +
        '<span>残りの授業週あと' + pace.remainingWeeks + '週・週あたり約' + formatPaceNumber(pace.perWeek) +
        'コマ必要（予定込み見込み基準）' +
        (pace.weeklyTimetable ? '／時間割は週' + pace.weeklyTimetable + 'コマ' : '／時間割に登録なし') +
        '</span></div>'
      : '<div class="hours-pace"><span>標準時数が未登録のため、ペースは表示しません。</span></div>';
    const forecast = forecasts[subject.id];
    const forecastLine = forecast
      ? '<div class="hours-forecast' + (forecast.diff < 0 ? " is-short" : forecast.diff > 0 ? " is-over" : "") + '">' +
        '<strong>このペースだと年度末に ' +
        (forecast.diff > 0 ? "＋" + forecast.diff : forecast.diff < 0 ? "−" + Math.abs(forecast.diff) : "±0") +
        '時間</strong><span>（見通し ' + forecast.projected + '時間／標準 ' + forecast.target + '時間）</span>' +
        '<small class="hours-forecast-method">計算方法：予定込み見込み ' + forecast.plannedTotal +
        '時間 ＋ 残り' + forecast.remainingWeeks + '週を時間割どおり（週' + forecast.weeklyTimetable +
        'コマ、予定済みのコマは除く）で ＋' + forecast.added + '時間。祝日・休業は除きます。</small></div>'
      : '';
    const annualUnits = annualUnitsBySubject[subject.id];
    const annualUnitsLine = annualUnits
      ? '<div class="hours-annual-units">年間単元：' + annualUnits.count + '単元' +
        (annualUnits.hoursKnownCount
          ? '・単元の時数合計 ' + annualUnits.hoursTotal + '時間' +
            (annualUnits.hoursKnownCount < annualUnits.count
              ? '（時数が入っている' + annualUnits.hoursKnownCount + '単元分）' : '') +
            (target === null
              ? '（年間標準時数は未登録）'
              : '／年間標準時数 ' + target + '時間（差 ' +
                Math.abs(Math.round((target - annualUnits.hoursTotal) * 10) / 10) + '時間）')
          : '・単元の時数は未登録') +
        '</div>'
      : '';

    return '<article class="hours-card">' +
      '<div class="hours-card-head"><span class="hours-card-name"><i style="background:' + escapeHTML(subject.color) + '"></i>' +
        escapeHTML(subject.label) + '</span>' +
        '<strong class="hours-card-total">' + entry.done + '<small> / ' +
        (target === null ? "標準未登録" : target) + '時間</small></strong></div>' +
      '<div class="hours-card-sub">年度累計（実施）' + entry.done + '時間' +
        (entry.initial ? '（期首累計' + entry.initial + '時間を含む）' : '') +
        '／予定込み見込み ' + entry.total + '時間（予定' + entry.planned + '時間）</div>' +
      (target === null ? '' :
        '<div class="hours-track" role="img" aria-label="実施' + entry.done + '時間、予定' + entry.planned +
          '時間、標準' + target + '時間">' +
          '<span class="hours-track-done" style="width:' + donePercent + '%;background:' + escapeHTML(subject.color) + '"></span>' +
          '<span class="hours-track-planned" style="width:' + plannedPercent + '%;background:' + escapeHTML(subject.color) + '"></span>' +
        '</div>' +
        '<div class="hours-track-legend"><span>■ 実施</span><span>□ 予定（薄い部分）</span></div>') +
      '<div class="hours-remaining">' +
        '<span>残り（予定込み見込み基準）：<strong>' + remainingText(remainingPlannedBasis) + '</strong></span>' +
        '<span>残り（実施基準）：' + remainingText(remainingDoneBasis) + '</span>' +
      '</div>' +
      '<div class="term-chips">' + termChips + '</div>' +
      paceLine +
      forecastLine +
      annualUnitsLine +
    '</article>';
  }).join("");

  return definition + '<div class="hours-card-list">' + cards + '</div>' +
    (excluded.length
      ? '<p class="dashboard-settings-note">集計対象外：' + escapeHTML(excluded.join("・")) + '（「週案の設定」で変更できます）</p>'
      : '');
}

function renderAnnualTargetSummary(state, counts) {
  return renderHoursCards(state);
}

// 取り込んだ年間単元の一覧（教科ごと・目安の月順）。
// 目安の月と表示中の週の関係を、責めない言い方で示す。
function renderAnnualUnitsList(state) {
  const summaries = WEEKLY_PLAN.summarizeAnnualUnits(state);
  if (!summaries.length) {
    return '<p class="dashboard-empty">まだ取り込まれていません。教科書の年間指導計画をAIに読ませて作ったJSONを取り込むと、ここに単元の一覧が出ます。単元名の候補にも使われます。</p>';
  }
  const currentMonth = WEEKLY_PLAN.currentWeekMonth(state);
  const relationLabel = { current: "今月の目安", future: "これからの目安", past: "前の月の目安" };
  return '<p class="dashboard-settings-note">表示中の週は' + currentMonth +
    '月です。目安の月は学校の進度でずれるものなので、候補と見通しのための目安として使ってください。週案へ自動で入ることはありません。</p>' +
    summaries.map(function(entry) {
      const subject = WEEKLY_PLAN.getSubject(entry.subject);
      const hoursText = entry.hoursKnownCount
        ? '単元の時数合計 ' + entry.hoursTotal + '時間' +
          (entry.hoursKnownCount < entry.count
            ? '（時数が入っている' + entry.hoursKnownCount + '単元分）' : '') +
          (entry.target === null
            ? '／年間標準時数は未登録'
            : '／年間標準時数 ' + entry.target + '時間（差 ' +
              Math.abs(Math.round((entry.target - entry.hoursTotal) * 10) / 10) + '時間）')
        : '単元の時数は未登録' +
          (entry.target === null ? '' : '／年間標準時数 ' + entry.target + '時間');
      const items = entry.units.map(function(unit) {
        const relation = WEEKLY_PLAN.annualUnitMonthRelation(state, unit.month);
        const contentCount = Array.isArray(unit.contents)
          ? unit.contents.filter(function(text) { return String(text || "").trim(); }).length : 0;
        return '<li class="annual-unit-item' + (relation === "current" ? " current" : "") + '">' +
          '<span class="annual-unit-month">' + unit.month + '月</span>' +
          '<span class="annual-unit-name">' + escapeHTML(unit.name) +
            (unit.hours !== undefined ? '<small>（' + unit.hours + '時間）</small>' : '') +
            (contentCount ? '<small>学習内容' + contentCount + '件</small>' : '') + '</span>' +
          '<span class="annual-unit-relation">' + relationLabel[relation] + '</span>' +
          '<button type="button" class="ghost-button annual-unit-delete" data-annual-unit-delete="' +
            escapeHTML(entry.subject) + '" data-annual-unit-name="' + escapeHTML(unit.name) +
            '" data-annual-unit-month="' + unit.month + '" aria-label="' +
            escapeHTML(entry.subject + "「" + unit.name + "」を削除") + '">削除</button>' +
        '</li>';
      }).join("");
      const confirmed = state.unitProgress && state.unitProgress[entry.subject]
        ? state.unitProgress[entry.subject] : null;
      const entered = WEEKLY_PLAN.enteredUnitSummary(state, entry.subject);
      const nextInfo = WEEKLY_PLAN.nextAnnualUnitInfo(state, entry.subject);
      const progressOptions = entry.units.map(function(unit) {
        return '<option value="' + escapeHTML(unit.name) + '"' +
          (confirmed && confirmed.unitName === unit.name ? ' selected' : '') + '>' +
          escapeHTML(unit.name) + '（' + unit.month + '月の目安）</option>';
      }).join("");
      const progressForm =
        '<div class="unit-progress-form" data-unit-progress-subject="' + escapeHTML(entry.subject) + '">' +
          '<div class="unit-progress-head"><strong>ここまで進んだ（進捗の確定）</strong>' +
          helpButton("unitProgress", "進捗の確定の説明") + '</div>' +
          '<p class="unit-progress-status">' +
            (confirmed
              ? '確定済み：入力を始める前に「' + escapeHTML(confirmed.unitName) + '」の' +
                confirmed.doneCount + '時間目まで進んでいた分。'
              : 'まだ確定していません。学期の途中から使い始めた場合は、入力を始める前に進んでいた分をここで確定できます。') +
            '<br>実入力：' + (entered.total
              ? '今年度' + entered.total + 'コマ（最後は「' + escapeHTML(entered.latestUnit) +
                '」' + entered.latestCount + 'コマ）'
              : 'まだありません') +
            (nextInfo
              ? '<br>次の候補：「' + escapeHTML(nextInfo.unitName) + '」' +
                WEEKLY_PLAN.unitProgressLabel(nextInfo.periodIndex, nextInfo.total) +
                (nextInfo.content ? '・' + escapeHTML(nextInfo.content) : '')
              : '<br>次の候補：年間単元の最後まで進んでいます') +
          '</p>' +
          '<div class="unit-progress-controls">' +
            '<label class="field"><span>単元</span><select data-unit-progress-unit>' +
              progressOptions + '</select></label>' +
            '<label class="field unit-progress-count"><span>何時間目まで</span>' +
              '<input type="number" min="0" max="500" step="1" inputmode="numeric" ' +
              'data-unit-progress-count value="' + (confirmed ? confirmed.doneCount : 0) + '"></label>' +
            '<button type="button" class="secondary-button" data-unit-progress-save="' +
              escapeHTML(entry.subject) + '">確定する</button>' +
            (confirmed
              ? '<button type="button" class="ghost-button" data-unit-progress-clear="' +
                escapeHTML(entry.subject) + '">確定を消す</button>'
              : '') +
          '</div>' +
          '<p class="dashboard-settings-note">確定値は「入力済みコマの分を含めない」数にしてください。候補と進み具合は、確定分に実入力を足して決めます。</p>' +
        '</div>';
      return '<div class="annual-units-subject">' +
        '<div class="annual-units-subject-head"><span class="annual-units-subject-name"><i style="background:' +
          escapeHTML(subject ? subject.color : "#999999") + '"></i>' + escapeHTML(entry.subject) +
          '<small>' + entry.count + '単元</small></span>' +
          '<button type="button" class="ghost-button" data-annual-units-delete-subject="' +
          escapeHTML(entry.subject) + '">' + escapeHTML(entry.subject) + 'をすべて削除</button></div>' +
        '<p class="annual-units-hours">' + escapeHTML(hoursText) + '</p>' +
        progressForm +
        '<ul class="annual-unit-list">' + items + '</ul>' +
      '</div>';
    }).join("");
}

function renderRangeCountSummary(label, counts) {
  const total = Object.values(counts).reduce(function(sum, value) { return sum + value; }, 0);
  const items = WEEKLY_PLAN.SUBJECTS.filter(function(subject) { return counts[subject.id]; }).map(function(subject) {
    return '<div class="range-count-item"><span><i style="background:' + escapeHTML(subject.color) + '"></i>' +
      escapeHTML(subject.label) + '</span><strong>' + counts[subject.id] + '</strong></div>';
  }).join("");
  return '<div class="range-count-block"><div class="range-count-head"><span>' + escapeHTML(label) +
    '</span><strong>' + total + '時間</strong></div>' +
    (items ? '<div class="range-count-grid">' + items + '</div>' : '<p class="dashboard-empty">この期間の授業入力はまだありません。</p>') +
    '</div>';
}

function renderCountRow(state, dates, counts) {
  const total = Object.values(counts).reduce(function(sum, value) { return sum + value; }, 0);
  const subjectSummary = WEEKLY_PLAN.SUBJECTS.filter(function(subject) {
    return counts[subject.id];
  }).map(function(subject) {
    return '<span class="count-chip"><span class="count-dot" style="background:' + escapeHTML(subject.color) +
      '"></span>' + escapeHTML(subject.label) + " " + counts[subject.id] + "</span>";
  }).join("");

  return '<tr class="count-row"><th class="row-label">時数</th><td class="count-cell" colspan="' +
    dates.length + '"><div class="count-summary">' +
    (subjectSummary || '<span class="count-empty">教科を入れると、ここに週の時数が表示されます</span>') +
    '<span class="count-total">合計 ' + total + "時間</span></div></td></tr>";
}

function renderPreview(state) {
  const preview = document.getElementById("planPreview");
  if (!preview) return;

  const noticeLabel = state.settings.labels.notice || "お知らせ";
  const noticeText = WEEKLY_PLAN.getWeekNotice(state);

  const shareView = document.body && document.body.classList &&
    document.body.classList.contains("share-view");
  const emptyWeekGuide = !shareView && WEEKLY_PLAN.isDisplayedWeekEmpty(state)
    ? '<div class="empty-week-guide" role="note"><strong>この週はまだ空です</strong>' +
      '<div class="empty-week-guide-actions">' +
      '<button type="button" class="secondary-button" id="emptyWeekTimetable">時間割から反映</button>' +
      '<button type="button" class="ghost-button" id="emptyWeekCopyPrevious">前の週からコピー</button>' +
      '</div></div>'
    : "";

  preview.innerHTML = emptyWeekGuide +
    '<div class="print-sheet print-theme-' + (state.settings.printTheme || "pink") +
      ' holiday-display-' + (state.settings.holidayDisplay === "stripe" ? "stripe" : "band") +
      (state.settings.showLessonContentInPrint === false ? ' hide-lesson-content' : '') +
      (state.settings.showUnitProgressInPrint === false ? ' hide-unit-progress' : '') +
      '">' +
      '<div class="plan-heading">' + printDecoration(state, "left") +
        '<div class="plan-heading-main">' +
          '<div class="plan-kicker">' + escapeHTML(state.meta.schoolName || "") + "</div>" +
          '<h1>' + escapeHTML(state.meta.gradeClass || "") + ' <span>' + escapeHTML(formatWeekLabel(state.meta.weekStart)) +
          '</span> <strong>' + escapeHTML(state.meta.title || "週案") + "</strong></h1>" +
          '<div class="plan-date-range">' + escapeHTML(formatWeekDateRange(state)) + "</div>" +
        "</div>" +
        '<div class="plan-heading-side">' + printDecoration(state, "right") +
          (state.meta.teacherName ? '<div class="teacher-name">' + escapeHTML(state.meta.teacherName) + "</div>" : "") +
        "</div>" +
      "</div>" +
      '<div class="table-wrap">' + renderWeekTable(state) + "</div>" + renderUnitSuggestionList(state) +
      (state.settings.visible.notice !== false ? 
        '<section class="notice-footer notice-board edu-paper-note" data-row-id="notice" data-date="__week__">' +
          '<div class="notice-board-head">' +
            '<div><span class="eyebrow">WEEK NOTE</span><h2>' + escapeHTML(noticeLabel) + "</h2></div>" +
            '<span class="notice-board-action">ここへ直接入力</span>' +
          "</div>" +
          '<textarea id="inlineNotice" class="inline-notice" rows="5" placeholder="今週の連絡、準備、提出物、保護者へのお知らせなどを入力">' + escapeHTML(noticeText) + "</textarea>" +
          '<div class="notice-footer-body">' + (noticeText ? escapeHTML(noticeText).replaceAll("\n", "<br>") : "") + "</div>" +
        "</section>" : "") +
    "</div>";

  document.documentElement.dataset.orientation = state.settings.printOrientation;
  document.documentElement.dataset.printFontSize = state.settings.printFontSize || "normal";
  document.documentElement.dataset.printMargin = state.settings.printMargin || "normal";
  document.documentElement.dataset.printTheme = state.settings.printTheme || "pink";
  document.documentElement.style.setProperty("--print-scale", String(printScaleForState(state)));
  renderSummary(state);
}

function renderSummary(state) {
  const target = document.getElementById("summaryArea");
  if (!target) return;
  const counts = calculateSubjectCounts(state);
  const total = Object.values(counts).reduce(function(sum, value) { return sum + value; }, 0);

  target.innerHTML =
    '<div class="summary-total"><span>今週の授業時数</span><strong>' + total + '<small>時間</small></strong></div>' +
    '<div class="summary-grid">' +
    WEEKLY_PLAN.visibleSubjects(state, Object.keys(counts).filter(function(id) { return counts[id]; })).map(function(subject) {
      return '<div class="summary-item"><span class="summary-dot" style="background:' + escapeHTML(subject.color) +
        '"></span><span>' + escapeHTML(subject.label) + '</span><strong>' + (counts[subject.id] || 0) + "</strong></div>";
    }).join("") +
    "</div>";
}

// 右パネルの単元・学習内容プルダウン。選択肢の生成は data.js に寄せ、
// ここでは表示用の option と、選べない場合の案内文だけを作る。
function sideDetailSelects(state, current, selected) {
  const detail = WEEKLY_PLAN.lessonDetailSelectOptions(state, current, selected);
  const absent = !!(current && (current.absent || current.status === "absent"));
  const unitPlaceholder = !detail.subject
    ? "教科を選ぶと単元を選べます"
    : detail.unitOptions.length ? "単元を選ぶ" : "選べる単元がありません";
  const contentPlaceholder = !detail.subject
    ? "教科と単元を選ぶと学習内容を選べます"
    : !detail.unitName ? "単元を選ぶと学習内容を選べます"
    : detail.hasContents ? "学習内容を選ぶ" : "学習内容リストがありません";
  const unitOptionsHTML = '<option value="">' + escapeHTML(unitPlaceholder) + '</option>' +
    detail.unitOptions.map(function(option) {
      return '<option value="' + escapeHTML(option.value) + '"' +
        (option.selected ? " selected" : "") + '>' + escapeHTML(option.label) + '</option>';
    }).join("");
  const contentOptionsHTML = '<option value="">' + escapeHTML(contentPlaceholder) + '</option>' +
    detail.contentOptions.map(function(option) {
      return '<option value="' + escapeHTML(option.value) + '"' +
        (option.selected ? " selected" : "") +
        (option.disabled ? " disabled" : "") + '>' + escapeHTML(option.label) + '</option>';
    }).join("");
  return {
    detail: detail,
    unitOptionsHTML: unitOptionsHTML,
    contentOptionsHTML: contentOptionsHTML,
    unitDisabled: absent || !detail.subject || !detail.unitOptions.length,
    contentDisabled: absent || !detail.hasContents,
    contentNote: detail.subject && detail.unitName && !detail.hasContents
      ? "この単元に学習内容リストがありません。下の欄へ直接入力できます。"
      : ""
  };
}

function renderSidebar(state, selected) {
  const target = document.getElementById("editorPanel");
  if (!target) return;
  const aiDraftEl = target.querySelector ? target.querySelector("#aiInputText") : null;
  const aiDraft = aiDraftEl ? aiDraftEl.value : "";
  const annualUnitsDraftEl = target.querySelector ? target.querySelector("#annualUnitsText") : null;
  const annualUnitsDraft = annualUnitsDraftEl ? annualUnitsDraftEl.value : "";
  const activePane = ["input", "bulk", "hours", "schedule", "settings"].includes(target.dataset.activePane)
    ? target.dataset.activePane
    : "input";
  target.dataset.activePane = activePane;
  // 折りたたみ（初回案内・今週の確認・移動）は、開いた状態を再描画でも保つ。
  const wasOpen = function(selector) {
    const el = target.querySelector ? target.querySelector(selector) : null;
    return !!(el && el.open);
  };
  const setupGuideOpen = wasOpen(".setup-guide");
  const heroOpen = wasOpen(".dashboard-hero");
  const moveOpen = wasOpen(".lesson-move-tool");

  const current = selected && selected.dateKey !== "__week__" ? WEEKLY_PLAN.getCell(state, selected.dateKey, selected.rowId) : null;
  const currentRow = selected && selected.dateKey !== "__week__" ? WEEKLY_PLAN.getRowDef(selected.rowId) : null;
  const currentHoliday = selected && selected.dateKey !== "__week__" ? WEEKLY_PLAN.getAnnualHolidayForDate(state, selected.dateKey) : null;
  const currentAbsent = selected && selected.dateKey !== "__week__" ? !!WEEKLY_PLAN.getCell(state, selected.dateKey, selected.rowId).absent : false;
  const dates = WEEKLY_PLAN.getWeekDatesFromState(state);
  const counts = calculateSubjectCounts(state);
  const total = Object.values(counts).reduce(function(sum, value) { return sum + value; }, 0);

  const lessonRows = WEEKLY_PLAN.ROW_DEFS.filter(function(row) {
    return row.type === "lesson" && row.period <= state.settings.periodCount && state.settings.visible[row.id] !== false;
  });
  const moveDateDefault = dates.find(function(date) {
    const key = WEEKLY_PLAN.toISODate(date);
    return (!selected || key !== selected.dateKey) && !WEEKLY_PLAN.getAnnualHolidayForDate(state, key);
  }) || dates[0];
  const moveDateDefaultKey = moveDateDefault ? WEEKLY_PLAN.toISODate(moveDateDefault) : "";
  const movePeriodDefault = dates.length <= 1
    ? (lessonRows.find(function(row) { return !selected || row.id !== selected.rowId; }) || lessonRows[0])
    : (lessonRows.find(function(row) { return selected && row.id === selected.rowId; }) || lessonRows[0]);
  let lessonSlots = 0, filledSlots = 0, noteCount = 0, holidayCount = 0;
  const weekEvents = [];

  dates.forEach(function(date) {
    const dateKey = WEEKLY_PLAN.toISODate(date);
    const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, dateKey);
    if (holiday) holidayCount += 1;
    WEEKLY_PLAN.getAnnualEntriesForDate(state, dateKey).forEach(function(entry) {
      if (weekEvents.every(function(item) { return item.id !== entry.id; })) weekEvents.push(entry);
    });
    if (!holiday) {
      lessonRows.forEach(function(row) {
        lessonSlots += 1;
        const cell = WEEKLY_PLAN.getCell(state, dateKey, row.id);
        if (cell.absent) {
          lessonSlots -= 1;
          return;
        }
        if (cell.subject) filledSlots += 1;
        if (cell.note) noteCount += 1;
      });
    }
  });

  const remaining = Math.max(0, lessonSlots - filledSlots);
  const status = remaining === 0 && lessonSlots ? "入力済み" : remaining + "コマ未入力";
  const timetableTotal = (state.settings.weekdays || [1,2,3,4,5]).reduce(function(sum, day) {
    for (let p = 1; p <= state.settings.periodCount; p += 1) {
      if (state.timetable && state.timetable[day] && state.timetable[day][p]) sum += 1;
    }
    return sum;
  }, 0);

  const events = weekEvents.slice(0, 5).map(function(entry) {
    const kindLabel = entry.kind === "closure" ? "休業" : entry.kind === "holiday" ? "休日" : "予定";
    return '<li><span class="dashboard-event-kind ' + (entry.kind === "event" ? "" : "holiday") + '">' +
      kindLabel + '</span><span>' + escapeHTML(entry.name) + '</span></li>';
  }).join("");

  const subjects = WEEKLY_PLAN.SUBJECTS.filter(function(subject) {
    return counts[subject.id];
  }).map(function(subject) {
    return '<div class="dashboard-subject"><span class="dashboard-subject-name"><i style="background:' +
      escapeHTML(subject.color) + '"></i>' + escapeHTML(subject.label) + '</span><strong>' + counts[subject.id] + '</strong></div>';
  }).join("");

  let detail = '<div class="empty-selection compact"><div><h2>コマを選ぶとここで入力できます</h2></div></div>';

  if (current && currentRow && currentRow.type === "lesson" && !currentHoliday) {
    const date = WEEKLY_PLAN.fromISODate(selected.dateKey);
    const dayLabel = formatJapaneseDate(date) + "・" + currentRow.period + "時間目";
    const buttons = WEEKLY_PLAN.visibleSubjects(state, [current.subject, current.originalSubject]).map(function(subject) {
      const active = !currentAbsent && current.subject === subject.id;
      return '<button type="button" class="subject-quick' + (active ? " active" : "") +
        '" data-subject-quick="' + escapeHTML(subject.id) + '" style="--subject-color:' + escapeHTML(subject.color) + '">' +
        escapeHTML(subject.label) + '</button>';
    }).join("") +
      '<button type="button" class="subject-quick subject-quick-absence' + (currentAbsent ? " active" : "") + '" data-subject-quick="__absent__">欠課</button>';
    const currentStatus = current.status || (currentAbsent ? "absent" : "normal");
    const originalOptions = '<option value="">（元の教科なし）</option>' +
      WEEKLY_PLAN.visibleSubjects(state, [current.subject, current.originalSubject]).map(function(subject) {
        return '<option value="' + escapeHTML(subject.id) + '"' +
          (current.originalSubject === subject.id ? " selected" : "") + '>' +
          escapeHTML(subject.label) + '</option>';
      }).join("");
    const sideProgress = WEEKLY_PLAN.unitProgressForCell(state, selected.dateKey, selected.rowId);
    const sideSelects = sideDetailSelects(state, current, selected);
    detail =
      '<div class="selected-cell-label">' + escapeHTML(dayLabel) +
      (sideProgress ? '<span class="side-unit-progress">' + escapeHTML(sideProgress.label) + '</span>' : '') +
      '</div>' +
      '<div class="field right-detail-field side-lesson-field"><span>単元名</span>' +
      '<select id="sideUnitSelect" aria-label="単元をプルダウンで選ぶ"' +
      (sideSelects.unitDisabled ? " disabled" : "") + '>' + sideSelects.unitOptionsHTML + '</select>' +
      '<input id="sideUnit" type="text" aria-label="単元名を直接入力" value="' +
      escapeHTML(current.unit || "") + '" placeholder="直接入力もできます"' +
      ' list="' + escapeHTML(unitSuggestionListId(current.subject)) + '"' +
      (currentAbsent ? " disabled" : "") + '></div>' +
      '<div class="field right-detail-field side-lesson-field"><span>学習内容（子ども・保護者にも見えます）</span>' +
      '<select id="sideContentSelect" aria-label="学習内容をプルダウンで選ぶ"' +
      (sideSelects.contentDisabled ? " disabled" : "") + '>' + sideSelects.contentOptionsHTML + '</select>' +
      '<p class="side-select-note" id="sideContentSelectNote"' +
      (sideSelects.contentNote ? '' : ' hidden') + '>' +
      escapeHTML(sideSelects.contentNote) + '</p>' +
      '<textarea id="sideContent" rows="1" aria-label="学習内容を直接入力" placeholder="直接入力・書き換えもできます"' +
      (currentAbsent ? " disabled" : "") + '>' + escapeHTML(current.content || "") + '</textarea></div>' +
      '<label class="field right-detail-field"><span>' +
      (currentAbsent ? '欠課の理由メモ（印刷には出ません）' : 'メモ（印刷には出ません）') +
      '</span><textarea id="sideNote" rows="1" placeholder="' +
      (currentAbsent ? '例：行事のため' : 'この授業についてのメモ') + '">' +
      escapeHTML(current.note || "") + '</textarea></label>' +
      '<label class="field right-detail-field"><span>コマの状態</span><select id="sideStatus">' +
        '<option value="normal"' + (currentStatus === "normal" ? " selected" : "") + '>通常</option>' +
        '<option value="absent"' + (currentStatus === "absent" ? " selected" : "") + '>欠課</option>' +
        '<option value="transfer"' + (currentStatus === "transfer" ? " selected" : "") + '>振替（別の教科を実施）</option>' +
      '</select></label>' +
      (currentStatus !== "normal"
        ? '<label class="field right-detail-field"><span>元の教科</span><select id="sideOriginalSubject">' +
          originalOptions + '</select></label>' +
          '<p class="dashboard-settings-note">' +
          (currentStatus === "absent"
            ? '時数には数えません。教科ボタンを押すと通常に戻ります。'
            : '時数は実施する教科で数えます。解除は「通常」を選んでください。') +
          '</p>'
        : '') +
      '<div class="subject-quick-grid">' + buttons + '</div>' +
      '<div class="quick-tool-actions"><button type="button" class="secondary-button" id="copyUnitWeek">この単元名を同じ教科のコマへ反映</button>' +
      '<button type="button" class="ghost-button block-button" id="clearCell">このコマをクリア</button></div>' +
      '<details class="lesson-move-tool"' + (moveOpen ? " open" : "") + '><summary>授業を別のコマへ移動</summary>' +
      '<label class="field"><span>移動先の曜日</span><select id="moveLessonDate">' +
      dates.map(function(date) { const key = WEEKLY_PLAN.toISODate(date); return '<option value="' + key + '"' + (key === moveDateDefaultKey ? " selected" : "") + '>' + escapeHTML(formatJapaneseDate(date)) + '</option>'; }).join("") +
      '</select></label>' +
      '<label class="field"><span>移動先の時間目</span><select id="moveLessonPeriod">' +
      lessonRows.map(function(row) { return '<option value="' + row.id + '"' + (movePeriodDefault && row.id === movePeriodDefault.id ? " selected" : "") + '>' + row.period + '時間目</option>'; }).join("") +
      '</select></label>' +
      '<button type="button" class="ghost-button block-button" id="moveLessonButton">このコマへ移動</button></details>';
  } else if (current && currentRow && currentRow.id === "event" && !currentHoliday) {
    const date = WEEKLY_PLAN.fromISODate(selected.dateKey);
    detail = '<div class="selected-cell-label">' + escapeHTML(formatJapaneseDate(date)) + '・行事予定</div>' +
      '<label class="field right-detail-field"><span>日課種別（行事予定の行に表示）</span>' +
      '<input type="text" class="day-type-input" data-day-type-date="' + escapeHTML(selected.dateKey) +
      '" value="' + escapeHTML(WEEKLY_PLAN.getDayType(state, selected.dateKey)) +
      '" placeholder="例：短縮日課" list="dayTypeSuggestions"></label>' +
      '<p class="dashboard-settings-note">無くなるコマは自動で消えないので、欠課にしてください。</p>';
  } else if (currentHoliday) {
    detail = '<div class="empty-selection compact holiday-side-card"><div><h2>' +
      escapeHTML(currentHoliday.name) + '</h2><p>この日は休日です。授業時数にはカウントされません。</p></div></div>';
  } else if (selected && selected.dateKey === "__week__") {
    detail = '<div class="empty-selection compact"><div><h2>お知らせ</h2><p>表の下のお知らせ欄へ直接入力できます。</p></div></div>';
  }

  const setupGuide = state.settings.setupGuideSeen ? "" :
    '<details class="setup-guide"' + (setupGuideOpen ? " open" : "") + ' aria-label="はじめの設定">' +
      '<summary class="setup-guide-summary"><span>はじめに、この3つだけ</span></summary>' +
      '<div class="setup-guide-body">' +
      '<ol class="setup-guide-steps">' +
      '<li><button type="button" class="setup-guide-step" data-setup-step="timetable"><span>1</span><strong>時間割を登録する</strong><small>毎週くり返す教科を入れておきます</small></button></li>' +
      '<li><button type="button" class="setup-guide-step" data-setup-step="annual"><span>2</span><strong>年間予定を入れる</strong><small>行事・祝日・休業を登録します</small></button></li>' +
      '<li><button type="button" class="setup-guide-step" data-setup-step="hours"><span>3</span><strong>年間標準時数を登録する</strong><small>時数の残りとペースが見えるようになります</small></button></li>' +
      '</ol>' +
      '<button type="button" class="ghost-button" id="setupGuideSkip">案内を閉じる</button>' +
      '</div></details>';

  target.innerHTML = setupGuide +
    '<details class="dashboard-hero"' + (heroOpen ? " open" : "") + '><summary class="dashboard-hero-summary">' +
      '<span>今週の確認</span>' +
      '<span class="dashboard-status ' + (remaining === 0 && lessonSlots ? "complete" : "") + '">' + status + '</span></summary>' +
      '<div class="dashboard-metrics"><div><span>授業</span><strong>' + total + '<small>時間</small></strong></div>' +
      '<div><span>未入力</span><strong>' + remaining + '<small>コマ</small></strong></div>' +
      '<div><span>予定</span><strong>' + weekEvents.length + '<small>件</small></strong></div></div>' +
      '<div class="dashboard-progress"><span style="width:' + (lessonSlots ? Math.round(filledSlots / lessonSlots * 100) : 0) + '%"></span></div>' +
      '<div class="dashboard-progress-note"><span>' + filledSlots + ' / ' + lessonSlots + ' コマ入力済み</span><span>' +
      (holidayCount ? holidayCount + '日休み' : '休日なし') + '・' + noteCount + '件の授業メモ</span></div></details>' +
    '<nav class="dashboard-tabs" aria-label="便利機能の表示">' +
      '<button type="button" class="dashboard-tab" data-dashboard-tab="input" aria-pressed="false">授業入力</button>' +
      '<button type="button" class="dashboard-tab" data-dashboard-tab="bulk" aria-pressed="false">一括入力</button>' +
      '<button type="button" class="dashboard-tab" data-dashboard-tab="hours" aria-pressed="false">時数</button>' +
      '<button type="button" class="dashboard-tab" data-dashboard-tab="schedule" aria-pressed="false">予定</button>' +
      '<button type="button" class="dashboard-tab" data-dashboard-tab="settings" aria-pressed="false">保存・設定</button>' +
    '</nav>' +

    '<section class="selection-card convenience-card dashboard-detail" data-dashboard-group="input"><div class="selection-card-head"><h2>選択中のコマ</h2></div>' +
      detail + '</section>' +

    '<section class="dashboard-section bulk-unit-card" data-dashboard-group="bulk"><div class="dashboard-section-head"><div><span class="eyebrow">NEXT WEEK</span><h3>来週を作る' + helpButton("nextWeek", "来週を作るの説明") + '</h3></div></div>' +
      '<p class="dashboard-empty">時間割の反映 → 単元の候補 → 行事の確認の順に進めます。入力済みのコマは上書きしません。</p>' +
      '<button type="button" class="secondary-button dashboard-action" id="makeNextWeek">来週を作る</button></section>' +
    '<section class="dashboard-section bulk-unit-card" data-dashboard-group="bulk"><div class="dashboard-section-head"><div><span class="eyebrow">QUICK PLAN</span><h3>教科ごとの単元名を一括変更' + helpButton("bulkUnit", "一括変更の説明") + '</h3></div></div>' +
      
      '<label class="field"><span>教科</span><select id="bulkUnitSubject"><option value="">教科を選択</option>' +
        WEEKLY_PLAN.visibleSubjects(state).map(function(subject) { return '<option value="' + escapeHTML(subject.id) + '">' + escapeHTML(subject.label) + '</option>'; }).join("") +
      '</select></label>' +
      '<label class="field"><span>単元名</span><input id="bulkUnitName" type="text" list="unitSuggestions" placeholder="例：分数のわり算"></label>' +
      '<button type="button" class="secondary-button dashboard-action" id="bulkUnitPlace">この教科の単元名を週案全体に反映</button>' +
      '<p class="dashboard-settings-note">入力済みの単元名も変更されます。</p>' +
      '<button type="button" class="secondary-button dashboard-action" id="bulkTimetableApply">時間割から空きコマへ反映</button>' +
      '' +
      '<button type="button" class="ghost-button dashboard-action" id="copyPreviousWeekLessons">前の週からコピー</button>' +
      '<p class="dashboard-settings-note">入力のある週から、授業・持ち物・下校などを選んでコピーできます。</p></section>' +

    '<section class="dashboard-section" data-dashboard-group="hours"><div class="dashboard-section-head"><div><span class="eyebrow">SUBJECT HOURS</span><h3>教科別の時数</h3></div><span class="dashboard-count-total">' +
      total + '時間</span></div><div class="dashboard-subject-grid">' + (subjects || '<span class="count-empty">教科を入力すると、ここに集計されます</span>') + '</div></section>' +

    '<section class="dashboard-section range-count-card" data-dashboard-group="hours"><div class="dashboard-section-head"><div><span class="eyebrow">HOUR TRACKER</span><h3>月・年度の時数' + helpButton("hours", "時数の見方の説明") + '</h3></div></div>' +
      (function() {
        const selectedWeek = WEEKLY_PLAN.fromISODate(state.meta.weekStart);
        const monthStart = WEEKLY_PLAN.toISODate(new Date(selectedWeek.getFullYear(), selectedWeek.getMonth(), 1));
        const monthEnd = WEEKLY_PLAN.toISODate(new Date(selectedWeek.getFullYear(), selectedWeek.getMonth() + 1, 0));
        const monthCounts = calculateSubjectCountsForRange(state, monthStart, monthEnd);
        return renderRangeCountSummary((selectedWeek.getMonth() + 1) + "月の時数", monthCounts) +
          '<div class="annual-target-summary"><div class="annual-target-summary-title">教科ごとの年度の時数（実施・予定・学期別・ペース）</div>' +
          renderHoursCards(state) + '</div>';
      })() +
      '</section>' +

    '<section class="dashboard-section dashboard-two-column" data-dashboard-group="schedule"><div><div class="dashboard-section-head"><div><span class="eyebrow">THIS WEEK</span><h3>今週の予定</h3></div></div>' +
      (events ? '<ul class="dashboard-events">' + events + '</ul>' : '<p class="dashboard-empty">年間予定はありません。</p>') +
      '<button type="button" class="ghost-button dashboard-action" id="sideAnnual">年間予定を確認</button></div>' +
    '<div><div class="dashboard-section-head"><div><span class="eyebrow">TIMETABLE</span><h3>時間割</h3></div></div><p class="dashboard-timetable-status">' +
      (timetableTotal ? timetableTotal + "コマ登録済み" : "まだ登録されていません") + '</p><button type="button" class="secondary-button dashboard-action" id="sideTimetable">時間割を確認・登録</button></div></section>' +

    '<section class="dashboard-section" data-dashboard-group="schedule"><div class="dashboard-section-head"><div><span class="eyebrow">DAY TYPE</span><h3>日課種別' + helpButton("dayType", "日課種別の説明") + '</h3></div></div>' +
      '' +
      '<div class="day-type-list">' +
      dates.map(function(date) {
        const key = WEEKLY_PLAN.toISODate(date);
        const holiday = WEEKLY_PLAN.getAnnualHolidayForDate(state, key);
        return '<label class="day-type-row"><span>' + escapeHTML(formatJapaneseDate(date)) + '</span>' +
          '<input type="text" class="day-type-input" data-day-type-date="' + key + '" value="' +
          escapeHTML(WEEKLY_PLAN.getDayType(state, key)) + '" placeholder="通常" list="dayTypeSuggestions"' +
          (holiday ? " disabled" : "") + '></label>';
      }).join("") +
      '</div><datalist id="dayTypeSuggestions"><option value="短縮日課"></option><option value="午前授業"></option>' +
      '<option value="午後授業"></option><option value="参観日"></option><option value="振替休業"></option></datalist></section>' +

    '<section class="settings-section dashboard-ai-card" data-dashboard-group="settings"><div class="section-heading"><div><span class="eyebrow">AI INPUT</span><h3>AIに仮入力してもらう' + helpButton("aiInput", "AI仮入力の説明") + '</h3></div></div>' +
      '<p class="dashboard-settings-note">AIに作ってもらった仮入力JSONを貼り付けると、この週のマスへ反映されます。</p>' +
      '<div class="dashboard-data-actions dashboard-ai-actions"><button type="button" class="secondary-button" id="aiPromptCopy">AIへの頼み方をコピー</button><button type="button" class="ghost-button" id="aiExampleDownload">記入例JSONをダウンロード</button></div>' +
      '<label class="field dashboard-ai-field"><span>AIが作った仮入力JSON</span><textarea id="aiInputText" rows="7" placeholder="AIの回答をそのまま貼り付けてください（コードブロック付きでも読み込めます）"></textarea></label>' +
      '<div class="dashboard-data-actions dashboard-ai-actions"><button type="button" class="secondary-button" id="aiInputApply">貼り付けた内容を読み込む</button><button type="button" class="ghost-button" id="aiInputFileButton">JSONファイルを選ぶ</button><input id="aiInputFile" type="file" accept=".json,application/json" hidden></div>' +
      '<details class="dashboard-ai-example"><summary>記入例を見る</summary><pre>' +
      escapeHTML(JSON.stringify(WEEKLY_PLAN.buildAIInputExample(state), null, 2)) +
      '</pre></details></section>' +
    '<section class="settings-section dashboard-ai-card dashboard-annual-units-card" data-dashboard-group="settings"><div class="section-heading"><div><span class="eyebrow">ANNUAL UNITS</span><h3>年間単元計画を取り込む' + helpButton("annualUnits", "年間単元計画の説明") + '</h3></div></div>' +
      '<p class="dashboard-settings-note">教科書の年間指導計画をAIに読ませて作ったJSONを取り込むと、単元名と学習内容の候補に使えます。</p>' +
      '<div class="dashboard-data-actions dashboard-ai-actions"><button type="button" class="secondary-button" id="annualUnitsPromptCopy">年間単元用の頼み方をコピー</button><button type="button" class="ghost-button" id="annualUnitsExampleDownload">記入例JSONをダウンロード</button></div>' +
      '<label class="field dashboard-ai-field"><span>AIが作った年間単元JSON</span><textarea id="annualUnitsText" rows="7" placeholder="AIの回答をそのまま貼り付けてください（コードブロック付きでも読み込めます。複数教科をまとめた配列でも大丈夫です）"></textarea></label>' +
      '<div class="dashboard-data-actions dashboard-ai-actions"><button type="button" class="secondary-button" id="annualUnitsApply">貼り付けた内容を取り込む</button><button type="button" class="ghost-button" id="annualUnitsFileButton">JSONファイルを選ぶ</button><input id="annualUnitsFile" type="file" accept=".json,application/json" hidden></div>' +
      '<details class="dashboard-ai-example"><summary>記入例を見る</summary><pre>' +
      escapeHTML(JSON.stringify(WEEKLY_PLAN.buildAnnualUnitsExample(), null, 2)) +
      '</pre></details>' +
      '<div class="annual-units-list-wrap"><h4 class="annual-units-list-title">取り込んだ年間単元</h4>' +
      renderAnnualUnitsList(state) + '</div></section>' +
    '<section class="settings-section dashboard-data-card" data-dashboard-group="settings"><div class="section-heading"><div><span class="eyebrow">DATA</span><h3>データを保管する' + helpButton("dataBackup", "データ保管の説明") + '</h3></div></div>' +
      '<p class="dashboard-settings-note">週案はこの端末の中に自動保存されます。念のためJSONの書き出しもおすすめです。</p>' +
      (function() {
        const backup = WEEKLY_PLAN.backupReminderStatus(state);
        const lastLabel = backup.lastExportedAt
          ? new Date(backup.lastExportedAt).toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
          : "まだ書き出していません";
        return '<p class="backup-status' + (backup.due ? " backup-due" : "") + '">最後のJSON書き出し：' +
          escapeHTML(lastLabel) +
          (backup.due ? '<span class="backup-reminder">' + escapeHTML(backup.message) + '</span>' : '') +
          '</p>';
      })() +
      (function() {
        const backups = (typeof WEEKLY_STATE !== "undefined" && WEEKLY_STATE.listAutoBackups)
          ? WEEKLY_STATE.listAutoBackups() : [];
        const items = backups.length
          ? '<ul class="auto-backup-list">' + backups.map(function(entry) {
              const when = new Date(entry.createdAt).toLocaleString("ja-JP", {
                year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"
              });
              return '<li class="auto-backup-item"><span>' + escapeHTML(when) + '・' +
                escapeHTML(entry.reason || "自動バックアップ") + '</span>' +
                '<button type="button" class="ghost-button" data-auto-backup-restore="' +
                escapeHTML(entry.id) + '">この控えに戻す</button></li>';
            }).join("") + '</ul>'
          : '<p class="dashboard-settings-note">控えはまだありません。</p>';
        return '<div class="auto-backup-block"><h4 class="auto-backup-title">自動バックアップ（控え）</h4>' +
          '<p class="dashboard-settings-note">大きな操作の直前に控えを残します（直近5件）。</p>' +
          items + '</div>';
      })() +
      '<label class="field dashboard-drive-field"><span>Google Driveの保管フォルダ</span><input id="driveFolderUrl" type="url" value="' + escapeHTML(getDriveFolderUrl()) + '" placeholder="DriveフォルダのURLを貼り付け"></label>' +
      '<div class="dashboard-data-actions"><button type="button" class="secondary-button" id="openDriveFolder">Google Driveを開く</button><button type="button" class="ghost-button" id="dashboardExport">JSONを書き出す</button><button type="button" class="ghost-button" id="dashboardImport">JSONを読み込む</button></div>' +
      '' + '</section>' +
    '<section class="settings-section summary-tool-card dashboard-settings-card" data-dashboard-group="settings"><div class="section-heading"><div><span class="eyebrow">SETTINGS</span><h3>週案の基本設定</h3></div>' +
      '<button type="button" class="ghost-button" id="openSettings">設定を開く</button></div><p class="dashboard-settings-note">曜日・授業時数・行の表示・印刷レイアウトを調整できます。</p>' +
      '<div class="dashboard-data-actions dashboard-settings-actions">' +
      '<button type="button" class="ghost-button" id="setupGuideShow">はじめの案内をもう一度見る</button>' +
      '<button type="button" class="ghost-button" id="newSchoolYear">新しい年度を始める</button></div>' +
      '<p class="dashboard-settings-note">「新しい年度を始める」は、時間割や表示・印刷の設定を引き継いで、週案・期首累計・年間単元・年間予定を空にします。実行前にJSONの書き出しを促します。</p></section>';
  const aiTextEl = target.querySelector ? target.querySelector("#aiInputText") : null;
  if (aiTextEl && aiDraft) aiTextEl.value = aiDraft;
  const annualUnitsTextEl = target.querySelector ? target.querySelector("#annualUnitsText") : null;
  if (annualUnitsTextEl && annualUnitsDraft) annualUnitsTextEl.value = annualUnitsDraft;
  target.querySelectorAll("[data-dashboard-tab]").forEach(function(button) {
    const active = button.dataset.dashboardTab === activePane;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}
function renderSelectedEditor() { return ""; }


function renderSettingsModal(state, group) {
  const target = document.getElementById("settingsContent");
  if (!target) return;
  const label = state.settings.labels;
  const groups = ["basic", "display", "hours", "print"];
  const activeGroup = groups.includes(group) ? group
    : groups.includes(target.dataset.activeSettingsGroup) ? target.dataset.activeSettingsGroup : "basic";
  target.dataset.activeSettingsGroup = activeGroup;
  const groupTabs = '<nav class="settings-group-tabs" aria-label="設定の種類">' +
    [["basic", "基本"], ["display", "表示"], ["hours", "時数"], ["print", "印刷"]].map(function(item) {
      const active = item[0] === activeGroup;
      return '<button type="button" class="settings-group-tab' + (active ? " active" : "") +
        '" data-settings-group-tab="' + item[0] + '" aria-pressed="' + (active ? "true" : "false") + '">' +
        item[1] + '</button>';
    }).join("") + '</nav>';

  target.innerHTML =
    '<div class="settings-modal-head"><div><span class="eyebrow">SETTINGS</span><h2 id="settingsTitle">週案の設定</h2><p>曜日、週案の構成、印刷レイアウトなどをここで調整します。</p></div>' +
      '<button type="button" class="ghost-button" id="settingsClose">閉じる</button></div>' + groupTabs +
    '<section class="settings-section" data-settings-group="basic"><div class="section-heading"><div><span class="eyebrow">WEEK</span><h3>週の基本情報</h3></div></div>' +
      '<div class="form-grid two"><label class="field"><span>学級</span><input id="metaGradeClass" type="text" value="' + escapeHTML(state.meta.gradeClass) + '" placeholder="6-1"></label>' +
      '<label class="field"><span>週の開始日</span><input id="metaWeekStart" type="date" value="' + escapeHTML(state.meta.weekStart) + '"></label></div>' +
      '<label class="field"><span>学校名（印刷時に表示）</span><input id="metaSchoolName" type="text" value="' + escapeHTML(state.meta.schoolName) + '" placeholder="学校名"></label>' +
      '<div class="form-grid two"><label class="field"><span>先生名</span><input id="metaTeacherName" type="text" value="' + escapeHTML(state.meta.teacherName) + '" placeholder="任意"></label>' +
      '<label class="field"><span>週案タイトル</span><input id="metaTitle" type="text" value="' + escapeHTML(state.meta.title) + '" placeholder="週案"></label></div></section>' +
    '<section class="settings-section" data-settings-group="display"><div class="section-heading"><div><span class="eyebrow">DISPLAY</span><h3>表示する曜日</h3></div></div>' +
      '<div class="weekday-grid">' +
      [[1,"月"],[2,"火"],[3,"水"],[4,"木"],[5,"金"],[6,"土"],[0,"日"]].map(function(item) {
        return '<label class="toggle-chip"><input type="checkbox" data-weekday="' + item[0] + '"' +
          (state.settings.weekdays.includes(item[0]) ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></section>' +
    '<section class="settings-section" data-settings-group="display"><div class="section-heading"><div><span class="eyebrow">SUBJECTS</span><h3>表示する教科</h3></div></div>' +
      '<p class="settings-explain">学級の学年に合わせた教科だけを、教科ボタンとプルダウンに出します（生活は1・2年、理科・社会・総合・外国語は3年以上、家庭は5・6年、委員会・クラブは4年以上が初期値です）。学校の事情に合わせてここで調整できます。既に入力されている教科は、チェックを外しても選択肢に残ります。</p>' +
      '<div class="weekday-grid subject-visibility-grid">' +
      WEEKLY_PLAN.SUBJECTS.map(function(subject) {
        const entered = WEEKLY_PLAN.enteredSubjectIds(state).has(subject.id);
        return '<label class="toggle-chip"><input type="checkbox" data-subject-visible="' + escapeHTML(subject.id) + '"' +
          (WEEKLY_PLAN.isSubjectVisible(state, subject.id) ? " checked" : "") + '><span>' + escapeHTML(subject.label) +
          (entered ? '<small>入力済み</small>' : '') + '</span></label>';
      }).join("") + '</div>' +
      '<button type="button" class="ghost-button" id="subjectVisibilityReset">学年の標準構成に戻す</button></section>' +
    '<section class="settings-section" data-settings-group="display"><div class="section-heading"><div><span class="eyebrow">ROWS</span><h3>学校に合わせて週案を組み立てる</h3></div><span class="mini-help">表示・名前・順番を変更</span></div>' +
      '<p class="settings-explain">授業時数に数えるのは「時間目」の行だけです。中休み・給食・そうじ・帰りの会・下校などは自由な行として追加できます。</p>' +
      '<div class="period-quick"><span>授業時数</span>' +
      [4,5,6,7,8].map(function(n) {
        return '<button type="button" class="quick-button ' + (state.settings.periodCount === n ? "active" : "") +
          '" data-period-count="' + n + '">' + n + "時間まで</button>";
      }).join("") + '</div>' +
      '<div class="row-settings">' +
      WEEKLY_PLAN.getAllRows(state).slice().sort(function(a, b) { return state.settings.rowOrder.indexOf(a.id) - state.settings.rowOrder.indexOf(b.id); }).map(function(row, index, allRows) {
        const visible = row.type === "lesson"
          ? row.period <= state.settings.periodCount && state.settings.visible[row.id] !== false
          : state.settings.visible[row.id] !== false;
        const labelValue = row.type === "lesson"
          ? row.period + "時間目"
          : (state.settings.labels[row.labelKey] || state.settings.labels[row.id] || row.defaultLabel);
        const canToggle = row.type !== "lesson" || row.period <= state.settings.periodCount;
        return '<div class="row-setting" data-row-setting="' + row.id + '"><label class="row-setting-main"><input type="checkbox" data-row-visible="' + row.id + '"' +
          (visible ? " checked" : "") + (canToggle ? "" : " disabled") + '><span>' + escapeHTML(labelValue) + '</span></label>' +
          (row.type === "lesson" ? '<span class="row-fixed-label">' + row.period + '時間目</span>' :
            '<input class="row-label-input" data-row-label="' + (row.labelKey || row.id) + '" type="text" value="' + escapeHTML(labelValue) + '" aria-label="' + escapeHTML(labelValue) + 'の表示名">') +
          '<div class="row-order-actions"><button type="button" class="ghost-button row-move-button" data-row-move-up="' + row.id + '" aria-label="' + escapeHTML(labelValue) + 'を上へ"' + (index === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="ghost-button row-move-button" data-row-move-down="' + row.id + '" aria-label="' + escapeHTML(labelValue) + 'を下へ"' + (index === allRows.length - 1 ? ' disabled' : '') + '>↓</button>' +
          (row.custom ? '<button type="button" class="ghost-button row-remove-button" data-row-remove="' + row.id + '">削除</button>' : '') + '</div></div>';
      }).join("") + '</div>' +
      '<div class="custom-row-actions"><span>学校独自の行を追加</span><button type="button" class="secondary-button" data-row-add="text">文字入力の行</button><button type="button" class="secondary-button" data-row-add="time">時刻の行</button></div></section>' +
    '<section class="settings-section" data-settings-group="hours"><div class="section-heading"><div><span class="eyebrow">ANNUAL HOURS</span><h3>教科ごとの年間標準時数</h3></div></div>' +
      '<p class="settings-explain">学校・学年で使う年間標準時数を入力します。空欄の教科はペース表示の対象にしません。「集計対象」のチェックを外した教科は時数に数えません（委員会・クラブ・行事は最初から対象外です）。</p>' +
      '<div class="annual-hours-settings">' +
      WEEKLY_PLAN.visibleSubjects(state, Object.keys(state.settings.annualHours || {})).map(function(subject) {
        const value = Object.prototype.hasOwnProperty.call(state.settings.annualHours || {}, subject.id) ? state.settings.annualHours[subject.id] : "";
        const counted = WEEKLY_PLAN.isCountedSubject(state, subject.id);
        return '<div class="annual-hours-setting"><span><i style="background:' + escapeHTML(subject.color) + '"></i>' + escapeHTML(subject.label) + '</span>' +
          '<input type="number" min="0" max="2000" step="1" inputmode="numeric" data-annual-hours="' + escapeHTML(subject.id) + '" value="' + escapeHTML(value === "" ? "" : String(value)) + '" placeholder="未設定" aria-label="' + escapeHTML(subject.label) + 'の年間標準時数">' +
          '<small>時間</small>' +
          '<label class="counted-toggle"><input type="checkbox" data-count-subject="' + escapeHTML(subject.id) + '"' +
          (counted ? " checked" : "") + '><span>集計対象</span></label></div>';
      }).join("") + '</div></section>' +
    '<section class="settings-section" data-settings-group="hours"><div class="section-heading"><div><span class="eyebrow">INITIAL HOURS</span><h3>期首累計（年度途中から使い始めた場合）</h3></div></div>' +
      '<p class="settings-explain">基準日までにすでに実施した時数を教科ごとに入力します。年度累計は「期首累計＋基準日の翌日以降の週案コマ数」で計算し、基準日以前のコマは二重計上を避けるため集計に含めません。未入力の場合はこれまでどおり全コマを数えます。</p>' +
      '<label class="field"><span>基準日（この日までの実施分）</span><input id="initialHoursDate" type="date" value="' +
      escapeHTML(state.settings.initialHoursDate || "") + '"></label>' +
      '<div class="annual-hours-settings initial-hours-settings">' +
      WEEKLY_PLAN.visibleSubjects(state, Object.keys(state.settings.initialHours || {})).map(function(subject) {
        const value = Object.prototype.hasOwnProperty.call(state.settings.initialHours || {}, subject.id) ? state.settings.initialHours[subject.id] : "";
        return '<label class="annual-hours-setting"><span><i style="background:' + escapeHTML(subject.color) + '"></i>' + escapeHTML(subject.label) + '</span>' +
          '<input type="number" min="0" max="2000" step="1" inputmode="numeric" data-initial-hours="' + escapeHTML(subject.id) + '" value="' + escapeHTML(value === "" ? "" : String(value)) + '" placeholder="0" aria-label="' + escapeHTML(subject.label) + 'の期首累計">' +
          '<small>時間</small></label>';
      }).join("") + '</div></section>' +
    (function() {
      const config = WEEKLY_PLAN.getTermConfig(state);
      return '<section class="settings-section" data-settings-group="basic"><div class="section-heading"><div><span class="eyebrow">TERMS</span><h3>学期区切りと年度終了日</h3></div></div>' +
      '<p class="settings-explain">学期別の時数と、残りの授業週数（ペース表示）の計算に使います。初期値は一般的な区切りです。学校に合わせて変更してください。</p>' +
      '<div class="print-setting-row"><span class="print-setting-label">学期制</span>' +
      '<div class="segmented"><label><input type="radio" name="termSystem" value="3"' +
      (config.system === "3" ? " checked" : "") + '><span>3学期制</span></label>' +
      '<label><input type="radio" name="termSystem" value="2"' +
      (config.system === "2" ? " checked" : "") + '><span>2学期制</span></label></div></div>' +
      '<div class="form-grid two">' +
      config.terms.map(function(term, index) {
        return '<label class="field"><span>' + escapeHTML(term.label) + 'の開始日</span>' +
          '<input type="date" data-term-start="term' + (index + 1) + '" value="' + escapeHTML(term.start) + '"></label>';
      }).join("") +
      '<label class="field"><span>年度終了日</span><input id="yearEndDate" type="date" value="' +
      escapeHTML(config.yearEnd) + '"></label></div>' +
      '<button type="button" class="ghost-button" id="termReset">学期区切りと年度終了日を初期値に戻す</button></section>';
    })() +
    '<section class="settings-section" data-settings-group="print"><div class="section-heading"><div><span class="eyebrow">PRINT</span><h3>印刷レイアウト</h3></div></div>' +
      '<p class="settings-explain">表示する行は上の「週案の構成」の表示切替と連動します。行が多い場合は、1枚に収まるよう自動で少し縮小します。</p>' +
      '<div class="print-setting-row"><span class="print-setting-label">向き</span>' +
      '<div class="segmented"><label><input type="radio" name="printOrientation" value="portrait"' +
        (state.settings.printOrientation === "portrait" ? " checked" : "") + '><span>A4 縦</span></label>' +
        '<label><input type="radio" name="printOrientation" value="landscape"' +
        (state.settings.printOrientation === "landscape" ? " checked" : "") + '><span>A4 横</span></label></div></div>' +
      '<div class="print-setting-row"><span class="print-setting-label">文字サイズ</span>' +
      '<div class="segmented">' +
      [["small", "小"], ["normal", "標準"], ["large", "大"]].map(function(item) {
        return '<label><input type="radio" name="printFontSize" value="' + item[0] + '"' +
          (state.settings.printFontSize === item[0] ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<div class="print-setting-row"><span class="print-setting-label">余白</span>' +
      '<div class="segmented">' +
      [["narrow", "狭い"], ["normal", "標準"]].map(function(item) {
        return '<label><input type="radio" name="printMargin" value="' + item[0] + '"' +
          (state.settings.printMargin === item[0] ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<div class="print-setting-row"><span class="print-setting-label">背景色</span>' +
      '<div class="segmented print-theme-options">' +
      [["pink", "ピンク"], ["blue", "水色"], ["green", "グリーン"], ["yellow", "イエロー"], ["none", "なし"]].map(function(item) {
        return '<label><input type="radio" name="printTheme" value="' + item[0] + '"' +
          (state.settings.printTheme === item[0] ? " checked" : "") +
          '><span><i class="theme-swatch theme-swatch-' + item[0] + '"></i>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<div class="print-setting-row print-illustration-row"><span class="print-setting-label">イラスト</span>' +
      printIllustrationOptions(state) + '</div>' +
      '<p class="settings-explain">「月のイラスト（自動）」は、表示中の週の月の1つ目のイラストを自動で出します。その月のほかのイラストや行事のイラストも下から選べます。特定のイラストを選んだ場合は、月が変わってもそのまま出ます。自動に戻したいときは「月のイラスト（自動）」を選び直してください。</p>' +
      '<div class="print-setting-row"><span class="print-setting-label">休業日・祝日の表示</span>' +
      '<div class="segmented">' +
      [["band", "大きな文字"], ["stripe", "斜線"]].map(function(item) {
        return '<label><input type="radio" name="holidayDisplay" value="' + item[0] + '"' +
          (state.settings.holidayDisplay === item[0] ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<div class="print-setting-row"><span class="print-setting-label">学習内容</span>' +
      '<div class="segmented">' +
      [["show", "印刷する"], ["hide", "印刷しない"]].map(function(item) {
        const checked = (item[0] === "show") === (state.settings.showLessonContentInPrint !== false);
        return '<label><input type="radio" name="showLessonContentInPrint" value="' + item[0] + '"' +
          (checked ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<div class="print-setting-row"><span class="print-setting-label">単元の進み具合</span>' +
      '<div class="segmented">' +
      [["show", "印刷する"], ["hide", "印刷しない"]].map(function(item) {
        const checked = (item[0] === "show") === (state.settings.showUnitProgressInPrint !== false);
        return '<label><input type="radio" name="showUnitProgressInPrint" value="' + item[0] + '"' +
          (checked ? " checked" : "") + '><span>' + item[1] + '</span></label>';
      }).join("") + '</div></div>' +
      '<p class="settings-explain">学習内容と進み具合（「3/8」など）は、単元名の下に小さく印刷されます。入力画面では常に出ます。背景色は紙面全体に付きます。白黒印刷やインクを節約したい場合は「なし」を選んでください。</p></section>';
}


function renderAnnualModal(state) {
  const target = document.getElementById("annualContent");
  if (!target) return;

  const annual = state.calendar && Array.isArray(state.calendar.annual)
    ? state.calendar.annual.slice().sort(function(a, b) {
        return String(a.startDate || "").localeCompare(String(b.startDate || "")) ||
          String(a.name || "").localeCompare(String(b.name || ""), "ja");
      })
    : [];

  const items = annual.length
    ? annual.map(function(entry) {
        const kindLabel = entry.kind === "closure" ? "休業" : entry.kind === "holiday" ? "祝日" : "行事";
        const end = entry.endDate && entry.endDate !== entry.startDate ? entry.endDate : "";
        return '<div class="annual-item" data-annual-id="' + escapeHTML(entry.id) + '">' +
          '<div class="annual-item-head"><span class="annual-kind ' + (entry.kind === "event" ? "event" : "holiday") + '">' + kindLabel + '</span>' +
            '<button type="button" class="ghost-button" data-annual-delete="' + escapeHTML(entry.id) + '">削除</button></div>' +
          '<div class="annual-item-grid">' +
            '<label class="field"><span>開始日</span><input type="date" data-annual-field="startDate" data-annual-id="' + escapeHTML(entry.id) + '" value="' + escapeHTML(entry.startDate) + '"></label>' +
            '<label class="field"><span>終了日</span><input type="date" data-annual-field="endDate" data-annual-id="' + escapeHTML(entry.id) + '" value="' + escapeHTML(end) + '" placeholder="' + escapeHTML(entry.startDate) + '"></label>' +
            '<label class="field"><span>種類</span><select data-annual-field="kind" data-annual-id="' + escapeHTML(entry.id) + '">' +
              '<option value="event"' + (entry.kind === "event" ? " selected" : "") + '>行事</option>' +
              '<option value="holiday"' + (entry.kind === "holiday" ? " selected" : "") + '>祝日</option>' +
              '<option value="closure"' + (entry.kind === "closure" ? " selected" : "") + '>休業（長期休業）</option>' +
            '</select></label>' +
            '<label class="field annual-name-field"><span>名称</span><input type="text" data-annual-field="name" data-annual-id="' + escapeHTML(entry.id) + '" value="' + escapeHTML(entry.name) + '"></label>' +
          '</div>' +
          '<div class="annual-item-foot"><button type="button" class="secondary-button" data-annual-save="' + escapeHTML(entry.id) + '">変更を保存</button></div>' +
        '</div>';
      }).join("")
    : '<div class="annual-empty">まだ年間予定がありません。</div>';

  const today = WEEKLY_PLAN.toISODate(new Date());

  target.innerHTML =
    '<div class="settings-modal-head"><div><span class="eyebrow">CALENDAR</span><h2 id="annualTitle">年間予定</h2><p>行事や祝日を登録すると、該当週の「行事予定」へ自動で表示します。祝日と休業（夏休みなどの長期休業）はその日の全コマを休日表示にし、時数のペース計算でも休業の週を除きます。</p></div>' +
      '<button type="button" class="ghost-button" id="annualClose">閉じる</button></div>' +
    '<section class="settings-section holiday-import-section"><div class="section-heading"><div><span class="eyebrow">HOLIDAYS</span><h3>' + (WEEKLY_PLAN.fromISODate(state.meta.weekStart).getMonth() >= 3 ? WEEKLY_PLAN.fromISODate(state.meta.weekStart).getFullYear() : WEEKLY_PLAN.fromISODate(state.meta.weekStart).getFullYear() - 1) + '年度の祝日</h3></div></div>' +
      '<p class="settings-explain">内閣府が公表している祝日データ（' + WEEKLY_PLAN.NATIONAL_HOLIDAYS_COVERAGE_END + 'まで収録）から、選択中の週が属する年度（4月〜翌年3月）の祝日を登録します。インターネット接続は不要です。手入力の予定は上書きせず、同じ日付に祝日・休業がある日は追加しません。収録範囲を超える期間は推測で登録せず、その旨をお知らせします。</p>' +
      '<button type="button" class="header-button secondary-button" id="annualImportHolidays">祝日を自動登録</button>' +
      '<p class="mini-help">初回登録時はインターネット接続が必要です。登録後は端末に保存されます。</p></section>' +
    '<section class="settings-section annual-csv-section"><div class="section-heading"><div><span class="eyebrow">CSV</span><h3>年間予定をまとめて登録</h3></div></div>' +
      '<p class="settings-explain">学校の年間行事予定をCSVで読み込めます。先にテンプレートを保存し、開始日・終了日・種類・名称を入力してください。登録済みの予定もCSV保存でき、読み込みは追加方式で既存の予定を削除・上書きしません。</p>' +
      '<div class="dialog-actions"><button type="button" class="secondary-button" id="annualCSVTemplate">CSVテンプレート</button><button type="button" class="header-button secondary-button" id="annualCSVImportButton">CSVを読み込む</button><button type="button" class="header-button secondary-button" id="annualCSVExportButton">登録済みをCSV保存</button><input id="annualCSVInput" type="file" accept=".csv,text/csv" hidden></div>' +
      '<p class="mini-help">日付は YYYY-MM-DD、種類は「行事」「祝日」「休業」。同じ内容は重複登録しません。</p></section>' +
    '<section class="settings-section annual-add-section"><div class="section-heading"><div><span class="eyebrow">ADD</span><h3>年間予定を追加</h3></div><span class="mini-help">1日だけなら終了日は空欄でOK</span></div>' +
      '<div class="annual-form-grid">' +
        '<label class="field"><span>開始日</span><input id="annualStartDate" type="date" value="' + escapeHTML(today) + '"></label>' +
        '<label class="field"><span>終了日</span><input id="annualEndDate" type="date"></label>' +
        '<label class="field"><span>種類</span><select id="annualKind"><option value="event">行事</option><option value="holiday">祝日</option><option value="closure">休業（長期休業）</option></select></label>' +
        '<label class="field annual-name-field"><span>名称</span><input id="annualName" type="text" placeholder="例：運動会／冬休み"></label>' +
      '</div>' +
      '<button type="button" class="header-button primary" id="annualAdd">年間予定に追加</button></section>' +
    '<section class="settings-section"><div class="section-heading"><div><span class="eyebrow">LIST</span><h3>登録済みの年間予定</h3></div><span class="mini-help">' + annual.length + '件</span></div>' +
      '<div class="annual-list">' + items + '</div></section>';
}

window.WEEKLY_RENDER = {
  formatWeekLabel,
  formatWeekDateRange,
  estimatePrintHeightMm,
  printScaleForState,
  renderPreview,
  renderAnnualModal,
  renderSidebar,
  sideDetailSelects,
  renderSummary,
  calculateSubjectCounts,
  calculateSubjectCountsForRange,
  renderAnnualTargetSummary,
  renderHoursCards,
  renderAnnualUnitsList,
  collectUnitSuggestions,
  renderUnitSuggestionList,
  unitSuggestionListId,
  updatePrintLessonView,
  updatePrintTextView,
  updatePrintTimeView,
  renderSettingsModal
};
