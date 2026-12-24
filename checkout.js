// Buying camshape Pro: the buttons under Pricing open Paddle's checkout, then the thank-you page.
//
// On camshape.app it uses Paddle's live account; opened from a computer (localhost) it uses the sandbox,
// where no real money moves. The IDs here are public. They come from scripts/paddle-setup.mjs in the app's
// repo, which prints them. The buttons stay hidden until the live IDs are filled in and Pro is on sale.
//
// To try a real purchase before the sale starts, open https://camshape.app/#try-checkout
(function () {
  var SANDBOX = {
    token: 'test_f1e2cfec223591aed2e60db83c2',
    prices: {
      monthly: 'pri_01maaccg6ta91mnxdkajgzr41p',
      yearly: 'pri_01maaccgd05htr0rhpjhtx502z',
      lifetime: 'pri_01maaccgw1yb8ch63ney8c55r6'
    },
    earlyAdopter: 'dsc_01maacch4qz9zt9ehfvnzy6e8n'
  };
  var LIVE = { token: '', prices: { monthly: '', yearly: '', lifetime: '' }, earlyAdopter: '' };

  var SALE_STARTS = Date.parse('2027-01-12T07:00:00Z'); // Midnight in Utah, when the app starts to need Pro.
  var EARLY_ENDS = Date.parse('2027-04-13T06:00:00Z'); // The end of April 12 in Utah, when Paddle ends the discount.

  var testing = location.hostname === 'localhost';
  var shop = testing ? SANDBOX : LIVE;
  if (!shop.token) return;

  var loading;
  var buying = false;

  function onEvent(event) {
    // Not for a card change opened from one of Paddle's emails: only a purchase started here has a new key.
    if (event.name !== 'checkout.completed' || !buying) return;
    // Handed over in this tab only, so the purchase number is never in an address.
    try { sessionStorage.setItem('camshape-txn', event.data.transaction_id); } catch (e) { /* The key is emailed too. */ }
    location.assign('/thanks/');
  }

  /** Paddle's script loads only when it is needed, so visitors who don't buy never connect to Paddle. */
  function loadPaddle() {
    loading = loading || new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
      script.onload = function () {
        if (testing) window.Paddle.Environment.set('sandbox');
        window.Paddle.Initialize({ token: shop.token, eventCallback: onEvent });
        resolve(window.Paddle);
      };
      script.onerror = function () { loading = undefined; script.remove(); reject(new Error('blocked')); };
      document.head.append(script);
    });
    return loading;
  }

  function buy(plan, button) {
    var problem = document.getElementById('buy-problem');
    problem.hidden = true;
    button.disabled = true;
    loadPaddle().then(function (Paddle) {
      var order = {
        items: [{ priceId: shop.prices[plan], quantity: 1 }],
        settings: { displayMode: 'overlay', theme: 'light', variant: 'one-page', showAddDiscounts: false, allowDiscountRemoval: false }
      };
      if (plan === 'lifetime' && Date.now() < EARLY_ENDS) order.discountId = shop.earlyAdopter;
      buying = true;
      Paddle.Checkout.open(order);
    }).catch(function () { problem.hidden = false; }).then(function () { button.disabled = false; });
  }

  // Paddle's emails about a late payment or a new card link to this page with one of these in the address.
  // Its script then opens the right form by itself.
  if (/[?&](_ptxn|_pdlt)=/.test(location.search)) loadPaddle().catch(function () {});

  if (testing || Date.now() >= SALE_STARTS || location.hash === '#try-checkout') {
    document.querySelectorAll('[data-buy]').forEach(function (button) {
      button.addEventListener('click', function () { buy(button.dataset.buy, button); });
    });
    document.querySelectorAll('.buy').forEach(function (box) { box.hidden = false; });
  }
})();
