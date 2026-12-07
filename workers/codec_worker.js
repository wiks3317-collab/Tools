/* Unified local-only codec worker: Base64 + file hashes. */
/* Large-file Base64 encode/decode worker. All bytes stay in this browser. */
'use strict';
function b64(u) {
  const out = [];
  for (let i = 0; i < u.length; i += 24576) {
    const part = u.subarray(i, Math.min(u.length, i + 24576));
    let binary = '';
    for (let j = 0; j < part.length; j++) binary += String.fromCharCode(part[j]);
    out.push(btoa(binary));
  }
  return out.join('');
}
async function encodeFile(file, id, chunkSize) {
  let offset = 0, carry = new Uint8Array(0), encodedLength = 0;
  while (offset < file.size) {
    const bytes = new Uint8Array(await file.slice(offset, Math.min(file.size, offset + chunkSize)).arrayBuffer());
    offset += bytes.length;
    let joined;
    if (carry.length) { joined = new Uint8Array(carry.length + bytes.length); joined.set(carry); joined.set(bytes, carry.length); }
    else joined = bytes;
    const usable = joined.length - joined.length % 3;
    if (usable) {
      const text = b64(joined.subarray(0, usable));
      for (let i = 0; i < text.length; i += 128 * 1024) {
        const part = text.slice(i, i + 128 * 1024);
        encodedLength += part.length;
        self.postMessage({ type: 'chunk', id, part });
      }
    }
    carry = joined.slice(usable);
    self.postMessage({ type: 'progress', id, progress: file.size ? offset / file.size : 1 });
  }
  if (carry.length) {
    const part = b64(carry); encodedLength += part.length;
    self.postMessage({ type: 'chunk', id, part });
  }
  self.postMessage({ type: 'done', id, encodedLength });
}
async function decodeBlob(blob, id) {
  const MAX_DECODE_BYTES = 512 * 1024 * 1024;
  // A Base64 byte expands to at most 3/4 decoded bytes; reject oversized inputs before allocating blocks.
  if (blob.size > Math.ceil(MAX_DECODE_BYTES * 4 / 3) + 4096) throw new Error('Base64 輸入預估解碼後超過 512 MB，為避免瀏覽器記憶體耗盡已停止。');
  const blocks = [];
  let total = 0, carry = '', header = '', bodyStarted = false, read = 0;
  const step = 4 * 131072;
  const decodePart = part => {
    if (!part) return;
    if (part.length % 4) throw new Error('Base64 分段長度不正確');
    const bin = atob(part), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blocks.push(bytes); total += bytes.length;
  };
  const consume = (input, final = false) => {
    let text = input;
    if (!bodyStarted) {
      header += text;
      const trimmed = header.trimStart();
      if (!trimmed) return;
      if (!final && trimmed.length < 5 && 'data:'.startsWith(trimmed.toLowerCase())) return;
      if (/^data:/i.test(trimmed)) {
        const comma = header.indexOf(',');
        if (comma < 0) {
          if (final) throw new Error('Data URI 缺少逗號分隔符');
          return;
        }
        text = header.slice(comma + 1);
      } else text = header;
      header = '';
      bodyStarted = true;
    }
    text = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (/[^A-Za-z0-9+/=]/.test(text)) throw new Error('含有非 Base64 字元');
    carry += text;
    if (final) {
      carry = carry.replace(/=+$/, '');
      if (carry.length % 4 === 1) throw new Error('Base64 長度不正確');
      carry += '='.repeat((4 - carry.length % 4) % 4);
      while (carry.length > step) {
        decodePart(carry.slice(0, step));
        carry = carry.slice(step);
      }
      decodePart(carry);
      carry = '';
      return;
    }
    // Keep the final quartet unconsumed: it may contain the padding at EOF.
    const ready = Math.floor(Math.max(0, carry.length - 4) / step) * step;
    if (ready > 0) {
      decodePart(carry.slice(0, ready));
      carry = carry.slice(ready);
    }
  };
  if (blob.stream) {
    const reader = blob.stream().getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        read += value.byteLength;
        consume(decoder.decode(value, { stream: true }));
        self.postMessage({ type: 'progress', id, progress: Math.min(0.99, read / Math.max(1, blob.size)) });
      }
      consume(decoder.decode(), true);
    } catch (e) {
      try { await reader.cancel(); } catch (_) {}
      throw e;
    }
  } else {
    consume(await blob.text(), true);
  }
  if (!bodyStarted && header.trim()) consume('', true);
  if (total > MAX_DECODE_BYTES) throw new Error('解碼結果超過 512 MB 安全上限，為避免瀏覽器記憶體耗盡已停止。');
  const output = new Blob(blocks, { type: 'application/octet-stream' });
  self.postMessage({ type: 'decoded', id, blob: output });
}
async function handleBase64Message(event) {
  const m = event.data || {};
  try {
    if (m.type === 'encode-file') {
      if (!m.file) throw new Error('沒有指定來源檔案');
      await encodeFile(m.file, m.id, Math.max(3, Math.floor((m.chunkSize || 3 * 1024 * 1024) / 3) * 3));
    } else if (m.type === 'decode-blob') {
      if (!m.blob) throw new Error('沒有指定 Base64 內容');
      await decodeBlob(m.blob, m.id);
    } else throw new Error('不支援的 Base64 背景作業');
  } catch (e) {
    self.postMessage({ type: 'error', id: m.id, message: e && e.message ? e.message : String(e) });
  }
}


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

async function handleHashMessage(event) {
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
}


self.onmessage = event => {
  const m = event.data || {};
  if (m.type === 'encode-file' || m.type === 'decode-blob') {
    return handleBase64Message(event);
  } else if (m.file && typeof m.file.slice === 'function') {
    return handleHashMessage(event);
  } else {
    self.postMessage({ type: 'error', id: m.id, message: '不支援的編碼／雜湊背景作業' });
  }
};
