/* 工具清單一致性測試：scripts/check-tools.mjs 的邏輯掛進 node --test，
   新增/改名工具時若 index、README、manifest、sw.js 任一處漏同步，CI 會直接失敗。
   執行：node --test tests/*.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTools, fontSizeProblems } from '../scripts/check-tools.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('真實 repo：工具清單在 index/README/manifest/sw.js 一致', () => {
  const { errors, count } = checkTools(root);
  assert.deepEqual(errors, []);
  assert.ok(count > 0);
});

test('欄位字級檢查：<16px 會被抓，>=16px 與非欄位規則放行', () => {
  assert.equal(fontSizeProblems('input[type="text"] { font-size: 13px; }', 'x').length, 1);
  assert.equal(fontSizeProblems('.wrap select { font-size: 0.875rem; }', 'x').length, 1);
  assert.deepEqual(fontSizeProblems('textarea { font-size: 16px; }', 'x'), []);
  assert.deepEqual(fontSizeProblems('.tip { font-size: 12px; }', 'x'), []);
});

/* 最小 fixture：驗證漏同步時真的會報錯，而不是永遠通過。 */
function fixture(readmeCount) {
  const dir = mkdtempSync(join(tmpdir(), 'tools-check-'));
  const files = {
    'index.html':
      '<meta name="description" content="1 個日常小工具" />' +
      '<a class="tool" href="demo_tool.html"><b>示範工具</b></a>',
    'demo_tool.html': '<title>示範工具</title>',
    '404.html': '<title>找不到頁面</title>',
    'README.md': `${readmeCount} 個日常小工具\n\n| 工具 | 說明 |\n| --- | --- |\n| 示範工具 | 說明 |\n`,
    'manifest.webmanifest': '{"description":"1 個日常小工具"}',
    'sw.js': "const VERSION = 'v1';\nconst PAGES = ['index.html', 'demo_tool.html', '404.html'];\n",
    'style.css': 'input { font-size: 16px; }',
  };
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}

test('fixture：同步時通過、README 數量漏改時失敗', () => {
  assert.deepEqual(checkTools(fixture(1)).errors, []);
  const errors = checkTools(fixture(2)).errors;
  assert.ok(errors.some(e => e.includes('README.md')), errors.join('\n'));
});
