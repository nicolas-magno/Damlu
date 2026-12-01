const juryRoutes = [
  ["education", "Educação e perfil", "Education and profile"],
  ["simulation", "Simulador de cotas", "Share simulator"],
  ["statement", "Extrato transparente", "Transparent statement"],
  ["onboarding", "Cadastro e verificação", "Registration and verification"],
  ["token", "Cotas e custódia", "Shares and custody"],
  ["succession", "Sucessão", "Succession"],
  ["compliance", "Documentos e conformidade", "Documents and compliance"],
  ["pix", "Pix", "Pix"],
  ["market", "Mercado secundário", "Secondary market"],
  ["trust", "Segurança", "Security"]
];

export function createPanelMenu() {
  const mobile = window.matchMedia("(max-width: 700px)");
  let collapsed = false;
  let drawerOpen = false;
  let shell;
  let drawerTrigger;

  function update() {
    if (!shell) return;
    const open = mobile.matches ? drawerOpen : !collapsed;
    shell.classList.toggle("menu-closed", !open);
    shell.querySelector(".panel-toggle").setAttribute("aria-expanded", String(open));
    shell.querySelector(".sidebar").inert = !open;
    shell.querySelector(".main").inert = mobile.matches && drawerOpen;
  }

  function closeDrawer() {
    drawerOpen = false;
    shell?.querySelector("#jury-route")?.removeAttribute("open");
    update();
  }

  mobile.addEventListener("change", closeDrawer);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && drawerOpen) {
      closeDrawer();
      (drawerTrigger?.getClientRects().length ? drawerTrigger : shell.querySelector(".panel-toggle")).focus();
    }
  });

  function bind(element) {
    shell = element;
    closeDrawer();
    shell.querySelector(".panel-toggle").onclick = () => {
      if (mobile.matches) drawerOpen = !drawerOpen;
      else collapsed = !collapsed;
      update();
      if (drawerOpen) shell.querySelector(".nav-btn.active")?.focus();
    };
    shell.querySelector(".panel-shade").onclick = () => {
      closeDrawer();
      (drawerTrigger?.getClientRects().length ? drawerTrigger : shell.querySelector(".panel-toggle")).focus();
    };
  }
  function openDrawer(trigger) {
    if (!mobile.matches || !shell) return;
    drawerTrigger = trigger;
    drawerOpen = true;
    update();
    (shell.querySelector(".nav-btn.active") ?? shell.querySelector(".nav-btn"))?.focus();
  }
  function renderJuryRoute(T, currentPage) {
    const title = T("Roteiro da Banca (D01–D10)", "Jury route (D01–D10)");
    return `<details id="jury-route"><summary aria-label="${title}"><span class="jury-title">${title}</span><span class="jury-compact" aria-hidden="true">D01–D10</span></summary>
      <nav aria-label="${title}">${juryRoutes.map(([page, pt, en], index) => `<a href="#${page}" data-page="${page}"
        ${page === currentPage ? 'aria-current="page"' : ""}><b>D${String(index + 1).padStart(2, "0")}</b> ${T(pt, en)}</a>`).join("")}</nav></details>`;
  }

  return { bind, openDrawer, closeDrawer, renderJuryRoute };
}
