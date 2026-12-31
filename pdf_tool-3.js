(function () {
'use strict';
      const $ = id => document.getElementById(id),
        view = $('view'),
        ctx = view.getContext('2d');
      if (window.pdfjsLib)
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
      const MAX_FILE_BYTES = 100 * 1024 * 1024,
        MAX_PDF_PAGES = 200;
      function pdfWorkerRequest(message, onProgress) {
        return new Promise((resolve, reject) => {
          let worker;
          try { worker = ToolWorkers.create('workers/pdf_ops_worker.js'); }
          catch (e) { reject(e); return; }
          let settled = false;
          const finish = (fn, value) => { if (settled) return; settled = true; worker.terminate(); fn(value); };
          worker.onmessage = e => {
            const m = e.data || {};
            if (m.type === 'progress') { if (onProgress) onProgress(m.message || '背景處理中…'); }
            else if (m.type === 'done') finish(resolve, m);
            else if (m.type === 'error') finish(reject, Error(m.message || 'PDF 背景處理失敗'));
          };
          worker.onerror = e => finish(reject, Error(e.message || 'PDF 背景工作緒載入失敗'));
          worker.postMessage(message);
        });
      }
      let sourceFile = null,
        kind = '',
        pdfDoc = null,
        pageNo = 1,
        pageCount = 1,
        baseCanvas = null,
        boxes = new Map(),
        start = null,
        draft = null,
        busy = false;
      let previewScale = 1,
        previewFit = true;
      const boxList = () => boxes.get(pageNo) || [];
      const setBoxes = a => boxes.set(pageNo, a);
      function setStatus(s) {
        $('status').textContent = s || '';
      }
      function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
      }
      function pageKey() {
        return kind === 'pdf' ? pageNo : 1;
      }
      function point(e) {
        const r = view.getBoundingClientRect();
        return {
          x: clamp(((e.clientX - r.left) * view.width) / r.width, 0, view.width),
          y: clamp(((e.clientY - r.top) * view.height) / r.height, 0, view.height),
        };
      }
      function normBox(a, b) {
        const x = Math.min(a.x, b.x),
          y = Math.min(a.y, b.y),
          w = Math.abs(a.x - b.x),
          h = Math.abs(a.y - b.y);
        if (w < 3 || h < 3) return null;
        return { x: x / view.width, y: y / view.height, w: w / view.width, h: h / view.height };
      }
      function fitScale() {
        if (!baseCanvas) return 1;
        const stage = $('previewStage');
        const usableW = Math.max(120, stage.clientWidth - 24);
        const usableH = Math.max(180, Math.min(window.innerHeight * 0.62, stage.clientHeight || window.innerHeight * 0.62));
        return Math.max(0.01, Math.min(1, usableW / baseCanvas.width, usableH / baseCanvas.height));
      }
      function updatePreviewZoom(forceFit = false) {
        if (!baseCanvas) return;
        if (forceFit || previewFit) previewScale = fitScale();
        view.style.width = Math.max(1, Math.round(baseCanvas.width * previewScale)) + 'px';
        view.style.height = Math.max(1, Math.round(baseCanvas.height * previewScale)) + 'px';
        $('zoomRange').value = String(clamp(Math.round(previewScale * 100), 1, 300));
        $('zoomLabel').textContent = `${Math.round(previewScale * 100)}%${previewFit ? '（適合）' : ''}`;
      }
      function setPreviewScale(scale, fit = false) {
        previewFit = fit;
        previewScale = clamp(scale, 0.01, 3);
        updatePreviewZoom(fit);
      }
      $('zoomRange').oninput = e => setPreviewScale((+e.target.value || 100) / 100, false);
      $('zoomIn').onclick = () => setPreviewScale(Math.min(3, previewScale * 1.2), false);
      $('zoomOut').onclick = () => setPreviewScale(Math.max(0.01, previewScale / 1.2), false);
      $('zoomFit').onclick = () => setPreviewScale(fitScale(), true);
      $('zoomActual').onclick = () => setPreviewScale(1, false);
      window.addEventListener('resize', () => {
        if (previewFit) updatePreviewZoom(true);
      });
      function paintDiagonalWatermark(target, w, h) {
        if (!$('wmEnabled').checked) return;
        const text = $('wmText').value.trim();
        if (!text) return;
        const pct = +$('wmSize').value / 100;
        const fontSize = Math.max(12, Math.min(w, h) * pct);
        target.save();
        target.globalAlpha = +$('wmAlpha').value / 100;
        target.fillStyle = $('wmColor').value;
        target.font = `600 ${fontSize}px "Noto Sans TC",system-ui,sans-serif`;
        target.textAlign = 'center';
        target.textBaseline = 'middle';
        const textW = target.measureText(text).width;
        const gapX = Math.max(textW + fontSize * 2.5, fontSize * 7),
          gapY = fontSize * 4.2;
        target.translate(w / 2, h / 2);
        target.rotate((+$('wmAngle').value * Math.PI) / 180);
        for (let y = -h * 1.5; y <= h * 1.5; y += gapY) {
          for (let x = -w * 1.5; x <= w * 1.5; x += gapX) {
            target.fillText(text, x, y);
          }
        }
        target.restore();
      }
      function paint() {
        if (!baseCanvas) return;
        view.width = baseCanvas.width;
        view.height = baseCanvas.height;
        ctx.clearRect(0, 0, view.width, view.height);
        ctx.drawImage(baseCanvas, 0, 0);
        const all = boxList();
        for (const b of all) {
          ctx.fillStyle = $('maskColor').value;
          ctx.globalAlpha = 1;
          ctx.fillRect(b.x * view.width, b.y * view.height, b.w * view.width, b.h * view.height);
          ctx.strokeStyle = '#2b7fff';
          ctx.lineWidth = Math.max(2, view.width / 800);
          ctx.strokeRect(b.x * view.width, b.y * view.height, b.w * view.width, b.h * view.height);
        }
        if (draft) {
          ctx.strokeStyle = '#2b7fff';
          ctx.setLineDash([7, 5]);
          ctx.lineWidth = Math.max(2, view.width / 800);
          ctx.strokeRect(draft.x * view.width, draft.y * view.height, draft.w * view.width, draft.h * view.height);
          ctx.setLineDash([]);
        }
        paintDiagonalWatermark(ctx, view.width, view.height);
        updatePreviewZoom();
      }
      function bitmapCanvas(bm, maxEdge = 3600) {
        const s = Math.min(1, maxEdge / Math.max(bm.width, bm.height), Math.sqrt(12000000 / (bm.width * bm.height)));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bm.width * s));
        c.height = Math.max(1, Math.round(bm.height * s));
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
        return c;
      }
      async function renderPdfPage(n, scale = null) {
        const p = await pdfDoc.getPage(n),
          one = p.getViewport({ scale: 1 });
        const sc = scale || Math.min(2, 3000 / Math.max(one.width, one.height));
        const vp = p.getViewport({ scale: sc });
        const c = document.createElement('canvas');
        c.width = Math.ceil(vp.width);
        c.height = Math.ceil(vp.height);
        await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        return { canvas: c, page: p, unitWidth: one.width, unitHeight: one.height };
      }
      async function showPage(n) {
        if (kind !== 'pdf') {
          pageNo = 1;
          return;
        }
        pageNo = clamp(n, 1, pageCount);
        setStatus('載入第 ' + pageNo + ' 頁…');
        const r = await renderPdfPage(pageNo);
        baseCanvas = r.canvas;
        $('pageInfo').textContent = `第 ${pageNo}／${pageCount} 頁`;
        $('pageSelect').value = String(pageNo);
        $('prev').disabled = pageNo <= 1;
        $('next').disabled = pageNo >= pageCount;
        paint();
        setStatus('框選區域 ' + boxList().length + ' 處');
      }
      async function loadFile(f) {
        if (!f) return;
        if (f.size > MAX_FILE_BYTES) {
          alert('檔案超過 100 MB 上限，請先縮小或分割檔案。');
          return;
        }
        setStatus('');
        previewFit = true;
        previewScale = 1;
        sourceFile = f;
        kind = '';
        pdfDoc = null;
        pageNo = 1;
        pageCount = 1;
        baseCanvas = null;
        boxes = new Map();
        $('fileName').textContent = f.name;
        $('info').textContent = `${(f.size / 1024 / 1024).toFixed(2)} MB`;
        $('dropBox').hidden = true;
        $('editor').hidden = false;
        setStatus('讀取檔案中…');
        try {
          if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
            await ensurePdfJs();
            kind = 'pdf';
            await ensurePdfJs(); pdfDoc = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
            pageCount = pdfDoc.numPages;
            if (pageCount > MAX_PDF_PAGES) throw Error(`PDF 超過 ${MAX_PDF_PAGES} 頁上限，請先分割檔案`);
            $('pdfNav').hidden = false;
            $('pageSelect').innerHTML = '';
            for (let i = 1; i <= pageCount; i++) {
              const o = document.createElement('option');
              o.value = i;
              o.textContent = String(i);
              $('pageSelect').appendChild(o);
            }
            await showPage(1);
            setStatus(`PDF 共 ${pageCount} 頁。請逐頁框選需要遮蔽的內容。`);
          } else if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(f.name)) {
            kind = 'image';
            $('pdfNav').hidden = true;
            const bm = await createImageBitmap(f, { imageOrientation: 'from-image' });
            baseCanvas = bitmapCanvas(bm);
            paint();
            setStatus('圖片已載入。框選區域 ' + boxList().length + ' 處');
          } else throw Error('不支援的檔案格式，請選取圖片或 PDF');
        } catch (e) {
          sourceFile = null;
          kind = '';
          pdfDoc = null;
          baseCanvas = null;
          $('editor').hidden = true;
          $('dropBox').hidden = false;
          setStatus('');
          alert('無法讀取檔案：' + (e.message || e));
        }
      }
      $('file').addEventListener('change', e => {
        loadFile(e.target.files[0]);
        e.target.value = '';
      });
      Tools.dropzone($('drop'), $('file'), { hover: 'over' });
      view.addEventListener('pointerdown', e => {
        if (!baseCanvas || busy) return;
        e.preventDefault();
        start = point(e);
        draft = null;
        view.setPointerCapture(e.pointerId);
      });
      view.addEventListener('pointermove', e => {
        if (!start) return;
        const p = point(e);
        draft = normBox(start, p);
        paint();
      });
      function endBox(e) {
        if (!start) return;
        const p = point(e),
          b = normBox(start, p);
        start = null;
        draft = null;
        if (b) {
          setBoxes([...boxList(), b]);
          setStatus('此頁已框選 ' + boxList().length + ' 處');
        }
        paint();
      }
      view.addEventListener('pointerup', endBox);
      view.addEventListener('pointercancel', endBox);
      $('maskColor').addEventListener('change', paint);
      $('wmEnabled').addEventListener('change', paint);
      $('wmText').addEventListener('input', paint);
      $('wmColor').addEventListener('input', paint);
      $('wmAlpha').addEventListener('input', () => {
        $('wmAlphaOut').textContent = $('wmAlpha').value + '%';
        paint();
      });
      $('wmSize').addEventListener('input', () => {
        $('wmSizeOut').textContent = $('wmSize').value + '%';
        paint();
      });
      $('wmAngle').addEventListener('input', () => {
        $('wmAngleOut').textContent = $('wmAngle').value + '°';
        paint();
      });
      $('undo').onclick = () => {
        const a = boxList().slice(0, -1);
        setBoxes(a);
        paint();
        setStatus('此頁已框選 ' + a.length + ' 處');
      };
      $('clearPage').onclick = () => {
        setBoxes([]);
        paint();
        setStatus('已清除此頁框選');
      };
      $('clearAll').onclick = () => {
        if (confirm('確定清除所有頁面的框選？')) {
          boxes = new Map();
          paint();
          setStatus('已清除全部框選');
        }
      };
      $('prev').onclick = () => showPage(pageNo - 1);
      $('next').onclick = () => showPage(pageNo + 1);
      $('pageSelect').onchange = e => showPage(+e.target.value);
      function applyMasks(canvas, n) {
        const c = canvas.getContext('2d');
        c.fillStyle = $('maskColor').value;
        c.globalAlpha = 1;
        for (const b of boxes.get(n) || []) c.fillRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
        return canvas;
      }
      function downloadBlob(blob, name) {
        Tools.download(blob, name);
      }
      function canvasBlob(canvas, type = 'image/png', quality = 0.94) {
        return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(Error('無法產生輸出檔案'))), type, quality));
      }
      async function blobDataUrl(blob) {
        return await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
      }
      $('export').onclick = async () => {
        if (!sourceFile || busy) return;
        busy = true;
        $('export').disabled = true;
        try {
          if (kind === 'image') {
            const c = document.createElement('canvas');
            c.width = baseCanvas.width;
            c.height = baseCanvas.height;
            c.getContext('2d').drawImage(baseCanvas, 0, 0);
            applyMasks(c, 1);
            paintDiagonalWatermark(c, c.width, c.height);
            const type = /\.jpe?g$/i.test(sourceFile.name) ? 'image/jpeg' : 'image/png';
            const b = await canvasBlob(c, type, 0.95);
            downloadBlob(b, sourceFile.name.replace(/\.[^.]+$/, '') + '_redacted.' + (type === 'image/jpeg' ? 'jpg' : 'png'));
            setStatus('已匯出圖片。請重新開啟檔案檢查遮蔽結果。');
          } else {
            await loadOptionalScript(JSPDF_URL, 'jspdf');
            let doc = null;
            for (let n = 1; n <= pageCount; n++) {
              setStatus(`正在匯出第 ${n}/${pageCount} 頁…`);
              const r = await renderPdfPage(n);
              applyMasks(r.canvas, n);
              paintDiagonalWatermark(r.canvas, r.canvas.width, r.canvas.height);
              const w = Math.max(1, r.unitWidth),
                h = Math.max(1, r.unitHeight);
              if (!doc)
                doc = new jspdf.jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'pt', format: [w, h], compress: true });
              else doc.addPage([w, h], w > h ? 'landscape' : 'portrait');
              const blob = await canvasBlob(r.canvas, 'image/jpeg', 0.94),
                url = await blobDataUrl(blob);
              doc.addImage(url, 'JPEG', 0, 0, w, h, undefined, 'FAST');
              r.canvas.width = 1;
              r.canvas.height = 1;
            }
            const out = doc.output('blob');
            downloadBlob(out, sourceFile.name.replace(/\.pdf$/i, '') + '_redacted.pdf');
            setStatus('已匯出遮蔽 PDF。輸出為圖片式 PDF，不保留原始文字層。');
          }
        } catch (e) {
          console.error(e);
          setStatus('匯出失敗：' + (e.message || e));
        } finally {
          busy = false;
          $('export').disabled = false;
        }
      };
      $('replace').onclick = () => {
        sourceFile = null;
        pdfDoc = null;
        baseCanvas = null;
        boxes = new Map();
        previewFit = true;
        previewScale = 1;
        $('editor').hidden = true;
        $('dropBox').hidden = false;
        setStatus('');
        $('fileName').textContent = '尚未載入';
      };
})();
