export function createPanelMenu() {
  const mobile = window.matchMedia("(max-width: 700px)");
  let collapsed = false;
  let drawerOpen = false;
  let shell;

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
    update();
  }

  mobile.addEventListener("change", closeDrawer);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && drawerOpen) {
      closeDrawer();
      shell.querySelector(".panel-toggle").focus();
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
      shell.querySelector(".panel-toggle").focus();
    };
  }
  return { bind };
}
