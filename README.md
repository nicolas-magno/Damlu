# Hackathon Damlu

Aplicação web local para o Hacklab Glina 2026. A plataforma usa imagens da Lina, conteúdo e dados fictícios, interface PT/EN e apresenta as funções como uma jornada financeira única. A referência de requisitos e lacunas está em [docs/COBERTURA.md](docs/COBERTURA.md).

A landing cinematográfica com cinco capítulos, cena 3D e Lina animada está documentada em [docs/LANDING_3D.md](docs/LANDING_3D.md). Execute `npm run build:landing` para recompilar a cena e `npm run test:landing` para verificar o percurso no navegador.

## Executar

Requer Node.js 22. O SDK Web oficial da Vapi é empacotado localmente para o navegador.

```bash
cp -n .env.example .env
# Preencha VAPI_PUBLIC_KEY e VAPI_ASSISTANT_ID com valores públicos de sua conta.
npm install
npm run prepare:config
npm run prepare:trust
npm test
npm run serve
```

Abra `http://127.0.0.1:4173/` para conhecer a Damlu. Em **Login**, use um e-mail fictício para abrir o painel com a sessão de demonstração do servidor local. O servidor Node entrega a plataforma e a API local Pix/cota; `dist/` contém a interface estática. O fluxo está descrito em [docs/PIX_COTA.md](docs/PIX_COTA.md). O chat usa a API local descrita abaixo. Para a voz opcional em sessões exclusivamente fictícias, configure `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID` no `.env` e execute `npm run prepare:config`.  A chave privada `TRUST_SIGNING_KEY_PKCS8_BASE64` nunca é publicada; `prepare:trust` assina um registro de demonstração e publica apenas a assinatura e a chave pública. Não use o registro fictício como autenticação de canais reais.

O botão **Pergunte à Lina** fica no canto inferior de todas as telas e abre chat ou chamada de voz sobre a área atual. Para reconstruir o SDK da Vapi após atualizar dependências, execute `npm run build:voice`.

Em **Investir → Câmbio**, edite o valor enviado ou recebido para ver o efeito
da cotação, do spread, do IOF e da tarifa fictícia. Confira a revisão antes de
confirmar a conversão. O painel usa a moeda de referência selecionada na conta.

O botão “Fale com a Lina” inicia a chamada diretamente pelo SDK Web da Vapi. A chamada usa a voz feminina Clara (Vapi V2), apresentação da Lina e perguntas educativas ajustadas ao perfil e ao idioma. Falas finais do usuário transcritas pela Vapi atualizam as métricas por conceito; falas da Lina não pontuam. A conversa ao vivo, a captura da transcrição e a interrupção ainda precisam ser verificadas na conta e nos dispositivos escolhidos. A avaliação automática é indicativa e pode errar. O Pix usa cobrança fictícia e registra emissão e resgate no cenário local ou em Sepolia quando configurado. Em `#market`, pratique transferências e ofertas com unidades fictícias e acompanhe o lastro atestado em Sepolia. Veja [docs/MERCADO.md](docs/MERCADO.md).

## Verificação

`npm test` cobre regras, assinaturas, o fallback Node, a reconciliação de saldos e contratos em EVM local. Para testar a landing, instale o Chromium do Playwright com `npx playwright-core install chromium` ou indique o executável com `CHROME_BIN`, depois execute `npm run test:landing`. A matriz em [docs/COBERTURA.md](docs/COBERTURA.md) descreve a cobertura dos desafios.

## Sepolia

Preencha `TESTNET_CHAIN_ID=11155111`, `TESTNET_RPC_URL` e `TESTNET_DEPLOYER_PRIVATE_KEY` no `.env`. Use somente carteiras isoladas com ETH de teste. Se configurar `TESTNET_OPERATOR_ADDRESS`, use o endereço da chave de implantação. Guarde os arquivos de retomada em `data/.sepolia-*.json` localmente e execute um fluxo de escrita por vez.

```bash
npm run deploy:testnet
npm run operate:testnet
npm run operate:testnet -- publish-price 5000
npm run attest:reserves -- data/reserves.json
```

O roteiro completo usa também `TESTNET_DEMO_BUYER_PRIVATE_KEY`. Para publicar um snapshot avulso, configure `TESTNET_ATTESTOR_PRIVATE_KEY` e informe um JSON com as quatro posições e a validade conforme [docs/MERCADO.md](docs/MERCADO.md). O manifesto público `dist/fixtures/sepolia-deployments.json` recebe endereços, blocos, hashes e links confirmados. O comando `publish-price 5000` registra R$ 50,00 fictícios por cota para o dia UTC do bloco.

| Contrato ou ação | Evidência gerada pelo roteiro | Estado deste checkout |
| --- | --- | --- |
| `DamluShares` | Implantação, `mintOnce` e transferência de cotas | Aguardando assinatura de teste |
| `DamluMarket` | Implantação, `attest`, P2P, `record-blocked` com status revertido, oferta, proposta, `acceptBid` e pausa automática | Aguardando assinaturas de teste |
| `DamluShareOracle` | Implantação e publicação do valor diário em centavos de BRL | Aguardando assinatura de teste |

Configure `TESTNET_PUBLIC_RPC_URL` com um endpoint **público** de Sepolia que permita CORS, blocos finalizados e consulta a logs. A tela **Verifique sua cota** compara `balanceOf` e eventos no mesmo bloco finalizado. **Prova de Lastro** consulta o contrato de mercado periodicamente. A página `/testnet-market.html` opera o contrato implantado via MetaMask. Para contratos preexistentes, informe `TESTNET_SHARES_CONTRACT` e `TESTNET_SHARES_DEPLOYMENT_BLOCK` ou `TESTNET_MARKET_CONTRACT` e regenere a configuração.

Para a ponte Pix, compile e implante a versão desta branch de `DamluShares`. Configure `TESTNET_PIX_ENABLED=true`, `TESTNET_PIX_PRIVATE_KEY` com a chave do proprietário de teste e `TESTNET_PIX_WALLET_SEED` com pelo menos 32 caracteres aleatórios e persistentes. A operação aprova endereços custodiados de teste, usa `mintOnce` / `redeemOnce` e exige duas confirmações e o evento correspondente antes do recibo. O limite diário do navegador é configurável e reinicia em UTC. A passkey autoriza operações neste navegador, com assinatura P‑256 para a API. Use `http://localhost:4173` ou HTTPS com um domínio para cadastrar a passkey. Dois dos três códigos de guardião permitem redefinir a passkey no navegador onde a carteira foi criada. O patrocínio de gás é uma simulação. Documentação do protocolo e acesso à rede. [WebAuthn](https://www.w3.org/TR/webauthn-3/), [ethers](https://docs.ethers.org/v6/single-page/).

## Créditos

- Contribuidores do repositório identificados no histórico Git. Nicolas Magno, Ryan Augusto, Lucaords e Mantovaniii.
- Materiais e contexto do Hacklab Glina 2026. [Documentos do projeto](docs/contexto).

## Declaração de Ferramentas e Uso de IA

Para esta entrega, o Codex foi usado para editar o código e a documentação, escrever testes, consultar documentação técnica e executar verificações locais. A Lina usa o assistente local determinístico e aceita um orquestrador opcional em Python. O SDK Vapi fornece o recurso opcional de voz com a voz Clara. As contribuições de IA desta entrega foram verificadas com testes automatizados. A execução em Sepolia depende das carteiras de teste da equipe. Referência. [Dossiê do Hacklab, §6.2](docs/contexto/HACKLAB_GLINA_2026_DOSSIE.md#62-uso-de-inteligência-artificial).

## O que mudou na branch feat/lina-ux-layer

A Lina acompanha as telas em português e inglês. Clique na fala para fechá-la ou aguarde seis segundos.

- **Educação (D01)** — cada pós-avaliação abre duas perguntas sobre a lição. Acertar as dez libera uma conquista compartilhável. O simulador compara o poder de compra de R$ 1.000 fictícios após dez anos. Ele alterna altas e quedas anuais de 15% no câmbio e mantém a alocação inicial sem rebalanceamento.
- **Recibo (D02)** — informe o aporte, abra os detalhes para escolher o cenário e use os botões de ajuda para entender cada linha. O cenário sem tarifa fixa usa o mesmo câmbio do cenário A. É possível copiar o recibo com os parâmetros usados.
- **Extrato (D03)** — selecione o mês pelo gráfico ou pela lista para ler a explicação ou ouvi-la em navegadores com síntese de voz. A visão simulada do assessor reúne os três perfis do mês.
- **Cadastro (D04)** — use dados inventados. O fluxo verifica formato de CPF e CEP e idade na data fictícia de 29/11/2026. É possível simular rejeição e reenvio de comprovante e conferir as pendências antes da revisão humana.
- **Regras e fontes (D07)** — a tela identifica a versão vigente e a histórica, sinaliza respostas sem fonte e explica a recusa de tentativas de alterar as instruções.

## O que mudou na branch feat/lina-blockchain-bridge

- **Minha cota (D05)** — A Lina traduz emissão, transferência, bloqueio e resgate. A linha do tempo destaca bloqueios e intervalos superiores a 60 dias e oferece a evidência JSON de cada evento sintético.
- **Sucessão (D06)** — As famílias Silva e Santos permitem editar percentuais, conferir regras fictícias por jurisdição, revisar mudanças da sessão e simular a decisão de um beneficiário e a substituição de um guardião no modelo 2 de 3.
- **Pix à cota (D08)** — O cronômetro começa na geração do código de acesso e termina no recibo. A autorização exibe a quantidade e o valor fictícios antes de assinar a emissão com P-256. A Lina orienta sobre reconciliação, webhook repetido e carência de 30 dias para resgate.
- **Mercado (D09)** — Cada tentativa comercial fica no histórico. As recusas mostram o motivo e uma ação sugerida. A referência do preço em euros mostra o exemplo fictício de 1% de spread e 2% de penalidade, quando aplicável. A liquidação continua usando o cálculo da proposta em reais.
- **Pergunte à Lina** — O assistente global recebe os dados do cenário atual nas telas de cotas, simulação e mercado. O botão **Ouvir** lê a última resposta em navegadores com síntese de voz.

A jornada Pix requer o servidor local (npm run serve). As operações e os valores são fictícios.

## Conta global na branch feat/damlu-investor-ux

- O painel reúne Portfólio, Investir, Carteira, Extrato e impostos, Planejar e proteger e Aprender. O menu da conta dá acesso a privacidade, modo Pro e laboratório de cenários.
- No fluxo principal, o Pix permite emitir cotas direto ou creditar saldo fictício em BRL. O resgate de cotas emitidas pelo Pix começa no recibo.
- Depósitos e resgates de emissão direta vêm do serviço local. Preferências, rascunhos de etapas e movimentações locais de câmbio e de mercado ficam no navegador da conta ativa. Os campos livres do cadastro ficam na sessão da aba. Use dados de identificação fictícios.
- A conversão programada registra uma cotação-alvo educacional. As referências de câmbio e as séries de preços são simuladas. Ordens locais são concluídas durante a demonstração, e os prazos exibidos na ficha descrevem o cenário.
- A Central Fiscal exporta os dados registrados em CSV e JSON e oferece impressão em PDF. Os relatórios da demonstração não servem para declaração fiscal.
- A Lina reúne orientação de tela e chat em um só componente. A ajuda local funciona com o painel offline em relação aos provedores de IA. Chamadas por voz dependem da configuração da Vapi.

## Serviços opcionais da Lina

Execute `npm run serve` para servir a interface e o Core na porta 4173. O navegador envia texto somente para a mesma origem. O Core encaminha turnos a FastAPI em loopback (8174) e cálculos a Julia (8175) quando disponíveis. O servidor Node responde com os modelos determinísticos e o assistente local durante a inicialização padrão ou na ausência desses serviços.

### Assistente de leitura

Na raiz, com Python 3.11 ou superior, execute

```sh
python3 -m venv .venv
.venv/bin/pip install -r services/ai-orchestrator/requirements.txt
.venv/bin/uvicorn app:app --app-dir services/ai-orchestrator --host 127.0.0.1 --port 8174 --no-access-log
```

O grafo usa um roteador por tela, exercícios com BKT e os documentos numerados de `dist/fixtures`. O índice local usa termos bilíngues e vetores de conceitos editoriais. Cada consulta filtra vigência e versão antes da fusão RRF. A consulta aceita `asOf` ou uma data ISO na pergunta. A interpretação de texto livre tem vocabulário limitado. O extrato aceita apenas os exemplos públicos Ana, Bruno e Clara e um mês selecionado. Para mudar a porta de leitura do Core, defina `DAMLU_CORE_PORT`.

Em cadastro e sucessão, o turno devolve `human_review` e um `reviewId`. O checkpoint sintético fica em memória por até 15 minutos e expira ao reiniciar. O revisor local pode definir `DAMLU_REVIEW_TOKEN` no ambiente do serviço e enviar `POST /internal/review/{reviewId}` diretamente à porta 8174 com o cabeçalho `Authorization: Bearer <token>` e o JSON `{"decision":"aprovada"}` ou `{"decision":"rejeitada"}`. A decisão registra a revisão do turno. Saldos, elegibilidade e execução sucessória pertencem ao domínio. Em produção, a fila exigiria identidade do revisor, autorização por caso e armazenamento durável.

O decoder aceita as ABIs compiladas de DamluShares e DamluMarket nos destinos **fictícios** com 40 dígitos 2 e 3, respectivamente. O destino de 40 dígitos 1 representa transfer/approve ERC-20. Destino, seletor ou codificação desconhecidos geram alerta. O serviço não se conecta a RPC.

Sem FastAPI, a conversa usa `localLinaAnswer`, a central de ajuda consulta suas regras locais e os exercícios usam a rubrica do navegador. Os logs do orquestrador contêm rota e duração. A sessão de voz envia áudio à Vapi e recebe apenas configuração e contexto de navegação da aplicação. Use somente perguntas e dados fictícios nas sessões de voz.

### Cenários em Julia

Com Julia 1.10, execute na raiz

```sh
julia --project=services/quant-engine -e 'using Pkg; Pkg.instantiate()'
julia --project=services/quant-engine services/quant-engine/server.jl
```

| Endpoint POST | Entrada de exemplo | Interpretação |
|---|---|---|
| `/quant/diversification-mc` | `{"initialBRL":1000,"years":10,"model":"heston_jump"}` | 1.000 trajetórias com semente fixa. Percentis da **variação** do poder de compra da carteira 50/50 em BRL. CVaR expressa a perda média nos 5% piores casos. H descreve a primeira trajetória. |
| `/quant/portfolio-optimize` | `{"initialBRL":10200}` | Cenário fictício de CVaR com duas exposições, IOF 1%, spread 2%, taxa fixa USD 10 e câmbio-base de 5 BRL/USD. O resultado descreve o cenário didático. |
| `/quant/regime-hurst` | `{"returns":[...]}` com 32 a 4.096 log-retornos | Janelas de até 64 dias. H, diferença entre expoentes de ordem 1 e 4 e excesso de curtose. Séries constantes têm estimativas indefinidas. |
| `/quant/market-stability` | `{"spreadBps":100,"earlyExitBps":200,"shock":0.3}` | Choques compartilhados por grupos de agentes. Grade de parâmetros com tempo até insuficiência de lastro e frequência em 32 sementes, horizonte de 30 dias. |

O simulador educacional mostra as medianas por estratégia e a faixa de resultados quando Julia responde. Durante a carga ou se estiver offline, apresenta o cenário simplificado identificado na tela. Câmbio, extrato e mercado continuam acessíveis. Os experimentos opcionais informam indisponibilidade quando o cálculo falha. H e o mapa de escape são diagnósticos de séries e cenários sintéticos. A calibração empírica de um MMAR completo está fora destes modelos.

### Verificação

```sh
npm test
.venv/bin/python -m pytest -q services/ai-orchestrator
julia --project=services/quant-engine -e 'using Pkg; Pkg.test()'
(cd formal && lake build)
```

Lean 4 verifica os modelos de sucessão, vigência, reconciliação e lastro em `formal/`. As provas usam centavos ou subunidades inteiras e transições explícitas. A correspondência com Solidity e JS é acompanhada pelos testes de EVM e domínio. A CI executa os modelos Lean e os testes Julia separadamente do runtime.
