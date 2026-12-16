// Start in the light lesson view unless the learner has chosen dark mode.
(function () {
  var saved = null
  try { saved = localStorage.getItem('sqlws.theme') } catch (e) {}
  var dark = saved === 'dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
