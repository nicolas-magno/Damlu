# Damlu

Protótipo educacional de uma jornada de investimento internacional para o Hacklab Glina 2026. A aplicação reúne uma conta global fictícia, cotas tokenizadas de demonstração e a assistente Lina em uma interface em português e inglês.

> **Escopo:** saldos, documentos, pessoas, pagamentos e operações exibidos pela demonstração são fictícios. Sepolia é uma rede de testes. O projeto não presta assessoria de investimento, não substitui análise jurídica ou de compliance e não movimenta dinheiro real.

## O que está incluído

| Área | Funcionalidades da demonstração |
| --- | --- |
| Jornada do investidor | Cadastro, depósito Pix simulado, câmbio BRL/USD/EUR, catálogo de ativos, portfólio e extrato. |
| Cotas e mercado | Eventos de emissão, transferência e resgate; regras de elegibilidade e mercado secundário; integração opcional com Sepolia. |
| Lina | Chat com contexto recente, fallback local e voz opcional via Vapi. Em Aprender, a Lina acompanha duas trilhas com seções, unidades, XP, exercícios por conceito e revisão. |
| Planejamento | Cofre de documentos com OCR simulado, revisão cadastral humana, beneficiários, guardiões e parecer sucessório por jurisdição. |
| Confiança | Registro assinado de demonstração, prévia de permissões, documentos versionados e observabilidade do assistente. |

A [matriz de cobertura](docs/quality/COBERTURA.md) distingue a implementação local das validações que ainda dependem de terceiros, dispositivos ou revisão profissional.

## Início rápido

**Pré-requisito:** Node.js 22 ou superior e npm. O servidor escuta em `127.0.0.1:4173` por padrão.

```bash
npm ci
cp .env.example .env
npm run serve
```

Acesse [http://127.0.0.1:4173/](http://127.0.0.1:4173/) e use um e-mail fictício no login da demonstração. `npm run serve` prepara os arquivos de configuração e os bundles do navegador antes de iniciar o servidor Node.

A central [Documentos e ajuda](http://127.0.0.1:4173/#compliance) também abre sem cadastro. Use os perfis fictícios na própria tela para acompanhar um protocolo e registrar o parecer no mesmo navegador. A [matriz de compliance](docs/quality/VERIFICACAO_INTELIGENCIA.md#desafio-7--compliance-que-fala-português) reúne o corpus, os resultados e os comandos de reprodução. Consulte também a [homologação dos três níveis](docs/quality/COMPLIANCE_HOMOLOGACAO.md), incluindo a triagem por IA e as verificações de hospedagem.

### Configuração opcional

| Variável | Uso |
| --- | --- |
| `DEEPSEEK_KEY` ou `DEEPSEEK_API` | Ativa o chat de texto da Lina com `deepseek-v4-pro`. Sem chave, o chat usa o guia local. |
| `GROQ_API` ou `GROQ_API_KEY` | Credencial para a triagem opcional de incidentes com `DAMLU_INCIDENT_MODEL=groq`. |
| `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID` | Ativam a experiência de voz no navegador. |
| `TRUST_SIGNING_KEY_PKCS8_BASE64` | Assina um novo registro fictício com `npm run prepare:trust`; mantenha a chave somente no servidor. |
| `TESTNET_*` | Habilita fluxos opcionais na Sepolia. Use apenas carteiras e ETH de teste. |

Consulte [.env.example](.env.example) para ver as variáveis disponíveis. Após configurar a chave DeepSeek no `.env` ou nas variáveis do servidor, reinicie o Node. Nunca versione `.env`, chaves privadas, credenciais ou dados reais. O chat e o Pix usam a API Node da mesma origem e a chave DeepSeek fica no servidor.

## Comandos principais

| Comando | Resultado |
| --- | --- |
| `npm run serve` | Compila a interface e inicia o site e a API local. |
| `npm test` | Compila contratos e executa os testes Node. |
| `npm run test:landing` | Verifica a experiência da landing no Chromium. |
| `npm run prepare:trust` | Gera o registro assinado de demonstração. |
| `npm run deploy:testnet` | Compila e implanta contratos na rede de teste configurada. |
| `npm run operate:testnet` | Executa o roteiro opcional de operações na Sepolia. |

O teste da landing requer Chromium do Playwright (`npx playwright-core install chromium`) ou `CHROME_BIN` apontando para um executável compatível. Python, Julia e Lean são opcionais e têm instruções nos [documentos técnicos](docs/README.md).

## Estrutura do repositório

```text
contracts/       Contratos Solidity
src/             Fontes usadas pelos builds do navegador
dist/            Interface servida pelo Node, módulos de tela, assets e fixtures
server/          API local, Pix, chat e controles HTTP
services/        Orquestrador Python e motor quantitativo Julia
formal/          Modelos e provas Lean
scripts/         Build, assinatura, implantação e operações de teste
tests/           Testes automatizados Node
security-lab/    Laboratório e relatório de segurança
docs/guides/     Guias das jornadas e limites jurídicos
docs/quality/    Cobertura, verificações e roteiro de validação
docs/contexto/   Material de referência e proposta arquitetural
artifacts/       ABIs e prévias visuais versionadas
```

A [documentação](docs/README.md) reúne os guias por assunto. `dist/` contém arquivos servidos diretamente; os scripts de build atualizam alguns deles. Os dados em `dist/fixtures/` são de demonstração.

## Arquitetura e limites

O servidor Node serve a interface e implementa as operações locais. O chat de texto da Lina usa `/api/chat`. Com uma chave DeepSeek, o servidor envia o histórico recente e o mapa público da aplicação ao modelo. Se a chave estiver ausente ou a API falhar, o chat responde com conteúdo local. O serviço Python em loopback (`8174`) atende consultas estruturadas. Julia (`8175`) fornece cenários quantitativos opcionais. As rotas da demonstração têm controles HTTP e o assistente não autoriza operações financeiras.

Em **Aprender**, escolha **Adulto** ou **Adolescente**. Na primeira entrada de cada trilha, cinco perguntas definem o nível inicial. O mapa abre na unidade atual e destaca a próxima etapa. Durante os exercícios, a confirmação e o feedback aparecem no rodapé, com um atalho para pedir dicas à Lina. Ao concluir uma unidade, você libera uma história com três decisões.

Depois da primeira lição, a trilha oferece revisão com cartões ou perguntas de múltipla escolha. Os intervalos mudam conforme suas respostas. A primeira revisão concluída do dia rende 8 XP, conta para a sequência e para a missão de revisar em três dias diferentes na semana. **Meu progresso** mostra a missão, a próxima etapa e os pontos para reforçar. Em **Ver detalhes**, ficam os resultados por lição e os acertos após pelo menos sete dias. Após erros em dias diferentes, a Lina explica o ponto de forma mais simples e oferece outro exemplo.

O **Modo foco** recolhe os menus da Damlu por 5 ou 10 minutos. No **Caderno**, guarde suas anotações e as dicas da Lina pelo chat no canto da tela. O nivelamento, o progresso e o caderno de cada trilha ficam no navegador por conta demo. A experiência funciona em português e inglês.

A integração Sepolia depende de RPC, contratos e carteiras de teste configurados pelo operador. O fluxo local continua disponível sem ela. Os modelos de sucessão, KYC, compliance e segurança são **simulações**; inventário, tributos, elegibilidade, custódia e verificação de identidade reais exigem processos e profissionais próprios. Veja [limites jurídicos](docs/guides/LIMITES_JURIDICOS_SUCESSAO.md) e [cobertura](docs/quality/COBERTURA.md).

## Contribuição e licença

Abra uma branch para cada mudança, inclua testes para comportamento crítico e atualize a documentação afetada. Execute `npm test` antes de abrir um pull request; inclua no PR o que mudou, como foi verificado e os limites conhecidos.

Licenciado sob [MIT](LICENSE). O histórico Git registra os contribuidores.
