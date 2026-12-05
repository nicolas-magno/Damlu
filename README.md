# Damlu

**Uma conta global de demonstração para aprender como funciona o investimento internacional.**

Explore o caminho de um aporte em reais até a compra de cotas, veja como o câmbio e as tarifas afetam o resultado e acompanhe cada operação na carteira. A **Lina**, assistente da Damlu, explica o que está acontecendo na tela e ajuda você a praticar por texto ou por voz.

**[Acesse a demonstração em damlu.ddns.net](https://damlu.ddns.net/)** · **[Assista ao vídeo de apresentação](https://drive.google.com/file/d/134VKzS9-ldLI2k1Ld1Dkmu9vDYT7W7ke/view)** · [Veja como a Damlu foi construída](#como-a-damlu-foi-construída) · [Execute localmente](#execute-localmente)

Desenvolvida para o **Hacklab Glina 2026**, a Damlu está disponível em português e inglês. A demonstração usa saldos, pagamentos, documentos e ativos fictícios. As operações opcionais em blockchain usam a rede de teste Sepolia.

## O que você pode fazer na Damlu

### Entenda o custo antes de investir

Comece com um valor em reais e acompanhe o efeito de **IOF, cotação, spread e tarifa** sobre o saldo disponível. O simulador compara cenários, mostra quantas cotas inteiras o valor compraria e explica quanto sobraria em saldo. A memória de cálculo permite conferir cada etapa e repetir a simulação com outro valor.

Na conta global, você pode simular um depósito via Pix, explorar ativos e experimentar conversões entre BRL, USD e EUR. Após a confirmação simulada, acompanhe o registro do aporte e consulte o comprovante pela carteira. No extrato, veja como aportes, resgates, resultados e variação cambial contribuem para a evolução de uma posição.

### Aprenda com situações que aparecem na prática

As trilhas **Adulto** e **Adolescente** começam com um nivelamento e seguem com lições sobre cotas, risco, câmbio, tokenização e segurança. Você escolhe alternativas, resolve cálculos e escreve explicações com suas próprias palavras. Em **Meu progresso**, acompanhe os acertos, os conceitos que merecem revisão e a próxima atividade. O mapa de estudo reúne também histórias com decisões, revisão espaçada, XP, Caderno e Modo foco.

### Peça ajuda à Lina sem sair da sua atividade

Abra a Lina no painel para entender um conceito, interpretar uma tela ou pedir orientação sobre a próxima etapa. Em uma questão prática, o chat recebe o contexto da atividade, incluindo o enunciado e a resposta atual. Na avaliação de cálculo, a aplicação confere o resultado e a Lina explica o raciocínio. Na avaliação escrita, ela comenta sua resposta com base nos critérios do exercício.

Nas chamadas iniciadas com a interface em português, a transcrição e a voz usam **português do Brasil**. A chamada continua ao navegar entre as telas do painel e ao recolher a conversa. Quando quiser finalizar, selecione **Encerrar chamada** no painel ou junto ao avatar da Lina.

### Acompanhe o ciclo de uma cota

Consulte eventos de emissão, custódia, transferência, bloqueio e resgate na linha do tempo da carteira. No mercado secundário demonstrativo, publique ofertas, compare propostas e acompanhe como elegibilidade, carência, taxas e limites afetam uma negociação. A aplicação explica o motivo de um bloqueio e mostra a composição do preço da operação. [Mercado secundário e Sepolia](docs/guides/MERCADO.md)

### Explore cadastro, confiança e planejamento patrimonial

- **Cadastro e compliance.** Percorra um cadastro com cofre de documentos e leitura simulada. Na central **Documentos e ajuda**, consulte regras versionadas, tire dúvidas e acompanhe protocolos demonstrativos encaminhados à revisão humana.
- **Verificação de canais e permissões.** Confira se um canal consta no registro assinado da demonstração e veja, antes de uma assinatura, que autorização a transação está pedindo.
- **Cartório digital.** Monte um plano com beneficiários e guardiões e acompanhe cenários de habilitação, revisão, contestação e saída de cotas. [Cartório digital e sucessão](docs/guides/cartorio-digital.md)

## Um roteiro para experimentar

1. Abra a [Damlu no navegador](https://damlu.ddns.net/) e entre com um e-mail fictício.
2. No **Simulador**, informe um valor em reais. Compare dois cenários e abra a memória de cálculo.
3. Vá a **Aprender**, escolha sua trilha e comece uma tarefa. Peça à Lina que explique a questão e depois confira o feedback da sua resposta.
4. Se quiser experimentar por voz, permita o microfone e navegue até outra tela durante a chamada. Termine no botão **Encerrar chamada**.
5. Abra **Carteira**, **Mercado** ou **Documentos e ajuda** para acompanhar o registro das operações e as verificações da demonstração.

## Como a Damlu foi construída

A aplicação reúne uma interface web e uma API **Node.js** na mesma origem. O navegador lida com navegação e apresentação. O servidor controla as sessões, o estado da conta fictícia, as avaliações e as regras de cada operação.

| Camada | Tecnologia e responsabilidade |
| --- | --- |
| **Experiência web** | HTML, CSS e JavaScript modular. O esbuild gera os bundles do navegador. A apresentação usa Three.js, e a personagem Lina tem ativos e animações produzidos em Blender e Rive. |
| **Conta e simulação** | A API Node registra ordens, taxas congeladas, eventos e recibos. O Pix é simulado, e a API usa autenticação HMAC nos eventos e idempotência para impedir que uma confirmação repetida duplique a emissão. |
| **Aprendizado e conversa** | O chat e as avaliações passam pela API. DeepSeek ou Groq recebem o contexto necessário para responder, e os cálculos da aplicação servem de referência para as tarefas numéricas. O Vapi faz a chamada no navegador, com transcrição Deepgram e síntese de voz. |
| **Políticas e análise** | Um serviço opcional em Python com FastAPI e LangGraph executa consultas estruturadas e fluxos de revisão. Julia oferece cenários quantitativos. Os modelos em Lean verificam propriedades de finanças, compliance e sucessão. |
| **Cotas em rede de teste** | Contratos Solidity representam cotas, oráculo e mercado. Os testes executam contratos em Ganache, e os fluxos opcionais em Sepolia usam ethers e uma carteira de teste para assinatura. |
| **Hospedagem** | Uma VM Azure hospeda o Node atrás de Nginx com HTTPS. Os segredos dos provedores de texto ficam no servidor. O navegador recebe apenas os dados públicos necessários ao Vapi. |

Para entender decisões de implementação, consulte os guias de [landing 3D e Lina](docs/guides/LANDING_3D.md), [Pix e emissão de cotas](docs/guides/PIX_COTA.md) e [hospedagem na Azure](docs/guides/HOSPEDAGEM_AZURE.md).

## Execute localmente

Com Node.js 22 ou superior e npm:

```bash
npm ci
cp .env.example .env
npm run serve
```

Abra [http://127.0.0.1:4173/](http://127.0.0.1:4173/) e use um e-mail fictício. O comando prepara a configuração e os bundles, serve a interface e inicia a API. A central [Documentos e ajuda](http://127.0.0.1:4173/#compliance) também abre sem cadastro.

### Configure as integrações

| Variáveis | O que habilitam |
| --- | --- |
| `DEEPSEEK_KEY` ou `DEEPSEEK_API` | Chat contextual e avaliações da Lina pelo DeepSeek. |
| `GROQ_API` ou `GROQ_API_KEY` | Provedor alternativo para o chat e as avaliações. Também pode ser usado na triagem de incidentes. |
| `VAPI_PUBLIC_KEY` e `VAPI_ASSISTANT_ID` | Chamadas de voz no navegador. Use apenas a chave pública do Vapi e o ID do assistente. |
| `TESTNET_*` | Integração com contratos, RPC e carteiras de teste na Sepolia. |
| `TRUST_SIGNING_KEY_PKCS8_BASE64` | Geração de um novo registro assinado de demonstração. Mantenha a chave no ambiente de assinatura. |

Use o [.env.example](.env.example) como referência. O chat geral tem respostas locais quando os provedores estão indisponíveis. A ajuda com uma tarefa específica e as avaliações precisam de DeepSeek ou Groq. Se o provedor falhar, você pode tentar novamente com a resposta que continua na tela.

### Testes e estrutura

| Comando | O que executa |
| --- | --- |
| `npm test` | Compila os contratos e roda os testes Node. |
| `npm run test:landing` | Exercita a apresentação e fluxos de navegação no Chromium. |
| `npm run build:voice` | Gera o bundle do Vapi para o navegador. |
| `npm run prepare:trust` | Gera o registro assinado de demonstração. |
| `npm run deploy:testnet` e `npm run operate:testnet` | Implantam os contratos e executam o roteiro opcional na rede de teste configurada. |

As fontes da interface ficam em `src/` e `dist/`. A API fica em `server/`, os serviços opcionais em `services/`, os contratos em `contracts/` e os modelos formais em `formal/`. O [índice técnico](docs/README.md) explica como executar Python, Julia e Lean. Para o teste de navegador, instale o Chromium do Playwright ou indique um executável em `CHROME_BIN`.

## Contribuição e licença

Abra uma branch por alteração, execute as verificações pertinentes e descreva o resultado no pull request para a `main`. O projeto está disponível sob a [licença MIT](LICENSE).
