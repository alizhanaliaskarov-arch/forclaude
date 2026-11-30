/* ================= driving UI: gauges, touch wheel, gears, car actions, settings ================= */
const ST=save.settings=Object.assign({ctrl:'buttons',trans:'auto',tod:'auto',weather:'auto',gfx:(window.matchMedia&&matchMedia('(pointer:coarse)').matches)?'med':'high',vol:.8},save.settings||{});
const carState={doors:false,hood:false,trunk:false,hazard:false,lights:'auto'};
function applySettings(){
  document.body.classList.toggle('manual',ST.trans==='manual');
  $('steerBtns').hidden=ST.ctrl==='wheel';$('swheel').hidden=ST.ctrl!=='wheel';
  if(VEH){VEH.gearMode=ST.trans;if(ST.trans==='manual'&&VEH.mg<1&&!VEH.rev)VEH.mg=1;}
  Snd.vol=ST.vol;Snd.setOn(save.sound);
  if(R3){R3.setQuality&&R3.setQuality(ST.gfx);R3.setEnv&&R3.setEnv(ST.tod,ST.weather);}
  persist();}
/* ---------- gauge ---------- */
let gaugeT=0;
function drawGauge(dt){gaugeT-=dt;if(gaugeT>0)return;gaugeT=1/30;
  const c=$('gauge');if(!c||c.offsetParent===null&&!c.clientWidth)return;const S=c.clientWidth,d=Math.min(2.5,window.devicePixelRatio||1);
  if(c.width!==Math.round(S*d)){c.width=c.height=Math.round(S*d);}
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,S,S);
  const cx=S/2,cy=S/2,R=S/2-4;
  const red=VEH?VEH.redline:7000,maxR=Math.ceil((red+500)/1000)*1000;const rpm=VEH?VEH.rpm:900+Math.abs(P?P.v:0)*12;
  const a0=Math.PI*.75,sw=Math.PI*1.5,ang=r=>a0+clamp(r/maxR,0,1)*sw;
  // dial
  const bg=g.createRadialGradient(cx,cy*.8,R*.1,cx,cy,R);bg.addColorStop(0,'rgba(34,38,44,.92)');bg.addColorStop(1,'rgba(10,11,13,.92)');
  g.fillStyle=bg;g.beginPath();g.arc(cx,cy,R,0,TAU);g.fill();g.strokeStyle='rgba(255,255,255,.12)';g.lineWidth=1.5;g.stroke();
  // red zone
  g.strokeStyle='rgba(255,60,48,.85)';g.lineWidth=S*.045;g.beginPath();g.arc(cx,cy,R*.86,ang(red*.9),ang(maxR));g.stroke();
  // live rpm arc
  const rg=g.createLinearGradient(0,S,S,0);rg.addColorStop(0,'#3ddc84');rg.addColorStop(.6,'#ffc629');rg.addColorStop(1,'#ff4b3e');
  g.strokeStyle=rg;g.lineWidth=S*.03;g.beginPath();g.arc(cx,cy,R*.93,a0,ang(rpm));g.stroke();
  // ticks + numbers
  g.fillStyle='#d9dde2';g.font=`700 ${Math.round(S*.075)}px Manrope,sans-serif`;g.textAlign='center';g.textBaseline='middle';
  for(let r=0;r<=maxR;r+=500){const a=ang(r),big=r%1000===0;g.strokeStyle=r>=red*.9?'#ff6a5e':'rgba(255,255,255,.7)';g.lineWidth=big?2:1;
    g.beginPath();g.moveTo(cx+Math.cos(a)*R*(big?.72:.77),cy+Math.sin(a)*R*(big?.72:.77));g.lineTo(cx+Math.cos(a)*R*.82,cy+Math.sin(a)*R*.82);g.stroke();
    if(big&&S>110)g.fillText(String(r/1000),cx+Math.cos(a)*R*.6,cy+Math.sin(a)*R*.6);}
  // needle
  const na=ang(rpm);g.strokeStyle='#ff4b3e';g.lineWidth=S*.022;g.lineCap='round';g.beginPath();g.moveTo(cx-Math.cos(na)*R*.12,cy-Math.sin(na)*R*.12);g.lineTo(cx+Math.cos(na)*R*.8,cy+Math.sin(na)*R*.8);g.stroke();
  g.fillStyle='#2a2e35';g.beginPath();g.arc(cx,cy,S*.05,0,TAU);g.fill();
  // speed
  const kmh=Math.round(Math.abs(P?P.v:0)/20*3.6);
  g.fillStyle='#fff';g.font=`400 ${Math.round(S*.2)}px "Russo One",sans-serif`;g.fillText(String(kmh),cx,cy+S*.17);
  g.fillStyle='#99a0aa';g.font=`700 ${Math.round(S*.06)}px Manrope,sans-serif`;g.fillText('км/ч',cx,cy+S*.3);
  // gear
  const gl=VEH?(VEH.gearMode==='manual'?VEH.gearNum:(VEH.rev?'R':'D'+(VEH.ev?'':VEH.gearNum))):(P&&P.gear)||'D';
  g.fillStyle=gl==='R'?'#ff4b3e':gl==='N'?'#ffc629':'#3ddc84';g.font=`400 ${Math.round(S*.12)}px "Russo One",sans-serif`;g.fillText(gl,cx,cy-S*.12);
  g.fillStyle='#99a0aa';g.font=`700 ${Math.round(S*.05)}px Manrope,sans-serif`;g.fillText('×1000 об/мин',cx,cy-S*.27);
  // fuel + body bars
  if(VEH&&S>100){const bw=S*.2,by=cy+S*.39;
    const bar=(x,v,col,lbl)=>{g.fillStyle='rgba(255,255,255,.12)';g.fillRect(x,by,bw,4);g.fillStyle=col;g.fillRect(x,by,bw*clamp(v,0,1),4);g.fillStyle='#99a0aa';g.font=`700 ${Math.round(S*.045)}px Manrope,sans-serif`;g.fillText(lbl,x+bw/2,by+10);};
    bar(cx-bw-6,VEH.useFuel?VEH.fuel:1,VEH.fuel<.15&&VEH.useFuel?'#ff4b3e':'#ffc629','ТОПЛИВО');bar(cx+6,VEH.health,VEH.health<.45?'#ff4b3e':'#3ddc84','КУЗОВ');}
  // parking sensors
  const sl=d=>d<12?3:d<26?2:d<46?1:0;const fl=sl(sensor.f),rl=sl(sensor.r);const sc=['','#3ddc84','#ffb020','#ff3b30'];
  if(fl){g.fillStyle=sc[fl];g.fillRect(cx-S*.12,S*.06,S*.24,3);}if(rl){g.fillStyle=sc[rl];g.fillRect(cx-S*.12,S-S*.06,S*.24,3);}
}
/* ---------- touch steering wheel ---------- */
let wheelAng=0,wheelHeld=false;
(function(){const el=$('swheel');let last=0,pid=null;
  const angAt=e=>{const r=el.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2));};
  el.addEventListener('pointerdown',e=>{e.preventDefault();Snd.init();pid=e.pointerId;try{el.setPointerCapture(pid);}catch(_){}last=angAt(e);wheelHeld=true;});
  el.addEventListener('pointermove',e=>{if(e.pointerId!==pid)return;const a=angAt(e);let d=a-last;d=Math.atan2(Math.sin(d),Math.cos(d));last=a;wheelAng=clamp(wheelAng+d,-2.6,2.6);});
  const up=e=>{if(e.pointerId!==pid)return;pid=null;wheelHeld=false;};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up);})();
function stepWheel(dt){if(ST.ctrl!=='wheel'){input.steerAxis=undefined;return;}if(!wheelHeld)wheelAng*=Math.exp(-dt*7);input.steerAxis=wheelAng/2.6;
  const sv=$('swheel').firstElementChild;if(sv)sv.style.transform=`rotate(${wheelAng}rad)`;}
/* ---------- gears, lights, horn, car actions ---------- */
function gearShift(d){if(!VEH)return;if(VEH.gearMode==='manual'){if(VEH.shift(d))Snd.click();else Snd.beep(220,.08,.05);}}
function toggleDR(){if(!VEH)return;if(Math.abs(VEH.speed())>1){showHint('Сначала остановитесь.',1.5,true);return;}VEH.rev=!VEH.rev;Snd.click();}
$('gUp').onclick=()=>gearShift(1);$('gDn').onclick=()=>gearShift(-1);$('gDR').onclick=toggleDR;
function cycleLights(){carState.lights=carState.lights==='auto'?'on':carState.lights==='on'?'off':'auto';
  $('bLights').classList.toggle('on',carState.lights==='on');showHint({auto:'Фары: авто',on:'Фары: включены',off:'Фары: выключены'}[carState.lights],1.2);Snd.click();}
$('bLights').onclick=cycleLights;
$('bHorn').addEventListener('pointerdown',e=>{e.preventDefault();Snd.init();Snd.horn();});
$('bCar').onclick=()=>{Snd.click();const m=$('carMenu');m.hidden=!m.hidden;syncCarMenu();};
function syncCarMenu(){$('carMenu').querySelectorAll('button').forEach(b=>b.classList.toggle('on',!!carState[b.dataset.act]));}
$('carMenu').querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=b.dataset.act;if(k==='horn'){Snd.init();Snd.horn();return;}
  if(k!=='hazard'&&VEH&&Math.abs(VEH.speed())>1){showHint('Остановитесь, чтобы открыть.',1.5,true);return;}
  carState[k]=!carState[k];Snd.click();syncCarMenu();});
/* ---------- settings screen ---------- */
const SET_ROWS=[
  ['ctrl','Руль на сенсорном экране','Кнопки ◀ ▶ или руль, который вращают пальцем',[['buttons','Кнопки'],['wheel','Руль']]],
  ['trans','Коробка передач','Механика: передачи кнопками + / − (клавиши E и Q)',[['auto','Автомат'],['manual','Механика']]],
  ['tod','Время суток','«Авто» — сутки проходят за 24 минуты',[['auto','Авто'],['morning','Утро'],['day','День'],['sunset','Закат'],['night','Ночь']]],
  ['weather','Погода','В дождь дорога мокрая и скользкая',[['auto','Авто'],['clear','Ясно'],['cloudy','Облачно'],['rain','Дождь'],['fog','Туман']]],
  ['gfx','Графика','Ниже — быстрее на слабых телефонах',[['low','Низкая'],['med','Средняя'],['high','Высокая']]]];
let setFrom='menu';
function openSettings(from){setFrom=from||'menu';showOnly(null);$('settings').hidden=false;$('modal').hidden=true;renderSettings();}
function renderSettings(){const L=$('setList');L.innerHTML='';
  for(const[k,t,sub,opts]of SET_ROWS){const r=document.createElement('div');r.className='srow';
    r.innerHTML=`<b>${t}</b><small>${sub}</small><div class="seg">${opts.map(([v,n])=>`<button data-v="${v}" class="${ST[k]===v?'on':''}">${n}</button>`).join('')}</div>`;
    r.querySelectorAll('button').forEach(b=>b.onclick=()=>{ST[k]=b.dataset.v;Snd.click();applySettings();renderSettings();});L.appendChild(r);}
  const v=document.createElement('div');v.className='srow';v.innerHTML=`<b>Громкость</b><input type="range" id="setVol" min="0" max="1" step=".05" value="${ST.vol}" aria-label="Громкость">`;
  v.querySelector('input').oninput=e=>{ST.vol=+e.target.value;save.sound=ST.vol>0;applySettings();};L.appendChild(v);}
$('setBack').onclick=()=>{Snd.click();$('settings').hidden=true;if(setFrom==='pause'){showPause(true);}else goMenu();};
$('bSettings').onclick=()=>{Snd.init();Snd.click();openSettings('menu');};
document.body.classList.toggle('r3',!!R3);
applySettings();
let rotTipShown=false;function rotateTip(){if(rotTipShown||!document.body.classList.contains('touch'))return;if(window.innerHeight>window.innerWidth*1.1){rotTipShown=true;showHint('Совет: поверните телефон горизонтально — так удобнее рулить.',4);}}
