// The buy page: shows what the picked plan costs, then opens Paddle's payment window.
(function () {
  var shop = window.camshapeShop;
  var params = new URLSearchParams(location.search);
  // Paddle's emails send people here to pay for something it already set up or to change their card (_ptxn),
  // or because a payment failed (_pdlt). Paddle's script sees either in the address and opens its window by
  // itself, so they must stay there. The order form stays hidden, so nobody who only came to change a card
  // starts a second subscription.
  var fromPaddle = /^txn_[a-z0-9]{26}$/.test(params.get('_ptxn') || '') || !!params.get('_pdlt');

  var $ = function (id) { return document.getElementById(id); };
  var button = $('pay'), problem = $('problem');
  var ready = false;
  var country = $('country');
  var early; // Whether the page is showing the early adopter price.

  // What is charged and when sits right above the button, and pressing it agrees to that.
  var TRIAL = "If the price changes, we'll email you at least 30 days before. The free trial is meant to be used once per person.";
  function trial(price, period) {
    return { today: '$0', button: 'Start free trial', renews: true, extra: TRIAL,
      text: 'Your first month is free. Then ' + price + ' plus any tax is charged automatically every ' + period + ' until you cancel. To pay nothing, cancel before the free month ends.' };
  }
  var TERMS = { monthly: trial('$14.99', 'month'), yearly: trial('$129', 'year') };

  function setLifetimePrice() {
    early = Date.now() < window.camshapeEarlyAdopterEnds;
    TERMS.lifetime = early
      ? { today: '$199', button: 'Buy lifetime', text: 'You pay once. It never renews. This is the early adopter price, $200 off, until April 12, 2027.' }
      : { today: '$399', button: 'Buy lifetime', text: 'You pay once. It never renews.' };
    if (!early) $('lifetime-price').textContent = '$399 once';
  }

  function plan() { return document.querySelector('input[name="plan"]:checked').value; }

  function show() {
    var t = TERMS[plan()];
    $('today').textContent = t.today;
    $('terms').textContent = t.text;
    $('cancel').hidden = $('charges').hidden = !t.renews;
    $('extra').textContent = t.extra || '';
    $('press').textContent = t.button;
    var sold = window.camshapeSoldIn.indexOf(country.value) !== -1;
    $('elsewhere').hidden = !country.value || sold;
    button.textContent = !ready ? 'Loading…' : country.value ? t.button : 'Choose your country first';
    button.disabled = !ready || !sold;
  }

  function fail(text) {
    ready = false;
    button.hidden = true;
    $('from-paddle').hidden = true;
    problem.textContent = text;
    problem.hidden = false;
  }

  function completed(order) {
    if (fromPaddle) { // A new card or a first payment: we can't tell which, so the text covers both.
      window.Paddle.Checkout.close();
      pageBehind(false);
      $('from-paddle').hidden = true;
      $('done').hidden = false;
      return;
    }
    // Handed over inside this tab, so neither is ever in an address. The license server shows the key only for both together.
    var paidBy = { txn: order.transaction_id, email: order.customer && order.customer.email };
    try { sessionStorage.setItem('camshape-order', JSON.stringify(paidBy)); } catch (e) {}
    location.assign('/thanks/');
  }

  // Paddle has no setting for where to sell. When the buyer gives an address in Paddle's window,
  // Paddle tells us its country and postal code before the payment step: close the window if we don't sell there. Only those two
  // events count, because the country the window opens with is Paddle's guess. People sent by Paddle's emails
  // may be changing the card on a plan they already have, so they are never stopped.
  function checkCountry(e) {
    if (fromPaddle || (e.name !== 'checkout.customer.created' && e.name !== 'checkout.customer.updated')) return;
    var address = e.data && e.data.customer && e.data.customer.address;
    if (!address || !address.country_code || window.camshapeSoldAt(address)) return;
    window.Paddle.Checkout.close();
    pageBehind(false);
    country.value = 'other';
    show();
    country.focus();
  }

  // While Paddle's window is open, the keyboard and screen readers skip the page behind it.
  function pageBehind(off) {
    document.querySelectorAll('body > header, body > main, body > footer').forEach(function (part) { part.inert = off; });
  }

  function start() {
    if (shop.sandbox) window.Paddle.Environment.set('sandbox');
    window.Paddle.Initialize({
      token: shop.token,
      checkout: { settings: { displayMode: 'overlay', locale: 'en', showAddDiscounts: false, allowDiscountRemoval: false } },
      eventCallback: function (e) {
        checkCountry(e);
        if (e.name === 'checkout.loaded') pageBehind(true);
        if (e.name === 'checkout.closed') { pageBehind(false); if (!fromPaddle) (button.disabled ? country : button).focus(); }
        if (e.name === 'checkout.completed') completed(e.data);
      }
    });
    ready = true;
    show();
  }

  function open() {
    var picked = plan();
    var wasEarly = early;
    setLifetimePrice();
    if (picked === 'lifetime' && early !== wasEarly) { // The offer ended while the page was open.
      show();
      return; // Let them see the new price before they press again.
    }
    var order = { items: [{ priceId: shop.prices[picked], quantity: 1 }] };
    if (picked === 'lifetime' && early) order.discountId = shop.earlyAdopter;
    window.Paddle.Checkout.open(order);
  }

  setLifetimePrice();
  var wanted = TERMS.hasOwnProperty(params.get('plan')) ? params.get('plan') : 'yearly';
  document.querySelector('input[name="plan"][value="' + wanted + '"]').checked = true;
  document.querySelectorAll('input[name="plan"]').forEach(function (input) { input.addEventListener('change', show); });
  country.addEventListener('change', show);
  button.addEventListener('click', open);
  $(fromPaddle ? 'from-paddle' : 'order').hidden = false;
  show();

  if (!shop) return fail('You can only buy camshape Pro at camshape.app.');
  if (shop.sandbox) $('sandbox').hidden = false;
  var blocked = 'The payment window couldn’t load. An ad blocker or a work network may be stopping paddle.com, the company that takes our payments. Allow it and reload this page, or write to support@camshape.app.';
  var script = document.createElement('script');
  script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
  script.onload = function () { try { start(); } catch (e) { fail(blocked); } };
  script.onerror = function () { fail(blocked); };
  document.head.appendChild(script);
})();
