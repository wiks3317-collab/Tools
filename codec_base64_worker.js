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
self.onmessage = async event => {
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
};
