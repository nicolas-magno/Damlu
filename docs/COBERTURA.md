# Cobertura auditada do dossiê Hacklab Glina 2026

Referência: `docs/contexto/HACKLAB_GLINA_2026_DOSSIE.md`, seção 10, “O que é esperado na solução”. A navegação da plataforma não apresenta esta numeração. Todos os dados do produto são fictícios. “Local” significa implementação executável no navegador ou no servidor Node local; “pendente” exige evidência externa ou serviço ainda não conectado.

| Item | Implementação local verificável | Pendente para afirmar atendimento integral |
|---|---|---|
| D01 | Cinco lições, analogias, pré/pós por conceito, perfis, fala/ditado do navegador, Vapi configurada via `.env`, voz feminina Clara, apresentação e perguntas da Lina, transcrição final do usuário atualizando métricas por conceito. | Ensaio real do Vapi em dispositivos e idiomas, interrupção/full duplex verificada, pesquisa de perfil de risco com horizonte e tolerância, simulação quantitativa de diversificação em 10 anos, teste de compreensão com 3 pessoas. |
| D02 | Cálculo determinístico, recibo, cenários A/B, tabela e memória de cálculo, KYC fictício e checklist em fixtures. | Teste do recibo com iniciante; entrada deve ser reduzida a um campo no fluxo principal, mantendo parâmetros em área de detalhes. |
| D03 | 12 meses para 3 perfis, reconciliação, explicação de ganhos/perdas e fontes clicáveis, perguntas PT/EN com abstenção. | Teste com 3 pessoas, controle de acesso e painel de assessor/gestor com backend. |
| D04 | Jornada de 4 etapas, status de revisão e dados fictícios. | Validação de CPF/CEP/datas, tratamento de documentos rejeitados, cofre, extração e parecer de analista. |
| D05 | Eventos sintéticos, saldos confirmados, pendências e linha do tempo para 3 carteiras. | Contrato e eventos reais de testnet, endereço livre, transações no explorador e indexador. |
| D06 | Percentuais, estado de revisão/contestação e bloqueios lógicos. | Duas famílias e jurisdições, fluxo de beneficiário, 2 de 3 guardiões, parecer, histórico e auditoria duráveis. |
| D07 | Cinco documentos fictícios versionados, prioridade de versão, citação/abstenção e avaliação de 20 perguntas. | API com autenticação, limite de requisições, logs de incidente e revisão humana operacional. |
| D08 | Login fictício, credencial P-256 local, cobrança e cálculo congelado, webhook HMAC idempotente, persistência, falhas, reconciliação, recibo, cronômetro, resgate assinado demonstrativos e contrato de cotas compilado com trava de emissão duplicada. | Emissão e resgate em contrato de testnet, carteira EVM controlada pelo usuário, link de explorador, vídeo cronometrado, recuperação/limites e ponte com custódia. |
| D09 | Contrato Solidity com aprovação, carência, jurisdição, concentração, transferência direta/delegada, oferta/proposta/aceite/cancelamento/expiração, liquidação atômica de moedas fictícias, taxa e penalidade, atestação de lastro e pausa de emissão. Interface de cenário com histórico, bloqueios explicados e conta do preço. Testes em EVM local e sequência de propriedades. Serviço de atestação com custódia fictícia, implantação e tela técnica de negociação via MetaMask em Sepolia. | Implantação e transações assinadas em Sepolia, links de operações aprovadas/bloqueadas no explorador, indexação de eventos reais na interface principal, fonte de custódia independente e governança forte de papéis. |
| D10 | Registro Ed25519 assinado, verificação exata, decodificação de `approve`/`transfer` ERC-20 e protocolo de resposta. | Laboratório oficial fornecido pelo organizador, cópia autorizada, relatório de falhas/correções, teste de falsos positivos e transações reais. |

## Extensões locais de inteligência

| Desafio | Extensão e limite de cobertura |
|---|---|
| D01 | Tutor socrático com domínio por conceito (BKT). Simulação Julia com 1.000 trajetórias e perdas de cauda. A avaliação com participantes continua pendente. |
| D02 | Experimento CVaR com taxa, spread e IOF fictícios. Prova da identidade de atribuição em subunidades inteiras. |
| D03 | Séries diárias sintéticas reproduzíveis. Análise de Hurst e caudas em janelas. Consulta de um mês de um perfil público com moeda e fontes. |
| D04 | Revisão explícita no subgrafo de cadastro. Checkpoint de demonstração em memória por 15 minutos. |
| D05 | Linha do tempo e saldo da demonstração existente. |
| D06 | Interrupção para revisor e modelo Lean com quórum, soma de percentuais e bloqueio por contestação. |
| D07 | Recuperação lexical e vetorial por conceito, vigência inclusiva e RRF. Avaliação de 20 perguntas, além de conflito e abstenção parcial. |
| D08 | Modelo formal de reconciliação e lastro. O Pix permanece sintético. |
| D09 | Simulação por grupos de resgate e tempo até insuficiência de lastro. A flag de pausa do contrato permanece ativa enquanto houver déficit. |
| D10 | Preview local das ABIs compiladas e da fixture ERC-20. Acesso à rede e assinatura estão fora da ferramenta de leitura. |

## Dependências externas

- Vapi: chave pública e ID do assistente recebidos e configurados localmente. A chave pública é exposta ao navegador por definição; a chave privada de assinatura do registro permanece apenas no `.env`.
- Sepolia, RPC, explorador e endereço público da carteira operadora foram configurados. A implantação exige ETH de teste e assinatura do titular na MetaMask; ainda não foi feita. O link do laboratório oficial de segurança continua pendente.
- Testes com pessoas reais: precisam ser executados e documentados pelo time. O protótipo não gera essa evidência sozinho.
- Publicação: a interface estática pode ser hospedada separadamente, mas Pix/cota depende do servidor Node e armazenamento durável. A conta Sites anteriormente usada deixou de listar o projeto nesta sessão; a API local não foi publicada.
