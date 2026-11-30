/* ================= 3D renderer (three.js) ================= */
const R3=(function(){
const T=window.THREE;if(!T)return null;
const glc=document.getElementById('gl');
let ren;
try{ren=new T.WebGLRenderer({canvas:glc,antialias:true,powerPreference:'high-performance'});}catch(e){return null;}
if(!ren||!ren.getContext())return null;
const mobile=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)||!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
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
const ENV={day:envMap('day'),garage:envMap('garage')};
const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
  uniforms:{top:{value:new T.Color('#2c5aa0')},mid:{value:new T.Color('#a9bfd6')},hor:{value:new T.Color('#f4bf86')},sunDir:{value:SUN_DIR}},
  vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 hor;uniform vec3 sunDir;varying vec3 vD;void main(){float h=vD.y;vec3 c=h>0.18?mix(mid,top,clamp((h-.18)/.6,0.,1.)):mix(hor,mid,clamp(h/.18,0.,1.));if(h<0.)c=hor*.85;float s=max(dot(normalize(vD),normalize(sunDir)),0.);c+=vec3(1.,.85,.6)*(pow(s,600.)*4.+pow(s,12.)*.35);gl_FragColor=vec4(c,1.);}'});
const sky=new T.Mesh(new T.SphereGeometry(9000,32,16),skyMat);scene.add(sky);

/* ---------- materials ---------- */
const MATS={};
function paint(hex){return MATS['p'+hex]||(MATS['p'+hex]=new T.MeshPhysicalMaterial({color:C(hex),metalness:.45,roughness:.3,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.2}));}
const GLASS=new T.MeshPhysicalMaterial({color:C('#0a1016'),metalness:.3,roughness:.03,clearcoat:1,envMapIntensity:1.8});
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

/* ---------- cars ---------- */
const HT={hatch:[1.45,.6,.15,.31],sedan:[1.42,.57,.14,.32],wagon:[1.48,.57,.15,.32],sports:[1.24,.6,.11,.31],suv:[1.78,.6,.22,.37],ev:[1.45,.57,.14,.33],
  pickup:[1.86,.6,.24,.38],van:[2.15,.5,.18,.34],super:[1.12,.64,.09,.3],limo:[1.46,.57,.14,.32],mini:[1.42,.6,.14,.29]};
const CARGEO={};
function carGeo(s){const k=s.type+'|'+Math.round(s.L)+'|'+Math.round(s.W);if(CARGEO[k])return CARGEO[k];
  const L=s.L,W=s.W,hl=L/2,b=BODY[s.type]||BODY.sedan,[Hm,bf,cm,wm]=HT[s.type]||HT.sedan;
  const Hh=Hm*M,belt=Hh*bf,clr=cm*M,wr=wm*M,wb=s.wb||L*.6,bv=2.2;
  const ar=Math.min(wr+1.6,belt-wr-1);
  const tall=s.type==='van'||s.type==='suv'||s.type==='pickup';
  const noseY=belt*(tall?.9:.8),tailY=belt*(s.type==='sports'||s.type==='super'?.93:.98);
  const x0=-hl+bv,x1=hl-bv,y0=clr+bv;
  const sh=new T.Shape();sh.moveTo(x0,y0);
  for(const wx of[-wb/2,wb/2]){sh.lineTo(wx-ar,y0);sh.lineTo(wx-ar,wr);sh.absarc(wx,wr,ar,Math.PI,0,true);sh.lineTo(wx+ar,y0);}
  sh.lineTo(x1,y0);sh.lineTo(x1,noseY-5);sh.quadraticCurveTo(x1,noseY,x1-5,noseY+1);
  const cb0=b.cab[0]*L,cb1=b.cab[1]*L,r0=b.roof[0]*L,r1=b.roof[1]*L;
  sh.quadraticCurveTo((x1+cb1)/2,belt+.6,cb1,belt);sh.lineTo(cb0,belt);
  sh.quadraticCurveTo((x0+cb0)/2,belt+.3,x0+5,tailY);sh.quadraticCurveTo(x0,tailY,x0,tailY-5);sh.lineTo(x0,y0);
  const body=new T.ExtrudeGeometry(sh,{depth:W-2*bv,bevelEnabled:true,bevelThickness:bv,bevelSize:bv,bevelSegments:3,curveSegments:10});
  body.translate(0,0,-(W-2*bv)/2);
  // greenhouse
  const roofY=Hh-1.2,cw=W*.8,b2=1.6;
  const cs=new T.Shape();cs.moveTo(cb0+b2+1,belt-2);cs.lineTo(cb1-b2-1,belt-2);cs.lineTo(r1+.5,roofY-b2-2.5);
  cs.quadraticCurveTo(r1-.5,roofY-b2,r1-4,roofY-b2);cs.lineTo(r0+4,roofY-b2);cs.quadraticCurveTo(r0+.5,roofY-b2,r0-.5,roofY-b2-2.5);cs.lineTo(cb0+b2+1,belt-2);
  const cabin=new T.ExtrudeGeometry(cs,{depth:cw-2*b2,bevelEnabled:true,bevelThickness:b2,bevelSize:b2,bevelSegments:2,curveSegments:8});
  cabin.translate(0,0,-(cw-2*b2)/2);
  const paintL=[[body,null]],roofL=[],darkL=[],chromeL=[],whiteL=[],headL=[],tailL=[];
  // roof skin + pillars
  roofL.push(boxAt(r1-r0+1,1.6,cw+.4,(r0+r1)/2,roofY+.1,0));
  for(const z of[-1,1]){const zz=z*(cw/2+.25);
    paintL.push(strut(cb1-b2-1,belt-1,r1+.5,roofY-.5,zz,2.2,1.2));
    paintL.push(strut(cb0+b2+1,belt-1,r0-.5,roofY-.5,zz,2.6,1.2));
    paintL.push(boxAt(2.6,roofY-belt,1.2,(r0+r1)/2,(roofY+belt)/2,zz));
    if(s.type==='van')paintL.push(boxAt(Math.max(2,(r0+r1)/2-cb0-4),roofY-belt-1,1.2,(cb0+(r0+r1)/2)/2,(roofY+belt)/2,zz));
    paintL.push(boxAt(4.2,2.6,3.2,cb1-6,belt+2.4,z*(W/2+1.4)));
    if(s.type==='suv'||s.type==='wagon')darkL.push(boxAt(r1-r0-4,1.2,1.2,(r0+r1)/2,roofY+1.4,z*(cw/2-2.5)));}
  // bumpers, grille, plates, lights
  darkL.push(boxAt(3.6,5,W-4,hl-1.6,clr+3.2,0),boxAt(3.6,5,W-4,-hl+1.6,clr+3.2,0),boxAt(1.6,3.6,W*.42,hl-.4,noseY-6.5,0));
  whiteL.push(boxAt(.6,2.6,9,hl+.2,clr+6.5,0),boxAt(.6,2.6,9,-hl-.2,clr+6.5,0));
  for(const z of[-1,1]){headL.push(boxAt(3,3.2,7.5,hl-1.4,noseY-2.6,z*(W/2-6.5)));tailL.push(boxAt(2.4,3.4,8.5,-hl+1,tailY-3.6,z*(W/2-6)));}
  if(s.type==='ev'||s.type==='super')tailL.push(boxAt(1.6,1.4,W-12,-hl+.8,tailY-2.2,0));
  if(b.bed){const bx0=b.bed[0]*L,bx1=b.bed[1]*L;darkL.push(boxAt(bx1-bx0,1,W*.8,(bx0+bx1)/2,belt+.3,0));
    for(const z of[-1,1])paintL.push(boxAt(bx1-bx0,4,2.4,(bx0+bx1)/2,belt+2,z*(W/2-1.4)));paintL.push(boxAt(2.4,4,W-2,bx0+1.2,belt+2,0));}
  if(b.vents)for(let i=0;i<4;i++)darkL.push(boxAt(2.2,.6,W*.5,-hl+9+i*4.5,tailY+.4,0));
  if(s.type==='super'){paintL.push(boxAt(5,1,W-6,-hl+4,tailY+6.5,0));for(const z of[-1,1])darkL.push(boxAt(1.4,5,1.4,-hl+5,tailY+3.5,z*(W*.3)));}
  // wheels
  const tw=Math.max(4,W*.12),wz=W/2-tw/2-.5;
  const tyre=new T.CylinderGeometry(wr,wr,tw,24);tyre.rotateX(Math.PI/2);
  const rim=new T.CylinderGeometry(wr*.62,wr*.62,tw+.4,16);rim.rotateX(Math.PI/2);
  const spokes=merge([0,1,2,3,4].map(i=>[new T.BoxGeometry(wr*1.15,1.1,.6),m4(0,0,tw/2+.25,0,0,i*Math.PI/5)]).concat([[new T.CylinderGeometry(wr*.18,wr*.18,tw+.9,10).rotateX(Math.PI/2),null]]));
  const wheels=[[-wb/2,wr,-wz],[-wb/2,wr,wz],[wb/2,wr,-wz],[wb/2,wr,wz]];
  const tyresM=merge(wheels.map(p=>[tyre,m4(...p)])),rimsM=merge(wheels.flatMap(p=>[[rim,m4(...p)],[spokes,m4(p[0],p[1],p[2],p[2]<0?Math.PI:0,0,0)]]));
  const out={paint:merge(paintL),roof:merge(roofL),glass:merge([[cabin,null]]),dark:merge(darkL),white:merge(whiteL),head:merge(headL),tail:merge(tailL),
    tyre,rim,spokes,tyresM,rimsM,wheels,wr,tw,belt,roofY,Hh,noseY,tailY};
  if(s.taxi)out.sign=merge([boxAt(6,3,13,(r0+r1)/2,roofY+1.6,0)]);
  if(s.police){out.lbR=merge([boxAt(5,2.2,W*.3,(r0+r1)/2,roofY+1.3,-W*.17)]);out.lbB=merge([boxAt(5,2.2,W*.3,(r0+r1)/2,roofY+1.3,W*.17)]);}
  for(const v of Object.values(out))if(v&&v.isBufferGeometry)v.__keep=true;
  return CARGEO[k]=out;}
function uvx(g,k){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*k);}
function mesh(g,m,cast){const o=new T.Mesh(g,m);o.castShadow=!!cast;o.receiveShadow=true;return o;}
function buildCar(s,dyn){
  const G=carGeo(s),root=new T.Group(),body=new T.Group();root.add(body);
  const pm=paint(s.color);
  body.add(mesh(G.paint,pm,true),mesh(G.roof,s.roofColor?paint(s.roofColor):pm,true),mesh(G.glass,GLASS,true),mesh(G.dark,DARK,true),mesh(G.white,WHITE));
  const head=dyn?headOn():HEAD_OFF,tail=dyn?tailM():TAIL_OFF;
  body.add(mesh(G.head,head),mesh(G.tail,tail));
  if(G.sign)body.add(mesh(G.sign,YEL));
  const ud={body,head,tail,wheels:[],fw:[]};
  if(G.lbR){ud.lbR=new T.MeshStandardMaterial({color:C('#ff2d2d'),emissive:C('#ff2d2d'),emissiveIntensity:1});ud.lbB=new T.MeshStandardMaterial({color:C('#2a6bff'),emissive:C('#2a6bff'),emissiveIntensity:1});body.add(mesh(G.lbR,ud.lbR),mesh(G.lbB,ud.lbB));}
  if(dyn){for(const p of G.wheels){const piv=new T.Group();piv.position.set(p[0],p[1],p[2]);const spin=new T.Group();piv.add(spin);
      spin.add(mesh(G.tyre,TYRE,true),mesh(G.rim,CHROME));const sp=mesh(G.spokes,DARK);if(p[2]<0)sp.rotation.x=Math.PI;spin.add(sp);
      root.add(piv);ud.wheels.push(spin);if(p[0]>0)ud.fw.push(piv);}
    // light glows
    const L=s.L,W=s.W;ud.hg=[];ud.tg=[];
    for(const z of[-1,1]){const h=glowSprite(C('#fff2d0'),22,.0);h.position.set(L/2+1,G.noseY-2.6,z*(W/2-6.5));root.add(h);ud.hg.push(h);
      const t=glowSprite(C('#ff2020'),18,.0);t.position.set(-L/2-1,G.tailY-3.6,z*(W/2-6));root.add(t);ud.tg.push(t);}
  }else root.add(mesh(G.tyresM,TYRE,true),mesh(G.rimsM,CHROME));
  root.userData=ud;return root;}

/* ---------- level ---------- */
let bldG=null,world=null,player=null,movers3=[],spot=null,beacon=null,headSpot=null,sparks=null,theme='lot',lvRef=null,spotCtx=null,spotTex=null;
function disposeTree(o){o.traverse(c=>{if(c.geometry&&!c.geometry.__keep)c.geometry.dispose();if(c.material&&c.material.map&&c.material.map.__lvl)c.material.map.dispose();});}
function setLevel(lv){
  if(world){scene.remove(world);disposeTree(world);}
  world=new T.Group();scene.add(world);lvRef=lv;theme=lv.theme;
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
  for(const o of lv.obs){let m=null;
    if(o.kind==='car'){m=buildCar(o.spec,false);m.position.set(o.x,0,o.y);m.rotation.y=-o.a;world.add(m);continue;}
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
  if(player&&player.userData.id===car.id)return;
  if(player){world.remove(player);}
  player=buildCar(car,true);player.userData.id=car.id;world.add(player);
  headSpot=new T.SpotLight(C('#fff1d0'),0,700,.5,.6,1.2);headSpot.position.set(car.L/2-4,12,0);const tg=new T.Object3D();tg.position.set(car.L/2+200,-30,0);
  player.add(headSpot,tg);headSpot.target=tg;}
function syncMovers(list){
  while(movers3.length<list.length){const m=list[movers3.length];const o=buildCar(m.spec,true);world.add(o);movers3.push(o);o.userData.hg.forEach(h=>h.material.opacity=.8);}
  list.forEach((m,i)=>{const o=movers3[i];o.position.set(m.x,0,m.y);o.rotation.y=-m.a;o.userData.wheels.forEach(w=>w.rotation.z-=m.v*.016/6);});}
function drawSpotTex(hold,t){const g=spotCtx,w=g.canvas.width,h=g.canvas.height,sp=lvRef.spot;g.clearRect(0,0,w,h);
  const ok=hold>0,p=Math.min(1,hold/.85),pulse=.5+.5*Math.sin(t*4);
  g.fillStyle=ok?`rgba(61,220,132,${.25+.3*p})`:`rgba(255,198,41,${.16+.12*pulse})`;g.fillRect(0,0,w,h);
  if(ok){g.fillStyle='rgba(61,220,132,.6)';g.fillRect(0,0,w*p,h);}
  g.setLineDash([10,7]);g.lineDashOffset=-t*30;g.strokeStyle=ok?'#3ddc84':'#ffc629';g.lineWidth=5;g.strokeRect(3,3,w-6,h-6);g.setLineDash([]);
  g.fillStyle='rgba(255,198,41,.85)';
  if(sp.req){const d=sp.req==='forward'?1:-1,s=Math.min(w,h)*.3;g.save();g.translate(w/2,h/2);g.scale(d,1);g.beginPath();g.moveTo(s*1.4,0);g.lineTo(0,-s);g.lineTo(0,-s*.4);g.lineTo(-s*1.3,-s*.4);g.lineTo(-s*1.3,s*.4);g.lineTo(0,s*.4);g.lineTo(0,s);g.closePath();g.fill();g.restore();}
  else{g.save();g.translate(w/2,h/2);g.rotate(-Math.PI/2);g.font=`${Math.min(w,h)*.6}px "Russo One",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.globalAlpha=ok?.35:.85;g.fillText('P',0,2);g.restore();}
  spotTex.needsUpdate=true;}

/* ---------- camera ---------- */
const CAMS=['Камера: сзади','Камера: сверху-сзади','Камера: сверху'];
let camMode=mobile?1:0,camInit=false,camYaw=0,orbit=0,lastSpotT=0;
const camPos=new T.Vector3(),camLook=new T.Vector3(),tmpP=new T.Vector3(),tmpL=new T.Vector3();
function overview(lv){const vf=cam.fov*Math.PI/180,hf=2*Math.atan(Math.tan(vf/2)*cam.aspect);
  const h=Math.max((lv.W+80)/2/Math.tan(hf/2),(lv.H+80)/2/Math.tan(vf/2));return h;}
function poseFor(S,dt){const lv=lvRef,P=S.P,car=S.car;
  if(S.mode==='menu'){orbit+=dt*.06;const R=Math.max(lv.W,lv.H)*.75+300;tmpP.set(lv.W/2+Math.cos(orbit)*R,R*.55,lv.H/2+Math.sin(orbit)*R);tmpL.set(lv.W/2,0,lv.H/2);cam.up.set(0,1,0);return;}
  if(S.mapView){const h=overview(lv);tmpP.set(lv.W/2,h,lv.H/2+.01);tmpL.set(lv.W/2,0,lv.H/2);cam.up.set(0,0,-1);return;}
  let d=P.a-camYaw;d=Math.atan2(Math.sin(d),Math.cos(d));camYaw+=d*Math.min(1,dt*(camMode===0?3.2:2.2));
  const fx=Math.cos(camYaw),fz=Math.sin(camYaw);
  if(camMode===0){const dist=car.L*1.9+50,h=Math.min(car.L*.75+34,theme==='garage'?80:999);
    tmpP.set(clamp(P.x-fx*dist,8,lv.W-8),h,clamp(P.y-fz*dist,8,lv.H-8));tmpL.set(P.x+fx*car.L*.3,14,P.y+fz*car.L*.3);cam.up.set(0,1,0);}
  else if(camMode===1){const dist=car.L*1.5,h=Math.min(car.L*3.6,theme==='garage'?88:999);tmpP.set(clamp(P.x-fx*dist,8,lv.W-8),h,clamp(P.y-fz*dist,8,lv.H-8));tmpL.set(P.x+fx*car.L*.5,0,P.y+fz*car.L*.5);cam.up.set(0,1,0);}
  else{const h=Math.min(vfit(car.L*6.5),overview(lv));tmpP.set(P.x,h,P.y+.01);tmpL.set(P.x,0,P.y);cam.up.set(0,0,-1);}}
function vfit(span){return span/2/Math.tan(cam.fov*Math.PI/360);}
function updateCam(S,dt){
  poseFor(S,dt);
  if(!camInit){camPos.copy(tmpP);camLook.copy(tmpL);camInit=true;camYaw=S.P?S.P.a:0;}
  if(S.mode==='play'&&S.introT<1.7&&!S.mapView){const k=ease(clamp((S.introT-.35)/1.3,0,1));const h=overview(lvRef);
    const sx=lvRef.W/2,sz=lvRef.H/2;camPos.set(lerp(sx,tmpP.x,k),lerp(h,tmpP.y,k),lerp(sz+.01,tmpP.z,k));camLook.set(lerp(sx,tmpL.x,k),lerp(0,tmpL.y,k),lerp(sz,tmpL.z,k));
    if(k<1&&camMode!==2)cam.up.set(0,0,-1).lerp(new T.Vector3(0,1,0),k).normalize();}
  else{const k=1-Math.exp(-dt*(S.mode==='menu'?2:7));camPos.lerp(tmpP,k);camLook.lerp(tmpL,k);}
  cam.position.copy(camPos);
  if(S.shake>0){cam.position.x+=(Math.random()-.5)*S.shake*14;cam.position.y+=(Math.random()-.5)*S.shake*10;}
  cam.lookAt(camLook);}

/* ---------- frame ---------- */
let vw=0,vh=0,PR=Math.min(window.devicePixelRatio||1,mobile?1.6:2),perfN=0,perfT=0;
function resize(w,h){if(w===vw&&h===vh)return;vw=w;vh=h;ren.setPixelRatio(PR);ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
function frame(dt,S){
  // adaptive quality: drop resolution if the device cannot keep up
  if(PR>1&&S.mode==='play'){perfN++;perfT+=S.rawDt||dt;if(perfN>=120){if(perfT/perfN>1/38){PR=Math.max(1,PR-.4);vw=0;}perfN=0;perfT=0;}}
  resize(glc.clientWidth,glc.clientHeight);
  const lv=lvRef;if(!lv)return;
  const P=S.P,car=S.car;
  if(S.mode!=='menu'&&P){ensurePlayer(car);player.visible=true;
    player.position.set(P.x,0,P.y);player.rotation.y=-P.a;
    const u=player.userData;u.body.rotation.x=(P.roll||0)*.045;u.body.rotation.z=-(P.pitch||0)*.03;
    u.fw.forEach(f=>f.rotation.y=-P.steer);u.wheels.forEach(w=>w.rotation.z-=P.v*dt/carGeo(car).wr);
    const br=P.brake||S.mode!=='play';u.tail.emissiveIntensity=br?2.6:.35;u.tg.forEach(t=>t.material.opacity=br?.85:.15);
    const lightsOn=theme==='garage';u.hg.forEach(h=>h.material.opacity=lightsOn?.9:.25);headSpot.intensity=lightsOn?3:.0;
    if(u.lbR){const on=Math.floor(S.t*6)%2;u.lbR.emissiveIntensity=on?3:.3;u.lbB.emissiveIntensity=on?.3:3;}
  }else if(player)player.visible=false;
  syncMovers(S.movers||[]);
  if(spot){lastSpotT+=dt;if(lastSpotT>1/30){lastSpotT=0;drawSpotTex(S.hold||0,S.t);}
    const dd=P?Math.hypot(P.x-lv.spot.x,P.y-lv.spot.y):999;beacon.material.opacity=clamp((dd-car.L*.6)/(car.L*2),0,1)*(S.mode==='play'?1:.6);beacon.visible=beacon.material.opacity>.02&&camMode!==2&&!S.mapView;beacon.rotation.y+=dt*.6;}
  // sparks
  const pa=sparks.geometry.attributes.position;let i=0;for(const p of(S.parts||[])){if(i>=64)break;pa.setXYZ(i++,p.x,4+p.l*14,p.y);}for(;i<64;i++)pa.setXYZ(i,0,-999,0);pa.needsUpdate=true;
  if(bldG)bldG.visible=!(S.mode!=='menu'&&(S.mapView||camMode===2));
  updateCam(S,dt);
  // shadows follow the action
  const fx=S.mode==='menu'||S.mapView||!P?lv.W/2:P.x,fz=S.mode==='menu'||S.mapView||!P?lv.H/2:P.y;
  const ext=S.mode==='menu'||S.mapView?Math.max(lv.W,lv.H)*.62:450;
  const sc=sun.shadow.camera;if(sc.right!==ext){sc.left=-ext;sc.right=ext;sc.top=ext;sc.bottom=-ext;sc.updateProjectionMatrix();}
  const sd=theme==='garage'?new T.Vector3(.12,1,.2).normalize():SUN_DIR;
  sun.target.position.set(fx,0,fz);sun.position.set(fx+sd.x*1800,sd.y*1800,fz+sd.z*1800);
  sky.position.copy(cam.position);
  ren.render(scene,cam);}

/* ---------- studio shots for the garage screen ---------- */
const SHOTS={};
function carImage(s){if(SHOTS[s.id])return SHOTS[s.id];
  const sc=new T.Scene();sc.environment=ENV.day;sc.background=C('#1d2024');sc.fog=new T.Fog(C('#1d2024'),400,1400);
  const h=new T.HemisphereLight(0xdde8ff,0x5a5048,.8);const d=new T.DirectionalLight(0xfff0dc,2.2);d.position.set(-120,200,140);d.castShadow=true;d.shadow.mapSize.set(1024,1024);
  Object.assign(d.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:10,far:800});sc.add(h,d);
  const fl=new T.Mesh(new T.PlaneGeometry(6000,6000),new T.MeshStandardMaterial({color:C('#26292e'),roughness:.55}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
  const car=buildCar(s,true);car.userData.fw.forEach(f=>f.rotation.y=-.35);car.userData.hg.forEach(g=>g.material.opacity=.6);car.rotation.y=-.55;sc.add(car);
  const c=new T.PerspectiveCamera(30,2,5,3000);const R=s.L*1.75+40;c.position.set(Math.cos(.9)*R,s.L*.62+18,Math.sin(.9)*R);c.lookAt(0,10,0);
  const oldPR=ren.getPixelRatio(),oldSize=ren.getSize(new T.Vector2());
  ren.setPixelRatio(1);ren.setSize(480,240,false);ren.render(sc,c);const url=glc.toDataURL('image/jpeg',.88);
  ren.setPixelRatio(oldPR);ren.setSize(oldSize.x,oldSize.y,false);vw=0;
  sc.traverse(o=>{if(o.geometry&&o===fl)o.geometry.dispose();});
  return SHOTS[s.id]=url;}

return{resetCam(){camInit=false;},setLevel,frame,carImage,cycleCam(){camMode=(camMode+1)%3;return CAMS[camMode];},get camMode(){return camMode;},mobile};
})();
