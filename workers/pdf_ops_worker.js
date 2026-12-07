/* pdf-lib background operations. All PDF bytes stay inside this browser. */
'use strict';
importScripts('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js');
const PDFT = 'application/pdf';
function copyBuffer(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const copy = u.slice();
  return copy.buffer;
}
function parseRanges(text, pageCount) {
  return String(text || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error('頁碼格式錯誤：' + s);
    const a = +m[1], b = +(m[2] || m[1]);
    if (a < 1 || b > pageCount || a > b) throw new Error(`頁碼超出範圍（共 ${pageCount} 頁）：${s}`);
    return { tag: a === b ? 'p' + a : `p${a}-${b}`, idx: Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i) };
  });
}
async function loadFile(file) {
  try { return await PDFLib.PDFDocument.load(await file.arrayBuffer()); }
  catch (e) { throw new Error(file.name + ' 無法讀取（可能已加密，請先解鎖）：' + (e.message || e)); }
}
self.onmessage = async event => {
  const m = event.data || {};
  try {
    if (m.mode === 'merge') {
      const out = await PDFLib.PDFDocument.create();
      for (let i = 0; i < m.files.length; i++) {
        self.postMessage({ type: 'progress', message: `背景合併 ${i + 1}/${m.files.length} 份 PDF…` });
        const doc = await loadFile(m.files[i]);
        const pages = await out.copyPages(doc, doc.getPageIndices());
        pages.forEach(p => out.addPage(p));
      }
      const buffer = copyBuffer(await out.save());
      self.postMessage({ type: 'done', buffer }, [buffer]);
    } else if (m.mode === 'split') {
      const src = await loadFile(m.file);
      const n = src.getPageCount();
      let groups;
      if (m.splitMode === 'each') groups = Array.from({ length: n }, (_, i) => ({ tag: 'p' + String(i + 1).padStart(String(n).length, '0'), idx: [i] }));
      else {
        groups = parseRanges(m.range, n);
        if (!groups.length) throw new Error('請輸入頁碼');
        if (m.splitMode === 'extract') groups = [{ tag: 'extract', idx: groups.flatMap(x => x.idx) }];
      }
      const output = [];
      for (let i = 0; i < groups.length; i++) {
        self.postMessage({ type: 'progress', message: `背景拆分 ${i + 1}/${groups.length} 個檔案…` });
        const doc = await PDFLib.PDFDocument.create();
        (await doc.copyPages(src, groups[i].idx)).forEach(p => doc.addPage(p));
        const buffer = copyBuffer(await doc.save());
        output.push({ tag: groups[i].tag, buffer });
      }
      const transfers = output.map(x => x.buffer);
      self.postMessage({ type: 'done', pageCount: n, files: output }, transfers);
    } else if (m.mode === 'compress') {
      const doc = await loadFile(m.file);
      const buffer = copyBuffer(await doc.save({ useObjectStreams: true }));
      self.postMessage({ type: 'done', buffer }, [buffer]);
    } else if (m.mode === 'watermark') {
      const doc = await loadFile(m.file), pages = doc.getPages(), N = pages.length;
      if (N > 200) throw new Error('目前最多處理 200 頁，請先拆分 PDF');
      const wm = m.watermark ? await doc.embedPng(m.watermark) : null;
      const pnImages = [];
      for (const b of (m.pageNumbers || [])) pnImages.push(await doc.embedPng(b));
      const op = Math.max(0, Math.min(1, Number(m.opacity) || 0.25));
      const ang = Number(m.angle) || 0, th = ang * Math.PI / 180;
      for (let k = 0; k < N; k++) {
        const q = pages[k], { width: W, height: H } = q.getSize();
        if (wm) {
          const w = m.watermarkSize.w, h = m.watermarkSize.h;
          const put = (cx, cy) => q.drawImage(wm, {
            x: cx - ((w / 2) * Math.cos(th) - (h / 2) * Math.sin(th)),
            y: cy - ((w / 2) * Math.sin(th) + (h / 2) * Math.cos(th)),
            width: w, height: h, opacity: op, rotate: PDFLib.degrees(ang)
          });
          if (m.layoutMode === 'one') put(W / 2, H / 2);
          else {
            const sx = Math.max(w, h) * 1.5, sy = sx * 0.8;
            for (let y = sy / 2, r = 0; y < H + sy / 2; y += sy, r++)
              for (let x = r % 2 ? 0 : sx / 2; x < W + sx; x += sx) put(x, y);
          }
        }
        if (pnImages[k]) {
          const t = m.pageNumberSizes[k], img = pnImages[k], pos = m.position, mg = 24;
          q.drawImage(img, { x: pos[1] === 'l' ? mg : pos[1] === 'r' ? W - mg - t.w : (W - t.w) / 2,
            y: pos[0] === 'b' ? mg : H - mg - t.h, width: t.w, height: t.h });
        }
        if ((k + 1) % 5 === 0 || k + 1 === N) self.postMessage({ type: 'progress', message: `背景套用浮水印／頁碼 ${k + 1}/${N} 頁…` });
      }
      const buffer = copyBuffer(await doc.save());
      self.postMessage({ type: 'done', buffer }, [buffer]);
    } else if (m.mode === 'pages') {
      const src = await loadFile(m.file);
      const out = await PDFLib.PDFDocument.create();
      const keep = (m.pages || []).filter(p => !p.del);
      for (let start = 0; start < keep.length; start += 50) {
        const part = keep.slice(start, start + 50);
        const copied = await out.copyPages(src, part.map(p => p.i));
        copied.forEach((p, j) => {
          const r = part[j].rot;
          if (r) p.setRotation(PDFLib.degrees((p.getRotation().angle + r) % 360));
          out.addPage(p);
        });
        self.postMessage({ type: 'progress', message: `背景整理頁面 ${Math.min(keep.length, start + part.length)}/${keep.length}…` });
      }
      const buffer = copyBuffer(await out.save());
      self.postMessage({ type: 'done', buffer, pageCount: keep.length }, [buffer]);
    } else throw new Error('不支援的 PDF 背景作業');
  } catch (e) {
    self.postMessage({ type: 'error', message: e && e.message ? e.message : String(e) });
  }
};
