const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y},P=z=>.5*(1+erf(z/Math.SQRT2)),K=1.645+.8416;
const r={T27:[22,68,12],T29:[6.8,83,365],T29now:[2.6,83,365],T32:[1.96,64,250],T33:[11,438,1455],T33good:[37,438,1455]};
for(const[k,[m,s,n]]of Object.entries(r)){const sr=m/s*Math.sqrt(n);console.log(k,'Sharpe',sr.toFixed(2),'years full',((K/sr)**2).toFixed(1),'half',((2*K/sr)**2).toFixed(1));}
const S=['T27','T29','T32'].map(k=>r[k][0]/r[k][1]*Math.sqrt(r[k][2]));for(const f of [1,.5]){const q=f*S.reduce((a,b)=>a+b,0)/Math.sqrt(S.length);console.log('portfolio, equal risk, share',f,'Sharpe',q.toFixed(2),'years',((K/q)**2).toFixed(1));}
for(const[k,m,s,n]of[['T27',22,68,24],['T27 half',11,68,24],['T29',6.8,83,118],['T29 half',3.4,83,118]])console.log('sealed',k,(100*P(m*Math.sqrt(n)/s-1.645)).toFixed(0)+'%');
