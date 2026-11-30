export class LinaPresenceController {
  constructor(language, updateWidget) {
    this.language = language;
    this.updateWidget = updateWidget;
  }

  say(pose = "explicando", pt, en = pt) {
    const message = this.language() === "en" ? en : pt;
    if (!message) return;
    const inline = document.querySelector("dialog[open] [data-lina-presence]");
    if (inline) {
      inline.querySelector("img").src = "./assets/lina-" + pose + ".webp";
      inline.querySelector("p").textContent = message;
      inline.hidden = false;
    }
    if (this.hint?.message === message && this.hint.pose === pose) return;
    this.hint = { pose, message };
    this.updateWidget();
  }

  dismiss() {
    if (!this.hint) return;
    this.hint = null;
    this.updateWidget();
  }

  isOpen() {
    return Boolean(this.hint);
  }
}

export function installLinaPresence(getLanguage, updateWidget) {
  window.__lina = new LinaPresenceController(getLanguage, updateWidget);
  return window.__lina;
}

export const linaPanel = '<div class="lina-panel" data-lina-presence hidden role="status"><img alt=""><div><b>Lina</b><p></p></div></div>';
