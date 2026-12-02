# Cartório Digital e limites da sucessão simulada

O Cartório Digital demonstra o [desafio 06 do Hacklab GLina](https://www.hacklabglina.com/#cartorio-digital). O plano, os requerimentos, o livro fictício e a auditoria são compartilhados entre as contas da demo e persistidos no servidor Node. A tela de simulação anterior continua disponível para contas comuns.

## Rodar a demonstração

Use um arquivo de dados novo para cada ensaio. O relógio de demonstração permite avançar o prazo com a conta de revisão. Com `DAMLU_PUBLIC_ORIGIN` configurada, o avanço do relógio fica indisponível.

```bash
damlu_demo_dir=$(mktemp -d)
DAMLU_DATA_FILE="$damlu_demo_dir/state.json" DAMLU_SUCCESSION_DEMO_CLOCK=1 npm run serve
```

Abra **Planejar e proteger → Sucessão** ou [a tela local de sucessão](http://127.0.0.1:4173/#succession). Use perfis de navegador separados ou saia ao trocar de papel. Use apenas os e-mails fictícios a seguir. Se abrir muitas contas rapidamente a partir da mesma rede e o servidor limitar as requisições, aguarde a janela indicada antes de tentar novamente.

| Papel | Contas fictícias |
| --- | --- |
| Titular | `titular-silva@damlu.example`, `titular-santos@damlu.example`, `titular-alemao@damlu.example` |
| Comunicação e atendimento da estrutura | `estrutura-cartorio@damlu.example` |
| Beneficiários Silva | `herdeira-ana@damlu.example`, `herdeiro-pedro@damlu.example` |
| Beneficiários Santos | `herdeiro-joao@damlu.example`, `herdeira-lucia@damlu.example`, `herdeiro-miguel@damlu.example` |
| Beneficiário do caso DE | `herdeiro-erik@damlu.example` |
| Beneficiário adicional de cada plano | `herdeiro-convidado-silva@damlu.example`, `herdeiro-convidado-santos@damlu.example`, `herdeiro-convidado-alemao@damlu.example` |
| Guardiões | `guardiao-1@damlu.example`, `guardiao-2@damlu.example`, `guardiao-3@damlu.example`. `guardiao-4@damlu.example` é a conta substituta. |
| Revisor | `revisor@damlu.example` |

1. Entre como titular Silva. Ajuste beneficiários, percentuais e instruções. A soma deve fechar em 100%. Salve e publique. Abra o histórico para conferir a versão.
2. Entre como estrutura, clique em **Atualizar casos** e **Comunicar óbito fictício**. A notificação aparece no portal do beneficiário vinculado, com protocolo e endereço de atendimento fictício. O exercício dispensa envio de e-mail.
3. Entre como Ana e Pedro, em sessões distintas. Atualize, abra cada requerimento e envie o atestado, documento de identidade, biometria simulada e evidências por país marcando o checklist.
4. Entre como revisor e confira as evidências básicas. Atualize as sessões de dois guardiões e registre uma confirmação com cada um para cada requerimento. Volte à revisão, confira o parecer e registre uma decisão fundamentada por beneficiário. Sem documentos exigidos ou com bloqueio por jurisdição, a aprovação direta é recusada.
5. A aprovação humana inicia 30 dias fictícios de contestação por requerimento. Com o relógio habilitado, a conta de revisão pode clicar em **Avançar prazo fictício**. Atualize a sessão de Ana e execute portabilidade. Atualize a de Pedro e execute resgate. Compare os comprovantes e a auditoria com a conta do titular.
6. Repita a abertura com Santos. No requerimento de Miguel, confira a exigência de representação legal e o bloqueio da execução direta. Em um caso aberto, registre contestação e confira a suspensão. O revisor pode encerrá-la com justificativa. Isso reinicia o prazo dos requerimentos aprovados ainda abertos. Explore o cenário de Erik para ver a regra fictícia que bloqueia o recebimento direto e encaminha para análise jurídica.

## Regras da simulação

- A estrutura está em KY. O parecer reúne as regras da estrutura, do titular e de cada beneficiário. Um país desconhecido exige revisão. Adicione países no JSON `dist/fixtures/regras-jurisdicoes.json` e incremente a versão; reinicie o servidor para aplicar a configuração a novos casos. Cada caso conserva a política do momento da sua abertura e registra os pareceres e decisões sucessivos. Cada regra admite até 12 identificadores distintos de documentos de cenário.
- O titular pode revogar a publicação antes do óbito fictício. A revogação de um caso bloqueia as parcelas restantes. Antes de qualquer saída, o titular pode revogar o caso, publicar nova versão e pedir uma nova comunicação à estrutura. As aprovações e os convites anteriores ficam associados ao caso original. Após uma saída, a posição daquele cenário não pode ser reaberta, e os comprovantes permanecem auditáveis.
- A substituição de um guardião exige o consentimento separado dos dois guardiões que permanecem. Ao ativar a conta substituta, os votos e as revisões pendentes de execução precisam ser refeitos para a nova composição.
- Menoridade ou vedação ao recebimento direto bloqueiam só o requerimento afetado. Uma contestação aberta suspende o caso inteiro, preservando saídas já concluídas. A revisão humana pode aprovar, negar ou solicitar documentos nos limites do parecer.
- O saldo de abertura é de 100 cotas e 1.000 unidades monetárias fictícias por cenário, em EUR (Silva), BRL (Santos) ou USD (caso DE). As cotas e os valores são repartidos em centésimos; eventual resto fica na última parcela. A penalidade de 2% é arredondada para o centavo mais próximo. No cenário Silva, Ana recebe 60 cotas avaliadas em €600,00 pela portabilidade. No resgate de Pedro, 40 cotas dão baixa; o bruto é €400,00, a penalidade é €8,00 e o crédito fictício é €392,00.
- O livro e a auditoria acompanham o caso local, com IDs de comprovante e sem documentos reais. O fluxo é executável com um processo Node e arquivo de dados próprio. A integração patrimonial com o mercado secundário D09 fica como extensão.

## O que depende da lei e de profissionais

As contas demonstram papéis fictícios e a notificação fica no portal da demo. As evidências são flags de cenário. A habilitação real exige documentos autênticos, prova de identidade, identificação de representantes de menores, validação das regras aplicáveis, apuração de tributos e decisões de profissionais e autoridades competentes. Cadastro, quórum e parecer ajudam a organizar evidências e decisões. Portabilidade e resgate movimentam somente os saldos fictícios do caso.
