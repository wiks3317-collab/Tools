/* common.js — 小工具集共用腳本。每個頁面的 <head> 都會載入。
   1. 主題：套用已儲存的主題、建立 #themes 色票，並同步給內嵌的 iframe。
   2. 分頁容器：.tabs 內帶 data-pane 的按鈕，切換對應 #pane-<名稱> 區塊。
   3. 內嵌模式：頁面被放進 iframe 時，body 會加上 .embedded 並回報內容高度。
   4. 外層頁面：iframe.tool-frame 會自動同步主題；未加 .fill 的還會自動調整高度。 */
(function () {
  'use strict';

  const KEY = 'tools-theme';
  const THEMES = [
    ['auto', '跟隨系統', '#ffffff', '#2b313c'],
    ['light', '淺色', '#f5f6f7', '#4f729b'],
    ['dark', '深色', '#232831', '#88c0d0'],
    ['sepia', '護眼米黃', '#f3efe7', '#8c6a43'],
    ['forest', '森林綠', '#eff2ee', '#4f7a62'],
    ['ocean', '深海藍', '#1b2631', '#7fb7cc'],
    ['dracula', '紫夜', '#252833', '#a8a0d6'],
  ];
  const root = document.documentElement;
  const embedded = window.self !== window.top;

  const frames = () => [...document.querySelectorAll('iframe.tool-frame')];
  const isTheme = t => THEMES.some(x => x[0] === t);

  function storedTheme() {
    try {
      const t = localStorage.getItem(KEY) || localStorage.getItem('diff-theme');
      return isTheme(t) ? t : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function postTheme(frame, theme) {
    try {
      frame.contentWindow.postMessage({ type: 'tools-theme', theme }, '*');
    } catch (e) {}
  }

  function applyTheme(theme, { save = true, broadcast = true } = {}) {
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    if (save) {
      try {
        localStorage.setItem(KEY, theme);
      } catch (e) {}
    }
    document.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.t === theme));
    if (broadcast) frames().forEach(f => postTheme(f, theme));
  }

  function buildSwatches() {
    const box = document.getElementById('themes');
    if (!box) return;
    THEMES.forEach(([id, name, c1, c2]) => {
      const b = document.createElement('button');
      b.className = 'sw';
      b.dataset.t = id;
      b.title = name;
      b.setAttribute('aria-label', name);
      b.style.background = `linear-gradient(135deg,${c1} 50%,${c2} 50%)`;
      b.onclick = () => applyTheme(id);
      box.appendChild(b);
    });
  }

  function initPaneTabs() {
    const buttons = document.querySelectorAll('.tabs [data-pane]');
    buttons.forEach(b =>
      b.addEventListener('click', () => {
        buttons.forEach(x => {
          const on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-selected', String(on));
        });
        document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + b.dataset.pane));
      })
    );
  }

  function initEmbedded() {
    document.body.classList.add('embedded');
    let heightFrame = 0;
    const sendHeight = () => {
      if (heightFrame) return;
      heightFrame = requestAnimationFrame(() => {
        heightFrame = 0;
        window.parent.postMessage({ type: 'tools-iframe-height', height: Math.ceil(document.body.scrollHeight) }, '*');
      });
    };
    if (typeof ResizeObserver === 'function') new ResizeObserver(sendHeight).observe(document.body);
    window.addEventListener('load', sendHeight, { once: true });
    window.addEventListener('resize', sendHeight, { passive: true });
  }

  // 先套用主題，避免畫面閃爍
  applyTheme(storedTheme(), { save: false, broadcast: false });

  window.addEventListener('message', e => {
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'tools-theme' && embedded && e.source === window.parent && isTheme(d.theme)) {
      applyTheme(d.theme, { broadcast: false });
    } else if (d.type === 'tools-iframe-height' && Number.isFinite(d.height)) {
      const frame = frames().find(f => f.contentWindow === e.source);
      if (frame && !frame.classList.contains('fill')) frame.style.height = Math.max(frame.classList.contains('auto') ? 80 : 420, Math.min(30000, Math.ceil(d.height))) + 'px';
    }
  });

  // iframe 載入完成時，把目前主題傳給它
  document.addEventListener(
    'load',
    e => {
      if (e.target.matches && e.target.matches('iframe.tool-frame')) postTheme(e.target, storedTheme());
    },
    true
  );

  document.addEventListener('DOMContentLoaded', () => {
    buildSwatches();
    applyTheme(storedTheme(), { save: false, broadcast: false });
    initPaneTabs();
    if (embedded) initEmbedded();
  });
})();

/* ===== 貼上檔案（Ctrl／⌘+V）=====
   在任何有上傳區的頁面按 Ctrl／⌘+V，就把剪貼簿裡的檔案（截圖、複製的圖片、在檔案總管複製的 PDF 等）
   交給目前看得到的 <input type="file">，等同使用者自己選檔，所以各工具原本的處理邏輯不用改。
   防呆：純文字貼上完全不干涉；Excel／Word 複製儲存格夾帶的圖片會略過；依 accept 過濾格式；
   多個上傳區時優先貼到最後點擊／滑過的那一個，否則跳出選擇；截圖 image.png 自動加時間戳記改名；
   單檔欄位收到多檔只取第 1 個並提示；資料夾上傳欄位不處理。
   選用屬性：data-paste-label="顯示名稱"、data-paste="off"（該欄位或其容器不接受貼上）。 */
(function () {
  'use strict';
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'text/plain': 'txt' };
  const vis = el => !!(el && el.getClientRects().length);
  const pad = n => String(n).padStart(2, '0');
  let lastHost = null, lastSig = '', lastSigAt = 0, toastEl = null, toastTimer = 0;

  function accepts(file, accept) {
    const rules = (accept || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!rules.length) return true;
    const name = (file.name || '').toLowerCase(), type = (file.type || '').toLowerCase();
    return rules.some(r => (r[0] === '.' ? name.endsWith(r) : r.endsWith('/*') ? type.startsWith(r.slice(0, -1)) : type === r));
  }

  function targets() {
    return [...document.querySelectorAll('input[type=file]')]
      .filter(i => !i.disabled && !i.hasAttribute('webkitdirectory') && !i.closest('[data-paste="off"]') && vis(i.parentElement))
      .map(input => ({ input, host: input.closest('.drop-zone,label,button') || input.parentElement }));
  }

  const labelOf = c => c.input.dataset.pasteLabel || (c.host.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 16) || c.input.id || '上傳區';

  function acceptedText(cands) {
    const names = { 'image/*': '圖片', 'audio/*': '音訊', 'video/*': '影片', 'application/pdf': 'PDF' };
    const set = new Set();
    cands.forEach(c => (c.input.accept ? c.input.accept.split(',') : ['任何檔案']).forEach(r => set.add(names[r.trim()] || r.trim())));
    return [...set].slice(0, 8).join('、');
  }

  function toast(msg, kind, buttons) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.className = 'paste-toast' + (kind === 'warn' ? ' warn' : '');
    toastEl.textContent = msg;
    if (buttons && buttons.length) {
      const box = document.createElement('div');
      box.className = 'pt-btns';
      buttons.forEach(([text, fn]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn';
        b.textContent = text;
        b.onclick = () => { toastEl.hidden = true; fn(); };
        box.appendChild(b);
      });
      toastEl.appendChild(box);
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), buttons && buttons.length ? 15000 : kind === 'warn' ? 6000 : 3500);
  }

  // 截圖／網頁圖片常叫 image.png，連續貼會撞名；改成「貼上_日期_時間」
  function renameGeneric(files) {
    const d = new Date(), stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    return files.map((f, i) => {
      if (f.name && !/^(image|blob|untitled|unnamed)(\.\w+)?$/i.test(f.name)) return f;
      const ext = (f.name.match(/\.(\w+)$/) || [])[1] || EXT[f.type] || 'bin';
      try {
        return new File([f], `貼上_${stamp}${files.length > 1 ? '_' + (i + 1) : ''}.${ext}`, { type: f.type, lastModified: Date.now() });
      } catch (e) {
        return f;
      }
    });
  }

  function deliver(c, files) {
    const inp = c.input;
    let use = files.filter(f => accepts(f, inp.accept)), note = '';
    const skipped = files.length - use.length;
    if (!inp.multiple && use.length > 1) {
      use = use.slice(0, 1);
      note = '（此區一次只收 1 個檔案，已使用第 1 個）';
    } else if (skipped > 0) note = `（略過 ${skipped} 個不支援的檔案）`;
    use = renameGeneric(use);
    try {
      const dt = new DataTransfer();
      use.forEach(f => dt.items.add(f));
      inp.files = dt.files;
    } catch (e) {
      toast('這個瀏覽器不支援貼上到此欄位，請改用拖曳或點選選擇檔案。', 'warn');
      return;
    }
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    c.host.classList.add('paste-flash');
    setTimeout(() => c.host.classList.remove('paste-flash'), 900);
    toast(`已貼上 ${use.length} 個檔案到「${labelOf(c)}」${note}`);
  }

  // 記住最後點擊／滑過的上傳區，同頁有多個上傳區時（例如 A／B）就貼到那一個
  ['pointerover', 'pointerdown', 'focusin'].forEach(ev =>
    document.addEventListener(ev, e => {
      const t = e.target;
      if (!t || !t.closest || !t.closest('.drop-zone,label,button,input[type=file]')) return;
      const c = targets().find(x => x.host.contains(t));
      if (c) lastHost = c.host;
    }, true)
  );

  document.addEventListener('paste', e => {
    const cd = e.clipboardData;
    if (!cd) return;
    let files = [...(cd.files || [])];
    if (!files.length) files = [...(cd.items || [])].filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
    if (!files.length) return; // 純文字貼上：完全不干涉
    const t = e.target;
    if (t && t.closest && t.closest('[data-paste="off"]')) return;
    const editable = t && t.closest && t.closest('input:not([type=file]),textarea,select,[contenteditable=""],[contenteditable="true"]');
    const text = (cd.getData('text/plain') || '').trim();
    // 從 Excel／Word 複製儲存格會同時帶文字與一張圖片；有文字就當文字貼上，避免誤收圖片
    if (text && (editable || files.every(f => (f.type || '').startsWith('image/')))) return;
    const cands = targets();
    if (!cands.length) return; // 這一頁沒有上傳區
    const sig = files.map(f => f.name + f.size + f.lastModified).join('|');
    if (sig === lastSig && Date.now() - lastSigAt < 400) return e.preventDefault(); // 防重複觸發
    lastSig = sig;
    lastSigAt = Date.now();
    e.preventDefault();
    const ok = cands.map(c => Object.assign({}, c, { n: files.filter(f => accepts(f, c.input.accept)).length })).filter(c => c.n);
    if (!ok.length) {
      toast(`這裡不接受貼上的檔案格式。可接受：${acceptedText(cands)}。（要貼 PDF 等檔案，請先在檔案總管／Finder 複製檔案本身）`, 'warn');
      return;
    }
    const pick = ok.length === 1 ? ok[0] : ok.find(c => lastHost && c.host.contains(lastHost));
    if (pick) return deliver(pick, files);
    toast('要貼到哪一個？（也可先把滑鼠移到上傳區再按 Ctrl／⌘+V）', 'info', ok.map(c => [labelOf(c), () => deliver(c, files)]));
  });

  // 在各上傳區補一行貼上提示
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.drop-zone,label.drop,#dropzone').forEach(h => {
      if (h.closest('[data-paste="off"]') || /貼上/.test(h.textContent)) return;
      const s = document.createElement('span');
      s.className = 'paste-hint';
      s.textContent = '也可貼上（Ctrl／⌘+V）';
      h.appendChild(s);
    });
  });
})();
