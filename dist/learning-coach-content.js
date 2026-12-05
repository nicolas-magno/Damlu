// Shared by the lesson UI, voice mission and server assessment. Criteria are never supplied by the learner.
export const coachTopics = {
  cota: {
    title: ["Participação e resultado", "Ownership and returns"],
    question: ["Ana tem 2 de 100 cotas. Explique o que ela possui e por que isso não garante lucro.", "Ana holds 2 of 100 shares. Explain what she owns and why this does not guarantee a profit."],
    criteria: [["Reconhece uma participação de 2%, sem confundir com rendimento.", "Recognizes a 2% ownership stake, distinct from returns."], ["Explica que o valor pode cair e não há lucro garantido.", "Explains that value can fall and profit is not guaranteed."]],
    example: ["Ana possui 2% das cotas. Isso representa participação, e não 2% de lucro: se o fundo perder valor, as cotas também podem cair.", "Ana holds 2% of the shares. This is ownership, not a 2% profit: if the fund loses value, the shares can fall too."]
  },
  risk: {
    title: ["Ativo e câmbio", "Asset and FX"],
    question: ["Um ativo sobe em dólares, mas sua posição cai em reais. Como isso pode acontecer? Diversificar elimina esse risco?", "An asset rises in dollars, but your position falls in reais. How can this happen? Does diversification eliminate that risk?"],
    criteria: [["Distingue resultado do ativo e variação do câmbio.", "Distinguishes asset returns from FX movements."], ["Explica que diversificação reduz concentração, mas não elimina perdas.", "Explains that diversification reduces concentration but cannot eliminate losses."]],
    example: ["Se o dólar cair o suficiente, a perda cambial pode superar o ganho do ativo ao converter para reais. Diversificar distribui riscos, mas não garante um resultado positivo.", "A large enough fall in the dollar can outweigh the asset gain when converted to reais. Diversification spreads risk but does not guarantee a positive result."]
  },
  budget: {
    title: ["Entradas e saldo", "Income and balance"],
    question: ["A turma recebeu R$ 100 e gastou R$ 70. Explique quanto sobrou e por que receber R$ 100 não significa lucrar R$ 100.", "The class received $100 and spent $70. Explain what is left and why receiving $100 does not mean earning $100 in profit."],
    criteria: [["Distingue entradas de despesas.", "Distinguishes income from expenses."], ["Calcula e explica saldo de 30 após subtrair 70 de 100.", "Calculates and explains a balance of 30 after subtracting 70 from 100."]],
    example: ["Entraram R$ 100, mas R$ 70 foram usados nos gastos. O saldo é R$ 30; o total recebido não desconta as despesas.", "$100 came in, but $70 went toward expenses. The balance is $30; total income does not deduct expenses."]
  },
  token: {
    title: ["Registro e direitos", "Records and rights"],
    question: ["Uma cota virou token. Isso permite vendê-la para qualquer pessoa e substitui os documentos? Explique.", "A share became a token. Can it now be sold to anyone, and does it replace the documents? Explain."],
    criteria: [["Explica que o token representa um direito ou registro digital.", "Explains that a token represents a right or digital record."], ["Mantém documentos, elegibilidade e restrições de transferência.", "Recognizes documents, eligibility and transfer restrictions still apply."]],
    example: ["O token representa a cota digitalmente. As regras do produto continuam nos documentos e podem restringir quem recebe a transferência.", "The token digitally represents the share. Product rules remain in the documents and may restrict who can receive a transfer."]
  },
  wallet: {
    title: ["Chaves e segurança", "Keys and safety"],
    question: ["Um contato pede sua chave privada para liberar um prêmio. O que essa chave permite e como você agiria?", "A contact asks for your private key to release a prize. What does this key allow, and what would you do?"],
    criteria: [["Explica que a chave permite assinar ações em nome do titular.", "Explains that the key authorizes actions on the holder's behalf."], ["Não compartilha a chave e verifica o canal oficial.", "Does not share the key and checks the official channel."]],
    example: ["Quem tem a chave pode assinar ações em meu nome. Não envio a chave, fecho o contato e verifico a situação pelo canal oficial.", "Whoever has the key can sign actions on my behalf. I do not send it, close the contact and check through the official channel."]
  },
  record: {
    title: ["Evidência e limites", "Evidence and limits"],
    question: ["Uma transferência aparece na rede. Isso prova que o investimento é bom ou que o dinheiro será recuperado? O que mais consultar?", "A transfer appears on the network. Does that prove the investment is good or the money will be recovered? What else should you check?"],
    criteria: [["Limita o registro à evidência do evento de transferência.", "Limits the record to evidence of the transfer event."], ["Consulta documentos e contexto; não presume qualidade ou recuperação garantida.", "Checks documents and context without assuming quality or guaranteed recovery."]],
    example: ["O registro mostra que houve um evento, mas não avalia o ativo nem garante recuperação. Preciso conferir o extrato, os documentos e as regras aplicáveis.", "The record shows an event, but does not assess the asset or guarantee recovery. I must check the statement, documents and applicable rules."]
  }
};

export const coachText = (pair, locale) => pair[locale === "en" ? 1 : 0];

const alternateTopics = {
  cota: {
    question: ["Bruno tem 3 de 20 cotas. Explique sua participação e se isso promete receber 15% de lucro.", "Bruno holds 3 of 20 shares. Explain his ownership and whether this promises a 15% profit."],
    criteria: [["Reconhece participação de 15%, distinta do rendimento.", "Recognizes a 15% ownership stake, distinct from returns."], coachTopics.cota.criteria[1]],
    example: ["Bruno possui 15% das cotas, mas isso não promete lucro de 15%. O valor pode cair e o resultado depende do fundo e de suas regras.", "Bruno owns 15% of the shares, but this does not promise a 15% profit. Value can fall and results depend on the fund and its rules."]
  },
  budget: {
    question: ["A feira recebeu R$ 150 e teve R$ 175 de despesas. Explique o saldo e por que ter entradas não basta para evitar prejuízo.", "The fair received $150 and had $175 in expenses. Explain the balance and why having income does not prevent a loss."],
    criteria: [coachTopics.budget.criteria[0], ["Calcula e explica saldo negativo de 25: 150 menos 175.", "Calculates and explains a negative balance of 25: 150 minus 175."]],
    example: ["Entraram R$ 150, mas saíram R$ 175. O saldo é negativo em R$ 25; ter entradas não significa ter lucro.", "$150 came in, but $175 went out. The balance is negative $25; having income does not mean making a profit."]
  },
  risk: { question: ["O ativo perdeu valor em dólares, mas a posição subiu em reais. O que pode explicar isso? Dividir em vários ativos garante evitar perdas?", "The asset lost value in dollars, but the position rose in reais. What could explain this? Does splitting across assets guarantee no losses?"],
    example: ["Uma valorização do dólar pode superar a perda do ativo quando converto para reais. Diversificar reduz concentração, mas ativos diferentes ainda podem cair juntos.", "A stronger dollar can outweigh the asset loss when converting to reais. Diversification reduces concentration, but different assets can still fall together."] },
  token: { question: ["Um ingresso digital tem um código de identificação. Esse código, sozinho, deixa qualquer pessoa entrar em qualquer evento? Relacione o exemplo à cota tokenizada.", "A digital ticket has an identification code. Does that code alone let anyone enter any event? Relate this to a tokenized share."] },
  wallet: { question: ["Um amigo quer sua chave privada para assinar uma transferência por você. O que ele poderia fazer com ela e como você protegeria o acesso?", "A friend wants your private key to sign a transfer for you. What could they do with it, and how would you protect access?"] },
  record: { question: ["O registro da cota continua na rede depois que a empresa emissora fecha. Isso garante receber o dinheiro de volta? Quais fontes ajudam a entender seus direitos?", "The share record remains on-chain after the issuer closes. Does that guarantee getting the money back? Which sources help explain your rights?"] }
};

export function coachExercise(topic, variant = 0) {
  return variant === 1 ? { ...coachTopics[topic], ...alternateTopics[topic] } : coachTopics[topic];
}
