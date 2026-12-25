// 疼痛表情自評的示意圖：5 個部位 × 0／1／2 分，共 15 張可愛版線條貓（畫風同網站的線條貓：白色圓臉、粉色腮紅）
// 自己畫的，依 EVANGELISTA-2019-FELINE-GRIMACE-SCALE（CC BY 4.0）的文字定義；
// 沒有描 PeerJ 2020 的圖解（CC BY-NC，收費的 App 不能用）
// 每張是一串 path：d 形狀、c 樣式（style.css 的 .fgsrow svg .xxx）、t 位移縮放
(function (root) {
  "use strict";

  /** 左半邊的形狀鏡射到右半邊（臉的中線 x = 60） */
  const both = (f) => f((x) => x) + f((x) => 120 - x);
  const oval = (x, y, rx, ry) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

  // 耳朵：內側底、耳尖、外側底
  const EARS = [
    [[49, 31], [29, 8], [23, 47]],    // 朝前、直立
    [[46, 32], [11, 19], [21, 52]],   // 往兩側拉開
    [[41, 35], [1, 45], [21, 62]],    // 壓平、向外轉
  ];
  const head = ([[ix, iy], [tx, ty], [ox, oy]]) => both((m) =>
    `M${m(60)} 30.5Q${m(54)} 30 ${m(ix)} ${iy}L${m(tx)} ${ty}L${m(ox)} ${oy}C${m(13)} 74 ${m(31)} 91 ${m(60)} 91`);
  const inner = (pts) => {
    const c = [0, 1].map((k) => (pts[0][k] + pts[1][k] + pts[2][k]) / 3);
    const p = pts.map((q) => q.map((v, k) => +(c[k] + (v - c[k]) * 0.48).toFixed(1)));
    return both((m) => `M${m(p[0][0])} ${p[0][1]}L${m(p[1][0])} ${p[1][1]}L${m(p[2][0])} ${p[2][1]}Z`);
  };

  const EYES = [
    [{ d: both((m) => oval(m(41), 59, 5.4, 6.4)), c: "ink" }, { d: oval(43, 56.4, 1.8, 1.8) + oval(81, 56.4, 1.8, 1.8), c: "shine" }],
    [{ d: both((m) => `M${m(35)} 58.5H${m(47)}Q${m(46)} 65 ${m(41)} 65Q${m(36)} 65 ${m(35)} 58.5Z`), c: "ink" }, { d: both((m) => `M${m(33.5)} 58H${m(48.5)}`), c: "line" }],
    [{ d: both((m) => `M${m(33.5)} 57.5Q${m(40)} 62.5 ${m(48.5)} 62`), c: "line" }, { d: both((m) => `M${m(37)} 65.5Q${m(41)} 67 ${m(45)} 66`), c: "thin" }],
  ];
  const NOSE = "M57 68.5Q60 67.2 63 68.5Q62.4 71.6 60 72Q57.6 71.6 57 68.5Z";
  const MOUTHS = ["M54 74.5Q57 79 60 74.5Q63 79 66 74.5", "M53 75.5Q56.5 78.5 60 75.5Q63.5 78.5 67 75.5", "M51 76.5Q55.5 77.8 60 76.2Q64.5 77.8 69 76.5"];
  // 口鼻：左右兩團鬍鬚墊加下巴，白色、不描邊，靠臉的毛色襯出形狀（真貓的口鼻沒有外框）
  const MUZZLES = [[8.6, 9.6, 9], [11.5, 7.6, 7], [15.5, 5.2, 5]];
  const muzzle = ([dx, rx, ry], y = 75.5) => both((m) => oval(m(60 - dx * 0.8), y, rx + dx * 0.25, ry)) + oval(60, y + ry * 0.75, dx * 0.9, ry * 0.65) + oval(60, y - ry * 0.6, dx * 0.55, ry * 0.8);
  const PADS = (dx) => both((m) => oval(m(60 - dx * 1.05), 74, 0.8, 0.8) + oval(m(60 - dx * 1.4), 76.5, 0.8, 0.8));
  const STRIPES = "M60 33V41M53 34.5L54 41M67 34.5L66 41";
  const WHISKERS = [
    (m) => `M${m(27)} 70Q${m(14)} 68 ${m(5)} 79M${m(28)} 75Q${m(17)} 76 ${m(11)} 88`,   // 放鬆、彎彎的
    (m) => `M${m(27)} 70Q${m(14)} 68 ${m(2)} 71M${m(28)} 75Q${m(15)} 76 ${m(4)} 82`,     // 有點直
    (m) => `M${m(27)} 69L${m(1)} 58M${m(28)} 74L${m(1)} 71`,                             // 變直、往前張開
  ];

  /** hot：這一題要看的部位；t：整張臉的位移縮放 */
  function face({ ears = 0, eyes = 0, muz = 0, whisk = -1 }, t) {
    const out = [{ d: head(EARS[ears]), c: t === "muzzle" ? "fur tan" : "fur" }, { d: inner(EARS[ears]), c: "pink" }, { d: both((m) => oval(m(29.5), 70, 4.6, 2.8)), c: "pink" }];
    if (muz >= 0 && t === "muzzle") out.push({ d: STRIPES, c: "tabby" }, { d: muzzle(MUZZLES[muz]), c: "muz" }, { d: PADS(MUZZLES[muz][0]), c: "tabbyDot" });
    out.push(...EYES[eyes], { d: NOSE, c: "nose" }, { d: MOUTHS[Math.max(0, muz)], c: "thin" });
    if (whisk >= 0) out.push({ d: both(WHISKERS[whisk]), c: "line" });
    return out;
  }

  // 頭的位置：趴坐的樣子，虛線是肩膀的高度
  const BODY = [
    "M27 97C24 74 24 52 34 40L52 40C54 50 64 52 74 52C98 53 109 72 106 97Z",
    "M27 97C25 66 42 52 66 52C97 52 109 72 106 97Z",
    "M27 97C27 70 44 52 68 52C97 52 109 72 106 97Z",
  ];
  function side(v) {
    const t = `translate(${[8, 3, 1][v]} ${[-4, 21, 43][v]}) scale(.58)`;
    const f = face({ eyes: v }).map((p) => ({ ...p, t }));
    return [{ d: "M103 84C118 84 118 66 109 66", c: "line" }, { d: BODY[v], c: "fur" }, { d: "M3 52H117", c: "level" }, ...f];
  }

  const each = (f) => [0, 1, 2].map(f);
  const ART = {
    ears: { box: "-4 0 128 98", pics: each((v) => face({ ears: v })) },
    eyes: { box: "17 33 86 60", pics: each((v) => face({ eyes: v })) },
    muzzle: { box: "17 35 86 60", pics: each((v) => face({ muz: v }, "muzzle")) },
    whiskers: { box: "-4 0 128 98", pics: each((v) => face({ whisk: v })) },
    head: { box: "-4 0 128 100", pics: each(side) },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = ART;
  else root.FgsArt = ART;
})(typeof globalThis !== "undefined" ? globalThis : this);
