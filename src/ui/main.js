// ══════════════════════════════════════════════════════════════════
// UI · ENTRY — shell, hash router, app-wide polling
//
// Plain ES modules, no framework. Each screen exports mount(root, ctx) and
// returns its own teardown, so timers, sockets and subscriptions never
// outlive the screen that started them (v0.8 kept the landing canvas and the
// Predictive Engine sockets running off-screen).
// ══════════════════════════════════════════════════════════════════

import './styles/fonts.css';
import './styles/tokens.css';
import './styles/shell.css';
import './styles/paper.css';
import './styles/recon.css';
import './styles/watchdog.css';
import './styles/predictive.css';
import './styles/stocks.css';
import './styles/stock-watchdog.css';
import './styles/research.css';
import './styles/macro.css';

import { moduleById, hubById } from './modules.js';
import { mountNav } from './nav.js';
import { startPolling } from './app-state.js';
import { mountLanding } from './screens/landing.js';
import { mountPaperBook } from './screens/paper-book.js';
import { mountTradeRecon } from './screens/traderecon.js';
import { mountWatchdog } from './screens/watchdog.js';
import { mountPredictive } from './screens/predictive.js';
import { mountResearch } from './screens/research.js';
import { mountMacro } from './screens/macro.js';
import { mountPlaceholder } from './screens/placeholder.js';
import { mountHub } from './screens/hub.js';
import { mountStockRecon } from './screens/stock-recon.js';
import { mountOrderTicket } from './screens/order-ticket.js';
import { mountStockWatchdog } from './screens/stock-watchdog.js';

const SCREENS = {
  paper: mountPaperBook, traderecon: mountTradeRecon, watchdog: mountWatchdog, predictive: mountPredictive, research: mountResearch, macro: mountMacro,
  stockrecon: mountStockRecon, ticket: mountOrderTicket, stockwatch: mountStockWatchdog,
};

const app = document.getElementById('app');
const navEl = document.createElement('nav');
navEl.className = 'app-nav';
let screenEl = document.createElement('main');
app.append(navEl, screenEl);

const go = (id) => { location.hash = id ? `#/${id}` : '#/'; };
const nav = mountNav(navEl, { go });
startPolling();

let teardown = null;
// #/<hub> — a hub page (crypto, stocks)
// #/<module>/<param>/<param> — e.g. #/watchdog/BTCUSDT/4h, #/ticket/NVDAUSDT
function route() {
  const [id = null, ...params] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const hub = id ? hubById(id) : null;
  const module = id && !hub ? moduleById(id) : null;
  teardown?.();
  // A fresh element per screen: listeners on the old one leave with it. Reusing
  // it left every visited screen's click handler running under the next screen.
  const next = document.createElement('main');
  screenEl.replaceWith(next);
  screenEl = next;
  if (hub) {
    nav.setActive({ hub: hub.id });
    teardown = mountHub(screenEl, { go, hub });
    return;
  }
  if (!module) {
    nav.setActive({});
    teardown = mountLanding(screenEl, { go });
    return;
  }
  nav.setActive({ hub: module.hub, module: module.id });
  const mount = SCREENS[module.id] ?? mountPlaceholder;
  teardown = mount(screenEl, { go, module, params });
}

window.addEventListener('hashchange', route);
route();
