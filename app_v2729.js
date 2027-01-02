
(function(){
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseYmd=s=>{const p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2])};
const addDays=(s,n)=>{const d=parseYmd(s);d.setDate(d.getDate()+n);return ymd(d)};
const toMin=t=>{const p=String(t||'0:0').split(':').map(Number);return p[0]*60+(p[1]||0)};
const fmt=m=>m==null?'—':pad(Math.floor(m/60))+':'+pad(m%60);
const hrs=m=>{if(typeof EGM!=='undefined'&&EGM&&m<0)m=0;return m?Math.floor(m/60)+':'+pad(m%60):'0:00'};
const normCode=c=>{c=String(c==null?'':c).trim();return /^\d+$/.test(c)?String(parseInt(c,10)):c};
const TODAY=ymd(new Date());
const DOW=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const longDate=s=>{try{return parseYmd(s).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}catch(e){return s}};

const ST={
  present:{label:'حضر',c:'--ok'}, absent:{label:'غياب',c:'--bad'}, mission:{label:'مأمورية',c:'--mission'},
  leave:{label:'إجازة',c:'--leave'}, sick:{label:'مرضي',c:'--sick'}, travel:{label:'سفر',c:'--travel'},
  holiday:{label:'إجازة رسمية',c:'--off'}, weekend:{label:'عطلة أسبوعية',c:'--off'}, future:{label:'—',c:'--off'}, excluded:{label:'مستبعد',c:'--off'}, noatt:{label:'بدون بصمة',c:'--off'}, incomplete:{label:'غير مكتمل',c:'--leave'}
};
const EV_LABEL={mission:'مأمورية',leave:'إجازة',sick:'إجازة مرضية',travel:'سفر',holiday:'إجازة رسمية'};
const DEF={start:'08:00',end:'16:00',s2start:'16:00',s2end:'23:59',grace:10,ot:30,fmult:2,hrate:0,weekend:[5]};

const S={emps:[],events:[],punchDocs:{},cfg:Object.assign({},DEF),tab:'center',date:TODAY,dateAuto:true,filter:'all',editId:null,confirm:null,receipts:{},names:{},sel:new Set(),calcEmp:null};
let DB=null, DL=null, U=null, empByCode={}, dayIdx={}, dayTyp={}, pendingParse=null;

/* ---------- helpers ---------- */
let toastT=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{t.hidden=true},3500)}
async function copyText(txt){
  try{await navigator.clipboard.writeText(txt);toast('تم النسخ');return}catch(e){}
  const f=$('#copyFallback');f.value=txt;f.hidden=false;f.focus();f.select();toast('انسخ النص من المربع ثم اضغط خارجه');
  f.addEventListener('blur',()=>{f.hidden=true},{once:true});
}
async function saveFile(name,text){
  if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
  try{await DL.save({filename:name,data:'﻿'+text})}catch(e){if(e&&e.code!=='declined')toast('تعذر التنزيل')}
}
const csvCell=v=>{v=String(v==null?'':v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const toCsv=rows=>rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
const isViewer=()=>{try{return !!(AUTH.user&&AUTH.user.role!=='admin')}catch(e){return false}};
/* المستخدم «مشاهدة فقط» لا يرى أسماء العمال ولا أكوادهم: رقم مسلسل فقط */
let PRINT_NONAME=false;
const noNamesOn=()=>{try{return localStorage.getItem('icon_noname')==='1'}catch(e){return false}};
function setNoNames(v){try{localStorage.setItem('icon_noname',v?'1':'0')}catch(e){}document.querySelectorAll('.nonamechk').forEach(function(c){c.checked=!!v})}
const hideId=()=>{if(PRINT_NONAME)return true;try{if(AUTH.user)return AUTH.user.role==='viewer'}catch(e){}return document.body.classList.contains('viewer')&&!document.body.classList.contains('sup')};const isSup=()=>{try{return !!(AUTH.user&&AUTH.user.role==='supervisor')}catch(e){return false}};const isFull=()=>{try{return !!(AUTH.user&&AUTH.user.role==='full')}catch(e){return false}};const roMsg=()=>isFull()?'حسابك للمشاهدة الكاملة: لا يمكن التعديل':'حسابك للمشاهدة فقط';
async function safe(fn){if(isViewer()&&!isSup()){toast(roMsg());return false}try{await fn();return true}catch(e){if(e&&e.locked){toast('الشهر '+e.month+' مغلق: التعديل مرفوض. لفتحه اذهب إلى الإعدادات ثم «فتح الشهر» واكتب السبب.');return false}toast('تعذر الحفظ ('+((e&&e.code)||'خطأ')+')');return false}}
function needDb(){if(isViewer()&&!isSup()){toast(roMsg());return false}if(!DB){toast('التخزين غير متاح في هذا العرض. افتح الصفحة من حسابك');return false}return true}

/* ---------- indexes ---------- */
/* device-code alias: durable mapping applied to every punch, whatever path it arrived by.
   Default: code 29 -> IC1267 from 2026-10-21. Override or switch off with settings.punchalias
   ({on:false} disables it; {from:'YYYY-MM-DD',map:{'29':'IC1267'}} retunes it). */
const ALIAS_DEF={on:true,from:'2026-10-21',map:{'29':'IC1267'}};
function aliasCfg(){try{const a=(window.__ik.ST.c.settings||{}).punchalias;return (a&&typeof a==='object')?a:ALIAS_DEF}catch(e){return ALIAS_DEF}}
function aliasCode(code,date){
  const a=aliasCfg();if(!a||a.on===false)return String(code);
  const to=(a.map||{})[String(code)];if(!to)return String(code);
  if(a.from&&String(date)<String(a.from))return String(code);
  return String(to);
}
function rebuild(){
  try{brFillForm()}catch(e){}
  empByCode={};S.emps.forEach(e=>{empByCode[e.code]=e});
  dayIdx={};dayTyp={};
  const estSup={},pOrig={};
  Object.keys(S.punchDocs).forEach(d=>{
    const m={},ty={},byC={};
    (S.punchDocs[d].items||[]).forEach(it=>{
      const a=String(it).split('@');if(a.length<2||!a[0])return;
      const raw=String(a[0]),c=aliasCode(raw,d);
      if(c!==raw)pOrig[c+'_'+d]=raw;
      (byC[c]=byC[c]||[]).push({t:toMin(a[1]),dir:(a[2]==='I'||a[2]==='O')?a[2]:''});
    });
    try{const _h=(window.__ik.ST.c.hadj||{});Object.keys(_h).forEach(function(k){const x=_h[k];if(!x||x.src!=='sup'||x.status!=='approved'||x.abs)return;if(String(x.date)!==String(d))return;const _c=String(x.code);(byC[_c]=byC[_c]||[]).push({t:toMin(x.tin||'08:00'),dir:'I'});if(x.tout)(byC[_c]=byC[_c]||[]).push({t:toMin(x.tout),dir:'O'});});}catch(e){}
    const fxAll=(window.__ik&&window.__ik.ST&&window.__ik.ST.c&&window.__ik.ST.c.pfix)||{};
    Object.keys(byC).forEach(c=>{
      const all=byC[c];let list=all;
      const fx=fxAll[String(c)+'_'+d];
      if(fx&&fx.est&&!fx.restored){
        list=all.filter(o=>{
          if(!o.dir)return true;
          const filled=o.dir==='I'?fx.filledIn:fx.filledOut;
          if(!filled||o.t!==toMin(filled))return true;
          return !all.some(x=>x!==o&&x.dir===o.dir);
        });
        if(list.length!==all.length)estSup[String(c)+'_'+d]=true;
      }
      list.forEach(o=>{
        (m[c]=m[c]||[]).push(o.t);
        if(o.dir){const o2=ty[c]=ty[c]||{i:[],o:[]};(o.dir==='I'?o2.i:o2.o).push(o.t)}
      });
    });
    Object.keys(m).forEach(c=>m[c].sort((a,b)=>a-b));
    dayIdx[d]=m;dayTyp[d]=ty;
  });
  try{window.__ik.ST.estSup=estSup;window.__ik.ST.punchOrig=pOrig}catch(e){}
  renderAll();
}
try{window.__authUsers=function(){try{return (typeof AUTH!=='undefined'&&AUTH&&AUTH.users)||[]}catch(e){return []}}}catch(e){}
const _pjAtDay=(e,ds)=>{try{if(typeof COID!=='undefined'&&COID==='eg')return String(e&&e.proj||'').trim();if(typeof pjAt==='function'){var _p=pjAt(e,ds);return String(_p||(e&&e.proj)||'').trim()}}catch(x){}return String(e&&e.proj||'').trim()};try{window._pjAtDay=_pjAtDay;window.pjAt=(typeof pjAt==='function')?pjAt:window.pjAt}catch(_e){}
const activeEmps=()=>{let _a=S.emps.filter(e=>e.active!==false);try{const _s=(window.__supSite&&window.__supSite())||'';if(_s)_a=_a.filter(e=>_pjAtDay(e,TODAY)===_s)}catch(e){}return _a.sort(__cc)};
/* ---------- exclusion (استبعاد) ---------- */
const isExcl=e=>!!(e&&typeof e.excl==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.excl));
const exclOn=(e,date)=>isExcl(e)&&String(date)>=e.excl;
const exclTxt=e=>isExcl(e)?'مستبعد من '+dmy(e.excl):'';
const exclBadge=e=>isExcl(e)?'<span class="pill" style="--c:var(--bad)">مستبعد من '+dmy(e.excl)+'</span>':'';
const exclWhy=e=>isExcl(e)&&e.exclReason?' · '+e.exclReason:'';
const houseOn=e=>!!(e&&e.house);
const houseDay=(e,date)=>!!(e&&e.house&&(!e.houseFrom||String(date)>=String(e.houseFrom)));
const houseBadge=e=>houseOn(e)?'<span class="pill" style="--c:var(--accent)">'+(e.houseFrom?('حضور دائم من '+dmy(e.houseFrom)):'حضور دائم (سكن)')+'</span>':'';
const hcN=st=>st.filter(t=>!isExcl(t.emp)).length;
/* one vocabulary for the headcount: registered / in the period / excluded */
const REG_N=()=>(S.emps||[]).length, EXC_N=()=>(S.emps||[]).filter(e=>isExcl(e)).length;
/* المستبعدون من الحساب: بتاريخ استبعاد أو سعودي خارج الحساب (إعداد التأمينات) — نفس نطاق الفروع المفعّلة في الحضور */
const EXC_AT=(date)=>{const d=date||(typeof pendEnd==='function'?pendEnd():TODAY);return activeEmps().filter(function(e){try{if(!brPunchOn(brOf(e)))return false}catch(x){}return sauOut(e)||exclOn(e,d)}).length};
const VOC_STYLE='display:flex;flex-wrap:wrap;gap:9px;align-items:center;font-size:12.5px;margin:8px 0;padding:7px 11px;border:1px solid #d7dee8;border-radius:9px;background:#f6f8fc;color:#33415c';
function vocabStrip(inN,inLbl,extra,excN){
  const b=s=>'<b style="color:#0b2136">'+s+'</b>',sep='<span style="opacity:.4">|</span>';
  let _m='all';try{_m=(typeof dMode==='function')?dMode():'all'}catch(e){}
  const _list=(S.emps||[]).filter(e=>_m==='all'||(_m==='ext')===(e.kind==='ext'));
  const _reg=_list.length,_exc=(excN==null?_list.filter(e=>isExcl(e)).length:excN);
  return '<div class="vocab" style="'+VOC_STYLE+'">'+b(L2('المسجلون','Registered'))+' '+_reg+sep+b(L2(inLbl||'داخل الفترة','In period'))+' '+inN+sep+b(L2('المستبعدون','Excluded'))+' '+_exc+(extra?sep+extra:'')+'</div>';
}

/* ---------- shifts / pay systems / totals ---------- */
const SHIFT_L={'1':'الوردية الأولى','2':'الوردية الثانية'};
const PAY_L={monthly:'معين',daily:'يومية'};
const PAY_ORD={monthly:0,daily:1,'':2};
const shiftOf=e=>e&&e.shift==='2'?'2':'1';
const payOf=e=>e&&(e.pay==='daily'||e.pay==='monthly')?e.pay:'';
const payLabel=e=>PAY_L[payOf(e)]||'غير محدد';
const shiftShort=e=>(shiftOf(e)==='2'?'الثانية':'الأولى')+(payOf(e)?' · '+PAY_L[payOf(e)]:'');
const empFilter=(sh,py)=>e=>(!sh||shiftOf(e)===sh)&&(!py||(py==='none'?!payOf(e):payOf(e)===py));
const grpSort=(a,b)=>a.shift.localeCompare(b.shift)||PAY_ORD[a.pay]-PAY_ORD[b.pay];
const sumKeys=(arr,keys)=>arr.reduce((a,g)=>{keys.forEach(k=>{a[k]=(a[k]||0)+g[k]});return a},{});
const fmtAt=iso=>{try{return new Date(iso).toLocaleString(LANG==='en'?'en-GB':'ar-EG',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}};
const recId=(d,s)=>d+'_'+s;
/* ترتيب الموظفين بالكود: الأرقام رقميًا (2 قبل 10 قبل 141)، والكود اللي فيه حروف بيتحسب بالجزء الرقمي (IC905 = 905) */
const __sp=v=>{const t=String(v==null?'':v).trim();const m=t.match(/^([^0-9]*)([0-9]+)(.*)$/);return m?{pre:m[1],num:parseInt(m[2],10),rest:m[3],raw:t}:{pre:t,num:null,rest:'',raw:t}};
/* الأكواد الرقمية الأول تصاعديًا، وبعدها اللي فيها حروف مجمّعة بالبادئة (AC ثم SA) وكل بادئة برقمها */
const __cs=(x,y)=>{
  const ax=String(x==null?'':x).trim(), by=String(y==null?'':y).trim();
  if(ax===''||by==='')return ax===by?0:(ax===''?1:-1);
  const A=__sp(ax),B=__sp(by);
  const aP=(A.pre===''&&A.rest===''&&A.num!==null), bP=(B.pre===''&&B.rest===''&&B.num!==null);
  if(aP!==bP)return aP?-1:1;
  if(aP&&bP)return A.num-B.num;
  if(A.pre!==B.pre)return A.pre<B.pre?-1:1;
  if(A.num!==null&&B.num!==null&&A.num!==B.num)return A.num-B.num;
  if(A.num===null&&B.num!==null)return 1;
  if(A.num!==null&&B.num===null)return -1;
  return ax<by?-1:(ax>by?1:0);
};
const __cc=(a,b)=>__cs(a&&a.code!=null?a.code:'',b&&b.code!=null?b.code:'');
const __ccE=(a,b)=>__cc(a&&a.emp?a.emp:a,b&&b.emp?b.emp:b);
try{window.__cs=__cs;window.__cc=__cc;window.__ccE=__ccE}catch(e){}
const money=v=>(Math.round((+v||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const rateOf=e=>(e&&+e.rate>0)?+e.rate:(+S.cfg.hrate>0?+S.cfg.hrate:0);
const dec=min=>(Math.round((min||0)/60*100)/100).toFixed(2);
const p1=v=>(Math.round((+v||0)*10)/10).toFixed(1);
const rowsHtml=rows=>rows.map(r=>'<tr'+(r[0]==='الإجمالي'?' style="font-weight:700"':(r._b?' style="font-weight:700;background:rgba(127,127,127,.18)"':''))+'>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('');
const tbl=(heads,rows)=>'<table><thead><tr>'+heads.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rowsHtml(rows)+'</tbody></table>';
function groupTotals(rows){
  const g={};
  rows.forEach(r=>{
    if(r.key==='future'||r.key==='excluded'||r.key==='noatt')return;
    const sh=shiftOf(r.emp),py=payOf(r.emp),k=sh+'|'+py;
    const o=g[k]=g[k]||{shift:sh,pay:py,n:0,present:0,absent:0,mission:0,leave:0,travel:0,late:0,worked:0};
    o.n++;
    if(r.key==='present'){o.present++;o.worked+=r.worked||0;if(r.late)o.late++}
    else if(r.key==='absent')o.absent++;
    else if(r.key==='mission')o.mission++;
    else if(r.key==='leave'||r.key==='sick')o.leave++;
    else if(r.key==='travel')o.travel++;
  });
  return Object.keys(g).map(k=>g[k]).sort(grpSort);
}
const DAY_T_HEAD=['الوردية','النظام','العدد','حضر','غياب','متأخرين','ساعات العمل'];
function dayTotalRows(gs){
  const cells=g=>[g.n,g.present,g.absent,g.late,hrs(g.worked)];
  const out=gs.map(g=>[SHIFT_L[g.shift],PAY_L[g.pay]||'غير محدد'].concat(cells(g)));
  if(gs.length>1)out.push(['الإجمالي',''].concat(cells(sumKeys(gs,['n','present','absent','late','worked']))));
  return out;
}
const MON_T_HEAD=['الوردية','النظام','عدد العاملين','أيام الحضور','أيام الغياب','دقائق التأخير','ساعات الإضافي','ساعات العمل','المحتسبة (عمالة خارجية)'];
function monthTotals(st){
  const g={};
  st.forEach(t=>{
    const sh=shiftOf(t.emp),py=payOf(t.emp),k=sh+'|'+py;
    const o=g[k]=g[k]||{shift:sh,pay:py,n:0,present:0,absent:0,mission:0,leave:0,travel:0,lateM:0,ot:0,worked:0,wh:0};
    if(!isExcl(t.emp))o.n++;o.present+=t.present;o.absent+=t.absent;o.mission+=t.mission;o.leave+=t.leave+t.sick;o.travel+=t.travel;o.lateM+=t.lateM;o.ot+=t.ot;o.worked+=t.worked;o.wh+=t.wh;
  });
  return Object.keys(g).map(k=>g[k]).sort(grpSort);
}
function monthTotalRows(gs){
  const cells=g=>[g.n,g.present,g.absent,g.lateM,hrs(g.ot),hrs(g.worked),hrs(g.wh)];
  const out=gs.map(g=>[SHIFT_L[g.shift],PAY_L[g.pay]||'غير محدد'].concat(cells(g)));
  if(gs.length>1)out.push(['الإجمالي',''].concat(cells(sumKeys(gs,['n','present','absent','lateM','ot','worked','wh']))));
  return out;
}
function shiftsShown(){
  const s=['1'];
  if(S.emps.some(e=>e.active!==false&&shiftOf(e)==='2')||S.receipts[recId(S.date,'2')])s.push('2');
  return s;
}
function renderReceipts(){
  const box=$('#dReceipt');
  if(!S.emps.length){box.innerHTML='';return}
  box.innerHTML='<div class="rcpt">'+shiftsShown().map(s=>{
    const id=recId(S.date,s),r=S.receipts[id];
    if(r){
      const who=r.by&&S.names[r.by]?' بواسطة '+esc(S.names[r.by]):'';
      return '<div><span class="pill" style="--c:var(--ok)">✓ تم استلام بيانات '+esc(SHIFT_L[s])+'</span><span class="muted">'+esc(fmtAt(r.at))+who+'</span><button class="btn sm danger" data-rc="'+s+'">'+(S.confirm==='r'+id?'تأكيد الإلغاء':'إلغاء الاستلام')+'</button></div>';
    }
    return '<div><span class="pill" style="--c:var(--off)">لم تُستلم بيانات '+esc(SHIFT_L[s])+'</span><button class="btn sm" data-rc="'+s+'">تأكيد استلام البيانات</button></div>';
  }).join('')+'</div>';
}
async function resolveNames(){
  if(!U)return;
  const ids=Array.from(new Set(Object.keys(S.receipts).map(k=>S.receipts[k].by).filter(Boolean))).filter(i=>!(i in S.names));
  if(!ids.length)return;
  try{const ps=await U.profiles(ids);ids.forEach(i=>{S.names[i]=(ps&&ps[i]&&ps[i].name)||''})}catch(e){ids.forEach(i=>{S.names[i]=''})}
  renderDaily();
}
async function saveHtml(name,html){
  if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
  try{await DL.save({filename:name,data:html});toast('تم الحفظ. افتح الملف واضغط «طباعة»')}catch(e){if(e&&e.code!=='declined')toast('تعذر التنزيل')}
}
function printHtml(title,sub,body){
  const lg=document.querySelector('#brandLogos img.on')||$('.logo'),logo=lg?lg.src:'';
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+egcss('@page{size:A4 landscape;margin:12mm}body{font-family:Tahoma,"Segoe UI",Arial,sans-serif;color:#0f1c2b;font-size:12px}header{display:flex;align-items:center;gap:12px;border-bottom:3px solid #d62b34;padding-bottom:8px;margin-bottom:10px}header img{height:56px}h1{font-size:18px;margin:0;color:#0b2136}h2{font-size:14px;margin:14px 0 4px;color:#0b2136}p{margin:2px 0;color:#566478}table{border-collapse:collapse;width:100%;margin:6px 0 12px}th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:center}th{background:#efe9da;color:#0b2136}.sig{display:flex;gap:40px;margin-top:28px}.sig div{flex:1;border-top:1px solid #0f1c2b;padding-top:4px;text-align:center}button{font:inherit;padding:6px 14px;margin-bottom:10px}thead{display:table-header-group}tr{page-break-inside:avoid}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{.noprint{display:none}}')+'</style></head><body><button class="noprint" onclick="window.print()">طباعة</button><header>'+(logo?'<img src="'+logo+'" alt="">':'')+'<div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div></header>'+body+'<div class="sig"><div>المسؤول عن الحضور</div><div>مدير الموارد البشرية</div></div></body></html>';
}

/* ---------- status logic ---------- */
function eventsFor(code,date){
  let spec=null,hol=null;
  for(const v of S.events){
    if(date<v.from||date>v.to)continue;
    if(v.type==='holiday'){hol=hol||v}else if(String(v.code)===String(code)&&!spec){spec=v}
  }
  return {spec,hol};
}
function dayStatus(e,date){
  const r=dayStatus0(e,date);
  if(r.key==='excluded')return r;
  const a=(S.hadj||{})[e.code+'_'+date];
  if(a)r.man={s:a.status||'approved',src:a.src||'',by:a.by||'',at:a.at||'',site:a.site||'',loc:a.loc||null,geo:a.geo||null,abs:!!a.abs};
  const _pendH=!!(a&&(a.status==='pending'||a.status==='rejected'));
  const _manOk=!!(a&&a.status!=='pending'&&a.status!=='rejected'&&String(date)<=String(TODAY));
  if(a&&typeof a.mins==='number'&&(r.key!=='future'||_manOk)&&!_pendH){
    r.adj=a.mins;r.noOut=false;r.noIn=false;
    if(r.in==null&&a.tin)r.in=toMin(a.tin);
    if(r.out==null&&a.tout)r.out=toMin(a.tout);
    if(a.abs){r.key='absent';}else if(r.key==='absent'||r.key==='weekend'||r.key==='holiday'||r.key==='noatt'||r.key==='future')r.key='present';
    if(a.src==='sup'&&a.status!=='pending'&&a.status!=='rejected')r.note=(r.note?r.note+' · ':'')+(a.abs?'غياب يدوي معتمد':'حضور يدوي معتمد');
    if(!r.worked)r.worked=a.mins;
    if(r.ext){r.mult=parseYmd(date).getDay()===5?(S.cfg.fmult||2):1;r.hours=a.mins;r.wh=a.mins*r.mult}
  }
  if(ksaStaff(e))r.ot=ksaStaffOt(e,date,r);
  if(_pendH)r.note=(r.note?r.note+' · ':'')+(a.status==='pending'?'بانتظار اعتماد الحضور':'حضور يدوي مرفوض');
  /* مصر: بصمة واحدة (بدون انصراف أو بدون حضور) = يوم غير مكتمل — لا ساعات ولا أجر لحد ما المدير يعتمده */
  try{
    if(typeof COID!=='undefined'&&COID==='eg'&&r.key==='present'&&(r.noOut||r.noIn)&&r.adj==null&&!r.man){
      r.incomplete=true;r.worked=0;r.hours=0;r.wh=0;r.ot=0;r.late=0;r.early=0;
      r.note=(r.note?r.note+' · ':'')+'بانتظار اعتماد المدير';
      r.key='incomplete';
    }
  }catch(e){}
  try{const _fx=(window.__ik.ST.c.pfix||{})[String(e.code)+'_'+date];if(_fx&&_fx.est&&!_fx.restored&&!(window.__ik.ST.estSup||{})[String(e.code)+'_'+date]&&r.key!=='future'&&r.key!=='excluded'){r.est=true;r.estTxt='مُقدّر';if(_fx.filledIn)r.estIn=_fx.filledIn;if(_fx.filledOut)r.estOut=_fx.filledOut}}catch(e){}
  return r;
}
function adjBox(r){
  const v=r.adj!=null?(Math.floor(r.adj/60)+':'+pad(r.adj%60)):'';
  const lb=r.incomplete?'اعتماد اليوم':'تعديل الساعات';
  return '<div style="margin-top:6px;display:flex;gap:4px;align-items:center;flex-wrap:wrap"><input class="adjin" type="text" inputmode="decimal" style="width:78px;padding:3px 6px" placeholder="ساعات" aria-label="تعديل ساعات العمل" value="'+v+'" data-c="'+esc(r.emp.code)+'" data-d="'+r.date+'"><button class="btn sm adjsv" type="button">'+lb+'</button>'+(r.adj!=null?'<span class="muted" style="font-size:12px">معدّلة يدوياً</span>':'')+(r.incomplete?'<span class="muted" style="font-size:12px">بدون اعتماد = بدون أجر</span>':'')+'</div>';
}
function brOf(e){return e&&e.br==='riyadh'?'riyadh':'tabuk'}
function brMatch(e){const s=S.br||'all';return s==='all'||brOf(e)===s}
function brName(b){return b==='riyadh'?L2('الرياض','Riyadh'):L2('تبوك','Tabuk')}
function brPunchOn(b){const bp=(S.cfg&&S.cfg.brpunch)||{};return b==='riyadh'?!!bp.riyadh:bp.tabuk!==false}
const SAU_RX=/^(saudi|saudia|ksa|k\.s\.a\.?|السعودية|سعودى|سعودي|سعوديه|سعودية)$/;
const isSau=e=>{const n=String((e&&e.nat)||'').trim();return !!n&&SAU_RX.test(n.toLowerCase())};
const sauOn=()=>{const c=S.cfg||{};return c.nosau!==false};
const sauOut=e=>sauOn()&&isSau(e);
const SAU_NA='\u0644\u0627 \u064a\u0646\u0637\u0628\u0642 (\u0633\u0639\u0648\u062f\u064a)';
function sauNAForm(){try{var el=$('#eNat');if(el&&!el.__sauNA){el.__sauNA=1;el.addEventListener('change',sauNAForm)}var sau=isSau({nat:el?el.value:''});['#eIqx','#ePmx','#eIqama'].forEach(function(s){var inp=$(s);if(!inp)return;var w=inp.parentNode;if(!w)return;var n=w.querySelector('.sau-na');if(sau){if(!n){n=document.createElement('div');n.className='sau-na muted';n.style.fontSize='12px';n.style.marginTop='2px';n.textContent=SAU_NA;w.appendChild(n)}inp.style.display='none'}else{if(n&&n.parentNode)n.parentNode.removeChild(n);inp.style.display=''}})}catch(e){}}

function validProjectShiftDate(s){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;
 const t=new Date(s+'T00:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===s;
}
function projectShiftMarkup(projects,ifts,admin,from){
 const rows=projects.map(p=>{
  const os=ifts.filter(x=>x.projectId===p.id).sort((a,b)=>b.from.localeCompare(a.from));
  return os.length?os.map(x=>[p.name,x.start,x.end,x.from]):[[p.name,'دوام العامل / الشركة','دوام العامل / الشركة','غير محدد']];
 }).flat();
 const labels=['المشروع','حضور متوقع','انصراف متوقع','يبدأ من تاريخ'];
 return '<h2>جدول دوام المشاريع</h2><p class="muted">يُطبّق على المعينين حسب مشروعهم يوم البصمة. من غير وردية محفوظة، النظام يفضل زي ما هو. الإضافي بعد 17:00 (آخر الشيفت).</p>'
  +'<div class="tablebox">'+tbl(labels,rows)+'</div>'+(admin&&projects.length?'<form id="ksaShiftForm"><div class="row"><label class="field">المشروع<select name="project" required>'+projects.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label>'
  +'<label class="field">حضور متوقع<input name="start" type="time" required></label><label class="field">انصراف متوقع<input name="end" type="time" required></label><label class="field">يبدأ من تاريخ<input name="from" type="date" min="'+esc(from)+'" value="'+esc(from)+'" required></label></div>'
  +'<p class="muted">التغيير يبدأ من الغد أو تاريخ بعده. لا يتغير أي يوم سابق. المعاينة تدعم الوردية داخل نفس اليوم.</p><button class="btn primary" type="submit">إضافة وردية</button><p aria-live="polite" id="ksaShiftHint"></p></form>':'');
}
function renderKsaProjectShifts(){
 const box=$('#ksaShiftTable');if(!box)return;
 if(COID!=='sa'||!AUTH.user){box.hidden=true;return;}
 if(box.contains(document.activeElement)&&!$('#p-import').hidden)return;
 const ps=pjList().filter(x=>x.active!==false), admin=AUTH.user.role==='admin';
 box.hidden=false;box.innerHTML=projectShiftMarkup(ps,S.ksaProjectShifts||[],admin,projectShiftEarliest());
 const form=$('#ksaShiftForm');if(!form)return;
 form.onsubmit=async function(evt){
  evt.preventDefault();if(COID!=='sa'||AUTH.user?.role!=='admin'||!DB)return;
  const fd=new FormData(form),p=ps.find(x=>x.id===fd.get('project'));
  const start=String(fd.get('start')||''),end=String(fd.get('end')||''),from=String(fd.get('from')||'');
  const hm=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const hint=$('#ksaShiftHint');
  if(!p||!hm.test(start)||!hm.test(end)||end<=start||!validProjectShiftDate(from)||from<projectShiftEarliest()){hint.textContent='راجع الأوقات والتاريخ. البداية من بكرة على الأقل والانصراف بعد الحضور في نفس اليوم.';return;}
  const btn=form.querySelector('button');btn.disabled=true;
  try{
   const ref=DB.doc('settings/projshift_'+encodeURIComponent(String(p.id))+'_'+from);
   const old=await ref.get();if(old.exists){hint.textContent='فيه وردية محفوظة للمشروع في التاريخ ده. اختر تاريخ تاني.';return;}
   if(from<projectShiftEarliest())return;
   const ok=await safe(()=>ref.set({projectId:p.id,from,start,end}));
   if(ok){form.reset();if(document.activeElement)document.activeElement.blur();renderKsaProjectShifts();toast('تم حفظ وردية المشروع');}
  }finally{btn.disabled=false;}
 };
}
function projectShiftEarliest(now){
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'});
 const p=Object.fromEntries(fmt.formatToParts(now||new Date()).map(x=>[x.type,x.value]));
 const date=new Date(Date.UTC(+p.year,+p.month-1,+p.day+1));
 return date.toISOString().slice(0,10);
}
function projectShiftLookup(site,date){
 if(COID!=='sa'||!site||!date)return null;
 const p=pjList().find(x=>x.name===site); if(!p)return null;
 return (S.ksaProjectShifts||[]).filter(x=>x&&x.projectId===p.id&&x.from<=date).sort((a,b)=>b.from.localeCompare(a.from))[0]||null;
}
function expectedShiftFor(e,date){
 const second=shiftOf(e)==='2';
 const fallback={start:e.start||(second?S.cfg.s2start:S.cfg.start),end:e.end||(second?S.cfg.s2end:S.cfg.end)};
 if(COID!=='sa'||e.kind==='ext'||payOf(e)!=='monthly')return fallback;
 const site=pjAt(e,date),p=projectShiftLookup(site,date);
 return p?{start:p.start,end:p.end,site:site,from:p.from}:fallback;
}
window.__ksaExpectedShift=expectedShiftFor;
/* ---------- حماية: الموظف المعين مش مقاول ---------- */
var ARLAT={'\u0627':'a','\u0623':'a','\u0625':'a','\u0622':'a','\u0628':'b','\u062a':'t','\u062b':'th','\u062c':'j','\u062d':'h','\u062e':'kh','\u062f':'d','\u0630':'dh','\u0631':'r','\u0632':'z','\u0633':'s','\u0634':'sh','\u0635':'s','\u0636':'d','\u0637':'t','\u0638':'z','\u0639':'','\u063a':'gh','\u0641':'f','\u0642':'q','\u0643':'k','\u0644':'l','\u0645':'m','\u0646':'n','\u0647':'h','\u0648':'w','\u064a':'y','\u0649':'a','\u0629':'h','\u0621':'','\u0626':'y','\u0624':'w'};
function supSk(x){return String(x==null?'':x).toLowerCase().replace(/[\u0621-\u064A]/g,function(c){return ARLAT[c]!==undefined?ARLAT[c]:c}).replace(/[^a-z0-9]+/g,' ').replace(/[aeiouy]/g,'').replace(/\s+/g,' ').trim()}
function permPeople(){
  var out=[];
  (S.emps||[]).forEach(function(e){if(!e||e.kind==='ext')return;var n=String(e.name||'').trim();if(!n)return;out.push({code:e.code,name:n,tok:supSk(n).split(' ').filter(Boolean)});});
  return out;
}
function supIsPerson(name){
  try{
    if(typeof COID!=='undefined'&&COID==='eg')return false;
    var k=supSk(name);if(!k)return false;
    var t=k.split(' ').filter(Boolean);if(!t.length)return false;
    if(t.length<2&&String(t[0]||'').length<4)return false;
    var P=permPeople();
    for(var i=0;i<P.length;i++){
      var set={};P[i].tok.forEach(function(x){set[x]=1});
      var all=true;for(var j=0;j<t.length;j++){if(!set[t[j]]){all=false;break}}
      if(all)return {code:P[i].code,name:P[i].name};
    }
    return false;
  }catch(e){return false}
}
function supNames(){
  var seen={},out=[];
  (S.emps||[]).forEach(function(e){
    var v=String((e&&e.sup)||'').trim();
    if(!v||seen[v])return;
    if(supIsPerson(v))return;
    seen[v]=1;out.push(v);
  });
  return out.sort();
}
function badSupWorkers(){return (S.emps||[]).filter(function(e){return e&&e.kind==='ext'&&String(e.sup||'').trim()&&supIsPerson(e.sup)})}
function invSupHint(tg,nx,badSup){
  var t=!tg.length?L2('لا يوجد أي عامل مسجل له شركة توريد. سجّلها من «مركز التحكم ← الموظفين» ← تعديل.','No worker has a supplier yet.')
    :tg.length+L2(' عامل مسجل لهم شركة توريد',' workers have a supplier')+(nx.length?(' — '+L2('منهم ','of them ')+nx.length+L2(' نوعهم «موظف» وليس «عمالة خارجية» فلن يدخلوا في الفاتورة. غيّر النوع من «مركز التحكم ← الموظفين» ← تعديل.',' are employees, not outside labor')):'.');
  if(badSup&&badSup.length)t+=' · ⚠ '+badSup.length+L2(' عمال خارجيين مسجل عليهم اسم موظف معين كشركة توريد (',' outside workers are filed under a permanent employee name (')+badSup.map(function(e){return String(e.code)}).join('، ')+L2(') — مش هيدخلوا في أي فاتورة، واسم الموظف مش هيتعرض كمقاول. عدّل «شركة توريد العمالة» في سجلاتهم.',' ) — excluded from invoices until their supplier is corrected.');
  return t;
}
function invExtEmps(sup){
  return activeEmps().filter(function(e){return e.kind==='ext'&&!(window.__supSelf&&window.__supSelf(e.code))&&(!sup||String(e.sup||'').trim()===sup)&&!supIsPerson(e.sup)&&egIssOk(e)});
}
try{
  document.addEventListener('input',function(ev){
    var t=ev.target;if(!t||t.id!=='eSup')return;
    var hit=supIsPerson(t.value);
    var h=document.getElementById('eSupWarn');
    if(!h){h=document.createElement('div');h.id='eSupWarn';h.style.cssText='font-size:12px;color:#b31e2b;font-weight:700;margin-top:4px';var f=t.closest('.field')||t.parentNode;if(f)f.appendChild(h)}
    h.textContent=hit?('⚠ '+L2('ده اسم موظف معين في الشركة (كود ','This is a permanent employee (code ')+hit.code+L2(') — المعين مش مقاول، ومش هيتعمل له فاتورة مقاول.',' ) — a permanent employee is not a contractor and cannot be invoiced as one.')):'';
  },true);
}catch(e){}

function dayStatus0(e,date){
  if(!brPunchOn(brOf(e)))return {emp:e,date,key:'noatt',in:null,out:null,late:0,early:0,ot:0,noOut:false,noIn:false,note:'',ext:e.kind==='ext',hours:0,mult:1,wh:0,worked:0,exclDate:''};
  if(sauOut(e))return {emp:e,date,key:'excluded',in:null,out:null,late:0,early:0,ot:0,noOut:false,noIn:false,note:'',ext:e.kind==='ext',hours:0,mult:1,wh:0,worked:0,exclDate:''};
  if(exclOn(e,date))return {emp:e,date,key:'excluded',in:null,out:null,late:0,early:0,ot:0,noOut:false,noIn:false,note:'',ext:e.kind==='ext',hours:0,mult:1,wh:0,worked:0,exclDate:e.excl};
  const cfg=S.cfg, expected=expectedShiftFor(e,date);
  const start=toMin(expected.start),end=toMin(expected.end);
  const p=(dayIdx[date]||{})[e.code]||[];
  const r={emp:e,date,key:'absent',in:null,out:null,late:0,early:0,ot:0,noOut:false,note:'',ext:e.kind==='ext',hours:0,mult:1,wh:0,worked:0};
  if(p.length){
    const ty=(dayTyp[date]||{})[e.code];
    if(ty&&(ty.i.length||ty.o.length)){
      // ملف الماكينة فيه نوع الحركة: حضور أول بصمة دخول، وانصراف آخر بصمة خروج
      r.in=ty.i.length?Math.min.apply(null,ty.i):null;
      r.out=ty.o.length?Math.max.apply(null,ty.o):null;
      if(r.in==null)r.noIn=true;
      if(r.out==null)r.noOut=true;
    }else{
      r.in=p[0];
      if(p.length>1&&p[p.length-1]-p[0]>=60)r.out=p[p.length-1];else r.noOut=true;
    }
    if(r.in!=null&&r.out!=null&&r.out>r.in)r.worked=r.out-r.in;
    if(r.in!=null&&r.in>start+cfg.grace)r.late=r.in-start;
    if(r.out!=null){
      if(r.out<end-cfg.grace)r.early=end-r.out;
      if(r.out>end+cfg.ot)r.ot=r.out-end;
    }
    if(!r.ext&&payOf(e)==='daily'){r.late=0;r.early=0;r.ot=0}
    if(r.ext){
      // عمالة خارجية: الساعات من أول بصمة حتى آخر بصمة، والجمعة تُضرب في المضاعف
      r.late=0;r.early=0;r.ot=0;
      r.hours=(r.out!=null&&r.in!=null)?r.out-r.in:0;
      r.mult=parseYmd(date).getDay()===5?(cfg.fmult||2):1;
      r.wh=r.hours*r.mult;
    }
  }
  if(e.hire&&date<e.hire&&!p.length){r.key='future';return r}
  const ev=eventsFor(e.code,date);
  if(ev.spec){r.key=ev.spec.type;r.note=ev.spec.note||'';return r}
  if(p.length){r.key='present';return r}
  if(ev.hol){r.key='holiday';r.note=ev.hol.note||'';return r}
  if(cfg.weekend.indexOf(parseYmd(date).getDay())>=0){r.key='weekend';return r}
  if(date>TODAY){r.key='future';return r}
  if(date===TODAY&&todayPending()){r.key='future';r.pending=true;return r}
  if(houseDay(e,date)){r.key='present';r.house=true;r.note=e.houseFrom?('حضور دائم بدون بصمة من '+dmy(e.houseFrom)):'حضور دائم (سكن)';return r}
  return r;
}

/* ---------- DAILY ---------- */
function dailyRows(skip){
  const q=($('#dQ').value||'').trim().toLowerCase(), dept=$('#dDept').value, ef=empFilter($('#dShift').value,$('#dPay').value), pjD=(($('#dProj')||{}).value||'');
  return activeEmps().filter(e=>brMatch(e)&&ef(e)&&(!pjD||pjOf(e)===pjD)&&(!dept||profOf(e)===dept)&&(dMode()==='all'||(dMode()==='ext')===(e.kind==='ext'))&&(skip||!S.jobF||jobOf(e)===S.jobF)&&(!q||String(e.name).toLowerCase().includes(q)||e.code.includes(q)))
    .sort(__cc)
    .map(e=>dayStatus(e,S.date));
}
function dPagerSync(){
  try{
    var body=document.getElementById('dBody');if(!body)return;
    var box=body.closest('.tablebox')||body.parentNode;
    var host=document.getElementById('dPager');
    if(!host){
      host=document.createElement('div');host.id='dPager';
      host.style.cssText='display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 2px 2px;font-size:13px;direction:rtl';
      box.parentNode.insertBefore(host,box.nextSibling);
      host.addEventListener('click',function(e){
        var b=e.target.closest?e.target.closest('[data-dpg]'):null;if(!b)return;
        var d=b.getAttribute('data-dpg');
        var t=window.__dShown||0,p=window.__dPer||10,cur=window.__dPage||0;
        var pgs=Math.max(1,Math.ceil(t/p));
        var nx=(d==='next')?cur+1:cur-1;
        if(nx<0||nx>pgs-1)return;
        window.__dPage=nx;
        try{S.dPage=nx}catch(x){}
        try{renderDaily()}catch(x){}
        try{var bb=document.getElementById('dBody');var bx=bb?bb.closest('.tablebox'):null;if(bx&&bx.scrollIntoView)bx.scrollIntoView({block:'start'})}catch(x){}
      });
    }
    var total=window.__dShown||0,per=window.__dPer||10,pg=window.__dPage||0;
    if(!total){host.innerHTML='';host.style.display='none';return}
    host.style.display='';
    if(total<=per){host.innerHTML='<span class="muted" style="font-size:12.5px">عدد الصفوف: <b>'+total+'</b></span>';return}
    var pages=Math.ceil(total/per);
    var from=pg*per+1,to=Math.min(total,(pg+1)*per);
    host.innerHTML='<button type="button" class="btn sm" data-dpg="prev"'+(pg<=0?' disabled':'')+'>السابق</button>'
      +'<span style="font-weight:800">صفحة '+(pg+1)+' من '+pages+'</span>'
      +'<span class="muted" style="font-size:12.5px">('+from+'–'+to+' من '+total+' صف)</span>'
      +'<button type="button" class="btn sm" data-dpg="next"'+(pg>=pages-1?' disabled':'')+'>التالي</button>';
  }catch(e){}
}
function renderDaily(){const __r=renderDaily0();try{window.__laborDaily&&window.__laborDaily()}catch(e){console.error(e)}try{dTrNote()}catch(e){}try{dPagerSync()}catch(e){}return __r}
function dTrNote(){
  const body=document.getElementById('dBody');if(!body)return;
  const box=body.closest('.tablebox')||body.parentNode;
  let nt=document.getElementById('dTrNote');
  if(!nt){nt=document.createElement('div');nt.id='dTrNote';nt.className='muted';nt.style.cssText='font-size:12.5px;margin:6px 4px 0';box.parentNode.insertBefore(nt,box.nextSibling)}
  let hide=false;try{hide=isViewer()&&!(typeof isSup==='function'&&isSup())&&!(typeof isFull==='function'&&isFull())}catch(e){}
  const m=String(S.date||'').slice(0,7);
  const l=hide?[]:pjTransfers().filter(x=>String(x.date).slice(0,7)===m);
  if(!l.length){nt.innerHTML='';return}
  nt.innerHTML=l.map(x=>{const e=S.emps.find(y=>String(y.code)===String(x.emp))||{};
    return '↔ '+esc(e.name||x.emp)+' — '+L2('من','from')+' '+dmyW(x.date)+' '+L2('على','to')+' <b>'+esc(x.to||'')+'</b>'}).join('<br>');
}
function renderDaily0(){
  if(!document.getElementById('dDate'))return;   /* الشاشة متشالة (قفل الموظف) */
  $('#dDate').value=S.date;
  $('#dTitle').textContent=longDate(S.date);
  const _dAll=Array.from(new Set(S.emps.map(e=>profOf(e)).filter(Boolean))).sort();
  const _dExt=Array.from(new Set(S.emps.filter(e=>e&&e.kind==='ext').map(e=>profOf(e)).filter(Boolean))).sort();
  const _dStf=Array.from(new Set(S.emps.filter(e=>e&&e.kind!=='ext').map(e=>profOf(e)).filter(Boolean))).sort();
  const depts=(dMode()==='staff'?(_dStf.length?_dStf:_dAll):(_dExt.length?_dExt:_dAll));
  try{var _dsh=document.getElementById('dShift');if(_dsh){var _cur=_dsh.value;var _ks=Array.from(new Set(S.emps.map(function(e){return String(e.shift==null?'':e.shift).trim()}).filter(Boolean))).sort();var _h='<option value="">الكل</option>'+_ks.map(function(k){return '<option value="'+esc(k)+'">'+esc(k==='1'?'الأولى':k==='2'?'الثانية':('وردية '+k))+'</option>'}).join('');if(_ks.length&&_dsh.getAttribute('data-k')!==_h){_dsh.innerHTML=_h;_dsh.setAttribute('data-k',_h);_dsh.value=_ks.indexOf(_cur)>=0?_cur:''}}}catch(e){}
  const sel=$('#dDept'),cur=sel.value;
  sel.innerHTML='<option value="">كل الوظائف والمهن</option>'+depts.map(d=>'<option>'+esc(d)+'</option>').join('');
  sel.value=depts.indexOf(cur)>=0?cur:'';
  const rows=dailyRows();
  const cnt={present:0,absent:0,mission:0,leave:0,sick:0,travel:0,off:0,late:0,incomplete:0};
  rows.forEach(r=>{
    if(r.key==='holiday'||r.key==='weekend')cnt.off++;else if(cnt[r.key]!=null)cnt[r.key]++;
    if(r.key==='present'&&r.late)cnt.late++;
  });
  const tiles=[['all','الكل',rows.length,'--ink'],['present','حضر',cnt.present,'--ok'],['absent','غياب',cnt.absent,'--bad'],
    ['late','متأخرين',cnt.late,'--leave']];
  if(cnt.incomplete>0)tiles.push(['incomplete','غير مكتمل',cnt.incomplete,'--leave']);
  $('#dTiles').innerHTML=tiles.map(t=>'<button class="tile" data-f="'+t[0]+'" aria-pressed="'+(S.filter===t[0])+'" style="--c:var('+t[3]+')"><b>'+t[2]+'</b><span>'+t[1]+'</span></button>').join('');
  const off=rows.length&&rows.every(r=>r.key==='holiday'||r.key==='weekend');
  $('#dBanner').innerHTML=off?'<div class="note">'+(rows[0].key==='holiday'?'اليوم إجازة رسمية':'اليوم عطلة أسبوعية')+'، لا يُحسب غياب.</div>':'';
  const _noO=rows.filter(r=>r.key==='present'&&r.noOut);
  const _noOext=_noO.filter(r=>r.ext).length;
  const _dk2=dMode();
  const _den=_dk2==='ext'?('عمالة خارجية'):(_dk2==='staff'?'معينين':'موظف');
  const _dTot=(_dk2==='ext'?'عمالة خارجية':(_dk2==='staff'?'معين':'موظف'));
  if(_noO.length)$('#dBanner').innerHTML+='<div class="note" style="margin-top:8px;border-color:#f0c9a8;background:#fff5ec;color:#8a4b00"><b>لا يوجد بصمة انصراف</b><div style="margin-top:2px">'+_noO.length+' عامل من إجمالي '+rows.length+' '+_dTot+' — ساعاتهم وتكلفتهم لسه غير محسوبة</div></div>';
  // unknown codes
  const unk=Object.keys(dayIdx[S.date]||{}).filter(c=>!empByCode[c]);
  $('#dUnknown').innerHTML=(unk.length&&!hideId())?'<div class="note">بصمات لأكواد غير مسجلة كموظفين: <b>'+unk.map(esc).join('، ')+'</b> <button class="btn sm" id="addUnk" style="margin-inline-start:8px">إضافتهم كموظفين</button></div>':'';
  const gs=groupTotals(rows);
  $('#dTotals').innerHTML=gs.length?rowsHtml(dayTotalRows(gs)):'<tr><td colspan="7" class="empty">لا توجد بيانات.</td></tr>';
  renderReceipts();
  $('#dDash').innerHTML=dayDash(dailyRows(true));
  try{let _dn=document.getElementById('dNoOut');if(!_dn){_dn=document.createElement('div');_dn.id='dNoOut';$('#dDash').insertAdjacentElement('afterend',_dn)}
    _dn.innerHTML='';}catch(e){}
  $('#dCost').innerHTML='';
  const f=S.filter;
  const shown=rows.filter(r=>f==='all'||(f==='late'?(r.key==='present'&&r.late>0):r.key===f));
  const PER=10;
  var __sig='';try{__sig=[S.date,dMode(),S.filter,S.jobF||'',(document.getElementById('dDept')||{}).value||'',(document.getElementById('dShift')||{}).value||''].join('|')}catch(e){}
  if(window.__dPageSig!==__sig){window.__dPageSig=__sig;S.dPage=0}
  const __pages=Math.max(1,Math.ceil(shown.length/PER));
  let __pg=Math.min(Math.max(0,S.dPage||0),__pages-1);S.dPage=__pg;
  const shownPage=shown.slice(__pg*PER,__pg*PER+PER);
  window.__dShown=shown.length;window.__dPer=PER;window.__dPage=__pg;
  const body=$('#dBody');
  if(!S.emps.length){
    body.innerHTML='<tr><td colspan="8" class="empty">لا يوجد موظفون بعد. ابدأ بإضافة الموظفين من «مركز التحكم ← الموظفين»، ثم استورد البصمات. </td></tr>';return;
  }
  if(!shown.length){body.innerHTML='<tr><td colspan="8" class="empty">لا توجد نتائج لهذا الفلتر.</td></tr>';return}
  body.innerHTML=shownPage.map((r,i)=>{
    const s=ST[r.key];
    const extra=[];
    if(!r.ext&&payOf(r.emp)==='daily'&&r.worked)extra.push('<span class="hrsdup">إجمالي الساعات '+hrs(r.worked)+'</span>');
    if(r.ext&&(r.out!=null||r.adj!=null)){const _hh='ساعات '+hrs(r.hours)+(r.mult>1?' × '+r.mult+' = '+hrs(r.wh):'');extra.push(r.mult>1?_hh:'<span class="hrsdup">'+_hh+'</span>')}
    if(r.ot)extra.push('إضافي '+hrs(r.ot));
    if(r.early)extra.push('انصراف مبكر '+r.early+' د');
    if(r.noOut&&!(S.date===TODAY&&r.in!=null))extra.push('بدون بصمة انصراف');
    if(r.noIn)extra.push('بدون بصمة حضور');
    if(r.note)extra.push(esc(r.note));if(r.est)extra.push('<span class="pill" style="--c:#b45309">مُقدّر</span>');if(r.man&&r.man.src==='sup'){const _mc=r.man.s==='approved'?'#0f766e':(r.man.s==='pending'?'#b45309':'#9b1c1c');extra.push('<span class="pill" style="--c:'+_mc+'">'+(r.man.s==='approved'?(r.man.abs?'غياب يدوي':'يدوي ✓'):(r.man.s==='pending'?'معلّق':'مرفوض'))+(r.man.by?' · '+esc(r.man.by):'')+'</span>')}
    const _nm=hideId()?'<b>#'+(i+1+__pg*PER)+'</b>':esc(r.emp.name);
    const _st='<span class="pill" style="--c:var('+s.c+')">'+s.label+'</span>';
    const _op=S.date===TODAY;
    const _inT=fmt(r.in), _outT=(r.out!=null?fmt(r.out):(_op&&r.in!=null?'بانتظار الانصراف':'—'));
    const _hrT=r.ext?((r.out!=null&&r.hours)?hrs(r.hours):'—'):(r.worked?hrs(r.worked):'—');
    const _mob='<div class="mob"><div class="mob1">'+_nm+' <span class="mjob">'+esc(profOf(r.emp))+'</span></div><div class="mline">'+_st+' حضور '+_inT+' · انصراف '+_outT+(_hrT!=='—'?' · ساعات '+_hrT:'')+'</div></div>';
    return '<tr><td><div class="nmc">'+_nm+'<small>'+esc(r.emp.code)+(r.ext?' · عمالة خارجية':'')+'</small>'+(isExcl(r.emp)?' '+exclBadge(r.emp):'')+(houseOn(r.emp)?' '+houseBadge(r.emp):'')+'</div>'+_mob+'</td><td>'+esc(profOf(r.emp))+'</td><td>'+esc(shiftShort(r.emp))+'</td>'+
      '<td>'+_st+'</td><td>'+fmt(r.in)+'</td><td'+(r.out==null&&_outT!=='—'?' class="pend"':'')+'>'+(r.out!=null?fmt(r.out):_outT)+'</td>'+
      '<td'+(r.late?' class="warn"':'')+'>'+(r.late?r.late+' د':'—')+'</td><td><div class="exc">'+(extra.length?extra.map((x,i)=>(i?'<span class="sep"> · </span>':'')+x).join(''):'<span class="excnull">—</span>')+'</div>'+(r.key==='future'?'':adjBox(r))+'</td></tr>';
  }).join('');
}
/* ملخص اليوم: قسمان مستقلان عن مفتاح الفئة — المعينون إجماليات فقط، والعمالة الخارجية بالتفصيل حسب المهنة، والضغط على الإجمالي يعرض الأسماء */
function sumRows(){
  const q=($('#dQ').value||'').trim().toLowerCase(), dept=$('#dDept').value, ef=empFilter($('#dShift').value,$('#dPay').value), pjD=(($('#dProj')||{}).value||'');
  return activeEmps().filter(e=>brMatch(e)&&ef(e)&&(!pjD||pjOf(e)===pjD)&&(!dept||profOf(e)===dept)&&(!q||String(e.name).toLowerCase().includes(q)||e.code.includes(q)))
    .sort(__cc)
    .map(e=>dayStatus(e,S.date)).filter(r=>r.key!=='future');
}
function sumSec(rows){
  const act=rows.filter(r=>r.key!=='excluded'&&r.key!=='noatt');
  const o={n:act.length,present:0,absent:0,late:0,out:rows.length-act.length,hours:0,wh:0,cost:0,jobs:{}};
  act.forEach(r=>{
    if(r.key==='present'){o.present++;if(r.late)o.late++}
    else if(r.key==='absent')o.absent++;
    if(r.ext){
      o.hours+=r.hours||0;o.wh+=r.wh||0;o.cost+=(r.wh||0)/60*rateOf(r.emp);
      const k=String(profOf(r.emp)).trim()||'غير محدد', j=o.jobs[k]=o.jobs[k]||{k:k,p:0,n:0};
      j.n++;if(r.key==='present')j.p++;
    }else o.hours+=(r.key==='present'?(r.worked||0):0);
  });
  return o;
}
function sumJob(r){return String(profOf(r.emp)).trim()||'—'}
function sumBlock(){
  try{
    if(!S.emps||!S.emps.length)return '';
    const rows=sumRows(), st=sumSec(rows.filter(r=>!r.ext)), lab=sumSec(rows.filter(r=>r.ext));
    const jobs=Object.keys(lab.jobs).map(k=>lab.jobs[k]).sort((a,b)=>b.n-a.n||String(a.k).localeCompare(String(b.k),'ar'));
    const chip=(l,v,a,col)=>'<button type="button" class="btn sm" data-sums="'+a+'" style="border-inline-start:4px solid '+col+';padding:5px 9px"><span style="font-size:12.5px">'+l+'</span> <b style="font-size:14px">'+v+'</b></button>';
    const sec=(t,o,a,extra)=>'<div style="min-width:0"><div style="font-weight:700;margin-bottom:6px">'+t+' <small class="muted">('+o.n+')</small></div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:6px">'+chip('حضر',o.present,a+':present','#17803c')+chip('غاب',o.absent,a+':absent','#d62b34')+(o.out?chip('مستبعد / بدون بصمات',o.out,a+':out','#64748b'):'')+'</div>'+(extra||'')+'</div>';
    const jl=jobs.length?'<div style="margin-top:8px;border-top:1px dashed #d7dee8;padding-top:6px">'+jobs.map(j=>'<div style="display:flex;justify-content:space-between;gap:8px;font-size:13px;line-height:1.6"><span>• '+esc(j.k)+'</span><span><b>'+j.p+'</b> / '+j.n+'</span></div>').join('')+'</div>':'';
    return '<div class="card" style="padding:10px 14px 12px;margin-bottom:12px">'
      +'<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px"><h2 style="font-size:16px;margin:0">إجمالي اليوم</h2><span class="muted" style="font-size:12px">ثابت — لا يتأثر بمفتاح الفئة · اضغط على رقم لعرض الأسماء</span></div>'
      +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px">'
      +sec('المعينون',st,'staff','')
      +sec('العمالة الخارجية',lab,'ext','')
      +'</div>'
      +'<div style="margin-top:10px;font-size:13.5px"><b>الإجمالي بدون المستبعدون:</b> حضر '+(st.present+lab.present)+' من '+(st.n+lab.n)+'</div>'
      +'</div>';
  }catch(e){return ''}
}
function sumList(a){
  try{
    const p=String(a||'').split(':'), grp=p[0], k=p[1];
    const rows=sumRows().filter(r=>(grp==='ext')===!!r.ext&&(k==='present'?r.key==='present':k==='absent'?r.key==='absent':(r.key==='excluded'||r.key==='noatt')));
    const hide=hideId();
    const ttl=(grp==='ext'?'العمالة الخارجية':'المعينون')+' — '+(k==='present'?'الحضور':k==='absent'?'غياب':'المستبعدون / بدون بصمات')+' ('+rows.length+')';
    const th='<tr><th>م</th>'+(hide?'':'<th>الكود</th><th>الاسم</th>')+'<th>الوظيفة</th>'+(k==='present'?'<th>حضور</th><th>انصراف</th>':'')+(k==='out'?'<th>السبب</th>':'')+'</tr>';
    const tb=rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+(hide?'':'<td>'+esc(String(r.emp.code))+'</td><td>'+esc(String(r.emp.name||''))+'</td>')+'<td>'+esc(sumJob(r))+'</td>'+(k==='present'?'<td>'+fmt(r.in)+'</td><td>'+fmt(r.out)+'</td>':'')+(k==='out'?'<td>'+esc(isExcl(r.emp)?('مستبعد من '+dmy(r.emp.excl)+(r.emp.exclReason?' · '+r.emp.exclReason:'')):'بدون بصمات')+'</td>':'')+'</tr>').join('');
    const o=document.createElement('div');o.id='summo';
    o.style.cssText='position:fixed;inset:0;background:rgba(10,20,35,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:14px';
    const c=document.createElement('div');c.dir='rtl';
    c.style.cssText='background:#fff;color:#0f1c2b;border-radius:14px;max-width:760px;width:100%;max-height:84vh;display:flex;flex-direction:column;padding:14px;font:14px/1.6 Tahoma,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.35)';
    c.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px"><h3 style="margin:0;font-size:16px">'+esc(ttl)+'</h3><button type="button" class="btn sm" id="summoX">إغلاق</button></div><div style="overflow:auto"><table><thead>'+th+'</thead><tbody>'+(tb||'<tr><td colspan="6" class="empty">لا يوجد</td></tr>')+'</tbody></table></div>';
    o.appendChild(c);document.body.appendChild(o);
    const close=function(){try{o.remove()}catch(e){}};
    o.addEventListener('click',function(e){if(e.target===o)close()});
    c.querySelector('#summoX').addEventListener('click',close);
  }catch(e){toast('تعذر عرض القائمة')}
}
function dailySummaryText(){
  const rows=sumRows(), st=sumSec(rows.filter(r=>!r.ext)), lab=sumSec(rows.filter(r=>r.ext));
  const L=['ملخص اليوم - '+longDate(S.date),'','■ المعينون ('+st.n+'): حضر '+st.present+' | غاب '+st.absent];
  if(st.out)L.push('مستبعدون أو بدون بصمات (خارج الحساب): '+st.out);
  L.push('','■ العمالة الخارجية ('+lab.n+'): حضر '+lab.present+' | غاب '+lab.absent);
  if(lab.out)L.push('مستبعدون (خارج الحساب): '+lab.out);
  const jobs=Object.keys(lab.jobs).map(k=>lab.jobs[k]).sort((a,b)=>b.n-a.n||String(a.k).localeCompare(String(b.k),'ar'));
  if(jobs.length){L.push('','حسب المهنة (حضر من الإجمالي):');jobs.forEach(j=>L.push('• '+j.k+': '+j.p+' من '+j.n))}
  L.push('','الإجمالي بدون المستبعدون: حضر '+(st.present+lab.present)+' من '+(st.n+lab.n));
  const rc=shiftsShown().filter(s=>S.receipts[recId(S.date,s)]).map(s=>'✓ تم استلام بيانات '+SHIFT_L[s]);
  return L.concat(rc).join('\n');
}

/* ---------- EMPLOYEES ---------- */
function empList(){
  if(!document.getElementById('eQ'))return [];                      /* شاشة الموظفين متشالة */
  const tab=S.empTab==='excl'?'excl':'act';
  const q=($('#eQ').value||'').trim().toLowerCase();
  const ft=($('#eFTrade')||{}).value||'';
  const fp=($('#eFProj')||{}).value||'';
  return activeEmps().filter(e=>brMatch(e)&&(tab==='excl'?isExcl(e):!isExcl(e))&&(!q||String(e.name).toLowerCase().includes(q)||String(e.code).includes(q)||String(e.dept||'').toLowerCase().includes(q)||String(e.iqama||'').toLowerCase().includes(q))&&(!ft||(ft==='_none'?!(e.trade&&trObj(e.trade)):e.trade===ft))&&(!fp||((fp==='_none'||fp==='__none')?!pjNow(e):pjNow(e)===fp))&&(!S.empSup||!!e.imp));
}
const EMP_PAGE=10;
function empPageRows(list){const n=Math.max(1,Math.ceil(list.length/EMP_PAGE));if(!S.empPage||S.empPage<0)S.empPage=0;if(S.empPage>n-1)S.empPage=n-1;return {n:n,from:S.empPage*EMP_PAGE,rows:list.slice(S.empPage*EMP_PAGE,S.empPage*EMP_PAGE+EMP_PAGE)}}
function updateSelInfo(){
  const _egF=(window.__egTypeF?window.__egTypeF(empList()):empList());
  const pr=empPageRows(_egF),l=pr.rows;
  $('#eSelInfo').textContent=S.sel.size?'المحدد: '+S.sel.size:'';
  $('#eAll').checked=l.length>0&&l.every(e=>S.sel.has(e.id));
  const pg=$('#ePager');
  if(pg){
    const tot=_egF.length;
    pg.style.display=tot>EMP_PAGE?'flex':'none';if(tot<=EMP_PAGE)pg.innerHTML='';
    if(tot>EMP_PAGE){
      pg.innerHTML='<button class="btn sm" id="ePrev"'+(S.empPage<=0?' disabled':'')+'>السابق</button>'
        +'<span class="muted" style="font-size:13px">صفحة '+(S.empPage+1)+' من '+pr.n+' · '+(pr.from+1)+'–'+(pr.from+l.length)+' من '+tot+'</span>'
        +'<button class="btn sm" id="eNext"'+(S.empPage>=pr.n-1?' disabled':'')+'>التالى</button>';
    }
  }
}
/* ---- الهيكل الوظيفي ---- */
function orgVal(v){return String(v==null?'':v).trim()}
function renderOrg(){
  const box=$('#orgBox');if(!box)return;
  const ppl=(S.emps||[]).filter(e=>e&&e.kind!=='ext'&&e.active!==false);
  const tot=ppl.length,secs=new Map(),posSet=new Set(),secAgg=new Map();
  const TIPS=[];window.__orgTips=TIPS;const pushTip=function(o){TIPS.push(o);return TIPS.length-1};
  ppl.forEach(e=>{
    const sn=orgVal(e.sector)||"بدون قطاع",dn=orgVal(e.dept)||"بدون إدارة",pn=orgVal(e.pos)||"بدون وظيفة";
    posSet.add(pn.toLowerCase());
    if(!secs.has(sn))secs.set(sn,new Map());
    const dm=secs.get(sn);
    if(!dm.has(dn))dm.set(dn,new Map());
    const pm=dm.get(dn),k=pn.toLowerCase();
    if(!pm.has(k))pm.set(k,{n:0,c:{},nat:{},cmp:{}});
    const it=pm.get(k);it.n++;it.c[pn]=(it.c[pn]||0)+1;
    const _nat=orgVal(e.nat)||"غير محدد",_cmp=ctypeTxt(e.ctype)||"بدون شركة";
    it.nat[_nat]=(it.nat[_nat]||0)+1;it.cmp[_cmp]=(it.cmp[_cmp]||0)+1;
    if(!secAgg.has(sn))secAgg.set(sn,{nat:{},cmp:{}});
    const _sa=secAgg.get(sn);_sa.nat[_nat]=(_sa.nat[_nat]||0)+1;_sa.cmp[_cmp]=(_sa.cmp[_cmp]||0)+1;
  });
  const sArr=Array.from(secs.entries()).map(function(en){
    const sn=en[0],dm=en[1];
    const dArr=Array.from(dm.entries()).map(function(de){
      const dn=de[0],pm=de[1];
      const ps=Array.from(pm.values()).map(function(it){let best='',bc=-1;Object.keys(it.c).forEach(function(kk){if(it.c[kk]>bc){bc=it.c[kk];best=kk}});return {label:best,n:it.n,nat:it.nat,cmp:it.cmp}}).sort(function(a,b){return b.n-a.n||a.label.localeCompare(b.label)});
      let pn2=0;ps.forEach(function(p){pn2+=p.n});
      const _dn={nat:{},cmp:{}};ps.forEach(function(p){Object.keys(p.nat||{}).forEach(function(kk){_dn.nat[kk]=(_dn.nat[kk]||0)+p.nat[kk]});Object.keys(p.cmp||{}).forEach(function(kk){_dn.cmp[kk]=(_dn.cmp[kk]||0)+p.cmp[kk]})});
      return {dn:dn,pn:pn2,ps:ps,nat:_dn.nat,cmp:_dn.cmp};
    }).sort(function(a,b){return b.pn-a.pn||a.dn.localeCompare(b.dn)});
    let n=0;dArr.forEach(function(d){n+=d.pn});
    const _ag=secAgg.get(sn)||{nat:{},cmp:{}};
    return {sn:sn,n:n,dArr:dArr,nat:_ag.nat,cmp:_ag.cmp};
  }).sort(function(a,b){return b.n-a.n||a.sn.localeCompare(b.sn)});
  const dTot=sArr.reduce(function(a,x){return a+x.dArr.length},0);
  const tile=function(l,v,sb){return '<div class="ctl-card"><div class="ctl-l">'+l+'</div><div class="ctl-v">'+v+'</div><div class="ctl-s">'+sb+'</div></div>'};
  const g=$('#orgGrid');
  if(g)g.innerHTML=tile("إجمالي المعينين",String(tot),"كل المعينين بما فيهم السعوديين")+tile("القطاعات",String(sArr.length),"أعلى مستوى في الهيكل")+tile("الإدارات / الأقسام",String(dTot),"مستوى ثانٍ")+tile("الوظائف",String(posSet.size),"وظيفة مختلفة");
  const tr=$('#orgTree');
  if(tr)tr.innerHTML=sArr.map(function(s){
    const si=pushTip({k:'قطاع',n:s.sn,c:s.n,nat:s.nat,cmp:s.cmp});
    return '<details class="org-sec" open><summary class="org-h" data-otip="'+si+'"><span class="org-nm">'+esc(s.sn)+'</span><span class="org-pc">'+Math.round(s.n/(tot||1)*100)+'%</span><span class="org-ct">'+s.n+'</span></summary><div class="org-body">'+s.dArr.map(function(d){
      const di=pushTip({k:'إدارة',n:d.dn,c:d.pn,nat:d.nat,cmp:d.cmp});
      return '<div class="org-d"><div class="org-dh" data-otip="'+di+'"><span class="org-dn">'+esc(d.dn)+'</span><span class="org-dc">'+d.pn+'</span></div><div class="org-pos">'+d.ps.map(function(p){const pi=pushTip({k:'وظيفة',n:p.label,c:p.n,sub:d.dn,nat:p.nat,cmp:p.cmp});return '<span class="org-p" data-otip="'+pi+'">'+esc(p.label)+' <b>'+p.n+'</b></span>'}).join('')+'</div></div>';
    }).join('')+'</div></details>';
  }).join('');
  const nt=$('#orgNote');
  if(nt)nt.textContent="المجموع "+tot+" معين \u00b7 "+sArr.length+" قطاع \u00b7 "+dTot+" إدارة \u00b7 "+posSet.size+" وظيفة. الأرقام من بيانات الموظفين كما هي";
}
try{natFill('');ctypeFill('')}catch(e){}
window.openEmpFile=function(code,name){
  try{
    try{if(typeof window.__egShowTab==='function')window.__egShowTab('emps');else if(typeof setTab==='function')setTab('emps')}catch(e){}
    var e=null;
    if(code!=null&&String(code)!=='')e=(S.emps||[]).filter(function(x){return String(x.code)===String(code)})[0]||null;
    if(!e&&name){var nm=String(name||'').trim();if(nm)e=(S.emps||[]).filter(function(x){return String(x.name||'').trim()===nm})[0]||null}
    var q=document.getElementById('eQ');
    if(e){
      if(q){q.value=String(e.code);try{q.dispatchEvent(new Event('input',{bubbles:true}))}catch(x){}}
      setTimeout(function(){try{
        var btn=document.querySelector('#eBody [data-edit="'+e.id+'"]');
        if(!btn){var _rs=document.querySelectorAll('#eBody [data-edit]');if(_rs.length===1)btn=_rs[0]}
        if(btn)btn.click();
        if(q){q.value='';try{q.dispatchEvent(new Event('input',{bubbles:true}))}catch(x){}}
        var sec=document.getElementById('empDocsSec')||document.getElementById('eCode');
        if(sec&&sec.scrollIntoView)sec.scrollIntoView({block:'center'});
      }catch(x){}},320);
      return true;
    }
    if(q){q.value=String(name||'').trim();try{q.dispatchEvent(new Event('input',{bubbles:true}))}catch(x){}}
    try{toast('العامل ده مش مسجل في قائمة الموظفين — اتفتحت الشاشة مفلترة بالاسم')}catch(x){}
    return false;
  }catch(e){return false}
};
function renderEmps(){
  try{var _bd=$('#eBProjDate');if(_bd&&!_bd.value)_bd.value=TODAY}catch(e){}
  try{if((S.emps||[]).length){var _saC=(S.emps||[]).map(function(e){return [e.code,e.name,e.job||'',e.sup||'',e.kind||'',(e.active===false?0:1)]});localStorage.setItem('sa_emps_cache_v1',JSON.stringify({t:Date.now(),v:_saC}))}}catch(e){}

  try{if($('#orgBox')&&!$('#orgBox').hidden)renderOrg()}catch(e){}
  try{const _n=$('#eNat'),_c=$('#eCType');if(_n&&!S.editId&&!_n.value)natFill('');if(_c&&!S.editId&&!_c.value)ctypeFill('')}catch(e){}
  const all=activeEmps(),_egL=empList(),list=(window.__egTypeF?window.__egTypeF(_egL):_egL),pr=empPageRows(list),pageRows=pr.rows;try{window.__egRenderEmps=renderEmps}catch(e){}
  const nEx=all.filter(isExcl).length,nAct=all.length-nEx;
  if($('#eTabActN'))$('#eTabActN').textContent='('+nAct+')';
  if($('#eTabExclN'))$('#eTabExclN').textContent='('+nEx+')';
  if($('#eTabAct'))$('#eTabAct').className='btn sm'+(S.empTab==='excl'?'':' primary');
  if($('#eTabExcl'))$('#eTabExcl').className='btn sm'+(S.empTab==='excl'?' primary':'');
  if($('#eTabSup')){$('#eTabSup').className='btn sm'+(S.empSup?' primary':'');$('#eTabSupN').textContent='('+all.filter(function(e){return !!e.imp}).length+')'}
  if($('#eRestoreSel'))$('#eRestoreSel').style.display=S.empTab==='excl'?'':'none';
  if(!document.getElementById('eCount'))return;   /* شاشة الموظفين متشالة (قفل الموظف) */
  $('#eCount').textContent=(S.empTab==='excl'?'المستبعدون':'المسجلون')+' ('+(list.length===all.length?all.length:list.length+' من '+all.length)+')';
  $('#eBody').innerHTML=pageRows.length?pageRows.map(e=>{
    const s2=shiftOf(e)==='2';
    return '<tr><td><input type="checkbox" class="chk" data-sel="'+esc(e.id)+'"'+(S.sel.has(e.id)?' checked':'')+' aria-label="تحديد"></td><td class="ecode">'+esc(e.code)+'</td><td class="ename"><span class="enm">'+esc(e.name)+'</span>'+(e.kind==='ext'&&(e.job||e.sup)?'<small>'+esc([e.job,e.sup].filter(Boolean).join(' · '))+'</small>':'')+((e.kind==='ext'||isExcl(e)||houseOn(e))?'<span class="epills">'+(e.kind==='ext'?'<span class="pill" style="--c:var(--mission)">عمالة خارجية</span>':'')+(isExcl(e)?exclBadge(e):'')+(houseOn(e)?houseBadge(e):'')+'</span>':'')+'</td><td>'+esc(e.sector||'')+'</td><td>'+esc(e.dept||'')+'</td><td class="eproj">'+esc(e.proj||'')+'</td><td>'+esc(e.pos||'')+'</td><td>'+esc(ctypeTxt(e.ctype))+'</td><td>'+esc(e.nat||'')+'</td><td>'+(isSau(e)?'<span class="muted">'+SAU_NA+'</span>':esc(e.iqama||''))+'</td><td>'+esc(e.hire||'')+'</td><td data-x="exp">'+expTxt(e)+'</td><td>'+(s2?'الثانية':'الأولى')+'</td><td>'+esc(payLabel(e))+'</td><td>'+(e.rate?money(e.rate):'—')+'</td><td>'+(e.kind==='ext'?'حسب البصمة':esc(e.start||(s2?S.cfg.s2start:S.cfg.start))+' – '+esc(e.end||(s2?S.cfg.s2end:S.cfg.end)))+'</td>'+'<td dir="ltr" style="font-size:12px">'+(e.email?esc(e.email):'<span class="muted">—</span>')+'</td>'+
    '<td><button class="btn sm" data-edit="'+esc(e.id)+'">تعديل</button> <button class="btn sm'+(isExcl(e)?'':' danger')+'" data-excl="'+esc(e.id)+'">'+(isExcl(e)?(S.confirm==='x'+e.id?'تأكيد الرجوع':'رجّع للموظفين'):'استبعاد')+'</button> <button class="btn sm danger" data-del="'+esc(e.id)+'">'+(S.confirm===e.id?'تأكيد الحذف':'حذف')+'</button></td></tr>';
  }).join(''):'<tr><td colspan="18" class="empty">لا يوجد موظفون. أضف موظفاً أو الصق قائمة جماعية.</td></tr>';
  updateSelInfo();
  try{const bd=$('#eBProjDate');if(bd&&!bd.value)bd.value=PJBD||pjToday()}catch(e){}
  try{pjTrFill()}catch(e){}
  const vs=$('#vEmp'),cur=vs.value;
  vs.innerHTML=all.map(e=>'<option value="'+esc(e.code)+'">'+esc(e.name)+' ('+esc(e.code)+')</option>').join('');
  if(cur)vs.value=cur;
}
const empDocId=c=>'e'+c.replace(/[^A-Za-z0-9_-]/g,'_');
/* nat + ctype dropdowns */
const NAT_BASE=['Bangladesh','Egyptian','Saudi','Pakistani','Indian','Yemeni','Afghanistan','Sudanese','Syrian','Jordanian'];
function natList(cur){const st=new Set(NAT_BASE);try{(S.emps||[]).forEach(e=>{const v=String((e&&e.nat)||'').trim();if(v)st.add(v)})}catch(e){}const c=String(cur||'').trim();if(c)st.add(c);return Array.from(st).filter(Boolean).sort((a,b)=>a.localeCompare(b))}
const NAT_AR={'Bangladesh':'بنجلاديش','Bangladeshi':'بنجلاديشي','Egyptian':'مصري','Saudi':'سعودي','Pakistani':'باكستاني','Indian':'هندي','Yemeni':'يمني','Afghanistan':'أفغانستان','Afghan':'أفغاني','Sudanese':'سوداني','Syrian':'سوري','Jordanian':'أردني','Nepali':'نيبالي','Filipino':'فلبيني','Ethiopian':'إثيوبي','Eritrean':'إريتري','Palestinian':'فلسطيني','Lebanese':'لبناني','Iraqi':'عراقي','Libyan':'ليبي','Tunisian':'تونسي','Moroccan':'مغربي','Sri Lankan':'سريلانكي','Indonesian':'إندونيسي','Kenyan':'كيني','Nigerian':'نيجيري'};
function natAr(v){return (typeof EGM!=='undefined'&&EGM&&NAT_AR[v])?NAT_AR[v]:v}
function natFill(cur){const el=$('#eNat');if(!el)return;const c=String(cur||'').trim();el.innerHTML='<option value="">\u2014</option>'+natList(c).map(v=>'<option value="'+esc(v)+'"'+(v===c?' selected':'')+'>'+esc(natAr(v))+'</option>').join('');el.value=c;try{sauNAForm()}catch(e){}}
const CTYPE_LABEL={'Tatweer':'\u062a\u0637\u0648\u064a\u0631','Jehan':'\u062c\u064a\u0647\u0627\u0646','Safwet elkhalej':'\u0635\u0641\u0648\u0629 \u0627\u0644\u062e\u0644\u064a\u062c'};
const ctypeTxt=v=>CTYPE_LABEL[v]||v||'';
function ctypeFill(cur){const el=$('#eCType');if(!el)return;const c=String(cur||'').trim();const o=[['','\u2014']].concat(Object.keys(CTYPE_LABEL).map(k=>[k,CTYPE_LABEL[k]]));if(c&&!CTYPE_LABEL[c])o.push([c,c]);el.innerHTML=o.map(p=>'<option value="'+esc(p[0])+'"'+(p[0]===c?' selected':'')+'>'+esc(p[1])+'</option>').join('');el.value=c}

function resetEmpForm(){S.editId=null;S.editCode='';try{renderEmpDocs('')}catch(e){}try{window.__expxFill(null)}catch(e){}['#eCode','#eName','#eDept','#eStart','#eEnd','#eKind','#eShift','#ePay','#eRate','#eNat','#eJob','#eTrade','#eSup','#eProj','#eRc','#eLv','#eIqx','#eCtx','#ePmx','#eScx','#eIqama','#eHire','#eProb','#eMail','#eBr','#eSector','#ePos','#eCType'].forEach(s=>{$(s).value=''});try{natFill('');ctypeFill('')}catch(e){}$('#eCode').disabled=false;$('#eFormTitle').textContent='إضافة موظف';$('#eCancel').hidden=true;try{$('#eHouse').checked=false;if($('#eHouseFrom'))$('#eHouseFrom').value=''}catch(e){}try{fillExclBox(null)}catch(e){}}

/* ---------- EVENTS ---------- */
const EVE={mission:'Mission',leave:'Leave',sick:'Sick leave',travel:'Travel',holiday:'Public holiday'};
function renderEvents(){
  try{renderLv()}catch(e){}
  const list=S.events.slice().sort((a,b)=>b.from.localeCompare(a.from));
  $('#vBody').innerHTML=list.length?list.map(v=>{
    const s=ST[v.type]||ST.leave, who=v.type==='holiday'?L2('كل الموظفين','All workers'):(hideId()?'—':(empByCode[v.code]?empByCode[v.code].name:L2('كود ','Code ')+v.code));
    const lab=L2(EV_LABEL[v.type]||v.type,EVE[v.type]||v.type);
    return '<tr><td data-nt="1">'+esc(who)+'</td><td><span class="pill" style="--c:var('+s.c+')">'+esc(lab)+(v.type==='holiday'?'':' · '+(v.days!=null?v.days+L2(' يوم (خصم)',' day(s) deducted'):evCal(v)+L2(' يوم',' day(s)')))+'</span></td><td>'+esc(v.from)+'</td><td>'+esc(v.to)+'</td><td>'+esc(v.note||'')+'</td>'+
      '<td><button class="btn sm danger" data-vdel="'+esc(v.id)+'">'+(S.confirm===v.id?L2('تأكيد الحذف','Confirm delete'):L2('حذف','Delete'))+'</button></td></tr>';
  }).join(''):'<tr><td colspan="6" class="empty">'+L2('لا توجد مأموريات أو إجازات مسجلة. ما تسجله هنا يظهر تلقائياً في التقرير اليومي بدل «غياب».','No missions or leaves recorded yet. Anything you log here shows in the daily report instead of "absent".')+'</td></tr>';
}

/* ---------- IMPORT ---------- */
/* ملف الماكينة: الإدارة، الاسم، رقم البصمة، التاريخ والوقت (يوم/شهر/سنة ص/م)، نوع الحركة، المكان، الرقم، الطريقة، الكارت */
function splitMachineLine(line){
  let s=line.trim();
  if(s.length>1&&s[0]==='"'&&s[s.length-1]==='"'&&s.indexOf('""')>0)s=s.slice(1,-1).replace(/""/g,'"');
  const out=[];let cur='',q=false;
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(q){if(ch==='"'){if(s[i+1]==='"'){cur+='"';i++}else q=false}else cur+=ch}
    else if(ch==='"')q=true;
    else if(ch===','){out.push(cur);cur=''}
    else cur+=ch;
  }
  out.push(cur);return out;
}
function parseMachine(txt){
  const lines=txt.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());
  if(!lines.length)return null;
  const hdr=splitMachineLine(lines[0]).map(xnorm);
  const ix=re=>hdr.findIndex(h=>re.test(h));
  const iT=ix(/التاريخ والوقت/),iC=ix(/رقم البصمه/),iN=ix(/^الاسم$/),iK=ix(/نوع الحركه/),iQ=ix(/^الرقم$/),iD=ix(/^الاداره$/);
  if(iT<0||iC<0)return null;
  const items=[],emps={};let bad=0;
  for(let i=1;i<lines.length;i++){
    const p=splitMachineLine(lines[i]);
    const m=String(p[iT]||'').match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\s+(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?/i);
    const code=normCode(p[iC]);
    if(!m||!code){bad++;continue}
    let h=+m[4];const ap=(m[6]||'').toUpperCase();
    if((ap==='م'||ap==='PM')&&h<12)h+=12;
    if((ap==='ص'||ap==='AM')&&h===12)h=0;
    const kind=iK>=0?xnorm(p[iK]):'';
    items.push({code:code,date:m[3]+'-'+pad(+m[2])+'-'+pad(+m[1]),time:pad(h)+':'+m[5],type:/حضور|^in/.test(kind)?'I':(/انصراف|^out/.test(kind)?'O':'')});
    if(!emps[code]){
      const o={code:code};
      o.name=(iN>=0&&cellStr(p[iN]))||('كود '+code);
      if(iQ>=0&&cellStr(p[iQ]))o.iqama=cellStr(p[iQ]);
      if(iD>=0&&cellStr(p[iD]))o.dept=cellStr(p[iD]);
      emps[code]=o;
    }
  }
  return {items:items,bad:bad,emps:emps,machine:true};
}
function parseText(txt){
  const mach=parseMachine(txt);if(mach&&mach.items.length)return mach;
  const items=[];let bad=0;
  txt.split(/\r?\n/).forEach(line=>{
    if(!line.trim())return;
    const m=line.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})[ T]+(\d{1,2}):(\d{2})/);
    if(!m){bad++;return}
    const rest=line.replace(m[0],' ');
    const c=rest.match(/[A-Za-z0-9_-]+/);
    if(!c){bad++;return}
    items.push({code:normCode(c[0]),date:m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]),time:pad(+m[4])+':'+m[5]});
  });
  return {items,bad};
}
function previewImport(){
  const r=parseText($('#iText').value);pendingParse=r.items.length?r:null;
  if(!r.items.length){$('#iPrev').textContent=$('#iText').value.trim()?'لم يتم التعرف على أي بصمة. تأكد أن كل سطر فيه كود وتاريخ ووقت.':'';$('#iGo').disabled=true;return}
  const dates=Array.from(new Set(r.items.map(i=>i.date))).sort();
  const unk=Array.from(new Set(r.items.map(i=>i.code).filter(c=>!empByCode[c])));
  const people=new Set(r.items.map(i=>i.code)).size;
  $('#iOpts').hidden=!(r.machine&&unk.length);
  $('#iPrev').innerHTML=(r.machine?'ملف ماكينة: ':'')+'تم التعرف على <b>'+r.items.length+'</b> بصمة لـ <b>'+people+'</b> موظف من <b>'+dates[0]+'</b> إلى <b>'+dates[dates.length-1]+'</b>'+
    (unk.length?'، منهم <b>'+unk.length+'</b> غير مسجلين: '+unk.slice(0,12).map(c=>esc(r.emps&&r.emps[c]?r.emps[c].name:c)).join('، ')+(unk.length>12?'…':''):'')+(r.bad?'، وتم تجاهل '+r.bad+' سطر':'')+'.';
  $('#iGo').disabled=false;
}
async function doImport(){
  if(!pendingParse||!needDb())return;
  $('#iGo').disabled=true;
  const byDate={};pendingParse.items.forEach(i=>{const c2=aliasCode(i.code,i.date);(byDate[i.date]=byDate[i.date]||[]).push(c2+'@'+i.time+'@'+(i.type||'')+(c2!==String(i.code)?'@'+i.code:''))});
  let added=0,days=0,ok=true,newEmps=0;
  if(pendingParse.emps&&$('#iAdd').checked){
    for(const c of Object.keys(pendingParse.emps)){
      if(empByCode[c])continue;
      const o=Object.assign({},pendingParse.emps[c],{active:true});
      if($('#iExt').checked)o.kind='ext';
      ok=await safe(()=>DB.collection('employees').doc(empDocId(c)).set(o));
      if(!ok)break;newEmps++;
    }
    if(!ok){$('#iGo').disabled=false;return}
  }
  for(const d of Object.keys(byDate).sort()){
    const cur=(S.punchDocs[d]&&S.punchDocs[d].items)||[];const set=new Set(cur);const before=set.size;
    byDate[d].forEach(x=>set.add(x));
    if(set.size===before)continue;
    ok=await safe(()=>DB.collection('punches').doc(d).set({date:d,items:Array.from(set).sort()}));
    if(!ok)break;
    added+=set.size-before;days++;
  }
  if(ok){toast('تم استيراد '+added+' بصمة جديدة في '+days+' يوم'+(newEmps?' وإضافة '+newEmps+' موظف':''));$('#iText').value='';$('#iFile').value='';pendingParse=null;$('#iPrev').textContent='';$('#iOpts').hidden=true;}
  else $('#iGo').disabled=false;
}

/* ---------- MONTHLY ---------- */
function monthDays(m){
  const [y,mo]=m.split('-').map(Number);const out=[];const n=new Date(y,mo,0).getDate();
  for(let d=1;d<=n;d++){const s=m+'-'+pad(d);if(s<=TODAY)out.push(s)}return out;
}
const mGk=()=>S.mG||'job';
const ENT_AR={'Tatweer':'شركة تطوير','Jehan':'جيهان','Safwet elkhalej':'صفوة الخليج','Trust Bright':'Trust Bright'};
const expYears=e=>{const h=String((e&&e.hire)||'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(h))return null;
  const d=new Date(h+'T00:00:00'),n=new Date(String(TODAY)+'T00:00:00');if(isNaN(d)||isNaN(n))return null;
  let y=n.getFullYear()-d.getFullYear();const m=n.getMonth()-d.getMonth();if(m<0||(m===0&&n.getDate()<d.getDate()))y--;return y<0?null:y};
const expTxt=e=>{if(!e||e.kind==='ext')return '<span class="muted">—</span>';const y=expYears(e);if(y==null)return '<span class="muted">—</span>';
  if(y===0)return L2('أقل من سنة','under 1 year');if(y===1)return L2('سنة','1 year');if(y===2)return L2('سنتان','2 years');
  if(y<=10)return y+L2(' سنوات',' years');return y+L2(' سنة',' years')};
const entName=e=>{const v=String((e&&e.sup)||'').trim();return v?(ENT_AR[v]||v):'—'};
const KSA_NONCONTRACT=['\u0627\u0628\u0631\u0627\u0647\u064a\u0645 \u063a\u0627\u0646\u0645'];
const ksaSupOf=e=>{const s=String((e&&e.sup)||'').trim();return (s&&KSA_NONCONTRACT.indexOf(s)<0)?s:'\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'};
const isKSAco=()=>{try{return typeof COID!=='undefined'&&COID==='sa'}catch(e){return false}};
/* قائمة المقاولين في السعودية: من سجلات العمالة الخارجية (مورّد العامل) — مش من خانة الشركة */
const mSupList=()=>{
  if(isKSAco()){
    const xs=S.emps.filter(e=>e.kind==='ext');
    const nm=Array.from(new Set(xs.map(ksaSupOf))).filter(Boolean);
    return nm.sort((a,b)=>a==='\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'?1:b==='\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'?-1:a.localeCompare(b,'ar'));
  }
  return Array.from(new Set(S.emps.map(e=>e.sup||'\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'))).sort((a,b)=>a==='\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'?1:b==='\u063a\u064a\u0631 \u0645\u062d\u062f\u062f'?-1:a.localeCompare(b,'ar'));
};
const mSupOk=e=>{const el=$('#mSup'),v=el?el.value:'';
  if(isKSAco()){if(!v)return egIssOk(e);return e.kind==='ext'&&ksaSupOf(e)===v&&egIssOk(e)}
  return (!v||(e.sup||'\u063a\u064a\u0631 \u0645\u062d\u062f\u062f')===v)&&egIssOk(e)};
function mKindOk(e){const k=(document.getElementById('mKind')||{}).value||'staff';return k==='all'||(k==='ext')===(e.kind==='ext')}
const G31K='icon_g31kind';
function g31Kind(){const el=document.getElementById('g31Kind');if(!el){try{return sessionStorage.getItem(G31K)||'all'}catch(e){return 'all'}}return el.value||'all'}
function g31Ok(x){const k=g31Kind(),ex=x&&(x.ext!==undefined?!!x.ext:x.kind==='ext');return k==='all'||(k==='ext')===!!ex}
function g31Lbl(k){k=k||g31Kind();return k==='ext'?'العمالة الخارجية':k==='staff'?'المعينون':'الكل'}
function g31Init(){try{const el=document.getElementById('g31Kind'),v=sessionStorage.getItem(G31K);if(el&&v&&['all','staff','ext'].indexOf(v)>=0)el.value=v}catch(e){}}
function g31EffLbl(){const pk=(document.getElementById('mKind')||{}).value||'staff',gk=g31Kind();if(pk==='all')return g31Lbl(gk);if(gk==='all'||gk===pk)return g31Lbl(pk);return 'لا يوجد — فلتر الصفحة: '+g31Lbl(pk)+' والكشف: '+g31Lbl(gk)}
const mFilt=(ignoreProject)=>{const f=empFilter($('#mShift').value,$('#mPay').value),g=mGk(),v=S.mJobF,pv=(($('#mProj')||{}).value||'');return e=>f(e)&&mKindOk(e)&&mSupOk(e)&&(ignoreProject||!pv||pjOf(e)===pv)&&(!v||((g==='job'?profOf(e):e[g])||'غير محدد')===v)};
const mRng=()=>{const f=Math.min(31,Math.max(1,+$('#mFrom').value||1)),t=Math.min(31,Math.max(1,+$('#mTo').value||31));return f<=t?[f,t]:[t,f]};
const rngTxt=()=>{const r=mRng();return(r[0]>1||r[1]<31)?' · من يوم '+r[0]+' إلى '+r[1]:''};
function monthStats(m,filt,rng,keepAll){
    const days=monthDays(m).filter(d=>!rng||(+d.slice(8)>=rng[0]&&+d.slice(8)<=rng[1]));
  const mkRow=(e,days,pj)=>{
    const t={emp:e,ext:e.kind==='ext',dm:[],pm:0,miss:0,hrs:0,wh:0,worked:0,present:0,absent:0,mission:0,leave:0,sick:0,travel:0,lateN:0,lateM:0,ot:0,detail:[]};
    days.forEach(d=>{
      const r=dayStatus(e,d);
      if(r.ext){t.hrs+=r.hours;t.wh+=r.wh}
      t.dm[+d.slice(8)-1]={m:r.ext?r.hours:(r.worked||0),k:r.key};if((r.noOut||r.noIn)&&r.adj==null)t.miss++;if(r.key==='incomplete')t.incomplete=(t.incomplete||0)+1;
      t.pm+=r.ext?r.wh:(payOf(e)==='daily'&&r.key==='present'?(r.worked||0)*(parseYmd(d).getDay()===5?(S.cfg.fmult||2):1):0);
      if(t[r.key]!=null&&typeof t[r.key]==='number')t[r.key]++;
      if(r.key==='present'){if(r.late){t.lateN++;t.lateM+=r.late}t.ot+=r.ot;t.worked+=r.worked||0}
      t.detail.push(r);
    });
    t.tot=t.ext?t.hrs:t.worked;t.rate=rateOf(e);t.pays=t.ext||payOf(e)==='daily';t.amt=t.pays?t.pm/60*t.rate:0;
    t.pj=pj;
    return t;
  };
  const out=[];
  activeEmps().filter(e=>brMatch(e)&&(filt?filt(e):true)).forEach(e=>{
    const tfs=pjTfs(e);
    const proj0=pjOf(e);
    if(COID==='sa'&&pjPeriods().some(p=>String(p.emp)===String(e.code)&&days.some(d=>d>=p.from&&(!p.to||d<=p.to)))){
      const segs=[];
      for(const d of days){const p=pjAt(e,d),last=segs[segs.length-1];if(last&&last.project===p)last.days.push(d);else segs.push({project:p,days:[d]});}
      segs.forEach(s=>out.push(mkRow(e,s.days,s.project)));return;
    }
    if(!tfs.length){out.push(mkRow(e,days,proj0));return}
    let cur=proj0,from=null;const segs=[];
    tfs.forEach(x=>{segs.push([cur,from,x.date]);cur=String(x.to||'').trim()||proj0;from=x.date});
    segs.push([cur,from,null]);
    segs.forEach(sg=>{
      const sub=days.filter(d=>(!sg[1]||d>=sg[1])&&(!sg[2]||d<sg[2]));
      if(sub.length)out.push(mkRow(e,sub,sg[0]));
    });
  });
  return out.filter(t=>keepAll||!(isExcl(t.emp)&&t.amt===0&&t.tot===0&&t.present===0));/* المستبعد بلا راتب ولا ساعات من أول الشهر لا يظهر في التقرير الشهري، إلا كشف الراتب فيجده */
}
function egMissCases(from,to){
  try{
    if(typeof COID!=='undefined'&&COID!=='eg')return 0;
    var a=String(from||'').split('-'),b=String(to||'').split('-');
    if(a.length<2||b.length<2)return 0;
    var y=+a[0],m=+a[1],ey=+b[0],em=+b[1],n=0,guard=0;
    while((y<ey||(y===ey&&m<=em))&&guard<36){
      guard++;
      var st=monthStats(y+'-'+egPad2(m),null,null,true);
      missRows(st).forEach(function(o){if(o.d>=from&&o.d<=to)n+=o.n});
      m++;if(m>12){m=1;y++}
    }
    return n;
  }catch(e){return 0}
}
window.__egMissCases=egMissCases;
function missRows(st){
  const by={};
  st.forEach(t=>{(t.detail||[]).forEach(r=>{
    if(r.key!=='present'||r.adj!=null)return;
    if(!(r.noOut||r.noIn))return;
    const o=by[r.date]=by[r.date]||{d:r.date,n:0,items:[]};
    o.n++;o.items.push({code:t.emp.code,name:t.emp.name,noOut:!!r.noOut,noIn:!!r.noIn,ext:!!t.ext,comp:entName(t.emp),br:brName(brOf(t.emp)),pj:pjOf(t.emp)||'—'});
  })});
  return Object.keys(by).sort().map(k=>by[k]);
}
function missBlock(st){
  const days=missRows(st),tot=days.reduce((a,o)=>a+o.n,0);
  const head='<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin-bottom:6px"><h2 style="margin:0;font-size:17px">عدد البصمات الناقصة</h2><span class="pill" style="--c:var(--accent)">'+tot+' حالة في '+days.length+(days.length===1?' يوم':' أيام')+'</span></div>';
  const note='<p class="muted" style="font-size:12.5px;margin:0 0 10px"><b>هذا هو الرقم الرسمي:</b> حالة = يوم لعامل واحد فيه بصمة حضور بدون انصراف أو بصمة انصراف بدون حضور، بعد استبعاد الأيام المعدّلة يدوياً. أرقام «بحاجة إلى مراجعة» في صفحة الاستيراد أعلى من ذلك لأنها تعدّ البصمات الخام قبل التعديل اليدوي وقبل استبعاد الحالات المشروعة مثل الخروج بعد منتصف الليل.</p>';
  if(!days.length)return head+note+'<div class="empty">لا توجد بصمات ناقصة في هذه الفترة.</div>';
  const rows=days.map(o=>{
    const wd=parseYmd(o.d).toLocaleDateString('ar-EG',{weekday:'long'});
    const _no=o.items.filter(x=>x.noOut).length,_ni=o.items.length-_no;
    const _sp=(_no&&_ni)?(o.n+(o.n===1?' بصمة':' بصمات')+' · '+_no+' بدون انصراف · '+_ni+' بدون حضور'):(_no?_no+' بدون بصمة انصراف':_ni+' بدون بصمة حضور');
    return '<div style="padding:8px 0;border-top:1px solid var(--line,#e5e7eb)"><div style="font-weight:700;margin-bottom:4px">'+wd+' '+dmy(o.d)+' <span class="muted" style="font-weight:400">· '+_sp+'</span></div>'+
      '<div style="display:flex;flex-wrap:wrap;gap:6px">'+o.items.map(x=>'<span class="pill" style="--c:#7c4ab8">'+esc(x.name)+' <small class="muted">'+esc(x.code)+'</small> · '+(x.noOut?'بدون بصمة انصراف':'بدون بصمة حضور')+'</span>').join('')+'</div></div>';
  }).join('');
  return head+note+'<div>'+rows+'</div>';
}
function missTbl(st){
  const days=missRows(st),tot=days.reduce((a,o)=>a+o.n,0);
  if(!days.length)return '<h2>عدد البصمات الناقصة</h2><p>لا توجد بصمات ناقصة في هذه الفترة.</p>';
  const rows=days.map(o=>{const _no=o.items.filter(x=>x.noOut).length,_ni=o.items.length-_no;const _sp=(_no&&_ni)?(_no+' بدون انصراف · '+_ni+' بدون حضور'):(_no?_no+' بدون بصمة انصراف':_ni+' بدون بصمة حضور');return '<tr><td>'+dmy(o.d)+'</td><td>'+o.n+'<br><small>'+_sp+'</small></td><td>'+o.items.map(x=>esc(x.name)+' ('+esc(x.code)+') — '+(x.noOut?'بدون بصمة انصراف':'بدون بصمة حضور')).join('<br>')+'</td></tr>'}).join('');
  return '<h2>عدد البصمات الناقصة ('+tot+' بصمة في '+days.length+(days.length===1?' يوم':' أيام')+')</h2>'+
    '<p style="font-size:11px;margin:0 0 6px">البصمة الناقصة = يوم فيه بصمة حضور بدون انصراف أو بصمة انصراف بدون حضور. الأيام المعدّلة يدوياً لا تُحتسب هنا.</p>'+
    '<table><thead><tr><th style="width:110px">التاريخ</th><th style="width:70px">العدد</th><th>الموظفون</th></tr></thead><tbody>'+rows+'</tbody></table>';
}

function missView(){
  const m=$('#mMonth').value,st=egMSt(false);
  return {m:m,st:st,days:missRows(st),tot:missRows(st).reduce((a,o)=>a+o.n,0)};
}
function missSubTxt(v){return (AR_MON[+v.m.slice(5,7)-1]||v.m.slice(0,7))+' '+v.m.slice(0,4)+' · '+v.tot+' بصمة في '+v.days.length+(v.days.length===1?' يوم':' أيام')+rngTxt()}
function openMiss(){
  const v=missView();
  $('#missSub').textContent=missSubTxt(v);
  $('#missBody').innerHTML='<div class="card" style="padding:14px 16px">'+missBlock(v.st)+'</div>';
  const el=$('#missView');el.hidden=false;el.setAttribute('aria-hidden','false');
  document.documentElement.style.overflow='hidden';
  try{el.scrollTop=0}catch(e){}
}
function closeMiss(){
  const el=$('#missView');if(!el)return;
  el.hidden=true;el.setAttribute('aria-hidden','true');
  document.documentElement.style.overflow='';
}
async function missPdf(){
  const v=missView();
  const doc=printHtml('البصمات الناقصة',missSubTxt(v),missTbl(v.st));
  await sendPdf(doc,'missing-punches-'+v.m+'.pdf');
}
async function missXlsx(){
  if(!window.XLSX){toast('تعذر تحميل مكتبة Excel. تأكد من الاتصال بالإنترنت وأعد تحميل الصفحة.');return}
  if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
  const v=missView();
  const H=['التاريخ','اليوم','الكود','الاسم','الشركة','الفرع','المشروع','السبب'];
  const rows=[];
  v.days.forEach(o=>{
    const wd=parseYmd(o.d).toLocaleDateString('ar-EG',{weekday:'long'});
    o.items.forEach(x=>rows.push([dmy(o.d),wd,x.code,x.name,x.comp,x.br,x.pj,x.noOut?'بدون بصمة انصراف':'بدون بصمة حضور']));
  });
  const aoa=[['البصمات الناقصة — '+(AR_MON[+v.m.slice(5,7)-1]||v.m.slice(0,7))+' '+v.m.slice(0,4),v.tot+' بصمة في '+v.days.length+(v.days.length===1?' يوم':' أيام')],['','','','','','','',''],H].concat(rows,[['الإجمالي',v.tot,'','','','','','']]);
  const ws=XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols']=[{wch:12},{wch:11},{wch:9},{wch:30},{wch:20},{wch:10},{wch:22},{wch:20}];
  const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,ws,'البصمات الناقصة');
  await window.__lib('xlsx');
  const out=XLSX.write(wb,{type:'array',bookType:'xlsx',bookSST:true});
  const blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  await DL.save({filename:'missing-punches-'+v.m+'.xlsx',data:blob});
  toast('تم تحميل ملف البصمات الناقصة');
}
document.addEventListener('click',function(e){
  var t=e.target;
  if(t.closest&&t.closest('#mMissBtn')){e.preventDefault();openMiss();return}
  if(t.closest&&t.closest('#missX')){e.preventDefault();closeMiss();return}
  if(t.closest&&t.closest('#missPdf')){e.preventDefault();missPdf().catch(function(){toast('تعذر إنشاء ملف PDF')});return}
  if(t.closest&&t.closest('#missXls')){e.preventDefault();missXlsx().catch(function(){toast('تعذر إنشاء ملف Excel')});return}
},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'||e.keyCode===27){var el=$('#missView');if(el&&!el.hidden)closeMiss()}},true);

function monthlySummaryText(){
  const m=$('#mMonth').value,st=egMSt(false),gs=monthTotals(st);
  return ['تقرير الحضور الشهري - '+m+rngTxt()].concat(gs.map(g=>'• '+SHIFT_L[g.shift]+(g.pay?' - '+PAY_L[g.pay]:'')+': '+g.n+' عامل | حضور '+g.present+' يوم | غياب '+g.absent+(g.lateM?' | تأخير '+g.lateM+' د':'')+' | ساعات '+hrs(g.worked))).join('\n');
}
let __mKindInit=false;function renderMonthly(){if(!__mKindInit&&S.emps&&S.emps.length){__mKindInit=true;{const k=document.getElementById('mKind');if(k)k.value='all'}}const __r=renderMonthly0();try{window.__laborMonthly&&window.__laborMonthly()}catch(e){console.error(e)}try{renderEgPay()}catch(e){console.error(e)}return __r}
function renderMonthly0(){
  const m=$('#mMonth').value;if(!m)return;
  {const el=$('#mSup'),cur=el.value,ks=mSupList(),h='<option value="">الكل</option>'+ks.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('');if(el.dataset.k!==h){el.innerHTML=h;el.dataset.k=h;el.value=ks.indexOf(cur)>=0?cur:''}}
  try{var _msh=document.getElementById('mShift');if(_msh){var _mc=_msh.value;var _mk=Array.from(new Set(S.emps.map(function(e){return String(e.shift==null?'':e.shift).trim()}).filter(Boolean))).sort();var _mh='<option value="">الكل</option>'+_mk.map(function(k){return '<option value="'+esc(k)+'">'+esc(k==='1'?'الأولى':k==='2'?'الثانية':('وردية '+k))+'</option>'}).join('');if(_mk.length&&_msh.getAttribute('data-k')!==_mh){_msh.innerHTML=_mh;_msh.setAttribute('data-k',_mh);_msh.value=_mk.indexOf(_mc)>=0?_mc:''}}}catch(e){}
  const st=egMSt(false);
  $('#mTotals').innerHTML=st.length?rowsHtml(monthTotalRows(monthTotals(st))):'<tr><td colspan="9" class="empty">لا توجد بيانات.</td></tr>';
  $('#mKpi').innerHTML=kpiHtml(st);$('#mJobs').innerHTML=jobsTbl(st);$('#mDash').innerHTML=mDashHtml(m);{const st31=st.filter(function(t){return g31Ok(t)});$('#mGrid').innerHTML=st31.length?gridTbl(st31,false,mRng(),m):'<div class="empty">لا يوجد أحد في هذه الفئة.</div>';const siteHost=$('#mSites');if(siteHost&&COID==='sa'){siteHost.innerHTML=momCard(m,st31)+ksaSiteReport(st31,mRng(),m);siteHost.hidden=!siteHost.innerHTML;}const _c=$('#g31Cap');if(_c){const _h=st31.reduce(function(a,t){return a+t.tot},0),_a=st31.reduce(function(a,t){return a+(t.pays?t.amt:0)},0);_c.textContent='الفئة: '+g31EffLbl()+' · عدد العمال: '+st31.length+' · إجمالي الساعات: '+hrs(_h)+(_a?(EGM?' · الإجمالي: '+money(_a)+' '+EG_CUR:' · الراتب: '+money(_a)+' ريال'):'')}}try{renderPva()}catch(e){}try{renderPest()}catch(e){}try{const _mn=missRows(st).reduce((a,o)=>a+o.n,0);const _mb=$('#mMissBtn');if(_mb)_mb.textContent='البصمات الناقصة'+(_mn?' ('+_mn+')':'')}catch(e){}
  $('#mBody').innerHTML=st.length?st.map((t,i)=>'<tr><td>'+(i+1)+'</td><td>'+(hideId()?'—':esc(t.emp.name)+'<small>'+esc(t.emp.code)+'</small>')+(isExcl(t.emp)?' '+exclBadge(t.emp):'')+(houseOn(t.emp)?' '+houseBadge(t.emp):'')+'</td><td>'+esc(entName(t.emp))+'</td><td>'+(shiftOf(t.emp)==='2'?'الثانية':'الأولى')+'</td><td>'+esc(payLabel(t.emp))+'</td><td>'+t.present+'</td><td'+(t.absent?' class="warn"':'')+'>'+t.absent+'</td><td>'+(t.leave||0)+'</td><td>'+(t.sick||0)+'</td><td>'+(t.mission||0)+'</td><td>'+(t.travel||0)+'</td><td>'+t.lateN+'</td><td>'+t.lateM+'</td><td>'+(t.ext?'—':hrs(t.ot))+'</td><td>'+hrs(t.worked)+'</td><td>'+(t.ext?hrs(t.hrs):'—')+'</td><td>'+(t.ext?hrs(t.wh):'—')+'</td></tr>').join('')
    :'<tr><td colspan="17" class="empty">أضف الموظفين واستورد البصمات ليظهر الملخص الشهري.</td></tr>';
}


/* ---------- EGYPT PAYROLL (يومية + سهر) ---------- */
(function(){var st=document.createElement('style');st.textContent='#egPay .tablebox{overflow-x:auto}#egPay table th,#egPay table td{padding:5px 4px;font-size:12px;white-space:nowrap}#egPay table th{font-size:10.5px;padding:6px 7px}#egPay table td:nth-child(2){white-space:normal;min-width:130px}#egPay table td:nth-child(13){white-space:normal;font-size:11px}';document.head.appendChild(st)})();
var EG_IN=450, EG_OUT=960, EG_NIGHT=990;   /* 07:30 / 16:00 / 16:30 — القيم الافتراضية، والفعلي من إعدادات مصر */
function egShiftCfg(){
  var c=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.egShift)||{};
  function m(v,d){var p=/^(\d{1,2}):(\d{2})$/.exec(String(v||''));return p?(+p[1]*60+ +p[2]):d}
  function t(v,d){return /^\d{1,2}:\d{2}$/.test(String(v||''))?String(v):d}
  return {inMin:m(c.in,450),outMin:m(c.out,960),nightMin:m(c.night,990),inTxt:t(c.in,'07:30'),outTxt:t(c.out,'16:00'),nightTxt:t(c.night,'16:30')};
}
function egShiftApply(){try{var c=egShiftCfg();EG_IN=c.inMin;EG_OUT=c.outMin;EG_NIGHT=c.nightMin}catch(e){}}
window.__egShiftCfg=egShiftCfg;window.__egShiftApply=egShiftApply;
egShiftApply();
/* ---- السهر بالدقايق + الورديات الليلية (مصر): الخروج بعد منتصف الليل يتنسب ليوم الدخول ---- */
function egNm(inMin,outMin){
  if(outMin==null)return 0;
  var eg=true;try{eg=(typeof COID!=='undefined'&&COID==='eg')}catch(e){}
  if(!eg){var hh=Math.floor((outMin-990)/60);return hh>0?hh*60:0}
  var ns=EG_NIGHT;
  var _mn=20;try{var _c=(typeof S!=='undefined'&&S.cfg&&S.cfg.egInv)||{};if(_c.minNight!=null&&_c.minNight!=='')_mn=+_c.minNight||0}catch(e){_mn=20}
  var _m;
  if(inMin!=null&&outMin<inMin){var st=Math.max(inMin,ns);_m=Math.max(0,1440-st)+Math.max(0,outMin)}
  else _m=Math.max(0,outMin-ns);
  return _m>=_mn?_m:0;
}
try{window.__egNm=egNm}catch(e){}
function nh2(x){return Math.round((+x||0)*100)/100}
try{window.__nh2=nh2}catch(e){}
/* ---- خصم التأخير والانصراف المبكر (مصر): دقايق × اليومية/طول الوردية × معامل ---- */
function egDedCfg(){
  var o={},g=15,f=1;
  try{o=(typeof S!=='undefined'&&S.cfg&&S.cfg.egInv)||{}}catch(e){}
  if(o.lateGrace!=null)g=+o.lateGrace||0;
  if(o.lateFactor!=null)f=+o.lateFactor||0;
  return {grace:g,factor:f};
}
function egDedMin(ins,outs,s0,s1,grace){
  if(!ins||!ins.length)return 0;
  var i=Math.min.apply(null,ins),m=0;
  if(s0!=null&&i<900&&i>s0+grace)m+=i-s0-grace;            /* تأخير — ورديات نهارية بس */
  if(outs&&outs.length){var o=Math.max.apply(null,outs);
    if(s1!=null&&o>600&&o>=i&&o<s1)m+=s1-o;}                /* انصراف مبكر — مش بيعدي منتصف الليل */
  return m;
}
try{window.__egDedMin=egDedMin;window.__egDedCfg=egDedCfg}catch(e){}

/* ===== شيفت مصر من الإعدادات (نفس المصدر للحساب والوسم) ===== */
function egShiftLine(){
  try{var c=egShiftCfg();return 'الشيفت '+c.inTxt+' – '+c.outTxt+' · السهر بعد '+c.nightTxt}catch(e){return 'الشيفت 07:30 – 16:00 · السهر بعد 16:30'}
}
window.__egShiftLine=egShiftLine;

function egShiftReadonly(){
  try{
    if(typeof COID==='undefined'||COID!=='eg')return;
    var ids=['sStart','sEnd','sS2Start','sS2End','sGrace','sOt'];
    ids.forEach(function(id){
      var el=document.getElementById(id);
      if(!el)return;
      el.readOnly=true;el.setAttribute('readonly','readonly');
      el.style.background='#f3f6fa';el.style.color='#5b6b80';el.title='للعرض فقط — شيفت مصر بيتحكم فيه من كارت «شيفت مصر والسهر»';
    });
    var card=document.getElementById('sStart');
    var host=card?card.closest('.acc,.card,section'):null;
    if(host&&!host.querySelector('.egRoNote')){
      var n=document.createElement('div');n.className='egRoNote muted';
      n.style.cssText='font-size:12px;margin:6px 0 0;color:#8a5a00;background:#fff8e6;border:1px solid #f0d58a;border-radius:8px;padding:6px 10px';
      n.textContent='قواعد الدوام هنا للعرض فقط ومش بتأثر على حساب مصر. الشيفت الفعلي وسعر السهر بيتحكموا من كارت «شيفت مصر والسهر» فوق.';
      host.appendChild(n);
    }
  }catch(e){}
}
function egShiftCard(){
  try{egShiftReadonly()}catch(e){}
  if(typeof COID==='undefined'||COID!=='eg')return;
  var host=document.getElementById('p-setup');
  if(!host||host.hidden)return;
  if(document.getElementById('egShiftCard')){try{egShiftApply()}catch(e){};return}
  var c=egShiftCfg();
  var d=document.createElement('div');
  d.id='egShiftCard';d.className='card';d.style.cssText='margin:10px 0;padding:12px 14px';
  d.innerHTML='<h3 style="margin:0 0 8px;font-size:15px">شيفت مصر والسهر</h3>'
    +'<div class="muted" style="font-size:12px;margin-bottom:8px">هذه الأرقام هي المصدر الوحيد لحساب اليومية والسهر والتأخير في مصر، وكل الوسوم في الشاشات تُستمد منها. بطاقة «قواعد الدوام» أدناه لا تؤثر على حساب مصر.</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:end">'
    +'<label style="font-size:12.5px">بداية الشيفت<input id="egShIn" type="time" value="'+c.inTxt+'" style="display:block;height:38px;border:1px solid #cfdae5;border-radius:9px;padding:0 8px"></label>'
    +'<label style="font-size:12.5px">نهاية الشيفت<input id="egShOut" type="time" value="'+c.outTxt+'" style="display:block;height:38px;border:1px solid #cfdae5;border-radius:9px;padding:0 8px"></label>'
    +'<label style="font-size:12.5px">بداية السهر<input id="egShNight" type="time" value="'+c.nightTxt+'" style="display:block;height:38px;border:1px solid #cfdae5;border-radius:9px;padding:0 8px"></label>'
    +'<button type="button" class="btn sm" id="egShSave">حفظ الشيفت</button>'
    +'<span id="egShMsg" style="font-size:12.5px;color:#0f766e"></span></div>';
  var anchor=document.getElementById('egInvSet');
  if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(d,anchor.nextSibling);
  else host.appendChild(d);
  document.getElementById('egShSave').onclick=function(){
    var v=function(id,def){var e=document.getElementById(id);var t=e&&e.value;return /^\d{1,2}:\d{2}$/.test(String(t||''))?t:def};
    var nx={in:v('egShIn','07:30'),out:v('egShOut','16:00'),night:v('egShNight','16:30')};
    if(typeof S==='undefined'||!S.cfg)return;
    S.cfg.egShift=nx;
    try{if(typeof DB!=='undefined'&&DB&&DB.doc)safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egShift:nx}))})}catch(e){}
    egShiftApply();
    var m=document.getElementById('egShMsg');if(m){m.textContent='تم الحفظ';setTimeout(function(){m.textContent=''},2500)}
    try{renderDash()}catch(e){}
  };
}
window.__egShiftCard=egShiftCard;

/* ===== لوحة تحليلات مصر (تقرير تكلفة العمالة) ===== */
function egAxPeriod(){
  if(typeof S==='undefined')return {from:'',to:''};
  if(!S.dash)S.dash={};
  var d=S.dash;
  if(!d.day){try{d.day=egLastPunchDay()||TODAY}catch(e){d.day=TODAY}}
  d.from=String(d.day).slice(0,7)+'-01';d.to=d.day;
  return d;
}
function egAxMonthSet(mm){
  if(typeof S==='undefined'||!S.dash)return;
  var last=null;
  try{Object.keys(S.punchDocs||{}).sort().forEach(function(k){if(k.slice(0,7)===mm)last=k})}catch(e){}
  var today=(typeof TODAY!=='undefined'?TODAY:new Date().toISOString().slice(0,10));
  S.dash.day=(last&&last<today)?last:(mm===today.slice(0,7)?today:(last||mm+'-01'));
  egAxPeriod();
}
function egAxRows(){
  var D=dhData();
  return D;
}
function egAxExport(){
  try{
    var D=egAxRows(),d=egAxPeriod();
    var lines=[['الكود','العامل','القسم','شركة التوريد','أيام حضور','ساعات السهر','اليوميات','تكلفة السهر','الإجمالي']];
    D.rows.forEach(function(r){
      var nr=+((r.e&&r.e.nrate)||0),nc=r.night*nr;
      lines.push([r.e.code,r.e.name,r.e.dept||'',r.e.sup||'',r.pres,r.night,Math.round((r.cost-nc)*100)/100,Math.round(nc*100)/100,Math.round(r.cost*100)/100]);
    });
    var csv='﻿'+lines.map(function(l){return l.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(',')}).join(String.fromCharCode(13,10));
    var b=new Blob([csv],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
    a.href=URL.createObjectURL(b);a.download='labor-cost-'+d.from+'_'+d.to+'.csv';document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},800);
  }catch(e){alert('تعذر التصدير: '+e)}
}
function egExecRender(){
  var pn=document.getElementById('p-exec');if(!pn)return;
  var d=egAxPeriod(),D=egAxRows();
  var T=document.getElementById('exTitle'),U=document.getElementById('exSub');
  if(T)T.textContent='لوحة التحليلات — ICON مصر';
  if(U)U.textContent='تكلفة العمالة والحضور · '+dmy(d.from)+' → '+dmy(d.to)+' · '+D.emps+' عامل';
  ['exPres','exWa','exMail','exPdf'].forEach(function(id){var e=document.getElementById(id);if(e)e.hidden=true});
  var xl=document.getElementById('exXls');if(xl){xl.hidden=false;xl.textContent='تصدير Excel';xl.onclick=egAxExport}
  ['exFilt','exPeriod','exCmp','exProf','exDrill','exPlan','exStOt'].forEach(function(id){var e=document.getElementById(id);if(e)e.innerHTML=''});
  var fw=document.getElementById('exFwrap');if(fw)fw.hidden=true;
  var fsum=document.getElementById('exFltSum');
  if(fsum){
    fsum.innerHTML='<input type="month" id="egAxMonth" value="'+String(d.day).slice(0,7)+'" style="height:34px;border:1px solid #cfdae5;border-radius:8px;padding:0 8px">';
    var mo=document.getElementById('egAxMonth');
    if(mo)mo.onchange=function(){egAxMonthSet(this.value);egExecRender()};
  }
  var tot={pres:0,night:0,cost:0,nc:0,miss:0};
  D.rows.forEach(function(r){tot.pres+=r.pres;tot.night+=r.night;tot.cost+=r.cost;tot.nc+=r.night*+((r.e&&r.e.nrate)||0);tot.miss+=(r.miss||0)+(r.oo||0)});
  var daily=tot.cost-tot.nc;
  var cases=(typeof egMissCases==='function')?egMissCases(d.from,d.to):0;
  var nW=D.emps||D.rows.length;
  function kpi(t,v,s){return '<div class="ex-k" style="--c:#0f766e"><small>'+t+'</small><b>'+v+'</b><div class="ex-u">'+(s||'')+'</div></div>'}
  var kp='';
  kp+=kpi('عمال في الفلتر',nW,'');
  kp+=kpi('أيام حضور',tot.pres,'من '+D.days.length+' يوم');
  kp+=kpi('ساعات السهر',nh2(tot.night),'ساعة');
  kp+=kpi('تكلفة اليوميات',money(daily),'ج.م');
  kp+=kpi('تكلفة السهر',money(tot.nc),'ج.م');
  kp+=kpi('إجمالي التكلفة',money(tot.cost),'ج.م');
  kp+=kpi('البصمات الناقصة',cases,'حالة (الرقم الرسمي)');
  kp+=kpi('متوسط التكلفة/عامل',money(nW?tot.cost/nW:0),'ج.م');
  var K=document.getElementById('exKpi');if(K)K.innerHTML=kp;
  var kd=document.getElementById('exKpiDet');if(kd)kd.innerHTML='';
  var ins=document.getElementById('exIns');
  if(ins)ins.innerHTML='<div class="ex-card ex-ins"><h3>الملخص</h3><ul>'
    +'<li>الفترة: '+dmy(d.from)+' → '+dmy(d.to)+' · '+D.days.length+' يوم.</li>'
    +'<li>أعلى قسم تكلفة: '+(function(){var m=null;try{var by={};D.rows.forEach(function(r){var k=r.e.dept||'غير محدد';by[k]=(by[k]||0)+r.cost});Object.keys(by).forEach(function(k){if(!m||by[k]>m.v)m={k:k,v:by[k]}})}catch(e){}return m?(esc(m.k)+' — '+money(m.v)+' ج.م'):'—'})()+'.</li>'
    +'<li>الشيفت: '+egShiftLine()+'.</li></ul></div>';
  var att=D.days.map(function(ds){return {l:ds.slice(8),v:(D.daily[ds]||{}).p||0,d:ds}});
  var sec=D.days.map(function(ds){return {l:ds.slice(8),v:(D.daily[ds]||{}).n||0,d:ds}});
  var byDo={},bySo={};
  D.rows.forEach(function(r){var k=r.e.dept||'غير محدد',s=r.e.sup||'غير محدد';byDo[k]=(byDo[k]||0)+r.cost;bySo[s]=(bySo[s]||0)+r.cost});
  function toArr(o){var a=[];Object.keys(o).forEach(function(k){a.push({k:k,v:o[k]})});return a.sort(function(x,y){return y.v-x.v})}
  var byD=toArr(byDo),byS=toArr(bySo);
  var ch=document.getElementById('exCharts');
  if(ch)ch.innerHTML='<div class="dhc"><h3>حضور العمال يوم بيوم</h3>'+dhLine(att,'#0f766e')+'</div>'
    +'<div class="dhc"><h3>ساعات السهر يوم بيوم</h3>'+dhLine(sec,'#4A7FA3')+'</div>'
    +'<div class="dhc"><h3>التكلفة حسب القسم</h3>'+dhBar(byD,'#5B21B6',money,'dept')+'</div>'
    +'<div class="dhc"><h3>التكلفة حسب شركة التوريد</h3>'+dhBar(byS,'#0c6fb4',money,'sup')+'</div>';
  var list=D.rows.slice().sort(function(a,b){return b.cost-a.cost});
  var rowsHtml=list.slice(0,40).map(function(r){
    var nr=+((r.e&&r.e.nrate)||0),nc=r.night*nr;
    return '<tr><td>'+esc(r.e.name)+'</td><td>'+esc(r.e.code||'')+'</td><td>'+esc(r.e.dept||'—')+'</td><td>'+r.pres+'</td><td>'+r.night+'</td><td>'+money(r.cost-nc)+'</td><td>'+money(nc)+'</td><td><b>'+money(r.cost)+'</b></td></tr>';
  }).join('');
  var pr=document.getElementById('exProf');
  if(pr)pr.innerHTML='<div class="ex-card"><div class="ex-dh"><h3>تكلفة العمالة لكل عامل</h3><span class="ex-badge '+(list.length?'ok':'bad')+'">'+list.length+' عامل · أعلى 40</span></div>'
    +'<div class="tablebox"><table class="ex-tbl"><thead><tr><th>العامل</th><th>الكود</th><th>القسم</th><th>أيام</th><th>سهر</th><th>يوميات</th><th>سهر (ج.م)</th><th>الإجمالي</th></tr></thead><tbody>'
    +(rowsHtml||'<tr><td colspan="8">لا توجد بيانات في هذه الفترة.</td></tr>')
    +'</tbody><tfoot><tr><th>الإجمالي</th><th></th><th></th><th>'+tot.pres+'</th><th>'+tot.night+'</th><th>'+money(daily)+'</th><th>'+money(tot.nc)+'</th><th>'+money(tot.cost)+'</th></tr></tfoot></table></div></div>';
}
window.__egExecRender=egExecRender;
function egShowTab(t){
  try{
    if(typeof S!=='undefined')S.tab=t;
    try{if(typeof setTab==='function')setTab(t)}catch(e0){}
    [].forEach.call(document.querySelectorAll('.panel'),function(p){p.hidden=(p.id!=='p-'+t)});
    try{location.hash=t}catch(e){}
    try{[].forEach.call(document.querySelectorAll('#tabs button[data-tab]'),function(b){b.setAttribute('aria-selected',String(b.dataset.tab===t))})}catch(e){}
    if(t==='exec'){try{egExecRender()}catch(e){}}
    if(t==='slip'){try{slipFill()}catch(e){};try{renderSlip()}catch(e){}}
    if(t==='dash'){try{renderDash()}catch(e){}}
    if(t==='egimp'){try{egReviewRender()}catch(e){}}
    [0,80,250,600].forEach(function(ms){setTimeout(function(){try{if(typeof S!=='undefined')S.tab=t;[].forEach.call(document.querySelectorAll('.panel'),function(p){p.hidden=(p.id!=='p-'+t)})}catch(e){}},ms)});
    return true;
  }catch(e){return false}
}
window.__egShowTab=egShowTab;
/* بند القائمة: الراوتر الداخلي مش بيوصل لـ slip/exec، فبنربط بالنص مباشرة */
document.addEventListener('click',function(ev){
  try{
    var el=ev.target;
    while(el&&el!==document.body&&!(el.tagName==='A'||el.tagName==='BUTTON'))el=el.parentElement;
    if(!el||el===document.body)return;
    var tx=String(el.textContent||'').replace(/\s+/g,' ').trim();
    if(tx.indexOf('الرواتب والكشوف')>=0||tx.indexOf('الرواتب')===0||tx.indexOf('كشف الراتب')>=0||tx.indexOf('قسيمة راتب')>=0){ev.preventDefault();egShowTab('slip');try{var dr=document.getElementById('smDrawer');if(dr)dr.hidden=true}catch(e){}}
    else if(tx.indexOf('لوحة التحليلات وتكلفة العمالة')===0){ev.preventDefault();egShowTab('dash');try{if(typeof S!=='undefined'){S.dash=S.dash||{};S.dash.rep='dept'}renderDash();var rp=document.getElementById('dhReps');if(rp&&rp.scrollIntoView)setTimeout(function(){try{rp.scrollIntoView({block:'center'})}catch(e){}},150)}catch(e){}try{var dr2=document.getElementById('smDrawer');if(dr2)dr2.hidden=true}catch(e){}}
  }catch(e){}
},true);
window.__egAnalytics=function(mode){
  try{
    try{if(location.hash.slice(1)!=='exec')location.hash='exec'}catch(e){}
    function _show(){try{[].forEach.call(document.querySelectorAll('.panel'),function(p){p.hidden=(p.id!=='p-exec')});var pn=document.getElementById('p-exec');if(pn)pn.hidden=false}catch(e){}}
    _show();egExecRender();
    var _n=0,_t=setInterval(function(){_n++;_show();try{egExecRender()}catch(e){}if(_n>=4)clearInterval(_t)},400);
    if(mode==='cost'){setTimeout(function(){var t=document.getElementById('exProf');if(t&&t.scrollIntoView)try{t.scrollIntoView({block:'start'})}catch(e){}},120)}
    return true;
  }catch(e){return false}
};
/* keep the shift label + settings card alive */
(function(){
  function tick(){
    try{var l=document.getElementById('egShiftLbl1');if(l)l.textContent=egShiftLine()}catch(e){}
    try{egShiftCard()}catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tick);else tick();
  setInterval(tick,1500);
})();

function egIdxByDay(days){
  var by={},n={};
  for(var d=0;d<days.length;d++){
    var ds=days[d],it=((S.punchDocs||{})[ds]||{}).items||[];
    var man=(window.__egManItems?window.__egManItems(ds):[])||[];
    var m={};
    for(var i=0;i<it.length;i++){var p=String(it[i]).split('@');var a=m[p[0]];if(!a){a=m[p[0]]=[]}a.push(p)}
    for(var j=0;j<man.length;j++){var q=String(man[j]).split('@');var b=m[q[0]];if(!b){b=m[q[0]]=[]}b.push(q)}
    by[ds]=m;n[ds]=it.length+man.length;
  }
  return {by:by,n:n};
}
function egMin(t){var p=String(t||'').split(':');if(p.length<2)return null;var h=+p[0],m=+p[1];if(isNaN(h)||isNaN(m))return null;return h*60+m}
/* ---- فترة المرتب: النص الأول 1–15 والنص التاني 16–آخر الشهر ---- */
function egLastDay(m){var y=+String(m||'').slice(0,4),mo=+String(m||'').slice(5,7);if(!y||!mo)return 31;return new Date(y,mo,0).getDate()}
function egPerRng(m,val){var last=egLastDay(m);if(val==='h1')return [1,Math.min(15,last)];if(val==='h2')return [16,last];return [1,last]}
function egPerLabel(m,val){var r=egPerRng(m,val),n=Math.max(0,r[1]-r[0]+1);return 'من '+egDmy(String(m)+'-'+pad(r[0]))+' إلى '+egDmy(String(m)+'-'+pad(r[1]))+' · '+n+' يوم'}
window.__egLastDay=egLastDay;window.__egPerRng=egPerRng;
function egPayRows(m,rng){
  var _egDcg=egDedCfg();
  var days=monthDays(m).filter(function(d){return !rng||(+d.slice(8)>=rng[0]&&+d.slice(8)<=rng[1])}), out=[];
  var IDX=egIdxByDay(days);
  activeEmps().forEach(function(e){
    if(e.excl)return;
    var dr=+e.drate||0, nr=+e.nrate||0, nd=0, dayAmt=0, nh=0, namt=0, miss=0, oo=0, first=null, last=null, mins=0, dedMin=0;
    var _code=String(e.code);
    days.forEach(function(ds){
      var it=(IDX.by[ds]||{})[_code]||[], ins=[], outs=[];
      for(var i=0;i<it.length;i++){
        var p=it[i];
        var t=egMin(p[1]); if(t==null)continue;
        if(p[2]==='O')outs.push(t); else if(p[2]==='I')ins.push(t);
      }
      if(!ins.length&&!outs.length)return;
      var _apprOK=false;try{var _ap=((S.hadj||{})[_code+'_'+ds])||null;_apprOK=!!(_ap&&_ap.status!=='pending'&&_ap.status!=='rejected'&&(_ap.mins!=null||_ap.tout))}catch(e){}
      var _complete=(outs.length&&ins.length)||_apprOK;
      if(ins.length&&_complete){nd++;dayAmt+=dr;var f=Math.min.apply(null,ins);if(first==null||f<first)first=f;}
      dedMin+=egDedMin(ins,outs,EG_IN,EG_OUT,_egDcg.grace);
      if(outs.length){
        var o=Math.max.apply(null,outs);if(last==null||o>last)last=o;
        if(ins.length){var h=(window.__egNm?window.__egNm(Math.min.apply(null,ins),o):0)/60;if(h>0){nh+=h;namt+=h*nr;}
          var _w=o-Math.min.apply(null,ins);if(_w<0)_w+=1440;if(_w>0)mins+=_w;}
        else oo++;
      } else if(ins.length) miss++;
    });
    var _shift=Math.max(60,(EG_OUT-EG_IN)),_dedAmt=Math.round(dedMin*(dr/_shift)*_egDcg.factor*100)/100;
    out.push({e:e,dr:dr,nr:nr,nd:nd,dayAmt:dayAmt,nh:nh,namt:namt,miss:miss,oo:oo,tot:Math.round((dayAmt+namt-_dedAmt)*100)/100,mins:mins,dedMin:dedMin,dedAmt:_dedAmt});
  });
  out.sort(__ccE);
  return out;
}
/* ---- فاتورة المقاول في مصر: أيام × يومية + سهر، من البصمات مباشرة ---- */
function egInvLines(sup,f,t){
  if(!f||!t||f>t)return [];
  var _issI=(window.__egCurIss?window.__egCurIss(sup):'');
  var emps=activeEmps().filter(function(e){return e.kind==='ext'&&!(window.__supSelf&&window.__supSelf(e.code))&&(!sup||String(e.sup||'').trim()===sup)&&(window.__egWorkerIssOk?window.__egWorkerIssOk(e,_issI):true)});
  var g={},d=parseYmd(f),end=parseYmd(t),n=0;
  while(d<=end&&n<366){
    var ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    var items=((S.punchDocs||{})[ds]||{}).items||[];items=items.concat(window.__egManItems?window.__egManItems(ds):[]);
    emps.forEach(function(e){
      var ins=[],outs=[],code=String(e.code);
      for(var i=0;i<items.length;i++){var p=String(items[i]).split('@');if(p[0]!==code)continue;var tt=egMin(p[1]);if(tt==null)continue;if(p[2]==='O')outs.push(tt);else if(p[2]==='I')ins.push(tt);}
      if(!ins.length)return;
      var dr=+e.drate||0,nr=+e.nrate||0,job=(window.jobEn||function(x){return x})(e.job||'غير محدد');
      var key=job+'|'+dr,o=g[key]=g[key]||{job:job,rate:dr,days:0,dayAmt:0,nh:0,namt:0,nrate:nr};
      o.days++;o.dayAmt+=dr;
      if(outs.length){var oo=Math.max.apply(null,outs);var h=(window.__egNm?window.__egNm(Math.min.apply(null,ins),oo):0)/60;if(h>0){o.nh+=h;o.namt+=h*nr}}
    });
    d.setDate(d.getDate()+1);n++;
  }
  return Object.keys(g).map(function(k){return g[k]});
}
/* ---- التقرير الشهري في مصر: نفس حساب اليومية/السهر (egPayRows) بشكل صفوف التقرير الشهري ---- */
function egMonthRows(m,rng){
  var _egDcg=egDedCfg();
  var days=monthDays(m).filter(function(d){return !rng||(+d.slice(8)>=rng[0]&&+d.slice(8)<=rng[1])});
  var filt=null;try{filt=mFilt()}catch(e){filt=null}
  var wk=(S.cfg&&S.cfg.weekend)||[5];
  var out=[];
  var IDX=egIdxByDay(days);
  activeEmps().forEach(function(e){
    if(e.excl)return;
    if(filt&&!filt(e))return;
    var dr=+e.drate||0,nr=+e.nrate||0;
    var nd=0,dayAmt=0,nh=0,namt=0,miss=0,oo=0,hsum=0,abs=0,dm=[],detail=[],dedMin=0;
    var _code=String(e.code);
    days.forEach(function(ds){
      var items=(IDX.by[ds]||{})[_code]||[],ins=[],outs=[];
      for(var i=0;i<items.length;i++){
        var p=items[i];
        var t0=egMin(p[1]);if(t0==null)continue;
        if(p[2]==='O')outs.push(t0);else if(p[2]==='I')ins.push(t0);
      }
      var cell={m:0,k:''};
      var rec={emp:e,date:ds,key:'',in:null,out:null,worked:0,noIn:false,noOut:false,ext:true,hours:0,mult:1,wh:0,late:0,early:0,ot:0,adj:null};
      if(!ins.length&&!outs.length){
        /* غياب: يوم فيه بصمات مستوردة، مش جمعة، وبعد تاريخ التعيين */
        if((IDX.n[ds]||0)&&wk.indexOf(parseYmd(ds).getDay())<0&&(!e.hire||ds>=e.hire)){cell.k='absent';rec.key='absent';abs++}
      }else{
        rec.in=ins.length?Math.min.apply(null,ins):null;
        rec.out=outs.length?Math.max.apply(null,outs):null;
        rec.key='present';
        if(ins.length){nd++;dayAmt+=dr;cell.k='present';dedMin+=egDedMin(ins,outs,EG_IN,EG_OUT,_egDcg.grace)}
        if(outs.length){
          if(ins.length){
            var h=(window.__egNm?window.__egNm(rec.in,rec.out):0)/60;if(h>0){nh+=h;namt+=h*nr}
            var w=rec.out-rec.in;if(w<0)w+=1440;hsum+=w;rec.worked=w;rec.hours=w;cell.m=w;
          }else{oo++;rec.noIn=true}
        }else{miss++;rec.noOut=true}
      }
      dm[+ds.slice(8)-1]=cell;
      detail.push(rec);
    });
    var _dedAmt=Math.round(dedMin*(dr/Math.max(60,(EG_OUT-EG_IN)))*_egDcg.factor*100)/100;
    out.push({emp:e,ext:true,dm:dm,pm:hsum,miss:miss+oo,hrs:hsum,wh:hsum,worked:hsum,
      present:nd,absent:abs,mission:0,leave:0,sick:0,travel:0,lateN:0,lateM:0,ot:0,
      detail:detail,rate:dr,pays:true,amt:Math.round((dayAmt+namt-_dedAmt)*100)/100,tot:hsum,
      dayAmt:dayAmt,nh:nh,namt:namt,dedMin:dedMin,dedAmt:_dedAmt,pj:pjOf(e)});
  });
  return out;
}
/* مصدر واحد لصفوف التقرير الشهري: مصر من بصمات اليومية/السهر، والسعودية زي ما هي */
function egMSt(g31){
  const m=$('#mMonth').value;if(!m)return [];
  if(EGM)return egMonthRows(m,mRng()).filter(function(t){return !g31||g31Ok(t)});
  if(COID==='sa'){const f=mFilt(true),pv=(($('#mProj')||{}).value||'');return monthStats(m,e=>f(e)&&(!g31||g31Ok(e)),mRng()).filter(t=>!pv||t.pj===pv);}
  return monthStats(m,function(e){return mFilt()(e)&&(!g31||g31Ok(e))},mRng());
}
function renderEgPay(){
  var box=document.getElementById('egPay'); if(!box)return;
  var mm=document.getElementById('egMonth'); if(mm&&!mm.value){var d0=new Date();mm.value=d0.getFullYear()+'-'+pad(d0.getMonth()+1)}
  var m=(mm&&mm.value)||(document.getElementById('mMonth')||{}).value; if(!m)return;
  var _ps=document.getElementById('egPer'), _pv=_ps?_ps.value:'all';
  var _pr=(_pv==='h1'||_pv==='h2')?egPerRng(m,_pv):null;
  var _pl=document.getElementById('egPerLbl'); if(_pl)_pl.textContent=egPerLabel(m,_pv);
  var rows=egPayRows(m,_pr);
  if(!rows.length){box.hidden=true;box.innerHTML='';return}
  box.hidden=false;
  var T={n:rows.length,nd:0,dayAmt:0,nh:0,namt:0,miss:0,oo:0,tot:0,mins:0,dedAmt:0};
  rows.forEach(function(r){T.nd+=r.nd;T.dayAmt+=r.dayAmt;T.nh+=r.nh;T.namt+=r.namt;T.miss+=r.miss;T.oo+=r.oo;T.tot+=r.tot;T.mins+=(r.mins||0);T.dedAmt+=(r.dedAmt||0)});
  var chip=function(l,v,w){return '<div style="background:#f3f6fb;border:1px solid #dbe3ef;border-radius:10px;padding:8px 12px;min-width:96px"><div style="font-size:11.5px;color:#5a6a85;margin-bottom:2px">'+l+'</div><div style="font-size:15px;font-weight:800;color:'+(w?'#b42318':'#0b2136')+'">'+v+'</div></div>'};
  var h='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:10px">'
    +'<h2 style="margin:0;font-size:17px">حساب اليومية والسهر — ICON Egypt</h2>'
    +'<span class="muted" style="font-size:12.5px">'+egShiftLine()+' · '+esc(m)+' · '+esc(egPerLabel(m,_pv))+'</span></div>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">'
    +chip('عدد العمال',T.n)
    +chip('أيام الحضور',T.nd)
    +chip('إجمالي الساعات',(Math.round(T.mins/60*100)/100).toFixed(2))
    +chip('إجمالي اليوميات',money(T.dayAmt)+' ج')
    +chip('ساعات السهر',(Math.round(T.nh*100)/100).toFixed(2))
    +chip('إجمالي السهر',money(T.namt)+' ج')
    +chip('خصومات التأخير والانصراف',money(T.dedAmt)+' ج')
    +chip('الإجمالي العام',money(T.tot)+' ج')
    +(function(){try{if(typeof COID!=='undefined'&&COID==='eg'){var _d=dhS();var _n=egMissCases(_d.from,_d.to);if(_n)return chip('البصمات الناقصة',_n+' حالة',1)}return (T.miss||T.oo?chip('أيام ناقصة بصمة',(T.miss+T.oo)+' يوم',1):'')}catch(e){return ''}})()
    +'</div>';
  var body=rows.map(function(r,i){
    var note='';
    if(r.miss&&r.oo)note='<span class="warn">بصمة ناقصة: '+r.miss+' · خروج بدون دخول: '+r.oo+'</span>';
    else if(r.miss)note='<span class="warn">بصمة ناقصة (دخول بدون خروج): '+r.miss+'</span>';
    else if(r.oo)note='<span class="warn">خروج بدون دخول (خارج الإجمالي): '+r.oo+'</span>';
    else note='<span class="muted">—</span>';
    return '<tr>'
      +'<td>'+(i+1)+'</td>'
      +'<td>'+esc(r.e.name)+'</td>'
      +'<td>'+esc(r.e.code||'')+'</td>'
      +'<td>'+esc(r.e.proj||'')+'</td>'
      +'<td>'+esc(r.e.dept||'')+'</td>'
      +'<td>'+money(r.dr)+'</td>'
      +'<td>'+money(r.nr)+'</td>'
      +'<td>'+r.nd+'</td>'
      +'<td>'+((Math.round((r.mins||0)/60*100)/100).toFixed(2))+'</td>'
      +'<td>'+money(r.dayAmt)+'</td>'
      +'<td>'+((Math.round(r.nh*100)/100).toFixed(2))+'</td>'
      +'<td>'+money(r.namt)+'</td>'
      +'<td style="color:#b42318">'+money(r.dedAmt||0)+'</td>'
      +'<td style="font-weight:800">'+money(r.tot)+'</td>'
      +'<td style="font-size:12px">'+note+'</td>'
      +'</tr>';
  }).join('');
  h+='<div class="tablebox" style="overflow-x:auto;max-width:100%"><table style="width:100%;min-width:940px"><thead><tr>'
    +'<th>م</th><th>العامل</th><th>الكود</th><th>الشركة</th><th>القسم</th>'
    +'<th>اليومية</th><th>سهر/ساعة</th><th>أيام</th><th>ساعات</th><th>اليوميات</th>'
    +'<th>ساعات السهر</th><th>قيمة السهر</th><th>خصم تأخير/انصراف</th><th>الإجمالي</th><th>تنبيه</th>'
    +'</tr></thead><tbody>'+body
    +'<tr style="background:#f4efe2;font-weight:800"><td colspan="7">الإجمالي</td><td>'+T.nd+'</td><td>'+((Math.round(T.mins/60*100)/100).toFixed(2))+'</td><td>'+money(T.dayAmt)+'</td><td>'+(Math.round(T.nh*100)/100).toFixed(2)+'</td><td>'+money(T.namt)+'</td><td style="color:#b42318">'+money(T.dedAmt)+'</td><td>'+money(T.tot)+'</td><td></td></tr>'
    +'</tbody></table></div>';
  h+='<p class="muted" style="font-size:12.5px">يوم فيه بصمة دخول = اليومية كاملة (بدون خصم تأخير). السهر = الساعات الكاملة بعد 16:30 (الكسر بيتلغي) × سعر ساعة السهر، والخروج 16:30 أو أقل = صفر سهر. دخول بدون خروج = يومية بدون سهر + «محتاج مراجعة». خروج بدون دخول = لا يُحسب ويبقى للمراجعة.</p>';
  box.innerHTML=h;
  try{egReviewRender()}catch(e){}
}
window.__egPayRows=egPayRows;try{window.__egPayRender=renderEgPay;window.__egRender=renderMonthly}catch(e){}window.__egSupCfg=egSupCfg;window.__egSupSet=function(n,o){if(!n)return null;var m=egSupStore();m[n]={cit:!!(o&&o.cit),si:Math.max(0,+(o&&o.si)||0),siMode:'add',iss:(o&&o.iss)==='ايكون بانلز'?'ايكون بانلز':'ايكون للمشروعات'};try{if(typeof S!=='undefined'&&S.cfg&&typeof needDb==='function'&&needDb())safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egSup:m}))})}catch(e){}try{renderInv()}catch(e){}return m[n]};


/* ---------- DASHBOARD (مصر: يومية + سهر · السعودية: ساعات) ---------- */
function dhMin(t){var p=String(t||'').split(':');if(p.length<2)return null;var h=+p[0],m=+p[1];if(isNaN(h)||isNaN(m))return null;return h*60+m}
function egPunchDays(){var P=S.punchDocs||{},out=[];Object.keys(P).forEach(function(k){var it=(P[k]||{}).items||[];if(it.length)out.push(k)});return out.sort()}
function egLastPunchDay(){var a=egPunchDays();return a.length?a[a.length-1]:null}
function egDmy(ds){var p=String(ds||'').split('-');return p.length===3?(p[2]+'/'+p[1]+'/'+p[0]):String(ds||'')}
function dhS(){if(!S.dash)S.dash={};var d=S.dash;if(typeof EGM!=='undefined'&&EGM){if(!d.dayPicked){var _lp=egLastPunchDay();d.day=_lp||TODAY}d.from=String(d.day).slice(0,7)+'-01';d.to=d.day;if(!d.rep)d.rep='month';return d}if(!d.from){var mm=(document.getElementById('mMonth')||{}).value||String(TODAY).slice(0,7);d.from=mm+'-01';d.to=TODAY}if(!d.rep)d.rep='month';return d}
function dhDays(a,b){var out=[],c=new Date(a+'T00:00:00'),e=new Date(b+'T00:00:00');if(isNaN(c)||isNaN(e)||c>e)return out;while(c<=e&&out.length<400){out.push(c.getFullYear()+'-'+pad(c.getMonth()+1)+'-'+pad(c.getDate()));c.setDate(c.getDate()+1)}return out}
function dhEmp(){var d=dhS();return activeEmps().filter(function(e){return !e.excl&&(!d.dept||e.dept===d.dept)&&(!d.sup||e.sup===d.sup)&&egIssOk(e)&&(!d.job||e.job===d.job)&&(!d.q||String(e.name||'').indexOf(d.q)>=0||String(e.code).indexOf(d.q)>=0)})}
function dhData(){
  var d=dhS(),eg=(typeof COID!=='undefined'&&COID==='eg'),days=dhDays(d.from,d.to),emps=dhEmp(),rows=[],daily={};
  days.forEach(function(ds){daily[ds]={p:0,n:0,c:0,h:0}});
  var IDX=egIdxByDay(days);
  emps.forEach(function(e){
    var pres=0,night=0,cost=0,hrs=0,miss=0,oo=0;
    var _code=String(e.code);
    days.forEach(function(ds){
      var it=(IDX.by[ds]||{})[_code]||[],ins=[],outs=[];
      for(var i=0;i<it.length;i++){var q=it[i];var t=dhMin(q[1]);if(t==null)continue;if(q[2]==='O')outs.push(t);else ins.push(t)}
      if(!ins.length&&!outs.length)return;
      if(ins.length){pres++;cost+=(+e.drate||0);daily[ds].p++;daily[ds].c+=(+e.drate||0)}
      if(outs.length){var o=Math.max.apply(null,outs);
        if(ins.length){var inn=Math.min.apply(null,ins),h=o-inn;if(h<0)h+=1440;hrs+=h/60;daily[ds].h+=h/60;
          if(eg){var nh=(window.__egNm?window.__egNm(inn,o):0)/60;if(nh>0){night+=nh;cost+=nh*(+e.nrate||0);daily[ds].n+=nh;daily[ds].c+=nh*(+e.nrate||0)}}}
        else oo++;
      } else if(ins.length)miss++;
    });
    rows.push({e:e,pres:pres,night:night,cost:cost,hrs:hrs,miss:miss,oo:oo});
  });
  return {rows:rows,days:days,eg:eg,daily:daily,emps:emps.length};
}
function dhBar(items,color,fmt,kind){
  var mx=Math.max.apply(null,items.map(function(i){return i.v}))||1;
  if(!items.length)return '<div class="muted" style="font-size:12px">لا توجد بيانات.</div>';
  return items.map(function(i){return '<div class="dhr" data-dhk="'+esc(kind||'')+'" data-dhv="'+esc(i.k)+'" title="'+esc(i.k)+' — '+(fmt?fmt(i.v):i.v)+'" style="cursor:pointer"><div class="l">'+esc(i.k)+'</div><div class="t"><div class="f" style="width:'+(i.v/mx*100).toFixed(1)+'%;background:'+color+'"></div></div><div class="v">'+(fmt?fmt(i.v):i.v)+'</div></div>'}).join('');
}
function dhLine(series,color,label){
  var W=700,H=150;if(!series.length)return '<div class="muted" style="font-size:12px">لا توجد بيانات.</div>';
  var mx=Math.max.apply(null,series.map(function(s){return s.v}))*1.15||1;
  var pts=series.map(function(s,i){return [30+i*((W-50)/Math.max(1,series.length-1)),H-26-(s.v/mx)*(H-50)]});
  var path=pts.map(function(p,i){return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' ');
  var area=path+' L '+pts[pts.length-1][0].toFixed(1)+' '+(H-26)+' L '+pts[0][0].toFixed(1)+' '+(H-26)+' Z';
  var dots=pts.map(function(p,i){return '<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="5" fill="'+color+'" data-dhd="'+esc(series[i].d||'')+'" style="cursor:pointer"><title>'+esc((series[i].d||series[i].l)+' — '+series[i].v)+'</title></circle>'}).join('');
  var xl=series.map(function(s,i){return '<text x="'+pts[i][0].toFixed(1)+'" y="'+(H-8)+'" font-size="9.5" fill="#7a8798" text-anchor="middle">'+esc(s.l)+'</text>'}).join('');
  return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" preserveAspectRatio="none"><path d="'+area+'" fill="'+color+'" fill-opacity=".10"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.2"/>'+dots+xl+'</svg>';
}
function renderDash(){
  var box=document.getElementById('p-dash');if(!box)return;
  var d=dhS(),eg=(typeof COID!=='undefined'&&COID==='eg');
  var f=document.getElementById('dhFrom'),t=document.getElementById('dhTo');
  if(f&&!f.value)f.value=d.from;if(t&&!t.value)t.value=d.to;
  if(eg){
    try{var _fb=document.getElementById('dhFromBox'),_tb=document.getElementById('dhToBox'),_db=document.getElementById('dhDayBox');
      if(_fb)_fb.hidden=true;if(_tb)_tb.hidden=true;if(_db)_db.hidden=false;
      if(typeof egFillDhDay==='function')egFillDhDay(d.day);
    }catch(e){}
  }
  var emps=activeEmps();
  function fillSel(id,vals,cur,all){var el=document.getElementById(id);if(!el)return;var h='<option value="">'+all+'</option>'+vals.map(function(v){return '<option value="'+esc(v)+'">'+esc(v)+'</option>'}).join('');if(el.dataset.k!==h){el.innerHTML=h;el.dataset.k=h}el.value=cur||''}
  fillSel('dhDept',Array.from(new Set(emps.map(function(e){return e.dept}).filter(Boolean))).sort(),d.dept,'كل الأقسام');
  fillSel('dhSup',Array.from(new Set(emps.map(function(e){return e.sup}).filter(Boolean))).sort(),d.sup,'كل شركات التوريد');
  fillSel('dhJob',Array.from(new Set(emps.map(function(e){return e.job}).filter(Boolean))).sort(),d.job,'كل المهن');
  var q=document.getElementById('dhQ');if(q&&q.value!==(d.q||''))q.value=d.q||'';
  var D=dhData(),rows=D.rows,n=D.emps;
  var egEmpty=false;
  if(eg){
    var _it=((S.punchDocs||{})[d.day]||{}).items||[];
    egEmpty=!_it.length;
    var _last=egLastPunchDay(),_de=document.getElementById('dhEmpty');
    if(_de){
      var _a=_de.querySelector('.dhEt'),_b=_de.querySelector('.dhEs');
      if(egEmpty){
        if(_a)_a.textContent='لا توجد بصمات في اليوم ده';
        if(_b)_b.textContent=(_last?('آخر يوم فيه بصمات '+egDmy(_last)):'لا توجد أي بصمات مستوردة')+' — اختر يوم من القائمة اللي فوق.';
        _de.hidden=false;
      }else{_de.hidden=true}
    }
    ['dhKpi','dhCharts','dhReps','dhTable'].forEach(function(_i){var _e=document.getElementById(_i);if(_e)_e.hidden=egEmpty});
    if(egEmpty){var _s0=document.getElementById('dhSub');if(_s0)_s0.textContent='بيانات يوم '+egDmy(d.day)+' · الفترة '+egDmy(d.from)+' → '+egDmy(d.to)+' · '+n+' عامل · يومية + سهر';try{egScrub()}catch(e){};return}
  }
  var tot={pres:0,night:0,cost:0,hrs:0,miss:0,oo:0};
  rows.forEach(function(r){tot.pres+=r.pres;tot.night+=r.night;tot.cost+=r.cost;tot.hrs+=r.hrs;tot.miss+=r.miss;tot.oo+=r.oo});
  var lastDay=D.days.length?D.days[D.days.length-1]:null;
  var td=lastDay?D.daily[lastDay]:{p:0,n:0,h:0};
  var sub=document.getElementById('dhSub');
  if(sub)sub.textContent=eg?('بيانات يوم '+egDmy(d.day)+' · الفترة '+egDmy(d.from)+' → '+egDmy(d.to)+' · '+n+' عامل · يومية + سهر'):(d.from+' → '+d.to+' · '+n+' عامل · '+(eg?'يومية + سهر':'ساعات'));
  function card(t,v,s,cls){return '<div class="kpi '+(cls||'')+'"><div class="kt">'+t+'</div><div class="kv">'+v+'</div>'+(s?'<div class="ks">'+s+'</div>':'')+'</div>'}
  var kp='';
  if(eg){
    kp+=card('حضور اليوم',td.p,'من '+n+' · '+(n?Math.round(td.p/n*100):0)+'%','hi');
    kp+=card('غياب اليوم',Math.max(0,n-td.p),'بدون بصمة');
    kp+=card('ساعات السهر',nh2(tot.night),'ساعة');
    kp+=card('تكلفة اليوم',money(td.c||0),CURLBL?'':'');
    kp+=card('تكلفة الفترة',money(tot.cost),curTxt());
    kp+=card('تكلفة السهر',money(rows.reduce(function(a,r){return a+r.night*(+r.e.nrate||0)},0)),curTxt());
    kp+=card('متوسط العامل',money(n?tot.cost/n:0),curTxt());
  }else{
    kp+=card('حضور اليوم',td.p,'من '+n+' · '+(n?Math.round(td.p/n*100):0)+'%','hi');
    kp+=card('غياب اليوم',Math.max(0,n-td.p),'بدون بصمة');
    kp+=card('ساعات العمل',(Math.round(tot.hrs*100)/100).toFixed(1),'ساعة');
    kp+=card('متوسط الساعات',n?(tot.hrs/n).toFixed(1):'0','ساعة/عامل');
    kp+=card('أيام ناقصة بصمة (خام)',tot.miss+tot.oo,'قبل التعديل اليدوي',(tot.miss+tot.oo)?'':'');
    kp+=card('عدد العمال',n,'في الفلتر');
    kp+=card('أيام الفترة',D.days.length,'يوم');
  }
  document.getElementById('dhKpi').innerHTML=kp;
  var att=D.days.map(function(ds){return {l:ds.slice(8),v:D.daily[ds].p,d:ds}});
  var sec=D.days.map(function(ds){return {l:ds.slice(8),v:eg?D.daily[ds].n:Math.round(D.daily[ds].h*10)/10,d:ds}});
  var byDept={},bySup={};
  rows.forEach(function(r){var k=r.e.dept||'غير محدد',s=r.e.sup||'غير محدد';byDept[k]=byDept[k]||0;bySup[s]=bySup[s]||0;byDept[k]+=(eg?r.cost:r.hrs);bySup[s]+=(eg?r.cost:r.hrs)});
  var dA=Object.keys(byDept).map(function(k){return {k:k,v:Math.round(byDept[k])}}).sort(function(a,b){return b.v-a.v});
  var sA=Object.keys(bySup).map(function(k){return {k:k,v:Math.round(bySup[k])}}).sort(function(a,b){return b.v-a.v});
  document.getElementById('dhCharts').innerHTML=
    '<div class="dhc"><h3>اتجاه الحضور اليومي <span>عدد الحضور</span></h3>'+dhLine(att,(typeof EGM!=='undefined'&&EGM)?'#5B21B6':'#0c6fb4')+'</div>'+
    '<div class="dhc"><h3>'+(eg?'توزيع ساعات السهر':'ساعات العمل اليومية')+' <span>'+(eg?'ساعة/يوم':'ساعة')+'</span></h3>'+dhLine(sec,(typeof EGM!=='undefined'&&EGM)?'#4A7FA3':'#f5a623')+'</div>'+
    '<div class="dhc"><h3>'+(eg?'التكلفة حسب القسم':'الساعات حسب القسم')+' <span>'+(eg?'جنيه':'ساعة')+'</span></h3>'+dhBar(dA,(typeof EGM!=='undefined'&&EGM)?'#5B21B6':'#0c6fb4',eg?money:null,'dept')+'</div>'+
    '<div class="dhc"><h3>'+(eg?'التكلفة حسب شركة التوريد':'الساعات حسب شركة التوريد')+' <span>'+(eg?'جنيه':'ساعة')+'</span></h3>'+dhBar(sA,(typeof EGM!=='undefined'&&EGM)?'#4A7FA3':'#f5a623',eg?money:null,'sup')+'</div>';
  var reps=[['month','تفصيل العمال'],['daily','يومي'],['dept','بالقسم'],['sup','بشركة التوريد']];if(eg)reps.push(['night','تقرير السهر']);
  document.getElementById('dhReps').innerHTML=reps.map(function(r){return '<button type="button" data-rep="'+r[0]+'" class="'+(d.rep===r[0]?'on':'')+'">'+r[1]+'</button>'}).join('')+'<button type="button" data-rep="csv">تصدير Excel</button>';
  var H='';
  if(d.rep==='daily'){
    H='<div class="tablebox"><table><thead><tr><th>التاريخ</th><th>حضور</th><th>غياب</th>'+(eg?'<th>ساعات السهر</th><th>تكلفة اليومية</th>':'<th>ساعات العمل</th>')+'</tr></thead><tbody>'+
      D.days.map(function(ds){var x=D.daily[ds];return '<tr><td data-l="التاريخ">'+ds+'</td><td data-l="حضور">'+x.p+'</td><td data-l="غياب">'+Math.max(0,n-x.p)+'</td>'+(eg?'<td data-l="سهر">'+x.n+'</td><td data-l="تكلفة">'+money(x.c||0)+'</td>':'<td data-l="ساعات">'+(Math.round(x.h*10)/10)+'</td>')+'</tr>'}).join('')+'</tbody></table></div>';
  }else if(d.rep==='dept'||d.rep==='sup'){
    var agg={};rows.forEach(function(r){var k=(d.rep==='dept'?(r.e.dept||'غير محدد'):(r.e.sup||'غير محدد'));agg[k]=agg[k]||{n:0,p:0,h:0,c:0,ni:0};agg[k].n++;agg[k].p+=r.pres;agg[k].h+=r.hrs;agg[k].c+=r.cost;agg[k].ni+=r.night});
    H='<div class="tablebox"><table><thead><tr><th>'+(d.rep==='dept'?'القسم':'شركة التوريد')+'</th><th>عدد العمال</th><th>أيام الحضور</th>'+(eg?'<th>اليوميات</th><th>ساعات السهر</th><th>الإجمالي</th>':'<th>الساعات</th>')+'</tr></thead><tbody>'+
      Object.keys(agg).sort().map(function(k){var a=agg[k];return '<tr><td data-l="'+(d.rep==='dept'?'القسم':'التوريد')+'">'+esc(k)+'</td><td data-l="عدد العمال">'+a.n+'</td><td data-l="أيام">'+a.p+'</td>'+(eg?'<td data-l="يوميات">'+money(a.c-a.ni*(0))+'</td><td data-l="سهر">'+a.ni+'</td><td data-l="الإجمالي">'+money(a.c)+'</td>':'<td data-l="ساعات">'+(Math.round(a.h*10)/10)+'</td>')+'</tr>'}).join('')+'</tbody></table></div>';
  }else{
    var list=rows.slice().sort(function(a,b){return (d.rep==='night'?b.night-a.night:b.cost-a.cost)});
    H='<div class="tablebox"><table><thead><tr><th>العامل</th><th>الكود</th><th>'+(d.rep==='night'?'ساعات السهر':'القسم')+'</th><th>أيام</th>'+(eg?'<th>اليومية</th><th>ساعات السهر</th><th>الإجمالي</th>':'<th>الساعات</th>')+'<th>تنبيه</th></tr></thead><tbody>'+
      list.map(function(r){return '<tr><td data-l="العامل">'+esc(r.e.name)+'</td><td data-l="الكود">'+esc(r.e.code||'')+'</td><td data-l="'+(d.rep==='night'?'سهر':'القسم')+'">'+esc(d.rep==='night'?r.night:(r.e.dept||''))+'</td><td data-l="أيام">'+r.pres+'</td>'+(eg?'<td data-l="اليومية">'+money(r.cost-r.night*(+r.e.nrate||0))+'</td><td data-l="سهر">'+r.night+'</td><td data-l="الإجمالي">'+money(r.cost)+'</td>':'<td data-l="ساعات">'+(Math.round(r.hrs*10)/10)+'</td>')+'<td data-l="تنبيه">'+((r.miss||r.oo)?'<span class="warn">'+(r.miss?'ناقصة '+r.miss:'')+(r.oo?' خروج '+r.oo:'')+'</span>':'—')+'</td></tr>'}).join('')+'</tbody></table></div>';
  }
  document.getElementById('dhTable').innerHTML=H;
  try{dhEmptyChk(eg)}catch(e){}
}
function dhEmptyChk(eg){
  if(typeof EGM!=='undefined'&&EGM)return;
  var el=document.getElementById('dhEmpty');if(!el)return;
  if(!eg){el.hidden=true;return}
  var d=dhS(),P=S.punchDocs||{},cnt=0;
  Object.keys(P).forEach(function(k){if(k>=d.from&&k<=d.to){cnt+=(((P[k]||{}).items)||[]).length}});
  el.hidden=!!cnt;
}
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('#dhGoImp'):null;if(!b)return;
  e.preventDefault();try{setTab('egimp')}catch(err){}
});
function dhCsv(){
  var d=dhS(),D=dhData(),eg=D.eg,out=[];
  out.push(['الاسم','الكود','القسم','التوريد','المهنة','أيام','ساعات السهر','الإجمالي'].join(','));
  D.rows.forEach(function(r){out.push([r.e.name,r.e.code,r.e.dept,r.e.sup,r.e.job,r.pres,r.night,(eg?r.cost:Math.round(r.hrs*10)/10)].map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(','))});
  var blob=new Blob(['\ufeff'+out.join('\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='dashboard-'+d.from+'_'+d.to+'.csv';a.click();
}
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('#dhReps button[data-rep]');if(!b)return;
  var v=b.getAttribute('data-rep');
  if(v==='csv'){try{dhCsv()}catch(err){}return}
  dhS().rep=v;try{renderDash()}catch(err){}
});
['dhFrom','dhTo','dhDept','dhSup','dhJob'].forEach(function(id){
  var el=document.getElementById(id);if(!el)return;
  el.addEventListener('change',function(){var d=dhS();d.from=document.getElementById('dhFrom').value||d.from;d.to=document.getElementById('dhTo').value||d.to;d.dept=document.getElementById('dhDept').value;d.sup=document.getElementById('dhSup').value;d.job=document.getElementById('dhJob').value;renderDash()});
});
(function(){var q=document.getElementById('dhQ');if(q)q.addEventListener('input',function(){dhS().q=q.value.trim();clearTimeout(window.__dhT);window.__dhT=setTimeout(renderDash,250)})})();
window.__dash={renderDash:renderDash,data:dhData};


/* ---------- EGYPT: قائمة تابات خاصة + إخفاء الحقول السعودية ---------- */
(function(){
  if(typeof COID==='undefined'||COID!=='eg')return;
  var L={dash:'الرئيسية',emps:'الموظفون',att:'الحضور',egpay:'اليومية والسهر',reports:'التقارير',inv:'الفواتير',ext:'عمالة التوريد',setup:'الإعدادات'};
  var G=[['dash',['dash']],['emps',['emps','ext']],['att',['egpay','egimp']],['reports',['daily','monthly']],['inv',['inv','invlog']],['setup',['setup']]];
  function egApplyTabs(){if(typeof COID!=='undefined'&&COID!=='eg')return;
    try{
      GROUPS.length=0;G.forEach(function(g){GROUPS.push(g)});
      var box=document.getElementById('tabs'),sub=document.getElementById('subTabs');
      if(box){
        Array.prototype.slice.call(box.querySelectorAll('button[data-grp]')).forEach(function(b){b.remove()});
        G.forEach(function(g){
          var b=document.createElement('button');b.setAttribute('role','tab');b.setAttribute('data-grp',g[0]);b.setAttribute('aria-selected','false');b.textContent=L[g[0]]||g[0];
          if(sub&&sub.parentNode===box)box.insertBefore(b,sub);else box.appendChild(b);
        });
      }
      try{window.__nav2=GROUPS.map(function(g){return [g[0],L[g[0]],g[1]]})}catch(e){}
      try{refreshTabs()}catch(e){}
    }catch(e){console.error(e)}
  }
  setTimeout(egApplyTabs,0);
  document.addEventListener('DOMContentLoaded',function(){setTimeout(egApplyTabs,50)});
  function egFixProj(){if(typeof COID!=='undefined'&&COID!=='eg')return;
    try{
      var sel=document.getElementById('eProj');
      if(sel){
        var want=['بدون شركة','مشروعات','بانلز'],got=Array.prototype.slice.call(sel.options).map(function(o){return o.text.trim()});
        if(got.join('|')!==want.join('|')){
          var cur=sel.value;
          sel.innerHTML='<option value="">بدون شركة</option><option value="مشروعات">مشروعات</option><option value="بانلز">بانلز</option>';
          sel.value=cur||'';
        }
      }
      var lb=document.querySelector('label[for="eProj"]');if(lb)lb.textContent='الشركة';
      ['eBProj','eBProjDate','eProjDate','eProjDateHint','eFProj','dProj','mProj','iProj'].forEach(function(id){
        var el=document.getElementById(id);if(!el)return;var f=el.closest('.field');if(f)f.style.display='none';
      });
      Array.prototype.slice.call(document.querySelectorAll('#p-emps th')).forEach(function(th){if(/^المشروع$/.test(th.textContent.trim()))th.textContent='الشركة'});
      try{var _pv=document.getElementById('pvaBox');if(_pv){var _pc=_pv.closest('.card');if(_pc)_pc.style.display='none'}}catch(e){}
      Array.prototype.slice.call(document.querySelectorAll('#p-setup h2,#p-setup h3')).forEach(function(h){if(/المشاريع/.test(h.textContent)){var c=h.closest('.card')||h.parentNode;if(c)c.style.display='none'}});
    }catch(e){}
  }
  window.__egFixProj=egFixProj;
  window.__egHideSaudi=function(){if(typeof COID!=='undefined'&&COID!=='eg')return;
    egFixProj();
    var PAT=/رقم الإقامة|انتهاء الإقامة|الجنسية|الفرع|جهة التعيين|الوردية|الورديات|إقامة|جواز|السعودية|المشروع|المشاريع/;
    ['p-emps','p-setup','p-monthly','p-ext','p-dash'].forEach(function(pid){
      var root=document.getElementById(pid);if(!root)return;
      Array.prototype.slice.call(root.querySelectorAll('.field')).forEach(function(f){
        var lb=f.querySelector('label');
        if(!lb)return;
        if(f.querySelector('#eProj')){lb.textContent='الشركة';return}
        if(PAT.test(lb.textContent))f.style.display='none';
      });
      Array.prototype.slice.call(root.querySelectorAll('table')).forEach(function(tb){
        var hs=Array.prototype.slice.call(tb.querySelectorAll('thead tr')).pop();
        if(!hs)return;var cells=Array.prototype.slice.call(hs.children),idx=[];
        cells.forEach(function(th,i){if(PAT.test(th.textContent))idx.push(i)});
        if(!idx.length)return;
        idx.forEach(function(i){
          Array.prototype.slice.call(tb.querySelectorAll('tr')).forEach(function(tr){
            var c=tr.children[i];if(c)c.style.display='none';
          });
        });
      });
    });
  };
  var _rt=window.setTab;
  try{
    var oldSet=setTab;
    setTab=function(t){oldSet(t);try{window.__egHideSaudi()}catch(e){}};
  }catch(e){}
  try{var _rm=renderMonthly;renderMonthly=function(){var r=_rm.apply(null,arguments);try{window.__egHideSaudi()}catch(e){}return r}}catch(e){}
  try{var _re=renderEmps;renderEmps=function(){var r=_re.apply(null,arguments);try{window.__egHideSaudi()}catch(e){}return r}}catch(e){}
  document.addEventListener('DOMContentLoaded',function(){try{window.__egHideSaudi()}catch(e){}});
  setTimeout(function(){try{window.__egHideSaudi()}catch(e){}},1200);
  document.addEventListener('click',function(e){
    if(!e.target||e.target.id!=='egXls')return;
    try{
      var b=document.getElementById('egPay');if(!b)return;
      var rows=[];
      b.querySelectorAll('tr').forEach(function(tr){
        var c=[].slice.call(tr.children).map(function(td){return '"'+td.textContent.replace(/\s+/g,' ').trim().replace(/"/g,'""')+'"'});
        if(c.length)rows.push(c.join(','));
      });
      var blob=new Blob(['\ufeff'+rows.join('\n')],{type:'text/csv;charset=utf-8'});
      var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='egypt-payroll.csv';a.click();
    }catch(err){}
  },true);
})();

/* ---------- EGYPT: استيراد بصمات من الماكينة (فلاشة) ---------- */
var EGIMP={file:null,rows:[],meta:null,ready:false};
function egPad2(n){return ('0'+n).slice(-2)}
function egZkTime(v){
  if(!v||v<0)return null;
  var d=new Date(Date.UTC(2000,0,1)+v*1000);
  if(isNaN(d.getTime()))return null;
  return {date:d.getUTCFullYear()+'-'+egPad2(d.getUTCMonth()+1)+'-'+egPad2(d.getUTCDate()),hm:egPad2(d.getUTCHours())+':'+egPad2(d.getUTCMinutes())};
}
function egDatParse(buf){
  var dv=new DataView(buf),size=buf.byteLength,rec=(size%40===0)?40:16;
  var cands=[[5,6],[5,9],[4,8]],best=null,bestScore=-1,bestList=[];
  for(var ci=0;ci<cands.length;ci++){
    var stOff=cands[ci][0],tOff=cands[ci][1],score=0,list=[];
    for(var i=0;i+rec<=size;i+=rec){
      var uid=dv.getUint32(i,true);if(uid===0||uid>99999999)continue;
      var st=dv.getUint8(i+stOff),t=dv.getUint32(i+tOff,true),z=egZkTime(t);
      if(!z)continue;
      if(z.date<'2015-01-01'||z.date>'2040-12-31')continue;
      score++;
      list.push({code:String(uid),date:z.date,hm:z.hm,type:(st===1||st===2||st===5)?'O':'I'});
    }
    if(score>bestScore){bestScore=score;bestList=list}
  }
  return bestList;
}
function egDateNorm(v){
  if(v instanceof Date){return {date:v.getFullYear()+'-'+egPad2(v.getMonth()+1)+'-'+egPad2(v.getDate()),hm:egPad2(v.getHours())+':'+egPad2(v.getMinutes())}}
  var s=String(v||'').trim();if(!s)return null;
  var m=s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})[ T](\d{1,2}):(\d{2})/);
  if(m)return {date:m[1]+'-'+egPad2(+m[2])+'-'+egPad2(+m[3]),hm:egPad2(+m[4])+':'+m[5]};
  m=s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})[ T](\d{1,2}):(\d{2})/);
  if(m)return {date:m[3]+'-'+egPad2(+m[2])+'-'+egPad2(+m[1]),hm:egPad2(+m[4])+':'+m[5]};
  return null;
}
function egRowsToPunches(rows){
  var out=[],bad=0,recs=[],attlogCol=0,noDir=0;
  function isNum(v){return /^\d{1,2}$/.test(String(v))}
  rows.forEach(function(r){
    if(!r||!r.length)return;
    var cells=r.map(function(c){return (c instanceof Date)?c:String(c==null?'':c).trim()});
    var code=null,dt=null,st=null,dtIdx=-1;
    for(var i=0;i<cells.length;i++){
      var c=cells[i];
      if(code===null&&/^\d{2,10}$/.test(String(c)))code=String(c);
      if(!dt){var z=(c instanceof Date)?{date:c.getFullYear()+'-'+egPad2(c.getMonth()+1)+'-'+egPad2(c.getDate()),hm:egPad2(c.getHours())+':'+egPad2(c.getMinutes())}:egDateNorm(c);if(z){dt=z;dtIdx=i}}
      if(st===null&&/^(in|out|check-in|check-out)$/i.test(String(c)))st=String(c).toLowerCase();
    }
    if(!code||!dt){bad++;return}
    var yy=parseInt(dt.date.slice(0,4),10);
    if(!(yy>=2000&&yy<=2035)){bad++;return}
    recs.push({code:code,date:dt.date,hm:dt.hm,yy:yy,attlog:(cells.length>=5&&dtIdx===1),cells:cells,dtIdx:dtIdx,st:st});
  });
  /* ATTLOG: العمود اللي بعد الوقت ممكن يكون verify (قيمة ثابتة) أو state (0/1).
     بنختار العمود اللي قيمه من 0 لـ5 وبتتغيّر فعلًا، عشان ما نقراش عمود الـ verify بالغلط. */
  var best=null;
  for(var off=1;off<=3;off++){
    var vals={},cnt=0;
    recs.forEach(function(x){if(!x.attlog)return;var v=x.cells[x.dtIdx+off];if(v!=null&&isNum(v)&&+v>=0&&+v<=5){cnt++;vals[String(+v)]=1}});
    var distinct=Object.keys(vals).length;
    if(cnt&&distinct>1&&(!best||distinct>best.distinct))best={off:off,distinct:distinct};
  }
  if(best)attlogCol=best.off;
  function dirFromNum(v){var q=String(+v);if(q==='0'||q==='3'||q==='4')return 'I';if(q==='1'||q==='2'||q==='5')return 'O';return null}
  recs.forEach(function(x){
    var typ='I';
    if(x.st!==null){typ=(x.st==='in'||x.st==='check-in')?'I':'O'}
    else if(x.attlog){
      var v=(attlogCol>0)?x.cells[x.dtIdx+attlogCol]:null;
      var d=(v!=null&&isNum(v))?dirFromNum(v):null;
      if(d)typ=d;
      else{var _found=false;for(var k=2;k<x.cells.length;k++){var w=String(x.cells[k]).toLowerCase();if(w==='out'||w==='check-out'){typ='O';_found=true;break}if(w==='in'||w==='check-in'){typ='I';_found=true;break}}
        if(!_found)noDir++;}
    }
    var _pp={code:x.code,date:x.date,hm:x.hm,type:typ};if(x.yy<2015)_pp.old=true;out.push(_pp);
  });
  return {list:out,bad:bad,attlogCol:attlogCol,noDir:noDir};
}
window.__egRowsToPunches=egRowsToPunches;
function egDedupe(list){
  var by={},out=[],removed=0;
  list.forEach(function(p){var k=p.code;(by[k]=by[k]||[]).push(p)});
  Object.keys(by).forEach(function(k){
    var arr=by[k].sort(function(a,b){return (a.date+a.hm)<(b.date+b.hm)?-1:((a.date+a.hm)>(b.date+b.hm)?1:0)});
    var lastT=null,lastKey=null;
    arr.forEach(function(p){
      var t=Date.parse(p.date+'T'+p.hm+':00Z');
      if(lastT!==null&&lastKey===p.date&&(t-lastT)<60000){removed++;return}
      out.push(p);lastT=t;lastKey=p.date;
    });
  });
  return {list:out,removed:removed};
}
function egEarlyShift(list){
  /* قاعدة 05:00 (أحمد): أي بصمة قبل 05:00 تتحسب خروج لليوم السابق مش دخول */
  var out=[],moved=0;
  list.forEach(function(p){
    if(String(p.hm)<'05:00'){
      var d=new Date(p.date+'T00:00:00');d.setDate(d.getDate()-1);
      out.push({code:p.code,date:d.getFullYear()+'-'+egPad2(d.getMonth()+1)+'-'+egPad2(d.getDate()),hm:p.hm,type:'O',moved:true});
      moved++;
    }else out.push(p);
  });
  return {list:out,moved:moved};
}
function egParseAny(file){
  var ext0=(String(file&&file.name||'').split('.').pop()||'').toLowerCase();
  if(ext0==='xlsx'||ext0==='xls')return window.__lib('xlsx').then(function(){return egParseAnyRaw(file)});
  return egParseAnyRaw(file);
}
function egParseAnyRaw(file){
  return new Promise(function(res,rej){
    var fr=new FileReader();
    var ext=(file.name.split('.').pop()||'').toLowerCase();
    fr.onerror=function(){rej(new Error('read'))};
    fr.onload=function(){
      try{
        var buf=fr.result;
        if(ext==='dat'){res({list:egDatParse(buf),bad:0,fmt:'ZK .dat'})}
        else if(ext==='xlsx'||ext==='xls'){
          var wb=XLSX.read(new Uint8Array(buf),{type:'array',cellDates:true});
          var ws=wb.Sheets[wb.SheetNames[0]];
          var rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
          var r=egRowsToPunches(rows);res({list:r.list,bad:r.bad,fmt:'Excel'});
        }else{
          var txt=new TextDecoder('utf-8').decode(new Uint8Array(buf));
          if(txt.indexOf('\u0000')>=0){res({list:egDatParse(buf),bad:0,fmt:'ZK .dat'})}
          else{
            var lines=txt.split(/\r?\n/).filter(function(l){return l.trim()});
            var rows2=lines.map(function(l){return l.split(/\t|,|;/)});
            var r2=egRowsToPunches(rows2);res({list:r2.list,bad:r2.bad,fmt:'نص'});
          }
        }
      }catch(e){rej(e)}
    };
    fr.readAsArrayBuffer(file);
  });
}

/* ---- تصحيح تاريخ الماكينة: إزاحة ثابتة (سنين/شهور/أيام) على البصمات القديمة قبل 2015 فقط، بمعاينة قبل الحفظ ---- */
function egDmyS(v){if(typeof EGM==='undefined'||!EGM)return String(v==null?'':v);var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));return m?(m[3]+'/'+m[2]+'/'+m[1]):String(v||'')}
function egDtm(iso){if(typeof EGM==='undefined'||!EGM)return String(iso).slice(0,16).replace('T',' ');var d=new Date(iso);if(isNaN(d))return String(iso||'').slice(0,16);var c=new Date(d.getTime()+2*3600*1000),p=function(n){return String(n).padStart(2,'0')};return p(c.getUTCDate())+'/'+p(c.getUTCMonth()+1)+'/'+c.getUTCFullYear()+' '+p(c.getUTCHours())+':'+p(c.getUTCMinutes())}
async function egAutoBk(note){try{var K=window.IK;if(!K||!K.rpc)return false;var r=await K.rpc('att_backup_now',{p_token:K.token(),p_note:note});return !!(r&&r.ok)}catch(e){return false}}
function egShiftDate(ds,y,m,d){
  var a=String(ds).split('-'),Y=+a[0]+y,M=+a[1]-1+m,D=+a[2];
  Y+=Math.floor(M/12);M=((M%12)+12)%12;
  var last=new Date(Date.UTC(Y,M+1,0)).getUTCDate();if(D>last)D=last;
  var t=new Date(Date.UTC(Y,M,D+d));
  return t.getUTCFullYear()+'-'+egPad2(t.getUTCMonth()+1)+'-'+egPad2(t.getUTCDate());
}
function egImpBuild(){
  var d=EGIMP;if(!d||!d.raw)return;
  var sh=d.shift||{on:false,y:0,m:0,d:0},oldN=0,rows=[],rej=0;
  d.raw.forEach(function(p){
    if(p.old){oldN++;if(!sh.on){rej++;return}
      var q={code:p.code,date:egShiftDate(p.date,sh.y,sh.m,sh.d),hm:p.hm,type:p.type,rawDate:p.date};
      if(q.date<'2015-01-01'||q.date>'2035-12-31'){rej++;return}
      rows.push(q);
    }else rows.push(p);
  });
  var es=egEarlyShift(rows);
  d.rows=es.list;d.meta.moved=es.moved;d.meta.oldN=oldN;d.meta.oldRej=rej;
}
function egImpPreview(){
  var box=document.getElementById('egImpPrev');if(!box)return;
  var d=EGIMP;if(!d.ready){box.innerHTML='';return}
  var list=d.rows,codes={},dates={};
  list.forEach(function(p){codes[p.code]=1;dates[p.date]=(dates[p.date]||0)+1});
  var emps={};activeEmps().forEach(function(e){emps[String(e.code)]=e});
  var known=Object.keys(codes).filter(function(c){return emps[c]}).length;
  var unknown=Object.keys(codes).filter(function(c){return !emps[c]});
  var ds=Object.keys(dates).sort();
  var dup=0;
  list.forEach(function(p){
    var it=((S.punchDocs||{})[p.date]||{}).items||[];
    var key=p.code+'@'+p.hm+'@'+p.type;
    if(it.indexOf(key)>=0)dup++;
  });
  var chip=function(l,v,w){return '<div style="background:#f3f6fb;border:1px solid #dbe3ef;border-radius:10px;padding:8px 12px;min-width:92px"><div style="font-size:11px;color:#5a6a85">'+l+'</div><div style="font-size:16px;font-weight:800;color:'+(w?'#b42318':'#0b2136')+'">'+v+'</div></div>'};
  if(!list.length&&!((d.meta&&d.meta.oldN)>0)){
    box.innerHTML='<div style="background:#fff4f2;border:1px solid #f3c7c0;border-radius:10px;padding:12px;font-size:13px"><b>الملف مرفوض.</b> لا توجد بصمات صالحة فيه (التواريخ خارج المدى المنطقي أو الصيغة مش مفهومة). الملف: '+esc(d.meta.name)+'</div>';
    return;
  }
  var _sh=d.shift||{on:false,y:17,m:8,d:12},_in=function(id,v,l){return '<label style="font-size:12px">'+l+' <input type="number" id="'+id+'" value="'+v+'" style="width:64px"></label>'};
  var _ov=0;ds.forEach(function(k){if(((S.punchDocs||{})[k]||{}).items&&S.punchDocs[k].items.length)_ov++});
  var h='<details'+((_sh.on||(d.meta.oldN||0)>0)?' open':'')+' style="margin-bottom:10px;border:1px solid #dbe3ef;border-radius:10px;padding:8px 12px;background:#fbfcfe"><summary style="font-weight:800;cursor:pointer;font-size:13px">تصحيح تاريخ الماكينة (إزاحة ثابتة)</summary><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:8px"><label style="font-size:13px"><input type="checkbox" id="egShOn"'+(_sh.on?' checked':'')+'> فعّل الإزاحة على البصمات القديمة (قبل 2015)</label>'+_in('egShY',_sh.y,'+ سنين')+_in('egShM',_sh.m,'+ شهور')+_in('egShD',_sh.d,'+ أيام')+'</div><div class="muted" style="font-size:12px;margin-top:6px">تُطبَّق الإزاحة على البصمات التي تاريخها قبل 2015 فقط، عدا ذلك تبقى كما هي. بصمات قديمة في الملف: <b>'+(d.meta.oldN||0)+'</b>'+((d.meta.oldN&&!_sh.on)?' <span style="color:#b42318">(مرفوضة حتى تفعيل الإزاحة)</span>':'')+'.</div></details>'
    +((_sh.on&&(d.meta.oldN||0)>0)?'<div style="background:#fff8e6;border:1px solid #f0d58a;border-radius:10px;padding:8px 10px;font-size:12.5px;margin-bottom:8px"><b>راجع قبل التأكيد:</b> إزاحة +'+_sh.y+' سنة و+'+_sh.m+' شهور و+'+_sh.d+' يوم. مكرر بالفعل: '+dup+' بصمة. أيام فيها بصمات مسجلة سابقاً: '+_ov+' من '+ds.length+(_ov?' (البصمات الجديدة بتتضاف عليها، والمكرر بالظبط بيتجاهل).':'.')+'</div>':'')
    +'<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">'
    +chip('الصيغة',d.meta.fmt)
    +chip('بصمات',list.length)
    +chip('دخول',(function(){var n=0;list.forEach(function(p){if(p.type!=='O')n++});return n})())
    +chip('خروج',(function(){var n=0;list.forEach(function(p){if(p.type==='O')n++});return n})())
    +chip('صفوف مش مفهومة',((d.meta&&d.meta.bad)||0)+((d.meta&&d.meta.noDir)||0),((d.meta&&d.meta.bad)||0)+((d.meta&&d.meta.noDir)||0)>0)
    +chip('موظفين مطابقين',known)
    +chip('أكواد غير معروفة',unknown.length,unknown.length)
    +chip('مكرر بالفعل',dup)
    +chip('مترحّل لليوم السابق',(d.meta&&d.meta.moved)||0,((d.meta&&d.meta.moved)||0)>0)
    +chip('أيام',ds.length)
    +'</div>';
  h+='<div class="muted" style="font-size:12.5px;margin-bottom:8px">الفترة: '+(ds.length?ds[0]+' → '+ds[ds.length-1]:'—')+' · الملف: '+esc(d.meta.name)+(d.meta.bad?' · صفوف مرفوضة: '+d.meta.bad:'')+(d.meta.removed?' · متكرر أقل من 60 ثانية: '+d.meta.removed:'')+'</div>';
  var _nI=0,_nO=0;list.forEach(function(p){if(p.type==='O')_nO++;else _nI++});
  if(_nI&&!_nO)h+='<div style="background:#fff4f2;border:1px solid #f3c7c0;border-radius:10px;padding:10px 12px;font-size:13px;font-weight:700;margin-bottom:8px;color:#b42318">⚠ كل البصمات في الملف طالعة «دخول» ولا يوجد أي «خروج». يبدو أن عمود نوع الحركة في الملف غير مفهوم — لا تُؤكد الاستيراد قبل مراجعة الملف.</div>';
  else if(_nO&&_nI<(_nO*0.2))h+='<div style="background:#fff8e6;border:1px solid #f0d58a;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:8px">تنبيه: عدد الدخول ('+_nI+') أقل بكتير من الخروج ('+_nO+'). راجع الملف إذا كان ذلك غير متوقع.</div>';
  if(unknown.length)h+='<div style="background:#fff4f2;border:1px solid #f3c7c0;border-radius:10px;padding:8px 10px;font-size:12.5px;margin-bottom:8px"><b>أكواد مش موجودة في الموظفين ('+unknown.length+'):</b> '+esc(unknown.slice(0,12).join(' · '))+(unknown.length>12?' …':'')+'</div>';
  var byDate={};list.forEach(function(p){(byDate[p.date]=byDate[p.date]||[]).push(p)});
  h+='<div class="tablebox" style="max-height:260px;overflow:auto"><table class="egDaysTbl" style="font-size:12px"><thead><tr><th>اليوم</th>'+(_sh.on?'<th>التاريخ في الملف</th>':'')+'<th>عدد البصمات</th><th>موظفين</th><th>أول بصمة</th><th>آخر بصمة</th></tr></thead><tbody>';
  ds.forEach(function(k){
    var arr=byDate[k],cs={};arr.forEach(function(p){cs[p.code]=1});
    var hs=arr.map(function(p){return p.hm}).sort();
    h+='<tr><td>'+egDmyS(k)+'</td>'+(_sh.on?'<td>'+esc(egDmyS(arr[0].rawDate)||'—')+'</td>':'')+'<td>'+arr.length+'</td><td>'+Object.keys(cs).length+'</td><td>'+hs[0]+'</td><td>'+hs[hs.length-1]+'</td></tr>';
  });
  h+='</tbody></table></div>';
  h+='<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">'+(list.length?'<button class="btn primary" type="button" id="egImpGo">تأكيد الاستيراد</button>':'')+'<button class="btn" type="button" id="egImpCancel">إلغاء</button></div>';
  box.innerHTML=h;
}
async function egImpCommit(){
  var d=EGIMP;if(!d.ready||!d.rows.length)return;
  var byDate={};d.rows.forEach(function(p){(byDate[p.date]=byDate[p.date]||[]).push(p)});
  var added=0,dup=0;
  var dates=Object.keys(byDate);
  var _bkb=await egAutoBk('تلقائية قبل استيراد بصمات: '+((d.meta&&d.meta.name)||''));
  for(var i=0;i<dates.length;i++){
    var ds=dates[i],cur=((S.punchDocs||{})[ds]||{}).items||[],set=cur.slice(),seen={};
    cur.forEach(function(x){seen[x]=1});
    byDate[ds].forEach(function(p){
      var key=p.code+'@'+p.hm+'@'+p.type;
      if(seen[key]){dup++;return}
      seen[key]=1;set.push(key);added++;
    });
    if(set.length!==cur.length){
      set=Array.from(new Set(set)).sort();
      var okSave=await safe(function(){return DB.collection('punches').doc(ds).set({date:ds,items:set})});
      if(!okSave)return;
      S.punchDocs=S.punchDocs||{};S.punchDocs[ds]={date:ds,items:set};
    }
  }
  var st=egImpState();
  st.log=st.log||[];
  st.log.unshift({at:new Date().toISOString(),file:d.meta.name,fmt:d.meta.fmt,total:d.rows.length,added:added,dup:dup,shift:((d.shift&&d.shift.on&&d.meta.oldN)?('+'+d.shift.y+'y +'+d.shift.m+'m +'+d.shift.d+'d'):''),from:(Object.keys(byDate).sort()[0]||''),to:(Object.keys(byDate).sort().pop()||''),by:(typeof userName==='function'?userName():'')});
  st.log=st.log.slice(0,40);
  try{await safe(function(){return DB.doc('settings/egImpLog').set({log:st.log})})}catch(e){console.warn(e)}
  try{var _T=window.__ik&&window.__ik.ST;if(_T){_T.d['settings/egImpLog']={log:st.log};_T.c.settings=_T.c.settings||{};_T.c.settings.egImpLog={log:st.log}}}catch(e){}
  EGIMP={file:null,rows:[],meta:null,ready:false};
  var _bka=await egAutoBk('تلقائية بعد استيراد بصمات: '+(added)+' جديد');
  var box=document.getElementById('egImpPrev');
  if(box)box.innerHTML='<div style="background:#eefaf1;border:1px solid #b7e2c3;border-radius:10px;padding:10px;font-size:13px"><b>تم الاستيراد.</b> جديد: '+added+' · مكرر: '+dup+' · أيام: '+Object.keys(byDate).length+' · نسخة احتياطية: قبل '+(_bkb?'✓':'✗ تعذر')+' / بعد '+(_bka?'✓':'✗ تعذر')+'</div>';
  try{renderDaily();renderMonthly();renderEgPay();egImpLog();egReviewRender()}catch(e){}
}
function egImpState(){
  try{var T=window.__ik&&window.__ik.ST;
    var a=T&&T.d&&T.d['settings/egImpLog'];
    if(!a||!Array.isArray(a.log))a=(T&&T.c&&T.c.settings&&T.c.settings.egImpLog)||null;
    if(a&&Array.isArray(a.log))S.egImp={log:a.log};
  }catch(e){}
  if(!S.egImp)S.egImp={log:[]};if(!S.egImp.log)S.egImp.log=[];return S.egImp}
try{DB.doc('settings/egImpLog').onSnapshot(function(sn){S.egImp={log:(sn&&sn.exists&&(sn.data()||{}).log)||[]};try{egImpLog()}catch(e){}},function(){})}catch(e){}
function egImpLog(){
  var box=document.getElementById('egImpLog');if(!box)return;
  var st=egImpState(),L=st.log||[];
  if(!L.length){box.innerHTML='<div class="muted" style="font-size:12.5px">لا توجد عمليات استيراد حتى الآن.</div>';return}
  box.innerHTML='<div class="tablebox"><table style="font-size:12px"><thead><tr><th>التاريخ</th><th>الملف</th><th>الصيغة</th><th>بصمات</th><th>جديد</th><th>مكرر</th><th>الفترة</th><th>المستخدم</th></tr></thead><tbody>'+
    L.map(function(x){return '<tr><td>'+esc(egDtm(x.at))+'</td><td>'+esc(x.file||'')+'</td><td>'+esc(x.fmt||'')+'</td><td>'+x.total+'</td><td>'+x.added+'</td><td>'+x.dup+'</td><td>'+esc(egDmyS(x.from)+' → '+egDmyS(x.to))+'</td><td>'+esc(x.by||'')+'</td></tr>'}).join('')+'</tbody></table></div>';
}
document.addEventListener('click',function(e){
  var t=e.target;if(!t)return;
  if(t.id==='egImpPick'){var f=document.getElementById('egImpFile');if(f)f.click();return}
  if(t.id==='egImpCancel'){EGIMP={file:null,rows:[],meta:null,ready:false};var b=document.getElementById('egImpPrev');if(b)b.innerHTML='';return}
  if(t.id==='egImpGo'){egImpCommit();return}
  if(t.id==='egRevGo'){try{setTab('egimp')}catch(e){};var el=document.getElementById('egReviewCard');if(el&&el.scrollIntoView)el.scrollIntoView({block:'start'});return}
  if(t.getAttribute&&t.getAttribute('data-egrf')){EGRF=t.getAttribute('data-egrf');egReviewRender();return}
});
document.addEventListener('change',function(e){
  var _id=e.target&&e.target.id;
  if(_id==='egShOn'||_id==='egShY'||_id==='egShM'||_id==='egShD'){
    var D=EGIMP;if(!D||!D.raw)return;
    var g=function(i){return parseInt((document.getElementById(i)||{}).value,10)||0};
    D.shift={on:!!(document.getElementById('egShOn')||{}).checked,y:g('egShY'),m:g('egShM'),d:g('egShD')};
    egImpBuild();egImpPreview();return;
  }
  if(!e.target||e.target.id!=='egImpFile')return;
  var f=e.target.files&&e.target.files[0];if(!f)return;
  var box=document.getElementById('egImpPrev');
  if(box)box.innerHTML='<div class="muted">جاري قراءة الملف…</div>';
  egParseAny(f).then(function(r){
    var dd=egDedupe(r.list);
    var es=egEarlyShift(dd.list);
    EGIMP={file:f,raw:dd.list,shift:{on:false,y:17,m:8,d:12},rows:es.list,meta:{name:f.name,fmt:r.fmt,bad:r.bad||0,noDir:r.noDir||0,removed:dd.removed,moved:es.moved},ready:true};
    egImpBuild();egImpPreview();
  }).catch(function(){if(box)box.innerHTML='<div style="color:#b42318;font-weight:700">تعذر قراءة الملف. تأكد أنه ملف بصمات من الماكينة.</div>'});
});
window.__egImp={parse:egParseAny,preview:egImpPreview,commit:egImpCommit,build:egImpBuild};window.__egReviewRows=egReviewRows;
/* ---------- محتاجة مراجعة ---------- */
var EGRF='mid';
function egReviewRows(){
  if(typeof COID!=='undefined'&&COID!=='eg')return [];
  var out=[],emps={};activeEmps().forEach(function(e){emps[String(e.code)]=e});
  var days=Object.keys(S.punchDocs||{}).sort();
  days.forEach(function(ds){
    var it=((S.punchDocs||{})[ds]||{}).items||[],by={};
    it.forEach(function(x){var p=String(x).split('@');(by[p[0]]=by[p[0]]||[]).push({hm:p[1],t:p[2]})});
    Object.keys(by).forEach(function(code){
      var ps=by[code].sort(function(a,b){return a.hm<b.hm?-1:(a.hm>b.hm?1:0)});
      var ins=ps.filter(function(p){return p.t==='I'}),outs=ps.filter(function(p){return p.t==='O'});
      var nm=(emps[code]&&emps[code].name)||'—';
      var pl=ps.map(function(p){return p.hm+(p.t==='I'?' د':' خ')}).join(' · ');
      var o={d:ds,code:code,name:nm,p:pl};
      if(ps.length>=3)out.push({d:o.d,code:o.code,name:o.name,p:o.p,k:'multi',r:'أكثر من بصمتين في اليوم'});
      else if(!ins.length)out.push({d:o.d,code:o.code,name:o.name,p:o.p,k:'oo',r:'خروج بدون دخول'});
      else if(outs.some(function(x){return x.hm<'05:00'}))out.push({d:o.d,code:o.code,name:o.name,p:o.p,k:'mid',r:'خروج بعد منتصف الليل (مترحّل لليوم السابق)'});
      else if(!outs.length)out.push({d:o.d,code:o.code,name:o.name,p:o.p,k:'one',r:(ins.length===1?'بصمة واحدة في اليوم':'دخول بدون خروج')});
    });
  });
  return out;
}
function egReviewRender(){
  var mini=document.getElementById('egRevMini'),box=document.getElementById('egReview');
  var eg=(typeof COID!=='undefined'&&COID==='eg');
  var rows=eg?egReviewRows():[];
  var C={mid:0,one:0,oo:0,multi:0};rows.forEach(function(r){C[r.k]=(C[r.k]||0)+1});
  if(mini){
    if(!eg||!rows.length){mini.hidden=true;mini.innerHTML=''}
    else{
      mini.hidden=false;
      mini.innerHTML='<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
        +'<div style="font-weight:800;font-size:14.5px;color:#b42318">البصمات الناقصة: '+(function(){try{var _d=dhS();return egMissCases(_d.from,_d.to)}catch(e){return 0}})()+' حالة</div>'
        +'<div class="muted" style="font-size:12.5px">الرقم الرسمي (نفس رقم التقرير الشهري) — للمراجعة الخام: خروج بعد منتصف الليل: '+C.mid+' · بصمة واحدة: '+C.one+' · خروج بدون دخول: '+C.oo+(C.multi?' · أكثر من بصمتين: '+C.multi:'')+'</div>'
        +'<button class="btn sm" type="button" id="egRevGo">اعرض القائمة</button></div>';
    }
  }
  if(!box)return;
  if(!eg||!rows.length){box.innerHTML='<div class="muted" style="font-size:12.5px">لا توجد حالات بحاجة إلى مراجعة.</div>';return}
  var chip=function(k,l,w){var on=(EGRF===k);return '<button class="btn sm" type="button" data-egrf="'+k+'" style="'+(on?'background:#0b2136;color:#fff;border-color:#0b2136':'')+'">'+l+' ('+(w||0)+')</button>'};
  var show=(EGRF==='all')?rows:rows.filter(function(r){return r.k===EGRF});
  var h='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'
    +chip('mid','خروج بعد منتصف الليل',C.mid)
    +chip('one','بصمة واحدة',C.one)
    +chip('oo','خروج بدون دخول',C.oo)
    +chip('multi','أكثر من بصمتين',C.multi)
    +chip('all','الكل',rows.length)
    +'<span class="pill" style="--c:#5b6b80;font-size:11.5px;margin-inline-start:4px">مجموع الفئات (يوجد تداخل — قد يقع اليوم في أكثر من فئة)</span>'
    +'<span class="pill" style="--c:#0f766e;font-size:12px">العدد الفريد: '+(function(){var m={};rows.forEach(function(r){m[r.d+'|'+r.code]=1});return Object.keys(m).length})()+'</span>'
    +'<span class="pill" style="--c:#b45309;font-size:12px">البصمات الناقصة الرسمية: '+(function(){try{var d=dhS();return egMissCases(d.from,d.to)}catch(e){return 0}})()+'</span>'
    +'</div>';
  if(!show.length){box.innerHTML=h+'<div class="muted" style="font-size:12.5px">لا توجد حالات في هذا التصنيف.</div>';return}
  h+='<div class="tablebox" style="max-height:320px;overflow:auto"><table style="font-size:12px;width:100%"><thead><tr><th>اليوم</th><th>الكود</th><th>الاسم</th><th>البصمات</th><th>السبب</th></tr></thead><tbody>'
    +show.slice(0,400).map(function(r){return '<tr><td>'+esc(egDmyS(r.d))+'</td><td>'+esc(r.code)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.p)+'</td><td><span class="warn">'+esc(r.r)+'</span></td></tr>'}).join('')
    +'</tbody></table></div>';
  if(show.length>400)h+='<div class="muted" style="font-size:12px;margin-top:6px">معروض أول 400 من '+show.length+'.</div>';
  box.innerHTML=h;
}
window.__egReview=egReviewRows;

/* ---------- SETUP ---------- */
function renderSetup(){
  if(!$('#p-setup').contains(document.activeElement)){
    $('#sStart').value=S.cfg.start;$('#sEnd').value=S.cfg.end;$('#sGrace').value=S.cfg.grace;$('#sOt').value=S.cfg.ot;$('#sFri').value=S.cfg.fmult;$('#sS2Start').value=S.cfg.s2start;$('#sS2End').value=S.cfg.s2end;$('#sRate').value=S.cfg.hrate||'';{const _c=$('#sCit');if(_c)_c.value=(S.cfg.cit!=null?S.cfg.cit:1)}{const __bp=S.cfg.brpunch||{tabuk:true,riyadh:false};if($('#sBrTabuk'))$('#sBrTabuk').checked=__bp.tabuk!==false;if($('#sBrRiyadh'))$('#sBrRiyadh').checked=!!__bp.riyadh}if($('#sSauX'))$('#sSauX').checked=(S.cfg||{}).nosau!==false;$('#sMgr').value=S.cfg.mgr||'';$('#sCc').value=S.cfg.cco||'';{const __st=(S.cfg&&S.cfg.st)||{};if($('#sStStart'))$('#sStStart').value=__st.start||'08:00';if($('#sStEnd'))$('#sStEnd').value=__st.end||'17:00';if($('#sStOt'))$('#sStOt').value=__st.ot||'17:00';if($('#sStOn'))$('#sStOn').checked=__st.on!==false}
    $('#sWeek').innerHTML=DOW.map((n,i)=>'<label style="display:flex;gap:4px;align-items:center;font-size:14px;color:var(--ink)"><input type="checkbox" data-wd="'+i+'"'+(S.cfg.weekend.indexOf(i)>=0?' checked':'')+'>'+n+'</label>').join('');
  }
}

/* ---------- EXTERNAL WORKERS ---------- */
function extStats(m){
  return monthStats(m).filter(t=>t.ext).map(t=>{
    const fri=t.detail.filter(r=>r.mult>1).reduce((a,r)=>a+r.hours,0);
    const days=t.detail.filter(r=>r.key==='present'&&r.hours>0).length;
    return {emp:t.emp,days:days,normal:t.hrs-fri,fri:fri,counted:t.wh};
  });
}
function renderExt(){
  try{if(typeof EGM!=='undefined'&&EGM&&!S.__egWd){var _ds=Object.keys(S.punchDocs||{}).filter(function(d){return d<=TODAY&&((S.punchDocs[d]||{}).items||[]).length}).sort();if(_ds.length){S.__egWd=1;S.wDate=_ds[_ds.length-1]}}}catch(e){}
  const ws=activeEmps().filter(e=>e.kind==='ext');
  const _wd=$('#wDate'),_wt=$('#wDayTitle'),_wb=$('#wDayBody'),_wm=$('#wMonth'),_wmb=$('#wMonBody');
  if(!_wd||!_wb||!_wm)return;   /* v2764: شاشة العمالة الخارجية متشالة في وضع الموظف */
  _wd.value=S.wDate;if(_wt)_wt.textContent=longDate(S.wDate);
  _wb.innerHTML=ws.length?ws.map((e,i)=>{
    const r=dayStatus(e,S.wDate),s=ST[r.key];
    const _op=S.wDate===TODAY;
    const _inT=fmt(r.in);
    const _outT=(r.out!=null?fmt(r.out):(_op&&r.in!=null?'بانتظار الانصراف':'لا يوجد'));
    const _hrT=(r.out!=null?hrs(r.hours):'—');
    const _mob='<div class="mob"><div class="mob1">'+(hideId()?'<b>#'+(i+1)+'</b>':esc(e.name))+' <span class="mjob">'+esc(e.job||'')+'</span></div><div class="mline"><span class="pill" style="--c:var('+s.c+')">'+s.label+'</span> حضور '+_inT+' · انصراف '+_outT+(_hrT!=='—'?' · ساعات '+_hrT:'')+'</div></div>';
    return '<tr><td><span class="dnm">'+(hideId()?'<b>#'+(i+1)+'</b>':esc(e.name)+'<small>'+esc(e.code)+'</small>')+'</span>'+_mob+'</td><td>'+esc(e.job||'')+'</td><td><span class="pill" style="--c:var('+s.c+')">'+s.label+'</span></td>'+
      '<td>'+fmt(r.in)+'</td><td>'+(r.noOut?'<span class="warn">'+(_op?'بانتظار الانصراف':'لا يوجد')+'</span>':fmt(r.out))+'</td>'+
      '<td>'+(r.out!=null?hrs(r.hours):'—')+'</td><td>'+(r.out!=null?'× '+r.mult:'—')+'</td><td><b>'+(r.out!=null?hrs(r.wh):'—')+'</b></td></tr>';
  }).join(''):'<tr><td colspan="8" class="empty">لا توجد عمالة خارجية بعد. اضغط «إضافة عامل» أو اختر النوع «عمالة خارجية» عند إضافة موظف.</td></tr>';
  const m=_wm.value;
  const st=m?extStats(m):[];
  if(_wmb)_wmb.innerHTML=st.length?st.map((t,i)=>'<tr><td>'+(hideId()?'<b>#'+(i+1)+'</b>':esc(t.emp.name)+'<small>'+esc(t.emp.code)+'</small>')+'</td><td>'+t.days+'</td><td>'+hrs(t.normal)+'</td><td>'+hrs(t.fri)+'</td><td><b>'+hrs(t.counted)+'</b></td></tr>').join('')
    :'<tr><td colspan="5" class="empty">لا توجد بيانات لهذا الشهر.</td></tr>';
}
/* ---------- clear punches ---------- */
let kArm=null;
function resetKill(){if(kArm){clearTimeout(kArm);kArm=null}$('#kGo').textContent='مسح';renderKill()}
function killSel(){
  const mode=$('#kMode').value,f=$('#kFrom').value,t=$('#kTo').value||f;
  const ids=Object.keys(S.punchDocs).filter(d=>mode==='all'||(mode==='day'?d===f:(f&&d>=f&&d<=t))).sort();
  const n=ids.reduce((a,d)=>a+((S.punchDocs[d].items||[]).length),0);
  return {ids:ids,n:n};
}
function renderKill(){
  const mode=$('#kMode').value;
  $('#kToBox').hidden=mode!=='range';$('#kFromBox').hidden=mode==='all';
  $('#kFromLbl').textContent=mode==='range'?'من':'اليوم';
  const k=killSel();
  $('#kInfo').textContent=(mode!=='all'&&!$('#kFrom').value)?'اختر التاريخ.':(k.ids.length?'سيتم مسح '+k.n+' بصمة في '+k.ids.length+' يوم.':'لا توجد بصمات في هذا النطاق.');
  $('#kGo').disabled=!k.ids.length;
}
function renderAll(){const _R=f=>{try{f()}catch(e){console.error(e)}};_R(renderDaily);_R(renderEmps);_R(renderExt);_R(renderInv);_R(renderMeal);_R(renderInvLog);_R(renderTicker);_R(renderLinks);_R(renderMgmt);_R(renderCtl);_R(renderTrades);_R(renderProjects);_R(renderAlerts);_R(bkRenderInfo);_R(renderEvents);_R(renderMonthly);_R(renderSetup);_R(renderKill);try{if(window.__hsRefresh)window.__hsRefresh()}catch(e){console.error(e)}if(typeof renderExec==="function")_R(renderExec)}

/* ---------- tabs (grouped) ---------- */
const TABS=[['egimp','استيراد بصمات'],['dash','الرئيسية'],['center','الرئيسية'],['emps','الموظفين'],['moves','التنقل بين المشاريع'],['slip','الرواتب والكشوف'],['pay','الرواتب'],['daily','التقرير اليومي'],['monthly','التقرير الشهري'],['punct','الانتظام'],['exp','الانتهاءات'],['ext','عمالة خارجية'],['inv','فاتورة المقاول'],['meal','الوجبات'],['invlog','سجل الفواتير'],['setup','الإعدادات'],['import','البصمات'],['alerts','التنبيهات'],['events','إجازات ومأموريات'],['exec','لوحة المتابعة'],['ot','تقرير الإضافي'],['empsheet','كشف الموظف']];
const GROUPS=[['home',['center']],['emps',['emps','slip','moves','events','pay']],['exec',['exec','ext']],['inv',['inv','meal','invlog']],['reports',['daily','monthly','punct','exp','empsheet','ot']],['setup',['setup','import','alerts']]];
const tabLabel=t=>{const f=TABS.filter(x=>x[0]===t)[0];return f?f[1]:t};
/* ---------- preview: merged nav (?nav=v2) ---------- */
const NAV2=true;/* merged nav is now the default; ?nav=v2 still works */
if(NAV2){
  (function(){
    const setL=function(k,l){const r=TABS.filter(function(x){return x[0]===k})[0];if(r)r[1]=l};
    setL('daily','يومي');setL('monthly','شهري');setL('emps','الموظفون');setL('events','الإجازات والمأموريات');
    setL('inv','فاتورة المقاول');setL('invlog','سجل الفواتير');setL('meal','الوجبات');
    const G2=[['home',['center']],['emps',['emps','slip','moves','events','pay']],['exec',['exec','ext']],['reports',['daily','monthly','punct','exp','empsheet','ot']],['inv',['inv','meal','invlog']],['setup',['setup','import','alerts']]];
    GROUPS.length=0;G2.forEach(function(g){GROUPS.push(g)});
    const LBL={dash:'الداشبورد',home:'الرئيسية',emps:'الموظفين',ext:'عمالة خارجية',exec:'لوحة المتابعة',reports:'التقارير',inv:'فواتير المقاولين',setup:'الإدارة'};
    document.querySelectorAll('#tabs button[data-grp]').forEach(function(b){if(LBL[b.dataset.grp])b.textContent=LBL[b.dataset.grp]});
    var _rt0=refreshTabs;
    refreshTabs=function(){
      _rt0();
      var _f=false;try{_f=(typeof IK!=='undefined'&&IK&&IK.role)?(function(r){return r==='admin'||r==='full'})(IK.role()):false}catch(e){}
      var sb=document.querySelector('#tabs button[data-grp="setup"]');
      if(sb&&!_f)sb.hidden=true;
      var _adm=false;try{_adm=(typeof IK!=='undefined'&&IK&&IK.role)?IK.role()==='admin':false}catch(e){}
      var _sup=false;try{_sup=COID==='sa'?movesAccess().kind==='supervisor':(typeof role==='function'&&role()==='supervisor')}catch(e){}
      var mb=document.querySelector('#tabs button[data-grp="moves"]');
      if(mb&&!_adm&&!_sup)mb.hidden=true;
      if(!_adm&&!_sup&&S.tab==='moves'){setTab('center');return}
      if(!_f&&S.tab==='setup'){setTab('center');return}
    };
    try{window.__nav2=GROUPS.map(function(g){return [g[0],document.querySelector('#tabs button[data-grp="'+g[0]+'"]').textContent.trim(),g[1].map(function(t){return [t,tabLabel(t)]})]})}catch(e){}
  })();
}

function tabVisible(t){const p=document.querySelector('#tabProbe [data-tab="'+t+'"]');return !!p&&getComputedStyle(p).display!=='none'}
function grpOf(t){for(let i=0;i<GROUPS.length;i++)if(GROUPS[i][1].indexOf(t)>=0)return GROUPS[i];return null}
/* لا تسمح لأي إعادة حساب للتابات إنها تقفل شاشة الكشف أو لوحة المتابعة بعد فتحها */
var __rt0=refreshTabs;
refreshTabs=function(){
  try{
    var ps=document.querySelectorAll('.panel'),cur=null;
    for(var i=0;i<ps.length;i++){if(!ps[i].hidden){cur=ps[i].id.replace(/^p-/,'');break}}
    if(cur==='slip'||cur==='exec'){
      var sb0=document.getElementById('subTabs');
      if(sb0){sb0.hidden=true;sb0.innerHTML=''}
      var cg0=grpOf(cur);
      document.querySelectorAll('#tabs button[data-grp]').forEach(function(b){b.setAttribute('aria-selected',String(!!cg0&&b.dataset.grp===cg0[0]))});
      return;
    }
  }catch(e0){}
  return __rt0.apply(null,arguments);
};
function refreshTabs(){
  GROUPS.forEach(g=>{const b=document.querySelector('#tabs button[data-grp="'+g[0]+'"]');if(b)b.hidden=!g[1].some(tabVisible)});
  const cur=grpOf(S.tab)||GROUPS[0];
  const vis=cur[1].filter(tabVisible);
  if(vis.length&&vis.indexOf(S.tab)<0){setTab(vis[0]);return}
  const box=$('#subTabs');
  if(!box)return;
  if(vis.length<2){box.hidden=true;box.innerHTML=''}
  else{box.hidden=false;box.innerHTML=vis.map(t=>'<button role="tab" data-tab="'+t+'" aria-selected="'+String(t===S.tab)+'">'+esc(tabLabel(t))+'</button>').join('')}
  const cg=grpOf(S.tab);
  document.querySelectorAll('#tabs button[data-grp]').forEach(b=>b.setAttribute('aria-selected',String(!!cg&&b.dataset.grp===cg[0])));
}
function setTab(t){
  if(COID==='sa'&&t==='moves'&&!movesAccess().kind)t='center';
  S.tab=t;
  $$('#tabs button[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===t)));
  $$('.panel').forEach(p=>{p.hidden=p.id!=='p-'+t});
  try{refreshTabs()}catch(e){}
  try{if(t==='setup'){renderSetup();if(window.loadLL&&isAdmin())loadLL();try{document.dispatchEvent(new Event('ikt:zk'))}catch(e){}}}catch(e){}
  try{if(t==='moves')renderMoves($('#mvMgr'))}catch(e){console.error(e)}
  try{if(t==='alerts')renderAlerts()}catch(e){}
  try{if(t==='punct')renderPunct()}catch(e){console.error(e)}
  try{if(t==='exp')renderExpTab()}catch(e){console.error(e)}
  try{if(t==='emps')renderEmps()}catch(e){}
  try{if(t==='exec')exRefresh()}catch(e){}
  try{if(t==='center')renderCtl()}catch(e){}
  try{if(t==='dash')renderDash()}catch(e){console.error(e)}
  try{if(t==='egpay')renderEgPay()}catch(e){console.error(e)}
  try{if(t==='setup')renderSaveDiag()}catch(e){}
  try{if(t==='egimp'){egImpLog();egReviewRender()}if(t==='import')renderKsaProjectShifts()}catch(e){}
}
$('#tabs').addEventListener('click',e=>{
  const g=e.target.closest('button[data-grp]');
  if(g){
    const grp=GROUPS.filter(x=>x[0]===g.dataset.grp)[0];if(!grp)return;
    const vis=grp[1].filter(tabVisible);if(!vis.length)return;
    if(vis.indexOf(S.tab)<0)setTab(vis[0]);else setTab(S.tab);
    try{location.hash=S.tab}catch(x){}
    return;
  }
  const b=e.target.closest('button[data-tab]');
  if(b){setTab(b.dataset.tab);try{location.hash=b.dataset.tab}catch(x){}}
});

/* ---------- daily events ---------- */
$('#dDate').addEventListener('change',e=>{if(e.target.value){S.date=e.target.value;S.dateAuto=(e.target.value===TODAY);renderDaily()}});
$('#dPrev').addEventListener('click',()=>{S.date=addDays(S.date,-1);S.dateAuto=false;renderDaily()});
$('#dNext').addEventListener('click',()=>{S.date=addDays(S.date,1);S.dateAuto=false;renderDaily()});
$('#dToday').addEventListener('click',()=>{S.date=TODAY;S.dateAuto=true;renderDaily()});
$('#dQ').addEventListener('input',renderDaily);
$('#dDept').addEventListener('change',renderDaily);$('#dProj').addEventListener('change',renderDaily);
$('#dShift').addEventListener('change',renderDaily);
$('#dPay').addEventListener('change',renderDaily);
document.querySelectorAll('.nonamechk').forEach(function(c){c.checked=noNamesOn();c.addEventListener('change',function(){setNoNames(c.checked)})});
$('#dTiles').addEventListener('click',e=>{const b=e.target.closest('.tile');if(b){S.filter=S.filter===b.dataset.f?'all':b.dataset.f;renderDaily()}});
$('#dCopy').addEventListener('click',()=>copyText(dailySummaryText()));
document.addEventListener('click',e=>{const t=e.target,b=(t&&t.closest)?t.closest('[data-sums]'):null;if(b){e.preventDefault();sumList(b.getAttribute('data-sums'))}});
$('#dUnknown').addEventListener('click',async e=>{
  if(!e.target.closest('#addUnk')||!needDb())return;
  const unk=Object.keys(dayIdx[S.date]||{}).filter(c=>!empByCode[c]);
  for(const c of unk){if(!await safe(()=>DB.collection('employees').doc(empDocId(c)).set({code:c,name:'كود '+c,dept:'',active:true})))break}
  toast('تمت الإضافة. عدّل الأسماء من «مركز التحكم ← الموظفين»');
});

/* ---------- employees events ---------- */
$('#eSave').addEventListener('click',async()=>{
  if(!needDb())return;
  const code=normCode($('#eCode').value),name=$('#eName').value.trim();
  if(!code||!name){toast('الكود والاسم مطلوبان');return}
  if(!S.editId&&empByCode[code]){toast('هذا الكود مسجل للموظف '+empByCode[code].name);return}
  const doc={code,name,dept:$('#eDept').value.trim(),active:true};
  if($('#eSector'))doc.sector=$('#eSector').value.trim();
  if($('#ePos'))doc.pos=$('#ePos').value.trim();
  if($('#eCType'))doc.ctype=$('#eCType').value.trim();
  if($('#eBr'))doc.br=$('#eBr').value||'tabuk';
  if($('#eStart').value)doc.start=$('#eStart').value;
  if($('#eEnd').value)doc.end=$('#eEnd').value;
  if($('#eKind').value)doc.kind=$('#eKind').value;
  if($('#eHouse')){doc.house=!!$('#eHouse').checked;doc.houseFrom=(doc.house&&$('#eHouseFrom'))?($('#eHouseFrom').value||''):'';}
  if(doc.house&&!doc.houseFrom){
    var _prevE=null;try{if(S.editId)_prevE=(S.emps||[]).filter(function(x){return String(x.__id||x.code)===String(S.editId)})[0]||null}catch(e0){}
    var _legacy=!!(_prevE&&_prevE.house&&!_prevE.houseFrom);
    if(!_legacy){toast(L2('الحضور الدائم لازم يكون له تاريخ بداية — حدد تاريخ البداية قبل الحفظ','Permanent attendance needs a start date - set it before saving'));var _hf=$('#eHouseFrom');if(_hf){_hf.focus();try{if(_hf.showPicker)_hf.showPicker()}catch(e){}}return}
  }
  if($('#eShift').value)doc.shift=$('#eShift').value;
  if($('#ePay').value)doc.pay=$('#ePay').value;
  if($('#eRate').value!==''&&+$('#eRate').value>=0)doc.rate=+$('#eRate').value;
  if(typeof EGM!=='undefined'&&EGM){var _dr=$('#eDrate'),_nr=$('#eNrate');if(_dr)doc.drate=+_dr.value||0;if(_nr)doc.nrate=+_nr.value||0;}
  if($('#eNat').value.trim())doc.nat=$('#eNat').value.trim();
  if($('#eJob').value.trim())doc.job=$('#eJob').value.trim();
  if($('#eTrade').value)doc.trade=$('#eTrade').value;
  if($('#eSup').value.trim())doc.sup=$('#eSup').value.trim();
  if($('#eProj').value.trim())doc.proj=$('#eProj').value.trim();
  if($('#eRc').value.trim())doc.rc=$('#eRc').value.trim();
  if($('#eLv').value!=='')doc.lvb=+$('#eLv').value;
  if($('#eIqx').value)doc.iqx=$('#eIqx').value;
  if($('#eCtx').value)doc.ctx=$('#eCtx').value;
  if($('#ePmx').value)doc.pmx=$('#ePmx').value;
  if($('#eScx').value)doc.scx=$('#eScx').value;
  try{window.__expxSave(doc)}catch(e){}
  if($('#eIqama').value.trim())doc.iqama=$('#eIqama').value.trim();
  if($('#eHire').value)doc.hire=$('#eHire').value;var _pb=parseInt((($('#eProb')||{}).value)||'0',10);if(_pb>0)doc.prob=_pb;else delete doc.prob;
  const emEl=$('#eMail');if(emEl){const emv=emEl.value.trim();
    if(emv&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emv)){toast(L2('الإيميل مش صحيح — صحّحه أو سيب الخانة فاضية','Invalid email - fix it or leave the field empty'));emEl.focus();return}
    if(emv)doc.email=emv;}
  const old=S.editId&&S.emps.find(x=>x.id===S.editId);
  if(!old)doc.imp=TODAY;
  if(old&&old.sample)doc.sample=true;
  if(old&&isExcl(old)){doc.excl=old.excl;if(old.exclReason)doc.exclReason=old.exclReason}
  const newPj=$('#eProj')?$('#eProj').value.trim():'';
  const pjChg=!!old&&newPj!==pjVal(old);
  const dtEl=$('#eProjDate');
  if(pjChg&&(!dtEl||!dtEl.value)){toast(L2('حدد تاريخ النقل قبل الحفظ','Pick the move date before saving'));if(dtEl)dtEl.focus();return}
  const eRisk=pjChg?pjInvRisk(dtEl.value):null,eKey=eRisk?(String(code)+'|'+dtEl.value+'|'+newPj):'';
  if(eKey&&PJARM3!==eKey){PJARM3=eKey;const bt=$('#eSave');if(bt)bt.textContent=L2('تأكيد الحفظ','Confirm save');toast(pjRiskText(eRisk,L2('تأكيد الحفظ','Confirm save')));return}
  PJARM3='';{const bt=$('#eSave');if(bt)bt.textContent=L2('حفظ','Save')}
  if(await safe(()=>DB.collection('employees').doc(S.editId||empDocId(code)).set(doc))){
    let msg=L2('تم الحفظ','Saved');
    if(pjChg){
      const d=dtEl.value;
      const okTr=await pjAddTransfers([pjTrRec(code,d,newPj)]);
      msg=okTr?(L2('تم الحفظ وتسجيل النقل بتاريخ ','Saved, move recorded on ')+dmyW(d)):L2('تم الحفظ، لكن النقل لم يُسجّل — سجّله من صندوق نقل العامل في قسم الموظفين','Saved, but the move was not recorded - record it from the transfer block in Workers');
    }
    resetEmpForm();toast(msg);
  }
});
$('#eCancel').addEventListener('click',resetEmpForm);
$('#eBody').addEventListener('click',async e=>{
  const ed=e.target.closest('[data-edit]'),del=e.target.closest('[data-del]');
  if(ed){
    const x=S.emps.find(v=>v.id===ed.dataset.edit);if(!x)return;
    S.editId=x.id;if($('#eProjDate')){$('#eProjDate').value=pjToday();PJED=$('#eProjDate').value}if($('#eProjDateHint'))$('#eProjDateHint').textContent=L2('عند تغيير المشروع يُسجَّل النقل بهذا التاريخ','If you change the project, the move is recorded on this date');$('#eCode').value=x.code;$('#eCode').disabled=true;$('#eName').value=x.name;$('#eDept').value=x.dept||'';
    $('#eStart').value=x.start||'';$('#eEnd').value=x.end||'';$('#eKind').value=x.kind||'';natFill(x.nat||'');$('#eJob').value=x.job||'';trFill('#eTrade',L2('— بدون —','— none —'),x.trade||'');$('#eSup').value=x.sup||'';$('#eProj').value=x.proj||'';rcEnsure(x.rc);$('#eRc').value=x.rc||'';$('#eLv').value=x.lvb!=null?x.lvb:'';$('#eIqx').value=x.iqx||'';$('#eCtx').value=x.ctx||'';$('#ePmx').value=x.pmx||'';$('#eScx').value=x.scx||'';try{window.__expxFill(x)}catch(e){}$('#eIqama').value=x.iqama||'';$('#eHire').value=x.hire||'';$('#eProb').value=x.prob||'';;$('#eMail').value=x.email||'';$('#eSector').value=x.sector||'';$('#ePos').value=x.pos||'';ctypeFill(x.ctype||'');$('#eBr').value=x.br||'tabuk';$('#eShift').value=x.shift||'';$('#ePay').value=x.pay||'';if($('#eHouse'))$('#eHouse').checked=!!x.house;if($('#eHouseFrom'))$('#eHouseFrom').value=x.houseFrom||'';$('#eRate').value=x.rate!=null?x.rate:'';if($('#eDrate'))$('#eDrate').value=x.drate!=null?x.drate:'';if($('#eNrate'))$('#eNrate').value=x.nrate!=null?x.nrate:'';$('#eFormTitle').textContent='تعديل موظف';$('#eCancel').hidden=false;S.editCode=x.code;try{renderEmpDocs(x.code)}catch(e){}
    try{fillExclBox(x)}catch(e){}
    $('#eName').focus();
  }else if(del){
    const id=del.dataset.del;
    if(S.confirm!==id){S.confirm=id;renderEmps();setTimeout(()=>{if(S.confirm===id){S.confirm=null;renderEmps()}},4000);return}
    S.confirm=null;if(needDb())await safe(()=>DB.collection('employees').doc(id).delete());
  }
});

/* ---------- exclusion UI ---------- */

/* ---------- مستندات العامل (إقامة / جواز / عقد) ---------- */
function empDocsAll(){return Object.keys(S.empdocs||{}).map(function(k){return Object.assign({_id:k},S.empdocs[k])})}
function empDocsOf(code){return empDocsAll().filter(function(d){return String(d.code)===String(code)}).sort(function(a,b){return String(a.exp||'9999-99-99').localeCompare(String(b.exp||'9999-99-99'))})}
function docDaysLeft(exp){if(!exp)return null;var t=parseYmd(exp);if(!t)return null;return Math.round((t-parseYmd(TODAY))/864e5)}
function docTier(d){if(d==null)return{k:'none',t:'بدون تاريخ',c:'#5b7086'};if(d<0)return{k:'exp',t:'منتهي من '+Math.abs(d)+' يوم',c:'#b31e2b'};if(d<=30)return{k:'30',t:'باقي '+d+' يوم',c:'#b31e2b'};if(d<=60)return{k:'60',t:'باقي '+d+' يوم',c:'#a16207'};if(d<=90)return{k:'90',t:'باقي '+d+' يوم',c:'#8a5a00'};return{k:'ok',t:'باقي '+d+' يوم',c:'#1f7a45'}}
function empDocRow(d){
  var t=docTier(docDaysLeft(d.exp));
  return '<div class="tr-row" style="align-items:center"><span class="pill" style="--c:#0b2136">'+esc(d.type||'مستند')+'</span>'
   +'<span style="font-size:13px">'+esc(d.no||'بدون رقم')+'</span>'
   +'<span style="font-size:13px">'+esc(d.exp?dmy(d.exp):'بدون تاريخ')+'</span>'
   +'<span style="font-size:13px;font-weight:700;color:'+t.c+'">'+esc(t.t)+'</span>'
   +'<span style="flex:1"></span><button class="btn sm danger" data-eddel="'+esc(d._id)+'" type="button">حذف</button></div>';
}
function renderEmpDocs(code){
  var list=document.getElementById('empDocsList'),form=document.getElementById('empDocForm'),btns=document.getElementById('empDocBtns');
  if(!list)return;
  if(!code){list.innerHTML='<span class="muted">اختر عامل من الجدول (تعديل) لتظهر مستنداته.</span>';if(form)form.hidden=true;if(btns)btns.hidden=true;return}
  var ds=empDocsOf(code),canEdit=(typeof isAdmin==='function')?isAdmin():true;
  list.innerHTML=ds.length?ds.map(empDocRow).join(''):'<span class="muted">لا توجد مستندات مسجلة لهذا العامل.</span>';
  if(form)form.hidden=!canEdit;if(btns)btns.hidden=!canEdit;
  list.querySelectorAll('[data-eddel]').forEach(function(b){b.onclick=async function(){
    var id=b.getAttribute('data-eddel');
    if(!confirm('حذف المستند؟'))return;
    if(needDb()&&await safe(function(){return DB.collection('empdocs').doc(id).delete()})){try{delete S.empdocs[id]}catch(e){}renderEmpDocs(code);try{mountEmpDocsCard()}catch(e){}toast('اتحذف المستند')}
  }});
}
async function saveEmpDoc(){
  var code=S.editCode;if(!code){toast('اختر عامل الأول');return}
  var ty=(document.getElementById('edType')||{}).value||'';
  var no=((document.getElementById('edNo')||{}).value||'').trim();
  var exp=(document.getElementById('edExp')||{}).value||'';
  var note=((document.getElementById('edNote')||{}).value||'').trim();
  if(!ty){toast('اختر نوع المستند');return}
  if(!no&&!exp){toast('اكتب رقم المستند أو تاريخ الانتهاء على الأقل');return}
  if(exp&&!/^\d{4}-\d{2}-\d{2}$/.test(exp)){toast('تاريخ الانتهاء غير صحيح');return}
  if(!needDb())return;
  var id='ED-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  var rec={code:String(code),type:ty,no:no,exp:exp,note:note,at:new Date().toISOString(),by:AUTH.user?AUTH.user.u:''};
  if(await safe(function(){return DB.collection('empdocs').doc(id).set(rec)})){
    S.empdocs=S.empdocs||{};S.empdocs[id]=rec;
    ['edNo','edExp','edNote'].forEach(function(x){var el=document.getElementById(x);if(el)el.value=''});
    renderEmpDocs(code);try{mountEmpDocsCard()}catch(e){}toast('اتحفظ المستند');
  }
}
function empDocFeed(){
  var out=[];
  empDocsAll().forEach(function(d){
    var e=(S.emps||[]).filter(function(x){return String(x.code)===String(d.code)})[0];
    out.push({code:d.code,name:e?e.name:String(d.code),type:d.type,no:d.no,exp:d.exp,src:'doc'});
  });
  (S.emps||[]).forEach(function(e){
    function add(t,exp,no){if(exp)out.push({code:e.code,name:e.name,type:t,no:no||'',exp:exp,src:'emp'})}
    add('إقامة',e.iqx,e.iqama);add('عقد',e.ctx,'');add('رخصة عمل',e.pmx,'');add('كارنيه مهندسين',e.scx,'');
  });
  return out.filter(function(x){return !!x.exp}).sort(function(a,b){return String(a.exp).localeCompare(String(b.exp))});
}
var DOCUI={bucket:'',type:''};
var DOC_TYPES=['إقامة','جواز','عقد','رخصة عمل','كارنيه مهندسين'];
function docBucketOf(d){if(d==null)return '';if(d<0)return 'exp';if(d<=30)return '30';if(d<=60)return '60';if(d<=90)return '90';return ''}
var DOC_BUCKETS=[['exp','منتهي','#b31e2b'],['30','خلال 30 يوم','#b31e2b'],['60','31–60 يوم','#a16207'],['90','61–90 يوم','#8a5a00']];
function mountEmpDocsCard(){
  var p=document.getElementById('p-alerts');if(!p)return;
  if(typeof isAdmin==='function'&&!isAdmin()){var o0=document.getElementById('empDocsCard');if(o0)o0.remove();return}
  var all=empDocFeed().filter(function(x){var d=docDaysLeft(x.exp);return d!=null&&d<=90});
  var types={};all.forEach(function(x){types[x.type]=(types[x.type]||0)+1});
  var chips=['<button type="button" class="btn sm'+(DOCUI.type?'':' primary')+'" data-doct="">الكل ('+all.length+')</button>'];
  DOC_TYPES.filter(function(t){return types[t]}).concat(Object.keys(types).filter(function(t){return DOC_TYPES.indexOf(t)<0})).forEach(function(t){
    chips.push('<button type="button" class="btn sm'+(DOCUI.type===t?' primary':'')+'" data-doct="'+esc(t)+'">'+esc(t)+' ('+types[t]+')</button>');
  });
  var feed=DOCUI.type?all.filter(function(x){return x.type===DOCUI.type}):all;
  var B={exp:[],'30':[],'60':[],'90':[]};
  feed.forEach(function(x){var k=docBucketOf(docDaysLeft(x.exp));if(B[k])B[k].push(x)});
  var cards=DOC_BUCKETS.map(function(b){
    var k=b[0],lbl=b[1],col=b[2],rows=B[k];
    var open=DOCUI.bucket===k;
    return '<div class="card" style="margin:0;padding:10px 12px;border:1px solid '+(rows.length?col:'#d9e5f1')+';border-top:4px solid '+(rows.length?col:'#d9e5f1')+(open?';box-shadow:0 0 0 2px '+col+' inset':'')+'">'
      +'<button type="button" data-docb="'+k+'" style="all:unset;cursor:pointer;display:block;width:100%">'
      +'<div style="font-size:12.5px;color:#536b83;font-weight:700">'+esc(lbl)+'</div>'
      +'<div style="font-size:26px;font-weight:800;color:'+(rows.length?col:'#8aa0b6')+';line-height:1.2">'+rows.length+'</div>'
      +'<div style="font-size:12px;color:#536b83">'+(open?'مفتوحة تحت':'اضغط للعرض')+'</div>'
      +'</button></div>';
  }).join('');
  var detail='';
  if(DOCUI.bucket){
    var br=B[DOCUI.bucket]||[];
    br=br.slice().sort(function(x,y){return String(x.exp).localeCompare(String(y.exp))});
    var bl=DOC_BUCKETS.filter(function(b){return b[0]===DOCUI.bucket})[0]||['','',''];
    detail='<div class="card" style="margin:10px 0 0;padding:10px 12px;border-top:4px solid '+bl[2]+'">'
      +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><b style="font-size:14px">'+esc(bl[1])+' ('+br.length+')</b><span style="flex:1"></span><button type="button" class="btn sm" data-docb="'+esc(DOCUI.bucket)+'">إغلاق</button></div>'
      +(br.length?('<div class="tablebox"><table><thead><tr><th>العامل</th><th>المستند</th><th>الرقم</th><th>الانتهاء</th><th>المتبقي</th></tr></thead><tbody>'
        +br.map(function(x){var t=docTier(docDaysLeft(x.exp));return '<tr data-empopen="'+esc(String(x.code==null?'':x.code))+'" data-empname="'+esc(x.name)+'" style="cursor:pointer"><td><b style="border-bottom:1px dotted #0b2136">'+esc(x.name)+'</b></td><td>'+esc(x.type)+'</td><td>'+esc(x.no||'—')+'</td><td>'+esc(dmy(x.exp))+'</td><td style="font-weight:700;color:'+t.c+'">'+esc(t.t)+'</td></tr>'}).join('')
        +'</tbody></table></div>'):'<p class="muted" style="margin:8px 0 0">لا توجد مستندات في هذه الفئة.</p>')
      +'</div>';
  }
  var box=document.getElementById('empDocsCard');
  if(!box){box=document.createElement('div');box.id='empDocsCard';box.className='card';box.style.margin='10px';p.insertBefore(box,p.firstChild)}
  box.innerHTML='<h2 style="margin:0 0 6px">\u0645\u062a\u0627\u0628\u0639\u0629 \u0627\u0644\u062a\u062c\u062f\u064a\u062f\u0627\u062a ('+feed.length+')</h2>'
   +'<p class="muted" style="margin:0 0 8px;font-size:13px">\u0645\u0642\u0633\u0645\u0629 \u062d\u0633\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064a\u0629: \u0645\u0646\u062a\u0647\u064a\u060c \u0648\u062e\u0644\u0627\u0644 30 \u064a\u0648\u0645\u060c \u064831\u201360\u060c \u064861\u201390. \u0627\u0636\u063a\u0637 \u0639\u0644\u0649 \u0623\u064a \u0641\u0626\u0629 \u062a\u0641\u062a\u062d \u062a\u0641\u0627\u0635\u064a\u0644\u0647\u0627.</p>'
   +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">'+chips.join('')+'</div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">'+cards+'</div>'+detail;
  box.querySelectorAll('[data-doct]').forEach(function(b){b.onclick=function(){DOCUI.type=b.getAttribute('data-doct')||'';DOCUI.bucket='';mountEmpDocsCard()}});
  box.querySelectorAll('[data-docb]').forEach(function(b){b.onclick=function(){var k=b.getAttribute('data-docb');DOCUI.bucket=(DOCUI.bucket===k?'':k);mountEmpDocsCard()}});
}
document.addEventListener('click',function(e){
  var _t=e.target&&e.target.closest?e.target.closest('[data-empopen]'):null;
  if(_t){e.preventDefault();try{(window.openEmpFile||function(){})(_t.getAttribute('data-empopen'),_t.getAttribute('data-empname'))}catch(x){}return}
  var b=e.target&&e.target.closest?e.target.closest('#edSave'):null;
  if(b){e.preventDefault();saveEmpDoc();return}
},true);
function fillExclBox(e){
  const d=$('#eExclDate');if(!d)return;
  const on=!!e&&isExcl(e);
  d.value=on?e.excl:TODAY;
  $('#eExclReason').value=on?(e.exclReason||''):'';
  $('#eExclSave').hidden=on;$('#eExclUndo').hidden=!on;
  $('#eExclSave').disabled=!e;$('#eExclDate').disabled=!e;$('#eExclReason').disabled=!e;
  const st=$('#eExclState');
  st.innerHTML=!e?'الاستبعاد يظهر بعد حفظ العامل: اختر «تعديل» من جدول الموظفين، حدّد التاريخ، ثم «استبعاد العامل».'
    :(on?'<b>'+esc(e.name)+' مستبعد من '+dmy(e.excl)+'</b>'+exclWhy(e)+' — الأيام قبل هذا التاريخ تُحسب كالمعتاد، ومنه لا يُحسب في الحضور ولا المرتب ولا التقارير.'
    :'غير مستبعد. حدّد تاريخاً واضغط «استبعاد العامل»: يبقى العامل وبياناته في البرنامج، ومن التاريخ المحدد لا يُحسب في الحضور اليومي ولا الشهري ولا المرتب ولا المؤشرات.');
}
$('#eExclSave').addEventListener('click',async()=>{
  const id=S.editId;if(!id){toast('اختر عاملاً من الجدول أولاً');return}
  const e=S.emps.find(x=>x.id===id);if(!e)return;
  const d=$('#eExclDate').value||TODAY;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){toast('تاريخ غير صحيح');return}
  if(!needDb())return;
  const patch={excl:d,exclReason:($('#eExclReason').value||'').trim()};
  if(await safe(()=>DB.collection('employees').doc(id).update(patch)))toast('تم استبعاد '+e.name+' من '+dmy(d));
});
$('#eExclUndo').addEventListener('click',async()=>{
  const id=S.editId;if(!id)return;const e=S.emps.find(x=>x.id===id);if(!e)return;
  if(!needDb())return;
  if(await safe(()=>DB.collection('employees').doc(id).update({excl:'',exclReason:''})))toast('تم إلغاء استبعاد '+e.name);
});
$('#eBody').addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-excl]');if(!b)return;
  const id=b.dataset.excl,emp=S.emps.find(x=>x.id===id);if(!emp)return;
  if(isExcl(emp)){
    if(S.confirm!=='x'+id){S.confirm='x'+id;renderEmps();toast('اضغط «تأكيد الرجوع» لإلغاء الاستبعاد');setTimeout(()=>{if(S.confirm==='x'+id){S.confirm=null;renderEmps()}},6000);return}
    S.confirm=null;if(!needDb())return;
    if(await safe(()=>DB.collection('employees').doc(id).update({excl:'',exclReason:''})))toast('تم إلغاء استبعاد '+emp.name);
    return;
  }
  const ed=$('[data-edit="'+id+'"]');if(ed)ed.click();
  const d=$('#eExclDate');if(d)d.value=TODAY;
  const box=$('#eExclRow');if(box&&box.scrollIntoView)box.scrollIntoView({block:'center',behavior:'smooth'});
  setTimeout(()=>{const d2=$('#eExclDate');if(d2&&d2.focus)d2.focus()},400);
});

/* ---------- events events ---------- */
$('#vType').addEventListener('change',()=>{$('#vEmp').disabled=$('#vType').value==='holiday'});
$('#vSave').addEventListener('click',async()=>{
  if(!needDb())return;
  const type=$('#vType').value,from=$('#vFrom').value,to=$('#vTo').value||from;
  if(!from){toast(L2('اختر تاريخ البداية','Pick a start date'));return}
  if(to<from){toast(L2('تاريخ النهاية قبل البداية','The end date is before the start date'));return}
  const code=type==='holiday'?'*':$('#vEmp').value;
  if(!code){toast(L2('اختر الموظف، أو أضف موظفين أولاً','Pick a worker, or add workers first'));return}
  if(await safe(()=>DB.collection('events').add(Object.assign({type,code,from,to,note:$('#vNote').value.trim()},(type==='leave'&&lvElig(S.emps.find(x=>String(x.code)===String(code))))?{days:lvDays(from,to)}:{})))){toast(L2('تم التسجيل','Saved'));$('#vNote').value=''}
});
$('#vBody').addEventListener('click',async e=>{
  const b=e.target.closest('[data-vdel]');if(!b)return;const id=b.dataset.vdel;
  if(S.confirm!==id){S.confirm=id;renderEvents();setTimeout(()=>{if(S.confirm===id){S.confirm=null;renderEvents()}},4000);return}
  S.confirm=null;if(needDb())await safe(()=>DB.collection('events').doc(id).delete());
});

/* ---------- import events ---------- */
$('#iText').addEventListener('input',previewImport);
/* بصمات من ملف Excel: نحوّل الصفوف لنفس صيغة ملف الماكينة ثم نستخدم نفس المحلل */
function xlDT(v){
  if(v==null||v==='')return null;
  if(v instanceof Date)return{d:v.getFullYear()+'-'+pad(v.getMonth()+1)+'-'+pad(v.getDate()),t:pad(v.getHours())+':'+pad(v.getMinutes())};
  if(typeof v==='number'){
    const days=Math.floor(v),fr=v-days,mins=Math.round(fr*1440);
    const o={};
    if(days>0){const dt=new Date(Date.UTC(1899,11,30)+days*86400000);o.d=dt.getUTCFullYear()+'-'+pad(dt.getUTCMonth()+1)+'-'+pad(dt.getUTCDate())}
    if(fr>0||days===0){o.t=pad(Math.floor(mins/60)%24)+':'+pad(mins%60)}
    return o;
  }
  const s=String(v).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).trim();
  const o={};
  let m=s.match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if(m)o.d=m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  else{m=s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);if(m)o.d=m[3]+'-'+pad(+m[2])+'-'+pad(+m[1])}
  const t=s.replace(/\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}/,' ').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(ص|م|AM|PM)?/i);
  if(t){let h=+t[1];const ap=(t[3]||'').toUpperCase();if((ap==='م'||ap==='PM')&&h<12)h+=12;if((ap==='ص'||ap==='AM')&&h===12)h=0;o.t=pad(h)+':'+t[2]}
  return(o.d||o.t)?o:null;
}
function xlToText(buf){
  if(typeof XLSX==='undefined')throw new Error('أدوات Excel لسه بتتحمل — جرّب تاني بعد ثانية');
  const wb=XLSX.read(buf,{type:'array'});
  const out=[];let found=false;
  wb.SheetNames.forEach(sn=>{
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:''});
    let hi=-1,col=null;
    for(let i=0;i<Math.min(rows.length,15);i++){
      const h=rows[i].map(xnorm);
      const f=re=>h.findIndex(x=>x&&re.test(x));
      const c={
        dt:f(/التاريخ والوقت|date ?time|timestamp|time ?stamp/),
        code:f(/رقم البصمه|^كود|الكود|^id$|user ?id|emp.*(id|no|code)|^no\.?$|^رقم$|رقم الموظف/),
        name:f(/اسم|name/),
        kind:f(/نوع الحركه|^الحركه|status|state|punch|in\/out/),
        date:f(/^تاريخ$|^التاريخ$|^date$|^يوم$|^اليوم$/),
        time:f(/^الوقت$|^وقت$|^time$|^الساعه$/),
        tin:f(/^حضور$|^دخول$|وقت الحضور|وقت الدخول|check ?in|^in$|time in/),
        tout:f(/^انصراف$|^خروج$|وقت الانصراف|وقت الخروج|check ?out|^out$|time out/),
        iq:f(/اقامه|iqama/),dept:f(/^القسم$|^الاداره$|dept|department/)
      };
      if(c.code>=0&&(c.dt>=0||c.date>=0||c.time>=0)){hi=i;col=c;break}
    }
    if(hi<0)return;
    found=true;
    const q=x=>{x=String(x==null?'':x).replace(/[\r\n]+/g,' ');return /[",]/.test(x)?'"'+x.replace(/"/g,'')+'"':x};
    const emit=(code,d,t,name,kind,iq,dept)=>{
      const p=d.split('-');
      out.push([q(p[2]+'/'+p[1]+'/'+p[0]+' '+t),q(code),q(name),q(kind),q(iq),q(dept)].join(','));
    };
    let lastDate=null;
    for(let i=hi+1;i<rows.length;i++){
      const r=rows[i];const code=r[col.code];
      if(code===''||code==null)continue;
      const name=col.name>=0?r[col.name]:'',kind=col.kind>=0?r[col.kind]:'',iq=col.iq>=0?r[col.iq]:'',dept=col.dept>=0?r[col.dept]:'';
      let d=null,t=null;
      if(col.dt>=0){const x=xlDT(r[col.dt]);if(x){d=x.d;t=x.t}}
      if(col.date>=0){const x=xlDT(r[col.date]);if(x&&x.d){d=x.d;if(x.t&&!t&&col.time<0&&col.tin<0&&col.tout<0)t=x.t}}
      if(col.time>=0){const x=xlDT(r[col.time]);if(x&&x.t)t=x.t}
      if(col.tin>=0||col.tout>=0){
        if(!d)continue;
        const a=col.tin>=0?xlDT(r[col.tin]):null,b=col.tout>=0?xlDT(r[col.tout]):null;
        if(a&&a.t)emit(code,d,a.t,name,'حضور',iq,dept);
        if(b&&b.t)emit(code,d,b.t,name,'إنصراف',iq,dept);
        continue;
      }
      if(!d||!t)continue;
      emit(code,d,t,name,kind,iq,dept);
    }
  });
  if(!found)return null;
  return 'التاريخ والوقت,رقم البصمة,الاسم,نوع الحركة,الرقم,الإدارة\n'+out.join('\n');
}
$('#iFile').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  const r=new FileReader();
  if(/\.xlsx?$/i.test(f.name)){
    r.onload=()=>{
      if(!window.XLSX){$('#iPrev').textContent='تعذر تحميل قارئ Excel. تأكد من الاتصال بالإنترنت وأعد تحميل الصفحة.';return}
      let t=null;try{t=xlToText(r.result)}catch(err){t=null}
      if(!t){$('#iText').value='';pendingParse=null;$('#iGo').disabled=true;$('#iPrev').textContent='لم أجد في الملف أعمدة بصمات. لازم يكون فيه عمود لكود/رقم البصمة وعمود للتاريخ والوقت (أو تاريخ ووقت منفصلين، أو أعمدة حضور وانصراف) في الصف الأول.';return}
      $('#iText').value=t;previewImport();
    };
    r.readAsArrayBuffer(f);return;
  }
  r.onload=()=>{
    // ملفات الماكينة العربية غالباً بترميز Windows-1256 وليس UTF-8
    let t;
    try{t=new TextDecoder('utf-8',{fatal:true}).decode(r.result)}
    catch(e){try{t=new TextDecoder('windows-1256').decode(r.result)}catch(e2){t=new TextDecoder().decode(r.result)}}
    $('#iText').value=t.replace(/^﻿/,'');previewImport();
  };
  r.readAsArrayBuffer(f);
});
$('#iGo').addEventListener('click',doImport);

/* ---------- Excel employees import ---------- */
const FLABEL={code:'الكود',br:'الفرع',name:'الاسم',dept:'القسم',nat:'الجنسية',iqama:'رقم الإقامة',hire:'تاريخ بدء العمل',shift:'الوردية',pay:'نظام الحساب',rate:'سعر الساعة',kind:'النوع',job:'المهنة',sup:'شركة التوريد',iqx:'انتهاء الإقامة',ctx:'انتهاء العقد',pmx:'انتهاء رخصة العمل',lv:'رصيد الإجازات',excl:'تاريخ الاستبعاد',en:'الاسم الإنجليزي',loc:'الموقع',fp:'FP',sector:'القطاع',level:'المستوى',cc:'مركز التكلفة',di:'مباشر/غير مباشر',ctype:'نوع العقد',gender:'الجنس',color:'Colar',dob:'تاريخ الميلاد',ajeer:'تجديد أجير',bank:'رقم الحساب البنكي',phone:'الجوال',passport:'رقم الجواز',passportEx:'انتهاء الجواز',arrive:'تاريخ الوصول',bemail:'إيميل العمل',email:'الإيميل',iqamaTitle:'مسمى الإقامة',excl2:'EX Date 2',notes:'ملاحظات',borderNo:'رقم الحدود',probation:'فترة التجربة',firstHire:'أول تاريخ تعيين'};
/* الأعمدة التي يطلبها في نموذج الإكسل، بنفس ترتيب شيت المعينين */
const HIS_HEADERS=['No','Code','Code','Visa / Iqama',' Iqama Exp','Status visa','PERMIT EX','Status PERMIT','Contract Exp','Status Contract ','Location','Status','FP','Arabic Names','English Name','Sector','Department','Position','Level','Cost Center','Direct /\nIndirect','Nationality','Contract Type','Gender','Colar','Birthday','Hiring Date','Age','EX','Ajeer Renewal','Bank account number','Phone Number','Pasport No','Passport Ex.Date','Arrive Date','Business Email','Email','Iqama Title','EX Date','EX Date 2','Notes','رقم الحدود','Probation Period','First Hiring Date','Vacation Balance'];
/* قاموس صريح لعناوين شيت المعينين. القيمة '' تعني عمود مقروء لكن متجاهل (محسوب أو لا مكان له). */
const HIS_MAP={'no':'','code':'code','visa / iqama':'iqama','iqama exp':'iqx','status visa':'','permit ex':'pmx','status permit':'','contract exp':'ctx','status contract':'','location':'loc','status':'','fp':'fp','arabic names':'name','english name':'en','sector':'sector','department':'dept','position':'pos','level':'level','cost center':'cc','direct / indirect':'di','nationality':'nat','contract type':'ctype','gender':'gender','colar':'color','birthday':'dob','hiring date':'hire','age':'','ex':'','ajeer renewal':'ajeer','bank account number':'bank','phone number':'phone','pasport no':'passport','passport ex.date':'passportEx','arrive date':'arrive','business email':'bemail','email':'email','iqama title':'iqamaTitle','ex date':'excl','ex date 2':'excl2','notes':'notes','رقم الحدود':'borderNo','probation period':'probation','first hiring date':'firstHire','vacation balance':'lv'};
const XCORE=['code','name','dept','job','nat','iqama','hire','iqx','ctx','pmx','lv','excl'];
const xnorm=s=>String(s==null?'':s).toLowerCase().replace(/[ً-ٟ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim();
function mapHeaders(row){
  const map={};
  row.forEach((h,i)=>{
    const n=xnorm(h);if(!n)return;
    if(Object.prototype.hasOwnProperty.call(HIS_MAP,n)){const hf=HIS_MAP[n];if(hf&&map[hf]==null)map[hf]=i;return}
    if(/^بريد العمل$|^ايميل العمل$|^business ?e-?mail$/.test(n)){if(map.bemail==null)map.bemail=i;return}
    if(/ايميل|بريد|e-?mail/.test(n)){if(map.email==null)map.email=i;return}
    if(/^الفرع$|^فرع$|^branch$|^br$/.test(n)){if(map.br==null)map.br=i;return}
    let f=null;
    if(/توريد|مورد|supplier|contractor/.test(n))f='sup';
    else if(/مشروع|project|^proj$/.test(n))f='proj';
    else if(/وظيف|position|المسم/.test(n))f='pos';
    else if(/مهن|job|profession|trade/.test(n))f='job';
    else if(/اقام|هويه|iqama|residen/.test(n))f='iqama';
    else if(((/تاريخ|date/.test(n))&&(/بد|تعيين|مباشر|التحاق|عمل|hire|join|start/.test(n)))||/hire|join/.test(n))f='hire';
    else if(/جنس|national/.test(n))f='nat';
    else if(/قسم|dept|department|ادار/.test(n))f='dept';
    else if(/^(\u0627\u0644)?\u0642\u0637\u0627\u0639$|^sector$/.test(n))f='sector';
    else if(/سعر.*ساعه|ساعه.*سعر|اجر.*ساعه|hourly|rate/.test(n))f='rate';
    else if(/ورديه|shift/.test(n))f='shift';
    else if(/معين|يوميه|نظام|salary|payroll/.test(n))f='pay';
    else if(/نوع العقد|نوع التعاقد|contract ?type|contract_type/.test(n))f='ctype';
    else if(/^(\u0627\u0644)?\u0646\u0648\u0639$|^(\u0627\u0644)?\u0641\u0626\u0647$|^(\u0627\u0644)?\u0641\u0626\u0629$|^type$|^kind$/.test(n))f='kind';
    else if(/كود|رقم الموظف|رقم البصمه|رقم الوظيفي|code|^id$|^no$/.test(n))f='code';
    else if(/اسم|name/.test(n))f='name';
    if(f&&map[f]==null)map[f]=i;
  });
  return map;
}
function toYmdLoose(v){
  const s=String(v==null?'':v).trim();if(!s)return '';
  let m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if(m)return m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
  if(m){let y=+m[3];if(y<100)y+=2000;return y+'-'+pad(+m[2])+'-'+pad(+m[1])}
  if(/^\d{5}(\.\d+)?$/.test(s)){const d=new Date(Date.UTC(1899,11,30)+Math.floor(+s)*86400000);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}
  return '';
}
const cellStr=v=>String(v==null?'':v).trim();
function parseWorkbook(buf){
  if(typeof XLSX==='undefined')throw new Error('أدوات Excel لسه بتتحمل — جرّب تاني بعد ثانية');
  const wb=XLSX.read(buf,{type:'array'});
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  let hi=-1,map=null;
  for(let i=0;i<Math.min(rows.length,10);i++){const m=mapHeaders(rows[i]);if(m.code!=null&&(m.name!=null||m.en!=null)){hi=i;map=m;break}}
  if(hi<0)return {error:'لم أجد عمودي «الكود» و«الاسم» في أول الصفوف. تأكد من عناوين الأعمدة.'};
  const byCode={};let skipped=0;const ERRS=[];
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i];const g=k=>map[k]!=null?cellStr(r[map[k]]):'',dt=k=>map[k]!=null?toYmdLoose(r[map[k]]):'';
    const nameAr=g('name'),nameEn=g('en');
    const code=normCode(g('code')),name=nameAr||nameEn;
    if(!code&&!name)continue;
    if(!code||!name){skipped++;continue}
    const o={code:code,name:name};
    if(nameEn)o.en=nameEn;
    if(g('loc'))o.loc=g('loc');if(g('fp'))o.fp=g('fp');if(g('sector'))o.sector=g('sector');if(g('pos'))o.pos=g('pos');
    if(g('level'))o.level=g('level');if(g('cc'))o.cc=g('cc');if(g('di'))o.di=g('di');
    if(g('ctype'))o.ctype=g('ctype');if(g('gender'))o.gender=g('gender');if(g('color'))o.color=g('color');
    if(g('ajeer'))o.ajeer=g('ajeer');if(g('bank'))o.bank=g('bank');if(g('phone'))o.phone=g('phone');
    if(g('passport'))o.passport=g('passport');if(g('bemail'))o.bemail=g('bemail');if(g('email'))o.email=g('email');
    if(g('br'))o.br=/ريا|riy/i.test(g('br'))?'riyadh':'tabuk';
    if(g('iqamaTitle'))o.iqamaTitle=g('iqamaTitle');if(g('notes'))o.notes=g('notes');
    if(g('borderNo'))o.borderNo=g('borderNo');if(g('probation'))o.probation=g('probation');
    if(g('excl2'))o.excl2=g('excl2');
    ['iqx','ctx','pmx','dob','passportEx','arrive','excl','firstHire'].forEach(k=>{const v=dt(k);if(v)o[k]=v});
    if(g('lv')!==''){const nv=parseFloat(String(g('lv')).replace(',','.'));if(nv>=0)o.lv=nv}
    if(map.dept!=null&&cellStr(r[map.dept]))o.dept=cellStr(r[map.dept]);
    if(map.nat!=null&&cellStr(r[map.nat]))o.nat=cellStr(r[map.nat]);
    if(map.job!=null&&cellStr(r[map.job]))o.job=cellStr(r[map.job]);
    if(map.sup!=null&&cellStr(r[map.sup]))o.sup=cellStr(r[map.sup]);
    if(map.proj!=null&&cellStr(r[map.proj]))o.proj=cellStr(r[map.proj]);
    if(map.iqama!=null&&cellStr(r[map.iqama]))o.iqama=cellStr(r[map.iqama]);
    if(map.hire!=null){const h=toYmdLoose(r[map.hire]);if(h)o.hire=h}
    if(map.shift!=null){const sv=xnorm(r[map.shift]);if(/2|ثاني|تاني/.test(sv))o.shift='2';else if(/1|اول/.test(sv))o.shift='1'}
    if(map.pay!=null){const pv=xnorm(r[map.pay]);if(/معين|شهر/.test(pv))o.pay='monthly';else if(/يوم/.test(pv))o.pay='daily'}
    if(map.rate!=null){const rv=parseFloat(String(r[map.rate]).replace(',','.'));if(rv>=0)o.rate=rv}
    if(map.kind!=null&&/خارج|ext/.test(xnorm(r[map.kind])))o.kind='ext';
    const _nm=String(o.name||'').trim();
    if(!/[A-Za-z\u0600-\u06FF]/.test(_nm)||/^\d{6,}$/.test(_nm.replace(/\s/g,'')))ERRS.push({row:i+1,col:'الاسم',val:_nm});
    if(o.iqama&&!/^\d{6,14}$/.test(String(o.iqama).replace(/[\s-]/g,'')))ERRS.push({row:i+1,col:'رقم الإقامة',val:o.iqama});
    if(o.hire&&!/^\d{4}-\d{2}-\d{2}$/.test(o.hire))ERRS.push({row:i+1,col:'تاريخ بدء العمل',val:o.hire});
    if(o.rate!=null&&!(+o.rate>=0))ERRS.push({row:i+1,col:'سعر الساعة',val:o.rate});
    byCode[code]=o;
  }
  return {rows:Object.keys(byCode).map(k=>byCode[k]),skipped:skipped,map:map,errors:ERRS};
}
let pendingEmps=null;
$('#xlFile').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];pendingEmps=null;$('#xlGo').disabled=true;
  if(!f){$('#xlPrev').textContent='';return}
  if(!window.XLSX){$('#xlPrev').textContent='تعذر تحميل قارئ Excel. تأكد من الاتصال بالإنترنت وأعد تحميل الصفحة.';return}
  const r=new FileReader();
  r.onload=()=>{
    let res;try{res=parseWorkbook(r.result)}catch(err){res={error:'تعذر قراءة الملف. تأكد أنه ملف Excel سليم.'}}
    if(res.error){$('#xlPrev').textContent=res.error;return}
    if(res.errors&&res.errors.length){
      const E=res.errors.slice(0,6).map(x=>'صف '+x.row+' · عمود «'+x.col+'» فيه «'+esc(String(x.val==null?'':x.val)).slice(0,40)+'» — مش شكل قيمة العمود ده، غالبًا الأعمدة متزحلقة في الشيت.').join('<br>');
      $('#xlPrev').innerHTML='<div class="note" style="border-color:#e0a84f;background:#fff5ec;color:#8a4b00;line-height:1.9"><b>الملف غير مطابق — لم يتم استيراد أي بيانات.</b><br>'+E+(res.errors.length>6?'<br>و'+(res.errors.length-6)+' قيمة تانية بنفس المشكلة.':'')+'<br>نزّل «تحميل نموذج الأعمدة» وحط بياناتك تحته، أو صلّح أعمدة الشيت.'+'</div>';
      pendingEmps=null;$('#xlGo').disabled=true;return;
    }
    if(!res.rows.length){$('#xlPrev').textContent='لا توجد صفوف صالحة (كل صف يحتاج كود واسم).';return}
    pendingEmps=res.rows;
    const upd=res.rows.filter(o=>empByCode[o.code]).length;
    const keys=Object.keys(res.map),core=keys.filter(k=>XCORE.indexOf(k)>=0),extra=keys.filter(k=>XCORE.indexOf(k)<0&&FLABEL[k]);
    const cols=core.map(k=>FLABEL[k]).join('، ')+(extra.length?' (+'+extra.length+' عمود يُحفظ كما هو)':'');
    $('#xlPrev').innerHTML='تمت قراءة <b>'+res.rows.length+'</b> موظف (جديد '+(res.rows.length-upd)+'، تحديث '+upd+')'+(res.skipped?'، وتجاهل '+res.skipped+' صف ناقص الكود أو الاسم':'')+'. الأعمدة المعتمدة: '+esc(cols)+'.<br>أول الأسماء: '+res.rows.slice(0,3).map(o=>esc(o.name)).join('، ');
    const pv=res.rows.slice(0,10);
    $('#xlPrev').innerHTML+='<div class="tablebox" style="margin-top:8px;max-height:260px;overflow:auto"><table style="font-size:12.5px"><thead><tr><th>الكود</th><th>الاسم</th><th>رقم الإقامة</th><th>المهنة</th><th>الجنسية</th><th>بداية العمل</th><th>شركة التوريد</th><th>المشروع</th></tr></thead><tbody>'
      +pv.map(o=>'<tr><td>'+esc(o.code)+'</td><td>'+esc(o.name)+'</td><td>'+esc(o.iqama||'—')+'</td><td>'+esc(o.job||'—')+'</td><td>'+esc(o.nat||'—')+'</td><td>'+esc(o.hire||'—')+'</td><td>'+esc(o.sup||'—')+'</td><td>'+esc(o.proj||'—')+'</td></tr>').join('')
      +'</tbody></table></div>'+(res.rows.length>10?'<div class="muted" style="font-size:12px;margin-top:4px">معروض أول 10 صفوف من '+res.rows.length+'.</div>':'');
    $('#xlGo').disabled=false;
  };
  r.readAsArrayBuffer(f);
});
$('#xlGo').addEventListener('click',async()=>{
  if(!pendingEmps||!needDb())return;
  $('#xlGo').disabled=true;let n=0,u=0,ok=true;
  for(const o of pendingEmps){
    const ex=empByCode[o.code];const base=ex?Object.assign({},ex):{};delete base.id;
    const doc=Object.assign(base,o,{active:true});if(!ex)doc.imp=TODAY;
    ok=await safe(()=>DB.collection('employees').doc(ex?ex.id:empDocId(o.code)).set(doc));
    if(!ok)break;
    if(ex)u++;else n++;
  }
  if(ok){toast('تمت إضافة '+n+' وتحديث '+u+' موظف');pendingEmps=null;$('#xlFile').value='';$('#xlPrev').textContent=''}
  else $('#xlGo').disabled=false;
});
$('#eTplX').addEventListener('click',async()=>{
  try{
    if(!window.XLSX){toast('تعذر تحميل مكتبة Excel. تأكد من الاتصال بالإنترنت وأعد تحميل الصفحة.');return}
    if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
    const ws=XLSX.utils.aoa_to_sheet([HIS_HEADERS]);
    ws['!cols']=HIS_HEADERS.map(h=>({wch:Math.min(26,Math.max(12,String(h).replace(/\n/g,' ').length+2))}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Employees');
    await window.__lib('xlsx');
  const out=XLSX.write(wb,{type:'array',bookType:'xlsx',bookSST:true});
    const blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    await DL.save({filename:'employees-template.xlsx',data:blob});
    toast('تم تحميل النموذج');
  }catch(e){toast('تعذر إنشاء النموذج')}
});
$('#xlTpl').addEventListener('click',()=>{
  saveFile('employees-template.csv',toCsv([['الكود','الاسم','القسم','الجنسية','رقم الإقامة','تاريخ بدء العمل','الوردية','نظام الحساب','سعر الساعة','النوع','المهنة','شركة التوريد','المشروع'],['101','مثال: اسم العامل','التشغيل','مصري','2400000000','2024-01-15','1','يومية','12.5','عمالة خارجية','نجار','شركة النور للتوريد','مشروع المثال']]));
});

/* ---------- clear punches events ---------- */
['#kMode','#kFrom','#kTo'].forEach(s=>$(s).addEventListener('change',resetKill));
$('#kGo').addEventListener('click',async()=>{
  if(!kArm){$('#kGo').textContent='تأكيد المسح';kArm=setTimeout(()=>{kArm=null;$('#kGo').textContent='مسح'},5000);return}
  clearTimeout(kArm);kArm=null;$('#kGo').textContent='مسح';
  if(!needDb())return;
  const k=killSel();let done=0;
  for(const id of k.ids){if(!await safe(()=>DB.collection('punches').doc(id).delete()))break;done++}
  if(done)toast('تم مسح بصمات '+done+' يوم');
});

/* ---------- external workers events ---------- */
$('#wDate').addEventListener('change',e=>{if(e.target.value){S.wDate=e.target.value;try{localStorage.setItem('icon_wdate',S.wDate)}catch(_){}renderExt()}});
$('#wMonth').addEventListener('change',renderExt);
$('#wAddWorker').addEventListener('click',()=>{if(!isAdmin())return;setTab('emps');resetEmpForm();$('#eKind').value='ext';$('#eCode').focus()});

/* ---------- monthly events ---------- */
$('#mMonth').addEventListener('change',renderMonthly);

/* ---------- setup events ---------- */
$('#pyBox').textContent=$('#pyscript').textContent;
$('#pyCopy').addEventListener('click',()=>copyText($('#pyscript').textContent));
/* ---------- ZKTeco pull: button + status ---------- */
function zkFmt(ts){try{return new Date(ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG',{dateStyle:'short',timeStyle:'short'})}catch(e){return ts||'—'}}
let zkPoll=null;
function znum(v){try{var t=String(Math.round(Number(v)||0));return t.replace(/\B(?=(\d{3})+(?!\d))/g,',')}catch(e){return String(v)}}
function zkChip(bg,fg,html){return '<span style="display:inline-block;padding:6px 11px;border-radius:9px;background:'+bg+';color:'+fg+';line-height:1.55;font-size:13px;border:1px solid '+fg+'22">'+html+'</span>'}
async function zkRefresh(){
  const el=document.getElementById('zkState');if(!el||!IK.token())return;
  try{
    const r=await IK.rpc('att_zk_cmd',{p_token:IK.token(),p_action:'state'});
    if(!r||!r.ok){el.textContent='—';return}
    if(r.req_at){el.innerHTML=zkChip('#fff4d6','#7a5b00',L2('طلب سحب فى الانتظار…','Pull requested, waiting…'));return}
    if(!r.last_run){el.innerHTML=zkChip('#e7e1d3','#41546b',L2('لسه لا يوجد سحب من الكمبيوتر','No pull from the PC yet'));return}
    const t=Date.parse(r.last_run)||0,mins=Math.max(0,Math.round((Date.now()-t)/60000));
    const hh=new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Riyadh'});
    const ago=mins<1?L2('دلوقتى','just now'):mins<60?znum(mins)+L2(' دقيقة',' min'):znum(Math.floor(mins/60))+L2(' ساعة ',' h ')+(mins%60?znum(mins%60)+L2(' دقيقة',' min'):'');
    const hhNow=new Date(Date.now()+3*3600000).getUTCHours(),workHours=hhNow>=6&&hhNow<23;
    const stale=workHours&&mins>=60;
    const added=(r.last_added==null)?'':(r.last_added>0?L2(' · أضاف '+znum(r.last_added),' · added '+znum(r.last_added)):L2(' · لا توجد بصمات جديدة',' · nothing new'));
    const head=stale?L2('الماكينة واقفة من ','Sync stopped since ')+hh:L2('آخر سحب: ','Last pull: ')+hh;
    const body=stale?(L2('منذ ','')+ago+added):(ago+added);
    el.innerHTML=zkChip(stale?'#fdecea':'#e8f6ec',stale?'#a11a1a':'#12643a','<b>'+esc(head)+'</b><br><span style="font-size:12px;opacity:.9">'+esc(body)+'</span>');
  }catch(e){}
}
document.addEventListener('ikt:zk',function(){try{zkRefresh()}catch(e){}});
[3,9,20].forEach(function(ms){setTimeout(function(){try{if(IK.token())zkRefresh()}catch(e){}},ms*1000)});
setInterval(function(){try{if(IK.token())zkRefresh()}catch(e){}},60000);
function zkWatch(){clearInterval(zkPoll);let n=0;zkPoll=setInterval(async()=>{n++;await zkRefresh();if(n>18)clearInterval(zkPoll)},10000)}
const zkBtn=document.getElementById('zkPull');
if(zkBtn)zkBtn.addEventListener('click',async()=>{
  try{
    const r=await IK.rpc('att_zk_cmd',{p_token:IK.token(),p_action:'request'});
    if(r&&r.ok){toast(L2('تم إرسال طلب السحب — الكمبيوتر هيسحب فى أقل من دقيقة','Pull requested — the PC will pull within a minute'));zkRefresh();zkWatch()}
    else toast(L2('تعذر إرسال الطلب','Could not send the request'));
  }catch(e){toast(L2('تعذر إرسال الطلب','Could not send the request'))}
});
function zkDl(name,text){try{var b=new Blob([text],{type:'application/octet-stream'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){try{URL.revokeObjectURL(a.href);a.remove()}catch(e){}},3000);return true}catch(e){return false}}
function zkBat(){var L=[];L.push('@echo off');L.push('chcp 65001 >nul');L.push('set PYTHONIOENCODING=utf-8');L.push('setlocal');L.push('cd /d "%~dp0"');L.push('set "PY=C:\\Users\\Dell\\AppData\\Local\\Python\\pythoncore-3.15-64\\python.exe"');L.push('if not exist "%PY%" set "PY=python"');L.push('"%PY%" -c "import pyodbc" 2>nul || "%PY%" -m pip install pyodbc');L.push(':run');L.push('"%PY%" icon_zk_push.py --loop');L.push('echo.');L.push('echo Stopped. Press any key to start again.');L.push('pause >nul');L.push('goto run');return L.join('\r\n')+'\r\n'}
function zkCfgText(){return JSON.stringify({url:'https://fvyslgkikgkuvuqpuuhd.supabase.co',key:'sb_publishable_cLLCxoru5p5DfXjzP6cohQ_qgsnUX2r',token:IK.token(),mdb:'D:\\ZKTeco\\att2000.mdb'},null,2)}
(function(){var m=document.getElementById('zkDlMsg');var say=function(t){if(m)m.textContent=t};var bs=document.getElementById('zkDlScript');if(bs)bs.onclick=async function(){try{var r=await fetch('icon_zk_push.py?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);var t=await r.text();if(!t||t.length<1000)throw new Error('short');var ok=zkDl('icon_zk_push.py',t);say(ok?'اتنزّل icon_zk_push.py':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};var bc=document.getElementById('zkDlCfg');if(bc)bc.onclick=function(){try{if(!IK.token()){say('سجّل الدخول الأول');return}var ok=zkDl('icon_zk_config.json',zkCfgText());say(ok?'اتنزّل icon_zk_config.json':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};var bb=document.getElementById('zkDlBat');if(bb)bb.onclick=function(){try{var ok=zkDl('icon_run.bat',zkBat());say(ok?'اتنزّل icon_run.bat':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};var pb=document.getElementById('zkDlProbe');if(pb)pb.onclick=async function(){try{var r=await fetch('icon_probe.bat?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);var t=await r.text();if(!t||t.length<100)throw new Error('short');var ok=zkDl('icon_probe.bat',t);say(ok?'icon_probe.bat':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};var pd=document.getElementById('zkDlDiag');if(pd)pd.onclick=async function(){try{var r=await fetch('icon_diag.bat?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);var t=await r.text();if(!t||t.length<200)throw new Error('short');var ok=zkDl('icon_diag.bat',t);say(ok?'icon_diag.bat':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};var pp=document.getElementById('zkDlPull');if(pp)pp.onclick=async function(){try{var r=await fetch('icon_pull.bat?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);var t=await r.text();if(!t||t.length<500)throw new Error('short');var ok=zkDl('icon_pull.bat',t);say(ok?'icon_pull.bat':'تعذر التنزيل')}catch(e){say('تعذر التنزيل')}};})();
setTimeout(zkRefresh,1500);
$('#sSave').addEventListener('click',async()=>{
  if(!needDb())return;
  const wk=$$('#sWeek input:checked').map(i=>+i.dataset.wd);
  const cfg={brpunch:{tabuk:!!(($('#sBrTabuk')||{}).checked),riyadh:!!(($('#sBrRiyadh')||{}).checked)},nosau:(($('#sSauX')||{}).checked)!==false,start:$('#sStart').value||DEF.start,end:$('#sEnd').value||DEF.end,grace:Math.max(0,+$('#sGrace').value||0),ot:Math.max(0,+$('#sOt').value||0),fmult:Math.max(1,+$('#sFri').value||2),s2start:$('#sS2Start').value||DEF.s2start,s2end:$('#sS2End').value||DEF.s2end,hrate:Math.max(0,+$('#sRate').value||0),cit:(function(){var e=document.getElementById('sCit');return e?Math.max(0,+e.value||0):S.cfg.cit})(),egSup:(S.cfg&&S.cfg.egSup)||{},weekend:wk,mgr:($('#sMgr').value||'').trim(),cco:($('#sCc').value||'').trim(),st:{start:($('#sStStart').value||'08:00'),end:($('#sStEnd').value||'17:00'),ot:($('#sStOt').value||'17:00'),on:!!(($('#sStOn')||{}).checked)},};
  if(await safe(()=>DB.doc('settings/main').set(cfg)))toast('تم حفظ الإعدادات');
});
function lastWorkday(){let d=TODAY;for(let i=0;i<7;i++){if(S.cfg.weekend.indexOf(parseYmd(d).getDay())<0)return d;d=addDays(d,-1)}return TODAY}

/* ---------- receipts / print / bulk-assign events ---------- */
$('#dReceipt').addEventListener('click',async e=>{
  const b=e.target.closest('[data-rc]');if(!b)return;
  const s=b.dataset.rc,id=recId(S.date,s);
  if(S.receipts[id]){
    if(S.confirm!=='r'+id){S.confirm='r'+id;renderReceipts();setTimeout(()=>{if(S.confirm==='r'+id){S.confirm=null;renderReceipts()}},4000);return}
    S.confirm=null;if(needDb())await safe(()=>DB.collection('receipts').doc(id).delete());return;
  }
  if(!needDb())return;
  let by='';try{if(U)by=(await U.id())||''}catch(err){}
  if(await safe(()=>DB.collection('receipts').doc(id).set({date:S.date,shift:s,by:by,at:new Date().toISOString()})))toast('تم تأكيد الاستلام');
});
/* تقرير المتابعة المطبوع: ملخص مجمّع فقط — بدون أي اسم أو كود شخصي */
function dayPrintBody(rows){
  const inside=rows.filter(r=>r.key!=='future'&&r.key!=='excluded'&&r.key!=='noatt');
  const pres=rows.filter(r=>r.key==='present'),abs=rows.filter(r=>r.key==='absent');
  const exc=rows.filter(r=>r.key==='excluded'),na=rows.filter(r=>r.key==='noatt');
  const st=rows.filter(r=>!r.ext),ex=rows.filter(r=>r.ext);
  const c=costRows(rows);
  const T=c.list.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,a:a.a+o.a}),{n:0,h:0,a:0});
  const noOut=pres.filter(r=>r.noOut).length;
  const kp=(l,v,col)=>'<div class="kpi" style="border-inline-start:4px solid '+col+'"><small>'+l+'</small><b>'+v+'</b></div>';
  const k1o='<div class="kpis" style="grid-template-columns:repeat(7,1fr)">'
    +kp('داخل اليوم',inside.length,'#0b2136')+kp('المسجلون',rows.length,'#566478')
    +kp('حضور',pres.length,'#17803c')+kp('غياب',abs.length,'#c2332b')
    +kp('مستبعدون',exc.length,'#8a4b00')+kp('منهم سعوديون خارج الحساب',exc.filter(r=>!isExcl(r.emp)).length,'#8a4b00')
    +kp('بدون بصمات',na.length,'#7c4ab8')+'</div>';
  const spo='<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:8px 0">'
    +'<div class="card"><h3>المعينون</h3><div style="font-size:15px;margin-top:2px">حاضر <b>'+st.filter(r=>r.key==='present').length+'</b> · غياب <b>'+st.filter(r=>r.key==='absent').length+'</b></div></div>'
    +'<div class="card"><h3>العمالة الخارجية</h3><div style="font-size:15px;margin-top:2px">حاضر <b>'+ex.filter(r=>r.key==='present').length+'</b> · غياب <b>'+ex.filter(r=>r.key==='absent').length+'</b></div></div></div>';
  const _egp=(typeof EGM!=='undefined'&&EGM);
  const _egCost=(function(){var c=0;rows.forEach(function(r){if(r.key!=='present'||r.in==null)return;c+=(+r.emp.drate||0);if(r.out!=null){var nh=(window.__egNm?window.__egNm(r.in,r.out):0)/60;if(nh>0)c+=nh*(+r.emp.nrate||0)}});return c})();
  const k1=_egp?('<div class="kpis" style="grid-template-columns:repeat(4,1fr)">'
    +kp('حضور',pres.length+' / '+inside.length,'#17803c')+kp('غياب',abs.length,'#E8796A')
    +kp('ساعات العمل',hrs(T.h),'#4A7FA3')+kp('تكلفة اليوم ('+CURLBL+')',money(_egCost),'#5B21B6')+'</div>'):k1o;
  const sp=_egp?'':spo;
  const _opn=dayOpenRows(pres);
  const k2o='<div class="kpis" style="grid-template-columns:repeat(3,1fr)">'
    +kp('إجمالي الساعات',_opn?hrs(0):hrs(T.h),'#0c6fb4')+kp('إجمالي التكلفة (ريال)',_opn?money(0):money(T.a),'#d99a1c')+kp('بدون بصمة انصراف',noOut,'#c2332b')+'</div>';
  const k2=_egp?('<div class="kpis" style="grid-template-columns:repeat(3,1fr)">'
    +kp('إجمالي الساعات',_opn?hrs(0):hrs(T.h),'#4A7FA3')+kp('إجمالي التكلفة ('+CURLBL+')',_opn?money(0):money(T.a),'#5B21B6')
    +kp('بدون بصمة انصراف',noOut,'#E8796A')+'</div>'):k2o;
  const dow=parseYmd(S.date).getDay()===5?(S.cfg.fmult||2):1,g={};
  inside.forEach(r=>{
    /* العمالة الخارجية (Outsource / Supplier) تظهر داخل Operations — عرض فقط، البيانات ما اتغيّرتش */
    const k=r.ext?'Operations':(String(r.emp.sector||'').trim()||'بدون قطاع');
    const o=g[k]=g[k]||{k:k,n:0,p:0,a:0,h:0,cost:0,dp:{},en:0,ep:0,eh:0,ecost:0};
    o.n++;
    const hh=r.ext?(r.hours||0):(r.worked||0);
    const pays=r.ext||payOf(r.emp)==='daily';
    const cc=pays?(((r.ext?(r.wh||0):(r.worked||0)*dow)/60)*rateOf(r.emp)):0;
    if(r.key==='present'){o.p++;o.h+=hh;o.cost+=cc;
      if(r.ext){o.ep++;o.eh+=hh;o.ecost+=cc}}
    else if(r.key==='absent')o.a++;
    if(r.ext)o.en++;
    if(!r.ext){const dp=String(r.emp.dept||'').trim();if(dp)o.dp[dp]=1}
  });
  const list=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.h-a.h||b.n-a.n);
  const TT=list.reduce((a,o)=>({n:a.n+o.n,p:a.p+o.p,ab:a.ab+o.a,h:a.h+o.h,c:a.c+o.cost}),{n:0,p:0,ab:0,h:0,c:0});
  let trs=list.map(o=>{
    let sub='';
    if(o.k!=='بدون قطاع')sub+='<tr><td colspan="6" style="font-size:10px;color:#566478;border-top:0;padding-top:0;padding-bottom:1px">عدد الإدارات: '+Object.keys(o.dp).length+'</td></tr>';
    if(o.en)sub+='<tr><td colspan="6" style="font-size:10px;color:#8a4b00;border-top:0;padding-top:0;padding-bottom:3px">عمالة خارجية — Outsource / Supplier · العدد '+o.en+' · الساعات '+hrs(o.eh)+' · التكلفة '+money(o.ecost)+' '+EGCUR+'</td></tr>';
    return '<tr><td>'+esc(o.k)+'</td><td>'+o.n+'</td><td>'+o.p+'</td><td>'+o.a+'</td><td>'+hrs(o.h)+'</td><td>'+money(o.cost)+'</td></tr>'+sub;
  }).join('');
  trs+='<tr style="font-weight:700;background:#eef3f9"><td>الإجمالي</td><td>'+TT.n+'</td><td>'+TT.p+'</td><td>'+TT.ab+'</td><td>'+hrs(TT.h)+'</td><td>'+money(TT.c)+'</td></tr>';
  const ccss='<style>.kpis{margin:4px 0!important;gap:6px!important}.kpi{padding:4px 8px!important}.kpi small{font-size:10.5px!important}.kpi b{font-size:16px!important}h2{font-size:13px!important;margin:8px 0 3px!important}table{margin:4px 0 8px!important}th,td{padding:3px 5px!important;font-size:11.5px!important}.sig{margin-top:12px!important}</style>';
  return ccss+k1+sp+k2+'<h2>مجمّع حسب القطاع</h2><table><thead><tr><th>القطاع</th><th>عدد العاملين</th><th>الحضور</th><th>الغياب</th><th>الساعات</th><th>التكلفة ('+EGCUR+')</th></tr></thead><tbody>'+trs+'</tbody></table>'
    +'<p style="font-size:10px;margin:3px 0 0">العمالة الخارجية (Outsource / Supplier) مجمّعة تحت Operations — عرض في الورق فقط، بيانات القطاع في البرنامج ما اتغيّرتش.</p>'
    +'<p style="font-size:10.5px;margin-top:2px">التكلفة = الساعات المحتسبة × سعر الساعة (الجمعة بالمضاعف). المعيّن بدون راتب محسوب.</p>';
}
/* ===== تقرير المتابعة اليومي — نسختان للطباعة: A تنفيذية / B فيها رسم ===== */
function dayVariant(){try{return (new URLSearchParams(location.search).get('pv')||'b').toLowerCase()==='a'?'a':'b'}catch(e){return 'b'}}
function dayAgg(rows){
  const inside=rows.filter(r=>r.key!=='future'&&r.key!=='excluded'&&r.key!=='noatt');
  const pres=rows.filter(r=>r.key==='present'),abs=rows.filter(r=>r.key==='absent');
  const exc=rows.filter(r=>r.key==='excluded'),na=rows.filter(r=>r.key==='noatt');
  const st=rows.filter(r=>!r.ext),ex=rows.filter(r=>r.ext);
  const c=costRows(rows);
  const T=c.list.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,a:a.a+o.a}),{n:0,h:0,a:0});
  const noOut=pres.filter(r=>r.noOut).length;
  const dow=parseYmd(S.date).getDay()===5?(S.cfg.fmult||2):1,g={};
  inside.forEach(r=>{
    /* العمالة الخارجية (Outsource / Supplier) تظهر داخل Operations — عرض فقط، البيانات ما اتغيّرتش */
    const k=r.ext?'Operations':(String(r.emp.sector||'').trim()||'بدون قطاع');
    const o=g[k]=g[k]||{k:k,n:0,p:0,a:0,h:0,cost:0,dp:{},en:0,ep:0,eh:0,ecost:0};
    o.n++;
    const hh=r.ext?(r.hours||0):(r.worked||0);
    const pays=r.ext||payOf(r.emp)==='daily';
    const cc=pays?(((r.ext?(r.wh||0):(r.worked||0)*dow)/60)*rateOf(r.emp)):0;
    if(r.key==='present'){o.p++;o.h+=hh;o.cost+=cc;if(r.ext){o.ep++;o.eh+=hh;o.ecost+=cc}}
    else if(r.key==='absent')o.a++;
    if(r.ext)o.en++;
    if(!r.ext){const dp=String(r.emp.dept||'').trim();if(dp)o.dp[dp]=1}
  });
  const list=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.h-a.h||b.n-a.n);
  const TT=list.reduce((a,o)=>({n:a.n+o.n,p:a.p+o.p,ab:a.ab+o.a,h:a.h+o.h,c:a.c+o.cost}),{n:0,p:0,ab:0,h:0,c:0});
  const oth={};inside.forEach(r=>{if(r.key!=='present'&&r.key!=='absent')oth[r.key]=(oth[r.key]||0)+1});
  return {inside:inside,pres:pres,abs:abs,exc:exc,na:na,st:st,ex:ex,T:T,noOut:noOut,list:list,TT:TT,evs:inside.length-pres.length-abs.length,oth:oth,opn:dayOpenRows(pres)};
}
function egcss(x){
  if(typeof EGM==='undefined'||!EGM)return x;
  return x.replace(/#0b2136/g,'#5b21b6').replace(/#eef3f9/g,'#f1edfa').replace(/#efe9da/g,'#f1edfa')
    .replace(/#d62b34/g,'#e8796a').replace(/#cfe0f0/g,'#e3d9fb').replace(/#f4f7fb/g,'#f8f5fe')
    .replace(/#0f5fa8/g,'#4a7fa3');
}
const DAY_CSS='@page{size:A4 landscape;margin:10mm}'
 +'*{box-sizing:border-box}'
 +'body{margin:0;color:#0f1c2b;font-family:Tahoma,"Segoe UI",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
 +'.hd{display:flex;align-items:center;gap:16px;background:#0b2136;color:#fff;padding:14px 18px;border-radius:8px}'
 +'.hd .lgo{background:#fff;border-radius:6px;padding:4px 8px;display:flex;align-items:center}'
 +'.hd .lgo img{height:44px;display:block}'
 +'.hd h1{margin:0;font-size:21px;font-weight:700}'
 +'.hd p{margin:4px 0 0;font-size:12.5px;color:#cfe0f0}'
 +'.k4{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:18px 0 10px}'
 +'.kpi{background:#f4f7fb;border-radius:8px;padding:15px 18px;text-align:right}'
 +'.kpi small{display:block;color:#7b8794;font-size:12px;margin-bottom:6px}'
 +'.kpi b{font-size:33px;line-height:1.05;color:#0b2136;font-weight:700}'
 +'.k4.sm{gap:12px;margin:12px 0 8px}'
 +'.k4.sm .kpi{padding:11px 16px}'
 +'.k4.sm .kpi b{font-size:24px}'
 +'.k4.sm .kpi small{font-size:10.5px;margin-bottom:3px}'
 +'.mini{margin:0 0 6px;color:#566478;font-size:11.5px}'
 +'.mini b{color:#0f1c2b;font-weight:700}'
 +'.mini2{margin:0 0 14px;color:#566478;font-size:11.5px}'
 +'.mini2 b{color:#0b2136;font-weight:700}'
 +'h2{font-size:14px;color:#0b2136;margin:14px 0 6px;font-weight:700}'
 +'table{width:100%;border-collapse:collapse;margin:0}'
 +'th{background:#eef3f9;color:#0b2136;font-size:12px;font-weight:700;padding:9px 12px;text-align:right;border:0}'
 +'td{padding:8px 12px;font-size:12.5px;text-align:right;border:0}'
 +'tr.alt td{background:#f8fafc}'
 +'tr.sub td{font-size:10.5px;color:#8a4b00;padding:2px 12px 7px;background:transparent}'
 +'tr.sub.dp td{color:#6b7787}'
 +'tr.tot td{background:#eef1f5;font-weight:700;font-size:13px}'
 +'.hb{white-space:nowrap}'
 +'.hbb{display:inline-block;width:70px;height:8px;background:#e3e9f1;border-radius:4px;vertical-align:middle;overflow:hidden}'
 +'.hbb i{display:block;height:100%;background:#0b2136;border-radius:4px}'
 +'.hb em{font-style:normal;font-size:10.5px;color:#566478;margin-inline-start:6px}'
 +'.bar{display:flex;height:26px;border-radius:6px;overflow:hidden;margin:14px 0 8px;background:#eef1f5}'
 +'.bar div{height:100%}'
 +'.lgn{display:flex;flex-wrap:wrap;gap:18px;font-size:11.5px;color:#566478;margin:0 0 8px}'
 +'.lgn i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-inline-end:5px}'
 +'p.fn{font-size:10px;color:#566478;margin:6px 0 0}'
 +'.sig{display:flex;gap:60px;margin-top:44px}'
 +'.sig div{flex:1;border-top:1px solid #cbd5e1;padding-top:6px;text-align:center;color:#566478;font-size:11px}';
function daySectorRows(a,withBar){
  let i=0;
  const cs=withBar?7:6;
  return a.list.map(o=>{
    const alt=(i++%2)?' class="alt"':'';
    const pct=a.TT.h?Math.round(o.h/a.TT.h*1000)/10:0;
    let r='<tr'+alt+'><td>'+esc(o.k)+'</td><td>'+o.n+'</td><td>'+o.p+'</td><td>'+o.a+'</td><td>'+hrs(o.h)+'</td><td>'+money(o.cost)+'</td>'
      +(withBar?'<td class="hb"><span class="hbb"><i style="width:'+pct+'%"></i></span><em>'+pct+'%</em></td>':'')+'</tr>';
    if(o.k!=='بدون قطاع')r+='<tr class="sub dp"><td colspan="'+cs+'">عدد الإدارات: '+Object.keys(o.dp).length+'</td></tr>';
    if(o.en)r+='<tr class="sub"><td colspan="'+cs+'">عمالة خارجية — Outsource / Supplier · العدد '+o.en+' · الساعات '+hrs(o.eh)+' · التكلفة '+money(o.ecost)+' '+EGCUR+'</td></tr>';
    return r;
  }).join('');
}
function dayPrintDoc(sub,rows){
  const a=dayAgg(rows),v=dayVariant();
  const lg=document.querySelector('#brandLogos img.on')||$('.logo'),logo=lg?lg.src:'';
  const hrsTxt=a.opn?hrs(0):hrs(a.T.h);
  const _egCostRows=(function(){var c=0;(rows||[]).forEach(function(r){if(r.key!=='present'||r.in==null)return;c+=(+r.emp.drate||0);if(r.out!=null){var nh=(window.__egNm?window.__egNm(r.in,r.out):0)/60;if(nh>0)c+=nh*(+r.emp.nrate||0)}});return c})();
  const costTxt=(typeof EGM!=='undefined'&&EGM)?money(_egCostRows):(a.opn?money(0):money(a.T.a));
  const kpi=(l,val)=>'<div class="kpi"><small>'+l+'</small><b>'+val+'</b></div>';
  const _egp2=(typeof EGM!=='undefined'&&EGM);
  const k4o='<div class="k4'+(v==='b'?' sm':'')+'">'+kpi('داخل اليوم',a.inside.length)+kpi('حضور',a.pres.length)+kpi('غياب',a.abs.length)+kpi('إجمالي التكلفة (ريال)',costTxt)+'</div>';
  const k4=_egp2?('<div class="k4'+(v==='b'?' sm':'')+'">'+kpi('حضور',a.pres.length+' / '+a.inside.length)+kpi('غياب',a.abs.length)+kpi('ساعات العمل',hrsTxt)+kpi('تكلفة اليوم ('+CURLBL+')',costTxt)+'</div>'):k4o;
  const stP=a.st.filter(r=>r.key==='present').length,stA=a.st.filter(r=>r.key==='absent').length;
  const exP=a.ex.filter(r=>r.key==='present').length,exA=a.ex.filter(r=>r.key==='absent').length;
  const mini2o='<p class="mini2">إجمالي الساعات <b>'+hrsTxt+'</b> · المعينون حاضر <b>'+stP+'</b> · غياب <b>'+stA+'</b> — العمالة الخارجية حاضر <b>'+exP+'</b> · غياب <b>'+exA+'</b></p>';
  const mini2=_egp2?'':mini2o;
  const nExcExcl=a.exc.filter(r=>isExcl(r.emp)).length,nExcSau=a.exc.filter(r=>!isExcl(r.emp)).length;
  let body;
  if(v==='a'){
    body=k4
      +(_egp2?('<p class="mini">بدون بصمات <b>'+a.na.length+'</b> · بدون بصمة انصراف <b>'+a.noOut+'</b></p>'):('<p class="mini">مستبعدون <b>'+(nExcExcl+nExcSau)+'</b> · منهم سعوديون خارج الحساب <b>'+nExcSau+'</b> · بدون بصمات <b>'+a.na.length+'</b> · بدون بصمة انصراف <b>'+a.noOut+'</b></p>'))
      +mini2
      +'<h2>مجمّع حسب القطاع</h2><table><thead><tr><th>القطاع</th><th>عدد العاملين</th><th>الحضور</th><th>الغياب</th><th>الساعات</th><th>التكلفة ('+EGCUR+')</th></tr></thead><tbody>'
      +daySectorRows(a,false)
      +'<tr class="tot"><td>الإجمالي</td><td>'+a.TT.n+'</td><td>'+a.TT.p+'</td><td>'+a.TT.ab+'</td><td>'+hrs(a.TT.h)+'</td><td>'+money(a.TT.c)+'</td></tr></tbody></table>';
  }else{
    const seg=[['حضور',a.pres.length,'#17803c'],['غياب',a.abs.length,(_egp2?'#E8796A':'#c2332b')]].concat(_egp2?[]:[['مستبعدون',a.exc.length,'#8a94a6']]).concat([['بدون بصمات',a.na.length,(_egp2?'#4A7FA3':'#8a4b00')]]);
    const OTHL={mission:'مأمورية',leave:'إجازة',sick:'مرضي',travel:'سفر',holiday:'عطلة'};
    const othTxt=Object.keys(a.oth||{}).map(k=>(OTHL[k]||k)+' '+a.oth[k]).join(' · ');
    if(a.evs>0)seg.push([othTxt?'أخرى ('+othTxt+')':'أخرى',a.evs,'#d7dee8']);
    const tot=seg.reduce((s,x)=>s+x[1],0)||1;
    const bar='<div class="bar">'+seg.map(x=>'<div style="width:'+(x[1]/tot*100).toFixed(2)+'%;background:'+x[2]+'"></div>').join('')+'</div>';
    const lgn='<div class="lgn">'+seg.map(x=>'<span><i style="background:'+x[2]+'"></i>'+x[0]+' <b>'+x[1]+'</b></span>').join('')+'</div>';
    body=k4+bar+lgn
      +(_egp2?('<p class="mini">بدون بصمة انصراف <b>'+a.noOut+'</b> · المسجلون <b>'+rows.length+'</b></p>'):('<p class="mini">مستبعدون <b>'+(nExcExcl+nExcSau)+'</b> · منهم سعوديون خارج الحساب <b>'+nExcSau+'</b> · بدون بصمة انصراف <b>'+a.noOut+'</b> · المسجلون <b>'+rows.length+'</b></p>'))
      +mini2
      +'<h2>مجمّع حسب القطاع · نسبة الساعات</h2><table><thead><tr><th>القطاع</th><th>عدد العاملين</th><th>الحضور</th><th>الغياب</th><th>الساعات</th><th>التكلفة ('+EGCUR+')</th><th>نسبة الساعات</th></tr></thead><tbody>'
      +daySectorRows(a,true)
      +'<tr class="tot"><td>الإجمالي</td><td>'+a.TT.n+'</td><td>'+a.TT.p+'</td><td>'+a.TT.ab+'</td><td>'+hrs(a.TT.h)+'</td><td>'+money(a.TT.c)+'</td><td class="hb">100%</td></tr></tbody></table>';
  }
  const VCSS=v==='b'?'<style>.k4{margin:10px 0 6px}.bar{margin:10px 0 6px}.lgn{margin-bottom:5px}td{padding:7px 12px}tr.sub td{padding:2px 12px 6px}h2{margin:12px 0 5px}.sig{margin-top:26px}.mini2{margin:0 0 10px}</style>':'';
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير المتابعة اليومي</title><style>'+egcss(DAY_CSS)+'</style>'+VCSS+'</head><body>'
    +'<div class="hd"><div class="lgo">'+(logo?'<img src="'+logo+'" alt="ICON">':'<b>ICON</b>')+'</div><div><h1>تقرير المتابعة اليومي</h1><p>'+esc(sub)+'</p></div></div>'
    +body
    +'<p class="fn">العمالة الخارجية (Outsource / Supplier) مجمّعة تحت Operations — عرض في الورق فقط، بيانات القطاع في البرنامج ما اتغيّرتش.</p>'
    +'<p class="fn">التكلفة = الساعات المحتسبة × سعر الساعة (الجمعة بالمضاعف). المعيّن بدون راتب محسوب.</p>'
    +'<div class="sig"><div>المسؤول عن الحضور</div><div>مدير الموارد البشرية</div></div>'
    +'</body></html>';
}
function dayOutDoc(doc){
  if(outMode==='html')saveHtml('attendance-'+S.date+'.html',doc);else sendPdf(doc,'attendance-'+S.date+'.pdf',outMode==='wa');
}

$('#dPrint').addEventListener('click',()=>{
  PRINT_NONAME=noNamesOn();setTimeout(()=>{PRINT_NONAME=false},0);
  const rows=dailyRows(true);
  const sh=$('#dShift').value,py=$('#dPay').value;
  const sub=longDate(S.date)+(sh?' · '+SHIFT_L[sh]:'')+(py?' · '+(PAY_L[py]||'غير محدد'):'');
  dayOutDoc(dayPrintDoc(sub,rows));
});
['change','input'].forEach(ev=>['#mShift','#mPay','#mSup','#mProj','#mFrom','#mTo'].forEach(q=>$(q).addEventListener(ev,renderMonthly)));
$('#mPdf').addEventListener('click',()=>{outMode='pdf';$('#mPrint').click();outMode='html'});
$('#mCopy').addEventListener('click',()=>copyText(monthlySummaryText()));
function monthShareText(){
  const m=$('#mMonth').value,st=monthStats(m,mFilt(),mRng());
  const k=$('#mKind'),lab=k&&k.selectedOptions&&k.selectedOptions[0]?k.selectedOptions[0].textContent:'';
  const h=st.reduce((a,t)=>a+t.tot,0),a=st.reduce((a,t)=>a+t.amt,0);
  const head='تقرير الحضور الشهري - '+m+rngTxt()+(g31Kind()!=='all'?' · الفئة: '+g31Lbl():'');
  return [head,'الفئة: '+lab,'إجمالي العمال: '+hcN(st),'إجمالي الساعات: '+hrs(h),'إجمالي التكلفة: '+money(a)+' '+CURLBL+''].join('\n');
}
const AR_MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function execSummaryHtml(m,st,rng,kl0){
  const lg=document.querySelector('#brandLogos img.on')||$('.logo'),logo=lg?lg.src:'';
  const yy=m.slice(0,4),mn=AR_MON[+m.slice(5,7)-1]||m;
  const k=$('#mKind'),kl=kl0!==undefined?kl0:(k&&k.selectedOptions&&k.selectedOptions[0]?k.selectedOptions[0].textContent:'');
  const rt0=(rng&&(rng[0]>1||rng[1]<31))?' · من يوم '+rng[0]+' إلى '+rng[1]:'';
  const sum=f=>st.reduce((a,t)=>a+f(t),0);
  const n=hcN(st),hours=sum(t=>t.tot),cost=sum(t=>t.amt);
  const days=monthDays(m).filter(d=>!rng||(+d.slice(8)>=rng[0]&&+d.slice(8)<=rng[1]));
  const cnt=days.map(d=>st.reduce((a,t)=>a+((t.dm[+d.slice(8)-1]||{}).k==='present'?1:0),0));
  const worked=cnt.filter(c=>c>0).length;
  const wk=(S.cfg.weekend||[5]);
  const mx=Math.max.apply(null,cnt.concat([1])),avg=worked?Math.round(cnt.reduce((a,c)=>a+c,0)/worked):0,pk=cnt.indexOf(Math.max.apply(null,cnt));
  const pr=sum(t=>t.present),ab=sum(t=>t.absent),rate=(pr+ab)?Math.round(pr/(pr+ab)*1000)/10:0;
  const job={};st.forEach(t=>{const key=profOf(t.emp)||'غير محدد',o=job[key]=job[key]||{c:0,h:0,n:0};o.c+=t.amt;o.h+=t.tot;o.n++});
  let jk=Object.keys(job).filter(x=>job[x].c>0).sort((a,b)=>job[b].c-job[a].c);
  const top=jk,rest=[];
  const rows=top.map(x=>({k:x,c:job[x].c,n:job[x].n}));
  if(rest.length)rows.push({k:'مهن أخرى ('+rest.length+')',c:rest.reduce((a,x)=>a+job[x].c,0),n:rest.reduce((a,x)=>a+job[x].n,0)});
  const cmax=Math.max.apply(null,rows.map(r=>r.c).concat([1]));
  const perm=st.filter(t=>t.emp.kind!=='ext'&&!isExcl(t.emp)),dly=st.filter(t=>t.emp.kind==='ext'&&!isExcl(t.emp));
  const pH=perm.reduce((a,t)=>a+t.tot,0),dH=dly.reduce((a,t)=>a+t.tot,0),dC=dly.reduce((a,t)=>a+t.amt,0),pC=perm.reduce((a,t)=>a+t.amt,0);
  const co={};st.filter(t=>t.emp.kind==='ext'&&!isExcl(t.emp)).forEach(t=>{const key=(t.emp.sup||'').trim()||'بدون شركة',o=co[key]=co[key]||{n:0,h:0,c:0};o.n++;o.h+=t.tot;o.c+=t.amt});
  const cok=Object.keys(co).sort((a,b)=>co[b].c-co[a].c||co[b].n-co[a].n),cmx=Math.max.apply(null,cok.map(x=>co[x].c).concat([1]));
  const _EG=(typeof EGM!=='undefined'&&EGM);const NV=_EG?'#5B21B6':'#0b2136',BL=_EG?'#8B5CF6':'#0f5fa8',RD='#d62b34',GR='#566478',LG=_EG?'#F1EDFA':'#efe9da';
  const card=(l,v,u)=>'<div style="flex:1;background:#fff;border:1px solid #d5deea;border-top:4px solid '+RD+';border-radius:8px;padding:16px 8px;text-align:center"><div style="font-size:13px;color:'+GR+'">'+l+'</div><div style="font-size:28px;font-weight:700;color:'+NV+';margin-top:4px;direction:ltr">'+v+'</div><div style="font-size:11px;color:'+GR+';height:14px">'+(u||'')+'</div></div>';
  const box=(t,b,sty)=>'<div style="background:#fff;border:1px solid #d5deea;border-radius:8px;padding:12px 16px;'+(sty||'')+'"><div style="font-size:14px;font-weight:700;color:'+NV+';margin-bottom:10px">'+t+'</div>'+b+'</div>';
  const tradeBars=rows.length?rows.map(r=>'<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><div style="width:170px;font-size:11.5px;color:#0f1c2b;text-align:right">'+esc(r.k)+'</div><div style="flex:1;background:'+LG+';height:16px;border-radius:3px;direction:ltr"><div style="width:'+Math.max(2,Math.round(r.c/cmax*100))+'%;height:16px;background:'+BL+';border-radius:3px"></div></div><div style="width:92px;font-size:12.5px;font-weight:700;color:'+NV+';text-align:left;direction:ltr">'+money(r.c)+'</div></div>').join(''):'<div style="color:'+GR+';font-size:12px">لا توجد تكلفة للفترة.</div>';
  const colH=108;
  const cols='<div style="display:flex;align-items:flex-end;gap:3px;height:'+(colH+14)+'px;border-bottom:1px solid #94a3b8;direction:ltr">'+cnt.map((c,i)=>{const wd=wk.indexOf(parseYmd(days[i]).getDay())>=0;return '<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:'+(colH+14)+'px"><div style="font-size:7.5px;color:'+GR+';line-height:10px">'+(c||'')+'</div><div style="width:100%;background:'+(wd?'#c3ccd8':BL)+';height:'+(c?Math.max(2,Math.round(c/mx*colH)):1)+'px;border-radius:2px 2px 0 0"></div></div>'}).join('')+'</div><div style="display:flex;gap:3px;direction:ltr;font-size:7.5px;color:'+GR+';margin-top:2px">'+days.map(d=>'<div style="flex:1;text-align:center">'+(+d.slice(8))+'</div>').join('')+'</div>';
  const tot=pH+dH||1,ang=dH/tot*2*Math.PI,R=62,C=2*Math.PI*R;
  const donut='<svg width="160" height="160" viewBox="0 0 160 160"><circle cx="80" cy="80" r="'+R+'" fill="none" stroke="'+NV+'" stroke-width="26"/><circle cx="80" cy="80" r="'+R+'" fill="none" stroke="'+BL+'" stroke-width="26" stroke-dasharray="'+(C*dH/tot).toFixed(2)+' '+C.toFixed(2)+'" transform="rotate(-90 80 80)"/></svg>';
  const lgd=(c,l,a,b,d,pc)=>'<div style="margin:4px 0"><div style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:#0f1c2b"><span style="display:inline-block;width:11px;height:11px;border-radius:2px;background:'+c+'"></span>'+l+'</div><div style="font-size:11px;color:'+GR+';margin-right:17px;line-height:1.55">'+a+' عامل · '+b+' ساعة'+(d?' · '+d+' ريال':'')+' · '+p1(pc)+'%'+'</div></div>';
  const split='<div style="display:flex;align-items:center;gap:12px;justify-content:center"><div style="direction:ltr">'+donut+'</div><div>'+lgd(BL,'عمالة يومية',dly.length,hrs(dH),money(dC),Math.round(dH/tot*1000)/10)+lgd(NV,'المعينون',perm.length,hrs(pH),pC?money(pC):'',Math.round(pH/tot*1000)/10)+'<div style="font-size:10px;color:'+GR+';margin-top:4px">النسبة حسب ساعات العمل</div></div></div>';
  const cr=(a,b,c,d,e,sty)=>'<div style="display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid #e3e9f1;'+(sty||'')+'"><div style="width:150px;font-size:13px">'+a+'</div><div style="width:70px;text-align:center;font-size:13px">'+b+'</div><div style="width:90px;text-align:center;font-size:13px;direction:ltr">'+c+'</div><div style="width:105px;text-align:left;font-size:13px;font-weight:700;direction:ltr">'+d+'</div><div style="flex:1;direction:ltr">'+e+'</div></div>';
  const coTbl=cr('الشركة','العمالة','الساعات','التكلفة ريال','','font-size:12px;color:'+GR+';font-weight:700;border-bottom:2px solid '+NV)+cok.map(x=>cr(esc(x),co[x].n,hrs(co[x].h),money(co[x].c),'<div style="height:14px;background:'+LG+';border-radius:3px"><div style="width:'+Math.max(2,Math.round(co[x].c/cmx*100))+'%;height:14px;background:'+BL+';border-radius:3px"></div></div>')).join('')+cr('الإجمالي',cok.reduce((a,x)=>a+co[x].n,0),hrs(cok.reduce((a,x)=>a+co[x].h,0)),money(cok.reduce((a,x)=>a+co[x].c,0)),'','font-weight:700;color:'+NV+';border-bottom:0;border-top:2px solid '+NV);
  const miss=days.filter((d,i)=>cnt[i]===0&&wk.indexOf(parseYmd(d).getDay())<0).map(d=>(+d.slice(8))+' '+mn);
  const partial=m===TODAY.slice(0,7);
  const notes=[];
  if(partial)notes.push('الشهر غير مكتمل، الأرقام حتى '+dmy(TODAY)+'.');
  if(miss.length)notes.push('ملاحظة بيانات: لا توجد بصمات مسجلة في '+(miss.length>1?'الأيام':'اليوم')+' '+miss.join('، ')+'، ولذلك لا تظهر في الأرقام.');
  const body='<div style="box-sizing:border-box;font-family:Arial,Tahoma,sans-serif;color:#0f1c2b;direction:rtl;background:#fff">'
   +'<div style="background:'+NV+';color:#fff;padding:16px 22px;display:flex;align-items:center;gap:16px;border-bottom:5px solid '+RD+'">'+(logo?'<img src="'+logo+'" style="height:58px;background:#fff;border-radius:6px;padding:4px" alt="">':'')+'<div style="flex:1"><div style="font-size:24px;font-weight:700;letter-spacing:0">ICON KSA</div><div style="font-size:14px;opacity:.9;margin-top:2px">الملخص الشهري للحضور والعمالة</div></div><div style="text-align:left;direction:rtl"><div style="font-size:22px;font-weight:700">'+mn+' '+yy+'</div><div style="font-size:11px;opacity:.85;margin-top:2px">'+esc(kl)+rt0+' · صدر '+dmy(TODAY)+'</div></div></div>'
   +'<div style="padding:16px 22px 12px">'
   +'<div style="display:flex;gap:10px;margin-bottom:12px">'+card('إجمالي العمالة',n,'عامل')+card('ساعات العمل',hrs(hours),'ساعة:دقيقة')+card('إجمالي التكلفة',money(cost),''+CURLBL+'')+card('متوسط التكلفة للعامل',n?money(cost/n):'0.00',''+CURLBL+'')+'</div>'
   +box('العمالة الخارجية حسب شركة التوريد',coTbl,'margin-bottom:14px')
   +box('التكلفة حسب المهنة ('+CURLBL+')',tradeBars,'margin-bottom:14px')
   +box('عدد الحضور يومياً خلال الشهر','<div style="font-size:11px;color:'+GR+';margin:-4px 0 6px">المتوسط '+avg+' يومياً · الأعلى '+mx+(cnt[pk]?' يوم '+(+days[pk].slice(8)):'')+'</div>'+cols,'margin-bottom:12px')
   +(perm.length?box('العمالة الخارجية مقابل المعينين',split,'margin-bottom:8px'):'')
   +'<div style="font-size:9.5px;color:'+GR+';margin-top:6px;line-height:1.6">التكلفة للعمالة الخارجية فقط (الساعات المحتسبة × سعر الساعة، الجمعة بالمضاعف). الأعمدة الرمادية عطلة أسبوعية.'+notes.map(x=>'<br>'+esc(x)).join('')+'</div>'
   +'<div style="display:flex;justify-content:space-between;border-top:2px solid '+RD+';margin-top:10px;padding-top:6px;font-size:10px;color:'+GR+'"><span>إعداد: الموارد البشرية</span><span>ICON KSA</span></div></div></div>';
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>الملخص الشهري</title><style>body{margin:0;background:#fff}</style></head><body>'+body+'</body></html>';
}
$('#mPrint').addEventListener('click',()=>{
  PRINT_NONAME=noNamesOn();setTimeout(()=>{PRINT_NONAME=false},0);
  const m=$('#mMonth').value,st=egMSt(true);
  const sh=$('#mShift').value,py=$('#mPay').value;
  const sub='شهر '+(['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][+m.slice(5,7)-1]||m)+' '+m.slice(0,4)+rngTxt()+($('#mSup').value?' · المقاول: '+$('#mSup').value:'')+(sh?' · '+SHIFT_L[sh]:'')+(py?' · '+(PAY_L[py]||'غير محدد'):'')+(g31Kind()!=='all'?' · الفئة: '+g31Lbl():'');
  const t1=tbl(['م','الموظف','تابع','الوظيفة / المهنة','الكود','استبعاد من','الوردية','النظام','حضور','غياب','إجازة','مرضي','مأمورية','سفر','مرات التأخير','دقائق التأخير','ساعات الإضافي','ساعات العمل'],st.map((t,i)=>[i+1,hideId()?'—':t.emp.name,entName(t.emp),profOf(t.emp)||'—',hideId()?'—':t.emp.code,isExcl(t.emp)?dmy(t.emp.excl):'—',shiftOf(t.emp)==='2'?'الثانية':'الأولى',payLabel(t.emp),t.present,t.absent,t.leave||0,t.sick||0,t.mission||0,t.travel||0,t.lateN,t.lateM,t.ext?'—':hrs(t.ot),hrs(t.worked)]));
  monthOut(m,sub,st,'');
});
$('#eQ').addEventListener('input',()=>{S.empPage=0;renderEmps()});
(function(){const b=$('#eExpBtn');if(!b)return;b.addEventListener('click',()=>{const t=$('#eTbl');if(!t)return;const off=t.classList.toggle('noexp');b.setAttribute('aria-pressed',String(!off))})})();
$('#eBody').addEventListener('change',e=>{const c=e.target.closest('[data-sel]');if(!c)return;if(c.checked)S.sel.add(c.dataset.sel);else S.sel.delete(c.dataset.sel);updateSelInfo()});
document.addEventListener('click',e=>{
  const sp=e.target.closest('#eTabSup');
  if(sp){S.empSup=!S.empSup;S.empPage=0;renderEmps();return}
  const og=e.target.closest('#eTabOrg');
  if(og){const bx=$('#orgBox');if(bx){const sh=bx.hidden;bx.hidden=!sh;og.className='btn sm'+(sh?' primary':'');if(sh)renderOrg()}return}
  const a=e.target.closest('#eTabAct'),x=e.target.closest('#eTabExcl');
  if(!a&&!x)return;
  const t=a?'act':'excl';
  if(S.empTab===t)return;
  S.empTab=t;S.empPage=0;S.sel.clear();renderEmps();
});
$('#eRestoreSel').addEventListener('click',async()=>{
  const ids=Array.from(S.sel);if(!ids.length){toast('حدد الموظفين أولاً');return}
  if(!needDb())return;
  if(!confirm('إرجاع '+ids.length+' موظف إلى قائمة الموظفين؟'))return;
  let n=0;
  for(const id of ids){
    const e=S.emps.find(x=>x.id===id);
    if(!e||!isExcl(e))continue;
    if(await safe(()=>DB.collection('employees').doc(id).update({excl:'',exclReason:''})))n++;
  }
  S.sel.clear();renderEmps();toast('تم إرجاع '+n+' موظف');
});
$('#eAll').addEventListener('change',e=>{empPageRows(empList()).rows.forEach(x=>{if(e.target.checked)S.sel.add(x.id);else S.sel.delete(x.id)});renderEmps()});
document.addEventListener('click',e=>{
  if(e.target.closest('#eNext')){S.empPage=(S.empPage||0)+1;renderEmps();return}
  if(e.target.closest('#ePrev')){S.empPage=Math.max(0,(S.empPage||0)-1);renderEmps();return}
});
function eSelFiltered(){
  var l=empList().filter(function(e){return e.kind==='ext'&&!pjNow(e)});
  return l;
}
$('#eSelAllF').addEventListener('click',function(){
  var l=eSelFiltered();if(!l.length){toast('لا توجد عمالة خارجية في الفلترة الحالية');return}
  l.forEach(function(e){S.sel.add(e.id)});renderEmps();
  toast('اتحدد '+l.length+' عامل خارجي من المعروض');
});
$('#eSelNone').addEventListener('click',function(){S.sel.clear();renderEmps()});
$('#eBulkApply').addEventListener('click',async()=>{
  const sh=$('#eBShift').value,py=$('#eBPay').value,rt=$('#eBRate').value,trd=$('#eBTrade').value,prj=$('#eBProj').value.trim();
  if(!S.sel.size){toast('حدد الموظفين أولاً');return}
  if(!sh&&!py&&rt===''&&!trd&&!prj){toast('اختر الوردية أو نظام الحساب أو المشروع أو أدخل سعر الساعة');return}
  if(rt!==''&&!(+rt>=0)){toast('سعر الساعة غير صحيح');return}
  const bdEl=$('#eBProjDate');
  if(typeof isAdmin==='function'&&!isAdmin()){toast(L2('تعيين المشروع للمدير فقط','Only an admin can assign projects'));return}
  if(prj&&(!bdEl||!bdEl.value)){toast(L2('حدد تاريخ النقل قبل تعيين المشروع','Pick the move date before setting the project'));if(bdEl)bdEl.focus();return}
  if(!needDb())return;
  if(prj){
    const _to=(prj==='__none'?'':prj);
    const _ids=Array.from(S.sel).map(id=>S.emps.find(x=>x.id===id)).filter(Boolean);
    const _st=_ids.filter(x=>x.kind!=='ext');
    const _ct=_ids.filter(x=>pjContested(x,bdEl.value));
    const _chg=_ids.filter(x=>_to!==pjVal(x)&&!pjContested(x,bdEl.value));
    const _msg='سيُعيَّن مشروع «'+(_to||'بدون مشروع')+'» على '+_chg.length+' عامل بتاريخ '+dmyW(bdEl.value)+'.\n'
      +(_to?'يُسجَّل النقل بتاريخه: أي يوم قبل هذا التاريخ يبقى على مشروعه الحالي.\n':'إزالة المشروع تسري على السجل كله (لا توجد إزالة بتاريخ).\n')
      +(_ct.length?('فيه '+_ct.length+' يوجد نقل سارٍ لهؤلاء العمال في هذا التاريخ — سيُستثنون ويحتاجون مراجعة: '+_ct.slice(0,8).map(x=>x.code).join('، ')+(_ct.length>8?'…':'')+'\n'):'')
      +(_st.length?('منهم '+_st.length+' معين اخترتهم بنفسك: '+_st.slice(0,6).map(x=>x.code).join('، ')+( _st.length>6?'…':'')+'\n'):'')
      +'تأكيد التعيين؟';
    if(!confirm(_msg))return;
  }
  if(prj){
    const to0=(prj==='__none'?'':prj);
    const risers=Array.from(S.sel).map(id=>S.emps.find(x=>x.id===id)).filter(x=>x&&to0&&to0!==pjVal(x));
    const hits=risers.map(()=>pjInvRisk(bdEl.value)).filter(Boolean);
    const bKey=hits.length?('bulk|'+bdEl.value+'|'+prj+'|'+risers.map(x=>x.code).join(',')):'';
    if(bKey&&PJARM2!==bKey){PJARM2=bKey;const bt=$('#eBulkApply');if(bt)bt.textContent=L2('تأكيد التعيين','Confirm');toast(pjRiskText(hits[0],L2('تأكيد التعيين','Confirm')));return}
    PJARM2='';{const bt=$('#eBulkApply');if(bt)bt.textContent='تطبيق على المحدد'}
  }
  const patch={};if(prj==='__none')patch.proj='';if(trd)patch.trade=(trd==='_clear'?'':trd);if(sh)patch.shift=sh;if(py)patch.pay=py;if(rt!=='')patch.rate=+rt;
  let n=0;const moved=[],skippedX=[];
  for(const id of Array.from(S.sel)){
    const emp=S.emps.find(x=>x.id===id);if(!emp)continue;
    if(prj&&pjContested(emp,bdEl.value)){skippedX.push(String(emp.code));continue}
    if(!await safe(()=>DB.collection('employees').doc(id).update(patch)))return;
    n++;
    if(prj){const to=(prj==='__none'?'':prj);if(to&&to!==pjVal(emp))moved.push(pjTrRec(emp.code,bdEl.value,to))}
  }
  let trOk=true;
  if(moved.length)trOk=await pjAddTransfers(moved);
  S.sel.clear();$('#eBProj').value='';renderEmps();renderDaily();renderMonthly();renderExec();
  toast((!prj?('تم تعيين '+n+' موظف'):(trOk?('تم تعيين '+n+' موظف وتسجيل '+moved.length+' نقل بتاريخ '+dmyW(bdEl.value)):('تم تعيين '+n+' موظف، لكن تسجيل النقل لم يثبت')))+(skippedX.length?(' · اتخطّى '+skippedX.length+' لديهم نقل سارٍ: '+skippedX.slice(0,8).join('، ')+(skippedX.length>8?'…':'')):''));
});

/* ---------- grid / kpi / pdf ---------- */
let outMode='html';let WAX=null;
function waTextFallback(X){
  let w=null;try{w=window.open('https://wa.me/?text='+encodeURIComponent(X.text),'_blank')}catch(e){}
  if(w)toast('تم فتح واتساب بملخص الشهر. أرفق ملف PDF من التنزيلات إن أردت');
  else{copyText(X.text);toast('تعذر فتح واتساب، تم نسخ الملخص. الصقه في واتساب')}
}
async function mailOpen(X){
  let b=X.text;if(b.length>1500)b=b.slice(0,1500)+'...';
  try{window.location.href='mailto:?subject='+encodeURIComponent(X.subject)+'&body='+encodeURIComponent(b)}catch(e){copyText(X.text)}
}
function xDlg(html,btns){
  let o=document.getElementById('xdlg');if(o)o.remove();
  o=document.createElement('div');o.id='xdlg';
  o.style.cssText='position:fixed;inset:0;background:rgba(10,20,35,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
  const c=document.createElement('div');c.dir='rtl';
  c.style.cssText='background:#fff;color:#0f1c2b;border-radius:14px;max-width:420px;width:100%;padding:18px;font:15px/1.7 Tahoma,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.35)';
  const p=document.createElement('div');p.innerHTML=html;c.appendChild(p);
  const r=document.createElement('div');r.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:14px';
  btns.forEach(b=>{const e=document.createElement('button');e.className='btn'+(b.main?' primary':'');e.textContent=b.t;e.style.cssText='flex:1;min-width:120px;padding:10px 12px;font-size:14px';e.addEventListener('click',()=>{if(b.keep!==true)o.remove();b.f&&b.f()});r.appendChild(e)});
  c.appendChild(r);o.appendChild(c);document.body.appendChild(o);return o;
}
async function xFallback(X,file,blob,name,why){
  let saved=false;
  if(DL){try{await DL.save({filename:name,data:blob});saved=true}catch(e){if(e&&e.code==='declined')return}}
  const wa=X.mode==='wa';
  window.__xfb=(wa?'wa':'mail')+(saved?':saved':':nosave');
  const msg='<b>'+esc(why||'هذا الجهاز أو المتصفح لا يسمح بإرفاق الملف تلقائياً.')+'</b><br>'+(saved?'تم تنزيل ملف PDF باسم: <span dir="ltr">'+esc(name)+'</span>.<br>لن يكون الملف مرفقاً تلقائياً، أرفقه بنفسك من التنزيلات بعد فتح '+(wa?'واتساب':'الإيميل')+'.':'تعذر تنزيل الملف، ولن يكون مرفقاً. أنشئ الملف من زر «تحميل PDF» ثم أرفقه بنفسك.');
  xDlg(msg,[{t:wa?'فتح واتساب بالملخص':'فتح الإيميل بالملخص',main:true,f:()=>{wa?waTextFallback(X):mailOpen(X)}},{t:'نسخ الملخص',keep:true,f:()=>{copyText(X.text);toast('تم نسخ الملخص')}},{t:'إغلاق'}]);
}
async function xDeliver(X,file,blob,name){
  const can=!!(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}));
  window.__xcan=can;
  if(!can){await xFallback(X,file,blob,name,'مشاركة الملف غير مدعومة هنا (غالباً متصفح الكمبيوتر). افتح الرابط من الجوال لإرسال الملف مباشرة.');return}
  const data={files:[file],title:X.subject||name,text:X.text};
  try{await navigator.share(data);return}
  catch(e){
    if(e&&e.name==='AbortError')return;
    if(e&&e.name==='NotAllowedError'){
      xDlg('الملف جاهز. اضغط الزر لاختيار '+(X.mode==='wa'?'واتساب':'Gmail أو Outlook')+' وسيُرفق الملف مع الرسالة.',[{t:'مشاركة الملف الآن',main:true,keep:true,f:async()=>{try{await navigator.share(data);const o=document.getElementById('xdlg');o&&o.remove()}catch(e2){if(e2&&e2.name==='AbortError')return;const o=document.getElementById('xdlg');o&&o.remove();await xFallback(X,file,blob,name,'تعذرت مشاركة الملف.')}}},{t:'إلغاء'}]);
      return;
    }
    await xFallback(X,file,blob,name,'تعذرت مشاركة الملف.');
  }
}
function egKpiHtml(st){
  const m=$('#mMonth').value||'',rg=mRng();
  const pr=st.reduce((a,t)=>a+(t.present||0),0),day=st.reduce((a,t)=>a+(t.dayAmt||0),0),
        nh=st.reduce((a,t)=>a+(t.nh||0),0),namt=st.reduce((a,t)=>a+(t.namt||0),0),
        ded=st.reduce((a,t)=>a+(+t.dedAmt||0),0);
  const n=st.length,exc=(S.emps||[]).filter(function(e){return isExcl(e)}).length;
  var _pv='all';try{_pv=((document.getElementById('mPer')||{}).value)||'all'}catch(e){}
  var perLbl=(_pv==='h1')?'النص الأول (1–15)':(_pv==='h2')?'النص التاني (16–آخر الشهر)':'الشهر كله';
  var per=m?(' · من يوم '+rg[0]+' إلى يوم '+rg[1]+' · '+dmy(m+'-'+pad(rg[0]))+' → '+dmy(m+'-'+pad(rg[1]))):'';
  return '<div class="calc-total"><span>أيام الحضور</span><b>'+pr+'</b>'+
    '<span>إجمالي اليوميات</span><b>'+money(day)+' '+EG_CUR+'</b>'+
    '<span>ساعات السهر</span><b>'+nh2(nh)+'</b>'+
    '<span>إجمالي السهر</span><b>'+money(namt)+' '+EG_CUR+'</b>'+
    '<span>خصم التأخير والانصراف</span><b>'+money(ded)+' '+EG_CUR+'</b>'+
    '<span>الإجمالي — '+perLbl+'</span><b>'+money(day+namt-ded)+' '+EG_CUR+'</b>'+
    '<div style="flex:1 0 100%;width:100%;margin-top:8px;font-size:12.5px;opacity:.95;white-space:normal">الفترة: '+perLbl+per+' · '+n+' عامل في التقرير · مستبعدون '+exc+'</div></div>';
}
const kpiHtml=st=>{if(EGM)return egKpiHtml(st);const h=st.reduce((a,t)=>a+t.tot,0),a=st.reduce((a,t)=>a+t.amt,0);
 const key=t=>String((t.emp&&(t.emp.code||t.emp.name))||'');
 const ne=st.filter(t=>!isExcl(t.emp)),nePpl=new Set(ne.map(key)).size,excRows=st.length-ne.length,dupRows=ne.length-nePpl;
 const extra=(dupRows||excRows)?' · الصفوف '+st.length+' = '+nePpl+(dupRows?' + '+dupRows+' منقول بين مشروعين':'')+(excRows?' + '+excRows+' مستبعد له نشاط قبل الاستبعاد':''):'';
 return '<div class="calc-total"><span>إجمالي الساعات</span><b>'+hrs(h)+'</b><span>تكلفة العمالة الخارجية المحتسبة</span><b>'+money(a)+' ريال</b><small><b>رواتب المعينين غير مدخلة</b> · داخل الفترة '+nePpl+' موظف · مسجلون '+REG_N()+' · مستبعدون '+EXC_AT()+extra+'</small></div>'};

/* ---------- مقارنة الشهر بالشهر السابق (حسب الموقع) ---------- */
function prevMonthOf(m){var y=+String(m||'').slice(0,4),mo=+String(m||'').slice(5,7);if(!y||!mo)return '';var d=new Date(y,mo-2,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)}
function momAgg(rows){var g={};(rows||[]).forEach(function(t){var k=String(t.pj||'').trim()||'بدون موقع';g[k]=(g[k]||0)+(Number(t.amt)||0)});return g}
function momCard(m,curRows){
  try{
    if(typeof COID!=='undefined'&&COID==='eg')return '';
    var pm=prevMonthOf(m);if(!pm)return '';
    var prevRows=monthStats(pm,null);
    try{prevRows=prevRows.filter(function(t){return g31Ok(t)})}catch(e){}
    var cur=momAgg(curRows||[]),prev=momAgg(prevRows);
    var keys=Object.keys(cur).concat(Object.keys(prev)).filter(function(v,i,a){return a.indexOf(v)===i});
    if(!keys.length)return '';
    keys.sort(function(a,b){return (cur[b]||0)-(cur[a]||0)});
    var rws=[],tC=0,tP=0;
    keys.forEach(function(k){
      var c=cur[k]||0,p=prev[k]||0,d=c-p;
      if(!c&&!p)return;
      tC+=c;tP+=p;
      var pct=p>0?Math.round(d/p*1000)/10:null;
      var flag=!p?'<span class="muted">لا يوجد شهر سابق للمقارنة</span>'
        :(pct>10?'<b style="color:#b31e2b">⚠ زيادة '+pct+'%</b>'
        :(d>0?'<span style="color:#8a5a00">زيادة '+pct+'%</span>'
        :(d<0?'<span style="color:#1f7a45">انخفاض '+Math.abs(pct)+'%</span>':'بدون تغيير')));
      rws.push('<tr><td>'+esc(k)+'</td><td><bdi dir="ltr">'+money(c)+'</bdi></td><td><bdi dir="ltr">'+money(p)+'</bdi></td><td'+(d>0?' style="color:#b31e2b;font-weight:700"':'')+'><bdi dir="ltr">'+(d>0?'+':'')+money(d)+'</bdi></td><td><bdi dir="ltr">'+(pct==null?'—':((pct>0?'+':'')+pct+'%'))+'</bdi></td><td>'+flag+'</td></tr>');
    });
    if(!rws.length)return '';
    var td=tC-tP,tp=tP>0?Math.round(td/tP*1000)/10:null;
    var totalRow='<tr style="font-weight:700;background:#f5f9ff"><td>الإجمالي</td><td><bdi dir="ltr">'+money(tC)+'</bdi></td><td><bdi dir="ltr">'+money(tP)+'</bdi></td><td><bdi dir="ltr">'+(td>0?'+':'')+money(td)+'</bdi></td><td><bdi dir="ltr">'+(tp==null?'—':((tp>0?'+':'')+tp+'%'))+'</bdi></td><td>'+(tp!=null&&tp>10?'<b style="color:#b31e2b">⚠ زيادة '+tp+'%</b>':'')+'</td></tr>';
    return '<section class="card"><h2>مقارنة بالشهر السابق</h2>'
      +'<p class="muted">تكلفة كل موقع في الشهر المختار مقابل الشهر السابق له، بنفس أرقام التقرير الشهري (بدون فلاتر). ⚠ = زيادة تتجاوز 10%.</p>'
      +'<div class="tablebox"><table><thead><tr><th>الموقع</th><th>'+esc((typeof ML==='function')?ML(m):m)+'</th><th>'+esc((typeof ML==='function')?ML(pm):pm)+'</th><th>الفرق</th><th>النسبة</th><th>الحالة</th></tr></thead><tbody>'+rws.join('')+totalRow+'</tbody></table></div>'
      +((m===String(TODAY).slice(0,7))?'<p class="muted" style="margin-top:8px">الشهر الحالي لم ينتهِ بعد: الرقم محسوب على الأيام المسجلة حتى اليوم ('+esc(String(+String(TODAY).slice(8,10)))+' يوم)، والشهر السابق شهر كامل.</p>':'')
      +'</section>';
  }catch(e){return ''}
}
function ksaSiteReport(st,rg,m){
 const groups=new Map();
 for(const t of st){const k=String(t.pj||'').trim();if(!k||k==='غير محدد')continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);}
 if(!groups.size)return '';
 let h='<h2>كشف الساعات حسب الموقع</h2><p class="muted">نفس صفوف الكشف أعلاه، مرتبة حسب الموقع. لا تضاف مرة ثانية للإجمالي.</p>';
 for(const [site,rows] of groups){
  const count=new Set(rows.map(t=>String(t.emp.code))).size;
  const sum=key=>rows.reduce((a,t)=>a+(Number(t[key])||0),0);
  const by=new Set(), entries=new Set();
  for(const t of rows)for(const r of t.detail||[]){const k=String(t.emp.code)+'_'+r.date,a=(S.hadj||{})[k];if(r.key==='present'&&a&&a.src==='sup'&&a.status==='approved'&&!a.abs&&a.site===site){entries.add(k);if(a.by)by.add(a.by);}}
  h+='<section class="card"><h3>'+esc(site)+'</h3><p>'+count+' عامل · '+sum('present')+' يوم حضور · '+hrs(sum('tot'))+' ساعة · '+money(sum('amt'))+' ر.س</p>'
   +'<p class="muted">تسجيلات ميدانية معتمدة ضمن الصفوف: '+entries.size+(!hideId()&&by.size?' · سجلها: '+[...by].map(esc).join('، '):'')+'</p>'
   +'<div class="tablebox">'+gridTbl(rows,false,rg,m)+'</div></section>';
 }
 return h;
}
function gridTbl(st,x,rg,m,cp){
  rg=rg||[1,31];const D=[];for(let i=rg[0];i<=rg[1];i++)D.push(i);
  const lead=x?['م','العامل','الوظيفة / المهنة','الجنسية','تابع']:(cp?['م','العامل','الوظيفة / المهنة','تابع']:['م','العامل','الوظيفة / المهنة','النظام']);
  const heads=lead.concat(D,EGM?['إجمالي الساعات','الساعات المحتسبة','اليومية','الإجمالي ('+EG_CUR+')']:['إجمالي الساعات','الساعات المحتسبة','سعر الساعة','الراتب']);
  const jb=t=>profOf(t.emp)||'غير محدد';
  const ks=Array.from(new Set(st.map(jb))).sort((a,b)=>a==='غير محدد'?1:b==='غير محدد'?-1:a.localeCompare(b,'ar'));
  const sm=(g,f)=>g.reduce((a,t)=>a+f(t),0);
  const tot=g=>[hrs(sm(g,t=>t.tot)),hrs(sm(g,t=>t.pays?t.pm:0)),'',money(sm(g,t=>t.amt))];
  const rows=[];
  ks.forEach(k=>{
    const g=st.filter(t=>jb(t)===k);
    g.forEach((t,ix)=>{
      const c=D.map(i=>{const d=t.dm[i-1];let v=d&&d.m>0?hrs(d.m):(d&&d.k==='excluded'?'✕':(d&&d.k==='absent'?'غ':(d&&(d.k==='leave'||d.k==='sick')?'إ':(d&&d.k==='mission'?'م':(d&&d.k==='travel'?'س':'')))));if(EGM&&d&&d.k==='present'&&!(d.m>0))v='1';try{const _f=(window.__ik.ST.c.pfix||{})[String(t.emp.code)+'_'+(m||'')+'-'+pad(i)];if(_f&&_f.est&&!_f.restored&&!(window.__ik.ST.estSup||{})[String(t.emp.code)+'_'+(m||'')+'-'+pad(i)])v=(v||'')+'*'}catch(e){}return v});
      const nm=(hideId()?'—':t.emp.name)+(isExcl(t.emp)?(cp?' ✕ مستبعد من '+dmy(t.emp.excl):' ✕'):'');
      const l=x?[ix+1,nm,profOf(t.emp)||'—',t.emp.nat||'—',entName(t.emp)]:(cp?[ix+1,nm,profOf(t.emp)||'—',entName(t.emp)]:[ix+1,nm,profOf(t.emp)||'—',payLabel(t.emp)+(t.ext?' · خارجية':'')]);
      rows.push(l.concat(c,[hrs(t.tot),t.pays?hrs(t.pm):'—',t.rate?money(t.rate):'—',t.pays?money(t.amt):'—']));
    });
    if(ks.length>1){const r=['','إجمالي',k+' ('+g.length+')'].concat(Array(lead.length-3).fill(''),D.map(i=>{if(typeof EGM!=='undefined'&&EGM){var vd=sm(g,t=>(t.dm[i-1]&&t.dm[i-1].k==='present')?1:0);return vd?vd+' يوم':''}const v=sm(g,t=>(t.dm[i-1]&&t.dm[i-1].m)||0);return v?hrs(v):''}),tot(g));r._b=1;rows.push(r)}
  });
  if(rows.length){const gt=['','الإجمالي'].concat(Array(lead.length-2).fill(''),Array(D.length).fill(''),tot(st));gt._b=1;rows.push(gt)}
  let fc='';
  if(m){const ym=m.split('-').map(Number);D.forEach((i,k)=>{if(new Date(ym[0],ym[1]-1,i).getDay()===5){const n=lead.length+k+1;fc+='.g th:nth-child('+n+'),.g td:nth-child('+n+'){background:#ffd9a0!important;color:#6b3300!important}'}})}
  let _hasEst=false;try{const _pf=window.__ik.ST.c.pfix||{};Object.keys(_pf).forEach(k=>{const f=_pf[k];if(f&&f.est&&!f.restored&&!(window.__ik.ST.estSup||{})[k]&&m&&k.indexOf('_'+m+'-')>0)_hasEst=true})}catch(e){}
  const lg=(fc?'<p style="font-size:11px;margin:4px 0"><span style="background:#ffd9a0;border:1px solid #e0a84f;padding:0 9px">&nbsp;</span> الجمعة</p>':'')+(_hasEst?'<p style="font-size:11px;margin:4px 0"><b>*</b> يوم مُقدّر: اتجاه بصمة ناقص استُكمل من وقت الوردية</p>':'');
  const _KSA=(typeof COID!=='undefined'&&COID==='sa');
  const KSAGC=['#mGrid','#p-monthly'].map(function(px){var fs=cp?9:10;return px+' .g.gksa{table-layout:auto!important}'+px+' .g.gksa td,'+px+' .g.gksa th{font-size:'+fs+'px!important;line-height:1.4!important;overflow:hidden!important}'+px+' .g.gksa td{white-space:nowrap;color:#0b1a2b!important;font-weight:700!important}'+px+' .g.gksa td span{color:#0b1a2b!important;font-weight:700!important;font-size:inherit!important;margin-inline-start:1.2mm!important}'+px+' .g.gksa th{color:#0b1a2b!important;font-weight:800!important}'+px+' .g.gksa td:nth-child(n+5):nth-child(-n+'+(4+D.length)+'),'+px+' .g.gksa th:nth-child(n+5):nth-child(-n+'+(4+D.length)+'){width:44px!important;min-width:44px!important;padding:2px 1px!important}'+px+' .g.gksa td:nth-child(n+5),'+px+' .g.gksa th:nth-child(n+5){direction:ltr;unicode-bidi:isolate}'}).join('');
  return '<style>.g{font-size:'+(cp?'8':'8.5')+'px;width:100%;min-width:0}.g th,.g td{padding:2px '+(cp?'2':'3')+'px!important;text-align:center!important}'+(cp?'.g{table-layout:fixed;font-size:6.5px!important}.g th,.g td{padding:2px 1px!important;overflow:hidden;box-sizing:border-box}.g td{white-space:nowrap!important}.g th{white-space:normal!important;line-height:1.15}.g th:nth-child(1),.g td:nth-child(1){width:16px}.g th:nth-child(2),.g td:nth-child(2){width:104px}.g th:nth-child(3),.g td:nth-child(3){width:60px}.g th:nth-child(4),.g td:nth-child(4){width:54px}'+D.map((d,k)=>'').join('')+'.g th:nth-child(n+5):nth-child(-n+'+(4+D.length)+'),.g td:nth-child(n+5):nth-child(-n+'+(4+D.length)+'){width:19px}.g th:nth-child('+(5+D.length)+'),.g td:nth-child('+(5+D.length)+'),.g th:nth-child('+(6+D.length)+'),.g td:nth-child('+(6+D.length)+'){width:42px}.g th:nth-child('+(7+D.length)+'),.g td:nth-child('+(7+D.length)+'){width:36px}.g th:nth-child('+(8+D.length)+'),.g td:nth-child('+(8+D.length)+'){width:40px;font-weight:700}':'')+(_KSA?KSAGC:'')+fc+'</style>'+lg+(_KSA?'<div style="overflow-x:auto;-webkit-overflow-scrolling:touch">':'')+tbl(heads,rows).replace('<table>','<table class="g'+(_KSA?' gksa':'')+'" style="'+(_KSA?('min-width:'+(4*44+D.length*44+200)+'px'):(cp?'width:100%':'min-width:'+(D.length>20?1100:700)+'px'))+'">')+(_KSA?'</div>':'');
}
const kpiP=st=>{if(EGM){const day=st.reduce((a,t)=>a+(t.dayAmt||0),0),namt=st.reduce((a,t)=>a+(t.namt||0),0),nh=st.reduce((a,t)=>a+(t.nh||0),0),pr=st.reduce((a,t)=>a+(t.present||0),0),dd=st.reduce((a,t)=>a+(+t.dedAmt||0),0);return '<p style="font-size:14px"><b>أيام الحضور: '+pr+' &nbsp;|&nbsp; اليوميات: '+money(day)+' '+EG_CUR+' &nbsp;|&nbsp; السهر: '+nh2(nh)+' ساعة = '+money(namt)+' '+EG_CUR+' &nbsp;|&nbsp; خصومات: '+money(dd)+' '+EG_CUR+' &nbsp;|&nbsp; الإجمالي: '+money(day+namt-dd)+' '+EG_CUR+'</b></p>'}return '<p style="font-size:14px"><b>إجمالي الساعات: '+hrs(st.reduce((a,t)=>a+t.tot,0))+' &nbsp;|&nbsp; تكلفة العمالة الخارجية المحتسبة: '+money(st.reduce((a,t)=>a+t.amt,0))+' '+curTxt()+' (رواتب المعينين غير مدخلة)</b></p>'};
function monthOut(m,sub,st,body){
  const full=kpiP(st)+jobsTbl(st,true)+body+pestPrint(m)+'<h2>كشف الساعات اليومية (31 يوم)</h2>'+gridTbl(st,false,mRng(),m,true);
  const doc=printHtml('تقرير الحضور الشهري',sub,full);
  if(outMode==='html')saveHtml('attendance-'+m+'.html',doc);else sendPdf(doc,'attendance-'+m+'.pdf',outMode==='wa');
}
async function sendPdf(doc,name,wa,port){
  const X=WAX;WAX=null;
  const W=port?794:1123,PW=port?210:297,PH=port?297:210;
  try{if(!window.html2canvas&&window.__lib)await window.__lib('html2canvas')}catch(e){}
  try{if(!window.jspdf&&window.__lib)await window.__lib('jspdf')}catch(e){}
  if(!window.html2canvas||!window.jspdf){toast('تعذر تحميل مكتبة PDF، تأكد من الاتصال بالإنترنت');if(X){if(X.mode==='wa')waTextFallback(X);else mailOpen(X)}return}
  toast('جاري تجهيز ملف PDF...');
  const fr=document.createElement('iframe');
  fr.style.cssText='position:fixed;left:-9999px;top:0;width:'+W+'px;height:900px;border:0;background:#fff';
  fr.srcdoc=doc;document.body.appendChild(fr);
  try{
    await new Promise(r=>{fr.onload=r});await new Promise(r=>setTimeout(r,400));
    const d=fr.contentDocument;
    const st=d.createElement('style');
    st.textContent='.noprint{display:none!important}body{margin:0!important;padding:14px!important;font-family:Arial,Tahoma,"Segoe UI",sans-serif!important}*{letter-spacing:normal!important;word-spacing:normal!important;text-shadow:none!important}table{table-layout:auto}th,td{white-space:normal;word-break:normal;overflow-wrap:break-word;vertical-align:middle;line-height:1.5}.kpis{grid-template-columns:repeat(4,1fr)!important}header{margin-bottom:12px}';
    d.head.appendChild(st);
    if(d.fonts&&d.fonts.ready)await d.fonts.ready;
    await new Promise(r=>setTimeout(r,150));
    fr.style.height=d.documentElement.scrollHeight+'px';
    const SC=1.5;let CL=null;
    const meas=doc=>{const bb=doc.body.getBoundingClientRect(),Y=el=>Math.round((el.getBoundingClientRect().top-bb.top)*SC),Yb=el=>Math.round((el.getBoundingClientRect().bottom-bb.top)*SC);return{cands:Array.from(doc.querySelectorAll('tbody tr,h2,h3,p,.kpis,table')).map(Y).filter(v=>v>0).sort((x,z)=>x-z),tabs:Array.from(doc.querySelectorAll('table')).filter(t=>t.tHead&&t.tBodies[0]&&t.tBodies[0].rows.length).map(t=>({b0:Y(t.tBodies[0].rows[0]),b1:Yb(t),h0:Y(t.tHead),h1:Yb(t.tHead)}))}};
    await window.__lib('html2canvas');
    const cv=await html2canvas(d.body,{scale:SC,backgroundColor:'#ffffff',windowWidth:W,windowHeight:d.documentElement.scrollHeight+80,onclone:cd=>{try{CL=meas(cd)}catch(e){}}});
    await window.__lib('jspdf');
    const pdf=new window.jspdf.jsPDF({orientation:port?'portrait':'landscape',unit:'mm',format:'a4'});
    const mg=8,iw=PW-2*mg,ratio=iw/cv.width,pageH=Math.floor((PH-2*mg)/ratio);
    const realH=Math.min(cv.height,Math.round((d.body.getBoundingClientRect().height+30)*SC));
    const M=CL||meas(d),cands=M.cands,tabs=M.tabs;
    const pages=[];let y=0,hdr=null;
    while(y<realH-2){
      const hh=hdr?hdr.h1-hdr.h0:0,avail=Math.max(pageH-hh,120);let end=y+avail;
      if(end>=realH)end=realH;else{let best=0;for(const c of cands){if(c>y+30&&c<=end)best=c}if(best)end=best}
      pages.push({y:y,end:end,hdr:hdr});
      y=end;hdr=tabs.find(t=>y>=t.b0&&y<t.b1)||null;
    }
    pages.forEach((pg,i)=>{
      const hh=pg.hdr?pg.hdr.h1-pg.hdr.h0:0,h=pg.end-pg.y,c=document.createElement('canvas');c.width=cv.width;c.height=hh+h;
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
      if(hh)g.drawImage(cv,0,pg.hdr.h0,cv.width,hh,0,0,cv.width,hh);
      g.drawImage(cv,0,pg.y,cv.width,h,0,hh,cv.width,h);
      if(i)pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg',0.92),'JPEG',mg,mg,iw,(hh+h)*ratio);
    });
    const blob=pdf.output('blob');
    const file=new File([blob],name,{type:'application/pdf'});if(GRAB){GRAB.push(file);return}
    if(X){await xDeliver(X,file,blob,name);return}
    if(wa&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e&&e.name==='AbortError')return}}
    if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
    await DL.save({filename:name,data:blob});
    toast(wa?'تم حفظ ملف PDF. اختر واتساب من القائمة أو أرفق الملف في المحادثة':'تم حفظ ملف PDF');
  }catch(e){if(!(e&&e.code==='declined')){toast('تعذر إنشاء ملف PDF');if(X){if(X.mode==='wa')waTextFallback(X);else mailOpen(X)}}}
  finally{fr.remove()}
}

const RFL={job:'الوظيفة',nat:'الجنسية',sup:'شركة التوريد'};

/* ---------- daily dashboard by profession ---------- */
const jobOf=e=>(S.dGroup&&S.dGroup!=='job')?(e[S.dGroup]||'غير محدد'):(profOf(e)||'غير محدد');
const hasStaff=()=>!S.emps||!S.emps.length||S.emps.some(e=>e.kind!=='ext');const dMode=()=>{var k=S.dKind||'all';return (typeof COID!=='undefined'&&COID==='eg')?'all':k};const extOnly=()=>dMode()==='ext';
function dashHtml(rows,print){
  const g={},ks=['present','absent'];
  rows.forEach(r=>{if(r.key==='future')return;const k=jobOf(r.emp),o=g[k]=g[k]||{k:k,n:0,c:{},h:0,late:0};o.n++;o.c[r.key]=(o.c[r.key]||0)+1;if(r.key==='present'){o.h+=r.worked||0;if(r.late)o.late++}});
  const gs=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.n-a.n);
  const dg=S.dGroup||'job',bt=(a,v,cur,l)=>'<button class="btn sm'+(cur===v?' primary':'')+'" '+a+'="'+v+'">'+l+'</button>';
  const ctl='<div class="row" style="margin-bottom:10px"><span class="muted">الفئة:</span>'+bt('data-dk','ext',extOnly()?'ext':'all','عمالة خارجية')+bt('data-dk','all',extOnly()?'ext':'all','الكل')+'<span class="muted" style="margin-inline-start:12px">تقسيم حسب:</span>'+['job','nat','sup'].map(f=>bt('data-dg',f,dg,RFL[f])).join('')+'</div>';
  if(!gs.length)return print?'':ctl+'<div class="empty">لا توجد بيانات. غيّر الفئة أو أضف الوظيفة والجنسية وشركة التوريد في بيانات العمال.</div>';
  const head=print?'<h2>حضور اليوم حسب '+RFL[dg]+'</h2>':ctl+'<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px"><h2>حضور اليوم حسب '+RFL[dg]+'</h2>'+(S.jobF?'<span class="pill" style="--c:var(--accent)">تصفية: '+esc(S.jobF)+'</span><button class="btn sm" data-job="'+esc(S.jobF)+'">إلغاء التصفية</button>':'<span class="muted">اضغط على كارت لتصفية الجدول</span>')+'</div>';
  return head+'<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin-bottom:16px">'+gs.map(o=>{
    const on=S.jobF===o.k,off=o.n-ks.reduce((a,k)=>a+(o.c[k]||0),0);
    const seg=ks.filter(k=>o.c[k]).map(k=>'<div title="'+ST[k].label+'" style="flex:'+o.c[k]+';background:var('+ST[k].c+')"></div>').join('')+(off>0?'<div style="flex:'+off+';background:var(--off)"></div>':'');
    const pills=ks.filter(k=>o.c[k]).map(k=>'<span class="pill" style="--c:var('+ST[k].c+')">'+ST[k].label+' '+o.c[k]+'</span>').join(' ');
    return '<button class="card" data-job="'+esc(o.k)+'" aria-pressed="'+on+'" style="margin:0;text-align:start;cursor:pointer;font:inherit;color:var(--ink);'+(on?'border:2px solid var(--accent);':'')+'"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h3>'+esc(o.k)+'</h3><span style="font-family:var(--font-head);font-size:24px;font-weight:800;color:var(--ok)">'+(o.c.present||0)+'<small class="muted" style="font-size:14px"> / '+o.n+'</small></span></div><div style="display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--line);margin:8px 0">'+seg+'</div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">'+pills+'</div><div class="muted" style="font-size:13px">ساعات العمل '+hrs(o.h)+(o.late?' · متأخرين '+o.late:'')+'</div></button>';
  }).join('')+'</div>';
}
$('#dDash').addEventListener('click',e=>{const k2=e.target.closest('[data-dk]'),g2=e.target.closest('[data-dg]');if(k2){S.dKind=k2.dataset.dk;S.jobF='';try{localStorage.setItem('icon_dkind',S.dKind)}catch(e){}renderDaily();return}if(g2){S.dGroup=g2.dataset.dg;S.jobF='';renderDaily();return}const b=e.target.closest('[data-job]');if(!b)return;const k=b.dataset.job;S.jobF=S.jobF===k?'':k;renderDaily()});

/* ---------- backup & restore ---------- */
$('#bkInfo').addEventListener('click',e=>{if(e.target.closest('#bkNow'))$('#bkBtn').click()});
function bkRenderInfo(){
  const el=$('#bkInfo');if(!el)return;
  let last='';try{last=localStorage.getItem('lastBk')||''}catch(e){}
  const days=last?Math.floor((Date.now()-new Date(last).getTime())/864e5):null,old=days===null||isNaN(days)||days>7;
  el.className=old?'note':'muted';
  if(old){el.className='bk-banner';el.innerHTML='<span class="bk-ic">⚠</span><span class="bk-tx">'+esc(last?(L2('آخر نسخة احتياطية: ','Last backup: ')+dmy(last.slice(0,10))+L2(' (مر '+days+' يوم). خذ نسخة جديدة الآن حتى لا تضيع بياناتك.',' ('+days+' days ago). Take a new backup now so your data is safe.')):L2('لم تؤخذ نسخة احتياطية بعد. خذ نسخة الآن حتى لا تضيع بياناتك.','No backup taken yet. Take one now so your data is safe.'))+'</span><button class="btn primary" id="bkNow">'+L2('خذ نسخة الآن','Backup now')+'</button>';return}
  el.textContent=last?(L2('آخر نسخة احتياطية: ','Last backup: ')+dmy(last.slice(0,10))+(old?L2(' (مر أكثر من 7 أيام، خذ نسخة جديدة)',' (more than 7 days ago, take a new one)'):'')):L2('آخر نسخة احتياطية: لم تؤخذ بعد، اضغط «نسخة احتياطية»','Last backup: none yet, press "Backup"');
}
function bkBuild(){
  return{app:'icon-ksa',version:3,exportedAt:new Date().toISOString(),emps:S.emps,events:S.events,punchDocs:S.punchDocs,cfg:S.cfg,hadj:S.hadj||{},receipts:S.receipts||{},names:S.names,invs:S.invs||[],mc:S.mc||{},pj:S.pj||null,tr:S.tr||{list:[]},ar:S.ar||null,alres:S.alres||[],plan:S.plan||{jobs:{}},mo:S.mo||{days:{}},pm:S.pm||null};
}
async function bkSave(name){
  const txt=JSON.stringify(bkBuild());
  try{
    if(DL)await DL.save({filename:name,data:txt});
    else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();a.remove()}
    try{localStorage.setItem('lastBk',new Date().toISOString())}catch(e){}
    bkRenderInfo();return 'ok';
  }catch(e){return(e&&e.code==='declined')?'declined':'fail'}
}
$('#bkBtn').addEventListener('click',async()=>{
  const r=await bkSave('icon-ksa-backup-'+TODAY+'.json');
  if(r==='ok')toast(L2('تم حفظ النسخة السريعة','Quick backup saved'));else if(r==='fail')toast(L2('تعذر التنزيل','Download failed'));
});
function bkMb(n){return (n/1048576).toFixed(1)+' MB'}
$('#bkFull').addEventListener('click',async()=>{
  if(!needDb())return;
  const btn=$('#bkFull');btn.disabled=true;
  try{
    const tok=(window.IK&&IK.token&&IK.token())||TOKEN||'';
    let r=null;try{r=await IK.rpc('att_inv_file_dump',{p_token:tok})}catch(e){}
    if(!r||!r.ok){toast(r&&r.err==='perm'?L2('لا تملك صلاحية أخذ النسخة الكاملة','You cannot take the full backup'):L2('تعذر قراءة مرفقات الفواتير','Could not read the invoice scans'));return}
    const files=(r.files||[]);
    const o=bkBuild();o.files=files;
    const txt=JSON.stringify(o);
    const size=txt.length;
    const nf=files.length;
    if(size>3000000){
      if(!confirm(L2('حجم النسخة الكاملة '+bkMb(size)+' وتضم '+nf+' مرفق فاتورة. قد يستغرق التنزيل وقتاً طويلاً على الشبكة الضعيفة. أتريد المتابعة؟',
                     'The full backup is '+bkMb(size)+' with '+nf+' invoice scans. Continue?')))return;
    }
    try{
      if(DL)await DL.save({filename:'icon-ksa-full-'+TODAY+'.json',data:txt});
      else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download='icon-ksa-full-'+TODAY+'.json';document.body.appendChild(a);a.click();a.remove()}
      try{localStorage.setItem('lastBk',new Date().toISOString())}catch(e){}
      bkRenderInfo();
      toast(L2('تم حفظ النسخة الكاملة ('+bkMb(size)+'، '+nf+' مرفق)','Full backup saved ('+bkMb(size)+', '+nf+' scans)'));
    }catch(e){toast(e&&e.code==='declined'?L2('أُلغي التنزيل','Download cancelled'):L2('تعذر التنزيل','Download failed'))}
  }finally{btn.disabled=false}
});
let rsData=null;
const bkObj=o=>o&&typeof o==='object'&&!Array.isArray(o);
function bkCount(d){return d.emps.length+(d.events||[]).length+Object.keys(d.punchDocs).length+Object.keys(d.hadj||{}).length+Object.keys(d.receipts||{}).length+(d.invs||[]).length+((d.tr&&d.tr.list)||[]).length+(d.alres||[]).length}
function bkValidate(d){
  if(!bkObj(d))return L2('الملف ليس نسخة احتياطية صالحة','This file is not a valid backup');
  if(!Array.isArray(d.emps))return L2('الملف ناقص: بيانات العمال (emps) غير موجودة','Incomplete file: workers (emps) are missing');
  if(!bkObj(d.punchDocs))return L2('الملف ناقص: البصمات (punchDocs) غير موجودة','Incomplete file: punches (punchDocs) are missing');
  if(d.events!==undefined&&!Array.isArray(d.events))return L2('الأحداث في الملف غير صالحة','Events in the file are invalid');
  if(d.hadj!==undefined&&!bkObj(d.hadj))return L2('تعديلات الساعات في الملف غير صالحة','Hour adjustments in the file are invalid');
  if(d.receipts!==undefined&&!bkObj(d.receipts))return L2('إيصالات الاستلام في الملف غير صالحة','Receipts in the file are invalid');
  if(d.cfg!==undefined&&!bkObj(d.cfg))return L2('إعدادات الملف غير صالحة','Settings in the file are invalid');
  if(d.mc!==undefined&&!bkObj(d.mc))return L2('إعدادات الوجبات في الملف غير صالحة','Meals settings in the file are invalid');
  if(d.emps.some(e=>!bkObj(e)||e.code===undefined||e.code===''))return L2('بيانات العمال في الملف تالفة (كود ناقص)','Workers in the file are damaged (missing code)');
  if(d.invs!==undefined&&(!Array.isArray(d.invs)||d.invs.some(v=>!bkObj(v)||!v.id)))return L2('الفواتير في الملف تالفة','Invoices in the file are damaged');
  if(d.tr!==undefined&&(!bkObj(d.tr)||!Array.isArray(d.tr.list)||d.tr.list.some(t=>!bkObj(t)||!t.id||!t.name)))return L2('المهن في الملف تالفة','Trades in the file are damaged');
  if(d.ar!==undefined&&d.ar!==null&&!bkObj(d.ar))return L2('قواعد التنبيهات في الملف غير صالحة','Alert rules in the file are invalid');
  if(d.alres!==undefined&&(!Array.isArray(d.alres)||d.alres.some(r=>!bkObj(r)||!r.key)))return L2('سجل حل التنبيهات في الملف تالف','Resolved-alert records in the file are damaged');
  for(const k of Object.keys(d.punchDocs)){if(!bkObj(d.punchDocs[k])||!Array.isArray(d.punchDocs[k].items))return L2('بصمات يوم '+k+' تالفة','Punches of '+k+' are damaged')}
  if(!bkCount(d))return L2('النسخة فارغة، لا توجد بيانات للاسترجاع','The backup is empty, nothing to restore');
  return '';
}
$('#rsBtn').addEventListener('click',()=>{if(!needDb())return;$('#rsFile').value='';$('#rsFile').click()});
$('#rsFile').addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  let d;try{d=JSON.parse((await f.text()).replace(/^\uFEFF/,''))}catch(x){toast(L2('الملف غير صالح: ليس JSON سليم','Invalid file: not valid JSON'));return}
  const er=bkValidate(d);if(er){toast(er);return}
  rsData=d;
  const skipped=['advs','deds','sites','sasg'].filter(k=>Array.isArray(d[k])&&d[k].length).length;
  $('#rsMsg').textContent=L2('النسخة تحتوي على '+bkCount(d)+' سجل ('+d.emps.length+' عامل، '+Object.keys(d.punchDocs).length+' يوم بصمات'+(d.invs?('، '+d.invs.length+' فاتورة'):'')+')'+(d.exportedAt?' بتاريخ '+dmy(String(d.exportedAt).slice(0,10)):'')+'. سيتم استبدال البيانات الحالية بها، وتُحفظ أولاً نسخة أمان من البيانات الحالية. المستخدمون وأجهزة الدخول لا تتغير.'+(skipped?' بعض أنواع السجلات في الملف (سلف/خصومات/مواقع) غير مدعومة في هذه النسخة وسيتم تجاهلها.':'')+' هل تريد المتابعة؟','The backup has '+bkCount(d)+' records ('+d.emps.length+' workers, '+Object.keys(d.punchDocs).length+' punch days'+(d.invs?(', '+d.invs.length+' invoices'):'')+')'+(d.exportedAt?' dated '+dmy(String(d.exportedAt).slice(0,10)):'')+'. It will replace the current data; a safety copy of the current data is saved first. Users and login devices are not changed.'+(skipped?' Some record types in the file (advances/deductions/sites) are not supported in this version and will be ignored.':'')+' Continue?');
  if(Array.isArray(d.files)&&d.files.length)$('#rsMsg').textContent+=' — '+L2('نسخة كاملة تحمل '+d.files.length+' مرفق فاتورة ستُسترجع مع البيانات.','full backup carrying '+d.files.length+' invoice scans, restored together with the data.');
  $('#rsOk').disabled=false;$('#rsBox').style.display='flex';
});
$('#rsNo').addEventListener('click',()=>{rsData=null;$('#rsBox').style.display='none'});
$('#rsOk').addEventListener('click',async()=>{
  const d=rsData;if(!d||!needDb())return;
  const isFull=Array.isArray(d.files)&&d.files.length>0;
  if(isFull)window.__holdPush=true;
  const ok=$('#rsOk');ok.disabled=true;
  $('#rsMsg').textContent=L2('جاري حفظ نسخة أمان من البيانات الحالية...','Saving a safety copy of the current data...');
  const sv=await bkSave('icon-ksa-before-restore-'+TODAY+'.json');
  if(sv!=='ok'){$('#rsMsg').textContent=L2('أُلغي الاسترجاع: لم تُحفظ نسخة الأمان من البيانات الحالية، ولم يتغير شيء.','Restore cancelled: the safety copy was not saved and nothing was changed.');ok.disabled=false;return}
  const strip=o=>{const c=Object.assign({},o);delete c.id;return c},obj=m=>Object.keys(m||{}).map(k=>[k,m[k]]);
  const plan=[
    ['employees',d.emps.map(x=>[x.id||empDocId(x.code),strip(x)]),S.emps.map(x=>x.id)],
    ['events',(d.events||[]).map((x,i)=>[x.id||('r'+Date.now().toString(36)+i),strip(x)]),S.events.map(x=>x.id)],
    ['punches',obj(d.punchDocs),Object.keys(S.punchDocs)],
    ['hadj',obj(d.hadj),Object.keys(S.hadj||{})],
    ['receipts',obj(d.receipts),Object.keys(S.receipts||{})]
  ];
  if(d.invs)plan.push(['invoices',d.invs.map(x=>[x.id,x]),(S.invs||[]).map(x=>x.id)]);
  if(d.alres)plan.push(['alertres',d.alres.map(x=>[uid(x.key),x]),(S.alres||[]).map(x=>x._id||uid(x.key))]);
  const total=plan.reduce((a,p)=>a+p[1].length+p[2].filter(id=>!new Set(p[1].map(x=>String(x[0]))).has(String(id))).length,0)+6;
  let n=0;const tick=()=>{n++;if(n%10===0||n===total)$('#rsMsg').textContent=L2('جاري الاسترجاع، لا تغلق الصفحة... ','Restoring, do not close the page... ')+n+'/'+total};
  try{
    for(const p of plan){
      for(const x of p[1]){await DB.collection(p[0]).doc(String(x[0])).set(x[1]);tick()}
      const keep=new Set(p[1].map(x=>String(x[0])));
      for(const id of p[2]){if(!keep.has(String(id))){await DB.collection(p[0]).doc(String(id)).delete();tick()}}
    }
    if(d.cfg)await DB.doc('settings/main').set(d.cfg);tick();
    if(d.mc&&Object.keys(d.mc).length)await DB.doc('settings/meals').set(d.mc);tick();
    if(d.tr)await DB.doc('settings/trades').set(d.tr);tick();
    if(d.pj&&Array.isArray(d.pj.list))await DB.doc('settings/projects').set(d.pj);tick();
    if(d.ar)await DB.doc('settings/alerts').set(d.ar);tick();
    if(d.pm&&bkObj(d.pm))await DB.doc('settings/perms').set(d.pm);tick();
    if(d.plan&&bkObj(d.plan))await DB.doc('settings/plan').set(d.plan);tick();
    if(d.mo&&bkObj(d.mo.days)&&Object.keys(d.mo.days).length)await DB.doc('settings/mealsout').set(d.mo);tick();
    if(isFull){
      $('#rsMsg').textContent=L2('جاري حفظ البيانات والمرفقات معاً...','Saving data and scans together...');
      const tok=(window.IK&&IK.token&&IK.token())||TOKEN||'';
      let r=null;try{r=await IK.rpc('att_restore_full',{p_token:tok,p_data:payload(),p_ver:lastVer,p_files:d.files})}catch(e){}
      window.__holdPush=false;
      if(!r||!r.ok){
        $('#rsMsg').textContent=(r&&r.err==='stale')
          ?L2('لم يُحفظ الاسترجاع: البيانات تغيرت من جهاز آخر. لم يتغير شيء، أعد تحميل الصفحة وأعد المحاولة.','Restore not saved: the data changed elsewhere. Nothing changed.')
          :L2('لم يُحفظ الاسترجاع ('+((r&&r.err)||'خطأ')+'). لم يتغير شيء على الخادم.','Restore not saved. Nothing changed on the server.');
        setTimeout(()=>location.reload(),3000);return;
      }
      rsData=null;$('#rsBox').style.display='none';
      toast(L2('تم استرجاع البيانات مع '+r.inserted+' مرفق'+(r.skipped?(' — تخطّي '+r.skipped+' مرفق موجود'):''),'Restored with '+r.inserted+' scans'+(r.skipped?(' ('+r.skipped+' skipped)'):'')));
      setTimeout(()=>location.reload(),1200);return;
    }
    rsData=null;$('#rsBox').style.display='none';toast(L2('تم استرجاع النسخة الاحتياطية','Backup restored'));
  }catch(x){window.__holdPush=false;$('#rsMsg').textContent=L2('تعذر إكمال الاسترجاع ('+((x&&x.code)||'خطأ')+'). بعض البيانات قد تكون تغيرت، أعد المحاولة بنفس الملف. نسخة الأمان محفوظة عندك.','Could not finish restoring ('+((x&&x.code)||'error')+'). Some data may have changed; retry with the same file. Your safety copy is saved.');ok.disabled=false}
});

/* ---------- news ticker ---------- */
function egTickDay(ds){
  var it=((S.punchDocs||{})[ds]||{}).items||[],by={};
  it.forEach(function(x){var p=String(x).split('@');(by[p[0]]=by[p[0]]||[]).push({hm:p[1],t:p[2]})});
  var punched=0,present=0,night=0,otm=0;
  Object.keys(by).forEach(function(c){
    var ps=by[c];punched++;
    var ins=ps.filter(function(p){return p.t==='I'}),outs=ps.filter(function(p){return p.t==='O'});
    if(ins.length)present++;
    var mi=ins.length?Math.min.apply(null,ins.map(function(p){return egMin(p.hm)==null?9999:egMin(p.hm)})):null;
    var mo=outs.length?Math.max.apply(null,outs.map(function(p){return egMin(p.hm)==null?-1:egMin(p.hm)})):null;
    if(mi!=null&&mo!=null&&mo>mi){
      var h=(window.__egNm?window.__egNm(mi,mo):0)/60;if(h>0)night+=h;
      var o=mo-EG_OUT;if(o>0)otm+=o;
    }
  });
  var act=activeEmps().filter(function(e){return !e.excl}).length;
  return {punched:punched,present:present,absent:Math.max(0,act-present),night:night,otm:otm};
}
function egHM(m){m=Math.max(0,m|0);return (Math.floor(m/60)+':'+String(m%60).padStart(2,'0'))}
function egRenderTicker(tr){
  try{if(!document.getElementById('egTickCss')){var _s=document.createElement('style');_s.id='egTickCss';
    _s.textContent='@media(max-width:560px){#ticker{flex-wrap:wrap}#ticker .tk-lbl{order:1;flex:1 1 auto;min-width:0;padding:6px 10px;font-size:12px}#ticker .tk-ar{order:2;padding:0 8px;font-size:17px}#ticker .tk-view{order:3;flex:1 1 100%;border-top:1px solid rgba(255,255,255,.14)}#ticker .tk-track{font-size:12px;padding:6px 0}#ticker .tk2 span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;line-height:1.6;padding:2px 0}}';
    document.head.appendChild(_s)}}catch(e){}
  var P=S.punchDocs||{};
  var days=Object.keys(P).filter(function(k){return k<=TODAY&&P[k]&&P[k].items&&P[k].items.length}).sort();
  var last=days.length?days[days.length-1]:'';
  var day=(S.tkExpl&&S.tkDate)?S.tkDate:TODAY;
  try{$('#ticker').classList.toggle('fri',parseYmd(day).getDay()===5)}catch(e){}
  $('#tkDate').value=day;$('#tkDate').max=TODAY;
  var wd=parseYmd(day).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG',{weekday:'long'});
  $('#tkLbl').textContent=(day===TODAY?L2('اليوم · ','Today · '):'')+wd+' '+dmy(day);
  var line=function(lbl,x){
    return '<span data-nt="1">'+esc(lbl)+': '+esc(L2('بصموا','punched'))+' <b>'+x.punched+'</b> · '+esc(L2('حاضر','present'))+' <b>'+x.present+'</b> · '+esc(L2('غياب','absent'))+' <b>'+x.absent+'</b> · '+esc(L2('الإضافي','overtime'))+' <b>'+egHM(x.otm)+'</b> · '+esc(L2('السهر','night'))+' <b>'+x.night+'</b> '+esc(L2('ساعة','h'))+'</span>';
  };
  var lineN=function(lbl,x){return '<span data-nt="1">'+esc(lbl)+': '+esc(L2('بصموا','punched'))+' <b>'+x.punched+'</b> · '+esc(L2('حاضر','present'))+' <b>'+x.present+'</b> · '+esc(L2('غياب','absent'))+' <b>'+x.absent+'</b></span>'};
  var _td=egTickDay(day),_ld=(last&&last!==day)?egTickDay(last):null,_lbl=L2('آخر يوم فيه بصمات ','last day with punches ')+dmy(last);
  var it=[];
  if(_ld&&!(_td.punched>0))it.push(line(_lbl,_ld));
  else{it.push(line(day===TODAY?L2('النهاردة','today'):dmy(day),_td));if(_ld)it.push(line(_lbl,_ld))}
  if(!it.length)it.push('<span data-nt="1">'+L2('لا توجد بصمات بعد','No punches yet')+'</span>');
  /* الموبايل بيلف بنفس شريط الديسكتوب: نفس النص مكرر مرتين = لف سلس بدون فجوة */
  tr.__egTwo='';tr.style.animation='';
  var _vw2=(tr.parentNode&&tr.parentNode.clientWidth)||1200;
  var _hw2=(tr.scrollWidth/2)||_vw2;
  tr.style.animationDuration=Math.max(8,Math.round(_hw2/85))+'s';
  var one=it.join('<i>◆</i>')+'<i>◆</i>';
  if(tr.__egOne!==one){
    tr.__egOne=one;
    tr.innerHTML='<div>'+one+one+'</div>';
    requestAnimationFrame(function(){
      var view=tr.parentNode,vw1=(view&&view.clientWidth)||1200;
      var w=(tr.scrollWidth/2)||vw1;
      var d=Math.max(8,Math.round(w/85));
      tr.style.animationDuration=d+'s';
    });
  }
}
function renderTicker(){
  const tr=$('#tkTrack');if(!tr)return;
  if(typeof COID!=='undefined'&&COID==='eg'){return egRenderTicker(tr)}
  if($('#brFlt'))$('#brFlt').value=S.br||'all';
  let day=S.tkDate||TODAY;if(!S.tkExpl){const __hi=function(d){const p=S.punchDocs&&S.punchDocs[d];return !!(p&&p.items&&p.items.length)};if(!__hi(day)){const __k=Object.keys(S.punchDocs||{}).filter(function(k){return k<=TODAY&&__hi(k)}).sort();if(__k.length){day=__k[__k.length-1];S.tkDate=day}}}$('#ticker').classList.toggle('fri',parseYmd(day).getDay()===5);$('#tkDate').value=day;$('#tkDate').max=TODAY;const wd=parseYmd(day).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG',{weekday:'long'});$('#tkLbl').textContent=(day===TODAY?L2('اليوم · ','Today · '):'')+wd+' '+dmy(day);
  const rows=activeEmps().filter(e=>brMatch(e)&&!exclOn(e,day)).map(e=>({e:e,r:dayStatus(e,day)}));
  const exp0=rows.filter(function(x){return x.r.key!=='future'&&x.r.key!=='excluded'&&x.r.key!=='noatt'});
  const pres=exp0.filter(function(x){return x.r.key==='present'}).length;
  const abs=exp0.filter(function(x){return x.r.key==='absent'}).length;
  const exr=rows.filter(function(x){return x.e.kind==='ext'});
  const exOn=function(s){return exr.filter(function(x){return shiftOf(x.e)===s&&x.r.key==='present'}).length};
  const exWin=function(f,days){return activeEmps().filter(function(e){return brMatch(e)&&!((f==='iqx'||f==='pmx')&&isSau(e))}).map(function(e){var d=e[f];if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;return {e:e,left:daysBetween(TODAY,d)}}).filter(function(x){return x&&x.left<=days}).sort(function(a,b){return a.left-b.left})};
  const exTxt=function(f,days){var l=exWin(f,days);if(!l.length)return L2('لا يوجد','none');return l.map(function(x){var nm=hideId()?'—':esc(x.e.name);var dt=x.left<0?L2('انتهت ','expired ')+(-x.left)+'ي':(x.left===0?L2('اليوم','today'):x.left+'ي');return nm+' <em style="font-style:normal;opacity:.8">'+dt+'</em>'}).join(' · ')};
  const exE=exr.filter(function(x){return x.r.key!=='future'&&x.r.key!=='excluded'&&x.r.key!=='noatt'});
  const exItem=function(f,days,labAr,labEn){
    return exWin(f,days).map(function(x){
      const nm=hideId()?'—':esc(x.e.name);
      const t=x.left<0?(L2('منتهي منذ ','expired ')+(-x.left)+L2(' يوم — ',' days — ')+L2(labAr,labEn)):(x.left===0?L2('ينتهي اليوم','ends today'):L2('متبقي ','')+x.left+L2(' يوم على انتهاء ',' days before the ')+L2(labAr,labEn));
      const cls=x.left<=10?'tk-exp bad':(x.left<=30?'tk-exp warn':'');
      return {left:x.left,html:'<span data-nt="1" data-code="'+esc(x.e.code)+'" class="'+cls+'">'+nm+' — '+t+'</span>'};
    });
  };
  const exNext=function(fs){let best=null;activeEmps().filter(function(e){return brMatch(e)}).forEach(function(e){fs.forEach(function(f){const d=e[f];if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return;const left=daysBetween(TODAY,d);if(left<0)return;if(!best||left<best.left)best={left:left,code:e.code,d:d}})});return best};
  const exOut=function(items,fs,labAr,labEn,winAr,winEn){if(items.length)return items.map(function(x){return x.html});const n=exNext(fs);return ['<span data-nt="1">'+L2(labAr,labEn)+': '+L2(winAr,winEn)+(n?' — '+L2('أقربها ','nearest ')+dmy(n.d)+' ('+esc(n.code)+')':'')+'</span>']};
  const iqOut=exOut(exItem('iqx',30,'الإقامة','iqama'),['iqx'],'الإقامات','Iqama','لا يوجد أحد داخل ٣٠ يوم','nobody inside 30 days');
  const pmOut=exOut(exItem('pmx',30,'رخصة العمل','work permit'),['pmx'],'رخص العمل','Work permits','لا يوجد أحد داخل ٣٠ يوم','nobody inside 30 days');
  const ctOut=exOut(exItem('ctx',70,'العقد','contract').sort(function(a,b){return a.left-b.left}),['ctx'],'العقود','Contracts','لا يوجد أحد داخل ٧٠ يوم','nobody inside 70 days');
  const ownRows=activeEmps().filter(function(e){return e.kind!=='ext'&&brOf(e)==='tabuk'&&!exclOn(e,day)}).map(function(e){return {e:e,r:dayStatus(e,day)}});
  const ownExp=ownRows.filter(function(x){return x.r.key!=='future'&&x.r.key!=='excluded'&&x.r.key!=='noatt'});
  const pbOut=(function(){var l=activeEmps().filter(function(e){return e.kind!=='ext'&&brMatch(e)}).map(function(e){var d=e.hire;if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;var n=(+e.prob>0)?+e.prob:90;var left=n-daysBetween(d,TODAY);if(left<=0)return null;return {left:left,e:e}}).filter(Boolean).sort(function(a,b){return a.left-b.left});if(!l.length)return ['<span data-nt="1">'+L2('فترة الاختبار','Probation')+': '+L2('لا يوجد أحد داخل فترة الاختبار','nobody in probation')+'</span>'];return l.map(function(x){var nm=hideId()?'—':esc(x.e.name);return '<span data-nt="1" data-code="'+esc(x.e.code)+'">'+nm+' — '+L2('متبقي ','')+x.left+L2(' يوم على انتهاء فترة الاختبار',' days before probation ends')+'</span>'})})();
  const it=[
   '<span data-nt="1">'+L2('المعينين — مصنع تبوك','Appointed staff — Tabuk plant')+': '+L2('حضور','present')+' <b>'+ownExp.filter(function(x){return x.r.key==='present'}).length+'</b> · '+L2('غياب','absent')+' <b>'+ownExp.filter(function(x){return x.r.key==='absent'}).length+'</b> · '+L2('مستبعد','excluded')+' <b>'+ownRows.filter(function(x){return x.r.key==='excluded'}).length+'</b></span>',
   '<span data-nt="1">'+L2('العمالة الخارجية — مصنع تبوك','External labor — Tabuk plant')+': '+L2('حضور','present')+' <b>'+exE.filter(function(x){return x.r.key==='present'}).length+'</b> · '+L2('غياب','absent')+' <b>'+exE.filter(function(x){return x.r.key==='absent'}).length+'</b> · '+L2('مستبعد','excluded')+' <b>'+activeEmps().filter(function(e){return e.kind==='ext'&&brMatch(e)&&(exclOn(e,day)||sauOut(e))}).length+'</b></span>',
  ];
  try{
    /* headcount per project: same data the project reports use (dated transfers applied, one bucket per employee),
       and an employee with no project is left out instead of being folded into the first project. */
    var _pjs=(window.__ik.ST.c.settings||{}).projects||{};
    var _pjL=(_pjs.list||[]).filter(function(x){return x&&x.name&&x.active!==false});
    var _pjT=(_pjs.transfers||[]).filter(function(x){return x&&x.emp&&x.date});
    var _cnt={};
    activeEmps().forEach(function(e){
      var p=String(e.proj||'').trim();
      _pjT.filter(function(x){return String(x.emp)===String(e.code)&&String(x.date)<=TODAY}).sort(function(a,b){return a.date<b.date?-1:1}).forEach(function(x){p=String(x.to||'').trim()||p});
      if(!p)return;
      _cnt[p]=(_cnt[p]||0)+1;
    });
    _pjL.forEach(function(pj){
      var n=_cnt[pj.name]||0;
      var ph=LANG==='en'?(n+' worker'+(n===1?'':'s')):(n===0?'0 عامل':(n===1?'عامل واحد':(n===2?'عاملان':(n<=10?n+' عمال':n+' عامل'))));
      it.push('<span data-nt="1">'+esc(pj.name)+': <b>'+ph+'</b></span>');
    });
  }catch(e){}
  Array.prototype.push.apply(it,iqOut);Array.prototype.push.apply(it,pmOut);Array.prototype.push.apply(it,ctOut);Array.prototype.push.apply(it,pbOut);
  try{var _hp=!!(S.punchDocs&&S.punchDocs[day]&&S.punchDocs[day].items&&S.punchDocs[day].items.length);if(!_hp){var _pd=Object.keys(S.punchDocs||{}).filter(function(k){return k<=TODAY&&S.punchDocs[k]&&S.punchDocs[k].items&&S.punchDocs[k].items.length}).sort();var _ld=_pd.length?_pd[_pd.length-1]:'';var _al=[];try{_al=exItem('iqx',30,'الإقامة','iqama').concat(exItem('pmx',30,'رخصة العمل','work permit')).concat(exItem('ctx',70,'العقد','contract'))}catch(e){}try{_al=_al.concat(activeEmps().filter(function(e){return e.kind!=='ext'&&brMatch(e)}).map(function(e){var d=e.hire;if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;var n=(+e.prob>0)?+e.prob:90;var lf=n-daysBetween(d,TODAY);if(lf<=0)return null;return {left:lf,html:'<span data-nt="1" data-code="'+esc(e.code)+'">'+(hideId()?'—':esc(e.name))+' — '+L2('متبقي ','')+lf+L2(' يوم على انتهاء فترة الاختبار',' days before probation ends')+'</span>'}}).filter(Boolean))}catch(e){}var _ln=_al.sort(function(a,b){return a.left-b.left}).map(function(x){return x.html});it.length=0;it.push('<span data-nt="1">'+L2('لا توجد بصمات اليوم بعد','No punches yet today')+(_ld?(' — '+L2('آخر يوم فيه بصمات: ','last day with punches: ')+dmy(_ld)):'')+'</span>');if(_ln.length){Array.prototype.push.apply(it,_ln)}else{it.push('<span data-nt="1">'+L2('لا توجد تنبيهات مستندات حالياً','No document alerts right now')+'</span>')}}}catch(e){}


  try{
    var _co={};
    activeEmps().forEach(function(e){if(e.kind==='ext')return;var _c=ctypeTxt(e.ctype)||L2('بدون شركة','No company');var _n=String(e.nat||'').trim()||L2('بدون جنسية','No nationality');_co[_c]=_co[_c]||{};_co[_c][_n]=(_co[_c][_n]||0)+1});
    var _NL={'Saudi':'سعودي','Egyptian':'مصري','Bangladesh':'بنغالي','India':'هندي','Sudanese':'سوداني','Yemeni':'يمني','Syrian':'سوري','Jordanian':'أردني','Pakistani':'باكستاني','Nepali':'نيبالي','Filipino':'فلبيني','Ethiopian':'إثيوبي'};
    var _ORD=['مصري','سعودي','بنغالي'];
    Object.keys(_co).map(function(k){var tt=0;Object.keys(_co[k]).forEach(function(n){tt+=_co[k][n]});return {k:k,t:tt,o:_co[k]}}).sort(function(a,b){return b.t-a.t}).forEach(function(g){
      var parts=Object.keys(g.o).map(function(n){return {n:n,c:g.o[n]}}).sort(function(a,b){var ia=_ORD.indexOf(_NL[a.n]||a.n),ib=_ORD.indexOf(_NL[b.n]||b.n);if(ia<0&&ib<0)return b.c-a.c;if(ia<0)return 1;if(ib<0)return -1;return ia-ib});
      it.push('<span data-nt="1">'+esc(L2('المعينين','Appointed'))+' — '+esc(g.k)+': <b>'+g.t+'</b> · '+parts.map(function(p){return esc(L2(_NL[p.n]||p.n,p.n))+' <b>'+p.c+'</b>'}).join(' · ')+'</span>');
    });
  }catch(e){}
  try{
    if(stCfg().on){var _od=(S.tkDate||day),_om=0,_on=0;activeEmps().forEach(function(e){if(e.kind==='ext')return;var _v=stOtMin(e,_od);if(_v>0){_om+=_v;_on++}});it.push('<span data-nt="1">'+esc(L2('الإضافي','Overtime'))+' '+esc(dmy(_od))+': <b>'+_on+'</b> '+esc(L2('معين','appointed'))+' · <b>'+hrs(_om)+'</b> '+esc(L2('ساعة','hours'))+'</span>')}
  }catch(e){}
  const vw=tr.parentNode;
  if(!it.length){if(vw&&vw.classList&&vw.classList.contains('tk-view'))vw.style.display='none';if(tr.__html!==''){tr.__html='';tr.innerHTML=''};return}
  if(vw&&vw.classList&&vw.classList.contains('tk-view'))vw.style.display='';
  const one=it.join('<i>◆</i>')+'<i>◆</i>';
  const tkFit=function(){
    const view=tr.parentNode;if(!view)return;
    const vw1=view.clientWidth||0;if(!vw1)return;
    let single=tr.__single||0;
    if(!(single>0)){tr.innerHTML='<div>'+one+'</div>';single=tr.scrollWidth;if(!(single>0))return;tr.__single=single}
    const k=Math.max(1,Math.ceil(vw1/single));
    if(tr.__k!==k){tr.__k=k;const half=new Array(k).fill(one).join('');tr.innerHTML='<div>'+half+'</div><div>'+half+'</div>'}
    tr.style.animation='';tr.style.transform='';
    view.style.display='';view.style.alignItems='';view.style.justifyContent='';
    const d=Math.max(3,Math.round(k*single/100*10)/10),cur=parseFloat(tr.style.animationDuration)||0;
    if(!cur||Math.abs(d-cur)/cur>.02)tr.style.animationDuration=d+'s';
  };
  if(tr.__one!==one){tr.__one=one;tr.__k=0;tr.__single=0;tr.innerHTML='<div>'+one+'</div>';requestAnimationFrame(tkFit)}else tkFit();
  if(!tr.__ro&&window.ResizeObserver){var _q=false;tr.__ro=new ResizeObserver(function(){if(_q)return;_q=true;requestAnimationFrame(function(){_q=false;try{tkFit()}catch(e){}})});tr.__ro.observe(tr.parentNode)}
}
window.__tkKick=function(){try{renderTicker()}catch(e){}};

/* ---------- login ---------- */
const AUTH={user:null,users:null,access:null,adminMode:false,reqSent:false};
const hx=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
async function hashPw(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);return hx(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
const uid=u=>hx(new TextEncoder().encode(u));
let DEV;try{DEV=localStorage.getItem('did')}catch(e){}
if(!DEV){DEV=hx(crypto.getRandomValues(new Uint8Array(8)));try{localStorage.setItem('did',DEV)}catch(e){}}
const devInfo=()=>(navigator.platform||'')+' · '+((navigator.userAgent.match(/(Edg|Chrome|Firefox|Safari)\/\d+/)||[''])[0]);
function applyAuth(){const on=!!AUTH.user;if(on)setTimeout(hashTab,0);document.body.classList.toggle('locked',!on);document.body.classList.toggle('viewer',on&&AUTH.user.role!=='admin'&&AUTH.user.role!=='full');document.body.classList.toggle('full',on&&AUTH.user.role==='full');document.body.classList.toggle('sup',on&&AUTH.user.role==='supervisor');$('#outBtn').hidden=!on;$('#outName').textContent=on?'('+AUTH.user.u+')':'';try{refreshTabs()}catch(e){}}
function renderLogin(){
  const us=AUTH.users,first=!!us&&(window.IK&&window.IK.firstRun?window.IK.firstRun():!us.length),dev=AUTH.access&&AUTH.access.find(x=>x.id===DEV);
  const rej=!!(dev&&dev.status==='rejected')&&!first;
  $('#lgReq').hidden=!rej;
  $('#lgReqTxt').textContent='تم رفض اعتماد هذا الجهاز. برجاء التواصل مع المدير.';
  $('#lgForm').hidden=false;
  $('#lgConf').hidden=!first;var scw=$('#setupCodeWrap');if(scw)scw.hidden=!first;
  $('#lgTitle').textContent=first?'إنشاء حساب المدير':'تسجيل الدخول';
  $('#lgGo').textContent=first?'إنشاء الحساب':'دخول';
  if($('#lgMsg').textContent==='جاري تحميل المستخدمين...'&&(!us||!us.length))$('#lgMsg').textContent='';
  if(us&&us.length){
    if(!AUTH.user){let n=null;try{n=sessionStorage.getItem('sess')}catch(e){}const u=us.find(x=>x.u===n);if(u){AUTH.user=u;window.__authUser=u;try{sessionStorage.setItem('sess',u.u)}catch(e){}}}
    else{const u=us.find(x=>x.u===AUTH.user.u);AUTH.user=u||null;window.__authUser=AUTH.user;if(AUTH.user){try{sessionStorage.setItem('sess',AUTH.user.u)}catch(e){}}}
    if($('#lgMsg').textContent==='جاري تحميل المستخدمين...')$('#lgMsg').textContent='';
  }
  applyAuth();renderUsers();renderAccess();adminAlert();
}
function withTimeout(p,ms){return Promise.race([Promise.resolve(p).catch(()=>null),new Promise(r=>setTimeout(()=>r(null),ms))])}
let lastPend=-1;
function ping(x){
  try{const C=window.AudioContext||window.webkitAudioContext,a=new C(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=880;g.gain.value=.15;o.start();setTimeout(()=>{o.stop();a.close()},350)}catch(e){}
  try{if(window.Notification&&Notification.permission==='granted')new Notification('طلب دخول جديد',{body:(x.name||'زائر')+' يطلب الدخول'})}catch(e){}
  try{const t=document.title;document.title='🔔 طلب دخول جديد';setTimeout(()=>{document.title=t},6000)}catch(e){}
}
function adminAlert(){
  /* v2770: مفيش أي بانر لطلبات الأجهزة على الشاشات — مكانها «الطلبات والاعتمادات» ← تاب «أجهزة» */
  const bar=$('#reqBar');
  if(bar){bar.hidden=true;bar.innerHTML='';bar.dataset.open='0'}
  let adm=false,pend=[];
  try{adm=!!(AUTH.user&&AUTH.user.role==='admin'&&AUTH.access);pend=adm?AUTH.access.filter(x=>x.status==='pending'):[]}catch(e){}
  if(adm&&lastPend>=0&&pend.length>lastPend)ping(pend[pend.length-1]);
  lastPend=adm?pend.length:-1;
}
function renderAccess(){
  const b=$('#accBody');if(!b||!AUTH.access)return;
  const L={pending:'بانتظار الموافقة',approved:'مسموح',rejected:'مرفوض'},bt=(op,id,l)=>'<button class="btn sm" data-acc="'+op+'|'+esc(id)+'">'+l+'</button> ';
  b.innerHTML=AUTH.access.slice().sort((a,c)=>(c.at||'').localeCompare(a.at||'')).map(x=>'<tr><td>'+esc(x.name||'—')+'</td><td>'+esc(x.ua||'')+'</td><td>'+(L[x.status]||'')+'</td><td>'+(x.status!=='approved'?bt('ok',x.id,'قبول'):'')+(x.status==='approved'?bt('no',x.id,'إيقاف'):(x.status==='pending'?bt('no',x.id,'رفض'):''))+bt('del',x.id,'حذف')+'</td></tr>').join('')||'<tr><td colspan="4" class="empty">لا توجد أجهزة</td></tr>';
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-acc]');if(!b||!AUTH.user||AUTH.user.role!=='admin')return;
  const v=b.dataset.acc,i=v.indexOf('|'),op=v.slice(0,i),id=v.slice(i+1),x=AUTH.access.find(y=>y.id===id);if(!x)return;
  try{if(op==='del')await DB.collection('access').doc(id).delete();else await DB.collection('access').doc(id).set(Object.assign({},x,{status:op==='ok'?'approved':'rejected'}))}catch(er){toast('تعذر التنفيذ')}
});
$('#lgAdminBtn').addEventListener('click',()=>{AUTH.adminMode=true;renderLogin()});
$('#lgNameGo').addEventListener('click',async()=>{
  const n=$('#lgName').value.trim(),x=AUTH.access&&AUTH.access.find(y=>y.id===DEV);if(!n||!x)return;
  try{await DB.collection('access').doc(DEV).set(Object.assign({},x,{name:n}));$('#lgMsg').textContent='تم إرسال اسمك'}catch(e){$('#lgMsg').textContent='تعذر الإرسال'}
});
var CO_MAP=null;
function loadCoMap(){return window.claude.use('db').then(function(db){return db.doc('settings/company').get()}).then(function(d){var v=(d&&d.exists&&d.data)?d.data():null;CO_MAP=(v&&v.users)||{};return CO_MAP}).catch(function(){CO_MAP=CO_MAP||{};return CO_MAP})}
function coCell(x){
  if(x.role==='admin')return '<span class="muted" style="font-size:12px">الشركتين (مدير)</span>';
  var co=String((CO_MAP||{})[String(x.u)]||'');
  var dis=isAdminUser()?'':' disabled';
  return '<select data-uco="'+esc(x.u)+'"'+dis+' style="font-size:12.5px;padding:4px 6px;border-radius:8px;border:1px solid '+(co?'#cfdae5':'#d97706')+';background:'+(co?'#fff':'#fffbeb')+'">'
    +'<option value=""'+(!co?' selected':'')+'>\u26a0 غير محدد — يختار الشركة بنفسه</option>'
    +'<option value="eg"'+(co==='eg'?' selected':'')+'>ICON مصر</option>'
    +'<option value="sa"'+(co==='sa'?' selected':'')+'>ICON السعودية</option></select>';
}
function renderUsers(){
  const b=$('#uBody');if(!b||!AUTH.users)return;
  if(CO_MAP===null){loadCoMap().then(function(){try{renderUsers()}catch(e){}});}
  const adm=AUTH.users.filter(x=>x.role==='admin').length;
  try{syncInvPerm()}catch(e){}
  b.innerHTML=AUTH.users.map(x=>'<tr><td>'+esc(x.u)+'</td><td>'+(x.role==='admin'?'مدير':x.role==='full'?'مشاهدة كاملة':x.role==='finance'?'مالية (مصر — قراءة فقط)':x.role==='supervisor'?'مشرف ('+(x.scope_kind==='proj'?'مشروع':'مهنة')+': '+esc(x.scope_val||'')+')':'مستخدم')+'</td><td>'+coCell(x)+'</td><td>'+(x.role==='admin'?'<span class="muted" style="font-size:12px">دائم</span>':'<label style="display:flex;align-items:center;gap:6px;font-size:12.5px"><input type="checkbox" data-pmv="'+esc(x.u)+'"'+(invApvList().indexOf(x.u)>=0?' checked':'')+(isAdminUser()?'':' disabled')+'> اعتماد فواتير</label>')+'</td><td>'+((AUTH.user&&x.u===AUTH.user.u)||(x.role==='admin'&&adm<2)?'':'<button class="btn sm" data-udel="'+esc(x.u)+'">حذف</button>')+'</td></tr>').join('')||'<tr><td colspan="4" class="empty">لا يوجد</td></tr>';
}
document.addEventListener('change',async e=>{
  const c=e.target.closest('[data-pmv]');if(!c)return;
  if(!isAdminUser()){toast('تعديل الصلاحيات من صلاحية المدير فقط');c.checked=!c.checked;return}
  const u=c.dataset.pmv,on=!!c.checked,cur=invApvList().slice();
  const nx=on?(cur.indexOf(u)>=0?cur:cur.concat([u])):cur.filter(x=>x!==u);
  if(!needDb()){c.checked=!on;return}
  const doc={invapv:nx};
  if(!await safe(()=>DB.doc('settings/perms').set(doc))){c.checked=!on;return}
  S.pm=doc;renderUsers();
  toast(on?'تم منح «اعتماد فواتير» لـ '+u:'تم سحب «اعتماد فواتير» من '+u);
});
document.addEventListener('change',async e=>{
  const s0=e.target&&e.target.closest?e.target.closest('[data-uco]'):null;if(!s0)return;
  if(!isAdminUser()){toast('تعديل شركة المستخدم من صلاحية المدير فقط');renderUsers();return}
  const u=s0.dataset.uco,v=s0.value;
  try{
    const db=await window.claude.use('db');
    const d=await db.doc('settings/company').get();
    const cur=(d&&d.exists&&d.data)?(d.data()||{}):{};
    const map=Object.assign({},cur.users||{});
    if(v)map[u]=v;else delete map[u];
    await db.doc('settings/company').set({users:map});
    CO_MAP=map;
    toast(v?(v==='eg'?'تم ضبط الشركة: ICON مصر':'تم ضبط الشركة: ICON السعودية'):'تم إلغاء تقييد الشركة — سيرى شاشة اختيار الشركة عند الدخول');
  }catch(err){toast('تعذر حفظ شركة المستخدم')}
  renderUsers();
});
$('#lgMsg').textContent='جاري تحميل المستخدمين...';
setTimeout(()=>{if(!AUTH.users||(AUTH.users.length&&!AUTH.access))lgFail('تعذر تحميل المستخدمين. افتح الصفحة من حسابك وتأكد من الاتصال.')},30000);
$('#lgGo').addEventListener('click',async()=>{
  const u=$('#lgUser').value.trim(),p=$('#lgPass').value,msg=$('#lgMsg');
  if(!DB){msg.textContent='جاري التحميل، حاول بعد لحظات';return}
  const wasFirst=window.IK.firstRun();
  if(!u||!p){msg.textContent='أدخل اسم المستخدم وكلمة المرور';return}
  const go=$('#lgGo');go.disabled=true;msg.textContent='جاري الدخول...';
  try{
    if(wasFirst){
      if(p.length<6){msg.textContent='كلمة المرور 6 أحرف على الأقل';return}
      if(p!==$('#lgConf2').value){msg.textContent='كلمة المرور غير متطابقة';return}
      const r0=await withTimeout(IK.setup(u,p,($('#setupCode')||{}).value||''),20000);
      if(!r0){msg.textContent='تعذر الاتصال بالخادم (انتهت المهلة). تحقق من الإنترنت وحاول مرة أخرى.';lgRetryOn();return}
      if(!r0.ok){msg.textContent=(r0.err==='exists')?'يوجد حساب مدير بالفعل':(r0.err==='code'?'رمز التهيئة غير صحيح':(r0.err==='net'?'تعذر الاتصال بالخادم، حاول بعد لحظات':'تعذر إنشاء الحساب ('+r0.err+')'));return}
      AUTH.user={u:u,role:'admin'};window.__authUser=AUTH.user;
    }else{
      const r1=await withTimeout(IK.login(u,p),20000);
      if(!r1){msg.textContent='تعذر الاتصال بالخادم (انتهت المهلة). تحقق من الإنترنت وحاول مرة أخرى.';lgRetryOn();return}
      if(!r1.ok){try{sessionStorage.removeItem('sess');localStorage.removeItem('iktok');AUTH.user=null;if(window.__ik&&window.__ik.ST){window.__ik.ST.c={};window.__ik.ST.d={}}}catch(e){}try{renderLogin();applyAuth()}catch(e){}msg.textContent=(r1.err==='net')?'تعذر الاتصال بالخادم، حاول بعد لحظات':'اسم المستخدم أو كلمة المرور غير صحيحة';(r1.err==='net')?lgRetryOn():lgRetryOff();return}
      AUTH.user={u:u,role:r1.role};window.__authUser=AUTH.user;
      try{const _cm=await loadCoMap();const _co=String((_cm&&_cm[u])||'');if(_co==='eg'||_co==='sa'){try{localStorage.setItem('icon_co_lock',_co)}catch(e){}}else{try{localStorage.removeItem('icon_co_lock')}catch(e){}}}catch(e){}
      if(window.__dvGate){var _dvg=false;try{_dvg=await window.__dvGate(u,r1.role)}catch(e){_dvg=true}if(!_dvg){go.disabled=false;return}}
    }
    if(AUTH.user.role==='admin'||wasFirst){
      const dv=AUTH.access&&AUTH.access.find(y=>y.id===DEV);
      if(!(dv&&dv.status==='approved')){try{await DB.collection('access').doc(DEV).set({id:DEV,name:AUTH.user.u,ua:devInfo(),at:new Date().toISOString(),status:'approved'})}catch(e){}}
      try{Notification.requestPermission()}catch(e){}
    }
    try{sessionStorage.setItem('sess',AUTH.user.u)}catch(e){}
    try{const _lk=localStorage.getItem('icon_co_lock')||'';const _cur=(localStorage.getItem('icon_co')==='eg')?'eg':'sa';if(_lk&&_lk!==_cur){localStorage.setItem('icon_co',_lk);location.reload();return}}catch(e){}
    msg.textContent='';lgRetryOff();$('#lgPass').value='';$('#lgConf2').value='';
    renderLogin();applyAuth();renderAll();
  }catch(e){msg.textContent='تعذر تسجيل الدخول. تحقق من الإنترنت وحاول مرة أخرى.';lgRetryOn()}
  finally{go.disabled=false}
});
['#lgUser','#lgPass','#lgConf2'].forEach(q=>$(q).addEventListener('keydown',e=>{if(e.key==='Enter')$('#lgGo').click()}));
$('#outBtn').addEventListener('click',()=>{try{IK.logout()}catch(e){}AUTH.user=null;window.__authUser=null;try{sessionStorage.removeItem('sess');localStorage.removeItem('iktok')}catch(e){}try{localStorage.removeItem('icon_co_lock')}catch(e){}try{if(window.__ik&&window.__ik.ST){window.__ik.ST.c={};window.__ik.ST.d={}}}catch(e){}try{location.reload()}catch(e){applyAuth()}});
$('#uAdd').addEventListener('click',async()=>{
  const u=$('#uName').value.trim(),p=$('#uPass').value;
  if(!AUTH.user||AUTH.user.role!=='admin')return;
  if(!u||p.length<6){toast('أدخل اسم المستخدم وكلمة مرور من 6 أحرف على الأقل');return}
  const rq=$('#uRole')?$('#uRole').value:'viewer';try{const rr=await IK.adduser(u,p,rq,($('#uScopeK')||{}).value,($('#uScopeV')||{}).value);if(!rr||!rr.ok){toast(rr&&rr.err==='scope'?'أدخل اسم المشروع أو المهنة للمشرف':'تعذر حفظ المستخدم');return}if(rq==='full'){const got=(AUTH.users||[]).find(x=>x.u===u);if(!got||got.role!=='full'){toast('الخادم لم يقبل صلاحية «مشاهدة كاملة»: الحساب أُنشئ بصلاحية «مستخدم». احذفه وأعد المحاولة بعد تحديث قاعدة البيانات');renderUsers();return}}$('#uName').value='';$('#uPass').value='';toast('تم حفظ المستخدم')}catch(e){toast('تعذر حفظ المستخدم')}
});
$('#uBody').addEventListener('click',async e=>{const b=e.target.closest('[data-udel]');if(!b||!AUTH.user||AUTH.user.role!=='admin')return;try{const rr=await IK.deluser(b.dataset.udel);if(!rr||!rr.ok){toast(rr&&rr.err==='self'?'لا يمكن حذف حسابك':'تعذر الحذف');return}toast('تم الحذف')}catch(x){toast('تعذر الحذف')}});

/* ---------- daily cost by profession ---------- */
const PV='<style>.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:8px 0}.kpi{border:1px solid #d7dee8;border-radius:8px;padding:6px 10px}.kpi small{display:block;color:#566478;font-size:11px}.kpi b{font-size:18px;color:#0b2136}.card{border:1px solid #d7dee8;border-radius:8px;padding:8px 10px;background:#fff;text-align:right;display:block}.card h3{margin:0;font-size:14px}.pill{display:inline-block;padding:0 8px;border-radius:99px;font-size:11px;font-weight:700;color:var(--c);border:1px solid var(--c)}.cbar{display:block;width:100%;text-align:right;border:1px solid #d7dee8;border-radius:8px;padding:6px 10px;margin-bottom:6px;background:#fff;font:inherit;color:inherit}.cb-h{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px}.cb-h i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-left:5px}.cb-t{height:7px;border-radius:4px;background:#e3e8ef;overflow:hidden}.cb-t div{height:100%}button{font:inherit}.pbar{display:grid;grid-template-columns:150px 1fr 54px 90px;gap:10px;align-items:center;width:100%;text-align:right;border:0;border-bottom:1px solid #e3e8ef;padding:7px 4px;background:#fff;font:inherit;color:inherit}.pb-t{height:8px;border-radius:4px;background:#e3e8ef;overflow:hidden;display:block}.pb-t i{display:block;height:100%;background:#17803c;border-radius:4px}.pb-v{text-align:center}.pb-c{text-align:left;font-weight:700}.muted{color:#566478}</style><div style="--ok:#17803c;--bad:#c2332b;--mission:#0d5c99;--leave:#a8700f;--travel:#7c4ab8;--sick:#c0407a;--off:#66746b;--accent:#0b2136;--surface:#fff;--ink:#0f1c2b;--muted:#566478;--line:#d7dee8;--font-head:Tahoma,Arial,sans-serif;font-family:Tahoma,Arial,sans-serif;font-size:12px">';
function dayOpenNoOut(d){
  d=d||S.date;
  if(String(d)!==String(TODAY))return false;
  const ty=dayTyp[d]||{};
  return !Object.keys(ty).some(function(c){const o=ty[c];return !!(o&&o.o&&o.o.length)});
}
function dayOpenRows(rows){
  if(String(S.date)!==String(TODAY))return false;
  return (rows||[]).some(function(r){return r&&r.key==='present'&&r.noOut});
}
function dayDash(rows,print){
  const rr=rows.filter(r=>r.key!=='future'&&r.key!=='excluded'&&r.key!=='noatt'),tot=rr.length,pres=rr.filter(r=>r.key==='present').length,abs=rr.filter(r=>r.key==='absent').length;
  const c=costRows(rows),T=c.list.reduce((a,o)=>({h:a.h+o.h,a:a.a+o.a}),{h:0,a:0}),cost={};c.list.forEach(o=>{cost[o.k]=o});
  const g={};rr.forEach(r=>{const k=jobOf(r.emp),o=g[k]=g[k]||{k:k,n:0,p:0};o.n++;if(r.key==='present')o.p++});
  const list=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.n-a.n||a.k.localeCompare(b.k,'ar'));
  const kp=(l,v,col)=>'<div class="kpi" style="border-inline-start:4px solid '+col+'"><small>'+l+'</small><b>'+v+'</b></div>';
  const pc=tot?pres/tot*100:0;
  const _opn=dayOpenRows(rows);
  const kpis='<div class="kpis">'+kp('الحضور من داخل اليوم',pres+'<small class="muted" style="font-size:14px"> / '+tot+' · '+p1(pc)+'%</small>','#17803c')+kp('غياب',abs,'#d62b34')+kp('ساعات العمل',_opn?hrs(0):hrs(T.h),'#0c6fb4')+kp('تكلفة اليوم ('+CURLBL+')',_opn?money(0):(T.a?money(T.a):(rows.filter(function(r){return r.key==='present'&&!r.ext}).length?'<span style="font-size:15px">'+L2('غير محتسبة','not counted')+'</span>':money(0))),'#d99a1c')+'</div>';
  const G2={st:{p:0,a:0,h:0},ex:{p:0,a:0,h:0}};
  rows.forEach(r=>{const gk=r.ext?'ex':'st';if(r.key==='present'){G2[gk].p++;G2[gk].h+=r.worked||0}else if(r.key==='absent'){G2[gk].a++}if(r.ext&&r.key==='present')G2.ex.h+=0});
  if(print)return kpis+(list.length?'<h2>الحضور حسب الوظيفة</h2>':'')+list.map(o=>pbar(o,cost[o.k],true)).join('');
  if(typeof EGM!=='undefined'&&EGM){
    const _na2=rows.filter(r=>r.key==='noatt').length;
    const kp2=(l,v,sub,col)=>'<div class="kpi" style="border-inline-start:4px solid '+col+'"><small>'+l+'</small><b>'+v+'</b>'+(sub?'<span class="egk-sub">'+sub+'</span>':'')+'</div>';
    return '<div class="card egDayCard"><div class="egDayHead"><h2>المعينون</h2><span class="muted">'+tot+' عامل</span>'+(S.jobF?'<span class="pill" style="--c:var(--accent)">'+esc(S.jobF)+'</span><button class="btn sm" data-job="'+esc(S.jobF)+'">إلغاء التصفية</button>':'')+'</div>'
      +'<div class="kpis egDayKpis">'+kp2('حضور',pres,'من '+tot+' · '+p1(pc)+'%','#17803c')+kp2('غياب',abs,'','#d62b34')+kp2('ساعات العمل',_opn?hrs(0):hrs(T.h),'','#4A7FA3')+kp2('تكلفة اليوم ('+CURLBL+')',(function(){var c=0;rows.forEach(function(r){if(r.key!=='present'||r.in==null)return;c+=(+r.emp.drate||0);if(r.out!=null){var nh=(window.__egNm?window.__egNm(r.in,r.out):0)/60;if(nh>0)c+=nh*(+r.emp.nrate||0)}});return money(c)})(),'','#5B21B6')+'</div>'
      +(_na2?'<div class="egDayNote"><span>بدون بصمات: <b>'+_na2+'</b></span></div>':'')+'</div>'
      +(list.length?'':'<div class="empty">لا توجد بيانات لهذه الفئة.</div>');
  }
  const dk=dMode(),tg=(v,l)=>'<button class="btn sm'+(dk===v?' primary':'')+'" data-dk="'+v+'">'+l+'</button>';
  const sb=sumBlock();
  const dsp=dMode()==='all'?'<div class="dsp"><b>المعينون:</b> حاضر '+G2.st.p+' · غياب '+G2.st.a+' &nbsp;·&nbsp; <b>العمالة الخارجية:</b> حاضر '+G2.ex.p+' · غياب '+G2.ex.a+'</div>':'';
  const top='<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px"><h2 style="font-size:17px">إجمالي اليوم</h2><div class="dnav">'+(S.jobF?'<span class="pill" style="--c:var(--accent)">'+esc(S.jobF)+'</span><button class="btn sm" data-job="'+esc(S.jobF)+'">إلغاء التصفية</button>':'')+((typeof EGM!=='undefined'&&EGM)?'':'<span class="muted" style="font-size:13px">نوع العاملين:</span>'+tg('all','الكل')+tg('staff','معينون')+tg('ext','عمالة خارجية'))+'</div></div>';
  const _na=rows.filter(r=>r.key==='noatt').length,_fu=rows.filter(r=>r.key==='future').length;
  const _exI=rows.filter(r=>r.key==='excluded'&&isExcl(r.emp)).length,_sau=rows.filter(r=>r.key==='excluded'&&!isExcl(r.emp)).length;
  const _sp=' <span style="opacity:.4">|</span> ';
  const _vs=vocabStrip(tot,'داخل اليوم',[_sau?'<b>منهم سعوديون خارج الحساب</b> '+_sau:'',_na?'<b>بدون بصمات</b> '+_na:'',_fu?'<b>لم يبدأ بعد</b> '+_fu:''].filter(Boolean).join(_sp),(_exI+_sau));
  if(!list.length)return sb+top+kpis+_vs+dsp+'<div class="empty">لا توجد بيانات لهذه الفئة.</div>';
  return sb+top+kpis+_vs+dsp+'';
}
function pbar(o,cs,print){
  const pc=o.n?o.p/o.n*100:0;
  return '<button class="pbar" data-job="'+esc(o.k)+'" aria-pressed="'+(!print&&S.jobF===o.k)+'"><span class="pb-n">'+esc(o.k)+'</span><span class="pb-t"><i style="width:'+pc+'%"></i></span><span class="pb-v"><b>'+o.p+'</b>/'+o.n+'</span><span class="pb-c">'+(cs&&cs.a>0?money(cs.a):'—')+'</span></button>';
}
function costRows(rows){
  const g={},dow=parseYmd(S.date).getDay()===5?(S.cfg.fmult||2):1;let skip=0;
  rows.forEach(r=>{
    if(r.key==='future'||r.key==='excluded')return;
    const e=r.emp,k=jobOf(e),o=g[k]=g[k]||{k:k,n:0,h:0,pm:0,a:0},pres=r.key==='present',pays=r.ext||payOf(e)==='daily';
    if(pres)o.n++;
    o.h+=r.ext?(r.hours||0):(pres?(r.worked||0):0);
    const pm=!pays?0:(r.ext?(r.wh||0):(pres?(r.worked||0)*dow:0));
    o.pm+=pm;o.a+=pm/60*rateOf(e);
    if(pres&&(!pays||!rateOf(e)))skip++;
  });
  return {list:Object.keys(g).map(k=>g[k]).sort((a,b)=>b.a-a.a||b.n-a.n),skip:skip};
}
function costHtml(rows,print){
  const c=costRows(rows);if(!c.list.length)return '';
  const t=c.list.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,pm:a.pm+o.pm,a:a.a+o.a}),{n:0,h:0,pm:0,a:0});
  const body=c.list.map(o=>[o.k,o.n,hrs(o.h),hrs(o.pm),money(o.a)]);body.push(['الإجمالي',t.n,hrs(t.h),hrs(t.pm),money(t.a)]);
  const dg=S.dGroup||'job',tb=tbl([RFL[dg],'الحضور','الساعات','الساعات المحتسبة','التكلفة (ريال)'],body);
  const note='الراتب = الساعات المحتسبة × سعر الساعة (الجمعة بالمضاعف).'+(c.skip?' '+c.skip+' حاضر على نظام معين أو بدون سعر ساعة غير محسوبين.':'');
  const COLS=(typeof EGM!=='undefined'&&EGM)?['#5B21B6','#8B5CF6','#E8796A','#4A7FA3','#6D28D9','#C4B5FD','#0F766E','#635C72']:['#0c6fb4','#17803c','#d62b34','#d99a1c','#7c4ab8','#c0407a','#0d9488','#66746b'],col=i=>COLS[i%COLS.length];
  const useA=t.a>0,val=o=>useA?o.a:o.h,tv=(useA?t.a:t.h)||1,mx=Math.max.apply(null,c.list.map(val).concat([1]));
  const R=54,CI=2*Math.PI*R;let off=0;
  const segs=c.list.map((o,i)=>{if(val(o)<=0)return '';const L=val(o)/tv*CI,x='<circle cx="75" cy="75" r="'+R+'" fill="none" stroke="'+col(i)+'" stroke-width="22" stroke-dasharray="'+L.toFixed(2)+' '+(CI-L).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 75 75)"/>';off+=L;return x}).join('');
  const donut='<div style="position:relative;width:150px;height:150px;flex:none"><svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="54" fill="none" stroke="#9aa7b8" stroke-opacity=".35" stroke-width="22"/>'+segs+'</svg><div style="position:absolute;top:0;left:0;right:0;bottom:0;display:grid;place-items:center;text-align:center;line-height:1.25"><div><b style="font-size:16px">'+(useA?money(t.a):hrs(t.h))+'</b><br><small class="muted">'+(useA?'ريال':'ساعة')+'</small></div></div></div>';
  const bars=c.list.map((o,i)=>'<button class="cbar" data-job="'+esc(o.k)+'" aria-pressed="'+(!print&&S.jobF===o.k)+'"><div class="cb-h"><span><i style="background:'+col(i)+'"></i>'+esc(o.k)+' · '+o.n+' حاضر</span><b>'+(useA?money(o.a)+' ريال':hrs(o.h)+' ساعة')+' · '+Math.round(val(o)/tv*100)+'%</b></div><div class="cb-t"><div style="width:'+Math.max(2,val(o)/mx*100)+'%;background:'+col(i)+'"></div></div></button>').join('');
  const kp=(l,v)=>'<div class="kpi"><small>'+l+'</small><b>'+v+'</b></div>';
  return '<h2 style="margin:6px 0 10px">تكلفة اليوم حسب '+RFL[dg]+'</h2><div class="kpis">'+kp('إجمالي التكلفة (ريال)',money(t.a))+kp('الساعات المحتسبة',hrs(t.pm))+kp('الساعات الفعلية',hrs(t.h))+kp('الحضور',t.n)+kp('متوسط التكلفة للحاضر',t.n?money(t.a/t.n):'—')+'</div><div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-bottom:10px"><div style="margin-inline:auto">'+donut+'</div><div style="flex:1 1 300px;min-width:0">'+bars+'</div></div>'+(print?'<div>'+tb+'</div>':'<details><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">الجدول التفصيلي</summary><div class="tablebox">'+tb+'</div></details>')+'<p class="muted" style="font-size:13px;margin:8px 0 16px">'+note+'</p>';
}

$('#dCost').addEventListener('click',e=>{const b=e.target.closest('[data-job]');if(!b)return;const k=b.dataset.job;S.jobF=S.jobF===k?'':k;renderDaily()});

function labTradeTbl(rows){
  const g={};
  rows.forEach(r=>{if(r.key==='future'||r.key==='excluded')return;const k=jobOf(r.emp),o=g[k]=g[k]||{k:k,n:0,h:0,wh:0,a:0};if(r.key==='present')o.n++;o.h+=r.hours||0;o.wh+=r.wh||0;o.a+=(r.wh||0)/60*rateOf(r.emp)});
  const list=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.n-a.n||a.k.localeCompare(b.k,'ar'));
  const T=list.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,wh:a.wh+o.wh,a:a.a+o.a}),{n:0,h:0,wh:0,a:0});
  const body=list.map(o=>[o.k,o.n,hrs(o.h),hrs(o.wh),money(o.a)]);
  if(list.length>1)body.push(['الإجمالي',T.n,hrs(T.h),hrs(T.wh),money(T.a)]);
  return tbl(['المهنة','عدد العاملين','الساعات','الساعات المحتسبة','التكلفة (ريال)'],body);
}
function dayOut(sub,body){
  const doc=printHtml('تقرير الحضور اليومي',sub,body);
  if(outMode==='html')saveHtml('attendance-'+S.date+'.html',doc);else sendPdf(doc,'attendance-'+S.date+'.pdf',outMode==='wa');
}
$('#dPdf').addEventListener('click',()=>{outMode='pdf';$('#dPrint').click();outMode='html'});

/* ---------- contractor invoice ---------- */
const fm=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fh=h=>(Math.round(h*10)/10===h)?h.toFixed(1):h.toFixed(2);
const dmy=d=>{if(!d)return '';return d.split('-').reverse().join('/')};
/* one numeral system across the app: Arabic-Indic digits from Intl become Latin */
(function(){try{var F=Date.prototype.toLocaleDateString,S2=Date.prototype.toLocaleString,T=Date.prototype.toLocaleTimeString;
 var fx=function(v){return String(v).replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-0x0660)})};
 Date.prototype.toLocaleDateString=function(){return fx(F.apply(this,arguments))};
 Date.prototype.toLocaleTimeString=function(){return fx(T.apply(this,arguments))};
 Date.prototype.toLocaleString=function(){return fx(S2.apply(this,arguments))};}catch(e){}})();
const MONN_AR=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];const MONN_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];const dmyW=d=>{const p=d?String(d).slice(0,10).split('-'):[];if(p.length!==3)return dmy(d);const m=+p[1]-1;return p[2]+' '+L2(MONN_AR[m]||'',MONN_EN[m]||'')+' '+p[0]};
function invData(){
  const sup=$('#iSup').value,name=$('#iName').value.trim()||sup||((typeof EGM!=='undefined'&&EGM)?'All suppliers':''),f=$('#iFrom').value,t=$('#iTo').value,pc=parseFloat($('#iVat').value),pct=isNaN(pc)?((typeof EGM!=='undefined'&&EGM)?14:15):pc,g={},w={},pmix={},dbg={n:0,p:0,s:0,t:0,nx:0,ia:0};
  const tg=S.emps.filter(e=>e.sup&&(!sup||String(e.sup).trim()===sup));dbg.t=tg.length;dbg.nx=tg.filter(e=>e.kind!=='ext').length;dbg.ia=tg.filter(e=>e.kind==='ext'&&e.active===false).length;
  if(f&&t&&f<=t){
    const emps=invExtEmps(sup),d=parseYmd(f),end=parseYmd(t);let n=0;dbg.n=emps.length;
    while(d<=end&&n<93){
      const ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
      emps.forEach(e=>{const r=dayStatus(e,ds);if(r.key==='present'){dbg.p++;if(!(r.wh>0))dbg.s++}if(r.ext&&r.wh>0){const wk=e.id||e.code,ww=w[wk]=w[wk]||{e:e,m:0,d:0};ww.m+=r.wh;ww.d++;const pj=pjAt(e,ds);const pm=pmix[pj]=pmix[pj]||{pj:pj,m:0,d:0};pm.m+=r.wh;pm.d++;const job=(window.jobEn||function(x){return x})(e.job||'غير محدد'),rt=rateOf(e),k=job+'|'+rt,o=g[k]=g[k]||{job:job,rate:rt,m:0};o.m+=r.wh}});
      d.setDate(d.getDate()+1);n++;
    }
  }
  let lines=Object.keys(g).map(k=>{const o=g[k],h=Math.round(o.m/60*100)/100;return{job:o.job,h:h,rate:o.rate,tot:Math.round(h*o.rate*100)/100}}).sort((a,b)=>a.job.localeCompare(b.job));
  if(typeof EGM!=='undefined'&&EGM&&f&&t&&f<=t){const acc={};egInvLines(sup,f,t).forEach(function(o){
    if(o.days){const k=o.job+'|'+o.rate,a=acc[k]=acc[k]||{job:o.job,h:0,rate:o.rate,tot:0};a.h+=o.days;a.tot+=o.dayAmt}
    if(o.namt>0){const k=o.job+' (night)|'+(o.nrate||0),b=acc[k]=acc[k]||{job:o.job+' (night)',h:0,rate:o.nrate||0,tot:0};b.h+=o.nh;b.tot+=o.namt}
  });lines=Object.keys(acc).map(function(k){const a=acc[k];return{job:a.job,h:a.h,rate:a.rate,tot:Math.round(a.tot*100)/100}}).sort(function(a,b){return String(a.job).localeCompare(String(b.job),'en')})}
  let meal=null;const mm=(typeof EGM!=='undefined'&&EGM)?'':$('#iMeals').value;
  if(mm&&f&&t&&f<=t){const em=activeEmps().filter(e=>e.kind==='ext'&&!(window.__supSelf&&window.__supSelf(e.code))&&(!sup||String(e.sup||'').trim()===sup)),mc=mealCalc(em,f,t),sg=mm==='ded'?-1:1;if(mc.amt>0)meal={label:(sg<0?'Meals Deduction':'Meals Charge')+' (Breakfast/Lunch/Dinner)',val:sg*mc.amt}}
  const ded=dedCalc(lines);const dedT=ded.reduce((a,x)=>a+x.val,0);
  const sub=Math.round((lines.reduce((a,l)=>a+l.tot,0)+(meal?meal.val:0)-dedT)*100)/100,vat=Math.round(sub*pct)/100;
  return Object.assign({pmix:pmix,ws:Object.keys(w).map(k=>w[k]),dbg:dbg,sup:sup,name:name,from:f,to:t,pct:pct,lines:lines,meal:meal,ded:ded,sub:sub,vat:vat,total:Math.round((sub+vat)*100)/100},
    (typeof EGM!=='undefined'&&EGM)?(function(){const sc=egSupCfg(sup),cp=sc.cit?egCitPct():0,ct=Math.round(sub*cp)/100,si=Math.round(sc.si*100)/100,tt=Math.round((sub+vat)*100)/100,net=tt-ct;var _b={iss:sc.iss,lh:'Days / Night hrs',lr:'Rate',fmtH:x=>String(Math.round(x*100)/100),citP:cp,cit:ct,si:si,siMode:sc.siMode,net:Math.round(net*100)/100};try{Object.assign(_b,__egMoney(sub,sup,pct))}catch(_e){}return _b})():{});
}
/* ===== EG statement patch: editable rates (commission / insurance) + Arabic statement layout ===== */
(function(){
try{
if(typeof EGM==='undefined'||!EGM)return;
var DEF={comm:10,si:6.38};
var RATES_DEF={'الحرية':{comm:10,ins:6.38,tax:14},'مان باور':{comm:9,ins:6.38,tax:14},'سنسور':{comm:10,ins:2.7375,tax:14}};
var DEFR={comm:10,ins:6.38,tax:14};
function defRates(n){var k=String(n||'').trim();return RATES_DEF[k]||DEFR}
var CC_DEF=[
 {code:'25221',name:'الدرفلة',company:'panels',pct:100,depts:[]},
 {code:'26200',name:'مخازن',company:'panels',pct:50,depts:['المخازن']},
 {code:'36200',name:'مخازن مشروعات',company:'projects',pct:50,depts:['المخازن']},
 {code:'25202',name:'جوده بانلز',company:'panels',pct:100,depts:['الجودة']},
 {code:'35230',name:'الوحدات',company:'projects',pct:100,depts:['مصنع الوحدات (الكرافانات)']},
 {code:'25219',name:'بانلز ت',company:'panels',pct:100,depts:[]},
 {code:'25240',name:'بانلز',company:'panels',pct:100,depts:['مصنع البانلز']},
 {code:'25201',name:'الصيانه',company:'panels',pct:65,depts:['الصيانة']},
 {code:'35201',name:'الصيانة مشروعات',company:'projects',pct:35,depts:['الصيانة']},
 {code:'35222',name:'الدهانات',company:'projects',pct:100,depts:['مصنع الدهانات والرمال']},
 {code:'35218',name:'توسعات',company:'projects',pct:100,depts:['التوسعات']},
 {code:'35202',name:'جوده',company:'projects',pct:100,depts:[]},
 {code:'28100',name:'المالية',company:'panels',pct:50,depts:[]},
 {code:'38100',name:'المالية مشروعات',company:'projects',pct:50,depts:[]},
 {code:'28203',name:'سلامة وصحة',company:'projects',pct:100,depts:['الصحة والسلامة المهنية']},
 {code:'38201',name:'ش/إ',company:'projects',pct:100,depts:['شئون إدارية','الموارد البشرية']}
];
function invSet(){try{if(typeof S!=='undefined'&&S.cfg){S.cfg.egInv=S.cfg.egInv||{};var o=S.cfg.egInv;o.sched=o.sched||{};o.sched.panels=o.sched.panels||{s:'07:30',e:'16:00',ot:'16:30'};o.sched.projects=o.sched.projects||{s:'07:30',e:'16:00',ot:'16:30'};if(o.lateUnitMin==null)o.lateUnitMin=0;if(o.lateFactor==null)o.lateFactor=0;if(!Array.isArray(o.cc)||!o.cc.length)o.cc=JSON.parse(JSON.stringify(CC_DEF));return o}}catch(e){}return {cc:CC_DEF,sched:{panels:{s:'07:30',e:'16:00',ot:'16:30'},projects:{s:'07:30',e:'16:00',ot:'16:30'}},lateUnitMin:0,lateFactor:0}}
function ccList(){return invSet().cc||CC_DEF}
function schedFor(iss){var o=invSet();return (String(iss||'').indexOf('بانلز')>=0)?o.sched.panels:o.sched.projects}
function toMin(t){var p=String(t||'').split(':');return p.length===2?(+p[0]*60+ +p[1]):null}
function ccForDept(dept){return ccList().filter(function(c){return (c.depts||[]).indexOf(dept)>=0})}
function compOfDept(dept){var l=ccForDept(dept);if(!l.length)return '';var c=l[0].company;for(var i=1;i<l.length;i++){if(l[i].company!==c)return 'both'}return c}
try{window.__egCompOfDept=compOfDept}catch(e){}
function egIncMap(){try{var m=JSON.parse(localStorage.getItem('egInc')||'{}')||{}}catch(e){m={}}return m}
function egIncGet(code){var m=egIncMap();var v=m[String(code)];if(v==null){try{v=((S.cfg||{}).egInc||{})[String(code)]}catch(e){}}v=+v||0;return v>0?v:0}
function egIncSet(code,pct){
  var m=egIncMap();pct=+pct||0;
  if(pct>0)m[String(code)]=pct;else delete m[String(code)];
  try{localStorage.setItem('egInc',JSON.stringify(m))}catch(e){}
  try{S.cfg=S.cfg||{};S.cfg.egInc=Object.assign({},(S.cfg.egInc||{}),m);
    if(typeof needDb==='function'&&needDb()&&typeof DB!=='undefined'&&typeof safe==='function'){
      safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egInc:m}))});
    }
  }catch(e){}
}
function curIss(sup){try{var _s=document.getElementById('egIssSel');if(_s&&_s.value)return String(_s.value)}catch(e){}try{var _f=localStorage.getItem('eg_issf');if(_f)return String(_f)}catch(e){}try{var g=(store()||{})['__iss'];if(g)return String(g)}catch(e){}try{var o=document.getElementById('egIssSel');if(o&&o.value)return String(o.value);var e=document.getElementById('egIssSel2');if(e&&e.value)return String(e.value)}catch(x){}return (cfgX(sup)||{}).iss}
function ccLabel(dept){var l=ccForDept(dept);return l.length?l.map(function(c){return c.code+' '+c.name+' '+c.pct+'%'}).join(' · '):'— غير محدد'}
function money(n){var v=+n||0;return v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
function dm(iso){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||''));return m?(m[3]+'/'+m[2]+'/'+m[1]):String(iso||'')}
function store(){try{if(typeof S!=='undefined'&&S.cfg){S.cfg.egSup=S.cfg.egSup||{};return S.cfg.egSup}}catch(e){}return {}}
function cfgX(n){
  var o=store()[String(n||'')]||{},mode,val;
  var dR=defRates(n);
  if(o.siVal!=null){val=+o.siVal||0;mode=(o.siMode==='fixed')?'fixed':'rate'}
  else if(+o.si>0){val=+o.si;mode='fixed'}
  else {val=dR.ins;mode='rate'}
  return {cit:!!o.cit,iss:(String(o.iss||'').indexOf('بانلز')>=0?'ايكون بانلز':'ايكون للمشروعات'),
          comm:(o.comm==null?dR.comm:+o.comm||0),tax:(o.tax==null?dR.tax:+o.tax||0),siMode:mode,siVal:val,inc:(o.inc==null?0:+o.inc||0)};
}
function setX(n,o){
  if(!n)return;
  var m=store();
  m[n]={cit:!!o.cit,comm:+o.comm||0,tax:+o.tax||0,inc:+o.inc||0,siMode:(o.siMode==='fixed'?'fixed':'rate'),siVal:+o.siVal||0,
        si:(o.siMode==='fixed'?(+o.siVal||0):0),iss:(String(o.iss||'').indexOf('بانلز')>=0?'ايكون بانلز':'ايكون للمشروعات')};
  try{if(typeof S!=='undefined'&&S.cfg&&typeof needDb==='function'&&needDb()&&typeof DB!=='undefined')safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egSup:m}))})}catch(e){}
  try{renderInv()}catch(e){}
  return m[n];
}
window.__egCfgX=cfgX;window.__egSetX=setX;

/* ---------- accounting box on the invoice screen ---------- */
function curSup(){var e=document.getElementById('iSup');return e?e.value:''}
var _lastSup=null;
function paintBox(){if(typeof COID!=='undefined'&&COID!=='eg')return;
  var box=document.getElementById('egAcctBox');if(!box)return;
  var c=cfgX(curSup());
  var cp=document.getElementById('egCommP'),tp=document.getElementById('egTaxP'),md=document.getElementById('egSiMode'),sv=document.getElementById('egSiVal'),on=document.getElementById('egCitOn2'),iss=document.getElementById('egIssSel2');
  if(cp&&document.activeElement!==cp)cp.value=c.comm;
  if(tp&&document.activeElement!==tp)tp.value=c.tax;
  if(md)md.value=c.siMode;
  if(sv&&document.activeElement!==sv)sv.value=c.siVal;
  if(on)on.checked=!!c.cit;
  if(iss&&!iss.value)iss.value=c.iss;
  var sup=curSup();
  if(sup&&sup!==_lastSup){
    _lastSup=sup;
    try{var vt=document.getElementById('iVat');if(vt&&+vt.value!==+c.tax){vt.value=c.tax;vt.dispatchEvent(new Event('change',{bubbles:true}))}}catch(e){}
  }
  var lb=document.getElementById('egSiLbl');
  if(lb)lb.textContent=(c.siMode==='fixed')?'مبلغ التأمينات (ج.م)':'نسبة التأمينات %';
  box.style.opacity=curSup()?'1':'.45';
}
function saveBox(){
  var c=cfgX(curSup());
  var cp=document.getElementById('egCommP'),tp=document.getElementById('egTaxP'),md=document.getElementById('egSiMode'),sv=document.getElementById('egSiVal'),on=document.getElementById('egCitOn2'),iss=document.getElementById('egIssSel2');
  setX(curSup(),{cit:!!(on&&on.checked),comm:(cp?+cp.value:0)||0,tax:(tp?+tp.value:0)||0,siMode:(md&&md.value)||'rate',siVal:(sv?+sv.value:0)||0,iss:(iss&&iss.value)||c.iss});
  try{var vt=document.getElementById('iVat');if(vt&&tp&&+vt.value!==+tp.value){vt.value=+tp.value;vt.dispatchEvent(new Event('change',{bubbles:true}))}}catch(e){}
  paintBox();
}
function buildBox(){if(typeof COID!=='undefined'&&COID!=='eg')return;
  var sel=document.getElementById('iSup');if(!sel)return;
  if(document.getElementById('egAcctBox'))return;
  var old=document.getElementById('egSupBox');if(old)old.style.display='none';
  var host=sel.closest('.field')||sel.parentNode;
  var b=document.createElement('div');b.id='egAcctBox';
  b.style.cssText='grid-column:1/-1;width:100%;display:flex;flex-direction:row;flex-wrap:wrap;gap:12px;align-items:center;margin:8px 0 0;padding:9px 12px;border:1px dashed #b9c7d6;border-radius:8px;background:#f7fafd;box-sizing:border-box';
  b.innerHTML='<span style="font-size:13px;font-weight:700;color:#0b2136">بيانات المحاسبة</span>'
   +'<span style="font-size:13px;font-weight:600">عمولة التوريد %</span><input type="number" id="egCommP" min="0" max="100" step="0.01" style="width:90px;height:34px;margin:0">'
   +'<span style="font-size:13px;font-weight:600">التأمينات</span><select id="egSiMode" style="width:120px;height:34px;margin:0"><option value="rate">نسبة %</option><option value="fixed">مبلغ ثابت</option></select>'
   +'<span id="egSiLbl" style="font-size:13px;font-weight:600">نسبة التأمينات %</span><input type="number" id="egSiVal" min="0" step="0.01" style="width:110px;height:34px;margin:0">'
   +'<span style="font-size:13px;font-weight:600">ضريبة %</span><input type="number" id="egTaxP" min="0" max="100" step="0.0001" style="width:90px;height:34px;margin:0">'
   +'<label style="display:flex;gap:7px;align-items:center;font-size:13px;font-weight:600;margin:0"><input type="checkbox" id="egCitOn2" style="width:16px;height:16px;margin:0"> خصم الأرباح التجارية والصناعية (1%)</label>'
   +''
   +'<span id="egRateHint" style="font-size:11.5px;color:#5b6b7c"></span>';
  host.parentNode.insertBefore(b,host.nextSibling);
  ['egCommP','egTaxP','egSiMode','egSiVal','egCitOn2','egIssSel2'].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener('change',saveBox)});
  var _is2=document.getElementById('egIssSel2');if(_is2)_is2.addEventListener('change',function(){try{renderInv()}catch(e){}});
  document.addEventListener('change',function(e){var t=e.target;if(t&&t.classList&&t.classList.contains('egIncW')){try{egIncSet(t.getAttribute('data-egcode'),t.value);renderInv()}catch(_e){}}},true);
var _is1=document.getElementById('egIssSel');if(_is1&&!_is1.__egBound){_is1.__egBound=1;_is1.addEventListener('change',function(){try{var m=store();m['__iss']=_is1.value;var t=document.getElementById('egIssSel2');if(t)t.value=_is1.value;try{localStorage.setItem('eg_issf',_is1.value||'')}catch(e){}var iu=document.getElementById('iSup');var sp=iu?iu.value:'';if(sp&&window.__egSupSet){var sc=(window.__egSupCfg?window.__egSupCfg(sp):null)||{};window.__egSupSet(sp,{cit:!!sc.cit,si:Math.max(0,+sc.si||0),iss:_is1.value})}renderInv();var s1=document.getElementById('egIssSel');if(s1&&s1.value!==_is1.value)s1.value=_is1.value}catch(e){}});}
  sel.addEventListener('change',paintBox);
  paintBox();
}
function hint(){if(typeof COID!=='undefined'&&COID!=='eg')return;
  try{
    var h=document.getElementById('egRateHint');if(!h)return;
    var d=invData();if(!d||!d.lines||!d.lines.length){h.textContent='';return}
    h.textContent='الأساس '+money(d.base)+' · عمولة '+money(d.comm)+' · تأمينات '+money(d.siAmt)+' · شامل '+money(d.totIns)+' ج.م';
  }catch(e){}
}

/* ---------- money chain: base -> commission -> tax -> insurance ---------- */
window.__egMoney=function(base,sup,pct){
  var c=cfgX(sup),b=+base||0,pc=+pct||0;
  var comm=Math.round(b*c.comm)/100;
  var subC=Math.round((b+comm)*100)/100;
  var vat=Math.round(subC*pc)/100;
  var siAmt=(c.siMode==='fixed')?Math.round(c.siVal*100)/100:Math.round(subC*c.siVal)/100;
  var noIns=Math.round((subC+vat)*100)/100;
  var withIns=Math.round((noIns+siAmt)*100)/100;
  var citP=c.cit?(typeof egCitPct==='function'?egCitPct():1):0;
  var cit=Math.round(subC*citP)/100;
  return {base:b,commP:c.comm,comm:comm,subC:subC,vat:vat,siAmt:siAmt,siVal:c.siVal,siModeX:c.siMode,
          citP:citP,cit:cit,totNoIns:noIns,totIns:withIns,net:Math.round((withIns-cit)*100)/100,
          sub:subC,total:noIns};
};
var _renderInv=window.renderInv;
if(typeof _renderInv==='function')window.renderInv=function(){var r=_renderInv.apply(this,arguments);try{hint()}catch(e){}return r};

/* ---------- statement numbering: HR-YYYY-MM-NNN per contractor per issuing company ---------- */
function egNoStore(){try{if(typeof S!=='undefined'&&S.cfg){S.cfg.egNo=S.cfg.egNo||{};return S.cfg.egNo}}catch(e){}return {}}
function egNoKey(d){return String(d.from||'').slice(0,7)+'|'+String(d.sup||'').trim()+'|'+String(d.iss||'')}
function egNoNext(d){
  var st=egNoStore(),k=egNoKey(d),per=String(d.from||'').slice(0,7);
  var cur=(st[k]&&+st[k].seq)||0;
  var used=0;Object.keys(st).forEach(function(x){if(x.indexOf(per+'|')===0&&st[x]&&+st[x].seq)used++});
  var seq=Math.max(cur,used)+1;
  return 'HR-'+per+'-'+('00'+seq).slice(-3);
}
function egNoPeek(d){
  var own=String(d.no||'').trim();if(own)return own;
  try{
    var invs=(typeof S!=='undefined'&&S.invs)||[];
    var hit=invs.filter(function(x){
      return x.type==='contractor'&&String(x.name||'').trim()===String(d.sup||'').trim()&&x.from===d.from&&x.to===d.to;
    }).sort(function(a,b){return String(b.issuedAt||'').localeCompare(String(a.issuedAt||''))})[0];
    if(hit&&hit.no)return String(hit.no);
  }catch(e){}
  return egNoNext(d)+' (مسودة)';
}
function egNoAlloc(d){
  var st=egNoStore(),k=egNoKey(d),no=egNoPeek(d);
  st[k]={seq:((st[k]&&+st[k].seq)||0)+1,no:no};
  try{if(typeof S!=='undefined'&&S.cfg&&typeof needDb==='function'&&needDb()&&typeof DB!=='undefined')safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egNo:st}))})}catch(e){}
  return no;
}
window.__egNoPeek=egNoPeek;window.__egNoAlloc=egNoAlloc;

/* ---------- per-worker rows for the detail page ---------- */
function egWorkerIssOk(e,iss){
  if(!iss)return true;
  var c='';try{var _cf=window.__egCompOfDept;if(typeof _cf==='function')c=_cf(e&&e.dept)}catch(x){}
  if(c==='both')return true;
  var w=(c==='panels')?'ايكون بانلز':(c==='projects')?'ايكون للمشروعات':null;
  if(w)return w===iss;
  return egSupCfg(e&&e.sup?String(e.sup).trim():'').iss===iss;
}
try{window.__egWorkerIssOk=egWorkerIssOk;window.__egCurIss=curIss}catch(e){}
function egWorkerRows(sup,f,t){
  if(!f||!t||f>t)return [];
  var _iss=curIss(sup);
  var emps=activeEmps().filter(function(e){return e.kind==='ext'&&!(window.__supSelf&&window.__supSelf(e.code))&&(!sup||String(e.sup||'').trim()===sup)&&egWorkerIssOk(e,_iss)});
  var byCode={};emps.forEach(function(e){byCode[String(e.code)]=e});
  var acc={};emps.forEach(function(e){acc[String(e.code)]={e:e,days:0,dayAmt:0,nh:0,namt:0}});
  var d=parseYmd(f),end=parseYmd(t),n=0;
  while(d<=end&&n<366){
    var ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    var items=((S.punchDocs||{})[ds]||{}).items||[];items=items.concat(window.__egManItems?window.__egManItems(ds):[]);
    for(var i=0;i<items.length;i++){
      var p=String(items[i]).split('@'),code=p[0];if(!byCode[code])continue;
      var tt=egMin(p[1]);if(tt==null)continue;
      var o=acc[code];
      if(p[2]==='O'){o._outs=o._outs||{};o._outs[ds]=Math.max(o._outs[ds]||0,tt)}
      else if(p[2]==='I'){o._ins=o._ins||{};o._ins[ds]=1;o._inm=o._inm||{};o._inm[ds]=Math.min(o._inm[ds]==null?9999:o._inm[ds],tt)}
    }
    d.setDate(d.getDate()+1);n++;
  }
  var _tgt=(String(curIss(sup)||'').indexOf('بانلز')>=0)?'panels':'projects';
  return Object.keys(acc).map(function(k){
    var o=acc[k],e=o.e,dr=+e.drate||0,nr=+e.nrate||0,days=0,nh=0;
    Object.keys(o._ins||{}).forEach(function(ds){
      days++;
      var out=(o._outs||{})[ds];
      if(out!=null){var h=(window.__egNm?window.__egNm((o._inm||{})[ds],out):0)/60;if(h>0)nh+=h}
    });
    var dayAmt=days*dr,namt=nh*nr;
    var _set=invSet(),sch=schedFor(cfgX(sup).iss),s0=toMin(sch.s),s1=toMin(sch.e),grace=+((typeof S!=='undefined'&&S.cfg&&S.cfg.grace)||0);
    var lateMin=0,earlyMin=0;
    Object.keys(o._ins||{}).forEach(function(ds){
      var ins=o._ins[ds];
      var inm=(o._inm||{})[ds];
      if(s0!=null&&inm!=null&&inm<900&&inm>s0+grace)lateMin+=(inm-s0-grace);
      var out=(o._outs||{})[ds];
      if(s1!=null&&out!=null&&out>600&&out>=inm&&out<s1)earlyMin+=(s1-out);
    });
    var shiftMin=(s0!=null&&s1!=null&&s1>s0)?(s1-s0):480;
    var dedMin=lateMin+earlyMin;
    var dedAmt=Math.round(dedMin*(dr/shiftMin)*(+_set.lateFactor||0)*100)/100;
    return {code:String(e.code),name:e.name,job:e.job||'—',dept:e.dept||'—',drate:dr,manDays:(window.__egManCount?window.__egManCount(String(e.code),f,t):0),days:days,dayAmt:dayAmt,nh:nh,namt:namt,lateMin:lateMin,earlyMin:earlyMin,dedMin:dedMin,dedAmt:dedAmt,total:Math.round((dayAmt+namt-dedAmt)*100)/100,cmp:compOfDept(e.dept||'—')};
  }).filter(function(r){return !r.cmp||r.cmp==='both'||r.cmp===_tgt});
}

/* ---------- the statement layout (Arabic RTL, print clean, 2 pages) ---------- */
function egStmtB(d){
  var c=cfgX(d.sup);
  var no=egNoPeek(d);
  var issued=d.issued?dmy(d.issued):(new Date()).toLocaleDateString('en-GB');
  var proj='';try{proj=String(($('#iProj')||{}).value||'').trim()}catch(e){}
  var rows=egWorkerRows(d.sup,d.from,d.to);
  var logo='';try{var lg=document.querySelector('.logo');logo=lg?lg.src:''}catch(e){}
  var commP=+c.comm||0, siP=+c.siVal||0, taxP=+d.pct||0;
  var siLab=(c.siMode==='fixed')?'(مبلغ ثابت)':siP+'%';
  var groups={},order=[],tn=0,tdays=0;
  rows.forEach(function(r){
    var g=groups[r.dept];if(!g){g=groups[r.dept]={dept:r.dept,n:0,days:0,base:0,dayAmt:0};order.push(r.dept)}
    g.n++;g.days+=r.days;g.base+=(+r.dayAmt||0)+(+r.namt||0);g.dayAmt+=(+r.dayAmt||0);
    tn++;tdays+=r.days;
  });
  var tb=0,tcomm=0,tct=0,tins=0,ttax=0,twi=0,twn=0,tinc=0;
  var deptRows=order.map(function(k,i){
    var g=groups[k],base=g.base;
    var comm=Math.round(base*commP)/100,ct=Math.round((base+comm)*100)/100;
    var ins=(c.siMode==='fixed')?0:Math.round(ct*siP)/100;
    var tax=Math.round(ct*taxP)/100;
    var wi=Math.round((ct+ins+tax)*100)/100, wn=Math.round((ct+tax)*100)/100;
    tb+=base;tcomm+=comm;tct+=ct;tins+=ins;ttax+=tax;twi+=wi;twn+=wn;
    return '<tr><td class="num">'+(i+1)+'</td><td class="cc">'+esc(ccLabel(g.dept||''))+'</td><td class="t">'+esc(g.dept||'—')+'</td>'
      +'<td class="num">'+g.n+'</td><td class="num">'+g.days+'</td><td class="num">'+money(base)+'</td>'
      +'<td class="num">'+money(comm)+'</td><td class="num">'+money(ct)+'</td><td class="num">'+money(ins)+'</td>'
      +'<td class="num">'+money(tax)+'</td><td class="num b">'+money(wi)+'</td><td class="num">'+money(wn)+'</td></tr>';
  }).join('');
  var deptTotal='<tr class="tot"><td></td><td></td><td class="t">الإجمالي</td><td class="num">'+tn+'</td><td class="num">'+tdays+'</td>'
    +'<td class="num">'+money(tb)+'</td><td class="num">'+money(tcomm)+'</td><td class="num">'+money(tct)+'</td>'
    +'<td class="num">'+money(tins)+'</td><td class="num">'+money(ttax)+'</td><td class="num">'+money(twi)+'</td><td class="num">'+money(twn)+'</td></tr>';
  var _detArr=rows.slice().sort(function(a,b){return (b.days>0)-(a.days>0)||String(a.dept).localeCompare(String(b.dept),'ar')||__cc(a,b)}).map(function(r,i){
    var ip=egIncGet(r.code);
    tinc+=Math.round((+r.dayAmt||0)*ip)/100;
    return '<tr><td class="num">'+(i+1)+'</td><td class="num">'+esc(r.code)+'</td><td class="t">'+esc(r.name)+'</td>'
      +'<td class="t">'+esc(r.job||'—')+'</td><td class="t">'+esc(r.dept||'—')+'</td><td class="num">'+money(r.drate)+'</td>'
      +'<td class="num">'+r.days+(r.manDays?'*':'')+'</td><td class="num">'+money(r.dayAmt)+'</td><td class="num">'+money(r.namt)+'</td>'
      +'<td class="num">'+(r.lateMin||0)+'</td><td class="num">'+money(r.dedAmt)+'</td><td class="num b">'+money(r.total)+'</td>'
      +'<td><input class="egIncW" data-egcode="'+esc(r.code)+'" type="number" min="0" step="0.01" value="'+(ip||'')+'" placeholder="" style="width:14mm;border:1px solid #cfdae5;border-radius:1mm;padding:.3mm 1mm;font-size:7pt;text-align:center"><span class="egIncV num">'+(ip?ip:'')+'</span></td></tr>';
  })
  tinc=Math.round(tinc*100)/100;
  var _tman=rows.reduce(function(a,r){return a+(+r.manDays||0)},0);
  var detTotal='<tr class="tot"><td></td><td></td><td class="t">الإجمالي</td><td></td><td></td><td></td>'
    +'<td class="num">'+tdays+'</td><td class="num">'+money(tb)+'</td><td class="num">'+money(rows.reduce(function(a,r){return a+(+r.namt||0)},0))+'</td>'
    +'<td class="num">'+rows.reduce(function(a,r){return a+(+r.lateMin||0)},0)+'</td>'
    +'<td class="num">'+money(rows.reduce(function(a,r){return a+(+r.dedAmt||0)},0))+'</td>'
    +'<td class="num">'+money(tb-rows.reduce(function(a,r){return a+(+r.dedAmt||0)},0))+'</td><td class="num">'+money(tinc)+'</td></tr>';
  var hero=Math.round((twi+tinc)*100)/100;
  var incRow=(tinc>0?('<div class="row"><span class="k">حافز الالتزام</span><span class="dots"></span><span class="v num">'+money(tinc)+'</span></div>'):'');
  var css=".egsb{font-family:\"Noto Sans Arabic\",Tahoma,sans-serif;color:#16283c;-webkit-font-smoothing:antialiased;direction:rtl}\n@media print{html,body{margin:0!important;padding:0!important;background:#fff!important}}\n.egsb table thead{display:table-header-group}.egsb table tr{page-break-inside:avoid}\n@page{ size: A4 landscape; margin: 0 }\n.egsb *{ box-sizing: border-box; margin: 0; padding: 0 }\n.egsb, .egsb{ background: #fff }\n.egsb{ font-family: \"Noto Sans Arabic\", Tahoma, sans-serif; color: #16283c; -webkit-font-smoothing: antialiased }\n.egsb .page{ width: 297mm; height: 210mm; position: relative; page-break-after: always; display: flex; flex-direction: column; background: #fff }\n.egsb .page > *{ flex: 0 0 auto }\n.egsb .page:last-child{ page-break-after: auto }\n.egsb .num{ font-variant-numeric: tabular-nums; font-feature-settings: \"tnum\" 1 }\n.egsb .band{ background: #0b2136; color: #fff; padding: 4.6mm 10mm 4.2mm; display: flex; justify-content: space-between; align-items: center }\n.egsb .band .brand{ display: flex; align-items: center; gap: 3.6mm }\n.egsb .logobox{ background: #fff; border-radius: 1.2mm; padding: 1.8mm 2.4mm; display: flex; align-items: center }\n.egsb .logobox img{ height: 9mm; width: auto; display: block }\n.egsb .band .co b{ display: block; font-size: 11.4pt; font-weight: 700; line-height: 1.3; letter-spacing: -.1pt }\n.egsb .band .co span{ display: block; font-size: 7.4pt; color: #a9c2d8; margin-top: .8mm }\n.egsb .ref{ text-align: left; line-height: 1.45 }\n.egsb .ref span{ display: block; font-size: 6.8pt; color: #93aec7 }\n.egsb .ref b{ display: block; font-size: 11pt; font-weight: 700; letter-spacing: .3pt }\n.egsb .ref i{ display: block; font-style: normal; font-size: 7pt; color: #b7cbdc; margin-top: .5mm }\n.egsb .accent{ height: 1.4mm; background: #b31e2b }\n.egsb .body{ padding: 4.4mm 10mm 4.6mm; display: flex; flex-direction: column; flex: 1 }\n.egsb .head{ display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; padding-bottom: 2.4mm; border-bottom: .6pt solid #dbe4ec }\n.egsb h1{ font-size: 17pt; font-weight: 700; color: #0b2136; line-height: 1.2; letter-spacing: -.2pt }\n.egsb .head p{ font-size: 8.2pt; color: #5d6f83; margin-top: 1.4mm; line-height: 1.55 }\n.egsb .stamp{ font-size: 7.4pt; color: #64758a; text-align: left; line-height: 1.7; white-space: nowrap }\n.egsb .stamp b{ color: #0b2136; font-weight: 700 }\n.egsb .chips{ display: grid; grid-template-columns: 1.15fr 1.15fr 1.35fr .9fr; gap: 0; margin: 2.6mm 0 0 }\n.egsb .chips div{ padding: 0 3.4mm; border-inline-start: .6pt solid #e3eaf1 }\n.egsb .chips div:first-child{ border-inline-start: 0; padding-inline-start: 0 }\n.egsb .chips span{ display: block; font-size: 6.8pt; color: #8296a8; margin-bottom: .6mm }\n.egsb .chips b{ display: block; font-size: 11.4pt; font-weight: 700; color: #0b2136; line-height: 1.25 }\n.egsb .subfacts{ display: flex; gap: 0; margin: 2.4mm 0 3.2mm; font-size: 7.2pt; color: #5d6f83; border-top: .5pt solid #eef2f6; padding-top: 1.8mm }\n.egsb .subfacts > span{ padding: 0 4mm; border-inline-start: .6pt solid #e6ecf2 }\n.egsb .subfacts > span:first-child{ border-inline-start: 0; padding-inline-start: 0 }\n.egsb .subfacts i{ font-style: normal; color: #93a3b4 }\n.egsb .subfacts b{ color: #16283c; font-weight: 700 }\n.egsb table{ width: 100%; border-collapse: collapse; table-layout: fixed }\n.egsb thead th{ color: #0b2136; background: #f2f6fa; font-weight: 700; line-height: 1.3; text-align: center; vertical-align: middle; border-bottom: .6pt solid #cfdae5 }\n.egsb thead tr.grp th{ font-size: 6.9pt; color: #5d7d9b; background: #e8eff6; padding: 1mm .8mm; border-bottom: .6pt solid #cfdae5 }\n.egsb thead tr.cols th{ font-size: 7.2pt; padding: 1.7mm .8mm }\n.egsb thead th.r{ border-inline-start: .6pt solid #cfdae5 }\n.egsb tbody td{ font-size: 8pt; padding: 1.55mm .8mm; text-align: center; border-bottom: .5pt solid #e6ecf2; color: #1b2f45; line-height: 1.35 }\n.egsb tbody td.t{ text-align: right; padding-inline-start: 2mm }\n.egsb tbody td.cc{ text-align: right; font-size: 6.8pt; color: #64758a; line-height: 1.55; padding-inline-start: 2mm }\n.egsb tbody td.b{ font-weight: 700 }\n.egsb tbody tr.tot td{ background: #0b2136; color: #fff; font-weight: 700; font-size: 8.2pt; padding: 2.2mm .8mm; border-bottom: 0 }\n.egsb tbody tr.tot td.t{ color: #fff }\n.egsb tbody tr.g td{ background: #f7fafc; border-bottom: .6pt solid #dbe4ec; text-align: right; padding: 1.5mm 2mm; font-size: 7.4pt; font-weight: 700; color: #0b2136 }\n.egsb tbody tr.g td span{ font-weight: 400; color: #64758a; font-size: 7pt; margin-inline-start: 2.5mm }\n.egsb .formula{ margin-top: 2.4mm; font-size: 7.4pt; color: #4b5e72; background: #f8fafc; border-inline-start: 1.6mm solid #b31e2b; padding: 1.9mm 3mm; line-height: 1.6 }\n.egsb .formula b{ color: #0b2136; font-weight: 700 }\n.egsb .sum{ display: grid; grid-template-columns: 1fr 1.3fr; gap: 6mm; margin-top: 2.8mm; align-items: start }\n.egsb .sumlist{ display: flex; flex-direction: column; justify-content: center }\n.egsb .sumlist .row{ display: flex; align-items: baseline; gap: 2mm; font-size: 7.4pt; padding: .55mm 0; border-bottom: .5pt dotted #cdd8e3 }\n.egsb .sumlist .row:last-child{ border-bottom: 0 }\n.egsb .sumlist .k{ color: #5d6f83; white-space: nowrap }\n.egsb .sumlist .dots{ flex: 1; border-bottom: .5pt dotted #cdd8e3; transform: translateY(-.8mm) }\n.egsb .sumlist .v{ font-weight: 700; color: #16283c; white-space: nowrap }\n.egsb .sumlist .row.strong .k{ color: #0b2136; font-weight: 700 }\n.egsb .sumlist .row.strong .v{ color: #0b2136 }\n.egsb .hero{ background: #0b2136; color: #fff; border-radius: 1.4mm; padding: 3.6mm 5mm 3.4mm; display: flex; flex-direction: column; justify-content: center }\n.egsb .hero .k{ font-size: 8pt; color: #b7cbdc }\n.egsb .hero .v{ font-size: 22pt; font-weight: 700; line-height: 1.1; margin-top: 1.4mm; letter-spacing: -.3pt }\n.egsb .hero .v small{ font-size: 10pt; font-weight: 700; margin-inline-start: 1.4mm; color: #d5e2ee }\n.egsb .hero .m{ font-size: 7pt; color: #93aec7; margin-top: 1.4mm }\n.egsb .note{ font-size: 7pt; color: #7a6a33; margin-top: 2.4mm; line-height: 1.6 }\n.egsb .sign{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 16mm; margin-top: auto; padding-top: 3.5mm }\n.egsb .sign div{ border-top: .7pt solid #b9c7d4; padding-top: 2.2mm; font-size: 7.8pt; color: #46596e; display: flex; justify-content: space-between }\n.egsb .sign div i{ font-style: normal; color: #93a3b4; font-size: 6.8pt }\n.egsb .foot{ display: flex; justify-content: space-between; font-size: 6.8pt; color: #8296a8; border-top: .5pt solid #e3e9f0; padding-top: 1.8mm; margin-top: 2.8mm }\n.egsb h2{ font-size: 13pt; font-weight: 700; color: #0b2136; margin: 5mm 0 0 }\n.egsb .sumchips{ display: flex; gap: 3mm; margin: 2.6mm 0 3.6mm }\n.egsb .sumchips div{ border: .6pt solid #dbe4ec; border-radius: 1.2mm; padding: 1.5mm 3.2mm; font-size: 7.4pt; color: #5d6f83 }\n.egsb .sumchips b{ color: #0b2136; font-weight: 700; margin-inline-start: 1.2mm }\n.egsb .dense tbody td{ padding: 1.28mm .8mm; font-size: 7.5pt }\n.egsb .dense thead tr.cols th{ padding: 1.8mm .8mm; font-size: 7pt }\n.egsb .dense tbody tr.g td{ padding: 1.3mm 2mm; font-size: 7.2pt }";
  var _per=19,_chunks=[];
  for(var _i=0;_i<Math.max(1,_detArr.length);_i+=_per)_chunks.push(_detArr.slice(_i,_i+_per));
  var _totPages=_chunks.length;
  var band='<div class="band"><div class="brand"><div class="logobox">'+(logo?'<img src="'+logo+'" alt="ICON">':'')+'</div><div class="co"><b>إيكون للمباني سابقة التجهيز والكرافانات</b><span>إدارة الموارد البشرية — حساب عمالة التوريد</span></div></div>'
    +'<div class="ref"><span>مستخلص رقم</span><b>'+esc(no)+'</b><i>تاريخ الإصدار '+esc(issued)+'</i></div></div><div class="accent"></div>';
  var p1='<div class="page">'+band+'<div class="body">'
    +'<div class="head"><div><h1>مستخلص أعمال توريد عمالة</h1><p>كشف حساب عمالة المقاول عن الفترة من '+dm(d.from)+' إلى '+dm(d.to)+' — بيانات من نظام الحضور والانصراف</p></div></div>'
    +'<div class="chips"><div><span>المقاول</span><b>'+esc(d.name||d.sup||'—')+'</b></div><div><span>الشركة المُصدرة</span><b>'+esc(curIss(d.sup)||c.iss)+'</b></div><div><span>الفترة</span><b class="num">'+dm(d.from)+' — '+dm(d.to)+'</b></div><div><span>أيام الحضور</span><b class="num">'+tdays+'</b></div></div>'
    +'<div class="subfacts"><span><i>عدد العمال</i> <b class="num">'+tn+'</b></span><span><i>المشروع</i> <b>'+esc(proj||'—')+'</b></span><span><i>أساس الحساب</i> <b>يومية × أيام الحضور</b></span><span><i>العملة</i> <b>جنيه مصري</b></span></div>'
    +'<table><colgroup><col style="width:3.5%"><col style="width:13%"><col style="width:14.5%"><col style="width:4.5%"><col style="width:4.5%"><col style="width:10%"><col style="width:8.5%"><col style="width:10%"><col style="width:9.5%"><col style="width:8.5%"><col style="width:10%"><col style="width:9.5%"></colgroup>'
    +'<thead><tr class="grp"><th rowspan="2">م</th><th rowspan="2">مركز التحصيل</th><th rowspan="2">الإدارة</th><th rowspan="2">عمال</th><th rowspan="2">أيام</th><th>الأجر</th><th colspan="2" class="r">العمولة</th><th colspan="2" class="r">التأمينات والضريبة</th><th colspan="2" class="r">الإجمالي</th></tr>'
    +'<tr class="cols"><th>الإجمالي المرتب</th><th class="r">عمولة '+commP+'%</th><th>الإجمالي + العمولة</th><th class="r">تأمينات '+siLab+'</th><th>ضريبة '+taxP+'%</th><th class="r">شامل التأمينات</th><th>دون التأمينات</th></tr></thead>'
    +'<tbody>'+deptRows+deptTotal+'</tbody></table>'
    +'<div class="formula">الإجمالي المرتب = يوميات <b class="num">'+money(tb)+'</b> + إضافي (سهر) <b class="num">0.00</b> − خصم تأخير <b class="num">0.00</b> = <b class="num">'+money(tb)+' ج.م</b> &nbsp;·&nbsp; العمولة والتأمينات والضريبة تُحسب على (الإجمالي + العمولة).</div>'
    +'<div class="sum"><div class="hero"><div class="k">إجمالي الفاتورة شامل التأمينات</div><div class="v num">'+money(hero)+'<small>ج.م</small></div><div class="m">شامل العمولة والتأمينات والضريبة'+(tinc>0?' وحافز الالتزام':'')+'</div></div>'
    +'<div class="sumlist">'
    +'<div class="row"><span class="k">الإجمالي المرتب</span><span class="dots"></span><span class="v num">'+money(tb)+'</span></div>'
    +'<div class="row"><span class="k">عمولة '+commP+'%</span><span class="dots"></span><span class="v num">'+money(tcomm)+'</span></div>'
    +'<div class="row strong"><span class="k">الإجمالي + العمولة</span><span class="dots"></span><span class="v num">'+money(tct)+'</span></div>'
    +'<div class="row"><span class="k">تأمينات '+siLab+'</span><span class="dots"></span><span class="v num">'+money(tins)+'</span></div>'
    +'<div class="row"><span class="k">ضريبة '+taxP+'%</span><span class="dots"></span><span class="v num">'+money(ttax)+'</span></div>'
    +incRow
    +'<div class="row strong"><span class="k">الفاتورة دون التأمينات</span><span class="dots"></span><span class="v num">'+money(twn)+'</span></div>'
    +'</div></div>'
    +'<div class="note">مركز التحصيل لكل عامل غير مسجَّل في البرنامج بعد؛ الصفوف مجمَّعة على الإدارة. إضافي (سهر) = ساعات ما بعد 16:30 × سعر السهر، وخصم التأخير = صفر حتى تُحدَّد القاعدة.</div>'
    +'<div class="sign"><div><span>إعداد — الموارد البشرية</span><i>1</i></div><div><span>مراجعة — الحسابات</span><i>2</i></div><div><span>اعتماد — المدير المالي</span><i>3</i></div></div>'
    +'<div class="foot"><span>إيكون — مستخلص توريد عمالة · '+esc(no)+'</span><span>صفحة 1 من '+(_totPages+1)+'</span></div></div></div>';
    var p2=_chunks.map(function(chunk,ci){
    var isLast=(ci===_totPages-1);
    return '<div class="page"><div class="band" style="padding:4.6mm 10mm"><div class="brand"><div class="logobox" style="padding:1.3mm 2mm">'+(logo?'<img src="'+logo+'" style="height:7.6mm">':'')+'</div><div class="co"><b style="font-size:10pt">إيكون للمباني سابقة التجهيز والكرافانات</b><span>تفصيل عمالة المقاول '+esc(d.name||d.sup||'')+' — '+dm(d.from)+' إلى '+dm(d.to)+'</span></div></div>'
    +'<div class="ref"><span>مستخلص رقم</span><b style="font-size:10pt">'+esc(no)+'</b><i>تاريخ الإصدار '+esc(issued)+'</i></div></div><div class="accent"></div>'
    +'<div class="body"><h2>تفصيل العمال'+(ci>0?' (تابع)':'')+'</h2>'
    +'<div class="sumchips"><div>عدد العمال <b class="num">'+tn+'</b></div><div>أيام الحضور <b class="num">'+tdays+'</b></div><div>إجمالي اليوميات <b class="num">'+money(tb)+' ج.م</b></div>'+(_tman>0?'<div>منها أيام حضور يدوي معتمد <b class="num">'+_tman+'*</b></div>':'')+'</div>'
    +'<table class="dense"><colgroup><col style="width:3.2%"><col style="width:5.5%"><col style="width:22%"><col style="width:10.5%"><col style="width:15%"><col style="width:7.5%"><col style="width:4.5%"><col style="width:8.5%"><col style="width:6%"><col style="width:4.2%"><col style="width:6%"><col style="width:7.1%"><col style="width:6%"></colgroup>'
    +'<thead><tr class="cols"><th>م</th><th>الكود</th><th>الاسم</th><th>المهنة</th><th>الإدارة</th><th>اليومية</th><th>أيام</th><th>اليوميات</th><th>إضافي (سهر)</th><th>تأخير (د)</th><th>خصم تأخير</th><th>الإجمالي</th><th>حافز التزام %</th></tr></thead>'
    +'<tbody>'+chunk.join('')+(isLast?detTotal:'')+'</tbody></table>'
    +'<div class="foot"><span>إيكون — مستخلص توريد عمالة · '+esc(no)+'</span><span>صفحة '+(ci+2)+' من '+(_totPages+1)+'</span></div></div></div>';
  }).join('');
return '<style>'+css+'</style><style>.egsb tbody tr.tot td{background-color:#0b2136!important;color:#ffffff!important;border-bottom:0!important}.egsb .egIncV{display:none}@media screen{.egsb{width:100%!important;max-width:100%!important}.egsb .page{width:100%!important;height:auto!important;min-height:0!important;box-shadow:none!important}}@media print{.egsb .page{width:297mm!important;height:210mm!important}}@media print{.egsb .egIncW{display:none!important}.egsb .egIncV{display:inline!important}}.egsb .page .body{justify-content:flex-start}.egsb .page .body>h2{margin-top:0}.egsb .page .body>.sumchips{margin-top:1.6mm}</style><div class="egsb" translate="no">'+p1+p2+'</div>';
}
window.egStmtB=egStmtB;
function egStmtHtml(d){
  try{if(typeof EGM!=='undefined'&&EGM)return egStmtB(d)}catch(_eB){}
  try{var _s1=document.getElementById('egIssSel'),_cv=curIss(d&&d.sup);if(_s1&&_cv&&_s1.value!==_cv)_s1.value=_cv;if(_s1&&_s1.value){try{localStorage.setItem('eg_issf',_s1.value)}catch(e){}}}catch(e){}
  var logo='';try{var lg=document.querySelector('.logo');logo=lg?lg.src:''}catch(e){}
  var c=cfgX(d.sup);
  var no=egNoPeek(d);
  var issued=d.issued?dmy(d.issued):(new Date()).toLocaleDateString('en-GB');
  var proj='';try{proj=String(($('#iProj')||{}).value||'').trim()}catch(e){}
  var rows=egWorkerRows(d.sup,d.from,d.to);
  if(!rows.length){rows=d.ws.map(function(x){return {code:String(x.e.code),name:x.e.name,job:x.e.job||'—',dept:x.e.dept||'—',drate:rateOf(x.e),days:x.d,dayAmt:0,nh:0,namt:0,total:0}})}
  var groups={},order=[];
  rows.forEach(function(r){
    var g=groups[r.dept];if(!g){g=groups[r.dept]={dept:r.dept,n:0,days:0,base:0};order.push(r.dept)}
    g.n++;g.days+=r.days;g.base+=r.dayAmt+r.namt;
  });
  var tb=0,tcomm=0,tct=0,tins=0,ttax=0,twi=0,twn=0,tn=0,tdays=0,tinc=0;
  var gbody=order.map(function(k,i){
    var g=groups[k],base=g.base;
    var comm=Math.round(base*c.comm)/100,ct=Math.round((base+comm)*100)/100;
    var ins=(c.siMode==='fixed')?0:Math.round(ct*c.siVal)/100;
    var tax=Math.round(ct*d.pct)/100;
    var wi=Math.round((ct+ins+tax)*100)/100,nn=Math.round((ct+tax)*100)/100;
    tb+=base;tcomm+=comm;tct+=ct;tins+=ins;ttax+=tax;twi+=wi;twn+=nn;tn+=g.n;tdays+=g.days;
    return '<tr><td>'+(i+1)+'</td><td style="font-size:9px;line-height:1.35">'+esc(ccLabel(k))+'</td><td class="r">'+esc(k)+'</td><td>'+g.n+'</td><td>'+g.days+'</td><td>'+money(base)+'</td><td>'+money(comm)+'</td><td>'+money(ct)+'</td><td>'+money(ins)+'</td><td>'+money(tax)+'</td><td class="b">'+money(wi)+'</td><td>'+money(nn)+'</td></tr>';
  }).join('');
  gbody+='<tr class="tot"><td></td><td></td><td class="r">الإجمالي</td><td>'+tn+'</td><td>'+tdays+'</td><td>'+money(tb)+'</td><td>'+money(tcomm)+'</td><td>'+money(tct)+'</td><td>'+money(tins)+'</td><td>'+money(ttax)+'</td><td>'+money(twi)+'</td><td>'+money(twn)+'</td></tr>';
  var det=rows.slice().sort(function(a,b){return (b.days>0)-(a.days>0)||String(a.dept).localeCompare(String(b.dept),'ar')||__cc(a,b)}).map(function(r,i){
    return '<tr><td>'+(i+1)+'</td><td>'+esc(r.code)+'</td><td class="r">'+esc(r.name)+'</td><td>'+esc(r.job)+'</td><td class="r">'+esc(r.dept)+'</td><td>'+money(r.drate)+'</td><td>'+r.days+'</td><td>'+money(r.dayAmt)+'</td><td>'+money(r.namt)+'</td><td>'+r.lateMin+'</td><td>'+money(r.dedAmt)+'</td><td><input class="egIncW" data-egcode="'+esc(r.code)+'" type="number" min="0" step="0.01" value="'+(egIncGet(r.code)||'')+'" placeholder="0" style="width:52px;border:1px solid #c9d4e0;border-radius:4px;padding:1px 3px;font-size:10px;text-align:center"></td><td class="b">'+money(r.total)+'</td></tr>';
  }).join('');
  var siLab=(c.siMode==='fixed')?('تأمينات (مبلغ ثابت)'):('تأمينات '+c.siVal+'%');
  var commLab='عمولة '+c.comm+'%';
  var css='*{box-sizing:border-box}'
   +'.egs{font-family:Arial,Tahoma,"Segoe UI",sans-serif;color:#12263f;background:#fff;direction:rtl;width:100%;max-width:1123px;margin:0 auto}'
   +'.egs .page{padding:2% 2.2%;position:relative}'
   +'.egs .page+.page{border-top:1px dashed #c9d4e0}'
   +'.egs .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.2px solid #123a5e;padding-bottom:8px}'
   +'.egs .brand{display:flex;gap:10px;align-items:center}.egs .brand img{height:52px;width:auto}'
   +'.egs .brand .co b{display:block;font-size:15px;color:#123a5e}.egs .brand .co span{font-size:11px;color:#5b6b7c}'
   +'.egs .meta{text-align:left;font-size:11px;color:#3b4d63;line-height:1.7}.egs .meta b{color:#123a5e}'
   +'.egs h1{font-size:21px;margin:9px 0 2px;color:#123a5e}'
   +'.egs .sub{font-size:11.5px;color:#41536a;margin-bottom:8px}'
   +'.egs .facts{display:grid;grid-template-columns:repeat(4,1fr);gap:5px 16px;border:1px solid #cfd8e3;background:#f7f9fb;border-radius:6px;padding:8px 12px;margin-bottom:9px}'
   +'.egs .facts div{font-size:11px;color:#5b6b7c}.egs .facts div b{display:block;font-size:12.5px;color:#12263f;margin-top:2px}'
   +'.egs table{width:100%;border-collapse:collapse;font-size:11px}'
   +'.egs thead th{background:#e8edf3;color:#123a5e;border:1px solid #b9c6d4;padding:6px 4px;font-size:10px;font-weight:700;line-height:1.35}'
   +'.egs tbody td{border:1px solid #d3dce6;padding:5px 4px;text-align:center}'
   +'.egs tbody tr:nth-child(even) td{background:#fafbfd}'
   +'.egs tbody td.r{text-align:right}.egs tbody td.b{font-weight:700}.egs tbody td.muted{color:#9aa7b8}'
   +'.egs tr.tot td{background:#e8edf3!important;font-weight:800;color:#123a5e;border-top:2px solid #123a5e;font-size:11.5px}'
   +'.egs .formula{margin-top:7px;font-size:11px;border:1px dashed #b9c6d4;border-radius:5px;padding:8px 10px;background:#fcfdfe}'
   +'.egs .formula b{color:#123a5e}'
   +'.egs .totbox{margin-top:8px;border:1.4px solid #123a5e;border-radius:6px;padding:10px 13px;display:grid;grid-template-columns:repeat(3,1fr);gap:9px 16px}'
   +'.egs .totbox .k{font-size:10.5px;color:#5b6b7c}.egs .totbox .v{font-size:14px;font-weight:800;color:#123a5e}'
   +'.egs .totbox .hero{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;background:#eef3f8;border-radius:5px;padding:8px 12px;border-bottom:1.4px solid #123a5e}'
   +'.egs .totbox .hero .v{font-size:20px}'
   +'.egs .sign{display:flex;justify-content:space-between;gap:26px;margin-top:16px}'
   +'.egs .sign div{flex:1;font-size:11px;color:#3b4d63;border-top:1px solid #9aa7b8;padding-top:5px;text-align:center}'
   +'.egs .foot{display:flex;justify-content:space-between;font-size:9.5px;color:#7b8899;border-top:1px solid #e3e9ef;padding-top:5px;margin-top:14px}'
   +'.egs .note{font-size:10px;color:#7b6a2f;margin-top:8px}'
   +'.egs h2{font-size:15px;color:#123a5e;margin:12px 0 8px}'
   +'.egs table.dense tbody td{padding:3px 4px;font-size:10px}.egs table.dense thead th{padding:5px 4px;font-size:9.5px}'
   +'@media print{@page{size:A4 landscape;margin:5mm}body{margin:0}.egs{max-width:none}.egs .page{zoom:.92}.egs .page+.page{border-top:0;page-break-before:always}}';
  var head=function(sub){return '<div class="top"><div class="brand">'+(logo?'<img src="'+logo+'" alt="">':'')+'<div class="co"><b>إيكون للمباني سابقة التجهيز والكرافانات</b><span>'+sub+'</span></div></div><div class="meta">مستخلص رقم <b>'+esc(no)+'</b><br>تاريخ الإصدار: '+issued+'</div></div>'};
  tinc=Math.round(rows.reduce(function(a,r){return a+Math.round((+r.dayAmt||0)*egIncGet(r.code))/100},0)*100)/100;
  var p1='<div class="page">'
   +head('إدارة الموارد البشرية — حساب عمالة التوريد')
   +'<h1>مستخلص أعمال توريد عمالة</h1>'
   +'<div class="sub">كشف حساب عمالة المقاول عن الفترة من '+dm(d.from)+' إلى '+dm(d.to)+' — بيانات من نظام الحضور والانصراف</div>'
   +'<div class="facts">'
   +'<div>المقاول<b>'+esc(d.name||d.sup||'—')+'</b></div>'
   +'<div>الشركة المُصدرة<b>'+esc(curIss(d.sup)||c.iss)+'</b></div>'
   +'<div>الفترة<b>'+dm(d.from)+' — '+dm(d.to)+'</b></div>'
   +'<div>عدد العمال<b>'+tn+'</b></div>'
   +'<div>المشروع<b>'+esc(proj||'—')+'</b></div>'
   +'<div>أيام الحضور<b>'+tdays+'</b></div>'
   +'<div>أساس الحساب<b>يومية × أيام الحضور</b></div>'
   +'<div>العملة<b>جنيه مصري</b></div>'
   +'</div>'
   +'<table><thead><tr><th style="width:3%">م</th><th style="width:9%">مركز التحصيل</th><th style="width:15%">الإدارة</th><th style="width:5%">عمال</th><th style="width:5%">أيام</th><th style="width:10%">الإجمالي المرتب</th><th style="width:9%">'+commLab+'</th><th style="width:10%">الإجمالي + العمولة</th><th style="width:9%">'+siLab+'</th><th style="width:9%">ضريبة '+d.pct+'%</th><th style="width:10%">شامل التأمينات</th><th style="width:9%">دون التأمينات</th></tr></thead><tbody>'+gbody+'</tbody></table>'
   +'<div class="formula">الإجمالي المرتب = يوميات <b>'+money(tb)+'</b> + إضافي (سهر) <b>0.00</b> − خصم تأخير <b>0.00</b> = <b>'+money(tb)+' ج.م</b> &nbsp;·&nbsp; العمولة والتأمينات والضريبة تُحسب على (الإجمالي + العمولة).</div>'
   +'<div class="totbox">'
   +'<div class="hero"><div class="k">إجمالي الفاتورة شامل التأمينات</div><div class="v">'+money(twi+tinc)+' ج.م</div></div>'
   +'<div><div class="k">الإجمالي المرتب</div><div class="v">'+money(tb)+'</div></div>'
   +'<div><div class="k">'+commLab+'</div><div class="v">'+money(tcomm)+'</div></div>'
   +'<div><div class="k">الإجمالي + العمولة</div><div class="v">'+money(tct)+'</div></div>'
   +'<div><div class="k">'+siLab+'</div><div class="v">'+money(tins)+'</div></div>'
   +'<div><div class="k">ضريبة '+d.pct+'%</div><div class="v">'+money(ttax)+'</div></div>'
   +'<div><div class="k">الفاتورة دون التأمينات</div><div class="v">'+money(twn)+'</div></div>'
   +(tinc>0?('<div><div class="k">حافز الالتزام</div><div class="v">'+money(tinc)+'</div></div>'):'')
   +'</div>'
   +'<div class="note">مركز التحصيل لكل عامل غير مسجَّل في البرنامج بعد؛ الصفوف مجمَّعة على الإدارة. إضافي (سهر) = ساعات ما بعد 16:30 × سعر السهر، وخصم التأخير = صفر حتى تُحدَّد القاعدة.</div>'
   +'<div class="sign"><div>إعداد — الموارد البشرية</div><div>مراجعة — الحسابات</div><div>اعتماد — المدير المالي</div></div>'
   +'<div class="foot"><span>إيكون — مستخلص توريد عمالة · '+esc(no)+'</span><span>صفحة 1</span></div>'
   +'</div>';
  var p2='<div class="page">'
   +head('تفصيل عمالة المقاول '+esc(d.name||d.sup||'')+' — '+dm(d.from)+' إلى '+dm(d.to))
   +'<h2>تفصيل العمال</h2>'
   +'<table class="dense"><thead><tr><th style="width:3%">م</th><th style="width:6%">الكود</th><th style="width:24%">الاسم</th><th style="width:10%">المهنة</th><th style="width:17%">الإدارة</th><th style="width:8%">اليومية</th><th style="width:5%">أيام</th><th style="width:9%">اليوميات</th><th style="width:6%">إضافي (سهر)</th><th style="width:5%">تأخير (د)</th><th style="width:7%">خصم تأخير</th><th style="width:7%">حافز التزام %</th><th style="width:9%">الإجمالي</th></tr></thead><tbody>'+det
   +'<tr class="tot"><td></td><td></td><td class="r">الإجمالي</td><td></td><td></td><td></td><td>'+tdays+'</td><td>'+money(tb)+'</td><td>'+money(rows.reduce(function(a,r){return a+r.namt},0))+'</td><td>'+rows.reduce(function(a,r){return a+r.lateMin},0)+'</td><td>'+money(rows.reduce(function(a,r){return a+r.dedAmt},0))+'</td><td>'+money(tinc)+'</td><td>'+money(tb-rows.reduce(function(a,r){return a+r.dedAmt},0))+'</td></tr></tbody></table>'
   +'<div class="foot"><span>إيكون — مستخلص توريد عمالة · '+esc(no)+'</span><span>صفحة 2</span></div>'
   +'</div>';
  return '<div class="egs" translate="no"><style>'+css+'</style>'+p1+p2+'</div>';
}
window.egStmtHtml=egStmtHtml;

/* ---------- settings card: rates per contractor, cost centres, schedules, lateness unit ---------- */
function setCard(){if(typeof COID!=='undefined'&&COID!=='eg')return;
  var host=document.getElementById('p-setup');if(!host)return;
  if(document.getElementById('egInvSet'))return;
  var supNames={};Object.keys(RATES_DEF).forEach(function(n){supNames[n]=1});
  try{(S.emps||[]).forEach(function(e){if(e.sup&&e.kind==='ext')supNames[String(e.sup).trim()]=1})}catch(e){}
  var names=Object.keys(supNames).sort();
  var rates=names.map(function(n){
    var c=cfgX(n);
    return '<tr data-sup="'+esc(n)+'"><td class="r" style="font-weight:700">'+esc(n)+'</td>'
      +'<td><input class="egR" data-f="comm" type="number" min="0" step="0.0001" value="'+c.comm+'" style="width:84px"></td>'
      +'<td><select class="egR" data-f="siMode" style="width:104px"><option value="rate"'+(c.siMode==='rate'?' selected':'')+'>نسبة %</option><option value="fixed"'+(c.siMode==='fixed'?' selected':'')+'>مبلغ ثابت</option></select></td>'
      +'<td><input class="egR" data-f="siVal" type="number" min="0" step="0.0001" value="'+c.siVal+'" style="width:84px"></td>'
      +'<td><input class="egR" data-f="tax" type="number" min="0" step="0.0001" value="'+c.tax+'" style="width:84px"></td></tr>';
  }).join('');
  var cc=ccList().map(function(c,i){
    return '<tr data-i="'+i+'"><td><input class="egC" data-f="code" value="'+esc(c.code)+'" style="width:74px"></td>'
      +'<td><input class="egC" data-f="name" value="'+esc(c.name)+'" style="width:130px"></td>'
      +'<td><select class="egC" data-f="company" style="width:96px"><option value="panels"'+(c.company==='panels'?' selected':'')+'>بانلز</option><option value="projects"'+(c.company==='projects'?' selected':'')+'>مشروعات</option></select></td>'
      +'<td><input class="egC" data-f="pct" type="number" min="0" max="100" value="'+(c.pct||0)+'" style="width:64px"></td>'
      +'<td><input class="egC" data-f="depts" value="'+esc((c.depts||[]).join('، '))+'" style="width:220px" placeholder="الإدارات مفصولة بفاصلة"></td>'
      +'<td><button type="button" class="egDel" data-i="'+i+'" style="border:0;background:#fdecec;color:#a12b2b;border-radius:6px;padding:4px 8px;cursor:pointer">حذف</button></td></tr>';
  }).join('');
  var st=invSet();
  var schRow=function(k,lab){var v=st.sched[k];return '<tr data-k="'+k+'"><td class="r" style="font-weight:700">'+lab+'</td>'
    +'<td><input class="egS" data-f="s" type="time" value="'+v.s+'" style="width:110px"></td>'
    +'<td><input class="egS" data-f="e" type="time" value="'+v.e+'" style="width:110px"></td>'
    +'<td><input class="egS" data-f="ot" type="time" value="'+v.ot+'" style="width:110px"></td></tr>'};
  var card=document.createElement('div');card.id='egInvSet';card.className='card';
  card.style.cssText='margin:14px 0;padding:14px 16px';
  card.innerHTML='<h3 style="margin:0 0 4px;font-size:15px;color:#0b2136">إعدادات مستخلصات المقاولين (مصر)</h3>'
   +'<p class="muted" style="font-size:12.5px;margin:0 0 12px">النسب لكل مقاول تُحفظ داخل الفاتورة وقت الإصدار، فأي تعديل هنا لا يؤثر على الفواتير الصادرة سابقًا.</p>'
   +'<div style="font-size:13px;font-weight:700;margin:8px 0 6px">نسب كل مقاول</div>'
   +'<div class="tablebox" style="margin-bottom:14px"><table class="egSetT"><thead><tr><th>المقاول</th><th>عمولة %</th><th>التأمينات</th><th>القيمة</th><th>ضريبة %</th></tr></thead><tbody>'+rates+'</tbody></table></div>'
   +'<div style="font-size:13px;font-weight:700;margin:8px 0 6px">مراكز التكلفة وربطها بالإدارات</div>'
   +'<div class="tablebox" style="margin-bottom:6px"><table class="egSetT"><thead><tr><th>الكود</th><th>المركز</th><th>الشركة</th><th>النسبة %</th><th>الإدارات</th><th></th></tr></thead><tbody id="egCCBody">'+cc+'</tbody></table></div>'
   +'<button type="button" id="egAddCC" class="btn sm" style="margin:0 0 14px">+ مركز تكلفة</button>'
   +'<div style="font-size:13px;font-weight:700;margin:8px 0 6px">مواعيد العمل لكل شركة</div>'
   +'<div class="tablebox" style="margin-bottom:14px"><table class="egSetT"><thead><tr><th>الشركة</th><th>بداية العمل</th><th>نهاية العمل</th><th>بداية السهر</th></tr></thead><tbody>'+schRow('panels','ايكون بانلز')+schRow('projects','ايكون للمشروعات')+'</tbody></table></div>'
   +'<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px">'
   +'<span style="font-size:13px;font-weight:700">وحدة خصم التأخير (دقيقة)</span><input id="egLateUnit" type="number" min="0" step="1" value="'+(st.lateUnitMin||0)+'" style="width:90px;height:34px">'
   +'<span style="font-size:13px;font-weight:700">معامل الخصم لكل دقيقة (0 = بدون خصم حتى تُحدَّد القاعدة)</span><input id="egLateFactor" type="number" min="0" step="0.01" value="'+(st.lateFactor||0)+'" style="width:90px;height:34px">'
   +'</div>'
   +'<div style="display:flex;gap:10px;align-items:center"><button type="button" id="egSaveInvSet" class="btn sm">حفظ الإعدادات</button><span id="egSetMsg" style="font-size:12.5px;color:#1f7a45;font-weight:700"></span></div>';
  host.appendChild(card);
  card.addEventListener('click',function(ev){
    var t=ev.target;
    if(t&&t.id==='egAddCC'){
      var o=invSet();o.cc.push({code:'',name:'',company:'projects',pct:100,depts:[]});saveInvSet();return;
    }
    if(t&&t.className==='egDel'){
      var i=+t.getAttribute('data-i'),o2=invSet();o2.cc.splice(i,1);saveInvSet();return;
    }
    if(t&&t.id==='egSaveInvSet'){saveInvSet();}
  });
}
function saveInvSet(){
  var card=document.getElementById('egInvSet');if(!card)return;
  var o=invSet();
  card.querySelectorAll('tr[data-sup]').forEach(function(tr){
    var n=tr.getAttribute('data-sup'),v={};
    tr.querySelectorAll('.egR').forEach(function(el){v[el.getAttribute('data-f')]=el.value});
    var c=cfgX(n);
    setX(n,{cit:c.cit,iss:c.iss,comm:+v.comm||0,tax:+v.tax||0,siMode:v.siMode||'rate',siVal:+v.siVal||0});
  });
  var cc=[];
  card.querySelectorAll('#egCCBody tr').forEach(function(tr){
    var g=function(f){var el=tr.querySelector('[data-f="'+f+'"]');return el?el.value:''};
    var depts=String(g('depts')||'').split(/[،,]/).map(function(x){return x.trim()}).filter(Boolean);
    if(!String(g('code')).trim()&&!String(g('name')).trim())return;
    cc.push({code:String(g('code')).trim(),name:String(g('name')).trim(),company:g('company')||'projects',pct:+g('pct')||0,depts:depts});
  });
  o.cc=cc.length?cc:JSON.parse(JSON.stringify(CC_DEF));
  card.querySelectorAll('tr[data-k]').forEach(function(tr){
    var k=tr.getAttribute('data-k'),v={};
    tr.querySelectorAll('.egS').forEach(function(el){v[el.getAttribute('data-f')]=el.value});
    o.sched[k]={s:v.s,e:v.e,ot:v.ot};
  });
  var lu=document.getElementById('egLateUnit'),lf=document.getElementById('egLateFactor');
  o.lateUnitMin=lu?+lu.value||0:0;o.lateFactor=lf?+lf.value||0:0;
  try{if(typeof S!=='undefined'&&S.cfg&&typeof needDb==='function'&&needDb()&&typeof DB!=='undefined')safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg,{egInv:o,egSup:S.cfg.egSup||{}}))})}catch(e){}
  var m=document.getElementById('egSetMsg');if(m){m.textContent='تم الحفظ';setTimeout(function(){m.textContent=''},2500)}
  try{renderInv()}catch(e){}
  var old=document.getElementById('egInvSet');if(old)old.remove();
  setTimeout(setCard,50);
}
window.__egSetCard=setCard;

/* keep the box alive after re-renders / tab switches */
document.addEventListener('click',function(){setTimeout(function(){buildBox();paintBox();hint();setCard()},160)},true);
document.addEventListener('change',function(e){if(e.target&&e.target.id==='iSup')setTimeout(function(){paintBox();hint()},80)},true);
buildBox();paintBox();setTimeout(setCard,600);
}catch(e){try{console.warn('egStmtPatch',e)}catch(_){}}
})();

function invWhy(d){
  if(!d.from||!d.to||d.from>d.to)return 'حدد تاريخ البداية والنهاية (من ≤ إلى).';
  if(!d.dbg.n&&d.dbg.nx)return d.dbg.nx+' عامل مسجل لهم شركة «'+d.sup+'» لكن نوعهم «موظف». اضغط «تحويلهم لعمالة خارجية» أو غيّر النوع من «مركز التحكم ← الموظفين» ← تعديل.';
  if(!d.dbg.n&&d.dbg.ia)return 'عمال شركة «'+d.sup+'» موقوفون (غير نشطين) في «مركز التحكم ← الموظفين».';
  if(!d.dbg.n)return 'لا توجد عمالة بنوع «عمالة خارجية»'+(d.sup?' لشركة «'+d.sup+'»':'')+'. تأكد من النوع والشركة في «مركز التحكم ← الموظفين» ← تعديل.';
  if(!d.dbg.p)return 'لا توجد بصمات حضور لهذه العمالة بين '+dmy(d.from)+' و '+dmy(d.to)+'. غيّر التواريخ أو استورد البصمات.';
  return 'يوجد حضور لكن بدون ساعات: كل يوم لازم فيه بصمة حضور وبصمة انصراف.';
}
let invInit=false;
function invCmp(d){
  const m=$('#mMonth').value;if(!m)return '';
  const r=mRng(),st=monthStats(m,mFilt(),mRng()),g={};
  const add=(k,f,v)=>{const o=g[k]=g[k]||{k:k,ih:0,ia:0,mh:0,ma:0};o[f]+=v};
  d.lines.forEach(l=>{add(l.job,'ih',l.h);add(l.job,'ia',l.tot)});
  st.forEach(t=>{const k=profOf(t.emp)||'غير محدد';add(k,'mh',(t.pays?t.pm:0)/60);add(k,'ma',t.amt)});
  const l=Object.keys(g).map(k=>g[k]).sort((a,b)=>Math.abs(b.ia-b.ma)-Math.abs(a.ia-a.ma)||b.ma-a.ma);
  if(!l.length)return '';
  const sg=x=>(x>0.005?'+':'')+fm(x),sh=x=>(x>0.005?'+':'')+(Math.round(x*100)/100).toFixed(2),r2=x=>(Math.round(x*100)/100).toFixed(2);
  const T=l.reduce((a,o)=>({ih:a.ih+o.ih,mh:a.mh+o.mh,ia:a.ia+o.ia,ma:a.ma+o.ma}),{ih:0,mh:0,ia:0,ma:0});
  const rows=l.map(o=>{const x=[o.k,r2(o.ih),r2(o.mh),sh(o.ih-o.mh),fm(o.ia),fm(o.ma),sg(o.ia-o.ma)];if(Math.abs(o.ia-o.ma)>1)x._b=1;return x});
  rows.push(['الإجمالي',r2(T.ih),r2(T.mh),sh(T.ih-T.mh),fm(T.ia),fm(T.ma),sg(T.ia-T.ma)]);
  const same=d.from===m+'-'+pad(r[0])&&d.to===m+'-'+pad(Math.min(r[1],new Date(+m.slice(0,4),+m.slice(5,7),0).getDate()));
  return '<details><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">مقارنة الفاتورة بإجمالي المهن في التقرير الشهري</summary><p class="muted" style="font-size:13px;margin:0 0 8px">الفاتورة: '+dmy(d.from)+' ← '+dmy(d.to)+' · التقرير الشهري: '+m+(r[0]>1||r[1]<31?' من يوم '+r[0]+' إلى '+r[1]:'')+(same?'':' — <b>الفترتان مختلفتان</b>')+'. الصفوف المظللة فيها فرق أكبر من '+CURLBL+'. التقرير الشهري يشمل الموظفين والعمالة الخارجية حسب فلاتره (الوردية ونظام الحساب)، والفاتورة العمالة الخارجية للشركة المختارة فقط.</p><div class="tablebox" style="margin-bottom:14px">'+tbl(['المهنة','ساعات الفاتورة','ساعات الشهري','فرق الساعات','مبلغ الفاتورة','مبلغ الشهري','الفرق'],rows)+'</div></details>';
}
function invDet(d){
  if(!d.ws.length)return '';
  const ws=d.ws.slice().sort((a,b)=>String(a.e.job||'').localeCompare(String(b.e.job||''),'ar')||__ccE(a,b));
  const amt=x=>x.m/60*rateOf(x.e),exact=ws.reduce((a,x)=>a+amt(x),0),hh=ws.reduce((a,x)=>a+x.m,0);
  const rows=ws.map(x=>[x.e.name,x.e.job||'—',x.e.sup||'—',x.d,rateOf(x.e),hrs(x.m),money(amt(x))]);
  rows.push(['الإجمالي','','',ws.reduce((a,x)=>a+x.d,0),'',hrs(hh),money(exact)]);
  return '<details><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">تفاصيل العمال (للمطابقة مع التقرير الشهري)</summary><p class="muted" style="font-size:13px;margin:0 0 8px">الفترة المحسوبة: '+dmy(d.from)+' ← '+dmy(d.to)+' · '+ws.length+' عامل. إجمالي الفاتورة قبل الضريبة (بعد تقريب الساعات لكل مهنة): '+money(d.sub)+' '+CURLBL+'، والحساب الدقيق لكل عامل: '+money(exact)+' '+CURLBL+'.</p><div class="tablebox">'+tbl(['العامل','المهنة','الشركة','أيام الحضور','سعر الساعة','الساعات المحتسبة','المبلغ ('+CURLBL+')'],rows)+'</div></details>';
}
function invHtml(d){
  try{if(typeof EGM!=='undefined'&&EGM&&d&&d.lines&&d.lines.length)return egStmtHtml(d)}catch(_e){}
  const lg=$('.logo'),logo=lg?lg.src:'',B='border:1px solid #000;padding:6px 8px;',pc=+d.pct;
  const rows=d.lines.map(l=>'<tr><td style="'+B+'font-weight:700;text-align:center">'+esc(l.job)+'</td><td style="'+B+'font-weight:700;text-align:center">'+(d.fmtH||fh)(l.h)+'</td><td style="'+B+'font-weight:700;text-align:center">'+l.rate+'</td><td style="'+B+'text-align:center">'+fm(l.tot)+'</td></tr>').join('');
  const sumq=k=>(d.daily||[]).reduce((a,x)=>a+x[k],0),TD='text-align:center;';
  const drows=(d.daily||[]).map(x=>{const dt=parseYmd(x.date),fr=dt.getDay()===5,bg=fr?'background:#ffe3b3;':'',c=v=>'<td style="'+B+TD+bg+'">'+v+'</td>';return '<tr>'+c('<b>'+dt.toLocaleDateString('en-GB',{weekday:'short'})+' '+dmy(x.date).slice(0,5)+'</b>')+c(x.b)+c(fm(x.bv))+c(x.l)+c(fm(x.lv))+c(x.d)+c(fm(x.dv))+c('<b>'+fm(x.tot)+'</b>')+'</tr>'}).join('');
  const dtot=d.daily?'<tr style="background:#eee;font-weight:700">'+['Total',sumq('b'),fm(sumq('bv')),sumq('l'),fm(sumq('lv')),sumq('d'),fm(sumq('dv')),fm(sumq('tot'))].map(v=>'<td style="'+B+TD+'">'+v+'</td>').join('')+'</tr>':'';
  const tblHead=d.daily?'<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px"><thead><tr style="background:#7fb2e0"><th rowspan="2" style="'+B+'">Date</th><th colspan="2" style="'+B+'">Breakfast</th><th colspan="2" style="'+B+'">Lunch</th><th colspan="2" style="'+B+'">Dinner</th><th rowspan="2" style="'+B+'">Total (SAR)</th></tr><tr style="background:#7fb2e0">'+['Qty','Value (SAR)','Qty','Value (SAR)','Qty','Value (SAR)'].map(h=>'<th style="'+B+'">'+h+'</th>').join('')+'</tr></thead><tbody>':'<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:17px"><colgroup><col style="width:46%"><col style="width:18%"><col style="width:18%"><col style="width:18%"></colgroup><thead><tr style="background:#7fb2e0">'+[d.lo||'Occupation',d.lh||'Total Hrs',(d.lr||'Hr Rate')+' (SAR)','Total (SAR)'].map(h=>'<th style="'+B+'font-size:17px">'+h+'</th>').join('')+'</tr></thead><tbody>';
  const sm=(lab,val,sz,bg)=>'<tr style="background:'+bg+'"><td colspan="'+(d.daily?7:3)+'" style="'+B+'font-weight:700;text-align:center;font-size:'+sz+'px">'+lab+'</td><td style="'+B+'font-weight:700;text-align:center;font-size:'+sz+'px">'+val+'</td></tr>';
  return '<div style="font-family:Arial,Tahoma,sans-serif;color:#000;background:#fff;padding:26px 30px;box-sizing:border-box;direction:ltr;max-width:794px;margin:0 auto" translate="no">'
   +'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><img src="'+logo+'" style="height:72px" alt=""><div style="text-align:center;flex:1"><div style="font-size:22px;font-weight:700;direction:rtl">'+(function(){try{return localStorage.getItem('icon_co')==='eg'?'شركة ايكون للمبانى سابقة التجهيز والكرافانات':'شركة تطوير المباني الجاهزة الصناعية'}catch(e){return 'شركة تطوير المباني الجاهزة الصناعية'}}())+'</div><div style="font-size:16px;font-weight:700;margin-top:4px">'+(function(){try{return localStorage.getItem('icon_co')==='eg'?'ICON <span style="font-size:13px">Prefabricated buildings company</span>':'Tatweer <span style="font-size:13px">Prefabricated buildings company</span>'}catch(e){return 'Tatweer <span style="font-size:13px">Prefabricated buildings company</span>'}}())+'</div></div><div style="width:72px"></div></div>'
   +(d.no?'<div style="display:flex;justify-content:space-between;font-size:15px;font-weight:700;margin-top:14px"><span>Invoice No.: '+esc(d.no)+'</span><span>Issue Date: '+dmy(d.issued)+'</span></div>':'')+'<div style="font-size:22px;font-weight:700;margin-top:16px;line-height:1.6">'+(d.sl||'Supplier Name :')+' <span style="display:inline-block;min-width:240px;border-bottom:2px solid #000;padding:0 14px;font-size:24px;color:#000">'+esc(d.name||'')+'</span></div>'
   +'<div style="text-align:center;font-size:19px;font-weight:700;margin:8px 0 16px">Date : From '+dmy(d.from)+' To '+dmy(d.to)+'</div>'
   +tblHead+(d.daily?drows+dtot:rows)+(d.meal?sm(d.meal.label,fm(d.meal.val)+' SAR',17,'#fff'):'')
   +(d.noVat?sm(d.lt||'Total Invoice',fm(d.total)+' SAR',20,'#eee'):sm((d.lt?d.lt+' Without VAT':'Total Invoice Supplier Without VAT'),fm(d.sub)+' SAR',17,'#eee')+sm('VAT '+pc+'%',fm(d.vat)+' SAR',17,'#fff')+sm((d.lt?d.lt+' Including VAT':'Total Invoice Including VAT'),fm(d.total)+' SAR',20,'#eee'))+'</tbody></table>'
   +'<div style="display:flex;justify-content:space-between;font-size:18px;font-weight:700;margin-top:70px"><span>Supplier Approval</span><span>HR &amp; Admin</span>'+(d.noPM?'':'<span>Project Manager</span>')+'</div></div>';
}
let iProjAuto=true;
document.addEventListener('change',function(e){var s=e.target&&e.target.closest&&e.target.closest('#iProj');if(!s)return;iProjAuto=false;try{renderInv()}catch(err){}});
function renderInv(){
  const sel=$('#iSup');if(!sel)return;
  if(!invInit){const ks=Object.keys(S.punchDocs||{}).sort();if(ks.length){const L=ks[ks.length-1];$('#iFrom').value=L.slice(0,8)+'01';$('#iTo').value=L;invInit=true}}
  const tg=S.emps.filter(e=>e.sup),nx=tg.filter(e=>e.kind!=='ext'),sups=supNames(),badSup=badSupWorkers(),cur=sel.value;
  $('#iHint').textContent=invSupHint(tg,nx,badSup);
  sel.innerHTML='<option value="">كل العمالة الخارجية</option>'+sups.map(x=>'<option>'+esc(x)+'</option>').join('');
  try{const _nm=document.getElementById('iName');if(_nm){const _cur=String(_nm.value||'');const _keep=(_cur&&sups.indexOf(_cur)<0)?_cur:'';_nm.innerHTML='<option value="">بدون مقاول</option>'+sups.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+(_keep?'<option value="'+esc(_keep)+'">'+esc(_keep)+' (محفوظ)</option>':'');if(_cur&&(sups.indexOf(_cur)>=0||_keep))_nm.value=_cur;else if(sups.length)_nm.value=sups[0];}}catch(_e){}
  if(sups.indexOf(cur)>=0)sel.value=cur;
  const box=$('#iPrev');
  const d=invData();try{dedDraw()}catch(e){}
  try{const ps=$('#iProj');if(ps){pjFill('#iProj',L2('بدون مشروع','No project'));const mk=Object.keys(d.pmix||{});if(iProjAuto&&!ps.value&&mk.length===1)ps.value=mk[0]}}catch(e){}
  try{const nt=$('#iProjNote'),ps=$('#iProj');if(nt&&ps&&!((typeof COID!=='undefined')&&COID==='eg')){const v=String(ps.value||'').trim();
    nt.innerHTML=v?'<span style="color:#1f7a45">✓ '+esc(L2('ستُحتسب الفاتورة على مشروع: ','This invoice will be charged to project: '))+esc(v)+'</span>'
      :'<span style="color:#c2332b">⚠ '+esc(L2('يجب تحديد المشروع قبل الإصدار','Choose the project before issuing'))+'</span>'}
    const mk=Object.keys(d.pmix||{});
    if(mk.length>1&&ps&&nt){nt.innerHTML+='<div style="margin-top:4px;color:#8a5a00;font-weight:700">'+esc(L2('هذه الفترة موزعة على أكثر من مشروع: ','This period is split across more than one project: '))+mk.map(k=>esc(k)+' — '+esc(hrs(d.pmix[k].m))).join(' · ')+'</div>'}}catch(e){}
  $('#iFix').hidden=!(d.dbg.nx>0)||(isViewer()&&!isFull());
  $('#iReg').textContent=dupTxt(invFind('contractor',d.name,d.from,d.to));
  $('#iDet').innerHTML=invCmp(d)+invDet(d);try{invApvLine()}catch(e){}try{$('#iRec').innerHTML=invRecon(d)}catch(e){}
  box.innerHTML=d.lines.length?invHtml(d):'<div class="empty" style="color:#333">'+esc(invWhy(d))+'</div>';
  try{invApplyLock()}catch(e){}
}
$('#iSup').addEventListener('change',()=>{const _n=$('#iName'),_v=$('#iSup').value;if(_n&&_v&&Array.prototype.some.call(_n.options,o=>o.value===_v))_n.value=_v;renderInv()});
['#iFrom','#iTo','#iVat','#iName','#iMeals'].forEach(q=>['change','input'].forEach(ev=>$(q).addEventListener(ev,renderInv)));
function invPdf(wa){
  const d=invData();if(!d.lines.length){toast(invWhy(d));return}
  sendPdf('<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}</style></head><body>'+invHtml(d)+'</body></html>','invoice-'+(d.name||'all').replace(/[^\w\u0600-\u06FF-]+/g,'_')+'-'+d.to+'.pdf',wa,true);
}
$('#iSend').addEventListener('click',invSendApproval);
$('#iPdf').addEventListener('click',()=>issueInv('contractor',invData(),$('#iPdf'),'إصدار وتحميل PDF'));
$('#iDraft').addEventListener('click',()=>invPdf(false));

/* ---------- Egypt: labels of the monthly panel that are KSA-specific ---------- */
(function(){
  if(typeof EGM==='undefined'||!EGM)return;
  function fix(){
    try{
      var ths=document.querySelectorAll('#p-monthly thead th');
      for(var i=0;i<ths.length;i++){
        var t=(ths[i].textContent||'').trim();
        if(t==='الساعات المحتسبة (الجمعة ×2)')ths[i].textContent='الساعات المحتسبة';
        if(t==='المحتسبة (عمالة خارجية)')ths[i].textContent='الساعات المحتسبة';
      }
      var ps=document.querySelectorAll('#p-monthly p.muted');
      for(var j=0;j<ps.length;j++){
        var x=ps[j].textContent||'';
        if(x.indexOf('الجمعة بالمضاعف')>=0)ps[j].textContent='غ = غياب، إ = إجازة، م = مأمورية، س = سفر. في مصر: اليومية تُحسب ليوم فيه بصمة دخول، والسهر بالساعات الكاملة بعد 16:30 (الخروج 16:30 أو أقل = صفر سهر). دخول بدون خروج = يومية بدون سهر وبتتحسب بصمة ناقصة.';
        if(x.indexOf('العطلة الأسبوعية والإجازات الرسمية لا تُحسب غياباً')>=0)ps[j].textContent='الجمعة عطلة أسبوعية ولا تُحسب غياباً. الأيام التي لا بصمات مستوردة لها لا تُحتسب غياباً.';
      }
    }catch(e){}
  }
  fix();
  setTimeout(fix,1500);
  document.addEventListener('change',function(){setTimeout(fix,80)},true);
})();

/* ---------- monthly interactive dashboard ---------- */
function mDashHtml(m){
  const g=mGk(),key=t=>((g==='job'?profOf(t.emp):t.emp[g])||'غير محدد'),all=EGM?egMonthRows(m,mRng()):monthStats(m,e=>empFilter($('#mShift').value,$('#mPay').value)(e)&&mKindOk(e)&&mSupOk(e),mRng()),ck=S.mCostKind||'',base=ck?all.filter(t=>(t.emp.kind==='ext')===(ck==='ext')):all,grp={};
  const mkB=(v,l)=>'<button class="btn sm'+(ck===v?' primary':'')+'" data-mck="'+v+'" aria-pressed="'+(ck===v)+'">'+l+'</button>';
  const kindBtns='<div class="dnav">'+mkB('staff',L2('المعينون','Hired'))+mkB('ext',L2('العمالة الخارجية','External labor'))+'</div>';
  base.forEach(t=>{const k=key(t),o=grp[k]=grp[k]||{k:k,n:0,h:0,a:0,pr:0};o.n++;o.h+=t.tot;o.a+=t.amt;o.pr+=t.present||0});
  const list=Object.keys(grp).map(k=>grp[k]).sort((a,b)=>b.a-a.a||b.h-a.h);
  if(!list.length)return '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px"><h2 style="font-size:17px">'+(ck?(ck==='ext'?L2('التكلفة — العمالة الخارجية','Cost — external labor'):L2('التكلفة — المعينين','Cost — hired')):L2('التكلفة حسب الوظيفة','Cost by profession'))+'</h2>'+kindBtns+'</div><div class="empty">لا توجد بيانات لهذه الفئة.</div>';
  const useA=list.some(o=>o.a>0),val=o=>useA?o.a:o.h,mx=Math.max.apply(null,list.map(val).concat([1]));
  const top='<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px"><h2 style="font-size:17px">'+(useA?'التكلفة':'الساعات')+' حسب '+RFL[g]+(useA&&EGM?' ('+EG_CUR+')':'')+'</h2>'+kindBtns+(S.mJobF?'<div class="dnav"><span class="pill" style="--c:var(--accent)">'+esc(S.mJobF)+'</span><button class="btn sm" data-mj="'+esc(S.mJobF)+'">إلغاء التصفية</button></div>':'<span class="muted" style="font-size:13px">اضغط على وظيفة لتصفية التقرير</span>')+'</div>';
  const rows=list.map(o=>'<button class="pbar mb" data-mj="'+esc(o.k)+'" aria-pressed="'+(S.mJobF===o.k)+'"><span class="pb-n">'+esc(o.k)+' <small class="muted">· '+o.n+'</small></span><span class="pb-t"><i style="width:'+Math.max(2,val(o)/mx*100)+'%;background:var(--accent)"></i></span><span class="pb-v">'+(EGM?o.pr+' يوم':hrs(o.h))+'</span><span class="pb-c">'+(o.a>0?money(o.a):'—')+'</span></button>').join('');
  const st=base.filter(t=>!S.mJobF||key(t)===S.mJobF),r=mRng(),ym=m.split('-').map(Number),days=[];
  for(let i=r[0];i<=r[1];i++)days.push({i:i,v:st.reduce((a,t)=>a+(EGM?((t.dm[i-1]&&t.dm[i-1].k==='present')?1:0):((t.dm[i-1]&&t.dm[i-1].m)||0)),0),f:new Date(ym[0],ym[1]-1,i).getDay()===5});
  const dm=Math.max.apply(null,days.map(x=>x.v).concat([1]));
  const trend='<div class="muted" style="font-size:12px;padding:12px 4px 4px">'+(EGM?'الحضور اليومي (عدد العمال)':'الساعات اليومية')+'</div><div style="display:flex;gap:3px;align-items:flex-end;height:72px;padding:0 4px">'+days.map(x=>'<div title="يوم '+x.i+': '+(EGM?x.v+' حاضر':hrs(x.v)+' ساعة')+'" style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%"><div style="width:100%;height:'+(x.v?Math.max(3,Math.round(x.v/dm*60)):0)+'px;background:'+(x.f?'#d99a1c':'var(--accent)')+';border-radius:2px 2px 0 0;opacity:'+(x.v?1:.2)+'"></div><small class="muted" style="font-size:9px;line-height:12px">'+x.i+'</small></div>').join('')+'</div>';
  return top+'<div class="card" style="padding:6px 14px 10px;margin-bottom:16px">'+rows+trend+'</div>';
}
$('#mDash').addEventListener('click',e=>{
  const g=e.target.closest('[data-mg]'),j=e.target.closest('[data-mj]'),k=e.target.closest('[data-mck]');
  if(k){const v=k.dataset.mck;S.mCostKind=(S.mCostKind===v?'':v);renderMonthly();return}
  if(g){S.mG=g.dataset.mg;S.mJobF='';renderMonthly();return}
  if(j){const kk=j.dataset.mj;S.mJobF=S.mJobF===kk?'':kk;renderMonthly()}
});
$('#mJobs').addEventListener('click',e=>{
  const b=e.target.closest('[data-jk]');if(!b)return;
  const v=b.dataset.jk;S.mjKind=(S.mjKind===v?'':v);renderMonthly();
});

/* ---------- monthly profession summary + invoice link ---------- */
function jobsTbl(st,print){
  const jk=(!print&&S.mjKind)||'';
  if(jk)st=st.filter(t=>(t.emp.kind==='ext')===(jk==='ext'));
  const jkTitle='إجمالي كل مهنة'+(jk?(jk==='ext'?L2(' — العمالة الخارجية',' — external labor'):L2(' — المعينين',' — hired')):'');
  const jkB=print?'':'<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:6px 0 10px"><h2 style="margin:0;font-size:17px">'+jkTitle+'</h2><div class="dnav">'+['staff','ext'].map(v=>'<button class="btn sm'+(jk===v?' primary':'')+'" data-jk="'+v+'" aria-pressed="'+(jk===v)+'">'+(v==='staff'?L2('المعينون','Hired'):L2('العمالة الخارجية','External labor'))+'</button>').join('')+'</div></div>';
  if(EGM){
    const gg={};st.forEach(t=>{const k=profOf(t.emp)||'غير محدد',o=gg[k]=gg[k]||{k:k,n:0,pr:0,d:0,nh:0,nA:0,a:0};if(!isExcl(t.emp))o.n++;o.pr+=t.present||0;o.d+=t.dayAmt||0;o.nh+=t.nh||0;o.nA+=t.namt||0;o.a+=t.amt||0});
    const l2=Object.keys(gg).map(k=>gg[k]).sort((a,b)=>b.a-a.a||b.pr-a.pr);if(!l2.length)return '';
    const T2=l2.reduce((a,o)=>({n:a.n+o.n,pr:a.pr+o.pr,d:a.d+o.d,nh:a.nh+o.nh,nA:a.nA+o.nA,a:a.a+o.a}),{n:0,pr:0,d:0,nh:0,nA:0,a:0});
    const rows2=l2.map(o=>[o.k,o.n,o.pr,money(o.d),nh2(o.nh),money(o.nA),money(o.a)]);rows2.push(['الإجمالي',T2.n,T2.pr,money(T2.d),nh2(T2.nh),money(T2.nA),money(T2.a)]);
    const tb2=tbl(['الوظيفة / المهنة','عدد العمال','أيام الحضور','اليوميات ('+EG_CUR+')','ساعات السهر','قيمة السهر ('+EG_CUR+')','الإجمالي ('+EG_CUR+')'],rows2);
    return print?'<style>.cmp th,.cmp td{padding:2px 8px!important;font-size:11px}</style><h2>إجمالي كل مهنة</h2><div class="cmp">'+tb2+'</div>':jkB+'<div class="tablebox" style="margin-bottom:16px">'+tb2+'</div>';
  }
  const g={};st.forEach(t=>{const k=profOf(t.emp)||'غير محدد',o=g[k]=g[k]||{k:k,n:0,h:0,pm:0,a:0};if(!isExcl(t.emp))o.n++;o.h+=t.tot;o.pm+=t.pays?t.pm:0;o.a+=t.amt});
  const l=Object.keys(g).map(k=>g[k]).sort((a,b)=>b.a-a.a||b.h-a.h);if(!l.length)return '';
  const T=l.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,pm:a.pm+o.pm,a:a.a+o.a}),{n:0,h:0,pm:0,a:0});
  const rows=l.map(o=>[o.k,o.n,hrs(o.h),hrs(o.pm),money(o.a)]);rows.push(['الإجمالي',T.n,hrs(T.h),hrs(T.pm),money(T.a)]);
  const tb=tbl(['الوظيفة / المهنة','عدد العمال','إجمالي الساعات','الساعات المحتسبة','التكلفة (ريال)'],rows);
  return print?'<style>.cmp th,.cmp td{padding:2px 8px!important;font-size:11px}</style><h2>إجمالي كل مهنة</h2><div class="cmp">'+tb+'</div>':jkB+'<div class="tablebox" style="margin-bottom:16px">'+tb+'</div>';
}
function syncInv(){
  const m=$('#mMonth').value;if(!m)return;
  const r=mRng(),y=+m.slice(0,4),mo=+m.slice(5,7),last=new Date(y,mo,0).getDate();
  $('#iFrom').value=m+'-'+pad(r[0]);$('#iTo').value=m+'-'+pad(Math.min(r[1],last));
  renderInv();
}
$('#iSync').addEventListener('click',syncInv);
let fixArm=false,fixT=null;
$('#iFix').addEventListener('click',async()=>{
  if(!needDb())return;
  const sup=$('#iSup').value,list=S.emps.filter(e=>e.sup&&(!sup||String(e.sup).trim()===sup)&&e.kind!=='ext'),b=$('#iFix');
  if(!list.length)return;
  if(!fixArm){fixArm=true;b.textContent='تأكيد: تحويل '+list.length+' عامل لعمالة خارجية';clearTimeout(fixT);fixT=setTimeout(()=>{fixArm=false;b.textContent='تحويلهم لعمالة خارجية'},6000);return}
  fixArm=false;b.textContent='تحويلهم لعمالة خارجية';
  for(const e of list){const d=Object.assign({},e);delete d.id;d.kind='ext';if(!await safe(()=>DB.collection('employees').doc(e.id).set(d)))break}
  toast('تم التحويل');
});
$('#mInv').addEventListener('click',()=>{syncInv();setTab('inv')});

/* ---------- meals report ---------- */
let mealInit=false;
const MC0={b:5,l:10,d:5,vat:0,rest:'',ex:[]};
S.mc=S.mc||Object.assign({},MC0);
function mcToUi(){const c=S.mc,set=(q,v)=>{const el=$(q);if(el&&document.activeElement!==el)el.value=v};set('#gPb',c.b);set('#gPl',c.l);set('#gPd',c.d);set('#gVat',c.vat)}
function mcFromUi(){S.mc=Object.assign({},S.mc,{b:+$('#gPb').value||0,l:+$('#gPl').value||0,d:+$('#gPd').value||0,vat:+$('#gVat').value||0,rest:($('#gRest')?$('#gRest').value:''),ex:Array.isArray(S.mc.ex)?S.mc.ex:[]})}
let mcT=null;
function mcSave(){clearTimeout(mcT);mcT=setTimeout(()=>{if(!isViewer()&&DB)safe(()=>DB.doc('settings/meals').set(S.mc))},700)}
function mealCalc(emps,f,t){
  const c=S.mc||MC0,P={b:+c.b||0,l:+c.l||0,d:+c.d||0},cnt={b:0,l:0,d:0},W={},bd={},key=e=>e.id||e.code;let days=0;
  if(f&&t&&f<=t){
    const d=parseYmd(f),end=parseYmd(t);let n=0;
    while(d<=end&&n<93){
      const ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),ex=(c.ex||[]).filter(x=>x.d===ds),all=ex.some(x=>x.m==='all');
      const ms=['b','l','d'].filter(m=>P[m]>0&&!all&&!ex.some(x=>x.m===m));
      if(ms.length)emps.forEach(e=>{if(dayStatus(e,ds).key==='present'){const w=W[key(e)]=W[key(e)]||{e:e,days:0,b:0,l:0,d:0};w.days++;days++;ms.forEach(m=>{w[m]++;cnt[m]++});const o=bd[ds]=bd[ds]||{b:0,l:0,d:0};ms.forEach(m=>{o[m]++})}});
      d.setDate(d.getDate()+1);n++;
    }
  }
  const rows=Object.keys(W).map(k=>W[k]);rows.forEach(w=>{w.amt=Math.round((w.b*P.b+w.l*P.l+w.d*P.d)*100)/100});
  return{byDay:Object.keys(bd).sort().map(k=>({date:k,b:bd[k].b,l:bd[k].l,d:bd[k].d})),rows:rows,cnt:cnt,P:P,days:days,amt:Math.round((cnt.b*P.b+cnt.l*P.l+cnt.d*P.d)*100)/100};
}
function mealData(){
  const _f=$('#gFrom'),_t=$('#gTo'),_s=$('#gSup');
  if(!_f||!_t||!_s)return{byDay:[],rows:[],f:'',t:'',rest:'',days:0,cnt:{b:0,l:0,d:0},P:{b:0,l:0,d:0},total:0,all:0,pct:0};   /* v2764 */
  const f=_f.value,t=_t.value,sup=_s.value,emps=activeEmps().filter(e=>e.kind==='ext'&&(!sup||String(e.sup||'').trim()===sup));
  const mc=mealCalc(emps,f,t),cm=(a,b)=>String(a||'').localeCompare(String(b||''),'ar');
  mc.rows.sort((a,b)=>cm(a.e.sup,b.e.sup)||cm(a.e.job,b.e.job)||__ccE(a,b));
  return{byDay:mc.byDay,f:f,t:t,rest:($('#gRest')?$('#gRest').value:(S.mc.rest||'')),rows:mc.rows,days:mc.days,cnt:mc.cnt,P:mc.P,total:mc.amt,all:emps.length,pct:+S.mc.vat||0};
}
function mealTbl(d){
  const rows=d.rows.map((w,i)=>[i+1,w.e.name,w.e.job||'—',w.e.sup||'—',w.days,w.b,w.l,w.d,fm(w.amt)]);
  const tt=['','الإجمالي','','',d.days,d.cnt.b,d.cnt.l,d.cnt.d,fm(d.total)];tt._b=1;rows.push(tt);
  return tbl(['م','العامل','المهنة','شركة التوريد','أيام الحضور','فطار','غداء','عشاء','المبلغ ('+CURLBL+')'],rows);
}
function mealDayTbl(d){
  const r2=x=>Math.round(x*100)/100,rows=d.byDay.map(x=>{const t=parseYmd(x.date);return[dmy(x.date)+' · '+t.toLocaleDateString('ar-EG',{weekday:'long'}),x.b,fm(x.b*d.P.b),x.l,fm(x.l*d.P.l),x.d,fm(x.d*d.P.d),fm(r2(x.b*d.P.b+x.l*d.P.l+x.d*d.P.d))]});
  const tt=['الإجمالي',d.cnt.b,fm(d.cnt.b*d.P.b),d.cnt.l,fm(d.cnt.l*d.P.l),d.cnt.d,fm(d.cnt.d*d.P.d),fm(d.total)];
  rows.push(tt);
  return tbl(['اليوم','فطار (عدد)','فطار (قيمة)','غداء (عدد)','غداء (قيمة)','عشاء (عدد)','عشاء (قيمة)','إجمالي اليوم'],rows);
}
function mealInv(d){
  const L=[['Breakfast','b'],['Lunch','l'],['Dinner','d']].filter(x=>d.cnt[x[1]]>0).map(x=>({job:x[0],h:d.cnt[x[1]],rate:d.P[x[1]],tot:Math.round(d.cnt[x[1]]*d.P[x[1]]*100)/100}));
  const pc=d.pct,sub=Math.round(L.reduce((a,l)=>a+l.tot,0)*100)/100,vat=Math.round(sub*pc)/100;
  const r2=x=>Math.round(x*100)/100,daily=d.byDay.map(x=>({date:x.date,b:x.b,bv:r2(x.b*d.P.b),l:x.l,lv:r2(x.l*d.P.l),d:x.d,dv:r2(x.d*d.P.d),tot:r2(x.b*d.P.b+x.l*d.P.l+x.d*d.P.d)}));
  return{daily:daily,noPM:true,name:d.rest,from:d.f,to:d.t,pct:pc,lines:L,sub:sub,vat:vat,total:Math.round((sub+vat)*100)/100,noVat:!pc,lo:'Meal',lh:'Total Qty',lr:'Unit Price',lt:'Total Meals Invoice',sl:'Restaurant Name :',fmtH:x=>String(x)};
}

const MSRC={data:null,key:'',busy:false,err:'',ts:0};
function msrcMode(){const e=$('#gSrc');return e&&e.value==='meals'}
function msrcKey(){const _f=$('#gFrom'),_t=$('#gTo');if(!_f||!_t)return '';return (_f.value||'')+'|'+(_t.value||'')}
function msrcEnsure(force){
  const _f=$('#gFrom'),_t=$('#gTo');if(!_f||!_t)return;   /* v2764: عناصر شاشة الوجبات متشالة في وضع الموظف */
  const f=_f.value,t=_t.value;
  if(!f||!t||f>t||MSRC.busy||!window.IK||!IK.token||!IK.token()||!IK.rpc)return;
  const k=f+'|'+t;if(!force&&MSRC.key===k&&MSRC.data&&Date.now()-MSRC.ts<30000)return;
  if(!force&&MSRC.key===k&&MSRC.err&&Date.now()-MSRC.ts<30000)return;
  MSRC.busy=true;MSRC.err='';
  Promise.race([IK.rpc('att_meals_src',{p_token:IK.token(),p_from:f,p_to:t}),new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),15000))]).then(r=>{
    if(r&&r.ok){MSRC.data=r;MSRC.err=''}else{MSRC.data=null;MSRC.err='تعذر قراءة أعداد برنامج الوجبات'}
  }).catch(()=>{MSRC.data=null;MSRC.err='تعذر الاتصال ببرنامج الوجبات'}).then(()=>{MSRC.key=k;MSRC.ts=Date.now();MSRC.busy=false;if(msrcKey()===k){try{renderMealOut()}catch(e){}try{renderMeal()}catch(e){}}else msrcEnsure()});
}
function msrcReady(){return !!(MSRC.data&&MSRC.key===msrcKey())}
function mealInvSrc(){
  const _f=$('#gFrom'),_t=$('#gTo'),f=_f?_f.value:'',t=_t?_t.value:'',r2=x=>Math.round(x*100)/100,n=v=>+v||0;   /* v2764 */
  const base={noPM:true,name:($('#gRest')?$('#gRest').value:(S.mc.rest||'')),from:f,to:t,pct:0,vat:0,noVat:true,src:'meals',lo:'Meal',lh:'Total Qty',lr:'Unit Price',lt:'Total Meals Invoice',sl:'Restaurant Name :',fmtH:x=>String(x)};
  if(!msrcReady())return Object.assign(base,{daily:[],lines:[],sub:0,total:0});
  const D=MSRC.data,pr=D.prices||{},P={b:n(pr.breakfast),l:n(pr.lunch),d:n(pr.dinner)},cnt={b:0,l:0,d:0},daily=[];
  Object.keys(D.days||{}).sort().forEach(k=>{if(k<f||k>t)return;const x=D.days[k]||{},b=n(x.breakfast),l=n(x.lunch),d=n(x.dinner);cnt.b+=b;cnt.l+=l;cnt.d+=d;
    if(b||l||d)daily.push({date:k,b:b,bv:r2(b*P.b),l:l,lv:r2(l*P.l),d:d,dv:r2(d*P.d),tot:r2(b*P.b+l*P.l+d*P.d)})});
  const lines=[['Breakfast','b'],['Lunch','l'],['Dinner','d']].filter(x=>cnt[x[1]]>0).map(x=>({job:x[0],h:cnt[x[1]],rate:P[x[1]],tot:r2(cnt[x[1]]*P[x[1]])}));
  const sub=r2(lines.reduce((a,l)=>a+l.tot,0));
  return Object.assign(base,{daily:daily,lines:lines,sub:sub,total:sub});
}
function curMealInv(d){return msrcMode()?mealInvSrc():mealInv(d||mealData())}
function renderMeal(){
  try{msrcEnsure()}catch(e){}
  try{const nt=$('#gSrcNote');if(nt)nt.textContent=msrcMode()?(MSRC.busy?'جاري قراءة أعداد برنامج الوجبات...':MSRC.err||(msrcReady()?'بأسعار برنامج الوجبات (شاملة الضريبة)، بدون سطر ضريبة منفصل':'')):''}catch(e){}
  const sel=$('#gSup');if(!sel)return;
  if(!$('#gFrom')||!$('#gTo'))return;   /* v2764 */
  try{renderMealOut()}catch(e){}
  if(!mealInit){
    mcToUi();
    const ks=Object.keys(S.punchDocs||{}).sort();
    if(ks.length){const L=ks[ks.length-1];$('#gFrom').value=L.slice(0,8)+'01';$('#gTo').value=L;mealInit=true}
  }
  const sups=Array.from(new Set(S.emps.filter(e=>e.kind==='ext'&&e.sup).map(e=>String(e.sup).trim()).filter(Boolean))).sort(),cur=sel.value;
  sel.innerHTML='<option value="">كل العمالة الخارجية</option>'+sups.map(x=>'<option>'+esc(x)+'</option>').join('');
  if(sups.indexOf(cur)>=0)sel.value=cur;
  const ML={all:'كل الوجبات',b:'فطار',l:'غداء',d:'عشاء'};
  $('#gExList').innerHTML=(S.mc.ex&&S.mc.ex.length)?'أيام مستثناة: '+S.mc.ex.map((x,i)=>'<span class="pill" style="--c:var(--accent);margin-inline-end:6px">'+dmy(x.d)+' · '+ML[x.m]+' <button class="btn sm" style="padding:0 6px;box-shadow:none" data-exdel="'+i+'">✕</button></span>').join(''):'لا توجد أيام مستثناة.';
  const d=mealData(),box=$('#gPrev');
  $('#gReg').textContent=dupTxt(invFind('meals',d.rest,d.f,d.t));
  if(!d.rows.length){box.innerHTML='<div class="empty">'+(d.all?'لا توجد وجبات للعمالة الخارجية في الفترة '+dmy(d.f)+' ← '+dmy(d.t)+'. غيّر التواريخ أو الأسعار أو الاستثناءات، أو استورد البصمات.':'لا توجد عمالة بنوع «عمالة خارجية».')+'</div>';return}
  const kp=(l,v)=>'<div class="kpi"><small>'+l+'</small><b>'+v+'</b></div>';
  box.innerHTML='<div class="kpis">'+kp('عدد العمال',d.rows.length)+kp('إجمالي أيام الحضور',d.days)+kp('عدد الوجبات',d.cnt.b+d.cnt.l+d.cnt.d)+kp('المبلغ المستحق للمطعم',fm(d.total)+' '+CURLBL+'')+'</div>'
   +'<p style="margin:0 0 10px">يُحوَّل مبلغ <b>'+fm(d.total)+' '+CURLBL+'</b>'+(d.rest?' إلى مطعم <b>'+esc(d.rest)+'</b>':'')+' عن الفترة '+dmy(d.f)+' ← '+dmy(d.t)+'.</p>'
   +'<details open style="margin:12px 0"><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">الفاتورة المختصرة</summary><div class="tablebox" style="background:#fff">'+invHtml(curMealInv(d))+'</div></details>'
   +'<details open style="margin:12px 0"><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">إجمالي الوجبات اليومي</summary><div class="tablebox">'+mealDayTbl(d)+'</div></details>'
   +'<details><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">تفصيل كل عامل</summary><div class="tablebox">'+mealTbl(d)+'</div></details>';
}
function mealInvPdf(wa){
  const d=mealData(),v=curMealInv(d);if(msrcMode()&&!msrcReady()){toast(MSRC.err||'جاري قراءة أعداد برنامج الوجبات، حاول بعد لحظات');msrcEnsure(true);return}if(!v.lines.length){toast('لا توجد وجبات لإنشاء الفاتورة');return}
  sendPdf(invWrap(invHtml(v)),'meals-invoice-'+d.t+'.pdf',wa,true);
}
function mealPdf(wa){
  const d=mealData();if(!d.rows.length){toast('لا توجد وجبات لإنشاء التقرير');return}
  const body='<p style="font-size:14px"><b>عدد العمال: '+d.rows.length+' &nbsp;|&nbsp; أيام الحضور: '+d.days+' &nbsp;|&nbsp; فطار '+d.cnt.b+' × '+fm(d.P.b)+' · غداء '+d.cnt.l+' × '+fm(d.P.l)+' · عشاء '+d.cnt.d+' × '+fm(d.P.d)+' &nbsp;|&nbsp; المبلغ المستحق للمطعم: '+fm(d.total)+' '+CURLBL+'</b></p>'
   +'<p style="font-size:14px">يُحوَّل مبلغ '+fm(d.total)+' '+CURLBL+''+(d.rest?' إلى مطعم «'+esc(d.rest)+'»':'')+' عن الفترة '+dmy(d.f)+' ← '+dmy(d.t)+'.</p><h2>إجمالي الوجبات اليومي</h2>'+mealDayTbl(d)
   +'<p style="margin-top:46px;font-size:14px">اعتماد المدير: ................................ &nbsp;&nbsp;&nbsp;&nbsp; استلام المطعم: ................................</p>';
  sendPdf(printHtml('تقرير الوجبات','الفترة '+dmy(d.f)+' ← '+dmy(d.t)+(d.rest?' · '+d.rest:''),body),'meals-'+d.t+'.pdf',wa);
}
['#gPb','#gPl','#gPd','#gRest','#gVat'].forEach(q=>$(q).addEventListener('input',()=>{mcFromUi();mcSave();renderMeal();renderInv()}));
['#gSup','#gFrom','#gTo'].forEach(q=>['change','input'].forEach(ev=>$(q).addEventListener(ev,renderMeal)));
$('#gExAdd').addEventListener('click',()=>{
  const dt=$('#gExDate').value,m=$('#gExMeal').value;if(!dt)return;
  if(!Array.isArray(S.mc.ex))S.mc.ex=[];
  if(S.mc.ex.some(x=>x.d===dt&&x.m===m)){toast('الاستثناء مضاف بالفعل');return}
  S.mc.ex.push({d:dt,m:m});S.mc.ex.sort((a,b)=>a.d.localeCompare(b.d)||a.m.localeCompare(b.m));mcSave();renderMeal();renderInv();
});
$('#gExList').addEventListener('click',e=>{const b=e.target.closest('[data-exdel]');if(!b)return;S.mc.ex.splice(+b.dataset.exdel,1);mcSave();renderMeal();renderInv()});
$('#gPdf').addEventListener('click',()=>mealPdf(false));
$('#gInvPdf').addEventListener('click',()=>{if(msrcMode()&&!msrcReady()){toast(MSRC.err||'جاري قراءة أعداد برنامج الوجبات، حاول بعد لحظات');msrcEnsure(true);return}issueInv('meals',curMealInv(),$('#gInvPdf'),'إصدار الفاتورة المختصرة PDF')});
$('#gSrc').addEventListener('change',()=>{msrcEnsure(true);renderMeal()});
$('#gInvDraft').addEventListener('click',()=>mealInvPdf(false));
$('#gSync').addEventListener('click',()=>{const m=$('#mMonth').value;if(!m)return;const r=mRng(),last=new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();$('#gFrom').value=m+'-'+pad(r[0]);$('#gTo').value=m+'-'+pad(Math.min(r[1],last));renderMeal()});

/* ---------- invoice register ---------- */
S.invs=S.invs||[];
const invWrap=h=>'<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}</style></head><body>'+h+'</body></html>';
const invFind=(type,name,f,t)=>(S.invs||[]).filter(x=>x.type===type&&(x.name||'')===(name||'')&&x.from===f&&x.to===t).sort((a,b)=>String(b.issuedAt).localeCompare(String(a.issuedAt)));
function nextNo(type){
  const pre=type==='meals'?'MEAL':'ICON',y=new Date().getFullYear();let mx=0;
  (S.invs||[]).forEach(x=>{if(x.type===type&&x.year===y)mx=Math.max(mx,+x.seq||0)});
  try{
    const pre2=pre+'-'+y+'-';
    (((S.cfg||{}).egVoid)||[]).forEach(function(no){
      no=String(no||'');
      if(no.indexOf(pre2)===0){const q=+no.slice(pre2.length);if(q>mx)mx=q}
    });
  }catch(e){}
  const n=mx+1;return{no:pre+'-'+y+'-'+String(n).padStart(3,'0'),seq:n,year:y};
}
const dupTxt=l=>l.length?'⚠ صدرت فاتورة لنفس الاسم والفترة: رقم '+l.map(x=>x.no+' ('+dmy(String(x.issuedAt).slice(0,10))+')').join('، ')+'. الإصدار مرة أخرى ينشئ فاتورة جديدة برقم جديد.':'';
let issueArm='';
async function issueInv(type,d,btn,label){
  if(type==='contractor'&&supIsPerson(d&&d.name)){toast(L2('اسم موظف معين وليس مقاولاً — اختر شركة التوريد الصحيحة','A permanent employee is not a contractor — pick the right supplier'));return}
  if(!d.lines.length){toast(type==='meals'?'لا توجد أيام حضور لإنشاء الفاتورة':invWhy(d));return}
  if(type==='contractor'&&!((typeof COID!=='undefined')&&COID==='eg')){
    const pv=$('#iProj')?String($('#iProj').value||'').trim():'';
    if(!pv){toast(L2('حدد المشروع الذي تُحتسب عليه الفاتورة قبل الإصدار','Choose the project this invoice is charged to before issuing'));try{$('#iProj').focus()}catch(e){};return}
  }
  const apr0=invFind(type,d.name||'',d.from,d.to).filter(x=>invSt(x)==='approved')[0];
  if(apr0){toast('توجد فاتورة معتمدة لنفس الفترة ('+apr0.no+'). ألغِ اعتمادها أولاً لإصدار غيرها.');return}
  if(!needDb())return;
  const name=d.name||'',dup=invFind(type,name,d.from,d.to),key=type+'|'+name+'|'+d.from+'|'+d.to;
  if(dup.length&&issueArm!==key){
    issueArm=key;btn.textContent='تأكيد: إصدار فاتورة جديدة';toast('يوجد فاتورة مصدرة لنفس الفترة. اضغط مرة أخرى للتأكيد');
    setTimeout(()=>{if(issueArm===key){issueArm='';btn.textContent=label}},9000);return;
  }
  issueArm='';btn.textContent=label;
  const _egN=(type==='contractor'&&typeof EGM!=='undefined'&&EGM&&typeof egNoAlloc==='function')?egNoAlloc(d):null;
  const n=_egN?{no:_egN,seq:0,year:+String(d.from||'').slice(0,4)}:nextNo(type),rec={id:n.no,no:n.no,seq:n.seq,year:n.year,type:type,name:name,proj:(type==='contractor'&&$('#iProj')?$('#iProj').value:''),from:d.from,to:d.to,pct:d.pct,sub:d.sub,vat:d.vat,total:d.total,lines:d.lines.map(l=>({job:l.job,h:l.h,rate:l.rate,tot:l.tot})),cit:d.cit,citP:d.citP,net:d.net,issuedAt:new Date().toISOString(),by:AUTH.user?AUTH.user.u:''};
  if(d.meal)rec.meal=d.meal;if(d.ded&&d.ded.length)rec.ded=d.ded;if(d.lo)rec.lbl={lo:d.lo,lh:d.lh,lr:d.lr};if(d.daily)rec.daily=d.daily;if(d.noPM)rec.noPM=true;if(d.src)rec.src=d.src;if(typeof EGM!=='undefined'&&EGM){rec.iss=d.iss;rec.commP=d.commP;rec.comm=d.comm;rec.taxP=d.pct;rec.subC=d.subC;rec.siAmt=d.siAmt;rec.siVal=d.siVal;rec.siModeX=d.siModeX;rec.totIns=d.totIns;rec.totNoIns=d.totNoIns;rec.base=d.base;rec.citP=d.citP;}
  if(!await safe(()=>DB.collection('invoices').doc(rec.id).set(rec)))return;
  S.invs=(S.invs||[]).filter(x=>x.id!==rec.id).concat([rec]);
  renderInvLog();renderInv();renderMeal();try{renderPest()}catch(e){}
  invPdfRec(rec);
}
function recToD(r){
  const d={name:r.name==='—'?'':r.name,from:r.from,to:r.to,pct:r.pct,lines:r.lines,sub:r.sub,vat:r.vat,total:r.total,no:r.no,issued:String(r.issuedAt).slice(0,10)};
  if(r.type==='meals')Object.assign(d,{noVat:!r.pct,lh:'Total Days',lr:'Day Rate',lt:'Total Meals Invoice',sl:'Restaurant Name :',fmtH:x=>String(x)});
  d.apv=r.apv||'';d.st=invSt(r);if(r.cit!=null){d.cit=r.cit;d.citP=r.citP;d.net=r.net}d.apvBy=r.apvBy||'';d.apvAt=r.apvAt||'';if(r.ded)d.ded=Array.isArray(r.ded)?r.ded:[r.ded];if(r.meal)d.meal=r.meal;if(r.lbl)Object.assign(d,r.lbl);if(r.daily)d.daily=r.daily;if(r.noPM)d.noPM=true;
  return d;
}
function invPeek(r){
  try{
    var old=document.getElementById('invPeek');if(old)old.remove();
    var html='';
    try{html=invHtml(recToD(r))}catch(e){html=''}
    if(!html){toast('تعذر عرض الفاتورة');return}
    var ov=document.createElement('div');ov.id='invPeek';
    ov.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(10,20,35,.55);display:flex;flex-direction:column;padding:12px';
    var bar=document.createElement('div');
    bar.style.cssText='display:flex;gap:8px;align-items:center;justify-content:space-between;background:#fff;border-radius:10px;padding:8px 12px;margin-bottom:8px';
    bar.innerHTML='<b style="font-size:14px">فاتورة '+esc(r.no||'')+'</b>';
    var acts=document.createElement('div');acts.style.cssText='display:flex;gap:8px';
    var pr=document.createElement('button');pr.className='btn sm primary';pr.type='button';pr.textContent='PDF / طباعة';
    pr.onclick=function(){try{invPdfRec(r)}catch(e){}};
    var cl=document.createElement('button');cl.className='btn sm';cl.type='button';cl.textContent='إغلاق';
    cl.onclick=function(){ov.remove()};
    acts.appendChild(pr);acts.appendChild(cl);bar.appendChild(acts);
    var body=document.createElement('div');
    body.style.cssText='flex:1;overflow:auto;background:#fff;border-radius:10px;padding:10px';
    body.innerHTML=html;
    ov.appendChild(bar);ov.appendChild(body);
    document.body.appendChild(ov);
    ov.addEventListener('click',function(e){if(e.target===ov)ov.remove()});
  }catch(e){toast('تعذر عرض الفاتورة')}
}
function invPdfRec(r){sendPdf(invWrap(invHtml(recToD(r))),'invoice-'+r.no+'.pdf',false,true)}
function invPjCell(x){
  if(x.type!=='contractor')return '';
  if((typeof COID!=='undefined')&&COID==='eg')return '';
  const cur=String(x.proj||'').trim();
  if(isAdminUser())return '<div style="font-size:11px;margin-top:3px"><select data-iproj="'+esc(x.id)+'" data-nt style="font-size:11px;max-width:150px">'+pjOpts(cur,L2('بدون مشروع','No project'))+'</select></div>';
  return '<div class="muted" style="font-size:11px;margin-top:3px">'+esc(cur||L2('بدون مشروع','No project'))+'</div>';
}
function egRegWire(){
  try{
    ['lIss','lSup','lSt','lFrom','lTo','lType'].forEach(function(id){
      var el=document.getElementById(id);
      if(el&&!el.__egW){el.__egW=1;el.addEventListener('change',function(){try{renderInvLog()}catch(e){}})}
    });
    var c=document.getElementById('lClear');
    if(c&&!c.__egW){c.__egW=1;c.addEventListener('click',function(){
      ['lIss','lSup','lSt','lFrom','lTo'].forEach(function(id){var e=document.getElementById(id);if(e)e.value=''});
      var t=document.getElementById('lType');if(t)t.value='';
      try{renderInvLog()}catch(e){}
    })}
  }catch(e){}
}
document.addEventListener('click',function(){setTimeout(egRegWire,120)},true);
setTimeout(egRegWire,600);
function renderInvLog(){
  const b=$('#lBody');if(!b)return;
  const t=$('#lType').value,all=S.invs||[];
  const _ls=$('#lSup');if(_ls){const cur=_ls.value;const names=Array.from(new Set(all.map(x=>String(x.name||'').trim()).filter(Boolean))).sort();_ls.innerHTML='<option value="">الكل</option>'+names.map(n=>'<option>'+esc(n)+'</option>').join('');if(names.indexOf(cur)>=0)_ls.value=cur;}
  const _li=$('#lIss');if(_li){const cur=_li.value;const names=Array.from(new Set(all.map(x=>String(x.iss||'').trim()).filter(Boolean))).sort();const h='<option value="">الكل</option>'+names.map(n=>'<option>'+esc(n)+'</option>').join('');if(_li.dataset.k!==h){_li.innerHTML=h;_li.dataset.k=h;_li.value=names.indexOf(cur)>=0?cur:''}}
  const _iss=($('#lIss')||{}).value||'',_sup=($('#lSup')||{}).value||'',_st=($('#lSt')||{}).value||'',_f=($('#lFrom')||{}).value||'',_e=($('#lTo')||{}).value||'';
  const list=all.filter(x=>{
    try{if(typeof COID!=='undefined'&&COID==='eg'&&x&&x.type==='meals')return false}catch(_e){}
    if(t&&x.type!==t)return false;
    if(_iss&&String(x.iss||'')!==_iss)return false;
    if(_sup&&String(x.name||'').trim()!==_sup)return false;
    if(_st&&invSt(x)!==_st)return false;
    if(_f&&String(x.from||'')<_f)return false;
    if(_e&&String(x.to||'')>_e)return false;
    return true;
  }).sort((a,c)=>String(c.issuedAt).localeCompare(String(a.issuedAt)));
  const dk=x=>x.type+'|'+x.name+'|'+x.from+'|'+x.to,cnt={};all.forEach(x=>{cnt[dk(x)]=(cnt[dk(x)]||0)+1});
  const tot=list.reduce((a,x)=>a+(+x.total||0),0),kp=(l,v)=>'<div class="kpi"><small>'+l+'</small><b>'+v+'</b></div>';
  $('#lKpi').innerHTML='<div class="kpis">'+kp('عدد الفواتير',list.length)+kp('إجمالي الفواتير ('+CURLBL+')',money(tot))+'</div>';
  b.innerHTML=list.map(x=>{
    const st=invSt(x),pj=invPjCell(x);
    return '<tr data-invid="'+esc(x.id||'')+'">'
     +'<td class="no"><b>'+esc(x.no)+'</b>'+(cnt[dk(x)]>1?' <span title="أكثر من فاتورة لنفس الفترة">\u26a0</span>':'')+'<div class="sub">'+(x.type==='meals'?'وجبات':'مقاول')+'</div></td>'
     +'<td class="who"><div class="nm">'+esc(x.name)+'</div><div class="sub">'+esc(x.iss||'—')+'</div>'+pj+'</td>'
     +'<td class="per"><span dir="ltr">'+dmy(x.from)+' \u2192 '+dmy(x.to)+'</span></td>'
     +'<td class="num">'+money(x.sub)+'</td>'
     +'<td class="num">'+money(x.vat)+'</td>'
     +'<td class="num tot">'+money(x.total)+'</td>'
     +'<td class="dt">'+dmy(String(x.issuedAt).slice(0,10))+'<div class="sub">'+esc(x.by||'')+'</div></td>'
     +'<td class="st"><div class="stbox">'+(x.type==='contractor'?apvPill(x)+(st==='approved'&&apvStamp(x)?'<span class="stamp">'+apvStamp(x)+'</span>':'')+(st==='draft'?'<button class="btn sm" data-ist="reviewed|'+esc(x.id)+'">إرسال للمراجعة</button>':(st==='reviewed'?(canApvInv()?'<button class="btn sm primary" data-ist="approved|'+esc(x.id)+'">اعتماد</button>':'<span class="muted">بانتظار الاعتماد</span>'):(isAdminUser()?'<button class="btn sm danger" data-ist="draft|'+esc(x.id)+'" data-rev="1">إلغاء الاعتماد</button>':''))):'—')+'</div></td>'
     +'<td class="pay"><div class="paybox"></div></td>'
     +'<td class="acts"><button class="btn sm" data-ipdf="'+esc(x.id)+'">PDF</button><button class="btn sm" data-idel="'+esc(x.id)+'">حذف</button>'+(canApvInv()?'<button class="btn sm" data-ifiles="'+esc(x.id)+'"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="vertical-align:-1px;margin-inline-end:4px"><path d="M21.4 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>مرفقات</button>':'')+'</td>'
     +'</tr>';
  }).join('')||'<tr><td colspan="10" class="empty">لا توجد فواتير مطابقة للفلاتر.</td></tr>';
}

/* ---------- invoice attachments (scans) : separate table, token-checked on the server ---------- */
const ifTok=()=>(window.IK&&IK.token&&IK.token())||TOKEN||'';
function ifPanel(){
  let p=document.getElementById('ifPanel');if(p)return p;
  const b=document.getElementById('lBody');if(!b)return null;
  const t=b.closest('table');if(!t)return null;
  p=document.createElement('div');p.id='ifPanel';p.style.cssText='margin-top:10px';
  t.insertAdjacentElement('afterend',p);return p;
}
let ifCur='';
async function ifLoad(id){
  const p=ifPanel();if(!p)return;ifCur=id;
  const rec=(S.invs||[]).find(x=>x.id===id)||{};
  const approved=invSt(rec)==='approved';
  p.innerHTML='<div class="card" style="padding:12px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
    +'<b>مرفقات الفاتورة '+esc(rec.no||'')+'</b><span class="muted" id="ifCnt"></span><span style="flex:1"></span>'
    +(approved?'<span class="muted">الفاتورة معتمدة: لا يمكن حذف مرفق</span>'
              :'<label class="btn sm" style="cursor:pointer">إضافة مسح/صورة<input id="ifInp" type="file" accept="image/*,application/pdf" multiple style="display:none"></label>')
    +'<button class="btn sm" id="ifAll">تحميل كل المرفقات</button></div>'
    +'<div id="ifList" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px"></div></div>';
  const inp=document.getElementById('ifInp');if(inp)inp.addEventListener('change',()=>ifUpload(id,inp.files));
  const al=document.getElementById('ifAll');if(al)al.addEventListener('click',()=>ifDownloadAll(id));
  await ifListLoad(id,approved);
}
async function ifListLoad(id,approved){
  const box=document.getElementById('ifList');if(!box)return;
  let r=null;try{r=await IK.rpc('att_inv_file_list',{p_token:ifTok(),p_inv_id:id})}catch(e){}
  if(!r||!r.ok){box.innerHTML='<span class="muted">'+(r&&r.err==='perm'?'لا تملك صلاحية عرض المرفقات':'تعذر تحميل المرفقات')+'</span>';return}
  const fs=r.files||[];
  const c=document.getElementById('ifCnt');if(c)c.textContent=fs.length?'('+fs.length+' من 8)':'';
  box.innerHTML=fs.length?fs.map(f=>'<span class="pill" style="--c:#0b2136;display:inline-flex;gap:6px;align-items:center">'+esc(f.name)
    +' <small>'+Math.round((+f.size||0)/1024)+'KB</small>'
    +' <button class="btn sm" data-ifget="'+f.id+'" style="padding:0 6px">فتح</button>'
    +(approved?'':'<button class="btn sm danger" data-ifdel="'+f.id+'" style="padding:0 6px">✕</button>')+'</span>').join('')
    :'<span class="muted">لا توجد مرفقات بعد.</span>';
}
function ifBlobUrl(b64,mime){
  const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u],{type:mime||'image/jpeg'}));
}
async function ifOpen(fid){
  let r=null;try{r=await IK.rpc('att_inv_file_get',{p_token:ifTok(),p_id:+fid})}catch(e){}
  if(!r||!r.ok){toast(r&&r.err==='perm'?'لا تملك صلاحية فتح المرفق':'تعذر فتح المرفق');return}
  const w=window.open(ifBlobUrl(r.data,r.mime),'_blank');
  if(!w)toast('تعذر فتح المرفق في نافذة جديدة');
}
async function ifDel(fid){
  if(!confirm('حذف هذا المرفق؟'))return;
  let r=null;try{r=await IK.rpc('att_inv_file_del',{p_token:ifTok(),p_id:+fid})}catch(e){}
  if(!r||!r.ok){toast(r&&r.err==='approved'?'الفاتورة معتمدة: لا يمكن حذف المرفق':(r&&r.err==='perm'?'لا تملك صلاحية':'تعذر حذف المرفق'));return}
  toast('تم حذف المرفق');if(ifCur)ifLoad(ifCur);
}
function ifCompress(file){
  return new Promise(res=>{
    if(!/^image\//.test(file.type||'')){res({ok:(+file.size||0)<=900000,raw:true});return}
    const fr=new FileReader();
    fr.onload=()=>{const img=new Image();
      img.onload=()=>{const max=1600;let w=img.width,h=img.height;
        if(w>max||h>max){const k=Math.min(max/w,max/h);w=Math.round(w*k);h=Math.round(h*k)}
        const cv=document.createElement('canvas');cv.width=w;cv.height=h;
        cv.getContext('2d').drawImage(img,0,0,w,h);
        let q=0.72,url=cv.toDataURL('image/jpeg',q);
        while(url.length>820000&&q>0.35){q-=0.1;url=cv.toDataURL('image/jpeg',q)}
        res({ok:url.length<=900000,data:url.split(',')[1],mime:'image/jpeg',
             name:String(file.name||'scan').replace(/\.[^.]+$/,'')+'.jpg',size:Math.round(url.length*0.75)});
      };
      img.onerror=()=>res({ok:false});
      img.src=fr.result;
    };
    fr.onerror=()=>res({ok:false});
    fr.readAsDataURL(file);
  });
}
async function ifUpload(id,files){
  const arr=[...files].slice(0,8);if(!arr.length)return;
  let done=0,err='';
  for(const f of arr){
    const c=await ifCompress(f);
    if(!c.ok){err='big';continue}
    let payload=c.data,mime=c.mime,name=c.name,size=c.size;
    if(c.raw){
      payload=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(',')[1]||'');fr.onerror=()=>r('');fr.readAsDataURL(f)});
      mime=f.type||'application/pdf';name=f.name||'scan.pdf';size=+f.size||0;
    }
    if(!payload){err='read';continue}
    let r=null;try{r=await IK.rpc('att_inv_file_put',{p_token:ifTok(),p_inv_id:id,p_name:name,p_mime:mime,p_size:size,p_data:payload})}catch(e){}
    if(r&&r.ok)done++;else err=(r&&r.err)||'net';
  }
  if(done)toast('تم رفع '+done+' مرفق');
  if(err==='limit')toast('الحد 8 مرفقات لكل فاتورة');
  else if(err==='big')toast('حجم الملف كبير: الحد نحو 600 كيلوبايت بعد الضغط');
  else if(err==='perm')toast('لا تملك صلاحية إضافة مرفقات');
  else if(err==='approved')toast('الفاتورة معتمدة');
  else if(err&&!done)toast('تعذر رفع المرفق');
  if(ifCur)ifLoad(ifCur);
}
async function ifDownloadAll(id){
  let l=null;try{l=await IK.rpc('att_inv_file_list',{p_token:ifTok(),p_inv_id:id})}catch(e){}
  if(!l||!l.ok||!(l.files||[]).length){toast('لا توجد مرفقات');return}
  let n=0;
  for(const f of l.files){
    let r=null;try{r=await IK.rpc('att_inv_file_get',{p_token:ifTok(),p_id:f.id})}catch(e){}
    if(!r||!r.ok)continue;
    const a=document.createElement('a');a.href=ifBlobUrl(r.data,r.mime);a.download=f.name||('scan-'+f.id);
    document.body.appendChild(a);a.click();a.remove();n++;
    await new Promise(z=>setTimeout(z,450));
  }
  toast('تم تنزيل '+n+' ملف');
}
document.addEventListener('click',e=>{
  const f=e.target.closest('[data-ifiles]');if(f){ifLoad(f.dataset.ifiles);return}
  const g=e.target.closest('[data-ifget]');if(g){ifOpen(g.dataset.ifget);return}
  const d=e.target.closest('[data-ifdel]');if(d){ifDel(d.dataset.ifdel);return}
});

$('#lType').addEventListener('change',renderInvLog);
let delArm='';
$('#lBody').addEventListener('click',async e=>{
  const p=e.target.closest('[data-ipdf]'),d=e.target.closest('[data-idel]');
  const _row=e.target.closest('tr[data-invid]');
  if(_row&&!e.target.closest('button')&&!p&&!d){const _r=(S.invs||[]).find(x=>x.id===_row.getAttribute('data-invid'));if(_r){try{invPeek(_r)}catch(_e){try{invPdfRec(_r)}catch(_e2){}};return}}
  if(p){const r=(S.invs||[]).find(x=>x.id===p.dataset.ipdf);if(r)invPdfRec(r);return}
  if(d){
    const id=d.dataset.idel;
    if(delArm!==id){delArm=id;d.textContent='تأكيد الحذف';setTimeout(()=>{if(delArm===id){delArm='';renderInvLog()}},5000);return}
    delArm='';if(!needDb())return;
    const rr0=(S.invs||[]).find(x=>x.id===id);
    if(rr0&&invSt(rr0)==='approved'){toast('الفاتورة معتمدة: ألغِ الاعتماد أولاً لحذفها');return}
    if(rr0&&rr0.no){try{S.cfg=S.cfg||{};S.cfg.egVoid=((S.cfg.egVoid)||[]).filter(function(n){return n!==rr0.no}).concat([rr0.no]);if(typeof needDb==='function'&&needDb()&&typeof DB!=='undefined'&&typeof safe==='function'){safe(function(){return DB.doc('settings/main').set(Object.assign({},S.cfg))})}}catch(e){}}
    if(await safe(()=>DB.collection('invoices').doc(id).delete())){S.invs=(S.invs||[]).filter(x=>x.id!==id);renderInvLog();renderInv();renderMeal();toast('تم حذف الفاتورة')}
  }
});

/* ---------- daily hours cap for external labor ---------- */
(function(){try{$('#dCap').value=localStorage.getItem('capH')||''}catch(e){}})();
$('#dCap').addEventListener('input',()=>{try{localStorage.setItem('capH',$('#dCap').value)}catch(e){}});
const effMin=r=>typeof r.adj==='number'?r.adj:(r.hours||0);
let capArm='';
$('#dCapGo').addEventListener('click',async()=>{
  const h=parseFloat($('#dCap').value),b=$('#dCapGo');
  if(!(h>0)){toast('أدخل عدد الساعات أولاً');return}
  const cap=Math.round(h*60),list=dailyRows().filter(r=>r.ext&&r.key==='present'&&effMin(r)>cap),key=S.date+'|'+cap;
  if(!list.length){toast('لا يوجد عامل ساعاته أكثر من '+h+' ساعة');return}
  if(capArm!==key){
    capArm=key;b.textContent='تأكيد: تحديد '+list.length+' عامل بـ '+h+' ساعة';
    setTimeout(()=>{if(capArm===key){capArm='';b.textContent='احسب للعمالة'}},7000);return;
  }
  capArm='';b.textContent='احسب للعمالة';
  if(!needDb())return;
  let n=0;
  for(const r of list){if(await safe(()=>DB.collection('hadj').doc(r.emp.code+'_'+S.date).set({code:r.emp.code,date:S.date,mins:cap,cap:true})))n++;else break}
  toast('تم تحديد ساعات '+n+' عامل بحد '+h+' ساعة');
});
$('#dCapUndo').addEventListener('click',async()=>{
  const ids=Object.keys(S.hadj||{}).filter(k=>S.hadj[k].cap&&S.hadj[k].date===S.date);
  if(!ids.length){toast('لا يوجد حد ساعات مطبّق على هذا اليوم');return}
  if(!needDb())return;
  let n=0;for(const id of ids){if(await safe(()=>DB.collection('hadj').doc(id).delete()))n++;else break}
  toast('تم إلغاء الحد عن '+n+' عامل');
});

/* ---------- management dashboard ---------- */
const MG={m:'',job:'',sup:'',kind:'ext',sort:'a',dir:-1};
const MGC=(typeof EGM!=='undefined'&&EGM)?['#5B21B6','#8B5CF6','#E8796A','#4A7FA3','#6D28D9','#C4B5FD','#0F766E','#635C72']:['#0f5fa8','#0d9488','#d99a1c','#7c4ab8','#d62b34','#17803c','#c0407a','#64748b'];
const mgUnk='غير محدد';
const hm=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return h?(h+' ساعة'+(r?' '+r+' دقيقة':'')):(r+' دقيقة')};
function mgBase(){return activeEmps().filter(e=>MG.kind==='all'||(MG.kind==='ext'?e.kind==='ext':e.kind!=='ext'))}
function mgEmps(){return mgBase().filter(e=>(!MG.job||(profOf(e)||mgUnk)===MG.job)&&(!MG.sup||String(e.sup||mgUnk).trim()===MG.sup))}
function mgStats(m,rng){const ids=new Set(mgEmps().map(e=>e.id||e.code));return monthStats(m,e=>ids.has(e.id||e.code),rng)}
function mgAgg(st){const A={n:hcN(st),h:0,a:0,pm:0,p:0,ab:0},__s={};st.forEach(t=>{A.h+=t.tot;A.a+=t.amt;A.pm+=t.pays?t.pm:0;A.p+=t.present;A.ab+=t.absent;if(!isExcl(t.emp))__s[String(t.emp.code||t.emp.name)]=1});A.people=Object.keys(__s).length;A.rate=(A.p+A.ab)?A.p/(A.p+A.ab)*100:null;return A}
function mgDelta(c,p,kind){
  if(p==null||c==null||p===0)return '<span class="dl">—</span>';
  const d=kind==='pp'?c-p:(c-p)/p*100,up=d>=0,cls=kind==='pp'?(up?'up':'dn'):'nt';
  return '<span class="dl '+cls+'">'+(up?'▲ ':'▼ ')+Math.abs(d).toFixed(1)+(kind==='pp'?' نقطة':'%')+' عن الشهر السابق</span>';
}
function mgGroup(st,key){const g={};st.forEach(t=>{const k=key(t),o=g[k]=g[k]||{k:k,n:0,h:0,a:0,pm:0};o.n++;o.h+=t.tot;o.a+=t.amt;o.pm+=t.pays?t.pm:0});return Object.keys(g).map(k=>g[k])}
function mgTrend(days){
  const W=640,H=230,pl=40,pr=10,pt=14,pb=26,iw=W-pl-pr,ih=H-pt-pb,bw=iw/Math.max(days.length,1);
  const mh=Math.max.apply(null,days.map(x=>x.h).concat([1])),mw=Math.max.apply(null,days.map(x=>x.w).concat([1]));
  const grid=[0,.5,1].map(f=>{const y=pt+ih-f*ih;return '<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(pl-6)+'" y="'+(y+3)+'" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".6">'+Math.round(mh*f)+'</text>'}).join('');
  const bars=days.map((x,k)=>{const h=x.h/mh*ih,xx=pl+k*bw+bw*.15;return '<g><title>يوم '+x.i+': '+hrs(Math.round(x.h*60))+' ساعة · '+x.w+' عامل</title><rect x="'+xx.toFixed(1)+'" y="'+(pt+ih-h).toFixed(1)+'" width="'+(bw*.7).toFixed(1)+'" height="'+Math.max(h,x.h?1:0).toFixed(1)+'" rx="2" fill="'+(x.f?'#d99a1c':'var(--accent)')+'"/></g>'}).join('');
  const pts=days.map((x,k)=>(pl+k*bw+bw/2).toFixed(1)+','+(pt+ih-x.w/mw*ih).toFixed(1)).join(' ');
  const dots=days.map((x,k)=>'<circle cx="'+(pl+k*bw+bw/2).toFixed(1)+'" cy="'+(pt+ih-x.w/mw*ih).toFixed(1)+'" r="2.4" fill="#0d9488"><title>يوم '+x.i+': '+x.w+' عامل</title></circle>').join('');
  const lab=days.map((x,k)=>(days.length<=16||x.i%2===1)?'<text x="'+(pl+k*bw+bw/2).toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="9.5" fill="currentColor" fill-opacity=".65">'+x.i+'</text>':'').join('');
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;color:var(--ink)" role="img" aria-label="trend">'+grid+bars+'<polyline points="'+pts+'" fill="none" stroke="#0d9488" stroke-width="2"/>'+dots+lab+'</svg><div class="mg-leg"><span><i style="background:var(--accent)"></i>الساعات (محور الشمال)</span><span><i style="background:#d99a1c"></i>الجمعة</span><span><i style="background:#0d9488;border-radius:50%"></i>عدد حضور العمال</span></div>';
}
function renderMgmt(){
  const pn=$('#p-mgmt');if(!pn||S.tab!=='center')return;
  if(!MG.m){const ks=Object.keys(S.punchDocs||{}).sort();MG.m=ks.length?ks[ks.length-1].slice(0,7):TODAY.slice(0,7);$('#mgMonth').value=MG.m}
  const m=MG.m,ym=m.split('-').map(Number),last=new Date(ym[0],ym[1],0).getDate(),isCur=m===TODAY.slice(0,7),to=isCur?+TODAY.slice(8):last,rng=[1,Math.min(to,last)];
  const pd=new Date(ym[0],ym[1]-2,1),pm=pd.getFullYear()+'-'+pad(pd.getMonth()+1);
  // filters
  const base=mgBase(),jobs=Array.from(new Set(base.map(e=>profOf(e)||mgUnk))).sort((a,b)=>a.localeCompare(b,'ar')),sups=Array.from(new Set(base.map(e=>String(e.sup||mgUnk).trim()))).sort((a,b)=>a.localeCompare(b,'ar'));
  const fill=(q,list,cur,all)=>{const el=$(q);el.innerHTML='<option value="">'+all+'</option>'+list.map(x=>'<option>'+esc(x)+'</option>').join('');el.value=list.indexOf(cur)>=0?cur:''};
  fill('#mgJob',jobs,MG.job,'كل الوظائف والمهن');fill('#mgSup',sups,MG.sup,'كل الشركات');
  $('#mgKExt').classList.toggle('primary',MG.kind==='ext');$('#mgKAll').classList.toggle('primary',MG.kind==='all');$('#mgKStaff').classList.toggle('primary',MG.kind==='staff');
  const st=mgStats(m,rng),A=mgAgg(st),P=mgAgg(mgStats(pm,rng));
  // meals
  const mealsAmt=mealCalc(mgEmps().filter(e=>e.kind==='ext'),m+'-01',m+'-'+pad(rng[1])).amt;
  if(!st.length){['#mgKpi','#mgTrend','#mgJobs','#mgSups','#mgIns','#mgTbl'].forEach(q=>{$(q).innerHTML=''});$('#mgKpi').innerHTML='<div class="empty" style="grid-column:1/-1">لا توجد بيانات لهذه الفلاتر.</div>';return}
  const kp=(l,v,c,d)=>'<div class="mg-k" style="--c:'+c+'"><small>'+l+'</small><b>'+v+'</b>'+(d||'')+'</div>';
  $('#mgKpi').innerHTML=kp('عدد العمال',A.people,(typeof EGM!=='undefined'&&EGM)?'#5B21B6':'#0f5fa8','')+kp('نسبة الحضور',A.rate==null?'—':A.rate.toFixed(1)+'%','#17803c',mgDelta(A.rate,P.rate,'pp')+(todayPending()?'<span class="dl" style="color:#64748b">'+pendShort()+'</span>':''))+kp('إجمالي الساعات',hrs(A.h),'#0d9488',mgDelta(A.h,P.h))+kp('تكلفة العمالة (ريال)',money(A.a),'#d99a1c',mgDelta(A.a,P.a))+kp('تكلفة الوجبات (ريال)',money(mealsAmt),'#7c4ab8','')+kp('متوسط التكلفة لكل عامل خارجي (ريال)',A.people?money(A.a/A.people):'—','#d62b34','');
  // trend
  const days=[];for(let i=rng[0];i<=rng[1];i++){let h=0,w=0;st.forEach(t=>{const x=t.dm[i-1];if(x&&x.m>0){h+=x.m/60;w++}});days.push({i:i,h:h,w:w,f:new Date(ym[0],ym[1]-1,i).getDay()===5})}
  $('#mgTrend').innerHTML=mgTrend(days);
  // groups
  const useA=A.a>0,val=o=>useA?o.a:o.h,tot=useA?A.a:A.h||1;
  const gj=mgGroup(st,t=>profOf(t.emp)||mgUnk).sort((a,b)=>val(b)-val(a)),gs=mgGroup(st,t=>String(t.emp.sup||mgUnk).trim()).sort((a,b)=>val(b)-val(a)),mx=Math.max.apply(null,gj.map(val).concat([1]));
  $('#mgJobsT').textContent=(useA?'التكلفة':'الساعات')+' حسب المهنة · اضغط للتصفية';
  $('#mgJobs').innerHTML=gj.map((o,i)=>'<button class="mg-row" data-mgj="'+esc(o.k)+'" aria-pressed="'+(MG.job===o.k)+'"><span>'+esc(o.k)+' <small class="muted">· '+o.n+'</small></span><span class="mg-bar"><i style="width:'+Math.max(2,val(o)/mx*100)+'%;background:'+MGC[i%MGC.length]+'"></i></span><b>'+(useA?money(o.a):hrs(o.h))+'</b></button>').join('');
  const R=52,CI=2*Math.PI*R;let off=0;
  const segs=gs.map((o,i)=>{if(val(o)<=0)return '';const L=val(o)/tot*CI,x='<circle cx="70" cy="70" r="'+R+'" fill="none" stroke="'+MGC[i%MGC.length]+'" stroke-width="20" stroke-dasharray="'+L.toFixed(2)+' '+(CI-L).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 70 70)"><title>'+esc(o.k)+'</title></circle>';off+=L;return x}).join('');
  $('#mgSups').innerHTML='<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:center"><div style="position:relative;width:140px;height:140px;flex:none"><svg width="140" height="140" viewBox="0 0 140 140"><circle cx="70" cy="70" r="52" fill="none" stroke="#9aa7b8" stroke-opacity=".3" stroke-width="20"/>'+segs+'</svg><div style="position:absolute;top:0;left:0;right:0;bottom:0;display:grid;place-items:center;text-align:center;line-height:1.2"><div><b style="font-size:15px">'+gs.length+'</b><br><small class="muted">شركة</small></div></div></div><div style="flex:1 1 150px;min-width:0">'+gs.map((o,i)=>'<button class="mg-row" style="grid-template-columns:1fr auto" data-mgs="'+esc(o.k)+'" aria-pressed="'+(MG.sup===o.k)+'"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:'+MGC[i%MGC.length]+';margin-inline-end:6px"></i>'+esc(o.k)+'</span><b>'+Math.round(val(o)/tot*100)+'%</b></button>').join('')+'</div></div>';
  // insights
  const ins=[],top=gj[0],peak=days.reduce((a,x)=>x.h>a.h?x:a,{h:0,i:0,w:0}),cnt=A.pm?A.a/(A.pm/60):0;
  if(top&&useA)ins.push('أعلى مهنة تكلفة: <b>'+esc(top.k)+'</b> بنسبة '+Math.round(top.a/tot*100)+'% من الإجمالي ('+money(top.a)+' '+CURLBL+').');
  if(cnt)ins.push('متوسط تكلفة الساعة المحتسبة: <b>'+money(cnt)+'</b> '+CURLBL+'.');
  if(peak.h)ins.push('أعلى يوم من حيث الساعات: <b>'+dmy(m+'-'+pad(peak.i))+'</b> ('+hrs(Math.round(peak.h*60))+' ساعة، '+peak.w+' عامل).');
  if(A.rate!=null&&P.rate!=null)ins.push('نسبة الحضور '+(A.rate>=P.rate?'ارتفعت':'انخفضت')+' بمقدار '+Math.abs(A.rate-P.rate).toFixed(1)+' نقطة عن نفس الفترة من الشهر السابق.');
  if(gs.length>1&&useA)ins.push('أكبر شركة توريد: <b>'+esc(gs[0].k)+'</b> بنسبة '+Math.round(gs[0].a/tot*100)+'% من التكلفة.');
  if(mealsAmt)ins.push('تكلفة الوجبات '+Math.round(mealsAmt/Math.max(A.a,1)*100)+'% من تكلفة العمالة ('+money(mealsAmt)+' '+CURLBL+').');
  $('#mgIns').innerHTML=ins.map(x=>'<li>'+x+'</li>').join('');
  // table
  const key=MG.sort,dir=MG.dir,row=o=>({k:o.k,n:o.n,h:o.h,avg:o.n?o.h/o.n:0,a:o.a,sh:tot?val(o)/tot*100:0});
  const rows=gj.map(row).sort((a,b)=>key==='k'?dir*-1*a.k.localeCompare(b.k,'ar'):dir*(a[key]-b[key]));
  const th=(k,l)=>'<th data-mgsort="'+k+'">'+l+(MG.sort===k?(MG.dir<0?' ▼':' ▲'):'')+'</th>';
  const T=rows.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,a:a.a+o.a}),{n:0,h:0,a:0});
  $('#mgTbl').innerHTML='<table class="mg-tbl"><thead><tr>'+th('k','الوظيفة / المهنة')+th('n','العمال')+th('h','الساعات')+th('avg','متوسط الساعات للعامل')+th('a','التكلفة ('+CURLBL+')')+th('sh','الحصة')+'</tr></thead><tbody>'+rows.map(o=>'<tr><td>'+esc(o.k)+'</td><td>'+o.n+'</td><td>'+hrs(o.h)+'</td><td>'+hm(o.avg)+'</td><td>'+money(o.a)+'</td><td>'+o.sh.toFixed(1)+'%</td></tr>').join('')+'<tr style="font-weight:700;background:rgba(127,127,127,.15)"><td>الإجمالي</td><td>'+T.n+'</td><td>'+hrs(T.h)+'</td><td>'+hm(T.n?T.h/T.n:0)+'</td><td>'+money(T.a)+'</td><td>100%</td></tr></tbody></table>';
}
$('#p-mgmt').addEventListener('click',e=>{
  const j=e.target.closest('[data-mgj]'),sp=e.target.closest('[data-mgs]'),k=e.target.closest('[data-mgk]'),so=e.target.closest('[data-mgsort]');
  if(j)MG.job=MG.job===j.dataset.mgj?'':j.dataset.mgj;
  else if(sp)MG.sup=MG.sup===sp.dataset.mgs?'':sp.dataset.mgs;
  else if(k)MG.kind=k.dataset.mgk;
  else if(so){const q=so.dataset.mgsort;if(MG.sort===q)MG.dir=-MG.dir;else{MG.sort=q;MG.dir=q==='k'?1:-1}}
  else if(e.target.id==='mgReset'){MG.job='';MG.sup='';MG.kind='ext'}
  else return;
  renderMgmt();
});
$('#mgMonth').addEventListener('change',e=>{MG.m=e.target.value||MG.m;renderMgmt()});
$('#mgJob').addEventListener('change',e=>{MG.job=e.target.value;renderMgmt()});
$('#mgSup').addEventListener('change',e=>{MG.sup=e.target.value;renderMgmt()});
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b&&b.dataset.tab==='center')renderMgmt();if(b&&b.dataset.tab==='exec')exRefresh()});

/* ---------- control panel: 5 cards ---------- */
function dayHasPunch(d){const p=(S.punchDocs||{})[d];if(p&&p.items&&p.items.length)return true;try{const _h=(window.__ik&&window.__ik.ST&&window.__ik.ST.c&&window.__ik.ST.c.hadj)||{};return Object.keys(_h).some(function(k){const x=_h[k];return x&&x.src==='sup'&&x.status==='approved'&&String(x.date)===String(d)})}catch(e){return false}}
let __pendSig='',__pendV=false;
function todayPending(){const p=(S.punchDocs||{})[TODAY];const sig=Object.keys(S.punchDocs||{}).length+'/'+(p&&p.items?p.items.length:-1);if(sig!==__pendSig){__pendSig=sig;__pendV=!dayHasPunch(TODAY)}return __pendV}
function pendEnd(){const ks=Object.keys(S.punchDocs||{}).filter(k=>k<=TODAY&&dayHasPunch(k)).sort();const e=ks.length?ks[ks.length-1]:TODAY;return e.slice(0,7)===TODAY.slice(0,7)?e:TODAY}
function pendNote(){return todayPending()?L2('اليوم لم يبدأ — '+dmy(TODAY)+' لا توجد بصمات بعد','Today has not started — no punches yet on '+dmy(TODAY)):''}
function pendShort(){return todayPending()?L2('اليوم لم يبدأ','today not started'):''}
function ctlRef(){
  if((S.punchDocs||{})[TODAY])return TODAY;
  const ks=Object.keys(S.punchDocs||{}).sort().filter(k=>k<=TODAY);
  return ks.length?ks[ks.length-1]:TODAY;
}
function ctlCost(rows,date){
  const dow=parseYmd(date).getDay()===5?(S.cfg.fmult||2):1;let a=0;
  rows.forEach(r=>{
    const e=r.emp,pays=r.ext||payOf(e)==='daily';if(!pays)return;
    const pm=r.ext?(r.wh||0):(r.key==='present'?(r.worked||0)*dow:0);
    a+=pm/60*rateOf(e);
  });
  return a;
}
function renderCtlOwn(){
  const box=$('#ctlGrid2');if(!box)return;
  const ref=ctlRef(),all=activeEmps().filter(e=>e.kind!=='ext'&&brMatch(e));
  if(!all.length){box.innerHTML='<div class="empty" style="grid-column:1/-1">لا يوجد معينون مسجلون بعد.</div>';return}
  const pop=all.filter(e=>!exclOn(e,ref)),rows0=pop.map(e=>dayStatus(e,ref)),rows=rows0,tot=rows0.filter(r=>r.key!=='noatt'&&r.key!=='excluded').length;
  if(!tot){box.innerHTML='<div class="empty" style="grid-column:1/-1">لا يوجد معينون نشطون في هذا اليوم.</div>';return}
  const pres=rows.filter(r=>r.key==='present').length,abs=rows.filter(r=>r.key==='absent').length;
  const mins=rows.reduce((a,r)=>a+(r.key==='present'?(r.worked||0):0),0),cost=ctlCost(rows,ref);
  const noOut=!(S.punchDocs&&S.punchDocs[ref]&&((S.punchDocs[ref].items)||[]).some(function(x){return String(x).slice(-2)==='@O'}));
  const pc=tot?pres/tot*100:0,ap=tot?abs/tot*100:0;
  let n=0,sr=0,sp=0;
  for(let i=0;i<7;i++){const d=addDays(ref,-i),rr=pop.map(e=>dayStatus(e,d)),p=rr.filter(r=>r.key==='present').length,a=rr.filter(r=>r.key==='absent').length;if(p+a>0){n++;sr+=p/(p+a)*100;sp+=p}}
  const avgRate=n?sr/n:0,avgCnt=n?Math.round(sp/n):0;
  const ic=d=>'<span class="ctl-ic"><svg viewBox="0 0 24 24">'+d+'</svg></span>';
  const card=(i,l,v,sub)=>'<div class="ctl-card">'+ic(i)+'<div class="ctl-l">'+l+'</div><div class="ctl-v">'+v+'</div><div class="ctl-s">'+sub+'</div></div>';
  const moneyIc='<ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/>';
  const costable=rows.filter(r=>payOf(r.emp)==='daily').length;
  box.innerHTML=
    card('<path d="M5 12l5 5L20 7"/>','الحضور من داخل اليوم',pres+' <small>/ '+tot+'</small>','نسبة الحضور '+p1(pc)+'% · '+tot+' من '+all.length+' مسجل')
   +card('<path d="M6 6l12 12M18 6L6 18"/>','غياب',abs,p1(ap)+'% من داخل اليوم')
   +card('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>','ساعات العمل',noOut?'—':hrs(mins),noOut?'لا يوجد انصراف اليوم بعد · تُحسب الساعات بعد أول انصراف':'ساعة:دقيقة · الساعات الفعلية')
   +(costable
      ? card(moneyIc,'تكلفة اليوم',noOut?'—':money(cost)+' <small>'+CURLBL+'</small>',noOut?'تُحتسب بعد تسجيل الساعات':'محسوبة على سعر الساعة ونظام الحساب المسجل')
      : card(moneyIc,'تكلفة اليوم','<span style="font-size:17px">غير محتسبة</span>','المعينون مسجلون بدون نظام حساب ولا سعر ساعة، فالتكلفة لا تُحتسب'))
   +card('<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>','متوسط الحضور لآخر 7 أيام',p1(avgRate)+'<small>%</small>','متوسط '+avgCnt+' عامل في اليوم · '+n+(n===1?' يوم':' أيام')+' عمل');
}
function renderCtl(){
  try{window.__S=S}catch(e){}
  const pn=$('#p-ctl');if(!pn||S.tab!=='center')return;
  try{renderCtlOwn()}catch(e){}
  const ex=S.emps.some(e=>e.kind==='ext'),pop=activeEmps().filter(e=>(!ex||e.kind==='ext')&&brMatch(e));
  if(!pop.length){$('#ctlGrid').innerHTML='<div class="empty" style="grid-column:1/-1">لا توجد بيانات. أضف العمال واستورد البصمات.</div>';$('#ctlDate').textContent='';$('#ctlNote').textContent='';return}
  const ref=ctlRef(),pop2=pop.filter(e=>!exclOn(e,ref)),rows0=pop2.map(e=>dayStatus(e,ref)),rows=rows0,tot=rows0.filter(r=>r.key!=='noatt'&&r.key!=='excluded').length;
  const pres=rows.filter(r=>r.key==='present').length,abs=rows.filter(r=>r.key==='absent').length;
  const mins=rows.reduce((a,r)=>a+(r.ext?(r.hours||0):(r.key==='present'?(r.worked||0):0)),0),cost=ctlCost(rows,ref);
  const noOut=!(S.punchDocs&&S.punchDocs[ref]&&((S.punchDocs[ref].items)||[]).some(function(x){return String(x).slice(-2)==='@O'}));
  const pc=tot?pres/tot*100:0,ap=tot?abs/tot*100:0;
  // last 7 days average attendance (days with no present/absent, e.g. weekend, are skipped)
  let n=0,sr=0,sp=0;
  for(let i=0;i<7;i++){const d=addDays(ref,-i),rr=pop2.map(e=>dayStatus(e,d)),p=rr.filter(r=>r.key==='present').length,a=rr.filter(r=>r.key==='absent').length;if(p+a>0){n++;sr+=p/(p+a)*100;sp+=p}}
  const avgRate=n?sr/n:0,avgCnt=n?Math.round(sp/n):0;
  const ic=d=>'<span class="ctl-ic"><svg viewBox="0 0 24 24">'+d+'</svg></span>';
  const card=(i,l,v,sub)=>'<div class="ctl-card">'+ic(i)+'<div class="ctl-l">'+l+'</div><div class="ctl-v">'+v+'</div><div class="ctl-s">'+sub+'</div></div>';
  $('#ctlGrid').innerHTML=
    card('<path d="M5 12l5 5L20 7"/>','الحضور من داخل اليوم',pres+' <small>/ '+tot+'</small>','نسبة الحضور '+p1(pc)+'% · '+tot+' من '+pop.length+' مسجل')
   +card('<path d="M6 6l12 12M18 6L6 18"/>','غياب',abs,p1(ap)+'% من داخل اليوم')
   +card('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>','ساعات العمل',noOut?'—':hrs(mins),noOut?'لا يوجد انصراف اليوم بعد · تُحسب الساعات بعد أول انصراف':'ساعة:دقيقة · الساعات الفعلية')
   +card('<ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/>','تكلفة اليوم',noOut?'—':money(cost)+' <small>'+CURLBL+'</small>',parseYmd(ref).getDay()===5?'يوم جمعة: الساعات بالمضاعف':'حسب الساعات المحتسبة وسعر الساعة')
   +card('<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>','متوسط الحضور لآخر 7 أيام',p1(avgRate)+'<small>%</small>','متوسط '+avgCnt+' عامل في اليوم · '+n+(n===1?' يوم':' أيام')+' عمل');
  $('#ctlDate').textContent=ref===TODAY?'اليوم · '+dmy(ref):'آخر يوم بصمات · '+dmy(ref);
  $('#ctlNote').textContent=(ref===TODAY?'':'لا توجد بصمات لليوم الحالي؛ لذا تعرض الأرقام آخر يوم به بيانات.');
}

/* hh home hierarchy bridge (exposes app internals to the home screen block) */
try{
 window.__hhAPI={
  S:function(){return S},
  TODAY:function(){return TODAY},
  activeEmps:function(){return activeEmps()},
  brMatch:brMatch,dayStatus:dayStatus,ctlRef:ctlRef,dmy:dmy,exclOn:exclOn,
  setTab:function(t){return setTab(t)},
  renderAll:function(){return renderAll()},
  toast:function(m){return toast(m)}
 };
 var __hhRC=renderCtl;renderCtl=function(){var r=__hhRC.apply(this,arguments);try{if(window.__hhPaint)window.__hhPaint()}catch(e){}return r};
 var __hhST=setTab;setTab=function(t){var r=__hhST.apply(this,arguments);try{if(t==='center'&&window.__hhPaint)window.__hhPaint()}catch(e){}return r};
}catch(e){console.error('hhbridge',e)}
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b&&b.dataset.tab==='center')renderCtl()});

/* ---------- control center (merged tab) ---------- */
const CC={summary:'cc-summary',charts:'cc-charts'},CCD={summary:1,charts:1};
const ccSt=()=>{try{return JSON.parse(localStorage.getItem('ccOpen')||'{}')}catch(e){return{}}};
function ccMark(k){$$('#ccNav [data-cc]').forEach(b=>b.classList.toggle('primary',b.dataset.cc===k))}
function ccOpen(k){
  let el=document.getElementById(CC[k]),det=el;
  if(k==='trades'){el=document.getElementById((isViewer()&&!isFull())?'trSummary':'trMgr');det=el&&el.closest('details')}
  if(!el||!det||(det.classList.contains('cc-admin')&&isViewer()&&!isFull()))return;
  det.open=true;if(S.tab!=='center')setTab('center');
  renderCtl();renderMgmt();renderTrades();renderAlerts();ccMark(k);
  if(k==='slip'&&window.__hsRefresh)window.__hsRefresh();
  if(k==='settings'&&window.loadLL)loadLL();
  setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'start'}),60);
}
(function(){
  const st=ccSt();
  Object.keys(CC).forEach(k=>{
    const el=document.getElementById(CC[k]);el.dataset.k=k;el.open=(k in st)?!!st[k]:!!CCD[k];
    el.addEventListener('toggle',()=>{const o=ccSt();o[k]=el.open;try{localStorage.setItem('ccOpen',JSON.stringify(o))}catch(e){}if(el.open){renderCtl();renderMgmt();renderTrades();renderAlerts();if(k==='slip'&&window.__hsRefresh)window.__hsRefresh();if(k==='settings'&&window.loadLL)loadLL()}});
  });
  if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{es.forEach(en=>{if(en.isIntersecting)ccMark(en.target.dataset.k)})},{rootMargin:'-15% 0px -75% 0px'});Object.keys(CC).forEach(k=>io.observe(document.getElementById(CC[k])))}
})();
$('#ccNav').addEventListener('click',e=>{const b=e.target.closest('[data-cc]');if(!b)return;ccOpen(b.dataset.cc);try{location.hash='center-'+b.dataset.cc}catch(x){}});

/* ---------- trades & alerts ---------- */
const L2=(a,e)=>LANG==='en'?e:a;
S.tr=S.tr||{list:[]};S.alres=S.alres||[];S.ar=S.ar||null;
const AR0={win:30,rules:{late:{on:true,v:15},absent:{on:true,v:1},nopo:{on:true,v:1},hours:{on:true,v:12},streak:{on:true,v:3}}};
const ARMIN={late:0,absent:1,nopo:0,hours:1,streak:2};
function arCfg(){const a=S.ar||{},r={};Object.keys(AR0.rules).forEach(k=>{r[k]=Object.assign({},AR0.rules[k],(a.rules||{})[k])});return{win:+a.win>0?+a.win:AR0.win,rules:r}}
const trList=()=>Array.isArray(S.tr.list)?S.tr.list:[];
const trObj=id=>trList().find(t=>t.id===id);
const trName=id=>{const t=trObj(id);return t?((LANG==='en'&&t.nameEn)?t.nameEn:t.name):''};
const trUsed=id=>S.emps.filter(e=>e.trade===id).length;
let trT=null,arT=null;
const trSave=()=>{clearTimeout(trT);trT=setTimeout(()=>{if(!isViewer()&&DB)safe(()=>DB.doc('settings/trades').set(S.tr))},350)};
const arSave=()=>{clearTimeout(arT);arT=setTimeout(()=>{if(!isViewer()&&DB)safe(()=>DB.doc('settings/alerts').set(S.ar))},500)};
function tradeOpts(sel,first,extra){
  const act=trList().filter(t=>t.active!==false);let h='<option value="">'+first+'</option>';
  act.forEach(t=>{h+='<option value="'+esc(t.id)+'">'+esc(trName(t.id))+'</option>'});
  if(sel&&sel!=='_clear'&&!act.some(t=>t.id===sel)){const t=trObj(sel);h+='<option value="'+esc(sel)+'">'+esc(t?trName(sel)+' ('+L2('معطّلة','disabled')+')':'?')+'</option>'}
  return h+(extra||'');
}
function trFill(q,first,sel,extra){const el=$(q);if(!el)return;const cur=sel!==undefined?sel:el.value;el.innerHTML=tradeOpts(cur,first,extra);if([].some.call(el.options,o=>o.value===cur))el.value=cur}
function trPop(){const ex=S.emps.some(e=>e.kind==='ext');return activeEmps().filter(e=>!ex||e.kind==='ext')}
function trGroup(emps){
  const g={};emps.forEach(e=>{const k=e.trade&&trObj(e.trade)?e.trade:'_none';(g[k]=g[k]||[]).push(e)});
  const keys=trList().map(t=>t.id).filter(k=>g[k]).concat(g._none?['_none']:[]);
  return keys.map(k=>({k:k,name:k==='_none'?L2('بدون مهنة','No trade'):trName(k),off:k!=='_none'&&(trObj(k)||{}).active===false,emps:g[k]}));
}
const avgRate=emps=>{const r=emps.map(e=>rateOf(e)).filter(x=>x>0);return r.length?r.reduce((a,b)=>a+b,0)/r.length:0};
function renderTrades(){
  if(!$('#eTrade'))return;
  const none=L2('— بدون —','— none —');
  trFill('#eTrade',none);trFill('#eBTradeAdd',none);
  trFill('#eBTrade',L2('بدون تغيير','No change'),undefined,'<option value="_clear">'+L2('إزالة المهنة','Remove trade')+'</option>');
  const f=$('#eFTrade'),cf=f.value;
  f.innerHTML='<option value="">'+L2('كل المهن','All trades')+'</option>'+trList().map(t=>'<option value="'+esc(t.id)+'">'+esc(trName(t.id))+'</option>').join('')+'<option value="_none">'+L2('بدون مهنة','No trade')+'</option>';
  if([].some.call(f.options,o=>o.value===cf))f.value=cf;
  if(S.tab!=='center')return;
  renderTrMgr();renderTrSummary();renderTrCharts();
}
/* ---------- projects (multi-site) ---------- */
const PJ0=[{id:'p1',name:'حسن علام',active:true},{id:'p2',name:'مطار مفرح الحربى',active:true}];
const pjList=()=>{const l=S.pj&&Array.isArray(S.pj.list)?S.pj.list.filter(x=>x&&x.name):null;return l||[]};
const pjObj=id=>pjList().find(x=>x.id===id);
const pjActive=()=>pjList().filter(x=>x.active!==false);
const pjVal=e=>String((e&&e.proj)||'').trim();
const pjOf=e=>pjVal(e)||'غير محدد';
const pjTransfers=()=>{try{return Array.isArray(S.pj&&S.pj.transfers)?S.pj.transfers.filter(x=>x&&x.emp&&x.date):[]}catch(e){return []}};
const pjTfs=e=>pjTransfers().filter(x=>String(x.emp)===String(e&&e.code)).sort((a,b)=>a.date<b.date?-1:1);
const pjPeriods=()=>{try{const p=S.pj&&S.pj.periods;return Array.isArray(p)?p.filter(x=>x&&x.emp&&x.from):[]}catch(e){return []}};
const pjPeriodOf=(code,ds)=>{let hit=null;pjPeriods().forEach(x=>{if(String(x.emp)!==String(code))return;if(String(ds)>=String(x.from)&&(!x.to||String(ds)<=String(x.to))){if(!hit||String(x.from)>String(hit.from))hit=x}});return hit};
const pjPeriodSite=(code,ds)=>{const p=pjPeriodOf(code,ds);return p?String(p.site||'').trim():''};
const pjDaysIn=(a,b)=>{try{const d1=new Date(a+'T00:00:00'),d2=new Date(b+'T00:00:00');return Math.round((d2-d1)/86400000)+1}catch(e){return 0}};
const pjCur=e=>{const s=pjPeriodSite(e&&e.code,TODAY);if(s)return s;const l=pjTfs(e);return l.length?(String(l[l.length-1].to||'').trim()||pjOf(e)):pjOf(e)};
/* المشروع الحالي فعلاً (نقلات/فترات) — فاضي لو لا يوجد مشروع، من غير بديل «غير محدد» */
const pjNow=e=>{try{const s=pjPeriodSite(e&&e.code,TODAY);if(s)return s;const l=pjTfs(e);if(l.length){const t=String(l[l.length-1].to||'').trim();if(t)return t}}catch(x){}return pjVal(e)};
/* عليه نقل/فترة سارية في اليوم ده؟ يعني مشروع يوم D مختلف عن خانته الأساسية */
const pjContested=(e,D)=>{try{if(pjPeriodOf(e&&e.code,D))return true;return pjTfs(e).some(x=>String(x.date)<=String(D)&&String(x.to||'').trim())}catch(x){return false}};
const pjAt=(e,ds)=>{const _ps=pjPeriodSite(e&&e.code,ds);if(_ps)return _ps;let p=pjOf(e);pjTfs(e).forEach(x=>{if(String(ds)>=String(x.date))p=String(x.to||'').trim()||p});return p};
const pjOfT=t=>(t&&t.pj)||pjOf(t&&t.emp);
const pjUsed=n=>S.emps.filter(e=>pjCur(e)===n).length;
let pjT=null,PJE=null,PJA='',PJT='pj',MVE=null,MVD='',MVSEL='',MVQ='';
const pjSave=()=>{clearTimeout(pjT);pjT=setTimeout(()=>{if(!isViewer()&&DB)safe(()=>DB.doc('settings/projects').set({list:pjList(),transfers:pjTransfers(),periods:pjPeriods()}))},350)};
function pjOpts(cur,first,extra){
  const act=pjActive();let names=act.map(p=>p.name);
  /* مشاريع الشركة المفتوحة بس: نضيف اللي مستخدم فعلاً على موظفيها ولو مش في قايمة المشاريع */
  try{Array.from(new Set((S.emps||[]).map(function(x){return String(x.proj==null?'':x.proj).trim()}).filter(Boolean))).forEach(function(n){if(names.indexOf(n)<0)names.push(n)})}catch(e){}
  let h='<option value="">'+first+'</option>';
  names.forEach(function(n){h+='<option value="'+esc(n)+'">'+esc(n)+'</option>'});
  if(cur&&cur!=='__none'&&cur!=='_none'&&names.indexOf(cur)<0)h+='<option value="'+esc(cur)+'">'+esc(cur)+' ('+L2('معطّل','disabled')+')</option>';
  return h+(extra||'');
}
function pjFill(q,first,sel,extra){const el=$(q);if(!el)return;const cur=sel!==undefined?sel:el.value;el.innerHTML=pjOpts(cur,first,extra);if([].some.call(el.options,o=>o.value===cur))el.value=cur}
function pjPeriodErr(rec,ignoreId){
  if(!rec.emp)return L2('اختر العامل','Pick the worker');
  if(!rec.from)return L2('لازم تاريخ البداية','A start date is required');
  if(rec.to&&String(rec.to)<String(rec.from))return L2('تاريخ النهاية قبل البداية','End date is before the start');
  if(!rec.site)return L2('اختر الموقع','Pick the site');
  if(!pjActive().some(function(p){return p.name===rec.site}))return L2('الموقع غير مفعّل','Site is not active');
  var _a1=String(rec.from),_a2=rec.to?String(rec.to):'9999-12-31';
  var hit=pjPeriods().filter(function(x){return String(x.emp)===String(rec.emp)&&String(x.id)!==String(ignoreId||'')}).filter(function(x){var _b1=String(x.from),_b2=x.to?String(x.to):'9999-12-31';return !(_a2<_b1||_a1>_b2)});
  if(hit.length)return L2('توجد فترة متداخلة لنفس العامل: '+hit[0].from+' إلى '+(hit[0].to||'حتى الآن'),'Overlaps an existing period');
  return '';
}
async function pjPeriodsWrite(mut){
  if(!pestCanEdit()){toast(L2('تعديل النقلات من حساب المدير فقط','Only an admin can edit moves'));return null}
  var doc=null;
  var okk=await safe(async function(){doc=await docWrite('settings/projects','settings',function(d){
    d.list=Array.isArray(d.list)?d.list:[];
    d.transfers=Array.isArray(d.transfers)?d.transfers:[];
    d.periods=Array.isArray(d.periods)?d.periods:[];
    d.periods=mut(d.periods.slice());
  })});
  if(!okk)return null;
  var conf=false;
  try{conf=await docVerify('settings/projects',function(d){return JSON.stringify(((d.periods||[]).map(function(x){return x&&x.id})).sort())===JSON.stringify(((doc.periods||[]).map(function(x){return x&&x.id})).sort())})}catch(e){conf=false}
  if(!conf)return null;
  S.pj={list:(doc.list||[]),transfers:(doc.transfers||[]),periods:(doc.periods||[])};
  try{var st=window.__ik&&window.__ik.ST;if(st){st.c.settings=st.c.settings||{};st.c.settings.projects=JSON.parse(JSON.stringify(doc));st.d['settings/projects']=JSON.parse(JSON.stringify(doc))}}catch(e){}
  return doc;
}
async function pjPeriodAdd(rec){
  var err=pjPeriodErr(rec,null);if(err){toast(err);return false}
  var id='mv'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
  var doc=await pjPeriodsWrite(function(arr){arr.push(Object.assign({},rec,{id:id}));return arr});
  if(!doc){toast(typeof pestFailMsg==='function'?pestFailMsg():L2('لم يتم الحفظ','Not saved'));return false}
  toast(L2('اتضافت الفترة','Period added'));return true;
}
async function pjPeriodEdit(id,rec){
  var err=pjPeriodErr(rec,id);if(err){toast(err);return false}
  var doc=await pjPeriodsWrite(function(arr){return arr.map(function(x){return String(x.id)===String(id)?Object.assign({},x,rec):x})});
  if(!doc){toast(typeof pestFailMsg==='function'?pestFailMsg():L2('لم يتم الحفظ','Not saved'));return false}
  toast(L2('اتعدلت الفترة','Period updated'));return true;
}
async function pjPeriodDel(id){
  var doc=await pjPeriodsWrite(function(arr){return arr.filter(function(x){return String(x.id)!==String(id)})});
  if(!doc){toast(L2('متحذفتش','Not deleted'));return false}
  toast(L2('اتحذفت الفترة','Period deleted'));return true;
}
function movesAccess(){
  try{
    const role=window.IK&&window.IK.role&&window.IK.role();
    if(!AUTH.user||AUTH.user.role!==role)return {kind:'',site:''};
    if(role==='admin')return {kind:'admin',site:''};
    if(role==='supervisor'){
      const site=String(window.__supSite?window.__supSite()||'':'').trim();
      if(site)return {kind:'supervisor',site:site};
    }
  }catch(e){}
  return {kind:'',site:''};
}
function mvEmps(){
  if(COID==='sa'){
    const a=movesAccess();if(!a.kind)return [];
    return (S.emps||[]).filter(e=>e.active!==false&&(a.kind==='admin'||pjAt(e,TODAY)===a.site)).sort(__cc);
  }
  var site=(window.__supSite&&window.__supSite())||'';
  var sup=false;try{sup=(typeof role==='function'&&role()==='supervisor')}catch(e){}
  var all=(S.emps||[]).filter(function(e){return e.active!==false});
  if(sup&&site)all=all.filter(function(e){return String(e.proj||'').trim()===site||pjPeriodSite(e.code,TODAY)===site});
  return all.sort(__cc);
}
function mvCanEdit(){if(COID==='sa')return movesAccess().kind==='admin';try{return typeof role==='function'&&role()==='admin'}catch(e){return false}}
function renderMoves(box){
  if(!box)return;
  const mvAccess=COID==='sa'?movesAccess():{kind:'legacy',site:''};
  if(!mvAccess.kind){box.textContent='';return;}
  var emps=mvEmps(),canEdit=mvCanEdit();
  if(!MVSEL||!emps.some(function(e){return String(e.code)===String(MVSEL)}))MVSEL=emps.length?String(emps[0].code):'';
  var emp=emps.filter(function(e){return String(e.code)===String(MVSEL)})[0]||null;
  var ed=MVE||{emp:MVSEL,from:'',to:'',site:''};
  var rows=pjPeriods().filter(function(x){return String(x.emp)===String(MVSEL)&&(!mvAccess.site||x.site===mvAccess.site)}).sort(function(a,b){return String(a.from)<String(b.from)?-1:1});
  var mvFilt=function(){
    var q=String(MVQ||'').trim().toLowerCase();
    if(!q)return emps;
    return emps.filter(function(e){
      return String(e.code).toLowerCase().indexOf(q)>=0||String(e.name||'').toLowerCase().indexOf(q)>=0||String(e.iqama||'').toLowerCase().indexOf(q)>=0;
    });
  };
  var mvList=mvFilt();
  var opts=mvList.map(function(e){return '<option value="'+esc(e.code)+'"'+(String(e.code)===String(MVSEL)?' selected':'')+'>'+esc(e.code)+' — '+esc(e.name||'')+'</option>'}).join('');
  var siteOpts='<option value="">'+L2('— اختر الموقع —','— pick a site —')+'</option>'+pjActive().map(function(p){return '<option value="'+esc(p.name)+'"'+(ed.site===p.name?' selected':'')+'>'+esc(p.name)+'</option>'}).join('');
  var list=rows.length?rows.map(function(x){
    var toTxt=x.to?dmy(x.to):L2('حتى الآن','ongoing');
    var days=x.to?pjDaysIn(x.from,x.to):pjDaysIn(x.from,TODAY);
    var btns=canEdit?'<span style="display:flex;gap:6px"><button class="btn sm" data-mve="'+esc(x.id)+'">'+L2('تعديل','Edit')+'</button><button class="btn sm danger" data-mvd="'+esc(x.id)+'">'+(MVD===x.id?L2('تأكيد الحذف','Confirm'):L2('حذف','Delete'))+'</button></span>':'';
    return '<div class="tr-row"><span class="tr-nm">'+dmy(x.from)+' ← '+toTxt+'</span><span class="pill" style="--c:var(--accent)">'+esc(x.site||'')+'</span><span class="muted" style="font-size:12.5px">'+days+' '+L2('يوم','days')+'</span><span class="spacer"></span>'+btns+'</div>'
  }).join(''):'<div class="empty">'+L2('لا توجد فترات لهذا العامل.','No periods for this worker yet.')+'</div>';
  box.innerHTML='<h2 style="margin:0 0 6px">'+L2('التنقل بين المشاريع','Moves between projects')+'</h2>'
   +'<p class="muted" style="margin:0 0 10px;font-size:13px">'+L2('اختر العامل وأضف فترات: من تاريخ، إلى تاريخ، والموقع. تُوزَّع الساعات على المواقع حسب أيام كل فترة، وأي يوم خارج أي فترة يعود إلى مشروع العامل الأساسي.','Pick the worker and add periods: from, to and site. Hours split across sites by each period day; any day outside every period falls back to the worker base project.')+'</p>'
   +'<div class="row"><div class="field" style="flex:1;min-width:220px"><label for="mvQ">'+L2('بحث بالكود أو الاسم','Search by code or name')+'</label><input id="mvQ" type="search" autocomplete="off" placeholder="'+L2('أدخل جزءاً من الكود أو الاسم','Type part of the code or name')+'" value="'+esc(MVQ)+'"></div>'
   +'<div class="field"><label for="mvEmp">'+L2('العامل','Worker')+'</label><select id="mvEmp">'+(opts||('<option value="">'+L2('— لا توجد نتيجة —','— no match —')+'</option>'))+'</select></div>'
   +(canEdit?('<div class="field"><label for="mvFrom">'+L2('من تاريخ','From')+'</label><input type="date" id="mvFrom" value="'+(ed.from||'')+'"></div>'
   +'<div class="field"><label for="mvTo">'+L2('إلى تاريخ (فاضي = مفتوحة)','To (empty = ongoing)')+'</label><input type="date" id="mvTo" value="'+(ed.to||'')+'"></div>'
   +'<div class="field"><label for="mvSite">'+L2('الموقع','Site')+'</label><select id="mvSite">'+siteOpts+'</select></div>'
   +'<button class="btn primary" id="mvAdd">'+(MVE?L2('حفظ التعديل','Save'):L2('إضافة فترة','Add period'))+'</button>'
   +(MVE?'<button class="btn" id="mvCancel">'+L2('إلغاء','Cancel')+'</button>':'')):('<span class="muted" style="font-size:12.5px">'+L2('للعرض فقط — التعديل من حساب المدير.','Read only - editing is admin only.')+'</span>'))+'</div>'
   +(mvAccess.site?'':'<p class="muted" style="font-size:12.5px;margin:0 0 8px">'+L2('المشروع الأساسي: ','Base project: ')+'<b>'+esc((emp&&emp.proj)||L2('بدون','none'))+'</b></p>')
   +'<div>'+list+'</div>'+(COID==='sa'?mvLegacyHtml(mvAccess,emps):'');
  var g=function(id){return $('#'+id)};
  if(g('mvQ'))g('mvQ').oninput=function(){
    MVQ=this.value||'';
    var keep=String(MVSEL||'');
    var list=mvFilt();
    var still=list.some(function(e){return String(e.code)===keep});
    if(!still)MVSEL=list.length?String(list[0].code):'';
    MVE=null;MVD='';
    renderMoves(box);
    var q2=g('mvQ');if(q2){try{q2.focus();q2.setSelectionRange(q2.value.length,q2.value.length)}catch(e){}}
  };
  if(g('mvEmp'))g('mvEmp').onchange=function(){MVSEL=this.value;MVE=null;MVD='';renderMoves(box)};
  if(g('mvAdd'))g('mvAdd').onclick=async function(){
    var rec={emp:MVSEL,from:(g('mvFrom')||{}).value||'',to:(g('mvTo')||{}).value||'',site:(g('mvSite')||{}).value||''};
    var ok=MVE?await pjPeriodEdit(MVE.id,rec):await pjPeriodAdd(rec);
    if(ok){MVE=null;renderMoves(box)}
  };
  if(g('mvCancel'))g('mvCancel').onclick=function(){MVE=null;renderMoves(box)};
  Array.prototype.forEach.call(box.querySelectorAll('[data-mve]'),function(b){b.onclick=function(){var id=b.getAttribute('data-mve');var r=pjPeriods().filter(function(x){return String(x.id)===String(id)})[0];if(r){MVE=r;MVD='';renderMoves(box)}}});
  Array.prototype.forEach.call(box.querySelectorAll('[data-mvd]'),function(b){b.onclick=async function(){var id=b.getAttribute('data-mvd');if(MVD!==id){MVD=id;renderMoves(box);return}MVD='';var ok=await pjPeriodDel(id);if(ok)renderMoves(box)}});
}
function mvLegacyHtml(access,emps){
  const eligible=new Map(emps.map(e=>[String(e.code),e.name]));
  const records=pjTransfers().filter(x=>!access.site||(String(x.to||'').trim()===access.site&&eligible.has(String(x.emp)))).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return '<section class="card" style="margin-top:18px"><h3>'+esc(L2('النقل السابق','Previous transfers'))+'</h3><p class="muted">'+esc(L2('سجلات بتاريخ نقل واحد، للعرض فقط. ليست فترات من وإلى.','Read-only transfers with a single date, not date ranges.'))+'</p>'
    +(records.length?'<div class="tablebox">'+tbl([L2('العامل','Worker'),L2('تاريخ النقل','Transfer date'),L2('المشروع المسجل','Recorded project')],records.map(x=>[(eligible.get(String(x.emp))||'')+' ('+String(x.emp)+')',dmy(x.date),x.to||L2('بدون مشروع مسجل','No project recorded')]))+'</div>':'<p class="muted">'+esc(L2('لا يوجد نقل سابق في هذا النطاق.','No previous transfers in scope.'))+'</p>')+'</section>';
}
function pjEstMonth(){try{var m=$('#mMonth');if(m&&m.value)return m.value}catch(e){}var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)}
function pjEstFmt(v){try{return (+v||0).toLocaleString('en-US')}catch(e){return String(v||0)}}
async function pjEstSave(name,key,v){
  if(!pestCanEdit()){toast(L2('تعديل التقديرات من حساب المدير فقط','Only an admin account can edit the estimates'));return}
  var want=(v==null||String(v).trim()===''||isNaN(+v))?null:Math.max(0,+v);
  try{
    var plan=await pestWrite(name,[key],[want]);
    S.plan=Object.assign({},S.plan||{},{est:(plan&&plan.est)||{}});
    try{if(window.__ik&&window.__ik.ST){window.__ik.ST.c.settings=window.__ik.ST.c.settings||{};window.__ik.ST.c.settings.plan=JSON.parse(JSON.stringify(plan));window.__ik.ST.d['settings/plan']=JSON.parse(JSON.stringify(plan))}}catch(e){}
    renderProjects();try{renderMonthly()}catch(e){}try{renderExec()}catch(e){}
    toast(L2('اتحفظت خطة '+name,'Plan saved'));
  }catch(e){toast(typeof pestFailMsg==='function'?pestFailMsg():L2('لم يثبت الرقم على السيرفر، أعد المحاولة','The number did not stick on the server, try again'))}
}
function renderProjects(){
  const box=$('#pjMgr');if(!box)return;
  pjFill('#eProj',L2('بدون مشروع','No project'));
  pjFill('#eBProj',L2('بدون تغيير','No change'),undefined,'<option value="__none">'+L2('إزالة المشروع','Remove project')+'</option>');
  pjFill('#eFProj',L2('كل المشاريع','All projects'),undefined,'<option value="__none">'+L2('بدون مشروع','No project')+'</option>');
  pjFill('#dProj',L2('كل المشاريع','All projects'));
  pjFill('#mProj',L2('كل المشاريع','All projects'));
  const ae=document.activeElement;if(ae&&box.contains(ae)&&/INPUT|SELECT/.test(ae.tagName))return;
  const rows=pjList().map(p=>{
    const n=pjUsed(p.name),ed=PJE===p.id,off=p.active===false,arm=PJA===p.id,id=esc(p.id);
    const _est=pestRec(p.name),estT=+((_est&&_est['_total'])||0)||0,estM=+((_est&&_est[pjEstMonth()])||0)||0;
    const nm=ed?'<input class="tr-in" id="pjEN" value="'+esc(p.name)+'" aria-label="'+L2('الاسم','Name')+'">'
      :'<span class="tr-nm"><b>'+esc(p.name)+'</b></span>';
    const act=ed?'<button class="btn sm primary" data-pja="save|'+id+'">'+L2('حفظ','Save')+'</button><button class="btn sm" data-pja="cancel|'+id+'">'+L2('إلغاء','Cancel')+'</button>'
      :'<button class="btn sm" data-pja="edit|'+id+'">'+L2('تعديل','Edit')+'</button><button class="btn sm" data-pja="toggle|'+id+'">'+(off?L2('تفعيل','Enable'):L2('تعطيل','Disable'))+'</button><button class="btn sm" data-pja="plan|'+id+'">'+L2('خطة تقدير','Estimate')+'</button><button class="btn sm danger" data-pja="del|'+id+'">'+(arm?L2('تأكيد الحذف','Confirm delete'):L2('حذف','Delete'))+'</button>';
    return '<div class="tr-row">'+nm+'<span class="pill" style="--c:var(--accent)">'+n+' '+L2('عامل','workers')+'</span><span class="pill" style="--c:'+(estT>0?'var(--accent)':'var(--off)')+'">'+L2('خطة','Plan')+': '+(estT>0?pjEstFmt(estT):L2('بدون','none'))+'</span><span class="pill" style="--c:'+(off?'var(--off)':'var(--ok)')+'">'+(off?L2('معطّل','Disabled'):L2('فعّال','Active'))+'</span><span style="display:flex;gap:6px;flex-wrap:wrap">'+act+'</span></div>'
      +(arm?'<div class="muted" style="font-size:12.5px;margin:-4px 4px 8px">'+L2('سيُزال من القائمة فقط، ولن تتغير بيانات العمال المسجلين عليه.','Removed from the list only; workers keep it.')+'</div>':'')
      +(PJP===p.id?('<div class="tr-add" data-pjn="'+esc(p.name)+'"><div class="field"><label for="pjEstM">'+L2('تقدير الشهر ','Estimate for ')+pjEstMonth()+'</label><input id="pjEstM" type="number" min="0" step="1" value="'+(estM||'')+'"></div><div class="field"><label for="pjEstT">'+L2('الإجمالي','Total')+'</label><input id="pjEstT" type="number" min="0" step="1" value="'+(estT||'')+'"></div><button class="btn sm" data-pja="plan|'+id+'">'+L2('إغلاق','Close')+'</button></div>'):'');
  }).join('');
  box.innerHTML='<h2 style="margin:0 0 6px">'+L2('المشاريع','Projects')+'</h2><p class="muted" style="margin:0 0 10px;font-size:13px">'+L2('أضف المشاريع (المواقع)، ثم اختر مشروع كل عامل من قسم الموظفين أو من «تعيين المشروع للمحددين». تعطيل المشروع يخفيه من الاختيارات الجديدة فقط.','Add projects (sites), then set each worker\u2019s project. Disabling only hides it from new picks.')+'</p>'
    +'<div class="tr-add"><div class="field"><label for="pjNewN">'+L2('اسم المشروع','Project name')+'</label><input id="pjNewN"></div><button class="btn primary" data-pja="add|">'+L2('إضافة','Add')+'</button></div>'
    +(rows||'<div class="empty">'+L2('لا توجد مشاريع بعد.','No projects yet.')+'</div>')
    ;

}
let PJTD='',PJARM='',PJARM2='',PJARM3='',PJP='';
function pjToday(){const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function pjTrDateHint(){
  const dd=$('#pjTrDate'),h=$('#pjTrDateHint');if(!dd||!h)return;
  const v=dd.value;
  h.textContent=v?(L2('التاريخ المسجّل: ','Date: ')+dmyW(v)+(v===pjToday()?L2(' (اليوم)',' (today)'):'')):L2('اختر تاريخ النقل','Pick the move date');
  h.style.color=v?'var(--ok)':'var(--bad)';
}
function pjTrDateSet(v){
  const dd=$('#pjTrDate');if(!dd)return;
  dd.value=v||pjToday();PJTD=dd.value;pjTrDateHint();
}
let PJED='',PJBD='';
async function docWrite(path,key,mut){
  if(!pestCanEdit())throw new Error('forbidden');
  let last='err';
  for(let a=0;a<2;a++){
    const st=await pestState();
    const data=st.data||{};
    const doc=Object.assign({},(data.d&&data.d[path])||{});
    mut(doc);
    data.c=data.c||{};data.d=data.d||{};
    data.c[key]=data.c[key]||{};
    data.c[key][path.split('/')[1]]=JSON.parse(JSON.stringify(doc));
    data.d[path]=JSON.parse(JSON.stringify(doc));
    const put=await window.IK.rpc('att_put',{p_token:window.IK.token(),p_data:data,p_ver:st.ver});
    if(put&&put.ok){window.IK.setVer(put.ver);return doc}
    last=(put&&put.err)||'err';if(last!=='stale')break;
  }
  throw new Error(last);
}
async function docVerify(path,fn){const st=await pestState();return fn((st.data&&st.data.d&&st.data.d[path])||{})}
function pjTrRec(emp,date,to){return {id:'x'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),emp:String(emp),date:String(date),to:String(to)}}
async function pjAddTransfers(recs){
  if(!recs||!recs.length)return true;
  if(!pestCanEdit()){toast(L2('تسجيل النقل من حساب المدير فقط','Only an admin can record a move'));return false}
  let doc=null;
  const okk=await safe(async function(){doc=await docWrite('settings/projects','settings',function(d){
    d.list=Array.isArray(d.list)?d.list:[];
    d.transfers=(Array.isArray(d.transfers)?d.transfers:[]).filter(x=>x&&x.emp&&x.date).concat(recs);
  })});
  if(!okk)return false;
  let conf=false;
  try{conf=await docVerify('settings/projects',function(d){const ids=(d.transfers||[]).map(x=>x&&String(x.id));return recs.every(r=>ids.indexOf(String(r.id))>=0)})}catch(e){conf=false}
  if(conf&&doc){
    S.pj=COID==='sa'?{...doc,list:(doc.list||[]),transfers:(doc.transfers||[]),periods:(doc.periods||[])}:{list:(doc.list||[]),transfers:(doc.transfers||[])};
    try{const st=window.__ik&&window.__ik.ST;if(st){st.c.settings=st.c.settings||{};st.c.settings.projects=JSON.parse(JSON.stringify(doc));st.d['settings/projects']=JSON.parse(JSON.stringify(doc))}}catch(e){}
  }
  return conf;
}
function pjTrBlockHtml(){if(typeof EGM!=='undefined'&&EGM)return '';return '<div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px"><h3 style="margin:0 0 6px;font-size:15px">'+L2('نقل عامل بين المشاريع','Move a worker between projects')+'</h3>'
    +'<p class="muted" style="margin:0 0 8px;font-size:12.5px">'+L2('اختر العامل وتاريخ النقل والمشروع الجديد. يمكن نقل العامل أكثر من مرة، ويُسجَّل كل نقل بتاريخه.','Pick the worker, the move date and the new project. A worker can move more than once and every move is kept with its date.')+'</p>'
    +'<div class="tr-add"><div class="field" style="flex:1 1 100%"><label for="pjTrQ">'+L2('بحث عن العامل: الاسم أو الكود أو رقم الإقامة','Search the worker: name, code or iqama')+'</label><input id="pjTrQ" type="search" autocomplete="off" placeholder="'+L2('أدخل نصاً للتصفية','Type to narrow')+'"></div>'
    +'<div class="field"><label for="pjTrEmp">'+L2('العامل','Worker')+'</label><select id="pjTrEmp"></select></div>'
    +'<div class="field" style="flex:1 1 100%"><label for="pjTrDate">'+L2('تاريخ النقل — يوم/شهر/سنة','Move date - dd/mm/yyyy')+'</label>'
    +'<div style="display:flex;gap:8px;align-items:stretch"><input type="date" id="pjTrDate" style="flex:1 1 auto;min-width:0;min-height:44px;font-size:16px">'
    +'<button type="button" class="btn sm" data-pja="trtoday|" style="min-height:44px">'+L2('اليوم','Today')+'</button></div>'
    +'<div id="pjTrDateHint" style="font-size:12.5px;font-weight:600"></div></div>'
    +'<div class="field"><label for="pjTrTo">'+L2('المشروع الجديد','New project')+'</label><select id="pjTrTo"></select></div>'
    +'<button class="btn primary" id="pjTrAdd" data-pja="tradd|">'+L2('تسجيل النقل','Record the move')+'</button>'
    +'<div id="pjTrWarn" style="display:none;margin-top:8px;font-size:12.5px;font-weight:600;color:#8a5a00"></div></div>'
    +'<div id="pjTrList">'+pjTrRows()+'</div></div>';}
function pjTrFill(){
  const h=$('#pjTrHost');if(!h)return;
  if(!h.innerHTML)h.innerHTML=pjTrBlockHtml();
  const se=$('#pjTrEmp');if(se){const cur=se.value;se.innerHTML=pjTrOpts(($('#pjTrQ')||{}).value||'');if(cur&&se.querySelector('option[value="'+cur+'"]'))se.value=cur}
  pjFill('#pjTrTo',L2('اختر المشروع','Choose a project'));
  pjTrDateSet(PJTD);
  const lst=$('#pjTrList');if(lst)lst.innerHTML=pjTrRows();
}
function pjTrOpts(q){
  q=String(q||'').trim().toLowerCase();
  let list=activeEmps();
  if(q)list=list.filter(function(e){return [e.name,e.code,e.iqama].some(function(v){return v!=null&&String(v).toLowerCase().indexOf(q)>=0})});
  list=list.slice().sort(__cc);
  return list.map(e=>'<option value="'+esc(e.code)+'">'+esc(e.name)+' — '+L2('حاليًا: ','now: ')+esc(pjCur(e))+'</option>').join('');
}
function pjInvRisk(ds){  const m=String(ds||'').slice(0,7);if(!/^\d{4}-\d{2}$/.test(m))return null;  try{const L=(window.IK&&window.IK.locks)?window.IK.locks():[];if(L&&L.some(function(x){return x&&x.status==='closed'&&String(x.month)===m}))return{kind:'closed',month:m}}catch(e){}  let hit=null;  try{(S.invs||[]).forEach(function(x){if(hit||!x)return;if(invSt(x)!=='approved')return;const f=String(x.from||''),t=String(x.to||'');if(f&&t&&ds>=f&&ds<=t)hit={kind:'inv',month:m,no:String(x.no||'')}})}catch(e){}  return hit;}
function pjRiskText(r,btn){  if(!r)return '';  const b=btn||L2('تأكيد النقل','Confirm the move');  const head=r.kind==='closed'    ?L2('هذا الشهر مغلق','This month is closed')    :L2('يوجد على هذا الشهر فاتورة معتمدة','This month has an approved invoice')+(r.no?' ('+r.no+')':'');  return head+L2(' — النقل سيغيّر توزيع المشروع في تقرير هذا الشهر. اضغط «',' - the move will change the project split in that month report. Tap "')+b+L2('» لو ماشي.','" to go ahead.');}
function pjTrArmReset(){PJARM='';const w=document.getElementById('pjTrWarn');if(w){w.style.display='none';w.textContent=''}const bt=document.getElementById('pjTrAdd');if(bt)bt.textContent=L2('تسجيل النقل','Record the move')}
function pjTrRows(){
  const l=pjTransfers().slice().sort((a,b)=>a.date<b.date?1:-1);
  if(!l.length)return '<div class="empty" style="margin-top:8px">'+L2('لا توجد عمليات نقل مسجلة.','No moves recorded yet.')+'</div>';
  return l.map(x=>{const e=S.emps.find(y=>String(y.code)===String(x.emp))||{};
    return '<div class="tr-row"><span class="tr-nm"><b>'+esc(e.name||x.emp)+'</b></span><span class="muted" style="font-size:12.5px">'+L2('من','from')+' '+dmyW(x.date)+'</span><span class="pill" style="--c:var(--accent)">'+esc(x.to||'')+'</span>'+(function(){const rk=pjInvRisk(x.date);return rk?'<span style="font-size:11.5px;font-weight:700;color:#8a5a00">'+esc(rk.kind==='closed'?L2('شهر مقفول','closed month'):L2('فاتورة معتمدة','invoiced'))+'</span>':''})()+'<button class="btn sm danger" data-pja="trdel|'+esc(x.id)+'">'+L2('حذف','Delete')+'</button></div>'}).join('');
}
const pjClick=async e=>{
  const b=e.target.closest('[data-pja]');if(!b||isViewer())return;
  const k=b.dataset.pja.indexOf('|'),op=b.dataset.pja.slice(0,k),id=b.dataset.pja.slice(k+1);
  if(op==='add'){
    const n=($('#pjNewN').value||'').trim();if(!n)return;
    if(pjList().some(p=>p.name===n)){toast(L2('المشروع موجود بالفعل','This project already exists'));return}
    S.pj={list:pjList().concat([{id:'p'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),name:n,active:true}])};
    pjSave();renderProjects();renderDaily();renderMonthly();renderExec();return;
  }
  if(op==='edit'){PJE=id;renderProjects();return}
  if(op==='cancel'){PJE=null;renderProjects();return}
  if(op==='save'){
    const p=pjObj(id),n=($('#pjEN').value||'').trim();if(!p||!n)return;
    if(pjList().some(x=>x.id!==id&&x.name===n)){toast(L2('المشروع موجود بالفعل','This project already exists'));return}
    const old=p.name;p.name=n;PJE=null;pjSave();
    const movers=S.emps.filter(e=>pjVal(e)===old);
    for(const w of movers){if(!await safe(()=>DB.collection('employees').doc(w.id).update({proj:n})))break}
    renderProjects();renderDaily();renderMonthly();renderExec();renderEmps();return;
  }
  if(op==='plan'){PJP=(PJP===id?'':id);renderProjects();return}
  if(op==='toggle'){const p=pjObj(id);if(!p)return;p.active=(p.active===false);pjSave();renderProjects();return}
  if(op==='trtoday'){pjTrDateSet('');return}
  if(op==='tradd'){
    const emp=$('#pjTrEmp').value,dt=$('#pjTrDate').value,pj=$('#pjTrTo').value;
    if(!emp||!dt||!pj){toast(L2('اختر العامل والتاريخ والمشروع','Pick the worker, the date and the project'));return}
    const e=S.emps.find(y=>String(y.code)===String(emp));
    if(e&&pj===pjCur(e)){toast(L2('العامل مسجل بالفعل على هذا المشروع','The worker is already on this project'));return}
    const risk=pjInvRisk(dt),armKey=String(emp)+'|'+String(dt)+'|'+String(pj);
    if(risk&&PJARM!==armKey){
      PJARM=armKey;const w=$('#pjTrWarn');if(w){w.style.display='';w.textContent=pjRiskText(risk)}
      const bt=$('#pjTrAdd');if(bt)bt.textContent=L2('تأكيد النقل','Confirm the move');
      toast(pjRiskText(risk));return;
    }
    PJARM='';{const w=$('#pjTrWarn');if(w){w.style.display='none';w.textContent=''}}
    const okTr=await pjAddTransfers([pjTrRec(emp,dt,pj)]);
    PJTD='';renderProjects();renderDaily();renderMonthly();renderExec();try{pjTrFill()}catch(e){}
    toast(okTr?L2('تم تسجيل النقل','Move recorded'):pestFailMsg());return;
  }
  if(op==='trdel'){
    let doc=null,conf=false;
    const okk=await safe(async function(){doc=await docWrite('settings/projects','settings',function(d){
      d.list=Array.isArray(d.list)?d.list:[];
      d.transfers=(Array.isArray(d.transfers)?d.transfers:[]).filter(x=>String(x.id)!==String(id));
    })});
    if(okk){try{conf=await docVerify('settings/projects',function(d){return !(d.transfers||[]).some(x=>String(x.id)===String(id))})}catch(e){conf=false}}
    if(conf&&doc){S.pj={list:(doc.list||[]),transfers:(doc.transfers||[])};try{const st=window.__ik&&window.__ik.ST;if(st){st.c.settings=st.c.settings||{};st.c.settings.projects=JSON.parse(JSON.stringify(doc));st.d['settings/projects']=JSON.parse(JSON.stringify(doc))}}catch(e){}}
    renderProjects();renderDaily();renderMonthly();renderExec();try{pjTrFill()}catch(e){}toast(conf?L2('تم حذف النقل','Move deleted'):pestFailMsg());return;
  }
  if(op==='del'){
    if(PJA!==id){PJA=id;renderProjects();setTimeout(()=>{if(PJA===id){PJA='';renderProjects()}},6000);return}
    PJA='';S.pj={list:pjList().filter(p=>p.id!==id)};pjSave();renderProjects();renderDaily();renderMonthly();renderExec();return;
  }
};
$('#pjMgr').addEventListener('click',pjClick);
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#pjTrHost'))pjClick(e)});
$('#pjMgr').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='pjNewN'){const b=$('#pjMgr [data-pja="add|"]');if(b)b.click()}});
document.addEventListener('change',e=>{const d=e.target;if(d&&d.id==='pjTrDate'){PJTD=d.value||'';pjTrDateHint();pjTrArmReset()}else if(d&&(d.id==='pjTrEmp'||d.id==='pjTrTo')){pjTrArmReset()}else if(d&&(d.id==='pjEstM'||d.id==='pjEstT')){const h=d.closest('[data-pjn]');if(h)pjEstSave(h.getAttribute('data-pjn'),d.id==='pjEstT'?'_total':pjEstMonth(),d.value)}});
document.addEventListener('input',e=>{
  const q=e.target;if(!q||q.id!=='pjTrQ')return;
  const se=$('#pjTrEmp');if(!se)return;
  const cur=se.value;
  se.innerHTML=pjTrOpts(q.value);
  if(cur&&se.querySelector('option[value="'+cur+'"]'))se.value=cur;
});
$('#pjMgr').addEventListener('input',e=>{const d=e.target;if(d&&d.id==='pjTrDate'){PJTD=d.value||'';pjTrDateHint()}});

/* --- trades manager (Settings) --- */
let TRE=null,TRA='';
function renderTrMgr(){
  const box=$('#trMgr');if(!box)return;
  const ae=document.activeElement;if(ae&&box.contains(ae)&&/INPUT|SELECT/.test(ae.tagName))return;
  const list=trList();
  const rows=list.map(t=>{
    const n=trUsed(t.id),ed=TRE===t.id,off=t.active===false,arm=TRA===t.id,id=esc(t.id);
    const nm=ed?'<input class="tr-in" id="trEN" value="'+esc(t.name)+'" aria-label="'+L2('الاسم','Name')+'"><input class="tr-in" id="trEE" value="'+esc(t.nameEn||'')+'" placeholder="English" aria-label="English">'
      :'<span class="tr-nm"><b>'+esc(t.name)+'</b>'+(t.nameEn?' <span class="muted">· '+esc(t.nameEn)+'</span>':'')+'</span>';
    const act=ed?'<button class="btn sm primary" data-tra="save|'+id+'">'+L2('حفظ','Save')+'</button><button class="btn sm" data-tra="cancel|'+id+'">'+L2('إلغاء','Cancel')+'</button>'
      :'<button class="btn sm" data-tra="edit|'+id+'">'+L2('تعديل','Edit')+'</button><button class="btn sm" data-tra="toggle|'+id+'">'+(off?L2('تفعيل','Enable'):L2('تعطيل','Disable'))+'</button><button class="btn sm danger" data-tra="del|'+id+'">'+(arm?L2('تأكيد الحذف','Confirm delete')+(n?' ('+n+')':''):L2('حذف','Delete'))+'</button>';
    return '<div class="tr-row">'+nm+'<span class="pill" style="--c:var(--accent)">'+n+' '+L2('عامل','workers')+'</span><span class="pill" style="--c:'+(off?'var(--off)':'var(--ok)')+'">'+(off?L2('معطّلة','Disabled'):L2('فعّالة','Active'))+'</span><span style="display:flex;gap:6px;flex-wrap:wrap">'+act+'</span></div>'
      +(arm&&n?'<div class="muted" style="font-size:12.5px;margin:-4px 4px 8px">'+L2('سيتم إزالة هذه المهنة من '+n+' عامل.','This trade will be removed from '+n+' worker(s).')+'</div>':'');
  }).join('');
  box.innerHTML='<h2 style="margin:0 0 6px">'+L2('المهن','Trades')+'</h2><p class="muted" style="margin:0 0 10px;font-size:13px">'+L2('أضف المهن ثم اختر مهنة كل عامل من قسم الموظفين. تعطيل المهنة يخفيها من الاختيارات الجديدة دون المساس بالعمال المسجلين عليها.','Add trades, then pick each worker\'s trade in the Workers section. Disabling a trade hides it from new selections without touching workers already assigned to it.')+'</p>'
    +'<div class="tr-add"><div class="field"><label for="trNewN">'+L2('اسم المهنة','Trade name')+'</label><input id="trNewN"></div><div class="field"><label for="trNewE">'+L2('الاسم بالإنجليزية (اختياري)','English name (optional)')+'</label><input id="trNewE"></div><button class="btn primary" data-tra="add|">'+L2('إضافة','Add')+'</button>'+(list.length?'':'<button class="btn" data-tra="seed|">'+L2('إضافة المهن الشائعة','Add common trades')+'</button>')+'</div>'
    +(rows||'<div class="empty">'+L2('لا توجد مهن بعد.','No trades yet.')+'</div>');
}
$('#trMgr').addEventListener('click',async e=>{
  const b=e.target.closest('[data-tra]');if(!b||isViewer())return;
  const k=b.dataset.tra.indexOf('|'),op=b.dataset.tra.slice(0,k),id=b.dataset.tra.slice(k+1);
  if(op==='add'){
    const n=($('#trNewN').value||'').trim();if(!n)return;
    if(trList().some(t=>t.name===n)){toast(L2('المهنة موجودة بالفعل','This trade already exists'));return}
    S.tr.list=trList().concat([{id:'t'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),name:n,nameEn:($('#trNewE').value||'').trim(),active:true}]);
    trSave();renderTrades();return;
  }
  if(op==='seed'){
    const base=[['كهربائي','Electrician'],['سباك','Plumber'],['بنّاء','Mason'],['نجار','Carpenter'],['دهان','Painter'],['مساعد','Helper'],['سائق','Driver']];
    S.tr.list=trList().concat(base.map((x,i)=>({id:'t'+Date.now().toString(36)+i,name:x[0],nameEn:x[1],active:true})));trSave();renderTrades();return;
  }
  if(op==='edit'){TRE=id;renderTrMgr();return}
  if(op==='cancel'){TRE=null;renderTrMgr();return}
  if(op==='save'){
    const t=trObj(id),n=($('#trEN').value||'').trim();if(!t||!n)return;
    if(trList().some(x=>x.id!==id&&x.name===n)){toast(L2('المهنة موجودة بالفعل','This trade already exists'));return}
    t.name=n;t.nameEn=($('#trEE').value||'').trim();TRE=null;trSave();renderTrades();renderEmps();return;
  }
  if(op==='toggle'){const t=trObj(id);if(!t)return;t.active=(t.active===false);trSave();renderTrades();return}
  if(op==='del'){
    if(TRA!==id){TRA=id;renderTrMgr();setTimeout(()=>{if(TRA===id){TRA='';renderTrMgr()}},6000);return}
    TRA='';
    const users=S.emps.filter(x=>x.trade===id);
    if(users.length){if(!needDb())return;for(const w of users){if(!await safe(()=>DB.collection('employees').doc(w.id).update({trade:''})))return}}
    S.tr.list=trList().filter(t=>t.id!==id);trSave();renderTrades();renderEmps();toast(L2('تم حذف المهنة','Trade deleted'));
  }
});
$('#trMgr').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='trNewN'||e.target.id==='trNewE')){const b=$('#trMgr [data-tra="add|"]');if(b)b.click()}});
['#eFTrade','#eFProj'].forEach(q=>$(q).addEventListener('change',()=>{S.empPage=0;renderEmps()}));
/* --- trades summary (Summary section, last punch day) --- */
function renderTrSummary(){
  const box=$('#trSummary');if(!box)return;
  const pop=trPop();if(!pop.length){box.innerHTML='';return}
  const ref=ctlRef(),gs=trGroup(pop);
  const hint=!trList().length?'<p class="muted" style="margin:0 0 8px;font-size:13px">'+L2('لا توجد مهن بعد. يضيفها المدير من مركز التحكم ← الإعدادات.','No trades yet. An admin can add them under Control Center → Settings.')+'</p>':'';
  const rows=gs.map(g=>{
    const gEmp=g.emps.filter(e=>!exclOn(e,ref)),rr=gEmp.map(e=>dayStatus(e,ref)),p=rr.filter(r=>r.key==='present').length,mins=rr.reduce((a,r)=>a+(r.ext?(r.hours||0):(r.key==='present'?(r.worked||0):0)),0),ar=avgRate(gEmp);
    return '<tr><td>'+esc(g.name)+(g.off?' <span class="muted">('+L2('معطّلة','disabled')+')</span>':'')+'</td><td>'+gEmp.length+'</td><td>'+Math.round(p/gEmp.length*100)+'% <span class="muted">('+p+')</span></td><td>'+hrs(mins)+'</td><td>'+(ar?money(ar):'—')+'</td></tr>';
  }).join('');
  box.innerHTML='<h3 style="margin:0 0 8px">'+L2('ملخص المهن','Trades summary')+' <small class="muted">· '+dmy(ref)+'</small></h3>'+hint
    +'<div class="tablebox"><table class="tr-tbl"><thead><tr><th>'+L2('المهنة','Trade')+'</th><th>'+L2('العمال','Workers')+'</th><th>'+L2('نسبة الحضور','Attendance')+'</th><th>'+L2('الساعات','Hours')+'</th><th>'+L2('متوسط سعر الساعة','Avg hourly rate')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
/* --- trades charts (Charts section, selected month) --- */
function renderTrCharts(){
  const box=$('#trCharts');if(!box)return;
  if(!MG.m){box.innerHTML='';return}
  const m=MG.m,ym=m.split('-').map(Number),last=new Date(ym[0],ym[1],0).getDate(),isCur=m===TODAY.slice(0,7),to=isCur?+TODAY.slice(8):last,rng=[1,Math.min(to,last)];
  const ids=new Set(mgBase().map(e=>e.id||e.code)),st=monthStats(m,e=>ids.has(e.id||e.code),rng),g={};
  st.forEach(t=>{const k=t.emp.trade&&trObj(t.emp.trade)?t.emp.trade:'_none',o=g[k]=g[k]||{k:k,n:0,h:0,p:0,a:0};o.n++;o.h+=t.tot;o.p+=t.present;o.a+=t.absent});
  const keys=trList().map(t=>t.id).filter(k=>g[k]).concat(g._none?['_none']:[]);
  if(!keys.length){box.innerHTML='';return}
  const nm=k=>k==='_none'?L2('بدون مهنة','No trade'):trName(k),rate=o=>(o.p+o.a)?o.p/(o.p+o.a)*100:0,mh=Math.max.apply(null,keys.map(k=>g[k].h).concat([1]));
  const rowR=k=>'<div class="mg-row" style="cursor:default"><span>'+esc(nm(k))+' <small class="muted">· '+g[k].n+'</small></span><span class="mg-bar"><i style="width:'+Math.max(2,rate(g[k]))+'%;background:#17803c"></i></span><b>'+Math.round(rate(g[k]))+'%</b></div>';
  const rowH=k=>'<div class="mg-row" style="cursor:default"><span>'+esc(nm(k))+'</span><span class="mg-bar"><i style="width:'+Math.max(2,g[k].h/mh*100)+'%;background:var(--accent)"></i></span><b>'+hrs(g[k].h)+'</b></div>';
  box.innerHTML='<h3 style="margin:6px 0 10px">'+L2('المهن · الحضور والساعات للشهر','Trades · attendance and hours for the month')+' <small class="muted">'+esc(m)+'</small></h3><div class="mg-grid"><div class="mg-card s7" style="grid-column:span 6"><h3>'+L2('نسبة الحضور لكل مهنة','Attendance rate by trade')+'</h3><div class="tr-bars">'+keys.map(rowR).join('')+'</div></div><div class="mg-card s5" style="grid-column:span 6"><h3>'+L2('إجمالي الساعات لكل مهنة','Total hours by trade')+'</h3><div class="tr-bars">'+keys.map(rowH).join('')+'</div></div></div>';
}
/* --- alerts --- */
const ALT={expx:{ar:'انتهاء مستند (حقل إضافي)',en:'Document expiry',c:'#a16207'},pmexp:{ar:'انتهاء رخصة العمل (موظف)',en:'Work permit expiry',c:'#b45309'},scexp:{ar:'انتهاء كارنيه هيئة المهندسين (موظف)',en:'Engineers card expiry',c:'#a16207'},iqexp:{ar:'انتهاء الإقامة (موظف)',en:'Iqama expiry',c:'#b45309'},ctexp:{ar:'انتهاء العقد (موظف)',en:'Contract expiry',c:'#9a3412'},late:{ar:'تأخر عن الحضور',en:'Late arrival',c:'#d99a1c'},absent:{ar:'غياب بدون إذن',en:'Absence without notice',c:'#d62b34'},nopo:{ar:'نسيان بصمة الانصراف',en:'Missing punch-out',c:'#7c4ab8'},hours:{ar:'تجاوز حد ساعات اليوم',en:'Over daily hours cap',c:'#0f5fa8'},streak:{ar:'غياب متتالي',en:'Consecutive absence',c:'#8b1a1a'}};
const AL={res:null};let alMemo={sig:'',list:[]};
const daysBetween=(a,b)=>Math.round((parseYmd(b)-parseYmd(a))/864e5);
function alSig(){let n=0;Object.keys(S.punchDocs||{}).forEach(k=>{n+=((S.punchDocs[k]||{}).items||[]).length});return [S.emps.length,n,Object.keys(S.hadj||{}).length,JSON.stringify(S.ar),JSON.stringify(S.cfg),TODAY,S.alres.length,LANG,JSON.stringify(S.emps.map(e=>(e.trade||'')+(e.iqx||'')+(e.ctx||'')+(e.pmx||'')+(e.scx||'')+Object.keys(e).filter(k=>k.slice(0,4)==='exp_').map(k=>e[k]).join()+JSON.stringify(S.expx||[]),JSON.stringify(S.ksaProjectShifts||[])))].join('|')}
function alCompute(){
  const sig=alSig();if(alMemo.sig===sig)return alMemo.list;
  const cfg=arCfg(),R=cfg.rules,ref=ctlRef(),cs=S.cfg,days=[],out=[],res={};
  S.alres.forEach(r=>{res[r.key]=r});
  for(let i=cfg.win-1;i>=0;i--){const d=addDays(ref,-i);if(d<=TODAY&&dayIdx[d])days.push(d)}
  const T=(type,key,date,e,reason)=>out.push({type:type,key:key,date:date,e:e,reason:reason,res:res[key]||null});
  activeEmps().forEach(e=>{
    if(e.kind==='ext')return;
    let st=0,s0='',s1='';const abs=[];
    const close=()=>{if(R.streak.on&&st>=R.streak.v)T('streak','streak|'+e.code+'|'+s0,s1,e,L2('غياب '+st+' أيام متتالية (من '+dmy(s0)+' إلى '+dmy(s1)+')',st+' consecutive absent days ('+dmy(s0)+' → '+dmy(s1)+')'));st=0};
    days.forEach(d=>{
      const r=dayStatus(e,d);
      if(r.key==='weekend'||r.key==='holiday'||r.key==='future'||r.key==='excluded')return;
      if(r.key==='absent'){if(!st)s0=d;st++;s1=d;abs.push(d);return}
      close();
      if(r.in==null)return;
      const start=toMin(expectedShiftFor(e,d).start),lm=r.in-start;
      if(R.late.on&&lm>=R.late.v&&lm>0)T('late','late|'+e.code+'|'+d,d,e,L2('تأخر '+lm+' دقيقة (دخول '+fmt(r.in)+')',lm+' min late (in '+fmt(r.in)+')'));
      if(R.nopo.on&&r.noOut&&daysBetween(d,TODAY)>=R.nopo.v)T('nopo','nopo|'+e.code+'|'+d,d,e,L2('بصمة حضور '+fmt(r.in)+' بدون بصمة انصراف','Check-in '+fmt(r.in)+' without a check-out'));
      const wm=r.ext?(r.hours||0):(r.worked||0);
      if(R.hours.on&&wm>R.hours.v*60)T('hours','hours|'+e.code+'|'+d,d,e,L2('عمل '+hrs(wm)+' والحد '+R.hours.v+' ساعة','Worked '+hrs(wm)+', cap is '+R.hours.v+' h'));
    });
    close();
    if(R.absent.on&&abs.length>=R.absent.v)abs.forEach(d=>T('absent','absent|'+e.code+'|'+d,d,e,L2('غياب بدون إذن','Absence without notice')+(abs.length>1?' ('+abs.length+' '+L2('في الفترة','in window')+')':'')));
  });
  expRows().forEach(x=>T(x.type,'exp|'+x.e.code+'|'+(x.f||x.type)+'|'+x.date,x.date,x.e,(x.label?x.label+': ':'')+expReason(x)));
  out.sort((a,b)=>b.date.localeCompare(a.date)||__ccE(a,b));
  alMemo={sig:sig,list:out};return out;
}
function renderArRules(){
  const box=$('#alRules');if(!box||S.tab!=='center')return;
  const ae=document.activeElement;if(ae&&box.contains(ae)&&ae.tagName==='INPUT')return;
  const c=arCfg(),M={late:['تأخر عن الحضور','Late arrival','دقيقة تأخر أو أكثر','minutes late or more'],absent:['غياب بدون إذن','Absence without notice','عدد أيام الغياب في الفترة لبدء التنبيه','absences in the window to trigger'],nopo:['نسيان بصمة الانصراف','Missing punch-out','يوم على الأقل مرّ على اليوم (0 يشمل اليوم الحالي)','days old at least (0 includes today)'],hours:['تجاوز حد ساعات اليوم','Over daily hours cap','ساعات كحد أقصى في اليوم','hours maximum per day'],streak:['غياب متتالي','Consecutive absence','أيام غياب متتالية','consecutive absent days']};
  box.innerHTML='<h2 style="margin:0 0 6px">'+L2('قواعد التنبيهات','Alert rules')+'</h2><p class="muted" style="margin:0 0 8px;font-size:13px">'+L2('فعّل أو عطّل كل قاعدة وعدّل حدّها. التغييرات تُحفظ تلقائياً.','Switch each rule on or off and adjust its threshold. Changes save automatically.')+'</p>'
    +Object.keys(M).map(k=>'<div class="ar-rule"><label class="on"><input type="checkbox" data-arr="'+k+'|on"'+(c.rules[k].on?' checked':'')+'>'+L2(M[k][0],M[k][1])+'</label><span class="ar-v"><input type="number" min="'+ARMIN[k]+'" step="1" inputmode="numeric" data-arr="'+k+'|v" value="'+c.rules[k].v+'" aria-label="'+L2(M[k][0],M[k][1])+'"><span class="muted" style="font-size:12.5px">'+L2(M[k][2],M[k][3])+'</span></span></div>').join('')
    +'<div class="ar-rule"><span style="flex:1 1 220px;font-weight:700">'+L2('نافذة الفحص','Look-back window')+'</span><span class="ar-v"><input type="number" min="1" max="120" step="1" inputmode="numeric" data-arr="_|win" value="'+c.win+'" aria-label="window"><span class="muted" style="font-size:12.5px">'+L2('يوماً حتى آخر يوم بصمات','days up to the last punch day')+'</span></span></div>';
}
$('#alRules').addEventListener('change',e=>{
  const t=e.target.closest('[data-arr]');if(!t||isViewer())return;
  const k=t.dataset.arr.split('|')[0],f=t.dataset.arr.split('|')[1];
  S.ar=S.ar||{win:AR0.win,rules:{}};S.ar.rules=S.ar.rules||{};
  if(k==='_')S.ar.win=Math.max(1,Math.min(120,Math.round(+t.value||AR0.win)));
  else{const r=S.ar.rules[k]=Object.assign({},AR0.rules[k],S.ar.rules[k]);if(f==='on')r.on=t.checked;else r.v=Math.max(ARMIN[k],Math.round(+t.value)||ARMIN[k])}
  arSave();alMemo.sig='';renderAlerts();
});
function egAlertsHtml(){
  try{
    if(typeof COID==='undefined'||COID!=='eg')return null;
    var out=[],emp={};activeEmps().forEach(function(e){emp[String(e.code)]=e});
    var lastPunch=(typeof egLastPunchDay==='function')?egLastPunchDay():null;
    var day=lastPunch||TODAY;
    var it=((S.punchDocs||{})[day]||{}).items||[];
    var by={};
    it.forEach(function(x){var p=String(x).split('@');(by[p[0]]=by[p[0]]||[]).push({hm:p[1],t:p[2]})});
    var sh=egShiftCfg(),grace=(+((S.cfg||{}).grace)||10);
    var late=[],noIn=[],noOut=[],absent=[];
    Object.keys(by).forEach(function(code){
      var ps=by[code],ins=ps.filter(function(p){return p.t!=='O'}),outs=ps.filter(function(p){return p.t==='O'});
      var e=emp[code],nm=e?e.name:('كود '+code);
      if(!ins.length&&outs.length)noIn.push({code:code,name:nm});
      if(ins.length&&!outs.length)noOut.push({code:code,name:nm});
      if(ins.length){var f=Math.min.apply(null,ins.map(function(p){return egMin(p.hm)}));if(f>sh.inMin+grace)late.push({code:code,name:nm,mins:f-sh.inMin-grace})}
    });
    activeEmps().forEach(function(e){if(!e.excl&&!by[String(e.code)])absent.push({code:e.code,name:e.name})});
    var d=dhS(),missN=(typeof egMissCases==='function')?egMissCases(d.from,d.to):0;
    var tot=late.length+noIn.length+noOut.length;
    var rows=[];
    late.sort(function(a,b){return b.mins-a.mins}).slice(0,40).forEach(function(x){rows.push(['تأخير','تأخير '+x.mins+' دقيقة',x.name,x.code,day])});
    noOut.slice(0,40).forEach(function(x){rows.push(['بصمة ناقصة','دخول بدون خروج',x.name,x.code,day])});
    noIn.slice(0,40).forEach(function(x){rows.push(['بصمة ناقصة','خروج بدون دخول',x.name,x.code,day])});
    var head='<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">'
      +'<div style="font-weight:800;font-size:15px">تنبيهات '+dmy(day)+'</div>'
      +'<span class="pill" style="--c:#b45309">تأخير: '+late.length+'</span>'
      +'<span class="pill" style="--c:#b42318">دخول بدون خروج: '+noOut.length+'</span>'
      +'<span class="pill" style="--c:#b42318">خروج بدون دخول: '+noIn.length+'</span>'
      +'<span class="pill" style="--c:#5b6b80">بدون بصمة: '+absent.length+'</span>'
      +'<span class="pill" style="--c:#0f766e">البصمات الناقصة في الشهر: '+missN+'</span></div>';
    if(!tot&&!absent.length)return head+'<div class="empty">لا توجد تنبيهات في '+dmy(day)+'.</div>';
    var tb=rows.length?('<div class="tablebox"><table><thead><tr><th>النوع</th><th>التنبيه</th><th>العامل</th><th>الكود</th><th>اليوم</th></tr></thead><tbody>'
      +rows.map(function(r){return '<tr><td>'+esc(r[0])+'</td><td>'+esc(r[1])+'</td><td>'+esc(r[2])+'</td><td>'+esc(r[3])+'</td><td>'+dmy(r[4])+'</td></tr>'}).join('')
      +'</tbody></table></div>'):'';
    var ab=absent.length?('<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;font-size:13px">بدون بصمة ('+absent.length+')</summary><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">'
      +absent.slice(0,120).map(function(x){return '<span class="pill" style="--c:#7b8a99">'+esc(x.name)+' <small>'+esc(x.code)+'</small></span>'}).join('')+'</div></details>'):'';
    return head+tb+ab;
  }catch(e){return null}
}
function renderAlerts(){
  try{
    if(typeof COID!=='undefined'&&COID==='eg'){
      var _h=egAlertsHtml();
      if(_h!=null){
        var _l=document.getElementById('alList'),_i=document.getElementById('alInfo');
        if(_i)_i.textContent='تنبيهات محسوبة من بصمات آخر يوم فيه بيانات';
        if(_l){_l.innerHTML=_h;return}
      }
    }
  }catch(e){}
  try{mountEmpDocsCard()}catch(e){}
  const list=alCompute(),open=list.filter(a=>!a.res).length,bd=$('#alBadge');
  if(bd){bd.textContent=open>99?'99+':String(open);bd.hidden=!open}
  if(!$('#alList'))return;
  renderArRules();
  const fill=(q,html)=>{const el=$(q);if(!el||document.activeElement===el)return;const c=el.value;el.innerHTML=html;if(c&&[].some.call(el.options,o=>o.value===c))el.value=c};
  fill('#alTrade','<option value="">'+L2('كل المهن','All trades')+'</option>'+trList().map(t=>'<option value="'+esc(t.id)+'">'+esc(trName(t.id))+'</option>').join('')+'<option value="_none">'+L2('بدون مهنة','No trade')+'</option>');
  fill('#alType','<option value="">'+L2('كل الأنواع','All types')+'</option>'+Object.keys(ALT).map(k=>'<option value="'+k+'">'+(LANG==='en'?ALT[k].en:ALT[k].ar)+'</option>').join(''));
  fill('#alSt','<option value="open">'+L2('غير محلولة','Open')+'</option><option value="res">'+L2('تم حلها','Resolved')+'</option><option value="all">'+L2('الكل','All')+'</option>');
  if(document.activeElement&&document.activeElement.id==='alNote')return;
  const f=$('#alFrom').value,t=$('#alTo').value,tr=$('#alTrade').value,ty=$('#alType').value,st=$('#alSt').value||'open';
  const rows=list.filter(a=>(!f||a.date>=f)&&(!t||a.date<=t)&&(!tr||(tr==='_none'?!(a.e.trade&&trObj(a.e.trade)):a.e.trade===tr))&&(!ty||a.type===ty)&&(st==='all'||(st==='open'?!a.res:!!a.res)));
  $('#alInfo').textContent=L2('عدد التنبيهات: ','Alerts: ')+rows.length+' · '+L2('غير محلولة: ','open: ')+open+' · '+L2('الفحص: آخر '+arCfg().win+' يوماً حتى ','window: last '+arCfg().win+' days to ')+dmy(ctlRef());
  $('#alList').innerHTML=rows.length?rows.map(a=>{
    const m=ALT[a.type],tn='';
    const act=a.res?'<div class="al-res-note">✓ '+L2('تم الحل','Resolved')+' · '+esc(a.res.by||'')+' · '+dmy(String(a.res.at||'').slice(0,10))+(a.res.note?' — '+esc(a.res.note):'')+'</div>'
      :(AL.res===a.key?'<div class="al-act al-resbox"><input id="alNote" placeholder="'+L2('ملاحظة (اختياري)','Note (optional)')+'" aria-label="note"><button class="btn sm primary" data-alsave="'+esc(a.key)+'">'+L2('حفظ','Save')+'</button><button class="btn sm" data-alcancel="1">'+L2('إلغاء','Cancel')+'</button></div>'
      :'<div class="al-act"><button class="btn sm al-res" data-alr="'+esc(a.key)+'">'+L2('تم الحل','Resolved')+'</button></div>');
    return '<div class="al-item" style="--c:'+m.c+'"><div class="al-top"><span class="pill" style="--c:'+m.c+'">'+(LANG==='en'?m.en:m.ar)+'</span><b>'+esc(hideId()?'—':a.e.name)+'</b><span class="muted">'+(hideId()?'':'#'+esc(a.e.code))+(tn?' · '+esc(tn):'')+'</span><span class="al-date">'+dmy(a.date)+'</span></div><div class="al-reason">'+esc(a.reason)+'</div>'+act+'</div>';
  }).join(''):'<div class="empty">'+(st==='open'?L2('لا توجد تنبيهات مفتوحة 🎉','No open alerts 🎉'):L2('لا توجد تنبيهات لهذه الفلاتر.','No alerts for these filters.'))+'</div>';
}
$('#alList').addEventListener('click',async e=>{
  const b=e.target.closest('[data-alr],[data-alsave],[data-alcancel]');if(!b)return;
  if(b.dataset.alr){if(isViewer())return;AL.res=b.dataset.alr;renderAlerts();const i=$('#alNote');if(i)i.focus();return}
  if(b.dataset.alcancel){AL.res=null;renderAlerts();return}
  if(b.dataset.alsave){
    if(isViewer()||!needDb())return;
    const key=b.dataset.alsave,rec={key:key,note:($('#alNote').value||'').trim(),by:AUTH.user?AUTH.user.u:'',at:new Date().toISOString()};
    if(await safe(()=>DB.collection('alertres').doc(uid(key)).set(rec))){AL.res=null;S.alres=S.alres.filter(r=>r.key!==key).concat([rec]);alMemo.sig='';renderAlerts();toast(L2('تم تسجيل الحل','Marked as resolved'))}
  }
});
['#alFrom','#alTo','#alTrade','#alType','#alSt'].forEach(q=>$(q).addEventListener('change',renderAlerts));
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b&&b.dataset.tab==='center'){renderTrades();renderAlerts()}});

/* ---------- share links ---------- */
const APP_URL='https://claude.ai/artifact/Nqm9vt6dcddYANAMe9J17s';
function renderLinks(){
  const b=$('#lkBody');if(!b)return;
  const SEC={summary:'الملخص',charts:'التحليلات',trades:'المهن',alerts:'التنبيهات',workers:'الموظفين',settings:'الإعدادات'},rows=[['البرنامج (الصفحة الرئيسية)',APP_URL]];
  TABS.forEach(x=>{const n=x[1];rows.push([n,APP_URL+'#'+x[0]]);if(x[0]==='center')Object.keys(SEC).forEach(k=>rows.push(['↳ '+n+' ← '+SEC[k],APP_URL+'#center-'+k]))});
  b.innerHTML=rows.map(r=>'<tr><td>'+esc(r[0])+'</td><td style="direction:ltr;font-size:12px;word-break:break-all">'+esc(r[1])+'</td><td><button class="btn sm" data-lk="'+esc(r[1])+'">نسخ</button> <a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(r[0]+'\n'+r[1])+'">واتساب</a></td></tr>').join('');
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-lk]');if(b)copyText(b.dataset.lk)});
const OLDH={ctl:'summary',mgmt:'charts'};
function hashTab(){
  const h=location.hash.slice(1);if(!h)return;
  let sec=null,tab=h;
  if(h.indexOf('center-')===0){sec=h.slice(7);tab='center'}else if(OLDH[h]){sec=OLDH[h];tab='center'}
  if(!TABS.some(x=>x[0]===tab)||!tabVisible(tab))return;
  if(S.tab!==tab){setTab(tab);renderMgmt();renderCtl();renderTrades();renderAlerts();if(tab==='exec')exRefresh()}
  if(sec&&(CC[sec]||sec==='trades'))ccOpen(sec);
}
window.addEventListener('hashchange',hashTab);
window.addEventListener('hashchange',function(){try{var h=location.hash.slice(1);if((h==='slip'||h==='exec')&&window.__egShowTab){var pn=document.getElementById('p-'+h);if(pn&&pn.hidden)window.__egShowTab(h)}}catch(e){}});
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b&&location.hash.slice(1)!==b.dataset.tab){try{location.hash=b.dataset.tab}catch(x){}}});

$('#tkDate').addEventListener('change',e=>{S.tkExpl=true;S.tkDate=e.target.value||TODAY;renderTicker()});
$('#tkPrev').addEventListener('click',()=>{S.tkExpl=true;S.tkDate=addDays(S.tkDate||TODAY,-1);renderTicker()});
$('#tkNext').addEventListener('click',()=>{S.tkExpl=true;const n=addDays(S.tkDate||TODAY,1);S.tkDate=n>TODAY?TODAY:n;renderTicker()});
var __bf=$('#brFlt');if(__bf)__bf.addEventListener('change',e=>{S.br=e.target.value||'all';try{renderAll()}catch(err){}});
document.addEventListener('change',function(ev){var t=ev.target;if(t&&t.id==='brFlt'){S.br=t.value||'all';try{renderAll()}catch(err){}}},true);

/* ---------- language ---------- */
const BUILD_ID='p2439perf';
let LANG='ar';const EN={"القائمة":"Menu","إجازات ومأموريات":"Leaves and Missions","قسيمة الراتب · اختيار العامل والشهر":"Payslip · pick worker and month","قسيمة الراتب":"Payslip","بحث: الاسم أو الكود أو رقم الإقامة":"Search: name, code or iqama","طباعة":"Print","طباعة الكشف":"Print payslip","طباعة الكل":"Print all payslips","المهن":"Trades","الرئيسية":"Home","لوحة المتابعة":"Monitoring Dashboard","المشروع":"Project","المشروع للمحددين":"Project for selected","تعيين المشروع للمحددين":"Set project for selected","استرجاع":"Restore","استرجاع نسخة احتياطية":"Restore a backup","استرجاع واستبدال البيانات":"Restore and replace data","إلغاء":"Cancel","التنبيهات":"Alerts","المهنة للمضافين (اختياري)":"Trade for added workers (optional)","تصفية بالمهنة":"Filter by trade","تعيين المهنة للمحددين":"Set trade for selected","مركز التحكم":"Control Center","الملخص":"Summary","الرسوم والتحليلات":"Charts & Analytics","لوحة التحكم":"Control Panel","الحضور من الإجمالي":"Present out of total","نسبة الحضور":"Attendance rate","غياب":"Absent","من الإجمالي":"of total","ساعة:دقيقة · الساعات الفعلية":"hh:mm · actual hours","تكلفة اليوم":"Today cost","يوم جمعة: الساعات بالمضاعف":"Friday: hours multiplied","حسب الساعات المحتسبة وسعر الساعة":"Counted hours × hourly rate","متوسط الحضور لآخر 7 أيام":"7-day average attendance","عامل في اليوم":"workers per day","أيام":"days","يوم":"day","عمل":"working","آخر يوم بصمات":"Last punch day","العمالة الخارجية فقط.":"External labor only.","لا توجد بصمات لليوم الحالي؛ لذا تعرض الأرقام آخر يوم به بيانات.":"No punches for today; figures are for the latest day with data.","دقيقة":"min","لوحة الإدارة":"Management Dashboard","الساعات اليومية وحضور العمال":"Daily hours and workers on site","التكلفة حسب المهنة":"Cost by profession","حصة الشركات":"Share by company","أهم الملاحظات":"Key insights","ملخص حسب المهنة":"Summary by profession","كل الشركات":"All companies","إعادة ضبط":"Reset","نسبة الحضور":"Attendance rate","إجمالي الساعات":"Total hours","تكلفة العمالة (ريال سعودي)":"Labor cost (SAR)","تكلفة الوجبات (ريال سعودي)":"Meals cost (SAR)","متوسط تكلفة العامل (ريال سعودي)":"Avg cost per worker (SAR)","عن الشهر السابق":"vs previous month","نقطة":"pts","متوسط الساعات للعامل":"Avg hours per worker","الحصة":"Share","لا توجد بيانات لهذه الفلاتر.":"No data for these filters.","الساعات (محور الشمال)":"Hours (left axis)","عدد حضور العمال":"Workers on site","أعلى مهنة تكلفة":"Top cost profession","شركة":"company","تفاصيل إضافية (الإجماليات حسب الوردية وجدول العاملين)":"More details (shift totals and workers table)","تفصيل كل عامل":"Per-worker detail","حد الساعات للعمالة":"Hours cap for external labor","مثال 10":"e.g. 10","احسب للعمالة":"Apply to labor","إلغاء الحد":"Remove cap","أدخل عدد الساعات أولاً":"Enter the number of hours first","تأكيد: تحديد":"Confirm: set","عامل بـ":"workers to","إجمالي الوجبات اليومي":"Daily meals total","التفصيل لكل عامل":"Per-worker detail","فطار (عدد)":"Breakfast (qty)","فطار (قيمة)":"Breakfast (value)","غداء (عدد)":"Lunch (qty)","غداء (قيمة)":"Lunch (value)","عشاء (عدد)":"Dinner (qty)","عشاء (قيمة)":"Dinner (value)","إجمالي اليوم":"Day total","سعر الفطار":"Breakfast price","سعر الغداء":"Lunch price","سعر العشاء":"Dinner price","استثناء يوم":"Exclude a day","الوجبة":"Meal","كل الوجبات":"All meals","فطار":"Breakfast","غداء":"Lunch","عشاء":"Dinner","إضافة استثناء":"Add exception","عدد الوجبات":"Meals count","بند الوجبات":"Meals line","بدون":"None","إضافة للفاتورة":"Add to invoice","خصم من الفاتورة":"Deduct from invoice","أيام مستثناة":"Excluded days","لا توجد أيام مستثناة.":"No excluded days.","سجل الفواتير":"Invoice Register","فاتورة مقاول":"Contractor invoice","فاتورة وجبات":"Meals invoice","إصدار وتحميل PDF":"Issue & download PDF","تحميل مسودة PDF":"Download draft PDF","مسودة فاتورة PDF":"Draft invoice PDF","إصدار الفاتورة المختصرة PDF":"Issue short invoice PDF","تأكيد: إصدار فاتورة جديدة":"Confirm: issue a new invoice","الرقم":"No.","تاريخ الإصدار":"Issue date","قبل الضريبة":"Before VAT","الضريبة":"VAT","عدد الفواتير":"Invoices count","إجمالي الفواتير (ريال سعودي)":"Total invoices (SAR)","لا توجد فواتير مصدرة بعد.":"No invoices issued yet.","وجبات":"Meals","مقاول":"Contractor","ملخص اليوم":"Today summary","الحضور حسب الوظيفة":"Attendance by position","اضغط على وظيفة لتصفية الجدول":"Click a position to filter the table","اضغط على وظيفة لتصفية التقرير":"Click a position to filter the report","تكلفة اليوم (ريال سعودي)":"Today cost (SAR)","لا توجد بيانات لهذه الفئة.":"No data for this category.","ريال سعودي":"SAR","توزيع التكلفة حسب":"Cost distribution by","اضغط على أي شريط لتصفية التقرير كله":"Click any bar to filter the whole report","الساعات اليومية":"Daily hours","أعلى يوم":"Peak day","نسبة الضريبة % (اختياري)":"VAT % (optional)","تقرير تفصيلي PDF":"Detailed report PDF","فاتورة مختصرة PDF":"Short invoice PDF","الفاتورة المختصرة":"Short invoice","الوجبات":"Meals","تقرير الوجبات":"Meals Report","اسم المطعم":"Restaurant name","سعر الوجبات لليوم (ريال)":"Daily meals price (SAR)","سعر الوجبات لليوم":"Daily meals price","إجمالي أيام الحضور":"Total attendance days","المبلغ المستحق للمطعم":"Amount due to the restaurant","أيام الحضور":"Attendance days","سعر اليوم (ريال)":"Day price (SAR)","المبلغ (ريال)":"Amount (SAR)","يُحوَّل مبلغ":"Amount transferred:","إلى مطعم":"to restaurant","عن الفترة":"for the period","روابط المشاركة":"Share links","نسخ":"Copy","واتساب":"WhatsApp","إرسال واتساب":"Send WhatsApp","إرسال ايميل":"Send Email","مشاهدة كاملة":"Full view (read only)","مشاهدة كاملة (كل الشاشات بدون تعديل)":"Full view (read only, every screen)","حسابك للمشاهدة فقط":"Your account is view-only","حسابك للمشاهدة الكاملة: لا يمكن التعديل":"Your account is full view: changes are not allowed","البرنامج (الصفحة الرئيسية)":"Program (home)","الرابط":"Link","الصفحة":"Page","مقارنة الفاتورة بإجمالي المهن في التقرير الشهري":"Invoice vs monthly profession totals","ساعات الفاتورة":"Invoice hours","ساعات الشهري":"Monthly hours","فرق الساعات":"Hours diff","مبلغ الفاتورة":"Invoice amount","مبلغ الشهري":"Monthly amount","الفرق":"Difference","تفاصيل العمال (للمطابقة مع التقرير الشهري)":"Worker details (to reconcile with the monthly report)","الفترة المحسوبة":"Period counted","أيام الحضور":"Attendance days","تحويلهم لعمالة خارجية":"Convert them to external labor","تأكيد: تحويل":"Confirm: convert","عامل لعمالة خارجية":"workers to external labor","تم التحويل":"Converted","إجمالي كل مهنة":"Total per profession","عدد العمال":"Workers","نفس فترة التقرير الشهري":"Same period as monthly report","فاتورة المقاول لنفس الفترة":"Contractor invoice for this period","اسم المقاول (يظهر في الفاتورة)":"Contractor name (shown on invoice)","أدخل الاسم هنا":"Type the name here","كل العمالة الخارجية":"All external labor","فاتورة المقاول":"Contractor Invoice","من تاريخ":"From date","إلى تاريخ":"To date","نسبة الضريبة %":"VAT %","مستخدم (مشاهدة فقط)":"User (view only)","مستخدم":"User","حسابك للمشاهدة فقط":"Your account is view-only","طلب الدخول":"Access request","دخول المدير":"Admin sign-in","إرسال الاسم":"Send name","اسمك (اختياري)":"Your name (optional)","قبول":"Approve","رفض":"Reject","إيقاف":"Revoke","طلبات الدخول والأجهزة":"Access requests & devices","بانتظار الموافقة":"Pending","مسموح":"Allowed","مرفوض":"Rejected","الجهاز":"Device","إجمالي التكلفة":"Total cost","متوسط التكلفة للحاضر":"Avg cost per present","الجدول التفصيلي":"Detail table","تكلفة اليوم حسب":"Today's cost by","التكلفة (ريال)":"Cost (SAR)","الحضور":"Present","الراتب = الساعات المحتسبة × سعر الساعة (الجمعة بالمضاعف).":"Salary = counted hours × hourly rate (Friday uses the multiplier).","حاضر على نظام معين أو بدون سعر ساعة غير محسوبين.":"present on salaried system or without hourly rate, not costed.","إجمالي":"Total","تسجيل الدخول":"Sign in","دخول":"Enter","خروج":"Log out","إنشاء الحساب":"Create account","إنشاء حساب المدير":"Create admin account","اسم المستخدم":"Username","كلمة المرور":"Password","تأكيد كلمة المرور":"Confirm password","المستخدمون":"Users","مدير":"Admin","مشاهدة":"View only","الصلاحية":"Role","إضافة / تغيير كلمة المرور":"Add / change password","كل المهن":"All professions","إجمالي الحضور":"Total present","حاضر":"present","من يوم":"From day","إلى يوم":"To day","نسخة احتياطية":"Backup","أيام ناقصة بصمة":"Days missing a punch","يوم ناقص بصمة":"days missing a punch","محسوب بصفر ساعات حتى يتم تعديل الساعات يدوياً":"counted as 0 hours until you adjust hours manually","تم حفظ النسخة الاحتياطية":"Backup saved","حضور اليوم حسب":"Today's attendance by","اضغط على كارت لتصفية الجدول":"Click a card to filter the table","تصفية":"Filter","تقسيم حسب":"Group by","الفئة":"Category","لا توجد بيانات. غيّر الفئة أو أضف الوظيفة والجنسية وشركة التوريد في بيانات العمال.":"No data. Change the category or add profession, nationality and supplier to worker records.","حضور اليوم حسب المهنة":"Today's attendance by profession","اضغط على وظيفة لتصفية الجدول":"Click a position to filter the table","تصفية بالمهنة":"Filtered by profession","إلغاء التصفية":"Clear filter","متابعة الحضور": "Attendance Tracking", "تقرير يومي من بصمات الماكينة: حضر، غياب": "Daily report from machine punches: present, absent", "تقرير اليوم": "Daily Report", "الموظفين": "Employees", "الموظفون": "Employees", "الموظف": "Employee", "موظفين": "employees", "موظف": "employee", "عمالة خارجية": "External Labor", "تقرير العمالة الخارجية": "External Labor Report", "تفاصيل الحسبة": "Calculation Details", "مأموريات وإجازات": "Missions & Leaves", "البصمات": "Punches", "التقرير الشهري": "Monthly Report", "الإعدادات": "Settings", "اليوم السابق": "Previous day", "اليوم التالي": "Next day", "اليوم": "Today", "التاريخ": "Date", "بحث": "Search", "اسم أو كود": "Name or code", "اسم أو كود أو قسم": "Name, code or dept", "كل الأقسام": "All departments", "القسم": "Department", "الوردية": "Shift", "الأولى": "First", "الثانية": "Second", "الكل": "All", "نظام الحساب": "Pay system", "معين": "Salaried", "يومية": "Daily wage", "غير محدد": "Unspecified", "نسخ ملخص اليوم": "Copy day summary", "نسخ إجمالي اليوم": "Copy day total", "نسخ ملخص الشهر": "Copy month summary", "ملف للطباعة": "Print file", "تحميل PDF": "Download PDF", "إلغاء الفلاتر": "Clear filters", "الإجماليات حسب الوردية ونظام الحساب": "Totals by shift and pay system", "الإجماليات": "Totals", "الإجمالي": "Total", "الحالة": "Status", "حضور": "In", "انصراف": "Out", "تأخير": "Late", "إضافي / ساعات / ملاحظة": "Overtime / hours / note", "العدد": "Count", "حضر": "Present", "غياب": "Absent", "مأمورية": "Mission", "إجازة رسمية": "Public holiday", "إجازة مرضية": "Sick leave", "إجازة": "Leave", "مرضي": "Sick", "سفر": "Travel", "متأخرين": "Late", "متأخرون": "Late arrivals", "ساعات العمل": "Work hours", "النظام": "System", "عدد العاملين": "Workers", "أيام الحضور": "Attendance days", "أيام الغياب": "Absence days", "دقائق التأخير": "Late minutes", "ساعات الإضافي": "Overtime hours", "المحتسبة": "Counted", "مرات التأخير": "Late times", "عطلة أسبوعية": "Weekend", "إضافة موظف": "Add employee", "تعديل موظف": "Edit employee", "كود البصمة (رقم الموظف على الماكينة)": "Punch code (machine ID)", "الكود": "Code", "الاسم": "Name", "بداية الدوام": "Shift start", "نهاية الدوام": "Shift end", "النوع": "Type", "الوردية الأولى": "First shift", "الوردية الثانية": "Second shift", "الأولى (افتراضي)": "First (default)", "سعر الساعة": "Hourly rate", "الجنسية": "Nationality", "رقم الإقامة": "Residency no.", "تاريخ بدء العمل": "Start date", "بدء العمل": "Start", "المهنة": "Profession", "شركة توريد العمالة": "Labor supplier company", "شركة التوريد": "Supplier company", "حفظ الإعدادات": "Save settings", "حفظ": "Save", "إلغاء التعديل": "Cancel edit", "تعديل": "Edit", "تأكيد الحذف": "Confirm delete", "حذف": "Delete", "الدوام": "Hours", "اترك بداية ونهاية الدوام فارغة ليأخذ الموظف الدوام العام من الإعدادات.": "Leave shift start/end empty to use the default shift from settings.", "إضافة جماعية": "Bulk add", "إضافة الكل": "Add all", "رفع شيت Excel بالموظفين": "Upload employees Excel sheet", "ملف Excel": "Excel file", "تحميل نموذج الأعمدة": "Download column template", "استيراد الموظفين": "Import employees", "استيراد": "Import", "تعيين الوردية للمحددين": "Set shift for selected", "تعيين نظام الحساب للمحددين": "Set pay system for selected", "تعيين سعر الساعة للمحددين": "Set hourly rate for selected", "بدون تغيير": "No change", "تطبيق على المحدد": "Apply to selected", "المحدد": "Selected", "الشهر": "Month", "إضافة عامل": "Add worker", "العامل": "Worker", "عامل": "worker", "الجهة / القسم": "Entity / Dept", "أول بصمة": "First punch", "آخر بصمة": "Last punch", "المضاعف": "Multiplier", "ملخص الشهر": "Month summary", "ساعات الأيام العادية": "Regular-day hours", "ساعات الجمعة": "Friday hours", "الساعات المحتسبة": "Counted hours", "الساعات الفعلية": "Actual hours", "الساعات": "Hours", "ساعات": "hours", "ساعة": "hour", "لا يوجد": "None", "الفئة": "Category", "الموظفون فقط": "Employees only", "المبلغ المستحق": "Amount due", "المبلغ": "Amount", "ريال": "SAR", "إجمالي المبلغ المستحق": "Total amount due", "إجمالي الساعات": "Total hours", "إجمالي الرواتب المنصرفة": "Total external labor cost", "تكلفة العمالة الخارجية المحتسبة": "External labor cost (computed)", "رواتب المعينين غير مدخلة": "Salaried staff wages not entered", "الراتب": "Salary", "التفاصيل": "Details", "تفاصيل": "Details of", "تسجيل مأمورية أو إجازة أو سفر": "Record mission, leave or travel", "من": "From", "إلى": "To", "ملاحظة": "Note", "تسجيل": "Record", "كل الموظفين": "All employees", "إجازة رسمية (لكل الموظفين)": "Public holiday (all employees)", "استيراد بصمات الماكينة": "Import machine punches", "مسح البصمات": "Clear punches", "نطاق المسح": "Clear scope", "يوم محدد": "Specific day", "فترة معينة": "Period", "كل البصمات": "All punches", "مسح": "Clear", "تأكيد المسح": "Confirm clear", "إضافة الأسماء غير المسجلة تلقائياً من الملف (الاسم والإقامة والإدارة)": "Auto-add unregistered names from file (name, residency, dept)", "تسجيلهم كعمالة خارجية": "Register them as external labor", "قواعد الدوام": "Shift rules", "بداية الوردية الأولى": "First shift start", "نهاية الوردية الأولى": "First shift end", "بداية الوردية الثانية": "Second shift start", "نهاية الوردية الثانية": "Second shift end", "سماح التأخير (دقيقة)": "Late grace (min)", "الإضافي بعد (دقيقة)": "Overtime after (min)", "مضاعف الجمعة للعمالة الخارجية": "Friday multiplier (external)", "سعر الساعة الافتراضي": "Default hourly rate", "أيام العطلة الأسبوعية": "Weekend days", "ربط ماكينة ZKTeco": "ZKTeco machine link", "نسخ السكريبت": "Copy script", "الأحد": "Sunday", "الإثنين": "Monday", "الثلاثاء": "Tuesday", "الأربعاء": "Wednesday", "الخميس": "Thursday", "الجمعة": "Friday", "السبت": "Saturday", "تأكيد استلام البيانات": "Confirm data received", "إلغاء الاستلام": "Cancel receipt", "تأكيد الإلغاء": "Confirm cancel", "تم استلام بيانات": "Data received:", "لم تُستلم بيانات": "Data not received:", "بواسطة": "by", "كشف الساعات اليومية للعمالة (31 يوم)": "Daily hours sheet for workers (31 days)", "كشف الساعات اليومية (31 يوم)": "Daily hours sheet (31 days)", "حسب المهنة": "By profession", "حسب الجنسية": "By nationality", "حسب شركة التوريد": "By supplier company", "اضغط على أي مهنة أو جنسية أو شركة توريد لتصفية التقرير.": "Click any profession, nationality or supplier to filter the report.", "الرواتب = الساعات من أول بصمة حضور لآخر بصمة انصراف × سعر الساعة (الجمعة بالمضاعف).": "Salary = hours from first check-in punch to last check-out punch × hourly rate (Friday uses multiplier).", "لا توجد بيانات لهذه الفلاتر.": "No data for these filters.", "لا توجد بيانات.": "No data.", "لا توجد نتائج لهذا الفلتر.": "No results for this filter.", "لا توجد عمالة خارجية.": "No external labor.", "تقرير الحضور اليومي": "Daily Attendance Report", "تقرير الحضور الشهري": "Monthly Attendance Report", "تقرير الحضور": "Attendance Report", "الرواتب (ريال)": "Salaries (SAR)", "تفصيل العاملين": "Workers detail", "استلام البيانات": "Data receipt", "شهر": "Month", "الرواتب": "Salaries", "سعر الساعة (ريال)": "Hourly rate (SAR)", "المبلغ المستحق (ريال)": "Amount due (SAR)", "تم النسخ": "Copied", "تم الحفظ": "Saved", "تم حفظ ملف PDF": "PDF saved", "جاري تجهيز ملف PDF...": "Preparing PDF...", "تعذر إنشاء ملف PDF": "Could not create PDF", "تعذر التنزيل": "Download failed", "التنزيل غير متاح في هذا العرض": "Download not available in this view", "تعذر تحميل مكتبة PDF، تأكد من الاتصال بالإنترنت": "Could not load PDF library, check your connection", "تم تأكيد الاستلام": "Receipt confirmed", "تمت إضافة": "Added", "تم تعيين": "Assigned", "الكود والاسم مطلوبان": "Code and name are required", "بدون بصمة انصراف": "No check-out punch", "بدون بصمة حضور": "No check-in punch", "انصراف مبكر": "Early leave", "إضافي": "Overtime", "عمالة": "labor", "غ = غياب، إ = إجازة، م = مأمورية، س = سفر": "A = absent", "وردية": "shift", "لا توجد": "No"};
Object.assign(EN,{"الموظفون داخل الفترة":"Employees in period","المسجلون":"Registered","داخل الفترة":"In period","مستبعدون":"Excluded","المستبعدون":"Excluded","داخل اليوم":"Inside the day","الحضور من داخل اليوم":"Present inside the day","بدون بصمات":"No punches"});
const ENX={
"بحث: الاسم أو الكود أو رقم الإقامة":"Search: name, code or iqama no.",
"بحث عن العامل: الاسم أو الكود أو رقم الإقامة":"Search the worker: name, code or iqama",
"اسم أو كود...":"Name or code...",
"نظام الحضور والانصراف":"Attendance system",
"نسيت كلمة المرور؟":"Forgot password?",
"إرسال الطلب للأدمن":"Send request to admin",
"القائمة الرئيسية":"Main menu",
"داشبورد العمالة والتكلفة":"Labor & cost dashboard",
"الرئيسية":"Home",
"الموظفين":"Employees",
"عمالة خارجية":"Outside labor",
"لوحة المتابعة":"Monitoring dashboard",
"التقارير":"Reports",
"فواتير المقاولين":"Contractor invoices",
"الإدارة":"Admin",
"بحث بالاسم أو الكود":"Search by name or code",
"المشروع الجديد":"New project",
"تسجيل النقل":"Record the move",
"ابحث عن عامل":"Search for a worker",
"كود البصمة (رقم الموظف على الماكينة)":"Punch code (machine employee no.)",
"انتهاء كارنيه هيئة المهندسين السعودية (للموظف)":"Saudi Engineers card expiry (staff)",
"حضور دائم بدون بصمة (سكن)":"Permanent attendance, no punch (housing)",
"حضور دائم من تاريخ (اختياري)":"Permanent attendance from (optional)",
"لو فاضي: الحضور الدائم يسري على كل الأيام. لو محدد: الأيام قبله تفضل بحالتها الحقيقية.":"Empty: permanent attendance applies to all days. Set: earlier days keep their real status.",
"لما يكون مفعّل: يتحسب حاضر في كل يوم عمل من غير بصمة، والجمعة تفضل عطلة زي العادة. اقفل الاختيار لو رجع يبصم.":"When on: counted present every workday without a punch; Friday stays a holiday. Turn off once he punches again.",
"تاريخ النقل — يوم/شهر/سنة":"Transfer date — day/month/year",
"عند تغيير المشروع يُسجَّل النقل بهذا التاريخ":"If you change the project, the move is recorded on this date",
"شركة توريد العمالة":"Labor supply company",
"تعيين المشروع للمحددين":"Set project for selected",
"تعيين المهنة للمحددين":"Set profession for selected",
"تصفية بالمشروع":"Filter by project",
"تصفية بالمهنة":"Filter by profession",
"انتهاء رخصة العمل (للموظف)":"Work permit expiry (staff)",
"انتهاء الإقامة (للموظف)":"Iqama expiry (staff)",
"انتهاء العقد (للموظف)":"Contract expiry (staff)",
"فترة الاختبار (يوم)":"Probation (days)",
"رصيد الإجازات (يوم)":"Leave balance (days)",
"سبب الاستبعاد (اختياري)":"Exclusion reason (optional)",
"الإيميل (اختياري)":"Email (optional)",
"تاريخ الاستبعاد":"Exclusion date",
"استبعاد العامل":"Exclude worker",
"إلغاء الاستبعاد":"Cancel exclusion",
"إضافة الحقل":"Add field",
"مثال: شهادة السلامة":"e.g. Safety certificate",
"المستندات والتواريخ":"Documents & dates",
"التواصل والاستبعاد":"Contact & exclusion",
"البيانات الأساسية":"Basic data",
"التعيين والأجر":"Employment & pay",
"تاريخ بدء العمل":"Start date",
"بدون (عمالة خارجية)":"None (outside labor)",
"عمالة خارجية":"Outside labor",
"نظام الحساب":"Pay system",
"سعر الساعة":"Hourly rate",
"شركة التوريد":"Supplier",
"بدون مشروع":"No project",
"بدون تغيير":"No change",
"كل المشاريع":"All projects",
"كل المهن":"All professions",
"جهة التعيين":"Hiring entity",
"بداية الدوام":"Shift start",
"نهاية الدوام":"Shift end",
"الأولى (افتراضي)":"First (default)",
"الثانية":"Second",
"الوردية":"Shift",
"نوع العقد":"Contract type",
"الجنسية":"Nationality",
"المهنة":"Profession",
"الوظيفة":"Job title",
"الإدارة":"Department",
"القطاع":"Sector",
"الفرع":"Branch",
"المشروع":"Project",
"رقم الإقامة":"Iqama no.",
"الاسم":"Name",
"الدوام":"Working hours",
"النوع":"Type",
"موظف":"Staff",
"حفظ":"Save",
"إلغاء التعديل":"Cancel edit",
"المستبعدون":"Excluded",
"المعينين":"Staff list",
"الهيكل الوظيفي":"Org chart",
"— بدون —":"— none —",
"بحث":"Search",
"اسم أو كود أو قسم":"Name, code or department",
"إضافة موظف":"Add employee",
"الموظفين":"Employees",
"تحميل نموذج إكسل للمعينين":"Download staff Excel template",
"رفع شيت Excel بالموظفين":"Upload employees Excel sheet",
"تحميل نموذج الأعمدة":"Download columns template",
"استيراد الموظفين":"Import employees",
"ملف Excel":"Excel file",
"كل الأقسام":"All departments",
"تعيين الوردية للمحددين":"Set shift for selected",
"تعيين نظام الحساب للمحددين":"Set pay system for selected",
"تعيين سعر الساعة للمحددين":"Set hourly rate for selected",
"تطبيق على المحدد":"Apply to selected",
"طباعة كروت (باج) للمحددين":"Print cards (badges) for selected",
"سنين الخبرة":"Years of experience",
"الإيميل":"Email",
"استبعاد":"Exclude",
"حقل تاريخ انتهاء جديد (ينبّه قبل 60 يوماً من تاريخه، للموظفين الدائمين)":"A new expiry date field (alerts 60 days before it, for permanent staff)",
"اترك بداية ونهاية الدوام فارغة ليأخذ الموظف الدوام العام من الإعدادات. العمالة الخارجية تُحسب ساعاتها من أول بصمة حتى آخر بصمة، ويوم الجمعة يُضرب في المضاعف المحدد في الإعدادات.":"Leave shift start/end empty so the employee uses the default shift from settings. Outside labor hours are counted from the first punch to the last punch, and Friday is multiplied by the factor set in settings.",
"النموذج بنفس أعمدة شيت المعينين (٤٥ عموداً). املأه ثم ارفعه من «رفع شيت Excel بالموظفين» أسفل الصفحة.":"The template has the same columns as the staff sheet (45 columns). Fill it, then upload it from “Upload employees Excel sheet” at the bottom of the page.",
"إجازات ومأموريات":"Leaves and Missions",
"تسجيل مأمورية أو إجازة أو سفر":"Log a mission, leave or travel",
"النوع":"Type","من":"From","إلى":"To","ملاحظة":"Note","تسجيل":"Log",
"مأمورية":"Mission","إجازة":"Leave","إجازة مرضية":"Sick leave","سفر":"Travel",
"إجازة رسمية (لكل الموظفين)":"Public holiday (all workers)",
"جهات التعيين (المعينون تحت إحداها لهم رصيد إجازات)":"Employers (a worker under one of these has a leave balance)",
"زيادة رصيد الإجازات (للمعينين وشركات الاستقدام فقط)":"Increase leave balance (salaried staff and recruitment agencies only)",
"أيام تُضاف":"Days to add","إضافة للرصيد":"Add to balance",
"رصيد الإجازات لكل موظف":"Leave balance per worker",
"بحث بالكود أو الاسم أو اسم الشركة":"Search by code, name or company",
"أدخل جزءاً من الكود أو الاسم أو الشركة":"Type part of the code, name or company",
"مثال: زيارة عميل في الإسكندرية":"e.g. a client visit in Alexandria",
"الموظف":"Worker","جهة جديدة":"New employer","إضافة جهة":"Add employer",
"كل المعينين":"All salaried","لا يوجد رصيد":"No balance","لا توجد نتائج.":"No results.",
"حذف":"Delete","تأكيد الحذف":"Confirm delete","كل الموظفين":"All workers",
"الكود":"Code","الاسم":"Name","الشركة / الجهة":"Company / employer",
"الرصيد المضاف":"Added balance","المستخدم":"Used","المتبقي":"Remaining",
"الإجازة الرسمية تسري على كل الموظفين ولا تُخصم من الرصيد.":"A public holiday applies to every worker and is not deducted from the balance.",
"لا توجد مأموريات أو إجازات مسجلة. ما تسجله هنا يظهر تلقائياً في التقرير اليومي بدل «غياب».":"No missions or leaves recorded yet. Anything you log here shows in the daily report instead of \"absent\"."
};
const KEYS=Object.keys(EN).sort((a,b)=>b.length-a.length),ARX=/[\u0600-\u06FF]/;
const ARL=/[\u0621-\u064A]/;const repw=(o,k,v)=>{let i=o.indexOf(k),g=0;while(i>=0&&g++<40){const b=o[i-1],a=o[i+k.length];if((!b||!ARL.test(b))&&(!a||!ARL.test(a))){o=o.slice(0,i)+v+o.slice(i+k.length);i=o.indexOf(k,i+v.length)}else{i=o.indexOf(k,i+1)}}return o};const trs=t=>{if(LANG!=='en'||!ARX.test(t))return t;const x=ENX[String(t).trim()];if(x!=null)return x;let o=t;for(const k of KEYS)if(o.indexOf(k)>=0)o=repw(o,k,EN[k]);return o};
const OR=new WeakMap(),AT=new WeakMap();
function tx(n){const p=n.parentNode;const de=(p&&p.dataset&&p.dataset.en)||'';if(de){if(LANG==='en'){if(n.nodeValue!==de)n.nodeValue=de;return}}if(p&&(p.id==='langBtn'||/^(SCRIPT|STYLE|TEXTAREA|PRE)$/.test(p.nodeName)))return;if(p&&p.closest&&(p.closest('[data-nt]')||p.closest('[translate="no"]')))return;let r=OR.get(n);const v=n.nodeValue;if(!r||r.t!==v){if(!ARX.test(v)){OR.delete(n);return}r={o:v,t:v};OR.set(n,r)}const t=LANG==='en'?trs(r.o):r.o;r.t=t;if(t!==v)n.nodeValue=t}
function ta(el){['placeholder','aria-label','title'].forEach(a=>{if(!el.hasAttribute(a))return;const r=AT.get(el)||{},v=el.getAttribute(a);let x=r[a];if(!x||x.t!==v){if(!ARX.test(v))return;x={o:v,t:v}}const t=LANG==='en'?trs(x.o):x.o;x.t=t;r[a]=x;AT.set(el,r);if(t!==v)el.setAttribute(a,t)})}
function walk(root){if(root.nodeType===3){tx(root);return}if(root.nodeType!==1)return;ta(root);root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(ta);const w=document.createTreeWalker(root,4);let n;while((n=w.nextNode()))tx(n)}
new MutationObserver(ms=>{if(LANG!=='en')return;ms.forEach(m=>{if(m.type==='characterData')tx(m.target);else m.addedNodes.forEach(walk)})}).observe(document.body,{childList:true,subtree:true,characterData:true});
const _ph=printHtml;printHtml=(a,b,c)=>{let h=_ph(a,b,c);if(LANG==='en')h=trs(h).replace('lang="ar" dir="rtl"','lang="en" dir="ltr"').replace('</style>','th,td{text-align:left}</style>');return h};
const _cp=copyText;copyText=t=>_cp(trs(t));const _sf=saveFile;saveFile=(n,t)=>_sf(n,trs(t));
Object.assign(ENX,{
 "دخول بدون خروج":"In without out",
 "بصمة واحدة في اليوم":"Single punch",
 "بدون أسماء":"No names","الشركة الحالية":"Current company","تبديل الشركة":"Switch company",
 "الموظف":"Employee","الموظفون":"Employees","الاسم":"Name","الكود":"Code",
 "الحالة":"Status","المشكلة":"Issue","الوقت":"Time","التاريخ":"Date","النوع":"Type",
 "كل الحالات":"All cases","بدون بصمة في الماكينة":"No machine punch",
 "حضور بدون انصراف":"In without out punch","انصراف بدون حضور":"Out without in punch",
 "إضافي كبير":"Large overtime","متابعة التجديدات":"Renewal follow-up",
 "كود غير مسجل":"Unregistered code","لا توجد حالات بحاجة إلى قرار في هذا اليوم.":"No decisions needed for this day."
});
function setLang(l){LANG=l;const w=$('.wrap');w.dir=l==='en'?'ltr':'rtl';w.lang=l;$('#langBtn').textContent=l==='en'?'عربي':'English';walk(document.body);renderAll();try{localStorage.setItem('lang',l)}catch(e){}}
$('#langBtn').addEventListener('click',()=>setLang(LANG==='en'?'ar':'en'));

/* ---------- boot ---------- */
$('#mMonth').value=TODAY.slice(0,7);
$('#wMonth').value=TODAY.slice(0,7);
try{var _dk0=localStorage.getItem('icon_dkind');if(_dk0==='all'||_dk0==='staff'||_dk0==='ext')S.dKind=_dk0}catch(e){}
S.wDate=(function(){try{var k=(typeof EGM!=='undefined'&&EGM)?null:localStorage.getItem('icon_wdate');if(k&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&k<=TODAY)return k}catch(e){}var ds=Object.keys(S.punchDocs||{}).filter(function(d){return d<=TODAY&&((S.punchDocs[d]||{}).items||[]).length}).sort();return ds.length?ds[ds.length-1]:TODAY})();
$('#kFrom').value=TODAY;
$('#iFrom').value=TODAY.slice(0,8)+'01';$('#iTo').value=TODAY;
$('#vFrom').value=TODAY;
renderAll();
try{if(localStorage.getItem('lang')==='en')setLang('en')}catch(e){}

$('#dBody').addEventListener('click',async ev=>{
  const b=ev.target.closest('.adjsv');if(!b)return;
  const inp=b.parentNode.querySelector('.adjin'),c=inp.dataset.c,d=inp.dataset.d,id=c+'_'+d;
  let v=String(inp.value).trim().replace(',','.'),mins=null;
  if(v){const m=v.match(/^(\d+):(\d{1,2})$/);mins=m?(+m[1])*60+(+m[2]):Math.round(parseFloat(v)*60);if(!(mins>=0)){toast('أدخل عدد الساعات بشكل صحيح، مثال 8 أو 8:30');return}}
  if(!needDb())return;
  if(mins==null){if(await safe(()=>DB.collection('hadj').doc(id).delete()))toast('أُزيل التعديل ورجع الحساب إلى البصمات')}
  else if(await safe(()=>DB.collection('hadj').doc(id).set({code:c,date:d,mins:mins})))toast('تم تعديل الساعات');
});
/* ---------- executive HR analytics dashboard (added) ---------- */
const EX={m:'',from:'',to:'',dept:'',job:'',proj:'',shift:'',pay:'',kind:'all',cmp:'same',kpi:'cost',drill:'',jk:'',ps:'a',pd:-1};
S.plan=S.plan||{jobs:{}};
const EXU='__u',EXN=(typeof EGM!=='undefined'&&EGM)?'#5B21B6':'#0b2136',EXY=(typeof EGM!=='undefined'&&EGM)?'#E8796A':'#2f7fd1';
const exLbl=v=>v===EXU?L2('غير محدد','Unspecified'):v;
const exVal=(e,f)=>String((f==='job'?profOf(e):e[f])||'').trim()||EXU;
const exDec=(min,d)=>((min||0)/60).toLocaleString('en-US',{minimumFractionDigits:d==null?1:d,maximumFractionDigits:d==null?1:d});
const exNum=v=>(Math.round(v||0)).toLocaleString('en-US');
const exPct=v=>(Math.round(v*10)/10).toFixed(1)+'%';
const exCompact=v=>v>=1e6?(v/1e6).toFixed(1)+'M':v>=1e3?(v/1e3).toFixed(v>=1e4?0:1)+'k':String(Math.round(v*10)/10);
const exNice=m=>{if(m<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(m))),f=m/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p};
const exSar=()=>L2('ريال','SAR');
const exShL=s=>s==='2'?L2('الوردية الثانية','Shift 2'):L2('الوردية الأولى','Shift 1');
const exPayL=p=>p==='monthly'?L2('معين','Salaried'):p==='daily'?L2('يومية','Daily wage'):L2('غير محدد','Unspecified');
function exShiftMonth(s,n){const d=parseYmd(s),y=d.getFullYear(),m=d.getMonth()+n,last=new Date(y,m+1,0).getDate();return ymd(new Date(y,m,Math.min(d.getDate(),last)))}
function exDatesOf(a,b){const o=[];if(!a||!b)return o;if(a>b){const t=a;a=b;b=t}let d=a,n=0;while(d<=b&&n<400){o.push(d);d=addDays(d,1);n++}return o}
function exSetMonth(m){EX.m=m;const y=+m.slice(0,4),mo=+m.slice(5,7);EX.from=m+'-01';EX.to=m+'-'+pad(new Date(y,mo,0).getDate())}
function exInit(){if(EX.m)return;const ks=Object.keys(S.punchDocs||{}).sort();exSetMonth(ks.length?ks[ks.length-1].slice(0,7):TODAY.slice(0,7))}
const exOpts=f=>Array.from(new Set(activeEmps().map(e=>exVal(e,f)))).sort((a,b)=>a===EXU?1:b===EXU?-1:a.localeCompare(b,'ar'));
function exFilt(){const pf=empFilter(EX.shift,EX.pay);return e=>(EX.kind==='all'||(EX.kind==='ext')===(e.kind==='ext'))&&(!EX.dept||exVal(e,'dept')===EX.dept)&&(!EX.job||exVal(e,'job')===EX.job)&&(!EX.proj||exVal(e,'proj')===EX.proj)&&(S.br==='all'||!S.br||brOf(e)===S.br)&&pf(e)}
/* same rules as monthStats, over any list of dates (future dates are never passed in) */
function exStats(dates,filt){
  return activeEmps().filter(filt).map(e=>{
    const t={emp:e,pm:0,hrs:0,worked:0,present:0,absent:0,ot:0,lateM:0,by:{}};
    dates.forEach(d=>{
      const r=dayStatus(e,d);
      const _pmDay=r.ext?r.wh:(payOf(e)==='daily'&&r.key==='present'?(r.worked||0)*(parseYmd(d).getDay()===5?(S.cfg.fmult||2):1):0);
      t.by[d]={m:r.ext?r.hours:(r.worked||0),k:r.key,p:_pmDay};
      if(r.ext)t.hrs+=r.hours;
      t.pm+=_pmDay;
      if(r.key==='present'){t.present++;t.ot+=r.ot||0;t.worked+=r.worked||0;t.lateM+=r.late||0}else if(r.key==='absent')t.absent++;
    });
    t.ext=e.kind==='ext';t.tot=t.ext?t.hrs:t.worked;t.rate=rateOf(e);t.pays=t.ext||payOf(e)==='daily';t.amt=t.pays?t.pm/60*t.rate:0;
    return t;
  });
}
const exAtt=t=>t.present>0||t.tot>0;
function otNatB(st){const B={eg:{ot:0,n:0,all:{}},bd:{ot:0,n:0,all:{}},ot:{ot:0,n:0,all:{}}};
 st.forEach(t=>{const e=t.emp||{},nm=String(e.nat||'').toLowerCase(),id=String(e.code||e.name||Math.random());
  const b=/egypt/.test(nm)?B.eg:/bangla/.test(nm)?B.bd:B.ot;b.ot+=t.ot;
  if(e.kind!=='ext'){b.all[id]=1;if(t.ot>0)b.n++}});
 Object.keys(B).forEach(k=>{B[k].cnt=Object.keys(B[k].all).length;delete B[k].all});return B}
function exHM(m){m=Math.max(0,Math.round(m||0));return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')}
function exOtb(A){const B=A.otNat||{eg:{ot:0,n:0,cnt:0},bd:{ot:0,n:0,cnt:0},ot:{ot:0,n:0,cnt:0}};
 const rows=[['مصريين',B.eg],['بنغالي',B.bd],['جنسيات أخرى',B.ot]];
 return '<div class="ex-otb"><div class="ex-otb-h">الإضافي حسب الجنسية</div>'+rows.map(r=>'<div class="ex-otb-r"><span>'+r[0]+'</span><b dir="ltr">'+exHM(r[1].ot)+'</b><small dir="ltr" style="unicode-bidi:isolate">'+r[1].n+'/'+r[1].cnt+'</small></div>').join('')+'<div class="ex-otb-f">المعينون فقط · العمالة الخارجية بدون إضافي</div></div>'}
function exSplit(A,k){
 const G=(A&&A.gs)||{st:{hc:0,h:0,a:0,ot:0,ab:0,pr:0},ex:{hc:0,h:0,a:0,ot:0,ab:0,pr:0}};
 if(k==='ot')return exOtb(A);
 if(k==='cost'||k==='avgc')return '<div class="ex-note">العمالة الخارجية فقط · رواتب المعينين غير مدخلة</div>';
 if(k==='emp')return '<div class="ex-spl"><b>معينون</b> '+exNum(G.st.hc)+' <span>·</span> <b>خارجية</b> '+exNum(G.ex.hc)+'</div><div class="ex-spl" style="font-size:11px;line-height:1.45"><span style="font-size:11px;font-weight:800;color:#0b2136">مسجلون</span> '+exNum(A.reg||0)+' <span style="font-size:11px">·</span> <span style="font-size:11px;font-weight:800;color:#0b2136">مستبعدون</span> '+exNum(A.exc||0)+'</div>';
 if(k==='hrs')return '<div class="ex-spl"><b>معينون</b> '+exNum(Math.floor(G.st.h/60))+' <span>·</span> <b>خارجية</b> '+exNum(Math.floor(G.ex.h/60))+'</div>';
 if(k==='avgh')return '<div class="ex-spl"><b>الخارجية</b> '+exDec(G.ex.hc?G.ex.h/G.ex.hc:0,1)+' ساعة لكل عامل</div>';
 if(k==='abs')return '<div class="ex-spl"><b>معينون</b> '+exNum(G.st.ab)+' <span>·</span> <b>خارجية</b> '+exNum(G.ex.ab)+'</div>';
 return '';
}
function exAgg(st){const A={n:hcN(st),h:0,a:0,ot:0,ab:0,pr:0,wf:0,pm:0,gs:{st:{hc:0,h:0,a:0,ot:0,ab:0,pr:0},ex:{hc:0,h:0,a:0,ot:0,ab:0,pr:0}}};st.forEach(t=>{A.h+=t.tot;A.a+=t.amt;A.ot+=t.ot;A.ab+=t.absent;A.pr+=t.present;A.pm+=t.pays?t.pm:0;if(exAtt(t))A.wf++;const G=A.gs[t.emp&&t.emp.kind==='ext'?'ex':'st'];if(!isExcl(t.emp))G.hc++;G.h+=t.tot;G.a+=t.amt;G.ot+=t.ot;G.ab+=t.absent;G.pr+=t.present});A.reg=st.length;A.exc=st.length-A.n;A.otNat=otNatB(st);A.rate=A.pr+A.ab?A.pr/(A.pr+A.ab)*100:null;return A}
function exGroup(st,fn){const g={};st.forEach(t=>{const k=fn(t),o=g[k]=g[k]||{k:k,rows:[],n:0,h:0,a:0,ot:0,ab:0,pr:0,wf:0,pm:0};o.rows.push(t);o.n++;o.h+=t.tot;o.a+=t.amt;o.ot+=t.ot;o.ab+=t.absent;o.pr+=t.present;o.pm+=t.pays?t.pm:0;if(exAtt(t))o.wf++});return Object.keys(g).map(k=>g[k])}
function exGroupByPeriod(st){
  const g={};
  st.forEach(t=>{
    const code=String((t.emp&&t.emp.code)||''),base=exVal(t.emp,'proj'),by=t.by||{};
    Object.keys(by).forEach(d=>{
      const c=by[d]||{},m=+c.m||0,p=+c.p||0;
      if(!m&&!p)return;
      const k=pjPeriodSite(code,d)||base;
      const o=g[k]=g[k]||{k:k,rows:[],n:0,h:0,a:0,ot:0,ab:0,pr:0,wf:0,pm:0,_e:{}};
      o.h+=m;o.pm+=p;if(t.pays)o.a+=(t.rate||0)*(p/60);
      if(c.k==='present')o.pr++;
      if(!o._e[code]){o._e[code]=1;o.n++}
    });
  });
  return Object.keys(g).map(k=>g[k]);
}
const exIsHol=d=>(S.events||[]).some(v=>v.type==='holiday'&&d>=v.from&&d<=v.to);
function exCtx(){
  exInit();
  const filt=exFilt(),all=exDatesOf(EX.from,EX.to),done=all.filter(d=>d<=TODAY);
  const st=exStats(done,filt),A=exAgg(st);
  const pa=exDatesOf(exShiftMonth(EX.from,-1),exShiftMonth(EX.to,-1));
  const pall=(EX.cmp==='same'?pa.slice(0,done.length):pa).filter(d=>d<=TODAY);
  const pst=exStats(pall,filt),P=exAgg(pst);
  const wd=done.filter(d=>S.cfg.weekend.indexOf(parseYmd(d).getDay())<0&&!exIsHol(d)).length;
  const jk=t=>exVal(t.emp,'job');
  const _srt=(a,b)=>b.a-a.a||b.h-a.h||a.k.localeCompare(b.k,'ar');
  const byJob=exGroup(st,jk).sort(_srt);
  const byJobK={staff:exGroup(st.filter(t=>!t.ext),jk).sort(_srt),ext:exGroup(st.filter(t=>t.ext),jk).sort(_srt)};
  const pJob={};exGroup(pst,jk).forEach(o=>{pJob[o.k]=o});
  const byProj=exGroupByPeriod(st).sort((a,b)=>b.a-a.a||b.h-a.h);
  const byShift=['1','2'].map(s=>exGroup(st.filter(t=>shiftOf(t.emp)===s),()=>s)[0]||{k:s,rows:[],n:0,h:0,a:0,ot:0,ab:0,pr:0,wf:0,pm:0});
  return{filt,all,done,st,A,pall,pst,P,wd,byJob,byJobK,pJob,byProj,byShift,pf:exShiftMonth(EX.from,-1),pt:exShiftMonth(EX.to,-1)};
}
const exMonthsTrend=()=>{
  const ym=EX.to.slice(0,7),y=+ym.slice(0,4),mo=+ym.slice(5,7),out=[],filt=exFilt();
  for(let i=5;i>=0;i--){const d=new Date(y,mo-1-i,1),m=d.getFullYear()+'-'+pad(d.getMonth()+1),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
    const ds=exDatesOf(m+'-01',m+'-'+pad(last)).filter(x=>x<=TODAY),A=exAgg(ds.length?exStats(ds,filt):[]);out.push({m:m,A:A,days:ds.length})}
  return out;
};
const EXK=[
 {k:'emp',l:['الموظفون داخل الفترة','Employees in period'],g:o=>o.n,f:v=>exNum(v),c:EXN,bad:0,u:''},
 {k:'hrs',l:['إجمالي ساعات العمل','Total Working Hours'],g:o=>o.h,f:v=>hrs(Math.round(v)),c:'#0d9488',bad:0,u:['ساعة:دقيقة','hh:mm']},
 {k:'avgh',l:['متوسط الساعات لكل معين','Avg Hours per Hired Staff'],g:o=>o.gs&&o.gs.st.hc?o.gs.st.h/o.gs.st.hc:0,f:v=>exDec(v,1),c:'#2f7fd1',bad:0,u:['ساعة','h']},
 {k:'cost',l:['إجمالي تكلفة العمالة','Total Labor Cost'],g:o=>o.a,f:v=>money(v),c:EXY,bad:0,u:'cur'},
 {k:'avgc',l:['متوسط التكلفة لكل عامل خارجي','Avg Cost per External Worker'],g:o=>o.gs&&o.gs.ex.hc?o.gs.ex.a/o.gs.ex.hc:0,f:v=>money(v),c:'#a8700f',bad:0,u:'cur'},
 {k:'ot',l:['إجمالي ساعات الإضافي','Total Overtime Hours'],g:o=>o.ot,f:v=>hrs(Math.round(v)),c:'#7c4ab8',bad:1,u:['ساعة:دقيقة','hh:mm']},
 {k:'abs',l:['إجمالي أيام الغياب','Total Absence Days'],g:o=>o.ab,f:v=>exNum(v),c:'#d62b34',bad:1,u:['يوم','days']}
];
const exKU=k=>k.u==='cur'?exSar():(k.u?L2(k.u[0],k.u[1]):'');
function exDelta(c,p,bad,f){
  if(p==null)return '';const d=c-p;if(Math.abs(d)<1e-9)return '<span class="ex-dl nt">'+L2('بدون تغيير','No change')+'</span>';
  const pc=p?d/p*100:null,cls=bad?(d>0?'dn':'up'):'nt';
  return '<span class="ex-dl '+cls+'" dir="ltr" style="unicode-bidi:isolate;display:inline-block">'+(d>0?'▲ +':'▼ -')+f(Math.abs(d))+(pc==null?'':' ('+(d>0?'+':'-')+exPct(Math.abs(pc))+')')+'</span>';
}
const exLegend=s=>'<div class="ex-leg">'+s.map(x=>'<span><i style="background:'+x.c+'"></i>'+esc(x.n)+'</span>').join('')+'</div>';
function exHBars(rows,series,o){
  o=o||{};const mx=o.mx||Math.max.apply(null,[0].concat(rows.map(r=>Math.max.apply(null,r.v))))||1,tg=o.pr?'div':'button type="button"',en=o.pr?'div':'button';
  return(series.length>1?exLegend(series):'')+'<div class="ex-hb">'+rows.map(r=>'<'+tg+' class="ex-hr'+(r.on?' on':'')+'"'+(r.tip?' data-tip="'+esc(r.tip)+'"':'')+(r.attr||'')+(r.on?' aria-pressed="true"':'')+'><span class="ex-hn">'+esc(r.label)+'</span><span class="ex-hbars">'+series.map((s,i)=>'<span class="ex-hbar" style="width:'+(r.v[i]>0?Math.max(1.5,r.v[i]/mx*100):0)+'%;background:'+s.c+'"></span>').join('')+'</span><span class="ex-hv">'+series.map((s,i)=>'<b>'+s.f(r.v[i])+'</b>').join('')+'</span></'+en+'>').join('')+'</div>';
}
function exCols(cats,series,o){
  o=o||{};const W=o.w||640,H=o.h||230,L=44,R=o.line?46:10,T=16,B=o.b||32,pw=W-L-R,ph=H-T-B,n=cats.length||1,pr=o.pr;
  const ink=pr?'#0f1c2b':'currentColor';
  const mx=exNice(Math.max.apply(null,[0].concat(cats.map(c=>c.dim?0:Math.max.apply(null,c.v)))));
  let s='';
  for(let i=0;i<=4;i++){const y=T+ph-ph*i/4;s+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="#8895a7" stroke-opacity=".3"/><text x="'+(L-6)+'" y="'+(y+3.5)+'" text-anchor="end" font-size="10" fill="'+ink+'" fill-opacity=".7">'+exCompact(mx*i/4)+'</text>'}
  const gw=pw/n,bw=Math.min(40,gw*.72/series.length),step=Math.ceil(n/(o.maxl||14));
  const lm=o.line?exNice(Math.max.apply(null,[0].concat(o.line.v.filter((v,i)=>v!=null&&!cats[i].dim)))):0;
  if(o.line)for(let i=0;i<=4;i++){const y=T+ph-ph*i/4;s+='<text x="'+(W-R+6)+'" y="'+(y+3.5)+'" font-size="10" fill="'+o.line.c+'">'+exCompact(lm*i/4)+(o.line.pct?'%':'')+'</text>'}
  cats.forEach((c,i)=>{
    const cx=L+gw*i+gw/2,x0=cx-bw*series.length/2;
    if(!c.dim)series.forEach((sr,j)=>{const v=c.v[j]||0,h=mx?v/mx*ph:0;s+='<rect x="'+(x0+j*bw+1)+'" y="'+(T+ph-h)+'" width="'+Math.max(1,bw-2)+'" height="'+Math.max(v>0?1.5:0,h)+'" rx="2.5" fill="'+(c.on?EXY:sr.c)+'"'+(c.tip?' data-tip="'+esc(c.tip)+'"':'')+(c.attr||'')+(pr?'':' class="ex-bar"')+'/>'});
    if(i%step===0)s+='<text x="'+cx+'" y="'+(H-B+14)+'" text-anchor="middle" font-size="'+(o.lf||10)+'" fill="'+ink+'" fill-opacity="'+(c.dim?.35:.85)+'"'+(c.on?' font-weight="700"':'')+'>'+esc(c.label)+'</text>';
  });
  if(o.line){const pts=cats.map((c,i)=>c.dim||o.line.v[i]==null?null:[L+gw*i+gw/2,T+ph-(lm?o.line.v[i]/lm*ph:0),i]).filter(Boolean);
    if(pts.length>1)s+='<polyline fill="none" stroke="'+o.line.c+'" stroke-width="2.2" points="'+pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')+'"/>';
    pts.forEach(p=>{s+='<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="3.4" fill="#fff" stroke="'+o.line.c+'" stroke-width="2"'+(cats[p[2]].ltip?' data-tip="'+esc(cats[p[2]].ltip)+'"':'')+'/>'})}
  const leg=series.concat(o.line?[{n:o.line.n,c:o.line.c}]:[]).filter(x=>x.n);
  return(leg.length>1?exLegend(leg):'')+'<div dir="ltr" style="direction:ltr"><svg viewBox="0 0 '+W+' '+H+'"'+(pr?' width="'+W+'" height="'+H+'"':' width="100%"')+' font-family="Tahoma,Arial,sans-serif" style="display:block;max-width:'+W+'px;margin:0 auto" xmlns="http://www.w3.org/2000/svg" role="img">'+s+'</svg></div>';
}
const exCard=(t,sub,body,cls)=>'<div class="ex-card'+(cls?' '+cls:'')+'"><h3>'+t+'</h3>'+(sub?'<p class="ex-sub">'+sub+'</p>':'')+body+'</div>';
function exCharts(C,pr){
  const A=C.A,sr=exSar(),cur=L2('الشهر الحالي','Current'),prv=L2('الشهر السابق','Previous');
  const J=pr?C.byJob.slice(0,12):C.byJob,othJ=pr&&C.byJob.length>12?C.byJob.slice(12):[];
  const useA=A.a>0,val=o=>useA?o.a:o.h,fm=v=>useA?money(v):exDec(v,1)+' h';
  const jr=J.map(o=>({label:exLbl(o.k),v:[val(o)],tip:exLbl(o.k)+' · '+L2('التكلفة','Cost')+': '+money(o.a)+' '+sr+' · '+L2('الموظفون','Employees')+': '+o.n+' · '+L2('الساعات','Hours')+': '+hrs(o.h),attr:' data-exj="'+esc(o.k)+'"',on:EX.drill===o.k}));
  if(othJ.length)jr.push({label:L2('أخرى ('+othJ.length+' مهنة)','Others ('+othJ.length+')'),v:[othJ.reduce((a,o)=>a+val(o),0)]});
  const c1=exCard(L2('تكلفة العمالة حسب المهنة','Labor Cost by Profession'),(EXPROF_STAFF?L2('المعونون والعمالة الخارجية منفصلين، والترتيب بالتكلفة تنازلياً','Hired and daily labor kept separate, sorted by cost'):L2('العمالة الخارجية فقط، مرتبة بالتكلفة تنازلياً','Daily labor only, sorted by cost'))+(useA?'':' · '+L2('معروض الساعات','showing hours')),exProfSplit(C,pr),'ex-tall');
  const shc=C.byShift.map(o=>({label:exShL(o.k),v:[o.h/60],on:EX.shift===o.k,tip:exShL(o.k)+' · '+L2('الساعات','Hours')+': '+hrs(o.h)+' · '+L2('الموظفون','Employees')+': '+o.n+' · '+L2('التكلفة','Cost')+': '+money(o.a)+' '+sr,attr:' data-exs="'+o.k+'" style="cursor:pointer"'}));
  const c2=exCard(L2('ساعات العمل حسب الوردية','Working Hours by Shift'),L2('اضغط على عمود لتصفية الوردية','Click a bar to filter by shift'),exCols(shc,[{n:'',c:EXN}],{pr:pr,w:pr?500:420,h:pr?190:210,b:30}));
  const PJ=pr?C.byProj.slice(0,7):C.byProj,othP=pr&&C.byProj.length>7?C.byProj.slice(7):[],useP=C.byProj.some(o=>o.a>0),vp=o=>useP?o.a:o.h;
  const pjr=PJ.map(o=>({label:exLbl(o.k),v:[vp(o)],tip:exLbl(o.k)+' · '+L2('التكلفة','Cost')+': '+money(o.a)+' '+sr+' · '+L2('الموظفون','Employees')+': '+o.n,attr:' data-exp="'+esc(o.k)+'"',on:EX.proj===o.k}));
  if(othP.length)pjr.push({label:L2('أخرى ('+othP.length+')','Others ('+othP.length+')'),v:[othP.reduce((a,o)=>a+vp(o),0)]});
  const hasProj=C.byProj.some(o=>o.k!==EXU);
  const c3=exCard(L2('تكلفة العمالة حسب المشروع','Labor Cost by Project'),hasProj?L2('اضغط على مشروع لتصفية التقرير','Click a project to filter'):L2('لم يتم تحديد مشروع للموظفين بعد. أضف «المشروع» من بيانات الموظف','No project assigned yet. Set "Project" in the employee record'),exHBars(pjr,[{n:'',c:EXY,f:useP?money:(v=>exDec(v,1)+' h')}],{pr:pr}));
  const dc=C.all.map(d=>{const f=C.done.indexOf(d)<0;let h=0,w=0;if(!f)C.st.forEach(t=>{const x=t.by[d];if(x&&x.m>0){h+=x.m/60;w++}});return{label:String(+d.slice(8)),dim:f,v:[h],tip:d+(f?' · '+L2('يوم قادم (غير محتسب)','Future day (not counted)'):' · '+L2('الساعات','Hours')+': '+exDec(h*60,1)+' · '+L2('حضور العمال','Present workers')+': '+w),ltip:d+' · '+L2('الحضور','Present')+': '+w,w:w}});
  const c4a=exCols(dc,[{n:L2('ساعات العمل','Working hours'),c:EXN}],{pr:pr,w:pr?520:640,h:pr?200:230,line:{v:dc.map(c=>c.dim?null:c.w),c:'#d62b34',n:L2('حضور العمال','Present workers')},maxl:16,lf:9});
  const mt=exMonthsTrend(),mc=mt.map(x=>({label:x.m.slice(2),v:[x.A.h/60],tip:x.m+' · '+L2('الساعات','Hours')+': '+hrs(x.A.h)+' · '+L2('التكلفة','Cost')+': '+money(x.A.a)+' '+sr+' · '+L2('نسبة الحضور','Attendance')+': '+(x.A.rate==null?'—':exPct(x.A.rate)),ltip:x.m+' · '+L2('نسبة الحضور','Attendance')+': '+(x.A.rate==null?'—':exPct(x.A.rate)),on:x.m===EX.to.slice(0,7)}));
  const c4b=exCols(mc,[{n:L2('ساعات العمل','Working hours'),c:EXN}],{pr:pr,w:pr?520:640,h:200,b:28,line:{v:mt.map(x=>x.A.rate==null?null:x.A.rate),c:'#17803c',n:L2('نسبة الحضور %','Attendance %'),pct:1}});
  const c4=exCard(L2('اتجاهات الحضور','Attendance Trends'),L2('ساعات العمل اليومية وحضور العمال في الفترة (الأيام القادمة غير محتسبة)','Daily hours and present workers in the period (future days not counted)'),c4a+'<h4 class="ex-h4">'+L2('آخر 6 شهور: الساعات ونسبة الحضور','Last 6 months: hours and attendance rate')+'</h4>'+c4b,'wide');
  const keys=Object.keys(Object.assign({},C.pJob,C.byJob.reduce((a,o)=>{a[o.k]=1;return a},{})));
  const cr=keys.map(k=>({k:k,c:(C.byJob.find(o=>o.k===k)||{a:0}).a,p:(C.pJob[k]||{a:0}).a})).sort((a,b)=>Math.max(b.c,b.p)-Math.max(a.c,a.p)).slice(0,pr?4:10);
  const rows5=cr.map(x=>({label:exLbl(x.k),v:[x.c,x.p],tip:exLbl(x.k)+' · '+cur+': '+money(x.c)+' · '+prv+': '+money(x.p)}));
  rows5.unshift({label:L2('الإجمالي','Total'),v:[A.a,C.P.a],tip:cur+': '+money(A.a)+' · '+prv+': '+money(C.P.a)});
  const c5=exCard(L2('مقارنة التكلفة: الشهر الحالي مقابل السابق','Cost: Current vs Previous Month'),EX.cmp==='same'?L2('نفس عدد الأيام المنقضية','Same number of elapsed days'):L2('الشهر السابق كامل','Full previous month'),exHBars(rows5,[{n:cur,c:EXN,f:money},{n:prv,c:EXY,f:money}],{pr:pr}),'');
  const plan=(S.plan&&S.plan.jobs)||{},pk=C.byJob.map(o=>o.k).concat(EX.job?[]:Object.keys(plan).filter(k=>!C.byJob.some(o=>o.k===k)));
  const pr6=pk.map(k=>{const o=C.byJob.find(x=>x.k===k);return{k:k,pl:+plan[k]||0,ac:o?o.wf:0,rg:o?o.n:0}}).sort((a,b)=>Math.max(b.pl,b.ac)-Math.max(a.pl,a.ac));
  const hasPlan=pr6.some(x=>x.pl>0);
  const rows6=pr6.slice(0,pr?5:12).map(x=>({label:exLbl(x.k),v:[x.pl,x.ac],tip:exLbl(x.k)+' · '+L2('المخطط','Planned')+': '+x.pl+' · '+L2('الفعلي','Actual')+': '+x.ac+' · '+L2('المسجل','Registered')+': '+x.rg}));
  const c6=exCard(L2('القوى العاملة الفعلية مقابل المخططة','Actual vs Planned Workforce'),hasPlan?L2('الفعلي = عدد العمال الذين حضروا في الفترة','Actual = workers with attendance in the period'):L2('أدخل العدد المخطط لكل مهنة في الجدول أسفل الصفحة','Enter the planned headcount per profession in the table at the bottom'),exHBars(rows6,[{n:L2('المخطط','Planned'),c:EXY,f:exNum},{n:L2('الفعلي','Actual'),c:EXN,f:exNum}],{pr:pr}),'');
  return{c1:c1,c2:c2,c3:c3,c4:c4,c5:c5,c6:c6,plan:pr6};
}
function exProfRows(C){
  const T=C.A,tot=T.a>0?T.a:T.h||1,key=EX.ps,dir=EX.pd,row=o=>({k:o.k,n:o.n,h:o.h,ot:o.ot,ab:o.ab,a:o.a,avg:o.n?o.a/o.n:0,sh:(T.a>0?o.a:o.h)/tot*100});
  return C.byJob.map(row).sort((a,b)=>key==='k'?-dir*exLbl(a.k).localeCompare(exLbl(b.k),'ar'):dir*(a[key]-b[key]));
}
/* ===== تكلفة العمالة حسب المهنة — مجموعتان منفصلتان: المعينون / العمالة الخارجية ===== */
/* نفس معادلة التكلفة بالحرف، بس مقسومة على الفئتين؛ لا يوجد خلط ولا متوسط مشترك */
function exProfSum(l){return l.reduce((x,o)=>({n:x.n+o.n,h:x.h+o.h,a:x.a+o.a,ot:x.ot+o.ot,ab:x.ab+o.ab}),{n:0,h:0,a:0,ot:0,ab:0})}
/* فلاج قسم «تكلفة العمالة حسب المهنة»: false = العمالة الخارجية بس (المطلوب دلوقتي).
   رجّعها true (أو خلي EXPROF_STAFF=true) لما شيت الرواتب يدخل، فترجع مجموعة «المعينون» تلقائياً. */
const EXPROF_STAFF=false;
function exProfGroups(C){
  const srt=(a,b)=>b.a-a.a||b.h-a.h||exLbl(a.k).localeCompare(exLbl(b.k),'ar');
  const st=(C.byJobK&&C.byJobK.staff?C.byJobK.staff:[]).slice().sort(srt);
  const ex=(C.byJobK&&C.byJobK.ext?C.byJobK.ext:[]).slice().sort(srt);
  const g=[{key:'ext',l:L2('العمالة الخارجية','Daily labor'),list:ex,tot:exProfSum(ex)}];
  if(EXPROF_STAFF)g.unshift({key:'staff',l:L2('المعينون','Hired staff'),list:st,tot:exProfSum(st)});
  return g;
}
function exProfSplit(C,pr){
  const A=C.A,useA=A.a>0,val=o=>useA?o.a:o.h,fm=v=>useA?money(v):exDec(v,1)+' h',sr=exSar();
  const G=exProfGroups(C),multi=G.length>1,all=G.reduce((a,g)=>a.concat(g.list.map(val)),[]),mx=Math.max.apply(null,[0].concat(all));
  let h='';
  G.forEach(g=>{
    const t=g.tot;
    h+='<div style="margin:0 0 6px"><div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #e3e9f1;padding-bottom:2px;margin-bottom:2px"><span style="font-size:12px;font-weight:700;color:#0b2136">'+g.l+'</span><span style="font-size:11px;color:#566478">'+L2('مهن','trades')+': '+g.list.length+' · '+L2('الموظفون','Employees')+': '+t.n+'</span></div>';
    h+=g.list.length?exHBars(g.list.map(o=>({label:exLbl(o.k),v:[val(o)],tip:exLbl(o.k)+' · '+L2('التكلفة','Cost')+': '+money(o.a)+' '+sr+' · '+L2('الموظفون','Employees')+': '+o.n+' · '+L2('الساعات','Hours')+': '+hrs(o.h),attr:pr?'':' data-exj="'+esc(o.k)+'"',on:!pr&&EX.drill===o.k})),[{n:'',c:EXN,f:fm}],{pr:pr,mx:mx}):'<p class="ex-sub" style="margin:2px 0 4px">'+L2('لا توجد مهن في هذه المجموعة','No trades in this group')+'</p>';
    if(multi)h+='<div style="text-align:left;font-size:11.5px;font-weight:700;color:#0b2136;margin:1px 0 9px">'+L2('إجمالي المجموعة','Group total')+': '+fm(useA?t.a:t.h)+'</div></div>';
    else h+='</div>';
  });
  const t1=G[0]?G[0].tot:{n:0,h:0,a:0};
  h+='<div style="border-top:2px solid #0b2136;padding-top:6px;display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#0f1c2b"><span>'+(multi?L2('الإجمالي الكلي','Grand total'):L2('إجمالي العمالة الخارجية','Daily labor total'))+'</span><span>'+fm(multi?(useA?A.a:A.h):(useA?t1.a:t1.h))+'</span></div>';
  if(!multi)h+='<div style="font-size:10.5px;color:#566478;margin-top:5px">'+L2('العمالة الخارجية فقط · رواتب المعينين غير مدخلة','External labor only · salaried staff wages not entered')+'</div>';
  return h;
}
function exProfTable(C,pr){
  const A=C.A,th=(k,l)=>'<th'+(pr?'':' data-exps="'+k+'"')+'>'+l+(!pr&&EX.ps===k?(EX.pd<0?' ▼':' ▲'):'')+'</th>';
  const tot=A.a>0?A.a:A.h||1;
  const ord=l=>{if(!EX.ps)return l.slice();const key=EX.ps,dir=EX.pd;return l.slice().sort((a,b)=>key==='k'?-dir*exLbl(a.k).localeCompare(exLbl(b.k),'ar'):dir*(a[key]-b[key]))};
  const line=(o,pr2)=>'<tr'+(pr?'':' class="ex-tr'+(EX.drill===o.k?' on':'')+'" data-exj="'+esc(o.k)+'" tabindex="0"')+'><td class="ex-nm nm">'+esc(exLbl(o.k))+'</td><td>'+o.n+'</td><td>'+hrs(o.h)+'</td><td>'+hrs(o.ot)+'</td><td>'+o.ab+'</td><td class="ex-b b">'+money(o.a)+'</td><td>'+money(o.n?o.a/o.n:0)+'</td><td>'+exPct((A.a>0?o.a:o.h)/tot*100)+'</td></tr>';
  const G=exProfGroups(C),multi=G.length>1;let body='',rows=[];
  G.forEach(g=>{
    const l=ord(g.list),t=exProfSum(g.list);rows=rows.concat(l);
    body+='<tr style="background:#eef3f9;color:#0b2136;font-weight:700"><td class="ex-nm nm" colspan="8">'+g.l+' · '+L2('مهن','trades')+': '+l.length+'</td></tr>';
    body+=l.length?l.map(o=>line(o)).join(''):'<tr><td class="ex-nm nm" colspan="8" style="color:#566478">'+L2('لا توجد مهن في هذه المجموعة','No trades in this group')+'</td></tr>';
    if(multi)body+='<tr style="background:#f7f9fc;font-weight:700"><td class="ex-nm nm">'+L2('إجمالي ','Total ')+g.l+'</td><td>'+t.n+'</td><td>'+hrs(t.h)+'</td><td>'+hrs(t.ot)+'</td><td>'+t.ab+'</td><td class="ex-b b">'+money(t.a)+'</td><td>'+money(t.n?t.a/t.n:0)+'</td><td>'+exPct((A.a>0?t.a:t.h)/tot*100)+'</td></tr>';
  });
  const ok=exProfSum(rows),ref=multi?{h:A.h,a:A.a}:{h:(A.gs&&A.gs.ex?A.gs.ex.h:A.h),a:(A.gs&&A.gs.ex?A.gs.ex.a:A.a)},match=Math.abs(ok.h-ref.h)<0.005&&Math.abs(ok.a-ref.a)<0.005;
  const foot='<tr class="ex-tot tot"><td class="ex-nm nm">'+(multi?L2('الإجمالي الكلي','Grand total'):L2('إجمالي العمالة الخارجية','Daily labor total'))+'</td><td>'+ok.n+'</td><td>'+hrs(ok.h)+'</td><td>'+hrs(ok.ot)+'</td><td>'+ok.ab+'</td><td class="ex-b b">'+money(ok.a)+'</td><td>'+money(ok.n?ok.a/ok.n:0)+'</td><td>100%</td></tr>';
  return{rows:rows,match:match,head:th('k',L2('الوظيفة / المهنة','Job / Profession'))+th('n',L2('عدد الموظفين','Employees'))+th('h',L2('ساعات العمل','Working hours'))+th('ot',L2('ساعات الإضافي','Overtime hrs'))+th('ab',L2('أيام الغياب','Absence days'))+th('a',L2('إجمالي التكلفة','Total cost')+' ('+exSar()+')')+th('avg',L2('متوسط التكلفة','Avg cost'))+th('sh',L2('الحصة','Share')),body:body,foot:foot};
}
function exEmpHead(){return[L2('م','#'),L2('الكود','Code'),L2('الاسم','Name'),L2('الوظيفة / المهنة','Job / Profession'),L2('المشروع','Project'),L2('الوردية','Shift'),L2('النظام','System'),L2('حضور','Present'),L2('غياب','Absent'),L2('إضافي','OT'),L2('ساعات العمل','Hours'),L2('التكلفة','Cost')+' ('+exSar()+')']}
function exEmpRow(t,i){return['<td>'+(i+1)+'</td>','<td>'+esc(t.emp.code)+'</td>','<td class="ex-nm nm">'+esc(t.emp.name)+(isExcl(t.emp)?' <span class="ex-dl dn">'+L2('مستبعد من ','Excl. from ')+dmy(t.emp.excl)+'</span>':'')+(houseOn(t.emp)?' <span class="ex-dl" style="color:var(--accent)">'+L2('حضور دائم','Resident, no punch')+'</span>':'')+'</td>','<td class="ex-nm nm">'+esc(exLbl(exVal(t.emp,'job')))+'</td>','<td class="ex-nm nm">'+esc(exLbl(exVal(t.emp,'proj')))+'</td>','<td>'+(shiftOf(t.emp)==='2'?L2('الثانية','2nd'):L2('الأولى','1st'))+'</td>','<td>'+exPayL(payOf(t.emp))+(t.ext?' · '+L2('خارجية','Ext.'):'')+'</td>','<td>'+t.present+'</td>','<td>'+t.absent+'</td>','<td>'+hrs(t.ot)+'</td>','<td>'+hrs(t.tot)+'</td>','<td class="ex-b b">'+(t.pays?money(t.amt):'—')+'</td>'].join('')}
const exSortEmps=l=>l.slice().sort((a,b)=>exLbl(exVal(a.emp,'job')).localeCompare(exLbl(exVal(b.emp,'job')),'ar')||__ccE(a,b));
function exDrill(C,BJ){
  if(!EX.drill)return '';
  const _src=BJ||C.byJob,o=_src.find(x=>x.k===EX.drill);if(!o){EX.drill='';return ''}
  const rows=o.rows.slice().sort((a,b)=>b.amt-a.amt||__ccE(a,b)),s=rows.reduce((a,t)=>({h:a.h+t.tot,a:a.a+t.amt,ot:a.ot+t.ot,ab:a.ab+t.absent,pr:a.pr+t.present}),{h:0,a:0,ot:0,ab:0,pr:0});
  const ok=s.h===o.h&&Math.abs(s.a-o.a)<0.005;
  return '<div class="ex-card ex-drill" id="exDrillBox"><div class="ex-dh"><h3>'+L2('تفاصيل الموظفين: ','Employee details: ')+esc(exLbl(o.k))+' <span class="ex-badge '+(ok?'ok':'bad')+'">'+(ok?'✔ '+L2('المجموع يطابق جدول المهن','Total matches the profession table'):'✖ '+L2('فرق في المجموع','Total mismatch'))+'</span></h3><button class="btn sm" data-exclose="1">'+L2('إغلاق','Close')+'</button></div><div class="tablebox"><table class="ex-tbl"><thead><tr>'+exEmpHead().map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map((t,i)=>'<tr>'+exEmpRow(t,i)+'</tr>').join('')+'<tr class="ex-tot"><td colspan="7">'+L2('الإجمالي','Total')+' ('+rows.length+')</td><td>'+s.pr+'</td><td>'+s.ab+'</td><td>'+hrs(s.ot)+'</td><td>'+hrs(s.h)+'</td><td class="ex-b">'+money(s.a)+'</td></tr></tbody></table></div></div>';
}
function exInsights(C){
  const A=C.A,P=C.P,o=[],top=C.byJob[0],sr=exSar();
  o.push(L2('تم احتساب <b>'+C.done.length+'</b> يوم منقضٍ فقط من أصل <b>'+C.all.length+'</b> يوم في الفترة المختارة. الأيام القادمة لا تدخل في الحضور ولا في التكلفة.','Only <b>'+C.done.length+'</b> completed days out of <b>'+C.all.length+'</b> days in the selected period are counted. Future days are excluded from attendance and cost.'));
  if(A.a>0){o.push(L2('إجمالي تكلفة العمالة <b>'+money(A.a)+'</b> '+sr+(P.a?' ('+(A.a>=P.a?'+':'-')+exPct(Math.abs(A.a-P.a)/P.a*100)+' عن الفترة السابقة)':'')+'، بمتوسط <b>'+money((A.gs&&A.gs.ex.hc?A.a/A.gs.ex.hc:0))+'</b> لكل عامل خارجي.','Total labor cost <b>'+money(A.a)+'</b> '+sr+(P.a?' ('+(A.a>=P.a?'+':'-')+exPct(Math.abs(A.a-P.a)/P.a*100)+' vs previous period)':'')+', average <b>'+money((A.gs&&A.gs.ex.hc?A.a/A.gs.ex.hc:0))+'</b> per external worker.'));
    if(top&&top.a>0)o.push(L2('أعلى مهنة تكلفة: <b>'+esc(exLbl(top.k))+'</b> بنسبة '+exPct(top.a/A.a*100)+' من الإجمالي.','Highest-cost profession: <b>'+esc(exLbl(top.k))+'</b> at '+exPct(top.a/A.a*100)+' of the total.'))}
  else o.push(L2('لا توجد تكلفة محتسبة في الفترة. التكلفة تُحسب لليومية والعمالة الخارجية فقط (المعينون بدون راتب محسوب).','No cost computed in this period. Cost is calculated for daily-wage and outside labor only (salaried staff have no computed pay).'));
  if(A.rate!=null)o.push(L2('نسبة الحضور <b>'+exPct(A.rate)+'</b>'+(P.rate!=null?' (السابق '+exPct(P.rate)+')':'')+'، أيام الغياب <b>'+A.ab+'</b>، ساعات الإضافي <b>'+exDec(A.ot,1)+'</b>.','Attendance rate <b>'+exPct(A.rate)+'</b>'+(P.rate!=null?' (previous '+exPct(P.rate)+')':'')+', absence days <b>'+A.ab+'</b>, overtime hours <b>'+exDec(A.ot,1)+'</b>.'));
  return o;
}
/*EXSEND*/
function exNotes(C){
  const o=[];
  if(C.done.length<C.all.length)o.push('الفترة غير مكتملة: '+C.done.length+' من '+C.all.length+' يوم منقضٍ، والأرقام تغطي الأيام المنقضية فقط.');
  const ms=C.done.filter(d=>S.cfg.weekend.indexOf(parseYmd(d).getDay())<0&&!exIsHol(d)&&!(S.punchDocs&&S.punchDocs[d]));
  if(ms.length){const sh=ms.slice(0,8).map(d=>d.slice(8)+'/'+d.slice(5,7)).join('، ')+(ms.length>8?' و'+(ms.length-8)+' أيام أخرى':'');o.push('ملاحظة بيانات: لا توجد بصمات مسجلة في '+(ms.length>1?'الأيام':'اليوم')+': '+sh+'، ولذلك لا تظهر في الأرقام.')}
  return o;
}
function exShareText(C){
  const A=C.A,fl=[['الفئة',EX.kind==='ext'?'العمالة الخارجية':EX.kind==='staff'?'المعينون':'الكل'],['القسم',EX.dept],['الوظيفة / المهنة',EX.job],['المشروع',EX.proj],['الوردية',EX.shift?exShL(EX.shift):''],['نظام الحساب',EX.pay?exPayL(EX.pay==='none'?'':EX.pay):'']].filter(x=>x[1]).map(x=>x[0]+': '+exLbl(x[1]));
  return ['تقرير الحضور وتكلفة العمالة - ICON KSA','الفترة: من '+EX.from+' إلى '+EX.to+' ('+C.done.length+' من '+C.all.length+' يوم)'].concat(fl.length?['الفلاتر: '+fl.join(' · ')]:[],['إجمالي الموظفين: '+A.n,'إجمالي ساعات العمل: '+hrs(A.h),'إجمالي تكلفة العمالة: '+money(A.a)+' '+CURLBL+''],exNotes(C)).join('\n');
}
async function exSendPdf(X){
  try{if(!window.html2canvas&&window.__lib)await window.__lib('html2canvas')}catch(e){}
  try{if(!window.jspdf&&window.__lib)await window.__lib('jspdf')}catch(e){}
  if(!window.html2canvas||!window.jspdf){toast('تعذر تحميل مكتبة PDF، تأكد من الاتصال بالإنترنت');if(X.mode==='wa')waTextFallback(X);else mailOpen(X);return}
  toast('جاري تجهيز ملف PDF...');
  const C=exCtx(),A=C.A,lg=$('.logo'),logo=lg?lg.src:'';
  const fr=document.createElement('iframe');fr.style.cssText='position:fixed;left:-9999px;top:0;width:1123px;height:794px;border:0;background:#fff';
  fr.srcdoc='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>'+EXPCSS+'</style></head><body></body></html>';
  document.body.appendChild(fr);
  try{
    await new Promise(r=>{fr.onload=r});await new Promise(r=>setTimeout(r,200));
    const d=fr.contentDocument,body=d.body,pages=[];
    const fl=[['الفئة',EX.kind==='ext'?'العمالة الخارجية':EX.kind==='staff'?'المعينون':'الكل'],['القسم',EX.dept],['الوظيفة / المهنة',EX.job],['المشروع',EX.proj],['الوردية',EX.shift?exShL(EX.shift):''],['نظام الحساب',EX.pay?exPayL(EX.pay==='none'?'':EX.pay):'']].filter(x=>x[1]).map(x=>x[0]+': '+exLbl(x[1]));
    const sub='من '+EX.from+' إلى '+EX.to+' · الأيام المنقضية: '+C.done.length+' من '+C.all.length+(fl.length?' · '+fl.join(' · '):'');
    const mk=()=>{const p=d.createElement('div');p.className='pg';p.innerHTML='<div class="ph">'+(logo?'<img src="'+logo+'" alt="">':'')+'<div><h1>'+esc('تقرير الحضور وتكلفة العمالة')+'</h1><p>'+esc(sub)+'</p></div><div class="sp"></div><div style="text-align:end;font-size:11px;color:#cfe0f3">ICON KSA<br>تاريخ الإصدار: '+TODAY+'</div></div><div class="pc"></div><div class="pf"></div>';body.appendChild(p);pages.push(p);return p.querySelector('.pc')};
    const kv=[[EXK[0],A.n,'موظف'],[EXK[1],hrs(A.h),'ساعة:دقيقة'],[EXK[3],money(A.a),''+CURLBL+''],[EXK[4],money((A.gs&&A.gs.ex.hc?A.a/A.gs.ex.hc:0)),''+CURLBL+'']];
    const cards='<div class="ks">'+kv.map(x=>'<div class="k" style="--c:'+x[0].c+'"><small>'+esc(x[0].l[0])+'</small><b>'+x[1]+'</b> <span class="u">'+esc(x[2])+'</span></div>').join('')+'</div>';
    const NT=exNotes(C),notes=NT.map(x=>'<p class="muted" style="margin:4px 0 0;font-size:11.5px">'+esc(x)+'</p>').join('');
    const useA=A.a>0,val=o=>useA?o.a:o.h,fm=v=>useA?money(v):exDec(v,1)+' h';
    const jr=C.byJob.map(o=>({label:exLbl(o.k),v:[val(o)]}));
    const c1=exCard('تكلفة العمالة حسب المهنة ('+CURLBL+') — المعينون / العمالة الخارجية','',exProfSplit(C,true),'');
    const co=exGroup(C.st.filter(t=>t.emp.kind==='ext'),t=>(t.emp.sup||'').trim()||'بدون شركة').sort((a,b)=>b.a-a.a||b.n-a.n);
    const tT=co.reduce((a,o)=>({n:a.n+o.n,h:a.h+o.h,a:a.a+o.a}),{n:0,h:0,a:0});
    const ctbl=co.length?'<table><thead><tr><th>الشركة</th><th>العمالة</th><th>الساعات</th><th>التكلفة ('+EGCUR+')</th></tr></thead><tbody>'+co.map(o=>'<tr><td class="nm">'+esc(o.k)+'</td><td>'+o.n+'</td><td>'+hrs(o.h)+'</td><td class="b">'+money(o.a)+'</td></tr>').join('')+'<tr class="tot"><td class="nm">الإجمالي</td><td>'+tT.n+'</td><td>'+hrs(tT.h)+'</td><td class="b">'+money(tT.a)+'</td></tr></tbody></table>':'';
    const cc=ctbl?exCard('العمالة الخارجية حسب شركة التوريد','',ctbl,''):'';
    const dc=C.all.map(dt=>{const f=C.done.indexOf(dt)<0;let h=0,w=0;if(!f)C.st.forEach(t=>{const x=t.by[dt];if(x&&x.m>0){h+=x.m/60;w++}});return{label:String(+dt.slice(8)),dim:f,v:[h],w:w}});
    const c4=exCard('عدد حضور العمال وساعات العمل يومياً','',exCols(dc,[{n:'ساعات العمل',c:EXN}],{pr:true,w:520,h:200,line:{v:dc.map(c=>c.dim?null:c.w),c:'#d62b34',n:'حضور العمال'},maxl:16,lf:9}),'');
    const two=(l,r)=>'<div class="cols"><div>'+l+'</div><div>'+r+'</div></div>';
    let pc=mk();pc.innerHTML=cards+notes+two(c1,cc+c4);
    if(pc.scrollHeight>pc.clientHeight+1){pc.innerHTML=cards+notes+(cc?two(c1,cc):c1);const p2=mk();p2.innerHTML='<div class="cols" style="grid-template-columns:1fr"><div>'+c4+'</div></div>'}
    pages.forEach((p,i)=>{const pf=p.querySelector('.pf');if(pf)pf.textContent=''});
    if(d.fonts&&d.fonts.ready)await d.fonts.ready;
    fr.style.height=(794*pages.length)+'px';await new Promise(r=>setTimeout(r,150));
    window.__exPages=pages.length;window.__exOver=pages.filter(p=>{const c=p.querySelector('.pc');return c.scrollHeight>c.clientHeight+1}).length;
    await window.__lib('jspdf');
    const pdf=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    for(let i=0;i<pages.length;i++){
      await window.__lib('html2canvas');
      const cv=await html2canvas(pages[i],{scale:2,backgroundColor:'#ffffff',width:1123,height:794,windowWidth:1123});
      if(i)pdf.addPage();pdf.addImage(cv.toDataURL('image/jpeg',0.93),'JPEG',0,0,297,210);
    }
    const blob=pdf.output('blob'),nm='executive-hr-'+EX.from+'_'+EX.to+'.pdf';
    await xDeliver(X,new File([blob],nm,{type:'application/pdf'}),blob,nm);
  }catch(e){window.__exPdfErr=String(e&&e.stack||e);if(!(e&&e.code==='declined')){toast('تعذر إنشاء ملف PDF');if(X.mode==='wa')waTextFallback(X);else mailOpen(X)}}
  finally{fr.remove()}
}
function exShare(mode){
  const C=exCtx();if(!activeEmps().length){toast('لا توجد بيانات');return}
  const X={mode:mode,text:exShareText(C),subject:'تقرير الحضور وتكلفة العمالة - من '+EX.from+' إلى '+EX.to};
  exSendPdf(X);
}
function exMo(){const N=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];const a=(''+EX.from).split('-');return (N[(+a[1])-1]||a[1])+' '+a[0]}
function exQuickText(C){
  const A=C.A,mo=exMo();
  return ['تقرير الحضور وتكلفة العمالة - ICON KSA',
    'الشهر: '+mo,
    'الفترة: من '+dmy(EX.from)+' إلى '+dmy(EX.to),
    'عدد العمال: '+A.n,
    'ساعات العمل: '+hrs(A.h),
    'إجمالي التكلفة: '+money(A.a)+' ريال'].join('\n');
}
function exQuick(mode){
  const C=exCtx();if(!activeEmps().length){toast('لا توجد بيانات');return}
  const txt=exQuickText(C),subj='تقرير الحضور وتكلفة العمالة - '+exMo();
  window.__exQuick={mode:mode,text:txt,subject:subj,len:txt.length};
  if(mode==='wa'){
    const w=window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');
    if(!w){copyText(txt);toast('تعذر فتح واتساب، تم نسخ الملخص')}
  }else{
    window.location.href='mailto:?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(txt);
  }
}
$('#exWa').addEventListener('click',()=>exQuick('wa'));
$('#exMail').addEventListener('click',()=>exQuick('mail'));
function exPeriodBar(C){
  const __n=exNotes(C).map(x=>'<div class="muted" style="margin-top:6px;font-size:12.5px">'+esc(x)+'</div>').join('');
  return '<div class="ex-period"><div><b>'+L2('الفترة المختارة','Selected period')+':</b> '+EX.from+' → '+EX.to+' <span class="muted">('+C.all.length+' '+L2('يوم','days')+')</span></div><div><b>'+L2('الأيام المنقضية الفعلية','Completed days')+':</b> '+C.done.length+' <span class="muted">('+C.wd+' '+L2('يوم عمل','working days')+')</span></div><div><b>'+L2('أيام قادمة غير محتسبة','Future days (not counted)')+':</b> '+(C.all.length-C.done.length)+'</div><div><b>'+L2('مقارنة مع','Compared with')+':</b> '+C.pf+' → '+C.pt+(EX.cmp==='same'?' <span class="muted">('+L2('نفس عدد الأيام','same days')+')</span>':'')+'</div></div>'+__n;
}
var BRAR={'tabuk':'تبوك','riyadh':'الرياض'};
function brList(){var out=[],seen={};try{(S.emps||[]).forEach(function(e){var v=String((e&&e.br)||'').trim();if(v&&!seen[v]){seen[v]=1;out.push(v)}})}catch(e){}return out.sort(function(a,b){return a.localeCompare(b,'ar')})}
function brLabel(v){return BRAR[String(v||'').trim().toLowerCase()]||String(v||'')}
function brOptsHtml(cur){var l=brList();cur=String(cur||'all');var h='<option value="all">'+L2('كل الفروع','All branches')+'</option>';h+=l.map(function(v){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(brLabel(v))+'</option>'}).join('');if(cur!=='all'&&l.indexOf(cur)<0)h+='<option value="'+esc(cur)+'" selected>'+esc(brLabel(cur))+'</option>';return h}
function brFillForm(){var el=document.getElementById('eBr');if(!el)return;var cur=el.value;var h=brList().map(function(v){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(brLabel(v))+'</option>'}).join('');if(el.dataset.k!==h){el.dataset.k=h;el.innerHTML=h;el.value=cur}}
function exFiltBar(){
  const opt=(f,cur,all)=>{let _vs=exOpts(f);if(f==='proj')_vs=Array.from(new Set(_vs.concat(pjList().map(p=>p.name))));return '<option value="">'+all+'</option>'+_vs.map(v=>'<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(exLbl(v))+'</option>').join('')};
  const fl=(id,l,h)=>'<div class="field"><label for="'+id+'">'+l+'</label>'+h+'</div>';
  return fl('brFlt',L2('الفرع','Branch'),'<select id="brFlt">'+brOptsHtml(S.br||'all')+'</select>')
  +'<div class="field"><label>'+L2('الفئة','Category')+'</label><div class="dnav">'+"<button type=\"button\" class=\"btn sm"+(EX.kind==='staff'?' primary':'')+"\" data-exkind=\"staff\">"+L2('المعينون','Salaried staff')+'</button>'+"<button type=\"button\" class=\"btn sm"+(EX.kind==='ext'?' primary':'')+"\" data-exkind=\"ext\">"+L2('العمالة الخارجية','Daily labor (external)')+'</button>'+"<button type=\"button\" class=\"btn sm"+(EX.kind==='all'?' primary':'')+"\" data-exkind=\"all\">"+L2('الكل','All')+'</button>'+'</div></div>'+fl('exM',L2('الشهر','Month'),'<input type="month" id="exM" value="'+EX.m+'">')+fl('exF',L2('من تاريخ','From'),'<input type="date" id="exF" value="'+EX.from+'">')+fl('exT',L2('إلى تاريخ','To'),'<input type="date" id="exT" value="'+EX.to+'">')
  +fl('exD',L2('القسم','Department'),'<select id="exD">'+opt('dept',EX.dept,L2('كل الأقسام','All departments'))+'</select>')
  +fl('exJ',L2('الوظيفة / المهنة','Job / Profession'),'<select id="exJ">'+opt('job',EX.job,L2('كل الوظائف والمهن','All jobs & professions'))+'</select>')
  +fl('exP',L2('المشروع','Project'),'<select id="exP">'+opt('proj',EX.proj,L2('كل المشاريع','All projects'))+'</select>')
  +fl('exS',L2('الوردية','Shift'),'<select id="exS"><option value="">'+L2('كل الورديات','All shifts')+'</option>'+((function(){var ks=Array.from(new Set(activeEmps().map(function(e){return String(e.shift==null?'':e.shift).trim()}).filter(Boolean))).sort();if(!ks.length)ks=['1','2'];return ks.map(function(k){return '<option value="'+esc(k)+'"'+(EX.shift===k?' selected':'')+'>'+esc(exShL(k))+'</option>'}).join('')})())+'</select>')
  +fl('exY',L2('نظام الحساب','Calculation system'),'<select id="exY"><option value="">'+L2('كل الأنظمة','All systems')+'</option><option value="monthly"'+(EX.pay==='monthly'?' selected':'')+'>'+exPayL('monthly')+'</option><option value="daily"'+(EX.pay==='daily'?' selected':'')+'>'+exPayL('daily')+'</option><option value="none"'+(EX.pay==='none'?' selected':'')+'>'+exPayL('')+'</option></select>')
  +fl('exC',L2('المقارنة','Comparison'),'<select id="exC"><option value="same"'+(EX.cmp==='same'?' selected':'')+'>'+L2('نفس الأيام من الشهر السابق','Same days of previous month')+'</option><option value="full"'+(EX.cmp==='full'?' selected':'')+'>'+L2('الشهر السابق كامل','Full previous month')+'</option></select>')
  +'<div class="field"><label>&nbsp;</label><button class="btn" id="exReset">'+L2('إعادة ضبط الفلاتر','Reset filters')+'</button></div>';
}
function exPlanCard(C,plan){
  const rows=plan.map(x=>'<tr><td class="ex-nm">'+esc(exLbl(x.k))+'</td><td><input type="number" min="0" step="1" class="ex-pin" data-explan="'+esc(x.k)+'" value="'+(x.pl||'')+'" aria-label="'+esc(exLbl(x.k))+'"></td><td>'+x.rg+'</td><td>'+x.ac+'</td><td class="'+(x.pl&&x.ac<x.pl?'ex-neg':'')+'">'+(x.pl?(x.ac-x.pl>0?'+':'')+(x.ac-x.pl):'—')+'</td></tr>').join('');
  const T=plan.reduce((a,x)=>({pl:a.pl+x.pl,rg:a.rg+x.rg,ac:a.ac+x.ac}),{pl:0,rg:0,ac:0});
  return '<div class="ex-card"><h3>'+L2('تخطيط القوى العاملة','Workforce planning')+'</h3><p class="ex-sub">'+L2('أدخل العدد المخطط لكل مهنة ويُحفظ تلقائياً. الفعلي = من حضر في الفترة، المسجل = عدد الموظفين النشطين.','Type the planned headcount per profession; it saves automatically. Actual = attended in the period, Registered = active employees.')+'</p><div class="tablebox"><table class="ex-tbl"><thead><tr><th>'+L2('المهنة','Profession')+'</th><th>'+L2('المخطط','Planned')+'</th><th>'+L2('المسجل','Registered')+'</th><th>'+L2('الفعلي','Actual')+'</th><th>'+L2('الفرق (الفعلي - المخطط)','Gap (Actual - Planned)')+'</th></tr></thead><tbody>'+rows+'<tr class="ex-tot"><td>'+L2('الإجمالي','Total')+'</td><td>'+T.pl+'</td><td>'+T.rg+'</td><td>'+T.ac+'</td><td>'+(T.pl?(T.ac-T.pl>0?'+':'')+(T.ac-T.pl):'—')+'</td></tr></tbody></table></div></div>';
}
/* ===== accordion لوحة التحليلات: كل كارت يفتح ويقفل بالدوس — عرض فقط، لا يوجد أي حساب ===== */
const EXACC_KEY='icon_exacc';
function exAccOpen(){try{return sessionStorage.getItem(EXACC_KEY)||''}catch(e){return ''}}
function exAccSet(k){try{sessionStorage.setItem(EXACC_KEY,k||'')}catch(e){}}
function exAccToggle(k){exAccSet(exAccOpen()===k?'':k);exAccApply()}
function exAccApply(){
  document.querySelectorAll('#p-exec .ex-card.acc').forEach(c=>{
    const on=c.dataset.acckey===exAccOpen();
    c.classList.toggle('open',on);
    const h=c.querySelector(':scope > .ex-acc-h');
    if(h)h.setAttribute('aria-expanded',on?'true':'false');
  });
}
function exAccCss(){
  if(document.getElementById('exAccCss'))return;
  const st=document.createElement('style');st.id='exAccCss';
  st.textContent='.ex-card.acc>.ex-acc-h{cursor:pointer;user-select:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0}'
   +'.ex-card.acc>.ex-acc-h:hover{color:#0d5c99}'
   +'.ex-card.acc>.ex-acc-h:focus-visible{outline:2px solid #0d5c99;outline-offset:3px;border-radius:6px}'
   +'.ex-card.acc>.ex-acc-h .ex-chev{margin-inline-start:auto;width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#eef3f9;color:#0b2136;font-size:11px;line-height:1;transition:transform .18s ease;flex:0 0 auto}'
   +'.ex-card.acc.open>.ex-acc-h .ex-chev{transform:rotate(180deg)}'
   +'.ex-card.acc:not(.open)>.ex-acc-b{display:none}'
   +'.ex-card.acc>.ex-acc-h h3{margin:0}'
   +'#exCharts{grid-template-columns:1fr!important;align-items:start}'
   +'#exCharts .ex-card.acc{grid-column:1/-1}'
   +'.ex-card.acc:not(.open){align-self:start;min-height:0;height:auto}'
   +'.ex-card.acc:not(.open)>.ex-acc-h{margin:0}';
  document.head.appendChild(st);
}
function exAccInit(){
  try{
    exAccCss();
    const sel='#exKpiDet .ex-card, #exIns .ex-card, #exCmp .ex-card, #exCharts .ex-card, #exProf .ex-card, #exPlan .ex-card';
    document.querySelectorAll(sel).forEach((card,i)=>{
      if(card.dataset.acckey)return;
      let key;
      if(card.closest('#exKpiDet'))key='kpi';
      else{const h3=card.querySelector(':scope > h3, :scope > .ex-dh h3');key='c:'+(h3?h3.textContent.trim().slice(0,70):('#'+i))}
      card.dataset.acckey=key;card.classList.add('acc');
      const hd=card.querySelector(':scope > .ex-dh')||card.querySelector(':scope > h3');
      if(!hd){card.classList.remove('acc');return}
      hd.classList.add('ex-acc-h');
      if(!hd.hasAttribute('role'))hd.setAttribute('role','button');
      hd.setAttribute('tabindex','0');
      if(!hd.querySelector('.ex-chev')){const ch=document.createElement('span');ch.className='ex-chev';ch.textContent='\u25BE';ch.setAttribute('aria-hidden','true');hd.appendChild(ch)}
      if(!card.querySelector(':scope > .ex-acc-b')){
        const b=document.createElement('div');b.className='ex-acc-b';
        [...card.childNodes].filter(n=>n!==hd).forEach(n=>b.appendChild(n));
        card.appendChild(b);
        const txt=(b.textContent||'').replace(/\s+/g,' ').trim();
        if(!b.querySelector('table,svg,.ex-hb,.ex-k,input,button')&&txt.length<25)b.innerHTML='<p class="ex-sub" style="margin:8px 0 2px">'+L2('\u0645\u0641\u064a\u0634 \u0628\u064a\u0627\u0646\u0627\u062a','No data')+'</p>';
      }
    });
    exAccApply();
  }catch(e){}
}
function renderExec(){
  const pn=$('#p-exec');if(!pn||S.tab!=='exec')return;
  if(typeof COID!=='undefined'&&COID==='eg'){return egExecRender()}
  const C=exCtx();
  $('#exTitle').textContent=L2('لوحة التحليلات التنفيذية للموارد البشرية','Executive HR Analytics Dashboard');
  $('#exSub').textContent=L2('ICON KSA · الحضور وتكلفة العمالة','ICON KSA · Attendance & labor cost');
  $('#exPdf').textContent=L2('تحميل PDF','Download PDF');$('#exXls').textContent=L2('تصدير Excel','Export Excel');
  const fb=$('#exFilt');if(!fb.contains(document.activeElement)||document.activeElement.tagName==='SELECT')fb.innerHTML=exFiltBar();
  $('#exPeriod').innerHTML=exPeriodBar(C);
  if(!activeEmps().length){['#exKpi','#exKpiDet','#exIns','#exCmp','#exCharts','#exProf','#exDrill','#exPlan'].forEach(q=>{$(q).innerHTML=''});$('#exKpi').innerHTML='<div class="empty" style="grid-column:1/-1">'+L2('لا توجد بيانات. أضف الموظفين واستورد البصمات.','No data. Add employees and import punches.')+'</div>';return}
  const A=C.A,P=C.P;
  $('#exKpi').innerHTML=EXK.map(k=>'<button type="button" class="ex-k" style="--c:'+k.c+'" data-exk="'+k.k+'" aria-pressed="'+(EX.kpi===k.k)+'"><small>'+L2(k.l[0],k.l[1])+'</small><b>'+k.f(k.g(A))+'</b> <span class="ex-u">'+exKU(k)+'</span><div>'+exDelta(k.g(A),k.g(P),k.bad,k.f)+'</div>'+exSplit(A,k.k)+'</button>').join('');
  const _jk=EX.jk||'',BJ=(_jk==='staff'?C.byJobK.staff:(_jk==='ext'?C.byJobK.ext:C.byJob));
  const kd=EXK.find(k=>k.k===EX.kpi)||EXK[3],kr=BJ.map(o=>({label:exLbl(o.k),v:[kd.g(o)],tip:exLbl(o.k)+': '+kd.f(kd.g(o)),attr:' data-exj="'+esc(o.k)+'"',on:EX.drill===o.k})).sort((a,b)=>b.v[0]-a.v[0]);
  const _seg='<span class="ex-seg noprint" role="group" aria-label="'+L2('فصل المعينين عن العمالة الخارجية','Hired vs daily')+'">'+[['',L2('الكل','All')],['staff',L2('المعينون','Hired')],['ext',L2('العمالة الخارجية','Daily labor')]].map(function(x){return '<button type="button" data-exjk="'+x[0]+'" aria-pressed="'+(_jk===x[0])+'" class="'+(_jk===x[0]?'on':'')+'">'+x[1]+'</button>'}).join('')+'</span>';
  const _zero=_jk==='staff'&&EX.kpi==='cost'&&BJ.reduce((x,o)=>x+(o.a||0),0)<0.005;
  const _zeroMsg=L2('رواتب المعينين غير مدخلة بعد، فتكلفة المعينين صفر لكل مهنة. بمجرد إدخال شيت الرواتب سيعرض هذا القسم تكلفة المعينين الفعلية.','Hired wages are not entered yet, so hired cost is zero for every profession. Once the payroll sheet is in, this is where the real hired cost appears.');
  $('#exKpiDet').innerHTML=exCard(L2(kd.l[0],kd.l[1])+' · '+L2('حسب المهنة','by profession')+(_jk==='staff'?(' · '+L2('المعينون','hired only')):(_jk==='ext'?(' · '+L2('العمالة الخارجية','daily labor only')):'')),L2('اضغط على أي كارت أعلاه لتغيير المؤشر','Click any KPI card above to change the indicator')+_seg,_zero?('<div style="padding:30px 16px;text-align:center;font-size:14px;line-height:1.9;color:#b45309">'+_zeroMsg+'</div>'):exHBars(kr,[{n:'',c:kd.c,f:kd.f}]));
  $('#exIns').innerHTML='<div class="ex-card ex-ins"><h3>'+L2('الملخص التنفيذي','Executive summary')+'</h3><ul>'+exInsights(C).map(x=>'<li><span class="bull">\u2022</span> '+x+'</li>').join('')+'</ul></div>';
  const cmpRows=[[L2('إجمالي تكلفة العمالة','Total labor cost')+' ('+exSar()+')',A.a,P.a,money,0],[L2('إجمالي ساعات العمل','Total working hours'),A.h,P.h,m=>hrs(Math.round(m)),0],[L2('حجم القوى العاملة (حضروا فعلياً)','Workforce size (attended)'),A.wf,P.wf,exNum,0],[L2('متوسط التكلفة لكل عامل خارجي','Avg cost per external worker'),(A.gs&&A.gs.ex.hc?A.a/A.gs.ex.hc:0),(P.gs&&P.gs.ex.hc?P.a/P.gs.ex.hc:0),money,0],[L2('ساعات الإضافي','Overtime hours'),A.ot,P.ot,m=>hrs(Math.round(m)),1],[L2('أيام الغياب','Absence days'),A.ab,P.ab,exNum,1]];
  $('#exCmp').innerHTML=exCard(L2('المقارنة مع الشهر السابق','Comparison with previous month'),'','<div class="tablebox"><table class="ex-tbl"><thead><tr><th>'+L2('المؤشر','Indicator')+'</th><th>'+L2('الحالي','Current')+'</th><th>'+L2('السابق','Previous')+'</th><th>'+L2('التغيير','Change')+'</th><th>%</th></tr></thead><tbody>'+cmpRows.map(r=>{const d=r[1]-r[2],pc=r[2]?d/r[2]*100:null,cl=Math.abs(d)<1e-9?'':(r[4]?(d>0?'ex-neg':'ex-pos'):'');return '<tr><td class="ex-nm">'+r[0]+'</td><td class="ex-b">'+r[3](r[1])+'</td><td>'+r[3](r[2])+'</td><td class="'+cl+'">'+(d>0?'+':d<0?'-':'')+r[3](Math.abs(d))+'</td><td class="'+cl+'">'+(pc==null?'—':(d>0?'+':d<0?'-':'')+exPct(Math.abs(pc)))+'</td></tr>'}).join('')+'</tbody></table></div>','');
  const G=exCharts(C,false);
  $('#exCharts').innerHTML=G.c1+G.c2+G.c3+G.c4+G.c5+G.c6;
  const PT=exProfTable(C,false);
  $('#exProf').innerHTML='<div class="ex-card"><div class="ex-dh"><h3>'+L2('تكلفة العمالة حسب المهنة (جدول تفصيلي)','Labor cost by profession (detail)')+' <span class="ex-badge '+(PT.match?'ok':'bad')+'">'+(PT.match?'✔ '+L2('المجاميع تطابق سجلات الموظفين','Totals match employee records')+' ('+A.n+')':'✖ '+L2('فرق في المجاميع','Totals mismatch'))+'</span></h3></div><p class="ex-sub">'+L2('اضغط على أي مهنة لعرض تفاصيل موظفيها','Click any profession to see its employees')+'</p><div class="tablebox"><table class="ex-tbl ex-prof"><thead><tr>'+PT.head+'</tr></thead><tbody>'+PT.body+PT.foot+'</tbody></table></div></div>';
  $('#exDrill').innerHTML=exDrill(C,BJ);
  $('#exPlan').innerHTML=exPlanCard(C,G.plan);
  try{exAccInit()}catch(e){}
}
function stCfg(){var c=(S.cfg&&S.cfg.st)||{};return {start:c.start||'08:00',end:c.end||'17:00',ot:c.ot||'17:00',on:c.on!==false}}
function stLim(){var m=/^(\d{1,2}):(\d{2})$/.exec(String(stCfg().ot||''));return m?(+m[1]*60+ +m[2]):null}
function stOtRateSpecial(e){return COID==='sa'&&!!e&&['11','17','24'].indexOf(String(e.code))>=0?8:null}function stRate(e){var _o=stOtRateSpecial(e);if(_o!=null)return _o;return /^egyptian$/i.test(String((e&&e.nat)||'').trim())?10:5}
function ksaStaff(e){return COID==='sa'&&!!e&&e.kind!=='ext'&&payOf(e)==='monthly'}
function ksaStaffOt(e,date,r){
  if(!stCfg().on||r.key!=='present')return 0;
  var _rest=(typeof ksaIsRestDay==='function')?ksaIsRestDay(e,date):false;
  if(_rest){
    if(typeof r.adj==='number'&&isFinite(r.adj))return Math.max(0,r.adj);
    if(r.in!=null&&r.out!=null&&r.out>r.in)return r.out-r.in;
    return 0;
  }
  const a=(S.hadj||{})[String(e.code)+'_'+date];
  let out=r.out;
  if(a&&a.src==='sup'&&a.status==='approved'&&!a.abs&&a.tout&&Number.isFinite(toMin(a.tout)))out=toMin(a.tout);
  if(out==null)return 0;
  let end=null;
  try{end=toMin(((expectedShiftFor(e,date)||{}).end)||((S.cfg||{}).end)||'17:00')}catch(err){end=toMin((S.cfg||{}).end||'17:00')}
  if(end==null)end=17*60;
  return Math.max(0,out-end);
}
function stOtExcl(e){return COID==='sa'&&!!e&&(brOf(e)==='riyadh'||isSau(e))}function stOtBanList(){var d=['5057','13','IC1267'];try{var v=localStorage.getItem('icon_otban');if(v){var a=JSON.parse(v);if(a&&a.length)return a.map(String)}}catch(e){}return d}function stOtBanSave(a){try{localStorage.setItem('icon_otban',JSON.stringify(a.map(String)))}catch(e){}}function stOtBanned(e){return COID==='sa'&&!!e&&stOtBanList().indexOf(String(e.code))>=0}
function stOtMin(e,date){
  if(COID==='sa')return (ksaStaff(e)&&!stOtExcl(e))?dayStatus(e,date).ot:0;
  if(!stCfg().on)return 0;
  if(!e||e.kind==='ext')return 0;
  var lim=stLim();if(lim==null)return 0;
  var r=dayStatus(e,date);
  if(r.key!=='present'||r.out==null)return 0;
  return Math.max(0,r.out-lim);
}
function stOtLastDay(){var ks=Object.keys(S.punchDocs||{}).filter(function(k){return k<=TODAY}).sort();return ks.length?ks[ks.length-1]:TODAY}
function stOtCycleYm(){var d=new Date(TODAY+'T00:00:00');var y=d.getFullYear(),m=d.getMonth();if(d.getDate()<21){m--;if(m<0){m=11;y--}}return y+'-'+('0'+(m+1)).slice(-2)}function stOtCycleRange(ym){var p=/^(\d{4})-(\d{2})$/.exec(String(ym||''));if(!p)return [];var y=+p[1],m=+p[2];var a=new Date(y,m-2,21),b=new Date(y,m-1,20);function f(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}return [f(a),f(b)]}function stOtCycleDays(ym){var r=stOtCycleRange(ym);if(!r.length)return [];var a=new Date(r[0]+'T00:00:00'),b=new Date(r[1]+'T00:00:00'),o=[];while(a<=b){o.push(a.getFullYear()+'-'+('0'+(a.getMonth()+1)).slice(-2)+'-'+('0'+a.getDate()).slice(-2));a.setDate(a.getDate()+1)}return o}function stOtCycleDefDate(){var r=stOtCycleRange(stOtCycleYm());if(!r.length)return stOtLastDay();return r[1]>TODAY?TODAY:r[1]}function stOtCycleLabel(ym){var r=stOtCycleRange(ym);if(!r.length)return '';function g(x){var p=String(x).split('-');return p[2]+'/'+p[1]+'/'+p[0]}return g(r[0])+' \u2190 '+g(r[1])}function ksaIsRestDay(e,date){try{var ev=eventsFor(e.code,date);if(ev&&ev.hol)return true}catch(x){}try{var cfg=(typeof S!=='undefined'&&S.cfg)||{};var wd=(typeof parseYmd==='function')?parseYmd(date).getDay():new Date(String(date)+'T00:00:00').getDay();var wk=(cfg.weekend&&cfg.weekend.length?cfg.weekend:[5]);if(wk.indexOf(wd)>=0)return true}catch(x){}return false}function ksaOt(e,date,r){var base=(r&&typeof r.ot==='number'&&isFinite(r.ot))?r.ot:0;if(COID==='sa'&&r&&r.key==='present'&&ksaIsRestDay(e,date)){if(r.in!=null&&r.out!=null&&r.out>r.in)return r.out-r.in;return 0}return base}function stOtCycleAll(ym){var days=stOtCycleDays(ym).filter(function(d){return d<=TODAY});var out=[];activeEmps().filter(function(e){return ksaStaff(e)&&brMatch(e)&&!stOtExcl(e)&&!stOtBanned(e)}).forEach(function(e){var m=0,d=0,pres=0,nw=0;days.forEach(function(dt){var r;try{r=dayStatus(e,dt)}catch(x){return}if(r.key==='present'){pres++;if(r.noOut||r.noIn)nw++}var o=(typeof r.ot==='number'&&isFinite(r.ot))?r.ot:0;if(o>0){m+=o;d++}});out.push({e:e,m:m,d:d,pres:pres,nw:nw})});return out.sort(function(a,b){return b.m-a.m})}function stOtRangeDays(a,b){var out=[];var d=new Date(String(a)+'T00:00:00'),e=new Date(String(b)+'T00:00:00');if(isNaN(d.getTime())||isNaN(e.getTime())||e<d)return out;while(d<=e){var x=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);if(x<=TODAY)out.push(x);d.setDate(d.getDate()+1);if(out.length>400)break}return out}function stOtRangeAll(a,b){var days=stOtRangeDays(a,b),out=[];activeEmps().filter(function(e){return ksaStaff(e)&&brMatch(e)&&!stOtExcl(e)&&!stOtBanned(e)}).forEach(function(e){var m=0,d=0,pres=0,nw=0;days.forEach(function(dt){var r;try{r=dayStatus(e,dt)}catch(x){return}if(r.key==='present'){pres++;if(r.noOut||r.noIn)nw++}var o=(typeof r.ot==='number'&&isFinite(r.ot))?r.ot:0;if(o>0){m+=o;d++}});out.push({e:e,m:m,d:d,pres:pres,nw:nw})});return out.sort(function(a,b){return b.m-a.m})}function stOtRngLabel(a,b){function g(x){var p=String(x).split('-');return p[2]+'/'+p[1]+'/'+p[0]}return g(a)+' ← '+g(b)}function stOtRows(date){
  var out=[];
  activeEmps().filter(function(e){return e.kind!=='ext'&&brMatch(e)}).forEach(function(e){
    var m=stOtMin(e,date);
    if(m>0)out.push({e:e,m:m,out:dayStatus(e,date).out});
  });
  return out.sort(function(a,b){return b.m-a.m});
}
function stOtMonthRows(ym){
  var per={};
  (COID==='sa'?stOtCycleDays(ym).filter(function(d){return d<=TODAY}):Object.keys(S.punchDocs||{}).filter(function(k){return k.slice(0,7)===ym&&k<=TODAY}).sort()).forEach(function(d){
    stOtRows(d).forEach(function(r){var k=String(r.e.code);per[k]=per[k]||{e:r.e,m:0,d:0};per[k].m+=r.m;per[k].d++});
  });
  return Object.keys(per).map(function(k){return per[k]}).sort(function(a,b){return b.m-a.m});
}
function stTile(l,v,s){return '<div class="ctl-card"><div class="ctl-l">'+esc(l)+'</div><div class="ctl-v">'+v+'</div>'+(s?'<div class="ctl-s">'+esc(s)+'</div>':'')+'</div>'}
function stMinTxt(m){if(m==null)return '\u2014';return Math.floor(m/60)+':'+('0'+(m%60)).slice(-2)}
function otManStore(){try{var d=((window.__ik&&window.__ik.ST&&window.__ik.ST.d)||{})['settings/otmanual'];return (d&&typeof d==='object')?d:{}}catch(e){return {}}}
function otManKey(M){try{return M.mode==='r'?('r_'+String(S.stOtFrom||'')+'_'+String(S.stOtTo||'')):(M.mode==='m'?('m_'+M.ym):('d_'+M.date))}catch(e){return 'm_'}}
function otManGet(M,code){try{var c=(otManStore().cyc||{})[otManKey(M)]||{};var v=c[String(code)];return v==null?0:(+v||0)}catch(e){return 0}}
function otManSave(M,code,val){try{var d=otManStore();d.cyc=d.cyc||{};var k=otManKey(M);var c=d.cyc[k]||{};var v=+val||0;if(v>0)c[String(code)]=v;else delete c[String(code)];d.cyc[k]=c;DB.doc('settings/otmanual').set(d)}catch(e){}}
try{window.stOtMin=stOtMin;window.stRate=stRate;window.stOtBanned=stOtBanned;window.stOtRender=stOtRender;window.otManGet=otManGet;window.otManSave=otManSave;window.stOtModel=stOtModel;window.otManKey=otManKey}catch(e){}
function stOtModel(){
  var c=stCfg();
  if(!S.stOtDate)S.stOtDate=(COID==='sa'?stOtCycleDefDate():stOtLastDay());
  if(S.stOtMonth==null)S.stOtMonth=true;
  var ym=String(S.stOtDate||TODAY).slice(0,7);
  if(COID==='sa'&&S.stOtFrom&&S.stOtTo){var _a2=stOtRangeAll(S.stOtFrom,S.stOtTo),_l2=_a2;return {mode:'r',ym:ym,date:S.stOtTo,c:c,rows:_l2,tot:_l2.reduce(function(a,r){return a+r.m},0),label:stOtRngLabel(S.stOtFrom,S.stOtTo),zeros:_a2.length-_l2.length,excl:activeEmps().filter(function(e){return ksaStaff(e)&&stOtExcl(e)}).length,exclRyd:activeEmps().filter(function(e){return ksaStaff(e)&&brOf(e)==='riyadh'}).length,exclSau:activeEmps().filter(function(e){return ksaStaff(e)&&isSau(e)}).length}}
  if(S.stOtMonth){
    var _all=(COID==='sa'?stOtCycleAll(ym):stOtMonthRows(ym));var list=_all;
    return {mode:'m',ym:ym,date:S.stOtDate,c:c,rows:list,tot:list.reduce(function(a,r){return a+r.m},0),label:(COID==='sa'?stOtCycleLabel(ym):''),zeros:(COID==='sa'?(_all.length-list.length):0),excl:(COID==='sa'?activeEmps().filter(function(e){return ksaStaff(e)&&stOtExcl(e)}).length:0),exclRyd:(COID==='sa'?activeEmps().filter(function(e){return ksaStaff(e)&&brOf(e)==='riyadh'}).length:0),exclSau:(COID==='sa'?activeEmps().filter(function(e){return ksaStaff(e)&&isSau(e)}).length:0)};
  }
  var rows=stOtRows(S.stOtDate);
  return {mode:'d',ym:ym,date:S.stOtDate,c:c,rows:rows,tot:rows.reduce(function(a,r){return a+r.m},0)};
}

/* ---------- كشف الموظف اليومي ---------- */
(function(){try{if(typeof COID!=='undefined'&&COID!=='sa')return;if(document.getElementById('repNumCss'))return;var st=document.createElement('style');st.id='repNumCss';st.textContent='.panel table td{color:#0b1a2b!important;font-weight:600!important;font-variant-numeric:tabular-nums}.panel table td.n,.panel table td.nm{font-weight:700!important}.panel table td .num{color:#0b1a2b!important;font-weight:700!important}';document.head.appendChild(st)}catch(e){}})();
try{if(typeof COID!=='undefined'&&COID==='eg'){var __pv=document.querySelector('#tabProbe [data-tab="empsheet"]');if(__pv)__pv.style.display='none'}}catch(e){}
function empSheetMount(){try{var h0=document.getElementById('empSheetHost');if(h0){if(!document.getElementById('empSheetWrap')){var d=document.createElement('div');d.id='empSheetWrap';h0.appendChild(d)}return true}var host=document.getElementById('exStOt');if(!host)return false;if(document.getElementById('empSheetWrap'))return true;var d2=document.createElement('div');d2.id='empSheetWrap';host.parentNode.insertBefore(d2,host);return true}catch(e){return false}}
function empSheetEmpList(){try{return activeEmps().filter(function(e){return e&&e.code!=null}).sort(function(a,b){return String(a.code).localeCompare(String(b.code),'en',{numeric:true})})}catch(e){return []}}
function empSheetReason(e,d,r){
  if(!r)return '';
  if(r.key==='present'){
    var ot=(typeof r.ot==='number'&&isFinite(r.ot))?r.ot:0;
    if(ot>0)return '';
    if(r.noOut)return 'بصمة دخول بدون خروج';
    if(r.noIn)return 'بصمة خروج بدون دخول';
    if(r.in!=null&&r.out!=null&&r.out<r.in)return 'خروج بعد منتصف الليل (غير محتسب)';
    return 'خرج قبل 17:00';
  }
  if(r.key==='weekend')return 'راحة أسبوعية (جمعة)';
  if(r.key==='absent')return 'غياب';
  if(r.key==='holiday')return 'إجازة/عطلة';
  if(r.key==='future')return 'لم يأتِ بعد';
  if(r.key==='excluded')return 'مستثنى';
  if(r.note)return String(r.note);
  return 'غياب';
}
function empSheetCalc(code,a,b){
  var e=empSheetEmpList().filter(function(x){return String(x.code)===String(code)})[0]||null;
  if(!e)return null;
  var out={e:e,rows:[],present:0,absent:0,wk:0,tot:0,amt:0,counted:0};
  var d=new Date(String(a)+'T00:00:00'),end=new Date(String(b)+'T00:00:00');
  if(isNaN(d.getTime())||isNaN(end.getTime())||end<d)return out;
  var guard=0;
  while(d<=end&&guard<400){
    var ds=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
    var r=null;try{r=dayStatus(e,ds)}catch(x){r=null}
    var ot=(r&&typeof r.ot==='number'&&isFinite(r.ot))?r.ot:0;
    var reason=empSheetReason(e,ds,r);
    var counted=(ot>0);
    if(counted){out.tot+=ot;out.counted++;out.present++;}
    else if(r&&r.key==='present'){out.present++;}
    else if(r&&r.key==='weekend'){out.wk++;}
    else if(r&&r.key==='future'){}
    else {out.absent++;}
    out.rows.push({d:ds,wd:d.getDay(),i:(r&&r.in!=null)?r.in:null,o:(r&&r.out!=null)?r.out:null,ot:ot,ok:counted,why:reason,key:(r&&r.key)||''});
    d.setDate(d.getDate()+1);guard++;
  }
  out.amt=Math.round((out.tot/60)*stRate(e));
  return out;
}
function empSheetRender(){
  empSheetMount();
  var box=document.getElementById('empSheetWrap');if(!box)return;
  var list=empSheetEmpList();
  if(!list.length){box.innerHTML='<div class="card" style="margin-top:12px"><p class="muted" style="margin:0">لا يوجد موظفون نشطون.</p></div>';return}
  var defR=(COID==='sa'&&typeof stOtCycleRange==='function')?stOtCycleRange(stOtCycleYm()):null;
  var a=S.esFrom||(defR&&defR[0])||(String(TODAY).slice(0,8)+'01');
  var b=S.esTo||(defR&&defR[1])||TODAY;
  if(String(b)>String(TODAY))b=TODAY;
  S.esFrom=a;S.esTo=b;
  if(!S.esCode||!list.filter(function(x){return String(x.code)===String(S.esCode)}).length)S.esCode=String(list[0].code);
  var opts=list.map(function(x){return '<option value="'+esc(String(x.code))+'"'+(String(x.code)===String(S.esCode)?' selected':'')+'>'+esc(String(x.code)+' — '+(x.name||''))+'</option>'}).join('');
  var M=empSheetCalc(S.esCode,a,b);
  var head='<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">'
    +'<div style="position:relative"><div class="muted" style="font-size:12px">الموظف</div><input id="esQ" type="text" autocomplete="off" placeholder="أدخل كوداً أو اسماً أو رقم إقامة…" value="'+esc(S.esQ||'')+'" style="min-width:300px;max-width:380px"><div id="esRes" style="display:none;position:absolute;top:100%;right:0;margin-top:4px;z-index:60;background:#fff;border:1px solid #cfd9e4;border-radius:8px;box-shadow:0 8px 22px rgba(4,62,109,.18);max-height:300px;overflow:auto;min-width:380px;text-align:right"></div><div class="muted" style="font-size:12px;margin-top:4px">المختار: <b id="esSel" style="color:#0B3A66">'+esc(String(S.esCode)+' — '+((list.filter(function(x){return String(x.code)===String(S.esCode)})[0]||{}).name||''))+'</b></div></div>'
    +'<div><div class="muted" style="font-size:12px">من</div><input type="date" id="esFrom" value="'+esc(a)+'" style="max-width:150px"></div>'
    +'<div><div class="muted" style="font-size:12px">إلى</div><input type="date" id="esTo" value="'+esc(b)+'" style="max-width:150px"></div>'
    +'<button class="btn sm" id="esGo">عرض</button>'
    +'<button class="btn sm" id="esPrint">طباعة</button>'
    +'</div>';
  var cards='<div class="ctl-grid" style="margin-bottom:10px">'
    +stTile('أيام الحضور',String(M.present),'')
    +stTile('أيام الغياب',String(M.absent),'')
    +stTile('جُمع (راحة)',String(M.wk),'')
    +stTile('إجمالي ساعات الإضافي',hrs(M.tot),'')
    +stTile('المبلغ',money(M.amt)+' <small>'+CURLBL+'</small>','')
    +'</div>';
  var rows=M.rows.map(function(r){
    var wdn=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'][r.wd];
    var bg=r.ok?'':(r.key==='weekend'?' style="background:#f2f5f9"':(r.key==='future'?'':' style="background:#fdecec"'));
    return '<tr'+bg+'><td>'+esc(r.d)+'</td><td>'+wdn+'</td><td>'+(r.i!=null?stMinTxt(r.i):'—')+'</td><td>'+(r.o!=null?stMinTxt(r.o):'—')+'</td><td>'+(r.ot>0?hrs(r.ot):'0:00')+'</td><td>'+(r.ok?'✔':'—')+'</td><td>'+esc(r.why||'—')+'</td></tr>';
  }).join('');
  var style='<style>#empSheetWrap table.es{width:100%;border-collapse:collapse;background:#fff;font-variant-numeric:tabular-nums}#empSheetWrap table.es thead th{background:#043E6D;color:#fff;font-size:12px;font-weight:800;padding:9px 8px;text-align:center;border-bottom:3px solid #D71F27;white-space:nowrap}#empSheetWrap table.es td{padding:7px 8px;border-bottom:1px solid #E3E9F0;text-align:center;font-size:12.5px;color:#0b1a2b;font-weight:600}#empSheetWrap{padding-top:4px;scroll-margin-top:96px}#empSheetWrap .card{scroll-margin-top:96px}#empSheetWrap .eswrap{overflow-x:auto;border-radius:10px;box-shadow:0 1px 3px rgba(4,62,109,.10)}</style>';
  box.innerHTML='<div class="card" style="margin-top:12px"><h2 style="margin:0 0 4px;font-size:17px">كشف الموظف — يوم بيوم</h2><div class="muted" style="font-size:12.5px;margin-bottom:10px">'+esc((M&&M.e&&M.e.name)||'')+' · كود '+esc(String(S.esCode))+' · من '+esc(a)+' إلى '+esc(b)+'</div>'+head+cards+style+'<div class="eswrap"><table class="es"><thead><tr><th>التاريخ</th><th>اليوم</th><th>دخول</th><th>خروج</th><th>ساعات بعد 5</th><th>محسوب</th><th>السبب</th></tr></thead><tbody>'+(rows||'<tr><td colspan="7">لا توجد أيام في الفترة</td></tr>')+'</tbody></table></div></div>';
  var q=document.getElementById('esQ'),res=document.getElementById('esRes');
  if(q&&res){
    var norm=function(s){return String(s==null?'':s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/[\u0660-\u0669]/g,function(d){return String(d.charCodeAt(0)-1632)}).replace(/[\u06F0-\u06F9]/g,function(d){return String(d.charCodeAt(0)-1776)}).replace(/\s+/g,' ').trim()};
    var fill=function(){
      var t=norm(q.value);
      var hit=list.filter(function(x){if(!t)return true;return norm(x.code).indexOf(t)>=0||norm(x.name).indexOf(t)>=0||norm(x.iqama).indexOf(t)>=0});
      if(!hit.length){res.innerHTML='<div style="padding:10px 12px;color:#a11;font-size:12.5px">لا توجد نتائج — استخدم كوداً أو اسماً أو رقم إقامة آخر</div>'}
      else{res.innerHTML=hit.slice(0,50).map(function(x){return '<div class="esrow" data-code="'+esc(String(x.code))+'" style="padding:7px 12px;border-bottom:1px solid #eef2f6;cursor:pointer;font-size:12.5px"><b style="color:#0B3A66;display:inline-block;min-width:40px">'+esc(String(x.code))+'</b>'+esc(String(x.name||''))+(x.iqama?'<span style="color:#6b7b8c;font-size:11px"> · إقامة '+esc(String(x.iqama))+'</span>':'')+'</div>'}).join('')}
      res.style.display='block';
    };
    q.onfocus=fill;q.oninput=fill;
    q.onkeydown=function(ev){if(ev.key==='Enter'){var f=res.querySelector('.esrow');if(f){f.click();ev.preventDefault()}}else if(ev.key==='Escape'){res.style.display='none'}};
    res.onclick=function(ev){var r=ev.target.closest?ev.target.closest('.esrow'):null;if(!r)return;S.esCode=r.getAttribute('data-code');S.esQ='';res.style.display='none';empSheetRender()};
  }
  var sf=document.getElementById('esFrom');if(sf)sf.onchange=function(){S.esFrom=sf.value||a;empSheetRender()};
  var st=document.getElementById('esTo');if(st)st.onchange=function(){S.esTo=st.value||b;empSheetRender()};
  var sg=document.getElementById('esGo');if(sg)sg.onclick=function(){empSheetRender()};
  var sp=document.getElementById('esPrint');if(sp)sp.onclick=function(){try{empSheetPrint()}catch(e){}};
}
function empSheetPrint(){
  var M=empSheetCalc(S.esCode,S.esFrom,S.esTo);if(!M)return;
  var e=M.e||{};
  var logo='';try{var lg=document.querySelector('#brandLogos img.on')||document.querySelector('#brandLogos img[data-co="sa"]')||document.querySelector('.logo');logo=lg?lg.src:''}catch(x){}
  var now=new Date();function p2(n){return ('0'+n).slice(-2)}
  var dt=p2(now.getDate())+'/'+p2(now.getMonth()+1)+'/'+now.getFullYear()+' '+p2(now.getHours())+':'+p2(now.getMinutes());
  var rows=M.rows.map(function(r){var wdn=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'][r.wd];
    var cls=(!r.ok&&r.key!=='future')?' class="off"':'';
    return '<tr'+cls+'><td>'+esc(r.d)+'</td><td>'+wdn+'</td><td>'+(r.i!=null?stMinTxt(r.i):'—')+'</td><td>'+(r.o!=null?stMinTxt(r.o):'—')+'</td><td>'+(r.ot>0?hrs(r.ot):'0:00')+'</td><td>'+(r.ok?'✔':'—')+'</td><td class="why">'+esc(r.why||'—')+'</td></tr>'}).join('');
  var css='@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:12.5px Tahoma,Arial,sans-serif;color:#0f1c2b;margin:0;direction:rtl}'
   +'.hd{background:#043E6D;color:#fff;padding:12px 14px;border-radius:6px 6px 0 0}.hd .co{font-size:15px;font-weight:800;letter-spacing:.6px}'
   +'.hd .ttl{font-size:18px;font-weight:800;margin-top:4px}.hd .meta{font-size:11.5px;opacity:.93;margin-top:5px}'
   +'.rule{height:3px;background:#D71F27}'
   +'.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}'
   +'.chips div{border:1px solid #dbe4ec;border-radius:6px;padding:4px 9px;font-size:10.5px;color:#566478}.chips b{color:#0b2136;font-size:11.5px;margin-inline-start:4px}'
   +'table{width:100%;border-collapse:collapse;margin-top:10px;font-variant-numeric:tabular-nums}'
   +'thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}'
   +'th{background:#043E6D;color:#fff;font-size:10.5px;padding:6px 5px;text-align:center;border-bottom:2px solid #D71F27}'
   +'td{padding:3.2px 5px;border-bottom:1px solid #E3E9F0;text-align:center;font-size:10.5px}'
   +'tr.off td{background:#fdecec}td.why{text-align:right;color:#566478}'
   +'.ft{margin-top:10px;font-size:10.5px;color:#566478}';
  var html='<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>كشف الموظف — '+esc(String(e.name||''))+'</title><style>'+css+'</style></head><body>'
   +'<div class="hd"><div style="display:flex;align-items:center;gap:14px">'+(logo?'<img src="'+logo+'" alt="ICON" style="height:52px;width:auto;background:#fff;border-radius:6px;padding:4px 7px;flex:0 0 auto">':'')+'<div style="flex:1"><div class="co">ICON KSA</div><div class="ttl">كشف الموظف — يوم بيوم</div></div></div>'
   +'<div class="meta">'+esc(String(e.name||''))+' &nbsp;·&nbsp; كود '+esc(String(S.esCode))+(e.dept?' &nbsp;·&nbsp; '+esc(String(e.dept)):'')+(e.nat?' &nbsp;·&nbsp; '+esc(String(e.nat)):'')+' &nbsp;·&nbsp; من '+esc(String(S.esFrom))+' إلى '+esc(String(S.esTo))+' &nbsp;·&nbsp; تاريخ الطباعة: '+dt+'</div></div><div class="rule"></div>'
   +'<div class="chips"><div>أيام الحضور<b>'+M.present+'</b></div><div>أيام الغياب<b>'+M.absent+'</b></div><div>جُمع (راحة)<b>'+M.wk+'</b></div><div>إجمالي الإضافي<b>'+hrs(M.tot)+'</b></div><div>المبلغ<b>'+money(M.amt)+'</b></div></div>'
   +'<table style="margin-top:8px"><thead><tr><th style="width:88px">التاريخ</th><th style="width:66px">اليوم</th><th style="width:64px">دخول</th><th style="width:64px">خروج</th><th style="width:84px">ساعات بعد 5</th><th style="width:58px">محسوب</th><th>السبب</th></tr></thead><tbody>'+rows+'</tbody></table>'
   +((typeof __ksaSigLine==='function')?__ksaSigLine():'')
   +'</body></html>';
  var w=window.open('','_blank');if(!w)return;
  w.document.write(html);w.document.close();w.focus();setTimeout(function(){try{w.print()}catch(x){}},500);
}
try{$('#tabs').addEventListener('click',function(e){var b=e.target.closest('button[data-tab]');if(b&&b.dataset.tab==='empsheet'){try{empSheetRender()}catch(x){}}});}catch(e){}
try{var __stEs=setTab;setTab=function(t){__stEs.apply(null,arguments);
  try{window.__xPay=(t==='pay')}catch(x){}
  if(t==='empsheet'){try{empSheetRender()}catch(x){}}
  if(t==='ot'){try{stOtRender()}catch(x){}}
  if(t==='pay'){try{document.querySelectorAll('.panel').forEach(function(p){p.hidden=(p.id!=='p-paydash')});if(typeof renderPay==='function')renderPay()}catch(x){}}
};}catch(e){}
/* شريط التابات الفرعية بقى بره #tabs — لازم يستقبل الكليك بنفسه */
try{var __sbEl=document.getElementById('subTabs');if(__sbEl&&!__sbEl.__bound){__sbEl.__bound=1;__sbEl.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('button[data-tab]'):null;if(!b)return;e.preventDefault();var t=b.getAttribute('data-tab');try{setTab(t)}catch(x){}try{location.hash=t}catch(x){}});}}catch(e){}
function ottag(punchMin,manH){var t=(punchMin>0&&manH>0)?'بصمات + يدوي':(manH>0?'يدوي':(punchMin>0?'بصمات':'—'));var cl=t==='يدوي'?'man':(t==='بصمات + يدوي'?'both':(t==='بصمات'?'pu':'none'));return '<span class="ottag '+cl+'">'+esc(t)+'</span>'}
function stOtRender(){
  var box=$('#exStOt');if(!box||(S.tab!=='exec'&&S.tab!=='ot'))return;
  try{empSheetRender()}catch(_e){}
  var M=stOtModel(),c=M.c;
  var _bl=stOtBanList(),_btxt=_bl.map(function(cd){var _e=activeEmps().filter(function(x){return String(x.code)===String(cd)})[0];return String(cd)+(_e?(' — '+_e.name):'')}).join(' \u00b7 ');
  var stAmt=function(r){return Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))},totAmt=M.rows.reduce(function(a,r){return a+stAmt(r)},0);var _manTot=M.rows.reduce(function(a,r){return a+otManGet(M,r.e.code)*60},0);
  var head='<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0;font-size:17px">'+esc(L2('تقرير الإضافي — المعينين','Overtime report — appointed staff'))+'</h2>'+(COID==='sa'?'<div class="muted" style="font-size:12.5px;margin-top:3px" id="exStOtCyc">'+esc((M.mode==='r'?'الفترة: ':'الدورة: ')+M.label+(M.mode==='r'?' · من تاريخ لتاريخ':' · آخر دورة كاملة افتراضيًا'))+'</div>':'')
      +(COID==='sa'&&M.excl?'<div style="font-size:12px;margin-top:4px;color:#8a5a00;background:#fff7e6;border:1px solid #ffe1a8;border-radius:8px;padding:5px 9px;display:inline-block" id="exStOtExcl">'+esc('مستثنون بالقاعدة (غير مشمولين في التقرير): '+M.excl+' — فرع الرياض '+M.exclRyd+' · سعودي '+M.exclSau)+'</div>':'')
    +(COID==='sa'?'<button class="btn sm" id="exStOtBanE" title="إدارة قائمة المستثنين" style="font-size:12px">إدارة المستثنين</button>':'')+'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label class="muted" style="font-size:12.5px">'+(COID==='sa'?esc(L2('بعد 17:00 (آخر الشيفت)','After 17:00 (shift end)')):esc(L2('بعد','after'))+' '+esc(c.ot))+'</label>'
    +(M.mode==='d'
      ?'<input type="date" id="exStOtDay" value="'+esc(M.date)+'" style="max-width:150px">'
      :'<input type="month" id="exStOtMon" value="'+esc(M.ym)+'" style="max-width:150px">')
    +(COID==='sa'?'<span class="muted" style="font-size:12px">من</span><input type="date" id="exStOtFrom" value="'+esc(S.stOtFrom||'')+'" style="max-width:140px"><span class="muted" style="font-size:12px">إلى</span><input type="date" id="exStOtTo" value="'+esc(S.stOtTo||'')+'" style="max-width:140px">':'')
    +'<button class="btn sm" id="exStOtM">'+esc(M.mode==='m'?L2('عرض يومي','Daily view'):L2('عرض الشهر','Month view'))+'</button>'
    +'<button class="btn sm primary" id="exStOtAp">'+esc(L2('طباعة كشف الاعتماد','Print approval sheet'))+'</button>'+'<button class="btn sm" id="exStOtP">'+esc(L2('طباعة','Print'))+'</button>'
    +'<button class="btn sm" id="exStOtX">'+esc(L2('Excel','Excel'))+'</button></div></div>';
  if(!c.on){box.innerHTML='<div class="card" style="margin-top:12px">'+head+'<p class="muted" style="margin:0">'+esc(L2('حساب الإضافي للمعينين متوقف من الإعدادات.','Overtime for appointed staff is switched off in settings.'))+'</p></div>';stOtBind();return}
  var body='<div class="ctl-grid" style="margin-bottom:10px">'
    +stTile(L2(COID==='sa'?'معينين في الشيت':'عدد المعينين',COID==='sa'?'Staff in the sheet':'Appointed staff'),M.rows.length,'')
    +stTile(L2('إجمالي ساعات الإضافي','Total overtime hours'),hrs(M.tot+M.rows.reduce(function(a,r){return a+otManGet(M,r.e.code)*60},0)),'')
    +stTile(L2('متوسط الساعات للفرد','Average per person'),M.rows.length?hrs(Math.round(M.tot/M.rows.length)):'—','')
    +stTile(L2('إجمالي المبلغ','Total amount'),money(totAmt)+' <small>'+CURLBL+'</small>','')
    +'</div>';
  if(M.mode==='m'||M.mode==='r'){var _sec=function(e){var v=String((e&&(e.dept||e.sector))||'').trim();return v?v:'بدون إدارة'};var _amt=function(r){return Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))};var _tp=M.rows.reduce(function(a,r){return a+(r.pres||0)},0);body+='<style>#exStOt .otwrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:10px;box-shadow:0 1px 3px rgba(4,62,109,.10)}#exStOt table.ott{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;background:#fff;min-width:680px}#exStOt table.ott thead th{background:#043E6D;color:#fff;font-size:12px;font-weight:800;padding:10px 8px;text-align:center;border-bottom:3px solid #D71F27;white-space:nowrap}#exStOt table.ott td{padding:9px 8px;border-bottom:1px solid #E3E9F0;text-align:center;font-size:12.5px}#exStOt table.ott td.nm{text-align:right;font-weight:700;color:#0f1c2b}#exStOt table.ott td.n{font-variant-numeric:tabular-nums;white-space:nowrap}#exStOt table.ott tbody tr:nth-child(even) td{background:#F6F9FC}#exStOt table.ott tbody tr:hover td{background:#EAF2FA}#exStOt table.ott tfoot td{background:#E8EFF6;font-weight:800;font-size:13px;border-top:2px solid #043E6D;border-bottom:none;padding:11px 8px}#exStOt .zchip{background:#FDECEC;color:#D71F27;border:1px solid #F3C6C6;border-radius:20px;padding:1px 9px;font-size:11px;font-weight:800}#exStOt .ottag{display:inline-block;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:20px;white-space:nowrap}#exStOt .ottag.man{background:#FFF2D6;color:#8a5a00;border:1px solid #F0B441}#exStOt .ottag.pu{background:#E8F5EE;color:#136b41;border:1px solid #B9E2CB}#exStOt .ottag.both{background:#EEF1FF;color:#3B3F9E;border:1px solid #C9CDF5}#exStOt .ottag.none{background:#F3F4F6;color:#6B7280;border:1px solid #E2E4E8}</style><div class="otwrap"><table id="exStOtTbl" class="ott"><thead><tr><th style="width:56px">'+esc(L2('كود','Code'))+'</th><th>'+esc(L2('اسم الموظف','Employee'))+'</th><th style="width:130px">'+esc(L2('قطاع / إدارة','Sector / Dept.'))+'</th><th style="width:96px">'+esc(L2('الجنسية','Nationality'))+'</th><th style="width:92px">'+esc(L2('أيام الحضور','Days present'))+'</th><th style="width:104px">'+esc(L2('ساعات الإضافي','Overtime hours'))+'</th><th style="width:92px">'+esc(L2('ساعات يدوية','Manual hours'))+'</th><th style="width:92px">'+esc(L2('الإجمالي (س)','Total hours'))+'</th><th style="width:110px">'+esc(L2('القيمة (ريال)','Amount (SAR)'))+'</th><th style="width:88px">'+esc(L2('المصدر','Source'))+'</th></tr></thead><tbody>'+(M.rows.length?M.rows.map(function(r){return '<tr><td>'+esc(r.e.code)+'</td><td class="nm">'+esc(r.e.name)+'</td><td>'+esc(_sec(r.e))+'</td><td>'+esc(r.e.nat||'')+'</td><td class="n">'+(r.pres!=null?r.pres:'')+'</td><td class="n">'+(r.m>0?hrs(r.m):'<span class="zchip">'+esc(L2('صفر','Zero'))+'</span>')+'</td><td class="n"><input class="otman" type="number" min="0" step="0.5" inputmode="decimal" data-code="'+esc(r.e.code)+'" value="'+(otManGet(M,r.e.code)||'')+'" style="width:66px;padding:3px 5px;border:1.5px solid #F0B441;border-radius:7px;text-align:center;font-family:inherit;font-size:12px"></td><td class="n"><b>'+hrs(r.m+otManGet(M,r.e.code)*60)+'</b></td><td class="n">'+money(_amt(r))+'</td><td>'+ottag(r.m,otManGet(M,r.e.code))+'</td></tr>'}).join(''):'<tr><td colspan="7" class="empty">'+esc(L2('لا يوجد إضافي في هذه الدورة.','No overtime in this cycle.'))+'</td></tr>')+'</tbody><tfoot><tr><td colspan="4">'+esc(L2('الإجمالي','Total'))+' ('+M.rows.length+' '+esc(L2('معين','staff'))+')</td><td class="n">'+_tp+'</td><td class="n">'+hrs(M.tot)+'</td><td class="n">'+hrs(_manTot)+'</td><td class="n">'+hrs(M.tot+_manTot)+'</td><td class="n">'+money(totAmt)+'</td><td></td></tr></tfoot></table></div>';}else{
    body+='<div class="tablebox"><table id="exStOtTbl"><thead><tr><th>'+esc(L2('الاسم','Name'))+'</th><th>'+esc(L2('الكود','Code'))+'</th><th>'+esc(L2('الجنسية','Nationality'))+'</th><th>'+esc(L2('آخر بصمة انصراف','Last check-out'))+'</th><th>'+esc(L2('ساعات الإضافي','Overtime hours'))+'</th><th>'+esc(L2('المبلغ (ريال)','Amount (SAR)'))+'</th></tr></thead><tbody>'
      +(M.rows.length?M.rows.map(function(r){return '<tr><td>'+esc(r.e.name)+'</td><td>'+esc(r.e.code)+'</td><td>'+esc(r.e.nat||'')+'</td><td>'+stMinTxt(r.out)+'</td><td>'+hrs(r.m)+'</td><td>'+money(stAmt(r))+'</td></tr>'}).join(''):'<tr><td colspan="6" class="empty">'+esc(L2('لا يوجد إضافي في هذا اليوم.','No overtime on this day.'))+'</td></tr>')
      +'</tbody><tfoot><tr><th colspan="4">'+esc(L2('الإجمالي','Total'))+'</th><th>'+hrs(M.tot)+'</th><th>'+money(totAmt)+'</th></tr></tfoot></table></div>';
  }
  box.innerHTML=stOtApproveHtml()+'<div class="card" style="margin-top:12px">'+head+body+'</div>';
  stOtBind();
}
function stOtBind(){
  var m=$('#exStOtMon');if(m)m.onchange=function(){S.stOtDate=(m.value||'')+'-01';S.stOtMonth=true;S.stOtFrom='';S.stOtTo='';stOtRender()};  var f=$('#exStOtFrom');if(f)f.onchange=function(){S.stOtFrom=f.value||'';if(S.stOtFrom&&!S.stOtTo)S.stOtTo=stOtLastDay();S.stOtMonth=false;stOtRender()};  var t2=$('#exStOtTo');if(t2)t2.onchange=function(){S.stOtTo=t2.value||'';if(S.stOtTo&&!S.stOtFrom){var _cd=stOtCycleDays(String(S.stOtTo).slice(0,7));S.stOtFrom=_cd.length?_cd[0]:stOtLastDay()}S.stOtMonth=false;stOtRender()};
  var d=$('#exStOtDay');if(d)d.onchange=function(){S.stOtDate=d.value||stOtLastDay();S.stOtMonth=false;stOtRender()};
  var b=$('#exStOtM');if(b)b.onclick=function(){S.stOtFrom='';S.stOtTo='';S.stOtMonth=!S.stOtMonth;stOtRender()};
  var be=$('#exStOtBanE');if(be)be.onclick=function(){var cur=stOtBanList().join(',');var v=window.prompt('\u0623\u0643\u0648\u0627\u062f \u0627\u0644\u0645\u0633\u062a\u062b\u0646\u064a\u0646 \u0645\u0646 \u062a\u0642\u0631\u064a\u0631 \u0627\u0644\u0625\u0636\u0627\u0641\u064a (\u0628\u0641\u0627\u0635\u0644\u0629)',cur);if(v==null)return;stOtBanSave(v.split(/[,\s]+/).filter(function(x){return x}));stOtRender()};
  var p=$('#exStOtP');if(p)p.onclick=function(){try{stOtPrint()}catch(e){}};
  var ap=$('#exStOtAp');if(ap)ap.onclick=function(){try{stOtPrintApproval()}catch(e){console.error(e)}};
  try{var _mi=document.querySelectorAll('#exStOt input.otman');for(var _k=0;_k<_mi.length;_k++){(function(inp){inp.onchange=function(){var _M=stOtModel();otManSave(_M,inp.getAttribute('data-code'),inp.value);stOtRender()}})(_mi[_k])}}catch(e){}
  var x=$('#exStOtX');if(x)x.onclick=function(){try{stOtXls()}catch(e){}};
}
function stOtTableHtml(){
  var t=$('#exStOtTbl');if(!t)return '';
  return '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font:13px Arial;direction:rtl;width:100%"><thead>'+t.tHead.innerHTML+'</thead><tbody>'+t.tBodies[0].innerHTML+'</tbody><tfoot>'+t.tFoot.innerHTML+'</tfoot></table>';
}

function __ksaSigLine(){try{if(typeof COID!=='undefined'&&COID!=='sa')return '';var d=new Date();function p2(n){return ('0'+n).slice(-2)}var dt=p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear();return '<style>@font-face{font-family:GVibes;src:url(\'https://safty-meals-33322.github.io/icon-attendance/fonts/AlexBrush-Regular.ttf\') format(\'truetype\')}</style>'+'<div style="margin-top:16px;border:1px solid #e3e8ee;padding:14px 18px;position:relative;direction:ltr;text-align:left;font-family:Arial,Helvetica,sans-serif;background:#fff;page-break-inside:avoid;break-inside:avoid">'+'<div style="position:absolute;left:0;top:12px;bottom:12px;width:4px;background:#D71F27"></div>'+'<div style="display:flex;justify-content:space-between;align-items:flex-start"><div style="padding-left:14px">'+'<div style="font-size:16px;font-weight:700;color:#0B3A66">Ahmed Alsafty</div>'+'<div style="font-size:11px;color:#6b7b8c;margin-top:3px">HRBP</div>'+'<div style="font-size:11.5px;font-weight:700;color:#0B3A66;margin-top:4px">ICON Egypt &amp; Tatweer Saudi</div>'+'</div><div style="font-family:GVibes;font-size:40px;color:#111;line-height:1;padding-top:2px">A.Safty</div></div>'+'<div style="height:1px;background:#d9e0e8;margin:10px 0 8px 14px"></div>'+'<div style="font-size:10.5px;color:#0B3A66;margin:3px 0 0 14px"><span style="color:#D71F27;font-weight:700;display:inline-block;width:14px">E</span> Ahmed.safty@iconegypt.com</div>'+'<div style="font-size:10.5px;color:#0B3A66;margin:2px 0 0 14px"><span style="color:#D71F27;font-weight:700;display:inline-block;width:14px">M</span> 0537372669 <span style="color:#6b7b8c">(Saudi)</span></div>'+'<div style="font-size:10.5px;color:#0B3A66;margin:2px 0 0 14px"><span style="color:#D71F27;font-weight:700;display:inline-block;width:14px">M</span> +20 115 780 0333 <span style="color:#6b7b8c">(Egypt)</span></div>'+'<div style="font-size:9.5px;color:#6b7b8c;margin:8px 0 0 14px">Date: '+dt+'</div>'+'</div>'}catch(e){return ''}};
function stOtPrintSa(){
  var M=stOtModel(),tot=M.tot,now=new Date();
  var logo='';try{var lg=document.querySelector('#brandLogos img.on')||document.querySelector('#brandLogos img[data-co="sa"]')||document.querySelector('.logo');logo=lg?lg.src:''}catch(e){}
  function pad(n){return ('0'+n).slice(-2)}
  var dt=pad(now.getDate())+'/'+pad(now.getMonth()+1)+'/'+now.getFullYear()+' '+pad(now.getHours())+':'+pad(now.getMinutes());
  function sec(e){var v=String((e&&(e.dept||e.sector))||'').trim();return v?v:'بدون إدارة'}
  function amt(r){return Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))}
  var totAmt=M.rows.reduce(function(a,r){return a+amt(r)},0);
  var _manT=M.rows.reduce(function(a,r){return a+otManGet(M,r.e.code)*60},0);
  var totPres=M.rows.reduce(function(a,r){return a+(r.pres||0)},0);
  var zN=(M.zeros||0);
  var rowsHtml=M.rows.map(function(r,i){var _mh=otManGet(M,r.e.code);return '<tr class="'+(i%2?'alt':'')+'"><td class="c">'+esc(r.e.code)+'</td><td class="nm">'+esc(r.e.name)+'</td><td>'+esc(sec(r.e))+'</td><td>'+esc(r.e.nat||'')+'</td><td class="n">'+(r.pres!=null?r.pres:'')+'</td><td class="n">'+(r.m>0?hrs(r.m):'<span class="z">صفر</span>')+'</td><td class="n">'+(_mh?_mh:'—')+'</td><td class="n">'+hrs(r.m+_mh*60)+'</td><td class="n">'+money(amt(r))+'</td></tr>'}).join('');
  var css='@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:12.5px Tahoma,Arial,sans-serif;color:#0f1c2b;margin:0;direction:rtl}'
   +'.hd{background:#043E6D;color:#fff;padding:12px 14px;border-radius:6px 6px 0 0}.hd .co{font-size:15px;font-weight:800;letter-spacing:.6px}'
   +'.hd .ttl{font-size:18px;font-weight:800;margin-top:4px}.hd .meta{font-size:11.5px;opacity:.93;margin-top:5px}'
   +'.rule{height:3px;background:#D71F27}'
   +'table{width:100%;border-collapse:collapse;margin-top:10px;font-variant-numeric:tabular-nums}'
   +'thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}'
   +'th{background:#043E6D;color:#fff;font-size:11.5px;padding:8px 6px;text-align:center;border-bottom:2px solid #D71F27}'
   +'td{padding:6px;border-bottom:1px solid #E3E9F0;text-align:center;font-size:11.5px}'
   +'td.nm{text-align:right;font-weight:600}td.n{font-variant-numeric:tabular-nums;white-space:nowrap}'
   +'tbody tr.alt td{background:#F6F9FC}.z{color:#D71F27;font-weight:800;font-size:10.5px}'
   +'tfoot td{background:#E8EFF6;font-weight:800;border-top:2px solid #043E6D;border-bottom:none;font-size:12px}'
   +'.ft{margin-top:10px;font-size:10.5px;color:#566478}';
  var html='<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تقرير الإضافي — المعينين</title><style>'+css+'</style></head><body>'
   +'<div class="hd"><div style="display:flex;align-items:center;gap:14px">'+(logo?'<img src="'+logo+'" alt="ICON" style="height:52px;width:auto;background:#fff;border-radius:6px;padding:4px 7px;flex:0 0 auto">':'')+'<div style="flex:1"><div class="co">ICON KSA</div><div class="ttl">تقرير الإضافي — المعينين</div></div></div>'
   +'<div class="meta">الدورة: '+esc(M.label)+' &nbsp;·&nbsp; تاريخ الطباعة: '+dt+' &nbsp;·&nbsp; الإضافي بعد 17:00 (آخر الشيفت)</div></div><div class="rule"></div>'
   +'<table><thead><tr><th style="width:52px">كود</th><th>اسم الموظف</th><th style="width:112px">قطاع / إدارة</th><th style="width:84px">الجنسية</th><th style="width:76px">أيام الحضور</th><th style="width:86px">ساعات الإضافي</th><th style="width:70px">ساعات يدوية</th><th style="width:70px">الإجمالي (س)</th><th style="width:92px">القيمة (ريال)</th></tr></thead><tbody>'+rowsHtml+'</tbody>'
   +'<tfoot><tr><td colspan="4">الإجمالي ('+M.rows.length+' معين)</td><td class="n">'+totPres+'</td><td class="n">'+hrs(tot)+'</td><td class="n">'+hrs(_manT)+'</td><td class="n">'+hrs(tot+_manT)+'</td><td class="n">'+money(totAmt)+'</td></tr></tfoot></table>'
   +((M.excl)?'<div class="ft">مستثنى بالقاعدة (فرع الرياض '+M.exclRyd+' · سعودي '+M.exclSau+'): '+M.excl+' موظف — غير مشمولين في التقرير</div>':'')+'<div class="ft">سعر الساعة: 10 ريال للمصري، 5 لغير المصري، 8 لأكواد 11 و17 و24 &nbsp;·&nbsp; الإضافي بعد 17:00 &nbsp;·&nbsp; الساعات اليدوية معلّمة «يدوي» في الشيت</div>'
   +((typeof __ksaSigLine==='function')?__ksaSigLine():'')
   +'</body></html>';
  var w=window.open('','_blank');
  if(!w){toast('المتصفح منع فتح نافذة الطباعة');return}
  w.document.write(html);w.document.close();w.focus();setTimeout(function(){try{w.print()}catch(e){}},500);
}
function stOtPrint(){
  if(COID==='sa'){try{return stOtPrintSa()}catch(e){}}
  var M=stOtModel();
  var title=L2('\u062a\u0642\u0631\u064a\u0631 \u0627\u0644\u0625\u0636\u0627\u0641\u064a \u2014 \u0627\u0644\u0645\u0639\u064a\u0646\u064a\u0646','Overtime report \u2014 appointed staff');
  var sub=(COID==='sa'&&M.label?('\u0627\u0644\u062f\u0648\u0631\u0629 '+M.label):(M.mode==='m'?M.ym:M.date))+' \u00b7 '+(COID==='sa'?L2('\u0627\u0644\u0625\u0636\u0627\u0641\u064a \u0628\u0639\u062f 10 \u0633\u0627\u0639\u0627\u062a \u0639\u0645\u0644 \u0641\u0639\u0644\u064a\u0629','Overtime after 10 hours actually worked'):(L2('\u0627\u0644\u0625\u0636\u0627\u0641\u064a \u064a\u0628\u062f\u0623 \u0628\u0639\u062f ','overtime starts after ')+M.c.ot));
  var w=window.open('','_blank');
  if(!w){toast(L2('\u0627\u0644\u0645\u062a\u0635\u0641\u062d \u0645\u0646\u0639 \u0641\u062a\u062d \u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u0637\u0628\u0627\u0639\u0629','The browser blocked the print window'));return}
  w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>'+title+'</title></head><body><h2 style="font:16px Arial">'+title+'</h2><p style="font:12px Arial;color:#555">'+sub+'</p>'+stOtTableHtml()+((typeof __ksaSigLine==='function')?__ksaSigLine():'')+'</body></html>');
  w.document.close();w.focus();setTimeout(function(){try{w.print()}catch(e){}},400);
}
function stOtXls(){
  var M=stOtModel();
  var _H=[L2('\u0627\u0644\u0627\u0633\u0645','Name'),L2('\u0627\u0644\u0643\u0648\u062f','Code')];if(COID==='sa')_H.push(L2('\u0631\u0642\u0645 \u0627\u0644\u0625\u0642\u0627\u0645\u0629','Iqama No.'));_H=_H.concat([L2('\u0627\u0644\u062c\u0646\u0633\u064a\u0629','Nationality'),L2('\u0633\u0627\u0639\u0627\u062a \u0627\u0644\u0625\u0636\u0627\u0641\u064a','Overtime hours'),L2('\u0633\u0627\u0639\u0627\u062a \u0628\u0627\u0644\u062f\u0642\u0627\u0626\u0642','Overtime minutes'),L2('\u0633\u0627\u0639\u0627\u062a \u064a\u062f\u0648\u064a\u0629','Manual hours'),L2('\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a (\u0633)','Total hours'),L2('\u0633\u0639\u0631 \u0627\u0644\u0633\u0627\u0639\u0629','Rate'),L2('\u0627\u0644\u0645\u0628\u0644\u063a (\u0631\u064a\u0627\u0644)','Amount (SAR)'),L2('\u0645\u0644\u0627\u062d\u0638\u0629','Note')]);var rows=[_H];
  var _a=function(r){return Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))},_t=0,_tm=0;
  M.rows.forEach(function(r){var v=_a(r);_t+=v;var _r=[r.e.name,String(r.e.code)];if(COID==='sa')_r.push(String(r.e.iqama||''));_r=_r.concat([r.e.nat||'',hrs(r.m),r.m,otManGet(M,r.e.code),hrs(r.m+otManGet(M,r.e.code)*60),stRate(r.e),v,(otManGet(M,r.e.code)>0?'يدوي':(r.m>0?'بصمات':(r.pres!=null&&r.pres>0?'صفر — لا يوجد يوم بعد 17:00':'صفر — لا توجد بصمات في الدورة')))]);_tm+=otManGet(M,r.e.code)*60;rows.push(_r)});
  var _T=[L2('\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a','Total'),''];if(COID==='sa')_T.push('');_T=_T.concat(['',hrs(M.tot),M.tot,hrs(_tm),hrs(M.tot+_tm),'','',_t,'']);rows.push(_T);
  var nm='appointed-overtime-'+(M.mode==='m'?M.ym:(M.mode==='r'?((S.stOtFrom||'')+'_'+(S.stOtTo||'')):M.date))+'.csv';
  try{saveFile(nm,toCsv(rows))}catch(e){}
}
function exRefresh(){renderExec();try{stOtRender()}catch(e){}if(LANG==='en')walk($('#p-exec'))}
const exTip=$('#exTip');
$('#p-exec').addEventListener('mouseover',e=>{const t=e.target.closest('[data-tip]');if(!t){exTip.hidden=true;return}exTip.textContent=t.getAttribute('data-tip');exTip.hidden=false});
$('#p-exec').addEventListener('mousemove',e=>{if(exTip.hidden)return;const w=exTip.offsetWidth,x=Math.min(e.clientX+14,window.innerWidth-w-8);exTip.style.left=Math.max(4,x)+'px';exTip.style.top=(e.clientY+16)+'px'});
$('#p-exec').addEventListener('mouseleave',()=>{exTip.hidden=true});
$('#p-exec').addEventListener('click',e=>{
  const t=e.target,k=t.closest('[data-exk]'),j=t.closest('[data-exj]'),p=t.closest('[data-exp]'),s=t.closest('[data-exs]'),so=t.closest('[data-exps]'),kd=t.closest('[data-exkind]');
  const ah=t.closest('.ex-acc-h');
  if(ah&&!t.closest('button,a,input,select')){exAccToggle(ah.parentElement.dataset.acckey||'');return}
  if(kd){EX.kind=kd.dataset.exkind;EX.drill=''}
  else if(k){if(EX.kpi===k.dataset.exk&&exAccOpen()==='kpi')exAccSet('');else{EX.kpi=k.dataset.exk;exAccSet('kpi')}}
  else if(t.closest('[data-exjk]')){EX.jk=t.closest('[data-exjk]').dataset.exjk;EX.drill=''}
  else if(j){EX.drill=EX.drill===j.dataset.exj?'':j.dataset.exj;renderExec();if(EX.drill){const b=$('#exDrillBox');if(b&&b.scrollIntoView)b.scrollIntoView({behavior:'smooth',block:'start'})}return}
  else if(p)EX.proj=EX.proj===p.dataset.exp?'':p.dataset.exp;
  else if(s)EX.shift=EX.shift===s.dataset.exs?'':s.dataset.exs;
  else if(so){const q=so.dataset.exps;if(EX.ps===q)EX.pd=-EX.pd;else{EX.ps=q;EX.pd=q==='k'?1:-1}}
  else if(t.closest('[data-exclose]'))EX.drill='';
  else if(t.closest('#exReset')){const m=EX.m;EX.dept=EX.job=EX.proj=EX.shift=EX.pay='';EX.kind='all';EX.drill='';EX.jk='';exSetMonth(m)}
  else if(t.closest('#exPdf')){exPdf();return}
  else if(t.closest('#exXls')){exXlsx();return}
  else return;
  exRefresh();
});
$('#p-exec').addEventListener('keydown',e=>{
  const ah=e.target.closest&&e.target.closest('.ex-acc-h');
  if(ah&&(e.key==='Enter'||e.key===' ')){e.preventDefault();exAccToggle(ah.parentElement.dataset.acckey||'');return}
  if(e.key==='Enter'&&e.target.matches('tr[data-exj]'))e.target.click();
});
$('#p-exec').addEventListener('change',e=>{
  const t=e.target,id=t.id;
  if(t.dataset&&t.dataset.explan!==undefined){
    if(!needDb()){exRefresh();return}
    const jobs=Object.assign({},(S.plan&&S.plan.jobs)||{}),v=t.value===''?null:Math.max(0,Math.round(+t.value||0));
    if(v==null||v===0)delete jobs[t.dataset.explan];else jobs[t.dataset.explan]=v;
    S.plan=Object.assign({},S.plan,{jobs:jobs});exRefresh();safe(()=>DB.doc('settings/plan').set(S.plan));return;
  }
  if(id==='exM'&&t.value)exSetMonth(t.value);
  else if(id==='exF'||id==='exT'){if(id==='exF'&&t.value)EX.from=t.value;if(id==='exT'&&t.value)EX.to=t.value;if(EX.from>EX.to){const x=EX.from;EX.from=EX.to;EX.to=x}EX.m=EX.from.slice(0,7)}
  else if(id==='exD')EX.dept=t.value;else if(id==='exJ'){EX.job=t.value;EX.drill=''}else if(id==='exP')EX.proj=t.value;else if(id==='exS')EX.shift=t.value;else if(id==='exY')EX.pay=t.value;else if(id==='exC')EX.cmp=t.value;else return;
  exRefresh();
});
/* ---------- executive Excel export ---------- */
async function exXlsx(){
  if(!window.XLSX){toast(L2('تعذر تحميل مكتبة Excel، تأكد من الاتصال بالإنترنت','Could not load the Excel library, check your connection'));return}
  const C=exCtx(),A=C.A,P=C.P,X=XLSX,wb=X.utils.book_new(),sr=exSar(),r2=v=>Math.round((v||0)*100)/100,h2=m=>r2((m||0)/60);
  const add=(name,aoa,w)=>{const ws=X.utils.aoa_to_sheet(aoa.map(function(r){return r.map(xlLbl)}));ws['!cols']=(w||[]).map(x=>({wch:x}));X.utils.book_append_sheet(wb,ws,name)};
  const fl=[[L2('الفئة','Category'),EX.kind==='ext'?'العمالة الخارجية':EX.kind==='staff'?'المعينون':'الكل'],[L2('القسم','Department'),EX.dept],[L2('الوظيفة / المهنة','Job / Profession'),EX.job],[L2('المشروع','Project'),EX.proj],[L2('الوردية','Shift'),EX.shift?exShL(EX.shift):''],[L2('نظام الحساب','Calculation system'),EX.pay?exPayL(EX.pay==='none'?'':EX.pay):'']].filter(x=>x[1]).map(x=>[x[0],exLbl(x[1])]);
  add(L2('الملخص','Summary'),[[L2('تقرير الحضور وتكلفة العمالة التنفيذي','Executive attendance & labor cost report')],[L2('الفترة المختارة','Selected period'),EX.from+' → '+EX.to,C.all.length+' '+L2('يوم','days')],[L2('الأيام المنقضية الفعلية','Completed days'),C.done.length],[L2('أيام قادمة غير محتسبة','Future days (not counted)'),C.all.length-C.done.length],[L2('فترة المقارنة','Comparison period'),C.pf+' → '+C.pt+' ('+C.pall.length+' '+L2('يوم محتسب','counted days')+')']].concat(fl,[[],[L2('المؤشر','Indicator'),L2('الحالي','Current'),L2('السابق','Previous'),L2('التغيير','Change'),L2('النسبة %','%')]],
    EXK.map(k=>{const c=k.g(A),p=k.g(P),isH=k.k==='hrs'||k.k==='avgh'||k.k==='ot',cv=isH?h2(c):r2(c),pv=isH?h2(p):r2(p);return[L2(k.l[0],k.l[1]),cv,pv,r2(cv-pv),pv?r2((cv-pv)/pv*100):'']}),
    [[L2('حجم القوى العاملة (حضروا فعلياً)','Workforce size (attended)'),A.wf,P.wf,A.wf-P.wf,P.wf?r2((A.wf-P.wf)/P.wf*100):'']]),[34,22,22,16,12]);
  const PTH=[L2('المهنة','Profession'),L2('عدد الموظفين','Employees'),L2('ساعات العمل','Working hours'),L2('ساعات الإضافي','Overtime hours'),L2('أيام الغياب','Absence days'),L2('إجمالي التكلفة','Total cost')+' ('+sr+')',L2('متوسط التكلفة','Avg cost'),L2('الحصة %','Share %')],_totx=A.a>0?A.a:A.h||1;
  let PTA=[];
  exProfGroups(C).forEach(g=>{const t=exProfSum(g.list);
    PTA.push([g.l+' · '+L2('مهن','trades')+': '+g.list.length]);
    g.list.forEach(o=>PTA.push([exLbl(o.k),o.n,h2(o.h),h2(o.ot),o.ab,r2(o.a),o.n?r2(o.a/o.n):0,r2((A.a>0?o.a:o.h)/_totx*100)]));
    PTA.push([L2('إجمالي ','Total ')+g.l,t.n,h2(t.h),h2(t.ot),t.ab,r2(t.a),t.n?r2(t.a/t.n):0,r2((A.a>0?t.a:t.h)/_totx*100)]);
  });
  const _gm=exProfGroups(C).length>1,_gr=_gm?{n:A.n,h:A.h,ot:A.ot,ab:A.ab,a:A.a}:(A.gs&&A.gs.ex?{n:A.gs.ex.hc,h:A.gs.ex.h,ot:A.gs.ex.ot,ab:A.gs.ex.ab,a:A.gs.ex.a}:{n:A.n,h:A.h,ot:A.ot,ab:A.ab,a:A.a});
  PTA.push([(_gm?L2('الإجمالي الكلي','Grand total'):L2('إجمالي العمالة الخارجية','Daily labor total')),_gr.n,h2(_gr.h),h2(_gr.ot),_gr.ab,r2(_gr.a),_gr.n?r2(_gr.a/_gr.n):0,100]);
  add(L2('المهن','Professions'),[PTH].concat(PTA),[30,12,14,14,12,18,14,10]);
  add(L2('الورديات','Shifts'),[[L2('الوردية','Shift'),L2('عدد الموظفين','Employees'),L2('ساعات العمل','Working hours'),L2('التكلفة','Cost')+' ('+sr+')']].concat(C.byShift.map(o=>[exShL(o.k),o.n,h2(o.h),r2(o.a)]),[[L2('الإجمالي','Total'),A.n,h2(A.h),r2(A.a)]]),[22,14,16,18]);
  add(L2('المشاريع','Projects'),[[L2('المشروع','Project'),L2('عدد الموظفين','Employees'),L2('ساعات العمل','Working hours'),L2('التكلفة','Cost')+' ('+sr+')']].concat(C.byProj.map(o=>[exLbl(o.k),o.n,h2(o.h),r2(o.a)]),[[L2('الإجمالي','Total'),A.n,h2(A.h),r2(A.a)]]),[28,14,16,18]);
  const E=exSortEmps(C.st);
  add(L2('الموظفون','Employees'),[[L2('الكود','Code'),L2('الاسم','Name'),L2('القسم','Department'),L2('المهنة','Profession'),L2('المشروع','Project'),L2('الوردية','Shift'),L2('النظام','System'),L2('أيام الحضور','Present days'),L2('أيام الغياب','Absent days'),L2('ساعات الإضافي','Overtime hours'),L2('ساعات العمل','Working hours'),L2('سعر الساعة','Hourly rate'),L2('الساعات المحتسبة','Paid hours'),L2('التكلفة','Cost')+' ('+sr+')']].concat(E.map(t=>[t.emp.code,t.emp.name,exLbl(exVal(t.emp,'dept')),exLbl(exVal(t.emp,'job')),exLbl(exVal(t.emp,'proj')),exShL(shiftOf(t.emp)),exPayL(payOf(t.emp))+(t.ext?' · '+L2('خارجية','Ext.'):''),t.present,t.absent,h2(t.ot),h2(t.tot),t.rate?r2(t.rate):'',t.pays?h2(t.pm):'',t.pays?r2(t.amt):0]),[[L2('الإجمالي','Total'),'','','','','','',A.pr,A.ab,h2(A.ot),h2(A.h),'',h2(A.pm),r2(A.a)]]),[10,26,16,22,18,14,16,10,10,12,12,10,12,14]);
  add(L2('يومي','Daily'),[[L2('التاريخ','Date'),L2('حضور العمال','Present workers'),L2('ساعات العمل','Working hours'),L2('الحالة','Status')]].concat(C.all.map(d=>{const f=C.done.indexOf(d)<0;let h=0,w=0;if(!f)C.st.forEach(t=>{const x=t.by[d];if(x&&x.m>0){h+=x.m;w++}});return[d,f?'':w,f?'':h2(h),f?L2('يوم قادم (غير محتسب)','Future (not counted)'):L2('محتسب','Counted')]})),[14,16,16,26]);
  add(L2('المخطط مقابل الفعلي','Planned vs Actual'),[[L2('المهنة','Profession'),L2('المخطط','Planned'),L2('المسجل','Registered'),L2('الفعلي','Actual'),L2('الفرق','Gap')]].concat(exCharts(C,false).plan.map(x=>[exLbl(x.k),x.pl||'',x.rg,x.ac,x.pl?x.ac-x.pl:''])),[30,12,12,12,12]);
  if(LANG!=='en')wb.Workbook={Views:[{RTL:true}]};
  try{
    const out=X.write(wb,{type:'array',bookType:'xlsx'}),blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    if(!DL){toast(L2('التنزيل غير متاح في هذا العرض','Download is not available in this view'));return}
    await DL.save({filename:'executive-hr-'+EX.from+'_'+EX.to+'.xlsx',data:blob});toast(L2('تم حفظ ملف Excel','Excel file saved'));
  }catch(e){if(!(e&&e.code==='declined'))toast(L2('تعذر إنشاء ملف Excel','Could not create the Excel file'))}
}
/* ---------- executive PDF (A4 landscape, paged) ---------- */
const EXPCSS='*{box-sizing:border-box}:root{--ink:#0f1c2b;--muted:#566478;--line:#d7dee8;--surface:#fff}html,body{margin:0;padding:0;background:#fff}body{font-family:Tahoma,Arial,"Segoe UI",sans-serif;color:#0f1c2b;font-size:12px;line-height:1.45}.muted{color:#566478}.pg{width:1123px;height:794px;position:relative;overflow:hidden;background:#fff}.ph{height:84px;background:#0b2136;color:#fff;display:flex;align-items:center;gap:16px;padding:0 28px;border-bottom:5px solid #f5b800}.ph img{height:54px;background:#fff;border-radius:8px;padding:4px 8px}.ph h1{margin:0;font-size:21px;color:#fff;font-weight:700}.ph p{margin:3px 0 0;font-size:11.5px;color:#cfe0f3}.ph .sp{flex:1}.pc{position:absolute;top:89px;bottom:36px;left:0;right:0;padding:12px 28px;overflow:hidden}.pf{position:absolute;bottom:0;left:0;right:0;height:32px;border-top:1px solid #d7dee8;display:flex;justify-content:space-between;align-items:center;padding:0 28px;font-size:10.5px;color:#566478;background:#fff}h2{font-size:15px;margin:0 0 8px;color:#0b2136;border-inline-start:5px solid #f5b800;padding-inline-start:9px}.ex-card{border:1px solid #d7dee8;border-radius:10px;padding:10px 12px;margin:0}.ex-card h3{margin:0 0 6px;font-size:13px;color:#0b2136}.ex-sub{margin:0 0 6px;font-size:10.5px;color:#566478}.ex-h4{margin:8px 0 2px;font-size:11.5px;color:#0b2136}.cols{display:grid;gap:12px;grid-template-columns:1fr 1fr}.cols>div{min-width:0;display:flex;flex-direction:column;gap:12px}.ks{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px}.k{border:1px solid #d7dee8;border-inline-start:5px solid var(--c);border-radius:10px;padding:9px 12px}.k small{display:block;color:#566478;font-size:11px}.k b{font-size:21px;color:#0b2136}.k .u{font-size:11px;color:#566478}.k .d{margin-top:3px;font-size:10.5px}table{border-collapse:collapse;width:100%}th{background:#0b2136;color:#fff;font-size:11px;padding:5px 6px;text-align:start;border:1px solid #0b2136;border-bottom:3px solid #f5b800}td{border:1px solid #d7dee8;padding:4px 6px;font-size:11px;vertical-align:middle}tbody tr:nth-child(even) td{background:#f4f7fb}td.nm{overflow-wrap:anywhere}.tot td{background:#fff3c4!important;font-weight:700}.b{font-weight:700}.ex-dl{font-weight:700;color:#566478}.ex-dl.up{color:#17803c}.ex-dl.dn{color:#d62b34}.ex-leg{display:flex;gap:14px;font-size:10.5px;color:#566478;margin:0 0 6px}.ex-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline-end:5px}.ex-hb{display:flex;flex-direction:column}.ex-hr{display:grid;grid-template-columns:minmax(110px,34%) 1fr auto;gap:9px;align-items:center;padding:4px 0;border-bottom:1px solid #eef1f5}.ex-hn{font-size:11px;overflow-wrap:anywhere}.ex-hbars{display:flex;flex-direction:column;gap:2px}.ex-hbar{display:block;height:9px;border-radius:5px}.ex-hv{display:flex;flex-direction:column;text-align:end;font-size:10.5px;white-space:nowrap}.ins{margin:0;padding:0;list-style:none}.ins li{margin:3px 0;font-size:12px;position:relative}.bull{color:#0b2136;font-weight:700;margin-inline-end:6px}.sg{display:grid;grid-template-columns:repeat(3,1fr);gap:48px;margin-top:34px}.sg div{border-top:1px solid #0f1c2b;padding-top:5px;text-align:center;font-size:11.5px}.sg i{display:block;height:44px}';
async function exPdf(){
  try{if(!window.html2canvas&&window.__lib)await window.__lib('html2canvas')}catch(e){}
  try{if(!window.jspdf&&window.__lib)await window.__lib('jspdf')}catch(e){}
  if(!window.html2canvas||!window.jspdf){toast(L2('تعذر تحميل مكتبة PDF، تأكد من الاتصال بالإنترنت','Could not load the PDF library, check your connection'));return}
  toast(L2('جاري تجهيز ملف PDF...','Preparing PDF...'));
  const C=exCtx(),A=C.A,P=C.P,rtl=LANG!=='en',sr=exSar(),lg=$('.logo'),logo=lg?lg.src:'';
  const fr=document.createElement('iframe');fr.style.cssText='position:fixed;left:-9999px;top:0;width:1123px;height:794px;border:0;background:#fff';
  fr.srcdoc='<!doctype html><html lang="'+(rtl?'ar':'en')+'" dir="'+(rtl?'rtl':'ltr')+'"><head><meta charset="utf-8"><style>'+EXPCSS+'</style></head><body></body></html>';
  document.body.appendChild(fr);
  try{
    await new Promise(r=>{fr.onload=r});await new Promise(r=>setTimeout(r,200));
    const d=fr.contentDocument,body=d.body,pages=[];
    const fl=[[L2('الفئة','Category'),EX.kind==='ext'?'العمالة الخارجية':EX.kind==='staff'?'المعينون':'الكل'],[L2('القسم','Department'),EX.dept],[L2('الوظيفة / المهنة','Job / Profession'),EX.job],[L2('المشروع','Project'),EX.proj],[L2('الوردية','Shift'),EX.shift?exShL(EX.shift):''],[L2('نظام الحساب','System'),EX.pay?exPayL(EX.pay==='none'?'':EX.pay):'']].filter(x=>x[1]).map(x=>x[0]+': '+exLbl(x[1]));
    const sub=EX.from+' → '+EX.to+' · '+L2('الأيام المنقضية','completed days')+': '+C.done.length+'/'+C.all.length+(fl.length?' · '+fl.join(' · '):'');
    const newPage=()=>{const p=d.createElement('div');p.className='pg';p.innerHTML='<div class="ph">'+(logo?'<img src="'+logo+'" alt="">':'')+'<div><h1>'+esc(L2('تقرير الحضور وتكلفة العمالة التنفيذي','Executive Attendance & Labor Cost Report'))+'</h1><p>'+esc(sub)+'</p></div><div class="sp"></div><div style="text-align:end;font-size:11px;color:#cfe0f3">ICON KSA<br>'+esc(L2('تاريخ الإصدار','Issued'))+': '+TODAY+'</div></div><div class="pc"></div><div class="pf"><span>ICON KSA · '+esc(L2('الموارد البشرية','Human Resources'))+'</span><span class="pn"></span></div>';body.appendChild(p);pages.push(p);return p.querySelector('.pc')};
    const kc=k=>'<div class="k" style="--c:'+k.c+'"><small>'+esc(L2(k.l[0],k.l[1]))+'</small><b>'+k.f(k.g(A))+'</b> <span class="u">'+esc(exKU(k))+'</span><div class="d">'+exDelta(k.g(A),k.g(P),k.bad,k.f)+'</div>'+exSplit(A,k.k)+'</div>';
    let pc=newPage();
    const cmpRows=[[L2('إجمالي تكلفة العمالة','Total labor cost')+' ('+sr+')',A.a,P.a,money,0],[L2('إجمالي ساعات العمل','Total working hours'),A.h,P.h,m=>hrs(Math.round(m)),0],[L2('حجم القوى العاملة (حضروا فعلياً)','Workforce size (attended)'),A.wf,P.wf,exNum,0],[L2('ساعات الإضافي','Overtime hours'),A.ot,P.ot,m=>hrs(Math.round(m)),1],[L2('أيام الغياب','Absence days'),A.ab,P.ab,exNum,1]];
    pc.innerHTML='<h2>'+esc(L2('الملخص التنفيذي','Executive summary'))+'</h2><ul class="ins">'+exInsights(C).map(x=>'<li><span class="bull">\u2022</span> '+x+'</li>').join('')+'</ul><h2 style="margin-top:12px">'+esc(L2('ملخص المؤشرات','KPI summary'))+'</h2><div class="ks">'+EXK.map(kc).join('')+'<div class="k" style="--c:#64748b"><small>'+esc(L2('الأيام المنقضية الفعلية','Completed days'))+'</small><b>'+C.done.length+'</b> <span class="u">/ '+C.all.length+' '+esc(L2('يوم','days'))+'</span><div class="d">'+C.wd+' '+esc(L2('يوم عمل','working days'))+'</div></div></div><h2>'+esc(L2('المقارنة مع الشهر السابق','Comparison with previous month'))+' <span class="muted" style="font-size:11px;font-weight:400">('+C.pf+' → '+C.pt+(EX.cmp==='same'?' · '+L2('نفس عدد الأيام','same days'):'')+')</span></h2><table><thead><tr><th>'+esc(L2('المؤشر','Indicator'))+'</th><th>'+esc(L2('الحالي','Current'))+'</th><th>'+esc(L2('السابق','Previous'))+'</th><th>'+esc(L2('التغيير','Change'))+'</th><th>%</th></tr></thead><tbody>'+cmpRows.map(r=>{const dd=r[1]-r[2],pc2=r[2]?dd/r[2]*100:null;return '<tr><td class="nm">'+r[0]+'</td><td class="b">'+r[3](r[1])+'</td><td>'+r[3](r[2])+'</td><td>'+(dd>0?'+':dd<0?'-':'')+r[3](Math.abs(dd))+'</td><td>'+(pc2==null?'—':(dd>0?'+':dd<0?'-':'')+exPct(Math.abs(pc2)))+'</td></tr>'}).join('')+'</tbody></table>';
    const G=exCharts(C,true);
    pc=newPage();pc.innerHTML='<div class="cols"><div>'+G.c1+'</div><div>'+G.c2+G.c3+'</div></div>';
    pc=newPage();pc.innerHTML='<div class="cols"><div>'+G.c4+'</div><div>'+G.c5+G.c6+'</div></div>';
    const addTable=(title,head,rowsHtml,foot)=>{
      let pcx=newPage(),tbody;
      const start=cont=>{pcx.innerHTML='<h2>'+esc(title+(cont?' '+L2('(تابع)','(cont.)'):''))+'</h2><table><thead><tr>'+head+'</tr></thead><tbody></tbody></table>';tbody=pcx.querySelector('tbody')};
      start(false);
      rowsHtml.concat(foot?[foot]:[]).forEach(r=>{
        const tmp=d.createElement('table');tmp.innerHTML='<tbody>'+r+'</tbody>';const row=tmp.querySelector('tr');tbody.appendChild(row);
        if(pcx.scrollHeight>pcx.clientHeight&&tbody.rows.length>1){tbody.removeChild(row);pcx=newPage();start(true);tbody.appendChild(row)}
      });
      return pcx;
    };
    const PT=exProfTable(C,true);
    addTable(L2('جدول تكلفة العمالة حسب المهنة','Labor cost by profession'),PT.head,PT.body.split('</tr>').filter(Boolean).map(x=>x+'</tr>'),PT.foot);
    const E=exSortEmps(C.st);
    const last=addTable(L2('تفاصيل الموظفين','Employee-level details'),exEmpHead().map(x=>'<th>'+esc(x)+'</th>').join(''),E.map((t,i)=>'<tr>'+exEmpRow(t,i)+'</tr>'),'<tr class="tot"><td colspan="7">'+esc(L2('الإجمالي','Total'))+' ('+E.length+')</td><td>'+A.pr+'</td><td>'+A.ab+'</td><td>'+hrs(A.ot)+'</td><td>'+hrs(A.h)+'</td><td class="b">'+money(A.a)+'</td></tr>');
    const sg=d.createElement('div');sg.className='sg';sg.innerHTML=['إعداد: الموارد البشرية|Prepared by: HR','مراجعة: مدير الموارد البشرية|Reviewed by: HR Manager','اعتماد: الإدارة العليا|Approved by: Management'].map(x=>{const a=x.split('|');return '<div><i></i>'+esc(L2(a[0],a[1]))+'<br><span class="muted">'+esc(L2('التوقيع والتاريخ','Signature & date'))+'</span></div>'}).join('');
    last.appendChild(sg);
    if(last.scrollHeight>last.clientHeight){last.removeChild(sg);const np=newPage();np.innerHTML='<h2>'+esc(L2('الاعتماد','Approvals'))+'</h2>';np.appendChild(sg)}
    pages.forEach((p,i)=>{p.querySelector('.pn').textContent=L2('صفحة '+(i+1)+' من '+pages.length,'Page '+(i+1)+' of '+pages.length)});
    window.__exPdfOverflow=pages.filter(p=>{const c=p.querySelector('.pc');return c.scrollHeight>c.clientHeight+1}).length;window.__exPdfPages=pages.length;
    if(d.fonts&&d.fonts.ready)await d.fonts.ready;
    fr.style.height=(794*pages.length)+'px';await new Promise(r=>setTimeout(r,150));
    await window.__lib('jspdf');
    const pdf=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    for(let i=0;i<pages.length;i++){
      await window.__lib('html2canvas');
      const cv=await html2canvas(pages[i],{scale:2,backgroundColor:'#ffffff',width:1123,height:794,windowWidth:1123});
      if(i)pdf.addPage();pdf.addImage(cv.toDataURL('image/jpeg',0.93),'JPEG',0,0,297,210);
    }
    const blob=pdf.output('blob');
    if(!DL){toast(L2('التنزيل غير متاح في هذا العرض','Download is not available in this view'));return}
    await DL.save({filename:'executive-hr-'+EX.from+'_'+EX.to+'.pdf',data:blob});
    toast(L2('تم حفظ ملف PDF','PDF saved'));
  }catch(e){if(!(e&&e.code==='declined'))toast(L2('تعذر إنشاء ملف PDF','Could not create the PDF'));window.__exPdfErr=String(e&&e.stack||e)}
  finally{fr.remove()}
}

/* ---------- XB: minimal styled .xlsx writer (no external library): styles, merges, freeze, conditional formatting, column charts, print setup ---------- */
const XB=(function(){
  const XL=v=>(window.__XL?window.__XL(v):v);
  const xe=s=>String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const colL=n=>{let s='';n++;while(n>0){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26)}return s};
  const ref=(r,c)=>colL(c)+(r+1);
  const BUILTIN={'General':0,'0':1,'0.00':2,'#,##0':3,'#,##0.00':4};
  const enc=new TextEncoder();
  /* styles registry */
  function Styles(){
    const fonts=['<font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>'];
    const fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>'];
    const bd={none:'<border><left/><right/><top/><bottom/><diagonal/></border>'};
    const borders=[bd.none],nfs=[],xfs=['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'],dx=[],idx={};
    const add=(arr,x)=>{let i=arr.indexOf(x);if(i<0){arr.push(x);i=arr.length-1}return i};
    const side=(n,st,c)=>st?'<'+n+' style="'+st+'"><color rgb="FF'+c+'"/></'+n+'>':'<'+n+'/>';
    const border=k=>{
      if(!k)return 0;
      let x;
      if(k==='thin')x='<border>'+side('left','thin','BFBFBF')+side('right','thin','BFBFBF')+side('top','thin','BFBFBF')+side('bottom','thin','BFBFBF')+'<diagonal/></border>';
      else if(k==='tot')x='<border>'+side('left','thin','BFBFBF')+side('right','thin','BFBFBF')+side('top','double','0C4470')+side('bottom','thin','BFBFBF')+'<diagonal/></border>';
      else if(k==='card')x='<border>'+side('left','medium','0C4470')+side('right','medium','0C4470')+side('top','medium','0C4470')+side('bottom','medium','0C4470')+'<diagonal/></border>';
      else if(k==='cardT')x='<border>'+side('left','medium','0C4470')+side('right','medium','0C4470')+side('top','medium','0C4470')+'<bottom/><diagonal/></border>';
      else if(k==='cardB')x='<border>'+side('left','medium','0C4470')+side('right','medium','0C4470')+'<top/>'+side('bottom','medium','0C4470')+'<diagonal/></border>';
      else x=bd.none;
      return add(borders,x);
    };
    function st(o){
      o=o||{};
      const key=JSON.stringify(o);if(idx[key]!=null)return idx[key];
      const f='<font>'+(o.b?'<b/>':'')+'<sz val="'+(o.sz||11)+'"/><color rgb="FF'+(o.c||'000000')+'"/><name val="Calibri"/><family val="2"/></font>';
      const fi=add(fonts,f);
      const fl=o.fill?add(fills,'<fill><patternFill patternType="solid"><fgColor rgb="FF'+o.fill+'"/><bgColor indexed="64"/></patternFill></fill>'):0;
      const bi=border(o.bd);
      let nid=0;if(o.nf){if(BUILTIN[o.nf]!=null)nid=BUILTIN[o.nf];else{let i=nfs.indexOf(o.nf);if(i<0){nfs.push(o.nf);i=nfs.length-1}nid=164+i}}
      const al='<alignment horizontal="'+(o.h||'center')+'" vertical="'+(o.v||'center')+'"'+(o.w?' wrapText="1"':'')+' readingOrder="2"/>';
      const x='<xf numFmtId="'+nid+'" fontId="'+fi+'" fillId="'+fl+'" borderId="'+bi+'" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">'+al+'</xf>';
      xfs.push(x);idx[key]=xfs.length-1;return idx[key];
    }
    function dxf(o){
      const x='<dxf><font>'+(o.b?'<b/>':'')+'<color rgb="FF'+o.c+'"/></font><fill><patternFill patternType="solid"><fgColor rgb="FF'+o.fill+'"/><bgColor rgb="FF'+o.fill+'"/></patternFill></fill></dxf>';
      let i=dx.indexOf(x);if(i<0){dx.push(x);i=dx.length-1}return i;
    }
    function xml(){
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
        (nfs.length?'<numFmts count="'+nfs.length+'">'+nfs.map((f,i)=>'<numFmt numFmtId="'+(164+i)+'" formatCode="'+xe(f)+'"/>').join('')+'</numFmts>':'')+
        '<fonts count="'+fonts.length+'">'+fonts.join('')+'</fonts><fills count="'+fills.length+'">'+fills.join('')+'</fills><borders count="'+borders.length+'">'+borders.join('')+'</borders>'+
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs>'+
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="'+dx.length+'">'+dx.join('')+'</dxfs></styleSheet>';
    }
    return {st:st,dxf:dxf,xml:xml};
  }
  /* sheet model */
  function Sheet(name,o){name=XL(name);
    this.name=name;this.o=o||{};this.cells={};this.heights={};this.merges=[];this.cf=[];this.charts=[];this.widths=[];
  }
  Sheet.prototype.set=function(r,c,v,s){v=XL(v);this.cells[r+','+c]={v:v,s:s||0}};
  Sheet.prototype.rng=function(r1,c1,r2,c2,s){for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++){if(!this.cells[r+','+c])this.cells[r+','+c]={v:null,s:s||0};else if(s!=null)this.cells[r+','+c].s=s}};
  Sheet.prototype.merge=function(r1,c1,r2,c2,v,s){v=XL(v);this.rng(r1,c1,r2,c2,s);this.cells[r1+','+c1].v=v;this.merges.push(ref(r1,c1)+':'+ref(r2,c2))};
  Sheet.prototype.height=function(r,h){this.heights[r]=h};
  function sheetXml(sh,i,hasDrawing){
    let maxR=0,maxC=0;const rows={};
    Object.keys(sh.cells).forEach(k=>{const p=k.split(',').map(Number);maxR=Math.max(maxR,p[0]);maxC=Math.max(maxC,p[1]);(rows[p[0]]=rows[p[0]]||[]).push(p[1])});
    const o=sh.o;
    let x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
    x+='<sheetPr>'+(o.tab?'<tabColor rgb="FF'+o.tab+'"/>':'')+'<pageSetUpPr fitToPage="1"/></sheetPr>';
    x+='<dimension ref="A1:'+ref(maxR,maxC)+'"/>';
    x+='<sheetViews><sheetView rightToLeft="1"'+(o.grid===false?' showGridLines="0"':'')+(i===0?' tabSelected="1"':'')+' workbookViewId="0">';
    if(o.freeze){
      const fr=o.freeze.r||0,fc=o.freeze.c||0,tl=ref(fr,fc);
      if(fr&&fc)x+='<pane xSplit="'+fc+'" ySplit="'+fr+'" topLeftCell="'+tl+'" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="'+tl+'" sqref="'+tl+'"/>';
      else if(fr)x+='<pane ySplit="'+fr+'" topLeftCell="'+tl+'" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="'+tl+'" sqref="'+tl+'"/>';
    }
    x+='</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
    if(sh.widths.length)x+='<cols>'+sh.widths.map((w,c)=>'<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols>';
    x+='<sheetData>';
    Object.keys(rows).map(Number).sort((a,b)=>a-b).forEach(r=>{
      x+='<row r="'+(r+1)+'"'+(sh.heights[r]?' ht="'+sh.heights[r]+'" customHeight="1"':'')+'>';
      rows[r].sort((a,b)=>a-b).forEach(c=>{
        const cell=sh.cells[r+','+c],v=cell.v,a=ref(r,c);
        if(v===null||v===undefined||v==='')x+='<c r="'+a+'" s="'+cell.s+'"/>';
        else if(typeof v==='number'&&isFinite(v))x+='<c r="'+a+'" s="'+cell.s+'"><v>'+v+'</v></c>';
        else x+='<c r="'+a+'" s="'+cell.s+'" t="inlineStr"><is><t xml:space="preserve">'+xe(v)+'</t></is></c>';
      });
      x+='</row>';
    });
    x+='</sheetData>';
    if(o.filter)x+='<autoFilter ref="'+o.filter+'"/>';
    if(sh.merges.length)x+='<mergeCells count="'+sh.merges.length+'">'+sh.merges.map(m=>'<mergeCell ref="'+m+'"/>').join('')+'</mergeCells>';
    let pr=1;
    sh.cf.forEach(g=>{
      x+='<conditionalFormatting sqref="'+g.sqref+'">';
      g.rules.forEach(u=>{
        if(u.type==='cellIs')x+='<cfRule type="cellIs" dxfId="'+u.dxf+'" priority="'+(pr++)+'" operator="'+u.op+'"><formula>'+xe(u.f)+'</formula></cfRule>';
        else x+='<cfRule type="expression" dxfId="'+u.dxf+'" priority="'+(pr++)+'"><formula>'+xe(u.f)+'</formula></cfRule>';
      });
      x+='</conditionalFormatting>';
    });
    x+='<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>';
    x+='<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="'+(o.onePage?1:0)+'"/>';
    x+='<headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>';
    if(hasDrawing)x+='<drawing r:id="rId1"/>';
    return x+'</worksheet>';
  }
  /* charts */
  const NS_C='xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  function chartXml(ch,sheetName){ch=Object.assign({},ch,{title:XL(ch.title),series:(ch.series||[]).map(function(sr){return Object.assign({},sr,{name:XL(sr.name)})})});
    const q="'"+sheetName.replace(/'/g,"''")+"'!";
    const strC=a=>'<c:strCache><c:ptCount val="'+a.length+'"/>'+a.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+xe(v)+'</c:v></c:pt>').join('')+'</c:strCache>';
    const numC=(a,f)=>'<c:numCache><c:formatCode>'+xe(f||'General')+'</c:formatCode><c:ptCount val="'+a.length+'"/>'+a.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+v+'</c:v></c:pt>').join('')+'</c:numCache>';
    const ser=ch.series.map((s,i)=>'<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx><c:strRef><c:f>'+xe(q+s.nameRef)+'</c:f>'+strC([s.name])+'</c:strRef></c:tx>'+
      '<c:spPr><a:solidFill><a:srgbClr val="'+s.color+'"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>'+
      '<c:dLbls><c:numFmt formatCode="'+xe(ch.fmt||'General')+'" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr><c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>'+
      '<c:cat><c:strRef><c:f>'+xe(q+s.catRef)+'</c:f>'+strC(s.cats)+'</c:strRef></c:cat>'+
      '<c:val><c:numRef><c:f>'+xe(q+s.valRef)+'</c:f>'+numC(s.vals,ch.fmt)+'</c:numRef></c:val></c:ser>').join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace '+NS_C+'><c:roundedCorners val="0"/><c:chart>'+
      '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="ar-SA" sz="1300" b="1"><a:solidFill><a:srgbClr val="0C4470"/></a:solidFill></a:rPr><a:t>'+xe(ch.title)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'+
      '<c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+ser+'<c:gapWidth val="70"/><c:axId val="50010"/><c:axId val="50020"/></c:barChart>'+
      '<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>'+
      '<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="'+xe(ch.fmt||'General')+'" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50010"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>'+
      '<c:spPr><a:noFill/></c:spPr></c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>'+
      '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:ln></c:spPr></c:chartSpace>';
  }
  function drawingXml(charts){
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" '+NS_C+'>'+charts.map((ch,i)=>{
      const a=ch.anchor;
      return '<xdr:twoCellAnchor><xdr:from><xdr:col>'+a.c1+'</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>'+a.r1+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>'+a.c2+'</xdr:col><xdr:colOff>-60000</xdr:colOff><xdr:row>'+a.r2+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'+
        '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(i+2)+'" name="Chart '+(i+1)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rId'+(i+1)+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    }).join('')+'</xdr:wsDr>';
  }
  /* zip (store only) */
  const CRC=(function(){const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
  function zip(files){
    const parts=[],cd=[];let off=0;
    const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
    files.forEach(f=>{
      const name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data);
      const lh=new Uint8Array([0x50,0x4b,3,4,20,0,0,8,0,0,0,0,0x21,0].concat(u32(crc),u32(data.length),u32(data.length),u16(name.length),[0,0]));
      parts.push(lh,name,data);
      cd.push(new Uint8Array([0x50,0x4b,1,2,20,0,20,0,0,8,0,0,0,0,0x21,0].concat(u32(crc),u32(data.length),u32(data.length),u16(name.length),[0,0,0,0,0,0,0,0,0,0,0,0],u32(off))),name);
      off+=lh.length+name.length+data.length;
    });
    let cdl=0;cd.forEach(b=>cdl+=b.length);
    const end=new Uint8Array([0x50,0x4b,5,6,0,0,0,0].concat(u16(files.length),u16(files.length),u32(cdl),u32(off),[0,0]));
    const all=parts.concat(cd,[end]);let tot=0;all.forEach(b=>tot+=b.length);
    const out=new Uint8Array(tot);let p=0;all.forEach(b=>{out.set(b,p);p+=b.length});return out;
  }
  function build(sheets){
    const S=sheets.styles,files=[];
    const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    let ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    let wbSheets='',wbRels='',defNames='',chartN=0,drawN=0;
    sheets.list.forEach((sh,i)=>{
      const n=i+1,hasD=sh.charts.length>0;
      ct+='<Override PartName="/xl/worksheets/sheet'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wbSheets+='<sheet name="'+xe(sh.name)+'" sheetId="'+n+'" r:id="rId'+n+'"/>';
      wbRels+='<Relationship Id="rId'+n+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+n+'.xml"/>';
      files.push({name:'xl/worksheets/sheet'+n+'.xml',data:sheetXml(sh,i,hasD)});
      if(sh.o.titleRows)defNames+='<definedName name="_xlnm.Print_Titles" localSheetId="'+i+'">\''+xe(sh.name.replace(/'/g,"''"))+'\'!'+sh.o.titleRows+'</definedName>';
      if(hasD){
        drawN++;
        files.push({name:'xl/worksheets/_rels/sheet'+n+'.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/drawing" Target="../drawings/drawing'+drawN+'.xml"/></Relationships>'});
        files.push({name:'xl/drawings/drawing'+drawN+'.xml',data:drawingXml(sh.charts)});
        ct+='<Override PartName="/xl/drawings/drawing'+drawN+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
        let dr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
        sh.charts.forEach((ch,k)=>{chartN++;dr+='<Relationship Id="rId'+(k+1)+'" Type="'+REL+'/chart" Target="../charts/chart'+chartN+'.xml"/>';files.push({name:'xl/charts/chart'+chartN+'.xml',data:chartXml(ch,sh.name)});ct+='<Override PartName="/xl/charts/chart'+chartN+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>'});
        files.push({name:'xl/drawings/_rels/drawing'+drawN+'.xml.rels',data:dr+'</Relationships>'});
      }
    });
    wbRels+='<Relationship Id="rId'+(sheets.list.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/>';
    files.unshift({name:'[Content_Types].xml',data:ct+'</Types>'},
      {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
      {name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'+REL+'"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000" activeTab="0"/></bookViews><sheets>'+wbSheets+'</sheets>'+(defNames?'<definedNames>'+defNames+'</definedNames>':'')+'</workbook>'},
      {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+wbRels+'</Relationships>'},
      {name:'xl/styles.xml',data:S.xml()});
    return zip(files);
  }
  return {Styles:Styles,Sheet:Sheet,build:build,ref:ref,colL:colL};
})();

/* ---------- monthly report Excel export (styled workbook + dashboard sheet with charts) ---------- */
function mXlsxBuild(m,st,rg){
  const NAVY='0C4470',STRIPE='F2F2F2',TOTF='E7ECF3';
  const Sx=new XB.Styles(),s=o=>Sx.st(o);
  const T=v=>Math.round(v||0)/1440,M=v=>Math.round((+v||0)*100)/100;
  const sm=f=>st.reduce((a,t)=>a+f(t),0);
  const title='تقرير الحضور الشهري - '+m+rngTxt();
  const subT='الشهر: '+m+'      |      الفترة: من يوم '+rg[0]+' إلى '+rg[1]+(g31Kind()!=='all'?'      |      الفئة: '+g31Lbl():'');
  const D={red:Sx.dxf({b:1,c:'9C0006',fill:'FFC7CE'}),orange:Sx.dxf({c:'9C5700',fill:'FFD8A8'}),blue:Sx.dxf({c:'1F4E79',fill:'BDD7EE'}),green:Sx.dxf({c:'006100',fill:'C6EFCE'})};
  const NF={T:'[h]:mm',M:'#,##0.00',n:'0',t:null};
  const head=(sh,n,ttl,hdr)=>{
    sh.merge(0,0,0,n-1,ttl,s({b:1,sz:16,c:'FFFFFF',fill:NAVY,h:'center'}));sh.height(0,32);
    sh.merge(1,0,1,n-1,subT,s({b:1,sz:11,c:NAVY,fill:'DCE6F1',h:'center'}));sh.height(1,22);
    sh.height(2,8);
  };
  /* generic table: header at row 3, data from row 4. kinds: t text(right) c text(center) n int T time M money */
  const table=(sh,hdrs,kinds,rows,tot,hh)=>{
    hdrs.forEach((h,c)=>sh.set(3,c,h,s({b:1,c:'FFFFFF',fill:NAVY,bd:'thin',w:1,h:'center'})));
    sh.height(3,hh||34);
    rows.forEach((r,i)=>{
      const z=i%2?STRIPE:null;
      r.forEach((v,c)=>{const k=kinds[c];sh.set(4+i,c,v,s({bd:'thin',fill:z,nf:NF[k]||null,h:k==='t'?'right':'center'}))});
    });
    let last=3+rows.length;
    if(tot){tot.forEach((v,c)=>{const k=kinds[c];sh.set(4+rows.length,c,v,s({b:1,bd:'tot',fill:TOTF,nf:NF[k]||null,h:k==='t'?'right':'center'}))});}
    return last; /* 0-based index of last data row */
  };
  const cf=(sh,sq,rules)=>sh.cf.push({sqref:sq,rules:rules});
  const sheets=[];
  /* ---- contractors aggregate (same numbers as contractors sheet) ---- */
  const cs=Array.from(new Set(st.map(t=>t.emp.sup||'غير محدد'))).sort((a,b)=>a==='غير محدد'?1:b==='غير محدد'?-1:a.localeCompare(b,'ar'));
  const cg=cs.map(k=>st.filter(t=>(t.emp.sup||'غير محدد')===k));
  const cfn=(g,f)=>g.reduce((a,t)=>a+f(t),0);
  const crow=cg.map((g,i)=>[cs[i],g.filter(t=>!isExcl(t.emp)).length,cfn(g,t=>t.present),cfn(g,t=>t.absent),T(cfn(g,t=>t.worked)),T(cfn(g,t=>t.pays?t.pm:0)),M(cfn(g,t=>t.amt))]);
  const ctot=['الإجمالي',hcN(st),sm(t=>t.present),sm(t=>t.absent),T(sm(t=>t.worked)),T(sm(t=>t.pays?t.pm:0)),M(sm(t=>t.amt))];
  /* ---- 1) dashboard ---- */
  const db=new XB.Sheet('لوحة المؤشرات',{grid:false,tab:NAVY,onePage:true});sheets.push(db);
  db.widths=[11,11,11,12,12,12,12,12,12,12,12,12];
  db.merge(0,0,0,11,'لوحة المؤشرات · '+title,s({b:1,sz:18,c:'FFFFFF',fill:NAVY,h:'center'}));db.height(0,36);
  db.merge(1,0,1,11,subT,s({b:1,sz:11,c:NAVY,fill:'DCE6F1',h:'center'}));db.height(1,22);db.height(2,10);
  const kpis=[['عدد المقاولين',cs.filter(k=>k!=='غير محدد').length,null,NAVY],['عدد العاملين',hcN(st),'0',NAVY],['أيام الحضور',sm(t=>t.present),'0',NAVY],['أيام الغياب',sm(t=>t.absent),'0','C00000'],['ساعات العمل',T(sm(t=>t.worked)),'[h]:mm',NAVY],['إجمالي الراتب',M(sm(t=>t.amt)),(EGM?'#,##0.00" '+EG_CUR+'"':'#,##0.00" ريال"'),NAVY]];
  kpis.forEach((k,i)=>{
    const c=i*2;
    db.merge(3,c,3,c+1,k[0],s({b:1,sz:11,c:'595959',fill:'EEF3F9',bd:'cardT',h:'center'}));
    db.merge(4,c,4,c+1,k[1],s({b:1,sz:20,c:k[3],bd:'cardB',nf:k[2],h:'center'}));
  });
  db.height(3,24);db.height(4,42);db.height(5,12);
  db.merge(6,0,6,11,'ملخص حسب المقاول (شركة التوريد)',s({b:1,sz:13,c:NAVY,h:'right'}));db.height(6,24);
  const H=7;
  const hs=s({b:1,c:'FFFFFF',fill:NAVY,bd:'thin',w:1,h:'center'});
  [['اسم المقاول (شركة التوريد)',0,2],['عدد العاملين',3,3],['أيام الحضور',4,4],['أيام الغياب',5,5],['ساعات العمل',6,7],['الساعات المحتسبة',8,9],['الراتب',10,11]].forEach(h=>db.merge(H,h[1],H,h[2],h[0],hs));
  db.height(H,30);
  const span=[[0,2,'t',null],[3,3,'n','0'],[4,4,'n','0'],[5,5,'n','0'],[6,7,'T','[h]:mm'],[8,9,'T','[h]:mm'],[10,11,'M','#,##0.00']];
  crow.forEach((r,i)=>{span.forEach((sp,j)=>db.merge(H+1+i,sp[0],H+1+i,sp[1],r[j],s({bd:'thin',fill:i%2?STRIPE:null,nf:sp[3],h:sp[2]==='t'?'right':'center'})))});
  const TR=H+1+crow.length;
  span.forEach((sp,j)=>db.merge(TR,sp[0],TR,sp[1],ctot[j],s({b:1,bd:'tot',fill:TOTF,nf:sp[3],h:sp[2]==='t'?'right':'center'})));
  cf(db,'F'+(H+2)+':F'+(TR),[{type:'cellIs',op:'greaterThan',f:'0',dxf:D.red}]);
  const cr1=TR+2;
  db.charts.push({anchor:{c1:0,r1:cr1,c2:6,r2:cr1+17},title:'الحضور مقابل الغياب (أيام) حسب المقاول',fmt:'0',series:[
    {name:'أيام الحضور',nameRef:'$E$'+(H+1),catRef:'$A$'+(H+2)+':$A$'+(TR),cats:cs,valRef:'$E$'+(H+2)+':$E$'+(TR),vals:crow.map(r=>r[2]),color:NAVY},
    {name:'أيام الغياب',nameRef:'$F$'+(H+1),catRef:'$A$'+(H+2)+':$A$'+(TR),cats:cs,valRef:'$F$'+(H+2)+':$F$'+(TR),vals:crow.map(r=>r[3]),color:'D62B34'}]});
  db.charts.push({anchor:{c1:6,r1:cr1,c2:12,r2:cr1+17},title:'الراتب (ريال) حسب المقاول',fmt:'#,##0',series:[
    {name:'الراتب',nameRef:'$K$'+(H+1),catRef:'$A$'+(H+2)+':$A$'+(TR),cats:cs,valRef:'$K$'+(H+2)+':$K$'+(TR),vals:crow.map(r=>r[6]),color:'1F7A8C'}]});
  /* ---- 2) employees ---- */
  const h1=['م','الكود','الموظف','المهنة','اسم المقاول (شركة التوريد)','الوردية','النظام','حضور','غياب','إجازة','مرضي','مأمورية','سفر','مرات التأخير','دقائق التأخير','ساعات الإضافي','ساعات العمل','ساعات العمالة الخارجية','الساعات المحتسبة','سعر الساعة','الراتب'];
  const k1=['n','c','t','t','t','c','c','n','n','n','n','n','n','n','n','T','T','T','T','M','M'];
  const r1=st.map((t,i)=>[i+1,(hideId()?'—':t.emp.code),(hideId()?'—':t.emp.name),profOf(t.emp)||'غير محدد',t.emp.sup||'—',SHIFT_L[shiftOf(t.emp)],payLabel(t.emp)+(t.ext?' · خارجية':''),t.present,t.absent,t.leave,t.sick,t.mission,t.travel,t.lateN,t.lateM,t.ext?'—':T(t.ot),T(t.worked),t.ext?T(t.hrs):'—',t.pays?T(t.pm):'—',t.rate?M(t.rate):'—',t.pays?M(t.amt):'—']);
  const gt=['','','الإجمالي','','','','',sm(t=>t.present),sm(t=>t.absent),sm(t=>t.leave),sm(t=>t.sick),sm(t=>t.mission),sm(t=>t.travel),sm(t=>t.lateN),sm(t=>t.lateM),T(sm(t=>t.ext?0:t.ot)),T(sm(t=>t.worked)),T(sm(t=>t.ext?t.hrs:0)),T(sm(t=>t.pays?t.pm:0)),'',M(sm(t=>t.amt))];
  const es=new XB.Sheet('الموظفون',{freeze:{r:4,c:0},titleRows:'$4:$4',tab:'2E75B6'});sheets.push(es);
  es.widths=[5,10,28,18,22,16,16,8,8,8,8,8,8,12,12,12,12,14,16,10,12];
  head(es,21,title);
  const l1=table(es,h1,k1,r1,gt);
  es.o.filter='A4:U'+(l1+1);
  cf(es,'I5:I'+(l1+1),[{type:'cellIs',op:'greaterThan',f:'0',dxf:D.red}]);
  cf(es,'J5:K'+(l1+1),[{type:'cellIs',op:'greaterThan',f:'0',dxf:D.blue}]);
  cf(es,'N5:O'+(l1+1),[{type:'cellIs',op:'greaterThan',f:'0',dxf:D.orange}]);
  /* ---- 3) contractors ---- */
  const cts=new XB.Sheet('إجماليات المقاولين',{freeze:{r:4,c:0},titleRows:'$4:$4',tab:'2E75B6'});sheets.push(cts);
  cts.widths=[30,12,12,12,14,16,14];
  head(cts,7,title);
  const l2=table(cts,['اسم المقاول (شركة التوريد)','عدد العاملين','أيام الحضور','أيام الغياب','ساعات العمل','الساعات المحتسبة','الراتب'],['t','n','n','n','T','T','M'],crow,ctot);
  cts.o.filter='A4:G'+(l2+1);
  cf(cts,'D5:D'+(l2+1),[{type:'cellIs',op:'greaterThan',f:'0',dxf:D.red}]);
  /* ---- 4) daily hours ---- */
  const Dd=[];for(let i=rg[0];i<=rg[1];i++)Dd.push(i);
  const h3=['م','العامل','الوظيفة / المهنة','المشروع','اسم المقاول (شركة التوريد)','النظام'].concat(Dd,['إجمالي الساعات','الساعات المحتسبة','سعر الساعة','الراتب']);
  const k3=['n','t','t','t','t','c'].concat(Dd.map(()=>'T'),['T','T','M','M']);
  const r3=st.map((t,i)=>[i+1,(hideId()?'—':t.emp.name),profOf(t.emp)||'—',pjOfT(t),t.emp.sup||'—',payLabel(t.emp)+(t.ext?' · خارجية':'')].concat(Dd.map(d=>{const x=t.dm[d-1];return x&&x.m>0?T(x.m):(x&&x.k==='absent'?'غ':(x&&(x.k==='leave'||x.k==='sick')?'إ':(x&&x.k==='mission'?'م':(x&&x.k==='travel'?'س':''))))}),[T(t.tot),t.pays?T(t.pm):'—',t.rate?M(t.rate):'—',t.pays?M(t.amt):'—']));
  const g3=['','الإجمالي','','','',''].concat(Dd.map(d=>{const v=sm(t=>(t.dm[d-1]&&t.dm[d-1].m)||0);return v?T(v):''}),[T(sm(t=>t.tot)),T(sm(t=>t.pays?t.pm:0)),'',M(sm(t=>t.amt))]);
  const ds=new XB.Sheet('كشف الساعات اليومية',{freeze:{r:4,c:2},titleRows:'$4:$4',tab:'2E75B6'});sheets.push(ds);
  ds.widths=[5,28,16,18,22,14].concat(Dd.map(()=>6.5),[12,14,10,12]);
  const nc=h3.length;
  head(ds,nc,title);
  const l3=table(ds,h3,k3,r3,g3);
  ds.o.filter='A4:'+XB.colL(nc-1)+(l3+1);
  const c0=XB.colL(6),c1=XB.colL(5+Dd.length);
  cf(ds,c0+'5:'+c1+(l3+1),[{type:'cellIs',op:'equal',f:'"غ"',dxf:D.red},{type:'cellIs',op:'equal',f:'"إ"',dxf:D.blue},{type:'expression',f:'AND(ISNUMBER('+c0+'5),'+c0+'5>10/24)',dxf:D.green}]);
  const noteR=l3+3;
  ds.merge(noteR,0,noteR,nc-1,'غ = غياب، إ = إجازة، م = مأمورية، س = سفر. العمالة الخارجية: الراتب = الساعات المحتسبة × سعر الساعة (الجمعة ×'+(S.cfg.fmult||2)+'). الأيام القادمة لا تُحسب. التلوين: غياب أحمر، إجازة أزرق، ساعات أكثر من 10 أخضر.',s({sz:10,c:'595959',h:'right',w:1}));ds.height(noteR,30);
  /* ---- 5) shifts totals (kept from the previous export) ---- */
  const gs=monthTotals(st);
  const sh5=new XB.Sheet('إجماليات الورديات',{titleRows:'$4:$4',tab:'7F7F7F'});sheets.push(sh5);
  sh5.widths=[18,14,12,12,12,12,12,12,16];
  head(sh5,9,title);
  table(sh5,['الوردية','النظام','عدد العاملين','أيام الحضور','أيام الغياب','دقائق التأخير','ساعات الإضافي','ساعات العمل','الساعات المحتسبة'],['t','c','n','n','n','n','T','T','T'],
    gs.map(g=>[SHIFT_L[g.shift],g.pay?PAY_L[g.pay]:'غير محدد',g.n,g.present,g.absent,g.lateM,T(g.ot),T(g.worked),T(g.wh)]),
    ['الإجمالي','',gs.reduce((a,g)=>a+g.n,0),gs.reduce((a,g)=>a+g.present,0),gs.reduce((a,g)=>a+g.absent,0),gs.reduce((a,g)=>a+g.lateM,0),T(gs.reduce((a,g)=>a+g.ot,0)),T(gs.reduce((a,g)=>a+g.worked,0)),T(gs.reduce((a,g)=>a+g.wh,0))]);
  return XB.build({styles:Sx,list:sheets});
}
async function mXlsx(){
  const m=$('#mMonth').value;if(!m){toast('اختر الشهر');return}
  const st=egMSt(true),rg=mRng();
  if(!st.length){toast('لا توجد بيانات للتصدير');return}
  let bytes;
  try{bytes=mXlsxBuild(m,st,rg)}catch(e){window.__xlsErr=String(e&&e.stack||e);return mXlsxLegacy()}
  try{
    const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
    await DL.save({filename:'monthly-attendance-'+m+(rg[0]>1||rg[1]<31?'_d'+rg[0]+'-'+rg[1]:'')+(g31Kind()!=='all'?'_'+g31Kind():'')+'.xlsx',data:blob});toast('تم حفظ ملف Excel');
  }catch(e){if(!(e&&e.code==='declined'))toast('تعذر إنشاء ملف Excel')}
}

/* previous SheetJS export, kept only as a fallback if the new builder fails */
async function mXlsxLegacy(){
  if(!window.XLSX){toast('تعذر تحميل مكتبة Excel، تأكد من الاتصال بالإنترنت');return}
  const m=$('#mMonth').value;if(!m){toast('اختر الشهر');return}
  const st=monthStats(m,function(e){return mFilt()(e)&&g31Ok(e)},mRng()),rg=mRng(),X=XLSX,wb=X.utils.book_new();
  if(!st.length){toast('لا توجد بيانات للتصدير');return}
  const T=v=>({t:'n',v:Math.round(v||0)/1440,z:'[h]:mm'}),M=v=>({t:'n',v:Math.round((+v||0)*100)/100,z:'#,##0.00'});
  const add=(name,aoa,w,nf)=>{const ws=X.utils.aoa_to_sheet(aoa.map(function(r){return r.map(xlLbl)}));ws['!cols']=(w||[]).map(x=>({wch:x}));if(nf)ws['!autofilter']={ref:X.utils.encode_range({s:{r:3,c:0},e:{r:3+nf[0],c:nf[1]-1}})};X.utils.book_append_sheet(wb,ws,name)};
  const sm=f=>st.reduce((a,t)=>a+f(t),0);
  const head=[['تقرير الحضور الشهري - '+m+rngTxt()],['الشهر',m,'الفترة','من يوم '+rg[0]+' إلى '+rg[1]].concat(g31Kind()!=='all'?['الفئة',g31Lbl()]:[]),[]];
  const h1=['م','الكود','الموظف','المهنة','اسم المقاول (شركة التوريد)','الوردية','النظام','حضور','غياب','إجازة','مرضي','مأمورية','سفر','مرات التأخير','دقائق التأخير','ساعات الإضافي','ساعات العمل','ساعات العمالة الخارجية','الساعات المحتسبة','سعر الساعة','الراتب'];
  const r1=st.map((t,i)=>[i+1,(hideId()?'—':t.emp.code),(hideId()?'—':t.emp.name),profOf(t.emp)||'غير محدد',t.emp.sup||'—',SHIFT_L[shiftOf(t.emp)],payLabel(t.emp)+(t.ext?' · خارجية':''),t.present,t.absent,t.leave,t.sick,t.mission,t.travel,t.lateN,t.lateM,t.ext?'—':T(t.ot),T(t.worked),t.ext?T(t.hrs):'—',t.pays?T(t.pm):'—',t.rate?M(t.rate):'—',t.pays?M(t.amt):'—']);
  const gt=['','','الإجمالي','','','','',sm(t=>t.present),sm(t=>t.absent),sm(t=>t.leave),sm(t=>t.sick),sm(t=>t.mission),sm(t=>t.travel),sm(t=>t.lateN),sm(t=>t.lateM),T(sm(t=>t.ext?0:t.ot)),T(sm(t=>t.worked)),T(sm(t=>t.ext?t.hrs:0)),T(sm(t=>t.pays?t.pm:0)),'',M(sm(t=>t.amt))];
  add('الموظفون',head.concat([h1],r1,[gt]),[5,10,28,18,22,16,16,8,8,8,8,8,8,12,12,12,12,14,16,10,12],[r1.length,h1.length]);
  const gs=monthTotals(st);
  add('إجماليات الورديات',head.concat([['الوردية','النظام','عدد العاملين','أيام الحضور','أيام الغياب','دقائق التأخير','ساعات الإضافي','ساعات العمل','الساعات المحتسبة']],
    gs.map(g=>[SHIFT_L[g.shift],g.pay?PAY_L[g.pay]:'غير محدد',g.n,g.present,g.absent,g.lateM,T(g.ot),T(g.worked),T(g.wh)]),
    [['الإجمالي','',gs.reduce((a,g)=>a+g.n,0),gs.reduce((a,g)=>a+g.present,0),gs.reduce((a,g)=>a+g.absent,0),gs.reduce((a,g)=>a+g.lateM,0),T(gs.reduce((a,g)=>a+g.ot,0)),T(gs.reduce((a,g)=>a+g.worked,0)),T(gs.reduce((a,g)=>a+g.wh,0))]]),[18,14,12,12,12,12,12,12,16]);
  const cs=Array.from(new Set(st.map(t=>t.emp.sup||'غير محدد'))).sort((a,b)=>a==='غير محدد'?1:b==='غير محدد'?-1:a.localeCompare(b,'ar'));
  const cg=cs.map(k=>st.filter(t=>(t.emp.sup||'غير محدد')===k));
  const cf=(g,f)=>g.reduce((a,t)=>a+f(t),0);
  add('إجماليات المقاولين',head.concat([['اسم المقاول (شركة التوريد)','عدد العاملين','أيام الحضور','أيام الغياب','ساعات العمل','الساعات المحتسبة','الراتب']],
    cg.map((g,i)=>[cs[i],g.length,cf(g,t=>t.present),cf(g,t=>t.absent),T(cf(g,t=>t.worked)),T(cf(g,t=>t.pays?t.pm:0)),M(cf(g,t=>t.amt))]),
    [['الإجمالي',hcN(st),sm(t=>t.present),sm(t=>t.absent),T(sm(t=>t.worked)),T(sm(t=>t.pays?t.pm:0)),M(sm(t=>t.amt))]]),[30,12,12,12,14,16,14]);
  const D=[];for(let i=rg[0];i<=rg[1];i++)D.push(i);
  const h3=['م','العامل','الوظيفة / المهنة','المشروع','اسم المقاول (شركة التوريد)','النظام'].concat(D,['إجمالي الساعات','الساعات المحتسبة','سعر الساعة','الراتب']);
  const r3=st.map((t,i)=>[i+1,(hideId()?'—':t.emp.name),profOf(t.emp)||'—',pjOfT(t),t.emp.sup||'—',payLabel(t.emp)+(t.ext?' · خارجية':'')].concat(D.map(d=>{const x=t.dm[d-1];return x&&x.m>0?T(x.m):(x&&x.k==='absent'?'غ':(x&&(x.k==='leave'||x.k==='sick')?'إ':(x&&x.k==='mission'?'م':(x&&x.k==='travel'?'س':''))))}),[T(t.tot),t.pays?T(t.pm):'—',t.rate?M(t.rate):'—',t.pays?M(t.amt):'—']));
  const g3=['','الإجمالي','','','',''].concat(D.map(d=>{const v=sm(t=>(t.dm[d-1]&&t.dm[d-1].m)||0);return v?T(v):''}),[T(sm(t=>t.tot)),T(sm(t=>t.pays?t.pm:0)),'',M(sm(t=>t.amt))]);
  add('كشف الساعات اليومية',head.concat([h3],r3,[g3],[[],['غ = غياب، إ = إجازة، م = مأمورية، س = سفر. العمالة الخارجية: الراتب = الساعات المحتسبة × سعر الساعة (الجمعة ×'+(S.cfg.fmult||2)+'). الأيام القادمة لا تُحسب.']]),[5,28,16,22,14].concat(D.map(()=>6),[12,14,10,12]),[r3.length,h3.length]);
  wb.Workbook={Views:[{RTL:true}]};
  try{
    const out=X.write(wb,{type:'array',bookType:'xlsx'}),blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    if(!DL){toast('التنزيل غير متاح في هذا العرض');return}
    await DL.save({filename:'monthly-attendance-'+m+(rg[0]>1||rg[1]<31?'_d'+rg[0]+'-'+rg[1]:'')+'.xlsx',data:blob});toast('تم حفظ ملف Excel');
  }catch(e){if(!(e&&e.code==='declined'))toast('تعذر إنشاء ملف Excel')}
}
$('#mXls').addEventListener('click',mXlsx);

/* ---------- meals dispensed log ---------- */
S.mo=S.mo||{days:{}};
let moDateInit=false;
function moFill(){
  const d=$('#moDate').value,x=(S.mo.days||{})[d]||{};
  $('#moB').value=x.b!=null?x.b:'';$('#moL').value=x.l!=null?x.l:'';$('#moD').value=x.d!=null?x.d:'';
}
function renderMealOut(){
  const el=$('#moTbl');if(!el)return;
  if(!moDateInit){const ks=Object.keys(S.punchDocs||{}).sort();$('#moDate').value=ks.length?ks[ks.length-1]:TODAY;moDateInit=true;moFill()}
  try{msrcEnsure()}catch(e){}
  const _gf=$('#gFrom'),_gt=$('#gTo'),days=(S.mo&&S.mo.days)||{},f=_gf?_gf.value:'',t=_gt?_gt.value:'';   /* v2764 */
  const bd=(msrcReady()&&MSRC.data.days)||{},hasB=msrcReady();
  const inR=k=>(!f||k>=f)&&(!t||k<=t),set={};
  Object.keys(days).filter(inR).forEach(k=>set[k]=1);Object.keys(bd).filter(inR).forEach(k=>{const x=bd[k]||{};if((+x.breakfast||0)+(+x.lunch||0)+(+x.dinner||0)>0)set[k]=1});
  const ks=Object.keys(set).sort();
  $('#moSave').disabled=$('#moDel').disabled=isViewer();
  if(!ks.length){el.innerHTML='<span class="muted">لا توجد وجبات مصروفة مسجلة في الفترة المختارة. اختر اليوم وأدخل الأعداد ثم «حفظ الصرف».</span>';return}
  let exp={};try{mealData().byDay.forEach(x=>{exp[x.date]=x})}catch(e){}
  const n=v=>v==null?0:+v||0,T={b:0,l:0,d:0,eb:0,el:0,ed:0,pb:0,pl:0,pd:0};
  const rows=ks.map(k=>{const x=days[k]||{},e=exp[k]||{b:0,l:0,d:0},y=bd[k]||{};T.b+=n(x.b);T.l+=n(x.l);T.d+=n(x.d);T.eb+=e.b;T.el+=e.l;T.ed+=e.d;
    const pb=n(y.breakfast),pl=n(y.lunch),pd=n(y.dinner);T.pb+=pb;T.pl+=pl;T.pd+=pd;
    return [dmy(k)+' · '+parseYmd(k).toLocaleDateString('ar-EG',{weekday:'long'}),n(x.b),n(x.l),n(x.d),n(x.b)+n(x.l)+n(x.d),e.b+e.l+e.d].concat(hasB?[pb,pl,pd,pb+pl+pd,(pb+pl+pd)-(e.b+e.l+e.d)]:['—','—','—','—','—'])});
  const tp=T.pb+T.pl+T.pd;
  rows.push(['الإجمالي',T.b,T.l,T.d,T.b+T.l+T.d,T.eb+T.el+T.ed].concat(hasB?[T.pb,T.pl,T.pd,tp,tp-(T.eb+T.el+T.ed)]:['—','—','—','—','—']));
  const note=hasB?'':'<div class="muted" style="margin-top:6px">'+(MSRC.busy?'جاري قراءة أعداد برنامج الوجبات...':MSRC.err||'أعداد برنامج الوجبات غير متاحة الآن')+'</div>';
  el.innerHTML='<div class="tablebox">'+tbl(['اليوم','فطار مصروف','غداء مصروف','عشاء مصروف','إجمالي المصروف','وجبات حسب الحضور (للمقارنة)','من برنامج الوجبات: فطار','من برنامج الوجبات: غداء','من برنامج الوجبات: عشاء','من برنامج الوجبات: الإجمالي','الفرق (البرنامج − الحضور)'],rows)+'</div>'+note;
}
$('#moDate').addEventListener('change',moFill);
$('#moSave').addEventListener('click',async()=>{
  const d=$('#moDate').value;if(!d){toast('اختر اليوم');return}
  if(!needDb())return;
  const g=id=>{const v=$(id).value;return v===''?0:Math.max(0,Math.round(+v||0))};
  const days=Object.assign({},S.mo.days);days[d]={b:g('#moB'),l:g('#moL'),d:g('#moD')};
  if(await safe(()=>DB.doc('settings/mealsout').set({days:days}))){S.mo={days:days};renderMealOut();toast('تم حفظ الوجبات المصروفة ليوم '+dmy(d))}
});
$('#moDel').addEventListener('click',async()=>{
  const d=$('#moDate').value;if(!d||!(S.mo.days||{})[d]){toast('لا يوجد تسجيل لهذا اليوم');return}
  if(!needDb())return;
  const days=Object.assign({},S.mo.days);delete days[d];
  if(await safe(()=>DB.doc('settings/mealsout').set({days:days}))){S.mo={days:days};moFill();renderMealOut();toast('تم مسح تسجيل اليوم')}
});
['#gFrom','#gTo'].forEach(q=>$(q).addEventListener('change',renderMealOut));

/* ---------- leave balance (company staff + recruitment-company workers) ---------- */
const ENT_DEF=['شركة تطوير','جيهان','صفوة الخليج'];
const entList=()=>Array.isArray(S.plan&&S.plan.ents)?S.plan.ents:ENT_DEF;
const lvElig=e=>!!e&&!!String(e.rc||'').trim();
function rcEnsure(v){const s=$('#eRc');if(!s)return;const ks=entList().slice();if(v&&ks.indexOf(v)<0)ks.push(v);const cur=s.value;s.innerHTML='<option value="">بدون (عمالة خارجية)</option>'+ks.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('');s.value=ks.indexOf(cur)>=0?cur:''}
async function entSave(list){if(!needDb())return;S.plan=Object.assign({jobs:{}},S.plan,{ents:list});await safe(()=>DB.doc('settings/plan').set(S.plan));renderLv()}
function lvDays(from,to){
  let n=0;const hs=(S.events||[]).filter(v=>v.type==='holiday');
  for(let d=from;d<=to;d=addDays(d,1)){if(S.cfg.weekend.indexOf(parseYmd(d).getDay())>=0)continue;if(hs.some(v=>d>=v.from&&d<=v.to))continue;n++}
  return n;
}
const evCal=v=>Math.round((parseYmd(v.to)-parseYmd(v.from))/864e5)+1;
function lvUsed(code){return (S.events||[]).filter(v=>v.type==='leave'&&String(v.code)===String(code)).reduce((a,v)=>a+(v.days!=null?+v.days:lvDays(v.from,v.to)),0)}
const lvBal=e=>(+e.lvb||0)-lvUsed(e.code);
const lvF=n=>String(Math.round(n*100)/100);
function renderLv(){
  const box=$('#lvBox');if(!box)return;
  rcEnsure($('#eRc')?$('#eRc').value:'');
  document.getElementById('entBox').innerHTML=entList().map((k,i)=>'<span class="pill" data-nt="1" style="--c:#0b2136;margin-inline-end:6px">'+esc(k)+' <button class="btn sm" style="padding:0 6px;box-shadow:none" data-entdel="'+i+'">✕</button></span>').join('')+' <input id="entNew" placeholder="'+L2('جهة جديدة','New employer')+'" style="width:140px"> <button class="btn sm" id="entAdd">'+L2('إضافة جهة','Add employer')+'</button>';
  const code=$('#vEmp').value,e=S.emps.find(x=>String(x.code)===String(code)),ty=$('#vType').value,f=$('#vFrom').value,t=$('#vTo').value||f;
  let info='';
  if(ty==='holiday')info=L2('الإجازة الرسمية تسري على كل الموظفين ولا تُخصم من الرصيد.','A public holiday applies to every worker and is not deducted from the balance.');
  else if(e){
    const days=f&&t&&t>=f?(ty==='leave'?lvDays(f,t):evCal({from:f,to:t})):0;
    if(ty==='leave'){
      if(lvElig(e)){const b=lvBal(e);info=L2('رصيد ','Balance for ')+esc(e.name)+L2(': المضاف ',' : added ')+lvF(+e.lvb||0)+L2(' · المستخدم ',' · used ')+lvF(lvUsed(e.code))+L2(' · <b>المتبقي ',' · <b>remaining ')+lvF(b)+L2(' يوم</b>',' day(s)</b>')+(days?L2(' · هذه الإجازة ',' · this leave is ')+days+L2(' يوم (بدون العطلة الأسبوعية والرسمية) ← المتبقي بعدها <b',' day(s), weekly and public holidays excluded, remaining after it <b')+(b-days<0?' style="color:#c2332b"':'')+'>'+lvF(b-days)+'</b>':'')}
      else info=esc(e.name)+L2(': لا يوجد رصيد إجازات (الرصيد للمعينين تحت جهات التعيين فقط). ستُسجل الإجازة بدون خصم.',': no leave balance (the balance is for salaried staff under the employers list only). The leave will be recorded without deduction.');
    }else if(days)info=L2('المدة ','Duration ')+days+L2(' يوم (من ',' day(s), from ')+dmy(f)+L2(' إلى ',' to ')+dmy(t)+').';
  }
  const el=document.getElementById('lvInfo');if(el)el.innerHTML=info;
  const el2=document.getElementById('lvTbl'),list=activeEmps().filter(lvElig);
  const sel=document.getElementById('lvEmp'),cur=sel.value;
  sel.innerHTML='<option value="*">'+L2('كل المعينين','All salaried')+'</option>'+list.map(x=>'<option value="'+esc(x.code)+'">'+esc(x.name)+' ('+esc(x.code)+')</option>').join('');
  sel.value=Array.from(sel.options).some(o=>o.value===cur)?cur:'*';
  const q=(($('#lvQ')||{}).value||'').trim().toLowerCase(),all=activeEmps(),comp=x=>String(x.rc||x.sup||'').trim();
  const rows=all.filter(x=>!q||[x.code,x.name,comp(x)].some(v=>String(v==null?'':v).toLowerCase().indexOf(q)>=0)).sort((a,b)=>(lvElig(b)-lvElig(a))||__cc(a,b));
  const cnt=document.getElementById('lvCnt');if(cnt)cnt.textContent=rows.length+L2(' من ',' of ')+all.length+L2(' موظف',' workers');
  el2.innerHTML=rows.length?'<div class="tablebox"><table><thead><tr><th>الكود</th><th>الاسم</th><th>الشركة / الجهة</th><th>الرصيد المضاف</th><th>المستخدم</th><th>المتبقي</th></tr></thead><tbody>'+rows.map(x=>{const u=lvUsed(x.code);if(!lvElig(x))return '<tr><td>'+esc(x.code)+'</td><td data-nt="1">'+esc(x.name)+'</td><td data-nt="1">'+esc(comp(x)||'—')+'</td><td>—</td><td>'+lvF(u)+'</td><td class="muted">لا يوجد رصيد</td></tr>';const b=lvBal(x);return '<tr><td>'+esc(x.code)+'</td><td data-nt="1">'+esc(x.name)+'</td><td data-nt="1">'+esc(L2('جهة التعيين: ','Employer: ')+x.rc)+'</td><td>'+lvF(+x.lvb||0)+'</td><td>'+lvF(u)+'</td><td><b'+(b<0?' style="color:#c2332b"':'')+'>'+lvF(b)+'</b></td></tr>'}).join('')+'</tbody></table></div>':'<div class="muted">لا توجد نتائج.</div>';
}
['#vEmp','#vType','#vFrom','#vTo'].forEach(q=>$(q).addEventListener('change',renderLv));
$('#lvQ').addEventListener('input',renderLv);
$('#lvGo').addEventListener('click',async()=>{
  if(!needDb())return;
  const n=+$('#lvAdd').value;if(!n||isNaN(n)){toast(L2('أدخل عدد الأيام المطلوب إضافتها','Type how many days to add'));return}
  const w=$('#lvEmp').value,list=activeEmps().filter(lvElig).filter(e=>w==='*'||String(e.code)===w);
  if(!list.length){toast(L2('لا يوجد موظفون مستحقون للرصيد','No workers are eligible for a balance'));return}
  for(const e of list){if(!await safe(()=>DB.collection('employees').doc(e.id).update({lvb:Math.round(((+e.lvb||0)+n)*100)/100})))return}
  $('#lvAdd').value='';toast(L2('تمت زيادة الرصيد ','Added ')+lvF(n)+L2(' يوم لـ ',' day(s) to ')+list.length+L2(' موظف',' workers'));
});

document.addEventListener('click',e=>{
  const d=e.target.closest('[data-entdel]');
  if(d){const l=entList().slice();l.splice(+d.dataset.entdel,1);entSave(l);return}
  if(e.target.closest('#entAdd')){const n=($('#entNew').value||'').trim();if(!n)return;const l=entList().slice();if(l.indexOf(n)>=0){toast(L2('الجهة موجودة بالفعل','That employer is already in the list'));return}l.push(n);entSave(l)}
});

/* ---------- contractor invoice: approval workflow (draft -> reviewed -> approved) ---------- */
const isAdminUser=()=>{try{return !!(AUTH.user&&AUTH.user.role==='admin')}catch(e){return false}};
const invApvList=()=>{try{const T=window.__ik&&window.__ik.ST;const a=T&&T.d&&T.d['settings/perms'];if(a&&Array.isArray(a.invapv)&&a.invapv.length)return a.invapv;const b=T&&T.c&&T.c.settings&&T.c.settings.perms;if(b&&Array.isArray(b.invapv)&&b.invapv.length)return b.invapv}catch(e){}return (S.pm&&Array.isArray(S.pm.invapv))?S.pm.invapv:[]};
const canApvInv=()=>isAdminUser()||invApvList().indexOf((AUTH.user&&AUTH.user.u)||'')>=0;
function syncInvPerm(){try{document.body.classList.toggle('invapv',canApvInv())}catch(e){}}
const invSt=x=>x&&(x.st==='approved'||x.apv==='approved')?'approved':(x&&x.st==='reviewed'?'reviewed':'draft');
const invStLbl=s=>s==='approved'?'معتمدة':(s==='reviewed'?'للمراجعة':'مسودة');
const invStColor=s=>s==='approved'?'#1f7a45':(s==='reviewed'?'#0b2136':'#8a6d00');
const invStOf=x=>typeof x==='string'?(x==='approved'||x==='reviewed'||x==='draft'?x:invSt({apv:x})):invSt(x);
const apvLabel=x=>invStLbl(invStOf(x));
function apvPill(x){const s=invStOf(x);return '<span class="pill" style="--c:'+invStColor(s)+'">'+invStLbl(s)+'</span>'}
const apvStamp=rec=>{const s=invSt(rec);if(s!=='approved')return '';const d=String(rec.apvAt||rec.stAt||'').slice(0,10);return (rec.apvBy?'اعتمدها '+esc(rec.apvBy):'')+(d?' · '+dmy(d):'')};
function invApvLine(){
  const el=document.getElementById('iApv');if(!el)return;
  const d=invData(),rec=invFind('contractor',d.name,d.from,d.to)[0];
  if(!rec){el.innerHTML='<span class="muted">لم تُصدر فاتورة لهذه الفترة بعد. أصدرها أولاً (إصدار وتحميل PDF) ثم أرسلها للمراجعة.</span>';return}
  const s=invSt(rec),id=esc(rec.id);let act='';
  if(s==='draft')act='<button class="btn sm" data-ist="reviewed|'+id+'">إرسال للمراجعة</button>';
  else if(s==='reviewed')act=(canApvInv()?'<button class="btn sm primary" data-ist="approved|'+id+'">اعتماد وقفل الفاتورة</button> ':'<span class="muted">بانتظار الاعتماد</span> ')+'<button class="btn sm" data-ist="draft|'+id+'">إرجاع لمسودة</button>';
  else act=isAdminUser()?'<button class="btn sm danger" data-ist="draft|'+id+'" data-rev="1">إلغاء الاعتماد</button>':'<span class="muted">الفاتورة معتمدة ومقفولة</span>';
  el.innerHTML='الفاتورة <b>'+esc(rec.no)+'</b> — الحالة: '+apvPill(s)+' '+(s==='approved'&&apvStamp(rec)?'<span class="muted">('+apvStamp(rec)+')</span> ':'')+(rec.sentAt?'· أُرسلت للمراجعة '+dmy(String(rec.sentAt).slice(0,10))+(rec.sentTo?' إلى '+esc(rec.sentTo):'')+' ':'')+act;
}
function invApplyLock(){
  try{syncInvPerm()}catch(e){}
  const d=invData();let rec=null;try{rec=invFind('contractor',d.name,d.from,d.to)[0]}catch(e){}
  const lock=!!(rec&&invSt(rec)==='approved');
  ['iSup','iMeals','iName','iFrom','iTo','iVat','iDedAdd','iPdf','iDraft','iSend'].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=lock});
  const bx=document.getElementById('iDedBox');
  if(bx)[].forEach.call(bx.querySelectorAll('input,select,button'),el=>{el.disabled=lock});
  const el=document.getElementById('iApv');if(!el||!el.parentNode)return;
  let w=document.getElementById('iLockBanner');
  if(lock&&!w){
    w=document.createElement('div');w.id='iLockBanner';
    w.style.cssText='background:#eef7f1;border:1px solid #1f7a45;color:#14532d;padding:8px 12px;border-radius:10px;margin:0 0 8px;font-size:13px;font-weight:700';
    w.textContent='الفاتورة معتمدة ومقفولة: لا يمكن تعديل بياناتها ولا إصدار فاتورة أخرى لنفس الفترة. إلغاء الاعتماد من صلاحية المدير فقط وهو مسجّل بالاسم والتاريخ.';
    el.parentNode.insertBefore(w,el);
  }else if(!lock&&w)w.remove();
}
async function invSetSt(id,st,revoke){
  const rec=(S.invs||[]).find(x=>x.id===id);if(!rec){toast('الفاتورة غير موجودة');return}
  const cur=invSt(rec);if(cur===st){toast('الحالة كما هي');return}
  if(st==='approved'&&!canApvInv()){toast('حسابك لا يملك صلاحية اعتماد الفواتير');return}
  if(cur==='approved'&&!isAdminUser()){toast('إلغاء الاعتماد من صلاحية المدير فقط');return}
  const who=(AUTH.user&&AUTH.user.u)||'',at=new Date().toISOString(),note=revoke?'revoke':'';
  const hist=(Array.isArray(rec.hist)?rec.hist.slice(-19):[]).concat([{st:st,by:who,at:at,note:note}]);
  const up=Object.assign({},rec,{st:st,hist:hist,stBy:who,stAt:at,
    apv:st==='approved'?'approved':'',
    apvBy:st==='approved'?who:(rec.apvBy||''),
    apvAt:st==='approved'?at:(rec.apvAt||'')});
  const tok=(window.IK&&IK.token&&IK.token())||TOKEN||'';
  let ok=false;
  let miss=false;
  if(tok){try{const r=await IK.rpc('att_inv_apv',{p_token:tok,p_id:id,p_st:st,p_note:note});
    if(r&&r.ok){ok=true;if(r.ver&&window.IK&&IK.setVer)try{IK.setVer(r.ver)}catch(e){}
      if(r.inv&&typeof r.inv==='object')Object.assign(up,r.inv)}
    else if(r&&r.err==='perm'){toast('لا تملك صلاحية اعتماد الفواتير');return}
  }catch(e){miss=true}}
  if(!ok){
    if(!isAdminUser()){toast(miss?'الاعتماد يحتاج تفعيلاً على الخادم أولاً. أبلغ المدير.':'تعذر حفظ الاعتماد. تأكد من الاتصال وحاول مرة أخرى.');return}
    if(!await safe(()=>DB.collection('invoices').doc(id).set(up)))return;
  }
  S.invs=(S.invs||[]).map(x=>x.id===id?up:x);
  renderInvLog();renderInv();renderMeal();
  toast(st==='approved'?'تم اعتماد الفاتورة وقفلها':(st==='reviewed'?'تم إرسال الفاتورة للمراجعة':(revoke?'تم إلغاء الاعتماد (مسجّل بالاسم والتاريخ)':'تم إرجاع الفاتورة لمسودة')));
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-ist]');if(!b)return;
  const p=String(b.dataset.ist||'').split('|');if(p.length<2)return;
  invSetSt(p[1],p[0],b.dataset.rev==='1');
});
function invXlsFile(rec){
  if(!window.XLSX)return null;
  const X=XLSX,wb=X.utils.book_new();
  const rows=[['فاتورة مقاول - '+(rec.name||'—')],['رقم الفاتورة',rec.no],['الفترة','من '+dmy(rec.from)+' إلى '+dmy(rec.to)],['تاريخ الإصدار',dmy(String(rec.issuedAt).slice(0,10))],['الحالة',invStLbl(invSt(rec))],['اعتماد الفاتورة',invSt(rec)==='approved'?((rec.apvBy||'—')+' — '+dmy(String(rec.apvAt||'').slice(0,10))):'—'],[],
    ['المهنة','الساعات','سعر الساعة (ريال)','الإجمالي (ريال)']].concat((rec.lines||[]).map(l=>[l.job,l.h,l.rate,l.tot]));
  rows.push(['الإجمالي قبل الضريبة','','',rec.sub]);
  if(rec.meal)rows.push([rec.meal.label,'','',rec.meal.val]);
  rows.push(['الضريبة '+rec.pct+'%','','',rec.vat]);
  rows.push(['الإجمالي شامل الضريبة','','',rec.total]);
  const ws=X.utils.aoa_to_sheet(rows.map(function(r){return r.map(xlLbl)}));ws['!cols']=[{wch:30},{wch:14},{wch:16},{wch:16}];
  X.utils.book_append_sheet(wb,ws,xlLbl('فاتورة المقاول'));
  wb.Workbook={Views:[{RTL:true}]};
  const out=X.write(wb,{type:'array',bookType:'xlsx'});
  return new File([out],'invoice-'+String(rec.no).replace(/[^\w-]+/g,'_')+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
let GRAB=null;
async function pdfFileOf(rec){
  GRAB=[];try{await sendPdf(invWrap(invHtml(recToD(rec))),'invoice-'+rec.no+'.pdf',false,true)}finally{}
  const f=(GRAB||[])[0];GRAB=null;return f;
}
function mailBody(rec){
  const h=(rec.lines||[]).reduce((a,l)=>a+(+l.h||0),0);
  return ['السلام عليكم،','','مطلوب اعتماد فاتورة المقاول التالية:','',
    'المقاول: '+(rec.name||'—'),
    'رقم الفاتورة: '+rec.no,
    'الفترة: من '+dmy(rec.from)+' إلى '+dmy(rec.to),
    'إجمالي الساعات: '+String(Math.round(h*100)/100),
    'الإجمالي قبل الضريبة: '+money(rec.sub)+' ريال',
    'الضريبة '+rec.pct+'%: '+money(rec.vat)+' ريال',
    'الإجمالي شامل الضريبة: '+money(rec.total)+' ريال',
    'الحالة الحالية: '+invStLbl(invSt(rec)),'',
    'الملفات المرفقة: نسخة PDF ونسخة Excel من الفاتورة.','',
    'وبعد المراجعة يُرجى الرد بالاعتماد.','شكراً'].join('\n');
}
async function invSendApproval(){
  const d=invData();
  if(!d.lines.length){toast(invWhy(d));return}
  const mgr=String((S.cfg&&S.cfg.mgr)||'').trim();
  if(!mgr){toast('أدخل بريد المدير أولاً ثم اضغط «إرسال للاعتماد»');const el=document.getElementById('iMgr');if(el)el.focus();return}
  const rec=invFind('contractor',d.name,d.from,d.to)[0];
  if(!rec){toast('أصدر الفاتورة أولاً (إصدار وتحميل PDF) ثم أرسلها للاعتماد');return}
  const btn=document.getElementById('iSend');const lbl=btn.textContent;btn.disabled=true;btn.textContent='جاري تجهيز الملفات...';
  try{
    const pdf=await pdfFileOf(rec);
    const xls=invXlsFile(rec);
    const files=[pdf,xls].filter(Boolean);
    const subj='اعتماد فاتورة مقاول '+rec.no+' — '+(rec.name||'');
    const body=mailBody(rec)+recLine(invReconData(d));
    const cc=String((S.cfg&&S.cfg.cco)||'').trim();
    let shared=false;
    if(files.length&&navigator.canShare&&navigator.canShare({files:files})){
      try{await navigator.share({files:files,title:subj,text:body});shared=true}catch(err){if(err&&err.name==='AbortError'){btn.disabled=false;btn.textContent=lbl;return}}
    }
    if(!shared){
      if(DL){for(const f of files){try{await DL.save({filename:f.name,data:f})}catch(err){if(err&&err.code==='declined')break}}}
      else toast('التنزيل غير متاح في هذا العرض');
    }
    const up=Object.assign({},rec,{apv:rec.apv||'',sentAt:new Date().toISOString(),sentTo:mgr,sentCc:cc||'',sentBy:AUTH.user?AUTH.user.u:''});
    if(await safe(()=>DB.collection('invoices').doc(rec.id).set(up))){S.invs=(S.invs||[]).map(x=>x.id===rec.id?up:x);renderInvLog();renderInv()}
    const out=document.getElementById('iMailOut');
    const mailto='mailto:'+encodeURIComponent(mgr)+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body)+(cc?'&cc='+encodeURIComponent(cc):'');
    if(out)out.innerHTML='<div class="card" style="margin-top:10px;border-inline-start:5px solid '+(shared?'#1f7a45':'#b36b00')+'">'+
      '<div style="font-weight:700;margin-bottom:6px">'+(shared?'تم تجهيز الملفات ومشاركتها':'تم تنزيل الملفين (PDF و Excel)')+'</div>'+
      '<p class="muted" style="font-size:13px;margin:0 0 8px">'+(shared?'اختر تطبيق البريد من قائمة المشاركة، والملفات مرفقة تلقائياً.':'الملفات محفوظة في جهازك. افتح البريد وأرفق الملفين، أو استخدم زر «فتح البريد» ثم أرفقهما.')+'</p>'+
      '<div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn primary" href="'+mailto+'" target="_blank" rel="noopener">فتح البريد (إلى '+esc(mgr)+(cc?' + نسخة '+esc(cc):'')+')</a><button class="btn" id="iMailCopy">نسخ نص الرسالة</button></div>'+
      '<textarea id="iMailTxt" readonly style="width:100%;height:120px;margin-top:8px;font-size:12px;direction:rtl">'+esc(body)+'</textarea></div>';
    const cp=document.getElementById('iMailCopy');
    if(cp)cp.addEventListener('click',()=>copyText(body));
    toast(shared?'تم تجهيز الفاتورة للمشاركة':'تم تنزيل الملفين. أرفقهما بالبريد');
  }finally{btn.disabled=false;btn.textContent=lbl}
}

/* ---------- v7: staff document expiry alerts (60 days) ---------- */
const EXP_DAYS=60;
const EXP_L={iqexp:'انتهاء الإقامة',ctexp:'انتهاء العقد'};
function expRows(){
  const out=[];
  activeEmps().forEach(e=>{
    if(e.kind==='ext')return;
    [['iqx','iqexp'],['ctx','ctexp'],['pmx','pmexp'],['scx','scexp']].concat((S.expx||[]).map(x=>['exp_'+x.id,'expx',x.ar])).forEach(f=>{
      const d=e[f[0]];if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return;if((f[0]==='iqx'||f[0]==='pmx')&&isSau(e))return;
      const left=daysBetween(TODAY,d);
      if(left<=EXP_DAYS)out.push({e:e,type:f[1],date:d,left:left,f:f[0],label:f[2]});
    });
  });
  return out;
}
function expReason(x){return x.left<0?'انتهت منذ '+(-x.left)+' يوم ('+dmy(x.date)+')':(x.left===0?'تنتهي اليوم ('+dmy(x.date)+')':'تنتهي بعد '+x.left+' يوم ('+dmy(x.date)+')')}

/* ---------- v7: planned vs actual workforce per project ---------- */
const projOf=e=>String(e.proj||'').trim()||'غير محدد';
const pvaPlan=()=>((S.plan&&S.plan.proj)||{});
async function pvaSave(k,v){
  if(!needDb())return;
  const pj=Object.assign({},pvaPlan());
  if(v===''||isNaN(+v))delete pj[k];else pj[k]=Math.max(0,+v);
  S.plan=Object.assign({jobs:{}},S.plan,{proj:pj});
  await safe(()=>DB.doc('settings/plan').set(S.plan));
  renderPva();
}
function pvaData(m){
  const st=monthStats(m,null,[1,31]);
  const days=monthDays(m).filter(d=>dayIdx[d]);
  const last=days.length?days[days.length-1]:'';
  const g={};
  st.forEach(t=>{
    const k=projOf(t.emp),o=g[k]=g[k]||{k:k,n:0,sum:0,last:0};
    if(!isExcl(t.emp))o.n++;
    days.forEach(d=>{const x=t.dm[+d.slice(8)-1];if(x&&x.k==='present'){o.sum++;if(d===last)o.last++}});
  });
  Object.keys(pvaPlan()).forEach(k=>{if(!g[k])g[k]={k:k,n:0,sum:0,last:0}});
  const rows=Object.keys(g).map(k=>{const o=g[k],pl=pvaPlan()[k],avg=days.length?Math.round(o.sum/days.length*10)/10:0;return{k:k,n:o.n,plan:pl,avg:avg,last:o.last,diff:pl!=null?Math.round((avg-pl)*10)/10:null}}).sort((a,b)=>b.n-a.n);
  return{rows:rows,days:days.length,lastDay:last};
}
function renderPva(){
  const box=document.getElementById('pvaBox');if(!box)return;
  if(box.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  const m=$('#mMonth').value;if(!m)return;
  const d=pvaData(m);
  box.innerHTML='<div style="font-weight:700;margin-bottom:4px">المخطط مقابل الفعلي حسب المشروع</div><p class="muted" style="font-size:12.5px;margin:0 0 8px">المخطط: عدد العمال اليومي المطلوب، تكتبه أنت لكل مشروع (فارغ حتى تدخله). الفعلي: متوسط الحضور يومياً في الأيام التي بها بصمات ('+d.days+' يوم)'+(d.lastDay?'، وآخر يوم '+dmy(d.lastDay):'')+'. المشروع يُحدد من بيانات الموظف (حقل المشروع).</p>'
   +(d.rows.length?'<div class="tablebox"><table><thead><tr><th>المشروع</th><th>عدد المسجلين</th><th>المخطط (عامل/يوم)</th><th>الفعلي (متوسط يومي)</th><th>حاضر آخر يوم</th><th>الفرق (فعلي − مخطط)</th></tr></thead><tbody>'
   +d.rows.map(r=>'<tr><td>'+esc(r.k)+'</td><td>'+r.n+'</td><td><input type="number" min="0" step="1" inputmode="numeric" style="width:90px" data-pva="'+esc(r.k)+'" value="'+(r.plan!=null?r.plan:'')+'" placeholder="أدخل"></td><td>'+r.avg+'</td><td>'+r.last+'</td><td>'+(r.diff==null?'<span class="muted">—</span>':'<b style="color:'+(r.diff<0?'#c2332b':'#1f7a45')+'">'+(r.diff>0?'+':'')+r.diff+'</b>')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="muted">لا توجد بيانات.</div>');
}
document.addEventListener('change',e=>{const i=e.target.closest('[data-pva]');if(i)pvaSave(i.dataset.pva,i.value.trim())});

/* ---------- v8: estimated vs actual project cost (actual = issued invoices) ---------- */
const PEST_TK='_total';
function pestAll(){return (S.plan&&S.plan.est)||{}}
function pestRec(k){const a=pestAll();return (a&&a[k])||{}}
function pestInvList(){
  const out=[];
  (S.invs||[]).forEach(x=>{
    if(!x||x.type!=='contractor')return;
    const pj=String(x.proj||'').trim();if(!pj)return;
    out.push({proj:pj,no:x.no||x.id||'',from:String(x.from||''),to:String(x.to||''),sub:+x.sub||0,vat:+x.vat||0,pct:(x.pct==null||x.pct==='')?null:+x.pct,total:+x.total||0,st:invSt(x)});
  });
  return out;
}
function pestEstOf(k,m){
  const r=pestRec(k),t=r[PEST_TK];
  if(t!=null&&t!==''&&!isNaN(+t))return{used:+t,basis:'total',months:0};
  let sum=0,n=0;
  Object.keys(r).forEach(key=>{
    if(!/^\d{4}-\d{2}$/.test(key))return;
    if(m&&key>m)return;
    const v=r[key];
    if(v!=null&&v!==''&&!isNaN(+v)){sum+=+v;n++}
  });
  return n?{used:sum,basis:'months',months:n}:{used:null,basis:null,months:0};
}
const pestGross=x=>{const s=+x.sub||0,p=(x.pct==null)?null:+x.pct;
  if(p!=null&&isFinite(p))return Math.round(s*(1+p/100)*100)/100;
  return Math.round((s+(+x.vat||0))*100)/100;};
function pestData(m){
  const g={},est=pestAll();
  const row=k=>g[k]=g[k]||{k:k,n:0,h:0,invN:0,inv:0,from:'',to:'',noRate:0,sal:0};
  monthStats(m,null,[1,31]).forEach(t=>{const o=row(pjOfT(t));o.n++;o.h+=t.tot;if(t.pays){if(!(t.rate>0))o.noRate++}else o.sal++});
  try{pjActive().forEach(p=>row(p.name))}catch(e){}
  Object.keys(est).forEach(k=>{if(est[k])row(k)});
  const invs=pestInvList();
  invs.forEach(x=>{
    const o=row(x.proj);o.inv+=pestGross(x);o.invN++;
    if(x.from&&(!o.from||x.from<o.from))o.from=x.from;
    if(x.to&&(!o.to||x.to>o.to))o.to=x.to;
  });
  const rows=Object.keys(g).map(k=>{
    const o=g[k],e=pestEstOf(k,m),r=pestRec(k);
    o.estAll=(r[PEST_TK]==null||r[PEST_TK]==='')?null:+r[PEST_TK];
    o.estMon=(r[m]==null||r[m]==='')?null:+r[m];
    o.estUsed=e.used;o.basis=e.basis;o.estMonths=e.months;
    return o;
  }).sort((a,b)=>{
    const la=(a.invN>0||a.estAll!=null||a.estMon!=null)?0:1,lb=(b.invN>0||b.estAll!=null||b.estMon!=null)?0:1;
    return (la-lb)||(b.inv-a.inv)||String(a.k).localeCompare(String(b.k));
  });
  const tot=rows.reduce((a,r)=>{a.inv+=r.inv;a.invN+=r.invN;a.n+=r.n;a.h+=r.h;if(r.invN>0)a.withInv++;if(r.estUsed!=null){a.est+=r.estUsed;a.withEst++}return a},{inv:0,invN:0,est:0,withInv:0,withEst:0,n:0,h:0});
  const noProj=(S.invs||[]).filter(x=>x&&x.type==='contractor'&&!String(x.proj||'').trim()).length;
  let rec={reg:0,shown:0,dropped:0,extra:0};
  try{const all=monthStats(m,null,[1,31],true),shownN=monthStats(m,null,[1,31]).length;
    const reg=activeEmps().length;
    rec={reg:reg,shown:shownN,dropped:Math.max(0,all.length-shownN),extra:Math.max(0,all.length-reg)}}catch(e){}
  return {m:m,rows:rows,tot:tot,noProj:noProj,rec:rec};
}
let pestBusy=false,pestArm=null;
const pestDk=(k,f)=>k+'|'+(f||'month');
function pestDevId(){try{return localStorage.getItem('did')||''}catch(e){return ''}}
function pestLocalSync(plan){
  try{S.plan=Object.assign({jobs:{}},plan||{})}catch(e){}
  try{if(window.__ik&&__ik.ST){__ik.ST.c.settings=__ik.ST.c.settings||{};__ik.ST.c.settings.plan=JSON.parse(JSON.stringify(plan));__ik.ST.d['settings/plan']=JSON.parse(JSON.stringify(plan))}}catch(e){}
}
async function pestState(){
  const r=await window.IK.rpc('att_get',{p_token:window.IK.token(),p_dev:pestDevId()});
  if(!r||!r.ok)throw new Error('read');
  return r;
}
/* write the estimate into a FRESH server copy and push it directly, so a stale local cache can never drop other projects' estimates */
function pestCanEdit(){try{return window.IK&&window.IK.role&&window.IK.role()==='admin'}catch(e){return false}}
async function pestWrite(k,keys,vals){
  if(!pestCanEdit())throw new Error('forbidden');   /* same rule as the app: estimates are an admin-only document */
  let last='err';
  for(let attempt=0;attempt<2;attempt++){
    const st=await pestState();
    const data=st.data||{};
    const plan=Object.assign({},(data.d&&data.d['settings/plan'])||{});
    const all=Object.assign({},plan.est||{});
    const row=Object.assign({},all[k]||{});
    for(let i=0;i<keys.length;i++){const v=vals[i];if(v==null)delete row[keys[i]];else row[keys[i]]=v}
    if(Object.keys(row).length)all[k]=row;else delete all[k];
    plan.est=all;
    data.c=data.c||{};data.d=data.d||{};
    data.c.settings=data.c.settings||{};
    data.c.settings.plan=JSON.parse(JSON.stringify(plan));
    data.d['settings/plan']=JSON.parse(JSON.stringify(plan));
    const put=await window.IK.rpc('att_put',{p_token:window.IK.token(),p_data:data,p_ver:st.ver});
    if(put&&put.ok){window.IK.setVer(put.ver);return plan}
    last=(put&&put.err)||'err';
    if(last!=='stale')break;
  }
  throw new Error(last);
}
async function pestVerify(k,key,want){
  const st=await pestState();
  const plan=(st.data&&st.data.d&&st.data.d['settings/plan'])||{};
  const got=((plan.est||{})[k]||{})[key];
  if(want==null)return got==null||got==='';
  return got!=null&&got!==''&&Math.abs(+got-want)<0.005;
}
const pestFailMsg=()=>L2('لم يثبت الرقم على السيرفر، أعد المحاولة','The number did not stick on the server, try again');
async function pestSaveOne(k,field,v,silent){
  if(!needDb())return false;
  if(!pestCanEdit()){if(!silent)toast(L2('تعديل التقديرات من حساب المدير فقط','Only an admin account can edit the estimates'));return false}
  if(pestBusy){if(!silent)toast(L2('جاري الحفظ…','Saving…'));return false}
  const key=field==='total'?PEST_TK:$('#mMonth').value;
  const want=(v==null||String(v).trim()===''||isNaN(+v))?null:Math.max(0,+v);
  const cur=pestRec(k)[key];
  if(want==null&&(cur==null||cur===''))return true;                    /* empty box, nothing stored: nothing to do */
  if(want==null){if(!silent){toast(L2('الخانة فارغة — الرقم المحفوظ كما هو. استخدم «مسح» لإزالته','The box is empty - the saved number is unchanged. Use "Clear" to remove it'));renderPest()}return true}
  if(cur!=null&&cur!==''&&Math.abs(+cur-want)<0.005){if(!silent)renderPest();return true}   /* unchanged */
  pestBusy=true;
  let plan=null,confirmed=false;
  try{
    const okk=await safe(async function(){plan=await pestWrite(k,[key],[want])});
    if(okk){try{confirmed=await pestVerify(k,key,want)}catch(e){confirmed=false}}
  }finally{pestBusy=false}
  if(confirmed&&plan)pestLocalSync(plan);
  if(!silent)toast(confirmed?L2('تم حفظ التقدير','Estimate saved'):pestFailMsg());
  if(!silent)renderPest();
  return confirmed;
}
async function pestFlush(silent){
  if(pestBusy){if(!silent)toast(L2('جاري الحفظ…','Saving…'));return false}
  const ins=Array.prototype.slice.call(document.querySelectorAll('[data-pest]'));
  const m=$('#mMonth').value,jobs=[];
  ins.forEach(function(i){
    const k=i.dataset.pest,f=i.dataset.pestf||'month',key=f==='total'?PEST_TK:m;
    const v=i.value,cur=pestRec(k)[key];
    if(String(v).trim()==='')return;                                   /* an empty box never overwrites a stored number */
    if(cur!=null&&cur!==''&&Math.abs(+cur-+v)<0.005)return;            /* unchanged */
    jobs.push({k:k,key:key,v:Math.max(0,+v)});
  });
  if(!jobs.length){if(!silent){toast(L2('لا يوجد تغيير في التقديرات','No change in the estimates'));renderPest()}return true}
  pestBusy=true;let plan=null,bad=0;
  try{
    for(const j of jobs){
      let one=null,okk=false;
      try{okk=await safe(async function(){one=await pestWrite(j.k,[j.key],[j.v])})}catch(e){okk=false}
      let conf=false;
      if(okk){try{conf=await pestVerify(j.k,j.key,j.v)}catch(e){conf=false}}
      if(conf&&one)plan=one;else bad++;
    }
  }finally{pestBusy=false}
  if(plan)pestLocalSync(plan);
  renderPest();
  if(!silent)toast(bad?pestFailMsg():L2('تم حفظ التقديرات','Estimates saved'));
  return bad===0;
}
async function pestClear(k){
  if(!needDb())return;
  if(!pestCanEdit()){toast(L2('تعديل التقديرات من حساب المدير فقط','Only an admin account can edit the estimates'));return}
  if(pestBusy){toast(L2('جاري الحفظ…','Saving…'));return}
  const m=$('#mMonth').value;
  pestBusy=true;let plan=null,conf=false;
  try{
    const okk=await safe(async function(){plan=await pestWrite(k,[PEST_TK,m],[null,null])});
    if(okk){try{conf=await pestVerify(k,PEST_TK,null)}catch(e){conf=false}}
  }finally{pestBusy=false}
  if(conf&&plan)pestLocalSync(plan);
  renderPest();
  toast(conf?L2('تم مسح التقدير','Estimate cleared'):pestFailMsg());
}
const PEST_CSS='<style>'
 +'.pestLeg{display:flex;gap:14px;align-items:center;font-size:11.5px;color:#5b6b80;margin:2px 0 8px;flex-wrap:wrap}'
 +'.pestSw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline-end:5px}'
 +'.pestC{display:grid;grid-template-columns:150px 1fr;gap:2px 12px;align-items:center;padding:7px 0;border-bottom:1px dashed #e3e9f1}'
 +'.pestC .nm{font-size:12.5px;font-weight:700;overflow-wrap:anywhere}'
 +'.pestR{display:flex;align-items:center;gap:8px;margin:3px 0}'
 +'.pestR .lb{font-size:11px;color:#5b6b80;width:52px;flex:none}'
 +'.pestR .tr{flex:1;height:12px;background:#e7e1d3;border-radius:3px;overflow:hidden;min-width:40px}'
 +'.pestR .br{height:12px;border-radius:3px}'
 +'.pestR .vl{font-size:11px;color:#33475e;flex:none;direction:ltr;text-align:left;min-width:86px}'
 +'@media(max-width:560px){.pestC{grid-template-columns:1fr;gap:2px}.pestR .lb{width:44px}.pestR .vl{min-width:74px;font-size:10.5px}}'
 +'@media print{.pestC,.pestR .br,.pestSw{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'
 +'</style>';
function pestEnt(v){
  return String(v==null?'':v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})
    .replace(/[^\x00-\x7F]/g,function(c){return '&#'+c.charCodeAt(0)+';'});
}
function pestChartHtml(d,EN){
  const rows=d.rows.filter(function(r){return r.estUsed!=null||r.invN>0});
  if(!rows.length)return '';
  let mx=1;rows.forEach(function(r){mx=Math.max(mx,r.estUsed||0,r.inv||0)});
  const pct=function(v){return Math.max(2,Math.min(100,Math.round((v||0)/mx*100)))};
  const L=EN?{est:'Est.',act:'Actual',none:'—',noInv:'no invoice',leg1:'Estimated',leg2:'Actual',under:'at or under estimate',over:'over estimate'}
            :{est:'تقدير',act:'فعلي',none:'—',noInv:'لا توجد فاتورة',leg1:'المقدَّر',leg2:'الفعلي',under:'مطابق أو أقل من التقدير',over:'أعلى من التقدير'};
  const bar=function(v,color){
    const has=v!=null&&v>0;
    return '<div class="tr">'+(has?'<div class="br" style="width:'+pct(v)+'%;background:'+color+'"></div>':'')+'</div><span class="vl">'+(has?money(v):L.none)+'</span>';
  };
  const body=rows.map(function(r){
    const over=r.invN>0&&r.estUsed!=null&&r.inv>r.estUsed;
    return '<div class="pestC"><div class="nm" data-nt>'+pestEnt(r.k)+'</div><div>'
      +'<div class="pestR"><span class="lb">'+L.est+'</span>'+bar(r.estUsed,'#8ab4f8')+'</div>'
      +'<div class="pestR"><span class="lb">'+L.act+'</span>'+(r.invN?bar(r.inv,over?'#c2332b':'#1f7a45'):'<div class="tr"></div><span class="vl" style="color:#9aa7b6">'+L.noInv+'</span>')+'</div>'
      +'</div></div>';
  }).join('');
  return PEST_CSS+'<div class="pestLeg">'
    +'<span><span class="pestSw" style="background:#8ab4f8"></span>'+L.leg1+'</span>'
    +'<span><span class="pestSw" style="background:#1f7a45"></span>'+L.leg2+' ('+L.under+')</span>'
    +'<span><span class="pestSw" style="background:#c2332b"></span>'+L.leg2+' ('+L.over+')</span></div>'
    +body;
}
function pestPrint(m){
  try{if(isViewer())return ''}catch(e){}
  const d=pestData(m),EN=(typeof LANG!=='undefined'&&LANG==='en');
  if(!d.rows.length)return '';
  const hd=EN?['Project','Estimated','Actual (invoices)','Difference']:['المشروع','المقدَّر','الفعلي (فواتير)','الفرق'];
  const cell='border:1px solid #c9d3df;padding:4px 7px;font-size:12px';
  const head='<tr>'+hd.map(function(h){return '<th style="'+cell+';background:#e7e1d3;text-align:center">'+h+'</th>'}).join('')+'</tr>';
  const body=d.rows.map(function(r){
    const diff=(r.estUsed!=null&&r.invN>0)?((r.inv-r.estUsed)>0?'+':'')+money(r.inv-r.estUsed):'—';
    return '<tr><td style="'+cell+'">'+pestEnt(r.k)+'</td>'
      +'<td style="'+cell+';text-align:center">'+(r.estUsed!=null?money(r.estUsed):'—')+'</td>'
      +'<td style="'+cell+';text-align:center">'+(r.invN?money(r.inv):'—')+'</td>'
      +'<td style="'+cell+';text-align:center">'+diff+'</td></tr>';
  }).join('');
  const allDone=(d.tot.withEst===d.rows.length&&d.tot.withInv===d.rows.length);
  const foot='<tr style="font-weight:700;background:#e7e1d3"><td style="'+cell+'">'+(EN?'Total':'الإجمالي')+'</td>'
    +'<td style="'+cell+';text-align:center">'+money(d.tot.est)+'</td>'
    +'<td style="'+cell+';text-align:center">'+money(d.tot.inv)+'</td>'
    +'<td style="'+cell+';text-align:center">'+(allDone?(((d.tot.inv-d.tot.est)>0?'+':'')+money(d.tot.inv-d.tot.est)):'—')+'</td></tr>';
  const note=EN?'Actual = every issued contractor invoice linked to the project, cumulative, including VAT.':'الفعلي = كل فاتورة مقاول صادرة ومربوطة بالمشروع، تراكمي، شامل الضريبة.';
  return '<h2>'+(EN?'Estimated vs actual cost by project':'التكلفة المقدَّرة مقابل الفعلية حسب المشروع')+'</h2>'
    +'<p style="font-size:12px;margin:0 0 6px">'+note+'</p>'
    +pestChartHtml(d,EN)
    +'<div style="margin-top:8px"><table style="border-collapse:collapse;width:100%"><thead>'+head+'</thead><tbody>'+body+foot+'</tbody></table></div>'
    +((d.rec&&d.rec.reg)?'<p class="muted" style="font-size:11.5px;margin:8px 0 0">'+L2('المعروض '+d.rec.shown+' صف · المسجلون '+d.rec.reg+' − صفوف محذوفة (مستبعد بلا نشاط) '+d.rec.dropped+' + صفوف إضافية (نقل مشروع) '+d.rec.extra+' = '+d.rec.shown+'. الصفوف مش أشخاص: الموظف المنقول بيتحسب في كل مشروع اشتغل فيه.','Showing '+d.rec.shown+' rows · registered '+d.rec.reg+' - dropped (excluded, no activity) '+d.rec.dropped+' + extra rows (project transfer) '+d.rec.extra+' = '+d.rec.shown+'. Rows are not people: a transferred worker counts in each project he worked.')+'</p>':'');
}
function renderPest(){
  const box=document.getElementById('pestBox');if(!box)return;
  if(box.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  const m=$('#mMonth').value;if(!m)return;
  const d=pestData(m),EN=LANG==='en';
  const mTxt=parseYmd(m+'-01').toLocaleDateString(EN?'en-GB':'ar-EG',{month:'long',year:'numeric'});
  const sar=v=>money(v)+(EN?' SAR':' ريال');
  const cap=EN
    ?'Actual = every issued contractor invoice linked to the project, cumulative (all periods, no month filter), including VAT (each invoice at its own rate). The estimate is compared with that total. Invoices issued before this feature carry no project link and are not counted.'
    :'الفعلي = كل فاتورة مقاول صادرة ومربوطة بالمشروع، تراكمي (كل الفترات، بدون فلتر شهر)، شامل الضريبة (كل فاتورة بنسبة ضريبتها). التقدير يُقارن بهذا الإجمالي. الفواتير التي صدرت قبل ربط المشروع غير محسوبة.';
  const status=r=>{
    if(r.invN===0)return '<span class="muted">'+(EN?'No invoice linked':'لا توجد فاتورة مربوطة')+'</span>';
    if(r.estUsed==null)return '<span class="muted">'+(EN?'No estimate yet':'لم يُدخل تقدير')+'</span>';
    const diff=r.inv-r.estUsed;
    if(Math.abs(diff)<0.005)return '<span style="color:#1f7a45;font-weight:700">'+(EN?'On estimate':'مطابق')+'</span>';
    return diff>0
      ?'<span style="color:#c2332b;font-weight:700">'+(EN?'Over by ':'تجاوز ')+sar(diff)+'</span>'
      :'<span style="color:#1f7a45;font-weight:700">'+(EN?'Saving ':'وفر ')+sar(-diff)+'</span>';
  };
  let html='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px"><div style="font-weight:700">'+(EN?'Estimated vs actual cost by project':'التكلفة المقدَّرة مقابل الفعلية حسب المشروع')+'</div>'
    +'<button class="btn sm primary" data-pestsave="1" type="button">'+L2('حفظ التقديرات','Save estimates')+'</button>'
    +'<span class="muted" dir="ltr" style="font-size:11px;letter-spacing:.3px">build '+esc(BUILD_ID)+'</span>'
    +'<span class="muted" style="font-size:12px">'+L2('التقدير بيتحفظ لما تخرج من الخانة أو تدوس Enter، وبعد الحفظ بنقرأ الرقم من السيرفر للتأكيد. الخانة الفاضية مش بتمسح رقم محفوظ — استخدم «مسح».','An estimate saves when you leave the box or press Enter, and the number is read back from the server to confirm. An empty box never wipes a saved number - use "Clear".')+'</span></div>'
    +'<p class="muted" style="font-size:12.5px;margin:0 0 8px">'+esc(cap)+'</p>'
    +'<p class="muted" style="font-size:12.5px;margin:0 0 8px">'+(EN?'The two estimate boxes work either way: a total for the project, or a value per month (used only up to '+mTxt+' when no total is entered).':'خانتا التقدير تعملان بأي شكل: تقدير كلي للمشروع، أو قيمة لكل شهر (تُجمع حتى '+mTxt+' فقط إذا لم يوجد تقدير كلي).')+'</p>';
  if(d.noProj)html+='<p class="muted" style="font-size:12.5px;margin:0 0 8px;color:#c2332b">'+(EN?d.noProj+' contractor invoice(s) in the register have no project yet - link them from the invoice register so they count.':'عدد فواتير المقاول غير المربوطة بمشروع: '+d.noProj+' — اربطها من سجل الفواتير حتى تُحسب.')+'</p>';
  if(!d.rows.length){box.innerHTML=html+'<div class="muted">'+(EN?'No data for this month.':'لا توجد بيانات لهذا الشهر.')+'</div>';return}
  html+='<div style="margin:2px 0 10px">'+pestChartHtml(d,EN)+'</div>';
  const body=d.rows.map(r=>{
    const line1=EN?(r.n+' worker(s) · '+hrs(r.h)+' h this month'):(r.n+' عامل · '+hrs(r.h)+' ساعة هذا الشهر');
    const line2=r.invN?(EN?'invoices: '+r.invN+' · '+dmy(r.from)+' → '+dmy(r.to):'عدد الفواتير: '+r.invN+' · من '+dmy(r.from)+' إلى '+dmy(r.to)):(EN?'no invoice linked':'لا توجد فاتورة');
    const act=r.invN?money(r.inv):'<span class="muted">'+(EN?'No invoice':'لا توجد فاتورة')+'</span>';
    const diff=(r.invN===0||r.estUsed==null)?'<span class="muted">—</span>':((r.inv-r.estUsed)>0?'+':'')+money(r.inv-r.estUsed);
    const basis=r.basis==='months'?'<small class="muted" style="display:block;font-weight:400">'+(EN?'on the sum of '+r.estMonths+' month(s)':'على مجموع '+r.estMonths+' شهر')+'</small>':'';
    return '<tr><td><span data-nt dir="auto">'+esc(r.k)+'</span><small class="muted" style="display:block;font-weight:400">'+line1+'</small><small class="muted" style="display:block;font-weight:400">'+line2+'</small></td>'
      +'<td style="text-align:center"><input type="number" min="0" step="0.01" inputmode="decimal" style="width:96px;direction:ltr;text-align:center" data-pest="'+esc(r.k)+'" data-pestf="total" value="'+(r.estAll!=null?r.estAll:'')+'" placeholder="'+(EN?'Total':'كلي')+'">'
      +((r.estAll!=null||r.estMon!=null)?'<div><button type="button" class="btn sm" style="font-size:11px;padding:1px 6px;margin-top:3px;opacity:.75" data-pestclr="'+esc(r.k)+'">'+(pestArm===r.k?L2('تأكيد المسح','Confirm clear'):L2('مسح','Clear'))+'</button></div>':'')+'</td>'
      +'<td style="text-align:center"><input type="number" min="0" step="0.01" inputmode="decimal" style="width:96px;direction:ltr;text-align:center" data-pest="'+esc(r.k)+'" data-pestf="month" value="'+(r.estMon!=null?r.estMon:'')+'" placeholder="'+(EN?'Month':'الشهر')+'"></td>'
      +'<td dir="ltr" style="text-align:center">'+act+'</td><td dir="ltr" style="text-align:center">'+diff+'</td><td style="white-space:normal">'+status(r)+basis+'</td></tr>';
  }).join('');
  const okAll=d.rows.length>0&&d.rows.every(r=>r.invN>0&&r.estUsed!=null);
  const tdiff=okAll?((d.tot.inv-d.tot.est)>0?'+':'')+money(d.tot.inv-d.tot.est):'<span class="muted">—</span>';
  const miss=[];
  if(d.tot.withInv<d.rows.length)miss.push((EN?'without invoice: ':'بدون فاتورة: ')+(d.rows.length-d.tot.withInv));
  if(d.tot.withEst<d.rows.length)miss.push((EN?'without estimate: ':'بدون تقدير: ')+(d.rows.length-d.tot.withEst));
  const total='<tr style="font-weight:700;background:#eef4fa"><td>'+(EN?'Total':'الإجمالي')+'</td><td dir="ltr" style="text-align:center">'+money(d.tot.est)+'</td><td></td><td dir="ltr" style="text-align:center">'+money(d.tot.inv)+'</td><td dir="ltr" style="text-align:center">'+tdiff+'</td><td>'
    +(okAll?status({invN:d.tot.invN,inv:d.tot.inv,estUsed:d.tot.est}):'<span class="muted">'+(EN?'Complete every project to see the total difference':'أكمل كل مشروع لرؤية فرق الإجمالي')+(miss.length?'<small style="display:block;font-weight:400">'+miss.join(' · ')+'</small>':'')+'</span>')+'</td></tr>';
  const th=t=>'<th style="white-space:normal">'+t+'</th>';
  const table='<div class="tablebox"><table><thead><tr>'
    +th(EN?'Project':'المشروع')+th(EN?'Total est. (SAR)':'المقدَّر الكلي ('+curTxt()+')')+th(EN?'Month est. (SAR)':'مقدَّر الشهر ('+curTxt()+')')+th(EN?'Actual (invoices)':'الفعلي (فواتير)')+th(EN?'Difference (SAR)':'الفرق ('+curTxt()+')')+th(EN?'Status':'الحالة')
    +'</tr></thead><tbody>'+body+total+'</tbody></table></div>';
  const recLine=(d.rec&&d.rec.reg)?'<p class="muted" style="font-size:11.5px;margin:8px 0 0">'+(EN
    ?('Rows shown '+d.rec.shown+' = registered '+d.rec.reg+' - dropped (excluded, no activity) '+d.rec.dropped+' + extra rows (project transfer) '+d.rec.extra+'. Rows are not people: a transferred worker counts once in each project he worked.')
    :('المعروض '+d.rec.shown+' صف = المسجلون '+d.rec.reg+' − صفوف محذوفة (مستبعد بلا نشاط) '+d.rec.dropped+' + صفوف إضافية (نقل مشروع) '+d.rec.extra+'. الصفوف مش أشخاص: الموظف المنقول بيتحسب مرة في كل مشروع اشتغل فيه.'))+'</p>':'';
  box.innerHTML=html+table+recLine;
}
document.addEventListener('change',function(e){
  const i=e.target.closest&&e.target.closest('[data-pest]');if(!i)return;
  pestSaveOne(i.dataset.pest,i.dataset.pestf||'month',i.value,false);
});
document.addEventListener('keydown',function(e){
  const i=e.target.closest&&e.target.closest('[data-pest]');if(!i)return;
  if(e.key==='Enter'){e.preventDefault();pestSaveOne(i.dataset.pest,i.dataset.pestf||'month',i.value,false)}
});
document.addEventListener('click',function(e){
  const c=e.target.closest&&e.target.closest('[data-pestclr]');if(!c)return;
  const k=c.dataset.pestclr;
  if(pestArm!==k){pestArm=k;c.textContent=L2('تأكيد المسح','Confirm clear');setTimeout(function(){if(pestArm===k){pestArm=null;try{renderPest()}catch(e){}}},5000);return}
  pestArm=null;pestClear(k);
});
document.addEventListener('click',function(e){
  const b=e.target.closest&&e.target.closest('[data-pestsave]');if(!b)return;
  pestFlush(false);
});
document.addEventListener('change',async function(e){
  const sl=e.target.closest&&e.target.closest('[data-iproj]');if(!sl)return;
  const id=sl.dataset.iproj,rec=(S.invs||[]).find(x=>x.id===id);if(!rec)return;
  if(!needDb())return;
  const up=Object.assign({},rec,{proj:sl.value||''});
  if(await safe(()=>DB.collection('invoices').doc(id).set(up))){S.invs=(S.invs||[]).map(x=>x.id===id?up:x);renderInvLog();try{renderPest()}catch(e){}toast('تم ربط الفاتورة بالمشروع')}
});


/* ---------- v7: invoice vs punches reconciliation ---------- */
function invReconData(d){
  const emps=activeEmps().filter(e=>e.kind==='ext'&&(!d.sup||String(e.sup||'').trim()===d.sup));
  const rows=[];let raw=0,inv=0,sar=0,nz=0,ad=0,n=0;
  if(!d.from||!d.to||d.from>d.to)return{rows:rows,raw:0,inv:0,sar:0,nz:0,ad:0};
  emps.forEach(e=>{
    let r1=0,i1=0,dp=0,z=0,a=0,c=0;
    for(let ds=d.from;ds<=d.to&&c<93;ds=addDays(ds,1),c++){
      const r=dayStatus(e,ds);if(r.key!=='present')continue;
      dp++;
      const p=(dayIdx[ds]||{})[e.code]||[],mult=parseYmd(ds).getDay()===5?(S.cfg.fmult||2):1;
      if(p.length>1&&p[p.length-1]>p[0])r1+=(p[p.length-1]-p[0])*mult;
      i1+=(r.wh||0);
      if(!(r.wh>0))z++;
      if(r.adj!=null)a++;
    }
    raw+=r1;inv+=i1;nz+=z;ad+=a;sar+=(i1-r1)/60*rateOf(e);
    if(Math.abs(i1-r1)>=1||z||a)rows.push({e:e,dp:dp,z:z,a:a,r1:r1,i1:i1});
  });
  return{rows:rows,raw:raw,inv:inv,sar:sar,nz:nz,ad:ad};
}
function invRecon(d){
  const x=invReconData(d);if(!d.lines.length)return '';
  const diff=x.inv-x.raw,ok=Math.abs(diff)<1&&!x.nz&&!x.ad;
  let h='<div class="card" style="margin:8px 0;border-inline-start:5px solid '+(ok?'#1f7a45':'#c2332b')+'"><div style="font-weight:700;margin-bottom:4px">مطابقة الفاتورة مع بصمات الحضور (قبل الاعتماد)</div>'
   +'<div style="font-size:13.5px">ساعات الفاتورة (من نظام الحضور): <b>'+hrs(x.inv)+'</b> · ساعات البصمات الخام (أول بصمة إلى آخر بصمة): <b>'+hrs(x.raw)+'</b> · الفرق: <b style="color:'+(ok?'#1f7a45':'#c2332b')+'">'+(diff>0?'+':'')+hrs(Math.abs(diff)).replace(/^/,diff<0?'-':'')+'</b> ('+(x.sar>0?'+':'')+money(x.sar)+' '+curTxt()+')</div>'
   +'<div class="muted" style="font-size:12.5px;margin-top:4px">أيام حضور بدون ساعات (ناقص بصمة): '+x.nz+' · أيام فيها تعديل يدوي للساعات: '+x.ad+'. '+(ok?'لا فروق، الفاتورة مطابقة للبصمات.':'راجع الصفوف أدناه قبل إرسال الفاتورة للاعتماد.')+'</div>';
  if(x.rows.length)h+='<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:600">الفروق حسب العامل ('+x.rows.length+')</summary><div class="tablebox" style="margin-top:6px"><table><thead><tr><th>العامل</th><th>أيام الحضور</th><th>بدون ساعات</th><th>تعديل يدوي</th><th>ساعات البصمات</th><th>ساعات الفاتورة</th><th>الفرق</th></tr></thead><tbody>'
    +x.rows.slice(0,200).map(r=>'<tr><td>'+(hideId()?'—':esc(r.e.name)+'<small>'+esc(r.e.code)+'</small>')+'</td><td>'+r.dp+'</td><td>'+(r.z||'')+'</td><td>'+(r.a||'')+'</td><td>'+hrs(r.r1)+'</td><td>'+hrs(r.i1)+'</td><td>'+((r.i1-r.r1)<0?'-':'')+hrs(Math.abs(r.i1-r.r1))+'</td></tr>').join('')+'</tbody></table></div></details>';
  return h+'</div>';
}
function recLine(x){
  const diff=x.inv-x.raw;
  return '\n\nمطابقة البصمات: ساعات الفاتورة '+hrs(x.inv)+' مقابل البصمات '+hrs(x.raw)+(Math.abs(diff)<1&&!x.nz&&!x.ad?' (لا فروق).':' (فرق '+(diff<0?'-':'')+hrs(Math.abs(diff))+'، أيام بدون ساعات '+x.nz+'، تعديلات يدوية '+x.ad+').');
}

/* ---------- v7: one-page monthly management report (PDF) ---------- */
async function mgmtPdf(){
  const m=$('#mMonth').value;if(!m){toast('اختر الشهر');return}
  const st=monthStats(m,null,[1,31]);if(!st.length){toast('لا توجد بيانات');return}
  const S0=(f)=>st.reduce((a,t)=>a+f(t),0);
  const n=st.length,pr=S0(t=>t.present),ab=S0(t=>t.absent),lv=S0(t=>t.leave+t.sick),ms=S0(t=>t.mission+t.travel),hr=S0(t=>t.tot),cost=S0(t=>t.amt);
  const rate=(pr+ab)?Math.round(pr/(pr+ab)*1000)/10:0;
  const days=monthDays(m),cnt=days.map(d=>st.reduce((a,t)=>a+((t.dm[+d.slice(8)-1]||{}).k==='present'?1:0),0)),mx=Math.max.apply(null,cnt.concat([1]));
  const lg=document.querySelector('#brandLogos img.on')||$('.logo'),logo=lg?lg.src:'';
  const TD='border:1px solid #cbd5e1;padding:3px 6px;text-align:right;font-size:11px',TH=TD+';background:#efe9da;color:#0b2136;font-weight:700';
  const T=(h,rows)=>'<table style="border-collapse:collapse;width:100%;margin:4px 0 10px"><thead><tr>'+h.map(x=>'<th style="'+TH+'">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td style="'+TD+'">'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const sup={};st.forEach(t=>{const k=t.emp.sup||'غير محدد',o=sup[k]=sup[k]||{n:0,p:0,a:0,h:0,c:0};o.n++;o.p+=t.present;o.a+=t.absent;o.h+=t.tot;o.c+=t.amt});
  const supRows=Object.keys(sup).sort((a,b)=>sup[b].c-sup[a].c).slice(0,8).map(k=>[esc(k),sup[k].n,sup[k].p,sup[k].a,hrs(sup[k].h),money(sup[k].c)]);
  const job={};st.forEach(t=>{const k=profOf(t.emp)||'غير محدد',o=job[k]=job[k]||{n:0,a:0,h:0,c:0};o.n++;o.a+=t.absent;o.h+=t.tot;o.c+=t.amt});
  const jobRows=Object.keys(job).sort((a,b)=>job[b].c-job[a].c).slice(0,8).map(k=>[esc(k),job[k].n,job[k].a,hrs(job[k].h),money(job[k].c)]);
  const topAbs=st.filter(t=>t.absent>0).sort((a,b)=>b.absent-a.absent).slice(0,6).map(t=>[esc(hideId()?'—':t.emp.name),esc(t.emp.sup||'—'),esc(profOf(t.emp)||'—'),t.absent]);
  const pv=pvaData(m).rows.filter(r=>r.plan!=null).map(r=>[esc(r.k),r.plan,r.avg,(r.diff>0?'+':'')+r.diff]);
  const kp=(l,v)=>'<div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;text-align:center"><div style="font-size:10.5px;color:#566478">'+l+'</div><div style="font-size:16px;font-weight:700;color:#0b2136">'+v+'</div></div>';
  const bars='<div style="display:flex;align-items:flex-end;gap:2px;height:70px;border-bottom:1px solid #94a3b8;margin:6px 0 2px;direction:ltr">'+cnt.map((c,i)=>'<div style="flex:1;background:#0f5fa8;height:'+Math.max(1,Math.round(c/mx*66))+'px" title="'+(i+1)+'"></div>').join('')+'</div><div style="display:flex;gap:2px;direction:ltr;font-size:7px;color:#566478">'+days.map((d,i)=>'<div style="flex:1;text-align:center">'+(i+1)+'</div>').join('')+'</div>';
  const body='<div style="font-family:Arial,Tahoma,sans-serif;color:#0f1c2b;direction:rtl;padding:6px 8px">'
   +'<div style="display:flex;align-items:center;gap:12px;border-bottom:3px solid #d62b34;padding-bottom:6px;margin-bottom:8px">'+(logo?'<img src="'+logo+'" style="height:50px" alt="">':'')+'<div><div style="font-size:18px;font-weight:700;color:#0b2136">التقرير الشهري للإدارة</div><div style="font-size:12px;color:#566478">شهر '+m+' · أيام فيها بيانات: '+days.length+' · صدر '+dmy(TODAY)+'</div></div></div>'
   +'<div style="display:flex;gap:6px;margin-bottom:6px">'+kp('عدد العمال',n)+kp('نسبة الحضور',p1(rate)+'%')+kp('إجمالي الساعات',hrs(hr))+kp('التكلفة (ريال)',money(cost))+'</div>'
   +'<div style="display:flex;gap:6px;margin-bottom:8px">'+kp('أيام الحضور',pr)+kp('أيام الغياب',ab)+kp('أيام الإجازة',lv)+kp('أيام المأمورية والسفر',ms)+'</div>'
   +'<div style="font-weight:700;font-size:12px">عدد الحضور يومياً</div>'+bars
   +'<div style="font-weight:700;font-size:12px;margin-top:8px">حسب المقاول</div>'+T(['المقاول','العمال','أيام الحضور','أيام الغياب','الساعات','التكلفة (ريال)'],supRows)
   +'<div style="font-weight:700;font-size:12px">حسب المهنة (الأعلى تكلفة)</div>'+T(['المهنة','العمال','أيام الغياب','الساعات','التكلفة (ريال)'],jobRows)
   +(topAbs.length?'<div style="font-weight:700;font-size:12px">أعلى الغياب</div>'+T(['العامل','المقاول','المهنة','أيام الغياب'],topAbs):'')
   +(pv.length?'<div style="font-weight:700;font-size:12px">المخطط مقابل الفعلي (مشروع)</div>'+T(['المشروع','المخطط','الفعلي (متوسط)','الفرق'],pv):'')
   +'<div style="font-size:9.5px;color:#566478;margin-top:6px">التكلفة للعمالة الخارجية فقط (الساعات المحتسبة × سعر الساعة، الجمعة بالمضاعف). الأيام القادمة والعطلات لا تُحسب غياباً.</div></div>';
  sendPdf('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}</style></head><body>'+body+'</body></html>','management-report-'+m+'.pdf',false,true);
}
$('#mMgmt').addEventListener('click',mgmtPdf);

/* ---------- v7: worker ID badges (print / PDF) ---------- */
function EGPH(){return '<svg width="34" height="38" viewBox="0 0 34 38" xmlns="http://www.w3.org/2000/svg"><circle cx="17" cy="11" r="7" fill="#b9c8da"/><path d="M3 36c0-7.7 6.3-14 14-14s14 6.3 14 14z" fill="#b9c8da"/></svg>'}
function EGBADGE(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
function badgeHtml(list){
  const lg=document.querySelector('#brandLogos img.on')||$('.logo'),logo=lg?lg.src:'';
  const card=e=>{
    const org=e.sup||e.rc||'';
    return '<div style="width:360px;height:215px;box-sizing:border-box;border:2px solid #0b2136;border-radius:10px;overflow:hidden;background:#fff;font-family:Arial,Tahoma,sans-serif;direction:rtl;margin:0 auto">'
     +'<div style="background:#0b2136;color:#fff;display:flex;align-items:center;gap:10px;padding:6px 10px;border-bottom:4px solid #d62b34">'+(logo?'<img src="'+logo+'" style="height:34px;background:#fff;border-radius:4px;padding:2px" alt="">':'')+'<div style="font-size:12px;font-weight:700;line-height:1.35">'+(function(){try{return localStorage.getItem('icon_co')==='eg'?'شركة ايكون للمبانى سابقة التجهيز والكرافانات':'شركة تطوير المباني الجاهزة الصناعية'}catch(e){return 'شركة تطوير المباني الجاهزة الصناعية'}}())+'</div></div>'
     +'<div style="padding:8px 12px;display:flex;gap:10px;align-items:flex-start">'
     +(EGBADGE()?'<div style="flex:0 0 auto">'+(e.photo?'<img src="'+esc(e.photo)+'" alt="" style="width:60px;height:72px;object-fit:cover;border:1px solid #cdd7e3;border-radius:6px;display:block">':'<div style="width:60px;height:72px;border:1.5px dashed #9fb0c4;border-radius:6px;display:flex;align-items:center;justify-content:center;background:#f4f7fb">'+EGPH()+'</div>')+'</div>':'')
     +'<div style="flex:1 1 auto;min-width:0;text-align:center">'
     +'<div style="font-size:18px;font-weight:700;color:#0f1c2b;line-height:1.35;max-height:50px;overflow:hidden">'+esc(e.name)+'</div>'
     +'<div style="display:flex;justify-content:center;align-items:baseline;gap:8px;margin-top:2px"><span style="font-size:12px;color:#566478">الكود</span><span style="font-size:24px;font-weight:700;color:#d62b34;direction:ltr">'+esc(e.code)+'</span></div>'
     +'<div style="font-size:12.5px;margin-top:4px;color:#0f1c2b"><b>المهنة:</b> '+esc(e.job||e.pos||'—')+'</div>'
     +(org?'<div style="font-size:11.5px;color:#566478;margin-top:2px">'+(e.sup?'المقاول: ':'جهة التعيين: ')+esc(org)+'</div>':'')
     +'</div></div>';
  };
  const rows=[];for(let i=0;i<list.length;i+=2)rows.push('<tr><td style="padding:6px;border:0">'+card(list[i])+'</td><td style="padding:6px;border:0">'+(list[i+1]?card(list[i+1]):'')+'</td></tr>');
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}table{border-collapse:collapse;width:100%}</style></head><body><table><tbody>'+rows.join('')+'</tbody></table></body></html>';
}
$('#eBadge').addEventListener('click',()=>{
  const ids=Array.from(S.sel),list=S.emps.filter(e=>ids.indexOf(e.id)>=0).sort(__cc);
  if(!list.length){toast('حدد موظفاً أو أكثر من القائمة أولاً');return}
  sendPdf(badgeHtml(list),'worker-badges-'+list.length+'.pdf',false,true);
});

/* ---------- v8: redesigned invoice (contractor + meals) ---------- */
/* v8c: English occupation names on invoice (user's own list) */
function jobNorm(j){return String(j==null?'':j).trim().toLowerCase().replace(/ئ/g,'ء').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/فتي/g,'فني').replace(/[()]/g,' ').replace(/\s*\+\s*/g,' + ').replace(/تكييف/g,'تكيف').replace(/جبس بورد/g,'جبسن بورد').replace(/سيمينت|سمنت/g,'سيمنت').replace(/\s+/g,' ').trim()}
const JOB_EN_RAW={'حجار':'Gelander','حجارين':'Gelander','براد':'Assembly Fabrication','برادين':'Assembly Fabrication','مساعد براد':'Assistant Assembly Fabrication','مساعدين براد':'Assistant Assembly Fabrication','لحام co2':'Welder CO2','لحامين co2':'Welder CO2','عمال تشغيل ماكينه':'Operations Worker','فني دهان':'Painting','فني دهانات':'Painting','عامل دهانات':'Painting Worker','عامل':'Worker','عمال':'Worker','عمال تركيب صوف عزل':'Worker','فني سيمنت بورد':'Cement board technician','عمال سيمنت بورد':'Cement board Worker','فني جبسن بورد':'Gypsum board technician','فني سيمنت بورد + جبسن بورد':'Cement board & Gypsum board technician','فني كهرباء':'Electrician','كهربائي':'Electrician','مساعد كهرباء':'Electrical Assistant','مساعد كهربائي':'Electrical Assistant','فني سباكه':'Plumbing','سباك':'Plumbing','مساعد سباكه':'Plumbing Assistant','مساعد سباك':'Plumbing Assistant','فني تكيف':'Air conditioning technician','فني تبريد وتكيف':'Air conditioning technician','مساعد فني تكيف':'Assistant','مساعد فني تبريد وتكيف':'Assistant AC technician','فني سقف خارجي':'Exterior ceiling technician','عامل بانلز':'Panels worker','عامل جودة':'Quality worker','عامل شحن':'Loading worker','عامل مخازن':'Stores worker','فني تركيبات':'Installation technician','فنى تركيبات':'Installation technician','فني رمالة':'Sanding technician','فنى رمالة':'Sanding technician','فني صيانة ميكانيكية':'Mechanical maintenance technician','لحام يدوى':'Manual welder','لحام يدوي':'Manual welder','مساعد فنى دهان':'Painting assistant','مساعد فني دهان':'Painting assistant','مساعد فنى دهانات':'Painting assistant','مساعد فني دهانات':'Painting assistant','مساعد فني صيانة ميكانيكية':'Mechanical maintenance assistant','مساعد مصانع':'Factory assistant','موارد بشرية':'Human resources','':'Unspecified','عامل انشاءات':'Construction worker','كاتب استعلامات':'Quotation clerk','عامل تنظيف مكاتب ومنشآت':'Offices & facilities cleaner','مهندس مدنى':'Civil engineer','حارس امن':'Security guard','عامل تحميل وتنزيل':'Loading & unloading worker','فتى تبريد وتكيف':'AC helper','مساعد فتى تبريد وتكيف':'Assistant AC technician','مندوب مبيعات':'Sales representative','عامل مخزن':'Warehouse worker','عامل تصنيع':'Manufacturing worker','محاسب':'Accountant','اخصائى موارد بشرية':'HR specialist','سائق شاحنة ثقيلة':'Heavy truck driver','أخصائى مشتريات':'Procurement specialist','اخصائى سلامة':'Safety specialist','مهندس ميكانيكا':'Mechanical engineer','مصمم أثاث':'Furniture designer','سكرتيرة تنفيذى':'Executive secretary','مدخل بيانات':'Data entry clerk','فنى سيراميك':'Ceramic Technician','فني سيراميك':'Ceramic Technician','فني صحة وسلامة مهنية':'Occupational health & safety technician','كهربائي كنترول':'Control electrician','مراقب جودة':'Quality controller','فني سيمينت بورد +جبسن بورد':'Cement board & Gypsum board technician'};
const JOB_EN={};Object.keys(JOB_EN_RAW).forEach(k=>JOB_EN[jobNorm(k)]=JOB_EN_RAW[k]);
function jobEn(j){return JOB_EN[jobNorm(j)]||j}
try{window.jobEn=jobEn}catch(_e){}
/* export language layer: every string written into an exported workbook passes through here */
const XLD={'لوحة المؤشرات':'Dashboard','ملخص حسب المقاول (شركة التوريد)':'Contractor summary (supplier)','اسم المقاول (شركة التوريد)':'Contractor (supplier)','عدد المقاولين':'Contractors','عدد العاملين':'Workers','أيام الحضور':'Present days','أيام الغياب':'Absent days','ساعات العمل':'Worked hours','الساعات المحتسبة':'Payable hours','إجمالي الراتب':'Total payroll','الراتب':'Payroll','الراتب (ريال)':'Payroll (SAR)','الراتب (ريال) حسب المقاول':'Payroll (SAR) by contractor','الحضور مقابل الغياب (أيام) حسب المقاول':'Present vs absent (days) by contractor','الإجمالي':'Total','الإجمالي (ريال)':'Total (SAR)','غير محدد':'Unspecified','المهنة':'Profession','العامل':'Worker','الموظف':'Employee','الموظفون':'Employees','الكود':'Code','المشروع':'Project','الوردية':'Shift','النظام':'System','الحالة':'Status','الحضور':'Present','الغياب':'Absent','غياب':'Absent','حضور':'Present','إجازة':'Leave','مرضي':'Sick','مأمورية':'Mission','سفر':'Travel','ساعات الإضافي':'Overtime hours','دقائق التأخير':'Late minutes','مرات التأخير':'Late count','الساعات':'Hours','ساعات العمالة الخارجية':'External labor hours','إجمالي الساعات':'Total hours','إجماليات المقاولين':'Contractor totals','إجماليات الورديات':'Shift totals','كشف الساعات اليومية':'Daily hours sheet','الشهر':'Month','الفترة':'Period','من':'From','إلى':'To','من يوم':'From day',' إلى ':' to ','تقرير الحضور الشهري - ':'Monthly attendance report - ','لوحة المؤشرات · ':'Dashboard - ','الشهر: ':'Month: ','ريال':'SAR','تاريخ الإصدار':'Issue date','رقم الفاتورة':'Invoice no.','سعر الساعة':'Hourly rate','سعر الساعة (ريال)':'Hourly rate (SAR)','الضريبة ':'VAT ','الإجمالي قبل الضريبة':'Subtotal','الإجمالي شامل الضريبة':'Total incl. VAT','الإجمالي قبل الضريبة: ':'Subtotal: ','الإجمالي شامل الضريبة: ':'Total incl. VAT: ','فاتورة المقاول':'Contractor invoice','فاتورة مقاول - ':'Contractor invoice - ','المقاول: ':'Contractor: ','الحالة الحالية: ':'Current status: ','الأولى':'1','الثانية':'2','يومية':'Daily','شهرية':'Monthly','معين':'Fixed','خارجية':'External','يومية · خارجية':'Daily · External','الوردية الأولى':'Shift 1','الوردية الثانية':'Shift 2','غ':'A','إ':'L','م':'M','س':'T'};
const XLD_SENT='غ = غياب، إ = إجازة، م = مأمورية، س = سفر. العمالة الخارجية: الراتب = الساعات المحتسبة × سعر الساعة (الجمعة ×2). الأيام القادمة لا تُحسب. التلوين: غياب أحمر، إجازة أزرق، ساعات أكثر من 10 أخضر.';
const XLD_SENT_EN='A = absent, L = leave, M = mission, T = travel. Daily and external labor: pay = payable hours x hourly rate (Friday x2). Future days are not counted. Colours: absent red, leave blue, more than 10 hours green.';
function xlLbl(v){if(LANG!=='en'||typeof v!=='string')return v;const t=v.trim();if(!t)return v;if(XLD[t]!=null)return XLD[t];if(t===XLD_SENT)return XLD_SENT_EN;let o=v;Object.keys(XLD).filter(function(k){return k.length>1}).sort(function(a,b){return b.length-a.length}).forEach(function(k){if(o.indexOf(k)>=0)o=o.split(k).join(XLD[k])});if(o!==v)return o;try{const je=JOB_EN[jobNorm(v)];if(je)return je}catch(e){}return v}
try{window.__XL=xlLbl}catch(e){}

/* ---- مطالبة مصر: عرض ملخص (عربي افتراضي + تبديل إنجليزي) ---- */
var egClaimLang='ar',egClaimKind='main';
function egClaimStats(sup,f,t){
  var out={workers:0,occs:0,days:0};
  if(!f||!t||f>t)return out;
  var emps=activeEmps().filter(function(e){return e.kind==='ext'&&(!sup||String(e.sup||'').trim()===sup)&&egIssOk(e)});
  var codes={},seen={},d=parseYmd(f),end=parseYmd(t),n=0;
  emps.forEach(function(e){codes[String(e.code)]=e});
  while(d<=end&&n<366){
    var ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    var items=((S.punchDocs||{})[ds]||{}).items||[];items=items.concat(window.__egManItems?window.__egManItems(ds):[]);
    for(var i=0;i<items.length;i++){
      var p=String(items[i]).split('@');
      if(p[2]!=='I')continue;
      if(!codes[p[0]])continue;
      seen[p[0]]=1;
    }
    d.setDate(d.getDate()+1);n++;
  }
  var occ={};
  (typeof egInvLines==='function'?egInvLines(sup,f,t):[]).forEach(function(o){
    if(o.days){out.days+=o.days;occ[String(o.job||'')]=1}
  });
  out.workers=Object.keys(seen).length;
  out.occs=Object.keys(occ).length;
  return out;
}
function egClaimFit(){
  try{var box=document.getElementById('iPrev');if(!box)return;
    var inner=box.querySelector('[data-egclaim]');if(!inner)return;
    inner.style.zoom='';
    var avail=box.clientWidth||0,need=inner.scrollWidth||0;
    if(avail&&need>avail+2)inner.style.zoom=String(Math.max(0.4,avail/need).toFixed(3));
  }catch(e){}
}
window.addEventListener('resize',function(){egClaimFit()});
function egClaimHtml(d){
  var T={
    ar:{title:'مطالبة',no:'رقم المطالبة',issue:'تاريخ الإصدار',period:'الفترة',due:'تاريخ الاستحقاق',
        from:'من (المُصدر)',to:'إلى (العميل)',site:'الموقع / المشروع',sum:'الملخص',
        lab:'توريد عمالة — عمالة بالموقع عن الفترة',wrk:'عامل',occ:'عدد المهن',days:'أيام الحضور',day:'يوم',
        amt:'إجمالي قيمة العمالة (قبل الضريبة)',cur:'ج.م',
        note:'قيمة اليومية = أيام الحضور × قيمة اليومية، بالإضافة إلى ساعات السهر بعد 16:30 بسعر ساعة السهر. التفصيل الكامل لكل عامل ولكل مهنة مرفق في شيت إكسل منفصل.',
        sub:'الإجمالي قبل الضريبة',vat:'ضريبة القيمة المضافة 14%',tot:'الإجمالي شامل الضريبة',
        cit:'خصم الأرباح التجارية والصناعية 1%',si:'التأمينات الاجتماعية',net:'الصافي المستحق',sititle:'فاتورة تأمينات',sinet:'إجمالي فاتورة التأمينات',silab:'التأمينات الاجتماعية عن الفترة',siamt:'قيمة التأمينات (مبلغ ثابت)',sinote:'فاتورة منفصلة بقيمة التأمينات الاجتماعية المستحقة على المقاول عن الفترة.',kmain:'المطالبة الأساسية',kinv:'فاتورة التأمينات',
        pay:'طريقة السداد',payv:'تحويل بنكي · خلال 30 يوم من تاريخ الإصدار',ben:'المستفيد',bank:'البنك / IBAN',
        bankv:'حسب ملف المورد',curk:'العملة',curv:'الجنيه المصري (ج.م)',ref:'المرجع',
        s1:'اعتماد المورد',s2:'الموارد البشرية',s3:'مدير المشروع',stamp:'ختم الشركة',all:'جميع شركات التوريد'},
    en:{title:'INVOICE',no:'Claim No.',issue:'Issue date',period:'Period',due:'Due date',
        from:'From (issuer)',to:'To (client)',site:'Site / project',sum:'SUMMARY',
        lab:'Labour supply — manpower on site for the period',wrk:'workers',occ:'Occupations covered',days:'Attendance days',day:'days',
        amt:'Total labour amount (before VAT)',cur:'EGP',
        note:'Day wages = attendance days x day rate, plus night hours after 16:30 at the night hourly rate. The detailed per-worker and per-occupation breakdown is attached as a separate Excel sheet.',
        sub:'Subtotal (without VAT)',vat:'VAT 14%',tot:'Total (including VAT)',
        cit:'C&I withholding 1%',si:'Social Insurance',net:'Net payable',sititle:'INSURANCE INVOICE',sinet:'Total insurance invoice',silab:'Social insurance for the period',siamt:'Insurance amount (fixed)',sinote:'Separate invoice for the social insurance amount due from the contractor for the period.',kmain:'Main claim',kinv:'Insurance invoice',
        pay:'Payment',payv:'Bank transfer - 30 days from issue',ben:'Beneficiary',bank:'Bank / IBAN',
        bankv:'as per the supplier file',curk:'Currency',curv:'Egyptian Pound (EGP)',ref:'Reference',
        s1:'Supplier Approval',s2:'HR & Admin',s3:'Project Manager',stamp:'Company stamp',all:'All suppliers'}
  }[egClaimLang==='en'?'en':'ar'];
  var rtl=egClaimLang!=='en';
  var fm2=function(x){return fm(Math.round((+x||0)*100)/100)};
  var st=egClaimStats(d.sup,d.from,d.to);
  var iss=String(d.iss||'ايكون للمشروعات');var SI=(egClaimKind==='si'&&d.si>0);
  var client=String(d.name||'').trim()||T.all;
  var proj=(function(){try{return String(($('#iProj')||{}).value||'').trim()}catch(e){return ''}})();
  var no=String(d.no||'').trim();
  if(!no){try{no=nextNo('contractor').no}catch(e){no='—'}}
  if(SI)no=no+'-SI';
  var dfmt=function(x){var v=String(x||'').trim();var m=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?(m[3]+'/'+m[2]+'/'+m[1]):v};
  var due=(function(){try{var t=parseYmd(TODAY||d.from||d.to);t.setDate(t.getDate()+30);return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())}catch(e){return '—'}})();
  var issDate=dfmt(TODAY||d.to||d.from);
  var head='ايكون للمباني سابقة التجهيز والكرفانات';
  var lg=$('.logo'),logo=lg?lg.src:'';
  var B='border:1px solid #e6edf4;border-radius:10px;padding:11px 13px;background:#f8fbfd;flex:1';
  var K='display:block;font-size:9.5px;letter-spacing:.06em;color:#93a1b1;margin-bottom:5px;font-weight:700';
  var C='background:#f5f8fb;border:1px solid #e6edf4;border-radius:8px;padding:9px 11px;flex:1';
  var rowS='display:flex;justify-content:space-between;font-size:12px;padding:6px 0;color:#566478;border-bottom:1px dashed #e6edf4';
  return '<div data-egclaim="1" dir="'+(rtl?'rtl':'ltr')+'" style="font-family:Segoe UI,Arial,sans-serif;color:#16212e;background:#fff;padding:22px 24px 20px;border-top:6px solid #0b2136;position:relative">'
   +'<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><button id="egClaimLang" type="button" style="background:#0b2136;color:#fff;border:0;border-radius:999px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">'+(rtl?'EN':'عربي')+'</button>'+(d.si>0?'<button id="egClaimKind" type="button" style="background:#fff;color:#0b2136;border:1.5px solid #0b2136;border-radius:999px;padding:6px 14px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">'+esc(SI?T.kmain:T.kinv)+'</button>':'')+'</div>'
   +'<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap">'
   +'<div style="display:flex;align-items:center;gap:12px">'+(logo?'<img src="'+logo+'" style="height:48px" alt="">':'')
   +'<div><div style="font-size:17px;font-weight:800;color:#0b2136;line-height:1.3">'+esc(head)+'</div>'
   +'<div style="font-size:10.5px;color:#7c8b9c;letter-spacing:.04em;margin-top:3px;direction:ltr">Prefabricated Buildings &amp; Caravans</div></div></div>'
   +'<div style="text-align:'+(rtl?'left':'right')+'"><div style="font-size:23px;font-weight:800;letter-spacing:.1em;color:#0b2136;line-height:1">'+esc(SI?T.sititle:T.title)+'</div>'
   +'<div style="font-size:11.5px;color:#7c8b9c;margin-top:6px;letter-spacing:.05em;direction:ltr">'+esc(no)+'</div></div></div>'
   +'<div style="display:flex;gap:14px;margin-top:16px">'
   +'<div style="'+B+'"><span style="'+K+'">'+esc(T.from)+'</span><b style="font-size:13px;display:block">'+esc(iss)+'</b><i style="font-style:normal;font-size:11px;color:#7c8b9c;display:block;margin-top:3px">'+esc(head)+'</i></div>'
   +'<div style="'+B+'"><span style="'+K+'">'+esc(T.to)+'</span><b style="font-size:13px;display:block">'+esc(client)+'</b><i style="font-style:normal;font-size:11px;color:#7c8b9c;display:block;margin-top:3px">'+esc(T.site)+': '+esc(proj||'—')+'</i></div></div>'
   +'<div style="display:flex;gap:10px;margin-top:12px">'
   +'<div style="'+C+'"><span style="'+K+'">'+esc(T.no)+'</span><b style="font-size:12px;direction:ltr;display:block">'+esc(no)+'</b></div>'
   +'<div style="'+C+'"><span style="'+K+'">'+esc(T.issue)+'</span><b style="font-size:12px;direction:ltr;display:block">'+esc(issDate)+'</b></div>'
   +'<div style="'+C+'"><span style="'+K+'">'+esc(T.period)+'</span><b style="font-size:12px;direction:ltr;display:block">'+esc(dfmt(d.from)+' - '+dfmt(d.to))+'</b></div>'
   +'<div style="'+C+'"><span style="'+K+'">'+esc(T.due)+'</span><b style="font-size:12px;direction:ltr;display:block">'+esc(dfmt(due))+'</b></div></div>'
   +'<div style="display:flex;gap:18px;margin-top:18px;align-items:flex-start;flex-wrap:wrap">'
   +'<div style="flex:1 1 100%;min-width:0">'
   +'<div style="font-size:10.5px;letter-spacing:.06em;color:#7c8b9c;font-weight:700;margin-bottom:8px">'+esc(T.sum)+'</div>'
   +'<table style="width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse"><colgroup><col style="width:60%"><col style="width:40%"></colgroup><tbody>'
   +(SI?('<tr><td style="padding:9px 10px;font-size:12.5px;color:#566478;border-bottom:1px solid #eef3f8">'+esc(T.silab)+'</td><td style="padding:9px 10px;font-size:12.5px;border-bottom:1px solid #eef3f8;text-align:left;font-weight:700;white-space:nowrap">'+esc(client)+'</td></tr>'+'<tr><td style="padding:9px 10px;font-size:13.5px;font-weight:800;color:#0b2136;background:#f5f8fb">'+esc(T.siamt)+'</td><td style="padding:9px 10px;font-size:13.5px;font-weight:800;color:#0b2136;background:#f5f8fb;text-align:left;white-space:nowrap">'+fm2(d.si)+' '+esc(T.cur)+'</td></tr>'):('<tr><td style="padding:9px 10px;font-size:12.5px;color:#566478;border-bottom:1px solid #eef3f8">'+esc(T.lab)+'</td><td style="padding:9px 10px;font-size:12.5px;border-bottom:1px solid #eef3f8;text-align:left;font-weight:700;white-space:nowrap">'+st.workers+' '+esc(T.wrk)+'</td></tr>'
   +'<tr><td style="padding:9px 10px;font-size:12.5px;color:#566478;border-bottom:1px solid #eef3f8">'+esc(T.occ)+'</td><td style="padding:9px 10px;font-size:12.5px;border-bottom:1px solid #eef3f8;text-align:left;font-weight:700">'+st.occs+'</td></tr>'
   +'<tr><td style="padding:9px 10px;font-size:12.5px;color:#566478;border-bottom:1px solid #eef3f8">'+esc(T.days)+'</td><td style="padding:9px 10px;font-size:12.5px;border-bottom:1px solid #eef3f8;text-align:left;font-weight:700;white-space:nowrap">'+st.days+' '+esc(T.day)+'</td></tr>'
   +'<tr><td style="padding:9px 10px;font-size:13.5px;font-weight:800;color:#0b2136;background:#f5f8fb">'+esc(T.amt)+'</td><td style="padding:9px 10px;font-size:13.5px;font-weight:800;color:#0b2136;background:#f5f8fb;text-align:left;white-space:nowrap">'+fm2(d.sub)+' '+esc(T.cur)+'</td></tr>'
))
   +'</tbody></table>'
   +'<div style="font-size:11px;color:#7c8b9c;line-height:1.7;margin-top:8px">'+esc(SI?T.sinote:T.note)+'</div></div>'
   +'<div style="flex:1 1 240px;min-width:0;max-width:100%">'
   +(SI?'':('<div style="'+rowS+'"><span>'+esc(T.sub)+'</span><b style="color:#16212e;direction:ltr">'+fm2(d.sub)+'</b></div>'
   +'<div style="'+rowS+'"><span>'+esc(T.vat)+'</span><b style="color:#16212e;direction:ltr">'+fm2(d.vat)+'</b></div>'
   +'<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#0b2136;padding:7px 0;border-bottom:1px solid #dbe4ee"><span>'+esc(T.tot)+'</span><span style="direction:ltr">'+fm2(d.total)+'</span></div>'
   +(d.cit>0?'<div style="'+rowS+'"><span>'+esc(T.cit)+'</span><b style="color:#16212e;direction:ltr">- '+fm2(d.cit)+'</b></div>':'')
))
   +'<div style="display:flex;justify-content:space-between;align-items:center;background:#0b2136;color:#fff;font-weight:800;font-size:15px;padding:12px 14px;border-radius:10px;margin-top:10px"><span>'+esc(SI?T.sinet:T.net)+'</span><b style="direction:ltr">'+fm2(SI?d.si:d.net)+' '+esc(T.cur)+'</b></div></div></div>'
   +'<div style="display:flex;gap:14px;margin-top:18px;border-top:1px solid #eef3f8;padding-top:12px;flex-wrap:wrap">'
   +'<div style="flex:1;min-width:220px;font-size:10.5px;color:#566478;line-height:1.8"><span style="'+K+'">'+esc(T.pay)+'</span>'+esc(T.payv)+'<br>'+esc(T.ben)+': '+esc(iss)+'<br>'+esc(T.bank)+': '+esc(T.bankv)+'</div>'
   +'<div style="flex:1;min-width:180px;font-size:10.5px;color:#566478;line-height:1.8"><span style="'+K+'">'+esc(T.curk)+'</span>'+esc(T.curv)+'<br><span style="'+K+';margin-top:8px">'+esc(T.ref)+'</span>'+esc(no)+' · '+esc(dfmt(d.from)+' - '+dfmt(d.to))+'</div></div>'
   +'<div style="display:flex;gap:14px;margin-top:18px;flex-wrap:wrap">'
   +'<div style="flex:1;min-width:120px;border:1px dashed #c6d3e0;border-radius:8px;padding:24px 8px 8px;font-size:10.5px;color:#7c8b9c;text-align:center">'+esc(T.s1)+'</div>'
   +'<div style="flex:1;min-width:120px;border:1px dashed #c6d3e0;border-radius:8px;padding:24px 8px 8px;font-size:10.5px;color:#7c8b9c;text-align:center">'+esc(T.s2)+'</div>'
   +'<div style="flex:1;min-width:120px;border:1px dashed #c6d3e0;border-radius:8px;padding:24px 8px 8px;font-size:10.5px;color:#7c8b9c;text-align:center">'+esc(T.s3)+'</div>'
   +'<div style="width:110px;border:1px dashed #c6d3e0;border-radius:8px;padding:24px 8px 8px;font-size:10.5px;color:#7c8b9c;text-align:center">'+esc(T.stamp)+'</div></div>'
   +'</div>';
}
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest&&e.target.closest('#egClaimLang');
  if(!b)return;
  egClaimLang=(egClaimLang==='en'?'ar':'en');
  try{renderInv()}catch(x){}
},true);
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest&&e.target.closest('#egClaimKind');
  if(!b)return;
  egClaimKind=(egClaimKind==='si'?'main':'si');
  try{renderInv()}catch(x){}
},true);

function invHtml(d){
  try{d=Object.assign({},d,{lines:(d.lines||[]).slice().sort(function(a,b){return ((+b.tot||0)-(+a.tot||0))||((+b.h||0)-(+a.h||0))})})}catch(e){}
  if(typeof EGM!=='undefined'&&EGM&&typeof egClaimHtml==='function'){var _siOnly=false;try{_siOnly=(typeof egClaimKind!=='undefined'&&egClaimKind==='si')}catch(_e){}if(!_siOnly&&d&&d.lines&&d.lines.length&&typeof egStmtHtml==='function'){try{return egStmtHtml(d)}catch(_e2){}}try{var h_=egClaimHtml(d);setTimeout(egClaimFit,0);setTimeout(egClaimFit,300);return h_}catch(e){}}
  const lg=$('.logo'),logo=lg?lg.src:'',pc=+d.pct;
  let st=d.st||'',dBy=d.apvBy||'',dAt=String(d.apvAt||'').slice(0,10);
  if(!st||!dBy){try{const r=invFind('contractor',d.name,d.from,d.to)[0];if(r){if(!st)st=invSt(r);if(!dBy)dBy=r.apvBy||'';if(!dAt)dAt=String(r.apvAt||'').slice(0,10)}}catch(e){}}
  if(!st)st='draft';
  const apvBy=dBy,apvAt=dAt;
  const stamp=st==='approved'&&(apvBy||apvAt)
    ?'<div style="margin-top:4px;font-size:10.5px;color:#1f7a45;font-weight:700">'+esc(apvBy)+(apvAt?' · '+apvAt:'')+'</div>':'';
  const APV=st==='approved'
    ?'<span style="display:inline-block;background:#e7f5ec;color:#1f7a45;border:1px solid #1f7a45;border-radius:5px;padding:3px 10px;font-size:12px;font-weight:700">APPROVED</span>'+stamp
    :(st==='reviewed'?'<span style="display:inline-block;background:#e8f0f8;color:#0b2136;border:1px solid #0b2136;border-radius:5px;padding:3px 10px;font-size:12px;font-weight:700">UNDER REVIEW</span>'
    :(d.no?'<span style="display:inline-block;background:#fdf3e2;color:#a8660a;border:1px solid #d99a1c;border-radius:5px;padding:3px 10px;font-size:12px;font-weight:700">PENDING APPROVAL</span>':''));
  const cell='border-bottom:1px solid #e2e8f0;padding:9px 10px;';
  const hcell='background:#0b2136;color:#fff;padding:10px;font-size:13.5px;font-weight:700;border:1px solid #0b2136;text-align:center;white-space:normal;overflow-wrap:break-word;vertical-align:middle;';
  const sumq=k=>(d.daily||[]).reduce((a,x)=>a+(+x[k]||0),0);
  const rows=d.lines.map((l,i)=>{
    const bg=i%2?'background:#f6f9fc;':'';
    return '<tr style="'+bg+'">'
      +'<td style="'+cell+'font-weight:700;color:#0f1c2b;text-align:center;white-space:normal;overflow-wrap:break-word;word-break:break-word;line-height:1.35;vertical-align:top"><span>'+esc((typeof EGM!=='undefined'&&EGM)?l.job:jobEn(l.job))+'</span></td>'
      +'<td style="'+cell+'text-align:center;white-space:nowrap;vertical-align:top">'+(d.fmtH||fh)(l.h)+'</td>'
      +'<td style="'+cell+'text-align:center;white-space:nowrap;vertical-align:top">'+fm(l.rate)+'</td>'
      +'<td style="'+cell+'text-align:center;font-weight:700;white-space:nowrap;vertical-align:top">'+fm(l.tot)+'</td></tr>';
  }).join('');
  const drows=(d.daily||[]).map((x,i)=>{
    const dt=parseYmd(x.date),fr=dt.getDay()===5,bg=fr?'background:#fff4e0;':(i%2?'background:#f6f9fc;':'');
    const c=v=>'<td style="'+cell+'text-align:center">'+v+'</td>';
    return '<tr style="'+bg+'">'+'<td style="'+cell+'text-align:left;font-weight:700">'+dt.toLocaleDateString('en-GB',{weekday:'short'})+' '+dmy(x.date)+'</td>'
      +c(x.b)+c(fm(x.bv))+c(x.l)+c(fm(x.lv))+c(x.d)+c(fm(x.dv))+c('<b>'+fm(x.tot)+'</b>')+'</tr>';
  }).join('');
  const dtot=d.daily?'<tr style="background:#efe9da;font-weight:700"><td style="'+cell+'text-align:left">Total</td>'
    +[sumq('b'),fm(sumq('bv')),sumq('l'),fm(sumq('lv')),sumq('d'),fm(sumq('dv')),fm(sumq('tot'))].map(v=>'<td style="'+cell+'text-align:center">'+v+'</td>').join('')+'</tr>':'';
  const head=d.daily
    ?'<thead><tr><th rowspan="2" style="'+hcell+'">Date</th><th colspan="2" style="'+hcell+'">Breakfast</th><th colspan="2" style="'+hcell+'">Lunch</th><th colspan="2" style="'+hcell+'">Dinner</th><th rowspan="2" style="'+hcell+'">Total ('+ICU()+')</th></tr>'
     +'<tr>'+['Qty','Value ('+ICU()+')','Qty','Value ('+ICU()+')','Qty','Value ('+ICU()+')'].map(h=>'<th style="'+hcell+'font-size:12px">'+h+'</th>').join('')+'</tr></thead>'
    :'<thead><tr><th style="'+hcell+'">'+(d.lo||'Occupation')+'</th><th style="'+hcell+'">'+(d.lh||'Total Hrs')+'</th><th style="'+hcell+'">'+(d.lr||'Hourly Rate')+' ('+ICU()+')</th><th style="'+hcell+'">Total ('+ICU()+')</th></tr></thead>';
  const tr=(lab,val,strong)=>'<tr><td style="padding:8px 10px;text-align:left;color:'+(strong?'#0f1c2b':'#566478')+';font-size:'+(strong?'14px':'13px')+';font-weight:'+(strong?'700':'400')+';border-bottom:1px solid #e2e8f0">'+lab+'</td>'
    +'<td style="padding:8px 10px;text-align:right;font-size:'+(strong?'14px':'13px')+';font-weight:'+(strong?'700':'400')+';border-bottom:1px solid #e2e8f0;white-space:nowrap;overflow:hidden">'+val+'</td></tr>';
  const mealRow=d.meal?tr(esc(d.meal.label),fm(d.meal.val)+' '+ICU(),false):'';
  const dedL=d.ded||[],dedT=dedL.reduce((a,x)=>a+x.val,0);
  const dedTbl=dedL.length?'<div style="margin-top:14px;font-size:12px;font-weight:700;color:#0b2136;letter-spacing:.05em">DEDUCTIONS</div><table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:12.5px;border:1px solid #e2e8f0;margin-top:4px"><colgroup><col style="width:32%"><col style="width:20%"><col style="width:11%"><col style="width:9%"><col style="width:14%"><col style="width:14%"></colgroup><thead><tr>'+['Reason','Occupation','Workers','Days','Day Rate (8h)','Amount ('+ICU()+')'].map((h,i)=>'<th style="background:#8a1f26;color:#fff;padding:7px 8px;text-align:center;white-space:normal;overflow-wrap:break-word">'+h+'</th>').join('')+'</tr></thead><tbody>'
    +dedL.map((x,i)=>'<tr style="'+(i%2?'background:#fbf5f5;':'')+'"><td style="'+cell+'text-align:center;white-space:normal;overflow-wrap:break-word;word-break:break-word;line-height:1.35;vertical-align:top">'+(esc(x.label)||'-')+'</td><td style="'+cell+'text-align:center;white-space:normal;overflow-wrap:break-word;word-break:break-word;line-height:1.35;vertical-align:top">'+esc((typeof EGM!=='undefined'&&EGM)?x.job:jobEn(x.job))+'</td><td style="'+cell+'text-align:center">'+x.w+'</td><td style="'+cell+'text-align:center">'+x.d+'</td><td style="'+cell+'text-align:center">'+fm(x.rate*8)+'</td><td style="'+cell+'text-align:center;font-weight:700;color:#8a1f26">- '+fm(x.val)+'</td></tr>').join('')+'</tbody></table>':'';
  const dedRows=dedL.length?tr('Subtotal before Deductions',fm(d.sub+dedT)+' '+ICU(),false)+tr('Total Deductions','- '+fm(dedT)+' '+ICU(),false):'';
  const totals=d.noVat
    ?'<tr><td style="padding:10px;text-align:left;background:#0b2136;color:#fff;font-weight:700;font-size:15px;border-radius:0 0 0 6px">'+(d.lt||'Total Invoice')+'</td><td style="padding:10px;text-align:right;background:#0b2136;color:#fff;font-weight:700;font-size:16px;border-radius:0 0 6px 0;white-space:nowrap">'+fm(d.total)+' '+ICU()+'</td></tr>'
    :tr((d.lt?d.lt+' ':'')+(dedL.length?'Net Subtotal (without VAT)':'Subtotal (without VAT)'),fm(d.sub)+' '+ICU(),false)
     +tr('VAT '+pc+'%',fm(d.vat)+' '+ICU(),false)
     +'<tr><td style="padding:10px;text-align:left;background:#0b2136;color:#fff;font-weight:700;font-size:15px">'+(d.lt?d.lt+' ':'')+'Total (including VAT)</td><td style="padding:10px;text-align:right;background:#0b2136;color:#fff;font-weight:700;font-size:16px;white-space:nowrap">'+fm(d.total)+' '+ICU()+'</td></tr>'+(typeof EGM!=='undefined'&&EGM&&(d.cit>0||d.si>0)?(d.cit>0?tr('Commercial & Industrial Profits Tax Withholding ('+(d.citP||0)+'%)','- '+fm(d.cit)+' '+ICU(),false):'')+(d.si>0?tr('Social Insurance',(d.siMode==='add'?'+ ':'- ')+fm(d.si)+' '+ICU(),false):'')+'<tr><td style="padding:10px;text-align:left;background:#0f1c2b;color:#fff;font-weight:700;font-size:15px">Net payable</td><td style="padding:10px;text-align:right;background:#0f1c2b;color:#fff;font-weight:700;font-size:16px;white-space:nowrap">'+fm(d.net)+' '+ICU()+'</td></tr>':'');
  const sig=lab=>'<td style="width:33%;padding:26px 14px 0;vertical-align:bottom"><div style="border-top:1.5px solid #0f1c2b;padding-top:6px;font-size:12.5px;color:#566478;text-align:center">'+lab+'</div></td>';
  const info=(lab,val)=>'<td style="padding:10px 12px;vertical-align:top"><div style="font-size:10.5px;letter-spacing:.06em;color:#8794a5;text-transform:uppercase">'+lab+'</div><div style="font-size:14px;font-weight:700;color:#0f1c2b;margin-top:3px">'+val+'</div></td>';
  return '<div style="font-family:Arial,Tahoma,\'Segoe UI\',sans-serif;color:#0f1c2b;background:#fff;box-sizing:border-box;direction:ltr;max-width:794px;margin:0 auto;padding:0 0 6px" translate="no">'
   +'<table style="width:100%;border-collapse:collapse;table-layout:fixed"><tr>'
   +'<td style="width:96px;vertical-align:middle;padding:0">'+(logo?'<img src="'+logo+'" style="height:64px" alt="">':'')+'</td>'
   +'<td style="text-align:center;vertical-align:middle;padding:0 8px"><div style="font-size:19px;font-weight:700;color:#0b2136;direction:rtl">'+(function(){try{return localStorage.getItem('icon_co')==='eg'?'شركة ايكون للمبانى سابقة التجهيز والكرافانات':'شركة تطوير المباني الجاهزة الصناعية'}catch(e){return 'شركة تطوير المباني الجاهزة الصناعية'}}())+'</div><div style="font-size:12.5px;color:#566478;margin-top:3px">'+(function(){try{return localStorage.getItem('icon_co')==='eg'?'ICON Prefabricated Buildings Company':'Tatweer Prefabricated Buildings Company'}catch(e){return 'Tatweer Prefabricated Buildings Company'}}())+'</div></td>'
   +'<td style="width:150px;text-align:right;vertical-align:middle;padding:0"><div style="display:inline-block;background:#0b2136;color:#fff;padding:7px 16px;border-radius:6px;font-size:15px;font-weight:700;letter-spacing:.12em">INVOICE</div>'+(APV?'<div style="margin-top:6px">'+APV+'</div>':'')+'</td>'
   +'</tr></table>'
   +'<div style="height:3px;background:#d62b34;margin:12px 0 0"></div>'
   +'<table style="width:100%;border-collapse:collapse;table-layout:fixed;background:#f6f9fc;border:1px solid #e2e8f0;margin:0 0 14px"><tr>'
   +(d.no?info('Invoice No.',esc(d.no))+info('Issue Date',dmy(d.issued)):'')
   +info(d.sl||'Supplier',esc(d.name||''))
   +info('Period','From '+dmy(d.from)+' to '+dmy(d.to))
   +'</tr></table>'
   +'<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:13.5px;border:1px solid #e2e8f0">'+head+'<tbody>'+(d.daily?drows+dtot:rows)+'</tbody></table>'+dedTbl
   +'<div style="margin-top:8px;overflow:hidden">'
   +'<div style="float:left;width:44%;padding:8px 12px 0 0;font-size:11.5px;color:#8794a5;line-height:1.7">'+(EGM?'Amounts are day wages (attendance days × day rate) plus night hours after 16:30 at the night hourly rate. ':'Hours are the counted hours for external labour, from the first check-in to the last check-out (Friday uses the multiplier). ')+'Amounts in '+ICUN()+'.</div>'
   +'<table style="float:right;width:360px;table-layout:fixed;border-collapse:collapse;border:1px solid #e2e8f0;border-top:0"><colgroup><col style="width:210px"><col style="width:150px"></colgroup>'+mealRow+dedRows+totals+'</table>'
   +'<div style="clear:both"></div></div>'
   +'<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:18px"><tr>'+sig('Supplier Approval')+sig('HR &amp; Admin')+(d.noPM?'<td style="width:33%"></td>':sig('Project Manager'))+'</tr></table>'
   +'</div>';
}

/* ---------- v8d: invoice deductions editor ---------- */
var DEDR=[];
var LASTL=[];
function dedCalc(lines){
  LASTL=lines;
  return (DEDR||[]).map(r=>{const ln=lines.find(l=>l.job+'|'+l.rate===r.k),w=parseFloat(r.w),dd=parseFloat(r.d);
    if(!ln||!(w>0)||!(dd>0))return null;
    return{label:(r.t||'').trim(),job:ln.job,rate:ln.rate,w:w,d:dd,val:Math.round(w*dd*8*ln.rate*100)/100}}).filter(Boolean);
}
function dedOpts(){
  return (LASTL||[]).map(l=>({k:l.job+'|'+l.rate,t:jobEn(l.job)+' ('+fm(l.rate)+' '+ICU()+'/h)'}));
}
var dedSig='';
function dedDraw(force){
  const box=$('#iDedBox');if(!box)return;
  const opts=dedOpts(),sig=JSON.stringify(opts)+'|'+(DEDR||[]).length;
  if(!force&&sig===dedSig)return;dedSig=sig;
  box.innerHTML=(DEDR||[]).map((r,i)=>'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;align-items:center" data-di="'+i+'">'
   +'<input type="text" data-df="t" placeholder="السبب (غياب، تأخير...)" value="'+esc(r.t||'')+'" style="flex:2;min-width:140px">'
   +'<select data-df="k" style="flex:2;min-width:160px"><option value="">المهنة</option>'+opts.map(o=>'<option value="'+esc(o.k)+'"'+(o.k===r.k?' selected':'')+'>'+esc(o.t)+'</option>').join('')+'</select>'
   +'<input type="number" min="0" step="any" data-df="w" placeholder="العمال" value="'+esc(r.w||'')+'" style="width:80px">'
   +'<input type="number" min="0" step="any" data-df="d" placeholder="الأيام" value="'+esc(r.d||'')+'" style="width:80px">'
   +'<button class="btn sm" type="button" data-ddel="'+i+'">حذف</button></div>').join('');
}
$('#iDedAdd').addEventListener('click',()=>{DEDR.push({t:'',k:'',w:'',d:''});dedDraw(true)});
$('#iDedBox').addEventListener('input',e=>{const row=e.target.closest('[data-di]');if(!row)return;DEDR[+row.dataset.di][e.target.dataset.df]=e.target.value;renderInv()});
$('#iDedBox').addEventListener('change',e=>{const row=e.target.closest('[data-di]');if(!row)return;DEDR[+row.dataset.di][e.target.dataset.df]=e.target.value;renderInv()});
$('#iDedBox').addEventListener('click',e=>{const b=e.target.closest('[data-ddel]');if(!b)return;DEDR.splice(+b.dataset.ddel,1);dedDraw(true);renderInv()});

/* ---------- v8e: resolve all shown alerts at once ---------- */
let alAllArm=false;
function alShownOpen(){
  const f=$('#alFrom').value,t=$('#alTo').value,tr=$('#alTrade').value,ty=$('#alType').value;
  return alCompute().filter(a=>!a.res&&(!f||a.date>=f)&&(!t||a.date<=t)&&(!tr||(tr==='_none'?!(a.e.trade&&trObj(a.e.trade)):a.e.trade===tr))&&(!ty||a.type===ty));
}
$('#alAll').addEventListener('click',async()=>{
  if(isViewer()||!needDb())return;
  const rows=alShownOpen(),b=$('#alAll');
  if(!rows.length){toast('لا توجد تنبيهات مفتوحة لحلها');return}
  if(!alAllArm){alAllArm=true;b.textContent='تأكيد: حل '+rows.length+' تنبيه';toast('سيتم تسجيل '+rows.length+' تنبيه كـ«تم الحل» (تبقى في قائمة «تم حلها»). اضغط مرة أخرى للتأكيد');setTimeout(()=>{alAllArm=false;b.textContent='تم حل كل المعروض'},8000);return}
  alAllArm=false;b.textContent='تم حل كل المعروض';
  const at=new Date().toISOString(),by=AUTH.user?AUTH.user.u:'';let n=0;
  for(const a of rows){const rec={key:a.key,note:'حل جماعي',by:by,at:at};if(!await safe(()=>DB.collection('alertres').doc(uid(a.key)).set(rec)))break;S.alres=S.alres.filter(r=>r.key!==a.key).concat([rec]);n++}
  alMemo.sig='';renderAlerts();toast('تم حل '+n+' تنبيه');
});

let __dayInit=false;
function syncToday(){
  if(!S.dateAuto)return;
  if(!(S.punchDocs&&S.punchDocs[TODAY]))return;
  if(S.date!==TODAY){S.date=TODAY;const el=document.getElementById('dDate');if(el)el.value=TODAY;renderDaily()}
  if(S.tkDate!==TODAY)S.tkDate=TODAY;
}
function initDayDefaults(){
  const hasP=k=>{const p=S.punchDocs&&S.punchDocs[k];return !!(p&&p.items&&p.items.length)};
  const ks=Object.keys(S.punchDocs||{}).filter(k=>k<=TODAY&&hasP(k)).sort();if(!ks.length)return;
  const last=ks[ks.length-1];
  if(!hasP(TODAY)){if(S.date===TODAY||!hasP(S.date))S.date=last;if(!S.tkDate||!hasP(S.tkDate))S.tkDate=last}
  else{if(S.dateAuto)S.date=TODAY;if(!S.tkDate)S.tkDate=TODAY}
  if(__dayInit)return;__dayInit=true;
  const cur=TODAY.slice(0,7),cnt={};ks.forEach(k=>{const m=k.slice(0,7);cnt[m]=(cnt[m]||0)+1});
  if((cnt[cur]||0)<5){const ms=Object.keys(cnt).filter(m=>m<=cur&&cnt[m]>=5).sort();if(ms.length){const el=document.getElementById('mMonth');if(el&&el.value===cur)el.value=ms[ms.length-1]}}
}
function lgShowForm(){var f=$('#lgForm');if(f)f.hidden=false}
function lgRetryOn(){var r=$('#lgRetry');if(r)r.hidden=false;lgShowForm()}
function lgRetryOff(){var r=$('#lgRetry');if(r)r.hidden=true}
function lgFail(msg){var m=$('#lgMsg');if(m)m.textContent=msg;lgRetryOn()}
try{var _lr=$('#lgRetry');if(_lr)_lr.addEventListener('click',function(){location.reload()})}catch(e){}
function startDb(){
  const note=$('#netNote');
  const timer=setTimeout(()=>{note.textContent='تعذر الوصول للبيانات حتى الآن. قد تكون البيانات المعروضة غير محدثة.';note.hidden=false},10000);
  const ok=snap=>{if(!snap.metadata.fromCache){clearTimeout(timer);note.hidden=true}};
  const err=e=>{clearTimeout(timer);var m1=(e&&e.code==='revoked')?'لا تملك صلاحية عرض هذه البيانات.':'تعذر تحميل البيانات.';note.textContent=m1;note.hidden=false;try{lgFail(m1)}catch(_e){}};
  DB.collection('users').onSnapshot(s=>{AUTH.users=s.docs.map(d=>d.data());ok(s);renderLogin()},err);
  DB.collection('access').onSnapshot(s=>{AUTH.access=s.docs.map(d=>d.data());ok(s);renderLogin()},err);
  window.__dbRest=function(){if(window.__dbRestDone)return;window.__dbRestDone=1;
  DB.collection('employees').onSnapshot(s=>{S.emps=s.docs.map(d=>Object.assign({id:d.id},d.data()));ok(s);rebuild();if(S.tab==='moves'){try{renderMoves($('#mvMgr'))}catch(e){}}try{window.__tkKick&&window.__tkKick()}catch(e){}},err);
  DB.collection('events').onSnapshot(s=>{S.events=s.docs.map(d=>Object.assign({id:d.id},d.data()));ok(s);renderAll()},err);
  DB.collection('hadj').onSnapshot(s=>{S.hadj={};s.docs.forEach(d=>{S.hadj[d.id]=d.data()});ok(s);renderAll()},err);
  DB.collection('punches').onSnapshot(s=>{S.punchDocs={};s.docs.forEach(d=>{S.punchDocs[d.id]=d.data()});try{initDayDefaults();syncToday()}catch(e){console.error(e)}ok(s);rebuild();try{window.__tkKick&&window.__tkKick()}catch(e){}},err);
  DB.collection('receipts').onSnapshot(s=>{S.receipts={};s.docs.forEach(d=>{S.receipts[d.id]=d.data()});ok(s);renderDaily();resolveNames()},err);
  DB.doc('settings/meals').onSnapshot(s=>{S.mc=Object.assign({},MC0,s.exists?s.data():{});try{mcToUi()}catch(e){}ok(s);try{renderMeal()}catch(e){}try{renderInv()}catch(e){}},err);
  DB.doc('settings/trades').onSnapshot(s=>{S.tr=Object.assign({list:[]},s.exists?s.data():{});ok(s);renderTrades();renderEmps()},err);
  if(COID==='sa')DB.collection('settings').onSnapshot(s=>{S.ksaProjectShifts=s.docs.filter(d=>d.id.startsWith('projshift_')).map(d=>d.data()).filter(x=>x&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.start)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.end)&&x.end>x.start&&validProjectShiftDate(x.from));renderKsaProjectShifts();renderDaily();renderMonthly();renderAlerts()},err);
  DB.collection('empdocs').onSnapshot(s=>{S.empdocs={};s.docs.forEach(d=>{S.empdocs[d.id]=d.data()});try{mountEmpDocsCard()}catch(e){}try{renderEmpDocs(S.editCode)}catch(e){}},err);
  DB.doc('settings/projects').onSnapshot(s=>{S.pj=s.exists?s.data():null;ok(s);renderProjects();renderDaily();renderMonthly();renderExec();renderEmps();if(S.tab==='moves'){try{renderMoves($('#mvMgr'))}catch(e){}}},err);
  DB.doc('settings/alerts').onSnapshot(s=>{S.ar=s.exists?s.data():null;ok(s);renderAlerts()},err);
  DB.collection('alertres').onSnapshot(s=>{S.alres=s.docs.map(d=>{const o=d.data();try{Object.defineProperty(o,'_id',{value:d.id,enumerable:false})}catch(e){}return o});ok(s);renderAlerts()},err);
  DB.collection('invoices').onSnapshot(s=>{S.invs=s.docs.map(d=>Object.assign({id:d.id},d.data()));ok(s);try{renderInvLog()}catch(e){}try{renderInv()}catch(e){}try{renderMeal()}catch(e){}try{renderPest()}catch(e){}},err);
  DB.doc('settings/plan').onSnapshot(s=>{S.plan=Object.assign({jobs:{}},s.exists?s.data():{});if(!S.plan.jobs||typeof S.plan.jobs!=='object')S.plan.jobs={};ok(s);renderExec()},err);
  DB.doc('settings/mealsout').onSnapshot(s=>{S.mo=Object.assign({days:{}},s.exists?s.data():{});if(!S.mo.days||typeof S.mo.days!=='object')S.mo.days={};ok(s);try{renderMealOut()}catch(e){}},err);
  DB.doc('settings/perms').onSnapshot(s=>{const v=(s.exists&&s.data())?s.data():null;S.pm=(v&&Array.isArray(v.invapv))?v:null;ok(s);try{renderUsers()}catch(e){}try{renderInvLog()}catch(e){}try{renderInv()}catch(e){}},err);
  DB.doc('settings/main').onSnapshot(s=>{S.cfg=Object.assign({},DEF,s.exists?s.data():{});ok(s);renderAll()},err);
  };
  if(window.AUTH&&AUTH.user){try{window.__dbRest()}catch(e){}}
}
(async function(){
  try{
    if(!window.claude||!window.claude.use){$('#netNote').textContent='التخزين غير متاح في هذا العرض، افتح الصفحة من حسابك لحفظ البيانات.';$('#netNote').hidden=false;lgFail('التخزين غير متاح في هذا العرض، افتح الصفحة من حسابك.');return}
    const r=await Promise.all([window.claude.use('db'),window.claude.use('downloads'),window.claude.use('user')]);
    DB=r[0];DL=r[1];U=r[2];
    if(!DB){$('#netNote').textContent='حفظ البيانات يحتاج تسجيل الدخول لحسابك.';$('#netNote').hidden=false;lgFail('تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت ثم أعد المحاولة.');return}
    startDb();
    /* a saved session loads the state before these subscriptions exist, so push the loaded state to them once */
    try{if(window.__ik&&window.__ik.notifyAll)window.__ik.notifyAll()}catch(e){}
  }catch(e){$('#netNote').textContent='تعذر تشغيل التخزين.';$('#netNote').hidden=false;lgFail('تعذر تشغيل التخزين. تحقق من الإنترنت ثم أعد المحاولة.')}
})();
(function(){
  setTimeout(async function(){
    try{
      var _last=0;try{_last=+(localStorage.getItem('ikchk')||0)}catch(e){}
      if(Date.now()-_last<21600000)return;
      try{if(navigator.connection&&navigator.connection.saveData)return}catch(e){}
      try{localStorage.setItem('ikchk',String(Date.now()))}catch(e){}
      const r=await fetch('index.html?cb='+Date.now(),{cache:'no-store'});
      const t=await r.text();
      const m=/BUILD_ID='([^']+)'/.exec(t);
      if(m&&m[1]!==BUILD_ID){var el=document.getElementById('netNote');if(el){el.textContent='في نسخة أحدث من التطبيق ('+m[1]+'). اضغط تحديث الصفحة.';el.hidden=false}}
    }catch(e){}
  },4000);
})();
/* FEAT1 */
/* ---------- feat1: invoice payment status + edit log ---------- */
S.logs=S.logs||{};
const invPaid=x=>+((x.pay&&x.pay.paid)||0);
const invStatus=x=>{const t=+x.total||0,p=invPaid(x);return p<=0?'unpaid':(p>=t-0.005?'paid':'part')};
const invPill=x=>{const s=invStatus(x);const c=s==='paid'?'var(--ok)':(s==='part'?'#a8700f':'var(--bad)');const l=s==='paid'?'مدفوعة':(s==='part'?'مدفوعة جزئياً':'غير مدفوعة');return '<span class="pill" style="--c:'+c+';margin-inline-end:4px">'+l+'</span>'};
const _ril=renderInvLog;
renderInvLog=function(){
  _ril();
  try{
    const b=document.getElementById('lBody');if(!b)return;
    const sel=document.getElementById('lType'),t=sel?sel.value:'';
    const vis=(S.invs||[]).filter(x=>!t||x.type===t).sort((a,c)=>String(c.issuedAt).localeCompare(String(a.issuedAt)));
    Array.from(b.querySelectorAll('tr')).forEach((tr,i)=>{
      const x=vis[i];if(!x)return;const pc=tr.querySelector('td.pay');if(!pc)return;
      const rem=Math.max(0,(+x.total||0)-invPaid(x));
      pc.innerHTML='<div class="paybox">'+invPill(x)+(rem>0.005?'<small class="muted">متبقي '+money(rem)+'</small>':'')+'<button class="btn sm" data-ipay="'+esc(x.id)+'">تسجيل دفعة</button></div>';
    });
    renderPaySum();renderLogs();
  }catch(e){}
};
function renderPaySum(){
  const box=document.getElementById('paySum');if(!box)return;
  const g={};
  (S.invs||[]).forEach(x=>{const k=x.type+'|'+(x.name||'—');const o=g[k]=g[k]||{type:x.type,name:x.name||'—',tot:0,paid:0};o.tot+=+x.total||0;o.paid+=invPaid(x)});
  const rows=Object.values(g).filter(o=>o.tot>0);
  if(!rows.length){box.innerHTML='';return}
  const cT=rows.filter(o=>o.type==='contractor').reduce((a,o)=>({tot:a.tot+o.tot,paid:a.paid+o.paid}),{tot:0,paid:0});
  const mT=rows.filter(o=>o.type==='meals').reduce((a,o)=>({tot:a.tot+o.tot,paid:a.paid+o.paid}),{tot:0,paid:0});
  const kp=(l,v)=>'<div class="kpi"><small>'+l+'</small><b>'+v+'</b></div>';
  box.innerHTML='<div class="kpis">'+kp('متبقي للمقاولين '+((typeof COID!=='undefined'&&COID==='eg')?'(جنيه مصري)':'(ريال)'),money(Math.max(0,cT.tot-cT.paid)))+kp('متبقي للمطاعم '+((typeof COID!=='undefined'&&COID==='eg')?'(جنيه مصري)':'(ريال)'),money(Math.max(0,mT.tot-mT.paid)))+'</div>'+
   '<div class="tablebox"><table><thead><tr><th>النوع</th><th>الاسم</th><th>الإجمالي</th><th>المسدد</th><th>المتبقي</th></tr></thead><tbody>'+
   rows.sort((a,b)=>(a.type==='contractor'?0:1)-(b.type==='contractor'?0:1)).map(o=>'<tr><td>'+(o.type==='meals'?'وجبات':'مقاول')+'</td><td>'+esc(o.name)+'</td><td>'+money(o.tot)+'</td><td>'+money(o.paid)+'</td><td><b style="color:'+(o.tot-o.paid>0.005?'var(--bad)':'var(--ok)')+'">'+money(Math.max(0,o.tot-o.paid))+'</b></td></tr>').join('')+
   '</tbody></table></div>';
}
let logsOpen=false,logsAll=false;
function renderLogs(){
  let box=document.getElementById('logsBox');
  if(!box){
    const anchor=document.getElementById('paySum')||document.getElementById('lKpi');
    if(!anchor)return;
    box=document.createElement('div');box.id='logsBox';
    anchor.insertAdjacentElement('afterend',box);
  }
  const all=Object.values(S.logs||{}).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const n=all.length,list=logsAll?all:all.slice(0,5);
  const L={rate:'سعر ساعة',hours:'ساعات',invoice:'فاتورة',punch:'تصحيح بصمة',lock:'إغلاق/فتح شهر',restore:'استرجاع نسخة'};
  const cl='padding:3px 8px;font-size:12px;line-height:1.35';
  box.innerHTML='<div class="card" style="margin-top:10px;padding:8px 12px"><details id="logsDet"'+(logsOpen?' open':'')+'>'
    +'<summary style="cursor:pointer;font-weight:700;font-size:15px;color:var(--ink);list-style:none;display:flex;align-items:center;gap:8px"><span>سجل التعديلات على البيانات (ليس الفواتير)</span><span class="muted" style="font-weight:400;font-size:13px">('+n+')</span><span class="muted" style="margin-inline-start:auto;font-size:12px;font-weight:400">'+(logsOpen?'إخفاء':'عرض')+'</span></summary>'
    +(n?'<div class="tablebox" style="margin-top:8px"><table style="font-size:12px"><thead><tr><th style="'+cl+'">الوقت</th><th style="'+cl+'">بواسطة</th><th style="'+cl+'">النوع</th><th style="'+cl+'">التفاصيل</th></tr></thead><tbody>'
      +list.map(r=>'<tr><td style="'+cl+';white-space:nowrap">'+dmy(String(r.at).slice(0,10))+' '+String(r.at).slice(11,16)+'</td><td style="'+cl+'">'+esc(r.by||'—')+'</td><td style="'+cl+';white-space:nowrap">'+esc((r.kind==='hours'&&/^تنبيه موقع/.test(String(r.txt||'')))?'تنبيه موقع':(L[r.kind]||r.kind))+'</td><td style="'+cl+'">'+esc(r.txt)+'</td></tr>').join('')
      +'</tbody></table></div>'
      +(n>5?'<div style="margin-top:6px"><button class="btn sm" data-logsall="1">'+(logsAll?'عرض أقل':'عرض الكل ('+n+')')+'</button></div>':'')
      :'<p class="muted" style="margin:6px 0 0;font-size:13px">لا توجد تعديلات مسجلة بعد.</p>')
    +'</details></div>';
  if(!box.dataset.wired){box.dataset.wired='1';
    box.addEventListener('click',e=>{const b=e.target.closest('[data-logsall]');if(!b)return;e.preventDefault();logsAll=!logsAll;renderLogs()});
    box.addEventListener('toggle',e=>{const d=e.target;if(d&&d.id==='logsDet'){logsOpen=d.open;const s=d.querySelector('summary span:last-child');if(s)s.textContent=logsOpen?'إخفاء':'عرض'}},true);
  }
}
function payDlg(x){
  if(isViewer()){toast(roMsg());return}
  const t=+x.total||0,paid=invPaid(x),rem=Math.max(0,t-paid);
  const d=document.createElement('div');
  d.id='payDlg';
  d.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(15,28,43,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  d.innerHTML='<div class="card" style="max-width:420px;width:100%;background:var(--surface,#fff);padding:16px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.2)">'+
   '<h3 style="margin:0 0 6px">تسجيل دفعة · '+esc(x.no)+'</h3>'+
   '<p class="muted" style="margin:0 0 10px">الإجمالي '+money(t)+' ريال · المسدد '+money(paid)+' · المتبقي '+money(rem)+'</p>'+
   '<div class="field"><label for="payAmt">إجمالي المسدد على الفاتورة (ريال)</label><input id="payAmt" type="number" min="0" step="any" value="'+paid+'"></div>'+
   '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="paySave">حفظ</button><button class="btn" id="payFull">سداد كامل</button><button class="btn" id="payZero">إلغاء السداد</button><button class="btn" id="payClose">إغلاق</button></div></div>';
  document.body.appendChild(d);
  const amt=()=>d.querySelector('#payAmt');
  d.querySelector('#payFull').onclick=()=>{amt().value=t};
  d.querySelector('#payZero').onclick=()=>{amt().value=0};
  d.querySelector('#payClose').onclick=()=>d.remove();
  d.addEventListener('click',e=>{if(e.target===d)d.remove()});
  d.querySelector('#paySave').onclick=async()=>{
    const v=Math.max(0,Math.min(t,+amt().value||0));
    const up=Object.assign({},x,{pay:{paid:v,at:new Date().toISOString(),by:AUTH.user?AUTH.user.u:''}});
    if(!needDb())return;
    if(!await safe(()=>DB.collection('invoices').doc(x.id).set(up)))return;
    S.invs=(S.invs||[]).map(y=>y.id===x.id?up:y);
    d.remove();renderInvLog();toast(v>=t-0.005?'تم تسجيل سداد كامل':(v>0?'تم تسجيل دفعة جزئية':'تم إلغاء السداد'));
  };
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ipay]');if(!b)return;const x=(S.invs||[]).find(y=>y.id===b.dataset.ipay);if(x)payDlg(x)});
(function waitDb(){try{if(DB){DB.collection('logs').onSnapshot(s=>{S.logs={};s.docs.forEach(d=>{S.logs[d.id]=d.data()});renderLogs()});return}}catch(e){}setTimeout(waitDb,600)})();
(function waitSum(){try{if(document.getElementById('lKpi')&&!document.getElementById('paySum')){const b=document.createElement('div');b.id='paySum';document.getElementById('lKpi').insertAdjacentElement('afterend',b);renderPaySum();renderLogs();return}}catch(e){}setTimeout(waitSum,600)})();

/* FEAT2 */
/* ---------- feat2: worker statement (كشف حساب العامل) ---------- */
(function(){
var stmtCode=null,stmtMonth=null;
function money2(n){try{return money(n)}catch(e){return (+n||0).toFixed(2)}}
S.wadj=S.wadj||{};
var WDB=null;
function wdb(){return WDB}
async function loadAdj(){try{if(!WDB)WDB=await window.claude.use('db');var sn=await WDB.collection('wadj').get();var o={};sn.docs.forEach(function(d){o[d.id]=d.data()});S.wadj=o}catch(e){window.__se=String(e)}}
window.claude.use('db').then(function(d){WDB=d}).catch(function(){});
(function sub(){
  if(!WDB){window.__sw=(window.__sw||0)+1;setTimeout(sub,700);return}
  try{WDB.collection('wadj').onSnapshot(function(sn){
    window.__sc=(window.__sc||0)+1;var o={};sn.docs.forEach(function(d){o[d.id]=d.data()});S.wadj=o;
    try{var mo=document.getElementById('stmtModal');if(mo&&!mo.hidden&&stmtCode)openStmt(stmtCode,true)}catch(e){}
    try{renderMonthly()}catch(e){}
  },function(){})}catch(e){window.__se=String(e);setTimeout(sub,2000)}
})();
var KIND_L={advance:'سلفة',deduction:'خصم',bonus:'مكافأة'},MODE_L={fixed:'مبلغ ثابت',pct:'نسبة من المستحق',perday:'مبلغ عن كل يوم حضور'};
function adjList(code,m){
  return Object.keys(S.wadj||{}).map(function(k){return S.wadj[k]}).filter(function(r){return r&&String(r.code)===String(code)&&r.month===m}).sort(function(a,b){return String(a.date).localeCompare(String(b.date))});
}
function adjAmt(r,t,gross){
  var v=+r.value||0;
  if(r.mode==='pct')return gross*v/100;
  if(r.mode==='perday'){
    var min=(+r.minh||0)*60,n=t.detail.filter(function(x){return x.key==='present'&&(x.worked||0)>=min&&(x.worked||0)>0}).length;
    return n*v;
  }
  return v;
}
function defPct(){var c=(S.wadj||{})._cfg;return c&&+c.pct>0?+c.pct:0}
function ovPct(code){var o=(S.wadj||{})['_ov_'+code];return o&&o.pct!=null&&o.pct!==''?+o.pct:null}
function bonusPct(code){var o=ovPct(code);return o!=null?o:defPct()}
function adjSum(t,m,gross){
  var out={adv:0,ded:0,bonus:0,rows:[],pct:bonusPct(t.emp.code),auto:0};
  out.auto=gross*out.pct/100;out.bonus+=out.auto;
  adjList(t.emp.code,m).forEach(function(r){
    var a=adjAmt(r,t,gross);out.rows.push({r:r,a:a});
    if(r.kind==='bonus')out.bonus+=a;else if(r.kind==='deduction')out.ded+=a;else out.adv+=a;
  });
  return out;
}
function stmtData(code,m){
  var st=monthStats(m,mFilt(),mRng());
  var t=null;
  for(var i=0;i<st.length;i++){if(String(st[i].emp.code)===String(code)||String(st[i].emp.id)===String(code)){t=st[i];break}}
  return t;
}
function stmtHtml(t,m){
  var e=t.emp,ds=monthDays(m).filter(function(d){var rng=mRng();return !rng||(+d.slice(8)>=rng[0]&&+d.slice(8)<=rng[1])});
  var rows=t.detail.map(function(r,i){
    var d=ds[i]||'',stt=ST[r.key]||{label:''};
    return '<tr><td>'+dmy(d)+'</td><td>'+(d?parseYmd(d).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG',{weekday:'long'}):'')+'</td>'+
      '<td>'+esc(stt.label)+'</td><td>'+(r.in?fmt(r.in):'—')+'</td><td>'+(r.out?fmt(r.out):'—')+'</td>'+
      '<td>'+(r.worked!=null?hrs(r.worked):'—')+'</td><td>'+(r.ot?hrs(r.ot):'—')+'</td><td>'+(r.mult&&r.mult>1?'× '+r.mult:'—')+'</td></tr>';
  }).join('');
  var rate=rateOf(e),daily=(t.ext||payOf(e)==='daily');
  var gross=daily?t.amt:0,aj=adjSum(t,m,gross),net=gross+aj.bonus-aj.adv-aj.ded;
  var has=aj.rows.length>0||aj.auto>0;
  var payRows='<table><tbody>'+
    '<tr><th style="width:42%">نظام الحساب</th><td>'+esc(payLabel(e))+'</td></tr>'+
    '<tr><th>سعر الساعة</th><td>'+(rate!=null&&rate!==''?money2(rate)+' '+curTxt():'—')+'</td></tr>'+
    '<tr><th>الساعات المحتسبة</th><td>'+(daily?hrs(t.pm):'—')+'</td></tr>'+
    '<tr><th>إجمالي المستحق</th><td><b>'+(daily?money2(gross)+' '+curTxt():'—')+'</b></td></tr>'+
    '<tr><th>المكافأة ('+aj.pct+'% من المستحق)</th><td>'+(aj.bonus?'+ '+money2(aj.bonus)+' '+curTxt():'0.00 '+curTxt())+'</td></tr>'+
    '<tr><th>السلف</th><td>'+(aj.adv?'− '+money2(aj.adv)+' '+curTxt():'0.00 '+curTxt())+'</td></tr>'+
    '<tr><th>الخصومات</th><td>'+(aj.ded?'− '+money2(aj.ded)+' '+curTxt():'0.00 '+curTxt())+'</td></tr>'+
    '<tr><th>الصافي</th><td><b>'+((daily||has)?money2(net)+' '+curTxt():'—')+'</b></td></tr>'+
    '</tbody></table>';
  var adjTbl=aj.rows.length?'<h2>تفاصيل المكافآت والسلف والخصومات</h2><table><thead><tr><th>التاريخ</th><th>النوع</th><th>الطريقة</th><th>القيمة</th><th>المبلغ</th><th>السبب</th></tr></thead><tbody>'+aj.rows.map(function(x){
    var r=x.r,val=r.mode==='pct'?r.value+'%':(r.mode==='perday'?r.value+' / يوم'+(+r.minh?' (من '+r.minh+' ساعة)':''):money2(r.value));
    return '<tr><td>'+dmy(r.date)+'</td><td>'+KIND_L[r.kind]+'</td><td>'+MODE_L[r.mode]+'</td><td>'+esc(val)+'</td><td>'+(r.kind==='bonus'?'+':'−')+money2(x.a)+'</td><td>'+esc(r.reason||'—')+'</td></tr>'}).join('')+'</tbody></table>':'';
  var sum='<table><tbody><tr>'+
    '<th>أيام الحضور</th><td>'+t.present+'</td><th>أيام الغياب</th><td>'+t.absent+'</td>'+
    '<th>الإجازات</th><td>'+(t.leave||0)+'</td><th>المرضي</th><td>'+(t.sick||0)+'</td></tr><tr>'+
    '<th>المأموريات</th><td>'+(t.mission||0)+'</td><th>السفر</th><td>'+(t.travel||0)+'</td>'+
    '<th>مرات التأخير</th><td>'+t.lateN+'</td><th>دقائق التأخير</th><td>'+t.lateM+'</td></tr><tr>'+
    '<th>ساعات العمل</th><td>'+hrs(t.worked)+'</td><th>ساعات الإضافي</th><td>'+hrs(t.ot)+'</td>'+
    '<th>الوردية</th><td>'+(shiftOf(e)==='2'?'الثانية':'الأولى')+'</td><th>المهنة</th><td>'+esc(e.job||'—')+'</td></tr>'+
    '</tbody></table>';
  return '<h2>ملخص الشهر</h2>'+sum+'<h2>المستحقات</h2>'+payRows+adjTbl+
    '<h2>تفصيل الأيام</h2><table><thead><tr><th>التاريخ</th><th>اليوم</th><th>الحالة</th><th>دخول</th><th>خروج</th><th>ساعات</th><th>إضافي</th><th>المضاعف</th></tr></thead><tbody>'+
    (rows||'<tr><td colspan="8">لا توجد أيام في هذه الفترة.</td></tr>')+'</tbody></table>'+
    '<p style="font-size:11px;margin-top:6px">العطلة الأسبوعية والإجازات الرسمية لا تُحسب غياباً. العمالة الخارجية: الراتب = الساعات المحتسبة × سعر الساعة، والجمعة بالمضاعف. المعيّن بدون راتب محسوب في هذا الكشف.</p>';
}
function stmtSub(t,m){
  var e=t.emp;
  return 'شهر '+m+' · '+(hideId()?'—':e.name+' ('+e.code+')')+(e.job?' · '+e.job:'')+(e.sup?' · '+e.sup:'');
}
function openStmt(code,keep){
  var m=$('#mMonth').value||TODAY.slice(0,7);
  var t=stmtData(code,m);
  if(!t){toast('لا توجد بيانات لهذا العامل في هذا الشهر');return}
  stmtCode=code;stmtMonth=m;
  var mo=document.getElementById('stmtModal');
  if(!mo){
    mo=document.createElement('div');
    mo.id='stmtModal';
    mo.style.cssText='position:fixed;inset:0;background:rgba(11,33,54,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:20px;overflow:auto';
    document.body.appendChild(mo);
  }
  mo.innerHTML='<div class="card" style="max-width:900px;width:100%;background:#fff;margin:auto">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+
      '<h2 style="margin:0">كشف حساب العامل</h2>'+
      '<div class="dnav"><button class="btn primary" id="stmtPdf">تحميل PDF</button>'+
      '<button class="btn" id="stmtPrint">ملف للطباعة</button>'+
      '<button class="btn" id="stmtClose">إغلاق</button></div></div>'+
    '<p class="muted" style="margin:0 0 10px">'+esc(stmtSub(t,m))+'</p>'+
    '<div id="stmtBody">'+stmtHtml(t,m)+'</div></div>';
  mo.hidden=false;
  if(!document.body.classList.contains('viewer')){
    var f=document.createElement('div');f.className='card';f.style.marginTop='12px';
    f.innerHTML='<h2 style="margin:0 0 8px">إضافة سلفة / خصم</h2><div class="dfilt" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">'+
     '<div class="field"><label>النوع</label><select id="adK"><option value="advance">سلفة</option><option value="deduction">خصم</option></select></div>'+
     '<div class="field"><label>الطريقة</label><select id="adM"><option value="fixed">مبلغ ثابت</option></select></div>'+
     '<div class="field"><label>القيمة</label><input type="number" id="adV" min="0" step="0.01" style="width:100px"></div>'+
     '<div class="field" id="adHW" hidden><label>أقل ساعات لليوم الكامل</label><input type="number" id="adH" min="0" step="0.5" value="0" style="width:90px"></div>'+
     '<div class="field"><label>التاريخ</label><input type="date" id="adD" value="'+TODAY+'"></div>'+
     '<div class="field" style="flex:1;min-width:140px"><label>السبب</label><input id="adR" placeholder="السبب"></div>'+
     '<button class="btn primary" id="adGo">إضافة</button></div><div id="adMsg" class="muted" style="margin-top:6px"></div>';
    mo.firstChild.insertBefore(f,document.getElementById('stmtBody'));
    document.getElementById('adM').onchange=function(){document.getElementById('adHW').hidden=this.value!=='perday'};
    document.getElementById('adGo').onclick=async function(){
      var v=+document.getElementById('adV').value,msg=document.getElementById('adMsg');
      if(!(v>0)){msg.textContent='اكتب القيمة';return}
      var d=document.getElementById('adD').value||TODAY;
      var id='A'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
      var rec={id:id,code:String(t.emp.code),month:m,kind:document.getElementById('adK').value,mode:document.getElementById('adM').value,value:v,minh:+document.getElementById('adH').value||0,reason:document.getElementById('adR').value.trim(),date:d,at:new Date().toISOString(),by:(AUTH.user&&AUTH.user.u)||''};
      try{await WDB.collection('wadj').doc(id).set(rec);await loadAdj();openStmt(stmtCode,true);msg.textContent='تمت الإضافة'}catch(e){msg.textContent='تعذر الحفظ'}
    };
    var ov=document.createElement('div');ov.style.cssText='display:flex;gap:8px;align-items:flex-end;margin-top:10px;flex-wrap:wrap';
    ov.innerHTML='<div class="field"><label>نسبة المكافأة لهذا العامل % (فارغ = النسبة العامة '+defPct()+'%)</label><input type="number" id="ovP" min="0" step="0.1" style="width:110px" value="'+(ovPct(t.emp.code)!=null?ovPct(t.emp.code):'')+'"></div><button class="btn" id="ovGo">حفظ النسبة</button>';
    f.appendChild(ov);
    document.getElementById('ovGo').onclick=async function(){
      var v=document.getElementById('ovP').value,id='_ov_'+t.emp.code;
      try{if(v==='')await WDB.collection('wadj').doc(id).delete();else await WDB.collection('wadj').doc(id).set({id:id,pct:+v,at:new Date().toISOString()});await loadAdj();openStmt(stmtCode,true);document.getElementById('adMsg').textContent='تم حفظ النسبة'}catch(e){document.getElementById('adMsg').textContent='تعذر الحفظ'}
    };
    var list=adjList(t.emp.code,m);
    if(list.length){var ul=document.createElement('div');ul.style.marginTop='8px';ul.innerHTML=list.map(function(r){return '<div style="display:flex;gap:8px;align-items:center;margin:2px 0"><span>'+dmy(r.date)+' · '+KIND_L[r.kind]+' · '+MODE_L[r.mode]+' · '+r.value+(r.reason?' · '+esc(r.reason):'')+'</span><button class="btn sm" data-wadel="'+esc(r.id)+'">حذف</button></div>'}).join('');f.appendChild(ul)}
  }
  document.getElementById('stmtClose').onclick=function(){mo.hidden=true};
  document.getElementById('stmtPrint').onclick=function(){
    var doc=printHtml('كشف حساب العامل',stmtSub(t,m),stmtHtml(t,m));
    saveHtml('statement-'+t.emp.code+'-'+m+'.html',doc);
  };
  document.getElementById('stmtPdf').onclick=function(){
    var doc=printHtml('كشف حساب العامل',stmtSub(t,m),stmtHtml(t,m));
    sendPdf(doc,'statement-'+t.emp.code+'-'+m+'.pdf',false,true);
  };
}
function adjBadges(){
  try{
    var m=$('#mMonth').value,b=document.getElementById('mBody');if(!b||!m)return;
    var st=monthStats(m,mFilt(),mRng()),by={};st.forEach(function(t){by[t.emp.code]=t});
    Array.prototype.forEach.call(b.querySelectorAll('tr'),function(tr){
      var sm=tr.querySelector('small');if(!sm)return;var t=by[sm.textContent.trim()];if(!t)return;
      var old=tr.querySelector('.adjb');if(old)old.remove();
      var gross=(t.ext||payOf(t.emp)==='daily')?t.amt:0,aj=adjSum(t,m,gross);if(!aj.rows.length&&!aj.auto)return;
      var sp=document.createElement('small');sp.className='adjb';sp.style.display='block';
      sp.textContent=(aj.bonus?'مكافأة '+aj.pct+'% +'+money2(aj.bonus)+' ':'')+(aj.adv?'سلف −'+money2(aj.adv)+' ':'')+(aj.ded?'خصم −'+money2(aj.ded):'');
      tr.children[1].insertBefore(sp,tr.children[1].querySelector('[data-stmt]'));
    });
  }catch(e){window.__e3=String(e)}
}
function addBtns(){
  try{
    var b=document.getElementById('mBody');if(!b)return;
    Array.prototype.forEach.call(b.querySelectorAll('tr'),function(tr){
      if(tr.querySelector('[data-stmt]'))return;
      var td=tr.firstElementChild;if(!td)return;
      var sm=tr.querySelector('small');if(!sm)return;
      var code=sm.textContent.trim();if(!code)return;
      var btn=document.createElement('button');
      btn.className='btn sm';btn.setAttribute('data-stmt',code);btn.textContent='كشف حساب';
      btn.style.marginInlineStart='6px';
      var cell=tr.children[1]||td;cell.appendChild(btn);
    });
  }catch(e){window.__e2=String(e)}
}
(function(){var b=document.getElementById('mBody');if(!b)return;
  new MutationObserver(function(){addBtns();adjBadges()}).observe(b,{childList:true});addBtns();loadAdj().then(adjBadges);})();
function setupCard(){
  var p=document.getElementById('p-setup');if(!p||document.getElementById('bonCard'))return;
  var c=document.createElement('div');c.className='card';c.id='bonCard';c.style.marginTop='12px';
  c.innerHTML='<h2 style="margin:0 0 8px">المكافأة</h2><div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap"><div class="field"><label for="bonDef">النسبة العامة % من إجمالي المستحق (لكل العمال)</label><input type="number" id="bonDef" min="0" step="0.1" style="width:110px"></div><button class="btn primary" id="bonSave">حفظ</button><span id="bonMsg" class="muted"></span></div><p class="muted" style="font-size:13px;margin-top:6px">يمكن تحديد نسبة مختلفة لكل عامل من كشف حسابه. المكافأة تُحسب على إجمالي المستحق وتظهر سطراً مستقلاً في الكشف والتقرير الشهري.</p>';
  p.appendChild(c);
  document.getElementById('bonDef').value=defPct()||'';
  document.getElementById('bonSave').onclick=async function(){
    var v=+document.getElementById('bonDef').value||0;
    try{await WDB.collection('wadj').doc('_cfg').set({id:'_cfg',pct:v,at:new Date().toISOString()});document.getElementById('bonMsg').textContent='تم الحفظ'}catch(e){document.getElementById('bonMsg').textContent='تعذر الحفظ'}
  };
}
setupCard();
setInterval(function(){var i=document.getElementById('bonDef');if(i&&document.activeElement!==i)i.value=defPct()||''},2000);
window.__f2=1;
document.addEventListener('click',async function(ev){
  var dl=ev.target.closest&&ev.target.closest('[data-wadel]');
  if(dl){try{await WDB.collection('wadj').doc(dl.getAttribute('data-wadel')).delete();await loadAdj();openStmt(stmtCode,true)}catch(e){toast('تعذر الحذف')}return}
  var b=ev.target.closest&&ev.target.closest('[data-stmt]');
  if(!b)return;
  ev.preventDefault();
  await loadAdj();openStmt(b.getAttribute('data-stmt'));
});
/* ---------- payslip (كشف راتب) ---------- */
var SLIP_MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var SLIP_MON_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
function SL(a,e){return LANG==='en'?e:a}
function slipStat(code,m){
  var st=monthStats(m,null,null,true);
  for(var i=0;i<st.length;i++){if(String(st[i].emp.code)===String(code))return st[i]}
  return null;
}
function slipMonthTxt(m){var i=(+m.slice(5,7)||1)-1;return ((LANG==='en'?SLIP_MON_EN:SLIP_MON)[i]||'')+' '+m.slice(0,4)}
function empOptsHtml(){return activeEmps().map(function(e,i){return '<option value="'+esc(e.code)+'">'+(hideId()?('#'+(i+1)+(e.job?' · '+esc((window.jobEn||function(x){return x})(e.job)):'')):(esc(e.code)+' · '+esc(e.name)+(e.job?' · '+esc((window.jobEn||function(x){return x})(e.job)):'')))+'</option>'}).join('')}
function slipMonthDefault(){var ks=Object.keys(S.punchDocs||{}).sort();return (S.punchDocs&&S.punchDocs[TODAY])?TODAY.slice(0,7):(ks.length?ks[ks.length-1].slice(0,7):TODAY.slice(0,7))}
function slipFill(){
  var se=document.getElementById('slipEmp'),sm=document.getElementById('slipMonth');
  if(!se||!sm)return;
  var cur=se.value;
  se.innerHTML=empOptsHtml();
  try{
    var _n=document.getElementById('slipNote');
    if(_n&&!se.options.length){
      var _all=(typeof activeEmps==='function')?activeEmps().length:0;
      _n.textContent=_all?('لا يوجد عامل مطابق. عندك '+_all+' عامل مسجل — استخدم القائمة التانية «قسيمة الراتب» أو غيّر الشهر.'):'لسه لا يوجد عمال محمّلين — لو الشاشة فاضية بعد ثانية اعمل تحديث (F5).';
    }
  }catch(e){}
  if(cur&&se.querySelector('option[value="'+cur+'"]'))se.value=cur;
  if(!sm.value)sm.value=slipMonthDefault();
}
/* كشف راتب في الصفحة الرئيسية: نفس الورقة ونفس الأرقام، اختيار العامل والشهر من الرئيسية */
var HSK='all';
function hsKindSet(k){
  HSK=(k==='emp'||k==='ext')?k:'all';
  var box=document.getElementById('hsKind');
  if(box)[].forEach.call(box.querySelectorAll('[data-hk]'),function(b){b.classList.toggle('primary',b.getAttribute('data-hk')===HSK)});
  hsFill();hsRender();
}
function hsList(q){
  var all=activeEmps().filter(function(e){return HSK==='all'||((HSK==='ext')===(e.kind==='ext'))});
  q=String(q||'').trim().toLowerCase();
  if(!q)return all;
  return all.filter(function(e){
    return [e.name,e.code,e.iqama,e.job].some(function(v){return v!=null&&String(v).toLowerCase().indexOf(q)>=0});
  });
}
function hsOptsHtml(list){
  var one=function(e){
    var lab=hideId()?('#'+esc(e.name)):(esc(e.code)+' · '+esc(e.name));
    if(!hideId()&&e.iqama)lab+=' · '+esc(e.iqama);
    if(e.job)lab+=' · '+esc((window.jobEn||function(x){return x})(e.job));
    return '<option value="'+esc(e.code)+'">'+lab+'</option>';
  };
  var emps=list.filter(function(e){return e.kind!=='ext'}),exts=list.filter(function(e){return e.kind==='ext'});
  var grp=function(t,arr){return arr.length?'<optgroup label="'+esc(t)+' ('+arr.length+')">'+arr.map(one).join('')+'</optgroup>':''};
  return grp(SL('المعينون','Own employees'),emps)+grp(SL('عمالة خارجية','External labor'),exts);
}
function hsFill(){
  if(hideId())return; /* كشف الراتب غير متاح لحساب المشاهدة أصلاً: لا نبنيه ولا نملأ قوائمه */
  var se=document.getElementById('hsEmp'),sm=document.getElementById('hsMonth'),qi=document.getElementById('hsQ');
  if(!se||!sm)return;
  var q=qi?qi.value:'',cur=se.value,list=hsList(q);
  try{
    var _note0=document.getElementById('hsNote');
    if(!list.length){
      var _all=activeEmps().length;
      if(_note0)_note0.textContent=_all?('لا يوجد عامل مطابق للفلتر الحالي — عندك '+_all+' عامل مسجل. غيّر النوع لـ«الكل» أو امسح البحث.'):'لسه لا يوجد عمال محمّلين. لو الشاشة فاضية بعد ثانية، اعمل تحديث للصفحة (F5).';
    }else if(_note0&&/لا يوجد عامل مطابق|لسه لا يوجد عمال/.test(_note0.textContent||'')){_note0.textContent=''}
  }catch(e){}
  se.innerHTML=hsOptsHtml(list);
  if(cur&&se.querySelector('option[value="'+cur+'"]'))se.value=cur;
  else if(list.length)se.value=String(list[0].code);
  var c=document.getElementById('hsCount');
  if(c)c.textContent=q.trim()?(list.length?(list.length===1?SL('عامل واحد مطابق','1 matching worker'):list.length+SL(' عامل مطابق',' matching workers')):SL('لا يوجد عامل مطابق','No matching worker')):(list.length?list.length+SL(' عامل',' workers'):SL('لا يوجد عمال','No workers'));
  if(!sm.value){var s2=document.getElementById('slipMonth');sm.value=(s2&&s2.value)||slipMonthDefault()}
}
function hsRender(){
  if(hideId())return;
  var box=document.getElementById('hsBox'),note=document.getElementById('hsNote');
  if(!box)return;
  var code=(document.getElementById('hsEmp')||{}).value,m=(document.getElementById('hsMonth')||{}).value;
  if(!code||!m){box.innerHTML='<div class="empty">'+SL('اختر العامل والشهر.','Pick a worker and a month.')+'</div>';if(note)note.textContent='';return}
  var _e1=activeEmps().filter(function(x){return String(x.code)===String(code)})[0];
  if(egIsDaily(_e1)){
    var _h2=egDailySlipHtml(code,m);
    if(_h2){box.innerHTML=_h2;if(note)note.textContent='كشف يومية: أيام الحضور × اليومية + ساعات السهر × سعر الساعة.';return}
  }
  var d=slipData(code,m);
  if(!d){box.innerHTML='<div class="empty">'+SL('لا توجد بيانات لهذا العامل في هذا الشهر.','No data for this worker in this month.')+'</div>';if(note)note.textContent='';return}
  if(note)note.textContent=SL('الساعات المحتسبة ','Counted hours ')+hrs(d.cntH)+SL(' · الصافي ',' · Net ')+(d.hasRate?money2(d.net)+(LANG==='en'?' SAR':' '+curTxt()):SL(d.sal?'غير محسوب (الراتب الشهري غير مسجل)':'غير محسوب (سعر الساعة ناقص)',d.sal?'not calculated (monthly salary missing)':'not calculated (hourly rate missing)'));
  box.innerHTML='<div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><div style="background:#f6f8fb;border:1px solid #d7dee8;border-radius:10px;padding:10px;min-width:640px">'+slipSheet(d)+'</div></div>';
}
function slipData(code,m){
  var t=slipStat(code,m);
  if(!t)return null;
  var e=t.emp,ext=!!t.ext||payOf(e)==='daily',rate=rateOf(e),hasRate=rate>0;
  var gross=ext?t.amt:0,aj=adjSum(t,m,gross),net=gross+aj.bonus-aj.adv-aj.ded;
  var actH=ext?t.hrs:t.worked,otM=ext?0:t.ot,cntH=t.pm;
  var miss=[];
  if(!hasRate)miss.push(payOf(e)!=='daily'
    ?SL('الراتب الشهري غير مسجل للعامل، فالمستحق والصافي مش محسوبين.','Monthly salary is not set for this worker, so gross and net are not calculated.')
    :SL('سعر الساعة غير مسجل للعامل، فالمستحق والصافي مش محسوبين.','Hourly rate is not set for this worker, so gross and net are not calculated.'));
  if(ext)miss.push(SL('الإضافي غير محتسب للعمالة الخارجية: الساعات من أول بصمة لآخر بصمة.','Overtime is not counted for external labor: hours run from the first punch to the last.'));
  if(!aj.rows.length&&!aj.bonus)miss.push(SL('لا مكافآت ولا سلف ولا خصومات مسجلة لهذا الشهر.','No bonus, advances or deductions recorded for this month.'));
  if(isExcl(e))miss.push(SL('العامل مستبعد من '+dmy(e.excl)+'، فالأيام بعد الاستبعاد غير محسوبة.','The worker is excluded from '+dmy(e.excl)+', so days after that are not counted.'));
  return {t:t,e:e,m:m,ext:ext,rate:rate,hasRate:hasRate,sal:(payOf(e)!=='daily'),gross:gross,aj:aj,net:net,actH:actH,otM:otM,cntH:cntH,miss:miss};
}
function slipSheet(d){
  var e=d.e,lg=document.querySelector('.logo'),logo=lg?lg.src:'';
  var RTL=LANG!=='en',SAR=(LANG==='en'?'SAR':curTxt());
  var td='padding:6px 8px;border:1px solid #cbd5e1;font-size:13px;word-wrap:break-word';
  var th='padding:6px 8px;border:1px solid #cbd5e1;font-size:13px;background:#efe9da;color:#0b2136;font-weight:700;width:22%';
  var kv=function(a,b,c,f){return '<tr><th style="'+th+'">'+a+'</th><td style="'+td+'">'+b+'</td><th style="'+th+'">'+c+'</th><td style="'+td+'">'+f+'</td></tr>'};
  var moneyRow=function(a,b,strong){return '<tr><th style="'+th+'">'+a+'</th><td style="'+td+(strong?';font-weight:700;font-size:15px;background:#fff3c4':'')+'">'+b+'</td></tr>'};
  var payTxt=payOf(e)==='monthly'?SL('معين','Salaried'):payOf(e)==='daily'?SL('يومية','Daily wage'):SL('غير محدد','Unspecified');
  var info='<table style="width:100%;border-collapse:collapse;table-layout:fixed">'+
    kv(SL('الكود','Code'),hideId()?'—':esc(e.code),SL('الاسم','Name'),hideId()?'—':esc(e.name))+
    kv(SL('المهنة','Profession'),esc(e.job||'—'),SL('المشروع','Project'),esc(pjOf(e)||'—'))+
    kv(SL('شركة التوريد','Supplier'),esc(e.sup||'—'),SL('الوردية','Shift'),shiftOf(e)==='2'?SL('الثانية','Second'):SL('الأولى','First'))+
    kv(SL('نظام الحساب','Pay system'),esc(payTxt),SL('الجنسية','Nationality'),esc(e.nat||'—'))+
    kv(SL('القطاع','Sector'),esc(e.sector||'—'),SL('الوظيفة','Position'),esc(e.pos||'—'))+
    kv(SL('نوع العقد','Contract type'),esc(ctypeTxt(e.ctype)||'—'),SL('القسم','Department'),esc(e.dept||'—'))+
    '</table>';
  var head=function(a){return '<th style="'+th+';width:auto">'+a+'</th>'};
  var cell=function(v,strong){return '<td style="'+td+(strong?';font-weight:700;font-size:15px':';font-size:15px')+'">'+v+'</td>'};
  var days='<table style="width:100%;border-collapse:collapse;table-layout:fixed;text-align:center"><tr>'+
    head(SL('أيام الحضور','Present days'))+head(SL('أيام الغياب','Absent days'))+head(SL('إجازات','Leave'))+head(SL('مرضي','Sick'))+head(SL('مأموريات','Missions'))+head(SL('سفر','Travel'))+
    '</tr><tr>'+cell(d.t.present,1)+cell(d.t.absent)+cell(d.t.leave||0)+cell(d.t.sick||0)+cell(d.t.mission||0)+cell(d.t.travel||0)+'</tr></table>';
  var hours='<table style="width:100%;border-collapse:collapse;table-layout:fixed;text-align:center"><tr>'+
    head(SL('الساعات الفعلية','Actual hours'))+head(SL('الساعات المحتسبة','Counted hours'))+head(SL('ساعات الإضافي','Overtime hours'))+
    '</tr><tr>'+cell(hrs(d.actH),1)+cell(hrs(d.cntH),1)+cell(d.otM?hrs(d.otM):'—')+'</tr></table>';
  var pay='<table style="width:100%;border-collapse:collapse;table-layout:fixed">'+
    moneyRow(SL('سعر الساعة','Hourly rate'),d.hasRate?money2(d.rate)+' '+SAR:'—')+
    moneyRow(SL('إجمالي المستحق','Gross'),d.hasRate?money2(d.gross)+' '+SAR:'—')+
    moneyRow(SL('المكافأة','Bonus')+(d.aj.bonus?' ('+d.aj.pct+'%)':''),d.aj.bonus?'+ '+money2(d.aj.bonus)+' '+SAR:'0.00 '+SAR)+
    moneyRow(SL('السلف','Advances'),d.aj.adv?'− '+money2(d.aj.adv)+' '+SAR:'0.00 '+SAR)+
    moneyRow(SL('الخصومات','Deductions'),d.aj.ded?'− '+money2(d.aj.ded)+' '+SAR:'0.00 '+SAR)+
    moneyRow(SL('الصافي المستحق','Net payable'),d.hasRate?money2(d.net)+' '+SAR:'—',true)+
    '</table>';
  var sig='<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:22px"><tr>'+
    [SL('توقيع العامل','Worker signature'),SL('الموارد البشرية','Human resources'),SL('مدير المشروع','Project manager')].map(function(x){return '<td style="width:33%;padding:26px 8px 4px;border-bottom:1px solid #0f1c2b;text-align:center;font-size:12px;color:#566478">'+x+'</td>'}).join('')+
    '</tr></table>';
  var notes=d.miss.length?'<div style="margin-top:14px;font-size:11.5px;color:#566478;line-height:1.7">'+d.miss.map(function(x){return '• '+esc(x)}).join('<br>')+'</div>':'';
  return '<div dir="'+(RTL?'rtl':'ltr')+'" style="font-family:Tahoma,Arial,sans-serif;color:#0f1c2b;direction:'+(RTL?'rtl':'ltr')+';background:#fff;max-width:780px;margin:0 auto;padding:6px 2px">'+
    '<div style="display:flex;align-items:center;gap:14px;border-bottom:4px solid #d62b34;padding-bottom:10px;margin-bottom:12px">'+
      (logo?'<img src="'+logo+'" alt="ICON KSA" style="height:54px">':'')+((e&&e.photo)?'<img src="'+e.photo+'" alt="" style="width:58px;height:70px;object-fit:cover;border:1px solid #cbd5e1;border-radius:6px">':'')+
      '<div style="flex:1"><div style="font-size:20px;font-weight:700;color:#0b2136">'+SL('قسيمة راتب','Payslip')+'</div>'+
      '<div style="font-size:13px;color:#566478;margin-top:2px">'+esc(slipMonthTxt(d.m))+'</div></div>'+
      '<div style="text-align:'+(RTL?'left':'right')+';font-size:11.5px;color:#566478;line-height:1.6">ICON KSA<br>'+SL('صدر','Issued')+' '+dmy(TODAY)+'</div>'+
    '</div>'+info+'<div style="height:10px"></div>'+days+'<div style="height:10px"></div>'+hours+'<div style="height:10px"></div>'+pay+notes+sig+'</div>';
}
function egIsDaily(e){
  try{
    if(!e)return false;
    if(typeof COID!=='undefined'&&COID!=='eg')return false;
    if(+e.drate>0)return true;
    if(typeof payOf==='function'&&payOf(e)==='daily')return true;
    return false;
  }catch(x){return false}
}
function egDailySlipHtml(code,m){
  try{
    var e=activeEmps().filter(function(x){return String(x.code)===String(code)})[0];
    if(!e)return '';
    var dr=+e.drate||0,nr=+e.nrate||0;
    var days=monthDays(m),rows=[],tot={d:0,nh:0,da:0,na:0};
    days.forEach(function(ds){
      var it=((S.punchDocs||{})[ds]||{}).items||[],ins=[],outs=[];
      it=it.concat(window.__egManItems?window.__egManItems(ds):[]);
      for(var i=0;i<it.length;i++){var q=String(it[i]).split('@');if(q[0]!==String(e.code))continue;var t=egMin(q[1]);if(t==null)continue;if(q[2]==='O')outs.push(t);else ins.push(t)}
      if(!ins.length&&!outs.length)return;
      var firstIn=ins.length?Math.min.apply(null,ins):null;
      var lastOut=outs.length?Math.max.apply(null,outs):null;
      var nh=0;
      if(lastOut!=null){var h=(window.__egNm?window.__egNm(firstIn,lastOut):0)/60;if(h>0)nh=h}
      var dayAmt=firstIn!=null?dr:0, namt=nh*nr;
      tot.d+=(firstIn!=null?1:0);tot.nh+=nh;tot.da+=dayAmt;tot.na+=namt;
      rows.push({ds:ds,inn:firstIn,out:lastOut,nh:nh,da:dayAmt,na:namt,miss:(firstIn==null||lastOut==null)});
    });
    var net=tot.da+tot.na;
    var actMin=0,estMin=0;
    rows.forEach(function(r){if(r.inn!=null&&r.out!=null)actMin+=(r.out-r.inn)});
    /* المُقدّرة = نفس تقدير البرنامج (الساعات المحتسبة في الشهر) ناقص الفعلي، عشان الرقمين يتطابقوا مع كشف الساعات */
    try{var _t=slipStat(code,m);var _cnt=_t?(_t.pm||0):0;estMin=Math.max(0,_cnt-actMin)}catch(e){estMin=0}
    var _hh=function(m){return Math.floor(m/60)+':'+('0'+(m%60)).slice(-2)};
    var missN=rows.filter(function(r){return r.miss}).length;
    var hoursLine=missN
      ? '<div style="margin-top:6px;font-size:12.5px;display:flex;gap:14px;flex-wrap:wrap"><span>ساعات فعلية: <b>'+_hh(actMin)+'</b></span><span style="color:#b45309">بصمات ناقصة: <b>'+missN+' يوم</b> من '+rows.length+' (دخول أو خروج مش مسجل)</span>'+(estMin>0?'<span style="color:#b45309">ساعات مُقدّرة (تكملة بصمة ناقصة): <b>'+_hh(estMin)+'</b></span>':'')+'</div>'
      : '<div style="margin-top:6px;font-size:12.5px">ساعات فعلية: <b>'+_hh(actMin)+'</b> · لا توجد بصمات ناقصة تحتاج تكميل</div>';
    var body=rows.map(function(r){
      return '<tr><td>'+dmy(r.ds)+'</td><td>'+(r.inn!=null?egHH(r.inn):'—')+'</td><td>'+(r.out!=null?egHH(r.out):'—')+'</td><td>'+nh2(r.nh)+'</td><td>'+money(r.da)+'</td><td>'+money(r.na)+'</td><td>'+(r.miss?'<span class="warn">بصمة ناقصة</span>':'—')+'</td></tr>';
    }).join('');
    return '<div style="background:#fff;border:1px solid #d7dee8;border-radius:12px;padding:14px">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:8px">'
      +'<div><div style="font-weight:800;font-size:16px">كشف حساب يومية — '+esc(e.name)+'</div>'
      +'<div class="muted" style="font-size:12.5px">كود '+esc(e.code)+' · '+esc(e.job||'')+(e.dept?' · '+esc(e.dept):'')+(e.sup?' · '+esc(e.sup):'')+' · شهر '+esc(m)+'</div>'
      +'<div class="muted" style="font-size:12px">'+egShiftLine()+' · اليومية '+money(dr)+' ج.م · ساعة السهر '+money(nr)+' ج.م</div></div>'
      +'<div style="text-align:left"><div class="muted" style="font-size:12px">الصافي المستحق</div><div style="font-weight:900;font-size:22px;color:#0f766e">'+money(net)+' ج.م</div></div></div>'
      +'<div class="tablebox"><table style="width:100%"><thead><tr><th>اليوم</th><th>دخول</th><th>خروج</th><th>سهر (ساعة)</th><th>يومية</th><th>سهر (ج.م)</th><th>ملاحظة</th></tr></thead><tbody>'
      +(body||'<tr><td colspan="7">لا توجد بصمات في هذا الشهر.</td></tr>')
      +'</tbody><tfoot><tr><th>الإجمالي</th><th></th><th></th><th>'+nh2(tot.nh)+'</th><th>'+money(tot.da)+'</th><th>'+money(tot.na)+'</th><th>'+tot.d+' يوم</th></tr>'
      +'<tr><th colspan="6">الصافي المستحق ('+tot.d+' يوم حضور + '+nh2(tot.nh)+' ساعة سهر)</th><th style="font-size:15px">'+money(net)+' ج.م</th></tr></tfoot></table></div>'
      +hoursLine
      +'<div class="muted" style="font-size:11.5px;margin-top:6px">الحساب: أيام الحضور × اليومية + ساعات السهر الكاملة بعد '+egShiftCfg().nightTxt+' × سعر ساعة السهر. الخروج '+egShiftCfg().nightTxt+' أو أقل = صفر سهر.</div>'
      +'</div>';
  }catch(err){return ''}
}
function egHH(mins){var h=Math.floor(mins/60),mm=mins%60;return ('0'+h).slice(-2)+':'+('0'+mm).slice(-2)}
function renderSlip(){
  slipFill();
  var box=document.getElementById('slipBox'),note=document.getElementById('slipNote');
  if(!box||!note)return;
  var code=document.getElementById('slipEmp').value,m=document.getElementById('slipMonth').value;
  if(!code||!m){box.innerHTML='<div class="empty">'+SL('اختر العامل والشهر.','Pick a worker and a month.')+'</div>';note.textContent='';return}
  var _e0=activeEmps().filter(function(x){return String(x.code)===String(code)})[0];
  if(egIsDaily(_e0)){
    var _h=egDailySlipHtml(code,m);
    if(_h){box.innerHTML=_h;note.textContent='كشف يومية: أيام الحضور × اليومية + ساعات السهر × سعر الساعة.';return}
  }
  var d=slipData(code,m);
  if(!d){box.innerHTML='<div class="empty">'+SL('لا توجد بيانات لهذا العامل في هذا الشهر.','No data for this worker in this month.')+'</div>';note.textContent='';return}
  note.textContent=(Math.abs((d.actH||0)-(d.cntH||0))>0.01?('ساعات فعلية '+hrs(d.actH||0)+' · ساعات مُقدّرة (تكملة بصمة ناقصة) '+hrs(Math.max(0,(d.cntH||0)-(d.actH||0)))+' · '):'')+'الساعات المحتسبة '+hrs(d.cntH)+' · الصافي '+(d.hasRate?money2(d.net)+' '+curTxt():(d.sal?'غير محسوب (الراتب الشهري غير مسجل)':'غير محسوب (سعر الساعة ناقص)'));
  box.innerHTML='<div style="background:#f6f8fb;border:1px solid #d7dee8;border-radius:10px;padding:10px">'+slipSheet(d)+'</div>';
}
function printSlipDoc(d){
  var host=document.getElementById('slipSheetHost');
  if(!host)return;
  host.innerHTML=slipSheet(d);
  var done=function(){document.documentElement.classList.remove('slip-print');host.innerHTML='';window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);
  document.documentElement.classList.add('slip-print');
  setTimeout(function(){window.print()},80);
}
function slipPdf(){
  var code=document.getElementById('slipEmp').value,m=document.getElementById('slipMonth').value;
  var d=slipData(code,m);
  if(!d){toast(SL('لا توجد بيانات لهذا العامل في هذا الشهر','No data for this worker in this month'));return}
  var html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}</style></head><body>'+slipSheet(d)+'</body></html>';
  try{sendPdf(html,'slip-'+code+'-'+m+'.pdf',false,true)}catch(e){toast('تعذر تجهيز PDF')}
}
function slipPrint(){
  var code=document.getElementById('slipEmp').value,m=document.getElementById('slipMonth').value;
  var d=slipData(code,m);
  if(!d){toast(SL('لا توجد بيانات لهذا العامل في هذا الشهر','No data for this worker in this month'));return}
  printSlipDoc(d);
}
function hsPrint(){
  var code=(document.getElementById('hsEmp')||{}).value,m=(document.getElementById('hsMonth')||{}).value;
  var d=slipData(code,m);
  if(!d){toast(SL('لا توجد بيانات لهذا العامل في هذا الشهر','No data for this worker in this month'));return}
  printSlipDoc(d);
}
/* طباعة كشوف كل العمال لشهر واحد: كل كشف في صفحة */
function hsPrintAll(){
  if(hideId())return;
  var m=(document.getElementById('hsMonth')||{}).value;
  if(!m){toast(SL('اختر الشهر أولاً','Pick the month first'));return}
  var parts=[],skip=0;
  hsList('').forEach(function(e){
    var d=slipData(String(e.code),m);
    if(!d){skip++;return}
    parts.push(slipSheet(d));
  });
  if(!parts.length){toast(SL('لا توجد بيانات في هذا الشهر','No data in this month'));return}
  var host=document.getElementById('slipSheetHost');
  if(!host)return;
  /* كشفين في صفحة A4: كل كشف مصغّر 0.65 وكل اتنين في صفحة */
  var one=parts.map(function(h){return '<div class="pa-one" style="zoom:0.65;page-break-inside:avoid;break-inside:avoid">'+h+'</div>'});
  var pages=[];
  for(var i=0;i<one.length;i+=2){
    pages.push('<div class="pa-pair" style="display:flex;flex-direction:column;align-items:center;'+(i+2<one.length?'page-break-after:always;break-after:page':'')+'">'+one[i]+(one[i+1]||'')+'</div>');
  }
  host.innerHTML=pages.join('');
  var done=function(){document.documentElement.classList.remove('slip-print');host.innerHTML='';window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);
  document.documentElement.classList.add('slip-print');
  toast(SL('تجهيز ','Preparing ')+parts.length+SL(' كشف في ',' payslips on ')+pages.length+SL(' صفحة',' pages')+(skip?(' · '+skip+SL(' بدون بيانات',' without data')):''));
  setTimeout(function(){window.print()},150);
}
document.addEventListener('change',function(ev){
  var id=ev.target&&ev.target.id;
  if(id==='slipEmp'||id==='slipMonth')renderSlip();
  if(id==='hsEmp'||id==='hsMonth')hsRender();
});
document.addEventListener('input',function(ev){
  var id=ev.target&&ev.target.id;
  if(id==='hsQ'){hsFill();hsRender()}
});
document.addEventListener('click',function(ev){
  var g=ev.target.closest&&ev.target.closest('#hsKind [data-hk]');
  if(g){ev.preventDefault();hsKindSet(g.getAttribute('data-hk'));return}
  var b=ev.target.closest&&ev.target.closest('#slipPrint');
  if(b){ev.preventDefault();slipPrint();return}
  var b2=ev.target.closest&&ev.target.closest('#slipPdf');
  if(b2){ev.preventDefault();slipPdf();return}
  var a=ev.target.closest&&ev.target.closest('#hsPrintAll');
  if(a){ev.preventDefault();hsPrintAll();return}
  var h=ev.target.closest&&ev.target.closest('#hsPrint');
  if(h){ev.preventDefault();hsPrint()}
});
document.getElementById('tabs').addEventListener('click',function(ev){
  var b=ev.target.closest&&ev.target.closest('button[data-tab]');
  if(b&&b.dataset.tab==='slip')renderSlip();
});
window.__hsRefresh=function(){hsFill();hsRender()};
window.__slipRefresh=function(){try{slipFill()}catch(e){};try{renderSlip()}catch(e){}};
slipFill();hsFill();hsRender();
})();

/* FEAT3 */
/* ---------- feat3: punch-time correction ---------- */
(function(){
var PDB=null;
window.claude.use('db').then(function(d){PDB=d}).catch(function(){});
function isAdmin(){return (!document.body.classList.contains('viewer')||document.body.classList.contains('sup'))&&!document.body.classList.contains('locked')&&!document.body.classList.contains('full')}
function hhmm(m){if(m==null)return '';var h=Math.floor(m/60),n=m%60;return String(h).padStart(2,'0')+':'+String(n).padStart(2,'0')}
function empOf(code){return S.emps.filter(function(e){return String(e.code)===String(code)})[0]||{name:code,code:code}}
async function getFix(code,date){try{var d=await PDB.collection('pfix').doc(code+'_'+date).get();return d.exists?d.data():null}catch(e){return null}}
async function openFix(code,date){
  if(!PDB)PDB=await window.claude.use('db');
  var e=empOf(code),r=dayStatus(e.code?e:empOf(code),date);
  var fx=await getFix(code,date);
  var mo=document.getElementById('pfixModal');
  if(!mo){mo=document.createElement('div');mo.id='pfixModal';mo.style.cssText='position:fixed;inset:0;background:rgba(11,33,54,.45);z-index:9100;display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto';document.body.appendChild(mo)}
  var orig=fx&&fx.orig?fx.orig:((S.punchDocs[date]&&S.punchDocs[date].items)||[]).filter(function(it){return String(it).split('@')[0]===String(code)});
  mo.hidden=false;
  mo.innerHTML='<div class="card" style="max-width:460px;width:100%;background:#fff">'+
    '<h2 style="margin:0 0 6px">تصحيح البصمة</h2>'+
    '<p class="muted" style="margin:0 0 10px">'+esc(e.name)+' ('+esc(code)+') · '+dmy(date)+'</p>'+
    '<p style="margin:0 0 10px;font-size:13px">البصمات الحالية: دخول <b>'+(r.in!=null?hhmm(r.in):'—')+'</b> · خروج <b>'+(r.out!=null?hhmm(r.out):'—')+'</b></p>'+
    '<div style="display:flex;gap:10px;flex-wrap:wrap"><div class="field"><label for="pfIn">وقت الدخول</label><input type="time" id="pfIn" value="'+hhmm(r.in)+'"></div><div class="field"><label for="pfOut">وقت الخروج</label><input type="time" id="pfOut" value="'+hhmm(r.out)+'"></div></div>'+
    '<div class="field" style="margin-top:8px"><label for="pfWhy">السبب</label><input id="pfWhy" placeholder="مثال: نسي البصمة عند الانصراف" value="'+esc((fx&&!fx.restored&&fx.reason)||'')+'"></div>'+
    (fx&&!fx.restored?'<p class="muted" style="font-size:12px;margin:8px 0 0">تم تصحيح هذا اليوم قبل ذلك ('+esc(fx.by||'')+'). البصمات الأصلية محفوظة ويمكن إرجاعها.</p>':'')+
    '<div id="pfMsg" class="muted" style="margin-top:6px"></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn primary" id="pfSave">حفظ التصحيح</button>'+(fx&&!fx.restored?'<button class="btn" id="pfRest">إرجاع الأصلي</button>':'')+'<button class="btn" id="pfClose">إغلاق</button></div></div>';
  var msg=function(t){document.getElementById('pfMsg').textContent=t};
  document.getElementById('pfClose').onclick=function(){mo.hidden=true};
  function setItems(items){var cur=((S.punchDocs[date]&&S.punchDocs[date].items)||[]).filter(function(it){return String(it).split('@')[0]!==String(code)});return cur.concat(items).sort()}
  /* الحفظ على السيرفر بياخد وقت (الحمولة كلها بتترفع)، فبنوري المستخدم ثواني الحفظ،
     وبنقفل النافذة بعد تأكيد السيرفر بس — بدون إعادة تحميل الصفحة (كانت بتعلّق النافذة على «جاري التحديث»). */
  function saveTick(base){
    var t0=Date.now();
    return setInterval(function(){try{msg(base+' ('+Math.round((Date.now()-t0)/1000)+' ث)')}catch(e){}},1000);
  }
  function saved(txt){
    try{mo.hidden=true}catch(e){}
    try{toast(txt)}catch(e){}
    try{window.__refreshVisible&&window.__refreshVisible()}catch(e){}
  }
  document.getElementById('pfSave').onclick=async function(){
    var btn=this;
    if(btn&&btn.disabled)return;
    var i=document.getElementById('pfIn').value,o=document.getElementById('pfOut').value,why=document.getElementById('pfWhy').value.trim();
    if(!i&&!o){msg('اكتب وقت الدخول أو الخروج');return}
    if(i&&o&&o<=i){msg('وقت الخروج لازم يكون بعد الدخول');return}
    if(!why){msg('اكتب السبب');return}
    var items=[];if(i)items.push(code+'@'+i+'@I');if(o)items.push(code+'@'+o+'@O');
    if(btn){btn.disabled=true;btn.textContent='جاري الحفظ...'}
    var tk=saveTick('جاري الحفظ على السيرفر...');
    try{
      await PDB.collection('punches').doc(date).set({date:date,items:setItems(items)});
      await PDB.collection('pfix').doc(code+'_'+date).set({id:code+'_'+date,code:String(code),date:date,orig:orig,in:i,out:o,reason:why,by:(AUTH.user&&AUTH.user.u)||'',at:new Date().toISOString(),restored:false});
      clearInterval(tk);
      saved('تم حفظ تصحيح البصمة — دخول '+(i||'—')+' · خروج '+(o||'—'));
    }catch(er){
      clearInterval(tk);
      if(btn){btn.disabled=false;btn.textContent='حفظ التصحيح'}
      var m=String((er&&er.message)||er||'');
      if(/LOCKED\|/.test(m))msg('الشهر مغلق — مينفعش يتعدّل. افتح الشهر من الإعدادات الأول.');
      else msg('تعذر الحفظ على السيرفر — التعديل لسه مش محفوظ. اضغط «حفظ التصحيح» تاني.'+(m?(' ['+m.slice(0,60)+']'):''));
    }
  };
  var rb=document.getElementById('pfRest');
  if(rb)rb.onclick=async function(){
    var btn=this;
    if(btn&&btn.disabled)return;
    if(btn){btn.disabled=true;btn.textContent='جاري الإرجاع...'}
    var tk=saveTick('جاري إرجاع البصمات الأصلية...');
    try{
      await PDB.collection('punches').doc(date).set({date:date,items:setItems(orig)});
      await PDB.collection('pfix').doc(code+'_'+date).set(Object.assign({},fx,{restored:true,at:new Date().toISOString(),by:(AUTH.user&&AUTH.user.u)||''}));
      clearInterval(tk);
      saved('تم إرجاع البصمات الأصلية');
    }catch(er){
      clearInterval(tk);
      if(btn){btn.disabled=false;btn.textContent='إرجاع الأصلي'}
      msg('تعذر الإرجاع — البصمات لسه زي ما هي. جرّب تاني.'+((er&&er.message)?(' ['+String(er.message).slice(0,60)+']'):''));
    }
  };
}
function addFixBtns(){
  try{
    var b=document.getElementById('dBody');if(!b||!isAdmin())return;
    Array.prototype.forEach.call(b.querySelectorAll('tr'),function(tr){
      if(tr.querySelector('[data-pfix]'))return;
      var sm=tr.querySelector('small');if(!sm)return;
      var code=sm.textContent.split('·')[0].trim();
      var last=tr.lastElementChild;if(!last||tr.children.length<8)return;
      var btn=document.createElement('button');btn.className='btn sm';btn.setAttribute('data-pfix',code);btn.textContent='تصحيح البصمة';btn.style.marginInlineStart='6px';
      last.appendChild(btn);
    });
  }catch(e){window.__e4=String(e)}
}
(function(){var b=document.getElementById('dBody');if(!b)return;new MutationObserver(addFixBtns).observe(b,{childList:true});addFixBtns()})();
(function(){var g=null;try{g=sessionStorage.getItem('goDay');sessionStorage.removeItem('goDay')}catch(e){}
  if(g){var t=0,iv=setInterval(function(){t++;var d=document.getElementById('dDate');if(d&&!document.body.classList.contains('locked')&&S.emps.length){d.value=g;d.dispatchEvent(new Event('change',{bubbles:true}));clearInterval(iv)}if(t>40)clearInterval(iv)},400)}})();
document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-pfix]');if(!b)return;ev.preventDefault();openFix(b.getAttribute('data-pfix'),S.date)});
})();

/* FEAT4 */
/* ---------- feat4: permanent staff vs daily labor ---------- */
(function(){
function box(id,before){var el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;before.parentNode.insertBefore(el,before)}return el}
function kp(l,v,col){return '<div class="kpi" style="border-inline-start:4px solid '+col+'"><small>'+l+'</small><b>'+v+'</b></div>'}
function hide(el,h){if(el)el.style.display=h?'none':''}
window.__laborDaily=function(){
  var _db=document.getElementById('dBody');if(!_db)return;          /* الشاشة متشالة (قفل الموظف) */
  var _dd0=document.getElementById('dDash');if(!_dd0)return;
  var ext=false;
  var tiles=document.getElementById('dTiles'),tb=_db.closest('.tablebox'),unk=document.getElementById('dUnknown');
  var lb=box('dLabor',tiles);
  [tiles,tb,unk].forEach(function(e){hide(e,ext)});
  var dd=document.getElementById('dDash');
  [].forEach.call(dd.querySelectorAll('.kpis,.card'),function(e){hide(e,ext)});
  if(!ext){lb.innerHTML='';return}
  var c=costRows(dailyRows(true)),T=c.list.reduce(function(a,o){return{n:a.n+o.n,h:a.h+o.h,pm:a.pm+o.pm,a:a.a+o.a}},{n:0,h:0,pm:0,a:0});
  var body=c.list.map(function(o){return [o.k,o.n,hrs(o.h),hrs(o.pm),money(o.a)]});
  if(body.length)body.push(['الإجمالي',T.n,hrs(T.h),hrs(T.pm),money(T.a)]);
  lb.innerHTML='<div class="kpis">'+kp('عمالة اليوم (عدد)',T.n,'#17803c')+kp('ساعات العمل',hrs(T.h),'#0c6fb4')+kp('الساعات المحتسبة',hrs(T.pm),'#7c4ab8')+kp('تكلفة اليوم ('+CURLBL+')',money(T.a),'#d99a1c')+'</div>'
   +'<div class="card" style="padding:6px 14px 10px;margin-bottom:16px"><div class="muted" style="font-size:12.5px;padding:8px 4px">العمالة الخارجية: الأيام والساعات والتكلفة فقط، بدون تفاصيل كل عامل.</div>'
   +(body.length?'<div class="tablebox"><table><thead><tr>'+[RFL[S.dGroup||'job']||'المهنة','العدد','الساعات','الساعات المحتسبة','التكلفة ('+CURLBL+')'].map(function(x){return '<th>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+rowsHtml(body)+'</tbody></table></div>':'<div class="empty">لا توجد عمالة يومية في هذا اليوم.</div>')+'</div>';
};
window.__laborMonthly=function(){
  var ext=(($('#mKind')||{}).value||'staff')==='ext';
  var m=$('#mMonth').value;if(!m)return;
  var grid=document.getElementById('mGrid').closest('.tablebox'),det=document.getElementById('mBody').closest('details');
  var hs=[document.getElementById('mKpi'),document.getElementById('mDash'),document.getElementById('mJobs'),document.getElementById('pvaBox'),det];
  hs.forEach(function(e){hide(e,ext)});
  var lb=box('mLabor',document.getElementById('mKpi'));
  if(!ext){lb.innerHTML='';return}
  var _egF=(typeof EGM!=='undefined'&&EGM);
  var st=_egF?egMonthRows(m,mRng()).filter(function(t){try{return !mFilt()||mFilt()(t.emp)}catch(e){return true}}):monthStats(m,mFilt(),mRng());
  var g={},T={w:0,d:0,h:0,wh:0,a:0};
  st.forEach(function(t){var k=t.emp[mGk()]||'غير محدد',o=g[k]=g[k]||{k:k,w:0,d:0,h:0,wh:0,a:0};
    var days=t.detail.filter(function(r){return r.key==='present'&&(r.hours||0)>0}).length;
    o.w++;o.d+=days;o.h+=t.hrs;o.wh+=t.wh;o.a+=t.amt;T.w++;T.d+=days;T.h+=t.hrs;T.wh+=t.wh;T.a+=t.amt});
  var rows=Object.keys(g).map(function(k){return g[k]}).sort(function(a,b){return b.a-a.a}).map(function(o){return [o.k,o.w,o.d,hrs(o.h),hrs(o.wh),money(o.a)]});
  if(rows.length)rows.push(['الإجمالي',T.w,T.d,hrs(T.h),hrs(T.wh),money(T.a)]);
  lb.innerHTML='<div class="kpis">'+kp('أيام العمل (عامل/يوم)',T.d,'#17803c')+kp('ساعات العمل',hrs(T.h),'#0c6fb4')+kp('الساعات المحتسبة',hrs(T.wh),'#7c4ab8')+kp('التكلفة ('+CURLBL+')',money(T.a),'#d99a1c')+'</div>'
   +'<div class="card" style="padding:6px 14px 10px;margin-bottom:16px"><div class="muted" style="font-size:12.5px;padding:8px 4px">العمالة الخارجية: الأيام والساعات والتكلفة فقط، بدون تفاصيل كل عامل. أيام العمل = عدد العمال × أيام حضورهم.</div>'
   +(rows.length?'<div class="tablebox"><table><thead><tr>'+['المهنة','عدد العمال','أيام العمل','الساعات','الساعات المحتسبة','التكلفة ('+CURLBL+')'].map(function(x){return '<th>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+rowsHtml(rows)+'</tbody></table></div>':'<div class="empty">لا توجد عمالة يومية في هذا الشهر.</div>')+'</div>';
};
var mk=document.getElementById('mKind');if(mk)mk.addEventListener('change',function(){renderMonthly()});
try{g31Init()}catch(e){}
var g3=document.getElementById('g31Kind');if(g3)g3.addEventListener('change',function(){try{sessionStorage.setItem(G31K,g3.value)}catch(e){}renderMonthly()});
try{renderDaily();renderMonthly()}catch(e){}
})();

/* FEAT5 */
/* ---------- feat5: custom expiry fields + supervisor scope picker ---------- */
(function(){
var PDB=null;
function admin(){return !document.body.classList.contains('viewer')&&!document.body.classList.contains('locked')&&!document.body.classList.contains('full')}
function xs(){return (S.expx||[])}
function renderExpX(){
  var box=document.getElementById('eExpX');if(!box)return;
  var keep={};[].forEach.call(box.querySelectorAll('input[data-expx]'),function(i){keep[i.dataset.expx]=i.value});
  box.innerHTML=xs().map(function(x){return '<div class="field"><label for="eXp_'+esc(x.id)+'">'+esc(x.ar)+'</label><div style="display:flex;gap:4px"><input type="date" id="eXp_'+esc(x.id)+'" data-expx="'+esc(x.id)+'" style="flex:1">'+(admin()?'<button type="button" class="btn sm" data-expxdel="'+esc(x.id)+'" title="حذف الحقل" aria-label="حذف الحقل">×</button>':'')+'</div></div>'}).join('');var ab=document.getElementById('eExpAdd');if(ab)ab.innerHTML=(admin()?'<div class="field" style="grid-column:1/-1"><label for="eXpNew">حقل تاريخ انتهاء جديد (ينبّه قبل 60 يوماً من تاريخه، للموظفين الدائمين)</label><div style="display:flex;gap:6px"><input id="eXpNew" placeholder="مثال: شهادة السلامة" style="flex:1"><button type="button" class="btn sm" id="eXpAdd">إضافة الحقل</button></div></div>':'');
  [].forEach.call(box.querySelectorAll('input[data-expx]'),function(i){if(keep[i.dataset.expx]!=null)i.value=keep[i.dataset.expx]});
}
window.__expxFill=function(x){xs().forEach(function(f){var i=document.getElementById('eXp_'+f.id);if(i)i.value=(x&&x['exp_'+f.id])||''})};
window.__expxSave=function(doc){xs().forEach(function(f){var i=document.getElementById('eXp_'+f.id);if(i&&i.value)doc['exp_'+f.id]=i.value})};
window.claude.use('db').then(function(d){PDB=d;
  PDB.collection('expx').onSnapshot(function(s){S.expx=s.docs.map(function(q){return q.data()});renderExpX();try{renderAlerts()}catch(e){}try{renderTicker()}catch(e){}});
});
document.addEventListener('click',function(e){
  var a=e.target.closest('#eXpAdd'),dl=e.target.closest('[data-expxdel]');
  if(!a&&!dl)return;
  if(!admin()||!PDB)return;
  if(a){var n=(document.getElementById('eXpNew').value||'').trim();if(!n)return;
    if(xs().some(function(x){return x.ar===n})){toast('الحقل موجود بالفعل');return}
    var id='x'+Date.now().toString(36);PDB.collection('expx').doc(id).set({id:id,ar:n}).then(function(){toast('تمت إضافة الحقل')}).catch(function(){toast('تعذر الحفظ')})}
  else{var id2=dl.dataset.expxdel,f=xs().filter(function(x){return x.id===id2})[0];
    if(!f||!confirm('حذف الحقل «'+f.ar+'»؟ التنبيهات الخاصة به ستتوقف، وتواريخه تبقى في بيانات الموظفين.'))return;
    PDB.collection('expx').doc(id2).delete().then(function(){toast('تم حذف الحقل')}).catch(function(){toast('تعذر الحذف')})}
});
/* supervisor scope picker */
function scopeUi(){
  var r=document.getElementById('uRole');if(!r)return;
  var sup=r.value==='supervisor';
  document.getElementById('uScopeWrap').hidden=!sup;document.getElementById('uScopeVW').hidden=!sup;
  if(sup){var k=document.getElementById('uScopeK').value,vals={};S.emps.forEach(function(e){var v=String(e[k]||'').trim();if(v)vals[v]=1});
    document.getElementById('uScopeL').innerHTML=Object.keys(vals).sort().map(function(v){return '<option value="'+esc(v)+'">'}).join('')}
}
['uRole','uScopeK'].forEach(function(id){var el=document.getElementById(id);if(el)el.addEventListener('change',scopeUi)});
try{renderExpX()}catch(e){}
try{new MutationObserver(function(){renderExpX()}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(e){}
})();

/* FEAT6 */
/* ---------- feat6: morning summary text (read by the assistant, not shown in the UI) ---------- */
(function(){
window.__morning=function(){
  var ref=ctlRef(),emps=activeEmps(),staff=emps.filter(function(e){return e.kind!=='ext'}),lab=emps.filter(function(e){return e.kind==='ext'});
  var rows=staff.map(function(e){return dayStatus(e,ref)}).filter(function(r){return r.key!=='future'});
  var pres=rows.filter(function(r){return r.key==='present'}),abs=rows.filter(function(r){return r.key==='absent'}),late=pres.filter(function(r){return r.late});
  var off=rows.length&&rows.every(function(r){return r.key==='holiday'||r.key==='weekend'});
  var L=['صباح الخير ☀️ ملخص ICON KSA','بصمات آخر يوم: '+longDate(ref)];
  if(off)L.push('اليوم عطلة أو إجازة رسمية، لا يُحسب غياب.');
  else{
    L.push('المعينون: حضر '+pres.length+' من '+rows.length);
    L.push(abs.length?'الغياب ('+abs.length+'): '+abs.map(function(r){return r.emp.name}).join('، '):'الغياب: لا يوجد');
    L.push(late.length?'المتأخرون ('+late.length+'): '+late.map(function(r){return r.emp.name+' '+r.late+'د'}).join('، '):'المتأخرون: لا يوجد');
  }
  var lr=lab.map(function(e){return dayStatus(e,ref)}).filter(function(r){return r.key==='present'}),h=0,wh=0,cost=0;
  lr.forEach(function(r){h+=r.hours||0;wh+=r.wh||0;cost+=(r.wh||0)/60*rateOf(r.emp)});
  if(lab.length)L.push('العمالة الخارجية: '+lr.length+' عامل · '+hrs(h)+' ساعة · '+money(cost)+' ريال');
  var ex=alCompute().filter(function(a){return /exp$|^expx$/.test(a.type)&&!a.res});
  L.push(ex.length?'وثائق تنتهي أو انتهت ('+ex.length+'):\n'+ex.map(function(a){return '• '+(hideId()?'—':a.e.name)+': '+a.reason.replace(/\s*\(\d\d\/\d\d\/\d{4}\)$/,'')+' ('+(LANG==='en'?ALT[a.type].en:ALT[a.type].ar).replace(' (موظف)','')+')'}).join('\n'):'الوثائق: لا يوجد انتهاء خلال 60 يوم');
  var iv=(S.invs||[]).map(function(x){var t=+x.total||0,p=+((x.pay&&x.pay.paid)||0);return {x:x,rem:Math.max(0,t-p)}}).filter(function(o){return o.rem>0.005});
  L.push(iv.length?'فواتير غير مسددة ('+iv.length+'): إجمالي المتبقي '+money(iv.reduce(function(a,o){return a+o.rem},0))+' ريال\n'+iv.map(function(o){return '• '+o.x.no+' · '+(o.x.name||'—')+': متبقي '+money(o.rem)}).join('\n'):'الفواتير: لا يوجد متبقي');
  return L.join('\n');
};
})();

(function(){
  function $(q){return document.querySelector(q)}
  function nf(v,d){try{return Number(v).toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0})}catch(e){return String(v)}}
  function moneyS(v){try{return money(v)}catch(e){return nf(v,2)+' \u0631.\u0633'}}
  function hrsS(v){try{return nf(Math.round((v||0)/60))+' \u0633\u0627\u0639\u0629'}catch(e){return nf(v,0)+' \u0633\u0627\u0639\u0629'}}
  function monthAr(ym){var m=['\u064a\u0646\u0627\u064a\u0631','\u0641\u0628\u0631\u0627\u064a\u0631','\u0645\u0627\u0631\u0633','\u0623\u0628\u0631\u064a\u0644','\u0645\u0627\u064a\u0648','\u064a\u0648\u0646\u064a\u0648','\u064a\u0648\u0644\u064a\u0648','\u0623\u063a\u0633\u0637\u0633','\u0633\u0628\u062a\u0645\u0628\u0631','\u0623\u0643\u062a\u0648\u0628\u0631','\u0646\u0648\u0641\u0645\u0628\u0631','\u062f\u064a\u0633\u0645\u0628\u0631'];var i=+String(ym).slice(5,7)-1;return m[i]+' '+String(ym).slice(0,4)}
  function dmy(d){var p=String(d||'').split('-');if(p.length!==3)return String(d||'');return p[2]+'/'+p[1]+'/'+p[0]}
  function lbl(k){var t=(k==null?'':String(k)).trim();if(!t||/^[^\p{L}\p{N}]+$/u.test(t)||/^_+/.test(t))return '\u063a\u064a\u0631 \u0645\u062d\u062f\u062f';return t}
  var PNAT={'egyption':'Egyptian','egyptian':'Egyptian','india':'Indian','indian':'Indian','bangladesh':'Bangladesh','bangladeshi':'Bangladesh','pakistani':'Pakistani','afghanistan':'Afghan','afghan':'Afghan','yemeni':'Yemeni','saudi':'Saudi'};
  var PADM={'كاتب استعلامات':1,'مهندس مدنى':1,'مهندس ميكانيكا':1,'محاسب':1,'مندوب مبيعات':1,'اخصائى موارد بشرية':1,'أخصائى موارد بشرية':1,'اخصائى مشتريات':1,'أخصائى مشتريات':1,'أخصائى سلامة':1,'اخصائى سلامة':1,'مصمم أثاث':1,'سكرتيرة تنفيذى':1,'مدخل بيانات':1};
  function presCls(e){
    if(!e)return 'عمالة فنية';
    var n=String(e.nat==null?'':e.nat).trim(),j=String(e.job==null?'':e.job).trim();
    n=PNAT[n.toLowerCase()]||n;
    if(String(e.code)==='5057')return 'إداري';
    if(n==='Bangladesh')return 'عمالة فنية';
    if(n==='Saudi')return j==='حارس امن'?'عمالة فنية':'إداري';
    return PADM[j]?'إداري':'عمالة فنية';
  }
  function bars(rows){
    var top=rows,mx=top.length?Math.max.apply(null,top.map(function(r){return r.v})):1;
    return top.map(function(r){
      var pc=mx?Math.max(4,Math.round(r.v/mx*100)):0;
      return '<div class="pres-row"><div class="pres-rl"><span>'+esc(lbl(r.k))+'</span><b>'+hrsS(r.v)+'</b></div><div class="pres-bar"><i style="width:'+pc+'%;min-width:7px"></i></div></div>';
    }).join('')||'<div class="pres-rl"><span>\u0644\u0627 \u062a\u0648\u062c\u062f \u0628\u064a\u0627\u0646\u0627\u062a</span></div>';
  }
  function projBlock(rows){
    var tot=rows.reduce(function(a,r){return a+(r.v||0)},0)||1;
    var top=rows.length?(rows[0].v||0):0;
    if(!rows.length)return '<div class="pres-rl"><span>\u0644\u0627 \u062a\u0648\u062c\u062f \u0628\u064a\u0627\u0646\u0627\u062a</span></div>';
    return '<div class="p2-rows">'+rows.map(function(r){
      var share=(r.v||0)/tot*100, pc=top?Math.max(2,Math.round((r.v||0)/top*100)):2;
      return '<div class="pres-row"><div class="pres-rl"><span>'+esc(r.k)+'</span><b>'+hrsS(r.v)+'</b></div>'+
        '<div class="pres-bar"><i style="width:'+pc+'%;min-width:7px"></i></div>'+
        '<div class="p2-sub"><span dir="ltr">'+nf(share,1)+'%</span> \u0645\u0646 \u0633\u0627\u0639\u0627\u062a \u0627\u0644\u0645\u0634\u0627\u0631\u064a\u0639</div></div>';
    }).join('')+'</div>'+
    '<div class="p2-foot"><span>\u0639\u062f\u062f \u0627\u0644\u0645\u0634\u0627\u0631\u064a\u0639 <b>'+nf(rows.length)+'</b></span><span>\u0625\u062c\u0645\u0627\u0644\u064a \u0633\u0627\u0639\u0627\u062a \u0627\u0644\u0645\u0634\u0627\u0631\u064a\u0639 <b>'+hrsS(tot)+'</b></span></div>';
  }
  function pct(a,b,good){if(!b)return '<i>\u2014</i>';var d=(a-b)/b*100,m=Math.abs(d)<0.05;var ar=m?'\u00b1':(d>0?'\u25b2 +':'\u25bc -');var col=m?'#cfe0f3':(good?(d>0?'#f87171':'#4ade80'):'#cfe0f3');return '<b dir="ltr" style="unicode-bidi:isolate;color:'+col+'">'+ar+nf(Math.abs(d),1)+'%</b>'}
  function cmpRow(C){
    var A=C.A,P=C.P,pm=monthAr(C.pt);
    if(!P||!P.h)return '';
    var rn=A.rate==null?'—':nf(A.rate,1)+'%',rp=P.rate==null?'—':nf(P.rate,1)+'%';
    return '<span><i>مقارنة بنفس الفترة من '+pm+'</i>التكلفة '+pct(A.a,P.a,1)+'</span>'+
      '<span>ساعات العمل '+pct(A.h,P.h,0)+'</span>'+
      '<span>الإضافي '+pct(A.ot,P.ot,0)+'</span>'+
      '<span>الحضور <b dir="ltr">'+rn+'</b> مقابل <b dir="ltr">'+rp+'</b></span>';
  }
  function splitBlock(A){
    var g=(A&&A.gs)||{},st=g.st||{},ex=g.ex||{};
    function blk(cls,label,n,h,cost,note){
      return '<div class="pres-sb '+cls+'"><div class="pres-sb-h"><span>'+label+' <i style="font-style:normal;font-size:.7em;color:#8fb3d6">\u00b7 \u062f\u0627\u062e\u0644 \u0627\u0644\u0641\u062a\u0631\u0629</i></span><b>'+nf(n||0)+'</b></div>'
        +'<div class="pres-sb-r"><i>\u0627\u0644\u0633\u0627\u0639\u0627\u062a</i><b>'+hrsS(h||0)+'</b></div>'
        +'<div class="pres-sb-r"><i>\u0627\u0644\u062a\u0643\u0644\u0641\u0629</i><b>'+((cost||0)>0?moneyS(cost):'\u063a\u064a\u0631 \u0645\u062d\u062a\u0633\u0628\u0629')+'</b></div>'
        +(note?'<div class="pres-sb-n">'+note+'</div>':'')+'</div>';
    }
    return blk('s1','\u0627\u0644\u0645\u0639\u064a\u0646\u0648\u0646',st.hc,st.h,st.a,'\u0631\u0648\u0627\u062a\u0628 \u0627\u0644\u0645\u0639\u064a\u0646\u064a\u0646 \u063a\u064a\u0631 \u0645\u062f\u062e\u0644\u0629')
      +blk('s2','\u0627\u0644\u0639\u0645\u0627\u0644\u0629 \u0627\u0644\u064a\u0648\u0645\u064a\u0629 (\u0627\u0644\u062e\u0627\u0631\u062c\u064a\u0629)',ex.hc,ex.h,ex.a,'')
      +blk('s3','\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a',(st.hc||0)+(ex.hc||0),(st.h||0)+(ex.h||0),(st.a||0)+(ex.a||0),'');
  }
  function open(){
    if(typeof exCtx!=='function'){return}
    var C=exCtx(),A=C.A;
    var rate=A.rate==null?null:A.rate;
    $('#presStamp').textContent=monthAr(EX.from.slice(0,7))+'  \u00b7  \u062d\u062a\u0649 '+dmy(pendEnd())+'  \u00b7  داخل الفترة '+nf(A.n)+'  \u00b7  مسجلون '+nf((C.st||[]).length)+'  \u00b7  مستبعدون '+nf(Math.max(0,(C.st||[]).length-A.n))+'  \u00b7  \u0622\u062e\u0631 \u062a\u062d\u062f\u064a\u062b '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+(todayPending()?'  \u00b7  '+pendShort():'');
    $('#presTiles').innerHTML=
      '<div class="pres-t c1"><span>\u0627\u0644\u062d\u0636\u0648\u0631</span><b>'+(rate==null?'\u2014':nf(rate,1)+'%')+'</b><i>'+nf(A.pr)+' \u064a\u0648\u0645 \u062d\u0636\u0648\u0631'+(todayPending()?' \u00b7 \u0627\u0644\u064a\u0648\u0645 \u0644\u0645 \u064a\u0628\u062f\u0623':'')+'</i></div>'+
      '<div class="pres-t c2"><span>\u0627\u0644\u063a\u064a\u0627\u0628</span><b>'+nf(A.ab)+'</b><i>\u064a\u0648\u0645 \u063a\u064a\u0627\u0628</i></div>'+
      '<div class="pres-t c3"><span>\u0633\u0627\u0639\u0627\u062a \u0627\u0644\u0639\u0645\u0644</span><b>'+hrsS(A.h)+'</b><i>المعينون + العمالة الخارجية</i></div>'+
      '<div class="pres-t c4"><span>\u0627\u0644\u0625\u0636\u0627\u0641\u064a</span><b>'+hrsS(A.ot)+'</b><i>المعينون فقط · العمالة الخارجية بدون إضافي</i></div>'+
      '<div class="pres-t c5"><span>\u0627\u0644\u062a\u0643\u0644\u0641\u0629</span><b>'+moneyS(A.a)+'</b><i>العمالة الخارجية فقط · رواتب المعينين غير مدخلة</i></div>';
    var jb=C.byJob.map(function(o){return {k:(typeof exLbl==='function'?exLbl(o.k):o.k),v:o.h}}).sort(function(a,b){return b.v-a.v});
    var pb=C.byProj.filter(function(o){var pk=String(o.k==null?'':o.k).trim();return pk&&pk!=='undefined'&&!/^[^\p{L}\p{N}]+$/u.test(pk)&&!/^_/.test(pk)}).map(function(o){return {k:o.k,v:o.h,c:o.a}}).sort(function(a,b){return b.v-a.v});
    var ca={};
    (C.st||[]).forEach(function(r){var k=presCls(r.emp);var t=ca[k]=ca[k]||{k:k,n:0,v:0};t.n++;t.v+=(r.tot||0)});
    var cl=Object.keys(ca).map(function(k){return ca[k]}).sort(function(a,b){return b.v-a.v});
    $('#presSplit').innerHTML=splitBlock(A);
    $('#presCmp').innerHTML=cmpRow(C);
    $('#presCls').innerHTML='<span><i>فئة</i>'+cl.map(function(x){return esc(x.k)+' <b>'+hrsS(x.v)+'</b> <i style="margin:0 0 0 .5vmin">('+nf(x.n)+' موظف)</i>'}).join(' &nbsp;·&nbsp; ')+'</span>';
    $('#presJob').innerHTML=bars(jb);
    $('#presProj').innerHTML=projBlock(pb);
    var el=$('#pres');el.hidden=false;el.setAttribute('aria-hidden','false');
    document.documentElement.style.overflow='hidden';
    if(el.requestFullscreen){try{var r=el.requestFullscreen();if(r&&r.catch)r.catch(function(){})}catch(e){}}
  }
  function close(){
    var el=$('#pres');if(!el)return;
    el.hidden=true;el.setAttribute('aria-hidden','true');
    document.documentElement.style.overflow='';
    if(document.fullscreenElement&&document.exitFullscreen){try{var r=document.exitFullscreen();if(r&&r.catch)r.catch(function(){})}catch(e){}}
  }
  document.addEventListener('click',function(ev){
    var t=ev.target;
    if(t.closest&&t.closest('#exPres')){ev.preventDefault();open();return}
    if(t.closest&&t.closest('#presX')){ev.preventDefault();close();return}
  },true);
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape'||ev.keyCode===27){var el=$('#pres');if(el&&!el.hidden)close()}},true);
})();

/* ===== مصر فقط: إزالة أي حاجة فيها كلمة «معين» + داشبورد اليوم ===== */
window.__egLog=[];
function egPanelOf(el){try{var p=el.closest&&el.closest('.panel');if(p)return p.id||'-';var h=el.closest&&el.closest('#ticker,header,#tabs,#subTabs,#topbar');return h?(h.id||'header'):'body'}catch(e){return '-'}}
function egDeep(el){for(var j=0;j<el.children.length;j++){var c=el.children[j];if((c.textContent||'').indexOf('معين')>=0)return true}return false}
function egScrub(){return 0;
  if(!EGM)return 0;
  var els=document.body.querySelectorAll('*'),n=0;
  for(var i=0;i<els.length;i++){
    var el=els[i],tag=el.tagName;
    if(tag==='SCRIPT'||tag==='STYLE'||tag==='NOSCRIPT')continue;
    if(el.getAttribute('data-egx')==='1')continue;
    var txt=el.textContent||'';
    if(txt.indexOf('معين')<0)continue;
    if(egDeep(el))continue;
    if(tag==='OPTION'){try{el.parentNode.removeChild(el)}catch(e){};n++;continue}
    if(tag==='TD'||tag==='TH'){if(el.style)el.style.display='none';el.setAttribute('data-egx','1');n++;continue}
    var tgt=el;
    if(tag==='LABEL'){tgt=(el.closest&&el.closest('.field'))||el.parentNode||el}
    try{(tgt&&tgt.remove)?tgt.remove():null}catch(e){}
    n++;
    try{window.__egLog.push({panel:egPanelOf(el),tag:tag.toLowerCase(),text:txt.replace(/\s+/g,' ').trim().slice(0,140)})}catch(e){}
    n++;
  }
  var at=document.body.querySelectorAll('[title],[placeholder],[aria-label],[alt]');
  for(var k=0;k<at.length;k++){var e2=at[k];['title','placeholder','aria-label','alt'].forEach(function(a){var v=e2.getAttribute(a);if(v&&v.indexOf('معين')>=0){e2.removeAttribute(a);try{window.__egLog.push({panel:egPanelOf(e2),tag:e2.tagName.toLowerCase(),text:'['+a+'] '+v.replace(/\s+/g,' ').trim().slice(0,120)})}catch(_){}}})}
  return n;
}
function egFillDhDay(cur){
  if(!EGM)return;
  var el=document.getElementById('dhDay');if(!el)return;
  var days=egPunchDays().slice().reverse();
  if(cur&&days.indexOf(cur)<0)days.unshift(cur);
  var h=days.map(function(k){var wd='';try{wd=parseYmd(k).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG',{weekday:'long'})}catch(e){};return '<option value="'+k+'">'+egDmy(k)+(wd?' · '+wd:'')+'</option>'}).join('');
  if(el.dataset.k!==h){el.innerHTML=h;el.dataset.k=h}
  if(el.value!==cur)el.value=cur||'';
}
function egAfterRender(){try{if(window.__egKill)window.__egKill()}catch(e){}try{egScrub()}catch(e){}try{var _p=document.getElementById('p-dash');if(_p&&!_p.hidden)renderDash()}catch(e){}}
if(EGM){
  var EG_IDS=['mgKStaff','eTabSup','eExpBtn','eTplX','lvBox'];
  var EG_SEL=['#dPay option[value="monthly"]','#ePay option[value="monthly"]','#mPay option[value="monthly"]','#mKind option[value="staff"]','#eBPay option[value="monthly"]','#g31Kind option[value="staff"]','#hsKind [data-hk="emp"]'];
  function egKill(){
    EG_IDS.forEach(function(id){var el=document.getElementById(id);if(el&&el.remove)el.remove()});
    EG_SEL.forEach(function(q){try{Array.prototype.slice.call(document.querySelectorAll(q)).forEach(function(el){if(el.remove)el.remove()})}catch(e){}});
  }
  window.__egKill=egKill;
  egKill();
  try{var _ts=document.createElement('style');_ts.id='egTick2';_ts.textContent='@media(max-width:560px){#ticker .tk-view{overflow:visible!important}#ticker #tkTrack{animation:none!important;white-space:normal!important;width:auto!important;transform:none!important;display:block!important;padding:6px 10px}#ticker #tkTrack .tk2 span{display:block;white-space:normal;font-size:12.5px;line-height:1.6;padding:1px 0}#ticker #tkTrack i{display:none!important}}';document.head.appendChild(_ts)}catch(e){}
  document.addEventListener('change',function(e){
    var el=e.target;
    if(!el||el.id!=='dhDay')return;
    var d=dhS();d.day=el.value;d.dayPicked=true;d.from=String(el.value).slice(0,7)+'-01';d.to=el.value;
    try{renderDash()}catch(err){}
  });
  var _egra=renderAll;renderAll=function(){var r=_egra.apply(null,arguments);egAfterRender();return r};
  var _egst=setTab;setTab=function(t){var r=_egst.apply(null,arguments);egAfterRender();return r};
  try{var _egmo=new MutationObserver(function(){if(window.__egT)return;window.__egT=setTimeout(function(){window.__egT=null;try{egScrub()}catch(e){}},60)});_egmo.observe(document.body,{childList:true,subtree:true,characterData:true})}catch(e){}
  document.addEventListener('DOMContentLoaded',egAfterRender);
  /* ===== Egypt company wipe (admin only, Egypt tenant only) =====
   Scope-independent: talks to the server through window.IK.rpc only. */
(function(){
  var WIPED=['employees','punches','hadj','invoices','receipts','alertres','events'];
  var WORD='تفريغ';
  var CARD='egWipeCard', BOX='egwBox';
  function ls(k){try{return localStorage.getItem(k)||''}catch(e){return ''}}
  function egOn(){return ls('icon_co')==='eg'}
  function adm(){try{return !!(window.IK&&IK.role&&IK.role()==='admin')}catch(e){return false}}
  function tok(){try{return (window.IK&&IK.token&&IK.token())||''}catch(e){return ''}}
  function ymd(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function keys(o){return Object.keys(o||{})}
  function counts(c){
    c=c||{};var items=0,ps=c.punches||{};
    keys(ps).forEach(function(k){items+=(((ps[k]||{}).items)||[]).length});
    return {emps:keys(c.employees).length,days:keys(ps).length,items:items,hadj:keys(c.hadj).length,
            invs:keys(c.invoices).length,recs:keys(c.receipts).length,alres:keys(c.alertres).length};
  }
  function css(){
    if(document.getElementById('egwCss'))return;
    var s=document.createElement('style');s.id='egwCss';
    s.textContent='#egWipeCard{margin-top:12px;border:1px solid #e2b9b9;background:#fff8f8;border-radius:14px;padding:12px}'
      +'#egWipeCard h2{margin:0 0 6px;font-size:15px;color:#8a1c1c}'
      +'#egWipeCard p{margin:0 0 10px;font-size:12.5px;line-height:1.8;color:#5c4a4a}'
      +'#egWipeBtn{background:#8a1c1c;border-color:#8a1c1c;color:#fff;font-weight:800;border-radius:10px;padding:9px 14px;border:1px solid #8a1c1c;cursor:pointer}'
      +'#egwBox{position:fixed;inset:0;z-index:99999;background:rgba(20,10,10,.55);display:none;align-items:center;justify-content:center;padding:14px}'
      +'#egwBox.on{display:flex}'
      +'#egwDlg{background:#fff;border-radius:16px;max-width:520px;width:100%;min-width:0;box-sizing:border-box;max-height:88vh;overflow:auto;padding:16px;direction:rtl;font:400 13px Tahoma,Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35)}'
      +'#egwDlg h3{margin:0 0 8px;font-size:16px;color:#8a1c1c}'
      +'#egwNums{margin:8px 0 10px}'
      +'#egwNums .r{display:flex;justify-content:space-between;align-items:baseline;gap:10px;border-bottom:1px solid #f0e2e2;padding:6px 2px;font-size:12.5px}'
      +'#egwNums .r span{flex:1 1 auto;min-width:0}'
      +'#egwNums .r b{flex:0 0 auto;font-weight:800;font-size:13.5px}'
      +'#egwKeep{background:#f2f8f2;border:1px solid #cfe4cf;border-radius:10px;padding:8px 10px;font-size:12px;line-height:1.9;color:#204d20}'
      +'#egwWord{width:100%;padding:9px 10px;border:1px solid #d9c7c7;border-radius:10px;font:inherit;margin:6px 0 10px;box-sizing:border-box}'
      +'#egwRow{display:flex;gap:8px;flex-wrap:wrap}'
      +'#egwGo{background:#8a1c1c;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:800;cursor:pointer;opacity:.45}'
      +'#egwGo.rdy{opacity:1}'
      +'#egwNo{background:#eee;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer}'
      +'#egwMsg{font-size:12.5px;color:#8a1c1c;font-weight:700;margin:6px 0 0;min-height:18px}'
      +'#egwDone{position:fixed;left:8px;right:8px;bottom:12px;z-index:99999;background:#1f6b2f;color:#fff;border-radius:12px;padding:12px 14px;font:700 13px Tahoma,Arial,sans-serif;direction:rtl;box-shadow:0 10px 30px rgba(0,0,0,.3)}';
    document.head.appendChild(s);
  }
  function mk(){
    css();
    if(!egOn()||!adm()){var old=document.getElementById(CARD);if(old)old.remove();return}
    if(document.getElementById(CARD))return;
    var bk=document.getElementById('bkCard');if(!bk)return;
    var card=document.createElement('div');card.id=CARD;
    card.innerHTML='<h2>تفريغ بيانات الشركة (مصر)</h2>'
      +'<p>يمسح كل بيانات الموظفين والحضور من شركة مصر: الموظفين، البصمات، تعديلات الساعات، الفواتير، إيصالات الاستلام، التنبيهات المحلولة، والأحداث. '
      +'الشيفت والمواقع وحساب الفواتير والمستخدمين وأجهزة الدخول وأقفال الشهور والنسخ الاحتياطية مش بتتأثر.</p>'
      +'<button type="button" id="egWipeBtn">تفريغ بيانات الشركة</button>';
    var anchor=document.getElementById('rsBtn');
    anchor=anchor?anchor.parentElement:null;
    if(anchor&&anchor.parentElement===bk)bk.insertBefore(card,anchor.nextSibling);
    else bk.appendChild(card);
    document.getElementById('egWipeBtn').onclick=open;
  }
  function say(m){var e=document.getElementById('egwMsg');if(e)e.textContent=m}
  function row(k,v){return '<div class="r"><span>'+k+'</span><b>'+v+'</b></div>'}
  function box(){
    var b=document.getElementById(BOX);
    if(b)return b;
    b=document.createElement('div');b.id=BOX;
    b.innerHTML='<div id="egwDlg" role="dialog" aria-modal="true">'
      +'<h3>تفريغ بيانات الشركة (مصر)</h3>'
      +'<p style="margin:0 0 6px;font-size:12.5px;color:#5c4a4a;line-height:1.8">هذا يمسح بيانات شركة مصر من البرنامج. لا يوجد رجوع بعد التأكيد إلا من نسخة احتياطية. سيأخذ البرنامج نسخة أمان على السيرفر وملفًا على جهازك أولًا.</p>'
      +'<div id="egwNums">بنقرأ الأرقام من السيرفر...</div>'
      +'<div id="egwKeep"></div>'
      +'<label for="egwWord" style="display:block;margin-top:10px;font-weight:800;font-size:12.5px">اكتب كلمة «تفريغ» للتأكيد</label>'
      +'<input id="egwWord" autocomplete="off" placeholder="تفريغ">'
      +'<div id="egwRow"><button id="egwGo" type="button" disabled>امسح البيانات نهائيًا</button><button id="egwNo" type="button">إلغاء</button></div>'
      +'<div id="egwMsg"></div>'
      +'</div>';
    document.body.appendChild(b);
    document.getElementById('egwNo').onclick=function(){b.className=''};
    document.getElementById('egwWord').oninput=function(){
      var ok=this.value.trim()===WORD;
      document.getElementById('egwGo').className=ok?'rdy':'';
      document.getElementById('egwGo').disabled=!ok;
    };
    document.getElementById('egwGo').onclick=run;
    return b;
  }
  async function open(){
    if(!egOn()){alert('الزر ده لشركة مصر فقط. الشركة المفتوحة دلوقتي السعودية، وبياناتها مش بتتمسح من هنا.');return}
    if(!adm()){alert('التفريغ للأدمن فقط');return}
    var b=box();
    document.getElementById('egwNums').innerHTML='بنقرأ الأرقام من السيرفر...';
    document.getElementById('egwKeep').innerHTML='<b>بيفضل زي ما هو:</b> الشيفت وقواعده، المواقع، حساب الفواتير، المستخدمين، أجهزة الدخول، أقفال الشهور (زي قفل نوفمبر)، النسخ الاحتياطية، سجل الحركات، وسجل الإستيراد.';
    document.getElementById('egwWord').value='';
    document.getElementById('egwGo').className='';document.getElementById('egwGo').disabled=true;
    document.getElementById('egwMsg').textContent='';
    b.className='on';
    var d=null;
    try{d=await window.IK.rpc('att_get',{p_token:tok()})}catch(e){}
    if(!d||!d.ok||!d.data){document.getElementById('egwNums').innerHTML='<b style="color:#8a1c1c">تعذر قراءة البيانات من السيرفر. اقفل وأعد المحاولة.</b>';return}
    var c=counts(d.data.c);
    document.getElementById('egwNums').innerHTML=
      row('الموظفين',c.emps)+row('أيام البصمات',c.days)+row('البصمات',c.items)
      +row('تعديلات الساعات اليدوية',c.hadj)+row('الفواتير',c.invs)+row('إيصالات الاستلام',c.recs)
      +row('التنبيهات المحلولة',c.alres);
  }
  function dl(data){
    try{
      var c=data.c||{};
      function vals(o){return keys(o).map(function(k){return JSON.parse(JSON.stringify(o[k]))})}
      var out={app:'icon-ksa',version:3,exportedAt:new Date().toISOString(),
        emps:vals(c.employees),events:vals(c.events),punchDocs:c.punches||{},cfg:(data.d&&data.d['settings/main'])||{},
        hadj:c.hadj||{},receipts:c.receipts||{},names:{},invs:vals(c.invoices),alres:vals(c.alertres)};
      var a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));
      a.download='icon-eg-before-wipe-'+ymd()+'.json';
      document.body.appendChild(a);a.click();a.remove();
    }catch(e){}
  }
  async function run(){
    if(!egOn()){say('الشركة المفتوحة مش مصر. لم يتم عمل أي شيء.');return}
    if(!adm()){say('التفريغ للأدمن فقط.');return}
    var go=document.getElementById('egwGo');go.disabled=true;
    say('بناخد نسخة أمان على السيرفر...');
    var t=tok(),d=null;
    try{d=await window.IK.rpc('att_get',{p_token:t})}catch(e){}
    if(!d||!d.ok||!d.data){say('تعذر قراءة البيانات من السيرفر. لم يتغير أي شيء.');go.disabled=false;return}
    var c=counts(d.data.c);
    var bk=null;
    try{bk=await window.IK.rpc('att_backup_now',{p_token:t,p_note:'قبل تفريغ بيانات الشركة '+ymd()})}catch(e){}
    if(!bk||!bk.ok){say('تعذر أخذ نسخة الأمان على السيرفر، فلم يتغير أي شيء. جرّب تاني.');go.disabled=false;return}
    say('بننزّل نسخة أمان كمان على جهازك...');
    dl(d.data);
    say('بنمسح البيانات...');
    try{window.__holdPush=true}catch(e){}
    var nd={c:Object.assign({},d.data.c),d:Object.assign({},d.data.d)};
    WIPED.forEach(function(k){nd.c[k]={}});
    var put=null;
    try{put=await window.IK.rpc('att_put',{p_token:t,p_data:nd,p_ver:d.ver})}catch(e){}
    if(!put||!put.ok){
      try{window.__holdPush=false}catch(e){}
      say('السيرفر مرفضش الحفظ ('+((put&&put.err)||'خطأ')+'). لم يتغير أي شيء، وهنعيد تحميل البيانات.');
      setTimeout(function(){location.reload()},2000);return;
    }
    try{sessionStorage.setItem('egWipeDone',JSON.stringify(c))}catch(e){}
    say('تم. اتمسح '+c.emps+' موظف، '+c.days+' يوم بصمات ('+c.items+' بصمة)، '+c.hadj+' تعديل ساعات، '+c.invs+' فاتورة، '+c.recs+' إيصال، '+c.alres+' تنبيه. بنعيد تحميل البرنامج...');
    setTimeout(function(){location.reload()},2000);
  }
  function doneBanner(){
    var v=null;try{v=sessionStorage.getItem('egWipeDone')}catch(e){}
    if(!v)return;
    try{sessionStorage.removeItem('egWipeDone')}catch(e){}
    var c={};try{c=JSON.parse(v)}catch(e){}
    css();
    var el=document.createElement('div');el.id='egwDone';
    el.textContent='تم تفريغ بيانات شركة مصر: '+c.emps+' موظف، '+c.days+' يوم بصمات، '+c.hadj+' تعديل ساعات، '+c.invs+' فاتورة. الشيفت والمواقع والمستخدمين وأجهزة الدخول وأقفال الشهور زي ما هي.';
    document.body.appendChild(el);
    setTimeout(function(){try{el.remove()}catch(e){}},12000);
  }
  function boot(){try{mk()}catch(e){}try{doneBanner()}catch(e){}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  [0,700,1800,3500,6000,9000].forEach(function(ms){setTimeout(boot,ms)});
  document.addEventListener('click',function(){setTimeout(function(){try{mk()}catch(e){}},500)},true);
})();

/* ===== Egypt: «إضافة معيّن» — the nine columns of his sheet, saved as a permanent employee ===== */
(function(){
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var LS={sub:'egSubOrgs',sec:'egSectors',dep:'egDepts'};
  var EGTYPE='';
  var HDR=['Code 2','Sub Comp .Org','Arabic Name','Sector','Department','Section','Sub - Section','Team','Job position'];
  function $(s){return document.querySelector(s)}
  function load(k){try{return JSON.parse(localStorage.getItem(LS[k])||'[]')||[]}catch(e){return []}}
  function save(k,v){try{var a=load(k);if(v&&a.indexOf(v)<0){a.push(v);localStorage.setItem(LS[k],JSON.stringify(a))}}catch(e){}}
  function used(field){try{var o={};((window.S&&S.emps)||[]).forEach(function(e){var v=String(e[field]||'').trim();if(v)o[v]=1});return Object.keys(o)}catch(e){return []}}
  function list(k,field,extra){var o={};load(k).concat(used(field)).concat(extra||[]).forEach(function(v){if(v)o[v]=1});return Object.keys(o).sort()}

  function hideSubtitle(){
    try{
      if(!document.getElementById('egSubCss')){
        var st=document.createElement('style');st.id='egSubCss';
        st.textContent='#subtitle{display:none!important}'
        +'header.brand #outBtn{order:99!important;margin-inline-start:auto!important;margin-inline-end:0!important}';
        (document.head||document.documentElement).appendChild(st);
      }
      var p=document.getElementById('subtitle');
      if(p)p.style.setProperty('display','none','important');
    }catch(e){}
  }
  function css(){
    if(document.getElementById('egsCss'))return;
    var s=document.createElement('style');s.id='egsCss';
    s.textContent='#egsBtn{background:#0b2136;color:#fff;border:0;border-radius:10px;padding:9px 14px;font:700 13px Tahoma,Arial,sans-serif;cursor:pointer;margin:0 0 10px}'
      +'#egsBox{position:fixed;inset:0;z-index:99999;background:rgba(10,20,35,.55);display:none;align-items:center;justify-content:center;padding:12px}'
      +'#egsBox.on{display:flex}'
      +'#egsDlg{background:#fff;border-radius:16px;width:100%;max-width:560px;min-width:0;box-sizing:border-box;max-height:90vh;overflow:auto;padding:16px;direction:rtl;font:400 13px Tahoma,Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35)}'
      +'#egsDlg h3{margin:0 0 4px;font-size:16px;color:#0b2136}'
      +'#egsDlg .g{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;margin:10px 0}'
      +'#egsDlg .f{min-width:0}#egsDlg .f.w{grid-column:1/-1}'
      +'#egsDlg label{display:block;font-size:11.5px;font-weight:700;color:#43536a;margin:0 0 3px}'
      +'#egsDlg input,#egsDlg select{width:100%;box-sizing:border-box;height:34px;border:1px solid #cdd7e3;border-radius:9px;padding:0 8px;font:inherit;background:#fff}'
      +'#egsDlg .row{display:flex;gap:6px}#egsDlg .row select{flex:1 1 auto}#egsDlg .row button{flex:0 0 auto;border:1px solid #cdd7e3;background:#f4f7fb;border-radius:9px;width:34px;height:34px;font-weight:800;cursor:pointer}'
      +'#egsMsg{font-size:12.5px;font-weight:700;color:#8a1c1c;min-height:18px;margin:6px 0 0}'
      +'#egsFoot{display:flex;gap:8px;justify-content:flex-start}'
      +'#egsGo{background:#0b2136;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:800;cursor:pointer}'
      +'#egsNo{background:#eee;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer}'
      +'#egsInline,#egBulk{background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:14px;margin:0 0 12px;direction:rtl;font:400 13px Tahoma,Arial,sans-serif;box-shadow:0 1px 3px rgba(11,33,54,.05)}'
      +'#egsInline h3,#egBulk h3{margin:0 0 4px;font-size:15px;color:#0b2136}'
      +'#egsInline .g,#egBulk .g{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;margin:10px 0}'
      +'#egsInline .f,#egBulk .f{min-width:0}#egsInline .f.w{grid-column:1/-1}'
      +'#egsInline label,#egBulk label{display:block;font-size:11.5px;font-weight:700;color:#43536a;margin:0 0 3px}'
      +'#egsInline input,#egsInline select,#egBulk input,#egBulk select,#egBulk textarea{width:100%;box-sizing:border-box;height:34px;border:1px solid #cdd7e3;border-radius:9px;padding:0 8px;font:inherit;background:#fff}'
      +'#egsInline .row,#egBulk .row{display:flex;gap:6px}#egsInline .row select{flex:1 1 auto}#egsInline .row button{flex:0 0 auto;border:1px solid #cdd7e3;background:#f4f7fb;border-radius:9px;width:34px;height:34px;font-weight:800;cursor:pointer}'
      +'#egBulk button{border:0;border-radius:10px;padding:9px 14px;font:800 12.5px Tahoma,Arial,sans-serif;background:#0b2136;color:#fff;cursor:pointer}'
      +'#egBulk button[disabled]{background:#c7d2dd}'
      +'#egDailyBtn{background:#eef3f8;color:#0b2136;border:1px solid #d7e0ea;border-radius:10px;padding:8px 14px;font:700 12.5px Tahoma,Arial,sans-serif;cursor:pointer;margin:0 0 12px;display:block}';
    document.head.appendChild(s);
  }
  function dd(id,label,k,field,extra){
    return '<div class="f"><label for="'+id+'">'+label+'</label><div class="row">'
      +'<input id="'+id+'" list="'+id+'L" autocomplete="off" placeholder="اختر أو أدخل">'
      +'<datalist id="'+id+'L"></datalist>'
      +'<button type="button" data-add="'+id+'" title="إضافة قيمة للقائمة">＋</button></div></div>';
  }
  function tx(id,label,ph){return '<div class="f"><label for="'+id+'">'+label+'</label><input id="'+id+'" placeholder="'+(ph||'')+'" autocomplete="off"></div>'}

  function fill(){
    [['egsSub','sub','rc',['مشروعات','بانلز']],['egsSec','sec','sector',[]],['egsDep','dep','dept',[]]].forEach(function(m){
      var dl=document.getElementById(m[0]+'L');if(!dl)return;
      var l=list(m[1],m[2],m[3]);
      var html=l.map(function(v){return '<option value="'+String(v).replace(/"/g,'&quot;')+'">'}).join('');
      if(dl.__h!==html){dl.innerHTML=html;dl.__h=html}
    });
  }
  function box(){
    css();
    var b=document.getElementById('egsBox');
    if(b)return b;
    b=document.createElement('div');b.id='egsBox';
    b.innerHTML='<div id="egsDlg" role="dialog" aria-modal="true">'
      +'<h3>إضافة معيّن (حسب التقسيمة)</h3>'
      +'<p style="margin:0;font-size:12px;color:#5c6b7f">نفس أعمدة شيت الإكسل بالترتيب. الحفظ بيضيفه كموظف معيّن في شركة مصر.</p>'
      +'<div class="g">'
      + tx('egsCode','Code 2 (الكود)','رقم الموظف')
      + tx('egsName','Arabic Name (الاسم)','الاسم بالكامل')
      + dd('egsSub','Sub Comp .Org (جهة التعيين)','sub','rc',['مشروعات','بانلز'])
      + dd('egsSec','Sector (القطاع)','sec','sector')
      + dd('egsDep','Department (الإدارة)','dep','dept')
      + tx('egsSecN','Section (القسم)')
      + tx('egsSubN','Sub - Section (تحت القسم)')
      + tx('egsTeam','Team (الفريق)')
      + '<div class="f w">'+'<label for="egsPos">Job position (الوظيفة)</label><input id="egsPos" autocomplete="off"></div>'
      +'</div>'
      +'<div id="egsMsg"></div>'
      +'<div id="egsFoot"><button id="egsGo" type="button">حفظ المعيّن</button><button id="egsNo" type="button">إلغاء</button></div>'
      +'</div>';
    document.body.appendChild(b);
    document.getElementById('egsNo').onclick=function(){b.className=''};
    document.getElementById('egsGo').onclick=submit;
    ['egsSub','egsSec','egsDep'].forEach(function(id){
      var el=document.getElementById(id);if(!el)return;
      el.addEventListener('change',function(){if(this.value)save({egsSub:'sub',egsSec:'sec',egsDep:'dep'}[id],this.value)});
    });
    b.addEventListener('click',function(e){
      var t=e.target.closest('[data-add]');if(!t)return;
      var id=t.getAttribute('data-add');var v=prompt('القيمة الجديدة:','');if(v==null)return;v=v.trim();if(!v)return;
      var map={egsSub:['sub','rc'],egsSec:['sec','sector'],egsDep:['dep','dept']}[id];if(!map)return;
      save(map[0],v);fill();
      var el=document.getElementById(id);if(el)el.value=v;
    });
    fill();
    return b;
  }
  function val(id){var e=document.getElementById(id);return e?String(e.value||'').trim():''}
  function say(m){var e=document.getElementById('egsMsg');if(e)e.textContent=m}
  function open(){
    var b=box();
    ['egsCode','egsName','egsSub','egsSec','egsDep','egsSecN','egsSubN','egsTeam','egsPos'].forEach(function(id){
      var e=document.getElementById(id);if(e)e.value='';
    });
    fill();say('');
    b.className='on';
  }
  // keep the nine values reachable by the save hook
  function ensureHidden(){
    ['egsSecN:egSec','egsSubN:egSubSec','egsTeam:egTeam'].forEach(function(p){
      var a=p.split(':');if(document.getElementById(a[1]))return;
      var i=document.createElement('input');i.type='hidden';i.id=a[1];document.body.appendChild(i);
    });
  }
  function ymd2(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function say2(m){var e=document.getElementById('egsMsg');if(e)e.textContent=m}
  async function submit(){
    var code=val('egsCode'),name=val('egsName');
    if(!code||!name){say2('الكود والاسم مطلوبين');return}
    var go=document.getElementById('egsGo');if(go)go.disabled=true;
    say2('بنحفظ...');
    var tok='';try{tok=(window.IK&&IK.token&&IK.token())||''}catch(e){}
    var d=null;
    try{d=await window.IK.rpc('att_get',{p_token:tok})}catch(e){}
    if(!d||!d.ok||!d.data){say2('تعذر قراءة البيانات من السيرفر. لم يتغير شيء.');if(go)go.disabled=false;return}
    var emps=(d.data.c||{}).employees||{};
    var dup=false;
    Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))dup=true});
    if(dup){say2('الكود '+code+' مسجل بالفعل لموظف موجود.');if(go)go.disabled=false;return}
    var id='e'+String(code).replace(/[^A-Za-z0-9_-]/g,'_');
    var doc={code:String(code),name:name,rc:val('egsSub'),sector:val('egsSec'),dept:val('egsDep'),
             sec:val('egsSecN'),subsec:val('egsSubN'),team:val('egsTeam'),pos:val('egsPos'),
             pay:'monthly',active:true,imp:ymd2()};
    var nd={c:Object.assign({},d.data.c),d:Object.assign({},d.data.d)};
    nd.c.employees=Object.assign({},emps);
    nd.c.employees[id]=doc;
    var put=null;
    try{put=await window.IK.rpc('att_put',{p_token:tok,p_data:nd,p_ver:d.ver})}catch(e){}
    if(!put||!put.ok){say2('السيرفر مرفض الحفظ ('+((put&&put.err)||'خطأ')+'). لم يتغير شيء.');if(go)go.disabled=false;return}
    say2('تم حفظ المعيّن: '+name+' ('+code+')');
    try{toast('تمت إضافة '+name+' كموظف معيّن')}catch(e){}
    setTimeout(function(){location.reload()},1400);
  }
  /* ---------- bulk import of permanent staff from a sheet ---------- */
  var BULK=[],BULKOK=0;
  function bulkCardHtml(){
    return '<h3>رفع شيت معينين (Excel / CSV)</h3>'
      +'<p style="margin:0 0 8px;font-size:12px;color:#5c6b7f">الأعمدة بالترتيب: Code 2، Sub Comp .Org، Arabic Name، Sector، Department، Section، Sub - Section، Team، Job position — مع أو من غير عمود N.</p>'
      +'<div class="f"><label for="egbFile">ملف Excel أو CSV</label><input id="egbFile" type="file" accept=".xlsx,.xls,.csv,.txt"></div>'
      +'<div class="f"><label for="egbText">أو الصق الصفوف هنا</label><textarea id="egbText" spellcheck="false" style="min-height:80px;direction:ltr;text-align:left;font-size:12.5px"></textarea></div>'
      +'<div id="egbBtns" style="display:flex;gap:8px;flex-wrap:wrap"></div>'
      +'<div id="egbMsg" style="font-size:12.5px;font-weight:700;color:#8a1c1c;min-height:18px;margin:6px 0 0"></div>'
      +'<div id="egbPrevBox"></div>';
  }
  function bmsg(t,bad){
    var e=document.getElementById('egbMsg');if(!e)return;
    e.textContent=t||'';e.style.color=bad?'#8a1c1c':'#0f766e';
  }
  function bRowsFromCells(rows){
    var out=[];
    (rows||[]).forEach(function(r){
      if(!r)return;
      var cells=(r||[]).map(function(c){return String(c==null?'':c).trim()});
      if(!cells.join(''))return;
      var joined=cells.join(' ');
      if(/code\s*2/i.test(joined)&&/(name|اسم)/i.test(joined))return;
      if(/^(N|#|مسلسل)$/i.test(cells[0]||''))return;
      if(cells.length>=10&&/^\d+$/.test(cells[0]))cells=cells.slice(1);
      out.push({code:cells[0]||'',sub:cells[1]||'',name:cells[2]||'',sector:cells[3]||'',dept:cells[4]||'',sec:cells[5]||'',subsec:cells[6]||'',team:cells[7]||'',pos:cells[8]||''});
    });
    return out;
  }
  function bParseText(txt){
    var rows=[];
    String(txt||'').split(/\r?\n/).forEach(function(line){
      if(!line||!line.trim())return;
      var parts=line.indexOf('\t')>=0?line.split('\t'):line.split(/\s*[,;،]\s*/);
      if(parts.length<3)parts=line.split(/\s{2,}/);
      rows.push(parts);
    });
    return bRowsFromCells(rows);
  }
  function bPreview(list){
    var box=document.getElementById('egbPrevBox');if(!box)return;
    if(!list||!list.length){bmsg('لا توجد صفوف مقروءة',1);return}
    var tok='';try{tok=(window.IK&&IK.token&&IK.token())||''}catch(e){}
    window.IK.rpc('att_get',{p_token:tok}).then(function(d){
      if(!d||!d.ok){bmsg('تعذر قراءة البيانات من السيرفر',1);return}
      var emps=(d.data.c||{}).employees||{};
      var byCode={};
      Object.keys(emps).forEach(function(k){byCode[String((emps[k]||{}).code).trim()]=1});
      var seen={};BULK=[];
      list.forEach(function(x){
        var st='ok',why='جاهز';
        var c=String(x.code||'').trim(),n=String(x.name||'').trim();
        if(!c){st='bad';why='ناقص الكود'}
        else if(!n){st='bad';why='ناقص الاسم'}
        else if(byCode[c]){st='bad';why='الكود مسجل بالفعل'}
        else if(seen[c]){st='bad';why='مكرر في الشيت'}
        seen[c]=1;
        BULK.push({code:c,sub:x.sub,name:n,sector:x.sector,dept:x.dept,sec:x.sec,subsec:x.subsec,team:x.team,pos:x.pos,st:st,why:why});
      });
      var okN=BULK.filter(function(x){return x.st==='ok'}).length;
      var badN=BULK.length-okN;
      box.innerHTML='<div style="max-height:300px;overflow:auto;border:1px solid #eef2f7;border-radius:10px;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:12px">'
        +'<thead><tr><th style="background:#f4f7fb;padding:6px;text-align:right">الكود</th><th style="background:#f4f7fb;padding:6px;text-align:right">الاسم</th><th style="background:#f4f7fb;padding:6px;text-align:right">الوظيفة</th><th style="background:#f4f7fb;padding:6px;text-align:right">الحالة</th></tr></thead><tbody>'
        +BULK.map(function(x){
          var col=x.st==='ok'?'#0f766e':'#8a1c1c';
          return '<tr><td style="border-bottom:1px solid #f1f4f8;padding:5px;direction:ltr;text-align:right">'+x.code+'</td><td style="border-bottom:1px solid #f1f4f8;padding:5px">'+x.name+'</td><td style="border-bottom:1px solid #f1f4f8;padding:5px">'+x.pos+'</td><td style="border-bottom:1px solid #f1f4f8;padding:5px;color:'+col+';font-weight:700">'+x.why+'</td></tr>';
        }).join('')+'</tbody></table></div>'
        +'<div style="font-size:12.5px;margin-top:6px;font-weight:700">جاهز: '+okN+' · مرفوض: '+badN+'</div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
        +(okN?'<div data-egb="save" style="background:#0b2136;color:#fff;border-radius:10px;padding:10px 16px;font:800 13px Tahoma,Arial,sans-serif;cursor:pointer">حفظ المعينين ('+okN+')</div>':'')
        +'<div data-egb="export" style="background:#0f766e;color:#fff;border-radius:10px;padding:10px 16px;font:800 13px Tahoma,Arial,sans-serif;cursor:pointer">تصدير المعينين (Excel)</div>'
        +'</div>';
      BULKOK=okN;
      try{
        var pvb=document.querySelector('[data-egb=prev]');
        if(pvb)pvb.textContent=okN?('حفظ المعينين ('+okN+')'):'مراجعة الشيت';
      }catch(e){}

      bmsg(okN?('راجع الصفوف ثم اضغط «حفظ» ('+okN+' جاهز)'):'لا توجد صفوف صالحة للحفظ',!okN);
    }).catch(function(){bmsg('تعذر قراءة البيانات من السيرفر',1)});
  }
  function bulkBind(card){
    try{
      var row=document.getElementById('egbBtns');
      if(row&&!document.getElementById('egbPrev')){
        function mk(id,txt,bg,disp){
          var d=document.createElement('div');d.id=id;d.setAttribute('role','button');d.tabIndex=0;
          d.textContent=txt;
          d.style.cssText='display:'+(disp||'inline-block')+';background:'+(bg||'#0b2136')+';color:#fff;border-radius:10px;padding:9px 14px;font:800 12.5px Tahoma,Arial,sans-serif;cursor:pointer;user-select:none';
          return d;
        }
        var b1=mk('egbPrev','مراجعة الشيت','#0b2136');b1.setAttribute('data-egb','prev');
        var b2=mk('egbSave','حفظ المعينين','#0b2136','none');b2.setAttribute('data-egb','save');
        var b3=mk('egbExport','تصدير المعينين (Excel)','#0f766e');b3.setAttribute('data-egb','export');
        row.appendChild(b1);row.appendChild(b2);row.appendChild(b3);
      }
    }catch(e){}
    var f=document.getElementById('egbFile');
    if(f)f.onchange=async function(){
      var file=f.files&&f.files[0];if(!file)return;
      var isX=/\.(xlsx|xls)$/i.test(file.name);
      if(isX&&window.__lib){try{await window.__lib('xlsx')}catch(e){bmsg('تعذر تحميل مكتبة Excel. أعد تحميل الصفحة وأعد المحاولة.',1);return}}
      var rd=new FileReader();
      rd.onload=function(){
        try{
          var rows=[];
          if(isX){
            var X=window.XLSX;if(!X)throw new Error('مكتبة Excel غير متاحة');
            var wb=X.read(new Uint8Array(rd.result),{type:'array'});
            var sh=wb.Sheets[wb.SheetNames[0]];
            rows=X.utils.sheet_to_json(sh,{header:1,blankrows:false});
            bPreview(bRowsFromCells(rows));
          }else{
            bPreview(bParseText(String(rd.result||'')));
          }
        }catch(e){bmsg('تعذر قراءة الملف: '+((e&&e.message)||e),1)}
      };
      if(isX)rd.readAsArrayBuffer(file);else rd.readAsText(file);
    };
    card.addEventListener('click',function(e){
      var t=e.target&&e.target.closest?e.target.closest('[data-egb]'):null;
      if(!t)return;
      var k=t.getAttribute('data-egb');
      if(k==='prev'){
        if(BULKOK>0){bulkSave();return}
        bPreview(bParseText(String((document.getElementById('egbText')||{}).value||'')));
      }
      else if(k==='save')bulkSave();
      else if(k==='export')bulkExport();
    });
  }
  async function bulkExport(){
    var ex=document.getElementById('egbExport');if(ex)ex.disabled=true;
    bmsg('بنصدّر المعينين...',0);
    try{
      var tok='';try{tok=(window.IK&&IK.token&&IK.token())||''}catch(e){}
      var d=null;try{d=await window.IK.rpc('att_get',{p_token:tok})}catch(e){}
      if(!d||!d.ok||!d.data){bmsg('تعذر قراءة البيانات من السيرفر',1);if(ex)ex.disabled=false;return}
      var emps=(d.data.c||{}).employees||{};
      var list=Object.keys(emps).map(function(k){return emps[k]||{}}).filter(function(e){return e&&e.pay==='monthly'&&e.active!==false});
      list.sort(__cc);
      var H=['Code 2','Sub Comp .Org','Arabic Name','Sector','Department','Section','Sub - Section','Team','Job position'];
      var aoa=[H].concat(list.map(function(e){return [e.code||'',e.rc||'',e.name||'',e.sector||'',e.dept||'',e.sec||'',e.subsec||'',e.team||'',e.pos||'']}));
      if(window.__lib)await window.__lib('xlsx');
      var X=window.XLSX;
      if(!X){bmsg('تعذر تحميل مكتبة Excel. أعد تحميل الصفحة وأعد المحاولة.',1);if(ex)ex.disabled=false;return}
      var ws=X.utils.aoa_to_sheet(aoa);
      ws['!cols']=[{wch:10},{wch:16},{wch:32},{wch:16},{wch:18},{wch:14},{wch:14},{wch:14},{wch:22}];
      var wb=X.utils.book_new();wb.Workbook={Views:[{RTL:true}]};
      X.utils.book_append_sheet(wb,ws,'معينين');
      var out=X.write(wb,{type:'array',bookType:'xlsx',bookSST:true});
      var blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      var DL=null;try{DL=await window.claude.use('downloads')}catch(e){}
      if(!DL||!DL.save){bmsg('التنزيل غير متاح على هذا الجهاز',1);if(ex)ex.disabled=false;return}
      await DL.save({filename:'permanent-staff.xlsx',data:blob});
      bmsg('تم تصدير '+list.length+' معيّن في ملف permanent-staff.xlsx',0);
      if(ex)ex.disabled=false;
    }catch(e){
      bmsg('تعذر التصدير: '+((e&&e.message)||e),1);if(ex)ex.disabled=false;
    }
  }
  async function bulkSave(){
    var ok=BULK.filter(function(x){return x.st==='ok'});
    if(!ok.length){bmsg('لا توجد صفوف صالحة',1);return}
    var sv=document.getElementById('egbSave');if(sv)sv.disabled=true;
    bmsg('بنحفظ '+ok.length+' معيّن...',0);
    var tok='';try{tok=(window.IK&&IK.token&&IK.token())||''}catch(e){}
    var d=null;try{d=await window.IK.rpc('att_get',{p_token:tok})}catch(e){}
    if(!d||!d.ok||!d.data){bmsg('تعذر قراءة البيانات من السيرفر. لم يتغير شيء.',1);if(sv)sv.disabled=false;return}
    var emps=Object.assign({},(d.data.c||{}).employees||{});
    var byCode={};
    Object.keys(emps).forEach(function(k){byCode[String((emps[k]||{}).code).trim()]=k});
    var added=0,skip=[];
    ok.forEach(function(x){
      if(byCode[x.code]){skip.push(x.code);return}
      var id='e'+String(x.code).replace(/[^A-Za-z0-9_-]/g,'_');
      emps[id]={code:x.code,name:x.name,rc:x.sub,sector:x.sector,dept:x.dept,sec:x.sec,subsec:x.subsec,team:x.team,pos:x.pos,pay:'monthly',active:true,imp:ymd2()};
      byCode[x.code]=id;added++;
    });
    var nd={c:Object.assign({},d.data.c),d:Object.assign({},d.data.d)};
    nd.c.employees=emps;
    var put=null;try{put=await window.IK.rpc('att_put',{p_token:tok,p_data:nd,p_ver:d.ver})}catch(e){}
    if(!put||!put.ok){bmsg('السيرفر مرفض الحفظ ('+((put&&put.err)||'خطأ')+'). لم يتغير شيء.',1);if(sv)sv.disabled=false;return}
    bmsg('تم حفظ '+added+' معيّن'+(skip.length?(' · اتخطى '+skip.length+' مكرر: '+skip.join('، ')):''),0);
    try{toast('تمت إضافة '+added+' معيّن')}catch(e){}
    setTimeout(function(){location.reload()},1600);
  }

  function adm(){try{return !!(window.IK&&IK.role&&IK.role()==='admin')}catch(e){return false}}
  function inlineHtml(){
    return '<h3>إضافة معيّن (حسب التقسيمة)</h3>'
      +'<p style="margin:0;font-size:12px;color:#5c6b7f">نفس أعمدة شيت الإكسل بالترتيب. الحفظ بيضيفه كموظف معيّن في شركة مصر.</p>'
      +'<div class="g">'
      + tx('egsCode','Code 2 (الكود)','رقم الموظف')
      + tx('egsName','Arabic Name (الاسم)','الاسم بالكامل')
      + dd('egsSub','Sub Comp .Org (جهة التعيين)','sub','rc',['مشروعات','بانلز'])
      + dd('egsSec','Sector (القطاع)','sec','sector')
      + dd('egsDep','Department (الإدارة)','dep','dept')
      + tx('egsSecN','Section (القسم)')
      + tx('egsSubN','Sub - Section (تحت القسم)')
      + tx('egsTeam','Team (الفريق)')
      + '<div class="f w"><label for="egsPos">Job position (الوظيفة)</label><input id="egsPos" autocomplete="off"></div>'
      +'</div>'
      +'<div id="egsMsg"></div>'
      +'<div id="egsFoot" style="gap:8px;flex-wrap:wrap"><button id="egsGo" type="button">حفظ المعيّن</button>'
      +'<button id="egExpBtn" type="button" style="background:#0f766e">تنزيل ملف المعينين (Excel)</button></div>';
  }
  function bindInline(card){
    var go=document.getElementById('egsGo');if(go)go.onclick=submit;
    var exb=document.getElementById('egExpBtn');if(exb)exb.onclick=bulkExport;
    ['egsSub','egsSec','egsDep'].forEach(function(id){
      var el=document.getElementById(id);if(!el)return;
      el.addEventListener('change',function(){if(this.value)save({egsSub:'sub',egsSec:'sec',egsDep:'dep'}[id],this.value)});
    });
    card.addEventListener('click',function(e){
      var t=e.target.closest('[data-add]');if(!t)return;
      var id=t.getAttribute('data-add');var v=prompt('القيمة الجديدة:','');if(v==null)return;v=v.trim();if(!v)return;
      var map={egsSub:['sub','rc'],egsSec:['sec','sector'],egsDep:['dep','dept']}[id];if(!map)return;
      save(map[0],v);fill();
      var el=document.getElementById(id);if(el)el.value=v;
    });
  }
  function place(){
    if(!adm()){
      var o1=document.getElementById('egsInline');if(o1)o1.remove();
      var o2=document.getElementById('egDailyBtn');if(o2)o2.remove();
      var of=document.getElementById('egTypeF');if(of){var fw=of.closest('.field');if(fw)fw.remove()}
      return}
    if(document.getElementById('egsInline'))return;
    var p=document.getElementById('p-emps');if(!p)return;
    var body=p.querySelector('.cc-body')||p;
    /* ordinary daily-worker form: collapsed behind a small secondary button */
    try{
      var eSave=document.getElementById('eSave');
      var daily=eSave?(eSave.closest('.card')||eSave.closest('section')||eSave.closest('div[class*=card]')):null;
      if(daily&&!daily.dataset.egCollapsed){
        daily.dataset.egCollapsed='1';daily.style.display='none';
        var tog=document.createElement('button');tog.id='egDailyBtn';tog.type='button';tog.textContent='＋ إضافة عامل يومية';
        tog.onclick=function(){
          var isOpen=daily.style.display!=='none';
          daily.style.display=isOpen?'none':'';
          tog.textContent=isOpen?'＋ إضافة عامل يومية':'▲ إغلاق فورم عامل اليومية';
        };
        if(daily.parentNode)daily.parentNode.insertBefore(tog,daily);
      }
    }catch(e){}
    /* permanent-hire form: inline, open, at the top of the tab */
    var card=document.createElement('div');card.id='egsInline';
    card.innerHTML=inlineHtml();
    body.insertBefore(card,body.firstChild);
    bindInline(card);
    fill();
    if(!document.getElementById('egBulk')){
      var bk=document.createElement('div');bk.id='egBulk';
      bk.innerHTML=bulkCardHtml();
      if(card.nextSibling)body.insertBefore(bk,card.nextSibling);else body.appendChild(bk);
      bulkBind(bk);
    }
  }
  /* ---- type filter for the employees list (معين / يومية) ---- */
  function typeFilter(){
    if(!adm())return;
    if(document.getElementById('egTypeF'))return;
    var anchor=document.getElementById('eFProj');
    if(!anchor)return;
    var host=anchor.closest('.field')||anchor.parentNode;
    var d=document.createElement('div');d.className='field';
    d.innerHTML='<label for="egTypeF">النوع</label><select id="egTypeF"><option value="">الكل</option><option value="staff">معين</option><option value="daily">يومية</option></select>';
    host.parentNode.insertBefore(d,host);
    d.style.display='none';
    var sel0=d.querySelector('#egTypeF');fixOpts(sel0);
    sel0.addEventListener('change',function(){EGTYPE=this.value;applyType()});
    try{window.__egTypeF=predicate}catch(e){}
  }
  function fixOpts(f){
    var want=[['','الكل'],['staff','موظف معيّن']];
    var have=[].slice.call(f.options).map(function(o){return o.value});
    if(have.length!==2||have[0]!==''||have[1]!=='staff'){
      f.innerHTML=want.map(function(o){return '<option value="'+o[0]+'">'+o[1]+'</option>'}).join('');
    }
    if(f.value!==EGTYPE)f.value=EGTYPE;
  }
  function predicate(list){
    var want=EGTYPE;
    if(!want)return list;
    return (list||[]).filter(function(e){
      var daily=(e.pay==='daily')||(e.kind==='ext');
      return (want==='daily')?daily:!daily;
    });
  }
  function rerender(){try{if(window.__egRenderEmps)window.__egRenderEmps()}catch(e){}}
  function applyType(){
    var f=document.getElementById('egTypeF');if(!f)return;
    fixOpts(f);
    var body=document.getElementById('eBody');if(!body)return;
    [].slice.call(body.querySelectorAll('tr')).forEach(function(tr){tr.style.removeProperty('display')});
    rerender();
  }
  function watchBody(){
    var body=document.getElementById('eBody');
    if(!body||body.__egWatch)return;
    body.__egWatch=1;
    new MutationObserver(function(){try{applyType()}catch(e){}}).observe(body,{childList:true,subtree:false});
  }
  function boot(){css();hideSubtitle();place();setTimeout(hideSubtitle,1200);fill();typeFilter();try{window.__egTypeF=predicate}catch(e){}
    var f0=document.getElementById('egTypeF');if(f0){fixOpts(f0)}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
  [300,900,1800,3000,5000].forEach(function(ms){setTimeout(boot,ms)});
  setInterval(function(){try{place()}catch(e){}},900);
})();


  setTimeout(egAfterRender,600);setTimeout(egAfterRender,1500);setTimeout(egAfterRender,3200);
}

/* ================= كشف حضور موظف (يوم بيوم) ================= */
(function(){
var ES={code:'',from:'',to:'',q:''};
var LBL={present:'حضور',absent:'غياب',excluded:'مستبعد',leave:'إجازة',sick:'مرضي',mission:'مأمورية',travel:'سفر',holiday:'إجازة رسمية',weekend:'عطلة أسبوعية',future:'—',noatt:'بدون بصمة'};
var CSS='#esOv{position:fixed;inset:0;background:#f4f7fb;z-index:9500;overflow:auto;direction:rtl;font-family:"Noto Sans Arabic",Tahoma,sans-serif;color:#16283c}'
 +'#esOv[hidden]{display:none}'
 +'.esHd{position:sticky;top:0;z-index:6;background:#0b2136;color:#fff;padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}'
 +'.esHd b{font-size:15px}.esHd .sp{flex:1}'
 +'.esHd button{border:0;border-radius:9px;padding:7px 11px;font-size:12.5px;font-weight:700;background:#28527a;color:#fff;cursor:pointer}'
 +'.esHd button.x{background:#b31e2b}'
 +'.esCtl{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;background:#fff;padding:10px 12px;border-bottom:1px solid #dbe4ef;position:sticky;top:46px;z-index:5}'
 +'.esCtl .f{display:flex;flex-direction:column;gap:3px;flex:0 0 auto}'
 +'.esCtl input[type=date]{min-width:152px}'
 +'.esCtl label{font-size:11.5px;font-weight:700;color:#5b7086}'
 +'.esCtl select,.esCtl input{border:1px solid #cfdae5;border-radius:9px;padding:7px 9px;font-size:13.5px;background:#fff;color:#16283c}'
 +'.esCtl select{min-width:190px;max-width:100%}'
 +'.esCtl .bt{border:1px solid #cfdae5;background:#f4efe2;border-radius:9px;padding:7px 10px;font-size:12.5px;font-weight:700;cursor:pointer;color:#0b2136}'
 +'#esHead{margin:10px;background:#fff;border:1px solid #e2e9f1;border-radius:12px;padding:11px 12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}'
 +'#esHead img{height:42px;border-radius:8px;background:#fff}'
 +'#esHead .nm{font-size:15px;font-weight:800;line-height:1.4}'
 +'#esHead .sub{font-size:12.5px;color:#5b7086;line-height:1.8}'
 +'#esSum{display:flex;gap:8px;flex-wrap:wrap;margin:0 10px 10px}'
 +'#esSum .c{background:#fff;border:1px solid #e2e9f1;border-radius:11px;padding:8px 12px;min-width:106px;flex:1}'
 +'#esSum .c span{display:block;font-size:11px;color:#7b8a99;margin-bottom:2px}'
 +'#esSum .c b{display:block;font-size:15px;color:#0b2136}'
 +'.esTw{margin:0 10px 28px;overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;border:1px solid #e2e9f1;border-radius:12px}'
 +'table.esT{width:100%;border-collapse:collapse;min-width:660px}'
 +'table.esT th,table.esT td{border-bottom:1px solid #eef2f6;padding:7px 8px;font-size:12.5px;text-align:center;white-space:nowrap}'
 +'table.esT thead th{position:sticky;top:0;background:#efe9da;color:#0b2136;font-size:12px;font-weight:800;z-index:2}'
 +'table.esT tr.ab td{background:#fff7f7}'
 +'table.esT tr.ex td{background:#f8fafc;color:#7b8a99}'
 +'table.esT tr.tot td{background:#0b2136;color:#fff;font-weight:800;font-size:12.5px}'
 +'table.esT td.d{font-weight:700}'
 +'@media (max-width:560px){'
 +'.esCtl{display:grid;grid-template-columns:1fr 1fr;gap:8px;position:static}'
 +'.esCtl .f{min-width:0}'
 +'.esCtl select,.esCtl input{width:100%;min-width:0}'
 +'.esCtl .bt{width:100%}'
 +'table.esT{min-width:0}'
 +'table.esT th,table.esT td{padding:5px 3px;font-size:11px}'
 +'table.esT thead th{white-space:normal;font-size:10.5px;line-height:1.25}'
 +'table.esT td.d,table.esT th:first-child{position:sticky;right:0;z-index:1;background:#fff}'
 +'table.esT thead th:first-child{background:#efe9da;z-index:3}'
 +'table.esT tr.tot td:first-child{background:#0b2136}'
 +'table.esT tr.ab td:first-child{background:#fff7f7}'
 +'table.esT tr.ex td:first-child{background:#f8fafc}'
 +'}';
function css(){if(document.getElementById('esCss'))return;var s=document.createElement('style');s.id='esCss';s.textContent=CSS;document.head.appendChild(s)}
function hm2(m){if(m==null||m===''||isNaN(m))return '—';m=Math.round(+m);var h=Math.floor(m/60),n=m%60;return ('0'+h).slice(-2)+':'+('0'+n).slice(-2)}
function wd(d){try{return parseYmd(d).toLocaleDateString('ar-EG',{weekday:'long'})}catch(e){return ''}}
function coName(){try{return (COMPANIES&&COMPANIES[COID]&&COMPANIES[COID].name)||(EGM?'ICON Egypt':'ICON KSA')}catch(e){return EGM?'ICON Egypt':'ICON KSA'}}
function logo(){try{var l=document.querySelector('#brandLogos img.on')||document.querySelector('.logo');return l?l.src:''}catch(e){return ''}}
function isDaily(e){return !!e&&(e.kind==='ext'||payOf(e)==='daily')}
function emps(){try{return activeEmps().filter(function(e){return brMatch(e)})}catch(e){return []}}
function empBy(code){var a=emps();for(var i=0;i<a.length;i++){if(String(a[i].code)===String(code))return a[i]}return null}
function hoursOfDay(e,r,d){
  if(r.ext)return r.hours||0;
  if(payOf(e)==='daily'&&r.key==='present')return (r.worked||0)*(parseYmd(d).getDay()===5?(S.cfg.fmult||2):1);
  return r.worked||0;
}
function costOfDay(e,r,d){
  if(typeof EGM!=='undefined'&&EGM){
    if(r.key!=='present'||r.in==null)return 0;
    var c=+(e.drate||0);
    if(r.out!=null&&typeof window.__egNm==='function'){var nh=(window.__egNm(r.in,r.out)||0)/60;if(nh>0)c+=nh*(+(e.nrate||0))}
    return c;
  }
  var wh=r.ext?r.wh:hoursOfDay(e,r,d);
  return wh/60*(rateOf(e)||0);
}
function rowsOf(e,from,to){
  var out=[],d=from,g=0;
  while(d&&to&&d<=to&&g<400){out.push(d);d=addDays(d,1);g++}
  return out.map(function(dd){
    var r=dayStatus(e,dd);
    return {date:dd,key:r.key,in:r.in,out:r.out,hours:hoursOfDay(e,r,dd),late:r.late||0,early:r.early||0,ot:r.ot||0,
            cost:costOfDay(e,r,dd),noIn:!!r.noIn,noOut:!!r.noOut,note:r.note||'',adj:r.adj};
  });
}
function tot(rows){
  var t={present:0,absent:0,hours:0,late:0,early:0,ot:0,cost:0};
  rows.forEach(function(r){
    if(r.key==='present')t.present++;
    if(r.key==='absent')t.absent++;
    t.hours+=r.hours||0;t.late+=r.late||0;t.early+=r.early||0;t.ot+=r.ot||0;t.cost+=r.cost||0;
  });
  return t;
}
function statusTxt(r){
  var s=LBL[r.key]||r.key||'';
  if(r.key==='present'&&r.adj!=null)s='حضور (معتمد)';
  return s;
}
function build(){
  css();
  var mo=document.getElementById('esOv');
  if(mo)return mo;
  mo=document.createElement('div');mo.id='esOv';mo.hidden=true;
  mo.innerHTML='<div class="esHd"><b>كشف حضور موظف</b><span class="sp"></span>'
    +'<button type="button" id="esPdf">PDF</button><button type="button" id="esPrint">ملف للطباعة</button>'
    +'<button type="button" id="esXls">تصدير Excel</button><button type="button" class="x" id="esClose">إغلاق</button></div>'
    +'<div class="esCtl">'
    +'<div class="f"><label for="esQ">بحث عن موظف</label><input id="esQ" placeholder="اسم أو كود" style="width:150px"></div>'
    +'<div class="f"><label for="esEmp">الموظف</label><select id="esEmp"></select></div>'
    +'<div class="f"><label for="esFrom">من تاريخ</label><input type="text" inputmode="numeric" id="esFrom" placeholder="15/12/2026" style="width:134px;text-align:center"></div>'
    +'<div class="f"><label for="esTo">إلى تاريخ</label><input type="text" inputmode="numeric" id="esTo" placeholder="15/12/2026" style="width:134px;text-align:center"></div>'
    +'<button type="button" class="bt" id="esMonth">الشهر الحالي</button>'
    +'<button type="button" class="bt" id="esToday">يوم واحد</button>'
    +'<button type="button" class="bt" id="esWeek">آخر ٧ أيام</button>'
    +'</div><div id="esHead"></div><div id="esSum"></div><div class="esTw"><div id="esTbl"></div></div>';
  document.body.appendChild(mo);
  document.getElementById('esClose').onclick=function(){mo.hidden=true};
  document.getElementById('esEmp').onchange=function(){ES.code=this.value;render()};
  var pull=function(){
    var f=document.getElementById('esFrom'),t=document.getElementById('esTo');
    var fv=isoOf(f?f.value:''),tv=isoOf(t?t.value:'');
    var ch=false;
    if(fv&&fv!==ES.from){ES.from=fv;ch=true}
    if(tv&&tv!==ES.to){ES.to=tv;ch=true}
    if(ch)render();
  };
  ['change','input','blur','keyup'].forEach(function(ev){mo.addEventListener(ev,function(e){
    var t=e.target;if(!t||!t.id)return;
    if(t.id==='esFrom'||t.id==='esTo')pull();
  },true)});
  setInterval(function(){try{var o=document.getElementById('esOv');if(!o||o.hidden)return;pull()}catch(e){}},600);
  document.getElementById('esQ').oninput=function(){ES.q=this.value;fillEmp()};
  document.getElementById('esMonth').onclick=function(){var t=TODAY;ES.from=t.slice(0,8)+'01';ES.to=t;syncCtl();render()};
  document.getElementById('esToday').onclick=function(){ES.from=TODAY;ES.to=TODAY;syncCtl();render()};
  document.getElementById('esWeek').onclick=function(){ES.from=addDays(TODAY,-6);ES.to=TODAY;syncCtl();render()};
  document.getElementById('esPdf').onclick=function(){var d=doc();if(d)sendPdf(d,'att-'+ES.code+'-'+ES.from+'-'+ES.to+'.pdf',false,false)};
  document.getElementById('esPrint').onclick=function(){var d=doc();if(d)saveHtml('att-'+ES.code+'-'+ES.from+'-'+ES.to+'.html',d)};
  document.getElementById('esXls').onclick=function(){csv()};
  return mo;
}
function fillEmp(){
  var sel=document.getElementById('esEmp');if(!sel)return;
  var q=String(ES.q||'').trim().toLowerCase();
  var list=emps().filter(function(e){
    if(!q)return true;
    return String(e.name||'').toLowerCase().indexOf(q)>=0||String(e.code||'').indexOf(q)>=0||String(e.job||'').indexOf(q)>=0;
  });
  if(!list.length)list=emps();
  sel.innerHTML=list.map(function(e){
    return '<option value="'+esc(String(e.code))+'">'+esc(e.name||'')+' ('+esc(String(e.code))+')'+(e.job?' · '+esc(e.job):'')+'</option>';
  }).join('');
  if(!empBy(ES.code)&&list.length)ES.code=String(list[0].code);
  sel.value=String(ES.code);
}
function isoOf(txt){
  var t=String(txt||'').trim().replace(/[\u0660-\u0669]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-1632)});
  var m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if(m)return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);
  m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t);
  if(m)return m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);
  return '';
}
function syncCtl(){
  var a=document.getElementById('esFrom'),b=document.getElementById('esTo'),s=document.getElementById('esEmp');
  if(a)a.value=dmy(ES.from);if(b)b.value=dmy(ES.to);if(s)s.value=String(ES.code);
}
function open(code){
  var mo=build();
  if(!ES.from)ES.from=TODAY.slice(0,8)+'01';
  if(!ES.to)ES.to=TODAY;
  if(code)ES.code=String(code);
  if(!ES.code){var l=emps();if(l.length)ES.code=String(l[0].code)}
  fillEmp();syncCtl();
  mo.hidden=false;
  render();
}
function render(){
  var mo=document.getElementById('esOv');if(!mo||mo.hidden)return;
  var e=empBy(ES.code);
  var head=document.getElementById('esHead'),sum=document.getElementById('esSum'),tbl=document.getElementById('esTbl');
  if(!e){head.innerHTML='<div class="sub">لا يوجد موظفون مطابقون.</div>';sum.innerHTML='';tbl.innerHTML='';return}
  if(ES.from>ES.to){var tmp=ES.from;ES.from=ES.to;ES.to=tmp;syncCtl()}
  var rows=rowsOf(e,ES.from,ES.to),daily=isDaily(e),t=tot(rows),lg=logo();
  head.innerHTML=(lg?'<img src="'+lg+'" alt="">':'')
    +'<div><div class="nm">'+esc(e.name||'')+' · كود '+esc(String(e.code))+'</div>'
    +'<div class="sub">'+esc(e.job||'—')+' · '+esc(coName())+(e.sup?' · المقاول: '+esc(e.sup):'')+(e.dept?' · '+esc(e.dept):'')+'<br>'
    +'الفترة: '+dmy(ES.from)+' — '+dmy(ES.to)+' · '+rows.length+' يوم</div></div>';
  var chips=daily
    ? [['أيام العمل',t.present],['أيام الغياب',t.absent],['إجمالي الساعات',hrs(Math.round(t.hours))],['إجمالي التكلفة',money(t.cost)+' '+curTxt()]]
    : [['أيام الحضور',t.present],['أيام الغياب',t.absent],['إجمالي الساعات',hrs(Math.round(t.hours))],['إجمالي التأخير',hrs(Math.round(t.late))],['إجمالي الإضافي',hrs(Math.round(t.ot))]];
  sum.innerHTML=chips.map(function(c){return '<div class="c"><span>'+c[0]+'</span><b>'+c[1]+'</b></div>'}).join('');
  tbl.innerHTML=tableHtml(rows,daily,t);
}
function tableHtml(rows,daily,t){
  var head=daily
    ? '<tr><th>التاريخ</th><th>اليوم</th><th>الدخول</th><th>الخروج</th><th>ساعات العمل</th><th>تكلفة اليوم</th><th>الحالة</th></tr>'
    : '<tr><th>التاريخ</th><th>اليوم</th><th>الدخول</th><th>الخروج</th><th>ساعات العمل</th><th>التأخير</th><th>الانصراف المبكر</th><th>الإضافي</th><th>الحالة</th></tr>';
  var body=rows.map(function(r){
    var cls=r.key==='absent'?'ab':((r.key==='excluded'||r.key==='weekend'||r.key==='holiday'||r.key==='future')?'ex':'');
    var cells='<td class="d">'+dmy(r.date)+'</td><td>'+wd(r.date)+'</td>'
      +'<td>'+(r.in!=null?hm2(r.in):'—')+'</td><td>'+(r.out!=null?hm2(r.out):'—')+'</td>'
      +'<td>'+(r.hours?hrs(Math.round(r.hours)):'—')+'</td>';
    if(daily)cells+='<td>'+(r.cost?money(r.cost):'—')+'</td>';
    else cells+='<td>'+(r.late?hrs(Math.round(r.late)):'—')+'</td><td>'+(r.early?hrs(Math.round(r.early)):'—')+'</td><td>'+(r.ot?hrs(Math.round(r.ot)):'—')+'</td>';
    cells+='<td>'+esc(statusTxt(r))+'</td>';
    return '<tr class="'+cls+'">'+cells+'</tr>';
  }).join('');
  var totCells='<td class="d">الإجمالي</td><td>'+rows.length+' يوم</td><td>—</td><td>—</td><td>'+hrs(Math.round(t.hours))+'</td>';
  if(daily)totCells+='<td>'+money(t.cost)+'</td>';
  else totCells+='<td>'+hrs(Math.round(t.late))+'</td><td>'+hrs(Math.round(t.early))+'</td><td>'+hrs(Math.round(t.ot))+'</td>';
  totCells+='<td>حضور '+t.present+' · غياب '+t.absent+'</td>';
  var ncol=daily?7:9;
  return '<table class="esT"><thead>'+head+'</thead><tbody>'+(body||'<tr><td colspan="'+ncol+'">لا توجد أيام في هذه الفترة.</td></tr>')
    +'<tr class="tot">'+totCells+'</tr></tbody></table>';
}
function doc(){
  var e=empBy(ES.code);if(!e)return null;
  var rows=rowsOf(e,ES.from,ES.to),daily=isDaily(e),t=tot(rows);
  var head=((e&&e.photo)?'<div style="margin-bottom:8px"><img src="'+e.photo+'" alt="" style="width:64px;height:78px;object-fit:cover;border:1px solid #cbd5e1;border-radius:6px"></div>':'<div style="margin-bottom:8px;width:64px;height:78px;border:1px dashed #b8c4d4;border-radius:6px;display:flex;align-items:center;justify-content:center;background:#f3f6fb;color:#7b8a9e;font-size:26px;font-weight:800">'+esc(String((e&&e.name)||'?').trim().charAt(0)||'?')+'</div>')+'<table><tbody>'
    +'<tr><th style="width:16%">الشركة</th><td>'+esc(coName())+'</td><th style="width:16%">المقاول</th><td>'+esc(e.sup||'—')+'</td></tr>'
    +'<tr><th>الموظف</th><td>'+esc(e.name||'')+'</td><th>الكود</th><td>'+esc(String(e.code))+'</td></tr>'
    +'<tr><th>المهنة</th><td>'+esc(e.job||'—')+'</td><th>الفترة</th><td>'+dmy(ES.from)+' — '+dmy(ES.to)+'</td></tr>'
    +'</tbody></table>';
  var thead=daily
    ? '<tr><th>التاريخ</th><th>اليوم</th><th>الدخول</th><th>الخروج</th><th>ساعات العمل</th><th>تكلفة اليوم</th><th>الحالة</th></tr>'
    : '<tr><th>التاريخ</th><th>اليوم</th><th>الدخول</th><th>الخروج</th><th>ساعات العمل</th><th>التأخير</th><th>الانصراف المبكر</th><th>الإضافي</th><th>الحالة</th></tr>';
  var body=rows.map(function(r){
    var c='<td>'+dmy(r.date)+'</td><td>'+wd(r.date)+'</td><td>'+(r.in!=null?hm2(r.in):'—')+'</td><td>'+(r.out!=null?hm2(r.out):'—')+'</td>'
      +'<td>'+(r.hours?hrs(Math.round(r.hours)):'—')+'</td>';
    if(daily)c+='<td>'+(r.cost?money(r.cost):'—')+'</td>';
    else c+='<td>'+(r.late?hrs(Math.round(r.late)):'—')+'</td><td>'+(r.early?hrs(Math.round(r.early)):'—')+'</td><td>'+(r.ot?hrs(Math.round(r.ot)):'—')+'</td>';
    c+='<td>'+esc(statusTxt(r))+'</td>';
    return '<tr>'+c+'</tr>';
  }).join('');
  var tc='<td><b>الإجمالي</b></td><td>'+rows.length+' يوم</td><td>—</td><td>—</td><td><b>'+hrs(Math.round(t.hours))+'</b></td>';
  if(daily)tc+='<td><b>'+money(t.cost)+'</b></td>';
  else tc+='<td><b>'+hrs(Math.round(t.late))+'</b></td><td><b>'+hrs(Math.round(t.early))+'</b></td><td><b>'+hrs(Math.round(t.ot))+'</b></td>';
  tc+='<td><b>حضور '+t.present+' · غياب '+t.absent+'</b></td>';
  var ncol=daily?7:9;
  var tbl='<table><thead>'+thead+'</thead><tbody>'+body+'<tr style="background:#0b2136;color:#fff">'+tc+'</tr>'
    +(rows.length?'':'<tr><td colspan="'+ncol+'">لا توجد أيام في هذه الفترة.</td></tr>')+'</tbody></table>';
  var sm=daily
    ? '<h2>ملخص الفترة</h2><table><tbody><tr><th>أيام العمل</th><td>'+t.present+'</td><th>أيام الغياب</th><td>'+t.absent+'</td><th>إجمالي الساعات</th><td>'+hrs(Math.round(t.hours))+'</td><th>إجمالي التكلفة</th><td><b>'+money(t.cost)+' '+curTxt()+'</b></td></tr></tbody></table>'
    : '<h2>ملخص الفترة</h2><table><tbody><tr><th>أيام الحضور</th><td>'+t.present+'</td><th>أيام الغياب</th><td>'+t.absent+'</td><th>إجمالي الساعات</th><td>'+hrs(Math.round(t.hours))+'</td></tr><tr><th>إجمالي التأخير</th><td>'+hrs(Math.round(t.late))+'</td><th>إجمالي الانصراف المبكر</th><td>'+hrs(Math.round(t.early))+'</td><th>إجمالي الإضافي</th><td>'+hrs(Math.round(t.ot))+'</td></tr></tbody></table>';
  var note='<p style="font-size:11px;margin-top:6px">'+(daily?'اليومية: التكلفة = اليومية + ساعات السهر × سعر الساعة. الأيام المستبعدة والعطلة الأسبوعية لا تُحسب حضوراً ولا غياباً.':'التأخير والانصراف المبكر والإضافي محسوبة على وردية الموظف مع سماحية '+((S.cfg&&S.cfg.grace)||0)+' دقيقة. العطلة الأسبوعية والإجازات الرسمية لا تُحسب غياباً.')+'</p>';
  var compact='<style>.esd table{font-size:11px;margin:4px 0 8px}.esd td,.esd th{padding:2px 5px}.esd h2{font-size:13px;margin:8px 0 3px}.esd tr{page-break-inside:avoid}.esd thead{display:table-header-group}</style>';
  var wrap=function(x){return compact+'<div class="esd">'+x+'</div>'};
  return printHtml('كشف حضور موظف — '+(e.name||''),'كود '+e.code+(e.job?' · '+e.job:'')+(e.sup?' · المقاول: '+e.sup:'')+' · '+dmy(ES.from)+' إلى '+dmy(ES.to),wrap(head+tbl+sm+note));
}
function csv(){
  var e=empBy(ES.code);if(!e){toast('اختر موظفاً أولاً');return}
  var rows=rowsOf(e,ES.from,ES.to),daily=isDaily(e),t=tot(rows);
  var lines=[];
  lines.push('الشركة,'+coName());
  lines.push('المقاول,'+(e.sup||''));
  lines.push('الموظف,'+(e.name||''));
  lines.push('الكود,'+String(e.code));
  lines.push('المهنة,'+(e.job||''));
  lines.push('الفترة,'+dmy(ES.from)+' — '+dmy(ES.to));
  lines.push('');
  lines.push(daily?'التاريخ,اليوم,الدخول,الخروج,ساعات العمل,تكلفة اليوم,الحالة':'التاريخ,اليوم,الدخول,الخروج,ساعات العمل,التأخير,الانصراف المبكر,الإضافي,الحالة');
  rows.forEach(function(r){
    var a=[dmy(r.date),wd(r.date),(r.in!=null?hm2(r.in):''),(r.out!=null?hm2(r.out):''),(r.hours?hrs(Math.round(r.hours)):'')];
    if(daily)a.push(r.cost?money(r.cost):'');
    else a.push((r.late?hrs(Math.round(r.late)):''),(r.early?hrs(Math.round(r.early)):''),(r.ot?hrs(Math.round(r.ot)):''));
    a.push(statusTxt(r));
    lines.push(a.join(','));
  });
  var ta=['الإجمالي',rows.length+' يوم','','',hrs(Math.round(t.hours))];
  if(daily)ta.push(money(t.cost));
  else ta.push(hrs(Math.round(t.late)),hrs(Math.round(t.early)),hrs(Math.round(t.ot)));
  ta.push('حضور '+t.present+' · غياب '+t.absent);
  lines.push(ta.join(','));
  lines.push('');
  lines.push(daily?('أيام العمل,'+t.present+',أيام الغياب,'+t.absent+',إجمالي الساعات,'+hrs(Math.round(t.hours))+',إجمالي التكلفة,'+money(t.cost)):('أيام الحضور,'+t.present+',أيام الغياب,'+t.absent+',إجمالي الساعات,'+hrs(Math.round(t.hours))+',إجمالي التأخير,'+hrs(Math.round(t.late))+',إجمالي الإضافي,'+hrs(Math.round(t.ot))));
  saveHtml('كشف-'+e.code+'-'+ES.from+'-'+ES.to+'.csv','\ufeff'+lines.join('\r\n'));
}
document.addEventListener('click',function(ev){
  var t=ev.target;
  if(t&&t.closest&&t.closest('#mEmpSheet')){ev.preventDefault();open();return}
});
document.addEventListener('keydown',function(ev){
  if(ev.key!=='Escape')return;var mo=document.getElementById('esOv');if(mo&&!mo.hidden)mo.hidden=true;
});
try{if(!(typeof EGM!=='undefined'&&EGM)){var _esb=document.getElementById('mEmpSheet');if(_esb)_esb.style.display='none'}}catch(e){}
window.__esOpen=open;window.__esDoc=function(){return doc()};
})();

/* ===== تقرير الانتظام: التأخير والغياب المتكرر (قراءة فقط) ===== */
function pctOpts(){
  try{
    const dm=$('#pctDept'), pj=$('#pctProj');
    if(dm&&!dm.dataset.k){const ds=Array.from(new Set(S.emps.map(e=>profOf(e)).filter(Boolean))).sort();
      dm.innerHTML='<option value="">كل الأقسام</option>'+ds.map(d=>'<option>'+esc(d)+'</option>').join('');dm.dataset.k='1'}
    if(pj&&!pj.dataset.k){const ps=Array.from(new Set(S.emps.map(e=>pjOf(e)).filter(Boolean))).sort();
      pj.innerHTML='<option value="">كل المشاريع</option>'+ps.map(d=>'<option>'+esc(d)+'</option>').join('');pj.dataset.k='1'}
    const mm=$('#pctMonth'); if(mm&&!mm.value) mm.value=String(TODAY).slice(0,7);
  }catch(e){}
}
function renderPunct(){
  const box=$('#pctBody'); if(!box) return;
  pctOpts();
  const m=(($('#pctMonth')||{}).value||String(TODAY).slice(0,7)).slice(0,7);
  const dep=(($('#pctDept')||{}).value||''), pjv=(($('#pctProj')||{}).value||''), kind=(($('#pctKind')||{}).value||'staff');
  const filt=e=>((kind==='all')||((kind==='ext')===(e.kind==='ext')))&&(!dep||profOf(e)===dep)&&(!pjv||pjOf(e)===pjv);
  let st=[];
  try{st=monthStats(m,filt,null,true)||[]}catch(e){console.error(e);box.innerHTML='<div class="empty">تعذر حساب التقرير.</div>';return}
  st=st.filter(t=>t&&(t.present||t.absent||t.lateN));
  st.sort((a,b)=>(b.lateN-a.lateN)||(b.lateM-a.lateM)||(b.absent-a.absent));
  const sum=k=>st.reduce((a,t)=>a+(t[k]||0),0);
  const rec=st.filter(t=>t.lateN>=3).length;
  const kp=(l,v,sub)=>'<div class="kpi" style="border-inline-start:4px solid #0c6fb4"><small>'+l+'</small><b>'+v+'</b>'+(sub?'<span class="muted" style="font-size:12px">'+sub+'</span>':'')+'</div>';
  const kb=$('#pctKpi');
  if(kb)kb.innerHTML='<div class="kpis">'+kp('عدد العاملين',st.length,'')+kp('مرات التأخير',sum('lateN'),'مرة')+kp('دقائق التأخير',sum('lateM'),'دقيقة')+kp('متأخرون ٣ مرات أو أكثر',rec,'يحتاجون متابعة')+kp('أيام الغياب',sum('absent'),'يوم')+'</div>';
  if(!st.length){box.innerHTML='<div class="empty">لا توجد بيانات لهذه الفترة.</div>';return}
  const days=monthDays(m);
  const rows=st.map((t,i)=>{
    let dl='—';
    if(t.lateN){const ds=[];days.forEach(d=>{let r=null;try{r=dayStatus(t.emp,d)}catch(e){}if(r&&r.late>0)ds.push('+'+r.late+'د يوم '+d.slice(8))});dl=ds.join(' · ')}
    return '<tr><td>'+(i+1)+'</td><td>'+esc(t.emp.name)+' <small class="muted">'+esc(t.emp.code)+'</small></td><td>'+esc(profOf(t.emp)||'—')+'</td><td>'+esc(pjOf(t.emp)||'—')+'</td><td>'+t.present+'</td><td'+(t.absent?' class="warn"':'')+'>'+t.absent+'</td><td><b>'+t.lateN+'</b></td><td>'+t.lateM+'</td><td>'+(t.lateN?Math.round(t.lateM/t.lateN):'—')+'</td><td style="font-size:12px">'+dl+'</td><td>'+(t.lateN>=3?'<span class="pill" style="--c:#d62b34">متكرر</span>':'')+'</td></tr>';
  }).join('');
  box.innerHTML='<div class="tablebox"><table><thead><tr><th>م</th><th>الموظف</th><th>القسم</th><th>المشروع</th><th>حضور</th><th>غياب</th><th>مرات التأخير</th><th>دقائق التأخير</th><th>متوسط/مرة</th><th>أيام التأخير</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

/* ===== كشف الإضافي الشهري: بلوك الاعتماد + طباعة كشف الاعتماد ===== */
function stOtApproveHtml(){
  try{
    var M=stOtModel();
    var man=M.rows.reduce(function(a,r){return a+otManGet(M,r.e.code)*60},0);
    var amt=M.rows.reduce(function(a,r){return a+Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))},0);
    var d=new Date();function p2(n){return ('0'+n).slice(-2)}
    var dt=p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear();
    return '<div class="card" style="margin:10px 0;border-inline-start:4px solid #0c6fb4">'
      +'<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">'
      +'<div><div style="font-weight:800;font-size:15px">كشف الإضافي الشهري — جاهز للاعتماد</div>'
      +'<div class="muted" style="font-size:12.5px;margin-top:3px">'+esc((M.mode==='r'?'الفترة: ':'الدورة: ')+M.label)+' · تاريخ الإصدار '+dt+' · لم يُعتمد بعد</div></div>'
      +'<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px">'
      +'<div><span class="muted">المعينون:</span> <b>'+M.rows.length+'</b></div>'
      +'<div><span class="muted">إجمالي الساعات:</span> <b>'+hrs(M.tot+man)+'</b></div>'
      +'<div><span class="muted">الإجمالي:</span> <b>'+money(amt)+' '+CURLBL+'</b></div>'
      +'</div></div>'
      +'<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;font-size:12.5px;color:#3b4a5a">'
      +'<div>أعدّه: .......................</div><div>راجعه: .......................</div><div>اعتمده: .......................</div><div>التاريخ: ....../....../..........</div>'
      +'</div>'
      +'<div class="muted" style="font-size:12px;margin-top:8px">مصدر الأرقام: بصمات الماكينة (الإضافي بعد نهاية الوردية، أو كامل اليوم في يوم الراحة) + الساعات اليدوية المعتمدة، بسعر الساعة المسجل لكل موظف. الحساب للقراءة فقط ولا يغيّر أي بيانات.</div>'
      +'</div>';
  }catch(e){return ''}
}
function stOtPrintApproval(){
  var M=stOtModel();
  var man=M.rows.reduce(function(a,r){return a+otManGet(M,r.e.code)*60},0);
  var amt=M.rows.reduce(function(a,r){return a+Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e))},0);
  var d=new Date();function p2(n){return ('0'+n).slice(-2)}
  var dt=p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes());
  var rowsHtml=M.rows.map(function(r,i){
    return '<tr><td>'+(i+1)+'</td><td>'+esc(r.e.code)+'</td><td style="text-align:right">'+esc(r.e.name)+'</td><td>'+esc(String((r.e.dept||r.e.sector)||'').trim()||'—')+'</td><td>'+(r.pres!=null?r.pres:'')+'</td><td>'+hrs(r.m)+'</td><td>'+(otManGet(M,r.e.code)||'')+'</td><td><b>'+hrs(r.m+otManGet(M,r.e.code)*60)+'</b></td><td>'+money(Math.round(((r.m+otManGet(M,r.e.code)*60)/60)*stRate(r.e)))+'</td></tr>';
  }).join('');
  var html='<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>كشف الإضافي — اعتماد</title>'
   +'<style>body{font-family:Arial,Helvetica,sans-serif;padding:22px;color:#0f1c2b}h1{font-size:19px;margin:0 0 4px}h2{font-size:13px;font-weight:600;color:#4a5b6d;margin:0 0 14px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #c9d3de;padding:5px 6px;text-align:center}th{background:#043E6D;color:#fff}td:nth-child(3){text-align:right}tfoot td{background:#eef3f8;font-weight:700}.sum{display:flex;gap:22px;margin:12px 0;font-size:13px}.ap{margin-top:16px;border:1px solid #c9d3de;border-radius:8px;padding:12px 14px;font-size:13px}.ap .ln{display:flex;gap:26px;flex-wrap:wrap;margin-top:10px}.muted{color:#6b7b8c;font-size:11.5px}@media print{@page{size:A4;margin:12mm}}</style></head><body>'
   +'<h1>كشف الإضافي الشهري — المعينون</h1><h2>'+esc((M.mode==='r'?'الفترة: ':'الدورة: ')+M.label)+' · طُبع في '+dt+'</h2>'
   +'<div class="sum"><div>عدد المعينين: <b>'+M.rows.length+'</b></div><div>إجمالي ساعات الإضافي: <b>'+hrs(M.tot)+'</b></div><div>ساعات يدوية: <b>'+hrs(man)+'</b></div><div>الإجمالي: <b>'+hrs(M.tot+man)+'</b></div><div>القيمة: <b>'+money(amt)+' '+CURLBL+'</b></div></div>'
   +'<table><thead><tr><th>م</th><th>الكود</th><th>الموظف</th><th>الإدارة</th><th>أيام الحضور</th><th>ساعات الإضافي</th><th>ساعات يدوية</th><th>الإجمالي</th><th>القيمة</th></tr></thead><tbody>'+rowsHtml+'</tbody>'
   +'<tfoot><tr><td colspan="5">الإجمالي ('+M.rows.length+' معين)</td><td>'+hrs(M.tot)+'</td><td>'+hrs(man)+'</td><td>'+hrs(M.tot+man)+'</td><td>'+money(amt)+'</td></tr></tfoot></table>'
   +'<div class="ap"><div style="font-weight:700">اعتماد الكشف</div><div class="ln"><div>أعدّه: ..........................</div><div>راجعه: ..........................</div><div>اعتمده: ..........................</div><div>التاريخ: ....../....../..........</div></div>'
   +'<div class="muted" style="margin-top:10px">مصدر الأرقام: بصمات الماكينة (الإضافي بعد نهاية الوردية، أو كامل اليوم في يوم الراحة) + الساعات اليدوية المعتمدة، بسعر الساعة المسجل لكل موظف.</div></div>'
   +'</body></html>';
  var w=window.open('','_blank');
  if(!w){alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة للتطبيق.');return}
  w.document.open();w.document.write(html);w.document.close();
  setTimeout(function(){try{w.focus();w.print()}catch(e){}},350);
}

/* ===== v2694: تقرير الانتهاءات (إقامة / رخصة عمل / جواز) — قراءة فقط ===== */
const EXP_TAB_F=[['iqx','إقامة'],['pmx','رخصة عمل'],['passportEx','جواز']];
function expTabPool(){
  const kind=(($('#expKind')||{}).value||'staff'), dep=(($('#expDept')||{}).value||'');
  let base=(kind==='all')?S.emps.filter(function(e){return e.active!==false}):activeEmps();
  return base.filter(function(e){return !dep||profOf(e)===dep});
}
function expTabRows(rg){
  const ty=(($('#expType')||{}).value||'');
  const out=[];
  expTabPool().forEach(function(e){
    EXP_TAB_F.forEach(function(f){
      if(ty&&ty!==f[0])return;
      if((f[0]==='iqx'||f[0]==='pmx')&&isSau(e))return;
      const v=String(e[f[0]]||'').slice(0,10);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return;
      let left; try{left=daysBetween(TODAY,v)}catch(x){return}
      if(rg==='30'&&left>30)return;
      if(rg==='exp'&&left>=0)return;
      if(rg==='90'&&left>90)return;
      out.push({e:e,f:f[0],lab:f[1],date:v,left:left});
    });
  });
  out.sort(function(x,y){return x.date<y.date?-1:(x.date>y.date?1:String(x.e.code).localeCompare(String(y.e.code),'en'))});
  return out;
}
function renderExpTab(){
  const box=$('#expBody'); if(!box) return;
  ['#expType','#expRange','#expKind','#expDept'].forEach(function(sel){var el=$(sel);if(el&&!el.dataset.expW){el.dataset.expW='1';el.addEventListener('change',function(){try{renderExpTab()}catch(e){console.error(e)}})}});
  try{const dm=$('#expDept');
    if(dm&&!dm.dataset.k){const ds=Array.from(new Set(S.emps.map(function(e){return profOf(e)}).filter(Boolean))).sort();
      dm.innerHTML='<option value="">كل الأقسام</option>'+ds.map(function(d){return '<option>'+esc(d)+'</option>'}).join('');dm.dataset.k='1'}
  }catch(e){}
  try{const td=$('#expToday'); if(td) td.textContent=dmy(TODAY)}catch(e){}
  const rg=(($('#expRange')||{}).value||'30');
  let all=[]; try{all=expTabRows('all')}catch(e){console.error(e)}
  let rows=[]; try{rows=expTabRows(rg)}catch(e){console.error(e)}
  const nexp=all.filter(function(r){return r.left<0}).length,
        n30=all.filter(function(r){return r.left>=0&&r.left<=30}).length,
        n90=all.filter(function(r){return r.left>=0&&r.left<=90}).length;
  const nEmp=new Set(all.map(function(r){return String(r.e.code)})).size;
  const kp=function(l,v,sub){return '<div class="kpi" style="border-inline-start:4px solid #0c6fb4"><small>'+l+'</small><b>'+v+'</b>'+(sub?'<span class="muted" style="font-size:12px;display:block;margin-top:2px">'+sub+'</span>':'')+'</div>'};
  const kb=$('#expKpi');
  if(kb)kb.innerHTML='<div class="kpis">'+kp('منتهي',nexp,'تاريخ فات')+kp('داخل ٣٠ يوم',n30,'يحتاج تجديد')+kp('داخل ٩٠ يوم',n90,'خطة تجديد')+kp('إجمالي التواريخ المسجلة',all.length,'لـ '+nEmp+' معين')+'</div>';
  if(!rows.length){box.innerHTML='<div class="empty">لا توجد تواريخ انتهاء في النطاق المحدد.</div>';return}
  const pill=function(t,c){return '<span class="pill" style="--c:'+c+'">'+t+'</span>'};
  const body=rows.map(function(r,i){
    const st=r.left<0?pill('منتهي','#d62b34'):(r.left<=30?pill('≤ ٣٠ يوم','#c47b00'):(r.left<=90?pill('≤ ٩٠ يوم','#0c6fb4'):pill('ساري','#1f8a4c')));
    const rem=r.left<0?('<b style="color:#d62b34">متأخر '+Math.abs(r.left)+' يوم</b>'):('<b>'+r.left+' يوم</b>');
    return '<tr><td>'+(i+1)+'</td><td>'+esc(r.e.name)+' <small class="muted">'+esc(r.e.code)+' · '+esc(r.e.nat||'—')+'</small></td><td>'+esc(profOf(r.e)||'—')+'</td><td>'+esc(r.lab)+'</td><td dir="ltr">'+esc(r.date)+'</td><td>'+rem+'</td><td>'+st+'</td></tr>';
  }).join('');
  box.innerHTML='<div class="tablebox"><table><thead><tr><th>م</th><th>الموظف</th><th>القسم</th><th>النوع</th><th>تاريخ الانتهاء</th><th>المتبقي</th><th>الحالة</th></tr></thead><tbody>'+body+'</tbody></table></div>';
}

/* v2697: إتاحة setTab لأزرار شاشة الموظفين */
try{window.setTab=setTab}catch(e){}
})();
