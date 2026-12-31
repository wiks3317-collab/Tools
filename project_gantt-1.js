(()=>{'use strict';
const $=id=>document.getElementById(id),KEY='tools-project-gantt-v1';
const uid=()=>Math.random().toString(36).slice(2,10);
const iso=d=>{const x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const today=iso(new Date());
let data;try{data=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
if(!data||!Array.isArray(data.projects))data={projects:[{id:uid(),name:'我的第一個專案',description:'可在此管理工作項目與時程。',tasks:[]}]};
let current=data.projects[0]?.id,editing=null;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data));return true}catch(e){Tools.toast('儲存失敗：瀏覽器儲存空間可能不足',{kind:'warn'});return false}};
const project=()=>data.projects.find(p=>p.id===current);
const normalizedName=n=>String(n||'').trim().toLocaleLowerCase();
const duplicateProjectName=(name,excludeId)=>data.projects.some(p=>p.id!==excludeId&&normalizedName(p.name)===normalizedName(name));
const esc=s=>Tools.esc(s??'');
function refreshSelect(){ $('projectSelect').innerHTML=data.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');$('projectSelect').value=current||'';}
function render(){
const p=project();if(!p)return;
refreshSelect();$('projectInfo').innerHTML='<p class="muted">'+esc(p.description||'尚未填寫專案說明')+'</p>';
const ts=p.tasks||[],avg=ts.length?Math.round(ts.reduce((a,t)=>a+Number(t.progress||0),0)/ts.length):0,done=ts.filter(t=>t.status==='已完成').length;
$('stats').innerHTML='<div class="stat"><small>任務數</small><b>'+ts.length+'</b></div><div class="stat"><small>完成任務</small><b>'+done+'</b></div><div class="stat"><small>平均完成度</small><b>'+avg+'%</b></div>';
$('taskList').innerHTML=ts.length?ts.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(t=>'<div class="task"><div class="task-top"><strong>'+ (t.type==='milestone'?'◆ ':'')+esc(t.name)+'</strong><span class="muted">'+Number(t.progress||0)+'%</span></div><small>'+esc(t.start)+' → '+esc(t.end)+' · '+esc(t.owner||'未指派')+' · '+esc(t.status)+'</small><div class="task-actions"><button data-edit="'+esc(t.id)+'">編輯</button><button data-del="'+esc(t.id)+'">刪除</button></div></div>').join(''):'<div class="empty">尚無任務，先從左側新增一筆。</div>';
renderGantt(ts);
}
function renderGantt(ts){
const el=$('gantt');if(!ts.length){el.innerHTML='<div class="empty">新增任務後，這裡會自動產生甘特圖。</div>';return}
const min=Math.min(...ts.map(t=>Date.parse(t.start+'T00:00:00'))),max=Math.max(...ts.map(t=>Date.parse(t.end+'T00:00:00'))),day=86400000;
const from=new Date(min);from.setDate(from.getDate()-3);const to=new Date(max);to.setDate(to.getDate()+4);
const days=Math.max(7,Math.round((to-from)/day)),scale=$('scale').value;
const step=scale==='day'?1:scale==='week'?7:30,cols=Math.ceil(days/step),width=cols*step;
const labels=Array.from({length:cols},(_,i)=>{const d=new Date(from.getTime()+i*step*day);return '<span>'+esc(scale==='month'?d.getFullYear()+'/'+(d.getMonth()+1):scale==='week'?((d.getMonth()+1)+'/'+d.getDate()):((d.getMonth()+1)+'/'+d.getDate()))+'</span>'}).join('');
const rows=ts.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(t=>{
const a=Math.max(0,(Date.parse(t.start+'T00:00:00')-from)/day),b=Math.max(a+1,(Date.parse(t.end+'T00:00:00')-from)/day+1),left=a/days*100,w=(b-a)/days*100;
return '<div class="g-row"><div class="g-name">'+(t.type==='milestone'?'◆ ':'')+esc(t.name)+'<br><small class="muted">'+esc(t.owner||'未指派')+'</small></div><div class="g-track" style="--days:'+days+'"><div class="bar" title="'+esc(t.name)+'：'+t.progress+'%" style="left:'+left+'%;width:'+w+'%"><span style="width:'+Math.max(0,Math.min(100,Number(t.progress)||0))+'%"></span></div></div></div>';
}).join('');
const td=(Date.parse(today+'T00:00:00')-from)/day;
el.innerHTML='<div class="g-head"><div class="g-name">任務／負責人</div><div class="g-track" style="--days:'+days+'"><div class="g-month">'+labels+'</div></div></div>'+rows;
if(td>=0&&td<=days){el.querySelectorAll('.g-track').forEach(track=>{const line=document.createElement('i');line.className='today';line.style.left=(td/days*100)+'%';track.appendChild(line)})}
}
function clearForm(){editing=null;$('taskForm').reset();$('progress').value=0;$('formTitle').textContent='新增任務';$('cancelEdit').hidden=true;$('start').value=today;$('end').value=today}
$('taskForm').addEventListener('submit',e=>{e.preventDefault();const s=$('start').value,en=$('end').value;if(en<s){Tools.toast('結束日期不可早於開始日期',{kind:'warn'});return}
const t={id:editing||uid(),name:$('taskName').value.trim(),owner:$('taskOwner').value.trim(),start:s,end:en,progress:Number($('progress').value),status:$('status').value,type:$('milestone').value,notes:$('notes').value.trim()};
if(!t.name)return;const p=project();p.tasks=p.tasks||[];const i=p.tasks.findIndex(x=>x.id===editing);if(i>=0)p.tasks[i]=t;else p.tasks.push(t);save();clearForm();render();Tools.toast('任務已儲存')});
$('taskList').addEventListener('click',e=>{const ed=e.target.closest('[data-edit]'),del=e.target.closest('[data-del]');if(ed){const t=project().tasks.find(x=>x.id===ed.dataset.edit);if(!t)return;editing=t.id;for(const k of ['taskName','taskOwner','start','end','progress','status','notes'])$(k).value=t[k==='taskName'?'name':k==='taskOwner'?'owner':k]??'';$('milestone').value=t.type||'task';$('formTitle').textContent='編輯任務';$('cancelEdit').hidden=false;window.scrollTo({top:0,behavior:'smooth'})}if(del&&confirm('確定刪除此任務？')){project().tasks=project().tasks.filter(t=>t.id!==del.dataset.del);save();render()}});
$('cancelEdit').onclick=clearForm;
$('projectSelect').onchange=e=>{current=e.target.value;clearForm();render()};
$('newProject').onclick=()=>{const name=prompt('請輸入專案名稱');if(name===null||!name.trim())return;if(duplicateProjectName(name)){Tools.toast('已有相同名稱的專案，請使用不同名稱',{kind:'warn'});return}const p={id:uid(),name:name.trim(),description:'',tasks:[]};data.projects.push(p);current=p.id;save();render()};
$('editProject').onclick=()=>{const p=project(),name=prompt('專案名稱',p.name);if(name===null)return;if(!name.trim())return Tools.toast('專案名稱不可空白',{kind:'warn'});const desc=prompt('專案說明',p.description||'');if(desc===null)return;if(duplicateProjectName(name,p.id)){Tools.toast('已有相同名稱的專案，請使用不同名稱',{kind:'warn'});return}p.name=name.trim();p.description=desc;save();render()};
$('deleteProject').onclick=()=>{const p=project();if(!p)return;if(data.projects.length<=1){Tools.toast('至少需保留一個專案；可先清空任務或匯出備份',{kind:'warn'});return}if(!confirm('確定刪除專案「'+p.name+'」及其全部 '+(p.tasks||[]).length+' 筆任務？此操作無法復原，建議先匯出備份。'))return;data.projects=data.projects.filter(x=>x.id!==p.id);current=data.projects[0].id;clearForm();save();render();Tools.toast('專案已刪除')};
$('scale').onchange=()=>renderGantt(project().tasks||[]);
$('export').onclick=()=>Tools.download(JSON.stringify(data,null,2),'專案管理備份.json','application/json');
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const v=JSON.parse(await f.text());if(!v||!Array.isArray(v.projects)||v.projects.some(p=>!p.id||!p.name||!Array.isArray(p.tasks)))throw Error('格式不正確');if(!confirm('匯入會取代目前這個瀏覽器的專案資料，確定繼續？'))return;data=v;current=data.projects[0]?.id;save();clearForm();render();Tools.toast('匯入完成')}catch(err){Tools.toast('匯入失敗：'+err.message,{kind:'warn'})}finally{e.target.value=''}};

function buildGanttSvg(){
 const p=project(),ts=(p?.tasks||[]).slice().sort((a,b)=>a.start.localeCompare(b.start));
 if(!ts.length){Tools.toast('目前沒有任務可供匯出',{kind:'warn'});return null}
 const day=86400000,parse=d=>new Date(d+'T00:00:00Z').getTime();
 const min=Math.min(...ts.map(t=>parse(t.start))),max=Math.max(...ts.map(t=>parse(t.end)));
 const from=min-3*day,to=max+4*day,total=Math.max(7,Math.round((to-from)/day));
 const left=440,top=112,rowH=48,chartW=1500,width=left+chartW+40,height=top+ts.length*rowH+50;
 const escSvg=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 let out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/><text x="28" y="42" font-size="28" font-weight="700" fill="#182230">${escSvg(p.name)}｜甘特圖</text><text x="28" y="72" font-size="15" fill="#667085">匯出日期：${today}　任務數：${ts.length}</text><text x="28" y="101" font-size="15" font-weight="700" fill="#344054">任務／負責人</text>`];
 const monthSeen=new Set();
 for(let i=0;i<total;i++){const d=new Date(from+i*day),x=left+i/total*chartW,key=d.getUTCFullYear()+'/'+(d.getUTCMonth()+1);out.push(`<line x1="${x}" y1="${top-12}" x2="${x}" y2="${height-28}" stroke="#e4e7ec"/>`);if(!monthSeen.has(key)){monthSeen.add(key);out.push(`<text x="${x+3}" y="100" font-size="13" fill="#475467">${key}</text>`)}}
 ts.forEach((t,i)=>{const y=top+i*rowH,a=(parse(t.start)-from)/day,b=(parse(t.end)-from)/day+1,x=left+a/total*chartW,w=Math.max(5,(b-a)/total*chartW),pct=Math.max(0,Math.min(100,Number(t.progress)||0));out.push(`<rect x="20" y="${y}" width="${width-40}" height="${rowH}" fill="${i%2?'#f9fafb':'#fff'}"/><text x="28" y="${y+19}" font-size="15" font-weight="600" fill="#182230">${t.type==='milestone'?'◆ ':''}${escSvg(t.name)}</text><text x="28" y="${y+37}" font-size="12" fill="#667085">${escSvg(t.owner||'未指派')}　${escSvg(t.start)}～${escSvg(t.end)}　${pct}%</text><rect x="${x}" y="${y+13}" width="${w}" height="22" rx="5" fill="${t.type==='milestone'?'#d97706':'#3478c8'}"/><rect x="${x}" y="${y+13}" width="${w*pct/100}" height="22" rx="5" fill="#80b4ed"/><line x1="20" y1="${y+rowH}" x2="${width-20}" y2="${y+rowH}" stroke="#eaecf0"/>`)});out.push('</svg>');return {svg:out.join(''),name:p.name};
}
$('pngExport').onclick=()=>{const chart=buildGanttSvg();if(!chart)return;const blob=new Blob([chart.svg],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),img=new Image();img.onload=()=>{const scale=2,canvas=document.createElement('canvas');canvas.width=img.width*scale;canvas.height=img.height*scale;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(b=>{if(!b){Tools.toast('圖片產生失敗',{kind:'warn'});return}const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=(chart.name||'專案')+'_甘特圖.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)},'image/png')};img.onerror=()=>{URL.revokeObjectURL(url);Tools.toast('圖片轉換失敗，請稍後再試',{kind:'warn'})};img.src=url};
$('pdfExport').onclick=()=>{const chart=buildGanttSvg();if(!chart)return;const w=window.open('','_blank');if(!w){Tools.toast('瀏覽器封鎖了列印視窗，請允許此網站開啟彈出視窗',{kind:'warn'});return}w.document.write('<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>'+Tools.esc(chart.name)+' 甘特圖</title><style>@page{size:landscape;margin:10mm}body{font-family:Arial,"Microsoft JhengHei",sans-serif;margin:0}svg{width:100%;height:auto;max-height:180mm;object-fit:contain}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>'+chart.svg+'<script>window.onload=()=>setTimeout(()=>window.print(),300)<\\/script></body></html>');w.document.close()};
$('csv').onclick=()=>{const rows=[['專案','任務','負責人','開始日期','結束日期','完成度','狀態','類型','備註']];data.projects.forEach(p=>(p.tasks||[]).forEach(t=>rows.push([p.name,t.name,t.owner,t.start,t.end,t.progress,t.status,t.type,t.notes])));const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');Tools.download(csv,'專案任務.csv','text/csv;charset=utf-8')};
clearForm();render();
})();
