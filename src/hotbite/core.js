/* ===== Hot bite (phone-only) — core: store, condition features, pattern matcher =====
   Mac tags a session as a "hot bite" (from the Catch log, or by adding a past one). The app snapshots the conditions that
   session was fished in (travelling run-in age at the km band, moon transit, days since the last fresh, pressure, spring/neap,
   light, wind) and later flags Bite-times windows whose conditions match, with a modest score nudge.
   PRIVACY: everything here lives only in this phone's localStorage ('mj_hotbite'). It is never part of a catch-log session
   record, the shared-catches relay, the CSV export, or the repo. (Spot names are whatever the phone's own spots file calls them.)
   Match = weighted share of the tagged session's conditions that a slot meets (see FEATS); the nudge is modest by design:
   at most +7 points, scaled by confidence (1 tagged session ≈ ½, 2–4 ≈ ¾, 5+ = full). */
(function(root){'use strict';
const KEY='mj_hotbite',DAY=864e5,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=l=>(!l||l==='M')?'B':l;
const store={
  load(){try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}},
  save(a){try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){}H.onChange.forEach(f=>{try{f();}catch(e){console.error(e);}});}};
/* ---- fresh-flow (Mimdale) history: Baffle only ---- */
let _mim={at:0,M:null};
async function loadMim(){if(_mim.M&&Date.now()-_mim.at<30*60e3)return _mim.M;
  const E0=Date.UTC(2025,11,31,14),MP=new Map();
  const txt=async u=>{try{const r=await fetch(u+(u.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'});return r.ok?await r.text():null;}catch(e){return null;}};
  try{const t=await txt('data/gauges.json');const j=t?JSON.parse(t):null;for(const x of (j&&j.series&&j.series.mimdale)||[])MP.set(x[0],x[1]);}catch(e){}
  const c=await txt('data/539132_mimdale.csv');
  if(c)for(const l of c.split('\n').slice(1)){const m=/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d),(-?[\d.]+)/.exec(l);if(m)MP.set(Math.round((Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])-36e6-E0)/60e3),+m[6]);}
  _mim={at:Date.now(),M:[...MP.entries()].sort((a,b)=>a[0]-b[0])};return _mim.M;}
/* fresh / flood features as at time t (series truncated to t, so a past session sees what the app would have seen).
   dQuiet = days since Mimdale last stood > base+0.08 m (0 if it is above that now); fl = the app's own flood-cycle state. */
function mimFeat(M,t,now){
  if(!M||M.length<10||!root.MJ)return null;now=now==null?Date.now():now;const E0=Date.UTC(2025,11,31,14);
  const tt=Math.min(t,now),lim=(tt-E0)/60e3,add=Math.max(0,t-now)/DAY;
  const X=M.filter(x=>x[0]<=lim);if(X.length<10||lim-X[X.length-1][0]>3*1440)return null;
  const rec=X.filter(x=>x[0]>=lim-30*1440).map(x=>x[1]).sort((a,b)=>a-b),base=rec[Math.floor(rec.length*0.1)];
  const last=X[X.length-1][1];let dQ=null;
  if(last>base+0.08)dQ=0;else{for(let i=X.length-1;i>=0;i--){if(X[i][1]>base+0.08){dQ=(lim-X[i][0])/1440;break;}}}
  let F=null;try{F=MJ.floodState(X,null,tt);}catch(e){}
  const o={base:+base.toFixed(2),level:last,above:+(last-base).toFixed(2),dQuiet:dQ==null?null:+(dQ+(dQ===0&&last>base+0.08?0:add)).toFixed(1),fl:{kind:'none'}};
  if(F&&(F.kind==='big'||F.kind==='light')){o.fl={kind:F.kind,peak:+F.peak.toFixed(2),rise:+F.rise.toFixed(2),dPeak:+((tt-F.peakT)/DAY+add).toFixed(1),dOnset:+((tt-F.onsetT)/DAY+add).toFixed(1)};}
  return o;}
/* spring/neap: signed days to the nearest new/full moon (+ = approaching, i.e. tides building; − = past) */
function spring(phase){if(phase==null)return null;const d=Math.min(phase,Math.abs(phase-0.5),1-phase)*29.53;const building=(phase>0.75)||(phase>0.25&&phase<0.5);return +(building?d:-d).toFixed(1);}
/* ---- matcher ----
   A "slot" context c: {t, ri (min since the run-in start AT THIS KM — travelling wave), mo (min to nearest major solunar transit),
   alt (sun altitude °), wx {p,pmn,pmx,wind,cloud}, phase}. */
const FEATS=[
 ['D','ri',3,(s,c)=>{if(!s.ri)return null;if(c.ri==null)return [false,'run-in age'];
   /* travelling wave: compare with the run-in age window the tagged session had at the nearest sampled km */
   let lo=s.ri[0],hi=s.ri[1];if(s.riKm&&s.riKm.length&&c.km!=null){let b=null;for(const q of s.riKm)if(b==null||Math.abs(q.km-c.km)<Math.abs(b.km-c.km))b=q;if(b&&Math.abs(b.km-c.km)<=1.6){lo=Math.min(b.a,b.b);hi=Math.max(b.a,b.b);}}
   return [c.ri>=lo-45&&c.ri<=hi+45,'tide on the run-in ('+fmtRi(c.ri)+' after the turn here)'];}],
 ['D','moon',2,(s,c)=>s.moonNear!=null&&s.moonNear<=75?(c.mo==null?[false,'moon']:[c.mo<=75&&(!s.moonKind||c.mk===s.moonKind),'moon '+(s.moonKind==='under'?'underfoot':'overhead')+' within ~1 h']):null],
 ['R','fresh',1.5,(s,c)=>s.dQuiet!=null&&c.mf&&c.mf.dQuiet!=null?[Math.abs(c.mf.dQuiet-s.dQuiet)<=Math.max(3,0.35*s.dQuiet),'~'+Math.round(c.mf.dQuiet)+' d since the last fresh']:null],
 ['R','flood',0.5,(s,c)=>s.fl&&c.mf&&c.mf.fl?(s.fl.kind==='none'&&c.mf.fl.kind==='none'?[true,'no recent flood']:s.fl.kind!=='none'&&c.mf.fl.kind!=='none'?[Math.abs(c.mf.fl.dPeak-s.fl.dPeak)<=Math.max(7,0.25*s.fl.dPeak),Math.round(c.mf.fl.dPeak)+' d since flood peak']:[false,'flood cycle']):null],
 ['R','press',1,(s,c)=>s.p!=null&&c.wx&&c.wx.p!=null?[Math.abs(c.wx.p-s.p)<=6&&(s.pspan==null||c.wx.pmx==null||Math.abs((c.wx.pmx-c.wx.pmn)-s.pspan)<=5),'pressure '+Math.round(c.wx.p)+' hPa'+(c.wx.pmx!=null?' (72 h span '+(c.wx.pmx-c.wx.pmn).toFixed(0)+')':'')]:null],
 ['R','spring',1,(s,c)=>s.spr!=null&&c.spr!=null?[Math.abs(c.spr-s.spr)<=3.5,(c.spr>=0?'springs building':'springs easing')+' ('+Math.abs(c.spr).toFixed(0)+' d)']:null],
 ['D','light',2,(s,c)=>s.alt&&c.alt!=null?[c.alt>=s.alt[0]-10&&c.alt<=s.alt[1]+10,'light (sun '+Math.round(c.alt)+'°)']:null],
 ['R','wind',0.5,(s,c)=>s.wind!=null&&c.wx&&c.wx.wind!=null?[Math.abs(c.wx.wind-s.wind)<=12,'wind '+Math.round(c.wx.wind)+' km/h']:null]];
function fmtRi(m){if(m==null)return '—';const a=Math.abs(m);return (m<0?'−':'')+(a<60?a+' min':(a/60).toFixed(1)+' h');}
function matchOne(e,c){const s=e.snap;if(!s)return null;const G={D:[0,0],R:[0,0]},why=[],miss=[];let tide=null;
  for(const [grp,k,wt,f] of FEATS){const r=f(s,c);if(!r)continue;G[grp][1]+=wt;if(r[0]){G[grp][0]+=wt;why.push(r[1]);}else miss.push(r[1]);if(k==='ri')tide=r[0];}
  if(!G.D[1])return null;
  /* D = the conditions that change hour to hour (tide stage up the creek, moon transit, light); R = the slowly-changing regime
     (days since fresh/flood, pressure, springs, wind) — nearly constant across a week, so it only modifies the match */
  const D=G.D[0]/G.D[1],R=G.R[1]?G.R[0]/G.R[1]:1;let m=0.75*D+0.25*R;
  if(tide===false)m=Math.min(m,0.6);   /* the tide stage is the core of the pattern: no tide match, no badge */
  return{m,why,miss};}
function confOf(n){return n>=5?{lab:'strong',k:1}:n>=2?{lab:'medium',k:0.75}:{lab:'low',k:0.5};}
/* prep(spot): spot {sys,line,km}. Returns {n,conf,at(c)} or null when no tagged session covers that spot. */
async function prep(spot){
  const all=store.load();const ln=norm(spot.line);
  const E=all.filter(e=>e.sys===spot.sys&&norm(e.line)===ln&&spot.km!=null&&spot.km>=e.kmLo-1.5&&spot.km<=e.kmHi+1.5);
  if(!E.length)return null;
  let M=null;if(spot.sys==='baffle'){try{M=await loadMim();}catch(e){}}
  const now=Date.now(),conf=confOf(E.length),cache=new Map();
  const mfAt=t=>{if(!M)return null;const k=Math.floor(Math.min(t,now)/36e5)+':'+(t>now?Math.floor((t-now)/36e5):0);let v=cache.get(k);if(v===undefined){v=mimFeat(M,t,now);cache.set(k,v);}return v;};
  return{n:E.length,conf:conf.lab,entries:E,at(c){
    c.mf=mfAt(c.t);c.spr=spring(c.phase);c.km=spot.km;
    let best=null;for(const e of E){const r=matchOne(e,c);if(r&&(!best||r.m>best.m))best=r;}
    if(!best)return null;
    const pts=best.m>=0.8?conf.k*7*clamp((best.m-0.75)/0.25,0,1):0;
    return{m:+best.m.toFixed(2),badge:best.m>=0.8,pts:+pts.toFixed(2),n:E.length,conf:conf.lab,why:best.why,miss:best.miss};}};}
const H={KEY,store,loadMim,mimFeat,spring,matchOne,prep,confOf,fmtRi,FEATS,onChange:[],
  hasSid:id=>store.load().some(e=>e.sid===id),
  add(e){const a=store.load();a.push(e);store.save(a);return e;},
  remove(id){store.save(store.load().filter(e=>e.id!==id));},
  removeSid(id){store.save(store.load().filter(e=>e.sid!==id));}};
root.FTHot=H;
})(typeof window!=='undefined'?window:globalThis);
