# Cobertura auditada do dossiê Hacklab Glina 2026

Referência: `docs/contexto/HACKLAB_GLINA_2026_DOSSIE.md`, seção 10, “O que é esperado na solução”. A navegação da plataforma não apresenta esta numeração. Todos os dados do produto são fictícios. “Local” significa implementação executável no navegador ou no servidor Node local; “pendente” exige evidência externa ou serviço ainda não conectado.

| Item | Implementação local verificável | Pendente para afirmar atendimento integral |
|---|---|---|
| D01 | Trilhas Adulto e Adolescente em PT/EN com nivelamento. Revisão espaçada com cartões e perguntas, XP diário e missão semanal. Histórias por unidade, ajuda contextual da Lina, modo foco e caderno salvo por trilha. Meu progresso mostra resultados por lição e lembrança após sete dias. | Ensaiar voz e compreensão com participantes e dispositivos reais e validar a adequação pedagógica dos níveis. |
| D02 | Cálculo determinístico, recibo, cenários A/B, tabela e memória de cálculo, KYC fictício e checklist em fixtures. | Teste do recibo com iniciante; entrada deve ser reduzida a um campo no fluxo principal, mantendo parâmetros em área de detalhes. |
| D03 | 12 meses para 3 perfis, reconciliação, explicação de ganhos/perdas e fontes clicáveis, perguntas PT/EN com abstenção. | Teste com 3 pessoas, controle de acesso e painel de assessor/gestor com backend. |
| D04 | Jornada de 4 etapas com CPF, CEP e datas validadas, comprovante obrigatório, cofre com OCR simulado, busca, parecer fictício e decisão humana na tela. | Documentos e fontes reais, proteção de dados, identidade do analista e revisão operacional. |
| D05 | Eventos sintéticos e linha do tempo; cliente Sepolia e verificação por bloco finalizado quando houver configuração e implantação. | Implantar contratos, registrar transações e conferir explorador e indexação em rede de teste. |
| D06 | Caso compartilhado persistente com sessões por papel, plano versionado, notificação, evidências fictícias, quórum 2 de 3, substituição, parecer individual, revisão no servidor, contestação e revogação. Portabilidade e resgate proporcionais movimentam o livro fictício e geram comprovante e auditoria. | Integração com o mercado D09, validação jurídica das regras, documentos autênticos, verificação real de identidade e armazenamento adequado a produção. |
| D07 | Documentos fictícios versionados, 20 dúvidas, citação, abstenção e revisão persistente com perfis fictícios isolados. | Hospedagem pública e critérios de auditoria e triagem do nível difícil. |
| D08 | Login fictício, credencial P-256 local, cobrança e cálculo congelado, webhook HMAC idempotente, persistência, falhas, reconciliação, recibo, cronômetro, resgate assinado demonstrativos e contrato de cotas compilado com trava de emissão duplicada. | Emissão e resgate em contrato de testnet, carteira EVM controlada pelo usuário, link de explorador, vídeo cronometrado, recuperação/limites e ponte com custódia. |
| D09 | Contrato Solidity com aprovação, carência, jurisdição, concentração, transferência direta/delegada, oferta/proposta/aceite/cancelamento/expiração, liquidação atômica de moedas fictícias, taxa e penalidade, atestação de lastro e pausa de emissão. Interface de cenário com histórico, bloqueios explicados e conta do preço. Testes em EVM local e sequência de propriedades. Serviço de atestação com custódia fictícia, implantação e tela técnica de negociação via MetaMask em Sepolia. | Implantação e transações assinadas em Sepolia, links de operações aprovadas/bloqueadas no explorador, indexação de eventos reais na interface principal, fonte de custódia independente e governança forte de papéis. |
| D10 | Registro Ed25519 assinado, verificação exata, prévia de permissões, laboratório defensivo local e relatório de falhas. | Laboratório oficial autorizado, teste de falsos positivos e verificação de transações reais. |

## Extensões locais de inteligência

| Desafio | Extensão e limite de cobertura |
|---|---|
| D01 | Tutor socrático com domínio por conceito (BKT). Simulação Julia com 1.000 trajetórias e perdas de cauda. A avaliação com participantes continua pendente. |
| D02 | Experimento CVaR com taxa, spread e IOF fictícios. Prova da identidade de atribuição em subunidades inteiras. |
| D03 | Séries diárias sintéticas reproduzíveis. Análise de Hurst e caudas em janelas. Consulta de um mês de um perfil público com moeda e fontes. |
| D04 | Revisão explícita no subgrafo de cadastro. Checkpoint de demonstração em memória por 15 minutos. |
| D05 | Linha do tempo e saldo da demonstração existente. |
| D06 | Interrupção para revisor e modelo Lean com quórum, soma de percentuais e bloqueio por contestação. |
| D07 | Recuperação de cláusulas por assunto, vigência inclusiva e precedência documental. Suítes de versão futura, conflito, FAQ desatualizada, retirada de fonte e instrução inofensiva. Dez perguntas inéditas verificadas por modo. [Matriz de entrega](VERIFICACAO_INTELIGENCIA.md#desafio-7--compliance-que-fala-português). |
| D08 | Modelo formal de reconciliação e lastro. O Pix permanece sintético. |
| D09 | Simulação por grupos de resgate e tempo até insuficiência de lastro. A flag de pausa do contrato permanece ativa enquanto houver déficit. |
| D10 | Preview local das ABIs compiladas e da fixture ERC-20. Acesso à rede e assinatura estão fora da ferramenta de leitura. |

## Dependências externas

- Vapi: requer chave pública e ID do assistente configurados pelo operador. A chave pública é exposta ao navegador por definição; a chave privada de assinatura do registro permanece apenas no servidor.
- Sepolia: requer RPC, explorador, carteiras de teste e implantação dos contratos. O link do laboratório oficial de segurança continua pendente.
- Testes com pessoas reais: precisam ser executados e documentados pelo time. O protótipo não gera essa evidência sozinho.
- Publicação: a interface estática pode ser hospedada separadamente, mas Pix/cota depende do servidor Node e de armazenamento adequado ao ambiente. A API local não representa uma implantação de produção.
