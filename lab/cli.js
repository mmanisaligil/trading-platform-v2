// ══════════════════════════════════════════════════════════════════
// LAB · COMMANDS
//
//   node lab/cli.js count <id> …     bets, dates and leak check; no result is shown
//   node lab/cli.js lock <id> …      hash the rules and count the test, for good
//   node lab/cli.js find <id> …      first period of locked theories
//   node lab/cli.js confirm <id> …   second period, once every locked theory had its first
//   node lab/cli.js list             the test list
// ══════════════════════════════════════════════════════════════════

import { TestList } from './core/register.js';
import { runFind, runConfirm, betsIn, leakCheck } from './core/run.js';
import { PERIODS } from './core/sealed.js';
import { theories as shock } from './stocks/shock.js';
import { theories as morning } from './stocks/morning.js';
import { theories as weekly } from './stocks/weekly.js';
import { theories as drift } from './stocks/drift.js';
import { theories as earnings } from './stocks/earnings.js';
import { theories as insiders } from './stocks/insiders.js';
import { theories as bonds } from './stocks/bonds.js';
import { theories as index }from './stocks/index.js';
import { theories as noise } from './stocks/noise.js';
import { theories as noiseSix } from './stocks/noise-six.js';
import { theories as stockMacro } from './stocks/macro.js';
import { theories as jumpers } from './stocks/jumpers.js';
import { theories as cryptoMacro } from './crypto/macro.js';
import { theories as carry } from './crypto/carry.js';
import { theories as cross } from './crypto/cross.js';
import { theories as rollout } from './crypto/rollout.js';
import { theories as young } from './crypto/young.js';
import { theories as listed } from './crypto/listed.js';
import { theories as dips } from './crypto/dips.js';
import { theories as fixing } from './fx/fixing.js';
import { theories as tug } from './stocks/tug.js';
import { theories as rebalance } from './stocks/rebalance.js';
import { theories as payday } from './crypto/payday.js';

const all = [...shock, ...morning, ...weekly, ...drift, ...earnings, ...insiders, ...bonds, ...index, ...noise, ...noiseSix, ...stockMacro, ...jumpers, ...cryptoMacro, ...cross, ...carry, ...rollout, ...young, ...listed, ...dips, ...fixing, ...tug, ...rebalance, ...payday];
const list = new TestList('lab/tests.jsonl');
const [cmd, ...ids] = process.argv.slice(2);

function count(t) {
  const loaded = t.load(), decide = loaded.make(loaded.world), periods = t.periods ?? PERIODS[t.market], sizes = {};
  for (const [k, range] of Object.entries(periods)) {
    const b = betsIn(loaded, decide, range);
    sizes[k] = { bets: b.length, dates: new Set(b.map(x => x.t)).size, longs: b.filter(x => x.side > 0).length };
  }
  return { sizes, leaks: leakCheck(loaded, periods.find).length };
}

if (cmd === 'list') for (const r of list.read()) console.log(r.at.slice(0, 16), r.event.padEnd(8), r.id, r.title ?? r.text ?? `${r.pass ? 'PASS' : 'fail'} ${JSON.stringify(r.result)}`);
else for (const id of ids) {
  const t = all.find(x => x.id === id);
  if (!t) throw new Error(`no theory ${id}`);
  if (cmd === 'count') console.log(id, JSON.stringify(count(t)));
  else if (cmd === 'lock') console.log(id, list.lock(t).hash, '· tests so far', list.tests);
  else if (cmd === 'find' || cmd === 'confirm') {
    const r = (cmd === 'find' ? runFind : runConfirm)(t, list);
    console.log(id, cmd, r.pass ? 'PASS' : 'FAIL', JSON.stringify(r.result));
  } else throw new Error('commands: count, lock, find, confirm, list');
}
