/* sw.js — 小工具集 Service Worker
   策略：
   - 頁面與同源資源：network-first（線上永遠拿新版，不卡舊版），離線退回快取。
   - 版本固定 CDN（jsdelivr/cdnjs/unpkg/esm.sh）：cache-first runtime cache，離線也能用已載過的工具。
   - 其他跨來源（測速、標案、匯率、雲端硬碟 API 等即時資料）：不快取，直接連網。
   - 網址帶敏感參數（token／key 等）：完全不攔截、不快取，避免金鑰留在 Cache Storage。
   改版時 bump VERSION，舊快取會在 activate 時清掉。 */
const VERSION = '20270101c';
const SHELL_CACHE = 'tools-shell-' + VERSION;
const CDN_CACHE = 'tools-cdn-' + VERSION;
const PAGES = [
  'index.html', 'project_gantt.html', 'compare_suite.html', 'pdf_tool.html', 'audio_tool.html', 'barcode_tool.html',
  'emoji_suite.html', 'unit_tool.html', 'data_convert.html', 'codec_tool.html', 'image_suite.html',
  'pcc_tool.html', 'office_font_tool.html', 'code_formatter.html', 'speed_tool.html',
  'drive_tool.html', 'zip_tool.html', 'password_tool.html', 'id_tool.html', 'text_tool.html',
  '404.html', 'common.js?v=' + VERSION, 'style.css?v=' + VERSION,
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com', 'esm.sh'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => Promise.allSettled(PAGES.map(p => cache.add(p))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL_CACHE && k !== CDN_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 帶金鑰／密碼參數的網址不攔截、不快取（同源與 CDN 都一樣）
  const SENSITIVE = /^(token|access_token|key|api_key|apikey|password|secret|auth)$/i;
  for (const k of url.searchParams.keys()) if (SENSITIVE.test(k)) return;
  if (url.origin === self.location.origin) {
    // network-first：線上拿新版並更新快取；離線退回快取（導航退回該頁或首頁）
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const hit = await caches.match(req, { ignoreSearch: true });
          if (hit) return hit;
          if (req.mode === 'navigate') {
            return (await caches.match('index.html')) || Response.error();
          }
          return Response.error();
        })
    );
  } else if (CDN_HOSTS.includes(url.hostname)) {
    // cache-first：CDN 網址都帶固定版本，內容不會變
    e.respondWith(
      caches.match(req).then(hit =>
        hit ||
        fetch(req).then(res => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(CDN_CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
      )
    );
  }
  // 其他跨來源請求不攔截
});
