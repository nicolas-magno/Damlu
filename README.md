# Damlu

**[Acesse a demonstração em damlu.ddns.net](https://damlu.ddns.net/)**

A Damlu é um protótipo educacional de investimento internacional desenvolvido para o Hacklab Glina 2026. Reúne uma conta global fictícia, cotas tokenizadas de demonstração e a Lina, assistente de texto e voz. A interface está disponível em português e inglês.

A demonstração usa dados, pagamentos e ativos fictícios e não movimenta dinheiro real. As operações on-chain opcionais usam a rede de teste Sepolia. Conteúdo e cenários têm finalidade educacional.

## O que você pode explorar

| Área | O que você encontra |
| --- | --- |
| **Conta global** | Cadastro de demonstração, depósito Pix simulado, câmbio BRL/USD/EUR, carteira, extrato e simulador de compra de cotas com memória de cálculo. |
| **Aprender** | Trilhas Adulto e Adolescente com nivelamento, lições, tarefas práticas de cálculo e texto, revisão espaçada, progresso, XP e caderno. |
| **Lina** | Chat que acompanha a tela e a atividade em andamento. Nas tarefas, a Lina comenta a resposta enviada e sugere próximos passos em texto simples. |
| **Cotas e mercado** | Eventos de emissão, transferência e resgate, verificação de elegibilidade, ofertas e negociação simulada. A integração opcional com Sepolia usa contratos e carteiras de teste. |
| **Cadastro, compliance e sucessão** | Cofre de documentos com OCR simulado, revisão cadastral humana, documentos versionados, protocolos, beneficiários e guardiões. |
| **Confiança** | Registro assinado de demonstração, prévia de permissões e observabilidade do assistente. |

A [matriz de cobertura dos desafios](docs/quality/COBERTURA.md) detalha o que está implementado e quais validações dependem de serviços externos ou de participantes.

## Aprenda na prática

Escolha a trilha **Adulto** ou **Adolescente**. O nivelamento orienta a primeira etapa, e o mapa mostra o que estudar a seguir. As lições alternam perguntas de múltipla escolha, atividades de cálculo e explicações com suas próprias palavras. Em **Meu progresso**, acompanhe as revisões, a sequência e os conceitos a reforçar. O **Modo foco** recolhe a navegação durante o estudo, e o **Caderno** guarda anotações por trilha.

## Converse com a Lina

- **Por texto.** Abra a Lina em qualquer tela do painel. Em uma tarefa, o chat usa o enunciado, os valores e sua resposta atual. A avaliação numérica usa o resultado calculado pela aplicação. Para respostas escritas, a Lina usa os critérios da atividade.
- **Por voz.** Selecione **Conversar por voz** e permita o uso do microfone. No modo em português, a transcrição e a voz são configuradas para português do Brasil.
- **Durante a navegação.** A chamada continua ao mudar de tela no painel e ao recolher a conversa. Use **Encerrar chamada** no painel da Lina ou junto ao avatar. Sair da conta, recarregar ou fechar a página encerra a chamada.

## Execute localmente

Use Node.js 22 ou superior e npm. Na raiz do repositório, execute:

```bash
npm ci
cp .env.example .env
npm run serve
```

Abra [http://127.0.0.1:4173/](http://127.0.0.1:4173/) e entre com um e-mail fictício. O comando prepara a configuração e os bundles do navegador antes de iniciar o servidor Node. A central [Documentos e ajuda](http://127.0.0.1:4173/#compliance) também funciona sem cadastro.

### Configure as integrações

| Variáveis | Finalidade |
| --- | --- |
| `DEEPSEEK_KEY` ou `DEEPSEEK_API` | Usa DeepSeek para o chat e as avaliações da Lina. A credencial fica no servidor. |
| `GROQ_API` ou `GROQ_API_KEY` | Configura o provedor alternativo do chat e das avaliações. Também serve à triagem de incidentes quando `DAMLU_INCIDENT_MODEL=groq`. |
| `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID` | Habilitam chamadas no navegador. Preencha apenas a chave pública do Vapi e o ID do assistente e regenere a configuração. |
| `TRUST_SIGNING_KEY_PKCS8_BASE64` | Assina um novo registro fictício com `npm run prepare:trust`. Mantenha a chave no ambiente de assinatura. |
| `TESTNET_*` | Ativa os fluxos opcionais em Sepolia. Use carteiras e fundos de teste. |

O chat geral tem respostas locais para quando os provedores ficam indisponíveis. A ajuda contextual em tarefas e as avaliações exigem DeepSeek ou Groq. Se o serviço falhar, o rascunho da tarefa fica disponível para tentar novamente. Para editar credenciais, consulte o [.env.example](.env.example). Mantenha credenciais privadas e dados reais fora do Git.

Para reproduzir a configuração do site, incluindo HTTPS, saída para o DeepSeek e a política de segurança necessária à voz no navegador, consulte o [guia de hospedagem na Azure](docs/guides/HOSPEDAGEM_AZURE.md).

## Testes e ferramentas

| Comando | Finalidade |
| --- | --- |
| `npm test` | Compila os contratos Solidity e executa a suíte Node. |
| `npm run test:landing` | Verifica a landing e fluxos de navegação no Chromium. |
| `npm run build:voice` | Gera o bundle do SDK de voz do navegador. |
| `npm run prepare:trust` | Gera o registro assinado de demonstração. |
| `npm run deploy:testnet` | Compila e implanta os contratos na rede de teste configurada. |
| `npm run operate:testnet` | Executa o roteiro opcional de operações em Sepolia. |

Os testes de navegador usam o Chromium do Playwright (`npx playwright-core install chromium`) ou um executável definido em `CHROME_BIN`. O [índice técnico](docs/README.md) traz os comandos para Python, Julia e Lean.

## Arquitetura

| Caminho | Responsabilidade |
| --- | --- |
| `src/` e `dist/` | Fontes empacotadas, módulos de tela, assets e fixtures do navegador. |
| `server/` | API Node, conta fictícia, avaliações da Lina, Pix, compliance e sucessão. |
| `services/` | Orquestrador Python para consultas estruturadas e motor Julia para cenários quantitativos. |
| `contracts/`, `artifacts/` e `formal/` | Contratos Solidity, ABIs e modelos formais em Lean. |
| `scripts/`, `tests/` e `security-lab/` | Build, implantação, verificação e laboratório defensivo. |
| `docs/` | Guias, cobertura, evidências de teste e contexto do Hacklab. |

O Node serve a interface e a API na mesma origem. O orquestrador Python (`8174`) e o motor Julia (`8175`) são opcionais e escutam em loopback. As operações da conta fictícia seguem as regras do servidor e as aprovações previstas em cada fluxo.

## Documentação e contribuição

- [Índice da documentação](docs/README.md)
- [Hospedagem na Azure](docs/guides/HOSPEDAGEM_AZURE.md)
- [Landing 3D e Lina](docs/guides/LANDING_3D.md)
- [Mercado secundário e Sepolia](docs/guides/MERCADO.md)
- [Cartório digital e sucessão](docs/guides/cartorio-digital.md)
- [Verificação dos fluxos de inteligência](docs/quality/VERIFICACAO_INTELIGENCIA.md)

Abra uma branch para cada mudança, execute as verificações pertinentes e descreva os resultados no pull request para a `main`. O projeto usa a [licença MIT](LICENSE).
