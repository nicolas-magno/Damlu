# Landing cinematográfica da Damlu

## Arquitetura e decisões

A landing pública permanece na arquitetura JavaScript existente. `dist/features/landing.js` organiza cinco capítulos HTML e calcula um progresso contínuo de 0 a 4 a partir do centro de cada seção. O scroll nativo controla o progresso; voltar a página reverte as transformações. `src/landing-scene.js` mantém um único canvas WebGL fixo durante toda a narrativa. O diretor da cena interpola câmera, escala e posição do globo, rotação, luz, moedas, rede e gráfico entre cinco composições. O ponteiro usa amortecimento para um deslocamento sutil.

O hero segue a composição com objeto central e tipografia curta nas laterais. Seu título acessível é “Seu dinheiro sem fronteiras.”. No capítulo Brasil, a câmera se aproxima do globo e as conexões ganham destaque. Na transparência, moedas e velas aparecem junto a rótulos HTML sem valores inventados. Na parte humana, o globo recua e a Lina entra. O final reúne os dois e leva à conta demo.

O projeto já usa esbuild, então não foram adicionados React, GSAP ou outro roteador. `npm run build:landing` compila Three.js e copia o controlador da Lina. O único pacote novo de produção é `three`; `playwright-core` foi adicionado para a verificação de navegador.

`src/landing-lina.js` usa as poses de corpo inteiro já existentes no projeto. Ele oferece estados (`idle`, `entering`, `greeting`, `listening`, `thinking`, `speaking`, `explaining`, `pointing`, `celebrating`, `exiting`), transição entre poses, movimento sutil, acompanhamento do ponteiro e suporte a movimento reduzido. As duas instâncias na landing respondem ao capítulo ativo e são descartadas ao sair da página. O projeto contém a fonte Rive, mas ainda não contém `dist/assets/lina.riv` exportado. As imagens não possuem partes articuladas; não há piscar, caminhada articulada ou sincronização labial.

O canvas é carregado dinamicamente. A razão de pixels é limitada a 1,75; nós e sulcos das moedas usam instâncias; os materiais principais são compartilhados. A aba oculta suspende a animação. Movimento reduzido e perda do contexto WebGL mostram uma imagem original renderizada da cena. Texto, navegação e CTAs continuam em HTML. A voz e o chat existentes permanecem no Hub Lina da conta demo; a landing não solicita microfone nem reproduz áudio automaticamente.

## Ativos e licenças

| Ativo | Fonte e autor | Licença | Arquivo local | Alterações |
| --- | --- | --- | --- | --- |
| Contornos terrestres 1:110m | [Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson), Nathaniel Vaughn Kelso, Tom Patterson e colaboradores | [Domínio público](https://www.naturalearthdata.com/about/terms-of-use/); crédito dispensado | `dist/assets/earth-damlu.webp` | Rasterização, cores, sombreamento e textura próprios |
| Imagem de reserva | Render da cena desta branch | Original do projeto; inclui os contornos Natural Earth acima | `dist/assets/landing-fallback.webp` | Captura e recorte do globo WebGL |
| Moedas, rede, pulsos e gráfico | Código original desta branch | Original do projeto | `src/landing-scene.js` | Geometria e animação procedurais |
| Lina | Arte preexistente no repositório Damlu | Conforme licença preexistente do projeto | `dist/assets/lina-*.webp` | Sem alteração dos arquivos |

As duas imagens de referência serviram somente para direção artística. Nenhum pixel, vídeo ou modelo delas foi incorporado.

## Verificação

- `npm run build:landing` compila a cena e o controlador da Lina.
- `npm run test:landing` usa Playwright Core e Chrome local para verificar cinco posições do scroll, a reversão, desktop/tablet/celular, Lina, navegação e fallback. As capturas são gravadas em `LANDING_SCREENSHOT_DIR`; `LANDING_RECORD_VIDEO=1` também grava um vídeo WebM e exige o FFmpeg do Playwright.
- `npm test` executa os 90 testes do produto.
- `git diff --check` verifica espaços e conflitos simples no patch.

Na última medição isolada com Chrome headless local, o First Contentful Paint foi de 868 ms em desktop, 540 ms em tablet e 516 ms em celular. A contagem de `requestAnimationFrame` foi respectivamente 6, 8 e 12 quadros/s. Esse navegador usa renderização WebGL por software neste ambiente, e os números variam entre execuções; não demonstram desempenho em GPU real. FPS em dispositivos físicos e memória GPU ainda não foram medidos.

## Limites conhecidos

- Conexões, moedas, velas e etapas financeiras são ilustrativas; nenhuma representa operação ou cotação em tempo real.
- Os estados da Lina alternam imagens completas. Seu desenho atual não permite rigging de braços, olhos ou boca sem criar ou exportar outro ativo.
- Chat e voz da Lina exigem a conta demo e os serviços configurados no projeto; a landing oferece entrada para o Hub Lina.
- Reflexos das moedas usam luzes locais e materiais físicos, sem HDRI externo.
