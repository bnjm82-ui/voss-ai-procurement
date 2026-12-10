/* Voss AI Cockpit: Gebäudemodell (IFC-Ableitung, fiktive Beispielplanung). Geometrie aus Prototyp v1, Zeichnungen v2 mit Massketten und Details. */
(function(){
const tr=(s,p)=>window.VT(s,p),trx=s=>typeof s==="string"?window.VTX(s):s,DZ=()=>window.VDEZ();
const M={L:44,D:16.3,H:3.4,sl:0.3,nF:3,c1:19.8,c2:24.2};
const BAYS=[0,6.6,13.2,24.2,30.8,37.4];
const EG={N:["whg","cowork","cowork","whg","whg","whg"],S:["technik","velo","wasch","lobby","lounge","lounge"]};
const RN={whg:tr("Apartment"),cowork:tr("Co-Working"),technik:tr("Technik"),velo:tr("Velo / Lager"),wasch:tr("Waschsalon"),lobby:tr("Eingang / Lobby"),lounge:tr("Lounge")};
const FN=[tr("EG"),tr("1.OG"),tr("2.OG")];
const COL={bestand:"#b3ada2","271":"#ff6a13","221":"#2f6fde","273":"#8a5a2b","281":"#f2e3c6","282":"#bfe6e2","251":"#0b7a75","258":"#7a3e9d","90":"#5b7894","283":"#d9d2f0","228":"#c0392b","224":"#4b5563","222":"#9aa5b1","211":"#b9b2a6"};
const LBL={"271":tr("Gipser, Trennwände"),"221":tr("Fenster"),"273":tr("Türen, Einbauschränke"),"281":tr("Bodenbeläge"),"282":tr("Wandbeläge Bad"),"251":tr("Sanitärapparate"),"258":tr("Küchen"),"90":tr("Möbel"),"283":tr("Akustikdecke Korridor"),"228":tr("Sonnenschutz")};
const mir=r=>Object.assign({},r,{y1:M.D-r.y2,y2:M.D-r.y1,op:r.op&&r.axis==="y"?r.op.map(o=>({...o,a:M.D-o.b,b:M.D-o.a})):r.op});
const rect=(x1,y1,x2,y2,k,axis,op)=>({x1,y1,x2,y2,k,axis:axis||(x2-x1>=y2-y1?"x":"y"),op:op||[]});

function rooms(f){const r=[];let n=1;
 ["N","S"].forEach(b=>BAYS.forEach((x0,i)=>{const t=f?"whg":EG[b][i];const o={f,b,x0,x1:x0+6.6,t,y1:b==="N"?0.4:9.025,y2:b==="N"?7.275:15.9};if(t==="whg"){o.id=`${f}.${String(n).padStart(2,"0")}`;n++}r.push(o)}));
 return r}

function walls(f){const W=[],rs=rooms(f);
 // Fassaden (Bestand)
 const winN=[],winS=[];
 BAYS.forEach((x0,i)=>{winN.push({a:x0+0.9,b:x0+2.5,t:"win"},{a:x0+4.1,b:x0+5.7,t:"win"});
  if(f===0&&i===3)winS.push({a:x0+1.0,b:x0+3.0,t:"door"},{a:x0+4.1,b:x0+5.7,t:"win"});else winS.push({a:x0+0.9,b:x0+2.5,t:"win"},{a:x0+4.1,b:x0+5.7,t:"win"})});
 winN.push({a:21.2,b:22.8,t:"win"});
 W.push(rect(0,0,M.L,0.4,"bestand","x",winN),rect(0,M.D-0.4,M.L,M.D,"bestand","x",winS),
  rect(0,0.4,0.4,M.D-0.4,"bestand","y",[{a:7.55,b:8.75,t:"win"}]),rect(M.L-0.4,0.4,M.L,M.D-0.4,"bestand","y",[{a:7.55,b:8.75,t:"win"}]));
 // Kern (Bestand)
 W.push(rect(19.8,0.4,20.05,7.275,"bestand","y"),rect(23.95,0.4,24.2,7.275,"bestand","y"),rect(19.8,9.025,20.05,15.9,"bestand","y"),rect(23.95,9.025,24.2,15.9,"bestand","y"),
  rect(19.8,7.275,24.2,7.425,"bestand","x",[{a:21.5,b:22.5,t:"door"}]),rect(19.8,8.875,24.2,9.025,"bestand","x",[{a:20.6,b:21.6,t:"door"}]));
 // Korridorwände (neu, BKP 271)
 const dN=[],dS=[];BAYS.forEach(x0=>{dN.push({a:x0+2.65,b:x0+3.55,t:"door"});dS.push({a:x0+2.65,b:x0+3.55,t:"door"})});
 W.push(rect(0.4,7.275,19.8,7.425,"271","x",dN.filter(o=>o.a<19.8)),rect(24.2,7.275,M.L-0.4,7.425,"271","x",dN.filter(o=>o.a>24)),
  rect(0.4,8.875,19.8,9.025,"271","x",dS.filter(o=>o.a<19.8)),rect(24.2,8.875,M.L-0.4,9.025,"271","x",dS.filter(o=>o.a>24)));
 // Wohnungstrennwände
 [6.6,13.2,30.8,37.4].forEach(c=>{const nOpen=f===0&&c===13.2,sOpen=f===0&&c===37.4;
  W.push(rect(c-0.075,0.4,c+0.075,7.275,"271","y",nOpen?[{a:2.6,b:4.6,t:"open"}]:[]),rect(c-0.075,9.025,c+0.075,15.9,"271","y",sOpen?[{a:11.6,b:13.6,t:"open"}]:[]))});
 // Bäder
 rs.filter(r=>r.t==="whg").forEach(r=>{const x0=r.x0;const a=[rect(x0+0.075,4.8,x0+2.6,4.9,"271","x"),rect(x0+2.5,4.9,x0+2.6,7.275,"271","y",[{a:6.0,b:6.8,t:"door"}])];
  a.forEach(w=>W.push(r.b==="N"?w:mir(w)))});
 return W}

function fixtures(f){const F=[];
 rooms(f).filter(r=>r.t==="whg").forEach(r=>{const x0=r.x0;
  const a=[{x1:x0+5.875,y1:4.4,x2:x0+6.525,y2:7.1,k:"258",n:"Küche"},{x1:x0+0.2,y1:6.55,x2:x0+0.6,y2:7.15,k:"251",n:"WC"},{x1:x0+1.0,y1:6.75,x2:x0+1.6,y2:7.2,k:"251",n:"Lavabo"},
   {x1:x0+1.5,y1:4.95,x2:x0+2.45,y2:5.9,k:"251",n:"Dusche"},{x1:x0+0.075,y1:1.2,x2:x0+2.075,y2:2.8,k:"90",n:"Bett"},{x1:x0+4.2,y1:2.6,x2:x0+6.2,y2:3.45,k:"90",n:"Sofa"},
   {x1:x0+4.6,y1:1.0,x2:x0+5.4,y2:1.8,k:"90",n:"Tisch"},{x1:x0+0.075,y1:3.0,x2:x0+0.675,y2:4.75,k:"273",n:"Schrank"}];
  a.forEach(o=>F.push(r.b==="N"?o:mir(o)))});
 return F}

/* ===================== Zeichnungs-Werkzeuge ===================== */
const st={hl:null,floor:1,col:true,sel:null,view:"sued",det:"boden",detVar:"wohnen",expl:0,upto:3,col3:true};
const f2=v=>v.toFixed(2);
const fm=v=>(Math.round(v*100)/100).toFixed(2);           // Meter, 2 Dezimalen (CH-Planformat)
const fmm=v=>String(Math.round(v));                       // Millimeter
const T=(x,y,t,cls,extra)=>`<text x="${f2(x)}" y="${f2(y)}" class="${cls||"t2"}" ${extra||""}>${trx(t)}</text>`;
const L=(x1,y1,x2,y2,cls)=>`<line x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}" class="${cls||"ln"}"/>`;
const Rr=(x,y,w,h,fill,extra)=>`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(0,w))}" height="${f2(Math.max(0,h))}" fill="${fill}" ${extra||""}/>`;
// Masskette horizontal: Punkte xs auf Höhe y; ext = Länge Hilfslinie Richtung Objekt (Vorzeichen!)
function dimH(xs,y,ts,fmt,ext){fmt=fmt||fm;let s=`<g class="dim">`+L(xs[0],y,xs[xs.length-1],y,"dl");const k=ts*0.32;
 xs.forEach(x=>{s+=L(x-k,y+k,x+k,y-k,"dt");if(ext)s+=L(x,y-ts*0.5*Math.sign(ext),x,y+ext,"dx")});
 xs.slice(1).forEach((x,i)=>{const a=xs[i],w=x-a,t=fmt(w),need=t.length*ts*0.56;const fs=need>w*0.95?Math.max(ts*0.5,w*0.95/(t.length*0.56)):ts;
  s+=`<text x="${f2((a+x)/2)}" y="${f2(y-ts*0.3)}" class="dt" style="font-size:${fs.toFixed(3)}px" text-anchor="middle">${t}</text>`});
 return s+`</g>`}
function dimV(ys,x,ts,fmt,ext){fmt=fmt||fm;let s=`<g class="dim">`+L(x,ys[0],x,ys[ys.length-1],"dl");const k=ts*0.32;
 ys.forEach(y=>{s+=L(x-k,y+k,x+k,y-k,"dt");if(ext)s+=L(x-ts*0.5*Math.sign(ext),y,x+ext,y,"dx")});
 ys.slice(1).forEach((y,i)=>{const a=ys[i],h=Math.abs(y-a),t=fmt(h),need=t.length*ts*0.56;const fs=need>h*0.95?Math.max(ts*0.5,h*0.95/(t.length*0.56)):ts;const m=(a+y)/2;
  s+=`<text x="${f2(x-ts*0.3)}" y="${f2(m)}" class="dt" style="font-size:${fs.toFixed(3)}px" text-anchor="middle" transform="rotate(-90 ${f2(x-ts*0.3)} ${f2(m)})">${t}</text>`});
 return s+`</g>`}
function kote(x,y,val,ts,left){const k=ts*0.45;return `<g class="kote"><path d="M${f2(x)},${f2(y)} l${f2(k)},${f2(-k)} h${f2(-2*k)}z" class="kt"/>${L(x-k*1.6,y,x+k*1.6,y,"dl")}<text x="${f2(left?x-k*2:x+k*2)}" y="${f2(y-k*0.3)}" class="dt" style="font-size:${ts}px" text-anchor="${left?"end":"start"}">${val===0?"±0.00":(val>0?"+":"")+val.toFixed(2)}</text></g>`}
const DEFS=`<defs>
<pattern id="hBeton" width="0.35" height="0.35" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.35" height="0.35" fill="var(--d-bestand)"/><line x1="0" y1="0" x2="0" y2="0.35" stroke="var(--d-hatch)" stroke-width="0.05"/></pattern>
<pattern id="hBetonD" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="18" height="18" fill="var(--d-bestand)"/><line x1="0" y1="0" x2="0" y2="18" stroke="var(--d-hatch)" stroke-width="1.6"/><circle cx="9" cy="6" r="1.6" fill="var(--d-hatch)"/></pattern>
<pattern id="hEstrich" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#e9e4da"/><circle cx="3" cy="3" r="0.9" fill="#8d877b"/><circle cx="8" cy="7" r="0.7" fill="#8d877b"/></pattern>
<pattern id="hDaemm" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#fff6d6"/><path d="M0,7 Q3.5,0 7,7 T14,7" fill="none" stroke="#c9a227" stroke-width="1"/></pattern>
<pattern id="hTritt" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#fde7ef"/><path d="M0,8 L4,0 L8,8" fill="none" stroke="#c2577f" stroke-width="0.8"/></pattern>
<pattern id="hPutz" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#f1efe9"/><circle cx="2" cy="2" r="0.5" fill="#9a958b"/></pattern>
<pattern id="hHolz" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#e2c49b"/><path d="M0,2 Q4,0 8,2 M0,6 Q4,4 8,6" fill="none" stroke="#9c6b35" stroke-width="0.6"/></pattern>
<pattern id="hErde" width="0.5" height="0.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.5" height="0.5" fill="#efe9dd"/><line x1="0" y1="0" x2="0" y2="0.5" stroke="#b5a88e" stroke-width="0.04"/></pattern>
<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10z" fill="var(--d-ink)"/></marker>
</defs>`;
const C=k=>st.col&&COL[k]&&(!st.hl||st.hl===k)?COL[k]:null;
function titel(x,y,w,ts,titel,mass,nr){return `<g class="tb"><rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(ts*3.4)}" class="tbr"/>`+T(x+ts*0.6,y+ts*1.35,titel,"tt",`style="font-size:${ts*1.05}px"`)+T(x+ts*0.6,y+ts*2.7,tr("Massstab {m} · Plan-Nr. {nr} · Fiktive Beispielplanung, nicht für Ausführung",{m:mass,nr}),"t3",`style="font-size:${ts*0.62}px"`)+`</g>`}
function nordpfeil(x,y,r){return `<g class="np"><circle cx="${x}" cy="${y}" r="${r}" fill="none" class="ln"/><path d="M${x},${y-r*0.95} L${x+r*0.38},${y+r*0.6} L${x},${y+r*0.3} L${x-r*0.38},${y+r*0.6}z" fill="var(--d-ink)"/><text x="${x}" y="${y-r*1.2}" class="t1" text-anchor="middle" style="font-size:${r*0.8}px">N</text></g>`}
function massstab(x,y,len,ts){let s="";for(let i=0;i<len;i++)s+=Rr(x+i,y,1,ts*0.35,i%2?"var(--d-paper)":"var(--d-ink)",'stroke="var(--d-ink)" stroke-width="0.03"');[0,len/2,len].forEach(v=>{s+=T(x+v,y+ts*1.1,v+" m","t3",`text-anchor="middle" style="font-size:${ts*0.6}px"`)});return s}

/* ===================== Grundriss ===================== */
function nf(r){return ((r.x1-r.x0-0.15)*(r.y2-r.y1))}
function planSVG(f){const W=walls(f),F=fixtures(f),R=rooms(f);let s=DEFS;
 s+=Rr(-6,-6.2,M.L+11,M.D+14.5,"var(--d-paper)");
 R.forEach(r=>{const sel=st.sel&&r.id===st.sel;s+=`<rect class="rm${r.id?" pick":""}" data-id="${r.id||""}" x="${f2(r.x0+0.075)}" y="${f2(r.y1)}" width="6.45" height="${f2(r.y2-r.y1)}" fill="${r.t==="whg"?(C("281")||"var(--d-floor)"):"var(--d-floor2)"}" ${sel?'stroke="#ff2e7e" stroke-width="0.16"':""}/>`;
  if(r.t==="whg"){const by=r.b==="N"?4.9:9.025;s+=Rr(r.x0+0.075,by,2.425,2.375,C("282")||"var(--d-floor2)",'pointer-events="none"')}});
 s+=Rr(0.4,7.425,M.L-0.8,1.45,C("281")||"var(--d-floor2)");
 if(st.col)s+=Rr(0.4,7.425,M.L-0.8,1.45,"none",`stroke="${COL["283"]}" stroke-width="0.1" stroke-dasharray="0.5 0.3"`);
 for(let i=0;i<12;i++){s+=L(20.25+i*0.28,1.0,20.25+i*0.28,3.6,"lt");s+=L(20.25+i*0.28,4.1,20.25+i*0.28,6.7,"lt")}
 s+=Rr(20.4,9.5,1.9,2.2,"none",'class="ln"')+L(20.4,9.5,22.3,11.7,"lt")+L(22.3,9.5,20.4,11.7,"lt");
 s+=T(22.1,12.6,"Lift · Steigzone","t2",'text-anchor="middle"')+T(22.1,3.95,"Treppe","t2",'text-anchor="middle"');
 F.forEach(o=>{const c=C(o.k);s+=Rr(o.x1,o.y1,o.x2-o.x1,o.y2-o.y1,c?c+"55":"none",`stroke="${c||"var(--d-ink2)"}" stroke-width="0.035" pointer-events="none"`)});
 W.forEach(w=>{const ax=w.axis==="x",a0=ax?w.x1:w.y1,a1=ax?w.x2:w.y2;let p=a0;const ops=w.op.slice().sort((u,v)=>u.a-v.a);
  const seg=(u,v)=>{if(v-u<0.01)return;const x=ax?u:w.x1,y=ax?w.y1:u,wd=ax?v-u:w.x2-w.x1,ht=ax?w.y2-w.y1:v-u;
   s+=w.k==="bestand"?Rr(x,y,wd,ht,"url(#hBeton)",'stroke="var(--d-ink)" stroke-width="0.04"'):Rr(x,y,wd,ht,C("271")||"var(--d-ink)")};
  ops.forEach(o=>{seg(p,o.a);p=o.b;const wc=C("221")||"var(--d-ink2)";
   if(o.t==="win"){const t=ax?w.y2-w.y1:w.x2-w.x1;for(const q of [0.15,0.42,0.58,0.85]){s+=ax?L(o.a,w.y1+t*q,o.b,w.y1+t*q,"lw").replace('class="lw"',`class="lw" stroke="${wc}"`):L(w.x1+t*q,o.a,w.x1+t*q,o.b,"lw").replace('class="lw"',`class="lw" stroke="${wc}"`)}
    s+=ax?Rr(o.a,w.y1,o.b-o.a,t,"none",`stroke="${wc}" stroke-width="0.03"`):Rr(w.x1,o.a,t,o.b-o.a,"none",`stroke="${wc}" stroke-width="0.03"`)}
   if(o.t==="door"){const Ln=o.b-o.a,dc=C("273")||"var(--d-ink2)";
    if(ax){const yb=w.y1<8?w.y1:w.y2,dir=w.y1<8?-1:1;s+=`<line x1="${o.a}" y1="${yb}" x2="${o.a}" y2="${f2(yb+dir*Ln)}" stroke="${dc}" stroke-width="0.05"/><path d="M${o.a},${f2(yb+dir*Ln)} A${f2(Ln)},${f2(Ln)} 0 0 ${dir<0?1:0} ${o.b},${yb}" fill="none" stroke="${dc}" stroke-width="0.025"/>`}
    else{const xb=w.x2;s+=`<line x1="${xb}" y1="${o.a}" x2="${f2(xb+Ln)}" y2="${o.a}" stroke="${dc}" stroke-width="0.05"/><path d="M${f2(xb+Ln)},${o.a} A${f2(Ln)},${f2(Ln)} 0 0 1 ${xb},${o.b}" fill="none" stroke="${dc}" stroke-width="0.025"/>`}}});
  seg(p,a1)});
 R.forEach(r=>{if(r.t==="whg"){const cx=r.x0+4.5,cy=r.b==="N"?4.0:12.0;s+=T(cx,cy,r.id,"t1",'text-anchor="middle"')+T(cx,cy+0.55,nf(r).toFixed(1).replace(".",DZ())+" m²","t2",'text-anchor="middle"')}
  else s+=T(r.x0+3.3,r.b==="N"?3.8:12.4,RN[r.t],"t1",'text-anchor="middle"')});
 s+=T(10,8.3,"Korridor","t2",'text-anchor="middle"')+T(34,8.3,"Korridor","t2",'text-anchor="middle"');
 // Schnittlinie A-A
 const sx=3.1;s+=`<line x1="${sx}" y1="-1.0" x2="${sx}" y2="${M.D+1.0}" class="cut"/>`+`<path d="M${sx},-1.0 h-1.2" class="cutA" marker-end="url(#arr)"/><path d="M${sx},${M.D+1.0} h-1.2" class="cutA" marker-end="url(#arr)"/>`+T(sx+0.25,-1.15,"A","tc")+T(sx+0.25,M.D+1.55,"A","tc");
 // Massketten
 const ts=0.4;
 const oN=[0];BAYS.forEach(x0=>{oN.push(x0+0.9,x0+2.5,x0+4.1,x0+5.7)});oN.splice(13,0,21.2,22.8);oN.push(M.L);
 s+=dimH(oN.sort((a,b)=>a-b),-1.4,ts,fm,1.4);
 s+=dimH([0,6.6,13.2,19.8,24.2,30.8,37.4,M.L],-2.6,ts,fm,0.0);
 s+=dimH([0,M.L],-3.8,ts,fm,0.0);
 s+=dimV([0,0.4,7.275,7.425,8.875,9.025,15.9,M.D],-1.4,ts,fm,1.4);
 s+=dimV([0,M.D],-2.6,ts);
 // Achsen
 [0,6.6,13.2,19.8,24.2,30.8,37.4,M.L].forEach((x,i)=>{s+=`<circle cx="${x}" cy="-4.9" r="0.42" class="ax"/>`+T(x,-4.77,i+1,"t2",'text-anchor="middle" style="font-size:0.38px"')+L(x,-4.48,x,-4.1,"dx")});
 const oS=[0];BAYS.forEach((x0,i)=>{if(f===0&&i===3)oS.push(x0+1.0,x0+3.0,x0+4.1,x0+5.7);else oS.push(x0+0.9,x0+2.5,x0+4.1,x0+5.7)});oS.push(M.L);s+=dimH(oS,M.D+1.4,ts,fm,-1.4);
 s+=nordpfeil(M.L+3.2,-3.6,0.9)+massstab(M.L-11,M.D+3.4,10,ts*1.3);
 s+=titel(-5.6,M.D+2.9,24,0.55,tr("Grundriss {g} · {i}",{g:FN[f],i:f?tr("14 Apartments"):tr("Lobby, Co-Working, 6 Apartments")}),"1:100","A-"+(100+f));
 return s}
function planVB(){return "-6 -6.2 "+(M.L+11)+" "+(M.D+14.5)}

/* ===================== Schnitt A-A ===================== */
function sectionSVG(){const H=M.H,top=3*H;let s=DEFS;const Z=z=>top+1.6-z,ts=0.3;const R=(y1,z1,y2,z2,fill,ex)=>Rr(y1,Z(z2),y2-y1,z2-z1,fill,ex);
 const BE='url(#hBeton)',ed='stroke="var(--d-ink)" stroke-width="0.035"';
 s+=Rr(-4.6,-0.8,M.D+10,top+7.6,"var(--d-paper)");
 s+=R(-3.2,-1.2,M.D+3.2,-0.3,"url(#hErde)")+L(-3.2,Z(-0.3),M.D+3.2,Z(-0.3),"ln");
 for(let f=0;f<3;f++){const z0=f*H;
  s+=R(0,z0-M.sl,M.D,z0,BE,ed);
  s+=R(0.4,z0,M.D-0.4,z0+0.095,C("281")||"#e9e4da",'stroke="var(--d-ink2)" stroke-width="0.015"');
  [[0,0.4],[M.D-0.4,M.D]].forEach(([a,b])=>{s+=R(a,z0,b,z0+0.9,BE,ed)+R(a,z0+2.5,b,z0+H-M.sl,BE,ed);
   s+=R(a+0.12,z0+0.9,a+0.21,z0+2.5,C("221")||"#cfe1f2",'stroke="var(--d-ink)" stroke-width="0.02"');
   const sx=a<1?a-0.22:b;s+=R(sx,z0+2.5,sx+0.22,z0+2.78,C("228")||"#9aa5b1");
   s+=R(a<1?a-0.15:b-0.05,z0+0.86,a<1?a+0.12:b+0.15,z0+0.9,C("222")||"#7d8590")});
  // Korridorwände (geschnitten), Tür in Nordwand
  s+=R(7.275,z0+2.1,7.425,z0+H-M.sl,C("271")||"var(--d-ink)")+R(8.875,z0+0.095,9.025,z0+H-M.sl,C("271")||"var(--d-ink)");
  s+=R(7.275,z0+0.095,7.425,z0+2.1,"none",'stroke="var(--d-ink2)" stroke-width="0.02" stroke-dasharray="0.1 0.06"');
  s+=R(7.425,z0+2.55,8.875,z0+2.6,C("283")||"#bdb6d6")+R(7.7,z0+2.7,8.6,z0+2.95,C("244")||"#c9c3b9",'rx="0.05"');
  s+=T(3.8,Z(z0+1.6),f?tr("Apartment {id}",{id:f+".01"}):"Co-Working","t1",'text-anchor="middle"')+T(12.4,Z(z0+1.6),f?tr("Apartment {id}",{id:f+".08"}):"Technik","t1",'text-anchor="middle"')+T(8.15,Z(z0+1.5),"Korr.","t2",'text-anchor="middle"');
  s+=T(3.8,Z(z0+1.15),"lichte Höhe 3.01 m","t3",'text-anchor="middle"');
  s+=kote(M.D+2.0,Z(z0),z0,ts);
}
 s+=R(0,top-M.sl,M.D,top,BE,ed)+R(0.4,top,M.D-0.4,top+0.32,C("224")||"#bfb8ab")+R(0.4,top+0.32,M.D-0.4,top+0.42,st.col?"#6aa84f":"#a9b39a");
 [[0,0.4],[M.D-0.4,M.D]].forEach(([a,b])=>{s+=R(a,top,b,top+0.9,BE,ed)+R(a-0.05,top+0.9,b+0.05,top+0.96,C("222")||"#7d8590")});
 s+=kote(M.D+2.0,Z(top+0.96),top+0.96,ts);
 // Massketten
 const v1=[];for(let f=0;f<3;f++){const z0=f*H;v1.push(z0,z0+0.9,z0+2.5)}v1.push(top,top+0.96);
 s+=dimV(v1.map(Z),-1.0,ts,v=>fm(v),1.0);
 s+=dimV([0,H,2*H,top,top+0.96].map(Z),-2.2,ts);
 s+=dimV([H+0.095,2*H-M.sl].map(Z),1.3,ts*0.9);
 s+=dimH([0,0.4,7.275,7.425,8.875,9.025,15.9,M.D],Z(-1.6),ts,fm,-1.2);
 s+=dimH([0,M.D],Z(-2.5),ts);
 // BKP-Hinweise
 const lab=[[1.6,top+1.45,"222 Attika-Abdeckung"],[5.8,top+1.15,"224 Flachdach, extensiv begrünt"],[M.D+0.4,2*H+2.95,"228 Lamellenstoren"],[M.D+0.4,2*H+2.2,"221 Fenster 3-IV"],[9.4,H+2.75,"283 Akustikdecke · 244 Abluft"],[9.4,H+0.45,"281 Bodenbelag · 211 Unterlagsboden"]];
 lab.forEach(l=>{s+=T(l[0],Z(l[1]),l[2],"tb3")});
 s+=T(0,Z(top+2.0),"Nord","t1")+T(M.D-1.2,Z(top+2.0),"Süd","t1");
 s+=titel(-4.2,Z(-3.0),16,0.5,"Querschnitt A-A","1:100","S-201");
 return s}
function secVB(){const top=3*M.H;return `-4.6 -0.8 ${M.D+10} ${top+7.6}`}

/* ===================== Ansichten ===================== */
function elevSVG(side){const H=M.H,top=3*H;let s=DEFS;const len=side==="sued"||side==="nord"?M.L:M.D,Z=z=>top+2.2-z,ts=0.42;
 const X=side==="nord"?x=>M.L-x:side==="ost"?y=>M.D-y:x=>x;
 s+=Rr(-4.8,-0.6,len+10,top+8.4,"var(--d-paper)");
 s+=Rr(0,Z(top+0.9),len,top+0.9,"var(--d-facade)",'stroke="var(--d-ink)" stroke-width="0.05"');
 s+=Rr(-0.05,Z(top+0.96),len+0.1,0.06,C("222")||"#7d8590");
 s+=Rr(0,Z(0.45),len,0.45,"var(--d-sockel)");
 s+=L(-3,Z(0),len+3,Z(0),"lg");
 for(let f=1;f<3;f++)s+=L(0,Z(f*H-0.15),len,Z(f*H-0.15),"lh");
 const win=(a,w,z0,zz,door,store)=>{const x=Math.min(X(a),X(a+w));const wc=C("221")||"var(--d-ink)";
  s+=Rr(x,Z(zz),w,zz-z0,st.col?"#a8cdee":"#e4eef6",`stroke="${wc}" stroke-width="0.06"`)+L(x+w/2,Z(zz),x+w/2,Z(z0),"lw").replace('class="lw"',`class="lw" stroke="${wc}"`);
  if(!door){s+=L(x+0.12,Z(z0+0.35),x+w/2-0.08,Z(zz-0.2),"lo")+L(x+w-0.12,Z(z0+0.35),x+w/2+0.08,Z(zz-0.2),"lo");
   s+=Rr(x-0.08,Z(z0),w+0.16,0.06,C("222")||"#7d8590")}
  if(store)s+=Rr(x-0.05,Z(zz+0.28),w+0.1,0.28,C("228")||"#9aa5b1")};
 for(let f=0;f<3;f++){const z0=f*H;
  if(side==="sued"||side==="nord"){BAYS.forEach((x0,i)=>{if(side==="sued"&&f===0&&i===3){win(x0+1.0,2.0,z0,z0+2.4,1,0);win(x0+4.1,1.6,z0+0.9,z0+2.5,0,1)}else{win(x0+0.9,1.6,z0+0.9,z0+2.5,0,1);win(x0+4.1,1.6,z0+0.9,z0+2.5,0,1)}});
   if(side==="nord")win(21.2,1.6,z0+0.9,z0+2.5,0,0)}
  else win(7.55,1.2,z0+0.9,z0+2.5,0,0)}
 if(side==="sued")s+=Rr(25.0,Z(2.9),2.4,0.25,"var(--d-ink)")+T(26.2,Z(3.15),"Eingang","t3",'text-anchor="middle"');
 // Massketten unten: Achsen + Öffnungen
 if(side==="sued"||side==="nord"){const ax=[0,6.6,13.2,19.8,24.2,30.8,37.4,M.L].map(X).sort((a,b)=>a-b);
  const op=[0];BAYS.forEach(x0=>{op.push(x0+0.9,x0+2.5,x0+4.1,x0+5.7)});op.push(M.L);
  s+=dimH(op.map(X).sort((a,b)=>a-b),Z(-1.0),ts,fm,-1.0)+dimH(ax,Z(-2.1),ts)+dimH([0,len],Z(-3.2),ts)}
 else{s+=dimH([0,7.55,8.75,M.D],Z(-1.0),ts,fm,-1.0)+dimH([0,len],Z(-2.1),ts)}
 // Höhen
 s+=dimV([0,0.9,2.5,H,H+0.9,H+2.5,2*H,2*H+0.9,2*H+2.5,top,top+0.96].map(Z),-1.0,ts,fm,1.0);
 s+=dimV([0,top+0.96].map(Z),-2.2,ts);
 [0,H,2*H,top+0.96].forEach(z=>{s+=kote(len+1.6,Z(z),z,ts)});
 const nm=tr({sued:"Ansicht Süd",nord:"Ansicht Nord",ost:"Ansicht Ost",west:"Ansicht West"}[side]);
 s+=titel(-4.4,Z(-3.8),Math.min(24,len+5),0.55,nm,"1:100","F-30"+["sued","nord","ost","west"].indexOf(side));
 return s}
function elevVB(side){const len=side==="sued"||side==="nord"?M.L:M.D;return `-4.8 -0.6 ${len+10} ${3*M.H+8.4}`}

/* ===================== Details (Millimeter) ===================== */
const BODEN={wohnen:[[5,"281","Vinyl-Designbelag 5 mm, vollflächig verklebt","#d9b98b"],[70,"211","Zement-Unterlagsboden 70 mm, schwimmend","url(#hEstrich)"],[1,"211","Trennlage PE 0,2 mm","#3b82f6"],[20,"211","Trittschalldämmung EPS-T 20 mm","url(#hTritt)"],[300,"Bestand","Stahlbetondecke 300 mm (Bestand)","url(#hBetonD)"],[10,"285","Weissputz, gestrichen","url(#hPutz)"]],
 bad:[[10,"282","Feinsteinzeug 60/60, 10 mm, Dünnbett","#bfe6e2"],[3,"225","Flüssigabdichtung mit Dichtband","#0ea5e9"],[62,"211","Unterlagsboden 55–70 mm, Gefälle 1,5 %","url(#hEstrich)"],[1,"211","Trennlage PE","#3b82f6"],[20,"211","Trittschalldämmung EPS-T 20 mm","url(#hTritt)"],[300,"Bestand","Stahlbetondecke 300 mm (Bestand)","url(#hBetonD)"],[10,"285","Weissputz, gestrichen","url(#hPutz)"]]};
function detBoden(){const Ls=BODEN[st.detVar];let s=DEFS;const W=640,x0=0,ts=26;let z=0;const tot=Ls.reduce((a,l)=>a+l[0],0);
 s+=Rr(-260,-240,1720,tot+460,"var(--d-paper)");
 // Wand links mit Randdämmstreifen
 s+=Rr(-120,-200,120,tot+40,C("271")||"#d6d2cb",'stroke="var(--d-ink)" stroke-width="1.5"')+T(-60,-210,"Wand","t3",'text-anchor="middle" style="font-size:20px"');
 s+=Rr(0,0,10,95,"#fde68a",'stroke="var(--d-ink)" stroke-width="0.8"');
 const pts=[0];
 Ls.forEach((l,i)=>{const h=l[0];s+=`<rect x="${l[1]==="Bestand"||l[1]==="285"?-120:10}" y="${z}" width="${l[1]==="Bestand"||l[1]==="285"?W+120:W-10}" height="${h}" fill="${l[3]}" stroke="var(--d-ink)" stroke-width="${h<4?0.6:1.2}" class="layer" data-bkp="${l[1]}"/>`;
  const ly=z+h/2,lx=W+60,ty=40+i*(tot+120)/Ls.length;
  s+=`<path d="M${W-40},${f2(ly)} L${W+40},${f2(ly)} L${lx+60},${f2(ty)} L${lx+90},${f2(ty)}" fill="none" class="ld"/>`+`<circle cx="${W-40}" cy="${f2(ly)}" r="4" fill="var(--d-ink)"/>`;
  s+=T(lx+100,ty+8,`<tspan class="bk">${l[1]==="Bestand"?tr("Bestand"):tr("BKP {k}",{k:l[1]})}</tspan>  ${tr(l[2])}`,"tdet");
  z+=h;pts.push(z)});
 s+=dimV(pts,-170,ts*0.75,fmm,0)+dimV([0,tot],-225,ts*0.85,fmm,0);
 s+=kote(W-200,0,0,ts*0.8).replace("±0.00","OK FB ±0.00 (Bezug Geschoss)");
 s+=T(10,-40,st.detVar==="bad"?"Bodenaufbau Bad (Nasszelle)":"Bodenaufbau Wohnen / Korridor","tt",'style="font-size:34px"');
 s+=T(10,-8,tr("Aufbau über Rohdecke: {mm} mm · Trittschall: erhöhte Anforderungen SIA 181 (Ziel)",{mm:Ls.filter(l=>l[1]!=="Bestand"&&l[1]!=="285"&&l[0]>1).reduce((a,l)=>a+l[0],0)}),"t3",'style="font-size:19px"');
 s+=titel(-240,tot+90,1000,34,"Detail Bodenaufbau","1:5","D-501");
 return s}
function detBodenVB(){const tot=BODEN[st.detVar].reduce((a,l)=>a+l[0],0);return `-260 -240 1720 ${tot+460}`}

function detFassade(){let s=DEFS;const ts=40;const W=400;const Z=z=>3300-z;
 s+=Rr(-800,-60,3500,4300,"var(--d-paper)");
 const LY=[[0,20,"url(#hPutz)","Bestand","Aussenputz 20 mm"],[20,180,"url(#hDaemm)","Bestand","Wärmedämmung MW 160 mm (Bestand, prüfen)"],[180,380,"url(#hBetonD)","Bestand","Stahlbeton 200 mm (Bestand)"],[380,400,"url(#hPutz)","Bestand","Innenputz 20 mm"]];
 // Wand unten (Brüstung) und oben (Sturz)
 const part=(z1,z2)=>LY.forEach(l=>{s+=Rr(l[0],Z(z2),l[1]-l[0],z2-z1,l[2],'stroke="var(--d-ink)" stroke-width="1"')});
 part(-405,900);part(2500+280,3300);
 // Decken innen
 s+=Rr(380,Z(-95),1400,310,"url(#hBetonD)",'stroke="var(--d-ink)" stroke-width="1"')+Rr(400,Z(0),1380,95,"url(#hEstrich)",'stroke="var(--d-ink)" stroke-width="1"')+Rr(400,Z(0),1380,5,C("281")||"#d9b98b",'stroke="var(--d-ink)" stroke-width="0.6"');
 s+=Rr(380,Z(3300+0),1400,300,"url(#hBetonD)",'stroke="var(--d-ink)" stroke-width="1"').replace(`y="${f2(Z(3300))}"`,`y="${f2(Z(3300))}"`);
 // Storenkasten
 s+=Rr(20,Z(2780),160,280,"#f3f4f6",'stroke="var(--d-ink)" stroke-width="1.2"');for(let i=0;i<9;i++)s+=L(40,Z(2520+i*28),160,Z(2520+i*28),"lt");
 s+=Rr(-60,Z(2790),80,290,C("228")||"#9aa5b1",'stroke="var(--d-ink)" stroke-width="1"');
 // Fenster: Rahmen in Dämmebene vor Beton
 const fx=95,fd=85;
 s+=Rr(fx,Z(2500),fd,1600,"none",'stroke="var(--d-ink)" stroke-width="1"');
 s+=Rr(fx,Z(990),fd,90,"url(#hHolz)",'stroke="var(--d-ink)" stroke-width="1.2"')+Rr(fx,Z(2500),fd,90,"url(#hHolz)",'stroke="var(--d-ink)" stroke-width="1.2"');
 s+=Rr(fx-14,Z(2500),14,1600,C("221")||"#64748b",'stroke="var(--d-ink)" stroke-width="0.8"');
 [0,20,24].forEach(o=>{s+=Rr(fx+20+o,Z(2410),4,1420,"#93c5fd",'stroke="#1e40af" stroke-width="0.6"')});s+=Rr(fx+20,Z(2410),44,1420,"#dbeafe66");
 s+=Rr(180,Z(2500),200,1600,"#ffffff00");
 // Leibung innen, Fensterbank innen und aussen
 s+=Rr(180,Z(900),250,25,"url(#hHolz)",'stroke="var(--d-ink)" stroke-width="1"');
 s+=`<path d="M${fx},${Z(905)} L${fx},${Z(915)} L-70,${Z(880)} L-70,${Z(830)} L-60,${Z(830)} L-60,${Z(870)} z" fill="${C("222")||"#7d8590"}" stroke="var(--d-ink)" stroke-width="1"/>`;
 // Fugen: aussen Kompriband, innen Dampfbremse
 s+=Rr(fx-6,Z(1000),6,100,"#f97316")+Rr(fx+fd,Z(1000),6,100,"#2563eb");
 s+=Rr(fx-6,Z(2500),6,100,"#f97316")+Rr(fx+fd,Z(2500),6,100,"#2563eb");
 // Beschriftung
 const lab=[[60,2650,"228","Lamellenstoren 90 mm, motorisiert, Führungsschiene"],[100,2400,"221","Holz-Metall-Fenster, 3-fach-Isolierglas, Uw ≤ 0,9 W/m²K"],[fx-3,1050,"221","Anschluss aussen: Kompriband (schlagregendicht)"],[fx+fd+3,1150,"221","Anschluss innen: Dampfbremsband (luftdicht)"],[-60,850,"222","Fensterbank aussen Aluminium, Gefälle ≥ 3 %"],[300,912,"273","Fensterbank innen Holz, 25 mm"],[100,400,"Bestand","Brüstung Bestand: Putz 20 / MW 160 / Beton 200 / Putz 20"],[700,45,"281","Bodenaufbau 95 mm (siehe D-501)"]];
 {let prev=-1e9;const tx=1000;lab.slice().sort((a,b)=>b[1]-a[1]).forEach(l=>{const py=Z(l[1]);const ty=Math.max(prev+150,py);prev=ty;
  s+=`<path d="M${l[0]},${f2(py)} L${tx-140},${f2(py)} L${tx-60},${f2(ty)} L${tx-20},${f2(ty)}" fill="none" class="ld"/><circle cx="${l[0]}" cy="${f2(py)}" r="9" fill="var(--d-ink)"/>`+T(tx,ty+14,`<tspan class="bk">${l[2]==="Bestand"?tr("Bestand"):tr("BKP {k}",{k:l[2]})}</tspan>  ${tr(l[3])}`,"tdet",'style="font-size:42px"')})}
 // Massketten
 s+=dimV([-405,0,900,2500,2780,3005].map(Z),-280,ts,fmm,0)+dimV([0,3005].map(Z),-420,ts,fmm,0);
 s+=dimH([0,20,180,380,400],Z(-520),ts,fmm,0);
 s+=kote(-470,Z(0),0,ts*0.9,true).replace("±0.00","OK FB ±0.00");s+=kote(-470,Z(900),0.9,ts*0.9,true);s+=kote(-470,Z(2500),2.5,ts*0.9,true);
 s+=T(-760,Z(3150),"aussen","t1",'style="font-size:44px"')+T(560,Z(1800),"innen","t1",'style="font-size:44px"');
 s+=titel(-780,Z(-620),1900,44,"Detail Fassade / Fensteranschluss, Vertikalschnitt","1:10","D-502");
 return s}
const detFassadeVB=()=>"-800 -60 3500 4300";

function detFenster(){let s=DEFS;const ts=40,W=1600,H=1600,fr=80,sa=70;const ox=0,oy=0;
 s+=Rr(-380,-360,3500,2380,"var(--d-paper)");
 const wc=C("221")||"#64748b";
 s+=Rr(0,0,W,H,wc,'stroke="var(--d-ink)" stroke-width="2"')+Rr(fr,fr,W-2*fr,H-2*fr,"#e5e7eb",'stroke="var(--d-ink)" stroke-width="1"');
 [[fr,W/2],[W/2,W-fr]].forEach(([a,b],i)=>{s+=Rr(a,fr,b-a,H-2*fr,"#f8fafc",'stroke="var(--d-ink)" stroke-width="1.2"')+Rr(a+sa,fr+sa,b-a-2*sa,H-2*fr-2*sa,"#bfdbfe",'stroke="var(--d-ink)" stroke-width="1"');
  const hx=i?a+sa/2:b-sa/2;s+=Rr(hx-6,H/2-40,12,80,"var(--d-ink)",'rx="5"');
  // Öffnungssymbol Dreh-Kipp
  const x1=a+sa,x2=b-sa,y1=fr+sa,y2=H-fr-sa;s+=`<path d="M${i?x2:x1},${y1} L${i?x1:x2},${(y1+y2)/2} L${i?x2:x1},${y2}" fill="none" class="lo"/><path d="M${x1},${y2} L${(x1+x2)/2},${y1} L${x2},${y2}" fill="none" class="lo" stroke-dasharray="14 10"/>`});
 s+=dimH([0,fr,W/2,W-fr,W],-100,ts,fmm,100)+dimH([0,W],-230,ts,fmm,0);
 s+=dimV([0,fr,H-fr,H],-100,ts,fmm,100)+dimV([0,H],-230,ts,fmm,0);
 s+=T(W/2,H+80,"Ansicht von innen, Dreh-Kipp links und rechts, Stulp ohne Pfosten","t3",'text-anchor="middle" style="font-size:34px"');
 // Glasaufbau (vergrössert)
 const gx=W+220,gy=80,sc=6;s+=T(gx,gy-30,"Glasaufbau 3-IV (6-fach vergrössert)","t1",'style="font-size:36px"');
 const gl=[[4,"Glas 4 mm","#93c5fd"],[16,"SZR 16 mm Argon","#eff6ff"],[4,"Glas 4 mm","#93c5fd"],[16,"SZR 16 mm Argon","#eff6ff"],[4,"Glas 4 mm, Low-E","#93c5fd"]];let gz=0;const gp=[0];
 gl.forEach((g,i)=>{s+=Rr(gx+gz*sc,gy,g[0]*sc,420,g[2],'stroke="#1e3a8a" stroke-width="1"');gz+=g[0];gp.push(gz)});
 s+=dimH(gp.map(v=>gx+v*sc),gy+470,22,v=>String(Math.round(v/sc)),-40);
 s+=T(gx,gy+540,"aussen → innen, Gesamtdicke 44 mm","t3",'style="font-size:30px"');
 const spec=[["Uw (Fenster)","≤ 0,9 W/m²K"],["Ug (Glas)","0,6 W/m²K"],["g-Wert","0,50"],["Schalldämmung Rw","≥ 38 dB (Strassenseite)"],["Material","Holz innen, Aluminium aussen"],["Farbe aussen","RAL 7016 Anthrazit"],["Stückzahl","66 Fenster + 6 Fenstertüren"],["BKP","221 Fenster, Fenstertüren"]];
 spec.forEach((r,i)=>{const y=gy+660+i*80;s+=Rr(gx,y-52,1250,76,i%2?"var(--d-paper)":"var(--d-row)")+T(gx+18,y,r[0],"t3",'style="font-size:34px"')+T(gx+480,y,r[1],"t1",'style="font-size:34px"')});
 s+=titel(-360,H+170,2000,44,"Detail Fenster Typ F1, 1600 × 1600 mm","1:10","D-503");
 return s}
const detFensterVB=()=>"-380 -360 3500 2380";

/* ===================== 3D ===================== */
let R3=null;
function init3d(host){if(!window.THREE||!host)return null;if(R3&&R3.host===host)return R3;const Th=window.THREE;
 if(R3){R3.ren.dispose();R3=null}
 const ren=new Th.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true});ren.setPixelRatio(Math.min(2,devicePixelRatio));host.appendChild(ren.domElement);
 const sc=new Th.Scene();const cam=new Th.PerspectiveCamera(32,1,0.5,500);
 sc.add(new Th.HemisphereLight(0xffffff,0x6b6f80,0.9));const dl=new Th.DirectionalLight(0xffffff,0.55);dl.position.set(-30,60,45);sc.add(dl);
 const ground=new Th.Mesh(new Th.CircleGeometry(48,64),new Th.MeshLambertMaterial({color:0x9fb39a}));ground.rotation.x=-Math.PI/2;ground.position.set(M.L/2,-0.31,M.D/2);sc.add(ground);
 const root=new Th.Group();sc.add(root);
 R3={T:Th,ren,sc,cam,root,host,yaw:-0.7,pitch:0.55,dist:80,floors:[],spin:0};build3d();
 let drag=null;const dom=ren.domElement;
 dom.addEventListener("pointerdown",e=>{drag=[e.clientX,e.clientY];R3.spin=0;dom.setPointerCapture(e.pointerId)});
 dom.addEventListener("pointermove",e=>{if(!drag)return;R3.yaw-=(e.clientX-drag[0])*0.008;R3.pitch=Math.max(0.08,Math.min(1.45,R3.pitch+(e.clientY-drag[1])*0.006));drag=[e.clientX,e.clientY];draw3d()});
 dom.addEventListener("pointerup",()=>drag=null);
 dom.addEventListener("wheel",e=>{e.preventDefault();R3.dist=Math.max(25,Math.min(140,R3.dist*(e.deltaY>0?1.08:0.93)));draw3d()},{passive:false});
 new ResizeObserver(()=>draw3d()).observe(host);return R3}
function build3d(){const {T:Th,root}=R3;while(root.children.length)root.remove(root.children[0]);R3.floors=[];
 const col=k=>new Th.Color(st.col3&&COL[k]&&(!st.hl||st.hl===k)?COL[k]:(k==="bestand"?"#d4d0c8":k==="glass"?"#a9cbe8":"#f4f1ea"));
 const mats={};const mat=(k,op)=>{const key=k+(op||"")+st.col3;if(!mats[key])mats[key]=new Th.MeshLambertMaterial({color:col(k),transparent:!!op,opacity:op||1});return mats[key]};
 const edgeM=new Th.LineBasicMaterial({color:0x1f2937,transparent:true,opacity:0.3});
 const box=(g,x1,y1,z1,x2,y2,z2,k,op)=>{const m=new Th.Mesh(new Th.BoxGeometry(Math.max(0.01,x2-x1),Math.max(0.01,z2-z1),Math.max(0.01,y2-y1)),mat(k,op));m.position.set((x1+x2)/2,(z1+z2)/2,(y1+y2)/2);g.add(m);
  if(!op&&(x2-x1)*(y2-y1)>0.02){const e=new Th.LineSegments(new Th.EdgesGeometry(m.geometry),edgeM);e.position.copy(m.position);g.add(e)}};
 for(let f=0;f<3;f++){const g=new Th.Group();g.userData.f=f;const h=M.H-M.sl;
  box(g,0,0,-M.sl,M.L,M.D,0,"bestand");
  rooms(f).forEach(r=>box(g,r.x0+0.075,r.y1,0.0,r.x1-0.075,r.y2,0.06,r.t==="whg"?"281":"floor"));
  box(g,0.4,7.425,0,M.L-0.4,8.875,0.06,"281");
  walls(f).forEach(w=>{const ax=w.axis==="x";let p=ax?w.x1:w.y1;const end=ax?w.x2:w.y2;
   const piece=(u,v,z1,z2,k,op)=>{if(v-u<0.01)return;ax?box(g,u,w.y1,z1,v,w.y2,z2,k,op):box(g,w.x1,u,z1,w.x2,v,z2,k,op)};
   w.op.slice().sort((a,b)=>a.a-b.a).forEach(o=>{piece(p,o.a,0,h,w.k);
    if(o.t==="win"){piece(o.a,o.b,0,0.9,w.k);piece(o.a,o.b,2.5,h,w.k);
     const t=ax?w.y2-w.y1:w.x2-w.x1,mid=(ax?w.y1:w.x1)+t/2;ax?box(g,o.a,mid-0.03,0.9,o.b,mid+0.03,2.5,st.col3?"221":"glass",0.55):box(g,mid-0.03,o.a,0.9,mid+0.03,o.b,2.5,st.col3?"221":"glass",0.55)}
    else if(o.t==="door")piece(o.a,o.b,2.1,h,w.k);
    p=o.b});piece(p,end,0,h,w.k)});
  fixtures(f).forEach(o=>{const hh=o.k==="258"?0.9:o.n==="Dusche"?0.06:o.n==="Schrank"?2.2:o.n==="Bett"?0.5:o.n==="Sofa"?0.8:o.n==="Tisch"?0.75:0.8;box(g,o.x1,o.y1,0.06,o.x2,o.y2,0.06+hh,o.k)});
  root.add(g);R3.floors.push(g)}
 const g=new Th.Group();g.userData.f=3;box(g,0,0,-M.sl,M.L,M.D,0,"bestand");box(g,0.4,0.4,0,M.L-0.4,M.D-0.4,0.42,"224");
 [[0,0,M.L,0.4],[0,M.D-0.4,M.L,M.D],[0,0,0.4,M.D],[M.L-0.4,0,M.L,M.D]].forEach(a=>box(g,a[0],a[1],0,a[2],a[3],0.9,"bestand"));root.add(g);R3.floors.push(g);
 place3d()}
function place3d(){if(!R3)return;R3.floors.forEach(g=>{const f=g.userData.f;g.position.y=f*M.H+f*st.expl;g.visible=f<=st.upto});draw3d()}
function draw3d(){if(!R3)return;const {ren,cam,sc,host}=R3;const w=host.clientWidth,h=host.clientHeight;if(!w)return;ren.setSize(w,h,false);ren.domElement.style.width="100%";ren.domElement.style.height="100%";cam.aspect=w/h;cam.updateProjectionMatrix();
 const c=[M.L/2,M.H*1.5+st.expl,M.D/2];cam.position.set(c[0]+R3.dist*Math.cos(R3.pitch)*Math.sin(R3.yaw),c[1]+R3.dist*Math.sin(R3.pitch),c[2]+R3.dist*Math.cos(R3.pitch)*Math.cos(R3.yaw));cam.lookAt(c[0],c[1],c[2]);ren.render(sc,cam)}

/* Mengen aus dem Modell (für LV-Abgleich) */
function mengen(){let fl=0,ww=0,doors=0,win=0;for(let f=0;f<3;f++){rooms(f).filter(r=>r.t==="whg").forEach(r=>fl+=nf(r));walls(f).forEach(w=>{if(w.k==="271"){const l=w.axis==="x"?w.x2-w.x1:w.y2-w.y1;ww+=l*(M.H-M.sl)}w.op.forEach(o=>{if(o.t==="door"&&w.k==="271")doors++;if(o.t==="win")win++})})}
 return{flaeche:fl,wand:ww,tueren:doors,fenster:win}}

window.VB={M,FN,COL,LBL,st,rooms,walls,planSVG,planVB,sectionSVG,secVB,elevSVG,elevVB,detBoden,detBodenVB,detFassade,detFassadeVB,detFenster,detFensterVB,init3d,build3d,place3d,draw3d,mengen,nf,BODEN,get R3(){return R3}};
})();
