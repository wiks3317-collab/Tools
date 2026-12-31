/* ===== 位元／位元組、二補數、字元編碼與校驗 ===== */
      (() => {
        const el = id => document.getElementById(id);
        const units = { bit:1/8, B:1, KB:1e3, MB:1e6, GB:1e9, TB:1e12, KiB:1024, MiB:1024**2, GiB:1024**3, TiB:1024**4 };
        const fmt = n => Number(n).toLocaleString('zh-TW',{maximumFractionDigits:10});
        function runSize(){
          const n=Number(el('sizeValue').value), u=el('sizeUnit').value, box=el('sizeResults');
          if(!Number.isFinite(n)||n<0){box.innerHTML='';return;}
          const bytes=n*units[u];
          const rows=[['bit（位元）',bytes*8],['Byte（位元組）',bytes],['KB（十進位）',bytes/1e3],['KiB（二進位）',bytes/1024],['MB（十進位）',bytes/1e6],['MiB（二進位）',bytes/1024**2],['GB（十進位）',bytes/1e9],['GiB（二進位）',bytes/1024**3]];
          box.innerHTML=rows.map(([k,v])=>`<div class="base-result"><small>${k}</small><output>${fmt(v)}</output></div>`).join('');
        }
        function runTwos(){
          const mode=el('twosMode').value, raw=el('twosInput').value.trim(), width=Number(el('twosWidth').value), bits=BigInt(width), mod=1n<<bits, min=-(1n<<(bits-1n)), max=(1n<<(bits-1n))-1n;
          const box=el('twosResults'), status=el('twosStatus');
          try{
            if(!/^[+-]?\d+$/.test(raw)) throw Error('請輸入有效的十進位整數。');
            const n=BigInt(raw); let pattern,signed;
            if(mode==='encode'){if(n<min||n>max)throw Error(`超出 ${width}-bit 有號整數範圍（${min}～${max}）。`);signed=n;pattern=n<0?mod+n:n;}
            else {if(n<0n||n>=mod)throw Error(`解碼輸入須介於 0～${mod-1n}。`);pattern=n;signed=(n&(1n<<(bits-1n)))?n-mod:n;}
            const bin=pattern.toString(2).padStart(width,'0'), hex=pattern.toString(16).toUpperCase().padStart(width/4,'0');
            box.innerHTML=[['有號十進位',signed.toString()],['無號十進位／位元模式',pattern.toString()],['二進制（'+width+'-bit）',bin],['十六進制','0x'+hex]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('');
            status.textContent='轉換完成。';status.className='tip';
          }catch(e){box.innerHTML='';status.textContent=e.message;status.className='bad';}
        }
        function runUnicode(){
          const text=el('unicodeText').value, cps=Array.from(text,c=>c.codePointAt(0)), ascii=cps.every(n=>n<=127);
          el('asciiOut').value=ascii?cps.join(' '):'包含非 ASCII 字元；ASCII 僅支援 U+0000～U+007F。';
          el('unicodeOut').value=cps.map(n=>'U+'+n.toString(16).toUpperCase().padStart(n<=0xFFFF?4:6,'0')).join(' ');
          el('utf8Out').value=Array.from(new TextEncoder().encode(text),b=>b.toString(16).toUpperCase().padStart(2,'0')).join(' ');
          el('unicodeStatus').textContent=`共 ${cps.length} 個 Unicode 碼位；UTF-8 長度 ${new TextEncoder().encode(text).length} bytes。`;
        }
        function decodeCodepoints(){
          try{
            const raw=el('codepointInput').value.trim(); if(!raw)throw Error('請輸入 Unicode 碼位。');
            const tokens=raw.split(/[\s,;]+/).filter(Boolean), chars=tokens.map(t=>{const h=t.replace(/^U\+/i,'').replace(/^0x/i,'');if(!/^[0-9a-f]{1,6}$/i.test(h))throw Error('碼位格式錯誤：'+t);const n=parseInt(h,16);if(n>0x10FFFF||(n>=0xD800&&n<=0xDFFF))throw Error('不是有效的 Unicode scalar value：'+t);return String.fromCodePoint(n);}).join('');
            el('codepointResult').textContent=chars;
          }catch(e){el('codepointResult').textContent=e.message;}
        }
        function getBytes(){
          if(el('checkInputMode').value==='text')return new TextEncoder().encode(el('checkInput').value);
          const raw=el('checkInput').value.trim(); if(!raw)return new Uint8Array();
          const tokens=raw.split(/[\s,;:-]+/).filter(Boolean);
          if(tokens.some(t=>!/^[0-9a-f]{2}$/i.test(t)))throw Error('HEX bytes 格式錯誤，請以兩位十六進位數字分隔，例如 31 32 33。');
          return Uint8Array.from(tokens,t=>parseInt(t,16));
        }
        function crc32(bytes){
          let crc=0xFFFFFFFF;
          for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);}
          return (crc^0xFFFFFFFF)>>>0;
        }
        function runCheck(){
          const box=el('checkResults'),status=el('checkStatus');
          try{
            const bytes=getBytes();let sum8=0,sum16=0;
            for(const b of bytes){sum8=(sum8+b)&0xFF;sum16=(sum16+b)&0xFFFF;}
            const crc=crc32(bytes), hex=n=>n.toString(16).toUpperCase().padStart(8,'0');
            const vals=[['資料長度',bytes.length+' bytes'],['CRC32（ISO-HDLC）','0x'+hex(crc)],['Checksum 8-bit 加總','0x'+sum8.toString(16).toUpperCase().padStart(2,'0')],['Checksum 8-bit 一補數','0x'+((~sum8)&0xFF).toString(16).toUpperCase().padStart(2,'0')],['Checksum 16-bit 加總','0x'+sum16.toString(16).toUpperCase().padStart(4,'0')],['Checksum 16-bit 一補數','0x'+((~sum16)&0xFFFF).toString(16).toUpperCase().padStart(4,'0')]];
            box.innerHTML=vals.map(([k,v])=>`<div class="base-result"><small>${k}</small><output>${v}</output></div>`).join('');
            status.textContent=bytes.length?'計算完成。':'空資料：CRC32 為 0x00000000，Checksum 為 0。';status.className='tip';
          }catch(e){box.innerHTML='';status.textContent=e.message;status.className='bad';}
        }
        ['sizeValue','sizeUnit'].forEach(id=>el(id).addEventListener('input',runSize));
        ['twosMode','twosInput','twosWidth'].forEach(id=>el(id).addEventListener('input',runTwos));
        el('unicodeEncode').addEventListener('click',runUnicode);el('unicodeText').addEventListener('input',runUnicode);
        el('unicodeCopy').addEventListener('click',()=>{const v=['ASCII: '+el('asciiOut').value,'Unicode: '+el('unicodeOut').value,'UTF-8: '+el('utf8Out').value].join('\n');navigator.clipboard?.writeText(v).then(()=>toast('已複製編碼結果')).catch(()=>{el('unicodeStatus').textContent='瀏覽器不允許自動複製，請手動選取欄位。';});});
        el('codepointDecode').addEventListener('click',decodeCodepoints);
        el('checkRun').addEventListener('click',runCheck);el('checkInput').addEventListener('input',runCheck);el('checkInputMode').addEventListener('change',runCheck);
        el('checkClear').addEventListener('click',()=>{el('checkInput').value='';runCheck();});
        runSize();runTwos();runUnicode();runCheck();
      })();
