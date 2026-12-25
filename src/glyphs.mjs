import opentype from 'opentype.js';import fs from 'fs';
const buf=fs.readFileSync('node_modules/@fontsource/fredoka/files/fredoka-latin-700-normal.woff');
const f=opentype.parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
const H=1.1,D=.34,out={};
const capH=f.charToGlyph('H').getBoundingBox().y2;const S=H/capH;
const r=x=>Math.round(x*1000)/1000;
const area=c=>{let a=0;for(let i=0;i<c.length;i++){const p=c[i],q=c[(i+1)%c.length];a+=p[0]*q[1]-q[0]*p[1]}return a/2};
const inside=(cs,x,y)=>{let k=false;for(const c of cs)for(let i=0,j=c.length-1;i<c.length;j=i++){const a=c[i],b=c[j];if((a[1]>y)!=(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])k=!k}return k};
for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
 const cs=[];let c,px,py;
 for(const k of f.charToGlyph(ch).path.commands){
  if(k.type=='M'){c=[[k.x,k.y]];cs.push(c)}
  else if(k.type=='L')c.push([k.x,k.y]);
  else if(k.type=='Q')for(let i=1;i<=5;i++){const t=i/5,u=1-t;c.push([u*u*px+2*u*t*k.x1+t*t*k.x,u*u*py+2*u*t*k.y1+t*t*k.y])}
  else if(k.type=='C')for(let i=1;i<=6;i++){const t=i/6,u=1-t;c.push([u*u*u*px+3*u*u*t*k.x1+3*u*t*t*k.x2+t*t*t*k.x,u*u*u*py+3*u*u*t*k.y1+3*u*t*t*k.y2+t*t*t*k.y])}
  if(k.type!='Z'){px=k.x;py=k.y}}
 let P=cs.map(c=>c.map(p=>[p[0]*S,p[1]*S]).filter((p,i,a)=>{const q=a[(i+1)%a.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>.004})).filter(c=>c.length>2);
 const all=()=>P.flat();const x0=Math.min(...all().map(p=>p[0])),x1=Math.max(...all().map(p=>p[0])),y0=Math.min(...all().map(p=>p[1]));
 P=P.map(c=>c.map(p=>[p[0]-(x0+x1)/2,p[1]-y0]));
 const W=x1-x0,h=Math.max(...all().map(p=>p[1]));
 // mass by grid
 const n=120;let m=0,mx=0,my=0,xx=0,yy=0,xy=0;const g=[];
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=-W/2+W*(i+.5)/n,y=h*(j+.5)/n;if(inside(P,x,y)){m++;mx+=x;my+=y;g.push([x,y])}}
 mx/=m;my/=m;for(const[x,y]of g){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my)}xx/=m;yy/=m;xy/=m;
 // hips: extent of ink near bottom
 let lo=9,hi=-9;for(const[x,y]of g)if(y<.13*h){lo=Math.min(lo,x);hi=Math.max(hi,x)}
 let l=lo+.13,q=hi-.13;{const c=(l+q)/2,d=(mx-c)*(q-l<.34?.85:.5);l+=d;q+=d;if(q-l<.34){l=c+d-.17;q=c+d+.17}}
 if(q-l>.6){const c=(l+q)/2*.6+mx*.4;const w=.3;l=c-w;q=c+w} // keep hips a sane width, near the centre of mass
 // hip height: lowest ink at that x
 const hy=x=>{return .005};
 // support points for falling: extreme points in 10 directions
 const sp=[];for(let k=0;k<10;k++){const a=k/10*6.2832,b=all().reduce((s,p)=>p[0]*Math.cos(a)+p[1]*Math.sin(a)>s[0]*Math.cos(a)+s[1]*Math.sin(a)?p:s);if(!sp.some(p=>Math.hypot(p[0]-b[0],p[1]-b[1])<.1))sp.push(b)}
 out[ch]={c:P.map(c=>c.map(p=>p.map(r))),w:r(W),h:r(h),a:r(m/n/n*W*h),com:[r(mx),r(my)],I:[xx,yy,xy].map(v=>+v.toFixed(5)),hip:[[r(l),r(hy(l))],[r(q),r(hy(q))]],sp:sp.map(p=>p.map(r))};
 console.log(ch,'w',r(W),'area',out[ch].a,'com',out[ch].com,'hip',JSON.stringify(out[ch].hip),'sp',sp.length);
}
fs.writeFileSync('glyphs.json',JSON.stringify(out));console.log(fs.statSync('glyphs.json').size);
