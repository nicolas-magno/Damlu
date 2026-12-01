# Lina 3D e landing da Damlu

## Inventário e storyboard

A experiência reaproveita as cinco seções HTML, as rotas da conta demo, a textura terrestre, as moedas e as ilustrações da Lina. Os PNGs originais do kit do Hacklab Glina orientaram a silhueta, o rabo de cavalo, os óculos laranja, a jardineira azul-petróleo, os tênis e a bolsa de massinha. As versões WebP do repositório aparecem quando a cena tridimensional está desativada ou indisponível. A referência de movimento e profundidade foi [Igloo Inc.](https://www.igloo.inc/).

| Capítulo | Cena | Ação |
| --- | --- | --- |
| Mundo | Terra suspensa, atmosfera, moedas e Lina flutuando | Explorar a conta global |
| Brasil | Aproximação da Terra, arcos e Lina apontando para a rede | Explorar São Paulo, Nova York e Lisboa |
| Transparência | Globo deslocado, moedas e etapas da conversão em HTML | Abrir o simulador |
| Lina | Lina em primeiro plano, com aceno e acompanhamento do ponteiro | Acessar o Hub Lina |
| Convite | Globo recua e Lina comemora | Explorar a conta demo |

Os pontos e as conexões são ilustrativos. Botões HTML selecionam as mesmas conexões por toque ou teclado. O scroll nativo interpola posição, escala, câmera e luz em ambas as direções. A GLSL da atmosfera calcula o brilho na borda da Terra. Three.js e esbuild já sustentavam esse fluxo. O diretor em JavaScript resolve a composição e a reversão, então a integração usa as dependências existentes.

## Blender e exportação

Fonte editável em [lina-3d/Lina.blend](../lina-3d/Lina.blend), gerada por [lina-3d/build.py](../lina-3d/build.py). O Blender usa metros, chão em Z=0 e personagem voltada para −Y. O GLB usa Y para cima e +Z para a frente da personagem. A altura em repouso é de aproximadamente 1,8 m. Partes do rosto, roupas e acessórios permanecem separadas no Blender para edição.

O armature `Lina` tem 15 ossos. `Root` controla deslocamento e `Body` é pai da cabeça, braços e pernas. Cada braço tem antebraço articulado. `Head` controla mandíbula, rabo de cavalo, olhos e pálpebras. Os clipes usam 30 fps e amostras de respiração, piscada e direção do olhar. A aplicação acrescenta ao olhar o deslocamento amortecido do ponteiro.

| Clipes | Uso |
| --- | --- |
| `Idle`, `Enter`, `Float`, `Exit` | Repouso, entrada, flutuação e saída |
| `Wave`, `Point`, `Explain`, `Celebrate` | Acenar, apontar, explicar e comemorar |
| `Listen`, `Think`, `Speak` | Escutar, processar e falar |
| `Viseme_A`, `Viseme_O`, `Viseme_M` | Boca aberta, arredondada e fechada, editáveis no Blender |

No navegador, o início e o fim da fala acionam o clipe `Speak`, com abertura aproximada da boca. Os três visemas ficam disponíveis no ativo para integrações que forneçam sincronização fonética.

Para regenerar a fonte procedural e as duas variantes web com Blender 4.5:

```sh
blender -b -t 4 -P lina-3d/build.py
npm run build:landing
```

O script salva a fonte antes de agrupar as malhas por material. Ao editar diretamente o `.blend`, mantenha a fonte editável, replique o agrupamento e a decimação da variante móvel, e exporte cada versão como GLB com +Y para cima, animações `Actions`, texturas JPEG e compressão Draco. Reexecutar o script recompõe a fonte a partir do Python. Cada material usa Principled BSDF. A textura JPEG de trama do macacão tem 64 × 64 pixels e está empacotada no Blender. O restante usa cores e parâmetros PBR. O decodificador Draco vem do pacote Three.js e usa a [licença Apache 2.0](../dist/assets/draco/LICENSE). A textura da Terra deriva de [Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson), em domínio público.

| Modelo | Triângulos | Transferência | Buffers decodificados¹ | Meta de transferência |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 34.344 | 294 KiB | 1,23 MiB | ≤ 320 KiB |
| Celular e painel | 14.756 | 244 KiB | 0,52 MiB | ≤ 260 KiB |

¹ Soma dos accessors de vértices e índices do glTF. A trama decodificada em RGBA8, com mipmaps, ocupa cerca de 21 KiB adicionais. O total de GPU inclui framebuffer, texturas da Terra, geometria restante e caches do driver.

## Painel, chat e voz

`dist/app.js` monta um espaço para a Lina no fluxo do painel, antes do conteúdo de cada rota. O nó da personagem persiste entre telas. O controlador reage a dicas contextuais e aos estados de chat e voz vindos de `dist/features/education.js`. Durante uma chamada ele usa o diálogo da sessão existente. Os controles abrem o chat, iniciam voz, pausam a animação e ocultam a personagem. Voz e ditado só começam por ação da pessoa.

O reconhecimento do panorama e as descrições das rotas ficam em `dist/groq-chat.js`. O widget entrega o panorama localmente em português ou inglês, oferece as 12 áreas e liga cada explicação à sua tela. Dúvidas de conteúdo continuam passando pelo serviço existente. Quando ele falha, o fallback usa o mapa do produto e indica onde verificar informações que não consegue confirmar. A voz usa o mesmo mapa no prompt da sessão, respeitando o contexto estruturado permitido pela tela atual.

## Desempenho e validação

A landing exibe HTML e um globo estático enquanto carrega o módulo WebGL. O modelo compacto é selecionado por largura ou ponteiro de toque. A landing limita o framebuffer a 1,65 milhão de pixels. O painel limita o DPR a 1,35 e renderiza a Lina quando ela está visível. As duas cenas suspendem os quadros quando a aba fica oculta e descartam recursos WebGL ao sair. Perda de contexto, preferência por movimento reduzido ou efeitos desligados mostram os ativos estáticos.

Metas em dispositivos físicos representativos, com cache limpo e rede 4G para celular: primeiro conteúdo em até 1,5 s, Lina visível em até 3,5 s, ao menos 45 quadros/s em desktop e 30 em tablet/celular durante o scroll, e até 64 MiB de GPU para a cena. Medir com gravação do Performance no navegador, captura da memória gráfica e repetições com e sem cache.

| Chrome headless local, renderização por software | Primeiro conteúdo | Modelo pronto | Quadros/s |
| --- | ---: | ---: | ---: |
| Desktop 1440 × 900 | 264 ms | 3.069 ms | 8 |
| Tablet 768 × 1024 | 284 ms | 2.289 ms | 8 |
| Celular 390 × 844 | 292 ms | 1.856 ms | 16 |

Os números registram uma execução local e variam entre rodadas. Fluidez, memória de GPU em aparelhos físicos e chamada real em um provedor de voz continuam pendentes de medição.

- `npm test` executa a suíte do produto.
- `npm run test:landing` usa Chrome local e servidor isolado. Cobre etapas da landing, reversão, pontos interativos, acesso ao painel, conversa bilíngue, navegação, persistência da Lina e fallbacks. A checagem de eventos de voz usa um SDK simulado.
- `LANDING_SCREENSHOT_DIR` define o destino das capturas. `LANDING_VIEWPORT` permite restringir a execução a `desktop`, `tablet` ou `mobile`. `LANDING_RECORD_VIDEO=1` também grava WebM com o FFmpeg do Playwright.

As capturas de validação estão em [artifacts/lina-preview](../artifacts/lina-preview).
