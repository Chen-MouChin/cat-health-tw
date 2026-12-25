// 照片對照：在手機上找出貓臉，放大耳朵、眼睛、口鼻、鬍鬚，讓飼主對著圖自己評分（261225）
// 只找位置，不打分數、不判斷貓有沒有疼痛；照片不上傳、不存檔
// 記憶體：最大的一次運算是 384×384×3 的輸入，模型約 29 MB，用 CPU（wasm），不用 GPU
(function (root) {
  "use strict";

  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  // CatFLW 48 點的編號（261225 用 9 張真貓照片畫出編號對過）
  const EARS = range(22, 31);
  const EYE_L = [3, 4, 5, 6, 7, 36, 37, 38], EYE_R = [1, 8, 9, 10, 11, 39, 40, 41];
  const MUZZLE = [0, 2, ...range(12, 21), ...range(32, 35), ...range(42, 47)];

  const bounds = (pts, ids) => {
    const xs = ids.map((i) => pts[i][0]), ys = ids.map((i) => pts[i][1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const mid = (pts, ids) => [0, 1].map((k) => ids.reduce((s, i) => s + pts[i][k], 0) / ids.length);
  const grow = (b, px, py) => ({ x: b.x - b.w * px, y: b.y - b.h * py, w: b.w * (1 + 2 * px), h: b.h * (1 + 2 * py) });
  const clip = (b, W, H) => {
    const x = Math.max(0, b.x), y = Math.max(0, b.y);
    return { x, y, w: Math.max(1, Math.min(W, b.x + b.w) - x), h: Math.max(1, Math.min(H, b.y + b.h) - y) };
  };

  /** 標點看起來是不是正臉：鼻子要在兩眼中間、在眼睛下方，耳朵在眼睛上方。側臉、仰頭標點會歪，不能拿來放大 */
  function checkFace(pts) {
    const l = mid(pts, EYE_L), r = mid(pts, EYE_R), nose = mid(pts, [44, 45]), chin = pts[2];
    const dx = r[0] - l[0], dy = r[1] - l[1], d = Math.hypot(dx, dy);
    const bad = { ok: false, reason: "找不到清楚的正臉。換一張正面、頭沒有仰起來的照片，或直接看整張照片評分" };
    const face = bounds(pts, range(0, 47));
    if (!(d > 0) || dx <= 0 || d < face.w * 0.22) return bad;
    const along = (p) => ((p[0] - l[0]) * dx + (p[1] - l[1]) * dy) / (d * d);   // 沿兩眼連線的位置：0 左眼、1 右眼
    const down = (p) => ((p[1] - l[1]) * dx - (p[0] - l[0]) * dy) / (d * d);    // 離兩眼連線多遠（往下為正，單位是兩眼距離）
    if (along(nose) < 0.15 || along(nose) > 0.85) return bad;
    if (down(nose) < 0.2 || down(chin) < down(nose)) return bad;
    if (down(pts[24]) > -0.3 || down(pts[29]) > -0.3) {
      if (down(mid(pts, EARS)) > -0.1) return bad;   // 耳朵壓平時耳尖會低一點，看整個耳朵
    }
    if (face.w < 120) return { ok: false, reason: "貓臉在照片裡太小，靠近一點再拍，或直接看整張照片評分" };
    return { ok: true };
  }

  /** 四題要放大的範圍（照片像素）；頭的位置要看身體，用整張照片 */
  function regions(pts, W, H) {
    const m = bounds(pts, MUZZLE);
    return {
      ears: clip(grow(bounds(pts, EARS), 0.1, 0.25), W, H),
      eyes: clip(grow(bounds(pts, [...EYE_L, ...EYE_R]), 0.15, 0.5), W, H),
      muzzle: clip(grow(m, 0.2, 0.25), W, H),
      whiskers: clip(grow(m, 0.8, 0.6), W, H),
    };
  }

  // ---- 以下只在瀏覽器 ----
  const DIR = "ai/v1/";
  let worker = null, seq = 0;
  const waits = new Map();
  function ask(kind, data, size) {
    if (!worker) {
      worker = new Worker(DIR + "worker.js");
      worker.onmessage = (e) => { const w = waits.get(e.data.id); waits.delete(e.data.id); if (w) (e.data.ok ? w.ok(e.data.out) : w.fail(new Error(e.data.error))); };
      worker.onerror = () => { waits.forEach((w) => w.fail(new Error("worker"))); waits.clear(); worker.terminate(); worker = null; };
    }
    return new Promise((ok, fail) => { const id = ++seq; waits.set(id, { ok, fail }); worker.postMessage({ id, kind, data, size }, data ? [data.buffer] : []); });
  }
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
  function pixels(c) {
    const n = c.width, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, n, n).data, o = new Float32Array(n * n * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i] / 255; o[j++] = d[i + 1] / 255; o[j++] = d[i + 2] / 255; }
    return o;
  }

  /** 照片（canvas）→ 48 點（照片像素） */
  async function locate(img) {
    const W = img.width, H = img.height, M = Math.max(W, H), ox = (M - W) / 2, oy = (M - H) / 2;
    const a = canvas(224, 224), k = 224 / M;
    a.getContext("2d").drawImage(img, ox * k, oy * k, W * k, H * k);
    const b = await ask("box", pixels(a), 224);
    // 說明頁寫 [左, 上, 右, 下]，實際輸出左右是反的，所以自己取大小
    const x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]);
    const f = grow({ x: x0 * M - ox, y: y0 * M - oy, w: (x1 - x0) * M, h: (y1 - y0) * M }, 0.1, 0.1);
    if (!(f.w > 8 && f.h > 8)) return null;
    const c = canvas(384, 384);
    c.getContext("2d").drawImage(img, -f.x * 384 / f.w, -f.y * 384 / f.h, W * 384 / f.w, H * 384 / f.h);
    const p = await ask("points", pixels(c), 384);
    return range(0, 47).map((i) => [f.x + p[2 * i] * f.w, f.y + p[2 * i + 1] * f.h]);
  }

  /** 檔案 → canvas（轉正方向、長邊最多 1600） */
  async function open(file) {
    const clean = await root.Exif.cleanPhoto(file, { maxSide: 1600 });
    const bmp = await createImageBitmap(clean), c = canvas(bmp.width, bmp.height);
    c.getContext("2d").drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  }
  const url = (c) => new Promise((ok, fail) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : fail(new Error("照片轉檔失敗"))), "image/jpeg", 0.9));

  /** 放大各部位 → { ok, parts: { ears: 網址, … } } 或 { ok: false, reason } */
  async function enlarge(img) {
    const pts = await locate(img);
    const chk = pts ? checkFace(pts) : { ok: false, reason: "找不到貓臉，換一張試試，或直接看整張照片評分" };
    if (!chk.ok) return chk;
    const parts = {};
    for (const [key, b] of Object.entries(regions(pts, img.width, img.height))) {
      const s = Math.min(3, 640 / b.w), c = canvas(b.w * s, b.h * s);
      c.getContext("2d").drawImage(img, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
      parts[key] = await url(c);
    }
    return { ok: true, parts };
  }

  const CatFace = { checkFace, regions, open, url, locate, enlarge, load: () => ask("load") };
  if (typeof module !== "undefined" && module.exports) module.exports = CatFace;
  else root.CatFace = CatFace;
})(typeof globalThis !== "undefined" ? globalThis : this);
