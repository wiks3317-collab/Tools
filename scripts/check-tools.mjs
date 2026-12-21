/* 工具清單一致性檢查：以 index.html 的工具卡為權威清單，核對其他地方有沒有漏同步。
   用法：node scripts/check-tools.mjs（不一致時 exit 1 並列出問題）
   檢查項目：
     1. index 工具卡：href 不重複、檔案存在、名稱不重複
     2. 根目錄 .html（index/404 除外）與工具卡一一對應，沒有孤兒頁或漏掛卡
     3. README：工具數量、表格工具名稱與 index 一致
     4. manifest.webmanifest、index meta description / og:description 的工具數量
     5. sw.js PAGES 涵蓋所有工具頁，且沒有指向不存在檔案的 .html
     6. 每個工具頁 <title> 與工具名稱一致（可加「工具」後綴）
     7. common.js / style.css 的 ?v= 資產版本全站一致，且與 sw.js VERSION 相同
     8. input/select/textarea 字級不得 <16px（iOS Safari 聚焦會自動放大頁面）：
        掃 style.css 與各頁內嵌 <style>、欄位 inline style
   新增/改名工具時跑一次本腳本，漏改哪裡會直接指出。 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIELD_SELECTOR = /(^|[\s,>+~])(input|select|textarea)\b/;

/* 掃一段 CSS，找出欄位選擇器 font-size <16px 的規則，回傳問題字串陣列。 */
export function fontSizeProblems(css, label) {
  const problems = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const [, selector, body] = m;
    if (!selector.split(',').some(part => FIELD_SELECTOR.test(part.trim()))) continue;
    for (const f of body.matchAll(/font-size\s*:\s*([0-9.]+)(px|rem|em)\b/g)) {
      const px = f[2] === 'px' ? Number(f[1]) : Number(f[1]) * 16;
      if (px < 16) problems.push(`${label}: 欄位字級 ${f[1]}${f[2]} <16px（${selector.trim().replace(/\s+/g, ' ').slice(0, 80)}）`);
    }
  }
  return problems;
}

export function checkTools(root) {
  const errors = [];
  const read = name => readFileSync(join(root, name), 'utf8');
  const index = read('index.html');

  /* 1. index 工具卡 */
  const tools = [...index.matchAll(/<a class="tool" href="([^"]+)"(?:(?!<\/a>)[\s\S])*?<b>([^<]+)<\/b\s*>/g)]
    .map(m => ({ href: m[1], name: m[2].trim() }));
  if (!tools.length) errors.push('index.html: 找不到任何工具卡（<a class="tool">）');
  const hrefs = tools.map(t => t.href);
  const names = tools.map(t => t.name);
  for (const [list, what] of [[hrefs, 'href'], [names, '名稱']]) {
    const dup = list.filter((v, i) => list.indexOf(v) !== i);
    if (dup.length) errors.push(`index.html: 工具卡${what}重複：${[...new Set(dup)].join('、')}`);
  }
  for (const t of tools)
    if (!existsSync(join(root, t.href))) errors.push(`index.html: 工具卡指向不存在的檔案 ${t.href}`);

  /* 2. 孤兒頁 / 漏掛卡 */
  const pages = readdirSync(root).filter(f => f.endsWith('.html') && f !== 'index.html' && f !== '404.html');
  for (const p of pages) if (!hrefs.includes(p)) errors.push(`${p}: 存在於根目錄但 index 沒有工具卡`);
  for (const h of hrefs) if (!pages.includes(h)) errors.push(`index.html: 工具卡 ${h} 不在根目錄頁面清單中`);

  /* 3/4. 數量敘述 */
  const count = tools.length;
  const checkCount = (text, label) => {
    const found = [...text.matchAll(/(\d+)\s*個(?:日常)?小工具/g)].map(m => Number(m[1]));
    if (!found.length) errors.push(`${label}: 找不到「N 個小工具」數量敘述`);
    for (const n of found) if (n !== count) errors.push(`${label}: 寫 ${n} 個小工具，index 實際 ${count} 個`);
  };
  const readme = read('README.md');
  checkCount(readme, 'README.md');
  checkCount(index, 'index.html');
  checkCount(read('manifest.webmanifest'), 'manifest.webmanifest');

  /* 3. README 表格名稱 */
  const readmeNames = [...readme.matchAll(/^\| ([^|]+?) \|/gm)]
    .map(m => m[1].trim())
    .filter(n => n !== '工具' && !/^-+$/.test(n));
  for (const n of names) if (!readmeNames.includes(n)) errors.push(`README.md: 工具清單缺少「${n}」`);
  for (const n of readmeNames) if (!names.includes(n)) errors.push(`README.md: 工具清單有 index 沒有的「${n}」`);

  /* 5. sw.js PAGES */
  const sw = read('sw.js');
  const pagesBlock = sw.match(/const PAGES = \[([\s\S]*?)\];/);
  if (!pagesBlock) errors.push('sw.js: 找不到 PAGES 清單');
  else {
    const cached = [...pagesBlock[1].matchAll(/'([^']+\.html)'/g)].map(m => m[1]);
    for (const h of [...hrefs, 'index.html', '404.html'])
      if (!cached.includes(h)) errors.push(`sw.js: PAGES 未涵蓋 ${h}（離線快取會缺頁）`);
    for (const c of cached)
      if (!existsSync(join(root, c))) errors.push(`sw.js: PAGES 有不存在的檔案 ${c}`);
  }

  /* 6. 工具頁標題 */
  for (const t of tools) {
    if (!existsSync(join(root, t.href))) continue;
    const title = (read(t.href).match(/<title>([^<]+)<\/title>/) || [])[1]?.trim();
    if (title !== t.name && title !== t.name + '工具')
      errors.push(`${t.href}: <title>「${title}」與 index 工具名稱「${t.name}」不一致`);
  }

  /* 7. 資產版本 */
  const versions = new Map();
  for (const f of [...pages, 'index.html', '404.html']) {
    if (!existsSync(join(root, f))) continue;
    for (const m of read(f).matchAll(/(?:common\.js|style\.css)\?v=([A-Za-z0-9]+)/g)) {
      if (!versions.has(m[1])) versions.set(m[1], []);
      versions.get(m[1]).push(f);
    }
  }
  const swVersion = (sw.match(/const VERSION = '([^']+)'/) || [])[1];
  if (versions.size > 1)
    errors.push(`資產版本不一致：${[...versions].map(([v, fs]) => `${v}（${fs.length} 處）`).join('、')}`);
  else if (versions.size === 1 && swVersion && ![...versions.keys()].includes(swVersion))
    errors.push(`資產版本 ${[...versions.keys()][0]} 與 sw.js VERSION ${swVersion} 不一致`);

  /* 8. 欄位字級 >=16px */
  if (existsSync(join(root, 'style.css'))) errors.push(...fontSizeProblems(read('style.css'), 'style.css'));
  for (const f of [...pages, 'index.html', '404.html']) {
    if (!existsSync(join(root, f))) continue;
    const html = read(f);
    for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g))
      errors.push(...fontSizeProblems(m[1], f));
    for (const m of html.matchAll(/<(?:input|select|textarea)\b[^>]*\bstyle="([^"]*)"/g)) {
      const fs = m[1].match(/font-size\s*:\s*([0-9.]+)(px|rem|em)\b/);
      if (fs && (fs[2] === 'px' ? Number(fs[1]) : Number(fs[1]) * 16) < 16)
        errors.push(`${f}: 欄位 inline style 字級 ${fs[1]}${fs[2]} <16px`);
    }
  }

  return { errors, count, tools };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, count } = checkTools(root);
  if (errors.length) {
    console.error(`工具清單一致性檢查失敗（${errors.length} 項）：\n  ` + errors.join('\n  '));
    process.exit(1);
  }
  console.log(`工具清單一致：共 ${count} 個工具，index/README/manifest/sw.js/標題/資產版本/欄位字級皆同步。`);
}
