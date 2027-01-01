// Separate recomputation from the raw hourly files; shares no code with range.mjs.
import fs from 'node:fs';
const J=s=>JSON.parse(fs.readFileSync(`docs/research/2027-01-01-range/result-${s}h.json`));
for(const sym of ['BTCUSDT','ETHUSDT']){const b=fs.readFileSync(`data/vision/1h/${sym}.bin`),a=new Float64Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),m=new Map();
for(let i=0;i<a.length;i+=8)if(a[i]<Date.UTC(2024,0,1))m.set(a[i],[a[i+2],a[i+3],a[i+4]]);
const h=36e5;for(const sp of [4,24]){let n=0,ok=0,end=0;for(const l of J(sp).learned)for(let t=Date.UTC(l.year,0,1);t<Date.UTC(l.year+1,0,1);t+=sp*h){
const v=[24,168,720].map(N=>{let s=0,c=0;for(let k=1;k<=N;k++){const x=m.get(t-k*h),y=m.get(t-(k+1)*h);if(x&&y){s+=Math.log(x[2]/y[2])**2;c++}}return s/c});
const sig=Math.sqrt((v[0]+v[1]+v[2])/3*sp),p=m.get(t-h)?.[2];if(!p)continue;let d=0,last;for(let k=0;k<sp;k++){const x=m.get(t+k*h);if(x){d=Math.max(d,Math.log(x[0]/p),-Math.log(x[1]/p));last=x[2]}}
n++;ok+=d<=sig*l.k.path.plain;end+=Math.abs(Math.log(last/p))<=sig*l.k.end.plain}
const r=J(sp).judged,q=sym[0]=='B'?'btc':'eth';console.log(sym,sp,n,'path',(100*ok/n).toFixed(2),'program',(100*r['path plain'][q]).toFixed(2),'end',(100*end/n).toFixed(2),'program',(100*r['end plain'][q]).toFixed(2))}}
