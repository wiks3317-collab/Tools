const NS = {
        w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
        a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
        s: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      };
      const EXT = ['docx', 'xlsx', 'pptx'];
      let files = [],
        outs = [];

      const fmt = n => Tools.fmt.size(n);
      const extOf = f => f.name.split('.').pop().toLowerCase();
      const child = (p, ns, n) => [...p.children].find(c => c.localName === n && c.namespaceURI === ns);
      const insBefore = (p, e, names) => {
        const r = [...p.children].find(c => names.includes(c.localName));
        r ? p.insertBefore(e, r) : p.appendChild(e);
      };
      const getOpt = () => ({
        lat: $('lat').value.trim(),
        ea: $('ea').value.trim(),
        mode: document.querySelector('input[name=m]:checked').value,
        n: parseFloat($('n').value) || 12,
        k: parseFloat($('k').value) || 1,
      });
      // 回傳新的字體大小（pt，最小單位 0.5）
      const pt = (v, o) => (o.mode === 'fixed' ? o.n : Math.max(1, Math.round(v * o.k * 2) / 2));

      // 主題字型（Word／Excel／PowerPoint 共用）
      function theme(doc, o) {
        const A = NS.a;
        for (const t of ['majorFont', 'minorFont']) {
          const m = doc.getElementsByTagNameNS(A, t)[0];
          if (!m) continue;
          const L = child(m, A, 'latin'),
            E = child(m, A, 'ea');
          if (o.lat && L) L.setAttribute('typeface', o.lat);
          if (o.ea) {
            if (E) E.setAttribute('typeface', o.ea);
            [...m.children].filter(c => c.localName === 'font').forEach(c => c.remove());
          }
        }
      }

      // Word：每個 w:rPr 補上／改寫 w:rFonts 與 w:sz、w:szCs
      function word(doc, o, isStyles) {
        const W = NS.w,
          AFTER = ['szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];
        if (o.mode !== 'keep' && isStyles) {
          const dd = doc.getElementsByTagNameNS(W, 'rPrDefault')[0],
            r = dd && dd.getElementsByTagNameNS(W, 'rPr')[0];
          if (r)
            for (const n of ['sz', 'szCs'])
              if (!child(r, W, n)) {
                const e = doc.createElementNS(W, 'w:' + n);
                e.setAttributeNS(W, 'w:val', '20');
                insBefore(r, e, n === 'sz' ? AFTER : AFTER.slice(1));
              }
        }
        for (const r of [...doc.getElementsByTagNameNS(W, 'rPr')]) {
          if (o.lat || o.ea) {
            let f = child(r, W, 'rFonts');
            if (!f) {
              f = doc.createElementNS(W, 'w:rFonts');
              const st = child(r, W, 'rStyle');
              st ? st.after(f) : r.prepend(f);
            }
            if (o.lat) {
              for (const a of ['asciiTheme', 'hAnsiTheme', 'cstheme']) f.removeAttributeNS(W, a);
              for (const a of ['ascii', 'hAnsi', 'cs']) f.setAttributeNS(W, 'w:' + a, o.lat);
            }
            if (o.ea) {
              f.removeAttributeNS(W, 'eastAsiaTheme');
              f.setAttributeNS(W, 'w:eastAsia', o.ea);
            }
          }
          if (o.mode !== 'keep')
            for (const n of ['sz', 'szCs']) {
              const e = child(r, W, n),
                v = e && parseFloat(e.getAttributeNS(W, 'val'));
              if (v) e.setAttributeNS(W, 'w:val', Math.round(pt(v / 2, o) * 2));
            }
        }
      }

      // Excel：樣式表的 <font>，以及共用字串／註解裡的 <rPr>
      function xl(doc, o, rich) {
        const S = NS.s,
          nm = o.ea || o.lat;
        for (const f of [...doc.getElementsByTagNameNS(S, rich ? 'rPr' : 'font')]) {
          if (nm) {
            const n = child(f, S, rich ? 'rFont' : 'name');
            if (n) n.setAttribute('val', nm);
            const sc = child(f, S, 'scheme');
            if (sc) sc.remove();
          }
          if (o.mode !== 'keep') {
            const z = child(f, S, 'sz'),
              v = z && parseFloat(z.getAttribute('val'));
            if (v) z.setAttribute('val', pt(v, o));
          }
        }
      }

      // PowerPoint／圖表：DrawingML 的 a:rPr、a:defRPr、a:endParaRPr
      function dml(doc, o) {
        const A = NS.a,
          rm = [...(o.lat ? ['latin', 'cs'] : []), ...(o.ea ? ['ea'] : [])];
        for (const tag of ['rPr', 'defRPr', 'endParaRPr'])
          for (const r of [...doc.getElementsByTagNameNS(A, tag)]) {
            if (rm.length) {
              rm.forEach(n => {
                const e = child(r, A, n);
                if (e) e.remove();
              });
              const pre = r.prefix ? r.prefix + ':' : '',
                mk = (n, v) => {
                  const e = doc.createElementNS(A, pre + n);
                  e.setAttribute('typeface', v);
                  return e;
                },
                l = [];
              if (o.lat) l.push(mk('latin', o.lat));
              if (o.ea) l.push(mk('ea', o.ea));
              if (o.lat) l.push(mk('cs', o.lat));
              l.forEach(e => insBefore(r, e, ['sym', 'hlinkClick', 'hlinkMouseOver', 'rtl', 'extLst']));
            }
            if (o.mode === 'fixed') r.setAttribute('sz', Math.round(o.n * 2) * 50);
            else if (o.mode === 'scale' && r.getAttribute('sz'))
              r.setAttribute('sz', Math.max(100, Math.round(pt(r.getAttribute('sz') / 100, o) * 2) * 50));
          }
      }

      const RX = {
        docx: /^word\/(document|styles|numbering|footnotes|endnotes|comments)\.xml$|^word\/(header|footer)\d*\.xml$/,
        pptx: /^ppt\/(slides|slideLayouts|slideMasters|notesSlides|notesMasters|handoutMasters|charts|diagrams)\/[^/]+\.xml$|^ppt\/presentation\.xml$/,
      };
      function pick(ext, p) {
        if (/theme\/theme\d+\.xml$/.test(p)) return theme;
        if (ext !== 'pptx' && /\/(charts|drawings)\/[^/]+\.xml$/.test(p)) return dml;
        if (ext === 'docx' && RX.docx.test(p)) return (d, o) => word(d, o, p.endsWith('styles.xml'));
        if (ext === 'xlsx') {
          if (p === 'xl/styles.xml') return (d, o) => xl(d, o, false);
          if (/^xl\/(sharedStrings|comments\d*)\.xml$/.test(p)) return (d, o) => xl(d, o, true);
        }
        if (ext === 'pptx' && RX.pptx.test(p)) return dml;
      }

      let officeWorker = null, officeSeq = 0;
      function run(f, o) {
        return new Promise(async (resolve, reject) => {
          try {
            if (!officeWorker) {
              officeWorker = ToolWorkers.create('workers/office_font_worker.js');
              officeWorker.onmessage = e => {
                const m = e.data || {};
                if (m.type === 'progress') {
                  $('progressText').textContent = m.message || '背景處理中…';
                  return;
                }
                const pending = officePending.get(m.id);
                if (!pending) return;
                officePending.delete(m.id);
                if (m.type === 'done') pending.resolve({ blob: new Blob([m.buffer], { type: 'application/octet-stream' }), name: m.name });
                else pending.reject(new Error(m.message || 'Office 背景處理失敗'));
              };
              officeWorker.onerror = e => {
                const err = new Error(e.message || 'Office Worker 載入失敗');
                for (const v of officePending.values()) v.reject(err);
                officePending.clear(); officeWorker.terminate(); officeWorker = null;
              };
            }
            const id = ++officeSeq;
            officePending.set(id, { resolve, reject });
            const buffer = await f.arrayBuffer();
            officeWorker.postMessage({ id, name: f.name, ext: extOf(f), buffer, options: o }, [buffer]);
          } catch (e) { reject(e); }
        });
      }
      const officePending = new Map();

      // ---- 檔案清單 ----
      function renderFiles() {
        $('fileList').innerHTML = files.map(f => `<div class="file-row">${esc(f.name)}（${fmt(f.size)}）</div>`).join('');
        $('go').disabled = !files.length;
      }
      function addFiles(list) {
        const ok = [...list].filter(f => EXT.includes(extOf(f)));
        const bad = list.length - ok.length;
        ok.forEach(f => {
          if (!files.some(x => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)) files.push(f);
        });
        outs = [];
        $('dl').style.display = 'none';
        $('progressArea').style.display = 'none';
        renderFiles();
        if (bad) $('fileList').insertAdjacentHTML('beforeend', `<div class="file-row err">已略過 ${bad} 個不支援的檔案</div>`);
      }
      $('fin').onchange = e => {
        addFiles(e.target.files);
        e.target.value = '';
      };
      const dz = $('dz');
      dz.onclick = e => {
        if (e.target !== $('fin')) $('fin').click();
      };
      Tools.dropzone(dz, $('fin'));
      $('clr').onclick = () => {
        files = [];
        outs = [];
        $('dl').style.display = 'none';
        $('progressArea').style.display = 'none';
        renderFiles();
      };

      // ---- 處理 ----
      $('go').onclick = async () => {
        const o = getOpt();
        if (!o.lat && !o.ea && o.mode === 'keep') {
          alert('請至少指定一個字型，或選擇修改大小。');
          return;
        }
        $('go').disabled = true;
        $('dl').style.display = 'none';
        outs = [];
        $('progressArea').style.display = 'block';
        const st = files.map(() => ({ c: '', h: '等待中' }));
        const draw = () => {
          $('statusList').innerHTML = files.map((f, i) => `<li class="${st[i].c}">${esc(f.name)}<span class="st"> — ${st[i].h}</span></li>`).join('');
        };
        draw();
        for (let i = 0; i < files.length; i++) {
          st[i].h = '處理中…';
          draw();
          $('progressText').textContent = `處理中（${i + 1} / ${files.length}）`;
          try {
            const r = await run(files[i], o);
            outs.push(r);
            const u = URL.createObjectURL(r.blob);
            st[i] = { c: 'ok', h: `完成<a href="${u}" download="${esc(Tools.stamp(r.name))}">下載</a>` };
          } catch (e) {
            st[i] = { c: 'err', h: esc(e.message) };
          }
          $('bar').style.width = ((i + 1) / files.length) * 100 + '%';
          draw();
        }
        $('progressText').textContent = `完成：成功 ${outs.length} 個，失敗 ${files.length - outs.length} 個`;
        $('go').disabled = false;
        if (outs.length > 1) $('dl').style.display = '';
      };
      $('dl').onclick = async () => {
        const z = new JSZip();
        outs.forEach(r => z.file(r.name, r.blob));
        Tools.download(await z.generateAsync({ type: 'blob' }), '改字型結果.zip');
      };
