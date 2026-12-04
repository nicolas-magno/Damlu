# Lina 3D e Experiência Cinematográfica da Damlu

## 1. Inventário e Storyboard dos Cinco Capítulos

A experiência integra o modelo inspirado na referência visual da Lina à apresentação da Conta Global e ao painel. As ilustrações `dist/assets/lina-*.webp` servem como alternativa quando o modelo 3D está indisponível.

| Cap. | Seção | Direção de Cena 3D & GLSL | Interação da Lina, Globo e Controles |
| ---: | --- | --- | --- |
| **01** | **Mundo** (`#top`) | Fundo da cena durante o carregamento. O primeiro quadro texturizado revela a Terra centrada no Atlântico, com anéis orbitais e medalhões metálicos (`R$`, `$`, `€`). | Em telas largas, Lina acena na chegada (`wave_hello` → `walk_float`) e acompanha o ponteiro com cabeça e tronco. |
| **02** | **Brasil** (`#historia`) | Aproximação sobre o corredor Atlântico (**São Paulo → Nova York, Lisboa, Londres**) com arcos geodésicos tubulares e pulsos luminosos viajantes. | Lina aponta (`point_focus`) para a rede. Passar o mouse sobre os hubs no globo (ou usar os botões acessíveis por toque/teclado) destaca o anel alvo, acelera os pulsos e exibe card contextual educativo. |
| **03** | **Transparência** (`#transparencia`) | Globo desloca-se para foco secundário à esquerda; no centro-direita erguem-se 4 pedestais translúcidos em escada luminosa representando **01 Aporte em BRL → 02 Cotação + Spread → 03 IOF + Tarifas → 04 Valor Alocado**. | Lina assume postura pedagógica (`explain_open_hands`). Focar, tocar ou passar o mouse sobre qualquer card de etapa ilumina o pedestal 3D correspondente em tempo real. |
| **04** | **Lina** (`#lina`) | O globo recua. Lina ocupa uma área própria ao lado do texto em telas largas e entre o título e a descrição em telas estreitas. | Lina acena (`wave_hello`) e abre, por clique, toque ou teclado, um convite para o chat da conta demo. |
| **05** | **Convite** (`#final`) | Abertura épica de horizonte com a Terra iluminada sob a chamada principal e CTA central. | Lina comemora (`celebrate`) e, ao acionar qualquer CTA de entrada na conta demo, executa `Exit` sincronizado com a transição. |

A arquitetura mantém **Three.js (MIT) + esbuild** com um diretor cinematográfico próprio baseado em interpolação amortecida (`smoothstep` + `damp`), entregando reversão contínua em qualquer direção do scroll sem introduzir dependências com licenças proprietárias restritivas (respeitando o item 13 do Edital nº 01/2026) e sem reescrever o painel para outro framework.

Os links entre capítulos orientam o percurso da rota cambial ao convite final. A ilustração estática do globo aparece quando a cena fica indisponível ou quando o navegador pede movimento reduzido. Em telas estreitas, a Lina entra em cena no capítulo dedicado a ela e no convite final.

---

## 2. Modelagem Stylized 3D, Rigging e Pipeline Blender 4.5

- **Fonte editável**: [lina-3d/Lina.blend](../../lina-3d/Lina.blend)
- **Gerador e exportador procedural**: [lina-3d/build.py](../../lina-3d/build.py)
- **Convenção de coordenadas**:
  - **Blender**: sistema métrico, chão em `Z = 0`, altura ~`1,76 m`, frente voltada para `−Y` (`−X` à esquerda do observador, `+X` à direita).
  - **GLB exportado**: `+Y` para cima e `+Z` para a frente da personagem (`export_yup=True`).

### Identidade Escultural e Materiais PBR
A personagem foi esculpida com superfícies subdivididas contínuas (*Subdivision Surface*), curvas NURBS perfiladas e *skinning* suave ponderado por distância entre ossos (eliminando juntas segmentadas):
- **Rosto e expressão**: cabeça estilizada com textura UV `128×128` de blush suave aerografado nas bochechas (`Face_Blush_Map`), nariz arrebitado, olhos expressivos em camadas (esclera, íris castanha, pupila, duplo *catchlight* e cílios superiores com pontas externas), sobrancelhas arqueadas e sorriso discreto com cantos elevados e língua coral nas expressões de boca aberta.
- **Cabelo e óculos**: calota craniana contínua integrada à franja repartida assimetricamente, costeletas laterais, uma mecha fina no topo da cabeça, elástico castanho e rabo de cavalo alto volumoso em curva *S*; óculos redondos finos em esmalte laranja-queimado apoiados no nariz e nas orelhas.
- **Figurino e acessórios**: camiseta creme de manga curta ligada a braços e mãos contínuos com polegar e quatro dedos; jardineira jeans azul-clara com sarja procedural e mapa de normais, bolso frontal, botões prateados e barras dobradas; calçados bege com sola marrom; bolsa tiracolo clara, com alça marrom, aba terracota ondulada, estrela azul e três peças arredondadas em amarelo, creme e laranja.

### Rig e gestos (30 fps)

O armature de 37 ossos tem controles de tronco e cabeça, olhos, mandíbula, pálpebras, sobrancelhas, dedos, rabo de cavalo em duas seções, bolsa e três peças decorativas animáveis.

| Grupo | Actions no Blender e clipes nos GLBs | Uso |
| --- | --- | --- |
| Presença e deslocamento | `idle`, `walk_float`, `Enter`, `Exit` | Repouso com respiração e piscadas, deslocamento, entrada e saída |
| Gestos narrativos | `wave_hello`, `point_focus`, `explain_open_hands`, `celebrate` | Aceno, indicação de etapas, gesto com palmas para cima e comemoração |
| Assistente | `listen`, `think`, `talk` | Escuta, espera e fala |
| Visemas | `Viseme_A`, `Viseme_O`, `Viseme_M` | Poses de referência editáveis para a boca |

Os dois GLBs expõem os morph targets `blink_L`, `blink_R`, `smile`, `curious`, `mouth_open`, `mouth_o` e `mouth_e`. O mixer mescla os gestos em 0,45 s e retorna ao repouso ao concluir gestos pontuais. As sessões de voz usam o estado de fala emitido pelo Vapi. O chat de texto e a voz simulam a articulação com os morphs da boca durante a resposta.

Para acrescentar um gesto, defina a pose em `POSES` no gerador, com quadros intermediários e nome de exportação em `EXPORT_CLIPS`. Regenere os ativos, verifique a Action e a faixa NLA no Blender e associe o clipe ao estado em `src/lina-3d.js`. Gestos pontuais também entram em `ONE_SHOTS`.

### Regeneração e Orçamento de Ativos
```sh
blender --background --threads 4 --python-exit-code 1 --python lina-3d/build.py
npm run build:landing
npm run build:lina
```

| Variante GLB (Draco nível 6) | Triângulos | Tamanho de arquivo | Uso |
| --- | ---: | ---: | --- |
| `dist/assets/lina.glb` | 28.106 | 445,1 KiB | Landing em desktop e tablet |
| `dist/assets/lina-mobile.glb` | 15.692 | 394,4 KiB | Landing móvel, companheira do painel e modal de voz |

Os morphs faciais permanecem nas duas variantes. A versão móvel simplifica as outras malhas e reduz o custo de renderização. O decodificador Draco provém do pacote `three` sob [licença Apache 2.0](../../dist/assets/draco/LICENSE). A base cartográfica terrestre deriva de [Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson) (domínio público).

---

## 3. Companheira Lina 3D Unificada no Painel e Panorama Guiado

No painel (`dist/app.js`, `dist/lina-presence.js`, `dist/features/education.js`, `dist/investor-shell.css`), a presença estática e a faixa superior antiga foram unificadas em uma única **Companheira Lina 3D flutuante** (`#lina-widget.lina-companion`) montada em `#lina-root`:

1. **Persistência de contexto WebGL**: O estágio `#lina-companion-portrait[data-preserve-dom]` usa enquadramento expressivo de busto/meio-corpo (30° FOV) com iluminação de três pontos e permanece vivo durante toda a navegação entre as 12 áreas e o Sandbox, sem recriar o `<canvas>`.
2. **Deslocamento seguro entre âncoras**: Quando uma tela aciona `window.__lina.say(...)` ou quando a pessoa navega a partir do tour guiado, `resolveSafeAnchor()` verifica geometricamente (`getBoundingClientRect`) se a faixa superior direita do cabeçalho está livre de campos, botões, tabelas, gráficos e `<dialog>` abertos antes de deslizar suavemente a Lina (`data-spot="guide"`), retornando ao canto seguro caso haja qualquer colisão.
3. **Reação aos estados reais e controles**: A animação reflete `idle`, `pointing`, `explaining`, `celebrating`, `listening`, `thinking`, `speaking` e `unavailable`. A barra integrada oferece **Abrir chat**, **Iniciar voz**, **Pausar animação** (`setPaused(true)`, encerrando o loop `requestAnimationFrame` sem custo de GPU por quadro) e **Ocultar Lina** (recolhendo o estágio 3D e liberando recursos WebGL). Durante chamadas Vapi (`#voice-overlay`), o retrato 3D assume destaque central no diálogo da sessão. O foco de campo e a ajuda apontam para o controle pertinente. Conclusões de Pix simulado, câmbio e cadastro disparam celebração. Erros de formulário e pendências de compliance acionam ajuda contextual.
4. **Intenção *"Lina, me explique tudo sobre a aplicação"* (`dist/groq-chat.js`)**: Funciona localmente em português e inglês, apresentando como as quatro etapas da jornada conectam as 12 áreas do produto, exibindo botões de aprofundamento por área e links diretos de navegação, mantendo caráter fictício explícito, abstenção quando faltam evidências e vedação a recomendações de investimento ou pedidos de senhas/chaves.

---

## 4. Desempenho, Acessibilidade e Validação

- Com `prefers-reduced-motion: reduce`, a landing usa navegação imediata e poses estáticas, e o painel usa WebP. O painel oferece os controles `Pausar animação` e `Ocultar Lina`. Os atalhos dos capítulos, as etapas, os pontos do globo e o convite para o chat aceitam teclado. Microfone e síntese de voz dependem de uma ação explícita.
- **Limites gráficos**: Framebuffer da landing limitado a `1,65 MP`, DPR do retrato limitado a `1,5`, suspensão imediata em abas ocultas (`visibilitychange` + `IntersectionObserver`) e descarte explícito de geometrias, texturas, materiais e contexto WebGL ao desmontar ou ocultar, com fallback automático para WebP estático se WebGL falhar.
- **Comandos de verificação**:
  - `npm test` — compila contratos e executa os testes automatizados do domínio, políticas, contratos e contexto da Lina.
  - `npm run test:landing` — cobre os cinco capítulos em Chrome headless a 1440×900, 768×1024 e 390×844. Também verifica o fluxo do convite até o chat após o login, a persistência do canvas, o tour bilíngue, os eventos de voz simulados, o movimento reduzido e o fallback sem WebGL. Use `LANDING_SCREENSHOT_DIR` para escolher o diretório das capturas.
