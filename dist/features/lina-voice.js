import { sendLinaVoicePage, startLinaSession } from "../vapi-session.js";
import { voiceFailureMessage } from "../voice-errors.js";

export function createLinaVoice({ T, onUpdate, loadClient = () => import("../vapi-sdk.js") }) {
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
  }

  function syncPage(current) {
    if (!current.connected || !current.page || current.lastPage === current.page) return;
    try {
      sendLinaVoicePage(current.client, current.page, current.locale);
      current.lastPage = current.page;
    } catch { /* The provider may have closed the connection during navigation. */ }
  }

  function setPage(page) {
    if (!session) return;
    session.page = page;
    syncPage(session);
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

    const current = { locale, page: context?.page, lastPage: context?.page, connected: false };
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
        current.connected = true;
        syncPage(current);
        update("listening");
      }));
      client.on("call-end", whileActive(() => stop()));
      client.on("speech-start", whileActive(() => update("speaking")));
      client.on("speech-end", whileActive(() => update("listening")));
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

  return { start, stop, setPage, active: () => session !== null, phase: () => phase, error: () => error };
}
