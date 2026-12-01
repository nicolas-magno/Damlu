const scrollLink = (id, label, extra = '') => `<a href="#${id}" data-scroll="${id}" ${extra}>${label}</a>`;

const connections = [
  ['São Paulo', 'Ponto de partida da jornada ilustrativa em reais.'],
  ['Nova York', 'A conexão ilustra a etapa em dólares.'],
  ['Lisboa', 'A conexão ilustra a etapa em euros.']
];

export function createLandingPage() {
  function render() {
    return `<div class="cinematic-landing">
      <div class="cinematic-stage" role="img" aria-label="Cena tridimensional ilustrativa com a Lina, a Terra e as conexões internacionais ilustrativas">
        <div class="cinematic-fallback" aria-hidden="true"></div><div class="cinematic-canvas" aria-hidden="true"></div>
      </div>
      <header class="cinematic-nav">
        <a class="cinematic-brand" href="./" aria-label="Damlu, início"><img src="./favicon.svg" alt="">damlu<span>.</span></a>
        <button class="cinematic-menu" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="cinematic-links"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
        <nav id="cinematic-links" aria-label="Navegação principal">${scrollLink('historia','Experiência')}${scrollLink('transparencia','Transparência')}${scrollLink('lina','Lina')}</nav>
        <button type="button" class="cinematic-effects" aria-pressed="false">Efeitos 3D</button>
        <a class="cinematic-account" href="#login">Acessar conta <span aria-hidden="true">↗</span></a>
      </header>
      <main class="cinematic-main">
        <section class="cinematic-chapter chapter-opening" data-chapter="0" aria-labelledby="landing-title">
          <p class="chapter-index">CONTA GLOBAL DEMO</p>
          <h1 id="landing-title" class="split-heading" aria-label="Seu dinheiro sem fronteiras."><span>Seu dinheiro</span><span>sem fronteiras.</span></h1>
          <div class="opening-bottom"><a class="chapter-cta" href="#login">Explorar a conta global <span aria-hidden="true">↗</span></a></div>
          ${scrollLink('historia','<span aria-hidden="true">↓</span> ROLE PARA EXPLORAR','class="chapter-scroll"')}
        </section>
        <section id="historia" class="cinematic-chapter chapter-brazil" data-chapter="1" aria-labelledby="brazil-title">

          <h2 id="brazil-title" class="split-heading"><span>Do Brasil</span><span>para o mundo.</span></h2>
          <div class="globe-connections" role="group" aria-label="Pontos ilustrativos no globo">
            <div>${connections.map(([name], index) => `<button type="button" data-point="${index}" aria-pressed="false">${name}</button>`).join('')}</div>
            <p role="status">Escolha um ponto para explorar.</p>
          </div>
          <div class="chapter-bottom"><p>Reais, dólares e euros no mesmo percurso. As conexões no globo ilustram possibilidades, não transações reais.</p><a class="chapter-text-link" href="#simulation">Entenda o câmbio <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="transparencia" class="cinematic-chapter chapter-transparency" data-chapter="2" aria-labelledby="transparency-title">

          <h2 id="transparency-title" class="split-heading"><span>Cada centavo</span><span>explicado.</span></h2>
          <p class="illustrative-note">VISUALIZAÇÃO ILUSTRATIVA</p><div class="cost-journey" aria-label="Etapas ilustrativas da conversão; veja os valores no simulador"><span>01 APORTE EM BRL</span><span>02 COTAÇÃO + SPREAD</span><span>03 IOF + TARIFAS</span><span>04 VALOR ALOCADO</span></div>
          <div class="chapter-bottom"><p>Antes de confirmar, veja cotação, IOF, spread, tarifas e valor final no recibo da simulação.</p><a class="chapter-text-link" href="#simulation">Abrir simulador <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="lina" class="cinematic-chapter chapter-lina" data-chapter="3" aria-labelledby="lina-title">

          <h2 id="lina-title" class="split-heading"><span>Investir fica</span><span>mais humano.</span></h2>
          <img class="landing-lina-host lina-illustration" src="./assets/lina-ola.webp" loading="lazy" alt="Lina, a guia financeira da Damlu, acenando">
          <div class="chapter-bottom"><p>Conheça a Lina. Ela traduz conceitos, explica custos e ajuda você a fazer perguntas melhores — sem recomendar investimentos.</p><a class="chapter-text-link" href="#education">Pergunte à Lina no Hub <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="final" class="cinematic-chapter chapter-final" data-chapter="4" aria-labelledby="final-title">

          <h2 id="final-title" class="final-heading">O mundo está<br><em>ao seu alcance.</em></h2>
          <img class="landing-lina-host landing-lina-host--final lina-illustration" src="./assets/lina-comemorando.webp" loading="lazy" alt="Lina convidando você a explorar a conta demo">
          <div class="final-action"><a class="chapter-cta" href="#login">Explorar a conta demo <span aria-hidden="true">↗</span></a><p>Experiência educativa com valores e operações fictícios.</p></div>
        </section>
      </main>
      <footer class="cinematic-footer"><span>damlu.</span><span>Hacklab Glina 2026</span>${scrollLink('top','Voltar ao início ↑')}</footer>
    </div>`;
  }

  function bind(root) {
    const page = root.querySelector('.cinematic-landing');
    const chapters = [...page.querySelectorAll('.cinematic-chapter[data-chapter]')];
    const menu = page.querySelector('.cinematic-menu');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const stage = page.querySelector('.cinematic-stage');
    const toggle = page.querySelector('.cinematic-effects');
    const pointButtons = [...page.querySelectorAll('[data-point]')];
    const pointStatus = page.querySelector('.globe-connections [role="status"]');
    let effectsWanted = sessionStorage.getItem('damlu-effects') !== 'off';
    const effectsOn = () => effectsWanted && !reduced.matches;
    let pointIndex = -1;
    function choosePoint(index) {
      if (pointIndex === index) return;
      pointIndex = index;
      pointStatus.textContent = connections[index][1];
      pointButtons.forEach((button, item) => button.setAttribute('aria-pressed', String(index === item)));
      scene?.setPoint(index);
    }
    pointButtons.forEach((button, index) => button.addEventListener('click', () => choosePoint(index)));
    const closeMenu = () => menu.setAttribute('aria-expanded','false');
    menu.addEventListener('click', () => menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded') !== 'true')));
    const onKey = event => { if(event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { closeMenu(); menu.focus(); } };
    page.addEventListener('keydown',onKey);
    page.querySelectorAll('[data-scroll]').forEach(link => link.addEventListener('click', event => {
      event.preventDefault(); closeMenu();
      const target = link.dataset.scroll === 'top' ? page : page.querySelector(`#${link.dataset.scroll}`);
      const heading = target?.querySelector('h1, h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      target?.scrollIntoView({ behavior: effectsOn() ? 'smooth' : 'instant' });
    }));
    let scene, disposed = false, scrollFrame = 0, routeTimer = 0, generation = 0;
    page.querySelectorAll('a[href^="#"]:not([data-scroll])').forEach(link => link.addEventListener('click', event => {
      event.preventDefault();
      const target = link.getAttribute('href');
      if(!effectsOn()) { location.hash = target; return; }
      page.classList.add('is-exiting');
      scene?.exit();
      clearTimeout(routeTimer);
      routeTimer = setTimeout(() => { location.hash = target; }, 230);
    }));
    const getProgress = () => {
      const point = window.scrollY + window.innerHeight * .5;
      const centers = chapters.map(el => el.offsetTop + el.offsetHeight * .5);
      if(point <= centers[0]) return 0;
      for(let i=0;i<centers.length-1;i++) if(point <= centers[i+1]) return i + (point-centers[i])/(centers[i+1]-centers[i]);
      return 4;
    };
    const update = () => {
      scrollFrame = 0;
      const progress = getProgress();
      page.style.setProperty('--journey-progress',progress.toFixed(3));
      page.dataset.currentChapter = String(Math.round(progress));
      page.querySelector('.cinematic-stage').dataset.targetProgress = progress.toFixed(3);
      scene?.setProgress(progress);
    };
    const onScroll = () => { if(!scrollFrame) scrollFrame=requestAnimationFrame(update); };
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    async function updateEffects() {
      const request = ++generation;
      const enabled = effectsOn();
      toggle.disabled = reduced.matches;
      toggle.setAttribute('aria-pressed', String(enabled));
      page.dataset.effects = enabled ? 'on' : 'off';
      if (!enabled) {
        scene?.dispose();
        scene = null;
        return;
      }
      if (scene) return;
      try {
        const { mountLandingScene } = await import('../landing-scene.js');
        if (disposed || generation !== request) return;
        stage.classList.remove('scene-unavailable');
        scene = mountLandingScene(page.querySelector('.cinematic-canvas'), { onPoint: choosePoint });
        if (!scene) stage.classList.add('scene-unavailable');
        scene?.setProgress(getProgress());
        scene?.setPoint(pointIndex);
      } catch {
        stage.classList.add('scene-unavailable');
      }
    }
    toggle.addEventListener('click', () => {
      effectsWanted = !effectsWanted;
      sessionStorage.setItem('damlu-effects', effectsWanted ? 'on' : 'off');
      updateEffects();
    });
    reduced.addEventListener('change', updateEffects);
    update();
    updateEffects();
    return () => {
      disposed = true;
      cancelAnimationFrame(scrollFrame);
      clearTimeout(routeTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      reduced.removeEventListener('change', updateEffects);
      page.removeEventListener('keydown', onKey);
      scene?.dispose();
    };
  }
  return {render,bind};
}
