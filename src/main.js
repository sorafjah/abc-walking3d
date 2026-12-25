import{Scene,PerspectiveCamera,WebGLRenderer,Color,Fog,HemisphereLight,DirectionalLight,Mesh,InstancedMesh,MeshStandardMaterial,MeshBasicMaterial,PlaneGeometry,BoxGeometry,CylinderGeometry,CapsuleGeometry,SphereGeometry,CircleGeometry,Shape,Path,ExtrudeGeometry,CanvasTexture,RepeatWrapping,SRGBColorSpace,PCFShadowMap,ACESFilmicToneMapping,BackSide,Matrix4,Vector3,Quaternion,DynamicDrawUsage}from'three';
import{OrbitControls}from'three/examples/jsm/controls/OrbitControls.js';
import{Walker,Learner,PN,decode,DT,TH,SH,AH,DEPTH,rng}from'./core.js';
import G from './glyphs.json';
import REC from './rec.json';
import WORKER from 'worker:src';

const $=s=>document.querySelector(s),ABC=Object.keys(G),N=26,LANE=1.72,GOAL=14,CAP=56,POP=16;
const laneX=i=>(i-(N-1)/2)*LANE;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t;

/* ---------- learning in the background ---------- */
// If this device cannot practise fast enough, a practice record made beforehand with the same program takes over.
let rec=false,hist,workers=[],seed;
function school(){
 for(const w of workers)w.terminate();workers=[];
 seed=(Math.random()*1e9)|0;
 hist=ABC.map((c,i)=>{const L=new Learner(G[c],seed+i*7919);return[{gen:0,m:L.first[1+(i*5+3)%14]}]}); // generation 0 = an untrained attempt
 const best=ABC.map(()=>({s:-9}));
 const got=d=>{const i=ABC.indexOf(d.c);hist[i].push({gen:d.gen,m:d.m});best[i]=d;
  const rank=best.filter(b=>b.s>d.s).length;if(d.gen%3==0||(d.gen>8&&rank>17)){const o=best.filter(b=>b.top).sort((a,b)=>b.s-a.s)[Math.random()*5|0];if(o&&o.s>d.s+.3)return o.top}return null};
 const alone=()=>{quit();rec=true};
 try{
  const n=clamp((navigator.hardwareConcurrency||4)-1,1,6),url=URL.createObjectURL(new Blob([WORKER],{type:'text/javascript'}));let alive=0;
  for(let k=0;k<n;k++){const w=new Worker(url),g={};ABC.forEach((c,i)=>{if(i%n==k)g[c]=G[c]});
   w.onerror=alone;w.onmessage=e=>{if(e.data.hi){alive++;return}const t=got(e.data);if(t)w.postMessage({guest:t,c:e.data.c})};
   w.postMessage({G:g,seed:seed+k*104729,cap:CAP});workers.push(w)}
  const mine=workers;setTimeout(()=>{if(!alive&&workers==mine)alone()},4000);
 }catch(e){alone()}
}
const genNow=()=>Math.min(...hist.map(h=>h[h.length-1].gen));
const lesson=(i,g)=>{if(rec&&REC[g])return REC[g][i];const h=hist[i];let r=h[0];for(const x of h)if(x.gen<=g)r=x;return r.m};

/* ---------- scene ---------- */
const canvas=$('canvas'),ren=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
ren.setPixelRatio(Math.min(devicePixelRatio||1,2));ren.shadowMap.enabled=true;ren.shadowMap.type=PCFShadowMap;ren.toneMapping=ACESFilmicToneMapping;ren.toneMappingExposure=1.12;
const scene=new Scene();scene.background=new Color(0xbcd3d6);scene.fog=new Fog(0xbcd3d6,38,95);
const cam=new PerspectiveCamera(42,1,.1,160);
const ctl=new OrbitControls(cam,canvas);ctl.enableDamping=true;ctl.dampingFactor=.09;ctl.maxPolarAngle=1.5;ctl.minDistance=2.5;ctl.maxDistance=42;ctl.enablePan=false;
scene.add(new HemisphereLight(0xe9f4ff,0xc79a63,1.55));
const sun=new DirectionalLight(0xfff0d6,3.1);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
Object.assign(sun.shadow.camera,{left:-19,right:19,top:15,bottom:-15,near:1,far:60});scene.add(sun,sun.target);
const mat=(c,r=.55,o={})=>new MeshStandardMaterial({color:c,roughness:r,...o});
const tex=(w,h,f,rx,ry)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.anisotropy=8;if(rx){t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(rx,ry)}return t};
const RW=54,Z0=-5,Z1=21,RD=Z1-Z0,RH=9,ZC=(Z0+Z1)/2;
{ // floor boards run the way the letters walk
 const r=rng(5),wood=tex(1024,1024,(g,w,h)=>{const n=12,bw=w/n;for(let i=0;i<n;i++){let y=-r()*h;while(y<h){const L=h*(.45+r()*.4),l=60+r()*9,s=46+r()*10;g.fillStyle=`hsl(${31+r()*5},${s}%,${l}%)`;g.fillRect(i*bw,y,bw,L);
   for(let k=0;k<26;k++){g.fillStyle=`hsla(26,45%,38%,${.03+r()*.06})`;g.fillRect(i*bw+r()*bw,y,1+r()*2,L)}g.fillStyle='rgba(70,38,14,.5)';g.fillRect(i*bw,y+L-1.5,bw,2);y+=L}g.fillStyle='rgba(70,38,14,.42)';g.fillRect(i*bw,0,1.6,h)}},RW/4,RD/4);
 const f=new Mesh(new PlaneGeometry(RW,RD),mat(0xffffff,.42,{map:wood}));f.rotation.x=-Math.PI/2;f.position.set(0,0,ZC);f.receiveShadow=true;scene.add(f);
 const paint=(w,d,x,z,c,o=.9,map)=>{const m=new Mesh(new PlaneGeometry(w,d),new MeshStandardMaterial({color:c,map:map||null,transparent:true,opacity:o,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.rotation.x=-Math.PI/2;m.position.set(x,.004,z);m.receiveShadow=true;scene.add(m);return m};
 const LW=N*LANE;
 for(let i=0;i<=N;i++)paint(.045,GOAL+1.1,laneX(i)-LANE/2,GOAL/2-.1,0xffffff,.5);
 paint(LW,.12,0,.42,0xffffff,.95);
 for(let z=2;z<GOAL;z+=2)for(let k=-2;k<=2;k++){if(!k||1)paint(1.5,.75,k*LANE*5+LANE/2*0+ (k*0),z+.42,0xffffff,.6,tex(256,128,(g)=>{g.fillStyle='#fff';g.font='700 104px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(z+'m',128,68)}))}
 paint(LW,.9,0,GOAL+.45,0xffffff,1,tex(64,64,g=>{g.fillStyle='#fbfaf5';g.fillRect(0,0,64,64);g.fillStyle='#22252b';g.fillRect(0,0,32,32);g.fillRect(32,32,32,32)},LW/.9,1));
 // walls are only drawn from the inside, so the camera may go outside the room
 const wall=(c)=>mat(c,.9,{side:BackSide}),none=new MeshBasicMaterial({visible:false});
 const up=wall(0xf2faf5),lo=wall(0x2f7f78),tr=wall(0xf6f3ea);
 const box=(h,y,m,s=0)=>{const b=new Mesh(new BoxGeometry(RW-s,h,RD-s),[m,m,none,none,m,m]);b.position.set(0,y,ZC);b.receiveShadow=true;scene.add(b)};
 box(RH-1.7,1.7+(RH-1.7)/2,up);box(1.7,.85,lo,.02);box(.14,1.7,tr,.08);box(.22,.11,tr,.08);
 // windows, both long walls
 const pane=tex(256,256,(g,w,h)=>{const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,'#a9d6f2');a.addColorStop(.75,'#eaf6fa');a.addColorStop(1,'#cfe6c4');g.fillStyle=a;g.fillRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.85)';for(const[x,y,r]of[[70,90,26],[100,80,34],[135,92,26],[200,150,18],[220,146,22]]){g.beginPath();g.arc(x,y,r,0,7);g.fill()}});
 const pm=new MeshBasicMaterial({map:pane,toneMapped:false}),fm=mat(0xf6f3ea,.6);
 for(const s of[0,1])for(let k=-3;k<=3;k++){const x=k*7.2,z=s?Z1-.05:Z0+.05,ry=s?Math.PI:0;
  const p=new Mesh(new PlaneGeometry(4.4,3.6),pm);p.position.set(x,4.9,z);p.rotation.y=ry;scene.add(p);
  // frames are flat planes too: they vanish from outside just like the wall
  for(const[w,h,dx,dy]of[[4.7,.16,0,1.85],[4.9,.22,0,-1.88],[.16,3.8,-2.25,0],[.16,3.8,2.25,0],[.1,3.6,0,0],[4.4,.1,0,.3]]){const b=new Mesh(new PlaneGeometry(w,h),fm);b.position.set(x+dx,4.9+dy,z+(s?-.04:.04));b.rotation.y=ry;scene.add(b)}}
}
/* ---------- letters ---------- */
const PAINT=[0xe2412b,0x1f58c9,0xf4ac00,0x2a9a58,0xf27ba5,0xf6f2e8,0x7a4fc4,0x18a7b5];
const colorOf=i=>PAINT[(i*3+(i/8|0))%8],css=i=>'#'+colorOf(i).toString(16).padStart(6,'0');
const letterMesh=ABC.map((c,i)=>{const g=G[c],V=0.03;
 // outer contours and holes: a contour inside another one is a hole
 const area=p=>{let a=0;for(let k=0;k<p.length;k++){const q=p[(k+1)%p.length];a+=p[k][0]*q[1]-q[0]*p[k][1]}return a};
 const cs=[...g.c].sort((a,b)=>Math.abs(area(b))-Math.abs(area(a))),sg=Math.sign(area(cs[0])),shapes=[],mk=(T,p)=>{const s=new T();p.forEach((q,k)=>k?s.lineTo(q[0],q[1]):s.moveTo(q[0],q[1]));s.closePath();return s};
 for(const p of cs)if(Math.sign(area(p))==sg)shapes.push(mk(Shape,p));for(const p of cs)if(Math.sign(area(p))!=sg)shapes[0].holes.push(mk(Path,p));
 const geo=new ExtrudeGeometry(shapes,{depth:DEPTH-2*V,bevelEnabled:true,bevelThickness:V,bevelSize:V*.8,bevelOffset:-V*.8,bevelSegments:3,curveSegments:1});
 geo.translate(-g.com[0],-g.com[1],-DEPTH/2+V);
 const m=new Mesh(geo,mat(colorOf(i),.38));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m);return m});
const inst=(geo,m,n)=>{const x=new InstancedMesh(geo,m,n);x.instanceMatrix.setUsage(DynamicDrawUsage);x.castShadow=x.receiveShadow=true;x.frustumCulled=false;scene.add(x);return x};
const legM=mat(0x2b2d36,.6);
const thigh=inst(new CapsuleGeometry(.075,TH,6,14),legM,52),shin=inst(new CapsuleGeometry(.062,SH,6,14),legM,52),ball=inst(new SphereGeometry(.1,18,14),legM,52),hipbar=inst(new CylinderGeometry(.07,.07,1,14).rotateZ(Math.PI/2),legM,26);
const boot=(()=>{const s=new Shape(),b=-AH/2+.03;s.moveTo(-.135,b);s.lineTo(.13,b);s.bezierCurveTo(.185,b,.19,b+.075,.13,b+.085);s.bezierCurveTo(.06,b+.1,.045,b+.13,.035,b+.165);s.lineTo(-.115,b+.165);s.bezierCurveTo(-.14,b+.1,-.15,b+.06,-.135,b);
 const g=new ExtrudeGeometry(s,{depth:.11,bevelEnabled:true,bevelThickness:.028,bevelSize:.02,bevelOffset:-.02,bevelSegments:3,curveSegments:6});g.translate(0,0,-.055);g.rotateY(-Math.PI/2);return g})();
const sole=(()=>{const s=new Shape();s.moveTo(-.12,-.088);s.lineTo(.1,-.088);s.absarc(.1,0,.088,-Math.PI/2,Math.PI/2);s.lineTo(-.06,.088);s.absarc(-.06,0,.088,Math.PI/2,Math.PI*1.5);const g=new ExtrudeGeometry(s,{depth:.034,bevelEnabled:false,curveSegments:8});g.rotateX(-Math.PI/2);g.rotateY(-Math.PI/2);g.translate(0,-AH/2,0);return g})();
const boots=inst(boot,mat(0xffffff,.5),52),soles=inst(sole,mat(0x6b3a22,.8),52);
{const c=new Color();for(let i=0;i<N;i++)for(let s=0;s<2;s++)boots.setColorAt(i*2+s,c.set(PAINT[((i*3+(i/8|0))%8+5)%8]))}
// stickers left where each attempt ended
const marks=new InstancedMesh(new CircleGeometry(.13,20).rotateX(-Math.PI/2),new MeshStandardMaterial({roughness:.5,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),N*12);marks.count=0;marks.receiveShadow=true;marks.frustumCulled=false;scene.add(marks);
const confN=240,conf=new InstancedMesh(new PlaneGeometry(.12,.17),new MeshStandardMaterial({side:2,roughness:.6}),confN);conf.visible=false;conf.frustumCulled=false;scene.add(conf);
const cf=Array.from({length:confN},(_,i)=>{conf.setColorAt(i,new Color(PAINT[i%8]));return{p:new Vector3(),v:new Vector3(),r:Math.random()*6,s:2+Math.random()*5}});

/* ---------- runners ---------- */
const run=ABC.map((c,i)=>({i,c,W:new Walker(G[c]),st:'idle',t:0,rec:0,place:0,time:0}));
const calm=new Float64Array(PN);
function place(r,m,race){r.W.setParams(m);r.W.reset(laneX(r.i),0,(Math.random()-.5)*.2,(Math.random()-.5)*.1);r.st='wait';r.t=0;r.rec=0;r.place=0;r.race=race;r.falls=0}
function hold(r){ // stand perfectly still on the start line
 r.st='wait'}
const M=new Matrix4(),Q=new Quaternion(),V3=new Vector3(),S1=new Vector3(1,1,1),S2=new Vector3(),Q2=new Quaternion();
function stepRunner(r,dt){const W=r.W;if(r.st=='wait'||r.st=='idle')return;r.t+=dt;
 if(r.st=='rise'){const k=clamp(r.t/.6,0,1),e=k*k*(3-2*k),A=r.from,B=r.to;for(let b=0;b<7;b++){for(let a=0;a<3;a++)W.p[b*3+a]=mix(A.p[b*3+a],B.p[b*3+a],e);W.p[b*3+1]+=Math.sin(Math.PI*k)*.22;
   Q.fromArray(A.q,b*4).slerp(Q2.fromArray(B.q,b*4),e).toArray(W.q,b*4)}if(k>=1){W.reset(r.W.x0,r.z);r.st=r.place?'done':'run';r.t=r.place?1:0}W.rot();return}
 W.step();const z=W.p[2];
 if(!(z==z&&Math.abs(z)<60)){W.reset(laneX(r.i),0);return}
 if(r.st=='run'){
  if(W.fallen){r.st='down';r.t=0;r.falls++;r.rec=clamp(z,0,GOAL)}
  else{r.rec=clamp(z,0,GOAL);if(z+.2>=GOAL){r.st='done';r.t=0;r.time=clock;r.rec=GOAL;r.place=++finishers}}}
 else if(r.st=='done'){ // past the line: slow down and stand, with a steadying hand
  if(!r.pz){r.pz=Float64Array.from(W.P);r.cp=decode(calm,new Float64Array(PN));r.cp[2]=0;r.cp[4]=0;r.cp[10]=0}
  if(W.fallen&&r.t>.7){getUp(r,z);return}
  const k=clamp(r.t/.7,0,1),R=W.R,w=W.w,party=phase=='win'&&r==champ;for(let a=0;a<PN;a++)W.P[a]=mix(r.pz[a],r.cp[a],k);if(party){W.P[4]=1.25;W.P[0]=1.9}
  w[0]+=(-R[7]*95-w[0]*12)*dt*k;w[2]+=(R[1]*95-w[2]*12)*dt*k;w[1]+=(-R[2]*30-w[1]*7)*dt*k;const q=1-2.6*dt*k;for(let b=0;b<7;b++){W.v[b*3]*=q;W.v[b*3+2]*=q}
  if(k<1||party)return;}
 else if(r.st=='down'){W.limp=Math.max(.1,1-r.t*1.1);
  if(r.race&&r.t>.9&&(phase=='race'||phase=='win'))getUp(r,z)}
}
function getUp(r,z){const W=r.W,A={p:W.p.slice(),q:W.q.slice()};r.z=clamp(z-.1,0,r.place?GOAL+4:GOAL-.3);W.x0=laneX(r.i);W.reset(W.x0,r.z);r.to={p:W.p.slice(),q:W.q.slice()};r.from=A;W.p.set(A.p);W.q.set(A.q);r.st='rise';r.t=0}
function bump(){ // neighbours can shoulder each other
 for(let i=0;i<N-1;i++){const a=run[i].W,b=run[i+1].W;if(a.p[1]<.75||b.p[1]<.75)continue;if(Math.abs(a.p[2]-b.p[2])>DEPTH)continue;const gap=b.p[0]-a.p[0]-(a.g.w+b.g.w)/2;if(gap<0){const j=clamp(-gap*3,0,.25);a.v[0]-=j*.2;b.v[0]+=j*.2}}}
function drawRunners(){for(const r of run){const{W,i}=r,m=letterMesh[i],h=G[r.c].hip;
  m.position.fromArray(W.p,0);m.quaternion.fromArray(W.q,0);
  const L=b=>M.compose(V3.fromArray(W.p,b*3),Q.fromArray(W.q,b*4),S1);
  const hx=s=>{const c=G[r.c].com;return V3.set(h[s][0]-c[0],h[s][1]+.05-c[1],0).applyQuaternion(m.quaternion).add(m.position)};
  for(let s=0;s<2;s++){const k=i*2+s;thigh.setMatrixAt(k,L(1+3*s));shin.setMatrixAt(k,L(2+3*s));M.compose(V3.fromArray(W.p,(3+3*s)*3),Q.fromArray(W.q,(3+3*s)*4),S1);boots.setMatrixAt(k,M);soles.setMatrixAt(k,M);
   hx(s);ball.setMatrixAt(k,M.compose(V3,m.quaternion,S1))}
  const p0=hx(0).clone(),p1=hx(1).clone();S2.set(p0.distanceTo(p1),1,1);hipbar.setMatrixAt(i,M.compose(p0.add(p1).multiplyScalar(.5),m.quaternion,S2))}
 for(const x of[thigh,shin,boots,soles,ball,hipbar])x.instanceMatrix.needsUpdate=true}

/* ---------- the show ---------- */
let phase='title',pt=0,clock=0,finishers=0,round=0,avgs=[],acc=0,shownGen=0;
const PLAN=[0,5,13,26,42];
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function go(p){phase=p;pt=0}
function begin(){rec=false;shownGen=0;school();avgs=[];round=0;marks.count=0;conf.visible=false;$('#title').classList.add('off');$('#again').classList.add('off');$('#rank').innerHTML='';$('#hud').classList.remove('off');$('#bars').classList.remove('off');auto=true;$('#cam').classList.add('off');newRound()}
const quit=()=>{for(const w of workers)w.terminate();workers=[]};
const wantNext=()=>PLAN[Math.min(round,PLAN.length-1)]+Math.max(0,round-PLAN.length+1)*8;
const ready=()=>rec||genNow()>=Math.min(wantNext(),shownGen+5);
const note=()=>shownGen?`ひと文字 ${shownGen*POP}回 ${rec?'れんしゅう（記録）':'れんしゅうした'}`:'まだ れんしゅう していない';
function newRound(){const want=wantNext();if(round&&!ready()){rec=true;quit()}shownGen=rec?want:Math.min(want,genNow());finishers=0;clock=0;
 run.forEach(r=>{r.pz=null;place(r,lesson(r.i,shownGen),false)});round++;
 $('#h1').textContent=`${round}回目の挑戦`;$('#h2').textContent=note();go('ready')}
function newRace(){clock=0;finishers=0;shownGen=rec?CAP:genNow();run.forEach(r=>{r.pz=null;place(r,lesson(r.i,CAP),true)});marks.count=0;$('#h1').textContent='全員でレース';$('#h2').textContent=note();$('#bars').classList.add('off');go('grid');order='';}
const say=t=>{const e=$('#big');if(e.textContent!=t){e.textContent=t;e.classList.remove('pop');void e.offsetWidth;if(t)e.classList.add('pop')}};
let order='';
function board(final){const s=[...run].sort((a,b)=>a.place&&b.place?a.place-b.place:a.place?-1:b.place?1:b.rec-a.rec),n=final?26:5,k=s.slice(0,n).map(r=>r.c).join('')+final;
 if(k==order)return;order=k;$('#rank').className=final?'final':'';$('#rank').innerHTML=s.slice(0,n).map((r,j)=>`<li><i>${j+1}</i><b style="background:${css(r.i)};color:${[0xf4ac00,0xf6f2e8,0xf27ba5].includes(colorOf(r.i))?'#23262d':'#fff'}">${r.c}</b></li>`).join('')}
function endRound(){const a=mean(run.map(r=>r.rec));avgs.push(a);const c=new Color();for(const r of run){if(marks.count>=N*12)break;const k=marks.count++;marks.setMatrixAt(k,M.makeTranslation(laneX(r.i),.005,r.rec));marks.setColorAt(k,c.set(colorOf(r.i)))}
 marks.instanceMatrix.needsUpdate=true;if(marks.instanceColor)marks.instanceColor.needsUpdate=true;
 $('#list').innerHTML=avgs.map((v,i)=>`<li><i>${i+1}回目</i><s><u style="width:${Math.max(2,v/GOAL*100)}%"></u></s><b>${v.toFixed(1)}m</b></li>`).join('');go('after')}
function tick(dt){pt+=dt;
 if(phase=='ready'){if(pt>.9){run.forEach(r=>r.st='run');go('walk')}}
 else if(phase=='grid'){const n=3-Math.floor((pt-2)/.8);say(pt<2?'':n>0?n+'':'スタート！');if(pt>2+.8*3){run.forEach(r=>r.st='run');go('race')}}
 if(phase=='walk'||phase=='after'||phase=='race'||phase=='win'){acc=Math.min(acc+dt,.06);while(acc>=DT){acc-=DT;if(phase!='after')clock+=DT;for(const r of run)stepRunner(r,DT);bump()}}
 if(phase=='walk'){const act=run.filter(r=>r.st=='run').length;if((act<=1&&pt>2.6)||pt>(round<3?8:12.5))endRound()}
 else if(phase=='after'){if(pt>1.7){const end=round>=PLAN.length&&(rec||genNow()>=CAP-6);if(end)newRace();else if(round>=8){rec=true;quit();newRace()}else if(ready()||pt>6.5)newRound();else $('#h2').textContent='れんしゅう中…'}}
 else if(phase=='race'){if(pt>.9){say('');board(false)}if(finishers>=N||(pt>26)||(finishers>=20&&pt>20)){win()}}
 else if(phase=='win')board(true);
 if(conf.visible)for(let i=0;i<confN;i++){const c=cf[i];c.v.y=Math.max(c.v.y-5*dt,-1.1);c.v.x*=1-dt;c.v.z*=1-dt;if(c.p.y>.02)c.p.addScaledVector(c.v,dt);c.r+=c.p.y>.02?c.s*dt:0;Q.setFromAxisAngle(V3.set(.6,.3,.74),c.r);if(c.p.y<=.02)Q.setFromAxisAngle(V3.set(1,0,0),-Math.PI/2);conf.setMatrixAt(i,M.compose(c.p,Q,S1))}
 if(conf.visible)conf.instanceMatrix.needsUpdate=true;
}
let champ=null;
function win(){champ=[...run].sort((a,b)=>(a.place||99)-(b.place||99)||b.rec-a.rec)[0];order='';quit();
 $('#h1').textContent=`${champ.c} の優勝！`;$('#h2').textContent=champ.time?`${GOAL}mを ${champ.time.toFixed(1)}秒`:'';say('');
 for(const c of cf){c.p.set(champ.W.p[0]+(Math.random()-.5)*5,2.5+Math.random()*3.5,champ.W.p[2]+(Math.random()-.5)*4);c.v.set(Math.random()-.5,Math.random()*2,Math.random()-.5)}conf.visible=true;$('#again').classList.remove('off');go('win')}

/* ---------- camera ---------- */
let auto=true;const tgt=new Vector3(),eye=new Vector3(),ct=new Vector3(-3,.9,0),ce=new Vector3(6,4,13);let focus=null,lastZ=0,fx=0;
function director(dt,snap){const tall=clamp(1.25/cam.aspect,.8,1.5);let zs=run.filter(r=>r.st!='down'||phase=='after').map(r=>r.W.p[2]);const z=clamp(zs.length?mean(zs):0,0,GOAL);
 const half=laneX(N-1);let speed=1.6;
 if(phase=='title'){const a=performance.now()/1000*.1;tgt.set(Math.sin(a)*9,.8,0);eye.set(tgt.x+4.5,2.6,8*Math.sqrt(tall))}
 else if(phase=='ready'||phase=='walk'||phase=='after'){ // sweep along the line, alternating direction
  const T=(phase=='ready'?pt:phase=='walk'?.9+pt:99)/(round<3?6.5:11.5),k=clamp(T,0,1),d=round%2?1:-1;let x=mix(-half*.72,half*.72,k)*d;if(phase=='after')x=fx;fx=x;
  tgt.set(x,.75,z+.3);eye.set(x+d*(5.6-1.6*tall),2.9+tall*.5,z+4+5.4*tall)}
 else if(phase=='grid'){const k=clamp(pt/3.6,0,1),e=k*k*(3-2*k);tgt.set(mix(-half*.8,0,e),.9,0);eye.set(tgt.x+mix(3,0,e),mix(1.5,5.5,e),mix(5.5,11+5*tall,e));speed=3;fx=0}
 else if(phase=='race'){const s=[...run].sort((a,b)=>b.rec-a.rec),lead=mean(s.slice(0,3).map(r=>r.rec)),top=s.find(r=>r.place==1)||s[0];if(pt<2)focus=null;else if(!focus||(top!=focus&&(top.place==1||top.rec>focus.rec+.35)))focus=top;const x=focus?focus.W.p[0]:0;fx=mix(fx,x,1-Math.exp(-dt*1.1));const e=clamp(pt/5,0,1);
  tgt.set(fx,.8,lead-1.2);eye.set(fx+4.5,mix(5.5,3.6,e),Math.min(lead+mix(11+5*tall,5+5*tall,e),Z1+4));speed=1.8}
 else if(phase=='win'){const a=.35+Math.sin(pt*.25)*.5,R=4.2+1.6*tall;tgt.set(champ.W.p[0],.25,champ.W.p[2]);eye.set(tgt.x+Math.sin(a)*R,1.9,tgt.z+Math.cos(a)*R);speed=1.7}
 if(auto){const k=snap?1:1-Math.exp(-dt*speed);ct.lerp(tgt,k);ce.lerp(eye,k);ctl.target.copy(ct);cam.position.copy(ce)}
 else{const dz=z-lastZ;if(Math.abs(dz)<.3){ctl.target.z+=dz;cam.position.z+=dz}}
 lastZ=z;ctl.update();if(auto){cam.position.copy(ce);cam.lookAt(ct)}
 sun.target.position.set(ctl.target.x,0,ctl.target.z);sun.position.set(ctl.target.x-11,19,ctl.target.z+10)}
ctl.addEventListener('start',()=>{if(phase!='title'){auto=false;$('#cam').classList.remove('off')}});
$('#cam').onclick=()=>{auto=true;ct.copy(ctl.target);ce.copy(cam.position);$('#cam').classList.add('off')};
$('#play').onclick=begin;$('#again').onclick=begin;
function size(){const w=innerWidth,h=innerHeight;ren.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?50:42;cam.updateProjectionMatrix()}
addEventListener('resize',size);size();
run.forEach(r=>{r.W.setParams(calm);r.W.reset(laneX(r.i),0)});director(0,true);
let last=0;function frame(t){const dt=Math.min((t-last)/1000||0,.05);last=t;tick(dt);drawRunners();director(dt);ren.render(scene,cam);if(!window.__stop)requestAnimationFrame(frame)}
requestAnimationFrame(frame);
window.__app={run,get phase(){return phase},get round(){return round},avgs:()=>avgs,gen:()=>genNow(),rec:()=>rec,workers:()=>workers.length,
 adv(s){for(let k=0;k<s*60;k++){tick(1/60);director(1/60)}},shot(c){drawRunners();director(0);if(c){cam.position.set(c[0],c[1],c[2]);cam.lookAt(c[3],c[4],c[5])}ren.render(scene,cam);return canvas.toDataURL('image/jpeg',.85)}};
