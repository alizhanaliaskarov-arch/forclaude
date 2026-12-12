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

const CAN_FILTER=(()=>{try{const c=document.createElement('canvas').getContext('2d');return typeof c.filter==='string'&&c.filter==='none';}catch(e){return false;}})();
const SUN=[-.55,-.83]; // light comes from the upper-left of the world
const SHADOWS={};
function cleanCopy(cv){const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const g=c.getContext('2d');if(!g)return cv;g.drawImage(cv,0,0);cv.width=cv.height=0;return c;}
function shadowSprite(L,W,b){const k=L+'|'+W+'|'+b.rf+'|'+b.rr;if(SHADOWS[k])return SHADOWS[k];
  const P=14,S=4,c=document.createElement('canvas');c.width=Math.ceil((L+2*P)*S);c.height=Math.ceil((W+2*P)*S);const g=c.getContext('2d');g.scale(S,S);g.translate(P+L/2,P+W/2);
  const r=[b.rr*W,b.rf*W,b.rf*W,b.rr*W];
  if(CAN_FILTER){g.filter=`blur(${3.4*S}px)`;g.fillStyle='rgba(0,0,0,.5)';rr(g,-L/2,-W/2,L+1,W+1,r);g.fill();}
  else{for(let i=0;i<5;i++){g.fillStyle='rgba(0,0,0,.1)';rr(g,-L/2-i*1.4,-W/2-i*1.4,L+i*2.8,W+i*2.8,W*.3+i*1.4);g.fill();}}
  return SHADOWS[k]={c:cleanCopy(c),P};}
function carShadow(g,L,W,b,st){
  const a=st.a||0,ca=Math.cos(a),sa=Math.sin(a);
  const wx=7,wy=9,ox=wx*ca+wy*sa,oy=-wx*sa+wy*ca;
  const sp=shadowSprite(L,W,b);
  g.drawImage(sp.c,-L/2-sp.P+ox*.6,-W/2-sp.P+oy*.6,L+2*sp.P,W+2*sp.P);
  g.fillStyle='rgba(0,0,0,.32)';rr(g,-L/2+1.5,-W/2+1.5,L-3,W-3,[b.rr*W,b.rf*W,b.rf*W,b.rr*W]);g.fill();}
function drawCar(g,s,st){
  st=st||{};
  const L=s.L,W=s.W,hl=L/2,hw=W/2,b=BODY[s.type]||BODY.sedan,col=s.color;
  const a=st.a||0,sy_=-SUN[0]*Math.sin(a)+SUN[1]*Math.cos(a),sx_=SUN[0]*Math.cos(a)+SUN[1]*Math.sin(a); // sun in car space
  if(!st.noShadow)carShadow(g,L,W,b,st);
  // tyres
  const wb=s.wb||L*.6,tl=Math.min(17,L*.17),tw=Math.max(6,W*.2),wy=hw-tw*.5+1.6;
  const tyre=(x,y,rot)=>{g.save();g.translate(x,y);if(rot)g.rotate(rot);rr(g,-tl/2,-tw/2,tl,tw,2.4);g.fillStyle='#0b0c0e';g.fill();
    g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=.8;g.beginPath();for(let i=-tl/2+2;i<tl/2-1;i+=2.6){g.moveTo(i,-tw/2+.6);g.lineTo(i,tw/2-.6);}g.stroke();g.restore();};
  for(const sy of[-1,1]){tyre(-wb/2,sy*wy,0);tyre(wb/2,sy*wy,st.steer||0);}
  // body with roll / pitch offsets for the upper parts
  const roll=clamp(st.roll||0,-1,1)*1.8,pitch=clamp(st.pitch||0,-1,1)*1.4;
  const rf=b.rf*W,rb=b.rr*W,R=[rb,rf,rf,rb];
  const hp=clamp(.5+.3*sy_,.2,.8);
  const gr=g.createLinearGradient(0,-hw,0,hw);
  gr.addColorStop(0,shade(col,-52));gr.addColorStop(.1,shade(col,-18));gr.addColorStop(Math.max(.12,hp-.22),shade(col,2));
  gr.addColorStop(hp,shade(col,24));gr.addColorStop(Math.min(.88,hp+.22),shade(col,0));gr.addColorStop(.9,shade(col,-18));gr.addColorStop(1,shade(col,-52));
  rr(g,-hl,-hw,L,W,R);g.fillStyle=gr;g.fill();
  g.save();rr(g,-hl,-hw,L,W,R);g.clip();
  // longitudinal light: brighter toward the sun end
  const lg=g.createLinearGradient(-hl,0,hl,0);const se=sx_>0?1:0;
  lg.addColorStop(se?0:1,'rgba(0,0,0,.14)');lg.addColorStop(.5,'rgba(0,0,0,0)');lg.addColorStop(se?1:0,'rgba(255,255,255,.08)');g.fillStyle=lg;g.fillRect(-hl,-hw,L,W);
  // bumpers & sill shading
  g.fillStyle='rgba(0,0,0,.28)';g.fillRect(hl-3,-hw,3,W);g.fillRect(-hl,-hw,2.6,W);
  g.fillStyle='rgba(0,0,0,.16)';g.fillRect(-hl,-hw,L,1.4);g.fillRect(-hl,hw-1.4,L,1.4);
  if(s.police){g.fillStyle='#f2f2f2';g.fillRect(b.cab[0]*L+3,-hw,(b.cab[1]-b.cab[0])*L-6,W);}
  if(s.stripe){g.fillStyle=s.stripe;g.globalAlpha=.92;g.fillRect(-hl,-W*.13,L,W*.085);g.fillRect(-hl,W*.045,L,W*.085);g.globalAlpha=1;}
  // hood creases & door seams
  g.strokeStyle='rgba(0,0,0,.16)';g.lineWidth=.7;
  g.beginPath();g.moveTo(b.cab[1]*L+4,-W*.2);g.quadraticCurveTo(hl*.75,-W*.24,hl-5,-W*.18);g.moveTo(b.cab[1]*L+4,W*.2);g.quadraticCurveTo(hl*.75,W*.24,hl-5,W*.18);g.stroke();
  const doors=b.bed?[b.cab[0]*L+2,(b.roof[0]+b.roof[1])/2*L,b.cab[1]*L-2]:s.type==='van'?[b.cab[1]*L-14,b.cab[1]*L-2]:[b.cab[0]*L+2,(b.roof[0]+b.roof[1])/2*L,b.cab[1]*L-2];
  g.strokeStyle='rgba(0,0,0,.3)';g.beginPath();for(const x of doors)for(const sy of[-1,1]){g.moveTo(x,sy*hw);g.lineTo(x,sy*(hw-W*.08));}g.stroke();
  g.fillStyle='rgba(255,255,255,.35)';for(const x of doors.slice(0,-1))for(const sy of[-1,1])g.fillRect(x+4,sy*(hw-.9)-.5,3.2,1);
  // specular streak on the sunny flank
  g.fillStyle='rgba(255,255,255,.16)';g.fillRect(-hl+5,(sy_<0?-1:1)*(hw-W*.16)-.8,L-12,1.6);
  g.restore();
  g.lineWidth=.8;g.strokeStyle=shade(col,-62);rr(g,-hl,-hw,L,W,R);g.stroke();
  // grille + plates
  g.fillStyle='#111316';rr(g,hl-2.6,-W*.2,2,W*.4,1);g.fill();
  g.fillStyle='#e9e9e4';g.fillRect(hl-1.4,-3.6,1.2,7.2);g.fillRect(-hl+.2,-3.6,1.2,7.2);
  // pickup bed
  if(b.bed){const x0=b.bed[0]*L,x1=b.bed[1]*L,bw=W*.8;
    const bg=g.createLinearGradient(x0,0,x1,0);bg.addColorStop(0,'#17191c');bg.addColorStop(1,'#2a2d31');
    rr(g,x0,-bw/2,x1-x0,bw,2);g.fillStyle=bg;g.fill();g.strokeStyle=shade(col,-30);g.lineWidth=1.4;g.stroke();
    g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=1;g.beginPath();for(let y=-bw/2+4;y<bw/2-2;y+=4.5){g.moveTo(x0+2,y);g.lineTo(x1-2,y);}g.stroke();}
  g.save();g.translate(pitch,roll);
  // greenhouse
  const gx0=b.cab[0]*L,gx1=b.cab[1]*L,gW=W*.84,rx0=b.roof[0]*L,rx1=b.roof[1]*L,rW=W*.72;
  rr(g,gx0,-gW/2,gx1-gx0,gW,W*.2);g.fillStyle='#0b1118';g.fill();
  const glass=(x0,x1,flip)=>{const q=g.createLinearGradient(x0,-gW/2,x1,gW/2);
    q.addColorStop(0,flip?'#0e161f':'#3e5468');q.addColorStop(.45,'#1a2633');q.addColorStop(1,flip?'#33485c':'#0c131a');g.fillStyle=q;};
  g.save();rr(g,gx0,-gW/2,gx1-gx0,gW,W*.2);g.clip();
  glass(rx1,gx1,false);g.fillRect(rx1-2,-gW/2,gx1-rx1+2,gW);   // windscreen
  glass(gx0,rx0,true);g.fillRect(gx0,-gW/2,rx0-gx0+2,gW);      // rear window
  g.fillStyle='rgba(30,44,58,.95)';g.fillRect(rx0,-gW/2,rx1-rx0,gW); // side glass
  // sky reflection sweep
  g.fillStyle='rgba(220,235,255,.13)';g.beginPath();g.moveTo(rx1+2,-gW/2);g.lineTo(rx1+8,-gW/2);g.lineTo(gx1-1,gW/2);g.lineTo(gx1-6,gW/2);g.closePath();g.fill();
  g.fillStyle='rgba(220,235,255,.08)';g.fillRect(gx0+1,-gW/2,2.2,gW);
  // wiper blades
  g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=.8;g.beginPath();g.moveTo(gx1-2.5,-gW*.38);g.lineTo(gx1-4.5,-gW*.02);g.moveTo(gx1-2.5,gW*.08);g.lineTo(gx1-4.5,gW*.44);g.stroke();
  g.restore();
  // pillars
  g.fillStyle=s.police?'#f2f2f2':shade(col,-22);
  g.fillRect((rx0+rx1)/2-1.4,-gW/2,2.8,gW);
  for(const sy of[-1,1]){g.beginPath();g.moveTo(rx1,sy*rW/2);g.lineTo(gx1-1,sy*gW/2);g.lineTo(gx1-4,sy*gW/2);g.lineTo(rx1-1,sy*rW/2);g.fill();
    g.beginPath();g.moveTo(rx0,sy*rW/2);g.lineTo(gx0+1,sy*gW/2);g.lineTo(gx0+4,sy*gW/2);g.lineTo(rx0+1,sy*rW/2);g.fill();}
  // roof
  const rc=s.roofColor||col;
  if(b.glassRoof){const q=g.createLinearGradient(rx0,-rW/2,rx1,rW/2);q.addColorStop(0,'#101820');q.addColorStop(.5,'#3a5066');q.addColorStop(1,'#0f161e');g.fillStyle=q;}
  else{const q=g.createLinearGradient(0,-rW/2,0,rW/2);q.addColorStop(0,shade(rc,-16));q.addColorStop(clamp(.5+.3*sy_,.25,.75),shade(rc,26));q.addColorStop(1,shade(rc,-18));g.fillStyle=q;}
  rr(g,rx0,-rW/2,rx1-rx0,rW,W*.16);g.fill();g.strokeStyle='rgba(0,0,0,.3)';g.lineWidth=.7;g.stroke();
  if(b.ribs){g.strokeStyle='rgba(0,0,0,.12)';g.beginPath();for(let x=rx0+8;x<rx1-4;x+=9){g.moveTo(x,-rW/2+2);g.lineTo(x,rW/2-2);}g.stroke();}
  if(s.type==='suv'||s.type==='wagon'){g.fillStyle='#1c1e22';g.fillRect(rx0+3,-rW/2+1.6,rx1-rx0-6,1.6);g.fillRect(rx0+3,rW/2-3.2,rx1-rx0-6,1.6);}
  if(s.type==='sedan'&&!s.taxi&&!s.police||s.type==='limo'){rr(g,(rx0+rx1)/2-7,-rW*.28,14,rW*.56,2);g.fillStyle='rgba(12,18,26,.85)';g.fill();}
  if(b.glassRoof){g.fillStyle='rgba(220,235,255,.12)';g.fillRect(rx0+3,-rW/2+2,(rx1-rx0)*.5,2);}
  // roof sheen
  g.fillStyle='rgba(255,255,255,.12)';g.beginPath();g.ellipse((rx0+rx1)/2+sx_*3,sy_*rW*.2,(rx1-rx0)*.36,rW*.13,0,0,TAU);g.fill();
  if(s.taxi){const cx=(rx0+rx1)/2;rr(g,cx-4.5,-8,9,16,2);g.fillStyle='#ffe36b';g.fill();g.strokeStyle='#222';g.lineWidth=.8;g.stroke();
    g.fillStyle='#111';g.font='bold 5px sans-serif';g.textAlign='center';g.textBaseline='middle';g.save();g.translate(cx,0);g.rotate(PI/2);g.fillText('TAXI',0,.3);g.restore();}
  if(s.police){const cx=(rx0+rx1)/2,on=st.t!==undefined?Math.floor(st.t*6)%2:0;
    rr(g,cx-3.5,-rW*.46,7,rW*.92,1.5);g.fillStyle='#222';g.fill();
    if(st.t!==undefined){g.save();g.shadowBlur=12;g.shadowColor=on?'#ff2d2d':'#2a6bff';}
    g.fillStyle=on?'#ff2d2d':'#7a1a1a';g.fillRect(cx-2.6,-rW*.43,5.2,rW*.41);
    g.fillStyle=on?'#1d3a8a':'#3d8bff';g.fillRect(cx-2.6,rW*.02,5.2,rW*.41);if(st.t!==undefined)g.restore();}
  g.restore();
  if(s.taxi)for(const sy of[-1,1])for(let i=0;i<10;i++){g.fillStyle=i%2?'#111':'#fff';g.fillRect(gx0+2+i*((gx1-gx0-4)/10),sy*(hw-2.2)-1,(gx1-gx0-4)/10,2);}
  if(b.vents){g.fillStyle='rgba(0,0,0,.6)';for(let i=0;i<4;i++){rr(g,-hl+8+i*5,-W*.25,2.6,W*.5,1);g.fill();}}
  // mirrors
  for(const sy of[-1,1]){rr(g,gx1-5.5,sy*(hw+1.4)-1.7,4.4,3.4,1.2);g.fillStyle=s.police?'#15181d':shade(col,-14);g.fill();g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=.5;g.stroke();}
  // headlights: housing + LED strip
  for(const sy of[-1,1]){const y=sy*(hw-7.2);
    rr(g,hl-7.4,y-4.4,6.4,8.8,2.4);g.fillStyle='#1a1c20';g.fill();
    rr(g,hl-6.6,y-3.6,5,7.2,2);g.fillStyle=st.lights?'#fffdf0':'#dfe4ea';g.fill();
    g.fillStyle=st.lights?'#ffffff':'#f6f3e4';g.fillRect(hl-2.6,y-3.4,1,6.8);
    if(st.lights){g.save();g.globalCompositeOperation='lighter';const q=g.createRadialGradient(hl,y,0,hl,y,10);q.addColorStop(0,'rgba(255,250,220,.6)');q.addColorStop(1,'rgba(255,250,220,0)');g.fillStyle=q;g.beginPath();g.arc(hl,y,10,0,TAU);g.fill();g.restore();}}
  // tail lights
  const bar=s.type==='ev'||s.type==='super';
  if(bar){g.fillStyle=st.brake?'#ff3434':'#7d0f17';g.fillRect(-hl+.6,-hw+5,1.6,W-10);}
  for(const sy of[-1,1]){const y=sy*(hw-6.4);rr(g,-hl+.4,y-4.8,3.6,9.6,1.3);
    if(st.brake){g.save();g.shadowColor='rgba(255,30,30,.95)';g.shadowBlur=16;g.fillStyle='#ff3434';g.fill();g.restore();}else{g.fillStyle='#8a1018';g.fill();g.fillStyle='rgba(255,140,140,.35)';g.fillRect(-hl+1.2,y-3.6,1,7.2);}
    if(st.reverse){g.save();g.shadowColor='#fff';g.shadowBlur=10;g.fillStyle='#fff';g.fillRect(-hl+.6,sy*(hw-12.5)-1.7,2.4,3.4);g.restore();}}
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
  lv.stalls=stalls.map(s=>({x:s.x,y:s.y,a:s.a,l:sl,w:sw,stop:true}));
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
  lv.stalls=stalls.map(s=>({x:s.x,y:s.y,a:s.a,l:sl,w:sw}));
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
let SPX=1; // pixels per world unit of the canvas currently being drawn
function softShadow(g,blur,fn){g.save();if(CAN_FILTER)g.filter=`blur(${Math.max(.5,blur*SPX).toFixed(1)}px)`;fn();g.restore();}
function tree(g,x,y,r,rng){
  softShadow(g,4,()=>{g.fillStyle='rgba(0,0,0,.34)';g.beginPath();g.arc(x+r*.45,y+r*.55,r*.95,0,TAU);g.fill();});
  const lobes=7;for(let i=0;i<lobes;i++){const a=i/lobes*TAU+rng(),d=r*(.38+rng()*.15),rx=x+Math.cos(a)*d,ry=y+Math.sin(a)*d,rr_=r*(.5+rng()*.15);
    const gr=g.createRadialGradient(rx-rr_*.35,ry-rr_*.35,1,rx,ry,rr_);gr.addColorStop(0,'#7fb253');gr.addColorStop(.7,'#3f7230');gr.addColorStop(1,'#2a5222');g.fillStyle=gr;g.beginPath();g.arc(rx,ry,rr_,0,TAU);g.fill();}
  const gr=g.createRadialGradient(x-r*.3,y-r*.3,1,x,y,r*.7);gr.addColorStop(0,'#94c463');gr.addColorStop(1,'#3d6d2e');g.fillStyle=gr;g.beginPath();g.arc(x,y,r*.55,0,TAU);g.fill();
  g.fillStyle='rgba(255,255,220,.10)';for(let i=0;i<5;i++){g.beginPath();g.arc(x-r*.3+rng()*r*.4,y-r*.3+rng()*r*.4,r*.12,0,TAU);g.fill();}}
function lamp(g,x,y,a){
  softShadow(g,1.2,()=>{g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=3;g.beginPath();g.moveTo(x,y);g.lineTo(x+26,y+34);g.stroke();});
  g.fillStyle='#55595f';g.beginPath();g.arc(x,y,4.5,0,TAU);g.fill();
  g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#3d4046';g.fillRect(0,-1.5,16,3);rr(g,13,-5,12,10,3);g.fillStyle='#2c2f34';g.fill();g.fillStyle='#fdf6d0';g.fillRect(15,-3,8,6);g.restore();}
function bevelBox(g,x,y,w,h,base,light,dark){g.fillStyle=base;g.fillRect(x,y,w,h);
  const t=Math.min(3,Math.min(w,h)*.25);g.fillStyle=light;g.fillRect(x,y,w,t);g.fillRect(x,y,t,h);g.fillStyle=dark;g.fillRect(x,y+h-t,w,t);g.fillRect(x+w-t,y,t,h);}

function drawObstacle(g,o){
  g.save();g.translate(o.x,o.y);
  if(o.shape==='box'){g.rotate(o.a);const w=o.hw*2,h=o.hh*2;
    if(o.kind==='car'){drawCar(g,o.spec,{a:o.a,px:SPX});g.restore();return;}
    const ox=5*Math.cos(o.a)+6*Math.sin(o.a),oy=-5*Math.sin(o.a)+6*Math.cos(o.a);
    const sh=o.kind==='curb'?.45:o.kind==='gwall'?0:1;
    if(sh)softShadow(g,2.5,()=>{g.fillStyle=`rgba(0,0,0,${.32*sh})`;g.fillRect(-o.hw+ox*sh,-o.hh+oy*sh,w,h);});
    if(o.kind==='curb'){bevelBox(g,-o.hw,-o.hh,w,h,'#c6c2b8','#dedad1','#9e9a91');
      g.strokeStyle='rgba(0,0,0,.08)';g.lineWidth=1;g.beginPath();if(w>h){for(let x=-o.hw;x<o.hw;x+=60){g.moveTo(x,-o.hh);g.lineTo(x,o.hh);}}else{for(let y=-o.hh;y<o.hh;y+=60){g.moveTo(-o.hw,y);g.lineTo(o.hw,y);}}g.stroke();}
    else if(o.kind==='gwall'){g.fillStyle='#2e3035';g.fillRect(-o.hw,-o.hh,w,h);
      g.save();g.beginPath();g.rect(-o.hw,-o.hh,w,h);g.clip();g.fillStyle='#e8c53a';const L=Math.max(w,h);g.globalAlpha=.32;
      for(let i=-L;i<L;i+=18){g.beginPath();if(w>h){g.moveTo(i,-o.hh);g.lineTo(i+9,-o.hh);g.lineTo(i+9+h,o.hh);g.lineTo(i+h,o.hh);}else{g.moveTo(-o.hw,i);g.lineTo(-o.hw,i+9);g.lineTo(o.hw,i+9+w);g.lineTo(o.hw,i+w);}g.closePath();g.fill();}
      g.restore();}
    else if(o.kind==='barrier'){const q=w>=h?g.createLinearGradient(0,-o.hh,0,o.hh):g.createLinearGradient(-o.hw,0,o.hw,0);
      q.addColorStop(0,'#ffffff');q.addColorStop(.5,'#ece9e2');q.addColorStop(1,'#bdb9b1');g.fillStyle=q;g.fillRect(-o.hw,-o.hh,w,h);
      g.fillStyle='#d23a2c';if(w>=h){for(let x=-o.hw;x<o.hw;x+=32)g.fillRect(x,-o.hh,Math.min(16,o.hw-x),h);}else{for(let y=-o.hh;y<o.hh;y+=32)g.fillRect(-o.hw,y,w,Math.min(16,o.hh-y));}
      g.fillStyle='rgba(255,255,255,.35)';if(w>=h)g.fillRect(-o.hw,-o.hh,w,Math.min(3,h*.25));else g.fillRect(-o.hw,-o.hh,Math.min(3,w*.25),h);
      g.fillStyle='rgba(0,0,0,.18)';if(w>=h)g.fillRect(-o.hw,o.hh-Math.min(3,h*.25),w,Math.min(3,h*.25));else g.fillRect(o.hw-Math.min(3,w*.25),-o.hh,Math.min(3,w*.25),h);
      g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=.8;g.strokeRect(-o.hw,-o.hh,w,h);}
    else if(o.kind==='pillar'){bevelBox(g,-o.hw,-o.hh,w,h,'#8f9296','#b2b5b9','#6a6d71');g.save();g.beginPath();g.rect(-o.hw,-o.hh,w,h);g.rect(-o.hw+4,-o.hh+4,w-8,h-8);g.clip('evenodd');
      for(let i=-w;i<w*2;i+=7){g.fillStyle=(i/7|0)%2?'#e8c53a':'#151515';g.beginPath();g.moveTo(-o.hw+i,-o.hh);g.lineTo(-o.hw+i+3.5,-o.hh);g.lineTo(-o.hw+i+3.5-h,o.hh);g.lineTo(-o.hw+i-h,o.hh);g.fill();}g.restore();}
  }else{
    softShadow(g,1.5,()=>{g.fillStyle='rgba(0,0,0,.38)';g.beginPath();g.arc(o.r*.45,o.r*.6,o.r*1.05,0,TAU);g.fill();});
    if(o.kind==='cone'){g.fillStyle='#2a2a2a';g.fillRect(-o.r*1.1,-o.r*1.1,o.r*2.2,o.r*2.2);
      const q=g.createRadialGradient(-o.r*.3,-o.r*.3,0,0,0,o.r);q.addColorStop(0,'#ffa064');q.addColorStop(1,'#e2520e');g.fillStyle=q;g.beginPath();g.arc(0,0,o.r,0,TAU);g.fill();
      g.strokeStyle='#f4f4f4';g.lineWidth=o.r*.28;g.beginPath();g.arc(0,0,o.r*.58,0,TAU);g.stroke();g.fillStyle='#ffcaa3';g.beginPath();g.arc(-o.r*.12,-o.r*.12,o.r*.2,0,TAU);g.fill();}
    else if(o.kind==='barrel'){const q=g.createRadialGradient(-o.r*.35,-o.r*.35,0,0,0,o.r);q.addColorStop(0,'#5a93ee');q.addColorStop(1,'#1f4f9e');g.fillStyle=q;g.beginPath();g.arc(0,0,o.r,0,TAU);g.fill();
      g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=1.5;for(const k of[.78,.45]){g.beginPath();g.arc(0,0,o.r*k,0,TAU);g.stroke();}g.fillStyle='#222';g.beginPath();g.arc(o.r*.35,0,o.r*.12,0,TAU);g.fill();}
  }
  g.restore();}

function drawArrow(g,m){g.save();g.translate(m.x,m.y);g.rotate(m.a);const s=m.s;g.fillStyle=m.c;g.globalAlpha=.78;
  g.beginPath();g.moveTo(s,0);g.lineTo(s*.1,-s*.55);g.lineTo(s*.1,-s*.22);g.lineTo(-s,-s*.22);g.lineTo(-s,s*.22);g.lineTo(s*.1,s*.22);g.lineTo(s*.1,s*.55);g.closePath();g.fill();g.restore();}
function blot(g,x,y,r,c){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}

const IS_MOB=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)||!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));
// iOS Safari keeps canvas memory until a canvas is shrunk, and caps the total: release old level canvases explicitly
function freeLevelCanvases(l){if(!l)return;for(const k of['static','ground'])if(l[k]&&l[k].width){l[k].width=l[k].height=0;}}
function buildStatic(lv,opt){opt=opt||{};
  const T=textures();const pad=lv.pad=170;const tw=lv.W+pad*2,th=lv.H+pad*2;
  const MAXD=IS_MOB?2048:4090,MAXP=IS_MOB?3.5e6:12e6;const sc=opt.ground?Math.min(IS_MOB?1.6:3,MAXD/tw,MAXD/th):Math.min(opt.maxSc||3.2,Math.sqrt(MAXP/(tw*th)),MAXD/tw,MAXD/th);SPX=sc;const GR=!!opt.ground;
  const cv=document.createElement('canvas');cv.width=Math.ceil(tw*sc);cv.height=Math.ceil(th*sc);
  const g=cv.getContext('2d');g.setTransform(sc,0,0,sc,pad*sc,pad*sc);
  const rng=mulberry32(lv.n*31+5);
  const pat=c=>g.createPattern(c,'repeat');
  const W=lv.W,H=lv.H,garage=lv.theme==='garage',street=lv.theme==='street';
  // ---- surroundings
  if(garage){g.fillStyle=pat(T.dark);g.fillRect(-pad,-pad,tw,th);}
  else if(street){g.fillStyle=pat(T.walk);g.fillRect(-pad,-pad,tw,th);
    if(!GR)for(const top of[true,false]){let x=-pad;while(x<W+pad){const w=130+rng()*170,h=pad-60,y0=top?-pad:H+60;
      const base=['#5d5f63','#6c6a66','#4f5257','#77746e','#5a5e66','#6e6258'][rng()*6|0];
      softShadow(g,3,()=>{g.fillStyle='rgba(0,0,0,.45)';g.fillRect(x+8,y0+(top?14:12),w-6,h);});
      g.fillStyle=base;g.fillRect(x,y0,w-6,h);
      g.fillStyle='rgba(0,0,0,.06)';for(let i=0;i<120;i++)g.fillRect(x+rng()*(w-8),y0+rng()*h,1.2,1.2);
      g.strokeStyle=shade(base,22);g.lineWidth=4;g.strokeRect(x+2,y0+2,w-10,h-4);
      g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=1;g.strokeRect(x+4.5,y0+4.5,w-15,h-9);
      const k=1+(rng()*3|0);for(let i=0;i<k;i++){const ax=x+14+rng()*(w-60),ay=y0+14+rng()*(h-40);
        softShadow(g,1.2,()=>{g.fillStyle='rgba(0,0,0,.4)';g.fillRect(ax+4,ay+5,26,18);});bevelBox(g,ax,ay,26,18,'#a5a8ac','#c8cbce','#7d8084');
        g.fillStyle='#55585c';g.beginPath();g.arc(ax+13,ay+9,6,0,TAU);g.fill();g.strokeStyle='#8e9195';g.lineWidth=.8;g.beginPath();g.moveTo(ax+7,ay+9);g.lineTo(ax+19,ay+9);g.moveTo(ax+13,ay+3);g.lineTo(ax+13,ay+15);g.stroke();}
      if(rng()<.5){const sx=x+w*.6,sy=y0+h*.3;g.fillStyle='#3b5168';g.fillRect(sx,sy,30,20);g.fillStyle='rgba(255,255,255,.18)';g.fillRect(sx+2,sy+2,12,16);}
      x+=w;}}
  }
  else{g.fillStyle=pat(T.grass);g.fillRect(-pad,-pad,tw,th);
    for(let i=0;i<40;i++)blot(g,-pad+rng()*tw,-pad+rng()*th,30+rng()*60,rng()<.5?'rgba(20,40,10,.18)':'rgba(160,190,90,.12)');
    // sidewalk ring
    g.fillStyle=pat(T.walk);const sw=34;g.fillRect(-40-sw,-40-sw,W+80+2*sw,H+80+2*sw);
    g.fillStyle=pat(T.grass);}
  // ---- ground
  g.fillStyle=pat(garage?T.garage:T.asphalt);g.fillRect(0,0,W,H);
  for(let i=0;i<Math.round(W*H/16000);i++)blot(g,rng()*W,rng()*H,40+rng()*110,rng()<.55?'rgba(0,0,0,.07)':'rgba(255,255,255,.035)');
  if(!garage){ // repair patches & cracks
    for(let i=0;i<2;i++){const x=rng()*(W-80),y=rng()*(H-60),w=40+rng()*70,h=24+rng()*50;g.fillStyle='rgba(20,20,22,.07)';g.fillRect(x,y,w,h);g.strokeStyle='rgba(0,0,0,.08)';g.lineWidth=1;g.strokeRect(x,y,w,h);}
    for(let i=0;i<14;i++){let x=rng()*W,y=rng()*H;g.strokeStyle='rgba(15,15,15,.4)';g.lineWidth=1;g.beginPath();g.moveTo(x,y);for(let k=0;k<6;k++)g.lineTo(x+=rng()*26-13,y+=rng()*26-13);g.stroke();}}
  else{g.strokeStyle='rgba(0,0,0,.14)';g.lineWidth=1.2;for(let x=0;x<W;x+=120){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke();}for(let y=0;y<H;y+=120){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();}}
  // tyre wear along the main driving line
  {const y=lv.start.y;softShadow(g,6,()=>{g.fillStyle='rgba(0,0,0,.10)';for(const o of[-.3,.3])g.fillRect(0,y+o*45-6,W,12);});}
  // oil stains where cars stand
  for(const o of lv.obs)if(o.kind==='car'&&rng()<.7)blot(g,o.x+(rng()-.5)*12,o.y+(rng()-.5)*8,8+rng()*10,'rgba(0,0,0,.25)');
  // manholes / drains
  if(street){for(let x=200+rng()*200;x<W-100;x+=420+rng()*200){const y=H/2+(rng()<.5?-1:1)*(H*.18);
      g.fillStyle='#38393c';g.beginPath();g.arc(x,y,11,0,TAU);g.fill();g.strokeStyle='#5c5d60';g.lineWidth=1.5;g.stroke();
      g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=1;for(let k=-8;k<=8;k+=4){g.beginPath();g.moveTo(x+k,y-Math.sqrt(100-Math.min(99,k*k)));g.lineTo(x+k,y+Math.sqrt(100-Math.min(99,k*k)));g.stroke();}}
    for(let x=140;x<W;x+=380){for(const y of[2,H-14]){g.fillStyle='#202124';g.fillRect(x,y,26,12);g.fillStyle='#3a3b3e';for(let k=2;k<26;k+=4)g.fillRect(x+k,y+2,2,8);}}}
  // ---- markings
  g.lineCap='butt';
  for(const m of lv.marks){if(m.t==='line'){g.strokeStyle=m.c||'rgba(244,242,235,.9)';g.lineWidth=m.w;g.beginPath();g.moveTo(m.x1,m.y1);g.lineTo(m.x2,m.y2);g.stroke();}
    else if(m.t==='arrow')drawArrow(g,m);else if(m.t==='rect'){g.fillStyle=m.c;g.fillRect(m.x,m.y,m.w,m.h);}}
  // worn paint: speckle over everything painted
  g.fillStyle=garage?'rgba(85,88,92,.5)':'rgba(69,72,77,.55)';for(let i=0;i<W*H/260;i++)g.fillRect(rng()*W,rng()*H,1.2,1.2);
  // stall numbers & wheel stops
  if(lv.stalls){let num=1;g.textAlign='center';g.textBaseline='middle';
    for(const s of lv.stalls){const c=Math.cos(s.a),si=Math.sin(s.a);
      g.save();g.translate(s.x-c*(s.l/2-13),s.y-si*(s.l/2-13));g.rotate(Math.cos(s.a+PI/2)<-.01?s.a-PI/2:s.a+PI/2);g.fillStyle=garage?'rgba(232,197,58,.75)':'rgba(244,242,235,.6)';
      g.font=`700 ${Math.round(s.w*.26)}px Manrope,sans-serif`;g.fillText((garage?'B':'')+String(num++),0,0);g.restore();
      if(s.stop){g.save();g.translate(s.x+c*(s.l/2-7),s.y+si*(s.l/2-7));g.rotate(s.a);
        softShadow(g,1,()=>{g.fillStyle='rgba(0,0,0,.4)';g.fillRect(-1,-s.w*.3+1.5,5.5,s.w*.6);});
        bevelBox(g,-2.5,-s.w*.3,5,s.w*.6,garage?'#d6b93a':'#bdb9b0','rgba(255,255,255,.4)','rgba(0,0,0,.25)');g.restore();}}}
  // ---- decorations around
  if(GR){}else if(lv.theme==='lot'||lv.theme==='course'){
    for(let x=60;x<W;x+=260)lamp(g,x,-58,PI/2+.0),lamp(g,x+130,H+58,-PI/2);
    const n=Math.round((W+H)/55);
    for(let i=0;i<n;i++){const side=rng()*4|0;let x,y;const off=95+rng()*65;
      if(side===0){x=rng()*W;y=-off;}else if(side===1){x=rng()*W;y=H+off;}else if(side===2){x=-off;y=rng()*H;}else{x=W+off;y=rng()*H;}
      tree(g,x,y,18+rng()*16,rng);}
  }else if(street){for(let x=60;x<W;x+=150+rng()*60){tree(g,x,-42,19,rng);tree(g,x+70,H+42,19,rng);}
    for(let x=140;x<W;x+=300){lamp(g,x,-26,PI/2);lamp(g,x+150,H+26,-PI/2);}}
  // ---- ambient occlusion along the walls
  const ao=garage?26:14,aoc=garage?'rgba(0,0,0,.35)':'rgba(0,0,0,.18)';
  for(const[x0,y0,x1,y1,w,h]of[[0,0,0,ao,W,ao],[0,H,0,H-ao,W,ao],[0,0,ao,0,ao,H],[W,0,W-ao,0,ao,H]]){const q=g.createLinearGradient(x0,y0,x1,y1);q.addColorStop(0,aoc);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(Math.min(x0,x1),Math.min(y0,y1),w,h);}
  // ---- obstacles
  if(!GR){for(const o of lv.obs)if(o.kind!=='car')drawObstacle(g,o);
  for(const o of lv.obs)if(o.kind==='car')drawObstacle(g,o);}
  // garage ceiling lights
  if(garage){g.save();g.globalCompositeOperation='lighter';for(let x=90;x<W;x+=200)for(let y=lv.start.y%200;y<H;y+=200)blot(g,x,y,120,'rgba(255,240,200,.10)');g.restore();}
  if(GR){lv.ground=cleanCopy(cv);return;}
  lv.static=cleanCopy(cv);lv.sc=sc;
}

/* ================= audio ================= */
const Snd={ctx:null,on:true,
  init(){if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume();return;}
    try{this.ctx=new(window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
    const c=this.ctx;this.m=c.createGain();this.m.gain.value=this.on?.62*this.vol:0;this.m.connect(c.destination);
    this.o1=c.createOscillator();this.o1.type='sawtooth';this.o2=c.createOscillator();this.o2.type='triangle';
    this.f=c.createBiquadFilter();this.f.type='lowpass';this.f.frequency.value=320;this.f.Q.value=3;
    this.eg=c.createGain();this.eg.gain.value=0;const g2=c.createGain();g2.gain.value=.6;
    this.o1.connect(this.f);this.o2.connect(g2);g2.connect(this.f);this.f.connect(this.eg);this.eg.connect(this.m);
    this.o1.frequency.value=40;this.o2.frequency.value=20;this.o1.start();this.o2.start();
    const len=c.sampleRate*1;this.nb=c.createBuffer(1,len,c.sampleRate);const d=this.nb.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;},
  vol:.8,setOn(v){this.on=v;if(this.m)this.m.gain.value=v?.62*this.vol:0;},
  engine(v,thr,active){if(!this.ctx)return;const t=this.ctx.currentTime;
    // virtual gearbox: rpm climbs within a gear and drops on upshift
    if(typeof VEH!=='undefined'&&VEH&&VEH.rpm!==undefined){const rpm=Math.max(800,VEH.rpm||800);this.rpm=rpm;const f=rpm/60*1.1;
      this.o1.frequency.setTargetAtTime(f,t,.04);this.o2.frequency.setTargetAtTime(f*.5,t,.04);this.f.frequency.setTargetAtTime(240+thr*420+rpm*.08,t,.06);this.eg.gain.setTargetAtTime(active?.07+thr*.05:0,t,.1);return;}
    const ms=Math.abs(v)/20,G=[0,9,17,26,36,48,70];let g=1;while(g<G.length-1&&ms>G[g])g++;const lo=G[g-1],hi=G[g];
    const fr=clamp((ms-lo)/(hi-lo),0,1.15),base=g===1?900:2600;const rpm=base+fr*(5600-base)+thr*400;this.rpm=rpm;const f=rpm/60*1.1;
    this.o1.frequency.setTargetAtTime(f,t,.05);this.o2.frequency.setTargetAtTime(f*.5,t,.05);this.f.frequency.setTargetAtTime(240+thr*420+rpm*.08,t,.08);
    this.eg.gain.setTargetAtTime(active?.07+thr*.05:0,t,.1);},
  beep(f,d,vol){if(!this.ctx)return;const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol||.12,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(this.m);o.start(t);o.stop(t+d+.02);},
  crash(vol){if(!this.ctx)return;vol=vol===undefined?1:vol;const c=this.ctx,t=c.currentTime;const n=c.createBufferSource();n.buffer=this.nb;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(2400,t);f.frequency.exponentialRampToValueAtTime(200,t+.6);
    const g=c.createGain();g.gain.setValueAtTime(.7*vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.7);n.connect(f);f.connect(g);g.connect(this.m);n.start(t);n.stop(t+.8);
    const o=c.createOscillator(),og=c.createGain();o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(35,t+.3);og.gain.setValueAtTime(.6,t);og.gain.exponentialRampToValueAtTime(.001,t+.35);o.connect(og);og.connect(this.m);o.start(t);o.stop(t+.4);
    // glass tinkle
    if(vol>.4)for(let i=0;i<5;i++)setTimeout(()=>this.beep(2500+Math.random()*2500,.08,.03),80+i*50);},
  screech(k){if(!this.ctx)return;if(!this.sq){const c=this.ctx;const n=c.createBufferSource();n.buffer=this.nb;n.loop=true;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1900;bp.Q.value=6;
      this.sqg=c.createGain();this.sqg.gain.value=0;n.connect(bp);bp.connect(this.sqg);this.sqg.connect(this.m);n.start();this.sq=n;this.sqf=bp;}
    const t=this.ctx.currentTime;this.sqg.gain.setTargetAtTime(k*.16,t,.06);this.sqf.frequency.setTargetAtTime(1500+k*900,t,.1);},
  horn(){if(!this.ctx)return;const c=this.ctx,t=c.currentTime;for(const f of[392,494]){const o=c.createOscillator(),g=c.createGain();o.type='square';o.frequency.value=f;const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1600;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.02);g.gain.setValueAtTime(.05,t+.45);g.gain.linearRampToValueAtTime(0,t+.55);o.connect(lp);lp.connect(g);g.connect(this.m);o.start(t);o.stop(t+.6);}},
  thud(sp){if(!this.ctx)return;const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(40,t+.15);g.gain.setValueAtTime(Math.min(.4,sp*.12),t);g.gain.exponentialRampToValueAtTime(.001,t+.2);o.connect(g);g.connect(this.m);o.start(t);o.stop(t+.22);},
  win(){[523,659,784,1047].forEach((f,i)=>setTimeout(()=>this.beep(f,.22,.12),i*110));},
  click(){this.beep(880,.04,.05);}
};

/* ================= save ================= */
const KEY='parking-master-v1';
function loadSave(){let s=null;try{s=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
  const first=!s||!s.owned;const r=Object.assign({stars:{},best:{},car:'aurex',sound:true,last:1,tries:{},coins:2500,owned:{},up:{},paint:{},hp:{},fuel:{},dirt:{},rims:{}},s||{});
  if(first){const dc=Object.keys(r.stars).filter(k=>r.stars[k]>0).length;for(const c of CARS)if(c.unlock<=dc)r.owned[c.id]=true;r.owned.aurex=r.owned.lumo=true;}
  return r;}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(save));}catch(e){}}
let save=loadSave();
const doneCount=()=>Object.keys(save.stars).filter(k=>save.stars[k]>0).length;
const starSum=()=>Object.values(save.stars).reduce((a,b)=>a+b,0);
const maxOpen=()=>{let m=1;for(let i=1;i<=TOTAL;i++)if(save.stars[i]>0)m=Math.max(m,i+1);return Math.min(TOTAL,m);};
const carUnlocked=c=>!!save.owned[c.id]||(!window.THREE&&doneCount()>=c.unlock);
if(!CAR[save.car]||!carUnlocked(CAR[save.car]))save.car='aurex';
Snd.on=save.sound;

//@@R3
/* ================= game state ================= */
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
let vw=0,vh=0,dpr=1;
function resize(){dpr=Math.min(window.devicePixelRatio||1,2.5);vw=cv.clientWidth;vh=cv.clientHeight;cv.width=Math.round(vw*dpr);cv.height=Math.round(vh*dpr);}
window.addEventListener('resize',resize);
let lv=null,lvKey='',P=null,mode='menu',tPlay=0,started=false,hold=0,crashT=0,shake=0,introT=0,mapView=false,tAll=0;
let skids=[],parts=[],movers=[],sensor={f:99,r:99},beepT=0,crashAt=null,VEH=null;
const cam={x:0,y:0,z:1};
const input={up:0,down:0,left:0,right:0,hand:0};
const $=id=>document.getElementById(id);

function curCar(){const b=CAR[save.car];const col=save.paint[save.car],rim=save.rims&&save.rims[save.car];return col||rim?Object.assign({},b,col?{color:col}:{},rim?{rim}:{}):b;}
function loadLevel(n){
  const car=curCar(),key=n+'|'+car.id;
  if(key!==lvKey){freeLevelCanvases(lv);lv=buildLevel(n,car);if(R3){buildStatic(lv,{maxSc:.7});buildStatic(lv,{ground:true});R3.setLevel(lv);}else buildStatic(lv);lvKey=key;}
  resetRun();
}
function resetRun(){
  P={x:lv.start.x,y:lv.start.y,a:lv.start.a,v:0,steer:0,gear:'D',brake:false};
  VEH=makeVeh();if(VEH){VEH.place(lv.start.x/20,lv.start.y/20,lv.start.a);}
  movers=lv.movers.map(m=>Object.assign({},m));
  tPlay=0;started=false;hold=0;crashT=0;shake=0;skids=[];parts=[];crashAt=null;
  for(const k in input)input[k]=0;document.querySelectorAll('.tb.on').forEach(b=>b.classList.remove('on'));
}

function startLevel(n){
  save.last=n;persist();loadLevel(n);mode='play';introT=0;mapView=false;if(R3)R3.resetCam();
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
  if(n===1)tip='Доедьте до жёлтого места и остановитесь в нём. Касание чего-либо — авария!'+(R3?' Кнопка камеры (C) меняет вид.':'');
  showHint(tip,4.5);
}
let hintT=0;
function showHint(t,dur,warn){const h=$('hint');h.textContent=t;h.hidden=false;h.style.opacity=1;h.classList.toggle('warn',!!warn);hintT=dur;}

/* ================= physics ================= */
function playerBox(){const c=curCar();const o={shape:'box',x:P.x,y:P.y,a:P.a,hw:c.L/2-1,hh:c.W/2-1};return prep(o);}
function step(dt){
  if(VEH){physStep(dt,flatGround);syncP();return;}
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
  const v0=P.v;const nv=P.v+a*dt;
  if(P.brake&&P.v!==0&&Math.sign(nv)!==Math.sign(P.v))P.v=0;else P.v=nv;
  const wb=c.wb,ch=Math.cos(P.a),sh=Math.sin(P.a);
  let rx=P.x-ch*wb/2,ry=P.y-sh*wb/2;rx+=ch*P.v*dt;ry+=sh*P.v*dt;
  P.a+=P.v/wb*Math.tan(P.steer)*dt;
  P.x=rx+Math.cos(P.a)*wb/2;P.y=ry+Math.sin(P.a)*wb/2;
  const lat=P.v*P.v/wb*Math.tan(P.steer),lon=(P.v-v0)/dt*Math.sign(P.v||1);const k=1-Math.exp(-dt*6);
  P.roll=(P.roll||0)+(clamp(-lat/260,-1,1)-(P.roll||0))*k;P.pitch=(P.pitch||0)+(clamp(-lon/700,-1,1)-(P.pitch||0))*k;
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

let lastOri=0,pausedFree=false;
function update(dt){
  tAll+=dt;
  if(hintT>0){hintT-=dt;if(hintT<=0)$('hint').style.opacity=0;}
  stepWheel(dt);
  if(mode==='free'){updateFree(dt);}
  else if(mode==='play'){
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
    Snd.engine(0,0,false);Snd.screech(0);
    if(mode==='menu'&&lv){moversStep(dt);}
    if(mode==='pause'&&TRF&&!lv)Snd.engine(0,0,false);
  }
  shake=Math.max(0,shake-dt);
  for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.92;p.vy*=.92;p.l-=dt;}
  parts=parts.filter(p=>p.l>0);
}
function crash(h){mode='crash';crashAt=h;P.v=0;if(VEH){VEH.vel.set(0,0,0);VEH.w.set(0,0,0);}Snd.crash();shake=.5;
  save.tries[lv.n]=(save.tries[lv.n]||0)+1;persist();
  for(let i=0;i<34;i++){const a=Math.random()*TAU,s=60+Math.random()*260;parts.push({x:h.x,y:h.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,l:.4+Math.random()*.6,c:i%3?'#ffd27a':'#bfe3ff',r:1+Math.random()*2});}
  if(navigator.vibrate)try{navigator.vibrate(120);}catch(e){}}
let lastReward=0;
function stars(t){return t<=lv.par?3:t<=lv.par*1.7?2:1;}
function win(){mode='win';Snd.win();const before=doneCount(),st=stars(tPlay),n=lv.n;
  const firstTime=!save.stars[n];const reward=firstTime?100+st*150:40+st*10;save.coins+=reward;lastReward=reward;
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
  if(R3){ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,vw,vh);
    if(mode==='shop'){R3.renderShowroom(dt,vw<700);return;}
    const free=!lv&&FW;if(mode==='play'||mode==='free'||mode==='crash')drawGauge(dt);
    R3.frame(dt,{carState,rawDt:lastRaw,P,car:curCar(),mode:mode==='free'?'play':mode,introT,mapView,shake,movers,hold:free?jobHold:hold,t:tAll,parts,veh:VEH,traffic:free?TRF.cars:null,lights:free?[WORLD.lightFor(TRF,0),WORLD.lightFor(TRF,1)]:null});
    if(free){if(!mapView)drawRadar();if(dmgFlash>0){ctx.fillStyle=`rgba(255,40,30,${dmgFlash*.35})`;ctx.fillRect(0,0,vw,vh);}return;}
    if(mode==='play'||mode==='crash')drawMinimap();
    if(mode==='crash'){ctx.fillStyle=`rgba(255,40,30,${.25*Math.max(0,1-crashT*1.5)})`;ctx.fillRect(0,0,vw,vh);}
    return;}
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
  for(const m of movers){ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);drawCar(ctx,m.spec,{a:m.a,lights:true,px:cam.z*dpr});ctx.restore();}
  if(mode!=='menu'){
    const c=curCar();
    if(lv.theme==='garage'){ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);ctx.globalCompositeOperation='lighter';
      const gr=ctx.createRadialGradient(c.L/2,0,4,c.L/2+90,0,170);gr.addColorStop(0,'rgba(255,245,200,.22)');gr.addColorStop(1,'rgba(255,245,200,0)');ctx.fillStyle=gr;
      ctx.beginPath();ctx.moveTo(c.L/2-4,-c.W/2+4);ctx.lineTo(c.L/2+230,-110);ctx.lineTo(c.L/2+230,110);ctx.lineTo(c.L/2-4,c.W/2-4);ctx.fill();ctx.restore();}
    ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);
    drawCar(ctx,c,{a:P.a,px:cam.z*dpr,roll:P.roll,pitch:P.pitch,steer:P.steer,brake:P.brake||(mode!=='play'),reverse:P.gear==='R'&&P.v<=0,lights:lv.theme==='garage',t:tAll});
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
  {const gr=ctx.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.35,vw/2,vh/2,Math.max(vw,vh)*.78);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,lv.theme==='garage'?'rgba(0,0,0,.5)':'rgba(10,14,20,.28)');ctx.fillStyle=gr;ctx.fillRect(0,0,vw,vh);}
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
  const vp=viewParams();if((!R3&&!vp.follow)||mapView)return;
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
function gearOf(ms){const G=[0,9,17,26,36,48,70];let g=1;while(g<G.length-1&&ms>G[g])g++;return g;}
function sensLvl(d){return d<12?3:d<26?2:d<46?1:0;}
function updateHud(){setT('sF',['','▲','▲▲','▲▲▲'][sensLvl(sensor.f)]);setT('sR',['','▼','▼▼','▼▼▼'][sensLvl(sensor.r)]);
  {const a=$('sF'),b=$('sR');a.dataset.l=sensLvl(sensor.f);b.dataset.l=sensLvl(sensor.r);}
setT('hTime',fmtTime(tPlay));setT('hSpd',String(Math.round(Math.abs(P.v)/20*3.6)));setT('hGear',P.gear==='R'?'R':VEH?String(gearOf(Math.abs(P.v)/20)):P.gear);
  const g=$('hGear');const r=P.gear==='R';if(g.classList.contains('r')!==r)g.classList.toggle('r',r);}
function showOnly(id){for(const s of['menu','levels','garage','settings'])$(s).hidden=s!==id;}
function goMenu(){document.body.classList.remove('free');if(typeof CH!=='undefined'&&CH){CH=null;endChallengeObjects();}$('chHud').hidden=true;$('mapScreen').hidden=true;$('actBtn').hidden=true;$('shop').hidden=true;if(!lv){lvKey='';}
  mode='menu';$('hud').hidden=true;$('modal').hidden=true;showOnly('menu');refreshMenu();
  if(!lv){loadLevel(Math.min(save.last||1,maxOpen()));}if(R3)R3.resetCam();}
function refreshMenu(){const n=Math.min(save.last||1,maxOpen());const nxt=save.stars[n]>0&&n<TOTAL&&n+1<=maxOpen()?n+1:n;
  $('bPlay').dataset.n=nxt;$('bPlaySub').textContent='уровень '+nxt;$('bLevelsSub').textContent=doneCount()+' / '+TOTAL;
  $('bGarageSub').textContent=R3?fmtMoney(save.coins):curCar().brand+' '+curCar().model;$('bSound').textContent='Звук: '+(save.sound?'вкл':'выкл');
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
  const s=Math.min(330/c.L,120/c.W);g.translate(220,110);g.scale(s,s);drawCar(g,c,{a:0,steer:.25,lights:true,px:s});return k;}
function openGarage(){showOnly('garage');const g=$('cgrid');g.innerHTML='';const dc=doneCount();
  $('gSub').textContent=`Открыто ${CARS.filter(carUnlocked).length} из ${CARS.length}`;
  const mx={accel:400,maxV:360,steer:.72};
  for(const c of CARS){const ok=carUnlocked(c),sel=save.car===c.id;const d=document.createElement('div');d.className='cc'+(sel?' sel':'')+(ok?'':' lock');
    if(R3){const im=new Image();im.alt=c.brand+' '+c.model;im.src=R3.carImage(c);d.appendChild(im);}else d.appendChild(carPreview(c));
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
   <div class="unlock">+${fmtMoney(lastReward)} на счёт · всего ${fmtMoney(save.coins)}</div>
   <div class="mrow">${n<TOTAL?'<button class="btn primary" id="mNext">Дальше <small>Enter</small></button>':''}<button class="btn" id="mRetry">Ещё раз</button><button class="btn" id="mLv">Уровни</button></div>
   ${n===TOTAL?'<p>Вы прошли все 120 уровней. Настоящий мастер парковки!</p>':''}`);
  if($('mNext'))$('mNext').onclick=()=>{Snd.click();startLevel(n+1);};
  $('mRetry').onclick=()=>{Snd.click();retry();};$('mLv').onclick=()=>{Snd.click();$('hud').hidden=true;$('modal').hidden=true;mode='menu';openLevels();};
  setTimeout(()=>{const b=$('mNext')||$('mRetry');if(b)b.focus();},50);}
function showPause(force){if(force&&mode==='pause')mode=pausedFree?'free':'play';
  if(mode==='free'){mode='pause';pausedFree=true;
    modal(`<h3>ПАУЗА</h3><p>Свободная езда · на счету ${fmtMoney(save.coins)}</p><div class="mrow"><button class="btn primary" id="mGo">Продолжить</button><button class="btn" id="mHq">В гараж</button><button class="btn" id="mCh">Испытания</button><button class="btn" id="mSet">Настройки</button><button class="btn" id="mMenu">Меню</button></div>`);$('mSet').onclick=()=>openSettings('pause');
    $('mGo').onclick=()=>{$('modal').hidden=true;mode='free';};$('mCh').onclick=()=>{Snd.click();openChallenges('pause');};$('mHq').onclick=()=>{$('modal').hidden=true;CH=null;endChallengeObjects();$('chHud').hidden=true;const sp=FW.garageSpawn||FW.hq.spawn;VEH.place(sp.x/20,sp.z/20,sp.a);syncP();mode='free';R3.resetCam();};$('mMenu').onclick=()=>goMenu();return;}
  if(mode!=='play')return;mode='pause';pausedFree=false;
  modal(`<h3>ПАУЗА</h3><p>Уровень ${lv.n} · ${lv.name}</p><div class="mrow"><button class="btn primary" id="mGo">Продолжить</button><button class="btn" id="mRetry">Заново</button><button class="btn" id="mSet">Настройки</button><button class="btn" id="mMenu">Меню</button></div>`);
  $('mGo').onclick=()=>{$('modal').hidden=true;mode='play';};$('mRetry').onclick=()=>{retry();};$('mMenu').onclick=()=>goMenu();$('mSet').onclick=()=>openSettings('pause');}
function retry(){$('modal').hidden=true;resetRun();mode='play';introT=1.6;if(R3)R3.resetCam();}

/* ================= input ================= */
const KM={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'hand'};
window.addEventListener('keydown',e=>{Snd.init();const k=KM[e.code];
  if(k&&(mode==='play'||mode==='free')){input[k]=1;e.preventDefault();return;}
  if(e.code==='KeyR'&&mode==='free'){respawnHere();return;}
  if(mode==='play'||mode==='free'){if(e.code==='KeyE'){gearShift(1);return;}if(e.code==='KeyQ'){gearShift(-1);return;}if(e.code==='KeyL'){cycleLights();return;}if(e.code==='KeyH'){Snd.horn();return;}}
  if(e.code==='Escape'&&mode==='free'){showPause();return;}
  if(e.code==='Escape'&&mode==='pause'&&pausedFree){$('modal').hidden=true;mode='free';return;}
  if(e.code==='KeyR'&&(mode==='play'||mode==='crash'||mode==='pause'||mode==='win')){e.preventDefault();retry();return;}
  if((e.code==='Enter'||e.code==='Space')&&mode==='crash'&&!$('modal').hidden){e.preventDefault();retry();return;}
  if(e.code==='Enter'&&mode==='win'&&$('mNext')){e.preventDefault();$('mNext').click();return;}
  if(e.code==='Escape'){if(mode==='play')showPause();else if(mode==='pause'){$('modal').hidden=true;mode='play';}}
  if(e.code==='KeyM'){if(mode==='free'){openMap();return;}if(mode==='map'){closeMap();return;}if(mode==='play')mapView=!mapView;}
  if(e.code==='KeyC'&&(mode==='play'||mode==='free'))camCycle();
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
$('bGarage').onclick=()=>{Snd.init();Snd.click();if(R3)openShop('menu');else openGarage();};
$('bFree').onclick=()=>{Snd.init();Snd.click();startFree();};
$('bChal').onclick=()=>{Snd.init();Snd.click();startFree();openChallenges('menu');};if(!R3)$('bChal').hidden=true;if(!R3)$('bFree').hidden=true;
$('bSound').onclick=()=>{Snd.init();save.sound=!save.sound;Snd.setOn(save.sound);persist();refreshMenu();};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{Snd.click();goMenu();});
$('bPause').onclick=()=>{Snd.click();showPause();};
$('bRestart').onclick=()=>{Snd.click();if(mode==='free')respawnHere();else retry();};
$('bMap').onclick=()=>{Snd.click();if(mode==='free')openMap();else mapView=!mapView;};
function camCycle(){if(!R3)return;showHint(R3.cycleCam(),1.4);}
$('bCam').onclick=()=>{Snd.click();camCycle();};if(!R3)$('bCam').hidden=true;

//@@FREE
/* ================= loop ================= */
let last=performance.now();
let lastRaw=.016;
let errN=0;
function showErr(msg,btn){let d=document.getElementById('errBox');if(!d){d=document.createElement('div');d.id='errBox';
    d.style.cssText='position:fixed;left:10px;right:10px;bottom:10px;z-index:9999;background:rgba(150,24,24,.95);color:#fff;font:13px/1.4 system-ui,sans-serif;padding:10px 12px;border-radius:10px;white-space:pre-wrap;max-height:40vh;overflow:auto';document.body.appendChild(d);}
  d.textContent=msg+'\n';const b=document.createElement('button');b.textContent=btn?btn[0]:'Скрыть';b.style.cssText='margin-top:8px;padding:8px 14px;border:0;border-radius:8px;font-weight:700;background:#fff;color:#900';
  b.onclick=()=>{if(btn)btn[1]();d.remove();};d.appendChild(b);}
window.addEventListener('error',e=>{if(e&&e.message&&errN++<5)showErr('Ошибка: '+e.message+(e.lineno?' (стр. '+e.lineno+')':''));});
window.addEventListener('unhandledrejection',e=>{const r=e&&e.reason;if(errN++<5)showErr('Ошибка: '+String(r&&r.message||r));});
window.__onGLLost=()=>{try{if(save.settings){save.settings.gfx='low';persist();}}catch(_){}
  showErr('Телефону не хватило памяти для 3D-графики. Включена низкая графика — перезапустите игру.',['Перезапустить',()=>location.reload()]);};
function frame(t){requestAnimationFrame(frame);lastRaw=Math.min(.5,(t-last)/1000);const dt=Math.min(.033,(t-last)/1000);last=t;
  try{if(vw!==cv.clientWidth||vh!==cv.clientHeight)resize();
    if(lv||FW){update(dt);render(dt);}}
  catch(e){if(errN++<5){console.error(e);showErr('Ошибка: '+(e&&e.message)+'\n'+String(e&&e.stack||'').split('\n').slice(0,2).join('\n'));}}}
function boot(){resize();
  const cs=getComputedStyle(document.documentElement);void cs;
  goMenu();requestAnimationFrame(frame);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{});}
window.__PM={tick(n,dt){for(let i=0;i<n;i++)update(dt||1/60);},get ch(){return CH;},R3,get job(){return job;},get veh(){return VEH;},get fw(){return FW;},get trf(){return TRF;},skip(){introT=9;},cam(){camCycle();},validate,prep,hits,distPt,CARS,CAR,TOTAL,levelType,get lv(){return lv;},get P(){return P;},get mode(){return mode;},input,startLevel,save:()=>save,collide};
const H=window.claude&&window.claude.hot;
if(H&&H.snapshot)try{H.snapshot(()=>({last:save.last}));}catch(e){}
const bootSafe=()=>{try{boot();}catch(e){console.error(e);showErr('Игра не запустилась: '+(e&&e.message));}};
if(H&&H.ready)H.ready(bootSafe);else bootSafe();
})();
