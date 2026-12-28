/* Utility condivise tra Preventivi e Contabilità */
(function () {
  var toastTimer = null;
  var logoDataUriCache = null;

  function $(id) {
    return document.getElementById(id);
  }

  var eur = new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: 'always'
  });

  function round2(v) {
    return Math.round((Number(v) || 0) * 100) / 100;
  }

  /**
   * Converte una stringa di importo in numero gestendo sia il formato italiano
   * ("1.250,50", "150,50") sia il punto decimale ("150.50", "1250.5").
   */
  function parseAmount(raw) {
    if (typeof raw === 'number') return isFinite(raw) ? raw : NaN;
    var s = String(raw == null ? '' : raw).replace(/[€\s\u00a0]/g, '');
    if (!s) return NaN;

    var hasComma = s.indexOf(',') >= 0;
    var hasDot = s.indexOf('.') >= 0;

    if (hasComma && hasDot) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (hasComma) {
      s = s.replace(',', '.');
    } else if (hasDot) {
      var parts = s.split('.');
      if (parts.length > 2) {
        s = s.replace(/\./g, '');
      } else if (parts[1].length === 3 && /^\d+$/.test(parts[0]) && parts[0].length > 0 && parts[0] !== '0') {
        /* Es. "1.500" -> separatore migliaia */
        s = parts[0] + parts[1];
      }
      /* Altrimenti es. "150.50", "150.5", "0.250" -> decimale */
    }

    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fx(t) {
    return 'EUR ' + String(t).replace(/[\s\u00a0]*€[\s\u00a0]*/, '').trim();
  }

  function msg(text, kind) {
    var m = $('msg');
    if (!m) return;
    var suffix = (text && kind !== 'err' && window.__sy && Date.now() - window.__syt < 12000)
      ? ' ' + window.__sy
      : '';
    m.textContent = (text || '') + suffix;
    m.className = 'toast noprint' + (text ? ' on' : '') + (kind === 'err' ? ' err' : '');
    m.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    clearTimeout(toastTimer);
    if (text && kind !== 'err') {
      toastTimer = setTimeout(function () {
        m.className = 'toast noprint';
      }, 9000);
    }
  }

  function fail(where, err) {
    try { console.error(where, err); } catch (x) {}
    msg(where + (err && err.message ? ' (' + err.message + ')' : ''), 'err');
  }

  function guard(fn, label) {
    return function () {
      try {
        var r = fn.apply(this, arguments);
        if (r && typeof r.catch === 'function') {
          r.catch(function (e) { fail(label, e); });
        }
        return r;
      } catch (e) {
        fail(label, e);
      }
    };
  }

  /**
   * Carica logo.png una sola volta come Data URI (usato da jsPDF e stampa HTML).
   * Ritorna null se non caricabile (es. file:// senza CORS): jsPDF usa il fallback vettoriale.
   */
  async function getLogoDataUri() {
    if (logoDataUriCache) return logoDataUriCache;
    try {
      var res = await fetch('logo.png');
      if (!res.ok) return null;
      var blob = await res.blob();
      logoDataUriCache = await new Promise(function (resolve) {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = function () { resolve(null); };
        fr.readAsDataURL(blob);
      });
      return logoDataUriCache;
    } catch (e) {
      return null;
    }
  }

  function getLogoDataUriSync() {
    return logoDataUriCache;
  }

  /* Precarica logo.png all'avvio per consentire stampa/condivisione sincrona su mobile */
  getLogoDataUri();

  window.StudioUtils = {
    $: $,
    eur: eur,
    round2: round2,
    parseAmount: parseAmount,
    esc: esc,
    fx: fx,
    msg: msg,
    fail: fail,
    guard: guard,
    getLogoDataUri: getLogoDataUri,
    getLogoDataUriSync: getLogoDataUriSync
  };
})();
