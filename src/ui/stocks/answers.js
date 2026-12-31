// Who answers the stock hub: Rust in the desktop window, JavaScript in a browser. The screens ask here and never
// know which. The switch is stocksInRust() in src/adapters/host.js. The questions are described in ./in-js.js.

import * as rust from '../../adapters/host.js';
import * as js from './in-js.js';

const ask = (question) => (values) => (rust.stocksInRust() ? rust : js)[question](values);

export const tradingDays = ask('tradingDays');
export const stockRecon = ask('stockRecon');
export const stockWatch = ask('stockWatch');
export const ticketContract = ask('ticketContract');
export const lastPrice = ask('lastPrice');
export const ticketLevels = ask('ticketLevels');
export const ticketPlan = ask('ticketPlan');
