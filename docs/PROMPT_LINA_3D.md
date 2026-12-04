# Prompt — Lina 3D e landing cinematográfica da Damlu

Você é uma equipe de direção de arte 3D, animação, engenharia WebGL e experiência de produto. Trabalhe sobre a aplicação Damlu existente e entregue uma Lina 3D criada no Blender, uma landing cinematográfica refatorada e uma presença interativa da personagem dentro do painel.

## Contexto do produto

A Damlu é uma demonstração educativa de investimento internacional, com operações e valores fictícios. A landing atual conta uma história em cinco capítulos e usa um globo Three.js. O painel contém Portfólio, Depósito Pix, Câmbio, Ativos, Cotas, Mercado, Extrato, Cadastro, Sucessão, Segurança, Hub Lina e Central de Ajuda. Preserve esses fluxos e a identidade visual da Lina existente: cabelo castanho preso, óculos redondos laranja, jardineira azul e personalidade acolhedora. Consulte os ativos em `dist/assets/lina-*.webp` como referência de personagem.

## Direção visual

Busque o impacto espacial e a resposta ao movimento vistos em [igloo.inc](https://www.igloo.inc/) e nas imagens de referência fornecidas, sem reproduzir sua cena, composição ou ativos. A identidade da Damlu deve combinar profundidade, luz volumétrica sutil, transições cinematográficas e tipografia forte com a clareza necessária a um produto financeiro. A interação do mouse deve produzir parallax, mudança de luz, reação da Lina e resposta contextual do globo; toque e teclado devem ter equivalentes úteis.

## Lina no Blender

Modele uma personagem estilizada de corpo inteiro, fiel à arte atual, com silhueta legível em tamanhos pequenos. Entregue arquivo `.blend` organizado, rig de corpo e rosto, expressões e animações nomeadas: repouso, entrada, caminhada ou flutuação, aceno, apontar, ouvir, pensar, falar, explicar, comemorar e saída. Inclua piscadas, direção do olhar e movimentos discretos de respiração. Prepare visemas ou controles faciais para sincronização aproximada com a fala. Exporte `.glb` validado no navegador, com materiais PBR, texturas compactadas e versões de menor custo para celular. Documente escala, orientação, hierarquia, nomes das animações e orçamento de polígonos e memória.

## Landing

Mantenha a jornada em cinco capítulos — mundo, Brasil, transparência, Lina e convite final —, mas redesenhe a narrativa visual. A Lina deve entrar de forma marcante e interagir com o globo e com os elementos de cada capítulo. Refatore o globo como objeto central: superfície terrestre própria, atmosfera, rede de conexões, pontos de interesse, arcos e pulsos com profundidade. Use transições reversíveis controladas pelo scroll. O mouse deve afetar câmera, iluminação e detalhes da cena com amortecimento; o globo pode revelar informações ao passar sobre pontos, sem sugerir operações ou cotações reais. Evite que efeitos visuais prejudiquem leitura, navegação ou chamadas para ação.

## Lina dentro da aplicação

Substitua a presença visual estática por uma Lina 3D persistente e discreta. Ela pode se deslocar entre posições seguras da interface para indicar uma etapa, acompanhar um tutorial ou chamar atenção para uma informação, sem cobrir campos, botões, gráficos ou diálogos. A personagem deve reagir aos estados reais do assistente — ouvindo, processando, falando e indisponível — e permitir abrir chat, iniciar voz, pausar ou dispensar sua presença. Preserve as funções de chat e voz existentes; não crie um segundo assistente independente.

## Conversa sobre toda a Damlu

Implemente a intenção “Lina, me explique tudo sobre a aplicação” como um panorama guiado, em linguagem simples, das áreas do produto e de como elas se conectam. Após o panorama, ofereça aprofundamento por área e navegação para a tela correspondente. Respostas sobre regras, custos, saldos ou operações devem usar dados e fontes disponíveis na aplicação, indicar incerteza quando faltarem evidências e deixar claro o caráter fictício da demonstração. A Lina não deve recomendar investimentos nem pedir senhas ou chaves. A conversa deve funcionar em português e inglês e manter uma resposta local útil quando os serviços opcionais estiverem indisponíveis.

## Engenharia

Avalie Three.js/WebGL com GSAP para direção de cena e transições. Svelte só deve ser introduzido se houver ganho demonstrável que justifique migrar a arquitetura JavaScript atual; evite uma reescrita do painel sem necessidade. Use shaders GLSL personalizados apenas onde contribuírem para atmosfera, materiais ou transições. Texto SDF e glitch podem aparecer em momentos expressivos da narrativa, mas títulos, explicações, navegação e controles devem continuar acessíveis em HTML. Planeje carregamento progressivo, compressão de modelos e texturas, limite de resolução do canvas, pausa em abas ocultas, descarte de recursos GPU e fallback estático para WebGL indisponível.

## Acessibilidade e desempenho

Respeite `prefers-reduced-motion`, ofereça controle para reduzir ou desligar efeitos, não inicie áudio ou microfone automaticamente e mantenha foco, teclado e leitores de tela funcionais. Valide desktop, tablet e celular. Defina metas mensuráveis de tamanho dos ativos, tempo de carregamento, fluidez e memória; meça em dispositivos reais antes de declarar o resultado otimizado.

## Entregas e critério de conclusão

Apresente primeiro um inventário do que será reaproveitado, uma proposta visual com storyboard dos cinco capítulos, o plano de animações da Lina e a arquitetura de integração com o assistente atual. Depois produza os ativos Blender, implemente a experiência, documente o pipeline de exportação e execute testes de navegação, conversa, acessibilidade e desempenho. Mostre capturas ou vídeo da landing e da Lina em pelo menos três telas do painel. Considere concluído somente quando a personagem 3D, o globo e a conversa funcionarem juntos, inclusive no pedido de explicação geral da aplicação.

## Pontos de partida no repositório

- `src/landing-scene.js`: cena Three.js e globo atuais.
- `src/landing-lina.js`: presença 2D da Lina na landing.
- `dist/features/landing.js`: cinco capítulos e direção por scroll.
- `dist/features/education.js`: widget de chat e voz da Lina.
- `dist/groq-chat.js`: instruções e resposta local do assistente.
- `docs/LANDING_3D.md`: arquitetura e limites da implementação atual.
