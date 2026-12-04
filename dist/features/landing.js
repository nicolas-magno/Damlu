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
    [t('Londres', 'London'), t('GBP · Libra', 'GBP · Pound'), t('A conexão ilustra a diversificação internacional em cenário fictício.', 'Explore international diversification in a fictional scenario.')]
  ];

  const costSteps = () => [
    ['01', t('APORTE EM BRL', 'BRL DEPOSIT'), t('Você informa um único valor fictício em reais antes de iniciar qualquer simulação.', 'Enter a fictional amount in Brazilian reais to start the simulation.')],
    ['02', t('COTAÇÃO + SPREAD', 'EXCHANGE RATE + SPREAD'), t('A conversão separa claramente o câmbio base demonstrativo do spread da estrutura.', 'See the illustrative base rate and the exchange spread separately.')],
    ['03', t('IOF + TARIFAS', 'IOF + FEES'), t('Impostos e tarifas fixas fictícias aparecem abertos linha a linha antes da confirmação.', 'Review the simulated taxes and fixed fees line by line before confirming.')],
    ['04', t('VALOR ALOCADO', 'ALLOCATED AMOUNT'), t('O recibo mostra quantas cotas resultam e para onde vai eventual saldo residual.', 'The receipt shows how many units you receive and where any remaining balance goes.')]
  ];

  const chapterRail = () => [
    ['top', '01', t('Mundo', 'World')],
    ['historia', '02', t('Brasil', 'Brazil')],
    ['transparencia', '03', t('Transparência', 'Transparency')],
    ['lina', '04', 'Lina'],
    ['final', '05', t('Convite', 'Invitation')]
  ];

  function render() {
    language = preferredLanguage();
    return `<div class="cinematic-landing" id="top">
      <div class="cinematic-stage" role="img" aria-label="${t('Cena tridimensional ilustrativa com a Lina, a Terra e as conexões internacionais ilustrativas', '3D illustration of Lina, Earth and international connections')}">
        <div class="cinematic-fallback" aria-hidden="true"></div>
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
        <a class="cinematic-account" href="#login">${t('Acessar conta', 'Sign in')} <span aria-hidden="true">↗</span></a>
      </header>

      <aside class="cinematic-rail" aria-label="${t('Capítulos da apresentação', 'Presentation chapters')}">
        ${chapterRail().map(([target, num, label], idx) =>
          scrollLink(target, `<span class="rail-num">${num}</span><span class="rail-label">${label}</span>`, `data-rail="${idx}" ${idx === 0 ? 'aria-current="step"' : ''}`)
        ).join('')}
      </aside>

      <main class="cinematic-main">
        <section class="cinematic-chapter chapter-opening" data-chapter="0" aria-labelledby="landing-title">
          <p class="chapter-index"><span>01 / 05</span> ${t('CONTA GLOBAL DEMO · SIMULAÇÃO EDUCATIVA', 'GLOBAL DEMO ACCOUNT · EDUCATIONAL SIMULATION')}</p>
          <h1 id="landing-title" class="split-heading" aria-label="${t('Seu dinheiro sem fronteiras.', 'Your money without borders.')}"><span>${t('Seu dinheiro', 'Your money')}</span><span>${t('sem fronteiras.', 'without borders.')}</span></h1>
          <div class="lina-side-slot lina-side-slot--opening" data-lina-slot aria-hidden="true"></div>
          <div class="opening-bottom">
            <p class="opening-lead">${t('Explore câmbio, cotas tokenizadas, sucessão e proteção em uma jornada tridimensional guiada pela Lina — 100% com valores fictícios.', 'Explore currency exchange, tokenized units, inheritance and safeguards on a 3D journey guided by Lina. All amounts are fictional.')}</p>
            <a class="chapter-cta" href="#login">${t('Explorar a conta global', 'Explore the global account')} <span aria-hidden="true">↗</span></a>
            ${scrollLink('historia', t('Siga as rotas do câmbio', 'Follow the currency routes'), 'class="chapter-next"')}
          </div>
        </section>

        <section id="historia" class="cinematic-chapter chapter-brazil" data-chapter="1" aria-labelledby="brazil-title">
          <p class="chapter-index"><span>02 / 05</span> ${t('CONEXÕES INTERNACIONAIS ILUSTRATIVAS', 'ILLUSTRATIVE INTERNATIONAL CONNECTIONS')}</p>
          <h2 id="brazil-title" class="split-heading"><span>${t('Do Brasil', 'From Brazil')}</span><span>${t('para o mundo.', 'to the world.')}</span></h2>
          <div class="lina-side-slot lina-side-slot--brazil" data-lina-slot aria-hidden="true"></div>
          <div class="globe-connections" role="group" aria-label="${t('Pontos ilustrativos no globo', 'Illustrative locations on the globe')}">
            <span class="hud-kicker">${t('PASSE O MOUSE NO GLOBO OU SELECIONE UM PONTO', 'HOVER OVER THE GLOBE OR SELECT A LOCATION')}</span>
            <div class="globe-buttons">${connections().map(([name, badge], index) =>
              `<button type="button" data-point="${index}" aria-pressed="false"><b>${name}</b><small aria-hidden="true">${badge}</small></button>`
            ).join('')}</div>
            <p role="status">${t('Escolha um ponto para explorar rotas educativas entre moedas.', 'Choose a location to explore how currencies connect.')}</p>
          </div>
          <div class="chapter-bottom">
            <p>${t('Reais, dólares e euros no mesmo percurso. As conexões no globo ilustram possibilidades didáticas, não transações ou cotações reais.', 'Follow reais, dollars and euros on the same journey. The routes illustrate how currencies connect. All transactions and rates are fictional.')}</p>
            <div class="chapter-links">
              <a class="chapter-text-link" href="#login" data-simulation-login>${t('Entenda o câmbio', 'Explore currency exchange')} <span aria-hidden="true">↗</span></a>
              ${scrollLink('transparencia', t('Veja como o câmbio é calculado', 'See how the exchange is calculated'), 'class="chapter-next"')}
            </div>
          </div>
        </section>

        <section id="transparencia" class="cinematic-chapter chapter-transparency" data-chapter="2" aria-labelledby="transparency-title">
          <p class="chapter-index"><span>03 / 05</span> ${t('MEMÓRIA DE CÁLCULO ABERTA', 'HOW THE NUMBERS ADD UP')}</p>
          <h2 id="transparency-title" class="split-heading"><span>${t('Cada centavo', 'Every cent')}</span><span>${t('explicado.', 'explained.')}</span></h2>
          <div class="lina-side-slot lina-side-slot--costs" data-lina-slot aria-hidden="true"></div>
          <div class="transparency-panel">
            <p class="illustrative-note">${t('VISUALIZAÇÃO ILUSTRATIVA · NAVEGUE PELAS ETAPAS', 'ILLUSTRATIVE EXAMPLE · EXPLORE EACH STEP')}</p>
            <div class="cost-journey" role="group" aria-label="${t('Etapas ilustrativas da conversão; veja os valores no simulador', 'Illustrative conversion steps. See the amounts in the simulator.')}">
              ${costSteps().map(([num, label, desc], idx) =>
                `<button type="button" class="cost-step-card" data-cost-step="${idx}">
                  <span class="cost-step-head"><i></i><b>${num} ${label}</b></span>
                  <small>${desc}</small>
                </button>`
              ).join('')}
            </div>
          </div>
          <div class="chapter-bottom">
            <p>${t('Antes de confirmar, veja cotação, IOF, spread, tarifas e valor final reproduzível no recibo da simulação.', 'Before confirming, review the exchange rate, IOF tax, spread and fees. The simulation receipt shows how they add up to the final amount.')}</p>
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
            <img class="lina-illustration" src="./assets/lina-ola.webp" loading="lazy" alt="">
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
            <img class="lina-illustration" src="./assets/lina-comemorando.webp" loading="lazy" alt="${t('Lina convidando você a explorar a conta demo', 'Lina inviting you to explore the demo account')}">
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
    let dispose = bindPage(root);
    function switchLanguage(event) {
      const button = event.target.closest('.landing-language [data-lang]');
      if (!button || button.dataset.lang === language) return;
      localStorage.setItem('damlu-lang', button.dataset.lang);
      const menuOpen = root.querySelector('.cinematic-menu').getAttribute('aria-expanded');
      dispose();
      root.innerHTML = render();
      dispose = bindPage(root);
      root.querySelector('.cinematic-menu').setAttribute('aria-expanded', menuOpen);
      root.querySelector('[data-lang="' + language + '"]').focus({ preventScroll: true });
    }
    root.addEventListener('click', switchLanguage);
    return () => {
      dispose();
      root.removeEventListener('click', switchLanguage);
      document.documentElement.lang = previousLang;
    };
  }

  function bindPage(root) {
    document.documentElement.lang = t('pt-BR', 'en');
    const page = root.querySelector('.cinematic-landing');
    const chapters = [...page.querySelectorAll('.cinematic-chapter[data-chapter]')];
    const railLinks = [...page.querySelectorAll('[data-rail]')];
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
          onHoverPoint: showHoverCard,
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
