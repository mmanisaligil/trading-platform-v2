const R='file:///C:/MM/trading-platform/strategy-selector/';
const {theories,load}=await import(R+'lab/crypto/payday.js'),{betsIn}=await import(R+'lab/core/run.js'),{byDate,meanTest}=await import(R+'lab/core/judge.js');
const L=load(),T=theories[0],mean=v=>v.reduce((a,x)=>a+x,0)/v.length;
const make=(least,vol)=>view=>L.make(L.world)(view).filter(b=>b.est<=-least&&(vol===0||b.cost<=0.002));
for(const least of [.005,.0075,.01,.015])for(const vol of [0,1]){const d=make(least,vol),tr=byDate(betsIn(L,d,[Date.UTC(2020,0,1),Date.UTC(2023,0,1)])),o=[];
const G=1e4*mean(tr.map(x=>x.gross)),ge=1e4*meanTest(tr.map(x=>x.gross-G/1e4),{block:24,iters:10}).se;
for(const k of ['find','confirm']){const q=byDate(betsIn(L,d,T.periods[k])),v=q.map(x=>x.net),m=mean(v),e=1e4*meanTest(v.map(x=>x-m),{block:24,iters:10}).se,c=1e4*mean(q.map(x=>x.gross-x.net));o.push({n:q.length,e:+e.toFixed(1),c:+c.toFixed(0),keep:((c+(k==='find'?1.645:2.576)*e)/G*100).toFixed(0)+'%'});}
console.log(`estimate ${100*least}%${vol?', $100m a day only':''}`.padEnd(38),`training ${G.toFixed(0)} ± ${ge.toFixed(0)} (${tr.length})`,JSON.stringify(o));}
