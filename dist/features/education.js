import { linaPageQuestion } from "./lina-callout.js";
import { createLinaVoice } from "./lina-voice.js";
import { createLearningLab } from "./learning-lab.js";
import { renderLearningSync } from "./learning-sync-status.js";
import { coachHistory } from "../learning-skills.js";
import { nextJourneyPractice, quizPosition } from "../lesson-journey.js";
import { practiceQuestion } from "../learning-context.js";
import { courseLessons, learningCourses } from "../learning-courses.js";
import { lessonExercises } from "../learning-exercises.js";
import { createLearningTrail, earnedLessonXp, gradeLessonChoice, lessonMetrics, lessonPhase, lessonQuestion, nextCourseLesson, reviewPoints } from "../learning-trail.js";
import { renderAudienceChoice, renderLearningMap, renderLearningProgress, renderPlacement } from "./education-map.js";
import { exerciseVisual, sessionAction, sessionFeedback, sessionFooter } from "./education-session.js";
import { createStudyFlow } from "./learning-study-flow.js";
import { levelNames, placementQuestions } from "../learning-levels.js";
import { splitReviewKey } from "../learning-practice.js";
import { memoryCards } from "../learning-review-content.js";
import { courseStories } from "../learning-stories.js";
import { assistantTurn, localLinaAnswer, linaDefinition, linaNavigationAnswer, linaAreas, linaTourLocale } from "../groq-chat.js";

const learningHints = {
  cota: ["Separe quantas partes a pessoa tem do que pode acontecer com o valor dessas partes. Para calcular a proporção, divida as partes que ela tem pelo total.", "Separate the number of shares a person holds from what can happen to their value. To calculate the proportion, divide their shares by the total."],
  budget: ["Comece pelo dinheiro que entrou. Subtraia cada gasto e o que precisa ficar reservado.", "Start with what came in. Subtract each expense and anything you need to set aside."],
  risk: ["Compare os valores na mesma moeda e confira se um imprevisto afeta mais de uma parte do plano.", "Compare values in the same currency and check whether one setback could affect more than one part of the plan."],
  token: ["Separe o que o código identifica do que o regulamento permite.", "Separate what the code identifies from what the rules allow."],
  wallet: ["Confira o que a ação autoriza. Um endereço para receber e uma chave para agir têm funções diferentes.", "Check what the action authorizes. A receiving address and a key used to authorize actions serve different purposes."],
  record: ["Veja qual fato está no registro e qual conclusão depende de conferir outra fonte.", "Check which fact is in the record and which conclusion calls for another source."]
};

export function createEducationPage({ statementAnswer, app, $, T, image, esc, toast, shell, paintWidget, learningAccount, learningStorage, learningSync }) {
  const trail = createLearningTrail({ account: learningAccount, storage: learningStorage });
  const state = {
    lessonOpen: false,
    quizStarted: false,
    choosingAudience: false,
    progressOpen: false,
    showPlacementResult: false,
    widgetOpen: false,
    chatHistory: [],
    learningHistory: { adult: [], teen: [], welcome: [] },
    chatInput: "",
    chatComposing: false,
    chatLoading: false,
    chatStarted: false,
    feedback: null,
    retryPoint: null,
  };
  const lessons = [
    {
      id: "budget",
      pt: { title: "Planeje o caixa da feira", intro: "Um orçamento é um plano para o dinheiro que vai entrar e sair.", analogy: "Imagine dois potes na banca: um para o que vocês recebem e outro para o que vão pagar.", example: "Se a turma recebe R$ 50 pelas vendas e gasta R$ 35 em ingredientes, sobram R$ 15." },
      en: { title: "Plan the fair's budget", intro: "A budget is a plan for money coming in and going out.", analogy: "Imagine two jars at the stand: one for money you receive and one for money you'll spend.", example: "If your class takes in $50 from sales and spends $35 on ingredients, you have $15 left." }
    },
    { id: "cota", pt: { title: "O que é uma cota?", intro: "Uma cota representa uma fração de participação em um fundo ou estrutura. Os direitos exatos dependem dos documentos do produto.", analogy: "Pense em uma pizza dividida em fatias: a cota é sua fatia, mas o cardápio de regras diz o que cada fatia permite.", example: "Se um fundo emite 100 cotas e você tem 2, possui 2 cotas; isso não garante 2% de lucro." }, en: { title: "What is a share?", intro: "A share represents a portion of a fund or structure. Its exact rights depend on the product documents.", analogy: "Think of a pizza cut into slices: the share is your slice, while the rulebook explains what that slice allows.", example: "If a fund has 100 shares and you hold 2, you own 2 shares; this does not guarantee a profit." } },
    { id: "token", pt: { title: "O que é tokenização?", intro: "Tokenização é representar um direito ou registro com um token digital. O token não substitui os documentos e regras.", analogy: "É como um ingresso digital: o QR code ajuda a registrar e verificar, mas as condições do evento continuam valendo.", example: "Uma cota tokenizada pode ter transferência registrada na rede, mas pode estar sujeita a restrições." }, en: { title: "What is tokenization?", intro: "Tokenization represents a right or record with a digital token. It does not replace the legal documents.", analogy: "Like a digital ticket: the QR code helps verify it, while the event rules still apply.", example: "A tokenized share can have transfers recorded on a network, subject to restrictions." } },
    { id: "wallet", pt: { title: "Para que serve a carteira?", intro: "A carteira ajuda a controlar as chaves usadas para assinar ações sobre tokens. Ela não é o investimento em si.", analogy: "É como uma chave de acesso ao armário: guardar a chave é diferente de saber o valor do que está dentro.", example: "Você pode ver o token na carteira; uma transferência pode exigir elegibilidade e assinatura." }, en: { title: "What is a wallet for?", intro: "A wallet helps control the keys used to sign token actions. It is not the investment itself.", analogy: "Like a locker key: keeping the key safe differs from valuing what is inside.", example: "You may see a token in a wallet; a transfer can still require eligibility and a signature." } },
    { id: "record", pt: { title: "O que o registro mostra?", intro: "O registro mostra eventos como emissão e transferência; ele não prova, sozinho, a qualidade do ativo.", analogy: "Como o rastreio de uma encomenda: indica por onde passou, mas não diz se o conteúdo está em bom estado.", example: "Um evento na rede pode mostrar uma transferência; o extrato e os documentos explicam o contexto." }, en: { title: "What does a record show?", intro: "A record shows events such as issuance and transfers; by itself it does not prove asset quality.", analogy: "Like parcel tracking: it shows where the parcel went, not whether its contents are sound.", example: "A network event may show a transfer; statements and documents add context." } },
    { id: "risk", pt: { title: "Onde está o risco?", intro: "O valor pode cair por mudanças do ativo ou do câmbio. Também há risco de liquidez, contraparte e operação.", analogy: "Uma viagem com várias conexões: não basta olhar o destino; cada etapa pode atrasar ou falhar.", example: "Dividir recursos entre moedas e ativos reduz concentração, mas não elimina perdas." }, en: { title: "Where is the risk?", intro: "Value can fall because of the asset or FX. There are also liquidity, counterparty and operational risks.", analogy: "A trip with connections: each leg can be delayed even if the destination looks good.", example: "Splitting across currencies and assets reduces concentration, but cannot remove losses." } }
  ];
  const schoolLessons = {
    cota: [
      ["Uma cota é uma parte de um investimento coletivo. As regras dizem o que quem tem essa parte pode fazer.", "A share is one part of a pooled investment. The rules describe what each holder can do."],
      ["Imagine a turma juntando dinheiro para uma feira de ciências e anotando em partes quanto cada grupo colocou.", "Imagine your class pooling money for a science fair and recording each group's contribution in portions."],
      ["Se o projeto tiver 20 partes e seu grupo ficar com duas, vocês têm duas partes; o resultado da feira ainda pode dar prejuízo.", "If the project has 20 parts and your group holds two, you have two portions; the fair can still lose money."],
    ],
    token: [
      ["Um token pode ser um registro digital de um direito, como uma cota. As regras desse direito ficam nos documentos.", "A token can be a digital record of a right, such as a share. Documents set out the rules for that right."],
      ["Pense no QR code do campeonato da escola. Ele identifica sua inscrição, e a escola define quem pode jogar.", "Think of a QR code for the school tournament. It identifies your entry, and the school sets the eligibility rules."],
      ["A escola pode registrar a troca de titular no sistema e ainda pedir autorização para aceitar a mudança.", "The school may record a change of participant in its system and still require permission for the change."],
    ],
    wallet: [
      ["Na carteira digital, as chaves permitem assinar ações com tokens. Quem tem sua chave pode agir em seu nome.", "A digital wallet uses keys to sign token actions. Anyone with your key can act in your name."],
      ["Pense na senha da plataforma da escola: alguém com sua senha pode enviar mensagens como se fosse você.", "Think of your school portal password: someone with it can send messages as you."],
      ["Se um link no grupo da turma pedir a chave da carteira para liberar um prêmio, feche o link e confira o canal oficial.", "If a class group link asks for your wallet key to unlock a prize, close it and check the official channel."],
    ],
    record: [
      ["A rede guarda o histórico de emissão e transferências do token. Os documentos explicam os direitos e como cobrar a empresa emissora.", "The network records issuance and transfers. Documents explain your rights and how to make a claim against the issuer."],
      ["O recibo da rifa do grêmio mostra que você pagou. Se o grêmio cancelar a rifa, são as regras que dizem como pedir o dinheiro de volta.", "Your student council raffle receipt shows you paid. If the raffle is cancelled, its rules explain how to request a refund."],
      ["Se a empresa que emitiu a cota fechar, o registro pode continuar na rede. Receber dinheiro depende das regras, dos bens disponíveis e do processo aplicável.", "If the share issuer shuts down, the record can remain on the network. Recovering money depends on the rules, available assets and the applicable process."],
    ],
    risk: [
      ["O valor pode cair, o dólar pode mudar e pode faltar comprador quando você quiser vender.", "The value can fall, the exchange rate can move and there may be no buyer when you want to sell."],
      ["Se o grêmio compra só um tipo de lanche para a feira e ninguém quer esse lanche, todo o dinheiro depende daquela venda.", "If the student council buys just one kind of snack for the fair and no one wants it, all the money depends on that sale."],
      ["Comprar dois tipos de lanche reduz a dependência de um só. Se chover e a feira esvaziar, os dois podem encalhar.", "Buying two kinds of snacks spreads the risk. If rain keeps people away, both can still go unsold."],
    ]
  };
  const institutionalRisk = () => T(
    "Risco institucional: se a empresa emissora deixar de existir, o histórico do token pode continuar disponível na rede. O registro comprova eventos. A possibilidade de exercer seus direitos ou recuperar valores depende dos documentos do produto, dos ativos disponíveis e do processo aplicável.",
    "Issuer risk: if the issuer shuts down, the token history can remain available on the network. The record proves events. Exercising your rights or recovering money depends on the product documents, available assets and the applicable process."
  );
  const schoolTitles = {
    cota: ["Divida um projeto em partes", "Split a project into shares"],
    token: ["Entenda a inscrição digital", "Understand a digital entry"],
    wallet: ["Proteja suas chaves digitais", "Protect your digital keys"],
    record: ["Leia um comprovante", "Read a receipt"],
    risk: ["Prepare-se para imprevistos", "Plan for surprises"]
  };
  const selectedLesson = () => lessons.find(lesson => lesson.id === trail.get().selected);
  const effectiveProfile = () => trail.get().audience ?? "adult";
  const schoolChat = () => app.page === "education" && effectiveProfile() === "teen";
  const currentLevel = () => trail.get().placement?.level ?? "intermediate";
  const activeQuestion = (id, phase, index) => lessonQuestion(id, index, phase, effectiveProfile(), trail.lesson(id).level ?? currentLevel());
  const learningHistoryKey = () => state.choosingAudience ? "welcome" : trail.get().audience ?? "welcome";
  const learningText = (pairs, audience = effectiveProfile(), lang = app.lang) => pairs[audience === "teen" ? 1 : 0][lang === "en" ? 1 : 0];
  const lessonTitle = (id, lang = app.lang) => effectiveProfile() === "teen" && schoolTitles[id]
    ? schoolTitles[id][lang === "en" ? 1 : 0] : lessons.find(lesson => lesson.id === id)[lang].title;
  const study = createStudyFlow({ app, trail, $, T, image, esc, toast, shell, lessonTitle, goToLesson });
  const inLearningSession = () => app.page === "education" && !state.choosingAudience &&
    (lab.active() || state.lessonOpen || ["review-session", "story"].includes(study.view()) ||
      Boolean(trail.get().audience && !trail.get().placement));
  const hasLearningFeedback = () => lab.active() ? lab.hasFeedback() : Boolean(state.feedback || study.hasFeedback());
  const learningContextLabel = () => {
    const { audience, placement } = trail.get();
    if (!audience || state.choosingAudience) return T("Escolha da trilha", "Path selection");
    if (!placement || state.showPlacementResult) return T("Teste de nível", "Placement test");
    if (lab.active()) return lab.label();
    if (state.lessonOpen) return lessonTitle(selectedLesson().id);
    return study.label() ?? (state.progressOpen ? T("Meu progresso", "My progress") : T("Trilha da Lina", "Lina Learning Path"));
  };
  const contentFor = (lesson, lang = app.lang) => {
    const data = lesson[lang];
    if (effectiveProfile() !== "teen" || !schoolLessons[lesson.id]) return data;
    const [intro, analogy, example] = schoolLessons[lesson.id].map(pair => pair[lang === "en" ? 1 : 0]);
    return { ...data, title: lessonTitle(lesson.id, lang), intro, analogy, example };
  };
  const redraw = () => shell();
  let welcomeTimer;
  let showWelcome = false;
  let previousPage;
  let calloutContext = "";
  let calloutDismissed = false;
  function onRoute(page) {
    if (page === previousPage) return;
    voice.setPage(page);
    lab.clear();
    clearTimeout(welcomeTimer);
    showWelcome = previousPage === undefined;
    previousPage = page;
    calloutContext = "";
    calloutDismissed = false;
    if (showWelcome) welcomeTimer = setTimeout(() => {
      showWelcome = false;
      paintWidget();
    }, 8000);
  }

  const voice = createLinaVoice({ T, onUpdate: paintWidget });
  const lab = createLearningLab({ app, trail, $, T, esc, shell, onContinue(id, task) {
    if (!trail.advanceJourney(id, task)) return;
    lab.clear(); showLessonStep();
  } });

  function startVoice() {
    markLearningAssistance();
    const visibleText = app.page === "education" ? learningPageContext() : visiblePageContext();
    return voice.start({ locale: app.lang, profile: effectiveProfile(), concept: state.lessonOpen ? selectedLesson().id : "cota",
      context: { page: app.page, visibleText, structured: window.__linaContext } });
  }

  function visiblePageContext() {
    const screen = document.querySelector?.("#investor-screen");
    if (!screen) return "";
    return [...screen.querySelectorAll("h1, h2, h3, [aria-pressed='true'], select option:checked, [role='status']")]
      .filter(node => !node.closest("[hidden], dialog:not([open]), #lina-widget"))
      .map(node => node.textContent.trim()).filter(Boolean).join(" · ").slice(0, 1800);
  }

  function scrollChat(keepQuestion = false) {
    const log = $("#chat-history");
    if (!log) return;
    const question = keepQuestion ? [...log.querySelectorAll(".chat-bubble--user")].at(-1) : null;
    const bottom = log.scrollHeight - log.clientHeight;
    const questionTop = question ? log.scrollTop + question.getBoundingClientRect().top - log.getBoundingClientRect().top - 8 : bottom;
    log.scrollTop = Math.max(0, Math.min(bottom, questionTop));
  }
  let chatReplyTimer = null;

  function replyForLearning(text, lang) {
    const say = (pt, en) => lang === "en" ? en : pt;
    const { audience, placement, placementCount, lessons: records } = trail.get();
    if (!audience || state.choosingAudience) return say("Escolha Adulto ou Adolescente. Depois vêm cinco perguntas para ajustar a dificuldade da sua trilha.", "Choose Adult or Teen. Five questions then help set the difficulty of your path.");
    if (!placement) {
      const question = placementQuestions[audience][placementCount];
      return say(`A pergunta atual é “${question.pt}” Escolha a alternativa que faz mais sentido. Se o assunto for novo, marque Ainda não sei.`, `The current question is “${question.en}” Choose the answer that makes most sense to you. If the topic is new, choose I don't know yet.`);
    }
    if (state.showPlacementResult) return say("Este é o resultado do teste. Toque em Começar minha trilha para ver as unidades no seu nível.", "This is your placement result. Choose Start my path to see the units for your level.");
    if (state.progressOpen && !state.lessonOpen) {
      const { completed, total } = learningProgress();
      const { recommended } = trail.reviewPlan();
      const summary = say(`Você concluiu ${completed} de ${total} lições nesta trilha. Na tabela, Antes e Depois comparam as duas verificações do conceito. Recuperados mostra os pontos que você acertou na revisão.`, `You've completed ${completed} out of ${total} lessons on this path. Before and After compare the two checks on each concept. Recovered shows the points you got right in review.`);
      if (!recommended) return summary;
      const { id, index } = splitReviewKey(recommended.key);
      const label = say(...lessonExercises[id].points[index].label);
      return summary + say(` No próximo treino, vale retomar “${label}” em Revisar hoje.`, `Next, try reviewing “${label}” in Review today.`);
    }
    const topics = [
      ["wallet", /carteira|chave|wallet|private key/], ["token", /token|qr code/],
      ["record", /registro|blockchain|recibo|record|receipt|refund|reembolso/],
      ["risk", /risco|diversif|câmbio|dólar|risk|currency|exchange rate/],
      ["cota", /cota|fundo|lucro|share|fund|profit/], ["budget", /orçamento|caixa|gasto|budget|spend|sales/]
    ];
    const topic = topics.find(([, pattern]) => pattern.test(text.toLowerCase()))?.[0];
    if (!state.lessonOpen && (!topic || (topic === "budget" && audience === "adult"))) {
      const next = nextCourseLesson(audience, records, placement.level);
      const level = say(...levelNames[placement.level]);
      return next ? say(`Você está na trilha de nível ${level}. A próxima lição é “${lessonTitle(next, lang)}”. Abra a etapa destacada para começar.`, `You're on the ${level} path. Your next lesson is “${lessonTitle(next, lang)}.” Open the highlighted step to start.`)
        : say("Você concluiu as lições. Em Meu progresso, você pode acompanhar os resultados e reabrir uma lição para revisar.", "You've completed the lessons. In My progress, you can check your results and reopen a lesson to review.");
    }
    const lesson = selectedLesson();
    if (state.lessonOpen && currentStep(trail.lesson(lesson.id)).phase === "intro" && (!topic || topic === lesson.id)) {
      const content = contentFor(lesson, lang);
      return [content.intro, content.example].join(" ");
    }
    const id = topic && (topic !== "budget" || audience === "teen") ? topic : lesson.id;
    const record = trail.lesson(id);
    const points = lessonExercises[id].points;
    if (!state.lessonOpen || id !== lesson.id) return points.map(point => learningText(point.explanations, audience, lang)).join(" ");
    const step = currentStep(record);
    if (state.feedback) {
      const question = activeQuestion(id, step.phase, step.index);
      const explanation = (step.indices ?? [step.index]).filter(index => index in points).map(index => learningText(points[index].explanations, audience, lang)).join(" ");
      const selected = !step.correct ? say(`Você marcou “${question.options.pt[step.choice]}”. `, `You chose “${question.options.en[step.choice]}.” `) : "";
      return selected + say(`A alternativa correta é “${question.options.pt[question.correct]}”.`, `The correct answer is “${question.options.en[question.correct]}.”`) + (explanation ? ` ${explanation}` : "");
    }
    if (["pre", "post", "practice", "review", "challenge"].includes(step.phase)) {
      const focus = step.index ?? record.post?.missing[0] ?? record.pre?.missing[0];
      const labels = (focus === undefined ? points : [points[focus]]).map(point => say(...point.label));
      return say(`Nesta pergunta de “${lessonTitle(id, lang)}”, pense em ${labels.join(" e ").toLocaleLowerCase("pt")}.`, `In this question from “${lessonTitle(id, lang)},” think about ${labels.join(" and ").toLocaleLowerCase("en")}.`) + " " + say(...learningHints[id]);
    }
    const explanation = points.map(point => learningText(point.explanations, audience, lang)).join(" ");
    if (step.phase === "learn") return say("Você está na explicação. Quando terminar de ler, escolha Praticar agora. ", "You're on the explanation step. When you're ready, choose Practice now. ") + explanation;
    if (topic) return explanation;
    const metrics = lessonMetrics(record);
    return say(`Você está no resumo da lição. Acertou ${metrics.firstCorrect} de ${metrics.firstTotal} exercícios de primeira e recuperou ${metrics.recovered} pontos na revisão. Escolha Continuar na trilha para retomar o mapa.`, `You're on the lesson summary. You got ${metrics.firstCorrect} out of ${metrics.firstTotal} exercises right on the first try and recovered ${metrics.recovered} points in review. Choose Continue on the path to return to the map.`);
  }

  function initChat() {
    if (state.chatStarted) return;
    state.chatStarted = true;
    state.chatHistory = [{ role: "assistant", lang: app.lang, content: T("Oi, eu sou a Lina. Posso ajudar com qualquer parte da Damlu. O que você quer saber?", "Hi, I'm Lina. I can help with any part of Damlu. What would you like to know?") }];
  }

  function learningPageContext(lang = app.lang) {
    if (lab.active()) return (lab.context(lang) + "\n" + coachHistory(trail.get(), lang)).slice(0, 1800);
    let text = learningContextLabel();
    const progress = learningProgress();
    if (progress) text += lang === "en" ? `\nCompleted lessons: ${progress.completed} of ${progress.total}.`
      : `\nVocê concluiu ${progress.completed} de ${progress.total} lições.`;
    if (state.lessonOpen) {
      const lesson = selectedLesson();
      const { phase, index } = currentStep(trail.lesson(lesson.id));
      const content = contentFor(lesson, lang);
      text += "\n" + content.intro + " " + content.example;
      if (["pre", "post", "practice", "review", "challenge"].includes(phase)) {
        const question = activeQuestion(lesson.id, phase, index);
        text += "\n" + question[lang] + "\n" + question.options[lang].map((option, i) => `${i + 1}. ${option}`).join("\n");
        if (state.feedback) text += "\n" + replyForLearning(learningQuestion(), lang);
      }
    } else {
      const help = study.help(lang);
      if (help) text += "\n" + help.text;
    }
    return (text + "\n" + coachHistory(trail.get(), lang)).slice(0, 1800);
  }

  function activityContext() {
    if (lab.active()) return lab.contextData();
    if (!state.lessonOpen) return undefined;
    const topic = selectedLesson().id, record = trail.lesson(topic), step = currentStep(record);
    if (!["pre", "post", "practice", "review", "challenge"].includes(step.phase)) return undefined;
    const field = $('.trail-question input[name="trail-choice"]:checked');
    return { kind: "quiz", topic, audience: effectiveProfile(), level: record.level ?? currentLevel(),
      phase: step.phase, ...(step.index === undefined ? {} : { index: step.index }),
      choice: state.feedback ? step.choice : field ? Number(field.value) : null, submitted: Boolean(state.feedback) };
  }

  function markLearningAssistance() {
    if (app.page !== "education" || !state.lessonOpen || state.feedback) return;
    const lesson = selectedLesson(), step = currentStep(trail.lesson(lesson.id));
    if (step.phase === "practice") trail.markPracticeHelp(lesson.id, step.index);
  }

  async function sendChatMessage(text, selectedArea, selectedLocale, learningHelp = false, explicitTour = false) {
    text = String(text || "").trim().slice(0, 500);
    if (!text || state.chatLoading) return;
    clearChatReply();
    state.chatInput = "";
    state.chatComposing = false;
    const input = $("#chat-input");
    if (input) {
      input.value = "";
      if (state.widgetOpen && document.activeElement?.matches('[data-action="send-chat"]')) input.focus();
    }
    const screen = app.page;
    const inLearning = screen === "education";
    const activity = inLearning ? activityContext() : undefined;
    const activityKey = activity ? JSON.stringify({ kind: activity.kind, topic: activity.topic, phase: activity.phase,
      index: activity.index, variant: activity.variant, values: activity.values }) : undefined;
    if (inLearning) markLearningAssistance();
    if (inLearning && lab.active()) lab.markHelp();
    const key = learningHistoryKey();
    const append = message => {
      if (inLearning) state.learningHistory[key] = [...state.learningHistory[key], { ...message, activityKey }].slice(-40);
      else state.chatHistory = [...state.chatHistory, message].slice(-40);
    };
    const lang = selectedLocale || linaTourLocale(text)
      || (/\b(how|what|why|please|explain|thanks)\b/i.test(text) ? "en" : app.lang);
    const noteConcept = inLearning ? (lab.active() ? lab.contextData().topic : state.lessonOpen ? selectedLesson().id : linaDefinition(text, lang)?.concept) : undefined;
    const previousHistory = (inLearning ? state.learningHistory[key].filter(message => !activityKey || message.activityKey === activityKey) : state.chatHistory).slice(-7);
    append({ role: "user", content: text });
    // Study views without a question keep their local guidance.
    if (inLearning && learningHelp && !activityContext()) {
      const guidance = state.feedback ? { text: replyForLearning(text, lang), id: selectedLesson().id }
        : study.help(lang) ?? { text: replyForLearning(text, lang), id: state.lessonOpen ? selectedLesson().id : null };
      append({ role: "assistant", content: guidance.text, lang, tip: guidance.id });
      redraw(); scrollChat(true); return;
    }
    const tour = explicitTour || Boolean(linaTourLocale(text));
    const statementTopic = /extrato|statement|central fiscal|tax center|imposto retido|withholding|quanto.*(?:rendeu|rendi|taxa|paguei)/i.test(text)
      || screen === "statement" && /quanto|saldo|rendeu|rendi|paguei|aporte|resgat|patrim[oô]nio|fees|balance/i.test(text);
    const statementReply = statementTopic ? statementAnswer?.(text, lang) : null;
    const history = [...previousHistory, { role: "user", content: text }];
    state.chatLoading = true;
    redraw(); scrollChat();
    const startedAt = performance.now();
    let turn;
    try {
      if (selectedArea || explicitTour) turn = { reply: selectedArea ? selectedArea[lang === "en" ? 4 : 3] : localLinaAnswer(text, screen, lang, history) };
      else if (statementReply) turn = { reply: statementReply };
      else turn = await assistantTurn({ screen, question: text, locale: lang,
        history: history.map(({ role, content }) => ({ role, content: String(content).slice(0, 500) })),
        context: { screen, data: window.__linaContext?.screen === screen ? window.__linaContext.data : {} },
        visibleText: inLearning ? learningPageContext(lang) : visiblePageContext(),
        ...(activity ? { practice: activity } : {}),
        concept: inLearning && state.lessonOpen ? selectedLesson().id : "cota", audience: effectiveProfile(),
        ...(screen === "statement" ? window.__damluStatementFixture : {}) }, { withSource: true });
    } catch {
      const lessonQuestion = inLearning && /(?:esta|essa|minha).*(?:etapa|pergunta|resposta)|(?:me d[eê]|quero) uma dica/i.test(text);
      turn = { reply: inLearning && activityContext() ? T("Não consegui analisar esta atividade agora. Sua resposta foi mantida; tente me perguntar novamente.", "I could not analyze this activity right now. Your answer was kept; please ask me again.")
        : lessonQuestion ? replyForLearning(text, lang) : localLinaAnswer(text, screen, lang, history), source: "local" };
    } finally {
      await new Promise(resolve => setTimeout(resolve, Math.max(0, 550 - (performance.now() - startedAt))));
      state.chatLoading = false;
    }
    append({ role: "assistant", content: turn.reply, lang, policy: turn.policy,
      tour, page: selectedArea?.[0] || linaNavigationAnswer(text, lang)?.page || linaDefinition(text, lang)?.page,
      tip: noteConcept });
    if (state.widgetOpen) chatReplyTimer = setTimeout(() => { clearChatReply(); paintWidget(); },
      Math.min(2600, 1050 + turn.reply.length * 10));
    redraw(); scrollChat(true);
  }

  function render() {
    return `<div id="learning-sync-status" class="learn-map">${renderLearningSync(learningSync, T, esc)}</div>` + renderEducation();
  }

  function renderEducation() {
    const courseState = trail.get();
    if (!courseState.audience || state.choosingAudience) return renderAudienceChoice({ T, image, chosen: Boolean(courseState.audience) });
    if (!courseState.placement || state.showPlacementResult) return renderPlacement({ T, lang: app.lang, image, courseState, result: state.showPlacementResult });
    if (state.lessonOpen) return study.focusBar() + renderLesson();
    const activity = study.view();
    if (activity && activity !== "notebook") return study.focusBar() + study.render();
    const screen = { T, image, courseState, lessonTitle, lessonRecord: trail.lesson, plan: trail.reviewPlan() };
    const tab = activity ?? (state.progressOpen ? "progress" : "map");
    const toolbar = `<div class="learn-map learn-path-toolbar">
      <div><span>${T("Trilha atual", "Current path")}</span><strong>${courseState.audience === "teen" ? T("Adolescente", "Teen") : T("Adulto", "Adult")}</strong></div>
      <div class="learn-path-options"><button type="button" class="btn outline" data-action="change-learning-audience">${T("Trocar trilha", "Change path")}</button>
      <button type="button" class="btn outline" data-action="open-learning-focus">${T("Modo foco", "Focus mode")}</button></div>
    </div>`;
    const tabs = `<nav class="learn-map learn-view-tabs" aria-label="${T("Navegação da trilha", "Path navigation")}">
      <button type="button" class="tab" data-action="back-learning-map" ${tab === "map" ? 'aria-current="page"' : ""}>${T("Trilha", "Path")}</button>
      <button type="button" class="tab" data-action="open-learning-progress" ${tab === "progress" ? 'aria-current="page"' : ""}>${T("Meu progresso", "My progress")}</button>
      <button type="button" class="tab" data-action="open-learning-notebook" ${tab === "notebook" ? 'aria-current="page"' : ""}>${T("Anotações salvas", "Saved notes")}</button>
      <details class="learn-more"><summary aria-label="${T("Mais opções de Aprender", "More learning options")}">···</summary>
        <button type="button" data-page="compliance" class="learn-text-button">${T("Documentos e ajuda", "Documents and help")}</button></details></nav>`;
    return toolbar + tabs + (activity ? study.render() : state.progressOpen ? renderLearningProgress(screen) + lab.skills() : renderLearningMap(screen));
  }

  function presenceState(hint, guiding) {
    if (voice.phase() === "speaking") return "speaking";
    if (voice.phase() === "connecting") return "thinking";
    if (voice.phase() === "listening") return "listening";
    if (state.chatLoading) return "thinking";
    if (state.widgetOpen && state.chatComposing) return "listening";
    if (chatReplyTimer !== null) return "speaking";
    if (hint) return { comemorando: "celebrating", pensando: "thinking", explicando: "pointing", alerta: "listening" }[hint.pose] ?? "explaining";
    if (guiding) return "explaining";
    const lastMsg = state.chatHistory.at(-1);
    if (state.widgetOpen && lastMsg?.role === "assistant") {
      if (lastMsg.page) return "pointing";
      if (lastMsg.tour) return "explaining";
    }
    return "idle";
  }

  function getAreaGuide(id) {
    return linaAreas.find(item => item[0] === id) || null;
  }

  function renderMessageText(message) {
    const text = String(message.content ?? "");
    const limit = message.role === "user" ? 230 : 360;
    const lines = text.split("\n");
    if (text.length <= limit && lines.length <= 7) return `<p>${esc(text)}</p>`;
    const excerpt = lines.slice(0, 6).join("\n").slice(0, limit).trimEnd();
    const en = message.lang === "en";
    return `<details class="chat-bubble__message"><summary>
      <span class="chat-bubble__preview">${esc(excerpt)}…</span>
      <span class="chat-bubble__read">${en ? "Read full message" : "Ler mensagem completa"}</span>
      <span class="chat-bubble__collapse">${en ? "Collapse message" : "Recolher mensagem"}</span>
      </summary><p>${esc(text)}</p></details>`;
  }

  function renderChatMessage(message, index) {
    const en = message.lang === "en";
    const label = en ? "Open" : "Abrir";
    const converter = message.page === "simulation";
    return `<div class="chat-bubble chat-bubble--${message.role === "assistant" ? "lina" : "user"}" ${message.lang ? `lang="${en ? "en" : "pt-BR"}"` : ""}>
      ${message.role === "assistant" ? `<img class="chat-bubble__avatar" src="${image("rosto")}" alt="">` : ""}
      <div class="chat-bubble__body">${renderMessageText(message)}
      ${message.policy ? `<div class="lina-policy-sources">${(message.policy.evidence ?? []).map(source=>
        `<a href="#compliance/${esc(source.documentId)}?clause=${esc(source.item)}">${esc((en ? source.titleEn : source.title) + " v" + source.version + " §" + source.item)}</a>`).join("")}
        <a href="#compliance" data-page="compliance">${en ? "Documents and help" : "Documentos e ajuda"}</a></div>` : ""}
      ${message.tip ? `<button type="button" class="learn-text-button lina-save-tip" data-action="save-learning-chat-tip" data-message="${index - 1}">${en ? "Save to notebook" : "Guardar no caderno"}</button>` : ""}
      ${message.tour ? `<div class="lina-tour-areas" role="group" aria-label="${en ? "Explore an area" : "Explorar uma área"}">${linaAreas.map(([id, pt, eng]) =>
        `<button type="button" class="btn outline" data-action="tour-area" data-area="${id}" data-locale="${en ? "en" : "pt"}">${en ? eng : pt}</button>`).join("")}</div>` : ""}
      ${message.page ? `<a class="lina-tour-link" href="#${message.page}${converter ? "/cambio" : ""}" data-page="${message.page}" ${converter ? 'data-selection="cambio"' : ""}>${label} · ${message.page === "token" ? (en ? "My shares" : "Minhas cotas") : linaAreas.find(area => area[0] === message.page)[en ? 2 : 1]}</a>` : ""}</div>
    </div>`;
  }

  const learningQuestion = () => T("Por que minha resposta estava errada?", "Why was my answer wrong?");
  const failedAnswer = () => lab.active() ? lab.hasIncorrectAnswer() : state.feedback?.correct === false || study.hasIncorrectAnswer();

  function renderWidget(hint, area, guiding = false) {
    const inLearning = app.page === "education";
    const inSession = inLearningSession();
    const currentContext = [app.page, globalThis.location?.hash ?? "", visiblePageContext(),
      document.querySelector?.(".trail-step")?.dataset.key ?? "", lab.contextKey()].join("|");
    if (currentContext !== calloutContext) {
      calloutContext = currentContext;
      calloutDismissed = false;
    }
    const animation = presenceState(hint, guiding);
    const wrong = inLearning && failedAnswer();
    const callout = wrong ? T("Quer entender por que errou?", "Want to understand what went wrong?")
      : showWelcome ? T("Tem uma dúvida? Pergunte à Lina", "Have a question? Ask Lina")
      : inSession ? T("Quer ajuda com esta etapa?", "Need help with this step?") : linaPageQuestion(app.page, T);
    const voicePhase = voice.phase();
    const voiceActive = voice.active();
    const voiceStatus = {
      connecting: T("Conectando…", "Connecting…"), listening: T("Lina está ouvindo", "Lina is listening"),
      speaking: T("Lina está falando", "Lina is speaking")
    }[voicePhase];
    const contextHint = hint ? `<div class="lina-widget-context">
      <div><b class="context-heading">${T("Lina", "Lina")} · ${esc(area)}</b><p role="status">${esc(hint.message)}</p></div>
      <button type="button" class="investor-icon" data-action="lina-dismiss-context" aria-label="${T("Fechar orientação", "Dismiss guidance")}">×</button></div>` : "";
    const school = schoolChat();
    const learningGreeting = { role: "assistant", lang: app.lang, content: T("Oi! Pode conversar comigo sobre a Damlu, tirar uma dúvida ou pedir ajuda com a atividade. O que você quer saber?", "Hi! Ask me about Damlu, bring a question or get help with the activity. What would you like to know?") };
    const messages = (inLearning ? [learningGreeting, ...state.learningHistory[learningHistoryKey()]] : state.chatHistory).map(renderChatMessage).join("");

    return `<aside id="lina-widget" class="lina-widget lina-companion ${state.widgetOpen ? "lina-widget--open" : ""}" aria-label="${T("Ajuda da Lina", "Lina help")}" data-animation="${animation}" ${inSession ? "data-study-dock" : ""} ${lab.active() ? "data-practice-dock" : ""}>
      <div id="lina-chat-panel" class="lina-widget-panel" role="dialog" aria-label="${T("Converse com a Lina", "Talk with Lina")}" ${state.widgetOpen ? "" : "hidden"}>
        <div class="lina-widget-header">
          <span class="lina-header-dot" aria-hidden="true"></span>
          <div><strong>${school ? T("Lina Escolar", "Lina for Schools") : "Lina"}</strong><small>${inLearning ? esc(learningContextLabel()) : T("Ajuda em toda a Damlu", "Help throughout Damlu") + " · " + esc(area)}</small></div>
          <button class="lina-widget-close" type="button" data-action="close-lina" aria-label="${voiceActive ? T("Recolher conversa", "Minimize conversation") : T("Fechar conversa", "Close conversation")}">×</button>
        </div>
        ${school && !voiceActive ? "" : `<div class="lina-voice-controls">
          <button class="lina-voice-button" type="button" data-action="lina-voice">${voiceActive ? T("Encerrar chamada", "End call") : T("Conversar por voz", "Talk by voice")}</button>
          <span role="status">${voiceStatus ?? ""}</span>
          ${voice.error() ? `<p role="alert">${esc(voice.error())}</p>` : ""}
        </div>`}
        ${contextHint}
        <div class="chat-history" id="chat-history" role="log" aria-label="${T("Histórico da conversa", "Conversation history")}" aria-busy="${state.chatLoading}">${messages}</div>
        <p class="lina-chat-status" role="status">${state.chatLoading ? T("Lina está escrevendo…", "Lina is typing…") : ""}</p>
        ${inSession ? `<button type="button" class="learn-text-button lina-context-tip" data-action="learning-chat-hint">${hasLearningFeedback() ? T("Explicar a resposta", "Explain the answer") : T("Dica para esta etapa", "Tip for this step")}</button>` : ""}
        <div id="lina-chat-input-row" class="chat-input-row">
          <label class="sr-only" for="chat-input">${T("Mensagem para Lina", "Message to Lina")}</label>
          <textarea class="chat-input" id="chat-input" rows="1" maxlength="500" placeholder="${T("Converse com a Lina…", "Talk with Lina…")}">${esc(state.chatInput)}</textarea>
          <button class="chat-btn chat-btn--send" type="button" data-action="send-chat" ${state.chatLoading ? "disabled" : ""} title="${T("Enviar", "Send")}" aria-label="${T("Enviar mensagem", "Send message")}">↑</button>
        </div>
        ${inLearning || state.chatHistory.length > 1 ? "" : `<div class="lina-widget-footer">
          <button class="btn outline" type="button" data-action="lina-tour">${T("Conhecer a Damlu", "Tour Damlu")}</button>
        </div>`}
      </div>

      <div id="lina-speech-bubble" class="lina-speech-bubble" ${!inSession && !state.widgetOpen && hint && hint.reveal ? "" : "hidden"}>
        <div class="lina-speech-head"><b>Lina · ${esc(area)}</b><button type="button" class="lina-hint-dismiss" data-action="lina-dismiss-context">${T("Dispensar", "Dismiss")}</button></div>
        <p role="status">${hint ? esc(hint.message) : ""}</p>
        ${hint?.reveal ? `<button type="button" class="lina-hint-open" data-action="open-lina">${T("Pedir ajuda à Lina", "Ask Lina for help")}</button>` : ""}
      </div>

      <div id="lina-companion-bar" class="lina-companion-bar">
        ${voiceActive && !state.widgetOpen ? `<span class="sr-only" id="lina-dock-voice-status" role="status">${voiceStatus}</span>
          <button type="button" class="lina-dock-callout" data-action="lina-end-call" aria-describedby="lina-dock-voice-status">${T("Encerrar chamada", "End call")}</button>`
          : `<button type="button" class="lina-dock-callout" data-action="lina-callout" aria-controls="lina-chat-panel" ${state.widgetOpen || calloutDismissed || (!wrong && hint?.reveal) ? "hidden" : ""}>${esc(callout)}</button>`}
        <button type="button" class="lina-portrait-button" data-key="lina-dock-trigger" data-action="open-lina"
          aria-controls="lina-chat-panel" aria-expanded="${state.widgetOpen}"
          aria-label="${inSession ? T("Pedir dica à Lina", "Ask Lina for a tip") : T("Conversar com a Lina", "Chat with Lina")}">
          <span id="lina-companion-portrait" class="lina-portrait" data-preserve-dom aria-hidden="true">
            <img src="${image("ola")}" alt="">
          </span>
        </button>
      </div>
    </aside>`;
  }

  function currentStep(record) {
    if (state.feedback) return state.feedback;
    if (state.retryPoint !== null) return { phase: "review", index: state.retryPoint };
    const phase = lessonPhase(record);
    if (phase === "pre" && !record.journey && !state.quizStarted) return { phase: "intro" };
    const application = nextJourneyPractice(record);
    if (application) return { phase: "application", application };
    if (phase === "practice") return { phase, index: record.practice.indexOf(null) };
    if (phase === "review") return { phase, index: reviewPoints(record).find(index => record.reviews[index] === null) };
    return { phase };
  }

  function renderChoice(lesson, step) {
    const { phase, index } = step;
    const exercise = activeQuestion(lesson.id, phase, index);
    const graded = state.feedback !== null;
    const options = exercise.options[app.lang].map((option, choice) => {
      const selected = graded && step.choice === choice;
      const result = graded && exercise.correct === choice ? " correct" : selected ? " incorrect" : "";
      return `<label class="trail-option${result}">
        <input type="radio" name="trail-choice" value="${choice}" ${selected ? "checked" : ""} ${graded ? "disabled" : ""}>
        <span>${esc(option)}</span>
        ${result ? `<small class="trail-option-mark">${result === " correct" ? T("Correta", "Correct") : T("Sua resposta", "Your answer")}</small>` : ""}</label>`;
    }).join("");
    return `<fieldset class="trail-question"><legend><span id="education-step-title" tabindex="-1">${esc(exercise[app.lang])}</span></legend>
      ${exercise.visual ? exerciseVisual(T, exercise.visual) : ""}<div class="trail-options">${options}</div></fieldset>`;
  }

  function renderConceptHelp(lesson, indices) {
    return indices.map(index => {
      const point = lessonExercises[lesson.id].points[index];
      return `<li><strong>${T(...point.label)}</strong><p>${esc(learningText(point.explanations))}</p></li>`;
    }).join("");
  }

  function renderFeedback(lesson, step) {
    const indices = step.indices ?? [step.index];
    const firstCheck = step.phase === "pre";
    let title = T("Resposta correta!", "Correct answer!");
    if (step.phase === "review" && step.correct) title = T("Você recuperou este ponto!", "You recovered this point!");
    else if (!step.correct && firstCheck) title = T("Vamos ver como funciona", "Let's see how it works");
    else if (!step.correct) title = indices.length === 1 ? T("Vamos reforçar este ponto", "Let's work on this point") : T("Vamos reforçar estes pontos", "Let's work on these points");
    const detail = !step.correct ? indices.map(index => {
      const label = T(...lessonExercises[lesson.id].points[index].label);
      const explanation = T(...memoryCards[effectiveProfile()][lesson.id][index].answer);
      return `<p><b>${label}</b> — ${explanation}</p>`;
    }).join("") : "";
    const feedback = sessionFeedback("education-answer-feedback", step.correct, title, detail);
    return sessionFooter(sessionAction("continue-trail", T("Continuar", "Continue")), feedback, step.correct ? "correct" : "retry");
  }

  function renderLessonSummary(lesson, record) {
    const metrics = lessonMetrics(record);
    const recovered = reviewPoints(record).filter(index => record.reviews[index] === true);
    const order = courseLessons(effectiveProfile(), currentLevel());
    const allCompleted = order.every(id => lessonMetrics(trail.lesson(id)).completed);
    const readyToShare = allCompleted && order.every(id => lessonMetrics(trail.lesson(id)).remaining.length === 0);
    const concepts = lessonExercises[lesson.id].points.map(point => T(...point.label));
    const next = nextCourseLesson(effectiveProfile(), trail.get().lessons, currentLevel());
    const nextLabel = next ? lessonTitle(next) : T("Escolha uma história ou revise um conceito.", "Pick a story or review a concept.");
    const { study: savedStudy } = trail.get();
    const story = courseStories(effectiveProfile(), currentLevel()).find(candidate => candidate.lessons.includes(lesson.id) &&
      candidate.lessons.every(id => lessonMetrics(trail.lesson(id)).completed) && savedStudy.stories[candidate.id]?.length !== candidate.scenes.length);
    return `<div class="learn-lesson-outcome">
      <img src="${image("comemorando")}" alt="" width="115" height="132"><div>
      <h2 id="education-step-title" tabindex="-1">${T("Lição concluída!", "Lesson complete!")}</h2>
      <span class="learn-xp"><span aria-hidden="true">✦</span> <b>+${earnedLessonXp(record)} XP</b></span>
      <p>${T("Você praticou", "You practiced")} <strong>${concepts.map(esc).join(T(" e ", " and "))}</strong>.</p></div></div>
      <div class="learn-summary-next"><strong>${T("Na sequência", "Up next")}</strong><p>${esc(nextLabel)}</p></div>
      ${story ? `<button type="button" class="learn-text-button learn-story-unlocked" data-action="open-learning-story" data-story="${story.id}">
        ${T("História disponível", "Story available")} · ${T(...story.title)} <span aria-hidden="true">→</span></button>` : ""}
      ${metrics.remaining.length ? `<section class="trail-feedback needs-work"><h4>${T("Pontos para revisar", "Points to review")}</h4>
        <ul>${metrics.remaining.map(index => `<li><button class="trail-review-link" type="button" data-action="retry-trail-point" data-point="${index}">${T(...lessonExercises[lesson.id].points[index].label)} <span aria-hidden="true">↻</span></button></li>`).join("")}</ul></section>` : ""}
      <details class="learn-result-details" id="learn-lesson-details"><summary>${T("Ver detalhes", "See details")}</summary><dl class="trail-metrics">
        <div><dt>${T("Antes", "Before")}</dt><dd>${record.pre.score}%</dd></div>
        <div><dt>${T("Depois", "After")}</dt><dd>${record.post.score}%</dd></div>
        <div><dt>${T("Acertos de primeira", "First-try accuracy")}</dt><dd>${metrics.firstCorrect}/${metrics.firstTotal}</dd></div>
        <div><dt>${T("Recuperados na revisão", "Recovered in review")}</dt><dd>${metrics.reviewTotal ? `${metrics.recovered}/${metrics.reviewTotal}` : "—"}</dd></div>
      </dl>
      <p class="trail-note">${T("Antes e depois mostram o quanto você reconheceu do conceito em cada etapa.", "Before and after show how much of the concept you recognized at each stage.")}</p>
      ${recovered.length ? `<section class="trail-feedback"><h4>${T("Pontos recuperados", "Points recovered")}</h4>
        <ul>${recovered.map(index => `<li>${T(...lessonExercises[lesson.id].points[index].label)}</li>`).join("")}</ul></section>` : ""}
      ${renderAnswerComparison(lesson, record)}</details>
      ${allCompleted ? `<p class="trail-finished">${T("Você concluiu sua trilha!", "You completed your path!")}</p>` : ""}
      ${sessionFooter(sessionAction("next-lesson", T("Continuar na trilha", "Continue on the path")) +
        (readyToShare ? sessionAction("share-achievement", T("Compartilhar conquista", "Share achievement"), { outline: true }) : ""))}`;
  }

  function renderAnswerComparison(lesson, record) {
    const questions = [
      ["pre", T("Antes da explicação", "Before the explanation")],
      ["post", T("Depois da explicação", "After the explanation")]
    ].flatMap(([phase, label]) => {
      const question = activeQuestion(lesson.id, phase);
      const answer = question.options[app.lang][record[phase].choice];
      if (!answer) return [];
      return [`<dt>${label}</dt><dd><p>${esc(question[app.lang])}</p>${esc(answer)}</dd>`];
    });
    if (!questions.length) return "";
    return `<details id="lesson-answers" class="trail-comparison">
      <summary>${T("Comparar minhas respostas", "Compare my answers")}</summary><dl>${questions.join("")}</dl>
    </details>`;
  }

  function renderStep(lesson, data, record, step) {
    if (step.phase === "intro") return `<h3 id="education-step-title" tabindex="-1">${T("Mini aula", "Mini lesson")}</h3>
      <p>${esc(data.intro)}</p><p>${esc(data.analogy)}</p><p class="trail-example">${esc(data.example)}</p>
      ${sessionFooter(sessionAction("start-lesson-quiz", T("Começar tarefa", "Start task")))}`;
    if (step.phase === "application") return lab.render();
    if (step.phase === "learn") return `<h3 id="education-step-title" tabindex="-1">${T("A Lina explica", "Lina explains")}</h3>
      <p>${esc(data.intro)}</p><p class="trail-example">${esc(data.analogy)} ${esc(data.example)}</p>
      ${record.pre.missing.length ? `<h4>${T("Vamos focar nestes pontos", "Let's focus on these points")}</h4><ul class="trail-points">${renderConceptHelp(lesson, record.pre.missing)}</ul>` : ""}
      ${lesson.id === "record" && effectiveProfile() !== "teen" ? `<p class="callout">${institutionalRisk()}</p>` : ""}
      ${sessionFooter(sessionAction("to-post", T("Praticar agora", "Practice now")))}`;
    if (step.phase === "summary") return renderLessonSummary(lesson, record);
    return renderChoice(lesson, step) + (state.feedback ? renderFeedback(lesson, step) :
      sessionFooter(sessionAction("check-trail-choice", T("Verificar resposta", "Check answer"), { disabled: true })));
  }

  function renderLesson() {
    const lesson = selectedLesson();
    const data = contentFor(lesson);
    const order = courseLessons(effectiveProfile(), currentLevel());
    const record = trail.lesson(lesson.id);
    const step = currentStep(record);
    if (step.phase === "application") lab.attach(lesson.id, step.application);
    else if (lab.active()) lab.clear();
    const phases = {
      intro: T("Mini aula", "Mini lesson"), pre: T("Quiz inicial", "Opening quiz"), learn: T("Explicação", "Explanation"), post: T("Depois da explicação", "After the explanation"),
      practice: T(`Exercício ${step.index + 1} de 2`, `Exercise ${step.index + 1} of 2`),
      challenge: T("Desafio final", "Final challenge"), review: T("Revisão guiada", "Guided review"), application: T("Atividade prática", "Practical activity"), summary: T("Lição concluída", "Lesson complete")
    };
    const milestone = { intro: 0, pre: 0, learn: 1, post: 2, practice: 3 + (step.index ?? 0), challenge: 5, review: 5, summary: 6 }[step.phase];
    const journey = record.journey;
    const total = journey ? 8 : 6;
    const completedSteps = journey ? quizPosition(record) + journey.items.filter(item => item.done).length : milestone;
    return `<div class="learn-lesson-screen learn-session" data-audience="${effectiveProfile()}" data-step-kind="${step.phase === "application" ? step.application.kind : step.phase}">
      <section class="trail-lesson" aria-labelledby="education-lesson-title">
        <header class="learn-session-header"><button type="button" class="learn-text-button learn-lesson-back" data-action="back-learning-map"><span aria-hidden="true">←</span> ${T("Trilha", "Path")}</button>
          <div><div class="trail-lesson-top"><span>${T(`Lição ${order.indexOf(lesson.id) + 1} de ${order.length}`, `Lesson ${order.indexOf(lesson.id) + 1} of ${order.length}`)}</span><span>${phases[step.phase]}</span></div>
          <progress class="trail-progress" max="${total}" value="${completedSteps}" aria-label="${T("Progresso da lição", "Lesson progress")}"></progress></div></header>
        <h1 id="education-lesson-title" class="learn-session-topic" tabindex="-1">${data.title}</h1>
        <div class="trail-step" data-key="${lesson.id}:${step.phase}:${step.index ?? ""}">${renderStep(lesson, data, record, step)}</div>
        ${study.lessonNotebook(lesson.id)}
        ${trail.storageUnavailable() ? `<p class="trail-note" role="status">${T("O progresso ficará disponível enquanto esta página estiver aberta.", "Your progress is available while this page stays open.")}</p>` : ""}
      </section>
    </div>`;
  }

  let chatTrigger = null;
  function clearChatReply() {
    clearTimeout(chatReplyTimer);
    chatReplyTimer = null;
  }


  function fitChatViewport() {
    if (!state.widgetOpen) return;
    const viewport = window.visualViewport;
    const host = $("#lina-root");
    if (!viewport || !host) return;
    const offset = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    host.style.setProperty("--lina-viewport", viewport.height + "px");
    host.style.setProperty("--lina-keyboard", offset + "px");
    host.toggleAttribute("data-keyboard-open", offset > 80);
  }

  if (typeof window !== "undefined") {
    window.visualViewport?.addEventListener("resize", fitChatViewport);
    window.visualViewport?.addEventListener("scroll", fitChatViewport);
  }

  function closeChat() {
    clearChatReply();
    state.widgetOpen = false;
    state.chatComposing = false;
    paintWidget();
    const trigger = chatTrigger?.getClientRects?.().length
      ? chatTrigger : $('[data-key="lina-dock-trigger"]');
    trigger?.focus();
    chatTrigger = null;
  }

  function openChat(trigger) {
    if (!state.widgetOpen) chatTrigger = trigger;
    state.widgetOpen = true;
    if (!state.chatStarted) initChat();
    redraw();
    fitChatViewport();
    scrollChat(true);
    (inLearningSession() ? $('[data-action="learning-chat-hint"]') : $("#chat-input"))?.focus({ preventScroll: true });
  }

  function showLessonStep() {
    shell();
    if (!state.feedback) { window.scrollTo({ top: 0, behavior: "instant" }); $("#investor-main")?.scrollTo?.({ top: 0 }); }
    ($("#education-answer-feedback") ?? $("#education-step-title") ?? $("#education-lesson-title"))?.focus({ preventScroll: true });
  }

  function clearLessonFeedback() {
    state.feedback = null;
    state.retryPoint = null;
  }

  function goToLesson(id) {
    if (!trail.select(id)) return;
    study.clearView();
    lab.clear();
    state.lessonOpen = true;
    if (trail.lesson(id).pre && !trail.lesson(id).journey) trail.startJourney(id);
    state.quizStarted = false;
    clearLessonFeedback();
    shell();
    window.scrollTo({ top: 0, behavior: "instant" });
    $("#education-lesson-title")?.focus({ preventScroll: true });
  }

  function showMap(focusId) {
    lab.clear();
    study.clearView();
    study.stopFocus();
    state.lessonOpen = false;
    state.choosingAudience = false;
    state.progressOpen = false;
    state.showPlacementResult = false;
    state.widgetOpen = false;
    state.chatInput = "";
    state.chatComposing = false;
    clearChatReply();
    clearLessonFeedback();
    shell();
    window.scrollTo({ top: 0, behavior: "instant" });
    const node = (focusId ? $(`.is-current [data-lesson="${focusId}"]:not(:disabled)`) : null) ?? $('.learn-path [aria-current="step"]');
    (node ?? $("#learn-map-title") ?? $("#learn-placement-title"))?.focus({ preventScroll: true });
  }

  function submitPlacement() {
    const { audience, placementCount, placement } = trail.get();
    if (!audience || placement || state.choosingAudience) return;
    const selected = $('input[name="placement-choice"]:checked');
    if (!selected) {
      toast(T("Selecione uma opção primeiro.", "Select an option first."));
      $('input[name="placement-choice"]')?.focus();
      return;
    }
    const recorded = trail.recordPlacement(placementCount, Number(selected.value));
    state.showPlacementResult = recorded && Boolean(trail.get().placement);
    shell();
    ($("#learn-placement-question") ?? $("#learn-placement-title") ?? $("#learn-map-title"))?.focus();
  }

  function assessChoice() {
    const id = selectedLesson().id;
    const { phase, index } = currentStep(trail.lesson(id));
    if (state.feedback || ["intro", "learn", "summary"].includes(phase)) return;
    const selected = $('input[name="trail-choice"]:checked');
    if (!selected) {
      toast(T("Selecione uma opção primeiro.", "Select an option first."));
      $('input[name="trail-choice"]')?.focus();
      return;
    }
    const choice = Number(selected.value);
    const question = activeQuestion(id, phase, index);
    const result = gradeLessonChoice(question, choice);
    if (result === null) return;
    if (trail.record(id, phase, result, index)) {
      state.feedback = { phase, index, choice, correct: choice === question.correct, indices: result?.missing };
    }
    else clearLessonFeedback();
    showLessonStep();
  }

  async function onClick(el) {
    const action = el.dataset.action;
    if (action === "retry-learning-sync") { await learningSync?.refresh(); return; }
    if (action === "resolve-learning-sync") { await learningSync?.resolve(el.dataset.preference); return; }
    if (lab.onClick(el)) return;
    if (action === "choose-learning-audience") {
      trail.setAudience(el.dataset.audience);
      showMap();
      return;
    }
    if (action === "change-learning-audience") {
      study.stopFocus();
      state.choosingAudience = true;
      shell();
      $("#learn-welcome-title")?.focus();
      return;
    }
    if (action === "record-learning-placement") { submitPlacement(); return; }
    if (action === "open-learning-progress") {
      if (!trail.get().placement) return;
      study.clearView();
      study.stopFocus();
      state.lessonOpen = false;
      state.progressOpen = true;
      shell();
      $("#learn-progress-title")?.focus();
      return;
    }
    if (action === "back-learning-map") {
      showMap(state.lessonOpen ? selectedLesson().id : undefined);
      return;
    }
    if (action === "save-learning-chat-tip") {
      const message = state.learningHistory[learningHistoryKey()][Number(el.dataset.message)];
      if (message?.tip) {
        const saved = trail.saveTip(message.tip, message.content);
        toast(saved ? T("Dica guardada no caderno.", "Tip saved to your notebook.")
          : T("Este conceito já tem oito dicas guardadas.", "This concept already has eight saved tips."));
      }
      return;
    }
    if (app.page === "education" && trail.get().placement) {
      if (action === "open-learning-story") state.lessonOpen = false;
      if (study.onClick(el)) return;
    }
    if (action === "jump-learning-section") {
      el.closest("details").open = false;
      const target = $(`#learn-section-${Number(el.dataset.section)}`);
      const previous = target?.closest("details");
      if (previous) previous.open = true;
      target?.focus({ preventScroll: true });
      target?.closest("article").scrollIntoView({ block: "start" });
      return;
    }
    if (action === "lina-tour") {
      sendChatMessage(T("Lina, me explique tudo sobre a aplicação", "Lina, tell me everything about the app"), null, app.lang, false, true);
      $("#chat-input")?.focus();
      return;
    }
    if (action === "tour-area") {
      const area = linaAreas.find(area => area[0] === el.dataset.area);
      if (area) sendChatMessage(el.textContent, area, el.dataset.locale);
      return;
    }
    if (action === "open-lina") {
      if (state.widgetOpen && el.matches?.(".lina-portrait-button")) closeChat();
      else openChat(el);
      return;
    }
    if (action === "lina-end-call") {
      voice.stop();
      $('[data-key="lina-dock-trigger"]')?.focus({ preventScroll: true });
      return;
    }
    if (action === "lina-voice") {
      if (voice.active()) voice.stop();
      else if (!schoolChat()) await startVoice();
      return;
    }
    if (action === "lina-callout") {
      const wrong = app.page === "education" && failedAnswer();
      const welcome = showWelcome;
      calloutDismissed = true;
      openChat(el);
      if (activityContext() || wrong || inLearningSession() && !welcome) {
        const question = wrong ? learningQuestion() : T("Me ajude com esta etapa.", "Help me with this step.");
        sendChatMessage(question, null, app.lang, true);
      } else if (!welcome) {
        sendChatMessage(linaPageQuestion(app.page, T), null, app.lang);
      }
      return;
    }
    if (action === "close-lina") {
      closeChat();
      return;
    }
    if (action === "learning-chat-hint") {
      const activity = activityContext();
      const exercise = activity?.kind === "quiz" ? activeQuestion(activity.topic, activity.phase, activity.index)[app.lang]
        : activity ? practiceQuestion(activity.topic, activity.kind, app.lang, activity.variant) : "";
      sendChatMessage(exercise ? (hasLearningFeedback() ? T("Explique minha resposta nesta questão: ", "Explain my answer to this question: ")
        : T("Me dê uma dica para esta questão: ", "Give me a hint for this question: ")) + exercise : hasLearningFeedback() ? T("Por que essa é a resposta?", "Why is that the answer?")
        : T("Me dê uma dica nesta etapa.", "Give me a tip for this step."), null, app.lang, true);
      return;
    }
    if (action === "send-chat") { sendChatMessage($("#chat-input")?.value || state.chatInput); return; }
    if (action === "share-achievement") {
      navigator.clipboard?.writeText(T("Damlu · Concluí minha trilha de aprendizado com a Lina!", "Damlu · I completed my learning path with Lina!"))
        .then(() => toast(T("Conquista copiada.", "Achievement copied.")), () => toast(T("Cópia indisponível.", "Copy unavailable.")));
      return;
    }
    if (el.dataset.lesson !== undefined) { goToLesson(el.dataset.lesson); return; }
    if (action === "start-lesson-quiz") {
      trail.startJourney(selectedLesson().id);
      state.quizStarted = true;
      showLessonStep();
      return;
    }
    if (action === "to-post") {
      trail.record(selectedLesson().id, "learn");
      showLessonStep();
      return;
    }
    if (action === "check-trail-choice") { assessChoice(); return; }
    if (action === "continue-trail") {
      clearLessonFeedback();
      showLessonStep();
      return;
    }
    if (action === "retry-trail-point") {
      const index = Number(el.dataset.point);
      if (lessonMetrics(trail.lesson(selectedLesson().id)).remaining.includes(index)) {
        state.retryPoint = index;
        showLessonStep();
      }
      return;
    }
    if (action === "next-lesson") {
      const { audience, lessons, placement } = trail.get();
      showMap(nextCourseLesson(audience, lessons, placement.level));
      return;
    }

  }

  document.addEventListener("input", event => {
    if (event.target.id !== "chat-input") return;
    state.chatInput = event.target.value;
    const composing = Boolean(state.chatInput.trim());
    if (composing === state.chatComposing) return;
    state.chatComposing = composing;
    paintWidget();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && state.widgetOpen && !$("dialog[open]") && e.target.closest?.("#lina-widget")) {
      e.preventDefault();
      closeChat();
      return;
    }
    if (e.target.id !== "chat-input" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault(); sendChatMessage(e.target.value);
  });

  function learningProgress() {
    const { audience, placement } = trail.get();
    if (!placement) return null;
    const ids = courseLessons(audience, placement.level);
    return { completed: ids.filter(id => lessonMetrics(trail.lesson(id)).completed).length, total: ids.length };
  }

  function syncExerciseConfirmation() {
    const check = $('.learn-session-actions :is([data-action="check-trail-choice"], [data-action="record-learning-placement"], [data-action^="grade-learning-"])');
    if (check && check.dataset.correct === undefined) {
      check.disabled = !$('.learn-session .trail-question input:checked');
    }
  }

  function onChange(event) {
    if (lab.onChange(event)) return;
    study.onChange(event);
    if (event.target.matches('.learn-session .trail-question input[type="radio"]')) syncExerciseConfirmation();
  }

  function onLeave() {
    lab.clear();
    study.clearView();
    study.stopFocus();
    clearLessonFeedback();
    state.lessonOpen = false;
    state.choosingAudience = false;
    state.progressOpen = false;
    state.showPlacementResult = false;
    state.widgetOpen = false;
    state.chatInput = "";
    state.chatComposing = false;
  }

  return { render, renderWidget, getAreaGuide, openChat, onRoute, stopVoice: () => voice.stop(false), onClick, onChange, onInput: lab.onInput, onLeave, learningProgress,
    paintSyncStatus() { const host = $("#learning-sync-status"); if (host) host.innerHTML = renderLearningSync(learningSync, T, esc); },
    refreshLearning() { trail.reload(); if (app.page === "education") shell(); },
    afterRender: syncExerciseConfirmation, focusActive: study.focusActive, inLearningSession,
    labActive: () => state.lessonOpen && currentStep(trail.lesson(selectedLesson().id)).phase === "application" };
}
