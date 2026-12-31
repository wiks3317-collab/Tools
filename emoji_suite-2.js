(function () {

      // 資料：[符號, 中文名, 英文名, 關鍵字, 分類]
      let CATS = [], D = [], loadErr = '';
      let E = [], BYCHAR = new Map();
      function buildIndex() {
        E = D.map(x => ({
          c: x[0], zh: x[1], en: x[2], kw: x[3], ci: x[4],
          h: (x[1] + ' ' + x[2] + ' ' + x[3]).toLowerCase(),
          code: x[0].codePointAt(0).toString(16).padStart(4, '0'),
        }));
        BYCHAR = new Map(E.map(x => [x.c, x]));
      }
      let cat = '全部',
        recent = [],
        cur = null;
      try {
        recent = Tools.store.get('symbol-recent', []);
        if (!Array.isArray(recent)) recent = [];
      } catch (e) {
        recent = [];
      }
      let tabs = ['全部', '最近使用'];
      const U = c => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');

      function toast(t) {
        Tools.toast(t, { ms: 1200 });
      }
      async function copy(t) {
        return Tools.copy(t).then(() => true, () => false);
      }
      function match(x, t) {
        if (x.h.includes(t) || x.c.includes(t)) return true;
        const m = /^(u\+|0x)?([0-9a-f]{2,6})$/.exec(t);
        return !!m && (m[1] || /\d/.test(m[2])) && x.code.includes(m[2]);
      }
      function render() {
        if (!E.length) {
          $('s_grid').innerHTML = '<div class="empty">' + (loadErr || '符號資料載入中…') + '</div>';
          $('s_count').textContent = loadErr ? '' : '載入中…';
          return;
        }
        const terms = $('s_q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        let list;
        if (cat === '最近使用') list = recent.map(c => BYCHAR.get(c)).filter(Boolean);
        else list = E.filter(x => cat === '全部' || CATS[x.ci] === cat);
        if (terms.length) list = list.filter(x => terms.every(t => match(x, t)));
        const fr = document.createDocumentFragment();
        list.forEach(x => {
          const b = document.createElement('button');
          b.className = 'e' + (cur && cur.c === x.c ? ' sel' : '');
          b.textContent = x.c;
          b.title = [x.zh, x.en, 'U+' + U(x.c)].filter(Boolean).join(' · ');
          b.onclick = () => pick(x);
          fr.appendChild(b);
        });
        $('s_grid').innerHTML = '';
        if (!list.length)
          $('s_grid').innerHTML =
            '<div class="empty">' + (cat === '最近使用' && !terms.length ? '還沒有最近使用的符號' : '找不到符合的符號') + '</div>';
        else $('s_grid').appendChild(fr);
        $('s_count').textContent = list.length + ' 個';
        $('s_clrRecent').style.display = cat === '最近使用' && recent.length ? '' : 'none';
        document.querySelectorAll('#s_tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === cat));
      }
      function showInfo(x) {
        cur = x;
        const cp = x.c.codePointAt(0),
          hex = U(x.c);
        $('s_big').textContent = x.c;
        $('s_iname').textContent = x.zh || x.en;
        $('s_ien').textContent = (x.zh && x.en ? x.en + ' · ' : '') + CATS[x.ci];
        const forms = [
          ['U+' + hex, 'U+' + hex],
          ['HTML', '&#' + cp + ';'],
          ['JS', cp > 0xffff ? '\\u{' + hex + '}' : '\\u' + hex],
          ['CSS', '\\' + hex.toLowerCase()],
        ];
        const ch = $('s_chips');
        ch.innerHTML = '';
        forms.forEach(([l, v]) => {
          const b = document.createElement('button');
          b.textContent = l === v ? v : l + ' ' + v;
          b.title = '複製 ' + v;
          b.onclick = async () => toast((await copy(v)) ? '已複製 ' + v : '複製失敗');
          ch.appendChild(b);
        });
        $('s_info').classList.add('on');
      }
      async function pick(x) {
        const c = x.c;
        $('s_mix').value += c;
        recent = [c, ...recent.filter(v => v !== c)].slice(0, 40);
        try {
          Tools.store.set('symbol-recent', recent);
        } catch (_) {}
        showInfo(x);
        toast((await copy(c)) ? '已複製 ' + c : '複製失敗，請從組合區手動複製');
        if (cat === '最近使用') render();
        else document.querySelectorAll('#s_grid .e').forEach(b => b.classList.toggle('sel', b.textContent === c));
      }
      function buildTabs() {
        tabs = ['全部', '最近使用', ...CATS];
        $('s_tabs').innerHTML = '';
        tabs.forEach(t => {
          const b = document.createElement('button');
          b.textContent = t;
          b.dataset.t = t;
          b.onclick = () => {
            cat = t;
            render();
          };
          $('s_tabs').appendChild(b);
        });
      }
      $('s_q').oninput = render;
      $('s_copyAll').onclick = async () => {
        const v = $('s_mix').value;
        if (!v) return toast('組合區是空的');
        toast((await copy(v)) ? '已複製全部' : '複製失敗');
      };
      $('s_undo').onclick = () => {
        const a = [...$('s_mix').value];
        a.pop();
        $('s_mix').value = a.join('');
      };
      $('s_clr').onclick = () => {
        $('s_mix').value = '';
      };
      $('s_clrRecent').onclick = () => {
        recent = [];
        try {
          Tools.store.remove('symbol-recent');
        } catch (e) {}
        render();
      };
      render();
      window.__emojiDataPromise || (window.__emojiDataPromise = fetch('data/emoji.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }))
        .then(j => { CATS = j.symbol.cats; D = j.symbol.data; buildIndex(); buildTabs(); render(); })
        .catch(() => { loadErr = '符號資料載入失敗，請確認網路後重新整理頁面。'; render(); });
})();
