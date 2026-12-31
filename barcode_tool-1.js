document.querySelectorAll('.tabs button').forEach(
        b =>
          (b.onclick = () => {
            document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
            document.querySelectorAll('.panel').forEach(q => q.classList.toggle('on', q.id === 'p-' + b.dataset.t));
            if (b.dataset.t !== 'scan') camOff();
          })
      );
      const D1 = ['code128', 'ean13', 'upca', 'code39'],
        hex = c => c.replace('#', '');
      let encMode = 'raw',
        cur = null;
      const enc = t => (encMode === 'utf8' ? unescape(encodeURIComponent(t)) : t);
      function opts(txt) {
        const f = $('fmt').value,
          o = {
            bcid: f,
            text: txt,
            scale: Math.max(1, +$('sc').value || 6),
            barcolor: hex($('fg').value),
            backgroundcolor: hex($('bg').value),
          };
        if (f === 'qrcode') o.eclevel = $('ec').value;
        if (D1.includes(f)) {
          o.height = +$('ht').value || 14;
          o.includetext = $('it').checked;
          o.textxalign = 'center';
        }
        return o;
      }
      function draw() {
        const t = $('txt').value;
        $('err').textContent = '';
        if (!t) {
          $('cv').width = $('cv').height = 10;
          $('size').textContent = '';
          cur = null;
          return;
        }
        try {
          const o = opts(enc(t)),
            c = document.createElement('canvas');
          bwipjs.toCanvas(c, o);
          const m = Math.round(Math.max(0, +$('mg').value || 0) * o.scale),
            out = $('cv');
          out.width = c.width + 2 * m;
          out.height = c.height + 2 * m;
          const x = out.getContext('2d');
          x.fillStyle = $('bg').value;
          x.fillRect(0, 0, out.width, out.height);
          x.drawImage(c, m, m);
          $('size').textContent = out.width + ' × ' + out.height + ' px';
          cur = { o, w: c.width, h: c.height, m };
        } catch (e) {
          cur = null;
          $('err').textContent = '無法產生：' + String((e && e.message) || e).replace(/^bwipp\.[^:]*:?\s*/, '');
        }
      }
      function fmtChange() {
        const f = $('fmt').value;
        $('r-ec').style.display = f === 'qrcode' ? '' : 'none';
        $('r-1d').style.display = D1.includes(f) ? '' : 'none';
        draw();
      }
      ['txt', 'ec', 'sc', 'mg', 'fg', 'bg', 'ht', 'it'].forEach(i => $(i).addEventListener('input', draw));
      $('fmt').onchange = fmtChange;
      function save(blob, name) {
        Tools.download(blob, name);
      }
      $('dpng').onclick = () => {
        if (cur) $('cv').toBlob(b => save(b, $('fmt').value + '.png'));
      };
      $('dsvg').onclick = () => {
        if (!cur) return;
        const { o, w, h, m } = cur,
          s = bwipjs.toSVG(o),
          vb = (s.match(/viewBox=["']([^"']+)["']/) || [])[1] || `0 0 ${w} ${h}`;
        const inner = s.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''),
          W = w + 2 * m,
          H = h + 2 * m;
        save(
          new Blob(
            [
              `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${$('bg').value}"/><svg x="${m}" y="${m}" width="${w}" height="${h}" viewBox="${vb}">${inner}</svg></svg>`,
            ],
            { type: 'image/svg+xml' }
          ),
          $('fmt').value + '.svg'
        );
      };
      // ---- 掃描 ----
      function decodeCanvas(c) {
        const h = new Map();
        h.set(ZXing.DecodeHintType.TRY_HARDER, true);
        const rd = new ZXing.MultiFormatReader();
        rd.setHints(h);
        const r = rd.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c))));
        return { text: r.getText(), fmt: ZXing.BarcodeFormat[r.getBarcodeFormat()] };
      }
      function show(r) {
        const d = document.createElement('div'),
          s = document.createElement('span'),
          b = document.createElement('button');
        s.textContent = '[' + r.fmt + '] ' + r.text;
        b.textContent = '複製';
        b.onclick = async () => {
          try {
            await Tools.copy(r.text);
            b.textContent = '已複製';
          } catch (e) {}
          setTimeout(() => (b.textContent = '複製'), 1500);
        };
        d.append(s, b);
        $('res').prepend(d);
      }
      async function scanFile(f) {
        $('smsg').textContent = '辨識中...';
        try {
          const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f));
          for (const lim of [2000, 1000, 600]) {
            const k = Math.min(1, lim / Math.max(bm.width, bm.height)),
              c = $('sc2');
            c.width = Math.round(bm.width * k);
            c.height = Math.round(bm.height * k);
            const x = c.getContext('2d');
            x.fillStyle = '#fff';
            x.fillRect(0, 0, c.width, c.height);
            x.drawImage(bm, 0, 0, c.width, c.height);
            try {
              show(decodeCanvas(c));
              $('smsg').textContent = '完成';
              return;
            } catch (e) {}
          }
          $('smsg').textContent = '找不到條碼（可試試更清晰、較大或對比較高的圖片）';
        } catch (e) {
          $('smsg').textContent = '失敗：' + e.message;
        }
      }
      $('fin').onchange = e => {
        const f = e.target.files[0];
        e.target.value = '';
        if (f) scanFile(f);
      };
      const dz = $('dz');
      dz.onclick = e => {
        if (e.target !== $('fin')) $('fin').click();
      };
      Tools.dropzone(dz, $('fin'), { strict: true });
      let stream = null,
        timer = null;
      function camOff() {
        clearInterval(timer);
        if (stream) stream.getTracks().forEach(t => t.stop());
        stream = null;
        $('vid').style.display = 'none';
        $('cam').textContent = '開啟相機掃描';
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && stream) {
          camOff();
          $('smsg').textContent = '已切到背景，相機掃描已停止；回來後請重新開啟。';
        }
      });
      $('cam').onclick = async () => {
        if (stream) return camOff();
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
          const v = $('vid');
          v.srcObject = stream;
          v.style.display = 'block';
          await v.play();
          $('cam').textContent = '關閉相機';
          $('smsg').textContent = '請將條碼對準鏡頭';
          timer = setInterval(() => {
            if (!v.videoWidth) return;
            const c = $('sc2');
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            c.getContext('2d').drawImage(v, 0, 0);
            try {
              show(decodeCanvas(c));
              $('smsg').textContent = '已掃描到內容';
              camOff();
            } catch (e) {}
          }, 200);
        } catch (e) {
          camOff();
          $('smsg').textContent = '無法開啟相機：' + (e.name === 'NotAllowedError' ? '未允許相機權限' : e.message);
        }
      };
      // ---- 批次產生 ----
      function build(t) {
        const o = opts(enc(t)),
          c = document.createElement('canvas');
        bwipjs.toCanvas(c, o);
        const m = Math.round(Math.max(0, +$('mg').value || 0) * o.scale),
          out = document.createElement('canvas');
        out.width = c.width + 2 * m;
        out.height = c.height + 2 * m;
        const x = out.getContext('2d');
        x.fillStyle = $('bg').value;
        x.fillRect(0, 0, out.width, out.height);
        x.drawImage(c, m, m);
        return { out, o, w: c.width, h: c.height, m };
      }
      function svgOf({ o, w, h, m }) {
        const s = bwipjs.toSVG(o),
          vb = (s.match(/viewBox=["']([^"']+)["']/) || [])[1] || `0 0 ${w} ${h}`,
          inner = s.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''),
          W = w + 2 * m,
          H = h + 2 * m;
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${$('bg').value}"/><svg x="${m}" y="${m}" width="${w}" height="${h}" viewBox="${vb}">${inner}</svg></svg>`;
      }
      $('bgo').onclick = async () => {
        const L = $('bt')
          .value.split(/\r?\n/)
          .map(s => s.trim())
          .filter(Boolean);
        if (!L.length) {
          $('bmsg').textContent = '請輸入內容';
          return;
        }
        $('bgo').disabled = true;
        const z = new JSZip(),
          used = {},
          rows = ['序號,內容,檔名'],
          bad = [],
          ext = $('bf').value,
          pad = String(L.length).length,
          mode = $('bn').value;
        const safe = s => s.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'x',
          q = s => '"' + s.replace(/"/g, '""') + '"';
        let ok = 0;
        for (let i = 0; i < L.length; i++) {
          $('bmsg').textContent = `處理中 ${i + 1}/${L.length}...`;
          try {
            const r = build(L[i]),
              no = String(i + 1).padStart(pad, '0');
            let base = mode === 'seq' ? no : mode === 'txt' ? safe(L[i]) : no + '_' + safe(L[i]);
            if (used[base]) {
              used[base]++;
              base += '_' + used[base];
            } else used[base] = 1;
            const nm = base + '.' + ext;
            z.file(nm, ext === 'png' ? await new Promise(res => r.out.toBlob(res)) : svgOf(r));
            rows.push([i + 1, q(L[i]), q(nm)].join(','));
            ok++;
          } catch (e) {
            bad.push(`第 ${i + 1} 筆「${L[i]}」：${String((e && e.message) || e).replace(/^bwipp\.[^:]*:?\s*/, '')}`);
          }
          if (i % 20 === 19) await new Promise(r => setTimeout(r));
        }
        if (!ok) {
          $('bmsg').textContent = '全部失敗：' + bad[0];
          $('bgo').disabled = false;
          return;
        }
        z.file('index.csv', '\uFEFF' + rows.join('\r\n'));
        if (bad.length) z.file('errors.txt', bad.join('\n'));
        save(await z.generateAsync({ type: 'blob' }), 'barcodes.zip');
        $('bmsg').textContent = `完成：${ok} 個` + (bad.length ? `，失敗 ${bad.length} 個（詳見 zip 內 errors.txt）` : '');
        $('bgo').disabled = false;
      };
      // ---- 啟動：偵測 bwip-js 對中文的編碼方式，確保 QR 內容以 UTF-8 掃出正確文字 ----
      (function () {
        try {
          for (const mode of ['raw', 'utf8']) {
            const t = mode === 'utf8' ? unescape(encodeURIComponent('中文')) : '中文',
              c = document.createElement('canvas');
            bwipjs.toCanvas(c, { bcid: 'qrcode', text: t, scale: 4 });
            const o = document.createElement('canvas');
            o.width = c.width + 64;
            o.height = c.height + 64;
            const x = o.getContext('2d');
            x.fillStyle = '#fff';
            x.fillRect(0, 0, o.width, o.height);
            x.drawImage(c, 32, 32);
            try {
              if (decodeCanvas(o).text === '中文') {
                encMode = mode;
                break;
              }
            } catch (e) {}
          }
        } catch (e) {}
        fmtChange();
      })();
