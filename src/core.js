// ---- small 3D rigid-body engine: one letter = 7 bodies (letter, 2 x thigh / shin / boot) ----
export const DT=1/200,G=9.81,TH=.27,SH=.25,AH=.085,DEPTH=.34;
const NB=7,NJ=6,ITER=5,MAXR=140;
export const PN=23;
// normalised parameter -> physical value : [centre, scale, min, max]
const PR=[[1.35,.25,.7,1.9],[0,.1,-.5,.5],[.06,.22,-.8,.8],[.25,.1,.06,.8],[.3,.35,-.2,1.5],[.4,.6,-3,3],
[-.4,.4,-2.5,2],[0,.06,-.4,.4],[.08,.1,-.5,.6],[.4,.3,-1,2],
[0,.07,-.3,.3],[0,1.2,-3.2,3.2],[-.4,.4,-2,2],[0,.06,-.4,.4],[.15,.1,-.5,.6],[.4,.3,-1,2],
[0,.05,-.25,.25],[0,.05,-.25,.25],[.4,.3,-1.4,1.6],[.35,.2,-.2,1.2],
[0,.12,-.5,.5],[1.4,.4,-.5,3.5],[.1,.12,-.5,.9]];
export function decode(x,o){for(let i=0;i<PN;i++){const p=PR[i],v=p[0]+p[1]*x[i];o[i]=v<p[2]?p[2]:v>p[3]?p[3]:v}return o}
export function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const DAMP_K=[[55,2.6,15],[45,2.4,15],[25,1.4,8],[45,1.8,12],[16,.7,5]]; // pitch, roll, yaw, knee, ankle : k,c,max torque

export class Walker{
 constructor(g){this.g=g;
  this.p=new Float64Array(NB*3);this.q=new Float64Array(NB*4);this.v=new Float64Array(NB*3);this.w=new Float64Array(NB*3);
  this.R=new Float64Array(NB*9);this.im=new Float64Array(NB);this.Il=new Float64Array(NB*9);this.I=new Float64Array(NB*9);
  const M=1.35*(.45+.55*g.a/.68),Ix=g.I[1]+DEPTH*DEPTH/12,Iy=g.I[0]+DEPTH*DEPTH/12,Iz=g.I[0]+g.I[1];
  const a=Ix*M,b=-g.I[2]*M,d=Iy*M,det=a*d-b*b;
  this.im[0]=1/M;this.Il.set([d/det,-b/det,0,-b/det,a/det,0,0,0,1/(Iz*M)],0);
  const leg=(i,m,ix,iy,iz)=>{this.im[i]=1/m;this.Il[i*9]=1/ix;this.Il[i*9+4]=1/iy;this.Il[i*9+8]=1/iz};
  for(const i of[1,4])leg(i,.16,.0020,.0012,.0020);
  for(const i of[2,5])leg(i,.12,.0014,.0009,.0014);
  for(const i of[3,6])leg(i,.13,.0014,.0015,.0010);
  // joints: parent, child, anchorA, anchorB
  const cx=g.com[0],cy=g.com[1],J=[];this.hipY=[];
  for(let s=0;s<2;s++){const h=g.hip[s],hy=h[1]+.05;this.hipY.push(hy);
   const a=1+3*s;J.push([0,a,h[0]-cx,hy-cy,0,0,TH/2,0],[a,a+1,0,-TH/2,0,0,SH/2,0],[a+1,a+2,0,-SH/2,0,0,AH/2,-.045])}
  this.J=J;this.hs=(g.hip[1][0]-g.hip[0][0])/2;  this.JT=new Float64Array(NJ*4);
  // contact points
  const C=[],fy=-AH/2;
  for(const b of[3,6])for(const x of[-.075,.075])C.push([b,x,fy,-.125],[b,x,fy,.06],[b,x,fy+.012,.135]);
  for(const s of g.sp)for(const z of[-DEPTH/2,DEPTH/2])C.push([0,s[0]-cx,s[1]-cy,z]);
  for(const b of[1,4])C.push([b,0,-TH/2-.05,.05]);
  this.C=C;this.nc=C.length;this.ci=new Float64Array(this.nc*3);this.ji=new Float64Array(NJ*6);
  this.touch=new Uint8Array(2);
  this.r=new Float64Array(MAXR*28);this.lam=new Float64Array(MAXR);this.rA=new Int8Array(MAXR);this.rB=new Int8Array(MAXR);this.rt=new Int16Array(MAXR);
  this.P=new Float64Array(PN);this.reset(0,0);
 }
 setParams(x){decode(x,this.P)}
 reset(x,z,lean=0,tilt=0){const{p,q,g}=this;this.v.fill(0);this.w.fill(0);this.ci.fill(0);this.ji.fill(0);q.fill(0);for(let i=0;i<NB;i++)q[i*4+3]=1;
  this.x0=x;this.z0=z;this.t=0;this.fallen=false;this.limp=1;this.energy=0;
  // pose with the default knee bend
  const kb=.22,base=TH*Math.cos(kb/2)+SH*Math.cos(kb/2)+AH+.003;
  const hy=Math.min(this.hipY[0],this.hipY[1]);
  p[0]=x+g.com[0];p[1]=base+g.com[1]-hy;p[2]=z;
  for(let s=0;s<2;s++){const a=1+3*s,b=a+1,f=a+2,hx=x+g.hip[s][0],h=base+this.hipY[s]-hy;
   q[a*4]=Math.sin(-kb/4);q[a*4+3]=Math.cos(kb/4);q[b*4]=Math.sin(kb/4);q[b*4+3]=Math.cos(kb/4);
   const c=Math.cos(kb/2),n=Math.sin(kb/2);
   p[a*3]=p[b*3]=p[f*3]=hx;p[a*3+1]=h-TH/2*c;p[a*3+2]=z+TH/2*n;
   p[b*3+1]=h-TH*c-SH/2*c;p[b*3+2]=z+TH*n-SH/2*n;
   p[f*3+1]=h-(TH+SH)*c-AH/2;p[f*3+2]=z+(TH-SH)*n+.045}
  this.w[0]=lean;this.w[2]=tilt;this.rot();
 }
 rot(){const{q,R}=this;for(let i=0;i<NB;i++){const a=i*4,b=i*9,x=q[a],y=q[a+1],z=q[a+2],w=q[a+3];
  R[b]=1-2*(y*y+z*z);R[b+1]=2*(x*y-z*w);R[b+2]=2*(x*z+y*w);R[b+3]=2*(x*y+z*w);R[b+4]=1-2*(x*x+z*z);R[b+5]=2*(y*z-x*w);R[b+6]=2*(x*z-y*w);R[b+7]=2*(y*z+x*w);R[b+8]=1-2*(x*x+y*y)}}
 control(){const{P,R,w,v,p,JT}=this,t=this.t,ph=6.283185307*P[0]*t,fade=t<.5?t*2:1;
  const lz=R[7],lx=R[1],wz=w[2],wx=w[0],vz=v[2],vx=v[0];
  const hd=R[2]+P[19]*(p[0]-this.x0);
  const sway=fade*P[10]*Math.sin(ph+P[11]);
  for(let s=0;s<2;s++){const f=ph+s*Math.PI,S=Math.sin(f),C=Math.cos(f);
   let sw=.5+1.5*C;sw=sw<0?0:sw>1?1:sw;const st=1-sw,ot=(s?3:6)*3,dz=p[2]-p[ot+2],dx=p[0]-p[ot]-(s?1:-1)*this.hs;
   const fwd=fade*P[2]*S+P[1]+st*(P[6]*lz+P[7]*wx)+sw*(P[8]*vz+P[9]*dz+lz);
   let k=Math.cos(f+P[5]);k=k>0?k:0;const kn=P[3]+fade*P[4]*k;
   const rl=(s?P[17]:P[16])+sway+st*(P[12]*lx+P[13]*wz)+sw*(P[14]*vx+P[15]*dx+lx);
   const yw=(st-sw)*P[18]*hd;
   const o=s*12,hp=cl(-fwd-kn*.5,-1.5,1.1),kk=cl(kn,.02,1.9),r2=cl(rl,-.45,.45);
   JT[o]=hp;JT[o+1]=r2;JT[o+2]=cl(yw,-.35,.35);JT[o+4]=kk;
   // boots try to stay level, plus learned toe action
   JT[o+8]=cl(-hp-kk-lz+P[20]*(sw>0?S:0)+st*(P[21]*lz+P[22]*vz),-.8,.8);JT[o+9]=cl(-r2+lx,-.3,.3)}
 }
 step(){const{p,q,v,w,R,im,Il,I,J,JT,r,lam,rA,rB,rt,ji,ci,C}=this,dt=DT;
  if((this.n=(this.n|0)+1)&1||this.t==0)this.control();
  this.t+=dt;
  for(let i=0;i<NB;i++){v[i*3+1]-=G*dt;const o=i*9;
   // I = R Il R^T
   const a=R[o],b=R[o+1],c=R[o+2],d=R[o+3],e=R[o+4],f=R[o+5],g=R[o+6],h=R[o+7],k=R[o+8];
   const A=Il[o],B=Il[o+1],D=Il[o+4],E=Il[o+8];
   const m0=a*A+b*B,m1=a*B+b*D,m2=c*E,n0=d*A+e*B,n1=d*B+e*D,n2=f*E,o0=g*A+h*B,o1=g*B+h*D,o2=k*E;
   I[o]=m0*a+m1*b+m2*c;I[o+1]=I[o+3]=m0*d+m1*e+m2*f;I[o+2]=I[o+6]=m0*g+m1*h+m2*k;I[o+4]=n0*d+n1*e+n2*f;I[o+5]=I[o+7]=n0*g+n1*h+n2*k;I[o+8]=o0*g+o1*h+o2*k}
  let n=0;const lk=this.limp;
  for(let j=0;j<NJ;j++){const c=J[j],A=c[0],B=c[1],a=A*9,b=B*9;
   const ax=R[a]*c[2]+R[a+1]*c[3],ay=R[a+3]*c[2]+R[a+4]*c[3],az=R[a+6]*c[2]+R[a+7]*c[3];
   const bx=R[b+1]*c[6]+R[b+2]*c[7],by=R[b+4]*c[6]+R[b+5]*c[7],bz=R[b+7]*c[6]+R[b+8]*c[7];
   const ex=p[B*3]+bx-p[A*3]-ax,ey=p[B*3+1]+by-p[A*3+1]-ay,ez=p[B*3+2]+bz-p[A*3+2]-az,k=.25/dt;
   this.row(n,A,B,1,0,0, 0,az,-ay, 0,bz,-by,ex*k,0);lam[n]=ji[j*6];n++;
   this.row(n,A,B,0,1,0, -az,0,ax, -bz,0,bx,ey*k,0);lam[n]=ji[j*6+1];n++;
   this.row(n,A,B,0,0,1, ay,-ax,0, by,-bx,0,ez*k,0);lam[n]=ji[j*6+2];n++;
   // orientation drive, in the parent's axes
   const t0=JT[j*4],t1=JT[j*4+1],t2=JT[j*4+2];
   const qa=A*4,qb=B*4,x1=-q[qa],y1=-q[qa+1],z1=-q[qa+2],w1=q[qa+3],x2=q[qb],y2=q[qb+1],z2=q[qb+2],w2=q[qb+3];
   const rx=w1*x2+x1*w2+y1*z2-z1*y2,ry=w1*y2-x1*z2+y1*w2+z1*x2,rz=w1*z2+x1*y2-y1*x2+z1*w2,rw=w1*w2-x1*x2-y1*y2-z1*z2;
   // target = yaw * roll * pitch
   const sx=Math.sin(t0/2),cx=Math.cos(t0/2),sz=Math.sin(t1/2),cz=Math.cos(t1/2),sy=Math.sin(t2/2),cy=Math.cos(t2/2);
   const ux=cz*sx,uy=sz*sx,uz=sz*cx,uw=cz*cx;
   const tx=-(cy*ux+sy*uz),ty=-(cy*uy+sy*uw),tz=-(cy*uz-sy*ux),tw=cy*uw-sy*uy;
   let dx=rw*tx+rx*tw+ry*tz-rz*ty,dy=rw*ty-rx*tz+ry*tw+rz*tx,dz=rw*tz+rx*ty-ry*tx+rz*tw,dw=rw*tw-rx*tx-ry*ty-rz*tz;
   const sg=dw<0?-2:2;dx*=sg;dy*=sg;dz*=sg;
   for(let m=0;m<3;m++){const ty3=j%3,D=ty3==1?(m==0?DAMP_K[3]:DAMP_K[1]):ty3==2?DAMP_K[4]:(m==0?DAMP_K[0]:m==1?DAMP_K[2]:DAMP_K[1]);
    const X=R[a+m],Y=R[a+3+m],Z=R[a+6+m],kk=D[0]*(ty3==1&&m?3:lk),cc=D[1]*lk,gm=1/(dt*(cc+dt*kk)),e=m==0?dx:m==1?dy:dz;
    this.row(n,A,B,0,0,0,-X,-Y,-Z,-X,-Y,-Z,-e*dt*kk*gm,gm);
    // sign: J = -(axis) on both so that the row reads -(wB-wA).axis
    rt[n]=1;r[n*28+27]=D[2]*dt*(ty3==1&&m?4:1);lam[n]=ji[j*6+3+m];n++}
  }
  const nj=n;this.touch[0]=this.touch[1]=0;
  for(let c=0;c<this.nc;c++){const K=C[c],B=K[0],b=B*9,x=R[b]*K[1]+R[b+1]*K[2]+R[b+2]*K[3],y=R[b+3]*K[1]+R[b+4]*K[2]+R[b+5]*K[3],z=R[b+6]*K[1]+R[b+7]*K[2]+R[b+8]*K[3];
   const d=p[B*3+1]+y;if(d>.02||n>MAXR-3){ci[c*3]=ci[c*3+1]=ci[c*3+2]=0;continue}
   if(c<12&&d<.006)this.touch[c<6?0:1]=1;
   const bias=d>0?d/dt:Math.max((d+.002<0?d+.002:0)*.15/dt,-1.2);
   this.row(n,-1,B,0,1,0,0,0,0,-z,0,x,bias,0);rt[n]=2;lam[n]=ci[c*3];n++;
   this.row(n,-1,B,1,0,0,0,0,0,0,z,-y,0,0);rt[n]=3;lam[n]=ci[c*3+1];n++;
   this.row(n,-1,B,0,0,1,0,0,0,y,-x,0,0,0);rt[n]=4;lam[n]=ci[c*3+2];r[(n-2)*28+26]=c;n++}
  // warm start
  for(let i=0;i<n;i++)this.apply(i,lam[i]*=.95);
  for(let it=0;it<ITER;it++)for(let i=0;i<n;i++){const o=i*28,A=rA[i]*3,B=rB[i]*3;
   let s=r[o]*v[B]+r[o+1]*v[B+1]+r[o+2]*v[B+2]+r[o+6]*w[B]+r[o+7]*w[B+1]+r[o+8]*w[B+2]+r[o+9];
   if(A>=0)s-=r[o]*v[A]+r[o+1]*v[A+1]+r[o+2]*v[A+2]+r[o+3]*w[A]+r[o+4]*w[A+1]+r[o+5]*w[A+2];
   const l0=lam[i];let l=l0-r[o+11]*(s+r[o+10]*l0);const T=rt[i];
   if(T==1){const m=r[o+27];l=l>m?m:l<-m?-m:l}
   else if(T==2){if(l<0)l=0}
   else if(T>2){const m=.95*lam[i-T+2];l=l>m?m:l<-m?-m:l}
   lam[i]=l;const d=l-l0;if(d)this.apply(i,d)}
  for(let j=0;j<NJ;j++)for(let m=0;m<6;m++)ji[j*6+m]=lam[j*6+m];
  for(let i=nj;i<n;i+=3){const c=r[i*28+26];ci[c*3]=lam[i];ci[c*3+1]=lam[i+1];ci[c*3+2]=lam[i+2]}
  for(let i=0;i<NB;i++){const a=i*3,b=i*4;p[a]+=v[a]*dt;p[a+1]+=v[a+1]*dt;p[a+2]+=v[a+2]*dt;
   const x=w[a]*dt/2,y=w[a+1]*dt/2,z=w[a+2]*dt/2,X=q[b],Y=q[b+1],Z=q[b+2],W=q[b+3];
   let e=X+x*W+y*Z-z*Y,f=Y+y*W+z*X-x*Z,g=Z+z*W+x*Y-y*X,h=W-x*X-y*Y-z*Z;const l=1/Math.sqrt(e*e+f*f+g*g+h*h);
   q[b]=e*l;q[b+1]=f*l;q[b+2]=g*l;q[b+3]=h*l}
  this.rot();
  if(!this.fallen&&(R[4]<.55||p[1]-this.g.com[1]<.22))this.fallen=true;
 }
 // row layout: 0-2 n, 3-5 angA (subtracted), 6-8 angB, 9 bias, 10 gamma, 11 effmass, 12-14 IA*angA, 15-17 IB*angB
 row(i,A,B,nx,ny,nz,a0,a1,a2,b0,b1,b2,bias,gm){const o=i*28,r=this.r,I=this.I,im=this.im;
  r[o]=nx;r[o+1]=ny;r[o+2]=nz;r[o+3]=a0;r[o+4]=a1;r[o+5]=a2;r[o+6]=b0;r[o+7]=b1;r[o+8]=b2;
  let k=B*9,x=I[k]*b0+I[k+1]*b1+I[k+2]*b2,y=I[k+3]*b0+I[k+4]*b1+I[k+5]*b2,z=I[k+6]*b0+I[k+7]*b1+I[k+8]*b2;
  r[o+15]=x;r[o+16]=y;r[o+17]=z;const l=nx||ny||nz?1:0;let m=l*im[B]+x*b0+y*b1+z*b2+gm;
  if(A>=0){k=A*9;x=I[k]*a0+I[k+1]*a1+I[k+2]*a2;y=I[k+3]*a0+I[k+4]*a1+I[k+5]*a2;z=I[k+6]*a0+I[k+7]*a1+I[k+8]*a2;r[o+12]=x;r[o+13]=y;r[o+14]=z;m+=l*im[A]+x*a0+y*a1+z*a2}
  r[o+9]=bias;r[o+10]=gm;r[o+11]=1/m;this.rA[i]=A;this.rB[i]=B;this.rt[i]=0}
 apply(i,l){const o=i*28,{r,v,w,im}=this,A=this.rA[i],B=this.rB[i],b=B*3,m=im[B]*l;
  v[b]+=r[o]*m;v[b+1]+=r[o+1]*m;v[b+2]+=r[o+2]*m;w[b]+=r[o+15]*l;w[b+1]+=r[o+16]*l;w[b+2]+=r[o+17]*l;
  if(A>=0){const a=A*3,k=im[A]*l;v[a]-=r[o]*k;v[a+1]-=r[o+1]*k;v[a+2]-=r[o+2]*k;w[a]-=r[o+12]*l;w[a+1]-=r[o+13]*l;w[a+2]-=r[o+14]*l}}
}
const cl=(x,a,b)=>x<a?a:x>b?b:x;

// ---- one practice run, scored ----
export const EP=7;
export class Episode{
 constructor(W){this.W=W}
 begin(x,noise){const W=this.W;W.setParams(x);W.reset(0,0,noise[0],noise[1]);this.nz=noise;this.i=0;this.shake=0;this.air=0;this.slip=0;this.lift=0;this.k=0;this.done=false}
 run(n){const W=this.W,N=EP/DT|0;
  while(n-->0){const i=this.i++;
   if(i==400){W.v[0]+=this.nz[2];W.w[0]+=this.nz[4]}if(i==800){W.v[2]+=this.nz[3];W.w[2]+=this.nz[5]}
   W.step();
   if((i&7)==0){this.k++;const w=W.w;this.shake+=w[0]*w[0]+w[2]*w[2]+.5*w[1]*w[1];this.lift+=Math.abs(W.p[10]-W.p[19]);if(!W.touch[0]&&!W.touch[1])this.air++;
    for(let s=0;s<2;s++)if(W.touch[s]){this.slip+=Math.abs(W.v[(3+3*s)*3+2])>.35?1:0}}
   if(W.fallen||i>=N){this.done=true;break}}
  return this.done}
 score(){const W=this.W,t=W.t,z=W.p[2],k=this.k;if(!(z==z))return-9;
  const T=t/EP;
  return Math.min(z,EP*1.2)+.3*Math.max(0,z-EP*1.2)+1.2*T-1.2*Math.abs(W.p[0])-1.2*Math.abs(W.R[2])*T-Math.min(2.5,.12*this.shake/k)*T-2.5*T*Math.max(0,this.air/k-.12)-1.2*T*this.slip/k+1.2*T*Math.min(1,this.lift/k/.07)-(W.fallen?1.2:0)}
}

// ---- CMA-ES: how each letter learns ----
export class Learner{
 constructor(g,seed){this.ep=new Episode(new Walker(g));this.R=rng(seed);const n=PN;this.n=n;this.m=new Float64Array(n);this.s=.9;this.C=eye(n);this.B=eye(n);this.D=new Float64Array(n).fill(1);this.pc=new Float64Array(n);this.ps=new Float64Array(n);
  this.L=16;this.mu=8;let w=[],S=0;for(let i=0;i<8;i++){w.push(Math.log(8.5)-Math.log(i+1));S+=w[i]}w=w.map(x=>x/S);this.wt=w;const me=1/w.reduce((a,b)=>a+b*b,0);this.me=me;
  this.cc=(4+me/n)/(n+4+2*me/n);this.cs=(me+2)/(n+me+5);this.c1=2/((n+1.3)**2+me);this.cm=Math.min(1-this.c1,2*(me-2+1/me)/((n+2)**2+me));this.ds=1+this.cs+2*Math.max(0,Math.sqrt((me-1)/(n+1))-1);this.cn=Math.sqrt(n)*(1-1/(4*n)+1/(21*n*n));
  this.gen=0;this.tries=0;this.best=null;this.bs=-9;this.first=null;this.fresh()}
 gs(){const r=this.R;return Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(6.283185307*r())}
 fresh(){const{n,B,D}=this;this.X=[];this.Y=[];for(let k=0;k<this.L;k++){const z=Array.from({length:n},()=>this.gs()),y=new Float64Array(n),x=new Float64Array(n);for(let i=0;i<n;i++){let a=0;for(let j=0;j<n;j++)a+=B[i*n+j]*D[j]*z[j];y[i]=a;x[i]=this.m[i]+this.s*a}this.X.push(x);this.Y.push(y)}
  if(this.guest){this.X[0]=this.guest;const y=new Float64Array(n);let l=0;for(let i=0;i<n;i++){y[i]=(this.guest[i]-this.m[i])/this.s;l+=y[i]*y[i]}l=Math.min(1,2*Math.sqrt(n)/Math.sqrt(l+1e-9));for(let i=0;i<n;i++)y[i]*=l;this.Y[0]=y;this.guest=null}
  if(!this.first)this.first=this.X.slice();this.k=0;this.F=[];const g=this.gen<4?.3:this.gen<15?1:1.5,q=()=>g*(2*this.R()-1);this.nz=[q()*.5,q()*.3,q()*.25,q()*.25,q()*.7,q()*.4];this.ep.begin(this.X[0],this.nz)}
 // returns true when a generation finished
 work(steps){if(!this.ep.run(steps))return false;this.F.push(this.ep.score());this.tries++;this.k++;
  if(this.k<this.L){this.ep.begin(this.X[this.k],this.nz);return false}
  this.update();return true}
 update(){const{n,X,Y,F,mu,wt,B,D,C,pc,ps}=this,o=F.map((_,i)=>i).sort((a,b)=>F[b]-F[a]);
  this.top=X[o[0]];this.topS=F[o[0]];
  const y=new Float64Array(n);for(let k=0;k<mu;k++)for(let i=0;i<n;i++)y[i]+=wt[k]*Y[o[k]][i];
  for(let i=0;i<n;i++)this.m[i]+=this.s*y[i];
  const z=new Float64Array(n);for(let j=0;j<n;j++){let a=0;for(let i=0;i<n;i++)a+=B[i*n+j]*y[i];z[j]=a/D[j]}
  let l=0;const c=Math.sqrt(this.cs*(2-this.cs)*this.me);for(let i=0;i<n;i++){let a=0;for(let j=0;j<n;j++)a+=B[i*n+j]*z[j];ps[i]=(1-this.cs)*ps[i]+c*a;l+=ps[i]*ps[i]}l=Math.sqrt(l);
  const h=l/Math.sqrt(1-(1-this.cs)**(2*(this.gen+1)))/this.cn<1.4+2/(n+1)?1:0,e=h*Math.sqrt(this.cc*(2-this.cc)*this.me);for(let i=0;i<n;i++)pc[i]=(1-this.cc)*pc[i]+e*y[i];
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let a=0;for(let k=0;k<mu;k++)a+=wt[k]*Y[o[k]][i]*Y[o[k]][j];C[i*n+j]=C[j*n+i]=(1-this.c1-this.cm)*C[i*n+j]+this.c1*(pc[i]*pc[j]+(1-h)*this.cc*(2-this.cc)*C[i*n+j])+this.cm*a}
  this.s*=Math.exp(this.cs/this.ds*(l/this.cn-1));this.s=Math.min(1.2,Math.max(.03,this.s));
  this.gen++;if(this.gen%3==0)eig(C,n,this.B,this.D);this.fresh()}
}
function eye(n){const a=new Float64Array(n*n);for(let i=0;i<n;i++)a[i*n+i]=1;return a}
function eig(C,n,V,D){const A=C.slice();V.fill(0);for(let i=0;i<n;i++)V[i*n+i]=1;
 for(let s=0;s<12;s++){let off=0;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){const a=A[p*n+q];off+=a*a;if(Math.abs(a)<1e-12)continue;const th=(A[q*n+q]-A[p*n+p])/(2*a),t=(th<0?-1:1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),u=t*c;
  for(let k=0;k<n;k++){const x=A[k*n+p],y=A[k*n+q];A[k*n+p]=c*x-u*y;A[k*n+q]=u*x+c*y}
  for(let k=0;k<n;k++){const x=A[p*n+k],y=A[q*n+k];A[p*n+k]=c*x-u*y;A[q*n+k]=u*x+c*y}
  for(let k=0;k<n;k++){const x=V[k*n+p],y=V[k*n+q];V[k*n+p]=c*x-u*y;V[k*n+q]=u*x+c*y}}
  if(off<1e-14)break}
 for(let i=0;i<n;i++)D[i]=Math.sqrt(Math.max(1e-8,A[i*n+i]))}
