import{Learner}from'./core.js';
let Ls=[],cap=60,on=true;
onmessage=e=>{const d=e.data;if(d.guest){const L=Ls.find(l=>l.c==d.c);if(L)L.guest=d.guest}
 else if(d.G){cap=d.cap;Ls=Object.keys(d.G).map((c,i)=>{const L=new Learner(d.G[c],d.seed+i*7919);L.c=c;return L});postMessage({hi:1});turn()}
 else if(d.stop){on=false;close()}};
function turn(){if(!on)return;let L=Ls[0];for(const l of Ls)if(l.gen<L.gen)L=l;if(L.gen>=cap)return;while(!L.work(4000));
 postMessage({c:L.c,gen:L.gen,m:L.m.slice(),top:L.top,s:L.topS});setTimeout(turn,0)}
