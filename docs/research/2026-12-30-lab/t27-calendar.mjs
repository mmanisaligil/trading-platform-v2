// Check of T27 after its result: the judge's own test with the entry days corrected for closures nobody could know in advance.
// Run from the repository root: node docs/research/2026-12-30-lab/t27-calendar.mjs   (data ends before 2025; no part of the test list)
import console from 'node:console';
import {excess} from '../../../lab/stocks/bonds.js'; import {macroRows} from '../../../lab/macro/data.js'; import {meanTest} from '../../../lab/core/judge.js';
const END='2025-01-01', bill=new Map(macroRows('DTB3').map(r=>[r.date,r.v])); let last=NaN; const Y=[];
for(const r of macroRows('DGS10')){if(r.date>=END)break; last=bill.get(r.date)??last; if(r.v>0&&Number.isFinite(last))Y.push({date:r.date,y:r.v,bill:last});}
const x=Y.slice(1).map((r,k)=>excess(Y[k],r)); // x[k]: row k to k+1
const iso=t=>new Date(t).toISOString().slice(0,10);
const gaps=[];
const bets=(fix={},drop=new Set())=>{const o=[];for(let i=3;i<Y.length;i++){const m=Y[i].date.slice(0,7); if(i+1<Y.length&&Y[i+1].date.slice(0,7)===m||m<'1976-01'||drop.has(m))continue; let s=i-3; if(fix[m])s=Y.findIndex(r=>r.date===fix[m]); let ret=0;for(let k=s;k<i;k++)ret+=x[k]; const u=x.slice(s-1251,s-1).reduce((a,b)=>a+b,0)/1250; o.push({m,s:Y[s].date,e:Y[i].date,net:(ret-.0002)*1e4,skill:(ret-.0002-3*u)*1e4});}return o;};
const base=bets();
for(const b of base){const miss=[];for(let t=Date.parse(b.s)+864e5;t<Date.parse(b.e);t+=864e5){const d=new Date(t).getUTCDay();if(d&&d<6&&!Y.some(r=>r.date===iso(t)))miss.push(iso(t));}
 let t=Date.parse(b.e)+864e5;while(iso(t).slice(0,7)===b.m){const d=new Date(t).getUTCDay();if(d&&d<6)miss.push(iso(t)+'(after exit)');t+=864e5;} if(miss.length)gaps.push(b.m+' '+b.s+'>'+b.e+' missing '+miss);}
const fix={'1985-09':'1985-09-25','2012-10':'2012-10-26'};
const show=(n,o,a,b)=>{const v=o.filter(e=>e.m>=a&&e.m<=b),p=k=>meanTest(v.map(e=>e[k]),{block:12,iters:200000});const N=p('net'),K=p('skill');console.log(n.padEnd(22),a.slice(0,4)+'-'+b.slice(0,4),v.length,'net',N.mean.toFixed(2),'p',N.p.toFixed(5),'skill',K.mean.toFixed(2),'p',K.p.toFixed(5));};
for(const [n,o] of [['as locked',base],['calendar corrected',bets(fix)],['two months dropped',bets({},new Set(Object.keys(fix)))]])for(const [a,b] of [['1976-01','2015-12'],['2016-01','2024-12'],['1976-01','2024-12']])show(n,o,a,b);
const f=bets(fix);console.log(f.filter(b=>fix[b.m]).map(b=>b.m+' '+b.net.toFixed(1)).join(', '));
for(const c of [3,4])show('corrected, cost '+c,f.map(b=>({...b,net:b.net-(c-2),skill:b.skill-(c-2)})),'1976-01','2024-12');
// Every month with a closure that is not an ordinary holiday, dropped
const five=new Set(['1978-05','1979-05','1985-09','1994-04','2012-10']);
console.log(base.filter(b=>five.has(b.m)).map(b=>b.m+' '+b.net.toFixed(1)).join(', '));
show('five months dropped',bets({},five),'1976-01','2015-12');show('five months dropped',bets({},five),'1976-01','2024-12');
show('two fixed, three out',bets(fix,new Set(['1978-05','1979-05','1994-04'])),'1976-01','2024-12');
