/* empWizardKsa */
/* ===== السعودية: إدخال الموظف على ٣ خطوات + قوايم منسدلة من البيانات ===== */
(function(){
'use strict';
function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'||document.documentElement.classList.contains('egd')}catch(e){return false}}
function start(){
if(isEg())return;
var form=document.querySelector('#p-emps .eform');
if(!form||form.getAttribute('data-wz'))return;
form.setAttribute('data-wz','1');
function id(x){return document.getElementById(x)}
function txt(n){return String(n==null?'':n).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function secOf(node){var p=node;while(p&&p!==form){if(p.classList&&p.classList.contains('esec'))return p;p=p.parentNode}return null}

/* خلية الفورم تاخد عرض الكارت كامل (زي المعاينة) */
try{var g2=form.closest('.grid2');if(g2)g2.style.gridTemplateColumns='1fr'}catch(e){}

var kindSec=form.querySelector('.esec.ekind');
var secBase=secOf(id('eBaseGrid')),secWork=secOf(id('eWorkGrid'));
var secDawam=id('eDawamSec'),secAppt=id('eApptSec'),secDates=id('eDatesSec'),secDocs=id('empDocsSec');
var secContact=secOf(id('eMail'));
var fCType=id('eCTypeF'),fRc=id('eRcF'),fPay=id('ePayF'),fHire=id('eHireF'),fScx=id('eScx'),fProjDate=id('eProjDate');

/* ---- شريط الخطوات ---- */
var bar=document.createElement('div');bar.className='wzBar';
bar.innerHTML='<div class="wzS on" data-s="1"><span class="n">\u0661</span><span class="t">البيانات الأساسية</span></div>'
 +'<div class="wzL"></div>'
 +'<div class="wzS" data-s="2"><span class="n">\u0662</span><span class="t">الوظيفة والراتب</span></div>'
 +'<div class="wzL"></div>'
 +'<div class="wzS" data-s="3"><span class="n">\u0663</span><span class="t">الأوراق والتواريخ</span></div>';
form.insertBefore(bar,kindSec||form.firstChild);

/* ---- حاويات الخطوات ---- */
function mkStep(n){var d=document.createElement('div');d.className='wzStep';d.setAttribute('data-wz-step',String(n));if(n!==1)d.hidden=true;return d}
var st1=mkStep(1),st2=mkStep(2),st3=mkStep(3);
bar.parentNode.insertBefore(st1,bar.nextSibling);
st1.parentNode.insertBefore(st2,st1.nextSibling);
st2.parentNode.insertBefore(st3,st2.nextSibling);

function mv(el,to){if(el&&to)to.appendChild(el)}
/* خطوة ١ */
mv(kindSec,st1);mv(secBase,st1);
/* خطوة ٢ */
mv(secWork,st2);mv(secAppt,st2);
/* خطوة ٣ */
mv(secDates,st3);mv(secDocs,st3);

/* نوع العقد يروح مع الوظيفة (خطوة ٢) */
try{if(fCType&&secAppt){var apGrid=secAppt.querySelector('.egrid');if(apGrid){apGrid.insertBefore(fCType,apGrid.firstChild||null);fCType.style.order='0'}}}catch(e){}

/* دمج النوع مع نظام الحساب، ونوع العقد مع جهة التعيين */
try{if(fPay)fPay.style.setProperty('display','none','important')}catch(e){}
try{if(fRc)fRc.style.setProperty('display','none','important')}catch(e){}
var eK=id('eKind'),ePay=id('ePay'),eCT=id('eCType'),eRC=id('eRc');
function modeNow(){var p=ePay?ePay.value:'';var k=eK?eK.value:'';if(p==='monthly')return 'staff';if(p==='daily'||k==='ext')return 'daily';return 'staff'}
function syncPay(){if(!eK||!ePay)return;ePay.value=(eK.value==='ext')?'daily':'monthly'}
function syncRC(){if(eCT&&eRC)eRC.value=eCT.value||''}
if(eK)eK.addEventListener('change',function(){syncPay();paint()});
if(eCT)eCT.addEventListener('change',syncRC);
document.addEventListener('click',function(ev){
  var b=ev.target&&ev.target.closest?ev.target.closest('#eSave'):null;
  if(!b)return;
  var adding=(id('eFormTitle')||{}).textContent||'';
  if(adding.indexOf('إضافة')>=0){syncPay();syncRC()}
},true);

/* ---- حقول إضافية ---- */
var ext=document.createElement('details');ext.className='wzExtra';ext.id='wzExtra';
ext.innerHTML='<summary>حقول إضافية (اختياري)</summary>';
var extBody=document.createElement('div');extBody.className='wzExtraBody';ext.appendChild(extBody);
st3.parentNode.insertBefore(ext,st3.nextSibling);
mv(secDawam,extBody);mv(secContact,extBody);
/* كارنيه المهندسين + تاريخ النقل من قسم المستندات */
try{
  var datesGrid=secDates?secDates.querySelector('.egrid'):null;
  if(datesGrid&&fScx&&fScx.closest('.field'))datesGrid.removeChild(fScx.closest('.field'));
  if(datesGrid&&fProjDate&&fProjDate.closest('.field'))datesGrid.removeChild(fProjDate.closest('.field'));
  var eg=document.createElement('div');eg.className='egrid';
  if(fScx&&fScx.closest('.field')){/* already detached */ }
  extBody.appendChild(eg);
  if(fScx){var w=fScx.closest?fScx.closest('.field'):null;if(w)eg.appendChild(w)}
  if(fProjDate){var w2=fProjDate.closest?fProjDate.closest('.field'):null;if(w2)eg.appendChild(w2)}
}catch(e){}

/* ---- أزرار التنقل ---- */
var saveRow=id('eSave')?id('eSave').closest('.row'):null;
var foot=document.createElement('div');foot.className='wzFoot';
var bPrev=document.createElement('button');bPrev.type='button';bPrev.className='btn';bPrev.id='wzPrev';bPrev.textContent='رجوع';
var bNext=document.createElement('button');bNext.type='button';bNext.className='btn primary';bNext.id='wzNext';bNext.textContent='التالي';
var cnt=document.createElement('span');cnt.className='wzCnt';cnt.id='wzCnt';
foot.appendChild(bPrev);foot.appendChild(bNext);foot.appendChild(cnt);
if(saveRow){saveRow.classList.add('wzSaveRow');saveRow.parentNode.insertBefore(foot,saveRow)}
else{form.appendChild(foot)}

var NOTES={1:'اسم الموظف وكوده وجنسيته — والباقي في الخطوتين التاليتين.',
           2:'الوظيفة والقطاع والإدارة وجهة التعيين — أو المشروع والمقاول وسعر الساعة لليومية.',
           3:'أرقام الإقامة وتواريخ الانتهاء. أي خانة غير متاحة اتركها فارغة.'};
var hint=document.createElement('p');hint.className='wzHint';hint.id='wzHint';
bar.parentNode.insertBefore(hint,st1);

var cur=1;
function paint(){
  [].forEach.call(form.querySelectorAll('[data-wz-step]'),function(d){d.hidden=(+d.getAttribute('data-wz-step')!==cur)});
  [].forEach.call(bar.querySelectorAll('.wzS'),function(s){var v=+s.getAttribute('data-s');s.className='wzS'+(v===cur?' on':(v<cur?' done':''))});
  [].forEach.call(bar.querySelectorAll('.wzL'),function(l,i){l.className='wzL'+(i<cur-1?' done':'')});
  bPrev.style.visibility=(cur===1)?'hidden':'visible';
  bNext.hidden=(cur===3);
  if(saveRow)saveRow.hidden=(cur!==3);
  cnt.textContent='خطوة '+['\u0661','\u0662','\u0663'][cur-1]+' من 3';
  hint.textContent=NOTES[cur]||'';
}
function go(n){if(n<1||n>3)return;cur=n;paint();try{if(window.innerWidth<900){var c=form.closest('.card');if(c&&c.scrollIntoView)c.scrollIntoView({block:'start'})}}catch(e){}}
function badField(w,inp){try{w.classList.add('miss')}catch(e){}try{inp.focus()}catch(e){}}
function checkStep(n){
  var step=form.querySelector('[data-wz-step="'+n+'"]');if(!step)return true;
  var m=modeNow(),bad=null;
  [].forEach.call(step.querySelectorAll('.field[data-req]'),function(w){
    if(bad)return;
    if(w.offsetParent===null)return;
    var need=String(w.getAttribute('data-req')||'').split(/\s+/);
    if(need.indexOf(m)<0)return;
    var inp=w.querySelector('input,select');if(!inp)return;
    if(inp.id==='eCode'&&m==='daily')return;
    if(!String(inp.value||'').trim())bad={w:w,inp:inp,name:(w.querySelector('label')||{}).textContent||''};
  });
  if(!bad)return true;
  badField(bad.w,bad.inp);
  try{toast('لازم تكمّل: '+String(bad.name).replace(/\*/g,'').trim())}catch(e){}
  return false;
}
bNext.addEventListener('click',function(){if(cur<3&&checkStep(cur))go(cur+1)});
bPrev.addEventListener('click',function(){if(cur>1)go(cur-1)});
form.addEventListener('input',function(ev){try{var w=ev.target.closest?ev.target.closest('.field'):null;if(w)w.classList.remove('miss')}catch(e){}});
form.addEventListener('change',function(ev){try{var w=ev.target.closest?ev.target.closest('.field'):null;if(w)w.classList.remove('miss')}catch(e){}});

/* بعد الحفظ: رجوع لأول خطوة */
document.addEventListener('click',function(ev){
  var b=ev.target&&ev.target.closest?ev.target.closest('#eSave'):null;if(!b)return;
  setTimeout(function(){
    var t=(id('eFormTitle')||{}).textContent||'';
    if(t.indexOf('إضافة')>=0){try{ext.open=false}catch(e){};go(1)}
  },900);
},true);
/* عند فتح تعديل: نبدأ من الخطوة ١ */
document.addEventListener('click',function(ev){
  var b=ev.target&&ev.target.closest?ev.target.closest('[data-edit]'):null;if(!b)return;
  setTimeout(function(){try{ext.open=false}catch(e){};go(1)},250);
},true);

/* ---- قوايم منسدلة من البيانات ---- */
function empsMap(){try{return (window.__ik&&window.__ik.ST&&window.__ik.ST.c&&window.__ik.ST.c.employees)||{}}catch(e){return {}}}
function distinct(field){
  var o={},e=empsMap();
  Object.keys(e).forEach(function(k){
    var v=e[k]&&e[k][field];
    if(v!=null&&String(v).trim()!=='')o[String(v).trim()]=1;
  });
  return Object.keys(o).sort(function(a,b){return a.localeCompare(b)});
}
function combo(inpId,field,label){
  var inp=id(inpId);if(!inp)return;
  var w=inp.closest('.field');if(!w)return;
  w.classList.add('wzCombo');
  var list=document.createElement('div');list.className='wzList';w.appendChild(list);
  function draw(all){
    var vals=distinct(field);
    var q=all?'':String(inp.value||'').trim().toLowerCase();
    var shown=vals.filter(function(v){return !q||v.toLowerCase().indexOf(q)>=0});
    var h='<div class="cap">'+label+' ('+vals.length+')</div>';
    h+=shown.map(function(v){return '<button type="button" data-v="'+txt(v)+'">'+txt(v)+'</button>'}).join('');
    var curV=String(inp.value||'').trim();
    if(curV&&vals.indexOf(curV)<0)h+='<button type="button" class="new" data-v="'+txt(curV)+'">\uFF0B إضافة «'+txt(curV)+'» كقيمة جديدة</button>';
    if(!vals.length)h+='<div class="cap">مفيش قيم مسجلة لسه — اكتب اللي تحتاجه</div>';
    list.innerHTML=h;list.classList.add('open');
    [].forEach.call(list.querySelectorAll('button'),function(b){
      b.addEventListener('mousedown',function(ev){ev.preventDefault()});
      b.addEventListener('click',function(){
        inp.value=b.getAttribute('data-v');list.classList.remove('open');
        try{inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}
      });
    });
  }
  inp.setAttribute('autocomplete','off');
  inp.addEventListener('focus',function(){draw(true)});
  inp.addEventListener('input',function(){draw(false)});
  inp.addEventListener('blur',function(){setTimeout(function(){list.classList.remove('open')},160)});
  inp.addEventListener('keydown',function(ev){if(ev.key==='Escape')list.classList.remove('open')});
}
combo('eSector','sector','من بيانات السعودية');
combo('eDept','dept','من بيانات السعودية');
combo('ePos','pos','من بيانات السعودية');
combo('eSup','sup','المقاولين المسجلين');

/* المشروع: نكمّل خيارات القايمة من المشاريع الموجودة في بيانات الموظفين */
function fillProj(){
  var sel=id('eProj');if(!sel)return;
  var have={};[].forEach.call(sel.options,function(o){have[String(o.value).trim()]=1});
  var add=distinct('proj').filter(function(v){return !have[v]});
  if(!add.length)return;
  add.forEach(function(v){var o=document.createElement('option');o.value=v;o.textContent=v;sel.appendChild(o)});
}
try{fillProj();setTimeout(fillProj,1500)}catch(e){}

paint();
try{setInterval(function(){if(form.getAttribute('data-wz'))paint()},2500)}catch(e){}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

/* ctlSaLateJs */
(function(){
  var CACHE=null,LAST=0,ST=null,SIG='',STRIP=null;
  var TABS=[
    {k:'entry',  lbl:'تسجيل حضور موقع', ic:'i-entry.png'},
    {k:'appr',   lbl:'اعتماد الحضور',    ic:'i-approval.png'},
    {k:'assign', lbl:'توزيع العمال',     ic:'i-assign.png'},
    {k:'sites',  lbl:'قائمة المواقع',    ic:'i-sites.png'}
  ];
  var SCREENS=['saEntry','saAppr','saAssign','saSites','saSent','saPick'];
  function pad(n){return String(n).length<2?'0'+n:''+n}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function isAdmin(){try{return !!(window.IK&&IK.role&&IK.role()==='admin')}catch(e){return false}}
  function co(){try{return localStorage.getItem('icon_co')||'sa'}catch(e){return 'sa'}}
  function load(){
    if(CACHE&&Date.now()-LAST<60000)return Promise.resolve(CACHE);
    return window.claude.use('db').then(function(db){
      return Promise.all([db.collection('employees').get(),db.collection('hadj').get(),db.doc('settings/supatt').get()]).then(function(a){
        var docs=function(r){return (r&&r.docs?r.docs:[]).map(function(d){return d.data()})};
        var cfgd=a[2];
        CACHE={emps:docs(a[0]),hadj:docs(a[1]),cfg:(cfgd&&cfgd.exists&&cfgd.data)?cfgd.data():{}};
        LAST=Date.now();return CACHE;
      });
    });
  }
  function calc(d){
    var cfg=d.cfg||{},due=cfg.due||{},now=new Date();
    var hm=hmNow();
    var day=coDay();
    var counts={};(d.emps||[]).forEach(function(e){if(e.active===false)return;var p=String(e.proj||'').trim();if(p)counts[p]=(counts[p]||0)+1});
    var done={};(d.hadj||[]).forEach(function(h){if(h&&h.src==='sup'&&String(h.date)===day)done[String(h.site||'')]=1});
    var late=[];
    if(cfg.on!==false)Object.keys(due).forEach(function(s){
      var t=String(due[s]||'');if(!t)return;if(done[s])return;if(hm<t)return;
      late.push({site:s,due:t,n:counts[s]||0});
    });
    var sites=Object.keys(counts).sort(function(a,b){return counts[b]-counts[a]}).map(function(k){return {name:k,n:counts[k]}});
    return {day:day,hm:hm,late:late,dueN:Object.keys(due).length,subN:Object.keys(done).length,sites:sites};
  }
  /* ---------- styles ---------- */
  function style(){
    if(document.getElementById('saTabsCss'))return;
    var s=document.createElement('style');s.id='saTabsCss';
    s.textContent=''
      +'#saTabs{position:fixed;top:0;right:0;left:0;z-index:8960;background:#0b2136;color:#fff;display:flex;gap:4px;align-items:center;padding:6px 8px;direction:rtl;box-shadow:0 2px 10px rgba(11,33,54,.28);font-family:"Noto Sans Arabic",Tahoma,sans-serif}'
      +'#saTabs .saTab{display:flex;flex-direction:column;align-items:center;gap:2px;background:transparent;border:0;color:#c9d6e6;font:inherit;font-size:11.5px;line-height:1.15;padding:4px 9px;border-radius:10px;cursor:pointer}'
      +'#saTabs .saTab img{width:26px;height:26px;border-radius:7px;display:block}'
      +'#saTabs .saTab.on{background:rgba(255,255,255,.15);color:#fff}'
      +'#saTabs #saTabsX{margin-inline-start:auto;background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:9px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer}'
      +'body.saTabsOn .dvOv{padding-top:68px}'
      +'body.saTabsOn .dvOv .saHd{top:68px!important}';
    document.head.appendChild(s);
  }
  function strip(){
    if(STRIP&&STRIP.parentNode)return STRIP;
    style();
    var d=document.createElement('div');d.id='saTabs';
    d.innerHTML=TABS.map(function(t){
      return '<button type="button" class="saTab" data-t="'+t.k+'"><img src="'+t.ic+'" alt=""><span>'+t.lbl+'</span></button>';
    }).join('')+'<button type="button" id="saTabsX">إغلاق</button>';
    document.body.appendChild(d);
    d.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('.saTab'):null;
      if(b){open(b.getAttribute('data-t'));return}
      if(e.target.id==='saTabsX'){closeAll()}
    });
    STRIP=d;
    return d;
  }
  function hideScreens(){
    SCREENS.forEach(function(id){var el=document.getElementById(id);if(el)el.hidden=true});
  }
  function showStrip(on){
    var d=strip();
    d.style.display=on?'flex':'none';
    if(on)document.body.classList.add('saTabsOn');else document.body.classList.remove('saTabsOn');
  }
  function mark(k){
    var d=strip();
    [].forEach.call(d.querySelectorAll('.saTab'),function(b){b.classList.toggle('on',b.getAttribute('data-t')===k)});
  }
  function closeAll(){hideScreens();showStrip(false)}
  function open(k){
    if(!isAdmin())return;
    showStrip(true);mark(k);
    load().then(function(d){
      var st=calc(d);
      if(k==='appr'){hideScreens();if(window.__saOpenAppr)window.__saOpenAppr();return}
      if(k==='assign'){hideScreens();if(window.__saOpenAssign)window.__saOpenAssign();return}
      if(k==='sites'){hideScreens();if(window.__saOpenSites)window.__saOpenSites();return}
      if(k==='entry'){
        hideScreens();
        var pick=document.getElementById('saPick');
        if(!pick){pick=document.createElement('div');pick.id='saPick';pick.style.cssText='position:fixed;inset:0;z-index:9600;background:#f4f7fb;overflow:auto;direction:rtl;display:none';document.body.appendChild(pick)}
        var _dv=document.getElementById('dvDevices');if(_dv)_dv.hidden=true;
        if(!st.sites.length){pick.innerHTML='<div class="saHd"><b>اختر الموقع</b></div><div class="saEmpty">لا توجد مواقع مسجلة.</div>';pick.style.display='block';return}
        if(window.__saSitePicker)window.__saSitePicker(pick,st.sites,function(){pick.style.display='none';showStrip(false)});
        else pick.innerHTML='<div class="saHd"><b>اختر الموقع</b></div><div class="saEmpty">الشاشة غير متاحة.</div>';
        pick.style.display='block';
      }
    }).catch(function(){});
  }
  /* ---------- dashboard card ---------- */
  function build(st){
    var box=document.createElement('div');
    box.id='ctlSaBar';
    box.style.cssText='margin:0 0 12px';
    var go='<button type="button" data-satab="entry" style="border:1px solid #d7e0ea;background:#fff;color:#334c63;border-radius:10px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer">حضور المواقع</button>';
    var appr='<button type="button" data-satab="appr" style="border:1px solid #f0c9c9;background:#fff;color:#7a1f1f;border-radius:10px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer">اعتماد الحضور</button>';
    if(!st.late.length){
      box.innerHTML='<div style="display:flex;justify-content:flex-start">'+go+'</div>';
    }else{
      var rows=st.late.map(function(x){
        return '<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px dashed #f0c9c9">'
          +'<b style="flex:1;color:#7a1f1f">'+esc(x.site)+'</b>'
          +'<span style="color:#8a4b4b;font-size:13px">موعد التسليم '+esc(x.due)+'</span>'
          +'<span style="background:#fff;border:1px solid #f0c9c9;border-radius:999px;padding:2px 10px;font-size:12.5px;color:#7a1f1f">عمال '+x.n+'</span>'
          +'</div>';
      }).join('');
      box.innerHTML='<div class="card" style="border:1px solid #f2c2c2;background:#fff7f7;border-radius:14px;padding:12px 14px">'
        +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">'
        +'<h3 style="margin:0;font-size:15.5px;color:#991b1b">مواقع لم يسلّم مشرفها اليوم ('+st.late.length+')</h3>'
        +'<span style="background:#991b1b;color:#fff;border-radius:999px;padding:2px 10px;font-size:12px">متأخر</span>'
        +'<span style="flex:1"></span>'+appr+'</div>'
        +'<div style="font-size:12.5px;color:#8a4b4b;margin-bottom:2px">'+esc(st.day)+'</div>'+rows
        +'</div>';
    }
    [].forEach.call(box.querySelectorAll('[data-satab]'),function(b){
      b.onclick=function(){open(b.getAttribute('data-satab'))};
    });
    return box;
  }
  function put(st){
    var host=document.getElementById('p-ctl');
    if(!host)return false;
    var old=document.getElementById('ctlSaBar');
    var box=build(st);
    var bar=host.querySelector('.dashbar');
    if(bar&&bar.parentNode===host)host.insertBefore(box,bar);
    else if(host.firstChild)host.insertBefore(box,host.firstChild);
    else host.appendChild(box);
    if(old&&old.parentNode&&old!==box)old.parentNode.removeChild(old);
    watch(host);
    return true;
  }
  function watch(host){
    if(!host||host.__saObs)return;
    try{
      var o=new MutationObserver(function(){
        if(!ST)return;
        if(document.getElementById('ctlSaBar'))return;
        var h=document.getElementById('p-ctl');if(!h)return;
        try{h.insertBefore(build(ST),h.firstChild)}catch(e){}
      });
      o.observe(host,{childList:true});
      host.__saObs=o;
    }catch(e){}
  }
  function tick(){
    if(!isAdmin())return;
    if(co()==='eg')return;
    load().then(function(d){
      ST=calc(d);
      var s=ST.day+'|'+ST.hm+'|'+ST.dueN+'|'+ST.subN+'|'+JSON.stringify(ST.late);
      if(s===SIG&&document.getElementById('ctlSaBar')){watch(document.getElementById('p-ctl'))}
      else{SIG=s;put(ST)}
      var anyOpen=SCREENS.some(function(id){var el=document.getElementById(id);return el&&!el.hidden&&el.offsetParent!==null});
      if(anyOpen)showStrip(true);else if(STRIP&&STRIP.style.display!=='none')showStrip(false);
    }).catch(function(){});
  }
  try{window.__saOpenTab=open}catch(e){}
  setInterval(tick,4000);
  setTimeout(tick,1200);
})();

/* saTickerJs */
(function(){
  var CACHE=null,LAST=0,PLACED=false;
  function pad(n){return String(n).length<2?'0'+n:''+n}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function isAdmin(){try{return !!(window.IK&&IK.role&&IK.role()==='admin')}catch(e){return false}}
  function co(){try{return localStorage.getItem('icon_co')||'sa'}catch(e){return 'sa'}}
  function style(){
    if(document.getElementById('newsBarCss'))return;
    var s=document.createElement('style');s.id='newsBarCss';
    s.textContent=''
      +'#newsBar{display:flex!important;align-items:center!important;overflow:hidden!important;background:#0b2136!important;color:#fff!important;border-radius:10px;height:34px!important;max-height:34px!important;margin:6px 0 12px;position:relative;min-width:0;flex:0 0 auto;direction:rtl;white-space:nowrap!important}'
      +'#newsBar .nt{display:inline-flex!important;align-items:center;gap:0;white-space:nowrap!important;flex-wrap:nowrap!important;will-change:transform;animation:newsScroll 60s linear infinite;padding-inline-start:0}'
      +'#newsBar.paused .nt{animation-play-state:paused}'
      +'#newsBar a.ni{color:#fff!important;text-decoration:none!important;font-size:12.5px;padding:0 14px;display:inline-flex!important;align-items:center;gap:6px;height:34px;white-space:nowrap!important;text-shadow:0 1px 0 rgba(0,0,0,.25)}'
      +'#newsBar a.ni:hover{background:rgba(255,255,255,.10)}'
      +'#newsBar a.ni.bad{color:#ffd9d9!important}'
      +'#newsBar .sep{opacity:.75!important;color:#fff!important;font-size:11px;flex:0 0 auto}'
      +'@keyframes newsScroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}';
    document.head.appendChild(s);
  }
  function load(){
    if(CACHE&&Date.now()-LAST<60000)return Promise.resolve(CACHE);
    return window.claude.use('db').then(function(db){
      return Promise.all([db.collection('employees').get(),db.collection('punches').get(),db.collection('hadj').get(),db.doc('settings/supatt').get()]).then(function(a){
        var docs=function(r){return (r&&r.docs?r.docs:[]).map(function(d){return d.data()})};
        var pd={};(a[1].docs||[]).forEach(function(d){pd[d.id]=d.data()});
        CACHE={emps:docs(a[0]),punches:pd,hadj:docs(a[2]),cfg:(a[3]&&a[3].exists&&a[3].data)?a[3].data():{}};
        LAST=Date.now();return CACHE;
      });
    });
  }
  function todayRiyadh(){return coDay()}
  function items(d){
    var out=[],now=new Date(),hm=hmNow(),day=todayRiyadh();
    var emps=(d.emps||[]).filter(function(e){return e.active!==false});
    var byCode={};emps.forEach(function(e){byCode[String(e.code||'').trim()]=e});
    var doc=d.punches&&d.punches[day];
    var todayItems=(doc&&doc.items)||[];
    var present={},unreg={};
    todayItems.forEach(function(it){
      var p=String(it).split('@');if(p.length<2)return;
      var c=p[0];
      if(!byCode[c]){unreg[c]=(unreg[c]||0)+1;return}
      if(p[2]==='I')present[c]=1;
    });
    // 2) upload status (most important)
    var days=Object.keys(d.punches||{}).sort();
    var lastDay=days.length?days[days.length-1]:'';
    if(!doc||!todayItems.length){
      out.push({k:'up',bad:1,txt:'بصمات النهاردة لسه ما وصلتش'+(lastDay?(' — آخر رفع '+lastDay):'')});
    }else{
      out.push({k:'up',txt:'آخر رفع بصمات: النهاردة · '+todayItems.length+' بصمة'});
    }
    // 1) sites
    var sites={};
    emps.forEach(function(e){var p=String(e.proj||'').trim();if(p)sites[p]=(sites[p]||0)+1});
    Object.keys(sites).forEach(function(s){
      var tot=0,pr=0;
      emps.forEach(function(e){if(String(e.proj||'').trim()!==s)return;tot++;if(present[String(e.code||'').trim()])pr++});
      if(!tot)return;
      out.push({k:'sites',txt:s+' · حضور '+pr+' · غياب '+(tot-pr)});
    });
    // 3) supervisor not submitted
    var cfg=d.cfg||{},due=cfg.due||{},sub={};
    (d.hadj||[]).forEach(function(h){if(h&&h.src==='sup'&&String(h.date)===day)sub[String(h.site||'')]=1});
    if(cfg.on!==false)Object.keys(due).forEach(function(s){
      var t=String(due[s]||'');if(!t||sub[s]||hm<t)return;
      out.push({k:'sup',bad:1,txt:s+' · مشرف ما سجّلش (التسليم '+t+')'});
    });
    // 4) unregistered codes
    Object.keys(unreg).forEach(function(c){out.push({k:'codes',bad:1,txt:'كود بصمة غير مسجل: '+c+' ('+unreg[c]+' بصمة)'})});
    // 5) documents
    function dt(v){if(!v)return null;var x=new Date(String(v).slice(0,10));return isNaN(x.getTime())?null:x}
    var exp=0,d30=0;
    emps.forEach(function(e){
      ['iqx','pmx','ctx'].forEach(function(f){
        var x=dt(e[f]);if(!x)return;
        var df=Math.floor((x-now)/864e5);
        if(df<0)exp++;else if(df<=30)d30++;
      });
    });
    if(exp||d30)out.push({k:'docs',bad:exp?1:0,txt:'تجديدات: منتهي '+exp+' · خلال 30 يوم '+d30});
    // 6) absence
    var withSite=emps.filter(function(e){return String(e.proj||'').trim()});
    var absN=withSite.filter(function(e){return !present[String(e.code||'').trim()]}).length;
    if(withSite.length)out.push({k:'abs',txt:'غياب النهاردة: '+absN+' من '+withSite.length});
    return out;
  }
  function go(k){
    try{
      if(k==='sites'){if(window.__saOpenTab)return window.__saOpenTab('sites')}
      if(k==='sup'){if(window.__saOpenTab)return window.__saOpenTab('appr')}
      if(k==='up'||k==='codes'){if(window.setTab)return window.setTab('import')}
      if(k==='docs'){var e=document.getElementById('ctlDocs');if(e)e.scrollIntoView({block:'center'});return}
      if(k==='abs'){if(window.setTab)return window.setTab('daily')}
    }catch(e){}
  }
  function render(list){
    style();
    var host=document.getElementById('p-ctl')||document.getElementById('p-center');if(!host)return;
    var old=document.getElementById('newsBar');
    if(!list.length){if(old)old.remove();return}
    var html=list.map(function(x){
      return '<a class="ni'+(x.bad?' bad':'')+'" href="#" data-news="'+x.k+'">'+esc(x.txt)+'</a><span class="sep">•</span>';
    }).join('');
    var bar=document.createElement('div');
    bar.id='newsBar';
    bar.innerHTML='<div class="nt">'+html+html+'</div>';
    try{
      var _nt=bar.querySelector('.nt');
      var _w=_nt.scrollWidth/2||0;
      if(_w>0)_nt.style.animationDuration=Math.max(16,Math.round(_w/70))+'s';
      bar.addEventListener('mouseenter',function(){bar.classList.add('paused')});
      bar.addEventListener('mouseleave',function(){bar.classList.remove('paused')});
    }catch(e){}
    bar.addEventListener('click',function(e){
      var a=e.target.closest&&e.target.closest('[data-news]');
      if(a){e.preventDefault();bar.classList.add('paused');setTimeout(function(){bar.classList.remove('paused')},2500);go(a.getAttribute('data-news'));return}
      bar.classList.toggle('paused');
    });
    var panel=document.getElementById('p-center');
    if(old&&old.parentNode)old.parentNode.replaceChild(bar,old);
    else if(panel&&panel.parentNode)panel.insertBefore(bar,panel.firstChild);
    else host.insertBefore(bar,host.firstChild);
    PLACED=true;
  }
  function tick(){
    if(!isAdmin()||co()==='eg')return;
    load().then(function(d){render(items(d))}).catch(function(){});
  }
  setInterval(tick,5000);
  setTimeout(tick,1500);
})();

/* saSound */
/* ===== KSA: notification sound (short WhatsApp-like chime) + on/off switch ===== */
(function(){
  'use strict';
  function isSa(){try{return (typeof COID!=='undefined'&&COID==='sa')||localStorage.getItem('icon_co')==='sa'}catch(e){return false}}
  if(!isSa())return;
  var KEY='icon_sa_sound';
  function on(){try{var v=localStorage.getItem(KEY);return v===null?true:v==='1'}catch(e){return true}}
  function setOn(v){try{localStorage.setItem(KEY,v?'1':'0')}catch(e){}}
  var ctx=null,unlocked=false;
  window.__saSoundPlays=0;
  function ac(){
    try{if(!ctx){var C=window.AudioContext||window.webkitAudioContext;if(!C)return null;ctx=new C()}return ctx}catch(e){return null}
  }
  function unlock(){var c=ac();if(c&&c.state==='suspended'){try{c.resume()}catch(e){}}unlocked=true}
  ['pointerdown','keydown','touchstart'].forEach(function(ev){document.addEventListener(ev,unlock,{once:false,passive:true})});
  function tone(c,t0,freq,dur,gain){
    var o=c.createOscillator(),g=c.createGain();
    o.type='sine';o.frequency.setValueAtTime(freq,t0);
    g.gain.setValueAtTime(0,t0);
    g.gain.linearRampToValueAtTime(gain,t0+0.015);
    g.gain.exponentialRampToValueAtTime(0.0008,t0+dur);
    o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+dur+0.02);
  }
  function chime(){
    if(!on())return;
    var c=ac();if(!c)return;
    if(c.state==='suspended'){try{c.resume()}catch(e){}}
    var t=c.currentTime+0.01;
    /* short two-note "ping" (WhatsApp-ish): E6 then A6 */
    tone(c,t,1318.5,0.11,0.16);
    tone(c,t+0.12,1760,0.16,0.13);
    window.__saSoundPlays++;
  }
  window.__saChime=chime;
  /* settings switch */
  function card(){
    var host=document.getElementById('p-setup');if(!host)return;
    if(document.getElementById('saSoundCard'))return;
    var box=document.createElement('div');box.id='saSoundCard';
    box.style.cssText='margin:10px 0;padding:12px 14px;border:1px solid #d7dee8;border-radius:10px;background:#fff;display:flex;align-items:center;gap:12px;flex-wrap:wrap';
    box.innerHTML='<div style="flex:1;min-width:180px"><b style="font-size:14px">صوت الإشعارات</b>'+
      '<div style="font-size:12px;color:#566478;margin-top:2px">نغمة قصيرة تسمعها لما ييجي إشعار جديد والبرنامج مفتوح.</div></div>'+
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer">'+
      '<input type="checkbox" id="saSoundOn" style="width:18px;height:18px"><span id="saSoundLbl">مفتوح</span></label>'+
      '<button type="button" id="saSoundTest" style="padding:6px 12px;border:1px solid #0b2136;background:#0b2136;color:#fff;border-radius:8px;font-size:12.5px;cursor:pointer">تجربة الصوت</button>';
    host.insertBefore(box,host.firstChild);
    var cb=box.querySelector('#saSoundOn'),lb=box.querySelector('#saSoundLbl');
    cb.checked=on();lb.textContent=on()?'مفتوح':'مقفول';
    cb.addEventListener('change',function(){setOn(cb.checked);lb.textContent=cb.checked?'مفتوح':'مقفول';if(cb.checked){unlock();chime()}});
    box.querySelector('#saSoundTest').addEventListener('click',function(){unlock();chime()});
  }
  /* fire on new notification nodes */
  function looksNotif(n){
    if(!n||n.nodeType!==1)return false;
    var cls=(n.className||'')+'';
    if(/toast|notif|alert-?box|snack/i.test(cls))return true;
    if(n.id&&/toast|notif|snack/i.test(n.id))return true;
    return false;
  }
  var last=0;
  function boot(){
    card();
    try{
      new MutationObserver(function(muts){
        if(!on())return;
        var hit=false;
        for(var i=0;i<muts.length;i++){
          var add=muts[i].addedNodes||[];
          for(var j=0;j<add.length;j++){
            var n=add[j];
            if(looksNotif(n)||(n.querySelector&&n.querySelector('.toast,.notif,#toast'))){hit=true;break}
          }
          if(hit)break;
        }
        if(hit){var now=Date.now();if(now-last>1200){last=now;chime()}}
      }).observe(document.body,{childList:true,subtree:true});
    }catch(e){}
    setInterval(card,2000);
    document.addEventListener('click',function(){setTimeout(card,400)},true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* saProj */
/* ===== KSA: تحويل «غير محدد» → المصنع تبوك + افتراضي للموظف الجديد ===== */
(function(){
  'use strict';
  function isSa(){try{return (typeof COID!=='undefined'&&COID==='sa')||localStorage.getItem('icon_co')==='sa'}catch(e){return false}}
  if(!isSa())return;
  var TARGET='مصنع تبوك';
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function emps(){var out=[];try{var st=window.__S&&window.__S.emps||{};Object.keys(st).forEach(function(k){var e=st[k];if(e&&e.active!==false)out.push(e)})}catch(e){}return out}
  function isBlank(v){v=String(v==null?'':v).trim();return !v||v==='غير محدد'||v==='-'}
  function unset(){return emps().filter(function(e){return isBlank(e.proj)})}
  function toast(m){try{if(typeof window.toast==='function')return window.toast(m)}catch(e){}
    var d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0b2136;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:13px';
    document.body.appendChild(d);setTimeout(function(){d.remove()},4000)}
  var KNOWN=null;
  /* baseline of existing employees: captured once, from the first real data load.
     Employees that show up later are new -> they get the default project. */
  function seedKnown(){
    if(KNOWN)return;
    var s={},n=0;
    try{
      var m=(window.__S&&window.__S.emps)||{};
      Object.keys(m).forEach(function(k){var e=m[k]||{};s[k]=1;if(e.code)s[e.code]=1;n++});
      var st=(window.__ik&&window.__ik.ST)||{};
      (st.emps||[]).forEach(function(e){if(!e)return;if(e.id)s[e.id]=1;s[e.code]=1;n++});
    }catch(e){}
    if(n)KNOWN=s;
  }
  function learnFrom(data){
    if(KNOWN)return;
    try{
      var s={},n=0,d=(data&&data.d)||{},c=(data&&data.c)||{};
      Object.keys(d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=d[k]||{};s[k.slice(10)]=1;if(e.code)s[e.code]=1;n++});
      Object.keys(c.employees||{}).forEach(function(id){var e=c.employees[id]||{};s[id]=1;if(e.code)s[e.code]=1;n++});
      if(n)KNOWN=s;
    }catch(e){}
  }
  /* auto-default for NEW employees only: patch outgoing att_put payloads */
  function wrapPut(){
    if(!window.IK||!window.IK.rpc||window.IK.__saProjWrapped)return;
    var orig=window.IK.rpc.bind(window.IK);
    window.IK.rpc=function(fn,a){
      try{
        if(fn==='att_put'&&a&&a.p_data&&KNOWN&&Object.keys(KNOWN).length){
          var d=a.p_data.d||{},c=a.p_data.c||{},ch=false;
          Object.keys(d).forEach(function(k){
            if(k.indexOf('employees/')!==0)return;
            var e=d[k];if(!e)return;
            var id=k.slice(10);
            if(!KNOWN[id]&&!KNOWN[e.code]&&isBlank(e.proj)){e.proj=TARGET;ch=true}
          });
          var ce=c.employees||{};
          Object.keys(ce).forEach(function(id){var e=ce[id];if(e&&!KNOWN[id]&&!KNOWN[e.code]&&isBlank(e.proj)){e.proj=TARGET;ch=true}});
          if(ch)window.__saProjAuto=(window.__saProjAuto||0)+1;
        }
      }catch(e){}
      var p=orig(fn,a);
      try{if(fn==='att_get'&&p&&typeof p.then==='function'){p.then(function(r){if(r&&r.ok)learnFrom(r.data)}).catch(function(){})}}catch(e){}
      return p;
    };
    window.IK.__saProjWrapped=1;
  }
  function bar(){
    seedKnown();
    var host=document.getElementById('p-emps');if(!host)return;
    var list=unset();
    var b=document.getElementById('saProjBar');
    if(!b){
      b=document.createElement('div');b.id='saProjBar';
      b.style.cssText='margin:8px 0;padding:10px 12px;border:1px solid #d7dee8;border-radius:10px;background:#fff;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
      b.innerHTML='<div style="flex:1;min-width:160px"><b style="font-size:13.5px">الموظفون بدون مشروع</b>'+
        '<div id="saProjCnt" style="font-size:12px;color:#566478;margin-top:2px"></div></div>'+
        '<button type="button" id="saProjGo" style="padding:7px 12px;border:1px solid #0b2136;background:#0b2136;color:#fff;border-radius:8px;font-size:12.5px;cursor:pointer">حوّل غير المحدد → '+TARGET+' (بتاريخ)</button>';
      host.insertBefore(b,host.firstChild);
      b.querySelector('#saProjGo').addEventListener('click',go);
    }
    var txt=list.length?('هيتغير '+list.length+' موظف · الهدف: '+TARGET+' · من تاريخ تختاره'):'لا يوجد من ينقصه مشروع — كل الموظفين لديهم مشروع';
    var cnt=document.getElementById('saProjCnt');
    if(cnt&&cnt.textContent!==txt)cnt.textContent=txt;
    var btn=document.getElementById('saProjGo');
    if(btn){var dis=!list.length;if(btn.disabled!==dis){btn.disabled=dis;btn.style.opacity=dis?'.5':'1';btn.style.cursor=dis?'default':'pointer'}}
  }
  function todayStr(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
  function go(){
    var list=unset();if(!list.length)return;
    var today=todayStr();
    var ds=null;
    try{ds=prompt('من تاريخ كام يبدأ التحويل؟ (YYYY-MM-DD)\n\n'+list.length+' موظف هيتحولوا لـ«'+TARGET+'» من التاريخ ده.\nالماضي ما بيتغيرش، ومفيش أي كتابة على خانة المشروع الأساسية.',today)}catch(e){ds=null}
    if(ds===null)return;
    ds=String(ds).trim();
    if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(ds)){toast('التاريخ لازم يكون بالشكل YYYY-MM-DD');return}
    if(ds<today){if(!confirm('التاريخ '+ds+' قبل النهاردة ('+today+'). متأكد؟'))return}
    rpc('att_get',{p_token:tok()}).then(function(r){
      if(!r||!r.ok)throw new Error('read');
      var data=JSON.parse(JSON.stringify(r.data)),changed=0,seen={};
      var c=data.c||{},d=data.d||{};
      c.settings=c.settings||{};
      var pl=c.settings.projects||{};
      pl.list=Array.isArray(pl.list)?pl.list:[];
      pl.transfers=Array.isArray(pl.transfers)?pl.transfers:[];
      pl.periods=Array.isArray(pl.periods)?pl.periods:[];
      c.settings.projects=pl;
      if(!pl.list.some(function(x){return x&&String(x.name).trim()===TARGET})){
        pl.list.push({id:'pmx'+Math.random().toString(36).slice(2,11),name:TARGET,active:true});
      }
      function add(code){
        code=String(code||'').trim();if(!code||seen[code])return;
        var dup=pl.periods.some(function(x){return String(x.emp)===code&&String(x.site||'').trim()===TARGET&&String(x.from)<=ds&&(!x.to||String(x.to)>=ds)});
        if(dup)return;
        pl.periods.push({id:'mv'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),emp:code,from:ds,to:'',site:TARGET});
        seen[code]=1;changed++;
      }
      Object.keys(d).forEach(function(k){
        if(k.indexOf('employees/')!==0)return;
        var e=d[k];if(!e||e.active===false||!isBlank(e.proj))return;
        add(e.code||k.slice(10));
      });
      var ce=c.employees||{};
      Object.keys(ce).forEach(function(id){var e=ce[id];if(!e||e.active===false||!isBlank(e.proj))return;add(e.code||id)});
      if(!changed)throw new Error('لا يوجد من يحتاج تحويلًا');
      return rpc('att_put',{p_token:tok(),p_data:data,p_ver:r.ver}).then(function(p){
        if(!p||!p.ok)throw new Error((p&&p.err)||'put');
        return {changed:changed,ver:p.ver,ds:ds};
      });
    }).then(function(res){
      toast('تم: '+res.changed+' موظف اتحولوا لـ«'+TARGET+'» من '+res.ds+' (نسخة '+res.ver+')');
      try{window.__cacheClearAll&&window.__cacheClearAll()}catch(e){}
      setTimeout(function(){try{location.reload()}catch(e){}},1400);
    }).catch(function(e){toast('ما تمش: '+(e&&e.message||e))});
  }
  function boot(){
    seedKnown();wrapPut();bar();
    document.addEventListener('click',function(){setTimeout(bar,500)},true);
    setInterval(bar,3000);
    var tmr=null;
    try{new MutationObserver(function(){if(tmr)return;tmr=setTimeout(function(){tmr=null;bar()},400)}).observe(document.body,{childList:true,subtree:true})}catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* saSup2 */
/* ===== KSA: ربط مشرف بموقع وملف موظف (ضغطة واحدة) + مجموعة «بدون مشروع» لمشرف الموقع ===== */
(function(){
  'use strict';
  function isSa(){try{return (typeof COID!=='undefined'&&COID==='sa')||localStorage.getItem('icon_co')==='sa'}catch(e){return false}}
  if(!isSa())return;
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function isAdmin(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='admin')}catch(e){return false}}
  function isSup(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='supervisor')}catch(e){return false}}
  function myName(){try{return window.IK.user&&window.IK.user()||''}catch(e){return ''}}
  function emps(){var out=[],seen={};
    function add(e,id){if(!e||e.active===false)return;var key=String(e.code||id||e.id||e.name||'');if(!key||seen[key])return;seen[key]=1;out.push(e)}
    try{var st=(window.__ik&&window.__ik.ST)||{};var ce=(st.c&&st.c.employees)||{};Object.keys(ce).forEach(function(k){add(ce[k],k)})}catch(e){}
    try{var m=(window.__S&&window.__S.emps)||{};Object.keys(m).forEach(function(k){add(m[k],k)})}catch(e){}
    try{var d=(window.__ik&&window.__ik.ST&&window.__ik.ST.d)||{};Object.keys(d).forEach(function(k){if(k.indexOf('employees/')===0)add(d[k],k.slice(10))})}catch(e){}
    return out}
  function norm(s){return String(s==null?'':s).toLowerCase().replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064a').replace(/\u0629/g,'\u0647').replace(/[^a-z\u0621-\u064a0-9\s]/g,' ').replace(/\s+/g,' ').trim()}
  /* تخمين ملف الموظف بتاع المشرف من اسمه (تطابق حرفي أو أول 4 حروف) — لو مش واضح يرجع فاضي بدل ما يختار غلط */
  function guessEmp(u){
    var toks=norm(u).split(' ').filter(Boolean);if(!toks.length)return '';
    var best='',bestScore=0,tie=false;
    emps().forEach(function(e){
      var et=norm(e.name).split(' ').filter(Boolean);if(!et.length)return;
      var sc=0;
      toks.forEach(function(t){
        var hit=et.some(function(w){
          if(w===t)return true;
          if(t.length>=2&&w.indexOf(t)===0)return true;
          if(t.length>=4&&w.length>=4&&t.slice(0,4)===w.slice(0,4))return true;
          return false;
        });
        if(hit)sc++;
      });
      if(sc>bestScore){bestScore=sc;best=String(e.code||'');tie=false}
      else if(sc===bestScore&&sc>0&&String(e.code)!==best)tie=true;
    });
    if(!best||bestScore<toks.length||tie)return '';
    return best;
  }
  function blank(e){var v=String((e&&e.proj)||'').trim();return !v||v==='غير محدد'||v==='-'}
  function cnum(v){var m=String(v==null?'':v).match(/[0-9]+/);return m?parseInt(m[0],10):1e9}
  function byCode(a,b){try{if(typeof window.__cs==='function')return window.__cs(a&&a.code,b&&a.code)}catch(e){}var x=String(a&&a.code!=null?a.code:''),y=String(b&&b.code!=null?b.code:'');var nx=cnum(x),ny=cnum(y);if(nx!==ny)return nx-ny;return x<y?-1:(x>y?1:0)}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function toast(m){try{if(typeof window.toast==='function')return window.toast(m)}catch(e){}
    var d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0b2136;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:13px;direction:rtl';
    document.body.appendChild(d);setTimeout(function(){d.remove()},4500)}
  var CACHE=null,CACHEAT=0;
  function readAll(){
    if(CACHE&&Date.now()-CACHEAT<20000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){if(!r||!r.ok)throw new Error('read');CACHE={ver:r.ver,data:r.data,users:r.users||[]};CACHEAT=Date.now();return CACHE});
  }
  function cfgOf(data){var d=(data&&data.d)||{};var c=Object.assign({sites:{},self:{}},d['settings/supatt']||{});return c}
  function supList(){
    var out=[];
    try{(CACHE&&CACHE.users||[]).forEach(function(u){if(u&&u.role==='supervisor')out.push(u.u)})}catch(e){}
    if(!out.length){try{var st=(window.__ik&&window.__ik.ST)||{};((st.c&&st.c.users)||[]).forEach(function(u){if(u&&u.role==='supervisor')out.push(u.u)})}catch(e){}}
    if(!out.length){try{var c=cfgOf(CACHE&&CACHE.data);Object.keys(c.sites||{}).forEach(function(k){var s=(c.sites[k]||{}).sup;if(s&&out.indexOf(s)<0)out.push(s)});Object.keys(c.self||{}).forEach(function(k){if(out.indexOf(k)<0)out.push(k)})}catch(e){}}
    return out.filter(function(x){return String(x||'').trim()!==''}).sort();
  }
  /* ---------- جزء 1: كارت الربط للأدمن ---------- */
  function linkCard(){
    var host=document.getElementById('p-setup');if(!host||!isAdmin())return;
    var box=document.getElementById('saLinkBox');
    if(!box){
      box=document.createElement('div');box.id='saLinkBox';
      box.style.cssText='margin:12px 0;padding:12px;border:1px solid #d7dee8;border-radius:12px;background:#fff;direction:rtl';
      host.insertBefore(box,host.firstChild);
      readAll().then(paint).catch(function(e){box.innerHTML='<b style="font-size:13px">ربط مشرف بموقع</b><div style="font-size:12px;color:#b31e2b">تعذر قراءة الإعدادات: '+esc(e&&e.message||e)+'</div>'});
    }else{paint();}
  }
  function sel(id,opts,cur){
    return '<select id="'+id+'" style="min-width:150px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:12.5px">'+
      opts.map(function(o){return '<option value="'+esc(o.v)+'"'+(String(o.v)===String(cur)?' selected':'')+'>'+esc(o.t)+'</option>'}).join('')+'</select>';
  }
  function paint(){
    var box=document.getElementById('saLinkBox');if(!box||!CACHE)return;
    var cfg=cfgOf(CACHE.data);
    var sups=supList();
    var sites=Object.keys(cfg.sites||{});
    var es=emps().sort(byCode);
    if(!sups.length){box.innerHTML='<b style="font-size:13px">ربط مشرف بموقع وملف موظف</b><div style="font-size:12px;color:#566478;margin-top:4px">مفيش حسابات مشرفين في قائمة المستخدمين لسه — أنشئ حساب المشرف الأول من شاشة المستخدمين.</div>';return}
    var curU=box.getAttribute('data-u')||sups[0]||'';
    var curS=box.getAttribute('data-s')||sites[0]||'';
    var curE=box.getAttribute('data-e')||'';
    if(!curE){var m=String((cfg.self||{})[curU]||'');curE=m||guessEmp(curU)}
    box.innerHTML=
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+
        '<b style="font-size:13.5px">ربط مشرف بموقع وملف موظف — ضغطة واحدة</b>'+
        '<span style="font-size:11.5px;color:#566478">(كتابة على الإعدادات بس، مش على الموظفين)</span>'+
      '</div>'+
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:9px">'+
        '<span style="font-size:12px">المشرف</span>'+sel('saLinkU',sups.map(function(u){return {v:u,t:u}}),curU)+
        '<span style="font-size:12px">الموقع</span>'+sel('saLinkS',sites.map(function(s){return {v:s,t:s}}),curS)+
        '<span style="font-size:12px">ملف موظفه</span>'+sel('saLinkE',[{v:'',t:'— اختار ملف الموظف —'}].concat(es.map(function(e){return {v:String(e.code),t:'#'+e.code+' — '+e.name}})),curE)+
      '</div>'+
      '<div id="saLinkPv" style="margin-top:9px;font-size:12.5px;line-height:1.9"></div>'+
      '<div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button type="button" id="saLinkGo" style="padding:8px 14px;border:0;border-radius:9px;background:#0b3f6d;color:#fff;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer">نفّذ الربط</button><span id="saLinkMsg" style="font-size:12px;color:#566478"></span></div>';
    function pv(){
      var u=box.querySelector('#saLinkU').value,s=box.querySelector('#saLinkS').value,e=box.querySelector('#saLinkE').value;
      box.setAttribute('data-u',u);box.setAttribute('data-s',s);box.setAttribute('data-e',e);
      var siteOf=(cfg.sites[s]||{}).sup||'';
      var cnt=emps().filter(function(x){var p='';try{p=String(window.pjAt?window.pjAt(x,new Date().toISOString().slice(0,10)):x.proj||'').trim()}catch(err){p=String(x.proj||'').trim()}return p===s}).length;
      var emp=es.filter(function(x){return String(x.code)===String(e)})[0];
      var noPj=emps().filter(blank).length;
      var L=[];
      L.push('حالياً: موقع المشرف «'+esc(u)+'» = '+(siteOf?('«'+esc(siteOf)+'»'):'<span style="color:#b31e2b">لسه مش مربوط بموقع</span>'));
      L.push('بعد الضغط: «'+esc(u)+'» هيبقى مشرف موقع «'+esc(s)+'» — هيشوف حضور <b>'+cnt+'</b> موظف في الموقع ده.');
      L.push('وملف حضوره الشخصي: '+(emp?('<b>#'+esc(emp.code)+'</b> — '+esc(emp.name)):'<span style="color:#b31e2b">اختار موظف</span>')+'.');
      L.push('موظفين «بدون مشروع» على مستوى الشركة: <b>'+noPj+'</b> (بيظهروا للمشرف في مجموعة «بدون مشروع»).');
      box.querySelector('#saLinkPv').innerHTML=L.join('<br>');
    }
    ['saLinkU','saLinkS','saLinkE'].forEach(function(id){var el=box.querySelector('#'+id);if(el)el.onchange=pv});
    pv();
    var go=box.querySelector('#saLinkGo');
    if(go)go.onclick=function(){
      var u=box.querySelector('#saLinkU').value,s=box.querySelector('#saLinkS').value,e=box.querySelector('#saLinkE').value;
      if(!u||!s||!e){toast('اختار المشرف والموقع والموظف');return}
      if(!confirm('هيتم ربط «'+u+'» بموقع «'+s+'» وملف الموظف #'+e+'.\nده تغيير على إعدادات النظام (settings/supatt) — مش على بيانات الموظفين. تكمل؟'))return;
      go.disabled=true;go.textContent='جاري الحفظ...';
      readAll().then(function(R){
        var data=JSON.parse(JSON.stringify(R.data||{}));data.d=data.d||{};data.c=data.c||{};
        var cfg1=cfgOf(data);
        cfg1.sites=cfg1.sites||{};cfg1.self=cfg1.self||{};
        cfg1.sites[s]=Object.assign({},cfg1.sites[s]||{},{sup:u,at:new Date().toISOString()});
        cfg1.self[u]=String(e);
        data.d['settings/supatt']=cfg1;
        if(data.c.settings&&data.c.settings.supatt)data.c.settings.supatt=cfg1;
        return rpc('att_put',{p_token:tok(),p_data:data,p_ver:R.ver}).then(function(p){
          if(!p||!p.ok)throw new Error((p&&p.err)||'put');
          CACHE=null;toast('تم ربط «'+u+'» بموقع «'+s+'» (نسخة '+p.ver+')');
          box.querySelector('#saLinkMsg').textContent='اتحفظ ✓';
          setTimeout(function(){try{location.reload()}catch(e){}},1200);
        });
      }).catch(function(err){go.disabled=false;go.textContent='نفّذ الربط';toast('ما تمش: '+((err&&err.message)||err))});
    };
  }
  /* ---------- جزء 2: مجموعة «بدون مشروع» لمشرف الموقع (عرض فقط) ---------- */
  function supGroup(){
    if(!isSup())return;
    var host=document.getElementById('p-emps')||document.getElementById('p-moves');if(!host)return;
    var box=document.getElementById('saNoPjBox');
    var list=emps().filter(blank).sort(byCode);
    if(!box){
      box=document.createElement('div');box.id='saNoPjBox';
      box.style.cssText='margin:10px 0;padding:11px 12px;border:1px dashed #b8c4d4;border-radius:11px;background:#f8fafc;direction:rtl';
      host.insertBefore(box,host.firstChild);
    }
    var open=box.getAttribute('data-open')==='1';
    var sig=list.map(function(e){return e.code}).join(',')+'|'+(open?1:0);
    if(box.getAttribute('data-sig')===sig)return;
    box.setAttribute('data-sig',sig);
    var head='<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">'+
      '<b style="font-size:13.5px">بدون مشروع ('+list.length+')</b>'+
      '<button type="button" id="saNoPjTg" style="padding:6px 11px;border:1px solid #0b3f6d;background:#fff;color:#0b3f6d;border-radius:8px;font-family:inherit;font-size:12px;cursor:pointer">'+(open?'إخفاء':'عرض')+'</button></div>';
    var body='';
    if(open){
      body=list.length
        ? '<div style="margin-top:9px;max-height:260px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr><th style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0">الكود</th><th style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0">الاسم</th><th style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0">المهنة</th></tr></thead><tbody>'+
          list.map(function(e){return '<tr><td style="padding:6px;border-bottom:1px solid #eef2f7">'+esc(e.code)+'</td><td style="padding:6px;border-bottom:1px solid #eef2f7">'+esc(e.name)+'</td><td style="padding:6px;border-bottom:1px solid #eef2f7">'+esc(e.job||'—')+'</td></tr>'}).join('')+
          '</tbody></table></div>'
        : '<div style="margin-top:8px;font-size:12.5px;color:#566478">مفيش موظفين بدون مشروع.</div>';
    }
    box.innerHTML=head+body;
    var tg=box.querySelector('#saNoPjTg');
    if(tg)tg.onclick=function(){box.setAttribute('data-open',open?'0':'1');supGroup()};
  }
  function boot(){
    try{linkCard()}catch(e){}
    try{supGroup()}catch(e){}
    setInterval(function(){try{linkCard()}catch(e){};try{supGroup()}catch(e){}},4000);
    document.addEventListener('click',function(){setTimeout(function(){try{linkCard()}catch(e){};try{supGroup()}catch(e){}},600)},true);
    var pend=false;
    try{new MutationObserver(function(){if(pend)return;pend=true;setTimeout(function(){pend=false;try{supGroup()}catch(e){}},700)}).observe(document.body,{childList:true,subtree:true})}catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* ksaSign */
/* ===== KSA: توقيع أحمد صفتي الأوتوماتيك على كشف الراتب والفاتورة/المستخلص (طباعة و PDF بس — للأدمن بس) ===== */
(function(){
  'use strict';
  function isSa(){try{return (typeof COID!=='undefined'&&COID==='sa')||localStorage.getItem('icon_co')==='sa'}catch(e){return false}}
  if(!isSa())return;
  var SIG='data:image/png;base64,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';
  var NAME='أحمد صفتي';
  function today(){var d=new Date();return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()}
  function isAdmin(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='admin')}catch(e){return false}}
  function block(){
    return '<style>@font-face{font-family:RuqaaKSA;src:url(https://safty-meals-33322.github.io/icon-attendance/fonts/ArefRuqaa-Regular.ttf) format(truetype)}</style>'+'<div class="egsig" style="margin-top:16px;display:flex;align-items:flex-end;gap:16px;page-break-inside:avoid;break-inside:avoid">'+
      '<div style="text-align:center;min-width:240px;background:#f4f8fb;border:1px solid #dde6ee;border-top-color:#fff;border-bottom-color:#c6d3df;border-radius:8px;box-shadow:0 1px 2px rgba(9,26,45,.12);padding:10px 14px">'+
        '<img src="'+SIG+'" alt="signature" style="height:52px;width:auto;display:block;margin:0 auto 4px">'+
        '<div style="height:3px;border-top:1px solid #b9c8d6;border-bottom:1px solid #b9c8d6;margin:6px 0 5px"></div>'+
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11.5px;color:#566478;letter-spacing:.4px">'+today()+'</div>'+
      '</div>'+
    '</div>';
  }
  function wanted(html){
    var h=String(html||'');
    return h.indexOf('كشف حضور موظف')>=0 || h.indexOf('فاتورة')>=0 || h.indexOf('مستخلص')>=0 || h.indexOf('كشف راتب')>=0 || h.indexOf('قسيمة راتب')>=0 || h.indexOf('Payslip')>=0 || h.indexOf('Invoice')>=0;
  }
  function inject(html){
    if(!html||typeof html!=='string')return html;
    if(!isAdmin())return html;
    if(!wanted(html))return html;
    if(html.indexOf('class="egsig"')>=0)return html;
    var i=html.lastIndexOf('</body>');
    if(i<0)return html+block();
    return html.slice(0,i)+block()+html.slice(i);
  }
  function wrap(fnName){
    try{
      var f=window[fnName];
      if(typeof f!=='function'||f.__egsig)return;
      var w=function(a,b,c,d){
        try{ if(typeof a==='string'&&wanted(a)) a=inject(a); }catch(e){}
        return f.call(this,a,b,c,d);
      };
      w.__egsig=1; window[fnName]=w;
    }catch(e){}
  }
  function wrapSlipPrint(){
    try{
      var f=window.printSlipDoc;
      if(typeof f!=='function'||f.__egsigp)return;
      var w=function(d){
        var r=f.apply(this,arguments);
        try{
          if(isAdmin()){
            var host=document.getElementById('slipSheetHost');
            if(host&&host.innerHTML.indexOf('class="egsig"')<0)host.innerHTML=host.innerHTML+block();
          }
        }catch(e){}
        return r;
      };
      w.__egsigp=1;window.printSlipDoc=w;
    }catch(e){}
  }
  function boot(){
    try{window.__egsigBlock=block;window.__egsigInject=inject;window.__egsigWanted=wanted;}catch(e){}
    wrap('sendPdf');wrap('saveHtml');wrapSlipPrint();
    setInterval(function(){wrap('sendPdf');wrap('saveHtml');wrapSlipPrint()},3000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
