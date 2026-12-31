(() => {
        'use strict';
        let workbook = null,
          lastExt = 'json',
          parsedRows = null,
          rawInput = null,
          loadedFile = null,
          fullResult = '',
          resultParts = null,
          resultBlob = null,
          resultLength = 0,
          countQueued = false,
          activeConversionCancel = null;
        const PREVIEW_LIMIT = 160000;
        const status = (m, t = '') => {
          $('status').textContent = m;
          $('status').className = t;
        };
        const count = () => {
          if (countQueued) return;
          countQueued = true;
          requestAnimationFrame(() => {
            countQueued = false;
            $('inputStats').textContent = loadedFile
              ? loadedFile.size.toLocaleString() + ' bytes（背景串流處理）'
              : (rawInput ?? $('source').value).length.toLocaleString() + ' 字元';
            $('outputStats').textContent = resultLength.toLocaleString() + ' 字元' + (resultLength > PREVIEW_LIMIT ? '（預覽截斷）' : '');
          });
        };
        const setPreview = (el, value) => {
          el.value =
            value.length > PREVIEW_LIMIT
              ? value.slice(0, PREVIEW_LIMIT) +
                '\n\n…（畫面僅顯示前 ' +
                PREVIEW_LIMIT.toLocaleString() +
                ' 字元；完整內容仍保留，可複製或下載）'
              : value;
        };
        const yieldUI = () => new Promise(resolve => setTimeout(resolve, 0));
        async function runWorkerConversion({ format, outputFormat, header, file, text }) {
          const worker = ToolWorkers.create('workers/data_convert_worker.js?v=20261207-stream-1');
          const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          const parts = [];
          let preview = '',
            lastProgress = 0;
          return new Promise((resolve, reject) => {
            let settled = false;
            const cleanup = () => {
              if (settled) return;
              settled = true;
              worker.terminate();
              activeConversionCancel = null;
              $('cancelBtn').disabled = true;
            };
            activeConversionCancel = () => {
              cleanup();
              parts.length = 0;
              reject(new Error('已取消轉換作業。'));
            };
            $('cancelBtn').disabled = false;
            worker.onerror = event => {
              cleanup();
              reject(new Error(event.message || '背景轉換程序發生錯誤。'));
            };
            worker.onmessage = event => {
              const msg = event.data || {};
              if (msg.jobId !== jobId) return;
              if (msg.type === 'progress') {
                const now = Date.now();
                if (now - lastProgress > 250) {
                  lastProgress = now;
                  const progress = msg.total
                    ? `${Math.min(100, Math.round((msg.current / msg.total) * 100))}%`
                    : `${Number(msg.current || 0).toLocaleString()} 筆`;
                  status(`${msg.stage}中… ${progress}（背景處理，不會阻塞畫面）`);
                }
              } else if (msg.type === 'chunk') {
                parts.push(msg.text);
                if (preview.length < PREVIEW_LIMIT) preview += msg.text.slice(0, PREVIEW_LIMIT - preview.length);
              } else if (msg.type === 'done') {
                cleanup();
                resultBlob = new Blob(parts, { type: 'text/plain;charset=utf-8' });
                resultLength = Number.isFinite(msg.outputChars) ? msg.outputChars : parts.reduce((n, x) => n + x.length, 0);
                parts.length = 0;
                resultParts = null;
                fullResult = '';
                setPreview(
                  $('result'),
                  preview +
                    (resultLength > PREVIEW_LIMIT
                      ? '\n\n…（畫面僅顯示前 ' + PREVIEW_LIMIT.toLocaleString() + ' 字元；完整內容仍保留，可複製或下載）'
                      : '')
                );
                lastExt = outputFormat;
                count();
                resolve({ rows: msg.rows, totalRows: msg.totalRows, chars: resultLength });
              } else if (msg.type === 'error') {
                cleanup();
                reject(new Error(msg.message || '轉換失敗。'));
              }
            };
            const payload = {
              type: 'convert',
              jobId,
              format,
              outputFormat,
              hasHeader: header,
              delimiter: $('delimiter').value,
              tableName: $('tableName').value,
              sqlDialect: $('sqlDialect').value,
              sourceBlob: file || new Blob([String(text ?? '')]),
            };
            worker.postMessage(payload);
          });
        }
        const detectDelimiter = s => {
          const line = s.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0],
            ds = [',', ';', '\t', '|'];
          let best = ',',
            max = 0;
          for (const d of ds) {
            let q = false,
              n = 0;
            for (let i = 0; i < line.length; i++) {
              if (line[i] === '"') {
                if (q && line[i + 1] === '"') i++;
                else q = !q;
              } else if (!q && line[i] === d) n++;
            }
            if (n > max) {
              max = n;
              best = d;
            }
          }
          return best;
        };
        async function parseCSV(s, d) {
          s = s.replace(/^\uFEFF/, '');
          const out = [];
          let row = [],
            v = '',
            q = false,
            lastYield = 0;
          for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (q) {
              if (c === '"' && s[i + 1] === '"') {
                v += '"';
                i++;
              } else if (c === '"') q = false;
              else v += c;
            } else if (c === '"' && v === '') q = true;
            else if (c === d) {
              row.push(v);
              v = '';
            } else if (c === '\n' || c === '\r') {
              if (c === '\r' && s[i + 1] === '\n') i++;
              row.push(v);
              out.push(row);
              row = [];
              v = '';
            } else v += c;
            if (i - lastYield > 250000) {
              lastYield = i;
              status(`正在解析 CSV… ${Math.round((i / s.length) * 100)}%`);
              await yieldUI();
            }
          }
          if (q) throw Error('CSV 格式錯誤：有未關閉的雙引號。');
          if (v.length || row.length || (s.length && !/[\r\n]$/.test(s))) {
            row.push(v);
            out.push(row);
          }
          while (out.length && out[out.length - 1].every(x => x === '')) out.pop();
          return out;
        }
        const cell = v => {
          let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
          return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        function matrixToRecords(rows, header) {
          if (!rows.length) return [];
          if (!header) return rows.map(r => r.map(v => v ?? ''));
          const keys = rows[0].map((v, i) => String(v || `column_${i + 1}`).trim());
          return rows.slice(1).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
        }
        function recordsToMatrix(data, header = true) {
          if (!Array.isArray(data)) throw Error('JSON 最外層必須是陣列。');
          if (!data.length) return [];
          if (data.every(Array.isArray))
            return data.map(r => r.map(v => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))));
          if (!data.every(v => v && typeof v === 'object')) throw Error('請使用物件陣列或二維陣列。');
          const keys = [...new Set(data.flatMap(Object.keys))],
            rows = data.map(o => keys.map(k => (o[k] == null ? '' : typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k]))));
          return header ? [keys, ...rows] : rows;
        }
        function xmlEscape(s) {
          return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
        }
        function safeKey(k) {
          return /^[A-Za-z_][\w.-]*$/.test(k) ? k : 'field_' + String(k).replace(/[^\w.-]/g, '_');
        }
        function jsonToXML(data) {
          const arr = Array.isArray(data) ? data : [data];
          return (
            '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n' +
            arr
              .map(
                o =>
                  '<row>' +
                  Object.entries(o && typeof o === 'object' ? o : { value: o })
                    .map(([k, v]) => {
                      const val = v && typeof v === 'object' ? JSON.stringify(v) : v == null ? '' : String(v);
                      return `<${safeKey(k)}>${xmlEscape(val)}</${safeKey(k)}>`;
                    })
                    .join('') +
                  '</row>'
              )
              .join('\n') +
            '\n</root>'
          );
        }
        function xmlToData(text) {
          const doc = new DOMParser().parseFromString(text, 'application/xml');
          if (doc.querySelector('parsererror')) throw Error('XML 格式錯誤，請確認標籤是否完整。');
          const convert = node => {
            const els = [...node.children];
            if (!els.length) return node.textContent || '';
            const o = {};
            for (const e of els) {
              const v = convert(e);
              if (Object.hasOwn(o, e.tagName)) o[e.tagName] = Array.isArray(o[e.tagName]) ? [...o[e.tagName], v] : [o[e.tagName], v];
              else o[e.tagName] = v;
            }
            return o;
          };
          const root = doc.documentElement;
          const children = [...root.children];
          return children.length ? children.map(convert) : [convert(root)];
        }
        function sqlOut(rows, header) {
          if (!rows.length) return '-- 沒有資料';
          const names = header
              ? rows[0].map((v, i) => String(v || `column_${i + 1}`))
              : Array.from({ length: Math.max(...rows.map(r => r.length)) }, (_, i) => `column_${i + 1}`),
            data = header ? rows.slice(1) : rows;
          if (!data.length) return '-- 沒有資料列';
          const dialect = $('sqlDialect').value,
            table = $('tableName').value.trim();
          if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(table)) throw Error('資料表名稱格式不正確，只允許英數字、底線及 $，且不可用數字開頭。');
          const qi = s =>
            dialect === 'mysql'
              ? '`' + s.replace(/`/g, '``') + '`'
              : dialect === 'sqlserver'
                ? '[' + s.replace(/]/g, ']]') + ']'
                : '"' + s.replace(/"/g, '""') + '"';
          const qv = v =>
            v == null || v === ''
              ? 'NULL'
              : typeof v === 'number' && Number.isFinite(v)
                ? String(v)
                : typeof v === 'boolean'
                  ? v
                    ? 'TRUE'
                    : 'FALSE'
                  : "'" +
                    String(v)
                      .replace(/'/g, "''")
                      .replace(/\u0000/g, '') +
                    "'";
          return data
            .map(r => `INSERT INTO ${qi(table)} (${names.map(qi).join(', ')}) VALUES (${names.map((_, i) => qv(r[i] ?? '')).join(', ')});`)
            .join('\n');
        }
        // Minimal ZIP reader for XLSX: reads central directory and inflates stored/deflate entries locally.
        async function unzipEntries(buf) {
          const MAX_ENTRIES = 20000,
            MAX_ENTRY = 96 * 1024 * 1024,
            MAX_TOTAL = 512 * 1024 * 1024,
            MAX_RATIO = 250;
          if (buf.byteLength > 128 * 1024 * 1024) throw Error('XLSX 壓縮檔超過 128 MB，為避免瀏覽器記憶體不足，請先拆分活頁簿。');
          const u = new Uint8Array(buf),
            dv = new DataView(buf);
          let eocd = -1;
          for (let i = u.length - 22; i >= Math.max(0, u.length - 65558); i--) {
            if (dv.getUint32(i, true) === 0x06054b50) {
              eocd = i;
              break;
            }
          }
          if (eocd < 0) throw Error('不是有效的 XLSX/ZIP 檔案。');
          const n = dv.getUint16(eocd + 10, true),
            cd = dv.getUint32(eocd + 16, true),
            files = new Map();
          if (n > MAX_ENTRIES) throw Error('XLSX 內部項目超過 20,000 個，已停止處理以避免記憶體耗盡。');
          let p = cd,
            totalUncompressed = 0;
          for (let i = 0; i < n; i++) {
            if (p + 46 > u.length || dv.getUint32(p, true) !== 0x02014b50) throw Error('XLSX ZIP 中央目錄異常。');
            const method = dv.getUint16(p + 10, true),
              csize = dv.getUint32(p + 20, true),
              usize = dv.getUint32(p + 24, true),
              nl = dv.getUint16(p + 28, true),
              el = dv.getUint16(p + 30, true),
              cl = dv.getUint16(p + 32, true),
              off = dv.getUint32(p + 42, true);
            if (p + 46 + nl + el + cl > u.length) throw Error('XLSX ZIP 中央目錄項目長度異常。');
            const name = new TextDecoder().decode(u.slice(p + 46, p + 46 + nl));
            if (usize > MAX_ENTRY) throw Error('XLSX 單一內部檔案超過 96 MB：' + name);
            totalUncompressed += usize;
            if (totalUncompressed > MAX_TOTAL) throw Error('XLSX 解壓縮後總容量超過 512 MB，已停止處理。');
            if (usize > 1024 * 1024 && usize / Math.max(1, csize) > MAX_RATIO)
              throw Error('XLSX 內部項目壓縮比例異常，可能是 ZIP 炸彈：' + name);
            if (off + 30 > u.length) throw Error('XLSX ZIP 項目位置異常。');
            const lnl = dv.getUint16(off + 26, true),
              lel = dv.getUint16(off + 28, true),
              start = off + 30 + lnl + lel;
            if (start + csize > u.length) throw Error('XLSX ZIP 壓縮資料範圍異常：' + name);
            const raw = u.slice(start, start + csize);
            let data;
            if (method === 0) data = raw;
            else if (method === 8) {
              if (typeof DecompressionStream === 'undefined') throw Error('此瀏覽器不支援 XLSX 解壓縮，請改用最新版 Edge 或 Chrome。');
              const ds = new DecompressionStream('deflate-raw'),
                stream = new Blob([raw]).stream().pipeThrough(ds);
              data = new Uint8Array(await new Response(stream).arrayBuffer());
            } else {
              p += 46 + nl + el + cl;
              continue;
            }
            files.set(name, new TextDecoder().decode(data));
            p += 46 + nl + el + cl;
          }
          return files;
        }
        function parseXML(s) {
          const d = new DOMParser().parseFromString(s, 'application/xml');
          if (d.querySelector('parsererror')) throw Error('XLSX 內部 XML 解析失敗。');
          return d;
        }
        async function readXLSX(file) {
          if (file.size > 128 * 1024 * 1024) throw Error('XLSX 檔案超過 128 MB，為避免瀏覽器記憶體不足，請先拆分活頁簿。');
          const files = await unzipEntries(await file.arrayBuffer()),
            get = p => files.get(p);
          if (!get('xl/workbook.xml')) throw Error('找不到 Excel 活頁簿內容。');
          const wb = parseXML(get('xl/workbook.xml')),
            rels = get('xl/_rels/workbook.xml.rels') ? parseXML(get('xl/_rels/workbook.xml.rels')) : null,
            relMap = {};
          if (rels) for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
          const ss = get('xl/sharedStrings.xml') ? parseXML(get('xl/sharedStrings.xml')) : null,
            shared = ss
              ? [...ss.getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join(''))
              : [];
          workbook = [];
          for (const sh of wb.getElementsByTagName('sheet')) {
            const name = sh.getAttribute('name'),
              rid = sh.getAttribute('r:id'),
              target = relMap[rid];
            if (!target) continue;
            const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '').replace(/^\.\.\//, '');
            const xml = get(path) || get('xl/' + target.split('/').pop());
            if (!xml) continue;
            const doc = parseXML(xml),
              rows = [];
            for (const row of doc.getElementsByTagName('row')) {
              const vals = [];
              for (const c of row.children) {
                if (c.tagName !== 'c') continue;
                const ref = c.getAttribute('r') || '',
                  m = ref.match(/[A-Z]+/),
                  col = m ? m[0].split('').reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : vals.length;
                let v = '';
                const type = c.getAttribute('t'),
                  vNode = c.getElementsByTagName('v')[0];
                if (type === 'inlineStr') v = [...c.getElementsByTagName('t')].map(t => t.textContent).join('');
                else if (vNode) {
                  v = vNode.textContent;
                  if (type === 's') v = shared[Number(v)] ?? v;
                  else if (type === 'b') v = v === '1';
                  else if (type !== 'str' && v !== '' && Number.isFinite(Number(v))) v = Number(v);
                }
                vals[col] = v;
              }
              rows.push(vals.map(v => v ?? ''));
            }
            workbook.push({ name, rows });
          }
          if (!workbook.length) throw Error('此 XLSX 沒有可讀取的工作表。');
          $('sheetSelect').innerHTML = workbook.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('');
          $('sheetRow').hidden = false;
          return workbook[0].rows;
        }
        function inferFormat(file) {
          const n = file.name.toLowerCase();
          if (n.endsWith('.xlsx')) return 'xlsx';
          if (n.endsWith('.json')) return 'json';
          if (n.endsWith('.ndjson') || n.endsWith('.jsonl')) return 'ndjson';
          if (n.endsWith('.xml')) return 'xml';
          if (n.endsWith('.tsv')) return 'tsv';
          if (n.endsWith('.csv') || n.endsWith('.txt')) return 'csv';
          return $('inputFormat').value === 'auto' ? 'csv' : $('inputFormat').value;
        }
        function dataToRows(data) {
          if (Array.isArray(data) && data.every(x => Array.isArray(x))) return data;
          if (Array.isArray(data) && data.every(x => x && typeof x === 'object')) {
            const keys = [...new Set(data.flatMap(Object.keys))];
            return [keys, ...data.map(o => keys.map(k => o[k] ?? ''))];
          }
          return recordsToMatrix(Array.isArray(data) ? data : [data], true);
        }
        async function makeOutput(rows, format, header) {
          const rec = matrixToRecords(rows, header);
          if (format === 'json') return JSON.stringify(header ? rec : rows, null, 2);
          if (format === 'xml') return jsonToXML(header ? rec : rows);
          if (format === 'sql') return sqlOut(rows, header);
          if (format === 'ndjson' || format === 'csv' || format === 'tsv') {
            const source = format === 'ndjson' ? (header ? rec : rows) : rows,
              d = format === 'csv' ? ',' : '\t',
              parts = [];
            for (let i = 0; i < source.length; i += 1500) {
              const end = Math.min(i + 1500, source.length);
              if (format === 'ndjson')
                parts.push(
                  source
                    .slice(i, end)
                    .map(x => JSON.stringify(x))
                    .join('\n')
                );
              else
                parts.push(
                  source
                    .slice(i, end)
                    .map(r => r.map(cell).join(d))
                    .join('\r\n')
                );
              if (end < source.length) {
                status(`正在產生結果… ${Math.round((end / source.length) * 100)}%`);
                await yieldUI();
              }
            }
            return parts.join(format === 'ndjson' ? '\n' : '\r\n');
          }
          throw Error('不支援的輸出格式。');
        }
        async function loadFile(file) {
          const fmt = inferFormat(file);
          $('inputFormat').value = fmt;
          $('fileName').textContent = `已選取：${file.name}（${file.size.toLocaleString()} bytes）`;
          workbook = null;
          rawInput = null;
          loadedFile = null;
          parsedRows = null;
          $('sheetRow').hidden = true;
          fullResult = '';
          resultParts = null;
          resultBlob = null;
          resultLength = 0;
          $('result').value = '';
          status('正在讀取檔案…');
          await yieldUI();
          if (fmt === 'xlsx') {
            const rows = await readXLSX(file);
            $('source').value = '';
            parsedRows = rows;
            status(`已讀取 Excel：${workbook.length} 張工作表，預設載入「${workbook[0].name}」。請選擇工作表及輸出格式後轉換。`, 'good');
          } else if (['csv', 'tsv', 'json', 'ndjson'].includes(fmt)) {
            loadedFile = file;
            const sample = await file.slice(0, PREVIEW_LIMIT).text();
            setPreview(
              $('source'),
              sample + (file.size > PREVIEW_LIMIT ? '\n\n…（大型檔案僅載入預覽；轉換時將由背景串流程序讀取完整檔案）' : '')
            );
            status(`已載入 ${file.name}；大型檔案採串流讀取及背景轉換，請按「開始轉換」。`, 'good');
          } else {
            rawInput = await file.text();
            setPreview($('source'), rawInput);
            status(`已載入 ${file.name}（${rawInput.length.toLocaleString()} 字元），請按「開始轉換」。`, 'good');
          }
          count();
        }
        $('chooseFile').addEventListener('click', () => $('fileInput').click());
        $('fileInput').addEventListener('change', async e => {
          const f = e.target.files[0];
          if (f)
            try {
              await loadFile(f);
            } catch (err) {
              status(err.message, 'error');
            }
          e.target.value = '';
        });
        $('sheetSelect').addEventListener('change', () => {
          if (workbook) {
            parsedRows = workbook[Number($('sheetSelect').value)].rows;
            status(`已選擇工作表：${workbook[Number($('sheetSelect').value)].name}`);
          }
        });
        $('outputFormat').addEventListener('change', () => {
          $('sqlOptions').hidden = $('outputFormat').value !== 'sql';
        });
        $('inputFormat').addEventListener('change', () => {
          $('delimiterRow').hidden = !['auto', 'csv', 'tsv'].includes($('inputFormat').value);
        });
        $('cancelBtn').addEventListener('click', () => {
          if (activeConversionCancel) activeConversionCancel();
        });
        $('convertBtn').addEventListener('click', async () => {
          const button = $('convertBtn');
          button.disabled = true;
          try {
            const fmt = $('inputFormat').value === 'auto' ? 'csv' : $('inputFormat').value,
              outFmt = $('outputFormat').value,
              header = $('hasHeader').checked;
            if (['csv', 'tsv', 'json', 'ndjson'].includes(fmt)) {
              status('準備串流轉換程序…');
              $('result').value = '';
              fullResult = '';
              resultParts = null;
              resultBlob = null;
              resultLength = 0;
              count();
              const workerResult = await runWorkerConversion({
                format: fmt,
                outputFormat: outFmt,
                header,
                file: loadedFile,
                text: loadedFile ? undefined : $('source').value,
              });
              status(
                `轉換完成：${workerResult.rows.toLocaleString()} 列資料，輸出格式 ${outFmt.toUpperCase()}；結果共 ${workerResult.chars.toLocaleString()} 字元。${workerResult.chars > PREVIEW_LIMIT ? '畫面僅顯示前段預覽，完整內容可複製或下載。' : ''}`,
                'good'
              );
              return;
            }
            let useHeader = header,
              rows = parsedRows;
            if (fmt === 'xlsx') {
              if (!rows) {
                const f = $('fileInput').files[0];
                if (!f) throw Error('請先選擇 XLSX 檔案。');
                await loadFile(f);
                rows = parsedRows;
              }
              rows = workbook[Number($('sheetSelect').value) || 0].rows;
            } else {
              const s = (rawInput ?? $('source').value).trim();
              if (!s) throw Error('請先輸入或匯入資料。');
              if (fmt === 'xml') {
                status('正在解析 XML…');
                await yieldUI();
                const data = xmlToData(s);
                useHeader = data.length > 0 && !Array.isArray(data[0]);
                rows = dataToRows(data);
              } else throw Error('目前此格式組合無法使用背景轉換。');
            }
            if (!rows || !rows.length) throw Error('找不到可轉換的資料列。');
            status('正在產生轉換結果…');
            await yieldUI();
            const result = await makeOutput(rows, outFmt, useHeader);
            fullResult = result;
            resultParts = null;
            resultBlob = null;
            resultLength = result.length;
            setPreview($('result'), result);
            lastExt = outFmt;
            count();
            status(
              `轉換完成：${rows.length.toLocaleString()} 列資料，輸出格式 ${outFmt.toUpperCase()}；結果共 ${result.length.toLocaleString()} 字元。${result.length > PREVIEW_LIMIT ? '畫面僅顯示前段預覽，完整內容可複製或下載。' : ''}`,
              'good'
            );
          } catch (e) {
            status(e.message || '轉換失敗，請檢查資料格式。', 'error');
          } finally {
            button.disabled = false;
            $('cancelBtn').disabled = true;
            activeConversionCancel = null;
          }
        });
        $('source').addEventListener('input', () => {
          rawInput = null;
          loadedFile = null;
          parsedRows = null;
          count();
        });
        $('result').addEventListener('input', () => {
          fullResult = $('result').value;
          resultParts = null;
          resultBlob = null;
          resultLength = fullResult.length;
          count();
        });
        $('copyBtn').addEventListener('click', async () => {
          if (!resultBlob && !fullResult && !$('result').value) return status('目前沒有可複製的結果。', 'error');
          try {
            if (resultBlob && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
              await navigator.clipboard.write([new ClipboardItem({ 'text/plain': resultBlob })]);
            } else {
              if (resultBlob && resultLength > PREVIEW_LIMIT)
                return status('此瀏覽器不支援直接複製大型結果，請使用「下載結果」取得完整檔案。', 'error');
              const copyText = resultBlob ? await resultBlob.text() : fullResult || $('result').value;
              await navigator.clipboard.writeText(copyText);
            }
            status('已複製完整轉換結果。', 'good');
          } catch (e) {
            if (resultBlob && resultLength > PREVIEW_LIMIT)
              return status('大型結果無法直接複製，請使用「下載結果」取得完整檔案。', 'error');
            try {
              const copyText = resultBlob ? await resultBlob.text() : fullResult || $('result').value;
              await Tools.copy(copyText);
              status('已複製完整轉換結果。', 'good');
            } catch (err) {
              status('複製失敗；請改用下載完整結果。', 'error');
            }
          }
        });
        $('downloadBtn').addEventListener('click', () => {
          if (!resultBlob && !fullResult && !$('result').value) return status('目前沒有可下載的結果。', 'error');
          const mime =
            {
              json: 'application/json',
              csv: 'text/csv',
              tsv: 'text/tab-separated-values',
              sql: 'text/plain',
              xml: 'application/xml',
              ndjson: 'application/x-ndjson',
            }[lastExt] || 'text/plain';
          const blob = new Blob(['\ufeff', resultBlob || fullResult || $('result').value], { type: mime + ';charset=utf-8' });
          Tools.download(blob, 'converted.' + lastExt);
          status(`已建立完整 converted.${lastExt} 下載。`, 'good');
        });
        $('clearBtn').addEventListener('click', () => {
          if (activeConversionCancel) activeConversionCancel();
          $('source').value = '';
          $('result').value = '';
          rawInput = null;
          loadedFile = null;
          fullResult = '';
          resultParts = null;
          resultBlob = null;
          resultLength = 0;
          $('fileInput').value = '';
          $('fileName').textContent = '支援 CSV、TSV、TXT、JSON、NDJSON、XML、XLSX；也可直接貼上內容';
          workbook = null;
          parsedRows = null;
          $('sheetRow').hidden = true;
          count();
          status('已清除內容。');
        });
        Tools.dropzone($('source'), $('fileInput'), { hover: 'drag-hover' });
        $('sqlOptions').hidden = true;
        $('delimiterRow').hidden = false;
        count();
      })();
