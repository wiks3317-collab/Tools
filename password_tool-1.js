const SETS = {
        lower: 'abcdefghijklmnopqrstuvwxyz',
        upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        digit: '0123456789',
        symbol: '!@#$%^&*()-_=+[]{};:,.<>?',
      };
      const AMBIGUOUS = /[0O1lI]/g;
      let passwords = [];
      // 拒絕取樣，避免 modulo bias
      function randInt(max) {
        const limit = Math.floor(0x100000000 / max) * max;
        const buf = new Uint32Array(1);
        do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
        return buf[0] % max;
      }
      function pick(str) { return str[randInt(str.length)]; }
      function generate() {
        const len = Math.max(6, Math.min(128, parseInt($('lenNum').value, 10) || 16));
        const count = Math.max(1, Math.min(50, parseInt($('count').value, 10) || 5));
        let sets = [];
        if ($('cLower').checked) sets.push(SETS.lower);
        if ($('cUpper').checked) sets.push(SETS.upper);
        if ($('cDigit').checked) sets.push(SETS.digit);
        if ($('cSymbol').checked) sets.push(SETS.symbol);
        if ($('cAmb').checked) sets = sets.map(s => s.replace(AMBIGUOUS, ''));
        sets = sets.filter(Boolean);
        if (!sets.length) { $('msg').textContent = '請至少勾選一種字元集。'; return; }
        const all = sets.join('');
        passwords = Array.from({ length: count }, () => {
          const chars = sets.map(pick); // 每種字元集至少出現一次
          while (chars.length < len) chars.push(pick(all));
          for (let i = chars.length - 1; i > 0; i--) {
            const j = randInt(i + 1);
            [chars[i], chars[j]] = [chars[j], chars[i]];
          }
          return chars.join('');
        });
        const bits = Math.round(len * Math.log2(all.length));
        const level = bits < 50 ? '弱' : bits < 80 ? '普通' : bits < 110 ? '強' : '非常強';
        $('entropy').textContent = `字元集共 ${all.length} 種字元，理論熵約 ${bits} bits（${level}）。實際強度也取決於不要重複使用同一組密碼。`;
        $('list').innerHTML = passwords.map((p, i) =>
          `<div class="pw-item"><code class="pw-out">${esc(p)}</code><button data-copy="${i}" aria-label="複製第 ${i + 1} 組密碼">複製</button></div>`).join('');
        $('msg').textContent = `已產生 ${passwords.length} 組密碼。`;
      }
      $('lenRange').addEventListener('input', e => { $('lenNum').value = e.target.value; });
      $('lenNum').addEventListener('input', e => { $('lenRange').value = Math.min(64, parseInt(e.target.value, 10) || 16); });
      $('gen').onclick = generate;
      $('list').addEventListener('click', async e => {
        const b = e.target.closest('button[data-copy]');
        if (!b) return;
        try { await Tools.copy(passwords[Number(b.dataset.copy)]); Tools.toast('已複製密碼'); }
        catch (err) { Tools.toast('複製失敗，請手動選取', { kind: 'warn' }); }
      });
      $('copyAll').onclick = async () => {
        if (!passwords.length) return;
        try { await Tools.copy(passwords.join('\n')); Tools.toast('已複製全部密碼'); }
        catch (err) { Tools.toast('複製失敗，請手動選取', { kind: 'warn' }); }
      };
      generate();
