const te = new TextEncoder();
      /* ---------- 通用 ---------- */
      function bytesToB64(u) {
        let s = [];
        for (let i = 0; i < u.length; i += 30000) s.push(btoa(String.fromCharCode.apply(null, u.subarray(i, i + 30000))));
        return s.join('');
      }
      function b64ToBytes(s) {
        s = s.replace(/[\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
        if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('含有非 Base64 字元');
        s = s.replace(/=+$/, '');
        if (s.length % 4 === 1) throw new Error('Base64 長度不正確');
        s += '='.repeat((4 - (s.length % 4)) % 4);
        const b = atob(s),
          u = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        return u;
      }
      const utf8 = u => new TextDecoder('utf-8', { fatal: true }).decode(u);
      const size = n => Tools.fmt.size(n);
      const copy = async (t, b) => {
        try {
          await Tools.copy(t);
          const o = b.textContent;
          b.textContent = '已複製';
          setTimeout(() => (b.textContent = o), 1200);
        } catch (e) {}
      };
      function dl(blob, name) {
        Tools.download(blob, name);
      }
      document.querySelectorAll('#tabs button').forEach(
        b =>
          (b.onclick = () => {
            document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
            document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === b.dataset.p));
          })
      );

      /* ---------- 文字編解碼 ---------- */
      const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      const rot = (s, n) =>
        s.replace(/[a-z]/gi, c => {
          const b = c <= 'Z' ? 65 : 97;
          return String.fromCharCode(((c.charCodeAt(0) - b + n) % 26) + b);
        });
      const hx = u => [...u].map(x => x.toString(16).padStart(2, '0'));
      const CODECS = {
        b64: {
          n: 'Base64',
          e: s => bytesToB64(te.encode(s)),
          db: s => b64ToBytes(extractB64(s)),
          h: '標準 Base64。解碼時支援 Data URI、<img> 標籤，可還原成圖片、PDF、音訊、執行檔等檔案並預覽、下載。',
        },
        b64u: {
          n: 'Base64URL',
          e: s => bytesToB64(te.encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
          db: s => b64ToBytes(extractB64(s)),
          h: 'URL／JWT 常用，以 - _ 取代 + /，不補 =。',
        },
        b32: {
          n: 'Base32',
          e: s => {
            const u = te.encode(s);
            let bits = '',
              o = '';
            u.forEach(x => (bits += x.toString(2).padStart(8, '0')));
            for (let i = 0; i < bits.length; i += 5) o += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
            return o + '='.repeat((8 - (o.length % 8)) % 8);
          },
          db: s => {
            s = s.replace(/[\s=]/g, '').toUpperCase();
            let bits = '';
            for (const c of s) {
              const i = B32.indexOf(c);
              if (i < 0) throw new Error('含有非 Base32 字元');
              bits += i.toString(2).padStart(5, '0');
            }
            const u = [];
            for (let i = 0; i + 8 <= bits.length; i += 8) u.push(parseInt(bits.slice(i, i + 8), 2));
            return new Uint8Array(u);
          },
          h: 'RFC 4648 Base32，常見於 TOTP 金鑰。',
        },
        hex: {
          n: '十六進位 Hex',
          e: s => hx(te.encode(s)).join(' '),
          db: s => {
            s = s.replace(/0x|[\s,:]/gi, '');
            if (/[^0-9a-f]/i.test(s) || s.length % 2) throw new Error('不是有效的 Hex');
            return Uint8Array.from(s.match(/../g) || [], x => parseInt(x, 16));
          },
          h: '每個位元組兩位十六進位。',
        },
        bin: {
          n: '二進位 Binary',
          e: s => [...te.encode(s)].map(x => x.toString(2).padStart(8, '0')).join(' '),
          db: s => {
            s = s.replace(/\s/g, '');
            if (/[^01]/.test(s) || s.length % 8) throw new Error('不是有效的二進位（需為 8 的倍數）');
            return Uint8Array.from(s.match(/.{8}/g) || [], x => parseInt(x, 2));
          },
          h: '每個位元組 8 位元。',
        },
        url: {
          n: 'URL 百分比編碼',
          e: s => encodeURIComponent(s),
          d: s => decodeURIComponent(s.replace(/\+/g, ' ')),
          h: 'encodeURIComponent，空白會變 %20；解碼時 + 視為空白。',
        },
        html: {
          n: 'HTML 實體',
          e: s =>
            s
              .replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
              .replace(/[^\x00-\x7f]/gu, c => '&#x' + c.codePointAt(0).toString(16).toUpperCase() + ';'),
          d: s => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent,
          h: '特殊符號與非 ASCII 字元轉成 &#x…;，解碼支援 &amp; 等具名實體。',
        },
        uni: {
          n: 'Unicode 跳脫 \\uXXXX',
          e: s => s.replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')),
          d: s =>
            s
              .replace(/\\u\{([0-9a-f]+)\}/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
              .replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))),
          h: 'JavaScript／JSON 字串常見；解碼也支援 \\u{1F600}。',
        },
        qp: {
          n: 'Quoted-Printable',
          e: s =>
            [...te.encode(s)]
              .map(x =>
                (x > 32 && x < 127 && x !== 61) || x === 32 ? String.fromCharCode(x) : '=' + x.toString(16).toUpperCase().padStart(2, '0')
              )
              .join('')
              .replace(/\n/g, '\n'),
          d: s => {
            s = s.replace(/=\r?\n/g, '');
            const o = [];
            for (let i = 0; i < s.length; i++) {
              if (s[i] === '=' && /^[0-9a-f]{2}$/i.test(s.substr(i + 1, 2))) {
                o.push(parseInt(s.substr(i + 1, 2), 16));
                i += 2;
              } else o.push(...te.encode(s[i]));
            }
            return utf8(Uint8Array.from(o));
          },
          h: '電子郵件內文常見。',
        },
        rot13: { n: 'ROT13', e: s => rot(s, 13), d: s => rot(s, 13), h: '只位移英文字母，編碼與解碼相同（不是加密）。' },
        esc: {
          n: 'JSON 字串跳脫',
          e: s => JSON.stringify(s).slice(1, -1),
          d: s => JSON.parse('"' + s.replace(/"/g, '\\"').replace(/\\\\"/g, '\\"') + '"'),
          h: '換行、引號、反斜線轉成 \\n \\" \\\\。',
        },
      };
      let hintMime = '';
      function extractB64(s) {
        hintMime = '';
        const m = s.match(/data:([^;,"'<>]*)(?:;[^,"'<>]*)?,([^"')<>]+)/i);
        if (m) {
          hintMime = m[1];
          return m[2];
        }
        return s;
      }
      for (const k of Object.keys(CODECS)) {
        const c = CODECS[k];
        if (c.db) c.d = s => utf8(c.db(s));
      }
      $('fmt').innerHTML = Object.entries(CODECS)
        .map(([k, v]) => `<option value="${k}">${v.n}</option>`)
        .join('');
      const hint = () => ($('thint').textContent = CODECS[$('fmt').value].h);
      hint();
      $('fmt').onchange = hint;
      let D = null,
        pu = null,
        binOut = false;
      function clearRes() {
        if (pu) {
          URL.revokeObjectURL(pu);
          pu = null;
        }
        D = null;
        binOut = false;
        $('tprev').innerHTML = '';
        $('tinfo').style.display = $('tact').style.display = 'none';
      }
      function showBytes(u) {
        const t = sniff(u);
        let ext = t.e,
          mt = t.m;
        if (hintMime && (t.e === 'bin' || t.e === 'txt')) {
          mt = hintMime;
          ext = (hintMime.split('/')[1] || 'bin').split('+')[0].replace('plain', 'txt').replace('jpeg', 'jpg');
        }
        D = { u, mt, ext };
        const isText = ['txt', 'json', 'html', 'svg'].includes(t.e);
        binOut = !isText;
        if (isText) {
          const LIM = 200000;
          const preview = utf8(u.subarray(0, Math.min(u.length, LIM)));
          $('tout').value = u.length > LIM ? preview + '\n…（大型文字檔僅預覽前 200,000 位元組；下載仍為完整檔案）' : preview;
        } else $('tout').value = `（${t.n}，${size(u.length)}，不是文字；請看下方預覽，或下載檔案）`;
        $('tinfo').style.display = $('tact').style.display = '';
        $('tinfo').innerHTML = `偵測結果：<b>${t.n}</b>｜大小 ${size(u.length)}｜MIME：${mt}`;
        if (!$('tname').dataset.u) $('tname').value = 'decoded.' + ext;
        pu = URL.createObjectURL(new Blob([u], { type: mt }));
        const p = $('tprev');
        if (t.e === 'svg' || (mt.startsWith('image/') && mt !== 'image/heic')) p.innerHTML = `<img src="${pu}" alt="預覽">`;
        else if (mt.startsWith('audio/')) p.innerHTML = `<audio controls src="${pu}"></audio>`;
        else if (mt.startsWith('video/')) p.innerHTML = `<video controls src="${pu}"></video>`;
        else if (mt === 'application/pdf') p.innerHTML = `<iframe src="${pu}" title="PDF 預覽"></iframe>`;
        else if (/executable|mach|java-vm|wasm|portable/.test(mt))
          p.innerHTML =
            '<div class="warn" style="text-align:left">這是可執行檔，已停用預覽。請先確認來源可信，再下載；建議先用防毒軟體掃描，且不要直接執行。</div>';
        else if (binOut) p.innerHTML = '<p class="tip">此類型無法在瀏覽器預覽，請直接下載。</p>';
      }
      async function showBlob(blob) {
        const fullForSmall = blob.size <= 2 * 1048576;
        const first = new Uint8Array(await blob.slice(0, fullForSmall ? blob.size : 262144).arrayBuffer());
        let sample = first;
        if (blob.size > 524288 && first[0] === 0x50 && first[1] === 0x4b) {
          const tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 262144)).arrayBuffer());
          sample = new Uint8Array(first.length + tail.length);
          sample.set(first); sample.set(tail, first.length);
        }
        const t = sniff(sample, blob.size);
        let ext = t.e, mt = t.m;
        if (hintMime && (t.e === 'bin' || t.e === 'txt')) {
          mt = hintMime;
          ext = (hintMime.split('/')[1] || 'bin').split('+')[0].replace('plain', 'txt').replace('jpeg', 'jpg');
        }
        D = { u: blob, mt, ext };
        const isText = ['txt', 'json', 'html', 'svg'].includes(t.e);
        binOut = !isText;
        if (isText) {
          const LIM = 200000;
          const previewBytes = new Uint8Array(await blob.slice(0, LIM).arrayBuffer());
          const preview = utf8(previewBytes);
          $('tout').value = blob.size > LIM ? preview + '\n…（大型文字檔僅預覽前 200,000 位元組；下載仍為完整檔案）' : preview;
        } else $('tout').value = `（${t.n}，${size(blob.size)}，不是文字；請看下方預覽，或下載檔案）`;
        $('tinfo').style.display = $('tact').style.display = '';
        $('tinfo').innerHTML = `偵測結果：<b>${t.n}</b>｜大小 ${size(blob.size)}｜MIME：${mt}`;
        if (!$('tname').dataset.u) $('tname').value = 'decoded.' + ext;
        pu = URL.createObjectURL(blob);
        const p = $('tprev');
        if (t.e === 'svg' || (mt.startsWith('image/') && mt !== 'image/heic')) p.innerHTML = `<img src="${pu}" alt="預覽">`;
        else if (mt.startsWith('audio/')) p.innerHTML = `<audio controls src="${pu}"></audio>`;
        else if (mt.startsWith('video/')) p.innerHTML = `<video controls src="${pu}"></video>`;
        else if (mt === 'application/pdf') p.innerHTML = `<iframe src="${pu}" title="PDF 預覽"></iframe>`;
        else if (/executable|mach|java-vm|wasm|portable/.test(mt)) p.innerHTML = '<div class="warn" style="text-align:left">這是可執行檔，已停用預覽。請先確認來源可信，再下載；建議先用防毒軟體掃描，且不要直接執行。</div>';
        else if (binOut) p.innerHTML = '<p class="tip">此類型無法在瀏覽器預覽，請直接下載。</p>';
      }
      async function decodeBase64Worker(raw) {
        if (typeof Worker === 'undefined') return b64ToBytes(raw);
        const worker = ToolWorkers.create('workers/codec_worker.js');
        const blob = new Blob([raw], { type: 'text/plain' });
        return new Promise((resolve, reject) => {
          worker.onmessage = e => {
            const m = e.data || {};
            if (m.type === 'progress') $('terr').textContent = `背景解碼中 ${Math.round((m.progress || 0) * 100)}%…`;
            else if (m.type === 'decoded') { worker.terminate(); resolve(m.blob); }
            else if (m.type === 'error') { worker.terminate(); reject(Error(m.message || 'Base64 解碼失敗')); }
          };
          worker.onerror = e => { worker.terminate(); reject(Error(e.message || 'Base64 Worker 載入失敗')); };
          worker.postMessage({ type: 'decode-blob', id: 1, blob });
        });
      }
      async function run(m) {
        $('terr').textContent = '';
        clearRes();
        let k = $('fmt').value;
        if (m === 'd' && k !== 'b64' && k !== 'b64u' && /data:[^,]*;base64,/i.test($('tin').value)) {
          k = 'b64'; $('fmt').value = k; hint();
        }
        const c = CODECS[k];
        try {
          hintMime = '';
          if (m === 'd' && c.db && (k === 'b64' || k === 'b64u') && $('tin').value.length >= 1000000) {
            const raw = extractB64($('tin').value);
            try { await showBlob(await decodeBase64Worker(raw)); }
            catch (workerError) { console.warn('Base64 Worker 失敗，改用主執行緒備援：', workerError); showBytes(c.db($('tin').value)); }
          } else if (m === 'd' && c.db) showBytes(c.db($('tin').value));
          else $('tout').value = c[m]($('tin').value);
        } catch (e) {
          $('tout').value = '';
          $('terr').textContent = '失敗：' + (e.message || '輸入格式不正確');
        }
      }
      $('enc').onclick = () => run('e');
      $('dec').onclick = () => run('d');
      $('swp').onclick = () => {
        if (binOut) {
          $('terr').textContent = '輸出是檔案，無法移到輸入';
          return;
        }
        $('tin').value = $('tout').value;
        $('tout').value = '';
        clearRes();
      };
      $('tcopy').onclick = e => {
        if (!binOut) copy($('tout').value, e.target);
      };
      $('tname').oninput = () => ($('tname').dataset.u = 1);
      $('tsave').onclick = () => D && dl(D.u instanceof Blob ? D.u : new Blob([D.u], { type: D.mt }), $('tname').value.trim() || 'decoded.' + D.ext);
      $('tfile').onchange = async e => {
        const f = e.target.files[0];
        if (f) {
          $('tin').value = await f.text();
          e.target.value = '';
          run('d');
        }
      };
      $('tclr').onclick = () => {
        $('tin').value = $('tout').value = '';
        $('terr').textContent = '';
        $('tname').value = '';
        $('tname').dataset.u = '';
        clearRes();
      };

      /* ---------- 檔案 → Base64（串流切片＋Worker） ---------- */
      let F = null, base64Job = 0;
      function* base64OutputChunks(file, parts, mode) {
        const mime = file.type || 'application/octet-stream';
        if (mode === 'uri') yield `data:${mime};base64,`;
        if (mode === 'html') yield `<img src="data:${mime};base64,`;
        let col = 0;
        for (let i = 0; i < parts.length; i++) {
          let part = parts[i];
          if (mode === 'url') {
            part = part.replace(/\+/g, '-').replace(/\//g, '_');
            if (i === parts.length - 1) part = part.replace(/=+$/, '');
            if (part) yield part;
          } else if (mode === 'wrap') {
            let pos = 0;
            while (pos < part.length) {
              const take = Math.min(76 - col, part.length - pos);
              yield part.slice(pos, pos + take);
              pos += take; col += take;
              if (col === 76) { yield '\n'; col = 0; }
            }
          } else if (part) yield part;
        }
        if (mode === 'html') yield '" alt="">';
      }
      function base64OutputLength(file, encodedLength, mode) {
        let n = encodedLength;
        if (mode === 'url') n -= file.size % 3 === 1 ? 2 : file.size % 3 === 2 ? 1 : 0;
        if (mode === 'wrap') n += Math.floor(encodedLength / 76);
        const mime = file.type || 'application/octet-stream';
        if (mode === 'uri') n += (`data:${mime};base64,`).length;
        if (mode === 'html') n += (`<img src="data:${mime};base64,`).length + '" alt="">'.length;
        return n;
      }
      function previewBase64(file, parts, mode, limit) {
        let out = '';
        for (const part of base64OutputChunks(file, parts, mode)) {
          if (out.length >= limit) break;
          out += part.slice(0, limit - out.length);
        }
        return out;
      }
      function showF() {
        if (!F) return;
        const mode = $('fmode').value, rawLength = Math.ceil(F.file.size / 3) * 4;
        const total = base64OutputLength(F.file, rawLength, mode), LIM = 200000;
        $('fout').style.display = $('fopt').style.display = '';
        $('fout').value = previewBase64(F.file, F.parts, mode, LIM) + (total > LIM ? '\n…（內容過長，這裡只顯示前 ' + LIM.toLocaleString() + ' 字元；「複製」與「下載」仍為完整內容）' : '');
        $('fnote').textContent = `編碼後 ${total.toLocaleString()} 字元，約為原檔的 ${((total / Math.max(F.file.size, 1)) * 100).toFixed(0)}%。完整資料以分段方式保留。`;
      }
      async function doFile(f) {
        if (!f) return;
        const job = ++base64Job;
        $('finfo').style.display = '';
        $('finfo').textContent = '準備背景分段編碼…';
        const parts = [];
        if (typeof Worker !== 'undefined') {
          let worker;
          try { worker = ToolWorkers.create('workers/codec_worker.js'); }
          catch (e) { worker = null; }
          if (worker) {
            try { await new Promise((resolve, reject) => {
              worker.onmessage = e => {
                if (job !== base64Job) { worker.terminate(); resolve(); return; }
                const m = e.data || {};
                if (m.type === 'progress') $('finfo').textContent = `背景編碼中 ${Math.round((m.progress || 0) * 100)}%…`;
                else if (m.type === 'chunk') parts.push(m.part);
                else if (m.type === 'done') { worker.terminate(); resolve(); }
                else if (m.type === 'error') { worker.terminate(); reject(Error(m.message)); }
              };
              worker.onerror = e => { worker.terminate(); reject(Error(e.message || 'Base64 Worker 載入失敗')); };
              worker.postMessage({ type: 'encode-file', id: job, file: f, chunkSize: 3 * 1024 * 1024 });
            }); } catch (workerError) {
              console.warn('Base64 Worker 失敗，改用相容處理：', workerError);
              parts.length = 0;
              const u = new Uint8Array(await f.arrayBuffer()), raw = bytesToB64(u);
              for (let i = 0; i < raw.length; i += 128 * 1024) parts.push(raw.slice(i, i + 128 * 1024));
            }
          } else {
            const u = new Uint8Array(await f.arrayBuffer());
            const raw = bytesToB64(u);
            for (let i = 0; i < raw.length; i += 128 * 1024) parts.push(raw.slice(i, i + 128 * 1024));
          }
        } else {
          const u = new Uint8Array(await f.arrayBuffer());
          const raw = bytesToB64(u);
          for (let i = 0; i < raw.length; i += 128 * 1024) parts.push(raw.slice(i, i + 128 * 1024));
        }
        if (job !== base64Job) return;
        F = { file: f, parts };
        $('finfo').textContent = `${f.name}｜${f.type || '未知類型'}｜${size(f.size)}`;
        showF();
      }
      $('ffile').onchange = e => doFile(e.target.files[0]);
      const dz = $('fdrop');
      Tools.dropzone(dz, $('ffile'), { hover: 'over' });
      $('fmode').onchange = showF;
      $('fclr').onclick = () => {
        ++base64Job;
        F = null;
        $('ffile').value = '';
        $('finfo').style.display = $('fopt').style.display = $('fout').style.display = 'none';
        $('fout').value = $('fnote').textContent = '';
      };
      $('fcopy').onclick = e => {
        if (!F) return;
        const text = Array.from(base64OutputChunks(F.file, F.parts, $('fmode').value)).join('');
        copy(text, e.target);
      };
      $('fsave').onclick = () => {
        if (!F) return;
        dl(new Blob(Array.from(base64OutputChunks(F.file, F.parts, $('fmode').value)), { type: 'text/plain;charset=utf-8' }), F.file.name + '.base64.txt');
      };

      /* ---------- Base64 → 檔案 ---------- */
      const SIG = [
        ['89504E47', 'png', 'image/png', 'PNG 圖片'],
        ['FFD8FF', 'jpg', 'image/jpeg', 'JPEG 圖片'],
        ['47494638', 'gif', 'image/gif', 'GIF 圖片'],
        ['25504446', 'pdf', 'application/pdf', 'PDF 文件'],
        ['504B0304', 'zip', 'application/zip', 'ZIP／Office 壓縮檔（docx、xlsx、pptx、apk、jar 皆同格式）'],
        ['52617221', 'rar', 'application/vnd.rar', 'RAR 壓縮檔'],
        ['377ABCAF', '7z', 'application/x-7z-compressed', '7-Zip 壓縮檔'],
        ['1F8B08', 'gz', 'application/gzip', 'GZIP 壓縮檔'],
        ['4F676753', 'ogg', 'audio/ogg', 'OGG 音訊'],
        ['664C6143', 'flac', 'audio/flac', 'FLAC 音訊'],
        ['494433', 'mp3', 'audio/mpeg', 'MP3 音訊'],
        ['FFFB', 'mp3', 'audio/mpeg', 'MP3 音訊'],
        ['FFF3', 'mp3', 'audio/mpeg', 'MP3 音訊'],
        ['1A45DFA3', 'webm', 'video/webm', 'WebM／MKV 影片'],
        ['4D5A', 'exe', 'application/vnd.microsoft.portable-executable', 'Windows 執行檔 (EXE／DLL)'],
        ['7F454C46', 'elf', 'application/x-executable', 'Linux ELF 執行檔'],
        ['CAFEBABE', 'class', 'application/java-vm', 'Java class／Mach-O Universal'],
        ['CFFAEDFE', 'macho', 'application/x-mach-binary', 'macOS Mach-O 執行檔'],
        ['0061736D', 'wasm', 'application/wasm', 'WebAssembly'],
        ['53514C69746520666F726D6174203300', 'sqlite', 'application/vnd.sqlite3', 'SQLite 資料庫'],
        ['424D', 'bmp', 'image/bmp', 'BMP 圖片'],
        ['00000100', 'ico', 'image/x-icon', 'ICO 圖示'],
        ['D0CF11E0', 'doc', 'application/msword', '舊版 Office 文件 (doc／xls／ppt)'],
        ['7B5C72746631', 'rtf', 'application/rtf', 'RTF 文件'],
        ['774F4646', 'woff', 'font/woff', 'WOFF 字型'],
        ['774F4632', 'woff2', 'font/woff2', 'WOFF2 字型'],
      ];
      function zipKind(u, d) {
        // docx／xlsx／pptx／apk／jar 等都是 ZIP，從內部檔名判斷
        const L = new TextDecoder('latin1'),
          z = u.length > 524288 ? L.decode(u.subarray(0, 262144)) + L.decode(u.subarray(u.length - 262144)) : L.decode(u);
        const K = [
          ['word/', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word 文件 (docx)'],
          ['xl/', 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel 活頁簿 (xlsx)'],
          ['ppt/', 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint 簡報 (pptx)'],
          ['AndroidManifest.xml', 'apk', 'application/vnd.android.package-archive', 'Android 安裝檔 (apk)'],
          ['application/epub+zip', 'epub', 'application/epub+zip', 'EPUB 電子書'],
          ['vnd.oasis.opendocument.text', 'odt', 'application/vnd.oasis.opendocument.text', 'OpenDocument 文件 (odt)'],
          ['vnd.oasis.opendocument.spreadsheet', 'ods', 'application/vnd.oasis.opendocument.spreadsheet', 'OpenDocument 試算表 (ods)'],
          ['vnd.oasis.opendocument.presentation', 'odp', 'application/vnd.oasis.opendocument.presentation', 'OpenDocument 簡報 (odp)'],
          ['META-INF/MANIFEST.MF', 'jar', 'application/java-archive', 'Java 封裝檔 (jar)'],
        ];
        for (const [k, e, m, n] of K) if (z.includes(k)) return { e, m, n };
        return d;
      }
      function sniff(u, totalLength = u.length) {
        const h = hx(u.subarray(0, 16)).join('').toUpperCase();
        for (const [s, e, m, n] of SIG) if (h.startsWith(s)) return s === '504B0304' ? zipKind(u, { e, m, n }) : { e, m, n };
        if (h.startsWith('52494646')) {
          const t = String.fromCharCode(...u.subarray(8, 12));
          if (t === 'WEBP') return { e: 'webp', m: 'image/webp', n: 'WebP 圖片' };
          if (t === 'WAVE') return { e: 'wav', m: 'audio/wav', n: 'WAV 音訊' };
          if (t === 'AVI ') return { e: 'avi', m: 'video/x-msvideo', n: 'AVI 影片' };
        }
        if (u.length > 11 && String.fromCharCode(...u.subarray(4, 8)) === 'ftyp') {
          const b = String.fromCharCode(...u.subarray(8, 12));
          return b.startsWith('M4A')
            ? { e: 'm4a', m: 'audio/mp4', n: 'M4A 音訊' }
            : b.startsWith('heic') || b.startsWith('mif1')
              ? { e: 'heic', m: 'image/heic', n: 'HEIC 圖片' }
              : { e: 'mp4', m: 'video/mp4', n: 'MP4／MOV 影片' };
        }
        try {
          const t = new TextDecoder('utf-8').decode(u.subarray(0, Math.min(u.length, 4096))).trimStart();
          if (/^<svg|^<\?xml[\s\S]*<svg/i.test(t)) return { e: 'svg', m: 'image/svg+xml', n: 'SVG 圖片' };
          if (/^<!doctype html|^<html/i.test(t)) return { e: 'html', m: 'text/html', n: 'HTML 文字' };
          if (/^[\[{]/.test(t)) {
            if (totalLength > 2 * 1048576) return { e: 'json', m: 'application/json', n: 'JSON 文字（大型檔案依開頭初步判斷）' };
            try { JSON.parse(utf8(u)); return { e: 'json', m: 'application/json', n: 'JSON 文字' }; } catch (e) {}
          }
          if (!/[\x00-\x08\x0e-\x1f]/.test(t)) return { e: 'txt', m: 'text/plain', n: '純文字' };
        } catch (e) {}
        return { e: 'bin', m: 'application/octet-stream', n: '未知二進位資料' };
      }

      /* ---------- 純運算（雜湊、編碼判斷） ---------- */
      /*PURE-START*/
      function MD5() {
        const K = new Int32Array(64),
          S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21],
          h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476],
          buf = new Uint8Array(64),
          w = new Int32Array(16);
        let bl = 0,
          total = 0;
        for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
        function block(b, o) {
          for (let i = 0; i < 16; i++) w[i] = b[o + i * 4] | (b[o + i * 4 + 1] << 8) | (b[o + i * 4 + 2] << 16) | (b[o + i * 4 + 3] << 24);
          let a = h[0],
            bb = h[1],
            c = h[2],
            d = h[3];
          for (let i = 0; i < 64; i++) {
            let f, g;
            if (i < 16) {
              f = (bb & c) | (~bb & d);
              g = i;
            } else if (i < 32) {
              f = (d & bb) | (~d & c);
              g = (5 * i + 1) & 15;
            } else if (i < 48) {
              f = bb ^ c ^ d;
              g = (3 * i + 5) & 15;
            } else {
              f = c ^ (bb | ~d);
              g = (7 * i) & 15;
            }
            const s = S[(i >> 4) * 4 + (i & 3)],
              t = (a + f + K[i] + w[g]) | 0;
            a = d;
            d = c;
            c = bb;
            bb = (bb + ((t << s) | (t >>> (32 - s)))) | 0;
          }
          h[0] = (h[0] + a) | 0;
          h[1] = (h[1] + bb) | 0;
          h[2] = (h[2] + c) | 0;
          h[3] = (h[3] + d) | 0;
        }
        return {
          update(u) {
            total += u.length;
            let i = 0;
            if (bl) {
              while (bl < 64 && i < u.length) buf[bl++] = u[i++];
              if (bl < 64) return;
              block(buf, 0);
              bl = 0;
            }
            for (; i + 64 <= u.length; i += 64) block(u, i);
            while (i < u.length) buf[bl++] = u[i++];
          },
          hex() {
            const len = total,
              pad = new Uint8Array(9 + ((55 - (len % 64) + 64) % 64));
            pad[0] = 0x80;
            const bits = len * 8,
              lo = bits % 4294967296,
              hi = Math.floor(bits / 4294967296),
              n = pad.length;
            for (let k = 0; k < 4; k++) {
              pad[n - 8 + k] = (lo >>> (8 * k)) & 255;
              pad[n - 4 + k] = (hi >>> (8 * k)) & 255;
            }
            this.update(pad);
            return h.map(x => [0, 8, 16, 24].map(s => ((x >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
          },
        };
      }
      const CRC_T = (() => {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
          let c = n;
          for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          t[n] = c >>> 0;
        }
        return t;
      })();
      const h32 = n => (n >>> 0).toString(16).padStart(8, '0');
      function detectText(u) {
        const n = Math.min(u.length, 65536);
        if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) return { bom: 'UTF-8（含 BOM）', best: 'utf-8', cands: ['utf-8'] };
        if (u[0] === 0xff && u[1] === 0xfe)
          return u[2] === 0 && u[3] === 0
            ? { bom: 'UTF-32 LE（含 BOM，瀏覽器無法預覽）', best: null, cands: [] }
            : { bom: 'UTF-16 LE（含 BOM）', best: 'utf-16le', cands: ['utf-16le'] };
        if (u[0] === 0xfe && u[1] === 0xff) return { bom: 'UTF-16 BE（含 BOM）', best: 'utf-16be', cands: ['utf-16be'] };
        if (u[0] === 0 && u[1] === 0 && u[2] === 0xfe && u[3] === 0xff) return { bom: 'UTF-32 BE（含 BOM，瀏覽器無法預覽）', best: null, cands: [] };
        let ze = 0,
          zo = 0,
          ctl = 0;
        for (let i = 0; i < n; i++) {
          const c = u[i];
          if (c === 0) i % 2 ? zo++ : ze++;
          else if (c < 9 || (c > 13 && c < 32 && c !== 27)) ctl++;
        }
        if (ze + zo) {
          if (zo > n * 0.2 && ze < n * 0.02) return { best: 'utf-16le', cands: ['utf-16le'], guess: 'UTF-16 LE（無 BOM，推測）' };
          if (ze > n * 0.2 && zo < n * 0.02) return { best: 'utf-16be', cands: ['utf-16be'], guess: 'UTF-16 BE（無 BOM，推測）' };
          return null;
        }
        if (ctl > n * 0.02) return null;
        let ascii = true;
        for (let i = 0; i < u.length; i++)
          if (u[i] > 127) {
            ascii = false;
            break;
          }
        if (ascii) return { best: 'utf-8', ascii: true, cands: ['utf-8'], guess: 'ASCII（純英數符號，與 UTF-8 相容）' };
        const ok = [];
        for (const l of ['utf-8', 'big5', 'gbk', 'shift_jis', 'euc-jp', 'euc-kr', 'windows-1252']) {
          try {
            const s = new TextDecoder(l, { fatal: true }).decode(u, { stream: true });
            if (l === 'utf-8') return { best: 'utf-8', cands: ['utf-8'], guess: 'UTF-8（無 BOM）' };
            const na = (s.match(/[^\x00-\x7f]/g) || []).length || 1,
              good = (s.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u3000-\u303f\uff00-\uff60]/g) || []).length,
              bad = (s.match(/[\ue000-\uf8ff\ufffd\uff61-\uff9f]/g) || []).length;
            ok.push({ l, sc: l === 'windows-1252' ? -1 : (good - 3 * bad) / na });
          } catch (e) {}
        }
        ok.sort((a, b) => b.sc - a.sc);
        return { best: ok[0].l, cands: ok.map(x => x.l), guess: ENC_NAME[ok[0].l] + '（推測）' };
      }
      const ENC_NAME = {
        'utf-8': 'UTF-8',
        'utf-16le': 'UTF-16 LE',
        'utf-16be': 'UTF-16 BE',
        big5: 'Big5（繁體中文）',
        gbk: 'GBK／GB18030（簡體中文）',
        shift_jis: 'Shift_JIS（日文）',
        'euc-jp': 'EUC-JP（日文）',
        'euc-kr': 'EUC-KR（韓文）',
        'windows-1252': 'Windows-1252（西歐）',
      };
      const ZIPF = ['zip', 'docx', 'xlsx', 'pptx', 'jar', 'apk', 'epub', 'odt', 'ods', 'odp', 'xpi', 'war', 'vsix', 'nupkg', 'ipa', 'aab', 'whl', 'kmz'];
      const EXT_OK = {
        jpg: ['jpg', 'jpeg', 'jfif'],
        mp4: ['mp4', 'mov', 'm4v', '3gp', '3g2', 'f4v'],
        heic: ['heic', 'heif', 'avif'],
        ogg: ['ogg', 'oga', 'ogv', 'opus'],
        webm: ['webm', 'mkv', 'mka'],
        zip: ZIPF,
        docx: ['docx', 'dotx', 'docm'],
        xlsx: ['xlsx', 'xlsm', 'xltx'],
        pptx: ['pptx', 'pptm', 'potx', 'ppsx'],
        doc: ['doc', 'xls', 'ppt', 'dot', 'xlt', 'pps', 'msi', 'msg'],
        exe: ['exe', 'dll', 'sys', 'scr', 'ocx', 'efi', 'cpl', 'drv'],
        gz: ['gz', 'tgz', 'svgz'],
        html: ['html', 'htm', 'xhtml'],
        json: ['json', 'geojson', 'map'],
        ico: ['ico', 'cur'],
        bmp: ['bmp', 'dib'],
        mp3: ['mp3', 'mp2'],
      };
      function extCheck(ext, t) {
        if (!ext) return 'none';
        if (['bin', 'txt', 'elf', 'macho'].includes(t.e))
          return ['png', 'jpg', 'jpeg', 'gif', 'pdf', 'zip', 'exe', 'dll', 'mp3', 'mp4', 'docx', 'xlsx', 'pptx', 'rar', '7z', 'gz', 'webp', 'bmp', 'wav', 'avi', 'mov'].includes(ext)
            ? 'bad'
            : 'ok';
        let ok = EXT_OK[t.e] || [t.e];
        if (ZIPF.includes(t.e)) ok = ok.concat('zip');
        return ok.includes(ext) ? 'ok' : 'bad';
      }
      /*PURE-END*/

      /* ---------- 共用：拖曳區 ---------- */
      function wireDrop(zone, input, fn) {
        Tools.dropzone(zone, input, { hover: 'over' });
        input.onchange = e => {
          const fs = [...e.target.files];
          e.target.value = '';
          fn(fs);
        };
      }

      /* ---------- 檔案雜湊 ---------- */
      const ALG = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512', 'CRC32', 'Adler-32'];
      const SHA_LIM = 512 * 1048576;
      let HR = [];
      async function hashFileFallback(f, onp) {
        const md5 = MD5(),
          CH = 4 * 1048576,
          out = {};
        let crc = 0xffffffff,
          a = 1,
          b = 0,
          buf = null;
        if (f.size <= SHA_LIM)
          try {
            buf = await f.arrayBuffer();
          } catch (e) {}
        for (let o = 0; o < f.size; o += CH) {
          const u = buf ? new Uint8Array(buf, o, Math.min(CH, f.size - o)) : new Uint8Array(await f.slice(o, o + CH).arrayBuffer());
          md5.update(u);
          for (let i = 0; i < u.length; i++) crc = CRC_T[(crc ^ u[i]) & 255] ^ (crc >>> 8);
          for (let i = 0; i < u.length; ) {
            const e = Math.min(i + 5552, u.length);
            for (; i < e; i++) {
              a += u[i];
              b += a;
            }
            a %= 65521;
            b %= 65521;
          }
          onp(Math.min(1, (o + CH) / f.size));
          await new Promise(r => setTimeout(r));
        }
        out['MD5'] = md5.hex();
        out['CRC32'] = h32(crc ^ 0xffffffff);
        out['Adler-32'] = h32(((b << 16) | a) >>> 0);
        for (const n of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
          out[n] = null;
          if (buf && window.crypto && crypto.subtle)
            try {
              out[n] = hx(new Uint8Array(await crypto.subtle.digest(n, buf))).join('');
            } catch (e) {}
        }
        return out;
      }
      async function hashFile(f, onp) {
        if (typeof Worker === 'undefined') return hashFileFallback(f, onp);
        try {
          return await new Promise((resolve, reject) => {
            const worker = ToolWorkers.create('workers/codec_worker.js');
            let settled = false;
            const finish = (fn, value) => {
              if (settled) return;
              settled = true;
              worker.terminate();
              fn(value);
            };
            worker.onmessage = e => {
              const m = e.data || {};
              if (m.type === 'progress') onp(m.progress || 0);
              else if (m.type === 'done') { onp(1); finish(resolve, m.result); }
              else if (m.type === 'error') finish(reject, Error(m.message || '雜湊計算失敗'));
            };
            worker.onerror = e => finish(reject, Error(e.message || '背景雜湊工作緒載入失敗'));
            worker.postMessage({ file: f, shaLimit: SHA_LIM, chunkSize: 4 * 1048576 });
          });
        } catch (e) {
          // Worker 不可用時保留舊版相容路徑；一般 GitHub Pages／HTTPS 環境會使用背景工作緒。
          console.warn('雜湊 Worker 無法使用，改由主執行緒計算：', e);
          return hashFileFallback(f, onp);
        }
      }
      const hcase = s => ($('hup').checked ? s.toUpperCase() : s);
      const hTokens = () =>
        ($('hcmp').value.match(/[0-9a-f]+/gi) || []).filter(s => [8, 32, 40, 64, 96, 128].includes(s.length)).map(s => s.toLowerCase());
      function renderH() {
        const tk = hTokens();
        $('hres').innerHTML = HR.map((r, i) => {
          const head = `<h3>${esc(r.file.name)}<small>${size(r.file.size)}</small></h3>`;
          if (r.err) return `<div class="fres">${head}<div class="err">計算失敗：${esc(r.err)}</div></div>`;
          if (!r.res)
            return `<div class="fres">${head}<div class="progress-bar-bg"><div class="progress-bar-fill" id="hp${i}" style="width:${r.pct || 0}%"></div></div><p class="tip">計算中…</p></div>`;
          const hits = ALG.filter(n => r.res[n] && tk.includes(r.res[n]));
          const verdict = !tk.length
            ? ''
            : hits.length
              ? `<div class="verdict">✓ 與貼上的雜湊值相符（${hits.join('、')}）</div>`
              : '<div class="warn">✗ 沒有任何一項與貼上的雜湊值相符，檔案可能不完整、已被修改，或貼上的不是這個檔案的值。</div>';
          const rows = ALG.map(n => {
            const v = r.res[n],
              m = hits.includes(n);
            return `<tr class="${m ? 'ok' : ''}"><td class="a">${n}</td><td class="h mono">${
              v ? esc(hcase(v)) : '<span class="tip">已略過（檔案過大或瀏覽器不支援）</span>'
            }${m ? ' ✓' : ''}</td><td class="c">${v ? `<button class="cp" data-i="${i}" data-n="${n}">複製</button>` : ''}</td></tr>`;
          }).join('');
          return `<div class="fres">${head}${verdict}<table>${rows}</table></div>`;
        }).join('');
      }
      async function doHash(files) {
        for (const f of files) {
          const e = { file: f, res: null, pct: 0 };
          HR.push(e);
          renderH();
          try {
            e.res = await hashFile(f, p => {
              e.pct = Math.round(p * 100);
              const el = $('hp' + HR.indexOf(e));
              if (el) el.style.width = e.pct + '%';
            });
          } catch (err) {
            e.err = err.message || '無法讀取檔案';
          }
          renderH();
        }
      }
      const hText = () =>
        HR.filter(r => r.res)
          .map(r => `${r.file.name}（${size(r.file.size)}）\n` + ALG.filter(n => r.res[n]).map(n => `${n.padEnd(8)} ${hcase(r.res[n])}`).join('\n'))
          .join('\n\n');
      wireDrop($('hdrop'), $('hfile'), doHash);
      $('hres').onclick = e => {
        const b = e.target.closest('.cp');
        if (b) copy(hcase(HR[b.dataset.i].res[b.dataset.n]), b);
      };
      $('hcmp').oninput = $('hup').onchange = renderH;
      $('hall').onclick = e => HR.some(r => r.res) && copy(hText(), e.target);
      $('hsave').onclick = () => HR.some(r => r.res) && dl(new Blob([hText()], { type: 'text/plain;charset=utf-8' }), 'checksums.txt');
      $('hclr').onclick = () => {
        HR = [];
        $('hcmp').value = '';
        renderH();
      };

      /* ---------- 檔案類型／編碼檢查 ---------- */
      let IF = null;
      const lineEnds = u => {
        let crlf = 0,
          lf = 0,
          cr = 0;
        for (let i = 0; i < u.length; i++) {
          if (u[i] === 13) u[i + 1] === 10 ? (crlf++, i++) : cr++;
          else if (u[i] === 10) lf++;
        }
        const p = [];
        if (crlf) p.push(`Windows（CRLF）${crlf.toLocaleString()} 行`);
        if (lf) p.push(`Unix／macOS（LF）${lf.toLocaleString()} 行`);
        if (cr) p.push(`舊版 Mac（CR）${cr.toLocaleString()} 行`);
        return p.length ? p.join('｜') + (p.length > 1 ? '　<b>（混用）</b>' : '') : '沒有換行';
      };
      const entropy = u => {
        const c = new Uint32Array(256);
        for (let i = 0; i < u.length; i++) c[u[i]]++;
        let e = 0;
        for (const x of c) if (x) e -= (x / u.length) * Math.log2(x / u.length);
        return e;
      };
      function hexDump(u) {
        const L = [];
        for (let i = 0; i < u.length; i += 16) {
          const r = u.subarray(i, i + 16);
          L.push(
            i.toString(16).padStart(6, '0') +
              '  ' +
              hx(r).join(' ').padEnd(47) +
              '  ' +
              [...r].map(c => (c > 31 && c < 127 ? String.fromCharCode(c) : '.')).join('')
          );
        }
        return L.join('\n');
      }
      const dec = (l, u) => new TextDecoder(l).decode(u.subarray(0, 40000), { stream: true });
      function showPrev() {
        const s = dec($('isel').value, IF.head);
        $('iprev').value = s.length > 4000 ? s.slice(0, 4000) + '\n…（只顯示前 4000 字元）' : s;
      }
      async function doInspect(files) {
        const f = files[0];
        if (!f) return;
        $('ierr').textContent = '';
        const head = new Uint8Array(await f.slice(0, 1048576).arrayBuffer());
        let probe = head;
        if (f.size > 1048576 && head[0] === 0x50 && head[1] === 0x4b) {
          const tail = new Uint8Array(await f.slice(f.size - 524288).arrayBuffer()),
            m = new Uint8Array(524288 + tail.length);
          m.set(head.subarray(0, 524288));
          m.set(tail, 524288);
          probe = m;
        }
        let t = sniff(probe);
        const tx = detectText(head);
        if (t.e === 'bin' && tx) t = { e: 'txt', m: 'text/plain', n: '文字檔' };
        else if (t.e === 'txt' && tx && tx.bom) t = { e: 'txt', m: 'text/plain', n: '文字檔' };
        const ext = (f.name.match(/\.([^.\\/]+)$/) || [, ''])[1].toLowerCase(),
          chk = extCheck(ext, t),
          isExe = ['exe', 'elf', 'macho', 'class', 'wasm'].includes(t.e),
          part = f.size > 1048576 ? '（取樣前 1 MB）' : '',
          en = entropy(head),
          kv = [
            ['檔名', esc(f.name)],
            ['大小', `${size(f.size)}（${f.size.toLocaleString()} 位元組）`],
            ['最後修改', f.lastModified ? new Date(f.lastModified).toLocaleString() : '未知'],
            ['瀏覽器回報類型', esc(f.type || '（無）')],
            ['副檔名', ext ? '.' + esc(ext) : '（無）'],
            ['依內容判斷', `<b>${esc(t.n)}</b>｜MIME：${esc(t.m)}`],
            [
              '副檔名檢查',
              chk === 'ok'
                ? '✓ 副檔名與內容相符'
                : chk === 'none'
                  ? '檔案沒有副檔名'
                  : `<span class="err">⚠ 副檔名 .${esc(ext)} 與內容（${esc(t.n)}）不一致</span>`,
            ],
            ['檔頭簽章', `<span class="mono">${hx(head.subarray(0, 8)).join(' ').toUpperCase()}</span>`],
            ['資訊熵' + part, `${en.toFixed(2)} ／ 8　${en > 7.5 ? '（很高，通常是已壓縮或加密的資料）' : en < 5 ? '（偏低，內容有大量重複，多為文字或未壓縮資料）' : ''}`],
          ];
        if (tx) {
          kv.push(['文字編碼' + part, esc(tx.bom || tx.guess) + (tx.cands.length > 1 ? `<br><span class="tip">也能成功解碼的編碼：${tx.cands.map(c => ENC_NAME[c]).join('、')}。無 BOM 的舊式編碼無法完全確定，請用下方預覽比對。</span>` : '')]);
          if (!/utf-16/.test(tx.best || '')) kv.push(['換行格式' + part, lineEnds(head)]);
        } else kv.push(['文字編碼', '不是文字檔（含有二進位資料）']);
        IF = { file: f, head, tx };
        $('ikv').innerHTML = kv.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
        $('iwarn').innerHTML = isExe && chk === 'bad'
          ? '<div class="warn">這個檔案實際上是<b>可執行檔</b>，但副檔名看起來不像。請確認來源可信，並先用防毒軟體掃描，不要直接執行。</div>'
          : isExe
            ? '<div class="warn">這是可執行檔。請確認來源可信，並先用防毒軟體掃描，再決定是否執行。</div>'
            : chk === 'bad'
              ? '<div class="warn">副檔名與實際內容不一致，可能是改過副檔名或下載錯誤；開啟前請先確認來源。</div>'
              : '';
        $('ihex').textContent = hexDump(head.subarray(0, 256));
        $('ienc').hidden = !(tx && tx.best);
        if (tx && tx.best) {
          $('isel').innerHTML = Object.entries(ENC_NAME)
            .map(([k, v]) => `<option value="${k}">${v}</option>`)
            .join('');
          $('isel').value = tx.best;
          showPrev();
        }
        $('ires').hidden = false;
      }
      wireDrop($('idrop'), $('ifile'), doInspect);
      $('isel').onchange = showPrev;
      $('icv').onclick = async () => {
        if (!IF) return;
        $('ierr').textContent = '';
        if (IF.file.size > 200 * 1048576) {
          $('ierr').textContent = '檔案超過 200 MB，無法轉存';
          return;
        }
        const s = new TextDecoder($('isel').value).decode(await IF.file.arrayBuffer()),
          n = IF.file.name,
          i = n.lastIndexOf('.');
        dl(new Blob([$('ibom').checked ? '\uFEFF' : '', s], { type: 'text/plain;charset=utf-8' }), i > 0 ? n.slice(0, i) + '.utf8' + n.slice(i) : n + '.utf8.txt');
      };
