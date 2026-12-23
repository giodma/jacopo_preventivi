# Studio – Preventivi e Contabilità

Web app per la gestione dello studio di architettura (Jacopo Sforza), in un'unica pagina con due sezioni:

- **Preventivi**: preventivi e proforma per i clienti (regime forfettario, Inarcassa 4%, rivalsa INPS opzionale), listino modificabile, stampa/PDF con logo.
- **Contabilità**: entrate e uscite divise per mese, con categoria e descrizione, e riepilogo annuale.

Nella barra in alto si passa da una sezione all'altra; il tasto ◐ alterna visione diurna e notturna.

Non serve alcuna installazione né compilazione: è un sito statico (`index.html` + `studio-standalone.js`).

## Pubblicare su GitHub Pages

1. Su GitHub crea un nuovo repository (es. `studio-app`).
2. Carica tutti i file di questa cartella (**Add file → Upload files**), compreso `.nojekyll`.
3. Vai in **Settings → Pages** → *Build and deployment* → **Deploy from a branch** → branch `main`, cartella `/ (root)` → **Save**.
4. Dopo circa un minuto l'app è online su `https://TUO-UTENTE.github.io/studio-app/`.

Da iPhone: apri il link in Safari → **Condividi → Aggiungi alla schermata Home**.

Da terminale, in alternativa:

```bash
git init && git add . && git commit -m "Prima versione app Studio"
git branch -M main
git remote add origin https://github.com/TUO-UTENTE/studio-app.git
git push -u origin main
```

## Cosa cambia rispetto alla versione dentro Claude

| Funzione | Su GitHub Pages |
|---|---|
| Preventivi, proforma, contabilità, riepiloghi | funzionano |
| Download del PDF | funziona (il browser scarica il file) |
| Salvataggio dati | **solo nel browser di quel dispositivo** (localStorage) |
| Sincronizzazione tra iPhone e PC | **non disponibile** |
| Allegati (proforma firmato, fattura emessa, ricevute) | **non disponibili** |
| Copia di sicurezza (file JSON) | funziona |

Punti da tenere presenti:

- I dati restano nel browser: cancellare i dati del sito o cambiare browser/dispositivo li fa sparire. Per averli su più dispositivi serve aggiungere un servizio di sincronizzazione (es. Supabase o Firebase) o una funzione di esportazione/importazione.
- Il PDF e i caratteri usano librerie online (cdnjs e Google Fonts): serve la connessione a internet.
- Se il repository è pubblico chiunque può vedere il codice e il logo, ma **non i dati dei clienti**, che non sono mai nel repository.
- Le pagine GitHub Pages di repository privati richiedono un piano a pagamento.

## File

- `index.html` – l'app completa
- `studio-standalone.js` – adattatore per usare l'app fuori da Claude
- `.nojekyll` – dice a GitHub Pages di servire i file così come sono
