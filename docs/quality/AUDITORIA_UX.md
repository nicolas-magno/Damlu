# Auditoria de UX da Damlu

Ensaio local em 1º de dezembro de 2026 com contas e operações fictícias. As referências do projeto são o [catálogo oficial dos desafios v3](../contexto/desafios-v3.pdf), o [dossiê, seção 10](../contexto/HACKLAB_GLINA_2026_DOSSIE.md#10-edital-oficial--regras-que-prevalecem) e a [cobertura auditada](COBERTURA.md). O [roteiro da demo](ROTEIRO_DEMO.md) mostra uma ação e sua evidência por desafio.

## Heurísticas

| Heurística | Aplicação e conferência |
|---|---|
| Visibilidade do estado | O login anuncia envio e falha. Chat, Pix e mercado usam regiões de status. O histórico do chat expõe `aria-busy` durante a consulta. |
| Correspondência com o mundo real | Os simuladores destacam o total, preservam a memória de cálculo e usam termos como “Quanto pago?” e “Quanto recebo?”. |
| Controle e liberdade | Escape fecha a conversa ou a chamada. Um segundo Escape recolhe as opções da Lina. Revisões de Pix e câmbio oferecem volta antes da confirmação. |
| Consistência | “Trilha da Lina” nomeia a área na navegação, busca, roteiro e página. “Iniciar lição” abre a atividade. “Abrir chat” abre uma conversa. |
| Prevenção de erros | Limites de valor, carteira, carência e jurisdição continuam explícitos no contexto da operação. O formulário de transferência P2P mostra como corrigir a quantidade. |
| Reconhecimento | As opções da Lina sinalizam expansão e identificam o painel associado. O chat mostra a área atual. As fontes das respostas ficam visíveis junto ao conteúdo. |
| Flexibilidade e eficiência | A navegação principal e as opções de cada área levam às etapas D01–D10. Tab e Enter acionam o CTA, o menu e o chat. Os botões dos capítulos oferecem acesso sem interação com o globo. |
| Estética e minimalismo | Spread e IOF têm detalhes recolhidos, e valores finais recebem destaque tipográfico. Na abertura móvel, a Lina fica acima do texto e o CTA tem uma área própria. |
| Diagnóstico e recuperação | Login preserva o e-mail após falha. Voz indisponível deixa a digitação acessível. Sucessão, Pix, documentos e registro de canais oferecem recuperação junto ao aviso. |
| Ajuda e documentação | Dicas da Lina, fontes e regras aparecem na etapa correspondente. Cota, extrato e compliance permitem conferir a origem do dado. |

## Estados por fluxo

A matriz combina inspeção de código com os fluxos exercitados no ensaio. O cabeçalho “Confirmação” indica o resultado observável da interação local.

| Fluxo | Vazio | Carregando | Falha e recuperação | Confirmação | Indisponibilidade |
|---|---|---|---|---|---|
| D01 · Trilha da Lina | Chat apresenta a Lina e sugere uma pergunta. Perfil pede respostas iniciais. | Chat anuncia escrita e desabilita envio. A avaliação da lição desabilita a ação durante a consulta. | Questões sem resposta pedem preenchimento. Serviço de texto indisponível aciona resposta local identificada. | Pré/pós por conceito e feedback do quiz. | Voz oferece texto. Projeção mantém cenário simplificado e permite tentar Monte Carlo novamente. |
| D02 · Simulador | Valor insuficiente explica o mínimo para cobrir custos. | Cálculo síncrono no navegador. | Teto inválido ou custo acima do teto aparece no recibo. | Recibo detalha custo, valor líquido e cotas. | Modo privado orienta a mostrar valores antes de simular. |
| D03 · Extrato | Mês e categoria sem movimentos têm mensagens próprias. | Extrato e consulta da tela são imediatos no navegador. | Perguntas sem fonte recebem abstenção e orientação. | Resposta com linhas de origem e decomposição mensal. | Informe anual sem posições ou indisponível tem texto específico. |
| D04 · Cadastro | Primeiro passo oferece preenchimento fictício. | Validação local por etapa. | Prova ilegível ou vencida explica a pendência e oferece “Corrigir comprovante”. | “Enviado para revisão simulada”, com ação de edição. | Parecer e OCR são simulados. |
| D05 · Cotas | Carteira sem posições ou eventos explica a condição. | A consulta exibe “Consultando Sepolia…”. | Endereço inválido pede o formato correto. Falha de RPC oferece nova consulta. | Etapas de emissão, custódia, transferência e resgate. Em rede configurada, reconciliação por bloco. | Sem contrato/RPC, a consulta orienta a configuração. O histórico fictício está no Laboratório de cenários. |
| D06 · Sucessão | Histórico sem alterações tem mensagem. | “Carregando famílias fictícias…”. | Falha da fixture oferece “Tentar novamente”. Percentuais incorretos e contestação explicam a suspensão. | Eventos e decisões constam no histórico. | Ações suspensas explicam a pendência ou o quórum. |
| D07 · Documentos e ajuda | Busca informa quantidade de documentos. | Fontes, documento selecionado e busca de resposta têm status próprio. | Documento indisponível oferece tentativa. Pergunta sem base pode ser encaminhada. | Cláusula exata com foco, data de referência e protocolo persistido. | Resposta parcial, rede indisponível e HTTP 429 verificados em 390 px e por teclado. |
| D08 · Pix | Formulário de primeira cobrança. | Status persistente de consulta/processamento fica fora da região ocupada. | Erro, cobrança vencida ou pendência oferecem nova tentativa conforme a etapa. | Comprovante, linha do tempo e duração exibida. | Sessão expirada orienta login. Sem testnet, o recibo identifica o cenário local. |
| D09 · Mercado | Mercado informa ausência de posição ou oferta. | Leitura de lastro anuncia consulta a Sepolia. | Transferência bloqueada mostra motivo e ação. Repetição com quantidade corrigida foi ensaiada. | Transferência concluída no cenário e saldo atualizado. | Reserva local continua visível quando Sepolia está indisponível. |
| D10 · Segurança | Campo orienta formatos válidos e exemplos fictícios. | Registro anuncia carregamento e a consulta em andamento. | Canal desconhecido orienta confirmar por um canal conhecido. Falha de rede permite recarregar o registro e reavaliar a consulta. | Canal conhecido mostra origem e registro assinado. | Assinatura inválida ou fora da vigência orienta procurar suporte. |

## Teclado e conteúdo acessível

| Transição | Foco inicial na transição | Foco ao voltar | Conteúdo acessível conferido |
|---|---|---|---|
| CTA → login | Título “Login”. Tab seguinte chega ao e-mail. | Navegação do navegador volta à landing. | Título e descrição da conta fictícia, campo “E-mail” e botão “Entrar com e-mail”. |
| Menu móvel | “Abrir menu”. Tab entra nas opções quando expandido. | Escape devolve ao botão do menu. | Estado expandido/recolhido e destino indicado pelo cabeçalho ao acionar um capítulo. |
| Opções da Lina → chat | Botão “Mostrar opções da Lina”, seguido do campo “Mensagem para Lina” ao abrir o chat. | Fechar ou Escape devolve a “Abrir chat”. Outro Escape devolve ao botão de opções recolhido. | Nome do diálogo e do campo, histórico em `log`, estado ocupado e texto alternativo quando a voz falha. |
| Resposta atrasada no chat | Tab sai do campo e chega a “Ditar mensagem” durante a espera. | A resposta preserva o foco e o rascunho seguinte. | “Lina está escrevendo…” e estado ocupado até chegar a resposta local. |
| Perfil → lição | “Iniciar lição” move o foco ao título da lição do perfil. | Os botões de modo permitem voltar a “Perfil de investidor”. | O modo ativo tem estado pressionado. |
| Voz | “Encerrar chamada” no diálogo. | Escape encerra e devolve a “Iniciar voz”. | “Lina está ouvindo”, “Lina está pensando” e “Lina está falando”, com eventos de SDK simulados. |
| Tour → Câmbio/Ativos | Título da tela de destino. | Fechar a conversa devolve a “Abrir chat”. | Link PT/EN nomeia a tela que será aberta. |

O teste inspeciona foco, papéis, nomes, estados e mensagens disponíveis na árvore de acessibilidade do Chrome. O Orca estava instalado, sem leitor ativo na sessão. A fala em leitor de tela interativo consta como evidência pendente.

## Desempenho antes e depois

Chrome 155.0.8059.39 headless, SwiftShader explícito, DPR 1, servidor Node local e requisições externas bloqueadas no benchmark. A base foi `83fc8e3`. Cada célula mostra antes → depois. Tempos em ms desde a navegação. O CTA e o login foram medidos em uma segunda página, com o bundle da cena bloqueado. Quadros/s representam callbacks de `requestAnimationFrame` em uma janela de 1,5 s após o primeiro quadro pronto e o modelo carregado.

| Largura | FCP | CTA acionável | Login acionável | Cena pronta | Lina pronta | Quadros/s |
|---|---:|---:|---:|---:|---:|---:|
| Desktop 1440 × 900 | 1.236 → 116 | 574 → 412 | 1.238 → 1.139 | 2.415 → 2.401 | 2.488 → 2.484 | 2 → 6 |
| Tablet 768 × 1024 | 88 → 192 | 405 → 330 | 940 → 1.413 | 2.114 → 2.192 | 2.261 → 2.286 | 2 → 8 |
| Celular 390 × 844 | 84 → 60 | 297 → 281 | 1.340 → 806 | 1.689 → 1.288 | 1.811 → 1.378 | 5 → 13 |

A entrada cria o HTML interativo antes de iniciar a cena. SwiftShader começa com cerca de 280 mil pixels por quadro. Se a cena ficar abaixo de 24 quadros/s na amostra de 1,5 s, o orçamento cai em etapas até 140 mil pixels. O teste integrado também mede frames efetivamente renderizados após percorrer os capítulos. A comparação acima usa a mesma métrica nas duas versões e uma amostra por largura. FCP e latência do login variaram entre rodadas. Nesta amostra, o tablet exibiu o CTA mais cedo e levou mais tempo até o formulário de login ficar acionável.

O teste salva as três larguras, o fallback sem WebGL e as duas vistas a 200% com e sem WebGL. O zoom foi reproduzido a 195 × 422 CSS px com DPR 2 para manter a saída de 390 × 844. O teste verifica ausência de overflow horizontal e login acionável mesmo com a importação 3D bloqueada. Em celular, mede os limites do texto e do CTA e verifica se o CTA recebe cliques a 100% e 200%, com WebGL ativo ou indisponível. Com movimento reduzido, o cartaz estático permanece disponível e a cena WebGL é dispensada.

## Reprodução

Use Node.js 22+, instale as dependências com `npm ci` e execute os comandos com Chrome instalado.

```sh
npm test
npm run build:landing
CHROME_BIN=/usr/bin/google-chrome LANDING_SCREENSHOT_DIR=/tmp/damlu-ux-after npm run test:landing
```

Para a comparação, sirva a revisão base e a branch em portas locais separadas, ambas com os bundles gerados por `npm run serve`, arquivos de persistência distintos em `/tmp` e um `PIX_WEBHOOK_SECRET` fictício com pelo menos 24 caracteres. Informe os endereços ao script.

```sh
CHROME_BIN=/usr/bin/google-chrome node tests/landing-performance.mjs \
  http://127.0.0.1:4185/ http://127.0.0.1:4186/
```

## Evidência externa pendente

- **Voz** · Vapi real, permissão do microfone, transcrição e compreensão nos dispositivos. Requer `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID`. O ensaio usou eventos simulados e o chat quando a voz ficou indisponível.
- **Groq e serviços auxiliares** · Latência, disponibilidade e qualidade das respostas reais. Groq requer `GROQ_API` ou `GROQ_API_KEY` no servidor. Serviços opcionais de IA e quant exigem seus runtimes e configuração. O ensaio usou cálculo, fontes fictícias e guias locais.
- **Sepolia, Pix e registros** · Saldo por bloco, emissões, resgates, transferências assinadas, indexação e links do explorador. Requer `TESTNET_*`, contratos implantados, carteiras de teste e RPC. O Pix ensaiado é sintético.
- **Pessoas, dispositivos e operação** · Leitor de tela com áudio, navegação em aparelhos reais, validação de compreensão, conferência documental e revisão humana pelos atores previstos. As medições provêm de Chrome em um ambiente local.
- **Evidência de entrega** · Publicação da demo aberta, ensaio humano falado e vídeo final. A validação de segurança nesta rodada ficou na conferência defensiva do registro fictício.
