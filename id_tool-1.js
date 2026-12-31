/*PURE-START*/
      const ID_LETTER = { A:10,B:11,C:12,D:13,E:14,F:15,G:16,H:17,I:34,J:18,K:19,L:20,M:21,N:22,O:35,P:23,Q:24,R:25,S:26,T:27,U:28,V:29,W:32,X:30,Y:31,Z:33 };
      function checkTaiwanId(raw) {
        const s = String(raw || '').trim().toUpperCase();
        if (!/^[A-Z][12]\d{8}$/.test(s)) return { ok: false, reason: '格式不正確：應為 1 個英文字母＋9 位數字，第 2 碼為 1 或 2。' };
        const n = ID_LETTER[s[0]];
        const digits = [Math.floor(n / 10), n % 10, ...s.slice(1).split('').map(Number)];
        const weights = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1];
        const sum = digits.reduce((a, d, i) => a + d * weights[i], 0);
        return sum % 10 === 0
          ? { ok: true, reason: `檢查碼正確（${s[1] === '1' ? '男性' : '女性'}格式）。` }
          : { ok: false, reason: '檢查碼不正確，可能打錯其中一碼。' };
      }
      function checkVat(raw) {
        const s = String(raw || '').trim();
        if (!/^\d{8}$/.test(s)) return { ok: false, reason: '格式不正確：應為 8 位數字。' };
        const weights = [1, 2, 1, 2, 1, 2, 4, 1];
        let sum = 0;
        for (let i = 0; i < 8; i++) {
          const p = Number(s[i]) * weights[i];
          sum += Math.floor(p / 10) + (p % 10);
        }
        const ok = sum % 10 === 0 || (s[6] === '7' && (sum + 1) % 10 === 0);
        return ok ? { ok: true, reason: '檢查碼正確。' } : { ok: false, reason: '檢查碼不正確，可能打錯其中一碼。' };
      }
      /*PURE-END*/
      function show(el, r) {
        el.innerHTML = r.ok ? `<span class="ok">✓ 有效</span> ${esc(r.reason)}` : `<span class="bad">✗ 無效</span> ${esc(r.reason)}`;
      }
      $('idCheck').onclick = () => show($('idResult'), checkTaiwanId($('idInput').value));
      $('vatCheck').onclick = () => show($('vatResult'), checkVat($('vatInput').value));
      $('idInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('idCheck').click(); });
      $('vatInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('vatCheck').click(); });
