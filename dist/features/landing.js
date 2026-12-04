import { updateFragment } from "../render-fragment.js";
import { renderFeatureSearch, bindFeatureSearch } from "./feature-search.js";
import { preferredLanguage } from "../language.js";
import { linaTrailName } from "../education-copy.js";

const scrollLink = (id, label, extra = '') => `<a href="#${id}" data-scroll="${id}" ${extra}>${label}</a>`;

export function createLandingPage(openSimulation) {
  let language = 'pt';
  const t = (pt, en) => language === 'en' ? en : pt;

  const connections = () => [
    ['São Paulo', t('BRL · Origem', 'BRL · Origin'), t('Ponto de partida ilustrativo em reais na conta demonstrativa.', 'Illustrative starting point in Brazilian reais in the demo account.')],
    [t('Nova York', 'New York'), t('USD · Dólar', 'USD · Dollar'), t('A conexão ilustra a etapa educativa em dólares, sem cotação real.', 'Explore a simulated conversion to US dollars using an illustrative rate.')],
    [t('Lisboa', 'Lisbon'), 'EUR · Euro', t('A conexão ilustra a etapa educativa em euros, sem transação real.', 'Explore a simulated conversion to euros without making a transaction.')],
    [t('Londres', 'London'), t('GBP · Libra', 'GBP · Pound'), t('A conexão ilustra a diversificação internacional em cenário fictício.', 'Explore international diversification in a fictional scenario.')],
    [t('Zurique', 'Zurich'), t('CHF · Franco suíço', 'CHF · Swiss franc'), t('Conexão ilustrativa na Suíça.', 'Illustrative connection in Switzerland.')],
    [t('Tóquio', 'Tokyo'), t('JPY · Iene', 'JPY · Yen'), t('Conexão ilustrativa no Japão.', 'Illustrative connection in Japan.')],
    [t('Singapura', 'Singapore'), t('SGD · Dólar de Singapura', 'SGD · Singapore dollar'), t('Conexão ilustrativa em Singapura.', 'Illustrative connection in Singapore.')]
  ];

  const costSteps = () => [
    ['01', t('APORTE EM BRL', 'BRL DEPOSIT'), t('Você informa um único valor fictício em reais antes de iniciar qualquer simulação.', 'Enter a fictional amount in Brazilian reais to start the simulation.')],
    ['02', t('COTAÇÃO + SPREAD', 'EXCHANGE RATE + SPREAD'), t('A conversão separa claramente o câmbio base demonstrativo do spread da estrutura.', 'See the illustrative base rate and the exchange spread separately.')],
    ['03', t('IOF + TARIFA', 'IOF + FEES'), t('Impostos e tarifas fixas fictícias aparecem abertos linha a linha antes da confirmação.', 'Review the simulated taxes and fixed fees line by line before confirming.')],
    ['04', t('VALOR ALOCADO', 'ALLOCATED AMOUNT'), t('O recibo mostra quantas cotas resultam e para onde vai eventual saldo residual.', 'The receipt shows how many units you receive and where any remaining balance goes.')]
  ];

  function render() {
    language = preferredLanguage();
    return `<div class="cinematic-landing" id="top">
      <div class="cinematic-stage" data-preserve-dom role="img" aria-label="${t('Cena tridimensional ilustrativa com a Lina, a Terra e as conexões internacionais ilustrativas', '3D illustration of Lina, Earth and international connections')}">

        <div class="cinematic-canvas" aria-hidden="true"></div>
        <div class="globe-hover-card" hidden aria-hidden="true">
          <span class="globe-hover-code"></span>
          <strong class="globe-hover-name"></strong>
          <p class="globe-hover-desc"></p>
        </div>
      </div>

      <header class="cinematic-nav">
        <a class="cinematic-brand" href="./" aria-label="${t('Damlu, início', 'Damlu, home')}"><img src="./favicon.svg" alt="">damlu<span>.</span></a>
        <button class="cinematic-menu" type="button" aria-label="${t('Abrir menu', 'Open menu')}" aria-expanded="false" aria-controls="cinematic-links"><span class="menu-icon" aria-hidden="true"><span></span></span></button>
        <nav id="cinematic-links" aria-label="${t('Navegação principal', 'Main navigation')}">${scrollLink('historia', t('Experiência', 'Experience'))}${scrollLink('transparencia', t('Transparência', 'Transparency'))}${scrollLink('lina', 'Lina')}
        <div class="landing-language" role="group" aria-label="${t('Idioma', 'Language')}">
          ${['pt', 'en'].map(lang => `<button type="button" data-lang="${lang}" aria-pressed="${lang === language}">${lang.toUpperCase()}</button>`).join('')}
        </div>
        </nav>
        ${renderFeatureSearch(t)}
        <a class="cinematic-account" href="#login">${t('Acessar conta', 'Sign in')} <span aria-hidden="true">↗</span></a>
      </header>

      <progress class="cinematic-rail" max="4" value="0" aria-label="${t('Progressão na página', 'Page progress')}"></progress>

      <main class="cinematic-main">
        <section class="cinematic-chapter chapter-opening" data-chapter="0" aria-labelledby="landing-title">
          <h1 id="landing-title" class="split-heading" aria-label="${t('Seu dinheiro sem fronteiras.', 'Your money without borders.')}"><span>${t('Seu dinheiro', 'Your money')}</span><span>${t('sem fronteiras.', 'without borders.')}</span></h1>
          <div class="lina-side-slot lina-side-slot--opening" data-lina-slot aria-hidden="true"></div>
        </section>

        <section id="historia" class="cinematic-chapter chapter-brazil" data-chapter="1" aria-labelledby="brazil-title">
          <p class="chapter-index"><span>02 / 05</span> ${t('CONEXÕES INTERNACIONAIS ILUSTRATIVAS', 'ILLUSTRATIVE INTERNATIONAL CONNECTIONS')}</p>
          <h2 id="brazil-title" class="split-heading"><span>${t('Do Brasil', 'From Brazil')}</span><span>${t('para o mundo.', 'to the world.')}</span></h2>
          <div class="lina-side-slot lina-side-slot--brazil" data-lina-slot aria-hidden="true"></div>
          <div class="globe-connections" role="group" aria-label="${t('Pontos ilustrativos no globo', 'Illustrative locations on the globe')}">
            <div class="globe-buttons">${connections().slice(0, 4).map(([name, badge], index) =>
              `<button type="button" data-point="${index}" aria-pressed="false"><b>${name}</b><small aria-hidden="true">${badge}</small></button>`
            ).join('')}</div>
            <p role="status"></p>
          </div>
          <div class="chapter-bottom">
            <p>${t('Reais, dólares e euros no mesmo percurso. As conexões no globo ilustram possibilidades didáticas, não transações ou cotações reais.', 'Follow reais, dollars and euros on the same journey. The routes illustrate how currencies connect. All transactions and rates are fictional.')}</p>
          </div>
        </section>

        <section id="transparencia" class="cinematic-chapter chapter-transparency" data-chapter="2" aria-labelledby="transparency-title">
          <p class="chapter-index"><span>03 / 05</span> ${t('MEMÓRIA DE CÁLCULO ABERTA', 'HOW THE NUMBERS ADD UP')}</p>
          <h2 id="transparency-title" class="split-heading"><span>${t('Cada centavo', 'Every cent')}</span><span>${t('explicado.', 'explained.')}</span></h2>
          <div class="lina-side-slot lina-side-slot--costs" data-lina-slot aria-hidden="true"></div>
          <div class="transparency-panel">
            <div class="cost-journey" role="group" aria-label="${t('Etapas ilustrativas da conversão; veja os valores no simulador', 'Illustrative conversion steps. See the amounts in the simulator.')}">
              ${costSteps().map(([num, label, desc], idx) =>
                `<button type="button" class="cost-step-card" data-cost-step="${idx}" aria-label="${num} ${label}" aria-expanded="false">
                  <span class="cost-step-head"><i></i><b>${num}<span class="cost-step-label"> ${label}</span></b></span>
                  <small hidden>${desc}</small>
                </button>`
              ).join('')}
            </div>
          </div>
          <div class="chapter-bottom">
            <div class="chapter-links">
              <a class="chapter-text-link" href="#login" data-simulation-login>${t('Abrir simulador', 'Open simulator')} <span aria-hidden="true">↗</span></a>
              ${scrollLink('lina', t('Conheça a Lina', 'Meet Lina'), 'class="chapter-next"')}
            </div>
          </div>
        </section>

        <section id="lina" class="cinematic-chapter chapter-lina" data-chapter="3" aria-labelledby="lina-title">
          <div class="lina-intro">
            <p class="chapter-index"><span>04 / 05</span> ${t('GUIA DA CONTA DEMO', 'DEMO ACCOUNT GUIDE')}</p>
            <h2 id="lina-title">${t('Conheça a Lina.', 'Meet Lina.')}</h2>
          </div>
          <button type="button" class="lina-character" data-lina-slot aria-label="${t('Interagir com a Lina', 'Interact with Lina')}" aria-controls="landing-lina-chat" aria-expanded="false">

          </button>
          <div id="landing-lina-chat" class="landing-lina-chat" hidden>
            <p>${t('Quer que eu te explique a Damlu?', 'Would you like me to explain how Damlu works?')}</p>
            <a href="#home?lina=chat">${t('Abrir chat com a Lina', 'Chat with Lina')} <span aria-hidden="true">↗</span></a>
          </div>
          <div class="lina-details">
            <p>${t('A Lina explica conceitos e custos por chat ou voz, em português e inglês. Ela guia você pelo painel e responde sobre a plataforma sem recomendar investimentos.', 'Lina explains concepts and costs by text or voice, in Portuguese and English. She guides you through the dashboard and answers questions about the platform without recommending investments.')}</p>
            <div class="chapter-links">
              <a class="chapter-text-link" href="#education">${t("Abrir " + linaTrailName[0], "Open the " + linaTrailName[1])} <span aria-hidden="true">↗</span></a>
              ${scrollLink('final', t('Concluir o percurso', 'Finish the journey'), 'class="chapter-next"')}
            </div>
          </div>
        </section>

        <section id="final" class="cinematic-chapter chapter-final" data-chapter="4" aria-labelledby="final-title">
          <p class="chapter-index"><span>05 / 05</span> ${t('PRONTO PARA COMEÇAR', 'READY TO GET STARTED')}</p>
          <h2 id="final-title" class="final-heading">${t('O mundo está', 'The world is')}<br><em>${t('ao seu alcance.', 'within reach.')}</em></h2>
          <div class="lina-finale" data-lina-slot>

          </div>
          <div class="final-action">
            <a class="chapter-cta" href="#login">${t('Explorar a conta demo', 'Explore the demo account')} <span aria-hidden="true">↗</span></a>
            <p>${t('Experiência educativa aberta · valores, carteiras e operações exclusivamente fictícios.', 'An open learning experience. All amounts, portfolios and transactions are fictional.')}</p>
          </div>
        </section>
      </main>

      <footer class="cinematic-footer"><span>damlu.</span><span>${t('Hacklab Glina 2026 · Ambiente Educativo Sintético', 'Hacklab Glina 2026 · Simulated Learning Environment')}</span><a href="#compliance">${t('Documentos e ajuda', 'Documents and help')}</a>${scrollLink('top', t('Voltar ao início ↑', 'Back to top ↑'))}</footer>
    </div>`;
  }

  function bind(root) {
    const previousLang = document.documentElement.lang;
    const page = bindPage(root);
    function switchLanguage(event) {
      const button = event.target.closest('.landing-language [data-lang]');
      if (!button || button.dataset.lang === language) return;
      localStorage.setItem('damlu-lang', button.dataset.lang);
      const menuOpen = root.querySelector('.cinematic-menu').getAttribute('aria-expanded');
      updateFragment(root, render());
      page.refreshLanguage();
      root.querySelector('.cinematic-menu').setAttribute('aria-expanded', menuOpen);
      root.querySelector('[data-lang="' + language + '"]').focus({ preventScroll: true });
    }
    root.addEventListener('click', switchLanguage);
    return () => {
      page.dispose();
      root.removeEventListener('click', switchLanguage);
      document.documentElement.lang = previousLang;
    };
  }

  function bindPage(root) {
    document.documentElement.lang = t('pt-BR', 'en');
    const page = root.querySelector('.cinematic-landing');
    const chapters = [...page.querySelectorAll('.cinematic-chapter[data-chapter]')];
    const rail = page.querySelector('.cinematic-rail');
    bindFeatureSearch(page);
    const menu = page.querySelector('.cinematic-menu');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const stage = page.querySelector('.cinematic-stage');
    const linaSlots = chapters.map(chapter => chapter.querySelector('[data-lina-slot]'));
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
        const bounds = linaSlots[linaChatChapter]?.getBoundingClientRect();
        const x = bounds?.width ? bounds.left + bounds.width / 2 : pointer?.clientX ?? innerWidth / 2;
        const y = bounds?.height ? bounds.top : pointer?.clientY ?? innerHeight / 2;
        const margin = linaChat.offsetWidth / 2 + 12;
        const minY = menu.closest('header').getBoundingClientRect().bottom + linaChat.offsetHeight + 8;
        linaChat.style.left = `${Math.max(margin, Math.min(innerWidth - margin, x))}px`;
        linaChat.style.top = `${Math.max(minY, Math.min(innerHeight - 16, y - 12))}px`;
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
      if (target.closest('a, button, input, [role="status"], h1, h2, p, .cinematic-nav, .landing-lina-chat')) return false;
      return target.matches('.lina-finale img') || scene?.hitLina(event.clientX, event.clientY);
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
      if (index < 0 || index >= connections().length || pointIndex === index) return;
      pointIndex = index;
      pointStatus.textContent = connections()[index][2];
      pointButtons.forEach((button, item) => button.setAttribute('aria-pressed', String(index === item)));
      scene?.setPoint(index);
    }

    function showHoverCard(index, clientX, clientY) {
      if (!hoverCard) return;
      if (index < 0 || index >= connections().length) {
        hoverCard.hidden = true;
        return;
      }
      const [name, code, desc] = connections()[index];
      showSceneCard(code, name, desc, clientX, clientY);
    }

    function showSceneCard(code, name, desc, clientX, clientY, above = false) {
      hoverCode.textContent = code;
      hoverName.textContent = name;
      hoverDesc.textContent = desc;
      hoverCard.hidden = false;
      const cardX = above ? clientX - hoverCard.offsetWidth / 2 : clientX + 18;
      const cardY = above ? clientY - hoverCard.offsetHeight - 24 : clientY - 24;
      const x = Math.max(12, Math.min(window.innerWidth - hoverCard.offsetWidth - 12, cardX));
      const y = Math.max(84, Math.min(window.innerHeight - hoverCard.offsetHeight - 12, cardY));
      hoverCard.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }

    pointButtons.forEach((button, index) => {
      button.addEventListener('click', () => choosePoint(index));
      button.addEventListener('focus', () => choosePoint(index));
    });

    function showCostStep(index, x, y) {
      stepCards.forEach((card, i) => {
        const expanded = i === index && x == null;
        card.setAttribute('aria-expanded', String(expanded));
        card.querySelector('small').hidden = !expanded;
        card.classList.toggle('is-active', i === index);
      });
      scene?.setCostStep(index);
      if (index < 0 || x == null) return;
      const [code, name, desc] = costSteps()[index];
      showSceneCard(code, name, desc, x, y, true);
    }

    stepCards.forEach((card, index) => {
      card.addEventListener('pointerenter', () => showCostStep(index));
      card.addEventListener('focus', () => showCostStep(index));
      card.addEventListener('click', () => showCostStep(index));
      card.addEventListener('pointerleave', () => {
        if (document.activeElement !== card) showCostStep(-1);
      });
      card.addEventListener('blur', () => showCostStep(-1));
    });

    const isContent = target => target.closest('a, button, input, dialog, h1, h2, p, .cinematic-nav');
    let drag = null;
    page.addEventListener('pointerdown', event => {
      if (event.button || isContent(event.target) || !scene?.hitGlobe(event.clientX, event.clientY) ||
          scene.hitCost(event.clientX, event.clientY) >= 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      page.setPointerCapture(event.pointerId);
    });
    page.addEventListener('pointermove', event => {
      if (!scene) return;
      const { clientX: x, clientY: y } = event;
      if (drag?.id === event.pointerId) {
        if (drag.moved || Math.hypot(x - drag.x, y - drag.y) > 4) {
          drag.moved = true;
          scene.rotateGlobe(x - drag.x, y - drag.y);
          drag.x = x;
          drag.y = y;
          hoverCard.hidden = true;
        }
        return;
      }
      if (event.pointerType !== 'touch') inspectScene(event);
    });
    page.addEventListener('pointerup', event => {
      if (drag?.id === event.pointerId && drag.moved) {
        drag = null;
        return;
      }
      drag = null;
      if (!isContent(event.target)) inspectScene(event, true);
    });
    page.addEventListener('pointercancel', () => { drag = null; });
    page.addEventListener('pointerleave', () => {
      hoverCard.hidden = true;
      scene?.setHoveredPoint(-1);
      showCostStep(-1);
    });

    let hoveredCost = -1;
    function inspectScene(event, select = false) {
      const { clientX: x, clientY: y } = event;
      const interactive = !isContent(event.target);
      const cost = interactive ? scene?.hitCost(x, y) ?? -1 : -1;
      if (cost !== hoveredCost || cost >= 0) showCostStep(cost, x, y);
      hoveredCost = cost;
      const city = interactive && cost < 0 ? scene?.hitPoint(x, y) ?? -1 : -1;
      scene?.setHoveredPoint(city);
      if (select && city >= 0) {
        choosePoint(city);
        hoverCard.setAttribute('aria-hidden', 'false');
      }
      if (cost < 0) showHoverCard(city, x, y);
      page.classList.toggle('over-globe', interactive && Boolean(scene?.hitGlobe(x, y)));
    }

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
        if (link.closest(".feature-search")) { location.hash = target; return; }
        const navigate = () => link.hasAttribute('data-simulation-login') ? openSimulation() : (location.hash = target);
        if (reduced.matches || !scene || !stage.classList.contains('scene-ready')) {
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
      rail.value = progress;
      hoverCard.hidden = true;
      scene?.setHoveredPoint(-1);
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
        if (disposed || scene) return;
        stage.classList.remove('scene-unavailable');
        scene = mountLandingScene(page.querySelector('.cinematic-canvas'), {
          linaSlots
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
      if (!scene) sceneFrame = requestAnimationFrame(startScene);
    }

    update();
    updateMotion();
    reduced.addEventListener('change', updateMotion);

    return {
      refreshLanguage() {
        document.documentElement.lang = t('pt-BR', 'en');
        stage.setAttribute('aria-label', t('Cena 3D com Lina, Terra e conexões internacionais', '3D scene with Lina, Earth and international connections'));
        if (pointIndex >= 0) {
          pointStatus.textContent = connections()[pointIndex][2];
          pointButtons[pointIndex]?.setAttribute('aria-pressed', 'true');
        }
        showLinaChat(false);
        update();
      },
      dispose() {
        disposed = true;
        clearTimeout(routeTimer);
        cancelAnimationFrame(scrollFrame);
        cancelAnimationFrame(sceneFrame);
        reduced.removeEventListener('change', updateMotion);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        page.removeEventListener('keydown', onKey);
        scene?.dispose();
      }
    };
  }

  return { render, bind };
}
