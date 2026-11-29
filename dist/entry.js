import { createLandingPage } from "./features/landing.js";
import { createLoginPage } from "./features/login.js";

const root = document.getElementById("app");
const landing = createLandingPage();
const login = createLoginPage(() => location.replace("#" + destination));
let destination = "home";
let panelLoaded = false;

async function route() {
  const hash = location.hash;
  const page = hash.slice(1);
  const publicPage = page === "login" ? login : (!page || page === "historia" || page === "experiencia") ? landing : null;
  if (publicPage) {
    if (panelLoaded) return location.reload();
    root.className = "public-site";
    root.innerHTML = publicPage.render();
    publicPage.bind(root);
    if (page === "historia" || page === "experiencia") document.getElementById("historia").scrollIntoView();
    else window.scrollTo(0, 0);
    return;
  }
  if (panelLoaded) return;
  destination = page;
  try {
    const session = await fetch("/api/session", { cache: "no-store" });
    if (hash !== location.hash) return;
    if (!session.ok || !(await session.json()).profile) {
      location.replace("#login");
      return;
    }
    if (hash !== location.hash) return;
    root.className = "";
    panelLoaded = true;
    await import("./app.js");
  } catch {
    if (hash !== location.hash) return;
    panelLoaded = false;
    root.innerHTML = '<main class="login-box surface"><h1>Painel indisponível</h1><p>Confira se o servidor da Damlu está em execução e recarregue a página.</p><a href="./">Voltar ao início</a></main>';
  }
}
window.addEventListener("hashchange", route);
route();
