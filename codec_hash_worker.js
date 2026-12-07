/* Local-only file hash worker. The File object is read here; no file data leaves the browser. */
'use strict';

function MD5() {
  const K = new Int32Array(64),
    S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21],
    h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476],
    buf = new Uint8Array(64),
    w = new Int32Array(16);
  let bl = 0, total = 0;
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  function block(b, o) {
    for (let i = 0; i < 16; i++) w[i] = b[o + i * 4] | (b[o + i * 4 + 1] << 8) | (b[o + i * 4 + 2] << 16) | (b[o + i * 4 + 3] << 24);
    let a = h[0], bb = h[1], c = h[2], d = h[3];
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (bb & c) | (~bb & d); g = i; }
      else if (i < 32) { f = (d & bb) | (~d & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = bb ^ c ^ d; g = (3 * i + 5) & 15; }
      else { f = c ^ (bb | ~d); g = (7 * i) & 15; }
      const s = S[(i >> 4) * 4 + (i & 3)], t = (a + f + K[i] + w[g]) | 0;
      a = d; d = c; c = bb; bb = (bb + ((t << s) | (t >>> (32 - s)))) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  }
  return {
    update(u) {
      total += u.length;
      let i = 0;
      if (bl) {
        while (bl < 64 && i < u.length) buf[bl++] = u[i++];
        if (bl < 64) return;
        block(buf, 0); bl = 0;
      }
      for (; i + 64 <= u.length; i += 64) block(u, i);
      while (i < u.length) buf[bl++] = u[i++];
    },
    hex() {
      const len = total, pad = new Uint8Array(9 + ((55 - (len % 64) + 64) % 64));
      pad[0] = 0x80;
      const bits = len * 8, lo = bits % 4294967296, hi = Math.floor(bits / 4294967296), n = pad.length;
      for (let k = 0; k < 4; k++) { pad[n - 8 + k] = (lo >>> (8 * k)) & 255; pad[n - 4 + k] = (hi >>> (8 * k)) & 255; }
      this.update(pad);
      return h.map(x => [0, 8, 16, 24].map(s => ((x >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
    },
  };
}

const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const h32 = n => (n >>> 0).toString(16).padStart(8, '0');
const hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

self.onmessage = async event => {
  const { file, shaLimit = 512 * 1048576, chunkSize = 4 * 1048576 } = event.data || {};
  if (!file || typeof file.slice !== 'function') {
    self.postMessage({ type: 'error', message: '未收到有效檔案。' });
    return;
  }
  try {
    const md5 = MD5();
    let crc = 0xffffffff, a = 1, b = 0, buf = null;
    // SHA-1/2 WebCrypto API 僅支援一次性 digest；保留原工具 512 MiB 上限。
    // MD5／CRC32／Adler-32 則始終以分塊讀取方式計算。
    if (file.size <= shaLimit) {
      try { buf = await file.arrayBuffer(); } catch (_) { buf = null; }
    }
    const total = file.size;
    for (let offset = 0; offset < total; offset += chunkSize) {
      const len = Math.min(chunkSize, total - offset);
      const bytes = buf ? new Uint8Array(buf, offset, len) : new Uint8Array(await file.slice(offset, offset + len).arrayBuffer());
      md5.update(bytes);
      for (let i = 0; i < bytes.length; i++) crc = CRC_T[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
      for (let i = 0; i < bytes.length;) {
        const end = Math.min(i + 5552, bytes.length);
        for (; i < end; i++) { a += bytes[i]; b += a; }
        a %= 65521; b %= 65521;
      }
      self.postMessage({ type: 'progress', progress: total ? Math.min(1, (offset + len) / total) : 1 });
      await tick();
    }
    const result = {
      MD5: md5.hex(),
      CRC32: h32(crc ^ 0xffffffff),
      'Adler-32': h32(((b << 16) | a) >>> 0),
      'SHA-1': null, 'SHA-256': null, 'SHA-384': null, 'SHA-512': null,
    };
    if (buf && self.crypto && self.crypto.subtle) {
      for (const name of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        try { result[name] = hex(new Uint8Array(await self.crypto.subtle.digest(name, buf))); } catch (_) {}
      }
    }
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error && error.message ? error.message : String(error) });
  }
};
