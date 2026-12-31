(function () {
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const mk = (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      };
      const clone = c => {
        const n = mk(c.width, c.height);
        n.getContext('2d').drawImage(c, 0, 0);
        return n;
      };
      const DEF = { b: 100, c: 100, s: 100, h: 0, bl: 0, g: 0, se: 0, inv: 0 };
      let work,
        ref,
        first,
        undo = [],
        mode = '',
        F = { ...DEF },
        bg = null,
        sel = null,
        fname = 'image',
        down = false,
        last,
        cs;
      let sourceFile = null,
        imageMeta = { capture: null, edit: null, digitized: null, file: null },
        watermarkNow = new Date();
      let previewScale = 1,
        previewFit = true;
      const view = $('view'),
        vx = view.getContext('2d');
      const say = t => {
        $('msg').textContent = t || '';
      };

      /* ---------- 載入 ---------- */
      function parseExifDate(v) {
        if (!v) return null;
        if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
        const str = String(v).trim();
        const iso = str.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/, '$1T$2');
        const d = new Date(iso);
        return Number.isNaN(d.getTime()) ? null : d;
      }
      function fmtDate(d) {
        if (!d) return '未提供';
        return Tools.fmt.datetime(d);
      }
      async function readImageMetadata(f) {
        imageMeta = { capture: null, edit: null, digitized: null, file: f.lastModified ? new Date(f.lastModified) : null };
        try {
          const exifr = await import('https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/full.esm.mjs');
          const tags = await exifr.parse(f, { xmp: true, iptc: true });
          if (tags) {
            imageMeta.capture = parseExifDate(tags.DateTimeOriginal || tags.CreateDate || tags.DateCreated);
            imageMeta.edit = parseExifDate(tags.ModifyDate || tags.ModifyDateTime || tags.XMPModifyDate);
            imageMeta.digitized = parseExifDate(tags.DateTimeDigitized || tags.CreateDate);
          }
        } catch (e) {
          console.warn('EXIF 讀取失敗或套件未載入', e);
        }
        const lines = [
          ['EXIF 拍攝時間', imageMeta.capture],
          ['EXIF 修改時間', imageMeta.edit],
          ['EXIF 數位化時間', imageMeta.digitized],
          ['檔案修改時間', imageMeta.file],
        ];
        $('metaInfo').replaceChildren(
          ...lines.map(([label, value]) => {
            const d = document.createElement('div');
            d.textContent = `${label}：${fmtDate(value)}`;
            return d;
          })
        );
        if ($('wmSource').value === 'capture' && !imageMeta.capture && imageMeta.file) {
          const d = document.createElement('div');
          d.textContent = '提示：此圖片沒有讀到 EXIF 拍攝時間，可改選檔案修改時間。';
          $('metaInfo').appendChild(d);
        }
      }
      async function load(f) {
        if (!f) return;
        const imageLike = f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif)$/i.test(f.name);
        if (!imageLike) {
          say('請選擇圖片檔');
          return;
        }
        try {
          previewFit = true;
          previewScale = 1;
          sourceFile = f;
          const bm = await createImageBitmap(f, { imageOrientation: 'from-image' });
          const s = Math.min(1, 4096 / Math.max(bm.width, bm.height), Math.sqrt(10000000 / (bm.width * bm.height)));
          work = mk(Math.max(1, Math.round(bm.width * s)), Math.max(1, Math.round(bm.height * s)));
          work.getContext('2d').drawImage(bm, 0, 0, work.width, work.height);
          ref = clone(work);
          first = clone(work);
          undo = [];
          $('undo').disabled = true;
          fname = f.name.replace(/\.[^.]+$/, '') || 'image';
          F = { ...DEF };
          bg = null;
          sel = null;
          setMode('');
          syncUI();
          $('drop').style.display = 'none';
          $('ed').style.display = 'grid';
          say(s < 1 ? `圖片尺寸較大，為避免瀏覽器記憶體不足已縮小為 ${work.width} × ${work.height}` : '');
          updatePreviewZoom(true);
          draw();
          await readImageMetadata(f);
        } catch (e) {
          say('無法讀取這個檔案（瀏覽器可能不支援此格式，例如 HEIC／AVIF）');
        }
      }
      $('file').onchange = e => load(e.target.files[0]);
      $('newf').onclick = () => {
        work = ref = first = null;
        undo = [];
        sel = null;
        bg = null;
        F = { ...DEF };
        sourceFile = null;
        down = false;
        imageMeta = { capture: null, edit: null, digitized: null, file: null };
        previewFit = true;
        previewScale = 1;
        $('undo').disabled = true;
        say('');
        setMode('');
        syncSl();
        view.width = view.height = 1;
        $('drop').style.display = '';
        $('ed').style.display = 'none';
        $('file').value = '';
        $('file').click();
      };
      Tools.dropzone($('pane-edit'), $('file'), { hoverEl: $('drop') });

      /* ---------- 繪製 ---------- */
      const filt = () =>
        `brightness(${F.b}%) contrast(${F.c}%) saturate(${F.s}%) hue-rotate(${F.h}deg) blur(${F.bl}px) grayscale(${F.g}%) sepia(${F.se}%) invert(${F.inv}%)`;
      function watermarkValue() {
        if (!$('wmOn').checked) return '';
        const source = $('wmSource').value;
        let d = null,
          label = '';
        if (source === 'capture') {
          d = imageMeta.capture;
          label = '拍攝';
        } else if (source === 'edit') {
          d = imageMeta.edit;
          label = '修改';
        } else if (source === 'digitized') {
          d = imageMeta.digitized;
          label = '數位化';
        } else if (source === 'file') {
          d = imageMeta.file;
          label = '檔案修改';
        } else if (source === 'now') {
          d = watermarkNow;
          label = '建立';
        } else if (source === 'custom') {
          d = parseExifDate($('wmCustom').value);
          label = '自訂';
        }
        if (!d) {
          d = imageMeta.file;
          label = '檔案修改（來源缺值，改用檔案時間）';
        }
        let text = d ? `${label}時間：${fmtDate(d)}` : '日期時間未提供';
        const extra = $('wmExtra').value.trim();
        if (extra) text += '  ' + extra;
        return text;
      }
      function paintWatermark(context, w, h) {
        const text = watermarkValue();
        if (!text) return;
        const ratio = +$('wmSize').value,
          fontPx = Math.max(12, Math.round(Math.min(w, h) * (0.012 + ratio * 0.004))),
          pad = Math.max(8, Math.round(fontPx * 0.55));
        context.save();
        context.font = `600 ${fontPx}px "Noto Sans TC", sans-serif`;
        context.textBaseline = 'middle';
        const tw = context.measureText(text).width,
          boxW = Math.min(Math.max(1, w - 2 * pad), tw + pad * 2),
          boxH = fontPx + pad * 1.2,
          alpha = +$('wmAlpha').value / 100;
        let x = pad,
          y = pad;
        const pos = $('wmPos').value;
        if (pos.endsWith('r')) x = w - pad - boxW;
        else if (pos === 'bc') x = (w - boxW) / 2;
        if (pos.startsWith('b')) y = h - pad - boxH;
        context.globalAlpha = alpha;
        context.fillStyle = '#000000';
        context.fillRect(Math.max(0, x), Math.max(0, y), boxW, boxH);
        context.fillStyle = $('wmColor').value;
        context.globalAlpha = alpha;
        context.fillText(text, Math.max(0, x + pad), Math.max(fontPx / 2, y + boxH / 2), Math.max(0, boxW - 2 * pad));
        context.restore();
      }
      function fitScale() {
        if (!work) return 1;
        const stage = $('previewStage');
        const usableW = Math.max(120, stage.clientWidth - 24);
        const usableH = Math.max(180, window.innerHeight * 0.58);
        return Math.max(0.01, Math.min(1, usableW / work.width, usableH / work.height));
      }
      function updatePreviewZoom(forceFit = false) {
        if (!work) return;
        if (forceFit || previewFit) previewScale = fitScale();
        view.style.width = Math.max(1, Math.round(work.width * previewScale)) + 'px';
        view.style.height = Math.max(1, Math.round(work.height * previewScale)) + 'px';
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
      function draw() {
        if (!work) return;
        if (view.width !== work.width || view.height !== work.height) {
          view.width = work.width;
          view.height = work.height;
        }
        const w = view.width,
          h = view.height;
        vx.clearRect(0, 0, w, h);
        if (bg) {
          vx.fillStyle = bg;
          vx.fillRect(0, 0, w, h);
        }
        vx.filter = filt();
        vx.drawImage(work, 0, 0);
        vx.filter = 'none';
        if (mode === 'crop' && sel) {
          vx.fillStyle = 'rgba(0,0,0,.5)';
          vx.fillRect(0, 0, w, sel.y);
          vx.fillRect(0, sel.y + sel.h, w, h);
          vx.fillRect(0, sel.y, sel.x, sel.h);
          vx.fillRect(sel.x + sel.w, sel.y, w, sel.h);
          vx.strokeStyle = '#fff';
          vx.lineWidth = Math.max(1, w / 500);
          vx.setLineDash([8, 6]);
          vx.strokeRect(sel.x, sel.y, sel.w, sel.h);
          vx.setLineDash([]);
        }
        paintWatermark(vx, w, h);
        updatePreviewZoom();
      }
      function push() {
        undo.push([clone(work), clone(ref)]);
        if (undo.length > 20) undo.shift();
        $('undo').disabled = false;
      }
      $('undo').onclick = () => {
        const u = undo.pop();
        if (!u) return;
        [work, ref] = u;
        $('undo').disabled = !undo.length;
        syncUI();
        draw();
      };
      $('init').onclick = () => {
        push();
        work = clone(first);
        ref = clone(first);
        syncUI();
        draw();
      };
      function syncUI() {
        $('rw').value = work.width;
        $('rh').value = work.height;
      }

      /* ---------- 模式 ---------- */
      function setMode(m) {
        mode = mode === m ? '' : m;
        sel = null;
        $('pane-edit').querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
        $('pane-edit').querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o.dataset.for.split(' ').includes(mode)));
        view.style.cursor = mode ? 'crosshair' : 'default';
        draw();
      }
      $('modes').onclick = e => {
        const b = e.target.closest('button');
        if (b) setMode(b.dataset.m);
      };
      $('tol').oninput = e => ($('tolo').textContent = e.target.value);
      $('bs').oninput = e => ($('bso').textContent = e.target.value);
      $('q').oninput = e => ($('qo').textContent = e.target.value);
      $('wmOn').onchange = draw;
      $('wmSource').onchange = () => {
        $('wmCustomRow').hidden = $('wmSource').value !== 'custom';
        if ($('wmSource').value === 'now') watermarkNow = new Date();
        draw();
      };
      $('wmCustom').oninput = draw;
      $('wmExtra').oninput = draw;
      $('wmPos').onchange = draw;
      $('wmColor').oninput = draw;
      $('wmAlpha').oninput = () => {
        $('wmAlphaOut').textContent = $('wmAlpha').value + '%';
        draw();
      };
      $('wmSize').oninput = () => {
        $('wmSizeOut').textContent = ['很小', '小', '中', '大', '特大'][+$('wmSize').value - 1];
        draw();
      };

      /* ---------- 指標操作 ---------- */
      const P = e => {
        const r = view.getBoundingClientRect();
        return [((e.clientX - r.left) * view.width) / r.width, ((e.clientY - r.top) * view.height) / r.height];
      };
      view.onpointerdown = e => {
        if (!work || !mode) return;
        const p = P(e);
        if (mode === 'pick') {
          wand(p);
          return;
        }
        down = true;
        view.setPointerCapture(e.pointerId);
        if (mode === 'crop') {
          cs = p;
          sel = null;
        } else {
          push();
          last = p;
          brush(p, p);
        }
      };
      view.onpointermove = e => {
        if (!down) return;
        const p = P(e);
        if (mode === 'crop') {
          const W = view.width,
            H = view.height,
            ar = +$('ratio').value;
          const x2 = clamp(p[0], 0, W),
            y2 = clamp(p[1], 0, H),
            dx = x2 - cs[0],
            dy = y2 - cs[1];
          let w = Math.abs(dx),
            h = Math.abs(dy);
          if (ar) {
            if (w / Math.max(h, 0.001) > ar) h = w / ar;
            else w = h * ar;
          }
          if (ar && w > 0 && h > 0) {
            const maxW = dx < 0 ? cs[0] : W - cs[0],
              maxH = dy < 0 ? cs[1] : H - cs[1];
            const factor = Math.min(1, maxW / w, maxH / h);
            w *= factor;
            h *= factor;
          } else {
            w = Math.min(w, dx < 0 ? cs[0] : W - cs[0]);
            h = Math.min(h, dy < 0 ? cs[1] : H - cs[1]);
          }
          sel = { x: dx < 0 ? cs[0] - w : cs[0], y: dy < 0 ? cs[1] - h : cs[1], w, h };
          draw();
        } else {
          brush(last, p);
          last = p;
        }
      };
      view.onpointerup = view.onpointercancel = () => {
        down = false;
      };

      function brush(a, b) {
        const k = view.width / view.getBoundingClientRect().width,
          r = (+$('bs').value / 2) * k,
          x = work.getContext('2d'),
          n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (r / 3)));
        for (let i = 1; i <= n; i++) {
          const px = a[0] + ((b[0] - a[0]) * i) / n,
            py = a[1] + ((b[1] - a[1]) * i) / n;
          x.save();
          x.beginPath();
          x.arc(px, py, r, 0, 7);
          if (mode === 'erase') {
            x.globalCompositeOperation = 'destination-out';
            x.fill();
          } else {
            x.clip();
            x.clearRect(0, 0, work.width, work.height);
            x.drawImage(ref, 0, 0);
          }
          x.restore();
        }
        draw();
      }

      async function wand(point) {
        push();
        const w = work.width, h = work.height, x = work.getContext('2d');
        const px = Math.max(0, Math.min(w - 1, point[0] | 0));
        const py = Math.max(0, Math.min(h - 1, point[1] | 0));
        const tolerance = +$('tol').value * 3;
        const contiguous = $('contig').checked;
        if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
          let sourceBitmap;
          try {
            say('點色去背背景運算中…');
            sourceBitmap = await createImageBitmap(work);
            const result = await imageWorkerRequest({
              mode: 'wand-bitmap', bitmap: sourceBitmap, px, py, tolerance, contiguous
            }, [sourceBitmap]);
            x.clearRect(0, 0, w, h);
            x.drawImage(result.bitmap, 0, 0);
            result.bitmap.close();
            draw();
            say(`點色去背完成（移除 ${result.changed.toLocaleString()} 個像素）`);
            return;
          } catch (workerError) {
            console.warn('點色去背 Worker 無法使用，改用相容處理：', workerError);
            if (sourceBitmap && sourceBitmap.close) { try { sourceBitmap.close(); } catch (_) {} }
          }
        }
        // 備援路徑：僅在 Worker 不可用時才於主執行緒讀取像素。
        const fallback = x.getImageData(0, 0, w, h), d = fallback.data;
        const i0 = (py * w + px) * 4, r = d[i0], g = d[i0 + 1], b = d[i0 + 2];
        const ok = i => d[i + 3] > 0 && Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) <= tolerance;
        if (contiguous) {
          const st = [py * w + px], seen = new Uint8Array(w * h);
          while (st.length) {
            const p = st.pop(); if (seen[p]) continue; seen[p] = 1;
            const i = p * 4; if (!ok(i)) continue; d[i + 3] = 0;
            const cx = p % w; if (cx > 0) st.push(p - 1); if (cx < w - 1) st.push(p + 1);
            if (p >= w) st.push(p - w); if (p < w * h - w) st.push(p + w);
          }
        } else for (let i = 0; i < d.length; i += 4) if (ok(i)) d[i + 3] = 0;
        x.putImageData(fallback, 0, 0); draw();
      }

      /* ---------- AI 去背 ---------- */
      $('ai').onclick = async () => {
        if (!work) return;
        const btn = $('ai');
        btn.disabled = true;
        say('載入 AI 模型中…（首次需下載，請稍候）');
        try {
          const { removeBackground } = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
          const blob = await new Promise(r => work.toBlob(r, 'image/png'));
          const out = await removeBackground(blob, {
            progress: (key, cur, tot) => {
              say(`處理中：${key.replace('fetch:', '下載 ')} ${tot ? Math.round((cur / tot) * 100) + '%' : ''}`);
            },
          });
          const bm = await createImageBitmap(out);
          push();
          const n = mk(work.width, work.height);
          n.getContext('2d').drawImage(bm, 0, 0, n.width, n.height);
          work = n;
          draw();
          say('去背完成。可用「還原筆刷」／「橡皮擦」修飾邊緣。');
        } catch (e) {
          console.error(e);
          say('AI 去背失敗：' + ((e && e.message) || e) + '（可改用「點色去背」；詳細錯誤請看 F12 Console）');
        }
        btn.disabled = false;
      };

      /* ---------- 幾何變換（work 與 ref 一起變） ---------- */
      function xf(fn) {
        push();
        work = fn(work);
        ref = fn(ref);
        sel = null;
        syncUI();
        draw();
      }
      const rot = d => c => {
        const n = mk(c.height, c.width),
          x = n.getContext('2d');
        x.translate(n.width / 2, n.height / 2);
        x.rotate((Math.PI / 2) * d);
        x.drawImage(c, -c.width / 2, -c.height / 2);
        return n;
      };
      const flip = (sx, sy) => c => {
        const n = mk(c.width, c.height),
          x = n.getContext('2d');
        x.translate(sx < 0 ? c.width : 0, sy < 0 ? c.height : 0);
        x.scale(sx, sy);
        x.drawImage(c, 0, 0);
        return n;
      };
      $('rl').onclick = () => xf(rot(-1));
      $('rr').onclick = () => xf(rot(1));
      $('fh').onclick = () => xf(flip(-1, 1));
      $('fv').onclick = () => xf(flip(1, -1));
      $('rw').oninput = () => {
        if ($('lock').checked) $('rh').value = Math.round(($('rw').value * work.height) / work.width);
      };
      $('rh').oninput = () => {
        if ($('lock').checked) $('rw').value = Math.round(($('rh').value * work.width) / work.height);
      };
      $('rs').onclick = () => {
        const w = Math.max(1, Math.min(8000, +$('rw').value | 0)),
          h = Math.max(1, Math.min(8000, +$('rh').value | 0));
        xf(c => {
          const n = mk(w, h),
            x = n.getContext('2d');
          x.imageSmoothingQuality = 'high';
          x.drawImage(c, 0, 0, w, h);
          return n;
        });
      };
      $('docrop').onclick = () => {
        if (!sel || sel.w < 2 || sel.h < 2) {
          say('請先在圖片上拖曳選取裁切範圍');
          return;
        }
        const x = Math.round(sel.x),
          y = Math.round(sel.y),
          w = Math.min(Math.round(sel.w), work.width - x),
          h = Math.min(Math.round(sel.h), work.height - y);
        xf(c => {
          const n = mk(w, h);
          n.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h);
          return n;
        });
        setMode('');
      };

      /* ---------- 背景色 ---------- */
      $('bgon').onclick = () => {
        bg = $('bgc').value;
        draw();
      };
      $('bgoff').onclick = () => {
        bg = null;
        draw();
      };
      $('bgc').oninput = () => {
        if (bg) {
          bg = $('bgc').value;
          draw();
        }
      };

      /* ---------- 調色 ---------- */
      const SL = [
        ['b', '亮度', 0, 200],
        ['c', '對比', 0, 200],
        ['s', '飽和度', 0, 300],
        ['h', '色相', -180, 180],
        ['bl', '模糊', 0, 20],
        ['g', '黑白', 0, 100],
        ['se', '復古褐', 0, 100],
      ];
      $('sliders').innerHTML = SL.map(
        ([k, n, a, b]) =>
          `<div class="sl"><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" value="${DEF[k]}"><output></output></div>`
      ).join('');
      const syncSl = () =>
        $('pane-edit').querySelectorAll('#sliders input').forEach(i => {
          i.value = F[i.dataset.k];
          i.nextElementSibling.textContent = i.value;
        });
      $('sliders').oninput = e => {
        F[e.target.dataset.k] = +e.target.value;
        syncSl();
        draw();
      };
      const PRE = {
        原圖: {},
        黑白: { g: 100 },
        復古: { se: 60, c: 110, s: 80 },
        鮮豔: { s: 160, c: 110 },
        冷調: { h: -20, s: 110 },
        暖調: { h: 15, se: 25 },
        反相: { inv: 100 },
      };
      $('presets').innerHTML = Object.keys(PRE)
        .map(k => `<button>${k}</button>`)
        .join('');
      $('presets').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        F = { ...DEF, ...PRE[b.textContent] };
        syncSl();
        draw();
      };
      $('rst').onclick = () => {
        F = { ...DEF };
        syncSl();
        draw();
      };
      syncSl();

      /* ---------- 匯出 ---------- */
      $('save').onclick = () => {
        if (!work) return;
        const type = $('fmt').value,
          n = mk(work.width, work.height),
          x = n.getContext('2d');
        if (bg || type === 'image/jpeg') {
          x.fillStyle = bg || '#fff';
          x.fillRect(0, 0, n.width, n.height);
        }
        x.filter = filt();
        x.drawImage(work, 0, 0);
        x.filter = 'none';
        paintWatermark(x, n.width, n.height);
        n.toBlob(
          b => {
            if (!b) {
              say('匯出失敗：瀏覽器無法產生圖片資料');
              return;
            }
            const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[type];
        Tools.download(b, `${fname}_edited.${ext}`);
            say('圖片已匯出' + ($('wmOn').checked ? '（含日期時間浮水印）' : ''));
          },
          type,
          +$('q').value / 100
        );
      };

      // ---- 右側工具窗格：可摺疊（狀態記在 localStorage） ----
      (function () {
        const col = $('pane-edit').querySelector('#ed > div:nth-child(2)');
        const secs = [...col.querySelectorAll(':scope > section')];
        const KEY = 'photo-editor-collapsed';
        let saved = [];
        try {
          saved = Tools.store.get(KEY, []);
        } catch (e) {}
        const save = () => {
          try {
            Tools.store.set(KEY, secs.filter(x => x.classList.contains('collapsed')).map(x => x.querySelector('h2').textContent.trim()));
          } catch (e) {}
        };
        const setC = (sec, c) => {
          sec.classList.toggle('collapsed', c);
          sec.querySelector('h2').setAttribute('aria-expanded', String(!c));
        };
        secs.forEach(sec => {
          const h = sec.querySelector('h2');
          if (!h) return;
          h.tabIndex = 0;
          h.setAttribute('role', 'button');
          const toggle = () => {
            setC(sec, !sec.classList.contains('collapsed'));
            save();
          };
          h.addEventListener('click', toggle);
          h.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggle();
            }
          });
          setC(sec, saved.includes(h.textContent.trim()));
        });
        const bar = document.createElement('div');
        bar.className = 'sec-tools';
        bar.innerHTML = '<button type="button" id="secOpen">全部展開</button><button type="button" id="secClose">全部摺疊</button>';
        col.insertBefore(bar, col.firstChild);
        bar.querySelector('#secOpen').onclick = () => {
          secs.forEach(x => setC(x, false));
          save();
        };
        bar.querySelector('#secClose').onclick = () => {
          secs.forEach(x => setC(x, true));
          save();
        };
      })();
})();
