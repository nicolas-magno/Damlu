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
    const lang = this.language();
    this.current = LinaPresence({ pose, lang, message: lang === "en" ? en : pt,
      onDismiss: () => { this.current = null; } });
  }
  dismiss() { this.current?.dismiss(); }
  isOpen() { return Boolean(this.current); }
}
