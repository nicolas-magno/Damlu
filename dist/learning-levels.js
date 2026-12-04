import { check } from "./learning-assessments.js";

export const levelNames = {
  beginner: ["Iniciante", "Beginner"],
  intermediate: ["Intermediário", "Intermediate"],
  advanced: ["Avançado", "Advanced"]
};

function item(pt, en, correct, ...options) {
  options.push(["Ainda não sei", "I don't know yet"]);
  return { pt, en, correct, options: { pt: options.map(([pt]) => pt), en: options.map(([, en]) => en) } };
}

export const placementQuestions = {
  adult: [
    item("O que você tem ao comprar uma cota de um fundo?", "What do you own when you buy a fund share?", 1,
      ["Um empréstimo ao fundo", "A loan to the fund"], ["Uma parte do fundo", "A portion of the fund"], ["Um rendimento fixo", "A fixed return"]),
    item("Você tem R$ 100 e perde 10%. De quanto precisa partir para calcular o dinheiro que restou?", "You have R$100 and lose 10%. Which amount do you start from to calculate what's left?", 0,
      ["R$ 100", "R$100"], ["R$ 10", "R$10"], ["R$ 110", "R$110"]),
    item("Uma cota tem um token, mas o regulamento proíbe a transferência por 30 dias. Qual dos dois define se ela pode ser transferida?", "A share has a token, but its rules prohibit transfers for 30 days. What determines whether it can be transferred?", 2,
      ["O preço do token", "The token price"], ["O registro do token na carteira", "The wallet's token record"], ["O regulamento do produto", "The product rules"]),
    item("Você quer receber um token. Qual informação pode passar à pessoa que vai enviá-lo?", "You want to receive a token. What information can you give the sender?", 1,
      ["A frase de recuperação", "The recovery phrase"], ["O endereço público", "The public address"], ["A chave privada", "The private key"]),
    item("Um ativo de US$ 100 subiu para US$ 105. O dólar caiu de R$ 5,00 para R$ 4,50. O que aconteceu com o valor em reais?", "An asset rose from US$100 to US$105. The dollar fell from R$5.00 to R$4.50. What happened to its value in reais?", 0,
      ["Caiu de R$ 500 para R$ 472,50", "It fell from R$500 to R$472.50"], ["Subiu de R$ 500 para R$ 525", "It rose from R$500 to R$525"], ["Ficou em R$ 500", "It stayed at R$500"])
  ],
  teen: [
    item("Sua turma vende bolo na feira. Qual é uma entrada de dinheiro?", "Your class sells cake at a fair. Which brings money in?", 0,
      ["Receber pela venda", "Getting paid for a sale"], ["Pagar pelos ingredientes", "Paying for ingredients"], ["Comprar a embalagem", "Buying packaging"]),
    item("A turma recebeu R$ 85 e gastou R$ 60. Quanto sobrou?", "The class received $85 and spent $60. How much is left?", 2,
      ["R$ 145", "$145"], ["R$ 60", "$60"], ["R$ 25", "$25"]),
    item("O QR code identifica sua inscrição, mas o campeonato mudou as regras. Onde você confere se ainda pode participar?", "A QR code identifies your entry, but the tournament changed its rules. Where do you check whether you can still play?", 1,
      ["Na imagem do QR code", "In the QR code image"], ["Nas regras atualizadas", "In the updated rules"], ["No placar da última partida", "In the last match score"]),
    item("Para enviar um item de jogo, um desconhecido pede sua chave privada. O que você faz?", "A stranger asks for your private key to send a game item. What do you do?", 2,
      ["Envio metade da chave", "Send half of the key"], ["Envio por mensagem direta", "Send it by direct message"], ["Guardo a chave e confiro o canal oficial", "Keep the key private and check the official channel"]),
    item("Sua turma tem 6 de 24 partes de um projeto. A receita foi R$ 120 e o gasto foi R$ 144. As perdas seguem a proporção das partes. Quanto cabe à turma?", "Your class holds 6 of 24 shares in a project. Revenue was $120 and expenses were $144. Losses are split by ownership. What is your class's share of the loss?", 0,
      ["R$ 6 de perda", "$6 of the loss"], ["R$ 24 de perda", "$24 of the loss"], ["R$ 30 de lucro", "$30 of profit"])
  ]
};

export function placementResult(audience, answers) {
  const questions = placementQuestions[audience];
  if (answers.length !== questions.length) return null;
  const correct = answers.filter((choice, index) => choice === questions[index].correct).length;
  return { correct, total: questions.length, level: correct === questions.length ? "advanced" : correct >= 3 ? "intermediate" : "beginner" };
}

export const beginnerChecks = {
  adult: {
    cota: check("Um fundo foi dividido em várias partes. O que é uma cota?", "A fund was split into several parts. What is a share?", 0,
      "Uma dessas partes, que pode valer mais ou menos com o tempo", "One of those parts, which can go up or down in value",
      ["Uma dessas partes, que sempre dá lucro", "One of those parts, which always makes a profit", [1]], ["A taxa que o fundo cobra", "A fee charged by the fund", [0, 1]]),
    risk: check("O preço de algo em dólar mudou em reais. O que pode explicar isso?", "Something priced in dollars changed in value in reais. What could explain it?", 1,
      "O dólar mudou de preço, e o valor em reais pode cair", "The dollar changed in value, and the value in reais can fall",
      ["O dólar mudou de preço, mas o valor em reais só pode subir", "The dollar changed in value, but the value in reais can only rise", [1]], ["O dólar tem sempre o mesmo preço", "The dollar always stays at the same price", [0, 1]]),
    token: check("Uma cota tem um código digital chamado token. O que o código representa?", "A share has a digital code called a token. What does the code represent?", 0,
      "A cota. Seus direitos estão nos documentos", "The share. Its rights are set out in the documents",
      ["A cota. O código define sozinho os direitos", "The share. The code sets the rights all by itself", [1]], ["A senha do aplicativo", "The app password", [0, 1]]),
    wallet: check("Qual é o cuidado com a chave privada de uma carteira?", "How should you handle a wallet's private key?", 1,
      "Guardá-la, pois ela permite autorizar ações", "Keep it private because it can authorize actions",
      ["Guardá-la, pois ela serve apenas para ver o saldo", "Keep it private because it only shows the balance", [0]], ["Compartilhá-la com quem quer enviar um token", "Share it with someone who wants to send a token", [1]]),
    record: check("Uma transferência apareceu no histórico. O que ele mostra?", "A transfer appeared in the history. What does it show?", 0,
      "Que a transferência foi registrada. Para saber os direitos, consulte os documentos", "That the transfer was recorded. Check the documents for the rights",
      ["Que a transferência foi registrada e que o investimento vai lucrar", "That the transfer was recorded and the investment will make money", [1]], ["Quanto a cota valerá amanhã", "How much the share will be worth tomorrow", [0, 1]])
  },
  teen: {
    budget: check("A turma vendeu R$ 20 e gastou R$ 10. Como fica o caixa da feira?", "The class made $20 in sales and spent $10. Where does the fair budget stand?", 1,
      "Entraram R$ 20, saíram R$ 10 e sobraram R$ 10", "$20 came in, $10 went out and $10 is left",
      ["Entraram R$ 20, saíram R$ 10 e sobraram R$ 30", "$20 came in, $10 went out and $30 is left", [1]], ["Entraram R$ 10, saíram R$ 20 e sobraram R$ 30", "$10 came in, $20 went out and $30 is left", [0, 1]]),
    risk: check("A feira vende suco e bolo. Se chover, o que pode acontecer?", "The fair sells juice and cake. What could happen if it rains?", 0,
      "Pode ir pouca gente, e os dois podem sobrar", "Fewer people may come, and both may go unsold",
      ["Pode ir pouca gente, mas dois produtos garantem lucro", "Fewer people may come, but selling two products guarantees profit", [1]], ["A chuva nunca muda as vendas", "Rain never changes sales", [0, 1]]),
    cota: check("Seu grupo tem 1 de 4 partes da banca. O que é seu?", "Your group has 1 of 4 shares in the stand. What belongs to you?", 1,
      "Uma parte da banca, cujo resultado pode variar", "One share in the stand, whose result can vary",
      ["Uma parte com lucro certo", "One share with guaranteed profit", [1]], ["A banca inteira", "The whole stand", [0, 1]]),
    token: check("Seu QR code está ligado ao campeonato. O que ele identifica?", "Your QR code is linked to the tournament. What does it identify?", 0,
      "Sua inscrição. As regras dizem quem pode usar", "Your entry. The rules say who can use it",
      ["Sua inscrição e o direito de entregar a vaga a qualquer pessoa", "Your entry and the right to give your spot to anyone", [1]], ["O número de gols da partida", "The number of goals in the match", [0, 1]]),
    record: check("Você pagou por um ingresso da escola. Para que serve o comprovante?", "You paid for a school ticket. What is the receipt for?", 1,
      "Para mostrar que houve pagamento. O reembolso depende das regras", "To show you paid. A refund depends on the rules",
      ["Para mostrar que houve pagamento e garantir reembolso em qualquer caso", "To show you paid and guarantee a refund every time", [1]], ["Para mostrar quantas pessoas foram ao evento", "To show how many people attended", [0, 1]]),
    wallet: check("Alguém na turma pede sua chave da carteira. O que você faz?", "Someone in your class asks for your wallet key. What do you do?", 0,
      "Guardo comigo, pois alguém pode agir com ela em meu nome", "Keep it private because someone can use it to act as me",
      ["Guardo comigo, pois ela só mostra a foto do perfil", "Keep it private because it only displays my profile photo", [0]], ["Envio a chave pelo grupo", "Send the key to the group", [1]])
  }
};

export const advancedChecks = {
  adult: {
    risk: check("Você trocou R$ 500 por US$ 100. O ativo valorizou 10%, mas o dólar caiu de R$ 5,00 para R$ 4,50. Qual foi o resultado em reais?", "You exchanged R$500 for US$100. The asset rose 10%, but the dollar fell from R$5.00 to R$4.50. What happened in reais?", 1,
      "O saldo ficou em R$ 495, com perda de R$ 5", "The balance was R$495, a R$5 loss",
      ["O saldo ficou em R$ 550, com ganho de R$ 50", "The balance was R$550, a R$50 gain", [0]], ["O saldo ficou em R$ 500, porque as duas variações de 10% se anulam", "The balance was R$500 because the two 10% changes cancel out", [0, 1]]),
    cota: check("Você tem 10 de 200 cotas. O fundo passa a valer R$ 18.000 e o número de cotas continua igual. Qual o valor da sua participação?", "You own 10 of 200 shares. The fund's value drops to R$18,000 and the number of shares stays the same. What is your holding worth?", 2,
      "R$ 900, pois 10 de 200 cotas são 5% do fundo", "R$900, because 10 out of 200 shares is 5% of the fund",
      ["R$ 1.800, pois 10 cotas são 10% do fundo", "R$1,800, because 10 shares is 10% of the fund", [0]], ["R$ 1.000, pois a participação sempre mantém o valor inicial", "R$1,000, because holdings always retain their initial value", [1]]),
    token: check("Um contrato digital aceitou a transferência, mas os documentos ainda exigem aprovação do destinatário. O que o registro permite concluir?", "A digital contract accepted a transfer, but the documents still require the recipient's approval. What does the record establish?", 0,
      "O token mudou de endereço. A validade da transferência exige conferir a aprovação e os documentos", "The token changed addresses. Transfer validity requires checking approval and the documents",
      ["O token mudou de endereço e isso substitui a aprovação exigida", "The token changed addresses, which replaces the required approval", [1]], ["A aprovação é exigida, então o registro nunca mostra o endereço do token", "Approval is required, so the record never shows the token address", [0]]),
    wallet: check("Você quer receber um token, mas a tela pede uma assinatura que autoriza enviar todos os tokens. Qual ação combina segurança e verificação?", "You want to receive a token, but the screen asks for a signature authorizing all tokens to be sent. Which action combines safety and verification?", 1,
      "Recusar a assinatura, fornecer apenas o endereço público e guardar a chave privada", "Decline the signature, provide only the public address and keep the private key private",
      ["Assinar, porque foi você quem pediu para receber, e guardar a chave", "Sign because you asked to receive the token, and keep the key private", [0]], ["Recusar a assinatura e enviar a chave privada como alternativa", "Decline the signature and send the private key instead", [1]]),
    record: check("Há uma emissão registrada e um saldo na rede, mas o relatório de custódia não confirma o ativo correspondente. O que dá para afirmar?", "There is an issuance and balance on-chain, but the custody report does not confirm the underlying asset. What can you conclude?", 2,
      "A rede mostra emissão e saldo. A existência do lastro exige conciliação com a custódia", "The network shows issuance and balance. Backing requires reconciliation with the custodian",
      ["A rede mostra emissão e saldo, o que prova que o lastro existe", "The network shows issuance and balance, proving the backing exists", [1]], ["O relatório não confirma o ativo, então a emissão nunca apareceu na rede", "The report does not confirm the asset, so the issuance never appeared on-chain", [0]])
  },
  teen: {
    risk: check("Dois stands de feira vendem coisas diferentes, mas compram materiais em dólar e dependem do mesmo público. O que ainda pode afetar os dois?", "Two fair stands sell different things, but both buy supplies in dollars and depend on the same visitors. What can still affect both?", 0,
      "Uma alta do dólar e uma queda no público", "A rising dollar and a drop in attendance",
      ["Uma alta do dólar, mas o público só afeta um deles", "A rising dollar, but attendance only affects one stand", [1]], ["Uma queda no público, mas o dólar nunca muda o gasto em reais", "A drop in attendance, but the dollar never affects spending in reais", [0]]),
    budget: check("A turma recebeu R$ 132. Gastou R$ 75 em material e precisa guardar R$ 24 para limpar o espaço. Quanto pode gastar agora?", "The class took in $132, spent $75 on supplies, and must keep $24 for cleanup. How much can it spend now?", 2,
      "R$ 33, depois de descontar as duas despesas", "$33 after accounting for both expenses",
      ["R$ 57, descontando só o material", "$57 after subtracting only supplies", [1]], ["R$ 81, somando a reserva ao saldo", "$81 by adding the reserve back to the balance", [0, 1]]),
    cota: check("Sua equipe tem 5 de 20 partes da banca. Depois de pagar os gastos, a banca teve prejuízo de R$ 36. O resultado é dividido na proporção das partes. Quanto cabe à sua equipe?", "Your team has 5 of 20 shares in the stand. After expenses, the stand lost $36. Results are split by shares. How much is your team's portion?", 1,
      "R$ 9 de perda, porque 5 de 20 partes são um quarto", "$9 in losses, because 5 of 20 shares is one quarter",
      ["R$ 18 de perda, porque 5 partes são metade da banca", "$18 in losses, because 5 shares is half the stand", [0]], ["R$ 9 de lucro, porque cada parte dá retorno", "$9 in profit, because every share pays a return", [1]]),
    token: check("Um perfil da equipe aparece como inscrito e tem um QR code, mas a transferência da vaga exige assinatura da organização. O que uma foto do código comprova?", "A team profile appears as registered and has a QR code, but transferring the spot requires organizer approval. What does a photo of the code establish?", 0,
      "Identifica a inscrição original. A foto não comprova a aprovação da troca", "It identifies the original entry. The photo does not establish the transfer was approved",
      ["Identifica a inscrição e comprova a aprovação da troca", "It identifies the entry and establishes the transfer was approved", [1]], ["Comprova apenas o resultado da partida, embora a aprovação seja necessária", "It only establishes the match result, though approval is needed", [0]]),
    record: check("Os pagamentos do passeio estão na planilha. O passeio mudou de data, e a turma quer reembolso. O que cada fonte ajuda a conferir?", "Trip payments are on a spreadsheet. The date changed, and the class wants a refund. What does each source help check?", 1,
      "A planilha mostra os pagamentos. O regulamento diz se a mudança de data permite reembolso", "The spreadsheet shows payments. The rules say whether a date change qualifies for a refund",
      ["A planilha mostra pagamentos e já comprova o direito ao reembolso", "The spreadsheet shows payments and proves the right to a refund", [1]], ["O regulamento define reembolso. A planilha não informa quem pagou", "The rules define refunds. The spreadsheet does not show who paid", [0]]),
    wallet: check("No jogo, alguém oferece um item e pede que você aprove uma tela que libera acesso a todos os seus itens. O que fazer?", "In a game, someone offers an item and asks you to approve a screen giving access to all your items. What should you do?", 2,
      "Não liberar acesso. Conferir o que a permissão autoriza e guardar sua chave", "Decline access. Check what permission would grant and keep your key private",
      ["Liberar o acesso, mas guardar a chave, porque o botão só recebe um item", "Grant access but keep the key, because the button only receives an item", [0]], ["Recusar o botão e mandar a chave para receber o item", "Decline the button but send your key to receive the item", [1]])
  }
};
