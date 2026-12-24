// checkout.js: when the buttons show, and what it asks Paddle for.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../checkout.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const LIVE = code.replace("LIVE = { token: ''", "LIVE = { token: 'live_x'");

/** Runs checkout.js on a stand-in page. `blocked`: Paddle's script can't be loaded. */
function open({ host = 'camshape.app', now = '2027-02-01', hash = '', search = '', source = LIVE, blocked = false } = {}) {
  const orders = [], went = [], kept = {}, scripts = [];
  let events, environment = 'live';
  const box = { hidden: true };
  const problem = { hidden: true };
  const buttons = ['monthly', 'yearly', 'lifetime'].map((buy) => ({ dataset: { buy }, addEventListener(_, f) { this.click = f; } }));
  const Paddle = {
    Environment: { set: (e) => { environment = e; } },
    Initialize: (o) => { events = o.eventCallback; },
    Checkout: { open: (o) => orders.push(o) },
  };
  const window = {};
  class Now extends Date { static now() { return Date.parse(now); } }
  vm.runInNewContext(source, {
    window, Date: Now, Promise,
    location: { hostname: host, hash, search, assign: (to) => went.push(to) },
    sessionStorage: { setItem: (k, v) => { kept[k] = v; } },
    document: {
      createElement: () => ({ remove() {} }),
      head: { append: (s) => { scripts.push(s.src); queueMicrotask(() => { if (blocked) s.onerror(); else { window.Paddle = Paddle; s.onload(); } }); } },
      getElementById: () => problem,
      querySelectorAll: (q) => (q === '.buy' ? [box] : buttons),
    },
  });
  const buy = async (plan) => {
    const button = buttons.find((b) => b.dataset.buy === plan);
    button.click();
    await new Promise((r) => setTimeout(r, 5));
    return button;
  };
  return { box, buttons, buy, orders, went, kept, scripts, problem, fire: (e) => events(e), environment: () => environment };
}

test('the buttons are hidden without the live IDs, and before the sale starts', () => {
  assert.equal(open({ source: code.replace(/LIVE = \{.*\};/, "LIVE = { token: '' };") }).box.hidden, true);
  assert.equal(open({ now: '2027-01-12T06:59:59Z' }).box.hidden, true);
  assert.equal(open({ now: '2027-01-12T07:00:00Z' }).box.hidden, false);
  assert.equal(open({ now: '2027-01-09', hash: '#try-checkout' }).box.hidden, false);
});

test('Paddle loads only when someone buys, or comes from one of its emails', async () => {
  const shop = open();
  assert.deepEqual(shop.scripts, []);
  await shop.buy('monthly');
  await shop.buy('yearly');
  assert.deepEqual(shop.scripts, ['https://cdn.paddle.com/paddle/v2/paddle.js']);
  assert.equal(open({ search: '?_ptxn=txn_1', now: '2027-01-01' }).scripts.length, 1);
});

test('only lifetime gets the early adopter price, until April 12 is over in Utah', async () => {
  const discount = async (plan, now) => { const s = open({ now, host: 'localhost' }); await s.buy(plan); return s.orders[0].discountId; };
  assert.match(await discount('lifetime', '2027-04-13T05:59:00Z'), /^dsc_/);
  assert.equal(await discount('lifetime', '2027-04-13T06:00:00Z'), undefined);
  assert.equal(await discount('yearly', '2027-02-01'), undefined);
});

test('the sandbox is used on this computer only', async () => {
  const here = open({ host: 'localhost' }), site = open();
  await here.buy('monthly');
  await site.buy('monthly');
  assert.equal(here.environment(), 'sandbox');
  assert.equal(site.environment(), 'live');
});

test('a purchase goes to the thank-you page with its number kept out of the address', async () => {
  const shop = open({ host: 'localhost' });
  await shop.buy('monthly');
  shop.fire({ name: 'checkout.loaded', data: {} });
  assert.deepEqual(shop.went, []);
  shop.fire({ name: 'checkout.completed', data: { id: 'che_1', transaction_id: 'txn_1' } });
  assert.deepEqual(shop.went, ['/thanks/']);
  assert.equal(shop.kept['camshape-txn'], 'txn_1');
});

test('changing a card from an email does not', async () => {
  const shop = open({ search: '?_ptxn=txn_1' });
  await new Promise((r) => setTimeout(r, 5));
  shop.fire({ name: 'checkout.completed', data: { transaction_id: 'txn_1' } });
  assert.deepEqual(shop.went, []);
});

test('says so when Paddle is blocked, and lets them try again', async () => {
  const shop = open({ blocked: true });
  const button = await shop.buy('monthly');
  assert.equal(shop.problem.hidden, false);
  assert.equal(button.disabled, false);
  await shop.buy('monthly');
  assert.equal(shop.scripts.length, 2);
});

test('the page has a button for each plan, all hidden to start with', () => {
  assert.deepEqual([...page.matchAll(/data-buy="(\w+)"/g)].map((m) => m[1]), ['monthly', 'yearly', 'lifetime']);
  assert.equal(page.match(/<div class="buy" hidden>/g).length, 3);
});
