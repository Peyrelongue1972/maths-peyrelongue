/* Exécution locale de Python (Skulpt) dans les fiches d'exercices. */
(function () {
  "use strict";

  var TIME_LIMIT = 4000;

  function formatError(err) {
    var text = String(err);
    if (text.indexOf("TimeLimitError") !== -1) {
      return "Le programme a dépassé le temps d'exécution autorisé (boucle infinie ?).";
    }
    return text;
  }

  function initCard(card) {
    var textarea = card.querySelector("textarea.py-code");
    var runButton = card.querySelector(".py-run");
    var resetButton = card.querySelector(".py-reset");
    var output = card.querySelector(".py-output");
    var status = card.querySelector(".py-status");
    if (!textarea || !runButton || !output) return;

    var starterCode = textarea.value;
    var running = false;

    function setStatus(text, className) {
      if (!status) return;
      status.textContent = text;
      status.classList.remove("termine", "erreur");
      if (className) status.classList.add(className);
    }

    function renderOutput(text, errorText) {
      output.classList.remove("py-muted");
      if (errorText) {
        output.textContent = "";
        if (text) output.appendChild(document.createTextNode(text));
        if (text && text.slice(-1) !== "\n") output.appendChild(document.createTextNode("\n"));
        var span = document.createElement("span");
        span.className = "py-error";
        span.textContent = errorText;
        output.appendChild(span);
        setStatus("Erreur", "erreur");
        return;
      }
      if (!text) {
        output.textContent = "Le programme n'a rien affiché.";
        output.classList.add("py-muted");
        setStatus("Terminé");
        return;
      }
      output.textContent = text;
      setStatus("Terminé", "termine");
    }

    function execute() {
      if (running) return;
      if (typeof Sk === "undefined") {
        renderOutput("", "Le moteur Python n'a pas pu être chargé.");
        return;
      }
      running = true;
      runButton.disabled = true;
      setStatus("Exécution…");
      output.textContent = "";
      output.classList.remove("py-muted");

      window.setTimeout(function () {
        var chunks = [];
        var errorText = null;
        try {
          Sk.configure({
            output: function (text) { chunks.push(text); },
            read: function (file) {
              if (Sk.builtinFiles === undefined ||
                  Sk.builtinFiles.files[file] === undefined) {
                throw "Fichier introuvable : " + file;
              }
              return Sk.builtinFiles.files[file];
            },
            python3: true,
            inputfun: function (promptText) {
              var answer = window.prompt(promptText || "", "");
              return answer === null ? "" : answer;
            },
            inputfunTakesPrompt: true,
            execLimit: TIME_LIMIT
          });
          Sk.importMainWithBody("<stdin>", false, textarea.value, true);
        } catch (err) {
          errorText = formatError(err);
        }
        running = false;
        runButton.disabled = false;
        renderOutput(chunks.join(""), errorText);
      }, 20);
    }

    function reset() {
      textarea.value = starterCode;
      output.textContent = "";
      output.classList.remove("py-muted");
      setStatus("Prêt");
      textarea.focus();
    }

    textarea.addEventListener("keydown", function (event) {
      if (event.key === "Tab") {
        event.preventDefault();
        var start = this.selectionStart;
        var end = this.selectionEnd;
        this.setRangeText("    ", start, end, "end");
      } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        execute();
      }
    });

    runButton.addEventListener("click", execute);
    if (resetButton) resetButton.addEventListener("click", reset);
  }

  function initAll() {
    document.querySelectorAll(".py-exo").forEach(initCard);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
