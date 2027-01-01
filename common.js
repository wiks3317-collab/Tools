/* common.js — 小工具集共用腳本。每個頁面的 <head> 都會載入。
   1. 主題：套用已儲存的主題、建立 #themes 色票，並同步給內嵌的 iframe。
   2. 分頁容器：.tabs 內帶 data-pane 的按鈕，切換對應 #pane-<名稱> 區塊。
   3. 內嵌模式：頁面被放進 iframe 時，body 會加上 .embedded 並回報內容高度。
   4. 外層頁面：iframe.tool-frame 會自動同步主題；未加 .fill 的還會自動調整高度。 */
(function () {
  'use strict';

  const KEY = 'tools-theme';
  const THEMES = [
    ['auto', '跟隨系統', '#fafaf9', '#191919'],
    ['light', '淺色', '#fafaf9', '#5645d4'],
    ['dark', '深色', '#191919', '#8b7ff0'],
    ['sepia', '護眼米黃', '#f3efe7', '#8c6a43'],
    ['forest', '森林綠', '#eff2ee', '#4f7a62'],
    ['ocean', '深海藍', '#1b2631', '#7fb7cc'],
    ['dracula', '紫夜', '#252833', '#a8a0d6'],
  ];
  const root = document.documentElement;
  const embedded = window.self !== window.top;
  /* head 階段就標記，讓 style.css 的 safe-area 覆蓋條在 iframe 內不先閃現遮住內容 */
  if (embedded) root.classList.add('embedded');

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

  const TARGET_ORIGIN = location.origin && location.origin !== 'null' ? location.origin : '*';
  function postTheme(frame, theme) {
    try {
      frame.contentWindow.postMessage({ type: 'tools-theme', theme }, TARGET_ORIGIN);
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
    document.querySelectorAll('.sw').forEach(b => {
      const on = b.dataset.t === theme;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (broadcast) frames().forEach(f => postTheme(f, theme));
  }


  /* ===== 6 風格切換器 ===== */
  const SKEY='tools-style';
  const STYLES=[['cute','可愛風','#f78fb3'],['tech','科技風','#5e6ad2'],['literary','文青風','#c13515'],['industrial','工業風','#111111'],['minimal','極簡風','#5645d4'],['retro','復古風','#006241']];
  const isStyle=s=>STYLES.some(x=>x[0]===s);
  function storedStyle(){try{const s=localStorage.getItem(SKEY);return isStyle(s)?s:'minimal'}catch(e){return 'minimal'}}
  function applyStyle(style,{save=true,broadcast=true}={}){
    root.dataset.style=style;
    if(save){try{localStorage.setItem(SKEY,style)}catch(e){}}
    document.querySelectorAll('#styleMenu button').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.s===style)));
    if(broadcast)frames().forEach(f=>{try{f.contentWindow.postMessage({type:'tools-style',style},TARGET_ORIGIN)}catch(e){}});
  }
  root.dataset.style=storedStyle();
  function buildStyleSwitcher(){
    if(embedded||document.getElementById('styleToggle'))return;
    const btn=document.createElement('button');btn.id='styleToggle';btn.type='button';
    btn.textContent='\u{1F3A8}';btn.setAttribute('aria-label','切換風格');btn.setAttribute('aria-haspopup','menu');btn.setAttribute('aria-expanded','false');
    const menu=document.createElement('div');menu.id='styleMenu';menu.setAttribute('role','menu');
    STYLES.forEach(([id,name,color])=>{
      const b=document.createElement('button');b.type='button';b.dataset.s=id;b.setAttribute('role','menuitemradio');
      b.setAttribute('aria-checked',String(root.dataset.style===id));
      const chip=document.createElement('span');chip.className='chip';chip.style.background=color;
      b.append(chip,document.createTextNode(name));
      b.onclick=()=>{applyStyle(id);menu.classList.remove('open');btn.setAttribute('aria-expanded','false');btn.focus()};
      menu.appendChild(b);
    });
    btn.onclick=e=>{e.stopPropagation();const open=menu.classList.toggle('open');btn.setAttribute('aria-expanded',String(open))};
    document.addEventListener('click',e=>{if(!menu.contains(e.target)){menu.classList.remove('open');btn.setAttribute('aria-expanded','false')}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open')){menu.classList.remove('open');btn.setAttribute('aria-expanded','false');btn.focus()}});
    document.body.append(btn,menu);
  }
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin)return;
    if(e.data&&e.data.type==='tools-style'&&isStyle(e.data.style))applyStyle(e.data.style,{broadcast:false});
  });

  function buildSwatches() {
    const box = document.getElementById('themes');
    if (!box) return;
    THEMES.forEach(([id, name, c1, c2]) => {
      const b = document.createElement('button');
      b.className = 'sw';
      b.dataset.t = id;
      b.title = name;
      b.setAttribute('aria-label', '主題：' + name);
      b.setAttribute('aria-pressed', 'false');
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
    initTabSemantics();
  }

  /* 分頁語意統一：靜態 .tabs（data-pane/data-p/data-t）補 tablist/tab/tabpanel；
     所有 .tabs 按鈕（含動態分類頁籤）支援 ←/→/Home/End 方向鍵切換。 */
  function initTabSemantics() {
    document.querySelectorAll('.tabs').forEach(box => {
      const btns = [...box.querySelectorAll('button')];
      if (!btns.length) return;
      if (btns.some(b => b.dataset.pane || b.dataset.p || b.dataset.t)) {
        if (!box.getAttribute('role')) box.setAttribute('role', 'tablist');
        btns.forEach(b => {
          if (!b.getAttribute('role')) b.setAttribute('role', 'tab');
          if (!b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(b.classList.contains('on')));
          const paneId = b.dataset.pane ? 'pane-' + b.dataset.pane : b.dataset.p || (b.dataset.t ? 'p-' + b.dataset.t : '');
          const pane = paneId && document.getElementById(paneId);
          if (pane) {
            if (!pane.getAttribute('role')) pane.setAttribute('role', 'tabpanel');
            if (!b.id) b.id = 'tab-' + paneId;
            b.setAttribute('aria-controls', paneId);
            pane.setAttribute('aria-labelledby', b.id);
          }
        });
      }
    });
    document.addEventListener('keydown', e => {
      const b = e.target.closest && e.target.closest('.tabs button');
      if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const btns = [...b.closest('.tabs').querySelectorAll('button:not([disabled])')];
      const i = btns.indexOf(b);
      if (i < 0 || btns.length < 2) return;
      e.preventDefault();
      const next = e.key === 'Home' ? btns[0] : e.key === 'End' ? btns[btns.length - 1]
        : btns[(i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
      next.focus();
      next.click();
    });
  }

  /* 狀態訊息 live region + 圖示按鈕 aria-label（補齊各頁遺漏） */
  function initA11y() {
    document.querySelectorAll('.msg, .status, #status, [id$="msg"]').forEach(el => {
      if (!el.getAttribute('role')) el.setAttribute('role', 'status');
      if (!el.hasAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    });
    document.querySelectorAll('button[title]').forEach(b => {
      if (!b.getAttribute('aria-label') && b.textContent.trim().length <= 2) b.setAttribute('aria-label', b.title);
    });
  }

  function initEmbedded() {
    document.body.classList.add('embedded');
    let heightFrame = 0;
    const sendHeight = () => {
      if (heightFrame) return;
      heightFrame = requestAnimationFrame(() => {
        heightFrame = 0;
        window.parent.postMessage({ type: 'tools-iframe-height', height: Math.ceil(document.body.scrollHeight) }, TARGET_ORIGIN);
      });
    };
    if (typeof ResizeObserver === 'function') new ResizeObserver(sendHeight).observe(document.body);
    window.addEventListener('load', sendHeight, { once: true });
    window.addEventListener('resize', sendHeight, { passive: true });
  }

  // 先套用主題，避免畫面閃爍
  applyTheme(storedTheme(), { save: false, broadcast: false });

  window.addEventListener('message', e => {
    if (TARGET_ORIGIN !== '*' && e.origin !== TARGET_ORIGIN) return;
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
    buildSwatches(); buildStyleSwitcher();
    applyTheme(storedTheme(), { save: false, broadcast: false });
    initPaneTabs();
    initA11y();
    if (embedded) initEmbedded();
  });
})();

/* ===== Tools：各工具共用函式 =====
   Tools.esc / fmt / download / copy / toast / loadScript / store / dropzone，以及貼上檔案（Ctrl／⌘+V）。
   ToolWorkers：Worker 建立與 Promise 版執行。 */
(function (global) {
  'use strict';
  const T = (global.Tools = {});
  const pad2 = n => String(n).padStart(2, '0');

  /* ---- 跳脫 HTML ---- */
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  T.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ENT[c]);
  global.esc = T.esc; /* 全域別名：各頁直接用 esc()，不需再各自定義 */
  if (!global.$) global.$ = id => document.getElementById(id); /* 全域 $：各頁不需再各自定義 */

  /* PWA：註冊 Service Worker（僅 http/https；file:// 跳過）。更新策略見 sw.js（network-first，不卡舊版）。 */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg=>{reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});});}).catch(() => {});
    });
  }

  /* PWA standalone 沒有瀏覽器重新整理鈕：浮動按鈕 */
  if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) {
    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button'; reloadBtn.className = 'pwa-reload-btn'; reloadBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
    reloadBtn.setAttribute('aria-label', '重新整理'); reloadBtn.title = '重新整理';
    reloadBtn.addEventListener('click', () => { try{sessionStorage.setItem('tools-splash-force','1')}catch(e){} location.reload(); });
    document.addEventListener('DOMContentLoaded', () => document.body.append(reloadBtn));
    if (document.body) document.body.append(reloadBtn);
  }

  /* ---- 格式化 ---- */
  T.fmt = {
    pad2,
    size(n) {
      n = Number(n);
      if (!Number.isFinite(n) || n < 0) return '-';
      if (n < 1024) return n + ' B';
      const u = ['KB', 'MB', 'GB', 'TB'];
      let i = -1;
      do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
      return n.toFixed(i === 0 ? 1 : 2) + ' ' + u[i];
    },
    datetime(d) {
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    },
  };

  /* ---- 檔名加上日期時間碼：報表.pdf → 報表_20261211_153045.pdf（已有時間碼的不重複加；.tar.gz 視為整體副檔名） ---- */
  T.stamp = (name, d) => {
    d = d || new Date();
    const s = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    name = String(name || 'download');
    if (/_\d{8}_\d{6}(\.[^.\s]+)*$/.test(name)) return name;
    const m = name.match(/^(.*?)((?:\.tar)?\.[A-Za-z0-9]{1,8})$/);
    return m && m[1] ? `${m[1]}_${s}${m[2]}` : `${name}_${s}`;
  };

  /* ---- 下載：檔名自動加日期時間碼（opts.stamp === false 可關閉）、自動釋放記憶體、清掉檔名中的非法字元 ---- */
  T.download = (data, name, type, opts) => {
    const blob = data instanceof Blob ? data : new Blob([data], type ? { type } : undefined);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = String(opts && opts.stamp === false ? name || 'download' : T.stamp(name)).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 200) || 'download';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  /* ---- 複製：優先用 Clipboard API，不行就退回 execCommand；成功 resolve(true)，失敗 reject（同 writeText） ---- */
  T.copy = async text => {
    text = String(text ?? '');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    const prev = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    if (prev && prev.focus) prev.focus();
    if (!ok) throw new Error('無法複製到剪貼簿');
    return true;
  };

  /* ---- 提示訊息（沿用 style.css 的 #toast）；opts：{ ms, kind:'warn', buttons:[[文字, 函式]] } ---- */
  let toastTimer = 0;
  T.toast = (msg, opts) => {
    opts = typeof opts === 'number' ? { ms: opts } : opts || {};
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.toggle('warn', opts.kind === 'warn');
    el.classList.toggle('has-btn', !!(opts.buttons && opts.buttons.length));
    if (opts.buttons && opts.buttons.length) {
      const box = document.createElement('div');
      box.className = 'pt-btns';
      opts.buttons.forEach(([text, fn]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn';
        b.textContent = text;
        b.onclick = () => { el.classList.remove('on'); fn(); };
        box.appendChild(b);
      });
      el.appendChild(box);
    }
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), opts.ms || (opts.buttons ? 15000 : opts.kind === 'warn' ? 6000 : 2200));
  };

  /* ---- 動態載入外部腳本（同網址只載一次、有逾時；global 指定載入後要出現的全域名稱） ---- */
  const scripts = new Map();
  T.loadScript = (src, opts) => {
    opts = opts || {};
    const g = opts.global;
    if (g && global[g]) return Promise.resolve(global[g]);
    if (!scripts.has(src))
      scripts.set(src, new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        if (opts.integrity) { s.integrity = opts.integrity; s.crossOrigin = 'anonymous'; }
        let timer = 0;
        const fail = msg => { clearTimeout(timer); scripts.delete(src); s.remove(); rej(new Error(msg)); };
        timer = setTimeout(() => fail('載入逾時：' + (g || src) + '，請確認網路連線'), opts.timeout || 30000);
        s.onload = () => { clearTimeout(timer); g && !global[g] ? fail(g + ' 載入後未初始化') : res(g ? global[g] : undefined); };
        s.onerror = () => fail('無法載入 ' + (g || src) + '，請確認網路連線');
        document.head.appendChild(s);
      }));
    return scripts.get(src);
  };

  /* ---- localStorage 安全存取（不拋錯；鍵名沿用各工具原本的，不加前綴） ---- */
  T.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null || v === '' ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    getRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setRaw(k, v) { try { localStorage.setItem(k, String(v)); return true; } catch (e) { return false; } },
    remove(k) { try { localStorage.removeItem(k); return true; } catch (e) { return false; } },
  };

  /* ---- 檔案進入：選檔／拖曳／貼上共用同一條路徑（填入 <input type=file> 並觸發 change） ---- */
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'text/plain': 'txt' };
  const vis = el => !!(el && el.getClientRects().length);
  let lastHost = null, lastSig = '', lastSigAt = 0;

  function accepts(file, accept) {
    const rules = (accept || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!rules.length) return true;
    const name = (file.name || '').toLowerCase(), type = (file.type || '').toLowerCase();
    return rules.some(r => (r[0] === '.' ? name.endsWith(r) : r.endsWith('/*') ? type.startsWith(r.slice(0, -1)) : type === r));
  }

  // 截圖／網頁圖片常叫 image.png，連續貼會撞名；改成「貼上_日期_時間」
  function renameGeneric(files) {
    const d = new Date(), stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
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

  const labelOf = c => c.input.dataset.pasteLabel || (c.host.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 16) || c.input.id || '上傳區';

  // o：{ strict（依 accept 過濾，預設 true）、rename、quiet（成功時不提示）、verb }
  function deliver(c, files, o) {
    o = o || {};
    const inp = c.input;
    let use = o.strict === false ? files.slice() : files.filter(f => accepts(f, inp.accept));
    if (!use.length) return T.toast('這裡不接受這種檔案格式。', { kind: 'warn' });
    let note = '';
    if (!inp.multiple && use.length > 1) { use = use.slice(0, 1); note = '（此區一次只收 1 個檔案，已使用第 1 個）'; }
    else if (use.length < files.length && o.strict !== false) note = `（略過 ${files.length - use.length} 個不支援的檔案）`;
    if (o.rename) use = renameGeneric(use);
    try {
      const dt = new DataTransfer();
      use.forEach(f => dt.items.add(f));
      inp.files = dt.files;
    } catch (e) {
      return T.toast('這個瀏覽器不支援這個操作，請改用點選選擇檔案。', { kind: 'warn' });
    }
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    if (o.quiet) return;
    c.host.classList.add('paste-flash');
    setTimeout(() => c.host.classList.remove('paste-flash'), 900);
    T.toast(`已${o.verb || '貼上'} ${use.length} 個檔案到「${labelOf(c)}」${note}`);
  }

  const hasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));

  // 拖曳區：zone 收拖曳，檔案交給 input（走原本的 change 處理）。o：{ hover（高亮 class，預設 dragover）、hoverEl、strict }
  T.dropzone = (zone, input, o) => {
    o = o || {};
    const cls = o.hover || 'dragover', hov = o.hoverEl || zone;
    const on = e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'copy'; } catch (_) {}
      hov.classList.add(cls);
    };
    zone.addEventListener('dragenter', on);
    zone.addEventListener('dragover', on);
    zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) hov.classList.remove(cls); });
    zone.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      hov.classList.remove(cls);
      const files = [...e.dataTransfer.files];
      if (files.length) deliver({ input, host: hov }, files, { strict: !!o.strict, quiet: true });
    });
  };

  // 全頁防誤放：檔案掉在上傳區以外的地方時，不讓瀏覽器直接開啟該檔而離開工具
  ['dragover', 'drop'].forEach(ev =>
    global.addEventListener(ev, e => {
      if (e.defaultPrevented || !hasFiles(e)) return;
      if (e.target.closest && e.target.closest('input[type=file]')) return;
      e.preventDefault();
    })
  );

  /* ---- 貼上檔案（Ctrl／⌘+V）----
     在有上傳區的頁面按 Ctrl／⌘+V，把剪貼簿裡的檔案交給目前看得到的 <input type=file>。
     防呆：純文字貼上不干涉；Excel／Word 複製儲存格夾帶的圖片略過；依 accept 過濾；多個上傳區時貼到最後點擊／滑過的，
     否則跳出選擇；截圖 image.png 自動改名；單檔欄位只取第 1 個；資料夾上傳欄位不處理。
     選用屬性：data-paste-label="顯示名稱"、data-paste="off"。 */
  function targets() {
    return [...document.querySelectorAll('input[type=file]')]
      .filter(i => !i.disabled && !i.hasAttribute('webkitdirectory') && !i.closest('[data-paste="off"]') && vis(i.parentElement))
      .map(input => ({ input, host: input.closest('.drop-zone,label,button') || input.parentElement }));
  }
  function acceptedText(cands) {
    const names = { 'image/*': '圖片', 'audio/*': '音訊', 'video/*': '影片', 'application/pdf': 'PDF' };
    const set = new Set();
    cands.forEach(c => (c.input.accept ? c.input.accept.split(',') : ['任何檔案']).forEach(r => set.add(names[r.trim()] || r.trim())));
    return [...set].slice(0, 8).join('、');
  }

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
    const ok = cands.filter(c => files.some(f => accepts(f, c.input.accept)));
    if (!ok.length) {
      T.toast(`這裡不接受貼上的檔案格式。可接受：${acceptedText(cands)}。（要貼 PDF 等檔案，請先在檔案總管／Finder 複製檔案本身）`, { kind: 'warn' });
      return;
    }
    const pick = ok.length === 1 ? ok[0] : ok.find(c => lastHost && c.host.contains(lastHost));
    if (pick) return deliver(pick, files, { rename: true });
    T.toast('要貼到哪一個？（也可先把滑鼠移到上傳區再按 Ctrl／⌘+V）', { buttons: ok.map(c => [labelOf(c), () => deliver(c, files, { rename: true })]) });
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

  /* ---- Worker ---- */
  global.ToolWorkers = Object.freeze({
    create(path, options) {
      return new Worker(new URL(path, document.baseURI), options || undefined);
    },
    // 送一則訊息並等結果：收到 type 為 doneTypes（預設 'done'）的訊息就 resolve，'error' 就 reject，'progress' 交給 onProgress；結束後自動 terminate。
    run(path, message, o) {
      o = o || {};
      return new Promise((resolve, reject) => {
        let w;
        try { w = global.ToolWorkers.create(path, o.options); } catch (e) { return reject(e); }
        const end = fn => v => { w.terminate(); fn(v); };
        w.onmessage = e => {
          const m = e.data || {};
          if (m.type === 'progress') o.onProgress && o.onProgress(m);
          else if (m.type === 'error') end(reject)(new Error(m.message || '處理失敗'));
          else if ((o.doneTypes || ['done']).includes(m.type)) end(resolve)(m);
        };
        w.onerror = e => end(reject)(new Error(e.message || 'Worker 載入失敗'));
        w.postMessage(message, o.transfer || []);
      });
    },
  });
})(window);
