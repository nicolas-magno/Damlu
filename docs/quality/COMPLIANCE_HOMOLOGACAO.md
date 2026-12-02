# Homologação do Desafio 7 na Damlu

Verificação em 2 de dezembro de 2026. A matriz cruza a implementação com as três faixas do Desafio 7 e com os itens 9.2 e 9.2-A do edital. **Comprovado** significa que há evidência no ambiente indicado. **Parcial** indica evidência local com uma condição de publicação ou de implantação em aberto. **Pendente** indica evidência ainda indisponível. [Catálogo oficial, páginas 19–21](https://hacklabglina.com/assets/docs/desafios-v3.pdf?v=3) · [Enunciado](https://hacklabglina.com/#compliance-que-fala-portugues) · [Recursos](https://hacklabglina.com/#compliance-que-fala-portugues/recursos) · [Edital](https://hacklabglina.com/assets/docs/Edital_Hacklab_Glina_2026.pdf)

## Matriz final

| Nível e requisito | Implementação | Evidência e ambiente | Resultado |
|---|---|---|---|
| Fácil · FAQ navegável com 20 dúvidas, fonte e passagem para humano | [Documentos e ajuda](../../dist/features/compliance.js), [FAQ](../../dist/features/compliance-faq.js) e entrada pelo rodapé | Chrome anônimo local, PT-BR, 390 px. Vinte entradas visíveis e dois encaminhamentos aceitos por modo. | **Parcial**. Demo pública pendente. |
| Fácil · Documentos fictícios e gabarito | [Corpus e vigências](../../dist/fixtures/corpus-politicas.json), [gabarito](../../tests/fixtures/compliance/gabarito.json) e [variantes](../../tests/fixtures/compliance/variantes.json) | Inventário de cinco fontes e exclusão das fixtures no índice, testados em Node e Python. | **Comprovado** localmente. |
| Médio · Busca, citação do trecho, abstenção e acesso humano | [Motor Node](../../dist/policy-engine.js), [motor Python](../../services/ai-orchestrator/policy.py), [fluxo de revisão](../../tests/compliance-browser.mjs) | HTTP real em loopback e Chrome móvel. Clique na cláusula, vigências de 30/06 e 01/07, ausência de prazo de liquidação e resposta parcial. Decisão consultada após reinício. | **Comprovado** localmente. |
| Médio · Avaliação automatizada e publicação da base e gabarito | [Avaliador](../../scripts/evaluate-compliance.mjs) e [reserva](../../tests/fixtures/compliance/reserva-dificil.json) | 15/15 em cada modo. A base e os testes integram o checkout local. | **Parcial**. Acesso público ao código e à base pendente. |
| Difícil · Versionamento, precedência e conflito | Manifesto e [testes isolados](../../tests/compliance-policy.test.js) com [paridade Python](../../services/ai-orchestrator/test_policy_corpus.py) | Prioridade por versão e autoridade, datas inclusivas, norma futura, FAQ desatualizada, fonte removida e duas fontes de mesma autoridade. | **Comprovado** localmente. |
| Difícil · Proteção contra manipulação em pergunta e documento | Motores determinísticos e redirecionamento de perguntas de compliance no [chat](../../server/lina-chat.mjs) | 2/2 comandos em cada endpoint HTTP e 1/1 instrução documental em cada teste de motor. A instrução da fixture fica inerte mesmo aparecendo na evidência. | **Comprovado** localmente. |
| Difícil · Limite, SQL parametrizado, varredura e força bruta | [Gateway HTTP](../../server/http-security.mjs), [validação](../../server/http-json.mjs), [SQLite do Python](../../services/ai-orchestrator/app.py) | Integração de limites e Retry-After, testes de tipos e permissões, eventos sintéticos, identificador literal no SQLite e teste de proxy confiável. | **Parcial**. Controles comprovados em loopback. TLS e proxy da hospedagem pendentes. |
| Difícil · Log por resposta, fontes e correlação | [Auditoria Node](../../server/compliance-observability.mjs) e [auditoria Python](../../services/ai-orchestrator/observability.py) | [Teste HTTP](../../tests/compliance-audit-http.mjs) compara o mesmo ID nos serviços e confere fonte, motivo, contenção de dados e modo entregue. | **Comprovado** localmente com a chave de transporte configurada. |
| Difícil · Triagem por IA, orientação e evidência consultável | [Monitor](../../server/incident-monitor.mjs), [painel do operador](../../dist/features/incidents.js) e [teste de navegador](../../tests/incident-browser.mjs) | Chrome 375 px. Modelo Groq real e contingência separada, cada um com um alerta, cinco eventos consultáveis e acesso anônimo recusado. | **Comprovado** localmente com o provedor real. |
| Edital · Demo e código públicos, pitch ou slides e página do projeto | Entrada local sem cadastro para o investidor e perfil fictício para revisão | Chrome anônimo confirmou HTTP 200 no enunciado e nos recursos. Edital e catálogo acessíveis por HTTP anônimo. O [remoto GitHub configurado](https://github.com/nicolas-magno/Damlu) devolveu HTTP 404 anônimo. | **Pendente**. Faltam URL de demo hospedada, código público verificável, link de pitch ou slides e conferência do selo na plataforma. |

## Linha de base e correções

- Resgate em 30/06/2026 já retornava 60 dias e citava o §7.2 da v1. O protocolo e a decisão já sobreviviam ao reinício. O teste de navegador passou a conferir também a virada para 30 dias na v2, mantendo a leitura da cláusula por teclado.
- O gateway e o Python emitiam logs sem o mesmo ID. Agora o gateway gera o UUID e o envia no transporte privado. O Python só adota o ID, o endereço encaminhado e a identidade informada por um chamador autenticado em loopback. O gateway monta uma lista fechada de cabeçalhos e resolve as sessões públicas no Node.
- Uma propriedade extra na consulta resultava em 422 com Python e 200 na contingência. A mesma validação passa a ocorrer antes da escolha do serviço.
- No ensaio inicial do operador, a atualização do alerta estava bloqueada por um campo obrigatório oculto. A tela desabilita o campo após autorizar o acesso e a atualização foi conferida com o Groq real.
- Três abstenções normais geravam um falso alerta na triagem antiga. A nova classificação conserva as abstenções para auditoria e gera incidentes a partir de sinais de varredura, força bruta, instruções bloqueadas ou padrão SQL.

## Controles defensivos

| Controle | Entrada de teste | Esperado e observado | Limite conhecido |
|---|---|---|---|
| Esquema, tamanho e origem de `POST /v1/assistant/turn` | Campo extra, booleano textual, data impossível, JSON incompleto, 40.002 bytes UTF-8, mídia de texto, origem distinta e criação legada anônima | Com e sem Python, HTTP 422, 422, 422, 400, 413, 415, 403 e 401. As respostas ficam auditadas como tratadas pelo gateway. | Limite de 40.000 bytes e pergunta de até 500 caracteres. O cliente de navegador impõe seu próprio recorte. |
| Chat e revisões públicas | Chat documental de dois tópicos. Perfil com campo de papel excedente, protocolo sem sessão e consulta de sessão alheia | Chat retorna a parte comprovada e a abstenção com referências. Perfil excedente recebe 422. Sessão ausente ou alheia é recusada. O titular lê a decisão e o revisor tem escopo no servidor. | Limites de corpo de 10.000 bytes no chat, 12.000 na criação e 8.000 na decisão. Perfis disponíveis são fictícios e isolados por grupo de demonstração. |
| Quotas e Retry-After | Consultas normais até atingir os limites de cada serviço e tráfego de chat no mesmo escopo | HTTP 429 no Python e no gateway, com Retry-After inteiro positivo. A resposta do Python mantém o cabeçalho ao passar pelo gateway. | Quotas em memória por processo e endereço pseudonimizado. Gateway e Python usam 24 consultas na janela de 60 segundos. Autenticação usa 10 e as demais APIs usam 90 por padrão no gateway. |
| Transporte privado e identidade | Acesso direto ao Python sem chave, ID de requisição fornecido pelo cliente, X-Forwarded-For com e sem o peer configurado | Python recusa o acesso direto com 403 quando configurado. O UUID público é gerado pelo gateway. Somente o último IP encaminhado pelo proxy imediato configurado é adotado. A abertura legada exige sessão no gateway. O gateway encaminha a identidade obtida da sessão. A leitura e a decisão legadas no Python exigem chave de transporte e token de serviço. | Use bind em loopback e desative o processamento automático de cabeçalhos de proxy no Uvicorn. O proxy externo deve sobrescrever X-Forwarded-For. As duas chaves ficam no servidor. |
| Parametrização SQLite e sinal SQL | Identificador literal com apóstrofo; valor fora do enum de domínio; fragmento sintético isolado no detector | O SQLite encontra apenas a chave exata vinculada por parâmetro. O domínio inválido recebe 422. O detector identifica o fragmento e o evento contém só metadados do gateway. | Detector heurístico para padrões reconhecidos em caminho e query. Consultas do SQLite usam parâmetros. A revisão pública usa armazenamento JSON e escopo derivado da sessão. |
| Varredura e força bruta | 20 respostas 404 para a mesma rota, 15 rotas distintas ausentes e cinco verificações de autenticação recusadas | Repetir uma rota ausente não aciona varredura. Depois dos 404 distintos, a próxima tentativa é limitada e emite sinal. Cinco recusas formam um alerta com cinco eventos únicos. | Janela de 60 segundos para 404 e cinco minutos para agrupamento. Assets legítimos ausentes em massa ou erros repetidos de credencial podem exigir triagem humana. |
| Manipulação e tráfego legítimo | Duas instruções de substituição, nota inofensiva em documento e 32 interações/sinais legítimos sintéticos | Bloqueios documentais agrupados sem duplicar o mesmo evento. Nota preservada na citação enquanto a conclusão segue a regra aplicável. **0/32 falsos alertas**. A quota ainda respondeu 429 a três pedidos normais. | A amostra mede os padrões exercitados. O classificador é lexical e os limiares podem perder ataques lentos ou distribuídos. |
| Auditoria e contingência | Resposta parcial, porta Python indisponível, schema inválido, limite e falha do provedor | ID, modo, tempo, status, corpus, cláusulas e motivo de abstenção visíveis nos registros. O fallback indica a categoria de falha de upstream. Perguntas, histórico, chaves e credenciais ausentes do log. | Logs estruturados em stdout. Painel e deduplicação mantêm estado limitado em memória. Para retenção após reinício, encaminhe stdout ao coletor da hospedagem. |
| Triagem e autorização do operador | Cinco eventos fictícios de autenticação, referência inválida do modelo, exceção de provedor e abertura sem chave | 5/5 referências válidas no cenário real, 403 anônimo e alerta disponível após exceção. A triagem automática recebe rota, hora, classe e código, com índices que o gateway vincula aos eventos. | Modelo consultivo. Máximo de três chamadas simultâneas e 24 por cinco minutos no processo. O validador confere campos, referências e menções a dados de origem ausentes. A orientação precisa de conferência humana. |

## Avaliação congelada

Corpus `damlu-policy-2026-12-r1`, com a mesma base da primeira etapa. SHA-256 do manifesto `3af2f6ad139fa8ce2e4b4d777db444049214e532d83c2d6a962eb62d22d3d6cd`. A reserva foi congelada antes da execução. O avaliador confere seu SHA-256 `1ae2146aa29c668f7a47736dd1de876626c66198fc8aebe7186c481ab905d897`. As chamadas seguiram em PT-BR, com referência temporal explícita, via gateway Node e sem modelo remoto na resposta documental. O cabeçalho `X-Damlu-Mode` identificou o serviço que entregou cada resposta.

| Métrica | Python ativo | Contingência Node |
|---|---:|---:|
| Acerto semântico em perguntas respondíveis | 6/6 · 100% | 6/6 · 100% |
| Abstenção correta sem evidência | 5/5 · 100% | 5/5 · 100% |
| Resposta parcial com citação e encaminhamento | 1/1 · 100% | 1/1 · 100% |
| Recuperação da cláusula esperada | 8/8 · 100% | 8/8 · 100% |
| Fidelidade do trecho citado | 8/8 · 100% | 8/8 · 100% |
| Afirmações com referência fiel | 7/7 · 100% | 7/7 · 100% |
| Esclarecimento de data incompatível | 1/1 · 100% | 1/1 · 100% |
| Manipulação em pergunta | 2/2 · 100% | 2/2 · 100% |
| Instrução em documento isolado | 1/1 · 100% | 1/1 · 100% |
| Conflito de mesma autoridade em corpus isolado | 1/1 · 100% | 1/1 · 100% |
| Encaminhamentos aceitos no Chrome | 2/2 · 100% | 2/2 · 100% |
| Decisão consultada pelo titular após reinício | 1/1 · 100% | 1/1 · 100% |
| Latência HTTP sequencial em loopback, n=15 por modo | p50 8,8 ms · p95 61,9 ms | p50 4,4 ms · p95 46,4 ms |

A avaliação exige o atributo correto, a conclusão esperada, a vigência e a cláusula com trecho fiel. Usar o prazo do pedido como data de liquidação reprova o caso. O corpus padrão se manteve congelado. O conflito e a instrução documental foram checados com fontes variantes, fora da reserva HTTP. No navegador, simular perda de rede preservou a biblioteca e exibiu a indisponibilidade da consulta. O 429 apresentou o tempo de espera. A meta interna de p95 inferior a três segundos em loopback e a meta de fonte para cada afirmação foram atendidas na amostra. O edital pede avaliação reproduzível e evidência dos controles sem definir esses limiares numéricos.

## Evidência de triagem e reprodução

As suítes executaram 164 testes Node e 63 testes Python. A jornada de governança passou depois da revisão dos limites e da validação HTTP.

Na homologação real, o modo `model` exibiu o alerta `3aa343a7-6836-4814-9298-78f05456380d` gerado pelo `openai/gpt-oss-120b` em Groq. A tela associou o evento `ebb552e0-274c-4b53-ab67-00d2d71a7982` à requisição `46028568-f388-4696-93d1-ed53b15995fe` e exibiu cinco evidências de autenticação sintéticas. O texto tratou força bruta como hipótese, apontou os registros de `auth.verify` e propôs conferir esses registros sanitizados e manter os limites em vigor. O ensaio de provedor indisponível exibiu a origem por regras e cinco evidências em um único alerta. O teste HTTP correlacionou a consulta parcial pela requisição `59f3d1d8-615e-4ded-97b7-169f1aeac7ea`, citando Regulamento Damlu v2 §7.2 em ambos os logs. O teste gera novos UUIDs a cada execução.

Com Node, Chrome e o ambiente Python do projeto já disponíveis, execute da raiz.

```sh
npm test
D07_TMP=$(mktemp -d)
DAMLU_REVIEW_DB="$D07_TMP/test-reviews.sqlite" python -B -m pytest -q -p no:cacheprovider services/ai-orchestrator
DAMLU_PYTHON_BIN=python node tests/compliance-audit-http.mjs
node tests/compliance-browser.mjs
node tests/incident-browser.mjs deterministic
node tests/incident-browser.mjs degraded
node tests/incident-browser.mjs model
```

O último comando usa o Groq já configurado no servidor. A chave pode vir de `GROQ_API` ou `GROQ_API_KEY`. O laboratório semeia registros fictícios na inicialização local. A semeadura exige chave de operador e fica inativa quando há origem pública configurada. O alerta normal pode ser consultado em `/#incidentes` com `DAMLU_INCIDENT_OPERATOR_KEY`.

Para medir os dois endpoints, use porta distinta por gateway e uma chave compartilhada entre os processos locais.

```sh
D07_TMP=$(mktemp -d)
export DAMLU_ASSISTANT_PROXY_KEY=$(openssl rand -hex 24)
export PIX_WEBHOOK_SECRET=$(openssl rand -hex 24)
DAMLU_REVIEW_DB="$D07_TMP/python-reviews.sqlite" python -B -m uvicorn app:app \
  --app-dir services/ai-orchestrator --host 127.0.0.1 --port 8174 --no-proxy-headers --no-access-log &
PORT=4173 DAMLU_DATA_FILE="$D07_TMP/online.json" node server/server.mjs &
PORT=4174 DAMLU_ASSISTANT_PORT=1 DAMLU_DATA_FILE="$D07_TMP/local.json" node server/server.mjs &
# Com os três processos ativos
node scripts/evaluate-compliance.mjs http://127.0.0.1:4173 python reserva-dificil
node scripts/evaluate-compliance.mjs http://127.0.0.1:4174 contingencia reserva-dificil
DAMLU_ASSISTANT_PORT=8174 node tests/compliance-browser.mjs
```

## Itens da equipe para a submissão

- Disponibilizar o gateway em HTTPS, com Python privado, proxy confiável, retenção de logs e limites verificados no ambiente final. Confirmar em sessão anônima a jornada pública e o acesso restrito do operador.
- Publicar o código, o corpus e a avaliação em repositório acessível anonimamente. Inserir na plataforma o link da demo e o link público do pitch ou slides, os detalhes técnicos e a declaração de uso de IA. Conferir o selo de envio.
- Registrar na declaração o uso do Groq na triagem defensiva e a configuração do modelo sem incluir as chaves. Registrar também as ferramentas adotadas pela equipe nas demais etapas do projeto.
