'use strict';
      /*ENGINE_START*/
/* ---------- 前 3 碼（鄉鎮市區）---------- */
const ZIP3_RAW = [
'臺北市|中正區100,大同區103,中山區104,松山區105,大安區106,萬華區108,信義區110,士林區111,北投區112,內湖區114,南港區115,文山區116',
'基隆市|仁愛區200,信義區201,中正區202,中山區203,安樂區204,暖暖區205,七堵區206',
'新北市|萬里區207,金山區208,板橋區220,汐止區221,深坑區222,石碇區223,瑞芳區224,平溪區226,雙溪區227,貢寮區228,新店區231,坪林區232,烏來區233,永和區234,中和區235,土城區236,三峽區237,樹林區238,鶯歌區239,三重區241,新莊區242,泰山區243,林口區244,蘆洲區247,五股區248,八里區249,淡水區251,三芝區252,石門區253',
'宜蘭縣|宜蘭市260,頭城鎮261,礁溪鄉262,壯圍鄉263,員山鄉264,羅東鎮265,三星鄉266,大同鄉267,五結鄉268,冬山鄉269,蘇澳鎮270,南澳鄉272',
'新竹市|東區300,北區300,香山區300',
'新竹縣|竹北市302,湖口鄉303,新豐鄉304,新埔鎮305,關西鎮306,芎林鄉307,寶山鄉308,竹東鎮310,五峰鄉311,橫山鄉312,尖石鄉313,北埔鄉314,峨眉鄉315',
'桃園市|中壢區320,平鎮區324,龍潭區325,楊梅區326,新屋區327,觀音區328,桃園區330,龜山區333,八德區334,大溪區335,復興區336,大園區337,蘆竹區338',
'苗栗縣|竹南鎮350,頭份市351,三灣鄉352,南庄鄉353,獅潭鄉354,後龍鎮356,通霄鎮357,苑裡鎮358,苗栗市360,造橋鄉361,頭屋鄉362,公館鄉363,大湖鄉364,泰安鄉365,銅鑼鄉366,三義鄉367,西湖鄉368,卓蘭鎮369',
'臺中市|中區400,東區401,南區402,西區403,北區404,北屯區406,西屯區407,南屯區408,太平區411,大里區412,霧峰區413,烏日區414,豐原區420,后里區421,石岡區422,東勢區423,和平區424,新社區426,潭子區427,大雅區428,神岡區429,大肚區432,沙鹿區433,龍井區434,梧棲區435,清水區436,大甲區437,外埔區438,大安區439',
'彰化縣|彰化市500,芬園鄉502,花壇鄉503,秀水鄉504,鹿港鎮505,福興鄉506,線西鄉507,和美鎮508,伸港鄉509,員林市510,社頭鄉511,永靖鄉512,埔心鄉513,溪湖鎮514,大村鄉515,埔鹽鄉516,田中鎮520,北斗鎮521,田尾鄉522,埤頭鄉523,溪州鄉524,竹塘鄉525,二林鎮526,大城鄉527,芳苑鄉528,二水鄉530',
'南投縣|南投市540,中寮鄉541,草屯鎮542,國姓鄉544,埔里鎮545,仁愛鄉546,名間鄉551,集集鎮552,水里鄉553,魚池鄉555,信義鄉556,竹山鎮557,鹿谷鄉558',
'雲林縣|斗南鎮630,大埤鄉631,虎尾鎮632,土庫鎮633,褒忠鄉634,東勢鄉635,臺西鄉636,崙背鄉637,麥寮鄉638,斗六市640,林內鄉643,古坑鄉646,莿桐鄉647,西螺鎮648,二崙鄉649,北港鎮651,水林鄉652,口湖鄉653,四湖鄉654,元長鄉655',
'嘉義市|東區600,西區600',
'嘉義縣|番路鄉602,梅山鄉603,竹崎鄉604,阿里山鄉605,中埔鄉606,大埔鄉607,水上鄉608,鹿草鄉611,太保市612,朴子市613,東石鄉614,六腳鄉615,新港鄉616,民雄鄉621,大林鎮622,溪口鄉623,義竹鄉624,布袋鎮625',
'臺南市|中西區700,東區701,南區702,北區704,安平區708,安南區709,永康區710,歸仁區711,新化區712,左鎮區713,玉井區714,楠西區715,南化區716,仁德區717,關廟區718,龍崎區719,官田區720,麻豆區721,佳里區722,西港區723,七股區724,將軍區725,學甲區726,北門區727,新營區730,後壁區731,白河區732,東山區733,六甲區734,下營區735,柳營區736,鹽水區737,善化區741,大內區742,山上區743,新市區744,安定區745',
'高雄市|新興區800,前金區801,苓雅區802,鹽埕區803,鼓山區804,旗津區805,前鎮區806,三民區807,楠梓區811,小港區812,左營區813,仁武區814,大社區815,東沙群島817,南沙群島819,岡山區820,路竹區821,阿蓮區822,田寮區823,燕巢區824,橋頭區825,梓官區826,彌陀區827,永安區828,湖內區829,鳳山區830,大寮區831,林園區832,鳥松區833,大樹區840,旗山區842,美濃區843,六龜區844,內門區845,杉林區846,甲仙區847,桃源區848,那瑪夏區849,茂林區851,茄萣區852',
'屏東縣|屏東市900,三地門鄉901,霧臺鄉902,瑪家鄉903,九如鄉904,里港鄉905,高樹鄉906,鹽埔鄉907,長治鄉908,麟洛鄉909,竹田鄉911,內埔鄉912,萬丹鄉913,潮州鎮920,泰武鄉921,來義鄉922,萬巒鄉923,崁頂鄉924,新埤鄉925,南州鄉926,林邊鄉927,東港鎮928,琉球鄉929,佳冬鄉931,新園鄉932,枋寮鄉940,枋山鄉941,春日鄉942,獅子鄉943,車城鄉944,牡丹鄉945,恆春鎮946,滿州鄉947',
'臺東縣|臺東市950,綠島鄉951,蘭嶼鄉952,延平鄉953,卑南鄉954,鹿野鄉955,關山鎮956,海端鄉957,池上鄉958,東河鄉959,成功鎮961,長濱鄉962,太麻里鄉963,金峰鄉964,大武鄉965,達仁鄉966',
'花蓮縣|花蓮市970,新城鄉971,秀林鄉972,吉安鄉973,壽豐鄉974,鳳林鎮975,光復鄉976,豐濱鄉977,瑞穗鄉978,萬榮鄉979,玉里鎮981,卓溪鄉982,富里鄉983',
'澎湖縣|馬公市880,西嶼鄉881,望安鄉882,七美鄉883,白沙鄉884,湖西鄉885',
'金門縣|金沙鎮890,金湖鎮891,金寧鄉892,金城鎮893,烈嶼鄉894,烏坵鄉896',
'連江縣|南竿鄉209,北竿鄉210,莒光鄉211,東引鄉212'
];
const ZIP3 = {}; const COUNTIES = [];
ZIP3_RAW.forEach(l=>{ const [c,ds]=l.split('|'); COUNTIES.push(c); ZIP3[c]=ds.split(',').map(x=>{const m=x.match(/^(.*?)(\d{3})$/); return [m[1],m[2]];}); });

/* ---------- 文字正規化 ---------- */
const CNN = {零:0,〇:0,一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
function cn2num(s){
  if(/^\d+$/.test(s)) return +s;
  if(/[十百]/.test(s)){
    let total=0, cur=0;
    for(const ch of s){
      if(ch==='百'){ total+=(cur||1)*100; cur=0; }
      else if(ch==='十'){ total+=(cur||1)*10; cur=0; }
      else if(ch in CNN){ cur=CNN[ch]; }
    }
    return total+cur;
  }
  let v=''; for(const ch of s){ if(ch in CNN) v+=CNN[ch]; }
  return v===''?NaN:+v;
}
function num2cn(n){
  const d=['','一','二','三','四','五','六','七','八','九'];
  if(n<10) return d[n]; if(n===10) return '十';
  if(n<20) return '十'+d[n-10];
  if(n<100) return d[Math.floor(n/10)]+'十'+d[n%10];
  return String(n);
}
function norm(s){
  s=String(s==null?'':s)
    .replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0))
    .replace(/\u3000/g,' ').replace(/\s+/g,'')
    .replace(/臺/g,'台').replace(/巿/g,'市').replace(/峯/g,'峰');
  s=s.replace(/(\d)[-ー–—](\d)/g,'$1之$2').replace(/~/g,'至');
  return s;
}
function normAddr(s){
  s=norm(s);
  s=s.replace(/第([一二三四五六七八九十]+)段/g,'$1段').replace(/第?(\d+)段/g,(m,d)=>num2cn(+d)+'段');
  return s;
}
function cnFix(t){
  return t.replace(/([零〇一二三四五六七八九十百]+)(?=之|巷|弄|號|樓|F|f)/g,m=>{const v=cn2num(m);return isNaN(v)?m:String(v);});
}
const COUNTY_BY_NORM = {}; COUNTIES.forEach(c=>COUNTY_BY_NORM[norm(c)]=c);
const DIST_SET = new Set(); COUNTIES.forEach(c=>ZIP3[c].forEach(d=>DIST_SET.add(norm(d[0]))));

/* ---------- 門牌範圍解析 ---------- */
function cmp(a,b){ for(let i=0;i<3;i++){ if(a[i]<b[i]) return -1; if(a[i]>b[i]) return 1; } return 0; }
function parseRange(t){
  let s=norm(t);
  const out={par:'all',lo:null,hi:null,fmin:null,fmax:null,note:'',all:false};
  s=s.replace(/[（(]([^）)]*)[）)]/g,(m,a)=>{out.note+=a;return '';});
  s=s.replace(/(\d+)樓(以上|以下)?/g,(m,n,d)=>{n=+n; if(d==='以下') out.fmax=n; else if(d==='以上') out.fmin=n; else {out.fmin=n;out.fmax=n;} return '';});
  const m=s.match(/^(單|雙|連|全)/);
  if(m){ out.par=(m[1]==='單'||m[1]==='雙')?m[1]:'all'; s=s.slice(1); }
  s=s.replace(/^全/,'');
  if(s===''||s==='全部'){ out.all=true; return out; }
  const ep=(x,fallbackUnit)=>{
    const g=x.match(/(\d+)(?:之(\d+))?(號|巷|弄)?/); if(!g) return null;
    const u=g[3]||fallbackUnit||'號';
    return {n:+g[1],sub:g[2]?+g[2]:0,unit:u==='號'?0:1,incl:/含附號/.test(x)};
  };
  const lo=e=>[e.n,e.unit,e.sub];
  const hi=e=>[e.n,e.unit,(e.incl||e.unit===1)?Infinity:e.sub];
  const parts=s.split('至');
  if(parts.length>=2){
    const u2=(parts[1].match(/(號|巷|弄)/)||[])[1];
    const a=ep(parts[0],u2), b=ep(parts[1]);
    if(a) out.lo=lo(a); if(b) out.hi=hi(b);
  } else if(/以上/.test(s)){ const a=ep(s); if(a) out.lo=lo(a); }
  else if(/以下/.test(s)){ const a=ep(s); if(a) out.hi=hi(a); }
  else { const a=ep(s); if(a){ out.lo=lo(a); out.hi=hi(a);} }
  return out;
}
const RCACHE=new WeakMap();
function rangeOf(rec){ let p=RCACHE.get(rec); if(!p){ p=parseRange(rec[1]); RCACHE.set(rec,p);} return p; }

/* ---------- 地址解析 ---------- */
function parseTail(tail){
  const t=cnFix(tail);
  let floor=null;
  const fb=t.match(/地下(\d+)樓?|B(\d+)/i);
  if(fb) floor=-(+(fb[1]||fb[2]));
  else { const f=t.match(/(\d+)(?:樓|F)/i); if(f) floor=+f[1]; }
  const l=t.match(/(\d+)巷/), al=t.match(/(\d+)弄/), n=t.match(/(\d+)(?:之(\d+))?號/);
  return {lane:l?+l[1]:null, alley:al?+al[1]:null, no:n?+n[1]:null, sub:n&&n[2]?+n[2]:0, floor};
}
const RIDX=new WeakMap();
function roadIndex(d){
  let x=RIDX.get(d);
  if(!x){ x=Object.keys(d.r).map(k=>({name:k,n:normAddr(k)})).sort((a,b)=>b.n.length-a.n.length); RIDX.set(d,x); }
  return x;
}
function findRoad(d,rest){
  if(!d||!d.r) return null;
  const idx=roadIndex(d);
  const t1=rest.replace(/\d+鄰/g,'');
  const t2=t1.replace(/^[^路街道巷弄號段\d]{1,4}?[里村]/,'');
  for(const t of [rest,t1,t2]){
    for(const r of idx){ if(r.n && t.startsWith(r.n)) return {name:r.name,tail:t.slice(r.n.length)}; }
  }
  return null;
}
function pick(recs,a){
  const hasPos=a.no!=null||a.lane!=null;
  if(!hasPos) return {status:recs.length===1?'exact':'needNumber',picks:recs.slice()};
  const key=a.lane!=null?[a.lane,1,0]:[a.no,0,a.sub||0];
  const par=a.lane!=null?a.lane:a.no;
  const sure=[], unsure=[];
  for(const r of recs){
    const p=rangeOf(r);
    if(p.par==='單'&&par%2===0) continue;
    if(p.par==='雙'&&par%2===1) continue;
    if(p.lo&&cmp(key,p.lo)<0) continue;
    if(p.hi&&cmp(key,p.hi)>0) continue;
    const hasF=p.fmin!=null||p.fmax!=null;
    const score=(p.par!=='all'?1:0)+((p.lo||p.hi)?2:0)+(hasF?1:0);
    if(hasF){
      if(a.floor==null){ unsure.push({r,score}); continue; }
      if((p.fmin!=null&&a.floor<p.fmin)||(p.fmax!=null&&a.floor>p.fmax)) continue;
    }
    sure.push({r,score});
  }
  let top=[];
  if(sure.length){ const m=Math.max(...sure.map(x=>x.score)); top=sure.filter(x=>x.score===m).map(x=>x.r); }
  if(unsure.length) return {status:'needFloor',picks:top.concat(unsure.map(x=>x.r)),base:top};
  if(!top.length) return {status:'none',picks:[]};
  const zs=new Set(top.map(r=>r[0]));
  return {status:zs.size>1?'multi':'exact',picks:top};
}
function districtList(db,county){
  const base=(ZIP3[county]||[]).map(x=>[x[0],x[1]]);
  const have=new Set(base.map(x=>norm(x[0])));
  const dc=db&&db.c&&db.c[county];
  if(dc) Object.keys(dc).forEach(k=>{ if(!have.has(norm(k))){ const z=dc[k].z||''; base.push([k,z]); }});
  return base;
}
function dbDistrict(db,county,district){
  const dc=db&&db.c&&db.c[county]; if(!dc) return null;
  if(dc[district]) return dc[district];
  const nd=norm(district);
  for(const k of Object.keys(dc)) if(norm(k)===nd) return dc[k];
  return null;
}
function locate(raw,db){
  let s=normAddr(raw);
  s=s.replace(/^\d{3,6}(?=\D)/,'').replace(/^(台灣省|台灣)/,'');
  if(!s) return {ok:false,msg:'請輸入地址'};
  let county=null,cidx=-1,clen=0;
  for(const c of COUNTIES){ const cn=norm(c); const i=s.indexOf(cn); if(i>=0&&(cidx<0||i<cidx)){county=c;cidx=i;clen=cn.length;} }
  const rest=county?s.slice(cidx+clen):s;
  const pool=county?[county]:COUNTIES;
  let cands=[];
  for(const c of pool) for(const [d,z] of districtList(db,c)){
    const dn=norm(d); const i=rest.indexOf(dn);
    if(i>=0) cands.push({county:c,district:d,zip3:z,i,len:dn.length});
  }
  if(cands.length){
    const minI=Math.min(...cands.map(x=>x.i)); cands=cands.filter(x=>x.i===minI);
    const maxL=Math.max(...cands.map(x=>x.len)); cands=cands.filter(x=>x.len===maxL);
  }
  // 沒寫鄉鎮市區：在該縣市內用路名找
  if(!cands.length){
    if(!county) return {ok:false,msg:'看不出縣市與鄉鎮市區，請至少寫到「縣市＋區」。'};
    if(!db) return {ok:false,msg:'地址裡找不到鄉鎮市區。'};
    const found=[];
    for(const [d,z] of districtList(db,county)){
      const dd=dbDistrict(db,county,d); const fr=findRoad(dd,rest);
      if(fr) found.push({county,district:d,zip3:z,road:fr});
    }
    if(!found.length) return {ok:false,msg:'地址裡找不到鄉鎮市區，也無法由路名判斷。'};
    cands=found; return finish(cands,rest,db,true);
  }
  const after=cands.map(c=>Object.assign({},c,{after:rest.slice(c.i+c.len)}));
  return finish(after,null,db,false);
}
function finish(cands,restAll,db,byRoad){
  const out=[];
  for(const c of cands){
    const tail0=byRoad?restAll:c.after;
    const dd=dbDistrict(db,c.county,c.district);
    const fr=byRoad?c.road:findRoad(dd,tail0);
    out.push({county:c.county,district:c.district,zip3:c.zip3,dd,road:fr,tail0});
  }
  let use=out;
  const withRoad=out.filter(x=>x.road);
  if(withRoad.length) use=withRoad;
  if(use.length>1){
    return {ok:true,ambiguous:true,list:use.map(x=>({county:x.county,district:x.district,zip3:x.zip3,road:x.road&&x.road.name}))};
  }
  const x=use[0];
  const res={ok:true,county:x.county,district:x.district,zip3:x.zip3,hasDB:!!x.dd,road:null,a:null,pick:null,recs:null};
  if(x.road){
    res.road=x.road.name;
    res.a=parseTail(x.road.tail);
    res.recs=x.dd.r[x.road.name];
    res.pick=pick(res.recs,res.a);
  } else if(x.dd){
    res.a=parseTail(x.tail0);
    res.roadMissing=true;
  } else {
    res.a=parseTail(x.tail0);
  }
  return res;
}

/* ---------- 匯入：分隔、欄位偵測、建庫 ---------- */
function parseDelim(text,delim){
  const rows=[]; let row=[],cur='',q=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){ if(ch==='"'){ if(text[i+1]==='"'){cur+='"';i++;} else q=false; } else cur+=ch; }
    else if(ch==='"'&&cur==='') q=true;
    else if(ch===delim){ row.push(cur);cur=''; }
    else if(ch==='\n'||ch==='\r'){ if(ch==='\r'&&text[i+1]==='\n') i++; row.push(cur);cur=''; if(row.length>1||row[0]!=='') rows.push(row); row=[]; }
    else cur+=ch;
  }
  if(cur!==''||row.length){ row.push(cur); rows.push(row); }
  return rows;
}
function parseTextRows(text){
  text=text.replace(/^\uFEFF/,'');
  const lines=text.split(/\r?\n/).filter(l=>l.trim()!=='').slice(0,8);
  let best=null,bc=0;
  for(const d of [',','\t','|',';']){
    const counts=lines.map(l=>l.split(d).length-1);
    const mn=Math.min(...counts); if(mn>bc){bc=mn;best=d;}
  }
  if(best) return parseDelim(text,best);
  return text.split(/\r?\n/).filter(l=>l.trim()!=='').map(l=>l.trim().split(/[ \u3000]{2,}|\t/));
}
function rowsFromObjects(arr){
  const keys=[]; const seen=new Set();
  arr.slice(0,500).forEach(o=>Object.keys(o).forEach(k=>{ if(!seen.has(k)){seen.add(k);keys.push(k);} }));
  return [keys].concat(arr.map(o=>keys.map(k=>o[k]==null?'':String(o[k]))));
}
function parseDBF(buf){
  const dv=new DataView(buf);
  const n=dv.getUint32(4,true), hl=dv.getUint16(8,true), rl=dv.getUint16(10,true);
  const dec=new TextDecoder('big5'); const fields=[]; let off=1;
  for(let p=32; p<hl-1 && dv.getUint8(p)!==0x0D; p+=32){
    const nm=new TextDecoder('ascii').decode(new Uint8Array(buf,p,11)).replace(/\0.*$/,'');
    const len=dv.getUint8(p+16); fields.push({nm,off,len}); off+=len;
  }
  const rows=[fields.map(f=>f.nm)];
  for(let i=0;i<n;i++){
    const b=hl+i*rl; if(b+rl>buf.byteLength) break;
    if(dv.getUint8(b)===0x2A) continue;
    rows.push(fields.map(f=>dec.decode(new Uint8Array(buf,b+f.off,f.len)).replace(/\0/g,'').trim()));
  }
  return rows;
}
const ROLES=[['zip','郵遞區號（6碼）'],['county','縣市'],['district','鄉鎮市區'],['road','路街名'],['range','門牌範圍'],['seg','投遞局／區段名稱'],['note','備註／大宗戶註記'],['addr','完整地址（縣市＋區＋路）']];
function sniff(rows){
  const first=rows[0]||[];
  const hasHeader=!first.some(c=>/^\d{5,6}$/.test(String(c).trim()));
  const body=(hasHeader?rows.slice(1):rows).slice(0,300);
  const ncol=Math.max(0,...rows.slice(0,50).map(r=>r.length));
  const frac=(i,fn)=>{ let k=0; body.forEach(r=>{ if(fn(String(r[i]==null?'':r[i]).trim())) k++; }); return body.length?k/body.length:0; };
  const sc={zip:[],county:[],district:[],road:[],range:[],addr:[]};
  for(let i=0;i<ncol;i++){
    sc.zip[i]=frac(i,v=>/^\d{6}$/.test(v))||frac(i,v=>/^\d{5,6}$/.test(v))*0.6;
    sc.county[i]=frac(i,v=>!!COUNTY_BY_NORM[norm(v)]);
    sc.district[i]=frac(i,v=>DIST_SET.has(norm(v)));
    sc.range[i]=frac(i,v=>/^(單|雙|連|全)/.test(v)||/(號|巷)(以上|以下)?/.test(v));
    sc.addr[i]=frac(i,v=>{const n=norm(v);return n.length>5&&COUNTIES.some(c=>n.startsWith(norm(c)));});
    sc.road[i]=frac(i,v=>/[路街道巷村里段]/.test(v)&&!/^(單|雙|連|全)/.test(v)&&v.length<=20);
  }
  const map={}; const used=new Set();
  const hmap={zip:/郵遞區號|郵遞|區號|zip|postal/i,county:/縣市|縣|city|county/i,district:/鄉鎮|區域|^區$|town|district|area/i,seg:/區段|投遞局|郵局/i,road:/路街|路名|街|road|street/i,range:/範圍|門牌|range|scope/i,note:/備註|大宗|機關|note|remark/i};
  if(hasHeader){
    first.forEach((h,i)=>{
      for(const k of ['zip','range','road','county','district','seg','note']){
        if(!map[k]&&!used.has(i)&&hmap[k].test(String(h))){ map[k]=i; used.add(i); break; }
      }
    });
    // 標題猜錯時以內容為準
    if(map.zip!=null&&sc.zip[map.zip]<0.5){ used.delete(map.zip); delete map.zip; }
    if(map.range!=null&&sc.range[map.range]<0.3){ used.delete(map.range); delete map.range; }
  }
  const best=(k,min)=>{ let bi=-1,bv=min; sc[k].forEach((v,i)=>{ if(!used.has(i)&&v>bv){bv=v;bi=i;} }); if(bi>=0){ map[k]=bi; used.add(bi);} };
  if(map.zip==null) best('zip',0.5);
  if(map.range==null) best('range',0.4);
  if(map.county==null) best('county',0.5);
  if(map.district==null) best('district',0.5);
  if(map.county==null&&map.district==null) best('addr',0.5);
  if(map.road==null) best('road',0.3);
  return {hasHeader,map,ncol};
}
function labelCols(rows,hasHeader,ncol){
  const out=[];
  for(let i=0;i<ncol;i++){
    const h=hasHeader?String(rows[0][i]||''):'';
    const s=String((hasHeader?rows[1]:rows[0])?.[i]??'').slice(0,12);
    out.push('第'+(i+1)+'欄'+(h?'「'+h+'」':'')+(s?'（'+s+'）':''));
  }
  return out;
}
function canonCounty(v){ const n=norm(v); return COUNTY_BY_NORM[n]||String(v).trim(); }
function canonDistrict(county,v){
  const n=norm(v); const list=ZIP3[county]||[];
  for(const d of list) if(norm(d[0])===n) return d[0];
  return String(v).trim();
}
function splitAddr(v){
  const n=normAddr(v);
  for(const c of COUNTIES){ const cn=norm(c);
    if(n.startsWith(cn)){
      const r=n.slice(cn.length);
      for(const [d] of ZIP3[c]){ const dn=norm(d); if(r.startsWith(dn)) return {county:c,district:d,road:r.slice(dn.length)}; }
      return {county:c,district:'',road:r};
    }
  }
  return null;
}
async function buildDB(rows,map,hasHeader,progress){
  const data=hasHeader?rows.slice(1):rows;
  const db={v:1,built:new Date().toISOString(),n:0,c:{}};
  const seen=new Set(); let bad=0;
  const get=(r,k)=>map[k]==null?'':String(r[map[k]]==null?'':r[map[k]]).trim();
  for(let i=0;i<data.length;i++){
    const r=data[i];
    let zip=get(r,'zip').replace(/\D/g,'');
    let county=get(r,'county'),district=get(r,'district'),road=get(r,'road');
    const range=get(r,'range').replace(/\s+/g,' ');
    const note=get(r,'note'), seg=get(r,'seg');
    if(map.addr!=null&&(!county||!district)){
      const sp=splitAddr(get(r,'addr'));
      if(sp){ county=county||sp.county; district=district||sp.district; if(!road) road=sp.road; }
    }
    if(zip.length!==6||!county){ bad++; continue; }
    county=canonCounty(county);
    district=canonDistrict(county,district||zip.slice(0,3));
    if(!district){ bad++; continue; }
    const k=zip+'|'+county+district+'|'+road+'|'+range+'|'+note+'|'+seg;
    if(seen.has(k)) continue; seen.add(k);
    const cc=db.c[county]||(db.c[county]={});
    const dd=cc[district]||(cc[district]={z:zip.slice(0,3),r:{}});
    const rr=dd.r[road]||(dd.r[road]=[]);
    rr.push(seg?[zip,range,note,seg]:note?[zip,range,note]:[zip,range]);
    db.n++;
    if(progress&&i%20000===0){ progress(i/data.length); await new Promise(f=>setTimeout(f)); }
  }
  db.bad=bad;
  return db;
}

/* ---------- 中英地址翻譯 ---------- */
function enKey(s){
  s=String(s==null?'':s).toLowerCase(); let sec='';
  s=s.replace(/,?\s*sec\.?\s*(\d+)/,(m,n)=>{sec='sec'+n;return ' ';});
  return s.replace(/[^a-z0-9]/g,'')+sec;
}
const EN_COUNTY=['Taipei City','Keelung City','New Taipei City','Yilan County','Hsinchu City','Hsinchu County','Taoyuan City','Miaoli County','Taichung City','Changhua County','Nantou County','Yunlin County','Chiayi City','Chiayi County','Tainan City','Kaohsiung City','Pingtung County','Taitung County','Hualien County','Penghu County','Kinmen County','Lienchiang County'];
const EN_D_RAW=[
'Zhongzheng,Datong,Zhongshan,Songshan,Daan,Wanhua,Xinyi,Shilin,Beitou,Neihu,Nangang,Wenshan',
'Renai,Xinyi,Zhongzheng,Zhongshan,Anle,Nuannuan,Qidu',
'Wanli,Jinshan,Banqiao,Xizhi,Shenkeng,Shiding,Ruifang,Pingxi,Shuangxi,Gongliao,Xindian,Pinglin,Wulai,Yonghe,Zhonghe,Tucheng,Sanxia,Shulin,Yingge,Sanchong,Xinzhuang,Taishan,Linkou,Luzhou,Wugu,Bali,Tamsui,Sanzhi,Shimen',
'Yilan,Toucheng,Jiaoxi,Zhuangwei,Yuanshan,Luodong,Sanxing,Datong,Wujie,Dongshan,Suao,Nanao',
'East,North,Xiangshan',
'Zhubei,Hukou,Xinfeng,Xinpu,Guanxi,Qionglin,Baoshan,Zhudong,Wufeng,Hengshan,Jianshi,Beipu,Emei',
'Zhongli,Pingzhen,Longtan,Yangmei,Xinwu,Guanyin,Taoyuan,Guishan,Bade,Daxi,Fuxing,Dayuan,Luzhu',
'Zhunan,Toufen,Sanwan,Nanzhuang,Shitan,Houlong,Tongxiao,Yuanli,Miaoli,Zaoqiao,Touwu,Gongguan,Dahu,Taian,Tongluo,Sanyi,Xihu,Zhuolan',
'Central,East,South,West,North,Beitun,Xitun,Nantun,Taiping,Dali,Wufeng,Wuri,Fengyuan,Houli,Shigang,Dongshi,Heping,Xinshe,Tanzi,Daya,Shengang,Dadu,Shalu,Longjing,Wuqi,Qingshui,Dajia,Waipu,Daan',
'Changhua,Fenyuan,Huatan,Xiushui,Lukang,Fuxing,Xianxi,Hemei,Shengang,Yuanlin,Shetou,Yongjing,Puxin,Xihu,Dacun,Puyan,Tianzhong,Beidou,Tianwei,Pitou,Xizhou,Zhutang,Erlin,Dacheng,Fangyuan,Ershui',
'Nantou,Zhongliao,Caotun,Guoxing,Puli,Renai,Mingjian,Jiji,Shuili,Yuchi,Xinyi,Zhushan,Lugu',
'Dounan,Dapi,Huwei,Tuku,Baozhong,Dongshi,Taixi,Lunbei,Mailiao,Douliu,Linnei,Gukeng,Citong,Xiluo,Erlun,Beigang,Shuilin,Kouhu,Sihu,Yuanchang',
'East,West',
'Fanlu,Meishan,Zhuqi,Alishan,Zhongpu,Dapu,Shuishang,Lucao,Taibao,Puzi,Dongshi,Liujiao,Xingang,Minxiong,Dalin,Xikou,Yizhu,Budai',
'West Central,East,South,North,Anping,Annan,Yongkang,Guiren,Xinhua,Zuozhen,Yujing,Nanxi,Nanhua,Rende,Guanmiao,Longqi,Guantian,Madou,Jiali,Xigang,Qigu,Jiangjun,Xuejia,Beimen,Xinying,Houbi,Baihe,Dongshan,Liujia,Xiaying,Liuying,Yanshui,Shanhua,Danei,Shanshang,Xinshi,Anding',
'Xinxing,Qianjin,Lingya,Yancheng,Gushan,Qijin,Qianzhen,Sanmin,Nanzi,Xiaogang,Zuoying,Renwu,Dashe,Dongsha Islands,Nansha Islands,Gangshan,Luzhu,Alian,Tianliao,Yanchao,Qiaotou,Ziguan,Mituo,Yongan,Hunei,Fengshan,Daliao,Linyuan,Niaosong,Dashu,Qishan,Meinong,Liugui,Neimen,Shanlin,Jiaxian,Taoyuan,Namaxia,Maolin,Qieding',
'Pingtung,Sandimen,Wutai,Majia,Jiuru,Ligang,Gaoshu,Yanpu,Changzhi,Linluo,Zhutian,Neipu,Wandan,Chaozhou,Taiwu,Laiyi,Wanluan,Kanding,Xinpi,Nanzhou,Linbian,Donggang,Liuqiu,Jiadong,Xinyuan,Fangliao,Fangshan,Chunri,Shizi,Checheng,Mudan,Hengchun,Manzhou',
'Taitung,Ludao,Lanyu,Yanping,Beinan,Luye,Guanshan,Haiduan,Chishang,Donghe,Chenggong,Changbin,Taimali,Jinfeng,Dawu,Daren',
'Hualien,Xincheng,Xiulin,Jian,Shoufeng,Fenglin,Guangfu,Fengbin,Ruisui,Wanrong,Yuli,Zhuoxi,Fuli',
'Magong,Xiyu,Wangan,Qimei,Baisha,Huxi',
'Jinsha,Jinhu,Jinning,Jincheng,Lieyu,Wuqiu',
'Nangan,Beigan,Juguang,Dongyin'
];
const EN_DIST={};
COUNTIES.forEach((c,i)=>{
  const b=EN_D_RAW[i].split(',');
  EN_DIST[c]=ZIP3[c].map((d,j)=>{
    const z=d[0]; if(/群島$/.test(z)) return b[j];
    const l=z.slice(-1);
    return b[j]+(l==='區'?' Dist.':(l==='鄉'||l==='鎮')?' Township':' City');
  });
});
const EN_COUNTY_REV={}; COUNTIES.forEach((c,i)=>EN_COUNTY_REV[enKey(EN_COUNTY[i])]=c);
const EN_DIST_REV={};
COUNTIES.forEach(c=>ZIP3[c].forEach((d,j)=>{ const k=enKey(EN_DIST[c][j]); (EN_DIST_REV[k]=EN_DIST_REV[k]||[]).push({county:c,district:d[0]}); }));

let ROADEN={}, ROADREV={}, ROADPSEUDO={r:{}}, ROADN=0;
function setRoadDict(pairs){
  ROADEN={}; ROADREV={}; ROADN=0;
  for(const [zh,en] of pairs){
    const z=String(zh||'').trim(), e=String(en||'').trim(); if(!z||!e||ROADEN[z]) continue;
    ROADEN[z]=e; ROADN++;
    const k=enKey(e); (ROADREV[k]=ROADREV[k]||[]).push(z);
  }
  ROADPSEUDO={r:ROADEN};
}
function fixSec(en){ const m=en.match(/^(.*?),?\s+(Sec\.\s*\d+)$/); return m?m[2]+', '+m[1]:en; }
function cnPrefix(s){
  let county=null,cidx=-1,clen=0;
  for(const c of COUNTIES){ const cn=norm(c); const i=s.indexOf(cn); if(i>=0&&(cidx<0||i<cidx)){county=c;cidx=i;clen=cn.length;} }
  return {county,rest:county?s.slice(cidx+clen):s};
}
function zhToEn(raw,db){
  let s=normAddr(raw).replace(/^\d{3,6}(?=\D)/,'').replace(/^(台灣省|台灣)/,'');
  if(!s) return {ok:false,msg:'請輸入地址'};
  const {county,rest}=cnPrefix(s);
  let cands=[];
  for(const c of (county?[county]:COUNTIES)) for(const [d,z] of ZIP3[c]){
    const dn=norm(d); const i=rest.indexOf(dn); if(i>=0) cands.push({county:c,district:d,zip3:z,i,len:dn.length});
  }
  if(cands.length){ const mi=Math.min(...cands.map(x=>x.i)); cands=cands.filter(x=>x.i===mi); const ml=Math.max(...cands.map(x=>x.len)); cands=cands.filter(x=>x.len===ml); }
  if(!cands.length) return {ok:false,msg:'看不出縣市與鄉鎮市區，請至少寫到「縣市＋區」。'};
  if(cands.length>1) return {ok:true,ambiguous:true,list:cands.map(x=>x.county+x.district)};
  const c=cands[0], after=rest.slice(c.i+c.len);
  const ci=COUNTIES.indexOf(c.county), di=ZIP3[c.county].findIndex(d=>d[0]===c.district);
  const enC=EN_COUNTY[ci], enD=EN_DIST[c.county][di];
  const fr=findRoad(ROADPSEUDO,after);
  const warn=[];
  let roadEn, tail;
  if(fr){ roadEn=fixSec(ROADEN[fr.name]); tail=fr.tail; }
  else {
    const m=after.match(/^(.*?(?:路|街|大道|道)(?:[一二三四五六七八九十]+段)?)/);
    roadEn=m?m[1]:''; tail=m?after.slice(m[1].length):after;
    warn.push(ROADN?'路名「'+(roadEn||'?')+'」在英譯對照表中查不到，英文欄位保留中文，請手動補上。':'尚未匯入路名中英對照，英文路名無法翻譯。');
  }
  const a=parseTail(tail);
  let zip=c.zip3, zipNote='前 3 碼';
  if(db){ try{ const L=locate(raw,db); if(L.ok&&!L.ambiguous&&L.pick&&L.pick.status==='exact'){ zip=L.pick.picks[0][0]; zipNote='3+3'; } }catch(e){} }
  const parts=[];
  if(a.floor!=null) parts.push(a.floor<0?'B'+(-a.floor)+'F.':a.floor+'F.');
  if(a.no!=null) parts.push('No. '+a.no+(a.sub?'-'+a.sub:''));
  if(a.alley!=null) parts.push('Aly. '+a.alley);
  if(a.lane!=null) parts.push('Ln. '+a.lane);
  if(roadEn) parts.push(roadEn);
  parts.push(enD); parts.push(enC+' '+zip);
  parts.push('Taiwan (R.O.C.)');
  return {ok:true,en:parts.join(', '),zip,zipNote,warn,county:c.county,district:c.district};
}
function enToZh(raw,db){
  let s=String(raw).replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
  s=s.replace(/Taiwan\s*\(?\s*R\.?\s*O\.?\s*C\.?\s*\)?/ig,'').replace(/\bTaiwan\b/ig,'');
  s=s.replace(/\b(Rd\.|St\.|Ave\.|Blvd\.|Dist\.|Township|City|County)(?=\s+[A-Za-z0-9])/g,'$1,');
  s=s.replace(/\b(No\.|Ln\.|Aly\.|Sec\.)\s*(\d+(?:\s*-\s*\d+)?)(?=\s+[A-Za-z])/g,'$1 $2,').replace(/\b(B?\d+F\.?)(?=\s+[A-Za-z])/gi,'$1,');
  s=s.replace(/\s*\b(No\.|Ln\.|Aly\.|Sec\.)/g,', $1').replace(/,\s*,/g,',');
  const toks=s.split(',').map(x=>x.trim()).filter(Boolean);
  if(!ROADN) return {ok:false,msg:'尚未匯入路名中英對照，無法把英文路名翻回中文。請到「資料庫」匯入。'};
  let zip=null,county=null,dists=null,floor=null,no=null,sub=0,lane=null,alley=null,sec=null; const roadToks=[];
  for(let t of toks){
    let m;
    if((m=t.match(/^(\d{3,6})$/))){ zip=m[1]; continue; }
    m=t.match(/^(.*?)\s*(\d{3,6})$/); if(m&&EN_COUNTY_REV[enKey(m[1])]){ t=m[1]; zip=m[2]; }
    if(EN_COUNTY_REV[enKey(t)]){ county=EN_COUNTY_REV[enKey(t)]; continue; }
    if(EN_DIST_REV[enKey(t)]){ dists=EN_DIST_REV[enKey(t)]; continue; }
    if((m=t.match(/^(?:(\d+)\s*F\.?|B(\d+)\s*F?\.?|(\d+)(?:st|nd|rd|th)?\s*Fl\.?)$/i))){ floor=m[2]?-(+m[2]):+(m[1]||m[3]); continue; }
    if((m=t.match(/^No\.?\s*(\d+)(?:\s*-\s*(\d+))?$/i))){ no=+m[1]; sub=m[2]?+m[2]:0; continue; }
    if((m=t.match(/^Ln\.?\s*(\d+)$/i))){ lane=+m[1]; continue; }
    if((m=t.match(/^Aly\.?\s*(\d+)$/i))){ alley=+m[1]; continue; }
    if((m=t.match(/^Sec\.?\s*(\d+)$/i))){ sec=m[1]; continue; }
    roadToks.push(t);
  }
  let roads=null;
  for(const t of roadToks){
    for(const k of (sec?[enKey(t+' Sec. '+sec),enKey(t)]:[enKey(t)])){ if(ROADREV[k]){ roads=ROADREV[k]; break; } }
    if(roads) break;
  }
  let cd=null;
  if(dists){
    const f=county?dists.filter(x=>x.county===county):dists;
    if(f.length===1) cd=f[0]; else if(f.length>1) {
      if(db&&roads){ const g=f.filter(x=>{const dd=dbDistrict(db,x.county,x.district); return dd&&roads.some(r=>dd.r[r]);}); if(g.length===1) cd=g[0]; }
      if(!cd) return {ok:true,ambiguous:true,list:f.map(x=>x.county+x.district)};
    }
  } else if(county) cd={county,district:''};
  if(!cd) return {ok:false,msg:'看不出縣市與行政區（需要像「Daan Dist., Taipei City」這樣的寫法）。'};
  const warn=[];
  let road='', alts=[];
  if(roads){
    let use=roads;
    if(db&&cd.district){ const dd=dbDistrict(db,cd.county,cd.district); if(dd){ const g=roads.filter(r=>dd.r[r]); if(g.length) use=g; } }
    road=use[0]; alts=use.slice(1);
    if(alts.length) warn.push('同一個英文路名對應多條中文路：'+use.join('、')+'，已先採用「'+road+'」。');
  } else warn.push('英文路名「'+(roadToks.join(' ')||'?')+'」在對照表中查不到。');
  const zh=cd.county+cd.district+road+(lane!=null?lane+'巷':'')+(alley!=null?alley+'弄':'')+(no!=null?no+(sub?'之'+sub:'')+'號':'')+(floor!=null?(floor<0?'地下'+(-floor):floor)+'樓':'');
  let z6=null;
  if(db&&road){ try{ const L=locate(zh,db); if(L.ok&&!L.ambiguous&&L.pick&&L.pick.status==='exact') z6=L.pick.picks[0][0]; }catch(e){} }
  return {ok:true,zh,zip:z6,warn};
}
function isRoadDict(rows){
  const h=rows[0]||[]; let zi=-1,ei=-1;
  h.forEach((c,i)=>{ const t=String(c); if(zi<0&&/中文|^zh|chinese/i.test(t)&&/街|路|名稱|name/i.test(t)) zi=i; else if(ei<0&&/英文|^en|english/i.test(t)) ei=i; });
  if(zi>=0&&ei>=0) return {zi,ei,start:1};
  if(h.length===2){
    const body=rows.slice(0,200); const ok=body.filter(r=>/[\u3400-\u9fff]/.test(r[0]||'')&&/^[A-Za-z0-9]/.test(String(r[1]||'').trim())).length;
    if(ok/body.length>0.8) return {zi:0,ei:1,start:0};
  }
  return null;
}

function neededCounties(raw){
  const s=normAddr(raw).replace(/^\d{3,6}(?=\D)/,'').replace(/^(台灣省|台灣)/,'');
  const {county,rest}=cnPrefix(s);
  if(county) return [county];
  return COUNTIES.filter(c=>ZIP3[c].some(d=>rest.includes(norm(d[0]))));
}
function roadPairsFrom(j){
  if(!Array.isArray(j)||!j.length) return null;
  if(Array.isArray(j[0])){
    const rows=/中文/.test(String(j[0][0]))?j.slice(1):j;
    return rows.map(r=>[r[0],r[1]]);
  }
  if(typeof j[0]==='object'){
    const k=Object.keys(j[0]);
    const zk=k.find(x=>/中文/.test(x))||k[0], ek=k.find(x=>/英文/.test(x))||k[1];
    return j.map(o=>[o[zk],o[ek]]);
  }
  return null;
}
/*ENGINE_END*/

      /* ================= 介面 ================= */
      const BASE = 'data/';
      let DB = null,
        MODE = '',
        STAT = '';

      function toast(t) {
        Tools.toast(t, { ms: 1400 });
      }

      /* ---- IndexedDB（臨時匯入） ---- */
      function idb() {
        return new Promise((ok, no) => {
          const r = indexedDB.open('zip33-tool', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('kv');
          r.onsuccess = () => ok(r.result);
          r.onerror = () => no(r.error);
        });
      }
      async function idbGet(k) {
        const d = await idb();
        return new Promise((ok, no) => {
          const q = d.transaction('kv').objectStore('kv').get(k);
          q.onsuccess = () => ok(q.result);
          q.onerror = () => no(q.error);
        });
      }
      async function idbSet(k, v) {
        const d = await idb();
        return new Promise((ok, no) => {
          const t = d.transaction('kv', 'readwrite');
          t.objectStore('kv').put(v, k);
          t.oncomplete = ok;
          t.onerror = () => no(t.error);
        });
      }
      async function idbDel(k) {
        const d = await idb();
        return new Promise((ok, no) => {
          const t = d.transaction('kv', 'readwrite');
          t.objectStore('kv').delete(k);
          t.oncomplete = ok;
          t.onerror = () => no(t.error);
        });
      }

      /* ---- 資料載入（GitHub 上的 data/ 依縣市延遲載入） ---- */
      async function ensureCounty(c) {
        if (!DB || DB.c[c] || !DB.lazy || !DB.lazy[c]) return;
        DB._p = DB._p || {};
        if (!DB._p[c]) {
          DB._p[c] = fetch(BASE + 'zip33/' + DB.lazy[c] + '?v=' + encodeURIComponent(DB.built || ''))
            .then(r => {
              if (!r.ok) throw new Error('無法載入「' + c + '」的資料（HTTP ' + r.status + '）');
              return r.json();
            })
            .then(j => {
              DB.c[c] = j.d;
            })
            .catch(e => {
              delete DB._p[c];
              throw e;
            });
        }
        await DB._p[c];
      }
      let roadsP = null;
      function ensureRoads() {
        if (ROADN) return Promise.resolve();
        if (!roadsP) {
          roadsP = (async () => {
            try {
              const r = await fetch(BASE + 'roads_en.json', { cache: 'no-cache' });
              if (r.ok) {
                const pairs = roadPairsFrom(await r.json());
                if (pairs) {
                  setRoadDict(pairs);
                  MODE_R = 'data';
                  return;
                }
              }
            } catch (e) {}
            try {
              const s = await idbGet('roads');
              if (s) {
                setRoadDict(JSON.parse(s));
                MODE_R = 'local';
              }
            } catch (e) {}
          })().then(() => updateStat());
        }
        return roadsP;
      }
      let MODE_R = '';

      function fmtDate(s) {
        try {
          return new Date(s).toLocaleDateString('zh-TW');
        } catch (e) {
          return '';
        }
      }
      function updateStat() {
        const a = DB
          ? '3+3 資料 ' + DB.n.toLocaleString() + ' 筆' + (DB.built ? '（' + fmtDate(DB.built) + '）' : '')
          : '尚未載入 3+3 資料（只能查前 3 碼）';
        const b = ROADN ? '路名英譯 ' + ROADN.toLocaleString() + ' 筆' : '尚未載入路名英譯';
        STAT = a + '　·　' + b;
        $('stat').textContent = STAT;
        const src = m => (m === 'data' ? '網站資料（data/）' : m === 'local' ? '這個瀏覽器的匯入資料' : '未載入');
        $('dstat').innerHTML =
          '<table><tbody><tr><td>3+3 郵遞區號</td><td>' +
          esc(src(MODE)) +
          (DB ? '・' + DB.n.toLocaleString() + ' 筆' + (DB.built ? '・產生於 ' + esc(fmtDate(DB.built)) : '') : '') +
          '</td></tr><tr><td>路名中英對照</td><td>' +
          esc(src(ROADN ? MODE_R : '')) +
          (ROADN ? '・' + ROADN.toLocaleString() + ' 筆' : '') +
          '</td></tr></tbody></table>' +
          (!DB
            ? '<p class="info">目前沒有 3+3 資料。部署到 GitHub 後請依下方說明放入 <code>data/</code>；本機測試可用「臨時匯入」。</p>'
            : '');
        $('clr').disabled = MODE !== 'local' && MODE_R !== 'local';
        $('pack').disabled = !((DB && !DB.lazy) || ROADN);
      }
      function setDB(db, mode) {
        DB = db;
        MODE = db ? mode || MODE : '';
        updateStat();
        refreshPick();
        if ($('addr').value.trim()) runAddr();
      }

      /* ---- 方塊收折 ---- */
      (function () {
        const KEY = 'zip-fold';
        let st = {};
        try {
          st = Tools.store.get(KEY, {}) || {};
        } catch (e) {}
        document.querySelectorAll('details.blk').forEach(d => {
          if (st[d.dataset.k] === true) d.open = true;
          else if (st[d.dataset.k] === false) d.open = false;
          d.addEventListener('toggle', () => {
            st[d.dataset.k] = d.open;
            try {
              Tools.store.set(KEY, st);
            } catch (e) {}
          });
        });
        const all = open => document.querySelectorAll('.pane.on details.blk').forEach(d => (d.open = open));
        $('foldAll').onclick = () => all(false);
        $('unfoldAll').onclick = () => all(true);
      })();
      function gotoPane(p) {
        const b = document.querySelector('.tabs [data-pane="' + p + '"]');
        if (b) b.click();
      }

      /* ---- 地址查詢 ---- */
      function zipHTML(z) {
        return (
          '<span class="zipbig" role="button" tabindex="0" data-copy="' +
          esc(z) +
          '" title="點一下複製">' +
          esc(z.slice(0, 3)) +
          (z.length > 3 ? '<i> ' + esc(z.slice(3)) + '</i>' : '') +
          '</span>'
        );
      }
      function listRecs(recs, hit) {
        return (
          '<div class="tw2"><table><thead><tr><th>郵遞區號</th><th>範圍</th><th>投遞局／區段</th><th>備註</th></tr></thead><tbody>' +
          recs
            .map(
              r =>
                '<tr class="' +
                (hit.has(r) ? 'hit' : '') +
                '"><td class="z" data-copy="' +
                esc(r[0]) +
                '">' +
                esc(r[0]) +
                '</td><td>' +
                esc(r[1] || '全') +
                '</td><td>' +
                esc(r[3] || '') +
                '</td><td>' +
                esc(r[2] || '') +
                '</td></tr>'
            )
            .join('') +
          '</tbody></table></div>'
        );
      }
      function preChips(list) {
        return (
          '<div class="chips">' +
          list
            .map(x => {
              const c = COUNTIES.find(k => x.startsWith(k)) || '';
              return '<button class="chip-btn" data-pre="' + esc(c) + '">' + esc(x) + '</button>';
            })
            .join('') +
          '</div>'
        );
      }
      function renderLocate(L, note) {
        if (!L.ok) return '<p class="warn">' + esc(L.msg) + '</p>';
        if (L.ambiguous)
          return (
            '<p class="warn">有多個地點符合，請在地址前面加上縣市，或選一個：</p>' +
            preChips(L.list.map(x => x.county + x.district + (x.road ? '（' + x.road + '）' : '')))
          );
        let h = note ? '<p class="tip" style="margin:0 0 8px">' + esc(note) + '</p>' : '';
        if (!L.hasDB) {
          h += '<div class="tip">' + esc(L.county + L.district) + '　前 3 碼</div>' + zipHTML(L.zip3);
          h += DB
            ? '<p class="info">資料庫裡沒有這個區的 3+3 資料，只能顯示前 3 碼。</p>'
            : '<p class="info">尚未載入 3+3 資料，只能查到前 3 碼。<button type="button" data-goto="data" style="margin-left:8px">前往資料庫</button></p>';
          return h;
        }
        if (!L.road) {
          return (
            h +
            '<div class="tip">' +
            esc(L.county + L.district) +
            '　前 3 碼</div>' +
            zipHTML(L.zip3) +
            '<p class="warn">在資料庫裡找不到這個區的路街名稱，請確認路名，或用下方「逐層選擇」找。</p>'
          );
        }
        const P = L.pick,
          a = L.a;
        h +=
          '<div class="tip">' +
          esc(L.county + L.district + L.road) +
          (a.lane != null ? a.lane + '巷' : '') +
          (a.alley != null ? a.alley + '弄' : '') +
          (a.no != null ? a.no + (a.sub ? '之' + a.sub : '') + '號' : '') +
          (a.floor != null ? (a.floor < 0 ? '地下' + -a.floor : a.floor) + '樓' : '') +
          '</div>';
        const tag = r =>
          '<span class="rng">' +
          esc(r[1] || '全') +
          '</span>' +
          (r[3] ? ' <span class="tip">' + esc(r[3]) + '</span>' : '') +
          (r[2] ? ' <span class="tip">' + esc(r[2]) + '</span>' : '');
        if (P.status === 'exact') h += zipHTML(P.picks[0][0]) + '<div>' + tag(P.picks[0]) + '</div>';
        else if (P.status === 'multi') h += '<p class="warn">門牌落在多個區段，以下都符合，請對照實際門牌：</p>' + listRecs(P.picks, new Set(P.picks));
        else if (P.status === 'needFloor') h += '<p class="warn">這個門牌的區號會依樓層而不同，請補上樓層（例：…4號6樓）。</p>' + listRecs(P.picks, new Set(P.picks));
        else if (P.status === 'needNumber') h += '<p class="warn">這條路的區號依門牌號碼分段，請補上巷、號。以下是全部區段：</p>' + listRecs(L.recs, new Set());
        else h += '<p class="warn">這個門牌不在任何一個區段內，可能是門牌有誤或資料不是最新。以下是這條路的全部區段：</p>' + listRecs(L.recs, new Set());
        return h;
      }
      function renderTr(R, isZh) {
        if (!R.ok) return '<p class="warn">' + esc(R.msg) + '</p>';
        if (R.ambiguous) return '<p class="warn">有多個地點符合，請在地址前面加上縣市：</p>' + preChips(R.list);
        const out = isZh ? R.en : R.zh;
        let h =
          '<div class="tip">' +
          (isZh ? '中文 → 英文' : '英文 → 中文') +
          '</div><div class="out">' +
          esc(out) +
          '</div><div class="row" style="align-items:center"><button type="button" data-copy="' +
          esc(out) +
          '">複製</button>' +
          (R.zip ? '<span class="tip">郵遞區號 ' + esc(R.zip) + (R.zipNote ? '（' + esc(R.zipNote) + '）' : '') + '</span>' : '') +
          '</div>';
        (R.warn || []).forEach(w => {
          h += '<p class="warn">' + esc(w) + '</p>';
        });
        return h;
      }
      let seq = 0;
      async function runAddr() {
        const v = $('addr').value.trim(),
          my = ++seq;
        if (!v) {
          $('res').innerHTML = '';
          $('trres').innerHTML = '<p class="tip">輸入地址後會自動翻譯。</p>';
          $('sumA').textContent = '';
          $('sumB').textContent = '';
          return;
        }
        const isZh = /[\u3400-\u9fff]/.test(v);
        await ensureRoads();
        let zhAddr = v,
          note = '',
          tr = null;
        if (!isZh) {
          tr = enToZh(v, null);
          zhAddr = tr.ok && !tr.ambiguous ? tr.zh : null;
          if (zhAddr) note = '英文地址已先翻成中文：' + zhAddr;
        }
        try {
          if (zhAddr) await Promise.all(neededCounties(zhAddr).map(ensureCounty));
        } catch (e) {
          if (my === seq) $('res').innerHTML = '<p class="warn">' + esc(e.message) + '</p>';
          return;
        }
        if (my !== seq) return;
        let L = null;
        if (zhAddr) $('res').innerHTML = renderLocate((L = locate(zhAddr, DB)), note);
        else $('res').innerHTML = renderLocate(tr.ok ? { ok: true, ambiguous: true, list: [] } : tr);
        if (!zhAddr && tr && tr.ambiguous) $('res').innerHTML = '<p class="warn">有多個地點符合，請在地址前面加上縣市：</p>' + preChips(tr.list);
        const z = L && L.ok && !L.ambiguous && L.pick && L.pick.status === 'exact' ? L.pick.picks[0][0] : L && L.ok && !L.ambiguous ? L.zip3 : '';
        if (isZh) {
          tr = zhToEn(v, DB);
          // 地址沒寫縣市但已由路名確定是哪一區時，用確定的縣市再翻一次
          if (tr.ambiguous && L && L.ok && !L.ambiguous) tr = zhToEn(L.county + v, DB);
        } else if (tr && tr.ok && !tr.ambiguous && z) {
          tr.zip = z;
          tr.zipNote = z.length === 6 ? '3+3' : '前 3 碼';
        }
        $('trres').innerHTML = renderTr(tr, isZh);
        $('sumA').textContent = z;
        $('sumB').textContent = tr && tr.ok && !tr.ambiguous ? (isZh ? tr.en : tr.zh) : '';
      }
      let dt;
      $('go').addEventListener('click', runAddr);
      $('addr').addEventListener('keydown', e => {
        if (e.key === 'Enter') runAddr();
      });
      $('addr').addEventListener('input', () => {
        clearTimeout(dt);
        dt = setTimeout(runAddr, 350);
      });
      ['臺北市信義區市府路1號', '高雄市楠梓區加仁路13巷4號6樓', 'No. 100, Sec. 4, Zhongxiao E. Rd., Daan Dist., Taipei City'].forEach(t => {
        const b = document.createElement('button');
        b.className = 'chip-btn';
        b.type = 'button';
        b.textContent = t;
        b.onclick = () => {
          $('addr').value = t;
          runAddr();
        };
        $('examples').appendChild(b);
      });
      document.addEventListener('click', e => {
        const c = e.target.closest('[data-copy]');
        if (c) {
          const v = c.dataset.copy;
          Tools.copy(v).then(
            () => toast('已複製：' + v),
            () => toast('無法自動複製，請手動選取')
          );
        }
        const p = e.target.closest('[data-pre]');
        if (p) {
          const cm = p.dataset.pre;
          if (cm && !$('addr').value.includes(cm)) $('addr').value = cm + $('addr').value;
          runAddr();
        }
        const g = e.target.closest('[data-goto]');
        if (g) gotoPane(g.dataset.goto);
      });
      document.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.zipbig')) {
          e.preventDefault();
          e.target.click();
        }
      });

      /* ---- 逐層選擇 ---- */
      function fillCounty() {
        $('sc').innerHTML = COUNTIES.map(c => '<option>' + esc(c) + '</option>').join('');
        fillDistrict();
      }
      function fillDistrict(keep) {
        const c = $('sc').value,
          cur = keep ? $('sd').value : '';
        $('sd').innerHTML = districtList(DB, c)
          .map(d => '<option value="' + esc(d[0]) + '">' + esc(d[0]) + '　' + esc(d[1]) + '</option>')
          .join('');
        if (cur) $('sd').value = cur;
        refreshPick();
        ensureCounty(c).then(
          () => {
            if ($('sc').value !== c) return;
            const k = $('sd').value;
            $('sd').innerHTML = districtList(DB, c)
              .map(d => '<option value="' + esc(d[0]) + '">' + esc(d[0]) + '　' + esc(d[1]) + '</option>')
              .join('');
            $('sd').value = k;
            refreshPick();
          },
          e => toast(e.message)
        );
      }
      function refreshPick() {
        const c = $('sc').value,
          d = $('sd').value;
        if (!c || !d) return;
        const z = (districtList(DB, c).find(x => x[0] === d) || [])[1] || '';
        const all = districtList(DB, c)
          .map(x => '<button class="chip-btn" data-d="' + esc(x[0]) + '">' + esc(x[0]) + ' ' + esc(x[1]) + '</button>')
          .join('');
        $('z3').innerHTML =
          '<div class="tip">' +
          esc(c + d) +
          ' 前 3 碼</div>' +
          zipHTML(z) +
          '<details style="margin-top:8px"><summary class="tip" style="cursor:pointer">' +
          esc(c) +
          '各區前 3 碼</summary><div class="chips">' +
          all +
          '</div></details>';
        const dd = dbDistrict(DB, c, d);
        $('roadbox').classList.toggle('hide', !dd);
        if (dd) $('roadlist').innerHTML = Object.keys(dd.r).sort().map(r => '<option value="' + esc(r) + '">').join('');
        roadChange();
      }
      function pickAddr() {
        return {
          lane: $('nl').value !== '' ? +$('nl').value : null,
          alley: null,
          no: $('nn').value !== '' ? +$('nn').value : null,
          sub: $('ns').value !== '' ? +$('ns').value : 0,
          floor: $('nf').value !== '' ? +$('nf').value : null,
        };
      }
      function roadChange() {
        const c = $('sc').value,
          d = $('sd').value,
          dd = dbDistrict(DB, c, d);
        if (!dd) {
          $('rres').innerHTML = '';
          return;
        }
        const q = $('road').value.trim();
        if (!q) {
          $('rres').innerHTML = '<p class="info">輸入路街名稱，會列出這條路所有的 3+3 區段；再填巷、號、樓，就能標出是哪一段。</p>';
          return;
        }
        const name = Object.keys(dd.r).find(k => normAddr(k) === normAddr(q));
        if (!name) {
          const hits = Object.keys(dd.r)
            .filter(k => normAddr(k).includes(normAddr(q)))
            .slice(0, 40);
          $('rres').innerHTML = hits.length
            ? '<div class="chips">' + hits.map(h => '<button class="chip-btn" data-r="' + esc(h) + '">' + esc(h) + '</button>').join('') + '</div>'
            : '<p class="warn">找不到符合的路街。</p>';
          return;
        }
        const recs = dd.r[name],
          a = pickAddr(),
          P = pick(recs, a);
        let h = '<div class="box2"><div class="tip">' + esc(c + d + name) + '（共 ' + recs.length + ' 個區段）</div>';
        if (a.no != null || a.lane != null) {
          if (P.status === 'exact') h += zipHTML(P.picks[0][0]);
          else if (P.status === 'none') h += '<p class="warn">這個門牌不在任何區段內。</p>';
          else if (P.status === 'needFloor') h += '<p class="warn">區號會依樓層不同，請填樓層。</p>';
          else if (P.status === 'multi') h += '<p class="warn">符合多個區段，請對照實際門牌。</p>';
        }
        $('rres').innerHTML = h + listRecs(recs, new Set(P.picks || [])) + '</div>';
      }
      $('sc').addEventListener('change', () => {
        $('road').value = '';
        fillDistrict();
      });
      $('sd').addEventListener('change', () => {
        $('road').value = '';
        refreshPick();
      });
      ['road', 'nl', 'nn', 'ns', 'nf'].forEach(id => $(id).addEventListener('input', roadChange));
      $('apply').addEventListener('click', () => {
        const c = $('sc').value,
          d = $('sd').value,
          a = pickAddr(),
          r = $('road').value.trim();
        $('addr').value =
          c + d + r + (a.lane != null ? a.lane + '巷' : '') + (a.no != null ? a.no + (a.sub ? '之' + a.sub : '') + '號' : '') + (a.floor != null ? a.floor + '樓' : '');
        runAddr();
        $('addr').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      document.querySelector('.pane#pane-addr').addEventListener('click', e => {
        const d = e.target.closest('[data-d]');
        if (d) {
          $('sd').value = d.dataset.d;
          $('road').value = '';
          refreshPick();
        }
        const r = e.target.closest('[data-r]');
        if (r) {
          $('road').value = r.dataset.r;
          roadChange();
        }
        const q = e.target.closest('[data-q]');
        if (q) {
          const [c, dn] = q.dataset.q.split('|');
          $('sc').value = c;
          $('road').value = '';
          fillDistrict();
          $('sd').value = dn;
          refreshPick();
        }
      });
      $('q').addEventListener('input', () => {
        const v = norm($('q').value);
        if (!v) {
          $('qres').innerHTML = '';
          return;
        }
        const out = [];
        COUNTIES.forEach(c =>
          districtList(DB, c).forEach(d => {
            if (norm(c + d[0]).includes(v)) out.push([c, d[0], d[1]]);
          })
        );
        $('qres').innerHTML =
          out
            .slice(0, 40)
            .map(x => '<button class="chip-btn" data-q="' + esc(x[0] + '|' + x[1]) + '">' + esc(x[0] + x[1]) + ' ' + esc(x[2]) + '</button>')
            .join('') || '<span class="tip">找不到</span>';
      });

      /* ---- 臨時匯入 ---- */
      let IMP = null;
      function decodeBuf(buf) {
        try {
          return new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch (e) {
          return new TextDecoder('big5').decode(buf);
        }
      }
      function xmlRows(text) {
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        if (doc.querySelector('parsererror')) throw new Error('XML 格式錯誤');
        const cnt = {};
        doc.querySelectorAll('*').forEach(e => {
          if (e.children.length || e.attributes.length) cnt[e.tagName] = (cnt[e.tagName] || 0) + 1;
        });
        let best = null,
          bn = 0;
        for (const t of Object.keys(cnt)) {
          const s = doc.getElementsByTagName(t)[0];
          const leafy = s.children.length > 0 && [...s.children].every(c => c.children.length === 0);
          const attrs = s.children.length === 0 && s.attributes.length > 1;
          if ((leafy || attrs) && cnt[t] > bn) {
            bn = cnt[t];
            best = t;
          }
        }
        if (!best || bn < 5) throw new Error('XML 內找不到重複的資料列');
        return rowsFromObjects(
          [...doc.getElementsByTagName(best)].map(e => {
            const o = {};
            [...e.attributes].forEach(a => (o[a.name] = a.value));
            [...e.children].forEach(c => (o[c.tagName] = c.textContent));
            return o;
          })
        );
      }
      async function readSource(file) {
        let name = file.name,
          buf = await file.arrayBuffer();
        if (/\.zip$/i.test(name)) {
          if (!window.JSZip) throw new Error('解壓縮元件尚未載入，請先自行解壓縮再匯入');
          const z = await window.JSZip.loadAsync(buf);
          let best = null;
          z.forEach((p, e) => {
            if (!e.dir && /\.(csv|txt|xml|json|dbf)$/i.test(p) && !/version|readme/i.test(p)) {
              const sz = (e._data && e._data.uncompressedSize) || 0;
              if (!best || sz > best.sz) best = { e, sz, p };
            }
          });
          if (!best) throw new Error('壓縮檔內找不到 csv / txt / xml / json / dbf');
          buf = await best.e.async('arraybuffer');
          name = best.p;
        }
        return parseBuffer(name, buf);
      }
      function parseBuffer(name, buf) {
        if (/\.dbf$/i.test(name)) return { rows: parseDBF(buf), name };
        const text = decodeBuf(buf).replace(/^\uFEFF/, '');
        if (/\.json$/i.test(name) || /^\s*[\[{]/.test(text)) {
          const j = JSON.parse(text);
          if (j && j.c && j.v) return { db: j, name };
          const arr = Array.isArray(j) ? j : j.rows || j.data || j.records || [];
          if (!arr.length) throw new Error('JSON 內沒有資料列');
          return { rows: Array.isArray(arr[0]) ? arr : rowsFromObjects(arr), name };
        }
        if (/\.xml$/i.test(name) || /^\s*<\?xml|^\s*</.test(text)) return { rows: xmlRows(text), name };
        return { rows: parseTextRows(text), name };
      }
      async function commitRoads(pairs, name) {
        setRoadDict(pairs);
        MODE_R = 'local';
        roadsP = Promise.resolve();
        try {
          await idbSet('roads', JSON.stringify(Object.entries(ROADEN)));
        } catch (e) {}
        updateStat();
        if ($('addr').value.trim()) runAddr();
        $('imp').innerHTML = '<p class="info">已匯入路名中英對照 ' + ROADN.toLocaleString() + ' 筆（' + esc(name) + '）。</p>';
      }
      async function handleSource(p) {
        if (p.db) {
          await commit(p.db, p.name);
          return;
        }
        const rows = p.rows;
        if (!rows || rows.length < 2) throw new Error('檔案內容太少，無法辨識');
        const rd = isRoadDict(rows);
        if (rd) {
          await commitRoads(
            rows.slice(rd.start).map(r => [r[rd.zi], r[rd.ei]]),
            p.name
          );
          return;
        }
        const sn = sniff(rows);
        IMP = { rows, hasHeader: sn.hasHeader, map: sn.map, ncol: sn.ncol, name: p.name };
        renderMapping();
      }
      function renderMapping() {
        const { rows, hasHeader, map, ncol, name } = IMP;
        const labels = labelCols(rows, hasHeader, ncol);
        const opts = sel =>
          '<option value="">（不使用）</option>' +
          labels.map((l, i) => '<option value="' + i + '"' + (sel === i ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
        $('imp').innerHTML =
          '<div class="box2"><b>確認欄位對應：' +
          esc(name) +
          '（' +
          (rows.length - (hasHeader ? 1 : 0)).toLocaleString() +
          ' 列）</b><div class="grid2" style="margin-top:10px">' +
          ROLES.map(([k, t]) => '<div><label class="l">' + t + '</label><select data-role="' + k + '">' + opts(map[k]) + '</select></div>').join('') +
          '</div><p class="tip">必填：郵遞區號、門牌範圍，以及「縣市＋鄉鎮市區」或「完整地址」。</p><div class="tw2"><table><tbody>' +
          rows
            .slice(0, 6)
            .map(r => '<tr>' + Array.from({ length: ncol }, (_, i) => '<td>' + esc(r[i] || '') + '</td>').join('') + '</tr>')
            .join('') +
          '</tbody></table></div><div class="row" style="margin-top:10px"><button class="pri" id="doimp" type="button">匯入</button><button id="cancelimp" type="button">取消</button></div><div id="impmsg"></div></div>';
        $('imp').querySelectorAll('[data-role]').forEach(s =>
          s.addEventListener('change', () => {
            IMP.map[s.dataset.role] = s.value === '' ? undefined : +s.value;
          })
        );
        $('cancelimp').onclick = () => {
          IMP = null;
          $('imp').innerHTML = '';
        };
        $('doimp').onclick = async () => {
          const m = IMP.map;
          if (m.zip == null || m.range == null || (m.addr == null && (m.county == null || m.district == null))) {
            $('impmsg').innerHTML = '<p class="warn">欄位不夠：請指定郵遞區號、門牌範圍，以及縣市＋鄉鎮市區（或完整地址）。</p>';
            return;
          }
          $('doimp').disabled = true;
          $('impmsg').innerHTML = '<progress id="pg" max="1" value="0"></progress>';
          try {
            const db = await buildDB(IMP.rows, IMP.map, IMP.hasHeader, v => {
              $('pg').value = v;
            });
            if (!db.n) throw new Error('沒有匯入任何一筆，請檢查欄位對應（郵遞區號需為 6 碼）');
            db.src = IMP.name;
            await commit(db, IMP.name, db.bad);
          } catch (e) {
            $('impmsg').innerHTML = '<p class="warn">' + esc(e.message) + '</p>';
            $('doimp').disabled = false;
          }
        };
      }
      async function commit(db, name, bad) {
        if (!db.n) {
          db.n = 0;
          for (const c in db.c) for (const d in db.c[c]) for (const r in db.c[c][d].r) db.n += db.c[c][d].r[r].length;
        }
        let saved = true;
        try {
          await idbSet('db', JSON.stringify(db));
        } catch (e) {
          saved = false;
        }
        setDB(db, 'local');
        $('imp').innerHTML =
          '<p class="info">匯入完成：' +
          db.n.toLocaleString() +
          ' 筆' +
          (bad ? '，略過 ' + bad.toLocaleString() + ' 筆無法辨識的列' : '') +
          '。' +
          (saved ? '' : '（無法存進瀏覽器，可能是無痕模式；關閉頁面後需重新匯入）') +
          '</p>';
      }
      async function onFile(f) {
        if (!f) return;
        $('imp').innerHTML = '<p class="info">讀取中…</p>';
        try {
          await handleSource(await readSource(f));
        } catch (e) {
          $('imp').innerHTML = '<p class="warn">' + esc(e.message) + '</p>';
        }
      }
      $('drop').addEventListener('click', () => $('file').click());
      $('drop').addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') $('file').click();
      });
      $('file').addEventListener('change', e => {
        onFile(e.target.files[0]);
        e.target.value = '';
      });
      Tools.dropzone($('drop'), $('file'));
      $('urlgo').addEventListener('click', async () => {
        const u = $('url').value.trim();
        if (!u) return;
        $('imp').innerHTML = '<p class="info">下載中…</p>';
        try {
          const r = await fetch(u);
          if (!r.ok) throw new Error('下載失敗（HTTP ' + r.status + '）');
          const buf = await r.arrayBuffer(),
            nm = u.split('?')[0].split('/').pop() || 'remote.json';
          if (/\.zip$/i.test(nm)) await onFile(new File([buf], nm));
          else await handleSource(parseBuffer(nm, buf));
        } catch (e) {
          $('imp').innerHTML = '<p class="warn">' + esc(e.message) + '（若是跨來源被擋，請下載後拖曳匯入）</p>';
        }
      });
      $('clr').addEventListener('click', async () => {
        if (!confirm('要清除這個瀏覽器內匯入的 3+3 與路名英譯資料嗎？')) return;
        await idbDel('db');
        await idbDel('roads');
        if (MODE_R === 'local') {
          setRoadDict([]);
          MODE_R = '';
        }
        roadsP = null;
        DB = null;
        MODE = '';
        await init();
      });

      /* ---- 產生部署用資料包 ---- */
      $('pack').addEventListener('click', async () => {
        if (!window.JSZip) {
          toast('壓縮元件尚未載入，請稍後再試');
          return;
        }
        const z = new window.JSZip(),
          info = [];
        if (DB && !DB.lazy) {
          const man = { v: 1, built: new Date().toISOString(), n: 0, counties: {} };
          COUNTIES.forEach((c, i) => {
            const d = DB.c[c];
            if (!d) return;
            let n = 0;
            for (const k in d) for (const r in d[k].r) n += d[k].r[r].length;
            const fn = 'c' + String(i + 1).padStart(2, '0') + '.json';
            z.file('data/zip33/' + fn, JSON.stringify({ d }));
            man.counties[c] = { file: fn, n };
            man.n += n;
          });
          z.file('data/manifest.json', JSON.stringify(man));
          info.push('3+3 ' + man.n.toLocaleString() + ' 筆');
        }
        if (ROADN) {
          z.file('data/roads_en.json', JSON.stringify(Object.entries(ROADEN)));
          info.push('路名英譯 ' + ROADN.toLocaleString() + ' 筆');
        }
        toast('壓縮中…');
        const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
        Tools.download(blob, 'data.zip');
        toast('已下載 data.zip（' + info.join('、') + '）');
      });

      /* ---- 啟動 ---- */
      async function init() {
        let m = null;
        try {
          const r = await fetch(BASE + 'manifest.json', { cache: 'no-cache' });
          if (r.ok) m = await r.json();
        } catch (e) {}
        if (m && m.counties) {
          DB = { v: 1, built: m.built, n: m.n, c: {}, lazy: Object.fromEntries(Object.entries(m.counties).map(([k, v]) => [k, v.file])) };
          MODE = 'data';
        } else {
          try {
            const s = await idbGet('db');
            if (s) {
              DB = JSON.parse(s);
              MODE = 'local';
            }
          } catch (e) {}
        }
        updateStat();
        fillDistrict();
        ensureRoads();
        if ($('addr').value.trim()) runAddr();
      }
      fillCounty();
      init();
      $('trres').innerHTML = '<p class="tip">輸入地址後會自動翻譯。</p>';
