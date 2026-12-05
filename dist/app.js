import { preferredLanguage } from "./language.js";
import { pages, renderFeatureSearch, bindFeatureSearch } from "./features/feature-search.js";
import { currencies } from "./currency.js";
import { createPanelMenu } from "./features/panel-menu.js";
import { bindLinaGuidance, installLinaPresence, installLinaPortrait, renderLinaHelp } from "./lina-presence.js";
import { createInvestorStore } from "./investor-store.js";
import { updateFragment } from "./render-fragment.js";
import { createLearningSync } from "./learning-sync.js";

import { createEducationPage } from "./features/education.js";
import { createAdvisorPage } from "./features/advisor.js";
import { createStatementPage } from "./features/statement.js";
import { createHomePage } from "./features/home.js";
import { createSimulationPage } from "./features/simulation.js";
import { createOnboardingPage } from "./features/onboarding.js";
import { createTokenPage } from "./features/token.js";
import { createSuccessionPage } from "./features/succession.js";
import { createCompliancePage, POLICY_DOCUMENTS as policyLibrary } from "./features/compliance.js";
import { createPixPage } from "./features/pix.js";
import { createMarketPage } from "./features/market.js";
import { createTrustPage } from "./features/trust.js";
import { ASSETS, createAssetsPage } from "./features/assets.js";

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g,
  char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
const areas = [
  { id: "home", icon: "◈", names: ["Início", "Home"], pages: ["home"] },
  { id: "pix", icon: "↗", names: ["Investir", "Invest"], pages: ["pix", "simulation", "assets"] },
  { id: "token", icon: "◇", names: ["Carteira", "Wallet"], pages: ["token", "market"] },
  { id: "statement", icon: "▤", names: ["Extrato", "Statement"], pages: ["statement", "advisor"] },
  { id: "onboarding", icon: "✓", names: ["Planejar e proteger", "Plan and protect"], pages: ["onboarding", "succession", "trust"] },
  { id: "education", icon: "✦", names: ["Aprender", "Learn"], pages: ["education", "compliance"] }
];


const image = pose => "./assets/lina-" + pose + ".webp";

export async function startInvestorApp(profile,{policyGuest=false} = {}) {
  const investor = createInvestorStore(profile, { storage: window.localStorage });
  const state = { page: "home", lang: preferredLanguage() };
  const T = (pt, en) => state.lang === "pt" ? pt : en;
  const locale = () => T("pt-BR", "en-US");
  let frame = null;
  let activeRoute = null;
  let expandedArea = null;
  let paintedLanguage = null;
  const noticeKey = "damlu-notice-seen:" + profile.walletId;
  let lastSeenNotice = sessionStorage.getItem(noticeKey);
  let lastDialogTrigger = null;
  let flash = [];
  let preparedPrefs = investor.get().prefs;

  const navName = page => T(page[1],page[2]);
  const fmtRaw = (value, currency = "BRL") => new Intl.NumberFormat(locale(), { style:"currency", currency }).format(value);
  const fmt = (value, currency = "BRL") => preparedPrefs.private ? "••••" : fmtRaw(value, currency);
  const nfmt = value => preparedPrefs.private ? "••••" : new Intl.NumberFormat(locale()).format(value);

  function heading(kicker, title, description) {
    return `<header class="page-header investor-page-header"><div><p class="eyebrow">${kicker}</p><h1 tabindex="-1">${title}</h1><p>${description}</p></div></header>`;
  }

  function paintFlash() {
    const host = $("#investor-flash");
    if (!host) return;
    const message = flash[0];
    updateFragment(host, message
      ? `<div class="investor-flash"><p role="status">${esc(message)}</p><button class="investor-icon" type="button" data-action="clear-flash" aria-label="${T("Dispensar aviso", "Dismiss notice")}">×</button></div>` : "");
  }

  function toast(message) {
    if (message && flash.at(-1) !== message) flash.push(message);
    flash = flash.slice(-8);
    paintFlash();
  }

  function linaFeedback(kind, pt, en = pt) {
    const success = kind === "success";
    presence.say(success ? "comemorando" : "alerta", pt, en, {
      spot: "corner", reveal: !success, repeat: success, duration: success ? 2800 : 0
    });
  }

  const context = { app: state, investor, $, T, fmt, fmtMoney: fmt, fmtRaw, nfmt, image, heading, esc, toast, shell, navigate, paintWidget, linaFeedback,
    linaHelp: topic => renderLinaHelp(topic, { T, esc, image }) };
  let education;
  const learningSync = policyGuest ? null : createLearningSync({ account: profile.walletId, storage: window.localStorage,
    onStatus: () => education?.paintSyncStatus(), onRemote: () => education?.refreshLearning() });
  await learningSync?.refresh();
  education = createEducationPage({ ...context, statementAnswer: (question, lang) => statement.statementQuestion(question, lang),
    learningAccount: profile.walletId, learningStorage: learningSync?.storage ?? window.localStorage, learningSync });
  const statement = createStatementPage(context);
  const market = createMarketPage(context);
  const screens = {
    home: createHomePage({ ...context, pages: pages.filter(page => page[0] !== "sandbox"), navName, latestStatement: statement.latestStatement, learningProgress: education.learningProgress }),
    education, statement, market,
    advisor: createAdvisorPage(context),
    simulation: createSimulationPage(context),
    assets: createAssetsPage(context),
    onboarding: createOnboardingPage(context),
    token: createTokenPage(context),
    succession: createSuccessionPage(context),
    compliance: createCompliancePage(context),
    pix: createPixPage(context),
    trust: createTrustPage(context),
    sandbox: {
      render: renderSandbox,
      onClick(control) {
        if (control.dataset.action?.startsWith("kyc-")) screens.onboarding.onClick?.(control);
        else if (control.dataset.action?.startsWith("token-")) screens.token.onClick?.(control);
        else market.onClick?.(control);
      },
      onChange(event) { screens.token.onChange?.(event); },
      afterRender() { market.afterRender?.(); screens.token.afterRender?.(); }
    }
  };
  const panelMenu = createPanelMenu();

  let syncPortrait;
  let resetGuidance;
  let learningFooter;
  const footerResize = new ResizeObserver(entries => {
    $("#lina-root")?.style.setProperty("--lina-feedback-height", entries[0].target.offsetHeight + "px");
  });
  function paintWidget() {
    const root = $("#lina-root");
    if (root) {
      const footer = $(".learn-session-footer[data-feedback]");
      if (footer !== learningFooter) {
        footerResize.disconnect();
        learningFooter = footer;
        root.style.setProperty("--lina-feedback-height", (footer?.offsetHeight ?? 0) + "px");
        if (footer) footerResize.observe(footer);
      }
      const area = getArea(state.page);
      updateFragment(root, education.renderWidget(presence.hint, area ? T(...area.names) : "", Boolean(presence.guidance?.isConnected)));
      syncPortrait?.();
    }
  }
  const presence = installLinaPresence(() => state.lang, paintWidget);

  function getArea(page) {
    return areas.find(area => area.pages.includes(page));
  }

  function currentRoute() {
    const hash = location.hash.slice(1) || "home";
    const questionMark = hash.indexOf("?");
    const path = questionMark < 0 ? hash : hash.slice(0, questionMark);
    const params = new URLSearchParams(questionMark < 0 ? "" : hash.slice(questionMark + 1));
    const [id, segment, detail] = path.split("/");
    const mode = id === "assets" && segment === "sell" ? detail : segment;
    const route = { page: policyGuest ? "compliance" : Object.hasOwn(screens, id) ? id : "home", mode: null, selection: null };
    if (id === "simulation") {
      if (segment === "cambio") route.selection = segment;
      route.brl = params.get("brl");
      route.scenario = params.get("cenario");
    }
    if (id === "compliance") route.clause = params.get("clause") ?? "";
    if (id === "assets" && segment === "sell") route.mode = "sell";
    if (id === "assets" && ASSETS.some(asset => asset.id === mode) ||
        id === "compliance" && policyLibrary.some(doc => doc.id === mode)) route.selection = mode;
    return route;
  }

  function routeChanged(route) {
    return ["page", "mode", "selection", "clause", "brl", "scenario"].some(key => activeRoute?.[key] !== route[key]);
  }

  function renderSandbox() {
    const prefs = investor.get().prefs;
    return heading(T("DEMONSTRAÇÃO","DEMONSTRATION"),T("Laboratório de cenários","Scenario sandbox"),
      T("Explore bloqueios e exceções em cenários separados da sua conta global.", "Explore blocks and exceptions in scenarios separate from the global account."), "comparando")
      + `<section class="surface sandbox-intro"><label class="investor-switch"><input id="investor-sandbox" type="checkbox" ${prefs.sandbox ? "checked" : ""}>
        <span>${T("Exibir cenários de teste nas telas da jornada", "Show test scenarios in journey screens")}</span></label>
        <div class="button-row">${[["onboarding","Simular revisão cadastral","Simulate registration review"],["pix","Testar uma cobrança","Test a charge"],["trust","Inspecionar evidências","Inspect evidence"]].map(([id,pt,en]) => `<button type="button" class="btn outline" data-page="${id}">${T(pt,en)}</button>`).join("")}</div>
      </section>` + (market.renderSandbox?.() ?? "") + (screens.onboarding.renderSandbox?.() ?? "") + (screens.token.renderSandbox?.() ?? "");
  }

  function mount() {
    $("#app").insertAdjacentHTML("beforeend", `<div class="app-shell investor-shell">
      <a class="visually-hidden-focusable" href="#investor-main" data-action="investor-skip">${T("Pular para o conteúdo","Skip to content")}</a>
      <header class="topbar"><div class="panel-heading">
        <button type="button" class="panel-toggle" aria-controls="panel-sidebar" aria-label="${T("Menu de navegação","Navigation menu")}"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
        <a href="#home" class="panel-brand" data-page="home" aria-label="Damlu"><img src="./favicon.svg" alt="">damlu.</a>
        <div id="investor-crumb" class="crumb"></div></div>
        <div id="investor-controls" class="top-actions"></div>
      </header>
      <div class="panel-shade" aria-hidden="true"></div>
      <aside class="sidebar" id="panel-sidebar"><nav id="investor-nav"></nav><div id="investor-side-foot" class="side-foot"></div></aside>
      <main class="main" id="investor-main" tabindex="-1"><div class="content">
        <div id="investor-flash"></div><div id="investor-screen"></div><div id="investor-footer" class="footer-note"></div>
      </div></main>
    </div>
    <nav id="investor-mobile" class="mobile-nav investor-mobile"></nav><div id="lina-root"></div>
    <dialog id="investor-account" class="bridge-dialog investor-dialog" aria-labelledby="investor-account-title"></dialog>
    <dialog id="investor-notices" class="bridge-dialog investor-dialog" aria-labelledby="investor-notices-title"></dialog>`);
    syncPortrait = installLinaPortrait($("#lina-root"), presence);
    resetGuidance = bindLinaGuidance($("#investor-screen"), presence);
    $("#investor-screen").addEventListener("invalid", event => {
      const control = event.target;
      if (!control.validationMessage) return;
      linaFeedback("error", "Confira o campo destacado para continuar.", "Review the highlighted field to continue.");
    }, true);
    panelMenu.bind($(".app-shell"));
    bindFeatureSearch($(".app-shell"), T);
    for (const dialog of document.querySelectorAll(".investor-dialog")) {
      dialog.addEventListener("close", () => {
        if (!document.querySelector(".investor-dialog[open]") && lastDialogTrigger?.isConnected) lastDialogTrigger.focus();
      });
    }
  }

  function areaButton(area, current, mobile = false) {
    const selected = area.id === current?.id;
    const grouped = area.pages.length > 1;
    const open = area.id === expandedArea;
    const label = area.id === "statement" && !mobile ? T("Extrato e impostos", "Statement and tax") : T(...area.names);
    const attributes = grouped
      ? `data-action="investor-section" data-section="${area.id}" aria-expanded="${open && (!mobile || panelMenu.isDrawerOpen())}"
         aria-controls="${mobile ? "panel-sidebar" : "investor-nav-" + area.id}"`
      : `data-page="${area.id}" ${selected ? 'aria-current="page"' : ""}`;
    return `<button type="button" class="${mobile ? "" : "nav-btn"} ${selected ? "active" : ""}" ${attributes}>
      <b class="nav-symbol" aria-hidden="true">${area.icon}</b><span class="label">${label}</span>
      ${grouped && !mobile ? '<span class="investor-nav-caret" aria-hidden="true"></span>' : ""}</button>`;
  }

  function sidebarArea(area, current) {
    const button = areaButton(area, current);
    if (area.pages.length === 1) return button;
    return `<div class="investor-nav-group" data-key="nav-${area.id}">${button}
      <ul id="investor-nav-${area.id}" class="investor-nav-children" ${expandedArea === area.id ? "" : "hidden"}>
        ${area.pages.map(id => `<li><a href="#${id}" data-page="${id}" ${state.page === id ? 'aria-current="page"' : ""}>
          ${navName(pages.find(page => page[0] === id))}</a></li>`).join("")}
      </ul>
    </div>`;
  }

  function paintChrome(model) {
    const { prefs, notices } = model;
    const current = getArea(state.page);
    const lastSeenIndex = notices.findIndex(item => item.id === lastSeenNotice);
    const unread = lastSeenIndex === -1 ? notices.length : lastSeenIndex;
    const privacyLabel = prefs.private ? T("Mostrar valores", "Show amounts") : T("Ocultar valores", "Hide amounts");
    $(".panel-toggle").setAttribute("aria-label",T("Menu de navegação","Navigation menu"));
    $(".visually-hidden-focusable").textContent = T("Pular para o conteúdo","Skip to content");
    $("#investor-nav").setAttribute("aria-label",T("Navegação principal","Main navigation"));
    $("#investor-mobile").setAttribute("aria-label",T("Navegação móvel","Mobile navigation"));
    updateFragment($("#investor-crumb"), `<strong>${current ? T(...current.names) : T("Laboratório","Sandbox")}</strong>`);
    updateFragment($("#investor-controls"), `${policyGuest ? "" : renderFeatureSearch(T)}
      <select id="investor-currency" aria-label="${T("Moeda base","Base currency")}">${currencies.map(code => `<option value="${code}" ${code === prefs.currency ? "selected" : ""}>${code}</option>`).join("")}</select>
      <button class="investor-icon" type="button" data-action="investor-private" aria-label="${privacyLabel}" title="${privacyLabel}" aria-pressed="${prefs.private}"><span class="privacy-icon ${prefs.private ? "private" : ""}" aria-hidden="true"></span></button>
      <button class="investor-icon" type="button" data-action="investor-notices" aria-label="${T("Notificações","Notifications")}${unread ? " · " + unread : ""}" title="${T("Notificações","Notifications")}"><span aria-hidden="true">♧</span>${unread ? `<sup>${unread}</sup>` : ""}</button>
      <div class="locale investor-locale" role="group" aria-label="${T("Idioma","Language")}"><button type="button" data-lang="pt" aria-pressed="${state.lang === "pt"}" class="${state.lang === "pt" ? "active" : ""}">PT</button><button type="button" data-lang="en" aria-pressed="${state.lang === "en"}" class="${state.lang === "en" ? "active" : ""}">EN</button></div>
      <button class="avatar-mini investor-icon" type="button" data-action="investor-account" aria-label="${T("Menu da conta","Account menu")}" title="${T("Menu da conta","Account menu")}">${esc(profile.email[0]?.toUpperCase() ?? "D")}</button>`);
    updateFragment($("#investor-nav"), areas.map(area => sidebarArea(area, current)).join(""));
    updateFragment($("#investor-side-foot"), `<strong>${T("Conta demonstrativa","Demo account")}</strong><br>${T("Operações com valores fictícios","Operations use fictional values")}`);
    updateFragment($("#investor-mobile"), areas.slice(0,4).map(area => areaButton(area, current, true)).join("")
      + `<button type="button" data-action="investor-more" aria-controls="panel-sidebar"><b class="nav-symbol" aria-hidden="true">☰</b><span>${T("Mais","More")}</span></button>`);
    $("#investor-footer").textContent = "Damlu · " + T("Ambiente fictício. Nenhuma operação tem efeito financeiro real.", "Fictional environment. Operations have no real financial effect.");
  }

  function paintAccount() {
    const { kyc } = investor.get();
    const labels = {
      pending:T("Pendente","Pending"), draft:T("Rascunho","Draft"),
      review:T("Em revisão","Under review"), rejected:T("Ajustes necessários","Changes required"),
      approved:T("Verificado","Verified")
    };
    updateFragment($("#investor-account"), `<div class="investor-dialog-head"><h2 id="investor-account-title">${T("Sua conta","Your account")}</h2>${closeButton()}</div>
      <p class="investor-account-id">${esc(profile.email)}</p>
      <p>${T("Cadastro","Verification")} <strong>${labels[kyc.status] ?? labels.pending}</strong></p>
      <div class="locale account-language" role="group" aria-label="${T("Idioma","Language")}"><button type="button" data-lang="pt" aria-pressed="${state.lang === "pt"}" class="${state.lang === "pt" ? "active" : ""}">PT</button><button type="button" data-lang="en" aria-pressed="${state.lang === "en"}" class="${state.lang === "en" ? "active" : ""}">EN</button></div>
      <div class="investor-account-links">
        <button type="button" class="btn outline" data-page="onboarding">${T("Perfil e cadastro","Profile and verification")}</button>
        <button type="button" class="btn outline" data-page="trust">${T("Segurança","Security")}</button>
        <button type="button" class="btn outline" data-page="sandbox">${T("Laboratório de cenários","Scenario sandbox")}</button>
        <button type="button" class="btn outline" data-action="investor-logout">${T("Trocar de conta / sair","Switch account / sign out")}</button>
      </div><p id="investor-logout-status" role="status"></p>`);
  }

  function closeButton() {
    return `<form method="dialog"><button type="submit" class="investor-icon" aria-label="${T("Fechar","Close")}">×</button></form>`;
  }

  function paintNotices() {
    const { notices } = investor.get();
    updateFragment($("#investor-notices"), `<div class="investor-dialog-head"><h2 id="investor-notices-title">${T("Notificações","Notifications")}</h2>${closeButton()}</div>
      ${notices.length ? `<ul class="investor-notice-list">${notices.map(item =>
        `<li><strong>${esc(T(item.label, item.labelEn ?? item.label))}</strong><time datetime="${esc(item.at)}">${esc(new Date(item.at).toLocaleString(locale()))}</time></li>`).join("")}</ul>` :
        `<p>${T("As atualizações das suas operações aparecem aqui.","Updates about your operations appear here.")}</p>`}`);
  }

  function openDialog(id, trigger) {
    lastDialogTrigger = trigger;
    const dialog = $("#investor-" + id);
    if (id === "account") paintAccount();
    if (id === "notices") {
      lastSeenNotice = investor.get().notices[0]?.id ?? null;
      if (lastSeenNotice) sessionStorage.setItem(noticeKey, lastSeenNotice);
      paintNotices();
      paintChrome(investor.get());
    }
    if (!dialog.open) dialog.showModal();
  }

  function shell() {
    if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
    const route = currentRoute();
    const moved = routeChanged(route);
    const localeChanged = paintedLanguage !== state.lang;
    if (moved) screens[state.page]?.beforeRender?.();
    if (activeRoute && activeRoute.page !== route.page) screens[state.page]?.onLeave?.();
    state.page = route.page;
    education.onRoute(route.page);
    state.mode = route.mode;
    const screen = screens[route.page];
    if (moved) {
      if (activeRoute?.page !== route.page || activeRoute?.mode !== route.mode) screen.openMode?.(route.mode);
      screen.openRoute?.(route);
      if (route.page === "assets") screen.openAsset?.(route.selection);
      if (route.selection && route.page === "compliance") screen.openDocument?.(route.selection,route.clause);
    }
    const model = investor.get();
    preparedPrefs = model.prefs;
    const first = activeRoute === null;
    if (first) { $("#app").replaceChildren(); mount(); }
    if (moved) {
      expandedArea = getArea(route.page)?.id ?? null;
      activeRoute = route;
      resetGuidance();
      if (!presence.consumeTourStep()) presence.dismiss();
      panelMenu.closeDrawer();
    }
    paintedLanguage = state.lang;
    if (moved || localeChanged) document.documentElement.lang = locale();
    paintChrome(model);
    const chrome = $(".app-shell");
    chrome.toggleAttribute("data-learning-focus", Boolean(screen.focusActive?.()));
    chrome.toggleAttribute("data-learning-session", Boolean(screen.inLearningSession?.()));
    chrome.toggleAttribute("data-learning-lab", Boolean(screen.labActive?.()));
    if (model.storageFailed && !flash.includes(T("O armazenamento local está indisponível. Mantenha a página aberta para preservar o rascunho desta sessão.","Local storage is unavailable. Keep the page open to retain this session’s draft."))) {
      toast(T("O armazenamento local está indisponível. Mantenha a página aberta para preservar o rascunho desta sessão.","Local storage is unavailable. Keep the page open to retain this session’s draft."));
    }
    window.__linaContext = { screen: route.page, data: model.prefs.private ? {} : screen.contextData?.() ?? {} };
    updateFragment($("#investor-screen"), screen.render(), moved);
    paintWidget();
    if (moved || localeChanged) screen.onEnter?.(route);
    screen.afterRender?.();
    if ($("#investor-account").open) paintAccount();
    if ($("#investor-notices").open) paintNotices();
  }

  function closeDialogs() {
    lastDialogTrigger = null;
    for (const dialog of document.querySelectorAll(".investor-dialog[open]")) dialog.close();
  }

  function navigate(page, mode, selection) {
    const hash = "#" + page + (mode === "sell" ? "/sell" : "") + (selection ? "/" + selection : "");
    if (location.hash !== hash) location.hash = hash;
    closeDialogs();
    panelMenu.closeDrawer();
    shell();
    const target = selection && page === "compliance" ? $("#policy-document") :
      selection && page === "assets" ? $("#asset-detail-title") : null;
    if (target) target.scrollIntoView({block:"nearest",behavior:"instant"});
    else window.scrollTo({ top: 0, behavior: "instant" });
    const heading = target ?? $("#investor-screen h1") ?? $("#investor-main");
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex","-1");
    heading.focus({preventScroll:true});
  }

  async function logout(button) {
    const status = $("#investor-logout-status");
    button.disabled = true;
    status.textContent = T("Encerrando sessão…","Signing out…");
    try {
      const response = await fetch("/api/auth/logout", {method:"POST",credentials:"same-origin"});
      if (!response.ok) throw new Error("logout");
      window.location.replace("./?session=ended#login");
    } catch {
      status.textContent = T("A sessão continua aberta. Confira a conexão e tente novamente.","The session is still open. Check your connection and retry.");
      button.disabled = false;
    }
  }

  document.addEventListener("click", event => {
    const control = event.target.closest("button,[data-page],[data-lang],[data-action]");
    if (!control) return;
    if (control.dataset.page) {
      event.preventDefault();
      if (control.classList.contains("lina-tour-link")) {
        const areaInfo = education.getAreaGuide?.(control.dataset.page);
        if (areaInfo) window.__lina.prepareTourStep?.(areaInfo[3], areaInfo[4]);
      }
      const selection = control.dataset.selection ?? (control.dataset.page === "simulation" &&
        (control.closest(".portfolio-actions") || (state.page === "pix" && control.closest("#investor-screen"))) ? "cambio" : undefined);
      navigate(control.dataset.page, control.dataset.assetSide, selection);
      return;
    }
    if (control.dataset.lang) {
      state.lang = control.dataset.lang;
      localStorage.setItem("damlu-lang", state.lang);
      shell();
      return;
    }
    const action = control.dataset.action;
    if (["investor-account","investor-notices"].includes(action)) openDialog(action.slice(9), control);
    else if (action === "investor-more") panelMenu.openDrawer(control);
    else if (action === "investor-section") {
      const { section } = control.dataset;
      if (control.closest("#investor-mobile")) {
        expandedArea = section;
        panelMenu.openDrawer(control, section);
        paintChrome(investor.get());
      } else {
        expandedArea = expandedArea === section ? null : section;
        paintChrome(investor.get());
      }
    }
    else if (action === "investor-skip") { event.preventDefault(); $("#investor-main").focus(); }
    else if (action === "investor-private") investor.setPreference("private", !investor.get().prefs.private);
    else if (action === "investor-logout") logout(control);
    else if (action === "clear-flash") { flash.shift(); paintFlash(); }
    else if (action === "lina-dismiss-context") window.__lina.dismiss();
    else if (control.closest("#lina-widget, #lina-dock") || action === "open-lina") education.onClick(control);
    else screens[state.page].onClick?.(control,event);
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (event.target.closest?.('details[id^="lina-help-"][open]')) {
      const help = event.target.closest('details[id^="lina-help-"][open]');
      event.preventDefault();
      event.stopPropagation();
      help.open = false;
      help.querySelector("summary").focus();
    }
  }, true);

  document.addEventListener("input", event => {
    screens[state.page].onInput?.(event);
  });
  document.addEventListener("change", event => {
    if (event.target.id === "investor-currency") investor.setPreference("currency",event.target.value);
    else if (event.target.id === "investor-sandbox") investor.setPreference("sandbox",event.target.checked);
    else screens[state.page].onChange?.(event);
  });
  document.addEventListener("submit", event => {
    if (!event.target.closest(".investor-dialog")) screens[state.page].onSubmit?.(event);
  });
  function openLinkedChat() {
    if (location.hash !== "#home?lina=chat") return;
    history.replaceState(history.state, "", "#home");
    education.openChat();
  }

  window.addEventListener("pagehide", education.stopVoice);
  window.addEventListener("pagehide", () => void learningSync?.flush());
  window.addEventListener("online", () => void learningSync?.refresh());
  window.addEventListener("focus", () => void learningSync?.refresh());
  window.addEventListener("hashchange", () => {
    if (["", "#login", "#historia", "#experiencia"].includes(location.hash)) return;
    const route = currentRoute();
    if (routeChanged(route)) {
      closeDialogs();
      shell();
      if (route.clause) $("#policy-clause")?.focus();
      else window.scrollTo({top:0,behavior:"instant"});
    }
    openLinkedChat();
  });
  investor.subscribe(() => { if (frame === null) frame = requestAnimationFrame(shell); });
  shell();
  openLinkedChat();
  if (!policyGuest) {
    screens.token.loadEvents?.();
    if (/^herdeir[ao]-.*@damlu\.example$/.test(profile.email)) screens.succession.onEnter?.();
    screens.trust.init?.();
    screens.pix.init?.();
  }
}
