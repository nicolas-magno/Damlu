import { translate as t } from "../language.js";
import { localDemoWallet } from "../demo-wallet.js";

class LoginError extends Error {}

async function post(path, data) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new LoginError(t("O login precisa do servidor da Damlu. Inicie o projeto com npm run serve.", "Sign-in requires the Damlu server. Start the project with npm run serve."));
  }
  const result = await response.json();
  if (!response.ok) {
    let english = "Unable to sign in.";
    if (response.status === 422) english = path.endsWith("/start") ? "Enter a valid fictional email address." : "Invalid local credential.";
    if (response.status === 401) english = "The demo code is invalid or has expired.";
    if (response.status === 429) english = "Too many attempts. Please wait before trying again.";
    throw new LoginError(t(result.message || "Não foi possível entrar.", english));
  }
  return result;
}

export function createLoginPage(onSuccess) {
  function render() {
    return `<main class="login-box surface"><a class="wordmark" href="./"><img src="./favicon.svg" alt="">damlu.</a>
      <h1 tabindex="-1">${t("Login", "Sign in")}</h1><p>${t("Entre com um e-mail fictício para explorar a demonstração.", "Enter a fictional email address to explore the demo.")}</p>
      <form><div class="field"><label for="email">${t("E-mail", "Email")}</label><input id="email" name="email" type="email" autocomplete="email" placeholder="ana@example.test" required></div>
      <button class="action">${t("Entrar com e-mail", "Sign in with email")}</button></form><p role="status"></p><p role="alert" class="action-blocked"></p></main>`;
  }
  function bind(root) {
    document.documentElement.lang = t("pt-BR", "en-US");
    const form = root.querySelector("form");
    root.querySelector("h1").focus({ preventScroll: true });
    const email = form.elements.email;
    const demoEmail = sessionStorage.getItem('damlu-demo-login-email');
    if (demoEmail) {
      sessionStorage.removeItem('damlu-demo-login-email');
      email.value = demoEmail;
    }
    email.addEventListener("input", () => email.setCustomValidity(""));
    email.addEventListener("invalid", () => email.setCustomValidity(
      t("Informe um e-mail fictício válido.", "Enter a valid fictional email address.")
    ));
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      if (button.disabled) return;
      button.disabled = true;
      const status = root.querySelector('[role="status"]');
      const errorMessage = root.querySelector('[role="alert"]');
      form.setAttribute("aria-busy", "true");
      errorMessage.textContent = "";
      status.textContent = t("Entrando…", "Signing in…");
      try {
        const wallet = await localDemoWallet();
        const challenge = await post("/api/auth/start", { email: form.elements.email.value.trim() });
        await post("/api/auth/verify", { challengeId: challenge.challengeId, code: challenge.demoCode, publicKey: wallet.publicKey });
        if (form.isConnected) onSuccess();
      } catch (error) {
        errorMessage.textContent = (error instanceof LoginError ? error.message : t("Não foi possível entrar.", "Unable to sign in."))
          + t(" Confira os dados e tente entrar novamente.", " Check your details and try signing in again.");
      } finally {
        button.disabled = false;
        form.removeAttribute("aria-busy");
        status.textContent = "";
        if (errorMessage.textContent && form.isConnected && document.activeElement === document.body) button.focus();
      }
    };
  }
  return { render, bind };
}
