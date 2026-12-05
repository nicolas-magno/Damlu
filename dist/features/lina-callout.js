const pageQuestions = {
  home: ["Por onde começo na Damlu?", "Where should I start in Damlu?"],
  pix: ["Como funciona o depósito por Pix?", "How do Pix deposits work?"],
  simulation: ["Como o simulador calcula minhas cotas?", "How does the simulator calculate my shares?"],
  assets: ["Como comparo os ativos disponíveis?", "How can I compare the available assets?"],
  token: ["O que aparece em Minhas cotas?", "What does My shares show?"],
  market: ["Como funciona o mercado secundário?", "How does the secondary market work?"],
  statement: ["Como leio meu extrato?", "How do I read my statement?"],
  advisor: ["O que posso consultar no painel do assessor?", "What can I check on the advisor dashboard?"],
  onboarding: ["O que falta para concluir meu cadastro?", "What do I need to complete my registration?"],
  succession: ["Como funciona o cadastro de beneficiários?", "How do I add beneficiaries?"],
  trust: ["O que posso verificar em Segurança?", "What can I verify under Security?"],
  education: ["Como funciona minha trilha de aprendizado?", "How does my learning path work?"],
  compliance: ["Onde encontro as regras da Damlu?", "Where can I find Damlu's rules?"],
  sandbox: ["Que cenários posso testar aqui?", "Which scenarios can I try here?"]
};

export const linaPageQuestion = (page, T) => T(...(pageQuestions[page] ?? ["Como funciona esta tela?", "How does this screen work?"]));
