/* ================= driving challenges, city map & GPS ================= */
const CHALS=[
  {id:'slalom',name:'Змейка',desc:'Объедьте конусы змейкой до финиша. Три сбитых конуса — провал.',medals:[22,30,40],reward:[600,400,250],limit:60},
  {id:'drift',name:'Дрифт-зона',desc:'Наберите 1500 очков дрифта за 60 секунд на площадке. Ручник — главный помощник.',medals:[25,38,55],reward:[700,450,250],limit:60,goal:1500},
  {id:'park',name:'Точная парковка',desc:'Встаньте в узкий бокс между барьерами. Касание барьера — провал.',medals:[18,28,40],reward:[600,400,250],limit:60},
  {id:'reverse',name:'Задний ход',desc:'Проедьте задом по коридору из конусов и встаньте в зелёную зону.',medals:[25,35,50],reward:[700,450,250],limit:70},
  {id:'race',name:'Гонка по чекпоинтам',desc:'Проедьте через все ворота по улицам города. Трафик настоящий!',medals:[70,95,125],reward:[900,600,350],limit:180}];
let CH=null;
function chalBest(id){return(save.chal||(save.chal={}))[id];}
function openChallenges(from){if(!FW&&R3){startFree();}if(mode==='free'||mode==='pause'){mode='pause';pausedFree=true;}
  const rows=CHALS.map(c=>{const b=chalBest(c.id);return`<button class="chrow" data-ch="${c.id}"><b>${c.name}</b><small>${c.desc}</small><i>${b?'Лучший результат: '+(c.id==='drift'?b.score+' очков':fmtTime(b.t))+' · '+['золото','серебро','бронза'][b.m]:'Награда до '+fmtMoney(c.reward[0])}</i></button>`;}).join('');
  modal(`<h3>ИСПЫТАНИЯ</h3><div class="chlist">${rows}</div><div class="mrow"><button class="btn" id="mChBack">Назад</button></div>`);
  document.querySelectorAll('.chrow').forEach(b=>b.onclick=()=>{Snd.click();startChallenge(b.dataset.ch);});
  $('mChBack').onclick=()=>{$('modal').hidden=true;mode='free';};}
function startChallenge(id){const def=CHALS.find(c=>c.id===id);const A=FW.arena;$('modal').hidden=true;mode='free';
  if(CH)endChallengeObjects();
  CH={def,t:0,count:3,hits:0,score:0,objs:{cones:[],walls:[],gates:[],zone:null},gi:0,done:false};
  const cx=A.cx,cz=A.cz,cones=CH.objs.cones,walls=CH.objs.walls;
  let sx=A.x0+140,sz=cz,sa=0;
  if(id==='slalom'){for(let i=0;i<9;i++){const x=A.x0+380+i*95;cones.push({x,y:cz,r:7});}
    for(const sy of[-1,1])for(let i=0;i<14;i++)cones.push({x:A.x0+300+i*80,y:cz+sy*170,r:7});
    CH.finish={x:A.x0+380+9*95+80,y0:cz-160,y1:cz+160};}
  else if(id==='drift'){for(let i=0;i<4;i++){const a=i/4*TAU;cones.push({x:cx+Math.cos(a)*120,y:cz+Math.sin(a)*120,r:7});}sx=cx-360;}
  else if(id==='park'){const car=curCar(),bw=car.W+14,bl=car.L+18,px=cx+260,pz=cz;
    walls.push(box('wall',px,pz-bw/2-6,bl,12),box('wall',px,pz+bw/2+6,bl,12),box('wall',px+bl/2+6,pz,12,bw+24));
    CH.zone={x:px,z:pz,l:bl,w:bw,a:0};}
  else if(id==='reverse'){const car=curCar(),cw=car.W+40;for(let i=0;i<10;i++)for(const sy of[-1,1])cones.push({x:cx+180-i*55,y:cz+sy*cw/2,r:6});
    CH.zone={x:cx-430,z:cz,l:car.L+30,w:car.W+30,a:0};for(const sy of[-1,1])cones.push({x:CH.zone.x,y:cz+sy*(CH.zone.w/2+10),r:6});sx=cx+320;sa=0;}
  else if(id==='race'){// random walk over intersections starting near the arena
    const NB=WORLD.NB,cN=WORLD.cN;let i=Math.round((A.cx-WORLD.RW/2)/WORLD.PITCH),j=Math.round((A.z0-WORLD.RW/2)/WORLD.PITCH);i=clamp(i,0,NB);j=clamp(j,0,NB);
    let d=[1,0];const pts=[];for(let k=0;k<9;k++){const opts=WORLD.DIRS.filter(q=>!(q[0]===-d[0]&&q[1]===-d[1])&&i+q[0]>=0&&j+q[1]>=0&&i+q[0]<=NB&&j+q[1]<=NB);
      d=opts[Math.random()*opts.length|0];i+=d[0];j+=d[1];pts.push({x:cN(i),y:cN(j)});}
    CH.objs.gates=pts.slice(1);const g0=pts[0];sx=g0.x-200;sz=g0.y+WORLD.LANE;sa=0;
    const first=CH.objs.gates[0];sa=Math.atan2(first.y-sz,first.x-sx);}
  cones.forEach(c=>{c.z=0;c.vx=c.vy=c.vz=0;c.fallen=false;c.rx=c.ry=0;});walls.forEach(prep);
  CH.objs.zone=CH.zone||null;CH.objs.finish=CH.finish||null;
  VEH.place(sx/20,sz/20,sa);syncP();R3.resetCam();R3.setChallenge(CH.objs);drift=0;
  showHint(def.desc,4);}
function endChallengeObjects(){R3.setChallenge(null);}
function chalObstacles(){if(!CH)return[];const o=[];for(const c of CH.objs.cones)if(!c.fallen)o.push(prep(circ('cone',c.x,c.y,c.r)));return o.concat(CH.objs.walls);}
function chalHit(h){if(!CH||CH.done)return;const o=h.obj;
  if(o&&o.kind==='cone'){const c=CH.objs.cones.find(q=>!q.fallen&&Math.abs(q.x-o.x)<.1&&Math.abs(q.y-o.y)<.1);if(c){c.fallen=true;const v=VEH.vel;c.vx=v.x*20*1.2+(Math.random()-.5)*80;c.vy=v.z*20*1.2+(Math.random()-.5)*80;c.vz=120+Math.random()*80;CH.hits++;Snd.thud(3);
      if(CH.def.id==='slalom'&&CH.hits>=3)chalFail('Сбито 3 конуса.');else if(CH.def.id==='reverse')chalFail('Задели конус.');}}
  else if(o&&o.kind==='wall'&&CH.def.id==='park')chalFail('Задели барьер.');}
function chalFail(why){if(!CH||CH.done)return;CH.done=true;Snd.crash(.4);
  modal(`<h3 class="bad">ПРОВАЛ</h3><p>${CH.def.name}: ${why}</p><div class="mrow"><button class="btn primary" id="mChRetry">Ещё раз</button><button class="btn" id="mChList">Испытания</button><button class="btn" id="mChOut">В город</button></div>`);
  mode='pause';pausedFree=true;bindChalModal();}
function chalWin(){if(!CH||CH.done)return;CH.done=true;const d=CH.def;const t=CH.t;const m=d.medals.findIndex(x=>t<=x);const med=m<0?2:m;const reward=d.reward[med];
  const best=chalBest(d.id);const first=!best;if(!best||t<best.t||(d.id==='drift'&&CH.score>best.score))save.chal[d.id]={t:+t.toFixed(1),m:med,score:Math.round(CH.score)};
  const pay=first?reward:Math.round(reward*.35);save.coins+=pay;persist();Snd.win();
  modal(`<h3 class="good">${['ЗОЛОТО','СЕРЕБРО','БРОНЗА'][med]}</h3><div class="stars">${[0,1,2].map(i=>`<span class="${i>=med?'on':''}">★</span>`).join('')}</div>
    <div class="kv"><span>Время</span><b>${fmtTime(t)}</b>${d.id==='drift'?`<span>Очки</span><b>${Math.round(CH.score)}</b>`:''}<span>Награда</span><b>+${fmtMoney(pay)}</b></div>
    <div class="mrow"><button class="btn primary" id="mChRetry">Ещё раз</button><button class="btn" id="mChList">Испытания</button><button class="btn" id="mChOut">В город</button></div>`);
  mode='pause';pausedFree=true;bindChalModal();}
function bindChalModal(){const id=CH.def.id;$('mChRetry').onclick=()=>{Snd.click();startChallenge(id);};$('mChList').onclick=()=>{Snd.click();CH=null;endChallengeObjects();openChallenges('free');};
  $('mChOut').onclick=()=>{Snd.click();CH=null;endChallengeObjects();$('modal').hidden=true;mode='free';$('chHud').hidden=true;};}
function stepChallenge(dt){if(!CH||CH.done)return;const d=CH.def;const el=$('chHud');el.hidden=false;
  if(CH.count>0){CH.count-=dt;el.innerHTML=`<b>${d.name}</b><span class="big">${Math.ceil(CH.count)}</span>`;VEH.vel.multiplyScalar(.5);if(CH.count<=0)Snd.beep(880,.2,.1);else if(Math.ceil(CH.count)!==Math.ceil(CH.count+dt))Snd.beep(440,.12,.08);return;}
  CH.t+=dt;let info='';
  // knocked cones fly and settle
  for(const c of CH.objs.cones)if(c.fallen&&(c.z>0||c.vz>0)){c.x+=c.vx*dt;c.y+=c.vy*dt;c.vz-=900*dt;c.z+=c.vz*dt;c.rx+=dt*8;c.ry+=dt*5;if(c.z<0){c.z=0;c.vz=-c.vz*.3;c.vx*=.6;c.vy*=.6;if(Math.abs(c.vz)<30)c.vz=0;}}
  if(d.id==='slalom'){info=`Сбито ${CH.hits}/3`;if(P.x>CH.finish.x&&P.y>CH.finish.y0&&P.y<CH.finish.y1)chalWin();}
  else if(d.id==='drift'){CH.bank=CH.bank||0;if(drift===0&&(CH.lastDrift||0)>0)CH.bank+=CH.lastDrift;CH.lastDrift=drift;CH.score=CH.bank+drift;
    info=`${Math.round(CH.score)} / ${d.goal}`;if(CH.score>=d.goal)chalWin();const A=FW.arena;if(P.x<A.x0-260||P.x>A.x1+260||P.y<A.z0-260||P.y>A.z1+260)chalFail('Выехали с площадки.');}
  else if(d.id==='park'||d.id==='reverse'){const z=CH.zone;const ok=inStall({x:z.x,z:z.z,a:z.a,l:z.l,w:z.w},0);info=ok?'Остановитесь…':'Заедьте в зону';
    if(ok&&Math.abs(VEH.speed())<.4){CH.hold=(CH.hold||0)+dt;if(CH.hold>.8)chalWin();}else CH.hold=0;}
  else if(d.id==='race'){const g=CH.objs.gates[CH.gi];info=`Ворота ${CH.gi}/${CH.objs.gates.length}`;if(g&&Math.hypot(P.x-g.x,P.y-g.y)<150){CH.gi++;Snd.beep(1200,.12,.1);if(CH.gi>=CH.objs.gates.length)chalWin();}}
  if(CH.t>d.limit)chalFail('Время вышло.');
  el.innerHTML=`<b>${d.name}</b><span>${fmtTime(CH.t)}</span><small>${info}</small>`;
  R3.updateChallenge(CH.objs,CH.gi);}
/* ---------- full-screen city map with GPS ---------- */
let gps=null;
function openMap(){if(!FW){mapView=!mapView;return;}mode=mode==='free'?'map':mode;$('mapScreen').hidden=false;drawMap();}
function closeMap(){$('mapScreen').hidden=true;if(mode==='map')mode='free';}
function mapXf(){const c=$('mapCv'),W=c.clientWidth,H=c.clientHeight,E=FW.E,s=Math.min(W,H)/(E+400)*.95;return{s,ox:(W-E*s)/2,oy:(H-E*s)/2,W,H};}
function drawMap(){const c=$('mapCv'),d=Math.min(2,window.devicePixelRatio||1),W=c.clientWidth,H=c.clientHeight;c.width=W*d;c.height=H*d;const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);
  g.fillStyle='#1d2622';g.fillRect(0,0,W,H);const X=mapXf();const base=radarBase();g.save();g.translate(X.ox,X.oy);g.scale(X.s/.06,X.s/.06);g.drawImage(base,-20,-20);g.restore();
  const tp=(x,y)=>[X.ox+x*X.s,X.oy+y*X.s];
  if(gps&&gps.path){g.strokeStyle='#5fb8e6';g.lineWidth=5;g.lineJoin='round';g.beginPath();gps.path.forEach((p,i)=>{const[a,b]=tp(p[0],p[1]);i?g.lineTo(a,b):g.moveTo(a,b);});g.stroke();}
  const ZL={dealer:['#ffc629','С','Автосалон'],garage:['#5fb8e6','Г','Гараж'],gas:['#3ddc84','Б','АЗС'],wash:['#4fc3f7','М','Мойка'],arena:['#ff8a3d','И','Испытания']};
  g.font='800 12px Manrope,sans-serif';g.textAlign='center';g.textBaseline='middle';
  for(const z of FW.zones){const q=ZL[z.kind];if(!q)continue;const[a,b]=tp(z.x,z.z);g.fillStyle=q[0];g.beginPath();g.arc(a,b,11,0,TAU);g.fill();g.fillStyle='#111';g.fillText(q[1],a,b+.5);g.fillStyle='#fff';g.font='700 11px Manrope,sans-serif';g.fillText(q[2],a,b+20);g.font='800 12px Manrope,sans-serif';}
  if(job){const[a,b]=tp(job.st.x,job.st.z);g.fillStyle='#ffe066';g.beginPath();g.arc(a,b,9,0,TAU);g.fill();g.fillStyle='#111';g.fillText('P',a,b+.5);}
  if(gps){const[a,b]=tp(gps.x,gps.y);g.strokeStyle='#5fb8e6';g.lineWidth=3;g.beginPath();g.arc(a,b,13,0,TAU);g.stroke();}
  const[px,py]=tp(P.x,P.y);g.save();g.translate(px,py);g.rotate(P.a+Math.PI/2);g.fillStyle='#3ddc84';g.strokeStyle='#111';g.lineWidth=2;g.beginPath();g.moveTo(0,-11);g.lineTo(8,9);g.lineTo(0,5);g.lineTo(-8,9);g.closePath();g.fill();g.stroke();g.restore();}
function nearestNode(x,y){const cN=WORLD.cN,NB=WORLD.NB;const i=clamp(Math.round((x-WORLD.RW/2)/WORLD.PITCH),0,NB),j=clamp(Math.round((y-WORLD.RW/2)/WORLD.PITCH),0,NB);return[i,j,cN(i),cN(j)];}
function routeTo(x,y){const NB=WORLD.NB,cN=WORLD.cN;const[si,sj]=nearestNode(P.x,P.y),[ti,tj]=nearestNode(x,y);
  const prev={},q=[[si,sj]],k=(i,j)=>i+','+j;prev[k(si,sj)]=null;
  while(q.length){const[i,j]=q.shift();if(i===ti&&j===tj)break;for(const d of WORLD.DIRS){const a=i+d[0],b=j+d[1];if(a<0||b<0||a>NB||b>NB||prev[k(a,b)]!==undefined)continue;prev[k(a,b)]=[i,j];q.push([a,b]);}}
  const path=[[x,y]];let c=[ti,tj];while(c){path.push([cN(c[0]),cN(c[1])]);c=prev[k(c[0],c[1])];}path.push([P.x,P.y]);return path.reverse();}
$('mapCv').addEventListener('click',e=>{const r=$('mapCv').getBoundingClientRect(),X=mapXf();const x=(e.clientX-r.left-X.ox)/X.s,y=(e.clientY-r.top-X.oy)/X.s;
  if(x<0||y<0||x>FW.E||y>FW.E)return;let tx=x,ty=y;for(const z of FW.zones)if(Math.hypot(z.x-x,z.z-y)<160){tx=z.x;ty=z.z;}
  gps={x:tx,y:ty,path:routeTo(tx,ty)};Snd.click();drawMap();R3.setGps&&R3.setGps(gps);});
$('mapClose').onclick=()=>{Snd.click();closeMap();};
$('mapClear').onclick=()=>{gps=null;R3.setGps&&R3.setGps(null);Snd.click();drawMap();};
$('mapJob').onclick=()=>{if(job){gps={x:job.st.x,y:job.st.z,path:routeTo(job.st.x,job.st.z)};R3.setGps(gps);}Snd.click();drawMap();};
function stepGps(){if(!gps)return;if(Math.hypot(P.x-gps.x,P.y-gps.y)<160){gps=null;R3.setGps(null);showHint('Вы на месте.',1.5);return;}
  // drop passed corners
  while(gps.path.length>2&&Math.hypot(P.x-gps.path[1][0],P.y-gps.path[1][1])<170)gps.path.splice(0,1);gps.path[0]=[P.x,P.y];}
