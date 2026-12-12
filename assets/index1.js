/* ============================================================
   index1.js — navigation par arborescence et lecteur de pages
   ============================================================ */
(() => {
  'use strict';

  const CATALOG = window.CATALOG;
  if (!CATALOG || !Array.isArray(CATALOG.niveaux)) {
    document.body.innerHTML = '<p style="padding:2rem;font-family:system-ui">Le fichier <code>assets/index1-data.js</code> est introuvable ou invalide.</p>';
    return;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const tree = $('#tree');
  const treeMeta = $('#treeMeta');
  const search = $('#search');
  const welcome = $('#welcome');
  const viewer = $('#viewer');
  const frame = $('#frame');
  const loader = $('#loader');
  const emptyState = $('#emptyState');
  const emptyText = $('#emptyText');
  const viewerTitle = $('#viewerTitle');
  const viewerKicker = $('#viewerKicker');
  const viewerBadge = $('#viewerBadge');
  const breadcrumb = $('#breadcrumb');
  const openExternal = $('#openExternal');
  const reloadBtn = $('#reloadBtn');
  const prevBtn = $('#prevBtn');
  const nextBtn = $('#nextBtn');
  const themeBtn = $('#themeBtn');
  const menuBtn = $('#menuBtn');
  const closeSidebarBtn = $('#closeSidebar');
  const scrim = $('#scrim');
  const appShell = $('#appShell');
  const statusText = $('#statusText');
  const statusPath = $('#statusPath');
  const statusDot = $('#statusDot');
  const quick = $('#quick');
  const quickGrid = $('#quickGrid');
  const quickCount = $('#quickCount');
  const startBtn = $('#startBtn');
  const retryBtn = $('#retryBtn');

  /* ----------------------------------------------------------
     Données aplaties
     ---------------------------------------------------------- */
  const FLAT = [];
  CATALOG.niveaux.forEach(level => {
    level.chapitres.forEach(chapter => {
      FLAT.push({ ...chapter, level });
    });
  });
  const byId = new Map(FLAT.map(chapter => [chapter.id, chapter]));
  const knownAvailable = new Set(CATALOG.knownAvailable || []);

  let currentId = null;
  let loadToken = 0;
  let searchMode = false;
  const openBeforeSearch = new Map();

  /* ----------------------------------------------------------
     Utilitaires
     ---------------------------------------------------------- */
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const normalize = value => String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  function setStatus(text, path, state = 'ok') {
    statusText.textContent = text;
    statusPath.textContent = path || 'index.html';
    statusDot.className = 'status-dot' + (state === 'busy' ? ' is-busy' : state === 'error' ? ' is-error' : '');
  }

  function renderMeta() {
    treeMeta.innerHTML = `<span><strong>${CATALOG.niveaux.length}</strong> niveaux</span>` +
      `<span><strong>${FLAT.length}</strong> chapitres</span>`;
  }

  /* ----------------------------------------------------------
     Construction de l'arborescence
     ---------------------------------------------------------- */
  function buildTree() {
    const fragment = document.createDocumentFragment();

    CATALOG.niveaux.forEach((level, index) => {
      const details = document.createElement('details');
      details.className = 'level';
      details.style.setProperty('--level', level.couleur || '#7d8ba1');
      if (index === 0) details.open = true;

      const summary = document.createElement('summary');
      summary.title = level.sousTitre || level.nom;
      summary.innerHTML =
        '<span class="level-dot" aria-hidden="true"></span>' +
        `<span class="level-name">${escapeHtml(level.nom)}</span>` +
        `<span class="level-count">${level.chapitres.length}</span>` +
        '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
      details.appendChild(summary);

      const list = document.createElement('ol');
      list.className = 'chapters';

      level.chapitres.forEach(chapter => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'chapter';
        link.href = '#' + chapter.id;
        link.dataset.id = chapter.id;
        link.title = `${level.nom} — ${chapter.titre}`;
        link.innerHTML =
          `<span class="chap-num">${escapeHtml(chapter.num)}</span>` +
          `<span class="chap-title">${escapeHtml(chapter.titre)}</span>`;
        link.addEventListener('click', event => {
          event.preventDefault();
          navigate(chapter.id);
        });
        item.appendChild(link);
        list.appendChild(item);
      });

      details.appendChild(list);
      fragment.appendChild(details);
    });

    const empty = document.createElement('div');
    empty.className = 'tree-empty';
    empty.id = 'treeEmpty';
    empty.hidden = true;
    empty.innerHTML = '<strong>Aucun résultat</strong>Essayez un autre mot-clé.';
    fragment.appendChild(empty);

    tree.innerHTML = '';
    tree.appendChild(fragment);
  }

  function buildQuickLinks() {
    const features = [];
    const preferred = ['seconde-ch01', 'premiere-spe-ch01', 'terminale-spe-ch05'];

    preferred.forEach(id => {
      const chapter = byId.get(id);
      if (chapter && knownAvailable.has(chapter.href)) features.push(chapter);
    });

    for (const chapter of FLAT) {
      if (features.length >= 3) break;
      if (knownAvailable.has(chapter.href) && !features.includes(chapter)) {
        features.push(chapter);
      }
    }
    features.splice(3);

    if (!features.length) {
      quick.hidden = true;
      return;
    }

    quick.hidden = false;
    quickCount.textContent = `${features.length} suggestion${features.length > 1 ? 's' : ''}`;
    quickGrid.innerHTML = '';

    features.forEach(chapter => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'quick-card';
      card.style.setProperty('--level', chapter.level.couleur || '#c75b39');
      card.innerHTML =
        `<span class="quick-level"><span class="quick-dot"></span>${escapeHtml(chapter.level.nom)}</span>` +
        `<span class="quick-title">${escapeHtml(chapter.titre)}</span>` +
        '<span class="quick-arrow"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>';
      card.addEventListener('click', () => navigate(chapter.id));
      quickGrid.appendChild(card);
    });
  }

  /* ----------------------------------------------------------
     Activation / fil d'Ariane
     ---------------------------------------------------------- */
  function setActive(id) {
    $$('.chapter.active', tree).forEach(link => {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    });

    if (!id) return;
    const active = tree.querySelector(`.chapter[data-id="${id}"]`);
    if (!active) return;

    active.classList.add('active');
    active.setAttribute('aria-current', 'page');
    const level = active.closest('details');
    if (level) level.open = true;
    active.scrollIntoView({ block: 'nearest' });
  }

  function setBreadcrumb(chapter) {
    if (!chapter) {
      breadcrumb.innerHTML = '<span class="crumb-current">Catalogue</span>';
      return;
    }

    breadcrumb.innerHTML =
      '<a href="#" data-home>Catalogue</a>' +
      '<span class="crumb-sep" aria-hidden="true">/</span>' +
      `<span class="crumb-level" style="--level:${escapeHtml(chapter.level.couleur || '#c75b39')}">` +
        '<span class="crumb-dot" aria-hidden="true"></span>' +
        `<span>${escapeHtml(chapter.level.nom)}</span>` +
      '</span>' +
      '<span class="crumb-sep" aria-hidden="true">/</span>' +
      `<span class="crumb-current">${escapeHtml(
        chapter.num ? `Chapitre ${chapter.num} — ${chapter.titre}` : chapter.titre
      )}</span>`;

    const home = breadcrumb.querySelector('[data-home]');
    if (home) {
      home.addEventListener('click', event => {
        event.preventDefault();
        showWelcome(true);
      });
    }
  }

  /* ----------------------------------------------------------
     Chargement des pages
     ---------------------------------------------------------- */
  async function pageAvailable(href) {
    if (knownAvailable.has(href)) return true;

    // En ouverture directe du fichier (file://), fetch est bloqué :
    // on s'appuie alors sur la liste des pages connues.
    if (window.location.protocol === 'file:') return false;

    try {
      const response = await fetch(href, { method: 'HEAD', cache: 'no-store' });
      if (response.status === 405 || response.status === 501) return true;
      return response.ok;
    } catch (error) {
      // En cas de doute, on laisse l'iframe tenter le chargement.
      return true;
    }
  }

  function showUnavailable(chapter) {
    loadToken += 1;
    frame.dataset.loading = String(loadToken);
    frame.hidden = true;
    frame.src = 'about:blank';
    loader.hidden = true;
    emptyState.hidden = false;
    reloadBtn.hidden = true;
    openExternal.hidden = true;
    viewerBadge.hidden = false;
    viewerBadge.textContent = 'À GÉNÉRER';

    emptyText.innerHTML =
      `Le chapitre <strong>${escapeHtml(chapter.titre)}</strong> ` +
      `(${escapeHtml(chapter.level.nom)}) est référencé, mais le fichier ` +
      `<code>${escapeHtml(chapter.href)}</code> n’a pas encore été généré.`;

    setStatus('Page indisponible', chapter.href, 'error');
    retryBtn.onclick = () => loadChapter(chapter);
  }

  function decorateFrame() {
    try {
      const doc = frame.contentDocument;
      if (!doc) return;

      let style = doc.getElementById('index1-embed-style');
      if (!style) {
        style = doc.createElement('style');
        style.id = 'index1-embed-style';
        doc.head.appendChild(style);
      }
      style.textContent = `
        html { scroll-behavior: smooth; }
        body { background: #fff; }
        main.cours > p:first-child { display: none !important; }
        main.cours { padding-left: clamp(1rem, 3vw, 3rem) !important; padding-right: clamp(1rem, 3vw, 3rem) !important; }
      `;

      doc.querySelectorAll('main.cours > p').forEach(paragraph => {
        const content = paragraph.textContent.replace(/\s+/g, '').trim();
        if (content === '\\newpage') paragraph.hidden = true;
      });

      doc.querySelectorAll('a[href*="index.html"]').forEach(link => {
        if (link.dataset.index1Bound) return;
        link.dataset.index1Bound = '1';
        link.addEventListener('click', event => {
          event.preventDefault();
          showWelcome(true);
        });
      });
    } catch (error) {
      // iframe cross-origin : on ne touche pas au document.
    }
  }

  async function loadChapter(chapter) {
    const token = ++loadToken;
    frame.dataset.loading = String(token);

    emptyState.hidden = true;
    frame.hidden = false;
    loader.hidden = false;
    reloadBtn.hidden = false;
    viewerBadge.hidden = false;
    viewerBadge.textContent = 'HTML';
    setStatus('Vérification de la page…', chapter.href, 'busy');

    const available = await pageAvailable(chapter.href);
    if (token !== loadToken) return;

    if (!available) {
      showUnavailable(chapter);
      return;
    }

    openExternal.href = chapter.href;
    openExternal.hidden = false;
    reloadBtn.hidden = false;
    loader.hidden = false;
    setStatus('Chargement du chapitre…', chapter.href, 'busy');

    frame.onload = () => {
      if (frame.dataset.loading !== String(token)) return;
      loader.hidden = true;
      setStatus('Page chargée', chapter.href, 'ok');
      decorateFrame();
    };

    frame.src = chapter.href;
  }

  /* ----------------------------------------------------------
     Ouverture / accueil
     ---------------------------------------------------------- */
  function openChapter(id) {
    const chapter = byId.get(id);
    if (!chapter) {
      showWelcome(true);
      return;
    }

    currentId = id;

    welcome.hidden = true;
    viewer.hidden = false;
    viewer.style.setProperty('--level', chapter.level.couleur || '#c75b39');

    viewerKicker.textContent = `${chapter.level.nom} · Chapitre ${chapter.num}`;
    viewerTitle.textContent = chapter.titre;
    viewerTitle.title = chapter.titre;
    document.title = `${chapter.titre} — Cours de mathématiques`;

    setActive(id);
    setBreadcrumb(chapter);
    updatePager();

    openExternal.href = chapter.href;
    openExternal.hidden = false;

    setStatus('Ouverture…', chapter.href, 'busy');
    loadChapter(chapter);
    closeSidebar();

    const stage = $('.stage');
    if (stage) stage.scrollTop = 0;
  }

  function showWelcome(replaceHash = false) {
    loadToken += 1;
    frame.dataset.loading = String(loadToken);
    currentId = null;

    welcome.hidden = false;
    viewer.hidden = true;
    welcome.scrollTop = 0;

    setActive(null);
    setBreadcrumb(null);
    updatePager();

    openExternal.hidden = true;
    reloadBtn.hidden = true;
    viewerBadge.hidden = true;
    frame.src = 'about:blank';
    loader.hidden = true;
    emptyState.hidden = true;

    document.title = 'Cours de mathématiques — navigation par arborescence';
    setStatus('Prêt', 'index.html');

    if (replaceHash && window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    closeSidebar();
  }

  /* ----------------------------------------------------------
     Navigation et historique
     ---------------------------------------------------------- */
  function navigate(id) {
    if (!byId.has(id)) return;
    closeSidebar();

    if (window.location.hash.slice(1) !== id) {
      window.location.hash = id;
    } else {
      openChapter(id);
    }
  }

  function updatePager() {
    const index = currentId ? FLAT.findIndex(chapter => chapter.id === currentId) : -1;
    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index < 0 || index >= FLAT.length - 1;
  }

  function goToSibling(delta) {
    if (!currentId) return;
    const index = FLAT.findIndex(chapter => chapter.id === currentId);
    const target = FLAT[index + delta];
    if (target) navigate(target.id);
  }

  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) {
      showWelcome(false);
      return;
    }
    if (byId.has(id)) {
      openChapter(id);
    } else {
      showWelcome(true);
    }
  });

  /* ----------------------------------------------------------
     Recherche
     ---------------------------------------------------------- */
  function applySearch() {
    const query = normalize(search.value);
    const levels = $$('.level', tree);
    const empty = $('#treeEmpty');

    if (query && !searchMode) {
      searchMode = true;
      openBeforeSearch.clear();
      levels.forEach(level => openBeforeSearch.set(level, level.open));
    }

    if (!query && searchMode) {
      searchMode = false;
      levels.forEach(level => {
        level.open = openBeforeSearch.get(level) || false;
      });
    }

    let total = 0;

    levels.forEach(level => {
      const levelName = normalize($('.level-name', level)?.textContent || '');
      let visible = 0;

      $$('li', level).forEach(item => {
        const link = $('.chapter', item);
        const haystack = normalize(`${levelName} ${link?.textContent || ''}`);
        const match = !query || haystack.includes(query);
        item.hidden = !match;
        if (match) visible += 1;
      });

      level.hidden = visible === 0;
      if (query) level.open = visible > 0;
      total += visible;
    });

    if (query) {
      treeMeta.innerHTML = `<span><strong>${total}</strong> résultat${total > 1 ? 's' : ''}</span>` +
        `<span>sur ${FLAT.length}</span>`;
    } else {
      renderMeta();
    }

    if (empty) empty.hidden = total > 0 || !query;
  }

  function focusSearch() {
    if (window.matchMedia('(max-width: 1080px)').matches) openSidebar();
    search.focus();
    search.select();
  }

  /* ----------------------------------------------------------
     Barre latérale mobile
     ---------------------------------------------------------- */
  function openSidebar() {
    appShell.classList.add('sidebar-open');
    scrim.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    appShell.classList.remove('sidebar-open');
    scrim.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleSidebar() {
    if (appShell.classList.contains('sidebar-open')) closeSidebar();
    else openSidebar();
  }

  /* ----------------------------------------------------------
     Thème
     ---------------------------------------------------------- */
  const THEME_KEY = 'math-index1-theme';

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre');
    themeBtn.title = theme === 'dark' ? 'Thème clair' : 'Thème sombre';
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) { /* stockage indisponible */ }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (error) { /* ignore */ }
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  }

  /* ----------------------------------------------------------
     Écouteurs
     ---------------------------------------------------------- */
  $('#brandLink').addEventListener('click', event => {
    event.preventDefault();
    showWelcome(true);
  });

  search.addEventListener('input', applySearch);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      const first = $$('.level:not([hidden]) li:not([hidden]) .chapter', tree)
        .find(link => link.offsetParent !== null);
      if (first) {
        event.preventDefault();
        navigate(first.dataset.id);
      }
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (search.value) {
        search.value = '';
        applySearch();
      } else {
        search.blur();
      }
    }
  });

  menuBtn.addEventListener('click', toggleSidebar);
  closeSidebarBtn.addEventListener('click', closeSidebar);
  scrim.addEventListener('click', closeSidebar);

  startBtn.addEventListener('click', focusSearch);
  prevBtn.addEventListener('click', () => goToSibling(-1));
  nextBtn.addEventListener('click', () => goToSibling(1));

  reloadBtn.addEventListener('click', () => {
    if (!currentId) return;
    const chapter = byId.get(currentId);
    if (!chapter) return;

    if (!emptyState.hidden) {
      loadChapter(chapter);
      return;
    }

    loader.hidden = false;
    setStatus('Rechargement…', chapter.href, 'busy');
    try {
      frame.contentWindow.location.reload();
    } catch (error) {
      frame.src = chapter.href;
    }
  });

  themeBtn.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  document.addEventListener('keydown', event => {
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

    if (!typing && (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'))) {
      event.preventDefault();
      focusSearch();
      return;
    }

    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      goToSibling(-1);
    }
    if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      goToSibling(1);
    }

    if (event.key === 'Escape' && appShell.classList.contains('sidebar-open')) {
      closeSidebar();
    }
  });

  window.addEventListener('resize', () => {
    if (!window.matchMedia('(max-width: 1080px)').matches) closeSidebar();
  });

  /* ----------------------------------------------------------
     Démarrage
     ---------------------------------------------------------- */
  buildTree();
  buildQuickLinks();
  renderMeta();
  initTheme();

  const initialId = decodeURIComponent(window.location.hash.slice(1));
  if (initialId && byId.has(initialId)) {
    openChapter(initialId);
  } else {
    showWelcome(Boolean(initialId));
  }
})();
