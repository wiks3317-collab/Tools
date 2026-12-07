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
    } else throw new Error('不支援的格式化引擎');
  } catch (e) {
    const loc = e && e.loc ? e.loc : null;
    self.postMessage({ id, type: 'error', message: e && e.message ? e.message : String(e), loc });
  }
};
