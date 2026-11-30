const scrollLink = (id, label, extra = '') => `<a href="#${id}" data-scroll="${id}" ${extra}>${label}</a>`;

export function createLandingPage() {
  function render() {
    return `<div class="cinematic-landing">
      <div class="cinematic-stage" role="img" aria-label="Cena tridimensional ilustrativa com Terra, conexões internacionais, moedas e gráfico financeiro">
        <div class="cinematic-fallback" aria-hidden="true"></div><div class="cinematic-canvas" aria-hidden="true"></div>
      </div>
      <header class="cinematic-nav">
        <a class="cinematic-brand" href="./" aria-label="Damlu, início"><img src="./favicon.svg" alt="">damlu<span>.</span></a>
        <button class="cinematic-menu" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="cinematic-links"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
        <nav id="cinematic-links" aria-label="Navegação principal">${scrollLink('historia','Experiência')}${scrollLink('transparencia','Transparência')}${scrollLink('lina','Lina')}</nav>
        <a class="cinematic-account" href="#login">Acessar conta <span aria-hidden="true">↗</span></a>
      </header>
      <main class="cinematic-main">
        <section class="cinematic-chapter chapter-opening" data-chapter="0" aria-labelledby="landing-title">
          <p class="chapter-index">01 / 05 <span>UM MUNDO EM MOVIMENTO</span></p>
          <h1 id="landing-title" class="split-heading" aria-label="Seu dinheiro sem fronteiras."><span>Seu dinheiro</span><span>sem fronteiras.</span></h1>
          <div class="opening-bottom"><a class="chapter-cta" href="#login">Explorar a conta global <span aria-hidden="true">↗</span></a></div>
          ${scrollLink('historia','<span aria-hidden="true">↓</span> ROLE PARA EXPLORAR','class="chapter-scroll"')}
        </section>
        <section id="historia" class="cinematic-chapter chapter-brazil" data-chapter="1" aria-labelledby="brazil-title">
          <p class="chapter-index">02 / 05 <span>O SEU PONTO DE PARTIDA</span></p>
          <h2 id="brazil-title" class="split-heading"><span>Do Brasil</span><span>para o mundo.</span></h2>
          <div class="chapter-bottom"><p>Reais, dólares e euros no mesmo percurso. As conexões no globo ilustram possibilidades, não transações reais.</p><a class="chapter-text-link" href="#simulation">Entenda o câmbio <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="transparencia" class="cinematic-chapter chapter-transparency" data-chapter="2" aria-labelledby="transparency-title">
          <p class="chapter-index">03 / 05 <span>TRANSPARÊNCIA EM CADA ETAPA</span></p>
          <h2 id="transparency-title" class="split-heading"><span>Cada centavo</span><span>explicado.</span></h2>
          <p class="illustrative-note">VISUALIZAÇÃO ILUSTRATIVA</p><div class="cost-journey" aria-label="Etapas ilustrativas da conversão; veja os valores no simulador"><span>01 APORTE EM BRL</span><span>02 COTAÇÃO + SPREAD</span><span>03 IOF + TARIFAS</span><span>04 VALOR ALOCADO</span></div>
          <div class="chapter-bottom"><p>Antes de confirmar, veja cotação, IOF, spread, tarifas e valor final no recibo da simulação.</p><a class="chapter-text-link" href="#simulation">Abrir simulador <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="lina" class="cinematic-chapter chapter-lina" data-chapter="3" aria-labelledby="lina-title">
          <p class="chapter-index">04 / 05 <span>UMA GUIA NA JORNADA</span></p>
          <h2 id="lina-title" class="split-heading"><span>Investir fica</span><span>mais humano.</span></h2>
          <div class="landing-lina-host" role="img" aria-label="Lina, a guia financeira da Damlu, acenando e explicando"></div>
          <div class="chapter-bottom"><p>Conheça a Lina. Ela traduz conceitos, explica custos e ajuda você a fazer perguntas melhores — sem recomendar investimentos.</p><a class="chapter-text-link" href="#education">Pergunte à Lina no Hub <span aria-hidden="true">↗</span></a></div>
        </section>
        <section id="final" class="cinematic-chapter chapter-final" data-chapter="4" aria-labelledby="final-title">
          <p class="chapter-index">05 / 05 <span>SEU PRÓXIMO PASSO</span></p>
          <h2 id="final-title" class="final-heading">O mundo está<br><em>ao seu alcance.</em></h2>
          <div class="landing-lina-host landing-lina-host--final" role="img" aria-label="Lina convidando você a explorar a conta demo"></div>
          <div class="final-action"><a class="chapter-cta" href="#login">Começar a investir <span aria-hidden="true">↗</span></a><p>Experiência educativa com valores e operações fictícios.</p></div>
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
    const closeMenu = () => menu.setAttribute('aria-expanded','false');
    menu.addEventListener('click', () => menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded') !== 'true')));
    const onKey = event => { if(event.key === 'Escape') { closeMenu(); menu.focus(); } };
    page.addEventListener('keydown',onKey);
    page.querySelectorAll('[data-scroll]').forEach(link => link.addEventListener('click', event => {
      event.preventDefault(); closeMenu();
      const target = link.dataset.scroll === 'top' ? page : page.querySelector(`#${link.dataset.scroll}`);
      target?.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth' });
    }));
    let scene, lina, linaFinal, disposed = false, scrollFrame = 0, routeTimer = 0;
    page.querySelectorAll('a[href^="#"]:not([data-scroll])').forEach(link => link.addEventListener('click', event => {
      event.preventDefault();
      const target = link.getAttribute('href');
      if(reduced.matches) { location.hash = target; return; }
      page.classList.add('is-exiting');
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
      lina?.setChapter?.('lina',Math.max(0,Math.min(1,progress-2.55)));
      linaFinal?.setChapter?.('final',Math.max(0,Math.min(1,progress-3.4)));
    };
    const onScroll = () => { if(!scrollFrame) scrollFrame=requestAnimationFrame(update); };
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    const onPointer = event => { const x=(event.clientX/window.innerWidth-.5)*2, y=(event.clientY/window.innerHeight-.5)*2; lina?.setPointer?.(x,y); linaFinal?.setPointer?.(x,y); };
    window.addEventListener('pointermove',onPointer,{passive:true});
    update();
    if (!reduced.matches) {
      import('../landing-scene.js').then(({mountLandingScene}) => {
        if(disposed) return;
        scene = mountLandingScene(page.querySelector('.cinematic-canvas'));
        scene?.setProgress?.(getProgress());
      }).catch(() => page.querySelector('.cinematic-stage')?.classList.add('scene-unavailable'));
    }
    import('../landing-lina.js').then(({mountLandingLina}) => {
      if(disposed) return;
      lina = mountLandingLina(page.querySelector('.landing-lina-host'),{reducedMotion:reduced.matches});
      linaFinal = mountLandingLina(page.querySelector('.landing-lina-host--final'),{reducedMotion:reduced.matches});
      update();
    }).catch(()=>{});
    return () => { disposed=true; cancelAnimationFrame(scrollFrame); clearTimeout(routeTimer); window.removeEventListener('scroll',onScroll); window.removeEventListener('resize',onScroll); window.removeEventListener('pointermove',onPointer); page.removeEventListener('keydown',onKey); scene?.dispose?.(); lina?.dispose?.(); linaFinal?.dispose?.(); };
  }
  return {render,bind};
}
