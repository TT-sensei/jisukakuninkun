// AI仮入力・バックアップ促し・年度更新。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

// ---- AI仮入力 ----
// エージェント型AIに名前付き項目のJSONで仮入力してもらうための形式。
// 丸ごとの保存データ（JSON読み込み）とは別に、その週のマスだけを対象にする。
const AI_INPUT_TEXT_ROWS = {
  "行事予定": "event",
  "朝": "morning",
  "中休み": "break",
  "昼①": "lunch1",
  "昼②": "lunch2",
  "持ち物": "items",
  "下校": "leaving"
};
const AI_INPUT_KEYS = ["週の開始日", "授業", "お知らせ"].concat(Object.keys(AI_INPUT_TEXT_ROWS));
const AI_INPUT_LESSON_KEYS = ["日付", "時間目", "教科", "単元", "学習内容", "欠課", "メモ"];

function isPlainObjectValue(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// AIの回答をそのまま貼れるよう、コードブロック記号や前後の文章を取り除く。
// AI仮入力（オブジェクト）と年間単元（オブジェクト／配列）の両方で使う。
function parseNamedJSONText(text, emptyMessage) {
  let source = String(text || "").trim();
  if (!source) throw new Error(emptyMessage || "JSONが空です。AIの回答を貼り付けてください。");
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) source = fenced[1].trim();
  const objectStart = source.indexOf("{");
  const arrayStart = source.indexOf("[");
  let start = -1;
  let end = -1;
  if (arrayStart >= 0 && (objectStart < 0 || arrayStart < objectStart)) {
    start = arrayStart;
    end = source.lastIndexOf("]");
  } else if (objectStart >= 0) {
    start = objectStart;
    end = source.lastIndexOf("}");
  }
  if (start < 0 || end <= start) {
    throw new Error("JSONが見つかりません。{ から } までのJSONを貼り付けてください。");
  }
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch (error) {
    throw new Error("JSONの形式が正しくありません（" + error.message + "）。カンマや引用符を確認してください。");
  }
}

function parseAIInputText(text) {
  const data = parseNamedJSONText(text, "仮入力JSONが空です。AIの回答を貼り付けてください。");
  if (!isPlainObjectValue(data)) throw new Error("仮入力JSONは { } で囲まれたオブジェクトにしてください。");
  return data;
}

function formatAIInputDate(dateKey) {
  const date = fromISODate(dateKey);
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  return (date.getMonth() + 1) + "/" + date.getDate() + "（" + weekdays[date.getDay()] + "）";
}

// 全項目を検証し、問題があれば一覧で返す。エラーがある場合は何も反映しない。
function validateAIInput(data, state) {
  const errors = [];
  const plan = { weekStart: state.meta.weekStart, lessons: [], texts: [], notice: null };
  if (!isPlainObjectValue(data)) {
    return { errors: ["仮入力JSONは { } で囲まれたオブジェクトにしてください。"], plan: plan };
  }

  Object.keys(data).forEach(function(key) {
    if (!AI_INPUT_KEYS.includes(key)) {
      errors.push("知らない項目「" + key + "」があります。使える項目は「" + AI_INPUT_KEYS.join("」「") + "」です。");
    }
  });

  if (data["週の開始日"] !== undefined) {
    if (!isValidISODate(data["週の開始日"])) {
      errors.push("「週の開始日」は YYYY-MM-DD 形式の日付にしてください（例：2027-01-11）。");
    } else {
      plan.weekStart = toISODate(getMonday(fromISODate(data["週の開始日"])));
    }
  }
  const weekDates = getWeekDates(plan.weekStart, [0, 1, 2, 3, 4, 5, 6]).map(toISODate);
  const weekRangeLabel = formatAIInputDate(weekDates[0]) + "〜" + formatAIInputDate(weekDates[6]);
  const visibleWeekdays = new Set(state.settings.weekdays || [1, 2, 3, 4, 5]);

  function checkDate(value, where) {
    if (!isValidISODate(value)) {
      errors.push(where + "：日付は YYYY-MM-DD 形式にしてください（例：" + weekDates[0] + "）。");
      return false;
    }
    if (!weekDates.includes(value)) {
      errors.push(where + "：" + value + " は対象の週（" + weekRangeLabel + "）の範囲外です。");
      return false;
    }
    if (!visibleWeekdays.has(fromISODate(value).getDay())) {
      errors.push(where + "：" + formatAIInputDate(value) + " は週案に表示されていない曜日です。「週案の設定」で表示する曜日を確認してください。");
      return false;
    }
    return true;
  }

  const seenLessons = new Set();
  if (data["授業"] !== undefined) {
    if (!Array.isArray(data["授業"])) {
      errors.push("「授業」は [ ] の配列にしてください。");
    } else {
      data["授業"].forEach(function(item, index) {
        const where = "授業の" + (index + 1) + "件目";
        if (!isPlainObjectValue(item)) {
          errors.push(where + "：{ } のオブジェクトにしてください。");
          return;
        }
        Object.keys(item).forEach(function(key) {
          if (!AI_INPUT_LESSON_KEYS.includes(key)) {
            errors.push(where + "：知らない項目「" + key + "」があります。使える項目は「" + AI_INPUT_LESSON_KEYS.join("」「") + "」です。");
          }
        });
        const dateKey = item["日付"];
        const dateOk = checkDate(dateKey, where);
        const period = Number(item["時間目"]);
        let periodOk = true;
        if (!Number.isInteger(period) || period < 1 || period > 8) {
          errors.push(where + "：「時間目」は1〜8の整数にしてください。");
          periodOk = false;
        } else if (period > state.settings.periodCount || state.settings.visible["p" + period] === false) {
          errors.push(where + "：" + period + "時間目は週案に表示されていません。「週案の設定」で時間目の表示を確認してください。");
          periodOk = false;
        }
        const absent = item["欠課"] === true;
        if (item["欠課"] !== undefined && typeof item["欠課"] !== "boolean") {
          errors.push(where + "：「欠課」は true か false にしてください。");
        }
        const subject = item["教科"] === undefined ? "" : String(item["教科"]).trim();
        if (!subject && !absent) {
          errors.push(where + "：「教科」がありません。欠課のときは「欠課\": true と書いてください。");
        } else if (subject && !SUBJECTS.some(function(entry) { return entry.id === subject; })) {
          errors.push(where + "：教科「" + subject + "」は使えません。使える教科は「" +
            SUBJECTS.map(function(entry) { return entry.id; }).join("」「") + "」です。");
        }
        const unit = item["単元"] === undefined ? null : String(item["単元"]);
        const content = item["学習内容"] === undefined ? null : String(item["学習内容"]);
        const note = item["メモ"] === undefined ? null : String(item["メモ"]);
        if (dateOk && periodOk) {
          const slotKey = dateKey + "|p" + period;
          if (seenLessons.has(slotKey)) {
            errors.push(where + "：" + formatAIInputDate(dateKey) + "の" + period + "時間目が重複しています。");
            return;
          }
          seenLessons.add(slotKey);
          plan.lessons.push({ dateKey: dateKey, period: period, subject: subject, unit: unit, content: content, note: note, absent: absent });
        }
      });
    }
  }

  Object.keys(AI_INPUT_TEXT_ROWS).forEach(function(label) {
    const value = data[label];
    if (value === undefined) return;
    const rowId = AI_INPUT_TEXT_ROWS[label];
    if (!isPlainObjectValue(value)) {
      errors.push("「" + label + "」は { \"日付\": \"内容\" } の形にしてください。");
      return;
    }
    if (state.settings.visible[rowId] === false) {
      errors.push("「" + label + "」の行は週案に表示されていません。「週案の設定」で行の表示を確認してください。");
      return;
    }
    Object.keys(value).forEach(function(dateKey) {
      const where = "「" + label + "」の" + dateKey;
      if (!checkDate(dateKey, where)) return;
      let text = value[dateKey];
      if (typeof text !== "string" && typeof text !== "number") {
        errors.push(where + "：内容は文字列にしてください。");
        return;
      }
      text = String(text);
      if (rowId === "leaving" && text.trim() !== "") {
        const match = text.trim().match(/^(\d{1,2}):([0-5]\d)$/);
        if (!match || Number(match[1]) > 23) {
          errors.push(where + "：下校時刻は「15:30」のような時刻にしてください。");
          return;
        }
        text = String(Number(match[1])).padStart(2, "0") + ":" + match[2];
      }
      plan.texts.push({ dateKey: dateKey, rowId: rowId, label: label, text: text });
    });
  });

  if (data["お知らせ"] !== undefined) {
    if (typeof data["お知らせ"] !== "string") {
      errors.push("「お知らせ」は文字列にしてください。");
    } else if (state.settings.visible.notice === false) {
      errors.push("「お知らせ」は週案に表示されていません。「週案の設定」で表示を確認してください。");
    } else {
      plan.notice = data["お知らせ"];
    }
  }

  if (!errors.length && !plan.lessons.length && !plan.texts.length && plan.notice === null) {
    errors.push("反映できる項目がありません。「授業」や「持ち物」などを入れてください。");
  }
  return { errors: errors, plan: plan };
}

// 上書きになるマスの数。確認ダイアログの前提として数える。
function countAIInputOverwrites(state, plan) {
  let count = 0;
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    if (cell.absent || cell.subject || String(cell.unit || "").trim() || String(cell.note || "").trim()) count += 1;
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    const current = item.rowId === "leaving" ? cell.time : cell.text;
    if (String(current || "").trim() !== "") count += 1;
  });
  if (plan.notice !== null && getWeekNotice(state, plan.weekStart).trim() !== "") count += 1;
  return count;
}

function applyAIInput(state, plan) {
  state.meta.weekStart = plan.weekStart;
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    if (lesson.unit !== null) cell.unit = lesson.unit;
    if (lesson.content !== null && lesson.content !== undefined) cell.content = lesson.content;
    if (lesson.note !== null) cell.note = lesson.note;
    if (lesson.absent) {
      // 教科が書かれていれば「元の教科」として保持する。
      if (lesson.subject) cell.subject = lesson.subject;
      cell.status = "normal";
      applyLessonSubjectChoice(cell, "__absent__");
    } else if (lesson.subject) {
      cell.status = "normal";
      cell.originalSubject = "";
      applyLessonSubjectChoice(cell, lesson.subject);
    } else {
      cell.absent = false;
      cell.status = "normal";
      cell.originalSubject = "";
    }
    if (!cell.absent && cell.subject && String(cell.unit || "").trim()) {
      applyAnnualUnitToCell(state, lesson.dateKey, "p" + lesson.period);
    }
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    if (item.rowId === "leaving") cell.time = item.text;
    else cell.text = item.text;
  });
  if (plan.notice !== null) setWeekNotice(state, plan.notice, plan.weekStart);
  return {
    lessons: plan.lessons.length,
    texts: plan.texts.length,
    notice: plan.notice !== null
  };
}


// AI仮入力の差分。反映前に「どこが変わるか」を一覧で見せるために使う。
function describeLessonCell(cell) {
  if (!cell || (!cell.absent && !cell.subject && !String(cell.unit || "").trim() &&
      !String(cell.content || "").trim() && !String(cell.note || "").trim())) {
    return "（空）";
  }
  const parts = [];
  if (cell.absent) parts.push(lessonStatusLabel(cell) || "欠課");
  else if (cell.subject) {
    parts.push(cell.status === "transfer"
      ? cell.subject + "（" + lessonStatusLabel(cell) + "）"
      : cell.subject);
  }
  if (!cell.absent && String(cell.unit || "").trim()) parts.push("単元「" + cell.unit + "」");
  if (!cell.absent && String(cell.content || "").trim()) parts.push("学習内容「" + cell.content + "」");
  if (String(cell.note || "").trim()) parts.push("メモ「" + cell.note + "」");
  return parts.join("・") || "（空）";
}

function buildAIInputDiff(state, plan) {
  const diff = [];
  plan.lessons.forEach(function(lesson) {
    const cell = getCell(state, lesson.dateKey, "p" + lesson.period);
    const after = {
      subject: lesson.subject || cell.subject || "",
      unit: lesson.unit !== null ? lesson.unit : (cell.unit || ""),
      content: lesson.content !== null && lesson.content !== undefined
        ? lesson.content : (cell.content || ""),
      note: lesson.note !== null ? lesson.note : (cell.note || ""),
      absent: !!lesson.absent,
      status: lesson.absent ? "absent" : "normal",
      originalSubject: lesson.absent ? (lesson.subject || cell.subject || "") : ""
    };
    const beforeText = describeLessonCell(cell);
    const afterText = describeLessonCell(after);
    if (beforeText === afterText) return;
    diff.push({
      dateKey: lesson.dateKey,
      label: formatAIInputDate(lesson.dateKey) + " " + lesson.period + "時間目",
      before: beforeText,
      after: afterText,
      overwrite: beforeText !== "（空）"
    });
  });
  plan.texts.forEach(function(item) {
    const cell = getCell(state, item.dateKey, item.rowId);
    const current = item.rowId === "leaving" ? (cell.time || "") : (cell.text || "");
    if (String(current) === String(item.text)) return;
    diff.push({
      dateKey: item.dateKey,
      label: formatAIInputDate(item.dateKey) + " " + item.label,
      before: String(current).trim() ? String(current) : "（空）",
      after: String(item.text).trim() ? String(item.text) : "（空）",
      overwrite: String(current).trim() !== ""
    });
  });
  if (plan.notice !== null) {
    const currentNotice = getWeekNotice(state, plan.weekStart);
    if (currentNotice !== plan.notice) {
      diff.push({
        dateKey: plan.weekStart,
        label: "お知らせ",
        before: currentNotice.trim() ? currentNotice : "（空）",
        after: plan.notice.trim() ? plan.notice : "（空）",
        overwrite: currentNotice.trim() !== ""
      });
    }
  }
  return diff;
}

// バックアップ（JSON書き出し）の促し判定。しつこく出さないよう、
// 表示は保存・設定タブの中だけに留める前提の控えめな判定にする。
function backupReminderStatus(state, now) {
  const current = now && typeof now.getTime === "function" && Number.isFinite(now.getTime()) ? now : new Date();
  const last = state.settings && isValidExportedAt(state.settings.lastExportedAt)
    ? new Date(state.settings.lastExportedAt) : null;
  if (!last) {
    return { due: true, lastExportedAt: "", daysSince: null,
      message: "まだJSONを書き出していません。端末を変えるとデータは自動では引き継がれないので、一度書き出しておくと安心です。" };
  }
  const daysSince = Math.floor((current.getTime() - last.getTime()) / 86400000);
  const yearEndSoon = current.getMonth() === 2; // 3月は年度末
  if (daysSince >= 30) {
    return { due: true, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince,
      message: "最後のJSON書き出しから" + daysSince + "日たっています。念のため書き出しておくと安心です。" };
  }
  if (yearEndSoon && daysSince >= 7) {
    return { due: true, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince,
      message: "年度末です。新しい年度を始める前に、JSONを書き出しておくと安心です。" };
  }
  return { due: false, lastExportedAt: state.settings.lastExportedAt, daysSince: daysSince, message: "" };
}

// 年度更新: 設定・時間割だけ引き継ぎ、週案・期首累計・年間単元・年間予定を空にする。
// 学期区切りと年度終了日は新しい年度の初期値に戻す（空にすると自動計算される）。
function buildNewSchoolYearState(state) {
  const currentYear = schoolYearOfDate(state.meta.weekStart);
  const nextApril = new Date(currentYear + 1, 3, 1);
  // 4月1日を含む週の月曜は3月になることがあるため、4月1日以降の最初の月曜から始める。
  const firstMonday = getMonday(nextApril);
  if (firstMonday < nextApril) firstMonday.setDate(firstMonday.getDate() + 7);
  const weekStart = toISODate(firstMonday);
  const next = normalizeState(JSON.parse(JSON.stringify(state)));
  next.meta.weekStart = weekStart;
  next.meta.notices = {};
  next.meta.notice = "";
  next.cells = makeDateCells(weekStart);
  next.dayTypes = {};
  next.annualUnits = {};
  next.unitProgress = {};
  next.calendar = { annual: [] };
  next.settings.initialHours = {};
  next.settings.initialHoursDate = "";
  next.settings.termStarts = { term1: "", term2: "", term3: "" };
  next.settings.yearEndDate = "";
  // 学年が変わるので、教科の絞り込みは新しい学年の標準構成に戻す。
  next.settings.subjectVisibility = {};
  next.settings.setupGuideSeen = true;
  return normalizeState(next);
}

function buildAIInputExample(state) {
  const dates = getWeekDatesFromState(state).map(toISODate);
  const first = dates[0];
  const second = dates[1] || dates[0];
  return {
    "週の開始日": state.meta.weekStart,
    "授業": [
      { "日付": first, "時間目": 1, "教科": "算数", "単元": "比例と反比例" },
      { "日付": first, "時間目": 2, "教科": "国語", "単元": "鳥獣戯画を読む" },
      { "日付": second, "時間目": 1, "教科": "体育", "単元": "跳び箱運動", "欠課": false }
    ],
    "行事予定": {},
    "朝": { [first]: "読書" },
    "中休み": { [first]: "外遊び" },
    "昼①": { [first]: "給食" },
    "昼②": { [first]: "そうじ" },
    "持ち物": { [second]: "体操着" },
    "下校": { [first]: "15:30" },
    "お知らせ": "来週の持ち物を確認してください。"
  };
}

function buildAIInputPrompt(state) {
  const dates = getWeekDatesFromState(state);
  const dateList = dates.map(function(date) {
    return toISODate(date) + "（" + "日月火水木金土"[date.getDay()] + "）";
  }).join("、");
  const example = JSON.stringify(buildAIInputExample(state), null, 2);
  return [
    "小学校の週案メーカーに読み込む「AI仮入力JSON」を作ってください。",
    "",
    "対象の週：週の開始日は " + state.meta.weekStart + " です。日付は " + dateList + " の範囲で書いてください。",
    "",
    "形式は次のとおりです。項目名はこの日本語の名前をそのまま使ってください。",
    "- 「週の開始日」：週の月曜日の日付（YYYY-MM-DD）",
    "- 「授業」：配列。各要素は {\"日付\": \"YYYY-MM-DD\", \"時間目\": 1, \"教科\": \"算数\", \"単元\": \"単元名\", \"学習内容\": \"その時間に学ぶこと\"} の形。欠課のコマは \"欠課\": true を付け、元の教科が分かれば \"教科\" にも書いてください（欠課の記録として残ります）。学習内容とメモは任意で、学習内容は子ども・保護者にも見える短い一文、メモは先生用です。",
    "- 「行事予定」「朝」「中休み」「昼①」「昼②」「持ち物」「下校」：それぞれ {\"日付\": \"内容\"} の形。下校は \"15:30\" のような時刻です。",
    "- 「お知らせ」：保護者向けのお知らせ文（文字列）",
    "- すべての項目は任意です。分からない項目は無理に埋めず、省略してください。",
    "",
    "使える教科名は次のとおりです。これ以外の教科名は使わないでください。",
    SUBJECTS.map(function(subject) { return subject.id; }).join("、"),
    "",
    "記入例：",
    example,
    "",
    "出力はJSONだけにしてください。説明文やコードブロックは付けないでください。"
  ].join("\n");
}
