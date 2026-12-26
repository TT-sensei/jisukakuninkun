// 年間単元計画のAI取り込みと単元候補。
// 旧data.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

// ---- 年間単元計画のAI取り込み ----
// 教科書会社の年間指導計画データは同梱・配布しない。先生が自分の教科書の
// 計画をAIに読ませて名前付き項目JSONにし、端末内に取り込む仕組みだけを用意する。
// 目安の月はあくまで目安で、週案への自動配置はしない（候補と目安に徹する）。
// 共有URLには含めない。JSON書き出し・読み込みには含める。
const ANNUAL_UNITS_KEYS = ["教科", "単元"];
const ANNUAL_UNIT_ITEM_KEYS = ["単元名", "目安の月", "時数", "学習内容"];

function parseAnnualUnitsText(text) {
  return parseNamedJSONText(text, "年間単元JSONが空です。AIの回答を貼り付けてください。");
}

function annualUnitsSubjectListLabel() {
  return SUBJECTS.map(function(entry) { return entry.id; }).join("」「");
}

// 全項目を検証し、問題があれば一覧で返す。エラーがある場合は何も反映しない。
// 1教科分のオブジェクトと、複数教科の配列の両方を受け付ける。
function validateAnnualUnits(data) {
  const errors = [];
  const bySubject = new Map();
  const entries = Array.isArray(data) ? data : [data];
  if (!Array.isArray(data) && !isPlainObjectValue(data)) {
    return { errors: ["年間単元JSONは { } のオブジェクトか、複数教科をまとめた [ ] の配列にしてください。"], plan: { subjects: [] } };
  }
  if (!entries.length) {
    return { errors: ["年間単元JSONが空です。「教科」と「単元」を入れてください。"], plan: { subjects: [] } };
  }

  entries.forEach(function(entry, entryIndex) {
    const where = entries.length > 1 ? (entryIndex + 1) + "件目" : "年間単元";
    if (!isPlainObjectValue(entry)) {
      errors.push(where + "：{ \"教科\": \"算数\", \"単元\": [...] } の形にしてください。");
      return;
    }
    Object.keys(entry).forEach(function(key) {
      if (!ANNUAL_UNITS_KEYS.includes(key)) {
        errors.push(where + "：知らない項目「" + key + "」があります。使える項目は「教科」「単元」です。");
      }
    });
    const subject = entry["教科"] === undefined ? "" : String(entry["教科"]).trim();
    let subjectOk = true;
    if (!subject) {
      errors.push(where + "：「教科」がありません。使える教科は「" + annualUnitsSubjectListLabel() + "」です。");
      subjectOk = false;
    } else if (!SUBJECTS.some(function(item) { return item.id === subject; })) {
      errors.push(where + "：教科「" + subject + "」は使えません。使える教科は「" +
        annualUnitsSubjectListLabel() + "」です。");
      subjectOk = false;
    }
    const label = subjectOk ? subject : where;
    if (!Array.isArray(entry["単元"])) {
      errors.push(label + "：「単元」は [ ] の配列にしてください。");
      return;
    }
    if (!entry["単元"].length) {
      errors.push(label + "：「単元」が空です。単元を1つ以上入れてください。");
      return;
    }
    if (entry["単元"].length > 200) {
      errors.push(label + "：「単元」が多すぎます（" + entry["単元"].length + "件）。200件までにしてください。");
      return;
    }
    const units = subjectOk
      ? (bySubject.get(subject) || bySubject.set(subject, []).get(subject))
      : [];
    entry["単元"].forEach(function(item, index) {
      const itemWhere = label + "の単元" + (index + 1) + "件目";
      if (!isPlainObjectValue(item)) {
        errors.push(itemWhere + "：{ \"単元名\": \"...\", \"目安の月\": 11 } の形にしてください。");
        return;
      }
      Object.keys(item).forEach(function(key) {
        if (!ANNUAL_UNIT_ITEM_KEYS.includes(key)) {
          errors.push(itemWhere + "：知らない項目「" + key + "」があります。使える項目は「単元名」「目安の月」「時数」「学習内容」です。");
        }
      });
      const name = typeof item["単元名"] === "string" ? item["単元名"].trim() : "";
      if (!name) {
        errors.push(itemWhere + "：「単元名」がありません。文字列で書いてください。");
      } else if (name.length > 100) {
        errors.push(itemWhere + "：「単元名」が長すぎます（100文字まで）。");
      }
      const monthRaw = item["目安の月"];
      const month = typeof monthRaw === "string" && /^\d{1,2}$/.test(monthRaw.trim())
        ? Number(monthRaw.trim()) : monthRaw;
      if (!Number.isInteger(month) || month < 1 || month > 12) {
        errors.push(itemWhere + "：「目安の月」は4〜3の範囲の整数（月そのもの）にしてください（例：11）。");
      }
      let hours;
      if (item["時数"] !== undefined && item["時数"] !== null && item["時数"] !== "") {
        const rawHours = typeof item["時数"] === "string" && /^\d+(\.\d+)?$/.test(item["時数"].trim())
          ? Number(item["時数"].trim()) : item["時数"];
        if (typeof rawHours !== "number" || !Number.isFinite(rawHours) || rawHours <= 0 || rawHours > 500) {
          errors.push(itemWhere + "：「時数」は1〜500の数にしてください。分からない場合は省略してください。");
        } else {
          hours = Math.round(rawHours * 10) / 10;
        }
      }
      let contents;
      if (item["学習内容"] !== undefined && item["学習内容"] !== null) {
        if (!Array.isArray(item["学習内容"])) {
          errors.push(itemWhere + "：「学習内容」は1時間ごとの内容を並べた [ ] の配列にしてください。分からない場合は省略してください。");
        } else if (item["学習内容"].length > 100) {
          errors.push(itemWhere + "：「学習内容」が多すぎます（" + item["学習内容"].length +
            "件）。100件までにしてください。");
        } else if (item["学習内容"].some(function(entry) {
          return typeof entry !== "string" || entry.trim().length > 200;
        })) {
          errors.push(itemWhere + "：「学習内容」は200文字以内の文字列を並べてください。");
        } else {
          contents = item["学習内容"].map(function(entry) { return entry.trim(); });
          while (contents.length && !contents[contents.length - 1]) contents.pop();
          if (!contents.length) contents = undefined;
        }
      }
      if (!subjectOk || !name || name.length > 100 ||
          !Number.isInteger(month) || month < 1 || month > 12) return;
      if (units.some(function(unit) { return unit.name === name && unit.month === month; })) {
        errors.push(itemWhere + "：「" + name + "」（" + month + "月）が重複しています。");
        return;
      }
      const unit = { name: name, month: month };
      if (hours !== undefined) unit.hours = hours;
      if (contents) unit.contents = contents;
      units.push(unit);
    });
  });

  const subjects = [];
  SUBJECTS.forEach(function(subject) {
    const units = bySubject.get(subject.id);
    if (!units || !units.length) return;
    subjects.push({
      subject: subject.id,
      units: units
        .map(function(unit, index) { return { unit: unit, index: index }; })
        .sort(function(a, b) { return compareAnnualUnits(a.unit, b.unit) || a.index - b.index; })
        .map(function(entry) { return entry.unit; })
    });
  });
  if (!errors.length && !subjects.length) {
    errors.push("取り込める単元がありません。「教科」と「単元」を確認してください。");
  }
  return { errors: errors, plan: { subjects: subjects } };
}

// すでに取り込まれている教科と単元数。再取り込みの確認に使う。
function existingAnnualUnitSubjects(state, plan) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  return (plan.subjects || [])
    .filter(function(entry) { return (current[entry.subject] || []).length > 0; })
    .map(function(entry) {
      return { subject: entry.subject, existing: current[entry.subject].length, incoming: entry.units.length };
    });
}

// mode: "replace" は同じ教科を置き換え、"append" は重複しない単元だけ追加する。
function applyAnnualUnits(state, plan, mode) {
  if (!state.annualUnits || typeof state.annualUnits !== "object" || Array.isArray(state.annualUnits)) {
    state.annualUnits = {};
  }
  let added = 0;
  let skipped = 0;
  (plan.subjects || []).forEach(function(entry) {
    if (mode === "append" && Array.isArray(state.annualUnits[entry.subject])) {
      const existing = state.annualUnits[entry.subject];
      entry.units.forEach(function(unit) {
        if (existing.some(function(item) { return item.name === unit.name && item.month === unit.month; })) {
          skipped += 1;
        } else {
          existing.push({ ...unit });
          added += 1;
        }
      });
    } else {
      state.annualUnits[entry.subject] = entry.units.map(function(unit) { return { ...unit }; });
      added += entry.units.length;
    }
  });
  state.annualUnits = normalizeAnnualUnits(state.annualUnits);
  return {
    subjects: (plan.subjects || []).map(function(entry) { return entry.subject; }),
    units: added,
    skipped: skipped,
    mode: mode === "append" ? "append" : "replace"
  };
}

function removeAnnualUnit(state, subject, name, month) {
  const list = state && state.annualUnits ? state.annualUnits[subject] : null;
  if (!Array.isArray(list)) return false;
  const index = list.findIndex(function(unit) {
    return unit.name === name && unit.month === Number(month);
  });
  if (index < 0) return false;
  list.splice(index, 1);
  if (!list.length) delete state.annualUnits[subject];
  if (state.unitProgress && state.unitProgress[subject] &&
      state.unitProgress[subject].unitName === name) {
    delete state.unitProgress[subject];
  }
  return true;
}

function removeAnnualUnitsSubject(state, subject) {
  if (!state || !state.annualUnits || !Array.isArray(state.annualUnits[subject])) return 0;
  const count = state.annualUnits[subject].length;
  delete state.annualUnits[subject];
  if (state.unitProgress) delete state.unitProgress[subject];
  return count;
}

// 教科ごとの年間単元まとめ。単元の時数合計と年間標準時数の突き合わせに使う。
function summarizeAnnualUnits(state) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  const targets = (state && state.settings && state.settings.annualHours) || {};
  return SUBJECTS.filter(function(subject) { return current[subject.id]; })
    .map(function(subject) {
      const units = current[subject.id];
      const withHours = units.filter(function(unit) { return unit.hours !== undefined; });
      return {
        subject: subject.id,
        units: units,
        count: units.length,
        hoursTotal: Math.round(withHours.reduce(function(sum, unit) { return sum + unit.hours; }, 0) * 10) / 10,
        hoursKnownCount: withHours.length,
        target: Object.prototype.hasOwnProperty.call(targets, subject.id) ? targets[subject.id] : null
      };
    });
}

// 表示中の週の月。週表記（○月○週）と同じく木曜日の月で数える。
function currentWeekMonth(state) {
  const monday = fromISODate(state && state.meta && isValidISODate(state.meta.weekStart)
    ? state.meta.weekStart : toISODate(getMonday()));
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  return thursday.getMonth() + 1;
}

// 目安の月と表示中の週の関係。遅れを責める言い方はしない。
function annualUnitMonthRelation(state, month) {
  const diff = schoolMonthIndex(month) - schoolMonthIndex(currentWeekMonth(state));
  if (diff === 0) return "current";
  return diff > 0 ? "future" : "past";
}

// 単元名候補の優先順位。年間単元（表示中の月→前後の月→その他の月）を
// 過去の入力より先に出す。教科が分かっている場合はその教科を優先する。
function unitSuggestionsFor(state, subjectId) {
  const current = normalizeAnnualUnits(state && state.annualUnits);
  const monthIndex = schoolMonthIndex(currentWeekMonth(state));
  const subject = SUBJECTS.some(function(item) { return item.id === subjectId; }) ? subjectId : "";
  const seen = new Set();
  const result = [];
  function push(name) {
    const text = String(name || "").trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    result.push(text);
  }
  function annualTier(onlySubject, distance) {
    SUBJECTS.forEach(function(entry) {
      if (onlySubject && entry.id !== onlySubject) return;
      (current[entry.id] || []).forEach(function(unit) {
        const diff = Math.abs(schoolMonthIndex(unit.month) - monthIndex);
        if (distance === 0 && diff !== 0) return;
        if (distance === 1 && diff !== 1) return;
        if (distance === 2 && diff <= 1) return;
        push(unit.name);
      });
    });
  }
  if (subject) {
    annualTier(subject, 0);
    annualTier(subject, 1);
    annualTier(subject, 2);
    annualTier("", 0);
    annualTier("", 1);
    annualTier("", 2);
  } else {
    annualTier("", 0);
    annualTier("", 1);
    annualTier("", 2);
  }
  const past = new Set();
  Object.keys((state && state.cells) || {}).forEach(function(dateKey) {
    const day = state.cells[dateKey] || {};
    for (let period = 1; period <= 8; period += 1) {
      const cell = day["p" + period];
      if (!cell || cell.absent || !String(cell.unit || "").trim()) continue;
      // 教科が分かっている場合は、同じ教科で使った単元名だけを後ろに足す。
      if (subject && cell.subject && cell.subject !== subject) continue;
      past.add(String(cell.unit).trim());
    }
  });
  Array.from(past).sort(function(a, b) { return a.localeCompare(b, "ja"); }).forEach(push);
  return result;
}

// 右パネルの単元・学習内容プルダウンに出す候補。
// 単元は、その教科の年間単元（目安の月・全時数・入力済み数つき）を先に、
// 過去に同じ教科で使った単元名を後ろに並べる。学習内容は、選ばれている
// 年間単元の1時間ごとのリストを何時間目か付きで出す。
function lessonDetailSelectOptions(state, cell, currentLocation) {
  const current = normalizeLessonCell(cell);
  const subject = SUBJECTS.some(function(item) { return item.id === current.subject; })
    ? current.subject : "";
  const unitName = String(current.unit || "").trim();
  const content = String(current.content || "");
  const annual = normalizeAnnualUnits(state && state.annualUnits);
  const annualUnits = subject ? (annual[subject] || []) : [];
  const summary = subject ? enteredUnitSummary(state, subject) : { counts: {} };
  const confirmed = subject ? confirmedUnitProgress(state, subject, annualUnits) : null;
  const unitOptions = [];
  const seenUnits = new Set();

  annualUnits.forEach(function(unit) {
    seenUnits.add(unit.name);
    const details = [unit.month + "月"];
    if (unit.hours !== undefined) details.push("全" + unit.hours + "時間");
    const entered = summary.counts[unit.name] || 0;
    const confirmedCount = confirmed && confirmed.unit.name === unit.name
      ? confirmed.doneCount : 0;
    if (confirmedCount && entered) details.push("確定" + confirmedCount + "・入力" + entered);
    else if (confirmedCount) details.push("進捗確定" + confirmedCount);
    else if (entered) details.push("入力済み" + entered);
    unitOptions.push({
      value: unit.name,
      label: unit.name + "（" + details.join("・") + "）",
      source: "annual",
      month: unit.month,
      hours: unit.hours === undefined ? 0 : unit.hours,
      enteredCount: entered,
      confirmedCount: confirmedCount,
      selected: unit.name === unitName
    });
  });

  if (subject) {
    const past = new Set();
    Object.keys((state && state.cells) || {}).forEach(function(dateKey) {
      const day = state.cells[dateKey] && typeof state.cells[dateKey] === "object"
        ? state.cells[dateKey] : {};
      for (let period = 1; period <= 8; period += 1) {
        if (currentLocation && dateKey === currentLocation.dateKey &&
            "p" + period === currentLocation.rowId) continue;
        const enteredCell = normalizeLessonCell(day["p" + period]);
        const enteredUnit = String(enteredCell.unit || "").trim();
        if (!enteredUnit || enteredCell.subject !== subject || seenUnits.has(enteredUnit)) continue;
        past.add(enteredUnit);
      }
    });
    Array.from(past).sort(function(a, b) { return a.localeCompare(b, "ja"); })
      .forEach(function(name) {
        seenUnits.add(name);
        unitOptions.push({
          value: name,
          label: name + "（過去の入力）",
          source: "past",
          month: 0,
          hours: 0,
          enteredCount: summary.counts[name] || 0,
          confirmedCount: 0,
          selected: name === unitName
        });
      });
  }

  if (unitName && !seenUnits.has(unitName)) {
    unitOptions.unshift({
      value: unitName,
      label: unitName + "（入力中）",
      source: "current",
      month: 0,
      hours: 0,
      enteredCount: 0,
      confirmedCount: 0,
      selected: true
    });
  }

  const annualUnit = subject && unitName
    ? annualUnits.find(function(unit) { return unit.name === unitName; }) || null
    : null;
  const contents = annualUnit && Array.isArray(annualUnit.contents)
    ? annualUnit.contents : [];
  const hasContents = contents.some(function(entry) { return String(entry || "").trim(); });
  let selectedPeriod = 0;
  if (hasContents && content.trim()) {
    if (current.unitPeriod >= 1 &&
        String(contents[current.unitPeriod - 1] || "") === content) {
      selectedPeriod = current.unitPeriod;
    } else {
      const found = contents.findIndex(function(entry) { return String(entry || "") === content; });
      if (found >= 0) selectedPeriod = found + 1;
    }
  }
  const contentOptions = [];
  if (hasContents) {
    contents.forEach(function(entry, index) {
      const period = index + 1;
      const text = String(entry || "").trim();
      contentOptions.push({
        value: String(period),
        label: period + "時間目：" + (text || "（学習内容なし）"),
        period: period,
        content: String(entry || ""),
        disabled: !text,
        selected: period === selectedPeriod
      });
    });
    if (content.trim() && !selectedPeriod) {
      contentOptions.unshift({
        value: "__custom__",
        label: "入力中：" + content.trim(),
        period: 0,
        content: content,
        disabled: false,
        selected: true
      });
    }
  }

  return {
    subject: subject,
    unitName: unitName,
    hasAnnualUnits: annualUnits.length > 0,
    hasAnnualUnit: !!annualUnit,
    hasContents: hasContents,
    unitOptions: unitOptions,
    contentOptions: contentOptions
  };
}

function buildAnnualUnitsExample() {
  return {
    "教科": "算数",
    "単元": [
      { "単元名": "比例と反比例", "目安の月": 11, "時数": 16,
        "学習内容": ["比例の関係を調べる", "比例の式を立てる", "比例のグラフをかく"] },
      { "単元名": "拡大図と縮図", "目安の月": 12, "時数": 10 }
    ]
  };
}

function buildAnnualUnitsPrompt(state) {
  const example = JSON.stringify(buildAnnualUnitsExample(), null, 2);
  const gradeClass = state && state.meta && state.meta.gradeClass
    ? "（学級は " + state.meta.gradeClass + " です）" : "";
  return [
    "小学校の週案メーカーに読み込む「年間単元JSON」を作ってください" + gradeClass + "。",
    "",
    "私が使っている教科書の年間指導計画（教科書会社の年間指導計画のページやPDF）を添付します。その計画から、単元名・目安の月・時数と、書かれていれば1時間ごとの学習内容を抜き出してください。計画に書かれていない単元や時数、学習内容を、推測で足さないでください。",
    "",
    "形式は次のとおりです。項目名はこの日本語の名前をそのまま使ってください。",
    "- 「教科」：教科名（下の使える教科名から1つ）",
    "- 「単元」：配列。各要素は {\"単元名\": \"比例と反比例\", \"目安の月\": 11, \"時数\": 16, \"学習内容\": [\"1時間目の内容\", \"2時間目の内容\"]} の形です。",
    "- 「目安の月」：その単元を始める目安の月を、4〜3の範囲の整数で書いてください（例：11月なら 11、1月なら 1）。",
    "- 「時数」：その単元の配当時数です。計画に書かれていない場合は省略してください。",
    "- 「学習内容」：1時間ごとの学習内容を、時間目の順に並べた配列です。計画に時間ごとの内容が書かれている場合だけ入れてください。書かれていない単元では省略してください。1件は短い一文（目安は40文字以内）にしてください。",
    "- 複数教科をまとめる場合は、教科ごとのオブジェクトを [ ] の配列に入れてください。",
    "",
    "使える教科名は次のとおりです。これ以外の教科名は使わないでください。教科書の教科名が違う場合は、近いものに置き換えてください（例：「図画工作」は「図工」、「外国語活動・英語」は「外国語」、「特別の教科 道徳」は「道徳」）。",
    SUBJECTS.map(function(subject) { return subject.id; }).join("、"),
    "",
    "記入例（1教科分）：",
    example,
    "",
    "出力はJSONだけにしてください。説明文やコードブロックは付けないでください。"
  ].join("\n");
}
