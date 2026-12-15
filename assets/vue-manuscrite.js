/* Redirection par défaut vers la version manuscrite des cours.
   La version classique reste accessible avec ?classique=1. */
(function () {
  try {
    var url = new URL(window.location.href);
    if (url.searchParams.get('classique') === '1') return;
    if (!/\/(?:seconde|premiere-spe|premiere-stmg|terminale-spe|terminale-complementaire|terminale-stmg|maths-expertes|prepa-a-la-prepa)-ch[0-9A-Za-z]+\.html$/.test(url.pathname)) return;
    var target = url.pathname.replace(/\.html$/, '-manuscrit.html');
    window.location.replace(target + url.search + url.hash);
  } catch (e) {}
})();
