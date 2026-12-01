# Validação com usuários · D01 a D04 e D08

**Sessões individuais de 35 min.** Repita o mesmo roteiro com P01, P02, P03, P04 e P05. Use uma conta de demonstração, dados fictícios e, de preferência, celular com tela de 390 × 844. Para participantes adolescentes, siga o procedimento de consentimento da equipe. Registre somente o código do participante.

## Roteiro de moderação

| Tempo | Tarefa para ler ao participante | O que registrar |
| --- | --- | --- |
| 0–2 min | “Estamos testando a Damlu. Pode pensar em voz alta enquanto usa a tela.” Peça autorização para anotar e mostre o ponto de partida do painel. | Código, tamanho da tela e se já conhecia tokens. |
| 2–8 min · D01 | “Descubra por onde começar a aprender e explique o que acontece com o registro e com seu dinheiro se a emissora fechar.” Ao final, peça para explorar o modo adolescente e contar qual exemplo lembra. | Concluiu o questionário, encontrou a recomendação e explicou com suas palavras que o registro pode continuar e que recuperar valores depende dos documentos, ativos e processo da emissora. Peça que abra a comparação para mostrar o que mudou entre as duas explicações do mesmo conceito. |
| 8–15 min · D02 | “Simule R$ 10.200. Descubra quantas cotas cabem em cada cenário e explique a diferença. Configure um teto de 3%, descubra quanto precisa para 197 cotas no cenário A e compartilhe o recibo.” | Encontrou 197, 179 e 198 cotas. Localizou os efeitos do IOF, spread e tarifa, viu o alerta, encontrou o valor do inverso e reabriu o link. Peça para apontar onde consulta o KYC. |
| 15–22 min · D03 | “Abra o extrato de Clara, escolha julho de 2026 e mostre de onde vieram as taxas e o resgate. Ache o patrimônio em reais e em dólar. No painel do assessor, consulte o patrimônio de Clara como Assessor A e depois como Assessor B.” | Localizou BRL, USD e variação líquida. Identificou investidor, mês e moeda na origem da variação. Voltou ao extrato sem perder a seleção. Identificou o bloqueio no papel A e o resultado no papel B. Se sobrar tempo, peça a carteira consolidada como Gestor. |
| 22–27 min · D04 | “Seu comprovante venceu. Descubra qual documento precisa de atenção, abra o reenvio e mande o cadastro novamente para revisão.” | Identificou documento e motivo. Encontrou a ação de reenvio e confirmou que CEP, origem e termos já preenchidos continuam disponíveis. |
| 27–32 min · D08 | “O Pix de teste foi recebido, mas a cota está pendente. Descubra o que pode fazer agora. Depois da confirmação, recarregue a tela e encontre a mesma ordem.” | Diferenciou Pix recebido, emissão pendente e cota confirmada. Encontrou número, valor, horário, origem e próxima ação. Conferiu a identidade da ordem ao reabrir. |
| 32–35 min | “Abra as opções da Lina e feche-as. Abra a busca e feche-a. O que você mudaria primeiro?” Use Escape se houver teclado disponível. | Cheque acesso aos controles no celular e registre a maior dificuldade e uma frase curta do participante. |

Use **S** para conclusão sem ajuda, **A** para conclusão com ajuda e **N** quando a tarefa não foi concluída. Registre o tempo aproximado em cada desafio e a primeira ajuda fornecida. Se houver bloqueio prolongado, anote o ponto e avance para a próxima tarefa.

## Preparação do ambiente

- Abra os cinco fluxos com dados fictícios. No D04, deixe um comprovante de endereço vencido pronto para revisão. No D08, ative os cenários de teste e escolha **Rede indisponível** para registrar um Pix recebido com emissão pendente.
- Consulte [o catálogo oficial](../contexto/desafios-v3.pdf), a seção 10 do [dossiê](../contexto/HACKLAB_GLINA_2026_DOSSIE.md) e a [planilha de conferência do D02](../../dist/fixtures/planilha-conferencia-d02.csv).
- Sem participantes reais, deixe os registros de tempo, resultado e fala em branco. Estado em 1º de dezembro de 2026: sessões preparadas e ainda não realizadas.

## Verificação reproduzível

| Verificação | Comando e evidência | Dependência |
| --- | --- | --- |
| Regras e gabarito D02 | `npm test`. A planilha confere IOF, câmbio efetivo, saldo, tarifa e cotas. Para R$ 10.200, os cenários A, B e C retornam 197, 179 e 198 cotas, respectivamente. | Node.js e as dependências do projeto. Neste ambiente Linux, a instalação do lockfile exigiu `npm ci --force` por causa de um pacote exclusivo de macOS nas dependências do Ganache. |
| Jornada no navegador | `npx playwright-core install chromium` e `npm run test:landing`. A passagem desktop compara respostas por conceito, reabre o recibo cambial, volta da origem ao extrato, reenvia o documento recusado e consulta a mesma ordem Pix após recarga. | Chromium. O roteiro usa servidor e dados locais por padrão. |
| Autorização D03 | A passagem desktop também verifica o painel local e injeta `advisorAccess: { investorIds: ["clara"] }` no retorno de `GET /api/session`. Nessa sessão, Clara fica disponível e a consulta sobre Ana é negada. | O servidor local atual retorna apenas o perfil. O escopo injetado testa o contrato opcional com registros fictícios. |
| Voz e explicações externas | O texto funciona localmente. O teste do navegador usa eventos de voz simulados e testa a alternativa de texto quando a chamada do assistente falha. | Voz real requer `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID`. Groq requer `GROQ_API` ou `GROQ_API_KEY` no servidor. Integrações reais não exercitadas nesta rodada. |
| Emissão em rede | O recibo e a recuperação foram exercitados no serviço Pix local. | Emissão em Sepolia requer os parâmetros `TESTNET_*` e a opção `TESTNET_PIX_ENABLED` conforme [o exemplo de ambiente](../../.env.example). Sepolia não foi acionada. |

## Registro das sessões

| Participante | Tela e familiaridade | D01 resultado, tempo e explicação pré/pós | D02 resultado, tempo e números | D03 resultado, tempo e permissões | D04 resultado e tempo | D08 resultado e tempo | Barreiras, ajuda e fala |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | | | | | | | |
| P02 | | | | | | | |
| P03 | | | | | | | |
| P04 | | | | | | | |
| P05 | | | | | | | |

## Síntese após P05

| Evidência observada | Códigos e frequência | Impacto na tarefa | Ajuste a testar |
| --- | --- | --- | --- |
| | | | |
| | | | |
| | | | |
