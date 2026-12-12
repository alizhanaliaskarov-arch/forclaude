/* ================= open world: city layout + traffic (world units, 20 per metre) ================= */
const WORLD=(function(){
const NB=6,B=1500,RW=340,SW=110,PITCH=B+RW,E=NB*PITCH+RW,LANE=110,CURB=3;
const cN=k=>RW/2+k*PITCH; // road centre line of road k
const DIRS=[[1,0],[0,1],[-1,0],[0,-1]]; // E,S,W,N (x,z)
const right=d=>[-d[1],d[0]];
function gen(seed){
  const rng=mulberry32(seed||2024);
  const W={zones:[],signs:[],houses:[],NB,B,RW,SW,PITCH,E,LANE,blocks:[],buildings:[],trees:[],lamps:[],lots:[],obs:[],gaps:[],cross:[],tl:[],parked:[],benches:[],spots:[]};
  // block types: garage HQ near the centre, a few lots, parks, gas station, rest city
  const types={};const key=(i,j)=>i+','+j;
  types[key(2,2)]='hq';types[key(3,2)]='lot';types[key(1,4)]='lot';types[key(4,4)]='lot';types[key(4,1)]='lot';types[key(0,1)]='lot';
  types[key(2,1)]='garage';types[key(1,2)]='wash';types[key(3,4)]='arena';
  for(const[a,b_]of[[0,0],[1,0],[5,0],[5,5],[0,3],[5,2]])types[key(a,b_)]='res';
  types[key(2,3)]='park';types[key(5,3)]='park';types[key(0,5)]='park';types[key(3,0)]='gas';
  for(let i=0;i<NB;i++)for(let j=0;j<NB;j++){
    const x0=cN(i)+RW/2,z0=cN(j)+RW/2,x1=x0+B,z1=z0+B;
    const t=types[key(i,j)]||'city';const blk={i,j,x0,z0,x1,z1,t};W.blocks.push(blk);
    const cx=(x0+x1)/2,cz=(z0+z1)/2;const dc=Math.hypot(i-2.5,j-2.5);
    // driveway gap for paved blocks (on the side facing the nearest road)
    if(PAVED.has(t)){const side=t==='hq'||t==='garage'||t==='wash'?0:t==='lot'||t==='arena'?(rng()<.5?1:3):(rng()*4|0);blk.gap=side;
      const g=side===0?{x0:cx-170,x1:cx+170,z0:z0,z1:z0+SW}:side===1?{x0:x1-SW,x1:x1,z0:cz-170,z1:cz+170}:side===2?{x0:cx-170,x1:cx+170,z0:z1-SW,z1:z1}:{x0:x0,x1:x0+SW,z0:cz-170,z1:cz+170};
      W.gaps.push(g);blk.gapR=g;
      const sgx=side===0?cx+210:side===2?cx-210:side===1?x1+18:x0-18,sgz=side===1?cz+210:side===3?cz-210:side===0?z0-18:z1+18;
      W.signs.push({x:sgx,z:sgz,kind:{lot:'P',hq:'dealer',gas:'gas',wash:'wash',garage:'garage',arena:'arena'}[t],a:[Math.PI/2,0,-Math.PI/2,Math.PI][side]});}
    if(t==='city'){
      // 2x2 or 1x2 or 1 building lots with small setbacks
      const inner={x0:x0+SW+20,z0:z0+SW+20,x1:x1-SW-20,z1:z1-SW-20};const iw=inner.x1-inner.x0,ih=inner.z1-inner.z0;
      const split=rng();const parts=[];
      if(split<.45){const mx=inner.x0+iw*(.4+rng()*.2),mz=inner.z0+ih*(.4+rng()*.2);
        parts.push([inner.x0,inner.z0,mx-15,mz-15],[mx+15,inner.z0,inner.x1,mz-15],[inner.x0,mz+15,mx-15,inner.z1],[mx+15,mz+15,inner.x1,inner.z1]);}
      else if(split<.8){const mx=inner.x0+iw*(.45+rng()*.1);parts.push([inner.x0,inner.z0,mx-15,inner.z1],[mx+15,inner.z0,inner.x1,inner.z1]);}
      else parts.push([inner.x0,inner.z0,inner.x1,inner.z1]);
      for(const[a,b_,c,d]of parts){const tall=Math.max(.2,1-dc/4);const h=Math.round(260+rng()*(400+1500*tall*tall));
        const style=rng()*6|0;W.buildings.push({x:(a+c)/2,z:(b_+d)/2,w:c-a,d:d-b_,h,style});
        W.obs.push(box('bld',(a+c)/2,(b_+d)/2,c-a,d-b_));}
    }else if(t==='park'){
      for(let k=0;k<26;k++){const x=x0+SW+60+rng()*(B-2*SW-120),z=z0+SW+60+rng()*(B-2*SW-120);
        if(Math.abs(x-cx)<60||Math.abs(z-cz)<60)continue; // keep the cross paths clear
        const r=26+rng()*18;W.trees.push({x,z,r});W.obs.push(circ('tree',x,z,7));}
      for(let k=0;k<6;k++){const a=k/6*TAU;W.benches.push({x:cx+Math.cos(a)*140,z:cz+Math.sin(a)*140,a:a+Math.PI/2});}
    }else if(t==='lot'||t==='hq'){
      const lot={x0:x0+SW,z0:z0+SW,x1:x1-SW,z1:z1-SW,stalls:[],blk};W.lots.push(lot);
      const sw=60,sl=124,aisle=230;
      if(t==='hq'){ // showroom building at the back, open forecourt in front
        const hz=lot.z1-300,bw=B-2*SW-120;
        W.buildings.push({x:cx,z:(hz+lot.z1)/2,w:bw,d:lot.z1-hz,h:300,style:9,hq:true,door:{x:cx,z:hz,w:260}});
        W.obs.push(box('bld',cx,(hz+lot.z1)/2,bw,lot.z1-hz));
        W.hq={x:cx,z:hz-90,r:110,spawn:{x:cx,z:hz-260,a:-Math.PI/2}};W.zones.push({kind:'dealer',x:cx,z:hz-90,r:110});
        for(let k=-3;k<=3;k++)if(Math.abs(k)>1)lot.stalls.push({x:cx+k*sw*1.5,z:hz-sl/2-40,a:Math.PI/2,l:sl,w:sw,show:true});
      }else{
        const nx=Math.floor((lot.x1-lot.x0-420)/sw),ox=lot.x0+210+((lot.x1-lot.x0-420)-nx*sw)/2;
        let z=lot.z0+30;const seq=[];
        while(true){if(z+sl+aisle>lot.z1-20)break;seq.push([z,-Math.PI/2]);z+=sl+aisle;
          if(z+sl>lot.z1-20)break;seq.push([z,Math.PI/2]);z+=sl;}
        for(const[zz,a]of seq)for(let k=0;k<nx;k++)lot.stalls.push({x:ox+sw*(k+.5),z:zz+sl/2,a,l:sl,w:sw});
      }
      for(const st of lot.stalls){if(st.show)continue;
        if(rng()<.5){const sp=parkedSpec(rng,st.l-14,st.w-12);st.spec=sp;W.parked.push(st);
          W.obs.push(box('car',st.x,st.z,sp.L,sp.W,st.a+(rng()<.5?0:Math.PI)));W.obs[W.obs.length-1].spec=sp;}
        else W.spots.push(st);}
    }else if(t==='gas'){
      W.gas={x:cx,z:cz,w:520,d:300};W.zones.push({kind:'gas',x:cx,z:cz,r:230});
      for(let k=-1;k<=1;k+=2)for(let m=-1;m<=1;m++){W.obs.push(box('pump',cx+m*150,cz+k*70,30,16));}
      W.buildings.push({x:cx,z:z1-SW-150,w:420,d:180,h:120,style:8});W.obs.push(box('bld',cx,z1-SW-150,420,180));
      for(const[px,pz]of[[cx-240,cz-140],[cx+240,cz-140],[cx-240,cz+140],[cx+240,cz+140]])W.obs.push(circ('post',px,pz,6));
    }
    else if(t==='wash'){ // drive-in wash bay facing the street (side 0)
      const bz0=z0+SW+60,bz1=bz0+460,bw=180;W.wash={x:cx,z:(bz0+bz1)/2,z0:bz0,z1:bz1,w:bw};
      W.obs.push(box('bld',cx-bw/2-14,(bz0+bz1)/2,28,bz1-bz0),box('bld',cx+bw/2+14,(bz0+bz1)/2,28,bz1-bz0),box('bld',cx,bz1+14,bw+56,28));
      W.zones.push({kind:'wash',x:cx,z:bz0+260,r:80});
      W.buildings.push({x:cx+bw/2+200,z:bz1-120,w:240,d:180,h:110,style:8});W.obs.push(box('bld',cx+bw/2+200,bz1-120,240,180));
    }else if(t==='garage'){ // the player's garage: three roller doors
      const gz=z1-SW-280,gw=760;W.garageB={x:cx,z:(gz+z1-SW)/2,w:gw,d:z1-SW-gz,h:170,door:gz};W.obs.push(box('bld',cx,(gz+z1-SW)/2,gw,z1-SW-gz));
      W.zones.push({kind:'garage',x:cx,z:gz-100,r:110});W.garageSpawn={x:cx,z:gz-260,a:-Math.PI/2};
    }else if(t==='res'){ // detached houses with gardens
      for(let a=0;a<3;a++)for(let b2=0;b2<3;b2++){const hx=x0+SW+150+a*(B-2*SW-300)/2,hz=z0+SW+150+b2*(B-2*SW-300)/2;const w=200+rng()*60,d=160+rng()*40,h=110+rng()*60;
        W.houses.push({x:hx,z:hz,w,d,h,c:rng()*5|0,r:rng()*4|0,rot:rng()<.5});W.obs.push(box('bld',hx,hz,w,d));
        const tx=hx+(rng()<.5?-1:1)*(w/2+50),tz=hz+(rng()-.5)*60;W.trees.push({x:tx,z:tz,r:24});W.obs.push(circ('tree',tx,tz,7));}
    }else if(t==='arena'){W.arena={x0:x0+SW+20,z0:z0+SW+20,x1:x1-SW-20,z1:z1-SW-20,cx,cz};W.zones.push({kind:'arena',x:x0+SW+120,z:cz,r:90});}
    // speed-limit signs on the right-hand sidewalk of every road segment
    if(rng()<.55){const side=rng()*4|0;const px=side===0?x0+260:side===2?x1-260:side===1?x1-SW+20:x0+SW-20,pz=side===1?z0+260:side===3?z1-260:side===0?z0+SW-20:z1-SW+20;
      W.signs.push({x:px,z:pz,kind:rng()<.5?'s40':'s60',a:[Math.PI/2,0,-Math.PI/2,Math.PI][side]});}
    // street lamps & sidewalk trees around every block
    const per=[[x0,z0,x1,z0,0],[x1,z0,x1,z1,1],[x1,z1,x0,z1,2],[x0,z1,x0,z0,3]];
    for(const[a,b_,c,d,side]of per){const len=Math.hypot(c-a,d-b_);const ux=(c-a)/len,uz=(d-b_)/len;const n=right([ux,uz]);
      for(let s=180;s<len-120;s+=330){const px=a+ux*s+n[0]*24,pz=b_+uz*s+n[1]*24;
        if(blk.gapR&&inRect(blk.gapR,px,pz,30))continue;W.lamps.push({x:px,z:pz,a:Math.atan2(n[1],n[0])+Math.PI});W.obs.push(circ('lamp',px,pz,4));}
      if(t==='city'||t==='park')for(let s=330;s<len-200;s+=330){const px=a+ux*s+n[0]*62,pz=b_+uz*s+n[1]*62;if(blk.gapR&&inRect(blk.gapR,px,pz,40))continue;W.trees.push({x:px,z:pz,r:22,street:true});W.obs.push(circ('tree',px,pz,6));}
      void side;}
  }
  // intersections: crosswalks + traffic lights
  for(let i=0;i<=NB;i++)for(let j=0;j<=NB;j++){const x=cN(i),z=cN(j);
    W.cross.push({x,z});
    for(const[sx,sz]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const px=x+sx*(RW/2+16),pz=z+sz*(RW/2+16);
      if(px<RW/2||pz<RW/2||px>E-RW/2||pz>E-RW/2)continue;
      W.tl.push({x:px,z:pz,sx,sz});W.obs.push(circ('tl',px,pz,5));}}
  // outer guard rails
  const t2=40;W.obs.push(box('wall',E/2,-t2/2,E+2*t2,t2),box('wall',E/2,E+t2/2,E+2*t2,t2),box('wall',-t2/2,E/2,t2,E),box('wall',E+t2/2,E/2,t2,E));
  W.obs.forEach(prep);
  W.ground=(x,z)=>groundAt(W,x,z);
  const GC=500,gn=Math.ceil((E+200)/GC)+1,grid=new Map();
  for(const o of W.obs){const r=o.R;const i0=Math.floor((o.x-r+100)/GC),i1=Math.floor((o.x+r+100)/GC),j0=Math.floor((o.y-r+100)/GC),j1=Math.floor((o.y+r+100)/GC);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const k=i*gn+j;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(o);}}
  W.obsNear=(x,z)=>{const i=Math.floor((x+100)/GC),j=Math.floor((z+100)/GC);const out=new Set();for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=grid.get((i+a)*gn+(j+b));if(l)for(const o of l)out.add(o);}return out;};
  return W;}
function inRect(r,x,z,m){m=m||0;return x>=r.x0-m&&x<=r.x1+m&&z>=r.z0-m&&z<=r.z1+m;}
const PAVED=new Set(['lot','hq','gas','wash','garage','arena']);
function groundAt(W,x,z){ // units
  const fx=(x-RW/2)/PITCH,fz=(z-RW/2)/PITCH;const i=Math.floor(fx),j=Math.floor(fz);
  if(i<0||j<0||i>=NB||j>=NB)return 0;
  const lx=x-(cN(i)+RW/2),lz=z-(cN(j)+RW/2);if(lx<0||lz<0||lx>B||lz>B)return 0;
  const blk=W.blocks[i*NB+j];
  if(blk.gapR&&inRect(blk.gapR,x,z))return 0;
  const edge=Math.min(lx,lz,B-lx,B-lz);
  if(edge<SW)return CURB;
  if(PAVED.has(blk.t))return 0;
  return CURB;}

/* ---------- traffic ---------- */
function nodePos(i,j){return[cN(i),cN(j)];}
function makeLeg(W,i,j,d,d2){ // leg: turn through node (i,j) from dir d into d2, then straight to next stop line
  const[cx,cz]=nodePos(i,j);const o1=right(d),o2=right(d2);
  const p0=[cx-d[0]*RW/2+o1[0]*LANE,cz-d[1]*RW/2+o1[1]*LANE];
  const p2=[cx+d2[0]*RW/2+o2[0]*LANE,cz+d2[1]*RW/2+o2[1]*LANE];
  const pts=[];
  if(d[0]===d2[0]&&d[1]===d2[1]){pts.push(p0,p2);}
  else{// control point = intersection of the two lane lines
    const den=d[0]*(-d2[1])-d[1]*(-d2[0]);let t=0;
    if(Math.abs(den)>1e-6){const rx=p2[0]-p0[0],rz=p2[1]-p0[1];t=(rx*(-d2[1])-rz*(-d2[0]))/den;}
    const c=[p0[0]+d[0]*t,p0[1]+d[1]*t];
    for(let k=0;k<=10;k++){const u=k/10,a=(1-u)*(1-u),b=2*(1-u)*u,e=u*u;pts.push([a*p0[0]+b*c[0]+e*p2[0],a*p0[1]+b*c[1]+e*p2[1]]);}}
  const ni=i+d2[0],nj=j+d2[1];const[nx,nz]=nodePos(ni,nj);
  const p3=[nx-d2[0]*RW/2+o2[0]*LANE,nz-d2[1]*RW/2+o2[1]*LANE];pts.push(p3);
  const cum=[0];for(let k=1;k<pts.length;k++)cum.push(cum[k-1]+Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]));
  const turnLen=d===d2?0:cum[cum.length-2];
  return{pts,cum,len:cum[cum.length-1],node:[ni,nj],d:d2,turn:d[0]!==d2[0]||d[1]!==d2[1],left:(d[0]*d2[1]-d[1]*d2[0])<0,turnLen};}
function densify(pts){const out=[];for(let k=1;k<pts.length;k++){const a=pts[k-1],b=pts[k];const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/30));for(let i=0;i<n;i++)out.push([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);}out.push(pts[pts.length-1]);return out;}
function chooseDir(W,i,j,d,rng){const opts=[];
  for(const d2 of DIRS){if(d2[0]===-d[0]&&d2[1]===-d[1])continue;const ni=i+d2[0],nj=j+d2[1];if(ni<0||nj<0||ni>NB||nj>NB)continue;
    const straight=d2[0]===d[0]&&d2[1]===d[1];opts.push([d2,straight?2.2:1]);}
  if(!opts.length)return[-d[0],-d[1]];
  let s=opts.reduce((a,o)=>a+o[1],0)*rng();for(const o of opts){s-=o[1];if(s<=0)return o[0];}return opts[0][0];}
function samplePath(leg,s){const c=leg.cum;let k=1;while(k<c.length-1&&c[k]<s)k++;const a=leg.pts[k-1],b=leg.pts[k];const t=clamp((s-c[k-1])/(c[k]-c[k-1]||1),0,1);
  return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(b[1]-a[1],b[0]-a[0])];}
function spawnCar(W,T,rng,near){
  // pick a random road segment, optionally within a ring around the player
  for(let tries=0;tries<40;tries++){
    const i=rng()*(NB+1)|0,j=rng()*(NB+1)|0,d=DIRS[rng()*4|0];
    const pi=i-d[0],pj=j-d[1];if(pi<0||pj<0||pi>NB||pj>NB)continue;
    const leg=makeLeg(W,pi,pj,d,d);const s=leg.len*(.15+rng()*.6);const p=samplePath(leg,s);
    if(near){const dd=Math.hypot(p[0]-near.x,p[1]-near.y);if(dd<900||dd>3200)continue;}
    if(T.cars.some(c=>Math.hypot(c.x-p[0],c.y-p[1])<260))continue;
    const types=['sedan','hatch','suv','wagon','ev','sedan','van','pickup','sports','mini','sedan','hatch'];const ty=types[rng()*types.length|0];const sz=TYPE_SIZE[ty];
    const spec={type:ty,L:sz[0],W:sz[1],color:PAINTS[rng()*PAINTS.length|0],wb:sz[0]*.6};if(ty==='sedan'&&rng()<.15){spec.taxi=true;spec.color='#f2c230';}
    return{spec,leg,s,x:p[0],y:p[1],a:p[2],v:120+rng()*60,vmax:200+rng()*60,hw:sz[0]/2,hh:sz[1]/2,stop:0,honk:0,wait:0,nextD:chooseDir(W,leg.node[0],leg.node[1],leg.d,rng)};}
  return null;}
function traffic(W,n,seed){const T={cars:[],rng:mulberry32(seed||7),phase:0,t:0,res:new Map()};for(let k=0;k<n;k++){const c=spawnCar(W,T,T.rng);if(c)T.cars.push(c);}return T;}
// light state per axis: 0 green,1 yellow,2 red ; axis 0 = east-west movement
const CYCLE=[11,2.5,1.8,11,2.5,1.8];
function lightFor(T,axis){const p=T.phase;if(axis===0)return p===0?0:p===1?1:2;return p===3?0:p===4?1:2;}
function stepTraffic(W,T,dt,player){
  T.t+=dt;if(T.t>CYCLE[T.phase]){T.t=0;T.phase=(T.phase+1)%6;}
  const cars=T.cars;
  for(const c of cars){
    // look ahead for obstacles
    const fx=Math.cos(c.a),fz=Math.sin(c.a);let gap=1e9;
    const consider=(x,y,hw,oa,always)=>{const dx=x-c.x,dy=y-c.y;const along=dx*fx+dy*fz;if(along<=0||along>520)return;const lat=Math.abs(-dx*fz+dy*fx);
      const same=oa===undefined||Math.cos(oa-c.a)>.5;
      if(same||always){if(lat>48)return;gap=Math.min(gap,along-c.hw-hw);}
      else{if(c.commit||c.wait>6||lat>40||along>c.hw+hw+30)return;gap=Math.min(gap,along-c.hw-hw);}};
    for(const o of cars)if(o!==c)consider(o.x,o.y,o.hw,o.a);
    if(player)consider(player.x,player.y,player.hw,undefined,true);
    let target=c.vmax;if(c.leg.turn&&c.s<c.leg.turnLen+10)target=Math.min(target,120);
    // traffic light at the end of this leg
    const toEnd=c.leg.len-c.s;const axis=Math.abs(c.leg.d[0])>0?0:1;const L=lightFor(T,axis);
    if((L===2||(L===1&&toEnd>90))&&toEnd<260&&toEnd>2){target=Math.min(target,Math.max(0,(toEnd-12)*1.4));}
    // unprotected left turn: yield to oncoming traffic
    const nd=c.nextD,ld=c.leg.d;const isLeft=nd&&(ld[0]*nd[1]-ld[1]*nd[0])<0;
    const nk=c.leg.node[0]+','+c.leg.node[1];
    let busy=false,busyRes=false;
    // box-clear rule: only enter the junction when our path through it is free
    if(!c.commit&&toEnd<70){const nl=c.nl||(c.nl=makeLeg(W,c.leg.node[0],c.leg.node[1],c.leg.d,c.nextD));const pts=c.np||(c.np=densify(nl.pts.slice(0,-1)));
      for(const o of cars){if(o===c)continue;if(Math.cos(o.a-c.a)>.7&&((o.x-c.x)*fx+(o.y-c.y)*fz)<0)continue;
        for(const q of pts){if(Math.abs(q[0]-o.x)<o.hw+26&&Math.abs(q[1]-o.y)<o.hw+26&&Math.hypot(q[0]-o.x,q[1]-o.y)<o.hw+24){busy=true;break;}}if(busy)break;}
      if(!busy){const[jx,jz]=nodePos(c.leg.node[0],c.leg.node[1]);const myStraight=c.nextD[0]===c.leg.d[0]&&c.nextD[1]===c.leg.d[1];
        for(const o of cars){if(o===c)continue;if(Math.abs(o.x-jx)>RW/2+30||Math.abs(o.y-jz)>RW/2+30)continue;const cc=Math.cos(o.a-c.a);
          if(cc>.7)continue;if(cc<-.7&&myStraight&&!o.leg.turn)continue;busy=true;break;}}
      {const r=T.res.get(nk);const myStraight=c.nextD[0]===c.leg.d[0]&&c.nextD[1]===c.leg.d[1];if(r)for(const o of r){if(o===c)continue;
          const od=o.resLeg===o.leg?o.nextD:o.leg.d,oin=o.resLeg===o.leg?o.leg.d:null;const oStraight=oin?(od[0]===oin[0]&&od[1]===oin[1]):!o.leg.turn;const cc=Math.cos(o.a-c.a);
          if(cc>.7&&oStraight&&myStraight)continue;if(cc<-.7&&oStraight&&myStraight)continue;busy=busyRes=true;break;}}
      if(busy)target=Math.min(target,Math.max(0,(toEnd-12)*1.4));}
    const lightOk=!((L===2||(L===1&&toEnd>90))&&toEnd>2);
    if(!c.commit&&((c.wait>9&&!busyRes&&toEnd<70)||toEnd<3||(!busy&&lightOk&&c.v>20&&toEnd<17+c.v*c.v/1040))){c.commit=true;let r=T.res.get(nk);if(!r)T.res.set(nk,r=new Set());r.add(c);c.resNode=nk;c.resLeg=c.leg;}
    if(isLeft&&toEnd<60&&!c.commit){const[nx,nz]=nodePos(c.leg.node[0],c.leg.node[1]);
      for(const o of cars){if(o===c)continue;if(Math.cos(o.a-c.a)>-.8)continue;const dx=nx-o.x,dz=nz-o.y;const dd=Math.hypot(dx,dz);if(dd<480&&(dx*Math.cos(o.a)+dz*Math.sin(o.a))>-40){target=Math.min(target,Math.max(0,(toEnd-12)*1.4));break;}}}
    if(gap<1e8)target=Math.min(target,Math.max(0,(gap-35)*1.6));
    if(c.stop>0){c.stop-=dt;target=0;}
    c.v+=clamp(target-c.v,-520*dt,140*dt);if(c.v<0)c.v=0;c.wait=c.v<6?c.wait+dt:c.v>60?0:c.wait;
    c.s+=c.v*dt;
    if(c.s>=c.leg.len){const[ni,nj]=c.leg.node;const d2=c.nextD||chooseDir(W,ni,nj,c.leg.d,T.rng);const extra=c.s-c.leg.len;c.resCleared=null;c.leg=c.nl&&c.nextD===d2?c.nl:makeLeg(W,ni,nj,c.leg.d,d2);c.nl=null;c.np=null;c.s=extra;c.commit=false;c.wait=0;c.nextD=chooseDir(W,c.leg.node[0],c.leg.node[1],c.leg.d,T.rng);}
    if(c.resNode&&c.leg!==c.resLeg&&c.s>Math.max(c.leg.turnLen,RW)+40){const r=T.res.get(c.resNode);if(r)r.delete(c);c.resNode=null;c.resLeg=null;}
    const p=samplePath(c.leg,c.s);c.x=p[0];c.y=p[1];
    let da=p[2]-c.a;da=Math.atan2(Math.sin(da),Math.cos(da));c.a+=da*Math.min(1,dt*10);
    if(c.honk>0)c.honk-=dt;
  }
  // recycle cars far from the player
  if(player)for(let k=0;k<cars.length;k++){const c=cars[k];if(Math.hypot(c.x-player.x,c.y-player.y)>4200){const n=spawnCar(W,T,T.rng,player);if(n){if(c.resNode){const r=T.res.get(c.resNode);if(r)r.delete(c);}cars[k]=n;}}}
}
function obstaclesOf(T){return T.cars.map(c=>{const o=prep({shape:'box',x:c.x,y:c.y,a:c.a,hw:c.hw-1,hh:c.hh-1});o.car=c;return o;});}
return{gen,traffic,stepTraffic,obstaclesOf,lightFor,groundAt,cN,NB,B,RW,SW,PITCH,E,LANE,CURB,DIRS};
})();
