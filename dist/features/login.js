import { localDemoWallet } from "../demo-wallet.js";

async function post(path, data) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("O login precisa do servidor da Damlu. Inicie o projeto com npm run serve.");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Não foi possível entrar. Tente novamente.");
  return result;
}

export function createLoginPage(onSuccess) {
  function render() {
    return `<main class="login-box surface"><a class="wordmark" href="./"><img src="./favicon.svg" alt="">damlu.</a>
      <h1 tabindex="-1">Login</h1><p>Entre com um e-mail fictício para explorar a demonstração.</p>
      <form><div class="field"><label for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="email" placeholder="ana@example.test" required></div>
      <button class="action">Entrar com e-mail</button></form><p role="status"></p><p role="alert" class="action-blocked"></p></main>`;
  }
  function bind(root) {
    const form = root.querySelector("form");
    root.querySelector("h1").focus({ preventScroll: true });
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      if (button.disabled) return;
      button.disabled = true;
      const status = root.querySelector('[role="status"]');
      const errorMessage = root.querySelector('[role="alert"]');
      form.setAttribute("aria-busy", "true");
      errorMessage.textContent = "";
      status.textContent = "Entrando…";
      try {
        const wallet = await localDemoWallet();
        const challenge = await post("/api/auth/start", { email: form.elements.email.value.trim() });
        await post("/api/auth/verify", { challengeId: challenge.challengeId, code: challenge.demoCode, publicKey: wallet.publicKey });
        if (form.isConnected) onSuccess();
      } catch (error) {
        errorMessage.textContent = error.message + " Confira os dados e tente entrar novamente.";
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
