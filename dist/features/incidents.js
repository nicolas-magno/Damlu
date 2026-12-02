const element = (tag,text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};

const mode = {model:'Triagem por IA',pending:'Triagem em andamento',
  degraded:'Modelo indisponível. Triagem por regras.',deterministic:'Triagem por regras'};
const formatDate = new Intl.DateTimeFormat('pt-BR',{
  dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'
});

function renderAlert(alert) {
  const item = element('article');
  item.className = 'incident-alert';
  const source = mode[alert.status] ?? 'Triagem';
  item.append(element('h2',alert.title),element('p',source + (alert.model ? ' · '+alert.model : '')),
    element('p',formatDate.format(alert.at)),element('p',alert.summary));
  const guidance = element('dl');
  guidance.append(element('dt','Onde investigar'),element('dd',alert.investigation),
    element('dt','Ação imediata'),element('dd',alert.action));
  const evidence = element('details');
  evidence.append(element('summary','Consultar evidências ('+alert.evidence.length+')'));
  const rows = element('ol');
  for (const row of alert.evidence) {
    const line = element('li');
    line.append(element('strong',(row.route ?? row.scope)+' · HTTP '+row.httpStatus),
      element('span','Evento '+row.id),element('span','Requisição '+row.requestId),
      element('span',formatDate.format(row.at)+(row.synthetic ? ' · evento fictício' : '')));
    rows.append(line);
  }
  evidence.append(rows);
  item.append(guidance,evidence);
  return item;
}

export const incidentsPage = {
  render() {
    return `<main class="incident-page surface" lang="pt-BR">
      <a href="#compliance">Voltar a Documentos e ajuda</a>
      <h1>Incidentes de compliance</h1>
      <form id="incidents-access">
        <div class="field"><label for="incident-key">Chave de operador</label>
        <input id="incident-key" name="credential" type="password" autocomplete="off" required maxlength="120"></div>
        <div class="button-row"><button class="btn" type="submit">Ver incidentes</button>
        <button class="btn outline" type="button" id="incidents-reset" hidden>Encerrar acesso</button></div>
      </form>
      <p role="status" aria-atomic="true" id="incidents-status"></p>
      <div id="incidents-list"></div>
    </main>`;
  },
  bind(root) {
    const form = root.querySelector('#incidents-access');
    const field = form.elements.credential;
    const login = form.querySelector('button[type="submit"]');
    const reset = root.querySelector('#incidents-reset');
    const state = root.querySelector('#incidents-status');
    const list = root.querySelector('#incidents-list');
    const session = new AbortController();
    let key = null;
    const request = (path,credential,method='GET')=>fetch('/api/'+path,{
      method,headers:{Authorization:'Bearer '+credential},
      signal:AbortSignal.any([session.signal,AbortSignal.timeout(8000)])
    });
    const clear = () => {
      key = null;
      field.value = '';
      field.disabled = false;
      field.closest('.field').hidden = false;
      reset.hidden = true;
      login.textContent = 'Ver incidentes';
      state.textContent = '';
      list.replaceChildren();
    };
    reset.addEventListener('click',()=>{clear();field.focus();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const credential = key ?? field.value;
      login.disabled = true;
      state.textContent = 'Carregando incidentes…';
      try {
        if (!key) {
          const auth = await request('auth/incident-operator',credential,'POST');
          if (!auth.ok) throw auth.status;
        }
        const response = await request('incidents',credential);
        if (!response.ok) throw response.status;
        const {alerts} = await response.json();
        key = credential;
        const fromField = document.activeElement === field;
        field.value = '';
        field.disabled = true;
        field.closest('.field').hidden = true;
        reset.hidden = false;
        login.textContent = 'Atualizar incidentes';
        list.replaceChildren(...alerts.map(renderAlert));
        state.textContent = alerts.length === 1 ? '1 alerta disponível.' : alerts.length
          ? `${alerts.length} alertas disponíveis.` : 'Nenhum incidente registrado.';
        login.disabled = false;
        if (fromField) login.focus();
      } catch (error) {
        if (error === 403) clear();
        state.textContent = error === 403 ? 'Chave de operador inválida.' : error === 429
          ? 'Limite atingido. Aguarde antes de tentar novamente.' : 'Consulta indisponível. Tente novamente.';
      } finally {
        login.disabled = false;
      }
    });
    return ()=>{session.abort();key=null;};
  }
};
