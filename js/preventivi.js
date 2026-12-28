/* Sezione Preventivi e Proforma: listino, calcoli, stampa/PDF, riepilogo annuale e backup JSON */
(function () {
  var U = window.StudioUtils;
  var $ = U.$;
  var eur = U.eur;
  var round2 = U.round2;
  var parseAmount = U.parseAmount;
  var esc = U.esc;
  var fx = U.fx;
  var msg = U.msg;
  var fail = U.fail;
  var guard = U.guard;

  var DEF = [
    ['Sopralluogo e rilievo', 150],
    ['CILA', 800],
    ['SCIA', 1000],
    ['Apertura attività commerciale', 1200],
    ['Pratica insegna', 500],
    ['Struttura extra ricettiva', 1500],
    ['Progetto di arredo', 2500],
    ['Direzione lavori', 1500]
  ];

  var CASSA_META = {
    inps: { lbl: 'INPS', cat: 'INPS', rate: 24 },
    inarcassa: { lbl: 'Inarcassa soggettivo', cat: 'Inarcassa', rate: 14.5 },
    custom: { lbl: 'Contributi previdenziali', cat: 'INPS', rate: null }
  };

  var STS = ['Bozza', 'Proforma inviato', 'Firmato', 'Saldato', 'Fattura consegnata'];
  var PREF_FIELDS = ['cap', 'ivp', 'imp', 'cf', 'inps', 'cassa', 'rvp', 'sn', 'sq', 'sp', 'sb', 'so'];
  var DEFAULT_PREF_FIELDS = ['vd', 'ncd'];

  var lis = DEF.map(function (v) { return [v[0], v[1]]; });
  var dbDoc = null;
  var OM = {};
  var ON = [];
  var ANT = {};
  var LT = 0;
  var LC = 0;
  var cur = {};
  var col = null;
  var AS = null;
  var list = [];
  var store = {};
  var dirty = false;
  var defVd = 30;
  var defNcd = '';

  function cassaInfo() {
    var k = ($('cassa') && $('cassa').value) || 'inps';
    return CASSA_META[k] || CASSA_META.inps;
  }

  function ordineText() {
    var v = ($('so') ? $('so').value : '').trim();
    if (!v) return '';
    if (/^ordine/i.test(v)) return v;
    var prefix = 'Ordine degli Architetti P.P.C. di Roma e Provincia';
    return /^(n\.?|num\.?|iscriz)/i.test(v) ? prefix + ' · ' + v : prefix + ' · n. ' + v;
  }

  function N(id) {
    var el = $(id);
    return el ? (parseFloat(el.value) || 0) : 0;
  }

  function R(label, value, cls) {
    return '<div class="row' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><span>' + value + '</span></div>';
  }

  function setDirty(v) {
    dirty = !!v;
  }

  function confirmDiscard() {
    if (!dirty) return true;
    return confirm('Hai modifiche non salvate nel preventivo corrente. Vuoi continuare e perderle?');
  }

  function updateCloudUi() {
    var isCloud = !!col;
    var attBox = $('att-box');
    var hasExistingAtt = !!(cur.sid || (cur.att && cur.att.length));
    if (attBox) {
      attBox.hidden = !AS && !hasExistingAtt;
    }
    var sn = $('sync-note');
    if (sn) {
      sn.textContent = isCloud
        ? 'Preventivi, allegati e impostazioni sono sincronizzati online sul tuo account. La copia di sicurezza (file JSON) contiene preventivi, impostazioni e contabilità; i file allegati restano online.'
        : 'I dati sono salvati solo nel browser di questo dispositivo. Scarica periodicamente una copia di sicurezza (file JSON) per non perderli o per trasferirli su un altro dispositivo tramite «Ripristina copia».';
    }
  }

  function pack() {
    var o = {
      v: 3,
      items: lis.map(function (v) { return { n: v[0], p: v[1] }; }),
      iv: $('iv').checked,
      bo: true,
      ded: $('ded').checked,
      rv: $('rv').checked,
      vd: defVd,
      ncd: defNcd,
      onm: Object.keys(OM).map(function (k) { return { k: k, v: OM[k] }; })
    };
    PREF_FIELDS.forEach(function (k) {
      if ($(k)) o[k] = $(k).value;
    });
    return o;
  }

  function apply(p) {
    if (!p) return;
    if (Array.isArray(p.items)) {
      lis = p.items.map(function (v) { return [String(v.n), Number(v.p) || 0]; });
    }
    if (Array.isArray(p.onm)) {
      OM = {};
      p.onm.forEach(function (e) { OM[String(e.k)] = (e.v || []).map(String); });
    }
    PREF_FIELDS.forEach(function (k) {
      if (p[k] != null && $(k) && (k !== 'inps' || p.v >= 2)) {
        $(k).value = p[k];
      }
    });
    if (p.vd != null) {
      defVd = p.vd;
      if (!cur.id) $('vd').value = p.vd;
    }
    if (p.ncd != null) {
      defNcd = p.ncd;
      if (!cur.id) $('ncd').value = p.ncd;
    }
    ['iv', 'ded', 'rv'].forEach(function (k) {
      if (typeof p[k] === 'boolean' && $(k)) $(k).checked = p[k];
    });
    drawL();
    calc();
  }

  function savePrefs() {
    var o = pack();
    try { localStorage.setItem('prefs', JSON.stringify(o)); } catch (e) {}
    if (dbDoc) dbDoc.set(o).catch(function () {});
  }

  function drawL() {
    var c = $('chips');
    c.innerHTML = '';
    lis.forEach(function (v, i) {
      var w = document.createElement('span');
      w.className = 'chip';
      var a = document.createElement('button');
      a.textContent = v[0] + ' · ' + eur.format(v[1]);
      a.onclick = function () { addRow(v[0], 1, v[1]); setDirty(true); };
      var x = document.createElement('button');
      x.className = 'x';
      x.textContent = '×';
      x.title = 'Togli dal listino';
      x.setAttribute('aria-label', 'Togli dal listino');
      x.onclick = function () { lis.splice(i, 1); drawL(); savePrefs(); };
      w.appendChild(a);
      w.appendChild(x);
      c.appendChild(w);
    });
  }

  function addRow(d, q, p) {
    var r = document.createElement('div');
    r.className = 'item';
    r.innerHTML =
      '<div class="d"><label>Descrizione</label><input class="rd"></div>' +
      '<div><label>Quantità</label><input class="rq" type="number" min="0" step="any"></div>' +
      '<div><label>Prezzo €</label><input class="rp" type="number" min="0" step="any"></div>' +
      '<div class="tot">€ 0,00</div>' +
      '<div class="act"><button class="btn sm" data-a="l">Salva nel listino</button><button class="btn sm dng" data-a="r">Elimina</button></div>';
    r.querySelector('.rd').value = d || '';
    r.querySelector('.rq').value = q == null ? 1 : q;
    r.querySelector('.rp').value = p === 0 ? 0 : (p || '');
    r.addEventListener('input', function () { setDirty(true); calc(); });
    r.querySelector('[data-a=r]').onclick = function () { r.remove(); setDirty(true); calc(); };
    r.querySelector('[data-a=l]').onclick = function () {
      var n = r.querySelector('.rd').value.trim();
      var pr = parseFloat(r.querySelector('.rp').value) || 0;
      if (!n) return;
      var k = lis.findIndex(function (v) { return v[0] === n; });
      if (k >= 0) lis[k][1] = pr;
      else lis.push([n, pr]);
      drawL();
      savePrefs();
      msg('Voce salvata nel listino.');
    };
    $('items').appendChild(r);
    calc();
  }

  function calc() {
    var bn = $('bn');
    if (bn) bn.textContent = [$('sn').value, $('sq').value].filter(Boolean).join(' · ');

    var im = 0;
    document.querySelectorAll('.item').forEach(function (r) {
      var t = (parseFloat(r.querySelector('.rq').value) || 0) * (parseFloat(r.querySelector('.rp').value) || 0);
      r.querySelector('.tot').textContent = eur.format(t);
      im += t;
    });

    var sc = im * N('sc') / 100;
    var b = im - sc;
    var ig = b * N('cap') / 100;
    var rv = $('rv').checked ? b * N('rvp') / 100 : 0;
    var ivaOn = $('iv').checked;
    var iva = ivaOn ? (b + ig + rv) * N('ivp') / 100 : 0;

    /* Marca da bollo € 2 applicata automaticamente senza IVA oltre € 77,47 */
    var bolloBase = b + ig + rv;
    var bo = (!ivaOn && bolloBase > 77.47) ? 2 : 0;
    var boHint = $('bo-hint');
    if (boHint) {
      boHint.hidden = ivaOn;
      if (!ivaOn) {
        boHint.textContent = bo
          ? 'Marca da bollo € 2,00 applicata automaticamente (importo senza IVA oltre € 77,47).'
          : 'Marca da bollo € 2,00 non dovuta: si applica in automatico oltre € 77,47 (senza IVA).';
      }
    }

    var an = 0;
    ON.forEach(function (t) { if (ANT[t] > 0) an += ANT[t]; });
    var tot = b + ig + rv + iva + bo + an;
    LT = tot;
    var mobTot = $('mob-tot');
    if (mobTot) mobTot.textContent = eur.format(tot);
    sug();
    yr();

    $('sum').innerHTML =
      R('Compensi', eur.format(im)) +
      (sc ? R('Sconto', eur.format(-sc)) : '') +
      R('Contributo integrativo Inarcassa ' + N('cap') + '%', eur.format(ig)) +
      (rv ? R('Rivalsa INPS ' + N('rvp') + '%', eur.format(rv)) : '') +
      (ivaOn ? R('IVA ' + N('ivp') + '%', eur.format(iva)) : '') +
      (bo ? R('Marca da bollo', eur.format(bo)) : '') +
      (an ? R('Oneri anticipati per conto del cliente (art. 15 DPR 633/72, esclusi da base imponibile)', eur.format(an)) : '') +
      R('Totale da pagare', eur.format(tot), 't');

    $('regn').style.display = ivaOn ? 'none' : 'block';

    var gr = b + rv;
    LC = gr;
    var ci = cassaInfo();
    var base = gr * N('cf') / 100;
    var prevAmt = base * N('inps') / 100;
    var bi = $('ded').checked ? Math.max(0, base - prevAmt) : base;
    var imp = bi * N('imp') / 100;
    var net = gr - prevAmt - imp;

    $('mine').innerHTML =
      R('Il cliente ti paga', eur.format(tot)) +
      R('− Inarcassa (integrativo)', eur.format(-ig), 'm') +
      (an ? R('− Oneri che paghi per conto del cliente (art. 15)', eur.format(-an), 'm') : '') +
      (bo ? R('− Bollo da versare', eur.format(-bo), 'm') : '') +
      (ivaOn ? R('− IVA da versare', eur.format(-iva), 'm') : '') +
      R(rv ? '= Tuo compenso, con rivalsa INPS' : '= Tuo compenso', eur.format(gr)) +
      R('− ' + ci.lbl + ' (' + N('inps') + '%) su ' + eur.format(base), eur.format(-prevAmt), 'm') +
      R('− Imposta ' + N('imp') + '% su ' + eur.format(bi), eur.format(-imp), 'm') +
      R('Ti resta netto', eur.format(net), 't ok') +
      R('Da mettere da parte', eur.format(prevAmt + imp), 'm');

    window.LX = {
      an: an,
      tot: tot,
      ig: ig,
      bo: bo,
      iva: iva,
      inps: prevAmt,
      imp: imp,
      net: net,
      prevCat: ci.cat,
      prevLbl: ci.lbl
    };
  }

  function setCur() {
    $('ttl').textContent = cur.num ? 'Preventivo n. ' + cur.num : 'Preventivo';
    $('stt').value = cur.st || 0;
    var f = $('fln');
    f.textContent = '';
    if (cur.sid) {
      var a = document.createElement('a');
      a.href = '/_blob/' + cur.sid;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Apri il proforma firmato: ' + (cur.sname || 'file');
      f.appendChild(a);
    } else {
      f.textContent = AS ? 'Nessun file caricato. Salva il preventivo, poi carica il proforma firmato.' : '';
    }
    drawAtt();
    updateCloudUi();
  }

  function body() {
    var rows = [];
    document.querySelectorAll('.item').forEach(function (r) {
      rows.push({
        d: r.querySelector('.rd').value,
        q: parseFloat(r.querySelector('.rq').value) || 0,
        p: parseFloat(r.querySelector('.rp').value) || 0
      });
    });
    var antObj = {};
    ON.forEach(function (t) { if (ANT[t] > 0) antObj[t] = ANT[t]; });
    return {
      id: cur.id,
      num: cur.num,
      cli: $('cli').value,
      tp: $('ctp').value,
      cpi: $('cpi').value,
      cfi: $('cfi').value.toUpperCase(),
      cad: $('cad').value,
      csd: $('csd').value,
      rv: $('rv').checked,
      rvp: N('rvp'),
      ogg: $('ogg').value,
      dat: $('dat').value,
      sc: N('sc'),
      rows: rows,
      cap: N('cap'),
      ivp: N('ivp'),
      iv: $('iv').checked,
      bo: !!(window.LX && window.LX.bo > 0),
      st: +$('stt').value,
      sid: cur.sid || '',
      sname: cur.sname || '',
      att: (cur.att || []),
      tot: LT,
      cmp: LC,
      vd: N('vd'),
      ncd: $('ncd').value,
      onr: ON.slice(),
      ant: antObj,
      ts: Date.now()
    };
  }

  function nextNum() {
    var datVal = $('dat').value;
    var y = datVal ? +datVal.slice(0, 4) : new Date().getFullYear();
    var m = 0;
    list.forEach(function (x) {
      var p = String(x.num || '').split('-');
      if (+p[0] === y) m = Math.max(m, parseInt(p[1], 10) || 0);
    });
    return y + '-' + String(m + 1).padStart(3, '0');
  }

  function loadStore() {
    try { store = JSON.parse(localStorage.getItem('pv') || '{}'); } catch (e) { store = {}; }
    if (!store || typeof store !== 'object' || Array.isArray(store)) store = {};
  }

  function persist() {
    try { localStorage.setItem('pv', JSON.stringify(store)); return true; } catch (e) { return false; }
  }

  function refreshList() {
    list = Object.keys(store)
      .map(function (k) { return store[k]; })
      .sort(function (a, b) { return String(b.num).localeCompare(String(a.num)); });
    drawList();
    yr();
  }

  function badName(v) {
    return /[^A-Za-zÀ-ÖØ-öø-ÿ\s'’\-]/.test(v);
  }

  function capName(v) {
    return v.toLowerCase().replace(/(^|[\s'’\-])([a-zà-ÿ])/g, function (m, a, b) {
      return a + b.toUpperCase();
    });
  }

  function vName() {
    var el = $('cli'), h = $('clih');
    var b = $('ctp').value === 'pf' && badName(el.value);
    el.classList.toggle('bad', b);
    el.setAttribute('aria-invalid', b ? 'true' : 'false');
    h.textContent = b ? 'Nel nome e cognome non sono ammessi numeri o simboli (solo lettere, spazi, apostrofo e trattino).' : '';
    h.classList.toggle('on', b);
    return !b;
  }

  function vCf(blur) {
    var el = $('cfi'), h = $('cfih');
    var raw = el.value, up = raw.toUpperCase();
    var clean = up.replace(/[^A-Z0-9]/g, '');
    var stripped = clean !== up;
    var c = el.selectionStart;
    if (clean !== raw) {
      el.value = clean;
      try {
        var k = Math.max(0, (c == null ? clean.length : c) - (raw.length - clean.length));
        el.setSelectionRange(k, k);
      } catch (e) {}
    }
    var t = $('ctp').value, n = clean.length, m = '';
    if (stripped) {
      m = 'Solo lettere e numeri: spazi e simboli non sono ammessi.';
    } else if (blur && n && ((t === 'pf' && n !== 16) || (t !== 'pf' && n !== 11 && n !== 16))) {
      m = 'Il codice fiscale ha ' + n + ' caratteri (atteso: ' + (t === 'pf' ? '16' : '11 o 16') + ').';
    }
    el.classList.toggle('bad', !!m);
    el.setAttribute('aria-invalid', m ? 'true' : 'false');
    h.textContent = m;
    h.classList.toggle('on', !!m);
    clearTimeout(vCf.t);
    if (stripped) vCf.t = setTimeout(function () { vCf(true); }, 2500);
    return !m;
  }

  function check() {
    var e = [], w = [], rows = 0;
    if (!$('cli').value.trim()) {
      e.push('Inserisci il nome dell’intestatario.');
    } else if ($('ctp').value === 'pf' && badName($('cli').value)) {
      e.push('Nome e cognome: togli numeri e simboli.');
    }
    document.querySelectorAll('.item').forEach(function (r) {
      var d = r.querySelector('.rd').value.trim();
      var p = parseFloat(r.querySelector('.rp').value);
      if (d || p) {
        rows++;
        if (!d) e.push('Una voce non ha la descrizione.');
        else if (!(p >= 0)) e.push('Controlla il prezzo di “' + d + '”.');
      }
    });
    if (!rows) e.push('Aggiungi almeno una voce con descrizione e prezzo.');
    if (!$('dat').value) e.push('Inserisci la data.');
    if (N('sc') < 0 || N('sc') > 100) e.push('Lo sconto deve essere tra 0 e 100.');

    var t = $('ctp').value;
    var cf = $('cfi').value.trim();
    var pi = $('cpi').value.trim();
    if (cf && cf.length !== 16 && t === 'pf') w.push('Il codice fiscale ha ' + cf.length + ' caratteri (di solito 16).');
    if (t !== 'pf' && pi && !/^\d{11}$/.test(pi)) w.push('La partita IVA dovrebbe avere 11 cifre.');
    if (!$('sn').value.trim()) w.push('Manca il nome dello studio.');
    return { e: e, w: w };
  }

  function gate() {
    var c = check();
    if (c.e.length) {
      msg(c.e[0] + (c.e.length > 1 ? ' (altri ' + (c.e.length - 1) + ' controlli da sistemare)' : ''), 'err');
      return false;
    }
    return c.w.length ? ' Attenzione: ' + c.w.join(' ') : '';
  }

  function scope(cssText) {
    return cssText
      .replace(/@page\{[^}]*\}/, '')
      .replace(/([^{}]+)\{([^{}]*)\}/g, function (m, sel, b) {
        sel = sel.trim();
        if (sel === 'html,body') return '';
        return sel.split(',').map(function (x) {
          x = x.trim();
          return x === 'body' ? '#proot' : '#proot ' + x;
        }).join(',') + '{' + b + '}';
      });
  }

  function pdone() {
    document.body.classList.remove('printing');
    var pr = $('proot');
    if (pr) pr.innerHTML = '';
    var st = $('pdstyle');
    if (st) st.textContent = '';
  }

  function openPdfForPrint(pf, logoSrc) {
    var bl = window.jspdf ? pdfBlob(pf, logoSrc) : null;
    if (!bl) return false;
    var u = URL.createObjectURL(bl);
    var win = window.open(u, '_blank');
    if (!win) {
      URL.revokeObjectURL(u);
      return false;
    }
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    return true;
  }

  function fallback(pf, html, logoSrc) {
    var fb = $('fb');
    fb.innerHTML = '';
    fb.style.display = 'block';
    var h = document.createElement('h2');
    h.textContent = 'Stampa via Wi-Fi / AirPrint';
    fb.appendChild(h);
    var p = document.createElement('p');
    p.className = 'note';
    p.textContent = 'Apri il PDF in una nuova scheda e tocca Condividi → Stampa (AirPrint / stampante Wi-Fi), oppure scarica il PDF.';
    fb.appendChild(p);
    var bar = document.createElement('div');
    bar.className = 'bar';
    var b1 = document.createElement('button');
    b1.className = 'btn p';
    b1.textContent = 'Apri PDF per stampare';
    b1.onclick = guard(function () {
      if (!openPdfForPrint(pf, logoSrc)) {
        var u = URL.createObjectURL(new Blob([
          html.replace('</body>', '<script>addEventListener("load",function(){setTimeout(function(){print()},400)})<\/script></body>')
        ], { type: 'text/html' }));
        var w = window.open(u, '_blank');
        if (!w) msg('Il browser ha bloccato la nuova scheda: usa “Scarica PDF”.', 'err');
      }
    }, 'Apertura non riuscita');
    var b2 = document.createElement('button');
    b2.className = 'btn';
    b2.textContent = 'Scarica PDF';
    b2.onclick = guard(function () { return dl(pf); }, 'Download non riuscito');
    bar.appendChild(b1);
    bar.appendChild(b2);
    fb.appendChild(bar);
    msg('Usa «Apri PDF per stampare» e poi Condividi → Stampa per la stampante Wi-Fi.', 'err');
  }

  function docHtml(pf, logoSrc) {
    var t = $('ctp').value;
    var rows = '';
    document.querySelectorAll('.item').forEach(function (r) {
      var ds = r.querySelector('.rd').value;
      var q = parseFloat(r.querySelector('.rq').value) || 0;
      var pr = parseFloat(r.querySelector('.rp').value) || 0;
      if (!ds && !pr) return;
      rows += '<tr><td>' + esc(ds) + '</td><td>' + q + '</td><td>' + esc(fx(eur.format(pr))) + '</td><td>' + esc(fx(eur.format(q * pr))) + '</td></tr>';
    });

    var who = [$('cli').value];
    if (t !== 'pf' && $('cpi').value) who.push('P. IVA ' + $('cpi').value);
    if ($('cfi').value) who.push('C.F. ' + $('cfi').value);
    if ($('cad').value) who.push($('cad').value);
    if (t !== 'pf' && $('csd').value) who.push('SDI/PEC: ' + $('csd').value);
    who = who.filter(Boolean);

    var head = (pf ? 'Proforma' : 'Preventivo') + (cur.num ? ' n. ' + cur.num : '');
    var ord = ordineText();
    var dt = $('dat').value ? $('dat').value.split('-').reverse().join('/') : '';
    var val = '';
    if (!pf && N('vd') > 0 && $('dat').value) {
      var q = $('dat').value.split('-');
      var vt = new Date(+q[0], +q[1] - 1, +q[2] + N('vd'));
      val = 'Valido fino al ' + ('0' + vt.getDate()).slice(-2) + '/' + ('0' + (vt.getMonth() + 1)).slice(-2) + '/' + vt.getFullYear();
    }

    var sm = '';
    document.querySelectorAll('#sum .row').forEach(function (r) {
      var sp = r.querySelectorAll('span');
      sm += '<div class="' + (r.classList.contains('t') ? 't' : '') + '"><span>' + esc(sp[0].textContent) + '</span><span class="v">' + esc(fx(sp[1].textContent)) + '</span></div>';
    });

    var note = pf
      ? 'Documento non valido ai fini fiscali. La fattura sarà emessa a pagamento avvenuto.'
      : ($('iv').checked ? '' : 'Operazione senza IVA, in regime forfettario.');

    var anT = 0;
    ON.forEach(function (x) { if (ANT[x] > 0) anT += ANT[x]; });

    var on = ON.length
      ? '<h3>Oneri esclusi dal compenso</h3>' +
        ON.map(function (x) {
          return '<div>• ' + esc(x) + (ANT[x] > 0 ? ' — anticipato dal cliente: ' + esc(fx(eur.format(ANT[x]))) : ' — a carico del cliente') + '</div>';
        }).join('') +
        (anT > 0 ? '<div class="pre" style="margin-top:4px">Le somme anticipate dal cliente sono dovute a titolo di rimborso di anticipazioni fatte in nome e per conto del cliente e non concorrono a formare la base imponibile ai sensi dell’art. 15, c. 1, n. 3, D.P.R. 633/1972; saranno regolarmente documentate.</div>' : '')
      : '';

    var nc = $('ncd').value.trim()
      ? '<h3>Note e condizioni</h3><div class="pre">' + esc($('ncd').value.trim()) + '</div>'
      : '';

    var ft = [];
    if ($('sp').value) ft.push('P. IVA ' + $('sp').value);
    if ($('sb').value) ft.push('IBAN ' + $('sb').value);

    var css =
      '@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}' +
      'body{font:10pt/1.45 Helvetica,Arial,sans-serif;color:#14151A;padding:14mm 18mm 22mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.c{text-align:center}.logo{width:14mm;height:14mm;display:block;margin:0 auto}' +
      '.nm{font:700 20pt "Times New Roman",Times,serif;margin:3mm 0 0}.mu{color:#5A5C66}.ord{color:#5A5C66;font-size:8.5pt;margin-top:1mm}' +
      '.rule{border-top:.4mm solid #2E5B45;margin:4mm 0 6mm}.ti{font:700 17pt "Times New Roman",Times,serif}' +
      '.cl{display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin:7mm 0 6mm}.lb{color:#5A5C66;font-size:8.5pt}b{font-weight:700}' +
      'table{width:100%;border-collapse:collapse}th{font-size:9.5pt;text-align:right;border-bottom:.4mm solid #2E5B45;padding:0 0 2mm}' +
      'td{padding:2.6mm 0;border-bottom:.3mm solid #E4DFD2;text-align:right}th:first-child,td:first-child{text-align:left}' +
      'th:nth-child(n+2),td:nth-child(n+2){width:26mm}tr{break-inside:avoid}' +
      '.sm{width:92mm;margin:5mm 0 0 auto;font-size:9.5pt;break-inside:avoid}' +
      '.sm div{display:flex;justify-content:space-between;padding:.9mm 0;color:#5A5C66}.sm .v{color:#14151A}' +
      '.sm .t{margin-top:2mm;padding:2.2mm 3mm;border:.4mm solid #2E5B45;background:#EDF3EE;font-weight:700;font-size:12pt;color:#14151A}' +
      '.nt{margin-top:6mm;font-size:9pt;color:#5A5C66;text-align:center}h3{font:700 9.5pt Helvetica,Arial,sans-serif;margin:6mm 0 1mm}' +
      '.pre{white-space:pre-wrap}.sg{margin-top:12mm;color:#5A5C66;break-inside:avoid}' +
      '.sg i{display:block;border-bottom:.3mm solid #14151A;width:100mm;height:14mm}' +
      '.ft{position:fixed;bottom:8mm;left:0;right:0;text-align:center;font-size:8pt;color:#5A5C66}';

    return '<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>' + esc(head) + '</title><style>' + css + '</style></head><body>' +
      '<div class="c"><img class="logo" src="' + (logoSrc || 'logo.png') + '" alt="">' +
      '<div class="nm">' + esc($('sn').value) + '</div><div class="mu">' + esc($('sq').value) + '</div>' +
      (ord ? '<div class="ord">' + esc(ord) + '</div>' : '') +
      '<div class="rule"></div>' +
      '<div class="ti">' + esc(head) + '</div><div class="mu">' + esc(dt) + '</div>' +
      (val ? '<div class="mu">' + esc(val) + '</div>' : '') + '</div>' +
      '<div class="cl"><div><div class="lb">Intestato a</div>' +
      who.map(function (x, i) { return i ? '<div>' + esc(x) + '</div>' : '<div><b>' + esc(x) + '</b></div>'; }).join('') +
      '</div><div><div class="lb">Oggetto</div><div><b>' + esc($('ogg').value) + '</b></div></div></div>' +
      '<table><tr><th>Descrizione</th><th>Q.tà</th><th>Prezzo</th><th>Importo</th></tr>' + rows + '</table>' +
      '<div class="sm">' + sm + '</div>' +
      (note ? '<div class="nt">' + esc(note) + '</div>' : '') +
      on + nc +
      (pf ? '<div class="sg">Per accettazione e impegno al pagamento (firma del cliente)<i></i>Data: ____________________</div>' : '') +
      (ft.length ? '<div class="ft">' + esc(ft.join('  ·  ')) + '</div>' : '') +
      '</body></html>';
  }

  function printViaIframe(html, onFail) {
    var prev = $('pframe');
    if (prev) prev.remove();
    var iframe = document.createElement('iframe');
    iframe.id = 'pframe';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(iframe);
    var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
    if (!doc) { onFail(); return; }
    doc.open();
    doc.write(html);
    doc.close();
    var fired = false;
    function trigger() {
      if (fired) return;
      fired = true;
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {
        console.error(e);
        onFail();
      }
    }
    iframe.onload = trigger;
    setTimeout(trigger, 350);
  }

  async function printDoc(pf) {
    var w = gate();
    if (w === false) return;
    $('fb').style.display = 'none';

    var isTouchMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    var logoSync = U.getLogoDataUriSync();
    var head = (pf ? 'Proforma' : 'Preventivo') + (cur.num ? ' n. ' + cur.num : '');
    var filename = (pf ? 'proforma' : 'preventivo') + (cur.num ? '-' + cur.num : '') + '.pdf';

    /* Su smartphone/tablet (iOS Safari, PWA Home Screen, Android):
       usa Web Share API con il file PDF per aprire AirPrint / Stampa Wi-Fi nativa */
    if (isTouchMobile && window.jspdf) {
      var bl = null;
      try { bl = pdfBlob(pf, logoSync); } catch (e) { console.error(e); }
      if (bl) {
        var file = null;
        try { file = new File([bl], filename, { type: 'application/pdf' }); } catch (e) {}
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: head });
            msg('Documento condiviso / inviato alla stampa.' + w);
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
            console.error(e);
          }
        }
        /* Fallback mobile: apri il PDF direttamente nel visualizzatore nativo (dove AirPrint funziona sempre) */
        if (openPdfForPrint(pf, logoSync)) {
          msg('PDF aperto: tocca Condividi → Stampa per stampare via Wi-Fi.' + w);
          return;
        }
      }
    }

    var logoSrc = logoSync || await U.getLogoDataUri();
    var html = docHtml(pf, logoSrc);

    /* Su desktop (o fallback): stampa diretta tramite iframe nascosto senza rimuovere la pagina */
    printViaIframe(html, function () {
      fallback(pf, html, logoSrc);
    });
  }

  function pdfBlob(pf, logo) {
    var J = window.jspdf && window.jspdf.jsPDF;
    if (!J) return null;

    var d = new J({ unit: 'mm', format: 'a4' });
    var m = 18, R = 192, C = 105, y = 0;
    var G = [46, 91, 69], GR = [90, 92, 102], LN = [228, 223, 210], IK = [20, 21, 26];

    function chk(h) {
      if (y + h > 274) {
        d.addPage();
        y = 20;
      }
    }

    function W(text, x, opts, sz, bold, color, font) {
      d.setFont(font || 'helvetica', bold ? 'bold' : 'normal');
      d.setFontSize(sz || 10.5);
      d.setTextColor.apply(d, (color && color !== G) ? color : IK);
      d.text(String(text), x, y, opts || {});
    }

    function L(x1, x2, color, width) {
      d.setDrawColor.apply(d, color);
      d.setLineWidth(width || 0.3);
      d.line(x1, y, x2, y);
    }

    var t = $('ctp').value;
    if (logo) {
      d.addImage(logo, 'PNG', C - 7, 14, 14, 14);
    } else {
      d.setDrawColor.apply(d, IK);
      d.setLineWidth(1);
      d.rect(C - 6.5, 14.5, 13, 13);
      y = 24;
      W('Js', C, { align: 'center' }, 24, 1);
    }

    var ord = ordineText();
    var shift = ord ? 4.5 : 0;

    y = 37; W($('sn').value || '', C, { align: 'center' }, 20, 1, IK, 'times');
    y = 42.5; W($('sq').value || '', C, { align: 'center' }, 9.5, 0, GR);
    if (ord) {
      y = 47; W(ord, C, { align: 'center' }, 8.5, 0, GR);
    }
    y = 48 + shift; L(m, R, G, 0.4);
    y = 58 + shift; W((pf ? 'Proforma' : 'Preventivo') + (cur.num ? ' n. ' + cur.num : ''), C, { align: 'center' }, 17, 1, G, 'times');
    y = 63.5 + shift;
    if ($('dat').value) W($('dat').value.split('-').reverse().join('/'), C, { align: 'center' }, 9.5, 0, GR);

    if (!pf && N('vd') > 0 && $('dat').value) {
      var q = $('dat').value.split('-');
      var vt = new Date(+q[0], +q[1] - 1, +q[2] + N('vd'));
      y = 68.5 + shift;
      W('Valido fino al ' + ('0' + vt.getDate()).slice(-2) + '/' + ('0' + (vt.getMonth() + 1)).slice(-2) + '/' + vt.getFullYear(), C, { align: 'center' }, 9, 0, GR);
    }

    y = 76 + shift;
    W('Intestato a', m, null, 8.5, 0, GR);
    W('Oggetto', 112, null, 8.5, 0, GR);

    var l1 = [$('cli').value];
    if (t !== 'pf' && $('cpi').value) l1.push('P. IVA ' + $('cpi').value);
    if ($('cfi').value) l1.push('C.F. ' + $('cfi').value);
    if ($('cad').value) l1.push($('cad').value);
    if (t !== 'pf' && $('csd').value) l1.push('SDI/PEC: ' + $('csd').value);

    var yl = 81 + shift, yrPos = 81 + shift;
    l1.filter(Boolean).forEach(function (x, i) {
      d.splitTextToSize(x, 86).forEach(function (z) {
        y = yl;
        W(z, m, null, 10, i === 0);
        yl += 5;
      });
    });
    if ($('ogg').value) {
      d.splitTextToSize($('ogg').value, 80).forEach(function (z) {
        y = yrPos;
        W(z, 112, null, 10, 1);
        yrPos += 5;
      });
    }

    y = Math.max(yl, yrPos) + 6;
    W('Descrizione', m, null, 9.5, 1, G);
    W('Q.tà', 128, { align: 'right' }, 9.5, 1, G);
    W('Prezzo', 156, { align: 'right' }, 9.5, 1, G);
    W('Importo', R, { align: 'right' }, 9.5, 1, G);
    y += 2.5;
    L(m, R, G, 0.4);
    y += 6;

    document.querySelectorAll('.item').forEach(function (r) {
      var ds = r.querySelector('.rd').value;
      var q = parseFloat(r.querySelector('.rq').value) || 0;
      var pr = parseFloat(r.querySelector('.rp').value) || 0;
      if (!ds && !pr) return;
      var ls = d.splitTextToSize(ds || '-', 92);
      chk(ls.length * 5 + 6);
      W(ls[0], m, null, 10);
      W(q, 128, { align: 'right' }, 10);
      W(fx(eur.format(pr)), 156, { align: 'right' }, 10);
      W(fx(eur.format(q * pr)), R, { align: 'right' }, 10);
      for (var i = 1; i < ls.length; i++) {
        y += 5;
        W(ls[i], m, null, 10);
      }
      y += 3;
      L(m, R, LN, 0.3);
      y += 6;
    });

    y += 2;
    document.querySelectorAll('#sum .row').forEach(function (r) {
      var sp = r.querySelectorAll('span');
      var tt = r.classList.contains('t');
      chk(16);
      if (tt) {
        y += 3;
        d.setFillColor(237, 243, 238);
        d.setDrawColor.apply(d, G);
        d.setLineWidth(0.4);
        d.rect(100, y - 6.4, R - 100, 10, 'FD');
        W(sp[0].textContent, 103, null, 12, 1, G);
        W(fx(sp[1].textContent), R - 3, { align: 'right' }, 12.5, 1, G);
        y += 10;
      } else {
        var lblLines = d.splitTextToSize(sp[0].textContent, 64);
        W(lblLines[0], 100, null, 9.5, 0, GR);
        W(fx(sp[1].textContent), R, { align: 'right' }, 9.5, 0, IK);
        for (var j = 1; j < lblLines.length; j++) {
          y += 4.5;
          W(lblLines[j], 100, null, 8.5, 0, GR);
        }
        y += 5.8;
      }
    });

    var note = pf
      ? 'Documento non valido ai fini fiscali. La fattura sarà emessa a pagamento avvenuto.'
      : ($('iv').checked ? '' : 'Operazione senza IVA, in regime forfettario.');
    if (note) {
      y += 6;
      chk(8);
      W(note, C, { align: 'center' }, 9, 0, GR);
    }

    /* Oneri esclusi dal compenso e anticipazioni art. 15 D.P.R. 633/1972 */
    if (ON.length) {
      var anT = 0;
      ON.forEach(function (x) { if (ANT[x] > 0) anT += ANT[x]; });
      y += 9;
      chk(14);
      W('Oneri esclusi dal compenso', m, null, 9.5, 1, G);
      y += 5.5;
      ON.forEach(function (x) {
        var lineText = '• ' + x + (ANT[x] > 0 ? ' — anticipato dal cliente: ' + fx(eur.format(ANT[x])) : ' — a carico del cliente');
        d.splitTextToSize(lineText, R - m).forEach(function (z) {
          chk(6);
          W(z, m, null, 9.5, 0, IK);
          y += 5;
        });
      });
      if (anT > 0) {
        y += 2;
        var art15 = 'Le somme anticipate dal cliente sono dovute a titolo di rimborso di anticipazioni fatte in nome e per conto del cliente e non concorrono a formare la base imponibile ai sensi dell’art. 15, c. 1, n. 3, D.P.R. 633/1972; saranno regolarmente documentate.';
        d.splitTextToSize(art15, R - m).forEach(function (z) {
          chk(6);
          W(z, m, null, 8.5, 0, GR);
          y += 4.5;
        });
      }
    }

    if ($('ncd').value.trim()) {
      y += 6;
      chk(14);
      W('Note e condizioni', m, null, 9.5, 1, G);
      y += 5.5;
      d.splitTextToSize($('ncd').value.trim(), R - m).forEach(function (z) {
        chk(6);
        W(z, m, null, 9.5, 0, IK);
        y += 5;
      });
    }

    if (pf) {
      chk(40);
      y += 16;
      W('Per accettazione e impegno al pagamento (firma del cliente)', m, null, 9.5, 0, GR);
      y += 17;
      L(m, R - 70, IK, 0.3);
      y += 7;
      W('Data: ____________________', m, null, 9.5, 0, GR);
    }

    /* Footer su tutte le pagine + numerazione se multipagina */
    var ft = [];
    if ($('sp').value) ft.push('P. IVA ' + $('sp').value);
    if ($('sb').value) ft.push('IBAN ' + $('sb').value);
    var totalPages = d.getNumberOfPages();
    for (var p = 1; p <= totalPages; p++) {
      d.setPage(p);
      var ftParts = ft.slice();
      if (totalPages > 1) ftParts.push('Pag. ' + p + ' / ' + totalPages);
      if (ftParts.length) {
        y = 287;
        W(ftParts.join('  ·  '), C, { align: 'center' }, 8, 0, GR);
      }
    }

    return d.output('blob');
  }

  async function dl(pf) {
    var w = gate();
    if (w === false) return;
    var d = null;
    try { d = await claude.use('downloads'); } catch (e) { console.error(e); }
    if (!d) {
      msg('Il download non è disponibile in questa vista: apri l’app dal link in una scheda normale del browser.', 'err');
      return;
    }
    var bl = null, ext = 'pdf', why = '';
    var logoSrc = await U.getLogoDataUri();
    try {
      if (!window.jspdf) why = 'libreria PDF non caricata';
      else bl = pdfBlob(pf, logoSrc);
    } catch (e) {
      console.error(e);
      why = 'errore nella creazione del PDF';
    }
    if (!bl) {
      bl = new Blob([docHtml(pf, logoSrc)], { type: 'text/html' });
      ext = 'html';
    }
    try {
      await d.save({
        filename: (pf ? 'proforma' : 'preventivo') + (cur.num ? '-' + cur.num : '') + '.' + ext,
        data: bl
      });
      if (ext === 'pdf') msg('PDF scaricato.' + w);
      else msg('PDF non disponibile (' + why + '): ho scaricato un file HTML, aprilo e stampalo.', 'err');
    } catch (e) {
      console.error(e);
      msg('Download annullato o non riuscito. Riprova.', 'err');
    }
  }

  function drawAtt() {
    var u = $('atl');
    if (!u) return;
    u.innerHTML = '';
    var A = cur.att || [];
    if (!A.length) {
      var e = document.createElement('li');
      e.textContent = 'Nessun altro allegato.';
      u.appendChild(e);
      return;
    }
    A.forEach(function (a, i) {
      var li = document.createElement('li');
      li.appendChild(document.createTextNode((a.k || 'Allegato') + ': '));
      var l = document.createElement('a');
      l.href = '/_blob/' + a.id;
      l.target = '_blank';
      l.rel = 'noopener';
      l.textContent = a.name || 'file';
      li.appendChild(l);
      var b = document.createElement('button');
      b.className = 'btn sm dng noprint';
      b.style.marginLeft = '8px';
      b.textContent = 'Elimina';
      b.onclick = async function () {
        if (!confirm('Eliminare questo allegato? Il file viene cancellato per sempre.')) return;
        try { if (AS && AS.delete) await AS.delete(a.id); } catch (e) { console.error(e); }
        cur.att.splice(i, 1);
        $('sv').click();
      };
      li.appendChild(b);
      u.appendChild(li);
    });
  }

  function openP(x, asCopy) {
    if (!confirmDiscard()) return;
    if (asCopy) {
      cur = {};
    } else {
      cur = {
        id: x.id,
        num: x.num,
        st: x.st,
        sid: x.sid,
        sname: x.sname,
        att: (x.att || []).slice()
      };
    }
    $('cli').value = x.cli || '';
    $('ctp').value = x.tp || 'pf';
    $('cpi').value = x.cpi || '';
    $('cfi').value = (x.cfi || '').toUpperCase();
    $('cad').value = x.cad || '';
    $('csd').value = x.csd || '';
    $('rv').checked = !!x.rv;
    $('rvp').value = x.rvp || 4;
    applyTp();
    $('ogg').value = x.ogg || '';
    $('dat').value = asCopy ? new Date().toISOString().slice(0, 10) : (x.dat || '');
    $('sc').value = x.sc || 0;
    $('cap').value = x.cap != null ? x.cap : 4;
    $('ivp').value = x.ivp != null ? x.ivp : 22;
    $('iv').checked = !!x.iv;
    $('vd').value = x.vd == null ? defVd : x.vd;
    $('ncd').value = x.ncd || '';
    ON = (x.onr || []).slice();
    ANT = Object.assign({}, x.ant || {});
    drawON();
    $('items').innerHTML = '';
    (x.rows || []).forEach(function (r) { addRow(r.d, r.q, r.p); });
    if (!(x.rows || []).length) addRow('', 1, '');
    setCur();
    calc();
    setDirty(!!asCopy);
    if (asCopy) msg('Preventivo duplicato come nuova bozza: premi «Salva preventivo» per numerarlo.');
    window.scrollTo(0, 0);
  }

  function resetNew() {
    if (!confirmDiscard()) return;
    cur = {};
    setCur();
    $('items').innerHTML = '';
    ['cli', 'ogg', 'cpi', 'cfi', 'cad', 'csd'].forEach(function (i) { $(i).value = ''; });
    vName();
    vCf(false);
    $('sc').value = 0;
    $('vd').value = defVd;
    $('ncd').value = defNcd;
    ON = [];
    ANT = {};
    drawON();
    $('dat').valueAsDate = new Date();
    addRow('', 1, '');
    setDirty(false);
  }

  async function deleteP(x) {
    if (!confirm('Eliminare definitivamente il preventivo n. ' + x.num + ' (' + (x.cli || 'senza nome') + ')?')) return;
    delete store[x.id];
    persist();
    if (col) {
      try { await col.doc(x.id).delete(); } catch (e) { console.error(e); }
    }
    var rm = 0;
    if (window.studioSyncRemove) {
      rm = window.studioSyncRemove(x.id);
    }
    if (cur.id === x.id) {
      cur = {};
      setCur();
      setDirty(false);
    }
    refreshList();
    msg('Preventivo n. ' + x.num + ' eliminato.' + (rm ? ' Rimossi anche i movimenti automatici in Contabilità.' : ''));
  }

  function exp(x) {
    if (!x.dat || !(x.vd > 0) || (x.st || 0) >= 2) return false;
    var q = x.dat.split('-');
    var e = new Date(+q[0], +q[1] - 1, +q[2] + x.vd);
    var t = new Date();
    t.setHours(0, 0, 0, 0);
    return e < t;
  }

  function drawList() {
    var c = $('lst');
    c.innerHTML = '';
    if (!list.length) {
      c.innerHTML = '<p class="note">Nessun preventivo salvato.</p>';
      return;
    }
    var q = ($('lq') ? $('lq').value : '').trim().toLowerCase();
    var L = list.filter(function (x) {
      return !q || (String(x.num) + ' ' + (x.cli || '') + ' ' + STS[x.st || 0]).toLowerCase().indexOf(q) >= 0;
    });
    if (!L.length) {
      c.innerHTML = '<p class="note">Nessun risultato.</p>';
      return;
    }
    L.forEach(function (x) {
      var r = document.createElement('div');
      r.className = 'pv-row';
      var t = document.createElement('span');
      t.className = 'pv-info';
      var attCount = (x.att || []).length + (x.sid ? 1 : 0);
      t.textContent = 'n. ' + x.num + ' · ' + (x.cli || 'senza nome') + ' · ' + eur.format(x.tot || 0) + ' · ' + STS[x.st || 0] +
        (exp(x) ? ' · scaduto' : '') + (attCount ? ' · 📎' + attCount : '');

      var acts = document.createElement('div');
      acts.className = 'pv-acts';

      var bOpen = document.createElement('button');
      bOpen.className = 'btn sm';
      bOpen.textContent = 'Apri';
      bOpen.onclick = function () { openP(x, false); };

      var bDup = document.createElement('button');
      bDup.className = 'btn sm';
      bDup.textContent = 'Duplica';
      bDup.onclick = function () { openP(x, true); };

      var bDel = document.createElement('button');
      bDel.className = 'btn sm dng';
      bDel.textContent = 'Elimina';
      bDel.onclick = guard(function () { return deleteP(x); }, 'Eliminazione non riuscita');

      acts.appendChild(bOpen);
      acts.appendChild(bDup);
      acts.appendChild(bDel);
      r.appendChild(t);
      r.appendChild(acts);
      c.appendChild(r);
    });
  }

  function applyTp() {
    var t = $('ctp').value;
    $('cll').textContent = t === 'pf' ? 'Nome e cognome' : (t === 'di' ? 'Ditta individuale (titolare)' : 'Ragione sociale');
    $('cal').textContent = t === 'so' ? 'Sede legale' : 'Indirizzo';
    $('wpi').style.display = t === 'pf' ? 'none' : '';
    $('wsd').style.display = t === 'pf' ? 'none' : '';
    vName();
    vCf(false);
  }

  function key(d) {
    return String(d || '').trim().toLowerCase();
  }

  function drawON() {
    var u = $('onl');
    u.innerHTML = '';
    ON.forEach(function (t, i) {
      var li = document.createElement('li');
      li.textContent = t + ' ';
      var a = document.createElement('input');
      a.type = 'text';
      a.inputMode = 'decimal';
      a.className = 'noprint';
      a.style.cssText = 'width:116px;margin:2px 6px';
      a.placeholder = '€ anticipato';
      a.setAttribute('aria-label', 'Importo che il cliente ti anticipa per: ' + t);
      if (ANT[t] > 0) a.value = ANT[t].toFixed(2).replace('.', ',');
      a.oninput = function () {
        var v = parseAmount(a.value);
        if (v > 0) ANT[t] = round2(v);
        else delete ANT[t];
        setDirty(true);
        calc();
      };
      li.appendChild(a);
      var b = document.createElement('button');
      b.className = 'btn sm noprint';
      b.textContent = '×';
      b.setAttribute('aria-label', 'Togli onere');
      b.onclick = function () {
        delete ANT[ON[i]];
        ON.splice(i, 1);
        setDirty(true);
        drawON();
        sug();
        calc();
      };
      li.appendChild(b);
      u.appendChild(li);
    });
    if (!ON.length) {
      var e = document.createElement('li');
      e.className = 'note noprint';
      e.textContent = 'Nessun onere indicato';
      u.appendChild(e);
    }
  }

  function sug() {
    var c = $('ons');
    if (!c) return;
    c.innerHTML = '';
    var seen = {};
    document.querySelectorAll('.item .rd').forEach(function (i) {
      var a = OM[key(i.value)];
      if (!a) return;
      a.forEach(function (t) {
        if (ON.indexOf(t) >= 0 || seen[t]) return;
        seen[t] = 1;
        var w = document.createElement('span');
        w.className = 'chip';
        var b = document.createElement('button');
        b.textContent = '+ ' + t + ' (suggerito per ' + i.value.trim() + ')';
        b.onclick = function () { ON.push(t); setDirty(true); drawON(); sug(); };
        w.appendChild(b);
        c.appendChild(w);
      });
    });
  }

  function yr() {
    var el = $('ryr');
    if (!el || !list) return;
    var y = +$('ry').value || new Date().getFullYear();
    var n = 0, tt = 0, att = 0, fir = 0, inc = 0;
    list.forEach(function (x) {
      if (String(x.num || '').split('-')[0] != y) return;
      n++;
      tt += x.tot || 0;
      var c = x.cmp == null ? (x.tot || 0) : x.cmp;
      var s = x.st || 0;
      if (s === 1) att += c;
      else if (s === 2) fir += c;
      else if (s >= 3) inc += c;
    });

    var ci = cassaInfo();
    var base = inc * N('cf') / 100;
    var prevAmt = base * N('inps') / 100;
    var bi = $('ded').checked ? Math.max(0, base - prevAmt) : base;
    var imp = bi * N('imp') / 100;
    var lim = 85000;

    el.innerHTML =
      R('Preventivi emessi', n + ' (' + eur.format(tt) + ')') +
      R('Proforma inviati, in attesa di firma', eur.format(att), 'm') +
      R('Firmati, da incassare', eur.format(fir), 'm') +
      R('Incassati (compensi)', eur.format(inc)) +
      R('Da accantonare per ' + ci.lbl + ' e imposta (stima)', eur.format(prevAmt + imp), 'm') +
      R('Ti restano netti (stima)', eur.format(inc - prevAmt - imp), 'ok') +
      R('Limite forfettario ' + eur.format(lim), eur.format(Math.max(0, lim - inc)) + ' disponibili', 'm') +
      '<div style="height:8px;background:var(--line);border-radius:4px;margin:4px 0"><div style="height:8px;border-radius:4px;background:var(--ok);width:' + Math.min(100, inc / lim * 100) + '%"></div></div>' +
      (inc > lim ? '<p class="note">Oltre 85.000 € esci dal forfettario dall’anno successivo, oltre 100.000 € subito: senti il commercialista.</p>' : '');
  }

  function theme(t) {
    document.documentElement.setAttribute('data-theme', t);
    $('tm').textContent = t === 'dark' ? 'Visione diurna' : 'Visione notturna';
    try { localStorage.setItem('theme', t); } catch (e) {}
  }

  /* Inizializzazione stati */
  STS.forEach(function (s, i) {
    var o = document.createElement('option');
    o.value = i;
    o.textContent = s;
    $('stt').appendChild(o);
  });

  /* Caricamento preferenze e archivio locale */
  loadStore();
  try {
    var savedPrefs = localStorage.getItem('prefs');
    if (savedPrefs) apply(JSON.parse(savedPrefs));
  } catch (e) {}

  /* Event listener form e calcoli */
  ['cli', 'ogg', 'cpi', 'cfi', 'cad', 'csd', 'dat', 'sc', 'vd', 'ncd'].forEach(function (id) {
    $(id).addEventListener('input', function () { setDirty(true); });
  });

  ['sc', 'iv', 'ivp', 'cap', 'imp', 'cf', 'inps', 'cassa', 'ded', 'rv', 'rvp', 'sn', 'sq', 'sp', 'sb', 'so', 'vd', 'ncd'].forEach(function (id) {
    var evName = (id === 'cassa' || id === 'iv' || id === 'ded' || id === 'rv') ? 'change' : 'input';
    $(id).addEventListener(evName, function () {
      if (id === 'cassa') {
        var meta = cassaInfo();
        if (meta.rate != null) $('inps').value = meta.rate;
      }
      if (id === 'vd' && !cur.id) defVd = N('vd');
      if (id === 'ncd' && !cur.id) defNcd = $('ncd').value;
      calc();
      if (PREF_FIELDS.indexOf(id) >= 0 || DEFAULT_PREF_FIELDS.indexOf(id) >= 0 || id === 'iv' || id === 'ded' || id === 'rv') {
        savePrefs();
      }
    });
  });

  $('cli').addEventListener('input', vName);
  $('cli').addEventListener('blur', function () {
    if ($('ctp').value === 'pf' && !badName(this.value)) {
      this.value = capName(this.value.trim());
    }
    vName();
  });
  $('cfi').addEventListener('input', function () { vCf(false); });
  $('cfi').addEventListener('blur', function () { vCf(true); });

  $('ctp').onchange = function () { setDirty(true); applyTp(); };
  $('add').onclick = function () { addRow('', 1, ''); setDirty(true); };
  $('stt').onchange = function () { if (cur.id) $('sv').click(); else setDirty(true); };

  $('ona').onclick = function () {
    var v = $('onn').value.trim();
    if (v && ON.indexOf(v) < 0) {
      ON.push(v);
      setDirty(true);
    }
    $('onn').value = '';
    drawON();
    sug();
  };

  $('onr').onclick = function () {
    var ks = [];
    document.querySelectorAll('.item .rd').forEach(function (i) {
      var k = key(i.value);
      if (k) ks.push(k);
    });
    if (!ks.length || !ON.length) {
      msg('Aggiungi almeno una voce e un onere prima di ricordarlo.');
      return;
    }
    ks.forEach(function (k) {
      var a = OM[k] || [];
      ON.forEach(function (t) { if (a.indexOf(t) < 0) a.push(t); });
      OM[k] = a;
    });
    savePrefs();
    msg('Oneri ricordati: te li suggerirò ogni volta che usi queste prestazioni.');
    sug();
  };

  $('sv').onclick = async function () {
    if (!$('cli').value.trim()) {
      msg('Inserisci il nome dell’intestatario per salvare.', 'err');
      return;
    }
    if ($('ctp').value === 'pf' && badName($('cli').value)) {
      msg('Nome e cognome: togli numeri e simboli per salvare.', 'err');
      $('cli').focus();
      return;
    }
    if (!cur.id) {
      cur.id = 'p' + Date.now();
      cur.num = nextNum();
    }
    cur.st = +$('stt').value;
    calc();
    var o = body();
    var pst = (store[cur.id] || {}).st || 0;
    store[cur.id] = o;
    var okL = persist();
    setDirty(false);
    refreshList();
    setCur();
    try {
      if (window.studioSync) {
        var sy = window.studioSync(o, window.LX, pst);
        if (sy) {
          window.__sy = sy;
          window.__syt = Date.now();
        }
      }
    } catch (e) { console.error(e); }

    if (!okL && !col) {
      msg('Non riesco a salvare: la memoria del dispositivo è piena o bloccata.', 'err');
      return;
    }
    if (col) {
      try {
        await col.doc(cur.id).set(o);
        msg('Preventivo n. ' + cur.num + ' salvato e sincronizzato.');
      } catch (e) {
        console.error(e);
        if (okL) msg('Preventivo n. ' + cur.num + ' salvato su questo dispositivo, ma la sincronizzazione non è riuscita.', 'err');
        else msg('Salvataggio non riuscito. Riprova.', 'err');
      }
    } else {
      msg('Preventivo n. ' + cur.num + ' salvato su questo dispositivo.');
    }
  };

  $('pr').onclick = function () { return printDoc(false); };
  $('pp').onclick = function () { return printDoc(true); };
  $('dp').onclick = function () { return dl(false); };
  $('dpf').onclick = function () { return dl(true); };
  if ($('mob-sv')) $('mob-sv').onclick = function () { $('sv').click(); };
  if ($('mob-pdf')) $('mob-pdf').onclick = function () { $('dp').click(); };
  $('rs').onclick = resetNew;
  $('lq').oninput = drawList;
  $('msg').onclick = function () { msg(''); };

  /* Allegati (attivi solo in ambiente cloud con AS disponibile) */
  $('fl').onchange = async function () {
    var f = this.files[0], inp = this;
    if (!f) return;
    function no(t) { $('fln').textContent = t; msg(t, 'err'); inp.value = ''; }
    if (f.size > 20 * 1024 * 1024) { no('File troppo grande (massimo 20 MB).'); return; }
    if (!/^(application\/pdf|image\/)/.test(f.type || '')) { no('Formato non valido: carica un PDF o una foto.'); return; }
    if (!$('cli').value.trim()) { no('Inserisci il nome dell’intestatario prima di caricare il file.'); return; }
    if (!cur.id) { cur.id = 'p' + Date.now(); cur.num = nextNum(); }
    if (!AS) { no('Il caricamento di file non è disponibile in questa vista.'); return; }
    $('fln').textContent = 'Caricamento…';
    try {
      var r = await AS.upload(f);
      cur.sid = r.id;
      cur.sname = f.name;
      if (+$('stt').value < 2) $('stt').value = 2;
      $('sv').click();
      msg('Proforma firmato caricato.');
    } catch (e) {
      console.error(e);
      no('Caricamento non riuscito. Riprova.');
    }
    inp.value = '';
  };

  $('atf').onchange = async function () {
    var f = this.files[0], inp = this;
    if (!f) return;
    function no(t) { msg(t, 'err'); inp.value = ''; }
    if (f.size > 20 * 1024 * 1024) { no('File troppo grande (massimo 20 MB).'); return; }
    if (!/^(application\/pdf|image\/)/.test(f.type || '')) { no('Formato non valido: carica un PDF o una foto.'); return; }
    if (!$('cli').value.trim()) { no('Inserisci il nome dell’intestatario prima di caricare il file.'); return; }
    if (!cur.id) { cur.id = 'p' + Date.now(); cur.num = nextNum(); }
    if (!AS) { no('Il caricamento di file non è disponibile in questa vista.'); return; }
    try {
      var r = await AS.upload(f);
      cur.att = (cur.att || []).concat([{ id: r.id, name: f.name, k: $('atk').value, ts: Date.now() }]);
      $('sv').click();
      msg('Allegato caricato.');
    } catch (e) {
      console.error(e);
      no('Caricamento non riuscito. Riprova.');
    }
    inp.value = '';
  };

  /* Backup: esportazione e ripristino JSON */
  $('bk').onclick = async function () {
    var d = null;
    try { d = await claude.use('downloads'); } catch (e) { console.error(e); }
    if (!d) {
      msg('Il download non è disponibile in questa vista: apri l’app dal link in una scheda normale del browser.', 'err');
      return;
    }
    var ct = {};
    try {
      Object.keys(localStorage).forEach(function (k) {
        var m = /^ct(\d{4})$/.exec(k);
        if (m) ct[m[1]] = JSON.parse(localStorage.getItem(k));
      });
    } catch (e) {}
    var o = {
      app: 'Studio',
      versione: 2,
      creato: new Date().toISOString(),
      impostazioni: pack(),
      preventivi: Object.keys(store).map(function (k) { return store[k]; }),
      contabilita: ct
    };
    try {
      await d.save({
        filename: 'copia-studio-' + new Date().toISOString().slice(0, 10) + '.json',
        data: new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })
      });
      msg('Copia di sicurezza scaricata.');
    } catch (e) {
      console.error(e);
      msg('Download annullato o non riuscito. Riprova.', 'err');
    }
  };

  $('bk-imp').onclick = function () {
    $('bk-file').click();
  };

  $('bk-file').onchange = async function () {
    var f = this.files[0];
    this.value = '';
    if (!f) return;
    var text = await f.text();
    var data = null;
    try { data = JSON.parse(text); } catch (e) {
      msg('File non valido: impossibile leggere il JSON.', 'err');
      return;
    }
    if (!data || (data.app !== 'Studio' && !Array.isArray(data.preventivi) && !data.contabilita)) {
      msg('Il file selezionato non sembra una copia di sicurezza di Studio.', 'err');
      return;
    }
    var pvArr = Array.isArray(data.preventivi) ? data.preventivi : [];
    var ctObj = (data.contabilita && typeof data.contabilita === 'object') ? data.contabilita : {};
    var ctYears = Object.keys(ctObj).filter(function (y) { return /^\d{4}$/.test(y) && Array.isArray(ctObj[y]); });

    var ok = confirm(
      'Ripristinare la copia di sicurezza?\n' +
      '• Preventivi trovati: ' + pvArr.length + '\n' +
      '• Anni di contabilità: ' + (ctYears.length ? ctYears.join(', ') : 'nessuno') + '\n\n' +
      'I dati salvati su questo dispositivo verranno aggiornati con quelli del file.'
    );
    if (!ok) return;

    if (data.impostazioni) {
      apply(data.impostazioni);
      savePrefs();
    }
    if (pvArr.length) {
      pvArr.forEach(function (p) {
        if (p && p.id) store[p.id] = p;
      });
      persist();
      if (col) {
        pvArr.forEach(function (p) {
          if (p && p.id) col.doc(p.id).set(p).catch(function () {});
        });
      }
    }
    ctYears.forEach(function (y) {
      try { localStorage.setItem('ct' + y, JSON.stringify(ctObj[y])); } catch (e) {}
    });

    refreshList();
    window.dispatchEvent(new Event('studio:reload'));
    msg('Copia di sicurezza ripristinata (' + pvArr.length + ' preventivi, ' + ctYears.length + ' anni di contabilità).');
  };

  /* Tema */
  var th = 'light';
  try { th = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; } catch (e) {}
  theme(th);
  $('tm').onclick = function () {
    theme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  };

  /* Protezione globale errori su tutti i pulsanti e input principali */
  ['sv', 'pr', 'pp', 'dp', 'dpf', 'rs', 'add', 'ona', 'onr', 'tm', 'bk', 'bk-imp'].forEach(function (id) {
    var el = $(id);
    if (el && el.onclick) el.onclick = guard(el.onclick, 'Operazione non riuscita');
  });
  ['fl', 'atf', 'bk-file', 'stt', 'ctp'].forEach(function (id) {
    var el = $(id);
    if (el && el.onchange) el.onchange = guard(el.onchange, 'Operazione non riuscita');
  });

  window.addEventListener('error', function (ev) {
    if (ev && (ev.error || ev.message)) fail('Errore imprevisto', ev.error || { message: ev.message });
  });
  window.addEventListener('unhandledrejection', function (ev) {
    fail('Errore imprevisto', ev.reason);
  });
  window.addEventListener('beforeunload', function (ev) {
    if (dirty) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  });

  /* Avvio UI */
  $('ry').value = new Date().getFullYear();
  $('ry').addEventListener('input', yr);
  $('dat').valueAsDate = new Date();
  applyTp();
  drawON();
  drawL();
  addRow('', 1, '');
  refreshList();
  setCur();
  setDirty(false);

  /* Connessione opzionale a Claude DB / Assets */
  (async function () {
    try {
      var c = await claude.use('db');
      var u = await claude.use('user');
      if (!c || !u) return;
      var id = await u.id();
      if (!id) return;
      var ref = c.doc('data/users/' + id + '/prefs');
      var first = true;
      ref.onSnapshot(function (sn) {
        if (first) {
          first = false;
          dbDoc = ref;
          $('st').textContent = 'Sincronizzato sui tuoi dispositivi';
          if (sn.exists) apply(sn.data());
          else ref.set(pack()).catch(function () {});
        } else if (sn.exists) {
          apply(sn.data());
        }
      }, function () {
        $('st').textContent = 'Solo su questo dispositivo';
      });
      AS = await claude.use('assets');
      col = c.collection('data/users/' + id + '/preventivi');
      col.onSnapshot(function (q) {
        q.docs.forEach(function (d) {
          var x = d.data();
          if (x && x.id && (!store[x.id] || (store[x.id].ts || 0) <= (x.ts || 0))) {
            store[x.id] = x;
          }
        });
        persist();
        refreshList();
        setCur();
      }, function () {});
      setCur();
    } catch (e) {}
  })();
})();
