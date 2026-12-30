// The gap between contract and coin, hour by hour before the payment, for the trades of T33. Training and the opened first period only.
import fs from 'node:fs';
const R='file:///C:/MM/trading-platform/strategy-selector/',{load,choose}=await import(R+'lab/crypto/payday.js'),L=load(),P=L.world,HOUR=36e5,H0=Date.UTC(2019,8,1)/HOUR,sp=new Map();
const spot=s=>{if(!sp.has(s)){const f=`data/vision/spot-1h/${s}.bin`,m=new Map();if(fs.existsSync(f)){const b=fs.readFileSync(f),a=new Float64Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));for(let i=0;i<a.length;i+=8)m.set(a[i],a[i+1]);}sp.set(s,m);}return sp.get(s);};
const mean=v=>v.reduce((a,x)=>a+x,0)/v.length;
for(const[nm,a,z]of[['2020-22',2020,2023],['2023-24',2023,2025]])for(const k of[-3,-2,-1,0]){const m={g:new Map(),c:new Map(),s:new Map()};
for(const t of L.times)if(t>=Date.UTC(a,0,1)&&t<Date.UTC(z,0,1))for(const x of choose(P.at(t))){const c=P.byName.get(x.sym),i=t/HOUR-H0-c.first+k,s=spot(x.sym.split('#')[0]),u=t+k*HOUR,fc=c.o[i+1]/c.o[i]-1,fs1=s.get(u+HOUR)/s.get(u)-1;if(!Number.isFinite(fc-fs1))continue;for(const[q,y]of[['g',fc-fs1],['c',fc],['s',fs1]])m[q].set(t,[...(m[q].get(t)??[]),y]);}
console.log(nm,k===0?'traded hour   ':`${-k} hour(s) before`,Object.entries(m).map(([q,o])=>{const v=[...o.values()].map(mean),e=mean(v);return `${{g:'gap',c:'contract',s:'coin'}[q]} ${(1e4*e).toFixed(0)} ± ${(1e4*Math.sqrt(mean(v.map(x=>(x-e)**2))/v.length)).toFixed(0)}`;}).join('  '));}
