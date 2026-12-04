export function check(pt, en, correct, ptAnswer, enAnswer, ...answers) {
  answers.splice(correct, 0, [ptAnswer, enAnswer, []]);
  return {
    pt, en, correct,
    options: { pt: answers.map(([text]) => text), en: answers.map(([, text]) => text) },
    missing: answers.map(([, , missing]) => missing)
  };
}

export const learningAssessments = {
  cota: {
    adult: {
      pre: check("Uma pessoa compra cotas de um fundo. O que ela passa a ter?", "Someone buys shares in a fund. What do they now hold?", 1,
        "Uma parte do fundo, cujo valor pode subir ou cair", "A portion of the fund that can rise or fall in value",
        ["Uma parte do fundo com lucro garantido", "A portion of the fund with guaranteed profit", [1]],
        ["Um empréstimo ao fundo, com resultado que pode variar", "A loan to the fund with an uncertain result", [0]]),
      post: { visual: { kind: "statement", total: 100, held: 5 }, ...check("Um fundo tem 100 cotas e Ana tem 5. Qual frase descreve a participação dela?", "A fund has 100 shares and Ana holds 5. Which statement describes her holding?", 2,
        "Ela tem 5 das 100 cotas e pode ter ganho ou perda", "She owns 5 out of 100 shares and may gain or lose money",
        ["Ela tem 5 das 100 cotas e vai lucrar com certeza", "She owns 5 out of 100 shares and is certain to make a profit", [1]],
        ["Ela tem 100 das 100 cotas e pode ter ganho ou perda", "She owns 100 out of 100 shares and may gain or lose money", [0]]) },
      challenge: check("Uma pessoa tem 4 de 40 cotas. Os ativos do fundo caíram de valor. O que pode acontecer?", "Someone holds 4 of 40 shares. The fund's assets fell in value. What can happen?", 0,
        "Ela continua com 4 cotas, que podem valer menos", "They still hold 4 shares, which may now be worth less",
        ["Ela continua com 4 cotas, com lucro garantido", "They still hold 4 shares, with guaranteed profit", [1]],
        ["Ela passa a ter 40 cotas, que podem valer menos", "They now hold 40 shares, which may be worth less", [0]])
    },
    teen: {
      pre: check("A turma divide a banca da feira em 10 partes. Seu grupo fica com 2. O que isso significa?", "The class splits a fair stand into 10 shares. Your group gets 2. What does this mean?", 2,
        "O grupo tem 2 partes e o resultado depende das vendas e dos gastos", "Your group holds 2 shares, and the outcome depends on sales and expenses",
        ["O grupo tem 2 partes e já tem lucro garantido", "Your group holds 2 shares and is guaranteed a profit", [1]],
        ["O grupo ficou com a banca inteira, que ainda pode dar prejuízo", "Your group owns the entire stand, which may still lose money", [0]]),
      post: check("Há 20 partes na banca de sucos e seu grupo tem 3. Se chover, qual frase ainda vale?", "A juice stand has 20 shares and your group holds 3. If it rains, which statement is still true?", 0,
        "O grupo tem 3 das 20 partes e pode ter prejuízo", "The group has 3 out of 20 shares and may lose money",
        ["O grupo tem 3 das 20 partes e sempre ganha dinheiro", "The group has 3 out of 20 shares and always makes money", [1]],
        ["O grupo tem todas as partes, mas pode ter prejuízo", "The group has all the shares but may lose money", [0]]),
      challenge: check("Seu grupo tem 4 de 40 partes do projeto da feira. A arrecadação ficou abaixo dos gastos. Qual é a situação do grupo?", "Your group has 4 out of 40 shares in the fair project. Revenue fell below expenses. Where does that leave your group?", 1,
        "Ainda tem as 4 partes e participa de um projeto que deu prejuízo", "It still holds 4 shares in a project that lost money",
        ["Ainda tem as 4 partes e recebe lucro garantido", "It still holds 4 shares and is guaranteed a profit", [1]],
        ["Ficou com todas as partes do projeto, que deu prejuízo", "It now holds all the shares in the project that lost money", [0]])
    }
  },
  budget: {
    teen: {
      pre: check("A banca recebeu R$ 40 em vendas e pagou R$ 30 em materiais. Como fica o caixa?", "The stand made $40 in sales and paid $30 for supplies. Where does its budget stand?", 0,
        "Entraram R$ 40, saíram R$ 30 e sobraram R$ 10", "$40 came in, $30 went out, and $10 is left",
        ["Entraram R$ 40, saíram R$ 30 e sobraram R$ 70", "$40 came in, $30 went out, and $70 is left", [1]],
        ["Entraram R$ 30, saíram R$ 40 e sobraram R$ 70", "$30 came in, $40 went out, and $70 is left", [0, 1]]),
      post: { visual: { kind: "fair", sales: 55, paint: 38 }, ...check("A turma recebeu R$ 55 pelos ingressos e gastou R$ 38 com tinta. O que deve anotar?", "The class received $55 for tickets and spent $38 on paint. What should it record?", 2,
        "Entrada de R$ 55, saída de R$ 38 e sobra de R$ 17", "$55 in, $38 out, and $17 left",
        ["Entrada de R$ 55, saída de R$ 38 e sobra de R$ 93", "$55 in, $38 out, and $93 left", [1]],
        ["Entrada de R$ 38, saída de R$ 55 e sobra de R$ 93", "$38 in, $55 out, and $93 left", [0, 1]]) },
      challenge: check("A turma arrecadou R$ 110 na feira e pagou R$ 85 pelos materiais. Qual é o balanço correto?", "The class took in $110 at the fair and spent $85 on supplies. Which account of the budget is correct?", 1,
        "Entraram R$ 110, saíram R$ 85 e sobraram R$ 25", "$110 came in, $85 went out, and $25 is left",
        ["Entraram R$ 110, saíram R$ 85 e sobraram R$ 35", "$110 came in, $85 went out, and $35 is left", [1]],
        ["Entraram R$ 85, saíram R$ 110 e sobraram R$ 35", "$85 came in, $110 went out, and $35 is left", [0, 1]])
    }
  },
  token: {
    adult: {
      pre: check("Uma cota aparece como token no aplicativo. O que isso quer dizer?", "A share appears as a token in the app. What does this mean?", 2,
        "O token representa a cota, e os documentos definem seus direitos", "The token represents the share, and the documents define its rights",
        ["O token representa a cota e substitui os documentos", "The token represents the share and replaces the documents", [1]],
        ["O token é só uma senha de acesso, e os documentos definem os direitos", "The token is just a password, and the documents define the rights", [0]]),
      post: check("O aplicativo mostra o token de Ana. Ela quer transferir sua cota. O que deve conferir?", "The app shows Ana's token. She wants to transfer her share. What should she check?", 0,
        "O token identifica a cota e o regulamento diz se a transferência é permitida", "The token identifies the share and the rules say whether it can be transferred",
        ["O token identifica a cota e basta para transferi-la a qualquer pessoa", "The token identifies the share and is enough to transfer it to anyone", [1]],
        ["O regulamento orienta a transferência, e o token só informa o preço", "The rules guide the transfer, and the token only shows the price", [0]]),
      challenge: check("Uma cota tokenizada ainda está no prazo de carência. O que vale para a transferência?", "A tokenized share is still in its lock-up period. What applies to its transfer?", 1,
        "O token representa a cota e a carência segue as regras do produto", "The token represents the share and its lock-up follows the product rules",
        ["O token representa a cota e libera a transferência mesmo durante a carência", "The token represents the share and allows transfer even during the lock-up", [1]],
        ["A carência continua, mas o token representa apenas uma taxa", "The lock-up still applies, but the token only represents a fee", [0]])
    },
    teen: {
      pre: check("Sua equipe recebeu um QR code para entrar na gincana. O que ele faz?", "Your team received a QR code to enter field day. What does it do?", 1,
        "Identifica a inscrição da equipe, que segue as regras da gincana", "It identifies the team's entry, which follows the field day rules",
        ["Identifica a inscrição e permite que qualquer pessoa entre", "It identifies the entry and lets anyone in", [1]],
        ["As regras continuam valendo, mas o código só mostra a pontuação", "The rules still apply, but the code only shows the score", [0]]),
      post: check("Uma turma quer passar a vaga do campeonato a outra. Qual afirmação faz sentido?", "One class wants to give another class its tournament spot. Which statement makes sense?", 2,
        "A inscrição digital identifica a vaga, e o regulamento diz se é possível passá-la", "The digital entry identifies the spot, and the rules say if it can be passed on",
        ["A inscrição identifica a vaga e pode ser transferida só enviando uma foto", "The entry identifies the spot and can be transferred by sending a photo", [1]],
        ["O regulamento importa, mas a inscrição digital só mostra o placar dos jogos", "The rules matter, but the digital entry just shows the scores", [0]]),
      challenge: check("O QR code de uma inscrição aparece no celular de outra turma. O que isso permite concluir?", "An entry QR code appears on another class's phone. What can you conclude?", 0,
        "O código identifica a inscrição, e as regras dizem se a outra turma pode usá-la", "The code identifies the entry, and the rules say whether the other class can use it",
        ["O código identifica a inscrição e garante o acesso à outra turma", "The code identifies the entry and guarantees access to the other class", [1]],
        ["As regras definem o acesso, e o código só mostra quem ganhou", "The rules determine access, and the code only shows who won", [0]])
    }
  },
  wallet: {
    adult: {
      pre: check("Alguém pede a chave privada da sua carteira. Para que ela serve e o que você deve fazer?", "Someone asks for your wallet's private key. What is it for and what should you do?", 0,
        "Ela permite assinar ações. Guarde-a com você", "It can sign actions. Keep it to yourself",
        ["Ela permite assinar ações. Envie por mensagem privada", "It can sign actions. Send it in a private message", [1]],
        ["Ela só mostra saldos. Guarde-a com você", "It only shows balances. Keep it to yourself", [0]]),
      post: check("Você quer receber um token sem dar acesso à sua carteira. O que deve informar?", "You want to receive a token without giving access to your wallet. What should you share?", 1,
        "O endereço público. A chave privada fica com quem autoriza as ações", "Your public address. The private key stays with the person authorizing actions",
        ["A chave privada, que permite autorizar ações", "Your private key, which can authorize actions", [1]],
        ["O endereço público, porque ele permite autorizar ações na carteira", "Your public address, because it can authorize wallet actions", [0]]),
      challenge: check("Um suposto suporte pede a frase de recuperação e sua assinatura. Como agir?", "Someone claiming to be support asks for your recovery phrase and a signature. What should you do?", 2,
        "Guarde a frase e confira a operação antes de autorizar qualquer ação", "Keep the phrase private and check the operation before authorizing anything",
        ["Envie a frase e confira o que a assinatura autoriza", "Send the phrase and check what the signature authorizes", [1]],
        ["Guarde a frase, mas assine sem conferir porque a assinatura só abre a tela", "Keep the phrase private but sign without checking because a signature only opens the screen", [0]])
    },
    teen: {
      pre: check("O grupo da turma recebe um link que pede a chave da carteira. Qual atitude faz sentido?", "The class group receives a link that asks for a wallet key. What makes sense?", 2,
        "Guardar a chave, porque ela pode autorizar ações em seu nome", "Keep the key private because it can authorize actions in your name",
        ["Enviar a chave por mensagem direta, mesmo que ela possa autorizar ações", "Send the key by direct message even though it can authorize actions", [1]],
        ["Guardar a chave porque ela só mostra a foto do perfil", "Keep the key private because it only shows the profile photo", [0]]),
      post: check("Uma amiga quer enviar um item digital em um jogo fictício. O que você compartilha?", "A friend wants to send you a digital item in a fictional game. What do you share?", 0,
        "O endereço público. A chave fica com você, pois permite assinar envios", "Your public address. Keep your key because it can sign transfers",
        ["A chave privada, mesmo que ela permita assinar envios", "Your private key even though it can sign transfers", [1]],
        ["O endereço público, pois ele permite assinar envios em seu nome", "Your public address, because it can sign transfers in your name", [0]]),
      challenge: check("Um link promete um prêmio se você der a chave e assinar uma tela sem detalhes. Qual é a melhor saída?", "A link promises a prize if you share your key and sign a screen with no details. What's the best response?", 1,
        "Guardar a chave e conferir, pelo canal oficial, o que a assinatura faria", "Keep the key private and check through an official channel what the signature would do",
        ["Entregar a chave e conferir o que a assinatura faria", "Hand over the key and check what the signature would do", [1]],
        ["Guardar a chave e assinar sem conferir, porque assinatura nunca autoriza envios", "Keep the key private and sign without checking because signatures never authorize transfers", [0]])
    }
  },
  record: {
    adult: {
      pre: check("A rede registrou a transferência de uma cota. O que dá para afirmar?", "The network recorded a share transfer. What can you conclude?", 0,
        "A transferência foi registrada. A qualidade do ativo exige outras informações", "The transfer was recorded. Asset quality requires other information",
        ["A transferência foi registrada e isso comprova a qualidade do ativo", "The transfer was recorded and proves the asset's quality", [1]],
        ["O registro não mostra transferências, e os documentos esclarecem os direitos", "The record does not show transfers, and the documents explain the rights", [0]]),
      post: check("O histórico confirma a emissão de um token. Onde conferir os direitos de quem recebeu?", "The history confirms a token was issued. Where should the recipient check their rights?", 1,
        "A rede confirma a emissão, e os documentos explicam os direitos", "The network confirms issuance, and the documents explain the rights",
        ["A rede confirma a emissão e, sozinha, garante todos os direitos", "The network confirms issuance and guarantees every right by itself", [1]],
        ["Os documentos explicam os direitos, e a rede só mostra o preço", "The documents explain the rights, and the network only shows the price", [0]]),
      challenge: check("A empresa emissora encerrou as atividades. O que o histórico da rede pode mostrar sobre uma cota?", "The issuer has shut down. What can the network history show about a share?", 2,
        "Os eventos registrados. Para avaliar a recuperação de valores, confira os documentos e os ativos disponíveis", "Recorded events. To assess recovery, check the documents and available assets",
        ["Os eventos registrados e a garantia de receber todos os valores", "Recorded events and a guarantee that all money will be returned", [1]],
        ["Nenhum evento registrado. A recuperação depende dos documentos e ativos disponíveis", "No recorded events. Recovery depends on documents and available assets", [0]])
    },
    teen: {
      pre: check("O grêmio entregou um comprovante de pagamento da rifa. Para que ele serve?", "The student council gave you a raffle payment receipt. What is it for?", 2,
        "Comprova o pagamento. As regras da rifa dizem quando cabe reembolso", "It proves you paid. The raffle rules say when refunds are available",
        ["Comprova o pagamento e garante reembolso em toda situação", "It proves you paid and guarantees a refund in every situation", [1]],
        ["Só mostra o resultado da rifa. As regras dizem quando cabe reembolso", "It only shows the raffle result. The rules say when refunds are available", [0]]),
      post: check("A escola cancelou um passeio depois de cobrar os ingressos. O que conferir?", "The school cancelled a trip after charging for tickets. What should you check?", 0,
        "O recibo para confirmar o pagamento e as regras para saber sobre a devolução", "The receipt for proof of payment and the rules for refund information",
        ["O recibo para confirmar o pagamento. Ele já garante qualquer devolução", "The receipt for proof of payment. It already guarantees any refund", [1]],
        ["As regras para saber sobre a devolução. O recibo só mostra a data do passeio", "The rules for refund information. The receipt only shows the trip date", [0]]),
      challenge: check("O campeonato foi cancelado e a inscrição ficou registrada em uma planilha. O que a turma pode verificar?", "The tournament was cancelled and your entry was recorded in a spreadsheet. What can your class verify?", 1,
        "A planilha mostra a inscrição. As regras do campeonato dizem se o valor será devolvido", "The spreadsheet shows the entry. The tournament rules say whether the fee will be refunded",
        ["A planilha mostra a inscrição e garante a devolução", "The spreadsheet shows the entry and guarantees a refund", [1]],
        ["A planilha só mostra o placar. O regulamento diz se o valor será devolvido", "The spreadsheet only shows the score. The rules say whether the fee will be refunded", [0]])
    }
  },
  risk: {
    adult: {
      pre: check("Um investimento vale dólares e faz parte de uma carteira diversificada. Quais riscos existem?", "An investment is priced in dollars and belongs to a diversified portfolio. What risks are there?", 1,
        "O câmbio pode mudar, e diversificar ainda permite perdas", "Exchange rates can change, and diversification still allows losses",
        ["O câmbio pode mudar, mas diversificar garante lucro", "Exchange rates can change, but diversification guarantees profit", [1]],
        ["O câmbio não afeta o valor em reais, mas a carteira ainda pode perder", "Exchange rates cannot affect the value in reais, but the portfolio can still lose money", [0]]),
      post: check("Uma carteira tem ações de vários setores e uma parte em dólares. O que pode afetá-la?", "A portfolio holds stocks in several industries and some US dollar assets. What might affect it?", 2,
        "O câmbio e eventos que afetem vários setores ao mesmo tempo", "Exchange rates and events that affect several industries at once",
        ["O câmbio, já que ter vários setores elimina todas as perdas", "Exchange rates, because holding several industries eliminates all losses", [1]],
        ["Uma crise em vários setores, mas o câmbio nunca muda o valor em reais", "A crisis in several industries, but exchange rates never affect the value in reais", [0]]),
      challenge: check("Dois fundos mantiveram o preço em dólares, mas o dólar caiu. Uma pessoa investiu nos dois. O que pode acontecer em reais?", "Two funds kept the same dollar price, but the dollar weakened. Someone invested in both. What might happen in reais?", 0,
        "Os dois podem perder valor em reais pela mesma queda do dólar", "Both can fall in value in reais because of the same drop in the dollar",
        ["A queda do dólar afeta o valor em reais, mas dividir garante lucro", "A weaker dollar affects the value in reais, but splitting the investment guarantees profit", [1]],
        ["Investir nos dois ainda pode dar perda, mas o câmbio não afeta o valor em reais", "Investing in both can still lead to losses, but exchange rates do not affect the value in reais", [0]])
    },
    teen: {
      pre: check("O grêmio vende dois tipos de lanche e depende de público na feira. O que pode acontecer se chover?", "The student council sells two snacks and depends on fair attendance. What might happen if it rains?", 0,
        "A chuva pode reduzir o público, e os dois lanches ainda podem encalhar", "Rain can reduce attendance, and both snacks can still go unsold",
        ["A chuva pode reduzir o público, mas dois lanches garantem lucro", "Rain can reduce attendance, but selling two snacks guarantees profit", [1]],
        ["Os dois lanches podem encalhar, mas a chuva nunca afeta o público", "Both snacks can go unsold, but rain never affects attendance", [0]]),
      post: check("A turma tem dois jogos pagos na feira e precisa comprar um prêmio em dólar. O que pode mudar o resultado?", "Your class has two paid games at the fair and must buy a prize priced in dollars. What could change the outcome?", 1,
        "O dólar pode encarecer o prêmio, e um cancelamento pode afetar os dois jogos", "The dollar can make the prize more expensive, and cancellation can affect both games",
        ["O dólar pode encarecer o prêmio, mas ter dois jogos garante lucro", "The dollar can make the prize more expensive, but having two games guarantees profit", [1]],
        ["Os dois jogos podem perder dinheiro, mas o dólar nunca muda o preço em reais", "Both games could lose money, but the dollar never affects the price in reais", [0]]),
      challenge: check("Dois grupos vendem produtos diferentes. Ambos compraram materiais em dólar e a moeda subiu. Como isso pode afetar a turma?", "Two groups sell different products. Both purchased supplies priced in dollars, and the dollar rose. How might that affect the class?", 2,
        "Os dois grupos podem pagar mais em reais, mesmo vendendo produtos diferentes", "Both groups could pay more in reais even though they sell different products",
        ["O dólar sobe, mas vender produtos diferentes garante lucro", "The dollar rises, but selling different products guarantees profit", [1]],
        ["Os dois grupos podem ter prejuízo, mas a alta do dólar não muda o custo em reais", "Both groups could lose money, but the rising dollar cannot change costs in reais", [0]])
    }
  }
};
