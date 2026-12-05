# Validação da conversa da Lina

Data: 5 de dezembro de 2026.

## Falhas encontradas e correções

- Aprender respondia localmente a qualquer mensagem com a posição na trilha. Mensagens digitadas agora chegam ao modelo com histórico; apenas os botões explícitos de dica/explicação usam a ajuda local da atividade.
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

## Voz sem transcrição no chat

A conversa por voz não inscreve mais um consumidor de transcrições no widget. A fala do usuário e da Lina não vira mensagem, anotação, resposta de atividade ou XP. Os estados de conexão, escuta, fala e encerramento continuam visíveis. O reconhecimento de fala continua necessário dentro do serviço de voz; a mudança é a separação do histórico textual da aplicação.

Nas chamadas reais apareceram respostas cortadas com o limite padrão de 250 tokens. O limite de saída passou a 2048, mantendo instruções para respostas faladas curtas. As instruções também explicam siglas financeiras por extenso para evitar que a síntese omita palavras como IOF. A integração de voz usa Vapi/Groq; a integração textual usa o provedor do servidor descrito acima.

Reprodução: `node tests/voice-live.mjs`. É um teste opcional que usa o serviço real e gera cobrança. Ele usa conta e dados isolados em `/tmp`, sem capturar o microfone físico da pessoa. As perguntas em português entram como mensagens na chamada real para testar as respostas sobre aplicação, Pix, cotas, ordem dos custos do simulador e feedback de uma resposta errada no aprendizado. Com `VOICE_LIVE_SPEECH_FIXTURE=/tmp/damlu-voice-question.wav`, também envia áudio sintetizado pela trilha de microfone e confere reconhecimento e resposta em inglês. O WAV deve conter “What is a share? Please explain in English.”; pode ser gerado com o filtro `flite` do ffmpeg. `VOICE_LIVE_SCREENS=simulation,education` permite repetir apenas esses contextos.

O teste confere que o histórico do chat permanece idêntico após cada chamada e encerra a conexão inclusive em caso de falha. As transcrições sintéticas usadas na avaliação ficam somente na instrumentação do teste e no resultado em `/tmp/damlu-voice-live-results.json`. Isso não valida sotaques, ruído ambiente, qualidade subjetiva da voz ou o microfone físico. O contexto é coletado ao iniciar cada chamada; a amostra não comprova atualização durante a troca de exercícios dentro da mesma chamada.

Em 5 de dezembro, as seis perguntas da amostra passaram pelas verificações de conteúdo: aplicação, Pix, cotas, fala sintetizada em inglês, custos do simulador e explicação do erro na lição. A ordem do simulador foi conferida também por leitura da resposta: imposto em reais, conversão com spread, tarifa em dólares, divisão pelo preço da cota e sobra. A chamada de ensino identificou a escolha “lucro garantido” e explicou participação e possibilidade de perda. `npm test` passou com 214 testes.

## Revisão do aprendizado

`node tests/learning-browser.mjs` percorre nivelamento e persistência após recarregar, trilhas adulto/adolescente no nível intermediário, português/inglês, mini aula antes do quiz, erro e correção, comparação antes/depois, revisão espaçada com avanço de oito dias, histórias, dicas salvas e anotações, além do modo foco no desktop e em 390 × 844. As respostas do modelo são controladas neste roteiro para verificar a interface; a avaliação generativa de voz é separada. A janela HTTP é reduzida apenas no servidor isolado de teste para comportar os recarregamentos automatizados. A configuração de produção permanece intacta.

O percurso encontrou duas falhas corrigidas: a Lina recebia o nome da tela de progresso sem a quantidade real de lições concluídas; respostas conversacionais durante a lição também podiam perder a opção de salvar no caderno. O contexto agora inclui a contagem e a resposta pode ser guardada na lição em que a pergunta foi enviada.

O produto já oferece mini aulas, nivelamento, revisão espaçada, histórias, caderno e foco. As prioridades abaixo são propostas para uma próxima implementação:

1. **Domínio por habilidade e ajuda personalizada.** O nivelamento atual escolhe um nível global a partir de cinco respostas. Registrar dificuldades por conceito e tentativas recentes permitiria sugerir um pré-requisito curto e medir se a pessoa resolve o próximo exemplo sem ajuda. A [Khan Academy publicou resultados de testes em 2026](https://blog.khanacademy.org/how-khan-academy-is-building-a-better-ai-tutor-our-most-recent-learnings/) com histórico estruturado de tentativas, pré-requisitos e acerto independente como métrica. Na Damlu, diferenciar “lição concluída” de “conceito dominado” e preservar a escolha entre dica, exemplo e explicação.
2. **Prática manipulável com os cálculos da aplicação.** Os visuais das questões atuais apresentam valores fixos. Permitir alterar câmbio, spread, quantidade ou orçamento, prever o resultado e conferir a conta usando o mesmo motor do simulador. A [Brilliant descreve atividades manipuláveis, prática direcionada e tutor que conhece o problema aberto](https://brilliant.org/about/). Revisões que misturam conceitos também são uma evolução da revisão já existente, sem criar outra trilha paralela.
3. **Explicações com palavras próprias.** Complementar alternativas com “explique por que essa opção tem risco”, rubricando participação, ganho e perda separadamente; verificar a matemática por código. O [Quizlet descreve sequências personalizadas, modos de escrita e correção por conceito](https://help.quizlet.com/hc/en-us/articles/360030841732-Studying-on-Quizlet). A avaliação precisa aceitar formulações equivalentes e oferecer contestação da correção, em vez de comparar palavras exatas.
4. **Missões de conversa com retorno útil.** Propor tarefas como explicar uma taxa ou identificar um golpe e dar retorno curto sobre a habilidade praticada, sem transcrever a chamada no chat. O [Duolingo documenta feedback após chamadas e controle de turno por push-to-talk](https://blog.duolingo.com/product-highlights/). Controle de turno pode ser uma opção dentro da chamada caso apareçam interrupções, respeitando o pedido de não espalhar botões de microfone pela aplicação.
5. **Continuidade entre dispositivos.** Progresso e caderno estão ligados à conta, mas persistidos no armazenamento local do navegador. Priorizar sincronização autenticada e tratamento de conflito antes de ampliar o conteúdo; oferecer busca e transformar uma anotação escolhida pela pessoa em cartão de revisão. Esta é uma recomendação baseada na arquitetura da Damlu, não uma capacidade implementada nesta revisão.

Critérios de sucesso sugeridos: acerto de um novo exemplo sem ajuda, recorrência do mesmo erro e retenção após sete dias, que a plataforma já começa a medir. Tempo de conversa e XP servem como sinais de uso, mas não comprovam compreensão. As referências mostram práticas de produto; seus resultados não podem ser presumidos para a Damlu sem avaliação própria.
