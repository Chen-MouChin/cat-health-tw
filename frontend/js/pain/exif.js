// 照片上傳前在手機端去掉 EXIF 等中繼資料（可能含 GPS 位置、拍攝時間、機型）
// 兩道：canvas 重新編碼（順便轉正方向、縮小），再把 JPEG 的 APP1～APP15、註解段拿掉
// docs/security.md：「照片洩漏位置」；測試 tests/test_exif.js
(function (root) {
  "use strict";

  const SOI = 0xd8, EOI = 0xd9, SOS = 0xda, COM = 0xfe;
  const isApp = (m) => m >= 0xe0 && m <= 0xef;

  /**
   * JPEG 位元組 → 拿掉中繼資料段後的位元組（純函式，畫面與測試共用）
   * 保留 APP0（JFIF，只有解析度與縮圖格式）與影像本身需要的段；APP1（EXIF、XMP）到 APP15、COM 一律拿掉
   * 不是 JPEG 或結構壞掉時丟錯，不要回傳半套資料
   */
  function stripJpeg(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 4 || b[0] !== 0xff || b[1] !== SOI) throw new Error("不是 JPEG");
    const out = [b.subarray(0, 2)];
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) throw new Error("JPEG 結構不完整");
      let m = b[i + 1];
      while (m === 0xff) { i++; m = b[i + 1]; }   // 段之間可以有填充的 0xFF
      if (m === EOI) { out.push(b.subarray(i, i + 2)); break; }
      if (m === undefined || i + 3 >= b.length) throw new Error("JPEG 結構不完整");
      const len = (b[i + 2] << 8) | b[i + 3];
      if (len < 2 || i + 2 + len > b.length) throw new Error("JPEG 段長度不對");
      const end = i + 2 + len;
      if (m === SOS) { out.push(b.subarray(i)); break; }   // 掃描資料到檔尾都是影像本身
      if (!((isApp(m) && m !== 0xe0) || m === COM)) out.push(b.subarray(i, end));
      i = end;
    }
    const total = out.reduce((s, x) => s + x.length, 0);
    const res = new Uint8Array(total);
    let p = 0;
    for (const x of out) { res.set(x, p); p += x.length; }
    return res;
  }

  /** 檔案裡還有沒有 EXIF（APP1 開頭是 "Exif\0\0"）或 XMP */
  function hasMetadata(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] !== 0xff || b[1] !== SOI) return false;
    let i = 2;
    while (i + 3 < b.length && b[i] === 0xff) {
      const m = b[i + 1];
      if (m === SOS || m === EOI) break;
      const len = (b[i + 2] << 8) | b[i + 3];
      if ((isApp(m) && m !== 0xe0) || m === COM) return true;
      i += 2 + len;
    }
    return false;
  }

  /**
   * 瀏覽器：使用者選的照片 → 去掉中繼資料的 JPEG Blob
   * 先依 EXIF 方向轉正（不然拿掉 EXIF 後照片會躺著），長邊縮到 maxSide，再重新編碼
   */
  async function cleanPhoto(file, opts = {}) {
    const maxSide = opts.maxSide || 2000, quality = opts.quality || 0.9;
    let src, w, h;
    if (typeof createImageBitmap === "function") {
      src = await createImageBitmap(file, { imageOrientation: "from-image" });
      w = src.width; h = src.height;
    } else {
      src = await new Promise((ok, fail) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => { URL.revokeObjectURL(url); ok(img); };
        img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("照片讀不出來")); };
        img.src = url;
      });
      w = src.naturalWidth; h = src.naturalHeight;
    }
    const k = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    if (src.close) src.close();
    const blob = await new Promise((ok, fail) => canvas.toBlob((x) => (x ? ok(x) : fail(new Error("照片轉檔失敗"))), "image/jpeg", quality));
    // canvas 輸出本來就沒有 EXIF；再過一次，萬一哪個瀏覽器帶了中繼資料也會拿掉
    const clean = stripJpeg(new Uint8Array(await blob.arrayBuffer()));
    return new Blob([clean], { type: "image/jpeg" });
  }

  const Exif = { stripJpeg, hasMetadata, cleanPhoto };
  if (typeof module !== "undefined" && module.exports) module.exports = Exif;
  else root.Exif = Exif;
})(typeof globalThis !== "undefined" ? globalThis : this);
