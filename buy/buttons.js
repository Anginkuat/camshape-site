// Shows the buy buttons under Pricing from January 12, 2027 (midnight in Utah, when the app starts to need Pro).
// Until then the plans say when they go on sale. On localhost the buttons always show, for testing.
(function () {
  var SALE_STARTS = Date.parse('2027-01-12T07:00:00Z');
  if (location.hostname !== 'localhost' && Date.now() < SALE_STARTS) return;
  document.querySelectorAll('[data-from-sale]').forEach(function (e) { e.hidden = false; });
  document.querySelectorAll('[data-until-sale]').forEach(function (e) { e.hidden = true; });
})();
