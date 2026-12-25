// 背景工作：貓臉位置與 48 個標點（CatFLW 編號）。輸入是主畫面縮好的像素，輸出是 0–1 的座標；不連外、不存任何東西
"use strict";
importScripts("litert.js");
const { loadLiteRt, loadAndCompile, Tensor } = self.LiteRtJs;
const base = new URL("./", self.location.href).href;
let models = null;

const ready = () => (models = models || (async () => {
  await loadLiteRt(base);
  const get = (f) => loadAndCompile(base + f, { accelerator: "wasm" });
  return { box: await get("cat_face_localizer.tflite"), points: await get("cat_face_landmarks_full.tflite") };
})().catch((e) => { models = null; throw e; }));

self.onmessage = async (ev) => {
  const { id, kind, data, size } = ev.data;
  try {
    const m = await ready();
    if (kind === "load") { self.postMessage({ id, ok: true }); return; }
    const input = new Tensor(data, [1, size, size, 3]);
    const res = await m[kind].run(input);
    const out = Float32Array.from(await res[0].data());
    input.delete();
    res.forEach((t) => t.delete());
    self.postMessage({ id, ok: true, out });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String((e && e.message) || e) });
  }
};
