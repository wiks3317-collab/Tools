/* 郵遞區號資料檢查：驗證 data/manifest.json 與 data/zip33/*.json 一致，並顯示資料日期。
   用法：node scripts/check-zip-data.mjs
   資料重建：原始資料來源未隨 repo 附上；zip_tool.html 內建「匯入/匯出資料」功能，
   取得中華郵政最新 3+3 資料後，可在該頁匯入並匯出 data/ 格式覆蓋本目錄，再跑本腳本驗證。
   頁面上已顯示資料產生日期（manifest.built），使用者可自行判斷新舊。 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const man = JSON.parse(readFileSync(join(root, 'data/manifest.json'), 'utf8'));
console.log(`資料產生日期：${man.built}（${Math.floor((Date.now() - Date.parse(man.built)) / 864e5)} 天前）`);
console.log(`manifest 筆數：${man.n}`);
let total = 0, bad = 0;
for (const [county, info] of Object.entries(man.counties)) {
  const p = join(root, 'data/zip33', info.file);
  if (!existsSync(p)) { console.error(`缺檔：${county} ${info.file}`); bad++; continue; }
  const data = JSON.parse(readFileSync(p, 'utf8'));
  // 結構：{ d: { 鄉鎮市區: { z, r: { 路街: [[郵遞區號, 範圍, ...], ...] } } } }
  if (!data.d || typeof data.d !== 'object') { console.error(`格式異常：${county} ${info.file}`); bad++; continue; }
  let rows = 0;
  for (const dist of Object.values(data.d))
    for (const segs of Object.values(dist.r || {})) rows += segs.length;
  total += rows;
  if (rows !== info.n) { console.error(`筆數不一致：${county} manifest=${info.n} 實際=${rows}`); bad++; }
}
console.log(`實際總筆數：${total}`);
if (total !== man.n) { console.error('總筆數與 manifest 不一致'); bad++; }
if (bad) process.exit(1);
console.log('郵遞區號資料一致。');
