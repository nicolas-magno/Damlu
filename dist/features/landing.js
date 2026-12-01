import { linaTrailName } from "../education-copy.js";

const scrollLink = (id, label, extra = '') => `<a href="#${id}" data-scroll="${id}" ${extra}>${label}</a>`;

const connections = [
  ['São Paulo', 'BRL · Origem', 'Ponto de partida ilustrativo em reais na conta demonstrativa.'],
  ['Nova York', 'USD · Dólar', 'A conexão ilustra a etapa educativa em dólares, sem cotação real.'],
  ['Lisboa', 'EUR · Euro', 'A conexão ilustra a etapa educativa em euros, sem transação real.'],
  ['Londres', 'GBP · Libra', 'A conexão ilustra a diversificação internacional em cenário fictício.']
];

const costSteps = [
  ['01', 'APORTE EM BRL', 'Você informa um único valor fictício em reais antes de iniciar qualquer simulação.'],
  ['02', 'COTAÇÃO + SPREAD', 'A conversão separa claramente o câmbio base demonstrativo do spread da estrutura.'],
  ['03', 'IOF + TARIFAS', 'Impostos e tarifas fixas fictícias aparecem abertos linha a linha antes da confirmação.'],
  ['04', 'VALOR ALOCADO', 'O recibo mostra quantas cotas resultam e para onde vai eventual saldo residual.']
];

const chapterRail = [
  ['top', '01', 'Mundo'],
  ['historia', '02', 'Brasil'],
  ['transparencia', '03', 'Transparência'],
  ['lina', '04', 'Lina'],
  ['final', '05', 'Convite']
];

export function createLandingPage(openSimulation) {
  function render() {
    return `<div class="cinematic-landing" id="top">
      <div class="cinematic-stage" role="img" aria-label="Cena tridimensional ilustrativa com a Lina, a Terra e as conexões internacionais ilustrativas">
        <div class="cinematic-fallback" aria-hidden="true"></div>
        <div class="cinematic-canvas" aria-hidden="true"></div>
        <div class="globe-hover-card" hidden aria-hidden="true">
          <span class="globe-hover-code"></span>
          <strong class="globe-hover-name"></strong>
          <p class="globe-hover-desc"></p>
        </div>
      </div>

      <header class="cinematic-nav">
        <a class="cinematic-brand" href="./" aria-label="Damlu, início"><img src="./favicon.svg" alt="">damlu<span>.</span></a>
        <button class="cinematic-menu" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="cinematic-links"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
        <nav id="cinematic-links" aria-label="Navegação principal">${scrollLink('historia', 'Experiência')}${scrollLink('transparencia', 'Transparência')}${scrollLink('lina', 'Lina')}</nav>
        <a class="cinematic-account" href="#login">Acessar conta <span aria-hidden="true">↗</span></a>
      </header>

      <aside class="cinematic-rail" aria-label="Capítulos da apresentação">
        ${chapterRail.map(([target, num, label], idx) =>
          scrollLink(target, `<span class="rail-num">${num}</span><span class="rail-label">${label}</span>`, `data-rail="${idx}" ${idx === 0 ? 'aria-current="step"' : ''}`)
        ).join('')}
      </aside>

      <main class="cinematic-main">
        <section class="cinematic-chapter chapter-opening" data-chapter="0" aria-labelledby="landing-title">
          <p class="chapter-index"><span>01 / 05</span> CONTA GLOBAL DEMO · SIMULAÇÃO EDUCATIVA</p>
          <h1 id="landing-title" class="split-heading" aria-label="Seu dinheiro sem fronteiras."><span>Seu dinheiro</span><span>sem fronteiras.</span></h1>
          <div class="opening-bottom">
            <p class="opening-lead">Explore câmbio, cotas tokenizadas, sucessão e proteção em uma jornada tridimensional guiada pela Lina — 100% com valores fictícios.</p>
            <a class="chapter-cta" href="#login">Explorar a conta global <span aria-hidden="true">↗</span></a>
          </div>
          ${scrollLink('historia', '<span aria-hidden="true">↓</span> ROLE PARA EXPLORAR', 'class="chapter-scroll"')}
        </section>

        <section id="historia" class="cinematic-chapter chapter-brazil" data-chapter="1" aria-labelledby="brazil-title">
          <p class="chapter-index"><span>02 / 05</span> CONEXÕES INTERNACIONAIS ILUSTRATIVAS</p>
          <h2 id="brazil-title" class="split-heading"><span>Do Brasil</span><span>para o mundo.</span></h2>
          <div class="globe-connections" role="group" aria-label="Pontos ilustrativos no globo">
            <span class="hud-kicker">PASSE O MOUSE NO GLOBO OU SELECIONE UM PONTO</span>
            <div class="globe-buttons">${connections.map(([name, badge], index) =>
              `<button type="button" data-point="${index}" aria-pressed="false"><b>${name}</b><small aria-hidden="true">${badge}</small></button>`
            ).join('')}</div>
            <p role="status">Escolha um ponto para explorar rotas educativas entre moedas.</p>
          </div>
          <div class="chapter-bottom">
            <p>Reais, dólares e euros no mesmo percurso. As conexões no globo ilustram possibilidades didáticas, não transações ou cotações reais.</p>
            <a class="chapter-text-link" href="#login" data-simulation-login>Entenda o câmbio <span aria-hidden="true">↗</span></a>
          </div>
        </section>

        <section id="transparencia" class="cinematic-chapter chapter-transparency" data-chapter="2" aria-labelledby="transparency-title">
          <p class="chapter-index"><span>03 / 05</span> MEMÓRIA DE CÁLCULO ABERTA</p>
          <h2 id="transparency-title" class="split-heading"><span>Cada centavo</span><span>explicado.</span></h2>
          <div class="transparency-panel">
            <p class="illustrative-note">VISUALIZAÇÃO ILUSTRATIVA · NAVEGUE PELAS ETAPAS</p>
            <div class="cost-journey" role="group" aria-label="Etapas ilustrativas da conversão; veja os valores no simulador">
              ${costSteps.map(([num, label, desc], idx) =>
                `<button type="button" class="cost-step-card" data-cost-step="${idx}">
                  <span class="cost-step-head"><i></i><b>${num} ${label}</b></span>
                  <small>${desc}</small>
                </button>`
              ).join('')}
            </div>
          </div>
          <div class="chapter-bottom">
            <p>Antes de confirmar, veja cotação, IOF, spread, tarifas e valor final reproduzível no recibo da simulação.</p>
            <a class="chapter-text-link" href="#login" data-simulation-login>Abrir simulador <span aria-hidden="true">↗</span></a>
          </div>
        </section>

        <section id="lina" class="cinematic-chapter chapter-lina" data-chapter="3" aria-labelledby="lina-title">
          <p class="chapter-index"><span>04 / 05</span> GUIA CONVERSACIONAL &amp; EDUCATIVA</p>
          <h2 id="lina-title" class="split-heading"><span>Investir fica</span><span>mais humano.</span></h2>
          <button type="button" class="landing-lina-host lina-character" aria-label="Interagir com a Lina" aria-controls="landing-lina-chat" aria-expanded="false">
            <img class="lina-illustration" src="./assets/lina-ola.webp" loading="lazy" alt="">
          </button>
          <div id="landing-lina-chat" class="landing-lina-chat" hidden>
            <p>Quer que eu te explique a Damlu?</p>
            <a href="#home?lina=chat">Abrir chat com a Lina <span aria-hidden="true">↗</span></a>
          </div>
          <div class="lina-feature-chips" aria-label="Capacidades da Lina">
            <span>Chat &amp; voz em PT/EN</span>
            <span>Tour completo da Damlu</span>
            <span>Regras com citação de fonte</span>
            <span>Zero recomendação financeira</span>
          </div>
          <div class="chapter-bottom">
            <p>Conheça a Lina. Ela traduz conceitos, explica custos, acompanha você pelo painel e responde sobre toda a plataforma — sem recomendar investimentos.</p>
            <a class="chapter-text-link" href="#education">Abrir ${linaTrailName[0]} <span aria-hidden="true">↗</span></a>
          </div>
        </section>

        <section id="final" class="cinematic-chapter chapter-final" data-chapter="4" aria-labelledby="final-title">
          <p class="chapter-index"><span>05 / 05</span> PRONTO PARA COMEÇAR</p>
          <h2 id="final-title" class="final-heading">O mundo está<br><em>ao seu alcance.</em></h2>
          <img class="landing-lina-host landing-lina-host--final lina-illustration" src="./assets/lina-comemorando.webp" loading="lazy" alt="Lina convidando você a explorar a conta demo">
          <div class="final-action">
            <a class="chapter-cta" href="#login">Explorar a conta demo <span aria-hidden="true">↗</span></a>
            <p>Experiência educativa aberta · valores, carteiras e operações exclusivamente fictícios.</p>
          </div>
        </section>
      </main>

      <footer class="cinematic-footer"><span>damlu.</span><span>Hacklab Glina 2026 · Ambiente Educativo Sintético</span>${scrollLink('top', 'Voltar ao início ↑')}</footer>
    </div>`;
  }

  function bind(root) {
    const page = root.querySelector('.cinematic-landing');
    const chapters = [...page.querySelectorAll('.cinematic-chapter[data-chapter]')];
    const railLinks = [...page.querySelectorAll('[data-rail]')];
    const menu = page.querySelector('.cinematic-menu');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const stage = page.querySelector('.cinematic-stage');
    const pointButtons = [...page.querySelectorAll('[data-point]')];
    const pointStatus = page.querySelector('.globe-connections [role="status"]');
    const hoverCard = page.querySelector('.globe-hover-card');
    const hoverCode = page.querySelector('.globe-hover-code');
    const hoverName = page.querySelector('.globe-hover-name');
    const hoverDesc = page.querySelector('.globe-hover-desc');
    const stepCards = [...page.querySelectorAll('[data-cost-step]')];
    const linaButton = page.querySelector('.lina-character');
    const linaChat = page.querySelector('#landing-lina-chat');

    let pointIndex = -1;
    let scene = null;
    let disposed = false;
    let scrollFrame = 0;
    let sceneFrame = 0;
    let routeTimer = 0;
    let linaHovered = false;
    let linaChatChapter = 3;

    function showLinaChat(open, pointer) {
      linaChat.hidden = !open;
      if (open) {
        linaChatChapter = Number(page.dataset.currentChapter);
        const bounds = linaButton.getBoundingClientRect();
        const x = pointer?.clientX ?? bounds.left + bounds.width / 2;
        const y = pointer?.clientY ?? bounds.top + bounds.height * 0.28;
        const margin = linaChat.offsetWidth / 2 + 12;
        linaChat.style.left = `${Math.max(margin, Math.min(innerWidth - margin, x))}px`;
        linaChat.style.top = `${Math.max(170, Math.min(innerHeight - 16, y - 12))}px`;
      }
      linaButton.setAttribute('aria-expanded', String(open));
      scene?.setLinaInteraction(open ? 'explaining' : linaHovered ? 'curious' : null);
    }

    function setLinaHover(value) {
      if (linaHovered === value) return;
      linaHovered = value;
      page.classList.toggle('lina-hovered', value);
      if (linaChat.hidden) scene?.setLinaInteraction(value ? 'curious' : null);
    }

    function hitsLina(event) {
      const target = event.target;
      if (target.closest('.lina-character')) return true;
      if (target.closest('a, button, input, [role="status"], h1, h2, p, .cinematic-nav, .lina-feature-chips, .landing-lina-chat')) return false;
      return target.matches('.landing-lina-host--final') || scene?.hitLina(event.clientX, event.clientY);
    }

    page.addEventListener('pointermove', event => {
      if (event.pointerType !== 'touch') setLinaHover(Boolean(hitsLina(event)));
    });
    page.addEventListener('pointerleave', () => setLinaHover(false));
    linaButton.addEventListener('click', () => showLinaChat(linaChat.hidden));
    page.addEventListener('click', event => {
      if (!event.target.closest('.lina-character') && hitsLina(event) && !window.getSelection()?.toString()) {
        showLinaChat(linaChat.hidden, event);
      }
    });

    function choosePoint(index) {
      if (index < 0 || index >= connections.length || pointIndex === index) return;
      pointIndex = index;
      pointStatus.textContent = connections[index][2];
      pointButtons.forEach((button, item) => button.setAttribute('aria-pressed', String(index === item)));
      scene?.setPoint(index);
    }

    function showHoverCard(index, clientX, clientY) {
      if (!hoverCard) return;
      if (index < 0 || index >= connections.length) {
        hoverCard.hidden = true;
        return;
      }
      const [name, code, desc] = connections[index];
      hoverCode.textContent = code;
      hoverName.textContent = name;
      hoverDesc.textContent = desc;
      hoverCard.hidden = false;
      const x = Math.min(window.innerWidth - 270, Math.max(18, clientX + 18));
      const y = Math.min(window.innerHeight - 130, Math.max(84, clientY - 24));
      hoverCard.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }

    pointButtons.forEach((button, index) => {
      button.addEventListener('click', () => choosePoint(index));
      button.addEventListener('focus', () => choosePoint(index));
    });

    stepCards.forEach((card, index) => {
      const activate = () => {
        stepCards.forEach((item, idx) => item.classList.toggle('is-active', idx === index));
        scene?.setCostStep(index);
      };
      const clear = () => {
        card.classList.remove('is-active');
        scene?.setCostStep(-1);
      };
      card.addEventListener('pointerenter', activate);
      card.addEventListener('focus', activate);
      card.addEventListener('click', activate);
      card.addEventListener('pointerleave', clear);
      card.addEventListener('blur', clear);
    });

    const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
    menu.addEventListener('click', () =>
      menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'))
    );

    const onKey = event => {
      if (event.key !== 'Escape') return;
      if (!linaChat.hidden) {
        showLinaChat(false);
        const active = Number(page.dataset.currentChapter);
        const focusTarget = active === 3 ? linaButton : chapters[active].querySelector('h1, h2');
        if (focusTarget !== linaButton) focusTarget.tabIndex = -1;
        focusTarget.focus({ preventScroll: true });
      } else if (menu.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menu.focus();
      }
    };
    page.addEventListener('keydown', onKey);

    page.querySelectorAll('[data-scroll]').forEach(link =>
      link.addEventListener('click', event => {
        event.preventDefault();
        closeMenu();
        const target = link.dataset.scroll === 'top' ? page : page.querySelector(`#${link.dataset.scroll}`);
        const heading = target?.querySelector('h1, h2');
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
        target?.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth' });
      })
    );

    page.querySelectorAll('a[href^="#"]:not([data-scroll])').forEach(link =>
      link.addEventListener('click', event => {
        event.preventDefault();
        const target = link.getAttribute('href');
        const navigate = () => link.hasAttribute('data-simulation-login') ? openSimulation() : (location.hash = target);
        if (reduced.matches || !scene) {
          navigate();
          return;
        }
        page.classList.add('is-exiting');
        scene?.exit();
        clearTimeout(routeTimer);
        routeTimer = setTimeout(navigate, 260);
      })
    );

    const getProgress = () => {
      const point = window.scrollY + window.innerHeight * 0.5;
      const centers = chapters.map(el => el.offsetTop + el.offsetHeight * 0.5);
      if (point <= centers[0]) return 0;
      for (let i = 0; i < centers.length - 1; i++) {
        if (point <= centers[i + 1]) {
          return i + (point - centers[i]) / (centers[i + 1] - centers[i]);
        }
      }
      return 4;
    };

    const update = () => {
      scrollFrame = 0;
      const progress = getProgress();
      const activeIdx = Math.round(progress);
      if (Number(page.dataset.currentChapter) !== activeIdx) setLinaHover(false);
      page.style.setProperty('--journey-progress', progress.toFixed(3));
      page.dataset.currentChapter = String(activeIdx);
      stage.dataset.targetProgress = progress.toFixed(3);
      chapters.forEach((ch, idx) => ch.classList.toggle('is-current', idx === activeIdx));
      railLinks.forEach((link, idx) => {
        if (idx === activeIdx) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
      if (Math.abs(progress - 1) > 0.5 && hoverCard) hoverCard.hidden = true;
      if (activeIdx !== linaChatChapter && !linaChat.hidden && !linaChat.contains(document.activeElement)) showLinaChat(false);
      scene?.setProgress(progress);
    };

    const onScroll = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    async function startScene() {
      try {
        const { mountLandingScene } = await import('../landing-scene.js');
        if (disposed || reduced.matches || scene) return;
        stage.classList.remove('scene-unavailable');
        scene = mountLandingScene(page.querySelector('.cinematic-canvas'), {
          onPoint: choosePoint,
          onHoverPoint: showHoverCard
        });
        if (!scene) stage.classList.add('scene-unavailable');
        scene?.setProgress(getProgress());
        scene?.setPoint(pointIndex);
        scene?.setLinaInteraction(!linaChat.hidden ? 'explaining' : linaHovered ? 'curious' : null);
      } catch {
        if (!disposed) stage.classList.add('scene-unavailable');
      }
    }

    function updateMotion() {
      cancelAnimationFrame(sceneFrame);
      if (reduced.matches) {
        scene?.dispose();
        scene = null;
        return;
      }
      if (!scene) sceneFrame = requestAnimationFrame(() => {
        sceneFrame = requestAnimationFrame(startScene);
      });
    }

    update();
    updateMotion();
    reduced.addEventListener('change', updateMotion);

    return () => {
      disposed = true;
      clearTimeout(routeTimer);
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(sceneFrame);
      reduced.removeEventListener('change', updateMotion);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      page.removeEventListener('keydown', onKey);
      scene?.dispose();
    };
  }

  return { render, bind };
}
