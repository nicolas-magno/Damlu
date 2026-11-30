export function createLandingPage() {
  function render() {
    return `<header class="mast landing-mast">
      <a class="wordmark" href="./" aria-label="Damlu, início"><img src="./favicon.svg" alt="">damlu<span>.</span></a>
      <button class="menu-toggle" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="landing-nav"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
      <nav id="landing-nav" aria-label="Navegação principal"><a href="#historia" data-scroll="historia">Como funciona</a><a href="#transparencia" data-scroll="transparencia">Transparência</a><a href="#lina" data-scroll="lina">Conheça a Lina</a></nav>
      <a class="mast-cta" href="#login">Acessar conta <span aria-hidden="true">↗</span></a>
    </header>
    <main>
      <section class="landing-hero" aria-labelledby="landing-title">
        <div class="hero-grain" aria-hidden="true"></div>
        <div class="landing-hero-copy">
          <p class="hero-eyebrow"><span class="eyebrow-rule"></span> SUA CONTA GLOBAL, COM CLAREZA</p>
          <h1 id="landing-title">Seu futuro não tem <em>fronteiras.</em></h1>
          <p class="hero-lead">Do primeiro real ao mundo de possibilidades: explore investimentos internacionais com cada etapa explicada.</p>
          <div class="hero-actions"><a class="hero-primary" href="#login">Começar a explorar <span aria-hidden="true">↗</span></a><a class="hero-secondary" href="#lina" data-scroll="lina">Conheça a Lina <span aria-hidden="true">↗</span></a></div>
          <p class="hero-disclaimer">Uma experiência educativa com valores e operações fictícios.</p>
        </div>
        <div class="scene-frame" role="img" aria-label="Ilustração tridimensional de um globo com conexões internacionais, moedas e gráfico financeiro ilustrativo">
          <div class="scene-halo" aria-hidden="true"></div><div class="scene-fallback" aria-hidden="true"></div><div class="scene-canvas" aria-hidden="true"></div>
          <div class="scene-caption" aria-hidden="true"><span>01 / 03</span><span>UM MUNDO DE POSSIBILIDADES</span></div>
        </div>
        <a class="hero-scroll" href="#historia" data-scroll="historia"><span aria-hidden="true">↓</span> DESCUBRA A EXPERIÊNCIA</a>
      </section>
      <section id="historia" class="story-section story-intro"><div class="story-wrap story-grid"><div><p class="story-kicker">01 — SEM FRONTEIRAS</p><h2>De onde você está para onde quer chegar.</h2></div><div class="story-body"><p>Uma conta para explorar o caminho entre reais, dólares, euros e ativos internacionais. Veja o que acontece em cada passo antes de fazer uma escolha na simulação.</p><div class="story-links"><a href="#login">Explorar a conta global <span aria-hidden="true">↗</span></a><span>Pix · Câmbio · Portfólio</span></div></div></div></section>
      <section id="transparencia" class="story-section transparency-section"><div class="story-wrap transparency-layout"><div><p class="story-kicker">02 — CADA VALOR, À VISTA</p><h2>O caminho do seu dinheiro, sem letras miúdas.</h2><p>Confira a cotação, o spread, o IOF e as tarifas do cenário antes de simular a conversão. O recibo mostra como cada parcela compõe o valor final.</p><a class="dark-link" href="#simulation">Ver simulação de câmbio <span aria-hidden="true">↗</span></a></div><div class="receipt-art" aria-label="Exemplo ilustrativo das etapas de uma conversão, sem taxas ou valores reais"><div class="receipt-top"><span>VISÃO DA OPERAÇÃO</span><span>↗</span></div><div class="receipt-main"><small>ENTENDA CADA ETAPA</small><strong>R$ <span>→</span> US$</strong></div><div class="receipt-row"><span>01</span><b>Valor em reais</b><i></i></div><div class="receipt-row"><span>02</span><b>Cotação e custos</b><i></i></div><div class="receipt-row"><span>03</span><b>Valor convertido</b><i></i></div><div class="receipt-note">EXEMPLO VISUAL · VALORES NA CONTA DEMO</div></div></div></section>
      <section id="lina" class="lina-section"><div class="story-wrap lina-layout"><div class="lina-visual"><div class="lina-orbit" aria-hidden="true"></div><img src="./assets/lina-ola.webp" alt="Lina acenando" width="633" height="950"><span class="lina-tag">LINA · SUA GUIA FINANCEIRA</span></div><div class="lina-copy"><p class="story-kicker">03 — APRENDA NO SEU RITMO</p><h2>Uma voz amiga em cada descoberta.</h2><p>A Lina acompanha sua jornada, traduz os termos financeiros e ajuda a entender o que você vê na tela. Ela explica e ensina; decisões continuam com você.</p><a class="hero-primary" href="#education">Conhecer o Hub Lina <span aria-hidden="true">↗</span></a></div></div></section>
      <section class="final-section"><div class="story-wrap"><p class="story-kicker">O MUNDO ESTÁ MAIS PERTO</p><h2>Comece entendendo.<br><em>Vá mais longe.</em></h2><a class="hero-primary" href="#login">Entrar na conta demo <span aria-hidden="true">↗</span></a><p>Uma demonstração educativa. Nenhuma operação movimenta dinheiro real.</p></div></section>
    </main><footer class="landing-footer"><div class="story-wrap"><a class="wordmark" href="./">damlu<span>.</span></a><span>Feito no Hacklab Glina 2026</span><a href="#historia" data-scroll="historia">Voltar ao início ↑</a></div></footer>`;
  }

  function bind(root) {
    const button = root.querySelector('.menu-toggle');
    const close = () => button.setAttribute('aria-expanded', 'false');
    button.onclick = () => button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
    root.querySelectorAll('[data-scroll]').forEach(link => link.addEventListener('click', event => {
      event.preventDefault();
      root.querySelector('#' + link.dataset.scroll)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      close();
    }));
    root.querySelector('header').addEventListener('keydown', event => { if(event.key === 'Escape') { close(); button.focus(); } });
    let dispose = () => {};
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      import('../landing-scene.js').then(({ mountLandingScene }) => {
        if (root.querySelector('.scene-canvas')) dispose = mountLandingScene(root.querySelector('.scene-canvas'));
      }).catch(() => root.querySelector('.scene-frame')?.classList.add('scene-unavailable'));
    }
    return () => dispose();
  }
  return { render, bind };
}
