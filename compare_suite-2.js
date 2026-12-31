(function () {

      const S = { a: null, b: null },
        ST = { add: '新增', del: '刪除', mod: '修改', same: '相同' };
      let LAST = null,
        selKeys = new Set();
      function parseText(t) {
        t = t.replace(/^\uFEFF/, '');
        // Count possible delimiters outside quoted fields in the first logical record.
        const counts = { '\t': 0, ',': 0, ';': 0 };
        let inQuote = false;
        for (let i = 0; i < t.length; i++) {
          const c = t[i];
          if (c === '"') {
            if (inQuote && t[i + 1] === '"') {
              i++;
              continue;
            }
            inQuote = !inQuote;
            continue;
          }
          if (!inQuote && (c === '\n' || c === '\r')) break;
          if (!inQuote && Object.prototype.hasOwnProperty.call(counts, c)) counts[c]++;
        }
        const d = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        const rows = [];
        let row = [],
          f = '',
          q = false;
        for (let i = 0; i < t.length; i++) {
          const c = t[i];
          if (q) {
            if (c === '"') {
              if (t[i + 1] === '"') {
                f += '"';
                i++;
              } else q = false;
            } else f += c;
          } else if (c === '"' && f === '') q = true;
          else if (c === d) {
            row.push(f);
            f = '';
          } else if (c === '\n' || c === '\r') {
            if (c === '\r' && t[i + 1] === '\n') i++;
            row.push(f);
            rows.push(row);
            row = [];
            f = '';
          } else f += c;
        }
        if (f !== '' || row.length) {
          row.push(f);
          rows.push(row);
        }
        return rows.filter(r => r.some(x => x !== ''));
      }
      const rowsOf = s => (S[s] ? S[s].sheets[S[s].sheet] : null);
      function table(s) {
        const rows = rowsOf(s) || [],
          h = $('hdr').checked,
          n = rows.reduce((m, r) => Math.max(m, r.length), 0),
          seen = {};
        const cols = Array.from({ length: n }, (_, i) => {
          let c = h ? String((rows[0] || [])[i] ?? '').trim() : '';
          c = c || '欄' + (i + 1);
          if (seen[c]) {
            seen[c]++;
            c += '_' + seen[c];
          } else seen[c] = 1;
          return c;
        });
        return { cols, body: rows.slice(h ? 1 : 0), off: h ? 2 : 1 };
      }
      function setSide(s, o) {
        S[s] = o;
        const K = s.toUpperCase(),
          sh = $('sh' + K),
          names = Object.keys(o.sheets);
        sh.innerHTML = names.map(n => `<option>${esc(n)}</option>`).join('');
        sh.style.display = names.length > 1 ? '' : 'none';
        sh.value = o.sheet;
        $('info' + K).textContent = o.name + '：' + rowsOf(s).length + ' 列';
        renderKeys();
        $('tgo').disabled = !(S.a && S.b);
      }
      const parseJobs = { a: 0, b: 0 };
      function parseInWorker(s, payload) {
        const job = ++parseJobs[s];
        const info = $('info' + s.toUpperCase());
        info.textContent = '正在背景解析資料…';
        const fallback = async error => {
          if (job !== parseJobs[s]) return;
          try {
            let sheets = {}, fileName = payload.file ? payload.file.name : (payload.name || '貼上內容');
            if (payload.file && /\.(xlsx|xlsm|xls|xlsb|ods)$/i.test(payload.file.name)) {
              await loadOptionalScript(XLSX_URL, 'XLSX');
              const wb = XLSX.read(await payload.file.arrayBuffer(), { type: 'array' });
              wb.SheetNames.forEach(n => sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }).map(r => r.map(v => String(v))));
            } else {
              let text = payload.text;
              if (payload.file) {
                const buf = await payload.file.arrayBuffer();
                try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
                catch (_) { text = new TextDecoder('big5').decode(buf); }
              }
              sheets[payload.name === '貼上內容' ? '貼上' : '(CSV)'] = parseText(String(text || ''));
            }
            if (job === parseJobs[s]) setSide(s, { name: fileName, sheets, sheet: Object.keys(sheets)[0] });
          } catch (fallbackError) { info.textContent = '讀取失敗：' + (fallbackError.message || error.message); }
        };
        let worker;
        try { worker = ToolWorkers.create('workers/compare_worker.js'); }
        catch (e) { fallback(e); return; }
        let fileName = payload.file ? payload.file.name : (payload.name || '貼上內容');
        const sheets = {};
        const finish = () => {
          if (job !== parseJobs[s]) { worker.terminate(); return; }
          worker.terminate();
          const names = Object.keys(sheets);
          if (!names.length) { info.textContent = '檔案沒有可讀取的工作表或資料列'; return; }
          setSide(s, { name: fileName, sheets, sheet: names[0] });
        };
        worker.onmessage = e => {
          if (job !== parseJobs[s]) { worker.terminate(); return; }
          const m = e.data || {};
          if (m.type === 'start') { fileName = m.name || fileName; }
          else if (m.type === 'sheet-start') sheets[m.name] = [];
          else if (m.type === 'rows') (sheets[m.name] || (sheets[m.name] = [])).push(...m.rows);
          else if (m.type === 'reset') sheets[m.name] = [];
          else if (m.type === 'progress') info.textContent = `背景解析中… 已處理約 ${Number(m.rows || 0).toLocaleString()} 列`;
          else if (m.type === 'done') finish();
          else if (m.type === 'error') { worker.terminate(); info.textContent = '讀取失敗：' + m.message; }
        };
        worker.onerror = e => { worker.terminate(); fallback(Error(e.message || 'Worker 錯誤')); };
        worker.postMessage(payload.file ? { type: 'file', id: job, file: payload.file } : { type: 'text', id: job, name: fileName, text: payload.text });
      }
      function loadFile(s, f) {
        if (!f) return;
        parseInWorker(s, { file: f });
      }
      ['a', 'b'].forEach(s => {
        const K = s.toUpperCase(),
          dz = $('dz' + K),
          fi = $('tf' + K);
        fi.onchange = e => {
          const f = e.target.files[0];
          e.target.value = '';
          if (f) loadFile(s, f);
        };
        dz.onclick = e => {
          if (e.target !== fi) fi.click();
        };
        Tools.dropzone(dz, fi);
        $('sh' + K).onchange = e => {
          S[s].sheet = e.target.value;
          $('info' + K).textContent = S[s].name + '：' + rowsOf(s).length + ' 列';
          renderKeys();
        };
        let tm;
        $('ta' + K).oninput = e => {
          clearTimeout(tm);
          tm = setTimeout(() => {
            const t = e.target.value;
            if (!t.trim()) return;
            parseInWorker(s, { name: '貼上內容', text: t });
          }, 400);
        };
      });
      $('hdr').onchange = renderKeys;
      function renderKeys() {
        const cols = [...new Set(['a', 'b'].filter(s => S[s]).flatMap(s => table(s).cols))];
        if (!cols.length) {
          $('keys').textContent = '（請先載入檔案）';
          return;
        }
        selKeys = new Set([...selKeys].filter(c => cols.includes(c)));
        if (!selKeys.size) selKeys.add(cols[0]);
        $('keys').innerHTML = cols
          .map(
            c =>
              `<label class="chip"><input type="checkbox" class="kc" value="${esc(c)}"${selKeys.has(c) ? ' checked' : ''}>${esc(c)}</label>`
          )
          .join('');
      }
      $('keys').onchange = e => {
        if (e.target.classList.contains('kc')) e.target.checked ? selKeys.add(e.target.value) : selKeys.delete(e.target.value);
      };
      $('tgo').onclick = async () => {
        const compareButton = $('tgo');
        compareButton.disabled = true;
        try {
        const tr = $('trim').checked,
          ic = $('tic').checked;
        const nv = v => {
          let s = String(v ?? '');
          if (tr) s = s.trim();
          if (ic) s = s.toLowerCase();
          if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)) s = String(Number(s));
          return s;
        };
        const A = table('a'),
          B = table('b'),
          cols = [...A.cols, ...B.cols.filter(c => !A.cols.includes(c))],
          both = cols.filter(c => A.cols.includes(c) && B.cols.includes(c));
        const keys = [...selKeys].filter(k => cols.includes(k)),
          pos = $('nokey').checked || !keys.length;
        const obj = (t, r) => {
          const o = {};
          t.cols.forEach((c, i) => (o[c] = r[i] ?? ''));
          return o;
        };
        const keyOf = (o, i) => (pos ? String(i) : keys.map(k => nv(o[k] ?? '')).join('\u0001'));
        const yieldUI = () => new Promise(resolve => setTimeout(resolve, 0));
        let dup = 0;
        const mapB = new Map();
        for (let i = 0; i < B.body.length; i++) {
          const r = B.body[i], o = obj(B, r), k = keyOf(o, i);
          let bucket = mapB.get(k);
          if (!bucket) mapB.set(k, (bucket = [])); else dup++;
          bucket.push({ o, rb: i + B.off, used: false });
          if (i && i % 2000 === 0) { $('sum').textContent = `建立索引中 ${i.toLocaleString()} / ${B.body.length.toLocaleString()} 列…`; await yieldUI(); }
        }
        const seen = new Map(), res = [], st = { add: 0, del: 0, mod: 0, same: 0 };
        for (let i = 0; i < A.body.length; i++) {
          const r = A.body[i], o = obj(A, r), k = keyOf(o, i), c = seen.get(k) || 0;
          seen.set(k, c + 1);
          if (c) dup++;
          const bucket = mapB.get(k), m = bucket && bucket[c], ra = i + A.off;
          if (!m) { res.push({ s: 'del', a: o, ra }); st.del++; }
          else {
            m.used = true;
            const d = both.filter(col => nv(o[col]) !== nv(m.o[col]));
            if (d.length) { res.push({ s: 'mod', a: o, b: m.o, d, ra, rb: m.rb }); st.mod++; }
            else { res.push({ s: 'same', a: o, b: m.o, d: [], ra, rb: m.rb }); st.same++; }
          }
          if (i && i % 2000 === 0) { $('sum').textContent = `比對中 ${i.toLocaleString()} / ${A.body.length.toLocaleString()} 列…`; await yieldUI(); }
        }
        let processed = 0;
        for (const bucket of mapB.values()) for (const m of bucket) {
          if (!m.used) { res.push({ s: 'add', b: m.o, rb: m.rb }); st.add++; }
          if (++processed % 4000 === 0) await yieldUI();
        }
        LAST = {
          res,
          cols,
          st,
          keys: pos ? [] : keys,
          onlyA: A.cols.filter(c => !B.cols.includes(c)),
          onlyB: B.cols.filter(c => !A.cols.includes(c)),
        };
        $('sum').textContent = `新增 ${st.add}　刪除 ${st.del}　修改 ${st.mod}　相同 ${st.same}`;
        const w = [];
        if (dup) w.push(`有 ${dup} 列主鍵重複，已依出現順序配對，建議改選更能辨識唯一列的主鍵`);
        if (LAST.onlyA.length) w.push('只在 A 的欄位：' + LAST.onlyA.join('、'));
        if (LAST.onlyB.length) w.push('只在 B 的欄位：' + LAST.onlyB.join('、'));
        $('warn').textContent = w.join('；');
        $('flt').innerHTML = ['mod', 'add', 'del', 'same']
          .map(k => `<label class="chip"><input type="checkbox" data-s="${k}"${k === 'same' ? '' : ' checked'}>${ST[k]} ${st[k]}</label>`)
          .join('');
        $('resSec').style.display = '';
        renderTable();
        } catch (error) {
          $('sum').textContent = '比對失敗：' + (error && error.message ? error.message : String(error));
        } finally {
          compareButton.disabled = !(S.a && S.b);
        }
      };
      $('flt').onchange = () => renderTable();
      function renderTable() {
        const { res, cols } = LAST,
          on = new Set([...document.querySelectorAll('#flt input:checked')].map(x => x.dataset.s)),
          CAP = 3000;
        const rs = res.filter(r => on.has(r.s)),
          shown = rs.slice(0, CAP);
        const val = (r, c) => (r.a && c in r.a ? r.a[c] : r.b ? (r.b[c] ?? '') : '');
        $('tbl').innerHTML =
          '<thead><tr><th>狀態</th>' +
          cols.map(c => `<th>${esc(c)}</th>`).join('') +
          '</tr></thead><tbody>' +
          shown
            .map(r => {
              const loc = r.s === 'del' ? 'A' + r.ra : r.s === 'add' ? 'B' + r.rb : `A${r.ra}→B${r.rb}`;
              return (
                `<tr class="r-${r.s}"><td class="st">${ST[r.s]} <small>${loc}</small></td>` +
                cols
                  .map(c =>
                    r.s === 'mod' && r.d.includes(c)
                      ? `<td class="chg"><s>${esc(r.a[c])}</s> <b>${esc(r.b[c])}</b></td>`
                      : `<td>${esc(val(r, c))}</td>`
                  )
                  .join('') +
                '</tr>'
              );
            })
            .join('') +
          '</tbody>';
        $('msg').textContent = rs.length > CAP ? `畫面只顯示前 ${CAP} 列（共 ${rs.length} 列），完整內容請下載差異報告` : '';
      }
      $('xl').onclick = async () => {
        try {
        await loadOptionalScript(XLSX_URL, 'XLSX');
        const { res, cols, st, keys, onlyA, onlyB } = LAST,
          wb = XLSX.utils.book_new(),
          add = (n, a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
        add('摘要', [
          ['項目', '數量'],
          ['新增列', st.add],
          ['刪除列', st.del],
          ['修改列', st.mod],
          ['相同列', st.same],
          [],
          ['只在 A 的欄位', onlyA.join('、')],
          ['只在 B 的欄位', onlyB.join('、')],
        ]);
        const kc = keys.length ? keys : [],
          chg = [];
        res
          .filter(r => r.s === 'mod')
          .forEach(r =>
            r.d.forEach(c => chg.push([...(kc.length ? kc.map(k => r.a[k]) : ['A' + r.ra + ' / B' + r.rb]), c, r.a[c], r.b[c]]))
          );
        add('修改明細', [[...(kc.length ? kc : ['列號']), '欄位', '舊值 (A)', '新值 (B)'], ...chg]);
        add('新增列', [['B 列號', ...cols], ...res.filter(r => r.s === 'add').map(r => [r.rb, ...cols.map(c => r.b[c] ?? '')])]);
        add('刪除列', [['A 列號', ...cols], ...res.filter(r => r.s === 'del').map(r => [r.ra, ...cols.map(c => r.a[c] ?? '')])]);
        XLSX.writeFile(wb, 'compare_result.xlsx');
        } catch (e) { $('msg').textContent = 'Excel 報告產生失敗：' + (e.message || e); }
      };
          })();
