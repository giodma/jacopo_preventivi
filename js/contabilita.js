/* Sezione Contabilità: entrate/uscite mensili, riepilogo annuale e sincronizzazione da Preventivi */
(function () {
  var U = window.StudioUtils;
  var $ = U.$;
  var eur = U.eur;
  var round2 = U.round2;
  var parseAmount = U.parseAmount;

  var MN = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
  ];

  var CATS = [
    'Onorari clienti',
    'Affitto studio',
    'Software e abbonamenti',
    'Inarcassa',
    'INPS',
    'Imposte',
    'Telefono e internet',
    'Materiale e stampe',
    'Trasporti',
    'Formazione',
    'Altro'
  ];

  var now = new Date();
  var Y = now.getFullYear();
  var M = now.getMonth();
  var movs = [];
  var edit = null;
  var C = null;
  var UID = null;
  var ref = null;
  var unsub = null;

  function initCats() {
    var s = $('c-mc');
    s.innerHTML = '';
    [['', '— Nessuna —']]
      .concat(CATS.map(function (c) { return [c, c]; }))
      .concat([['__o', 'Altra categoria…']])
      .forEach(function (o) {
        var x = document.createElement('option');
        x.value = o[0];
        x.textContent = o[1];
        s.appendChild(x);
      });
    s.onchange = function () {
      $('c-mx').style.display = s.value === '__o' ? '' : 'none';
    };
  }

  function getCat() {
    var v = $('c-mc').value;
    return v === '__o' ? $('c-mx').value.trim() : v;
  }

  function setCat(c) {
    var s = $('c-mc');
    if (!c) {
      s.value = '';
    } else if (CATS.indexOf(c) >= 0) {
      s.value = c;
    } else {
      s.value = '__o';
      $('c-mx').value = c;
    }
    if (s.value !== '__o') $('c-mx').value = '';
    $('c-mx').style.display = s.value === '__o' ? '' : 'none';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function loc() {
    try { localStorage.setItem('ct' + Y, JSON.stringify(movs)); } catch (e) {}
  }

  function save() {
    loc();
    if (ref) ref.set({ m: movs }).catch(function () {});
  }

  function load() {
    try { movs = JSON.parse(localStorage.getItem('ct' + Y) || '[]'); } catch (e) { movs = []; }
    if (!Array.isArray(movs)) movs = [];
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    ref = null;
    render();
    if (!C || !UID) return;
    var r = C.doc('data/users/' + UID + '/ct' + Y);
    var first = true;
    unsub = r.onSnapshot(function (sn) {
      if (first) {
        first = false;
        ref = r;
        $('c-st').textContent = 'Sincronizzato sui tuoi dispositivi';
        if (sn.exists) {
          movs = sn.data().m || [];
        } else if (movs.length) {
          r.set({ m: movs }).catch(function () {});
        }
      } else if (sn.exists) {
        movs = sn.data().m || [];
      }
      loc();
      render();
    }, function () {
      $('c-st').textContent = 'Solo su questo dispositivo';
    });
  }

  function mi(m) {
    return +m.d.slice(5, 7) - 1;
  }

  function sum(arr) {
    var i = 0, o = 0;
    arr.forEach(function (m) {
      if (m.t === 'in') i += m.a;
      else o += m.a;
    });
    return [i, o];
  }

  function ds(m) {
    return m.d.slice(8, 10) + '/' + m.d.slice(5, 7);
  }

  function defDate() {
    var n = new Date();
    if (n.getFullYear() === Y && n.getMonth() === M) {
      return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    }
    return Y + '-' + String(M + 1).padStart(2, '0') + '-01';
  }

  function render() {
    $('c-ya').value = Y;
    var b = $('c-mon');
    b.innerHTML = '';
    MN.forEach(function (n, i) {
      var hasMovs = movs.some(function (m) { return mi(m) === i; });
      var x = el('button', (i === M ? 'on ' : '') + (hasMovs ? 'has' : ''), n.slice(0, 3));
      x.onclick = function () { M = i; cancel(); render(); };
      b.appendChild(x);
    });

    var mm = movs
      .filter(function (m) { return mi(m) === M; })
      .sort(function (a, b2) { return a.d < b2.d ? 1 : a.d > b2.d ? -1 : (b2.ts || 0) - (a.ts || 0); });

    $('c-mt').textContent = MN[M] + ' ' + Y;
    var s = sum(mm);
    var t = $('c-tt');
    t.innerHTML = '';
    [
      ['Entrate', s[0], 'ok'],
      ['Uscite', s[1], 'm'],
      ['Saldo del mese', s[0] - s[1], 't']
    ].forEach(function (r) {
      var w = el('div', 'row ' + r[2]);
      w.appendChild(el('span', null, r[0]));
      w.appendChild(el('span', null, eur.format(r[1])));
      t.appendChild(w);
    });

    var l = $('c-ls');
    l.innerHTML = '';
    if (!mm.length) l.appendChild(el('p', 'note', 'Nessun movimento in questo mese.'));
    mm.forEach(function (m) {
      var r = el('div', 'mv');
      r.appendChild(el('div', 'd', ds(m)));
      var c = el('div');
      c.appendChild(el('div', null, m.n || '—'));
      var ct = (m.c || '') + (m.pv ? (m.c ? ' · ' : '') + 'da preventivo ' + m.pn : '');
      if (ct) c.appendChild(el('div', 'c', ct));
      r.appendChild(c);
      r.appendChild(el('div', 'a ' + m.t, (m.t === 'in' ? '+' : '−') + eur.format(m.a)));
      var a = el('div', 'act');
      var eBtn = el('button', 'btn sm', 'Modifica');
      var dBtn = el('button', 'btn sm dng', 'Elimina');
      eBtn.onclick = function () { startEdit(m); };
      dBtn.onclick = function () {
        if (confirm('Eliminare questo movimento?')) {
          movs = movs.filter(function (x) { return x.id !== m.id; });
          if (edit === m.id) cancel();
          save();
          render();
        }
      };
      a.appendChild(eBtn);
      a.appendChild(dBtn);
      r.appendChild(a);
      l.appendChild(r);
    });

    var yt = $('c-yt');
    yt.innerHTML = '';
    var h = el('tr');
    ['Mese', 'Entrate', 'Uscite', 'Saldo'].forEach(function (x) { h.appendChild(el('th', null, x)); });
    yt.appendChild(h);

    var T = [0, 0];
    MN.forEach(function (n, i) {
      var q = sum(movs.filter(function (m) { return mi(m) === i; }));
      T[0] += q[0];
      T[1] += q[1];
      var r = el('tr');
      [n, eur.format(q[0]), eur.format(q[1]), eur.format(q[0] - q[1])].forEach(function (x) {
        r.appendChild(el('td', null, x));
      });
      yt.appendChild(r);
    });

    var trTot = el('tr', 'tot');
    ['Totale', eur.format(T[0]), eur.format(T[1]), eur.format(T[0] - T[1])].forEach(function (x) {
      trTot.appendChild(el('td', null, x));
    });
    yt.appendChild(trTot);

    if (!edit && !$('c-md').value) $('c-md').value = defDate();
  }

  function startEdit(m) {
    edit = m.id;
    $('c-ft').textContent = 'Modifica movimento';
    $('c-ad').textContent = 'Salva modifica';
    $('c-ca').style.display = '';
    $('c-mt2').value = m.t;
    $('c-md').value = m.d;
    $('c-ma').value = String(m.a).replace('.', ',');
    setCat(m.c || '');
    $('c-mn').value = m.n || '';
    $('c-fm').scrollIntoView({ behavior: 'smooth' });
  }

  function cancel() {
    edit = null;
    $('c-ft').textContent = 'Nuovo movimento';
    $('c-ad').textContent = 'Aggiungi';
    $('c-ca').style.display = 'none';
    $('c-ma').value = '';
    $('c-mn').value = '';
    setCat('');
    $('c-md').value = defDate();
    $('c-er').textContent = '';
  }

  function yearsList() {
    var ys = [Y];
    try {
      Object.keys(localStorage).forEach(function (k) {
        var m = /^ct(\d{4})$/.exec(k);
        if (m && +m[1] !== Y) ys.push(+m[1]);
      });
    } catch (e) {}
    return ys;
  }

  function onYear(y, fn) {
    if (y === Y) {
      var ch = fn(movs);
      if (ch) { save(); render(); }
      return ch;
    }
    var a = [];
    try { a = JSON.parse(localStorage.getItem('ct' + y) || '[]'); } catch (e) {}
    if (!Array.isArray(a)) a = [];
    var ch2 = fn(a);
    if (ch2) {
      try { localStorage.setItem('ct' + y, JSON.stringify(a)); } catch (e) {}
      if (C && UID) C.doc('data/users/' + UID + '/ct' + y).set({ m: a }).catch(function () {});
    }
    return ch2;
  }

  $('c-ca').onclick = function () { cancel(); };

  $('c-ad').onclick = function () {
    var a = parseAmount($('c-ma').value);
    var d = $('c-md').value;
    if (!(a > 0)) {
      $('c-er').textContent = 'Inserisci un importo valido.';
      return;
    }
    if (!d) {
      $('c-er').textContent = 'Inserisci la data.';
      return;
    }
    if (+d.slice(0, 4) !== Y) {
      $('c-er').textContent = 'La data deve essere del ' + Y + '. Per un altro anno cambia prima l’anno in alto.';
      return;
    }
    var o = {
      t: $('c-mt2').value,
      d: d,
      a: round2(a),
      c: getCat(),
      n: $('c-mn').value.trim(),
      ts: Date.now()
    };
    if (edit) {
      var idx = movs.findIndex(function (x) { return x.id === edit; });
      o.id = edit;
      if (idx >= 0) {
        if (movs[idx].pv) {
          o.pv = movs[idx].pv;
          o.pn = movs[idx].pn;
          o.k = movs[idx].k;
          o.man = 1;
        }
        movs[idx] = o;
      } else {
        movs.push(o);
      }
    } else {
      o.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      movs.push(o);
    }
    M = mi(o);
    save();
    cancel();
    render();
  };

  $('c-ya').onchange = function () {
    var v = +$('c-ya').value;
    if (v > 2000 && v < 2100 && v !== Y) {
      Y = v;
      cancel();
      load();
    }
  };

  /**
   * Sincronizza automaticamente in Contabilità un preventivo quando raggiunge
   * lo stato "Saldato" o "Fattura consegnata" (st >= 3, criterio di cassa).
   */
  window.studioSync = function (o, x, prev) {
    if (!x) return '';
    var acc = (o.st || 0) >= 3;
    var was = (prev || 0) >= 3;
    var P = o.num || '';
    var prevCat = x.prevCat || 'INPS';
    var prevLbl = x.prevLbl || 'INPS';

    var items = [
      ['in', 'in', round2(o.tot - (x.an || 0)), 'Onorari clienti', 'Preventivo ' + P + ' – ' + (o.cli || '')],
      ['cap', 'out', round2(x.ig), 'Inarcassa', 'Inarcassa integrativo da versare – prev. ' + P],
      ['inps', 'out', round2(x.inps), prevCat, prevLbl + ' da accantonare – prev. ' + P],
      ['imp', 'out', round2(x.imp), 'Imposte', 'Imposta sostitutiva da accantonare – prev. ' + P],
      ['iva', 'out', round2(x.iva), 'Imposte', 'IVA da versare – prev. ' + P],
      ['bol', 'out', round2(x.bo), 'Imposte', 'Marca da bollo – prev. ' + P]
    ];

    var today = new Date();
    var todayStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');

    if (acc && !was) {
      var cnt = 0;
      onYear(today.getFullYear(), function (a) {
        items.forEach(function (e) {
          if (!(e[2] > 0)) return;
          if (a.some(function (m) { return m.pv === o.id && m.k === e[0]; })) return;
          a.push({
            id: 'a' + o.id + e[0],
            t: e[1],
            d: todayStr,
            a: e[2],
            c: e[3],
            n: e[4],
            ts: Date.now(),
            pv: o.id,
            pn: P,
            k: e[0]
          });
          if (e[1] === 'out') cnt++;
        });
        return true;
      });
      return 'Inseriti in Contabilità: entrata ' + eur.format(round2(o.tot - (x.an || 0))) + ' e ' + cnt + ' uscite (Inarcassa, ' + prevLbl + ', imposte).';
    }

    if (acc && was) {
      var up = 0;
      var targetYear = null;
      var refDate = todayStr;

      yearsList().forEach(function (y) {
        onYear(y, function (a) {
          var ch = false;
          var existingKeys = {};
          var hasAnyForPv = false;

          for (var i = a.length - 1; i >= 0; i--) {
            var m = a[i];
            if (m.pv !== o.id) continue;
            hasAnyForPv = true;
            if (m.k === 'in') refDate = m.d;
            existingKeys[m.k] = true;
            if (m.man) continue;
            var e = items.filter(function (z) { return z[0] === m.k; })[0];
            if (!e) continue;
            if (!(e[2] > 0)) {
              a.splice(i, 1);
              ch = true;
              up++;
            } else if (m.a !== e[2] || m.n !== e[4] || m.c !== e[3]) {
              m.a = e[2];
              m.c = e[3];
              m.n = e[4];
              ch = true;
              up++;
            }
          }

          /* Aggiunge eventuali nuove voci diventate > 0 dopo la prima registrazione */
          if (hasAnyForPv) {
            targetYear = y;
            items.forEach(function (e) {
              if (e[2] > 0 && !existingKeys[e[0]]) {
                a.push({
                  id: 'a' + o.id + e[0],
                  t: e[1],
                  d: refDate,
                  a: e[2],
                  c: e[3],
                  n: e[4],
                  ts: Date.now(),
                  pv: o.id,
                  pn: P,
                  k: e[0]
                });
                ch = true;
                up++;
              }
            });
          }
          return ch;
        });
      });

      /* Se il preventivo era già saldato ma mancava del tutto in contabilità, inseriscilo ora */
      if (targetYear === null) {
        return window.studioSync(o, x, 0);
      }
      return up ? 'Importi aggiornati in Contabilità.' : '';
    }

    if (!acc && was) {
      var rm = window.studioSyncRemove(o.id);
      return rm ? 'Tolti dalla Contabilità i movimenti automatici.' : '';
    }

    return '';
  };

  /**
   * Rimuove da tutti gli anni i movimenti automatici (non modificati a mano) di un preventivo.
   */
  window.studioSyncRemove = function (pvId) {
    var rm = 0;
    yearsList().forEach(function (y) {
      onYear(y, function (a) {
        var ch = false;
        for (var i = a.length - 1; i >= 0; i--) {
          if (a[i].pv === pvId && !a[i].man) {
            a.splice(i, 1);
            ch = true;
            rm++;
          }
        }
        return ch;
      });
    });
    return rm;
  };

  window.addEventListener('studio:reload', function () {
    cancel();
    load();
  });

  initCats();
  $('c-md').value = defDate();
  load();

  (async function () {
    try {
      var c = await claude.use('db');
      var u = await claude.use('user');
      if (!c || !u) return;
      var id = await u.id();
      if (!id) return;
      C = c;
      UID = id;
      load();
    } catch (e) {}
  })();
})();
