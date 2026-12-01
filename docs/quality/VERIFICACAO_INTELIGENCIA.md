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
