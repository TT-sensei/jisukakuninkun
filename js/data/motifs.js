// 週案メーカー 印刷イラスト用SVGモチーフ（自作）
// 1モチーフは viewBox 0 0 64 70。淡い色＋輪郭で、白黒印刷でも形が残るようにしている。
// 月36個＋行事13個。index.htmlで data/core.js より先に読み込む。
(function (global) {
  "use strict";
  const S = 'stroke="#667085" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  function svg(inner) {
    return '<svg viewBox="0 0 64 70" focusable="false" aria-hidden="true"><g ' + S + '>' + inner + "</g></svg>";
  }
  const MOTIFS = [
    // ---- 1月 ----
    { id: "kadomatsu", name: "門松", group: "1月", svg: svg(
      '<path d="M14 66 L18 46 H46 L50 66 Z" fill="#c9a227"/><path d="M16 54 H48" fill="none"/>' +
      '<rect x="22" y="20" width="7" height="28" rx="3" fill="#7fbf7f"/><rect x="35" y="20" width="7" height="28" rx="3" fill="#7fbf7f"/>' +
      '<rect x="28.5" y="12" width="7" height="36" rx="3" fill="#95d5a2"/>' +
      '<path d="M22 30 H29 M35 30 H42 M28.5 24 H35.5" fill="none"/>' +
      '<circle cx="18" cy="34" r="8" fill="#5da86e"/><circle cx="46" cy="34" r="8" fill="#5da86e"/>' +
      '<circle cx="15" cy="30" r="2.4" fill="#ef7d7d"/><circle cx="49" cy="30" r="2.4" fill="#ef7d7d"/><circle cx="46" cy="40" r="2.4" fill="#ef7d7d"/>') },
    { id: "daruma", name: "だるま", group: "1月", svg: svg(
      '<ellipse cx="32" cy="40" rx="22" ry="25" fill="#ef7d7d"/>' +
      '<ellipse cx="32" cy="36" rx="13" ry="14" fill="#fff3d6"/>' +
      '<circle cx="26" cy="33" r="2.6" fill="#444"/><circle cx="38" cy="33" r="2.6" fill="#444"/>' +
      '<path d="M21 27 Q26 24 30 27 M34 27 Q38 24 43 27" fill="none"/>' +
      '<path d="M24 44 Q28 41 32 44 Q36 41 40 44" fill="none"/>' +
      '<path d="M18 58 Q32 64 46 58" fill="none"/><circle cx="32" cy="55" r="3" fill="#ffd97d"/>') },
    { id: "yuki-usagi", name: "雪うさぎ", group: "1月", svg: svg(
      '<ellipse cx="24" cy="16" rx="5" ry="12" fill="#ffffff" transform="rotate(-14 24 16)"/>' +
      '<ellipse cx="40" cy="16" rx="5" ry="12" fill="#ffffff" transform="rotate(14 40 16)"/>' +
      '<ellipse cx="24" cy="17" rx="2" ry="7" fill="#f7c8d3" stroke="none" transform="rotate(-14 24 17)"/>' +
      '<ellipse cx="40" cy="17" rx="2" ry="7" fill="#f7c8d3" stroke="none" transform="rotate(14 40 17)"/>' +
      '<circle cx="32" cy="38" r="15" fill="#ffffff"/><ellipse cx="32" cy="60" rx="17" ry="9" fill="#eef4f8"/>' +
      '<circle cx="26" cy="36" r="2.2" fill="#ef7d7d" stroke="none"/><circle cx="38" cy="36" r="2.2" fill="#ef7d7d" stroke="none"/>' +
      '<path d="M29 43 Q32 45 35 43" fill="none"/><path d="M44 24 Q52 18 55 24 Q48 28 44 24Z" fill="#95d5a2"/>') },
    // ---- 2月 ----
    { id: "oni", name: "鬼", group: "2月", svg: svg(
      '<path d="M18 18 L13 5 L26 12 Z" fill="#ffd97d"/><path d="M46 18 L51 5 L38 12 Z" fill="#ffd97d"/>' +
      '<circle cx="32" cy="38" r="21" fill="#a8c8ec"/>' +
      '<path d="M13 30 Q16 15 32 15 Q48 15 51 30 Q42 22 32 26 Q22 22 13 30Z" fill="#5a6b8a"/>' +
      '<circle cx="24" cy="38" r="3" fill="#fff"/><circle cx="40" cy="38" r="3" fill="#fff"/>' +
      '<circle cx="24" cy="38" r="1.5" fill="#444" stroke="none"/><circle cx="40" cy="38" r="1.5" fill="#444" stroke="none"/>' +
      '<path d="M18 31 L28 34 M46 31 L36 34" fill="none"/>' +
      '<path d="M23 50 Q32 56 41 50" fill="#fff"/><path d="M26 51 L28 56 L30 52 M34 52 L36 56 L38 51" fill="#fff"/>') },
    { id: "ume", name: "梅", group: "2月", svg: svg(
      '<path d="M10 66 C22 50 30 38 40 20 M30 42 C38 40 46 38 54 32 M24 52 C18 48 13 46 7 45" fill="none" stroke="#8a6a4f" stroke-width="4"/>' +
      '<g fill="#f7a8b8"><circle cx="42" cy="14" r="6"/><circle cx="34" cy="20" r="6"/><circle cx="50" cy="20" r="6"/><circle cx="38" cy="27" r="6"/><circle cx="47" cy="27" r="6"/></g>' +
      '<circle cx="42" cy="21" r="3" fill="#ffd97d"/>' +
      '<g fill="#fbc4d0"><circle cx="55" cy="28" r="4.5"/><circle cx="49" cy="33" r="4.5"/><circle cx="58" cy="36" r="4.5"/></g>' +
      '<circle cx="54" cy="33" r="2" fill="#ffd97d"/>' +
      '<circle cx="12" cy="42" r="4" fill="#f7a8b8"/><circle cx="18" cy="58" r="3" fill="#fbc4d0"/>') },
    { id: "yukidaruma", name: "雪だるま", group: "2月", svg: svg(
      '<circle cx="32" cy="52" r="16" fill="#ffffff"/><circle cx="32" cy="28" r="12" fill="#ffffff"/>' +
      '<rect x="20" y="8" width="24" height="6" rx="3" fill="#5a6b8a"/><rect x="24" y="0" width="16" height="10" rx="2" fill="#5a6b8a"/>' +
      '<circle cx="27" cy="26" r="1.8" fill="#444" stroke="none"/><circle cx="37" cy="26" r="1.8" fill="#444" stroke="none"/>' +
      '<path d="M32 29 L42 32 L32 34 Z" fill="#ffb27d"/>' +
      '<path d="M20 38 Q32 44 44 38 L44 44 Q32 50 20 44 Z" fill="#ef7d7d"/><path d="M40 43 L46 56 L38 58 L36 46Z" fill="#ef7d7d"/>' +
      '<circle cx="32" cy="55" r="2" fill="#444" stroke="none"/><circle cx="32" cy="62" r="2" fill="#444" stroke="none"/>' +
      '<path d="M17 48 L6 40 M47 48 L58 40" fill="none" stroke="#8a6a4f" stroke-width="3"/>') },
    // ---- 3月 ----
    { id: "hina", name: "ひな人形", group: "3月", svg: svg(
      '<path d="M8 64 L20 34 L32 64 Z" fill="#a8c8ec"/><path d="M32 64 L44 34 L56 64 Z" fill="#f7a8b8"/>' +
      '<circle cx="20" cy="28" r="7" fill="#ffe3c2"/><circle cx="44" cy="28" r="7" fill="#ffe3c2"/>' +
      '<path d="M14 24 Q20 16 26 24 L20 21Z" fill="#444"/><path d="M38 24 Q44 15 50 24 Q44 20 38 24Z" fill="#444"/>' +
      '<circle cx="44" cy="16" r="2.4" fill="#ffd97d"/>' +
      '<path d="M15 48 H25 M39 48 H49" fill="none"/><rect x="6" y="64" width="52" height="4" rx="2" fill="#c9a227"/>') },
    { id: "tsukushi", name: "つくし", group: "3月", svg: svg(
      '<path d="M32 68 V34" fill="none" stroke="#7fbf7f" stroke-width="5"/>' +
      '<ellipse cx="32" cy="22" rx="9" ry="14" fill="#b08968"/>' +
      '<path d="M24 16 H40 M23 24 H41 M25 31 H39" fill="none"/>' +
      '<path d="M24 44 L32 38 L40 44 L36 50 H28Z" fill="#95d5a2"/>' +
      '<path d="M14 68 C14 58 12 52 8 46 M50 68 C50 58 52 52 56 46" fill="none" stroke="#7fbf7f" stroke-width="3"/>' +
      '<path d="M8 68 Q20 62 32 68 Q44 62 56 68" fill="none"/>') },
    { id: "shosho", name: "卒業証書", group: "3月", svg: svg(
      '<rect x="14" y="10" width="36" height="46" rx="3" fill="#fff8e6" transform="rotate(-6 32 33)"/>' +
      '<path d="M21 22 H43 M21 30 H43 M21 38 H36" fill="none" stroke="#b8c4ce"/>' +
      '<circle cx="40" cy="47" r="6" fill="#ef7d7d"/><path d="M37 52 L34 62 L40 58 L46 62 L43 52" fill="#f7a8b8"/>' +
      '<g fill="#fbc4d0"><circle cx="12" cy="12" r="4"/><circle cx="54" cy="16" r="4"/><circle cx="10" cy="56" r="3.4"/></g>') },
    // ---- 4月 ----
    { id: "sakura", name: "桜", group: "4月", svg: svg(
      '<g fill="#fbc4d0"><ellipse cx="32" cy="16" rx="8" ry="11"/><ellipse cx="17" cy="28" rx="11" ry="8" transform="rotate(-30 17 28)"/>' +
      '<ellipse cx="47" cy="28" rx="11" ry="8" transform="rotate(30 47 28)"/><ellipse cx="22" cy="44" rx="10" ry="8" transform="rotate(25 22 44)"/>' +
      '<ellipse cx="42" cy="44" rx="10" ry="8" transform="rotate(-25 42 44)"/></g>' +
      '<circle cx="32" cy="33" r="6" fill="#fff3d6"/><circle cx="32" cy="33" r="2.4" fill="#e8a63c" stroke="none"/>' +
      '<path d="M12 60 Q16 54 21 58 Q17 64 12 60Z" fill="#fbc4d0"/><path d="M46 62 Q50 56 55 60 Q51 66 46 62Z" fill="#f7a8b8"/>') },
    { id: "tulip", name: "チューリップ", group: "4月", svg: svg(
      '<path d="M32 68 V40" fill="none" stroke="#5da86e" stroke-width="4"/>' +
      '<path d="M32 58 C20 58 14 50 13 40 C22 42 30 48 32 58Z" fill="#95d5a2"/>' +
      '<path d="M32 62 C44 62 50 54 51 44 C42 46 34 52 32 62Z" fill="#7fbf7f"/>' +
      '<path d="M18 12 C18 26 22 38 32 38 C42 38 46 26 46 12 L38 20 L32 10 L26 20Z" fill="#ef7d9b"/>' +
      '<path d="M26 20 C26 28 28 34 32 37 M38 20 C38 28 36 34 32 37" fill="none" stroke="#d95f7e"/>') },
    { id: "randoseru", name: "ランドセル", group: "4月", svg: svg(
      '<path d="M24 14 Q32 4 40 14" fill="none" stroke="#b84a5a" stroke-width="4"/>' +
      '<rect x="14" y="14" width="36" height="48" rx="9" fill="#ef7d7d"/>' +
      '<path d="M14 26 Q32 40 50 26 L50 20 Q50 14 44 14 H20 Q14 14 14 20Z" fill="#e05a6a"/>' +
      '<rect x="27" y="34" width="10" height="8" rx="2" fill="#ffd97d"/>' +
      '<path d="M20 50 H44" fill="none" stroke="#d95f6a"/><circle cx="32" cy="56" r="2.4" fill="#fff"/>') },
    // ---- 5月 ----
    { id: "koinobori", name: "こいのぼり", group: "5月", svg: svg(
      '<path d="M12 68 V6" fill="none" stroke="#8a6a4f" stroke-width="3"/><circle cx="12" cy="6" r="3.4" fill="#ffd97d"/>' +
      '<path d="M12 12 C26 6 40 8 52 16 L44 24 L52 32 C40 40 26 42 12 36Z" fill="#8ecae6"/>' +
      '<path d="M24 12 Q28 24 24 37 M36 12 Q40 24 36 37" fill="none" stroke="#5a9ec4"/>' +
      '<circle cx="19" cy="20" r="3.4" fill="#fff"/><circle cx="19" cy="20" r="1.6" fill="#444" stroke="none"/>' +
      '<path d="M12 44 C22 40 32 41 42 47 L36 53 L42 59 C32 64 22 64 12 60Z" fill="#f7a8b8"/>' +
      '<circle cx="18" cy="50" r="2.6" fill="#fff"/><circle cx="18" cy="50" r="1.2" fill="#444" stroke="none"/>') },
    { id: "shinryoku", name: "新緑の木", group: "5月", svg: svg(
      '<path d="M29 68 L31 44 H34 L36 68Z" fill="#b08968"/><path d="M32 50 L22 40 M33 46 L44 36" fill="none" stroke="#b08968" stroke-width="4"/>' +
      '<circle cx="32" cy="26" r="17" fill="#95d5a2"/><circle cx="17" cy="36" r="11" fill="#7fbf7f"/><circle cx="47" cy="36" r="11" fill="#a9dfb5"/>' +
      '<circle cx="25" cy="20" r="2.4" fill="#cdeccd" stroke="none"/><circle cx="40" cy="30" r="2.4" fill="#cdeccd" stroke="none"/><circle cx="30" cy="38" r="2.4" fill="#cdeccd" stroke="none"/>' +
      '<path d="M10 68 Q20 63 32 68 Q44 63 54 68" fill="none"/>') },
    { id: "tentoumushi", name: "てんとう虫", group: "5月", svg: svg(
      '<path d="M20 30 L10 20 M44 30 L54 20 M18 46 L7 46 M46 46 L57 46 M22 58 L14 66 M42 58 L50 66" fill="none"/>' +
      '<ellipse cx="32" cy="42" rx="19" ry="22" fill="#ef7d7d"/>' +
      '<path d="M32 22 V64" fill="none"/><path d="M16 30 Q32 20 48 30 L48 24 Q32 14 16 24Z" fill="#444"/>' +
      '<circle cx="25" cy="24" r="2.4" fill="#fff" stroke="none"/><circle cx="39" cy="24" r="2.4" fill="#fff" stroke="none"/>' +
      '<path d="M26 14 Q22 6 16 5 M38 14 Q42 6 48 5" fill="none"/><circle cx="16" cy="5" r="2.4" fill="#444"/><circle cx="48" cy="5" r="2.4" fill="#444"/>' +
      '<circle cx="23" cy="40" r="3.4" fill="#444" stroke="none"/><circle cx="41" cy="40" r="3.4" fill="#444" stroke="none"/>' +
      '<circle cx="24" cy="54" r="3" fill="#444" stroke="none"/><circle cx="40" cy="54" r="3" fill="#444" stroke="none"/>') },
    // ---- 6月 ----
    { id: "ajisai", name: "あじさい", group: "6月", svg: svg(
      '<path d="M32 68 V48" fill="none" stroke="#5da86e" stroke-width="4"/>' +
      '<path d="M32 60 C20 62 13 56 11 47 C20 47 29 52 32 60Z" fill="#95d5a2"/>' +
      '<path d="M32 62 C44 64 51 58 53 49 C44 49 35 54 32 62Z" fill="#7fbf7f"/>' +
      '<g><circle cx="20" cy="24" r="8" fill="#a8c8ec"/><circle cx="32" cy="16" r="8" fill="#c3aed6"/><circle cx="44" cy="24" r="8" fill="#a8c8ec"/>' +
      '<circle cx="24" cy="36" r="8" fill="#c3aed6"/><circle cx="40" cy="36" r="8" fill="#8ecae6"/><circle cx="32" cy="27" r="8" fill="#bcd6f2"/></g>' +
      '<g fill="#fff" stroke="none"><circle cx="20" cy="24" r="2"/><circle cx="32" cy="16" r="2"/><circle cx="44" cy="24" r="2"/><circle cx="24" cy="36" r="2"/><circle cx="40" cy="36" r="2"/><circle cx="32" cy="27" r="2"/></g>') },
    { id: "kaeru", name: "かえる", group: "6月", svg: svg(
      '<circle cx="20" cy="20" r="8" fill="#95d5a2"/><circle cx="44" cy="20" r="8" fill="#95d5a2"/>' +
      '<circle cx="20" cy="20" r="4.4" fill="#fff"/><circle cx="44" cy="20" r="4.4" fill="#fff"/>' +
      '<circle cx="20" cy="20" r="2" fill="#444" stroke="none"/><circle cx="44" cy="20" r="2" fill="#444" stroke="none"/>' +
      '<ellipse cx="32" cy="42" rx="23" ry="20" fill="#a9dfb5"/>' +
      '<ellipse cx="32" cy="50" rx="13" ry="10" fill="#eef7e6"/>' +
      '<path d="M20 40 Q32 50 44 40" fill="none"/><circle cx="15" cy="44" r="3.6" fill="#fbc4d0" stroke="none"/><circle cx="49" cy="44" r="3.6" fill="#fbc4d0" stroke="none"/>' +
      '<path d="M10 62 Q20 57 32 62 Q44 57 54 62" fill="none" stroke="#8ecae6" stroke-width="3"/>') },
    { id: "kasa", name: "傘", group: "6月", svg: svg(
      '<path d="M32 34 V58 Q32 66 25 66 Q19 66 19 60" fill="none" stroke="#8a6a4f" stroke-width="4"/>' +
      '<path d="M6 36 Q8 12 32 10 Q56 12 58 36 Q51 30 45 36 Q39 30 32 36 Q25 30 19 36 Q13 30 6 36Z" fill="#8ecae6"/>' +
      '<path d="M32 10 Q24 22 19 36 M32 10 Q40 22 45 36" fill="none" stroke="#5a9ec4"/>' +
      '<path d="M32 10 V5" fill="none"/><circle cx="32" cy="4" r="2.4" fill="#ffd97d"/>' +
      '<path d="M12 46 q3 5 0 8 q-3 -3 0 -8 M52 46 q3 5 0 8 q-3 -3 0 -8" fill="#bcd6f2"/>') },
    // ---- 7月 ----
    { id: "tanabata", name: "七夕かざり", group: "7月", svg: svg(
      '<path d="M32 68 C30 48 30 28 36 6" fill="none" stroke="#5da86e" stroke-width="4"/>' +
      '<path d="M34 20 L16 12 M33 34 L52 26 M32 48 L15 44" fill="none" stroke="#5da86e" stroke-width="3"/>' +
      '<rect x="10" y="12" width="9" height="22" rx="2" fill="#f7a8b8" transform="rotate(8 14 23)"/>' +
      '<rect x="46" y="26" width="9" height="22" rx="2" fill="#8ecae6" transform="rotate(-8 50 37)"/>' +
      '<rect x="9" y="44" width="9" height="20" rx="2" fill="#ffd97d" transform="rotate(6 13 54)"/>' +
      '<path d="M40 4 l2.4 5 5.4.7 -4 3.8 1 5.4 -4.8-2.6 -4.8 2.6 1-5.4 -4-3.8 5.4-.7Z" fill="#ffe08a"/>') },
    { id: "himawari", name: "ひまわり", group: "7月", svg: svg(
      '<path d="M32 68 V44" fill="none" stroke="#5da86e" stroke-width="4"/>' +
      '<path d="M32 60 C20 62 13 56 11 47 C20 47 29 52 32 60Z" fill="#95d5a2"/>' +
      '<g fill="#ffd97d"><ellipse cx="32" cy="9" rx="5" ry="9"/><ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(45 32 26)"/>' +
      '<ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(90 32 26)"/><ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(135 32 26)"/>' +
      '<ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(180 32 26)"/><ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(225 32 26)"/>' +
      '<ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(270 32 26)"/><ellipse cx="32" cy="9" rx="5" ry="9" transform="rotate(315 32 26)"/></g>' +
      '<circle cx="32" cy="26" r="11" fill="#b08968"/>' +
      '<g fill="#8a6a4f" stroke="none"><circle cx="27" cy="22" r="1.6"/><circle cx="35" cy="21" r="1.6"/><circle cx="31" cy="28" r="1.6"/><circle cx="38" cy="29" r="1.6"/><circle cx="25" cy="30" r="1.6"/></g>') },
    { id: "suika", name: "スイカ", group: "7月", svg: svg(
      '<path d="M8 22 Q32 62 56 22 L48 18 Q32 48 16 18Z" fill="#5da86e"/>' +
      '<path d="M16 18 Q32 48 48 18 Q32 26 16 18Z" fill="#ef7d7d"/>' +
      '<g fill="#444" stroke="none"><ellipse cx="26" cy="27" rx="1.8" ry="2.6"/><ellipse cx="38" cy="27" rx="1.8" ry="2.6"/><ellipse cx="32" cy="34" rx="1.8" ry="2.6"/></g>' +
      '<circle cx="46" cy="52" r="13" fill="#7fbf7f"/><path d="M40 41 Q44 52 40 63 M52 41 Q48 52 52 63" fill="none" stroke="#4e9464"/>' +
      '<path d="M46 39 q2 -5 7 -5" fill="none" stroke="#5da86e" stroke-width="3"/>') },
    // ---- 8月 ----
    { id: "hanabi", name: "花火", group: "8月", svg: svg(
      '<g fill="none" stroke-width="3"><path d="M32 32 V8 M32 32 L15 15 M32 32 L49 15 M32 32 H8 M32 32 H56 M32 32 L17 47 M32 32 L47 47" stroke="#ef7d9b"/>' +
      '<path d="M32 32 L22 11 M32 32 L42 11 M32 32 L11 25 M32 32 L53 25" stroke="#8ecae6"/></g>' +
      '<g stroke="none"><circle cx="32" cy="6" r="3" fill="#ffd97d"/><circle cx="13" cy="13" r="3" fill="#ffd97d"/><circle cx="51" cy="13" r="3" fill="#ffd97d"/>' +
      '<circle cx="6" cy="32" r="3" fill="#a9dfb5"/><circle cx="58" cy="32" r="3" fill="#a9dfb5"/><circle cx="15" cy="50" r="3" fill="#c3aed6"/><circle cx="49" cy="50" r="3" fill="#c3aed6"/></g>' +
      '<circle cx="32" cy="32" r="4" fill="#fff3d6"/>' +
      '<path d="M14 66 Q22 61 32 66 Q42 61 50 66" fill="none" stroke="#8ecae6" stroke-width="3"/>') },
    { id: "kakigori", name: "かき氷", group: "8月", svg: svg(
      '<path d="M40 8 L50 30" fill="none" stroke="#ef7d9b" stroke-width="5"/>' +
      '<path d="M14 40 Q16 16 32 14 Q48 16 50 40Z" fill="#eaf4fb"/>' +
      '<path d="M20 30 Q24 18 32 17 Q40 18 44 30 Q38 25 32 30 Q26 25 20 30Z" fill="#f7a8b8"/>' +
      '<circle cx="32" cy="13" r="4" fill="#ef7d7d"/>' +
      '<path d="M10 42 H54 L48 60 Q32 66 16 60Z" fill="#8ecae6"/><path d="M24 63 H40 L42 68 H22Z" fill="#5a9ec4"/>') },
    { id: "kaigara", name: "貝がら", group: "8月", svg: svg(
      '<path d="M32 62 L10 30 Q12 12 32 10 Q52 12 54 30Z" fill="#fbc4d0"/>' +
      '<path d="M32 62 L18 16 M32 62 L32 11 M32 62 L46 16 M32 62 L11 34 M32 62 L53 34" fill="none" stroke="#e58aa5"/>' +
      '<path d="M12 30 Q32 20 52 30" fill="none" stroke="#e58aa5"/>' +
      '<ellipse cx="32" cy="63" rx="10" ry="4" fill="#f7a8b8"/>' +
      '<path d="M8 68 Q16 64 24 68 M40 68 Q48 64 56 68" fill="none" stroke="#8ecae6" stroke-width="3"/>') },
    // ---- 9月 ----
    { id: "tsukimi", name: "月見だんご", group: "9月", svg: svg(
      '<circle cx="44" cy="16" r="11" fill="#ffe08a"/><circle cx="40" cy="13" r="2" fill="#f2cd6b" stroke="none"/><circle cx="48" cy="20" r="1.6" fill="#f2cd6b" stroke="none"/>' +
      '<path d="M10 66 L16 52 H36 L42 66Z" fill="#b08968"/><path d="M13 59 H39" fill="none"/>' +
      '<circle cx="19" cy="47" r="6" fill="#ffffff"/><circle cx="31" cy="47" r="6" fill="#ffffff"/><circle cx="25" cy="38" r="6" fill="#ffffff"/>' +
      '<path d="M50 66 C50 52 52 42 57 34 M54 66 C55 56 58 48 62 43" fill="none" stroke="#c9a86a" stroke-width="3"/>' +
      '<ellipse cx="57" cy="31" rx="3.4" ry="7" fill="#e8d9b0" transform="rotate(18 57 31)"/>') },
    { id: "tonbo", name: "とんぼ", group: "9月", svg: svg(
      // 羽は胸から左右へ長く伸びる細長い2対。前翅はほぼ横へ、後翅は後ろへ流れる。
      '<path d="M31 25 C22 18 11 14 2 16 C8 22 20 27 31 28Z" fill="#cfe8f5"/>' +
      '<path d="M33 25 C42 18 53 14 62 16 C56 22 44 27 33 28Z" fill="#cfe8f5"/>' +
      '<path d="M31 31 C21 29 10 31 3 39 C11 43 23 41 31 36Z" fill="#e3f1f9"/>' +
      '<path d="M33 31 C43 29 54 31 61 39 C53 43 41 41 33 36Z" fill="#e3f1f9"/>' +
      '<path d="M30 26 C21 21 12 18 4 17 M34 26 C43 21 52 18 60 17" fill="none" stroke="#9fc6da"/>' +
      '<path d="M30 33 C21 32 12 34 5 38 M34 33 C43 32 52 34 59 38" fill="none" stroke="#9fc6da"/>' +
      '<path d="M29 30 L30.4 63 Q32 67 33.6 63 L35 30 Q32 27 29 30Z" fill="#ef7d7d"/>' +
      '<ellipse cx="32" cy="27" rx="4.6" ry="6" fill="#e05a6a"/>' +
      '<path d="M30 40 H34 M30.3 49 H33.7 M30.7 57 H33.3" fill="none"/>' +
      '<circle cx="27.5" cy="18" r="5" fill="#b84a5a"/><circle cx="36.5" cy="18" r="5" fill="#b84a5a"/>' +
      '<circle cx="26" cy="16.5" r="1.6" fill="#fff" stroke="none"/><circle cx="35" cy="16.5" r="1.6" fill="#fff" stroke="none"/>') },
    { id: "budou", name: "ぶどう", group: "9月", svg: svg(
      '<path d="M32 18 Q32 8 40 5" fill="none" stroke="#8a6a4f" stroke-width="4"/>' +
      '<path d="M34 14 C24 4 12 6 9 14 C16 20 28 20 34 14Z" fill="#95d5a2"/>' +
      '<g fill="#b79fd1"><circle cx="22" cy="26" r="7.4"/><circle cx="36" cy="24" r="7.4"/><circle cx="48" cy="28" r="7"/><circle cx="17" cy="38" r="7.4"/>' +
      '<circle cx="31" cy="37" r="7.8"/><circle cx="45" cy="40" r="7.4"/><circle cx="24" cy="50" r="7.4"/><circle cx="38" cy="52" r="7.4"/><circle cx="31" cy="62" r="6.8"/></g>' +
      '<g fill="#d9c9ec" stroke="none"><circle cx="19" cy="23" r="2"/><circle cx="28" cy="34" r="2"/><circle cx="42" cy="37" r="2"/><circle cx="21" cy="47" r="2"/></g>') },
    // ---- 10月 ----
    { id: "kabocha", name: "かぼちゃ", group: "10月", svg: svg(
      '<path d="M32 16 q0 -8 7 -10" fill="none" stroke="#5da86e" stroke-width="5"/>' +
      '<ellipse cx="32" cy="42" rx="24" ry="21" fill="#ffb27d"/>' +
      '<ellipse cx="32" cy="42" rx="13" ry="21" fill="#ffbe94"/><ellipse cx="32" cy="42" rx="5" ry="21" fill="#ffb27d"/>' +
      '<path d="M21 38 l4 -5 4 5Z M35 38 l4 -5 4 5Z" fill="#8a5a2b"/>' +
      '<path d="M20 50 Q26 56 32 50 Q38 56 44 50 L41 57 Q32 61 23 57Z" fill="#8a5a2b"/>') },
    { id: "donguri", name: "どんぐり", group: "10月", svg: svg(
      '<path d="M32 8 q3 -5 8 -5" fill="none" stroke="#8a6a4f" stroke-width="3.4"/>' +
      '<path d="M14 26 Q32 12 50 26 Q48 36 32 36 Q16 36 14 26Z" fill="#8a6a4f"/>' +
      '<path d="M20 24 q3 3 6 0 M29 21 q3 3 6 0 M38 24 q3 3 6 0" fill="none" stroke="#6e5238"/>' +
      '<path d="M19 35 Q20 56 32 65 Q44 56 45 35 Q32 40 19 35Z" fill="#d9a86c"/>' +
      '<path d="M48 52 C56 48 60 50 61 56 C55 60 49 58 48 52Z" fill="#95d5a2"/>' +
      '<circle cx="13" cy="58" r="5" fill="#d9a86c"/><path d="M8 55 Q13 50 18 55" fill="#8a6a4f"/>') },
    { id: "momiji", name: "紅葉", group: "10月", svg: svg(
      '<path d="M32 4 L37 18 L50 10 L44 24 L58 24 L46 33 L56 42 L41 41 L44 55 L34 45 L32 60 L30 45 L20 55 L23 41 L8 42 L18 33 L6 24 L20 24 L14 10 L27 18Z" fill="#ef8a6a"/>' +
      '<path d="M32 60 L30 68" fill="none" stroke="#8a6a4f" stroke-width="3.4"/>' +
      '<path d="M32 58 V22 M32 40 L20 30 M32 40 L44 30" fill="none" stroke="#d96a4a"/>') },
    // ---- 11月 ----
    { id: "ochiba", name: "落ち葉", group: "11月", svg: svg(
      '<path d="M20 8 C32 14 34 28 24 38 C12 32 10 18 20 8Z" fill="#ffb27d"/>' +
      '<path d="M21 11 C22 20 22 29 23 36" fill="none" stroke="#d98a4a"/>' +
      '<path d="M46 24 C56 32 55 44 46 50 C37 42 37 30 46 24Z" fill="#ef8a6a"/>' +
      '<path d="M46 27 C45 34 45 42 46 48" fill="none" stroke="#d96a4a"/>' +
      '<path d="M16 48 C26 50 30 59 25 67 C15 64 11 56 16 48Z" fill="#ffd97d"/>' +
      '<path d="M8 66 Q20 61 32 66 Q44 61 56 66" fill="none"/>') },
    { id: "minomushi", name: "みのむし", group: "11月", svg: svg(
      '<path d="M6 12 Q32 4 58 12" fill="none" stroke="#8a6a4f" stroke-width="4"/>' +
      '<path d="M18 10 Q24 4 30 9 Q24 14 18 10Z" fill="#95d5a2"/><path d="M40 9 Q47 3 53 9 Q46 13 40 9Z" fill="#ffb27d"/>' +
      '<path d="M32 10 V20" fill="none"/><circle cx="32" cy="24" r="4.6" fill="#5a4a3a"/>' +
      '<path d="M32 27 C42 34 44 50 32 64 C20 50 22 34 32 27Z" fill="#c9a86a"/>' +
      '<path d="M24 38 Q32 43 40 38 M24 48 Q32 53 40 48" fill="none" stroke="#a8843f"/>' +
      '<circle cx="30.4" cy="23" r="1" fill="#fff" stroke="none"/><circle cx="33.6" cy="23" r="1" fill="#fff" stroke="none"/>') },
    { id: "yakiimo", name: "焼き芋", group: "11月", svg: svg(
      '<path d="M24 16 q-4 -6 0 -11 M36 16 q-4 -6 0 -11 M48 18 q-4 -6 0 -11" fill="none" stroke="#b8c4ce" stroke-width="3"/>' +
      '<ellipse cx="32" cy="46" rx="25" ry="16" fill="#a86a8a" transform="rotate(-12 32 46)"/>' +
      '<ellipse cx="38" cy="42" rx="16" ry="10" fill="#ffe08a" transform="rotate(-12 38 42)"/>' +
      '<path d="M12 52 Q10 38 24 33" fill="none" stroke="#8a4f6e"/>') },
    // ---- 12月 ----
    { id: "tree", name: "クリスマスツリー", group: "12月", svg: svg(
      '<path d="M32 2 l2.2 4.6 5 .7 -3.6 3.5 .9 5 -4.5-2.4 -4.5 2.4 .9-5 -3.6-3.5 5-.7Z" fill="#ffe08a"/>' +
      '<path d="M32 14 L46 34 H18Z" fill="#7fbf7f"/><path d="M32 26 L51 50 H13Z" fill="#5da86e"/>' +
      '<rect x="27" y="50" width="10" height="10" fill="#b08968"/><path d="M14 64 H50" fill="none"/>' +
      '<circle cx="32" cy="27" r="3" fill="#ef7d7d"/><circle cx="25" cy="40" r="3" fill="#ffd97d"/><circle cx="40" cy="41" r="3" fill="#8ecae6"/>' +
      '<circle cx="31" cy="47" r="2.6" fill="#f7a8b8"/><circle cx="20" cy="48" r="2.4" fill="#fff"/><circle cx="45" cy="48" r="2.4" fill="#fff"/>') },
    { id: "yuki-kessho", name: "雪の結晶", group: "12月", svg: svg(
      '<g fill="none" stroke="#7fb3d5" stroke-width="3.4"><path d="M32 6 V64 M8 20 L56 50 M56 20 L8 50"/>' +
      '<path d="M32 6 l-7 8 M32 6 l7 8 M32 64 l-7-8 M32 64 l7-8"/>' +
      '<path d="M8 20 l11 1 M8 20 l5 10 M56 50 l-11-1 M56 50 l-5-10"/>' +
      '<path d="M56 20 l-11 1 M56 20 l-5 10 M8 50 l11-1 M8 50 l5-10"/></g>' +
      '<circle cx="32" cy="35" r="5" fill="#eaf4fb"/><circle cx="12" cy="62" r="2.6" fill="#bcd6f2"/><circle cx="54" cy="8" r="2.6" fill="#bcd6f2"/>') },
    { id: "tebukuro", name: "手袋", group: "12月", svg: svg(
      '<path d="M14 62 V30 Q14 16 26 16 Q36 16 36 28 L42 22 Q48 18 50 24 Q51 29 44 36 L40 40 V62Z" fill="#ef7d9b"/>' +
      '<rect x="12" y="58" width="30" height="9" rx="3" fill="#fbc4d0"/>' +
      '<path d="M20 34 h12 M20 43 h12" fill="none" stroke="#fff"/>' +
      '<path d="M26 24 l1.6 3.4 3.7.5 -2.7 2.6.7 3.7 -3.3-1.8 -3.3 1.8.7-3.7 -2.7-2.6 3.7-.5Z" fill="#fff3d6"/>') },
    // ---- 行事 ----
    { id: "bus", name: "バス（遠足・見学）", group: "行事", svg: svg(
      '<rect x="7" y="14" width="50" height="34" rx="7" fill="#ffd97d"/>' +
      '<path d="M7 32 H57" fill="none"/><rect x="12" y="19" width="10" height="10" rx="2" fill="#cfe8f5"/>' +
      '<rect x="26" y="19" width="10" height="10" rx="2" fill="#cfe8f5"/><rect x="40" y="19" width="10" height="10" rx="2" fill="#cfe8f5"/>' +
      '<circle cx="14" cy="41" r="3" fill="#fff3d6"/><circle cx="50" cy="41" r="3" fill="#fff3d6"/>' +
      '<rect x="26" y="38" width="12" height="5" rx="2" fill="#fff"/>' +
      '<circle cx="18" cy="50" r="6" fill="#444"/><circle cx="46" cy="50" r="6" fill="#444"/>' +
      '<circle cx="18" cy="50" r="2.4" fill="#d9dee3" stroke="none"/><circle cx="46" cy="50" r="2.4" fill="#d9dee3" stroke="none"/>' +
      '<path d="M6 62 H58" fill="none" stroke-dasharray="5 5"/>') },
    { id: "undokai", name: "運動会（万国旗）", group: "行事", svg: svg(
      '<path d="M4 8 Q32 20 60 8" fill="none"/><path d="M4 26 Q32 38 60 26" fill="none"/>' +
      '<path d="M12 12 L20 14 L15 23Z" fill="#ef7d7d"/><path d="M25 15 L33 15 L29 25Z" fill="#8ecae6"/>' +
      '<path d="M38 15 L46 13 L43 23Z" fill="#ffd97d"/><path d="M50 11 L57 9 L55 19Z" fill="#95d5a2"/>' +
      '<path d="M14 31 L22 33 L17 42Z" fill="#ffd97d"/><path d="M28 34 L36 34 L32 44Z" fill="#f7a8b8"/>' +
      '<path d="M42 33 L50 31 L47 41Z" fill="#95d5a2"/>' +
      '<path d="M24 66 V54 M40 66 V54" fill="none"/><circle cx="32" cy="56" r="7" fill="#ffe08a"/>' +
      '<path d="M32 51 l1.6 3.2 3.5.5 -2.5 2.5.6 3.5 -3.2-1.7 -3.2 1.7.6-3.5 -2.5-2.5 3.5-.5Z" fill="#e8a63c" stroke="none"/>') },
    { id: "onpu", name: "合唱・音楽（音符）", group: "行事", svg: svg(
      '<path d="M24 52 V16 L50 10 V44" fill="none" stroke="#5a6b8a" stroke-width="4"/>' +
      '<path d="M24 16 L50 10 L50 20 L24 26Z" fill="#8ecae6"/>' +
      '<ellipse cx="18" cy="54" rx="8" ry="6" fill="#ef7d9b" transform="rotate(-18 18 54)"/>' +
      '<ellipse cx="44" cy="46" rx="8" ry="6" fill="#7fbf7f" transform="rotate(-18 44 46)"/>' +
      '<path d="M10 26 q3 -5 7 -3 M54 30 q4 -3 6 1" fill="none" stroke="#ffd97d" stroke-width="3"/>') },
    { id: "ryukku", name: "遠足リュック", group: "行事", svg: svg(
      '<path d="M24 16 Q32 6 40 16" fill="none" stroke="#4e9464" stroke-width="4"/>' +
      '<rect x="15" y="16" width="34" height="46" rx="11" fill="#7fbf7f"/>' +
      '<path d="M15 30 Q32 40 49 30" fill="none"/><rect x="23" y="42" width="18" height="14" rx="5" fill="#a9dfb5"/>' +
      '<path d="M23 48 H41" fill="none"/><circle cx="32" cy="24" r="3.4" fill="#ffd97d"/>' +
      '<rect x="8" y="36" width="8" height="16" rx="3" fill="#8ecae6"/><rect x="48" y="36" width="8" height="16" rx="3" fill="#f7a8b8"/>') },
    { id: "ukiwa", name: "水泳（うきわ）", group: "行事", svg: svg(
      '<circle cx="32" cy="34" r="23" fill="#ffffff"/><circle cx="32" cy="34" r="11" fill="#cfe8f5"/>' +
      '<path d="M17 19 Q24 26 27 34 L17 45 Q11 32 17 19Z" fill="#ef7d7d"/>' +
      '<path d="M47 19 Q40 26 37 34 L47 45 Q53 32 47 19Z" fill="#ef7d7d"/>' +
      '<path d="M24 12 Q32 15 40 12 L38 22 Q32 24 26 22Z" fill="#8ecae6"/>' +
      '<path d="M24 56 Q32 53 40 56 L38 46 Q32 44 26 46Z" fill="#8ecae6"/>' +
      '<path d="M8 66 Q16 61 24 66 Q32 61 40 66 Q48 61 56 66" fill="none" stroke="#8ecae6" stroke-width="3"/>') },
    { id: "happyokai", name: "発表会（マイク）", group: "行事", svg: svg(
      '<circle cx="32" cy="22" r="13" fill="#a8c8ec"/>' +
      '<path d="M21 16 Q32 22 43 16 M20 24 Q32 30 44 24 M32 9 V35" fill="none" stroke="#5a9ec4"/>' +
      '<path d="M26 33 L22 58 Q22 64 28 64 H36 Q42 64 42 58 L38 33 Q32 37 26 33Z" fill="#5a6b8a"/>' +
      '<rect x="27" y="44" width="10" height="5" rx="2" fill="#ffd97d"/>' +
      '<path d="M10 14 l1.4 3 3.3.5 -2.4 2.3.6 3.3 -2.9-1.6 -2.9 1.6.6-3.3 -2.4-2.3 3.3-.5Z" fill="#ffe08a"/>' +
      '<path d="M52 34 l1.2 2.6 2.9.4 -2.1 2 .5 2.9 -2.5-1.4 -2.5 1.4.5-2.9 -2.1-2 2.9-.4Z" fill="#ffe08a"/>') },
    { id: "sotsugyo", name: "卒業（証書筒）", group: "行事", svg: svg(
      '<rect x="20" y="8" width="24" height="50" rx="6" fill="#5a6b8a" transform="rotate(10 32 33)"/>' +
      '<ellipse cx="37" cy="10" rx="11" ry="4" fill="#7d8fa8" transform="rotate(10 37 10)"/>' +
      '<path d="M22 34 Q32 40 44 32 L46 42 Q34 50 24 44Z" fill="#ef7d7d"/>' +
      '<circle cx="35" cy="39" r="4" fill="#ffd97d"/>' +
      '<g fill="#fbc4d0"><circle cx="12" cy="16" r="4.4"/><circle cx="54" cy="24" r="4"/><circle cx="12" cy="56" r="3.6"/></g>') },
    { id: "nyugaku", name: "入学（黄色い帽子）", group: "行事", svg: svg(
      '<path d="M12 44 Q14 20 32 18 Q50 20 52 44Z" fill="#ffd97d"/>' +
      '<path d="M6 46 Q32 38 58 46 Q58 53 50 53 H14 Q6 53 6 46Z" fill="#f2cd6b"/>' +
      '<path d="M32 18 V44 M20 22 Q24 34 24 44 M44 22 Q40 34 40 44" fill="none" stroke="#e0b84f"/>' +
      '<g fill="#fbc4d0"><circle cx="14" cy="12" r="4.6"/><circle cx="50" cy="10" r="4.2"/><circle cx="32" cy="7" r="3.6"/></g>' +
      '<path d="M22 62 Q32 57 42 62" fill="none"/>') },
    { id: "kyushoku", name: "給食", group: "行事", svg: svg(
      '<rect x="6" y="52" width="52" height="8" rx="3" fill="#bcd6f2"/>' +
      '<path d="M12 52 Q12 34 26 34 Q38 34 38 52Z" fill="#f2cd6b"/>' +
      '<path d="M18 42 q4 -3 8 0 M20 48 q4 -3 8 0" fill="none" stroke="#d9a84f"/>' +
      '<rect x="42" y="26" width="13" height="26" rx="2" fill="#ffffff"/>' +
      '<path d="M42 26 L48.5 18 L55 26" fill="#eaf4fb"/><rect x="42" y="36" width="13" height="8" fill="#8ecae6"/>' +
      '<path d="M48.5 18 V12" fill="none" stroke="#ef7d9b" stroke-width="3.4"/>') },
    { id: "souji", name: "掃除（ほうき）", group: "行事", svg: svg(
      '<path d="M42 4 L28 38" fill="none" stroke="#b08968" stroke-width="5"/>' +
      '<path d="M28 36 L14 62 Q26 68 40 62 L34 36Z" fill="#e8d9b0"/>' +
      '<path d="M27 42 L20 62 M30 42 L28 64 M33 42 L36 62" fill="none" stroke="#c9a86a"/>' +
      '<rect x="23" y="34" width="15" height="7" rx="2" fill="#ef7d9b" transform="rotate(24 30 37)"/>' +
      '<path d="M48 44 l1.4 3 3.3.5 -2.4 2.3.6 3.3 -2.9-1.6 -2.9 1.6.6-3.3 -2.4-2.3 3.3-.5Z" fill="#ffe08a"/>' +
      '<circle cx="54" cy="60" r="2.6" fill="#bcd6f2"/>') },
    { id: "iinkai", name: "委員会（チェック表）", group: "行事", svg: svg(
      '<rect x="16" y="10" width="32" height="52" rx="4" fill="#fff8e6"/>' +
      '<rect x="25" y="5" width="14" height="10" rx="3" fill="#8ecae6"/>' +
      '<path d="M22 27 l3 3 5-6 M22 41 l3 3 5-6" fill="none" stroke="#5da86e" stroke-width="3"/>' +
      '<path d="M34 27 H43 M34 41 H43 M22 54 H43" fill="none" stroke="#b8c4ce"/>' +
      '<rect x="22" y="50" width="6" height="6" fill="#fff"/>') },
    { id: "club", name: "クラブ（ボール）", group: "行事", svg: svg(
      '<circle cx="32" cy="36" r="24" fill="#ffffff"/>' +
      '<path d="M32 24 L42 31 L38 43 H26 L22 31Z" fill="#444"/>' +
      '<path d="M32 24 V13 M42 31 L52 27 M38 43 L44 53 M26 43 L20 53 M22 31 L12 27" fill="none"/>' +
      '<path d="M24 14 Q32 10 40 14 M12 42 Q16 52 24 57 M52 42 Q48 52 40 57" fill="none" stroke="#b8c4ce"/>') },
    { id: "stopwatch", name: "持久走・記録会", group: "行事", svg: svg(
      '<rect x="26" y="3" width="12" height="6" rx="2" fill="#5a6b8a"/><path d="M32 9 V15" fill="none" stroke-width="4"/>' +
      '<path d="M46 12 l5 5" fill="none" stroke-width="4"/>' +
      '<circle cx="32" cy="40" r="24" fill="#ffffff"/><circle cx="32" cy="40" r="19" fill="#eaf4fb"/>' +
      '<path d="M32 40 L32 27 M32 40 L41 45" fill="none" stroke="#ef7d7d" stroke-width="3.4"/>' +
      '<circle cx="32" cy="40" r="3" fill="#5a6b8a"/>' +
      '<g fill="#5a6b8a" stroke="none"><circle cx="32" cy="24" r="1.8"/><circle cx="48" cy="40" r="1.8"/><circle cx="32" cy="56" r="1.8"/><circle cx="16" cy="40" r="1.8"/></g>') }
  ];
  global.SHUAN_MOTIFS = MOTIFS;
})(typeof window !== "undefined" ? window : globalThis);
