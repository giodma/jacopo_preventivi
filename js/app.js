/* Navigazione tra sezioni, tema chiaro/scuro e registrazione Service Worker */
(function () {
  var $ = window.StudioUtils.$;

  function show(section) {
    if (section !== 'contabilita') section = 'preventivi';
    $('sec-prev').hidden = section !== 'preventivi';
    $('sec-cont').hidden = section !== 'contabilita';
    document.querySelectorAll('.snav button[data-s]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.s === section);
    });
    try { localStorage.setItem('sec', section); } catch (e) {}
    if (location.hash !== '#' + section) {
      try { history.replaceState(null, '', '#' + section); } catch (e) {}
    }
    window.scrollTo(0, 0);
  }

  document.querySelectorAll('.snav button[data-s]').forEach(function (b) {
    b.onclick = function () { show(b.dataset.s); };
  });

  $('tm2').onclick = function () {
    var tm = $('tm');
    if (tm) tm.click();
  };

  window.addEventListener('hashchange', function () {
    show(location.hash.slice(1));
  });

  var initial = location.hash.slice(1);
  if (!initial) {
    try { initial = localStorage.getItem('sec'); } catch (e) {}
  }
  show(initial || 'preventivi');

  /* Registrazione Service Worker per uso offline (solo su http/https) */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
