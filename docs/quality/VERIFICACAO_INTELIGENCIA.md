# Verificação local das extensões Damlu

## Teste pela interface

Aplicação aberta no navegador em `http://127.0.0.1:18173/`, com conta de teste fictícia, dados de pagamento temporários e os serviços Python e Julia em loopback.

| Tela | Resultado observado |
|---|---|
| Aprender | A resposta sobre cotas recebeu a pergunta socrática com a analogia de pizza do perfil adolescente. O Monte Carlo exibiu 1.000 trajetórias, P10 de −R$ 607,44 e a fonte `mc-v1-heston_jump`. |
| Câmbio | O cenário de R$ 10.200 exibiu alocação USD de 37,1% e CVaR de R$ 1.869,10. A série fictícia exibiu H de 0,4516 a 0,4951, reversão à média e métricas de cauda. |
| Extrato | A Lina exibiu R$ 9.188,80 para Ana em novembro de 2026, com referências às linhas de origem. O botão de regime exibiu Hurst. |
| Cadastro e sucessão | A Lina respondeu «Aguarde revisão humana explícita» nas duas telas. |
| Central de ajuda | A pergunta atual retornou 30 dias, §7.2 do regulamento v2, e abstenção sobre imposto. A consulta de 30/06/2026 retornou 60 dias, §7.2 do regulamento v1. |
| Laboratório de cenários | O cenário de estresse exibiu nove combinações de parâmetros, a frequência e o dia da primeira pausa simulada. |
| Central de confiança | A inspeção exibiu o alerta de aprovação ilimitada e o aviso de destino desconhecido, usando chamadas fictícias. |

O navegador confirmou que o simulador educacional apresentava o cenário local após uma indisponibilidade temporária do Julia. A ação **Tentar simulação de Monte Carlo** mostrou os percentis e a origem dos dados após o serviço voltar, na mesma página. A precisão exibida de Hurst foi ampliada para preservar a leitura perto de 0,5. O console do navegador ficou sem erros e avisos capturados na verificação final.

## Revalidação com as versões Linux

As versões Julia 1.10.10 e Lean 4.19.0 foram extraídas em `~/.local/share/damlu/toolchains`. O SHA-256 do arquivo Julia correspondeu ao publicado. O Julia restaurou as dependências em `~/.local/share/damlu/julia-depot` a partir do manifesto.

| Comando | Resultado observado |
|---|---|
| `npm test` | `# tests 96`, `# pass 96`, `# fail 0`. |
| `/tmp/damlu-continue-py/bin/python -m pytest -q services/ai-orchestrator` | `29 passed in 1.48s`, com o event loop padrão do Python. |
| `Pkg.test()` com Julia 1.10.10 | `Testing DamluQuant tests passed`. Código de saída 0. |
| `lake build` com Lean 4.19.0, em uma cópia limpa de `formal/` | `Build completed successfully.` Foram recompilados os quatro módulos. |
| `/tmp/damlu-continue-py/bin/python /tmp/damlu-linux-smoke.py` | `npm run serve` iniciou o Core. O teste confirmou as respostas abaixo em loopback. |
| `git diff --check` | Código de saída 0. |

O comando Julia foi executado na raiz com o manifesto da branch e a compilação de módulos desativada:

```sh
JULIA_DEPOT_PATH="$HOME/.local/share/damlu/julia-depot" JULIA_PKG_PRECOMPILE_AUTO=0 OPENBLAS_NUM_THREADS=1 \
  "$HOME/.local/share/damlu/toolchains/julia-1.10.10/bin/julia" -O0 --compiled-modules=no \
  --project=services/quant-engine -e 'using Pkg; Pkg.test(;julia_args=["-O0","--compiled-modules=no"])'
```

SciMLBase emitiu um aviso de depreciação para a sintaxe de `ContinuousClock` durante a suíte.

```text
health {'ok': True, 'mode': 'fictional-local'}
offline 503
online Saldo no extrato de 2026-11: R$ 9.188,80. ana-2026-11-OPEN
compliance insufficient_evidence {'documentId': 'regulamento-v2', 'version': '2.0', 'item': '7.2'}
```

O teste quantitativo iniciou o Core em `127.0.0.1:18174`. Antes de iniciar o servidor Julia, a rota de Hurst retornou `quant offline 503`. Com o motor ativo, os quatro endpoints retornaram HTTP 200 com proveniência e dados fictícios. O cenário de diversificação confirmou 1.000 trajetórias e P10 negativo no horizonte de dez anos.

```text
regime-hurst 200 scaling-demo-v1
market-stability 200 cluster-stress-v1
portfolio-optimize 200 cvar-demo-fees-v1
diversification-mc 200 mc-v1-heston_jump
```

## Revisão do prompt em 30/11/2026

A implementação foi conferida contra `PROMPT_ALTERACAO_INTELIGENCIA_DAMLU.md` e o estudo técnico original. A matriz D01–D10 está em [COBERTURA.md](COBERTURA.md).

| Fase | Evidência e escopo |
|---|---|
| LangGraph / LangChain | Roteamento por tela com prazo de 8 s, tutor socrático BKT para cinco conceitos e três públicos, extrato público com período e identificadores de origem, revisão explícita de cadastro e sucessão, filtro temporal com precedência de versões e RRF k=60, e decodificação das ABIs fictícias. Os 20 casos publicados de compliance fazem parte da suíte Python. |
| Julia / SciML | Monte Carlo com 1.000 trajetórias, CVaR descontando os custos do exemplo, Hurst móvel com referência MMAR sintética e simulação de estresse com tempo de escape. A série de câmbio é fictícia e o mapa estima a frequência de pausa no horizonte de 30 dias. |
| Lean 4 | Provas da soma em estados alcançáveis, do quórum e bloqueio de sucessão, da precedência de proibição e vigências disjuntas, da atribuição do extrato e do lastro durante emissão ativa. O build anterior foi confirmado no registro de execução. Os arquivos Lean permaneceram iguais nesta revisão. |
| Integração | Core encaminha JSON em loopback. O frontend apresenta resultados com origem e preserva os fallbacks locais. A configuração de voz exclui histórico de chat e texto da tela do payload enviado à Vapi. A revisão humana pertence ao cenário demonstrativo e não aciona operações financeiras. |

`npm test` e a execução dos casos individuais exibiram os seguintes totais:

```text
# tests 21
# pass 21
# fail 0

# node --experimental-test-isolation=none --test tests/*.test.js
# tests 96
# pass 96
# fail 0
```

A suíte `pytest -q services/ai-orchestrator` foi repetida no ambiente virtual com um ajuste temporário do despertar do event loop do Python no sandbox:

```text
.............................                                            [100%]
29 passed in 0.89s
```

`npm run serve` gerou os bundles e chegou à abertura da porta, que retornou `EPERM` em `127.0.0.1:18173`. Um teste em processo, substituindo a abertura do socket e o transporte aos serviços opcionais, retornou:

```text
Core handler: public statement 200, offline turn 503, 4,096-point quant proxy 200
```

O registro anterior do `Pkg.test()` em Julia 1.10.10 contém `Testing DamluQuant tests passed`, antes das mudanças desta revisão. Julia 1.14.0-alpha2 analisou a sintaxe dos três arquivos atuais e executou isoladamente o cálculo de regime com quatro verificações de entrada e saída. A tentativa de repetir `Pkg.test()` com essa versão expirou com código 124. A suíte final em Julia 1.10.10 depende da versão Linux e da restauração das dependências do manifesto. O arquivo Lean baixado neste ambiente é para macOS. A tentativa de repetir `lake build` retornou `lake: command not found`.

```text
Parsed: services/quant-engine/src/DamluQuant.jl
Parsed: services/quant-engine/server.jl
Parsed: services/quant-engine/test/runtests.jl
Regime isolated: 4 assertions passed
```

A inspeção do diff e dos novos arquivos buscou padrões de chaves, tokens e CPF, além de chamadas de mutação nos serviços da Lina. Nenhuma ocorrência foi encontrada. `git diff --check` passou.

## Registro da execução anterior

A execução usou dados fictícios, Node 22.14, Python 3.12, Julia 1.10.10 e Lean 4.19. As ferramentas adicionais foram instaladas em `/tmp`. O teste HTTP iniciou `npm run serve` em loopback, consultou a rota sem FastAPI, iniciou FastAPI e repetiu os turnos de extrato e compliance. O processo de teste encerrou ambos os servidores. O build de frontend exigiu restaurar a dependência já declarada `@rive-app/canvas`.

### Node e Solidity

`npm test` compilou DamluShares e DamluMarket e produziu o seguinte resumo TAP.

```text
1..96
# tests 96
# suites 0
# pass 96
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7304.928697
```

### Orquestrador

`/tmp/damlu-orch-env/bin/python -m pytest -q services/ai-orchestrator`

```text
...........................                                              [100%]
27 passed in 0.54s
```

### HTTP integrado

`python3 /tmp/damlu-smoke.py` iniciou a aplicação com `PORT=18173`, um arquivo de pagamento temporário e o serviço Python na porta 8174.

```text
health {'ok': True, 'mode': 'fictional-local'}
offline 503
online Saldo no extrato de 2026-11: R$ 9.188,80. ana-2026-11-OPEN
compliance insufficient_evidence {'documentId': 'regulamento-v2', 'version': '2.0', 'item': '7.2'}
```

### Provas

`cd formal && PATH=/tmp/lean-4.19.0-linux/bin:$PATH lake build`

```text
Build completed successfully.
```

### Segurança e rastreabilidade

A inspeção dos arquivos desta alteração verificou padrões de credenciais e CPF, chamadas de assinatura ou envio nas ferramentas da Lina e construções que dispensam provas Lean. Os handlers novos consultam fixtures, decodificam calldata ou rodam modelos locais. A revisão humana requer credencial configurada no ambiente e não tem ferramentas de execução financeira. O build do frontend deixou de exportar a credencial Groq. `git diff --check` retornou código 0.

## Arquivos criados ou alterados

- `.github/workflows/formal-quant.yml`
- `.gitignore`
- `README.md`
- `artifacts/DamluMarket.json`
- `contracts/DamluMarket.sol`
- `dist/domain.js`
- `dist/features/compliance.js`
- `dist/features/education.js`
- `dist/features/market.js`
- `dist/features/simulation.js`
- `dist/features/statement.js`
- `dist/features/trust.js`
- `dist/fixtures/DamluMarket.artifact.json`
- `dist/groq-chat.js`
- `dist/learning.js`
- `dist/quant.js`
- `docs/quality/COBERTURA.md`
- `docs/quality/VERIFICACAO_INTELIGENCIA.md`
- `formal/CompliancePolicy.lean`
- `formal/Damlu.lean`
- `formal/FinancialInvariants.lean`
- `formal/SuccessionMachine.lean`
- `formal/lake-manifest.json`
- `formal/lakefile.lean`
- `formal/lean-toolchain`
- `scripts/build-config.mjs`
- `server/assistant-tools.mjs`
- `server/server.mjs`
- `services/ai-orchestrator/app.py`
- `services/ai-orchestrator/policy.py`
- `services/ai-orchestrator/requirements.txt`
- `services/ai-orchestrator/test_app.py`
- `services/quant-engine/Manifest.toml`
- `services/quant-engine/Project.toml`
- `services/quant-engine/server.jl`
- `services/quant-engine/src/DamluQuant.jl`
- `services/quant-engine/test/runtests.jl`
- `tests/assistant-tools.test.js`
- `tests/market-contract.test.js`

## Desafio 7 · Compliance que fala português

Abra [Documentos e ajuda](http://127.0.0.1:4173/#compliance) no servidor da Damlu. O link também está no rodapé da landing. A consulta e a biblioteca abrem sem cadastro. Para testar o protocolo, selecione **Entrar como investidor fictício**. Faça uma pergunta sobre quando pode solicitar resgate e como declarar o investimento no imposto de renda. Leia o §7.2, envie a pendência tributária, troque para **Entrar como revisor fictício** no mesmo navegador e registre o parecer. Volte ao perfil investidor para acompanhar o mesmo protocolo.

### Matriz de entrega

| Requisito oficial | Implementação | Verificação e resultado observado |
|---|---|---|
| Fácil · FAQ pública navegável com 20 dúvidas, respostas citadas e limites | [Perguntas bilíngues](../../dist/features/compliance-faq.js), tela **Aprender → Documentos e ajuda** e entrada direta pelo rodapé | O Chrome abriu a tela sem cadastro, encontrou 20 perguntas e abriu a cláusula da resposta parcial por teclado em 390 px. A tela também passou em 375 px e em paisagem com movimento reduzido. A hospedagem pública externa segue pendente. |
| Fácil · Documentos fictícios e gabarito | [Manifesto do corpus](../../dist/fixtures/corpus-politicas.json) com cinco Markdown, autoridade por assunto, versão e vigência inclusiva. [Gabarito semântico](../../tests/fixtures/compliance/gabarito.json) e [variantes isoladas](../../tests/fixtures/compliance/variantes.json) | Node e Python conferiram as fronteiras v1/v2 e da versão futura, a carência de 29/30/31 dias, a precedência sobre a FAQ, o conflito, a retirada da tabela e a instrução inofensiva em cláusula recuperada. O índice e a biblioteca listaram somente os cinco documentos aprovados. |
| Fácil · Encaminhamento humano | A tela cria e acompanha casos em `/api/reviews`. O servidor confirma a pendência e registra data, snapshot e fontes. Os perfis fictícios do mesmo navegador compartilham a fila daquele cenário. | O navegador confirmou erro com retry, reenvio idempotente após perder a resposta, decisão do revisor, recarga, reinício e acesso negado a outra sessão. |
| Médio · Buscar evidência, responder e citar o trecho | O manifesto mapeia cada cláusula ao assunto. Os motores filtram pela data de referência e pela autoridade, recuperam a cláusula e vinculam cada conclusão às suas fontes. O Markdown e o manifesto abastecem a biblioteca e os links de cláusula. | A homologação HTTP verificou 7/7 referências esperadas e 7/7 trechos fiéis por modo. Os 6 enunciados materiais emitidos em cada modo tinham referência. |
| Médio · Abster-se quando faltar evidência | Estados de conflito, esclarecimento de data, abstenção e resposta parcial. A Lina usa a mesma política documental em `/api/chat`. A tela diferencia limite HTTP e falha de conexão. | 5/5 abstenções na homologação por modo, incluindo um resgate com pergunta tributária parcialmente atendida. Os testes também cobriram liquidação, valor do resgate, idade e matrícula escolar. |
| Médio · Avaliação automatizada e reprodução | [Avaliação HTTP](../../scripts/evaluate-compliance.mjs), [paráfrases reservadas](../../tests/fixtures/compliance/homologacao.json), [suíte Node](../../tests/compliance-policy.test.js), [suíte Python](../../services/ai-orchestrator/test_policy_corpus.py) e [teste de navegador](../../tests/compliance-browser.mjs) | 16/16 casos de desenvolvimento do corpus normal e 10/10 de homologação em cada modo, sem expor arquivos de avaliação nas consultas. |

### Linha de base e medição

A amostra exploratória anterior às mudanças continha 16 consultas, com conclusão, estado e fonte verificados pelo endpoint real. O Python acertou **8/16**. Falhou na fronteira de 30 e 31 dias, na paráfrase com “sacar”, no cálculo simples e no tratamento de liquidação, valor, idade e datas divergentes. A contingência acertou **2/16** e chegou a citar a tarifa fictícia ao receber uma pergunta sobre matrícula escolar. Os resultados devem ser lidos como testes de amostra, com o mecanismo de recuperação restrito aos assuntos anotados no corpus.

Snapshot publicado `damlu-policy-2026-12-r1`. A data explícita da consulta e a selecionada devem coincidir. Sem uma data informada, vale o dia em São Paulo. As versões Damlu têm sua própria linha do tempo. A v1 termina em 30/06/2026 e a v2 começa em 01/07/2026. O limite se completa no 60º ou 30º dia corrido, conforme a versão.

| Fase | Modo | Respondíveis | Abstenções corretas | Referências recuperadas | Trechos fiéis | Afirmações citadas | p50 / p95 local |
|---|---|---:|---:|---:|---:|---:|---:|
| Desenvolvimento HTTP | Python | 9/9 | 6/6 | 12/12 | 12/12 | 11/11 | 13,6 / 77,2 ms |
| Desenvolvimento HTTP | Contingência | 9/9 | 6/6 | 12/12 | 12/12 | 11/11 | 8,0 / 131,6 ms |
| Homologação HTTP | Python | 5/5 | 5/5 | 7/7 | 7/7 | 6/6 | 11,4 / 71,5 ms |
| Homologação HTTP | Contingência | 5/5 | 5/5 | 7/7 | 7/7 | 6/6 | 4,4 / 57,5 ms |

A suíte Node passou 158 testes com `npm test`. A suíte Python passou 60 testes com `pytest`. O fluxo de navegador passou com Python ativo e com a contingência Node. O caso adicional de esclarecimento no desenvolvimento passou nos dois modos. As latências são de rodadas sequenciais em loopback, com gateway e FastAPI locais e sem provedor externo. Recuperação mede as referências esperadas no conjunto recuperado. Fidelidade confere referência, trecho e vigência. Cobertura exige vincular cada afirmação a uma referência fiel. As variantes isoladas são exercitadas nas suítes diretas dos dois motores.

### Reprodução

Com as dependências de desenvolvimento já disponíveis, execute os comandos na raiz da Damlu. Use um arquivo temporário de revisão para que os testes fiquem separados da base de demonstração.

```sh
npm test
D07_TEMP=$(mktemp -d)
DAMLU_REVIEW_DB="$D07_TEMP/reviews.sqlite" python -m pytest -q services/ai-orchestrator
```

Para testar com Python, inicie `python -m uvicorn app:app --app-dir services/ai-orchestrator --port 8174` em um terminal e `npm run serve` em outro. Em uma instância configurada apenas para contingência, use `PORT=4174 DAMLU_ASSISTANT_PORT=1 npm run serve`. Abra o navegador em `/#compliance` na porta correspondente.

```sh
node scripts/evaluate-compliance.mjs http://127.0.0.1:4173 python
node scripts/evaluate-compliance.mjs http://127.0.0.1:4174 contingencia
CHROME_BIN=/usr/bin/google-chrome node tests/compliance-browser.mjs
```

Para repetir o desenvolvimento HTTP, use o terceiro argumento `desenvolvimento` em uma nova instância ou aguarde a janela do limite de requisições. Para repetir o teste de navegador com o Python, mantenha o serviço ativo e execute `DAMLU_ASSISTANT_PORT=8174 CHROME_BIN=/usr/bin/google-chrome node tests/compliance-browser.mjs`.

Na jornada da tela, a API Node é a autoridade para os protocolos consultáveis. O contrato legado de revisão explícita no Python permanece disponível para seus consumidores. O ingresso fictício usa uma identidade aleatória no navegador e escopo por sessão. A política pode encaminhar novas formulações quando o assunto ficar ambíguo ou faltar fonte.

### Segunda etapa

O nível difícil ainda requer validação da implantação pública, trilha de auditoria correlacionada entre o gateway e o orquestrador, limites e proteção verificados na topologia hospedada, avaliação ampliada de manipulação e alerta de IA com evidência, ponto de investigação e ação para o operador. Os testes atuais cobrem instrução em documento fictício, abstenção, idempotência, isolamento de caso, estados de rede e HTTP 429. A demo precisa ser publicada e conferida em uma janela anônima para entrega à banca. [Enunciado oficial](https://hacklabglina.com/#compliance-que-fala-portugues) · [Guia oficial](https://hacklabglina.com/#compliance-que-fala-portugues/recursos)
