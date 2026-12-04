import {isPolicyQuestion} from '../policy-engine.js';
import { linaTrailName } from "../education-copy.js";
import Vapi from "../vapi-sdk.js";
import { updateFragment } from "../render-fragment.js";
import { evaluateConcept, quizBank, quizProgress, projectDiversification, loadDiversificationProjection } from "../learning.js";
import { createVoiceLearning, ingestVoiceTranscript } from "../voice-learning.js";
import { startLinaSession } from "../vapi-session.js";
import { voiceFailureMessage, voiceFailureCode } from "../voice-errors.js";
import { assistantTurn, requestAssistant, localLinaAnswer, resolveLinaReply, linaAreas, linaAreaForQuestion, linaTourLocale } from "../groq-chat.js";

export function createEducationPage({ app, $, T, fmt, image, heading, esc, toast, shell, paintWidget }) {
  const state = {
    profile: "adult",
    eduStage: "pre",
    mode: "chat",
    widgetOpen: false,
    companionOpen: false,
    investorAnswers: {},
    detectedProfile: null,
    chatHistory: [],
    chatInput: "",
    chatComposing: false,
    chatLoading: false,
    chatError: "",
    chatStarted: false,
    currentConcept: "cota",
    conceptProgress: {},
    attempts: {},
    observations: {},
    quizAnswers: {},
    quizScore: 0, quizTotal: 10, quizCompleted: false, mastered: 0,
    lesson: 0,
    pre: {},
    post: {},
    explanations: {},
    feedback: "",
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
    { id: "cota", icon: "◈", pt: { title: "O que é uma cota?", intro: "Uma cota representa uma fração de participação em um fundo ou estrutura. Os direitos exatos dependem dos documentos do produto.", analogy: "Pense em uma pizza dividida em fatias: a cota é sua fatia, mas o cardápio de regras diz o que cada fatia permite.", example: "Se um fundo emite 100 cotas e você tem 2, possui 2 cotas; isso não garante 2% de lucro.", question: "Explique com suas palavras o que uma cota representa e o que ela não garante.", help: "Uma cota é participação; não é promessa de retorno.", keywords: ["particip", "parte", "fatia", "fundo", "lucro", "retorno"] }, en: { title: "What is a share?", intro: "A share represents a portion of a fund or structure. Its exact rights depend on the product documents.", analogy: "Think of a pizza cut into slices: the share is your slice, while the rulebook explains what that slice allows.", example: "If a fund has 100 shares and you hold 2, you own 2 shares; this does not guarantee a profit.", question: "In your own words, what does a share represent and what does it not guarantee?", help: "A share means participation; it is not a promise of returns.", keywords: ["part", "share", "fund", "profit", "return"] } },
    { id: "token", icon: "◇", pt: { title: "O que é tokenização?", intro: "Tokenização é representar um direito ou registro com um token digital. O token não substitui os documentos e regras.", analogy: "É como um ingresso digital: o QR code ajuda a registrar e verificar, mas as condições do evento continuam valendo.", example: "Uma cota tokenizada pode ter transferência registrada na rede, mas pode estar sujeita a restrições.", question: "O que o token registra e o que ele não garante sozinho?", help: "O token registra; direitos e garantias dependem das regras.", keywords: ["registro", "digital", "direito", "garant", "regra", "documento"] }, en: { title: "What is tokenization?", intro: "Tokenization represents a right or record with a digital token. It does not replace the legal documents.", analogy: "Like a digital ticket: the QR code helps verify it, while the event rules still apply.", example: "A tokenized share can have transfers recorded on a network, subject to restrictions.", question: "What does a token record, and what can it not guarantee by itself?", help: "It records a claim; rights depend on the rules.", keywords: ["record", "digital", "right", "guarantee", "rule", "document"] } },
    { id: "wallet", icon: "▣", pt: { title: "Para que serve a carteira?", intro: "A carteira ajuda a controlar as chaves usadas para assinar ações sobre tokens. Ela não é o investimento em si.", analogy: "É como uma chave de acesso ao armário: guardar a chave é diferente de saber o valor do que está dentro.", example: "Você pode ver o token na carteira; uma transferência pode exigir elegibilidade e assinatura.", question: "Por que proteger a carteira e conferir o que você assina?", help: "A carteira controla assinaturas; nunca compartilhe chaves.", keywords: ["chave", "assin", "acesso", "proteg", "transfer"] }, en: { title: "What is a wallet for?", intro: "A wallet helps control the keys used to sign token actions. It is not the investment itself.", analogy: "Like a locker key: keeping the key safe differs from valuing what is inside.", example: "You may see a token in a wallet; a transfer can still require eligibility and a signature.", question: "Why should you protect the wallet and review what you sign?", help: "A wallet controls signatures; never share keys.", keywords: ["key", "sign", "access", "protect", "transfer"] } },
    { id: "record", icon: "▤", pt: { title: "O que o registro mostra?", intro: "O registro mostra eventos como emissão e transferência; ele não prova, sozinho, a qualidade do ativo.", analogy: "Como o rastreio de uma encomenda: indica por onde passou, mas não diz se o conteúdo está em bom estado.", example: "Um evento na rede pode mostrar uma transferência; o extrato e os documentos explicam o contexto.", question: "O que uma transação registrada prova e o que ainda precisa ser conferido?", help: "O registro comprova um evento; valor e direitos exigem outras fontes.", keywords: ["evento", "transfer", "prova", "confer", "document", "rede"] }, en: { title: "What does a record show?", intro: "A record shows events such as issuance and transfers; by itself it does not prove asset quality.", analogy: "Like parcel tracking: it shows where the parcel went, not whether its contents are sound.", example: "A network event may show a transfer; statements and documents add context.", question: "What does a recorded transaction prove, and what still needs checking?", help: "It proves an event; value and rights need other sources.", keywords: ["event", "transfer", "prove", "check", "document", "network"] } },
    { id: "risk", icon: "⚑", pt: { title: "Onde está o risco?", intro: "O valor pode cair por mudanças do ativo ou do câmbio. Também há risco de liquidez, contraparte e operação.", analogy: "Uma viagem com várias conexões: não basta olhar o destino; cada etapa pode atrasar ou falhar.", example: "Dividir recursos entre moedas e ativos reduz concentração, mas não elimina perdas.", question: "Cite dois riscos e explique por que diversificar pode ajudar sem garantir lucro.", help: "Ativo, câmbio, liquidez e operação podem causar perda.", keywords: ["perd", "câmbio", "ativo", "divers", "garant", "liquid"] }, en: { title: "Where is the risk?", intro: "Value can fall because of the asset or FX. There are also liquidity, counterparty and operational risks.", analogy: "A trip with connections: each leg can be delayed even if the destination looks good.", example: "Splitting across currencies and assets reduces concentration, but cannot remove losses.", question: "Name two risks and explain why diversification can help without guaranteeing a profit.", help: "Asset, FX, liquidity and operations can cause loss.", keywords: ["loss", "fx", "asset", "divers", "guarantee", "liquid"] } }
  ];
  const schoolLessons = {
    cota: [
      ["Uma cota é uma parte de um investimento coletivo. As regras dizem o que quem tem essa parte pode fazer.", "A share is one part of a pooled investment. The rules describe what each holder can do."],
      ["Imagine a turma juntando dinheiro para uma feira de ciências e anotando em partes quanto cada grupo colocou.", "Imagine your class pooling money for a science fair and recording each group's contribution in portions."],
      ["Se o projeto tiver 20 partes e seu grupo ficar com duas, vocês têm duas partes; o resultado da feira ainda pode dar prejuízo.", "If the project has 20 parts and your group holds two, you have two portions; the fair can still lose money."],
      ["Se seu grupo tem duas partes, o que isso representa? Por que isso não garante lucro?", "If your group holds two portions, what does that mean? Why does it not guarantee a profit?"]
    ],
    token: [
      ["Um token pode ser um registro digital de um direito, como uma cota. As regras desse direito ficam nos documentos.", "A token can be a digital record of a right, such as a share. Documents set out the rules for that right."],
      ["Pense no QR code do campeonato da escola. Ele identifica sua inscrição, e a escola define quem pode jogar.", "Think of a QR code for the school tournament. It identifies your entry, and the school sets the eligibility rules."],
      ["A escola pode registrar a troca de titular no sistema e ainda pedir autorização para aceitar a mudança.", "The school may record a change of participant in its system and still require permission for the change."],
      ["O que o registro digital da inscrição mostra? Onde você confere se pode transferi-la?", "What does the digital entry record show? Where would you check whether you can transfer it?"]
    ],
    wallet: [
      ["Na carteira digital, as chaves permitem assinar ações com tokens. Quem tem sua chave pode agir em seu nome.", "A digital wallet uses keys to sign token actions. Anyone with your key can act in your name."],
      ["Pense na senha da plataforma da escola: alguém com sua senha pode enviar mensagens como se fosse você.", "Think of your school portal password: someone with it can send messages as you."],
      ["Se um link no grupo da turma pedir a chave da carteira para liberar um prêmio, feche o link e confira o canal oficial.", "If a class group link asks for your wallet key to unlock a prize, close it and check the official channel."],
      ["O que alguém pode fazer com sua chave? O que você deve conferir antes de assinar?", "What can someone do with your key? What should you check before signing?"]
    ],
    record: [
      ["A rede guarda o histórico de emissão e transferências do token. Os documentos explicam os direitos e como cobrar a empresa emissora.", "The network records issuance and transfers. Documents explain your rights and how to make a claim against the issuer."],
      ["O recibo da rifa do grêmio mostra que você pagou. Se o grêmio cancelar a rifa, são as regras que dizem como pedir o dinheiro de volta.", "Your student council raffle receipt shows you paid. If the raffle is cancelled, its rules explain how to request a refund."],
      ["Se a empresa que emitiu a cota fechar, o registro pode continuar na rede. Receber dinheiro depende das regras, dos bens disponíveis e do processo aplicável.", "If the share issuer shuts down, the record can remain on the network. Recovering money depends on the rules, available assets and the applicable process."],
      ["Se a empresa emissora fechar, o que fica na rede? Onde você verifica se ainda pode receber algo?", "If the issuer shuts down, what stays on the network? Where would you check whether you could recover anything?"]
    ],
    risk: [
      ["O valor pode cair, o dólar pode mudar e pode faltar comprador quando você quiser vender.", "The value can fall, the exchange rate can move and there may be no buyer when you want to sell."],
      ["Se o grêmio compra só um tipo de lanche para a feira e ninguém quer esse lanche, todo o dinheiro depende daquela venda.", "If the student council buys just one kind of snack for the fair and no one wants it, all the money depends on that sale."],
      ["Comprar dois tipos de lanche reduz a dependência de um só. Se chover e a feira esvaziar, os dois podem encalhar.", "Buying two kinds of snacks spreads the risk. If rain keeps people away, both can still go unsold."],
      ["Que dois problemas podem gerar prejuízo? Como dividir recursos ajuda, e em que situação ainda pode haver perda?", "What two problems can cause a loss? How can splitting resources help, and when could you still lose money?"]
    ]
  };
  const institutionalRisk = () => T(
    "Risco institucional: se a empresa emissora deixar de existir, o histórico do token pode continuar disponível na rede. O registro comprova eventos. A possibilidade de exercer seus direitos ou recuperar valores depende dos documentos do produto, dos ativos disponíveis e do processo aplicável.",
    "Issuer risk: if the issuer shuts down, the token history can remain available on the network. The record proves events. Exercising your rights or recovering money depends on the product documents, available assets and the applicable process."
  );
  const concepts = lessons.map(l => l.id);
  const profileNames = () => ({ adult: T("Adulto iniciante", "First-time adult"), teen: T("Adolescente de escola pública", "Public school teen"), parent: T("Responsável familiar", "Parent or guardian") });
  const effectiveProfile = () => state.detectedProfile || state.profile;
  const contentFor = lesson => {
    const data = lesson[app.lang];
    if (effectiveProfile() !== "teen") return data;
    const [intro, analogy, example, question] = schoolLessons[lesson.id].map(pair => T(...pair));
    return { ...data, intro, analogy, example, question };
  };
  const assessment = () => {
    const answers = Object.values(state.investorAnswers);
    if (answers.length < 3) return null;
    const total = answers.reduce((sum, value) => sum + value, 0);
    if (state.investorAnswers.loss === 0 || total <= 2) return {
      label: T("Conservador", "Conservative"), first: "risk",
      recommendation: T("Comece por perdas e liquidez. Pense em quando vai precisar do dinheiro antes de comparar moedas.", "Start with losses and liquidity. Consider when you need the money before comparing currencies.")
    };
    if (total >= 5 && state.investorAnswers.horizon === 2) return {
      label: T("Arrojado", "Growth-oriented"), first: "record",
      recommendation: T("Comece pelo risco da emissora. Depois compare como uma queda do ativo pode se somar a uma queda cambial.", "Start with issuer risk. Then consider how asset and currency losses can compound.")
    };
    return {
      label: T("Moderado", "Moderate"), first: "cota",
      recommendation: T("Comece pelos direitos da cota. Pense em como dividir recursos entre ativos e moedas altera o risco.", "Start with share rights. Consider how spreading money across assets and currencies changes risk.")
    };
  };
  function lessonOrder() {
    const first = concepts.indexOf(assessment()?.first);
    const order = concepts.map((_, index) => index);
    if (first > 0) order.unshift(...order.splice(first, 1));
    return order;
  }
  const redraw = () => shell();
  const scrollChat = () => setTimeout(() => { const el = $("#chat-history"); if (el) el.scrollTop = el.scrollHeight; }, 0);
  const nextPending = () => concepts.find(c => state.conceptProgress[c] !== "understood");
  let chatReplyTimer = null;

  function recordAssessment(concept, text, locale = app.lang) {
    const assessment = evaluateConcept(concept, text, locale);
    const attempts = state.attempts[concept] || { count: 0, misses: 0, first: null, latest: null };
    attempts.count++;
    attempts.first ??= assessment.score;
    attempts.latest = assessment.score;
    attempts.misses = assessment.score >= 70 ? 0 : attempts.misses + 1;
    state.attempts[concept] = attempts;
    state.conceptProgress[concept] = assessment.score >= 70 ? "understood" : attempts.misses >= 2 ? "review" : "in_progress";
    state.currentConcept = nextPending() || concept;
    if (assessment.score >= 70 && state.currentConcept !== concept) state.conceptProgress[state.currentConcept] = "in_progress";
    return assessment;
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
    const followingTour = state.chatHistory.some(message => message.tour);
    const policyQuestion = !tourLocale && !selectedArea && (app.page === "compliance" || isPolicyQuestion(text));
    const area = selectedArea || (!policyQuestion && followingTour ? linaAreaForQuestion(text) : null);
    const lang = selectedLocale || tourLocale || (area && followingTour ? state.chatHistory.findLast(message => message.tour).lang : null)
      || (/\b(the|and|share|wallet|risk|fund|loss|how|what)\b/i.test(text) && !/\b(uma|cota|risco|carteira|fundo)\b/i.test(text) ? "en" : app.lang);
    if (/\b(?:sou adolescente|i am a teenager|i'm a teenager)\b/i.test(text)) state.detectedProfile = "teen";
    if (/\b(?:sou (?:pai|mãe|responsável familiar)|i am a parent|i'm a parent)\b/i.test(text)) state.detectedProfile = "parent";
    state.chatHistory.push({ role: "user", content: text });
    state.chatError = "";
    if (tourLocale || area) {
      const content = area ? area[lang === "en" ? 4 : 3] : localLinaAnswer(text, app.page, lang, state.chatHistory.slice(-8));
      state.chatHistory.push({ role: "assistant", content, lang, tour: Boolean(tourLocale), page: area?.[0] });
    } else {
      state.chatLoading = true;
      redraw(); scrollChat();
      const screen = app.page;
      const history = state.chatHistory.slice(-8);
      const concept = state.mode === "lessons" ? lessons[state.lesson].id : state.currentConcept;
      const fixture = screen === "statement" ? window.__damluStatementFixture : null;
      let turn;
      try {
        turn = await assistantTurn({screen, question:text, locale:lang,
          history: history.map(({ role, content }) => ({ role, content: String(content).slice(0, 500) })),
          context: { screen, data: screen === 'trust' ? { hasPreview: Boolean(window.__damluPreview) } : {} },
          preview:screen === "trust" ? window.__damluPreview : undefined,
          concept, audience:effectiveProfile(), observations:state.observations[concept] || [], ...fixture}, { withSource: true });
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

  function score(text, lesson) {
    return evaluateConcept(lesson.id, text, app.lang).score;
  }

  function learningMetrics() {
    const voice = state.voiceLearning.metrics;
    const needsReview = lessons.filter((l) => voice[l.id] && voice[l.id].status !== "understood");
    return `<div style="margin-top:17px"><b>${T("Métricas por lição", "Metrics by lesson")}</b><div class="table-wrap"><table class="data-table"><thead><tr><th>${T("Conceito", "Concept")}</th><th>${T("Antes", "Before")}</th><th>${T("Depois", "After")}</th><th>${T("Conversa", "Conversation")}</th></tr></thead><tbody>${lessons.map((l) => `<tr><td>${l[app.lang].title}</td><td>${state.pre[l.id] ?? "—"}${l.id in state.pre ? "%" : ""}</td><td>${state.post[l.id] ?? "—"}${l.id in state.post ? "%" : ""}</td><td>${voice[l.id] ? `${voice[l.id].score}% · ${voice[l.id].status === "understood" ? T("Compreendido", "Understood") : T("Revisar", "Review")}` : "—"}</td></tr>`).join("")}</tbody></table></div>${needsReview.length ? `<div class="result warn"><strong>${T("Conceitos para revisar na conversa", "Concepts to revisit in the conversation")}</strong><p>${needsReview.map((l) => l[app.lang].title).join(" · ")}</p></div>` : ""}<p class="tiny">${T("A avaliação usa apenas falas finais do usuário transcritas pela Vapi; é indicativa e pode errar.", "Assessment uses only final user speech transcribed by Vapi; it is indicative and may be wrong.")}</p></div>`;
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
          state.chatHistory.push({ role: message.role, content: state.voiceTranscript });
          const locale = message.role === "user" && linaTourLocale(state.voiceTranscript);
          if (locale) state.chatHistory.push({ role: "assistant", content: localLinaAnswer(state.voiceTranscript, app.page, locale), lang: locale, tour: true });
          state.chatHistory = state.chatHistory.slice(-40);
        }
        renderVoiceOverlay(); redraw(); scrollChat();
        return;
      }
      const updated = ingestVoiceTranscript(state.voiceLearning, message, app.lang);
      if (updated !== state.voiceLearning) {
        state.voiceLearning = updated;
        if (message?.role === "user") {
          state.voiceTranscript = updated.turns.at(-1)?.text || "";
          const turn = updated.turns.at(-1);
          if (turn) {
            const metric = updated.metrics[turn.concept];
            if (metric) {
              const previous = state.attempts[turn.concept];
              if (!previous || metric.score >= 70) recordAssessment(turn.concept, turn.text);
            }
          }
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
    state.voiceLearning = { ...state.voiceLearning, focus: state.mode === "lessons" ? lessons[state.lesson].id : state.currentConcept };
    voiceTrigger = trigger;
    state.voiceStatus = "connecting";
    state.voiceError = "";
    state.voiceDiagnostic = "";
    renderVoiceOverlay(); redraw();
    try {
      const context = state.widgetOpen ? { page: app.page, visibleText: "", structured: window.__linaContext } : null;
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
    const tabs = `<div class="tabs education-tabs" role="group" aria-label="${T("Modos de aprendizado", "Learning modes")}"><button class="tab ${state.mode !== "profile" ? "active" : ""}" type="button" data-action="mode-lessons" aria-pressed="${state.mode !== "profile"}">${T("Lições interativas", "Interactive lessons")}</button><button class="tab ${state.mode === "profile" ? "active" : ""}" type="button" data-action="mode-profile" aria-pressed="${state.mode === "profile"}">${T("Perfil de investidor", "Investor profile")}</button></div>`;
    const header = heading(T("EDUCAÇÃO", "LEARNING"), T(...linaTrailName), T("Aprenda cinco conceitos e converse com a Lina pelo botão no canto da tela.", "Learn five concepts and talk with Lina using the button in the corner."), "explicando");
    return `${header}<p class="pill">${state.mastered}/5 ${T("conceitos dominados", "concepts mastered")} · ${state.quizScore}/${state.quizTotal} ${T("acertos", "correct answers")}</p>${state.quizCompleted ? `<div class="surface lina-panel"><img src="${image("comemorando")}" alt="Lina"><div><h2>${T("Você sabe explicar uma cota tokenizada!", "You can explain a tokenized share!")}</h2><button class="btn" data-action="share-achievement">${T("Compartilhar conquista", "Share achievement")}</button></div></div>` : ""}${tabs}${state.mode === "profile" ? renderProfile() : renderLessons() + (concepts.every(c => c in state.post) ? renderCompletion() : "") + diversification()}`;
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

  function renderChatMessage(message) {
    const en = message.lang === "en";
    const label = en ? "Open screen" : "Abrir tela";
    const converter = message.page === "simulation";
    return `<div class="chat-bubble chat-bubble--${message.role === "assistant" ? "lina" : "user"}" ${message.lang ? `lang="${en ? "en" : "pt-BR"}"` : ""}>
      ${message.role === "assistant" ? `<img class="chat-bubble__avatar" src="${image("rosto")}" alt="">` : ""}
      <div><span>${esc(message.content)}</span>
      ${message.policy ? `<div class="lina-policy-sources">${(message.policy.evidence ?? []).map(source=>
        `<a href="#compliance/${esc(source.documentId)}?clause=${esc(source.item)}">${esc((en ? source.titleEn : source.title) + " v" + source.version + " §" + source.item)}</a>`).join("")}
        <a href="#compliance" data-page="compliance">${en ? "Documents and help" : "Documentos e ajuda"}</a></div>` : ""}
      ${message.source ? `<small class="source">${message.source === "groq" ? "Groq" : en ? "Local demo guide" : "Guia local da demonstração"}</small>` : ""}
      ${message.tour ? `<div class="lina-tour-areas" role="group" aria-label="${en ? "Explore an area" : "Explorar uma área"}">${linaAreas.map(([id, pt, eng]) =>
        `<button type="button" class="btn outline" data-action="tour-area" data-area="${id}" data-locale="${en ? "en" : "pt"}">${en ? eng : pt}</button>`).join("")}</div>` : ""}
      ${message.page ? `<a class="lina-tour-link" href="#${message.page}${converter ? "/cambio" : ""}" data-page="${message.page}" ${converter ? 'data-selection="cambio"' : ""}>${label} · ${linaAreas.find(area => area[0] === message.page)[en ? 2 : 1]}</a>` : ""}</div>
    </div>`;
  }

  function renderWidget(hint, area, guiding = false) {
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
    const messages = state.chatHistory.map(renderChatMessage).join("");

    return `<aside id="lina-widget" class="lina-widget lina-companion ${state.widgetOpen ? "lina-widget--open" : ""}" aria-label="${T("Ajuda da Lina", "Lina help")}" data-presence="${state.presence}" data-animation="${animation}">
      <div id="lina-chat-panel" class="lina-widget-panel" role="dialog" aria-label="${T("Converse com a Lina", "Talk with Lina")}" ${state.widgetOpen ? "" : "hidden"}>
        <div class="lina-widget-header">
          <span class="lina-header-dot" aria-hidden="true"></span>
          <div><strong>Lina</strong><small>${T("Ajuda em toda a Damlu", "Help throughout Damlu")} · ${esc(area)}</small></div>
          <button class="lina-widget-close" type="button" data-action="close-lina" aria-label="${T("Fechar conversa", "Close conversation")}">×</button>
        </div>
        ${contextHint}
        <div class="chat-history" id="chat-history" role="log" aria-label="${T("Histórico da conversa", "Conversation history")}" aria-busy="${state.chatLoading}">${messages}</div>
        <p class="lina-chat-status" role="status">${state.chatLoading ? T("Lina está escrevendo…", "Lina is typing…") : ""}</p>
        ${state.chatError ? `<div class="lina-widget-error action-blocked" role="alert">${esc(state.chatError)}</div>` : ""}
        ${state.voiceError ? `<div id="lina-voice-error" class="lina-widget-error action-blocked" role="alert">${esc(state.voiceError)} ${esc(state.voiceDiagnostic)}</div>` : ""}
        <div id="lina-chat-input-row" class="chat-input-row">
          <label class="sr-only" for="chat-input">${T("Mensagem para Lina", "Message to Lina")}</label>
          <textarea class="chat-input" id="chat-input" aria-describedby="${state.voiceError ? "lina-voice-error" : ""}" rows="1" maxlength="500" placeholder="${T("Pergunte sobre a Damlu…", "Ask about Damlu…")}">${esc(state.chatInput)}</textarea>
          <button class="chat-btn chat-btn--mic" type="button" data-action="dictate-chat" title="${T("Ditar", "Dictate")}" aria-label="${T("Ditar mensagem", "Dictate message")}">🎤</button>
          <button class="chat-btn chat-btn--send" type="button" data-action="send-chat" ${state.chatLoading ? "disabled" : ""} title="${T("Enviar", "Send")}" aria-label="${T("Enviar mensagem", "Send message")}">↑</button>
        </div>
        <div class="lina-widget-footer">
          <button class="btn outline" type="button" data-action="lina-tour">${T("Conhecer a Damlu", "Tour Damlu")}</button>
          <button class="btn outline" type="button" data-action="start-vapi" ${state.voiceStatus === "connecting" || state.voiceStatus === "live" ? "disabled" : ""}>${state.voiceStatus === "connecting" ? T("Conectando…", "Connecting…") : T("Conversar por voz", "Voice conversation")}</button>
        </div>
      </div>

      <div id="lina-speech-bubble" class="lina-speech-bubble" ${!state.widgetOpen && hint && (state.companionOpen || hint.reveal) ? "" : "hidden"}>
        <div class="lina-speech-head"><b>Lina · ${esc(area)}</b><button type="button" class="lina-hint-dismiss" data-action="lina-dismiss-context">${T("Dispensar", "Dismiss")}</button></div>
        <p role="status">${hint ? esc(hint.message) : ""}</p>
        ${hint?.reveal ? `<button type="button" class="lina-hint-open" data-action="open-lina">${T("Pedir ajuda à Lina", "Ask Lina for help")}</button>` : ""}
      </div>

      <div id="lina-companion-bar" class="lina-companion-bar">
        <button type="button" class="lina-portrait-button" data-action="toggle-lina-menu" aria-controls="lina-companion-options" aria-expanded="${state.companionOpen}"
          aria-label="${state.companionOpen ? T("Recolher opções da Lina", "Collapse Lina options") : T("Mostrar opções da Lina", "Show Lina options")}">
          <span id="lina-companion-portrait" class="lina-portrait" data-preserve-dom aria-hidden="true">
            <img src="${image("ola")}" alt="">
          </span><span class="lina-hidden-label" aria-hidden="true">L</span>
        </button>
        <div id="lina-companion-options" class="lina-companion-card" ${state.companionOpen ? "" : "hidden"}>
          <div class="lina-companion-meta">
            <strong>Lina</strong>
            <span class="lina-status-pill" role="status">${status[animation] ?? status.idle}</span>
          </div>
          <div class="lina-companion-actions">
            <button type="button" class="lina-chip lina-chip--primary" data-action="open-lina" aria-controls="lina-chat-panel" aria-expanded="${state.widgetOpen}">${T("Abrir chat", "Open chat")}</button>
            <button type="button" class="lina-chip" data-action="open-lina-voice" ${state.voiceStatus === "connecting" || state.voiceStatus === "live" ? "disabled" : ""}>${T("Iniciar voz", "Start voice")}</button>
            <button type="button" class="lina-chip lina-chip--ghost" data-action="pause-lina" aria-pressed="${paused}" ${hidden ? "hidden" : ""}>${T("Pausar animação", "Pause animation")}</button>
            <button type="button" class="lina-chip lina-chip--ghost" data-action="hide-lina" aria-pressed="${hidden}">${T("Ocultar Lina", "Hide Lina")}</button>
          </div>
        </div>
      </div>
    </aside>`;
  }

  function renderCompletion() {
    const profile = effectiveProfile();
    const message = profile === "teen" ? T("Você já consegue explicar estes conceitos com suas palavras.", "You can now explain these concepts in your own words.") : profile === "parent" ? T("Você já tem perguntas melhores para avaliar direitos, custos e riscos.", "You now have better questions for checking rights, costs and risks.") : T("Você concluiu os cinco conceitos essenciais.", "You completed the five core concepts.");
    const rows = lessons.map(l => `<tr><td>${l[app.lang].title}</td><td>${state.pre[l.id] ?? state.attempts[l.id]?.first ?? "—"}%</td><td>${state.post[l.id] ?? state.attempts[l.id]?.latest ?? "—"}%</td></tr>`).join("");
    return `<div class="result" role="status"><h2>${T("Trilha concluída", "Trail complete")}</h2><p>${message}</p><div class="table-wrap"><table class="data-table"><thead><tr><th>${T("Conceito", "Concept")}</th><th>${T("Antes", "Before")}</th><th>${T("Depois", "After")}</th></tr></thead><tbody>${rows}</tbody></table></div><div class="button-row"><button class="btn outline" data-action="focus-chat">${T("Continuar conversando com a Lina", "Keep talking with Lina")}</button></div></div>`;
  }

  function renderProfile() {
    const questions = [
      ["loss", T("O que você faria se o valor investido caísse 10%?", "What would you do if your investment fell 10%?"), [
        T("Reduziria a exposição para evitar perdas maiores", "Reduce exposure to avoid larger losses"),
        T("Reavaliaria e aceitaria oscilações limitadas", "Reassess and accept limited swings"),
        T("Aceitaria oscilações grandes para manter o objetivo", "Accept significant swings to keep pursuing the goal")
      ]],
      ["horizon", T("Quando você pretende usar esse dinheiro?", "When will you need this money?"), [
        T("Em até um ano", "Within a year"), T("Entre um e cinco anos", "In one to five years"), T("Depois de cinco anos", "More than five years from now")
      ]],
      ["goal", T("Qual é seu principal objetivo?", "What is your primary goal?"), [
        T("Preservar o dinheiro para uma necessidade próxima", "Preserve the money for a near-term need"),
        T("Equilibrar estabilidade e crescimento", "Balance stability and growth"),
        T("Buscar crescimento aceitando mais risco de perda", "Pursue growth while accepting greater loss risk")
      ]]
    ];
    const result = assessment();
    return `<section class="surface"><h2>${T("Questionário de perfil de investidor", "Investor profile questionnaire")}</h2>
      <p>${T("Três respostas orientam a trilha de aprendizado. O perfil é educativo.", "Three answers guide your learning path. This profile is educational.")}</p>
      <div class="education-quiz investor-profile-questions">${questions.map(([id, question, choices]) =>
        `<fieldset><legend>${question}</legend>${choices.map((choice, index) =>
          `<label><input type="radio" name="investor-profile-${id}" value="${index}" ${state.investorAnswers[id] === index ? "checked" : ""}> ${choice}</label>`).join("")}</fieldset>`).join("")}</div>
      <p role="status">${result ? `<strong>${T("Seu perfil", "Your profile")} · ${result.label}</strong><br>${result.recommendation}` :
        T("Responda às três perguntas para ver seu perfil.", "Answer all three questions to see your profile.")}</p>
      ${result ? `<button type="button" class="btn" data-action="start-profile-trail">${T("Iniciar lição", "Start lesson")}</button>` : ""}
    </section>`;

  }

  let projection, loadingProjection = false;
  async function refreshProjection() {
    if (loadingProjection) return;
    loadingProjection = true;
    projection = await loadDiversificationProjection();
    loadingProjection = false;
    if (app.page === "education") redraw();
  }

  function diversification() {
    if (!projection) refreshProjection();
    const { real, dollar, mixed } = projection || projectDiversification();
    const ceiling = Math.max(real, dollar, mixed);
    const rows = [[T("Tudo em Real", "All BRL"), real], [T("Tudo em Dólar", "All USD"), dollar], [T("Diversificado (50/50)", "Diversified (50/50)"), mixed]];
    return `<section class="surface"><h2>${T("Simulador de Diversificação", "Diversification simulator")}</h2>
      <strong>${T("SIMULAÇÃO FICTÍCIA — não é previsão de rendimento", "FICTIONAL SIMULATION — not a return forecast")}</strong>
      <p>${T("Partimos de R$ 1.000. As barras mostram o poder de compra em reais após 10 anos, sem novos aportes nem rebalanceamento.", "We start with BRL 1,000. Bars show purchasing power in BRL after 10 years, without further deposits or rebalancing.")}</p>
      ${projection?.percentiles ? `<p>${T("Variação real da carteira 50/50 em 1.000 trajetórias", "Real change of the 50/50 portfolio across 1,000 paths")} · P10 ${fmt(projection.percentiles.p10)} · P50 ${fmt(projection.percentiles.p50)} · P90 ${fmt(projection.percentiles.p90)} · CVaR 95% ${fmt(projection.cvar95)} · ${esc(projection.sourceId)}</p>` : `<p>${T("Cenário local simplificado, inflação anual de 6%.", "Simplified local scenario, 6% annual inflation.")} · fx-demo-v1</p>`}
      ${rows.map(([label, value]) => `<p>${label} · <b>${fmt(value)}</b><span class="projection-bar" style="width:${100 * value / ceiling}%"></span></p>`).join("")}
      <div class="button-row"><button class="btn outline" data-action="compare-strategies">${T("Comparar com a Lina", "Compare with Lina")}</button>
      ${projection && !projection.percentiles ? `<button class="btn outline" data-action="retry-diversification" ${loadingProjection ? "disabled" : ""}>${T("Tentar simulação de Monte Carlo", "Retry Monte Carlo simulation")}</button>` : ""}</div></section>`;
  }

  function renderQuiz(id) {
    return `<section class="education-quiz"><h3>Quiz</h3>${quizBank[id].map((q, i) => {
      const selected = state.quizAnswers[id]?.[i];
      return `<fieldset><legend>${q[app.lang]}</legend>${q.options[app.lang].map((option, j) =>
        `<label><input type="radio" name="lesson-quiz-${i}" value="${j}" ${selected === j ? "checked" : ""}> ${option}</label>`).join("")}
        <small role="status">${selected === undefined ? "" : selected === q.correct ? T("✓ Correto", "✓ Correct") : T("Tente novamente", "Try again")}</small></fieldset>`;
    }).join("")}</section>`;
  }

  function renderExplanationComparison(lesson, data) {
    const attempt = state.explanations[lesson.id];
    if (!attempt?.initial) return "";
    return `<details id="lesson-explanations">
      <summary>${T("Comparar minhas explicações", "Compare my explanations")}</summary>
      <h3>${data.title}</h3>
      <dl>
        <dt>${T("Minha explicação inicial", "My initial explanation")}</dt><dd>${esc(attempt.initial)}</dd>
        <dt>${T("Minha explicação após a lição", "My explanation after the lesson")}</dt>
        <dd>${attempt.final ? esc(attempt.final) : T("Responda novamente após ler a lição.", "Answer again after reading the lesson.")}</dd>
      </dl>
      <p><strong>${T("Em outras palavras", "In everyday terms")}</strong> · ${data.analogy}</p>
      ${lesson.id === "record" ? `<p>${institutionalRisk()}</p>` : ""}
    </details>`;
  }

  function renderLessons() {
    const lesson = lessons[state.lesson];
    const data = contentFor(lesson);
    const order = lessonOrder();
    const result = assessment();
    const completed = completedLessons();
    const stage = state.eduStage;
    const names = profileNames();
    return `<div class="split education-layout">
      <div class="surface">
        <div class="scenario-head"><span class="pill">${T("Lição", "Lesson")} ${order.indexOf(state.lesson) + 1} / 5</span><span class="tiny">${T("Meta: até 15 minutos", "Goal: within 15 minutes")}</span></div>
        <div class="progress" style="margin:13px 0 23px"><span style="width:${Math.max(7, completed / 5 * 100)}%"></span></div>
        <div class="tabs">${order.map(i => `<button class="tab ${i === state.lesson ? "active" : ""}" data-lesson="${i}">${lessons[i][app.lang].title}</button>`).join("")}</div>
        <div class="lesson-top"><span class="lesson-num">${lesson.icon}</span><div><div class="eyebrow">${stage === "pre" ? T("ANTES DA LIÇÃO", "BEFORE THE LESSON") : stage === "post" ? T("DEPOIS DA LIÇÃO", "AFTER THE LESSON") : T("EXPLICAÇÃO", "EXPLANATION")}</div><h2 id="education-lesson-title" tabindex="-1" style="font-size:1.8rem;margin:4px 0">${data.title}</h2></div></div>
        ${stage === "learn" || stage === "complete" ? `<p style="margin-top:22px">${data.intro}</p><div class="quote">“${data.analogy}”</div><p style="margin-top:17px"><b>${T("Exemplo:", "Example:")}</b> ${data.example}</p> ${lesson.id === "record" && effectiveProfile() !== "teen" ? `<div class="callout">${institutionalRisk()}</div>` : ""}
          ${effectiveProfile() === "parent" ? `<p class="callout">${T("Antes de decidir pela família, confira direitos, custos e riscos nos documentos.", "Before making a family decision, review rights, costs and risks in the documents.")}</p>` : ""}` : ""}
        ${stage === "pre" || stage === "post" ? `<div class="field"><label for="lesson-answer">${data.question}</label><textarea id="lesson-answer" placeholder="${T("Responda com suas palavras...", "Answer in your own words...")}"></textarea></div><div class="button-row"><button class="btn" data-action="check-lesson">${T("Verificar resposta", "Check answer")} ↗</button><button class="btn outline" data-action="dictate-answer">${T("Falar resposta", "Dictate answer")} ◉</button></div>` : ""}
        ${stage === "learn" ? `<div class="button-row"><button class="btn" data-action="to-post">${T("Agora quero explicar", "Let me explain it now")} ↗</button><button class="btn outline" data-action="open-lina-voice">${T("Ouvir e conversar com a Lina", "Listen and talk with Lina")}</button></div>` : ""}
        ${state.feedback ? `<div class="result ${state.feedback.startsWith("✓") ? "" : "warn"}" role="status">${esc(state.feedback)}</div>` : ""}
        ${renderExplanationComparison(lesson, data)}
        ${lesson.id in state.post ? renderQuiz(lesson.id) : ""}
        ${stage === "complete" ? `<div class="button-row"><button class="btn" data-action="next-lesson">${state.lesson === order.at(-1) ? T("Ver meu resultado", "See my results") : T("Próxima lição", "Next lesson")} ↗</button></div>` : ""}
      </div>
      <div>
        <div class="surface"><div class="eyebrow">${T("AJUSTE SUA EXPERIÊNCIA", "MAKE IT YOURS")}</div>
          <div class="field"><label for="profile">${T("Para quem a Lina está explicando?", "Who is Lina speaking to?")}</label><select id="profile"><option value="adult" ${state.profile === "adult" ? "selected" : ""}>${names.adult}</option><option value="teen" ${state.profile === "teen" ? "selected" : ""}>${names.teen}</option><option value="parent" ${state.profile === "parent" ? "selected" : ""}>${names.parent}</option></select></div>
          ${result ? `<p class="callout"><strong>${result.label}</strong><br>${result.recommendation}</p>` : ""}
          <div class="lina-panel"><img src="${image("pensando")}" alt="Lina"><div><b>${T("Seu mapa de compreensão", "Your learning map")}</b><p class="tiny">${T("Pré e pós avaliação por conceito. Revise o que ainda não ficou claro.", "Before/after checks by concept. Review what is not clear yet.")}</p></div></div>
          <div class="badge-list" style="margin-top:15px">${lessons.map((l) => `<span class="concept-badge ${state.post[l.id] >= 68 || state.voiceLearning.metrics[l.id]?.status === "understood" ? "good" : l.id in state.post || l.id in state.voiceLearning.metrics ? "review" : ""}">${l[app.lang].title} ${state.post[l.id] >= 68 || state.voiceLearning.metrics[l.id]?.status === "understood" ? "✓" : l.id in state.post || l.id in state.voiceLearning.metrics ? "↺" : "·"}</span>`).join("")}</div>
          ${state.voiceTranscript ? `<div class="result"><b>${T("Última fala transcrita", "Latest transcribed speech")}</b><p>${esc(state.voiceTranscript)}</p><button class="btn light" data-action="use-transcript">${T("Usar como resposta da lição", "Use as lesson answer")}</button></div>` : ""}
          ${learningMetrics()}
          <div class="tiny" style="margin-top:12px">${T("Avaliação automática demonstrativa por critérios de conceito e risco; confirme o resultado com pessoas.", "Demo automated assessment using concept and risk criteria; validate results with people.")}</div>
        </div>
        <div class="surface" style="margin-top:16px"><h3>${T("Diversificar muda o risco", "Diversification changes risk")}</h3><p>${T("Guardar tudo em uma moeda ou ativo concentra o resultado. Dividir pode reduzir a exposição a uma única queda, mas também pode perder valor.", "Holding everything in one currency or asset concentrates the outcome. Splitting can reduce exposure to a single drop, yet losses remain possible.")}</p><div class="flow-steps"><div class="flow-step"><b>100% BRL</b><small>${T("Risco concentrado no real", "Concentrated BRL risk")}</small></div><div class="flow-step"><b>100% USD</b><small>${T("Risco concentrado no dólar", "Concentrated USD risk")}</small></div><div class="flow-step"><b>50/50</b><small>${T("Risco distribuído, não eliminado", "Risk spread, not removed")}</small></div></div></div>
      </div>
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
    const trigger = state.companionOpen && chatTrigger?.getClientRects?.().length
      ? chatTrigger : $('[data-action="toggle-lina-menu"]');
    trigger?.focus();
    chatTrigger = null;
  }

  function openChat(trigger) {
    if (!state.widgetOpen) chatTrigger = trigger;
    state.companionOpen = state.widgetOpen = true;
    if (!state.chatStarted) initChat();
    redraw();
    $("#chat-input")?.focus();
  }

  async function onClick(el) {
    const action = el.dataset.action;
    if (action === "toggle-lina-menu") {
      state.companionOpen = !state.companionOpen;
      if (!state.companionOpen && state.widgetOpen) closeChat();
      else paintWidget();
      return;
    }
    if (action === "start-profile-trail") {
      state.mode = "lessons";
      state.lesson = lessonOrder()[0];
      state.eduStage = concepts[state.lesson] in state.pre ? "learn" : "pre";
      state.feedback = "";
      redraw();
      $("#education-lesson-title")?.focus();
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
    if (action?.startsWith("mode-")) { state.mode = action.slice(5); shell(); return; }
    if (action === "send-chat") { sendChatMessage($("#chat-input")?.value || state.chatInput); return; }
    if (action === "dictate-chat") {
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
    if (action === "retry-diversification") {
      el.disabled = true;
      refreshProjection();
      return;
    }
    if (action === "compare-strategies") {
      const low = projection?.percentiles?.p10;
      const high = projection?.percentiles?.p90;
      const range = Number.isFinite(low) && Number.isFinite(high);
      window.__lina.say("comparando",
        range ? `Em 1.000 trajetórias fictícias, a variação do poder de compra ficou entre ${fmt(low)} e ${fmt(high)} nos 80% centrais. Diversificar reduz a concentração, mas a carteira ainda pode perder valor.` : "Compare o poder de compra das três estratégias no cenário simplificado. Dividir entre moedas ainda envolve risco de perda.",
        range ? `In 1,000 fictional paths, the middle 80% of changes in purchasing power lie between ${fmt(low)} and ${fmt(high)}. Diversification reduces concentration and losses remain possible.` : "Compare purchasing power across the three strategies in the simplified scenario. Currency diversification still carries a risk of loss.");
      return;
    }
    if (action === "share-achievement") {
      navigator.clipboard?.writeText(T("SIMULAÇÃO Damlu · Dominei cinco conceitos e sei explicar uma cota tokenizada!", "Damlu SIMULATION · I mastered five concepts and can explain a tokenized share!"))
        .then(() => toast(T("Conquista copiada.", "Achievement copied.")), () => toast(T("Cópia indisponível.", "Copy unavailable.")));
      return;
    }
    if (action === "focus-chat") { openChat(el); return; }
    if (el.dataset.lesson !== void 0) {
      state.lesson = Number(el.dataset.lesson);
      state.eduStage = state.post[lessons[state.lesson].id] !== void 0 ? "learn" : state.pre[lessons[state.lesson].id] !== void 0 ? "learn" : "pre";
      state.feedback = "";
      shell();
      return;
    }
    if (action === "check-lesson") {
      const answer = $("#lesson-answer")?.value.trim();
      if (!answer) {
        toast(T("Escreva uma resposta primeiro.", "Write an answer first."));
        return;
      }
      const l = lessons[state.lesson];
      const stage = state.eduStage;
      if (stage !== "pre" && stage !== "post") return;
      let points, followup = "";
      el.disabled = true;
      try {
        const r = await requestAssistant({screen:"education", question:answer.slice(0,500), concept:l.id,
          locale:app.lang, audience:effectiveProfile(), exercise:true, observations:state.observations[l.id] || []});
        if (!Number.isFinite(r.mastery) || typeof r.observed !== "boolean") throw Error();
        if (state.eduStage !== stage || lessons[state.lesson] !== l || app.page !== "education") return;
        state.observations[l.id] = [...(state.observations[l.id] || []),r.observed].slice(-20);
        points = Math.round(r.mastery * 100);
        followup = r.claims.join(" ");
      } catch { points = score(answer, l); }
      finally { el.disabled = false; }
      if (state.eduStage !== stage || lessons[state.lesson] !== l || app.page !== "education") return;
      const explanations = state.explanations[l.id] ??= {};
      if (stage === "pre") {
        explanations.initial = answer;
        state.pre[l.id] = points;
        state.eduStage = "learn";
        state.feedback = T("Resposta inicial registrada. Leia a explicação e tente novamente.", "Initial answer recorded. Read the explanation and try again.");
      } else {
        explanations.final = answer;
        state.post[l.id] = points;
        state.eduStage = "complete";
        state.feedback = points >= 68 ? T(`✓ Você conectou ideias importantes. Antes: ${state.pre[l.id]}%, agora: ${points}%.`, `✓ You connected key ideas. Before: ${state.pre[l.id]}%, now: ${points}%.`) : T(`Vamos revisar: ${l.pt.help} Antes: ${state.pre[l.id]}%, agora: ${points}%.`, `Let's review: ${l.en.help} Before: ${state.pre[l.id]}%, now: ${points}%.`);
      }
      if (followup) state.feedback += " " + followup;
      shell();
      return;
    }
    if (action === "to-post") {
      state.eduStage = "post";
      state.feedback = "";
      shell();
      return;
    }
    if (action === "dictate-answer") {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) {
        toast(T("Ditado indisponível neste navegador. Digite sua resposta.", "Dictation unavailable in this browser. Type your answer."));
        return;
      }
      window.speechSynthesis?.cancel();
      const recognition = new Recognition();
      recognition.lang = app.lang === "pt" ? "pt-BR" : "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const input = $("#lesson-answer");
        if (input) input.value = event.results[0][0].transcript;
      };
      recognition.onerror = () => toast(T("Não consegui transcrever. Digite sua resposta.", "I could not transcribe. Type your answer."));
      recognition.start();
      return;
    }
    if (action === "use-transcript") {
      const input = $("#lesson-answer");
      if (input) input.value = state.voiceTranscript;
      else toast(T("Abra a pergunta da lição para usar a transcrição.", "Open the lesson question to use the transcript."));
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
    if (action === "next-lesson") {
      const order = lessonOrder();
      const next = order[order.indexOf(state.lesson) + 1];
      if (next !== undefined) {
        state.lesson = next;
        state.eduStage = state.pre[lessons[state.lesson].id] !== void 0 ? "learn" : "pre";
        state.feedback = "";
        shell();
      } else {
        state.lesson = order[0];
        state.eduStage = "learn";
        state.feedback = T("Trilha concluída. Revise os conceitos marcados com ↺.", "Trail completed. Review concepts marked ↺.");
        shell();
        toast(T("Trilha concluída", "Trail complete"));
      }
      return;
    }
    if (action === "speak-lesson") {
      if (!("speechSynthesis" in window)) {
        toast(T("Áudio indisponível neste navegador.", "Audio unavailable in this browser."));
        return;
      }
      speechSynthesis.cancel();
      const l = contentFor(lessons[state.lesson]);
      const utterance = new SpeechSynthesisUtterance(`${l.title}. ${l.intro} ${l.analogy}`);
      utterance.lang = app.lang === "pt" ? "pt-BR" : "en-US";
      speechSynthesis.speak(utterance);
      return;
    }
  }

  function onChange(e) {
    if (e.target.name?.startsWith("lesson-quiz-")) {
      const id = lessons[state.lesson].id;
      const index = Number(e.target.name.split("-").at(-1));
      const choice = Number(e.target.value);
      (state.quizAnswers[id] ??= [])[index] = choice;
      Object.assign(state, quizProgress(state.quizAnswers));
      const correct = choice === quizBank[id][index].correct;
      state.observations[id] = [...(state.observations[id] || []),correct].slice(-20);
      const hints = {
        cota: ["Pense numa horta coletiva: ter uma parte não garante a colheita.", "Think of a shared garden: owning a plot cannot guarantee a harvest."],
        token: ["Eu comparo o token a um crachá. Ele identifica você, mas o regulamento define o acesso.", "Think of a badge. It identifies you, while the rules define access."],
        wallet: ["Pense numa assinatura em branco. Quem tem sua chave pode assinar por você.", "Think of a blank signature. Whoever has your key can sign for you."],
        record: ["Eu comparo o registro a um recibo: ele mostra a entrega, mas não avalia a mercadoria.", "Think of a receipt: it records delivery without assessing the goods."],
        risk: ["Imagine duas plantações diferentes atingidas pela mesma seca.", "Imagine two different crops hit by the same drought."]
      };
      shell();
      document.querySelector(`input[name="lesson-quiz-${index}"]:checked`)?.focus();
      window.__lina.say(correct ? "comemorando" : "pensando", ...(correct ? ["Exato! Você pegou o conceito!", "Exactly! You got the concept!"] : hints[id]));
      return;
    }
    if (e.target.name?.startsWith("investor-profile-")) {
      state.investorAnswers[e.target.name.slice("investor-profile-".length)] = Number(e.target.value);
      redraw();
      return;
    }
    if (e.target.id === "profile") {
      state.profile = e.target.value;
      state.detectedProfile = null;
      shell();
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
    if (e.key === "Escape" && state.companionOpen && !$("dialog[open]") && e.target.closest?.("#lina-widget")) {
      e.preventDefault();
      if (!state.widgetOpen) state.companionOpen = false;
      closeChat();
      return;
    }
    if (e.target.id !== "chat-input" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault(); sendChatMessage(e.target.value);
  });

  function completedLessons() {
    return (new Set([...Object.keys(state.post), ...Object.keys(state.voiceLearning.metrics), ...concepts.filter(c => state.conceptProgress[c] === "understood")])).size;
  }
  return { render, renderWidget, getAreaGuide, openChat, onClick, onChange, completedLessons };
}
