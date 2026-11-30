/* ================= vehicle physics (raycast suspension, metres / SI) ================= */
const PHYS=(function(){
const T=window.THREE;if(!T)return null;
const V=()=>new T.Vector3();
const G=9.81,U=20;let LOWV=1.0; // world units per metre
// real-world-ish numbers per car id: mass kg, power kW, drive
const SPEC={lumo:[1100,75,'f'],aurex:[1400,140,'r'],metro:[1450,120,'r'],piccolo:[900,55,'f'],nordia:[1550,175,'a'],falcata:[1450,300,'r'],
  kodiak:[2100,220,'a'],volten:[1900,300,'a'],patrol:[1700,280,'r'],ironhide:[2300,290,'r'],atlas:[2200,120,'r'],vortice:[1400,520,'a'],imperator:[2600,260,'r']};
const HGT={hatch:1.45,sedan:1.42,wagon:1.48,sports:1.24,suv:1.78,ev:1.45,pickup:1.86,van:2.15,super:1.12,limo:1.46,mini:1.42};
const WR={hatch:.31,sedan:.32,wagon:.32,sports:.32,suv:.37,ev:.33,pickup:.38,van:.34,super:.33,limo:.32,mini:.29};

class Vehicle{
  constructor(car,up){ // car: CARS entry (units), up: upgrade levels {eng,brk,sus,tyr}
    up=up||{};const sp=SPEC[car.id]||[1400,130,'r'];
    this.car=car;this.m=sp[0];this.power=sp[1]*1000*(1+.16*(up.eng||0));this.drive=sp[2];
    this.L=car.L/U;this.W=car.W/U;this.H=HGT[car.type]||1.45;this.r=WR[car.type]||.32;
    this.wb=(car.wb||car.L*.6)/U;this.track=this.W-.3;
    this.maxSteer=car.steer;this.mu=1.05+.08*(up.tyr||0);this.brakeF=this.m*9.5*(1+.12*(up.brk||0));
    this.restLen=.30-.025*(up.sus||0);this.sag=.085-.012*(up.sus||0);
    this.k=this.m*G/4/this.sag;this.c=2*Math.sqrt(this.k*this.m/4)*.42;
    this.cg=.52*this.H*.75; // centre of mass height above ground at rest
    const m=this.m,L=this.L,W=this.W,H=this.H*.8;
    this.Ib=V().set(m/12*(H*H+W*W),m/12*(L*L+W*W),m/12*(L*L+H*H));
    this.mountY=this.restLen+this.r-this.sag-this.cg;
    this.wheels=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([fx,sz])=>({lp:V().set(fx*this.wb/2,this.mountY,sz*this.track/2),front:fx>0,comp:this.sag,contact:true,spin:0,slip:0,len:this.restLen-this.sag+this.r}));
    this.pos=V();this.vel=V();this.q=new T.Quaternion();this.w=V();
    this.steer=0;this.gear='D';this.braking=false;this.health=1;
    // engine + gearbox
    const ty=car.type;this.ev=ty==='ev';
    this.redline=this.ev?11000:ty==='super'?8200:ty==='sports'?7600:ty==='van'||ty==='pickup'||ty==='limo'?5800:6600;this.idle=this.ev?0:850;
    this.ratios=this.ev?[1]:[3.5,2.15,1.5,1.15,.93,.78];this.rRatio=this.ev?1:3.3;
    const vmax=Math.pow(this.power/.42,1/3);this.fd=this.redline*2*Math.PI/60*this.r/(vmax*1.06*this.ratios[this.ratios.length-1]);
    this.Tmax=this.power/(.885*.85*this.redline*2*Math.PI/60);
    this.gearMode='auto';this.gi=1;this.mg=1;this.rev=false;this.shiftT=0;this.rpm=this.idle||0;this.fuel=1;this.useFuel=false;this.cut=false;
    this._t=[V(),V(),V(),V(),V(),V(),V(),V()];this._m=new T.Matrix3();this._mi=new T.Matrix3();
  }
  shift(d){if(this.gearMode!=='manual')return false;const n=this.ratios.length;const nm=clamp(this.mg+d,-1,n);if(nm===this.mg)return false;
    if(nm<0&&this.speed()>1.5)return false;this.mg=nm;this.shiftT=.18;return true;}
  place(x,z,yaw){this.gi=1;this.rev=false;this.shiftT=0;if(this.mg<0)this.mg=1;this.pos.set(x,this.cg,z);this.vel.set(0,0,0);this.w.set(0,0,0);this.q.setFromAxisAngle(V().set(0,1,0),-yaw);this.steer=0;
    for(const w of this.wheels){w.comp=this.sag;w.contact=true;w.len=this.restLen-this.sag+this.r;}}
  get yaw(){const f=this.fwd(V());return Math.atan2(f.z,f.x);}
  fwd(o){return o.set(1,0,0).applyQuaternion(this.q);}
  upv(o){return o.set(0,1,0).applyQuaternion(this.q);}
  speed(){return this.vel.dot(this.fwd(this._t[7]));}
  invI(out,R){ // world inverse inertia applied to vector
    return out;}
  applyImpulse(J,r){ // J, r world (r relative to CoM)
    this.vel.addScaledVector(J,1/this.m);
    const t=this._t[6].copy(r).cross(J);this.w.add(this.mulInvI(t));}
  mulInvI(v){const q=this.q,qi=this._qi||(this._qi=new T.Quaternion());qi.copy(q).invert();
    const l=v.clone().applyQuaternion(qi);l.set(l.x/this.Ib.x,l.y/this.Ib.y,l.z/this.Ib.z);return l.applyQuaternion(q);}
  step(dt,inp,ground){
    const up=this.upv(this._t[0]),fw=this.fwd(this._t[1]),F=this._t[2].set(0,-this.m*G,0),Tq=this._t[3].set(0,0,0);
    const vLongCar=this.vel.dot(fw),sp=Math.abs(vLongCar);
    // steering
    const sIn=(inp.right?1:0)-(inp.left?1:0);const lim=this.maxSteer/(1+sp*sp/420);
    const ax=inp.steerAxis!==undefined&&!sIn?clamp(inp.steerAxis,-1,1)*lim:undefined;
    const tgt=inp.steerTo!==undefined?clamp(inp.steerTo,-lim,lim):ax!==undefined?ax:sIn*lim;const rate=(sIn||inp.steerTo!==undefined||ax!==undefined)?2.4:3;this.steer+=clamp(tgt-this.steer,-rate*dt,rate*dt);
    // pedals -> throttle / brake, gear selection
    const auto=this.gearMode!=='manual';let thr=0,brk=0;this.braking=false;
    if(auto){
      if(inp.down&&!inp.up&&!this.rev&&vLongCar<.6)this.rev=true;
      else if(inp.up&&!inp.down&&this.rev&&vLongCar>-.6)this.rev=false;
      if(inp.up&&inp.down)brk=1;else if(this.rev){thr=inp.down?1:0;brk=inp.up?1:0;}else{thr=inp.up?1:0;brk=inp.down?1:0;}
      this.neutral=false;
    }else{thr=inp.up?1:0;brk=inp.down?1:0;this.rev=this.mg<0;this.neutral=this.mg===0;}
    if(inp.thr!==undefined)thr=inp.thr; // analogue pedal
    if(brk)this.braking=true;
    const hand=!!inp.hand;
    const hold=!thr&&sp<.35&&!this.neutral; // auto hold when stopped
    // engine
    const gIdx=auto?this.gi:Math.max(1,this.mg);const ratio=this.rev?this.rRatio:this.ratios[Math.min(gIdx,this.ratios.length)-1];
    const k=ratio*this.fd/this.r,rpmW=Math.abs(vLongCar)*k*60/(2*Math.PI);
    const Tq_=r=>{if(this.ev)return Math.min(this.Tmax*1.9,this.power/Math.max(r*2*Math.PI/60,1));const x=r/this.redline;return this.Tmax*(.7+.6*x-.45*x*x);};
    let rpm,drive=0;const freeRev=this.neutral||this.shiftT>0;
    if(this.shiftT>0)this.shiftT-=dt;
    if(freeRev){const tgtR=Math.max(this.idle,this.idle+thr*(this.redline-this.idle)*.92);rpm=this.rpm+(tgtR-this.rpm)*Math.min(1,dt*(thr?6:3));}
    else{rpm=rpmW<this.idle*1.6?Math.max(rpmW,this.idle+thr*1700):rpmW;}
    this.cut=rpm>=this.redline;if(this.cut)rpm=this.redline-Math.random()*150;
    const fuelOk=!this.useFuel||this.fuel>0;
    const revLim=this.rev&&sp>6.5;
    if(!freeRev&&thr&&!this.cut&&!revLim&&fuelOk)drive=Tq_(rpm)*thr*k*.9*(.35+.65*this.health);
    if(!freeRev&&!thr&&rpmW>this.idle&&sp>1)drive=-this.Tmax*(this.ev?.22:.16)*(this.ev?1:rpm/this.redline)*k*Math.sign(this.rev?-vLongCar:vLongCar);
    this.rpm=rpm;
    if(this.useFuel)this.fuel=Math.max(0,this.fuel-(.12+thr*rpm/this.redline)*dt/(60*14));
    // automatic shifting
    if(auto&&!this.rev&&!this.ev&&this.shiftT<=0){const n=this.ratios.length;
      if(this.gi<n&&rpmW>(thr?this.redline*.9:2900)){this.gi++;this.shiftT=.22;}
      else if(this.gi>1){const lowR=rpmW*this.ratios[this.gi-2]/this.ratios[this.gi-1];if(rpmW<(thr?2300:1300)||(thr&&rpmW<this.redline*.42&&lowR<this.redline*.78)){this.gi--;this.shiftT=.15;}}}
    if(auto&&(this.rev||sp<.4&&!thr))this.gi=this.rev?1:Math.min(this.gi,this.rev?1:this.gi);
    if(auto&&sp<1.2&&!this.rev)this.gi=1;
    this.gear=this.rev?'R':this.neutral?'N':'D';
    this.gearNum=auto?(this.rev?'R':String(this.gi)):(this.mg<0?'R':this.mg===0?'N':String(this.mg));
    let driveTotal=drive*(this.rev?-1:1);
    const driven=this.drive==='a'?[1,1,1,1]:this.drive==='f'?[0,0,1,1]:[1,1,0,0];
    const nd=driven.reduce((a,b)=>a+b,0);
    let grounded=0;
    for(let i=0;i<4;i++){const wh=this.wheels[i];
      const mw=this._t[4].copy(wh.lp).applyQuaternion(this.q).add(this.pos);
      const gy=ground(mw.x,mw.z);const maxd=this.restLen+this.r;
      if(up.y<.25){wh.contact=false;wh.len=maxd;continue;}
      const d=(mw.y-gy)/up.y;
      if(d>=maxd){wh.contact=false;wh.comp=0;wh.len=maxd;continue;}
      grounded++;
      let comp=maxd-d;const cv=(comp-wh.comp)/dt;wh.comp=comp;wh.len=Math.max(this.r*.6,d);
      let Fs=this.k*comp+this.c*cv;if(comp>this.restLen*.92)Fs+=(comp-this.restLen*.92)*this.k*12;if(Fs<0)Fs=0;
      const N=Fs;
      const cp=this._t[5].copy(mw).addScaledVector(up,-d);
      const r=cp.sub(this.pos);
      // tyre axes on the ground plane
      let s=0;if(wh.front&&Math.abs(this.steer)>1e-3){const R=this.wb/Math.tan(this.steer),sz=Math.sign(wh.lp.z);s=Math.atan(this.wb/(R-sz*this.track/2));}
      wh.ang=s;const cs=Math.cos(s),sn=Math.sin(s);
      const tf=V().set(cs,0,sn).applyQuaternion(this.q);tf.y=0;tf.normalize();
      const tl=V().set(-tf.z,0,tf.x);
      const vc=V().copy(this.w).cross(r).add(this.vel);
      const vL=vc.dot(tf),vT=vc.dot(tl);
      let mu=this.mu;if(hand&&!wh.front)mu*=.55;
      const maxF=mu*N*(this.gripMul||1);
      // longitudinal
      let Fx=0;
      if(driven[i]&&driveTotal)Fx+=driveTotal/nd;
      const bk=brk?this.brakeF/4*(wh.front?1.2:.8):0;
      if(bk){Fx+=Math.abs(vL)<.4?-vL*N*.8:-Math.sign(vL)*bk;}
      if(hand&&!wh.front)Fx+=Math.abs(vL)<.4?-vL*N*.8:-Math.sign(vL)*maxF*.9;
      if(hold&&!brk)Fx+=-vL*N*.7;
      Fx+=-Math.sign(vL)*Math.min(Math.abs(vL)*400,N*.012);
      // lateral (simplified magic formula)
      const alpha=Math.atan2(vT,Math.max(Math.abs(vL),LOWV));
      let Fy=-maxF*Math.sin(1.55*Math.atan(9.5*alpha));
      // friction circle
      const tot=Math.hypot(Fx,Fy);let slip=0;
      if(tot>maxF){const k=maxF/tot;slip=1-k;Fx*=k;Fy*=k;}
      wh.slip=Math.max(slip,Math.min(1,Math.abs(vT)/6));
      wh.vL=vL;wh.spin+=(hand&&!wh.front&&Math.abs(vL)>.5?0:vL/this.r)*dt;
      wh.contact=true;
      const f=V().set(0,N,0).addScaledVector(tf,Fx).addScaledVector(tl,Fy);
      F.add(f);Tq.add(V().copy(r).cross(f));
    }
    this.grounded=grounded;
    // aerodynamic drag
    const vs=this.vel.length();F.addScaledVector(this.vel,-.42*vs);
    // integrate
    this.vel.addScaledVector(F,dt/this.m);
    this.w.addScaledVector(this.mulInvI(Tq),dt);
    this.w.multiplyScalar(1-dt*(grounded?.6:.1));
    this.pos.addScaledVector(this.vel,dt);
    const w=this.w,q=this.q,dq=new T.Quaternion(w.x*dt*.5,w.y*dt*.5,w.z*dt*.5,0).multiply(q);
    q.x+=dq.x;q.y+=dq.y;q.z+=dq.z;q.w+=dq.w;q.normalize();
    // never sink into the ground
    const gy=ground(this.pos.x,this.pos.z);if(this.pos.y<gy+.15){this.pos.y=gy+.15;if(this.vel.y<0)this.vel.y=0;}
  }
}
/* -------- collisions against 2D obstacles (world units) -------- */
function sat(A,B){ // A,B prepped boxes -> {nx,ny,d} pushing A out of B
  const dx=A.x-B.x,dy=A.y-B.y;const ax=[[A.c,A.s],[-A.s,A.c],[B.c,B.s],[-B.s,B.c]];let best=1e9,bn=null;
  for(const[ux,uy]of ax){const ra=A.hw*Math.abs(A.c*ux+A.s*uy)+A.hh*Math.abs(-A.s*ux+A.c*uy);
    const rb=B.hw*Math.abs(B.c*ux+B.s*uy)+B.hh*Math.abs(-B.s*ux+B.c*uy);const p=dx*ux+dy*uy;const o=ra+rb-Math.abs(p);
    if(o<=0)return null;if(o<best){best=o;bn=p<0?[-ux,-uy]:[ux,uy];}}
  return{nx:bn[0],ny:bn[1],d:best};}
function corners(o){const c=o.c,s=o.s;return[[1,1],[1,-1],[-1,1],[-1,-1]].map(([a,b])=>[o.x+c*a*o.hw-s*b*o.hh,o.y+s*a*o.hw+c*b*o.hh]);}
function inside(o,x,y){const dx=x-o.x,dy=y-o.y;return Math.abs(dx*o.c+dy*o.s)<=o.hw+.5&&Math.abs(-dx*o.s+dy*o.c)<=o.hh+.5;}
function contact(A,B){let pts=corners(A).filter(p=>inside(B,p[0],p[1]));if(!pts.length)pts=corners(B).filter(p=>inside(A,p[0],p[1]));
  if(!pts.length)return[(A.x+B.x)/2,(A.y+B.y)/2];let x=0,y=0;pts.forEach(p=>{x+=p[0];y+=p[1];});return[x/pts.length,y/pts.length];}
// returns list of impacts {x,y,speed,obj}
function collide(veh,obs,extra){
  const hits=[];const A={shape:'box',x:veh.pos.x*U,y:veh.pos.z*U,a:veh.yaw,hw:veh.car.L/2-1,hh:veh.car.W/2-1};prep(A);
  const test=(B)=>{const dx=B.x-A.x,dy=B.y-A.y,R=A.R+B.R;if(dx*dx+dy*dy>R*R)return;
    let n,d,cp;
    if(B.shape==='circ'){const lx=dx*A.c+dy*A.s,ly=-dx*A.s+dy*A.c;const cx=clamp(lx,-A.hw,A.hw),cy=clamp(ly,-A.hh,A.hh);
      const px=A.x+cx*A.c-cy*A.s,py=A.y+cx*A.s+cy*A.c;const ex=px-B.x,ey=py-B.y,dd=Math.hypot(ex,ey);if(dd>=B.r)return;
      n=dd>1e-3?[ex/dd,ey/dd]:[-dx/(Math.hypot(dx,dy)||1),-dy/(Math.hypot(dx,dy)||1)];d=B.r-dd;cp=[px,py];}
    else{const r=sat(A,B);if(!r)return;n=[r.nx,r.ny];d=r.d;cp=contact(A,B);}
    // positional correction
    veh.pos.x+=n[0]*d/U;veh.pos.z+=n[1]*d/U;A.x+=n[0]*d;A.y+=n[1]*d;
    const N=V().set(n[0],0,n[1]),rr=V().set(cp[0]/U-veh.pos.x,0,cp[1]/U-veh.pos.z);
    const vc=V().copy(veh.w).cross(rr).add(veh.vel);const vn=vc.dot(N);
    if(vn<0){const e=.25;const rn=V().copy(rr).cross(N);const k=1/veh.m+V().copy(veh.mulInvI(rn)).cross(rr).dot(N);
      const j=-(1+e)*vn/k;veh.applyImpulse(V().copy(N).multiplyScalar(j),rr);
      // friction along the surface
      const vt=V().copy(vc).addScaledVector(N,-vn);const vtl=vt.length();
      if(vtl>.01){const T_=vt.multiplyScalar(-1/vtl);const jt=Math.min(j*.35,vtl*veh.m*.5);veh.applyImpulse(T_.multiplyScalar(jt),rr);}
      hits.push({x:cp[0],y:cp[1],speed:-vn,obj:B,nx:n[0],ny:n[1]});}
  };
  for(const o of obs)test(o);if(extra)for(const o of extra)test(o);
  return hits;}
return{Vehicle,collide,U,SPEC};
})();
