/* Local-only line diff worker. Returns packed [op, A index, B index] Int32 values. */
'use strict';
const YIELD_EVERY = 0;
function splitLines(text) { return text === '' ? [] : text.split(/\r\n|\r|\n/); }

self.onmessage = async event => {
  const { textA = '', textB = '', ignoreWs = false, ignoreCase = false, collapseWs = false } = event.data || {};
  try {
    const a = splitLines(textA), b = splitLines(textB);
    const norm = line => {
      if (collapseWs) line = line.replace(/\s+/g, ' ').trim();
      else if (ignoreWs) line = line.replace(/\s+$/, '');
      if (ignoreCase) line = line.toLowerCase();
      return line;
    };
    const ka = a.map(norm), kb = b.map(norm);
    let s = 0;
    while (s < a.length && s < b.length && ka[s] === kb[s]) s++;
    let ea = a.length, eb = b.length;
    while (ea > s && eb > s && ka[ea - 1] === kb[eb - 1]) { ea--; eb--; }

    // At most n+m operations, each encoded as three signed 32-bit integers.
    const packed = new Int32Array((a.length + b.length) * 3);
    let count = 0;
    const push = (op, i, j) => { const p = count++ * 3; packed[p] = op; packed[p + 1] = i; packed[p + 2] = j; };
    for (let i = 0; i < s; i++) push(0, i, i);

    const n = ea - s, m = eb - s, W = m + 1;
    let big = false;
    if (n * m > 16e6) {
      big = true;
      const positions = new Map();
      for (let j = s; j < eb; j++) {
        const key = kb[j];
        if (!positions.has(key)) positions.set(key, []);
        positions.get(key).push(j);
      }
      const used = new Map(), matches = [];
      let last = s - 1;
      for (let i = s; i < ea; i++) {
        const arr = positions.get(ka[i]);
        if (!arr) continue;
        let p = used.get(ka[i]) || 0;
        while (p < arr.length && arr[p] <= last) p++;
        if (p < arr.length) { const j = arr[p]; used.set(ka[i], p + 1); matches.push([i, j]); last = j; }
      }
      let ai = s, bj = s;
      for (const [mi, mj] of matches) {
        while (ai < mi) push(1, ai++, -1);
        while (bj < mj) push(2, -1, bj++);
        push(0, mi, mj); ai = mi + 1; bj = mj + 1;
      }
      while (ai < ea) push(1, ai++, -1);
      while (bj < eb) push(2, -1, bj++);
    } else {
      const L = new Uint32Array((n + 1) * W);
      for (let i = n - 1; i >= 0; i--)
        for (let j = m - 1; j >= 0; j--)
          L[i * W + j] = ka[s + i] === kb[s + j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
      let i = 0, j = 0;
      while (i < n && j < m) {
        if (ka[s + i] === kb[s + j]) { push(0, s + i, s + j); i++; j++; }
        else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) push(1, s + i++, -1);
        else push(2, -1, s + j++);
      }
      while (i < n) push(1, s + i++, -1);
      while (j < m) push(2, -1, s + j++);
    }
    for (let k = 0; k < a.length - ea; k++) push(0, ea + k, eb + k);
    const result = packed.slice(0, count * 3);
    self.postMessage({ type: 'done', buffer: result.buffer, count, big, aLength: a.length, bLength: b.length }, [result.buffer]);
  } catch (error) {
    self.postMessage({ type: 'error', message: error && error.message ? error.message : String(error) });
  }
};
