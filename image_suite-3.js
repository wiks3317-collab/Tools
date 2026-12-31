(function(){
const $=id=>document.getElementById('cr_'+id);
let imgs=[],cur=0,R={x:0,y:0,w:0,h:0},ratio=null,lock=null;
const anc={x:null,y:null};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cv=$('cv'),ctx=cv.getContext('2d');

// CRC32
const CT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=u=>{let c=0xFFFFFFFF;for(const b of u)c=CT[(c^b)&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};

// 讀 PPI
function readPPI(buf,type){
  const d=new DataView(buf);
  try{
    if(d.getUint32(0)===0x89504E47){
      let p=8;
      while(p<d.byteLength-12){
        const len=d.getUint32(p),nm=d.getUint32(p+4);
        if(nm===0x70485973){ if(d.getUint8(p+16)===1)return[d.getUint32(p+8)*0.0254,d.getUint32(p+12)*0.0254]; return null}
        if(nm===0x49444154)return null;
        p+=12+len;
      }
    }else if(d.getUint16(0)===0xFFD8){
      let p=2;
      while(p<d.byteLength-4){
        const m=d.getUint16(p),len=d.getUint16(p+2);
        if(m===0xFFE0&&d.getUint32(p+4)===0x4A464946){
          const u=d.getUint8(p+11),xd=d.getUint16(p+12),yd=d.getUint16(p+14);
          if(u===1)return[xd,yd]; if(u===2)return[xd*2.54,yd*2.54]; return null;
        }
        if(m===0xFFDA)break; p+=2+len;
      }
    }
  }catch(e){}
  return null;
}
// 寫 PPI
function setPNG(u8,ppi){
  const ppm=Math.round(ppi[0]/0.0254),ppmy=Math.round(ppi[1]/0.0254);
  const c=new Uint8Array(21),dv=new DataView(c.buffer);
  dv.setUint32(0,9);c.set([0x70,0x48,0x59,0x73],4);dv.setUint32(8,ppm);dv.setUint32(12,ppmy);c[16]=1;
  dv.setUint32(17,crc(c.subarray(4,17)));
  const out=new Uint8Array(u8.length+21);
  out.set(u8.subarray(0,33));out.set(c,33);out.set(u8.subarray(33),54);return out;
}
function setJPG(u8,ppi){
  if(u8[2]===0xFF&&u8[3]===0xE0&&u8[6]===0x4A){
    const x=Math.round(ppi[0]),y=Math.round(ppi[1]);
    u8[13]=1;u8[14]=x>>8;u8[15]=x&255;u8[16]=y>>8;u8[17]=y&255;
  }
  return u8;
}

async function load(files){
  $('st').textContent='載入中…';
  for(const f of files){
    if(!f.type.startsWith('image/'))continue;
    try{
      const buf=await f.arrayBuffer();
      const bmp=await createImageBitmap(new Blob([buf],{type:f.type}));
      imgs.push({name:f.name,type:f.type,bmp,w:bmp.width,h:bmp.height,ppi:readPPI(buf,f.type)});
    }catch(e){console.error(e)}
  }
  $('st').textContent='';
  if(!imgs.length)return;
  if(!ratio){cur=0;const i=imgs[0];R={x:Math.round(i.w*.1),y:Math.round(i.h*.1),w:Math.round(i.w*.8),h:Math.round(i.h*.8)};sync(true);if(lock){if(lock.px)setSize(lock.w,lock.h);else fitLockR()}}
  $('go').disabled=false;render();
}
function sync(fromPx){
  const i=imgs[cur];
  if(fromPx&&i)ratio={x:R.x/i.w,y:R.y/i.h,w:R.w/i.w,h:R.h/i.h};
  $('x').value=R.x;$('y').value=R.y;$('w').value=R.w;$('h').value=R.h;
}
function rectFor(i){
  let r;
  if($('mode').value==='pct'){
    if(lock){
      // 鎖定比例：每張以相同寬度比例與中心位置取框，高度依比例算，確保每張都是精確比例
      let w=Math.round(ratio.w*i.w),h=Math.round(w/lock.r);
      const cx=(ratio.x+ratio.w/2)*i.w,cy=(ratio.y+ratio.h/2)*i.h;
      if(h>i.h){h=i.h;w=Math.round(h*lock.r)}
      if(w>i.w){w=i.w;h=Math.round(w/lock.r)}
      w=Math.max(1,w);h=Math.max(1,h);
      r={x:clamp(Math.round(cx-w/2),0,Math.max(0,i.w-w)),y:clamp(Math.round(cy-h/2),0,Math.max(0,i.h-h)),w,h};
    }else r={x:Math.round(ratio.x*i.w),y:Math.round(ratio.y*i.h),w:Math.round(ratio.w*i.w),h:Math.round(ratio.h*i.h)};
  }else{
    r={...R};
    if(lock){
      // 只有框「本身」比圖片大時才等比例縮小；否則維持尺寸，只把位置移進圖片內
      if(r.w>i.w||r.h>i.h){
        const k=Math.min(i.w/r.w,i.h/r.h);
        r.w=Math.max(1,Math.floor(r.w*k));r.h=Math.max(1,Math.round(r.w/lock.r));
        if(r.h>i.h){r.h=i.h;r.w=Math.max(1,Math.round(r.h*lock.r))}
      }
      r.x=clamp(r.x,0,Math.max(0,i.w-r.w));r.y=clamp(r.y,0,Math.max(0,i.h-r.h));
    }
  }
  if(anc.x||anc.y){
    r.w=Math.max(1,Math.min(i.w,r.w));r.h=Math.max(1,Math.min(i.h,r.h));
    if(anc.x==='l')r.x=0;else if(anc.x==='c')r.x=Math.round((i.w-r.w)/2);else if(anc.x==='r')r.x=i.w-r.w;
    if(anc.y==='t')r.y=0;else if(anc.y==='m')r.y=Math.round((i.h-r.h)/2);else if(anc.y==='b')r.y=i.h-r.h;
  }
  r.x=Math.max(0,Math.min(i.w-1,r.x));r.y=Math.max(0,Math.min(i.h-1,r.y));
  r.w=Math.max(1,Math.min(i.w-r.x,r.w));r.h=Math.max(1,Math.min(i.h-r.y,r.h));
  return r;
}
function render(){
  const i=imgs[cur];if(!i){cv.width=10;cv.height=10;cv.style.width='10px';$('list').textContent='尚未載入圖片';$('go').disabled=true;$('clr').disabled=true;return}$('clr').disabled=false;
  const pw=cv.parentElement.clientWidth;if(pw<=0)return;const maxW=Math.min(pw-30,760),s=Math.min(1,maxW/i.w);
  cv.width=i.w;cv.height=i.h;cv.style.width=i.w*s+'px';
  ctx.drawImage(i.bmp,0,0);
  const r=rectFor(i);
  if((anc.x||anc.y)&&(R.x!==r.x||R.y!==r.y)){R.x=r.x;R.y=r.y;sync(true)}
  ctx.fillStyle='rgba(0,0,0,.5)';
  ctx.fillRect(0,0,i.w,r.y);ctx.fillRect(0,r.y+r.h,i.w,i.h-r.y-r.h);
  ctx.fillRect(0,r.y,r.x,r.h);ctx.fillRect(r.x+r.w,r.y,i.w-r.x-r.w,r.h);
  ctx.strokeStyle='#ff3b30';ctx.lineWidth=Math.max(2,2/s);ctx.strokeRect(r.x,r.y,r.w,r.h);
  const L=$('list');L.innerHTML='';
  imgs.forEach((m,k)=>{
    const q=rectFor(m),d=document.createElement('div');
    d.className='cr-it'+(k===cur?' sel':'');
    d.innerHTML='<span></span><span>'+q.w+'×'+q.h+'</span>';
    d.firstChild.textContent=m.name;
    const x=document.createElement('span');x.textContent='✕';x.title='刪除這張';x.style.cssText='cursor:pointer;margin-left:8px;padding:0 4px';x.onclick=ev=>{ev.stopPropagation();del(k)};d.lastChild.appendChild(x);
    d.onclick=()=>{cur=k;render()};L.appendChild(d);
  });
}
// 拖曳
function del(k){imgs[k].bmp.close();imgs.splice(k,1);if(cur>k)cur--;else if(cur>=imgs.length)cur=Math.max(0,imgs.length-1);render()}
$('clr').onclick=()=>{if(!confirm('確定清除全部 '+imgs.length+' 張圖片？'))return;imgs.forEach(m=>m.bmp.close());imgs=[];cur=0;$('st').textContent='';render()};
let ds=null;
const pos=e=>{const b=cv.getBoundingClientRect(),i=imgs[cur];
  return{x:Math.max(0,Math.min(i.w,Math.round((e.clientX-b.left)*i.w/b.width))),y:Math.max(0,Math.min(i.h,Math.round((e.clientY-b.top)*i.h/b.height)))}};
let mv=null;
const inRect=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;
const canMove=()=>$('mvchk').checked;
cv.onpointerdown=e=>{
  if(!imgs.length)return;
  cv.setPointerCapture(e.pointerId);
  const p=pos(e),r=rectFor(imgs[cur]);
  if(canMove()&&inRect(p,r)){
    // 框內拖曳：移動（解除對齊，以目前實際位置為準）
    anc.x=anc.y=null;ancUI();
    R={...r};sync(true);
    mv={px:p.x,py:p.y,x:r.x,y:r.y};cv.style.cursor='grabbing';
  }else ds=p;
};
cv.onpointermove=e=>{
  if(!imgs.length)return;
  const p=pos(e);
  if(mv){
    const i=imgs[cur];
    R.x=clamp(mv.x+(p.x-mv.px),0,Math.max(0,i.w-R.w));
    R.y=clamp(mv.y+(p.y-mv.py),0,Math.max(0,i.h-R.h));
    sync(true);render();return;
  }
  if(!ds){cv.style.cursor=canMove()&&inRect(p,rectFor(imgs[cur]))?'move':'crosshair';return}
  if(anc.x||anc.y){anc.x=anc.y=null;ancUI()}
  if(lock){
    const i=imgs[cur],sx=p.x>=ds.x?1:-1,sy=p.y>=ds.y?1:-1;
    const mw=sx>0?i.w-ds.x:ds.x,mh=sy>0?i.h-ds.y:ds.y;
    let w=Math.abs(p.x-ds.x),h=Math.abs(p.y-ds.y);
    if(w>h*lock.r)h=w/lock.r;else w=h*lock.r;
    const k=Math.min(1,mw/Math.max(w,1e-9),mh/Math.max(h,1e-9));
    w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(w/lock.r));
    if(h>mh){h=Math.max(1,Math.floor(mh));w=Math.max(1,Math.round(h*lock.r))}
    if(w>mw){w=Math.max(1,Math.floor(mw));h=Math.max(1,Math.round(w/lock.r))}
    const x2=ds.x+sx*w,y2=ds.y+sy*h;
    R={x:Math.min(ds.x,x2),y:Math.min(ds.y,y2),w,h};
  }else R={x:Math.min(ds.x,p.x),y:Math.min(ds.y,p.y),w:Math.max(1,Math.abs(p.x-ds.x)),h:Math.max(1,Math.abs(p.y-ds.y))};
  sync(true);render();
};
cv.onpointerup=cv.onpointercancel=()=>{ds=null;mv=null;cv.style.cursor='crosshair'};

// ===== 對齊（靠左／置中／靠右、靠上／置中／靠下）=====
function ancUI(){
  document.querySelectorAll('#pane-crop [data-ax]').forEach(b=>b.classList.toggle('on',anc.x===b.dataset.ax));
  document.querySelectorAll('#pane-crop [data-ay]').forEach(b=>b.classList.toggle('on',anc.y===b.dataset.ay));
  $('actr').classList.toggle('on',anc.x==='c'&&anc.y==='m');
}
function applyAnc(){
  ancUI();
  if(imgs.length){const r=rectFor(imgs[cur]);R.x=r.x;R.y=r.y;sync(true);render()}
}
document.querySelectorAll('#pane-crop [data-ax]').forEach(b=>b.onclick=()=>{anc.x=anc.x===b.dataset.ax?null:b.dataset.ax;applyAnc()});
document.querySelectorAll('#pane-crop [data-ay]').forEach(b=>b.onclick=()=>{anc.y=anc.y===b.dataset.ay?null:b.dataset.ay;applyAnc()});
$('actr').onclick=()=>{const both=anc.x==='c'&&anc.y==='m';anc.x=both?null:'c';anc.y=both?null:'m';applyAnc()};
['x','y','w','h'].forEach(k=>$(k).oninput=()=>{
  if(k==='x'&&anc.x){anc.x=null;ancUI()}
  if(k==='y'&&anc.y){anc.y=null;ancUI()}
  R[k]=Math.max(k==='w'||k==='h'?1:0,parseInt($(k).value)||0);
  if(lock){
    if(k==='w')R.h=Math.max(1,Math.round(R.w/lock.r));
    else if(k==='h')R.w=Math.max(1,Math.round(R.h*lock.r));
    const i=imgs[cur];
    if(i){
      R.x=Math.min(R.x,i.w-1);R.y=Math.min(R.y,i.h-1);
      if(R.x+R.w>i.w){R.w=i.w-R.x;R.h=Math.max(1,Math.round(R.w/lock.r))}
      if(R.y+R.h>i.h){R.h=i.h-R.y;R.w=Math.max(1,Math.round(R.h*lock.r))}
    }
  }
  sync(true);render()});
$('mode').onchange=()=>{ if($('mode').value==='px'&&imgs[cur]){const r=rectFor(imgs[cur]);R=r;sync(true)} lockUI(); render()};
// 選檔
const drop=$('drop');
drop.onclick=e=>{if(e.target!==$('fi'))$('fi').click()};
$('fi').onchange=e=>{load([...e.target.files]);e.target.value=''};
Tools.dropzone(drop,$('fi'),{hover:'on'});
window.addEventListener('resize',render);

// ===== 常用裁切比例 =====
const RKEY='tools-crop-ratios',RMAX=12;
const PRESETS=[[1,1],[4,3],[3,4],[3,2],[2,3],[16,9],[9,16],[4,5],[21,9]];
const fmtN=n=>String(parseFloat(n.toFixed(2)));
const rkey=(w,h)=>fmtN(w)+':'+fmtN(h);
let mine=[];
try{
  const a=Tools.store.get(RKEY, []);
  if(Array.isArray(a))mine=a.filter(v=>Array.isArray(v)&&Number.isFinite(+v[0])&&Number.isFinite(+v[1])&&+v[0]>0&&+v[1]>0&&+v[0]<=9999&&+v[1]<=9999).slice(0,RMAX).map(v=>[+v[0],+v[1]]);
}catch(e){}
const saveMine=()=>{try{Tools.store.set(RKEY, mine)}catch(e){}};
const rmsg=t=>{$('rmsg').textContent=t||''};

function setLock(w,h){
  lock=w?{w,h,r:w/h,key:rkey(w,h)}:null;
  lockUI();
  if(lock&&imgs.length){fitLockR();render()}
}
// 以目前框面積為準，改成鎖定比例（中心不變），避免來回切換越縮越小
function fitLockR(){
  const i=imgs[cur];if(!i||!lock)return;
  const cx=R.x+R.w/2,cy=R.y+R.h/2;
  let w=Math.round(Math.sqrt(Math.max(1,R.w*R.h)*lock.r)),h=Math.round(w/lock.r);
  if(w>i.w){w=i.w;h=Math.round(w/lock.r)}
  if(h>i.h){h=i.h;w=Math.round(h*lock.r)}
  w=Math.max(1,w);h=Math.max(1,h);
  R={x:clamp(Math.round(cx-w/2),0,i.w-w),y:clamp(Math.round(cy-h/2),0,i.h-h),w,h};
  sync(true);
}
function chip(label,on,onclick,onremove){
  const b=document.createElement('button');
  b.type='button';b.className='chip-btn cr-chip'+(on?' on':'');
  b.appendChild(document.createTextNode(label));
  b.onclick=onclick;
  if(onremove){
    const x=document.createElement('span');x.className='x';x.textContent='✕';x.title='刪除這個比例';
    x.onclick=ev=>{ev.stopPropagation();onremove()};b.appendChild(x);
  }
  return b;
}
function lockUI(){
  const P=$('presets'),M=$('mine');P.innerHTML='';M.innerHTML='';
  P.appendChild(chip('自由',!lock,()=>{setLock(0,0);rmsg('')}));
  PRESETS.forEach(([w,h])=>P.appendChild(chip(w+':'+h,lock&&!lock.px&&lock.key===rkey(w,h),()=>{setLock(w,h);rmsg('')})));
  if(!mine.length){const e=document.createElement('span');e.className='hint';e.textContent='尚未儲存，輸入寬高後按「儲存」。';M.appendChild(e)}
  mine.forEach(([w,h],k)=>M.appendChild(chip(rkey(w,h),lock&&!lock.px&&lock.key===rkey(w,h),()=>{setLock(w,h);rmsg('')},()=>{mine.splice(k,1);saveMine();lockUI()})));
  const S=$('sizes');S.innerHTML='';
  if(!sizes.length){const e=document.createElement('span');e.className='hint';e.textContent='尚未儲存，輸入寬高或按「儲存目前框的尺寸」。';S.appendChild(e)}
  sizes.forEach(([w,h],k)=>S.appendChild(chip(w+'×'+h,lock&&lock.px&&lock.key===w+'×'+h,()=>{setSize(w,h);rmsg('')},()=>{sizes.splice(k,1);saveSizes();lockUI()})));
  $('rswap').disabled=!lock;
  $('lockinfo').textContent=lock&&lock.px
    ?'已套用尺寸 '+lock.key+' px（比例 '+rkey(lock.w,lock.h)+' 鎖定）：若圖片比這個尺寸小，會自動等比例縮小；可拖曳框調整位置。要自由調整請按「自由」。'
    :lock
    ?'已鎖定 '+lock.key+'：拖曳或輸入寬／高時自動維持比例（像素取整數，誤差最多 1 px）。'+($('mode').value==='pct'?'依比例模式下，每張圖以相同的寬度比例與中心位置取框，高度再依鎖定比例計算，所以解析度或長寬比不同的圖也會得到同樣的比例。':'')
    :'自由比例：可任意拖曳框選。';
}
$('rsave').onclick=()=>{
  const w=+$('rw').value,h=+$('rh').value;
  if(!(w>0&&h>0&&w<=9999&&h<=9999)){rmsg('請輸入 0.01～9999 之間的寬與高');return}
  const W=+fmtN(w),H=+fmtN(h);
  if(!(W>0&&H>0)){rmsg('比例太小，請調整數值');return}
  const key=rkey(W,H);
  if(!PRESETS.some(p=>rkey(p[0],p[1])===key)&&!mine.some(p=>rkey(p[0],p[1])===key)){
    if(mine.length>=RMAX){rmsg('最多儲存 '+RMAX+' 組，請先刪除一組');return}
    mine.push([W,H]);saveMine();rmsg('已儲存 '+key);
  }else rmsg(key+' 已存在，已直接套用');
  setLock(W,H);
};
['rw','rh'].forEach(k=>$(k).onkeydown=e=>{if(e.key==='Enter')$('rsave').click()});
$('rswap').onclick=()=>{if(!lock)return;if(lock.px)setSize(lock.h,lock.w);else setLock(lock.h,lock.w)};
$('rcur').onclick=()=>{
  if(!imgs.length){rmsg('請先載入圖片');return}
  const gcd=(a,b)=>b?gcd(b,a%b):a,a=Math.max(1,R.w),b=Math.max(1,R.h),g=gcd(a,b);
  let w=a/g,h=b/g;
  if(w>99||h>99){w=+(a/b).toFixed(2);h=1}
  $('rw').value=w;$('rh').value=h;rmsg('已填入 '+rkey(w,h)+'，可按「儲存」');
};
// ===== 常用尺寸（px）=====
const SKEY='tools-crop-sizes';
let sizes=[];
try{
  const a=Tools.store.get(SKEY, []);
  if(Array.isArray(a))sizes=a.filter(v=>Array.isArray(v)&&Number.isInteger(+v[0])&&Number.isInteger(+v[1])&&+v[0]>=1&&+v[1]>=1&&+v[0]<=20000&&+v[1]<=20000).slice(0,RMAX).map(v=>[+v[0],+v[1]]);
}catch(e){}
const saveSizes=()=>{try{Tools.store.set(SKEY, sizes)}catch(e){}};
// 套用精確的 寬×高；比預覽圖大就等比例縮小。尺寸是像素，所以自動切回「固定像素」
function setSize(W,H){
  lock={w:W,h:H,r:W/H,key:W+'×'+H,px:true};
  if($('mode').value!=='px')$('mode').value='px';
  lockUI();
  const i=imgs[cur];
  if(!i)return;
  const cx=R.x+R.w/2,cy=R.y+R.h/2;
  let w=W,h=H;
  if(w>i.w||h>i.h){
    const k=Math.min(i.w/w,i.h/h);
    w=Math.max(1,Math.floor(w*k));h=Math.max(1,Math.round(w/lock.r));
    if(h>i.h){h=i.h;w=Math.max(1,Math.round(h*lock.r))}
  }
  R={x:clamp(Math.round(cx-w/2),0,i.w-w),y:clamp(Math.round(cy-h/2),0,i.h-h),w,h};
  sync(true);render();
}
function addSize(W,H){
  if(!(Number.isInteger(W)&&Number.isInteger(H)&&W>=1&&H>=1&&W<=20000&&H<=20000)){rmsg('尺寸請輸入 1～20000 的整數像素');return}
  if(sizes.some(p=>p[0]===W&&p[1]===H))rmsg(W+'×'+H+' 已存在，已直接套用');
  else{
    if(sizes.length>=RMAX){rmsg('最多儲存 '+RMAX+' 組尺寸，請先刪除一組');return}
    sizes.push([W,H]);saveSizes();rmsg('已儲存 '+W+'×'+H+' px');
  }
  setSize(W,H);
}
$('ssave').onclick=()=>addSize(+$('sw').value,+$('sh').value);
['sw','sh'].forEach(k=>$(k).onkeydown=e=>{if(e.key==='Enter')$('ssave').click()});
$('scur').onclick=()=>{
  if(!imgs.length){rmsg('請先載入圖片');return}
  const r=rectFor(imgs[cur]);
  $('sw').value=r.w;$('sh').value=r.h;
  addSize(r.w,r.h);
};

lockUI();

// ===== 右側參數方框：可摺疊（狀態記在 localStorage）=====
(function(){
  const col=document.getElementById('cr_side');
  const secs=[...col.querySelectorAll(':scope > section')];
  const KEY='crop-panel-collapsed';
  const nameOf=sec=>sec.querySelector('h2').textContent.trim();
  let saved=[];
  try{const a=Tools.store.get(KEY, []);if(Array.isArray(a))saved=a}catch(e){}
  const save=()=>{try{Tools.store.set(KEY, secs.filter(x=>x.classList.contains('collapsed')).map(nameOf))}catch(e){}};
  const setC=(sec,c)=>{sec.classList.toggle('collapsed',c);sec.querySelector('h2').setAttribute('aria-expanded',String(!c))};
  secs.forEach(sec=>{
    const h=sec.querySelector('h2');if(!h)return;
    h.tabIndex=0;h.setAttribute('role','button');
    const toggle=()=>{setC(sec,!sec.classList.contains('collapsed'));save()};
    h.addEventListener('click',toggle);
    h.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}});
    setC(sec,saved.includes(nameOf(sec)));
  });
  const bar=document.createElement('div');bar.className='cr-sec-tools';
  bar.innerHTML='<button type="button" id="cr_open">全部展開</button><button type="button" id="cr_close">全部摺疊</button>';
  col.insertBefore(bar,col.firstChild);
  bar.querySelector('#cr_open').onclick=()=>{secs.forEach(x=>setC(x,false));save()};
  bar.querySelector('#cr_close').onclick=()=>{secs.forEach(x=>setC(x,true));save()};
})();

// 匯出
$('go').onclick=async()=>{
  $('go').disabled=true;
  const zip=new JSZip(),used={},q=Math.min(100,Math.max(50,+$('q').value||100))/100;
  for(let k=0;k<imgs.length;k++){
    const i=imgs[k],r=rectFor(i);
    $('st').textContent='處理中 '+(k+1)+'/'+imgs.length;
    const c=document.createElement('canvas');c.width=r.w;c.height=r.h;
    c.getContext('2d').drawImage(i.bmp,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
    const jpg=$('fmt').value==='keep'&&i.type==='image/jpeg';
    const blob=await new Promise(res=>c.toBlob(res,jpg?'image/jpeg':'image/png',q));
    let u8=new Uint8Array(await blob.arrayBuffer());
    if(i.ppi)u8=jpg?setJPG(u8,i.ppi):setPNG(u8,i.ppi);
    let base=i.name.replace(/\.[^.]+$/,'')+'_crop',n=base+(jpg?'.jpg':'.png');
    if(used[n]){n=base+'_'+(++used[n])+(jpg?'.jpg':'.png')}else used[n]=1;
    zip.file(n,u8);
  }
  $('st').textContent='打包中…';
  const z=await zip.generateAsync({type:'blob',compression:'STORE'});
  Tools.download(z,'cropped.zip');
  $('st').textContent='完成，共 '+imgs.length+' 張';$('go').disabled=false;
};

})();
