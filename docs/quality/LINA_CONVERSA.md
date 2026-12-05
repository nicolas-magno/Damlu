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
