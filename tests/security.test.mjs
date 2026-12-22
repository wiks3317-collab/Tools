/* 安全加固迴歸測試（2026-12-22）：CSP 補全、img-src 收緊、CDN 釘版、
   drive 金鑰不進 URL、SW 不快取敏感參數。執行：node --test tests/*.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const pages = readdirSync(root).filter(f => f.endsWith('.html'));

function cspOf(html) {
  const m = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(m, '缺少 CSP meta');
  return Object.fromEntries(
    m[1].split(';').map(s => s.trim()).filter(Boolean).map(d => {
      const [name, ...vals] = d.split(/\s+/);
      return [name, vals];
    })
  );
}

test('每頁 CSP：default-src none 起頭、必要指令齊全、img-src 不放行外部', () => {
  for (const f of pages) {
    const csp = cspOf(read(f));
    for (const d of ['default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'media-src', 'connect-src', 'worker-src', 'frame-src', 'object-src', 'manifest-src', 'form-action', 'base-uri'])
      assert.ok(csp[d], `${f} 缺 ${d}`);
    assert.deepEqual(csp['default-src'], ["'none'"], f);
    assert.deepEqual(csp['object-src'], ["'none'"], f);
    assert.deepEqual(csp['img-src'], ["'self'", 'data:', 'blob:'], `${f} img-src 必須收緊防外送`);
    assert.ok(!csp['script-src'].includes('https:') && !csp['script-src'].includes('*'), `${f} script-src 不可全放行`);
    assert.ok(csp['worker-src'].includes("'self'"), `${f} worker-src 需含 'self'（Service Worker 註冊）`);
  }
});

test('CDN 版本全釘死完整版本、同套件不雙版本', () => {
  const files = [...pages, ...readdirSync(join(root, 'workers')).map(f => 'workers/' + f)];
  const versions = new Map(); // pkg -> Set(version)
  for (const f of files) {
    for (const m of read(f).matchAll(/https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.sh)\/((?:@[^/]+\/)?[^/@]+)@([^/'"`\s]+)/g)) {
      const [, pkg, ver] = m;
      assert.match(ver, /^\d+\.\d+\.\d+$/, `${f}: ${pkg}@${ver} 是浮動版本，必須釘死完整版本`);
      if (!versions.has(pkg)) versions.set(pkg, new Set());
      versions.get(pkg).add(ver);
    }
  }
  for (const [pkg, vers] of versions)
    assert.equal(vers.size, 1, `${pkg} 有雙版本：${[...vers].join('、')}`);
});

test('drive：金鑰只走 POST body、不進 URL；?token= 不採用', () => {
  const html = read('drive_tool.html');
  assert.match(html, /method: 'POST'/);
  assert.match(html, /body: JSON\.stringify\(payload\)/);
  assert.ok(!/API_URL \+|url \+= '\?'|encodeURIComponent\(v\)/.test(html), '不可再把參數組進 URL query');
  assert.ok(!html.includes("params.get('token')"), '?token= 不可再被讀取採用');
  assert.ok(html.includes("hashParams.get('token')"), '#token= 仍可使用');
});

test('SW：帶 token/key 等敏感參數的網址不攔截不快取', () => {
  const sw = read('sw.js');
  assert.match(sw, /SENSITIVE/);
  assert.match(sw, /token\|access_token\|key\|api_key/);
  // 敏感參數檢查必須在任何 respondWith/cache.put 之前
  assert.ok(sw.indexOf('SENSITIVE') < sw.indexOf('e.respondWith'));
});
