/* Navigazione tra sezioni, rilevamento Smartphone/Desktop e registrazione Service Worker */
(function () {
  var U = window.StudioUtils;
  var $ = U.$;

  /* ---------------------------------------------------------
     Rilevamento dispositivo (Smartphone vs Desktop) + Override
     --------------------------------------------------------- */
  var mqWide = window.matchMedia('(min-width: 960px)');
  var mqFine = window.matchMedia('(pointer: fine)');
  var devPref = 'auto';
  try {
    var saved = localStorage.getItem('deviceMode');
    if (saved === 'mobile' || saved === 'desktop' || saved === 'auto') devPref = saved;
  } catch (e) {}

  function detectDevice() {
    /* Desktop se schermo largo (>= 960px) oppure puntatore fine su viewport medio-largo (>= 820px) */
    if (mqWide.matches) return 'desktop';
    if (mqFine.matches && window.innerWidth >= 820) return 'desktop';
    return 'mobile';
  }

  function applyDevice(notify) {
    var effective = devPref === 'auto' ? detectDevice() : devPref;
    document.documentElement.setAttribute('data-device', effective);
    document.documentElement.setAttribute('data-device-pref', devPref);

    var btn = $('dev-btn');
    if (btn) {
      if (devPref === 'auto') {
        btn.textContent = (effective === 'desktop' ? '🖥' : '📱') + ' Auto';
        btn.title = 'Vista automatica (' + (effective === 'desktop' ? 'Desktop' : 'Smartphone') + '). Tocca per cambiare.';
      } else if (devPref === 'desktop') {
        btn.textContent = '🖥 Desktop';
        btn.title = 'Vista Desktop forzata. Tocca per cambiare.';
      } else {
        btn.textContent = '📱 Mobile';
        btn.title = 'Vista Smartphone forzata. Tocca per cambiare.';
      }
    }

    if (notify) {
      var label = devPref === 'auto'
        ? 'Vista automatica (' + (effective === 'desktop' ? 'Desktop' : 'Smartphone') + ')'
        : (devPref === 'desktop' ? 'Vista Desktop attivata' : 'Vista Smartphone attivata');
      U.msg(label + '.');
    }
  }

  var devBtn = $('dev-btn');
  if (devBtn) {
    devBtn.onclick = function () {
      var order = ['auto', 'desktop', 'mobile'];
      devPref = order[(order.indexOf(devPref) + 1) % order.length];
      try { localStorage.setItem('deviceMode', devPref); } catch (e) {}
      applyDevice(true);
    };
  }

  if (mqWide.addEventListener) {
    mqWide.addEventListener('change', function () { applyDevice(false); });
    mqFine.addEventListener('change', function () { applyDevice(false); });
  }
  window.addEventListener('resize', function () {
    if (devPref === 'auto') applyDevice(false);
  });
  applyDevice(false);

  /* ---------------------------------------------------------
     Navigazione tra sezioni (Preventivi / Contabilità)
     --------------------------------------------------------- */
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
