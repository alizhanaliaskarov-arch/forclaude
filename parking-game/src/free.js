/* ================= economy, open world mode, Автопарк ================= */
const PRICE={lumo:0,aurex:0,metro:3000,piccolo:2500,nordia:6500,falcata:16000,kodiak:12000,volten:22000,patrol:18000,ironhide:14000,atlas:8000,vortice:48000,imperator:32000};
const UPG=[['eng','Двигатель','+16% мощности за уровень'],['brk','Тормоза','короче тормозной путь'],['sus','Подвеска','ниже и жёстче, меньше крен'],['tyr','Шины','больше сцепления, меньше заносов']];
const PAINT_LIST=['#f4f4f2','#d9dde2','#9aa0a8','#4a4f57','#15181d','#c3272b','#8e1b2b','#ff7a00','#f2c230','#3c5b41','#2f8f4e','#24508f','#0f2a44','#5fb8e6','#6b2d5c','#c9b48a'];
const fmtMoney=n=>Math.round(n).toLocaleString('ru-RU').replace(/,/g,' ')+' ₽';
const upCost=(id,k,lvl)=>Math.round(Math.max(600,(PRICE[id]||4000)*.12+400)*(lvl+1)/50)*50;
function carUp(id){return save.up[id]||(save.up[id]={eng:0,brk:0,sus:0,tyr:0});}
function makeVeh(){if(!PHYS||!R3)return null;const c=curCar();const v=new PHYS.Vehicle(c,carUp(c.id));v.health=save.hp[c.id]!==undefined?save.hp[c.id]:1;
  v.gearMode=save.settings&&save.settings.trans||'auto';v.fuel=save.fuel[c.id]!==undefined?save.fuel[c.id]:1;return v;}
function physStep(dt,ground,onSub){if(R3&&R3.env)VEH.gripMul=1-.22*R3.env().wet;const n=Math.max(1,Math.ceil(dt/(1/240))),h=dt/n;for(let i=0;i<n;i++){VEH.step(h,input,ground);if(onSub)onSub(i);}}
function syncP(){P.x=VEH.pos.x*20;P.y=VEH.pos.z*20;P.a=VEH.yaw;P.v=VEH.speed()*20;P.steer=VEH.steer;P.gear=VEH.gear;P.brake=VEH.braking;}
const flatGround=()=>0;

/* ---------- open world ---------- */
let fuelT=0,drift=0,driftCalm=0,FW=null,TRF=null,job=null,jobHold=0,hqLatch=true,radarCv=null,dmgFlash=0,odo=0;
function ensureWorld(){if(FW)return;FW=WORLD.gen(2024);}
function startFree(){
  if(!R3||!PHYS){showHint('Свободная езда работает только с 3D-графикой.',3,true);return;}
  Snd.init();ensureWorld();R3.setWorld(FW);lv=null;lvKey='';
  TRF=WORLD.traffic(FW,{low:10,med:18,high:26}[(save.settings&&save.settings.gfx)||'high']||20,(Date.now()&1023)+1);
  VEH=makeVeh();VEH.useFuel=true;const sp=FW.hq.spawn;VEH.place(sp.x/20,sp.z/20,sp.a);
  P={x:0,y:0,a:0,v:0,steer:0,gear:'D',brake:false};syncP();movers=[];parts=[];hold=0;mapView=false;
  mode='free';tPlay=0;hqLatch=true;R3.resetCam();showOnly(null);$('shop').hidden=true;$('hud').hidden=false;$('modal').hidden=true;
  document.body.classList.add('free');setTimeout(rotateTip,5600);$('hLvl').textContent='Свободная езда';
  if(!job)newJob();else R3.setJob(job.st);
  showHint('Жёлтый маяк P — задание на парковку. На радаре: Г гараж, С автосалон, Б заправка, М мойка, И испытания. Карта — кнопка с картой.',6);
}
function newJob(){const c=FW.spots.filter(s=>{const d=Math.hypot(s.x-P.x,s.z-P.y);return d>900&&d<5200;});const st=c.length?c[Math.random()*c.length|0]:FW.spots[0];
  const dist=Math.hypot(st.x-P.x,st.z-P.y);job={st,reward:Math.round((150+dist/18)/10)*10};jobHold=0;R3.setJob(st);}
function inStall(st,margin){const c=curCar(),cs=Math.cos(st.a),ss=Math.sin(st.a),ch=Math.cos(P.a),sh=Math.sin(P.a);
  for(const[lx,ly]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const x=P.x+ch*lx*c.L/2-sh*ly*c.W/2-st.x,y=P.y+sh*lx*c.L/2+ch*ly*c.W/2-st.z;
    const u=x*cs+y*ss,v=-x*ss+y*cs;if(Math.abs(u)>st.l/2+(margin||0)||Math.abs(v)>st.w/2+(margin||0))return false;}return true;}
function onImpact(h){const sp=h.speed;if(h.obj&&(h.obj.kind==='cone'||h.obj.kind==='wall')&&CH){chalHit(h);if(h.obj.kind==='cone')return;}if(sp<1.2)return;
  if(h.obj&&h.obj.car){h.obj.car.stop=2.5;if(h.obj.car.honk<=0){h.obj.car.honk=2;Snd.horn();}}
  if(sp<2.2){Snd.thud(sp);return;}
  const c=curCar();const dmg=(sp-2.2)*.016;VEH.health=Math.max(.05,VEH.health-dmg);save.hp[c.id]=+VEH.health.toFixed(3);
  const dx=h.x-P.x,dy=h.y-P.y,ca=Math.cos(P.a),sa=Math.sin(P.a);const lx=dx*ca+dy*sa,lz=-dx*sa+dy*ca;
  const dlx=h.nx*ca+h.ny*sa,dlz=-h.nx*sa+h.ny*ca;R3.deform(lx,lz,dlx,dlz,Math.min(9,(sp-2.2)*1.5));
  if(sp>4.5&&Math.abs(lx)>c.L*.32)R3.breakLights(lx>0);
  Snd.crash(Math.min(1,sp/12));shake=Math.min(.6,sp*.05);dmgFlash=.5;if(drift>0){drift=0;showDrift(0,'Дрифт сорван!');}
  if(navigator.vibrate)try{navigator.vibrate(Math.min(200,sp*15));}catch(e){}
  for(let i=0;i<Math.min(30,sp*3);i++){const a=Math.random()*TAU,s=60+Math.random()*200;parts.push({x:h.x,y:h.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,l:.3+Math.random()*.5});}}
function updateFree(dt){
  tPlay+=dt;const ground=(x,z)=>FW.ground(x*20,z*20)/20;
  const near=[...FW.obsNear(P.x,P.y)];const tob=WORLD.obstaclesOf(TRF).concat(chalObstacles());
  const x0=P.x,y0=P.y;
  physStep(dt,ground,i=>{if(i%3===0){const hs=PHYS.collide(VEH,near,tob);for(const h of hs)onImpact(h);}});
  syncP();odo+=Math.hypot(P.x-x0,P.y-y0);
  WORLD.stepTraffic(FW,TRF,dt,{x:P.x,y:P.y,hw:curCar().L/2});
  // flipped? auto-recover after a moment
  if(VEH.upv(new THREE.Vector3()).y<.3){VEH.flipT=(VEH.flipT||0)+dt;if(VEH.flipT>2.5){respawnHere();showHint('Машину перевернуло — поставили на колёса.',2);}}else VEH.flipT=0;
  // parking job
  if(job){if(inStall(job.st,2)&&Math.abs(VEH.speed())<.5){jobHold+=dt;if(jobHold>1){save.coins+=job.reward;persist();Snd.win();showHint('Отличная парковка! +'+fmtMoney(job.reward),3);newJob();}}else jobHold=Math.max(0,jobHold-dt*2);}
  // Автопарк zone
  const dh=Math.hypot(P.x-FW.hq.x,P.y-FW.hq.z);
  if(dh>FW.hq.r+60)hqLatch=false;
  updateZones(dt);stepChallenge(dt);stepGps();
  // sensors against nearby things
  {const c=curCar(),ch=Math.cos(P.a),sh=Math.sin(P.a);let f=99,r=99;const all=near.concat(tob);
    for(const end of[1,-1])for(const sy of[-.42,0,.42]){const x=P.x+ch*end*c.L/2-sh*sy*c.W,y=P.y+sh*end*c.L/2+ch*sy*c.W;let m=99;for(const o of all){const dx=o.x-x,dy=o.y-y;if(dx*dx+dy*dy>(o.R+60)*(o.R+60))continue;m=Math.min(m,distPt(o,x,y));}if(end>0)f=Math.min(f,m);else r=Math.min(r,m);}
    sensor.f=f;sensor.r=r;}
  {let sl=0;for(const w of VEH.wheels)if(w.contact)sl=Math.max(sl,w.slip);Snd.screech(VEH.vel.length()>3?clamp((sl-.35)*2,0,1):0);}
  Snd.engine(P.v,input.up||input.down?1:0,true);
  dmgFlash=Math.max(0,dmgFlash-dt);
  save.fuel[curCar().id]=+VEH.fuel.toFixed(4);if(VEH.fuel<=0&&!VEH.fuelWarned){VEH.fuelWarned=true;showHint('Бензин закончился! Доберитесь до АЗС (значок на карте) или нажмите «В автопарк» в паузе.',5,true);}
  fuelT=(fuelT||0)+dt;if(fuelT>5){fuelT=0;persist();}
  // drift scoring: sliding sideways at speed
  {const f=VEH.fwd(new THREE.Vector3());const vx=VEH.vel.x,vz=VEH.vel.z,sp=Math.hypot(vx,vz);let beta=0;if(sp>1)beta=Math.acos(clamp((vx*f.x+vz*f.z)/sp,-1,1));
    if(sp>7&&beta>.28&&beta<1.9&&VEH.grounded>=3){drift+=sp*Math.min(beta,1.2)*dt*18;driftCalm=0;showDrift(drift);}
    else if(drift>0){driftCalm+=dt;if(driftCalm>.7){const pay=Math.round(drift/25);if(pay>0){save.coins+=pay;persist();showDrift(drift,'+'+fmtMoney(pay)+' за дрифт');}else showDrift(0);drift=0;}}}
  updateHud();updateFreeHud();
}
/* ---------- service zones: fuel, wash, garage, dealer, challenges ---------- */
let zoneCur=null,svc=null;
function inZone(z){return Math.hypot(P.x-z.x,P.y-z.z)<z.r+20;}
function updateZones(dt){const id=curCar().id;
  // dirt builds up with distance (faster in the rain)
  const d0=save.dirt[id]||0;const nd=Math.min(1,d0+Math.abs(VEH.speed())*dt/9000*(1+R3.env().wet*2));if(Math.abs(nd-(VEH._dirtShown||0))>.01){R3.setDirt(nd);VEH._dirtShown=nd;}save.dirt[id]=nd;
  if(svc&&(!svc.zone||!inZone(svc.zone)||Math.abs(VEH.speed())>2)){if(svc.kind==='wash')R3.washFx(0);svc=null;showHint('Обслуживание прервано — вы уехали.',2,true);}
  if(svc){svc.t-=dt;if(svc.kind==='wash'){R3.washFx(1);const dd=Math.max(0,(save.dirt[id]||0)-dt*.5);save.dirt[id]=dd;R3.setDirt(dd);VEH._dirtShown=dd;}
    if(svc.kind==='gas'){VEH.fuel=Math.min(1,VEH.fuel+dt*.45);save.fuel[id]=VEH.fuel;}
    if(svc.t<=0){if(svc.kind==='wash'){R3.washFx(0);save.dirt[id]=0;R3.setDirt(0);showHint('Машина сияет!',2);}else{VEH.fuel=1;VEH.fuelWarned=false;showHint('Полный бак.',2);}svc=null;persist();}
    const b=$('actBtn');b.hidden=false;b.className='busy';b.textContent=svc?(svc.kind==='wash'?'Мойка…':'Заправка… '+Math.round(VEH.fuel*100)+'%'):'';if(!svc)b.hidden=true;return;}
  const slow=Math.abs(VEH.speed())<1.2;let z=null;if(!CH)for(const q of FW.zones)if(inZone(q)){z=q;break;}
  const b=$('actBtn');zoneCur=z&&slow?z:null;
  if(!zoneCur){b.hidden=true;return;}
  let txt='';const k=zoneCur.kind;
  if(k==='gas'){const cost=Math.ceil((1-VEH.fuel)*100*4);txt=VEH.fuel>.98?'Бак полный':'Заправить — '+fmtMoney(cost);}
  else if(k==='wash')txt=(save.dirt[id]||0)<.03?'Машина чистая':'Помыть — '+fmtMoney(150);
  else if(k==='garage')txt='Открыть гараж';else if(k==='dealer')txt='Автосалон';else if(k==='arena')txt='Испытания';
  b.hidden=false;b.className='';b.textContent=txt;}
$('actBtn').onclick=()=>{if(svc||!zoneCur)return;Snd.init();const id=curCar().id,k=zoneCur.kind;
  if(k==='gas'){if(VEH.fuel>.98)return;const cost=Math.ceil((1-VEH.fuel)*100*4);if(save.coins<cost){showHint('Не хватает денег на бензин.',2,true);return;}save.coins-=cost;svc={kind:'gas',t:(1-VEH.fuel)/.45+.2,zone:zoneCur};Snd.click();}
  else if(k==='wash'){if((save.dirt[id]||0)<.03)return;if(save.coins<150){showHint('Мойка стоит 150 ₽.',2,true);return;}save.coins-=150;svc={kind:'wash',t:3.2,zone:zoneCur};Snd.click();}
  else if(k==='garage'){openShop('free','garage');}else if(k==='dealer'){openShop('free','dealer');}
  else if(k==='arena'){openChallenges&&openChallenges('free');}
  persist();};
function respawnHere(){VEH.place(VEH.pos.x,VEH.pos.z,VEH.yaw);VEH.flipT=0;}
function updateFreeHud(){setT('hTime',fmtMoney(save.coins));
  const d=job?Math.hypot(job.st.x-P.x,job.st.z-P.y)/20:0;setT('hName',job?`Задание: парковка · ${d<1000?Math.round(d)+' м':(d/1000).toFixed(1)+' км'} · +${fmtMoney(job.reward)}`:'');
  const hp=Math.round(VEH.health*100);const el=$('hHp');if(el){el.style.setProperty('--hp',hp+'%');el.classList.toggle('low',hp<45);setT('hHpT',hp+'%');}}
/* GTA-style rotating radar */
function radarBase(){if(radarCv)return radarCv;const S=.06,E=FW.E;const c=document.createElement('canvas');c.width=c.height=Math.ceil(E*S)+40;const g=c.getContext('2d');
  g.fillStyle='#2f3a33';g.fillRect(0,0,c.width,c.height);g.translate(20,20);g.scale(S,S);
  g.fillStyle='#5b6068';g.fillRect(0,0,E,E);
  for(const b of FW.blocks){g.fillStyle=b.t==='park'?'#3f6b39':b.t==='lot'||b.t==='hq'||b.t==='gas'?'#6d7279':'#8b8f96';g.fillRect(b.x0+FW.SW*.5,b.z0+FW.SW*.5,b.x1-b.x0-FW.SW,b.z1-b.z0-FW.SW);}
  g.fillStyle='#b7bcc4';for(const b of FW.buildings)g.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
  radarCv=c;return c;}
function drawRadar(){const base=radarBase(),S=.06;const R=Math.min(80,vw*.17,vh*.15),cx=vw-R-14-(window.__safeR||0),cy=R+64;
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.fillStyle='rgba(10,12,14,.75)';ctx.fill();ctx.clip();
  ctx.translate(cx,cy);ctx.rotate(-P.a-Math.PI/2);const z=1.15;ctx.scale(z,z);ctx.drawImage(base,-(P.x*S+20),-(P.y*S+20));
  const pt=(x,y,col,r)=>{ctx.fillStyle=col;ctx.beginPath();ctx.arc((x-P.x)*S,(y-P.y)*S,r,0,TAU);ctx.fill();};
  for(const c of TRF.cars)pt(c.x,c.y,'#e8e8e8',1.6);
  if(gps&&gps.path){ctx.strokeStyle='#5fb8e6';ctx.lineWidth=4/z;ctx.lineJoin='round';ctx.beginPath();gps.path.forEach((q,i)=>{const a=(q[0]-P.x)*S,b=(q[1]-P.y)*S;i?ctx.lineTo(a,b):ctx.moveTo(a,b);});ctx.stroke();}
  ctx.restore();
  // job marker (clamped to the radar rim)
  const mark=(x,y,col,lbl)=>{const dx=(x-P.x)*S*z0,dy=(y-P.y)*S*z0;const a=Math.atan2(dy,dx)-P.a-Math.PI/2;const d=Math.min(R-8,Math.hypot(dx,dy));
    const mx=cx+Math.cos(a)*d,my=cy+Math.sin(a)*d;ctx.fillStyle=col;ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.beginPath();ctx.arc(mx,my,6,0,TAU);ctx.fill();ctx.stroke();
    ctx.fillStyle='#111';ctx.font='700 8px Manrope,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lbl,mx,my+.5);};
  const z0=1.15;const ZL={dealer:['#ffc629','С'],garage:['#5fb8e6','Г'],gas:['#3ddc84','Б'],wash:['#4fc3f7','М'],arena:['#ff8a3d','И']};
  for(const z of FW.zones){const q=ZL[z.kind];if(q)mark(z.x,z.z,q[0],q[1]);}
  if(job)mark(job.st.x,job.st.z,'#ffe066','P');
  ctx.save();ctx.translate(cx,cy);ctx.fillStyle='#3ddc84';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.closePath();ctx.fill();ctx.restore();
  ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.stroke();
  {const na=-P.a-Math.PI/2-Math.PI/2;const nx=cx+Math.cos(na)*(R-10),ny=cy+Math.sin(na)*(R-10);ctx.fillStyle='rgba(10,12,14,.85)';ctx.beginPath();ctx.arc(nx,ny,8,0,TAU);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='800 10px Manrope,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('С',nx,ny+.5);}}

/* ---------- Автопарк ---------- */
let shopFrom='menu',shopSel=null,shopTab='garage';
function openShop(from,tab){if(!R3){openGarage();return;}shopFrom=from||'menu';shopTab=tab||'garage';mode='shop';Snd.engine(0,0,false);Snd.screech(0);
  showOnly(null);$('hud').hidden=true;$('modal').hidden=true;$('carMenu').hidden=true;$('shop').hidden=false;shopSel=save.car;renderShop();}
function closeShop(){$('shop').hidden=true;if(shopFrom==='free'){
    // the chosen car may have changed: rebuild the vehicle at the Автопарк exit
    const sp=shopTab==='garage'&&FW.garageSpawn?FW.garageSpawn:FW.hq.spawn;VEH=makeVeh();VEH.useFuel=true;VEH.place(sp.x/20,sp.z/20,sp.a);syncP();mode='free';$('hud').hidden=false;R3.resetCam();hqLatch=true;R3.repairBody&&0;}
  else goMenu();}
function shopSpec(id){const o=Object.assign({},CAR[id],{color:save.paint[id]||CAR[id].color});if(save.rims[id])o.rim=save.rims[id];return o;}
function renderShop(){const id=shopSel,c=CAR[id],own=!!save.owned[id],u=carUp(id);R3.showroom(shopSpec(id));
  $('shCoins').textContent=fmtMoney(save.coins);$('shTitle').textContent=shopTab==='garage'?'Гараж':'Автосалон';
  document.querySelectorAll('#shTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===shopTab));
  const list=$('shList');list.innerHTML='';
  for(const k of CARS){if(shopTab==='garage'&&!save.owned[k.id])continue;const b=document.createElement('button');b.className='shc'+(k.id===id?' on':'')+(save.owned[k.id]?' own':'');
    b.innerHTML=`<small>${k.brand}</small><b>${k.model}</b><i>${save.owned[k.id]?(save.car===k.id?'В гараже · выбрана':'В гараже'):fmtMoney(PRICE[k.id])}</i>`;
    b.onclick=()=>{Snd.click();shopSel=k.id;renderShop();};list.appendChild(b);}
  const sp=PHYS.SPEC[id];const hp=save.hp[id]!==undefined?save.hp[id]:1;
  const pw=Math.round(sp[1]*(1+.16*u.eng)*1.36);const vmax=Math.round(Math.pow(sp[1]*1000*(1+.16*u.eng)/.42,1/3)*3.6*.92);
  const bar=(n,v,t)=>`<div class="st"><span>${n}</span><div class="bar"><i style="width:${Math.round(clamp(v,0,1)*100)}%"></i></div><b>${t}</b></div>`;
  let h=`<div class="shead2"><small>${c.brand}</small><h3>${c.model}</h3><p>${{hatch:'Хэтчбек',sedan:'Седан',wagon:'Универсал',sports:'Спорткупе',suv:'Внедорожник',ev:'Электромобиль',pickup:'Пикап',van:'Фургон',super:'Суперкар',limo:'Лимузин',mini:'Малолитражка'}[c.type]} · ${sp[0]} кг · ${{f:'передний',r:'задний',a:'полный'}[sp[2]]} привод</p></div>`;
  h+=`<div class="stats">${bar('Мощность',pw/950,pw+' л.с.')}${bar('Макс. скорость',vmax/380,vmax+' км/ч')}${bar('Сцепление',(1.05+.08*u.tyr)/1.4,'')}${bar('Габарит',(c.L-60)/70,(c.L/20).toFixed(1)+' м')}</div>`;
  if(own&&shopTab==='dealer'){h+=`<div class="acts"><span class="chosen">Уже в вашем гараже</span><button class="btn" id="shToGar">Открыть в гараже</button></div>`;}
  else if(own){h+='<div class="sect">Тюнинг</div><div class="upg">';
    for(const[k,n,d]of UPG){const l=u[k];const cost=l<3?upCost(id,k,l):0;
      h+=`<div class="ur"><div><b>${n}</b><small>${d}</small></div><div class="pips">${[0,1,2].map(i=>`<i class="${i<l?'on':''}"></i>`).join('')}</div>${l<3?`<button class="ub" data-u="${k}" ${save.coins<cost?'disabled':''}>${fmtMoney(cost)}</button>`:'<span class="max">MAX</span>'}</div>`;}
    h+='</div><div class="sect">Покраска</div><div class="sw">';
    for(const col of PAINT_LIST)h+=`<button class="swc${(save.paint[id]||c.color)===col?' on':''}" data-c="${col}" style="--c:${col}" aria-label="Цвет ${col}"></button>`;
    h+=`</div><p class="note">Покраска бесплатная.</p>`;
    {const rim=Object.assign({},R3.defRim(c.type),save.rims[id]||{});
      h+='<div class="sect">Диски и колёса</div><div class="rimrow"><span>Стиль</span><div class="seg">'+R3.RIM_STYLES.map((n,i)=>`<button class="rb${rim.style===i?' on':''}" data-rs="${i}">${n}</button>`).join('')+'</div></div>';
      h+='<div class="rimrow"><span>Цвет</span><div class="sw sw6">'+R3.RIM_COLORS.map(([c2,n])=>`<button class="swc${rim.color===c2?' on':''}" data-rc="${c2}" style="--c:${c2}" aria-label="${n}" title="${n}"></button>`).join('')+'</div></div>';
      h+='<div class="rimrow"><span>Размер</span><div class="seg">'+R3.RIM_SIZES.map((n,i)=>`<button class="rb${rim.size===i?' on':''}" data-rz="${i}">${n}</button>`).join('')+'</div></div><p class="note">Смена стиля — 500 ₽, размера — 300 ₽, цвета — 150 ₽.</p>';}
    if(hp<.995){const rc=Math.round((1-hp)*2400/50)*50+100;h+=`<div class="sect">Кузов: ${Math.round(hp*100)}%</div><button class="btn wide" id="shRepair" ${save.coins<rc?'disabled':''}>Отремонтировать — ${fmtMoney(rc)}</button>`;}
    h+=`<div class="acts">${save.car===id?'<span class="chosen">Эта машина выбрана</span>':'<button class="btn primary" id="shPick">Выбрать</button>'}<button class="btn" id="shGo">${shopFrom==='free'?'Выехать в город':'Поехать в город'}</button></div>`;}
  else{const pr=PRICE[id];h+=`<div class="acts"><button class="btn primary" id="shBuy" ${save.coins<pr?'disabled':''}>Купить за ${fmtMoney(pr)}</button></div>${save.coins<pr?`<p class="note">Не хватает ${fmtMoney(pr-save.coins)}. Деньги дают задания на парковку в городе и уровни парковки.</p>`:''}`;}
  $('shPanel').innerHTML=h;
  $('shPanel').querySelectorAll('.ub').forEach(b=>b.onclick=()=>{const k=b.dataset.u,l=u[k],cost=upCost(id,k,l);if(save.coins<cost)return;save.coins-=cost;u[k]=l+1;persist();Snd.win();renderShop();});
  $('shPanel').querySelectorAll('.swc[data-c]').forEach(b=>b.onclick=()=>{save.paint[id]=b.dataset.c;persist();Snd.click();renderShop();});
  const rimSet=(k,v,cost)=>{const rim=Object.assign({},R3.defRim(CAR[id].type),save.rims[id]||{});if(rim[k]===v)return;if(save.coins<cost){showHint('Не хватает денег.',1.5,true);Snd.beep(220,.1,.05);return;}
    save.coins-=cost;rim[k]=v;save.rims[id]=rim;persist();Snd.win();renderShop();};
  $('shPanel').querySelectorAll('[data-rs]').forEach(b=>b.onclick=()=>rimSet('style',+b.dataset.rs,500));
  $('shPanel').querySelectorAll('[data-rz]').forEach(b=>b.onclick=()=>rimSet('size',+b.dataset.rz,300));
  $('shPanel').querySelectorAll('[data-rc]').forEach(b=>b.onclick=()=>rimSet('color',b.dataset.rc,150));
  const q=s=>$('shPanel').querySelector(s);
  if(q('#shToGar'))q('#shToGar').onclick=()=>{shopTab='garage';Snd.click();renderShop();};
  if(q('#shBuy'))q('#shBuy').onclick=()=>{const pr=PRICE[id];if(save.coins<pr)return;save.coins-=pr;save.owned[id]=true;save.car=id;lvKey='';persist();Snd.win();renderShop();};
  if(q('#shPick'))q('#shPick').onclick=()=>{save.car=id;lvKey='';persist();Snd.click();renderShop();};
  if(q('#shRepair'))q('#shRepair').onclick=()=>{const rc=Math.round((1-hp)*2400/50)*50+100;if(save.coins<rc)return;save.coins-=rc;save.hp[id]=1;if(VEH&&save.car===id)VEH.health=1;R3.repairBody();persist();Snd.win();renderShop();};
  if(q('#shGo'))q('#shGo').onclick=()=>{Snd.click();save.car=id;persist();if(shopFrom==='free')closeShop();else{$('shop').hidden=true;startFree();}};
}
$('shBack').onclick=()=>{Snd.click();closeShop();};
document.querySelectorAll('#shTabs button').forEach(b=>b.onclick=()=>{shopTab=b.dataset.tab;Snd.click();if(shopTab==='garage'&&!save.owned[shopSel])shopSel=save.car;renderShop();});

let driftT=null;
function showDrift(v,msg){const el=$('drift');if(!el)return;clearTimeout(driftT);
  if(v<=0&&!msg){el.hidden=true;return;}el.hidden=false;el.innerHTML=msg?`<b>${Math.round(v)}</b><small>${msg}</small>`:`<b>${Math.round(v)}</b><small>ДРИФТ</small>`;el.classList.toggle('done',!!msg);
  if(msg)driftT=setTimeout(()=>{el.hidden=true;},1800);}
