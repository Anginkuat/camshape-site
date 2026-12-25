// The buy page: shows what the picked plan costs, then opens Paddle's payment window.
(function () {
  var shop = window.camshapeShop;
  var early = Date.now() < window.camshapeEarlyAdopterEnds;
  var params = new URLSearchParams(location.search);
  // Paddle's emails send people here to pay for something it already set up, or to change their card.
  // Paddle's script sees this in the address and opens its window by itself.
  var fromPaddle = /^txn_[a-z0-9]{26}$/.test(params.get('_ptxn') || '');

  var $ = function (id) { return document.getElementById(id); };
  var button = $('pay'), problem = $('problem');
  var ready = false;

  var TERMS = {
    monthly: { today: '$0', button: 'Start free trial',
      text: 'Your first month is free. Then your card is charged $14.99 every month until you cancel. Cancel before the free month ends and you pay nothing.' },
    yearly: { today: '$0', button: 'Start free trial',
      text: 'Your first month is free. Then your card is charged $129 every year until you cancel. Cancel before the free month ends and you pay nothing.' },
    lifetime: { today: early ? '$199' : '$399', button: 'Buy lifetime',
      text: early ? 'You pay once. It never renews. This is the early adopter price, $200 off, until April 12, 2027.' : 'You pay once. It never renews.' }
  };

  function plan() { return document.querySelector('input[name="plan"]:checked').value; }

  function show() {
    var t = TERMS[plan()];
    $('today').textContent = t.today;
    $('terms').textContent = t.text;
    button.textContent = ready ? t.button : 'Loading…';
    button.disabled = !ready;
  }

  function fail(text) {
    ready = false;
    button.hidden = true;
    problem.textContent = text;
    problem.hidden = false;
  }

  function completed(transaction) {
    if (fromPaddle) { // Not a new purchase, so there is no new key to show.
      window.Paddle.Checkout.close();
      $('order').hidden = true;
      $('done').hidden = false;
      return;
    }
    location.assign('/thanks/?txn=' + encodeURIComponent(transaction));
  }

  function start() {
    if (shop.sandbox) window.Paddle.Environment.set('sandbox');
    window.Paddle.Initialize({
      token: shop.token,
      checkout: { settings: { displayMode: 'overlay', locale: 'en', showAddDiscounts: false, allowDiscountRemoval: false } },
      eventCallback: function (e) {
        if (e.name === 'checkout.completed') completed(e.data.transaction_id);
      }
    });
    ready = true;
    show();
  }

  function open() {
    var picked = plan();
    var order = { items: [{ priceId: shop.prices[picked], quantity: 1 }] };
    // Checked again now, in case the page was left open past the end of the offer.
    if (picked === 'lifetime' && Date.now() < window.camshapeEarlyAdopterEnds) order.discountId = shop.earlyAdopter;
    window.Paddle.Checkout.open(order);
  }

  if (!early) $('lifetime-price').textContent = '$399 once';
  var wanted = document.querySelector('input[name="plan"][value="' + (TERMS.hasOwnProperty(params.get('plan')) ? params.get('plan') : 'yearly') + '"]');
  wanted.checked = true;
  document.querySelectorAll('input[name="plan"]').forEach(function (input) { input.addEventListener('change', show); });
  button.addEventListener('click', open);
  $('order').hidden = false;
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
