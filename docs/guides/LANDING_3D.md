# Lina 3D e Experiência Cinematográfica da Damlu

## 1. Inventário e Storyboard dos Cinco Capítulos

A experiência preserva integralmente as rotas da Conta Global, o servidor Node, os contratos, os motores opcionais (FastAPI e Julia) e as ilustrações de fallback (`dist/assets/lina-*.webp`), substituindo a antiga composição por uma direção espacial tridimensional inspirada em interfaces espaciais contemporâneas ([Igloo Inc.](https://www.igloo.inc/)) adaptada à clareza editorial financeira da Damlu e fiel ao kit oficial de PNGs do Hacklab Glina 2026.

| Cap. | Seção | Direção de Cena 3D & GLSL | Interação da Lina, Globo e Controles |
| ---: | --- | --- | --- |
| **01** | **Mundo** (`#top`) | Campo estelar em 3 planos de profundidade, halo volumétrico diagonal em GLSL, Terra alinhada geograficamente ao Atlântico/Américas com relevo continental esmeralda, anéis orbitais e medalhões metálicos (`R$`, `$`, `€`). | Lina faz entrada animada (`Enter` → `Float`), acompanha o ponteiro com cabeça/tronco e responde ao parallax espacial. |
| **02** | **Brasil** (`#historia`) | Aproximação sobre o corredor Atlântico (**São Paulo → Nova York, Lisboa, Londres**) com arcos geodésicos tubulares e pulsos luminosos viajantes. | Lina aponta (`Point`) para a rede. Passar o mouse sobre os hubs no globo (ou usar os botões acessíveis por toque/teclado) destaca o anel alvo, acelera os pulsos e exibe card contextual educativo. |
| **03** | **Transparência** (`#transparencia`) | Globo desloca-se para foco secundário à esquerda; no centro-direita erguem-se 4 pedestais translúcidos em escada luminosa representando **01 Aporte em BRL → 02 Cotação + Spread → 03 IOF + Tarifas → 04 Valor Alocado**. | Lina assume postura pedagógica (`Explain`). Focar, tocar ou passar o mouse sobre qualquer card de etapa ilumina o pedestal 3D correspondente em tempo real. |
| **04** | **Lina** (`#lina`) | *Dolly-in* para plano médio-próximo com iluminação de recorte quente/ciano e aura suave sob a personagem; globo recua ao fundo. | Lina acena (`Wave`) em destaque, exibindo óculos redondos laranja, olhos em camadas com *catchlights*, rabo de cavalo em curva *S* e bolsa de massinhas. |
| **05** | **Convite** (`#final`) | Abertura épica de horizonte com a Terra iluminada sob a chamada principal e CTA central. | Lina comemora (`Celebrate`) e, ao acionar qualquer CTA de entrada na conta demo, executa `Exit` sincronizado com a transição. |

A arquitetura mantém **Three.js (MIT) + esbuild** com um diretor cinematográfico próprio baseado em interpolação amortecida (`smoothstep` + `damp`), entregando reversão contínua em qualquer direção do scroll sem introduzir dependências com licenças proprietárias restritivas (respeitando o item 13 do Edital nº 01/2026) e sem reescrever o painel para outro framework.

---

## 2. Modelagem Stylized 3D, Rigging e Pipeline Blender 4.5

- **Fonte editável**: [lina-3d/Lina.blend](../../lina-3d/Lina.blend)
- **Gerador e exportador procedural**: [lina-3d/build.py](../../lina-3d/build.py)
- ** Convenção de coordenadas**:
  - **Blender**: sistema métrico, chão em `Z = 0`, altura ~`1,76 m`, frente voltada para `−Y` (`−X` à esquerda do observador, `+X` à direita).
  - **GLB exportado**: `+Y` para cima e `+Z` para a frente da personagem (`export_yup=True`).

### Identidade Escultural e Materiais PBR
A personagem foi esculpida com superfícies subdivididas contínuas (*Subdivision Surface*), curvas NURBS perfiladas e *skinning* suave ponderado por distância entre ossos (eliminando juntas segmentadas):
- **Rosto e expressão**: cabeça estilizada com textura UV `128×128` de blush suave aerografado nas bochechas (`Face_Blush_Map`), nariz arrebitado, olhos expressivos em camadas (esclera, íris castanha, pupila, duplo *catchlight* e cílios superiores com pontas externas), sobrancelhas arqueadas e sorriso em *D* com cantos elevados, dentes superiores discretos e língua coral.
- **Cabelo e óculos**: calota craniana contínua integrada à franja repartida assimetricamente, costeletas laterais, as duas mechas finas arqueadas no topo da cabeça, elástico laranja e rabo de cavalo alto volumoso em curva *S*; óculos redondos finos em esmalte laranja-queimado apoiados no nariz e nas orelhas.
- **Figurino e acessórios**: camiseta creme de manga curta ligada a braços e mãos contínuos com polegar e quatro dedos; jardineira azul-petróleo *wide-leg* com textura PBR de sarja `64×64` (`Denim_Twill`), peitilho com bolso frontal, botões prateados, remendos arredondados nos joelhos e barras dobradas azul-gelo; tênis laranja-queimado com biqueira creme, entressola clara, sola marrom e cadarços; bolsa tiracolo bege com aba frontal laranja ondulada debruada em azul-petróleo, estrela aplicada e quatro bastões coloridos de massinha.

### Hierarquia do Armature `Lina` (21 ossos) e Animações (30 fps)
- **Tronco e cabeça**: `Root` → `Body` → `Chest` → `Head` (filhos: `Ponytail` → `PonytailTip`, `Jaw`, `Eye.L/R`, `Lid.L/R`, `Brow.L/R`) + `Bag` (filho de `Body`).
- **Membros superiores**: `Chest` → `Arm.L/R` → `Forearm.L/R` → `Hand.L/R`.
- **Membros inferiores**: `Body` → `Leg.L/R` → `Shin.L/R` → `Foot.L/R`.

| Grupo de Clipes | Nomes das Actions no `.blend` / `.glb` | Uso em Runtime |
| --- | --- | --- |
| Presença e deslocamento | `Idle`, `Enter`, `Float`, `Exit` | Repouso com respiração/piscada, entrada, flutuação espacial e saída |
| Gestos narrativos | `Wave`, `Point`, `Explain`, `Celebrate` | Acenar, indicar etapa/hub, explicar e comemorar |
| Estados do assistente | `Listen`, `Think`, `Speak` | Ouvindo, processando/pensando e falando com articulação mandibular |
| Visemas faciais | `Viseme_A`, `Viseme_O`, `Viseme_M` | Vogal aberta, arredondada e bilabial fechada preparadas no ativo |

### Regeneração e Orçamento de Ativos
```sh
blender -b -t 4 -P lina-3d/build.py
npm run build:landing
```

| Variante GLB (Draco nível 6) | Triângulos | Tamanho de transferência | Meta de transferência | Uso |
| --- | ---: | ---: | ---: | --- |
| `dist/assets/lina.glb` | 25.450 | 308,8 KiB | ≤ 320 KiB | Landing em desktop e tablet |
| `dist/assets/lina-mobile.glb` | 12.393 | 255,9 KiB | ≤ 260 KiB | Landing móvel, companheira do painel e modal de voz |

O decodificador Draco provém do pacote `three` sob [licença Apache 2.0](../../dist/assets/draco/LICENSE). A base cartográfica terrestre deriva de [Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson) (domínio público).

---

## 3. Companheira Lina 3D Unificada no Painel e Panorama Guiado

No painel (`dist/app.js`, `dist/lina-presence.js`, `dist/features/education.js`, `dist/investor-shell.css`), a presença estática e a faixa superior antiga foram unificadas em uma única **Companheira Lina 3D flutuante** (`#lina-widget.lina-companion`) montada em `#lina-root`:

1. **Persistência de contexto WebGL**: O estágio `#lina-companion-portrait[data-preserve-dom]` usa enquadramento expressivo de busto/meio-corpo (30° FOV) com iluminação de três pontos e permanece vivo durante toda a navegação entre as 12 áreas e o Sandbox, sem recriar o `<canvas>`.
2. **Deslocamento seguro entre âncoras**: Quando uma tela aciona `window.__lina.say(...)` ou quando a pessoa navega a partir do tour guiado, `resolveSafeAnchor()` verifica geometricamente (`getBoundingClientRect`) se a faixa superior direita do cabeçalho está livre de campos, botões, tabelas, gráficos e `<dialog>` abertos antes de deslizar suavemente a Lina (`data-spot="guide"`), retornando ao canto seguro caso haja qualquer colisão.
3. **Reação aos estados reais e controles**: A animação reflete `idle`, `pointing`, `explaining`, `celebrating`, `listening`, `thinking`, `speaking` e `unavailable`. A barra integrada oferece **Abrir chat**, **Iniciar voz**, **Pausar animação** (`setPaused(true)`, encerrando o loop `requestAnimationFrame` sem custo de GPU por quadro) e **Ocultar Lina** (recolhendo o estágio 3D e liberando recursos WebGL). Durante chamadas Vapi (`#voice-overlay`), o retrato 3D assume destaque central no diálogo da sessão existente.
4. **Intenção *"Lina, me explique tudo sobre a aplicação"* (`dist/groq-chat.js`)**: Funciona localmente em português e inglês, apresentando como as quatro etapas da jornada conectam as 12 áreas do produto, exibindo botões de aprofundamento por área e links diretos de navegação, mantendo caráter fictício explícito, abstenção quando faltam evidências e vedação a recomendações de investimento ou pedidos de senhas/chaves.

---

## 4. Desempenho, Acessibilidade e Validação

- **Acessibilidade**: Usa navegação imediata com `prefers-reduced-motion: reduce`, mantém a cena 3D ativa quando há WebGL e oferece controles `Pausar animação` / `Ocultar Lina` no painel, mantém títulos, etapas e conexões do globo 100% operáveis por teclado e leitores de tela, e nunca inicia microfone ou síntese de voz sem clique explícito.
- **Limites gráficos**: Framebuffer da landing limitado a `1,65 MP`, DPR do retrato limitado a `1,5`, suspensão imediata em abas ocultas (`visibilitychange` + `IntersectionObserver`) e descarte explícito de geometrias, texturas, materiais e contexto WebGL ao desmontar ou ocultar, com fallback automático para WebP estático se WebGL falhar.
- **Comandos de verificação**:
  - `npm test` — compila contratos e executa os 96 testes automatizados do domínio, políticas, contratos e contexto da Lina.
  - `npm run test:landing` — valida em Chrome headless (`desktop` 1440×900, `tablet` 768×1024, `mobile` 390×844) os 5 capítulos, reversão de scroll, seleção de hubs, gate do simulador, tour bilíngue completo PT/EN, navegação entre telas com `<canvas>` persistente, pausa/ocultação, indisponibilidade de voz, eventos de chamada Vapi e animação padrão com `reduced-motion` e fallback sem WebGL.

As capturas atualizadas de validação da landing e de quatro telas do painel estão em [artifacts/lina-preview](../../artifacts/lina-preview).
