// pdf.js 以 ESM 非同步載入；使用前先等它就緒（最多等 15 秒）
      window.ensurePdfJs = () =>
        window.pdfjsLib
          ? Promise.resolve(window.pdfjsLib)
          : new Promise((res, rej) => {
              const t = setTimeout(() => rej(new Error('PDF.js 元件載入失敗，請確認網路連線後重新整理')), 15000);
              window.addEventListener('pdfjs-ready', () => { clearTimeout(t); res(window.pdfjsLib); }, { once: true });
            });
      // Optional heavy libraries are fetched only when their feature is used.
      function loadOptionalScript(src, globalName) {
        const SRI = {
          [TESSERACT_URL]: 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
          [JSPDF_URL]: 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk',
        };
        return Tools.loadScript(src, { global: globalName, integrity: SRI[src] });
      }
      const TESSERACT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js';
      const JSPDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'bmp', 'gif', 'webp', 'tif', 'tiff'];
      let pendingFiles = []; // {name, blob}
      const MAX_ZIP_IMAGES = 250;
      const MAX_ZIP_BYTES = 128 * 1024 * 1024;
      const MAX_PENDING_BYTES = 128 * 1024 * 1024;
      // 上限只計算使用者加入的圖片，PDF 展開後的頁面圖不計入
      const imageItems = () => pendingFiles.filter(x => !x.isPdfPage);
      const imageBytes = () => imageItems().reduce((sum, x) => sum + x.blob.size, 0);
      let resultBlob = null;
      let resultFilename = '';


      const fileInput = document.getElementById('fileInput');
      const dropZone = document.getElementById('dropZone');
      const fileListEl = document.getElementById('fileList');
      const startBtn = document.getElementById('startBtn');

      function isImageName(name) {
        const ext = name.split('.').pop().toLowerCase();
        return IMAGE_EXT.includes(ext);
      }

      // Renders one PDF page to a PNG blob (this is also what gets used as the
      // "preserved image" for that page in zip/HTML output).
      async function renderPdfPageToBlob(page, scale) {
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;
        return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png'));
      }

      // Extracts the native text layer of a PDF page (if any), using Y-position
      // jumps between text items as a simple line-break heuristic.
      async function extractPdfPageText(page) {
        const textContent = await page.getTextContent();
        let lastY = null;
        let text = '';
        for (const item of textContent.items) {
          const y = item.transform[5];
          if (lastY !== null && Math.abs(y - lastY) > 2) {
            text += '\n';
          } else if (text && !text.endsWith('\n')) {
            text += ' ';
          }
          text += item.str;
          lastY = y;
        }
        return text.trim();
      }

      // ---------- 解析進度（PDF 逐頁顯示）----------
      let parsing = false;
      let cancelParse = false;
      const MAX_PDF_PAGES_WARN = 200;
      const parseArea = $('parseArea');
      const parseFill = $('parseFill');
      const parseText = $('parseText');
      const parseCancel = $('parseCancel');
      parseCancel.addEventListener('click', () => {
        cancelParse = true;
        parseCancel.disabled = true;
        parseText.textContent = '正在取消...';
      });
      function setParseProgress(text, done, total) {
        parseText.textContent = text;
        parseFill.style.width = (total ? Math.round((done / total) * 100) : 0) + '%';
      }
      const yieldToBrowser = () => new Promise(r => setTimeout(r));

      // Expands one PDF file into one pendingFiles entry per page. Each page is
      // added (and shown in the list) as soon as it is parsed, so the user sees
      // progress instead of waiting for the whole file. Pages with a real text
      // layer get pdfText set (OCR is skipped for them); scanned pages are left
      // for the normal OCR pipeline.
      async function expandPdf(file, prefix) {
        const buf = await file.arrayBuffer();
        await ensurePdfJs(); const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        try {
          const total = pdf.numPages;
          if (
            total > MAX_PDF_PAGES_WARN &&
            !confirm(`${file.name} 共 ${total} 頁。每頁都會轉成圖片並佔用記憶體，頁數很多時瀏覽器可能變慢或當機（手機尤其明顯）。\n\n要繼續解析嗎？`)
          ) {
            return;
          }
          const baseName = file.name.replace(/\.pdf$/i, '');
          for (let p = 1; p <= total; p++) {
            if (cancelParse) return;
            setParseProgress(`正在解析 ${file.name}：第 ${p} / ${total} 頁${prefix}`, p - 1, total);
            const page = await pdf.getPage(p);
            const blob = await renderPdfPageToBlob(page, 2);
            const extracted = await extractPdfPageText(page);
            page.cleanup();
            const hasText = extracted.replace(/\s/g, '').length > 3;
            addPendingEntry({
              name: `${baseName}_p${String(p).padStart(2, '0')}.png`,
              blob,
              pdfText: hasText ? extracted : null,
              isPdfPage: true,
            });
            setParseProgress(`已解析 ${file.name}：${p} / ${total} 頁${prefix}`, p, total);
            await yieldToBrowser();
          }
        } finally {
          await pdf.destroy();
        }
      }

      async function handleFiles(fileArray) {
        if (parsing) {
          alert('正在解析檔案，請等目前的解析完成（或按「取消解析」）後再加入檔案。');
          return;
        }
        parsing = true;
        cancelParse = false;
        parseCancel.disabled = false;
        parseArea.style.display = 'block';
        parseFill.style.width = '0%';
        startBtn.disabled = true;
        try {
          for (let n = 0; n < fileArray.length; n++) {
            if (cancelParse) break;
            const f = fileArray[n];
            const prefix = fileArray.length > 1 ? `（檔案 ${n + 1}/${fileArray.length}）` : '';
            const lowerName = f.name.toLowerCase();
            if (lowerName.endsWith('.pdf') || f.type === 'application/pdf') {
              const before = pendingFiles.length;
              try {
                await expandPdf(f, prefix);
                if (cancelParse) {
                  pendingFiles.splice(before); // 取消時不保留只解析到一半的 PDF
                  renderFileList();
                }
              } catch (e) {
                pendingFiles.splice(before);
                renderFileList();
                alert('無法解析 PDF ' + f.name + '：' + e.message);
              }
            } else if (lowerName.endsWith('.zip')) {
              if (f.size > MAX_ZIP_BYTES) {
                alert('單一 ZIP 壓縮檔不可超過 128 MB，請先分割或縮小檔案。');
                continue;
              }
              setParseProgress(`正在解壓縮 ${f.name}...${prefix}`, 0, 0);
              const beforeZip = pendingFiles.length;
              const beforeCount = imageItems().length;
              const beforeBytes = imageBytes();
              const added = [];
              try {
                const zip = await JSZip.loadAsync(f);
                let zipCount = 0,
                  zipBytes = 0;
                for (const relPath in zip.files) {
                  const entry = zip.files[relPath];
                  if (entry.dir || !isImageName(relPath)) continue;
                  if (beforeCount + ++zipCount > MAX_ZIP_IMAGES) throw new Error(`ZIP 圖片數量超過 ${MAX_ZIP_IMAGES} 張上限`);
                  const expected = Number(entry._data && entry._data.uncompressedSize) || 0;
                  if (expected && (expected > MAX_ZIP_BYTES || beforeBytes + zipBytes + expected > MAX_PENDING_BYTES))
                    throw new Error('單一 ZIP 或待處理圖片解壓後超過 128 MB 上限');
                  const blob = await entry.async('blob');
                  zipBytes += blob.size;
                  if (blob.size > MAX_ZIP_BYTES || beforeBytes + zipBytes > MAX_PENDING_BYTES)
                    throw new Error('單一 ZIP 或待處理圖片總大小超過 128 MB 上限');
                  // 保留相對路徑，避免不同資料夾的同名圖檔輸出時互相覆蓋。
                  added.push({ name: relPath, blob });
                  setParseProgress(`正在解壓縮 ${f.name}：已取出 ${added.length} 張圖片${prefix}`, 0, 0);
                }
                added.forEach(addPendingEntry);
              } catch (e) {
                pendingFiles.splice(beforeZip);
                renderFileList();
                alert('無法完整解壓縮 ' + f.name + '：' + e.message + '\n如 ZIP 含大量／超大圖片，請分批處理。');
              }
            } else if (f.type.startsWith('image/') || isImageName(f.name)) {
              if (imageItems().length >= MAX_ZIP_IMAGES || imageBytes() + f.size > MAX_PENDING_BYTES) {
                alert('待處理圖片數量上限為 250 張、總大小上限為 128 MB，請分批處理。');
                continue;
              }
              addPendingEntry({ name: f.name, blob: f });
            }
          }
        } finally {
          parsing = false;
          parseArea.style.display = 'none';
          renderFileList();
        }
      }

      // ---------- 檔案清單（可逐筆新增，不必整份重畫）----------
      function fileRowHtml(f) {
        return `<div class="file-row"><span>${esc(f.name)}</span></div>`;
      }
      function ensureFileListDom() {
        if (!document.getElementById('fileRows')) {
          fileListEl.innerHTML = '<div id="fileSummary"></div><div id="fileRows"></div>';
        }
      }
      function updateFileSummary() {
        ensureFileListDom();
        document.getElementById('fileSummary').innerHTML =
          `已加入 ${pendingFiles.length} 項（PDF 頁面 ${pendingFiles.length - imageItems().length}、圖片 ${imageItems().length}）　<span class="clear-link" id="clearLink">清除全部</span>`;
        document.getElementById('clearLink').addEventListener('click', () => {
          if (parsing) return;
          pendingFiles = [];
          renderFileList();
        });
      }
      function addPendingEntry(f) {
        pendingFiles.push(f);
        updateFileSummary();
        document.getElementById('fileRows').insertAdjacentHTML('beforeend', fileRowHtml(f));
        fileListEl.scrollTop = fileListEl.scrollHeight;
      }
      function renderFileList() {
        if (!pendingFiles.length) {
          fileListEl.innerHTML = '';
          startBtn.disabled = true;
          return;
        }
        updateFileSummary();
        document.getElementById('fileRows').innerHTML = pendingFiles.map(fileRowHtml).join('');
        startBtn.disabled = parsing;
      }

      fileInput.addEventListener('change', e => {
        handleFiles(Array.from(e.target.files));
        fileInput.value = '';
      });

      Tools.dropzone(dropZone, fileInput);
      dropZone.addEventListener('click', e => {
        if (e.target !== fileInput) fileInput.click();
      });

      const whitelistInput = document.getElementById('whitelistInput');
      document.getElementById('presetCode').addEventListener('click', () => {
        whitelistInput.value = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_.:-/ ';
      });
      document.getElementById('presetNumber').addEventListener('click', () => {
        whitelistInput.value = '0123456789.-';
      });
      document.getElementById('presetDatetime').addEventListener('click', () => {
        whitelistInput.value = '0123456789-: ';
      });
      document.getElementById('presetClear').addEventListener('click', () => {
        whitelistInput.value = '';
      });

      function loadImageEl(blob) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          const url = URL.createObjectURL(blob);
          img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
          img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('圖片解碼失敗')); };
          img.src = url;
        });
      }

      // Upscale (bicubic-like via canvas) and optionally grayscale + boost contrast.
      // This helps a lot with small/low-res screenshots (e.g. dense tables).
      // maxSourceDim (if set) first shrinks oversized photos (e.g. 4000x3000 phone
      // shots) down to a sane working size before the upscale factor is applied —
      // this is purely a speed optimization and barely affects accuracy, since
      // OCR gains nothing from resolution far beyond what's needed to read text.
      async function preprocessImage(blob, scale, grayscale, maxSourceDim) {
        const img = await loadImageEl(blob);
        const longest = Math.max(img.width, img.height);
        const preScale = maxSourceDim && longest > maxSourceDim ? maxSourceDim / longest : 1;
        const finalScale = preScale * scale;
        if (finalScale === 1 && !grayscale) return blob;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * finalScale);
        canvas.height = Math.round(img.height * finalScale);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (grayscale) {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imageData.data;
          for (let i = 0; i < d.length; i += 4) {
            const avg = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            let v = (avg - 128) * 1.35 + 128; // contrast stretch
            v = Math.max(0, Math.min(255, v));
            d[i] = d[i + 1] = d[i + 2] = v;
          }
          ctx.putImageData(imageData, 0, 0);
        }
        return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png'));
      }

      // ---------- 表格版面還原（偵測框線 → 儲存格 → 依座標歸位文字）----------
      const CJK = '\\u3000-\\u303f\\u3400-\\u9fff\\uff00-\\uffef';
      const CJK_RE = new RegExp('[' + CJK + ']');
      // 中文字之間 / 中文與數字、標點之間的空白多半是 OCR 誤判，一律移除
      function cleanCjk(s) {
        s = s.replace(/\s+/g, ' ').trim();
        if (!CJK_RE.test(s)) return s;
        return s
          .replace(new RegExp('\\s+(?=[' + CJK + '])|(?<=[' + CJK + '])\\s+', 'g'), '')
          .replace(/([(（\[])\s+/g, '$1').replace(/\s+([)）\]])/g, '$1')
          .replace(/(\d)\s+(?=\d)/g, '$1');
      }
      function getWords(data) {
        let ws = data.words;
        if (!ws || !ws.length) {
          ws = [];
          (data.blocks || []).forEach(b => b.paragraphs.forEach(p => p.lines.forEach(l => l.words.forEach(w => ws.push(w)))));
        }
        return ws.filter(w => w.text && w.text.trim() && w.bbox).map(w => ({ s: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 }));
      }
      // 將一組字依「垂直中心」分行，再由左到右串成文字
      function wordsToLines(ws) {
        ws = ws.slice().sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));
        const lines = [];
        ws.forEach(w => {
          const cy = (w.y0 + w.y1) / 2, h = w.y1 - w.y0;
          const L = lines.find(l => Math.abs(l.cy - cy) < Math.max(l.h, h) * 0.6);
          if (L) { L.ws.push(w); L.cy = (L.cy * (L.ws.length - 1) + cy) / L.ws.length; L.h = Math.max(L.h, h); }
          else lines.push({ ws: [w], cy, h });
        });
        return lines.map(l => ({ y: l.cy, s: cleanCjk(l.ws.sort((a, b) => a.x0 - b.x0).map(w => w.s).join(' ')) })).filter(l => l.s);
      }
      // 找出水平 / 垂直的連續深色線段（框線）
      // 一次列優先掃描同時取得水平與垂直線段（舊版垂直掃描是跨列跳著讀記憶體，在大圖上非常慢，
      // 而且整段在主執行緒執行，會讓所有 OCR 引擎一起等待）。
      function findAllSegments(d, W, H) {
        const minH = Math.max(30, W * 0.04), minV = Math.max(30, H * 0.03);
        const hSegs = [], vSegs = [];
        const vRun = new Int32Array(W), vStart = new Int32Array(W);
        for (let y = 0; y <= H; y++) {
          let run = 0, start = 0;
          const base = y * W;
          for (let x = 0; x <= W; x++) {
            const dark = y < H && x < W && d[(base + x) * 4] < 140;
            if (dark) { if (!run) start = x; run++; }
            else { if (run >= minH) hSegs.push({ p: y, s: start, e: x - 1 }); run = 0; }
            if (x < W) {
              if (dark) { if (!vRun[x]) vStart[x] = y; vRun[x]++; }
              else if (vRun[x]) { if (vRun[x] >= minV) vSegs.push({ p: x, s: vStart[x], e: y - 1 }); vRun[x] = 0; }
            }
          }
        }
        vSegs.sort((a, b) => a.p - b.p || a.s - b.s);
        return { h: mergeSegs(hSegs), v: mergeSegs(vSegs) };
      }
      // 合併相鄰（粗線）且重疊的線段
      function mergeSegs(segs) {
        const out = [];
        segs.forEach(g => {
          let m = null;
          for (let k = out.length - 1; k >= 0; k--) {
            const o = out[k];
            if (g.p - o.p2 > 2) { if (g.p - o.p2 > 6) break; continue; }
            if (g.s <= o.e + 4 && g.e >= o.s - 4) { m = o; break; }
          }
          if (m) { m.p2 = g.p; m.s = Math.min(m.s, g.s); m.e = Math.max(m.e, g.e); }
          else out.push({ p: g.p, p2: g.p, s: g.s, e: g.e });
        });
        return out.map(o => ({ p: (o.p + o.p2) / 2, s: o.s, e: o.e }));
      }
      function clusterPos(arr) {
        arr = arr.slice().sort((a, b) => a - b);
        const out = [];
        arr.forEach(v => { const l = out[out.length - 1]; if (l && v - l.max <= 8) { l.sum += v; l.n++; l.max = v; } else out.push({ sum: v, n: 1, max: v }); });
        return out.map(o => o.sum / o.n);
      }
      function detectTables(cv) {
        const W = cv.width, H = cv.height;
        const d = cv.getContext('2d').getImageData(0, 0, W, H).data;
        const seg = findAllSegments(d, W, H);
        const hs = seg.h.map(g => ({ y: g.p, x0: g.s, x1: g.e }));
        const vs = seg.v.map(g => ({ x: g.p, y0: g.s, y1: g.e }));
        const T = 6, parent = [...hs, ...vs].map((_, i) => i);
        const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
        hs.forEach((h, i) => vs.forEach((v, j) => {
          if (v.x >= h.x0 - T && v.x <= h.x1 + T && h.y >= v.y0 - T && h.y <= v.y1 + T) parent[find(i)] = find(hs.length + j);
        }));
        const groups = {};
        hs.forEach((h, i) => (groups[find(i)] = groups[find(i)] || { h: [], v: [] }).h.push(h));
        vs.forEach((v, j) => (groups[find(hs.length + j)] = groups[find(hs.length + j)] || { h: [], v: [] }).v.push(v));
        const tables = [];
        Object.values(groups).forEach(g => {
          const ys = clusterPos(g.h.map(h => h.y)), xs = clusterPos(g.v.map(v => v.x));
          if (ys.length < 2 || xs.length < 2) return;
          const nr = ys.length - 1, nc = xs.length - 1;
          const hasV = (c, r) => c <= 0 || c >= nc || g.v.some(v => Math.abs(v.x - xs[c]) <= 8 && v.y0 <= ys[r] + 8 && v.y1 >= ys[r + 1] - 8);
          const hasH = (r, c) => r <= 0 || r >= nr || g.h.some(h => Math.abs(h.y - ys[r]) <= 8 && h.x0 <= xs[c] + 8 && h.x1 >= xs[c + 1] - 8);
          const seen = Array.from({ length: nr }, () => Array(nc).fill(false));
          const cells = [];
          for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
            if (seen[r][c]) continue;
            let ce = c; while (ce + 1 < nc && !hasV(ce + 1, r)) ce++;
            let re = r; while (re + 1 < nr && Array.from({ length: ce - c + 1 }, (_, k) => c + k).every(cc => !hasH(re + 1, cc))) re++;
            for (let a = r; a <= re; a++) for (let b = c; b <= ce; b++) seen[a][b] = true;
            cells.push({ r, c, rs: re - r + 1, cs: ce - c + 1, x0: xs[c], x1: xs[ce + 1], y0: ys[r], y1: ys[re + 1], ws: [] });
          }
          tables.push({ x0: xs[0], x1: xs[nc], y0: ys[0], y1: ys[nr], nr, nc, cells });
        });
        return tables;
      }
      // 回傳 blocks：[{t:'p', s}] 或 [{t:'tb', nr, nc, cells:[{r,c,rs,cs,s}]}]，依由上到下排序
      function layoutBlocks(cv, words, fallbackText) {
        const tables = words.length ? detectTables(cv) : [];
        const outside = [];
        words.forEach(w => {
          const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2;
          const t = tables.find(t => cx >= t.x0 - 4 && cx <= t.x1 + 4 && cy >= t.y0 - 4 && cy <= t.y1 + 4);
          const cell = t && t.cells.find(c => cx >= c.x0 && cx <= c.x1 && cy >= c.y0 && cy <= c.y1);
          (cell ? cell.ws : outside).push(w);
        });
        if (!tables.length) {
          const txt = (fallbackText || '').split('\n').map(cleanCjk).join('\n').replace(/\n{3,}/g, '\n\n').trim();
          return txt ? [{ t: 'p', s: txt }] : [];
        }
        const items = wordsToLines(outside).map(l => ({ y: l.y, line: l.s }));
        tables.forEach(t => {
          t.cells.forEach(c => { c.s = wordsToLines(c.ws).map(l => l.s).join(' '); c.s = cleanCjk(c.s); });
          items.push({ y: t.y0, tb: { t: 'tb', nr: t.nr, nc: t.nc, cells: t.cells.map(c => ({ r: c.r, c: c.c, rs: c.rs, cs: c.cs, s: c.s })) } });
        });
        items.sort((a, b) => a.y - b.y);
        const blocks = [];
        items.forEach(it => {
          if (it.tb) return blocks.push(it.tb);
          const last = blocks[blocks.length - 1];
          if (last && last.t === 'p') last.s += '\n' + it.line; else blocks.push({ t: 'p', s: it.line });
        });
        return blocks;
      }
      function tbGrid(b) {
        const g = Array.from({ length: b.nr }, () => Array(b.nc).fill(''));
        b.cells.forEach(c => (g[c.r][c.c] = c.s));
        return g;
      }
      function blocksToText(blocks) {
        return blocks.map(b => (b.t === 'p' ? b.s : tbGrid(b).map(row => row.join(' | ')).join('\n'))).join('\n\n');
      }
      function blocksToMd(blocks, render) {
        return blocks.map(b => {
          if (b.t === 'p') return render(b.s);
          const g = tbGrid(b).map(row => row.map(s => s.replace(/\|/g, '\\|')));
          const line = row => '| ' + row.join(' | ') + ' |';
          return [line(g[0]), line(g[0].map(() => '---')), ...g.slice(1).map(line)].join('\n');
        }).join('\n\n');
      }
      function blocksToHtml(blocks) {
        return blocks.map(b => {
          if (b.t === 'p') return `<pre>${esc(b.s)}</pre>`;
          const rows = Array.from({ length: b.nr }, (_, r) => b.cells.filter(c => c.r === r).sort((x, y) => x.c - y.c)
            .map(c => `<td${c.rs > 1 ? ` rowspan="${c.rs}"` : ''}${c.cs > 1 ? ` colspan="${c.cs}"` : ''}>${esc(c.s)}</td>`).join(''));
          return `<table>${rows.map(r => `<tr>${r}</tr>`).join('')}</table>`;
        }).join('');
      }
      // 與 preprocessImage 相同，但回傳 canvas（版面分析需要像素）
      // maxLong：放大後的「最終」長邊上限（px）。舊版是先縮小再放大，等於白做工；
      // 現在直接算出最終倍率並一次縮放到位，只做一次 drawImage。
      async function preprocessCanvas(blob, scale, grayscale, maxLong) {
        let img;
        try { img = await createImageBitmap(blob); } catch (e) { img = await loadImageEl(blob); }
        const longest = Math.max(img.width, img.height);
        let f = scale;
        if (maxLong && longest * f > maxLong) f = maxLong / longest;
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * f)); cv.height = Math.max(1, Math.round(img.height * f));
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        if (img.close) img.close();
        if (grayscale) {
          const id = ctx.getImageData(0, 0, cv.width, cv.height), d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            const v = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] - 128) * 1.35 + 128;
            d[i] = d[i + 1] = d[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
          }
          ctx.putImageData(id, 0, 0);
        }
        return cv;
      }

      function blobToDataURL(blob) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }

      // Builds a single self-contained HTML file with each result's image and
      // text shown together — this is the only output mode that keeps images.
      async function buildHtmlReport(results) {
        let textSections = '';
        results.forEach((r, idx) => {
          textSections += `<section><h2>文字 ${idx + 1}：${esc(r.name)}</h2>${r.blocks ? blocksToHtml(r.blocks) : `<pre>${esc(r.text)}</pre>`}</section>`;
        });

        let imageSections = '';
        for (let idx = 0; idx < results.length; idx++) {
          const r = results[idx];
          if (r.imageBlob) {
            const dataUrl = await blobToDataURL(r.imageBlob);
            imageSections += `<section><h2>圖片 ${idx + 1}：${esc(r.name)}</h2><img src="${dataUrl}" alt="${esc(r.name)}"></section>`;
          }
        }

        return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><title>OCR 辨識報告</title>
<style>
  body{font-family:"Noto Sans TC",-apple-system,"PingFang TC",sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#1f2328;line-height:1.6;}
  h1{border-bottom:2px solid #1f2328;padding-bottom:10px;}
  .group-title{font-size:19px;margin:40px 0 4px;padding-top:16px;border-top:2px solid #1f2328;}
  section{margin:24px 0;}
  h2{font-size:14px;color:#2563eb;font-family:"Courier New",monospace;}
  img{max-width:100%;border:1px solid #ddd;margin:12px 0;display:block;}
  pre{white-space:pre-wrap;word-break:break-word;background:#f6f7f9;border:1px solid #d0d7de;padding:14px;font-size:13px;}
  .meta{color:#6b7280;font-size:13px;}
</style></head><body>
<style>table{border-collapse:collapse;margin:8px 0}td{border:1px solid #999;padding:4px 10px;vertical-align:middle}</style><h1>OCR 辨識報告</h1>
<p class="meta">產生時間：${new Date().toLocaleString('zh-TW')}</p>
<h2 class="group-title">文字內容</h2>
${textSections}
<h2 class="group-title">頁面／圖片</h2>
${imageSections}
</body></html>`;
      }

      // ---------- Markdown 輸出 ----------
      function mdEscapeLine(line) {
        return line
          .replace(/([\\`*_\[\]<>|~])/g, '\\$1')
          .replace(/^(\s*)([#>+\-])/, '$1\\$2')
          .replace(/^(\s*)(\d+)([.)])/, '$1$2\\$3');
      }
      // 一般文字：跳脫特殊符號，並用「行尾兩個空白」保留原本的換行
      function mdText(text) {
        return text.replace(/\r/g, '').split('\n').map(mdEscapeLine).join('  \n');
      }
      // 程式碼區塊：原樣保留；圍欄長度依內容中的反引號自動加長
      function mdCode(text) {
        const runs = text.match(/`+/g) || [];
        const n = Math.max(3, ...runs.map(r => r.length + 1));
        const fence = '`'.repeat(n);
        return fence + '\n' + text.replace(/\r/g, '').trim() + '\n' + fence;
      }
      async function buildMarkdownZip(results, style) {
        const zip = new JSZip();
        const render = style === 'code' ? mdCode : mdText;
        const pad = Math.max(3, String(results.length).length);
        let md = `# OCR 辨識結果\n\n> 產生時間：${new Date().toLocaleString('zh-TW')}　·　共 ${results.length} 項\n`;
        results.forEach((r, idx) => {
          const no = String(idx + 1).padStart(pad, '0');
          md += `\n---\n\n## ${idx + 1}. ${mdEscapeLine(r.name)}\n\n`;
          if (r.imageBlob) {
            const m = r.name.match(/\.([a-z0-9]+)$/i);
            const ext = !r.isPdfPage && m && IMAGE_EXT.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : 'png';
            const base = r.name.replace(/\.[^.\/]+$/, '').split('/').pop();
            const safe = base.replace(/[\\\/:*?"<>|\s#%()\[\]]+/g, '_');
            const file = `${no}_${safe}.${ext}`;
            zip.file('images/' + file, r.imageBlob);
            md += `![${r.name.replace(/[\[\]]/g, '')}](images/${encodeURI(file)})\n\n`;
          }
          if (r.error) {
            md += `> ⚠️ 辨識失敗：${r.error}\n`;
            return;
          }
          const t = (r.ocrText || '').trim();
          md += t ? (r.blocks ? blocksToMd(r.blocks, render) : render(t)) + '\n' : '_（此項沒有辨識到文字）_\n';
        });
        zip.file('ocr_result.md', md);
        const blob = await zip.generateAsync({ type: 'blob' });
        return { blob, md };
      }
      document.querySelectorAll('input[name="outputMode"]').forEach(r =>
        r.addEventListener('change', () => {
          document.getElementById('mdOptions').style.display =
            document.querySelector('input[name="outputMode"]:checked').value === 'md' ? 'block' : 'none';
        })
      );

      startBtn.addEventListener('click', async () => {
        if (!pendingFiles.length) return;
        startBtn.disabled = true;

        const checkedLangs = Array.from(document.querySelectorAll('.langCheck:checked')).map(c => c.value);
        const lang = checkedLangs.length ? checkedLangs.join('+') : 'eng';
        const mode = document.querySelector('input[name="outputMode"]:checked').value;

        const progressArea = document.getElementById('progressArea');
        const progressBarFill = document.getElementById('progressBarFill');
        const progressText = document.getElementById('progressText');
        const statusList = document.getElementById('statusList');
        const resultArea = document.getElementById('resultArea');

        progressArea.style.display = 'block';
        resultArea.style.display = 'none';
        statusList.innerHTML = '';
        progressBarFill.style.width = '0%';

        const statusItems = pendingFiles.map(f => {
          const li = document.createElement('li');
          const label = document.createElement('div');
          label.className = 'status-label';
          label.textContent = f.name + '：等待中';
          const barBg = document.createElement('div');
          barBg.className = 'item-progress-bg';
          const barFill = document.createElement('div');
          barFill.className = 'item-progress-fill';
          barBg.appendChild(barFill);
          li.appendChild(label);
          li.appendChild(barBg);
          statusList.appendChild(li);
          return { label, fill: barFill };
        });
        function setItemLabel(idx, text) {
          statusItems[idx].label.textContent = text;
        }
        function setItemProgress(idx, pct, isError) {
          statusItems[idx].fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
          statusItems[idx].fill.classList.toggle('error', !!isError);
        }

        const psm = document.getElementById('psmSelect').value;
        const whitelist = whitelistInput.value.trim();
        const scale = Number(document.getElementById('scaleSelect').value);
        const grayscale = document.getElementById('grayscaleCheck').checked;
        const maxLong = document.getElementById('downscaleCheck').checked ? Number(document.getElementById('maxLongSelect').value) || 2800 : null;
        const t0 = performance.now();
        const useParallel = document.getElementById('parallelCheck').checked;

        let completedCount = 0;
        function markItemDone() {
          completedCount++;
          progressBarFill.style.width = Math.round((completedCount / pendingFiles.length) * 100) + '%';
          progressText.textContent = `已完成 ${completedCount}/${pendingFiles.length}`;
        }

        // itemOutcome[i] = { text, error } once that item's OCR (or PDF text
        // extraction) step is done. PDF pages with a text layer are resolved
        // immediately below; everything else goes through the OCR worker pool.
        const itemOutcome = new Array(pendingFiles.length).fill(null);

        pendingFiles.forEach((f, i) => {
          if (f.pdfText) {
            itemOutcome[i] = { text: f.pdfText, error: null };
            setItemLabel(i, f.name + '：PDF 文字層擷取完成（略過 OCR）');
            setItemProgress(i, 100);
            markItemDone();
          }
        });

        const ocrQueue = pendingFiles.map((f, i) => ({ f, i })).filter(x => !x.f.pdfText);

        if (ocrQueue.length) {
          const cpuCores = Math.max(1, Number(navigator.hardwareConcurrency) || 2);
          // deviceMemory is an approximate GiB hint (not supported by every browser).
          // Keep low-memory devices to one worker; never exceed four concurrent OCR engines.
          const memoryGiB = Number(navigator.deviceMemory) || 4;
          // deviceMemory 最大只會回報 8，所以 8 代表「8GB 以上」。每個引擎約吃 200～400MB。
          const memoryWorkers = memoryGiB <= 2 ? 1 : memoryGiB <= 4 ? 2 : memoryGiB <= 8 ? 5 : 6;
          const workerLimit = Math.min(6, Math.max(1, cpuCores - 1), memoryWorkers);
          const numWorkers = useParallel ? Math.max(1, Math.min(workerLimit, ocrQueue.length)) : 1;
          progressText.textContent =
            numWorkers > 1 ? `正在載入 OCR 引擎（${numWorkers} 個平行處理緒）...` : `正在載入 OCR 引擎與語言資料（${lang}）...`;

          let pool = [];
          try {
            await loadOptionalScript(TESSERACT_URL, 'Tesseract');
            const params = { tessedit_pageseg_mode: psm };
            if (whitelist) params.tessedit_char_whitelist = whitelist;
            // 平行建立所有引擎（舊版逐一等待，N 個引擎要排隊初始化 N 次）
            const created = await Promise.allSettled(
              Array.from({ length: numWorkers }, async () => {
                let currentIdx = -1;
                const worker = await Tesseract.createWorker(lang, 1, {
                  logger: m => {
                    if (m.status === 'recognizing text' && currentIdx >= 0) {
                      setItemProgress(currentIdx, Math.round(m.progress * 100));
                    }
                  },
                });
                const slot = { worker, setCurrent: idx => { currentIdx = idx; } };
                pool.push(slot);
                await worker.setParameters(params);
                return slot;
              })
            );
            const failed = created.find(r => r.status === 'rejected');
            if (failed) throw failed.reason;
          } catch (e) {
            await Promise.allSettled(pool.map(slot => slot.worker.terminate()));
            progressText.textContent = '引擎載入失敗：' + e.message + '（請確認網路連線）';
            startBtn.disabled = false;
            return;
          }

          let qPos = 0;
          async function workerLoop(slot) {
            while (qPos < ocrQueue.length) {
              const { f, i } = ocrQueue[qPos++];
              slot.setCurrent(i);
              setItemLabel(i, f.name + '：辨識中...');
              setItemProgress(i, 5);
              try {
                const cv = await preprocessCanvas(f.blob, scale, grayscale, maxLong);
                const procBlob = await new Promise(r => cv.toBlob(r, 'image/png'));
                // 只要 text 與 blocks；預設還會產生 hocr／tsv，對大頁面是額外的耗時
                const res = await slot.worker.recognize(procBlob, {}, { text: true, blocks: true, hocr: false, tsv: false });
                const blocks = layoutBlocks(cv, getWords(res.data), res.data.text);
                cv.width = cv.height = 0;
                itemOutcome[i] = { text: blocks.length ? blocksToText(blocks) : res.data.text, blocks, error: null };
                setItemProgress(i, 100);
              } catch (err) {
                itemOutcome[i] = { text: '', error: err.message };
                setItemProgress(i, 100, true);
              }
              slot.setCurrent(-1);
              markItemDone();
            }
          }
          try {
            await Promise.all(pool.map(workerLoop));
          } finally {
            await Promise.allSettled(pool.map(slot => slot.worker.terminate()));
          }
        }

        progressText.textContent = `辨識完成（耗時 ${((performance.now() - t0) / 1000).toFixed(1)} 秒）！正在產生輸出檔案...`;

        const results = [];
        for (let i = 0; i < pendingFiles.length; i++) {
          const f = pendingFiles[i];
          const outcome = itemOutcome[i];
          if (outcome.error) {
            setItemLabel(i, f.name + '：失敗（' + outcome.error + '）');
            results.push({ name: f.name, text: '[辨識失敗：' + outcome.error + ']', error: outcome.error, isPdfPage: !!f.isPdfPage, imageBlob: f.blob });
            continue;
          }
          setItemLabel(i, f.name + '：完成');
          results.push({ name: f.name, text: outcome.text, ocrText: outcome.text, blocks: outcome.blocks, isPdfPage: !!f.isPdfPage, imageBlob: f.blob });
        }

        if (mode === 'merged') {
          const merged = results.map(r => `===== ${r.name} =====\n${r.text.trim()}\n`).join('\n');
          resultBlob = new Blob([merged], { type: 'text/plain;charset=utf-8' });
          resultFilename = 'ocr_merged_result.txt';
          document.getElementById('previewText').textContent =
            merged.length > 3000 ? merged.slice(0, 3000) + '\n...(預覽截斷，請下載查看完整內容)' : merged;
        } else if (mode === 'md') {
          const out = await buildMarkdownZip(results, document.getElementById('mdTextStyle').value);
          resultBlob = out.blob;
          resultFilename = 'ocr_markdown.zip';
          document.getElementById('previewText').textContent =
            '已產生 Markdown 壓縮檔（ocr_result.md ＋ images/ 資料夾），請解壓縮後用 Markdown 編輯器開啟，圖片會自動對應。\n\n' +
            (out.md.length > 3000 ? out.md.slice(0, 3000) + '\n...(預覽截斷，請下載查看完整內容)' : out.md);
        } else if (mode === 'html') {
          const html = await buildHtmlReport(results);
          resultBlob = new Blob([html], { type: 'text/html;charset=utf-8' });
          resultFilename = 'ocr_report.html';
          document.getElementById('previewText').textContent = '已產生 HTML 報告（文字＋圖片同一份檔案），下載後用瀏覽器開啟即可查看。';
        } else {
          const zip = new JSZip();
          results.forEach(r => {
            const base = r.name.replace(/\.[^.]+$/, '');
            zip.file(base + '.txt', r.text);
            if (r.isPdfPage && r.imageBlob) zip.file('images/' + base + '.png', r.imageBlob);
          });
          resultBlob = await zip.generateAsync({ type: 'blob' });
          resultFilename = 'ocr_results.zip';
          document.getElementById('previewText').textContent = results
            .map(r => `【${r.name}】\n${r.text.slice(0, 200)}${r.text.length > 200 ? '...' : ''}`)
            .join('\n\n');
        }

        resultArea.style.display = 'block';
        startBtn.disabled = false;
      });

      document.getElementById('downloadBtn').addEventListener('click', () => {
        if (!resultBlob) return;
        Tools.download(resultBlob, resultFilename);
      });

      // ---------- PDF 工具：合併 / 拆分 / 壓縮 / 解鎖 ----------
      document.querySelectorAll('.tabs button').forEach(
        b =>
          (b.onclick = () => {
            document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
            document.querySelectorAll('.panel').forEach(q => q.classList.toggle('on', q.id === 'p-' + b.dataset.t));
          })
      );
      const fmt = n => Tools.fmt.size(n);
      const stem = f => f.name.replace(/\.pdf$/i, '');
      const PDFT = { type: 'application/pdf' };
      function dl(blob, name) {
        Tools.download(blob, name);
      }
      const busy = (btn, msg, fn) => async () => {
        btn.disabled = true;
        try {
          await fn();
        } catch (e) {
          msg.textContent =
            '失敗：' +
            (e.name === 'PasswordException' ? '需要密碼，或密碼錯誤' : /encrypt/i.test(e.message) ? '檔案已加密，請先解鎖' : e.message);
        }
        btn.disabled = false;
      };
      const pick = (id, info, go, set) =>
        ($(id).onchange = e => {
          const f = e.target.files[0];
          e.target.value = '';
          if (f) {
            set(f);
            $(info).textContent = f.name + '（' + fmt(f.size) + '）';
            $(go).disabled = false;
          }
        });
      async function rasterToPdf(file, pw, scale, q, prog) {
        await ensurePdfJs(); const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), password: pw || undefined }).promise;
        const out = await PDFLib.PDFDocument.create();
        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i),
            v1 = pg.getViewport({ scale: 1 }),
            v = pg.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = v.width;
          c.height = v.height;
          const x = c.getContext('2d');
          x.fillStyle = '#fff';
          x.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: x, viewport: v }).promise;
          const img = await out.embedJpg(await (await new Promise(r => c.toBlob(r, 'image/jpeg', q))).arrayBuffer());
          out.addPage([v1.width, v1.height]).drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
          prog(i, pdf.numPages);
        }
        return new Blob([await out.save()], PDFT);
      }
      // 合併
      let mg = [];
      const mgRender = () => {
        $('mgList').innerHTML = mg
          .map(
            (f, i) =>
              `<div><span>${i + 1}. ${esc(f.name)}（${fmt(f.size)}）</span><button data-i="${i}" data-a="u">↑</button><button data-i="${i}" data-a="d">↓</button><button data-i="${i}" data-a="x">✕</button></div>`
          )
          .join('');
        $('mgGo').disabled = mg.length < 2;
      };
      $('mgIn').onchange = e => {
        mg.push(...e.target.files);
        e.target.value = '';
        mgRender();
      };
      $('mgList').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        const i = +b.dataset.i,
          a = b.dataset.a;
        if (a === 'x') mg.splice(i, 1);
        else {
          const j = a === 'u' ? i - 1 : i + 1;
          if (j >= 0 && j < mg.length) [mg[i], mg[j]] = [mg[j], mg[i]];
        }
        mgRender();
      };
      $('mgGo').onclick = busy($('mgGo'), $('mgMsg'), async () => {
        let bytes;
        try {
          const result = await pdfWorkerRequest({ mode: 'merge', files: mg }, msg => ($('mgMsg').textContent = msg));
          bytes = result.buffer;
        } catch (workerError) {
          console.warn('PDF 合併 Worker 失敗，改用主執行緒備援：', workerError);
          const out = await PDFLib.PDFDocument.create();
          for (let k = 0; k < mg.length; k++) {
            $('mgMsg').textContent = `處理中 ${k + 1}/${mg.length}...`;
            const d = await PDFLib.PDFDocument.load(await mg[k].arrayBuffer());
            (await out.copyPages(d, d.getPageIndices())).forEach(q => out.addPage(q));
          }
          bytes = await out.save();
        }
        dl(new Blob([bytes], PDFT), 'merged.pdf');
        $('mgMsg').textContent = '完成';
      });
      // 拆分
      let sp, cp, ul;
      pick('spIn', 'spInfo', 'spGo', f => (sp = f));
      const parseR = (t, n) =>
        t
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
          .map(s => {
            const m = s.match(/^(\d+)(?:-(\d+))?$/);
            if (!m) throw Error('頁碼格式錯誤：' + s);
            const a = +m[1],
              b = +(m[2] || m[1]);
            if (a < 1 || b > n || a > b) throw Error(`頁碼超出範圍（共 ${n} 頁）：${s}`);
            return { tag: a === b ? 'p' + a : `p${a}-${b}`, idx: Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i) };
          });
      $('spGo').onclick = busy($('spGo'), $('spMsg'), async () => {
        const mode = $('spMode').value;
        let result;
        try {
          result = await pdfWorkerRequest({ mode: 'split', file: sp, splitMode: mode, range: $('spRange').value }, msg => ($('spMsg').textContent = msg));
        } catch (workerError) {
          console.warn('PDF 拆分 Worker 失敗，改用主執行緒備援：', workerError);
          const src = await PDFLib.PDFDocument.load(await sp.arrayBuffer()), n = src.getPageCount();
          let g;
          if (mode === 'each') g = Array.from({ length: n }, (_, i) => ({ tag: 'p' + String(i + 1).padStart(String(n).length, '0'), idx: [i] }));
          else { g = parseR($('spRange').value, n); if (!g.length) throw Error('請輸入頁碼'); if (mode === 'extract') g = [{ tag: 'extract', idx: g.flatMap(x => x.idx) }]; }
          const output = [];
          for (const item of g) { const d = await PDFLib.PDFDocument.create(); (await d.copyPages(src, item.idx)).forEach(q => d.addPage(q)); const saved = await d.save(); output.push({ tag: item.tag, buffer: saved.slice().buffer }); }
          result = { pageCount: n, files: output };
        }
        const outputs = result.files || [];
        if (outputs.length === 1) dl(new Blob([outputs[0].buffer], PDFT), `${stem(sp)}_${outputs[0].tag}.pdf`);
        else {
          const z = new JSZip();
          for (const item of outputs) z.file(`${stem(sp)}_${item.tag}.pdf`, new Uint8Array(item.buffer));
          dl(await z.generateAsync({ type: 'blob' }), stem(sp) + '_split.zip');
        }
        $('spMsg').textContent = `完成（共 ${result.pageCount} 頁，輸出 ${outputs.length} 個檔）`;
      });
      // 壓縮
      pick('cpIn', 'cpInfo', 'cpGo', f => (cp = f));
      $('cpGo').onclick = busy($('cpGo'), $('cpMsg'), async () => {
        const m = $('cpMode').value;
        let blob;
        if (m === 'light') {
          let bytes;
          try { bytes = (await pdfWorkerRequest({ mode: 'compress', file: cp }, msg => ($('cpMsg').textContent = msg))).buffer; }
          catch (workerError) { console.warn('PDF 壓縮 Worker 失敗，改用主執行緒備援：', workerError); bytes = await (await PDFLib.PDFDocument.load(await cp.arrayBuffer())).save({ useObjectStreams: true }); }
          blob = new Blob([bytes], PDFT);
        } else {
          const [s, q] = m === 'mid' ? [1.5, 0.75] : [1, 0.5];
          blob = await rasterToPdf(cp, '', s, q, (i, n) => ($('cpMsg').textContent = `處理中 ${i}/${n} 頁...`));
        }
        if (blob.size >= cp.size) {
          $('cpMsg').textContent = `${fmt(cp.size)} → ${fmt(blob.size)}：沒有變小，已略過下載，可改用更強的模式`;
          return;
        }
        dl(blob, stem(cp) + '_compressed.pdf');
        $('cpMsg').textContent = `${fmt(cp.size)} → ${fmt(blob.size)}（縮小 ${Math.round((1 - blob.size / cp.size) * 100)}%）`;
      });
      // 解鎖
      pick('ulIn', 'ulInfo', 'ulGo', f => (ul = f));
      $('ulGo').onclick = busy($('ulGo'), $('ulMsg'), async () => {
        const blob = await rasterToPdf(ul, $('ulPw').value, 2, 0.9, (i, n) => ($('ulMsg').textContent = `處理中 ${i}/${n} 頁...`));
        dl(blob, stem(ul) + '_unlocked.pdf');
        $('ulMsg').textContent = `完成（${fmt(blob.size)}）`;
      });

      // ---------- 頁面管理 / 浮水印與頁碼 / 圖片轉 PDF / PDF 轉圖片 ----------
      const isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name);
      const toBlob = (c, m, q) => new Promise(r => c.toBlob(r, m, q));
      // 頁面管理
      let pgSrc = null,
        pg = [],
        dragK = -1;
      function pgRender() {
        $('pgGrid').innerHTML = pg
          .map(
            (p, k) =>
              `<div class="pc${p.del ? ' del' : ''}" draggable="true" data-k="${k}"><div class="pt"><img data-i="${p.i}" src="${p.th || ''}" style="transform:rotate(${p.rot}deg) scale(${p.rot % 180 ? 0.75 : 1})"></div><div class="pn">原第 ${p.i + 1} 頁${p.del ? '（刪除）' : ''}</div><div><button data-a="l">←</button><button data-a="r">→</button><button data-a="rot">↻</button><button data-a="d">${p.del ? '還原' : '刪除'}</button></div></div>`
          )
          .join('');
        const keep = pg.filter(p => !p.del).length;
        $('pgGo').disabled = !keep;
        $('pgMsg').textContent = pg.length ? `保留 ${keep} / ${pg.length} 頁` : '';
      }
      $('pgIn').onchange = async e => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        pgSrc = f;
        pg = [];
        pgRender();
        $('pgInfo').textContent = f.name + '（' + fmt(f.size) + '）讀取中...';
        try {
          await ensurePdfJs(); const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
          pg = Array.from({ length: pdf.numPages }, (_, i) => ({ i, rot: 0, del: false }));
          pgRender();
          $('pgInfo').textContent = f.name + '（' + fmt(f.size) + '，' + pdf.numPages + ' 頁）';
          for (let i = 0; i < pdf.numPages && pgSrc === f; i++) {
            const q = await pdf.getPage(i + 1),
              v0 = q.getViewport({ scale: 1 }),
              v = q.getViewport({ scale: 140 / v0.width }),
              c = document.createElement('canvas');
            c.width = v.width;
            c.height = v.height;
            await q.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
            const o = pg.find(x => x.i === i);
            if (!o) continue;
            o.th = c.toDataURL('image/jpeg', 0.6);
            const im = $('pgGrid').querySelector(`img[data-i="${i}"]`);
            if (im) im.src = o.th;
          }
        } catch (err) {
          $('pgInfo').textContent = '無法讀取：' + (err.name === 'PasswordException' ? '檔案已加密，請先解鎖' : err.message);
        }
      };
      $('pgGrid').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        const k = +b.closest('.pc').dataset.k,
          a = b.dataset.a;
        if (a === 'l' && k > 0) [pg[k - 1], pg[k]] = [pg[k], pg[k - 1]];
        else if (a === 'r' && k < pg.length - 1) [pg[k + 1], pg[k]] = [pg[k], pg[k + 1]];
        else if (a === 'rot') pg[k].rot = (pg[k].rot + 90) % 360;
        else if (a === 'd') pg[k].del = !pg[k].del;
        pgRender();
      };
      $('pgGrid').ondragstart = e => {
        const c = e.target.closest('.pc');
        if (c) {
          dragK = +c.dataset.k;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', '');
        }
      };
      $('pgGrid').ondragover = e => {
        if (dragK >= 0) e.preventDefault();
      };
      $('pgGrid').ondrop = e => {
        const c = e.target.closest('.pc');
        if (c && dragK >= 0) {
          e.preventDefault();
          const k = +c.dataset.k,
            [x] = pg.splice(dragK, 1);
          pg.splice(k, 0, x);
          dragK = -1;
          pgRender();
        }
      };
      $('pgGrid').ondragend = () => (dragK = -1);
      $('pgGo').onclick = busy($('pgGo'), $('pgMsg'), async () => {
        const keep = pg.filter(p => !p.del);
        let bytes;
        try { bytes = (await pdfWorkerRequest({ mode: 'pages', file: pgSrc, pages: keep }, msg => ($('pgMsg').textContent = msg))).buffer; }
        catch (workerError) {
          console.warn('PDF 頁面管理 Worker 失敗，改用主執行緒備援：', workerError);
          const src = await PDFLib.PDFDocument.load(await pgSrc.arrayBuffer()), out = await PDFLib.PDFDocument.create();
          (await out.copyPages(src, keep.map(p => p.i))).forEach((q, j) => { const r = keep[j].rot; if (r) q.setRotation(PDFLib.degrees((q.getRotation().angle + r) % 360)); out.addPage(q); });
          bytes = await out.save();
        }
        dl(new Blob([bytes], PDFT), stem(pgSrc) + '_edited.pdf');
        $('pgMsg').textContent = `完成（輸出 ${keep.length} 頁）`;
      });
      async function getPdfPageCount(file) {
        if (window.pdfjsLib) {
          await ensurePdfJs(); const task = pdfjsLib.getDocument({ data: await file.arrayBuffer() });
          try { const doc = await task.promise; const n = doc.numPages; await doc.destroy(); return n; }
          catch (e) { try { await task.destroy(); } catch (_) {} throw e; }
        }
        return (await PDFLib.PDFDocument.load(await file.arrayBuffer())).getPageCount();
      }
      // 浮水印與頁碼（文字先畫成透明 PNG 再嵌入，所以支援中文）
      let mk;
      pick('mkIn', 'mkInfo', 'mkGo', f => (mk = f));
      async function textPng(t, px, color, bold) {
        try {
          await document.fonts.load((bold ? '700 ' : '400 ') + '40px "Noto Sans TC"', t);
        } catch (e) {}
        const S = 3,
          c = document.createElement('canvas'),
          x = c.getContext('2d'),
          font = `${bold ? 700 : 400} ${px * S}px "Noto Sans TC",sans-serif`;
        x.font = font;
        const w = Math.ceil(x.measureText(t).width) + 8,
          h = Math.ceil(px * S * 1.4);
        c.width = w;
        c.height = h;
        x.font = font;
        x.fillStyle = color;
        x.textBaseline = 'middle';
        x.fillText(t, 4, h / 2);
        return { bytes: await (await toBlob(c, 'image/png')).arrayBuffer(), w: w / S, h: h / S };
      }
      $('mkGo').onclick = busy($('mkGo'), $('mkMsg'), async () => {
        const wm = $('mkText').value.trim(), pn = $('mkPn').checked;
        if (!wm && !pn) throw Error('請輸入浮水印文字，或勾選加入頁碼');
        const N = await getPdfPageCount(mk);
        if (N > MAX_PDF_PAGES) throw Error(`目前最多處理 ${MAX_PDF_PAGES} 頁，請先拆分 PDF`);
        const st = +$('mkStart').value || 0, transfer = [], pageNumbers = [], pageNumberSizes = [];
        let watermark = null, watermarkSize = null;
        if (wm) {
          const t = await textPng(wm, +$('mkSize').value || 64, $('mkColor').value, true);
          watermark = t.bytes; watermarkSize = { w: t.w, h: t.h }; transfer.push(watermark);
        }
        if (pn) {
          for (let k = 0; k < N; k++) {
            const label = $('mkFmt').value.replace('{n}', st + k).replace('{total}', st + N - 1);
            const t = await textPng(label, +$('mkPs').value || 11, '#333333', false);
            pageNumbers.push(t.bytes); pageNumberSizes.push({ w: t.w, h: t.h }); transfer.push(t.bytes);
          }
        }
        const payload = { mode: 'watermark', file: mk, watermark, watermarkSize, pageNumbers, pageNumberSizes,
          opacity: (+$('mkOp').value || 25) / 100, angle: +$('mkAng').value || 0,
          layoutMode: $('mkMode').value, position: $('mkPos').value };
        const result = await pdfWorkerRequest(payload, msg => { $('mkMsg').textContent = msg; });
        dl(new Blob([result.buffer], PDFT), stem(mk) + '_marked.pdf');
        $('mkMsg').textContent = '完成';
      });
      // 圖片轉 PDF
      let ip = [];
      const ipRender = () => {
        $('ipList').innerHTML = ip
          .map(
            (f, i) =>
              `<div><span>${i + 1}. ${esc(f.name)}（${fmt(f.size)}）</span><button data-i="${i}" data-a="u">↑</button><button data-i="${i}" data-a="d">↓</button><button data-i="${i}" data-a="x">✕</button></div>`
          )
          .join('');
        $('ipGo').disabled = !ip.length;
      };
      $('ipIn').onchange = e => {
        ip.push(...[...e.target.files].filter(isImg));
        e.target.value = '';
        ipRender();
      };
      $('ipList').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        const i = +b.dataset.i,
          a = b.dataset.a;
        if (a === 'x') ip.splice(i, 1);
        else {
          const j = a === 'u' ? i - 1 : i + 1;
          if (j >= 0 && j < ip.length) [ip[i], ip[j]] = [ip[j], ip[i]];
        }
        ipRender();
      };
      $('ipGo').onclick = busy($('ipGo'), $('ipMsg'), async () => {
        const out = await PDFLib.PDFDocument.create(),
          mode = $('ipSize').value,
          m = +$('ipMg').value || 0,
          q = (+$('ipQ').value || 90) / 100,
          lim = +$('ipLim').value || 0;
        for (let k = 0; k < ip.length; k++) {
          $('ipMsg').textContent = `處理中 ${k + 1}/${ip.length}...`;
          const f = ip[k];
          const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f));
          const s = lim ? Math.min(1, lim / Math.max(bm.width, bm.height)) : 1,
            w = Math.round(bm.width * s),
            h = Math.round(bm.height * s),
            c = document.createElement('canvas'),
            x = c.getContext('2d'),
            png = /png/i.test(f.type);
          c.width = w;
          c.height = h;
          if (!png) {
            x.fillStyle = '#fff';
            x.fillRect(0, 0, w, h);
          }
          x.drawImage(bm, 0, 0, w, h);
          const buf = await (await toBlob(c, png ? 'image/png' : 'image/jpeg', q)).arrayBuffer(),
            img = png ? await out.embedPng(buf) : await out.embedJpg(buf);
          let pw, ph;
          if (mode === 'fit') {
            const k2 = 842 / Math.max(w, h);
            pw = w * k2 + 2 * m;
            ph = h * k2 + 2 * m;
          } else {
            const [a, b] = mode === 'a4' ? [595.28, 841.89] : [612, 792];
            [pw, ph] = w > h ? [b, a] : [a, b];
          }
          const page = out.addPage([pw, ph]),
            k3 = Math.min((pw - 2 * m) / w, (ph - 2 * m) / h),
            dw = w * k3,
            dh = h * k3;
          page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        }
        const blob = new Blob([await out.save()], PDFT);
        dl(blob, 'images.pdf');
        $('ipMsg').textContent = `完成（${ip.length} 頁，${fmt(blob.size)}）`;
      });
      // PDF 轉圖片
      let pi;
      pick('piIn', 'piInfo', 'piGo', f => (pi = f));
      $('piGo').onclick = busy($('piGo'), $('piMsg'), async () => {
        await ensurePdfJs(); const pdf = await pdfjsLib.getDocument({ data: await pi.arrayBuffer(), password: $('piPw').value || undefined }).promise,
          n = pdf.numPages;
        const idx = $('piRange').value.trim() ? parseR($('piRange').value, n).flatMap(x => x.idx) : Array.from({ length: n }, (_, i) => i);
        const png = $('piFmt').value === 'png',
          sc = (+$('piDpi').value || 150) / 72,
          files = [];
        for (let j = 0; j < idx.length; j++) {
          $('piMsg').textContent = `處理中 ${j + 1}/${idx.length}...`;
          const q = await pdf.getPage(idx[j] + 1),
            v = q.getViewport({ scale: sc }),
            c = document.createElement('canvas'),
            x = c.getContext('2d');
          c.width = Math.round(v.width);
          c.height = Math.round(v.height);
          x.fillStyle = '#fff';
          x.fillRect(0, 0, c.width, c.height);
          await q.render({ canvasContext: x, viewport: v }).promise;
          files.push({
            name: `${stem(pi)}_p${String(idx[j] + 1).padStart(String(n).length, '0')}.${png ? 'png' : 'jpg'}`,
            blob: await toBlob(c, png ? 'image/png' : 'image/jpeg', 0.92),
          });
        }
        if (files.length === 1) dl(files[0].blob, files[0].name);
        else {
          const z = new JSZip();
          files.forEach(f => z.file(f.name, f.blob));
          dl(await z.generateAsync({ type: 'blob' }), stem(pi) + '_images.zip');
        }
        $('piMsg').textContent = `完成（${files.length} 張）`;
      });

      // ---------- 拖曳上傳 ----------
            [
        ['p-merge', 'mgIn', true],
        ['p-split', 'spIn', false],
        ['p-comp', 'cpIn', false],
        ['p-unl', 'ulIn', false],
        ['p-pages', 'pgIn', false],
        ['p-mark', 'mkIn', false],
        ['p-i2p', 'ipIn', true],
        ['p-p2i', 'piIn', false],
      ].forEach(([pid, inId, multi]) => {
        const sec = document.querySelector('#' + pid + ' section'),
          inp = $(inId),
          img = pid === 'p-i2p',
          ok = img ? isImg : f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf',
          word = img ? '圖片' : 'PDF';
        sec.classList.add('dz');
        const h = document.createElement('p');
        h.className = 'dzh';
        h.textContent = multi ? `也可以直接把多個${word}拖曳到這個區塊，或按 Ctrl／⌘+V 貼上。` : `也可以直接把 ${word} 拖曳到這個區塊，或按 Ctrl／⌘+V 貼上。`;
        sec.insertBefore(h, sec.querySelector('.row,.lst,.opt,.pgrid,input[type=text]') || null);
        Tools.dropzone(sec, inp, { hover: 'over', strict: true });
      });
