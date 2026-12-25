// 在家觀察：睡眠呼吸次數、疼痛表情自評（純函式，畫面與測試共用）
// 呼吸：ACVIM-HCM-2020 建議有心臟病的貓，飼主在家量休息或睡眠時的呼吸次數，目標每分鐘少於 30 次
// 疼痛表情：EVANGELISTA-2019-FELINE-GRIMACE-SCALE（CC BY 4.0，用自己的話改寫）；5 個部位各 0／1／2 分，
//   看不清楚的不計；總分 ÷ 可評分的滿分；研究中大於 0.39 是獸醫考慮給止痛藥的門檻
(function (root) {
  "use strict";

  const round = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
  const RESP_TARGET = 30;
  const FGS_CUTOFF = 0.39;

  /**
   * 點擊時間（毫秒）→ 每分鐘呼吸次數。第一下當起點，之後每一下算一次呼吸。
   * 太短（少於 15 秒或不到 5 次）不算，避免估得太粗。
   */
  function respRate(taps) {
    if (!Array.isArray(taps) || taps.length < 6) return { ok: false, reason: "至少要數到 5 次呼吸" };
    const ms = taps[taps.length - 1] - taps[0];
    if (ms < 15000) return { ok: false, reason: "至少要量 15 秒" };
    const rate = ((taps.length - 1) / ms) * 60000;
    return { ok: true, rate: round(rate), seconds: round(ms / 1000), breaths: taps.length - 1, overTarget: rate >= RESP_TARGET };
  }

  // 5 個部位：名稱、看什麼（依論文定義改寫）
  const FGS_ITEMS = [
    { key: "ears", name: "耳朵位置", look: "耳尖往兩側拉開、向外轉" },
    { key: "eyes", name: "眼睛", look: "眼睛瞇起來，上下眼瞼間的高度不到眼睛寬度的一半，或緊閉" },
    { key: "muzzle", name: "口鼻部", look: "口鼻部從圓圓的變成被拉平、拉長的橢圓形" },
    { key: "whiskers", name: "鬍鬚", look: "鬍鬚往前、離開臉，像豎起來一樣" },
    { key: "head", name: "頭的位置", look: "頭低於肩膀的高度，或往下垂、下巴靠近胸口" },
  ];

  /** items：{ ears: 0|1|2|null, ... }（null＝看不清楚，不計） */
  function fgsScore(items) {
    const vals = FGS_ITEMS.map((i) => items[i.key]).filter((v) => v === 0 || v === 1 || v === 2);
    if (vals.length < 3) return { ok: false, reason: "至少要評 3 個部位" };
    const score = vals.reduce((a, b) => a + b, 0) / (vals.length * 2);
    return { ok: true, score: round(score, 2), scored: vals.length, overCutoff: score > FGS_CUTOFF };
  }

  const Obs = { respRate, fgsScore, FGS_ITEMS, RESP_TARGET, FGS_CUTOFF };
  if (typeof module !== "undefined" && module.exports) module.exports = Obs;
  else root.Obs = Obs;
})(typeof globalThis !== "undefined" ? globalThis : this);
