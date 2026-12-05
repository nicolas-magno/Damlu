import {evaluateConcept} from './learning.js';
import {buildLinaSystemPrompt,buildLinaAppPrompt,GROQ_MODEL} from './groq-chat.js';

export const voiceConcepts=['cota','token','wallet','record','risk'];
const names={pt:{cota:'cota',token:'tokenização',wallet:'carteira',record:'registro',risk:'risco'},en:{cota:'share',token:'tokenization',wallet:'wallet',record:'record',risk:'risk'}};
export function voiceAssistantOverrides(locale='pt',profile='adult',focus='cota',conversationHistory=[],appContext=null){
  const lang=locale==='en'?'en':'pt';
  const topic=names[lang][focus]||names[lang].cota;
  const prompt=appContext
    ? buildLinaAppPrompt(locale,appContext.page,appContext.visibleText,conversationHistory,appContext.structured)
    : buildLinaSystemPrompt(profile,locale,focus,conversationHistory,
      lang==='pt'?'Fale com voz feminina e natural. Comece perguntando o que a pessoa já sabe.':'Speak with a natural feminine voice. Start by asking what the person already knows.');
  return {
    firstMessage:appContext
      ? (lang==='pt'?'Oi, eu sou a Lina. Pode perguntar sobre qualquer parte da Damlu. Como posso ajudar?':'Hi, I am Lina. Ask me about any part of Damlu. How can I help?')
      : lang==='pt'?`Oi, eu sou a Lina. Vou aprender com você enquanto conversamos. O que você já entende por ${topic}?`:`Hi, I'm Lina. We'll learn together as we talk. What do you already understand about ${topic}?`,
    firstMessageMode:'assistant-speaks-first',
    model:{provider:'groq',model:GROQ_MODEL,maxTokens:2048,messages:[{role:'system',content:prompt + (lang === 'pt'
      ? '\nCanal atual: chamada de voz iniciada pela pessoa. Você recebe a transcrição do que ela fala durante esta chamada, sem escuta fora da sessão. Responda em português do Brasil a perguntas em português. Em falas curtas, ambíguas ou com termos estrangeiros misturados, mantenha o português. Use termos naturais como cota, carteira e taxa de câmbio. Se uma palavra transcrita mudar o sentido da pergunta e o contexto não esclarecer, confirme o termo antes de explicar. Responda para ser ouvida: até três frases curtas em texto simples, sem asteriscos ou marcações, e conclua a explicação antes de oferecer o próximo passo. Explique siglas na fala: diga imposto sobre operações financeiras para IOF e dólares para USD.'
      : '\nCurrent channel: a voice call started by the user. You receive speech transcripts during this call, without listening outside the session. Reply in the language of the latest clearly understood question. If the caller asks in Portuguese, reply entirely in Brazilian Portuguese, even if the screen or previous turns are in English. Speak in up to three short plain-text sentences without asterisks or Markdown, and complete the explanation before offering a next step.')}]},
    voice:{provider:'vapi',voiceId:'Clara',version:2,language:lang==='pt'?'pt-BR':'auto'},
    transcriber:{provider:'deepgram',model:'nova-3',language:lang==='pt'?'pt-BR':'multi',
      ...(lang==='pt'?{keyterm:['Damlu','cota de investimento','cota de um fundo','cotas','taxa de câmbio']}: {})}
  };
}

export function createVoiceLearning(focus='cota'){
  return {focus:voiceConcepts.includes(focus)?focus:'cota',turns:[],metrics:{},lastKey:''};
}

function questionFocus(text,locale){
  const lower=String(text||'').toLocaleLowerCase(locale==='en'?'en':'pt');
  const tail=lower.slice(Math.max(0,lower.lastIndexOf('?')-130));
  const patterns=locale==='en'
    ?[['token',/tokeniz|digital token/],['wallet',/wallet|private key/],['record',/record|transaction|on.chain/],['risk',/risk|diversif|loss|currency/],['cota',/share|fund/]]
    :[['token',/tokeniza|token digital/],['wallet',/carteira|chave privada/],['record',/registro|transa[cç][aã]o|rede/],['risk',/risco|diversif|perda|c[aâ]mbio/],['cota',/cota|fundo/]];
  return patterns.find(([,pattern])=>pattern.test(tail))?.[0]||null;
}

export function ingestVoiceTranscript(current,message,locale='pt'){
  if(message?.type!=='transcript'||message.transcriptType!=='final')return current;
  const text=String(message.transcript||'').trim().slice(0,1200);
  if(!text)return current;
  const role=message.role;
  if(role==='assistant'){
    const focus=questionFocus(text,locale);
    return focus?{...current,focus}:current;
  }
  if(role!=='user')return current;
  const key=`${current.focus}:${text}`;
  if(key===current.lastKey)return current;
  const concept=current.focus;
  const assessment=evaluateConcept(concept,text,locale);
  const previous=current.metrics[concept];
  const metric=!previous||assessment.score>=previous.score||assessment.status==='review'&&assessment.score===0?{...assessment,excerpt:text}:previous;
  return {...current,lastKey:key,turns:[...current.turns,{concept,text}].slice(-30),metrics:{...current.metrics,[concept]:metric}};
}
