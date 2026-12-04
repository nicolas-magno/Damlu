import {isPolicyQuestion} from '../policy-engine.js';
import Vapi from "../vapi-sdk.js";
import { updateFragment } from "../render-fragment.js";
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
import { createVoiceLearning, ingestVoiceTranscript } from "../voice-learning.js";
import { startLinaSession } from "../vapi-session.js";
import { voiceFailureMessage, voiceFailureCode } from "../voice-errors.js";
import { assistantTurn, localLinaAnswer, resolveLinaReply, linaAreas, linaAreaForQuestion, linaTourLocale } from "../groq-chat.js";

const learningHints = {
  cota: ["Separe quantas partes a pessoa tem do que pode acontecer com o valor dessas partes. Para calcular a proporção, divida as partes que ela tem pelo total.", "Separate the number of shares a person holds from what can happen to their value. To calculate the proportion, divide their shares by the total."],
  budget: ["Comece pelo dinheiro que entrou. Subtraia cada gasto e o que precisa ficar reservado.", "Start with what came in. Subtract each expense and anything you need to set aside."],
  risk: ["Compare os valores na mesma moeda e confira se um imprevisto afeta mais de uma parte do plano.", "Compare values in the same currency and check whether one setback could affect more than one part of the plan."],
  token: ["Separe o que o código identifica do que o regulamento permite.", "Separate what the code identifies from what the rules allow."],
  wallet: ["Confira o que a ação autoriza. Um endereço para receber e uma chave para agir têm funções diferentes.", "Check what the action authorizes. A receiving address and a key used to authorize actions serve different purposes."],
  record: ["Veja qual fato está no registro e qual conclusão depende de conferir outra fonte.", "Check which fact is in the record and which conclusion calls for another source."]
};

export function createEducationPage({ statementAnswer, app, $, T, image, esc, toast, shell, paintWidget, learningAccount, learningStorage }) {
  const trail = createLearningTrail({ account: learningAccount, storage: learningStorage });
  const state = {
    lessonOpen: false,
    choosingAudience: false,
    progressOpen: false,
    showPlacementResult: false,
    widgetOpen: false,
    companionOpen: false,
    chatHistory: [],
    learningHistory: { adult: [], teen: [], welcome: [] },
    chatInput: "",
    chatComposing: false,
    chatLoading: false,
    chatError: "",
    chatStarted: false,
    feedback: null,
    retryPoint: null,
    voiceTranscript: "",
    voiceLearning: createVoiceLearning(),
    voiceStatus: "idle",
    voiceSpeaking: false,
    voiceProcessing: false,
    dictating: false,
    presence: "active",
    voiceError: "",
    voiceDiagnostic: ""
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
    (state.lessonOpen || ["review-session", "story"].includes(study.view()) ||
      Boolean(trail.get().audience && !trail.get().placement));
  const hasLearningFeedback = () => Boolean(state.feedback || study.hasFeedback());
  const learningContextLabel = () => {
    const { audience, placement } = trail.get();
    if (!audience || state.choosingAudience) return T("Escolha da trilha", "Path selection");
    if (!placement || state.showPlacementResult) return T("Teste de nível", "Placement test");
    if (state.lessonOpen) return lessonTitle(selectedLesson().id);
    return study.label() ?? (state.progressOpen ? T("Meu progresso", "My progress") : T("Trilha da Lina", "Lina Learning Path"));
  };
  const contentFor = lesson => {
    const data = lesson[app.lang];
    if (effectiveProfile() !== "teen" || !schoolLessons[lesson.id]) return data;
    const [intro, analogy, example] = schoolLessons[lesson.id].map(pair => T(...pair));
    return { ...data, title: lessonTitle(lesson.id), intro, analogy, example };
  };
  const redraw = () => shell();
  const scrollChat = () => setTimeout(() => { const el = $("#chat-history"); if (el) el.scrollTop = el.scrollHeight; }, 0);
  let chatReplyTimer = null;

  function addLearningMessages(...messages) {
    const key = learningHistoryKey();
    state.learningHistory[key] = [...state.learningHistory[key], ...messages].slice(-40);
  }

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
    const id = topic && (topic !== "budget" || audience === "teen") ? topic : lesson.id;
    const record = trail.lesson(id);
    const points = lessonExercises[id].points;
    if (!state.lessonOpen || id !== lesson.id) return points.map(point => learningText(point.explanations, audience, lang)).join(" ");
    const step = currentStep(record);
    if (state.feedback) {
      const question = activeQuestion(id, step.phase, step.index);
      const explanation = (step.indices ?? [step.index]).filter(index => index in points).map(index => learningText(points[index].explanations, audience, lang)).join(" ");
      return say(`A alternativa correta é “${question.options.pt[question.correct]}”.`, `The correct answer is “${question.options.en[question.correct]}.”`) + (explanation ? ` ${explanation}` : "");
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

  async function initChat() {
    if (state.chatStarted) return;
    state.chatStarted = true;
    state.chatHistory = [{ role: "assistant", lang: app.lang, content: T("Oi, eu sou a Lina. Posso ajudar com qualquer parte da Damlu. O que você quer saber?", "Hi, I'm Lina. I can help with any part of Damlu. What would you like to know?") }];
    redraw(); scrollChat();
  }

  async function sendChatMessage(text, selectedArea, selectedLocale) {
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
    const tourLocale = selectedArea ? null : linaTourLocale(text);
    const followingTour = app.page !== "education" && state.chatHistory.some(message => message.tour);
    const policyQuestion = !tourLocale && !selectedArea && (app.page === "compliance" || isPolicyQuestion(text));
    const area = selectedArea || (!policyQuestion && followingTour ? linaAreaForQuestion(text) : null);
    const lang = selectedLocale || tourLocale || (area && followingTour ? state.chatHistory.findLast(message => message.tour).lang : null)
      || (/\b(the|and|share|wallet|risk|fund|loss|how|what)\b/i.test(text) && !/\b(uma|cota|risco|carteira|fundo)\b/i.test(text) ? "en" : app.lang);
    if (app.page === "education") {
      const guidance = study.help(lang) ?? { text: replyForLearning(text, lang), id: state.lessonOpen ? selectedLesson().id : null };
      addLearningMessages({ role: "user", content: text }, { role: "assistant", content: guidance.text, lang, tip: guidance.id });
      redraw(); scrollChat();
      return;
    }
    state.chatHistory.push({ role: "user", content: text });
    state.chatError = "";
    const statementTopic = app.page === "statement" || /extrato|statement|central fiscal|tax center|imposto retido|withholding/i.test(text);
    const statementReply = !tourLocale && !selectedArea && statementTopic ? statementAnswer?.(text, lang) : null;
    if (statementReply) {
      state.chatHistory.push({ role: "assistant", content: statementReply, lang, source: "local" });
    } else if (tourLocale || area) {
      const content = area ? area[lang === "en" ? 4 : 3] : localLinaAnswer(text, app.page, lang, state.chatHistory.slice(-8));
      state.chatHistory.push({ role: "assistant", content, lang, tour: Boolean(tourLocale), page: area?.[0] });
    } else {
      state.chatLoading = true;
      redraw(); scrollChat();
      const screen = app.page;
      const history = state.chatHistory.slice(-8);
      const concept = app.page === "education" ? selectedLesson().id : "cota";
      const fixture = screen === "statement" ? window.__damluStatementFixture : null;
      let turn;
      try {
        turn = await assistantTurn({screen, question:text, locale:lang,
          history: history.map(({ role, content }) => ({ role, content: String(content).slice(0, 500) })),
          context: { screen, data: screen === 'trust' ? { hasPreview: Boolean(window.__damluPreview) } : {} },
          preview:screen === "trust" ? window.__damluPreview : undefined,
          concept, audience:effectiveProfile(), ...fixture}, { withSource: true });
      } catch {
        turn = policyQuestion ? { reply: lang === "en" ? "I could not check the policy documents. Try again in Documents and help." :
          "A consulta às fontes está indisponível. Tente novamente em Documentos e ajuda.", policy:{sources:[]} }
          : { reply: localLinaAnswer(text, screen, lang, history), source: "local" };
      } finally {
        state.chatLoading = false;
      }
      const content = turn.policy ? turn.reply : resolveLinaReply(text, screen, lang, history, turn.reply);
      const source = content === turn.reply ? turn.source : "local";
      state.chatHistory.push({ role: "assistant", content, lang, source, policy:turn.policy });
      if (state.widgetOpen) {
        // Text replies are silent. The mouth moves briefly as the reply appears.
        chatReplyTimer = setTimeout(() => {
          clearChatReply();
          paintWidget();
        }, Math.min(2600, 1050 + content.length * 10));
      }
    }
    redraw();
    scrollChat();
  }

  let vapiClient = null;

  function voiceClient() {
    if (vapiClient) return vapiClient;
    vapiClient = new Vapi(window.DAMLU_VAPI.publicKey);
    vapiClient.on("call-start", () => {
      state.voiceStatus = "live";
      state.voiceSpeaking = state.voiceProcessing = false;
      state.voiceError = "";
      renderVoiceOverlay(); redraw();
    });
    vapiClient.on("call-end", () => {
      if (state.voiceStatus !== "error") state.voiceStatus = "idle";
      state.voiceSpeaking = state.voiceProcessing = false;
      closeVoiceOverlay(); redraw();
    });
    vapiClient.on("speech-start", () => { state.voiceSpeaking = true; state.voiceProcessing = false; renderVoiceOverlay(); paintWidget(); });
    vapiClient.on("speech-end", () => { state.voiceSpeaking = false; state.voiceProcessing = false; renderVoiceOverlay(); paintWidget(); });
    vapiClient.on("message", (message) => {
      if (message?.type === "transcript" && message.role === "user") {
        state.voiceProcessing = message.transcriptType === "final";
        renderVoiceOverlay(); paintWidget();
      }
      if (state.widgetOpen && message?.type === "transcript" && message.transcriptType === "final") {
        state.voiceTranscript = message.transcript || "";
        if (message.role === "user" || message.role === "assistant") {
          const entry = { role: message.role, content: state.voiceTranscript };
          if (app.page === "education") addLearningMessages(entry);
          else {
            state.chatHistory.push(entry);
            const locale = message.role === "user" && linaTourLocale(state.voiceTranscript);
            if (locale) state.chatHistory.push({ role: "assistant", content: localLinaAnswer(state.voiceTranscript, app.page, locale), lang: locale, tour: true });
            state.chatHistory = state.chatHistory.slice(-40);
          }
        }
        renderVoiceOverlay(); redraw(); scrollChat();
        return;
      }
      const updated = ingestVoiceTranscript(state.voiceLearning, message, app.lang);
      if (updated !== state.voiceLearning) {
        state.voiceLearning = updated;
        if (message?.role === "user") {
          state.voiceTranscript = updated.turns.at(-1)?.text || "";
        } else if (message?.role === "assistant") state.voiceTranscript = message.transcript || "";
        renderVoiceOverlay(); redraw();
      }
    });
    vapiClient.on("call-start-failed", (failure) => {
      state.voiceStatus = "error";
      state.voiceError = voiceFailureMessage(failure, app.lang);
      state.voiceDiagnostic = voiceFailureCode(failure);
      closeVoiceOverlay(); redraw();
    });
    vapiClient.on("error", (error) => {
      console.error("Vapi call error", error);
      state.voiceStatus = "error";
      state.voiceError = voiceFailureMessage(error, app.lang);
      state.voiceDiagnostic = voiceFailureCode(error);
      closeVoiceOverlay(); redraw();
    });
    return vapiClient;
  }
  async function startVapi(trigger) {
    if (schoolChat()) return;
    const config = window.DAMLU_VAPI;
    if (!config?.publicKey || !config?.assistantId) {
      state.voiceStatus = "error";
      state.voiceError = T("Voz indisponível nesta sessão. O chat continua disponível.", "Voice is unavailable in this session. You can still use chat.");
      state.voiceDiagnostic = "";
      redraw();
      return;
    }
    if (state.voiceStatus === "connecting" || state.voiceStatus === "live") return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      state.voiceStatus = "error";
      state.voiceError = T("Este navegador não oferece acesso seguro ao microfone. Abra o endereço no Chrome ou Edge.", "This browser does not provide secure microphone access. Open the address in Chrome or Edge.");
      redraw();
      return;
    }
    state.voiceLearning = { ...state.voiceLearning, focus: app.page === "education" ? selectedLesson().id : "cota" };
    voiceTrigger = trigger;
    state.voiceStatus = "connecting";
    state.voiceError = "";
    state.voiceDiagnostic = "";
    renderVoiceOverlay(); redraw();
    try {
      let visibleText = "";
      if (app.page === "education") {
        visibleText = learningContextLabel();
        if (state.lessonOpen) {
          const id = selectedLesson().id;
          const { phase, index } = currentStep(trail.lesson(id));
          if (phase !== "learn" && phase !== "summary") visibleText += `\n${activeQuestion(id, phase, index)[app.lang]}`;
        }
      }
      const context = state.widgetOpen ? { page: app.page, visibleText, structured: window.__linaContext } : null;
      const call = await startLinaSession(voiceClient(), config.assistantId, app.lang, effectiveProfile(), state.voiceLearning.focus, [], context);
      if (!call) {
        if (state.voiceStatus === "connecting") {
          state.voiceStatus = "error";
          state.voiceError = voiceFailureMessage({}, app.lang);
          closeVoiceOverlay(); redraw();
        }
        return;
      }
      const actualVoice = call?.assistant?.voice?.voiceId;
      if (actualVoice && String(actualVoice).toLowerCase() !== "clara") {
        vapiClient?.stop();
        state.voiceStatus = "error";
        state.voiceError = T("A Vapi retornou outra voz. A chamada foi encerrada para evitar a voz masculina.", "Vapi returned a different voice. The call was ended to avoid the masculine voice.");
        closeVoiceOverlay(); redraw();
      }
    } catch (error) {
      console.error("Vapi start error", error);
      state.voiceStatus = "error";
      state.voiceError = voiceFailureMessage(error, app.lang);
      state.voiceDiagnostic = voiceFailureCode(error);
      closeVoiceOverlay(); redraw();
    }
  }

  function stopVapi() {
    if (state.voiceStatus !== "live" && state.voiceStatus !== "connecting") return;
    vapiClient?.stop();
    state.voiceStatus = "idle";
    state.voiceSpeaking = state.voiceProcessing = false;
    closeVoiceOverlay(); redraw();
  }

  function renderVoiceOverlay() {
    if (state.voiceStatus !== "connecting" && state.voiceStatus !== "live") return;
    let overlay = document.getElementById("voice-overlay");
    const first = !overlay;
    if (first) {
      overlay = document.createElement("dialog");
      overlay.id = "voice-overlay";
      overlay.className = "voice-overlay";
      overlay.setAttribute("aria-labelledby", "lina-voice-title");
      overlay.addEventListener("cancel", event => { event.preventDefault(); stopVapi(); });
      document.body.append(overlay);
    }
    const animation = presenceState();
    const label = state.voiceStatus === "connecting" ? T("Conectando…", "Connecting…")
      : animation === "speaking" ? T("Lina está falando", "Lina is speaking")
      : animation === "thinking" ? T("Lina está pensando", "Lina is thinking")
      : T("Lina está ouvindo", "Lina is listening");
    const canMute = state.voiceStatus === "live" && typeof vapiClient?.setMuted === "function" && typeof vapiClient?.isMuted === "function";
    updateFragment(overlay, `<div class="voice-panel" data-animation="${animation}">
      <h2 id="lina-voice-title" class="sr-only">${T("Conversa com a Lina", "Talk with Lina")}</h2>
      <div class="lina-portrait" data-preserve-dom aria-hidden="true"><img src="${image("ola")}" alt=""></div>
      <span class="voice-status-badge" role="status">${label}</span>
      <p class="voice-transcript">${esc(state.voiceTranscript || T("Aguardando fala…", "Waiting for speech…"))}</p>
      ${canMute ? `<button class="btn outline" type="button" id="mute-voice-overlay" aria-pressed="${vapiClient.isMuted()}">${T("Silenciar microfone", "Mute microphone")}</button>` : ""}
      <button class="btn outline" type="button" id="stop-voice-overlay">${T("Encerrar chamada", "End call")}</button></div>`);
    const mute = overlay.querySelector("#mute-voice-overlay");
    if (mute) mute.onclick = () => {
      vapiClient.setMuted(!vapiClient.isMuted());
      mute.setAttribute("aria-pressed", String(vapiClient.isMuted()));
    };
    overlay.querySelector("#stop-voice-overlay").onclick = stopVapi;
    if (first) {
      overlay.showModal();
      overlay.querySelector("#stop-voice-overlay").focus();
    }
  }

  function closeVoiceOverlay() {
    const overlay = document.getElementById("voice-overlay");
    if (!overlay) return;
    overlay.close();
    overlay.remove();
    const trigger = voiceTrigger;
    voiceTrigger = null;
    queueMicrotask(() => {
      if (trigger?.getClientRects().length && !trigger.disabled) trigger.focus();
      else if (state.widgetOpen) $("#chat-input")?.focus();
    });
  }

  function render() {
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
    return toolbar + tabs + (activity ? study.render() : state.progressOpen ? renderLearningProgress(screen) : renderLearningMap(screen));
  }

  function presenceState(hint, guiding) {
    if (state.voiceSpeaking) return "speaking";
    if (state.voiceStatus === "connecting" || state.voiceProcessing || state.chatLoading) return "thinking";
    if (state.voiceStatus === "live" || state.dictating || state.widgetOpen && state.chatComposing) return "listening";
    if (chatReplyTimer !== null) return "speaking";
    if (state.voiceStatus === "error") return "unavailable";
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

  function renderChatMessage(message, index) {
    const en = message.lang === "en";
    const label = en ? "Open screen" : "Abrir tela";
    const converter = message.page === "simulation";
    return `<div class="chat-bubble chat-bubble--${message.role === "assistant" ? "lina" : "user"}" ${message.lang ? `lang="${en ? "en" : "pt-BR"}"` : ""}>
      ${message.role === "assistant" ? `<img class="chat-bubble__avatar" src="${image("rosto")}" alt="">` : ""}
      <div><span>${esc(message.content)}</span>
      ${message.policy ? `<div class="lina-policy-sources">${(message.policy.evidence ?? []).map(source=>
        `<a href="#compliance/${esc(source.documentId)}?clause=${esc(source.item)}">${esc((en ? source.titleEn : source.title) + " v" + source.version + " §" + source.item)}</a>`).join("")}
        <a href="#compliance" data-page="compliance">${en ? "Documents and help" : "Documentos e ajuda"}</a></div>` : ""}
      ${message.tip ? `<button type="button" class="learn-text-button lina-save-tip" data-action="save-learning-chat-tip" data-message="${index - 1}">${en ? "Save to notebook" : "Guardar no caderno"}</button>` : ""}
      ${message.source ? `<small class="source">${message.source === "groq" ? "Groq" : en ? "Local demo guide" : "Guia local da demonstração"}</small>` : ""}
      ${message.tour ? `<div class="lina-tour-areas" role="group" aria-label="${en ? "Explore an area" : "Explorar uma área"}">${linaAreas.map(([id, pt, eng]) =>
        `<button type="button" class="btn outline" data-action="tour-area" data-area="${id}" data-locale="${en ? "en" : "pt"}">${en ? eng : pt}</button>`).join("")}</div>` : ""}
      ${message.page ? `<a class="lina-tour-link" href="#${message.page}${converter ? "/cambio" : ""}" data-page="${message.page}" ${converter ? 'data-selection="cambio"' : ""}>${label} · ${linaAreas.find(area => area[0] === message.page)[en ? 2 : 1]}</a>` : ""}</div>
    </div>`;
  }

  function renderWidget(hint, area, guiding = false) {
    const inLearning = app.page === "education";
    const inSession = inLearningSession();
    const animation = presenceState(hint, guiding);
    const status = {
      idle: T("Guia 3D · Damlu", "3D Guide · Damlu"),
      pointing: T("Indicando etapa", "Highlighting step"),
      explaining: T("Explicando a Damlu", "Explaining Damlu"),
      celebrating: T("Mandou bem!", "Great job!"),
      speaking: T("Lina está falando", "Lina is speaking"),
      listening: T("Lina está ouvindo", "Lina is listening"),
      thinking: T("Lina está pensando", "Lina is thinking"),
      unavailable: T("Voz indisponível · chat ativo", "Voice unavailable · chat ready")
    };
    const paused = state.presence === "paused";
    const hidden = state.presence === "hidden";
    const contextHint = hint ? `<div class="lina-widget-context">
      <div><b class="context-heading">${T("Lina", "Lina")} · ${esc(area)}</b><p role="status">${esc(hint.message)}</p></div>
      <button type="button" class="investor-icon" data-action="lina-dismiss-context" aria-label="${T("Fechar orientação", "Dismiss guidance")}">×</button></div>` : "";
    const school = schoolChat();
    const learningGreeting = { role: "assistant", lang: app.lang, content: T("Oi! Posso explicar esta etapa ou ajudar com a pergunta que você está vendo.", "Hi! I can explain this step or help with the question on your screen.") };
    const messages = (inLearning ? [learningGreeting, ...state.learningHistory[learningHistoryKey()]] : state.chatHistory).map(renderChatMessage).join("");

    return `<aside id="lina-widget" class="lina-widget lina-companion ${state.widgetOpen ? "lina-widget--open" : ""}" aria-label="${T("Ajuda da Lina", "Lina help")}" data-presence="${state.presence}" data-animation="${animation}" ${inSession ? "data-study-dock" : ""}>
      <div id="lina-chat-panel" class="lina-widget-panel" role="dialog" aria-label="${T("Converse com a Lina", "Talk with Lina")}" ${state.widgetOpen ? "" : "hidden"}>
        <div class="lina-widget-header">
          <span class="lina-header-dot" aria-hidden="true"></span>
          <div><strong>${school ? T("Lina Escolar", "Lina for Schools") : "Lina"}</strong><small>${inLearning ? esc(learningContextLabel()) : T("Ajuda em toda a Damlu", "Help throughout Damlu") + " · " + esc(area)}</small></div>
          <button class="lina-widget-close" type="button" data-action="close-lina" aria-label="${T("Fechar conversa", "Close conversation")}">×</button>
        </div>
        ${contextHint}
        <div class="chat-history" id="chat-history" role="log" aria-label="${T("Histórico da conversa", "Conversation history")}" aria-busy="${state.chatLoading}">${messages}</div>
        <p class="lina-chat-status" role="status">${state.chatLoading ? T("Lina está escrevendo…", "Lina is typing…") : ""}</p>
        ${inSession ? `<button type="button" class="learn-text-button lina-context-tip" data-action="learning-chat-hint">${hasLearningFeedback() ? T("Explicar a resposta", "Explain the answer") : T("Dica para esta etapa", "Tip for this step")}</button>` : ""}
        ${state.chatError ? `<div class="lina-widget-error action-blocked" role="alert">${esc(state.chatError)}</div>` : ""}
        ${state.voiceError ? `<div id="lina-voice-error" class="lina-widget-error action-blocked" role="alert">${esc(state.voiceError)} ${esc(state.voiceDiagnostic)}</div>` : ""}
        <div id="lina-chat-input-row" class="chat-input-row">
          <label class="sr-only" for="chat-input">${T("Mensagem para Lina", "Message to Lina")}</label>
          <textarea class="chat-input" id="chat-input" aria-describedby="${state.voiceError ? "lina-voice-error" : ""}" rows="1" maxlength="500" placeholder="${inLearning ? T("Pergunte sobre esta etapa…", "Ask about this step…") : T("Pergunte sobre a Damlu…", "Ask about Damlu…")}">${esc(state.chatInput)}</textarea>
          ${school ? "" : `<button class="chat-btn chat-btn--mic" type="button" data-action="dictate-chat" title="${T("Ditar", "Dictate")}" aria-label="${T("Ditar mensagem", "Dictate message")}">🎤</button>`}
          <button class="chat-btn chat-btn--send" type="button" data-action="send-chat" ${state.chatLoading ? "disabled" : ""} title="${T("Enviar", "Send")}" aria-label="${T("Enviar mensagem", "Send message")}">↑</button>
        </div>
        ${school ? "" : `<div class="lina-widget-footer">
          ${inLearning ? "" : `<button class="btn outline" type="button" data-action="lina-tour">${T("Conhecer a Damlu", "Tour Damlu")}</button>`}
          <button class="btn outline" type="button" data-action="start-vapi" ${state.voiceStatus === "connecting" || state.voiceStatus === "live" ? "disabled" : ""}>${state.voiceStatus === "connecting" ? T("Conectando…", "Connecting…") : T("Conversar por voz", "Voice conversation")}</button>
        </div>`}
      </div>

      <div id="lina-speech-bubble" class="lina-speech-bubble" ${!inSession && !state.widgetOpen && hint && (state.companionOpen || hint.reveal) ? "" : "hidden"}>
        <div class="lina-speech-head"><b>Lina · ${esc(area)}</b><button type="button" class="lina-hint-dismiss" data-action="lina-dismiss-context">${T("Dispensar", "Dismiss")}</button></div>
        <p role="status">${hint ? esc(hint.message) : ""}</p>
        ${hint?.reveal ? `<button type="button" class="lina-hint-open" data-action="open-lina">${T("Pedir ajuda à Lina", "Ask Lina for help")}</button>` : ""}
      </div>

      <div id="lina-companion-bar" class="lina-companion-bar">
        <button type="button" class="lina-portrait-button" data-key="lina-dock-trigger" data-action="${inSession ? "open-lina" : "toggle-lina-menu"}" aria-controls="${inSession ? "lina-chat-panel" : "lina-companion-options"}" aria-expanded="${inSession ? state.widgetOpen : state.companionOpen}"
          aria-label="${inSession ? T("Pedir dica à Lina", "Ask Lina for a tip") : state.companionOpen ? T("Recolher opções da Lina", "Collapse Lina options") : T("Mostrar opções da Lina", "Show Lina options")}">
          <span id="lina-companion-portrait" class="lina-portrait" data-preserve-dom aria-hidden="true">
            <img src="${image("ola")}" alt="">
          </span><span class="lina-hidden-label" aria-hidden="true">L</span>
        </button>
        <div id="lina-companion-options" class="lina-companion-card" ${state.companionOpen && !inSession ? "" : "hidden"}>
          <div class="lina-companion-meta">
            <strong>Lina</strong>
            <span class="lina-status-pill" role="status">${status[animation] ?? status.idle}</span>
          </div>
          <div class="lina-companion-actions">
            <button type="button" class="lina-chip lina-chip--primary" data-action="open-lina" aria-controls="lina-chat-panel" aria-expanded="${state.widgetOpen}">${T("Abrir chat", "Open chat")}</button>
            ${school ? "" : `<button type="button" class="lina-chip" data-action="open-lina-voice" ${state.voiceStatus === "connecting" || state.voiceStatus === "live" ? "disabled" : ""}>${T("Iniciar voz", "Start voice")}</button>`}
            <button type="button" class="lina-chip lina-chip--ghost" data-action="pause-lina" aria-pressed="${paused}" ${hidden ? "hidden" : ""}>${T("Pausar animação", "Pause animation")}</button>
            <button type="button" class="lina-chip lina-chip--ghost" data-action="hide-lina" aria-pressed="${hidden}">${T("Ocultar Lina", "Hide Lina")}</button>
          </div>
        </div>
      </div>
    </aside>`;
  }

  function currentStep(record) {
    if (state.feedback) return state.feedback;
    if (state.retryPoint !== null) return { phase: "review", index: state.retryPoint };
    const phase = lessonPhase(record);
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
    if (step.phase === "learn") return `<h3 id="education-step-title" tabindex="-1">${T("A Lina explica", "Lina explains")}</h3>
      <p>${esc(data.intro)}</p><p class="trail-example">${esc(data.analogy)} ${esc(data.example)}</p>
      ${record.pre.missing.length ? `<h4>${T("Vamos focar nestes pontos", "Let's focus on these points")}</h4><ul class="trail-points">${renderConceptHelp(lesson, record.pre.missing)}</ul>` : ""}
      ${lesson.id === "record" && effectiveProfile() !== "teen" ? `<p class="callout">${institutionalRisk()}</p>` : ""}
      ${sessionFooter(sessionAction("to-post", T("Praticar agora", "Practice now")) +
        sessionAction("speak-lesson", T("Ouvir explicação", "Listen to the explanation"), { outline: true }))}`;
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
    const phases = {
      pre: T("Antes da lição", "Before the lesson"), learn: T("Explicação", "Explanation"), post: T("Depois da explicação", "After the explanation"),
      practice: T(`Exercício ${step.index + 1} de 2`, `Exercise ${step.index + 1} of 2`),
      challenge: T("Desafio final", "Final challenge"), review: T("Revisão guiada", "Guided review"), summary: T("Lição concluída", "Lesson complete")
    };
    const milestone = { pre: 0, learn: 1, post: 2, practice: 3 + (step.index ?? 0), challenge: 5, review: 5, summary: 6 }[step.phase];
    return `<div class="learn-lesson-screen learn-session" data-audience="${effectiveProfile()}">
      <section class="trail-lesson" aria-labelledby="education-lesson-title">
        <header class="learn-session-header"><button type="button" class="learn-text-button learn-lesson-back" data-action="back-learning-map"><span aria-hidden="true">←</span> ${T("Trilha", "Path")}</button>
          <div><div class="trail-lesson-top"><span>${T(`Lição ${order.indexOf(lesson.id) + 1} de ${order.length}`, `Lesson ${order.indexOf(lesson.id) + 1} of ${order.length}`)}</span><span>${phases[step.phase]}</span></div>
          <progress class="trail-progress" max="6" value="${milestone}" aria-label="${T("Progresso da lição", "Lesson progress")}"></progress></div></header>
        <h1 id="education-lesson-title" class="learn-session-topic" tabindex="-1">${data.title}</h1>
        <div class="trail-step" data-key="${lesson.id}:${step.phase}:${step.index ?? ""}">${renderStep(lesson, data, record, step)}</div>
        ${study.lessonNotebook(lesson.id)}
        ${trail.storageUnavailable() ? `<p class="trail-note" role="status">${T("O progresso ficará disponível enquanto esta página estiver aberta.", "Your progress is available while this page stays open.")}</p>` : ""}
      </section>
    </div>`;
  }

  let chatTrigger = null;
  let voiceTrigger = null;
  function clearChatReply() {
    clearTimeout(chatReplyTimer);
    chatReplyTimer = null;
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
    state.companionOpen = !inLearningSession();
    state.widgetOpen = true;
    if (!state.chatStarted) initChat();
    redraw();
    (inLearningSession() ? $('[data-action="learning-chat-hint"]') : $("#chat-input"))?.focus({ preventScroll: true });
  }

  function showLessonStep() {
    shell();
    if (!state.feedback) window.scrollTo({ top: 0, behavior: "instant" });
    ($("#education-answer-feedback") ?? $("#education-step-title") ?? $("#education-lesson-title"))?.focus({ preventScroll: true });
  }

  function clearLessonFeedback() {
    state.feedback = null;
    state.retryPoint = null;
  }

  function goToLesson(id) {
    if (!trail.select(id)) return;
    study.clearView();
    state.lessonOpen = true;
    clearLessonFeedback();
    shell();
    window.scrollTo({ top: 0, behavior: "instant" });
    $("#education-lesson-title")?.focus({ preventScroll: true });
  }

  function showMap(focusId) {
    study.clearView();
    study.stopFocus();
    state.lessonOpen = false;
    state.choosingAudience = false;
    state.progressOpen = false;
    state.showPlacementResult = false;
    state.widgetOpen = false;
    state.companionOpen = false;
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
    if (state.feedback || phase === "learn" || phase === "summary") return;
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
    if (action === "toggle-lina-menu") {
      state.companionOpen = !state.companionOpen;
      if (!state.companionOpen && state.widgetOpen) closeChat();
      else paintWidget();
      return;
    }
    if (action === "choose-learning-audience") {
      trail.setAudience(el.dataset.audience);
      if (schoolChat() && (state.voiceStatus === "live" || state.voiceStatus === "connecting")) stopVapi();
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
    if (action === "pause-lina" || action === "hide-lina") {
      const next = action === "pause-lina" ? "paused" : "hidden";
      state.presence = state.presence === next ? "active" : next;
      paintWidget();
      return;
    }
    if (action === "lina-tour") {
      sendChatMessage(T("Lina, me explique tudo sobre a aplicação", "Lina, tell me everything about the app"));
      return;
    }
    if (action === "tour-area") {
      const area = linaAreas.find(area => area[0] === el.dataset.area);
      if (area) sendChatMessage(el.textContent, area, el.dataset.locale);
      return;
    }
    if (action === "open-lina" || action === "open-lina-voice") {
      openChat(el);
      if (action === "open-lina-voice") startVapi(el);
      return;
    }
    if (action === "close-lina") {
      closeChat();
      return;
    }
    if (action === "learning-chat-hint") {
      sendChatMessage(hasLearningFeedback() ? T("Por que essa é a resposta?", "Why is that the answer?")
        : T("Me dê uma dica sobre esta pergunta.", "Give me a hint about this question."));
      return;
    }
    if (action === "send-chat") { sendChatMessage($("#chat-input")?.value || state.chatInput); return; }
    if (action === "dictate-chat") {
      if (schoolChat()) return;
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) { toast(T("Ditado indisponível neste navegador. Digite sua mensagem.", "Dictation unavailable. Type your message.")); return; }
      const recognition = new Recognition();
      recognition.lang = app.lang === "pt" ? "pt-BR" : "en-US";
      recognition.interimResults = false;
      recognition.onresult = event => sendChatMessage(event.results[0][0].transcript);
      recognition.onerror = () => toast(T("Não consegui transcrever. Digite sua mensagem.", "Could not transcribe. Type your message."));
      recognition.onstart = () => { state.dictating = true; paintWidget(); };
      recognition.onend = () => { state.dictating = false; paintWidget(); };
      recognition.start(); return;
    }
    if (action === "share-achievement") {
      navigator.clipboard?.writeText(T("Damlu · Concluí minha trilha de aprendizado com a Lina!", "Damlu · I completed my learning path with Lina!"))
        .then(() => toast(T("Conquista copiada.", "Achievement copied.")), () => toast(T("Cópia indisponível.", "Copy unavailable.")));
      return;
    }
    if (el.dataset.lesson !== undefined) { goToLesson(el.dataset.lesson); return; }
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
    if (action === "start-vapi") {
      startVapi(el);
      return;
    }
    if (action === "stop-vapi") {
      stopVapi();
      return;
    }
    if (action === "speak-lesson") {
      if (!("speechSynthesis" in window)) {
        toast(T("Áudio indisponível neste navegador.", "Audio unavailable in this browser."));
        return;
      }
      speechSynthesis.cancel();
      const lesson = selectedLesson();
      const l = contentFor(lesson);
      const focus = trail.lesson(lesson.id).pre?.missing ?? [];
      const support = focus.map(index => learningText(lessonExercises[lesson.id].points[index].explanations));
      const utterance = new SpeechSynthesisUtterance([l.title, l.intro, l.analogy, l.example, ...support].join(". "));
      utterance.lang = app.lang === "pt" ? "pt-BR" : "en-US";
      speechSynthesis.speak(utterance);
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
    if (e.key === "Escape" && (state.companionOpen || state.widgetOpen) && !$("dialog[open]") && e.target.closest?.("#lina-widget")) {
      e.preventDefault();
      if (!state.widgetOpen) state.companionOpen = false;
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
    study.onChange(event);
    if (event.target.matches('.learn-session .trail-question input[type="radio"]')) syncExerciseConfirmation();
  }

  function onLeave() {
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

  return { render, renderWidget, getAreaGuide, openChat, onClick, onChange, onLeave, learningProgress,
    afterRender: syncExerciseConfirmation, focusActive: study.focusActive, inLearningSession };
}
