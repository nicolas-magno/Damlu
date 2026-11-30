# Landing 3D da Damlu

## Implementação

A página pública usa a arquitetura existente (`dist/entry.js` e `dist/features/landing.js`). O visual segue a paleta de verde profundo, cobre e papel já usada no produto. A cena WebGL é um módulo carregado dinamicamente e compilado de `src/landing-scene.js` com esbuild. Não foi adicionado React, GSAP nem um segundo sistema de roteamento.

A composição reúne globo com textura geográfica, malha orbital, conexões ilustrativas, pulsos, duas moedas procedurais e gráfico de velas com dados ilustrativos. Os pontos de conexão usam coordenadas aproximadas de São Paulo, Rio de Janeiro, Nova York, Londres, Lisboa, Tóquio e Singapura. As linhas não representam transações reais. A cena para de avançar quando a aba está oculta, limita a razão de pixels a 1,75 e oferece arte estática quando WebGL ou movimento estiver indisponível.

Os links de entrada levam às rotas existentes de login, conta, simulação e Hub Lina. A página pública apresenta a Lina com a imagem já incluída no projeto; chat e voz permanecem no painel autenticado, onde as respectivas dependências e contexto estão disponíveis.

## Licenças e origem dos ativos

| Ativo | Fonte e autor | Licença | Arquivo local | Modificações |
| --- | --- | --- | --- | --- |
| Contornos terrestres 1:110m | [Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson), Nathaniel Vaughn Kelso, Tom Patterson e colaboradores | [Domínio público](https://www.naturalearthdata.com/about/terms-of-use/); atribuição dispensada | `dist/assets/earth-damlu.webp` | Rasterização, cores, sombreamento e textura originais |
| Imagem de reserva da cena | Render da cena original desta branch | Original do projeto; inclui os contornos Natural Earth acima | `dist/assets/landing-fallback.webp` | Captura e corte da renderização WebGL |
| Geometria das moedas, rede e gráfico | Código original da Damlu nesta branch | Original do projeto | `src/landing-scene.js` | Procedural |
| Lina acenando | Ativo já existente no repositório Damlu | Conforme licença preexistente do projeto | `dist/assets/lina-ola.webp` | Sem alteração |

A referência visual da solicitação foi usada apenas como direção artística. Nenhum pixel ou vídeo dela integra a página.

## Verificação

1. `npm run build:landing` compila a cena para `dist/landing-scene.js`.
2. `npm test` executa a suíte de 90 testes do produto.
3. `npm run test:landing` abre Chrome local via Playwright Core, captura desktop, tablet, mobile e fallback, verifica a renderização WebGL, a imagem da Lina, as âncoras e o acesso à tela de login.

No Chrome headless local, a última execução mediu First Contentful Paint de 1.000 ms em desktop, 348 ms em tablet e 660 ms em mobile. Uma execução anterior variou bastante no tablet; esses números isolados não são metas de produção. Não houve simulação de rede ou CPU de um aparelho real. O bundle WebGL tem cerca de 513 KB e a textura terrestre cerca de 180 KB.

## Limites conhecidos

- A cena 3D acompanha o hero. As seções posteriores usam HTML acessível e não possuem uma câmera 3D persistente ou uma linha do tempo sincronizada ao scroll.
- O gráfico e as conexões são ilustrações, sem fonte de mercado em tempo real.
- As moedas usam materiais metálicos e faces com símbolos, mas não possuem reflexos HDRI externos.
- FPS, memória GPU e desempenho em dispositivos físicos não foram medidos.
- A Lina é apresentada na landing; chat e voz abrem somente após entrada na conta demo.
