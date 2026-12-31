/* PURE 區塊單元測試：抽出各頁 /*PURE-START*\/ … /*PURE-END*\/ 的純函式跑 node:test。
   執行：node --test tests/pure.test.mjs
   CI 掛載：workflow 內容見 repo 外的 tools-ci.yml（需由 repo 擁有者手動放入 .github/workflows/ci.yml），其中以 `node --test tests/*.test.mjs` 執行（注意 `node --test tests/` 在新版 Node 會把目錄當模組而失敗）。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadPure(file, names, tag = 'PURE') {
  const base = file.replace(/\.html$/, '');
  const sources = [file, ...readdirSync(root).filter(f => f.startsWith(base + '-') && f.endsWith('.js'))];
  const html = sources.map(f => readFileSync(join(root, f), 'utf8')).join('\n');
  const m = html.match(new RegExp(`/\\*${tag}-START\\*/([\\s\\S]*?)/\\*${tag}-END\\*/`));
  assert.ok(m, `${file} 找不到 ${tag} 區塊`);
  return new Function(`${m[1]}\nreturn { ${names.join(', ')} };`)();
}

/* ---- codec_tool：MD5 / 編碼偵測 ---- */
const codec = loadPure('codec_tool.html', ['MD5', 'detectText', 'h32', 'CRC_T']);
test('MD5 已知向量', () => {
  const enc = new TextEncoder();
  const md5hex = str => { const m = codec.MD5(); m.update(enc.encode(str)); return m.hex(); };
  assert.equal(md5hex(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5hex('abc'), '900150983cd24fb0d6963f7d28e17f72');
  const m = codec.MD5();
  m.update(enc.encode('a'));
  m.update(enc.encode('bc'));
  assert.equal(m.hex(), '900150983cd24fb0d6963f7d28e17f72');
});
test('detectText BOM 與 ASCII', () => {
  assert.equal(codec.detectText(new Uint8Array([0xef, 0xbb, 0xbf, 65])).best, 'utf-8');
  assert.equal(codec.detectText(new Uint8Array([0xff, 0xfe, 65, 0])).best, 'utf-16le');
  assert.equal(codec.detectText(new TextEncoder().encode('hello')).ascii, true);
});
test('CRC32 表與 h32', () => {
  let c = 0xffffffff;
  for (const b of new TextEncoder().encode('123456789')) c = codec.CRC_T[(c ^ b) & 0xff] ^ (c >>> 8);
  assert.equal(codec.h32((c ^ 0xffffffff) >>> 0), 'cbf43926');
});

/* ---- unit_tool：日期/時間 ---- */
const unit = loadPure('unit_tool.html', ['mkDate', 'dstr', 'addMonths', 'addDays', 'dayDiff', 'rocStr', 'isoWeek', 'dayOfYear', 'fmtHMS', 'parseDur']);
test('日期加減與月底夾制', () => {
  assert.equal(unit.dstr(unit.addMonths(unit.mkDate(2026, 0, 31), 1)), '2026-02-28');
  assert.equal(unit.dstr(unit.addDays(unit.mkDate(2026, 11, 31), 1)), '2027-01-01');
  assert.equal(unit.dayDiff(unit.mkDate(2026, 0, 1), unit.mkDate(2026, 0, 8)), 7);
});
test('民國年與 ISO 週', () => {
  assert.match(unit.rocStr(unit.mkDate(2026, 11, 20)), /民國 115 年 12 月 20 日/);
  assert.deepEqual(unit.isoWeek(unit.mkDate(2026, 0, 1)), [2026, 1]);
  assert.equal(unit.dayOfYear(unit.mkDate(2024, 11, 31)), 366);
});
test('時間長度格式與解析', () => {
  assert.equal(unit.fmtHMS(3661), '1:01:01');
  assert.equal(unit.parseDur('1:30'), 5400);
});

/* ---- unit_tool PURE2：成本試算 ---- */
const cost = loadPure('unit_tool.html', ['rowAmount', 'summarize', 'n0'], 'PURE2');
test('成本列小計', () => {
  assert.equal(cost.rowAmount({ cat: 'wage', mode: 'qty', a: '8', b: '200' }, 0, []), 1600);
  assert.equal(cost.rowAmount({ cat: 'ot', mode: 'ot', a: '2', b: '200', c: '1.34' }, 0, []), 536);
  assert.equal(cost.rowAmount({ cat: 'ownerStamp', mode: 'pct', a: '0.1' }, 100000, []), 100);
  assert.equal(cost.n0('1,234'), 1234);
  assert.equal(cost.n0('abc'), 0);
});

/* ---- id_tool：證件檢查碼 ---- */
const idt = loadPure('id_tool.html', ['checkTaiwanId', 'checkVat']);
test('身分證檢查碼', () => {
  assert.equal(idt.checkTaiwanId('A123456789').ok, true);
  assert.equal(idt.checkTaiwanId('A123456788').ok, false);
  assert.equal(idt.checkTaiwanId('A323456789').ok, false);
  assert.equal(idt.checkTaiwanId('1234567890').ok, false);
});
test('統一編號檢查碼', () => {
  assert.equal(idt.checkVat('04595257').ok, true);
  assert.equal(idt.checkVat('04595258').ok, false);
  assert.equal(idt.checkVat('123').ok, false);
});

/* ---- text_tool：文字處理 ---- */
const txt = loadPure('text_tool.html', ['textStats', 'toHalfWidth', 'toFullWidth', 'dedupeLines', 'sortLines', 'noBlankLines', 'trimLines']);
test('字數統計', () => {
  const st = txt.textStats('你好 world\n第二行');
  assert.equal(st.cjk, 5);
  assert.equal(st.words, 1);
  assert.equal(st.lines, 2);
});
test('全半形與行處理', () => {
  assert.equal(txt.toHalfWidth('ＡＢＣ　１２３'), 'ABC 123');
  assert.equal(txt.toFullWidth('ABC 123'), 'ＡＢＣ　１２３');
  assert.equal(txt.dedupeLines('a\nb\na'), 'a\nb');
  assert.equal(txt.sortLines('b\na', 1), 'a\nb');
  assert.equal(txt.noBlankLines('a\n\n b \n'), 'a\n b ');
  assert.equal(txt.trimLines(' a \n b'), 'a\nb');
});
