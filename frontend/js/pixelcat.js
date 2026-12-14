/* 像素小黑貓（跳板版，261209）：把網頁上的方框上緣當成跳板，跳上來、走一走、坐下、舔毛、伸懶腰、香箱坐、睡覺，
 * 偶爾追滑鼠游標（只在有滑鼠的電腦），最後一躍而下跳出畫面
 * 畫格由 scripts/pixelcat_frames.py 產生（FRAMES 區塊不要手改），設計稿 docs/design/pixel-cat-frames.png
 * 261214 上線：theme.js 在頁面載入完後才載入這支（有 theme.js 的頁面都有）；醫院、夜間急診、結紮補助、召回頁不出現（data-skip）
 *
 * 低負擔：精靈圖只在載入時畫一次；移動與跳躍用 Web Animations（瀏覽器自己算，跑在合成層），切畫格用 CSS 動畫；
 *         JavaScript 只在「決定下一步」時跑一下，量一次畫面上方框的位置；站在方框上時貓放進方框裡，方框動貓跟著動
 * 261209 負責人：動作不要太頻繁（每次出場 2 到 4 個動作、休息時間拉長）；修閃現與坐著飄移
 * 用法：<script src="pixelcat.js" data-first="20" data-gap="40,120"></script>
 *   data-platforms：可以站的方框（CSS 選擇器）；data-avoid：不站的區塊；data-skip：網址含這些字整頁不出現
 * 貓在頁首（z-index 100）與名詞小視窗（60）底下；系統開「減少動態效果」就不出現
 * 261214 負責人：
 *   點（摸）貓：冒一顆愛心；坐著、走路時嚇一跳原地跳一下，香箱坐、睡覺時醒來伸懶腰；5 秒內點第 3 下就跳走
 *   離開一律跳出畫面：視窗寬度變了、頁首 A− A＋ 改字級、站的方框被拿掉（例如文獻庫打字搜尋），都從原地跳走，不會突然不見
 *   A＋ 用 CSS zoom 放大主要內容，貓放進放大的方框會跟著放大、座標也對不上，所以這種方框貓留在圖層，不放進去
 */
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const me = document.currentScript;
  const opt = (k, d) => (me && me.dataset[k] != null ? me.dataset[k] : d);
  const SKIP = opt("skip", "vets,night-er,neuter-subsidy,recalls").split(",").map((x) => x.trim()).filter(Boolean);
  if (SKIP.some((k) => location.pathname.includes(k))) return;
  const FIRST = Number(opt("first", 20));
  const [GAP_MIN, GAP_MAX] = opt("gap", "40,120").split(",").map(Number);
  const SCALE = Number(opt("scale", 2));
  const PLATFORMS = opt("platforms", ".card, .post, .stats, .principles, .tool-card, .app-card, .related-box, .tldr, .callout, .rc-home");
  const AVOID = opt("avoid", ".er, .ad-slot, .find-vet, .btn-er, [data-no-cat]");
  const CAN_CHASE = matchMedia("(hover: hover) and (pointer: fine)").matches;

  /*FRAMES-BEGIN*/
  const FRAMES = {
    "walk1": [
      "....................",
      ".kk.................",
      "..k..........k...k..",
      "..k..........kk.kk..",
      "..k..........kpkpk..",
      "...k........kkkkkkk.",
      "...kk.......kkekkek.",
      "....kkkkkkkkkkkkkkkw",
      "....kkkkkkkkkkkkkk..",
      "....kkkkkkkkkkkkk...",
      ".....kkkkkkkkkkk....",
      ".....k.k.....k.k....",
      ".....k..k...k...k...",
      "...................."
    ],
    "walk2": [
      "....................",
      ".kk.................",
      "..k..........k...k..",
      "..k..........kk.kk..",
      "..k..........kpkpk..",
      "...k........kkkkkkk.",
      "...kk.......kkekkek.",
      "....kkkkkkkkkkkkkkkw",
      "....kkkkkkkkkkkkkk..",
      "....kkkkkkkkkkkkk...",
      ".....kkkkkkkkkkk....",
      "......kk.....kk.....",
      "......k.k....k.k....",
      "...................."
    ],
    "crouch": [
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "..............k...k.",
      "..............kk.kk.",
      "..............kpkpk.",
      ".k...........kkkkkkk",
      "..k..........kkekkek",
      "..kkkkkkkkkkkkkkkkkw",
      "...kkkkkkkkkkkkkkk..",
      "...kkkkkkkkkkkkkk...",
      "..kkk.kk.....kk.kkk."
    ],
    "jump": [
      "....................",
      "..............k...k.",
      "..............kk.kk.",
      "..............kpkpk.",
      ".............kkkkkkk",
      "kk...........kkekkek",
      ".kk.........kkkkkkkw",
      "..kkkkkkkkkkkkkkkk..",
      "...kkkkkkkkkkkkkk...",
      "...kkkkkkkkkkkkk....",
      "..kk...........kk...",
      ".kk.............kk..",
      "kk...............k..",
      "...................."
    ],
    "sit": [
      "....................",
      ".....k.....k........",
      ".....kk...kk........",
      ".....kpkkkpk........",
      ".....kkkkkkk........",
      "....kkkkkkkkk.......",
      "....kkekkkekk.......",
      "...wkkkkkkkkkw......",
      ".....kkkkkkk........",
      "......kkkkk.........",
      ".....kkkkkkk........",
      ".....kkkkkkk....k...",
      ".....kkkkkkkk..k....",
      ".....kk.kk.kkkkk...."
    ],
    "sitBlink": [
      "....................",
      ".....k.....k........",
      ".....kk...kk........",
      ".....kpkkkpk........",
      ".....kkkkkkk........",
      "....kkkkkkkkk.......",
      "....kkckkkckk.......",
      "...wkkkkkkkkkw......",
      ".....kkkkkkk........",
      "......kkkkk.........",
      ".....kkkkkkk........",
      ".....kkkkkkk....k...",
      ".....kkkkkkkk..k....",
      ".....kk.kk.kkkkk...."
    ],
    "groom1": [
      "....................",
      ".....k.....k........",
      ".....kk...kk........",
      ".....kpkkkpk........",
      ".....kkkkkkk........",
      "....kkkkkkkkk.......",
      "....kkckkkckk.......",
      "...wkkkkkkkkkw......",
      ".....kkkkkkkq.......",
      "......kkkkkkk.......",
      ".....kkkkkkkk.......",
      ".....kkkkkkk....k...",
      ".....kkkkkkkk..k....",
      ".....kk....kkkkk...."
    ],
    "groom2": [
      "....................",
      ".....k.....k........",
      ".....kk...kk........",
      ".....kpkkkpk........",
      ".....kkkkkkk........",
      "....kkkkkkkkk.......",
      "....kkckkkckk.......",
      "...wkkkkkkkkkw......",
      ".....kkkkkkk........",
      "......kkkkkkq.......",
      ".....kkkkkkkk.......",
      ".....kkkkkkk....k...",
      ".....kkkkkkkk..k....",
      ".....kk....kkkkk...."
    ],
    "stretch": [
      ".k..................",
      ".k..................",
      ".kk.................",
      "..kkk...............",
      "..kkkkk......k...k..",
      "..kkkkkkk....kk.kk..",
      "..kkkkkkkkk..kpkpk..",
      "..kkkkkkkkkkkkkkkkk.",
      "..kk..kkkkkkkckkkck.",
      "..kk....kkkkkkkkkkk.",
      "..kk.......kkk......",
      "..kk........kkkk....",
      "..kk..........kkkk..",
      "..kk...........kkkkk"
    ],
    "loaf": [
      "....................",
      "....................",
      "....................",
      "....................",
      "..............k...k.",
      "..............kk.kk.",
      "..............kpkpk.",
      ".............kkkkkkk",
      "......kkkkkkkkkekkek",
      "....kkkkkkkkkkkkkkkw",
      "...kkkkkkkkkkkkkkkk.",
      "...kkkkkkkkkkkkkkkk.",
      "..kkkkkkkkkkkkkkkkk.",
      ".kk.kkkkkkkkkkkkkk.."
    ],
    "loafBlink": [
      "....................",
      "....................",
      "....................",
      "....................",
      "..............k...k.",
      "..............kk.kk.",
      "..............kpkpk.",
      ".............kkkkkkk",
      "......kkkkkkkkkckkck",
      "....kkkkkkkkkkkkkkkw",
      "...kkkkkkkkkkkkkkkk.",
      "...kkkkkkkkkkkkkkkk.",
      "..kkkkkkkkkkkkkkkkk.",
      ".kk.kkkkkkkkkkkkkk.."
    ],
    "lie1": [
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "...............k..k.",
      "...............kpkpk",
      "..............kkkkkk",
      "..............kckkck",
      "..kkkkkkkkkkkkkkkkkw",
      ".kkkkkkkkkkkkkkkkkk.",
      "kkkkkkkkkkkkkkkkkk..",
      ".k.kk........kk.kk..",
      "...................."
    ],
    "lie2": [
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "...............k..k.",
      "...............kpkpk",
      "..............kkkkkk",
      "..............kckkck",
      "..kkkkkkkkkkkkkkkkkw",
      ".kkkkkkkkkkkkkkkkkk.",
      ".kkkkkkkkkkkkkkkkk..",
      "kk.kk........kk.kk..",
      "...................."
    ]
  };
  const COLOR = {"k": "#1c1c22", "e": "#f2c94c", "c": "#4a4a52", "p": "#f0a8b0", "w": "#a7a7b0", "q": "#f0a8b0"};
  /*FRAMES-END*/

  const ORDER = Object.keys(FRAMES);
  const FW = 20, FH = 14, W = FW * SCALE, H = FH * SCALE;

  // ---- 精靈圖：只畫一次 ----
  const cv = document.createElement("canvas");
  cv.width = FW * ORDER.length; cv.height = FH;
  const g = cv.getContext("2d");
  ORDER.forEach((name, i) => FRAMES[name].forEach((row, y) => [...row].forEach((ch, x) => {
    if (COLOR[ch]) { g.fillStyle = COLOR[ch]; g.fillRect(i * FW + x, y, 1, 1); }
  })));
  const SHEET = cv.toDataURL("image/png");
  const at = (name) => `-${ORDER.indexOf(name) * W}px`;
  // 畫格最底下一列是空的（腳在倒數第二列），站在方框上時往下補一格
  const DROP = Object.fromEntries(ORDER.map((n) => [n, FRAMES[n][FH - 1].includes("k") ? 0 : SCALE]));
  // 換畫格用「平移一整條畫格圖」：transform 動畫交給合成層（顯示晶片）處理，主執行緒不用每幀重算
  // （原本用 background-position 動畫，瀏覽器每幀都要在主執行緒重算，三星實測睡覺時每 15 秒約 1 秒 CPU）
  // 被摸時冒出來的像素愛心（7×6，放大 2 倍）
  const HEART = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="7" height="6" shape-rendering="crispEdges">' +
    [".xx.xx.", "xxxxxxx", "xxxxxxx", ".xxxxx.", "..xxx..", "...x..."].map((row, y) => [...row].map((ch, x) =>
      ch === "x" ? `<rect x="${x}" y="${y}" width="1" height="1" fill="#e57a8c"/>` : "").join("")).join("") + "</svg>");
  const kf = (name, stops) => `@keyframes pxc-${name} { ${stops.map(([pct, f]) => `${pct} { transform: translateX(${at(f)}) }`).join(" ")} }`;

  const css = document.createElement("style");
  css.textContent = `
    .pxc-layer { position: absolute; left: 0; top: 0; width: 100%; overflow: hidden; pointer-events: none; z-index: 50; }
    .pxc { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; z-index: 50; pointer-events: auto; cursor: pointer; will-change: transform; -webkit-tap-highlight-color: transparent; }
    .pxc .heart { position: absolute; left: 50%; top: -14px; width: 14px; height: 12px; margin-left: -7px; pointer-events: none;
      background: url("${HEART}") 0 0 / 14px 12px no-repeat; image-rendering: pixelated; animation: pxc-heart 1s ease-out forwards; }
    @keyframes pxc-heart { 0% { transform: translateY(0); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-18px); opacity: 0 } }
    .pxc .win { position: absolute; inset: 0; overflow: hidden; transform: scaleX(var(--fx, 1)) translateY(var(--dy, 0px)); }
    .pxc.left { --fx: -1; }
    .pxc .strip { display: block; width: ${W * ORDER.length}px; height: ${H}px; background: url(${SHEET}) 0 0 / ${W * ORDER.length}px ${H}px no-repeat;
      image-rendering: pixelated; image-rendering: crisp-edges; will-change: transform; animation-timing-function: steps(1); }
    ${ORDER.map((n) => `.pxc.f-${n} { --dy: ${DROP[n]}px; } .pxc.f-${n} .strip { transform: translateX(${at(n)}); }`).join("\n    ")}
    .pxc.walk { --dy: ${DROP.walk1}px; } .pxc.walk .strip { animation: pxc-walk .5s steps(1) infinite; }
    .pxc.run { --dy: ${DROP.walk1}px; } .pxc.run .strip { animation: pxc-walk .26s steps(1) infinite; }
    .pxc.sit { --dy: 0px; } .pxc.sit .strip { animation: pxc-sit 4.2s steps(1) infinite; }
    .pxc.groom { --dy: 0px; } .pxc.groom .strip { animation: pxc-groom .7s steps(1) infinite; }
    .pxc.loaf { --dy: 0px; } .pxc.loaf .strip { animation: pxc-loaf 6s steps(1) infinite; }
    .pxc.lie { --dy: ${DROP.lie1}px; } .pxc.lie .strip { animation: pxc-lie 3.2s steps(1) infinite; }
    ${kf("walk", [["0%", "walk1"], ["50%", "walk2"], ["100%", "walk2"]])}
    ${kf("sit", [["0%", "sit"], ["93%", "sit"], ["95%", "sitBlink"], ["98%", "sit"], ["100%", "sit"]])}
    ${kf("groom", [["0%", "groom1"], ["50%", "groom2"], ["100%", "groom2"]])}
    ${kf("loaf", [["0%", "loaf"], ["60%", "loaf"], ["63%", "loafBlink"], ["90%", "loaf"], ["100%", "loaf"]])}
    ${kf("lie", [["0%", "lie1"], ["50%", "lie2"], ["100%", "lie2"]])}
    .pxc b { position: absolute; top: -2px; font: 700 9px/1 system-ui, sans-serif; color: #9a948c; opacity: 0; display: none; will-change: transform, opacity; animation: pxc-z 3s linear infinite; }
    .pxc.lie b { display: block; }
    @keyframes pxc-z { 0% { transform: translate(0, 0); opacity: 0 } 25% { opacity: 1 } 100% { transform: translate(8px, -16px); opacity: 0 } }
    @media (prefers-color-scheme: dark) { .pxc .win { filter: drop-shadow(0 0 1px rgba(255,255,255,.7)); } }
  `;
  document.head.appendChild(css);

  const layer = document.createElement("div");
  layer.className = "pxc-layer";
  layer.setAttribute("aria-hidden", "true");       // 裝飾用，讀螢幕軟體略過
  const cat = document.createElement("div");
  cat.className = "pxc f-sit";
  cat.setAttribute("aria-hidden", "true");
  cat.innerHTML = '<span class="win"><i class="strip"></i></span><b style="left:30px">z</b><b style="left:36px;animation-delay:1.5s">z</b>';

  // ---- 座標 ----
  // 貓可能在兩個地方：圖層（跳躍、進出場時）或「站著的方框裡面」（站在方框上時，方框移動或滑鼠移過浮起來，貓跟著動，不會飄）
  // X、Y 是貓在目前所在元素裡的座標；方框範圍（x1、x2、y）一律用圖層座標，需要時用 off() 換算
  const rand = (a, b) => a + Math.random() * (b - a);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const vw = () => document.documentElement.clientWidth;
  let X = 0, Y = 0, left = false, cur = null, host = null, hostOff = { x: 0, y: 0 }, alive = false, lastChase = -1e9, lastW = vw();
  // 打斷：點貓、版面變了時 gen 加一，進行中的動作在下一個等待點丟出 ABORT 停下，改走新的流程
  let gen = 0, anim = null, jumping = false, curPose = "", pokes = 0, pokeT = 0;
  let stopped = false, timer = 0;                      // 讀者在頁首關掉小黑貓（window.PixelCat.off）
  try { stopped = localStorage.getItem("cat_pxc") === "0"; } catch (e) {}   // 之前關掉的，載入了也不出來（本機展示頁直接載入時用得到）
  const ABORT = { abort: true };
  let mouse = null;
  if (CAN_CHASE) addEventListener("pointermove", (e) => { mouse = { x: e.pageX, y: e.pageY, t: performance.now() }; }, { passive: true });

  function origin() { const r = layer.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY }; }
  /** 目前所在元素的左上角（內容區），換成圖層座標 */
  function off() {
    if (!host) return { x: 0, y: 0 };
    const r = host.getBoundingClientRect(), o = origin();
    return { x: r.left + scrollX - o.x + host.clientLeft, y: r.top + scrollY - o.y + host.clientTop };
  }
  function pose(p) { curPose = p; cat.className = "pxc " + p + (left ? " left" : ""); }
  function face(dx) { if (Math.abs(dx) > 1) left = dx < 0; }
  function place(x, y) { X = x; Y = y; cat.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; }
  /** 等一下；等的時候被打斷就停 */
  async function nap(ms) { const g = gen; await sleep(ms); if (g !== gen) throw ABORT; }
  async function move(points, ms) {
    const g = gen;
    const a = cat.animate(points.map(([x, y]) => ({ transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)` })), { duration: ms, easing: "linear", fill: "forwards" });
    anim = a;
    try { await a.finished; } catch (e) { throw ABORT; }   // 被 freeze() 取消
    if (g !== gen) throw ABORT;
    anim = null;
    const [x, y] = points[points.length - 1];
    place(x, y);
    a.cancel();
  }
  /** 停在現在看得到的位置（走路、跳到一半也一樣），進行中的動作全部作廢 */
  function freeze() {
    const t = getComputedStyle(cat).transform;
    const m = t && t !== "none" ? new DOMMatrix(t) : { e: X, f: Y };
    gen++;
    if (anim) { const a = anim; anim = null; a.cancel(); }
    jumping = false;
    place(m.e, m.f);
  }
  /** 元素（含祖先）被 CSS zoom 放大的倍數 */
  function zoomOf(el) {
    let z = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) z *= parseFloat(getComputedStyle(n).zoom) || 1;
    return z;
  }
  /** 站上方框：把貓放進方框裡（方框是 overflow: visible、沒有被放大才行，不然貓會被切掉或位置跑掉，就留在圖層） */
  function attach(p) {
    const el = p.el, cs = getComputedStyle(el);
    if ([cs.overflow, cs.overflowX, cs.overflowY].some((v) => v && v !== "visible")) return;
    if (Math.abs(zoomOf(el) - 1) > 0.01) return;
    const lx = X, ly = Y;                              // 目前是圖層座標
    if (cs.position === "static") { el.style.position = "relative"; el.dataset.pxcPos = "1"; }
    host = el;
    hostOff = off();
    el.appendChild(cat);
    place(lx - hostOff.x, ly - hostOff.y);
  }
  function releaseHost() {
    if (host && host.dataset.pxcPos) { host.style.position = ""; delete host.dataset.pxcPos; }
    host = null;
  }
  /** 離開方框：放回圖層，座標換回圖層座標 */
  function detach() {
    if (!host) return;
    const o = off();
    const x = X + o.x, y = Y + o.y;
    releaseHost();
    layer.appendChild(cat);
    place(x, y);
  }

  /** 畫面上看得到上緣的方框（圖層座標）；x1、x2 是貓左上角可以站的範圍，y 是站上去時貓的上緣 */
  function platforms() {
    const o = origin(), out = [], vh = innerHeight;
    for (const el of document.querySelectorAll(PLATFORMS)) {
      if (el.closest(AVOID)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < W + 30 || r.height < 30 || r.top < 80 || r.top > vh - 30) continue;   // 80：避開黏在上方的頁首
      out.push({ el, x1: r.left + scrollX - o.x + 4, x2: r.right + scrollX - o.x - W - 4, y: r.top + scrollY - o.y - H });
    }
    return out;
  }
  /** 站著的方框重新量一次範圍（版面可能變了）；方框不見了就回傳 false */
  function resync() {
    if (!cur || !cur.el.isConnected) return false;
    const r = cur.el.getBoundingClientRect(), o = origin();
    cur.x1 = r.left + scrollX - o.x + 4; cur.x2 = r.right + scrollX - o.x - W - 4; cur.y = r.top + scrollY - o.y - H;
    return true;
  }
  function onScreen() { if (!cat.isConnected) return false; const r = cat.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }
  function layerPos() { const o = off(); return { x: X + o.x, y: Y + o.y }; }

  // ---- 動作 ----
  async function walkTo(xL, speed = 26, gait = "walk") {
    const o = off();
    const target = Math.min(Math.max(xL, cur.x1), cur.x2) - o.x;
    face(target - X); pose(gait);
    await move([[X, Y], [target, Y]], Math.max(160, (Math.abs(target - X) / speed) * 1000));
  }
  async function jumpTo(xL, yL, land) {
    detach();
    face(xL - X);
    pose("f-crouch"); await nap(280);
    const dx = xL - X, dy = yL - Y, h = Math.max(36, 24 + Math.abs(dx) * 0.22 + Math.max(0, -dy));
    const pts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([X + dx * t, Y + dy * t - h * 4 * t * (1 - t)]); }
    pose("f-jump");
    jumping = true;
    await move(pts, Math.min(1100, Math.max(460, 340 + Math.hypot(dx, dy) * 0.9)));
    jumping = false;
    if (land) { attach(land); pose("f-crouch"); await nap(200); }
  }
  async function hop() {
    const me_ = layerPos();
    const cands = platforms().filter((p) => p.el !== cur.el).map((p) => {
      const tx = Math.min(Math.max(me_.x, p.x1), p.x2);
      return { p, tx, dx: Math.abs(tx - me_.x), dy: p.y - me_.y };
    }).filter((c) => c.dx < 360 && c.dy > -220 && c.dy < 440);
    if (!cands.length) return walkTo(rand(cur.x1, cur.x2));
    const c = cands[Math.floor(Math.random() * cands.length)];
    const tx = Math.min(Math.max(c.tx + rand(-40, 40), c.p.x1), c.p.x2);
    await jumpTo(tx, c.p.y, c.p);
    cur = c.p;
  }
  async function rest(p, sec) { pose(p); await nap(sec * 1000); }
  /** 追滑鼠：游標在這個方框附近就跑過去、撲一下；在別的方框附近就跳過去 */
  async function chase() {
    lastChase = performance.now();
    const o = origin(), mx = mouse.x - o.x - W / 2, my = mouse.y - o.y, mp = layerPos();
    if (my > mp.y - 220 && my < mp.y + H + 40 && mx > cur.x1 - 60 && mx < cur.x2 + 60) {
      await walkTo(mx, 110, "run");
      const p = layerPos();
      await jumpTo(Math.min(Math.max(p.x + (left ? -26 : 26), cur.x1), cur.x2), cur.y, cur);   // 撲一下
      return rest("sit", rand(4, 7));
    }
    const near = platforms().filter((p) => p.el !== cur.el && Math.abs(p.y + H - my) < 120 && mx > p.x1 - 60 && mx < p.x2 + 60);
    if (near.length) { const p = near[0]; await jumpTo(Math.min(Math.max(mx, p.x1), p.x2), p.y, p); cur = p; return rest("sit", rand(4, 7)); }
    return walkTo(mx, 80, "run");
  }
  async function leapOut() {
    const p = layerPos(), o = origin();
    const dir = p.x + W / 2 > vw() / 2 ? 1 : -1;
    left = dir < 0;
    await jumpTo(p.x + dir * rand(110, 170), scrollY - o.y + innerHeight + 40, null);   // 落到畫面底下
  }
  /** 在方框上逛幾個動作 */
  async function roam(steps) {
    while (steps-- > 0) {
      if (!resync() || !onScreen()) break;
      const canChase = mouse && performance.now() - mouse.t < 4000 && performance.now() - lastChase > 20000;
      const r = Math.random();
      if (canChase && r < 0.2) await chase();
      else if (r < 0.3) { await walkTo(rand(cur.x1, cur.x2)); await rest("sit", rand(6, 10)); }
      else if (r < 0.45) { await hop(); await rest("sit", rand(4, 8)); }
      else if (r < 0.57) await rest("sit", rand(8, 14));
      else if (r < 0.69) await rest("groom", rand(4, 7));
      else if (r < 0.75) await rest("f-stretch", rand(1.8, 2.6));
      else if (r < 0.88) await rest("loaf", rand(12, 22));
      else await rest("lie", rand(15, 30));
    }
  }
  /** 跑一段流程；被打斷就安靜結束（打斷的那一方會接手），跑完才收尾、排下一次出場 */
  function run(flow) {
    const g = gen;
    flow().then(() => { if (g === gen) finish(); }, (e) => { if (e !== ABORT) throw e; });
  }
  /** 從現在的位置跳出畫面 */
  function goAway() { run(async () => { if (onScreen()) await leapOut(); }); }

  // ---- 一次出場 ----
  function visit() {
    layer.style.height = document.documentElement.scrollHeight + "px";
    document.body.appendChild(layer);                  // 先放上頁面再量方框（不然座標會差一個捲動距離）
    const ps = platforms();
    if (!ps.length) { layer.remove(); return later(15); }
    alive = true;
    gen++;
    watcher.observe(document.body, { childList: true, subtree: true });
    cur = ps[Math.floor(Math.random() * ps.length)];
    const fromLeft = (cur.x1 + cur.x2) / 2 - (scrollX - origin().x) < vw() / 2;
    left = !fromLeft;
    host = null;
    layer.appendChild(cat);
    place(fromLeft ? scrollX - origin().x - W - 8 : scrollX - origin().x + vw() + 8, cur.y + 60);
    run(async () => {
      await jumpTo(fromLeft ? cur.x1 + rand(0, 40) : cur.x2 - rand(0, 40), cur.y, cur);   // 從畫面旁邊跳上來
      await rest("sit", rand(3, 5));
      await roam(Math.floor(rand(2, 5)));
      if (onScreen()) await leapOut();
    });
  }
  function end() {
    alive = false;
    gen++;
    if (anim) { const a = anim; anim = null; a.cancel(); }
    jumping = false;
    watcher.disconnect();
    releaseHost();
    cat.remove(); layer.remove();
  }
  function finish() { end(); if (!stopped) later(rand(GAP_MIN, GAP_MAX)); }
  function later(sec) { clearTimeout(timer); timer = setTimeout(() => { if (!stopped) visit(); }, sec * 1000); }

  // ---- 打斷 ----
  /** 版面變了：從原地跳走 */
  function relayout() { if (!alive) return; freeze(); goAway(); }
  // 視窗「寬度」變了（含瀏覽器放大縮小）才算；手機捲動時網址列收起只改高度，不算
  addEventListener("resize", () => {
    const w = vw();
    if (w !== lastW) { lastW = w; relayout(); }
  }, { passive: true });
  // 頁首 A− A＋ 改字級
  new MutationObserver(relayout).observe(document.documentElement, { attributes: true, attributeFilter: ["data-fs"] });
  // 站的方框被拿掉（列表重畫），貓會跟著被拿掉：放回圖層原來的位置，再跳走
  const watcher = new MutationObserver(() => {
    if (!alive || !host || host.isConnected) return;
    const x = X + hostOff.x, y = Y + hostOff.y;
    gen++;
    if (anim) { const a = anim; anim = null; a.cancel(); }
    jumping = false;
    host = null;
    layer.appendChild(cat);
    place(x, y);
    goAway();
  });
  // 點（摸）貓
  cat.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();          // 貓站在文章卡片（連結）上時，不要跟著點進去
    if (!alive || jumping) return;                    // 跳在半空中摸不到
    const now = performance.now();
    pokes = now - pokeT < 5000 ? pokes + 1 : 1;
    pokeT = now;
    const h = document.createElement("i");
    h.className = "heart";
    cat.appendChild(h);
    setTimeout(() => h.remove(), 1000);
    const sleepy = curPose === "loaf" || curPose === "lie";
    freeze();
    if (pokes >= 3 || !resync()) return goAway();     // 一直摸：跳走
    run(async () => {
      if (sleepy) { await rest("f-stretch", 1.6); }   // 香箱坐、睡覺時被摸：醒來伸懶腰
      else { const p = layerPos(); await jumpTo(p.x, cur.y, cur); }   // 嚇一跳：原地跳一下
      await rest("sit", rand(3, 5));
      await roam(Math.floor(rand(1, 3)));
      if (onScreen()) await leapOut();
    });
  });
  // 頁首的貓頭按鈕（theme.js）呼叫：關掉時在畫面上的貓從原地跳走，之後不再出來；打開後 2 秒出來
  window.PixelCat = {
    off() { stopped = true; clearTimeout(timer); if (alive) { freeze(); goAway(); } },
    on() { if (!stopped) return; stopped = false; if (!alive) later(2); },
  };
  later(FIRST);
})();
