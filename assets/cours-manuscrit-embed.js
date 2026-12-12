/* Ajoute la classe « embed » lorsque la page manuscrite est chargée dans l’espace de travail. */
(function () {
  try {
    if (window.self !== window.top) {
      document.documentElement.classList.add('embed');
    }
  } catch (e) {}
})();
