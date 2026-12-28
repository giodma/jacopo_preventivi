# Studio – Preventivi e Contabilità

Web app statica (PWA) per la gestione dello studio di architettura (Jacopo Sforza), con due sezioni:

- **Preventivi**: preventivi e proforma per i clienti (regime forfettario, Inarcassa integrativo 4%, rivalsa INPS opzionale, bollo automatico oltre € 77,47, oneri anticipati art. 15 D.P.R. 633/1972), listino modificabile, duplicazione/eliminazione preventivi, stampa/PDF multipagina con logo.
- **Contabilità**: entrate e uscite divise per mese, sincronizzazione automatica da Preventivi al saldo (principio di cassa), categorie e riepilogo annuale.

Nella barra in alto si passa da una sezione all'altra; il tasto ◐ alterna visione diurna e notturna.

Non serve alcuna installazione né compilazione: è un sito statico pronto per GitHub Pages con supporto **PWA offline** (`manifest.json` + `sw.js`).

## Pubblicare su GitHub Pages

1. Su GitHub carica tutti i file del repository, compreso `.nojekyll`.
2. Vai in **Settings → Pages** → *Build and deployment* → **Deploy from a branch** → branch `main`, cartella `/ (root)` → **Save**.
3. Dopo circa un minuto l'app è online su `https://TUO-UTENTE.github.io/jacopo_preventivi/`.

Da iPhone: apri il link in Safari → **Condividi → Aggiungi alla schermata Home**.

## Funzioni nella versione GitHub Pages

| Funzione | Su GitHub Pages |
|---|---|
| Preventivi, proforma, contabilità, riepiloghi | funzionano (anche offline via PWA) |
| Download del PDF (con footer multipagina e oneri art. 15) | funziona |
| Salvataggio dati | **locale nel browser** (`localStorage`) |
| Copia di sicurezza (esportazione e ripristino JSON) | funziona |
| Sincronizzazione cloud automatica / Allegati | solo dentro Claude (nascosti automaticamente su GitHub Pages) |

Punti da tenere presenti:

- I dati restano nel browser: usa regolarmente **Scarica copia di sicurezza** e **Ripristina copia (JSON)** per fare backup o trasferire i dati tra dispositivi (es. da PC a iPhone).
- La generazione PDF usa `jsPDF` da CDN (con verifica SRI); se sei offline l'app scarica automaticamente una versione HTML stampabile.
- Se il repository è pubblico chiunque può vedere il codice e il logo, ma **non i dati dei clienti**, che non sono mai nel repository.

## Struttura file

- `index.html` – markup principale dell'applicazione
- `styles.css` – stili (tema chiaro/scuro, responsive e stampa)
- `js/utils.js` – utility condivise (parsing importi, formattazione valuta, gestione errori)
- `js/preventivi.js` – gestione preventivi, proforma, PDF, riepilogo annuale e backup JSON
- `js/contabilita.js` – gestione movimenti mensili/annuali e sincronizzazione con Preventivi
- `js/app.js` – navigazione tra sezioni e registrazione Service Worker
- `studio-standalone.js` – adattatore per usare l'app fuori da Claude
- `logo.png`, `icon-192.png`, `apple-touch-icon.png` – asset grafici
- `manifest.json`, `sw.js` – configurazione PWA e cache offline
- `.nojekyll` – dice a GitHub Pages di servire i file così come sono
