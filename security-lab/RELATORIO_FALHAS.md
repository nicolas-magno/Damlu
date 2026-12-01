# Verificação defensiva local

## Matriz de controles

| Classe | Gravidade potencial | Validação executada | Resultado e alcance |
| --- | --- | --- | --- |
| Injeção de query | Alta | A fixture SQLite em memória usa parâmetros para inserir e consultar uma etiqueta com apóstrofo, ponto e vírgula e interrogação. O teste confere a correspondência exata e a quantidade de registros. | Entrada preservada como valor. O Core usa armazenamento em arquivo. O classificador do Core reconhece padrões específicos no caminho e em valores da query string de rotas cobertas. Seu teste unitário verifica classificação, sem executar consultas. |
| XSS | Alta | O Chrome abre um documento de compliance fornecido pela fixture de teste e inspeciona o DOM da interface. | A marcação HTML inofensiva aparece literalmente. O seletor do elemento e seu atributo sintético retornam zero ocorrências. |
| IDOR | Alta | Duas contas fictícias criam um pedido cada. As duas tentam ler o próprio pedido e o pedido da outra e consultam suas listas. | Cada conta recebe `200` para o próprio pedido, `404` para o pedido alheio e uma lista com seu pedido. A leitura sem sessão recebe `401`. |
| Segredos | Alta | O serviço recebe um segredo efêmero pela configuração. Foram testados configuração ausente ou curta no construtor, webhook sem assinatura, assinatura em formato inválido e assinatura válida produzida com outro segredo de teste. | Configurações inválidas são rejeitadas. Os webhooks recusados retornam `401` e deixam o pedido pendente. A assinatura correta é aceita. Os logs capturados ficaram livres dos valores dos segredos e das assinaturas usados no teste. |
| Sessão | Alta | O teste HTTP verifica cookie, token sintético inválido e logout. Um relógio controlado testa a expiração no limite de 24 horas. | Cookie com `HttpOnly`, `SameSite=Strict` e validade de 24 horas. Token inválido ou revogado recebe `401`. Revogar uma sessão preserva a outra. O servidor recusa o token no instante de expiração. |

A gravidade é qualitativa e descreve o impacto potencial se o controle falhar.

## Disponibilidade em loopback

O teste inicia o Core em uma porta efêmera de `127.0.0.1`, com diretório temporário e limite de duas requisições em janela de 2.000 ms. Envia chamadas de decodificação com a fixture local de transferência e consulta `/api/health` antes, durante e após o bloqueio. Uma chamada à rota limitada é feita depois do intervalo indicado em `Retry-After`.

O teto é de 6 s de medição, 10 requisições e 2 simultâneas. Timeout, latência acima de 500 ms ou resposta inesperada interrompem a sequência. Os percentis por posto mais próximo incluem as respostas de saúde, decodificação e bloqueio, com leitura do corpo. A espera de `Retry-After` entra na duração total, fora da latência das requisições. O `429` esperado é contabilizado separadamente dos erros inesperados.

Na execução de referência foram **7 requisições** em 3,224 s, com pico de 2 simultâneas. A latência foi **p50 de 20,70 ms** e **p95 de 131,10 ms**, com **0% de erros inesperados** e um `429` esperado com `Retry-After`. A saúde retornou `200` nas três fases. A decodificação voltou a responder `200` após a espera.

A amostra confirma o comportamento em loopback para essas rotas e esse volume. Capacidade de produção, latência externa e defesa contra DoS ficam fora da medição. Os limites e a triagem guardam estado por processo em memória. Atrás de um proxy reverso, múltiplos clientes podem compartilhar o endereço TCP visto pelo Core.

## Registro Ed25519

O registro publicado na branch contém identificadores fictícios. A documentação local de Sepolia descreve a carteira operadora e informa que o contrato ainda não foi implantado. A configuração local consultada não continha um endereço público validável para a carteira operadora, e o arquivo de metadados de implantação estava ausente.

Para concluir a inclusão, são necessários o endereço EVM, o `chainId`, a finalidade e uma fonte oficial que vincule os três dados para cada entrada. Para um contrato, a evidência deve confirmar a implantação e identificar o endereço e a transação na rede declarada. Uma referência ao explorador pode acompanhar a confirmação oficial. O manifesto também requer `version`, `issuedAt` e `expiresAt` em UTC, além de `addresses`, uma lista com os campos `address`, `chainId`, `purpose` e `source`.

Depois de conferir a evidência, use `npm run prepare:trust -- --official-addresses /caminho/manifesto.json` com a chave de assinatura aprovada. O gerador verifica a estrutura, assina a rede, a finalidade e a referência de fonte, e rejeita entradas duplicadas na mesma rede. A autoria da fonte é conferida antes da assinatura. A consulta por endereço oficial exige `chainId` explícito. O teste usa chaves efêmeras e confirma assinatura válida, alteração do payload, substituição da chave e expiração exata.

## Reproduzir

| Comando | Resultado |
| --- | --- |
| `npm test` | 99 passaram |
| `node --test security-lab/*.test.mjs` | 10 passaram |
| `node --test security-lab/ui.browser.mjs` | 1 passou |
| `python -m pytest -q` em `services/ai-orchestrator`, com os requisitos Python instalados no ambiente virtual | 30 passaram |

A fixture de SQLite usa `node:sqlite` do Node 22. Defina `DAMLU_CHROME` se o Chrome local estiver em outro caminho. O protocolo de revisão visto no Chrome é simulado e fica na sessão da página.
