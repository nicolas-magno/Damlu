# Demonstração da Damlu em até 3 minutos

Abra a landing e use um e-mail fictício como `banca-demo@example.test`. No painel, use a navegação principal e as opções de cada área indicadas abaixo. Use uma sessão com carteira demonstrativa nova. O [registro de UX](AUDITORIA_UX.md) descreve os estados e as verificações externas pendentes.

| Janela | Ação | Resultado | Evidência |
|---|---|---|---|
| 0:00–0:12 | Ative **Explorar a conta global** e entre com o e-mail fictício. | Portfólio aberto com saldo inicial de exemplo. | Título “Meu portfólio” e saldo, com indicação de simulação. |
| 0:12–0:25 · D01 | Em **Aprender**, abra uma conta demo que já fez o teste de nível, inicie uma lição e pergunte à Lina sobre a questão atual. | A Lina dá uma dica contextual para a etapa. | Mapa por seção e unidade e a aba **Meu progresso**. |
| 0:25–0:38 · D02 | Em **Investir → Simulador de cotas**, informe R$ 10.200. | O simulador calcula o valor em dólares e as cotas. | Recibo com cotação, custos, valor líquido e quantidade. |
| 0:38–0:50 · D03 | Em **Extrato e impostos**, selecione o exemplo de Ana. | O extrato separa as parcelas que compõem o saldo mensal. | Saldo inicial, efeito do ativo, câmbio e linhas de origem. |
| 0:50–1:08 · D04 | Em **Planejar e proteger → Cadastro**, preencha com o exemplo, confira o comprovante e os termos e envie. | Cadastro aguarda a revisão simulada. | “Enviado para revisão simulada” e botão de edição. |
| 1:08–1:18 · D05 | Em **Carteira → Minhas cotas**, vá até **Verifique sua cota** e selecione **Transferência ou bloqueio**. | A tela explica a regra de elegibilidade da transferência. | “Só carteiras aprovadas podem transferir” e indicação da fonte de consulta. |
| 1:18–1:31 · D06 | Em **Planejar e proteger → Sucessão**, acione **Simular contestação**. | A execução fica suspensa. | Estado do caso e histórico da contestação. |
| 1:31–1:44 · D07 | Em **Aprender → Documentos e ajuda**, pergunte quando pode solicitar resgate e como declarar o investimento no IR. | A resposta cita a regra de resgate e encaminha a dúvida tributária. | Cláusula §7.2, data de referência e protocolo confirmado pelo servidor. |
| 1:44–2:05 · D08 | Em **Investir → Depositar**, gere o Pix fictício de R$ 10.200, simule o pagamento e confirme. | A emissão simulada conclui e mostra as cotas. | Comprovante Pix, cronômetro e identificação da confirmação local. |
| 2:05–2:29 · D09 | Em **Carteira → Mercado secundário**, vá até **Transferência P2P**. Tente 1.000 unidades e corrija para 5. | A primeira tentativa é bloqueada com motivo e próximo passo. A segunda é confirmada. | Mensagens de bloqueio e sucesso e saldo fictício atualizado. |
| 2:29–2:47 · D10 | Em **Planejar e proteger → Segurança**, confira o domínio fictício `demo.damlu.local`. | O canal aparece como conhecido. | “Canal conhecido”, origem consultada e registro fictício assinado. |

A janela de apresentação é de **2min47s**. No ensaio automatizado local, do primeiro acesso à confirmação de D10 foram **8,60 s**, incluindo capturas e as novas tentativas de Sucessão e Segurança. O comprovante Pix apareceu com **00:06** no cronômetro da jornada. Com o ensaio adicional de voz indisponível, a execução chegou a **8,96 s**. A gravação narrada depende de uma apresentação humana. Para a primeira pergunta, a resposta usada no ensaio foi “Uma cota é uma parte da participação no fundo e não garante lucro”.

## Ensaios de recuperação

Em D09, mantenha a primeira tentativa bloqueada visível antes de corrigir o campo. O saldo só muda na confirmação. Para conferir sem voz, reabra as opções da Lina com Enter, acione **Iniciar voz** com Vapi desabilitada e use o campo de mensagem após o aviso. O chat continua disponível e Escape devolve o foco ao acionador da conversa.

Em um ensaio técnico de indisponibilidade, responda apenas à primeira carga de `familias-ficticicias.json` e `registro-assinado.json` com HTTP 503 no navegador de teste. Depois use **Tentar novamente** em Sucessão e **Recarregar registro** em Segurança. O segundo pedido usa a fixture local original e permite concluir a ação.

Para demonstrar o Cartório Digital com sessões separadas, notificação, revisão e comprovantes das duas saídas, siga o [roteiro de Sucessão](../guides/LIMITES_JURIDICOS_SUCESSAO.md#rodar-a-demonstração).
