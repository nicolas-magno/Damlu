import { linaTrailName } from "../education-copy.js";

export const pages = [
  ["home","Portfólio","Portfolio","◈"],
  ["pix","Depositar com Pix","Deposit via Pix","⇢"],
  ["simulation","Simulador de cotas","Share simulator","↗"],
  ["assets","Explorar ativos","Explore assets","◇"],
  ["token","Minhas cotas","My shares","◇"],
  ["market","Mercado secundário","Secondary market","⇄"],
  ["statement","Extrato e impostos","Statement and tax","▤"],
  ["advisor","Painel do assessor","Advisor dashboard","▤"],
  ["onboarding","Cadastro","Verification","▣"],
  ["succession","Sucessão","Succession","♧"],
  ["trust","Segurança","Security","◎"],
  ["education",...linaTrailName,"✦"],
  ["compliance","Documentos e ajuda","Documents and help","✓"],
  ["sandbox","Laboratório","Sandbox","⚙"]
];

const destinations = [...pages,
  ["simulation/cambio", "Câmbio e conversão de moedas", "Currency exchange"],
  ["home?lina=chat", "Chat e voz com a Lina", "Lina chat and voice"]
];
export const isFeatureRoute = route => destinations.some(([id]) => id === route);

const fold = text => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function renderFeatureSearch(T) {
  return `<button type="button" class="feature-search-trigger investor-icon" data-open-feature-search
      aria-label="${T("Buscar funcionalidades", "Find features")}" aria-haspopup="dialog" aria-controls="feature-search-dialog"><span aria-hidden="true"></span></button>
    <dialog id="feature-search-dialog" class="bridge-dialog feature-search" aria-labelledby="feature-search-title">
      <div class="investor-dialog-head"><h2 id="feature-search-title">${T("Funcionalidades", "Features")}</h2>
        <form method="dialog"><button class="investor-icon" aria-label="${T("Fechar", "Close")}">×</button></form></div>
      <label class="field">${T("Buscar funcionalidades", "Find features")}
        <input type="search" autocomplete="off" autofocus></label>
      <ul class="feature-search-results">${destinations.map(([route, pt, en]) =>
        `<li data-feature-keywords="${fold(pt + " " + en)}"><a href="#${route}">${T(pt, en)}</a></li>`).join("")}</ul>
      <p class="feature-search-empty" role="status" hidden>${T("Nenhuma funcionalidade encontrada.", "No features found.")}</p>
    </dialog>`;
}

export function bindFeatureSearch(root) {
  root.addEventListener("click", event => {
    const trigger = event.target.closest("[data-open-feature-search]");
    if (trigger) {
      const dialog = trigger.nextElementSibling;
      const input = dialog.querySelector("input");
      input.value = "";
      filterSearch(input, dialog);
      dialog.showModal();
      input.focus();
      return;
    }
    const link = event.target.closest(".feature-search a");
    if (link) link.closest("dialog").close();
  });
  root.addEventListener("input", event => {
    const dialog = event.target.closest(".feature-search");
    if (dialog && event.target.type === "search") filterSearch(event.target, dialog);
  });
}

function filterSearch(input, dialog) {
  const words = fold(input.value).trim().split(/\s+/);
  let found = false;
  for (const result of dialog.querySelectorAll("[data-feature-keywords]")) {
    const matches = words.every(word => result.dataset.featureKeywords.includes(word));
    result.hidden = !matches;
    found ||= matches;
  }
  dialog.querySelector(".feature-search-empty").hidden = found;
}
