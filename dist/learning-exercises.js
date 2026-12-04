const question = (pt, en, optionsPt, optionsEn, correct) => ({
  pt, en, options: { pt: optionsPt, en: optionsEn }, correct
});

export const lessonExercises = {
  budget: {
    points: [
      {
        label: ["O que entra e o que sai", "Money in and money out"],
        explanations: [null, ["Separe o dinheiro que a banca recebe das vendas do dinheiro que gasta com materiais. Anote os dois antes de decidir o que comprar.", "Track what the stand earns from sales and what it spends on supplies. Write down both before deciding what to buy."]],
        school: question("A turma vendeu rifas e comprou papel para os cartazes. O que entra no caixa da feira?", "The class sold raffle tickets and bought paper for posters. Which item puts money in the cash box?", ["O papel comprado", "O dinheiro das rifas vendidas", "A lista de compras"], ["The paper it bought", "Money from the raffle tickets", "The shopping list"], 1),
        schoolReview: question("O grêmio recebeu R$ 30 dos ingressos e pagou R$ 12 pela decoração. Qual valor foi uma saída?", "The student council received $30 from tickets and paid $12 for decorations. Which amount went out?", ["R$ 30 dos ingressos", "R$ 42 no total", "R$ 12 da decoração"], ["The $30 from tickets", "$42 altogether", "The $12 for decorations"], 2)
      },
      {
        label: ["Quanto sobra no orçamento", "What's left in the budget"],
        explanations: [null, ["Para saber se sobrou dinheiro, tire o gasto do que entrou. Se entraram R$ 50 e saíram R$ 35, sobram R$ 15.", "To see what's left, subtract what you spent from what you took in. If $50 came in and $35 went out, you have $15 left."]],
        school: question("A banca recebeu R$ 70 e pagou R$ 45 pelos materiais. Quanto sobrou?", "The stand took in $70 and paid $45 for supplies. How much is left?", ["R$ 25", "R$ 70", "R$ 115"], ["$25", "$70", "$115"], 0),
        schoolReview: question("A turma arrecadou R$ 60, mas o material custou R$ 75. Como fechou o caixa?", "The class took in $60, but supplies cost $75. How did the budget end up?", ["Sobram R$ 15", "Faltam R$ 15", "Fechou no zero"], ["$15 is left", "$15 short", "It broke even"], 1)
      }
    ]
  },
  cota: {
    points: [
      {
        label: ["Participação no fundo", "Ownership in a fund"],
        explanations: [
          ["Se um fundo tem 100 cotas, cada cota representa uma das 100 partes. Quem tem duas cotas possui duas dessas partes.", "If a fund has 100 shares, each share represents one of the 100 parts. Holding two shares gives you two of those parts."],
          ["Imagine a turma dividindo o projeto da feira em 20 partes. Se seu grupo tem duas, essas duas são a participação de vocês no projeto.", "Imagine your class splitting the fair project into 20 shares. If your group has two, those two shares represent your stake in the project."]
        ],
        school: question("O projeto da feira foi dividido em 20 partes. O que significa ter duas delas?", "The fair project was divided into 20 shares. What does holding two mean?", ["A turma deve dinheiro ao grupo", "O grupo tem duas partes do projeto", "Cada integrante paga duas taxas"], ["The class owes the group money", "The group holds two shares of the project", "Each group member pays two fees"], 1),
        review: question("Um fundo tem 50 cotas. Uma pessoa tem 5. Que fração da participação ela tem?", "A fund has 50 shares. A person holds 5. What fraction do they own?", ["5 de 50", "50 de 5", "5 de 5"], ["5 out of 50", "50 out of 5", "5 out of 5"], 0),
        schoolReview: question("O grêmio dividiu o orçamento de um projeto em 30 partes iguais. Uma equipe ficou com 3. Que fração do orçamento ela representa?", "The student council divided a project budget into 30 equal shares. One team got 3. What fraction of the budget does it represent?", ["30 de 3", "3 de 3", "3 de 30"], ["30 out of 3", "3 out of 3", "3 out of 30"], 2)
      },
      {
        label: ["Participação e lucro", "Ownership and profit"],
        explanations: [
          ["Uma cota indica a sua parte. Se os ativos do fundo perderem valor, sua parte também pode valer menos.", "A share shows your portion. If the fund's assets lose value, your portion can also be worth less."],
          ["Ter uma parte da banca de lanches dá ao grupo uma participação. Se pouco lanche for vendido, o gasto pode superar o dinheiro que entrou.", "A share in the snack stand gives your group a stake. If few snacks sell, the stand can spend more than it takes in."]
        ],
        school: question("Seu grupo tem duas partes da banca da feira. O que dá para afirmar antes da venda?", "Your group holds two shares of the fair stand. What do you know before it opens?", ["O lucro já está garantido", "Todos vão receber o mesmo valor", "O grupo tem participação, e o resultado depende das vendas e dos custos"], ["The profit is guaranteed", "Everyone will receive the same amount", "The group has a stake, and the outcome depends on sales and costs"], 2),
        review: question("O fundo teve perda no mês. O que pode acontecer com o valor da sua cota?", "The fund recorded a loss this month. What can happen to the value of your share?", ["Ele fica fixo", "Ele pode cair", "Ele sempre sobe"], ["It stays fixed", "It can fall", "It always rises"], 1),
        schoolReview: question("As vendas da barraca renderam R$ 60 e o material custou R$ 80. Qual foi o resultado do projeto?", "The stand took in $60 and supplies cost $80. What was the project's result?", ["Prejuízo de R$ 20", "Lucro de R$ 20", "O grupo ganhou porque tinha partes do projeto"], ["A $20 loss", "A $20 profit", "The group made money because it owned shares"], 0)
      }
    ]
  },
  token: {
    points: [
      {
        label: ["O que o token representa", "What a token represents"],
        explanations: [
          ["O token é uma representação digital. Quando ele está associado a uma cota, ajuda a identificar essa participação e acompanhar seu registro.", "A token is a digital representation. When linked to a share, it helps identify the holding and track its record."],
          ["O código no celular pode identificar quem se inscreveu no campeonato. Ele é a representação digital daquela inscrição.", "The code on a phone can identify who signed up for the tournament. It is a digital representation of that entry."]
        ],
        school: question("O QR code da gincana está ligado à inscrição da sua equipe. O que ele representa?", "The field day QR code is linked to your team entry. What does it represent?", ["A inscrição da equipe", "O resultado da gincana", "O valor do prêmio"], ["The team's entry", "The result of field day", "The value of the prize"], 0),
        review: question("Um ingresso digital é vinculado a um token. Que informação essa representação pode ajudar a conferir?", "A digital ticket is linked to a token. What can that representation help verify?", ["O preço de todos os ingressos", "O risco de cancelamento", "A qual ingresso o token está vinculado"], ["The price of every ticket", "The risk of cancellation", "Which ticket the token is linked to"], 2),
        schoolReview: question("A biblioteca usa códigos digitais para identificar empréstimos. O que um código de empréstimo ajuda a confirmar?", "The school library uses digital codes for loans. What can a loan code help confirm?", ["Quem escreveu o livro", "Qual empréstimo foi registrado", "Se todo livro pode ficar em casa para sempre"], ["Who wrote the book", "Which loan was recorded", "Whether you can keep every book forever"], 1)
      },
      {
        label: ["Direitos e regras de transferência", "Rights and transfer rules"],
        explanations: [
          ["O token ajuda a acompanhar a participação. Os documentos do produto dizem quais direitos ela dá e em que condições pode ser transferida.", "A token helps track a holding. The product documents state its rights and the conditions for transferring it."],
          ["Um QR code identifica a vaga. Se o campeonato tiver limite de idade ou autorização para trocar de time, vale o regulamento do campeonato.", "A QR code identifies the spot. The tournament rules cover age limits and whether a team swap needs approval."]
        ],
        school: question("Seu time quer passar a vaga do campeonato a outra turma. Onde confere se pode?", "Your team wants to give its tournament spot to another class. Where can you check if that is allowed?", ["No desenho do QR code", "Na pontuação do último jogo", "No regulamento do campeonato"], ["In the QR code pattern", "In the last match score", "In the tournament rules"], 2),
        review: question("Um aplicativo mostra o token na carteira. Onde você confirma as condições para transferir a cota?", "An app shows the token in your wallet. Where do you confirm the conditions for transferring the share?", ["Nos documentos do produto", "No nome do aplicativo", "No código do token sozinho"], ["In the product documents", "In the app's name", "In the token code alone"], 0),
        schoolReview: question("O crachá digital de um evento aparece no celular de outra pessoa. O que define se ela pode entrar?", "An event's digital badge appears on someone else's phone. What determines if they can enter?", ["A marca do celular", "As regras do evento", "A cor do crachá"], ["The phone brand", "The event rules", "The badge color"], 1)
      }
    ]
  },
  wallet: {
    points: [
      {
        label: ["Controle das assinaturas", "Control over signatures"],
        explanations: [
          ["A chave privada permite autorizar ações. Antes de assinar uma transferência, confira o destino e a operação que está aprovando.", "The private key can authorize actions. Before signing a transfer, check the recipient and the operation you are approving."],
          ["É como a senha da plataforma da escola: quem consegue usar pode enviar coisas em seu nome. Na carteira, a chave permite assinar ações em seu nome.", "It's like a school portal password: whoever can use it can send things as you. In a wallet, the key can sign actions in your name."]
        ],
        school: question("Alguém consegue usar a chave privada da sua carteira. O que essa pessoa pode fazer?", "Someone gets access to your wallet's private key. What can they do?", ["Aumentar o valor do token", "Mudar o câmbio", "Assinar ações em seu nome"], ["Increase the token's value", "Change the exchange rate", "Sign actions in your name"], 2),
        review: question("Uma carteira pede sua assinatura para enviar um token. O que você deve conferir?", "A wallet requests a signature to send a token. What should you check?", ["O destino e o que será enviado", "Só a cor do botão", "O preço de outra moeda"], ["The recipient and what will be sent", "Only the button color", "The price of another currency"], 0),
        schoolReview: question("Um jogo fictício pede que você assine o envio de um item digital. O que vale conferir antes?", "A fictional game asks you to sign a transfer of a digital item. What should you check first?", ["O recorde do jogo", "Para quem e o que será enviado", "Quantas pessoas estão online"], ["The high score", "The recipient and what will be sent", "How many people are online"], 1)
      },
      {
        label: ["Proteção da chave privada", "Protecting the private key"],
        explanations: [
          ["Mantenha a chave privada com você. Para receber uma transferência, use o endereço público da carteira e confira a origem de qualquer pedido de dados.", "Keep your private key to yourself. To receive a transfer, use your public wallet address and check the source of any request for information."],
          ["Se alguém mandar mensagem dizendo que precisa da sua chave para liberar um prêmio, guarde a chave e confira a informação por um canal oficial.", "If someone messages you asking for your key to unlock a prize, keep your key private and check through an official channel."]
        ],
        school: question("Uma mensagem no grupo da turma pede a chave privada da carteira para liberar um prêmio. Qual é a melhor resposta?", "A message in your class group asks for your wallet's private key to unlock a prize. What should you do?", ["Enviar só metade da chave", "Guardar a chave e conferir pelo canal oficial", "Mandar a chave por mensagem privada"], ["Send only half the key", "Keep the key private and check through an official channel", "Send the key in a private message"], 1),
        review: question("Uma pessoa confiável quer enviar um token para você. Que informação é apropriado fornecer?", "Someone you trust wants to send you a token. Which information is suitable to provide?", ["A frase de recuperação", "A chave privada", "O endereço público para receber"], ["The recovery phrase", "The private key", "The public receiving address"], 2),
        schoolReview: question("Uma colega quer enviar um item digital em um jogo fictício. Que informação serve para indicar o destino?", "A classmate wants to send you a digital item in a fictional game. What identifies where to send it?", ["O endereço público", "A frase de recuperação", "A chave privada"], ["The public address", "The recovery phrase", "The private key"], 0)
      }
    ]
  },
  record: {
    points: [
      {
        label: ["Eventos que ficam registrados", "Events recorded on-chain"],
        explanations: [
          ["O histórico pode confirmar que uma emissão ou transferência aconteceu. Ele mostra o evento que foi registrado.", "The history can confirm that an issuance or transfer occurred. It shows the event that was recorded."],
          ["O recibo do grêmio mostra o pagamento que aconteceu. É como a rede registrar que um token mudou de dono.", "The student council receipt shows that a payment happened. It is like the network recording that a token changed hands."]
        ],
        school: question("O grêmio registrou em uma planilha a passagem de um ingresso de uma equipe para outra. O que ela mostra?", "The student council spreadsheet recorded a ticket moving from one team to another. What does it show?", ["Que o evento terá lucro", "Que a transferência do ingresso foi registrada", "Que o evento foi cancelado"], ["That the event will make a profit", "That the ticket transfer was recorded", "That the event was cancelled"], 1),
        review: question("A rede mostra uma emissão feita ontem. Qual fato esse registro permite verificar?", "The network shows an issuance from yesterday. Which fact can you verify from that entry?", ["Que a emissão foi registrada", "Que o preço vai subir", "Que não haverá perdas"], ["That the issuance was recorded", "That the price will rise", "That there will be no losses"], 0),
        schoolReview: question("A cantina registrou o pagamento de um pedido hoje. O que o recibo ajuda a conferir?", "The cafeteria recorded a payment today. What does the receipt help verify?", ["Se o lanche estava bom", "Se a cantina terá lucro no mês", "Que o pagamento foi registrado"], ["Whether the snack tasted good", "Whether the cafeteria will make a profit this month", "That the payment was recorded"], 2)
      },
      {
        label: ["O que precisa de outra fonte", "What needs another source"],
        explanations: [
          ["Uma transferência registrada conta o que aconteceu na rede. Para conferir direitos e avaliar o ativo, consulte os documentos e outras informações sobre o produto.", "A recorded transfer tells you what happened on the network. To verify rights and evaluate the asset, check the documents and other product information."],
          ["O recibo prova o pagamento da rifa. Se a rifa for cancelada, procure as regras do grêmio para saber como pedir o dinheiro de volta.", "The receipt shows you paid for the raffle. If it is cancelled, check the student council rules to learn how to ask for a refund."]
        ],
        school: question("Você tem o recibo de uma rifa que foi cancelada. Onde descobre como pedir reembolso?", "You have a receipt for a cancelled raffle. Where can you find out how to ask for a refund?", ["No número sorteado", "Na lista dos pagamentos apenas", "Nas regras da rifa"], ["In the winning number", "In the payment list alone", "In the raffle rules"], 2),
        review: question("O token está registrado e a emissora encerrou as atividades. O que é necessário para entender se há valores a recuperar?", "The token is recorded and the issuer shut down. What do you need to check to understand whether any money can be recovered?", ["A cor do ícone", "Os documentos, os ativos disponíveis e o processo aplicável", "Só a hora da última transferência"], ["The icon color", "The documents, available assets and applicable process", "Only the time of the last transfer"], 1),
        schoolReview: question("O campeonato foi cancelado. Você tem o comprovante da inscrição. O que diz se a taxa pode ser devolvida?", "The tournament was cancelled. You have proof that you signed up. What tells you whether the fee can be refunded?", ["O regulamento e as condições do cancelamento", "A data do comprovante, sozinha", "A tabela dos jogos"], ["The rules and cancellation terms", "The receipt date alone", "The fixture list"], 0)
      }
    ]
  },
  risk: {
    points: [
      {
        label: ["Fontes de risco", "Sources of risk"],
        explanations: [
          ["Se o valor em dólar ficar igual, a quantia em reais ainda pode mudar com o câmbio. Também há risco de o ativo perder valor ou de faltar comprador.", "Even if the dollar amount stays the same, the value in reais can change with the exchange rate. The asset can also lose value or be hard to sell."],
          ["Se a turma juntar dinheiro para pagar um item em dólar e o dólar subir, vai precisar de mais reais para pagar o mesmo preço. Esse é um exemplo de risco cambial.", "If your class saves up for something priced in dollars and the dollar rises, it needs more reais to pay the same price. That is one example of currency risk."]
        ],
        school: question("O clube da escola quer um jogo digital de US$ 10. O dólar subiu. O que pode acontecer com o preço em reais?", "The school club wants a digital game priced at US$10. The dollar rises. What can happen to the price in reais?", ["Pode subir", "Sempre fica igual", "Sempre cai"], ["It can rise", "It always stays the same", "It always falls"], 0),
        review: question("Um ativo manteve o preço em dólares, mas o dólar caiu frente ao real. O que pode acontecer com seu valor em reais?", "An asset's dollar price stayed the same, but the dollar fell against the real. What can happen to its value in reais?", ["Só pode subir", "Pode cair", "Fica sempre igual"], ["It can only rise", "It can fall", "It always stays the same"], 1),
        schoolReview: question("O grêmio orçou uma camiseta em uma loja estrangeira. O preço em dólar ficou igual, mas o preço em reais mudou. Qual é uma possível causa?", "The student council priced a shirt from an overseas shop. Its dollar price stayed the same, but the price in reais changed. What could explain it?", ["A estampa", "O tamanho da camiseta", "A variação do câmbio"], ["The design", "The shirt size", "A change in the exchange rate"], 2)
      },
      {
        label: ["Diversificação e perdas", "Diversification and losses"],
        explanations: [
          ["Dividir entre ativos reduz a dependência de um só. Um evento que afete vários ativos ao mesmo tempo ainda pode gerar perdas.", "Spreading holdings reduces reliance on one asset. An event that affects several assets at once can still cause losses."],
          ["Vender dois tipos de lanche ajuda se um vender pouco. Se chover e a feira esvaziar, os dois podem encalhar.", "Selling two snacks helps if one is unpopular. If rain keeps people away from the fair, both can go unsold."]
        ],
        school: question("A turma comprou suco e sanduíche para a feira. Choveu e quase ninguém foi. O que pode acontecer?", "Your class bought juice and sandwiches for the fair. It rained and almost nobody came. What can happen?", ["A turma tem lucro garantido", "Os dois produtos podem encalhar", "Só um produto pode encalhar"], ["The class is guaranteed a profit", "Both items can go unsold", "Only one item can go unsold"], 1),
        review: question("Uma pessoa divide os recursos entre empresas de setores diferentes. Em que cenário ainda pode perder?", "Someone splits their money between companies in different industries. When could they still lose money?", ["Se ambos os setores forem atingidos por uma crise", "Apenas se tiver comprado cotas no mesmo dia", "Somente se todos os ativos tiverem o mesmo nome"], ["If a crisis hits both industries", "Only if they bought the shares on the same day", "Only if all assets have the same name"], 0),
        schoolReview: question("O grêmio preparou dois jogos pagos para a feira. A escola cancelou o evento. O que isso mostra?", "The student council prepared two paid games for the fair. The school cancelled the event. What does that show?", ["Um dos jogos vai dar lucro mesmo assim", "Ter dois jogos garante a devolução do dinheiro gasto", "Um imprevisto pode afetar os dois jogos"], ["One game will still make a profit", "Having two games guarantees the money spent comes back", "An unexpected event can affect both games"], 2)
      }
    ]
  }
};
