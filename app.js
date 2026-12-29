(function () {
  "use strict";

  var DATA = window.PRECISION_DATA;
  if (!DATA) return;

  var BASE = window.__PEC_BASE__ || ".";
  var PAGE = window.__PEC_PAGE__ || "home";
  var IS_SINGLEFILE = Boolean(window.__PEC_SINGLEFILE__);
  var INLINE_ASSETS = window.__PEC_INLINE_ASSETS__ || null;

  var state = {
    lang: window.__PEC_DEFAULT_LANG__ || "en",
    activeView: PAGE,
    search: "",
    category: "all",
    subcat: "all",
    supplyType: "all",
    attributes: [],
    viewMode: "table",
    docFilter: "all",
    copiedPart: "",
    page: 1,
    pageSize: 50
  };

  function assetUrl(relPath) {
    if (!relPath) return "";
    var clean = String(relPath).trim();
    if (/^\s*(?:javascript|vbscript|data:text\/html):/i.test(clean)) return "";
    if (INLINE_ASSETS && INLINE_ASSETS[clean]) return INLINE_ASSETS[clean];
    return BASE + "/" + clean.replace(/^\.?\//, "");
  }

  function buildQuery(params) {
    if (!params) return "";
    var parts = [];
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== undefined && v !== null && v !== "" && v !== "all") {
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v));
      }
    });
    return parts.join("&");
  }

  function homeUrl(langOverride, params) {
    var lng = langOverride || state.lang;
    var path = lng === "ru"
      ? (BASE === ".." ? "./index.html" : "./ru/index.html")
      : (BASE === ".." ? "../index.html" : "./index.html");
    if (location.protocol.indexOf("http") === 0) {
      path = lng === "ru"
        ? (BASE === ".." ? "./" : "./ru/")
        : (BASE === ".." ? "../" : "./");
    }
    var qs = buildQuery(params);
    return path + (qs ? "?" + qs : "");
  }

  function catalogUrl(params) {
    var path = state.lang === "ru"
      ? (BASE === ".." ? "./catalog.html" : "./ru/catalog.html")
      : (BASE === ".." ? "../catalog.html" : "./catalog.html");
    var qs = buildQuery(params);
    return path + (qs ? "?" + qs : "");
  }

  function t() {
    return DATA.i18n[state.lang] || DATA.i18n.en;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ========================================================================
   * Clipboard & Toast (Telegram WebView Safe)
   * ======================================================================== */
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-visible"); }, 2600);
  }

  function copyText(text, customPrefix) {
    var msg = (customPrefix || t().toast.copied) + " " + text;
    function fallbackCopy() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      showToast(msg);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { showToast(msg); }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function trackEvent(eventName, params) {
    try {
      var id = String(DATA.siteConfig.yandexMetrikaId || "").trim();
      if (id && /^\d+$/.test(id) && typeof window.ym === "function") {
        window.ym(Number(id), "reachGoal", eventName, params || {});
      }
      if (window.umami && typeof window.umami.track === "function") {
        window.umami.track(eventName, params || {});
      }
    } catch (e) {}
  }

  function copyPartForRfq(partNumber) {
    state.copiedPart = partNumber;
    try { sessionStorage.setItem("pec_copied_pn", partNumber); } catch (e) {}
    copyText(partNumber, t().toast.copiedForRfq);
    trackEvent("copy_part", { partNumber: partNumber, lang: state.lang });
    renderCopiedPartBanner();
  }

  /* ========================================================================
   * Language Switch — ALWAYS anchors cleanly at Home Top (#home)
   * ======================================================================== */
  function switchLanguage(nextLang) {
    if (nextLang !== "en" && nextLang !== "ru") return;

    if (IS_SINGLEFILE) {
      state.lang = nextLang;
      document.documentElement.lang = t().htmlLang;
      openSingleFileHome("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (nextLang === state.lang && PAGE === "home") {
      if (location.hash) history.replaceState(null, "", location.pathname);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Always navigate directly to the target language's Home top (works on http:// and file://)
    location.href = homeUrl(nextLang, null);
  }

  function openSingleFileCatalog(opts) {
    state.activeView = "catalog";
    state.category = opts.category || "all";
    state.subcat = opts.subcat || "all";
    state.supplyType = opts.supplyType || "all";
    state.search = opts.search || "";
    state.attributes = [];
    state.page = 1;
    var homeShell = document.getElementById("homeViewShell");
    var catShell = document.getElementById("catalogViewShell");
    if (homeShell) homeShell.classList.add("is-hidden");
    if (catShell) catShell.classList.remove("is-hidden");
    renderSharedChrome();
    renderCatalogPage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openSingleFileHome(hashId) {
    state.activeView = "home";
    var homeShell = document.getElementById("homeViewShell");
    var catShell = document.getElementById("catalogViewShell");
    if (catShell) catShell.classList.add("is-hidden");
    if (homeShell) homeShell.classList.remove("is-hidden");
    renderSharedChrome();
    renderHomePage();
    if (hashId) {
      var el = document.getElementById(hashId);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ========================================================================
   * Shared Chrome & Mega-Menu
   * ======================================================================== */
  function renderSharedChrome() {
    var dict = t();
    var cfg = DATA.siteConfig;
    var isCatalog = state.activeView === "catalog";

    document.title = isCatalog ? dict.catalogPageTitle : dict.pageTitle;
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", isCatalog ? dict.catalogPageDesc : dict.pageDesc);

    document.querySelectorAll("[data-brand-name]").forEach(function (el) {
      el.textContent = cfg.brandName;
    });

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var path = el.getAttribute("data-i18n").split(".");
      var val = dict;
      for (var i = 0; i < path.length; i++) val = val ? val[path[i]] : null;
      if (typeof val === "string") el.textContent = val;
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var path = el.getAttribute("data-i18n-placeholder").split(".");
      var val = dict;
      for (var i = 0; i < path.length; i++) val = val ? val[path[i]] : null;
      if (typeof val === "string") el.setAttribute("placeholder", val);
    });

    document.querySelectorAll(".lang-btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === state.lang);
    });

    // Hydrate local WebP images (critical for single-file inline base64 mode)
    var heroChipImg = document.getElementById("heroChipImg");
    if (heroChipImg) heroChipImg.src = assetUrl("assets/hero-chip.webp");
    var companyLabImg = document.getElementById("companyLabImg");
    if (companyLabImg) companyLabImg.src = assetUrl("assets/company-lab.webp");

    var megaGrid = document.getElementById("megaMenuGrid");
    if (megaGrid) {
      megaGrid.innerHTML = DATA.categories.map(function (cat) {
        var c = cat[state.lang];
        var href = IS_SINGLEFILE ? "#catalog" : catalogUrl({ cat: cat.id });
        return (
          '<a class="mega-cat-link" href="' + escapeHtml(href) + '" data-nav-cat="' + escapeHtml(cat.id) + '">' +
            '<img class="mega-thumb" src="' + escapeHtml(assetUrl(cat.img)) + '" alt="' + escapeHtml(c.short) + '" />' +
            '<span><span class="mega-cat-title">' + escapeHtml(c.name) + '</span>' +
            '<span class="mega-cat-sub">' + escapeHtml(c.envelope) + '</span></span>' +
          '</a>'
        );
      }).join("");
    }

    document.querySelectorAll("[data-mega-all-link]").forEach(function (el) {
      el.setAttribute("href", IS_SINGLEFILE ? "#catalog" : catalogUrl({}));
    });
    document.querySelectorAll("[data-home-link]").forEach(function (el) {
      var hash = el.getAttribute("data-home-hash") || "";
      el.setAttribute("href", IS_SINGLEFILE ? ("#" + (hash || "home")) : (homeUrl(state.lang, {}) + (hash ? "#" + hash : "")));
    });

    var footerLangLink = document.getElementById("footerLangLink");
    if (footerLangLink) {
      footerLangLink.textContent = dict.footer.switchLangLabel;
      footerLangLink.setAttribute("href", homeUrl(state.lang === "en" ? "ru" : "en", null));
    }
  }

  /* ========================================================================
   * HOME PAGE RENDERING (Visual-First, 60% Less Text)
   * ======================================================================== */
  function renderHomePage() {
    var dict = t();

    var heroTitleEl = document.getElementById("heroTitle");
    if (heroTitleEl) {
      heroTitleEl.innerHTML =
        escapeHtml(dict.hero.titleLine1) + " <em>" + escapeHtml(dict.hero.titleEm1) + "</em><br>" +
        escapeHtml(dict.hero.titleLine2) + " <em>" + escapeHtml(dict.hero.titleEm2) + "</em><br>" +
        escapeHtml(dict.hero.titleLine3);
    }

    // 5 Category Visual Cards (No verbose descriptions)
    var portfolioGrid = document.getElementById("portfolioGrid");
    if (portfolioGrid) {
      portfolioGrid.innerHTML = DATA.categories.map(function (cat) {
        var c = cat[state.lang];
        var href = IS_SINGLEFILE ? "#catalog" : catalogUrl({ cat: cat.id });
        var countCta = cat.count
          ? (state.lang === "ru" ? (cat.count + " серий →") : (cat.count + " Series →"))
          : dict.homePortfolio.ctaCard;
        return (
          '<a class="portfolio-card" href="' + escapeHtml(href) + '" data-nav-cat="' + escapeHtml(cat.id) + '">' +
            '<div class="portfolio-thumb-wrap"><img class="portfolio-thumb" src="' + escapeHtml(assetUrl(cat.img)) + '" alt="' + escapeHtml(c.name) + '" loading="lazy" /></div>' +
            '<div class="portfolio-body">' +
              '<div class="portfolio-title">' + escapeHtml(c.name) + '</div>' +
              '<div class="portfolio-env">' + escapeHtml(c.envelope) + '</div>' +
              '<span class="portfolio-link">' + escapeHtml(countCta) + '</span>' +
            '</div>' +
          '</a>'
        );
      }).join("");
    }

    // 5 Civil Applications Cards (Visual Image + Title + Tags, zero long text)
    var appsWrap = document.getElementById("appsGrid");
    if (appsWrap) {
      appsWrap.innerHTML = DATA.applications.map(function (app) {
        var a = app[state.lang];
        var tagsHtml = a.tags.map(function (tg) {
          var href = IS_SINGLEFILE ? "#catalog" : catalogUrl({ q: tg.query });
          return '<a class="app-tag-link" href="' + escapeHtml(href) + '" data-nav-query="' + escapeHtml(tg.query) + '">' + escapeHtml(tg.label) + ' →</a>';
        }).join("");
        return (
          '<article class="app-card">' +
            '<div class="app-thumb-wrap"><img class="app-thumb" src="' + escapeHtml(assetUrl(app.img)) + '" alt="' + escapeHtml(a.title) + '" loading="lazy" /></div>' +
            '<div class="app-card-body">' +
              '<h3>' + escapeHtml(a.title) + '</h3>' +
              '<div class="app-tags">' + tagsHtml + '</div>' +
            '</div>' +
          '</article>'
        );
      }).join("");
    }

    // Company Profile (Replaces Manufacturers — Chinese Exporter Copy + Visual Lab + 3 Stats + 4 Cert Chips)
    var statsWrap = document.getElementById("companyStatsGrid");
    if (statsWrap && dict.companyProfile && dict.companyProfile.stats) {
      statsWrap.innerHTML = dict.companyProfile.stats.map(function (s) {
        return '<div class="stat-tile"><strong>' + escapeHtml(s.num) + '</strong><span>' + escapeHtml(s.label) + '</span></div>';
      }).join("");
    }

    var qaWrap = document.getElementById("qaGrid");
    if (qaWrap && DATA.qaProtocol) {
      qaWrap.innerHTML = DATA.qaProtocol.map(function (q) {
        var loc = q[state.lang];
        return (
          '<div class="qa-card">' +
            '<div class="qa-step">' + escapeHtml(q.step) + '</div>' +
            '<div class="qa-title">' + escapeHtml(loc.title) + '</div>' +
            '<div class="qa-desc">' + escapeHtml(loc.desc) + '</div>' +
          '</div>'
        );
      }).join("");
    }

    renderFaq();
    renderContact();
    updateClocks();
  }

  function renderFaq() {
    var faqDict = t().faq;
    var listEl = document.getElementById("faqList");
    if (!listEl || !faqDict || !faqDict.items) return;
    listEl.innerHTML = faqDict.items.map(function (item, idx) {
      var openAttr = idx === 0 ? " open" : "";
      return (
        '<details class="faq-item"' + openAttr + '>' +
          '<summary class="faq-question">' +
            '<span class="faq-q-left"><span class="faq-num">' + escapeHtml(item.num) + '</span><span>' + escapeHtml(item.q) + '</span></span>' +
            '<span class="faq-chevron">+</span>' +
          '</summary>' +
          '<div class="faq-answer">' + escapeHtml(item.a) + '</div>' +
        '</details>'
      );
    }).join("");
  }

  function buildMailtoHref() {
    var email = String(DATA.siteConfig.email || "").trim();
    var subj = state.copiedPart ? ("Korevix RFQ Inquiry — " + state.copiedPart) : "Korevix RFQ Inquiry";
    return "mailto:" + email + "?subject=" + encodeURIComponent(subj);
  }

  function syncMailtoLinks() {
    var href = buildMailtoHref();
    document.querySelectorAll("[data-mailto-email]").forEach(function (a) {
      a.setAttribute("href", href);
    });
  }

  function renderContact() {
    var dict = t().contact;
    var cfg = DATA.siteConfig;
    var emailEl = document.getElementById("contactEmailVal");
    var waEl = document.getElementById("contactWaVal");
    var tgEl = document.getElementById("contactTgVal");
    var qrIdEl = document.getElementById("contactWechatId");
    var qrWrap = document.getElementById("wechatQrSlot");
    if (emailEl) emailEl.textContent = cfg.email;
    syncMailtoLinks();
    if (waEl && cfg.whatsappDisplay) {
      waEl.textContent = cfg.whatsappDisplay;
      if (waEl.tagName === "A" && cfg.whatsappUrl) waEl.setAttribute("href", cfg.whatsappUrl);
    }
    if (cfg.whatsappUrl) {
      document.querySelectorAll("[data-open-whatsapp]").forEach(function (el) {
        if (el.tagName === "A") el.setAttribute("href", cfg.whatsappUrl);
      });
    }
    if (tgEl) tgEl.textContent = cfg.telegramHandle;
    if (qrIdEl) qrIdEl.textContent = cfg.telegramUrl ? cfg.telegramUrl.replace(/^https?:\/\//, "") : cfg.telegramHandle;
    if (qrWrap) {
      var qrPath = cfg.telegramQrPath || cfg.wechatQrPath;
      if (qrPath) {
        var imgTag = '<img src="' + escapeHtml(assetUrl(qrPath)) + '" alt="Telegram QR" style="width:76px;height:82px;object-fit:contain;border-radius:8px;border:1px solid var(--border);background:#fff;padding:3px;">';
        qrWrap.innerHTML = cfg.telegramUrl
          ? '<a href="' + escapeHtml(cfg.telegramUrl) + '" target="_blank" rel="noopener">' + imgTag + '</a>'
          : imgTag;
      }
    }

    var rfqWrap = document.getElementById("rfqChecklist");
    if (rfqWrap) {
      rfqWrap.innerHTML = dict.rfqChecklist.map(function (item) {
        return (
          '<div class="rfq-item">' +
            '<span class="rfq-num">' + escapeHtml(item.num) + '</span>' +
            '<div><strong>' + escapeHtml(item.title) + '</strong><p>' + escapeHtml(item.desc) + '</p></div>' +
          '</div>'
        );
      }).join("");
    }
    renderCopiedPartBanner();
  }

  function renderCopiedPartBanner() {
    syncMailtoLinks();
    var el = document.getElementById("activeCopiedBanner");
    if (!el) return;
    if (!state.copiedPart) { el.classList.add("is-hidden"); return; }
    el.classList.remove("is-hidden");
    el.innerHTML = escapeHtml(t().contact.copiedPartLabel) + ' <strong style="font-family:var(--mono);">' + escapeHtml(state.copiedPart) + '</strong>';
  }

  /* ========================================================================
   * DEDICATED CATALOG PAGE (1,316-Series Parametric Selector with Pagination)
   * ======================================================================== */
  function populateSubcatSelect() {
    var dict = t().catalog;
    var subSel = document.getElementById("sidebarSubcatSelect");
    if (!subSel || !DATA.subcategories) return;

    var optsHtml = '<option value="all">' + escapeHtml(dict.allSubcats || "All Subcategories") + '</option>';
    if (state.category !== "all" && DATA.subcategories[state.category]) {
      optsHtml += DATA.subcategories[state.category].map(function (sc) {
        return '<option value="' + escapeHtml(sc.id) + '">' + escapeHtml(sc[state.lang]) + ' (' + sc.count + ')</option>';
      }).join("");
    } else {
      DATA.categories.forEach(function (cat) {
        var list = DATA.subcategories[cat.id] || [];
        if (!list.length) return;
        optsHtml += '<optgroup label="' + escapeHtml(cat[state.lang].short) + '">';
        optsHtml += list.map(function (sc) {
          return '<option value="' + escapeHtml(sc.id) + '">' + escapeHtml(sc[state.lang]) + ' (' + sc.count + ')</option>';
        }).join("");
        optsHtml += '</optgroup>';
      });
    }
    subSel.innerHTML = optsHtml;
    subSel.value = state.subcat;
    if (subSel.value !== state.subcat) {
      state.subcat = "all";
      subSel.value = "all";
    }
  }

  function renderSupplyPills(baseFiltered) {
    var wrap = document.getElementById("supplyTypePills");
    if (!wrap) return;
    var dict = t().catalog;
    var totalCnt = baseFiltered.length;
    var xrefCnt = 0;
    var propCnt = 0;
    for (var i = 0; i < baseFiltered.length; i++) {
      if (baseFiltered[i].supplyType === "proprietary") propCnt++;
      else xrefCnt++;
    }
    var pills = [
      { id: "all", label: (state.lang === "ru" ? "Все" : "All") + " (" + totalCnt + ")" },
      { id: "crossref", label: (state.lang === "ru" ? "Аналоги EU/US/РФ" : "EU/US/RU Cross-Ref") + " (" + xrefCnt + ")" },
      { id: "proprietary", label: (state.lang === "ru" ? "Оригинальные Korevix" : "Korevix Proprietary") + " (" + propCnt + ")" }
    ];
    wrap.innerHTML = pills.map(function (pl) {
      var active = state.supplyType === pl.id ? " is-active" : "";
      return '<button type="button" class="supply-pill' + active + '" data-supply-type="' + pl.id + '">' + escapeHtml(pl.label) + '</button>';
    }).join("");
  }

  function renderCatalogPage() {
    var dict = t().catalog;
    var tabsWrap = document.getElementById("catalogTopTabs");
    if (tabsWrap) {
      var allActive = state.category === "all" ? " is-active" : "";
      var html = '<button type="button" class="cat-tab-btn' + allActive + '" data-cat-tab="all">' + escapeHtml(dict.allCategories) + '</button>';
      html += DATA.categories.map(function (cat) {
        var active = state.category === cat.id ? " is-active" : "";
        return '<button type="button" class="cat-tab-btn' + active + '" data-cat-tab="' + escapeHtml(cat.id) + '">' + escapeHtml(cat[state.lang].short) + '</button>';
      }).join("");
      tabsWrap.innerHTML = html;
    }

    populateSubcatSelect();

    var attrWrap = document.getElementById("sidebarAttrList");
    if (attrWrap) {
      attrWrap.innerHTML = DATA.attributeFilters.map(function (attr) {
        var checked = state.attributes.indexOf(attr.id) !== -1 ? " checked" : "";
        return (
          '<label class="filter-check-label">' +
            '<input type="checkbox" data-attr-filter="' + escapeHtml(attr.id) + '"' + checked + ' />' +
            '<span>' + escapeHtml(attr[state.lang]) + '</span>' +
          '</label>'
        );
      }).join("");
    }

    var searchEl = document.getElementById("catalogSearch");
    if (searchEl && searchEl.value !== state.search) searchEl.value = state.search;

    document.querySelectorAll(".view-btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-view") === state.viewMode);
    });

    renderCatalogResults();
  }

  function getFilteredProducts(ignoreSupplyType) {
    var q = state.search.trim().toLowerCase();
    return DATA.products.filter(function (p) {
      if (state.category !== "all" && p.categoryId !== state.category) return false;
      if (state.subcat !== "all" && p.subcatId !== state.subcat) return false;
      if (!ignoreSupplyType && state.supplyType !== "all" && p.supplyType !== state.supplyType) return false;
      for (var i = 0; i < state.attributes.length; i++) {
        if (!p.attributes || p.attributes.indexOf(state.attributes[i]) === -1) return false;
      }
      if (!q) return true;
      var loc = p[state.lang];
      var hay = [
        p.partNumber, p.package, p.tempRange, p.crossRef, p.crossRefRu || "", p.keywords,
        loc.name, loc.subcat || "", loc.rangeSpec, loc.highlightSpec, loc.summary, loc.apps.join(" ")
      ].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function getCatImg(catId) {
    for (var i = 0; i < DATA.categories.length; i++) {
      if (DATA.categories[i].id === catId) return assetUrl(DATA.categories[i].img);
    }
    return "";
  }

  function getProductImg(p) {
    if (p && p.subcatId) {
      return assetUrl("assets/sub-" + p.subcatId + ".webp");
    }
    return getCatImg(p ? p.categoryId : "");
  }

  function getDatasheetHref(p) {
    if (!p) return "";
    var rel = p.datasheetUrl || ("datasheets/" + p.partNumber + ".pdf");
    return BASE + "/" + String(rel).replace(/^\.?\//, "");
  }

  function getCrossRefDisplay(p) {
    return (state.lang === "ru" && p.crossRefRu) ? p.crossRefRu : p.crossRef;
  }

  function renderPagination(totalItems, totalPages, startIdx, endIdx) {
    var bar = document.getElementById("catalogPagination");
    if (!bar) return;
    if (totalItems <= state.pageSize) {
      bar.classList.add("is-hidden");
      bar.innerHTML = "";
      return;
    }
    bar.classList.remove("is-hidden");
    var dict = t().catalog;
    var infoText = (dict.showingPrefix || "Showing") + " " + (startIdx + 1) + "–" + endIdx + " " + (dict.showingOf || "of") + " " + totalItems;

    var pages = [];
    if (totalPages <= 7) {
      for (var p = 1; p <= totalPages; p++) pages.push(p);
    } else {
      pages.push(1);
      if (state.page > 3) pages.push("...");
      var lo = Math.max(2, state.page - 1);
      var hi = Math.min(totalPages - 1, state.page + 1);
      for (var k = lo; k <= hi; k++) pages.push(k);
      if (state.page < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }

    var btnsHtml = '<button type="button" class="page-btn" data-page="' + (state.page - 1) + '"' + (state.page <= 1 ? ' disabled' : '') + '>' + escapeHtml(dict.prevPage || "← Prev") + '</button>';
    btnsHtml += pages.map(function (pg) {
      if (pg === "...") return '<span class="page-ellipsis">…</span>';
      var active = pg === state.page ? " is-active" : "";
      return '<button type="button" class="page-btn' + active + '" data-page="' + pg + '">' + pg + '</button>';
    }).join("");
    btnsHtml += '<button type="button" class="page-btn" data-page="' + (state.page + 1) + '"' + (state.page >= totalPages ? ' disabled' : '') + '>' + escapeHtml(dict.nextPage || "Next →") + '</button>';

    bar.innerHTML =
      '<div class="pagination-info">' + escapeHtml(infoText) + '</div>' +
      '<div class="pagination-controls">' + btnsHtml + '</div>';
  }

  function renderCatalogResults() {
    var dict = t().catalog;
    var baseFiltered = getFilteredProducts(true);
    renderSupplyPills(baseFiltered);

    var items = state.supplyType === "all"
      ? baseFiltered
      : baseFiltered.filter(function (p) { return p.supplyType === state.supplyType; });

    var totalPages = Math.max(1, Math.ceil(items.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    var startIdx = (state.page - 1) * state.pageSize;
    var endIdx = Math.min(items.length, startIdx + state.pageSize);
    var pageItems = items.slice(startIdx, endIdx);

    var countEl = document.getElementById("catalogResultCount");
    if (countEl) {
      var rangeNote = items.length > state.pageSize
        ? (" (" + (startIdx + 1) + "–" + endIdx + ")")
        : "";
      countEl.innerHTML = "<strong>" + items.length + "</strong> " + escapeHtml(dict.resultCountSuffix) + escapeHtml(rangeNote);
    }

    var tableWrap = document.getElementById("catalogTableWrap");
    var cardsWrap = document.getElementById("catalogCardsWrap");
    var emptyEl = document.getElementById("catalogEmptyState");
    var tbody = document.getElementById("catalogTableBody");

    if (!items.length) {
      if (tableWrap) tableWrap.classList.add("is-hidden");
      if (cardsWrap) cardsWrap.classList.add("is-hidden");
      if (emptyEl) emptyEl.classList.remove("is-hidden");
      renderPagination(0, 1, 0, 0);
      return;
    }

    if (emptyEl) emptyEl.classList.add("is-hidden");

    if (tableWrap && cardsWrap) {
      if (state.viewMode === "table") {
        tableWrap.classList.remove("is-hidden");
        cardsWrap.classList.add("is-hidden");
        cardsWrap.classList.add("mobile-cards-force");
      } else {
        tableWrap.classList.add("is-hidden");
        cardsWrap.classList.remove("is-hidden");
        cardsWrap.classList.remove("mobile-cards-force");
      }
    }

    if (tbody) {
      tbody.innerHTML = pageItems.map(function (p) {
        var loc = p[state.lang];
        var thumb = getProductImg(p);
        var pdfHref = getDatasheetHref(p);
        var badgeCls = p.supplyType === "proprietary" ? "badge-proprietary" : "badge-xref";
        var xrefTxt = getCrossRefDisplay(p);
        return (
          '<tr>' +
            '<td><div class="td-series">' +
              '<img class="td-thumb" src="' + escapeHtml(thumb) + '" alt="' + escapeHtml(p.partNumber) + '" loading="lazy">' +
              '<div><span class="part-code">' + escapeHtml(p.partNumber) + '</span><span class="part-name">' + escapeHtml(loc.name) + '</span></div>' +
            '</div></td>' +
            '<td><strong>' + escapeHtml(loc.rangeSpec) + '</strong></td>' +
            '<td>' + escapeHtml(loc.highlightSpec) + '</td>' +
            '<td>' + escapeHtml(p.package) + '</td>' +
            '<td>' + escapeHtml(p.tempRange) + '</td>' +
            '<td><span class="' + badgeCls + '">' + escapeHtml(xrefTxt) + '</span></td>' +
            '<td><div class="td-actions">' +
              '<button type="button" class="btn-sm-primary" data-open-spec="' + escapeHtml(p.id) + '">' + escapeHtml(dict.btnSpecs) + '</button>' +
              '<a class="btn-sm-pdf" href="' + escapeHtml(pdfHref) + '" target="_blank" rel="noopener" data-pdf-dl="' + escapeHtml(p.partNumber) + '">' + escapeHtml(dict.btnPdf || "PDF") + '</a>' +
              '<button type="button" class="btn-sm-outline" data-copy-pn="' + escapeHtml(p.partNumber) + '">' + escapeHtml(dict.btnCopy) + '</button>' +
            '</div></td>' +
          '</tr>'
        );
      }).join("");
    }

    if (cardsWrap) {
      cardsWrap.innerHTML = pageItems.map(function (p) {
        var loc = p[state.lang];
        var thumb = getProductImg(p);
        var pdfHref = getDatasheetHref(p);
        var xrefTxt = getCrossRefDisplay(p);
        return (
          '<article class="prod-card">' +
            '<div class="prod-card-top">' +
              '<div class="prod-card-head">' +
                '<img class="prod-card-img" src="' + escapeHtml(thumb) + '" alt="' + escapeHtml(p.partNumber) + '" loading="lazy">' +
                '<div><span class="part-code">' + escapeHtml(p.partNumber) + '</span><span class="part-name">' + escapeHtml(loc.name) + '</span></div>' +
              '</div>' +
              '<span class="badge-fac">' + escapeHtml(loc.subcat || p.categoryId) + '</span>' +
            '</div>' +
            '<div class="prod-card-specs">' + escapeHtml(loc.rangeSpec) + ' · ' + escapeHtml(loc.highlightSpec) + '</div>' +
            '<p class="prod-card-summary">' + escapeHtml(loc.summary) + '</p>' +
            '<div class="prod-card-meta">' +
              '<div><span>' + escapeHtml(dict.cols.package) + '</span><strong>' + escapeHtml(p.package) + '</strong></div>' +
              '<div><span>' + escapeHtml(dict.cols.crossRef) + '</span><strong>' + escapeHtml(xrefTxt) + '</strong></div>' +
            '</div>' +
            '<div class="prod-card-actions">' +
              '<button type="button" class="btn-sm-primary" data-open-spec="' + escapeHtml(p.id) + '">' + escapeHtml(dict.btnSpecs) + '</button>' +
              '<a class="btn-sm-pdf" href="' + escapeHtml(pdfHref) + '" target="_blank" rel="noopener" data-pdf-dl="' + escapeHtml(p.partNumber) + '">' + escapeHtml(dict.btnPdf || "PDF") + '</a>' +
              '<button type="button" class="btn-sm-outline" data-copy-pn="' + escapeHtml(p.partNumber) + '">' + escapeHtml(dict.btnCopy) + '</button>' +
            '</div>' +
          '</article>'
        );
      }).join("");
    }

    renderPagination(items.length, totalPages, startIdx, endIdx);
  }

  /* ========================================================================
   * Spec Drawer & Cert Lightbox
   * ======================================================================== */
  function openSpecDrawer(prodId) {
    var p = null;
    for (var i = 0; i < DATA.products.length; i++) {
      if (DATA.products[i].id === prodId) { p = DATA.products[i]; break; }
    }
    if (!p) return;
    var loc = p[state.lang];
    var dict = t().drawer;
    var body = document.getElementById("specDrawerBody");
    if (!body) return;

    var rowsHtml = loc.specsTable.map(function (row) {
      return '<tr><th>' + escapeHtml(row[0]) + '</th><td>' + escapeHtml(row[1]) + '</td></tr>';
    }).join("");

    var appsHtml = loc.apps.map(function (a) {
      return '<span class="badge-fac" style="margin:0 6px 6px 0;">' + escapeHtml(a) + '</span>';
    }).join("");

    var xrefBadgeCls = p.supplyType === "proprietary" ? "badge-proprietary" : "badge-xref";
    var xrefTxt = getCrossRefDisplay(p);
    var thumb = getProductImg(p);
    var pdfHref = getDatasheetHref(p);

    body.innerHTML =
      '<div class="drawer-head">' +
        '<div class="drawer-head-left">' +
          '<img class="drawer-head-thumb" src="' + escapeHtml(thumb) + '" alt="' + escapeHtml(p.partNumber) + '">' +
          '<div>' +
            '<div class="section-tag" style="margin-bottom:4px;">' + escapeHtml(dict.eyebrow) + ' · ' + escapeHtml(loc.subcat || p.categoryId) + '</div>' +
            '<h3 style="font-family:var(--mono);font-size:1.18rem;color:var(--navy);">' + escapeHtml(p.partNumber) + '</h3>' +
            '<div style="color:var(--text-muted);font-size:0.86rem;margin-top:2px;">' + escapeHtml(loc.name) + '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="close-x" id="closeDrawerBtn" aria-label="Close">×</button>' +
      '</div>' +
      '<p style="margin-top:14px;font-size:0.88rem;color:var(--text-muted);">' + escapeHtml(loc.summary) + '</p>' +
      '<div class="drawer-block"><h4>' + escapeHtml(dict.specsHeading) + '</h4>' +
        '<table class="drawer-specs-table"><tbody>' +
          rowsHtml +
          '<tr><th>Package</th><td>' + escapeHtml(p.package) + '</td></tr>' +
          '<tr><th>Temp Range</th><td>' + escapeHtml(p.tempRange) + '</td></tr>' +
        '</tbody></table>' +
      '</div>' +
      '<div class="drawer-block"><h4>' + escapeHtml(dict.crossRefHeading) + '</h4>' +
        '<span class="' + xrefBadgeCls + '">' + escapeHtml(xrefTxt) + '</span>' +
      '</div>' +
      '<div class="drawer-block"><h4>' + escapeHtml(dict.appsHeading) + '</h4><div>' + appsHtml + '</div></div>' +
      '<div class="drawer-block"><h4>' + escapeHtml(dict.supplyHeading) + '</h4>' +
        '<table class="drawer-specs-table"><tbody>' +
          '<tr><th>' + escapeHtml(dict.moqLabel) + '</th><td>' + escapeHtml(dict.moqValue) + '</td></tr>' +
          '<tr><th>' + escapeHtml(dict.leadTimeLabel) + '</th><td>' + escapeHtml(dict.leadTimeValue) + '</td></tr>' +
        '</tbody></table>' +
      '</div>' +
      '<div class="drawer-footer-actions">' +
        '<a class="btn-full-pdf" href="' + escapeHtml(pdfHref) + '" target="_blank" rel="noopener" data-pdf-dl="' + escapeHtml(p.partNumber) + '">' + escapeHtml(dict.datasheetBtn) + '</a>' +
        '<button type="button" class="btn-full-steel" id="drawerCopyPnBtn">' + escapeHtml(dict.copyBtn) + '</button>' +
        '<button type="button" class="btn-full-navy" id="drawerGoRfqBtn">' + escapeHtml(dict.rfqBtn) + '</button>' +
      '</div>';

    document.getElementById("specDrawer").classList.add("is-open");
    document.body.style.overflow = "hidden";
    trackEvent("spec_view", {
      partNumber: p.partNumber,
      category: p.categoryId,
      supplyType: p.supplyType || "crossref",
      crossRef: p.crossRef,
      lang: state.lang
    });

    document.getElementById("closeDrawerBtn").addEventListener("click", closeSpecDrawer);
    document.getElementById("drawerCopyPnBtn").addEventListener("click", function () {
      copyPartForRfq(p.partNumber);
    });
    document.getElementById("drawerGoRfqBtn").addEventListener("click", function () {
      copyPartForRfq(p.partNumber);
      closeSpecDrawer();
      if (IS_SINGLEFILE) {
        openSingleFileHome("contact");
      } else {
        location.href = homeUrl(state.lang, { pn: p.partNumber }) + "#contact";
      }
    });
  }

  function closeSpecDrawer() {
    var overlay = document.getElementById("specDrawer");
    if (overlay) overlay.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function openCertLightbox(certId) {
    var cert = null;
    for (var i = 0; i < DATA.certPlaceholders.length; i++) {
      if (DATA.certPlaceholders[i].id === certId) { cert = DATA.certPlaceholders[i]; break; }
    }
    if (!cert) return;
    var loc = cert[state.lang];
    var box = document.getElementById("certLightboxBody");
    if (!box) return;
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">' +
        '<span class="badge-fac">' + escapeHtml(cert.code) + '</span>' +
        '<button type="button" class="close-x" id="closeLightboxBtn" aria-label="Close">×</button>' +
      '</div>' +
      '<h3 style="color:var(--navy);margin-bottom:8px;">' + escapeHtml(loc.title) + '</h3>' +
      '<div style="border:1px dashed #CBD5E1;border-radius:8px;padding:30px 16px;text-align:center;background:var(--bg-alt);margin:12px 0;">' +
        '<div style="font-family:var(--mono);font-weight:700;color:var(--navy);font-size:1.05rem;">' + escapeHtml(cert.code) + '</div>' +
        '<div style="color:var(--steel);font-size:0.84rem;font-weight:600;margin-top:6px;">' + escapeHtml(loc.status) + '</div>' +
      '</div>' +
      '<p style="font-size:0.84rem;color:var(--text-muted);">' + escapeHtml(loc.note) + '</p>';

    document.getElementById("certLightbox").classList.add("is-open");
    document.getElementById("closeLightboxBtn").addEventListener("click", closeCertLightbox);
  }

  function closeCertLightbox() {
    var el = document.getElementById("certLightbox");
    if (el) el.classList.remove("is-open");
  }

  /* ========================================================================
   * Live Clocks & Video-Feel Circuit Pulse Canvas Overlay
   * ======================================================================== */
  function updateClocks() {
    var mskEl = document.getElementById("clockMsk");
    var cstEl = document.getElementById("clockCst");
    if (!mskEl && !cstEl) return;

    var now = new Date();
    var utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    var msk = new Date(utcMs + 3 * 3600000);
    var cst = new Date(utcMs + 8 * 3600000);
    function fmt(d) {
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0");
    }
    if (mskEl) mskEl.textContent = fmt(msk);
    if (cstEl) cstEl.textContent = fmt(cst);
    var ovEl = document.getElementById("clockOverlap");
    if (ovEl) {
      var mskH = msk.getHours();
      var cstH = cst.getHours();
      var isOpen = (mskH >= 9 && mskH < 13) || (cstH >= 14 && cstH < 18);
      ovEl.textContent = isOpen ? t().contact.overlapOpen : t().contact.overlapClosed;
    }
  }

  function initHeroCanvas() {
    var canvas = document.getElementById("heroCanvas");
    if (!canvas || !canvas.getContext) return;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var ctx = canvas.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0, h = 0;

    function resize() {
      var rect = canvas.parentElement.getBoundingClientRect();
      w = Math.max(320, Math.floor(rect.width));
      h = Math.max(320, Math.floor(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    // Radial signal pulses shooting out from the center semiconductor die
    var pulses = [];
    for (var i = 0; i < 28; i++) {
      pulses.push({
        angle: (i / 28) * Math.PI * 2,
        dist: Math.random(),
        speed: 0.0022 + Math.random() * 0.0025,
        gold: i % 3 === 0
      });
    }

    var sweep = 0;
    function draw() {
      ctx.clearRect(0, 0, w, h);

      // Subtle diagonal light sweep across the dark chip surface
      var sx = ((Math.sin(sweep) + 1) * 0.5) * w;
      var grad = ctx.createRadialGradient(sx, h * 0.45, 20, sx, h * 0.45, Math.max(w, h) * 0.42);
      grad.addColorStop(0, "rgba(70, 145, 215, 0.14)");
      grad.addColorStop(1, "rgba(7, 13, 23, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Travelling electrical data pulses along radial chip traces
      var cx = w * 0.5, cy = h * 0.5;
      var maxR = Math.hypot(cx, cy);
      for (var i = 0; i < pulses.length; i++) {
        var p = pulses[i];
        if (!reduced) {
          p.dist += p.speed;
          if (p.dist > 1) p.dist = 0.12;
        }
        var r0 = Math.max(60, (p.dist - 0.06) * maxR);
        var r1 = p.dist * maxR;
        var x0 = cx + Math.cos(p.angle) * r0;
        var y0 = cy + Math.sin(p.angle) * r0;
        var x1 = cx + Math.cos(p.angle) * r1;
        var y1 = cy + Math.sin(p.angle) * r1;

        var lg = ctx.createLinearGradient(x0, y0, x1, y1);
        lg.addColorStop(0, "rgba(0,0,0,0)");
        lg.addColorStop(1, p.gold ? "rgba(218, 162, 70, 0.72)" : "rgba(110, 190, 250, 0.68)");
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

        ctx.fillStyle = p.gold ? "rgba(245, 200, 115, 0.9)" : "rgba(180, 225, 255, 0.9)";
        ctx.beginPath(); ctx.arc(x1, y1, 2.2, 0, Math.PI * 2); ctx.fill();
      }

      if (!reduced && !document.hidden) {
        sweep += 0.008;
        requestAnimationFrame(draw);
      }
    }
    draw();
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && !reduced) requestAnimationFrame(draw);
    });
  }

  function initMobileMenu() {
    var hamburgerBtn = document.getElementById("hamburgerBtn");
    var closeBtn = document.getElementById("closeBtn");
    var mobileMenu = document.getElementById("mobileMenu");
    var menuBackdrop = document.getElementById("menuBackdrop");
    var menuFooter = document.getElementById("menuFooter");
    var menuLinks = document.querySelectorAll(".menu-link");
    var line1 = document.getElementById("line1");
    var line2 = document.getElementById("line2");
    var line3 = document.getElementById("line3");
    if (!hamburgerBtn || !mobileMenu) return;

    var menuOpen = false;
    function openMenu() {
      menuOpen = true;
      mobileMenu.classList.add("is-open");
      if (line1) line1.style.transform = "rotate(45deg) translateY(8px)";
      if (line2) { line2.style.opacity = "0"; line2.style.width = "24px"; }
      if (line3) line3.style.transform = "rotate(-45deg) translateY(-8px)";
      menuLinks.forEach(function (link, idx) {
        setTimeout(function () { link.classList.add("is-visible"); }, 140 + idx * 75);
      });
      setTimeout(function () { if (menuFooter) menuFooter.classList.add("is-visible"); }, 520);
    }

    function closeMenu() {
      menuOpen = false;
      mobileMenu.classList.remove("is-open");
      if (line1) line1.style.transform = "";
      if (line2) { line2.style.opacity = "1"; line2.style.width = ""; }
      if (line3) line3.style.transform = "";
      menuLinks.forEach(function (link) { link.classList.remove("is-visible"); });
      if (menuFooter) menuFooter.classList.remove("is-visible");
    }

    hamburgerBtn.addEventListener("click", function () { menuOpen ? closeMenu() : openMenu(); });
    if (closeBtn) closeBtn.addEventListener("click", closeMenu);
    if (menuBackdrop) menuBackdrop.addEventListener("click", closeMenu);
    menuLinks.forEach(function (link) { link.addEventListener("click", closeMenu); });
    var mobileRfqBtn = document.getElementById("mobileDrawerRfqBtn");
    if (mobileRfqBtn) {
      mobileRfqBtn.addEventListener("click", function () {
        closeMenu();
        if (IS_SINGLEFILE) { openSingleFileHome("contact"); return; }
        if (PAGE === "catalog") { location.href = homeUrl(state.lang, {}) + "#contact"; return; }
        var el = document.getElementById("contact");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      });
    }
  }

  function initYandexMetrikaIfConfigured() {
    if (IS_SINGLEFILE) return;
    var id = String(DATA.siteConfig.yandexMetrikaId || "").trim();
    if (!id || !/^\d+$/.test(id) || window.ym) return;
    var srcUrl = "https://mc.yandex.ru/metrika/tag.js?id=" + id;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < e.scripts.length; j++) { if (e.scripts[j].src === r) return; }
      k = e.createElement(t); a = e.getElementsByTagName(t)[0];
      k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, "script", srcUrl, "ym");
    window.ym(Number(id), "init", {
      ssr: true,
      webvisor: true,
      clickmap: true,
      referrer: document.referrer,
      url: location.href,
      accurateTrackBounce: true,
      trackLinks: true
    });
  }

  function hydrateParamsFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      var cat = params.get("cat");
      if (cat && /^[a-z0-9_-]{1,32}$/i.test(cat)) state.category = cat;
      var sub = params.get("sub");
      if (sub && /^[a-z0-9_-]{1,32}$/i.test(sub)) state.subcat = sub;
      var st = params.get("type");
      if (st === "all" || st === "crossref" || st === "proprietary") state.supplyType = st;
      var q = params.get("q");
      if (q) state.search = String(q).slice(0, 80);
      var pn = params.get("pn");
      if (pn) state.copiedPart = String(pn).replace(/[<>"'`]/g, "").slice(0, 48);
      if (!state.copiedPart) {
        var savedPn = sessionStorage.getItem("pec_copied_pn");
        if (savedPn) state.copiedPart = String(savedPn).replace(/[<>"'`]/g, "").slice(0, 48);
      }
    } catch (e) {}
  }

  function renderAll() {
    renderSharedChrome();
    if (IS_SINGLEFILE) {
      renderHomePage();
      renderCatalogPage();
    } else if (PAGE === "catalog") {
      renderCatalogPage();
    } else {
      renderHomePage();
    }
  }

  function bindEvents() {
    document.addEventListener("click", function (e) {
      var langBtn = e.target.closest("[data-lang]");
      if (langBtn) { switchLanguage(langBtn.getAttribute("data-lang")); return; }

      var footerSwitch = e.target.closest("#footerLangLink");
      if (footerSwitch) {
        e.preventDefault();
        switchLanguage(state.lang === "en" ? "ru" : "en");
        return;
      }

      var brandPill = e.target.closest(".brand-pill-link");
      if (brandPill) {
        trackEvent("brand_click", { brand: brandPill.getAttribute("data-nav-query") || brandPill.textContent.trim(), lang: state.lang });
      }

      if (IS_SINGLEFILE) {
        var navCat = e.target.closest("[data-nav-cat]");
        if (navCat) { e.preventDefault(); openSingleFileCatalog({ category: navCat.getAttribute("data-nav-cat") }); return; }
        var navQ = e.target.closest("[data-nav-query]");
        if (navQ) { e.preventDefault(); openSingleFileCatalog({ search: navQ.getAttribute("data-nav-query") }); return; }
        var megaAll = e.target.closest("[data-mega-all-link]");
        if (megaAll) { e.preventDefault(); openSingleFileCatalog({}); return; }
        var homeAnchor = e.target.closest("[data-home-link]");
        if (homeAnchor && state.activeView === "catalog") {
          e.preventDefault();
          openSingleFileHome(homeAnchor.getAttribute("data-home-hash") || "");
          return;
        }
      }

      var catTab = e.target.closest("[data-cat-tab]");
      if (catTab) {
        state.category = catTab.getAttribute("data-cat-tab");
        state.subcat = "all";
        state.page = 1;
        trackEvent("category_filter", { category: state.category, lang: state.lang });
        renderCatalogPage();
        return;
      }

      var supplyBtn = e.target.closest("[data-supply-type]");
      if (supplyBtn) {
        state.supplyType = supplyBtn.getAttribute("data-supply-type");
        state.page = 1;
        trackEvent("supply_filter", { supplyType: state.supplyType, category: state.category, lang: state.lang });
        renderCatalogResults();
        return;
      }

      var pageBtn = e.target.closest("[data-page]");
      if (pageBtn && !pageBtn.disabled) {
        var nextPage = parseInt(pageBtn.getAttribute("data-page"), 10);
        if (!isNaN(nextPage) && nextPage >= 1) {
          state.page = nextPage;
          renderCatalogResults();
          var ws = document.querySelector(".catalog-workspace");
          if (ws) ws.scrollIntoView({ behavior: "smooth" });
        }
        return;
      }

      var specBtn = e.target.closest("[data-open-spec]");
      if (specBtn) { openSpecDrawer(specBtn.getAttribute("data-open-spec")); return; }

      var copyPnBtn = e.target.closest("[data-copy-pn]");
      if (copyPnBtn) { copyPartForRfq(copyPnBtn.getAttribute("data-copy-pn")); return; }

      var certBtn = e.target.closest("[data-open-cert]");
      if (certBtn) { openCertLightbox(certBtn.getAttribute("data-open-cert")); return; }

      var docTab = e.target.closest("[data-doc-tab]");
      if (docTab) { state.docFilter = docTab.getAttribute("data-doc-tab"); renderDocs(); return; }

      var viewBtn = e.target.closest("[data-view]");
      if (viewBtn) { state.viewMode = viewBtn.getAttribute("data-view"); renderCatalogPage(); return; }

      if (e.target.closest("[data-mailto-email]")) {
        trackEvent("open_mailto", { partNumber: state.copiedPart || "", lang: state.lang });
        return;
      }

      if (e.target.closest("[data-copy-email]")) {
        trackEvent("copy_email", { lang: state.lang });
        copyText(DATA.siteConfig.email);
        return;
      }

      var pdfLink = e.target.closest("[data-pdf-dl]");
      if (pdfLink) {
        trackEvent("datasheet_download", { partNumber: pdfLink.getAttribute("data-pdf-dl") || "", lang: state.lang });
        return;
      }

      if (e.target.closest("[data-open-whatsapp]")) {
        trackEvent("open_whatsapp", { lang: state.lang });
        var waEl = e.target.closest("[data-open-whatsapp]");
        if (waEl.tagName !== "A") {
          var waCfg = DATA.siteConfig;
          if (waCfg.whatsappUrl) window.open(waCfg.whatsappUrl, "_blank", "noopener");
          else if (waCfg.whatsappDisplay) copyText(waCfg.whatsappDisplay);
        }
        return;
      }

      if (e.target.closest("[data-open-telegram]")) {
        trackEvent("open_telegram", { lang: state.lang });
        var cfg = DATA.siteConfig;
        if (cfg.telegramUrl) window.open(cfg.telegramUrl, "_blank", "noopener");
        else copyText(cfg.telegramHandle, t().toast.tbdChannel);
        return;
      }

      if (e.target.closest("#mobileFilterToggleBtn")) {
        var sb = document.getElementById("filterSidebar");
        if (sb) sb.classList.toggle("is-mobile-open");
        return;
      }
    });

    var homeFinderForm = document.getElementById("homeFinderForm");
    if (homeFinderForm) {
      homeFinderForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = document.getElementById("homeFinderInput");
        var q = input ? input.value.trim() : "";
        if (q) trackEvent("catalog_search", { query: q.slice(0, 60), source: "home", lang: state.lang });
        if (IS_SINGLEFILE) { openSingleFileCatalog({ search: q }); return; }
        location.href = catalogUrl({ q: q });
      });
    }

    var searchTimer = null;
    var searchTrackTimer = null;
    var searchInput = document.getElementById("catalogSearch");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.search = searchInput.value;
        state.page = 1;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderCatalogResults, 100);
        clearTimeout(searchTrackTimer);
        var qTrim = state.search.trim();
        if (qTrim.length >= 2) {
          searchTrackTimer = setTimeout(function () {
            trackEvent("catalog_search", { query: qTrim.slice(0, 60), source: "catalog", lang: state.lang });
          }, 900);
        }
      });
    }

    var subSel = document.getElementById("sidebarSubcatSelect");
    if (subSel) {
      subSel.addEventListener("change", function () {
        state.subcat = subSel.value;
        state.page = 1;
        renderCatalogResults();
      });
    }

    document.addEventListener("change", function (e) {
      var cb = e.target.closest("[data-attr-filter]");
      if (!cb) return;
      var id = cb.getAttribute("data-attr-filter");
      var idx = state.attributes.indexOf(id);
      if (cb.checked && idx === -1) state.attributes.push(id);
      if (!cb.checked && idx !== -1) state.attributes.splice(idx, 1);
      state.page = 1;
      renderCatalogResults();
    });

    var resetBtn = document.getElementById("catalogResetBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        state.search = "";
        state.category = "all";
        state.subcat = "all";
        state.supplyType = "all";
        state.attributes = [];
        state.page = 1;
        renderCatalogPage();
      });
    }

    var drawer = document.getElementById("specDrawer");
    if (drawer) drawer.addEventListener("click", function (e) { if (e.target === drawer) closeSpecDrawer(); });
    var lb = document.getElementById("certLightbox");
    if (lb) lb.addEventListener("click", function (e) { if (e.target === lb) closeCertLightbox(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeSpecDrawer(); closeCertLightbox(); }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    hydrateParamsFromUrl();
    renderAll();
    bindEvents();
    initHeroCanvas();
    initMobileMenu();
    initYandexMetrikaIfConfigured();
    setInterval(updateClocks, 1000);
  });
})();
