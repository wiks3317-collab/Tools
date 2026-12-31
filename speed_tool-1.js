(function () {
        'use strict';
        const CF = 'https://speed.cloudflare.com';
        const LS = Tools.store;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const rnd = () => Math.random().toString(36).slice(2);
        const median = a => {
          if (!a.length) return null;
          const s = [...a].sort((x, y) => x - y),
            m = s.length >> 1;
          return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
        };
        const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
        const jitterOf = a => {
          if (a.length < 2) return null;
          let s = 0;
          for (let i = 1; i < a.length; i++) s += Math.abs(a[i] - a[i - 1]);
          return s / (a.length - 1);
        };
        let unit = LS.get('speed-unit', 'mbps');
        const unitLabel = () => (unit === 'mbs' ? 'MB/s' : 'Mbps');
        const fmtSpeed = v => {
          if (v == null || isNaN(v)) return '—';
          if (unit === 'mbs') v = v / 8;
          return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
        };
        const fmtMs = v => (v == null ? '—' : (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' ms');

        /* ---------- 圖表 ---------- */
        const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
        const charts = new Map();
        function niceMax(v) {
          const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1e-9))));
          const f = v / p;
          return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
        }
        function drawChart(cv, cfg) {
          charts.set(cv, cfg);
          const w = cv.clientWidth,
            h = cv.clientHeight;
          if (!w || !h) return;
          const dpr = window.devicePixelRatio || 1;
          cv.width = Math.round(w * dpr);
          cv.height = Math.round(h * dpr);
          const c = cv.getContext('2d');
          c.setTransform(dpr, 0, 0, dpr, 0, 0);
          c.clearRect(0, 0, w, h);
          const pad = { l: 46, r: 12, t: 10, b: 20 },
            iw = w - pad.l - pad.r,
            ih = h - pad.t - pad.b;
          const pts = cfg.series.flatMap(s => s.data);
          const xmax = cfg.xMax != null ? cfg.xMax : Math.max(1, ...pts.map(p => p[0]));
          const ymax = cfg.yMax != null ? cfg.yMax : niceMax(Math.max(1, ...pts.map(p => p[1])) * 1.1);
          const X = x => pad.l + (x / xmax) * iw,
            Y = y => pad.t + ih - (y / ymax) * ih;
          c.font = '11px sans-serif';
          c.fillStyle = cssv('--mut');
          c.strokeStyle = cssv('--bd');
          c.lineWidth = 1;
          c.textAlign = 'right';
          c.textBaseline = 'middle';
          for (let i = 0; i <= 4; i++) {
            const y = Y((ymax * i) / 4);
            c.beginPath();
            c.moveTo(pad.l, y);
            c.lineTo(w - pad.r, y);
            c.stroke();
            const val = (ymax * i) / 4;
            c.fillText((cfg.yFmt ? cfg.yFmt(val) : String(Math.round(val * 10) / 10)), pad.l - 6, y);
          }
          c.textAlign = 'center';
          c.textBaseline = 'top';
          c.fillText(cfg.xLabel ? cfg.xLabel(0) : '0', pad.l, h - pad.b + 5);
          c.fillText(cfg.xLabel ? cfg.xLabel(xmax) : String(Math.round(xmax * 10) / 10), w - pad.r - 8, h - pad.b + 5);
          cfg.series.forEach(s => {
            if (!s.data.length) return;
            const col = s.color ? cssv(s.color) : cssv('--pri');
            c.beginPath();
            s.data.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
            c.strokeStyle = col;
            c.lineWidth = 2;
            c.lineJoin = 'round';
            c.stroke();
            if (s.fill) {
              c.lineTo(X(s.data[s.data.length - 1][0]), Y(0));
              c.lineTo(X(s.data[0][0]), Y(0));
              c.closePath();
              c.globalAlpha = 0.15;
              c.fillStyle = col;
              c.fill();
              c.globalAlpha = 1;
            }
            if (s.dots) {
              s.data.forEach(p => {
                c.beginPath();
                c.arc(X(p[0]), Y(p[1]), 3, 0, 7);
                c.fillStyle = col;
                c.fill();
              });
            }
          });
        }
        const redrawAll = () => charts.forEach((cfg, cv) => drawChart(cv, cfg));
        new MutationObserver(redrawAll).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        window.addEventListener('resize', redrawAll);
        document.querySelectorAll('.tabs [data-pane]').forEach(b => b.addEventListener('click', () => setTimeout(redrawAll, 0)));

        /* ---------- 我的連線資訊 ---------- */
        const regionName = code => {
          try {
            return new Intl.DisplayNames(['zh-TW'], { type: 'region' }).of(code) || code;
          } catch (e) {
            return code;
          }
        };
        const net = { ip: '', city: '', region: '', country: '', isp: '', asn: '', colo: '', tz: '' };
        async function getJson(url, ms = 4500) {
          const c = new AbortController(),
            t = setTimeout(() => c.abort(), ms);
          try {
            const r = await fetch(url, { signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
            if (!r.ok) throw new Error(r.status);
            return await r.json();
          } finally {
            clearTimeout(t);
          }
        }
        async function getText(url, ms = 4500) {
          const c = new AbortController(),
            t = setTimeout(() => c.abort(), ms);
          try {
            const r = await fetch(url, { signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
            if (!r.ok) throw new Error(r.status);
            return await r.text();
          } finally {
            clearTimeout(t);
          }
        }
        async function getMeta() {
          const tries = [
            async () => {
              const j = await getJson(CF + '/meta');
              return { ip: j.clientIp, city: j.city, region: j.region, country: j.country, isp: j.asOrganization, asn: j.asn, colo: j.colo, src: 'Cloudflare' };
            },
            async () => {
              const t = await getText(CF + '/cdn-cgi/trace'),
                o = {};
              t.split('\n').forEach(l => {
                const i = l.indexOf('=');
                if (i > 0) o[l.slice(0, i)] = l.slice(i + 1);
              });
              if (!o.ip) throw new Error('no ip');
              return { ip: o.ip, country: o.loc, colo: o.colo, src: 'Cloudflare trace' };
            },
            async () => {
              const j = await getJson('https://ipwho.is/');
              if (j.success === false) throw new Error('fail');
              return { ip: j.ip, city: j.city, region: j.region, country: j.country_code, isp: (j.connection || {}).isp, asn: (j.connection || {}).asn, tz: (j.timezone || {}).id, src: 'ipwho.is' };
            },
            async () => {
              const j = await getJson('https://ipapi.co/json/');
              if (j.error) throw new Error('fail');
              return { ip: j.ip, city: j.city, region: j.region, country: j.country_code, isp: j.org, asn: j.asn, tz: j.timezone, src: 'ipapi.co' };
            },
          ];
          for (const f of tries) {
            try {
              const r = await f();
              if (r && r.ip) return r;
            } catch (e) {}
          }
          return null;
        }
        async function getIpOnly(url) {
          try {
            const j = await getJson(url, 4000);
            return j.ip || '';
          } catch (e) {
            return '';
          }
        }
        const kv = (k, v, sub, cls) => `<div class="kv ${cls || ''}"><div class="k">${k}</div><div class="v">${v}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
        function browserName() {
          const u = navigator.userAgent;
          const m = u.match(/(Edg|OPR|Firefox|Chrome|CriOS|FxiOS|Version)\/(\d+)/);
          if (!m) return '未知瀏覽器';
          const n = { Edg: 'Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chrome', CriOS: 'Chrome', FxiOS: 'Firefox', Version: /Safari/.test(u) ? 'Safari' : '瀏覽器' }[m[1]];
          return n + ' ' + m[2];
        }
        function localCards() {
          const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
          const conn = c
            ? `${c.type ? esc(c.type) + ' · ' : ''}${esc(c.effectiveType || '')}${c.downlink != null ? ' · 下行估計 ' + c.downlink + ' Mbps' : ''}${c.rtt != null ? ' · RTT ' + c.rtt + ' ms' : ''}${c.saveData ? ' · 省流量模式' : ''}`
            : '此瀏覽器不提供';
          const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
          const tz = (() => {
            try {
              return Intl.DateTimeFormat().resolvedOptions().timeZone;
            } catch (e) {
              return '';
            }
          })();
          return (
            kv('瀏覽器回報的連線類型', conn, '僅供參考，非實測值') +
            kv('裝置／瀏覽器', esc(plat) + ' · ' + esc(browserName()), `${screen.width}×${screen.height} @${window.devicePixelRatio || 1}x · ${navigator.hardwareConcurrency || '?'} 核心`) +
            kv('時區／語言', esc(tz), esc(navigator.language || '')) +
            kv('網路狀態', navigator.onLine ? '已連線' : '離線')
          );
        }
        async function loadInfo() {
          $('info').innerHTML = kv('公開 IP', '偵測中…') + kv('地區', '偵測中…') + kv('ISP／網路', '偵測中…') + localCards();
          const [meta, v4, v6] = await Promise.all([getMeta(), getIpOnly('https://api.ipify.org?format=json'), getIpOnly('https://api6.ipify.org?format=json')]);
          if (!meta) {
            $('info').innerHTML =
              kv('公開 IP', '無法取得', '可能被廣告攔截器、防火牆或離線影響') + kv('地區', '—') + kv('ISP／網路', '—') + localCards();
            return;
          }
          Object.assign(net, meta);
          const place = [meta.city, meta.region, meta.country ? regionName(meta.country) : ''].filter((x, i, a) => x && a.indexOf(x) === i).join('，');
          const ipSub = [v4 ? 'IPv4：' + esc(v4) : '', v6 ? 'IPv6：' + esc(v6) : 'IPv6：未偵測到'].filter(Boolean).join('<br>');
          $('info').innerHTML =
            kv('公開 IP', `${esc(meta.ip)} <button class="cp" data-v="${esc(meta.ip)}" style="font-size:11px;padding:1px 8px;margin-left:6px">複製</button>`, ipSub) +
            kv('地區', esc(place) || '—', meta.src ? '資料來源：' + esc(meta.src) : '') +
            kv('ISP／網路', esc(meta.isp || '—'), meta.asn ? 'AS' + String(meta.asn).replace(/^AS/i, '') : '') +
            (meta.colo ? kv('Cloudflare 節點', esc(meta.colo), '測速時連到的資料中心代碼') : '') +
            localCards();
        }
        $('info').addEventListener('click', e => {
          const b = e.target.closest('.cp');
          if (!b) return;
          Tools.copy(b.dataset.v).then(
            () => ((b.textContent = '已複製'), setTimeout(() => (b.textContent = '複製'), 1200)),
            () => {}
          );
        });
        $('reInfo').onclick = loadInfo;

        /* ---------- 設定選項 ---------- */
        const fill = (el, arr, fmt, def) => {
          el.innerHTML = arr.map(v => `<option value="${v}" ${v === def ? 'selected' : ''}>${fmt(v)}</option>`).join('');
        };
        fill($('dlSize'), [1, 2, 5, 10, 25, 50, 100], v => v + ' MB', 25);
        fill($('ulSize'), [1, 2, 5, 10, 25, 50], v => v + ' MB', 10);
        fill($('streams'), [1, 2, 4, 6, 8], v => v + ' 條', 4);
        fill($('maxSec'), [10, 15, 30, 60], v => v + ' 秒', 30);
        $('unit').value = unit;
        const PRESETS = {
          quick: { dl: 5, ul: 2, st: 4, sec: 15 },
          std: { dl: 25, ul: 10, st: 4, sec: 30 },
          full: { dl: 100, ul: 25, st: 6, sec: 60 },
        };
        let lastDown = (LS.get('speed-history', [])[0] || {}).down || null;
        function updateEstimate() {
          const dl = +$('dlSize').value,
            ul = +$('ulSize').value,
            st = +$('streams').value;
          const parts = [];
          if ($('oDl').checked) parts.push(`下載 ${dl * st} MB`);
          if ($('oUl').checked) parts.push(`上傳 ${ul * st} MB`);
          let t = '';
          if (lastDown && $('oDl').checked) {
            const sec = ((dl * st * 8) / lastDown).toFixed(0);
            t = `　預估下載階段約 ${sec} 秒（依上次結果）`;
          }
          $('estimate').textContent = `本次約耗用流量：${parts.join(' ＋ ') || '—'}${t}。封包越大，測試越久、結果越穩定；高速網路（>300 Mbps）建議選 50 MB 以上。`;
        }
        function markPreset(name) {
          document.querySelectorAll('.presets button').forEach(b => b.classList.toggle('on', b.dataset.p === name));
        }
        document.querySelectorAll('.presets button').forEach(b =>
          b.addEventListener('click', () => {
            const p = PRESETS[b.dataset.p];
            if (p) {
              $('dlSize').value = p.dl;
              $('ulSize').value = p.ul;
              $('streams').value = p.st;
              $('maxSec').value = p.sec;
            }
            markPreset(b.dataset.p);
            updateEstimate();
          })
        );
        ['dlSize', 'ulSize', 'streams', 'maxSec'].forEach(id =>
          $(id).addEventListener('change', () => {
            markPreset('custom');
            updateEstimate();
          })
        );
        ['oDl', 'oUl'].forEach(id => $(id).addEventListener('change', updateEstimate));
        $('unit').onchange = () => {
          unit = $('unit').value;
          LS.set('speed-unit', unit);
          $('gUnit').textContent = unitLabel();
          if (lastResult) renderResults(lastResult);
          renderHist();
        };
        updateEstimate();

        /* ---------- 測速核心 ---------- */
        const state = { running: false, ctl: null };
        const serverDur = res => {
          try {
            const m = (res.headers.get('server-timing') || '').match(/cfRequestDuration;dur=([\d.]+)/);
            return m ? parseFloat(m[1]) : 0;
          } catch (e) {
            return 0;
          }
        };
        let pingCors = true; // Cloudflare 不給第三方網頁 CORS 授權時，改用 no-cors 只量回應時間
        async function cfPing(signal) {
          if (pingCors) {
            const t0 = performance.now();
            try {
              const res = await fetch(`${CF}/__down?bytes=0&r=${rnd()}`, { cache: 'no-store', signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
              await res.arrayBuffer();
              const t = performance.now() - t0,
                sd = serverDur(res);
              return sd > 0 && sd < t ? t - sd : t;
            } catch (e) {
              if (signal && signal.aborted) return null;
              pingCors = false;
            }
          }
          const t1 = performance.now();
          try {
            await fetch(`${CF}/__down?bytes=0&r=${rnd()}`, { cache: 'no-store', mode: 'no-cors', signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
            return performance.now() - t1;
          } catch (e2) {
            return null;
          }
        }
        /* 相容模式下載：跨來源又沒有 CORS 時讀不到串流，改用 <script> 載入整包資料，
           以 Resource Timing 的完成時間估算（內容是隨機資料，載入後 load/error 都只代表「已傳完」）。
           註：no-cors fetch 不行，未讀取的 body 會卡住不完成。 */
        let downCors = true;
        window.addEventListener('error', ev => {
          if (ev.filename && ev.filename.indexOf(CF) === 0) ev.preventDefault(); // 隨機資料不是合法 JS，吃掉預期中的語法錯誤
        });
        try {
          performance.setResourceTimingBufferSize(3000);
          performance.addEventListener('resourcetimingbufferfull', () => performance.clearResourceTimings());
        } catch (e) {}
        function scriptLoad(url, sig) {
          return new Promise((resolve, reject) => {
            if (sig.aborted) return reject(new Error('aborted'));
            const el = document.createElement('script'),
              t0 = performance.now();
            let done = false;
            const fin = (fn, v) => {
              if (done) return;
              done = true;
              sig.removeEventListener('abort', onAb);
              el.onload = el.onerror = null;
              el.remove();
              fn(v);
            };
            const onAb = () => fin(reject, new Error('aborted'));
            const ready = () => {
              const es = performance.getEntriesByName(url),
                e = es.length ? es[es.length - 1] : null;
              fin(resolve, e && e.responseEnd > 0 ? e.responseEnd - e.startTime : performance.now() - t0);
            };
            sig.addEventListener('abort', onAb, { once: true });
            el.onload = ready;
            el.onerror = ready;
            el.async = true;
            el.referrerPolicy = 'no-referrer';
            el.src = url;
            document.head.appendChild(el);
          });
        }
        function newMeter() {
          const m = { t0: null, total: 0, samples: [], peak: 0, series: [], last: 0 };
          m.start = () => {
            if (m.t0 == null) {
              m.t0 = performance.now();
              m.samples.push({ t: 0, b: 0 });
            }
          };
          m.add = n => {
            m.start();
            m.total += n;
          };
          m.snap = () => ({ t: (performance.now() - m.t0) / 1000, b: m.total });
          m.tick = () => {
            if (m.t0 == null) return { t: 0, v: 0 };
            const s = m.snap();
            m.samples.push(s);
            let i = m.samples.length - 1;
            while (i > 0 && s.t - m.samples[i - 1].t <= 1.0) i--;
            const a = m.samples[i];
            if (s.t - a.t >= 0.1) m.last = (((s.b - a.b) / (s.t - a.t)) * 8) / 1e6;
            if (s.t >= 1 && m.last > m.peak) m.peak = m.last;
            m.series.push([s.t, m.last]);
            return { t: s.t, v: m.last };
          };
          return m;
        }
        function loadedProbe(signal, out) {
          let alive = true;
          (async () => {
            while (alive && !signal.aborted) {
              const t = await cfPing(signal);
              if (t != null) out.push(t);
              await sleep(250);
            }
          })();
          return () => (alive = false);
        }
        function makeBlob(bytes) {
          const chunk = new Uint8Array(1 << 20);
          for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, i + 65536));
          const parts = [],
            n = Math.floor(bytes / chunk.length);
          for (let i = 0; i < n; i++) parts.push(chunk);
          const rest = bytes - n * chunk.length;
          if (rest > 0) parts.push(chunk.subarray(0, rest));
          return new Blob(parts);
        }
        async function runLatency(n, onP) {
          const ctl = state.ctl,
            xs = [];
          let lost = 0;
          for (let i = 0; i <= n; i++) {
            if (ctl.signal.aborted) break;
            const t = await cfPing(ctl.signal);
            if (i > 0) {
              if (t == null) lost++;
              else xs.push(t);
              onP(i, n, t);
            }
            await sleep(60);
          }
          if (!xs.length && !ctl.signal.aborted) throw new Error('無法連線到測速伺服器（可能被網路、防火牆或廣告攔截器封鎖）');
          return { total: n, med: median(xs), min: xs.length ? Math.min(...xs) : null, jit: jitterOf(xs), loss: n ? (lost / n) * 100 : 0, all: xs };
        }
        async function runTransfer(kind, o) {
          const ctl = state.ctl,
            signal = ctl.signal;
          const meter = newMeter(),
            loaded = [],
            errs = [];
          let firstDone = null;
          const sub = new AbortController();
          const stopAll = () => sub.abort();
          const tmo = setTimeout(stopAll, o.maxMs);
          signal.addEventListener('abort', stopAll, { once: true });
          const sig = sub.signal;
          const stopProbe = o.load ? loadedProbe(sig, loaded) : () => {};
          const target = o.streams * o.bytes;
          const tick = setInterval(() => {
            const r = meter.tick();
            const frac = o.custom ? Math.min(1, r.t / (o.maxMs / 1000)) : Math.min(1, meter.total / target);
            o.onTick(r, frac);
          }, 100);
          let worker;
          let compat = false;
          if (kind === 'down') {
            const pieceBytes = Math.min(o.bytes, 8e6);
            const compatLoop = async () => {
              compat = true;
              meter.start();
              const n = Math.ceil(o.bytes / pieceBytes);
              for (let k = 0; k < n && !sig.aborted; k++) {
                const ms = await scriptLoad(`${CF}/__down?bytes=${pieceBytes}&r=${rnd()}`, sig);
                if (sig.aborted) return;
                const mbps = (pieceBytes * 8) / Math.max(ms, 0.001) / 1e3;
                if (ms < 15 || mbps > 5000) throw new Error('回應速度異常地快，疑似被防火牆／代理的錯誤頁攔截');
                meter.add(pieceBytes);
              }
              if (!firstDone && !sig.aborted) firstDone = meter.snap();
            };
            worker = async () => {
              if (o.custom || downCors) {
                try {
                  const url = o.custom ? o.custom + (o.custom.includes('?') ? '&' : '?') + 'r=' + rnd() : `${CF}/__down?bytes=${o.bytes}&r=${rnd()}`;
                  const res = await fetch(url, { cache: 'no-store', signal: sig, credentials: 'omit', referrerPolicy: 'no-referrer' });
                  if (!res.ok) throw new Error('HTTP ' + res.status);
                  const rd = res.body.getReader();
                  for (;;) {
                    const { done, value } = await rd.read();
                    if (done) break;
                    meter.add(value.length);
                  }
                  if (!firstDone) firstDone = meter.snap();
                  return;
                } catch (e) {
                  if (sig.aborted) return;
                  if (o.custom || meter.total > 0 || !(e instanceof TypeError)) {
                    errs.push(e);
                    return;
                  }
                  downCors = false; // CORS 被擋 → 之後直接走相容模式
                }
              }
              try {
                await compatLoop();
              } catch (e) {
                if (!sig.aborted) errs.push(e);
              }
            };
          } else {
            const piece = Math.min(o.bytes, 2e6),
              n = Math.ceil(o.bytes / piece),
              blob = makeBlob(piece);
            meter.start();
            worker = async () => {
              try {
                for (let k = 0; k < n && !sig.aborted; k++) {
                  await fetch(`${CF}/__up?r=${rnd()}`, { method: 'POST', body: blob, mode: 'no-cors', cache: 'no-store', signal: sig, credentials: 'omit', referrerPolicy: 'no-referrer' });
                  meter.add(piece);
                }
                if (!firstDone && !sig.aborted) firstDone = meter.snap();
              } catch (e) {
                if (!sig.aborted) errs.push(e);
              }
            };
          }
          await Promise.all(Array.from({ length: o.streams }, worker));
          clearTimeout(tmo);
          clearInterval(tick);
          stopProbe();
          const wasCut = sub.signal.aborted;
          sub.abort();
          o.onTick(meter.tick(), 1);
          if (!meter.total) {
            if (signal.aborted) return null;
            throw new Error(
              kind === 'down'
                ? '下載測試失敗' + (errs[0] ? '：' + errs[0].message : '') + (o.custom ? '（該網址可能沒有開放 CORS，請換一個有開放跨來源的網址）' : '（測速伺服器可能被網路／防火牆攔截）')
                : '上傳測試失敗' + (errs[0] ? '：' + errs[0].message : '')
            );
          }
          const end = firstDone && firstDone.t >= 0.8 ? firstDone : meter.snap();
          const avg = (end.b * 8) / 1e6 / Math.max(end.t, 0.05);
          const peakV = Math.max(meter.peak, avg, ...meter.series.map(x => x[1]));
          return { avg, peak: peakV, bytes: meter.total, sec: meter.snap().t, series: meter.series, loaded, partial: wasCut && !firstDone, compat };
        }

        /* ---------- 介面更新 ---------- */
        let gMax = 100;
        const ARC = Math.PI * 80;
        function resetGauge() {
          gMax = 100;
          setGauge(0, true);
          $('gNum').textContent = '—';
        }
        function setGauge(v, reset) {
          if (!reset && v > gMax * 0.92) {
            gMax = niceMax(v * 1.5);
          }
          const frac = Math.min(1, v / gMax);
          $('gArc').setAttribute('stroke-dasharray', `${(ARC * frac).toFixed(1)} ${ARC.toFixed(1)}`);
          $('gNum').textContent = reset ? '0' : fmtSpeed(v);
          $('gUnit').textContent = unitLabel();
          $('gMax').textContent = fmtSpeed(gMax).replace(/\.0+$/, '');
        }
        const live = { series: [], tBase: 0 };
        function drawLive(extra) {
          drawChart($('liveChart'), {
            series: [{ data: live.series, color: '--pri', fill: true }],
            xMax: Math.max(5, live.series.length ? live.series[live.series.length - 1][0] : 5),
            yFmt: v => fmtSpeed(v),
            xLabel: x => x.toFixed(0) + ' 秒',
          });
        }
        let lastResult = null;
        function level(v, good, ok) {
          return v >= good ? 'ok' : v >= ok ? 'mid' : 'bad';
        }
        function bloatGrade(inc) {
          if (inc == null) return null;
          return inc < 30 ? ['優', 'ok'] : inc < 60 ? ['良', 'ok'] : inc < 200 ? ['普通', 'mid'] : ['差', 'bad'];
        }
        function renderResults(r) {
          const c = [];
          if (r.ping) {
            c.push(kv('延遲（中位數）', fmtMs(r.ping.med), `最低 ${fmtMs(r.ping.min)}`, 'big'));
            c.push(kv('抖動', fmtMs(r.ping.jit), '相鄰封包延遲差平均'));
            c.push(kv('封包遺失', r.ping.loss.toFixed(1) + ' %', `取樣 ${r.ping.total} 次`));
          }
          if (r.down) c.push(kv('下載速度', `${fmtSpeed(r.down.avg)} <small style="display:inline">${unitLabel()}</small>`, `峰值 ${fmtSpeed(r.down.peak)} · 共 ${(r.down.bytes / 1e6).toFixed(1)} MB / ${r.down.sec.toFixed(1)} 秒${r.down.compat ? ' · 相容模式（無 CORS，以完成時間估算，略偏低）' : ''}${r.down.partial ? ' · 未傳完（達最長時間或已停止）' : ''}`, 'big'));
          if (r.up) c.push(kv('上傳速度', `${fmtSpeed(r.up.avg)} <small style="display:inline">${unitLabel()}</small>`, `峰值 ${fmtSpeed(r.up.peak)} · 共 ${(r.up.bytes / 1e6).toFixed(1)} MB / ${r.up.sec.toFixed(1)} 秒${r.up.partial ? ' · 未傳完（達最長時間或已停止）' : ''}`, 'big'));
          const bl = (lbl, arr) => {
            if (!arr || !arr.length) return;
            const m = median(arr),
              inc = r.ping ? m - r.ping.med : null,
              g = bloatGrade(inc);
            c.push(kv(lbl, fmtMs(m), inc != null ? `比閒置多 ${inc.toFixed(0)} ms ${g ? `<span class="pill ${g[1]}">${g[0]}</span>` : ''}` : ''));
          };
          bl('下載時延遲', r.down && r.down.loaded);
          bl('上傳時延遲', r.up && r.up.loaded);
          $('results').innerHTML = c.join('') || '<p class="hint" style="margin:0">尚無結果</p>';
          renderVerdict(r);
        }
        function renderVerdict(r) {
          if (!r.down && !r.up && !r.ping) {
            $('verdict').innerHTML = '';
            return;
          }
          const d = r.down ? r.down.avg : null,
            u = r.up ? r.up.avg : null,
            p = r.ping ? r.ping.med : null,
            j = r.ping ? r.ping.jit : null,
            loss = r.ping ? r.ping.loss : null;
          const bloat = r.down && r.down.loaded && r.ping ? median(r.down.loaded) - r.ping.med : null;
          const L = (...xs) => (xs.includes('bad') ? 'bad' : xs.includes('mid') ? 'mid' : xs.includes('?') && xs.every(x => x === '?') ? '?' : 'ok');
          const rows = [
            ['網頁瀏覽、社群', '需下載 ≥ 3 Mbps、延遲 < 150 ms', L(d != null ? level(d, 3, 1) : '?', p != null ? (p < 150 ? 'ok' : p < 300 ? 'mid' : 'bad') : '?')],
            ['1080p 影音串流', '需下載 ≥ 8 Mbps', L(d != null ? level(d, 8, 4) : '?')],
            ['4K 影音串流', '需下載 ≥ 25 Mbps', L(d != null ? level(d, 25, 15) : '?')],
            ['視訊會議（Teams／Meet／Zoom）', '需下載 ≥ 5、上傳 ≥ 3 Mbps、延遲 < 150 ms、抖動 < 30 ms', L(d != null ? level(d, 5, 2) : '?', u != null ? level(u, 3, 1.5) : '?', p != null ? (p < 150 ? 'ok' : p < 300 ? 'mid' : 'bad') : '?', j != null ? (j < 30 ? 'ok' : j < 60 ? 'mid' : 'bad') : '?')],
            ['線上遊戲', '需延遲 < 60 ms、抖動 < 20 ms、遺失 < 1 %', L(p != null ? (p < 60 ? 'ok' : p < 120 ? 'mid' : 'bad') : '?', j != null ? (j < 20 ? 'ok' : j < 40 ? 'mid' : 'bad') : '?', loss != null ? (loss < 1 ? 'ok' : loss < 3 ? 'mid' : 'bad') : '?', bloat != null ? (bloat < 100 ? 'ok' : bloat < 250 ? 'mid' : 'bad') : '?')],
            ['雲端備份、傳大檔', '需上傳 ≥ 20 Mbps', L(u != null ? level(u, 20, 8) : '?')],
          ].filter(x => x[2] !== '?');
          const lab = { ok: '適合', mid: '勉強', bad: '不建議' };
          $('verdict').innerHTML =
            '<b style="font-size:13px;color:var(--mut);font-weight:500">用途適合度（依本次結果概估）</b>' +
            rows.map(x => `<div class="use"><div>${x[0]}<small>${x[1]}</small></div><span class="pill ${x[2]}">${lab[x[2]]}</span></div>`).join('');
        }
        function resultText(r) {
          const t = [`網路測速 ${new Date().toLocaleString('zh-TW', { hour12: false })}`];
          if (net.ip) t.push(`IP：${net.ip}　${[net.city, net.country].filter(Boolean).join(' ')}　${net.isp || ''}`.trim());
          if (r.ping) t.push(`延遲：${fmtMs(r.ping.med)}　抖動：${fmtMs(r.ping.jit)}　遺失：${r.ping.loss.toFixed(1)}%`);
          if (r.down) t.push(`下載：${fmtSpeed(r.down.avg)} ${unitLabel()}（峰值 ${fmtSpeed(r.down.peak)}）`);
          if (r.up) t.push(`上傳：${fmtSpeed(r.up.avg)} ${unitLabel()}（峰值 ${fmtSpeed(r.up.peak)}）`);
          if (r.down && r.down.loaded && r.down.loaded.length) t.push(`下載時延遲：${fmtMs(median(r.down.loaded))}`);
          return t.join('\n');
        }
        $('copy').onclick = () => {
          if (!lastResult) return;
          Tools.copy(resultText(lastResult)).then(
            () => {
              $('msg').textContent = '已複製到剪貼簿';
            },
            () => {
              $('msg').textContent = '瀏覽器不允許複製';
            }
          );
        };
        function setBusy(b) {
          state.running = b;
          $('go').disabled = b;
          $('stop').disabled = !b;
          ['dlSize', 'ulSize', 'streams', 'maxSec', 'oLat', 'oDl', 'oUl', 'oLoad', 'customUrl'].forEach(id => ($(id).disabled = b));
          document.querySelectorAll('.presets button').forEach(x => (x.disabled = b));
        }

        $('go').onclick = async () => {
          if (state.running) return;
          if (!$('oLat').checked && !$('oDl').checked && !$('oUl').checked) {
            $('msg').textContent = '請至少勾選一個測試項目';
            return;
          }
          const custom = $('customUrl').value.trim();
          if (custom && !/^https:\/\//i.test(custom)) {
            $('msg').textContent = '自訂下載網址必須以 https:// 開頭';
            return;
          }
          const ctl = new AbortController();
          state.ctl = ctl;
          setBusy(true);
          $('msg').textContent = '';
          $('copy').disabled = true;
          const res = {};
          lastResult = res;
          $('results').innerHTML = '';
          $('verdict').innerHTML = '';
          resetGauge();
          live.series = [];
          drawLive();
          const maxMs = +$('maxSec').value * 1000,
            streams = +$('streams').value,
            load = $('oLoad').checked;
          const setPhase = (txt, p) => {
            $('phase').textContent = txt;
            $('progTxt').textContent = txt;
            if (p != null) $('prog').style.width = (p * 100).toFixed(0) + '%';
          };
          try {
            if ($('oLat').checked) {
              setPhase('測量延遲中…', 0);
              res.ping = await runLatency(20, (i, n, t) => {
                setPhase(`測量延遲中… ${i}/${n}　${t == null ? '逾時' : fmtMs(t)}`, i / n);
                $('gNum').textContent = t == null ? '—' : t.toFixed(0);
                $('gUnit').textContent = 'ms';
              });
              renderResults(res);
              $('gUnit').textContent = unitLabel();
            }
            for (const kind of ['down', 'up']) {
              if (ctl.signal.aborted) break;
              if (!$(kind === 'down' ? 'oDl' : 'oUl').checked) continue;
              const bytes = +$(kind === 'down' ? 'dlSize' : 'ulSize').value * 1e6;
              resetGauge();
              live.series = [];
              const name = kind === 'down' ? '下載' : '上傳';
              setPhase(`${name}測試中…`, 0);
              const r = await runTransfer(kind, {
                streams,
                bytes,
                maxMs,
                load,
                custom: kind === 'down' ? custom : '',
                onTick: (s, frac) => {
                  live.series.push([s.t, s.v]);
                  setGauge(s.v);
                  drawLive();
                  setPhase(`${name}測試中… ${fmtSpeed(s.v)} ${unitLabel()}　已測 ${s.t.toFixed(1)} 秒`, frac);
                },
              });
              if (r) res[kind] = r;
              renderResults(res);
            }
            if (ctl.signal.aborted) {
              setPhase('已停止', null);
              $('msg').textContent = '已停止，以下為已完成部分';
            } else {
              setPhase('測試完成', 1);
              setGauge(res.down ? res.down.avg : res.up ? res.up.avg : 0);
            }
            if (res.down || res.up || res.ping) {
              $('copy').disabled = false;
              saveHistory(res, { dl: +$('dlSize').value, ul: +$('ulSize').value, st: streams, custom: !!custom });
              if (res.down) {
                lastDown = res.down.avg;
                updateEstimate();
              }
            }
          } catch (e) {
            setPhase('測試失敗', null);
            $('msg').textContent = e.message || String(e);
          } finally {
            setBusy(false);
            state.ctl = null;
            $('prog').style.width = ctl.signal.aborted ? $('prog').style.width : '100%';
          }
        };
        $('stop').onclick = () => state.ctl && state.ctl.abort();

        /* ---------- 歷史紀錄 ---------- */
        const HKEY = 'speed-history';
        function saveHistory(r, cfg) {
          const h = LS.get(HKEY, []);
          h.unshift({
            ts: Date.now(),
            down: r.down ? +r.down.avg.toFixed(2) : null,
            up: r.up ? +r.up.avg.toFixed(2) : null,
            ping: r.ping ? +r.ping.med.toFixed(1) : null,
            jit: r.ping && r.ping.jit != null ? +r.ping.jit.toFixed(1) : null,
            ldd: r.down && r.down.loaded && r.down.loaded.length ? +median(r.down.loaded).toFixed(0) : null,
            cfg: `${cfg.custom ? '自訂' : cfg.dl + 'MB'}↓ ${cfg.ul}MB↑ ×${cfg.st}`,
            net: [net.isp, net.city].filter(Boolean).join(' · '),
          });
          LS.set(HKEY, h.slice(0, 200));
          renderHist();
        }
        function renderHist() {
          const h = LS.get(HKEY, []);
          $('histBody').innerHTML =
            h
              .map(
                x =>
                  `<tr><td class="l">${new Date(x.ts).toLocaleString('zh-TW', { hour12: false })}</td><td>${fmtSpeed(x.down)}</td><td>${fmtSpeed(x.up)}</td><td>${x.ping == null ? '—' : x.ping + ' ms'}</td><td>${x.jit == null ? '—' : x.jit + ' ms'}</td><td>${x.ldd == null ? '—' : x.ldd + ' ms'}</td><td class="l">${esc(x.cfg || '')}</td><td class="l">${esc(x.net || '')}</td></tr>`
              )
              .join('') || '<tr><td class="l" colspan="8" style="color:var(--mut)">尚無紀錄，完成一次測速後會自動儲存</td></tr>';
          $('histLegend').textContent = `速度單位：${unitLabel()}　· 圖表：藍＝下載、橘＝上傳（由舊到新）`;
          const rev = [...h].reverse();
          const d = rev.map((x, i) => [i, x.down == null ? 0 : x.down]),
            u = rev.map((x, i) => [i, x.up == null ? 0 : x.up]);
          drawChart($('histChart'), {
            series: [
              { data: d, color: '--pri', dots: true },
              { data: u, color: '--hist2', dots: true },
            ],
            xMax: Math.max(1, rev.length - 1),
            yFmt: v => fmtSpeed(v),
            xLabel: x => '#' + (Math.round(x) + 1),
          });
        }
        document.documentElement.style.setProperty('--hist2', '#d08770');
        $('histClr').onclick = () => {
          if (confirm('確定清除全部歷史紀錄？')) {
            LS.set(HKEY, []);
            renderHist();
          }
        };
        $('histCsv').onclick = () => {
          const h = LS.get(HKEY, []);
          const rows = [['時間', '下載Mbps', '上傳Mbps', '延遲ms', '抖動ms', '下載時延遲ms', '設定', '網路']].concat(
            h.map(x => [new Date(x.ts).toLocaleString('zh-TW', { hour12: false }), x.down, x.up, x.ping, x.jit, x.ldd, x.cfg, x.net].map(v => (v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"')))
          );
          const blob = new Blob(['\ufeff' + rows.map(r => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
          Tools.download(blob, 'speedtest-history.csv');
        };

        /* ---------- 網站連線測試 ---------- */
        const T = (name, url, tw, alt) => ({ name, url, tw: !!tw, alt: alt || [] });
        const GROUPS = [
          ['搜尋與入口', [T('Google', 'https://www.google.com/generate_204'), T('Bing', 'https://www.bing.com/favicon.ico'), T('Yahoo 奇摩', 'https://tw.yahoo.com/favicon.ico', 1), T('Wikipedia', 'https://www.wikipedia.org/static/favicon/wikipedia.ico')]],
          ['社群與通訊', [T('Facebook', 'https://www.facebook.com/favicon.ico', 0, ['https://connect.facebook.net/en_US/sdk.js']), T('Instagram', 'https://www.instagram.com/favicon.ico'), T('X（Twitter）', 'https://x.com/favicon.ico', 0, ['https://platform.twitter.com/widgets.js']), T('LINE', 'https://line.me/favicon.ico', 1), T('Discord', 'https://discord.com/favicon.ico'), T('Telegram', 'https://telegram.org/favicon.ico')]],
          ['影音串流', [T('YouTube', 'https://www.youtube.com/generate_204'), T('Netflix', 'https://www.netflix.com/favicon.ico'), T('Spotify', 'https://open.spotify.com/favicon.ico'), T('Twitch', 'https://www.twitch.tv/favicon.ico')]],
          ['雲端與工作', [T('Microsoft', 'https://www.microsoft.com/favicon.ico'), T('Apple', 'https://www.apple.com/favicon.ico'), T('Amazon', 'https://www.amazon.com/favicon.ico'), T('GitHub', 'https://github.com/favicon.ico'), T('Zoom', 'https://zoom.us/favicon.ico'), T('Dropbox', 'https://www.dropbox.com/favicon.ico')]],
          ['CDN 與 DNS', [T('Cloudflare', 'https://www.cloudflare.com/cdn-cgi/trace'), T('Cloudflare 測速', CF + '/__down?bytes=0'), T('Cloudflare DNS 1.1.1.1', 'https://1.1.1.1/cdn-cgi/trace'), T('Google DNS', 'https://dns.google/resolve?name=example.com'), T('jsDelivr', 'https://cdn.jsdelivr.net/favicon.ico')]],
          ['台灣常用', [T('中華電信 HiNet', 'https://www.hinet.net/favicon.ico', 1), T('PChome', 'https://www.pchome.com.tw/favicon.ico', 1), T('momo 購物', 'https://www.momoshop.com.tw/favicon.ico', 1), T('蝦皮購物', 'https://shopee.tw/favicon.ico', 1), T('Dcard', 'https://www.dcard.tw/favicon.ico', 1), T('PTT', 'https://www.ptt.cc/favicon.ico', 1)]],
        ];
        const hostOf = u => {
          try {
            return new URL(u).hostname;
          } catch (e) {
            return u;
          }
        };
        let custom = LS.get('speed-custom', []); // [{name,url}]
        let picked = new Set(LS.get('speed-picked', ['Google', 'YouTube', 'Facebook', 'Cloudflare 測速', 'Microsoft', 'Apple', 'Amazon', 'GitHub', 'Netflix', 'LINE']));
        const allTargets = () => GROUPS.flatMap(g => g[1]).concat(custom.map(c => T(c.name, c.url)));
        function renderTargets() {
          const groups = GROUPS.map(g => [g[0], g[1]]);
          if (custom.length) groups.push(['自訂', custom.map(c => T(c.name, c.url))]);
          $('targets').innerHTML = groups
            .map(
              ([gn, items]) =>
                `<div class="grp"><b>${esc(gn)}</b><div class="chips">${items
                  .map(
                    t =>
                      `<label title="${esc(hostOf(t.url))}"><input type="checkbox" data-n="${esc(t.name)}" ${picked.has(t.name) ? 'checked' : ''}>${esc(t.name)}${gn === '自訂' ? `<span class="x" data-del="${esc(t.name)}" title="移除">✕</span>` : ''}</label>`
                  )
                  .join('')}</div></div>`
            )
            .join('');
          $('monTarget').innerHTML = allTargets()
            .map(t => `<option value="${esc(t.name)}">${esc(t.name)}</option>`)
            .join('');
          const mt = LS.get('speed-montarget', 'Google');
          if (allTargets().some(t => t.name === mt)) $('monTarget').value = mt;
        }
        $('targets').addEventListener('change', e => {
          const n = e.target.dataset.n;
          if (n == null) return;
          e.target.checked ? picked.add(n) : picked.delete(n);
          LS.set('speed-picked', [...picked]);
        });
        $('targets').addEventListener('click', e => {
          const d = e.target.dataset.del;
          if (d == null) return;
          e.preventDefault();
          custom = custom.filter(c => c.name !== d);
          picked.delete(d);
          LS.set('speed-custom', custom);
          LS.set('speed-picked', [...picked]);
          renderTargets();
        });
        const setAll = fn => {
          picked = new Set(allTargets().filter(fn).map(t => t.name));
          LS.set('speed-picked', [...picked]);
          renderTargets();
        };
        $('selAll').onclick = () => setAll(() => true);
        $('selNone').onclick = () => setAll(() => false);
        $('selTW').onclick = () => setAll(t => t.tw);
        $('addBtn').onclick = () => {
          let v = $('addUrl').value.trim();
          if (!v) return;
          if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
          let u;
          try {
            u = new URL(v);
          } catch (e) {
            $('siteMsg').textContent = '網址格式不正確';
            return;
          }
          if (u.protocol !== 'https:') {
            $('siteMsg').textContent = '僅支援 https 網站（http 會被瀏覽器的混合內容規則擋下）';
            return;
          }
          const name = u.hostname.replace(/^www\./, '');
          if (allTargets().some(t => t.name === name)) {
            $('siteMsg').textContent = '已有同名項目';
            return;
          }
          custom.push({ name, url: u.href });
          picked.add(name);
          LS.set('speed-custom', custom);
          LS.set('speed-picked', [...picked]);
          $('addUrl').value = '';
          $('siteMsg').textContent = '';
          renderTargets();
        };
        $('addUrl').addEventListener('keydown', e => e.key === 'Enter' && $('addBtn').click());

        async function probe(url, signal, timeout = 4000, head = false) {
          const c = new AbortController(),
            to = setTimeout(() => c.abort(), timeout);
          const onAbort = () => c.abort();
          if (signal) signal.addEventListener('abort', onAbort, { once: true });
          const u = url + (url.includes('?') ? '&' : '?') + '_=' + rnd();
          const t0 = performance.now();
          try {
            await fetch(u, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal });
            const dt = performance.now() - t0;
            if (head) c.abort(); // 只要回應標頭就好，立刻中止避免整頁下載（未讀的 body 也會卡住連線）
            return dt;
          } catch (e) {
            return null;
          } finally {
            clearTimeout(to);
            if (signal) signal.removeEventListener('abort', onAbort);
          }
        }
        /* 有些網站（如 Facebook、X）會在 favicon 等資源加 Cross-Origin-Resource-Policy，
           其他網頁用 no-cors 載入會被瀏覽器直接擋下，看起來就像「失敗」。
           所以依序嘗試：原網址 → 備用網址 → /robots.txt → 首頁，記住第一個成功的。 */
        const urlPick = new Map();
        async function pickUrl(t, signal) {
          if (urlPick.has(t.name)) return urlPick.get(t.name);
          const cands = [[t.url, false]],
            seen = new Set([t.url]);
          let origin = '';
          try {
            origin = new URL(t.url).origin;
          } catch (e) {}
          [...(t.alt || []), origin && origin + '/robots.txt', origin && origin + '/'].forEach(u => {
            if (u && !seen.has(u)) {
              seen.add(u);
              cands.push([u, true]);
            }
          });
          for (const [u, head] of cands) {
            if (signal && signal.aborted) break;
            const v = await probe(u, signal, 6000, head);
            if (v != null) {
              const r = { url: u, head };
              urlPick.set(t.name, r);
              return r;
            }
          }
          return { url: t.url, head: false };
        }
        async function resolveIp(host) {
          const ips = new Set();
          const tryOne = async url => {
            const j = await getJson(url, 4000);
            (j.Answer || []).forEach(a => a.type === 1 && ips.add(a.data));
          };
          try {
            await tryOne(`https://dns.google/resolve?name=${encodeURIComponent(host)}&type=A`);
          } catch (e) {}
          if (!ips.size) {
            try {
              const c = new AbortController(),
                t = setTimeout(() => c.abort(), 4000);
              const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: 'application/dns-json' }, signal: c.signal, credentials: 'omit' });
              clearTimeout(t);
              const j = await r.json();
              (j.Answer || []).forEach(a => a.type === 1 && ips.add(a.data));
            } catch (e) {}
          }
          return [...ips];
        }
        const siteState = { ctl: null, running: false };
        $('siteGo').onclick = async () => {
          if (siteState.running) return;
          const list = allTargets().filter(t => picked.has(t.name));
          if (!list.length) {
            $('siteMsg').textContent = '請至少選一個網站';
            return;
          }
          const n = +$('nSamples').value,
            dns = $('doDns').checked,
            ctl = new AbortController();
          siteState.ctl = ctl;
          siteState.running = true;
          $('siteGo').disabled = true;
          $('siteStop').disabled = false;
          $('siteMsg').textContent = '';
          const rows = list.map(t => ({ t, xs: [], lost: 0, ips: null, done: false }));
          const render = () => {
            const mx = Math.max(1, ...rows.map(r => (r.xs.length ? mean(r.xs) : 0)));
            $('siteBody').innerHTML = rows
              .map(r => {
                const a = r.xs.length ? mean(r.xs) : null;
                const tot = r.xs.length + r.lost;
                const lossPct = tot ? (r.lost / tot) * 100 : 0;
                const ipTxt = r.ips == null ? (dns ? '解析中…' : '—') : r.ips.length ? r.ips.slice(0, 3).map(esc).join('<br>') : '—';
                return `<tr><td class="l">${esc(r.t.name)}<br><small style="color:var(--mut)">${esc(hostOf(r.t.url))}${r.pk && r.pk.url !== r.t.url ? '（改用備用網址）' : ''}</small></td><td class="l" style="white-space:normal;font-size:12px">${ipTxt}</td><td>${fmtMs(r.xs.length ? Math.min(...r.xs) : null)}</td><td><b>${fmtMs(a)}</b></td><td>${fmtMs(r.xs.length ? Math.max(...r.xs) : null)}</td><td>${fmtMs(jitterOf(r.xs))}</td><td>${tot ? lossPct.toFixed(0) + ' %' : '—'}${r.done && !r.xs.length ? ' <span class="pill bad">失敗</span>' : ''}</td><td class="l"><span class="mini"><i style="width:${a ? Math.max(4, (a / mx) * 100) : 0}%"></i></span></td></tr>`;
              })
              .join('');
          };
          render();
          let idx = 0,
            finished = 0;
          const worker = async () => {
            while (idx < rows.length && !ctl.signal.aborted) {
              const r = rows[idx++];
              if (dns) resolveIp(hostOf(r.t.url)).then(ips => ((r.ips = ips), render()));
              const pk = await pickUrl(r.t, ctl.signal);
              r.pk = pk;
              await probe(pk.url, ctl.signal, 4000, pk.head); // 暖機：建立連線，不計入
              for (let i = 0; i < n && !ctl.signal.aborted; i++) {
                const v = await probe(pk.url, ctl.signal, 4000, pk.head);
                v == null ? r.lost++ : r.xs.push(v);
                render();
                await sleep(80);
              }
              r.done = true;
              finished++;
              $('siteMsg').textContent = `完成 ${finished}/${rows.length}`;
              render();
            }
          };
          await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker));
          rows.sort((x, y) => (x.xs.length ? mean(x.xs) : 1e9) - (y.xs.length ? mean(y.xs) : 1e9));
          render();
          $('siteMsg').textContent = ctl.signal.aborted
            ? '已停止'
            : `測試完成（已依平均延遲由快到慢排序）` + (rows.some(r => !r.xs.length) ? '。標示「失敗」者：可能是網路／DNS 被封鎖，或該網站禁止被其他網頁探測（瀏覽器端分不出這兩種，可按 F12 → Network 查看）' : '');
          siteState.running = false;
          $('siteGo').disabled = false;
          $('siteStop').disabled = true;
        };
        $('siteStop').onclick = () => siteState.ctl && siteState.ctl.abort();

        /* ---------- 延遲監測 ---------- */
        const mon = { ctl: null, data: [], lost: 0, n: 0 };
        function renderMon() {
          const xs = mon.data.map(p => p[1]).filter(v => v != null);
          const last = mon.data.length ? mon.data[mon.data.length - 1][1] : null;
          const shown = mon.data.filter(p => p[1] != null);
          drawChart($('monChart'), {
            series: [{ data: shown, color: '--pri', fill: true }],
            xMax: Math.max(10, mon.data.length ? mon.data[mon.data.length - 1][0] : 10),
            yFmt: v => Math.round(v) + ' ms',
            xLabel: x => Math.round(x) + ' 秒',
          });
          $('monStats').innerHTML = mon.n
            ? kv('目前', fmtMs(last), last == null ? '逾時' : '', 'big') +
              kv('平均', fmtMs(mean(xs))) +
              kv('最低／最高', `${fmtMs(xs.length ? Math.min(...xs) : null)} / ${fmtMs(xs.length ? Math.max(...xs) : null)}`) +
              kv('抖動', fmtMs(jitterOf(xs))) +
              kv('遺失率', ((mon.lost / mon.n) * 100).toFixed(1) + ' %', `${mon.lost} / ${mon.n} 次`)
            : '';
        }
        $('monGo').onclick = async () => {
          if (mon.ctl) return;
          const name = $('monTarget').value,
            gap = +$('monGap').value,
            t = allTargets().find(x => x.name === name);
          if (!t) return;
          LS.set('speed-montarget', name);
          mon.ctl = new AbortController();
          $('monGo').disabled = true;
          $('monStop').disabled = false;
          $('monTarget').disabled = true;
          const t0 = performance.now();
          const ctl = mon.ctl;
          const pk = await pickUrl(t, ctl.signal);
          await probe(pk.url, ctl.signal, 4000, pk.head);
          while (!ctl.signal.aborted) {
            const v = await probe(pk.url, ctl.signal, 4000, pk.head);
            if (ctl.signal.aborted) break;
            mon.n++;
            if (v == null) mon.lost++;
            mon.data.push([(performance.now() - t0) / 1000, v]);
            if (mon.data.length > 300) mon.data.shift();
            renderMon();
            await sleep(gap);
          }
        };
        $('monStop').onclick = () => {
          if (mon.ctl) mon.ctl.abort();
          mon.ctl = null;
          $('monGo').disabled = false;
          $('monStop').disabled = true;
          $('monTarget').disabled = false;
        };
        $('monClr').onclick = () => {
          mon.data = [];
          mon.lost = 0;
          mon.n = 0;
          renderMon();
        };

        /* ---------- 啟動 ---------- */
        renderTargets();
        renderHist();
        renderMon();
        drawLive();
        resetGauge();
        $('gNum').textContent = '—';
        loadInfo();
      })();
