/* Prettier / SQL formatter worker. The source text is processed in this browser only. */
const PRETTIER_BASE = 'https://unpkg.com/prettier@3.3.3/';
const SQL_URL = 'https://cdn.jsdelivr.net/npm/sql-formatter@15.6.2/+esm';
let prettierPromise = null;
const pluginCache = new Map();
async function getPrettier() {
  if (!prettierPromise) prettierPromise = import(PRETTIER_BASE + 'standalone.mjs');
  return prettierPromise;
}
async function getPlugin(name) {
  if (!pluginCache.has(name)) pluginCache.set(name, import(PRETTIER_BASE + 'plugins/' + name + '.mjs'));
  return pluginCache.get(name);
}
self.onmessage = async (event) => {
  const m = event.data || {};
  const id = m.id;
  try {
    if (m.engine === 'prettier') {
      const prettier = await getPrettier();
      const plugins = await Promise.all((m.plugins || []).map(getPlugin));
      const output = await prettier.format(String(m.text || ''), { ...(m.options || {}), plugins });
      self.postMessage({ id, type: 'done', output });
    } else if (m.engine === 'sql') {
      const mod = await import(SQL_URL);
      const format = mod.format || (mod.default && mod.default.format);
      if (typeof format !== 'function') throw new Error('SQL formatter 載入後找不到 format 函式');
      const output = format(String(m.text || ''), m.options || {});
      self.postMessage({ id, type: 'done', output });
    } else if (m.engine === 'ruff') {
      const mod = await getRuff();
      const o = m.options || {};
      const settings = {
        'line-length': Number(o.lineLength || 100),
        'indent-width': Number(o.indentWidth || 4),
        lint: { select: ['F'] },
        format: { 'indent-style': o.useTabs ? 'tab' : 'space', 'quote-style': o.singleQuote ? 'single' : 'double' }
      };
      const enc = mod.PositionEncoding;
      let workspace;
      if (enc) {
        const k = Object.keys(enc).find(x => /^utf-?32$/i.test(x)) || Object.keys(enc).find(x => /^utf-?16$/i.test(x));
        if (k !== undefined) { try { workspace = new mod.Workspace(settings, enc[k]); } catch (_) {} }
      }
      if (!workspace) workspace = new mod.Workspace(settings);
      const output = workspace.format(String(m.text || ''));
      self.postMessage({ id, type: 'done', output });
    } else if (m.engine === 'clang') {
      const clang = await getClang();
      const output = clang.format(String(m.text || ''), m.file || 'main.cpp', m.style || '{}');
      self.postMessage({ id, type: 'done', output });
    } else throw new Error('不支援的格式化引擎');
  } catch (e) {
    const loc = e && e.loc ? e.loc : null;
    self.postMessage({ id, type: 'error', message: e && e.message ? e.message : String(e), loc });
  }
};

// Ruff / clang-format are also executed in this worker for large source files.
const RUFF_URLS = [
  'https://cdn.jsdelivr.net/npm/@astral-sh/ruff-wasm-web@0.14.9/ruff_wasm.js',
  'https://cdn.jsdelivr.net/npm/@astral-sh/ruff-wasm-web@0.14/ruff_wasm.js'
];
const CLANG_URLS = [
  { mod: 'https://cdn.jsdelivr.net/npm/@wasm-fmt/clang-format@22/clang-format-web.js' },
  { mod: 'https://esm.sh/@wasm-fmt/clang-format@22/web', wasm: 'https://cdn.jsdelivr.net/npm/@wasm-fmt/clang-format@22/clang-format.wasm' }
];
let ruffPromise, clangPromise;
async function getRuff() {
  if (!ruffPromise) ruffPromise = (async () => {
    let last;
    for (const url of RUFF_URLS) try { const m = await import(url); await m.default(); return m; } catch (e) { last = e; }
    throw last || Error('Ruff WASM 載入失敗');
  })();
  return ruffPromise;
}
async function getClang() {
  if (!clangPromise) clangPromise = (async () => {
    let last;
    for (const c of CLANG_URLS) try { const m = await import(c.mod); await (c.wasm ? m.default(c.wasm) : m.default()); return m; } catch (e) { last = e; }
    throw last || Error('clang-format WASM 載入失敗');
  })();
  return clangPromise;
}
