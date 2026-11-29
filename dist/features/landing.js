export function createLandingPage() {
  function render() {
    return `<header class="mast">
      <button class="menu-toggle" aria-label="Menu de navegação" aria-expanded="false" aria-controls="landing-nav"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
      <a class="wordmark" href="./"><img src="./favicon.svg" alt="">damlu.</a>
      <nav id="landing-nav" aria-label="Navegação principal"><a class="nav-text" href="#historia">Nossa história</a></nav>
      <a class="action" href="#login">Login</a>
    </header>
    <main><section class="intro wrap"><div class="pitch">
      <p class="overline">Educação financeira internacional</p>
      <h1>Seu dinheiro cruza fronteiras<span>.</span></h1>
      <p class="lead">A Damlu ajuda você a entender o que acontece no caminho. Com a Lina ao seu lado, câmbio, taxas e cotas ganham significado antes da sua primeira decisão.</p>
      <a class="text-link" href="#historia">Conheça a Damlu</a>
    </div><figure class="portrait"><div class="globe" aria-hidden="true"></div><img src="./assets/lina-ola.webp" alt="Lina acenando" width="633" height="950"><figcaption><strong>Lina</strong>Sua guia financeira</figcaption></figure></section>
    <section id="historia" class="lab"><div class="wrap spread"><div><p class="overline">Nossa história</p><h2>Para onde foi cada real?</h2></div>
    <div><p class="lead">Uma pessoa faz um aporte em reais e recebe um extrato em cotas. Entre esses dois momentos há uma conversão de moeda, custos e regras que nem sempre ficam claros.</p>
    <p>A Damlu nasceu no Hacklab Glina 2026 para tornar esse percurso compreensível. Reunimos as etapas em uma experiência educativa que você pode explorar no seu ritmo, com dados fictícios.</p></div></div></section>
    <section class="wrap paths"><h2>O que você leva dessa experiência</h2><div class="path-grid">
    <article><h3>Vocabulário para perguntar</h3><p>A Lina explica termos financeiros com exemplos do cotidiano e ajuda você a formular a próxima pergunta.</p></article>
    <article><h3>Clareza sobre os custos</h3><p>Descubra como a cotação do dólar e as tarifas influenciam a quantidade de cotas que um aporte pode comprar.</p></article>
    <article><h3>Autonomia para ler um extrato</h3><p>Aprenda a distinguir uma mudança no preço da cota de uma variação do câmbio ao acompanhar uma carteira.</p></article>
    </div></section></main><footer class="wrap"><b>damlu.</b><span>Hacklab Glina 2026</span></footer>`;
  }

  function bind(root) {
    const button = root.querySelector(".menu-toggle");
    const close = () => button.setAttribute("aria-expanded", "false");
    button.onclick = () => button.setAttribute("aria-expanded", String(button.getAttribute("aria-expanded") !== "true"));
    root.querySelector("nav").onclick = close;
    root.querySelector("header").onkeydown = event => {
      if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
        close();
        button.focus();
      }
    };
  }
  return { render, bind };
}
