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
    for (const trigger of document.querySelectorAll('#investor-mobile [data-action="investor-section"]')) {
      trigger.setAttribute("aria-expanded", String(drawerOpen && trigger === drawerTrigger));
    }
  }

  function closeDrawer() {
    drawerOpen = false;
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
  function openDrawer(trigger, section) {
    if (!mobile.matches || !shell) return;
    drawerTrigger = trigger;
    drawerOpen = true;
    update();
    const sectionButton = section ? shell.querySelector(`.nav-btn[data-section="${section}"]`) : null;
    (sectionButton ?? shell.querySelector(".nav-btn.active") ?? shell.querySelector(".nav-btn"))?.focus();
  }
  return { bind, openDrawer, closeDrawer, isDrawerOpen: () => drawerOpen };
}
