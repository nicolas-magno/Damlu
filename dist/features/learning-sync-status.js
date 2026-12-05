import { coachTopics } from "../learning-coach-content.js";

export function renderLearningSync(sync, T, esc) {
  if (!sync) return "";
  const { phase, conflicts } = sync.status();
  const label = path => {
    const parts = path.split(".");
    const topic = parts.find(part => Object.hasOwn(coachTopics, part));
    return [parts.includes("teen") ? T("Adolescente", "Teen") : T("Adulto", "Adult"),
      parts.includes("notes") ? T("Caderno", "Notebook") : T("Progresso", "Progress"), topic ? T(...coachTopics[topic].title) : ""].filter(Boolean).join(" · ");
  };
  const describe = value => typeof value === "string" ? value : value == null ? T("Sem registro", "No record")
    : typeof value === "boolean" ? value ? T("Acerto", "Correct") : T("Ponto para revisar", "Needs review")
      : Array.isArray(value) ? T(`${value.length} itens registrados`, `${value.length} recorded items`) : T("Registro de aprendizado atualizado", "Updated learning record");
  const messages = {
    loading: T("Buscando seu aprendizado…", "Loading your learning…"),
    saving: T("Salvando na sua conta…", "Saving to your account…"),
    saved: T("Progresso e caderno salvos na sua conta.", "Progress and notebook saved to your account."),
    "signed-out": T("Sua sessão terminou. Entre novamente para sincronizar; as alterações deste dispositivo foram mantidas.", "Your session ended. Sign in again to sync; this device's changes were kept."),
    offline: T("Sem sincronização. Suas alterações ficam neste dispositivo; tente salvar novamente.", "Sync unavailable. Changes stay on this device; try saving again."),
    conflict: T("Você alterou o mesmo conteúdo em dois dispositivos. Escolha qual alteração manter; as demais serão combinadas.", "The same content changed on two devices. Choose which edit to keep; unrelated edits will be combined.")
  };
  return `<div class="learn-sync" data-phase="${phase}"><p role="status">${messages[phase]}</p>
    ${phase === "signed-out" ? `<a class="btn outline" href="#login">${T("Entrar novamente", "Sign in again")}</a>` : ""}
    ${phase === "offline" ? `<button class="learn-text-button" data-action="retry-learning-sync">${T("Tentar novamente", "Try again")}</button>` : ""}
    ${phase === "conflict" ? `<details><summary>${T("Comparar alterações", "Compare edits")}</summary><ul>${conflicts.map(item => `<li><strong>${esc(label(item.path))}</strong>
      <p>${T("Neste dispositivo", "This device")}: ${esc(describe(item.local))}</p><p>${T("Na conta", "Account")}: ${esc(describe(item.remote))}</p></li>`).join("")}</ul></details>
      <div class="button-row"><button class="btn outline" data-action="resolve-learning-sync" data-preference="local">${T("Manter alteração deste dispositivo", "Keep this device's edit")}</button>
      <button class="btn outline" data-action="resolve-learning-sync" data-preference="remote">${T("Manter alteração da conta", "Keep account edit")}</button></div>` : ""}</div>`;
}
