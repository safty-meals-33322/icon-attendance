/* egCleanJs */
/* ===== Egypt cleanup: معينين-only surfaces (no daily/outside labour) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var TABS=['حساب اليومية والسهر','فاتورة المقاول','عمالة التوريد','الرواتب والكشوف'];
  var COLS=['نوع العقد','بدء العمل','سنوات الخبرة','سنين الخبرة','النظام','سعر الساعة','الدوام','الوردية','الإيميل'];
  var MENUONLY=['لوحة التحليلات وتكلفة العمالة','لوحة التحليلات'];
  var DASHCARDS=['الرواتب والكشوف','الفواتير','المرتبات','كشف الراتب','قسيمة راتب','سجل الفواتير'];
  var PANELS=['p-egpay','p-inv','p-ext','p-slip'];
  var COMPANIES=['بانلز','مشروعات'];

  function txt(e){return (e&&e.textContent||'').replace(/\s+/g,' ').trim()}
  function hide(e){try{if(e&&e.style.display!=='none')e.style.display='none'}catch(x){}}

  function hideSlipCards(){
    try{
      [].forEach.call(document.querySelectorAll('a,button,.card,.big,[role=button],[data-tab]'),function(e){
        var t=txt(e);
        for(var i=0;i<DASHCARDS.length;i++){if(t.indexOf(DASHCARDS[i])===0){hide(e);break}}
      });
    }catch(e){}
  }
  function hideLabor(){
    try{
      var p=document.getElementById('p-daily');
      if(p){
        [].forEach.call(p.querySelectorAll('label'),function(l){
          var t=txt(l);
          if(t.indexOf('حد الساعات للعمالة')>=0||t.indexOf('العمالة الخارجية')>=0||t.indexOf('احسب للعمالة')>=0){
            var f=l.closest('.field')||l.parentNode;hide(f);
            var id=l.getAttribute('for');if(id){var e=document.getElementById(id);if(e)hide(e)}
          }
        });
        [].forEach.call(p.querySelectorAll('button,a,select,input'),function(e){
          var t=txt(e)||e.getAttribute('placeholder')||'';
          if(t.indexOf('احسب للعمالة')>=0||t.indexOf('العمالة الخارجية')>=0){hide(e);var f=e.closest('.field');if(f)hide(f)}
        });
        [].forEach.call(p.querySelectorAll('th,td'),function(c){
          var t=txt(c);
          if(t.indexOf('العمالة الخارجية')>=0||t.indexOf('عمالة خارجية')>=0)hide(c);
        });
        /* قسم العمالة الخارجية بالكامل */
        [].forEach.call(p.querySelectorAll('.ctl-sub,.card-title,h2,h3,h4,.sec-t,legend'),function(h){
          var t=txt(h);
          if(t.indexOf('العمالة الخارجية')<0&&t.indexOf('عمالة خارجية')<0)return;
          var box=h.closest('.card')||h.closest('section')||h.parentNode;
          hide(h);if(box)hide(box);
        });
        [].forEach.call(p.querySelectorAll('.ctl-sub'),function(h){
          if(txt(h).indexOf('العمالة الخارجية')>=0){hide(h);var b=h.closest('.card')||h.parentNode;if(b)hide(b)}
        });
      }
      var bon=document.getElementById('bonCard');if(bon)hide(bon);
      [].forEach.call(document.querySelectorAll('h2,h3'),function(h){
        var t=txt(h);
        if(t==='المكافأة'||t.indexOf('نسب المقاولين')>=0||t.indexOf('مستخلصات المقاولين')>=0){
          var card=h.closest('.card')||h.parentNode;hide(card);
        }
      });
      [].forEach.call(document.querySelectorAll('#p-setup label,#p-setup th'),function(l){
        var t=txt(l);
        if(t==='الحرية'||t==='سنسور'||t==='مان باور'){var card=l.closest('.card');if(card)hide(card)}
      });
    }catch(e){}
  }
  function hideSup(){
    try{
      [].forEach.call(document.querySelectorAll('label'),function(l){
        var t=txt(l);if(t.indexOf('التوريد')<0)return;
        var f=l.closest('.field')||l.parentNode;hide(f);
        var id=l.getAttribute('for');if(id){var e=document.getElementById(id);if(e)hide(e)}
      });
      [].forEach.call(document.querySelectorAll('th'),function(th){
        if(txt(th).indexOf('التوريد')<0)return;
        var idx=[].indexOf.call(th.parentNode.children,th);
        hide(th);
        var tb=th.closest('table');
        if(tb){[].forEach.call(tb.querySelectorAll('tbody tr'),function(tr){if(tr.children[idx])hide(tr.children[idx])})}
      });
      [].forEach.call(document.querySelectorAll('option'),function(o){
        var t=txt(o);if(t.indexOf('شركات التوريد')>=0||t.indexOf('شركة التوريد')>=0)hide(o);
      });
    }catch(e){}
  }
  function sweepTabs(){
    try{
      var sel='#tabs button,#tabs a,#smList a,#smList button,#smDrawer a,#smDrawer button,#subTabs button';
      [].forEach.call(document.querySelectorAll(sel),function(e){
        var t=txt(e);
        for(var i=0;i<TABS.length;i++){if(t===TABS[i]||t.indexOf(TABS[i])===0){hide(e);break}}
      });
    }catch(e){}
    try{
      [].forEach.call(document.querySelectorAll('#smList a,#smList button,#smDrawer a,#smDrawer button'),function(e){
        var t=txt(e);
        for(var i=0;i<MENUONLY.length;i++){if(t.indexOf(MENUONLY[i])===0){hide(e);break}}
      });
    }catch(e){}
    PANELS.forEach(function(id){var p=document.getElementById(id);if(p)hide(p)});
  }

  function hideCols(){
    try{
      var p=document.getElementById('p-emps');if(!p)return;
      var tables=p.querySelectorAll('table');
      [].forEach.call(tables,function(tb){
        var head=tb.querySelector('thead tr');if(!head)return;
        var ths=[].slice.call(head.children);
        var idx=[];
        ths.forEach(function(th,i){
          var t=txt(th);
          for(var k=0;k<COLS.length;k++){if(t===COLS[k]||t.indexOf(COLS[k])===0){idx.push(i);hide(th);break}}
        });
        if(!idx.length)return;
        [].forEach.call(tb.querySelectorAll('tbody tr'),function(tr){
          var cells=[].slice.call(tr.children);
          idx.forEach(function(i){if(cells[i])hide(cells[i])});
        });
      });
    }catch(e){}
  }

  function hideRateFields(){
    try{
      var p=document.getElementById('p-emps');if(!p)return;
      [].forEach.call(p.querySelectorAll('label'),function(l){
        var t=txt(l);
        if(t.indexOf('سعر الساعة')>=0||t.indexOf('سعر الساعه')>=0){
          var w=l.closest('.field')||l.parentNode;hide(w);
          var id=l.getAttribute('for');if(id){var inp=document.getElementById(id);if(inp)hide(inp)}
        }
      });
      [].forEach.call(p.querySelectorAll('input,select'),function(i){
        var ph=(i.getAttribute('placeholder')||'')+' '+(i.getAttribute('aria-label')||'');
        if(ph.indexOf('سعر الساعة')>=0){hide(i);var w=i.closest('.field');if(w)hide(w)}
      });
    }catch(e){}
  }

  function stripCompanies(){
    try{
      [].forEach.call(document.querySelectorAll('select, datalist'),function(sel){
        [].forEach.call(sel.options||[],function(o){
          var t=txt(o);
          for(var i=0;i<COMPANIES.length;i++){
            if(t===COMPANIES[i]||t.indexOf(COMPANIES[i])>=0){try{o.remove()}catch(e){}break}
          }
        });
      });
    }catch(e){}
  }

  function stripSplit(){
    try{
      ['egPer','mPer'].forEach(function(id){
        var s=document.getElementById(id);if(!s)return;
        [].forEach.call(s.querySelectorAll('option'),function(o){
          if(o.value==='h1'||o.value==='h2'){try{o.remove()}catch(e){}}
        });
        if(s.value!=='all'){s.value='all';try{s.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}}
      });
    }catch(e){}
  }

  function stripShiftLine(){
    try{
      [].forEach.call(document.querySelectorAll('#p-reports *, #p-month *, .egShiftLine, [data-egshift]'),function(e){
        if(e.children&&e.children.length>2)return;
        var t=txt(e);
        if(t.indexOf('الشيفت ')===0||t.indexOf('الشيفت ')===0||t.indexOf('السهر بعد')>=0){hide(e)}
      });
    }catch(e){}
  }


  var BRBAD=['بانلز','مشروعات','مشاريع'];
  function isEmpRow(tr){
    try{
      if(tr.querySelector('input,select'))return true;
      var t=txt(tr);return /IC\d{2,}/.test(t);
    }catch(e){return false}
  }
  function hideBranches(){
    try{
      [].forEach.call(document.querySelectorAll('tr,label,option,th,li,a,button'),function(e){
        var t=txt(e);if(!t)return;
        var bad=false;
        for(var i=0;i<BRBAD.length;i++){if(t.indexOf(BRBAD[i])>=0){bad=true;break}}
        if(!bad)return;
        if(e.tagName==='TR'&&isEmpRow(e))return;
        try{if(e.closest('#egCCBody'))return}catch(x){}
        hide(e);
      });
      /* أسماء الشركات جوه خلايا الجداول تتحول لأيكون بدل ما الصف يختفي */
      [].forEach.call(document.querySelectorAll('td'),function(td){
        var t=txt(td);if(!t)return;
        var bad=false;for(var i=0;i<BRBAD.length;i++){if(t.indexOf(BRBAD[i])>=0){bad=true;break}}
        if(!bad)return;
        if(t.length>40)return;
        if(td.querySelector('input,select,button'))return;
        td.textContent='أيكون';
      });
      /* صف واحد بس في مواعيد العمل: أيكون */
      var tables=document.querySelectorAll('table');
      for(var k=0;k<tables.length;k++){
        var tb=tables[k];
        var head=txt(tb.querySelector('thead')||tb);
        if(head.indexOf('بداية')<0&&head.indexOf('نهاية')<0)continue;
        if(tb.getAttribute('data-egbr'))continue;
        var rows=[].slice.call(tb.querySelectorAll('tbody tr')).filter(function(r){return r.offsetParent!==null});
        var has=false;
        for(var j=0;j<rows.length;j++){
          var rt=txt(rows[j]);
          if(rt.indexOf('أيكون')>=0&&rt.indexOf('بانلز')<0&&rt.indexOf('المشروع')<0&&rt.indexOf('للمشروعات')<0){has=true;break}
        }
        if(has){tb.setAttribute('data-egbr','1');continue}
        var n=rows.length?rows[0].children.length:4;
        var vals=['أيكون','07:30','04:00','04:30','—','—'];
        var tr=document.createElement('tr');tr.setAttribute('data-egbr','1');
        for(var c=0;c<n;c++){
          var td=document.createElement('td');
          td.style.cssText='padding:8px 10px;font-size:12.5px;border-top:1px solid #eef2f7;white-space:nowrap';
          td.textContent=vals[c]!=null?vals[c]:'—';
          if(c===0)td.style.fontWeight='700';
          tr.appendChild(td);
        }
        var tby=tb.querySelector('tbody')||tb;
        tby.appendChild(tr);
      }
    }catch(e){}
  }
  function hideLoginTiles(){
    try{
      var m=(location.search||'').match(/[?&]c=(eg|sa)/i);if(!m)return;
      var want=m[1].toLowerCase();
      [].forEach.call(document.querySelectorAll('#lgCos .lgco,.coCard,#coEg,#coSa,#egCoSeg button'),function(t){
        var tx=txt(t);var isEg=(tx.indexOf('Egypt')>=0||tx.indexOf('مصر')>=0);
        if((want==='eg')!==isEg)hide(t);
      });
    }catch(e){}
  }
  function fillJob(){
    try{
      var S=window.__S;if(!S)return;
      var em=S.emps||{};
      var ks=Object.keys(em);
      for(var i=0;i<ks.length;i++){
        var e=em[ks[i]];
        if(e&&!String(e.job||'').trim()&&String(e.pos||'').trim())e.job=e.pos;
      }
    }catch(e){}
  }
  function sweep(){
    sweepTabs();fillJob();hideLabor();hideSup();hideBranches();hideLoginTiles();hideSlipCards();hideCols();hideRateFields();stripCompanies();stripSplit();stripShiftLine();
  }
  function boot(){
    sweep();
    setInterval(sweep,700);
    document.addEventListener('click',function(){setTimeout(sweep,120);setTimeout(sweep,600)},true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egAllowJs */
/* ===== Egypt: إعاشة/سهر يومي لكل معيّن + إجمالي في التقرير الشهري ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  function $(s,r){return (r||document).querySelector(s)}
  function txt(e){return (e&&e.textContent||'').replace(/\s+/g,' ').trim()}
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function num(v){var n=parseFloat(String(v==null?'':v).replace(/[^\d.\-]/g,''));return isFinite(n)?n:0}

  function empsMap(){
    var by={};
    try{
      var S=window.__S||window.S||{};
      var em=S.emps||{};
      var add=function(e){if(e&&e.code!=null)by[String(e.code)]=e};
      if(Object.prototype.toString.call(em)==='[object Array]')em.forEach(add);
      else Object.keys(em).forEach(function(k){add(em[k])});
    }catch(e){}
    return by;
  }
  var CACHE=null,CACHEAT=0;
  function loadEmps(force){
    if(CACHE&&!force&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){
      if(!r||!r.ok)throw new Error('read');
      var emps=(r.data.c||{}).employees||{};
      CACHE={ver:r.ver,data:r.data,emps:emps};CACHEAT=Date.now();
      return CACHE;
    });
  }
  function saveVals(code,field,val){
    return loadEmps(true).then(function(c){
      var data=c.data,emps=Object.assign({},c.emps),hit=null;
      Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))hit=k});
      if(!hit)throw new Error('no-emp');
      emps[hit]=Object.assign({},emps[hit]);
      if(val===''||val==null)delete emps[hit][field];else emps[hit][field]=num(val);
      var nd={c:Object.assign({},data.c||{}),d:Object.assign({},data.d||{})};
      nd.c.employees=emps;
      return rpc('att_put',{p_token:tok(),p_data:nd,p_ver:c.ver}).then(function(p){
        if(!p||!p.ok)throw new Error((p&&p.err)||'put');
        CACHE=null;return true;
      });
    });
  }

  /* ---------- employees table: two editable columns ---------- */
  function empTable(){
    var p=document.getElementById('p-emps');if(!p)return null;
    var tb=p.querySelector('#eBody');if(!tb)return null;
    var table=tb.closest('table');if(!table)return null;
    return {table:table,body:tb,head:table.querySelector('thead tr')};
  }
  function markEmpTable(){
    var t=empTable();if(!t||!t.head)return;
    if(t.head.querySelector('th[data-egallow]'))return;
    ['إعاشة/يوم','سهر/يوم'].forEach(function(lbl,i){
      var th=document.createElement('th');
      th.setAttribute('data-egallow',i?'sahr':'alw');
      th.textContent=lbl;
      th.style.whiteSpace='nowrap';
      t.head.appendChild(th);
    });
  }
  function fillEmpRows(){
    var t=empTable();if(!t)return;
    loadEmps().then(function(c){
      var byCode=empsMap();
      if(!Object.keys(byCode).length){Object.keys(c.emps).forEach(function(k){var e=c.emps[k]||{};byCode[String(e.code)]=e})}
      [].forEach.call(t.body.querySelectorAll('tr'),function(tr){
        if(tr.querySelector('[data-egallow]'))return;
        var codeEl=tr.querySelector('td.ecode');
        var code=codeEl?String(codeEl.textContent).trim():'';
        var emp=byCode[code]||{};
        ['alw','sahr'].forEach(function(f){
          var td=document.createElement('td');
          td.setAttribute('data-egallow',f);
          var inp=document.createElement('input');
          inp.type='number';inp.min='0';inp.step='0.01';inp.inputMode='decimal';
          inp.value=(emp[f]!=null?emp[f]:'');
          inp.style.cssText='width:78px;border:1px solid #cdd7e3;border-radius:8px;padding:4px 6px;font:inherit;font-size:12px';
          inp.setAttribute('data-code',code);
          inp.setAttribute('data-field',f);
          inp.addEventListener('change',function(){
            var v=inp.value;
            inp.style.borderColor='#0f766e';
            saveVals(inp.getAttribute('data-code'),inp.getAttribute('data-field'),v).then(function(){
              inp.style.borderColor='#cdd7e3';
              try{toast('تم حفظ '+(inp.getAttribute('data-field')==='alw'?'الإعاشة':'السهر')+' لـ '+inp.getAttribute('data-code'))}catch(e){}
            }).catch(function(){
              inp.style.borderColor='#b31e2c';
              try{toast('تعذر الحفظ')}catch(e){}
            });
          });
          td.appendChild(inp);
          tr.appendChild(td);
        });
      });
    }).catch(function(){});
  }

  /* ---------- monthly report: dedicated card (days x daily allowance/night) ---------- */
  function ensureCss(){
    try{
      if(document.getElementById('egAllowCss'))return;
      var st=document.createElement('style');st.id='egAllowCss';
      st.textContent='html[data-theme] #egAllowCard,html[data-theme] #egAllowCard table,html[data-theme] #egAllowCard tbody,html[data-theme] #egAllowCard tr,html[data-theme] #egAllowCard td{background:#fff!important;color:#12293f!important;border-color:#eef2f7!important}'
        +'html[data-theme] #egAllowCard th{background:#f4f7fb!important;color:#41546b!important}'
        +'html[data-theme] #egAllowCard h2{color:#0b2136!important}html[data-theme] #egAllowCard p{color:#5c6b7f!important}'
        +'html[data-theme] #egAllowCard input{background:#fff!important;color:#12293f!important;border:1px solid #cdd7e3!important}';
      document.head.appendChild(st);
    }catch(e){}
  }
  function punchDays(code,m){
    var n=0;
    try{
      var S=window.__S||{},pk=S.punchDocs||{};
      Object.keys(pk).forEach(function(d){
        if(!m||String(d).slice(0,7)!==m)return;
        var items=(pk[d]||{}).items||[];
        for(var i=0;i<items.length;i++){
          var p=String(items[i]).split('@');
          if(p[0]===String(code)&&p[2]==='I'){n++;break}
        }
      });
    }catch(e){}
    return n;
  }
  function buildRows(m){
    var out=[];
    try{
      var S=window.__S||{},em=S.emps||{},ks=Object.keys(em);
      ks.forEach(function(k){
        var e=em[k];if(!e||e.code==null)return;
        if(e.active===false)return;
        out.push({e:e,nd:punchDays(e.code,m)});
      });
      out.sort(function(a,b){return String(a.e.code).localeCompare(String(b.e.code))});
    }catch(e){}
    return out;
  }
  function renderAllowCard(){
    var panel=document.getElementById('p-monthly');if(!panel)return;
    var mEl=document.getElementById('mMonth');var mm=mEl?mEl.value:'';if(!mm)return;
    var card=document.getElementById('egAllowCard');
    if(!card){
      card=document.createElement('div');card.id='egAllowCard';
      card.style.cssText='margin:16px 0;background:#fff!important;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl;color:#12293f!important';
      panel.appendChild(card);
    }
    var rows=null;
    try{
      var mmEl=document.getElementById('mMonth');
      if(mmEl&&!mmEl.value){var d0=new Date();mmEl.value=d0.getFullYear()+'-'+pad(d0.getMonth()+1)}
    }catch(e){}
    var mv='';
    try{var mvEl=document.getElementById('mMonth');mv=mvEl?mvEl.value:''}catch(e){}
    ensureCss();
    rows=buildRows(mv);
    try{loadEmps(false).catch(function(){})}catch(e){}
    var by={};
    try{
      if(CACHE&&CACHE.emps){Object.keys(CACHE.emps).forEach(function(k){var e=CACHE.emps[k];if(e&&e.code!=null)by[String(e.code)]=e})}
    }catch(e){}
    if(!Object.keys(by).length)by=empsMap();
    var th='style="background:#f4f7fb!important;color:#41546b!important;padding:7px;text-align:right;white-space:nowrap;font-size:12px"';
    var td='style="border-bottom:1px solid #f1f4f8;padding:6px;white-space:nowrap;font-size:12.5px;color:#12293f!important;background:#fff!important"';
    var html='<h2 style="margin:0 0 4px;font-size:15.5px">الإعاشة والسهر</h2>'
      +'<p style="margin:0 0 10px;font-size:12px;color:#5c6b7f!important">الإجمالي = عدد أيام الحضور × القيمة اليومية. تقدر تعدّل القيمتين هنا مباشرة.</p>'
      +'<div style="overflow:auto;background:#fff!important"><table style="width:100%;border-collapse:collapse;background:#fff!important">'
      +'<th '+th+'>الموظف</th><th '+th+'>الكود</th><th '+th+'>أيام الحضور</th>'
      +'<th '+th+'>إعاشة/يوم</th><th '+th+'>إجمالي الإعاشة</th>'
      +'<th '+th+'>سهر/يوم</th><th '+th+'>إجمالي السهر</th><th '+th+'>الإجمالي</th>'
      +'</tr></thead><tbody>';
    var totA=0,totS=0;
    rows.forEach(function(t){
      var e=t.e||t.emp||{};var code=String(e.code||'');var days=+(t.nd!=null?t.nd:(t.present||0))||0;
      var emp=by[code]||e;
      var alw=+emp.alw||0,sahr=+emp.sahr||0;
      var ta=days*alw,ts=days*sahr;totA+=ta;totS+=ts;
      html+='<tr><td '+td+'>'+esc(e.name||'')+'</td><td '+td+'>'+esc(code)+'</td><td '+td+'>'+days+'</td>'
        +'<td '+td+'><input type="number" min="0" step="0.01" data-code="'+esc(code)+'" data-field="alw" value="'+(emp.alw!=null?emp.alw:'')+'" style="width:76px;border:1px solid #cdd7e3;border-radius:8px;padding:3px 6px;font:inherit;font-size:12px"></td>'
        +'<td '+td+'>'+(alw?ta.toFixed(2):'\u2014')+'</td>'
        +'<td '+td+'><input type="number" min="0" step="0.01" data-code="'+esc(code)+'" data-field="sahr" value="'+(emp.sahr!=null?emp.sahr:'')+'" style="width:76px;border:1px solid #cdd7e3;border-radius:8px;padding:3px 6px;font:inherit;font-size:12px"></td>'
        +'<td '+td+'>'+(sahr?ts.toFixed(2):'\u2014')+'</td>'
        +'<td '+td+'><b>'+((alw||sahr)?(ta+ts).toFixed(2):'\u2014')+'</b></td></tr>';
    });
    html+='<tr><td '+td+' colspan="4"><b>الإجمالي</b></td><td '+td+'><b>'+totA.toFixed(2)+'</b></td><td '+td+'></td><td '+td+'><b>'+totS.toFixed(2)+'</b></td><td '+td+'><b>'+(totA+totS).toFixed(2)+'</b></td></tr>';
    html+='</tbody></table></div>';
    card.innerHTML=html;
    try{
      var st=function(el,k,v){try{el.style.setProperty(k,v,'important')}catch(e){}};
      st(card,'background','#fff');st(card,'color','#12293f');
      [].forEach.call(card.querySelectorAll('h2'),function(h){st(h,'color','#0b2136')});
      [].forEach.call(card.querySelectorAll('p'),function(p){st(p,'color','#5c6b7f')});
      [].forEach.call(card.querySelectorAll('table'),function(t){st(t,'background','#fff')});
      [].forEach.call(card.querySelectorAll('th'),function(t){st(t,'background','#f4f7fb');st(t,'color','#41546b')});
      [].forEach.call(card.querySelectorAll('td'),function(t){st(t,'background','#fff');st(t,'color','#12293f')});
    }catch(e){}
    [].forEach.call(card.querySelectorAll('input[data-code]'),function(inp){
      inp.addEventListener('change',function(){
        saveVals(inp.getAttribute('data-code'),inp.getAttribute('data-field'),inp.value).then(function(){
          try{toast('تم الحفظ')}catch(e){}
          CACHE=null;setTimeout(function(){try{renderAllowCard()}catch(e){}},250);
        }).catch(function(){try{toast('تعذر الحفظ')}catch(e){}});
      });
    });
  }

  var EDITUNTIL=0;
  document.addEventListener('click',function(e){
    try{if(e.target&&e.target.closest&&e.target.closest('[data-edit]'))EDITUNTIL=Date.now()+180000}catch(x){}
  },true);
  function removeDaily(){
    try{var b=document.getElementById('egDailyBtn');if(b&&b.parentNode)b.parentNode.removeChild(b)}catch(e){}
    try{
      if(Date.now()<EDITUNTIL)return;
      var s=document.getElementById('eSave');
      var card=s?(s.closest('.card')||s.closest('section')):null;
      if(card&&card.style.display!=='none')card.style.display='none';
    }catch(e){}
  }
  function sweep(){
    try{removeDaily()}catch(e){}
    try{markEmpTable();fillEmpRows()}catch(e){}
    try{renderAllowCard()}catch(e){}
  }
  function boot(){sweep();setInterval(sweep,600);document.addEventListener('click',function(){setTimeout(sweep,150);setTimeout(sweep,700)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egPhotoJs */
/* ===== Egypt: صور الموظفين (رفع + تصغير + عرض) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  var CACHE=null,CACHEAT=0;
  function loadEmps(force){
    if(CACHE&&!force&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){
      if(!r||!r.ok)throw new Error('read');
      CACHE={ver:r.ver,data:r.data,emps:(r.data.c||{}).employees||{}};CACHEAT=Date.now();
      return CACHE;
    });
  }
  function savePhoto(code,dataUrl){
    return loadEmps(true).then(function(c){
      var emps=Object.assign({},c.emps),hit=null;
      Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))hit=k});
      if(!hit)throw new Error('no-emp');
      emps[hit]=Object.assign({},emps[hit]);
      if(dataUrl)emps[hit].photo=dataUrl;else delete emps[hit].photo;
      var nd={c:Object.assign({},c.data.c||{}),d:Object.assign({},c.data.d||{})};
      nd.c.employees=emps;
      return rpc('att_put',{p_token:tok(),p_data:nd,p_ver:c.ver}).then(function(p){
        if(!p||!p.ok)throw new Error((p&&p.err)||'put');
        CACHE=null;return true;
      });
    });
  }
  function shrink(file){
    return new Promise(function(res,rej){
      try{
        var fr=new FileReader();
        fr.onload=function(){
          var im=new Image();
          im.onload=function(){
            try{
              var S=220,r=Math.min(S/im.width,S/im.height);
              var w=Math.round(im.width*r),h=Math.round(im.height*r);
              var cv=document.createElement('canvas');cv.width=w;cv.height=h;
              var cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,w,h);
              cx.drawImage(im,0,0,w,h);
              res(cv.toDataURL('image/jpeg',0.72));
            }catch(e){rej(e)}
          };
          im.onerror=rej;im.src=fr.result;
        };
        fr.onerror=rej;fr.readAsDataURL(file);
      }catch(e){rej(e)}
    });
  }
  function avatar(e,px){
    var p=e&&e.photo;
    var ini=String((e&&e.name)||'?').trim().charAt(0)||'?';
    if(p)return '<img src="'+p+'" alt="" style="width:'+px+'px;height:'+px+'px;border-radius:10px;object-fit:cover;border:1px solid #e2e9f1">';
    return '<span style="display:inline-flex;width:'+px+'px;height:'+px+'px;border-radius:10px;background:#eef3f9;color:#41546b;align-items:center;justify-content:center;font-weight:700;font-size:'+Math.round(px/2.2)+'px;border:1px solid #e2e9f1">'+esc(ini)+'</span>';
  }
  function byCode(){
    var by={};
    try{
      if(CACHE&&CACHE.emps){Object.keys(CACHE.emps).forEach(function(k){var e=CACHE.emps[k];if(e&&e.code!=null)by[String(e.code)]=e});return by}
    }catch(e){}
    try{
      var S=window.__S||{};var em=S.emps||{};
      Object.keys(em).forEach(function(k){var e=em[k];if(e&&e.code!=null)by[String(e.code)]=e});
    }catch(e){}
    return by;
  }
  function render(){
    var p=document.getElementById('p-emps');if(!p)return;
    var card=document.getElementById('egPhotoCard');
    if(!card){
      card=document.createElement('div');card.id='egPhotoCard';
      card.style.cssText='margin:16px 0;background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl';
      p.appendChild(card);
    }
    try{loadEmps(false).catch(function(){})}catch(e){}
    var by=byCode();
    var codes=Object.keys(by).sort(__cs);
    var th='style="background:#f4f7fb;padding:7px;text-align:right;font-size:12px"';
    var h='<h2 style="margin:0 0 4px;font-size:15.5px">صور الموظفين</h2>'
      +'<p style="margin:0 0 10px;font-size:12px;color:#5c6b7f">ارفع صورة شخصية لكل موظف — بتتصغّر تلقائيًا (220 بكسل) قبل الحفظ، وبتظهر في كارت الموظف. من غير صورة يظهر أول حرف من الاسم.</p>'
      +'<div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>'
      +'<th '+th+'>الصورة</th><th '+th+'>الموظف</th><th '+th+'>الكود</th><th '+th+'>إجراء</th></tr></thead><tbody>';
    codes.forEach(function(code){
      var e=by[code];
      h+='<tr><td style="padding:6px;border-bottom:1px solid #f1f4f8">'+avatar(e,44)+'</td>'
        +'<td style="padding:6px;border-bottom:1px solid #f1f4f8;font-size:12.5px">'+esc(e.name||'')+'</td>'
        +'<td style="padding:6px;border-bottom:1px solid #f1f4f8;font-size:12.5px">'+esc(code)+'</td>'
        +'<td style="padding:6px;border-bottom:1px solid #f1f4f8"><div role="button" tabindex="0" data-photo-pick="'+esc(code)+'" style="display:inline-block;cursor:pointer;border:1px solid #cdd7e3;border-radius:8px;padding:4px 10px;font-size:12px">اختيار صورة</div>'
        +(e.photo?' <div role="button" tabindex="0" data-photo-del="'+esc(code)+'" style="display:inline-block;cursor:pointer;border:1px solid #f0c9c9;color:#b03030;border-radius:8px;padding:4px 10px;font-size:12px">حذف</div>':'')
        +'</td></tr>';
    });
    h+='</tbody></table></div><input type="file" accept="image/*" id="egPhotoFile" style="display:none">';
    card.innerHTML=h;
  }
  var pending=null;
  document.addEventListener('click',function(ev){
    var t=ev.target;
    var pick=t&&t.closest?t.closest('[data-photo-pick]'):null;
    var del=t&&t.closest?t.closest('[data-photo-del]'):null;
    if(pick){pending=pick.getAttribute('data-photo-pick');var f=document.getElementById('egPhotoFile');if(f){f.value='';f.click()}return}
    if(del){
      var code=del.getAttribute('data-photo-del');
      savePhoto(code,null).then(function(){try{toast('اتشالت')}catch(e){};CACHE=null;setTimeout(render,250)}).catch(function(){try{toast('تعذر الحفظ')}catch(e){}});
    }
  },true);
  document.addEventListener('change',function(ev){
    var f=ev.target;
    if(!f||f.id!=='egPhotoFile'||!f.files||!f.files[0])return;
    var code=pending;
    shrink(f.files[0]).then(function(u){return savePhoto(code,u)}).then(function(){
      try{toast('تم حفظ الصورة')}catch(e){}
      CACHE=null;setTimeout(render,300);
    }).catch(function(){try{toast('تعذر حفظ الصورة')}catch(e){}});
  },true);
  function boot(){try{render()}catch(e){};setInterval(function(){try{render()}catch(e){}},900);document.addEventListener('click',function(){setTimeout(function(){try{render()}catch(e){}},150)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egAllow2Js */
/* ===== Egypt: لائحة بدلات الإعاشة والسهر (4 مناطق × مشرف/فني) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function num(v){var n=parseFloat(String(v==null?'':v).replace(/[^\d.\-]/g,''));return isFinite(n)?n:0}

  var ZONES=[
    {id:1,name:'القاهرة الكبرى وضواحيها',sup:{alw:0,sahr:80},tech:{alw:0,sahr:70}},
    {id:2,name:'الدلتا والإسكندرية ومدن القناة وبني سويف',sup:{alw:160,sahr:60},tech:{alw:140,sahr:50}},
    {id:3,name:'الساحل الشمالي والوجه القبلي',sup:{alw:180,sahr:60},tech:{alw:160,sahr:50}},
    {id:4,name:'البحر الأحمر وسيناء والواحات ومناطق البترول',sup:{alw:200,sahr:60},tech:{alw:180,sahr:50}}
  ];
  var CACHE=null,CACHEAT=0;
  function load(force){
    if(CACHE&&!force&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){
      if(!r||!r.ok)throw new Error('read');
      CACHE={ver:r.ver,data:r.data};CACHEAT=Date.now();return CACHE;
    });
  }
  function schedule(data){
    var st=(data.c||{}).settings||{};
    var cfg=st.main&&st.main.egAllow;
    var out=[];
    ZONES.forEach(function(z,i){
      var c=(cfg&&cfg[z.id])||{};
      out.push({id:z.id,name:z.name,
        sup:{alw:c.sup&&c.sup.alw!=null?+c.sup.alw:z.sup.alw,sahr:c.sup&&c.sup.sahr!=null?+c.sup.sahr:z.sup.sahr},
        tech:{alw:c.tech&&c.tech.alw!=null?+c.tech.alw:z.tech.alw,sahr:c.tech&&c.tech.sahr!=null?+c.tech.sahr:z.tech.sahr}});
    });
    return out;
  }
  function saveSchedule(sch){
    return load(true).then(function(c){
      var data=c.data,st=Object.assign({},(data.c||{}).settings||{});
      var main=Object.assign({},st.main||{});
      var obj={};
      sch.forEach(function(z){obj[z.id]={sup:{alw:+z.sup.alw,sahr:+z.sup.sahr},tech:{alw:+z.tech.alw,sahr:+z.tech.sahr}}});
      main.egAllow=obj;st.main=main;
      var nd={c:Object.assign({},data.c||{}),d:Object.assign({},data.d||{})};
      nd.c.settings=st;
      return rpc('att_put',{p_token:tok(),p_data:nd,p_ver:c.ver}).then(function(p){
        if(!p||!p.ok)throw new Error((p&&p.err)||'put');
        CACHE=null;return true;
      });
    });
  }
  function saveEmp(code,fields){
    return load(true).then(function(c){
      var data=c.data,emps=Object.assign({},(data.c||{}).employees||{}),hit=null;
      Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))hit=k});
      if(!hit)throw new Error('no-emp');
      emps[hit]=Object.assign({},emps[hit]);
      Object.keys(fields).forEach(function(f){
        var v=fields[f];
        if(v===''||v==null)delete emps[hit][f];else emps[hit][f]=v;
      });
      var nd={c:Object.assign({},data.c||{}),d:Object.assign({},data.d||{})};
      nd.c.employees=emps;
      return rpc('att_put',{p_token:tok(),p_data:nd,p_ver:c.ver}).then(function(p){
        if(!p||!p.ok)throw new Error((p&&p.err)||'put');
        CACHE=null;return true;
      });
    });
  }
  function catOf(e){
    var s=String((e&&(e.pos||e.job))||'');
    if(/supervisor|مشرف/i.test(s))return 'sup';
    if(/engineer|head|manager|chief|مدير|رئيس|مهندس/i.test(s))return 'out';
    return 'tech';
  }
  function emps(){
    var out=[];
    try{
      var S=window.__S||{},em=S.emps||{};
      if(!Object.keys(em).length){var st=(window.__ik&&window.__ik.ST)||{};em=(st.c&&st.c.employees)||{}}
      Object.keys(em).forEach(function(k){var e=em[k];if(e&&e.code!=null&&e.active!==false)out.push(e)});
      out.sort(__cc);
    }catch(e){}
    return out;
  }
  function punchDays(code,m){
    var n=0;
    try{
      var S=window.__S||{},pk=S.punchDocs||{};
      Object.keys(pk).forEach(function(d){
        if(!m||String(d).slice(0,7)!==m)return;
        var items=(pk[d]||{}).items||[];
        for(var i=0;i<items.length;i++){var p=String(items[i]).split('@');if(p[0]===String(code)&&p[2]==='I'){n++;break}}
      });
    }catch(e){}
    return n;
  }
  /* ---------- settings card ---------- */
  function schCard(sch){
    var p=document.getElementById('p-setup');if(!p)return;
    var card=document.getElementById('egAllowSch');
    if(!card){
      card=document.createElement('div');card.id='egAllowSch';
      card.style.cssText='margin:16px 0;background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl;color:#12293f';
      p.appendChild(card);
    }
    var th='style="background:#f4f7fb;padding:7px;text-align:right;font-size:12px;color:#41546b"';
    var td='style="border-bottom:1px solid #f1f4f8;padding:6px;font-size:12.5px;color:#12293f"';
    var inp=function(z,cat,f){
      return '<input type="number" min="0" step="1" data-z="'+z.id+'" data-cat="'+cat+'" data-f="'+f+'" value="'+z[cat][f]+'" style="width:100%;box-sizing:border-box;border:1px solid #cdd7e3;border-radius:8px;padding:6px 8px;font:inherit;font-size:13px">';
    };
    var h='<h2 style="margin:0 0 4px;font-size:15.5px;color:#0b2136">لائحة بدلات الإعاشة والسهر</h2>'
      +'<p style="margin:0 0 10px;font-size:12px;color:#5c6b7f">القيم لكل يوم حضور. مشرف: Supervisor فقط. فني: باقي الوظائف. المهندسين ورؤساء الأقسام (Engineer / Head / Manager) خارج اللائحة — مالهمش بدل.</p>';
    var lb='font-size:11.5px;color:#5c6b7f;display:block;margin-bottom:2px';
    sch.forEach(function(z){
      h+='<div style="border-bottom:1px solid #eef2f7;padding:8px 0">'
        +'<div style="font-weight:700;font-size:12.5px;color:#0b2136">'+z.id+'. '+esc(z.name)+'</div>'
        +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px">'
        +'<div><span style="'+lb+'">إعاشة مشرف</span>'+inp(z,'sup','alw')+'</div>'
        +'<div><span style="'+lb+'">سهر مشرف</span>'+inp(z,'sup','sahr')+'</div>'
        +'<div><span style="'+lb+'">إعاشة فني</span>'+inp(z,'tech','alw')+'</div>'
        +'<div><span style="'+lb+'">سهر فني</span>'+inp(z,'tech','sahr')+'</div>'
        +'</div></div>';
    });
    h+='<div style="margin-top:10px"><button type="button" id="egAllowSchSave" style="background:#0b2136;color:#fff;border:0;border-radius:10px;padding:8px 16px;font:inherit;font-size:13px;cursor:pointer">حفظ اللائحة</button> <span id="egAllowSchMsg" style="font-size:12px;color:#2e7d32"></span></div>';
    card.innerHTML=h;
    var btn=document.getElementById('egAllowSchSave');
    if(btn)btn.addEventListener('click',function(){
      var out=JSON.parse(JSON.stringify(sch));
      [].forEach.call(card.querySelectorAll('input[data-z]'),function(i){
        var z=out.filter(function(x){return String(x.id)===i.getAttribute('data-z')})[0];
        if(z)z[i.getAttribute('data-cat')][i.getAttribute('data-f')]=num(i.value);
      });
      saveSchedule(out).then(function(){
        var m=document.getElementById('egAllowSchMsg');if(m)m.textContent='تم الحفظ';
        CACHE=null;setTimeout(function(){var m2=document.getElementById('egAllowSchMsg');if(m2)m2.textContent=''},2500);
        render(true);
      }).catch(function(){var m=document.getElementById('egAllowSchMsg');if(m){m.style.color='#b03030';m.textContent='تعذر الحفظ'}});
    });
  }
  /* ---------- monthly card ---------- */
  var SCH=[];
  function allowCard(sch){
    var p=document.getElementById('p-monthly');if(!p)return;
    var card=document.getElementById('egAllowCard2');
    if(!card){
      card=document.createElement('div');card.id='egAllowCard2';
      card.style.cssText='margin:16px 0;background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl;color:#12293f';
      p.appendChild(card);
    }
    var mmEl=document.getElementById('mMonth');if(mmEl&&!mmEl.value){var d0=new Date();mmEl.value=d0.getFullYear()+'-'+pad(d0.getMonth()+1)}
    var mv=mmEl?mmEl.value:'';
    var narrow=(window.innerWidth||1200)<700;
    var th='style="background:#f4f7fb;padding:7px;text-align:right;white-space:nowrap;font-size:12px;color:#41546b"';
    var td='style="border-bottom:1px solid #f1f4f8;padding:6px;white-space:nowrap;font-size:12.5px;color:#12293f"';
    var selS='border:1px solid #cdd7e3;border-radius:8px;padding:2px 4px;font:inherit;font-size:12px';
    var inpS='width:76px;border:1px solid #cdd7e3;border-radius:8px;padding:3px 6px;font:inherit;font-size:12px';
    var head='<h2 style="margin:0 0 4px;font-size:15.5px;color:#0b2136">الإعاشة والسهر (لائحة)</h2>'
      +'<p style="margin:0 0 10px;font-size:12px;color:#5c6b7f">القيمة من لائحة البدلات حسب منطقة الموظف وفئته. تقدر تعدّل قيمة أي موظف استثناءً.</p>';
    var rowsHtml=[],stackHtml=[],totA=0,totS=0,totO=0;
    function PK(){var S=window.__S||{};if(S.punchDocs&&Object.keys(S.punchDocs).length)return S.punchDocs;
      var st=(window.__ik&&window.__ik.ST)||{},out={};try{Object.keys(st.d||{}).forEach(function(k){if(k.indexOf('punches/')===0)out[k.slice(8)]=st.d[k]})}catch(e){}
      return out}
    var endHM=((window.stCfg&&window.stCfg().end)||'16:00');var _em=String(endHM).split(':');var endMin=(+_em[0]||16)*60+(+_em[1]||0);
    emps().forEach(function(e){try{
      var code=String(e.code);
      var zid=+e.zone||0;
      var cat=(e.cat==='sup'||e.cat==='tech'||e.cat==='out')?e.cat:catOf(e);
      var z=sch.filter(function(x){return x.id===zid})[0]||null;
      var baseAlw=(z&&cat!=='out')?z[cat].alw:0, baseSahr=(z&&cat!=='out')?z[cat].sahr:0;
      var alw=e.alw!=null?+e.alw:baseAlw, sahr=e.sahr!=null?+e.sahr:baseSahr;
      var rate=10;
      var PKD=PK(),HADJ=(window.__S&&window.__S.hadj)||((window.__ik&&window.__ik.ST&&window.__ik.ST.c&&window.__ik.ST.c.hadj)||{});
      function toMinL(t){var m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):null}
      function dayTimes(cd,ds){
        var items=((PKD[ds]||{}).items)||[],ins=[],outs=[];
        for(var i=0;i<items.length;i++){var p=String(items[i]).split('@');if(p[0]!==String(cd))continue;var m=toMinL(p[1]);if(m==null)continue;if(p[2]==='I')ins.push(m);else if(p[2]==='O')outs.push(m)}
        var h=HADJ[String(cd)+'_'+ds];
        if(h&&typeof h.mins==='number'&&h.status!=='pending'&&h.status!=='rejected'){if(h.tin&&!ins.length)ins.push(toMinL(h.tin));if(h.tout&&!outs.length)outs.push(toMinL(h.tout))}
        if(!ins.length&&!outs.length)return null;
        return {in:ins.length?Math.min.apply(null,ins):null,out:outs.length?Math.max.apply(null,outs):null};
      }
      var alwDays=0,sahrDays=0,otMin=0;
      (function(){var pp=String(mv||'').split('-'),y=+pp[0],m=+pp[1];if(!y||!m)return;var last=new Date(y,m,0).getDate();
        for(var dd=1;dd<=last;dd++){var ds=y+'-'+('0'+m).slice(-2)+'-'+('0'+dd).slice(-2);
          var tt=dayTimes(code,ds);if(!tt)continue;
          alwDays+=1;
          if(tt.out!=null){var night=Math.max(0,tt.out-endMin);sahrDays+=Math.min(night,180)/180}
          if(tt.in!=null&&tt.out!=null&&tt.out>tt.in)otMin+=Math.max(0,(tt.out-tt.in)-480);
        }})();
      alwDays=Math.round(alwDays*100)/100;sahrDays=Math.round(sahrDays*100)/100;
      var days=alwDays;
      var ta=alwDays*alw, ts=sahrDays*sahr, totOt=otMin/60*rate;totA+=ta;totS+=ts;totO+=totOt;
      var zopt='<option value="">—</option>'+sch.map(function(x){return '<option value="'+x.id+'"'+(x.id===zid?' selected':'')+'>'+x.id+'</option>'}).join('');
      var zoneSel='<select data-ecode="'+esc(code)+'" data-ef="zone" style="min-width:64px;'+selS+'">'+zopt+'</select>';
      var catSel='<select data-ecode="'+esc(code)+'" data-ef="cat" style="min-width:104px;'+selS+'">'
        +'<option value="sup"'+(cat==='sup'?' selected':'')+'>مشرف</option>'
        +'<option value="tech"'+(cat==='tech'?' selected':'')+'>فني</option>'
        +'<option value="out"'+(cat==='out'?' selected':'')+'>خارج اللائحة</option></select>';
      var alwIn='<input type="number" min="0" step="1" data-ecode="'+esc(code)+'" data-ef="alw" value="'+alw+'" style="'+inpS+'">';
      var sahrIn='<input type="number" min="0" step="1" data-ecode="'+esc(code)+'" data-ef="sahr" value="'+sahr+'" style="'+inpS+'">';
      rowsHtml.push('<tr><td '+td+'>'+esc(e.name||'')+'</td><td '+td+'>'+esc(code)+'</td><td '+td+'>'+days+'</td>'
        +'<td '+td+'>'+zoneSel+'</td><td '+td+'>'+catSel+'</td>'
        +'<td '+td+'>'+alwIn+'</td><td '+td+'>'+ta.toFixed(2)+'</td>'
        +'<td '+td+'>'+sahrIn+'</td><td '+td+'>'+ts.toFixed(2)+'</td>'
        +'<td '+td+'>'+Math.floor(otMin/60)+':'+('0'+(otMin%60)).slice(-2)+'</td><td '+td+'>'+totOt.toFixed(2)+'</td>'
        +'<td '+td+'><b>'+(ta+ts+totOt).toFixed(2)+'</b></td></tr>');
      stackHtml.push('<div style="border-bottom:1px solid #eef2f7;padding:8px 0">'
        +'<div style="font-size:12.5px"><b>'+esc(e.name||'')+'</b> · <span style="color:#5c6b7f">'+esc(code)+'</span> · أيام <b>'+days+'</b></div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px">'
        +'<span style="font-size:11.5px;color:#5c6b7f">المنطقة</span>'+zoneSel
        +'<span style="font-size:11.5px;color:#5c6b7f">الفئة</span>'+catSel+'</div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px">'
        +'<span style="font-size:11.5px;color:#5c6b7f">إعاشة/يوم</span>'+alwIn+'<span style="font-size:12px">= '+ta.toFixed(2)+'</span>'
        +'<span style="font-size:11.5px;color:#5c6b7f;margin-inline-start:8px">سهر/يوم</span>'+sahrIn+'<span style="font-size:12px">= '+ts.toFixed(2)+'</span></div>'
        +'<div style="margin-top:6px;font-size:12.5px">إضافي: '+Math.floor(otMin/60)+':'+('0'+(otMin%60)).slice(-2)+' = <b>'+totOt.toFixed(2)+'</b></div>'
        +'<div style="margin-top:4px;font-size:12.5px">الإجمالي: <b>'+(ta+ts+totOt).toFixed(2)+'</b></div></div>');
    }catch(err){}});
    var h=head;
    if(narrow){
      h+='<div>'+stackHtml.join('')+'</div>'
        +'<div style="margin-top:10px;padding:8px;background:#f4f7fb;border-radius:10px;font-size:13px"><b>الإجمالي:</b> إعاشة <b>'+totA.toFixed(2)+'</b> · سهر <b>'+totS.toFixed(2)+'</b> · إضافي <b>'+totO.toFixed(2)+'</b> · المجموع <b>'+(totA+totS+totO).toFixed(2)+'</b></div>';
    }else{
      h+='<div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>'
        +'<th '+th+'>الموظف</th><th '+th+'>الكود</th><th '+th+'>أيام</th><th '+th+'>المنطقة</th><th '+th+'>الفئة</th>'
        +'<th '+th+'>إعاشة/يوم</th><th '+th+'>إجمالي الإعاشة</th><th '+th+'>سهر/يوم</th><th '+th+'>إجمالي السهر</th><th '+th+'>ساعات الإضافي</th><th '+th+'>قيمة الإضافي</th><th '+th+'>الإجمالي</th>'
        +'</tr></thead><tbody>'+rowsHtml.join('')
        +'<tr><td '+td+' colspan="6"><b>الإجمالي</b></td><td '+td+'><b>'+totA.toFixed(2)+'</b></td><td '+td+'></td><td '+td+'><b>'+totS.toFixed(2)+'</b></td><td '+td+'></td><td '+td+'><b>'+totO.toFixed(2)+'</b></td><td '+td+'><b>'+(totA+totS+totO).toFixed(2)+'</b></td></tr>'
        +'</tbody></table></div>';
    }
    card.innerHTML=h;
    [].forEach.call(card.querySelectorAll('[data-ecode]'),function(el){
      el.addEventListener('change',function(){
        var code=el.getAttribute('data-ecode'),f=el.getAttribute('data-ef'),v=el.value;
        var fields={};fields[f]=(f==='zone')?num(v):(f==='cat'?v:num(v));
        if(f==='zone'&&!v)fields[f]='';
        saveEmp(code,fields).then(function(){
          try{toast('تم الحفظ')}catch(e){}
          CACHE=null;setTimeout(function(){render(true)},250);
        }).catch(function(){try{toast('تعذر الحفظ')}catch(e){}});
      });
    });
  }

  function render(force){
    load(force).then(function(c){
      SCH=schedule(c.data);
      try{var old=document.getElementById('egAllowCard');if(old)old.style.display='none'}catch(e){}
      schCard(SCH);allowCard(SCH);
    }).catch(function(){});
  }
  function boot(){render(false);setInterval(function(){render(false)},4000);document.addEventListener('click',function(){setTimeout(function(){render(false)},600)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egAllow3Js */
/* ===== Egypt: لائحة البدلات + المحافظة (لكل شهر) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function num(v){var n=parseFloat(String(v==null?'':v).replace(/[^\d.\-]/g,''));return isFinite(n)?n:0}

  var G22=['القاهرة','الجيزة','القليوبية','الإسكندرية','البحيرة','الغربية','المنوفية','كفر الشيخ','الدقهلية','الشرقية','دمياط','بورسعيد','الإسماعيلية','السويس','بني سويف','مطروح','الفيوم','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','جنوب سيناء','شمال سيناء','الوادي الجديد'];
  var DEFMAP={'القاهرة':1,'الجيزة':1,'القليوبية':1,'الإسكندرية':2,'البحيرة':2,'الغربية':2,'المنوفية':2,'كفر الشيخ':2,'الدقهلية':2,'الشرقية':2,'دمياط':2,'بورسعيد':2,'الإسماعيلية':2,'السويس':2,'بني سويف':2,'مطروح':3,'الفيوم':3,'المنيا':3,'أسيوط':3,'سوهاج':3,'قنا':3,'الأقصر':3,'أسوان':3,'البحر الأحمر':4,'جنوب سيناء':4,'شمال سيناء':4,'الوادي الجديد':4};
  var ZONES=[
    {id:1,name:'القاهرة الكبرى وضواحيها',sup:{alw:0,sahr:80},tech:{alw:0,sahr:70}},
    {id:2,name:'الدلتا والإسكندرية ومدن القناة وبني سويف',sup:{alw:160,sahr:60},tech:{alw:140,sahr:50}},
    {id:3,name:'الساحل الشمالي والوجه القبلي',sup:{alw:180,sahr:60},tech:{alw:160,sahr:50}},
    {id:4,name:'البحر الأحمر وسيناء والواحات ومناطق البترول',sup:{alw:200,sahr:60},tech:{alw:180,sahr:50}}
  ];
  var CACHE=null,CACHEAT=0;
  function load(force){
    if(CACHE&&!force&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){
      if(!r||!r.ok)throw new Error('read');
      CACHE={ver:r.ver,data:r.data};CACHEAT=Date.now();return CACHE;
    });
  }
  function putData(c,mut){
    var data=c.data;
    var nd={c:Object.assign({},data.c||{}),d:Object.assign({},data.d||{})};
    mut(nd);
    return rpc('att_put',{p_token:tok(),p_data:nd,p_ver:c.ver}).then(function(p){
      if(!p||!p.ok)throw new Error((p&&p.err)||'put');
      CACHE=null;return true;
    });
  }
  function saveEmpMany(fn){
    return load(true).then(function(c){
      var emps=Object.assign({},(c.data.c||{}).employees||{});
      fn(emps);
      return putData(c,function(nd){nd.c.employees=emps});
    });
  }
  function saveSettings(fn){
    return load(true).then(function(c){
      var st=Object.assign({},(c.data.c||{}).settings||{});
      fn(st);
      return putData(c,function(nd){nd.c.settings=st});
    });
  }
  function cfgOf(data){
    var st=(data.c||{}).settings||{},main=st.main||{};
    var sch={},map=Object.assign({},DEFMAP);
    if(main.egAllow)Object.keys(main.egAllow).forEach(function(k){sch[k]=main.egAllow[k]});
    if(main.egGovMap)Object.keys(main.egGovMap).forEach(function(g){map[g]=+main.egGovMap[g]||0});
    return {sch:sch,map:map};
  }
  function zoneCfg(cfg,id){
    var base=ZONES.filter(function(z){return z.id===id})[0];
    var o=cfg.sch[id]||{};
    return {id:id,name:base?base.name:'',
      sup:{alw:o.sup&&o.sup.alw!=null?+o.sup.alw:(base?base.sup.alw:0),sahr:o.sup&&o.sup.sahr!=null?+o.sup.sahr:(base?base.sup.sahr:0)},
      tech:{alw:o.tech&&o.tech.alw!=null?+o.tech.alw:(base?base.tech.alw:0),sahr:o.tech&&o.tech.sahr!=null?+o.tech.sahr:(base?base.tech.sahr:0)}};
  }
  function catOf(e){
    var s=String((e&&(e.pos||e.job))||'');
    if(/supervisor|مشرف/i.test(s))return 'sup';
    if(/engineer|head|manager|chief|مدير|رئيس|مهندس/i.test(s))return 'out';
    return 'tech';
  }
  function govOf(e,mv){
    try{
      var m=(e&&e.govM)||{};
      if(m&&m[mv])return String(m[mv]);
      if(e&&e.gov)return String(e.gov);
    }catch(x){}
    return '';
  }
  function emps(){
    var out=[];
    try{
      var S=window.__S||{},em=S.emps||{};
      Object.keys(em).forEach(function(k){var e=em[k];if(e&&e.code!=null&&e.active!==false)out.push(e)});
      out.sort(__cc);
    }catch(e){}
    return out;
  }
  function punchDays(code,m){
    var n=0;
    try{
      var S=window.__S||{},pk=S.punchDocs||{};
      Object.keys(pk).forEach(function(d){
        if(!m||String(d).slice(0,7)!==m)return;
        var items=(pk[d]||{}).items||[];
        for(var i=0;i<items.length;i++){var p=String(items[i]).split('@');if(p[0]===String(code)&&p[2]==='I'){n++;break}}
      });
    }catch(e){}
    return n;
  }
  function govSelect(code,val){
    return '<select data-ecode="'+esc(code)+'" data-ef="gov" style="min-width:118px;border:1px solid #cdd7e3;border-radius:8px;padding:2px 4px;font:inherit;font-size:12px">'
      +'<option value="">—</option>'+G22.map(function(g){return '<option value="'+esc(g)+'"'+(g===val?' selected':'')+'>'+esc(g)+'</option>'}).join('')+'</select>';
  }
  function monthVal(){
    var el=document.getElementById('mMonth');
    if(el&&!el.value){var d0=new Date();el.value=d0.getFullYear()+'-'+pad(d0.getMonth()+1)}
    return el?el.value:'';
  }
  /* ---------- settings ---------- */
  function settingsCard(cfg){
    var p=document.getElementById('p-setup');if(!p)return;
    var card=document.getElementById('egAllowSch3');
    if(!card){
      card=document.createElement('div');card.id='egAllowSch3';
      card.style.cssText='margin:16px 0;background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl;color:#12293f';
      p.appendChild(card);
    }
    var lb='font-size:11.5px;color:#5c6b7f;display:block;margin-bottom:2px';
    var inp=function(z,cat,f){
      return '<input type="number" min="0" step="1" data-z="'+z.id+'" data-cat="'+cat+'" data-f="'+f+'" value="'+z[cat][f]+'" style="width:100%;box-sizing:border-box;border:1px solid #cdd7e3;border-radius:8px;padding:6px 8px;font:inherit;font-size:13px">';
    };
    var h='<h2 style="margin:0 0 4px;font-size:15.5px;color:#0b2136">لائحة بدلات الإعاشة والسهر</h2>'
      +'<p style="margin:0 0 10px;font-size:12px;color:#5c6b7f">القيم لكل يوم حضور. مشرف: Supervisor فقط. فني: باقي الوظائف. المهندسين ورؤساء الأقسام خارج اللائحة.</p>';
    ZONES.forEach(function(base){
      var z=zoneCfg(cfg,base.id);
      var sum='مشرف '+z.sup.alw+'/'+z.sup.sahr+' · فني '+z.tech.alw+'/'+z.tech.sahr;
      h+='<div style="border:1px solid #e6edf5;border-radius:12px;margin:8px 0;background:#fff;overflow:hidden">'
        +'<div role="button" tabindex="0" data-accbtn="'+z.id+'" style="display:flex;align-items:center;gap:8px;padding:11px 12px;cursor:pointer;background:#f7fafd">'
        +'<span style="font-weight:700;font-size:13px;color:#0b2136;flex:1">'+z.id+'. '+esc(z.name)+'</span>'
        +'<span data-accsum="'+z.id+'" style="font-size:11.5px;color:#5c6b7f;white-space:nowrap">'+sum+'</span>'
        +'<span data-accarr="'+z.id+'" style="font-size:11px;color:#0b2136">▾</span></div>'
        +'<div data-accbody="'+z.id+'" style="display:none;padding:10px 12px;border-top:1px solid #eef2f7">'
        +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px">'
        +'<div><span style="'+lb+'">إعاشة مشرف</span>'+inp(z,'sup','alw')+'</div>'
        +'<div><span style="'+lb+'">سهر مشرف</span>'+inp(z,'sup','sahr')+'</div>'
        +'<div><span style="'+lb+'">إعاشة فني</span>'+inp(z,'tech','alw')+'</div>'
        +'<div><span style="'+lb+'">سهر فني</span>'+inp(z,'tech','sahr')+'</div></div></div></div>';
    });
    h+='<div style="position:sticky;bottom:0;background:#fff;padding:10px 0 4px;border-top:1px solid #eef2f7;margin-top:10px"><button type="button" id="egAllowSch3Save" style="background:#0b2136;color:#fff;border:0;border-radius:10px;padding:8px 16px;font:inherit;font-size:13px;cursor:pointer">حفظ اللائحة</button> <span id="egAllowSch3Msg" style="font-size:12px;color:#2e7d32"></span></div>';
    h+='<h3 style="margin:18px 0 4px;font-size:14px;color:#0b2136">ربط المحافظات بالمناطق</h3>'
      +'<p style="margin:0 0 8px;font-size:12px;color:#5c6b7f">كل محافظة وأمامها المنطقة التي تُحتسب عليها.</p>'
      +'<div style="margin-top:2px">';
    G22.forEach(function(g){
      var zid=cfg.map[g]||0;
      var cnt0=zid?'· 1 منطقة':'· غير مربوطة';
      h+='<div data-govwrap="'+esc(g)+'" style="border:1px solid #e6edf5;border-radius:10px;margin:6px 0;background:#fff;overflow:hidden">'
        +'<div role="button" tabindex="0" data-govbtn="'+esc(g)+'" style="display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;background:#f7fafd">'
        +'<span style="font-weight:700;font-size:13px;color:#0b2136;flex:1">'+esc(g)+'</span>'
        +'<span data-govcnt="'+esc(g)+'" style="font-size:11.5px;color:#5c6b7f;white-space:nowrap">'+cnt0+'</span>'
        +'<span data-govarr="'+esc(g)+'" style="font-size:11px;color:#0b2136;min-width:10px;text-align:center">▸</span></div>'
        +'<div data-govbody="'+esc(g)+'" style="display:none;padding:10px 12px;border-top:1px solid #eef2f7">'
        +'<span style="'+lb+'">المنطقة</span><select data-gov="'+esc(g)+'" style="width:100%;box-sizing:border-box;border:1px solid #cdd7e3;border-radius:8px;padding:5px 6px;font:inherit;font-size:12.5px">'
        +'<option value="0"'+(zid===0?' selected':'')+'>—</option>'
        +[1,2,3,4].map(function(z){return '<option value="'+z+'"'+(zid===z?' selected':'')+'>منطقة '+z+'</option>'}).join('')
        +'</select></div></div>';
    });
    h+='</div><div style="margin-top:10px"><button type="button" id="egAllowMapSave" style="background:#0b2136;color:#fff;border:0;border-radius:10px;padding:8px 16px;font:inherit;font-size:13px;cursor:pointer">حفظ الربط</button> <span id="egAllowMapMsg" style="font-size:12px;color:#2e7d32"></span></div>';
    card.innerHTML=h;
    window.__egGovOpen=window.__egGovOpen||{};
    function egGovApply(){
      var c=document.getElementById('egAllowSch3');if(!c)return;
      [].forEach.call(c.querySelectorAll('[data-govbody]'),function(b){
        var g=b.getAttribute('data-govbody');var open=!!(window.__egGovOpen||{})[g];
        var want=open?'block':'none';if(b.style.display!==want)b.style.display=want;
        var ar=c.querySelector('[data-govarr="'+g+'"]');if(ar){var ch=open?'▾':'▸';if(ar.textContent!==ch)ar.textContent=ch}
        var cnt=c.querySelector('[data-govcnt="'+g+'"]');var sel=b.querySelector('select[data-gov]');
        if(cnt&&sel){var t=(+sel.value||0)?'· 1 منطقة':'· غير مربوطة';if(cnt.textContent!==t)cnt.textContent=t}
      });
    }
    egGovApply();
    if(!window.__egGovBound){
      window.__egGovBound=1;
      document.addEventListener('click',function(e){
        var t=e.target;
        while(t&&t!==document.body&&!(t.getAttribute&&t.getAttribute('data-govbtn')))t=t.parentNode;
        if(!t||t===document.body||!t.getAttribute)return;
        var g=t.getAttribute('data-govbtn');if(!g)return;
        var was=!!(window.__egGovOpen||{})[g];
        if(was){window.__egGovOpen={}}else{var o={};o[g]=true;window.__egGovOpen=o}
        try{egGovApply()}catch(err){}
      },true);
    }
    if(!card.__govChg){card.__govChg=1;card.addEventListener('change',function(){try{egGovApply()}catch(e){}});card.addEventListener('input',function(){try{egGovApply()}catch(e){}})}
    window.__egAccOpen=window.__egAccOpen||{};
    function egAccApply(){
      var c=document.getElementById('egAllowSch3');if(!c)return;
      [].forEach.call(c.querySelectorAll('[data-accbody]'),function(b){
        var id=b.getAttribute('data-accbody');var open=!!(window.__egAccOpen||{})[id];
        var want=open?'block':'none';
        if(b.style.display!==want)b.style.display=want;
        var ar=c.querySelector('[data-accarr="'+id+'"]');if(ar){var ch=open?'▴':'▾';if(ar.textContent!==ch)ar.textContent=ch;}
        var sumEl=c.querySelector('[data-accsum="'+id+'"]');
        if(sumEl){var v={};[].forEach.call(b.querySelectorAll('input[data-z]'),function(i){var ct=i.getAttribute('data-cat'),f=i.getAttribute('data-f');v[ct]=v[ct]||{};v[ct][f]=num(i.value)});
          var txt='مشرف '+((v.sup&&v.sup.alw)||0)+'/'+((v.sup&&v.sup.sahr)||0)+' · فني '+((v.tech&&v.tech.alw)||0)+'/'+((v.tech&&v.tech.sahr)||0);
          if(sumEl.textContent!==txt)sumEl.textContent=txt;}
      });
    }
    egAccApply();
    if(!window.__egAccBound){
      window.__egAccBound=1;
      document.addEventListener('click',function(e){
        var t=e.target;while(t&&t!==document.body&&!(t.getAttribute&&t.getAttribute('data-accbtn')))t=t.parentNode;
        if(!t||t===document.body||!t.getAttribute)return;
        var id=t.getAttribute('data-accbtn');
        window.__egAccOpen=window.__egAccOpen||{};
        window.__egAccOpen[id]=!window.__egAccOpen[id];
        egAccApply();
      },true);
      document.addEventListener('input',function(){try{egAccApply()}catch(e){}},true);
      document.addEventListener('change',function(){try{egAccApply()}catch(e){}},true);
    }
    var b1=document.getElementById('egAllowSch3Save');
    if(b1)b1.addEventListener('click',function(){
      var out={};
      [].forEach.call(card.querySelectorAll('input[data-z]'),function(i){
        var zid=i.getAttribute('data-z'),cat=i.getAttribute('data-cat'),f=i.getAttribute('data-f');
        out[zid]=out[zid]||{sup:{alw:0,sahr:0},tech:{alw:0,sahr:0}};
        out[zid][cat][f]=num(i.value);
      });
      saveSettings(function(st){var main=Object.assign({},st.main||{});main.egAllow=out;st.main=main}).then(function(){
        var m=document.getElementById('egAllowSch3Msg');if(m)m.textContent='تم الحفظ';CACHE=null;setTimeout(function(){render(true)},200);
      }).catch(function(){var m=document.getElementById('egAllowSch3Msg');if(m){m.style.color='#b03030';m.textContent='تعذر الحفظ'}});
    });
    var b2=document.getElementById('egAllowMapSave');
    if(b2)b2.addEventListener('click',function(){
      var mp={};
      [].forEach.call(card.querySelectorAll('select[data-gov]'),function(s){mp[s.getAttribute('data-gov')]=+s.value||0});
      saveSettings(function(st){var main=Object.assign({},st.main||{});main.egGovMap=mp;st.main=main}).then(function(){
        var m=document.getElementById('egAllowMapMsg');if(m)m.textContent='تم الحفظ';CACHE=null;setTimeout(function(){render(true)},200);
      }).catch(function(){var m=document.getElementById('egAllowMapMsg');if(m){m.style.color='#b03030';m.textContent='تعذر الحفظ'}});
    });
  }
  /* ---------- monthly ---------- */
  var CHECKED={};
  function monthlyCard(cfg){
    var p=document.getElementById('p-monthly');if(!p)return;
    var card=document.getElementById('egAllowCard3');
    if(!card){
      card=document.createElement('div');card.id='egAllowCard3';
      card.style.cssText='margin:16px 0;background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:12px;direction:rtl;color:#12293f';
      p.appendChild(card);
    }
    var mv=monthVal();
    var narrow=(window.innerWidth||1200)<700;
    var th='style="background:#f4f7fb;padding:7px;text-align:right;white-space:nowrap;font-size:12px;color:#41546b"';
    var td='style="border-bottom:1px solid #f1f4f8;padding:6px;white-space:nowrap;font-size:12.5px;color:#12293f"';
    var inpS='width:76px;border:1px solid #cdd7e3;border-radius:8px;padding:3px 6px;font:inherit;font-size:12px';
    var head='<h2 style="margin:0 0 4px;font-size:15.5px;color:#0b2136">الإعاشة والسهر (لائحة)</h2>'
      +'<p style="margin:0 0 8px;font-size:12px;color:#5c6b7f">اختار محافظة الموظف لهذا الشهر — المنطقة والقيمة تطلع تلقائي. المحافظة بتتحفظ للشهر ده بس.</p>'
      +'<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px;padding:8px;background:#f7f9fc;border-radius:10px">'
      +'<span style="font-size:12px;color:#41546b">طبّق على المحددين:</span>'
      +'<select id="egBulkGov" style="min-width:130px;border:1px solid #cdd7e3;border-radius:8px;padding:4px 6px;font:inherit;font-size:12px"><option value="">اختر محافظة</option>'
      +G22.map(function(g){return '<option value="'+esc(g)+'">'+esc(g)+'</option>'}).join('')+'</select>'
      +'<button type="button" id="egBulkGo" style="background:#0b2136;color:#fff;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-size:12px;cursor:pointer">تطبيق</button>'
      +'<span id="egBulkMsg" style="font-size:12px;color:#2e7d32"></span></div>';
    var rowsHtml=[],stackHtml=[],totA=0,totS=0;
    emps().forEach(function(e){
      var code=String(e.code);
      var gov=govOf(e,mv);
      var zid=gov?(cfg.map[gov]||0):0;
      var cat=(e.cat==='sup'||e.cat==='tech'||e.cat==='out')?e.cat:catOf(e);
      var z=zid?zoneCfg(cfg,zid):null;
      var baseAlw=(z&&cat!=='out')?z[cat].alw:0, baseSahr=(z&&cat!=='out')?z[cat].sahr:0;
      var alw=e.alw!=null?+e.alw:baseAlw, sahr=e.sahr!=null?+e.sahr:baseSahr;
      var days=punchDays(code,mv);
      var ta=days*alw, ts=days*sahr;totA+=ta;totS+=ts;
      var catSel='<select data-ecode="'+esc(code)+'" data-ef="cat" style="min-width:104px;border:1px solid #cdd7e3;border-radius:8px;padding:2px 4px;font:inherit;font-size:12px">'
        +'<option value="sup"'+(cat==='sup'?' selected':'')+'>مشرف</option><option value="tech"'+(cat==='tech'?' selected':'')+'>فني</option><option value="out"'+(cat==='out'?' selected':'')+'>خارج اللائحة</option></select>';
      var alwIn='<input type="number" min="0" step="1" data-ecode="'+esc(code)+'" data-ef="alw" value="'+alw+'" style="'+inpS+'">';
      var sahrIn='<input type="number" min="0" step="1" data-ecode="'+esc(code)+'" data-ef="sahr" value="'+sahr+'" style="'+inpS+'">';
      var chk='<input type="checkbox" data-chk="'+esc(code)+'"'+(CHECKED[code]?' checked':'')+'>';
      rowsHtml.push('<tr><td '+td+'>'+chk+'</td><td '+td+'>'+esc(e.name||'')+'</td><td '+td+'>'+esc(code)+'</td><td '+td+'>'+days+'</td>'
        +'<td '+td+'>'+govSelect(code,gov)+'</td><td '+td+'>'+(zid?zid:'—')+'</td><td '+td+'>'+catSel+'</td>'
        +'<td '+td+'>'+alwIn+'</td><td '+td+'>'+ta.toFixed(2)+'</td>'
        +'<td '+td+'>'+sahrIn+'</td><td '+td+'>'+ts.toFixed(2)+'</td>'
        +'<td '+td+'><b>'+(ta+ts).toFixed(2)+'</b></td></tr>');
      stackHtml.push('<div style="border-bottom:1px solid #eef2f7;padding:8px 0">'
        +'<div style="display:grid;grid-template-columns:24px 1fr;gap:6px;align-items:center;font-size:12.5px">'+chk+'<b style="text-align:right;line-height:1.35">'+esc(e.name||'')+'</b></div>'
        +'<div style="text-align:right;color:#5c6b7f;font-size:11.5px;margin:3px 26px 0 0">'+esc(code)+' · أيام <b style="color:#0f2b46">'+days+'</b></div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px">'
        +'<span style="font-size:11.5px;color:#5c6b7f">المحافظة</span>'+govSelect(code,gov)
        +'<span style="font-size:11.5px;color:#5c6b7f">المنطقة</span><b style="font-size:12.5px">'+(zid?zid:'—')+'</b>'
        +'<span style="font-size:11.5px;color:#5c6b7f">الفئة</span>'+catSel+'</div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px">'
        +'<span style="font-size:11.5px;color:#5c6b7f">إعاشة/يوم</span>'+alwIn+'<span style="font-size:12px">= '+ta.toFixed(2)+'</span>'
        +'<span style="font-size:11.5px;color:#5c6b7f;margin-inline-start:8px">سهر/يوم</span>'+sahrIn+'<span style="font-size:12px">= '+ts.toFixed(2)+'</span></div>'
        +'<div style="margin-top:6px;font-size:12.5px">الإجمالي: <b>'+(ta+ts).toFixed(2)+'</b></div></div>');
    });
    var h=head;
    if(narrow){
      h+='<div>'+stackHtml.join('')+'</div>'
        +'<div style="margin-top:10px;padding:8px;background:#f4f7fb;border-radius:10px;font-size:13px"><b>الإجمالي:</b> إعاشة <b>'+totA.toFixed(2)+'</b> · سهر <b>'+totS.toFixed(2)+'</b> · المجموع <b>'+(totA+totS).toFixed(2)+'</b></div>';
    }else{
      h+='<div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>'
        +'<th '+th+'></th><th '+th+'>الموظف</th><th '+th+'>الكود</th><th '+th+'>أيام</th><th '+th+'>المحافظة</th><th '+th+'>المنطقة</th><th '+th+'>الفئة</th>'
        +'<th '+th+'>إعاشة/يوم</th><th '+th+'>إجمالي الإعاشة</th><th '+th+'>سهر/يوم</th><th '+th+'>إجمالي السهر</th><th '+th+'>الإجمالي</th>'
        +'</tr></thead><tbody>'+rowsHtml.join('')
        +'<tr><td '+td+' colspan="8"><b>الإجمالي</b></td><td '+td+'><b>'+totA.toFixed(2)+'</b></td><td '+td+'></td><td '+td+'><b>'+totS.toFixed(2)+'</b></td><td '+td+'><b>'+(totA+totS).toFixed(2)+'</b></td></tr>'
        +'</tbody></table></div>';
    }
    card.innerHTML=h;
    [].forEach.call(card.querySelectorAll('[data-chk]'),function(c){
      c.addEventListener('change',function(){CHECKED[c.getAttribute('data-chk')]=c.checked});
    });
    [].forEach.call(card.querySelectorAll('[data-ecode]'),function(el){
      el.addEventListener('change',function(){
        var code=el.getAttribute('data-ecode'),f=el.getAttribute('data-ef'),v=el.value;
        if(f==='gov'){
          saveEmpMany(function(emps){
            var hit=null;Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))hit=k});
            if(!hit)return;
            var e=Object.assign({},emps[hit]);
            var gm=Object.assign({},e.govM||{});
            if(v)gm[mv]=v;else delete gm[mv];
            e.govM=gm;
            emps[hit]=e;
          }).then(function(){try{toast('تم الحفظ')}catch(e){};CACHE=null;setTimeout(function(){render(true)},250)})
            .catch(function(){try{toast('تعذر الحفظ')}catch(e){}});
          return;
        }
        saveEmpMany(function(emps){
          var hit=null;Object.keys(emps).forEach(function(k){if(String((emps[k]||{}).code)===String(code))hit=k});
          if(!hit)return;
          var e=Object.assign({},emps[hit]);
          if(f==='cat'){if(v==='sup'||v==='tech'||v==='out')e.cat=v;else delete e.cat}
          else if(f==='alw'||f==='sahr'){e[f]=num(v)}
          emps[hit]=e;
        }).then(function(){try{toast('تم الحفظ')}catch(e){};CACHE=null;setTimeout(function(){render(true)},250)})
          .catch(function(){try{toast('تعذر الحفظ')}catch(e){}});
      });
    });
    var bg=document.getElementById('egBulkGo');
    if(bg)bg.addEventListener('click',function(){
      var g=document.getElementById('egBulkGov').value;
      var codes=Object.keys(CHECKED).filter(function(k){return CHECKED[k]});
      if(!g||!codes.length){var m=document.getElementById('egBulkMsg');if(m){m.style.color='#b03030';m.textContent='اختار محافظة وحدد موظفين'};return}
      saveEmpMany(function(emps){
        Object.keys(emps).forEach(function(k){
          var e=emps[k];
          if(!e||codes.indexOf(String(e.code))<0)return;
          var ne=Object.assign({},e);var gm=Object.assign({},ne.govM||{});gm[mv]=g;ne.govM=gm;emps[k]=ne;
        });
      }).then(function(){
        var m=document.getElementById('egBulkMsg');if(m){m.style.color='#2e7d32';m.textContent='تم لـ'+codes.length+' موظف'}
        CACHE=null;setTimeout(function(){render(true)},250);
      }).catch(function(){var m=document.getElementById('egBulkMsg');if(m){m.style.color='#b03030';m.textContent='تعذر الحفظ'}});
    });
  }
  function render(force){
    load(force).then(function(c){
      var cfg=cfgOf(c.data);
      try{['egAllowCard','egAllowCard2','egAllowSch','egAllowSch2'].forEach(function(id){var o=document.getElementById(id);if(o)o.style.display='none'})}catch(e){}
      settingsCard(cfg);monthlyCard(cfg);
    }).catch(function(){});
  }
  function boot(){render(false);setInterval(function(){render(false)},5000);document.addEventListener('click',function(){setTimeout(function(){render(false)},700)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egNoDaily */
/* eg nodaily: Egypt only — hide every trace of daily-wage labour in the UI.
   Data is never touched. Saudi Arabia (COID!=='eg') is left exactly as is. */
(function(){
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var HIDE_NAV=['عمالة التوريد','حساب اليومية والسهر','فاتورة المقاول','العمالة الخارجية','كشف اليومية','المستخلصات','مستخلص'];
  var HIDE_TXT=['العمالة الخارجية','العمالة اليومية','كشف اليومية','إضافة عامل يومية','فورم عامل اليومية','فاتورة المقاول','المستخلص','مستخلص'];
  function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim()}
  function kill(el){if(el&&el.style.display!=='none'){el.style.display='none';el.setAttribute('data-egnd','1')}}
  function navKill(){
    var items=[].slice.call(document.querySelectorAll('.smIt,.navIt,a,button'));
    items.forEach(function(el){
      var t=txt(el);
      if(!t||t.length>40)return;
      var core=t.replace(/●|▾|\s/g,'');
      for(var i=0;i<HIDE_NAV.length;i++){
        if(core===HIDE_NAV[i].replace(/\s/g,'')||(core.indexOf('اليومية')>=0&&core.indexOf('التقرير')<0&&core.indexOf('الساعات')<0)){
          kill(el);return;
        }
      }
    });
  }
  function projKill(){
    [].slice.call(document.querySelectorAll('button,a[role=button],.btn')).forEach(function(el){
      var t=txt(el);if(!t||t.length>60)return;
      if(t.indexOf('المشروع')>=0||t.indexOf('المشاريع')>=0){kill(el)}
    });
    [].slice.call(document.querySelectorAll('.card,.esec')).forEach(function(c){
      var h=c.querySelector('h1,h2,h3,.esh,.ctl-sub');if(!h)return;
      var t=txt(h);if(!t||t.length>60)return;
      if(t.indexOf('المشاريع')>=0||t.indexOf('المشروع')>=0){kill(c)}
    });
  }
  function btnKill(){
    [].slice.call(document.querySelectorAll('button,a[role=button],.btn')).forEach(function(el){
      var t=txt(el);if(!t||t.length>40)return;
      for(var i=0;i<HIDE_TXT.length;i++){if(t.indexOf(HIDE_TXT[i])>=0){kill(el);return}}
    });
  }
  function optKill(){
    [].slice.call(document.querySelectorAll('select')).forEach(function(sel){
      [].slice.call(sel.options).forEach(function(o){
        var v=String(o.value||'').toLowerCase(),t=txt(o);
        if(v==='daily'||v==='ext'||t==='يومية'||t==='عامل يومية'||t.indexOf('عامل يومية')>=0||t==='عامل اليومية'){
          o.remove();
        }
      });
      if(sel.options.length&&sel.selectedIndex<0)sel.selectedIndex=0;
    });
  }
  function colKill(){
    var tables=[].slice.call(document.querySelectorAll('table'));
    tables.forEach(function(tb){
      var ths=[].slice.call(tb.querySelectorAll('thead th'));
      ths.forEach(function(th,idx){
        var t=txt(th);
        if(!(t==='اليومية'||t==='إجمالي اليوميات'||t==='يومية'||t==='سعر اليومية'||t.indexOf('اليوميات')>=0||t.indexOf('سعر اليومية')>=0))return;
        var box=tb.closest('.tablebox')||tb.parentNode;
        if(t.indexOf('اليوميات')>=0||t.indexOf('سعر اليومية')>=0){kill(box);return}
        kill(th);
        [].slice.call(tb.querySelectorAll('tbody tr')).forEach(function(tr){
          var c=tr.children[idx];if(c)kill(c);
        });
      });
    });
  }
  function cardKill(){
    /* settings cards / blocks whose heading is about daily labour */
    [].slice.call(document.querySelectorAll('.card,.esec,section')).forEach(function(c){
      var h=c.querySelector('h1,h2,h3,.esh,.ctl-sub');
      if(!h)return;
      var t=txt(h);if(!t||t.length>50)return;
      var bad=(t.indexOf('العمالة الخارجية')>=0)||(t.indexOf('عمالة التوريد')>=0)||(t.indexOf('المستخلص')>=0)||(t.indexOf('فاتورة المقاول')>=0)||(t.indexOf('كشف اليومية')>=0);
      if(bad&&c.tagName!=='SECTION'){kill(c)}
    });
  }
  function fieldKill(){
    ['ePay','eKind'].forEach(function(id){
      var s=document.getElementById(id);if(!s)return;
      var f=s.closest('.field')||s.closest('.esec');
      if(f)kill(f);
      var sec=s.closest('.esec');if(sec)kill(sec);
    });
  }
  function txtFix(){
    var el=document.getElementById('dhSub');
    if(el){var t=(el.textContent||'');if(t.indexOf('يومية')>=0){el.textContent=t.replace(/يومية\s*\+\s*سهر/g,'حضور + سهر').replace(/يومية/g,'حضور')}}
    [].slice.call(document.querySelectorAll('.muted,.pill,small')).forEach(function(e){
      if(!e.getClientRects().length)return;
      var t=(e.textContent||'').trim();
      if(t==='يومية'||t==='يومي'||t==='يومى'){e.textContent='معيّن'}
      else if(t.indexOf('يومية + سهر')>=0){e.textContent=t.replace('يومية + سهر','حضور + سهر')}
    });
  }
  function kpiKill(){
    [].slice.call(document.querySelectorAll('div,span,p,small,b,strong')).forEach(function(el){
      if(el.children.length)return;
      if(!el.getClientRects().length)return;
      var t=txt(el);
      if(t!=='إجمالي اليوميات'&&t!=='اليوميات'&&t.indexOf('إجمالي اليوميات')<0)return;
      var box=el.parentNode;
      if(box&&box!==document.body&&box.children.length<=3)kill(box);else kill(el);
    });
  }
  function misc(){
    /* contractor filter in the monthly report */
    [].slice.call(document.querySelectorAll('.field')).forEach(function(f){
      var l=f.querySelector('label');if(!l)return;
      var t=(l.textContent||'').replace(/\s+/g,' ').trim();
      if(t==='المقاول'||t==='المقاولون'||t.indexOf('المقاول')===0){kill(f);return}
      if(t.indexOf('المُصدرة')>=0||t.indexOf('المصدرة')>=0){kill(f);return}
      if(t==='نظام الحساب'||t==='الفئة'||t==='الفئه'){kill(f);return}
      if(t.indexOf('المشروع')>=0||t.indexOf('المشاريع')>=0){kill(f);return}
    });
    /* typo in the header strip */
    try{
      var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null,false),n;
      while((n=w.nextNode())){
        var pn=n.parentNode;
        if(!pn||/^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(pn.tagName))continue;
        var tv=n.nodeValue||'';
        if(tv.indexOf('تببيات')>=0)n.nodeValue=tv.replace(/تببيات/g,'تنبيهات');
      }
    }catch(e){}
    /* legacy manual day-rate columns in the employees table: rates now come from the schedule */
    var tb=document.getElementById('eTbl');
    if(tb){
      var ths=[].slice.call(tb.querySelectorAll('thead th'));
      ths.forEach(function(th,idx){
        var t=(th.textContent||'').replace(/\s+/g,' ').trim();
        if(t==='إعاشة/يوم'||t==='سهر/يوم'||t==='إعاشة / يوم'||t==='سهر / يوم'){
          kill(th);
          [].slice.call(tb.querySelectorAll('tbody tr')).forEach(function(tr){var c=tr.children[idx];if(c)kill(c)});
        }
      });
    }
  }
  function run(){try{navKill();btnKill();optKill();fieldKill();colKill();cardKill();txtFix();kpiKill();misc();projKill()}catch(e){}}
  var n=0,iv=setInterval(function(){run();if(++n>600)clearInterval(iv)},700);
  document.addEventListener('DOMContentLoaded',run);
  run();
})();

/* egLayout */
/* ===== Egypt: tidy the monthly-report filter bar and button row (grid, equal sizes) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  function $$(q,r){return [].slice.call((r||document).querySelectorAll(q))}
  function vis(e){return e&&e.getClientRects().length>0}
  var STYLE='#p-monthly .eg-grid-fields{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px 12px;align-items:end}'
   +'#p-monthly .eg-grid-fields>.field{margin:0!important;min-width:0}'
   +'#p-monthly .eg-grid-fields>.field>label{display:block;font-size:11.5px;color:#5c6b7f;margin:0 0 4px}'
   +'#p-monthly .eg-grid-fields>.field input,#p-monthly .eg-grid-fields>.field select{width:100%!important;box-sizing:border-box!important;height:38px}'
   +'#p-monthly .eg-grid-btns,#egBtnsRow{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:12px;width:100%!important}'
   +'#p-monthly .eg-grid-btns>button,#p-monthly .eg-grid-btns>.btn,#egBtnsRow>button,#egBtnsRow>.btn{height:40px;width:100%;margin:0!important;display:flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;font-size:13px}'
   +'@media(max-width:560px){#p-monthly .eg-grid-fields{grid-template-columns:1fr 1fr!important;gap:8px}'
   +'#p-monthly .eg-grid-btns{grid-template-columns:1fr 1fr!important;gap:8px}'
   +'#p-monthly .eg-grid-btns>button,#p-monthly .eg-grid-btns>.btn{height:38px;font-size:12px}}';
  function css(){if(document.getElementById('egLayoutCss'))return;var s=document.createElement('style');s.id='egLayoutCss';s.textContent=STYLE;document.head.appendChild(s)}
  function tidy(){
    var p=document.getElementById('p-monthly');
    if(!p||p.hidden)return;
    css();
    /* filter fields: group the .field elements that sit together in one row */
    var fields=$$('.field',p).filter(vis).filter(function(f){
      var l=f.querySelector('label');
      if(!l)return false;
      var t=(l.textContent||'').trim();
      return ['الشهر','الفترة','من يوم','إلى يوم'].indexOf(t)>=0;
    });
    if(fields.length){
      var host=fields[0].parentNode;
      var same=fields.filter(function(f){return f.parentNode===host});
      if(same.length>=2){
        if(!host.classList.contains('eg-grid-fields'))host.classList.add('eg-grid-fields');
        /* empty/hidden wrappers inside the grid would leave holes: drop them from the flow */
        [].slice.call(host.children).forEach(function(ch){
          if(ch.classList&&ch.classList.contains('field')){
            var r=ch.getBoundingClientRect();
            if(fields.indexOf(ch)<0||r.height===0)ch.style.display='none';
          }
        });
      }else{
        /* fields live in separate wrappers: lift them into one grid container */
        var box=document.createElement('div');box.className='eg-grid-fields';
        host.insertBefore(box,fields[0]);
        same.forEach(function(f){box.appendChild(f)});
      }
    }
    /* buttons row: one full-width grid under the filters */
    var fcard=(fields.length&&fields[0].closest('.card'))||null;
    var btns=$$('button,.btn',p).filter(vis).filter(function(b){
      if(b.closest('table'))return false;
      if(fcard&&b.closest('.card')!==fcard)return false;
      var t=(b.textContent||'').trim();
      return t.length>2&&t.length<40&&b.id!=='egAllowSch3Save'&&b.id!=='egAllowMapSave'&&b.id!=='egAllowMapMsg';
    });
    if(btns.length>=3){
      var card=(fields.length&&fields[0].closest('.card'))||btns[0].closest('.card')||btns[0].parentNode.parentNode;
      var box=document.getElementById('egBtnsRow');
      if(!box){box=document.createElement('div');box.id='egBtnsRow';box.className='eg-grid-btns'}
      if(card&&!card.contains(box))card.appendChild(box);
      btns.forEach(function(b){if(b.parentNode!==box)box.appendChild(b)});
    }
  }
  setInterval(function(){try{tidy()}catch(e){}},900);
  document.addEventListener('DOMContentLoaded',tidy);
})();

/* egGrid */
/* ===== 31-day grid (تقرير الـ31 يوم): equal day columns, sticky lead/total columns, clear marks ===== */
(function(){
  'use strict';
  function $(q,r){return (r||document).querySelector(q)}
  function $$(q,r){return [].slice.call((r||document).querySelectorAll(q))}
  var BASE='#mGrid{overflow-x:auto;overflow-y:visible;position:relative;background:#fff;border:1px solid #e5eaf1;border-radius:8px}'+
    '#mGrid .g{table-layout:fixed!important;width:auto!important;min-width:0!important;border-collapse:separate!important;border-spacing:0!important;font-size:11px!important}'+
    '#mGrid .g th,#mGrid .g td{box-sizing:border-box;overflow:hidden;white-space:nowrap;text-align:center!important;padding:3px 0!important;border-bottom:1px solid #eef2f7}'+
    '#mGrid .g thead th{background:#f4f7fb;color:#0f1c2b;font-weight:700;border-bottom:1px solid #d7dee8}'+
    '#mGrid .g td.egNum{font-variant-numeric:tabular-nums}'+
    '#mGrid .g td.egEmpty::after{content:"·";color:#b9c4d0;font-weight:700}'+
    '#mGrid .g tr.egTot td{background:#f1f5f9!important;border-top:2px solid #cbd5e1;font-weight:700}'+
    '#mGrid .g th.egFri{background:#fdf3e3!important;color:#6b3300!important}'+
    '#mGrid .g td.egFri{background:#fffaf2!important;color:#6b3300!important}'+
    '#mGrid .g th.egStick,#mGrid .g td.egStick{position:sticky;background:#fff;z-index:3}'+
    '#mGrid .g thead th.egStick{z-index:5;background:#f4f7fb}'+
    '#mGrid .g td.egTotCol{position:sticky;left:0;background:#fff;z-index:3;font-weight:700}'+
    '#mGrid .g thead th.egTotCol{background:#f4f7fb;z-index:5}'+
    '#mGrid .g tr.egTot td.egStick,#mGrid .g tr.egTot td.egTotCol{background:#f1f5f9!important}'+
    '@media (max-width:760px){#mGrid .g th.egStick,#mGrid .g td.egStick{position:static!important}'+
    '#mGrid .g th:nth-child(2),#mGrid .g td:nth-child(2){width:118px!important;min-width:118px!important;max-width:118px!important}'+
    '#mGrid .g th:nth-child(3),#mGrid .g td:nth-child(3){width:104px!important;min-width:104px!important;max-width:104px!important}'+
    '#mGrid .g th:nth-child(1),#mGrid .g td:nth-child(1){width:24px!important;min-width:24px!important;max-width:24px!important}'+
    '#mGrid .g th,#mGrid .g td{font-size:10px!important}}'+
    '@media print{@page{size:A4 landscape;margin:8mm}#mGrid .g{font-size:7px!important}.g thead{display:table-header-group}.g tr{page-break-inside:avoid}}';
  var PRINT_CSS='@page{size:A4 landscape;margin:8mm}'+
    '#mGrid .g{table-layout:fixed!important;border-collapse:collapse!important;font-size:7.5px!important;width:100%!important}'+
    '#mGrid .g th,#mGrid .g td{border:1px solid #d7dee8!important;padding:1px 0!important;text-align:center!important;overflow:hidden}'+
    '.g thead{display:table-header-group}.g tr{page-break-inside:avoid}'+
    '.g th:nth-child(2),#mGrid .g td:nth-child(2),.g th:nth-child(3),#mGrid .g td:nth-child(3){text-align:right!important;padding-right:4px!important}'+
    '#mGrid .g tr.egTot td{background:#f1f5f9!important;font-weight:700}';
  function css(){if(document.getElementById('egGridCss'))return;var s=document.createElement('style');s.id='egGridCss';s.textContent=BASE;document.head.appendChild(s)}
  function colCss(lead,days,tot,stickyR){
    var c='',i,end=lead+days;
    c+='#mGrid .g th:nth-child(1),#mGrid .g td:nth-child(1){width:32px!important}';
    c+='#mGrid .g th:nth-child(2),#mGrid .g td:nth-child(2){width:170px!important;text-align:right!important;padding-right:6px!important;white-space:normal!important;line-height:1.25}';
    c+='#mGrid .g th:nth-child(3),#mGrid .g td:nth-child(3){width:150px!important;text-align:right!important;padding-right:6px!important;white-space:normal!important;line-height:1.25}';
    if(lead>=4)c+='#mGrid .g th:nth-child(4),#mGrid .g td:nth-child(4){width:76px!important}';
    if(lead>4)c+='#mGrid .g th:nth-child(n+5):nth-child(-n+'+lead+'),#mGrid .g td:nth-child(n+5):nth-child(-n+'+lead+'){width:70px!important}';
    if(days>0)c+='#mGrid .g th:nth-child(n+'+(lead+1)+'):nth-child(-n+'+end+'),#mGrid .g td:nth-child(n+'+(lead+1)+'):nth-child(-n+'+end+'){width:30px!important;min-width:30px!important}';
    for(i=end+1;i<=end+tot;i++)c+='#mGrid .g th:nth-child('+i+'),#mGrid .g td:nth-child('+i+'){width:64px!important;font-weight:700}';
    return c;
  }
  function fix(){
    var host=document.getElementById('mGrid');if(!host)return;
    var t=host.querySelector('table.g');if(!t)return;
    var head=t.querySelector('thead tr')||t.querySelector('tr');if(!head)return;
    var ths=[].slice.call(head.children),n=ths.length;if(n<8)return;
    var lead=0,days=0;
    ths.forEach(function(th,i){var x=(th.textContent||'').trim();if(/^\d+$/.test(x)){days++;}else if(!days)lead=i+1});
    if(!days)return;
    var tot=n-lead-days;
    if(t.getAttribute('data-egcols')!==n+'-'+lead+'-'+days){
      var st=document.getElementById('egGridCols')||document.createElement('style');
      st.id='egGridCols';st.textContent=colCss(lead,days,tot);document.head.appendChild(st);
      t.setAttribute('data-egcols',n+'-'+lead+'-'+days);
    }
    /* hard-set equal widths on every cell so no content can stretch a column */
    var narrow=(window.innerWidth||1400)<=760;
    var W=narrow?[24,118,104,60]:[32,170,150,76],DW=narrow?26:30,TW=narrow?56:64,w=[],i2;
    for(i2=0;i2<n;i2++){
      if(i2<lead)w[i2]=W[i2]||70;
      else if(i2<lead+days)w[i2]=DW;
      else w[i2]=TW;
    }
    var total=w.reduce(function(a,b){return a+b},0);
    t.style.tableLayout='fixed';t.style.width=total+'px';t.style.minWidth=total+'px';
    /* fixed layout takes widths from the first row; apply them to every row's cells by position */
    $$('tr',t).forEach(function(tr){
      var cells=[].slice.call(tr.children),k=0;
      cells.forEach(function(c){
        var span=parseInt(c.getAttribute('colspan')||'1',10)||1;
        if(span>1)return;
        if(k<n&&w[k]){c.style.setProperty('width',w[k]+'px','important');c.style.setProperty('min-width',w[k]+'px','important');c.style.setProperty('max-width',w[k]+'px','important')}
        k+=span;
      });
    });
    /* sticky lead columns (RTL: offsets from the right edge) */
    var offs=[0,32,202];
    for(var i=0;i<lead&&i<3;i++){
      $$('tr > *:nth-child('+(i+1)+')',t).forEach(function(c){
        c.classList.add('egStick');c.style.right=offs[i]+'px';
      });
    }
    /* sticky last column (hours total) on the left */
    if(!narrow)$$('tr > *:nth-child('+n+')',t).forEach(function(c){c.classList.add('egTotCol')});
    /* Friday columns by the app's own tint, then neutralise it */
    var sample=$$('tbody tr:first-child > td',t);
    for(var k=0;k<n;k++){
      var cell=sample[k];if(!cell)continue;
      var bg=getComputedStyle(cell).backgroundColor;
      if(bg==='rgb(255, 217, 160)'){$$('tr > *:nth-child('+(k+1)+')',t).forEach(function(c){c.classList.add('egFri')})}
    }
    /* empty day cells + total rows */
    $$('tbody tr',t).forEach(function(tr){
      var tds=[].slice.call(tr.children);
      var label=(tds[1]?(tds[1].textContent||'').trim():'');
      var isTot=/^إجمالي/.test(label)||/إجمالي/.test(label.slice(0,10));
      if(isTot)tr.classList.add('egTot');
      tds.forEach(function(td,idx){
        if(idx>=lead&&idx<lead+days){
          td.classList.add('egNum');
          if(!(td.textContent||'').trim())td.classList.add('egEmpty');
        }
      });
    });
  }
  var t=null;
  function run(){clearTimeout(t);t=setTimeout(function(){try{css();fix()}catch(e){}},300)}
  function hookPrint(){
    if(window.__egGridOpen)return;window.__egGridOpen=1;
    var op=window.open;
    window.open=function(){
      var w=op.apply(window,arguments);
      try{setTimeout(function(){try{var d=w.document;if(!d)return;var s=d.getElementById('egGridPrint');if(!s){s=d.createElement('style');s.id='egGridPrint';s.textContent=PRINT_CSS;d.head.appendChild(s)}}catch(e){}},300)}catch(e){}
      return w;
    };
  }
  function boot(){
    css();fix();hookPrint();
    try{new MutationObserver(run).observe(document.body,{childList:true,subtree:true})}catch(e){}
    document.addEventListener('click',function(){setTimeout(function(){css();fix()},700);setTimeout(function(){css();fix()},2000)},true);
    setInterval(function(){try{fix()}catch(e){}},2500);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egSlip2 */
/* ===== Egypt: كشف حضور موظف — بدلات اللائحة حسب المحافظة + توقيعات + اسم الشهر + حالة البصمة الناقصة ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var ZONES={1:{name:'القاهرة الكبرى وضواحيها',sup:{alw:0,sahr:80},tech:{alw:0,sahr:70}},
             2:{name:'الدلتا والإسكندرية ومدن القناة وبني سويف',sup:{alw:160,sahr:60},tech:{alw:140,sahr:50}},
             3:{name:'الساحل الشمالي والوجه القبلي',sup:{alw:180,sahr:60},tech:{alw:160,sahr:50}},
             4:{name:'البحر الأحمر وسيناء والواحات ومناطق البترول',sup:{alw:200,sahr:60},tech:{alw:180,sahr:50}}};
  var DEFMAP={'القاهرة':1,'الجيزة':1,'القليوبية':1,'الإسكندرية':2,'البحيرة':2,'الغربية':2,'المنوفية':2,'كفر الشيخ':2,'الدقهلية':2,'الشرقية':2,'دمياط':2,'بورسعيد':2,'الإسماعيلية':2,'السويس':2,'بني سويف':2,'مطروح':3,'الفيوم':3,'المنيا':3,'أسيوط':3,'سوهاج':3,'قنا':3,'الأقصر':3,'أسوان':3,'البحر الأحمر':4,'جنوب سيناء':4,'شمال سيناء':4,'الوادي الجديد':4};
  var MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function st(){try{return window.__ik.ST.c||{}}catch(e){return {}}}
  function mainCfg(){try{return (st().settings||{}).main||{}}catch(e){return {}}}
  function zoneCfg(id){
    var m=mainCfg(),base=ZONES[id]||ZONES[1],o=(m.egAllow||{})[id]||{};
    return {id:id,name:base.name,
      sup:{alw:o.sup&&o.sup.alw!=null?+o.sup.alw:base.sup.alw,sahr:o.sup&&o.sup.sahr!=null?+o.sup.sahr:base.sup.sahr},
      tech:{alw:o.tech&&o.tech.alw!=null?+o.tech.alw:base.tech.alw,sahr:o.tech&&o.tech.sahr!=null?+o.tech.sahr:base.tech.sahr}};
  }
  function zoneOf(gov){var m=mainCfg().egGovMap||{},g=String(gov||'').trim();return +(m[g]||DEFMAP[g]||0)||0}
  function money(n){var x=Math.round((+n||0)*100)/100;return x.toLocaleString('en-US')}
  function txt(el){return (el&&el.textContent||'').replace(/\s+/g,' ').trim()}

  function empInfo(){
    var o=document.getElementById('esOv');if(!o)return null;
    var sel=o.querySelector('select');var name='',code='';
    if(sel&&sel.selectedIndex>=0){var t=txt(sel.options[sel.selectedIndex]);var m=t.match(/\(([^)]+)\)/);code=m?m[1]:'';name=t.replace(/\s*\([^)]*\).*$/,'').trim()}
    if(!code){var t2=(o.innerText||'');var m2=t2.match(/كود\s*([A-Za-z0-9]{2,})/);if(m2)code=m2[1]}
    var emps=[];try{emps=(window.__ik.ST.emps)||[]}catch(e){}
    if(!emps||!emps.length){try{var st2=window.__S&&window.__S.emps;if(st2){emps=Object.keys(st2).map(function(k){return st2[k]})}}catch(e){}}
    var e=null;for(var i=0;i<emps.length;i++){if(String(emps[i].code)===String(code)){e=emps[i];break}}
    if(!e&&sel&&sel.selectedIndex>=0){var nm=txt(sel.options[sel.selectedIndex]).replace(/\s*\([^)]*\).*$/,'').trim();
      for(var j=0;j<emps.length;j++){if(String(emps[j].name||'').trim()===nm){e=emps[j];break}}}
    return {code:code,name:name,emp:e};
  }
  function daysPresent(o){
    var n=0;o.querySelectorAll('table tbody tr').forEach(function(tr){
      var c=tr.children;if(!c||c.length<9)return;
      var s=txt(c[c.length-1]);
      if(s.indexOf('حضور')===0)n++;
    });return n;
  }
  function period(o){
    var t=txt(o);
    var m=t.match(/(\d{2})\/(\d{2})\/(\d{4})\s*—\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if(!m)return '';
    return MONTHS[+m[2]-1]+' '+m[3]+(m[5]!==m[2]?' — '+MONTHS[+m[5]-1]+' '+m[6]:'');
  }
  function fixStatus(o){
    o.querySelectorAll('table tbody tr').forEach(function(tr){
      var c=tr.children;if(!c||c.length<9)return;
      var inT=txt(c[2]),outT=txt(c[3]),stT=txt(c[c.length-1]);
      if(stT.indexOf('حضور')!==0)return;
      var dash=function(x){return !x||x==='—'||x==='-'||x==='–'};
      if(!dash(inT)&&dash(outT)){c[c.length-1].innerHTML='<span style="color:#b4232c;font-weight:700">بدون بصمة انصراف</span>'}
      else if(dash(inT)&&!dash(outT)){c[c.length-1].innerHTML='<span style="color:#b4232c;font-weight:700">بدون بصمة حضور</span>'}
    });
  }
  function block(o){
    if(o.querySelector('#egs2Block'))return;
    var info=empInfo();if(!info||!info.emp)return;
    var e=info.emp,mo='';
    try{var f=document.getElementById('esFrom');if(f&&f.value)mo=String(f.value).slice(0,7)}catch(x){}
    if(!mo){var mm=txt(o).match(/(\d{2})\/(\d{2})\/(\d{4})/);if(mm)mo=mm[3]+'-'+mm[2]}
    var gov='';try{var gm=e.govM||{};if(mo&&gm[mo])gov=String(gm[mo]);else if(e.gov)gov=String(e.gov)}catch(x){gov=String(e.gov||'')}
    var zid=zoneOf(gov),z=zoneCfg(zid||1);
    var role=/مشرف|supervisor|head|engineer|مهندس/i.test(String(e.pos||'')+' '+String(e.job||''))?'sup':'tech';
    var r=z[role],days=daysPresent(o);
    var tbl=o.querySelector('table');if(!tbl)return;
    var host=tbl.parentNode;
    var box=document.createElement('div');box.id='egs2Block';
    box.style.cssText='margin:8px 0;padding:10px 12px;border:1px solid #d7dee8;border-radius:8px;background:#f8fafc;font-size:12.5px;line-height:1.7';
    var head='<div style="font-weight:700;margin-bottom:4px;color:#043E6D">البدلات حسب لائحة أيكون مصر</div>';
    if(!gov){
      box.innerHTML=head+
        '<div>المحافظة: <b style="color:#b4232c">غير مسجّلة</b> · الفئة: <b>'+(role==='sup'?'مشرف':'فني')+'</b></div>'+
        '<div>الإعاشة والسهر: <b style="color:#b4232c">معلّق — المحافظة غير مسجّلة</b></div>'+
        '<div style="font-size:11.5px;color:#566478">مفيش أي مبلغ محسوب لحد ما تتسجّل محافظة الموظف وأساس البدل (يومي/شهري).</div>';
    }else{
      var perDay=(+r.alw||0)+(+r.sahr||0),total=perDay*days;
      box.innerHTML=head+
        '<div>المحافظة: <b>'+gov+'</b> · المنطقة: <b>'+z.name+'</b> · الفئة: <b>'+(role==='sup'?'مشرف':'فني')+'</b></div>'+
        '<div>إعاشة: <b>'+money(r.alw)+' ج/يوم</b> · سهر: <b>'+money(r.sahr)+' ج/يوم</b> · أيام الحضور: <b>'+days+'</b></div>'+
        '<div>إجمالي البدلات = ('+money(r.alw)+' + '+money(r.sahr)+') × '+days+' = <b>'+money(total)+' ج</b></div>';
    }
    host.insertBefore(box,tbl);
    var per=period(o);
    if(per){
      var line=document.createElement('div');line.id='egs2Month';
      line.style.cssText='font-size:12.5px;color:#41546b;margin:0 0 6px';
      line.textContent='الشهر: '+per;
      host.insertBefore(line,box);
    }
    var sig=document.createElement('div');sig.id='egs2Sign';
    sig.style.cssText='display:flex;gap:18px;flex-wrap:wrap;margin:14px 0 6px;font-size:12.5px';
    sig.innerHTML='<div style="flex:1;min-width:180px"><div style="height:34px"></div><div style="border-top:1px solid #566478;padding-top:4px">توقيع الموظف</div></div>'+
      '<div style="flex:1;min-width:180px"><div style="height:34px"></div><div style="border-top:1px solid #566478;padding-top:4px">الموارد البشرية</div></div>';
    host.appendChild(sig);
  }
  function run(){
    var o=document.getElementById('esOv');if(!o||o.hidden)return;
    try{fixStatus(o);block(o)}catch(e){}
  }
  function boot(){run();document.addEventListener('click',function(){setTimeout(run,400);setTimeout(run,1200)},true);
    try{new MutationObserver(function(){setTimeout(run,200)}).observe(document.body,{childList:true,subtree:true})}catch(e){}
    setInterval(run,2500)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egAlwPhoto */
/* ===== Egypt: أعمدة البدلات في جدول اليوميات (وبالتالي تصدير Excel) + صورة الموظف في الكشف ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var ZONES={1:{name:'القاهرة الكبرى',sup:{alw:80,sahr:70},tech:{alw:50,sahr:50}},
             2:{name:'الدلتا والإسكندرية ومدن القناة وبني سويف',sup:{alw:60,sahr:60},tech:{alw:50,sahr:40}},
             3:{name:'الساحل الشمالي والوجه القبلي',sup:{alw:60,sahr:60},tech:{alw:50,sahr:60}},
             4:{name:'البحر الأحمر وسيناء والواحات ومناطق البترول',sup:{alw:60,sahr:60},tech:{alw:60,sahr:80}}};
  var DEFMAP={'القاهرة':1,'الجيزة':1,'القليوبية':1,'الإسكندرية':2,'البحيرة':2,'الغربية':2,'المنوفية':2,'الدقهلية':2,'الشرقية':2,'كفر الشيخ':2,'دمياط':2,'بورسعيد':2,'الإسماعيلية':2,'السويس':2,'بني سويف':2,'الفيوم':2,'مطروح':3,'المنيا':3,'أسيوط':3,'سوهاج':3,'قنا':3,'الأقصر':3,'أسوان':3,'البحر الأحمر':4,'شمال سيناء':4,'جنوب سيناء':4,'الوادي الجديد':4};
  function st(){try{return (window.__ik&&window.__ik.ST)||{}}catch(e){return {}}}
  function mainCfg(){try{return (st().settings||{}).main||{}}catch(e){return {}}}
  function zoneCfg(id){var m=mainCfg(),base=ZONES[id]||ZONES[1],o=(m.egAllow||{})[id]||{};
    return {name:base.name,sup:{alw:o.sup&&o.sup.alw!=null?+o.sup.alw:base.sup.alw,sahr:o.sup&&o.sup.sahr!=null?+o.sup.sahr:base.sup.sahr},
            tech:{alw:o.tech&&o.tech.alw!=null?+o.tech.alw:base.tech.alw,sahr:o.tech&&o.tech.sahr!=null?+o.tech.sahr:base.tech.sahr}}}
  function zoneOf(gov){var m=mainCfg().egGovMap||{},g=String(gov||'').trim();return +(m[g]||DEFMAP[g]||0)||0}
  function money(n){var x=Math.round((+n||0)*100)/100;return x.toLocaleString('en-US')}
  function empsMap(){var out={};try{var m=(window.__S&&window.__S.emps)||{};Object.keys(m).forEach(function(k){var e=m[k];if(e&&e.code)out[String(e.code)]=e});
    var ce=((st().c||{}).employees)||{};Object.keys(ce).forEach(function(k){var e=ce[k];if(e&&e.code&&!out[String(e.code)])out[String(e.code)]=e})}catch(e){}return out}
  function month(){var el=document.getElementById('egMonth');if(el&&el.value)return el.value;var m2=document.getElementById('mMonth');return m2?m2.value:''}
  function alwOf(e,mo){
    if(!e)return {pend:true};
    var gov='';try{var gm=e.govM||{};if(mo&&gm[mo])gov=String(gm[mo]);else if(e.gov)gov=String(e.gov)}catch(x){}
    var zid=zoneOf(gov),z=zoneCfg(zid||1);
    var role=/مشرف|supervisor|head|engineer|مهندس/i.test(String(e.pos||'')+' '+String(e.job||''))?'sup':'tech';
    var r=z[role];
    return {pend:!gov,gov:gov,zone:z.name,role:role,alw:+r.alw||0,sahr:+r.sahr||0};
  }
  /* ---- 1) أعمدة البدلات في جدول اليوميات ---- */
  function cols(){
    var box=document.getElementById('egPay');if(!box)return;
    var tbl=box.querySelector('table');if(!tbl||!tbl.tHead)return;
    var head=tbl.tHead.rows[0];if(!head)return;
    if(tbl.getAttribute('data-egaw')==='1')return;
    var mo=month(),em=empsMap();
    var ths=head.cells.length;
    function mk(t){var th=document.createElement('th');th.textContent=t;th.style.cssText='background:#eef4fb;white-space:nowrap';return th}
    head.insertBefore(mk('إعاشة/يوم'),head.cells[ths-1]);
    head.insertBefore(mk('سهر/يوم'),head.cells[ths-1]);
    head.insertBefore(mk('إجمالي البدلات'),head.cells[ths-1]);
    var body=tbl.tBodies[0];if(!body)return;
    Array.prototype.slice.call(body.rows).forEach(function(tr){
      if(tr.cells.length<9)return;
      var code=(tr.cells[2].textContent||'').trim();
      var days=parseInt((tr.cells[7].textContent||'0').replace(/[^0-9]/g,''),10)||0;
      var e=em[code];var a=alwOf(e,mo);
      function mkTd(t,color){var td=document.createElement('td');td.textContent=t;td.style.cssText='text-align:center;white-space:nowrap'+(color?';color:'+color:'');return td}
      var td1,td2,td3;
      if(a.pend){td1=mkTd('معلق','#b4232c');td2=mkTd('معلق','#b4232c');td3=mkTd('معلق','#b4232c')}
      else{td1=mkTd(money(a.alw));td2=mkTd(money(a.sahr));td3=mkTd(money((a.alw+a.sahr)*days))}
      tr.insertBefore(td3,tr.cells[tr.cells.length-1]);
      tr.insertBefore(td2,tr.cells[tr.cells.length-1]);
      tr.insertBefore(td1,tr.cells[tr.cells.length-1]);
    });
    tbl.setAttribute('data-egaw','1');
  }
  function ph(e){
    var d=document.createElement('div');d.id='egPhotoShot';
    var ini=String((e&&e.name)||'?').trim().charAt(0)||'?';
    d.textContent=ini;
    d.style.cssText='width:72px;height:88px;border:1px dashed #b8c4d4;border-radius:8px;display:flex;align-items:center;justify-content:center;background:#f3f6fb;color:#7b8a9e;font-size:28px;font-weight:800';
    return d;
  }
  /* ---- 2) صورة الموظف في كشف الحضور ---- */
  function slipPhoto(){
    var o=document.getElementById('esOv');if(!o)return;
    if(o.querySelector('#egPhotoShot'))return;
    var code='';
    var es=document.getElementById('esEmp');if(es&&es.value)code=String(es.value).trim();
    if(!code){var sel=o.querySelector('select');if(sel&&sel.selectedIndex>=0){var m=(sel.options[sel.selectedIndex].textContent||'').match(/\(([^)]+)\)/);if(m)code=m[1]}}
    if(!code){var m2=(o.innerText||'').match(/كود\s*([A-Za-z0-9]{2,})/);if(m2)code=m2[1]}
    var e=empsMap()[code];if(!e)return;
    var host=o.querySelector('table');var anchor=host?host.parentNode:o;
    if(e.photo){
      var img=document.createElement('img');img.id='egPhotoShot';img.src=e.photo;img.alt='';
      img.style.cssText='width:72px;height:88px;object-fit:cover;border:1px solid #cdd7e3;border-radius:8px;display:block;background:#eef2f7';
      img.onerror=function(){this.replaceWith(ph(e))};
      anchor.insertBefore(img,anchor.firstChild);
    }else{
      anchor.insertBefore(ph(e),anchor.firstChild);
    }
  }
  function run(){try{cols()}catch(e){};try{slipPhoto()}catch(e){}}
  function boot(){run();setInterval(run,2500);document.addEventListener('click',function(){setTimeout(run,500)},true);
    try{var _r=window.__egPayRender;if(_r){window.__egPayRender=function(){var x=_r.apply(null,arguments);try{cols()}catch(e){};return x}}}catch(e){}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egAcro */
/* ===== Egypt: اكرو مصر (وادي حوف) — إضافة الموقع + تعيين الموظفين بضغطة واحدة ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var SITE='اكرو مصر (وادي حوف)',CODE='2100001208',LAT=29.89413833618164,LON=31.309932708740234,RAD=200;
  var FIXED=[['IC260','محمد عبدالراضى حامد عبدالصادق'],['IC892','صابر السيد احمد ابو جحش'],['IC909','احمد محمد احمد مدبولى']];
  var OPT=[['IC944','علاء عاطف عبدالعال عبدالحميد']];
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function isAdmin(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='admin')}catch(e){return false}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function toast(m){try{if(typeof window.toast==='function')return window.toast(m)}catch(e){}
    var d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0b2136;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:13px;direction:rtl';
    document.body.appendChild(d);setTimeout(function(){d.remove()},4500)}
  var CACHE=null,CACHEAT=0;
  function readAll(){
    if(CACHE&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){if(!r||!r.ok)throw new Error('read');CACHE={ver:r.ver,data:r.data};CACHEAT=Date.now();return CACHE});
  }
  function cfgOf(data){var d=(data&&data.d)||{};return Object.assign({sites:{},self:{}},d['settings/supatt']||{})}
  function empsOf(data){
    var out={};(function(){var ce=((data||{}).c||{}).employees||{};Object.keys(ce).forEach(function(k){var e=ce[k];if(e&&e.code)out[String(e.code)]=e})})();
    (function(){var d=(data||{}).d||{};Object.keys(d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=d[k];if(e&&e.code&&!out[String(e.code)])out[String(e.code)]=e})})();
    return out}
  var OPTON=true;
  function card(){
    var host=document.getElementById('saSites');if(!host||!isAdmin())return;
    var box=document.getElementById('egAcroBox');
    if(!box){
      box=document.createElement('div');box.id='egAcroBox';
      box.style.cssText='margin:8px 8px 10px;padding:11px 12px;border:2px solid #0b3f6d;border-radius:11px;background:#fff;direction:rtl';
      host.insertBefore(box,host.firstChild);
      readAll().then(paint).catch(function(e){box.innerHTML='<b style="font-size:13px">اكرو مصر (وادي حوف)</b><div style="font-size:12px;color:#b31e2b">تعذر القراءة: '+esc(e&&e.message||e)+'</div>'});
    }else paint();
  }
  function paint(){
    var box=document.getElementById('egAcroBox');if(!box||!CACHE)return;
    var em=empsOf(CACHE.data),cfg=cfgOf(CACHE.data),has=!!(cfg.sites||{})[SITE];
    var rows=FIXED.map(function(p){return row(em,p,false)}).join('')+OPT.map(function(p){return row(em,p,true)}).join('');
    var n=FIXED.filter(function(p){var e=em[p[0]];return e&&String(e.proj||'').trim()!==SITE}).length+(OPTON?1:0);
    box.innerHTML='<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">'+
      '<b style="font-size:13.5px">اكرو مصر (وادي حوف) — موقع جديد + تعيين الموظفين</b>'+
      '<span style="font-size:11.5px;color:'+(has?'#1b7f4b':'#566478')+'">'+(has?'الموقع مضاف ✓':'الموقع غير مضاف بعد')+'</span></div>'+
      '<div style="font-size:12px;color:#566478;margin:4px 0 8px">كود '+esc(CODE)+' · إحداثيات '+LAT.toFixed(6)+', '+LON.toFixed(6)+' · نطاق '+RAD+' م</div>'+
      '<table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea">الموظف</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea;width:74px">الكود</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea">الموقع الحالي</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea;width:96px">هيتعيّن</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      '<div style="margin-top:9px;display:flex;gap:9px;align-items:center;flex-wrap:wrap">'+
      '<button type="button" id="egAcroGo" style="padding:9px 15px;border:0;border-radius:9px;background:#0b3f6d;color:#fff;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer">أضف الموقع وعيّن ('+n+')</button>'+
      '<span style="font-size:11.5px;color:#566478">ضغطة واحدة — مفيش أي تغيير على البصمات.</span></div>';
    var cb=box.querySelector('#egAcroOpt');
    if(cb)cb.onchange=function(){OPTON=!!cb.checked;paint()};
    var go=box.querySelector('#egAcroGo');
    if(go)go.onclick=function(){apply(go)};
  }
  function row(em,p,opt){
    var e=em[p[0]],cur=e?String(e.proj||'').trim():'';
    var done=cur===SITE;
    var last=opt?('<label style="display:flex;gap:5px;align-items:center;font-size:12px;cursor:pointer"><input type="checkbox" id="egAcroOpt" '+(OPTON?'checked':'')+'> '+(done?'✓':(OPTON?'هيتعيّن':'لن يُعيَّن'))+'</label>'):
      (done?'<span style="color:#1b7f4b">✓ على الموقع</span>':'<span style="color:#0b3f6d">هيتعيّن</span>');
    return '<tr'+(opt?' style="background:#fbfcfe"':'')+'>'+
      '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7">'+esc(e?e.name:p[1])+(opt?' <span style="font-size:11px;color:#7b8a9e">(اختياري)</span>':'')+'</td>'+
      '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7;direction:ltr">'+esc(p[0])+'</td>'+
      '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7;color:#566478">'+esc(cur||'بدون موقع')+'</td>'+
      '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7">'+last+'</td></tr>';
  }
  function apply(btn){
    var list=FIXED.slice();if(OPTON)list=list.concat(OPT);
    if(!confirm('هيتضاف موقع «'+SITE+'» (كود '+CODE+' · نطاق '+RAD+' م) وهيتعيّن عليه '+list.length+' موظف:\n'+list.map(function(p){return '• '+p[0]+' — '+p[1]}).join('\n')+'\n\nتكمل؟'))return;
    btn.disabled=true;btn.textContent='جاري الحفظ...';
    readAll().then(function(R){
      var data=JSON.parse(JSON.stringify(R.data||{}));data.d=data.d||{};data.c=data.c||{};
      var cfg=cfgOf(data);cfg.sites=cfg.sites||{};
      cfg.sites[SITE]=Object.assign({},cfg.sites[SITE]||{},{sup:(cfg.sites[SITE]||{}).sup||'',lat:LAT,lon:LON,rad:RAD,code:CODE,at:new Date().toISOString()});
      data.d['settings/supatt']=cfg;
      if(data.c.settings&&data.c.settings.supatt)data.c.settings.supatt=cfg;
      var want={};list.forEach(function(p){want[p[0]]=SITE});
      var n=0;
      (function(){var ce=data.c.employees||{};Object.keys(ce).forEach(function(id){var e=ce[id];if(!e)return;var code=String(e.code||id.replace(/^e/,''));if(want[code]&&String(e.proj||'').trim()!==SITE){e.proj=SITE;n++}})})();
      (function(){Object.keys(data.d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=data.d[k];if(!e)return;var code=String(e.code||k.slice(10));if(want[code]&&String(e.proj||'').trim()!==SITE){e.proj=SITE}})})();
      return rpc('att_put',{p_token:tok(),p_data:data,p_ver:R.ver}).then(function(r){
        if(!r||!r.ok)throw new Error((r&&r.err)||'put');
        CACHE=null;toast('اتضاف الموقع واتعيّن '+list.length+' موظف (نسخة '+r.ver+')');
        setTimeout(function(){try{location.reload()}catch(e){}},1300);
      });
    }).catch(function(e){btn.disabled=false;btn.textContent='أضف الموقع وعيّن';toast('ما تمش: '+((e&&e.message)||e))});
  }
  function boot(){card();setInterval(card,4000);document.addEventListener('click',function(){setTimeout(card,500)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egMapAll */
/* ===== Egypt: توزيع كل موظفين الشيت على مواقعهم (ضغطة واحدة) ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  var MAP=[
    {site:'مشروع ادكو B.B (رشيد - اسكندريه)',rows:[['IC1309','أحمد فهر محمد عبدالحميد الشبراوى'],['IC1530','محمد صلاح محمود احمد محيسن'],['IC275','باسم عادل عطيه الحاوى'],['IC905','احمد امبابى توفيق امبابى'],['IC609','احمد سعيد احمد سليمان'],['IC900','احمد مجدى عبده الشحات'],['IC525','اسلام احمد فؤاد محمد على'],['IC677','محمد محى الدين زكريا محمد'],['IC859','مصطفى محمد احمد على'],['IC898','محمد جمال على موسى نعيم']]},
    {site:'مشروع اتحاد المقاولون وحسن علام (كارفور - اسكندريه)',rows:[['IC745','محمد على حسن حجاج'],['IC265','محمد حجازى محمد احمد'],['IC910','احمد محمد عبدالكريم عبدالحميد'],['IC1319','محمد سمير محمد أحمد عماد'],['IC608','محمود احمد فؤاد محمد على']]},
    {site:'إصلاحات ورلي (الضبعه)',rows:[['IC1440','مؤمن احمد معروف على ابوطالب'],['IC253','اشرف صابر محمد الصغير'],['IC218','هانى محمد عبد الصمد'],['IC908','هانى محمد جابر يوسف']]},
    {site:'دمياط YITONGE',rows:[['IC191','شبل عبدالرحمن شبل ابراهيم'],['IC614','احمد محمد عبدالرحمن حسانين']]},
    {site:'بالم هيلز باديه (6 أكتوبر)',rows:[['IC295','مرزوق سعدالله احمد ابراهيم'],['IC949','احمد زكريا عبدالستار مصلحى'],['IC1316','سيد محمود سيد محمد نور']]},
    {site:'اكرو مصر (وادي حوف)',rows:[['IC260','محمد عبدالراضى حامد عبدالصادق'],['IC892','صابر السيد احمد ابو جحش'],['IC909','احمد محمد احمد مدبولى']]},
    {site:'حضور ايكون وادي حوف',rows:[['IC944','علاء عاطف عبدالعال عبدالحميد']]}
  ];
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function isAdmin(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='admin')}catch(e){return false}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function toast(m){try{if(typeof window.toast==='function')return window.toast(m)}catch(e){}
    var d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0b2136;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:13px;direction:rtl';
    document.body.appendChild(d);setTimeout(function(){d.remove()},4500)}
  var CACHE=null,CACHEAT=0;
  function readAll(){
    if(CACHE&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){if(!r||!r.ok)throw new Error('read');CACHE={ver:r.ver,data:r.data};CACHEAT=Date.now();return CACHE});
  }
  function cfgOf(data){var d=(data&&data.d)||{};return Object.assign({sites:{},self:{}},d['settings/supatt']||{})}
  function empsOf(data){
    var out={};(function(){var ce=((data||{}).c||{}).employees||{};Object.keys(ce).forEach(function(k){var e=ce[k];if(e&&e.code)out[String(e.code)]=e})})();
    (function(){var d=(data||{}).d||{};Object.keys(d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=d[k];if(e&&e.code&&!out[String(e.code)])out[String(e.code)]=e})})();
    return out}
  function card(){
    var host=document.getElementById('saSites');if(!host||!isAdmin())return;
    var box=document.getElementById('egMapBox');
    if(!box){
      box=document.createElement('div');box.id='egMapBox';
      box.style.cssText='margin:8px 8px 10px;padding:11px 12px;border:2px solid #0f766e;border-radius:11px;background:#fff;direction:rtl';
      host.insertBefore(box,host.firstChild);
      readAll().then(paint).catch(function(e){box.innerHTML='<b style="font-size:13px">توزيع الموظفين حسب الشيت</b><div style="font-size:12px;color:#b31e2b">تعذر القراءة: '+esc(e&&e.message||e)+'</div>'});
    }else paint();
  }
  function paint(){
    var box=document.getElementById('egMapBox');if(!box||!CACHE)return;
    var em=empsOf(CACHE.data),have=cfgOf(CACHE.data).sites||{};
    var ready=[],missing=[],tot=0,readyN=0;
    MAP.forEach(function(g){
      var exists=!!have[g.site];
      if(exists)ready.push(g);else missing.push(g);
      g.rows.forEach(function(p){tot++;var e=em[p[0]];if(exists&&e&&String(e.proj||'').trim()!==g.site)readyN++});
    });
    function tbl(g,ok){
      return '<div style="margin-top:8px"><b style="font-size:12.5px;color:'+(ok?'#0b3f6d':'#b45309')+'">'+esc(g.site)+' — '+g.rows.length+' موظف'+(ok?'':' · الموقع غير مسجل في البرنامج')+'</b>'+
        '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:3px"><tbody>'+g.rows.map(function(p){
          var e=em[p[0]],cur=e?String(e.proj||'').trim():'';
          var st=!e?'<span style="color:#b31e2b">مش في البرنامج</span>':(cur===g.site?'<span style="color:#1b7f4b">✓ على الموقع</span>':(cur?'<span style="color:#b45309">حالياً: '+esc(cur)+'</span>':'<span style="color:#0b3f6d">'+(ok?'هيتعيّن':'مستني الموقع')+'</span>'));
          return '<tr><td style="padding:4px 6px;border-bottom:1px solid #eef2f7;width:74px;direction:ltr">'+esc(p[0])+'</td>'+
            '<td style="padding:4px 6px;border-bottom:1px solid #eef2f7">'+esc(e?e.name:p[1])+'</td>'+
            '<td style="padding:4px 6px;border-bottom:1px solid #eef2f7">'+st+'</td></tr>';
        }).join('')+'</tbody></table></div>';
    }
    var noSheet=Object.keys(em).filter(function(c){return !MAP.some(function(g){return g.rows.some(function(p){return p[0]===c})})}).length;
    box.innerHTML='<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">'+
      '<b style="font-size:13.5px">توزيع الموظفين حسب شيت التنفيذ ('+tot+' موظف على '+MAP.length+' مواقع)</b>'+
      '<span style="font-size:11.5px;color:#566478">'+(ready.length===1?'موقع واحد موجود':ready.length+' مواقع موجودة')+(missing.length?(' · '+missing.length+' لسه مش في البرنامج'):' · كل المواقع موجودة')+'</span></div>'+
      ready.map(function(g){return tbl(g,true)}).join('')+
      (missing.length?('<div style="margin-top:10px;padding:8px 10px;background:#fff8ed;border:1px dashed #e0a94a;border-radius:9px">'+
        '<b style="font-size:12.5px;color:#92400e">مستنيين مواقعهم تتضاف في البرنامج ('+missing.reduce(function(a,g){return a+g.rows.length},0)+' موظف)</b>'+
        missing.map(function(g){return tbl(g,false)}).join('')+'</div>'):'')+
      '<div style="margin-top:10px;display:flex;gap:9px;align-items:center;flex-wrap:wrap">'+
      '<button type="button" id="egMapGo" '+(readyN?'':'disabled')+' style="padding:9px 15px;border:0;border-radius:9px;background:#0f766e;color:#fff;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;opacity:'+(readyN?'1':'.5')+'">عيّن الكل على مواقعه ('+readyN+')</button>'+
      '<span style="font-size:11.5px;color:#566478">'+noSheet+' موظف مش في الشيت — مش هيتلمسوا خالص.</span></div>';
    var go=box.querySelector('#egMapGo');
    if(go)go.onclick=function(){apply(go)};
  }
  function apply(btn){
    readAll().then(function(R){
      var data=JSON.parse(JSON.stringify(R.data||{}));data.d=data.d||{};data.c=data.c||{};
      var have=cfgOf(data).sites||{};
      var want={},n=0,skipped=0;
      MAP.forEach(function(g){g.rows.forEach(function(p){if(have[g.site])want[p[0]]=g.site;else skipped++})});
      var names=Object.keys(want).map(function(c){return '• '+c+' — '+want[c]});
      if(!confirm('هيتعيّن '+Object.keys(want).length+' موظف على مواقعهم ('+Object.keys(have).filter(function(s){return MAP.some(function(g){return g.site===s})}).length+' مواقع):\n'+names.slice(0,30).join('\n')+'\n\n'+skipped+' موظف مستنيين مواقعهم. تكمل؟'))return;
      btn.disabled=true;btn.textContent='جاري الحفظ...';
      (function(){var ce=data.c.employees||{};Object.keys(ce).forEach(function(id){var e=ce[id];if(!e)return;var code=String(e.code||id.replace(/^e/,''));if(want[code]&&String(e.proj||'').trim()!==want[code]){e.proj=want[code];n++}})})();
      (function(){Object.keys(data.d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=data.d[k];if(!e)return;var code=String(e.code||k.slice(10));if(want[code]&&String(e.proj||'').trim()!==want[code])e.proj=want[code]})})();
      if(!n){btn.disabled=false;btn.textContent='عيّن الكل على مواقعه';toast('كل الناس أصلاً على مواقعهم');return}
      rpc('att_put',{p_token:tok(),p_data:data,p_ver:R.ver}).then(function(r){
        if(!r||!r.ok)throw new Error((r&&r.err)||'put');
        CACHE=null;toast('اتعيّن '+n+' موظف على مواقعهم (نسخة '+r.ver+')');
        setTimeout(function(){try{location.reload()}catch(e){}},1300);
      }).catch(function(e){btn.disabled=false;btn.textContent='عيّن الكل على مواقعه';toast('ما تمش: '+((e&&e.message)||e))});
    }).catch(function(e){btn.disabled=false;btn.textContent='عيّن الكل على مواقعه';toast('ما تمش: '+((e&&e.message)||e))});
  }
  function boot(){card();setInterval(card,4000);document.addEventListener('click',function(){setTimeout(card,500)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egProj */
/* ===== Egypt: مشاريع الشيت (10) + توزيع الموظفين عليها — ضغطة واحدة ===== */
(function(){
  'use strict';
  function isEg(){try{return (typeof COID!=='undefined'&&COID==='eg')||localStorage.getItem('icon_co')==='eg'}catch(e){return false}}
  if(!isEg())return;
  /* الاسم · الكود · الإحداثيات (null = محتاج نقطة على الخريطة) */
  var P=[
    {n:'مشروع ادكو B.B (رشيد - اسكندريه)',c:'2100000977',lat:31.3758866,lon:30.3347221,
     rows:[['IC1309','أحمد فهر محمد عبدالحميد الشبراوى'],['IC1530','محمد صلاح محمود احمد محيسن'],['IC275','باسم عادل عطيه الحاوى'],['IC905','احمد امبابى توفيق امبابى'],['IC609','احمد سعيد احمد سليمان'],['IC900','احمد مجدى عبده الشحات'],['IC525','اسلام احمد فؤاد محمد على'],['IC677','محمد محى الدين زكريا محمد'],['IC859','مصطفى محمد احمد على'],['IC898','محمد جمال على موسى نعيم']]},
    {n:'مشروع اتحاد المقاولون وحسن علام (كارفور - اسكندريه)',c:'2100001329',lat:31.1526536,lon:29.9255967,
     rows:[['IC745','محمد على حسن حجاج'],['IC265','محمد حجازى محمد احمد'],['IC910','احمد محمد عبدالكريم عبدالحميد'],['IC1319','محمد سمير محمد أحمد عماد'],['IC608','محمود احمد فؤاد محمد على']]},
    {n:'جو باص (الضبعه)',c:'2100001325',lat:31.049616,lon:28.432687,rows:[]},
    {n:'دمياط YITONGE',c:'2100001223',lat:31.4468783,lon:31.7551718,
     rows:[['IC191','شبل عبدالرحمن شبل ابراهيم'],['IC614','احمد محمد عبدالرحمن حسانين']]},
    {n:'بالم هيلز باديه (6 أكتوبر)',c:'2100001161',lat:29.8501069,lon:30.9149841,
     rows:[['IC295','مرزوق سعدالله احمد ابراهيم'],['IC949','احمد زكريا عبدالستار مصلحى'],['IC1316','سيد محمود سيد محمد نور']]},
    {n:'اكرو مصر (وادي حوف)',c:'2100001208',lat:29.89413833618164,lon:31.309932708740234,
     rows:[['IC260','محمد عبدالراضى حامد عبدالصادق'],['IC892','صابر السيد احمد ابو جحش'],['IC909','احمد محمد احمد مدبولى']]},
    {n:'اصلاحات اوراسكوم سيرفيس يارد (مطروح)',c:'2100001190',lat:null,lon:null,rows:[]},
    {n:'مشروع إصلاحات اوراسكوم وادي يم (مطروح)',c:'2100001174',lat:null,lon:null,rows:[]},
    {n:'اصلاحات اتحاد اينوفو وريدكون (رأس الحكمه)',c:'2100001287',lat:null,lon:null,rows:[]},
    {n:'إصلاحات ورلي (الضبعه)',c:'2100000352',lat:null,lon:null,
     rows:[['IC1440','مؤمن احمد معروف على ابوطالب'],['IC253','اشرف صابر محمد الصغير'],['IC218','هانى محمد عبد الصمد'],['IC908','هانى محمد جابر يوسف']]}
  ];
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.reject(e)}}
  function isAdmin(){try{return !!(window.IK&&window.IK.role&&window.IK.role()==='admin')}catch(e){return false}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function toast(m){try{if(typeof window.toast==='function')return window.toast(m)}catch(e){}
    var d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0b2136;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:13px;direction:rtl';
    document.body.appendChild(d);setTimeout(function(){d.remove()},4500)}
  var CACHE=null,CACHEAT=0;
  function readAll(){
    if(CACHE&&Date.now()-CACHEAT<15000)return Promise.resolve(CACHE);
    return rpc('att_get',{p_token:tok()}).then(function(r){if(!r||!r.ok)throw new Error('read');CACHE={ver:r.ver,data:r.data};CACHEAT=Date.now();return CACHE});
  }
  function cfgOf(data){var d=(data&&data.d)||{};return Object.assign({sites:{},self:{}},d['settings/supatt']||{})}
  function pjOf(data){var d=(data&&data.d)||{};var p=d['settings/projects']||{};return {list:(p.list||[]).slice(),transfers:(p.transfers||[]).slice()}}
  function empsOf(data){
    var out={};(function(){var ce=((data||{}).c||{}).employees||{};Object.keys(ce).forEach(function(k){var e=ce[k];if(e&&e.code)out[String(e.code)]=e})})();
    (function(){var d=(data||{}).d||{};Object.keys(d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=d[k];if(e&&e.code&&!out[String(e.code)])out[String(e.code)]=e})})();
    return out}
  function card(){
    var host=document.getElementById('pjMgr');
    if(!host||!isAdmin())host=document.getElementById('saSites');
    if(!host||!isAdmin())return;
    var box=document.getElementById('egProjBox');
    if(!box){
      box=document.createElement('div');box.id='egProjBox';
      box.style.cssText='margin:8px 8px 10px;padding:11px 12px;border:2px solid #7c3aed;border-radius:11px;background:#fff;direction:rtl';
      host.insertBefore(box,host.firstChild);
      readAll().then(paint).catch(function(e){box.innerHTML='<b style="font-size:13px">مشاريع الشيت</b><div style="font-size:12px;color:#b31e2b">تعذر القراءة: '+esc(e&&e.message||e)+'</div>'});
    }else paint();
  }
  function paint(){
    var box=document.getElementById('egProjBox');if(!box||!CACHE)return;
    var em=empsOf(CACHE.data),sites=cfgOf(CACHE.data).sites||{},pj=pjOf(CACHE.data);
    var names=pj.list.map(function(x){return String(x.name||'')});
    var totP=0,totE=0,newP=0,newE=0,miss=0;
    var rows=P.map(function(g){
      var hasSite=!!sites[g.n]||(g.lat!=null),inPj=names.indexOf(g.n)>=0;
      totP++;if(!inPj)newP++;
      if(g.lat==null)miss++;
      var cnt=g.rows.filter(function(p){var e=em[p[0]];return e&&String(e.proj||'').trim()!==g.n}).length;
      totE+=g.rows.length;newE+=cnt;
      var st=(inPj?'<span style="color:#1b7f4b">مضاف</span>':'<span style="color:#7c3aed">جديد</span>')+
        (g.lat==null?' · <span style="color:#b4232c;font-weight:800">مش جاهز للبصمة — محتاج نقطة على الخريطة</span>':' · <span style="color:#566478">'+g.lat.toFixed(5)+', '+g.lon.toFixed(5)+'</span>');
      var ppl=g.rows.length?('<details style="margin-top:2px"><summary style="cursor:pointer;font-size:11.5px;color:#0b3f6d">'+g.rows.length+' موظف · '+(cnt?('هيتغير '+cnt):'<span style="color:#1b7f4b">✓ مفيش تغيير</span>')+'</summary>'+
        '<div style="font-size:11.5px;color:#33475f;margin:3px 0 0 0">'+g.rows.map(function(p){var e=em[p[0]];return '<div>'+esc(p[0])+' — '+esc(e?e.name:p[1])+'</div>'}).join('')+'</div></details>'):'<span style="font-size:11.5px;color:#8a97a8">—</span>';
      return '<tr><td style="padding:5px 6px;border-bottom:1px solid #eef2f7">'+esc(g.n)+'</td>'+
        '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7;direction:ltr">'+esc(g.c)+'</td>'+
        '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7;font-size:11.5px">'+st+'</td>'+
        '<td style="padding:5px 6px;border-bottom:1px solid #eef2f7">'+ppl+'</td></tr>';
    }).join('');
    box.innerHTML='<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">'+
      '<b style="font-size:13.5px">مشاريع شيت التنفيذ ('+P.length+') وتوزيع الموظفين</b>'+
      '<span style="font-size:11.5px;color:#566478">'+newP+' مشروع جديد · '+newE+' موظف هيتعيّن · '+miss+' مشروع محتاج نقطة</span></div>'+
      '<div style="margin-top:7px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea">المشروع</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea;width:96px">الكود</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea">الإحداثيات / الحالة</th>'+
      '<th style="text-align:right;padding:5px 6px;border-bottom:1px solid #d7e0ea;width:110px">الموظفين</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div style="margin-top:9px;display:flex;gap:9px;align-items:center;flex-wrap:wrap">'+
      '<div role="button" tabindex="0" id="egProjGo" style="display:inline-block;padding:9px 15px;border:0;border-radius:9px;background:#7c3aed;color:#fff;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;line-height:1.6">أضف المشاريع وعيّن الموظفين ('+newE+')</div>'+
      '<span style="font-size:11.5px;color:#566478">مفيش كتابة غير لما تدوس · الـ9 اللي مش في الشيت مش هيتلمسوا.</span></div>'+
      (miss?('<div style="margin-top:7px;padding:7px 9px;background:#fdf2f2;border:1px dashed #d98b8b;border-radius:8px;font-size:11.5px;color:#8a1f27">تنبيه: '+miss+' مشروع من غير إحداثيات — التعيين عليهم بيتحفظ، لكن <b>البصمة مش هتشتغل</b> لحد ما تحدد نقطة على الخريطة. الموظف هيلاقي رسالة «مفيش موقع متسجّل ليك بإحداثيات — كلّم الإدارة».</div>'):'');
    var go=box.querySelector('#egProjGo');
    if(go)go.onclick=function(){apply(go)};
  }
  function apply(btn){
    readAll().then(function(R){
      var data=JSON.parse(JSON.stringify(R.data||{}));data.d=data.d||{};data.c=data.c||{};
      var cfg=cfgOf(data);cfg.sites=cfg.sites||{};
      var pj=pjOf(data);
      var names=pj.list.map(function(x){return String(x.name||'')});
      var addedP=0,addedS=0,n=0;
      P.forEach(function(g){
        if(names.indexOf(g.n)<0){pj.list.push({id:'egp'+g.c.slice(-5),name:g.n,active:true,code:g.c,lat:g.lat,lon:g.lon,rad:200});names.push(g.n);addedP++}
        if(g.lat!=null&&!cfg.sites[g.n]){cfg.sites[g.n]={sup:'',lat:g.lat,lon:g.lon,rad:200,code:g.c,at:new Date().toISOString()};addedS++}
        else if(g.lat!=null&&cfg.sites[g.n]&&!cfg.sites[g.n].code){cfg.sites[g.n].code=g.c;addedS++}
      });
      var want={};P.forEach(function(g){g.rows.forEach(function(p){want[p[0]]=g.n})});
      if(!confirm('هيتضاف '+addedP+' مشروع جديد و'+addedS+' موقع بإحداثياتهم، وهيتعيّن '+Object.keys(want).length+' موظف:\n'+
        P.filter(function(g){return g.rows.length}).map(function(g){return '• '+g.n+' — '+g.rows.length}).join('\n')+
        '\n\nالمشاريع اللي من غير إحداثيات هتتضاف من غير موقع لحد ما تحدد نقطتها. تكمل؟'))return;
      btn.disabled=true;if(btn)btn.textContent='جاري الحفظ...';
      data.d['settings/projects']=pj;
      data.c.settings=data.c.settings||{};data.c.settings.projects=pj;
      data.d['settings/supatt']=cfg;
      if(data.c.settings.supatt)data.c.settings.supatt=cfg;
      (function(){var ce=data.c.employees||{};Object.keys(ce).forEach(function(id){var e=ce[id];if(!e)return;var code=String(e.code||id.replace(/^e/,''));if(want[code]&&String(e.proj||'').trim()!==want[code]){e.proj=want[code];n++}})})();
      (function(){Object.keys(data.d).forEach(function(k){if(k.indexOf('employees/')!==0)return;var e=data.d[k];if(!e)return;var code=String(e.code||k.slice(10));if(want[code]&&String(e.proj||'').trim()!==want[code])e.proj=want[code]})})();
      rpc('att_put',{p_token:tok(),p_data:data,p_ver:R.ver}).then(function(r){
        if(!r||!r.ok)throw new Error((r&&r.err)||'put');
        CACHE=null;toast('اتضاف '+addedP+' مشروع و'+addedS+' موقع واتعيّن '+n+' موظف (نسخة '+r.ver+')');
        setTimeout(function(){try{location.reload()}catch(e){}},1400);
      }).catch(function(e){btn.disabled=false;btn.textContent='أضف المشاريع وعيّن الموظفين';toast('ما تمش: '+((e&&e.message)||e))});
    }).catch(function(e){btn.disabled=false;btn.textContent='أضف المشاريع وعيّن الموظفين';toast('ما تمش: '+((e&&e.message)||e))});
  }
  function boot(){card();setInterval(card,4000);document.addEventListener('click',function(){setTimeout(card,500)},true)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

/* egFinJs */
/* ===== v2728: شاشة المالية (مصر فقط، قراءة فقط) + طلب اعتماد + تصدير ===== */
(function(){
  'use strict';
  /* مالية = مصر فقط: نثبّت الشركة على مصر ونخفي مبدّل الشركة */
  function egLock(){
    if(role()!=='finance')return;
    try{
      var cur=localStorage.getItem('icon_co');
      if(cur!=='eg'){localStorage.setItem('icon_co','eg');localStorage.setItem('icon_co_saved','eg');location.reload();return}
    }catch(e){}
    ['#coBtn','[data-co-switch]','#coPick'].forEach(function(q){try{var e=document.querySelector(q);if(e)e.style.display='none'}catch(x){}});
    try{document.querySelectorAll('[data-co]').forEach(function(e){if(String(e.getAttribute('data-co'))!=='eg')e.style.display='none'})}catch(x){}
  }
  setTimeout(egLock,1200);setInterval(egLock,4000);
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function role(){try{return window.IK.role()||''}catch(e){return ''}}
  function rpc(fn,a){try{return window.IK.rpc(fn,a)}catch(e){return Promise.resolve(null)}}
  function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function isFin(){var r=role();return r==='finance'||r==='full'||r==='admin'}
  var ZONES=[
    {id:1,sup:{alw:0,sahr:80},tech:{alw:0,sahr:70}},
    {id:2,sup:{alw:160,sahr:60},tech:{alw:140,sahr:50}},
    {id:3,sup:{alw:180,sahr:60},tech:{alw:160,sahr:50}},
    {id:4,sup:{alw:200,sahr:60},tech:{alw:180,sahr:50}}
  ];
  function pad(n){return ('0'+n).slice(-2)}
  function today(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function monthStart(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-01'}
  function days(f,t){var a=[],d=new Date(f+'T00:00:00'),e=new Date(t+'T00:00:00');while(d<=e){a.push(d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()));d.setDate(d.getDate()+1)}return a}
  function isEng(e){var s=String((e&&(e.pos||e.job||e.cls))||'');return /engineer|head|manager|مهندس|رئيس/i.test(s)}
  function rate(cfg,zone,cat){
    var z=ZONES.filter(function(x){return x.id==zone})[0]||ZONES[0];
    var base=z[cat]||z.tech;
    var o=((cfg||{})[zone]||{})[cat]||{};
    return {alw:(o.alw!=null?+o.alw:base.alw),sahr:(o.sahr!=null?+o.sahr:base.sahr)};
  }
  function state(){return new Promise(function(res){rpc('att_get',{p_token:tok()}).then(function(r){res(r&&r.ok?r:null)}).catch(function(){res(null)})})}
  function compute(R,from,to,site){
    var d=(R.data||{}),c=d.c||{},emps=c.employees||{},pun=c.punches||{},hadj=c.hadj||{};
    var cfg=((c.settings||{}).main||{}).egAllow||null;
    var harr=[];
    if(Array.isArray(hadj))harr=hadj;else Object.keys(hadj).forEach(function(k){var v=hadj[k];if(v&&typeof v==='object')harr.push(v)});
    var dl=days(from,to),rows=[],totA=0,totS=0,totD=0;
    Object.keys(emps).forEach(function(k){
      var e=emps[k]||{};if(!e.code||e.active===false)return;
      if(isEng(e))return;
      var code=String(e.code),siteHit={},nd=0;
      dl.forEach(function(day){
        var items=((pun[day]||{}).items)||[],has=false,st='';
        for(var i=0;i<items.length;i++){
          var p=String(items[i]).split('@');
          if(String(p[0])!==code)continue;
          has=true;if(p[5])st=String(p[5]);
        }
        if(!has){for(var j=0;j<harr.length;j++){var h=harr[j];if(!h||String(h.date)!==day)continue;
          if(String(h.status||'')==='pending'||String(h.status||'')==='rejected')continue;
          var hc=String(h.code||h.emp||'');if(hc&&hc!==code)continue;has=true;if(h.site)st=String(h.site);}}
        if(has){nd++;if(st)siteHit[st]=(siteHit[st]||0)+1}
      });
      var mainSite=e.proj||'';
      var best='',bn=0;Object.keys(siteHit).forEach(function(s){if(siteHit[s]>bn){bn=siteHit[s];best=s}});
      if(best)mainSite=best;
      if(site&&mainSite!==site)return;
      var cat=(String(e.cat||'')==='sup')?'sup':'tech';
      var rt=rate(cfg,e.zone||1,cat);
      var alw=nd*rt.alw,sahr=nd*rt.sahr;
      rows.push({code:code,name:String(e.name||''),site:mainSite||'—',days:nd,alwDay:rt.alw,alw:alw,sahrDay:rt.sahr,sahr:sahr,total:alw+sahr});
      totD+=nd;totA+=alw;totS+=sahr;
    });
    rows.sort(function(a,b){return a.code.localeCompare(b.code)});
    return {rows:rows,from:from,to:to,site:site||'',totals:{days:totD,alw:totA,sahr:totS,total:totA+totS}};
  }
  function money(n){return (Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
  var LAST=null,APPROVED=null;
  function tblHtml(rep,stamp){
    var h='<table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr style="background:#eef2f7">'
      +['الكود','الموظف','الموقع','أيام الحضور','إعاشة/يوم','إجمالي الإعاشة','سهر/يوم','إجمالي السهر','الإجمالي']
        .map(function(x){return '<th style="padding:7px 8px;border:1px solid #dfe7f0;text-align:center;white-space:nowrap">'+x+'</th>'}).join('')
      +'</tr></thead><tbody>';
    rep.rows.forEach(function(r){
      h+='<tr>'+[r.code,esc(r.name),esc(r.site),r.days,money(r.alwDay),money(r.alw),money(r.sahrDay),money(r.sahr),money(r.total)]
        .map(function(x,i){return '<td style="padding:6px 8px;border:1px solid #e8eef5;text-align:'+(i===1||i===2?'right':'center')+'">'+x+'</td>'}).join('')+'</tr>';
    });
    h+='<tr style="background:#f7fafc;font-weight:800"><td colspan="3" style="padding:7px 8px;border:1px solid #dfe7f0">الإجمالي العام</td>'
      +'<td style="padding:7px 8px;border:1px solid #dfe7f0;text-align:center">'+rep.totals.days+'</td><td></td>'
      +'<td style="padding:7px 8px;border:1px solid #dfe7f0;text-align:center">'+money(rep.totals.alw)+'</td><td></td>'
      +'<td style="padding:7px 8px;border:1px solid #dfe7f0;text-align:center">'+money(rep.totals.sahr)+'</td>'
      +'<td style="padding:7px 8px;border:1px solid #dfe7f0;text-align:center">'+money(rep.totals.total)+'</td></tr></tbody></table>';
    if(stamp)h='<div style="margin:0 0 8px;font:800 12.5px Tahoma;color:#1f7a45">التقرير معتمد — '+esc(stamp)+'</div>'+h;
    return h;
  }
  function siteList(R){
    var st=(((R.data||{}).c||{}).settings||{}).projects||{},list=(st.list||[]).map(function(p){return p.name});
    var emps=((R.data||{}).c||{}).employees||{};
    Object.keys(emps).forEach(function(k){var p=emps[k]&&emps[k].proj;if(p&&list.indexOf(p)<0)list.push(p)});
    return list;
  }
  function build(){
    if(!isFin())return;
    var host=document.getElementById('finHost');
    if(!host){
      var panel=document.createElement('div');
      panel.id='p-fin';panel.hidden=true;panel.className='panel';
      var main=document.getElementById('p-monthly')||document.getElementById('p-dash');
      if(main&&main.parentElement)main.parentElement.insertBefore(panel,main.nextSibling);else document.body.appendChild(panel);
      var cands=[].slice.call(document.querySelectorAll('[data-tab="dash"],[data-tab="monthly"]'));var nav=cands.filter(function(e){return e.offsetParent!==null})[0]||cands[0];
      if(nav&&nav.parentElement){
        var b=document.createElement('button');b.type='button';b.setAttribute('data-tab','fin');b.textContent='المالية';
        b.style.cssText='margin:0 4px;padding:8px 14px;border:0;border-radius:10px;background:#0b2136;color:#fff;font:700 12.5px Tahoma;cursor:pointer';
        b.onclick=function(){show(true)};
        nav.parentElement.insertBefore(b,nav.nextSibling);
      }
      host=document.createElement('div');host.id='finHost';
      host.setAttribute('style','background:#fff;border:1px solid #e2e9f1;border-radius:12px;padding:14px;margin:10px 0;direction:rtl;font-family:Tahoma,Arial');
      panel.appendChild(host);
    }
    if(host.getAttribute('data-built')==='1')return;
    host.setAttribute('data-built','1');
    state().then(function(R){
      if(!R){host.innerHTML='<div style="font-size:13px;color:#7a1f1f">تعذر قراءة البيانات</div>';host.removeAttribute('data-built');return}
      var sites=siteList(R);
      host.innerHTML='<div style="font:800 15px Tahoma;color:#0b2136;margin:0 0 4px">تقرير المالية — مصر</div>'
        +'<div style="font:400 12px Tahoma;color:#5b6b80;margin:0 0 10px">قراءة فقط. اختر الفترة والموقع، وبعدها ابعت طلب اعتماد للأدمن.</div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:0 0 10px">'
        +'<label style="font:700 12px Tahoma">من<input type="date" id="finFrom" value="'+monthStart()+'" style="display:block;border:1px solid #cdd7e3;border-radius:8px;padding:5px 7px;font-size:12.5px"></label>'
        +'<label style="font:700 12px Tahoma">إلى<input type="date" id="finTo" value="'+today()+'" style="display:block;border:1px solid #cdd7e3;border-radius:8px;padding:5px 7px;font-size:12.5px"></label>'
        +'<label style="font:700 12px Tahoma">الموقع<select id="finSite" style="display:block;border:1px solid #cdd7e3;border-radius:8px;padding:6px 8px;font-size:12.5px;min-width:200px"><option value="">كل المواقع</option>'
        +sites.map(function(s){return '<option value="'+esc(s)+'">'+esc(s)+'</option>'}).join('')+'</select></label>'
        +'<button type="button" id="finRun" style="padding:9px 14px;border:0;border-radius:9px;background:#0b2136;color:#fff;font:800 12.5px Tahoma;cursor:pointer">اعرض التقرير</button>'
        +'<button type="button" id="finReq" style="padding:9px 14px;border:0;border-radius:9px;background:#b8871f;color:#fff;font:800 12.5px Tahoma;cursor:pointer">طلب اعتماد</button>'
        +'<button type="button" id="finXls" style="padding:9px 14px;border:1px solid #cdd7e3;border-radius:9px;background:#fff;font:800 12.5px Tahoma;cursor:pointer">تصدير Excel</button>'
        +'<button type="button" id="finPdf" style="padding:9px 14px;border:1px solid #cdd7e3;border-radius:9px;background:#fff;font:800 12.5px Tahoma;cursor:pointer">PDF</button>'
        +'</div><div id="finMsg" style="font:700 12.5px Tahoma;margin:0 0 8px"></div><div id="finBody"></div><div id="finAdmin" style="margin-top:14px"></div>';
      var run=function(){
        var f=(document.getElementById('finFrom')||{}).value,t=(document.getElementById('finTo')||{}).value,s=(document.getElementById('finSite')||{}).value;
        var rep=compute(R,f,t,s);LAST=rep;APPROVED=null;
        var msg=document.getElementById('finMsg');
        rpc('att_finreq_list',{p_token:tok()}).then(function(L){
          var rows=(L&&L.rows)||[];
          var app=rows.filter(function(x){return x.status==='approved'&&x.from===f&&x.to===t&&(x.site||'')===(s||'')})[0];
          if(app){APPROVED=app;if(msg){msg.style.color='#1f7a45';msg.textContent='فيه تقرير معتمد لنفس الفترة والموقع — بيتعرض من النسخة المقفولة.'}}
          else if(msg){msg.style.color='#5b6b80';msg.textContent='مسودة — غير معتمدة. اضغط «طلب اعتماد» لإرسالها إلى المدير.'}
          var body=document.getElementById('finBody');
          if(body)body.innerHTML=tblHtml(APPROVED&&APPROVED.snap?APPROVED.snap:rep,APPROVED?(APPROVED.decided_at||APPROVED.at||'').slice(0,10):'');
          var rb=document.getElementById('finReq');if(rb)rb.disabled=!!APPROVED;
        });
      };
      var rq=document.getElementById('finRun');if(rq)rq.onclick=run;
      var ex=document.getElementById('finXls');if(ex)ex.onclick=function(){
        var rep=APPROVED&&APPROVED.snap?APPROVED.snap:LAST;if(!rep)return;
        var html='<html dir="rtl"><meta charset="utf-8"><body>'+tblHtml(rep,APPROVED?'معتمد':'')+'</body></html>';
        var blob=new Blob(['\ufeff'+html],{type:'application/vnd.ms-excel;charset=utf-8'});
        var a=document.createElement('a');a.href=URL.createObjectURL(blob);
        a.download='finance_'+rep.from+'_'+rep.to+(rep.site?'_'+rep.site:'')+'.xls';a.click();
      };
      var pf=document.getElementById('finPdf');if(pf)pf.onclick=function(){
        var rep=APPROVED&&APPROVED.snap?APPROVED.snap:LAST;if(!rep)return;
        var w=window.open('','_blank');
        if(!w){try{window.toast('المتصفح منع فتح نافذة الطباعة')}catch(e){}return}
        w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>تقرير المالية</title></head><body style="font-family:Tahoma,Arial;padding:14px"><h2 style="margin:0 0 6px">تقرير المالية — '+esc(rep.from)+' إلى '+esc(rep.to)+(rep.site?(' — '+esc(rep.site)):'')+'</h2>'+tblHtml(rep,APPROVED?'معتمد':'مسودة')+'</body></html>');
        w.document.close();setTimeout(function(){try{w.print()}catch(e){}},400);
      };
      var rqb=document.getElementById('finReq');if(rqb)rqb.onclick=function(){
        if(!LAST)return;
        rqb.disabled=true;rqb.textContent='...';
        rpc('att_finreq',{p_token:tok(),p_from:LAST.from,p_to:LAST.to,p_site:LAST.site,p_snap:LAST}).then(function(r){
          rqb.textContent='طلب اعتماد';
          var msg=document.getElementById('finMsg');
          if(r&&r.ok){if(msg){msg.style.color='#1f7a45';msg.textContent='الطلب اتبعت للأدمن ('+r.id+') — التقرير مسودة لحد ما يعتمد.'}rqb.disabled=true;host.removeAttribute('data-built');setTimeout(build,600);}
          else{if(msg){msg.style.color='#7a1f1f';msg.textContent='الطلب مابعثش: '+((r&&r.err)||'خطأ')}rqb.disabled=false}
        });
      };
      /* لوحة الأدمن: الطلبات */
      if(role()==='admin'){
        rpc('att_finreq_list',{p_token:tok()}).then(function(L){
          var rows=((L&&L.rows)||[]).filter(function(x){return x.status==='pending'||x.status==='rejected'||x.status==='approved'});
          var box=document.getElementById('finAdmin');if(!box)return;
          if(!rows.length){box.innerHTML='<div style="font:700 12.5px Tahoma;color:#5b6b80">مفيش طلبات اعتماد.</div>';return}
          var h='<div style="font:800 13.5px Tahoma;color:#0b2136;margin:0 0 6px">طلبات اعتماد التقارير</div>';
          rows.slice(0,12).forEach(function(x){
            var st=x.status==='pending'?'معلّق':(x.status==='approved'?'معتمد':'مرفوض');
            var col=x.status==='approved'?'#1f7a45':(x.status==='rejected'?'#7a1f1f':'#8a5a00');
            h+='<div style="border:1px solid #e2e9f1;border-radius:10px;padding:8px 10px;margin:0 0 6px;font-size:12.5px">'
              +'<b>'+esc(x.from)+' → '+esc(x.to)+'</b>'+(x.site?(' · '+esc(x.site)):' · كل المواقع')
              +' · <span style="color:'+col+';font-weight:800">'+st+'</span>'
              +' · بواسطة '+esc(x.by||'')+(x.reason?(' · سبب: '+esc(x.reason)):'')
              +(x.status==='pending'?' <button type="button" data-finok="'+x.id+'" style="margin-inline-start:8px;padding:5px 10px;border:0;border-radius:8px;background:#1f7a45;color:#fff;font:700 11.5px Tahoma;cursor:pointer">اعتمد</button><button type="button" data-finno="'+x.id+'" style="margin-inline-start:6px;padding:5px 10px;border:0;border-radius:8px;background:#7a1f1f;color:#fff;font:700 11.5px Tahoma;cursor:pointer">ارفض</button>':'')
              +'</div>';
          });
          box.innerHTML=h;
          box.querySelectorAll('[data-finok],[data-finno]').forEach(function(b){
            b.onclick=function(){
              var ok=b.getAttribute('data-finok'),no=b.getAttribute('data-finno'),id=ok||no;
              var reason='';
              if(no){reason=window.prompt('سبب الرفض:')||'';if(!reason)return}
              b.disabled=true;
              rpc('att_finreq_decide',{p_token:tok(),p_id:id,p_ok:!!ok,p_reason:reason}).then(function(r){
                host.removeAttribute('data-built');build();
              });
            };
          });
        });
      }
      run();
    });
  }
  function show(on){
    var p=document.getElementById('p-fin');if(!p)return;
    if(on){
      ['p-dash','p-daily','p-monthly','p-emps','p-setup','p-center','p-empsheet','p-inv','p-meal'].forEach(function(id){
        var e=document.getElementById(id);if(e)e.hidden=true;
      });
      p.hidden=false;build();
    }else p.hidden=true;
  }
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('[data-tab="fin"]'):null;
    if(t){e.preventDefault();show(true)}
  },true);
  setTimeout(function(){try{if(role()==='finance'){var t=[].slice.call(document.querySelectorAll('[data-tab="fin"]')).filter(function(e){return e.offsetParent!==null})[0];if(t)t.click()}}catch(e){}},3500);
  setInterval(function(){if(isFin())build()},4000);
})();

/* egSiteColJs */
/* ===== v2731: عمود «الموقع» + المأموريات في أي جدول فيه صفوف موظفين (مصر + السعودية) ===== */
(function(){
  'use strict';
  var CACHE=null, PROJ=null, PROJSRC=null, BUSY=false;
  function tok(){try{return window.IK.token()||''}catch(e){return ''}}
  function stateObj(){
    try{var s=window.__S||window.S;if(s&&(s.punchDocs||s.punches||s.hadj||s.events||s.employees))return s}catch(e){}
    return null;
  }
  function loadState(){
    if(CACHE)return Promise.resolve(CACHE);
    var t=tok(); if(!t)return Promise.resolve(null);
    return window.IK.rpc('att_get',{p_token:t}).then(function(r){
      if(r&&r.ok&&r.data){
        var c=r.data.c||{};
        CACHE={punchDocs:c.punches||{},hadj:c.hadj||{},events:c.events||{},emps:c.employees||{},access:c.access||{}};
        return CACHE;
      }
      return null;
    }).catch(function(){return null});
  }
  function norm(c){return String(c==null?'':c).trim().toUpperCase().replace(/^E/,'').replace(/^EMP/,'').replace(/^IC/,'')}
  function st(){return stateObj()||CACHE}
  /* ---------- بصمات اليوم ---------- */
  function punchItems(s,date){
    var pd=(s&&(s.punchDocs||s.punches))||{},doc=pd[date];
    return (doc&&doc.items)||[];
  }
  /* ---------- استثناءات المشرف المعتمدة ---------- */
  function hadjList(s){
    var h=(s&&s.hadj)||[],out=[];
    if(Array.isArray(h)){
      for(var i=0;i<h.length;i++){var r=h[i];if(!r||typeof r!=='object')continue;
        out.push({date:String(r.date||''),code:String(r.code||r.emp||r.siteCode||''),site:String(r.site||''),status:String(r.status||'')});}
      return out;
    }
    Object.keys(h).forEach(function(k){
      var v=h[k];if(!v||typeof v!=='object')return;
      var code=String(v.code||v.emp||v.siteCode||''),date=String(v.date||'');
      if(!date){var m=/_(\d{4}-\d{2}-\d{2})$/.exec(k);if(m){date=m[1];if(!code)code=k.slice(0,m.index)}}
      out.push({date:date,code:code,site:String(v.site||''),status:String(v.status||'')});
    });
    return out;
  }
  function hadjOK(x){return x!=='pending'&&x!=='rejected'}
  /* ---------- المأموريات (أحداث الموظف) ---------- */
  function missionFor(code,date){
    var s=st(); if(!s)return '';
    var ev=s.events||{},n=norm(code),best='';
    Object.keys(ev).forEach(function(k){
      var e=ev[k]; if(!e||typeof e!=='object')return;
      var t=String(e.type||''); if(t&&t!=='mission')return;
      var c=String(e.code||e.emp||''); if(!c||norm(c)!==n)return;
      var from=String(e.from||''); if(!from||date<from)return;
      var to=String(e.to||''); if(to&&date>to)return;
      best=String(e.note||'')||'مأمورية';
    });
    return best;
  }
  /* ---------- موقع الموظف الأساسي (المشروع) ---------- */
  function projFor(code){
    var s=st(); if(!s)return '';
    var emps=s.emps||{};
    if(!PROJ||PROJSRC!==emps){
      PROJ={};PROJSRC=emps;
      Object.keys(emps).forEach(function(k){
        var v=emps[k];if(!v||typeof v!=='object')return;
        var c=String(v.code||'').trim();if(!c)c=k.replace(/^e/,'');
        if(c)PROJ[norm(c)]=String(v.proj||v.site||'').trim();
      });
    }
    return PROJ[norm(code)]||'';
  }
  /* ---------- تجميع: مأمورية ← بصمة ← استثناء معتمد ← مشروع ← — ---------- */
  function siteFor(code,date){
    if(!code||!date)return {txt:'',mission:false};
    var m=missionFor(code,date); if(m)return {txt:m,mission:true};
    var s=st();
    if(s){
      var items=punchItems(s,date),n=norm(code),i;
      for(i=0;i<items.length;i++){var p=String(items[i]).split('@');if(norm(p[0])===n&&p[5])return {txt:String(p[5]),mission:false}}
      var h=hadjList(s);
      for(i=0;i<h.length;i++){var r=h[i];if(!r||r.date!==String(date)||!r.site||!hadjOK(r.status))continue;
        if(!r.code||norm(r.code)===n)return {txt:r.site,mission:false}}
    }
    var pr=projFor(code); if(pr)return {txt:pr,mission:false};
    return {txt:'',mission:false};
  }
  function hasAtt(code,date){
    var s=st(); if(!s)return false;
    var items=punchItems(s,date),n=norm(code),i;
    for(i=0;i<items.length;i++){var p=String(items[i]).split('@');if(norm(p[0])===n)return true}
    var h=hadjList(s);
    for(i=0;i<h.length;i++){var r=h[i];if(!r||r.date!==String(date)||!hadjOK(r.status))continue;if(!r.code||norm(r.code)===n)return true}
    return false;
  }
  function isDate(t){return /^\d{4}-\d{2}-\d{2}$/.test(t)}
  function dateCol(t,head){
    var ths=[].slice.call(head.children),cands=[],j;
    for(j=0;j<ths.length;j++){
      var tx=(ths[j].textContent||'').trim();
      if(tx==='اليوم'||tx==='التاريخ'||tx==='تاريخ'||tx==='يوم'||tx.indexOf('التاريخ')===0)cands.push(j);
    }
    var rows=[].slice.call(t.querySelectorAll('tbody tr'));
    for(var c=0;c<cands.length;c++){
      for(var r=0;r<rows.length&&r<6;r++){
        var cell=rows[r].children[cands[c]];
        if(cell&&isDate((cell.textContent||'').trim()))return cands[c];
      }
    }
    return -1;
  }
  function codeFromRow(tr){
    var cells=tr.children,i,tx,m;
    for(i=0;i<cells.length;i++){tx=(cells[i].textContent||'').trim();m=/(IC\d{1,6})/i.exec(tx);if(m)return m[1].toUpperCase()}
    for(i=0;i<cells.length;i++){tx=(cells[i].textContent||'').trim();if(/^(emp)?\d{1,6}$/i.test(tx))return tx}
    return '';
  }
  /* تاريخ التقرير لما الجدول مفيهوش عمود تاريخ (تقرير يومي/شهري) */
  function reportDate(){
    var ids=['dDate','esFrom','mFrom','xpFrom','gDate','rDate'];
    for(var i=0;i<ids.length;i++){
      var el=document.getElementById(ids[i]);
      if(el&&el.offsetParent!==null&&isDate(String(el.value||'').trim()))return String(el.value).trim();
    }
    var inp=document.querySelectorAll('input');
    for(i=0;i<inp.length;i++){
      var v=String(inp[i].value||'').trim();
      if(inp[i].offsetParent!==null&&isDate(v))return v;
    }
    var dd=document.getElementById('dhDay');
    if(dd&&dd.options&&dd.selectedIndex>=0){
      var m=/(\d{2})\/(\d{2})\/(\d{4})/.exec(dd.options[dd.selectedIndex].text||'');
      if(m)return m[3]+'-'+m[2]+'-'+m[1];
    }
    return '';
  }
  function fixedCode(t){
    try{
      var sel=document.getElementById('esEmp');
      if(sel&&sel.value&&sel.offsetParent!==null)return String(sel.value).trim();
      var sel2=document.getElementById('hsEmp');
      if(sel2&&sel2.value&&sel2.offsetParent!==null)return String(sel2.value).trim();

    }catch(e){}
    return '';
  }
  function cellStyle(lastStyle,mission){
    var s=lastStyle||'';
    s+=';font-size:12.5px;white-space:normal;line-height:1.35';
    if(mission)s+=';font-weight:800;color:#0b4f9c;background:#eaf3ff';
    return s;
  }

  /* ---------- مصدر البصمة: موبايل / ماكينة / مشرف ---------- */
  function srcOf(s,code,date){
    if(!s||!code||!date)return null;
    var items=punchItems(s,date),n=norm(code),mob=0,mach=0,sup=0,newdev=0,i;
    for(i=0;i<items.length;i++){
      var p=String(items[i]).split('@');
      if(norm(p[0])!==n)continue;
      if(p.length>=9&&String(p[8]||'').trim()){mob++;if(!devOK(s,p[8]))newdev++;continue}
      if(p.length>=7&&String(p[3]||'').trim()&&String(p[4]||'').trim()){
        var usr=String(p[7]||'');
        if(usr&&norm(usr)===n)mob++; else sup++;
        continue;
      }
      mach++;
    }
    if(!mob&&!mach&&!sup)return null;
    if(mob)return {t:newdev?'موبايل · جهاز جديد':'موبايل',c:newdev?'#a15c00':'#0b5ea8',bg:newdev?'#fff4e0':'#eaf3fd',mob:true};
    if(sup)return {t:'مشرف',c:'#6b21a8',bg:'#f5ecfd',mob:false};
    return {t:'ماكينة',c:'#5a6a85',bg:'#f1f4f8',mob:false};
  }
  function devOK(s,dv){try{var a=(s&&s.access)||{};var r=a[String(dv)];return !!(r&&r.status==='approved')}catch(e){return false}}
  function srcStyle(last){
    return 'padding:6px 8px;font-size:12px;font-weight:800;border-bottom:1px solid #eef2f8;text-align:center;white-space:nowrap';
  }
  function mobFilter(){
    var p=document.getElementById('p-daily');if(!p)return;
    if(document.getElementById('egMobFilt'))return;
    var card=p.querySelector('.card')||p;
    var b=document.createElement('button');b.id='egMobFilt';b.type='button';
    b.textContent='بصمات الموبايل';
    b.style.cssText='margin:0 0 8px;padding:7px 12px;border:1.5px solid #0b5ea8;border-radius:999px;background:#fff;color:#0b3f6d;font:800 12.5px Tahoma,Arial,sans-serif;cursor:pointer;direction:rtl';
    b.onclick=function(){
      window.__egMobFilt=!window.__egMobFilt;
      b.setAttribute('data-on',window.__egMobFilt?'1':'0');
      b.style.background=window.__egMobFilt?'#0b5ea8':'#fff';
      b.style.color=window.__egMobFilt?'#fff':'#0b3f6d';
      try{decorate()}catch(e){}
    };
    if(window.__egMobFilt){b.setAttribute('data-on','1');b.style.background='#0b5ea8';b.style.color='#fff'}
    card.insertBefore(b,card.firstChild);
  }

  function decorate(){
    if(BUSY)return;
    if(!st()){loadState().then(function(){decorate()});return;}
    BUSY=true;
    try{
      var tables=document.querySelectorAll('table');
      for(var i=0;i<tables.length;i++){
        var t=tables[i];
        var head=t.querySelector('thead tr'); if(!head)continue;
        var di=dateCol(t,head);
        var rows=[],k;
        var all=[].slice.call(t.querySelectorAll('tbody tr'));
        for(k=0;k<all.length;k++){if(!all[k].hasAttribute('data-egsite-foot'))rows.push(all[k])}
        if(!rows.length)continue;
        var rdate=di<0?reportDate():'';
        if(di<0&&!rdate)continue;
        var fixed=fixedCode(t),perRow=0;
        for(k=0;k<rows.length;k++){if(codeFromRow(rows[k]))perRow++}
        if(!perRow&&!fixed)continue;
        var anyCode=true;
        var ths=[].slice.call(head.children);
        var lastStyle='';try{lastStyle=ths[ths.length-1].getAttribute('style')||''}catch(e){}
        var th=t.querySelector('th[data-egsite-th]');
        if(!th){
          th=document.createElement('th');th.textContent='الموقع';th.setAttribute('data-egsite-th','1');
          if(lastStyle)th.setAttribute('style',lastStyle);
          head.appendChild(th);
        }
        var ths2=t.querySelector('th[data-egsrc-th]');
        if(!ths2){
          ths2=document.createElement('th');ths2.textContent='مصدر البصمة';ths2.setAttribute('data-egsrc-th','1');
          if(lastStyle)ths2.setAttribute('style',lastStyle);
          head.appendChild(ths2);
        }
        var missing=0;
        for(k=0;k<rows.length;k++){
          var tr=rows[k],date=rdate;
          if(di>=0){var dc=tr.children[di];if(!dc)continue;var dtx=(dc.textContent||'').trim();if(!isDate(dtx))continue;date=dtx}
          var code=codeFromRow(tr)||(perRow?'':fixed);
          var got=siteFor(code,date);
          var td=tr.querySelector('td[data-egsite-td]');
          if(!td){td=document.createElement('td');td.setAttribute('data-egsite-td','1');tr.appendChild(td)}
          var vv=got.txt||'—';if(td.textContent!==vv)td.textContent=vv;
          if(got.mission){if(!td.hasAttribute('data-mission'))td.setAttribute('data-mission','1')}else if(td.hasAttribute('data-mission'))td.removeAttribute('data-mission');
          var stv=cellStyle(lastStyle,got.mission);if(td.getAttribute('style')!==stv)td.setAttribute('style',stv);
          if(!got.txt&&code&&hasAtt(code,date))missing++;
          var src=srcOf(st(),code,date);
          var td2=tr.querySelector('td[data-egsrc-td]');
          if(!td2){td2=document.createElement('td');td2.setAttribute('data-egsrc-td','1');tr.appendChild(td2)}
          if(src){if(td2.textContent!==src.t)td2.textContent=src.t;var sv=srcStyle(lastStyle)+';color:'+src.c+';background:'+src.bg;if(td2.getAttribute('style')!==sv)td2.setAttribute('style',sv);
            var svk=src.mob?'mob':(src.t==='مشرف'?'sup':'mach');if(tr.getAttribute('data-egsrc')!==svk)tr.setAttribute('data-egsrc',svk);}
          else{if(td2.textContent!=='—')td2.textContent='—';var sv2=srcStyle(lastStyle)+';color:#8a97a8';if(td2.getAttribute('style')!==sv2)td2.setAttribute('style',sv2);
            if(tr.hasAttribute('data-egsrc'))tr.removeAttribute('data-egsrc');}
        }
        var f=t.querySelector('tr[data-egsite-foot]');
        if(di>=0&&missing>0){
          if(!f){
            var tb=t.querySelector('tbody');
            if(tb){
              f=document.createElement('tr');f.setAttribute('data-egsite-foot','1');
              var c1=document.createElement('td');c1.setAttribute('data-egsite-footc','1');
              c1.setAttribute('style','font-weight:700;color:#8a5a00;background:#fff8e6;padding:7px 8px;font-size:12.5px');
              f.appendChild(c1);tb.appendChild(f);
            }
          }
          if(f){var cc=f.querySelector('td[data-egsite-footc]');
            if(cc){cc.colSpan=Math.max(1,ths.length);cc.textContent='أيام حضور من غير موقع مسجّل: '+missing}}
        }else if(f){try{f.parentElement.removeChild(f)}catch(e){}}
        t.setAttribute('data-egsite','1');
      }
      /* فلتر «بصمات الموبايل» — على جداول شاشة الحضور اليومي بس */
      var on=!!window.__egMobFilt;
      var daily=document.getElementById('p-daily');
      if(daily){
        var trs=daily.querySelectorAll('tbody tr');
        for(var q=0;q<trs.length;q++){
          var r0=trs[q];
          if(r0.hasAttribute('data-egsite-foot'))continue;
          if(!on){if(r0.style.display==='none')r0.style.display='';continue}
          if(!r0.hasAttribute('data-egsrc-td')&&!r0.querySelector('td[data-egsrc-td]')){r0.style.display='';continue}
          r0.style.display=(r0.getAttribute('data-egsrc')==='mob')?'':'none';
        }
      }
    }catch(e){}
    BUSY=false;
  }
  try{window.__egSiteDecorate=decorate;}catch(e){}
  function boot(){
    try{mobFilter()}catch(e){}
    setInterval(function(){try{mobFilter()}catch(e){}},2500);
    loadState().then(function(){setTimeout(decorate,600)});
    setInterval(decorate,3000);
    document.addEventListener('click',function(){setTimeout(decorate,350);setTimeout(decorate,1200)},true);
    document.addEventListener('change',function(){setTimeout(decorate,500);setTimeout(decorate,1500)},true);
    document.addEventListener('keyup',function(){setTimeout(decorate,700)},true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
