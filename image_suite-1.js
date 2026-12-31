(function () {

      let items = [];
      const fmt = n => Tools.fmt.size(n);
      const isHeic = f => /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
      function list() {
        $('fileList').innerHTML = items
          .map(
            (it, i) =>
              `<div><span>${esc(it.file.name)}（${fmt(it.file.size)}）${it.out ? ` → <b class="ok">${fmt(it.out.size)}</b>（${it.w}×${it.h}，${it.out.size <= it.file.size ? '-' : '+'}${Math.abs(Math.round((1 - it.out.size / it.file.size) * 100))}%）` : ''}${it.err ? ' <b>失敗：' + esc(it.err) + '</b>' : ''}</span>${it.out ? `<button data-d="${i}">下載</button>` : ''}<button data-x="${i}">✕</button></div>`
          )
          .join('');
        $('go').disabled = !items.length;
        $('dl').style.display = items.some(x => x.out) ? '' : 'none';
      }
      function add(fs) {
        for (const f of fs)
          if (/^image\//.test(f.type) || isHeic(f) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) items.push({ file: f });
        list();
      }
      $('fin').onchange = e => {
        add(e.target.files);
        e.target.value = '';
      };
      const dz = $('dz');
      dz.onclick = e => {
        if (e.target !== $('fin')) $('fin').click();
      };
      Tools.dropzone(dz, $('fin'));
      $('clr').onclick = () => {
        items = [];
        list();
        $('b_msg').textContent = '';
      };
      $('b_q').oninput = () => ($('qv').textContent = $('b_q').value);
      $('b_rs').onchange = () => {
        const m = $('b_rs').value;
        $('ru').textContent = m === 'p' ? '%' : 'px';
        $('rv').value = m === 'p' ? 50 : 1920;
        $('rv').disabled = m === 'none';
      };
      $('fileList').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.x != null) {
          items.splice(+b.dataset.x, 1);
          list();
        } else {
          const it = items[+b.dataset.d];
          save(it.out, it.outName);
        }
      };
      function save(blob, name) {
        Tools.download(blob, name);
      }
      const loadHeic = () =>
        Tools.loadScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js', { global: 'heic2any', integrity: 'sha384-OTofQ0MEeiSgh62havBcemCIK0gqj809wX6UA0uPISNMRnR6NZyCdGzX3SbLrgwL' }).catch(() => {
          throw Error('HEIC 轉換元件載入失敗，請確認網路');
        });
      async function bitmap(f) {
        let src = f;
        if (isHeic(f)) {
          await loadHeic();
          src = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.95 });
          if (Array.isArray(src)) src = src[0];
        }
        try {
          return await createImageBitmap(src, { imageOrientation: 'from-image' });
        } catch (e) {
          return await createImageBitmap(src);
        }
      }
      const toBlob = (c, m, q) => new Promise(r => c.toBlob(r, m, q));
      function imageWorkerRequest(message, transfer = []) {
        return new Promise((resolve, reject) => {
          let worker;
          try { worker = ToolWorkers.create('workers/image_ops_worker.js'); }
          catch (e) { reject(e); return; }
          let done = false;
          const finish = (fn, value) => { if (done) return; done = true; worker.terminate(); fn(value); };
          worker.onmessage = e => {
            const m = e.data || {};
            if (m.type === 'progress') { const el = $('msg') || $('b_msg'); if (el) el.textContent = `點色去背處理中 ${Math.round((m.progress || 0) * 100)}%…`; }
            else if (m.type === 'done') finish(resolve, m);
            else if (m.type === 'error') finish(reject, Error(m.message || '圖片背景運算失敗'));
          };
          worker.onerror = e => finish(reject, Error(e.message || '圖片背景工作緒載入失敗'));
          worker.postMessage(message, transfer);
        });
      }
      async function run(it) {
        const bm = await bitmap(it.file);
        const f = $('b_fmt').value,
          t = it.file.type;
        const mime =
          f === 'keep'
            ? t === 'image/jpeg' || isHeic(it.file)
              ? 'image/jpeg'
              : t === 'image/webp'
                ? 'image/webp'
                : 'image/png'
            : 'image/' + f;
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
        if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
          try {
            const workerBitmap = await createImageBitmap(bm);
            const result = await imageWorkerRequest({
              mode: 'convert', bitmap: workerBitmap,
              options: {
                mime, background: $('b_bgc').value, quality: +$('b_q').value / 100,
                limit: (+$('tk').value || 0) * 1024, resizeMode: $('b_rs').value,
                resizeValue: +$('rv').value || 1, noUpscale: $('noup').checked,
                rotation: +$('rot').value, flipH: $('b_fh').checked, flipV: $('b_fv').checked
              }
            }, [workerBitmap]);
            it.out = result.blob;
            it.w = result.width;
            it.h = result.height;
            it.err = '';
            it.outName = it.file.name.replace(/\.[^.]+$/, '') + '_new.' + ext;
            if (bm.close) bm.close();
            return;
          } catch (workerError) {
            console.warn('圖片 Worker 無法使用，改用相容處理：', workerError);
          }
        }
        let w = bm.width,
          h = bm.height,
          k = 1;
        const mode = $('b_rs').value,
          v = +$('rv').value || 1;
        if (mode === 'long') k = v / Math.max(w, h);
        else if (mode === 'w') k = v / w;
        else if (mode === 'h') k = v / h;
        else if (mode === 'p') k = v / 100;
        if ($('noup').checked && k > 1) k = 1;
        const rot = +$('rot').value,
          c = document.createElement('canvas'),
          x = c.getContext('2d');
        function draw(s) {
          const dw = Math.max(1, Math.round(bm.width * k * s)),
            dh = Math.max(1, Math.round(bm.height * k * s));
          c.width = rot % 180 ? dh : dw;
          c.height = rot % 180 ? dw : dh;
          if (mime === 'image/jpeg') {
            x.fillStyle = $('b_bgc').value;
            x.fillRect(0, 0, c.width, c.height);
          }
          x.save();
          x.translate(c.width / 2, c.height / 2);
          x.rotate((rot * Math.PI) / 180);
          x.scale($('b_fh').checked ? -1 : 1, $('b_fv').checked ? -1 : 1);
          x.imageSmoothingQuality = 'high';
          x.drawImage(bm, -dw / 2, -dh / 2, dw, dh);
          x.restore();
        }
        const q0 = +$('b_q').value / 100,
          lim = (+$('tk').value || 0) * 1024;
        let s = 1,
          blob = null;
        draw(s);
        blob = await toBlob(c, mime, q0);
        if (!blob) throw new Error('瀏覽器無法產生圖片資料');
        if (lim) {
          let fitted = false;
          for (let n = 0; n < 24; n++) {
            let best = null;
            if (mime === 'image/png') {
              const candidate = await toBlob(c, mime);
              if (candidate && candidate.size <= lim) best = candidate;
            } else {
              let lo = 0.05,
                hi = q0;
              const lowBlob = await toBlob(c, mime, lo);
              if (lowBlob && lowBlob.size <= lim) best = lowBlob;
              for (let j = 0; j < 9; j++) {
                const quality = (lo + hi) / 2,
                  b = await toBlob(c, mime, quality);
                if (b && b.size <= lim) {
                  best = b;
                  lo = quality;
                } else hi = quality;
              }
            }
            if (best && best.size <= lim) {
              blob = best;
              fitted = true;
              break;
            }
            if (c.width <= 1 && c.height <= 1) break;
            s *= 0.8;
            draw(s);
          }
          if (!fitted) throw new Error(`降低畫質及解析度後仍無法達到 ${lim} bytes 上限；請提高上限或改用 JPG／WebP。`);
        }
        if (!blob) throw new Error('圖片輸出失敗');
        if (lim && blob.size > lim) throw new Error(`輸出檔仍超過大小限制（${fmt(blob.size)}）`);
        it.out = blob;
        it.w = c.width;
        it.h = c.height;
        it.err = '';
        it.outName = it.file.name.replace(/\.[^.]+$/, '') + '_new.' + ext;
      }
      $('go').onclick = async () => {
        $('go').disabled = true;
        let n = 0;
        for (const it of items) {
          $('b_msg').textContent = `處理中 ${++n}/${items.length}...`;
          try {
            await run(it);
          } catch (e) {
            it.out = null;
            it.err = e.message;
          }
        }
        $('b_msg').textContent = '完成';
        list();
      };
      $('dl').onclick = async () => {
        const ok = items.filter(x => x.out);
        if (ok.length === 1) return save(ok[0].out, ok[0].outName);
        const z = new JSZip(),
          used = {};
        for (const it of ok) {
          let nm = it.outName;
          if (used[nm]) {
            const p = nm.lastIndexOf('.');
            nm = nm.slice(0, p) + '_' + used[nm] + nm.slice(p);
          }
          used[it.outName] = (used[it.outName] || 0) + 1;
          z.file(nm, it.out);
        }
        save(await z.generateAsync({ type: 'blob' }), 'images.zip');
      };
})();
