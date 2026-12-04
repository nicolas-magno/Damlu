import { courseSections } from "./learning-courses.js";

function scene(prompt, right, reason, wrong, consequence, correct = 0) {
  const choices = [{ text: wrong, feedback: consequence }];
  choices.splice(correct, 0, { text: right, feedback: reason });
  return { prompt, choices, correct };
}

const stories = {
  adult: {
    cota: {
      title: ["Uma parte do fundo", "A portion of the fund"],
      scenes: [
        scene(["Ana tem 8 das 80 cotas de um fundo fictício. Que parte é dela?", "Ana holds 8 of 80 shares in a fictional fund. What portion is hers?"], ["10% das cotas", "10% of the shares"], ["Oito dividido por oitenta dá 10%. Essa é a participação de Ana.", "Eight divided by eighty is 10%. That's Ana's share."], ["80% das cotas", "80% of the shares"], ["Ana tem 8 cotas. O número 80 é o total usado na divisão.", "Ana holds 8 shares. Use 80 as the total in the division."]),
        scene(["O fundo caiu de valor. O número de cotas dela ficou igual. O que pode mudar?", "The fund fell in value. Her share count stayed the same. What can change?"], ["O valor das oito cotas pode cair", "The value of the eight shares can fall"], ["A participação continua a mesma e seu valor acompanha o fundo.", "Her ownership remains the same and its value follows the fund."], ["O valor fica fixo pela quantidade de cotas", "The amount is fixed by the number of shares"], ["A quantidade ficou igual. Cada cota pode passar a valer menos.", "The number stayed the same. Each share can still be worth less."], 1),
        scene(["Ana quer entender quando pode vender. O que ela deve abrir?", "Ana wants to understand when she can sell. What should she open?"], ["Os documentos e as regras do fundo", "The fund's documents and rules"], ["Ela pode confirmar as condições de venda antes de tomar uma decisão.", "She can confirm the selling conditions before making a decision."], ["O gráfico de preço do último dia", "The last day's price chart"], ["O preço mostra a oscilação. As condições de venda estão nos documentos.", "The chart shows price swings. The selling conditions are in the documents."])
      ]
    },
    risk: {
      title: ["O investimento subiu em dólar", "The investment rose in dollars"],
      scenes: [
        scene(["Rafa aplicou R$ 500 em um cenário fictício. Com o dólar a R$ 5, quantos dólares ele comprou?", "Rafa invested R$500 in a fictional scenario. At R$5 per dollar, how many dollars did he buy?"], ["US$ 100", "US$100"], ["Rafa começou com 100 dólares. Divida os reais pela cotação.", "Rafa started with 100 dollars. Divide the reais by the exchange rate."], ["US$ 2.500", "US$2,500"], ["Multiplicar aumentaria a quantia na moeda errada. Divida R$ 500 por R$ 5.", "Multiplying increases the amount in the wrong currency. Divide R$500 by R$5."]),
        scene(["O saldo subiu a US$ 108. O dólar caiu a R$ 4,50. Qual é o resultado em reais?", "The balance rose to US$108. The dollar fell to R$4.50. What's the result in reais?"], ["R$ 486, uma perda de R$ 14", "R$486, a R$14 loss"], ["A alta do ativo em dólar foi menor do que a queda que veio do câmbio.", "The asset's dollar gain was smaller than the loss from the exchange rate."], ["R$ 540, um ganho de R$ 40", "R$540, a R$40 gain"], ["R$ 540 usa a cotação antiga. Com R$ 4,50, os US$ 108 valem R$ 486.", "R$540 uses the old rate. At R$4.50, US$108 is worth R$486."], 1),
        scene(["Rafa pensa em dividir o valor entre dois ativos que dependem do dólar. Qual risco permanece?", "Rafa considers splitting the balance between two assets linked to the dollar. What risk remains?"], ["A mesma queda do dólar pode atingir os dois", "The same drop in the dollar can affect both"], ["Ele reduziu a dependência de um ativo. O câmbio continua sendo um risco compartilhado.", "He reduced reliance on one asset. Exchange rates are still a shared risk."], ["A divisão elimina toda perda cambial", "Splitting eliminates all currency losses"], ["Como os dois dependem do dólar, uma queda da moeda ainda pode afetar ambos.", "Since both depend on the dollar, a drop in its value can still affect both."])
      ]
    },
    token: {
      title: ["A cota que mudou de endereço", "The share that changed address"],
      scenes: [
        scene(["Um token foi associado à cota 47. Qual informação você tem?", "A token was linked to share 47. What information do you have?"], ["A qual cota aquele token está ligado", "Which share the token is linked to"], ["O código identifica qual participação está sendo representada.", "The code identifies the holding being represented."], ["Que o lucro da cota 47 está confirmado", "That share 47's profit is confirmed"], ["O código identifica a cota. O resultado dela depende do fundo.", "The code identifies the share. Its result depends on the fund."]),
        scene(["Você quer transferir o token e a tela mostra um prazo de bloqueio. Onde confirmar a restrição?", "You want to transfer the token and the screen shows a lock-up period. Where can you verify it?"], ["No regulamento da cota", "In the share's rules"], ["O regulamento indica o prazo e as condições para uma transferência.", "The rules state the period and conditions for a transfer."], ["No saldo da sua carteira", "In your wallet balance"], ["O saldo mostra o que aparece na carteira. O regulamento explica restrições.", "The balance shows what appears in the wallet. Rules explain restrictions."], 1),
        scene(["Mais tarde, o token muda de endereço. Qual informação ainda merece conferência?", "Later, the token moves to another address. What still needs to be checked?"], ["Se as condições da transferência foram atendidas", "Whether the transfer conditions were met"], ["O movimento aparece no histórico. As regras dão o contexto para validar a transferência.", "The movement appears in the history. The rules provide context to verify the transfer."], ["Se mudar de endereço cancela todo o regulamento", "Whether changing address cancels all the rules"], ["A mudança mostra um registro. Ela não é uma regra nova para a cota.", "The change is a record. It does not create a new rule for the share."])
      ]
    },
    record: {
      title: ["O comprovante e o lastro", "The record and the backing"],
      scenes: [
        scene(["A rede registrou a emissão de 20 tokens. Qual fato dá para conferir ali?", "The network recorded that 20 tokens were issued. What can you verify there?"], ["A quantidade registrada na emissão", "The number recorded at issuance"], ["O histórico confirma o evento e sua quantidade.", "The history confirms the event and its quantity."], ["A existência dos 20 ativos na custódia", "The existence of the 20 assets in custody"], ["Para confirmar os ativos, confira também a documentação de custódia.", "To confirm the assets, also check the custody documentation."]),
        scene(["O relatório de custódia confirma 18 ativos. O que você faz?", "The custody report confirms 18 assets. What do you do?"], ["Conferir a diferença entre as fontes", "Check the discrepancy between the sources"], ["A diferença precisa ser explicada antes de concluir que o lastro cobre os 20 registros.", "The discrepancy needs an explanation before you conclude the backing covers all 20 records."], ["Tratar o saldo de rede como prova de todos os ativos", "Treat the network balance as proof of all assets"], ["As duas fontes mostram coisas distintas. O saldo não explica a diferença.", "The sources show different things. The balance does not explain the discrepancy."], 1),
        scene(["A emissora encerrou atividades. Onde verificar se existe algum valor a recuperar?", "The issuer closed down. Where do you check if any value can be recovered?"], ["Nos documentos, nos ativos disponíveis e no processo aplicável", "In the documents, available assets and relevant process"], ["Essas fontes ajudam a verificar quais direitos podem ser exercidos.", "These sources help establish which rights can be exercised."], ["Apenas no carimbo de data da emissão", "Only in the issuance timestamp"], ["A data confirma quando houve emissão. A recuperação exige outras informações.", "The timestamp confirms when issuance happened. Recovery requires more information."])
      ]
    },
    wallet: {
      title: ["A autorização inesperada", "The unexpected permission"],
      scenes: [
        scene(["Você quer receber uma cota de demonstração. Qual dado compartilha?", "You want to receive a demo share. What do you share?"], ["O endereço público", "The public address"], ["O endereço permite que a pessoa indique o destino da transferência.", "The address lets the sender specify the destination."], ["A chave privada", "The private key"], ["A chave permite agir em seu nome. Guarde-a com você.", "The key lets others act as you. Keep it private."]),
        scene(["Um botão de recebimento pede permissão para enviar seus tokens. Como reagir?", "A receive button asks for permission to send your tokens. What should you do?"], ["Recusar e conferir a operação pedida", "Decline and check the requested operation"], ["A operação descrita é de envio. Confira o que a assinatura autoriza antes de continuar.", "The requested action is a send. Check what the signature approves before proceeding."], ["Assinar porque o botão diz ‘receber’", "Sign because the button says ‘receive’"], ["O texto do botão pode ser diferente da operação autorizada.", "The button text may differ from the action being authorized."], 1),
        scene(["Um suposto suporte pede a frase de recuperação. Qual é sua decisão?", "Someone claiming to be support asks for your recovery phrase. What do you decide?"], ["Guardar a frase e usar o canal oficial", "Keep the phrase private and use the official channel"], ["Sua frase continua protegida. Você pode verificar o pedido no canal conhecido.", "Your phrase stays protected. You can verify the request through a known channel."], ["Enviar uma foto da frase", "Send a photo of the phrase"], ["Uma foto ainda entregaria acesso a quem ler a frase.", "A photo would still offer access to anyone who can read the phrase."])
      ]
    }
  },
  teen: {
    budget: {
      title: ["A feira precisa de um plano B", "The fair needs a backup plan"],
      scenes: [
        scene(["A turma recebeu R$ 120 por ingressos e pagou R$ 70 em material. Quanto ficou disponível?", "Your class received $120 for tickets and paid $70 for supplies. How much is available?"], ["R$ 50", "$50"], ["O caixa ficou com R$ 50. Tire os gastos do dinheiro recebido.", "The cash box has $50. Subtract what you spent from what you received."], ["R$ 190", "$190"], ["R$ 190 é a soma de entrada e gasto. O gasto precisa sair do caixa.", "$190 adds revenue and expenses. Expenses come out of the cash box."]),
        scene(["A turma precisa reservar R$ 25 para limpar a sala. Que compra cabe no caixa agora?", "Your class must set aside $25 to clean up. Which purchase fits the budget now?"], ["Cartazes de R$ 20", "$20 posters"], ["Você reserva a limpeza e ainda tem R$ 5 depois dos cartazes.", "You can cover cleanup and still have $5 left after the posters."], ["Enfeites de R$ 40", "$40 decorations"], ["Os enfeites e a limpeza custariam R$ 65. O caixa tem R$ 50.", "Decorations and cleanup would cost $65. The cash box has $50."], 1),
        scene(["O dia amanheceu chuvoso. A turma quer comprar mais itens contando com vendas novas. Qual é o primeiro passo?", "It's a rainy morning. Your class wants to buy more supplies using expected sales. What's the first step?"], ["Refazer o orçamento com uma previsão menor de vendas", "Revise the budget using a lower sales estimate"], ["A turma calcula o que consegue pagar mesmo se aparecer menos gente.", "The class can see what it can afford if fewer people show up."], ["Gastar o valor previsto como se já estivesse no caixa", "Spend expected sales as if they were cash on hand"], ["A feira ainda não arrecadou esse dinheiro. Um gasto agora pode ficar sem cobertura.", "The fair hasn't made that money yet. Spending now could leave a shortfall."])
      ]
    },
    risk: {
      title: ["Chuva no dia da feira", "Rain on fair day"],
      scenes: [
        scene(["A escola prevê chuva para o dia da feira. Qual risco imediato pode afetar as vendas?", "Rain is forecast for fair day. Which risk could affect sales right away?"], ["Menos gente pode comparecer", "Fewer people may come"], ["Se vier menos gente, a turma pode vender menos do que esperava.", "If fewer people come, the class may sell less than expected."], ["A previsão garante que todos venham", "The forecast guarantees everyone will come"], ["A chuva pode atrapalhar a ida. Planeje para uma presença menor.", "Rain could make it harder to attend. Plan for a smaller turnout."]),
        scene(["O grêmio vai vender suco e bolo. O que essa escolha reduz?", "The student council will sell juice and cake. What does that reduce?"], ["A dependência de um único produto", "Reliance on one product"], ["Se só o bolo vender pouco, o suco ainda pode trazer dinheiro.", "If only cake sales are low, juice can still bring in money."], ["Todo risco de prejuízo", "All risk of losing money"], ["O mesmo público compra os dois. A chuva pode afetar ambos.", "The same crowd buys both. Rain can affect both products."], 1),
        scene(["O público previsto caiu pela metade. Qual ação reduz a chance de sobras nos dois produtos?", "Expected attendance fell by half. What reduces the risk of leftovers for both products?"], ["Ajustar a quantidade dos dois", "Adjust the amount of both products"], ["A turma reduz o gasto e compra uma quantidade mais próxima do novo público.", "The class spends less and buys amounts closer to the new turnout."], ["Dobrar a compra para compensar", "Double the purchase to make up for it"], ["Comprar mais aumenta a sobra se vier menos gente.", "Buying more increases leftovers if fewer people come."])
      ]
    },
    cota: {
      title: ["Quanto cabe a cada grupo?", "How much goes to each group?"],
      scenes: [
        scene(["A banca foi dividida em 12 partes. Seu grupo comprou 3. Qual é a participação?", "The stand was divided into 12 shares. Your group bought 3. What is its share?"], ["Um quarto, ou 25%", "One quarter, or 25%"], ["Três de doze partes equivalem a um quarto.", "Three out of twelve equals one quarter."], ["Metade, ou 50%", "Half, or 50%"], ["Metade seria 6 das 12 partes. Seu grupo tem 3.", "Half is 6 out of 12. Your group has 3."]),
        scene(["A banca teve R$ 24 de prejuízo, dividido pela participação. Quanto cabe ao grupo?", "The stand lost $24, split by each group's share. How much is your group's share of the loss?"], ["R$ 6 de prejuízo", "$6 of the loss"], ["O grupo assume um quarto do prejuízo. Divida R$ 24 por 4.", "The group bears one quarter of the loss. Divide $24 by four."], ["R$ 6 de lucro", "$6 of profit"], ["O projeto deu prejuízo. A parte do grupo veio de uma perda, mesmo com as cotas em mãos.", "The project lost money. The group's share is a loss even though it owns shares."], 1),
        scene(["Para a próxima feira, o grupo quer saber como as partes serão distribuídas. Onde olhar?", "For the next fair, the group wants to know how shares will be split. Where should it look?"], ["No acordo do projeto", "In the project agreement"], ["O acordo registra a participação e como o resultado será dividido.", "The agreement records ownership and how results are split."], ["Só na quantidade de lanches da banca", "Only at the number of snacks at the stand"], ["O estoque não informa qual parte cabe a cada grupo. Confira o acordo.", "Inventory does not tell you each group's share. Check the agreement."])
      ]
    },
    record: {
      title: ["A taxa do passeio foi registrada", "The trip fee was recorded"],
      scenes: [
        scene(["A turma pagou o passeio. Que evidência mostra que o pagamento foi registrado?", "Your class paid for a trip. What shows the payment was recorded?"], ["O comprovante ou a planilha de pagamentos", "The receipt or payment spreadsheet"], ["A turma pode localizar a confirmação de quem pagou.", "The class can look up confirmation of who paid."], ["O roteiro do passeio", "The trip itinerary"], ["O roteiro indica a programação. Ele não confirma um pagamento.", "The itinerary shows what is planned. It does not confirm payment."]),
        scene(["O passeio foi remarcado. Onde verificar se a mudança dá direito a reembolso?", "The trip was rescheduled. Where can the class check if that qualifies for a refund?"], ["Nas regras de cancelamento e mudança", "In the cancellation and rescheduling rules"], ["As regras indicam quais mudanças permitem pedir devolução.", "The rules indicate which changes qualify for a refund."], ["Apenas no valor pago na planilha", "Only in the amount paid on the spreadsheet"], ["A planilha confirma o valor pago. As condições de devolução estão nas regras.", "The spreadsheet confirms the amount paid. The rules specify refund conditions."], 1),
        scene(["A secretaria pede evidências para analisar um pedido. O que juntar?", "The school office needs evidence to review a request. What should you collect?"], ["O recibo e a regra que se aplica à mudança", "The receipt and the rule that applies to the change"], ["Um documento comprova o pagamento e o outro explica a condição de devolução.", "One document proves payment and the other explains refund eligibility."], ["Só uma foto do local do passeio", "Only a photo of the trip venue"], ["A foto não documenta o pagamento nem a regra do passeio.", "The photo does not document payment or the trip rules."])
      ]
    },
    wallet: {
      title: ["O item surpresa do jogo", "The surprise game item"],
      scenes: [
        scene(["Uma amiga quer mandar um item em um jogo fictício. Qual informação serve para receber?", "A friend wants to send an item in a fictional game. What information lets you receive it?"], ["Seu endereço público", "Your public address"], ["Ele indica o destino do item. Sua chave continua protegida.", "It tells your friend where to send the item. Your key stays private."], ["Sua chave privada", "Your private key"], ["Quem tem a chave pode agir em seu nome e mover seus itens.", "Anyone with the key can act as you and move your items."]),
        scene(["Uma tela diz que vai entregar um item, mas pede acesso a todos os seus itens. Qual é a escolha segura?", "A screen says it will deliver an item but asks for access to all of yours. Which is the safer choice?"], ["Recusar e conferir o pedido", "Decline and check the request"], ["Você evita autorizar uma ação maior do que esperava.", "You avoid approving more than you intended."], ["Dar acesso para receber logo", "Allow access to get the item quickly"], ["A autorização pode permitir que a outra parte mova itens que já são seus.", "The permission may let someone else move items you already own."], 1),
        scene(["O link chegou no grupo da turma com uma promessa de prêmio. Antes de fazer outra tentativa, a quem você recorre?", "The link came through the class group with a promise of a prize. Where do you check before trying again?"], ["Ao canal oficial do jogo", "The game's official channel"], ["Use o canal conhecido para conferir a promoção e mantenha a chave privada com você.", "Use the known channel to verify the promotion and keep your private key to yourself."], ["À caixa de mensagens do próprio link", "The inbox linked from the message"], ["O canal do link pode estar sob controle de quem fez o pedido. Use o canal oficial.", "The linked channel could be controlled by whoever made the request. Use the official channel."])
      ]
    }
  }
};

export function storyForUnit(audience, unit) {
  const id = audience === "teen" && unit.lessons.includes("budget") ? "budget"
    : unit.lessons.includes("risk") ? "risk" : unit.lessons.at(-1);
  return { id, ...stories[audience][id] };
}

export function courseStories(audience, level) {
  return courseSections(audience, level).flatMap(section => section.units.map(unit => ({ ...storyForUnit(audience, unit), lessons: unit.lessons })));
}
