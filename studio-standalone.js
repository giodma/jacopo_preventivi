/* Compatibilità fuori da Claude (es. GitHub Pages).
   Dentro Claude esiste già window.claude e questo file non fa nulla.
   - downloads: scarica i PDF tramite il browser.
   - db / user / assets: non disponibili -> l'app lavora solo in locale (localStorage). */
(function () {
  if (window.claude) return;
  window.claude = {
    use: function (name) {
      if (name === 'downloads') {
        return Promise.resolve({
          save: function (o) {
            return new Promise(function (resolve) {
              var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = o.filename || 'file';
              document.body.appendChild(a);
              a.click();
              setTimeout(function () { a.remove(); URL.revokeObjectURL(url); resolve(); }, 500);
            });
          }
        });
      }
      return Promise.reject(new Error('Funzione non disponibile fuori da Claude: ' + name));
    }
  };
})();
