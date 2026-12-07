/* 本機圖片背景運算：點色去背與批次縮放／編碼。完全離線於瀏覽器執行。 */

function removeMatchingPixels(w, h, d, px, py, tolerance, contiguous) {
  if (px < 0 || py < 0 || px >= w || py >= h) throw new Error('選取位置超出圖片範圍');
  const i0 = (py * w + px) * 4;
  const r = d[i0], g = d[i0 + 1], b = d[i0 + 2];
  const matches = i => d[i + 3] > 0 && Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) <= tolerance;
  let changed = 0;
  if (contiguous) {
    const seen = new Uint8Array(w * h);
    let stack = new Int32Array(Math.max(1, Math.min(w * h, 65536)));
    let top = 0;
    const push = v => {
      if (seen[v]) return;
      seen[v] = 1;
      if (top >= stack.length) {
        const next = new Int32Array(Math.min(w * h, Math.max(stack.length * 2, 1024)));
        next.set(stack); stack = next;
      }
      stack[top++] = v;
    };
    push(py * w + px);
    let work = 0;
    while (top) {
      const p = stack[--top], i = p * 4;
      if (!matches(i)) continue;
      d[i + 3] = 0; changed++;
      const x = p % w;
      if (x > 0) push(p - 1);
      if (x + 1 < w) push(p + 1);
      if (p >= w) push(p - w);
      if (p + w < w * h) push(p + w);
      if (++work % 500000 === 0) self.postMessage({ type: 'progress', progress: work / (w * h) });
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      if (matches(i)) { d[i + 3] = 0; changed++; }
      if (i && i % 4000000 === 0) self.postMessage({ type: 'progress', progress: i / d.length });
    }
  }
  return changed;
}

self.onmessage = async (event) => {
  const m = event.data || {};
  try {
    if (m.mode === 'wand') {
      const { width: w, height: h, buffer, px, py, tolerance, contiguous } = m;
      const d = new Uint8ClampedArray(buffer);
      const changed = removeMatchingPixels(w, h, d, px, py, tolerance, contiguous);
      self.postMessage({ type: 'done', mode: 'wand', buffer: d.buffer, changed }, [d.buffer]);
      return;
    }
    if (m.mode === 'wand-bitmap') {
      const bm = m.bitmap;
      if (!(bm instanceof ImageBitmap) || typeof OffscreenCanvas === 'undefined') throw new Error('瀏覽器不支援背景像素處理');
      const canvas = new OffscreenCanvas(bm.width, bm.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bm, 0, 0);
      const image = ctx.getImageData(0, 0, bm.width, bm.height);
      const changed = removeMatchingPixels(bm.width, bm.height, image.data, m.px, m.py, m.tolerance, m.contiguous);
      ctx.putImageData(image, 0, 0);
      const output = canvas.transferToImageBitmap();
      bm.close();
      self.postMessage({ type: 'done', mode: 'wand-bitmap', bitmap: output, changed }, [output]);
      return;
    }
    if (m.mode === 'convert') {
      const bm = m.bitmap;
      if (!(bm instanceof ImageBitmap) || typeof OffscreenCanvas === 'undefined') throw new Error('瀏覽器不支援背景圖片轉檔');
      const o = m.options || {};
      const mime = o.mime;
      let k = 1;
      if (o.resizeMode === 'long') k = o.resizeValue / Math.max(bm.width, bm.height);
      else if (o.resizeMode === 'w') k = o.resizeValue / bm.width;
      else if (o.resizeMode === 'h') k = o.resizeValue / bm.height;
      else if (o.resizeMode === 'p') k = o.resizeValue / 100;
      if (o.noUpscale && k > 1) k = 1;
      const rot = Number(o.rotation) || 0;
      const canvas = new OffscreenCanvas(1, 1);
      const ctx = canvas.getContext('2d');
      const q0 = Math.max(0.05, Math.min(1, Number(o.quality) || 0.9));
      const limit = Math.max(0, Number(o.limit) || 0);
      let blob = null, scale = 1;
      const draw = async (shrink) => {
        const dw = Math.max(1, Math.round(bm.width * k * shrink));
        const dh = Math.max(1, Math.round(bm.height * k * shrink));
        canvas.width = rot % 180 ? dh : dw;
        canvas.height = rot % 180 ? dw : dh;
        if (mime === 'image/jpeg') { ctx.fillStyle = o.background || '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(rot * Math.PI / 180);
        ctx.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bm, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
        return canvas.convertToBlob({ type: mime, quality: q0 });
      };
      blob = await draw(1);
      if (!blob) throw new Error('瀏覽器無法產生圖片資料');
      if (limit && blob.size > limit) {
        let fitted = false;
        for (let n = 0; n < 24; n++) {
          if (mime === 'image/png') {
            const candidate = await canvas.convertToBlob({ type: mime });
            if (candidate && candidate.size <= limit) { blob = candidate; fitted = true; break; }
          } else {
            let lo = 0.05, hi = q0, best = null;
            const lowBlob = await canvas.convertToBlob({ type: mime, quality: lo });
            if (lowBlob && lowBlob.size <= limit) best = lowBlob;
            for (let j = 0; j < 9; j++) {
              const quality = (lo + hi) / 2;
              const candidate = await canvas.convertToBlob({ type: mime, quality });
              if (candidate && candidate.size <= limit) { best = candidate; lo = quality; }
              else hi = quality;
            }
            if (best) { blob = best; fitted = true; break; }
          }
          if (canvas.width <= 1 && canvas.height <= 1) break;
          scale *= 0.8;
          blob = await draw(scale);
          if (!blob) break;
          if (blob.size <= limit) { fitted = true; break; }
        }
        if (!fitted) throw new Error(`降低畫質及解析度後仍無法達到 ${limit} bytes 上限；請提高上限或改用 JPG／WebP。`);
      }
      if (limit && blob.size > limit) throw new Error(`輸出檔仍超過大小限制（${blob.size} bytes）`);
      self.postMessage({ type: 'done', mode: 'convert', blob, width: canvas.width, height: canvas.height });
      bm.close();
      return;
    }
    throw new Error('未知的圖片背景工作類型');
  } catch (e) {
    try { if (m.bitmap && m.bitmap.close) m.bitmap.close(); } catch (_) {}
    self.postMessage({ type: 'error', message: e && e.message ? e.message : String(e) });
  }
};
