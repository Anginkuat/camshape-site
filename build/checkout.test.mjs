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

test('Pro is sold in the United States and Canada, except Quebec', () => {
  const sells = (country_code, postal_code) => shopAt('camshape.app').camshapeSellsTo({ country_code, postal_code });
  for (const [country, code] of [['US', '84101'], ['PR', '00901'], ['GU', '96910'], ['VI', '00802'], ['AS', '96799'], ['MP', '96950'], ['CA', 'M5V 3L9'], ['CA', 'K1A 0B1'], ['CA', 'E1A 1A1']]) assert.equal(sells(country, code), true, code);
  for (const [country, code] of [['CA', 'H2Y 1C6'], ['CA', 'g1r 4p5'], ['CA', ' J8X 3X7'], ['GB', 'SW1A 1AA'], ['DE', '10115'], ['FR']]) assert.equal(sells(country, code), false, code);
  assert.equal(shopAt('camshape.app').camshapeSellsTo(null), true); // no address yet
  assert.match(file('terms/index.html'), /includes Puerto Rico, Guam, the US Virgin Islands, American Samoa and the Northern Mariana Islands/);
  assert.match(file('terms/index.html'), /If you move somewhere else later, your license carries on/);
  for (const page of ['buy/index.html', 'terms/index.html', 'index.html']) assert.match(file(page), /only to buyers in the United States and Canada, except Quebec/, page);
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

test('the buy page says what the legal review asked for', () => {
  const buy = file('buy/index.html'), script = file('buy/buy.js');
  assert.match(buy, /a license to use camshape Pro, not ownership of the software/);
  assert.ok(buy.indexOf('id="agreed"') > 0 && buy.indexOf('id="agreed"') < buy.indexOf('id="pay"')); // right above the button
  assert.doesNotMatch(buy.match(/<input[^>]*id="agreed"[^>]*>/)[0], /checked/); // the buyer has to tick it
  assert.match(script, /I agree that my plan renews by itself/);
  for (const text of [script, file('terms/index.html')]) {
    assert.match(text, /between 14 and 30 days before/);
    assert.doesNotMatch(text, /at least 30 days before/);
  }
  assert.doesNotMatch(buy, /<s>/); // no crossed-out price: nobody has paid $399 yet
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
