/* ================= 3D renderer (three.js) ================= */
const R3=(function(){try{return(function(){
const T=window.THREE;if(!T)return null;
const glc=document.getElementById('gl');
let ren;
try{ren=new T.WebGLRenderer({canvas:glc,antialias:true,powerPreference:'high-performance'});}catch(e){return null;}
if(!ren||!ren.getContext())return null;
glc.addEventListener('webglcontextlost',e=>{e.preventDefault();if(window.__onGLLost)window.__onGLLost();},false);
const mobile=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent))||!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
ren.outputEncoding=T.sRGBEncoding;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=1.05;
ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
const MAXANI=ren.capabilities.getMaxAnisotropy();
const scene=new T.Scene();
const cam=new T.PerspectiveCamera(52,1,3,14000);
const hemi=new T.HemisphereLight(0xcfe0ff,0x6b5a48,.6);scene.add(hemi);
const sun=new T.DirectionalLight(0xffd6a8,2.5);sun.castShadow=true;
const SM=mobile?1024:2048;sun.shadow.mapSize.set(SM,SM);
Object.assign(sun.shadow.camera,{left:-450,right:450,top:450,bottom:-450,near:50,far:5000});
sun.shadow.bias=-.0006;sun.shadow.normalBias=.9;
scene.add(sun,sun.target);
const SUN_DIR=new T.Vector3(-.55,.6,-.83).normalize();
const pmrem=new T.PMREMGenerator(ren);
const M=20; // world units per metre
const C=h=>new T.Color(h).convertSRGBToLinear();
const ENVS={night:0,wet:0,tod:15,mode:'day'};

/* ---------- canvas textures ---------- */
function canvas(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);return c;}
function tex(c,rep){const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=MAXANI;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;}return t;}
function noise(g,w,h,base,amp,n,seed){g.fillStyle=base;g.fillRect(0,0,w,h);const r=mulberry32(seed||1);for(let i=0;i<n;i++){const v=r()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${r()*amp})`;g.fillRect(r()*w,r()*h,1+r()*2,1+r()*2);}}
const TX={};
TX.concrete=tex(canvas(256,256,(g,w,h)=>{noise(g,w,h,'#a9a69f',.12,6000,3);g.strokeStyle='rgba(0,0,0,.12)';g.beginPath();g.moveTo(0,1);g.lineTo(w,1);g.stroke();}),true);
TX.darkcon=tex(canvas(256,256,(g,w,h)=>{noise(g,w,h,'#5d5f63',.12,6000,4);}),true);
TX.barrier=tex(canvas(128,32,(g,w,h)=>{g.fillStyle='#f2f0ea';g.fillRect(0,0,w,h);g.fillStyle='#cf3426';g.fillRect(0,0,w/2,h);g.fillStyle='rgba(0,0,0,.12)';g.fillRect(0,h-4,w,4);}),true);
TX.hazard=tex(canvas(64,64,(g,w,h)=>{g.fillStyle='#151515';g.fillRect(0,0,w,h);g.fillStyle='#e8c53a';for(let i=-64;i<128;i+=32){g.beginPath();g.moveTo(i,0);g.lineTo(i+16,0);g.lineTo(i+16-64,64);g.lineTo(i-64,64);g.fill();}}),true);
TX.cone=tex(canvas(32,64,(g,w,h)=>{g.fillStyle='#ff6414';g.fillRect(0,0,w,h);g.fillStyle='#f4f4f4';g.fillRect(0,20,w,10);g.fillRect(0,38,w,7);}),false);
function facade(seed,lit){const r=mulberry32(seed);return canvas(256,256,(g,w,h)=>{
  g.fillStyle=lit?'#000':'#ffffff';g.fillRect(0,0,w,h);
  for(let y=0;y<8;y++)for(let x=0;x<6;x++){const X=8+x*41,Y=6+y*31;
    if(lit){if(r()<.22){g.fillStyle=['#ffd391','#ffe7b8','#ffc070','#cfe6ff'][r()*4|0];g.fillRect(X,Y,31,21);}}
    else{const q=g.createLinearGradient(X,Y,X+31,Y+21);q.addColorStop(0,'#2a3a4c');q.addColorStop(1,'#56708a');g.fillStyle=q;g.fillRect(X,Y,31,21);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(X,Y+19,31,3);}}});}
TX.fac=tex(facade(7,false),true);TX.facLit=tex(facade(7,true),true);
TX.roof=tex(canvas(128,128,(g,w,h)=>{noise(g,w,h,'#6b6863',.18,3000,9);}),true);
const GLOW=tex(canvas(64,64,(g,w,h)=>{const q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.25,'rgba(255,255,255,.55)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);
function glowSprite(color,size,op){const m=new T.SpriteMaterial({map:GLOW,color,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:op===undefined?1:op});const s=new T.Sprite(m);s.scale.set(size,size,1);return s;}

/* ---------- environment / sky ---------- */
function envMap(kind){const c=canvas(512,256,(g,w,h)=>{
  if(kind==='garage'){g.fillStyle='#16171a';g.fillRect(0,0,w,h);g.fillStyle='#fff3d6';for(let i=0;i<8;i++)for(let j=0;j<3;j++)g.fillRect(i*64+12,20+j*28,34,5);g.fillStyle='#2b2c30';g.fillRect(0,h/2,w,h/2);return;}
  const q=g.createLinearGradient(0,0,0,h/2);q.addColorStop(0,'#2d5ea8');q.addColorStop(.7,'#9fb7cf');q.addColorStop(1,'#f2c08c');g.fillStyle=q;g.fillRect(0,0,w,h/2);
  const s=g.createRadialGradient(80,104,0,80,104,70);s.addColorStop(0,'rgba(255,250,230,1)');s.addColorStop(.15,'rgba(255,220,160,.8)');s.addColorStop(1,'rgba(255,200,140,0)');g.fillStyle=s;g.fillRect(0,0,w,h/2);
  const r=mulberry32(5);g.fillStyle='#3b3f48';for(let x=0;x<w;){const bw=6+r()*18,bh=4+r()*22;g.fillRect(x,h/2-bh,bw,bh);x+=bw+1;}
  const q2=g.createLinearGradient(0,h/2,0,h);q2.addColorStop(0,'#5d5953');q2.addColorStop(1,'#2e2d2b');g.fillStyle=q2;g.fillRect(0,h/2,w,h/2);});
  const t=new T.CanvasTexture(c);t.mapping=T.EquirectangularReflectionMapping;t.encoding=T.sRGBEncoding;
  const rt=pmrem.fromEquirectangular(t);t.dispose();return rt.texture;}
function envSky(top,mid,hor,sunX,sunCol,lights){const c=canvas(512,256,(g,w,h)=>{
  const q=g.createLinearGradient(0,0,0,h/2);q.addColorStop(0,top);q.addColorStop(.7,mid);q.addColorStop(1,hor);g.fillStyle=q;g.fillRect(0,0,w,h/2);
  if(sunCol){const s=g.createRadialGradient(sunX,104,0,sunX,104,70);s.addColorStop(0,sunCol);s.addColorStop(1,'rgba(255,200,140,0)');g.fillStyle=s;g.fillRect(0,0,w,h/2);}
  const r=mulberry32(5);for(let x=0;x<w;){const bw=6+r()*18,bh=4+r()*22;g.fillStyle=lights?'#0a0d14':'#3b3f48';g.fillRect(x,h/2-bh,bw,bh);
    if(lights)for(let k=0;k<4;k++){g.fillStyle='rgba(255,210,140,.9)';g.fillRect(x+r()*bw,h/2-r()*bh,1.5,1.5);}x+=bw+1;}
  const q2=g.createLinearGradient(0,h/2,0,h);q2.addColorStop(0,lights?'#1a1a1e':'#5d5953');q2.addColorStop(1,lights?'#08080a':'#2e2d2b');g.fillStyle=q2;g.fillRect(0,h/2,w,h/2);});
  const t=new T.CanvasTexture(c);t.mapping=T.EquirectangularReflectionMapping;t.encoding=T.sRGBEncoding;const rt=pmrem.fromEquirectangular(t);t.dispose();return rt.texture;}
const ENV={day:envMap('day'),garage:envMap('garage'),noon:envSky('#2a66c4','#8fbbea','#d7e7f5',120,'rgba(255,255,240,1)'),
  sunset:envSky('#2b4a8c','#d4987c','#ff9e5a',80,'rgba(255,200,120,1)'),night:envSky('#04070f','#0b1428','#1b2846',0,null,true),grey:envSky('#7d8794','#9aa3ae','#b7bdc4',0,null)};
const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
  uniforms:{top:{value:new T.Color('#2c5aa0')},mid:{value:new T.Color('#a9bfd6')},hor:{value:new T.Color('#f4bf86')},sunDir:{value:SUN_DIR},sunVis:{value:1},moonDir:{value:new T.Vector3(.4,.6,.5).normalize()},moonVis:{value:0},
    cloud:{value:.25},cloudCol:{value:new T.Color('#ffffff')},time:{value:0},lin:{value:0}},
  vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform vec3 top;uniform vec3 mid;uniform vec3 hor;uniform vec3 sunDir;uniform float sunVis;uniform vec3 moonDir;uniform float moonVis;uniform float cloud;uniform vec3 cloudCol;uniform float time;uniform float lin;varying vec3 vD;
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*nz(p);p*=2.03;a*=.5;}return v;}
void main(){vec3 d=normalize(vD);float h=d.y;vec3 c=h>0.18?mix(mid,top,clamp((h-.18)/.6,0.,1.)):mix(hor,mid,clamp(h/.18,0.,1.));if(h<0.)c=hor*.85;
float s=max(dot(d,normalize(sunDir)),0.);c+=vec3(1.,.85,.6)*(pow(s,600.)*4.+pow(s,12.)*.35)*sunVis;
float m=max(dot(d,normalize(moonDir)),0.);c+=vec3(.85,.9,1.)*(smoothstep(.9994,.9997,m)*1.2+pow(m,40.)*.08)*moonVis;
if(h>0.){vec2 uv=d.xz/(h+.12)*1.4+vec2(time*.01,time*.004);float n=fbm(uv);float cov=smoothstep(1.-cloud*.95,1.05-cloud*.6,n+cloud*.25);float fade=smoothstep(0.,.25,h);
  vec3 cc=cloudCol*(.75+.35*fbm(uv*2.+3.))+vec3(1.,.8,.6)*pow(s,6.)*.4*sunVis;c=mix(c,cc,cov*fade*.95);}
if(lin>.5)c=pow(max(c,0.),vec3(2.2));gl_FragColor=vec4(c,1.);}`});
const sky=new T.Mesh(new T.SphereGeometry(9000,32,16),skyMat);scene.add(sky);
// stars
const stars=(()=>{const N=1400,p=new Float32Array(N*3),r=mulberry32(77);for(let i=0;i<N;i++){const a=r()*TAU,y=.08+r()*.92,rr=Math.sqrt(1-y*y);p.set([Math.cos(a)*rr*8500,y*8500,Math.sin(a)*rr*8500],i*3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));return new T.Points(g,new T.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,fog:false}));})();
scene.add(stars);
// rain streaks around the camera
const RAIN=(()=>{const N=1800,p=new Float32Array(N*6),r=mulberry32(9);const B=700;const sd=[];for(let i=0;i<N;i++){sd.push([r()*2*B-B,r()*500,r()*2*B-B]);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));const m=new T.LineSegments(g,new T.LineBasicMaterial({color:0xaab4c2,transparent:true,opacity:0,depthWrite:false}));m.frustumCulled=false;scene.add(m);
  return{m,step(dt,cx,cy,cz,on){m.visible=on>0.02;if(!m.visible)return;m.material.opacity=.38*on;for(let i=0;i<N;i++){const q=sd[i];q[1]-=dt*900;if(q[1]<-60)q[1]+=560;
      const x=cx+((q[0]-cx)%B+B*3)%(2*B)-B,z=cz+((q[2]-cz)%B+B*3)%(2*B)-B,y=cy-200+q[1];p.set([x,y,z,x+3,y+26,z+1],i*6);}g.attributes.position.needsUpdate=true;}};})();
/* ---------- time of day & weather ---------- */
const NIGHT=['#9db3e6',.55,'#3a4f7a','#1a1d24',.42,'#04070f','#0b1428','#1b2846','#0d1424',1.3,1];
const KF=[[0,NIGHT],[5.2,NIGHT],
  [6.4,['#ff9d6b',.9,'#7d8fb5','#4a3f38',.35,'#24375f','#a07d86','#ff9a6a','#c78f7a',1,.5]],[8,['#ffe2b8',2.2,'#c3d6f2','#62574c',.55,'#3168b5','#9cc0e6','#f2dcc4','#d6dee6',.95,0]],
  [12.5,['#fff6e8',2.7,'#d2e4ff','#6b5f50',.65,'#2a66c4','#8fbbea','#d7e7f5','#c8d8e8',.9,0]],[16.5,['#ffe4bf',2.5,'#cfe0ff','#6b5a48',.6,'#2d5fae','#a3c0de','#f1cfa6','#d9c8b0',.92,0]],
  [18.6,['#ff9a52',2.1,'#b9c4e0','#6b4e3c',.5,'#2b4a8c','#d4987c','#ff9e5a','#e0a27a',.95,.08]],[19.8,['#ff6a4a',.8,'#5e6a96','#3b2e2a',.35,'#121c40','#5a4870','#d2705e','#7d5a64',1,.6]],
  [21,NIGHT],[24,NIGHT]];
const TODS={morning:7.4,day:13,sunset:18.7,night:23.2};
const ENVSET={tod:'auto',weather:'auto',hour:16.8,wTarget:{cloud:.25,rain:0,fog:0},w:{cloud:.25,rain:0,fog:0},wTimer:0,cur:'auto-clear',envKey:''};
const _ca=new T.Color(),_cb=new T.Color();
function setEnv(tod,weather){ENVSET.tod=tod||'auto';ENVSET.weather=weather||'auto';if(ENVSET.tod!=='auto')ENVSET.hour=TODS[ENVSET.tod];pickWeather(ENVSET.weather==='auto'?null:ENVSET.weather,true);}
function pickWeather(k,instant){if(!k){const r=Math.random();k=r<.5?'clear':r<.75?'cloudy':r<.9?'rain':'fog';}ENVSET.cur=k;
  ENVSET.wTarget={clear:{cloud:.22,rain:0,fog:0},cloudy:{cloud:.8,rain:0,fog:.15},rain:{cloud:1,rain:1,fog:.35},fog:{cloud:.6,rain:0,fog:1}}[k];if(instant)Object.assign(ENVSET.w,ENVSET.wTarget);ENVSET.wTimer=200+Math.random()*160;}
function updateEnv(dt,outdoor){if(ENVSET.tod==='auto')ENVSET.hour=(ENVSET.hour+dt/60)%24;
  if(ENVSET.weather==='auto'){ENVSET.wTimer-=dt;if(ENVSET.wTimer<=0)pickWeather(null);}
  for(const k in ENVSET.w)ENVSET.w[k]+=(ENVSET.wTarget[k]-ENVSET.w[k])*Math.min(1,dt*.15);
  if(!outdoor){ENVS.night=0;ENVS.wet=0;RAIN.step(dt,0,0,0,0);stars.material.opacity=0;return;}
  const h=ENVSET.hour;let i=0;while(i<KF.length-2&&h>=KF[i+1][0])i++;const A=KF[i],B=KF[i+1],t=sstep((h-A[0])/(B[0]-A[0]));
  const col=(j,o)=>{_ca.set(A[1][j]);_cb.set(B[1][j]);o.copy(_ca).lerp(_cb,t);return o;};const num=j=>A[1][j]+(B[1][j]-A[1][j])*t;
  const w=ENVSET.w,dim=1-.55*w.cloud-.15*w.rain;
  const el=Math.sin((h-6.6)/13*Math.PI)*1.1,az=(h/24)*TAU+.6;const day=el>-.02;
  if(day)SUN_DIR.set(Math.cos(az)*Math.cos(el),Math.max(.06,Math.sin(el)),Math.sin(az)*Math.cos(el)).normalize();
  else SUN_DIR.set(-Math.cos(az)*.7,.62,-Math.sin(az)*.7).normalize();
  col(0,sun.color);sun.color.convertSRGBToLinear();sun.intensity=num(1)*dim;
  col(2,hemi.color);hemi.color.convertSRGBToLinear();col(3,hemi.groundColor);hemi.groundColor.convertSRGBToLinear();hemi.intensity=num(4)*(1+.25*w.cloud);
  const grey=_cb.set('#8d96a3');col(5,skyMat.uniforms.top.value).lerp(grey,w.cloud*.55*(1-num(10)));col(6,skyMat.uniforms.mid.value).lerp(grey,w.cloud*.5*(1-num(10)));col(7,skyMat.uniforms.hor.value).lerp(grey,w.cloud*.45*(1-num(10)));
  skyMat.uniforms.sunVis.value=day?1-w.cloud*.8:0;skyMat.uniforms.moonVis.value=day?0:1-w.cloud*.9;skyMat.uniforms.moonDir.value.copy(day?SUN_DIR:SUN_DIR);
  skyMat.uniforms.cloud.value=w.cloud;skyMat.uniforms.time.value+=dt;const n=num(10);skyMat.uniforms.cloudCol.value.set(n>.5?'#2a3040':'#f2f2f0').lerp(_ca.set(A[1][7]),.25).multiplyScalar(1-.45*w.rain);
  if(scene.fog){col(8,scene.fog.color).lerp(_ca.set('#9aa3ad'),w.cloud*.4*(1-n)+w.fog*.5*(1-n));scene.fog.color.convertSRGBToLinear();
    const far=lerp(11000,2600,w.fog)*lerp(1,.6,w.rain);scene.fog.far=far;scene.fog.near=far*.22;}
  ren.toneMappingExposure=num(9);ENVS.night=Math.max(n,w.rain*.35,w.cloud*.15);ENVS.wet=w.rain;ENVS.hour=h;
  stars.material.opacity=Math.max(0,n-.3)*(1-w.cloud);
  const ek=n>.6?'night':(h>17.5&&h<20.5)||(h>5.5&&h<7.5)?'sunset':w.cloud>.6?'grey':'noon';if(ek!==ENVSET.envKey){ENVSET.envKey=ek;scene.environment=ENV[ek];needCapture=true;}
  // world materials
  if(MW.road){const wet=w.rain;const wantR=wet>.12?TX.aR:null;if(MW.road.roughnessMap!==wantR){MW.road.roughnessMap=wantR;MW.road.needsUpdate=true;}MW.road.roughness=lerp(.93,.55,wet);MW.road.color.setScalar(lerp(1,.62,wet));MW.road.envMapIntensity=lerp(1,2.2,wet);
    MW.walk.roughness=lerp(.9,.45,wet);MW.walk.color.setScalar(lerp(1,.75,wet));MW.plaza.roughness=MW.walk.roughness;
    const lit=.15+ENVS.night*1.5;for(const m of MW.fac)m.emissiveIntensity=lit;MW.shop.emissiveIntensity=.3+ENVS.night*1.3;MW.bulb.emissiveIntensity=.4+ENVS.night*3;
    if(MW.pool)MW.pool.opacity=ENVS.night*.55;}
  RAIN.step(dt,cam.position.x,cam.position.y,cam.position.z,w.rain);
}

/* ---------- materials ---------- */
const MATS={};
function paint(hex){return MATS['p'+hex]||(MATS['p'+hex]=new T.MeshPhysicalMaterial({color:C(hex),metalness:.45,roughness:.3,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.2}));}
const GLASS=new T.MeshPhysicalMaterial({color:C('#070b10'),metalness:.35,roughness:.02,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.2});
const DARK=new T.MeshStandardMaterial({color:C('#141518'),roughness:.55,metalness:.2});
const CHROME=new T.MeshStandardMaterial({color:C('#d9dde2'),roughness:.16,metalness:1});
const TYRE=new T.MeshStandardMaterial({color:C('#121212'),roughness:.9});
const WHITE=new T.MeshStandardMaterial({color:C('#e9e9e4'),roughness:.4});
const HEAD_OFF=new T.MeshStandardMaterial({color:C('#e6ecf2'),roughness:.08,metalness:.4,envMapIntensity:2});
const TAIL_OFF=new T.MeshStandardMaterial({color:C('#6a0b12'),emissive:C('#ff1a1a'),emissiveIntensity:.15,roughness:.2});
const headOn=()=>new T.MeshStandardMaterial({color:C('#ffffff'),emissive:C('#fff4d8'),emissiveIntensity:2.2});
const tailM=()=>new T.MeshStandardMaterial({color:C('#6a0b12'),emissive:C('#ff1a1a'),emissiveIntensity:.3,roughness:.2});
const YEL=new T.MeshStandardMaterial({color:C('#ffd84a'),emissive:C('#ffcc33'),emissiveIntensity:.5});
const std=(k,o)=>MATS[k]||(MATS[k]=new T.MeshStandardMaterial(o));

/* ---------- geometry helpers ---------- */
function merge(list){let n=0;const parts=list.map(([g,m])=>{const q=g.index?g.toNonIndexed():g.clone();if(m)q.applyMatrix4(m);n+=q.attributes.position.count;return q;});
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3);let o=0;
  for(const q of parts){pos.set(q.attributes.position.array,o*3);nor.set(q.attributes.normal.array,o*3);o+=q.attributes.position.count;q.dispose();}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.computeBoundingSphere();return g;}
const m4=(x,y,z,rx,ry,rz)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx||0,ry||0,rz||0)),new T.Vector3(1,1,1));
const BOX=new T.BoxGeometry(1,1,1);
function boxAt(w,h,d,x,y,z,rz){const g=new T.BoxGeometry(w,h,d);return[g,m4(x,y,z,0,0,rz||0)];}
function strut(x1,y1,x2,y2,z,t,d){const L=Math.hypot(x2-x1,y2-y1);const g=new T.BoxGeometry(L,t,d);return[g,m4((x1+x2)/2,(y1+y2)/2,z,0,0,Math.atan2(y2-y1,x2-x1))];}

/* ---------- cars: lofted bodies ---------- */
const HT={hatch:[1.45,.15,.31],sedan:[1.42,.14,.32],wagon:[1.48,.15,.32],sports:[1.24,.11,.32],suv:[1.78,.22,.37],ev:[1.45,.14,.33],
  pickup:[1.86,.24,.38],van:[2.15,.18,.34],super:[1.12,.09,.33],limo:[1.46,.14,.32],mini:[1.42,.14,.29]};
// profile (fractions of height): belt, hood, nose, deck, deckEnd, plan corner radii (front, rear as fraction of width)
const PROF={hatch:[.6,.57,.46,.66,.56,.24,.2],sedan:[.58,.56,.44,.6,.52,.2,.17],wagon:[.58,.56,.45,.68,.6,.2,.13],sports:[.55,.49,.36,.58,.5,.26,.22],
  suv:[.6,.6,.52,.66,.58,.16,.12],ev:[.56,.52,.4,.6,.52,.26,.22],pickup:[.6,.6,.56,.6,.58,.14,.08],van:[.5,.56,.46,.96,.9,.16,.08],
  super:[.56,.45,.29,.6,.53,.3,.24],limo:[.58,.56,.44,.6,.52,.2,.17],mini:[.6,.59,.47,.64,.55,.3,.26]};
const CARGEO={};
const sstep=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
function carGeo(s,lod){lod=lod|0;const k=s.type+'|'+Math.round(s.L)+'|'+Math.round(s.W)+'|'+lod;if(CARGEO[k])return CARGEO[k];
  const L=s.L,W=s.W,hl=L/2,b=BODY[s.type]||BODY.sedan,[Hm,cm,wm]=HT[s.type]||HT.sedan,P=PROF[s.type]||PROF.sedan;
  const boxy=s.type==='van'||s.type==='pickup';
  const Hh=Hm*M,clr=cm*M,wr=(wm+(boxy?.02:.03))*M,wb=s.wb||L*.6;
  // modern proportions: longer, more forward greenhouse and a lower belt (bigger glass), larger wheels
  const [cb0,cb1,r0,r1]=boxy?[b.cab[0],b.cab[1],b.roof[0],b.roof[1]]:[b.cab[0]-.02,Math.min(.3,b.cab[1]+.035),b.roof[0]-.015,b.roof[1]+.03];
  // top profile key points (u in -.5..5, y in fraction of Hh)
  let kp;
  if(s.type==='pickup')kp=[[-.5,P[4]],[-.485,P[3]],[b.bed[1],P[0]],[cb0,P[0]],[r0,1],[r1,1],[cb1,P[0]+.02],[.44,P[1]],[.5,P[2]]];
  else if(s.type==='van')kp=[[-.5,P[4]],[-.48,P[3]],[r0+.02,1],[r1,1],[cb1,P[0]+.04],[.45,P[1]],[.5,P[2]]];
  else kp=[[-.5,P[4]],[-.47,P[3]],[cb0,P[0]-.01],[r0,.975],[(r0+r1)/2,1],[r1,.975],[cb1,P[0]],[.44,Math.min(P[1],P[0]-.04)],[.5,P[2]]];
  const topAt=u=>{for(let i=0;i<kp.length-1;i++){const[a,ya]=kp[i],[c,yc]=kp[i+1];if(u<=c||i===kp.length-2){const t=clamp((u-a)/(c-a||1),0,1);return Hh*(ya+(yc-ya)*(1-Math.cos(t*Math.PI))/2);}}return Hh*kp[kp.length-1][1];};
  const belt=Hh*(P[0]-(boxy?0:.03));
  const rcF=W*P[5],rcR=W*P[6];
  const hwAt=u=>{const e=(.5-Math.abs(u))*L,rc=u>0?rcF:rcR;if(e>=rc)return W/2;const d=rc-e;return W/2-rc+Math.sqrt(Math.max(0,rc*rc-d*d));};
  const ar=Math.min(wr+2,belt*.95-wr);
  const botAt=u=>{const x=u*L;let y=clr;for(const wx of[-wb/2,wb/2]){const dx=x-wx;if(Math.abs(dx)<ar)y=Math.max(y,wr+Math.sqrt(ar*ar-dx*dx)-1);}
    const e=(.5-Math.abs(u))*L;if(e<10)y+=(10-e)*.35;return y;};
  // stations
  const us=[];const NS=lod===2?16:lod?30:64;for(let i=0;i<=NS;i++){const t=i/NS;us.push(-.5+t);}
  // add extra stations around key breaks for crisp shapes
  for(const v of[cb0,cb1,r0,r1,(r0+r1)/2-.012,(r0+r1)/2+.012])us.push(v);
  us.sort((a,c)=>a-c);
  const NB=lod===2?3:lod?5:7,NU=lod===2?5:lod?8:14;
  const pos=[],lab=[];
  const inCab=u=>u>cb0+.004&&u<cb1-.004;
  const bpil=u=>Math.abs(u-(r0+r1)/2)<.011;
  for(const u of us){const x=u*L,hw=hwAt(u),top=topAt(u),bot=botAt(u);
    const bl=Math.min(belt,top-1.2),yS=bot+(bl-bot)*.24;const tumble=.19;
    const half=[];
    for(let i=0;i<NB;i++){const th=-Math.PI/2+i/(NB-1)*Math.PI/2;const c=Math.cos(th),sn=Math.sin(th);
      half.push([hw*Math.pow(c,2/6),yS-(yS-bot)*Math.pow(-sn,2/6),0]);}
    half.push([hw,bl,0]);
    for(let i=1;i<=NU;i++){const th=i/NU*Math.PI/2;const c=Math.cos(th),sn=Math.sin(th);
      const zz=hw*(1-tumble*sstep(i/NU*1.2))*Math.pow(c,2/3.2),yy=bl+(top-bl)*Math.pow(sn,2/3.2);half.push([zz,yy,i]);}
    // label: 0 paint, 1 glass
    const ring=[];
    const g=(j)=>{if(!inCab(u)||top-bl<4)return 0;if(j<1)return 0;
      const roofZone=u>=r0&&u<=r1;if(roofZone){if(bpil(u))return 0;return j<=NU*.58?1:0;}
      return j>=1?1:0;};
    for(let i=half.length-1;i>=0;i--)ring.push([x,half[i][1],-half[i][0],g(half[i][2])]);
    for(let i=1;i<half.length;i++)ring.push([x,half[i][1],half[i][0],g(half[i][2])]);
    for(const p of ring){pos.push(p[0],p[1],p[2]);lab.push(p[3]);}
  }
  const R=pos.length/3/us.length;
  const idxP=[],idxG=[],idxD=[];
  const fn=(a,b_,c)=>{const ax=pos[b_*3]-pos[a*3],ay=pos[b_*3+1]-pos[a*3+1],az=pos[b_*3+2]-pos[a*3+2],bx=pos[c*3]-pos[a*3],by=pos[c*3+1]-pos[a*3+1],bz=pos[c*3+2]-pos[a*3+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,l=Math.hypot(nx,ny,nz)||1;return[nx/l,ny/l,nz/l];};
  // openable panels (only on the detailed model)
  const PAN={};const panel=(k)=>PAN[k]||(PAN[k]={p:[],g:[]});
  const doors4=['sedan','wagon','suv','ev','limo'].includes(s.type);
  const aX=cb1*L-3,bX=(r0+r1)/2*L,rX=Math.max(cb0*L+4,-wb/2+ar+3),fd0=doors4?bX:Math.max(cb0*L+6,aX-L*.3);
  const frontX0=(()=>{let lo=0,hi=.5;for(let i=0;i<20;i++){const m=(lo+hi)/2;if(hwAt(m)>0)lo=m;else hi=m;}return lo*L;})();
  const hoodX0=cb1*L+3,hoodX1=L/2-6,deckX0=cb0*L-3;
  const trunkKind=['sedan','limo','sports','super','ev'].includes(s.type)?'deck':['hatch','wagon','suv','van','mini'].includes(s.type)?'gate':null;
  for(let s_=0;s_<us.length-1;s_++)for(let i=0;i<R-1;i++){const a=s_*R+i,b_=a+1,c=a+R,d=c+1;
    const gl=(lab[a]+lab[b_]+lab[c]+lab[d])>=3;const n=fn(a,c,b_);
    let L_=gl?idxG:(n[1]<-.3?idxD:idxP);
    if(lod===0&&n[1]>-.3){const cx=(pos[a*3]+pos[d*3])/2,cy=(pos[a*3+1]+pos[d*3+1])/2,cz=(pos[a*3+2]+pos[d*3+2])/2,u=cx/L;let k=null;
      if(Math.abs(n[2])>.45&&n[1]<.7&&cy>botAt(u)+1.5&&cy<topAt(u)-.8){const sd=cz>0?'R':'L';if(cx>fd0&&cx<aX)k='dF'+sd;else if(doors4&&cx>rX&&cx<bX)k='dB'+sd;}
      else if(n[1]>.4&&cx>hoodX0&&cx<hoodX1&&Math.abs(cz)<hwAt(u)-1.5)k='hood';
      else if(trunkKind==='deck'&&n[1]>.4&&cx<deckX0&&cx>-L/2+6&&Math.abs(cz)<hwAt(u)-1.5)k='trunk';
      else if(trunkKind==='gate'&&cx<r0*L+1&&n[0]<-.3&&cy>belt*.55&&Math.abs(cz)<hwAt(u)-1)k='trunk';
      if(k)L_=gl?panel(k).g:panel(k).p;}
    L_.push(a,c,b_,b_,c,d);}
  // end caps
  const capC=(si,flip)=>{const base=si*R;let cx=0,cy=0,cz=0;for(let i=0;i<R;i++){cx+=pos[(base+i)*3];cy+=pos[(base+i)*3+1];cz+=pos[(base+i)*3+2];}
    const ci=pos.length/3;pos.push(cx/R,cy/R,cz/R);lab.push(0);for(let i=0;i<R-1;i++){if(flip)idxP.push(ci,base+i,base+i+1);else idxP.push(ci,base+i+1,base+i);}};
  capC(0,false);capC(us.length-1,true);
  const bodyG=new T.BufferGeometry();bodyG.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  bodyG.setIndex(idxP.concat(idxG,idxD));bodyG.addGroup(0,idxP.length,0);bodyG.addGroup(idxP.length,idxG.length,1);bodyG.addGroup(idxP.length+idxG.length,idxD.length,2);bodyG.computeVertexNormals();
  const splitG=ix=>{const g=new T.BufferGeometry();g.setAttribute('position',bodyG.attributes.position);g.setAttribute('normal',bodyG.attributes.normal);g.setIndex(ix);return g;};
  const bodyPaint=splitG(idxP),bodyGlass=splitG(idxG),bodyDark=splitG(idxD);
  // hinges for the panels
  const panels=[];
  for(const k in PAN){const P_=PAN[k];let h;
    if(k[0]==='d'){const sd=k[2]==='R'?1:-1,hx=k[1]==='F'?aX:bX;h={axis:'y',x:hx,y:0,z:sd*(hwAt(hx/L)-.6),ang:sd*1.05};}
    else if(k==='hood')h={axis:'z',x:hoodX0,y:topAt(hoodX0/L)-.4,z:0,ang:.95};
    else if(trunkKind==='deck')h={axis:'z',x:deckX0,y:topAt(deckX0/L)-.4,z:0,ang:-1.0};
    else h={axis:'z',x:r0*L,y:topAt(r0)-.8,z:0,ang:-1.2};
    const kind=k[0]==='d'?'doors':k;panels.push({key:k,kind,idxP:P_.p,idxG:P_.g,hinge:h});}
  // interior: floor, seats, dash, steering wheel (detailed model only)
  let interior=null;
  if(lod===0){const fy=clr+1.5,iL=[],sL=[];const cw=W*.78;const Hh_=topAt((r0+r1)/2);
    iL.push(boxAt((cb1-cb0)*L-6,2,cw,(cb0+cb1)/2*L,fy,0));
    iL.push(boxAt(9,7,cw,aX-4,belt-3.5,0));
    const sk=Math.min(1,(Hh_-fy)/24);
    const seat=(x,z,w)=>{const roofIn=Math.min(topAt((x-9)/L),topAt((x-6)/L))-2.5,sk=Math.max(.45,Math.min(1,(roofIn-fy)/22,(Hh_-fy)/24));sL.push(boxAt(12,3.5,w,x,fy+4.5*sk,z));sL.push([new T.BoxGeometry(2.8,12*sk,w),new T.Matrix4().compose(new T.Vector3(x-6.5,fy+(6+6)*sk,z),new T.Quaternion().setFromEuler(new T.Euler(0,0,.24)),new T.Vector3(1,1,1))]);
      sL.push(boxAt(2.4,3.2,w*.6,x-8.4,fy+19.5*sk,z));};
    const sx=Math.min(bX+10,aX-18);seat(sx,-W*.2,W*.3);seat(sx,W*.2,W*.3);
    if(doors4||s.type==='limo')seat(Math.max(cb0*L+12,(cb0*L+bX)/2),0,cw*.86);
    const eyeX=Math.min(bX+10,aX-18)-4,sw={x:Math.min(eyeX+14,aX-8),y:belt+.5,z:-W*.2};
    const eL=[];const ex0=hoodX0+5,ex1=L/2-12;if(ex1>ex0+8){eL.push(boxAt(ex1-ex0,Math.max(4,topAt((ex0+ex1)/2/L)-clr-12),W*.55,(ex0+ex1)/2,clr+4+Math.max(4,topAt((ex0+ex1)/2/L)-clr-12)/2,0));
      eL.push(boxAt((ex1-ex0)*.5,3,W*.3,(ex0+ex1)/2,topAt((ex0+ex1)/2/L)-6,0));for(const z of[-1,1])eL.push(boxAt(6,5,6,ex0+6,topAt(ex0/L)-6,z*W*.3));}
    interior={engine:eL.length?merge(eL):null,shell:merge(iL),seats:merge(sL),sw,
      wheel:merge([[new T.TorusGeometry(4.6,.7,8,24),null],[new T.BoxGeometry(8.6,1,.6),null],[new T.BoxGeometry(1,4.4,.6).translate(0,-2.2,0),null],[new T.CylinderGeometry(1.2,1.2,1.4,10).rotateX(Math.PI/2),null]]),
      eye:{x:eyeX,y:Math.min(belt+7,topAt((r0+r1)/2)-5),z:-W*.2}};
    iL.push(boxAt((r1-r0)*L+4,1.2,W*.74,(r0+r1)/2*L,topAt((r0+r1)/2)-2.2,0));}
  // ---- details
  const darkL=[],chromeL=[],whiteL=[],headL=[],tailL=[],paintL=[];
  const ell=(sx,sy,sz,x,y,z,ry,rz)=>{const g=new T.SphereGeometry(1,lod===2?6:lod?9:16,lod===2?4:lod?6:10);return[g,new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(0,ry||0,rz||0)),new T.Vector3(sx,sy,sz))];};
  const frontX=z=>{let lo=0,hi=.5;for(let i=0;i<20;i++){const m=(lo+hi)/2;if(hwAt(m)>z)lo=m;else hi=m;}return lo*L;};
  const rearX=z=>-frontX(z)*(1)+0; // symmetric search on rear radius below
  const rearXr=z=>{let lo=-.5,hi=0;for(let i=0;i<20;i++){const m=(lo+hi)/2;if(hwAt(m)>z)hi=m;else lo=m;}return hi*L;};
  void rearX;
  const noseY=topAt(.5),hoodY=topAt(.44),deckY=topAt(-.47);
  const hz=W*.3,hx=frontX(hz+4)-.4,hy=noseY+(hoodY-noseY)*.35-1;
  for(const z of[-1,1]){const ang=Math.atan2(hwAt(hx/L-.01)-hwAt(hx/L),.01*L)*z;
    chromeL.push(ell(.8,1.35,5.4,hx-.9,hy,z*hz,-ang));
    headL.push(ell(.55,.95,2.1,hx-.45,hy+.2,z*(hz+1.6),-ang),ell(.55,.95,2.1,hx-.45,hy+.2,z*(hz-2.4),-ang));
    headL.push(ell(.4,.28,5,hx-.3,hy-1.15,z*hz,-ang));
    const tz=W*.31,tx=rearXr(tz+4)+.7;darkL.push(ell(.8,1.6,5.4,tx+.5,deckY-3.4,z*tz,ang));tailL.push(ell(.55,1.1,4.9,tx+.15,deckY-3.4,z*tz,ang));
    // mirrors
    const mx=cb1*L-5,my=belt+2.6;paintL.push(ell(2.2,1.5,2,mx,my,z*(W/2+2.2),0,.15));
    darkL.push(boxAt(1.6,.8,2.4,mx+.4,my-.9,z*(W/2+.6)));}
  {const sl=wb-2*ar-3;if(sl>10)for(const z of[-1,1]){darkL.push(boxAt(sl,2.4,1.2,0,clr+2.6,z*(hwAt(0)-.35)));}
    if(lod<2&&!boxy){const x0=cb0*L+2,x1=cb1*L-2;for(const z of[-1,1])chromeL.push(boxAt(x1-x0,.5,.5,(x0+x1)/2,belt+.1,z*(W/2-.15)));}}
  if(s.type==='ev'||s.type==='super')tailL.push(ell(1.2,.9,W*.36,rearXr(0)+.6,deckY-2.2,0));
  // grille, intake, plates, skid shadow band
  darkL.push(ell(1.2,noseY>20?3.8:2.6,W*.2,frontX(0)-.9,noseY-4.6,0),ell(1.2,1.8,W*.3,frontX(0)-.9,clr+4.6,0),ell(1.1,1.6,W*.28,rearXr(0)+.9,clr+5,0));
  whiteL.push(boxAt(.5,2.6,9.4,frontX(0)+.1,clr+8.6,0),boxAt(.5,2.6,9.4,rearXr(0)-.1,clr+9,0));
  const top=topAt((r0+r1)/2);
  if(s.type==='suv'||s.type==='wagon')for(const z of[-1,1])darkL.push(boxAt((r1-r0)*L-6,1.2,1.3,(r0+r1)/2*L,top-1.1,z*(W*.25)));
  if(b.bed){const bx0=b.bed[0]*L+2,bx1=b.bed[1]*L-1;darkL.push(boxAt(bx1-bx0,1,W*.78,(bx0+bx1)/2,belt+.15,0));}
  if(s.type==='super'||s.stripe&&s.type==='sports'){const sx=-hl+5;paintL.push(boxAt(5.5,.9,W-5,sx,deckY+5.5,0));for(const z of[-1,1])darkL.push(boxAt(1.4,5,1.2,sx+.5,deckY+2.8,z*W*.3));}
  if(b.vents)for(let i=0;i<4;i++)darkL.push(boxAt(2,.5,W*.46,-hl+10+i*4,deckY+.2,0));
  // wheels: rounded tyre (lathe), alloy dish with spokes, disc + caliper
  const tw=Math.max(4.4,W*.125),wz=W/2-tw/2-.6;
  const prof=[];const rr=wr*.68,sh=1.6;
  const SEG=lod===2?1:lod?2:6;prof.push(new T.Vector2(rr,-tw/2));for(let i=0;i<=SEG;i++){const a=-Math.PI/2+i/SEG*Math.PI/2;prof.push(new T.Vector2(wr-sh+Math.cos(a)*sh,-tw/2+sh+Math.sin(a)*sh));}
  for(let i=0;i<=SEG;i++){const a=i/SEG*Math.PI/2;prof.push(new T.Vector2(wr-sh+Math.cos(a)*sh,tw/2-sh+Math.sin(a)*sh));}prof.push(new T.Vector2(rr,tw/2));
  const tyre=new T.LatheGeometry(prof,lod===2?10:lod?14:28);tyre.rotateX(Math.PI/2);
  const dishP=[new T.Vector2(.01,tw/2-.6),new T.Vector2(wr*.2,tw/2-.2),new T.Vector2(wr*.56,tw/2-1.4),new T.Vector2(rr,tw/2-.4),new T.Vector2(rr+.2,tw/2+.1),new T.Vector2(rr,tw/2+.2)];
  const rimRing=new T.LatheGeometry([new T.Vector2(rr-.9,tw/2+.15),new T.Vector2(rr+.15,tw/2+.25),new T.Vector2(rr+.15,-tw/2+.4),new T.Vector2(rr-.9,-tw/2+.4)],lod?12:24);rimRing.rotateX(Math.PI/2);
  const spokeL=[];const nsp=s.type==='super'||s.type==='sports'?10:s.type==='van'||s.type==='pickup'?6:5;
  for(let i=0;i<nsp;i++){const a=i/nsp*Math.PI*2;const g=new T.BoxGeometry(rr*.92,nsp>6?.9:1.7,.9);g.translate(rr*.5,0,0);spokeL.push([g,new T.Matrix4().compose(new T.Vector3(0,0,tw/2-.2),new T.Quaternion().setFromEuler(new T.Euler(0,0,a)),new T.Vector3(1,1,1))]);}
  const hub=new T.CylinderGeometry(wr*.17,wr*.2,1.2,12);hub.rotateX(Math.PI/2);spokeL.push([hub,m4(0,0,tw/2)]);
  const spokes=merge(spokeL);const alloy1=merge([[spokes,null],[rimRing,null]]);
  const disc=new T.CylinderGeometry(rr*.82,rr*.82,.8,20);disc.rotateX(Math.PI/2);disc.translate(0,0,tw/2-1.6);
  const cal=new T.BoxGeometry(rr*.5,rr*.32,1.6);cal.translate(-rr*.15,rr*.55,tw/2-1.8);
  void dishP;
  const wheels=[[-wb/2,wr,-wz],[-wb/2,wr,wz],[wb/2,wr,-wz],[wb/2,wr,wz]];
  const W4=(g,mir)=>merge(wheels.map(p=>[g,new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(p[2]<0&&mir?Math.PI:0,0,0)),new T.Vector3(1,1,1))]));
  const out={panels,interior,frontX0,body:bodyG,bodyPaint,bodyGlass,bodyDark,paint:merge(paintL.length?paintL:[boxAt(.1,.1,.1,0,0,0)]),dark:merge(darkL),chrome:merge(chromeL),white:merge(whiteL),head:merge(headL),tail:merge(tailL),
    tyre,rimRing,spokes,alloy1,disc,cal,tyresM:W4(tyre),rimsM:merge([[W4(rimRing),null],[W4(spokes,true),null]]),discM:merge([[W4(disc,true),null],[W4(cal,true),null]]),
    wheels,wr,tw,belt,roofY:top,Hh,noseY,tailY:deckY,lamps:{hx,hy,hz,tx:rearXr(W*.31+4),ty:deckY-3.6,tz:W*.31}};
  if(s.taxi)out.sign=merge([ell(4,2.2,8,(r0+r1)/2*L,top+1.2,0)]);
  if(s.police){out.lbR=merge([boxAt(5,2.2,W*.28,(r0+r1)/2*L,top+1,-W*.15)]);out.lbB=merge([boxAt(5,2.2,W*.28,(r0+r1)/2*L,top+1,W*.15)]);}
  for(const v of Object.values(out))if(v&&v.isBufferGeometry)v.__keep=true;
  return CARGEO[k]=out;}
function uvx(g,k){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*k);}
function mesh(g,m,cast){const o=new T.Mesh(g,m);o.castShadow=!!cast;o.receiveShadow=true;return o;}
const ALLOY=new T.MeshStandardMaterial({color:C('#c4c8cd'),roughness:.28,metalness:.95});
const DISC=new T.MeshStandardMaterial({color:C('#55585c'),roughness:.5,metalness:.8});
const RIM_STYLES=['Классика · 5 спиц','Спорт · 10 спиц','Сетка','Литьё · 6 лучей','Турбина'];
const RIM_COLORS=[['#c4c8cd','Серебро'],['#1b1c1f','Чёрный'],['#c9a227','Золото'],['#8c6239','Бронза'],['#eeeeee','Белый'],['#b3202a','Красный']];
const RIM_SIZES=['R15','R17','R19'];
const defRim=t=>({style:t==='super'||t==='sports'?1:t==='van'||t==='pickup'?3:t==='ev'?4:0,color:'#c4c8cd',size:1});
const WHG={};
function wheelGeo(wr,tw,rim,lod){const k=[wr,tw,rim.style,rim.size,lod].join('|');if(WHG[k])return WHG[k];
  const rr=wr*[.64,.71,.78][rim.size|0],sh=Math.min(1.6,(wr-rr)*.45);
  const SEG=lod?2:6,prof=[new T.Vector2(rr,-tw/2)];
  for(let i=0;i<=SEG;i++){const a=-Math.PI/2+i/SEG*Math.PI/2;prof.push(new T.Vector2(wr-sh+Math.cos(a)*sh,-tw/2+sh+Math.sin(a)*sh));}
  for(let i=0;i<=SEG;i++){const a=i/SEG*Math.PI/2;prof.push(new T.Vector2(wr-sh+Math.cos(a)*sh,tw/2-sh+Math.sin(a)*sh));}prof.push(new T.Vector2(rr,tw/2));
  const tyre=new T.LatheGeometry(prof,lod?14:30);tyre.rotateX(Math.PI/2);
  const ring=new T.LatheGeometry([new T.Vector2(rr-1,tw/2+.15),new T.Vector2(rr+.15,tw/2+.25),new T.Vector2(rr+.15,-tw/2+.4),new T.Vector2(rr-1,-tw/2+.4)],lod?12:28);ring.rotateX(Math.PI/2);
  const L=[[ring,null]];const st=rim.style|0;
  const spoke=(a,w,len,tw2,z)=>{const g=new T.BoxGeometry(len,w,tw2||.9);g.translate(len/2+rr*.12,0,0);L.push([g,new T.Matrix4().compose(new T.Vector3(0,0,z===undefined?tw/2-.2:z),new T.Quaternion().setFromEuler(new T.Euler(0,0,a)),new T.Vector3(1,1,1))]);};
  const n=[5,10,16,6,12][st];
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2;
    if(st===0)spoke(a,1.8,rr*.86);else if(st===1)spoke(a,.85,rr*.86);else if(st===2){spoke(a,.45,rr*.86,.5);spoke(a+Math.PI/n,.45,rr*.86,.5,tw/2-.5);}
    else if(st===3)spoke(a,2.8,rr*.84,1.2);else{const g=new T.BoxGeometry(rr*.8,.7,1);g.translate(rr*.5,0,0);L.push([g,new T.Matrix4().compose(new T.Vector3(0,0,tw/2-.2),new T.Quaternion().setFromEuler(new T.Euler(.5,0,a)),new T.Vector3(1,1,1))]);}}
  if(st===2){const lip=new T.TorusGeometry(rr*.55,.35,6,20);lip.translate(0,0,tw/2-.2);L.push([lip,null]);}
  const hub=new T.CylinderGeometry(rr*.2,rr*.24,1.3,12);hub.rotateX(Math.PI/2);hub.translate(0,0,tw/2);L.push([hub,null]);
  const alloy=merge(L);
  const disc=new T.CylinderGeometry(rr*.8,rr*.8,.8,lod?12:24);disc.rotateX(Math.PI/2);disc.translate(0,0,tw/2-1.6);
  const cal=new T.BoxGeometry(rr*.5,rr*.32,1.6);cal.translate(-rr*.15,rr*.55,tw/2-1.8);
  const out={tyre,alloy,disc,cal};for(const v of Object.values(out))v.__keep=true;return WHG[k]=out;}
const MAT2={};
const glassP=()=>MAT2.gp||(MAT2.gp=new T.MeshPhysicalMaterial({color:C('#070b10'),metalness:.25,roughness:.02,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.2,reflectivity:.9,transparent:true,opacity:.84,depthWrite:false}));
const paintDS=h=>MAT2['ds'+h]||(MAT2['ds'+h]=paint(h).clone(),MAT2['ds'+h].side=T.DoubleSide,MAT2['ds'+h]);
const INT=new T.MeshStandardMaterial({color:C('#1b1c1f'),roughness:.85});
const INNER=new T.MeshStandardMaterial({color:C('#4a4d52'),roughness:.7,side:T.BackSide});
const ENGINE=new T.MeshStandardMaterial({color:C('#6b6e73'),roughness:.45,metalness:.6});
const LEATHER=new T.MeshStandardMaterial({color:C('#3a3029'),roughness:.6});
const SWM=new T.MeshStandardMaterial({color:C('#141414'),roughness:.5});
function rimMat(c){return MAT2['rim'+c]||(MAT2['rim'+c]=new T.MeshStandardMaterial({color:C(c),roughness:c==='#1b1c1f'?.35:.26,metalness:c==='#eeeeee'?.4:.92}));}
function glowAt(root,col,size,x,y,z,arr){const g=glowSprite(C(col),size,0);g.position.set(x,y,z);root.add(g);arr.push(g);return g;}
let BEAMTEX=null;
function beamMesh(len,wid){if(!BEAMTEX)BEAMTEX=tex(canvas(64,128,(g,w,h)=>{const q=g.createLinearGradient(0,h,0,0);q.addColorStop(0,'rgba(255,240,200,.75)');q.addColorStop(1,'rgba(255,240,200,0)');g.fillStyle=q;g.beginPath();g.moveTo(w*.38,h);g.lineTo(w*.62,h);g.lineTo(w,0);g.lineTo(0,0);g.closePath();g.fill();}),false);
  const m=new T.Mesh(new T.PlaneGeometry(wid,len),new T.MeshBasicMaterial({map:BEAMTEX,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-4}));
  m.rotation.x=-Math.PI/2;m.rotation.z=-Math.PI/2;return m;}
// dyn: false=parked, true=traffic (light model), 'player' = detailed, deformable, openable
function buildCar(s,dyn){
  const det=dyn==='player',G=carGeo(s,det?0:dyn===true?1:0),root=new T.Group(),body=new T.Group();root.add(body);
  const pm=det?paint(s.color).clone():paint(s.color);const gm=det?glassP():GLASS;
  const ud={body,head:null,tail:null,wheels:[],fw:[],piv:[],parts:[],panels:[],hg:[],tg:[],rg:[],og:[],L:s.L};
  let fullG=null;
  if(det){const pa=G.body.attributes.position.clone(),na=G.body.attributes.normal.clone();
    const all=Array.from(G.body.index.array);for(const p of G.panels)all.push(...p.idxP,...p.idxG);
    fullG=new T.BufferGeometry();fullG.setAttribute('position',pa);fullG.setAttribute('normal',na);fullG.setIndex(all);fullG.computeVertexNormals();fullG.userData.orig=Float32Array.from(pa.array);
    const bg=new T.BufferGeometry();bg.setAttribute('position',pa);bg.setAttribute('normal',na);bg.setIndex(G.body.index);for(const g_ of G.body.groups)bg.addGroup(g_.start,g_.count,g_.materialIndex);
    const pds=pm.clone();pds.side=T.DoubleSide;ud.pms=[pm,pds];ud.baseCol=pm.color.clone();
    const bm=new T.Mesh(bg,[pds,gm,DARK]);bm.renderOrder=0;bm.castShadow=true;bm.receiveShadow=true;body.add(bm);ud.bodyMesh=bm;ud.fullG=fullG;
    for(const p of G.panels){const pg=new T.BufferGeometry();pg.setAttribute('position',pa);pg.setAttribute('normal',na);pg.setIndex(p.idxP.concat(p.idxG));pg.addGroup(0,p.idxP.length,0);pg.addGroup(p.idxP.length,p.idxG.length,1);
      const pv=new T.Group();pv.position.set(p.hinge.x,p.hinge.y,p.hinge.z);const pmsh=new T.Mesh(pg,[pm,gm]);pmsh.position.set(-p.hinge.x,-p.hinge.y,-p.hinge.z);pmsh.castShadow=true;
      const inner=new T.Mesh(pg,[INNER,INNER]);inner.position.copy(pmsh.position);pv.add(pmsh,inner);body.add(pv);
      ud.panels.push({piv:pv,kind:p.kind,axis:p.hinge.axis,ang:p.hinge.ang,cur:0});}
    if(G.interior){const I=G.interior;body.add(mesh(I.shell,INT),mesh(I.seats,LEATHER,true));if(I.engine)body.add(mesh(I.engine,ENGINE));
      const sp=new T.Group();sp.position.set(I.sw.x,I.sw.y,I.sw.z);sp.rotation.set(0,Math.PI/2,0);const tilt=new T.Group();tilt.rotation.x=-.42;sp.add(tilt);const spin=new T.Group();tilt.add(spin);spin.add(mesh(I.wheel,SWM));body.add(sp);ud.sw=spin;ud.eye=I.eye;}
  }else{const bm=new T.Mesh(G.body,[pm,GLASS,DARK]);bm.castShadow=true;bm.receiveShadow=true;body.add(bm);ud.bodyMesh=bm;}
  const own=g=>{if(!det)return g;const c=g.clone();c.userData.orig=Float32Array.from(g.attributes.position.array);return c;};
  const parts=[[G.paint,pm,true],[G.dark,DARK,true],[G.chrome,CHROME],[G.white,WHITE]].map(([g,m,c])=>mesh(own(g),m,c));body.add(...parts);
  const head=dyn?headOn():HEAD_OFF,tail=dyn?tailM():TAIL_OFF;
  const hm=mesh(own(G.head),head),tm=mesh(own(G.tail),tail);body.add(hm,tm);parts.push(hm,tm);ud.parts=parts;ud.head=head;ud.tail=tail;
  if(G.sign)body.add(mesh(G.sign,YEL));
  if(G.lbR){ud.lbR=new T.MeshStandardMaterial({color:C('#ff2d2d'),emissive:C('#ff2d2d'),emissiveIntensity:1});ud.lbB=new T.MeshStandardMaterial({color:C('#2a6bff'),emissive:C('#2a6bff'),emissiveIntensity:1});body.add(mesh(G.lbR,ud.lbR),mesh(G.lbB,ud.lbB));}
  const rim=s.rim||defRim(s.type);const WG=wheelGeo(G.wr,G.tw,rim,det?0:1);const am=rimMat(rim.color||'#c4c8cd');
  if(dyn){for(const p of G.wheels){const piv=new T.Group();piv.position.set(p[0],p[1],p[2]);const spin=new T.Group();piv.add(spin);
      const flip=p[2]<0;const sp=new T.Group();if(flip)sp.rotation.x=Math.PI;
      sp.add(mesh(WG.alloy,am,det));spin.add(mesh(WG.tyre,TYRE,det),sp);
      if(det){const dc=new T.Group();if(flip)dc.rotation.x=Math.PI;dc.add(mesh(WG.disc,DISC),mesh(WG.cal,s.type==='super'||s.type==='sports'||s.police?std('calR',{color:C('#c8202a'),roughness:.4}):DARK));piv.add(dc);}
      root.add(piv);ud.wheels.push(spin);ud.piv.push(piv);if(p[0]>0)ud.fw.push(piv);}
    const lp=G.lamps;
    for(const z of[-1,1]){glowAt(root,'#fff2d0',20,lp.hx+2,lp.hy,z*lp.hz,ud.hg);glowAt(root,'#ff2020',16,lp.tx-2,lp.ty,z*lp.tz,ud.tg);
      glowAt(root,'#ffffff',10,lp.tx-1.5,lp.ty-1.5,z*(lp.tz-4),ud.rg);glowAt(root,'#ff9a1a',12,lp.hx,lp.hy-1,z*(lp.hz+4),ud.og);glowAt(root,'#ff9a1a',12,lp.tx,lp.ty,z*(lp.tz+3),ud.og);}
    ud.beam=beamMesh(320,190);ud.beam.position.set(s.L/2+160,.9,0);root.add(ud.beam);root.add(blobMesh(s.L,s.W));
  }else{const G1=carGeo(s,1);root.add(mesh(G1.tyresM,TYRE,true),mesh(G1.rimsM,ALLOY),mesh(G1.discM,DISC));}
  root.userData=ud;return root;}
/* ---------- many parked cars merged by material (vertex coloured paint) ---------- */
function mergeC(list){let n=0;const parts=list.map(([g,m,c])=>{const q=g.index?g.toNonIndexed():g.clone();q.applyMatrix4(m);n+=q.attributes.position.count;return[q,c];});
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let o=0;
  for(const[q,c]of parts){const k=q.attributes.position.count;pos.set(q.attributes.position.array,o*3);nor.set(q.attributes.normal.array,o*3);
    if(c)for(let i=0;i<k;i++){col[(o+i)*3]=c.r;col[(o+i)*3+1]=c.g;col[(o+i)*3+2]=c.b;}o+=k;q.dispose();}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.computeBoundingSphere();return g;}
const PAINT_VC=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,metalness:.45,roughness:.3,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.2});
function staticCars(list){ // list: {spec,x,z,a}
  const L={paint:[],glass:[],dark:[],chrome:[],white:[],head:[],tail:[],tyre:[],alloy:[],sign:[]};
  for(const c of list){const G=carGeo(c.spec,c.lod===undefined?2:c.lod);const m=new T.Matrix4().compose(new T.Vector3(c.x,0,c.z),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-c.a),new T.Vector3(1,1,1));
    const col=C(c.spec.color);L.paint.push([G.bodyPaint,m,col],[G.paint,m,col]);L.glass.push([G.bodyGlass,m]);L.dark.push([G.dark,m]);if(G.bodyDark.index.count)L.dark.push([G.bodyDark,m]);L.chrome.push([G.chrome,m]);L.white.push([G.white,m]);
    L.head.push([G.head,m]);L.tail.push([G.tail,m]);L.tyre.push([G.tyresM,m]);L.alloy.push([G.rimsM,m]);if(G.sign)L.sign.push([G.sign,m]);}
  const g=new T.Group();if(!list.length)return g;
  const add=(k,mat,cast)=>{if(!L[k].length)return;const ms=new T.Mesh(k==='paint'?mergeC(L[k]):merge(L[k]),mat);ms.castShadow=!!cast;ms.receiveShadow=true;g.add(ms);};
  {const bb=GB();for(const c of list){const ca=Math.cos(c.a),sa=Math.sin(c.a),l=c.spec.L*.61,w=c.spec.W*.78;const pt=(u,v)=>[c.x+ca*u-sa*v,.7,c.z+sa*u+ca*v];
    gbQuad(bb,pt(-l,-w),pt(l,-w),pt(l,w),pt(-l,w),0,1,0,[0,0],[1,0],[1,1],[0,1]);}if(!BLOBM.map)BLOBM.map=blobTex();const bm_=new T.Mesh(gbGeo(bb),BLOBM);bm_.renderOrder=1;g.add(bm_);}
  add('paint',PAINT_VC,true);add('glass',GLASS,true);add('dark',DARK,true);add('chrome',CHROME);add('white',WHITE);add('head',HEAD_OFF);add('tail',TAIL_OFF);add('tyre',TYRE,true);add('alloy',ALLOY);add('sign',YEL);
  return g;}

/* ---------- level ---------- */
let bldG=null,world=null,player=null,movers3=[],spot=null,beacon=null,headSpot=null,sparks=null,theme='lot',lvRef=null,spotCtx=null,spotTex=null;
function disposeTree(o){o.traverse(c=>{if(c.geometry&&!c.geometry.__keep)c.geometry.dispose();if(c.material&&c.material.map&&c.material.map.__lvl)c.material.map.dispose();});}
function setLevel(lv){
  if(world){scene.remove(world);disposeTree(world);}
  chalG=null;gpsG=null;chalCones=[];chalGates=[];
  needCapture=true;
  world=new T.Group();scene.add(world);lvRef=lv;theme=lv.theme;WD=null;hqMark=null;jobMark=null;tlMats=null;skid=makeSkid();world.add(skid.mesh);smoke=null;trafficMeshes=new Map();
  const W=lv.W,H=lv.H,rng=mulberry32(lv.n*77+3);
  const garage=theme==='garage',street=theme==='street';
  // lighting per theme
  scene.environment=garage?ENV.garage:ENV.day;
  if(garage){scene.fog=new T.Fog(C('#0b0c0f'),500,2200);scene.background=C('#07080a');sky.visible=false;
    sun.intensity=.75;sun.color=C('#e8f0ff');hemi.intensity=.42;hemi.color=C('#dfe6ff');hemi.groundColor=C('#3a3630');ren.toneMappingExposure=1.15;}
  else{scene.fog=new T.Fog(C('#e0bf9c'),1400,7000);scene.background=null;sky.visible=true;
    sun.intensity=2.2;sun.color=C('#ffd2a1');hemi.intensity=.5;hemi.color=C('#cfe0ff');hemi.groundColor=C('#6b5a48');ren.toneMappingExposure=.88;}
  // ground
  const pad=lv.pad,tw=W+pad*2,th=H+pad*2;
  const gt=tex(lv.ground,false);gt.__lvl=true;
  const ground=new T.Mesh(new T.PlaneGeometry(tw,th),new T.MeshStandardMaterial({map:gt,roughness:.92,metalness:0}));
  ground.rotation.x=-Math.PI/2;ground.position.set(W/2,0,H/2);ground.receiveShadow=true;world.add(ground);
  const outerCol=garage?'#1b1c1f':street?'#3d3f43':'#4a6d36';
  const outer=new T.Mesh(new T.PlaneGeometry(30000,30000),new T.MeshStandardMaterial({color:C(outerCol),roughness:1}));
  outer.rotation.x=-Math.PI/2;outer.position.set(W/2,-.6,H/2);outer.receiveShadow=true;world.add(outer);
  // obstacles
  const parkedList=[];
  for(const o of lv.obs){let m=null;
    if(o.kind==="car"){parkedList.push({spec:o.spec,x:o.x,z:o.y,a:o.a,lod:1});continue;}
    if(o.shape==='box'){const w=o.hw*2,d=o.hh*2;let extra=0;
      if(o.kind==='curb'){m=new T.Mesh(new T.BoxGeometry(w,7,d),std('curb',{map:TX.concrete,color:C('#d8d4ca'),roughness:.9}));m.position.y=3.5;}
      else if(o.kind==='barrier'){const lg=Math.max(w,d),st=Math.min(w,d);const g=new T.BoxGeometry(lg,20,st);uvx(g,lg/64);m=new T.Mesh(g,std('bar',{map:TX.barrier,roughness:.6}));m.position.y=10;if(d>w)extra=Math.PI/2;}
      else if(o.kind==='gwall'||o.kind==='pillar'){const hgt=96,band=o.kind==='pillar'?24:16,lg=Math.max(w,d),st=Math.min(w,d);if(d>w)extra=Math.PI/2;
        m=new T.Group();const g1=new T.BoxGeometry(lg,band,st),g2=new T.BoxGeometry(lg,hgt-band,st);uvx(g1,Math.max(1,lg/32));uvx(g2,Math.max(1,lg/200));
        const a=mesh(g1,std('haz',{map:TX.hazard,roughness:.7}),true);a.position.y=band/2;const c=mesh(g2,std(o.kind,{map:TX.darkcon,color:C(o.kind==='pillar'?'#b9bcc0':'#8c8f94'),roughness:.9}),true);c.position.y=band+(hgt-band)/2;m.add(a,c);}
      if(m){m.position.x=o.x;m.position.z=o.y;m.rotation.y=-o.a+extra;m.traverse(c=>{if(c.isMesh){c.castShadow=true;c.receiveShadow=true;}});world.add(m);}
    }else{
      if(o.kind==='cone'){m=new T.Group();const c=mesh(new T.ConeGeometry(o.r*.85,o.r*2.6,18,1,true),std('cone',{map:TX.cone,roughness:.5}),true);c.position.y=o.r*1.3+1;
        const base=mesh(new T.BoxGeometry(o.r*2.2,1.6,o.r*2.2),std('coneb',{color:C('#1d1d1d'),roughness:.8}),true);base.position.y=.8;m.add(c,base);}
      else if(o.kind==='barrel'){m=new T.Group();const b=mesh(new T.CylinderGeometry(o.r,o.r,26,20),std('barrel',{color:C('#2f6fd6'),roughness:.35,metalness:.2}),true);b.position.y=13;
        for(const y of[6,20]){const r=mesh(new T.TorusGeometry(o.r,.8,6,20),std('ring',{color:C('#1a3e7c'),roughness:.4}));r.rotation.x=Math.PI/2;r.position.y=y;m.add(r);}m.add(b);}
      if(m){m.position.set(o.x,0,o.y);world.add(m);}
    }}
  world.add(staticCars(parkedList));
  // decorations
  const trees=[],lamps=[],blds=[];
  if(theme==='lot'||theme==='course'){
    for(let x=60;x<W;x+=260){lamps.push([x,-58,Math.PI/2]);lamps.push([x+130,H+58,-Math.PI/2]);}
    const n=Math.round((W+H)/45);
    for(let i=0;i<n;i++){const side=rng()*4|0;const off=100+rng()*260;let x,y;
      if(side===0){x=-200+rng()*(W+400);y=-off;}else if(side===1){x=-200+rng()*(W+400);y=H+off;}else if(side===2){x=-off;y=rng()*H;}else{x=W+off;y=rng()*H;}
      trees.push([x,y,18+rng()*16]);}
    for(let i=0;i<22;i++){const a=rng()*TAU,R=Math.max(W,H)*.5+650+rng()*900;blds.push([W/2+Math.cos(a)*R,H/2+Math.sin(a)*R,160+rng()*260,160+rng()*260,180+rng()*700]);}
  }else if(street){
    for(const top of[true,false]){let x=-900;while(x<W+900){const w=140+rng()*190,d=220+rng()*260,h=160+rng()*620;
      blds.push([x+w/2,top?-62-d/2:H+62+d/2,w-8,d,h]);x+=w;}}
    for(let x=60;x<W;x+=170+rng()*60){trees.push([x,-44,19]);trees.push([x+80,H+44,19]);}
    for(let x=140;x<W;x+=300){lamps.push([x,-30,Math.PI/2]);lamps.push([x+150,H+30,-Math.PI/2]);}
  }
  if(trees.length){const N=trees.length;
    const trunk=new T.InstancedMesh(new T.CylinderGeometry(2.4,3.4,34,8),std('trunk',{color:C('#5a4330'),roughness:.9}),N);
    const crown=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),std('leaf',{color:C('#ffffff'),roughness:.85,flatShading:true}),N*3);
    const mm=new T.Matrix4(),q=new T.Quaternion(),col=new T.Color();
    trees.forEach(([x,y,r],i)=>{mm.compose(new T.Vector3(x,17,y),q,new T.Vector3(1,1,1));trunk.setMatrixAt(i,mm);
      for(let k=0;k<3;k++){const a=rng()*TAU,dd=k?r*.45:0,s=r*(k?.78:1.02);mm.compose(new T.Vector3(x+Math.cos(a)*dd,34+r*.55+(k?-r*.15:r*.2)+rng()*4,y+Math.sin(a)*dd),q.setFromEuler(new T.Euler(rng(),rng(),rng())),new T.Vector3(s,s*.85,s));
        crown.setMatrixAt(i*3+k,mm);col.setHSL(.24+rng()*.06,.45+rng()*.15,.26+rng()*.08);crown.setColorAt(i*3+k,col);}});
    trunk.castShadow=crown.castShadow=true;crown.receiveShadow=true;world.add(trunk,crown);}
  for(const[x,y,a]of lamps){const g=new T.Group();const pole=mesh(new T.CylinderGeometry(1.4,2,150,8),std('pole',{color:C('#3d4046'),roughness:.5,metalness:.6}),true);pole.position.y=75;
    const arm=mesh(new T.BoxGeometry(34,2,2.4),std('pole',{}),true);arm.position.set(15,149,0);const hd=mesh(new T.BoxGeometry(14,3,8),std('lamph',{color:C('#2b2d31'),roughness:.5}),true);hd.position.set(30,147,0);
    const bulb=new T.Mesh(new T.BoxGeometry(10,.6,5),std('bulb',{color:C('#fff6dc'),emissive:C('#fff1c8'),emissiveIntensity:1.5}));bulb.position.set(30,145.3,0);
    g.add(pole,arm,hd,bulb);g.position.set(x,0,y);g.rotation.y=-a;world.add(g);}
  bldG=new T.Group();world.add(bldG);
  if(blds.length){const mats=['#c9c2b6','#a9b0b8','#d8cbb4','#8e9097','#b7a998'].map((c,i)=>std('fac'+i,{map:TX.fac,emissiveMap:TX.facLit,emissive:C('#ffffff'),emissiveIntensity:.85,color:C(c),roughness:.7,metalness:.1}));
    const roofM=std('roofm',{map:TX.roof,roughness:.95});
    for(const[x,y,w,d,h]of blds){const g=new T.BoxGeometry(w,h,d);const uv=g.attributes.uv;
      // faces: px,nx,py,ny,pz,nz (4 verts each)
      for(let f=0;f<6;f++){const sx=f<2?d:w,sy=f===2||f===3?d:h;for(let v=0;v<4;v++){const i=f*4+v;uv.setXY(i,uv.getX(i)*sx/120,uv.getY(i)*sy/120);}}
      const fm=mats[rng()*mats.length|0];const b=new T.Mesh(g,[fm,fm,roofM,roofM,fm,fm]);b.position.set(x,h/2,y);b.castShadow=true;b.receiveShadow=true;bldG.add(b);
      if(rng()<.7){const ac=mesh(new T.BoxGeometry(26,12,18),std('ac',{color:C('#a5a8ac'),roughness:.6,metalness:.4}),true);ac.position.set(x+(rng()-.5)*w*.5,h+6,y+(rng()-.5)*d*.5);bldG.add(ac);}}}
  if(garage){const ceil=new T.Mesh(new T.PlaneGeometry(W+120,H+120),std('ceil',{map:TX.darkcon,color:C('#7a7d82'),roughness:.95}));ceil.rotation.x=Math.PI/2;ceil.position.set(W/2,96,H/2);world.add(ceil);
    const fix=std('fix',{color:C('#ffffff'),emissive:C('#fff4dc'),emissiveIntensity:2});
    for(let x=90;x<W;x+=200)for(let y=lv.start.y%200;y<H;y+=200){const f=new T.Mesh(new T.BoxGeometry(44,1.5,6),fix);f.position.set(x,95,y);world.add(f);}}
  // target marker
  const sp=lv.spot;
  const c=document.createElement('canvas');c.width=128;c.height=Math.max(64,Math.round(128*sp.w/sp.l));spotCtx=c.getContext('2d');spotTex=new T.CanvasTexture(c);spotTex.encoding=T.sRGBEncoding;
  spot=new T.Mesh(new T.PlaneGeometry(sp.l,sp.w),new T.MeshBasicMaterial({map:spotTex,transparent:true,depthWrite:false,toneMapped:false}));
  spot.rotation.x=-Math.PI/2;spot.rotation.z=-sp.a;spot.position.set(sp.x,.8,sp.y);spot.renderOrder=2;world.add(spot);
  const bt=tex(canvas(4,128,(g,w,h)=>{const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(255,198,41,0)');q.addColorStop(1,'rgba(255,198,41,.85)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);
  beacon=new T.Mesh(new T.CylinderGeometry(Math.min(sp.l,sp.w)*.42,Math.min(sp.l,sp.w)*.42,170,32,1,true),new T.MeshBasicMaterial({map:bt,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}));
  beacon.position.set(sp.x,85,sp.y);world.add(beacon);
  // sparks
  const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(new Float32Array(64*3),3));
  sparks=new T.Points(sg,new T.PointsMaterial({color:C('#ffd27a'),size:3.5,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));sparks.frustumCulled=false;world.add(sparks);
  player=null;movers3=[];
  camInit=false;
}
function ensurePlayer(car){
  const pid=car.id+'|'+car.color+'|'+JSON.stringify(car.rim||0);if(player&&player.userData.pid===pid&&player.parent===world)return;
  if(player&&player.parent)player.parent.remove(player);
  player=buildCar(car,'player');player.userData.pid=pid;world.add(player);
  headSpot=new T.SpotLight(C('#fff1d0'),0,700,.5,.6,1.2);headSpot.position.set(car.L/2-4,12,0);const tg=new T.Object3D();tg.position.set(car.L/2+200,-30,0);
  player.add(headSpot,tg);headSpot.target=tg;}
function syncMovers(list){
  while(movers3.length<list.length){const m=list[movers3.length];const o=buildCar(m.spec,true);world.add(o);movers3.push(o);o.userData.hg.forEach(h=>h.material.opacity=.8);}
  list.forEach((m,i)=>{const o=movers3[i];o.position.set(m.x,0,m.y);o.rotation.y=-m.a;o.userData.wheels.forEach(w=>w.rotation.z-=m.v*.016/6);});}
function syncTraffic(list,dt){const seen=new Set();
  for(const c of list){let o=trafficMeshes.get(c);if(!o){o=buildCar(c.spec,true);o.userData.hg.forEach(h=>h.material.opacity=.55);world.add(o);trafficMeshes.set(c,o);}
    seen.add(c);o.position.set(c.x,0,c.y);o.rotation.y=-c.a;o.userData.wheels.forEach(w=>w.rotation.z-=c.v*dt/6.4);
    const br=c.v<40;o.userData.tail.emissiveIntensity=br?2.2:ENVS.night>.3?1:.3;o.userData.tg.forEach(t=>t.material.opacity=br?.7:.12);
    const nl=ENVS.night>.3;o.userData.hg.forEach(h=>h.material.opacity=nl?.9:0);o.userData.head.emissiveIntensity=nl?3:.6;if(o.userData.beam)o.userData.beam.material.opacity=nl?ENVS.night*.45:0;}
  for(const[c,o]of trafficMeshes)if(!seen.has(c)){world.remove(o);trafficMeshes.delete(c);}}
function drawSpotTex(hold,t){const g=spotCtx,w=g.canvas.width,h=g.canvas.height,sp=lvRef.spot;g.clearRect(0,0,w,h);
  const ok=hold>0,p=Math.min(1,hold/.85),pulse=.5+.5*Math.sin(t*4);
  g.fillStyle=ok?`rgba(61,220,132,${.25+.3*p})`:`rgba(255,198,41,${.16+.12*pulse})`;g.fillRect(0,0,w,h);
  if(ok){g.fillStyle='rgba(61,220,132,.6)';g.fillRect(0,0,w*p,h);}
  g.setLineDash([10,7]);g.lineDashOffset=-t*30;g.strokeStyle=ok?'#3ddc84':'#ffc629';g.lineWidth=5;g.strokeRect(3,3,w-6,h-6);g.setLineDash([]);
  g.fillStyle='rgba(255,198,41,.85)';
  if(sp.req){const d=sp.req==='forward'?1:-1,s=Math.min(w,h)*.3;g.save();g.translate(w/2,h/2);g.scale(d,1);g.beginPath();g.moveTo(s*1.4,0);g.lineTo(0,-s);g.lineTo(0,-s*.4);g.lineTo(-s*1.3,-s*.4);g.lineTo(-s*1.3,s*.4);g.lineTo(0,s*.4);g.lineTo(0,s);g.closePath();g.fill();g.restore();}
  else{g.save();g.translate(w/2,h/2);g.rotate(-Math.PI/2);g.font=`${Math.min(w,h)*.6}px "Russo One",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.globalAlpha=ok?.35:.85;g.fillText('P',0,2);g.restore();}
  spotTex.needsUpdate=true;}

/* ---------- foliage, contact shadows, surface detail ---------- */
let LEAF=null;
function leafTex(){if(LEAF)return LEAF;const c=canvas(256,256,(g,w,h)=>{g.clearRect(0,0,w,h);const r=mulberry32(31);
    for(let i=0;i<1400;i++){const x=w/2+(r()-.5)*w*.95*Math.sqrt(r()),y=h/2+(r()-.5)*h*.95*Math.sqrt(r());const d=Math.hypot((x-w/2)/(w/2),(y-h/2)/(h/2));if(d>.98)continue;
      const shade=.55+.45*(1-y/h)*(1-d*.4)+r()*.15;g.fillStyle=`rgb(${(60*shade)|0},${(118*shade)|0},${(42*shade)|0})`;
      g.save();g.translate(x,y);g.rotate(r()*TAU);g.beginPath();g.ellipse(0,0,3.2+r()*3,1.6+r()*1.6,0,0,TAU);g.fill();g.restore();}});
  LEAF=new T.CanvasTexture(c);LEAF.encoding=T.sRGBEncoding;LEAF.anisotropy=4;return LEAF;}
function crownCards(){const L=[];for(let i=0;i<4;i++){const g=new T.PlaneGeometry(2,1.9);L.push([g,new T.Matrix4().makeRotationY(i*Math.PI/4)]);}
  for(const t of[-.55,.55]){const g=new T.PlaneGeometry(1.8,1.8);L.push([g,new T.Matrix4().compose(new T.Vector3(0,t*.3,0),new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2+t*.4,0,t)),new T.Vector3(1,1,1))]);}
  const parts=L.map(([g,m])=>{g.applyMatrix4(m);return g;});
  // merge keeping uvs
  let n=0;parts.forEach(g=>{n+=g.index?g.index.count:g.attributes.position.count;});const pos=[],nor=[],uv=[];
  for(const g0 of parts){const g=g0.toNonIndexed();pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  // normals pointing outwards (soft, rounded shading for the crown)
  const p=g.attributes.position,no=g.attributes.normal;for(let i=0;i<p.count;i++){const v=new T.Vector3(p.getX(i),p.getY(i)+.3,p.getZ(i)).normalize();no.setXYZ(i,v.x,v.y,v.z);}
  return g;}
let BLOB=null;
function blobTex(){if(BLOB)return BLOB;BLOB=tex(canvas(128,128,(g,w,h)=>{const q=g.createRadialGradient(64,64,10,64,64,64);q.addColorStop(0,'rgba(0,0,0,.75)');q.addColorStop(.55,'rgba(0,0,0,.45)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);return BLOB;}
const BLOBM=new T.MeshBasicMaterial({color:0x000000,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,toneMapped:false});
function blobMesh(L,W){const m=new T.Mesh(new T.PlaneGeometry(L*1.22,W*1.55),BLOBM);if(!BLOBM.map)BLOBM.map=blobTex();BLOBM.alphaMap=null;m.rotation.x=-Math.PI/2;m.position.y=.7;m.renderOrder=1;return m;}
let AOT=null;
function aoTex(){if(AOT)return AOT;AOT=tex(canvas(4,64,(g,w,h)=>{const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(0,0,0,.55)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);return AOT;}
function aoStrips(rects,y,width){const b=GB();for(const[x0,z0,x1,z1]of rects){const w=width;
    const q=(ax,az,bx,bz,cx,cz,dx,dz)=>gbQuad(b,[ax,y,az],[bx,y,bz],[cx,y,cz],[dx,y,dz],0,1,0,[0,1],[1,1],[1,0],[0,0]);
    q(x0,z1,x1,z1,x1+w,z1+w,x0-w,z1+w);q(x1,z0,x0,z0,x0-w,z0-w,x1+w,z0-w);q(x1,z1,x1,z0,x1+w,z0-w,x1+w,z1+w);q(x0,z0,x0,z1,x0-w,z1+w,x0-w,z0-w);}
  return new T.Mesh(gbGeo(b),new T.MeshBasicMaterial({map:aoTex(),color:0x000000,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,toneMapped:false}));}
function asphaltMaps(){if(TX.aN)return;const S=256,hh=new Float32Array(S*S),r=mulberry32(55);
  for(let i=0;i<S*S;i++)hh[i]=r();for(let k=0;k<5;k++){const t=new Float32Array(hh);for(let y=0;y<S;y++)for(let x=0;x<S;x++){let a=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)a+=t[((y+dy+S)%S)*S+((x+dx+S)%S)];hh[y*S+x]=a/9;}}
  const nc=canvas(S,S,(g,w,h)=>{const im=g.createImageData(S,S);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x;const dx=(hh[y*S+(x+1)%S]-hh[y*S+(x-1+S)%S])*16,dy=(hh[((y+1)%S)*S+x]-hh[((y-1+S)%S)*S+x])*16;
      const l=Math.hypot(dx,dy,1);im.data[i*4]=(-dx/l*.5+.5)*255;im.data[i*4+1]=(-dy/l*.5+.5)*255;im.data[i*4+2]=(1/l*.5+.5)*255;im.data[i*4+3]=255;}g.putImageData(im,0,0);});
  TX.aN=new T.CanvasTexture(nc);TX.aN.wrapS=TX.aN.wrapT=T.RepeatWrapping;TX.aN.anisotropy=MAXANI;
  const rc=canvas(256,256,(g,w,h)=>{g.fillStyle='#ffffff';g.fillRect(0,0,w,h);const r2=mulberry32(56);for(let i=0;i<9;i++){const x=r2()*w,y=r2()*h,rad=14+r2()*36;const q=g.createRadialGradient(x,y,0,x,y,rad);q.addColorStop(0,'rgba(20,20,20,1)');q.addColorStop(.7,'rgba(40,40,40,.9)');q.addColorStop(1,'rgba(255,255,255,0)');
      for(const ox of[-w,0,w])for(const oy of[-h,0,h]){g.save();g.translate(ox,oy);g.fillStyle=q;g.beginPath();g.ellipse(x,y,rad*1.6,rad,r2(),0,TAU);g.fill();g.restore();}}});
  TX.aR=new T.CanvasTexture(rc);TX.aR.wrapS=TX.aR.wrapT=T.RepeatWrapping;}

/* ---------- open world ---------- */
function GB(){return{p:[],n:[],u:[]};}
function gbQuad(b,a,c,d,e,nx,ny,nz,ua,uc,ud,ue){ // 4 corners (each [x,y,z]) counter-clockwise seen from the normal side
  b.p.push(...a,...c,...d,...a,...d,...e);for(let i=0;i<6;i++)b.n.push(nx,ny,nz);b.u.push(...ua,...uc,...ud,...ua,...ud,...ue);}
function gbTop(b,x0,z0,x1,z1,y,s){gbQuad(b,[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],0,1,0,[x0/s,-z1/s],[x1/s,-z1/s],[x1/s,-z0/s],[x0/s,-z0/s]);}
function gbBox(b,x0,z0,x1,z1,y0,y1,s,top){ // sides (+top) with planar uvs
  if(top!==false)gbTop(b,x0,z0,x1,z1,y1,s);
  gbQuad(b,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],0,0,1,[x0/s,y0/s],[x1/s,y0/s],[x1/s,y1/s],[x0/s,y1/s]);
  gbQuad(b,[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],0,0,-1,[-x1/s,y0/s],[-x0/s,y0/s],[-x0/s,y1/s],[-x1/s,y1/s]);
  gbQuad(b,[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],1,0,0,[-z1/s,y0/s],[-z0/s,y0/s],[-z0/s,y1/s],[-z1/s,y1/s]);
  gbQuad(b,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],-1,0,0,[z0/s,y0/s],[z1/s,y0/s],[z1/s,y1/s],[z0/s,y1/s]);}
function gbGeo(b){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.u,2));g.computeBoundingSphere();return g;}
function facadeTex(style,lit,seed){const r=mulberry32(seed);return canvas(256,256,(g,w,h)=>{
  const base=['#7f97ad','#b9b4aa','#9a5b46','#d8cdb5','#5b6068','#ece8df'][style],win=style===0?'#4a6f93':'#33475c';
  if(lit){g.fillStyle='#000';g.fillRect(0,0,w,h);}else{g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<1500;i++){g.fillStyle=`rgba(0,0,0,${r()*.06})`;g.fillRect(r()*w,r()*h,2,2);}}
  for(let y=0;y<4;y++)for(let x=0;x<6;x++){const X=x*42.6,Y=y*64;
    if(style===0){if(lit){if(r()<.25){g.fillStyle='#ffdca0';g.fillRect(X+2,Y+3,39,58);}}else{const q=g.createLinearGradient(X,Y,X+42,Y+64);q.addColorStop(0,'#3d5d7d');q.addColorStop(1,'#88a8c4');g.fillStyle=q;g.fillRect(X+2,Y+3,39,58);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(X+2,Y+3,12,58);}continue;}
    const wx=X+9,wy=Y+14,ww=25,wh=style===1?30:34;
    if(lit){if(r()<.2){g.fillStyle=['#ffd391','#ffe7b8','#ffc070','#cfe6ff'][r()*4|0];g.fillRect(wx,wy,ww,wh);}continue;}
    g.fillStyle='rgba(0,0,0,.25)';g.fillRect(wx-2,wy-2,ww+4,wh+5);
    const q=g.createLinearGradient(wx,wy,wx+ww,wy+wh);q.addColorStop(0,win);q.addColorStop(1,'#7690a8');g.fillStyle=q;g.fillRect(wx,wy,ww,wh);
    g.fillStyle='rgba(255,255,255,.5)';g.fillRect(wx+ww/2-1,wy,2,wh);g.fillStyle=style===2?'#d9cfc2':'rgba(255,255,255,.35)';g.fillRect(wx-3,wy+wh+2,ww+6,3);
    if(style===2||style===3){g.fillStyle='rgba(0,0,0,.18)';g.fillRect(X,Y+62,42.6,2);}
    if(style===1){g.fillStyle='rgba(0,0,0,.12)';g.fillRect(X,Y+52,42.6,12);}}});}
function facadeNormal(style){const S=256,hh=new Float32Array(S*S).fill(1);
  const rect=(x,y,w,h,v)=>{for(let j=Math.max(0,y|0);j<Math.min(S,(y+h)|0);j++)for(let i=Math.max(0,x|0);i<Math.min(S,(x+w)|0);i++)hh[j*S+i]=v;};
  for(let y=0;y<4;y++)for(let x=0;x<6;x++){const X=x*42.6,Y=y*64;
    if(style===0){rect(X+2,Y+3,39,58,.55);continue;}
    const wx=X+9,wy=Y+14,ww=25,wh=style===1?30:34;rect(wx-2,wy-2,ww+4,wh+5,.8);rect(wx,wy,ww,wh,0);rect(wx+ww/2-1,wy,2,wh,.5);rect(wx-3,wy+wh+2,ww+6,3,1.35);
    if(style===2||style===3)rect(X,Y+61,42.6,3,1.25);}
  const c=canvas(S,S,(g)=>{const im=g.createImageData(S,S);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x;
      const dx=(hh[y*S+Math.min(S-1,x+1)]-hh[y*S+Math.max(0,x-1)])*2.2,dy=(hh[Math.min(S-1,y+1)*S+x]-hh[Math.max(0,y-1)*S+x])*2.2;const l=Math.hypot(dx,dy,1);
      im.data[i*4]=(-dx/l*.5+.5)*255;im.data[i*4+1]=(dy/l*.5+.5)*255;im.data[i*4+2]=(1/l*.5+.5)*255;im.data[i*4+3]=255;}g.putImageData(im,0,0);});
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=MAXANI;return t;}
const FAC=[0,1,2,3,4,5].map(i=>({map:tex(facadeTex(i,false,i*11+3),true),em:tex(facadeTex(i,true,i*11+3),true),nm:facadeNormal(i)}));
TX.shop=tex(canvas(256,64,(g,w,h)=>{g.fillStyle='#2b2d31';g.fillRect(0,0,w,h);const r=mulberry32(4);
  for(let i=0;i<4;i++){const X=i*64;const q=g.createLinearGradient(X,14,X,60);q.addColorStop(0,'#24384c');q.addColorStop(1,'#6f8ba3');g.fillStyle=q;g.fillRect(X+4,16,56,46);
    g.fillStyle=['#2c3e50','#7b3b2e','#24463a','#4a3a2a','#3b3f46','#6a5a3a'][r()*6|0];g.fillRect(X+2,2,60,12);g.fillStyle='rgba(255,246,225,.85)';const n=3+(r()*4|0),x0=X+32-n*4;for(let k=0;k<n;k++)g.fillRect(x0+k*8,5,6,6);
    g.fillStyle='rgba(255,255,255,.18)';g.fillRect(X+4,16,18,46);g.fillStyle='#1a1c20';g.fillRect(X+31,16,2,46);}}),true);
TX.shopLit=tex(canvas(256,64,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);for(let i=0;i<4;i++){g.fillStyle='rgba(255,224,170,.55)';g.fillRect(i*64+4,16,56,46);}}),true);
TX.asphalt=tex(canvas(512,512,(g,w,h)=>{noise(g,w,h,'#3d4044',.07,30000,21);{const r=mulberry32(77);for(let i=0;i<1800;i++){const v=40+r()*30|0;g.fillStyle=`rgba(${v},${v+2},${v+4},.5)`;g.beginPath();g.arc(r()*w,r()*h,.6+r()*1.4,0,TAU);g.fill();}}for(let i=0;i<14;i++){g.strokeStyle='rgba(0,0,0,.25)';let x=Math.random()*w,y=Math.random()*h;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++)g.lineTo(x+=Math.random()*30-15,y+=Math.random()*30-15);g.stroke();}}),true);
TX.paving=tex(canvas(256,256,(g,w,h)=>{noise(g,w,h,'#97938a',.08,5000,22);{const r=mulberry32(9);for(let y=0;y<4;y++)for(let x=0;x<4;x++){g.fillStyle=`rgba(${r()<.5?'0,0,0':'255,255,255'},${r()*.06})`;g.fillRect(x*64,y*64,64,64);}}g.strokeStyle='rgba(50,46,40,.4)';g.lineWidth=2;for(let i=0;i<=256;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i,256);g.moveTo(0,i);g.lineTo(256,i);g.stroke();}}),true);
TX.plaza=tex(canvas(256,256,(g,w,h)=>{noise(g,w,h,'#b7ab98',.1,5000,23);g.strokeStyle='rgba(80,70,60,.25)';for(let y=0;y<256;y+=32)for(let x=(y/32)%2*16;x<256;x+=32){g.strokeRect(x,y,32,32);}}),true);
TX.grass=tex(canvas(256,256,(g,w,h)=>{noise(g,w,h,'#4a7033',.14,9000,24);const r=mulberry32(5);for(let i=0;i<40;i++){const x=r()*w,y=r()*h,rad=10+r()*30;const q=g.createRadialGradient(x,y,0,x,y,rad);q.addColorStop(0,r()<.5?'rgba(120,130,50,.18)':'rgba(20,50,15,.2)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x-rad,y-rad,rad*2,rad*2);}for(let i=0;i<900;i++){g.strokeStyle=`rgba(${r()<.5?'40,80,25':'130,170,80'},.35)`;g.beginPath();const x=r()*w,y=r()*h;g.moveTo(x,y);g.lineTo(x+r()*3-1.5,y-3-r()*4);g.stroke();}}),true);
TX.gravel=tex(canvas(128,128,(g,w,h)=>{noise(g,w,h,'#6f6c66',.25,4000,25);}),true);
const MW={};
function worldMats(){if(MW.road)return MW;
  asphaltMaps();MW.road=new T.MeshStandardMaterial({map:TX.asphalt,roughness:.93,normalMap:TX.aN,normalScale:new T.Vector2(.035,.035)});
  MW.white=new T.MeshStandardMaterial({color:C('#eceae2'),roughness:.7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  MW.yellow=new T.MeshStandardMaterial({color:C('#e9bd2b'),roughness:.7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  MW.walk=new T.MeshStandardMaterial({map:TX.paving,roughness:.9});MW.plaza=new T.MeshStandardMaterial({map:TX.plaza,roughness:.9});
  MW.grass=new T.MeshStandardMaterial({map:TX.grass,roughness:1});MW.roof=new T.MeshStandardMaterial({map:TX.gravel,roughness:1});
  MW.parapet=new T.MeshStandardMaterial({color:C('#8d8a84'),roughness:.85});MW.canopy=new T.MeshStandardMaterial({color:C('#2a2d32'),roughness:.5,metalness:.4});MW.band=new T.MeshStandardMaterial({color:C('#cfc8bb'),roughness:.8});
  MW.fac=FAC.map((f,i)=>new T.MeshStandardMaterial({map:f.map,normalMap:f.nm,normalScale:new T.Vector2(1.4,1.4),emissiveMap:f.em,emissive:C('#ffffff'),emissiveIntensity:.9,roughness:i===0?.25:.8,metalness:i===0?.5:.05,envMapIntensity:i===0?1.4:.6}));
  MW.shop=new T.MeshStandardMaterial({map:TX.shop,emissiveMap:TX.shopLit,emissive:C('#ffffff'),emissiveIntensity:.8,roughness:.4,metalness:.2});
  MW.metal=new T.MeshStandardMaterial({color:C('#3a3d42'),roughness:.45,metalness:.7});MW.ac=new T.MeshStandardMaterial({color:C('#b0b3b7'),roughness:.5,metalness:.5});
  MW.bulb=new T.MeshStandardMaterial({color:C('#fff6dc'),emissive:C('#fff1c8'),emissiveIntensity:1.6});
  MW.wood=new T.MeshStandardMaterial({color:C('#8a6440'),roughness:.8});
  MW.tl={};for(const ax of[0,1])for(const c of['r','y','g'])MW.tl[ax+c]=new T.MeshStandardMaterial({color:C(c==='r'?'#3a0606':c==='y'?'#3a2a04':'#05300f'),emissive:C(c==='r'?'#ff2a1a':c==='y'?'#ffb21a':'#2bff6a'),emissiveIntensity:0});
  return MW;}
let washSpin=0,washBrushes=[],zoneRings=[],WD=null,trafficMeshes=new Map(),tlMats=null,jobMark=null,hqMark=null,skid=null,smoke=null,camBlock=null;
function setWorld(Wd){
  if(world){scene.remove(world);disposeTree(world);}
  chalG=null;gpsG=null;chalCones=[];chalGates=[];
  needCapture=true;
  world=new T.Group();scene.add(world);lvRef=null;WD=Wd;theme='city';trafficMeshes=new Map();bldG=new T.Group();world.add(bldG);
  const mw=worldMats();
  scene.environment=ENV.day;scene.fog=new T.Fog(C('#d9b896'),2600,11000);scene.background=null;sky.visible=true;
  sun.intensity=2.3;sun.color=C('#ffd2a1');hemi.intensity=.55;hemi.color=C('#cfe0ff');hemi.groundColor=C('#6b5a48');ren.toneMappingExposure=.92;
  const E=Wd.E,NB=Wd.NB,RW=Wd.RW,SW=Wd.SW,CB=WORLD.CURB,cN=WORLD.cN;
  // base road surface + outskirts
  const road=new T.Mesh(new T.PlaneGeometry(E+600,E+600),mw.road);road.rotation.x=-Math.PI/2;road.position.set(E/2,0,E/2);road.receiveShadow=true;
  {const uv=road.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(E+600)/420,uv.getY(i)*(E+600)/420);}world.add(road);
  const out=new T.Mesh(new T.PlaneGeometry(60000,60000),mw.grass);out.rotation.x=-Math.PI/2;out.position.set(E/2,-14,E/2);out.receiveShadow=true;
  {const uv=out.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*150,uv.getY(i)*150);}world.add(out);
  // markings
  const wb=GB(),yb=GB();const y=.35;
  const hq=(b,x0,z0,x1,z1)=>gbTop(b,Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1),y,100);
  for(let k=0;k<=NB;k++){const c=cN(k);
    for(let s=0;s<NB;s++){const a=cN(s)+RW/2,b=cN(s+1)-RW/2;
      // roads along x (z = c) and along z (x = c)
      for(const along of[0,1]){const L=(x0,x1,off,w,bb)=>along?hq(bb,c+off-w/2,x0,c+off+w/2,x1):hq(bb,x0,c+off-w/2,x1,c+off+w/2);
        L(a+60,b-60,-5,3,yb);L(a+60,b-60,5,3,yb);
        for(const sg of[-1,1]){for(let x=a+90;x<b-90;x+=60)L(x,x+30,sg*75,2.5,wb);L(a,b,sg*162,3,wb);}
        // stop lines & crosswalks at both ends
        for(const[e,dir]of[[a,1],[b,-1]]){const sl=e+dir*66;
          if(along)hq(wb,c+(dir>0?-170:0),sl-3,c+(dir>0?0:170),sl+3);else hq(wb,sl-3,c+(dir>0?0:-170),sl+3,c+(dir>0?170:0));
          for(let t=-150;t<=150;t+=30){const z0=c+t-9,z1=c+t+9;if(along)hq(wb,z0,e+dir*8,z1,e+dir*52);else hq(wb,e+dir*8,z0,e+dir*52,z1);}}}}}
  // sidewalks, plazas, parks, lots
  const walk=GB(),plaza=GB(),grass=GB(),stall=GB();const pathB=GB();
  const parkedList=[];
  for(const bk of Wd.blocks){const{x0,z0,x1,z1}=bk;
    const ring=[[x0,z0,x1,z0+SW],[x0,z1-SW,x1,z1],[x0,z0+SW,x0+SW,z1-SW],[x1-SW,z0+SW,x1,z1-SW]];
    for(const r of ring){let parts=[r];if(bk.gapR){const g=bk.gapR;parts=[];for(const[a,b_,c,d]of[r]){
          if(g.x0>=a&&g.x1<=c&&g.z0<=b_+1&&g.z1>=d-1){parts.push([a,b_,g.x0,d],[g.x1,b_,c,d]);}
          else if(g.z0>=b_&&g.z1<=d&&g.x0<=a+1&&g.x1>=c-1){parts.push([a,b_,c,g.z0],[a,g.z1,c,d]);}else parts.push([a,b_,c,d]);}}
      for(const[a,b_,c,d]of parts)if(c-a>1&&d-b_>1)gbBox(walk,a,b_,c,d,0,CB,160);}
    const ix0=x0+SW,iz0=z0+SW,ix1=x1-SW,iz1=z1-SW;
    if(bk.t==='city')gbBox(plaza,ix0,iz0,ix1,iz1,0,CB,180);
    else if(bk.t==='park'){gbBox(grass,ix0,iz0,ix1,iz1,0,CB,260);const cx=(x0+x1)/2,cz=(z0+z1)/2;gbTop(pathB,cx-40,iz0,cx+40,iz1,CB+.3,160);gbTop(pathB,ix0,cz-40,ix1,cz+40,CB+.3,160);}
  }
  for(const lot of Wd.lots)for(const st of lot.stalls){const c=Math.cos(st.a),s=Math.sin(st.a);
    for(const sd of[-1,1]){const ex=-s*sd*st.w/2,ez=c*sd*st.w/2;const ax=st.x+ex-c*st.l/2,az=st.z+ez-s*st.l/2,bx=st.x+ex+c*st.l/2,bz=st.z+ez+s*st.l/2;
      // thin line as a quad
      const nx=-(bz-az),nz=bx-ax,nl=Math.hypot(nx,nz)||1,hx=nx/nl*1.6,hz=nz/nl*1.6;
      gbQuad(stall,[ax-hx,y,az-hz],[ax+hx,y,az+hz],[bx+hx,y,bz+hz],[bx-hx,y,bz-hz],0,1,0,[0,0],[0,0],[0,0],[0,0]);}
    if(st.spec)(lot._p||(lot._p=[])).push({spec:st.spec,x:st.x,z:st.z,a:Wd.obs.find(o=>o.spec===st.spec).a});}
  const addM=(b,m,rs,cs)=>{if(!b.p.length)return null;const ms=new T.Mesh(gbGeo(b),m);ms.receiveShadow=rs!==false;ms.castShadow=!!cs;world.add(ms);return ms;};
  addM(wb,mw.white);addM(yb,mw.yellow);addM(walk,mw.walk);addM(plaza,mw.plaza);addM(grass,mw.grass);addM(pathB,mw.walk);addM(stall,mw.white);
  // fix winding of the line quads: double sided for safety
  mw.white.side=T.DoubleSide;
  // parked cars, merged per lot (so whole lots can be culled)
  for(const lot of Wd.lots)if(lot._p)world.add(staticCars(lot._p));
  // buildings
  const fb=FAC.map(()=>GB()),shopB=GB(),roofB=GB(),parB=GB(),acB=GB(),canB=GB(),bandB=GB();const rng=mulberry32(99);
  for(const b of Wd.buildings){const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2;
    if(b.hq||b.style>=8)continue;
    const st=b.style%6,shopH=b.h>200&&st!==0?80:0;
    // facade (scaled so one texture tile = 6 windows x 4 floors = 256 x 280 units)
    const fbb=fb[st];const sx=256,sy=280;
    const side=(ax,az,bx,bz,nx,nz)=>{const L=Math.hypot(bx-ax,bz-az);
      gbQuad(fbb,[ax,shopH+CB,az],[bx,shopH+CB,bz],[bx,b.h,bz],[ax,b.h,az],nx,0,nz,[0,shopH/sy],[L/sx,shopH/sy],[L/sx,b.h/sy],[0,b.h/sy]);
      if(shopH)gbQuad(shopB,[ax,CB,az],[bx,CB,bz],[bx,shopH+CB,bz],[ax,shopH+CB,az],nx,0,nz,[0,0],[L/256,0],[L/256,1],[0,1]);};
    side(x0,z1,x1,z1,0,1);side(x1,z0,x0,z0,0,-1);side(x1,z1,x1,z0,1,0);side(x0,z0,x0,z1,-1,0);
    gbTop(roofB,x0,z0,x1,z1,b.h,200);
    const ring=(y0,y1,o,B_)=>{gbBox(B_,x0-o,z0-o,x1+o,z0,y0,y1,100,true);gbBox(B_,x0-o,z1,x1+o,z1+o,y0,y1,100,true);gbBox(B_,x0-o,z0,x0,z1,y0,y1,100,true);gbBox(B_,x1,z0,x1+o,z1,y0,y1,100,true);};
    if(shopH){ring(shopH+CB-2,shopH+CB+4,16,canB);const y=shopH+CB-2,o=16,bq=(ax,az,bx,bz)=>gbQuad(canB,[ax,y,az],[bx,y,az],[bx,y,bz],[ax,y,bz],0,-1,0,[0,0],[1,0],[1,1],[0,1]);
      bq(x0-o,z0-o,x1+o,z0);bq(x0-o,z1,x1+o,z1+o);bq(x0-o,z0,x0,z1);bq(x1,z0,x1+o,z1);}
    ring(b.h-14,b.h-4,st===0?3:7,parB);
    if(st>=1&&st!==4){for(let y=shopH+CB+70;y<b.h-60;y+=70)ring(y-3,y,2.2,bandB);}
    if(st!==0)for(const[cx,cz]of[[x0,z0],[x1,z0],[x0,z1],[x1,z1]])gbBox(bandB,cx-5,cz-5,cx+5,cz+5,shopH+CB,b.h-14,100,false);
    const t=6;gbBox(parB,x0,z0,x1,z0+t,b.h,b.h+10,100);gbBox(parB,x0,z1-t,x1,z1,b.h,b.h+10,100);gbBox(parB,x0,z0+t,x0+t,z1-t,b.h,b.h+10,100);gbBox(parB,x1-t,z0+t,x1,z1-t,b.h,b.h+10,100);
    const n=1+(rng()*3|0);for(let k=0;k<n;k++){const ax=x0+30+rng()*(b.w-90),az=z0+30+rng()*(b.d-80),w=30+rng()*30,d=22+rng()*20,h=14+rng()*14;gbBox(acB,ax,az,ax+w,az+d,b.h,b.h+h,60);}
    if(rng()<.35&&b.h>500){const cx=b.x+(rng()-.5)*b.w*.4,cz=b.z+(rng()-.5)*b.d*.4;gbBox(acB,cx-22,cz-22,cx+22,cz+22,b.h,b.h+26,60);gbBox(acB,cx-16,cz-16,cx+16,cz+16,b.h+26,b.h+70,60);}
  }
  fb.forEach((b,i)=>{const m=addM(b,mw.fac[i],true,true);if(m){world.remove(m);bldG.add(m);}});
  for(const[b,m]of[[shopB,mw.shop],[roofB,mw.roof],[parB,mw.parapet],[acB,mw.ac],[canB,mw.canopy],[bandB,mw.band]]){const ms=addM(b,m,true,true);if(ms){world.remove(ms);bldG.add(ms);}}
  // ambient occlusion at the foot of every building
  {const R_=Wd.buildings.map(b=>[b.x-b.w/2,b.z-b.d/2,b.x+b.w/2,b.z+b.d/2]).concat(Wd.houses.map(h=>[h.x-h.w/2,h.z-h.d/2,h.x+h.w/2,h.z+h.d/2]));world.add(aoStrips(R_,CB+.5,46));}
  // HQ showroom
  {const b=Wd.buildings.find(q=>q.hq);const g=new T.Group();const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2;
    const wall=GB();gbBox(wall,x0,z0+20,x1,z1,0,b.h,200);
    g.add(new T.Mesh(gbGeo(wall),std('hqw',{color:C('#2c2f35'),roughness:.4,metalness:.4})));
    const glass=new T.Mesh(new T.BoxGeometry(b.w-80,b.h-70,6),new T.MeshPhysicalMaterial({color:C('#1a2a38'),metalness:.6,roughness:.05,envMapIntensity:2,emissive:C('#ffd9a0'),emissiveIntensity:.18}));glass.position.set(b.x,(b.h-70)/2+10,z0+18);g.add(glass);
    const frame=new T.Mesh(new T.BoxGeometry(b.w,30,40),std('hqf',{color:C('#ffc629'),roughness:.5}));frame.position.set(b.x,b.h-15,z0+20);g.add(frame);
    const sign=tex(canvas(1024,128,(gg,w,h)=>{gg.fillStyle='#14161a';gg.fillRect(0,0,w,h);gg.fillStyle='#ffc629';gg.font='86px "Russo One",Arial Black,sans-serif';gg.textAlign='center';gg.textBaseline='middle';gg.fillText('АВТОСАЛОН',w/2,h/2+4);}),false);
    const sm=new T.Mesh(new T.PlaneGeometry(600,75),new T.MeshBasicMaterial({map:sign,toneMapped:false}));sm.position.set(b.x,b.h+45,z0+18);sm.rotation.y=Math.PI;g.add(sm);
    const smb=new T.Mesh(new T.BoxGeometry(620,90,10),std('hqs',{color:C('#111316')}));smb.position.set(b.x,b.h+45,z0+26);g.add(smb);
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});world.add(g);
    hqMark=new T.Mesh(new T.RingGeometry(Wd.hq.r-14,Wd.hq.r,48),new T.MeshBasicMaterial({color:C('#ffc629'),transparent:true,opacity:.8,toneMapped:false,side:T.DoubleSide}));
    hqMark.rotation.x=-Math.PI/2;hqMark.position.set(Wd.hq.x,.8,Wd.hq.z);world.add(hqMark);}
  const inst=(geo,mat,list,fn,cast)=>{if(!list.length)return null;const im=new T.InstancedMesh(geo,mat,list.length);const m4_=new T.Matrix4();list.forEach((it,i)=>{fn(m4_,it,i);im.setMatrixAt(i,m4_);});im.castShadow=!!cast;im.receiveShadow=true;world.add(im);return im;};
  const Q=new T.Quaternion(),V3=(x,y,z)=>new T.Vector3(x,y,z),ONE=V3(1,1,1);
  // houses (residential district)
  if(Wd.houses.length){const wallC=['#e8dcc6','#cfd7dc','#e6c9a8','#d9d2c3','#c9b8a6'],roofC=['#8c3b2f','#4a4f57','#6b4a3a','#3d5a4f'];
    const hw=wallC.map(()=>GB()),hr=roofC.map(()=>GB());
    for(const h of Wd.houses){const x0=h.x-h.w/2,x1=h.x+h.w/2,z0=h.z-h.d/2,z1=h.z+h.d/2,b_=hw[h.c];
      const side=(ax,az,bx,bz,nx,nz)=>{const L=Math.hypot(bx-ax,bz-az);gbQuad(b_,[ax,CB,az],[bx,CB,bz],[bx,h.h,bz],[ax,h.h,az],nx,0,nz,[0,0],[L/120,0],[L/120,h.h/110],[0,h.h/110]);};
      side(x0,z1,x1,z1,0,1);side(x1,z0,x0,z0,0,-1);side(x1,z1,x1,z0,1,0);side(x0,z0,x0,z1,-1,0);
      const r=hr[h.r],rh=h.d*.42,y=h.h,ov=10;const rz0=z0-ov,rz1=z1+ov,rx0=x0-ov,rx1=x1+ov;
      const nA=[0,.8,-.6],nB=[0,.8,.6];
      gbQuad(r,[rx0,y,rz0],[rx0,y+rh,h.z],[rx1,y+rh,h.z],[rx1,y,rz0],...nA,[0,0],[0,1],[h.w/60,1],[h.w/60,0]);
      gbQuad(r,[rx1,y,rz1],[rx1,y+rh,h.z],[rx0,y+rh,h.z],[rx0,y,rz1],...nB,[0,0],[0,1],[h.w/60,1],[h.w/60,0]);
      gbQuad(b_,[x0,y,z1],[x0,y+rh,h.z],[x0,y+rh,h.z],[x0,y,z0],-1,0,0,[0,0],[.5,1],[.5,1],[1,0]);
      gbQuad(b_,[x1,y,z0],[x1,y+rh,h.z],[x1,y+rh,h.z],[x1,y,z1],1,0,0,[0,0],[.5,1],[.5,1],[1,0]);}
    const hwTex=tex(canvas(128,128,(g,w,h)=>{g.fillStyle='#ffffff';g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.05})`;g.fillRect(Math.random()*w,Math.random()*h,2,2);}
      g.fillStyle='#3d4e60';g.fillRect(30,34,34,40);g.fillStyle='#f4f1ea';g.fillRect(28,32,38,3);g.fillRect(28,74,38,4);g.fillRect(45,34,3,40);g.fillStyle='rgba(0,0,0,.2)';g.fillRect(0,124,128,4);}),true);
    const hwLit=tex(canvas(128,128,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);g.fillStyle='rgba(255,200,130,.85)';g.fillRect(30,34,34,40);}),true);
    const rTex=tex(canvas(64,64,(g,w,h)=>{g.fillStyle='#ffffff';g.fillRect(0,0,w,h);g.strokeStyle='rgba(0,0,0,.28)';g.lineWidth=2;for(let y=0;y<64;y+=8){g.beginPath();g.moveTo(0,y);g.lineTo(64,y);g.stroke();}for(let y=0;y<64;y+=8)for(let x=(y/8)%2*6;x<64;x+=12){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+8);g.stroke();}}),true);
    hw.forEach((b2,i)=>{const m=new T.MeshStandardMaterial({map:hwTex,emissiveMap:hwLit,emissive:C('#ffffff'),emissiveIntensity:0,color:C(wallC[i]),roughness:.85,side:T.DoubleSide});(MW.house||(MW.house=[])).push(m);const ms=addM(b2,m,true,true);if(ms){world.remove(ms);bldG.add(ms);}});
    hr.forEach((b2,i)=>{const ms=addM(b2,new T.MeshStandardMaterial({map:rTex,color:C(roofC[i]),roughness:.8,side:T.DoubleSide}),true,true);if(ms){world.remove(ms);bldG.add(ms);}});}
  // car wash
  if(Wd.wash){const w=Wd.wash,g=new T.Group(),wb2=GB();
    gbBox(wb2,w.x-w.w/2-28,w.z0,w.x-w.w/2,w.z1,0,170,120);gbBox(wb2,w.x+w.w/2,w.z0,w.x+w.w/2+28,w.z1,0,170,120);gbBox(wb2,w.x-w.w/2-28,w.z1,w.x+w.w/2+28,w.z1+28,0,170,120);
    gbBox(wb2,w.x-w.w/2-40,w.z0-20,w.x+w.w/2+40,w.z1+40,170,184,120);
    g.add(mesh(gbGeo(wb2),std('washw',{color:C('#e9eef2'),roughness:.5}),true));
    const band=new T.Mesh(new T.BoxGeometry(w.w+82,12,6),std('washb',{color:C('#1e88e5'),emissive:C('#1e88e5'),emissiveIntensity:.4}));band.position.set(w.x,164,w.z0-22);g.add(band);
    const st=tex(canvas(512,96,(gg,W_,H_)=>{gg.fillStyle='#1e88e5';gg.fillRect(0,0,W_,H_);gg.fillStyle='#fff';gg.font='64px "Russo One",sans-serif';gg.textAlign='center';gg.textBaseline='middle';gg.fillText('МОЙКА',W_/2,H_/2+3);}),false);
    const sm=new T.Mesh(new T.PlaneGeometry(220,42),new T.MeshBasicMaterial({map:st,toneMapped:false}));sm.position.set(w.x,200,w.z0-24);sm.rotation.y=Math.PI;g.add(sm);
    washBrushes=[];const bm=std('brush',{color:C('#2f6fd6'),roughness:.9});
    for(const sx of[-1,1])for(const zz of[w.z0+190,w.z0+320]){const b2=new T.Mesh(new T.CylinderGeometry(22,22,120,12,1),bm);b2.position.set(w.x+sx*(w.w/2-30),CB+60,zz);g.add(b2);washBrushes.push(b2);}
    const top=new T.Mesh(new T.CylinderGeometry(18,18,w.w-40,12),bm);top.rotation.z=Math.PI/2;top.position.set(w.x,140,w.z0+255);g.add(top);washBrushes.push(top);
    world.add(g);}
  // player's garage
  if(Wd.garageB){const b=Wd.garageB,g=new T.Group(),gb=GB();const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2;
    gbBox(gb,x0,z0,x1,z1,0,b.h,120);g.add(mesh(gbGeo(gb),std('garw',{color:C('#8a5a44'),roughness:.85}),true));
    const dt_=tex(canvas(64,128,(gg,W_,H_)=>{gg.fillStyle='#c9ccd0';gg.fillRect(0,0,W_,H_);gg.fillStyle='rgba(0,0,0,.18)';for(let y=0;y<H_;y+=10)gg.fillRect(0,y,W_,2);}),false);
    for(let k=-1;k<=1;k++){const d=new T.Mesh(new T.PlaneGeometry(190,120),new T.MeshStandardMaterial({map:dt_,roughness:.5,metalness:.5}));d.position.set(b.x+k*240,CB+60,z0-1);d.rotation.y=Math.PI;g.add(d);}
    const st=tex(canvas(512,96,(gg,W_,H_)=>{gg.fillStyle='#14161a';gg.fillRect(0,0,W_,H_);gg.fillStyle='#5fb8e6';gg.font='64px "Russo One",sans-serif';gg.textAlign='center';gg.textBaseline='middle';gg.fillText('ГАРАЖ',W_/2,H_/2+3);}),false);
    const sm=new T.Mesh(new T.PlaneGeometry(260,48),new T.MeshBasicMaterial({map:st,toneMapped:false}));sm.position.set(b.x,b.h+30,z0-2);sm.rotation.y=Math.PI;g.add(sm);world.add(g);}
  // zone rings
  zoneRings=[];const ZC={dealer:'#ffc629',garage:'#5fb8e6',gas:'#3ddc84',wash:'#4fc3f7',arena:'#ff8a3d'};
  for(const z of Wd.zones){if(z.kind==='dealer')continue;const r=new T.Mesh(new T.RingGeometry(z.r-12,z.r,48),new T.MeshBasicMaterial({color:C(ZC[z.kind]),transparent:true,opacity:.7,toneMapped:false,side:T.DoubleSide,depthWrite:false}));
    r.rotation.x=-Math.PI/2;r.position.set(z.x,CB+.9,z.z);if(z.kind==='gas'||z.kind==='arena')r.position.y=.9;world.add(r);zoneRings.push(r);}
  // road & place signs (one atlas texture, merged plates)
  if(Wd.signs.length){const K=['s40','s60','P','gas','wash','garage','dealer','arena'];const atlas=canvas(1024,128,(g,W_,H_)=>{
      K.forEach((k,i)=>{const x=i*128;g.fillStyle='#ffffff';g.fillRect(x,0,128,128);
        if(k[0]==='s'){g.fillStyle='#d32f2f';g.beginPath();g.arc(x+64,64,62,0,TAU);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x+64,64,48,0,TAU);g.fill();g.fillStyle='#111';g.font='700 52px Manrope,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(k.slice(1),x+64,67);}
        else{const col={P:'#1565c0',gas:'#2e7d32',wash:'#0277bd',garage:'#37474f',dealer:'#f9a825',arena:'#e65100'}[k];g.fillStyle=col;g.fillRect(x+4,4,120,120);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';
          const txt={P:'P',gas:'АЗС',wash:'МОЙКА',garage:'ГАРАЖ',dealer:'АВТО',arena:'ТРАССА'}[k];g.font=k==='P'?'700 92px Manrope,sans-serif':'800 30px Manrope,sans-serif';g.fillText(txt,x+64,66);}});});
    const at=tex(atlas,false),sb=GB(),poles=[];
    for(const sg of Wd.signs){const i=K.indexOf(sg.kind);if(i<0)continue;const ca=Math.cos(sg.a),sa=Math.sin(sg.a),hw2=14,y0=96,y1=124,u0=i/8,u1=(i+1)/8;
      const ax=sg.x-sa*hw2,az=sg.z+ca*hw2,bx=sg.x+sa*hw2,bz=sg.z-ca*hw2;
      gbQuad(sb,[ax,y0,az],[bx,y0,bz],[bx,y1,bz],[ax,y1,az],ca,0,sa,[u0,0],[u1,0],[u1,1],[u0,1]);poles.push(sg);}
    world.add(new T.Mesh(gbGeo(sb),new T.MeshStandardMaterial({map:at,roughness:.5,side:T.DoubleSide,emissive:C('#ffffff'),emissiveMap:at,emissiveIntensity:.15})));
    const pg=new T.CylinderGeometry(1.4,1.4,124,6);pg.translate(0,62,0);inst(pg,mw.metal,poles,(m,sg)=>m.compose(V3(sg.x,0,sg.z),Q.identity(),ONE),true);}
  // gas station
  if(Wd.gas){const g=Wd.gas;const can=new T.Mesh(new T.BoxGeometry(g.w+80,14,g.d+80),std('can',{color:C('#f4f4f2'),roughness:.5}));can.position.set(g.x,170,g.z);can.castShadow=true;world.add(can);
    const band=new T.Mesh(new T.BoxGeometry(g.w+84,8,g.d+84),std('canb',{color:C('#1f8a4c'),emissive:C('#1f8a4c'),emissiveIntensity:.3}));band.position.set(g.x,160,g.z);world.add(band);
    for(const[px,pz]of[[-240,-140],[240,-140],[-240,140],[240,140]]){const p=mesh(new T.CylinderGeometry(6,6,170,10),std('canp',{color:C('#d8d8d4')}),true);p.position.set(g.x+px,85,g.z+pz);world.add(p);}
    for(let k=-1;k<=1;k+=2)for(let m=-1;m<=1;m++){const p=mesh(new T.BoxGeometry(30,34,16),std('pump',{color:C('#c8202a'),roughness:.4}),true);p.position.set(g.x+m*150,17,g.z+k*70);world.add(p);}}
  // instanced street furniture
  const pole=new T.CylinderGeometry(1.6,2.3,170,8);pole.translate(0,85+CB,0);
  inst(pole,mw.metal,Wd.lamps,(m,l)=>m.compose(V3(l.x,0,l.z),Q.identity(),ONE),true);
  const arm=new T.BoxGeometry(40,2.4,3);arm.translate(18,168+CB,0);const head=new T.BoxGeometry(18,4,9);head.translate(36,166+CB,0);const bulb=new T.BoxGeometry(14,.8,6);bulb.translate(36,163.6+CB,0);
  const qa=l=>new T.Quaternion().setFromAxisAngle(V3(0,1,0),-l.a);
  inst(merge([[arm,null],[head,null]]),mw.metal,Wd.lamps,(m,l)=>m.compose(V3(l.x,0,l.z),qa(l),ONE),true);
  inst(bulb,mw.bulb,Wd.lamps,(m,l)=>m.compose(V3(l.x,0,l.z),qa(l),ONE));
  {const pt=tex(canvas(128,128,(g,w,h)=>{const q=g.createRadialGradient(64,64,0,64,64,64);q.addColorStop(0,'rgba(255,214,150,.9)');q.addColorStop(.5,'rgba(255,200,130,.35)');q.addColorStop(1,'rgba(255,200,130,0)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);
    MW.pool=new T.MeshBasicMaterial({map:pt,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3});
    const pg=new T.PlaneGeometry(230,230);pg.rotateX(-Math.PI/2);const pi=new T.InstancedMesh(pg,MW.pool,Wd.lamps.length);const m_=new T.Matrix4();
    Wd.lamps.forEach((l,i)=>{m_.makeTranslation(l.x+Math.cos(l.a)*36,CB+.6,l.z+Math.sin(l.a)*36);pi.setMatrixAt(i,m_);});pi.frustumCulled=false;world.add(pi);}
  // traffic lights: post + two heads (one per axis)
  const tpost=new T.CylinderGeometry(2.4,2.8,120,8);tpost.translate(0,60+CB,0);
  inst(tpost,mw.metal,Wd.tl,(m,t)=>m.compose(V3(t.x,0,t.z),Q.identity(),ONE),true);
  const hb=new T.BoxGeometry(9,30,9);hb.translate(0,108+CB,0);inst(hb,MW.metal,Wd.tl,(m,t)=>m.compose(V3(t.x,0,t.z),Q.identity(),ONE),true);
  const lampG=new T.SphereGeometry(2.6,6,4);
  tlMats=mw.tl;
  for(const ax of[0,1])['r','y','g'].forEach((c,ci)=>{const yy=118-ci*9.5+CB;
    inst(lampG,mw.tl[ax+c],Wd.tl,(m,t)=>{const fx=ax===0?-t.sx:0,fz=ax===1?-t.sz:0;m.compose(V3(t.x+fx*5,yy,t.z+fz*5),Q.identity(),ONE);});});
  // trees
  if(Wd.trees.length){const N=Wd.trees.length;
    const trunk=new T.InstancedMesh(new T.CylinderGeometry(2.2,3.8,52,7),std('trunk',{color:C('#5a4330'),roughness:.9}),N);
    const core=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),std('leafcore',{color:C('#2d4a22'),roughness:.9}),N);
    const LT=leafTex(),lm=new T.MeshStandardMaterial({map:LT,alphaTest:.42,side:T.DoubleSide,roughness:.75,color:0xffffff});
    const cards=crownCards();const crown=new T.InstancedMesh(cards,lm,N);
    crown.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:LT,alphaTest:.42});
    const mm=new T.Matrix4(),q=new T.Quaternion(),col=new T.Color();const r=mulberry32(7);
    Wd.trees.forEach((t,i)=>{const s_=t.r/26;mm.compose(V3(t.x,26*s_+CB,t.z),q.identity(),V3(s_,s_,s_));trunk.setMatrixAt(i,mm);
      mm.compose(V3(t.x,52*s_+CB+t.r*.55,t.z),q.setFromAxisAngle(V3(0,1,0),r()*TAU),V3(t.r*1.15,t.r*1.05,t.r*1.15));crown.setMatrixAt(i,mm);
      col.setHSL(.22+r()*.07,.35+r()*.2,.42+r()*.14);crown.setColorAt(i,col);
      mm.compose(V3(t.x,52*s_+CB+t.r*.5,t.z),q.identity(),V3(t.r*.72,t.r*.6,t.r*.72));core.setMatrixAt(i,mm);});
    trunk.castShadow=crown.castShadow=core.castShadow=true;crown.receiveShadow=true;world.add(trunk,core,crown);}
  // benches
  inst(new T.BoxGeometry(50,4,14).translate(0,12+CB,0),mw.wood,Wd.benches,(m,b)=>m.compose(V3(b.x,0,b.z),new T.Quaternion().setFromAxisAngle(V3(0,1,0),-b.a),ONE),true);
  // guard rail around the city
  const gr=GB();gbBox(gr,-30,-30,E+30,-14,0,22,100);gbBox(gr,-30,E+14,E+30,E+30,0,22,100);gbBox(gr,-30,-14,-14,E+14,0,22,100);gbBox(gr,E+14,-14,E+30,E+14,0,22,100);
  addM(gr,std('rail',{color:C('#c9c7c0'),roughness:.4,metalness:.6}),true,true);
  // outskirts trees
  {const ring=[];const r=mulberry32(33);for(let i=0;i<260;i++){const side=r()*4|0,off=120+r()*900;const t=r()*(E+1600)-800;
      ring.push(side===0?{x:t,z:-off}:side===1?{x:t,z:E+off}:side===2?{x:-off,z:t}:{x:E+off,z:t});}
    inst(new T.IcosahedronGeometry(30,1),std('leaf3',{color:C('#3f6a2e'),roughness:.9}),ring,(m,t,i)=>{const s=1+((i*37)%10)/10;m.compose(V3(t.x,40*s,t.z),Q.identity(),V3(s,s*1.3,s));},true);}
  // job marker, skid marks, smoke
  jobMark=new T.Group();const jb=new T.Mesh(new T.CylinderGeometry(40,40,220,32,1,true),beaconMat());jb.position.y=110;jobMark.add(jb);
  const jp=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:C('#ffc629'),transparent:true,opacity:.35,depthWrite:false,toneMapped:false}));jp.rotation.x=-Math.PI/2;jp.position.y=.8;jobMark.add(jp);jobMark.userData.plane=jp;
  jobMark.visible=false;world.add(jobMark);
  skid=makeSkid();world.add(skid.mesh);smoke=makeSmoke();world.add(smoke.pts);
  player=null;camInit=false;
}
function beaconMat(){const bt=tex(canvas(4,128,(g,w,h)=>{const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(255,198,41,0)');q.addColorStop(1,'rgba(255,198,41,.85)');g.fillStyle=q;g.fillRect(0,0,w,h);}),false);
  return new T.MeshBasicMaterial({map:bt,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false});}
function setJob(st){if(!jobMark)return;if(!st){jobMark.visible=false;return;}jobMark.visible=true;jobMark.position.set(st.x,0,st.z);
  const p=jobMark.userData.plane;p.scale.set(st.l,st.w,1);p.rotation.z=-st.a;}
/* skid marks: ring buffer of quads */
function makeSkid(){const N=1400;const pos=new Float32Array(N*6*3);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setDrawRange(0,0);
  const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0x111111,transparent:true,opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));m.frustumCulled=false;
  return{mesh:m,N,i:0,n:0,last:[null,null,null,null],add(k,x,y,z,ax,az){const l=this.last[k];this.last[k]=[x,y,z];if(!l)return;const dx=x-l[0],dz=z-l[2];const d=Math.hypot(dx,dz);if(d<.5||d>40)return;
    const nx=-dz/d*2.2,nz=dx/d*2.2;const o=this.i*18;const P=[l[0]-nx,l[1],l[2]-nz,l[0]+nx,l[1],l[2]+nz,x+nx,y,z+nz,l[0]-nx,l[1],l[2]-nz,x+nx,y,z+nz,x-nx,y,z-nz];
    pos.set(P,o);this.i=(this.i+1)%N;this.n=Math.min(N,this.n+1);g.setDrawRange(0,this.n*6);g.attributes.position.needsUpdate=true;},cut(k){this.last[k]=null;}};}
function makeSmoke(){const N=80;const g=new T.BufferGeometry();const pos=new Float32Array(N*3);g.setAttribute('position',new T.BufferAttribute(pos,3));
  const st=tex(canvas(64,64,(gg,w,h)=>{const q=gg.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'rgba(90,90,90,.55)');q.addColorStop(1,'rgba(90,90,90,0)');gg.fillStyle=q;gg.fillRect(0,0,w,h);}),false);
  const pts=new T.Points(g,new T.PointsMaterial({map:st,size:46,transparent:true,depthWrite:false,sizeAttenuation:true}));pts.frustumCulled=false;
  const ps=[];return{pts,ps,emit(x,y,z){if(ps.length<N)ps.push({x,y,z,l:1.6,vx:(Math.random()-.5)*10,vz:(Math.random()-.5)*10});},
    step(dt){for(const p of ps){p.l-=dt;p.y+=dt*22;p.x+=p.vx*dt;p.z+=p.vz*dt;}for(let i=ps.length-1;i>=0;i--)if(ps[i].l<=0)ps.splice(i,1);
      for(let i=0;i<N;i++){const p=ps[i];if(p)pos.set([p.x,p.y,p.z],i*3);else pos.set([0,-999,0],i*3);}g.attributes.position.needsUpdate=true;}};}
/* deformable damage on the player's body */
function deform(lx,lz,dx,dz,depth){if(!player)return;const u=player.userData;for(const g of[u.fullG||u.bodyMesh.geometry,...u.parts.map(m=>m.geometry)])deformG(g,lx,lz,dx,dz,depth);}
function deformG(g,lx,lz,dx,dz,depth){const p=g.attributes.position,o=g.userData.orig;if(!o)return;const R=24;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const d=Math.hypot(x-lx,z-lz);if(d>R)continue;const f=(1-d/R);const k=depth*f*f*(y>4?1:.5);
    let nx=x+dx*k,nz=z+dz*k,ny=y-k*.12;
    const ox=o[i*3],oy=o[i*3+1],oz=o[i*3+2];const ex=nx-ox,ez=nz-oz;const el=Math.hypot(ex,ez);if(el>11){nx=ox+ex/el*11;nz=oz+ez/el*11;}
    p.setXYZ(i,nx,Math.max(oy-4,ny),nz);}
  p.needsUpdate=true;g.computeVertexNormals();}
function repairBody(){if(!player)return;const u=player.userData;for(const g of[u.fullG||u.bodyMesh.geometry,...u.parts.map(m=>m.geometry)]){if(!g.userData.orig)continue;g.attributes.position.array.set(g.userData.orig);g.attributes.position.needsUpdate=true;g.computeVertexNormals();}
  u.head.color.copy(C('#ffffff'));u.head.emissiveIntensity=2.2;u.brokenF=u.brokenR=false;}
function breakLights(front){if(!player)return;const u=player.userData;if(front){u.brokenF=true;u.head.emissiveIntensity=0;u.head.color.copy(C('#30343a'));}else{u.brokenR=true;}}

/* ---------- camera ---------- */
const CAMS=['Камера: сзади','Камера: сверху-сзади','Камера: сверху','Камера: из салона','Камера: с капота'];
let camMode=0,camInit=false,camYaw=0,orbit=0,lastSpotT=0;
const camPos=new T.Vector3(),camLook=new T.Vector3(),tmpP=new T.Vector3(),tmpL=new T.Vector3();
function overview(lv){const vf=cam.fov*Math.PI/180,hf=2*Math.atan(Math.tan(vf/2)*cam.aspect);
  const h=Math.max((lv.W+80)/2/Math.tan(hf/2),(lv.H+80)/2/Math.tan(vf/2));return h;}
function poseFor(S,dt){const lv=lvRef||{W:WD.E,H:WD.E,free:true},P=S.P,car=S.car;
  if(S.mode==='menu'){orbit+=dt*.06;const R=Math.max(lv.W,lv.H)*.75+300;tmpP.set(lv.W/2+Math.cos(orbit)*R,R*.55,lv.H/2+Math.sin(orbit)*R);tmpL.set(lv.W/2,0,lv.H/2);cam.up.set(0,1,0);return;}
  if(S.mapView){if(lv.free){tmpP.set(P.x,3200,P.y+.01);tmpL.set(P.x,0,P.y);cam.up.set(0,0,-1);return;}const h=overview(lv);tmpP.set(lv.W/2,h,lv.H/2+.01);tmpL.set(lv.W/2,0,lv.H/2);cam.up.set(0,0,-1);return;}
  if(camMode>=3&&player){const u=player.userData,G=carGeo(car,0);player.updateMatrixWorld();
    const e=camMode===3&&u.eye?u.eye:{x:G.frontX0-22,y:G.noseY+(G.belt-G.noseY)*1.2+5,z:0};
    tmpP.set(e.x,e.y,e.z);player.localToWorld(tmpP);tmpL.set(e.x+120,e.y-(camMode===3?9:10),e.z);player.localToWorld(tmpL);
    cam.up.set(0,1,0).applyQuaternion(player.quaternion);return;}
  let d=P.a-camYaw;d=Math.atan2(Math.sin(d),Math.cos(d));camYaw+=d*Math.min(1,dt*(camMode===0?3.2:2.2));
  const fx=Math.cos(camYaw),fz=Math.sin(camYaw);
  if(camMode===0){const dist=car.L*1.9+50,h=Math.min(car.L*.75+34,theme==='garage'?80:999);
    tmpP.set(clamp(P.x-fx*dist,8,lv.W-8),h,clamp(P.y-fz*dist,8,lv.H-8));tmpL.set(P.x+fx*car.L*.3,14,P.y+fz*car.L*.3);cam.up.set(0,1,0);if(lv.free)camAvoid(P);}
  else if(camMode===1){const dist=car.L*1.5,h=Math.min(car.L*3.6,theme==='garage'?88:999);tmpP.set(clamp(P.x-fx*dist,8,lv.W-8),h,clamp(P.y-fz*dist,8,lv.H-8));tmpL.set(P.x+fx*car.L*.5,0,P.y+fz*car.L*.5);cam.up.set(0,1,0);}
  else{const h=lv.free?vfit(car.L*9):Math.min(vfit(car.L*6.5),overview(lv));tmpP.set(P.x,h,P.y+.01);tmpL.set(P.x,0,P.y);cam.up.set(0,0,-1);}}
function camAvoid(P,vec){vec=vec||tmpP;if(!WD)return;const ox=vec.x,oz=vec.z;const inB=(x,z,o)=>{if(o.kind!=='bld')return false;const dx=x-o.x,dz=z-o.y,lx=dx*o.c+dz*o.s,lz=-dx*o.s+dz*o.c;return Math.abs(lx)<o.hw+14&&Math.abs(lz)<o.hh+14&&vec.y<500;};
  for(let t=1;t>.15;t-=.08){const x=P.x+(ox-P.x)*t,z=P.y+(oz-P.y)*t;let hit=false;
    for(const o of WD.obsNear(x,z)){if(inB(x,z,o)){hit=true;break;}}if(!hit){vec.x=x;vec.z=z;return;}}vec.x=P.x;vec.z=P.y;}
function vfit(span){return span/2/Math.tan(cam.fov*Math.PI/360);}
function updateCam(S,dt){
  poseFor(S,dt);
  if(!camInit){camPos.copy(tmpP);camLook.copy(tmpL);camInit=true;camYaw=S.P?S.P.a:0;}
  if(S.mode==='play'&&lvRef&&S.introT<1.7&&!S.mapView){const k=ease(clamp((S.introT-.35)/1.3,0,1));const h=overview(lvRef);
    const sx=lvRef.W/2,sz=lvRef.H/2;camPos.set(lerp(sx,tmpP.x,k),lerp(h,tmpP.y,k),lerp(sz+.01,tmpP.z,k));camLook.set(lerp(sx,tmpL.x,k),lerp(0,tmpL.y,k),lerp(sz,tmpL.z,k));
    if(k<1&&camMode!==2)cam.up.set(0,0,-1).lerp(new T.Vector3(0,1,0),k).normalize();}
  else if(camMode>=3&&S.mode!=='menu'&&!S.mapView){camPos.copy(tmpP);camLook.copy(tmpL);}
  else{const k=1-Math.exp(-dt*(S.mode==='menu'?2:7));camPos.lerp(tmpP,k);camLook.lerp(tmpL,k);if(WD&&S.P&&camMode<2&&S.mode!=='menu')camAvoid(S.P,camPos);}
  const nr=camMode>=3&&S.mode!=='menu'?.6:3;if(cam.near!==nr){cam.near=nr;cam.updateProjectionMatrix();}
  cam.position.copy(camPos);
  if(S.shake>0){cam.position.x+=(Math.random()-.5)*S.shake*14;cam.position.y+=(Math.random()-.5)*S.shake*10;}
  cam.lookAt(camLook);}

/* ---------- challenges & GPS ---------- */
let chalG=null,chalCones=[],chalGates=[],gpsG=null;
function setChallenge(o){if(chalG){world.remove(chalG);disposeTree(chalG);chalG=null;}chalCones=[];chalGates=[];if(!o||!world)return;chalG=new T.Group();world.add(chalG);
  const cg=new T.ConeGeometry(6,16,14,1,true);cg.translate(0,8,0);const cb=new T.BoxGeometry(14,1.6,14);cb.translate(0,.8,0);const cm=std('cone',{map:TX.cone,roughness:.5}),cbm=std('coneb',{color:C('#1d1d1d'),roughness:.8});
  for(const c of o.cones){const g=new T.Group();g.add(mesh(cg,cm,true),mesh(cb,cbm,true));g.position.set(c.x,0,c.y);chalG.add(g);chalCones.push(g);}
  for(const w of o.walls){const g=new T.BoxGeometry(w.hw*2,20,w.hh*2);uvx(g,Math.max(w.hw,w.hh)/32);const m=mesh(g,std('bar',{map:TX.barrier,roughness:.6}),true);m.position.set(w.x,10,w.y);m.rotation.y=-w.a;chalG.add(m);}
  const zm=(x,z,l,w,a,col)=>{const p=new T.Mesh(new T.PlaneGeometry(l,w),new T.MeshBasicMaterial({color:C(col),transparent:true,opacity:.35,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-4}));p.rotation.x=-Math.PI/2;p.rotation.z=-a;p.position.set(x,.9,z);chalG.add(p);};
  if(o.zone)zm(o.zone.x,o.zone.z,o.zone.l,o.zone.w,o.zone.a||0,'#3ddc84');
  if(o.finish){for(let i=0;i<8;i++)zm(o.finish.x,o.finish.y0+(i+.5)*(o.finish.y1-o.finish.y0)/8,16,(o.finish.y1-o.finish.y0)/8,0,i%2?'#111111':'#ffffff');}
  const pm=std('gatep',{color:C('#222428'),roughness:.5,metalness:.5});
  for(const gt of o.gates){const g=new T.Group();for(const s of[-1,1]){const p=mesh(new T.BoxGeometry(10,190,10),pm,true);p.position.set(0,95,s*150);g.add(p);}
    const bar=new T.Mesh(new T.BoxGeometry(12,26,310),new T.MeshStandardMaterial({color:C('#ffc629'),emissive:C('#ffc629'),emissiveIntensity:.6}));bar.position.y=190;g.add(bar);
    const ring=new T.Mesh(new T.TorusGeometry(70,4,8,40),new T.MeshBasicMaterial({color:C('#ffc629'),transparent:true,opacity:.7,toneMapped:false}));ring.rotation.y=Math.PI/2;ring.position.y=100;g.add(ring);
    g.position.set(gt.x,0,gt.y);g.userData={bar,ring};chalG.add(g);chalGates.push(g);}}
function updateChallenge(o,gi){o.cones.forEach((c,i)=>{const g=chalCones[i];if(!g)return;g.position.set(c.x,c.z||0,c.y);g.rotation.set(c.rx||0,0,c.ry||0);});
  chalGates.forEach((g,i)=>{g.visible=i>=gi;const nx=i===gi;g.userData.ring.material.opacity=nx?.85:.25;g.userData.bar.material.emissiveIntensity=nx?1.2:.2;
    if(nx){const nxt=o.gates[i+1]||o.gates[i];const prv=o.gates[i-1]||{x:g.position.x-1,y:g.position.z};g.rotation.y=-Math.atan2(nxt.y-prv.y,nxt.x-prv.x);}});}
function setGps(gp){if(gpsG){world.remove(gpsG);disposeTree(gpsG);gpsG=null;}if(!gp||!world)return;gpsG=new T.Group();const b=GB();const y=1.4,w=12;
  for(let i=1;i<gp.path.length;i++){const[a0,b0]=gp.path[i-1],[a1,b1]=gp.path[i];const dx=a1-a0,dz=b1-b0,l=Math.hypot(dx,dz)||1,nx=-dz/l*w,nz=dx/l*w;
    gbQuad(b,[a0-nx,y,b0-nz],[a1-nx,y,b1-nz],[a1+nx,y,b1+nz],[a0+nx,y,b0+nz],0,1,0,[0,0],[0,0],[0,0],[0,0]);}
  gpsG.add(new T.Mesh(gbGeo(b),new T.MeshBasicMaterial({color:C('#5fb8e6'),transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-5})));
  const bc=new T.Mesh(new T.CylinderGeometry(36,36,260,24,1,true),beaconMat());bc.material.color=C('#7fd3ff');bc.position.set(gp.x,130,gp.y);gpsG.add(bc);world.add(gpsG);}
/* ---------- quality ---------- */
let QUAL='high';
function setQuality(q){QUAL=q;const dpr=window.devicePixelRatio||1;PR=q==='low'?1:q==='med'?Math.min(dpr,1.5):Math.min(dpr,mobile?1.8:2);vw=0;
  const sm=q==='low'?512:q==='med'?1024:2048;ren.shadowMap.enabled=true;if(sun.shadow.mapSize.x!==sm){sun.shadow.mapSize.set(sm,sm);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  ren.shadowMap.type=q==='low'?T.PCFShadowMap:T.PCFSoftShadowMap;setupPost(q);}
/* ---------- frame ---------- */
let vw=0,vh=0,PR=Math.min(window.devicePixelRatio||1,mobile?1.6:2),perfN=0,perfT=0;
function resize(w,h){if(w===vw&&h===vh)return;vw=w;vh=h;ren.setPixelRatio(PR);ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
  if(comp){comp.setPixelRatio(PR);comp.setSize(w,h);if(fxaaPass){const r=ren.getPixelRatio();fxaaPass.material.uniforms.resolution.value.set(1/(w*r),1/(h*r));}}}
/* ---------- post-processing: bloom, colour grade, vignette, AA ---------- */
let comp=null,bloomPass=null,gradePass=null,fxaaPass=null,postOn=false;
const GradeShader={uniforms:{tDiffuse:{value:null},vig:{value:.28},sat:{value:1.1},con:{value:1.06},tint:{value:new T.Vector3(1,1,1)}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform sampler2D tDiffuse;uniform float vig;uniform float sat;uniform float con;uniform vec3 tint;varying vec2 vUv;
  vec3 toSRGB(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
  void main(){vec3 c=toSRGB(texture2D(tDiffuse,vUv).rgb*tint);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=(c-.5)*con+.5;
  vec2 d=vUv-.5;c*=1.-vig*smoothstep(.25,.85,dot(d,d)*2.2);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`};
function setupPost(q){if(comp){comp.renderTarget1.dispose();comp.renderTarget2.dispose();comp=null;}postOn=false;
  if(q==='low'||!T.EffectComposer||!T.UnrealBloomPass||!T.ShaderPass)return;
  const w=Math.max(2,glc.clientWidth),h=Math.max(2,glc.clientHeight),w2=ren.capabilities.isWebGL2;
  const hf=w2?!!(ren.extensions.get('EXT_color_buffer_float')||ren.extensions.get('EXT_color_buffer_half_float')):!!(ren.extensions.get('OES_texture_half_float')&&ren.extensions.get('EXT_color_buffer_half_float'));
  const opt={format:T.RGBAFormat,type:hf&&!mobile?T.HalfFloatType:T.UnsignedByteType};
  const rt=w2&&q==='high'&&T.WebGLMultisampleRenderTarget?new T.WebGLMultisampleRenderTarget(w,h,opt):new T.WebGLRenderTarget(w,h,opt);if(rt.samples!==undefined)rt.samples=4;
  try{comp=new T.EffectComposer(ren,rt);comp.addPass(new T.RenderPass(scene,cam));
    bloomPass=new T.UnrealBloomPass(new T.Vector2(w,h),.45,.5,.8);comp.addPass(bloomPass);
    if(!(rt.isWebGLMultisampleRenderTarget)&&T.FXAAShader){fxaaPass=new T.ShaderPass(T.FXAAShader);comp.addPass(fxaaPass);}else fxaaPass=null;
    gradePass=new T.ShaderPass(GradeShader);comp.addPass(gradePass);postOn=true;vw=0;}catch(e){comp=null;postOn=false;}}
/* ---------- city reflections: capture the real surroundings into the env map ---------- */
let capX=1e9,capZ=1e9,needCapture=true,cubeRT=null,cubeCam=null,capT=0,envCap=null;
function captureEnv(x,y,z){if(!cubeRT){cubeRT=new T.WebGLCubeRenderTarget(mobile?128:256,{format:T.RGBAFormat,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});cubeCam=new T.CubeCamera(8,12000,cubeRT);scene.add(cubeCam);}
  const hide=[];if(player&&player.visible){player.visible=false;hide.push(player);}for(const o of trafficMeshes.values())if(o.visible){o.visible=false;hide.push(o);}
  const sp=sky.position.clone();sky.position.set(x,y,z);skyMat.uniforms.lin.value=1;const env=scene.environment;scene.environment=null;
  const au=ren.shadowMap.autoUpdate;ren.shadowMap.autoUpdate=false;cubeCam.position.set(x,y,z);cubeCam.update(ren,scene);ren.shadowMap.autoUpdate=au;capX=x;capZ=z;
  scene.environment=env;skyMat.uniforms.lin.value=postOn?1:0;sky.position.copy(sp);hide.forEach(o=>o.visible=true);
  if(envCap)envCap.dispose();envCap=pmrem.fromCubemap(cubeRT.texture);scene.environment=envCap.texture;}
/* ---------- frame ---------- */
function frame(dt,S){
  // adaptive quality: drop resolution if the device cannot keep up
  if(PR>1&&S.mode==='play'){perfN++;perfT+=S.rawDt||dt;if(perfN>=120){if(perfT/perfN>1/38){PR=Math.max(1,PR-.4);vw=0;}perfN=0;perfT=0;}}
  resize(glc.clientWidth,glc.clientHeight);
  const lv=lvRef||(WD?{W:WD.E,H:WD.E,spot:null,free:true}:null);if(!lv)return;
  const P=S.P,car=S.car;
  if(S.mode!=='menu'&&P){ensurePlayer(car);player.visible=true;
    const u=player.userData;
    if(S.veh){const v=S.veh;player.quaternion.copy(v.q);const off=new T.Vector3(0,-v.cg,0).applyQuaternion(v.q);player.position.set((v.pos.x+off.x)*20,(v.pos.y+off.y)*20,(v.pos.z+off.z)*20);
      v.wheels.forEach((wh,i)=>{const pv=u.piv[i];pv.position.y=(v.mountY-(wh.len-v.r)+v.cg)*20;if(wh.front)pv.rotation.y=-(wh.ang||0);u.wheels[i].rotation.z=-wh.spin;
        if(skid&&wh.contact&&wh.slip>.38&&v.vel.length()>3){const wp=new T.Vector3().copy(wh.lp).applyQuaternion(v.q).add(v.pos);skid.add(i,wp.x*20,.6,wp.z*20);}else if(skid)skid.cut(i);});
      if(smoke&&v.health<.45&&Math.random()<dt*(1-v.health)*14){const fp=new T.Vector3(v.L*.38,.5,0).applyQuaternion(v.q).add(v.pos);smoke.emit(fp.x*20,fp.y*20+8,fp.z*20);}}
    else{player.position.set(P.x,0,P.y);player.rotation.y=-P.a;u.body.rotation.x=(P.roll||0)*.045;u.body.rotation.z=-(P.pitch||0)*.03;
      u.fw.forEach(f=>f.rotation.y=-P.steer);u.wheels.forEach(w=>w.rotation.z-=P.v*dt/carGeo(car).wr);}
    const br=P.brake||S.mode!=='play';u.tail.emissiveIntensity=br?2.6:.35;u.tg.forEach(t=>t.material.opacity=br?.85:.15);
    const cs=S.carState||{};const night=ENVS.night;
    const lightsOn=!u.brokenF&&(cs.lights==='on'||(cs.lights!=='off'&&(night>.3||(theme==='garage'&&!lv.free))));
    u.hg.forEach(h=>h.material.opacity=lightsOn?.95:0);headSpot.intensity=lightsOn?(lv.free?3.2:3):0;u.head.emissiveIntensity=u.brokenF?0:lightsOn?3:.6;
    if(u.beam)u.beam.material.opacity=lightsOn?Math.max(.18,night)*.55:0;
    if(lightsOn&&!br)u.tail.emissiveIntensity=1.1;
    const rev=S.veh?S.veh.rev:P.gear==='R';u.rg.forEach(g=>g.material.opacity=rev&&!u.brokenR?.9:0);
    const blink=cs.hazard&&Math.floor(S.t*2.4)%2===0;u.og.forEach(g=>g.material.opacity=blink?.95:0);
    if(u.brokenR)u.tail.emissiveIntensity*=.25;
    // doors, hood, trunk
    for(const pn of u.panels){const want=cs[pn.kind]?pn.ang:0;pn.cur+=(want-pn.cur)*Math.min(1,dt*5);if(pn.axis==='y')pn.piv.rotation.y=pn.cur;else pn.piv.rotation.z=pn.cur;}
    if(u.sw)u.sw.rotation.z=-(S.veh?S.veh.steer:P.steer)*7;
    if(u.lbR){const on=Math.floor(S.t*6)%2;u.lbR.emissiveIntensity=on?3:.3;u.lbB.emissiveIntensity=on?.3:3;}
  }else if(player)player.visible=false;
  updateEnv(dt,lv.free||theme!=='garage');
  syncMovers(S.movers||[]);
  if(S.traffic)syncTraffic(S.traffic,dt);
  if(S.lights&&tlMats){for(const ax of[0,1]){const L=S.lights[ax];tlMats[ax+'r'].emissiveIntensity=L===2?2.6:0;tlMats[ax+'y'].emissiveIntensity=L===1?2.6:0;tlMats[ax+'g'].emissiveIntensity=L===0?2.6:0;}}
  if(washBrushes.length){for(const b2 of washBrushes)b2.rotation[b2.rotation.z?'x':'y']+=dt*(1+washSpin*14);}
  for(const r of zoneRings)r.material.opacity=.45+.3*Math.sin(S.t*3);
  if(smoke)smoke.step(dt);if(hqMark){hqMark.material.opacity=.5+.35*Math.sin(S.t*4);}if(jobMark&&jobMark.visible)jobMark.children[0].rotation.y+=dt*.6;
  if(spot&&lvRef){lastSpotT+=dt;if(lastSpotT>1/30){lastSpotT=0;drawSpotTex(S.hold||0,S.t);}
    const dd=P?Math.hypot(P.x-lv.spot.x,P.y-lv.spot.y):999;beacon.material.opacity=clamp((dd-car.L*.6)/(car.L*2),0,1)*(S.mode==='play'?1:.6);beacon.visible=beacon.material.opacity>.02&&camMode!==2&&!S.mapView;beacon.rotation.y+=dt*.6;}
  // sparks
  const pa=sparks.geometry.attributes.position;let i=0;for(const p of(S.parts||[])){if(i>=64)break;pa.setXYZ(i++,p.x,4+p.l*14,p.y);}for(;i<64;i++)pa.setXYZ(i,0,-999,0);pa.needsUpdate=true;
  if(bldG)bldG.visible=!(S.mode!=='menu'&&(S.mapView||camMode===2));
  updateCam(S,dt);
  // shadows follow the action
  const fx=S.mode==='menu'||S.mapView||!P?lv.W/2:P.x,fz=S.mode==='menu'||S.mapView||!P?lv.H/2:P.y;
  const ext=lv.free?(S.mapView?1600:650):S.mode==='menu'||S.mapView?Math.max(lv.W,lv.H)*.62:450;
  const sc=sun.shadow.camera;if(sc.right!==ext){sc.left=-ext;sc.right=ext;sc.top=ext;sc.bottom=-ext;sc.updateProjectionMatrix();}
  const sd=theme==='garage'&&!lv.free?new T.Vector3(.12,1,.2).normalize():SUN_DIR;
  sun.target.position.set(fx,0,fz);sun.position.set(fx+sd.x*1800,sd.y*1800,fz+sd.z*1800);
  sky.position.copy(cam.position);
  // reflections follow the player's neighbourhood
  capT-=dt;if(S.mode!=='menu'&&(needCapture||capT<=0)&&(lv.free||theme!=='garage')){const px=S.P?S.P.x:lv.W/2,pz=S.P?S.P.y:lv.H/2;if(needCapture||Math.hypot(px-capX,pz-capZ)>600){captureEnv(px,lv.free?70:45,pz);needCapture=false;}capT=lv.free?4:30;}
  if(postOn&&comp){skyMat.uniforms.lin.value=1;const n=ENVS.night;bloomPass.strength=.32+n*.75+ENVS.wet*.15;bloomPass.threshold=n>.5?.55:.82;bloomPass.radius=.5;
    gradePass.uniforms.sat.value=1.08-.12*ENVS.wet;gradePass.uniforms.con.value=1.06;gradePass.uniforms.vig.value=.3;comp.render(dt);}
  else{skyMat.uniforms.lin.value=0;ren.render(scene,cam);}}

/* ---------- showroom (Автопарк) ---------- */
let studio=null,stCar=null,stCam=null,stAng=0,stKey='';
function makeStudio(){const sc=new T.Scene();sc.environment=ENV.garage;sc.background=C('#121418');sc.fog=new T.Fog(C('#121418'),700,2200);
  sc.add(new T.HemisphereLight(0xdfe8ff,0x2a2520,.55));
  const key=new T.DirectionalLight(0xffffff,1.6);key.position.set(-200,380,160);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-160,right:160,top:160,bottom:-160,near:50,far:1200});key.shadow.bias=-.0004;sc.add(key);
  for(const[x,z,c,i]of[[260,-120,0xffc68a,1.1],[-240,-200,0x9ec5ff,.9],[0,260,0xffffff,.5]]){const l=new T.SpotLight(c,i*2.2,1400,.6,.7,1);l.position.set(x,260,z);sc.add(l);sc.add(l.target);}
  const floor=new T.Mesh(new T.CircleGeometry(2400,64),new T.MeshPhysicalMaterial({color:C('#1b1d22'),roughness:.25,metalness:.2,clearcoat:.6,envMapIntensity:.6}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;sc.add(floor);
  const disc=new T.Mesh(new T.CylinderGeometry(150,154,4,64),new T.MeshStandardMaterial({color:C('#2a2d33'),roughness:.35,metalness:.7}));disc.position.y=2;disc.receiveShadow=true;sc.add(disc);
  const ring=new T.Mesh(new T.TorusGeometry(152,1.6,8,96),new T.MeshBasicMaterial({color:C('#ffc629'),toneMapped:false}));ring.rotation.x=Math.PI/2;ring.position.y=4;sc.add(ring);
  // light strips overhead (reflections)
  for(let i=-2;i<=2;i++){const b=new T.Mesh(new T.BoxGeometry(520,2,16),new T.MeshBasicMaterial({color:C('#fff4e0'),toneMapped:false}));b.position.set(0,420,i*90);sc.add(b);}
  stCam=new T.PerspectiveCamera(34,1,5,5000);studio=sc;}
function showroom(spec){if(!studio)makeStudio();const k=spec.id+'|'+spec.color+'|'+JSON.stringify(spec.rim||0);if(k===stKey)return;stKey=k;
  if(stCar)studio.remove(stCar);stCar=buildCar(spec,'player');stCar.position.y=4;stCar.userData.hg.forEach(g=>g.material.opacity=.18);studio.add(stCar);}
function renderShowroom(dt,narrow){if(!studio)return;resize(glc.clientWidth,glc.clientHeight);stAng+=dt*.25;
  const R=narrow?300:270;stCam.aspect=vw/vh;stCam.fov=narrow?44:30;
  const pn=document.getElementById('shPanel').getBoundingClientRect();
  if(narrow)stCam.setViewOffset(vw,vh,0,Math.min(vh*.3,(vh-pn.top)*.5),vw,vh);else stCam.setViewOffset(vw,vh,Math.min(vw*.25,(vw-pn.left)*.5),0,vw,vh);
  stCam.updateProjectionMatrix();
  stCam.position.set(Math.cos(stAng)*R,narrow?95:72,Math.sin(stAng)*R);stCam.lookAt(0,18,0);
  ren.render(studio,stCam);}

/* ---------- studio shots for the garage screen ---------- */
const SHOTS={};
function carImage(s,W_,H_,ang,elev){const key=s.id+'|'+(s.color||'')+'|'+(W_||480)+'|'+(ang||0);if(SHOTS[key])return SHOTS[key];W_=W_||480;H_=H_||240;
  const sc=new T.Scene();sc.environment=ENV.day;sc.background=C('#1d2024');sc.fog=new T.Fog(C('#1d2024'),400,1400);
  const h=new T.HemisphereLight(0xdde8ff,0x5a5048,.8);const d=new T.DirectionalLight(0xfff0dc,2.2);d.position.set(-120,200,140);d.castShadow=true;d.shadow.mapSize.set(1024,1024);
  Object.assign(d.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:10,far:800});sc.add(h,d);
  const fl=new T.Mesh(new T.PlaneGeometry(6000,6000),new T.MeshStandardMaterial({color:C('#26292e'),roughness:.55}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
  const car=buildCar(s,true);car.userData.fw.forEach(f=>f.rotation.y=-.35);car.userData.hg.forEach(g=>g.material.opacity=.22);car.rotation.y=-.55+(ang||0);sc.add(car);
  const c=new T.PerspectiveCamera(30,W_/H_,5,3000);const R=s.L*1.75+40;c.position.set(Math.cos(.9)*R,elev!==undefined?elev:s.L*.62+18,Math.sin(.9)*R);c.lookAt(0,10,0);
  const oldPR=ren.getPixelRatio(),oldSize=ren.getSize(new T.Vector2());
  ren.setPixelRatio(1);ren.setSize(W_,H_,false);ren.render(sc,c);const url=glc.toDataURL('image/jpeg',.88);
  ren.setPixelRatio(oldPR);ren.setSize(oldSize.x,oldSize.y,false);vw=0;
  sc.traverse(o=>{if(o.geometry&&o===fl)o.geometry.dispose();});
  return SHOTS[key]=url;}

return{_cam:()=>cam.position,setChallenge,updateChallenge,setGps,setDirt(d){if(!player||!player.userData.pms)return;const u=player.userData;const mud=C('#6b5a44');for(const m of u.pms){m.color.copy(u.baseCol).lerp(mud,d*.55);m.roughness=.3+.5*d;m.clearcoat=1-.85*d;}},
  washFx(k){washSpin=k;},env:()=>ENVS,setEnv,setQuality,RIM_STYLES,RIM_COLORS,RIM_SIZES,defRim,info(){return{calls:ren.info.render.calls,tris:ren.info.render.triangles,geos:ren.info.memory.geometries,tex:ren.info.memory.textures};},_buildCar:buildCar,showroom,renderShowroom,setWorld,setJob,deform,repairBody,breakLights,resetCam(){camInit=false;},setLevel,frame,carImage,cycleCam(){camMode=(camMode+1)%5;return CAMS[camMode];},get camMode(){return camMode;},mobile};
})();}catch(e){console.error('3D init failed',e);window.__R3ERR=e;try{document.getElementById('gl').style.display='none';}catch(_){}return null;}})();
