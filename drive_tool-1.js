const API_URL = 'https://script.google.com/macros/s/AKfycbymiVxR4ZBFdoLmN4xgRzRmkc0En5njWtjJZu6I-Mf0_bWTEHCVbVrLAg1qfaeMExxn_w/exec';
      const MAX_UPLOAD_MB = 100;
      // 從網址讀入金鑰後一律從網址列移除，避免留在瀏覽器歷史；建議用 #token=（fragment 不會送到伺服器），舊 ?token= 仍相容讀取
      const STRIP_TOKEN_FROM_URL = true;
      const LOW_HOURS = 6;
      const SKIP_NAMES = /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;
      const KEY = { token: 'gas_drive_bridge_token', remember: 'gas_drive_bridge_remember' };

      const store = {
        get: k => {
          try {
            return Tools.store.getRaw(k);
          } catch (e) {
            return null;
          }
        },
        set: (k, v) => {
          try {
            Tools.store.setRaw(k, v);
          } catch (e) {}
        },
        del: k => {
          try {
            Tools.store.remove(k);
          } catch (e) {}
        },
      };

      let allItems = [];
      let currentFolderId = '';
      let breadcrumb = [];
      let selectedIds = new Set();
      let busy = false;
      let loadSeq = 0;


      function setStatus(el, msg, type = '') {
        el.textContent = msg;
        el.className = 'status' + (type ? ' ' + type : '');
      }

      function formatBytes(bytes) {
        if (bytes === null || bytes === undefined || bytes === '' || !Number.isFinite(Number(bytes))) return '-';
        return Tools.fmt.size(bytes);
      }

      function formatRemain(h) {
        const n = Number(h);
        if (h === null || h === undefined || h === '' || !Number.isFinite(n)) return '-';
        if (n < 1) return '不到 1 小時';
        if (n < 24) return `${Math.floor(n)} 小時`;
        const d = Math.floor(n / 24),
          r = Math.floor(n % 24);
        return r ? `${d} 天 ${r} 小時` : `${d} 天`;
      }

      function formatTime(v) {
        const d = new Date(v);
        if (!v || isNaN(d)) return '-';
        const p = Tools.fmt.pad2;
        return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
      }

      /* ===== 存取金鑰 ===== */
      function updateTokenSummary() {
        $('tokenSummary').textContent = $('accessToken').value.trim() ? '已設定金鑰' : '尚未設定';
      }

      function saveToken() {
        store.set(KEY.remember, String($('rememberToken').checked));
        if ($('rememberToken').checked) store.set(KEY.token, $('accessToken').value.trim());
        else store.del(KEY.token);
        updateTokenSummary();
      }

      function loadSavedToken() {
        const r = store.get(KEY.remember);
        if (r !== null) $('rememberToken').checked = r === 'true';
        if ($('rememberToken').checked) $('accessToken').value = store.get(KEY.token) || '';
        updateTokenSummary();
      }

      function applyUrlToken() {
        const params = new URLSearchParams(location.search);
        const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
        const t = hashParams.get('token') || params.get('token');
        if (!t) return false;
        $('accessToken').value = t.trim();
        saveToken();
        if (STRIP_TOKEN_FROM_URL && history.replaceState) {
          params.delete('token');
          hashParams.delete('token');
          const q = params.toString();
          const h = hashParams.toString();
          history.replaceState({}, document.title, location.pathname + (q ? '?' + q : '') + (h ? '#' + h : ''));
        }
        return true;
      }

      function getToken() {
        saveToken();
        const token = $('accessToken').value.trim();
        if (!token) throw new Error('請先輸入存取金鑰（ACCESS_TOKEN）。');
        if (API_URL.includes('你的部署ID')) throw new Error('請先在本頁的 API_URL 填入你的 Apps Script 部署網址。');
        return token;
      }

      /* ===== API ===== */
      async function api(params, { post, timeout = 60000 } = {}) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeout);
        try {
          let url = API_URL;
          const init = { signal: ctrl.signal };
          if (post) {
            init.method = 'POST';
            init.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
            init.body = JSON.stringify(post);
          } else {
            url +=
              '?' +
              Object.entries(params)
                .filter(([, v]) => v !== undefined && v !== '')
                .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
                .join('&');
          }
          const res = await fetch(url, init);
          let data;
          try {
            data = await res.json();
          } catch (e) {
            throw new Error('伺服器回應格式不正確，請確認 Apps Script 已部署且存取權限設為「所有人」。');
          }
          if (!data.ok) throw new Error(data.error || '操作失敗');
          return data;
        } catch (e) {
          if (e.name === 'AbortError') throw new Error('連線逾時，請稍後再試。');
          throw e;
        } finally {
          clearTimeout(timer);
        }
      }

      const folderParam = () => (currentFolderId ? { folderId: currentFolderId } : {});

      /* ===== 忙碌狀態 ===== */
      const BUSY_BTNS = ['refreshBtn', 'refreshInnerBtn', 'createFolderBtn', 'downloadAllBtn', 'clearAllBtn', 'pickFilesBtn', 'pickFolderBtn'];

      function updateBatchButtons() {
        $('batchDownloadBtn').disabled = busy || !selectedIds.size;
        $('batchDeleteBtn').disabled = busy || !selectedIds.size;
        $('batchDownloadBtn').textContent = selectedIds.size ? `下載勾選（${selectedIds.size}）` : '下載勾選';
        $('batchDeleteBtn').textContent = selectedIds.size ? `刪除勾選（${selectedIds.size}）` : '刪除勾選';
      }

      function setBusy(v) {
        busy = v;
        BUSY_BTNS.forEach(id => ($(id).disabled = v));
        document.querySelectorAll('#fileTableBody button').forEach(b => (b.disabled = v));
        updateBatchButtons();
      }

      async function guarded(fn) {
        if (busy) return;
        setBusy(true);
        try {
          await fn();
        } finally {
          setBusy(false);
        }
      }

      /* ===== 列表 ===== */
      function renderBreadcrumb() {
        const box = $('breadcrumbBar');
        if (!breadcrumb.length) {
          box.innerHTML = '<button type="button" class="on">根目錄</button>';
          return;
        }
        box.innerHTML = breadcrumb
          .map((c, i) => {
            const last = i === breadcrumb.length - 1;
            return (
              (i ? '<span>/</span>' : '') +
              `<button type="button" class="${last ? 'on' : ''}" ${last ? 'disabled' : `data-act="open" data-id="${esc(c.id)}"`}>${esc(c.name)}</button>`
            );
          })
          .join('');
      }

      function visibleItems() {
        const kw = $('searchInput').value.trim().toLowerCase();
        const mode = $('sortSelect').value;
        const t = x => new Date(x.createdAt || 0).getTime() || 0;
        const list = allItems.filter(it => !kw || String(it.name || '').toLowerCase().includes(kw));
        list.sort((a, b) => {
          if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
          switch (mode) {
            case 'created_asc':
              return t(a) - t(b);
            case 'name_asc':
              return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant', { sensitivity: 'base' });
            case 'name_desc':
              return String(b.name || '').localeCompare(String(a.name || ''), 'zh-Hant', { sensitivity: 'base' });
            case 'size_desc':
              return Number(b.size || 0) - Number(a.size || 0);
            case 'size_asc':
              return Number(a.size || 0) - Number(b.size || 0);
            case 'remaining_asc':
              return Number(a.remainingHours ?? 9999) - Number(b.remainingHours ?? 9999);
            case 'remaining_desc':
              return Number(b.remainingHours ?? 0) - Number(a.remainingHours ?? 0);
            default:
              return t(b) - t(a);
          }
        });
        return list;
      }

      function syncSelectAll(list) {
        const all = $('selectAllCheckbox');
        const n = list.filter(it => selectedIds.has(it.id)).length;
        all.checked = list.length > 0 && n === list.length;
        all.indeterminate = n > 0 && n < list.length;
        updateBatchButtons();
      }

      function refreshView() {
        renderBreadcrumb();
        const list = visibleItems();
        const kw = $('searchInput').value.trim();
        $('fileCount').textContent = kw ? `顯示 ${list.length} / ${allItems.length} 個項目` : `${allItems.length} 個項目`;
        if (!list.length) {
          const msg = kw ? `找不到符合「${esc(kw)}」的項目。` : '目前資料夾內沒有檔案或子資料夾。';
          $('fileTableBody').innerHTML = `<tr><td colspan="6" class="empty">${msg}</td></tr>`;
          syncSelectAll([]);
          return;
        }
        $('fileTableBody').innerHTML = list
          .map(it => {
            const isFolder = it.type === 'folder';
            const id = esc(it.id);
            const name = isFolder
              ? `<button type="button" class="link" data-act="open" data-id="${id}">📁 ${esc(it.name)}</button>`
              : `📄 ${esc(it.name)}`;
            const low = Number(it.remainingHours) < LOW_HOURS ? ' low' : '';
            return `<tr>
              <td><input type="checkbox" data-id="${id}" ${selectedIds.has(it.id) ? 'checked' : ''} aria-label="選取 ${esc(it.name)}" /></td>
              <td class="name">${name}</td>
              <td>${isFolder ? '-' : formatBytes(it.size)}</td>
              <td>${formatTime(it.createdAt)}</td>
              <td><span class="badge${low}">${formatRemain(it.remainingHours)}</span></td>
              <td><div class="acts">${isFolder ? '' : `<button type="button" data-act="download" data-id="${id}">下載</button>`}<button type="button" class="danger" data-act="delete" data-id="${id}">刪除</button></div></td>
            </tr>`;
          })
          .join('');
        syncSelectAll(list);
      }

      // keep=true：保留前一個操作（刪除、建立…）的結果訊息，不被「列表已更新」蓋掉
      async function loadFileList(keep = false) {
        const seq = ++loadSeq;
        try {
          const token = getToken();
          $('refreshBtn').disabled = $('refreshInnerBtn').disabled = true;
          if (keep !== true) setStatus($('listStatus'), '正在載入檔案列表…');
          const data = await api({ action: 'list', token, ...folderParam() });
          if (seq !== loadSeq) return;
          currentFolderId = data.currentFolderId || currentFolderId;
          breadcrumb = Array.isArray(data.breadcrumb) ? data.breadcrumb : [];
          allItems = Array.isArray(data.files) ? data.files : [];
          const valid = new Set(allItems.map(i => i.id));
          selectedIds = new Set([...selectedIds].filter(id => valid.has(id)));
          refreshView();
          if (keep !== true) setStatus($('listStatus'), '列表已更新。', 'ok');
        } catch (err) {
          if (seq !== loadSeq) return;
          setStatus($('listStatus'), `列表載入失敗：${err.message}`, 'err');
        } finally {
          if (seq === loadSeq && !busy) $('refreshBtn').disabled = $('refreshInnerBtn').disabled = false;
        }
      }

      function enterFolder(id) {
        if (busy) return;
        currentFolderId = id || '';
        selectedIds.clear();
        loadFileList();
      }

      async function createFolder() {
        let token;
        try {
          token = getToken();
        } catch (err) {
          return setStatus($('listStatus'), `建立失敗：${err.message}`, 'err');
        }
        const name = (window.prompt('請輸入新資料夾名稱：') || '').trim();
        if (!name) return;
        await guarded(async () => {
          try {
            setStatus($('listStatus'), `正在建立資料夾「${name}」…`);
            const data = await api({ action: 'mkdir', token, name, ...folderParam() });
            setStatus($('listStatus'), `已建立資料夾「${data.folder?.name || name}」。`, 'ok');
            await loadFileList(true);
          } catch (err) {
            setStatus($('listStatus'), `建立失敗：${err.message}`, 'err');
          }
        });
      }

      /* ===== 上傳 ===== */
      const fileToBase64 = file =>
        new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => {
            const s = String(r.result || '');
            const i = s.indexOf(',');
            resolve(i >= 0 ? s.slice(i + 1) : s);
          };
          r.onerror = () => reject(new Error('讀取本機檔案失敗'));
          r.readAsDataURL(file);
        });

      async function uploadOne(entry, token) {
        if (entry.file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`超過上限（${MAX_UPLOAD_MB} MB）`);
        const base64 = await fileToBase64(entry.file);
        const data = await api(null, {
          timeout: 300000,
          post: {
            token,
            folderId: currentFolderId || undefined,
            fileName: entry.file.name,
            relativePath: entry.relativePath || '',
            mimeType: entry.file.type || 'application/octet-stream',
            base64,
          },
        });
        return data.file;
      }

      const warnLeave = e => {
        e.preventDefault();
        e.returnValue = '';
      };

      async function uploadEntries(entries) {
        let list = Array.from(entries || []).filter(e => e && e.file);
        const skipped = list.filter(e => SKIP_NAMES.test(e.file.name)).length;
        list = list.filter(e => !SKIP_NAMES.test(e.file.name));
        if (!list.length) return;
        if (busy) return setStatus($('uploadStatus'), '目前有其他作業進行中，請稍候完成。', 'err');
        let token;
        try {
          token = getToken();
        } catch (err) {
          return setStatus($('uploadStatus'), `上傳失敗：${err.message}`, 'err');
        }
        await guarded(async () => {
          window.addEventListener('beforeunload', warnLeave);
          $('progressArea').style.display = 'block';
          $('bar').style.width = '0';
          setStatus($('uploadStatus'), '');
          $('statusList').innerHTML = list
            .map(e => `<li><span class="nm">${esc(e.relativePath || e.file.name)}</span><span class="st"> — 等待中</span></li>`)
            .join('');
          const lis = $('statusList').children;
          let ok = 0,
            fail = 0;
          for (let i = 0; i < list.length; i++) {
            $('uploadSummary').textContent = `上傳中 ${i + 1}/${list.length}`;
            $('progressText').textContent = `上傳中（${i + 1} / ${list.length}）`;
            const li = lis[i];
            li.querySelector('.st').textContent = ' — 上傳中…';
            li.scrollIntoView({ block: 'nearest' });
            try {
              await uploadOne(list[i], token);
              ok++;
              li.className = 'ok';
              li.querySelector('.st').textContent = ' — 完成';
            } catch (err) {
              fail++;
              li.className = 'err';
              li.querySelector('.st').textContent = ` — ${err.message}`;
            }
            $('bar').style.width = ((i + 1) / list.length) * 100 + '%';
          }
          window.removeEventListener('beforeunload', warnLeave);
          $('uploadSummary').textContent = '支援多檔與整包資料夾';
          $('progressText').textContent = `完成：成功 ${ok} 個，失敗 ${fail} 個${skipped ? `（略過 ${skipped} 個系統檔）` : ''}`;
          $('fileInput').value = '';
          $('folderInput').value = '';
        });
        await loadFileList();
      }

      const entriesFromFileList = fl => Array.from(fl || []).map(file => ({ file, relativePath: file.webkitRelativePath || file.name }));

      async function traverse(item, prefix = '') {
        if (!item) return [];
        if (item.isFile) {
          return new Promise(resolve =>
            item.file(
              file => resolve(file ? [{ file, relativePath: prefix ? `${prefix}/${file.name}` : file.name }] : []),
              () => resolve([])
            )
          );
        }
        if (item.isDirectory) {
          const next = prefix ? `${prefix}/${item.name}` : item.name;
          const reader = item.createReader();
          const out = [];
          // readEntries 每次最多回傳約 100 筆，必須反覆讀到空為止
          for (;;) {
            const batch = await new Promise(resolve => reader.readEntries(resolve, () => resolve([])));
            if (!batch.length) break;
            for (const child of batch) out.push(...(await traverse(child, next)));
          }
          return out;
        }
        return [];
      }

      async function collectDropped(dt) {
        const items = dt && dt.items;
        if (items && items.length && typeof items[0].webkitGetAsEntry === 'function') {
          // webkitGetAsEntry 必須在同一個事件中先全部取出，之後 items 會失效
          const roots = Array.from(items)
            .map(it => it.webkitGetAsEntry())
            .filter(Boolean);
          const out = [];
          for (const r of roots) out.push(...(await traverse(r, '')));
          if (out.length) return out;
        }
        return entriesFromFileList(dt && dt.files);
      }

      /* ===== 下載 ===== */
      function b64ToBlob(b64, type) {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: type || 'application/octet-stream' });
      }

      function saveBlob(blob, name) {
        Tools.download(blob, name, undefined, { stamp: false }); // 取回的是原始檔案，維持原檔名
      }

      async function fetchFile(id, fallbackName, token) {
        const data = await api({ action: 'download', token, itemId: id, ...folderParam() }, { timeout: 300000 });
        if (!data.base64) throw new Error(data.error || '下載失敗');
        return { name: data.name || fallbackName || 'download', blob: b64ToBlob(data.base64, data.mimeType) };
      }

      async function downloadFile(id, name) {
        await guarded(async () => {
          try {
            const token = getToken();
            setStatus($('listStatus'), `正在準備下載「${name}」…`);
            const f = await fetchFile(id, name, token);
            saveBlob(f.blob, f.name);
            setStatus($('listStatus'), `已下載「${f.name}」。`, 'ok');
          } catch (err) {
            setStatus($('listStatus'), `下載失敗：${err.message}`, 'err');
          }
        });
      }

      function uniqueName(name, used) {
        if (!used.has(name)) return used.add(name), name;
        const dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        for (let n = 2; ; n++) {
          const c = `${base} (${n})${ext}`;
          if (!used.has(c)) return used.add(c), c;
        }
      }

      async function batchDownload(targets) {
        const files = targets.filter(it => it.type !== 'folder');
        if (!files.length) return setStatus($('listStatus'), '目前沒有可下載的檔案（資料夾無法直接下載）。', 'err');
        await guarded(async () => {
          try {
            const token = getToken();
            const logs = [];
            const got = [];
            for (let i = 0; i < files.length; i++) {
              setStatus($('listStatus'), [...logs, `[${i + 1}/${files.length}] 正在下載「${files[i].name}」…`].join('\n'));
              try {
                got.push(await fetchFile(files[i].id, files[i].name, token));
                logs.push(`✓ ${files[i].name}`);
              } catch (err) {
                logs.push(`✕ ${files[i].name}：${err.message}`);
              }
            }
            if (got.length === 1) {
              saveBlob(got[0].blob, got[0].name);
            } else if (got.length > 1 && typeof JSZip === 'function') {
              const z = new JSZip(),
                used = new Set();
              got.forEach(f => z.file(uniqueName(f.name, used), f.blob));
              const d = new Date(),
                p = Tools.fmt.pad2;
              saveBlob(
                await z.generateAsync({ type: 'blob', compression: 'STORE' }),
                `快傳下載_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.zip`
              );
            } else {
              for (const f of got) {
                saveBlob(f.blob, f.name);
                await new Promise(r => setTimeout(r, 250));
              }
            }
            const fail = files.length - got.length;
            setStatus(
              $('listStatus'),
              [`批次下載完成：成功 ${got.length} 個、失敗 ${fail} 個${got.length > 1 ? '（已打包成一個 ZIP）' : ''}。`, ...logs].join('\n'),
              fail ? 'err' : 'ok'
            );
          } catch (err) {
            setStatus($('listStatus'), `批次下載失敗：${err.message}`, 'err');
          }
        });
      }

      /* ===== 刪除／清空 ===== */
      async function deleteItem(id, name, type) {
        const label = type === 'folder' ? '資料夾' : '檔案';
        let token;
        try {
          token = getToken();
        } catch (err) {
          return setStatus($('listStatus'), `刪除失敗：${err.message}`, 'err');
        }
        if (!window.confirm(`確定要刪除${label}「${name}」嗎？`)) return;
        await guarded(async () => {
          try {
            setStatus($('listStatus'), `正在刪除${label}「${name}」…`);
            const data = await api({ action: 'delete', token, itemId: id, itemType: type || 'file', ...folderParam() });
            selectedIds.delete(id);
            setStatus($('listStatus'), `已刪除「${data.deletedName || name}」。`, 'ok');
            await loadFileList(true);
          } catch (err) {
            setStatus($('listStatus'), `刪除失敗：${err.message}`, 'err');
          }
        });
      }

      async function batchDelete() {
        const targets = allItems.filter(it => selectedIds.has(it.id));
        if (!targets.length) return setStatus($('listStatus'), '請先勾選要刪除的項目。', 'err');
        let token;
        try {
          token = getToken();
        } catch (err) {
          return setStatus($('listStatus'), `批次刪除失敗：${err.message}`, 'err');
        }
        if (!window.confirm(`確定要批次刪除已勾選的 ${targets.length} 個項目嗎？`)) return;
        await guarded(async () => {
          let ok = 0,
            fail = 0;
          const logs = [];
          for (let i = 0; i < targets.length; i++) {
            const it = targets[i];
            setStatus($('listStatus'), [...logs, `[${i + 1}/${targets.length}] 正在刪除「${it.name}」…`].join('\n'));
            try {
              await api({ action: 'delete', token, itemId: it.id, itemType: it.type || 'file', ...folderParam() });
              selectedIds.delete(it.id);
              ok++;
              logs.push(`✓ ${it.name}`);
            } catch (err) {
              fail++;
              logs.push(`✕ ${it.name}：${err.message}`);
            }
          }
          setStatus($('listStatus'), [`批次刪除完成：成功 ${ok} 個、失敗 ${fail} 個。`, ...logs].join('\n'), fail ? 'err' : 'ok');
          await loadFileList(true);
        });
      }

      async function clearAll() {
        let token;
        try {
          token = getToken();
        } catch (err) {
          return setStatus($('listStatus'), `清空失敗：${err.message}`, 'err');
        }
        if (!window.confirm('確定要清空目前資料夾內的所有項目嗎？')) return;
        if (!window.confirm('再次確認：這會移除目前資料夾內全部檔案與子資料夾，確定繼續？')) return;
        await guarded(async () => {
          try {
            setStatus($('listStatus'), '正在清空目前資料夾…');
            const data = await api({ action: 'clear', token, ...folderParam() }, { timeout: 120000 });
            selectedIds.clear();
            setStatus($('listStatus'), `已清空 ${data.deletedCount ?? 0} 個項目。`, 'ok');
            await loadFileList(true);
          } catch (err) {
            setStatus($('listStatus'), `清空失敗：${err.message}`, 'err');
          }
        });
      }

      /* ===== 事件 ===== */
      document.querySelectorAll('.sec-head').forEach(h =>
        h.addEventListener('click', () => {
          const collapsed = h.parentElement.classList.toggle('collapsed');
          const b = h.querySelector('.tgl');
          b.textContent = collapsed ? '展開' : '收合';
          b.setAttribute('aria-expanded', String(!collapsed));
        })
      );

      $('toggleTokenVisBtn').onclick = () => {
        const hidden = $('accessToken').type === 'password';
        $('accessToken').type = hidden ? 'text' : 'password';
        $('toggleTokenVisBtn').textContent = hidden ? '隱藏' : '顯示';
      };
      $('accessToken').addEventListener('input', updateTokenSummary);
      $('accessToken').addEventListener('change', saveToken);
      $('accessToken').addEventListener('keydown', e => {
        if (e.key === 'Enter') loadFileList();
      });
      $('rememberToken').addEventListener('change', saveToken);

      $('refreshBtn').onclick = $('refreshInnerBtn').onclick = () => loadFileList();
      $('createFolderBtn').onclick = createFolder;
      $('batchDownloadBtn').onclick = () => batchDownload(allItems.filter(it => selectedIds.has(it.id)));
      $('downloadAllBtn').onclick = () => batchDownload(visibleItems());
      $('batchDeleteBtn').onclick = batchDelete;
      $('clearAllBtn').onclick = clearAll;
      $('searchInput').addEventListener('input', refreshView);
      $('sortSelect').addEventListener('change', refreshView);

      $('selectAllCheckbox').addEventListener('change', e => {
        visibleItems().forEach(it => (e.target.checked ? selectedIds.add(it.id) : selectedIds.delete(it.id)));
        refreshView();
      });

      $('fileTableBody').addEventListener('change', e => {
        const cb = e.target.closest('input[type=checkbox][data-id]');
        if (!cb) return;
        cb.checked ? selectedIds.add(cb.dataset.id) : selectedIds.delete(cb.dataset.id);
        syncSelectAll(visibleItems());
      });

      // 表格與路徑列共用同一個點擊代理，避免在 HTML 字串裡寫 onclick
      document.addEventListener('click', e => {
        const b = e.target.closest('button[data-act]');
        if (!b || b.disabled) return;
        const id = b.dataset.id;
        const it = allItems.find(x => x.id === id);
        if (b.dataset.act === 'open') enterFolder(id);
        else if (b.dataset.act === 'download' && it) downloadFile(id, it.name);
        else if (b.dataset.act === 'delete' && it) deleteItem(id, it.name, it.type);
      });

      ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(n =>
        window.addEventListener(n, e => {
          e.preventDefault();
        })
      );

      $('pickFilesBtn').onclick = () => $('fileInput').click();
      $('pickFolderBtn').onclick = () => $('folderInput').click();
      $('dropzone').addEventListener('click', () => $('fileInput').click());
      $('dropzone').addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          $('fileInput').click();
        }
      });
      for (const id of ['fileInput', 'folderInput']) {
        $(id).addEventListener('change', e => {
          if (e.target.files && e.target.files.length) uploadEntries(entriesFromFileList(e.target.files));
        });
      }

      let dragDepth = 0;
      $('dropzone').addEventListener('dragenter', () => {
        dragDepth++;
        $('dropzone').classList.add('dragover');
      });
      $('dropzone').addEventListener('dragover', e => {
        e.dataTransfer.dropEffect = 'copy';
      });
      $('dropzone').addEventListener('dragleave', () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) $('dropzone').classList.remove('dragover');
      });
      $('dropzone').addEventListener('drop', async e => {
        dragDepth = 0;
        $('dropzone').classList.remove('dragover');
        const entries = await collectDropped(e.dataTransfer);
        if (entries.length) uploadEntries(entries);
      });

      /* ===== 啟動 ===== */
      loadSavedToken();
      const fromUrl = applyUrlToken();
      updateBatchButtons();
      renderBreadcrumb();
      if (fromUrl || $('accessToken').value.trim()) loadFileList();
