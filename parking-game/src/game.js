'use strict';
(function(){
/* ================= utils ================= */
const TAU=Math.PI*2, PI=Math.PI;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function hex2rgb(h){h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16);return[n>>16&255,n>>8&255,n&255];}
function shade(h,p){const [r,g,b]=hex2rgb(h);const t=p<0?0:255,f=Math.abs(p)/100;return`rgb(${Math.round(r+(t-r)*f)},${Math.round(g+(t-g)*f)},${Math.round(b+(t-b)*f)})`;}
function rr(g,x,y,w,h,r){let a,b,c,d;if(Array.isArray(r)){[a,b,c,d]=r;}else a=b=c=d=r;const m=Math.min(w,h)/2;a=Math.min(a,m);b=Math.min(b,m);c=Math.min(c,m);d=Math.min(d,m);
  g.beginPath();g.moveTo(x+a,y);g.lineTo(x+w-b,y);g.quadraticCurveTo(x+w,y,x+w,y+b);g.lineTo(x+w,y+h-c);g.quadraticCurveTo(x+w,y+h,x+w-c,y+h);g.lineTo(x+d,y+h);g.quadraticCurveTo(x,y+h,x,y+h-d);g.lineTo(x,y+a);g.quadraticCurveTo(x,y,x+a,y);g.closePath();}
const fmtTime=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1);};

/* ================= cars ================= */
const BODY={
  hatch:{cab:[-.38,.20],roof:[-.33,.02],rf:.34,rr:.26},
  sedan:{cab:[-.30,.17],roof:[-.19,.04],rf:.30,rr:.24},
  wagon:{cab:[-.44,.17],roof:[-.41,.04],rf:.30,rr:.16},
  sports:{cab:[-.23,.12],roof:[-.14,.01],rf:.44,rr:.30},
  suv:{cab:[-.43,.22],roof:[-.40,.08],rf:.22,rr:.15},
  ev:{cab:[-.34,.25],roof:[-.27,.10],rf:.38,rr:.28,glassRoof:true},
  pickup:{cab:[-.06,.27],roof:[-.02,.17],rf:.20,rr:.06,bed:[-.485,-.10]},
  van:{cab:[-.47,.40],roof:[-.46,.29],rf:.24,rr:.08,ribs:true},
  super:{cab:[-.17,.16],roof:[-.10,.05],rf:.46,rr:.24,vents:true},
  limo:{cab:[-.36,.18],roof:[-.31,.07],rf:.28,rr:.22},
  mini:{cab:[-.36,.24],roof:[-.29,.07],rf:.42,rr:.36}
};
const TYPE_SIZE={hatch:[80,36],sedan:[92,38],wagon:[95,38],suv:[98,42],ev:[94,39],pickup:[108,43],van:[104,42],sports:[90,40],mini:[70,34],super:[94,42],limo:[126,42]};
// Fictional brands — the cars are styled after real body types, not real models.
const CARS=[
  {id:'lumo',  brand:'Lumo',     model:'City 1.4',     type:'hatch', L:80, W:36, color:'#d9dde2', accel:230, maxV:250, steer:.68, unlock:0},
  {id:'aurex', brand:'Aurex',    model:'S4 Седан',     type:'sedan', L:92, W:38, color:'#24508f', accel:250, maxV:280, steer:.63, unlock:0},
  {id:'metro', brand:'Metro',    model:'Такси',        type:'sedan', L:93, W:38, color:'#f2c230', accel:240, maxV:270, steer:.65, unlock:3, taxi:true},
  {id:'piccolo',brand:'Piccolo', model:'Uno',          type:'mini',  L:70, W:34, color:'#7fc8b4', accel:210, maxV:230, steer:.72, unlock:6, roofColor:'#f4f4f0'},
  {id:'nordia',brand:'Nordia',   model:'V Touring',    type:'wagon', L:96, W:38, color:'#3c5b41', accel:255, maxV:285, steer:.62, unlock:10},
  {id:'falcata',brand:'Falcata', model:'RS Купе',      type:'sports',L:90, W:40, color:'#c3272b', accel:330, maxV:330, steer:.62, unlock:15, stripe:'#f4f4f4'},
  {id:'kodiak',brand:'Kodiak',   model:'Summit 4x4',   type:'suv',   L:98, W:42, color:'#2b2f36', accel:250, maxV:280, steer:.60, unlock:22},
  {id:'volten',brand:'Volten',   model:'E-Line',       type:'ev',    L:94, W:39, color:'#eef0f2', accel:340, maxV:310, steer:.64, unlock:30},
  {id:'patrol',brand:'Patrol',   model:'Interceptor',  type:'sedan', L:98, W:40, color:'#15181d', accel:300, maxV:320, steer:.62, unlock:40, police:true, roofColor:'#f2f2f2'},
  {id:'ironhide',brand:'Ironhide',model:'Hauler V8',   type:'pickup',L:110,W:43, color:'#8c3b1d', accel:260, maxV:290, steer:.63, unlock:52},
  {id:'atlas', brand:'Atlas',    model:'Cargo Van',    type:'van',   L:106,W:42, color:'#f4f4f4', accel:220, maxV:250, steer:.60, unlock:65},
  {id:'vortice',brand:'Vortice', model:'Hyper V12',    type:'super', L:94, W:42, color:'#ff7a00', accel:400, maxV:360, steer:.62, unlock:80, stripe:'#151515'},
  {id:'imperator',brand:'Imperator',model:'Grand Limo',type:'limo',  L:128,W:42, color:'#121315', accel:230, maxV:280, steer:.56, unlock:100, roofColor:'#121315'}
];
CARS.forEach(c=>{c.wb=c.L*(c.type==='limo'?.70:c.type==='van'?.62:.6);c.brake=560;c.maxRev=120;});
const CAR=Object.fromEntries(CARS.map(c=>[c.id,c]));
const PAINTS=['#e9ecef','#1b1d21','#a9afb7','#5b6169','#1f3a5f','#8e1b1b','#c9b48a','#2f4f3a','#d0d4d8','#0f2a44','#7a7f86','#f4f4f4','#3a3f46','#6b2d2d','#b8c2cc'];

function drawCar(g,s,st){
  st=st||{};
  const L=s.L,W=s.W,hl=L/2,hw=W/2,b=BODY[s.type]||BODY.sedan,col=s.color;
  // soft shadow, sun from upper-left in world space
  if(!st.noShadow){const a=st.a||0,ox=5*Math.cos(a)+6*Math.sin(a),oy=-5*Math.sin(a)+6*Math.cos(a);
    for(let i=0;i<3;i++){g.fillStyle='rgba(0,0,0,.15)';rr(g,-hl+ox*.7-i*1.6,-hw+oy*.7-i*1.6,L+i*3.2,W+i*3.2,W*.3+i*1.6);g.fill();}}
  // wheels
  const wb=s.wb||L*.6,tl=Math.min(17,L*.17),tw=Math.max(6,W*.19),wy=hw-tw*.5+1.3;
  g.fillStyle='#0d0e10';
  for(const sy of[-1,1]){rr(g,-wb/2-tl/2,sy*wy-tw/2,tl,tw,2.2);g.fill();
    g.save();g.translate(wb/2,sy*wy);g.rotate(st.steer||0);rr(g,-tl/2,-tw/2,tl,tw,2.2);g.fill();g.restore();}
  // body
  const rf=b.rf*W,rb=b.rr*W;
  const gr=g.createLinearGradient(0,-hw,0,hw);
  gr.addColorStop(0,shade(col,-45));gr.addColorStop(.14,shade(col,-8));gr.addColorStop(.5,shade(col,16));gr.addColorStop(.86,shade(col,-8));gr.addColorStop(1,shade(col,-45));
  rr(g,-hl,-hw,L,W,[rb,rf,rf,rb]);g.fillStyle=gr;g.fill();
  g.lineWidth=.8;g.strokeStyle=shade(col,-60);g.stroke();
  g.save();rr(g,-hl,-hw,L,W,[rb,rf,rf,rb]);g.clip();
  // bumpers
  g.fillStyle='rgba(0,0,0,.22)';g.fillRect(hl-3.2,-hw,3.2,W);g.fillRect(-hl,-hw,2.8,W);
  // police doors
  if(s.police){g.fillStyle='#f2f2f2';g.fillRect(b.cab[0]*L+3,-hw,(b.cab[1]-b.cab[0])*L-6,W);}
  // hood creases
  g.strokeStyle='rgba(0,0,0,.14)';g.lineWidth=.8;
  g.beginPath();g.moveTo(b.cab[1]*L+3,-W*.22);g.lineTo(hl-5,-W*.2);g.moveTo(b.cab[1]*L+3,W*.22);g.lineTo(hl-5,W*.2);g.stroke();
  // stripes
  if(s.stripe){g.fillStyle=s.stripe;g.globalAlpha=.9;g.fillRect(-hl,-W*.13,L,W*.08);g.fillRect(-hl,W*.05,L,W*.08);g.globalAlpha=1;}
  g.restore();
  // pickup bed
  if(b.bed){const x0=b.bed[0]*L,x1=b.bed[1]*L,bw=W*.8;
    const bg=g.createLinearGradient(x0,0,x1,0);bg.addColorStop(0,'#1d1f22');bg.addColorStop(1,'#2c2f33');
    rr(g,x0,-bw/2,x1-x0,bw,2);g.fillStyle=bg;g.fill();
    g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=1;g.beginPath();for(let y=-bw/2+4;y<bw/2-2;y+=4.5){g.moveTo(x0+2,y);g.lineTo(x1-2,y);}g.stroke();}
  // glass
  const gx0=b.cab[0]*L,gx1=b.cab[1]*L,gW=W*.84;
  const gg=g.createLinearGradient(gx0,0,gx1,0);gg.addColorStop(0,'#0c1219');gg.addColorStop(.5,'#2b3b4d');gg.addColorStop(1,'#101821');
  rr(g,gx0,-gW/2,gx1-gx0,gW,W*.2);g.fillStyle=gg;g.fill();
  // B pillar
  const rx0=b.roof[0]*L,rx1=b.roof[1]*L,rW=W*.72;
  g.fillStyle=s.police?'#f2f2f2':shade(col,-25);g.fillRect((rx0+rx1)/2-1.4,-gW/2,2.8,gW);
  // windshield glint
  g.save();rr(g,gx0,-gW/2,gx1-gx0,gW,W*.2);g.clip();g.fillStyle='rgba(255,255,255,.10)';
  g.beginPath();g.moveTo(rx1+1,-gW/2);g.lineTo(rx1+6,-gW/2);g.lineTo(gx1,gW/2);g.lineTo(gx1-5,gW/2);g.closePath();g.fill();g.restore();
  // roof
  const rc=s.roofColor||col;
  if(b.glassRoof){const rg=g.createLinearGradient(0,-rW/2,0,rW/2);rg.addColorStop(0,'#141c26');rg.addColorStop(.5,'#34475c');rg.addColorStop(1,'#141c26');g.fillStyle=rg;}
  else{const rg=g.createLinearGradient(0,-rW/2,0,rW/2);rg.addColorStop(0,shade(rc,-14));rg.addColorStop(.5,shade(rc,22));rg.addColorStop(1,shade(rc,-14));g.fillStyle=rg;}
  rr(g,rx0,-rW/2,rx1-rx0,rW,W*.16);g.fill();g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=.7;g.stroke();
  if(b.ribs){g.strokeStyle='rgba(0,0,0,.12)';g.beginPath();for(let x=rx0+8;x<rx1-4;x+=9){g.moveTo(x,-rW/2+2);g.lineTo(x,rW/2-2);}g.stroke();}
  // roof shine
  g.fillStyle='rgba(255,255,255,.13)';g.beginPath();g.ellipse((rx0+rx1)/2-2,-rW*.18,(rx1-rx0)*.35,rW*.14,0,0,TAU);g.fill();
  // vents on supercar deck
  if(b.vents){g.fillStyle='rgba(0,0,0,.55)';for(let i=0;i<4;i++)rr(g,-hl+8+i*5,-W*.25,2.6,W*.5,1),g.fill();}
  // mirrors
  g.fillStyle=s.police?'#15181d':shade(col,-20);
  for(const sy of[-1,1]){rr(g,gx1-7,sy*(hw+2.2)-2.4,5.5,4.8,1.5);g.fill();}
  // headlights
  for(const sy of[-1,1]){rr(g,hl-6.8,sy*(hw-7.5)-4,5.6,8,2.2);g.fillStyle=st.lights?'#fffbe8':'#f2ecd2';g.fill();g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=.6;g.stroke();}
  // tail lights
  for(const sy of[-1,1]){rr(g,-hl+.5,sy*(hw-6.5)-4.6,3.4,9.2,1.2);
    if(st.brake){g.save();g.shadowColor='rgba(255,30,30,.9)';g.shadowBlur=14;g.fillStyle='#ff3030';g.fill();g.restore();}else{g.fillStyle='#8a1018';g.fill();}
    if(st.reverse){g.fillStyle='#fff';g.fillRect(-hl+.6,sy*(hw-12)-1.6,2.4,3.2);}}
  // taxi
  if(s.taxi){const cx=(rx0+rx1)/2;rr(g,cx-4.5,-8,9,16,2);g.fillStyle='#ffe36b';g.fill();g.strokeStyle='#222';g.lineWidth=.8;g.stroke();
    g.fillStyle='#111';g.font='bold 5px sans-serif';g.textAlign='center';g.textBaseline='middle';g.save();g.translate(cx,0);g.rotate(PI/2);g.fillText('TAXI',0,.3);g.restore();
    for(const sy of[-1,1])for(let i=0;i<10;i++){g.fillStyle=i%2?'#111':'#fff';g.fillRect(gx0+2+i*((gx1-gx0-4)/10),sy*(hw-2.2)-1,(gx1-gx0-4)/10,2);}}
  // police light bar
  if(s.police){const cx=(rx0+rx1)/2,on=st.t!==undefined?Math.floor(st.t*6)%2:0;
    rr(g,cx-3.5,-rW*.46,7,rW*.92,1.5);g.fillStyle='#222';g.fill();
    g.fillStyle=on?'#ff2d2d':'#8a1a1a';g.fillRect(cx-2.6,-rW*.43,5.2,rW*.41);
    g.fillStyle=on?'#2a5bd8':'#3d8bff';g.fillRect(cx-2.6,rW*.02,5.2,rW*.41);}
}

/* ================= geometry ================= */
function box(kind,x,y,w,h,a,ex){return Object.assign({kind,shape:'box',x,y,a:a||0,hw:w/2,hh:h/2},ex||{});}
function circ(kind,x,y,r,ex){return Object.assign({kind,shape:'circ',x,y,r},ex||{});}
function prep(o){if(o.shape==='box'){o.c=Math.cos(o.a);o.s=Math.sin(o.a);o.R=Math.hypot(o.hw,o.hh);}else o.R=o.r;return o;}
function distPt(o,px,py){const dx=px-o.x,dy=py-o.y;
  if(o.shape==='circ')return Math.hypot(dx,dy)-o.r;
  const lx=dx*o.c+dy*o.s,ly=-dx*o.s+dy*o.c;const ex=Math.abs(lx)-o.hw,ey=Math.abs(ly)-o.hh;
  if(ex<=0&&ey<=0)return Math.max(ex,ey);return Math.hypot(Math.max(ex,0),Math.max(ey,0));}
function boxBox(A,B){const dx=B.x-A.x,dy=B.y-A.y;
  const ax=[[A.c,A.s],[-A.s,A.c],[B.c,B.s],[-B.s,B.c]];
  for(const[ux,uy]of ax){const d=Math.abs(dx*ux+dy*uy);
    const ra=A.hw*Math.abs(A.c*ux+A.s*uy)+A.hh*Math.abs(-A.s*ux+A.c*uy);
    const rb=B.hw*Math.abs(B.c*ux+B.s*uy)+B.hh*Math.abs(-B.s*ux+B.c*uy);
    if(d>ra+rb)return false;}
  return true;}
function hits(A,o){const dx=o.x-A.x,dy=o.y-A.y,R=A.R+o.R;if(dx*dx+dy*dy>R*R)return false;
  if(o.shape==='circ')return distPt(A,o.x,o.y)<o.r;return boxBox(A,o);}

/* ================= levels ================= */
const TOTAL=120;
const TYPES={
  perp:{name:'Парковка у ТЦ',short:'ТЦ',color:'#ffc629'},
  parallel:{name:'Параллельная парковка',short:'Улица',color:'#56b6ff'},
  angled:{name:'Парковка ёлочкой',short:'Ёлочка',color:'#3ddc84'},
  course:{name:'Автодром',short:'Трасса',color:'#ff8a3d'},
  garage:{name:'Подземный паркинг',short:'Паркинг',color:'#b48cff'}
};
function levelType(n){
  if(n<=3)return'perp';if(n<=5)return'parallel';if(n<=7)return'angled';if(n<=9)return'course';if(n===10)return'garage';
  return['perp','parallel','garage','angled','course','perp','parallel','course','garage','angled'][(n-11)%10];}
function levelDiff(n){return Math.pow((n-1)/(TOTAL-1),.85);}

function parkedSpec(rng,maxL,maxW){
  const types=['sedan','sedan','hatch','suv','wagon','ev','hatch','sedan','suv','pickup','van','sports','mini'];
  let t,sz,k=0;
  do{t=types[rng()*types.length|0];sz=TYPE_SIZE[t];k++;}while((sz[0]>maxL||sz[1]>maxW)&&k<14);
  const L=Math.min(sz[0],maxL),W=Math.min(sz[1],maxW);
  const s={type:t,L,W,color:PAINTS[rng()*PAINTS.length|0]};
  if(t==='sedan'&&rng()<.08){s.taxi=true;s.color='#f2c230';}
  if(t==='sports'&&rng()<.5)s.stripe=rng()<.5?'#f4f4f4':'#151515';
  s.wb=L*.6;return s;}
function addCar(lv,rng,x,y,a,maxL,maxW,slackL,slackW){
  const sp=parkedSpec(rng,maxL,maxW);
  const jl=Math.max(0,(slackL+maxL-sp.L)/2-3),jw=Math.max(0,(slackW+maxW-sp.W)/2-3);
  const ol=(rng()*2-1)*jl*.6,ow=(rng()*2-1)*jw*.6;
  const c=Math.cos(a),s=Math.sin(a);
  const ja=jw>4?(rng()*2-1)*.035:0;
  lv.obs.push(box('car',x+c*ol-s*ow,y+s*ol+c*ow,sp.L,sp.W,a+ja,{spec:sp}));}
function bounds(lv,kind,t){t=t||40;const W=lv.W,H=lv.H;
  lv.obs.push(box(kind,W/2,-t/2,W+2*t,t),box(kind,W/2,H+t/2,W+2*t,t),box(kind,-t/2,H/2,t,H),box(kind,W+t/2,H/2,t,H));}
function line(lv,x1,y1,x2,y2,w,c){lv.marks.push({t:'line',x1,y1,x2,y2,w:w||3,c});}

function genPerp(lv,d,rng,car,garage){
  const L=car.L,W=car.W;
  const sw=W+lerp(32,12,d),sl=L+lerp(36,14,d);
  const A=L*lerp(2.45,1.72,d)+(garage?36:0);
  const rows=(lv.n>=11&&rng()<.3+.45*d)?4:2;
  const nS=Math.round(lerp(6,10,d)+rng()*2);
  const side=Math.max(A,L*1.9);
  lv.W=side*2+nS*sw;
  const R=rows===2?[[0,1],[sl+A,-1]]:[[0,1],[sl+A,-1],[2*sl+A,1],[3*sl+2*A,-1]];
  lv.H=rows===2?2*sl+A:4*sl+2*A;
  const stalls=[];
  const lc=garage?'#e8c53a':'rgba(244,242,235,.9)';
  R.forEach(([y0,open],ri)=>{
    for(let i=0;i<nS;i++)stalls.push({x:side+sw*(i+.5),y:y0+sl/2,a:open===1?-PI/2:PI/2,ri,i});
    for(let i=0;i<=nS;i++)line(lv,side+sw*i,y0,side+sw*i,y0+sl,3,lc);
    const by=open===1?y0:y0+sl;line(lv,side,by,side+nS*sw,by,3,lc);
  });
  // target: avoid the stall nearest the entrance on early levels
  let ti;do{ti=rng()*stalls.length|0;}while(lv.n<=2&&stalls[ti].i<2);
  const T=stalls[ti];
  const fill=lerp(.42,.93,d);
  for(const s of stalls){if(s===T)continue;
    const nb=s.ri===T.ri&&Math.abs(s.i-T.i)===1;
    if((nb&&lv.n>3)||rng()<fill)addCar(lv,rng,s.x,s.y,s.a+(rng()<.5?0:PI),sl-12,sw-10,12,10);}
  if(garage){
    R.forEach(([y0,open])=>{const py=open===1?y0+sl+11:y0-11;
      for(let i=1;i<nS;i+=3)lv.obs.push(box('pillar',side+sw*i,py,22,22));});
  }else if(d>.3){
    // cones along the outer wall of the side columns
    const k=1+(rng()*3|0);for(let i=0;i<k;i++){const x=rng()<.5?9:lv.W-9;lv.obs.push(circ('cone',x,30+rng()*(lv.H-60),7));}
  }
  lv.spot={x:T.x,y:T.y,a:T.a,l:sl,w:sw};
  lv.start={x:side*.42,y:sl+A/2,a:0};
  lv.marks.push({t:'arrow',x:side*.42+L*.9,y:sl+A/2,a:0,s:22,c:lc});
  bounds(lv,garage?'gwall':'curb');
  lv.theme=garage?'garage':'lot';
}

function genParallel(lv,d,rng,car){
  const L=car.L,W=car.W;
  const laneW=W+lerp(58,34,d),pD=W+lerp(24,12,d),gap=L*lerp(1.95,1.33,d);
  lv.W=Math.round(lerp(1300,1800,d));lv.H=2*pD+2*laneW;
  const top=rng()<.5;
  const tx=lv.W*lerp(.45,.72,rng());
  const lanes=[{y:pD/2,tgt:top},{y:lv.H-pD/2,tgt:!top}];
  for(const ln of lanes){
    const place=(x0,x1,dir)=>{ // fill [x0,x1] walking in dir
      let x=dir>0?x0:x1;
      for(let k=0;k<40;k++){const sp=parkedSpec(rng,110,pD-8);const lenNeed=sp.L;
        const cx=dir>0?x+lenNeed/2:x-lenNeed/2;
        if(dir>0?cx+lenNeed/2>x1:cx-lenNeed/2<x0)break;
        const yoff=(ln.y<lv.H/2?-1:1)*((pD-sp.W)/2-4);
        if(rng()<lerp(.82,.96,d))lv.obs.push(box('car',cx,ln.y+yoff,sp.L,sp.W,(rng()<.85?0:PI)+(rng()*2-1)*.01,{spec:sp}));
        x=dir>0?cx+lenNeed/2+lerp(26,12,d)+rng()*lerp(40,18,d):cx-lenNeed/2-lerp(26,12,d)-rng()*lerp(40,18,d);}
    };
    if(ln.tgt){place(tx+gap/2,lv.W-10,1);place(10,tx-gap/2,-1);}
    else place(10,lv.W-10,1);
    // lane edge line
    const ey=ln.y<lv.H/2?pD:lv.H-pD;
    for(let x=0;x<lv.W;x+=40)line(lv,x,ey,x+22,ey,2.5,'rgba(244,242,235,.75)');
  }
  // centre double line
  line(lv,0,lv.H/2-3,lv.W,lv.H/2-3,2.5,'#f3c623');line(lv,0,lv.H/2+3,lv.W,lv.H/2+3,2.5,'#f3c623');
  const ty=top?pD/2:lv.H-pD/2;
  lv.spot={x:tx,y:ty,a:0,l:gap,w:pD,par:true};
  // gap end ticks
  for(const sx of[-1,1])line(lv,tx+sx*gap/2,top?0:lv.H-pD,tx+sx*gap/2,top?pD:lv.H,2.5,'rgba(244,242,235,.9)');
  const myLane=top?pD+laneW/2:lv.H-pD-laneW/2,far=top?lv.H-pD-laneW/2:pD+laneW/2;
  lv.start={x:L*1.1,y:myLane,a:0};
  lv.marks.push({t:'arrow',x:L*2.3,y:myLane,a:0,s:22,c:'rgba(244,242,235,.85)'});
  if(lv.n>=14&&d>.18){
    const k=1+Math.floor(d*3.2),spd=lerp(90,175,d);
    for(let i=0;i<k;i++){const sp=parkedSpec(rng,104,W+2);
      lv.movers.push({spec:sp,x:lv.W*(i+.3)/k+rng()*60,y:far,a:PI,v:spd*(0.85+rng()*.3),hw:sp.L/2,hh:sp.W/2});}
  }
  lv.obs.push(box('curb',lv.W/2,-20,lv.W+80,40),box('curb',lv.W/2,lv.H+20,lv.W+80,40),
    box('barrier',-12,lv.H/2,24,lv.H),box('barrier',lv.W+12,lv.H/2,24,lv.H));
  lv.theme='street';
}

function genAngled(lv,d,rng,car){
  const L=car.L,W=car.W;
  const th=d<.45?PI/4:PI/3;
  const sw=W+lerp(32,13,d),sl=L+lerp(34,14,d),A=L*lerp(1.75,1.3,d);
  const nS=Math.round(lerp(6,10,d)+rng()*2);
  const px=sw/Math.sin(th),Ht=Math.cos(th)*sw+Math.sin(th)*sl;
  const E=L*2.3;
  lv.H=2*Ht+A;
  lv.W=E+px*nS+Math.cos(th)*sl+Math.sin(th)*sw/2+L*2.1;
  const stalls=[];
  for(const top of[true,false]){
    const u=[Math.cos(th),top?-Math.sin(th):Math.sin(th)],v=[-u[1],u[0]];
    const ay=top?Ht-Math.cos(th)*sw/2:Ht+A+Math.cos(th)*sw/2;
    for(let i=0;i<nS;i++){const ax=E+px*(i+.5);
      stalls.push({x:ax+u[0]*sl/2,y:ay+u[1]*sl/2,a:Math.atan2(u[1],u[0]),top,i});}
    const yA=top?Ht:Ht+A,yB=top?0:lv.H;
    for(let k=0;k<=nS;k++){const sg=k<nS?-1:1,ix=k<nS?k:nS-1;
      const cx=E+px*(ix+.5)+sg*v[0]*sw/2,cy=ay+sg*v[1]*sw/2;
      const t1=(yA-cy)/u[1],t2=(yB-cy)/u[1];
      line(lv,cx+u[0]*t1,yA,cx+u[0]*t2,yB,3,'rgba(244,242,235,.9)');}
  }
  const T=stalls[rng()*stalls.length|0];
  const fill=lerp(.45,.93,d);
  for(const s of stalls){if(s===T)continue;const nb=s.top===T.top&&Math.abs(s.i-T.i)===1;
    if((nb&&lv.n>8)||rng()<fill)addCar(lv,rng,s.x,s.y,s.a,sl-12,sw-10,12,10);}
  lv.spot={x:T.x,y:T.y,a:T.a,l:sl,w:sw};
  if(d>.25)lv.spot.req='forward';
  lv.start={x:E*.4,y:Ht+A/2,a:0};
  for(let x=E*.4+L*1.2;x<lv.W-L;x+=L*3)lv.marks.push({t:'arrow',x,y:Ht+A/2,a:0,s:20,c:'rgba(244,242,235,.8)'});
  bounds(lv,'curb');lv.theme='lot';
}

function genCourse(lv,d,rng,car){
  const L=car.L,W=car.W;
  const D=L*lerp(3.0,2.3,d)+W*.3,gapH=L*lerp(2.5,1.9,d);
  lv.H=Math.round(Math.max(gapH+L*1.7,L*4.3));
  const nW=Math.min(5,Math.round(lerp(1,4,d))+(rng()<.5?1:0));
  const S=L*2.4,wt=22;
  const rev=d>.4&&rng()<.5;
  const F=L*(rev?4.3:3.4);
  const gl=L+lerp(42,16,d),gw=W+lerp(38,15,d),t=14;
  const lastX=S+(nW-1)*D;
  lv.W=Math.round(lastX+wt/2+F+gl+t);
  for(let k=0;k<nW;k++){const x=S+k*D,len=lv.H-gapH;
    const y=k%2===0?len/2:gapH+len/2;
    lv.obs.push(box('barrier',x,y,wt,len));
    const tipY=k%2===0?len-8:gapH+8;lv.obs.push(circ('cone',x,tipY+(k%2===0?14:-14),7));}
  const gy=lv.H*lerp(.35,.65,rng());
  const gx=lv.W-t-gl/2;
  lv.obs.push(box('barrier',lv.W-t/2,gy,t,gw+2*t),box('barrier',gx,gy-gw/2-t/2,gl,t),box('barrier',gx,gy+gw/2+t/2,gl,t));
  if(d>.45&&!rev){for(const sy of[-1,1])for(let i=0;i<4;i++)lv.obs.push(circ('cone',gx-gl/2-18-i*24,gy+sy*(gw/2+24),6));}
  if(d>.3){const k=1+(rng()*2|0);for(let i=0;i<k;i++){const x=lastX+wt/2+L*.8+rng()*(F-L*1.6);
    lv.obs.push(circ('barrel',x,rng()<.5?22:lv.H-22,13));}}
  lv.spot={x:gx,y:gy,a:0,l:gl,w:gw};if(rev)lv.spot.req='reverse';
  const firstGapBottom=true;
  lv.start={x:S*.42,y:firstGapBottom?lv.H-gapH/2:gapH/2,a:0};
  line(lv,S*.75,0,S*.75,lv.H,4,'rgba(244,242,235,.55)');
  for(let y=0;y<lv.H;y+=20){lv.marks.push({t:'rect',x:S*.75-8,y,w:8,h:10,c:(y/20)%2?'#111':'#eee'});lv.marks.push({t:'rect',x:S*.75,y:y+10,w:8,h:10,c:(y/20)%2?'#111':'#eee'});}
  bounds(lv,'barrier',24);lv.theme='course';
}

function buildLevel(n,car){
  const d=levelDiff(n),type=levelType(n);
  let last=null;
  for(let at=0;at<16;at++){
    const rng=mulberry32(n*7919+at*104729+1337);
    const lv={n,type,d,obs:[],marks:[],movers:[],W:0,H:0};
    if(type==='perp')genPerp(lv,d,rng,car,false);
    else if(type==='garage')genPerp(lv,d,rng,car,true);
    else if(type==='parallel')genParallel(lv,d,rng,car);
    else if(type==='angled')genAngled(lv,d,rng,car);
    else genCourse(lv,d,rng,car);
    if(lv.n>=24&&!lv.spot.req&&!lv.spot.par&&(type==='perp'||type==='garage')&&rng()<.45)lv.spot.req=(type==='garage'||rng()<.7)?'reverse':'forward';
    lv.obs.forEach(prep);
    lv.name=TYPES[type].name;
    last=lv;
    const res=validate(lv,car);
    if(res.ok){lv.par=Math.round(7+res.len/95+(lv.spot.req==='reverse'?7:0)+(lv.spot.par?8:0)+(type==='course'?4:0));return lv;}
  }
  last.par=60;return last;
}

function validate(lv,car){
  const st=lv.start,c=Math.cos(st.a),s=Math.sin(st.a);
  const P={x:st.x,y:st.y,a:st.a,hw:car.L/2+3,hh:car.W/2+3,c,s};P.R=Math.hypot(P.hw,P.hh);
  for(const o of lv.obs)if(hits(P,o))return{ok:false};
  for(const m of lv.movers){const mo=prep({shape:'box',x:m.x,y:m.y,a:m.a,hw:m.hw,hh:m.hh});if(hits(P,mo))return{ok:false};}
  const sp=prep({shape:'box',x:lv.spot.x,y:lv.spot.y,a:lv.spot.a,hw:lv.spot.l/2-1,hh:lv.spot.w/2-1});
  for(const o of lv.obs)if(hits(sp,o))return{ok:false};
  if(lv.spot.l<car.L+4||lv.spot.w<car.W+4)return{ok:false};
  // BFS on a grid with the car treated as a disc of its half-width
  const cs=10,gw=Math.ceil(lv.W/cs),gh=Math.ceil(lv.H/cs),rad=car.W/2+3;
  const free=new Uint8Array(gw*gh);
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){const x=(i+.5)*cs,y=(j+.5)*cs;
    if(x<rad||y<rad||x>lv.W-rad||y>lv.H-rad)continue;let ok=1;
    for(const o of lv.obs){const dx=x-o.x,dy=y-o.y;if(dx*dx+dy*dy>(o.R+rad)*(o.R+rad))continue;if(distPt(o,x,y)<rad){ok=0;break;}}
    free[j*gw+i]=ok;}
  const si=Math.floor(st.x/cs),sj=Math.floor(st.y/cs),ei=Math.floor(lv.spot.x/cs),ej=Math.floor(lv.spot.y/cs);
  if(!free[sj*gw+si]||!free[ej*gw+ei])return{ok:false};
  const dist=new Int32Array(gw*gh).fill(-1);const q=new Int32Array(gw*gh);let h=0,t=0;
  dist[sj*gw+si]=0;q[t++]=sj*gw+si;
  while(h<t){const k=q[h++],i=k%gw,j=(k/gw)|0;if(i===ei&&j===ej)return{ok:true,len:dist[k]*cs};
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=gw||nj>=gh)continue;
      const nk=nj*gw+ni;if(!free[nk]||dist[nk]>=0)continue;dist[nk]=dist[k]+1;q[t++]=nk;}}
  return{ok:false};
}

/* ================= textures & static layer ================= */
function noiseTex(base,amp,dots,size,seed){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  g.fillStyle=base;g.fillRect(0,0,size,size);const r=mulberry32(seed);
  for(let i=0;i<dots;i++){const v=r()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${r()*amp})`;const s=r()*1.6+.4;g.fillRect(r()*size,r()*size,s,s);}
  return c;}
let TEX=null;
function textures(){if(TEX)return TEX;
  const grass=noiseTex('#4b7436',.16,7000,256,7);{const g=grass.getContext('2d');const r=mulberry32(9);
    for(let i=0;i<500;i++){g.strokeStyle=`rgba(${r()<.5?'30,60,20':'120,160,80'},.25)`;g.beginPath();const x=r()*256,y=r()*256;g.moveTo(x,y);g.lineTo(x+r()*3-1.5,y-3-r()*3);g.stroke();}}
  TEX={asphalt:noiseTex('#45484d',.14,9000,256,1),garage:noiseTex('#55585c',.09,5000,256,2),grass,
    walk:(()=>{const c=noiseTex('#b4b0a6',.1,3000,128,3);const g=c.getContext('2d');g.strokeStyle='rgba(60,55,50,.35)';g.lineWidth=1;
      for(let i=0;i<=128;i+=32){g.beginPath();g.moveTo(i,0);g.lineTo(i,128);g.moveTo(0,i);g.lineTo(128,i);g.stroke();}return c;})(),
    dark:noiseTex('#26282c',.12,4000,256,4)};
  return TEX;}
function tree(g,x,y,r,rng){g.fillStyle='rgba(0,0,0,.25)';g.beginPath();g.arc(x+r*.25,y+r*.3,r,0,TAU);g.fill();
  for(let i=0;i<6;i++){const a=i/6*TAU+rng(),d=r*.45,rx=x+Math.cos(a)*d,ry=y+Math.sin(a)*d;const gr=g.createRadialGradient(rx-r*.2,ry-r*.2,1,rx,ry,r*.65);
    gr.addColorStop(0,'#6fa24a');gr.addColorStop(1,'#2f5a25');g.fillStyle=gr;g.beginPath();g.arc(rx,ry,r*.62,0,TAU);g.fill();}
  const gr=g.createRadialGradient(x-r*.25,y-r*.25,1,x,y,r*.7);gr.addColorStop(0,'#7db455');gr.addColorStop(1,'#3a6a2c');g.fillStyle=gr;g.beginPath();g.arc(x,y,r*.6,0,TAU);g.fill();}

function drawObstacle(g,o){
  g.save();g.translate(o.x,o.y);
  if(o.shape==='box'){g.rotate(o.a);const w=o.hw*2,h=o.hh*2;
    if(o.kind==='car'){drawCar(g,o.spec,{a:o.a});g.restore();return;}
    g.fillStyle='rgba(0,0,0,.28)';{const ox=4*Math.cos(o.a)+5*Math.sin(o.a),oy=-4*Math.sin(o.a)+5*Math.cos(o.a);g.fillRect(-o.hw+ox,-o.hh+oy,w,h);}
    if(o.kind==='curb'){g.fillStyle='#c8c4ba';g.fillRect(-o.hw,-o.hh,w,h);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(-o.hw,-o.hh,w,2);}
    else if(o.kind==='gwall'){g.fillStyle='#34363b';g.fillRect(-o.hw,-o.hh,w,h);
      g.save();g.beginPath();g.rect(-o.hw,-o.hh,w,h);g.clip();g.fillStyle='#e8c53a';const L=Math.max(w,h);
      for(let i=-L;i<L;i+=18){g.beginPath();if(w>h){g.moveTo(i,-o.hh);g.lineTo(i+9,-o.hh);g.lineTo(i+9+h,o.hh);g.lineTo(i+h,o.hh);}else{g.moveTo(-o.hw,i);g.lineTo(-o.hw,i+9);g.lineTo(o.hw,i+9+w);g.lineTo(o.hw,i+w);}g.closePath();g.globalAlpha=.35;g.fill();}
      g.restore();}
    else if(o.kind==='barrier'){g.fillStyle='#f1efe9';g.fillRect(-o.hw,-o.hh,w,h);g.fillStyle='#d23a2c';
      if(w>=h){for(let x=-o.hw;x<o.hw;x+=32)g.fillRect(x,-o.hh,Math.min(16,o.hw-x),h);}else{for(let y=-o.hh;y<o.hh;y+=32)g.fillRect(-o.hw,y,w,Math.min(16,o.hh-y));}
      g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=1;g.strokeRect(-o.hw,-o.hh,w,h);}
    else if(o.kind==='pillar'){g.fillStyle='#8f9195';g.fillRect(-o.hw,-o.hh,w,h);g.save();g.beginPath();g.rect(-o.hw,-o.hh,w,h);g.rect(-o.hw+4,-o.hh+4,w-8,h-8);g.clip('evenodd');
      for(let i=-w;i<w*2;i+=7){g.fillStyle=(i/7|0)%2?'#e8c53a':'#151515';g.beginPath();g.moveTo(-o.hw+i,-o.hh);g.lineTo(-o.hw+i+3.5,-o.hh);g.lineTo(-o.hw+i+3.5-h,o.hh);g.lineTo(-o.hw+i-h,o.hh);g.fill();}g.restore();
      g.fillStyle='rgba(255,255,255,.15)';g.fillRect(-o.hw+4,-o.hh+4,w-8,2);}
  }else{
    g.fillStyle='rgba(0,0,0,.28)';g.beginPath();g.arc(3,4,o.r,0,TAU);g.fill();
    if(o.kind==='cone'){g.fillStyle='#ff6a1a';g.beginPath();g.arc(0,0,o.r,0,TAU);g.fill();g.strokeStyle='#fff';g.lineWidth=o.r*.3;g.beginPath();g.arc(0,0,o.r*.55,0,TAU);g.stroke();g.fillStyle='#ffb27a';g.beginPath();g.arc(-o.r*.2,-o.r*.2,o.r*.22,0,TAU);g.fill();}
    else if(o.kind==='barrel'){g.fillStyle='#2f6fd6';g.beginPath();g.arc(0,0,o.r,0,TAU);g.fill();g.strokeStyle='#1d4a96';g.lineWidth=2;g.beginPath();g.arc(0,0,o.r*.7,0,TAU);g.stroke();g.fillStyle='rgba(255,255,255,.25)';g.beginPath();g.arc(-o.r*.3,-o.r*.3,o.r*.3,0,TAU);g.fill();}
  }
  g.restore();}

function drawArrow(g,m){g.save();g.translate(m.x,m.y);g.rotate(m.a);const s=m.s;g.fillStyle=m.c;g.globalAlpha=.8;
  g.beginPath();g.moveTo(s,0);g.lineTo(s*.1,-s*.55);g.lineTo(s*.1,-s*.22);g.lineTo(-s,-s*.22);g.lineTo(-s,s*.22);g.lineTo(s*.1,s*.22);g.lineTo(s*.1,s*.55);g.closePath();g.fill();g.restore();}

function buildStatic(lv){
  const T=textures();const pad=lv.pad=150;const tw=lv.W+pad*2,th=lv.H+pad*2;
  const sc=Math.min(2.6,Math.sqrt(9e6/(tw*th)));
  const cv=document.createElement('canvas');cv.width=Math.ceil(tw*sc);cv.height=Math.ceil(th*sc);
  const g=cv.getContext('2d');g.setTransform(sc,0,0,sc,pad*sc,pad*sc);
  const rng=mulberry32(lv.n*31+5);
  const pat=c=>g.createPattern(c,'repeat');
  if(lv.theme==='garage'){g.fillStyle=pat(T.dark);g.fillRect(-pad,-pad,tw,th);}
  else if(lv.theme==='street'){g.fillStyle=pat(T.walk);g.fillRect(-pad,-pad,tw,th);
    // building roofs beyond the sidewalks
    for(const top of[true,false]){let x=-pad;while(x<lv.W+pad){const w=120+rng()*160,y0=top?-pad:lv.H+70;const h=pad-70;
      const c=['#5d5f63','#6c6a66','#4f5257','#77746e','#5a5e66'][rng()*5|0];g.fillStyle=c;g.fillRect(x,y0,w-6,h);
      g.fillStyle='rgba(0,0,0,.18)';g.fillRect(x,top?y0+h-8:y0,w-6,8);g.fillStyle='rgba(255,255,255,.06)';g.fillRect(x+10,y0+10,w-26,h-20);
      if(rng()<.6){g.fillStyle='#8b8e93';g.fillRect(x+20+rng()*40,y0+18,26,18);}x+=w;}}
  }
  else{g.fillStyle=pat(T.grass);g.fillRect(-pad,-pad,tw,th);}
  // ground
  g.fillStyle=pat(lv.theme==='garage'?T.garage:T.asphalt);g.fillRect(0,0,lv.W,lv.H);
  if(lv.theme==='garage'){g.strokeStyle='rgba(0,0,0,.12)';g.lineWidth=1;for(let x=0;x<lv.W;x+=120){g.beginPath();g.moveTo(x,0);g.lineTo(x,lv.H);g.stroke();}for(let y=0;y<lv.H;y+=120){g.beginPath();g.moveTo(0,y);g.lineTo(lv.W,y);g.stroke();}
    // oil stains
    for(let i=0;i<14;i++){const x=rng()*lv.W,y=rng()*lv.H,r=6+rng()*16;const gr=g.createRadialGradient(x,y,1,x,y,r);gr.addColorStop(0,'rgba(0,0,0,.22)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}}
  else{for(let i=0;i<10;i++){let x=rng()*lv.W,y=rng()*lv.H;g.strokeStyle='rgba(20,20,20,.35)';g.lineWidth=1.2;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++)g.lineTo(x+=rng()*30-15,y+=rng()*30-15);g.stroke();}}
  // markings
  g.lineCap='butt';
  for(const m of lv.marks){if(m.t==='line'){g.strokeStyle=m.c||'rgba(244,242,235,.9)';g.lineWidth=m.w;g.beginPath();g.moveTo(m.x1,m.y1);g.lineTo(m.x2,m.y2);g.stroke();}
    else if(m.t==='arrow')drawArrow(g,m);else if(m.t==='rect'){g.fillStyle=m.c;g.fillRect(m.x,m.y,m.w,m.h);}}
  // decorative trees outside the lot
  if(lv.theme==='lot'||lv.theme==='course'){
    const n=Math.round((lv.W+lv.H)/70);
    for(let i=0;i<n;i++){const side=rng()*4|0;let x,y;const off=60+rng()*70;
      if(side===0){x=rng()*lv.W;y=-off;}else if(side===1){x=rng()*lv.W;y=lv.H+off;}else if(side===2){x=-off;y=rng()*lv.H;}else{x=lv.W+off;y=rng()*lv.H;}
      tree(g,x,y,18+rng()*14,rng);}
  }else if(lv.theme==='street'){for(let x=60;x<lv.W;x+=150+rng()*60){tree(g,x,-48,20,rng);tree(g,x+70,lv.H+48,20,rng);}}
  // obstacles
  for(const o of lv.obs)if(o.kind!=='car')drawObstacle(g,o);
  for(const o of lv.obs)if(o.kind==='car')drawObstacle(g,o);
  lv.static=cv;lv.sc=sc;
}

/* ================= audio ================= */
const Snd={ctx:null,on:true,
  init(){if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume();return;}
    try{this.ctx=new(window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
    const c=this.ctx;this.m=c.createGain();this.m.gain.value=this.on?.55:0;this.m.connect(c.destination);
    this.o1=c.createOscillator();this.o1.type='sawtooth';this.o2=c.createOscillator();this.o2.type='triangle';
    this.f=c.createBiquadFilter();this.f.type='lowpass';this.f.frequency.value=320;this.f.Q.value=3;
    this.eg=c.createGain();this.eg.gain.value=0;const g2=c.createGain();g2.gain.value=.6;
    this.o1.connect(this.f);this.o2.connect(g2);g2.connect(this.f);this.f.connect(this.eg);this.eg.connect(this.m);
    this.o1.frequency.value=40;this.o2.frequency.value=20;this.o1.start();this.o2.start();
    const len=c.sampleRate*1;this.nb=c.createBuffer(1,len,c.sampleRate);const d=this.nb.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;},
  setOn(v){this.on=v;if(this.m)this.m.gain.value=v?.55:0;},
  engine(v,thr,active){if(!this.ctx)return;const t=this.ctx.currentTime,f=36+Math.abs(v)*.28+thr*16;
    this.o1.frequency.setTargetAtTime(f,t,.06);this.o2.frequency.setTargetAtTime(f*.5,t,.06);this.f.frequency.setTargetAtTime(260+thr*260+Math.abs(v),t,.08);
    this.eg.gain.setTargetAtTime(active?.07+thr*.05:0,t,.1);},
  beep(f,d,vol){if(!this.ctx)return;const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol||.12,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(this.m);o.start(t);o.stop(t+d+.02);},
  crash(){if(!this.ctx)return;const c=this.ctx,t=c.currentTime;const n=c.createBufferSource();n.buffer=this.nb;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(2400,t);f.frequency.exponentialRampToValueAtTime(200,t+.6);
    const g=c.createGain();g.gain.setValueAtTime(.7,t);g.gain.exponentialRampToValueAtTime(.001,t+.7);n.connect(f);f.connect(g);g.connect(this.m);n.start(t);n.stop(t+.8);
    const o=c.createOscillator(),og=c.createGain();o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(35,t+.3);og.gain.setValueAtTime(.6,t);og.gain.exponentialRampToValueAtTime(.001,t+.35);o.connect(og);og.connect(this.m);o.start(t);o.stop(t+.4);
    // glass tinkle
    for(let i=0;i<5;i++)setTimeout(()=>this.beep(2500+Math.random()*2500,.08,.03),80+i*50);},
  win(){[523,659,784,1047].forEach((f,i)=>setTimeout(()=>this.beep(f,.22,.12),i*110));},
  click(){this.beep(880,.04,.05);}
};

/* ================= save ================= */
const KEY='parking-master-v1';
function loadSave(){let s=null;try{s=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
  return Object.assign({stars:{},best:{},car:'aurex',sound:true,last:1,tries:{}},s||{});}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(save));}catch(e){}}
let save=loadSave();
const doneCount=()=>Object.keys(save.stars).filter(k=>save.stars[k]>0).length;
const starSum=()=>Object.values(save.stars).reduce((a,b)=>a+b,0);
const maxOpen=()=>{let m=1;for(let i=1;i<=TOTAL;i++)if(save.stars[i]>0)m=Math.max(m,i+1);return Math.min(TOTAL,m);};
const carUnlocked=c=>doneCount()>=c.unlock;
if(!CAR[save.car]||!carUnlocked(CAR[save.car]))save.car='aurex';
Snd.on=save.sound;

/* ================= game state ================= */
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
let vw=0,vh=0,dpr=1;
function resize(){dpr=Math.min(window.devicePixelRatio||1,2.5);vw=cv.clientWidth;vh=cv.clientHeight;cv.width=Math.round(vw*dpr);cv.height=Math.round(vh*dpr);}
window.addEventListener('resize',resize);
let lv=null,lvKey='',P=null,mode='menu',tPlay=0,started=false,hold=0,crashT=0,shake=0,introT=0,mapView=false,tAll=0;
let skids=[],parts=[],movers=[],sensor={f:99,r:99},beepT=0,crashAt=null;
const cam={x:0,y:0,z:1};
const input={up:0,down:0,left:0,right:0,hand:0};
const $=id=>document.getElementById(id);

function curCar(){return CAR[save.car];}
function loadLevel(n){
  const car=curCar(),key=n+'|'+car.id;
  if(key!==lvKey){lv=buildLevel(n,car);buildStatic(lv);lvKey=key;}
  resetRun();
}
function resetRun(){
  P={x:lv.start.x,y:lv.start.y,a:lv.start.a,v:0,steer:0,gear:'D',brake:false};
  movers=lv.movers.map(m=>Object.assign({},m));
  tPlay=0;started=false;hold=0;crashT=0;shake=0;skids=[];parts=[];crashAt=null;
  for(const k in input)input[k]=0;document.querySelectorAll('.tb.on').forEach(b=>b.classList.remove('on'));
}

function startLevel(n){
  save.last=n;persist();loadLevel(n);mode='play';introT=0;mapView=false;
  showOnly(null);$('hud').hidden=false;$('modal').hidden=true;
  $('hLvl').textContent='Уровень '+n;
  let nm=lv.name;if(lv.spot.req==='reverse')nm+=' · задним ходом';else if(lv.spot.req==='forward')nm+=' · передом';
  $('hName').textContent=nm;
  const tips={perp:'Заедьте на жёлтое место и остановитесь внутри разметки.',parallel:'Встаньте вдоль бордюра между машинами.',angled:'Парковка ёлочкой — заезжайте по ходу движения.',
    course:'Проедьте между барьерами и заедьте в гараж.',garage:'Осторожно: колонны и тесные проезды.'};
  let tip=tips[lv.type];
  if(lv.spot.req==='reverse')tip='Нужно заехать ЗАДНИМ ходом — машина должна смотреть наружу.';
  if(lv.spot.req==='forward')tip='Заезжайте ПЕРЕДОМ.';
  if(lv.movers.length)tip+=' На встречке движение — не выезжайте под машины!';
  if(n===1)tip='Доедьте до жёлтого места и остановитесь в нём. Касание чего-либо — авария!';
  showHint(tip,4.5);
}
let hintT=0;
function showHint(t,dur,warn){const h=$('hint');h.textContent=t;h.hidden=false;h.style.opacity=1;h.classList.toggle('warn',!!warn);hintT=dur;}

/* ================= physics ================= */
function playerBox(){const c=curCar();const o={shape:'box',x:P.x,y:P.y,a:P.a,hw:c.L/2-1,hh:c.W/2-1};return prep(o);}
function step(dt){
  const c=curCar();
  const steerIn=(input.right?1:0)-(input.left?1:0);
  const maxSt=c.steer*(1-Math.min(Math.abs(P.v)/c.maxV,1)*.45);
  const rate=steerIn?2.4:3.2;
  P.steer+=clamp(steerIn*maxSt-P.steer,-rate*dt,rate*dt);
  let a=0;P.brake=false;
  const up=input.up&&!input.down,dn=input.down&&!input.up;
  if(up){if(P.v<-4){a=c.brake;P.brake=true;}else{a=c.accel*(1-Math.max(P.v,0)/c.maxV);P.gear='D';}}
  else if(dn){if(P.v>4){a=-c.brake;P.brake=true;}else{a=-c.accel*.65*(1-Math.max(-P.v,0)/c.maxRev);P.gear='R';}}
  else{const dec=60+Math.abs(P.v)*.5;a=-Math.sign(P.v)*dec;if(Math.abs(P.v)<dec*dt){a=0;P.v=0;}}
  if(input.hand||(input.up&&input.down)){const dec=c.brake*1.25;a=-Math.sign(P.v)*dec;P.brake=true;if(Math.abs(P.v)<dec*dt){a=0;P.v=0;}}
  const nv=P.v+a*dt;
  if(P.brake&&P.v!==0&&Math.sign(nv)!==Math.sign(P.v))P.v=0;else P.v=nv;
  const wb=c.wb,ch=Math.cos(P.a),sh=Math.sin(P.a);
  let rx=P.x-ch*wb/2,ry=P.y-sh*wb/2;rx+=ch*P.v*dt;ry+=sh*P.v*dt;
  P.a+=P.v/wb*Math.tan(P.steer)*dt;
  P.x=rx+Math.cos(P.a)*wb/2;P.y=ry+Math.sin(P.a)*wb/2;
  // skid marks
  const sk=(input.hand&&Math.abs(P.v)>50)||(Math.abs(P.steer)>.42&&Math.abs(P.v)>200);
  if(sk){const c2=Math.cos(P.a),s2=Math.sin(P.a);for(const sy of[-1,1]){const x=P.x-c2*wb/2-s2*sy*(c.W/2-4),y=P.y-s2*wb/2+c2*sy*(c.W/2-4);
    const key=sy<0?'l':'r';if(P['sk'+key])skids.push([P['sk'+key][0],P['sk'+key][1],x,y]);P['sk'+key]=[x,y];}if(skids.length>900)skids.splice(0,100);}
  else{P.skl=P.skr=null;}
}
function moversStep(dt){for(const m of movers){m.x+=Math.cos(m.a)*m.v*dt;if(m.x<-m.hw-60)m.x=lv.W+m.hw+60;if(m.x>lv.W+m.hw+60)m.x=-m.hw-60;}}
function collide(){
  const B=playerBox();
  if(B.x<-50||B.y<-50||B.x>lv.W+50||B.y>lv.H+50)return{x:B.x,y:B.y};
  for(const o of lv.obs)if(hits(B,o))return{x:(B.x+o.x)/2,y:(B.y+o.y)/2};
  for(const m of movers){const mo=prep({shape:'box',x:m.x,y:m.y,a:m.a,hw:m.hw-1,hh:m.hh-1});if(hits(B,mo))return{x:(B.x+m.x)/2,y:(B.y+m.y)/2};}
  return null;}
function sensors(){
  const c=curCar(),ch=Math.cos(P.a),sh=Math.sin(P.a);let f=99,r=99;
  const near=lv.obs.filter(o=>Math.hypot(o.x-P.x,o.y-P.y)<o.R+c.L);
  const ms=movers.map(m=>prep({shape:'box',x:m.x,y:m.y,a:m.a,hw:m.hw,hh:m.hh}));
  for(const end of[1,-1])for(const sy of[-.42,0,.42]){
    const lx=end*c.L/2,ly=sy*c.W;const x=P.x+ch*lx-sh*ly,y=P.y+sh*lx+ch*ly;
    let m=99;for(const o of near)m=Math.min(m,distPt(o,x,y));for(const o of ms)m=Math.min(m,distPt(o,x,y));
    if(end>0)f=Math.min(f,m);else r=Math.min(r,m);}
  sensor.f=f;sensor.r=r;}
function inSpot(){
  const c=curCar(),sp=lv.spot,cs=Math.cos(sp.a),ss=Math.sin(sp.a),ch=Math.cos(P.a),sh=Math.sin(P.a);
  for(const[lx,ly]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const x=P.x+ch*lx*c.L/2-sh*ly*c.W/2-sp.x,y=P.y+sh*lx*c.L/2+ch*ly*c.W/2-sp.y;
    const u=x*cs+y*ss,v=-x*ss+y*cs;if(Math.abs(u)>sp.l/2||Math.abs(v)>sp.w/2)return 0;}
  const dot=ch*cs+sh*ss;
  if(sp.req==='forward'&&dot<.8)return -1;
  if(sp.req==='reverse'&&dot>-.8)return -2;
  return 1;}

let lastOri=0;
function update(dt){
  tAll+=dt;
  if(hintT>0){hintT-=dt;if(hintT<=0)$('hint').style.opacity=0;}
  if(mode==='play'){
    introT+=dt;
    if(!started&&(input.up||input.down||input.left||input.right))started=true;
    if(started)tPlay+=dt;
    const n=2;for(let i=0;i<n;i++){step(dt/n);moversStep(dt/n);const h=collide();if(h){crash(h);break;}}
    if(mode==='play'){
      sensors();
      const r=inSpot();
      if(r===1&&Math.abs(P.v)<9){hold+=dt;if(hold>.85)win();}else hold=Math.max(0,hold-dt*2);
      if(r<0&&r!==lastOri&&Math.abs(P.v)<20)showHint(r===-1?'Нужно стоять передом внутрь места.':'Нужно стоять задом — машина должна смотреть наружу.',2.5,true);
      lastOri=r;
      // parking sensor beeps
      const dist=P.gear==='R'?sensor.r:sensor.f;
      if(dist<46&&(Math.abs(P.v)>1||input.up||input.down)){beepT-=dt;if(beepT<=0){Snd.beep(dist<12?1400:1150,.06,.05);beepT=dist<12?.09:lerp(.12,.55,(dist-12)/34);}}
    }
    Snd.engine(P.v,input.up||input.down?1:0,true);
    updateHud();
  }else{
    if(mode==='crash'){crashT+=dt;if(crashT>.75&&$('modal').hidden)showCrash();}
    Snd.engine(0,0,false);
    if(mode==='menu'&&lv){moversStep(dt);}
  }
  shake=Math.max(0,shake-dt);
  for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.92;p.vy*=.92;p.l-=dt;}
  parts=parts.filter(p=>p.l>0);
}
function crash(h){mode='crash';crashAt=h;P.v=0;Snd.crash();shake=.5;
  save.tries[lv.n]=(save.tries[lv.n]||0)+1;persist();
  for(let i=0;i<34;i++){const a=Math.random()*TAU,s=60+Math.random()*260;parts.push({x:h.x,y:h.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,l:.4+Math.random()*.6,c:i%3?'#ffd27a':'#bfe3ff',r:1+Math.random()*2});}
  if(navigator.vibrate)try{navigator.vibrate(120);}catch(e){}}
function stars(t){return t<=lv.par?3:t<=lv.par*1.7?2:1;}
function win(){mode='win';Snd.win();const before=doneCount(),st=stars(tPlay),n=lv.n;
  save.stars[n]=Math.max(save.stars[n]||0,st);const prevBest=save.best[n];if(!prevBest||tPlay<prevBest)save.best[n]=+tPlay.toFixed(1);
  persist();const after=doneCount();
  const newCars=CARS.filter(c=>c.unlock>before&&c.unlock<=after);
  setTimeout(()=>showWin(st,prevBest,newCars),350);}

/* ================= rendering ================= */
function viewParams(){
  const c=curCar(),zf=Math.min(vw/(lv.W+80),vh/(lv.H+80));
  const zp=Math.min(vw,vh)/(c.L*6.2);
  const follow=zf<zp*.92;
  return{zf,zp:Math.min(zp,2.2),follow};}
function updateCamera(dt){
  const vp=viewParams();let tx,ty,tz;
  const over=mode==='menu'||mapView||!vp.follow;
  if(over){tx=lv.W/2;ty=lv.H/2;tz=Math.min(vp.zf,mode==='menu'?vp.zf*1.0:2);}
  else{tx=P.x+Math.cos(P.a)*P.v*.35;ty=P.y+Math.sin(P.a)*P.v*.35;tz=vp.zp;
    const hw=vw/2/tz,hh=vh/2/tz,m=60;
    tx=lv.W+2*m<2*hw?lv.W/2:clamp(tx,hw-m,lv.W+m-hw);ty=lv.H+2*m<2*hh?lv.H/2:clamp(ty,hh-m,lv.H+m-hh);}
  if(mode==='play'&&introT<1.6&&vp.follow&&!mapView){const k=ease(clamp((introT-.5)/1.1,0,1));
    cam.x=lerp(lv.W/2,tx,k);cam.y=lerp(lv.H/2,ty,k);cam.z=lerp(vp.zf,tz,k);return;}
  const k=1-Math.exp(-dt*(over?4:6));cam.x+=(tx-cam.x)*k;cam.y+=(ty-cam.y)*k;cam.z+=(tz-cam.z)*k;
  if(mode==='menu'){cam.x=tx+Math.sin(tAll*.15)*lv.W*.04;}
}
function render(dt){
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle=lv.theme==='garage'?'#1d1f22':lv.theme==='street'?'#6a6862':'#3f6630';ctx.fillRect(0,0,vw,vh);
  updateCamera(dt);
  const sx=shake>0?(Math.random()-.5)*shake*22:0,sy=shake>0?(Math.random()-.5)*shake*22:0;
  ctx.save();ctx.translate(vw/2+sx,vh/2+sy);ctx.scale(cam.z,cam.z);ctx.translate(-cam.x,-cam.y);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(lv.static,-lv.pad,-lv.pad,lv.W+lv.pad*2,lv.H+lv.pad*2);
  // skids
  if(skids.length){ctx.strokeStyle='rgba(15,15,15,.45)';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();for(const s of skids){ctx.moveTo(s[0],s[1]);ctx.lineTo(s[2],s[3]);}ctx.stroke();}
  drawSpot();
  for(const m of movers){ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);drawCar(ctx,m.spec,{a:m.a,lights:true});ctx.restore();}
  if(mode!=='menu'){
    const c=curCar();
    if(lv.theme==='garage'){ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);ctx.globalCompositeOperation='lighter';
      const gr=ctx.createRadialGradient(c.L/2,0,4,c.L/2+90,0,170);gr.addColorStop(0,'rgba(255,245,200,.22)');gr.addColorStop(1,'rgba(255,245,200,0)');ctx.fillStyle=gr;
      ctx.beginPath();ctx.moveTo(c.L/2-4,-c.W/2+4);ctx.lineTo(c.L/2+230,-110);ctx.lineTo(c.L/2+230,110);ctx.lineTo(c.L/2-4,c.W/2-4);ctx.fill();ctx.restore();}
    ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);
    drawCar(ctx,c,{a:P.a,steer:P.steer,brake:P.brake||(mode!=='play'),reverse:P.gear==='R'&&P.v<=0,lights:lv.theme==='garage',t:tAll});
    // sensor arcs
    if(mode==='play'){for(const[end,d]of[[1,sensor.f],[-1,sensor.r]]){if(d>46)continue;const col=d<12?'#ff3b30':d<26?'#ffb020':'#3ddc84';
      const n=d<12?3:d<26?2:1,cx=end*(c.L/2-c.W*.55),a0=end>0?0:PI;ctx.strokeStyle=col;ctx.lineWidth=2.6;ctx.lineCap='round';
      for(let i=0;i<n;i++){ctx.globalAlpha=.9-i*.2;ctx.beginPath();ctx.arc(cx,0,c.W*.78+i*6,a0-.62,a0+.62);ctx.stroke();}
      ctx.globalAlpha=1;}}
    ctx.restore();
  }
  for(const p of parts){ctx.globalAlpha=clamp(p.l*2,0,1);ctx.fillStyle=p.c;ctx.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2);}ctx.globalAlpha=1;
  if(lv.theme==='street'){for(const[x0,x1]of[[-lv.pad,60],[lv.W-60,lv.W+lv.pad]]){const gr=ctx.createLinearGradient(x0,0,x1,0);
    const l=x0<0;gr.addColorStop(0,l?'rgba(20,20,22,.95)':'rgba(20,20,22,0)');gr.addColorStop(1,l?'rgba(20,20,22,0)':'rgba(20,20,22,.95)');ctx.fillStyle=gr;ctx.fillRect(x0,0,x1-x0,lv.H);}}
  ctx.restore();
  if(lv.theme==='garage'){const gr=ctx.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.3,vw/2,vh/2,Math.max(vw,vh)*.75);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.45)');ctx.fillStyle=gr;ctx.fillRect(0,0,vw,vh);}
  if(mode==='play'||mode==='crash'){drawPointer();drawMinimap();}
  if(mode==='crash'){ctx.fillStyle=`rgba(255,40,30,${.25*Math.max(0,1-crashT*1.5)})`;ctx.fillRect(0,0,vw,vh);}
}
function drawSpot(){
  const sp=lv.spot;ctx.save();ctx.translate(sp.x,sp.y);ctx.rotate(sp.a);
  const pulse=.5+.5*Math.sin(tAll*4);const ok=hold>0;
  ctx.fillStyle=ok?`rgba(61,220,132,${.22+.3*Math.min(1,hold/.85)})`:`rgba(255,198,41,${.13+.1*pulse})`;
  ctx.fillRect(-sp.l/2,-sp.w/2,sp.l,sp.w);
  if(ok){ctx.fillStyle='rgba(61,220,132,.55)';ctx.fillRect(-sp.l/2,-sp.w/2,sp.l*Math.min(1,hold/.85),sp.w);}
  ctx.setLineDash([10,7]);ctx.lineDashOffset=-tAll*26;ctx.strokeStyle=ok?'#3ddc84':'#ffc629';ctx.lineWidth=3;ctx.strokeRect(-sp.l/2+1.5,-sp.w/2+1.5,sp.l-3,sp.w-3);ctx.setLineDash([]);
  if(sp.req){const d=sp.req==='forward'?1:-1;ctx.fillStyle='rgba(255,198,41,.75)';ctx.save();ctx.scale(d,1);
    ctx.beginPath();const s=Math.min(sp.l,sp.w)*.32;ctx.moveTo(s*1.4,0);ctx.lineTo(0,-s);ctx.lineTo(0,-s*.4);ctx.lineTo(-s*1.3,-s*.4);ctx.lineTo(-s*1.3,s*.4);ctx.lineTo(0,s*.4);ctx.lineTo(0,s);ctx.closePath();ctx.fill();ctx.restore();}
  ctx.restore();
  if(!sp.req){ctx.save();ctx.fillStyle='rgba(255,198,41,.8)';ctx.font=`${Math.min(sp.l,sp.w)*.55}px "Russo One",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.globalAlpha=hold>0?.3:.75;ctx.fillText('P',sp.x,sp.y+2);ctx.restore();}
}
function w2s(x,y){return[(x-cam.x)*cam.z+vw/2,(y-cam.y)*cam.z+vh/2];}
function drawPointer(){const sp=lv.spot;const[x,y]=w2s(sp.x,sp.y);const m=56;
  if(x>m&&y>m+40&&x<vw-m&&y<vh-m-60)return;
  const cx=vw/2,cy=vh/2,a=Math.atan2(y-cy,x-cx);
  const ex=clamp(x,m,vw-m),ey=clamp(y,m+50,vh-m-80);
  ctx.save();ctx.translate(ex,ey);ctx.rotate(a);ctx.fillStyle='#ffc629';ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(-10,-13);ctx.lineTo(-4,0);ctx.lineTo(-10,13);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  ctx.save();ctx.fillStyle='#ffc629';ctx.font='700 11px Manrope,sans-serif';ctx.textAlign='center';ctx.fillText('P',ex-Math.cos(a)*24,ey-Math.sin(a)*24+4);ctx.restore();}
function drawMinimap(){
  const vp=viewParams();if(!vp.follow||mapView)return;
  const mw=Math.min(170,vw*.32),mh=mw*lv.H/lv.W;if(mh>vh*.3)return;
  const x0=vw-mw-12-(window.__safeR||0),y0=64+(window.__safeT||0);
  ctx.save();ctx.globalAlpha=.9;ctx.fillStyle='rgba(0,0,0,.5)';rr(ctx,x0-4,y0-4,mw+8,mh+8,8);ctx.fill();
  ctx.drawImage(lv.static,lv.pad*lv.sc,lv.pad*lv.sc,lv.W*lv.sc,lv.H*lv.sc,x0,y0,mw,mh);
  const k=mw/lv.W,sp=lv.spot;
  ctx.fillStyle='#ffc629';ctx.fillRect(x0+sp.x*k-4,y0+sp.y*k-4,8,8);
  ctx.translate(x0+P.x*k,y0+P.y*k);ctx.rotate(P.a);ctx.fillStyle='#3ddc84';ctx.beginPath();ctx.moveTo(7,0);ctx.lineTo(-5,-4.5);ctx.lineTo(-5,4.5);ctx.closePath();ctx.fill();
  ctx.restore();}

/* ================= HUD & screens ================= */
let hudCache={};
function setT(id,v){if(hudCache[id]!==v){hudCache[id]=v;$(id).textContent=v;}}
function updateHud(){setT('hTime',fmtTime(tPlay));setT('hSpd',String(Math.round(Math.abs(P.v)/20*3.6)));setT('hGear',P.gear);
  const g=$('hGear');const r=P.gear==='R';if(g.classList.contains('r')!==r)g.classList.toggle('r',r);}
function showOnly(id){for(const s of['menu','levels','garage'])$(s).hidden=s!==id;}
function goMenu(){mode='menu';$('hud').hidden=true;$('modal').hidden=true;showOnly('menu');refreshMenu();
  if(!lv){loadLevel(Math.min(save.last||1,maxOpen()));}}
function refreshMenu(){const n=Math.min(save.last||1,maxOpen());const nxt=save.stars[n]>0&&n<TOTAL&&n+1<=maxOpen()?n+1:n;
  $('bPlay').dataset.n=nxt;$('bPlaySub').textContent='уровень '+nxt;$('bLevelsSub').textContent=doneCount()+' / '+TOTAL;
  $('bGarageSub').textContent=curCar().brand+' '+curCar().model;$('bSound').textContent='Звук: '+(save.sound?'вкл':'выкл');
  $('mStats').innerHTML=`<span>Звёзд <b>${starSum()}</b> / ${TOTAL*3}</span><span>Машин <b>${CARS.filter(carUnlocked).length}</b> / ${CARS.length}</span>`;}
function openLevels(){showOnly('levels');const g=$('lgrid');g.innerHTML='';const mo=maxOpen();
  $('lvSub').innerHTML=`Пройдено ${doneCount()} / ${TOTAL}<br>★ ${starSum()} / ${TOTAL*3}`;
  $('legend').innerHTML=Object.values(TYPES).map(t=>`<span><i style="background:${t.color}"></i>${t.name}</span>`).join('');
  const frag=document.createDocumentFragment();
  for(let i=1;i<=TOTAL;i++){const b=document.createElement('button');const t=TYPES[levelType(i)];const s=save.stars[i]||0;const lock=i>mo;
    b.className='lt'+(lock?' lock':'')+(s?' done':'')+(i===mo&&!s?' cur':'');b.style.setProperty('--tc',t.color);
    b.innerHTML=`<span class="n">${i}</span><span class="k">${t.short}</span><span class="s">${lock?'🔒':[1,2,3].map(k=>`<span class="${k<=s?'on':''}">★</span>`).join('')}</span>`;
    b.setAttribute('aria-label','Уровень '+i+(lock?', закрыт':''));
    if(!lock)b.onclick=()=>{Snd.init();Snd.click();startLevel(i);};frag.appendChild(b);}
  g.appendChild(frag);const cur=g.querySelector('.cur');if(cur)setTimeout(()=>cur.scrollIntoView({block:'center'}),30);}
function carPreview(c){const k=document.createElement('canvas');k.width=440;k.height=220;const g=k.getContext('2d');
  g.fillStyle='#2b2e33';g.fillRect(0,0,440,220);g.strokeStyle='rgba(244,242,235,.6)';g.lineWidth=3;g.beginPath();g.moveTo(0,40);g.lineTo(440,40);g.moveTo(0,180);g.lineTo(440,180);g.stroke();
  const s=Math.min(330/c.L,120/c.W);g.translate(220,110);g.scale(s,s);drawCar(g,c,{a:0,steer:.25,lights:true});return k;}
function openGarage(){showOnly('garage');const g=$('cgrid');g.innerHTML='';const dc=doneCount();
  $('gSub').textContent=`Открыто ${CARS.filter(carUnlocked).length} из ${CARS.length}`;
  const mx={accel:400,maxV:360,steer:.72};
  for(const c of CARS){const ok=carUnlocked(c),sel=save.car===c.id;const d=document.createElement('div');d.className='cc'+(sel?' sel':'')+(ok?'':' lock');
    d.appendChild(carPreview(c));
    const info=document.createElement('div');info.innerHTML=`<div class="nm"><small>${c.brand}</small><b>${c.model}</b></div>`;d.appendChild(info);
    const bars=document.createElement('div');bars.className='bars';
    const row=(n,v)=>`<span>${n}</span><div class="bar"><i style="width:${Math.round(clamp(v,0,1)*100)}%"></i></div>`;
    bars.innerHTML=row('Разгон',c.accel/mx.accel)+row('Скорость',c.maxV/mx.maxV)+row('Поворот',c.steer/mx.steer)+row('Длина',(c.L-60)/70);d.appendChild(bars);
    const b=document.createElement('button');b.className='act';
    b.textContent=sel?'Выбрана':ok?'Выбрать':`Откроется после ${c.unlock} пройденных уровней (${dc}/${c.unlock})`;
    if(ok&&!sel)b.onclick=()=>{Snd.init();Snd.click();save.car=c.id;persist();lvKey='';openGarage();};
    d.appendChild(b);g.appendChild(d);}
}
function modal(html){$('mcard').innerHTML=html;$('modal').hidden=false;}
function showCrash(){const n=lv.n;const tr=save.tries[n]||1;
  const lines=['Вы задели препятствие.','Бум! Машину придётся чинить.','Нужно аккуратнее — пробуйте ещё.','Касание = авария. Попробуйте медленнее.'];
  modal(`<h3 class="bad">АВАРИЯ!</h3><p>${lines[tr%lines.length]} Уровень начинается заново.</p>
   <div class="kv"><span>Уровень</span><b>${n}</b><span>Попытка</span><b>${tr}</b></div>
   <div class="mrow"><button class="btn primary" id="mRetry">Заново <small>R</small></button><button class="btn" id="mMenu">Меню</button></div>`);
  $('mRetry').onclick=()=>{Snd.click();retry();};$('mMenu').onclick=()=>{Snd.click();goMenu();};
  setTimeout(()=>{const b=$('mRetry');if(b)b.focus();},50);}
function showWin(st,prevBest,newCars){const n=lv.n;
  modal(`<h3 class="good">ПРИПАРКОВАНО!</h3>
   <div class="stars">${[1,2,3].map(k=>`<span class="${k<=st?'on':''}" style="animation-delay:${k*.15}s">★</span>`).join('')}</div>
   <div class="kv"><span>Время</span><b>${fmtTime(tPlay)}</b><span>На 3 звезды</span><b>до ${fmtTime(lv.par)}</b><span>Лучшее</span><b>${fmtTime(Math.min(prevBest||1e9,tPlay))}</b></div>
   ${newCars.map(c=>`<div class="unlock">Новая машина в гараже: ${c.brand} ${c.model}</div>`).join('')}
   <div class="mrow">${n<TOTAL?'<button class="btn primary" id="mNext">Дальше <small>Enter</small></button>':''}<button class="btn" id="mRetry">Ещё раз</button><button class="btn" id="mLv">Уровни</button></div>
   ${n===TOTAL?'<p>Вы прошли все 120 уровней. Настоящий мастер парковки!</p>':''}`);
  if($('mNext'))$('mNext').onclick=()=>{Snd.click();startLevel(n+1);};
  $('mRetry').onclick=()=>{Snd.click();retry();};$('mLv').onclick=()=>{Snd.click();$('hud').hidden=true;$('modal').hidden=true;mode='menu';openLevels();};
  setTimeout(()=>{const b=$('mNext')||$('mRetry');if(b)b.focus();},50);}
function showPause(){if(mode!=='play')return;mode='pause';
  modal(`<h3>ПАУЗА</h3><p>Уровень ${lv.n} · ${lv.name}</p><div class="mrow"><button class="btn primary" id="mGo">Продолжить</button><button class="btn" id="mRetry">Заново</button><button class="btn" id="mMenu">Меню</button></div>`);
  $('mGo').onclick=()=>{$('modal').hidden=true;mode='play';};$('mRetry').onclick=()=>{retry();};$('mMenu').onclick=()=>goMenu();}
function retry(){$('modal').hidden=true;resetRun();mode='play';introT=1.6;}

/* ================= input ================= */
const KM={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'hand'};
window.addEventListener('keydown',e=>{Snd.init();const k=KM[e.code];
  if(k&&mode==='play'){input[k]=1;e.preventDefault();return;}
  if(e.code==='KeyR'&&(mode==='play'||mode==='crash'||mode==='pause'||mode==='win')){e.preventDefault();retry();return;}
  if((e.code==='Enter'||e.code==='Space')&&mode==='crash'&&!$('modal').hidden){e.preventDefault();retry();return;}
  if(e.code==='Enter'&&mode==='win'&&$('mNext')){e.preventDefault();$('mNext').click();return;}
  if(e.code==='Escape'){if(mode==='play')showPause();else if(mode==='pause'){$('modal').hidden=true;mode='play';}}
  if(e.code==='KeyM'&&mode==='play')mapView=!mapView;
});
window.addEventListener('keyup',e=>{const k=KM[e.code];if(k)input[k]=0;});
window.addEventListener('blur',()=>{for(const k in input)input[k]=0;});
document.querySelectorAll('.tb').forEach(b=>{const k=b.dataset.k;const ids=new Set();
  const on=e=>{e.preventDefault();Snd.init();ids.add(e.pointerId);try{b.setPointerCapture(e.pointerId);}catch(_){}input[k]=1;b.classList.add('on');};
  const off=e=>{ids.delete(e.pointerId);if(!ids.size){input[k]=0;b.classList.remove('on');}};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());});
const coarse=window.matchMedia&&window.matchMedia('(pointer:coarse)').matches;
function setTouch(t){$('touch').hidden=!t;$('keys').hidden=t;document.body.classList.toggle('touch',t);}
setTouch(coarse||('ontouchstart' in window&&navigator.maxTouchPoints>0));
window.addEventListener('touchstart',()=>setTouch(true),{once:true,passive:true});

$('bPlay').onclick=()=>{Snd.init();Snd.click();startLevel(+$('bPlay').dataset.n||1);};
$('bLevels').onclick=()=>{Snd.init();Snd.click();openLevels();};
$('bGarage').onclick=()=>{Snd.init();Snd.click();openGarage();};
$('bSound').onclick=()=>{Snd.init();save.sound=!save.sound;Snd.setOn(save.sound);persist();refreshMenu();};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{Snd.click();goMenu();});
$('bPause').onclick=()=>{Snd.click();showPause();};
$('bRestart').onclick=()=>{Snd.click();retry();};
$('bMap').onclick=()=>{mapView=!mapView;};

/* ================= loop ================= */
let last=performance.now();
function frame(t){const dt=Math.min(.033,(t-last)/1000);last=t;
  if(vw!==cv.clientWidth||vh!==cv.clientHeight)resize();
  if(lv){update(dt);render(dt);}
  requestAnimationFrame(frame);}
function boot(){resize();
  const cs=getComputedStyle(document.documentElement);void cs;
  goMenu();requestAnimationFrame(frame);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{});}
window.__PM={buildLevel,validate,prep,hits,distPt,CARS,CAR,TOTAL,levelType,get lv(){return lv;},get P(){return P;},get mode(){return mode;},input,startLevel,save:()=>save,collide};
const H=window.claude&&window.claude.hot;
if(H&&H.snapshot)try{H.snapshot(()=>({last:save.last}));}catch(e){}
if(H&&H.ready)H.ready(boot);else boot();
})();
