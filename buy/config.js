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
  // The countries Pro is sold in, as Paddle writes them. The terms of sale and the home page say the same.
  // The US territories have codes of their own: Puerto Rico, Guam, US Virgin Islands, American Samoa, Northern Marianas.
  window.camshapeSoldIn = ['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'CA'];
  // Quebec is left out for now: free trials and contracts have rules of their own there. Its postal codes start with G, H or J.
  window.camshapeSoldAt = function (address) {
    if (window.camshapeSoldIn.indexOf(address.country_code) === -1) return false;
    return address.country_code !== 'CA' ||
      !(/^\s*[GHJ]/i.test(address.postal_code || '') || /^\s*(QC|Qu[eé]bec)\s*$/i.test(address.region || ''));
  };
  // Lifetime is $199 until the end of April 12, 2027 in Utah. Paddle ends the discount at the same moment.
  window.camshapeEarlyAdopterEnds = Date.parse('2027-04-13T06:00:00Z');
})();
