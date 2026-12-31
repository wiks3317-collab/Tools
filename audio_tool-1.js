let file = null,
        segs = [],
        worker = null,
        pend = null,
        stop = false,
        conv = null;
      const fmt = n => Tools.fmt.size(n);
      const p2 = Tools.fmt.pad2;
      const tm = (s, ms) => {
        s = Math.max(0, s);
        const h = Math.floor(s / 3600),
          m = Math.floor((s % 3600) / 60),
          x = Math.floor(s % 60);
        return p2(h) + ':' + p2(m) + ':' + p2(x) + (ms ? ',' + String(Math.floor((s % 1) * 1000)).padStart(3, '0') : '');
      };
      // ---- 分步驟進度 ----
      let ST = [],
        cs = -1,
        fl = {};
      const ICON = { done: '✓', on: '▶', err: '✕', stop: '■' };
      function renderSteps() {
        $('steps').innerHTML = ST.map(x => `<li class="${x.st || ''}"><i>${ICON[x.st] || '○'}</i>${x.l}</li>`).join('');
      }
      function stages(L) {
        ST = L.map(x => ({ ...x, f: 0, st: '', ind: false, det: '' }));
        cs = -1;
        renderSteps();
      }
      function stage(k) {
        const i = ST.findIndex(x => x.k === k);
        if (i < 0 || i <= cs) return;
        ST.forEach((x, j) => {
          if (j < i) x.st = 'done';
        });
        cs = i;
        ST[i].st = 'on';
        ST[i].t = Date.now();
        ST[i].ind = true;
        renderSteps();
        draw();
      }
      function prog(f, det) {
        const x = ST[cs];
        if (!x) return;
        x.ind = f == null;
        if (f != null) x.f = Math.max(x.f, Math.min(1, f));
        x.det = det;
        draw();
      }
      function draw() {
        if (cs < 0 || !ST[cs]) return;
        const x = ST[cs],
          tw = ST.reduce((a, y) => a + y.w, 0);
        let o = 0;
        ST.forEach((y, i) => {
          if (y.st === 'done') o += y.w;
          else if (i === cs && !y.ind) o += y.w * y.f;
        });
        $('bar').style.width = (o / tw) * 100 + '%';
        $('bar').classList.toggle('indet', x.ind);
        $('progressText').textContent =
          x.l + (x.det ? '：' + x.det : '') + (x.ind ? '　（已 ' + Math.floor((Date.now() - x.t) / 1000) + ' 秒）' : '');
      }
      function finish(kind, msg) {
        if (kind === 'ok') {
          ST.forEach(x => (x.st = 'done'));
          $('bar').style.width = '100%';
        } else if (cs >= 0 && ST[cs]) ST[cs].st = kind;
        $('bar').classList.remove('indet');
        renderSteps();
        $('progressText').textContent = msg;
        cs = -1;
      }
      if (!navigator.gpu) {
        $('gpu').checked = false;
        $('gpu').disabled = true;
        $('model').querySelector('[value=turbo]').disabled = true;
      }
      // 檔案
      function setFile(f) {
        if (!f) return;
        file = f;
        $('fileList').textContent = f.name + '（' + fmt(f.size) + '）';
        $('go').disabled = false;
      }
      $('fin').onchange = e => {
        setFile(e.target.files[0]);
        e.target.value = '';
      };
      const dz = $('dz');
      dz.onclick = e => {
        if (e.target !== $('fin')) $('fin').click();
      };
      Tools.dropzone(dz, $('fin'), { strict: true });
      // Worker
      function mk() {
        worker = ToolWorkers.create(URL.createObjectURL(new Blob([$('wsrc').textContent], { type: 'text/javascript' })), { type: 'module' });
        worker.onmessage = e => {
          const m = e.data;
          if (m.type === 'dl') return onDl(m.p);
          if (!pend) return;
          const p = pend;
          pend = null;
          m.type === 'err' ? p.rej(Error(m.msg)) : p.res(m);
        };
        worker.onerror = e => {
          if (pend) {
            const p = pend;
            pend = null;
            p.rej(Error(e.message || '辨識引擎載入失敗，請確認網路連線'));
          }
        };
      }
      const call = (msg, tr) =>
        new Promise((res, rej) => {
          pend = { res, rej };
          worker.postMessage(msg, tr || []);
        });
      function onDl(p) {
        if (!p.file || cs < 0) return;
        const k = ST[cs].k;
        if (k !== 'dl' && k !== 'load') return;
        const f = (fl[p.file] = fl[p.file] || { l: 0, t: 0, done: false, onnx: /\.onnx/.test(p.file) });
        if (p.status === 'progress' && p.total) {
          f.l = p.loaded;
          f.t = p.total;
        } else if (p.status === 'done') f.done = true;
        const v = Object.values(fl),
          L = v.reduce((a, x) => a + x.l, 0),
          T = v.reduce((a, x) => a + x.t, 0),
          fin = !v.some(x => !x.done) && v.some(x => x.onnx && x.done);
        const INIT = '初始化推論引擎（WebGPU 首次編譯可能需數十秒）...';
        if (k === 'dl') {
          if (fin) {
            stage('load');
            prog(null, INIT);
          } else prog(T ? L / T : 0, '已下載 ' + fmt(L) + ' / ' + fmt(T));
        } else prog(fin ? null : T ? L / T : null, fin ? INIT : '讀取模型檔 ' + fmt(L) + ' / ' + fmt(T));
      }
      const isVideo = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(f.name);
      async function isCached(id) {
        try {
          const ks = await (await caches.open('transformers-cache')).keys();
          return ks.filter(r => r.url.includes('/' + id + '/') && /\.onnx/.test(r.url)).length >= 2;
        } catch (e) {
          return false;
        }
      }
      async function readFile(f) {
        if (!f.stream) return f.arrayBuffer();
        const out = new Uint8Array(f.size),
          rd = f.stream().getReader();
        let got = 0,
          last = 0;
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          out.set(value, got);
          got += value.length;
          if (stop) throw Error('stop');
          if (Date.now() - last > 100) {
            last = Date.now();
            prog(got / f.size, fmt(got) + ' / ' + fmt(f.size));
          }
        }
        return out.buffer;
      }
      // 瀏覽器一次完成「取出音軌＋解碼＋重取樣到 16 kHz」，過程無法回報進度
      async function decodeAB(buf) {
        prog(null, '瀏覽器解碼中，檔案較大時可能需要一段時間');
        const AC = window.AudioContext || window.webkitAudioContext,
          ctx = new AC({ sampleRate: 16000 });
        try {
          return await ctx.decodeAudioData(buf);
        } catch (e) {
          throw Error('無法解碼此檔案的音訊（格式不支援、沒有音軌或檔案過大）');
        } finally {
          ctx.close();
        }
      }
      function mix(ab) {
        const n = ab.length,
          out = new Float32Array(n),
          c = ab.numberOfChannels;
        for (let k = 0; k < c; k++) {
          const d = ab.getChannelData(k);
          for (let i = 0; i < n; i++) out[i] += d[i] / c;
        }
        return out;
      }
      // 輸出
      // 選用的文字後處理套件延遲載入：沒有使用簡繁轉換／中文同音校正時，不下載相關套件。
      function loadOptionalScript(src, globalName) {
        const SRI = {
        'https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/cn2t.js': 'sha384-9JmxkgxoKE5gP14V/eBemUAwCKh8QSb5IFEJje/JNxxh8cn9hKsIs/q5Ho+mfVau',
        'https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.5/dist/index.js': 'sha384-xVOc29fEvSd2kiehn/G68i0AUsGb67RS3xxFcicOrdV+aizdO11IQHvq0VEMprf/',
      };
      return Tools.loadScript(src, { global: globalName, integrity: SRI[src] }).then(() => true, () => false);
      }
      async function ensureTextHelpers() {
        if ($('t2').checked && !window.OpenCC) {
          const ok = await loadOptionalScript('https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/cn2t.js', 'OpenCC');
          if (!ok) { $('t2').checked = false; $('t2').disabled = true; $('glmsg').textContent = '簡繁轉換套件載入失敗，已略過此選項。'; }
        }
        if ($('gh').checked && /[\u3400-\u9fff]/.test($('gl').value) && !window.pinyinPro) {
          const ok = await loadOptionalScript('https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.5/dist/index.js', 'pinyinPro');
          if (ok) { if (typeof PY !== 'undefined') PY.clear(); if (typeof GL !== 'undefined') GL.key = null; }
          else { $('gh').checked = false; $('gh').disabled = true; if (typeof GL !== 'undefined') GL.key = null; $('glmsg').textContent = '同音校正套件載入失敗，已略過此選項。'; }
        }
      }

      // ---- 常用詞彙校正（後處理）----
      let GL = { key: null, map: [], terms: [] },
        GLN = 0;
      const PY = new Map(),
        RX = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const py = c => {
        let v = PY.get(c);
        if (v === undefined) {
          try {
            v = /[\u4e00-\u9fff]/.test(c) && window.pinyinPro ? pinyinPro.pinyin(c, { toneType: 'none', type: 'array' })[0] || '' : '';
          } catch (e) {
            v = '';
          }
          PY.set(c, v);
        }
        return v;
      };
      function parseGl() {
        const t = $('gl').value;
        if (GL.key === t) return GL;
        GL = { key: t, map: [], terms: [] };
        t.split(/\r?\n/)
          .map(x => x.trim())
          .filter(Boolean)
          .forEach(l => {
            const m = l.match(/^(.+?)\s*(?:=>|＝>|->|→)\s*(.+)$/);
            if (m) GL.map.push([m[1].trim(), m[2].trim()]);
            else GL.terms.push(l);
          });
        GL.terms.sort((x, y) => y.length - x.length);
        GL.cjk = GL.terms.filter(t => [...t].length >= 2 && [...t].every(c => py(c)));
        return GL;
      }
      function glossary(s) {
        const g = parseGl();
        if (!g.map.length && !g.terms.length) return s;
        for (const [x, y] of g.map)
          s = s.replace(new RegExp(RX(x), 'gi'), () => {
            GLN++;
            return y;
          });
        for (const t of g.terms) {
          if (!/[A-Za-z]/.test(t)) continue;
          s = s.replace(new RegExp('(?<![A-Za-z0-9])' + RX(t) + '(?![A-Za-z0-9])', 'gi'), m => {
            if (m !== t) GLN++;
            return t;
          });
        }
        if ($('gh').checked && !$('gh').disabled && g.cjk.length) {
          const set = new Set(g.terms),
            ch = [...s];
          let out = '';
          for (let i = 0; i < ch.length;) {
            let done = false;
            for (const t of g.cjk) {
              const tc = [...t],
                L = tc.length;
              if (i + L > ch.length) continue;
              let ok = true,
                same = true;
              for (let j = 0; j < L; j++) {
                if (ch[i + j] !== tc[j]) same = false;
                const p = py(ch[i + j]);
                if (!p || p !== py(tc[j])) {
                  ok = false;
                  break;
                }
              }
              if (!ok) continue;
              const w = ch.slice(i, i + L).join('');
              if (same || set.has(w)) {
                out += w;
                i += L;
                done = true;
                break;
              }
              out += t;
              GLN++;
              i += L;
              done = true;
              break;
            }
            if (!done) {
              out += ch[i];
              i++;
            }
          }
          s = out;
        }
        return s;
      }
      try {
        $('gl').value = Tools.store.getRaw('asr-glossary') || '';
      } catch (e) {}
      if (!window.pinyinPro) {
        $('gh').checked = false;
        $('gh').disabled = true;
      }
      let gt;
      $('gl').oninput = () => {
        try {
          Tools.store.setRaw('asr-glossary', $('gl').value);
        } catch (e) {}
        clearTimeout(gt);
        gt = setTimeout(async () => {
          if (segs.length) { await ensureTextHelpers(); render(); }
        }, 300);
      };
      $('gh').onchange = async () => {
        if (segs.length) { await ensureTextHelpers(); render(); }
      };
      $('t2').onchange = async () => {
        if (segs.length) { await ensureTextHelpers(); render(); }
      };
      const cv = s => {
        if ($('t2').checked && window.OpenCC) {
          conv = conv || OpenCC.Converter({ from: 'cn', to: 'twp' });
          s = conv(s);
        }
        return glossary(s);
      };
      const lines = () => segs.map((s, i) => ({ a: s.a, b: s.b != null ? s.b : segs[i + 1] ? segs[i + 1].a : s.a + 3, t: cv(s.t) }));
      function render() {
        GLN = 0;
        $('out').value = lines()
          .map(l => ($('ts').checked ? '[' + tm(l.a) + '] ' : '') + l.t)
          .join('\n');
        $('res').style.display = segs.length ? 'block' : 'none';
        $('glmsg').textContent = GLN
          ? '已套用詞彙校正 ' + GLN + ' 處'
          : '直接寫詞彙即可；也可寫「錯誤寫法=>正確寫法」強制取代。修改詞彙後，已產生的逐字稿會立即重新套用，不必重跑辨識。';
      }
      $('ts').onchange = $('t2').onchange = render;
      function save(text, name, type) {
        Tools.download(text, name, type);
      }
      const base = () => (file ? file.name.replace(/\.[^.]+$/, '') : 'transcript');
      $('dTxt').onclick = () => save($('out').value, base() + '.txt', 'text/plain;charset=utf-8');
      $('dSrt').onclick = () =>
        save(
          lines()
            .map((l, i) => i + 1 + '\n' + tm(l.a, 1) + ' --> ' + tm(l.b, 1) + '\n' + l.t + '\n')
            .join('\n'),
          base() + '.srt',
          'text/plain;charset=utf-8'
        );
      $('cp').onclick = async () => {
        try {
          await Tools.copy($('out').value);
          $('cp').textContent = '已複製';
        } catch (e) {}
        setTimeout(() => ($('cp').textContent = '複製全文'), 1500);
      };
      // 執行
      $('stopBtn').onclick = () => {
        stop = true;
        if (pend && worker) {
          worker.terminate();
          worker = null;
          const p = pend;
          pend = null;
          p.rej(Error('stop'));
        }
      };
      const DT = {
        base: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
        small: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
        turbo: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      };
      const modelOf = (gpu, mv) =>
        gpu
          ? 'onnx-community/' + (mv === 'turbo' ? 'whisper-large-v3-turbo' : 'whisper-' + mv)
          : 'Xenova/whisper-' + (mv === 'turbo' ? 'small' : mv);
      async function load(gpu, mv) {
        if (!worker) mk();
        await call({ type: 'load', model: modelOf(gpu, mv), gpu, dtype: DT[mv] });
      }
      // 略過長時間靜音：只移除超過 2 秒的安靜片段，保留前後 0.3 秒，並記錄時間對照
      function trim(a) {
        const F = 1600,
          n = Math.floor(a.length / F);
        if (n < 50) return { buf: a, map: null };
        const r = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          let s = 0;
          for (let j = i * F, e = j + F; j < e; j++) s += a[j] * a[j];
          r[i] = Math.sqrt(s / F);
        }
        const srt = Float32Array.from(r).sort(),
          thr = Math.max(0.002, srt[Math.floor(n * 0.95)] * 0.05);
        const GAP = 20,
          PAD = 3,
          reg = [];
        let st = -1,
          last = -1;
        for (let i = 0; i < n; i++)
          if (r[i] >= thr) {
            if (st < 0) st = i;
            else if (i - last > GAP) {
              reg.push([st, last]);
              st = i;
            }
            last = i;
          }
        if (st >= 0) reg.push([st, last]);
        if (!reg.length) return { buf: a, map: null };
        const R = reg.map(([x, y]) => [Math.max(0, x - PAD) * F, Math.min(n, y + 1 + PAD) * F]);
        const tot = R.reduce((s, x) => s + x[1] - x[0], 0);
        if (tot > a.length * 0.9) return { buf: a, map: null };
        const buf = new Float32Array(tot),
          map = [];
        let p = 0;
        for (const [x, y] of R) {
          buf.set(a.subarray(x, y), p);
          map.push({ o: x / 16000, c: p / 16000, d: (y - x) / 16000 });
          p += y - x;
        }
        return { buf, map };
      }
      $('go').onclick = async () => {
        const t0 = Date.now();
        stop = false;
        segs = [];
        render();
        $('go').disabled = true;
        $('stopBtn').style.display = '';
        $('progressArea').style.display = 'block';
        const ui = setInterval(draw, 500);
        let gpu = false;
        try {
          const mv = $('model').value,
            vad = $('vad').checked,
            vid = isVideo(file);
          gpu = $('gpu').checked && !$('gpu').disabled;
          const cached = await isCached(modelOf(gpu, mv));
          const L = [
            { k: 'read', l: '讀取檔案', w: 5 },
            { k: 'dec', l: vid ? '擷取影片音軌並解碼' : '解碼音訊', w: vid ? 15 : 10 },
            { k: 'prep', l: '轉成辨識用格式' + (vad ? '（含略過靜音）' : ''), w: 3 },
          ];
          if (!cached) L.push({ k: 'dl', l: '下載模型（僅第一次）', w: 25 });
          L.push({ k: 'load', l: '載入模型', w: 7 });
          L.push({ k: 'asr', l: '語音辨識', w: 100 - L.reduce((a, x) => a + x.w, 0) });
          stages(L);
          stage('read');
          prog(0, '');
          const buf = await readFile(file);
          if (stop) throw Error('stop');
          stage('dec');
          let ab = await decodeAB(buf);
          if (stop) throw Error('stop');
          stage('prep');
          prog(null, vad ? '分析音量並略過靜音...' : '轉成單聲道...');
          await new Promise(r => setTimeout(r, 30));
          let a = mix(ab);
          ab = null;
          const full = a.length;
          let map = null;
          if (vad) {
            const r = trim(a);
            a = r.buf;
            map = r.map;
          }
          const total = a.length;
          if (!total) throw Error('沒有讀到音訊');
          const mp = t => {
            if (!map) return t;
            for (const r of map) if (t < r.c + r.d) return r.o + Math.max(0, t - r.c);
            const l = map[map.length - 1];
            return l.o + l.d;
          };
          fl = {};
          stage(cached ? 'load' : 'dl');
          prog(cached ? null : 0, cached ? '讀取快取...' : '準備下載...');
          try {
            await load(gpu, mv);
          } catch (e) {
            if (!gpu || stop) throw e;
            if (worker) {
              worker.terminate();
              worker = null;
            }
            pend = null;
            gpu = false;
            fl = {};
            stage('load');
            if (mv === 'turbo') {
              $('model').value = 'small';
              prog(null, 'Turbo 模型無法在 CPU 執行，已改用 small 模型載入 CPU…');
              await load(false, 'small');
            } else {
              prog(null, 'WebGPU 無法使用，改用 CPU 載入模型…');
              await load(false, mv);
            }
          }
          stage('asr');
          // 約 60 秒一段，切點挪到附近最安靜的位置（避免切斷句子，維持準確度）
          const FR = 1600,
            nf = Math.floor(total / FR),
            en = new Float32Array(nf);
          for (let i = 0; i < nf; i++) {
            let q = 0;
            for (let j = i * FR, e = j + FR; j < e; j++) q += a[j] * a[j];
            en[i] = q;
          }
          const cuts = [0];
          while (cuts[cuts.length - 1] < total) {
            const cur = cuts[cuts.length - 1],
              tg = cur + 16000 * 60;
            if (tg >= total - 16000 * 20) {
              cuts.push(total);
              break;
            }
            let best = Math.floor(tg / FR);
            const lo = Math.max(Math.floor((tg - 16000 * 10) / FR), Math.floor(cur / FR) + 1),
              hi = Math.min(Math.floor((tg + 16000 * 10) / FR), nf - 1);
            for (let i = lo; i <= hi; i++) if (en[i] < en[best]) best = i;
            cuts.push(best * FR);
          }
          // 辨識進度：每段完成後以實測速度估算，每 0.5 秒更新一次畫面
          const secT = total / 16000,
            tA = Date.now();
          let rate = 0,
            ss = 0,
            ee = 0,
            st0 = Date.now();
          const tick = () => {
            const el = (Date.now() - tA) / 1000;
            let pos = ss;
            if (rate > 0) pos = ss + Math.min((ee - ss) * 0.97, ((Date.now() - st0) / 1000) * rate);
            prog(
              pos / secT,
              tm(mp(pos)) +
                ' / ' +
                tm(full / 16000) +
                '（' +
                Math.floor((pos / secT) * 100) +
                '%）　已耗時 ' +
                tm(el) +
                (rate > 0 ? '，預估剩餘 ' + tm(Math.max(0, (secT - pos) / rate)) : '，正在處理第一段，請稍候')
            );
          };
          const timer = setInterval(tick, 500);
          try {
            for (let k = 0; k + 1 < cuts.length && !stop; k++) {
              ss = cuts[k] / 16000;
              ee = cuts[k + 1] / 16000;
              st0 = Date.now();
              tick();
              const part = a.slice(cuts[k], cuts[k + 1]),
                r = await call({ type: 'run', audio: part, lang: $('lang').value }, [part.buffer]);
              const inst = (ee - ss) / Math.max(0.001, (Date.now() - st0) / 1000);
              rate = rate ? rate * 0.5 + inst * 0.5 : inst;
              for (const c of r.chunks) {
                const t = (c.text || '').trim();
                if (!t) continue;
                const c0 = c.timestamp[0] || 0;
                segs.push({ a: mp(ss + c0), b: c.timestamp[1] != null ? mp(ss + c.timestamp[1]) : null, t });
              }
              render();
            }
          } finally {
            clearInterval(timer);
          }
          await ensureTextHelpers();
          render();
          const el = (Date.now() - t0) / 1000,
            elA = (Date.now() - tA) / 1000;
          if (stop) finish('stop', '已停止，保留已辨識的部分');
          else
            finish(
              'ok',
              '完成，共 ' +
                segs.length +
                ' 段，總耗時 ' +
                tm(el) +
                '（辨識約 ' +
                (full / 16000 / elA).toFixed(1) +
                ' 倍速，' +
                (gpu ? 'WebGPU' : 'CPU') +
                '）'
            );
        } catch (e) {
          finish(e.message === 'stop' ? 'stop' : 'err', e.message === 'stop' ? '已停止，保留已辨識的部分' : '失敗：' + e.message);
        }
        clearInterval(ui);
        $('go').disabled = false;
        $('stopBtn').style.display = 'none';
      };
