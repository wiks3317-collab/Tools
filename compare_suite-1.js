(function () {
      function loadOptionalScript(src, globalName) {
        const SRI = {
          [MAMMOTH_URL]: 'sha384-nFoSjZIoH3CCp8W639jJyQkuPHinJ2NHe7on1xvlUA7SuGfJAfvMldrsoAVm6ECz',
          [XLSX_URL]: 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw',
        };
        return Tools.loadScript(src, { global: globalName, integrity: SRI[src] });
      }
      const MAMMOTH_URL = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';
      const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      const EXT = 'txt,md,js,c,docx,h,cpp,py,java,ts,html,css,json,xml,yml,yaml,csv,sh,sql,log,ini,php,go,rs,rb,kt,swift,cs'.split(',');
      const F = { A: null, B: null };

      // ---- 建立輸入區 ----
      $('inputs').innerHTML = ['A', 'B']
        .map(k => {
          const w = k === 'A' ? '舊' : '新';
          return `<div class="box"><div class="hd"><b>${k}（${w}檔案）</b><span style="flex:1"></span>
    <label class="btn">上傳檔案<input type="file" id="f${k}" data-paste-label="檔案 ${k}"></label>
    <label class="btn">選擇資料夾<input type="file" id="d${k}" webkitdirectory multiple></label></div>
    <input class="pth" id="path${k}" placeholder="檔案路徑（上傳後自動帶入，可手動修改）">
    <select id="sel${k}" hidden></select>
    <textarea id="t${k}" spellcheck="false" placeholder="貼上${w}檔案文字，或使用上方按鈕上傳"></textarea></div>`;
        })
        .join('');

      // ---- 收摺檔案區 ----
      function setFold(f) {
        $('inbody').hidden = f;
        $('tog').textContent = f ? '▼ 展開檔案區' : '▲ 收合檔案區';
      }
      $('tog').onclick = () => setFold(!$('inbody').hidden);

      // ---- 左右兩框同步調整高度 ----
      function syncResize(a, b, cb) {
        const ro = new ResizeObserver(es => {
          for (const e of es) {
            const h = e.target.offsetHeight;
            if (h < 60) continue; // 隱藏中不處理
            const o = e.target === a ? b : a;
            if (Math.abs(o.offsetHeight - h) > 1) o.style.height = h + 'px';
          }
          if (cb) cb();
        });
        ro.observe(a);
        ro.observe(b);
      }
      syncResize($('tA'), $('tB'));

      // ---- 讀檔 ----
      async function readFile(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext === 'doc') throw new Error('不支援舊版 .doc，請先另存為 .docx');
        if (ext === 'docx') {
          await loadOptionalScript(MAMMOTH_URL, 'mammoth');
          return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
        }
        return await file.text();
      }
      async function load(k, file) {
        try {
          $('t' + k).value = await readFile(file);
          $('path' + k).value = file.webkitRelativePath || file.name;
        } catch (err) {
          alert(err.message);
        }
      }
      function setFolder(k, list) {
        F[k] = list;
        const s = $('sel' + k);
        if (!list) {
          s.hidden = true;
          s.innerHTML = '';
          return;
        }
        s.innerHTML =
          `<option value="">— 從資料夾選擇檔案（共 ${list.length} 個）—</option>` +
          list.map((f, i) => `<option value="${i}">${esc(f.webkitRelativePath)}</option>`).join('');
        s.hidden = false;
      }
      ['A', 'B'].forEach(k => {
        $('f' + k).accept = EXT.map(e => '.' + e).join(',');
        $('f' + k).addEventListener('change', e => {
          const f = e.target.files[0];
          e.target.value = '';
          if (f) {
            setFolder(k, null);
            load(k, f);
          }
        });
        $('d' + k).addEventListener('change', e => {
          const list = [...e.target.files]
            .filter(f => !/(^|\/)(\.git|node_modules)\//.test(f.webkitRelativePath) && EXT.includes(f.name.split('.').pop().toLowerCase()))
            .sort((a, b) => a.webkitRelativePath.localeCompare(b.webkitRelativePath));
          e.target.value = '';
          if (list.length) setFolder(k, list);
          else alert('此資料夾中沒有支援的檔案類型');
        });
        $('sel' + k).addEventListener('change', e => {
          const f = F[k] && F[k][e.target.value];
          if (f) load(k, f);
        });
      });

      // ---- 差異演算法（行級 LCS） ----
      function diffLines(a, b, ka, kb) {
        let s = 0;
        while (s < a.length && s < b.length && ka[s] === kb[s]) s++;
        let ea = a.length,
          eb = b.length;
        while (ea > s && eb > s && ka[ea - 1] === kb[eb - 1]) {
          ea--;
          eb--;
        }
        const ops = [];
        for (let i = 0; i < s; i++) ops.push(['=', i, i]);
        const n = ea - s,
          m = eb - s,
          W = m + 1;
        if (n * m > 16e6) {
          // Bounded-memory fallback: align common lines in order instead of marking the
          // entire middle region as unrelated. Exact LCS is reserved for smaller regions.
          const positions = new Map();
          for (let j = s; j < eb; j++) {
            const key = kb[j];
            if (!positions.has(key)) positions.set(key, []);
            positions.get(key).push(j);
          }
          const used = new Map(),
            matches = [];
          let last = s - 1;
          for (let i = s; i < ea; i++) {
            const arr = positions.get(ka[i]);
            if (!arr) continue;
            let p = used.get(ka[i]) || 0;
            while (p < arr.length && arr[p] <= last) p++;
            if (p < arr.length) {
              const j = arr[p];
              used.set(ka[i], p + 1);
              matches.push([i, j]);
              last = j;
            }
          }
          let ai = s,
            bj = s;
          for (const [mi, mj] of matches) {
            while (ai < mi) ops.push(['-', ai++, -1]);
            while (bj < mj) ops.push(['+', -1, bj++]);
            ops.push(['=', mi, mj]);
            ai = mi + 1;
            bj = mj + 1;
          }
          while (ai < ea) ops.push(['-', ai++, -1]);
          while (bj < eb) ops.push(['+', -1, bj++]);
          ops.big = true;
        } else {
          const L = new Uint32Array((n + 1) * W);
          for (let i = n - 1; i >= 0; i--)
            for (let j = m - 1; j >= 0; j--)
              L[i * W + j] = ka[s + i] === kb[s + j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
          let i = 0,
            j = 0;
          while (i < n && j < m) {
            if (ka[s + i] === kb[s + j]) {
              ops.push(['=', s + i, s + j]);
              i++;
              j++;
            } else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) {
              ops.push(['-', s + i, -1]);
              i++;
            } else {
              ops.push(['+', -1, s + j]);
              j++;
            }
          }
          while (i < n) ops.push(['-', s + i++, -1]);
          while (j < m) ops.push(['+', -1, s + j++]);
        }
        for (let k = 0; k < a.length - ea; k++) ops.push(['=', ea + k, eb + k]);
        return ops;
      }

      // ---- 虛擬捲動渲染（只繪製可見的行） ----
      const RH = 20,
        BUF = 40;
      const pA = $('pA'),
        pB = $('pB');
      let rows = [],
        blocks = [],
        cur = -1,
        cs = -1,
        ce = -1,
        rs = -1,
        re = -1,
        winA,
        winB;

      function rowHtml(i, side) {
        const r = rows[i],
          A = side === 'A';
        const cls = r.k === '=' ? '' : A ? (r.k === '-' ? 'del' : 'e') : r.k === '+' ? 'add' : 'e';
        return `<div class="r ${cls}${i >= cs && i <= ce ? ' cur' : ''}"><span class="n">${(A ? r.a : r.b) || ''}</span><span class="t">${esc(A ? r.ta : r.tb)}</span></div>`;
      }
      function render(force) {
        if (!winA) return;
        const top = pA.scrollTop,
          h = pA.clientHeight || 400;
        const vf = Math.floor(top / RH),
          vl = Math.ceil((top + h) / RH);
        if (!force && rs >= 0 && vf >= rs && vl <= re && (rs === 0 || vf - rs >= 10) && (re === rows.length || re - vl >= 10)) return;
        rs = Math.max(0, vf - BUF);
        re = Math.min(rows.length, vl + BUF);
        let a = '',
          b = '';
        for (let i = rs; i < re; i++) {
          a += rowHtml(i, 'A');
          b += rowHtml(i, 'B');
        }
        winA.style.top = winB.style.top = rs * RH + 'px';
        winA.innerHTML = a;
        winB.innerHTML = b;
      }
      [
        [pA, pB],
        [pB, pA],
      ].forEach(([from, to]) =>
        from.addEventListener(
          'scroll',
          () => {
            if (Math.abs(to.scrollTop - from.scrollTop) > 0.5) to.scrollTop = from.scrollTop;
            if (Math.abs(to.scrollLeft - from.scrollLeft) > 0.5) to.scrollLeft = from.scrollLeft;
            render();
          },
          { passive: true }
        )
      );
      syncResize(pA, pB, () => render(true));

      // ---- 差異導覽 ----
      function updNav() {
        $('cnt').textContent = blocks.length ? `${cur + 1} / ${blocks.length}` : '0 / 0';
        $('prev').disabled = $('next').disabled = !blocks.length;
      }
      function go(d) {
        if (!blocks.length) return;
        cur = cur < 0 ? (d > 0 ? 0 : blocks.length - 1) : (cur + d + blocks.length) % blocks.length;
        cs = blocks[cur].s;
        ce = blocks[cur].e;
        pA.scrollTop = pB.scrollTop = Math.max(0, cs * RH - pA.clientHeight / 3);
        render(true);
        updNav();
        const t = $('res').getBoundingClientRect().top;
        if (t < 0 || t > innerHeight * 0.5) $('res').scrollIntoView({ block: 'start' });
      }
      $('prev').onclick = () => go(-1);
      $('next').onclick = () => go(1);
      document.addEventListener('keydown', e => {
        if (!$('pane-text').classList.contains('on')) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'n' || e.key === 'N') go(1);
        else if (e.key === 'p' || e.key === 'P') go(-1);
      });

      // ---- 執行比對：大型 LCS 計算移至本機 Web Worker ----
      function diffInWorker(textA, textB, ignoreWs, ignoreCase) {
        return new Promise((resolve, reject) => {
          let worker;
          try { worker = ToolWorkers.create('workers/compare_worker.js'); }
          catch (e) { reject(e); return; }
          let settled = false;
          const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            worker.terminate();
            fn(value);
          };
          worker.onmessage = e => {
            const m = e.data || {};
            if (m.type === 'done') finish(resolve, m);
            else if (m.type === 'error') finish(reject, Error(m.message || '差異計算失敗'));
          };
          worker.onerror = e => finish(reject, Error(e.message || '差異比對 Worker 載入失敗'));
          worker.postMessage({ textA, textB, ignoreWs, ignoreCase });
        });
      }
      async function run() {
        const btn = $('go');
        if (btn.disabled) return;
        btn.disabled = true;
        $('stat').textContent = '正在背景計算差異…';
        const split = t => (t === '' ? [] : t.split(/\r\n|\r|\n/));
        const textA = $('tA').value, textB = $('tB').value;
        let A, B, packed, count, big = false;
        try {
          try {
            const result = await diffInWorker(textA, textB, $('ws').checked, $('ic').checked);
            A = split(textA);
            B = split(textB);
            packed = new Int32Array(result.buffer);
            count = result.count;
            big = !!result.big;
          } catch (workerError) {
            // Worker 不支援或無法載入時，使用原本演算法確保功能相容。
            A = split(textA);
            B = split(textB);
            const norm = l => {
              if ($('ws').checked) l = l.replace(/\s+$/, '');
              if ($('ic').checked) l = l.toLowerCase();
              return l;
            };
            const ops = diffLines(A, B, A.map(norm), B.map(norm));
            count = ops.length;
            big = !!ops.big;
            packed = new Int32Array(count * 3);
            ops.forEach(([op, i, j], k) => {
              packed[k * 3] = op === '=' ? 0 : op === '-' ? 1 : 2;
              packed[k * 3 + 1] = i;
              packed[k * 3 + 2] = j;
            });
          }

          let add = 0, del = 0;
          rows = new Array(count);
          for (let k = 0; k < count; k++) {
            const p = k * 3, op = packed[p], i = packed[p + 1], j = packed[p + 2];
            if (op === 0) rows[k] = { k: '=', a: i + 1, b: j + 1, ta: A[i], tb: B[j] };
            else if (op === 1) { del++; rows[k] = { k: '-', a: i + 1, b: 0, ta: A[i], tb: '' }; }
            else { add++; rows[k] = { k: '+', a: 0, b: j + 1, ta: '', tb: B[j] }; }
          }
          blocks = [];
          rows.forEach((r, i) => {
            if (r.k === '=') return;
            const l = blocks[blocks.length - 1];
            if (l && l.e === i - 1) l.e = i;
            else blocks.push({ s: i, e: i });
          });
          let ml = 0;
          for (const l of A) ml = Math.max(ml, l.length + (l.split('\t').length - 1) * 3);
          for (const l of B) ml = Math.max(ml, l.length + (l.split('\t').length - 1) * 3);
          for (const p of [pA, pB]) {
            p.innerHTML = `<div class="sizer" style="height:${rows.length * RH}px;width:calc(72px + ${ml}ch)"><div class="win"></div></div>`;
            p.scrollTop = 0;
            p.scrollLeft = 0;
          }
          winA = pA.querySelector('.win');
          winB = pB.querySelector('.win');
          cur = cs = ce = rs = re = -1;
          $('rpA').textContent = $('pathA').value.trim() || '（未指定路徑）';
          $('rpB').textContent = $('pathB').value.trim() || '（未指定路徑）';
          $('res').style.display = 'grid';
          $('stat').innerHTML =
            `<span class="ga">新增 ${add} 行</span> <span class="gd">刪除 ${del} 行</span>` +
            (add + del === 0 ? ' 兩個檔案內容相同' : '') +
            (big ? ' （檔案過大，已簡化比對）' : '');
          setFold(true);
          render(true);
          updNav();
          if (blocks.length) go(1);
          window.scrollTo({ top: 0 });
          if (!blocks.length) $('res').scrollIntoView({ block: 'start' });
        } catch (error) {
          $('stat').textContent = '比對失敗：' + (error.message || error);
        } finally {
          btn.disabled = false;
        }
      }
      $('go').onclick = run;

      $('swap').onclick = () => {
        [$('tA').value, $('tB').value] = [$('tB').value, $('tA').value];
        [$('pathA').value, $('pathB').value] = [$('pathB').value, $('pathA').value];
        const t = F.A;
        setFolder('A', F.B);
        setFolder('B', t);
      };
      $('clr').onclick = () => {
        ['A', 'B'].forEach(k => {
          $('t' + k).value = '';
          $('path' + k).value = '';
          setFolder(k, null);
        });
        $('res').style.display = 'none';
        $('stat').textContent = '';
        rows = [];
        blocks = [];
        cur = -1;
        updNav();
        setFold(false);
      };
          })();
