/* 掃描全站 CDN 網址與版本，與 cdn-versions.json 登記清單比對。
   用法：
     node scripts/scan-cdn.mjs          檢查（有未登記/已移除的 CDN 時 exit 1）
     node scripts/scan-cdn.mjs --write  依目前程式碼重新產生 cdn-versions.json
   目的：新增或升級 CDN 時留下紀錄，定期人工檢查是否有新版/已知漏洞（pdf.js 過舊的教訓）。 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com', 'esm.sh'];
const files = [
  ...readdirSync(root).filter(f => f.endsWith('.html') || f.endsWith('.js')), // CSP 收緊後 CDN 載入在各頁外部 JS
  ...readdirSync(join(root, 'workers')).map(f => 'workers/' + f),
];

const found = new Map(); // url -> Set(file)
for (const f of files) {
  const text = readFileSync(join(root, f), 'utf8');
  for (const m of text.matchAll(/https:\/\/[^\s"'`<>()\\]+/g)) {
    let url = m[0].replace(/[.,;]+$/, '');
    let host;
    try { host = new URL(url).hostname; } catch { continue; }
    if (!CDN_HOSTS.includes(host)) continue;
    // 截掉模板/串接尾巴，只保留到版本與路徑
    url = url.split('${')[0].replace(/\/$/, '');
    // 略過裸網域、favicon 與字串前綴（非實際載入的套件）
    if (!/@\d|\/libs\//.test(url) || url.endsWith('/favicon.ico')) continue;
    if (!found.has(url)) found.set(url, new Set());
    found.get(url).add(f);
  }
}

const listPath = join(root, 'cdn-versions.json');
if (process.argv.includes('--write')) {
  const prev = (() => { try { return JSON.parse(readFileSync(listPath, 'utf8')); } catch { return { cdn: {} }; } })();
  const cdn = {};
  for (const url of [...found.keys()].sort()) {
    cdn[url] = {
      usedIn: [...found.get(url)].sort(),
      note: prev.cdn?.[url]?.note || '',
      checked: prev.cdn?.[url]?.checked || new Date().toISOString().slice(0, 10),
    };
  }
  writeFileSync(listPath, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), cdn }, null, 2) + '\n');
  console.log(`已寫入 cdn-versions.json，共 ${Object.keys(cdn).length} 個 CDN 網址。`);
  process.exit(0);
}

let registered = {};
try { registered = JSON.parse(readFileSync(listPath, 'utf8')).cdn || {}; }
catch { console.error('找不到 cdn-versions.json，請先跑 node scripts/scan-cdn.mjs --write'); process.exit(1); }

const unregistered = [...found.keys()].filter(u => !(u in registered));
const removed = Object.keys(registered).filter(u => !found.has(u));
if (unregistered.length) console.error('未登記的 CDN（請確認版本後 --write）：\n  ' + unregistered.join('\n  '));
if (removed.length) console.error('已移除但仍登記的 CDN（請 --write 清理）：\n  ' + removed.join('\n  '));
if (unregistered.length || removed.length) process.exit(1);
console.log(`CDN 清單一致，共 ${found.size} 個網址。提醒：定期人工檢查各套件是否有新版或已知漏洞，並更新 checked 日期。`);
