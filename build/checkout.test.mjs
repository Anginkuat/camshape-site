import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The settings the pages get at an address. */
function shopAt(hostname) {
  const page = { location: { hostname } };
  page.window = page;
  vm.runInNewContext(file('buy/config.js'), page);
  return page;
}

// Real money. Checked against docs/paddle.md in the camshape repo: change both together.
const LIVE = {
  sandbox: false,
  token: 'live_141806e0aae001266fff0324823',
  prices: {
    monthly: 'pri_01mancjw6t3tpsm3wr0a02724y',
    yearly: 'pri_01mancjwdj4x4j4b94th3svszb',
    lifetime: 'pri_01mancjwhtmngnmkt9pkdrzfeg',
  },
  earlyAdopter: 'dsc_01mancjwtakjqcv5agc2pa8034',
  server: 'https://api.camshape.app',
};
const plain = (value) => JSON.parse(JSON.stringify(value));

test('camshape.app sells with the live account', () => {
  for (const host of ['camshape.app', 'www.camshape.app']) assert.deepEqual(plain(shopAt(host).camshapeShop), LIVE);
});

test('this computer uses only the sandbox, and shares nothing with live', () => {
  const shop = plain(shopAt('localhost').camshapeShop);
  assert.equal(shop.sandbox, true);
  assert.match(shop.token, /^test_/);
  assert.match(shop.server, /^https:\/\/camshape-license-test\./);
  const live = JSON.stringify(LIVE);
  for (const id of [shop.token, shop.earlyAdopter, shop.server, ...Object.values(shop.prices)]) assert.ok(!live.includes(id));
});

test('any other address sells nothing', () => {
  for (const host of ['camshape-site.workers.dev', 'example.com', '127.0.0.1', '']) assert.ok(!shopAt(host).camshapeShop);
});

test('the early adopter price ends with April 12 in Utah', () => {
  const ends = new Date(shopAt('camshape.app').camshapeEarlyAdopterEnds);
  assert.equal(ends.toLocaleString('en-US', { timeZone: 'America/Denver' }), '4/13/2027, 12:00:00 AM');
});

test('the buy and thank-you pages stay out of search, and run no other company\'s scripts', () => {
  for (const page of ['buy/index.html', 'thanks/index.html']) {
    assert.match(file(page), /<meta name="robots" content="noindex, nofollow">/);
    assert.doesNotMatch(file(page), /<script[^>]+src="https?:|esm\.sh|heycatch/i);
    assert.match(file(page), /<meta name="referrer" content="strict-origin">/);
    assert.ok(!file('sitemap.xml').includes(page.replace('index.html', '')));
  }
});

test('the prices shown match the terms of sale', () => {
  const buy = file('buy/index.html') + file('buy/buy.js');
  const terms = file('terms/index.html');
  for (const price of ['$14.99', '$129', '$399', '$199']) assert.ok(buy.includes(price) && terms.includes(price), price);
});

/** Runs buttons.js at a moment and says whether the buy buttons show. */
function buttonsShow(now, hostname = 'camshape.app') {
  const button = { hidden: true }, label = { hidden: false };
  class Now extends Date { static now() { return Date.parse(now); } }
  const document = { querySelectorAll: (q) => [q === '[data-from-sale]' ? button : label] };
  vm.runInNewContext(file('buy/buttons.js'), { document, Date: Now, location: { hostname } });
  assert.equal(label.hidden, !button.hidden);
  return !button.hidden;
}

test('the buy buttons appear at midnight in Utah on January 12', () => {
  assert.equal(buttonsShow('2027-01-11T23:59:59-07:00'), false);
  assert.equal(buttonsShow('2027-01-12T00:00:00-07:00'), true);
  assert.equal(buttonsShow('2026-12-25T00:00:00-07:00', 'localhost'), true);
});

test('each plan has a buy button, hidden to start with', () => {
  const links = [...file('index.html').matchAll(/<a [^>]*href="\/buy\/\?plan=(\w+)"/g)];
  assert.deepEqual(links.map((m) => m[1]), ['monthly', 'yearly', 'lifetime']);
  for (const [tag] of links) assert.match(tag, /data-from-sale hidden/);
});

/** Runs the buy page with a pretend page and a pretend Paddle. */
function buyPage(search = '') {
  const parts = {};
  const part = (id) => (parts[id] ??= { hidden: true, value: '', listeners: {}, focus() {}, addEventListener(name, f) { this.listeners[name] = f; } });
  const plan = { value: 'yearly', addEventListener() {} };
  const paddle = { opened: [], closed: 0 };
  const page = {
    URLSearchParams, location: { hostname: 'camshape.app', search, assign(to) { paddle.wentTo = to; } }, sessionStorage: { setItem(name, value) { paddle.kept = [name, value]; } },
    document: {
      getElementById: part, querySelectorAll: () => [plan], createElement: () => (page.script = {}), head: { appendChild() {} },
      querySelector: (q) => { const m = q.match(/value="(\w+)"/); if (m) plan.value = m[1]; return plan; },
    },
    Paddle: {
      Initialize(options) { paddle.event = options.eventCallback; },
      Checkout: { open: (order) => paddle.opened.push(plain(order)), close: () => { paddle.closed += 1; } },
    },
  };
  page.window = page;
  vm.runInNewContext(file('buy/config.js'), page);
  vm.runInNewContext(file('buy/buy.js'), page);
  page.script.onload();
  const choose = (country) => { part('country').value = country; part('country').listeners.change(); };
  const address = (name, country_code, more) => paddle.event({ name, data: { customer: { address: { country_code, ...more } } } });
  return { part, paddle, choose, address };
}

test('only the USA and Canada can go on to payment', () => {
  const { part, choose, paddle } = buyPage('?plan=monthly');
  assert.equal(part('pay').disabled, true, 'no country chosen');
  assert.equal(part('elsewhere').hidden, true);
  for (const country of ['US', 'CA']) {
    choose(country);
    assert.equal(part('pay').disabled, false, country);
    assert.equal(part('elsewhere').hidden, true);
  }
  part('pay').listeners.click();
  assert.deepEqual(paddle.opened, [{ items: [{ priceId: LIVE.prices.monthly, quantity: 1 }] }]);
  choose('other');
  assert.equal(part('pay').disabled, true);
  assert.equal(part('elsewhere').hidden, false);
});

test('an address elsewhere closes the payment window', () => {
  for (const name of ['checkout.customer.created', 'checkout.customer.updated']) {
    const { part, choose, address, paddle } = buyPage();
    choose('US');
    address('checkout.loaded', 'DE'); // Only Paddle's guess.
    address(name, 'CA');
    address(name, 'PR'); // Puerto Rico is in the United States, with a code of its own.
    assert.equal(paddle.closed, 0);
    address(name, 'DE');
    assert.equal(paddle.closed, 1);
    assert.equal(part('pay').disabled, true);
    assert.equal(part('elsewhere').hidden, false);
  }
});

test('a Quebec address closes the payment window, and the rest of Canada does not', () => {
  for (const place of [{ postal_code: 'H2X 1Y4' }, { postal_code: 'g1r 4p5' }, { postal_code: ' J8X 1A1' }, { region: 'QC' }, { region: 'Québec' }]) {
    const { address, paddle } = buyPage();
    address('checkout.customer.created', 'CA', place);
    assert.equal(paddle.closed, 1, JSON.stringify(place));
  }
  const { address, paddle } = buyPage();
  for (const postal_code of ['M5V 2T6', 'K1A 0B1', 'V6B 1A1', 'E1C 1A1', null]) address('checkout.customer.created', 'CA', { postal_code, region: null });
  address('checkout.customer.created', 'US', { postal_code: '84101' });
  assert.equal(paddle.closed, 0);
});

test('someone changing the card on a plan they have is never stopped', () => {
  for (const search of ['?_ptxn=txn_01maaccfz3hdbaydy0dyevj2jz', '?_pdlt=preview']) {
    const { address, paddle } = buyPage(search);
    address('checkout.customer.updated', 'DE');
    assert.equal(paddle.closed, 0);
  }
});

test('the site says where Pro is sold', () => {
  assert.deepEqual(plain(shopAt('camshape.app').camshapeSoldIn), ['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'CA']);
  for (const page of ['index.html', 'terms/index.html', 'buy/index.html', 'llms.txt']) assert.match(file(page), /only (?:to people who live )?in the United States (?:and|or) Canada, except Quebec/, page);
});

test('the button says what is charged, how to cancel and what pressing it agrees to', () => {
  for (const [plan, price, period] of [['monthly', '$14.99', 'month'], ['yearly', '$129', 'year']]) {
    const { part } = buyPage('?plan=' + plan);
    assert.ok(part('terms').textContent.includes(price + ' plus any tax is charged automatically every ' + period + ' until you cancel'));
    assert.equal(part('cancel').hidden, false);
    assert.equal(part('charges').hidden, false);
  }
  const { part } = buyPage('?plan=lifetime');
  assert.match(part('terms').textContent, /never renews/);
  assert.equal(part('cancel').hidden, true);
  assert.equal(part('charges').hidden, true);
  assert.equal(part('press').textContent, 'Buy lifetime');
});

test('the purchase number and email go to the thank-you page, which asks for the key with both', () => {
  const txn = 'txn_01maaccfz3hdbaydy0dyevj2jz', email = 'buyer@example.com';
  const { paddle } = buyPage();
  paddle.event({ name: 'checkout.completed', data: { transaction_id: txn, customer: { email } } });
  assert.equal(paddle.wentTo, '/thanks/'); // Neither is in the address.

  /** Opens the thank-you page with what the buy page left in the tab, and returns what it asked the server. */
  const thanks = (left) => {
    const asked = [], tab = { ...left };
    const part = { hidden: true, addEventListener() {} };
    const page = {
      location: { hostname: 'camshape.app', pathname: '/thanks/' }, document: { getElementById: () => part }, setTimeout() {},
      sessionStorage: { getItem: (k) => tab[k] ?? null, removeItem: (k) => { delete tab[k]; } },
      history: { state: null, replaceState(state) { this.state = state; } },
      fetch: (url, options) => { asked.push([url, JSON.parse(options.body)]); return new Promise(() => {}); },
    };
    page.window = page;
    vm.createContext(page);
    for (const [, src, code] of file('thanks/index.html').matchAll(/<script(?: src="\/([^"]+)")?>([^]*?)<\/script>/g)) vm.runInContext(src ? file(src) : code, page);
    return { asked, tab };
  };
  const { asked, tab } = thanks({ [paddle.kept[0]]: paddle.kept[1] });
  assert.deepEqual(asked, [['https://api.camshape.app/v1/claim', { transaction: txn, email }]]);
  assert.deepEqual(tab, {}, 'nothing is left where other pages could read it');
  for (const left of [{}, { 'camshape-order': 'not json' }, { 'camshape-order': JSON.stringify({ txn }) }, { 'camshape-order': JSON.stringify({ txn: 'txn_x', email }) }]) {
    assert.deepEqual(thanks(left).asked, []);
  }
});
