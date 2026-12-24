(function () {
  'use strict';

  // L'app est un vrai client web autonome : elle ne fait qu'appeler les
  // API publiques du site d'origine, sans jamais le charger dans une
  // WebView ni modifier son code. Dans le conteneur natif Capacitor, les
  // appels passent par CapacitorHttp afin d'éviter les blocages CORS de
  // la WebView Android/iOS.
  // App native : l'API publique du site. Web (PWA servie par le site sous /app/) :
  // le domaine de la page (preview Vercel, www. ou non), sans appel
  // inter-domaines que le navigateur bloquerait (CORS).
  var API_BASE = (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
    !/^https?:$/.test(location.protocol) || location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? 'https://dzair-pharma.net'
    : location.origin;
  var RESULTS_PER_PAGE = 6;
  var SEARCH_RESULTS_LIMIT = 60; // /api/search n'est pas paginé (pas d'offset), plafonné à 80 côté serveur
  var NOM_CACHE_KEY = 'dwadz.nom.cache';
  var NOM_CACHE_MAX = 60;
  var PUSH_ENABLED_KEY = 'dwadz.push.enabled';

  var t = window.DwaDZ_I18N.t;
  var I18N = window.DwaDZ_I18N;

  // Version Android publiée sur Google Play (canal 'play', voir canal.js) :
  // sans les fonctions « allergie connue » ni « interactions médicamenteuses ».
  // Elles relèvent de la catégorie « Gestion des médicaments et des
  // traitements » de Google Play, réservée aux comptes développeur
  // « organisation ». L'APK du site (canal 'apk'), le web (PWA) et iOS
  // gardent toutes les fonctions.
  var IS_NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  var PLATFORM = window.Capacitor && typeof window.Capacitor.getPlatform === 'function' ? window.Capacitor.getPlatform() : 'web';
  var CANAL = window.DWADZ_CANAL === 'apk' ? 'apk' : 'play';
  var SANTE_REDUITE = PLATFORM === 'android' && CANAL === 'play';
  if (SANTE_REDUITE) document.documentElement.classList.add('sante-reduite');

  var state = {
    view: 'home',
    history: ['home'],
    nom: { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [], fromCache: false },
    alertes: { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [], annee: '' },
    crit: { query: '', loading: false, items: [], all: [], loaded: false, reqId: 0 },
    search: { query: '', scope: 'all', loading: false, items: [], debounceTimer: null, facets: {}, facettes: null, info: null, lastKey: '', allergie: loadAllergie(), bilanAllergie: null },
    actu: { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [] },
    recent: JSON.parse(localStorage.getItem('dwadz.recentSearches') || '[]'),
    garde: {
      wilayaCode: '', communeCode: '', communeName: '',
      mode: 'now', coverage: [], coverageLoaded: false,
      current: null, daySchedule: [], coverageMeta: null,
      userPos: null, geoAttempted: false,
      map: null, markers: [],
      monthStr: '', monthData: null, monthLoading: false, monthCoverage: null,
    },
    annuaire: { wilayaCode: '', communeCode: '', items: [], loading: false, map: null, markers: [] },
  };

  // Allergie connue (filtre de recherche) : gardée sur le téléphone seulement.
  // Appelée à l'initialisation de `state`, avant ce `var` : la clé y est donc écrite en dur.
  var ALLERGIE_KEY = 'dwadz.search.allergie';
  function loadAllergie() {
    if (SANTE_REDUITE) return null;
    try {
      var a = JSON.parse(localStorage.getItem('dwadz.search.allergie') || 'null');
      var known = (window.DwaDZ_ALLERGIES || []).some(function (c) { return a && c.code === a.code; });
      return known ? { code: a.code, mode: a.mode === 'masquer' ? 'masquer' : 'signaler' } : null;
    } catch (e) { return null; }
  }
  function allergieChoix(code) {
    return (window.DwaDZ_ALLERGIES || []).filter(function (c) { return c.code === code; })[0] || null;
  }

  // ---------------- Navigation ----------------

  function showView(name, opts) {
    opts = opts || {};
    if (SANTE_REDUITE && name === 'interactions') return;
    document.querySelectorAll('.view').forEach(function (el) { el.classList.remove('active'); });
    var el = document.getElementById('view-' + name);
    if (!el) return;
    el.classList.add('active');
    state.view = name;
    if (!opts.skipHistory) {
      state.history.push(name);
    }

    showAdFor(name);
    if (name !== 'home') trackAppEvent('/app/ecran/' + name);

    if (name === 'nomenclature') {
      if (state.nom.items.length === 0) loadNomenclaturePage(true);
      else renderNomenclature(true, false);
    }
    if (name === 'alertes') {
      if (state.alertes.items.length === 0) loadAlertesPage(true);
      else renderAlertes(true, false);
    }
    if (name === 'actualites') {
      if (state.actu.items.length === 0) loadActualitesPage(true);
      else renderActualites(true, false);
    }
    if (name === 'critiques') {
      loadCritical();
    }
    if (name === 'recherche') {
      renderRecentChips();
      if (state.search.items.length) renderSearchResults();
    }
    if (name === 'garde') {
      ensureGardeReady();
    }
    if (name === 'annuaire') {
      ensureAnnuaireReady();
    }
  }

  function goBack() {
    if (state.history.length > 1) {
      state.history.pop();
      var prev = state.history[state.history.length - 1];
      showView(prev, { skipHistory: true });
      return true;
    }
    return false;
  }

  document.querySelectorAll('[data-nav]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-nav');
      if (target === 'home') {
        state.history = ['home'];
        showView('home', { skipHistory: true });
      } else {
        showView(target);
      }
    });
  });

  // ---------------- Réseau / hors-ligne ----------------

  var offlineBanner = document.getElementById('offlineBanner');
  var netState = { online: navigator.onLine };

  function isOnline() { return netState.online; }

  function setOffline(isOffline) {
    netState.online = !isOffline;
    offlineBanner.classList.toggle('show', isOffline);
  }

  function checkNetwork() {
    setOffline(!navigator.onLine);
  }
  window.addEventListener('online', checkNetwork);
  window.addEventListener('offline', checkNetwork);
  checkNetwork();

  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Network) {
    window.Capacitor.Plugins.Network.addListener('networkStatusChange', function (status) {
      setOffline(!status.connected);
    });
    // navigator.onLine peut être imprécis dans la WebView native au démarrage :
    // on affine avec le statut réseau natif dès que possible.
    window.Capacitor.Plugins.Network.getStatus().then(function (status) {
      setOffline(!status.connected);
    }).catch(function () {});
  }

  // Distingue "pas de réseau" (device hors ligne) de "serveur indisponible"
  // (device connecté mais dzair-pharma.net injoignable ou en erreur 5xx) :
  // c'est cette distinction que l'utilisateur voit dans les écrans d'erreur.
  function classifyError(err) {
    if (err && typeof err.status === 'number') {
      return err.status >= 500 ? 'server' : 'generic';
    }
    return isOnline() ? 'server' : 'offline';
  }

  function errorStateHtml(err, screenKey, retryId) {
    var reason = classifyError(err);
    var msg = t(screenKey) + ' ' + t('error.reason.' + reason);
    return '<div class="error-state">' + escapeHtml(msg) + '<br/><button class="primary-btn" id="' + retryId + '">' + escapeHtml(t('common.retry')) + '</button></div>';
  }

  function skeletonCardsHtml(n) {
    var card = '<div class="skeleton-card"><div class="skeleton-line w-60"></div><div class="skeleton-line w-80"></div><div class="skeleton-line w-40"></div></div>';
    return new Array((n || 3) + 1).join(card);
  }

  // Bouton "retour" matériel Android : navigue dans l'app, ne quitte
  // l'app que depuis l'écran d'accueil.
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('backButton', function () {
      if (!goBack()) {
        window.Capacitor.Plugins.App.exitApp();
      }
    });
  }

  function nativeHttp() {
    return window.Capacitor &&
      window.Capacitor.Plugins &&
      window.Capacitor.Plugins.CapacitorHttp;
  }

  function httpError(status) {
    var err = new Error('HTTP ' + status);
    err.status = status;
    return err;
  }

  async function httpGet(path, accept) {
    var url = API_BASE + path;
    var headers = { Accept: accept || 'application/json' };
    var native = nativeHttp();

    if (native && typeof native.get === 'function') {
      var response = await native.get({ url: url, headers: headers });
      var status = response.status || 0;
      if (status < 200 || status >= 300) throw httpError(status);
      return response.data;
    }

    var res = await fetch(url, { headers: headers });
    if (!res.ok) throw httpError(res.status);
    return accept === 'text/csv' ? res.text() : res.json();
  }

  async function apiGet(path) {
    var data = await httpGet(path, 'application/json');
    return typeof data === 'string' ? JSON.parse(data) : data;
  }

  async function apiGetText(path) {
    var data = await httpGet(path, 'text/csv');
    return typeof data === 'string' ? data : String(data == null ? '' : data);
  }

  async function apiPost(path, body) {
    var url = API_BASE + path;
    var headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    var native = nativeHttp();

    if (native && typeof native.post === 'function') {
      var response = await native.post({ url: url, headers: headers, data: body });
      var status = response.status || 0;
      if (status < 200 || status >= 300) throw httpError(status);
      return response.data;
    }

    var res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body) });
    if (!res.ok) throw httpError(res.status);
    try { return await res.json(); } catch (e) { return null; }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  // ---------------- Toast ----------------

  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  function showToast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1800);
  }

  // ---------------- Sheet (détail) ----------------

  var sheetBackdrop = document.getElementById('sheetBackdrop');
  var sheet = document.getElementById('sheet');
  var sheetContent = document.getElementById('sheetContent');

  function closeSheet() {
    sheet.classList.remove('show');
    sheetBackdrop.classList.remove('show');
  }
  sheetBackdrop.addEventListener('click', closeSheet);

  // Requête volontairement précise (nom de marque + dosage + forme +
  // laboratoire, jamais juste la DCI) pour que les premiers résultats
  // d'images soient bien la boîte de CE médicament vendu en Algérie, et
  // pas un générique homonyme d'un autre marché.
  function googleBoxSearchHref(item) {
    var name = item.nom_marque || item.dci || '';
    var parts = [name];
    if (item.nom_marque && item.dci && item.dci !== item.nom_marque) parts.push(item.dci);
    if (item.dosage) parts.push(item.dosage);
    if (item.forme) parts.push(item.forme);
    if (item.labo) parts.push(item.labo);
    parts.push('boîte médicament Algérie');
    return 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(parts.filter(Boolean).join(' '));
  }

  function openDetailSheet(item) {
    var fields = [
      [t('field.dci'), item.dci],
      [t('field.nom_marque'), item.nom_marque],
      [t('field.forme'), item.forme],
      [t('field.dosage'), item.dosage],
      [t('field.labo'), item.labo],
      [t('field.pays'), item.pays],
      [t('field.n_enreg'), item.n_enreg],
      [t('field.type'), typeLabel(item.type_prod)],
      [t('field.statut'), item.statut === 'F' ? t('nom.statut.f') : (item.statut === 'I' ? t('nom.statut.i') : item.statut)],
      [t('field.annee'), item.annee],
      [t('field.retrait_annee'), item.retrait_annee],
      [t('field.date_retrait'), item.date_retrait],
      [t('field.motif_retrait'), item.motif_retrait],
      [t('field.code_atc'), item.code_atc],
    ].filter(function (f) { return f[1] !== null && f[1] !== undefined && f[1] !== ''; });

    var badges = '';
    var allergieFlag = allergieFlagHtml(item.allergie);
    if (item.is_critical) badges += '<span class="badge critical">' + escapeHtml(t('badge.critical')) + (item.critical_class_therapeutique ? ' · ' + escapeHtml(item.critical_class_therapeutique) : '') + '</span>';

    sheetContent.innerHTML =
      '<div class="sheet-head"><span class="sheet-icon" id="sheetIcon">' + formeIconHtml(item.forme, 52) + '</span>' +
      '<h2>' + escapeHtml(item.nom_marque || item.dci || t('sheet.defaultTitle')) + '</h2></div>' +
      '<div class="badges" style="margin-bottom:10px">' + badges + '</div>' +
      allergieFlag +
      fields.map(function (f) {
        return '<div class="row"><span class="k">' + escapeHtml(f[0]) + '</span><span class="v">' + escapeHtml(f[1]) + '</span></div>';
      }).join('') +
      '<div id="sheetFiche"></div>' +
      '<div class="sheet-actions">' +
      '<button id="sheetCopy">' + escapeHtml(t('sheet.copy')) + '</button>' +
      '<button id="sheetShare">' + escapeHtml(t('sheet.share')) + '</button>' +
      '<a id="sheetGoogleSearch" href="' + googleBoxSearchHref(item) + '" target="_blank" rel="noopener">' + escapeHtml(t('sheet.googleSearch')) + '</a>' +
      '</div>';

    document.getElementById('sheetCopy').addEventListener('click', function () {
      var text = item.dci || item.nom_marque || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { showToast(t('toast.copied')); });
      }
    });
    document.getElementById('sheetShare').addEventListener('click', function () {
      var text = [item.nom_marque, item.dci, item.dosage, item.labo].filter(Boolean).join(' — ');
      if (navigator.share) {
        navigator.share({ title: 'DwaDZ', text: text }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () { showToast(t('toast.copiedClipboard')); });
      }
    });

    sheet.scrollTop = 0;
    sheet.classList.add('show');
    sheetBackdrop.classList.add('show');
    loadFiche(item);
  }

  // Icône de forme galénique (lib/dwadz-icons du site) : contenant + pastille de voie + modificateurs.
  // `codes` : voies EDQM de la fiche quand on les connaît, sinon la voie est déduite du libellé.
  function formeIconHtml(forme, size, codes) {
    if (!forme || !window.DwaIcons) return '';
    try {
      return window.DwaIcons.html(String(forme), { codes: codes || [], lang: I18N.getLang() === 'ar' ? 'ar' : 'fr', size: size || 32 });
    } catch (e) { return ''; }
  }

  function typeLabel(code) {
    var map = { GE: 'nom.type.ge', I: 'nom.type.i', RE: 'nom.type.re', BIO: 'nom.type.bio' };
    return map[code] ? t(map[code]) : code;
  }

  function typeBadgeHtml(type) {
    if (!type) return '';
    return '<span class="badge ge">' + escapeHtml(typeLabel(type)) + '</span>';
  }

  // ---------------- Nomenclature ----------------

  var nomList = document.getElementById('nomList');
  var nomFilterToggle = document.getElementById('nomFilterToggle');
  var nomFilters = document.getElementById('nomFilters');
  var nomMode = document.getElementById('nomMode');
  var nomType = document.getElementById('nomType');
  var nomStatut = document.getElementById('nomStatut');
  var nomAnnee = document.getElementById('nomAnnee');

  nomFilterToggle.addEventListener('click', function () {
    nomFilters.style.display = nomFilters.style.display === 'none' ? 'flex' : 'none';
  });

  [nomMode, nomType, nomStatut, nomAnnee].forEach(function (el) {
    el.addEventListener('change', function () { resetAndLoadNomenclature(); });
  });

  function resetAndLoadNomenclature() {
    state.nom = { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [], fromCache: false };
    nomList.innerHTML = '';
    loadNomenclaturePage(true);
  }

  function nomenclatureParams() {
    var p = new URLSearchParams();
    p.set('page', String(state.nom.page));
    p.set('limit', String(state.nom.limit));
    p.set('mode', nomMode.value);
    if (nomMode.value === 'removed') {
      // Le endpoint /api/medicaments ignore "annee" en mode "removed" : le
      // filtre par année pour les retraits utilise un paramètre dédié.
      if (nomAnnee.value) p.set('removed_year', nomAnnee.value);
    } else {
      if (nomType.value) p.set('type_prod', nomType.value);
      if (nomStatut.value) p.set('statut', nomStatut.value);
      if (nomAnnee.value) p.set('annee', nomAnnee.value);
    }
    return p;
  }

  async function loadNomenclaturePage(first) {
    if (state.nom.loading || state.nom.done) return;
    state.nom.loading = true;
    renderNomenclature(first, true);

    try {
      var data = await apiGet('/api/medicaments?' + nomenclatureParams().toString());
      state.nom.items = state.nom.items.concat(data.data || []);
      state.nom.done = !data.pagination || !data.pagination.hasNext;
      state.nom.page += 1;
      state.nom.loading = false;
      state.nom.fromCache = false;
      renderNomenclature(first, false);
      saveNomCache();
    } catch (err) {
      state.nom.loading = false;
      console.error('[nomenclature] load failed:', err);
      // Réseau instable fréquent : au premier chargement d'un écran vide,
      // si l'appareil est hors ligne on retombe sur la dernière nomenclature
      // consultée avec succès plutôt que d'afficher un simple écran d'erreur.
      if (first && classifyError(err) === 'offline') {
        var cached = loadNomCache();
        if (cached && cached.items && cached.items.length) {
          state.nom.items = cached.items;
          state.nom.done = true;
          state.nom.fromCache = true;
          renderNomenclature(first, false);
          return;
        }
      }
      renderNomenclature(first, false, err);
    }
  }

  // Rendu générique d'une liste paginée ("Charger plus"). Sur le premier
  // chargement (ou un reset de filtres) on rend tout ; ensuite on ne fait
  // qu'ajouter les nouvelles cartes sans jamais toucher aux nœuds déjà
  // affichés. Remplacer tout le innerHTML à chaque page interrompait le
  // scroll momentum de la WebView iOS (les couches déjà rendues sont
  // détruites puis recréées), ce qui rendait le défilement saccadé/bloqué.
  function renderPaginatedList(cfg) {
    var container = cfg.container;
    var listState = cfg.state;
    var cardSelector = cfg.cardSelector || '.result-card';
    var attachFn = cfg.attachFn || attachCardHandlers;

    if (cfg.first && cfg.isLoading) {
      container.innerHTML = skeletonCardsHtml(4);
      return;
    }
    if (cfg.err) {
      container.innerHTML = errorStateHtml(cfg.err, cfg.errorKey, cfg.retryId);
      document.getElementById(cfg.retryId).addEventListener('click', function () { cfg.loadPageFn(cfg.first); });
      return;
    }
    if (listState.items.length === 0) {
      container.innerHTML = '<div class="empty-state">' + escapeHtml(t(cfg.emptyKey)) + '</div>';
      return;
    }

    var cacheNoteHtml = listState.fromCache
      ? '<div class="cache-note">' + escapeHtml(t('offline.cacheNote')) + '</div>'
      : '';

    function loadMoreHtml() {
      return listState.done
        ? ''
        : '<button class="load-more-btn" id="' + cfg.loadMoreId + '"' + (listState.loading ? ' disabled' : '') + '>' +
          escapeHtml(listState.loading ? t('common.loading') : t('common.loadMore')) + '</button>';
    }
    function bindLoadMore() {
      var btn = document.getElementById(cfg.loadMoreId);
      if (btn) btn.addEventListener('click', function () { cfg.loadPageFn(false); });
    }

    if (cfg.first) {
      container.innerHTML = cacheNoteHtml + listState.items.map(function (item, idx) {
        return cfg.itemHtml(item, idx);
      }).join('') + loadMoreHtml();
      attachFn(container, listState.items);
      bindLoadMore();
      return;
    }

    var existingBtn = document.getElementById(cfg.loadMoreId);
    var renderedCount = container.querySelectorAll(cardSelector).length;
    var newItemsHtml = listState.items.slice(renderedCount).map(function (item, i) {
      return cfg.itemHtml(item, renderedCount + i);
    }).join('');

    if (existingBtn) {
      existingBtn.insertAdjacentHTML('beforebegin', newItemsHtml);
      existingBtn.outerHTML = loadMoreHtml();
    } else {
      container.insertAdjacentHTML('beforeend', newItemsHtml + loadMoreHtml());
    }
    attachFn(container, listState.items);
    bindLoadMore();
  }

  function renderNomenclature(first, isLoading, err) {
    renderPaginatedList({
      container: nomList,
      state: state.nom,
      first: first,
      isLoading: isLoading,
      err: err,
      itemHtml: function (med, idx) { return resultCardHtml(med, idx, 'nom'); },
      errorKey: 'error.nom',
      emptyKey: 'empty.nom',
      retryId: 'nomRetry',
      loadMoreId: 'nomLoadMore',
      loadPageFn: loadNomenclaturePage,
    });
  }

  function saveNomCache() {
    try {
      var payload = {
        items: state.nom.items.slice(0, NOM_CACHE_MAX),
        savedAt: Date.now(),
      };
      localStorage.setItem(NOM_CACHE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function loadNomCache() {
    try { return JSON.parse(localStorage.getItem(NOM_CACHE_KEY) || 'null'); } catch (e) { return null; }
  }

  // ---------------- Médicaments en alertes (retraits par année) ----------------

  var alertList = document.getElementById('alertList');
  var alertAnnee = document.getElementById('alertAnnee');

  alertAnnee.addEventListener('change', function () { resetAndLoadAlertes(); });

  function resetAndLoadAlertes() {
    state.alertes = { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [], annee: alertAnnee.value };
    alertList.innerHTML = '';
    loadAlertesPage(true);
  }

  function alertesParams() {
    var p = new URLSearchParams();
    p.set('page', String(state.alertes.page));
    p.set('limit', String(state.alertes.limit));
    p.set('mode', 'removed');
    // Le endpoint /api/medicaments ignore "annee" en mode "removed" : le
    // filtre par année pour les retraits utilise un paramètre dédié.
    if (state.alertes.annee) p.set('removed_year', state.alertes.annee);
    return p;
  }

  async function loadAlertesPage(first) {
    if (state.alertes.loading || state.alertes.done) return;
    state.alertes.loading = true;
    renderAlertes(first, true);

    try {
      var data = await apiGet('/api/medicaments?' + alertesParams().toString());
      state.alertes.items = state.alertes.items.concat(data.data || []);
      state.alertes.done = !data.pagination || !data.pagination.hasNext;
      state.alertes.page += 1;
      state.alertes.loading = false;
      renderAlertes(first, false);
    } catch (err) {
      state.alertes.loading = false;
      console.error('[alertes] load failed:', err);
      renderAlertes(first, false, err);
    }
  }

  function renderAlertes(first, isLoading, err) {
    renderPaginatedList({
      container: alertList,
      state: state.alertes,
      first: first,
      isLoading: isLoading,
      err: err,
      itemHtml: function (med, idx) { return resultCardHtml(med, idx, 'alertes'); },
      errorKey: 'error.alertes',
      emptyKey: 'empty.alertes',
      retryId: 'alertRetry',
      loadMoreId: 'alertLoadMore',
      loadPageFn: loadAlertesPage,
    });
  }

  function resultCardHtml(med, idx, prefix) {
    var badges = typeBadgeHtml(med.type_prod);
    if (med.statut === 'F') badges += '<span class="badge local">' + escapeHtml(t('badge.local')) + '</span>';
    if (med.is_critical) badges += '<span class="badge critical">' + escapeHtml(t('badge.critical')) + '</span>';
    // mode=removed (écran "alertes") renvoie retrait_annee, pas date_retrait.
    if (med.date_retrait || med.retrait_annee) {
      badges += '<span class="badge retrait">' + escapeHtml(med.retrait_annee ? t('badge.retrait.year', { year: med.retrait_annee }) : t('badge.retrait')) + '</span>';
    }

    return (
      '<div class="result-card with-icon" data-idx="' + idx + '" data-list="' + prefix + '">' +
      '<span class="card-icon">' + formeIconHtml(med.forme, 34) + '</span>' +
      '<div class="title">' + escapeHtml(med.nom_marque || med.dci) + '</div>' +
      '<div class="subtitle">' + escapeHtml(med.dci) + (med.dosage ? ' · ' + escapeHtml(med.dosage) : '') + (med.forme ? ' · ' + escapeHtml(med.forme) : '') + '</div>' +
      '<div class="subtitle">' + escapeHtml(med.labo || '') + (med.pays ? ' · ' + escapeHtml(med.pays) : '') + '</div>' +
      (badges ? '<div class="badges">' + badges + '</div>' : '') +
      '</div>'
    );
  }

  function attachCardHandlers(container, items) {
    container.querySelectorAll('.result-card:not([data-bound])').forEach(function (card) {
      card.setAttribute('data-bound', '1');
      card.addEventListener('click', function () {
        var idx = parseInt(card.getAttribute('data-idx'), 10);
        openDetailSheet(items[idx]);
      });
    });
  }

  // ---------------- Médicaments critiques ----------------
  // Pas d'API JSON publique dédiée : on réutilise l'export CSV existant
  // (/api/critical/export) et on le parse côté client. Le CSV complet n'est
  // téléchargé qu'une fois (mis en cache dans state.crit.all) ; la recherche
  // filtre ensuite localement au lieu de refaire un aller-retour réseau à
  // chaque frappe, ce qui rendait l'écran très lent à l'usage.

  var critList = document.getElementById('critList');
  var critQuery = document.getElementById('critQuery');
  var critRefresh = document.getElementById('critRefresh');
  var critDebounce = null;

  critQuery.addEventListener('input', function () {
    clearTimeout(critDebounce);
    critDebounce = setTimeout(applyCriticalFilter, 150);
  });
  critRefresh.addEventListener('click', function () { loadCritical(true); });

  function normalizeSearch(str) {
    return String(str == null ? '' : str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function applyCriticalFilter() {
    var q = normalizeSearch(critQuery.value.trim());
    state.crit.items = !q ? state.crit.all : state.crit.all.filter(function (row) {
      return [row.DCI, row.Forme, row.Dosage, row['Classe thérapeutique'], row.Correspondances].some(function (v) {
        return normalizeSearch(v).indexOf(q) !== -1;
      });
    });
    renderCritical();
  }

  function parseCsv(text) {
    var clean = text.replace(/^﻿/, '');
    var lines = clean.split(/\r?\n/).filter(function (l) { return l.length > 0; });
    if (lines.length === 0) return [];

    function splitLine(line) {
      var out = [];
      var cur = '';
      var inQuotes = false;
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (inQuotes) {
          if (c === '"') {
            if (line[i + 1] === '"') { cur += '"'; i++; } else { inQuotes = false; }
          } else { cur += c; }
        } else if (c === '"') {
          inQuotes = true;
        } else if (c === ';') {
          out.push(cur); cur = '';
        } else { cur += c; }
      }
      out.push(cur);
      return out;
    }

    var header = splitLine(lines[0]);
    return lines.slice(1).map(function (line) {
      var cols = splitLine(line);
      var obj = {};
      header.forEach(function (h, i) { obj[h] = cols[i] || ''; });
      return obj;
    });
  }

  async function loadCritical(forceRefresh) {
    if (state.crit.loaded && !forceRefresh) {
      applyCriticalFilter();
      return;
    }
    state.crit.loading = true;
    var reqId = ++state.crit.reqId;
    critList.innerHTML = skeletonCardsHtml(4);
    try {
      var text = await apiGetText('/api/critical/export?format=csv');
      if (reqId !== state.crit.reqId) return; // une requête plus récente a pris le relais
      state.crit.all = parseCsv(text);
      state.crit.loaded = true;
      state.crit.loading = false;
      applyCriticalFilter();
    } catch (err) {
      if (reqId !== state.crit.reqId) return;
      state.crit.loading = false;
      console.error('[critiques] load failed:', err);
      critList.innerHTML = errorStateHtml(err, 'error.crit', 'critRetry');
      document.getElementById('critRetry').addEventListener('click', function () { loadCritical(true); });
    }
  }

  function renderCritical() {
    if (state.crit.items.length === 0) {
      critList.innerHTML = '<div class="empty-state">' + escapeHtml(t('empty.crit')) + '</div>';
      return;
    }
    critList.innerHTML = state.crit.items.map(function (row, idx) {
      var count = parseInt(row['Nombre correspondances'], 10) || 0;
      var countText = t(count === 1 ? 'crit.matchCount' : 'crit.matchCount.plural', { count: count });
      return (
        '<div class="result-card" data-idx="' + idx + '">' +
        '<div class="title">' + escapeHtml(row.DCI) + '</div>' +
        '<div class="subtitle">' + escapeHtml(row.Forme) + (row.Dosage ? ' · ' + escapeHtml(row.Dosage) : '') + '</div>' +
        (row['Classe thérapeutique'] ? '<div class="subtitle">' + escapeHtml(row['Classe thérapeutique']) + '</div>' : '') +
        '<div class="badges">' +
        '<span class="badge critical">' + escapeHtml(t('badge.critical')) + '</span>' +
        '<span class="badge">' + escapeHtml(countText) + '</span>' +
        '</div>' +
        '</div>'
      );
    }).join('');

    critList.querySelectorAll('.result-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var idx = parseInt(card.getAttribute('data-idx'), 10);
        var row = state.crit.items[idx];
        openCriticalDetail(row);
      });
    });
  }

  function openCriticalDetail(row) {
    var matches = (row.Correspondances || '').split(' ; ').filter(Boolean);
    sheetContent.innerHTML =
      '<h2>' + escapeHtml(row.DCI) + '</h2>' +
      '<div class="row"><span class="k">' + escapeHtml(t('field.forme')) + '</span><span class="v">' + escapeHtml(row.Forme) + '</span></div>' +
      '<div class="row"><span class="k">' + escapeHtml(t('field.dosage')) + '</span><span class="v">' + escapeHtml(row.Dosage) + '</span></div>' +
      '<div class="row"><span class="k">' + escapeHtml(t('field.classe_therapeutique')) + '</span><span class="v">' + escapeHtml(row['Classe thérapeutique']) + '</span></div>' +
      '<h2 style="margin-top:16px;font-size:0.95rem">' + escapeHtml(t('crit.correspondances.title')) + '</h2>' +
      (matches.length
        ? matches.map(function (m) { return '<div class="row"><span class="v" style="text-align:left">' + escapeHtml(m) + '</span></div>'; }).join('')
        : '<div class="empty-state">' + escapeHtml(t('crit.correspondances.empty')) + '</div>');
    sheet.classList.add('show');
    sheetBackdrop.classList.add('show');
  }

  // ---------------- Recherche depuis l'accueil ----------------
  // Barre de recherche persistante sur l'écran d'accueil : évite de forcer
  // une navigation vers "Recherche" juste pour taper une requête.

  var homeSearchInput = document.getElementById('homeSearchInput');
  var homeSearchDebounce = null;

  function goToHomeSearchQuery(q) {
    q = (q || '').trim();
    if (!q) return;
    searchQuery.value = q;
    homeSearchInput.value = '';
    showView('recherche');
    runSearch();
  }

  homeSearchInput.addEventListener('input', function () {
    clearTimeout(homeSearchDebounce);
    var q = homeSearchInput.value;
    homeSearchDebounce = setTimeout(function () { goToHomeSearchQuery(q); }, 350);
  });
  homeSearchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      clearTimeout(homeSearchDebounce);
      goToHomeSearchQuery(homeSearchInput.value);
    }
  });

  // ---------------- Recherche ----------------

  var searchList = document.getElementById('searchList');
  var searchQuery = document.getElementById('searchQuery');
  var searchScope = document.getElementById('searchScope');
  var recentChips = document.getElementById('recentChips');
  var searchAdvToggle = document.getElementById('searchAdvToggle');
  var searchFacets = document.getElementById('searchFacets');
  var FACET_KEYS = ['voie', 'forme', 'dosage', 'origine'];
  var searchAllergie = document.getElementById('searchAllergie');
  var searchAllergieMode = document.getElementById('searchAllergieMode');

  function renderAllergieSelect() {
    var list = window.DwaDZ_ALLERGIES || [];
    var cur = state.search.allergie;
    var opt = function (c) {
      return '<option value="' + escapeHtml(c.code) + '"' + (cur && cur.code === c.code ? ' selected' : '') + '>' +
        escapeHtml(c.fr + (c.proche ? ' ≈' : '')) + '</option>';
    };
    searchAllergie.innerHTML = '<option value="">' + escapeHtml(t('allergie.none')) + '</option>' +
      '<optgroup label="' + escapeHtml(t('allergie.classes')) + '">' + list.filter(function (c) { return c.classe; }).map(opt).join('') + '</optgroup>' +
      '<optgroup label="' + escapeHtml(t('allergie.substances')) + '">' + list.filter(function (c) { return !c.classe; }).map(opt).join('') + '</optgroup>';
    searchAllergieMode.value = cur ? cur.mode : 'signaler';
    searchAllergieMode.disabled = !cur;
    searchAllergie.classList.toggle('active', !!cur);
  }

  function setAllergie(a) {
    state.search.allergie = a;
    if (a) localStorage.setItem(ALLERGIE_KEY, JSON.stringify(a));
    else localStorage.removeItem(ALLERGIE_KEY);
    renderAllergieSelect();
    runSearch();
  }

  searchAllergie.addEventListener('change', function () {
    setAllergie(searchAllergie.value ? { code: searchAllergie.value, mode: searchAllergieMode.value === 'masquer' ? 'masquer' : 'signaler' } : null);
  });
  searchAllergieMode.addEventListener('change', function () {
    if (state.search.allergie) setAllergie({ code: state.search.allergie.code, mode: searchAllergieMode.value === 'masquer' ? 'masquer' : 'signaler' });
  });
  renderAllergieSelect();
  // Une allergie enregistrée est un filtre actif : les filtres avancés s'ouvrent pour qu'il reste visible.
  if (state.search.allergie) document.getElementById('searchAdvFilters').style.display = 'flex';
  var searchAdvFilters = document.getElementById('searchAdvFilters');
  var searchLabo = document.getElementById('searchLabo');
  var searchSubstance = document.getElementById('searchSubstance');
  var searchActiveOnly = document.getElementById('searchActiveOnly');

  searchAdvToggle.addEventListener('click', function () {
    searchAdvFilters.style.display = searchAdvFilters.style.display === 'none' ? 'flex' : 'none';
  });

  searchQuery.addEventListener('input', function () {
    clearTimeout(state.search.debounceTimer);
    state.search.debounceTimer = setTimeout(runSearch, 300);
  });
  searchScope.addEventListener('change', runSearch);
  [searchLabo, searchSubstance].forEach(function (el) {
    el.addEventListener('input', function () {
      clearTimeout(state.search.debounceTimer);
      state.search.debounceTimer = setTimeout(runSearch, 300);
    });
  });
  searchActiveOnly.addEventListener('change', runSearch);

  function renderRecentChips() {
    if (state.recent.length === 0) {
      recentChips.innerHTML = '';
      return;
    }
    recentChips.innerHTML = state.recent.map(function (r) {
      return '<button class="chip" data-q="' + escapeHtml(r) + '">' + escapeHtml(r) + '</button>';
    }).join('');
    recentChips.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        searchQuery.value = chip.getAttribute('data-q');
        runSearch();
      });
    });
  }

  function pushRecentSearch(q) {
    if (!q) return;
    state.recent = [q].concat(state.recent.filter(function (r) { return r !== q; })).slice(0, 8);
    localStorage.setItem('dwadz.recentSearches', JSON.stringify(state.recent));
  }

  var lastTrackedSearch = '';
  async function runSearch() {
    var q = searchQuery.value.trim();
    var labo = searchLabo.value.trim();
    var substance = searchSubstance.value.trim();
    if (!q && !labo && !substance) {
      searchList.innerHTML = '';
      searchFacets.innerHTML = '';
      state.search.facettes = null;
      state.search.info = null;
      renderRecentChips();
      return;
    }
    // Une nouvelle saisie remet les facettes à zéro : elles décrivent le lot précédent.
    var key = [q, labo, substance, searchScope.value, searchActiveOnly.checked].join('|');
    if (key !== state.search.lastKey) state.search.facets = {};
    state.search.lastKey = key;
    searchList.innerHTML = skeletonCardsHtml(3);
    try {
      var params = new URLSearchParams({ q: q, scope: searchScope.value, limit: String(SEARCH_RESULTS_LIMIT) });
      if (labo) params.set('labo', labo);
      if (substance) params.set('substance', substance);
      if (searchActiveOnly.checked) params.set('activeOnly', '1');
      FACET_KEYS.forEach(function (f) { if (state.search.facets[f]) params.set(f, state.search.facets[f]); });
      if (state.search.allergie) {
        params.set('allergie', state.search.allergie.code);
        params.set('allergie_mode', state.search.allergie.mode);
      }
      var data = await apiGet('/api/search?' + params.toString());
      state.search.items = data.results || [];
      state.search.facettes = data.facettes || null;
      state.search.facets = data.selection || {};
      state.search.bilanAllergie = data.allergie || null;
      state.search.info = { q: q, fuzzy: !!data.fuzzy, matchedTerm: data.matchedTerm || null, synonymTerm: data.synonymTerm || null, lecture: data.lecture || null };
      pushRecentSearch(q);
      renderRecentChips();
      renderSearchResults();
      if (key !== lastTrackedSearch) { lastTrackedSearch = key; trackAppEvent('/app/recherche'); }
    } catch (err) {
      console.error('[recherche] search failed:', err);
      searchList.innerHTML = errorStateHtml(err, 'error.search', 'searchRetry');
      document.getElementById('searchRetry').addEventListener('click', runSearch);
    }
  }

  function sourceBadge(source) {
    if (source === 'retrait') return '<span class="badge retrait">' + escapeHtml(t('badge.retrait')) + '</span>';
    if (source === 'non_renouvele') return '<span class="badge retrait">' + escapeHtml(t('badge.nonrenouvele')) + '</span>';
    return '';
  }

  // Facettes (voie, forme, dosage, origine) calculées par le serveur sur le
  // lot de résultats : un <select> par groupe qui propose au moins 2 valeurs.
  function renderSearchFacets() {
    var fac = state.search.facettes;
    var ar = I18N.getLang() === 'ar';
    if (!fac) { searchFacets.innerHTML = ''; return; }
    searchFacets.innerHTML = FACET_KEYS.map(function (f) {
      var opts = fac[f] || [];
      var sel = state.search.facets[f] || '';
      if (opts.length < 2 && !sel) return '';
      return '<select data-facet="' + f + '"' + (sel ? ' class="active"' : '') + '><option value="">' + escapeHtml(t('search.facet.' + f)) + '</option>' +
        opts.map(function (o) {
          return '<option value="' + escapeHtml(o.id) + '"' + (o.id === sel ? ' selected' : '') + '>' +
            escapeHtml((ar && o.libelle_ar) || o.libelle) + ' (' + o.n + ')</option>';
        }).join('') + '</select>';
    }).join('');
    searchFacets.querySelectorAll('[data-facet]').forEach(function (el) {
      el.addEventListener('change', function () {
        var f = el.getAttribute('data-facet');
        if (el.value) state.search.facets[f] = el.value; else delete state.search.facets[f];
        runSearch();
      });
    });
  }

  function searchInfoHtml() {
    var info = state.search.info;
    if (!info || !info.fuzzy || !state.search.items.length) return '';
    var ignores = (info.lecture && info.lecture.compris && info.lecture.compris.sansIgnore) || [];
    if (ignores.length) return '<div class="search-astuce">⚠️ ' + escapeHtml(t('search.sans', { mots: ignores.join(', ') })) + '</div>';
    var corr = ((info.lecture && info.lecture.corrections) || []).filter(function (c) { return c.par === 'orthographe'; });
    var msg = info.matchedTerm
      ? t(info.synonymTerm ? 'search.fuzzy.substanceSyn' : 'search.fuzzy.substance', { q: info.q, terme: info.matchedTerm, syn: info.synonymTerm })
      : corr.length
        ? corr.map(function (c) { return t('search.fuzzy.corrige', { q: c.de, terme: c.vers.slice(0, 4).join(', ').toUpperCase() }); }).join(' ')
        : t(info.lecture ? 'search.fuzzy.presentation' : 'search.fuzzy.closest', { q: info.q });
    return '<div class="search-astuce">💡 ' + escapeHtml(msg) + '</div>';
  }

  // Rien trouvé : dire quel mot manque et proposer, à part, des noms proches (jamais une autre substance à la place).
  function searchProchesHtml() {
    var l = state.search.info && state.search.info.lecture;
    if (!l || (!l.introuvable.length && !l.proches.length)) return '';
    return '<div class="search-astuce">' +
      (l.introuvable.length ? escapeHtml(t('search.introuvable', { mots: l.introuvable.join(', ') })) : '') +
      (l.proches.length ? '<div>' + escapeHtml(t('search.proches')) + '</div><div class="recent-chips">' + l.proches.map(function (n) {
        return '<button type="button" class="chip" dir="ltr" data-proche="' + escapeHtml(n) + '">' + escapeHtml(n) + '</button>';
      }).join('') + '</div>' : '') + '</div>';
  }

  // Bandeau du filtre « allergie connue » actif, avec ce que le serveur a trouvé.
  function allergieBannerHtml() {
    var a = state.search.allergie;
    if (!a || SANTE_REDUITE) return '';
    var c = allergieChoix(a.code);
    var b = state.search.bilanAllergie;
    var bilan = '';
    if (b && b.code === a.code) {
      bilan = a.mode === 'masquer'
        ? t('allergie.bilan.masques', { n: b.masques })
        : t('allergie.bilan.signales', { n: b.signales }) +
          (b.signales_total > b.signales ? ' ' + t('allergie.bilan.audela', { n: b.signales_total - b.signales }) : '');
    }
    return '<div class="allergie-banner"><div><b>' + escapeHtml(t('allergie.active')) + '</b> ' +
      '<span dir="ltr">HDO ' + escapeHtml(a.code) + (c && c.classe ? ' ⊂' : c && c.proche ? ' ≈' : '') + '</span> · ' +
      escapeHtml(c ? c.fr : a.code) + (bilan ? ' — ' + escapeHtml(bilan) : '') + '</div>' +
      '<small>' + escapeHtml(t('allergie.note')) + '</small>' +
      '<button class="icon-btn" id="allergieClear" aria-label="✕">✕</button></div>';
  }

  function allergieFlagHtml(x) {
    if (!x || SANTE_REDUITE) return '';
    var via = x.relation === 'classe' ? t('allergie.viaClasse', { via: x.via }) : t('allergie.viaSubstance', { via: x.via });
    return '<div class="allergie-flag">⚠️ ' + escapeHtml(t('allergie.flag')) + ' · <span dir="ltr">HDO ' + escapeHtml(x.code) +
      (x.relation === 'classe' ? ' ⊂' : x.relation === 'proche' ? ' ≈' : '') + '</span> · ' + escapeHtml(via) + '</div>';
  }

  function rcpBadgeHtml(rcp) {
    if (!rcp) return '';
    var feux = (rcp.feux || []).filter(function (x) { return x.feu; }).map(function (x) {
      return '<span class="feu-dot feu-' + escapeHtml(x.feu) + '" title="' + escapeHtml(t('rcp.feu.' + x.cle)) + '"></span>';
    }).join('');
    return '<span class="badge rcp">📄 ' + escapeHtml(rcp.origine === 'reference' ? t('rcp.badgeRef') : 'RCP') + feux + '</span>';
  }

  function renderSearchResults() {
    renderSearchFacets();
    var bandeau = allergieBannerHtml();
    if (state.search.items.length === 0) {
      searchList.innerHTML = bandeau + '<div class="empty-state">' + escapeHtml(t('empty.search')) + '</div>' + searchProchesHtml();
      searchList.querySelectorAll('[data-proche]').forEach(function (b) {
        b.addEventListener('click', function () { searchQuery.value = b.getAttribute('data-proche'); runSearch(); });
      });
      bindAllergieClear();
      return;
    }
    searchList.innerHTML = bandeau + searchInfoHtml() + state.search.items.map(function (med, idx) {
      var badges = typeBadgeHtml(med.type_prod) + sourceBadge(med.source) + rcpBadgeHtml(med.rcp);
      if (med.is_critical) badges += '<span class="badge critical">' + escapeHtml(t('badge.critical')) + '</span>';
      return (
        '<div class="result-card with-icon' + (med.allergie ? ' allergie' : '') + '" data-idx="' + idx + '">' +
        '<span class="card-icon">' + formeIconHtml(med.forme, 34) + '</span>' +
        '<div class="title">' + escapeHtml(med.nom_marque || med.dci) + '</div>' +
        '<div class="subtitle">' + escapeHtml(med.dci) + (med.dosage ? ' · ' + escapeHtml(med.dosage) : '') + (med.forme ? ' · ' + escapeHtml(med.forme) : '') + '</div>' +
        '<div class="subtitle">' + escapeHtml(med.labo || '') + (med.pays ? ' · ' + escapeHtml(med.pays) : '') + '</div>' +
        (badges ? '<div class="badges">' + badges + '</div>' : '') +
        allergieFlagHtml(med.allergie) +
        '</div>'
      );
    }).join('');

    attachCardHandlers(searchList, state.search.items);
    bindAllergieClear();
  }

  function bindAllergieClear() {
    var btn = document.getElementById('allergieClear');
    if (btn) btn.addEventListener('click', function () { setAllergie(null); });
  }

  // ---------------- Fiche complète : RCP, interactions, alternatives ----------------
  // Source : GET /api/medicament/{source}/{id}?lang= (dzair-pharma.net). Le
  // haut de la feuille (champs déjà connus) s'affiche tout de suite ; ces
  // blocs arrivent ensuite et n'empêchent jamais la consultation de la fiche.

  var NIVEAUX_INTER = ['contre_indication', 'deconseillee', 'precaution_emploi', 'a_prendre_en_compte'];
  var ficheReqId = 0;

  // Les écrans Nomenclature et Alertes lisent /api/medicaments, qui ne
  // renvoie pas "source" : une ligne de retrait porte retrait_annee.
  function ficheRef(item) {
    if (!item || !item.id) return null;
    var source = item.source ||
      ((item.retrait_annee !== undefined && item.retrait_annee !== null) || item.date_retrait ? 'retrait' : 'enregistrement');
    if (['enregistrement', 'retrait', 'non_renouvele'].indexOf(source) < 0) return null;
    return { source: source, id: item.id };
  }

  function formatPpa(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return '';
    return n.toLocaleString(I18N.getLang() === 'ar' ? 'ar-DZ' : 'fr-DZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + t('fiche.da');
  }

  // Liens externes (PDF des RCP, site) : seulement https, ouverts hors de l'app.
  function safeHttps(url) {
    return typeof url === 'string' && /^https:\/\//i.test(url) ? url : '';
  }
  function extLink(url, label, cls) {
    var u = safeHttps(url);
    if (!u) return '';
    return '<a class="' + (cls || 'ext-link') + '" href="' + escapeHtml(u) + '" target="_blank" rel="noopener">' + escapeHtml(label) + '</a>';
  }

  function niveauLabel(n) { return t('inter.niveau.' + n); }

  function interactionItemHtml(it) {
    var partenaire = escapeHtml(it.partenaire) +
      (it.partenaire_est_classe ? ' <span class="inter-tag">' + escapeHtml(t('inter.classe')) + '</span>' : '');
    var membres = '';
    if (it.partenaire_est_classe && it.membres && it.membres.length) {
      membres = '<div class="inter-membres">' + escapeHtml(it.membres.slice(0, 12).map(function (m) { return m.nom; }).join(', ')) +
        (it.membres_total > 12 ? ' … (' + it.membres_total + ')' : '') + '</div>';
    }
    var via = it.via_classe ? '<div class="inter-meta">' + escapeHtml(t('inter.viaClasse', { classe: it.via_classe })) + '</div>' : '';
    var dir = it.langue === 'fr' && I18N.getLang() === 'ar' ? ' dir="ltr"' : '';
    return (
      '<details class="inter-item niv-' + escapeHtml(it.niveau) + '">' +
      '<summary><span class="niv-dot"></span><span class="inter-partenaire">' + partenaire + '</span></summary>' +
      '<div class="inter-body"' + dir + '>' +
      membres + via +
      (it.risque ? '<div class="inter-k">' + escapeHtml(t('inter.risque')) + '</div><div class="inter-v">' + escapeHtml(it.risque) + '</div>' : '') +
      (it.conduite ? '<div class="inter-k">' + escapeHtml(t('inter.conduite')) + '</div><div class="inter-v">' + escapeHtml(it.conduite) + '</div>' : '') +
      (it.mecanisme ? '<div class="inter-k">' + escapeHtml(t('inter.mecanisme')) + '</div><div class="inter-v">' + escapeHtml(it.mecanisme) + '</div>' : '') +
      '<div class="inter-meta">' + escapeHtml(t('inter.source')) + ' : ' + escapeHtml(it.source || 'ANSM') +
      (it.page ? ' · p. ' + escapeHtml(it.page) : '') + '</div>' +
      '</div></details>'
    );
  }

  // Interactions regroupées par niveau de gravité (ordre du thésaurus ANSM).
  function interactionsGroupedHtml(inter) {
    var items = (inter && inter.items) || [];
    if (!items.length) return '';
    return NIVEAUX_INTER.map(function (n) {
      var group = items.filter(function (it) { return it.niveau === n; });
      if (!group.length) return '';
      return '<div class="inter-group"><div class="inter-group-title niv-' + n + '">' +
        escapeHtml(niveauLabel(n)) + ' <span class="count">' + group.length + '</span></div>' +
        group.map(interactionItemHtml).join('') + '</div>';
    }).join('') +
      (inter.repli_fr ? '<p class="fiche-note">' + escapeHtml(t('inter.repliFr')) + '</p>' : '') +
      '<p class="fiche-note">' + escapeHtml(t('inter.thesaurus', { version: inter.version || '' })) + '</p>';
  }

  function rcpHtml(rcps) {
    if (!rcps || !rcps.length) return '';
    return rcps.map(function (r) {
      var origine = r.origine === 'reference' ? t('rcp.reference') : t('rcp.anpp');
      var faits = (r.faits || []).filter(function (f) { return f.epingle; });
      if (!faits.length) faits = (r.faits || []).slice(0, 6);
      var faitsHtml = faits.map(function (f) {
        return '<li class="' + (f.feu ? 'feu-' + escapeHtml(f.feu) : '') + '">' +
          '<span class="rcp-section">' + escapeHtml(f.section) + '</span> ' + escapeHtml(f.libelle) +
          ' ' + extLink(f.pdf_page_url, 'p. ' + f.page, 'page-link') + '</li>';
      }).join('');
      return (
        '<div class="rcp-card">' +
        '<div class="rcp-title">' + escapeHtml(r.nom_commercial) + (r.dosage ? ' · ' + escapeHtml(r.dosage) : '') + '</div>' +
        '<div class="rcp-meta">' + escapeHtml(origine) + (r.laboratoire ? ' · ' + escapeHtml(r.laboratoire) : '') +
        (r.version ? ' · ' + escapeHtml(r.version) : '') + '</div>' +
        (r.rattachement === 'dci' ? '<div class="fiche-note">' + escapeHtml(t('rcp.dciNote')) + '</div>' : '') +
        (faitsHtml ? '<ul class="rcp-faits">' + faitsHtml + '</ul>' : '') +
        // Un seul lien, comme le site : la page de l'éditeur si elle est connue, sinon le document.
        '<div class="sheet-actions">' + extLink(r.lien_source || r.source_url || r.pdf_url, t('rcp.open'), 'primary-link') + '</div>' +
        '</div>'
      );
    }).join('');
  }

  // Allergies HDO dont la substance (ou la classe ATC) de la fiche est le déclencheur documenté.
  function allergiesFicheHtml(list) {
    if (!list || !list.length || SANTE_REDUITE) return '';
    return '<ul class="allergies-fiche">' + list.map(function (a) {
      var signe = a.relation === 'classe' ? ' ⊂' : a.relation === 'proche' ? ' ≈' : '';
      var via = a.relation === 'classe' ? t('allergie.viaClasse', { via: a.via })
        : a.relation === 'proche' ? t('allergie.proche', { via: a.via }) : t('allergie.viaSubstance', { via: a.via });
      return '<li><span class="hdo" dir="ltr">HDO ' + escapeHtml(a.code) + signe + '</span> ' +
        '<b dir="auto">' + escapeHtml(a.libelle) + '</b>' + (a.brouillon ? ' <span class="inter-tag">' + escapeHtml(t('allergie.brouillon')) + '</span>' : '') +
        '<div class="inter-meta">' + escapeHtml(via) + '</div></li>';
    }).join('') + '</ul><p class="fiche-note">' + escapeHtml(t('allergie.ficheNote')) + '</p>';
  }

  function section(title, count, body, open) {
    if (!body) return '';
    return '<details class="fiche-section"' + (open ? ' open' : '') + '><summary>' + escapeHtml(title) +
      (count ? ' <span class="count">' + count + '</span>' : '') + '</summary>' + body + '</details>';
  }

  async function loadFiche(item) {
    var box = document.getElementById('sheetFiche');
    var ref = ficheRef(item);
    if (!box || !ref) return;
    var reqId = ++ficheReqId;
    box.innerHTML = '<div class="skeleton-card"><div class="skeleton-line w-60"></div><div class="skeleton-line w-80"></div></div>';
    var data;
    try {
      data = await apiGet('/api/medicament/' + ref.source + '/' + ref.id + '?lang=' + I18N.getLang());
    } catch (err) {
      if (reqId !== ficheReqId) return;
      console.error('[fiche] load failed:', err);
      box.innerHTML = '<div class="fiche-note">' + escapeHtml(t(SANTE_REDUITE ? 'fiche.errorRcp' : 'fiche.error') + ' ' + t('error.reason.' + classifyError(err))) + '</div>';
      return;
    }
    if (reqId !== ficheReqId || !box.isConnected) return;

    var med = data.medicament || {};
    var voies = med.voies_edqm || [];
    var icon = document.getElementById('sheetIcon');
    if (icon && voies.length) icon.innerHTML = formeIconHtml(item.forme || med.forme, 52, voies.map(function (v) { return v.code; }));
    var rows = '';
    if (voies.length) rows += '<div class="row"><span class="k">' + escapeHtml(t('fiche.voies')) + '</span><span class="v">' + escapeHtml(voies.map(function (v) { return v.libelle; }).join(', ')) + '</span></div>';
    if (med.ppa) rows += '<div class="row"><span class="k">' + escapeHtml(t('fiche.ppa')) + '</span><span class="v">' + escapeHtml(formatPpa(med.ppa)) + '</span></div>';
    if (med.atc_label) rows += '<div class="row"><span class="k">' + escapeHtml(t('fiche.atc')) + '</span><span class="v">' + escapeHtml(med.atc_label) + '</span></div>';
    if (med.liste) rows += '<div class="row"><span class="k">' + escapeHtml(t('fiche.liste')) + '</span><span class="v">' + escapeHtml(med.liste) + '</span></div>';
    if (med.conditionnement) rows += '<div class="row"><span class="k">' + escapeHtml(t('fiche.conditionnement')) + '</span><span class="v">' + escapeHtml(med.conditionnement) + '</span></div>';

    var interData = data.interactions || { items: [] };
    var nInter = interData.items.length;
    var interBody = nInter
      ? interactionsGroupedHtml(interData)
      : (ref.source === 'retrait' ? '' : '<p class="fiche-note">' + escapeHtml(t('inter.noneFiche')) + '</p>');

    var entrantes = (data.interactions_entrantes || []).map(function (x) {
      return '<li>' + escapeHtml(x.nom_commercial) + ' <span class="inter-meta">(' + escapeHtml(x.substance) +
        (x.via_classe ? ', ' + escapeHtml(x.via_classe) : '') + ')</span> ' + extLink(x.pdf_url ? x.pdf_url + '#page=' + x.page : '', 'RCP §' + x.section + ' p. ' + x.page, 'page-link') + '</li>';
    }).join('');

    var alts = (data.alternatifs || []);
    var altsHtml = alts.map(function (a, i) {
      return '<button class="alt-item" data-alt="' + i + '">' + formeIconHtml(a.forme, 24) + ' <b>' + escapeHtml(a.nom_marque) + '</b> <span>' +
        escapeHtml([a.dosage, a.forme, a.labo].filter(Boolean).join(' · ')) + '</span></button>';
    }).join('');

    var siteUrl = safeHttps(data.url);
    box.innerHTML =
      rows +
      (siteUrl ? '<a class="site-fiche-btn" id="sheetSiteFiche" href="' + escapeHtml(siteUrl) + '" target="_blank" rel="noopener">' +
        '<span>' + escapeHtml(t('fiche.siteFull')) + '</span><small>' + escapeHtml(t('fiche.siteFullDesc')) + '</small></a>' : '') +
      (SANTE_REDUITE ? '' : section(t('fiche.allergies'), (data.allergies || []).length, allergiesFicheHtml(data.allergies), false)) +
      section(t('fiche.rcp'), (data.rcps || []).length, rcpHtml(data.rcps), true) +
      (ref.source === 'retrait' || SANTE_REDUITE ? '' : section(t('fiche.interactions'), nInter, interBody, nInter > 0 && nInter <= 8)) +
      (SANTE_REDUITE ? '' : section(t('fiche.entrantes'), (data.interactions_entrantes || []).length, entrantes ? '<p class="fiche-note">' + escapeHtml(t('fiche.entrantesNote')) + '</p><ul class="entrantes">' + entrantes + '</ul>' : '', false)) +
      section(t('fiche.alternatifs'), alts.length, altsHtml, false) +
      '<div class="sheet-actions">' +
      (ref.source === 'retrait' || SANTE_REDUITE ? '' : '<button id="sheetInterCheck">' + escapeHtml(t('fiche.checkInter')) + '</button>') +
      '</div>';

    box.querySelectorAll('[data-alt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = alts[parseInt(btn.getAttribute('data-alt'), 10)];
        if (a) openDetailSheet(a);
      });
    });
    var siteBtn = document.getElementById('sheetSiteFiche');
    if (siteBtn) siteBtn.addEventListener('click', function () { trackAppEvent('/app/fiche-site', med.nom_marque || item.nom_marque); });
    trackAppEvent('/app/fiche', med.nom_marque || item.nom_marque || item.dci);
    var checkBtn = document.getElementById('sheetInterCheck');
    if (checkBtn) {
      checkBtn.addEventListener('click', function () {
        closeSheet();
        interSetSide('A', { type: 'marque', ref: ref.source + ':' + ref.id, libelle: med.nom_marque || item.nom_marque, dci: med.dci || item.dci });
        showView('interactions');
      });
    }
  }

  // ---------------- Interactions entre deux médicaments ----------------
  // Chaque côté est une présentation ("enregistrement:12") ou une substance
  // ("dci:AMIODARONE"). Un seul côté : partenaires d'interaction connus ;
  // deux côtés : GET /api/interactions?a=&b=.

  var inter = { A: null, B: null, timers: {}, reqs: { A: 0, B: 0 }, resultReq: 0 };
  var interResult = document.getElementById('interResult');

  function interSetSide(side, sel) {
    inter[side] = sel;
    document.getElementById('interSuggest' + side).innerHTML = '';
    renderInterChosen(side);
    runInteractions();
  }

  function renderInterChosen(side) {
    var sel = inter[side];
    var chosen = document.getElementById('interChosen' + side);
    var input = document.getElementById('interInput' + side);
    if (sel) {
      chosen.innerHTML = '<span class="inter-chip"><b>' + escapeHtml(sel.libelle) + '</b>' +
        (sel.type === 'marque' && sel.dci && sel.dci !== sel.libelle ? ' <small>' + escapeHtml(sel.dci) + '</small>' : '') +
        (sel.type === 'substance' ? ' <small>' + escapeHtml(t('inter.substance')) + '</small>' : '') +
        '</span><button class="icon-btn" data-clear="' + side + '" aria-label="✕">✕</button>';
      chosen.style.display = 'flex';
      input.style.display = 'none';
      input.value = '';
      chosen.querySelector('[data-clear]').addEventListener('click', function () {
        interSetSide(side, null);
        input.focus();
      });
    } else {
      chosen.innerHTML = '';
      chosen.style.display = 'none';
      input.style.display = '';
    }
  }

  async function interSuggest(side) {
    var input = document.getElementById('interInput' + side);
    var box = document.getElementById('interSuggest' + side);
    var q = input.value.trim();
    var reqId = ++inter.reqs[side];
    if (q.length < 2) { box.innerHTML = ''; return; }
    var params = new URLSearchParams({ q: q, scope: 'enregistrement', limit: '8' });
    var res = await Promise.all([
      apiGet('/api/search?' + params.toString()).catch(function () { return { results: [] }; }),
      apiGet('/api/interactions/substances?q=' + encodeURIComponent(q)).catch(function () { return { results: [] }; }),
    ]);
    if (reqId !== inter.reqs[side]) return;
    var options = [];
    (res[1].results || []).slice(0, 5).forEach(function (s) {
      options.push({ type: 'substance', ref: 'dci:' + s.dci, libelle: s.dci, dci: s.dci,
        sub: s.classe ? t('inter.classe') : (s.n ? t('inter.nMeds', { n: s.n }) : t('inter.substance')) });
    });
    (res[0].results || []).slice(0, 8).forEach(function (m) {
      if (!m.id) return;
      options.push({ type: 'marque', ref: (m.source || 'enregistrement') + ':' + m.id, libelle: m.nom_marque || m.dci, dci: m.dci,
        sub: [m.dci, m.dosage, m.forme].filter(Boolean).join(' · ') });
    });
    if (!options.length) {
      box.innerHTML = '<div class="inter-suggest-empty">' + escapeHtml(t('empty.search')) + '</div>';
      return;
    }
    box.innerHTML = options.map(function (o, i) {
      return '<button class="inter-option" data-opt="' + i + '"><span class="opt-icon">' + (o.type === 'substance' ? '🧪' : '💊') + '</span>' +
        '<span><b>' + escapeHtml(o.libelle) + '</b><small>' + escapeHtml(o.sub || '') + '</small></span></button>';
    }).join('');
    box.querySelectorAll('[data-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        interSetSide(side, options[parseInt(btn.getAttribute('data-opt'), 10)]);
        var other = side === 'A' ? 'B' : 'A';
        if (!inter[other]) document.getElementById('interInput' + other).focus();
      });
    });
  }

  ['A', 'B'].forEach(function (side) {
    var input = document.getElementById('interInput' + side);
    input.addEventListener('input', function () {
      clearTimeout(inter.timers[side]);
      inter.timers[side] = setTimeout(function () { interSuggest(side); }, 300);
    });
  });

  function interDisclaimer() {
    return '<p class="fiche-note">' + escapeHtml(t('inter.disclaimer')) + '</p>';
  }

  async function runInteractions() {
    var reqId = ++inter.resultReq;
    if (!inter.A && !inter.B) { interResult.innerHTML = ''; return; }
    var lang = I18N.getLang();
    interResult.innerHTML = skeletonCardsHtml(2);

    // Un seul côté choisi : liste des partenaires d'interaction connus.
    if (!inter.A || !inter.B) {
      var one = inter.A || inter.B;
      try {
        var p = await apiGet('/api/interactions/partenaires?a=' + encodeURIComponent(one.ref) + '&lang=' + lang);
        if (reqId !== inter.resultReq) return;
        var parts = p.partenaires || [];
        if (!parts.length) {
          interResult.innerHTML = '<div class="empty-state">' + escapeHtml(t('inter.noPartners')) + '</div>' + interDisclaimer();
          return;
        }
        interResult.innerHTML =
          '<h3 class="inter-h">' + escapeHtml(t('inter.partnersTitle', { nom: one.libelle, n: parts.length })) + '</h3>' +
          NIVEAUX_INTER.map(function (n) {
            var group = parts.filter(function (x) { return x.niveau === n; });
            if (!group.length) return '';
            return '<div class="inter-group"><div class="inter-group-title niv-' + n + '">' + escapeHtml(niveauLabel(n)) +
              ' <span class="count">' + group.length + '</span></div>' +
              group.map(function (x) {
                return '<details class="inter-item niv-' + n + '"><summary><span class="niv-dot"></span><span class="inter-partenaire">' +
                  escapeHtml(x.nom) + (x.est_classe ? ' <span class="inter-tag">' + escapeHtml(t('inter.classe')) + '</span>' : '') +
                  '</span></summary><div class="inter-body"' + (x.langue === 'fr' && lang === 'ar' ? ' dir="ltr"' : '') + '><div class="inter-v">' + escapeHtml(x.risque) + '</div>' +
                  (x.est_classe || !x.dci ? '' : '<button class="link-btn" data-pick="' + escapeHtml(x.dci) + '">' + escapeHtml(t('inter.pickPartner')) + '</button>') +
                  '</div></details>';
              }).join('') + '</div>';
          }).join('') + interDisclaimer();
        interResult.querySelectorAll('[data-pick]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var dci = btn.getAttribute('data-pick');
            interSetSide(inter.A ? 'B' : 'A', { type: 'substance', ref: 'dci:' + dci, libelle: dci, dci: dci });
          });
        });
      } catch (err) {
        if (reqId !== inter.resultReq) return;
        interResult.innerHTML = errorStateHtml(err, 'error.interactions', 'interRetry');
        document.getElementById('interRetry').addEventListener('click', runInteractions);
      }
      return;
    }

    try {
      var r = await apiGet('/api/interactions?a=' + encodeURIComponent(inter.A.ref) + '&b=' + encodeURIComponent(inter.B.ref) + '&lang=' + lang);
      if (reqId !== inter.resultReq) return;
      var items = (r.interactions && r.interactions.items) || [];
      var head = '<h3 class="inter-h">' + escapeHtml(inter.A.libelle) + ' + ' + escapeHtml(inter.B.libelle) + '</h3>';
      var body;
      if (r.meme_dci) body = '<div class="inter-verdict info">' + escapeHtml(t('inter.memeDci')) + '</div>';
      else if (r.retrait) body = '<div class="inter-verdict warn">' + escapeHtml(t('inter.retrait')) + '</div>';
      else if (!r.thesaurus_connu) body = '<div class="inter-verdict info">' + escapeHtml(t('inter.inconnu')) + '</div>';
      else if (!items.length) body = '<div class="inter-verdict ok">' + escapeHtml(t('inter.aucune')) + '</div>';
      else {
        var worst = NIVEAUX_INTER.filter(function (n) { return items.some(function (it) { return it.niveau === n; }); })[0];
        body = '<div class="inter-verdict niv-' + worst + '">' + escapeHtml(t('inter.found', { n: items.length, niveau: niveauLabel(worst) })) + '</div>' +
          interactionsGroupedHtml(r.interactions);
      }
      interResult.innerHTML = head + body + interDisclaimer();
    } catch (err) {
      if (reqId !== inter.resultReq) return;
      interResult.innerHTML = errorStateHtml(err, 'error.interactions', 'interRetry');
      document.getElementById('interRetry').addEventListener('click', runInteractions);
    }
  }

  // ---------------- Pharmacies de garde ----------------

  var gardeFilterToggle = document.getElementById('gardeFilterToggle');
  var gardeFilters = document.getElementById('gardeFilters');
  var gardeWilaya = document.getElementById('gardeWilaya');
  var gardeCommune = document.getElementById('gardeCommune');
  var gardeMapWrap = document.getElementById('gardeMapWrap');
  var gardeMapEl = document.getElementById('gardeMap');
  var gardeList = document.getElementById('gardeList');
  var gardeMonthNav = document.getElementById('gardeMonthNav');
  var gardeMonthPrev = document.getElementById('gardeMonthPrev');
  var gardeMonthNext = document.getElementById('gardeMonthNext');
  var gardeMonthLabel = document.getElementById('gardeMonthLabel');

  gardeFilterToggle.addEventListener('click', function () {
    gardeFilters.style.display = gardeFilters.style.display === 'none' ? 'flex' : 'none';
  });

  // Recharge l'écran garde selon le mode sélectionné (jour/nuit/vendredi
  // -> planning du jour ; mois -> planning complet du mois), sans dupliquer
  // la logique de garde d'emplacement (wilaya/commune) entre les modes.
  function refreshGardeForMode() {
    if (!state.garde.wilayaCode || !state.garde.communeCode) return;
    if (state.garde.mode === 'month') {
      gardeMapWrap.style.display = 'none';
      gardeMonthNav.style.display = 'flex';
      loadGardeMonth();
    } else {
      gardeMonthNav.style.display = 'none';
      loadGardeData();
    }
  }

  document.querySelectorAll('#gardeSegmented .seg-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#gardeSegmented .seg-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.garde.mode = btn.getAttribute('data-mode');
      refreshGardeForMode();
    });
  });

  gardeMonthPrev.addEventListener('click', function () {
    state.garde.monthStr = shiftMonthStr(state.garde.monthStr || algiersMonthStr(), -1);
    loadGardeMonth();
  });
  gardeMonthNext.addEventListener('click', function () {
    state.garde.monthStr = shiftMonthStr(state.garde.monthStr || algiersMonthStr(), 1);
    loadGardeMonth();
  });

  gardeWilaya.addEventListener('change', function () {
    populateGardeCommuneSelect(gardeWilaya.value);
    // Une seule commune disponible (le cas le plus courant, un fichier garde
    // ne couvrant généralement qu'une commune) : on la sélectionne et on
    // charge directement, plutôt que d'obliger l'utilisateur à reconfirmer
    // un choix qui n'en est pas vraiment un (le <select> commune ne
    // déclenche pas de "change" tant qu'il ne le touche pas lui-même).
    if (gardeCommune.options.length === 2) {
      gardeCommune.value = gardeCommune.options[1].value;
      applyGardeLocation(gardeWilaya.value, gardeCommune.value);
    } else {
      gardeCommune.value = '';
    }
  });
  gardeCommune.addEventListener('change', function () {
    if (gardeWilaya.value && gardeCommune.value) {
      applyGardeLocation(gardeWilaya.value, gardeCommune.value);
    }
  });

  // La position n'est utilisée que pour trier par distance et afficher un
  // point sur la carte : aucune coordonnée n'est jamais envoyée au serveur.
  function nativeGeolocation() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
  }

  function getUserPosition() {
    var geo = nativeGeolocation();
    if (geo && typeof geo.getCurrentPosition === 'function') {
      return geo.getCurrentPosition({ enableHighAccuracy: false, timeout: 8000 })
        .then(function (pos) { return { lat: pos.coords.latitude, lng: pos.coords.longitude }; })
        .catch(function () { return null; });
    }
    if (navigator.geolocation) {
      return new Promise(function (resolve) {
        navigator.geolocation.getCurrentPosition(
          function (pos) { resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
          function () { resolve(null); },
          { enableHighAccuracy: false, timeout: 8000 }
        );
      });
    }
    return Promise.resolve(null);
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(km) {
    if (km == null) return null;
    if (km < 1) return Math.round(km * 1000) + ' m';
    return km.toFixed(1).replace('.', ',') + ' km';
  }

  // L'Algérie reste sur UTC+1 toute l'année (pas de changement d'heure),
  // donc formater en Africa/Algiers donne la date/heure locale correcte.
  function algiersDateStr(d) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(d || new Date());
  }

  function nextFridayStr() {
    var now = new Date();
    var fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Algiers', weekday: 'short' });
    for (var i = 0; i < 7; i++) {
      var d = new Date(now.getTime() + i * 86400000);
      if (fmt.format(d) === 'Fri') return algiersDateStr(d);
    }
    return algiersDateStr(now);
  }

  function gardeDateParam() {
    if (state.garde.mode === 'friday') return nextFridayStr();
    if (state.garde.mode === 'tonight') return algiersDateStr();
    return null; // 'now' : laisse le serveur utiliser l'heure actuelle
  }

  function shiftLabel(shift) {
    return shift === 'nuit' ? t('pharma.shift.night') : t('pharma.shift.day');
  }

  function intlLocale() {
    return I18N.getLang() === 'ar' ? 'ar-DZ' : 'fr-FR';
  }

  function formatTimeRange(startsAt, endsAt) {
    function hm(iso) {
      return new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date(iso));
    }
    return hm(startsAt) + ' – ' + hm(endsAt);
  }

  function mapsHref(shift) {
    // Lien universel (fonctionne sur Android et iOS) : Capacitor intercepte
    // la navigation vers un domaine externe et l'ouvre dans l'app de plans
    // installée plutôt que dans la WebView de l'application.
    var query = (shift.lat != null && shift.lng != null)
      ? (shift.lat + ',' + shift.lng)
      : [shift.name_fr, shift.address_fr].filter(Boolean).join(', ');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
  }

  function ensureGardeReady() {
    // La liste des wilayas couvertes évolue au fil des imports (contrairement
    // à la nomenclature qui ne change qu'une fois par mois) : on la
    // rafraîchit à chaque ouverture de l'écran plutôt qu'une seule fois par
    // session, sinon une wilaya tout juste importée reste invisible tant que
    // l'app n'est pas relancée.
    loadGardeCoverage().then(function () {
      if (state.garde.wilayaCode && state.garde.communeCode) loadGardeData();
    });

    if (!state.garde.geoAttempted) {
      state.garde.geoAttempted = true;
      getUserPosition().then(function (pos) {
        if (!pos) return;
        state.garde.userPos = pos;
        if (state.garde.mode === 'month') return;
        renderGardeList(false);
        updateGardeMap();
      });
    }
  }

  async function loadGardeCoverage() {
    var isFirstLoad = !state.garde.coverageLoaded;
    if (isFirstLoad) gardeList.innerHTML = '<div class="spinner"></div>';

    try {
      var data = await apiGet('/api/garde/coverage');
      state.garde.coverage = data.data || [];
      state.garde.coverageLoaded = true;
      populateGardeWilayaSelect();

      if (isFirstLoad) {
        restoreOrDefaultGardeLocation();
      } else if (state.garde.wilayaCode) {
        // Resynchronise les <select> (nouvelles wilayas/communes possibles)
        // sans changer la sélection active de l'utilisateur.
        populateGardeCommuneSelect(state.garde.wilayaCode);
        gardeWilaya.value = state.garde.wilayaCode;
        gardeCommune.value = state.garde.communeCode;
      }
    } catch (err) {
      console.error('[garde] coverage load failed:', err);
      if (isFirstLoad) {
        gardeList.innerHTML = '<div class="error-state">Impossible de charger les zones couvertes.<br/><button class="primary-btn" id="gardeCoverageRetry">Réessayer</button></div>';
        document.getElementById('gardeCoverageRetry').addEventListener('click', function () {
          state.garde.coverageLoaded = false;
          ensureGardeReady();
        });
      }
    }
  }

  function populateGardeWilayaSelect() {
    var seen = {};
    var wilayas = state.garde.coverage.filter(function (c) {
      if (seen[c.wilaya_code]) return false;
      seen[c.wilaya_code] = true;
      return true;
    });
    gardeWilaya.innerHTML = '<option value="">' + escapeHtml(t('garde.wilaya.placeholder')) + '</option>' +
      wilayas.map(function (w) { return '<option value="' + escapeHtml(w.wilaya_code) + '">' + escapeHtml(w.wilaya_name_fr) + '</option>'; }).join('');
  }

  function populateGardeCommuneSelect(wilayaCode) {
    var communes = state.garde.coverage.filter(function (c) { return c.wilaya_code === wilayaCode; });
    gardeCommune.innerHTML = '<option value="">' + escapeHtml(t('garde.commune.placeholder')) + '</option>' +
      communes.map(function (c) { return '<option value="' + escapeHtml(c.commune_code) + '">' + escapeHtml(c.commune_name_fr) + '</option>'; }).join('');
  }

  function restoreOrDefaultGardeLocation() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem('dwadz.garde.location') || 'null'); } catch (e) {}

    var savedMatches = saved && state.garde.coverage.filter(function (c) {
      return c.wilaya_code === saved.wilayaCode && c.commune_code === saved.communeCode;
    }).length > 0;

    var target = savedMatches ? saved : (state.garde.coverage[0]
      ? { wilayaCode: state.garde.coverage[0].wilaya_code, communeCode: state.garde.coverage[0].commune_code }
      : null);

    if (!target) {
      gardeList.innerHTML = '<div class="empty-state">' + escapeHtml(t('garde.noCoverage')) + '</div>';
      return;
    }

    gardeWilaya.value = target.wilayaCode;
    populateGardeCommuneSelect(target.wilayaCode);
    gardeCommune.value = target.communeCode;
    applyGardeLocation(target.wilayaCode, target.communeCode);
  }

  function applyGardeLocation(wilayaCode, communeCode) {
    var matches = state.garde.coverage.filter(function (c) {
      return c.wilaya_code === wilayaCode && c.commune_code === communeCode;
    });
    state.garde.wilayaCode = wilayaCode;
    state.garde.communeCode = communeCode;
    state.garde.communeName = matches[0] ? matches[0].commune_name_fr : '';
    localStorage.setItem('dwadz.garde.location', JSON.stringify({ wilayaCode: wilayaCode, communeCode: communeCode }));
    refreshGardeForMode();
  }

  function gardeCacheKey() {
    return 'dwadz.garde.cache.' + state.garde.wilayaCode + '.' + state.garde.communeCode;
  }

  async function loadGardeData() {
    var g = state.garde;
    renderGardeList(true);
    try {
      var params = new URLSearchParams({ wilaya: g.wilayaCode, commune: g.communeCode });
      var dateParam = gardeDateParam();
      if (dateParam) params.set('date', dateParam);

      var data = await apiGet('/api/garde?' + params.toString());
      g.current = data.current;
      g.daySchedule = data.day_schedule || [];
      g.coverageMeta = data.coverage;
      localStorage.setItem(gardeCacheKey(), JSON.stringify(data));
      renderGardeList(false);
      updateGardeMap();
    } catch (err) {
      console.error('[garde] load failed:', err);
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem(gardeCacheKey()) || 'null'); } catch (e) {}
      if (cached) {
        g.current = cached.current;
        g.daySchedule = cached.day_schedule || [];
        g.coverageMeta = cached.coverage;
        renderGardeList(false, null, true);
        updateGardeMap();
        return;
      }
      renderGardeList(false, err);
    }
  }

  function pharmaCardHtml(shift, distanceKm) {
    var distanceLabel = formatDistance(distanceKm);
    var badge = shift.active_now
      ? '<span class="pharma-badge ok">' + escapeHtml(t('pharma.badgeNow')) + '</span>'
      : '<span class="pharma-badge neutral">' + escapeHtml(shiftLabel(shift.shift)) + '</span>';
    var callHtml = shift.phone_e164
      ? '<a class="primary" href="tel:' + escapeHtml(shift.phone_e164) + '">' + escapeHtml(t('pharma.call')) + '</a>'
      : '<button type="button" disabled>' + escapeHtml(t('pharma.callUnavailable')) + '</button>';

    return (
      '<div class="pharma-card">' +
      '<div class="pharma-top">' +
      '<div class="pharma-name">' + escapeHtml(shift.name_fr) + '</div>' +
      badge +
      '</div>' +
      '<div class="pharma-meta">' + escapeHtml(shift.address_fr || '') + (distanceLabel ? ' · ' + distanceLabel : '') + '</div>' +
      '<div class="pharma-status">' + formatTimeRange(shift.starts_at, shift.ends_at) + '</div>' +
      '<div class="pharma-actions">' +
      callHtml +
      '<a href="' + mapsHref(shift) + '">' + escapeHtml(t('pharma.directions')) + '</a>' +
      '<button type="button" class="js-garde-share" data-shift-id="' + escapeHtml(shift.id) + '">' + escapeHtml(t('pharma.share')) + '</button>' +
      '</div>' +
      '</div>'
    );
  }

  function renderGardeList(isLoading, err, fromCache) {
    var g = state.garde;

    if (isLoading) {
      gardeList.innerHTML = skeletonCardsHtml(3);
      return;
    }
    if (err) {
      gardeList.innerHTML = errorStateHtml(err, 'error.garde', 'gardeRetry');
      document.getElementById('gardeRetry').addEventListener('click', function () { loadGardeData(); });
      return;
    }
    if (!g.daySchedule.length) {
      gardeList.innerHTML = '<div class="empty-state">' + escapeHtml(t('garde.emptyForDate', { commune: g.communeName })) + '</div>';
      return;
    }

    var withDist = g.daySchedule.map(function (shift) {
      var distanceKm = (g.userPos && shift.lat != null && shift.lng != null)
        ? haversineKm(g.userPos.lat, g.userPos.lng, shift.lat, shift.lng)
        : null;
      return { shift: shift, distanceKm: distanceKm };
    });

    withDist.sort(function (a, b) {
      if (a.shift.active_now !== b.shift.active_now) return a.shift.active_now ? -1 : 1;
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm != null) return -1;
      if (b.distanceKm != null) return 1;
      return new Date(a.shift.starts_at) - new Date(b.shift.starts_at);
    });

    var noteHtml = fromCache
      ? '<div class="garde-loc-note">' + escapeHtml(t('garde.offlineNote')) + '</div>'
      : (g.coverageMeta
        ? '<div class="garde-loc-note">' + escapeHtml(t('garde.sourceNote', { issuer: g.coverageMeta.issuer_fr || 'DSP', from: g.coverageMeta.period_from, to: g.coverageMeta.period_to })) + '</div>'
        : '');

    gardeList.innerHTML = noteHtml + withDist.map(function (row) { return pharmaCardHtml(row.shift, row.distanceKm); }).join('');
    bindGardeShareButtons(gardeList, g.daySchedule);
  }

  function bindGardeShareButtons(container, items) {
    container.querySelectorAll('.js-garde-share').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-shift-id');
        var matches = items.filter(function (s) { return s.id === id; });
        var shift = matches[0];
        if (shift) shareGardeCard(shift);
      });
    });
  }

  // ---------------- Carte-image partageable (WhatsApp, etc.) ----------------
  // WhatsApp est le canal n°1 en Algérie pour ce type d'info (les plannings
  // de garde circulent déjà en photo dans les groupes de quartier) : on
  // génère une vraie image de carte plutôt qu'un simple texte, pour que le
  // partage ait le même effet "carte officielle" qu'une capture DSP.

  function canvasRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Retourne la position Y suivante après avoir dessiné le texte (avec
  // retour à la ligne automatique selon maxWidth).
  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var words = String(text).split(' ');
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var testLine = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = testLine;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*$/, '') + '…';
    }
    lines.forEach(function (l, idx) { ctx.fillText(l, x, y + idx * lineHeight); });
    return y + lines.length * lineHeight;
  }

  function formatCardDateLabel(dutyDate) {
    var d = new Date(dutyDate + 'T00:00:00Z');
    return new Intl.DateTimeFormat(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  }

  function buildGardeShareCanvas(shift) {
    var W = 1080, H = 1350;
    var rtl = I18N.isRtl();
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    // Fond
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    // Bandeau d'en-tête
    var headerH = 260;
    var grad = ctx.createLinearGradient(0, 0, W, headerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, headerH);

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = '700 64px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('💊 DwaDZ', 60, 130);
    ctx.font = '500 34px "Segoe UI", system-ui, sans-serif';
    ctx.globalAlpha = 0.88;
    ctx.fillText(t('pharma.shareCard.tagline'), 60, 190);
    ctx.globalAlpha = 1;

    var y = headerH + 90;

    // Pastille jour/nuit + date
    var isNuit = shift.shift === 'nuit';
    ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
    var badgeText = (isNuit ? '☾ ' : '☀ ') + shiftLabel(shift.shift);
    var badgePadX = 30;
    var badgeW = ctx.measureText(badgeText).width + badgePadX * 2;
    var badgeX = rtl ? W - 60 - badgeW : 60;
    ctx.fillStyle = isNuit ? '#1c2b46' : '#854f0b';
    canvasRoundRect(ctx, badgeX, y, badgeW, 76, 38);
    ctx.fill();
    ctx.fillStyle = isNuit ? '#e8eef8' : '#faeeda';
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText(badgeText, badgeX + badgePadX, y + 50);

    y += 76 + 44;
    ctx.font = '500 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#4c6157';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';
    var dateX = rtl ? W - 60 : 60;
    ctx.fillText(formatCardDateLabel(shift.duty_date) + ' · ' + formatTimeRange(shift.starts_at, shift.ends_at), dateX, y);

    y += 70;
    ctx.strokeStyle = '#dbe5de';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(W - 60, y); ctx.stroke();
    y += 70;

    // Nom de la pharmacie
    ctx.fillStyle = '#14251c';
    ctx.font = '700 52px "Segoe UI", system-ui, sans-serif';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    y = wrapCanvasText(ctx, shift.name_fr || '', 60, y, W - 120, 64, 2) + 10;

    if (shift.name_ar) {
      ctx.font = '600 40px "Noto Naskh Arabic", "Segoe UI", sans-serif';
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      y = wrapCanvasText(ctx, shift.name_ar, W - 60, y + 4, W - 120, 52, 2) + 10;
    }

    y += 26;

    // Adresse
    if (shift.address_fr) {
      ctx.font = '400 34px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#4c6157';
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      y = wrapCanvasText(ctx, shift.address_fr, 60, y, W - 120, 46, 3) + 6;
    }
    if (shift.address_ar) {
      ctx.font = '400 32px "Noto Naskh Arabic", "Segoe UI", sans-serif';
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      y = wrapCanvasText(ctx, shift.address_ar, W - 60, y + 6, W - 120, 44, 3) + 6;
    }

    y += 40;

    // Téléphone (bloc mis en avant)
    var phoneText = shift.phone_e164 || t('pharma.phoneUnpublished');
    ctx.font = '700 46px "Segoe UI", system-ui, sans-serif';
    var phonePadX = 34;
    var phoneW = Math.min(W - 120, ctx.measureText('📞 ' + phoneText).width + phonePadX * 2);
    var phoneX = rtl ? W - 60 - phoneW : 60;
    ctx.fillStyle = shift.phone_e164 ? '#e1f5ee' : '#f1f5f9';
    canvasRoundRect(ctx, phoneX, y, phoneW, 96, 18);
    ctx.fill();
    ctx.fillStyle = shift.phone_e164 ? '#0f6e56' : '#94a3b8';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText('📞 ' + phoneText, phoneX + phonePadX, y + 62);

    // Pied de page
    ctx.font = '400 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#9aa8a0';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';
    var footerText = (state.garde.coverageMeta && state.garde.coverageMeta.issuer_fr ? 'Source : ' + state.garde.coverageMeta.issuer_fr + ' · ' : '') + 'DwaDZ — Nomenclature pharmaceutique algérienne';
    ctx.fillText(footerText, rtl ? W - 60 : 60, H - 50);

    return canvas;
  }

  function canvasToBase64Png(canvas) {
    var dataUrl = canvas.toDataURL('image/png');
    return dataUrl.split(',')[1];
  }

  async function shareGardeCard(shift) {
    var text = [shift.name_fr, shift.address_fr, shift.phone_e164].filter(Boolean).join(' — ');
    var CapShare = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
    var CapFS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;

    if (CapShare && CapFS) {
      try {
        var canvas = buildGardeShareCanvas(shift);
        var base64 = canvasToBase64Png(canvas);
        var fileName = 'dwadz-garde-' + Date.now() + '.png';
        var written = await CapFS.writeFile({ path: fileName, data: base64, directory: 'CACHE' });
        await CapShare.share({ title: t('pharma.shareTitle'), text: text, files: [written.uri], dialogTitle: t('pharma.shareTitle') });
        return;
      } catch (err) {
        console.error('[garde] image share failed, fallback text:', err);
      }
    }

    // Repli : navigateur classique (test web) ou plugins non liés côté natif —
    // partage texte simple, comportement identique à avant cette fonctionnalité.
    if (navigator.share) {
      navigator.share({ title: t('pharma.shareTitle'), text: text }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { showToast(t('toast.copiedClipboard')); });
    }
  }

  // ---------------- Garde : vue du mois ----------------

  function algiersMonthStr(d) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit' })
      .format(d || new Date()).replace('/', '-');
  }

  function shiftMonthStr(month, delta) {
    var parts = month.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1 + delta, 1));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  }

  function formatMonthLabel(month) {
    var parts = month.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, 1));
    return new Intl.DateTimeFormat(intlLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  }

  function formatMonthDayLabel(dateStr) {
    var d = new Date(dateStr + 'T00:00:00Z');
    var dnum = new Intl.DateTimeFormat(intlLocale(), { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(d);
    var dow = new Intl.DateTimeFormat(intlLocale(), { weekday: 'long', timeZone: 'UTC' }).format(d);
    return dnum + ' · ' + dow;
  }

  async function loadGardeMonth() {
    var g = state.garde;
    if (!g.monthStr) g.monthStr = algiersMonthStr();
    gardeMonthLabel.textContent = formatMonthLabel(g.monthStr);
    g.monthLoading = true;
    renderGardeMonth(true);
    try {
      var params = new URLSearchParams({ wilaya: g.wilayaCode, commune: g.communeCode, month: g.monthStr });
      var data = await apiGet('/api/garde/month?' + params.toString());
      g.monthData = data.data || [];
      g.monthCoverage = data.coverage;
      g.monthLoading = false;
      renderGardeMonth(false);
    } catch (err) {
      g.monthLoading = false;
      console.error('[garde-month] load failed:', err);
      renderGardeMonth(false, err);
    }
  }

  function renderGardeMonth(isLoading, err) {
    var g = state.garde;
    gardeMonthLabel.textContent = formatMonthLabel(g.monthStr || algiersMonthStr());

    if (isLoading) {
      gardeList.innerHTML = skeletonCardsHtml(4);
      return;
    }
    if (err) {
      gardeList.innerHTML = errorStateHtml(err, 'error.gardeMonth', 'gardeMonthRetry');
      document.getElementById('gardeMonthRetry').addEventListener('click', function () { loadGardeMonth(); });
      return;
    }

    var items = g.monthData || [];
    if (!items.length) {
      gardeList.innerHTML = '<div class="empty-state">' + escapeHtml(t('garde.month.empty', { month: formatMonthLabel(g.monthStr), commune: g.communeName })) + '</div>';
      return;
    }

    var html = '<div class="garde-loc-note">' + escapeHtml(t('garde.month.count', { count: items.length, commune: g.communeName })) + '</div>';
    var lastDate = null;
    items.forEach(function (shift) {
      if (shift.duty_date !== lastDate) {
        lastDate = shift.duty_date;
        html += '<div class="month-date-header">' + escapeHtml(formatMonthDayLabel(shift.duty_date)) + '</div>';
      }
      html += pharmaCardHtml(shift, null);
    });
    gardeList.innerHTML = html;
    bindGardeShareButtons(gardeList, items);
  }

  function updateGardeMap() {
    var g = state.garde;
    var pins = g.daySchedule.filter(function (s) { return s.lat != null && s.lng != null; });
    var hasAnything = g.userPos || pins.length > 0;

    gardeMapWrap.style.display = hasAnything ? '' : 'none';
    if (!hasAnything) return;

    if (!window.L) {
      // leaflet.js est chargé en <script defer> : sur un affichage très
      // rapide de la vue, il peut ne pas encore être exécuté.
      setTimeout(updateGardeMap, 150);
      return;
    }

    if (!g.map) {
      g.map = L.map(gardeMapEl, { attributionControl: true, zoomControl: false });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap, © CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(g.map);
    }

    g.markers.forEach(function (m) { g.map.removeLayer(m); });
    g.markers = [];

    var bounds = [];
    if (g.userPos) {
      var userMarker = L.circleMarker([g.userPos.lat, g.userPos.lng], {
        radius: 7, color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 1, weight: 2,
      }).addTo(g.map);
      g.markers.push(userMarker);
      bounds.push([g.userPos.lat, g.userPos.lng]);
    }
    pins.forEach(function (s) {
      var marker = L.circleMarker([s.lat, s.lng], {
        radius: 6, color: '#4ade80', fillColor: '#4ade80', fillOpacity: 1, weight: 2,
      }).addTo(g.map).bindPopup(escapeHtml(s.name_fr));
      g.markers.push(marker);
      bounds.push([s.lat, s.lng]);
    });

    if (bounds.length > 1) {
      g.map.fitBounds(bounds, { padding: [24, 24] });
    } else {
      g.map.setView(bounds[0], 14);
    }
    setTimeout(function () { if (g.map) g.map.invalidateSize(); }, 100);
  }

  // ---------------- Annuaire (toutes les pharmacies, indépendant de la garde) ----------------
  // Réutilise la même couverture wilaya/commune que l'écran Garde (state.garde.coverage) :
  // c'est la même table côté API, donc pas besoin d'un second appel si déjà chargée.

  var annuaireWilaya = document.getElementById('annuaireWilaya');
  var annuaireCommune = document.getElementById('annuaireCommune');
  var annuaireMapWrap = document.getElementById('annuaireMapWrap');
  var annuaireMapEl = document.getElementById('annuaireMap');
  var annuaireList = document.getElementById('annuaireList');

  annuaireWilaya.addEventListener('change', function () {
    state.annuaire.wilayaCode = annuaireWilaya.value;
    state.annuaire.communeCode = '';
    populateAnnuaireCommuneSelect(state.annuaire.wilayaCode);
    annuaireCommune.value = '';
    saveAnnuaireLocation();
    loadAnnuaire();
  });
  annuaireCommune.addEventListener('change', function () {
    state.annuaire.communeCode = annuaireCommune.value;
    saveAnnuaireLocation();
    loadAnnuaire();
  });

  function saveAnnuaireLocation() {
    localStorage.setItem('dwadz.annuaire.location', JSON.stringify({
      wilayaCode: state.annuaire.wilayaCode,
      communeCode: state.annuaire.communeCode,
    }));
  }

  function populateAnnuaireWilayaSelect() {
    var seen = {};
    var wilayas = state.garde.coverage.filter(function (c) {
      if (seen[c.wilaya_code]) return false;
      seen[c.wilaya_code] = true;
      return true;
    });
    annuaireWilaya.innerHTML = '<option value="">' + escapeHtml(t('garde.wilaya.placeholder')) + '</option>' +
      wilayas.map(function (w) { return '<option value="' + escapeHtml(w.wilaya_code) + '">' + escapeHtml(w.wilaya_name_fr) + '</option>'; }).join('');
  }

  function populateAnnuaireCommuneSelect(wilayaCode) {
    var communes = state.garde.coverage.filter(function (c) { return c.wilaya_code === wilayaCode; });
    annuaireCommune.innerHTML = '<option value="">' + escapeHtml(t('annuaire.commune.all')) + '</option>' +
      communes.map(function (c) { return '<option value="' + escapeHtml(c.commune_code) + '">' + escapeHtml(c.commune_name_fr) + '</option>'; }).join('');
  }

  function ensureAnnuaireReady() {
    var ready = state.garde.coverageLoaded ? Promise.resolve() : apiGet('/api/garde/coverage').then(function (data) {
      state.garde.coverage = data.data || [];
      state.garde.coverageLoaded = true;
    });

    ready.then(function () {
      populateAnnuaireWilayaSelect();

      if (!state.annuaire.wilayaCode) {
        var saved = null;
        try { saved = JSON.parse(localStorage.getItem('dwadz.annuaire.location') || 'null'); } catch (e) {}
        var savedValid = saved && state.garde.coverage.some(function (c) { return c.wilaya_code === saved.wilayaCode; });
        state.annuaire.wilayaCode = savedValid ? saved.wilayaCode : (state.garde.coverage[0] ? state.garde.coverage[0].wilaya_code : '');
        state.annuaire.communeCode = savedValid ? (saved.communeCode || '') : '';
      }

      if (!state.annuaire.wilayaCode) {
        annuaireList.innerHTML = '<div class="empty-state">' + escapeHtml(t('garde.noCoverage')) + '</div>';
        return;
      }

      annuaireWilaya.value = state.annuaire.wilayaCode;
      populateAnnuaireCommuneSelect(state.annuaire.wilayaCode);
      annuaireCommune.value = state.annuaire.communeCode || '';
      loadAnnuaire();
    }).catch(function (err) {
      console.error('[annuaire] coverage load failed:', err);
      annuaireList.innerHTML = errorStateHtml(err, 'error.gardeCoverage', 'annuaireCoverageRetry');
      var retryBtn = document.getElementById('annuaireCoverageRetry');
      if (retryBtn) retryBtn.addEventListener('click', function () {
        state.garde.coverageLoaded = false;
        ensureAnnuaireReady();
      });
    });
  }

  async function loadAnnuaire() {
    var a = state.annuaire;
    if (!a.wilayaCode) return;
    a.loading = true;
    annuaireList.innerHTML = skeletonCardsHtml(4);
    try {
      var params = new URLSearchParams({ wilaya: a.wilayaCode });
      if (a.communeCode) params.set('commune', a.communeCode);
      var data = await apiGet('/api/garde/pharmacies?' + params.toString());
      a.items = data.data || [];
      a.loading = false;
      renderAnnuaireList();
      updateAnnuaireMap();
    } catch (err) {
      a.loading = false;
      console.error('[annuaire] load failed:', err);
      annuaireList.innerHTML = errorStateHtml(err, 'error.annuaire', 'annuaireRetry');
      document.getElementById('annuaireRetry').addEventListener('click', function () { loadAnnuaire(); });
    }
  }

  function annuairePharmacyCardHtml(p) {
    var communeSuffix = (!state.annuaire.communeCode && p.commune_name_fr) ? ' — ' + escapeHtml(p.commune_name_fr) : '';
    var callHtml = p.phone_e164
      ? '<a class="primary" href="tel:' + escapeHtml(p.phone_e164) + '">' + escapeHtml(t('pharma.call')) + '</a>'
      : '<button type="button" disabled>' + escapeHtml(t('pharma.callUnavailable')) + '</button>';
    var mapsQuery = (p.lat != null && p.lng != null) ? (p.lat + ',' + p.lng) : [p.name_fr, p.address_fr].filter(Boolean).join(', ');
    var mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapsQuery);

    return (
      '<div class="pharma-card">' +
      '<div class="pharma-top"><div class="pharma-name">' + escapeHtml(p.name_fr) + '</div></div>' +
      (p.name_ar ? '<div class="pharma-meta" dir="rtl" lang="ar">' + escapeHtml(p.name_ar) + '</div>' : '') +
      '<div class="pharma-meta">' + escapeHtml(p.address_fr || '') + communeSuffix + '</div>' +
      '<div class="pharma-actions">' + callHtml + '<a href="' + mapsUrl + '">' + escapeHtml(t('pharma.directions')) + '</a></div>' +
      '</div>'
    );
  }

  function renderAnnuaireList() {
    var a = state.annuaire;
    if (!a.items.length) {
      annuaireList.innerHTML = '<div class="empty-state">' + escapeHtml(t('empty.annuaire')) + '</div>';
      return;
    }
    var noteHtml = '<div class="garde-loc-note">' + escapeHtml(t('annuaire.count', { count: a.items.length })) + '</div>';
    annuaireList.innerHTML = noteHtml + a.items.map(annuairePharmacyCardHtml).join('');
  }

  function updateAnnuaireMap() {
    var a = state.annuaire;
    var pins = a.items.filter(function (p) { return p.lat != null && p.lng != null; });
    annuaireMapWrap.style.display = pins.length ? '' : 'none';
    if (!pins.length) return;

    if (!window.L) {
      setTimeout(updateAnnuaireMap, 150);
      return;
    }

    if (!a.map) {
      a.map = L.map(annuaireMapEl, { attributionControl: true, zoomControl: false });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap, © CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(a.map);
    }

    a.markers.forEach(function (m) { a.map.removeLayer(m); });
    a.markers = [];

    var bounds = [];
    pins.forEach(function (p) {
      var marker = L.circleMarker([p.lat, p.lng], {
        radius: 6, color: '#fb923c', fillColor: '#fb923c', fillOpacity: 1, weight: 2,
      }).addTo(a.map).bindPopup(escapeHtml(p.name_fr));
      a.markers.push(marker);
      bounds.push([p.lat, p.lng]);
    });

    if (bounds.length > 1) {
      a.map.fitBounds(bounds, { padding: [24, 24] });
    } else {
      a.map.setView(bounds[0], 14);
    }
    setTimeout(function () { if (a.map) a.map.invalidateSize(); }, 100);
  }

  // ---------------- Langue (FR/AR) ----------------

  document.querySelectorAll('[data-lang-btn]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      I18N.setLang(btn.getAttribute('data-lang-btn'));
    });
  });

  // Les libellés statiques (data-i18n) sont réappliqués automatiquement par
  // I18N.setLang(). Le contenu généré dynamiquement (listes, badges, erreurs)
  // doit être re-rendu ici pour l'écran actuellement affiché ; les autres
  // écrans se remettront à jour à la prochaine navigation (voir showView).
  document.addEventListener('dwadz:langchange', function () {
    closeSheet();
    if (state.view === 'nomenclature' && !nomList.querySelector('.error-state')) renderNomenclature(true, false);
    if (state.view === 'alertes' && !alertList.querySelector('.error-state')) renderAlertes(true, false);
    if (state.view === 'actualites' && !actuList.querySelector('.error-state')) renderActualites(true, false);
    if (state.view === 'critiques' && !critList.querySelector('.error-state')) renderCritical();
    if (state.view === 'recherche') { renderRecentChips(); if (!searchList.querySelector('.error-state')) renderSearchResults(); }
    if (state.view === 'garde' && !gardeList.querySelector('.error-state')) {
      if (state.garde.mode === 'month' && state.garde.monthData) renderGardeMonth(false);
      else if (state.garde.mode !== 'month' && state.garde.daySchedule.length) renderGardeList(false);
    }
    if (state.view === 'annuaire' && !annuaireList.querySelector('.error-state') && state.annuaire.items.length) renderAnnuaireList();
    renderAllergieSelect();
    if (state.view === 'interactions') { renderInterChosen('A'); renderInterChosen('B'); runInteractions(); }
  });

  // ---------------- Version de la nomenclature (accueil) ----------------
  // /api/stats donne la version en vigueur (last_version) ; gardée sur le
  // téléphone pour rester affichée hors ligne.

  var NOMEN_VERSION_KEY = 'dwadz.nomenVersion';
  var nomenVersionEl = document.getElementById('nomenVersion');

  function renderNomenVersion() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(NOMEN_VERSION_KEY) || 'null'); } catch (e) {}
    if (!v || !v.version) { nomenVersionEl.hidden = true; return; }
    var n = Number(v.total) > 0
      ? '<span class="nv-count">' + escapeHtml(t('home.version.count', {
          n: Number(v.total).toLocaleString(I18N.getLang() === 'ar' ? 'ar-DZ' : 'fr-DZ')
        })) + '</span>'
      : '';
    nomenVersionEl.innerHTML =
      '<span class="nv-label">' + escapeHtml(t('home.version')) + '</span>' +
      '<span class="nv-value">' + escapeHtml(v.version) + '</span>' + n;
    nomenVersionEl.hidden = false;
  }

  async function loadNomenVersion() {
    renderNomenVersion();
    try {
      var s = await apiGet('/api/stats');
      if (s && s.last_version) {
        localStorage.setItem(NOMEN_VERSION_KEY, JSON.stringify({ version: String(s.last_version), total: s.total_enregistrements || 0 }));
        renderNomenVersion();
      }
    } catch (e) {
      console.error('[stats] load failed:', e);
    }
  }

  loadNomenVersion();
  document.addEventListener('dwadz:langchange', renderNomenVersion);

  // ---------------- Actualités (AMM, retraits, prix) ----------------

  var actuList = document.getElementById('actuList');
  var actuType = document.getElementById('actuType');
  var actuPushToggle = document.getElementById('actuPushToggle');

  actuType.addEventListener('change', function () { resetAndLoadActualites(); });

  function resetAndLoadActualites() {
    state.actu = { page: 1, limit: RESULTS_PER_PAGE, loading: false, done: false, items: [] };
    actuList.innerHTML = '';
    loadActualitesPage(true);
  }

  function actualitesParams() {
    var p = new URLSearchParams();
    p.set('page', String(state.actu.page));
    p.set('limit', String(state.actu.limit));
    if (actuType.value) p.set('type', actuType.value);
    return p;
  }

  async function loadActualitesPage(first) {
    if (state.actu.loading || state.actu.done) return;
    state.actu.loading = true;
    renderActualites(first, true);

    try {
      var data = await apiGet('/api/actualites?' + actualitesParams().toString());
      var items = data.data || data.results || [];
      state.actu.items = state.actu.items.concat(items);
      state.actu.done = !data.pagination || !data.pagination.hasNext;
      state.actu.page += 1;
      state.actu.loading = false;
      renderActualites(first, false);
    } catch (err) {
      state.actu.loading = false;
      console.error('[actualites] load failed:', err);
      renderActualites(first, false, err);
    }
  }

  function actuTypeLabel(type) {
    var map = { amm: 'actualites.type.amm', retrait: 'actualites.type.retrait', prix: 'actualites.type.prix' };
    return map[type] ? t(map[type]) : type;
  }

  function actuTypeBadgeHtml(type) {
    if (!type) return '';
    var cls = type === 'amm' ? 'amm' : (type === 'prix' ? 'prix' : 'retrait');
    return '<span class="badge ' + cls + '">' + escapeHtml(actuTypeLabel(type)) + '</span>';
  }

  function actuDateLabel(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Algiers' }).format(new Date(iso));
    } catch (e) { return String(iso); }
  }

  function actuCardHtml(item, idx) {
    var title = item.title || item.titre || item.dci || item.nom_marque || '';
    var summary = item.summary || item.resume || item.description || '';
    var date = item.published_at || item.date || item.created_at;
    return (
      '<div class="actu-card" data-idx="' + idx + '">' +
      (item.type ? '<div class="badges">' + actuTypeBadgeHtml(item.type) + '</div>' : '') +
      '<div class="title">' + escapeHtml(title) + '</div>' +
      (summary ? '<div class="summary">' + escapeHtml(summary) + '</div>' : '') +
      (date ? '<div class="meta">' + escapeHtml(actuDateLabel(date)) + '</div>' : '') +
      '</div>'
    );
  }

  function attachActuCardHandlers(container, items) {
    container.querySelectorAll('.actu-card:not([data-bound])').forEach(function (card) {
      card.setAttribute('data-bound', '1');
      card.addEventListener('click', function () {
        var idx = parseInt(card.getAttribute('data-idx'), 10);
        openActuDetail(items[idx]);
      });
    });
  }

  function openActuDetail(item) {
    var title = item.title || item.titre || item.dci || item.nom_marque || t('sheet.defaultTitle');
    var body = item.body || item.contenu || item.summary || item.resume || item.description || '';
    var date = item.published_at || item.date || item.created_at;
    var refFields = [
      [t('field.dci'), item.dci],
      [t('field.nom_marque'), item.nom_marque],
      [t('field.n_enreg'), item.n_enreg],
    ].filter(function (f) { return f[1]; });

    sheetContent.innerHTML =
      '<h2>' + escapeHtml(title) + '</h2>' +
      (item.type ? '<div class="badges" style="margin-bottom:10px">' + actuTypeBadgeHtml(item.type) + '</div>' : '') +
      (date ? '<div class="row"><span class="k">' + escapeHtml(actuDateLabel(date)) + '</span></div>' : '') +
      (body ? '<p style="font-size:0.9rem;line-height:1.5;margin:10px 0">' + escapeHtml(body) + '</p>' : '') +
      refFields.map(function (f) {
        return '<div class="row"><span class="k">' + escapeHtml(f[0]) + '</span><span class="v">' + escapeHtml(f[1]) + '</span></div>';
      }).join('');

    sheet.classList.add('show');
    sheetBackdrop.classList.add('show');
  }

  function renderActualites(first, isLoading, err) {
    renderPaginatedList({
      container: actuList,
      state: state.actu,
      first: first,
      isLoading: isLoading,
      err: err,
      itemHtml: actuCardHtml,
      errorKey: 'error.actualites',
      emptyKey: 'empty.actualites',
      retryId: 'actuRetry',
      loadMoreId: 'actuLoadMore',
      loadPageFn: loadActualitesPage,
      cardSelector: '.actu-card',
      attachFn: attachActuCardHandlers,
    });
  }

  // ---------------- Notifications push (alertes actualités) ----------------
  // C'est LE différenciateur vs le simple site web : un pharmacien reçoit
  // l'alerte retrait/AMM en temps réel plutôt que de devoir consulter
  // l'écran Actualités. Nécessite côté serveur une route /api/push/register
  // (voir README) : ce module se contente d'obtenir le token et de l'envoyer.

  function nativePush() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
  }

  function pushIsEnabled() {
    return localStorage.getItem(PUSH_ENABLED_KEY) === '1';
  }

  function updatePushToggleUI() {
    if (actuPushToggle) actuPushToggle.classList.toggle('active', pushIsEnabled());
  }

  async function registerPush() {
    var push = nativePush();
    if (!push) { showToast(t('actualites.pushUnsupported')); return; }
    try {
      var perm = await push.checkPermissions();
      if (perm.receive !== 'granted') {
        perm = await push.requestPermissions();
      }
      if (perm.receive !== 'granted') {
        showToast(t('actualites.pushDenied'));
        return;
      }
      await push.register();
    } catch (err) {
      console.error('[push] registration failed:', err);
    }
  }

  function setupPushListeners() {
    var push = nativePush();
    if (!push) return;

    push.addListener('registration', function (token) {
      localStorage.setItem(PUSH_ENABLED_KEY, '1');
      updatePushToggleUI();
      var platform = (window.Capacitor.getPlatform && window.Capacitor.getPlatform()) || 'android';
      apiPost('/api/push/register', { token: token.value, platform: platform }).catch(function (err) {
        console.error('[push] token registration with server failed:', err);
      });
    });
    push.addListener('registrationError', function (err) {
      console.error('[push] registration error:', err);
      showToast(t('actualites.pushDenied'));
    });
    push.addListener('pushNotificationReceived', function () {
      if (state.view === 'actualites') resetAndLoadActualites();
    });
    push.addListener('pushNotificationActionPerformed', function () {
      state.history = ['home'];
      showView('actualites', { skipHistory: true });
    });
  }

  if (actuPushToggle) {
    actuPushToggle.addEventListener('click', function () {
      if (pushIsEnabled()) {
        showToast(t('actualites.pushEnabled'));
        return;
      }
      registerPush();
    });
  }

  // ---------------- PWA (web) : installation et hors ligne ----------------

  var installBtn = document.getElementById('installAppBtn');
  var installPrompt = null;
  var isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  var ua = navigator.userAgent;
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Sur iPhone, chaque navigateur a son propre chemin vers « Sur l'écran d'accueil ».
  function howtoKey() {
    if (!isIOS) return 'pwa.howto.android';
    if (/CriOS/.test(ua)) return 'pwa.howto.iosChrome';
    if (/FxiOS/.test(ua)) return 'pwa.howto.iosFirefox';
    if (/EdgiOS/.test(ua)) return 'pwa.howto.iosEdge';
    return 'pwa.howto.ios';
  }
  if (!IS_NATIVE) {
    // Toujours proposé sur le web (sauf si l'app est déjà ouverte installée) :
    // invite native si le navigateur la fournit, sinon la marche à suivre.
    if (installBtn && !isStandalone) installBtn.hidden = false;
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(function (err) { console.error('[pwa] service worker:', err); });
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });
    window.addEventListener('appinstalled', function () {
      installPrompt = null;
      if (installBtn) installBtn.hidden = true;
      showToast(t('pwa.installed'));
    });
    if (installBtn) {
      installBtn.addEventListener('click', function () {
        if (!installPrompt) {
          // Servie par le site : son tutoriel illustré. Ailleurs : la consigne en bref.
          if (API_BASE === location.origin) { location.href = '/application'; return; }
          showToast(t(howtoKey()), 8000);
          return;
        }
        installPrompt.prompt();
        installPrompt.userChoice.finally(function () {
          installPrompt = null;
          installBtn.hidden = true;
        });
      });
    }
  }

  // ---------------- Publicité AdSense (web uniquement) ----------------
  // Un bloc discret en bas de l'accueil et sous les résultats de recherche.
  // Jamais dans l'app native : le règlement AdSense l'interdit (l'app Android a AdMob).
  // Chaque bloc n'est rempli qu'une fois, à la première ouverture de son écran
  // (AdSense refuse un bloc caché : largeur nulle).
  var ADSENSE_CLIENT = 'ca-pub-8277005432846493';
  var ADSENSE_SLOT = '8431169684';
  var adsOn = !IS_NATIVE && API_BASE === location.origin;
  var adsLoaded = {};

  function showAdFor(view) {
    if (!adsOn || adsLoaded[view]) return;
    var zone = document.querySelector('.ad-zone[data-ad-view="' + view + '"]');
    if (!zone) return;
    adsLoaded[view] = true;
    if (!document.getElementById('adsbygoogleJs')) {
      var s = document.createElement('script');
      s.id = 'adsbygoogleJs';
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADSENSE_CLIENT;
      document.head.appendChild(s);
    }
    var ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', ADSENSE_CLIENT);
    ins.setAttribute('data-ad-slot', ADSENSE_SLOT);
    ins.setAttribute('data-ad-format', view === 'recherche' ? 'horizontal' : 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    zone.appendChild(ins);
    zone.hidden = false;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { console.error('[ads]', e); }
  }

  // ---------------- APK du site : avertir d'une nouvelle version ----------------
  // Hors Google Play, rien ne met l'app à jour toute seule. Le site publie
  // /app/version.json : { "versionCode": 6, "versionName": "1.5", "url": "https://…/dwadz.apk" }.
  // Sans ce fichier (ou hors ligne), rien ne s'affiche.

  async function checkApkUpdate() {
    var appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!appPlugin || typeof appPlugin.getInfo !== 'function') return;
    try {
      var info = await appPlugin.getInfo();
      var latest = await apiGet('/app/version.json');
      var current = parseInt(info.build, 10) || 0;
      if (!latest || !latest.url || !(parseInt(latest.versionCode, 10) > current)) return;
      if (!/^https:\/\//.test(latest.url)) return;
      var bar = document.createElement('div');
      bar.className = 'update-banner';
      bar.innerHTML = '<span>' + escapeHtml(t('apk.update', { version: latest.versionName || latest.versionCode })) + '</span>' +
        '<a href="' + escapeHtml(latest.url) + '" target="_blank" rel="noopener">' + escapeHtml(t('apk.download')) + '</a>' +
        '<button class="icon-btn" aria-label="✕">✕</button>';
      bar.querySelector('button').addEventListener('click', function () { bar.remove(); });
      document.body.appendChild(bar);
    } catch (e) { /* pas de fichier de version ou hors ligne : rien à signaler */ }
  }

  // ---------------- Statistiques d'usage (anonymes) ----------------
  // Alimente les statistiques du site (page_visit_events) sous le préfixe
  // /app/ : ouvertures, écrans, recherches et fiches consultées. Aucune donnée
  // personnelle (ni identifiant, ni texte saisi). Désactivé dans la version
  // Google Play pour rester conforme à sa déclaration « aucune donnée collectée ».
  var TRACK_ON = !(IS_NATIVE && CANAL === 'play');
  var TRACK_ORIGIN = IS_NATIVE ? 'app-' + PLATFORM + '-' + CANAL
    : (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 'pwa-installee' : 'pwa-navigateur';
  function trackAppEvent(path, title) {
    if (!TRACK_ON) return;
    try {
      var body = { page_path: path, page_title: String(title || 'Application DwaDZ').slice(0, 120), referrer: TRACK_ORIGIN };
      if (!IS_NATIVE && API_BASE === location.origin && navigator.sendBeacon) {
        navigator.sendBeacon('/api/analytics/page-visit', new Blob([JSON.stringify(body)], { type: 'application/json' }));
      } else {
        apiPost('/api/analytics/page-visit', body).catch(function () {});
      }
    } catch (e) { /* statistiques facultatives */ }
  }

  // ---------------- Init ----------------
  I18N.applyStaticDom();
  if (PLATFORM === 'android' && CANAL === 'apk') checkApkUpdate();
  showAdFor(state.view);
  trackAppEvent('/app/ouverture');
  updatePushToggleUI();
  setupPushListeners();
  if (pushIsEnabled()) registerPush();
  renderRecentChips();
})();
