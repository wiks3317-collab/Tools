/*
 * Local-only streaming data conversion worker.
 * CSV rows and top-level JSON array items are parsed incrementally.
 * Large JSON object arrays use two streaming passes: first collect the union
 * of keys, then convert records without retaining the whole input array.
 */
'use strict';

const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));
let jobId = null;
function report(stage, current, total) {
  self.postMessage({ type: 'progress', jobId, stage, current, total });
}

async function* textChunks(blob) {
  const reader = blob.stream().getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text) yield { text, bytes: value.byteLength };
    }
    const tail = decoder.decode();
    if (tail) yield { text: tail, bytes: 0 };
  } finally {
    reader.releaseLock();
  }
}

function detectDelimiter(text) {
  const line = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0];
  const delimiters = [',', ';', '\t', '|'];
  let best = ',', max = 0;
  for (const delimiter of delimiters) {
    let quoted = false, count = 0;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') {
        if (quoted && line[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && line[i] === delimiter) count++;
    }
    if (count > max) { max = count; best = delimiter; }
  }
  return best;
}

async function detectDelimiterFromBlob(blob, requested) {
  if (requested && requested !== 'auto') return requested === 'tab' ? '\t' : requested;
  const sample = await blob.slice(0, Math.min(blob.size, 128 * 1024)).text();
  return detectDelimiter(sample);
}

async function* parseCSVStream(blob, delimiter) {
  let row = [], field = '', inQuotes = false, quotePending = false;
  let skipLF = false, bytesRead = 0, charsSinceYield = 0;
  let trailingEmptyLengths = [];
  const emitCompleted = async function* (completed) {
    if (completed.every(cell => cell === '')) {
      // Keep only each blank row's width instead of retaining many row arrays.
      trailingEmptyLengths.push(completed.length);
      return;
    }
    for (const width of trailingEmptyLengths) yield Array(width).fill('');
    trailingEmptyLengths = [];
    yield completed;
  };

  for await (const chunk of textChunks(blob)) {
    bytesRead += chunk.bytes;
    const text = chunk.text;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (skipLF) {
        skipLF = false;
        if (ch === '\n') continue;
      }

      if (inQuotes) {
        if (quotePending) {
          if (ch === '"') {
            field += '"';
            quotePending = false;
            continue;
          }
          inQuotes = false;
          quotePending = false;
          // The current character belongs to the unquoted state below.
        } else {
          if (ch === '"') quotePending = true;
          else field += ch;
          continue;
        }
      }

      if (ch === '"' && field === '') inQuotes = true;
      else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        field = '';
        const completed = row;
        row = [];
        if (ch === '\r') skipLF = true;
        for await (const ready of emitCompleted(completed)) yield ready;
      } else field += ch;

      charsSinceYield++;
      if (charsSinceYield >= 250000) {
        charsSinceYield = 0;
        report('串流解析 CSV', bytesRead, blob.size || 0);
        await yieldTask();
      }
    }
  }

  if (quotePending) { quotePending = false; inQuotes = false; }
  if (inQuotes) throw new Error('CSV 格式錯誤：有未關閉的雙引號。');
  if (field.length || row.length) {
    row.push(field);
    for await (const ready of emitCompleted(row)) yield ready;
  }
  // Deliberately discard fully blank trailing lines, matching the prior parser.
}

async function scanJSONArray(blob, onItem, stage = '串流解析 JSON') {
  let rootStarted = false, ended = false, itemRaw = null;
  let depth = 0, inString = false, escaped = false, afterComma = false;
  let bytesRead = 0, charsRead = 0, itemCount = 0;
  const emit = async raw => {
    const value = JSON.parse(raw);
    await onItem(value);
    itemCount++;
  };

  for await (const chunk of textChunks(blob)) {
    bytesRead += chunk.bytes;
    const text = chunk.text;
    for (let i = 0; i < text.length; i++) {
      let ch = text[i];
      charsRead++;
      if (!rootStarted) {
        if (ch === '\uFEFF' || /\s/.test(ch)) continue;
        if (ch !== '[') throw new Error('JSON 並非以陣列作為最外層。');
        rootStarted = true;
        continue;
      }
      if (ended) {
        if (!/\s/.test(ch)) throw new Error('JSON 陣列結尾後仍有多餘內容。');
        continue;
      }

      if (itemRaw === null) {
        if (/\s/.test(ch)) continue;
        if (ch === ']') {
          if (afterComma) throw new Error('JSON 格式錯誤：陣列最後不可多出逗號。');
          ended = true;
          continue;
        }
        if (ch === ',') throw new Error('JSON 格式錯誤：陣列中出現多餘逗號。');
        itemRaw = ch;
        afterComma = false;
        depth = (ch === '{' || ch === '[') ? 1 : 0;
        inString = ch === '"';
        escaped = false;
      } else if (inString) {
        itemRaw += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') {
        itemRaw += ch;
        inString = true;
      } else if (ch === '{' || ch === '[') {
        itemRaw += ch;
        depth++;
      } else if (ch === '}') {
        itemRaw += ch;
        depth--;
        if (depth < 0) throw new Error('JSON 格式錯誤：括號不成對。');
      } else if (ch === ']') {
        if (depth === 0) {
          await emit(itemRaw);
          itemRaw = null;
          ended = true;
        } else {
          itemRaw += ch;
          depth--;
        }
      } else if (ch === ',' && depth === 0) {
        await emit(itemRaw);
        itemRaw = null;
        afterComma = true;
      } else itemRaw += ch;

      if (charsRead % 250000 === 0) {
        report(stage, bytesRead, blob.size || 0);
        await yieldTask();
      }
    }
  }

  if (!rootStarted || !ended || itemRaw !== null) throw new Error('JSON 格式不完整：陣列未正確結束。');
  return itemCount;
}

function scalarCell(value) {
  if (value == null) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
function recordsToRows(data) {
  if (!Array.isArray(data)) data = [data];
  if (!data.length) return { headerRow: null, rows: [] };
  if (data.every(Array.isArray)) return { headerRow: null, rows: data.map(row => row.map(scalarCell)) };
  if (data.every(item => item && typeof item === 'object' && !Array.isArray(item))) {
    const keys = [...new Set(data.flatMap(Object.keys))];
    return { headerRow: keys, rows: data.map(item => keys.map(key => scalarCell(item[key]))) };
  }
  throw new Error('JSON 最外層請使用物件陣列或二維陣列。');
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
function xmlEscape(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function safeXMLKey(key) {
  return /^[A-Za-z_][\w.-]*$/.test(key) ? key : `field_${String(key).replace(/[^\w.-]/g, '_')}`;
}
function sqlQuoteIdentifier(value, dialect) {
  if (dialect === 'mysql') return '`' + value.replace(/`/g, '``') + '`';
  if (dialect === 'sqlserver') return '[' + value.replace(/]/g, ']]') + ']';
  return '"' + value.replace(/"/g, '""') + '"';
}
function sqlQuoteValue(value) {
  if (value == null || value === '') return 'NULL';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return "'" + String(value).replace(/'/g, "''").replace(/\u0000/g, '') + "'";
}

function createWriter(outputFormat, job) {
  let pending = '', totalChars = 0, emitted = 0;
  const append = text => {
    pending += text;
    if (pending.length >= 128 * 1024) flush();
  };
  const flush = () => {
    if (!pending) return;
    totalChars += pending.length;
    self.postMessage({ type: 'chunk', jobId: job, text: pending });
    pending = '';
  };
  const jsonItem = item => {
    const pretty = JSON.stringify(item, null, 2).split('\n').map(line => '  ' + line).join('\n');
    append((emitted ? ',\n' : '\n') + pretty);
    emitted++;
  };
  const line = text => {
    if (outputFormat === 'ndjson') append((emitted ? '\n' : '') + text);
    else append((emitted ? '\r\n' : '') + text);
    emitted++;
  };
  const begin = () => { if (outputFormat === 'json') append('['); else if (outputFormat === 'xml') append('<?xml version="1.0" encoding="UTF-8"?>\n<root>\n'); };
  const finish = () => {
    if (outputFormat === 'json') append(emitted ? '\n]' : ']');
    if (outputFormat === 'xml') append('\n</root>');
    flush();
    return totalChars;
  };
  const checkpoint = async (stage, current, total) => {
    flush();
    report(stage, current, total);
    await yieldTask();
  };
  return { append, jsonItem, line, begin, finish, checkpoint, get emitted() { return emitted; }, outputFormat };
}

function rowAsObject(keys, row) {
  const output = Object.create(null);
  for (let i = 0; i < keys.length; i++) output[keys[i]] = row[i] ?? '';
  return output;
}

async function convertRowStream({ rowIterator, headerRow, outputFormat, tableName, sqlDialect, totalRows = 0 }) {
  const writer = createWriter(outputFormat, jobId);
  const hasHeader = Array.isArray(headerRow);
  const iterator = rowIterator[Symbol.asyncIterator]();
  let firstData = await iterator.next();
  const hasData = !firstData.done;
  let index = 0;
  let maxColumns = headerRow ? headerRow.length : (hasData ? firstData.value.length : 0);
  let names = headerRow ? headerRow.map((value, i) => String(value || `column_${i + 1}`)) : Array.from({ length: maxColumns }, (_, i) => `column_${i + 1}`);

  if (outputFormat === 'sql') {
    const table = String(tableName || '').trim();
    if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(table)) throw new Error('資料表名稱格式不正確，只允許英數字、底線及 $，且不可用數字開頭。');
  }

  writer.begin();
  if (outputFormat === 'csv' || outputFormat === 'tsv') {
    const separator = outputFormat === 'csv' ? ',' : '\t';
    if (hasHeader) writer.line(headerRow.map(csvCell).join(separator));
    let current = firstData;
    while (!current.done) {
      writer.line(current.value.map(csvCell).join(separator));
      index++;
      if (index % 1500 === 0) await writer.checkpoint('串流產生結果', index, totalRows || 0);
      current = await iterator.next();
    }
  } else if (outputFormat === 'json' || outputFormat === 'ndjson') {
    let current = firstData;
    while (!current.done) {
      const item = hasHeader ? rowAsObject(names, current.value) : current.value;
      if (outputFormat === 'json') writer.jsonItem(item);
      else writer.line(JSON.stringify(item));
      index++;
      if (index % 1000 === 0) await writer.checkpoint('串流產生結果', index, totalRows || 0);
      current = await iterator.next();
    }
  } else if (outputFormat === 'sql') {
    if (hasHeader && !hasData) writer.append('-- 沒有資料列');
    let current = firstData;
    while (!current.done) {
      const values = names.map((_, col) => sqlQuoteValue(current.value[col] ?? ''));
      writer.append((index ? '\n' : '') + `INSERT INTO ${sqlQuoteIdentifier(String(tableName).trim(), sqlDialect)} (${names.map(name => sqlQuoteIdentifier(name, sqlDialect)).join(', ')}) VALUES (${values.join(', ')});`);
      index++;
      if (index % 1000 === 0) await writer.checkpoint('串流產生結果', index, totalRows || 0);
      current = await iterator.next();
    }
  } else if (outputFormat === 'xml') {
    let current = firstData;
    while (!current.done) {
      const entries = hasHeader ? names.map((key, col) => [key, current.value[col] ?? '']) : current.value.map((value, col) => [`column_${col + 1}`, value]);
      writer.append((index ? '\n' : '') + '<row>' + entries.map(([key, value]) => { const tag = safeXMLKey(key); return `<${tag}>${xmlEscape(value && typeof value === 'object' ? JSON.stringify(value) : value ?? '')}</${tag}>`; }).join('') + '</row>');
      index++;
      if (index % 1000 === 0) await writer.checkpoint('串流產生結果', index, totalRows || 0);
      current = await iterator.next();
    }
  } else throw new Error('不支援的輸出格式。');

  const chars = writer.finish();
  return { rows: index, totalRows: index + (hasHeader ? 1 : 0), chars };
}

async function* iteratorFromFirst(first, restIterator) {
  if (!first.done) yield first.value;
  while (true) {
    const next = await restIterator.next();
    if (next.done) break;
    yield next.value;
  }
}

async function convertCSV(blob, message) {
  const delimiter = await detectDelimiterFromBlob(blob, message.delimiter);
  const rows = parseCSVStream(blob, delimiter);
  const iterator = rows[Symbol.asyncIterator]();
  const first = await iterator.next();
  if (first.done) throw new Error('找不到可轉換的資料列。');
  const headerRow = message.hasHeader ? first.value : null;
  const dataIterator = message.hasHeader ? iterator : iteratorFromFirst(first, iterator);
  const result = await convertRowStream({
    rowIterator: dataIterator,
    headerRow,
    outputFormat: message.outputFormat,
    tableName: message.tableName,
    sqlDialect: message.sqlDialect,
    totalRows: 0
  });
  return result;
}

async function inspectJSONArray(blob) {
  let mode = null;
  const keys = new Set();
  let count = 0;
  await scanJSONArray(blob, value => {
    let nextMode;
    if (value && typeof value === 'object' && !Array.isArray(value)) nextMode = 'objects';
    else if (Array.isArray(value)) nextMode = 'arrays';
    else throw new Error('JSON 最外層請使用物件陣列或二維陣列。');
    if (mode && mode !== nextMode) throw new Error('JSON 陣列內容格式不一致，請確認每筆資料均為物件或陣列。');
    mode = nextMode;
    if (nextMode === 'objects') Object.keys(value).forEach(key => keys.add(key));
    count++;
  }, '第一階段：掃描 JSON 欄位');
  if (!count) throw new Error('找不到可轉換的資料列。');
  return { mode, keys: [...keys], count };
}

async function convertJSONArray(blob, message) {
  if (message.outputFormat === 'sql' && !/^[A-Za-z_][A-Za-z0-9_$]*$/.test(String(message.tableName || '').trim())) {
    throw new Error('資料表名稱格式不正確，只允許英數字、底線及 $，且不可用數字開頭。');
  }
  report('第一階段：掃描 JSON 欄位', 0, blob.size || 0);
  const info = await inspectJSONArray(blob);
  const headerRow = info.mode === 'objects' ? info.keys : null;

  // Bounded asynchronous queue: the parser pauses when the converter falls
  // behind, so the entire JSON array is never accumulated in memory.
  const queue = [];
  const capacity = 64;
  let wakeConsumer = null, wakeProducer = null, finished = false, failure = null;
  const push = async value => {
    while (queue.length >= capacity) await new Promise(resolve => { wakeProducer = resolve; });
    queue.push(value);
    if (wakeConsumer) { wakeConsumer(); wakeConsumer = null; }
  };
  const producer = scanJSONArray(blob, async value => {
    if (info.mode === 'objects') await push(info.keys.map(key => scalarCell(value[key])));
    else await push(value.map(scalarCell));
  }, '第二階段：串流解析 JSON').then(() => {
    finished = true;
    if (wakeConsumer) { wakeConsumer(); wakeConsumer = null; }
  }).catch(error => {
    failure = error;
    finished = true;
    if (wakeConsumer) { wakeConsumer(); wakeConsumer = null; }
  });

  const rowIterator = (async function* () {
    while (true) {
      if (queue.length) {
        const value = queue.shift();
        if (wakeProducer) { wakeProducer(); wakeProducer = null; }
        yield value;
        continue;
      }
      if (failure) throw failure;
      if (finished) break;
      await new Promise(resolve => { wakeConsumer = resolve; });
    }
  })();

  try {
    const result = await convertRowStream({
      rowIterator,
      headerRow,
      outputFormat: message.outputFormat,
      tableName: message.tableName,
      sqlDialect: message.sqlDialect,
      totalRows: info.count
    });
    await producer;
    return { ...result, totalRows: info.count + (headerRow ? 1 : 0) };
  } catch (error) {
    await producer;
    throw error;
  }
}

async function convertJSONFallback(blob, message) {
  // Compatibility path for a single root object. Large root arrays always use
  // the incremental parser above; root objects remain a one-value JSON.parse.
  const data = JSON.parse(await blob.text());
  const normalized = recordsToRows(data);
  async function* rowGenerator() { for (const row of normalized.rows) yield row; }
  const result = await convertRowStream({
    rowIterator: rowGenerator(),
    headerRow: normalized.headerRow,
    outputFormat: message.outputFormat,
    tableName: message.tableName,
    sqlDialect: message.sqlDialect,
    totalRows: normalized.rows.length
  });
  return result;
}

async function convertNDJSON(blob, message) {
  // NDJSON is line-oriented; parse one record per line. First pass collects
  // object keys so CSV output can retain the existing union-of-fields behavior.
  const lines = (async function* () {
    let buffer = '';
    for await (const chunk of textChunks(blob)) {
      buffer += chunk.text;
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).replace(/\r$/, '');
        buffer = buffer.slice(index + 1);
        if (line.trim()) yield JSON.parse(line);
      }
    }
    if (buffer.trim()) yield JSON.parse(buffer);
  })();
  const values = [];
  for await (const value of lines) values.push(value);
  const normalized = recordsToRows(values);
  async function* rowGenerator() { for (const row of normalized.rows) yield row; }
  return convertRowStream({
    rowIterator: rowGenerator(),
    headerRow: normalized.headerRow,
    outputFormat: message.outputFormat,
    tableName: message.tableName,
    sqlDialect: message.sqlDialect,
    totalRows: normalized.rows.length
  });
}

async function convert(message) {
  jobId = message.jobId;
  const { format, outputFormat } = message;
  const blob = message.sourceBlob || message.file || new Blob([String(message.text ?? '')]);
  if (!blob.size) throw new Error('請先輸入或匯入資料。');

  let result;
  if (format === 'csv' || format === 'tsv') result = await convertCSV(blob, message);
  else if (format === 'json') {
    const prefix = await blob.slice(0, Math.min(blob.size, 1024 * 1024)).text();
    const first = prefix.replace(/^\uFEFF/, '').trimStart()[0];
    result = first === '[' ? await convertJSONArray(blob, message) : await convertJSONFallback(blob, message);
  } else if (format === 'ndjson') result = await convertNDJSON(blob, message);
  else throw new Error('不支援的輸入格式。');

  self.postMessage({ type: 'done', jobId, rows: result.rows, totalRows: result.totalRows, outputChars: result.chars });
}

self.onmessage = async event => {
  const message = event.data || {};
  if (message.type !== 'convert') return;
  try { await convert(message); }
  catch (error) { self.postMessage({ type: 'error', jobId: message.jobId, message: error?.message || '轉換失敗。' }); }
};
