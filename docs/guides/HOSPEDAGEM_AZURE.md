# Hospedagem da Damlu na Azure

A [demonstração pública](https://damlu.ddns.net/) usa Nginx para servir HTTPS e encaminhar as requisições ao Node em loopback. A conta, os pagamentos e as atividades usam dados de demonstração.

## Prepare uma versão

1. Instale as dependências com `npm ci` e execute `npm test` no commit que deseja publicar.
2. Em um diretório de preparação, configure os valores públicos de build e execute `npm run prepare:config`, seguido de `npm run build:voice`, `npm run build:lina`, `npm run build:landing`, `npm run build:market-admin` e `npm run build:testnet-market`.
3. Instale a versão em um diretório próprio. Inclua `dist/`, `server/`, `scripts/`, `artifacts/`, `node_modules/` e `package.json`. Mantenha `DAMLU_DATA_FILE` em um caminho gravável pelo serviço, fora do diretório da versão.
4. Configure o serviço Node com `DAMLU_PUBLIC_ORIGIN=https://damlu.ddns.net`, `DAMLU_TRUSTED_PROXY_IP=127.0.0.1` e a porta acordada com o Nginx. Use um usuário de serviço. Guarde `PIX_WEBHOOK_SECRET` e `DAMLU_ASSISTANT_PROXY_KEY` no arquivo de credenciais protegido do serviço.
5. Confirme `GET /api/health` por HTTPS e abra o painel no navegador antes de concluir a troca de versão. Em caso de falha, volte ao diretório da versão anterior e reinicie o serviço com a mesma configuração de persistência.

O Nginx deve sobrescrever `X-Forwarded-For` com o endereço do cliente e descartar o cabeçalho `Forwarded` recebido. Mantenha o Node em loopback e bloqueie o acesso público ao arquivo `.env`, dados e código do servidor.

## Habilite a ajuda contextual e as avaliações

Configure `DEEPSEEK_KEY` (ou `DEEPSEEK_API`) nas credenciais do serviço Node e reinicie o processo. Para o provedor alternativo, configure `GROQ_API` ou `GROQ_API_KEY` e autorize a saída HTTPS correspondente.

Se o serviço Node estiver restrito a loopback, execute [deepseek-egress-proxy.mjs](../../scripts/deepseek-egress-proxy.mjs) em uma unidade systemd separada com saída HTTPS. O proxy escuta em `127.0.0.1:8186` e só abre túneis para `api.deepseek.com:443`. Use uma versão do Node que ofereça `NODE_USE_ENV_PROXY`, como a 22.23, e defina no serviço da aplicação:

```ini
[Unit]
Wants=damlu-deepseek-proxy.service
After=damlu-deepseek-proxy.service

[Service]
Environment="NODE_USE_ENV_PROXY=1" "HTTPS_PROXY=http://127.0.0.1:8186" "NO_PROXY=localhost,127.0.0.1,::1"
```

Mantenha a restrição de loopback no serviço da aplicação. A porta do proxy é interna à VM e não precisa ser aberta no Azure.

## Habilite a voz no navegador

Configure `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID` e execute `npm run prepare:config` no build de cada versão. Essa etapa publica os dois valores em `dist/config.js`. O SDK usa a chave pública para iniciar a chamada. A chave privada do Vapi fica fora do build. No painel do Vapi, autorize a origem HTTPS do site e use uma chave pública compatível com os ajustes do assistente enviados pelo cliente.

No Nginx, permita o microfone para a própria origem com `Permissions-Policy: microphone=(self)`. Incorpore as seguintes origens às diretivas existentes de `Content-Security-Policy`:

| Diretiva | Origens adicionais |
| --- | --- |
| `script-src` | `https://c.daily.co` `https://c.dailywebrtc.com` `https://c.dailywebrtc.net` |
| `connect-src` | `https://api.vapi.ai` `https://*.daily.co` `wss://*.daily.co` `https://*.dailywebrtc.com` `wss://*.dailywebrtc.com` `https://*.dailywebrtc.net` `wss://*.dailywebrtc.net` |

O bundle configura o Daily com `avoidEval: true`, permitindo manter a política sem `unsafe-eval`. Se o Nginx definir a política, mantenha um único cabeçalho CSP efetivo para a página. Execute `nginx -t` antes de recarregar. O navegador estabelece as conexões de voz com os provedores. A VM não precisa de portas públicas adicionais para esse fluxo.

## Valide depois de publicar

1. Entre com uma conta fictícia e confira a saudação e uma resposta do chat.
2. Em **Aprender**, peça ajuda com uma tarefa e teste um feedback numérico e um escrito. Verifique se os valores e o enunciado correspondem à atividade aberta.
3. Inicie uma chamada, faça uma pergunta em português e navegue entre **Simulador** e **Aprender**. Recolha o painel e use **Encerrar chamada** junto ao avatar.
