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
  var ready = false, paying = false;
  var early; // Whether the page is showing the early adopter price.

  // Ticked by the buyer before a plan that renews: renewal rules want a clear yes to these terms before a card is charged.
  function renews(price, period) {
    return 'I agree that my plan renews by itself: I pay ' + price + ' (plus any tax) when my free month ends, then every ' + period + ' until I cancel.';
  }

  var TERMS = {
    monthly: { today: '$0', button: 'Start free trial', agree: renews('$14.99', 'month'),
      text: "Your first month is free. Then you're charged $14.99 (plus any tax) every month until you cancel. If the price changes, we'll email you between 14 and 30 days before it applies to you, so you can cancel first. The free trial is meant to be used once per person." },
    yearly: { today: '$0', button: 'Start free trial', agree: renews('$129', 'year'),
      text: "Your first month is free. Then you're charged $129 (plus any tax) every year until you cancel. If the price changes, we'll email you between 14 and 30 days before it applies to you, so you can cancel first. The free trial is meant to be used once per person." }
  };

  function setLifetimePrice() {
    early = Date.now() < window.camshapeEarlyAdopterEnds;
    TERMS.lifetime = early
      ? { today: '$199', button: 'Buy lifetime', agree: '', text: 'You pay once. It never renews. $199 is the early adopter price until April 12, 2027, then it’s $399.' }
      : { today: '$399', button: 'Buy lifetime', agree: '', text: 'You pay once. It never renews.' };
    if (!early) $('lifetime-price').textContent = '$399 once';
  }

  function plan() { return document.querySelector('input[name="plan"]:checked').value; }

  function show() {
    var t = TERMS[plan()];
    $('today').textContent = t.today;
    $('terms').textContent = t.text;
    $('agree').textContent = t.agree;
    $('renewal').hidden = !t.agree;
    $('lifetime-means').hidden = plan() !== 'lifetime';
    button.textContent = ready ? t.button : 'Loading…';
    button.disabled = !ready;
  }

  // Each plan has its own price and period, so a yes to one isn't a yes to another.
  function changePlan() {
    $('agreed').checked = false;
    problem.hidden = true;
    show();
  }

  function fail(text) {
    ready = false;
    button.hidden = true;
    $('from-paddle').hidden = true;
    problem.textContent = text;
    problem.hidden = false;
  }

  function completed(transaction) {
    if (fromPaddle) { // A new card or a first payment: we can't tell which, so the text covers both.
      window.Paddle.Checkout.close();
      pageBehind(false);
      $('from-paddle').hidden = true;
      $('done').hidden = false;
      return;
    }
    // Handed over inside this tab, so the purchase number is never in an address.
    try { sessionStorage.setItem('camshape-txn', transaction); } catch (e) {}
    location.assign('/thanks/');
  }

  // Closes the payment window before the card step when the address is somewhere we don't sell. Someone sent
  // here by Paddle already has an order, so they can always pay or change their card.
  function checkPlace(data) {
    var address = data && data.customer && data.customer.address;
    if (fromPaddle || window.camshapeSellsTo(address)) return;
    window.Paddle.Checkout.close();
    pageBehind(false);
    problem.textContent = 'Sorry, we can’t sell camshape Pro there yet. For now it’s only for buyers in the United States and Canada, except Quebec. You haven’t been charged. The free version works everywhere.';
    problem.hidden = false;
    problem.scrollIntoView({ block: 'center' });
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
        if (e.name === 'checkout.loaded') pageBehind(true);
        if (e.name === 'checkout.closed') { pageBehind(false); if (!fromPaddle) button.focus(); }
        if (e.name === 'checkout.completed') { paying = true; completed(e.data.transaction_id); }
        else if (e.name === 'checkout.payment.initiated') paying = true; // too late to say nothing was charged
        else if (/^checkout\.payment\.(failed|error)$/.test(e.name)) paying = false;
        else if (e.name !== 'checkout.closed' && !paying) checkPlace(e.data);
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
    if (TERMS[picked].agree && !$('agreed').checked) {
      problem.textContent = 'Please tick the box above the button first, to agree that your plan renews by itself.';
      problem.hidden = false;
      $('agreed').focus();
      return;
    }
    problem.hidden = true;
    paying = false;
    var order = { items: [{ priceId: shop.prices[picked], quantity: 1 }] };
    // Paddle keeps this with the sale, as our record of when they agreed and to what.
    if (TERMS[picked].agree) order.customData = { renewal_agreed_at: new Date().toISOString(), renewal_agreed_to: TERMS[picked].agree };
    if (picked === 'lifetime' && early) order.discountId = shop.earlyAdopter;
    window.Paddle.Checkout.open(order);
  }

  setLifetimePrice();
  var wanted = TERMS.hasOwnProperty(params.get('plan')) ? params.get('plan') : 'yearly';
  document.querySelector('input[name="plan"][value="' + wanted + '"]').checked = true;
  document.querySelectorAll('input[name="plan"]').forEach(function (input) { input.addEventListener('change', changePlan); });
  $('agreed').checked = false; // Some browsers remember ticks when a page is reloaded.
  $('agreed').addEventListener('change', function () { problem.hidden = true; });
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
