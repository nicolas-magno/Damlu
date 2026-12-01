# Laboratório defensivo da Damlu

O serviço de referência usa exclusivamente IPv4 loopback, banco SQLite em memória e registros fictícios. Execute `node --test security-lab/*.test.mjs` na raiz com Node 22. Os testes verificam propriedades dos controles com poucas requisições locais.

| Risco de referência | Gravidade indicativa | Condição de exposição | Impacto potencial | Controle verificado |
| --- | --- | --- | --- | --- |
| Injeção de query (SQLi) | Crítica | Valores externos alteram a estrutura da consulta | Leitura ou alteração de dados conforme os privilégios do banco | SQL fixo com parâmetros vinculados, incluindo nomes com apóstrofo |
| XSS refletido | Alta | Entrada interpretada como HTML executável em resposta | Execução no navegador no contexto da origem | Resposta em texto, `nosniff` e política restritiva de conteúdo |
| IDOR | Alta | O aplicativo aceita uma referência de objeto sem conferir o titular | Acesso entre contas | Escopo de titular na consulta e resposta 404 para objeto fora do escopo |
| Segredo fixo no código | Alta | Credencial compartilhada é distribuída junto à aplicação | Acesso indevido com os privilégios da credencial | Credenciais injetadas no processo, distintas, sem valor padrão e armazenadas como hash em memória |
| Sessão fraca e ausência de cota | Alta | Sessões sem expiração ou tentativas sem limite | Uso prolongado de credencial exposta e perda de disponibilidade | Credenciais aleatórias com expiração, janela deslizante e resposta 429 com `Retry-After` |

As gravidades orientam prioridades para um cenário hipotético. Uma pontuação CVSS exigiria um alvo, impactos e condições de exploração confirmados. [Especificação CVSS v4.0](https://www.first.org/cvss/v4.0/specification-document).

Controles de referência. [Consultas parametrizadas](https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html), [prevenção de XSS](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html), [autorização por objeto](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html).

## Roteiro de resposta

Os eventos do servidor incluem horário, pseudônimo rotativo por processo, categoria, código HTTP e referência da fonte quando aplicável. Por resposta, o registro exclui texto da pergunta, endereço IP bruto, cookies e credenciais. A triagem agrupa uma janela de cinco minutos por pseudônimo e registra um alerta quando há três abstenções, duas tentativas de alterar instruções ou três respostas 429. Segurança revisa contexto, identifica falsos positivos e registra a decisão no protocolo.

Em instalações com proxy reverso, configure `DAMLU_TRUSTED_PROXY_IP` com o endereço exato do proxy e faça o proxy sobrescrever `X-Forwarded-For` com o IP do cliente. Para encaminhar a identidade ao orquestrador em loopback, injete o mesmo segredo `DAMLU_ASSISTANT_PROXY_KEY` nos processos Node e Python. Os limites e lotes de triagem são locais a cada processo.

O registro assinado carrega somente os endereços de teste confirmados pela configuração. Adicione variáveis de contrato quando existirem implantações reconhecidas e regenere com `npm run prepare:trust`. A chave privada fica no ambiente local e o navegador usa uma âncora pública separada da lista assinada.

Para publicar um registro de endereços oficiais, forneça um manifesto JSON com `version`, `issuedAt`, `expiresAt` e `addresses`. Cada endereço exige `address`, `chainId`, `purpose` e uma `source` HTTPS. Execute `node scripts/build-trust-registry.mjs --official-addresses caminho/manifesto.json` após conferir manualmente a titularidade e a implantação. O gerador rejeita datas, endereços e fontes inválidos; o verificador exige a assinatura e a rede informada. A lista padrão continua sendo uma demonstração fictícia.

Os testes de integração em `security-lab/availability.test.mjs`, `http.test.mjs`, `registry.test.mjs` e `ui.browser.mjs` usam somente servidor local, dados fictícios e limites pequenos. A configuração `DAMLU_API_RATE_LIMIT` e `DAMLU_API_RATE_WINDOW_MS` permite reproduzir a cota em uma cópia isolada.
