const API = 'https://pcc-api.openfun.app/api';


      /* ===== 分頁 ===== */
      function showTab(id) {
        document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.p === id));
        document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === id));
      }
      document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) showTab(b.dataset.p); });

      /* ===== 機關清單 ===== */
      let UNITS = new Map();   // id -> name
      let unitsLoaded = false;

      function collectUnits(node, out) {
        if (Array.isArray(node)) { node.forEach(n => collectUnits(n, out)); return; }
        if (!node || typeof node !== 'object') return;
        const id = node.unit_id ?? node.id ?? node.code;
        const name = node.unit_name ?? node.name;
        if (typeof id === 'string' && typeof name === 'string') out.set(id, name);
        for (const [k, v] of Object.entries(node)) {
          if (typeof v === 'string' && /^[\d.]+$/.test(k)) out.set(k, v);
          else if (v && typeof v === 'object') collectUnits(v, out);
        }
      }

      async function loadUnits() {
        if (unitsLoaded) return;
        const res = await fetch(`${API}/unit`);
        if (!res.ok) throw new Error('機關清單載入失敗（' + res.status + '）');
        collectUnits(await res.json(), UNITS);
        if (!UNITS.size) throw new Error('機關清單格式無法辨識');
        unitsLoaded = true;
      }

      function findUnits(q) {
        q = q.trim().toLowerCase();
        const hits = [];
        UNITS.forEach((name, id) => { if (id.toLowerCase().startsWith(q) || name.toLowerCase().includes(q)) hits.push([id, name]); });
        return hits.sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
      }

      async function copy(text) {
        return Tools.copy(text).then(() => true, () => false);
      }

      $('uf').addEventListener('submit', async e => {
        e.preventDefault();
        const q = $('uq').value.trim();
        if (!q) return;
        $('ust').textContent = '查詢中…';
        try { await loadUnits(); } catch (err) {
          $('ust').innerHTML = `<span class="err">${esc(err.message)}。</span>也可以先用「標案查詢」找到公告，列表的機關欄位會顯示代碼。`;
          return;
        }
        const hits = findUnits(q);
        $('ust').textContent = hits.length ? `找到 ${hits.length} 個機關${hits.length > 200 ? '，只顯示前 200 個，請輸入更完整的名稱' : ''}。` : '找不到符合的機關，請換個關鍵字。';
        $('utb').innerHTML = hits.length ? hits.slice(0, 200).map(([id, name]) =>
          `<tr><td class="code">${esc(id)}</td><td>${esc(name)}</td>
           <td class="acts"><button data-copy="${esc(id)}">複製代碼</button><button data-go="${esc(id)}" data-name="${esc(name)}">查詢標案</button></td></tr>`).join('')
          : '<tr><td colspan="3" class="sm">沒有符合的機關。</td></tr>';
      });

      $('utb').addEventListener('click', async e => {
        const c = e.target.closest('button[data-copy]');
        if (c) { const ok = await copy(c.dataset.copy); c.textContent = ok ? '已複製' : '請手動複製'; setTimeout(() => c.textContent = '複製代碼', 1200); return; }
        const g = e.target.closest('button[data-go]');
        if (g) { showTab('p-search'); $('mode').value = 'unit'; $('q').value = g.dataset.go; runQuery('listbyunit', g.dataset.go, g.dataset.name); }
      });

      /* ===== 標案查詢 ===== */
      let S = { records: [], page: 0, totalPages: 0, total: 0, mode: '', q: '', busy: false };
      const https = u => String(u || '').replace(/^http:\/\//i, 'https://');
      // 全文檢索：用標案案號查，查到後在結果按「檢視」。招標、決標公告都適用。
      function searchUrl(r) {
        if (!r.job_number) return '';
        const status = /決標/.test(r.brief?.type || '') ? '決標' : '招標';
        const roc = Number(String(r.date).slice(0, 4)) - 1911;
        return `https://web.pcc.gov.tw/prkms/tender/common/bulletion/readBulletion?querySentence=${encodeURIComponent(r.job_number)}&tenderStatusType=${encodeURIComponent(status)}&sortCol=TENDER_NOTICE_DATE&timeRange=${roc}&pageSize=10`;
      }
      // 詳細資料 API：用機關代碼＋標案案號自行組網址（一律 https）
      function detailUrl(r) {
        if (r.unit_id && r.job_number) return `${API}/tender?unit_id=${encodeURIComponent(r.unit_id)}&job_number=${encodeURIComponent(r.job_number)}`;
        return https(r.tender_api_url);
      }
      const yearOf = r => String(r.date).slice(0, 4);
      const fmtDate = d => { d = String(d); return d.length === 8 ? `${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)}` : d; };
      const tagCls = t => /招標/.test(t) ? 't' : /決標/.test(t) ? 'a' : '';

      function apiUrl(mode, q, page) {
        return `${API}/${mode}?${mode === 'listbyunit' ? 'unit_id' : 'query'}=${encodeURIComponent(q)}&page=${page}`;
      }

      async function loadPage(page) {
        const res = await fetch(apiUrl(S.mode, S.q, page));
        if (!res.ok) throw new Error('伺服器回應 ' + res.status);
        const j = await res.json();
        S.totalPages = j.total_pages || 1;
        S.total = j.total_records ?? S.total;
        S.page = page;
        S.records.push(...(j.records || []));
        // 把看到的機關補進對照表
        S.records.forEach(r => { if (r.unit_id && r.unit_name) UNITS.set(r.unit_id, r.unit_name); });
      }

      function setBusy(b) {
        S.busy = b;
        $('go').disabled = b;
        $('more').disabled = b || S.page >= S.totalPages;
        $('all').disabled = b || S.page >= S.totalPages;
      }
      function fail(e) {
        setBusy(false);
        $('st').innerHTML = `<span class="err">載入失敗：</span>${esc(e.message)}。可能是網路問題或 API 暫時無法使用，請稍後再試。`;
      }

      async function runQuery(mode, q, label) {
        S = { records: [], page: 0, totalPages: 0, total: 0, mode, q, busy: false };
        $('pick').innerHTML = '';
        setBusy(true);
        $('st').textContent = '搜尋中…';
        try { await loadPage(1); } catch (err) { return fail(err); }
        setBusy(false);
        render();
        if (label) $('st').textContent = `機關：${label}（${q}）。` + $('st').textContent;
      }

      $('f').addEventListener('submit', async e => {
        e.preventDefault();
        const mode = $('mode').value, q = $('q').value.trim();
        if (!q) return;
        if (mode !== 'unit') return runQuery(mode, q);
        if (/^[\d.]+$/.test(q)) return runQuery('listbyunit', q, UNITS.get(q) || '');
        $('st').textContent = '正在比對機關名稱…';
        try { await loadUnits(); } catch (err) {
          $('st').innerHTML = `<span class="err">${esc(err.message)}。</span>請改用機關代碼，或選「標案名稱」搜尋。`;
          return;
        }
        const hits = findUnits(q);
        if (!hits.length) { $('st').textContent = '找不到符合的機關，請換個名稱。'; return; }
        if (hits.length === 1) return runQuery('listbyunit', hits[0][0], hits[0][1]);
        const exact = hits.find(h => h[1] === q);
        if (exact) return runQuery('listbyunit', exact[0], exact[1]);
        $('st').textContent = `有 ${hits.length} 個機關符合，請選一個${hits.length > 40 ? '（只顯示前 40 個，可輸入更完整的名稱）' : ''}：`;
        $('pick').innerHTML = `<div class="pick">${hits.slice(0, 40).map(([id, name]) =>
          `<button class="chip-btn" data-id="${esc(id)}" data-name="${esc(name)}">${esc(name)}　${esc(id)}</button>`).join('')}</div>`;
      });

      $('pick').addEventListener('click', e => {
        const b = e.target.closest('button[data-id]');
        if (b) runQuery('listbyunit', b.dataset.id, b.dataset.name);
      });

      $('more').onclick = async () => {
        setBusy(true);
        try { await loadPage(S.page + 1); } catch (err) { return fail(err); }
        setBusy(false); render();
      };
      $('all').onclick = async () => {
        setBusy(true);
        try {
          const last = Math.min(S.totalPages, 20);
          while (S.page < last) {
            await loadPage(S.page + 1);
            $('st').textContent = `載入中… ${S.page} / ${last} 頁`;
            await new Promise(r => setTimeout(r, 400));
          }
        } catch (err) { return fail(err); }
        setBusy(false); render();
      };
      ['ftype', 'fyear', 'funit'].forEach(id => $(id).addEventListener('input', render));

      function filtered() {
        const t = $('ftype').value, y = $('fyear').value, u = $('funit').value.trim();
        return S.records.filter(r =>
          (!t || (r.brief?.type || '').includes(t)) &&
          (!y || yearOf(r) === y) &&
          (!u || (r.unit_name || '').includes(u)));
      }

      function render() {
        const years = [...new Set(S.records.map(yearOf))].sort().reverse();
        const cur = $('fyear').value;
        $('fyear').innerHTML = '<option value="">全部</option>' + years.map(y => `<option ${y === cur ? 'selected' : ''}>${y}</option>`).join('');
        const rows = filtered();
        if (!S.busy) {
          $('st').textContent = S.records.length
            ? `共 ${S.total} 筆，已載入 ${S.records.length} 筆（第 ${S.page} / ${S.totalPages} 頁），目前顯示 ${rows.length} 筆。`
            : '沒有找到符合的公告，請換個關鍵字試試。';
        }
        setBusy(S.busy);

        $('tb').innerHTML = rows.length ? rows.map(r => {
          const b = r.brief || {};
          const cos = b.companies?.names?.length ? `<div class="sm">廠商：${esc(b.companies.names.join('、'))}</div>` : '';
          const su = searchUrl(r);
          const link = su ? `<a href="${esc(su)}" target="_blank" rel="noopener" title="用標案案號在採購網查詢，結果頁按「檢視」">案號查詢</a>` : '';
          return `<tr><td class="d">${fmtDate(r.date)}</td>
            <td><span class="tag ${tagCls(b.type || '')}">${esc(b.type || '—')}</span></td>
            <td>${esc(r.unit_name)}<div class="code">${esc(r.unit_id)}</div></td>
            <td>${esc(b.title)}${cos}</td>
            <td class="acts"><button data-i="${S.records.indexOf(r)}">詳細</button>${link}</td></tr>`;
        }).join('') : '<tr><td colspan="5" class="sm">沒有符合條件的公告。</td></tr>';
        renderStats(rows);
      }

      function renderStats(rows) {
        const by = {};
        rows.forEach(r => {
          const y = yearOf(r), t = r.brief?.type || '';
          by[y] ??= { t: 0, a: 0 };
          if (t.includes('招標')) by[y].t++; else if (t.includes('決標')) by[y].a++;
        });
        const ys = Object.keys(by).sort().reverse();
        const max = Math.max(1, ...ys.map(y => Math.max(by[y].t, by[y].a)));
        $('bars').innerHTML = ys.length ? ys.map(y => `<div class="bar"><b>${y}</b><div class="track">
          <div class="seg t" style="width:${by[y].t / max * 80}%"><span>${by[y].t}</span></div>
          <div class="seg a" style="width:${by[y].a / max * 80}%"><span>${by[y].a}</span></div></div></div>`).join('')
          : '<p class="sm">尚無資料。</p>';
      }

      /* ===== 詳細資料 ===== */
      $('tb').addEventListener('click', async e => {
        const btn = e.target.closest('button[data-i]');
        if (!btn) return;
        const r = S.records[+btn.dataset.i];
        $('dbody').innerHTML = `<h2>${esc(r.brief?.title)}</h2><p class="sm">載入詳細資料中…</p>`;
        $('dlg').showModal();
        try {
          const res = await fetch(detailUrl(r));
          if (!res.ok) throw new Error('伺服器回應 ' + res.status);
          const j = await res.json();
          const want = /預算金額|總決標金額|決標金額|截止投標|開標時間|決標日期|招標方式|決標方式|得標廠商名稱|履約地點/;
          $('dbody').innerHTML = `<h2>${esc(r.brief?.title)}</h2><p class="sm">${esc(r.unit_name)}　<span class="code">${esc(r.unit_id)}</span></p>` +
            ((j.records || []).slice(0, 4).map(x => {
              const items = Object.entries(x.detail || {}).filter(([k, v]) => want.test(k) && typeof v === 'string' && v).slice(0, 12);
              return `<p><span class="tag ${tagCls(x.brief?.type || '')}">${esc(x.brief?.type)}</span> ${fmtDate(x.date)}</p>` +
                (items.length ? `<dl>${items.map(([k, v]) => `<dt>${esc(k.split(':').slice(-2).join(' ‧ '))}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '<p class="sm">此公告沒有可摘要的欄位，請至官網查看。</p>');
            }).join('') || '<p class="sm">查無詳細資料。</p>');
        } catch (err) {
          $('dbody').innerHTML = `<h2>${esc(r.brief?.title)}</h2><p><span class="err">詳細資料載入失敗：</span>${esc(err.message)}。請改用「官網」連結查看。</p>`;
        }
      });
      $('dclose').onclick = () => $('dlg').close();
