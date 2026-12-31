(function () {

      // 資料：[emoji, 英文名, 中文名, 關鍵字, 分類, 可選膚色]
      let CATS = [], D = [], loadErr = '';
      const MODS = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
      let cat = '全部',
        recent = [],
        tone = 0;
      try {
        recent = Tools.store.get('emoji-recent', []);
        tone = +Tools.store.getRaw('emoji-tone') || 0;
      } catch (e) {}
      const show = x => (x[5] ? x[0].replace(/\u{1F3FB}/gu, MODS[tone]) : x[0]);
      let tabs = ['全部', '最近使用'];

      function toast(t) {
        Tools.toast(t, { ms: 1200 });
      }
      async function copy(t) {
        return Tools.copy(t).then(() => true, () => false);
      }
      function render() {
        if (!D.length) {
          $('e_grid').innerHTML = '<div class="empty">' + (loadErr || 'emoji 資料載入中…') + '</div>';
          $('e_count').textContent = loadErr ? '' : '載入中…';
          return;
        }
        const terms = $('e_q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        let list;
        if (cat === '最近使用')
          list = recent
            .map(e => D.find(x => show(x) === e) || [e, '', '', '', 0, 0])
            .map(x =>
              x.h === undefined ? { 0: x[0], 1: x[1], 2: x[2], h: (x[1] + ' ' + x[2] + ' ' + x[0]).toLowerCase(), 5: 0, raw: 1 } : x
            );
        else list = D.filter(x => cat === '全部' || CATS[x[4]] === cat);
        if (terms.length) list = list.filter(x => terms.every(t => x.h.includes(t) || x[0].includes(t)));
        const fr = document.createDocumentFragment();
        list.forEach(x => {
          const b = document.createElement('button');
          b.className = 'e';
          const e = x.raw ? x[0] : show(x);
          b.textContent = e;
          b.title = [x[2], x[1]].filter(Boolean).join(' · ') || e;
          b.onclick = () => pick(e);
          fr.appendChild(b);
        });
        $('e_grid').innerHTML = '';
        if (!list.length)
          $('e_grid').innerHTML =
            '<div class="empty">' + (cat === '最近使用' && !terms.length ? '還沒有最近使用的 emoji' : '找不到符合的 emoji') + '</div>';
        else $('e_grid').appendChild(fr);
        $('e_count').textContent = list.length + ' 個';
        $('e_clrRecent').style.display = cat === '最近使用' && recent.length ? '' : 'none';
        document.querySelectorAll('#e_tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === cat));
      }
      async function pick(e) {
        $('e_mix').value += e;
        recent = [e, ...recent.filter(x => x !== e)].slice(0, 30);
        try {
          Tools.store.set('emoji-recent', recent);
        } catch (_) {}
        toast((await copy(e)) ? '已複製 ' + e : '複製失敗，請從組合區手動複製');
        if (cat === '最近使用') render();
      }
      function buildTabs() {
        tabs = ['全部', '最近使用', ...CATS];
        $('e_tabs').innerHTML = '';
        tabs.forEach(t => {
          const b = document.createElement('button');
          b.textContent = t;
          b.dataset.t = t;
          b.onclick = () => {
            cat = t;
            render();
          };
          $('e_tabs').appendChild(b);
        });
      }
      $('e_tone').value = tone;
      $('e_tone').onchange = () => {
        tone = +$('e_tone').value;
        try {
          Tools.store.setRaw('emoji-tone', tone);
        } catch (e) {}
        render();
      };
      $('e_q').oninput = render;
      $('e_copyAll').onclick = async () => {
        const v = $('e_mix').value;
        if (!v) return toast('組合區是空的');
        toast((await copy(v)) ? '已複製全部' : '複製失敗');
      };
      $('e_undo').onclick = () => {
        const v = $('e_mix').value;
        const a =
          window.Intl && Intl.Segmenter
            ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(v)].map(x => x.segment)
            : [...v];
        a.pop();
        $('e_mix').value = a.join('');
      };
      $('e_clr').onclick = () => {
        $('e_mix').value = '';
      };
      $('e_clrRecent').onclick = () => {
        recent = [];
        try {
          Tools.store.remove('emoji-recent');
        } catch (e) {}
        render();
      };
      render();
      window.__emojiDataPromise || (window.__emojiDataPromise = fetch('data/emoji.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }))
        .then(j => {
          CATS = j.emoji.cats; D = j.emoji.data;
          D.forEach(x => { x.h = (x[1] + ' ' + x[2] + ' ' + x[3]).toLowerCase(); });
          buildTabs(); render();
        })
        .catch(() => { loadErr = 'emoji 資料載入失敗，請確認網路後重新整理頁面。'; render(); });
})();
