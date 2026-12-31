/*PURE-START*/
      function textStats(s) {
        const lines = s === '' ? 0 : s.split(/\r\n|\r|\n/).length;
        return {
          chars: [...s].length,
          noSpace: [...s.replace(/\s/g, '')].length,
          cjk: (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length,
          words: (s.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || []).length,
          lines,
          paras: s.trim() === '' ? 0 : s.trim().split(/\n\s*\n/).length,
        };
      }
      const toHalfWidth = s => s.replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
      const toFullWidth = s => s.replace(/[!-~]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '\u3000');
      const dedupeLines = s => [...new Set(s.split(/\r\n|\r|\n/))].join('\n');
      const sortLines = (s, dir) => s.split(/\r\n|\r|\n/).sort((a, b) => dir * a.localeCompare(b, 'zh-Hant')).join('\n');
      const noBlankLines = s => s.split(/\r\n|\r|\n/).filter(l => l.trim() !== '').join('\n');
      const trimLines = s => s.split(/\r\n|\r|\n/).map(l => l.trim()).join('\n');
      /*PURE-END*/
      const OPENCC = {
        s2t: ['https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/cn2t.js',
              'sha384-9JmxkgxoKE5gP14V/eBemUAwCKh8QSb5IFEJje/JNxxh8cn9hKsIs/q5Ho+mfVau', { from: 'cn', to: 'twp' }],
        t2s: ['https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/t2cn.js',
              'sha384-gR1xgsvr8zXZNq45n4hFrHZ0spXyiQUaxWJAs87khN0iyoH44EzuRkWi0TzlU5Q1', { from: 'tw', to: 'cn' }],
      };
      const converters = {};
      async function convert(kind, text) {
        if (!converters[kind]) {
          const [src, integrity, opt] = OPENCC[kind];
          $('msg').textContent = '載入 OpenCC 字典中…';
          // 兩個 UMD 共用全域 OpenCC，載入後立刻建立 converter 快取（字典已封裝在函式內）
          delete window.OpenCC;
          await Tools.loadScript(src, { integrity });
          if (!window.OpenCC) throw new Error('OpenCC 載入失敗');
          converters[kind] = window.OpenCC.Converter(opt);
        }
        return converters[kind](text);
      }
      function renderStats() {
        const st = textStats($('input').value);
        $('stats').innerHTML =
          `<span>字元 <b>${st.chars}</b></span><span>不含空白 <b>${st.noSpace}</b></span>` +
          `<span>中文字 <b>${st.cjk}</b></span><span>英文單字 <b>${st.words}</b></span>` +
          `<span>行數 <b>${st.lines}</b></span><span>段落 <b>${st.paras}</b></span>`;
      }
      $('input').addEventListener('input', renderStats);
      renderStats();
      document.querySelector('[role="group"]').addEventListener('click', async e => {
        const b = e.target.closest('button[data-op]');
        if (!b) return;
        const text = $('input').value;
        try {
          let out;
          switch (b.dataset.op) {
            case 's2t': case 't2s': out = await convert(b.dataset.op, text); break;
            case 'toHalf': out = toHalfWidth(text); break;
            case 'toFull': out = toFullWidth(text); break;
            case 'dedupe': out = dedupeLines(text); break;
            case 'sortAsc': out = sortLines(text, 1); break;
            case 'sortDesc': out = sortLines(text, -1); break;
            case 'noBlank': out = noBlankLines(text); break;
            case 'trimLines': out = trimLines(text); break;
          }
          $('output').value = out;
          $('msg').textContent = '處理完成。';
        } catch (err) {
          $('msg').textContent = '處理失敗：' + err.message;
        }
      });
      $('copyOut').onclick = async () => {
        try { await Tools.copy($('output').value); Tools.toast('已複製結果'); }
        catch (e) { Tools.toast('複製失敗，請手動選取', { kind: 'warn' }); }
      };
      $('downloadOut').onclick = () => Tools.download($('output').value, '文字處理結果.txt', 'text/plain;charset=utf-8');
      $('useAsInput').onclick = () => { $('input').value = $('output').value; renderStats(); $('input').focus(); };
