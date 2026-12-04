export const learningCourses = {
  adult: {
    label: ["Adulto", "Adult"],
    description: ["Aprenda sobre investimentos, riscos e segurança digital.", "Learn about investing, risk and digital security."],
    sections: [
      { title: ["Primeiros passos", "Getting started"], units: [
        { title: ["Cotas e suas escolhas", "Shares and your choices"], lessons: ["cota", "risk"], pose: "cofrinho" },
        { title: ["Do papel ao digital", "From paper to digital"], lessons: ["token"], pose: "explicando" }
      ] },
      { title: ["Decisões com segurança", "Make informed decisions"], units: [
        { title: ["Proteja e confira", "Protect and verify"], lessons: ["wallet", "record"], pose: "prancheta" }
      ] }
    ]
  },
  teen: {
    label: ["Adolescente", "Teen"],
    description: ["Aprenda com o dinheiro da feira, os projetos da turma e os jogos do dia a dia.", "Learn through a school fair, class projects and everyday games."],
    sections: [
      { title: ["Dinheiro na prática", "Money in practice"], units: [
        { title: ["A feira da turma", "The class fair"], lessons: ["budget", "risk"], pose: "cofrinho" },
        { title: ["Projetos em grupo", "Team projects"], lessons: ["cota"], pose: "comparando" }
      ] },
      { title: ["Um mundo digital", "A digital world"], units: [
        { title: ["Inscrições e comprovantes", "Entries and receipts"], lessons: ["token", "record"], pose: "explicando" },
        { title: ["Proteja seu acesso", "Protect your access"], lessons: ["wallet"], pose: "prancheta" }
      ] }
    ]
  }
};

export const courseAudiences = Object.keys(learningCourses);

const byLevel = {
  beginner: {
    adult: [
      { title: ["Entenda o básico", "Understand the basics"], units: [
        { title: ["Sua primeira cota", "Your first share"], lessons: ["cota"], pose: "cofrinho" },
        { title: ["Por que o valor muda", "Why value changes"], lessons: ["risk"], pose: "comparando" }
      ] },
      { title: ["Comece no digital", "Get started with digital assets"], units: [
        { title: ["Do código ao comprovante", "From code to confirmation"], lessons: ["token", "wallet", "record"], pose: "explicando" }
      ] }
    ],
    teen: [
      { title: ["Seu primeiro orçamento", "Your first budget"], units: [
        { title: ["A feira da turma", "The class fair"], lessons: ["budget"], pose: "cofrinho" },
        { title: ["Imprevistos e projetos em grupo", "Surprises and group projects"], lessons: ["risk", "cota"], pose: "comparando" }
      ] },
      ...learningCourses.teen.sections.slice(1)
    ]
  },
  advanced: {
    adult: [
      { title: ["Risco e valor da carteira", "Portfolio risk and value"], units: [
        { title: ["Calcule perdas e exposição", "Calculate losses and exposure"], lessons: ["risk", "cota"], pose: "comparando" }
      ] },
      { title: ["Evidências e controles", "Evidence and controls"], units: [
        { title: ["Avalie direitos, registros e lastro", "Assess rights, records and backing"], lessons: ["token", "record"], pose: "prancheta" },
        { title: ["Audite permissões da carteira", "Audit wallet permissions"], lessons: ["wallet"], pose: "explicando" }
      ] }
    ],
    teen: [
      { title: ["Decisões e orçamento em equipe", "Team budgeting and decisions"], units: [
        { title: ["Gerencie o risco da feira", "Manage fair risks"], lessons: ["risk", "budget", "cota"], pose: "comparando" }
      ] },
      { title: ["Evidências e permissões digitais", "Digital evidence and permissions"], units: [
        { title: ["Verifique pagamentos, regras e acessos", "Verify payments, rules and access"], lessons: ["record", "token", "wallet"], pose: "prancheta" }
      ] }
    ]
  }
};

export function courseSections(audience, level) {
  return byLevel[level]?.[audience] ?? learningCourses[audience].sections;
}

export function courseLessons(audience, level) {
  return courseSections(audience, level).flatMap(section => section.units.flatMap(unit => unit.lessons));
}
