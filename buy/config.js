// Which Paddle account and license server the buy and thank-you pages use. Everything here is public.
// The IDs come from docs/paddle.md in the camshape repo; build/checkout.test.mjs checks them.
(function () {
  var live = {
    sandbox: false,
    token: 'live_141806e0aae001266fff0324823',
    prices: {
      monthly: 'pri_01mancjw6t3tpsm3wr0a02724y',
      yearly: 'pri_01mancjwdj4x4j4b94th3svszb',
      lifetime: 'pri_01mancjwhtmngnmkt9pkdrzfeg'
    },
    earlyAdopter: 'dsc_01mancjwtakjqcv5agc2pa8034',
    server: 'https://api.camshape.app'
  };
  // Pretend money. The test server answers only pages on http://localhost:8123.
  var test = {
    sandbox: true,
    token: 'test_f1e2cfec223591aed2e60db83c2',
    prices: {
      monthly: 'pri_01maaccg6ta91mnxdkajgzr41p',
      yearly: 'pri_01maaccgd05htr0rhpjhtx502z',
      lifetime: 'pri_01maaccgw1yb8ch63ney8c55r6'
    },
    earlyAdopter: 'dsc_01maacch4qz9zt9ehfvnzy6e8n',
    server: 'https://camshape-license-test.camshape-license-server.workers.dev'
  };
  // Any other address (a preview copy, say) gets neither, so it can't sell anything.
  window.camshapeShop = { 'camshape.app': live, 'www.camshape.app': live, localhost: test }[location.hostname] || null;
  // Where we sell Pro: the United States with its territories, which have country codes of their own (Puerto Rico,
  // Guam, the US Virgin Islands, American Samoa and the Northern Mariana Islands), and Canada, except Quebec (Canadian postal codes starting G, H or J).
  // An address Paddle hasn't given us yet is fine. Paddle has no setting for this, so the buy page checks.
  window.camshapeSellsTo = function (address) {
    if (!address || !address.country_code) return true;
    if (['US', 'PR', 'GU', 'VI', 'AS', 'MP'].indexOf(address.country_code) >= 0) return true;
    return address.country_code === 'CA' && !/^\s*[GHJ]/i.test(address.postal_code || '');
  };
  // Lifetime is $199 until the end of April 12, 2027 in Utah. Paddle ends the discount at the same moment.
  window.camshapeEarlyAdopterEnds = Date.parse('2027-04-13T06:00:00Z');
})();
