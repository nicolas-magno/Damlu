import { createPanelMenu } from "./features/panel-menu.js";
import { installLinaPresence, linaPanel } from "./lina-presence.js";

import { createEducationPage } from "./features/education.js";
import { createStatementPage } from "./features/statement.js";
import { createHomePage } from "./features/home.js";
import { createSimulationPage } from "./features/simulation.js";
import { createOnboardingPage } from "./features/onboarding.js";
import { createTokenPage } from "./features/token.js";
import { createSuccessionPage } from "./features/succession.js";
import { createCompliancePage } from "./features/compliance.js";
import { createPixPage } from "./features/pix.js";
import { createMarketPage } from "./features/market.js";
import { createTrustPage } from "./features/trust.js";
const $ = (s) => document.querySelector(s);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pages = [
  ["home", "Visão geral", "Overview", "◈"],
  ["education", "Aprender", "Learn", "✦"],
  ["simulation", "Simular", "Simulate", "↗"],
  ["statement", "Extrato", "Statement", "▤"],
  ["onboarding", "Cadastro", "Onboarding", "▣"],
  ["token", "Minha cota", "My share", "◇"],
  ["succession", "Sucessão", "Succession", "♧"],
  ["compliance", "Regras claras", "Clear rules", "✓"],
  ["pix", "Pix à cota", "Pix to share", "⇢"],
  ["market", "Mercado", "Marketplace", "⇄"],
  ["trust", "Confiança", "Trust", "◎"]
];
const state = {
  page: location.hash.slice(1) || "home",
  lang: localStorage.getItem("damlu-lang") === "en" ? "en" : "pt"
};
installLinaPresence(() => state.lang);

const T = (pt, en) => state.lang === "pt" ? pt : en;
const fmt = (value, currency = "BRL") => new Intl.NumberFormat(state.lang === "pt" ? "pt-BR" : "en-US", { style: "currency", currency }).format(value);
const nfmt = (n) => new Intl.NumberFormat(state.lang === "pt" ? "pt-BR" : "en-US").format(n);
const navName = (p) => state.lang === "pt" ? p[1] : p[2];
const image = (pose) => `./assets/lina-${pose}.webp`;

function heading(kicker, title, description, pose = "explicando") {
  return `<div class="page-header"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${description}</p></div><img class="page-lina" src="${image(pose)}" alt="Lina"></div>`;
}

function toast(message) {
  document.querySelector(".toast")?.remove();
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.append(node);
  setTimeout(() => node.remove(), 3500);
}

const context = { app: state, $, T, fmt, nfmt, image, heading, esc, toast, shell };
const education = createEducationPage(context);
const statement = createStatementPage(context);
const screens = {
  home: createHomePage({
    ...context,
    pages,
    navName,
    latestStatement: statement.latestStatement,
    completedLessons: education.completedLessons
  }),
  education,
  statement,
  simulation: createSimulationPage(context),
  onboarding: createOnboardingPage(context),
  token: createTokenPage(context),
  succession: createSuccessionPage(context),
  compliance: createCompliancePage(context),
  pix: createPixPage(context),
  market: createMarketPage(context),
  trust: createTrustPage(context)
};

const panelMenu = createPanelMenu();
let lastScreen;

function shell() {
  screens.simulation.beforeRender();
  const active = pages.some((p) => p[0] === state.page) ? state.page : "home";
  state.page = active;
  window.__linaContext = { screen: active, data: screens[active].contextData?.() ?? {} };
  const groups = [
    { title: T("Visão geral", "Overview"), items: ["home", "statement", "education"] },
    { title: T("Investir", "Invest"), items: ["simulation", "onboarding", "pix", "token", "market"] },
    { title: T("Planejar e proteger", "Plan and protect"), items: ["succession", "compliance", "trust"] }
  ];
  const nav = groups.map((g) => `<div class="side-group-title">${g.title}</div>${g.items.map((id) => {
    const p = pages.find((x) => x[0] === id);
    return `<button aria-label="${navName(p)}" class="nav-btn ${active === id ? "active" : ""}" data-page="${id}"><span class="nav-symbol" aria-hidden="true">${p[3]}</span><span class="label">${navName(p)}</span></button>`;
  }).join("")}`).join("");
  $("#app").innerHTML = `<div class="app-shell"><header class="topbar"><div class="panel-heading"><button type="button" class="panel-toggle" aria-controls="panel-sidebar" aria-label="${T("Menu de navegação", "Navigation menu")}"><span class="menu-icon" aria-hidden="true"><span></span></span></button><a href="#home" class="panel-brand" data-page="home" aria-label="Damlu"><img src="./favicon.svg" alt="">damlu.</a><div class="crumb"> <strong>${navName(pages.find((p) => p[0] === active))}</strong></div></div><div class="top-actions"><div class="locale" role="group" aria-label="Language"><button data-lang="pt" class="${state.lang === "pt" ? "active" : ""}">PT</button><button data-lang="en" class="${state.lang === "en" ? "active" : ""}">EN</button></div><span class="avatar-mini" aria-hidden="true">D</span></div></header><div class="panel-shade" aria-hidden="true"></div><aside class="sidebar" id="panel-sidebar"><nav aria-label="${T("Navegação principal", "Main navigation")}">${nav}</nav><div class="side-foot"><b>${T("Ambiente de aprendizagem", "Learning environment")}</b><br>${T("Dados fictícios e operações simuladas", "Fictional data and simulated operations")}</div></aside><main class="main"><div class="content">${linaPanel}${screens[active].render()}<div class="footer-note">Damlu · ${T("Ambiente educativo com dados fictícios. Não é oferta nem recomendação de investimento.", "Educational environment with fictional data. Not an investment offer or advice.")}</div></div></main></div>${education.renderWidget()}`;
  panelMenu.bind($(".app-shell"));
  const screenKey = active + "-" + state.lang;
  if (screenKey !== lastScreen) {
    lastScreen = screenKey;
    window.__lina.dismiss();
    if (screens[active].onEnter) screens[active].onEnter();
    else {
      const header = $(".page-header");
      const message = header?.querySelector("p")?.textContent;
      const pose = header?.querySelector("img")?.src.match(/lina-([a-z-]+)\.webp/)?.[1];
      if (message) window.__lina.say(pose, message, message);
    }
  }

  screens[active].afterRender?.();

}

function navigate(page) {
  state.page = page;
  location.hash = page;
  shell();
  scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", (e) => {
  const el = e.target.closest("button, [data-page], [data-lang]");
  if (!el) return;
  if (el.dataset.page) {
    navigate(el.dataset.page);
    return;
  }
  if (el.dataset.lang) {
    state.lang = el.dataset.lang;
    localStorage.setItem("damlu-lang", state.lang);
    document.documentElement.lang = state.lang === "pt" ? "pt-BR" : "en";
    shell();
    screens.token.loadEvents();
    return;
  }
  if (el.closest("#lina-widget") || el.dataset.action === "open-lina-voice") {
    education.onClick(el);
    return;
  }
  screens[state.page].onClick?.(el);
});

document.addEventListener("input", (e) => screens[state.page].onInput?.(e));
document.addEventListener("change", (e) => screens[state.page].onChange?.(e));

document.addEventListener("submit", (e) => screens[state.page].onSubmit?.(e));
window.addEventListener("hashchange", () => {
  const page = location.hash.slice(1) || "home";
  if (page !== state.page) {
    state.page = page;
    shell();
  }
});
document.documentElement.lang = state.lang === "pt" ? "pt-BR" : "en";
shell();
screens.token.loadEvents();
screens.succession.init();
screens.trust.init();
screens.pix.init();
