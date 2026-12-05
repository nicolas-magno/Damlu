# Cartório Digital · Desafios 6 e 9

A demonstração registra um plano versionado, acompanha a habilitação de cada beneficiário e grava a saída de uma posição fictícia. O titular pode editar o rascunho durante o processo. O caso usa a versão publicada na abertura. Uma nova versão pode ser publicada após revogação, desde que ainda não tenha havido execução.

| Estado | Condição para avançar |
| --- | --- |
| Plano publicado | A soma dos percentuais é 100%. A estrutura comunica o evento e registra o canal de contato. |
| Convite e evidências | O beneficiário confirma o contato e envia os comprovantes simulados. O revisor confere atestado de óbito, identidade e biometria simulada. |
| Confirmações | Dois guardiões ativos distintos confirmam a mesma rodada. A substituição exige dois votos dos guardiões não substituídos e reinicia a habilitação das parcelas em aberto. |
| Parecer e decisão | O motor lê os países da estrutura, do titular e do beneficiário. A revisão humana decide com justificativa. O parecer pode aprovar, pedir documentos ou bloquear o recebimento direto. Menores são encaminhados para análise com representação legal. |
| Contestação | Uma aprovação abre prazo fictício de 30 dias. Uma contestação suspende a saída e, se encerrada pelo revisor, reabre o prazo. A revogação do titular encerra o caso e bloqueia saídas futuras. |
| Saída | O beneficiário escolhe receber as cotas ou resgatar com a penalidade de 2% do cenário de saída antecipada do Desafio 9. O recibo atualiza a carteira ou o saldo da conta fictícia. |

O servidor grava cada transição com participante, data, versão da regra e resultado. As operações passam pela mesma fila de persistência, e a chave de idempotência impede a repetição da saída. Cada participante recebe somente os dados permitidos pelo seu papel. A comunicação, os documentos e a biometria têm dados simulados.

Para acrescentar um país, inclua sua regra em `dist/fixtures/regras-jurisdicoes.json`, incremente a versão e reinicie o serviço. Casos novos leem a nova versão. Casos existentes mantêm o conjunto de regras vinculado na abertura. A presença de um país na configuração indica cobertura da demonstração.

Em um caso real, a lei aplicável, a habilitação dos herdeiros, os poderes do representante do menor, os tributos, a custódia e a execução da decisão dependem das autoridades, da estrutura responsável e de profissionais habilitados.
