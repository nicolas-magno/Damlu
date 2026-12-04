import { translate as t } from "./language.js";
import { createLandingPage } from "./features/landing.js";
import { createLoginPage } from "./features/login.js";
import { incidentsPage } from "./features/incidents.js";

const root = document.getElementById("app");
const landing = createLandingPage(() => {
  sessionStorage.setItem("damlu-login-destination", "simulation");
  location.hash = "#login";
});
const login = createLoginPage(() => {
  sessionStorage.removeItem("damlu-login-destination");
  location.replace("#" + destination);
});
const linaChatRoute = "home?lina=chat";
let destination = "home";
let panelLoaded = false;
let policyGuest = false;
let disposeLanding = () => {};

async function route() {
  disposeLanding();
  disposeLanding = () => {};
  const hash = location.hash;
  const page = hash.slice(1);
  const publicPage = page === "incidentes" ? incidentsPage : page === "login" ? login : (!page || page === "historia" || page === "experiencia") ? landing : null;
  if (publicPage) {
    if (panelLoaded) return location.reload();
    const savedDestination = sessionStorage.getItem("damlu-login-destination");
    if (page === "login" && ["simulation", "succession", linaChatRoute].includes(savedDestination)) {
      destination = savedDestination;
    } else if (publicPage === landing) {
      sessionStorage.removeItem("damlu-login-destination");
      destination = "home";
    }
    root.removeAttribute("aria-busy");
    root.className = "public-site";
    root.innerHTML = publicPage.render();
    const cleanup = publicPage.bind(root);
    if (typeof cleanup === 'function') disposeLanding = cleanup;
    if (page === "historia" || page === "experiencia") document.getElementById("historia").scrollIntoView();
    else window.scrollTo(0, 0);
    return;
  }
  const complianceDemo = /^compliance(?:[/?]|$)/.test(page);
  if (panelLoaded) {
    if (policyGuest && !complianceDemo) location.reload();
    return;
  }
  destination = page;
  document.documentElement.lang = t("pt-BR", "en-US");
  root.setAttribute("aria-busy", "true");
  root.innerHTML = `<main class="entry-loading surface"><p role="status">${t("Carregando a conta global…", "Loading your global account…")}</p><div class="entry-skeleton" aria-hidden="true"></div></main>`;
  try {
    const session = await fetch("/api/session", { cache: "no-store" }).catch(error => {
      if (!complianceDemo) throw error;
    });
    if (hash !== location.hash) return;
    const result = session?.ok ? await session.json() : null;
    if (!result?.profile && !complianceDemo) {
      if (page === linaChatRoute || page === "succession") sessionStorage.setItem("damlu-login-destination", page);
      location.replace("#login");
      return;
    }
    if (hash !== location.hash) return;
    root.className = "";
    panelLoaded = true;
    const { startInvestorApp } = await import("./app.js");
    policyGuest = !result?.profile;
    startInvestorApp(result?.profile ?? {email:"demo-compliance@damlu.example",walletId:"public-compliance",role:"investor"}, {policyGuest});
    root.removeAttribute("aria-busy");
  } catch {
    if (hash !== location.hash) return;
    panelLoaded = false;
    root.removeAttribute("aria-busy");
    root.innerHTML = `<main class="login-box surface"><h1>${t("Painel indisponível", "Dashboard unavailable")}</h1><p>${t("Confira se o servidor da Damlu está em execução e recarregue a página.", "Check that the Damlu server is running and reload the page.")}</p><a href="./">${t("Voltar ao início", "Back to home")}</a></main>`;
  }
}
window.addEventListener("hashchange", route);
route();
