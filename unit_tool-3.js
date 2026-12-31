/* ===== 進制轉換／數位邏輯計算 ===== */
      (() => {
        const byId = id => document.getElementById(id);
        const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        function detectRadix(raw, selected) {
          let value = raw.trim(), radix = selected === 'auto' ? 10 : Number(selected);
          if (!value) throw new Error('請輸入數值。');
          const signless = value.replace(/^[+-]/, '');
          const prefix = signless.match(/^0([bBoOxX])/);
          if (prefix) {
            const p = prefix[1].toLowerCase();
            const prefRadix = p === 'b' ? 2 : p === 'o' ? 8 : 16;
            if (selected !== 'auto' && radix !== prefRadix) throw new Error('數值前綴與所選原始進制不一致。');
            radix = prefRadix;
            value = value.replace(/^([+-]?)0[bBoOxX]/, '$1');
          } else if (selected === 'auto') {
            radix = 10;
          }
          if (!Number.isInteger(radix) || radix < 2 || radix > 36) throw new Error('進制必須介於 2～36。');
          return { value, radix };
        }
        function parseRadix(raw, selected) {
          const { value, radix } = detectRadix(raw, selected);
          const sign = value.startsWith('-') ? -1 : 1;
          const body = value.replace(/^[+-]/, '').replace(/_/g, '');
          if (!body || (body.match(/\./g) || []).length > 1) throw new Error('數值格式不正確。');
          const [whole, fraction = ''] = body.split('.');
          const validPart = part => Array.from(part.toUpperCase()).every(ch => DIGITS.indexOf(ch) >= 0 && DIGITS.indexOf(ch) < radix);
          if ((whole && !validPart(whole)) || (fraction && !validPart(fraction)) || (!whole && !fraction)) throw new Error('輸入含有不符合 ' + radix + ' 進制的字元。');
          if (!fraction) {
            let n = 0n;
            for (const ch of whole.toUpperCase()) n = n * BigInt(radix) + BigInt(DIGITS.indexOf(ch));
            return { kind: 'bigint', value: sign < 0 ? -n : n, radix };
          }
          let n = 0;
          for (const ch of whole.toUpperCase()) n = n * radix + DIGITS.indexOf(ch);
          let place = radix;
          for (const ch of fraction.toUpperCase()) { n += DIGITS.indexOf(ch) / place; place *= radix; }
          if (!Number.isFinite(n)) throw new Error('數值超出可處理範圍。');
          return { kind: 'number', value: sign * n, radix };
        }
        function formatRadix(parsed, radix, digits) {
          if (parsed.kind === 'bigint') {
            const n = parsed.value;
            return (n < 0n ? '-' : '') + (n < 0n ? -n : n).toString(radix).toUpperCase();
          }
          if (!Number.isFinite(parsed.value)) return '超出範圍';
          const converted = parsed.value.toString(radix).toUpperCase();
          if (!converted.includes('.')) return converted;
          const [integerPart, fractionPart] = converted.split('.');
          return integerPart + (fractionPart ? '.' + fractionPart.slice(0, digits).replace(/0+$/, '') : '');
        }
        function runBase() {
          const status = byId('baseStatus'), box = byId('baseResults');
          try {
            const selected = byId('baseFrom').value === 'custom' ? byId('baseCustom').value : byId('baseFrom').value;
            const parsed = parseRadix(byId('baseInput').value, selected);
            const digits = Number(byId('baseDigits').value);
            const labels = [[2, '二進制（BIN）'], [8, '八進制（OCT）'], [10, '十進制（DEC）'], [16, '十六進制（HEX）']];
            box.innerHTML = labels.map(([r, label]) => '<div class="base-result"><small>' + label + '</small><output tabindex="0" data-base-copy="' + r + '">' + formatRadix(parsed, r, digits) + '</output></div>').join('');
            status.textContent = '轉換完成。點擊任一結果即可複製；自訂進制範圍為 2～36。';
            status.className = 'tip';
          } catch (e) {
            box.innerHTML = '';
            status.textContent = e.message;
            status.className = 'bad';
          }
        }
        byId('baseFrom').addEventListener('change', () => { byId('baseCustomWrap').hidden = byId('baseFrom').value !== 'custom'; runBase(); });
        ['baseInput', 'baseCustom', 'baseDigits'].forEach(id => byId(id).addEventListener('input', runBase));
        byId('baseResults').addEventListener('click', async e => {
          const out = e.target.closest('[data-base-copy]');
          if (!out) return;
          try { await Tools.copy(out.textContent); byId('baseStatus').textContent = '已複製 ' + out.textContent; }
          catch (_) { byId('baseStatus').textContent = '無法使用剪貼簿，請手動選取結果。'; }
        });
        function parseLogicInt(raw, radixChoice) {
          let s = raw.trim(), radix = radixChoice === 'auto' ? 10 : Number(radixChoice);
          if (!s) throw new Error('請完整輸入 A、B。');
          const m = s.match(/^([+-]?)0([bBoOxX])([0-9a-fA-F]+)$/);
          if (m) { radix = m[2].toLowerCase() === 'b' ? 2 : m[2].toLowerCase() === 'o' ? 8 : 16; s = m[1] + m[3]; }
          const sign = s.startsWith('-') ? -1n : 1n;
          s = s.replace(/^[+-]/, '').replace(/_/g, '').toUpperCase();
          if (!s || !Number.isInteger(radix) || radix < 2 || radix > 16) throw new Error('請輸入有效整數及進制。');
          let n = 0n;
          for (const ch of s) {
            const d = DIGITS.indexOf(ch);
            if (d < 0 || d >= radix) throw new Error('輸入數字不符合所選進制。');
            n = n * BigInt(radix) + BigInt(d);
          }
          return sign * n;
        }
        function runLogic() {
          const box = byId('logicResults'), status = byId('logicStatus');
          try {
            const width = Number(byId('logicWidth').value), op = byId('logicOp').value, radix = byId('logicRadix').value;
            const a = parseLogicInt(byId('logicA').value, radix);
            const b = op === 'NOT' ? 0n : parseLogicInt(byId('logicB').value, radix);
            const bits = BigInt(width), mask = (1n << bits) - 1n;
            const ua = a & mask, ub = b & mask;
            let result;
            switch (op) {
              case 'AND': result = ua & ub; break;
              case 'OR': result = ua | ub; break;
              case 'NOT': result = (~ua) & mask; break;
              case 'XOR': result = ua ^ ub; break;
              case 'NAND': result = (~(ua & ub)) & mask; break;
              case 'NOR': result = (~(ua | ub)) & mask; break;
              case 'XNOR': result = (~(ua ^ ub)) & mask; break;
              case 'SHL': if (b < 0n || b >= bits) throw new Error('位移量必須介於 0 到 ' + (width - 1) + '。'); result = (ua << b) & mask; break;
              case 'SHR': if (b < 0n || b >= bits) throw new Error('位移量必須介於 0 到 ' + (width - 1) + '。'); result = ua >> b; break;
              default: throw new Error('不支援的運算。');
            }
            const bin = result.toString(2).padStart(width, '0');
            const hex = result.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0');
            const signed = (result & (1n << (bits - 1n))) ? result - (1n << bits) : result;
            box.innerHTML = '<div><small>無號十進制（Unsigned）</small><strong>' + result.toString(10) + '</strong></div><div><small>二進制（' + width + '-bit）</small><strong>' + bin + '</strong></div><div><small>十六進制（HEX）</small><strong>0x' + hex + '</strong></div><div><small>有號十進制（二補數）</small><strong>' + signed.toString(10) + '</strong></div>';
            status.textContent = '運算完成：' + width + '-bit ' + op + '。結果已限制在 ' + width + ' 位元範圍。';
            status.className = 'tip';
          } catch (e) {
            box.innerHTML = '';
            status.textContent = e.message;
            status.className = 'bad';
          }
        }
        ['logicA', 'logicB', 'logicOp', 'logicWidth', 'logicRadix'].forEach(id => byId(id).addEventListener('input', runLogic));
        runBase();
        runLogic();
      })();
