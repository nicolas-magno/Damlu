import { startLinaSession } from "../vapi-session.js";
import { voiceFailureMessage } from "../voice-errors.js";

export function createLinaVoice({ T, onUpdate, onMissionEnd = () => {}, loadClient = () => import("../vapi-sdk.js") }) {
  let session = null;
  let phase = "idle";
  let error = "";
  const quietStop = async client => {
    try { await client?.stop(); } catch { /* The call may already be closed. */ }
  };

  function update(next, message = "") {
    phase = next;
    error = message;
    onUpdate();
  }

  function stop(repaint = true) {
    const current = session;
    if (current) clearTimeout(current.timeout);
    session = null;
    void quietStop(current?.client);
    if (repaint) update("idle");
    else { phase = "idle"; error = ""; }
    if (current?.evidence?.length) onMissionEnd(current.evidence.join(" ").slice(-1200));
  }

  async function start({ locale, profile, concept, context }) {
    if (session) return;
    const config = window.DAMLU_VAPI;
    if (!config?.publicKey || !config?.assistantId) {
      update("error", T("A conversa por voz está indisponível nesta sessão. Você pode escrever no chat.", "Voice is unavailable in this session. You can type in the chat."));
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      update("error", T("Abra a Damlu em um endereço HTTPS para usar o microfone.", "Open Damlu on an HTTPS address to use the microphone."));
      return;
    }

    const current = {};
    session = current;
    const fail = failure => {
      if (session !== current) return;
      stop(false);
      update("error", voiceFailureMessage(failure, locale));
    };
    current.timeout = setTimeout(() => fail({ stage: "web-call-creation" }), 30_000);
    update("connecting");
    try {
      const { default: Vapi } = await loadClient();
      if (session !== current) return;
      const client = current.client = new Vapi(config.publicKey);
      const whileActive = callback => (...args) => { if (session === current) callback(...args); };
      client.on("call-start", whileActive(() => {
        clearTimeout(current.timeout);
        update("listening");
      }));
      client.on("call-end", whileActive(() => stop()));
      client.on("speech-start", whileActive(() => update("speaking")));
      client.on("speech-end", whileActive(() => update("listening")));
      if (context?.mission) {
        current.evidence = [];
        client.on("message", whileActive(message => {
          if (message?.type === "transcript" && message.transcriptType === "final" && message.role === "user" && typeof message.transcript === "string") {
            current.evidence = [...current.evidence, message.transcript.slice(0, 1200)].slice(-12);
          }
        }));
      }
      client.on("call-start-failed", fail);
      client.on("error", failure => {
        if (failure?.type !== "audio-processing-setup-error") fail(failure);
      });
      const call = await startLinaSession(client, config.assistantId, locale, profile, concept, [], context);
      if (session !== current) await quietStop(client);
      else if (!call && phase === "connecting") fail({ stage: "web-call-creation" });
    } catch (failure) {
      fail(failure);
    }
  }

  return { start, stop, phase: () => phase, error: () => error };
}
