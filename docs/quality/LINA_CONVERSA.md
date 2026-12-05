# Validação da conversa da Lina

Data: 5 de dezembro de 2026.

## Falhas encontradas e correções

- Aprender respondia localmente a qualquer mensagem com a posição na trilha. Mensagens digitadas e ajuda contextual de quizzes e práticas agora chegam ao modelo com histórico por questão. As telas de estudo sem questão ativa mantêm sua orientação local.
- O contexto da tela estava substituindo a intenção da pessoa. O prompt agora prioriza a última mensagem, acompanha mudanças de assunto e diferencia texto de chamada de voz.
- A chave Groq configurada não era usada no chat, e a DeepSeek não estava configurada inicialmente. `DEEPSEEK_API` e `DEEPSEEK_KEY` são aceitas; DeepSeek tem prioridade, com Groq como alternativa. As chaves ficam no servidor.
- O orçamento de resposta e o prazo eram curtos para respostas com raciocínio. A integração agora reserva espaço para raciocínio e texto final, com esforço baixo, prazo compatível e diagnóstico de falhas sem registrar perguntas ou credenciais.
- A consulta de regulamentos capturava exemplos escolares e comparações conceituais. Regras específicas continuam com fontes; explicações e comparações chegam ao modelo, com as fontes pertinentes como contexto quando existem.
- O mapa de conhecimento não explicava o cálculo de cotas nem o Laboratório adequadamente. Os guias dessas telas e do assessor foram ampliados. O simulador tem ordem explícita de cálculo, sem confusão com histórico de eventos.
- Perguntas sobre taxas pessoais podiam ser confundidas com a tarifa publicada. O extrato mantém suas respostas com registros de origem; na ausência de dados, o modelo deve se abster.

## Evidências executadas

`node tests/lina-live-eval.mjs` executou 33 perguntas reais com DeepSeek, incluindo sequências e perguntas independentes nas 14 áreas. Foram conferidos apresentação da aplicação com nome transcrito como “Adangu”, canal de texto/áudio, assuntos gerais, mensagem sem sentido, ensino com outro exemplo, porcentagem de perda, pontuação, extrato com e sem dados, fontes, escopo do assessor, navegação e mudança de idioma. As respostas foram lidas além dos critérios automáticos; essa leitura detectou e levou à correção do conhecimento do simulador. O roteiro grava evidências sintéticas em `/tmp/damlu-lina-live-eval.json`.

`node tests/lina-browser-live.mjs` percorreu login, nivelamento adulto e conversa no navegador com sete mensagens e DeepSeek real. Conferiu que o texto original é respondido, a atividade errada chega no contexto e nenhuma mensagem altera os registros de progresso. Usa uma conta de teste isolada e arquivo de dados em `/tmp`, sem movimentações financeiras.

`npm test` cobre também o envio ao provedor em Aprender, Extrato, Documentos e página inicial, preservação de histórico, dicas locais explícitas, alternativas de provedor, exemplos escolares, comparação com fonte e tratamento de valores pessoais. Os roteiros de navegador existentes foram atualizados para esperar uma requisição nas perguntas digitadas em Aprender e nos tours digitados.

## Reproduzir

Configure a chave no `.env` do servidor e reinicie o processo. Execute `npm test` para a suíte isolada, `node tests/lina-live-eval.mjs` para avaliar o modelo e `node tests/lina-browser-live.mjs` para o percurso real no navegador. Os dois últimos comandos usam a API e exigem chave e conectividade. Respostas generativas podem variar; a aprovação desta amostra não prova que qualquer pergunta futura terá resposta correta.

Referências da integração: [DeepSeek — thinking mode](https://api-docs.deepseek.com/guides/thinking_mode/) e [Groq — reasoning](https://console.groq.com/docs/reasoning).

## Tarefas com quizzes e práticas integrados

As práticas agora fazem parte da lição. A entrada mostra a mini aula e “Começar tarefa”. A partir daí, quizzes, cálculo e explicações escritas aparecem no mesmo percurso, com “Continuar” levando à próxima etapa. Não existem mais “Praticar este ponto” na trilha, botões de prática em Meu progresso, “Aplicar esta lição” ou seleção manual de modalidade.

Cada lição recebe duas práticas distribuídas por sorteio entre as etapas do quiz. Cotas, risco e orçamento incluem cálculo e explicação; token, carteira e registro incluem duas situações de explicação. A ordem é criada uma vez, persistida e mantida ao retomar em outro dispositivo. A conclusão depende também de percorrer essas atividades; lições já concluídas antes da mudança continuam concluídas. Rascunhos, valores, feedback recebido e posição do percurso são preservados ao recarregar. Uma explicação editada precisa ser reavaliada antes de continuar. Um erro avaliado permite seguir com o ponto registrado para reforço, como no quiz.

O contexto da Lina agora inclui também quizzes: público, nível, enunciado, alternativas e escolha marcada. O servidor reconstrói a pergunta usando o banco de questões, em vez de confiar em um enunciado recebido do cliente. Antes do envio, o contexto não traz o gabarito; depois, inclui a conferência da alternativa marcada. A ajuda do balão e do botão contextual chega ao modelo real em ambos os formatos. O teste real encontrou respostas do cálculo sendo repetidas no quiz seguinte; o histórico enviado ao modelo passou a ser separado por questão e o pedido de ajuda identifica o enunciado atual. O histórico visível da conversa continua disponível.

Verificações desta integração:

- `npm test`: 237 testes aprovados. O teste de domínio conclui todas as lições das duas trilhas nos três níveis, verifica bloqueios, retomada de uma prática antes do primeiro quiz, rascunho/avaliação e preservação do nível. Também confere 462 combinações de enunciado, alternativa e idioma reconstruídas do banco, antes e depois do envio.
- `node tests/learning-browser.mjs`: nivelamento, mini aula, percurso misto com erro e revisão, troca adulto/adolescente e PT/EN, histórias, revisão espaçada, caderno e foco aprovados.
- `node tests/learning-coach-browser.mjs`: ausência dos atalhos e seletores antigos, sequência mista, contexto correto da Lina em cada etapa, histórico separado por questão, rascunhos e avaliações após recarregar, conclusão, retomada em outro navegador e celular. No celular, confere que “Continuar” pode ser visto e acionado acima do espaço da Lina.
- `node tests/learning-practice-live.mjs`: teste opcional com DeepSeek real para cada uma das sete questões de dois percursos completos: cotas/adulto/PT e orçamento/adolescente/EN, incluindo ajuda no balão, respostas certas e erradas e as quatro avaliações práticas. As respostas foram lidas para verificar vínculo com a pergunta e os números exibidos, além dos critérios automáticos. Evidências em `/tmp/damlu-learning-practice-live.json`.

O roteiro com modelo real exige a chave do servidor e gera cobrança. A conferência de 462 contextos é determinística; a amostra de respostas generativas cobre os dois percursos descritos e não garante toda resposta futura.

## Contexto e avaliação nas práticas

A ajuda das práticas novas ainda caía no caminho local das lições antigas. O modo de cálculo também mandava a pergunta conceitual de cotas, em vez da pergunta numérica exibida. O balão e o botão de dica agora enviam a prática ao modelo: tipo, conceito, variante, valores, resposta completa do campo, resposta anteriormente avaliada e comentário recebido. Esse contexto também acompanha as mensagens digitadas. O servidor reconstrói a pergunta e o resultado a partir dos módulos compartilhados, sem confiar em pergunta ou gabarito fornecidos pelo cliente.

O contexto atualizado fica em uma mensagem de sistema imediatamente antes da pergunta atual, depois do histórico. Rascunho, resposta avaliada e edição posterior são distintos. Isso evita repetir uma avaliação antiga ou pedir que a pessoa cole um texto que já está disponível no formulário. O teste real encontrou esse último erro e levou à mudança da posição e da identificação do contexto. O idioma do turno é explícito para que o histórico em português não prenda uma pergunta em inglês ao idioma anterior.

A explicação escrita já chegava ao modelo, mas o formato incentivava um parecer curto e genérico. A Lina agora comenta uma frase ou ideia da resposta da pessoa, explica acertos ou lacunas e sugere um próximo passo específico. O retorno mostra a resposta efetivamente avaliada, com os critérios em detalhes. Se o texto for editado depois, a interface avisa que aquele comentário se refere à resposta anterior.

No cálculo, o código continua conferindo a previsão e a Lina recebe os números reais para comentar o resultado. O comentário chega pelo serviço de avaliação; não há substituição por uma fala pronta caso o provedor falhe. Nesse caso, a conta continua consultável e a pessoa pode tentar obter o comentário novamente. Respostas atrasadas são descartadas ao trocar de cenário ou modo. Pedir ajuda marca treino assistido, mas só abrir o exemplo resolvido revela o conteúdo de referência; uma dica no chat não o abre automaticamente. A missão por voz continua removida.

Verificações desta correção:

- `npm test`: 232 testes aprovados, incluindo contexto numérico correto, texto completo, distinção entre rascunho e avaliação anterior, envio ao modelo real e indisponibilidade explícita sem recorrer à lição genérica. A conferência por código prevalece sobre qualquer campo de nota devolvido pelo modelo.
- `node tests/learning-coach-browser.mjs`: balão antes do envio, balão após erro, botão de dica com explicação longa, troca de cenário durante uma avaliação, avaliação escrita, reavaliação, conta sincronizada e interface móvel/PT/EN. As respostas controladas deste roteiro verificam os caminhos de requisição e o conteúdo enviado.
- `node tests/learning-browser.mjs`: percurso anterior de aprendizado preservado.
- `node tests/learning-coach-live.mjs`: nove explicações sintéticas avaliadas com DeepSeek real, incluindo erros, paráfrases, saldo negativo, inglês e texto sem relação com a pergunta. Os comentários foram lidos para conferir se se referiam à resposta fornecida.
- `node tests/learning-practice-live.mjs`: nove interações no navegador com servidor e DeepSeek reais, passando por cálculo 204 versus 197 cotas, ajuda contextual, mudança de assunto para a Damlu, explicação com lucro garantido, edição para participação e risco, reavaliação, outra pergunta e contexto em inglês após histórico em português. O roteiro completo passou na versão final. Evidências sintéticas em `/tmp/damlu-learning-practice-live.json` e capturas do comentário em desktop e celular.

Os dois últimos roteiros são opcionais, usam a chave configurada no servidor e geram cobrança. O retorno generativo pode variar; esses resultados não garantem qualquer resposta futura.

## Voz sem transcrição no chat

A conversa por voz não copia transcrições para o widget. A fala do usuário e da Lina não vira mensagem, anotação, resposta do quiz ou XP. Os estados de conexão, escuta, fala e encerramento continuam visíveis. O reconhecimento de fala continua necessário dentro do serviço de voz; o histórico textual da aplicação permanece separado.

Nas chamadas reais apareceram respostas cortadas com o limite padrão de 250 tokens. O limite de saída passou a 2048, mantendo instruções para respostas faladas curtas. As instruções também explicam siglas financeiras por extenso para evitar que a síntese omita palavras como IOF. A integração de voz usa Vapi/Groq; a integração textual usa o provedor do servidor descrito acima.

Reprodução: `node tests/voice-live.mjs`. É um teste opcional que usa o serviço real e gera cobrança. Ele usa conta e dados isolados em `/tmp`, sem capturar o microfone físico da pessoa. As perguntas em português entram como mensagens na chamada real para testar as respostas sobre aplicação, Pix, cotas, ordem dos custos do simulador e feedback de uma resposta errada no aprendizado. Com `VOICE_LIVE_SPEECH_FIXTURE=/tmp/damlu-voice-question.wav`, também envia áudio sintetizado pela trilha de microfone e confere reconhecimento e resposta em inglês. O WAV deve conter “What is a share? Please explain in English.”; pode ser gerado com o filtro `flite` do ffmpeg. `VOICE_LIVE_SCREENS=simulation,education` permite repetir apenas esses contextos.

O teste confere que o histórico do chat permanece idêntico após cada chamada e encerra a conexão inclusive em caso de falha. As transcrições sintéticas usadas na avaliação ficam somente na instrumentação do teste e no resultado em `/tmp/damlu-voice-live-results.json`. Isso não valida sotaques, ruído ambiente, qualidade subjetiva da voz ou o microfone físico. O contexto é coletado ao iniciar cada chamada; a amostra não comprova atualização durante a troca de exercícios dentro da mesma chamada.

Em 5 de dezembro, as seis perguntas da amostra passaram pelas verificações de conteúdo: aplicação, Pix, cotas, fala sintetizada em inglês, custos do simulador e explicação do erro na lição. A ordem do simulador foi conferida também por leitura da resposta: imposto em reais, conversão com spread, tarifa em dólares, divisão pelo preço da cota e sobra. A chamada de ensino identificou a escolha “lucro garantido” e explicou participação e possibilidade de perda. `npm test` passou com 214 testes.

## Aprendizado adaptativo implementado

Na branch `feat/adaptive-learning`, a tela da trilha ganhou um próximo treino baseado nas habilidades em desenvolvimento e nos erros recentes. Meu progresso diferencia conclusão de lição, evidência independente e retenção após revisão. Cada conceito tem duas situações de explicação; repetir a mesma situação não soma outra evidência independente. Dicas e exemplos marcam o treino como assistido, e pedidos de ajuda nos exercícios ficam registrados para que um acerto com apoio não seja apresentado como compreensão independente. Registros antigos sem essa informação não são presumidos como independentes.

A prática aparece dentro das tarefas, misturada às perguntas do quiz, conforme a integração descrita acima. As duas formas de praticar são:

- Explorar e calcular: parâmetros de aporte, câmbio, tarifa, variação do ativo ou orçamento; previsão antes da conta; resultado explicado inclusive em perdas e saldos negativos. Cotas usam `simulate` de `dist/domain.js`, o mesmo motor da aplicação. A competência numérica é separada da compreensão de participação e risco.
- Explicar com palavras próprias: avaliação real pelo provedor do servidor, rubrica visível, feedback por critério, outra situação e reavaliação com justificativa. O servidor escolhe a pergunta e os critérios; o texto do usuário não define a regra. Se o modelo falhar ou devolver um formato inválido, não há nota inventada e a explicação fica na tela para nova tentativa. Os saldos dos cenários de orçamento são conferidos por código.

`/api/learning` carrega e salva progresso e caderno por identidade autenticada, independentemente da credencial local de carteira de cada dispositivo. O serviço usa a transação e persistência existentes, sem alterar a identidade financeira da carteira. O cliente mantém rascunho local, sincroniza em segundo plano, combina alterações em campos distintos e exige escolha para conflitos no mesmo conteúdo. Versões concorrentes retornam 409; outra conta não acessa o registro. Uma sessão expirada pede novo login e mantém o rascunho. A migração do progresso local anterior acontece ao entrar na conta.

Validação reproduzível:

- `npm test`: inclui domínio das habilidades, ajuda versus independência, cenários numéricos, persistência, isolamento de conta, gravações concorrentes, combinação de alterações, recuperação offline, alterações durante uma gravação e sessão expirada.
- `node tests/learning-browser.mjs`: mantém os fluxos anteriores de aprendizado, sem depender da variabilidade do modelo.
- `node tests/learning-coach-browser.mjs`: percorre cálculo, erro e correção, resposta aberta, falha e nova tentativa, justificativa, ausência de missão por voz em PT/EN, evidências sem XP, dois dispositivos com credenciais diferentes, conflito de caderno, isolamento, celular e inglês.
- `node tests/learning-coach-live.mjs`: avaliação opcional com o provedor real, incluindo paráfrases, erro conceitual, saldo errado, saldo negativo, inglês, texto sem sentido e tentativa de impor uma aprovação. Exige chave e gera cobrança; evidências sintéticas em `/tmp/damlu-learning-coach-live.json`.

O nível global do curso continua vindo do nivelamento. A adaptação adicional escolhe o próximo treino por habilidade; não é uma substituição automática e irrestrita do currículo. Busca no caderno e criação de cartões a partir das anotações continuam como possíveis evoluções.

Validação da retirada da missão por voz: 228 testes da aplicação e o roteiro `learning-coach-browser.mjs` aprovados, incluindo a ausência da opção em português e inglês. Na implementação anterior também passaram 9 testes de segurança, os dois roteiros de navegador e nove casos com DeepSeek real. A aprovação descreve essas amostras, não uma garantia sobre qualquer conversa futura.

## Pesquisa que orientou a implementação

`node tests/learning-browser.mjs` percorre nivelamento e persistência após recarregar, trilhas adulto/adolescente no nível intermediário, português/inglês, mini aula antes do quiz, erro e correção, comparação antes/depois, revisão espaçada com avanço de oito dias, histórias, dicas salvas e anotações, além do modo foco no desktop e em 390 × 844. As respostas do modelo são controladas neste roteiro para verificar a interface; a avaliação generativa de voz é separada. A janela HTTP é reduzida apenas no servidor isolado de teste para comportar os recarregamentos automatizados. A configuração de produção permanece intacta.

O percurso encontrou duas falhas corrigidas: a Lina recebia o nome da tela de progresso sem a quantidade real de lições concluídas; respostas conversacionais durante a lição também podiam perder a opção de salvar no caderno. O contexto agora inclui a contagem e a resposta pode ser guardada na lição em que a pergunta foi enviada.

O produto já oferecia mini aulas, nivelamento, revisão espaçada, histórias, caderno e foco. A pesquisa abaixo orientou a implementação descrita acima:

1. **Domínio por habilidade e ajuda personalizada.** O nivelamento atual escolhe um nível global a partir de cinco respostas. Registrar dificuldades por conceito e tentativas recentes permitiria sugerir um pré-requisito curto e medir se a pessoa resolve o próximo exemplo sem ajuda. A [Khan Academy publicou resultados de testes em 2026](https://blog.khanacademy.org/how-khan-academy-is-building-a-better-ai-tutor-our-most-recent-learnings/) com histórico estruturado de tentativas, pré-requisitos e acerto independente como métrica. Na Damlu, diferenciar “lição concluída” de “conceito dominado” e preservar a escolha entre dica, exemplo e explicação.
2. **Prática manipulável com os cálculos da aplicação.** Os visuais das questões atuais apresentam valores fixos. Permitir alterar câmbio, spread, quantidade ou orçamento, prever o resultado e conferir a conta usando o mesmo motor do simulador. A [Brilliant descreve atividades manipuláveis, prática direcionada e tutor que conhece o problema aberto](https://brilliant.org/about/). Revisões que misturam conceitos também são uma evolução da revisão já existente, sem criar outra trilha paralela.
3. **Explicações com palavras próprias.** Complementar alternativas com “explique por que essa opção tem risco”, rubricando participação, ganho e perda separadamente; verificar a matemática por código. O [Quizlet descreve sequências personalizadas, modos de escrita e correção por conceito](https://help.quizlet.com/hc/en-us/articles/360030841732-Studying-on-Quizlet). A avaliação precisa aceitar formulações equivalentes e oferecer contestação da correção, em vez de comparar palavras exatas.
4. **Missões de conversa (retiradas a pedido).** A pesquisa propôs tarefas como explicar uma taxa ou identificar um golpe com retorno sobre a habilidade. Essa atividade foi retirada do aprendizado; a conversa geral com a Lina continua disponível. O [Duolingo documenta feedback após chamadas e controle de turno por push-to-talk](https://blog.duolingo.com/product-highlights/). Controle de turno pode ser uma opção dentro da chamada caso apareçam interrupções, respeitando o pedido de não espalhar botões de microfone pela aplicação.
5. **Continuidade entre dispositivos.** A análise encontrou progresso e caderno apenas no armazenamento local. A implementação agora sincroniza esses dados por identidade autenticada e trata conflitos. Busca e transformação de uma anotação em cartão continuam como evoluções possíveis. Esta prioridade veio da arquitetura da Damlu.

Critérios de sucesso sugeridos: acerto de um novo exemplo sem ajuda, recorrência do mesmo erro e retenção após sete dias, que a plataforma já começa a medir. Tempo de conversa e XP servem como sinais de uso, mas não comprovam compreensão. As referências mostram práticas de produto; seus resultados não podem ser presumidos para a Damlu sem avaliação própria.
