/* ===== Hot bite (phone-only) — UI: snapshot builder, Catch-log card, tag buttons ===== */
(function(){
'use strict';
const $=id=>document.getElementById(id),FT=window.FT,H=window.FTHot;
if(!H||!$('hbCard')){console.warn('hot bite: not mounted');return;}
const TZ='Australia/Brisbane',Q=15*60e3,AEST=10*3600e3,GEN=!!(window.BT&&BT.generic),SYS=FT.SYS||'baffle';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const toLocalInput=ms=>{const d=new Date(ms+AEST);return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;};
const fromLocalInput=v=>{const m=/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(v||'');return m?Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])-AEST:null;};
const fT=ms=>new Intl.DateTimeFormat('en-AU',{timeZone:TZ,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(ms)).replace(' am','am').replace(' pm','pm');
const fD=ms=>new Intl.DateTimeFormat('en-AU',{timeZone:TZ,weekday:'short',day:'numeric',month:'short'}).format(new Date(ms));
const rid=()=>Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>b.toString(16).padStart(2,'0')).join('');
const ptAt=(km,line)=>GEN?BT.pointOnLine(km,line||'M'):BT.pointAtKm(km);
/* ---- weather for any past/future session: forecast API first (back ~3 months), archive for older ---- */
const _wx=new Map();
async function wxFor(lat,lng,t0,t1){
  const day=ms=>new Date(ms+AEST).toISOString().slice(0,10),a=day(t0-4*864e5),b=day(t1+864e5),k=lat.toFixed(2)+','+lng.toFixed(2)+a+b;
  if(_wx.has(k))return _wx.get(k);
  const q=`latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&hourly=pressure_msl,wind_speed_10m,cloud_cover&timezone=Australia%2FBrisbane&wind_speed_unit=kmh&start_date=${a}&end_date=${b}`;
  let j=null;
  for(const base of ['https://api.open-meteo.com/v1/forecast?','https://archive-api.open-meteo.com/v1/archive?']){
    try{const r=await fetch(base+q);const x=await r.json();if(x&&x.hourly&&!x.error){j=x;break;}}catch(e){}}
  let fn=null;if(j){const tt=j.hourly.time.map(s=>MJ.parseLocalIso(s,TZ));fn=MJ.makeWxFn(tt,j.hourly);}
  _wx.set(k,fn);return fn;}
/* ---- snapshot of the conditions a session was fished in ---- */
async function snapshot(o){
  const {line,kmLo,kmHi,start,end}=o,mid=(start+end)/2;
  const kms=[...new Set([kmLo,(kmLo+kmHi)/2,kmHi].map(x=>+x.toFixed(2)))];
  const pm=ptAt((kmLo+kmHi)/2,line),lat=pm[0],lng=pm[1];
  const wx=await wxFor(lat,lng,start,end);
  const ev=MJ.sunMoonEvents(start-6*3600e3,end+6*3600e3,lat,lng);
  const riAll=[],per=[],alts=[],ws=[],cl=[],ps=[],sp=[];let moonNear=null,moonKind=null;
  for(const km of kms){const p=ptAt(km,line);const c=FT.biteCtx({kind:'hot',km,line:line||undefined,lat:p[0],lng:p[1]},start,end);
    const rs=c.slots.map(s=>s.ri).filter(x=>x!=null);if(rs.length){riAll.push(...rs);per.push({km,a:rs[0],b:rs[rs.length-1]});}
    for(const s of c.slots)alts.push(MJ.sunAlt(s.t,p[0],p[1]));}
  for(let t=Math.floor(start/Q)*Q;t<end;t+=Q){
    for(const x of ev.transits){const d=Math.abs(t-x.t)/60e3;if(moonNear==null||d<moonNear){moonNear=d;moonKind=x.over?'over':'under';}}
    const w=wx?wx(t):null;if(w){if(w.wind!=null)ws.push(w.wind);if(w.cloud!=null)cl.push(w.cloud);if(w.p!=null){ps.push(w.p);if(w.pmx!=null)sp.push(w.pmx-w.pmn);}}}
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,r1=x=>x==null?null:Math.round(x*10)/10;
  const ill=MJ.moonIllum(mid);let M=null;if(SYS==='baffle'){try{M=await H.loadMim();}catch(e){}}
  const mf=M?H.mimFeat(M,mid):null;
  return{ri:riAll.length?[Math.min(...riAll),Math.max(...riAll)]:null,riKm:per,
    moonNear:moonNear==null?null:Math.round(moonNear),moonKind,phase:+ill.phase.toFixed(3),spr:H.spring(ill.phase),
    alt:alts.length?[Math.round(Math.min(...alts)),Math.round(Math.max(...alts))]:null,
    wind:r1(mean(ws)),cloud:r1(mean(cl)),p:r1(mean(ps)),pspan:r1(mean(sp)),
    dQuiet:mf?mf.dQuiet:null,fl:mf?mf.fl:null,mimAbove:mf?mf.above:null,mimBase:mf?mf.base:null,wxOk:!!wx};}
function chips(sn){const c=[];if(!sn)return c;
  if(sn.ri)c.push('🌊 run-in '+H.fmtRi(sn.ri[0])+' → '+H.fmtRi(sn.ri[1])+' after the turn (km-by-km)');
  if(sn.moonNear!=null)c.push('🌙 moon '+(sn.moonNear<=75?(sn.moonKind==='over'?'overhead':'underfoot')+' within '+(sn.moonNear<=5?'the session':Math.round(sn.moonNear)+' min'):'transit '+Math.round(sn.moonNear/60*10)/10+' h away'));
  if(sn.spr!=null)c.push('🌓 springs '+(sn.spr>=0?'building':'easing')+' ('+Math.abs(sn.spr).toFixed(0)+' d to new/full)');
  if(sn.dQuiet!=null)c.push('💧 '+(sn.dQuiet<0.5?'fresh running':'~'+Math.round(sn.dQuiet)+' d since the last fresh')+(sn.mimAbove!=null?' · Mimdale '+(sn.mimAbove>=0?'+':'')+sn.mimAbove.toFixed(2)+' m vs base':''));
  if(sn.fl&&sn.fl.kind!=='none')c.push('🌧 '+sn.fl.kind+' flood peak '+sn.fl.peak+' m, '+Math.round(sn.fl.dPeak)+' d ago');
  else if(sn.fl)c.push('🌧 no flood/runoff in the app\'s flood-cycle window');
  if(sn.p!=null)c.push('🧭 '+Math.round(sn.p)+' hPa'+(sn.pspan!=null?', 72 h span '+sn.pspan.toFixed(0)+' hPa':''));
  if(sn.alt)c.push('☀ sun '+sn.alt[0]+'…'+sn.alt[1]+'°');
  if(sn.wind!=null)c.push('💨 '+Math.round(sn.wind)+' km/h'+(sn.cloud!=null?', cloud '+Math.round(sn.cloud)+'%':''));
  if(!sn.wxOk)c.push('⚠ weather unavailable (offline?) — pressure/wind not recorded');
  return c;}
/* ---- list ---- */
function lmName(km,line){const L=BT.LANDMARKS.filter(l=>Math.abs(l.km-km)<0.03&&(!GEN||(l.line||'M')===(line||'M')))[0];return L?L.name:null;}
function render(){const L=H.store.load().filter(e=>e.sys===SYS).sort((a,b)=>b.start-a.start);
  $('hbCount').textContent=L.length?'· '+L.length+' tagged':'';
  const conf=H.confOf(L.length);
  $('hbSum').innerHTML=L.length?`Pattern confidence: <b>${conf.lab}</b> (${L.length} tagged session${L.length>1?'s':''}; low with 1, medium 2–4, strong at 5+). Matching windows get a 🔥 badge in <b>Bite times</b> and a modest score nudge (up to +${Math.round(7*conf.k)}).`
   :'No hot bites tagged yet. Add one below (or tap ☆ on a logged session) and Bite times will start flagging windows that match.';
  $('hbList').innerHTML=L.map(e=>{const a=e.names&&e.names[0],b=e.names&&e.names[1];const reach=(a&&b&&a!==b?esc(a)+' → '+esc(b):esc(a||b||''))+` <span class="mut">(km ${e.kmLo.toFixed(1)}${e.kmHi!==e.kmLo?'–'+e.kmHi.toFixed(1):''})</span>`;
    return `<div class="hbitem"><div class="hbt">🔥 <b>${fD(e.start)} ${fT(e.start)}–${fT(e.end)}</b> · ${reach}${e.sid?' <span class="ctag">from log</span>':''}</div>
      <div class="hbchips">${chips(e.snap).map(x=>'<span>'+esc(x)+'</span>').join('')}</div>${e.note?`<div class="mut">${esc(e.note)}</div>`:''}
      <div class="row" style="margin-top:6px"><button class="sm" data-hbgo="${e.id}">🎣 See Bite times here</button><button class="sm" data-hbre="${e.id}">↻ Re-snapshot</button><button class="sm" data-hbrm="${e.id}">🗑 Remove</button></div></div>`;}).join('');
  $('hbList').querySelectorAll('[data-hbrm]').forEach(b=>b.onclick=()=>{if(confirm('Remove this hot-bite tag?'))H.remove(b.dataset.hbrm);});
  $('hbList').querySelectorAll('[data-hbre]').forEach(b=>b.onclick=async()=>{const e=H.store.load().find(x=>x.id===b.dataset.hbre);if(!e)return;b.disabled=true;
    try{e.snap=await snapshot(e);const a=H.store.load();a[a.findIndex(x=>x.id===e.id)]=e;H.store.save(a);}catch(err){console.error(err);msg('⚠ '+err.message);}b.disabled=false;});
  $('hbList').querySelectorAll('[data-hbgo]').forEach(b=>b.onclick=()=>{const e=H.store.load().find(x=>x.id===b.dataset.hbgo);if(!e||!FT.biteGo)return;
    const km=+((e.kmLo+e.kmHi)/2).toFixed(2),p=ptAt(km,e.line),day=new Date().toISOString().slice(0,10);
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date());
    FT.biteGo(Object.assign({name:(lmName(km,e.line)||'km '+km.toFixed(1))+' — '+(GEN?FT.SYSSHORT:'Baffle Ck'),lat:p[0],lng:p[1],tz:TZ,baffleKm:km},GEN?{baffleLine:e.line||'M',sys:SYS}:(e.line&&e.line!=='B'?{baffleLine:e.line}:{})),today);FT.showTab('bite');});}
function msg(h,ok){const m=$('hbMsg');m.innerHTML=h;m.className='mut'+(ok?' hbok':'');}
/* ---- add a (past) hot session ---- */
function fillSpots(){const L=BT.LANDMARKS,opt=(l,i)=>`<option value="${i}">${l.custom?'★ ':''}${esc(l.name)} (${l.km.toFixed(1)} km${GEN&&l.line&&l.line!=='M'?' '+esc(l.line):''})</option>`;
  const h='<option value="">— pick a spot —</option>'+L.map((l,i)=>[l,i]).sort((a,b)=>a[0].km-b[0].km).map(x=>opt(x[0],x[1])).join('');
  const k=$('hbFrom').value,k2=$('hbTo').value;$('hbFrom').innerHTML=h;$('hbTo').innerHTML=h;$('hbFrom').value=k;$('hbTo').value=k2;}
function openForm(){const now=Math.floor(Date.now()/Q)*Q;$('hbForm').hidden=false;
  if(!$('hbS0').value){$('hbS0').value=toLocalInput(now-3*3600e3);$('hbS1').value=toLocalInput(now);}
  fillSpots();msg('');}
async function saveForm(){
  const s=fromLocalInput($('hbS0').value),e=fromLocalInput($('hbS1').value),a=$('hbFrom').value,b=$('hbTo').value;
  if(s==null||e==null||e<=s)return msg('⚠ Set a start and a later end time.');
  if(e>Date.now()+5*60e3)return msg('⚠ The end time is in the future.');
  if(e-s>16*3600e3)return msg('⚠ Sessions are limited to 16 h.');
  if(a===''&&b==='')return msg('⚠ Pick at least one spot (use the same spot twice for a single spot).');
  const A=BT.LANDMARKS[+(a!==''?a:b)],B=BT.LANDMARKS[+(b!==''?b:a)];
  if(GEN&&(A.line||'M')!==(B.line||'M'))return msg('⚠ Both spots must be on the same creek line.');
  if(!GEN&&(A.line||'B')!==(B.line||'B'))return msg('⚠ Both spots must be on the same line (main creek or the same side creek).');
  const kmLo=Math.min(A.km,B.km),kmHi=Math.max(A.km,B.km),line=(A.line&&A.line!=='B'&&A.line!=='M')?A.line:(GEN?(A.line||'M'):null);
  $('hbSave').disabled=true;msg('<span class="spin"></span> Taking the snapshot (tide model, moon, gauges, pressure)…');
  try{const ent={id:rid(),v:1,sys:SYS,line:line||null,kmLo,kmHi,start:s,end:e,names:[A.name,B.name],note:$('hbNote').value.trim().slice(0,200),created:Date.now()};
    ent.snap=await snapshot(ent);H.add(ent);$('hbForm').hidden=true;$('hbNote').value='';
    msg('🔥 Saved on this phone. '+chips(ent.snap).slice(0,4).map(esc).join(' · '),true);FT.biteRefreshIfBaffle&&FT.biteRefreshIfBaffle();}
  catch(err){console.error(err);msg('⚠ Couldn’t take the snapshot: '+esc(err.message||err));}
  $('hbSave').disabled=false;}
/* tag a logged catch-log session (phone only; the session record itself is not changed) */
async function tagSession(s,btn){
  if(!s||s.end==null)return;const ex=H.store.load().find(e=>e.sid===s.id);
  if(ex){if(confirm('Remove the 🔥 hot-bite tag from this session?'))H.removeSid(s.id);return;}
  const sp=s.spot;if(!sp||sp.km==null){alert('This session has no creek spot (off-channel), so the tide-stage snapshot can’t be taken. Hot-bite tags need a creek spot.');return;}
  if(btn)btn.disabled=true;
  try{const ent={id:rid(),v:1,sid:s.id,sys:sp.sys||SYS,line:(sp.line&&sp.line!=='B'&&sp.line!=='M')?sp.line:(GEN?(sp.line||'M'):null),kmLo:+(sp.km-0.5).toFixed(2),kmHi:+(sp.km+0.5).toFixed(2),start:s.start,end:s.end,names:[sp.name||null,null],note:'',created:Date.now()};
    if(ent.sys!==SYS){alert('Switch to that river system first, then tag the session.');if(btn)btn.disabled=false;return;}
    ent.snap=await snapshot(Object.assign({},ent,{kmLo:sp.km,kmHi:sp.km}));H.add(ent);msg('🔥 Session tagged on this phone.',true);}
  catch(err){console.error(err);alert('Couldn’t take the snapshot: '+(err.message||err));}
  if(btn)btn.disabled=false;}
$('hbAdd').onclick=openForm;$('hbCancel').onclick=()=>{$('hbForm').hidden=true;};$('hbSave').onclick=saveForm;
if(FT.spots)FT.spots.onChange.push(()=>{fillSpots();render();});
H.onChange.push(()=>{render();if(FT.catchLog&&FT.catchLog.reload)FT.catchLog.reload();});
FT.onTab.push(t=>{if(t==='log')render();});
FT.hot={snapshot,tagSession,render,openForm,saveForm,chips};
render();if(FT.catchLog&&FT.catchLog.reload)FT.catchLog.reload();
document.body.dataset.hotReady='1';
})();
