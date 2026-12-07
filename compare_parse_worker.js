/* 本機表格讀取工作緒。CSV/TSV 解析與 XLSX 解壓均在 Worker 執行。 */
'use strict';
const CHUNK_ROWS = 1500;
function emitRows(id, name, rows) {
  for (let i = 0; i < rows.length; i += CHUNK_ROWS) {
    const part = rows.slice(i, i + CHUNK_ROWS);
    if (part.length) self.postMessage({ type: 'rows', id, name, rows: part });
  }
}
function guessDelimiter(text) {
  const counts = { '\t': 0, ',': 0, ';': 0 };
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { i++; continue; }
      quoted = !quoted; continue;
    }
    if (!quoted && (c === '\n' || c === '\r')) break;
    if (!quoted && Object.prototype.hasOwnProperty.call(counts, c)) counts[c]++;
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}
function parseDelimited(text, delimiter, id, name) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false, count = 0;
  const flushRow = () => {
    row.push(field); field = '';
    if (row.some(v => v !== '')) rows.push(row);
    row = [];
    if (rows.length >= CHUNK_ROWS) {
      self.postMessage({ type: 'rows', id, name, rows: rows.splice(0, rows.length) });
      count += CHUNK_ROWS;
      self.postMessage({ type: 'progress', id, rows: count });
    }
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      flushRow();
    } else field += c;
  }
  if (field !== '' || row.length) flushRow();
  if (rows.length) self.postMessage({ type: 'rows', id, name, rows });
}

async function parseDelimitedStream(file, delimiter, id, name, encoding) {
  if (!file.stream) return parseDelimited(await file.text(), delimiter, id, name);
  const reader = file.stream().getReader();
  const decoder = new TextDecoder(encoding, { fatal: encoding === 'utf-8' });
  let row = [], field = '', quoted = false, pendingQuote = false, skipLF = false, batch = [], rowCount = 0;
  const emitRow = () => {
    row.push(field); field = '';
    if (row.some(v => v !== '')) batch.push(row);
    row = [];
    if (batch.length >= CHUNK_ROWS) {
      self.postMessage({ type: 'rows', id, name, rows: batch });
      rowCount += batch.length; batch = [];
      self.postMessage({ type: 'progress', id, rows: rowCount });
    }
  };
  const consume = (text, final = false) => {
    let data = (pendingQuote ? '"' : '') + text;
    pendingQuote = false;
    for (let i = 0; i < data.length;) {
      const c = data[i];
      if (skipLF) { skipLF = false; if (c === '\n') { i++; continue; } }
      if (quoted) {
        if (c === '"') {
          if (i + 1 < data.length) {
            if (data[i + 1] === '"') { field += '"'; i += 2; }
            else { quoted = false; i++; }
          } else { pendingQuote = true; i++; }
        } else { field += c; i++; }
      } else if (c === '"' && field === '') { quoted = true; i++; }
      else if (c === delimiter) { row.push(field); field = ''; i++; }
      else if (c === '\n' || c === '\r') { emitRow(); if (c === '\r') skipLF = true; i++; }
      else { field += c; i++; }
    }
    if (final) {
      if (pendingQuote) { quoted = false; pendingQuote = false; }
      if (field !== '' || row.length) emitRow();
    }
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      consume(decoder.decode(value, { stream: true }));
    }
    consume(decoder.decode(), true);
    if (batch.length) self.postMessage({ type: 'rows', id, name, rows: batch });
    return rowCount + batch.length;
  } catch (e) {
    try { await reader.cancel(); } catch (_) {}
    throw e;
  }
}

async function decodeFile(file) {
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (_) { return new TextDecoder('big5').decode(buf); }
}
async function parseFile(file, id) {
  const isBook = /\.(xlsx|xlsm|xls|xlsb|ods)$/i.test(file.name);
  if (isBook) {
    importScripts('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    self.postMessage({ type: 'start', id, name: file.name, sheetNames: wb.SheetNames });
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name];
      if (!ws || !ws['!ref']) { self.postMessage({ type: 'sheet-start', id, name }); continue; }
      const range = XLSX.utils.decode_range(ws['!ref']);
      self.postMessage({ type: 'sheet-start', id, name });
      for (let r = range.s.r; r <= range.e.r; r += CHUNK_ROWS) {
        const partRange = { s: { r, c: range.s.c }, e: { r: Math.min(range.e.r, r + CHUNK_ROWS - 1), c: range.e.c } };
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, range: partRange })
          .map(row => row.map(v => String(v)));
        if (rows.length) self.postMessage({ type: 'rows', id, name, rows });
        self.postMessage({ type: 'progress', id, rows: Math.min(range.e.r + 1, r + CHUNK_ROWS) });
      }
    }
    self.postMessage({ type: 'done', id, name: file.name, sheetNames: wb.SheetNames });
    return;
  }
  const name = '(CSV)';
  self.postMessage({ type: 'start', id, name: file.name, sheetNames: [name] });
  self.postMessage({ type: 'sheet-start', id, name });
  const sampleBytes = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  let sample;
  try { sample = new TextDecoder('utf-8', { fatal: true }).decode(sampleBytes); }
  catch (_) { sample = new TextDecoder('big5').decode(sampleBytes); }
  const delimiter = guessDelimiter(sample);
  try {
    await parseDelimitedStream(file, delimiter, id, name, 'utf-8');
  } catch (utfError) {
    self.postMessage({ type: 'reset', id, name });
    await parseDelimitedStream(file, delimiter, id, name, 'big5');
  }
  self.postMessage({ type: 'done', id, name: file.name, sheetNames: [name] });
}
self.onmessage = async event => {
  const m = event.data || {};
  try {
    if (m.type === 'file' && m.file) await parseFile(m.file, m.id);
    else if (m.type === 'text') {
      self.postMessage({ type: 'start', id: m.id, name: m.name || '貼上內容', sheetNames: ['貼上'] });
      self.postMessage({ type: 'sheet-start', id: m.id, name: '貼上' });
      const t = String(m.text || '');
      parseDelimited(t, guessDelimiter(t.slice(0, 65536)), m.id, '貼上');
      self.postMessage({ type: 'done', id: m.id, name: m.name || '貼上內容', sheetNames: ['貼上'] });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: m.id, message: e && e.message ? e.message : String(e) });
  }
};
