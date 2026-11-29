export function LinaPresence({ pose = "explicando", message, lang = "pt", onDismiss }) {
  const card = document.createElement("div");
  card.className = "lina-bubble";
  const portrait = document.createElement("img");
  portrait.src = "./assets/lina-" + pose + ".webp";
  portrait.alt = "Lina";
  const speech = document.createElement("span");
  speech.setAttribute("role", "status");
  speech.setAttribute("aria-live", "polite");
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", lang === "pt" ? "Fechar fala da Lina" : "Dismiss Lina’s message");
  card.append(portrait, speech, close);
  document.body.append(card);
  speech.textContent = message;
  function dismiss() {
    if (!card.isConnected) return;
    clearTimeout(timer);
    card.remove();
    onDismiss?.();
  }
  card.addEventListener("click", dismiss);
  const timer = setTimeout(dismiss, 6000);
  return { dismiss };
}

export class LinaPresenceController {
  constructor(language = () => "pt") { this.language = language; }
  say(pose, pt, en) {
    this.dismiss();
    const inline = document.querySelector("dialog[open] [data-lina-presence]") ??
      (["token", "succession", "pix", "market"].includes(window.__linaContext?.screen)
        ? document.querySelector(".content > [data-lina-presence]") : null);
    if (inline) {
      inline.querySelector("img").src = "./assets/lina-" + pose + ".webp";
      inline.querySelector("p").textContent = this.language() === "en" ? en : pt;
      inline.hidden = false;
      this.inline = inline;
      return;
    }
    this.current = LinaPresence({ pose, lang: this.language(), message: this.language() === "en" ? en : pt,
      onDismiss: () => { this.current = null; } });
  }
  dismiss() {
    this.current?.dismiss();
    this.current = null;
    if (this.inline?.isConnected) this.inline.hidden = true;
    this.inline = null;
  }
  isOpen() { return Boolean(this.current || this.inline?.isConnected && !this.inline.hidden); }
}

export function installLinaPresence(getLanguage) {
  window.__lina = new LinaPresenceController(getLanguage);
  return window.__lina;
}

export const linaPanel = '<div class="lina-panel" data-lina-presence hidden role="status"><img alt=""><div><b>Lina</b><p></p></div></div>';
