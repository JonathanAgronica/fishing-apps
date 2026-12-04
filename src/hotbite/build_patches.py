# Hot bite (phone-only tag + pattern badge + modest nudge) and the interim "rising tide + moon overhead" light-penalty ease.
# exec'd from build.py after the adj patches (before IDs are namespaced), so $('windows') etc. below are un-prefixed.
HOT_CORE=open(f'{SRC}/hotbite/core.js').read();HOT_UI=open(f'{SRC}/hotbite/ui.js').read()
HOT_CSS=open(f'{SRC}/hotbite/hot.css').read();HOT_HTML=open(f'{SRC}/hotbite/tab.html').read()
# --- scoring core -----------------------------------------------------------------------------------------------
mj_core=patch(mj_core,"stepMin=15,weekRange,runIn,spotType,fresh,spotDepth}=opts;","stepMin=15,weekRange,runIn,spotType,fresh,spotDepth,hot}=opts;")
mj_core=patch(mj_core,"    const L=lightFactor(sunAlt(t,lat,lng),wx?wx.cloud:null,wx?wx.rain:null,wx?wx.code:null);","    let L=lightFactor(sunAlt(t,lat,lng),wx?wx.cloud:null,wx?wx.rain:null,wx?wx.code:null);")
# interim global tweak: rising water at this km (km-specific extremes = travelling run-in wave) AND the moon within ~1 h of overhead
# eases the bright-sun light penalty by up to 20% of the gap to full light (≈ +4–6 points in full sun; nothing at night/twilight).
mj_core=patch(mj_core,"    const S=solunarFactor(t,ev);\n    const sst=sstFn","""    const S=solunarFactor(t,ev);
    if(T&&T.rising&&S.major&&S.ev&&S.ev.over&&S.v>0&&L.v<0.97){const e=0.2*S.v;L={v:L.v+(1-L.v)*e,label:L.label+' (eased: rising tide + moon overhead)',eased:e};}
    const sst=sstFn""")
mj_core=patch(mj_core,"  const pts=[];\n  for(let t=t0;t<t1;t+=stepMin*60e3){\n    const wx=wxFn","""  /* hot-bite helpers: minutes since the run-in start AT THIS KM (travelling wave) and minutes to the nearest major solunar transit */
  const hotRi=t=>{if(!runIn||!runIn.length)return null;let b=null;for(const r of runIn){if(r.t<=t+3600e3&&(b==null||r.t>b.t))b=r;}return b&&t-b.t<=13*3600e3?Math.round((t-b.t)/60e3):null;};
  const hotMo=t=>{let m=null,k=null;for(const x of ev.transits){const d=Math.abs(t-x.t)/60e3;if(m==null||d<m){m=d;k=x.over?'over':'under';}}return [m,k];};
  const pts=[];
  for(let t=t0;t<t1;t+=stepMin*60e3){
    const wx=wxFn""")
mj_core=patch(mj_core,"score=Math.max(0,Math.min(100,score*(1+DEP.adj)));\n","score=Math.max(0,Math.min(100,score*(1+DEP.adj)));\n    let HOT=null;if(hot&&hot.at){const mo=hotMo(t);HOT=hot.at({t,ri:hotRi(t),mo:mo[0],mk:mo[1],alt:sunAlt(t,lat,lng),wx,phase:illum.phase});if(HOT&&HOT.pts>0)score=Math.min(100,score+HOT.pts);}\n")
mj_core=patch(mj_core,"pts.push({t,score:Math.round(score),DEP:T?DEP:null,L,T,","pts.push({t,score:Math.round(score),HOT,DEP:T?DEP:null,L,T,")
# --- Bite times UI ----------------------------------------------------------------------------------------------
mj_ui=patch(mj_ui,"weather_code,cape,lifted_index&timezone=auto&wind_speed_unit=kmh&start_date=${start}&end_date=${end}`","weather_code,cape,lifted_index&timezone=auto&wind_speed_unit=kmh&start_date=${MJ.addDays(dateStr,-4)}&end_date=${end}`")
mj_ui=patch(mj_ui,"  const fresh=BZ!=null?await getFresh().catch(()=>null):null;\n","  const fresh=BZ!=null?await getFresh().catch(()=>null):null;\n  const HOTO=(BZ!=null&&window.FTHot)?await FTHot.prep({sys:window.FT.SYS||'baffle',line:loc.baffleLine,km:loc.baffleKm}).catch(e=>{console.error('hot',e);return null;}):null;\n")
mj_ui=patch(mj_ui,"spotType:SPT,fresh,spotDepth:SPD}));}","spotType:SPT,fresh,spotDepth:SPD,hot:HOTO}));}")
mj_ui=patch(mj_ui,"wxFn,sstFn,fresh,runId:Date.now()};","wxFn,sstFn,fresh,hot:HOTO,runId:Date.now()};")
mj_ui=patch(mj_ui,"function reasons(p){const tz=state.tz,r=[];","function reasons(p){const tz=state.tz,r=[];\n  if(p.HOT&&p.HOT.badge)r.push('🔥 Matches your hot-bite pattern ('+Math.round(p.HOT.m*100)+'%, '+p.HOT.conf+' confidence)');")
mj_ui=patch(mj_ui,"function reasons(p){","""function hotOf(a,b){let best=null;const d=state.days[state.sel];for(const p of d.pts){if(p.t>=a&&p.t<b&&p.HOT&&p.HOT.badge&&(!best||p.HOT.m>best.m))best=p.HOT;}return best;}
function hotBadge(w){const h=hotOf(w.start,w.end);if(!h)return '';return `<div class="hotb">🔥 Matches your hot-bite pattern <span>· ${h.conf} confidence (${h.n} tagged session${h.n>1?'s':''}) · ${Math.round(h.m*100)}% match${h.pts>=0.5?' · +'+Math.round(h.pts)+' pts':''}</span><small>${esc(h.why.join(' · '))}${h.miss.length?' — not matching: '+esc(h.miss.join(', ')):''}</small></div>`;}
function reasons(p){""")
mj_ui=patch(mj_ui,"$('windows').innerHTML=d.windows.length?","$('windows').innerHTML=(d.windows.length?")
mj_ui=patch(mj_ui,":'<p class=\"mut\">No standout windows.</p>';",":'<p class=\"mut\">No standout windows.</p>')+hotRuns(d);")
mj_ui=patch(mj_ui,"function hotBadge(w){","""function hotRuns(d){const R=[];let cur=null;for(const p of d.pts){if(p.HOT&&p.HOT.badge){if(cur&&p.t-cur.e<=15*60e3){cur.e=p.t;if(p.HOT.m>cur.h.m)cur.h=p.HOT;}else{cur={s:p.t,e:p.t,h:p.HOT};R.push(cur);}}}
  return R.length?`<div class="hotb">🔥 Hot-bite match times<small>${R.map(r=>fmtT(r.s,state.tz)+'–'+fmtT(r.e+15*60e3,state.tz)+' ('+Math.round(r.h.m*100)+'%, '+r.h.conf+' confidence)').join(' · ')}</small></div>`:'';}
function hotBadge(w){""")
mj_ui=patch(mj_ui,'<div class="t">${fmtT(w.start,tz)} – ${fmtT(w.end,tz)}</div><ul>','<div class="t">${fmtT(w.start,tz)} – ${fmtT(w.end,tz)}</div>${hotBadge(w)}<ul>')
mj_ui=patch(mj_ui,'<div class="stars">${stars(d.rating)}</div>${wxDayTxt(d,true)?','<div class="stars">${stars(d.rating)}</div>${d.pts.some(p=>p.HOT&&p.HOT.badge)?`<div class="ds" style="color:#ffb15c">🔥 hot-bite match</div>`:""}${wxDayTxt(d,true)?')
mj_css+="\n"+HOT_CSS+"\n"
mj_main=patch(mj_main,"    <details><summary>Solunar (≈14%)</summary>","""    <details><summary>🔥 Hot bite pattern &amp; the light-penalty ease</summary><p><b>Hot bite (phone only):</b> in the Catch log tab, tag a session (☆ on a logged session, or <i>Add a hot session</i> for a past one). The app snapshots the conditions: how long after the run-in start <i>at each km</i> the water was (the tide wave travels up the creek), the moon transit, days since the last fresh and flood, pressure and its 72 h span, springs/neaps, light and wind. Bite-times windows that match get a 🔥 badge and up to +7 points (½ strength with one tagged session, ¾ with 2–4, full at 5+). Tags never leave the phone.</p><p><b>Light-penalty ease:</b> when the water is <i>rising</i> at your km and the moon is within ~1 h of overhead, the bright-sun light penalty is eased by up to 20% of its gap (about +4–6 points in full sun; none at night).</p></details>
    <details><summary>Solunar (≈14%)</summary>""")
