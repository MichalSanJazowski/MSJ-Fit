// Ustawia wygląd przed pierwszym malowaniem (bez błysku). Zewnętrzny plik, bo CSP zabrania skryptów inline.
(function () {
  try {
    var t = localStorage.getItem('msj.theme') || 'dark';
    var p = localStorage.getItem('msj.palette') || 'walnut';
    var mode = t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
    var d = document.documentElement;
    d.dataset.theme = t; d.dataset.mode = mode === 'light' ? 'light' : 'dark'; d.dataset.palette = p;
  } catch (e) { /* domyślnie CSS: fiolet ciemny */ }
})();
