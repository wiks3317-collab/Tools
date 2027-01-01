(function () {
        const nav = document.querySelector('.menu'),
          KEY = 'tools-order';
        // 每個工具卡以外層容器承載排序按鈕，避免在 <a> 裡巢狀放置 <button>。
        const links = [...nav.querySelectorAll('a.tool')];
        links.forEach(a => {
          const card = document.createElement('div');
          card.className = 'tool-card';
          nav.insertBefore(card, a);
          card.appendChild(a);
          const controls = document.createElement('div');
          controls.className = 'mv';
          for (const [d, label] of [
            [-1, '往前移動'],
            [1, '往後移動'],
          ]) {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.d = String(d);
            b.textContent = d < 0 ? '←' : '→';
            b.setAttribute('aria-label', label);
            controls.appendChild(b);
          }
          card.appendChild(controls);
          const star = document.createElement('button');
          star.type = 'button';
          star.className = 'fav-star';
          star.dataset.fav = a.getAttribute('href');
          star.textContent = '☆';
          star.setAttribute('aria-label', '收藏此工具');
          star.setAttribute('aria-pressed', 'false');
          card.appendChild(star);
          card.draggable = false;
        });
        const def = links.map(a => a.getAttribute('href'));
        const hrefOf = card => card.querySelector('a.tool')?.getAttribute('href') || '';
        const get = h => [...nav.children].find(card => hrefOf(card) === h);
        const save = () => {
          try {
            Tools.store.set(KEY, [...nav.children].map(hrefOf));
          } catch (e) {}
        };
        let o = [];
        try {
          o = Tools.store.get(KEY, []);
          if (!Array.isArray(o)) o = [];
        } catch (e) {}
        [...o.filter(h => def.includes(h)), ...def.filter(h => !o.includes(h))].forEach(h => {
          const c = get(h);
          if (c) nav.appendChild(c);
        });
        let edit = false,
          drag = null;
        const setEdit = v => {
          edit = v;
          nav.classList.toggle('editing', edit);
          nav.querySelectorAll('.tool-card').forEach(c => (c.draggable = edit));
          $('edit').textContent = edit ? '完成' : '調整順序';
          $('reset').style.display = edit ? '' : 'none';
          $('emsg').textContent = edit ? '拖曳工具卡，或按 ← → 移動；順序只儲存在這個瀏覽器' : '';
        };
        $('edit').onclick = () => setEdit(!edit);
        $('reset').onclick = () => {
          def.forEach(h => {
            const c = get(h);
            if (c) nav.appendChild(c);
          });
          try {
            Tools.store.remove(KEY);
          } catch (e) {}
        };
        nav.addEventListener('click', e => {
          if (!edit) return;
          const b = e.target.closest('button[data-d]');
          if (!b) {
            if (e.target.closest('a.tool')) e.preventDefault();
            return;
          }
          e.preventDefault();
          const card = b.closest('.tool-card'),
            d = Number(b.dataset.d),
            sib = d < 0 ? card.previousElementSibling : card.nextElementSibling;
          if (sib) {
            d < 0 ? nav.insertBefore(card, sib) : nav.insertBefore(sib, card);
            save();
          }
        });
        nav.addEventListener('dragstart', e => {
          if (!edit) return;
          drag = e.target.closest('.tool-card');
          if (!drag) return;
          drag.classList.add('drag');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', hrefOf(drag));
        });
        nav.addEventListener('dragover', e => {
          if (edit && drag && e.target.closest('.tool-card')) e.preventDefault();
        });
        nav.addEventListener('drop', e => {
          if (!edit || !drag) return;
          e.preventDefault();
          const t = e.target.closest('.tool-card');
          if (t && t !== drag) {
            const cards = [...nav.children];
            cards.indexOf(drag) < cards.indexOf(t) ? t.after(drag) : t.before(drag);
            save();
          }
        });
        nav.addEventListener('dragend', () => {
          if (drag) drag.classList.remove('drag');
          drag = null;
        });

        /* ===== 搜尋過濾 ===== */
        const searchInput = $('toolSearch');
        const applySearch = () => {
          const terms = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
          let visible = 0;
          [...nav.children].forEach(card => {
            const a = card.querySelector('a.tool');
            const hay = ((a?.dataset.search || '') + ' ' + (a?.textContent || '') + ' ' + hrefOf(card)).toLowerCase();
            const show = !terms.length || terms.every(t => hay.includes(t));
            card.style.display = show ? '' : 'none';
            if (show) visible++;
          });
          $('noResult').style.display = visible ? 'none' : 'block';
        };
        searchInput.addEventListener('input', applySearch);
        // 404 頁帶 ?q= 進來時預填搜尋
        const q0 = new URLSearchParams(location.search).get('q');
        if (q0) { searchInput.value = q0; applySearch(); }
        document.addEventListener('keydown', e => {
          const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
          if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
          } else if (e.key === 'Enter' && document.activeElement === searchInput) {
            const first = [...nav.children].find(c => c.style.display !== 'none')?.querySelector('a.tool');
            if (first) location.href = first.getAttribute('href');
          }
        });

        /* ===== 最近使用（最多 5 個，存 localStorage） ===== */
        const RECENT_KEY = 'tools-recent';
        const titleOf = href => {
          const a = links.find(x => x.getAttribute('href') === href);
          return a ? a.querySelector('b')?.textContent || href : href;
        };
        const getRecent = () => {
          try {
            const v = Tools.store.get(RECENT_KEY, []);
            return Array.isArray(v) ? v.filter(h => def.includes(h)) : [];
          } catch (e) { return []; }
        };
        const renderRecent = () => {
          const list = getRecent();
          $('recentBar').classList.toggle('on', list.length > 0);
          $('recentList').innerHTML = '';
          list.forEach(href => {
            const a = document.createElement('a');
            a.href = href;
            a.textContent = titleOf(href);
            $('recentList').appendChild(a);
          });
        };
        nav.addEventListener('click', e => {
          if (edit) return;
          const a = e.target.closest('a.tool');
          if (!a) return;
          const href = a.getAttribute('href');
          try {
            Tools.store.set(RECENT_KEY, [href, ...getRecent().filter(h => h !== href)].slice(0, 5));
          } catch (err) {}
        });
        $('clearRecent').onclick = () => {
          try { Tools.store.remove(RECENT_KEY); } catch (e) {}
          renderRecent();
        };
        /* ===== 我的收藏（星號，依收藏時間排序，存 localStorage；原列表保留） ===== */
        const FAV_KEY = 'tools-favorites';
        const getFavs = () => {
          try {
            const v = Tools.store.get(FAV_KEY, []);
            return Array.isArray(v) ? v.filter(h => def.includes(h)) : [];
          } catch (e) { return []; }
        };
        const renderFavs = () => {
          const favs = getFavs();
          $('favBar').classList.toggle('on', favs.length > 0);
          $('favList').innerHTML = '';
          favs.forEach(href => {
            const a = document.createElement('a');
            a.href = href;
            a.textContent = '★ ' + titleOf(href);
            $('favList').appendChild(a);
          });
          nav.querySelectorAll('.fav-star').forEach(star => {
            const on = favs.includes(star.dataset.fav);
            star.textContent = on ? '★' : '☆';
            star.classList.toggle('on', on);
            star.setAttribute('aria-pressed', String(on));
            star.setAttribute('aria-label', on ? '取消收藏此工具' : '收藏此工具');
          });
        };
        nav.addEventListener('click', e => {
          const star = e.target.closest('.fav-star');
          if (!star) return;
          e.preventDefault();
          e.stopPropagation();
          const href = star.dataset.fav, favs = getFavs();
          try {
            Tools.store.set(FAV_KEY, favs.includes(href) ? favs.filter(h => h !== href) : [...favs, href]);
          } catch (err) {}
          renderFavs();
        });
        renderFavs();
        renderRecent();
      })();
