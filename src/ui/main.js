// ══════════════════════════════════════════════════════════════════
// UI · ENTRY — shell, hash router, app-wide polling
//
// Plain ES modules, no framework. Each screen exports mount(root, ctx) and
// returns its own teardown, so timers, sockets and subscriptions never
// outlive the screen that started them (v0.8 kept the landing canvas and the
// Predictive Engine sockets running off-screen).
// ══════════════════════════════════════════════════════════════════

import './styles/tokens.css';
import './styles/shell.css';
import './styles/paper.css';
import './styles/recon.css';

import { moduleById } from './modules.js';
import { mountNav } from './nav.js';
import { startPolling } from './app-state.js';
import { mountLanding } from './screens/landing.js';
import { mountPaperBook } from './screens/paper-book.js';
import { mountTradeRecon } from './screens/traderecon.js';
import { mountPlaceholder } from './screens/placeholder.js';

const SCREENS = { paper: mountPaperBook, traderecon: mountTradeRecon };

const app = document.getElementById('app');
const navEl = document.createElement('nav');
navEl.className = 'app-nav';
const screenEl = document.createElement('main');
app.append(navEl, screenEl);

const go = (id) => { location.hash = id ? `#/${id}` : '#/'; };
const nav = mountNav(navEl, { go });
startPolling();

let teardown = null;
function route() {
  const id = location.hash.replace(/^#\/?/, '').split('/')[0] || null;
  const module = id ? moduleById(id) : null;
  teardown?.();
  screenEl.replaceChildren();
  if (!module) {
    nav.setActive(null);
    teardown = mountLanding(screenEl, { go });
    return;
  }
  nav.setActive(module.id);
  const mount = SCREENS[module.id] ?? mountPlaceholder;
  teardown = mount(screenEl, { go, module });
}

window.addEventListener('hashchange', route);
route();
