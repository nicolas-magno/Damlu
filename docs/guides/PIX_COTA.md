# Pix fictício → cota: implementação e execução

Fonte: `docs/contexto/HACKLAB_GLINA_2026_DOSSIE.md`, seção “Desafio 08 — Do Pix à cota em 60 segundos”, e `docs/contexto/API_CONTRACTS.md`.

## Executar

```bash
npm install
npm run serve
npm test
```

Abrir `http://127.0.0.1:4173/#pix`. O servidor Node entrega a plataforma e a API em uma origem. `.env` guarda `PIX_WEBHOOK_SECRET`, além das configurações Vapi. `data/payments.json` persiste cobranças, eventos, operações, recibos, sessões e auditoria; é ignorado pelo Git. Use somente e-mails e valores fictícios. O código de login aparece na tela porque este é um provedor de identidade demonstrativo, não um e-mail real.

## Jornada

1. O usuário informa e-mail fictício e recebe um código demonstrativo de seis dígitos. Ao entrar, o navegador gera uma credencial P-256 não exportável, guarda a chave no IndexedDB e envia somente a chave pública. A interface mostra um identificador opaco de carteira.
2. O usuário informa o aporte. A API calcula as cotas com o motor determinístico de D02 e congela a tabela de taxas na ordem. Uma cobrança `DEMO-*` tem valor, moeda, validade e TxID. Nenhuma chave ou instrução Pix real é exibida.
3. O provedor simulado envia um evento autenticado por HMAC SHA-256 sobre `timestamp.body` para `/api/webhooks/pix`. O botão de confirmação da UI usa a mesma rotina de processamento. Valor, moeda, cobrança, validade, assinatura e evento são verificados. Webhook duplicado é ignorado.
4. Após confirmação, a operação recebe um identificador de emissão único por ordem, registra os estados e só então gera um recibo. Se a rede simulada falhar, o estado vira `REQUIRES_REVIEW`, sem recibo; a reconciliação consulta a operação antes de avançar.
5. O recibo mostra pagamento, cotas, tempo real, ambiente e registro original. Um resgate separado mostra o texto de autorização antes de pedir a assinatura do titular; o serviço verifica a assinatura com a chave pública cadastrada e registra saída fictícia uma vez.

A medição começa na solicitação do código de login e termina em `RECEIPT_READY`. A tela informa o tempo real e destaca quando passa de 60 segundos. Para o vídeo exigido pelo dossiê, grave a tela do navegador durante uma execução e mantenha o relógio/recibo visíveis. O repositório não fabrica essa evidência.

## Estados e invariantes

`PENDING → PAYMENT_CONFIRMED → MINT_PENDING → SUBMITTED → CONFIRMED → RECEIPT_READY`. Erros de confirmação resultam em `REJECTED` ou `REQUIRES_REVIEW`. Nunca apresentar sucesso antes de `CONFIRMED`. Um `orderId` tem uma única operação de emissão e um único recibo lógico. Eventos de webhook repetidos, fora de ordem ou concorrentes não duplicam cotas. A persistência é transacional por arquivo atômico em **um processo Node**; o arquivo não deve ser compartilhado por múltiplas instâncias de servidor.

`npm test` cobre evento simultâneo/repetido, reinício, assinatura falsa, valor divergente, vencimento, pagamento rejeitado, evento fora de ordem, rede indisponível, reconciliação e assinatura de resgate. O cenário HTTP foi exercitado do login ao resgate.

## Limites antes de produção ou submissão em testnet

- O contrato `contracts/DamluShares.sol` e o artefato compilado implementam `mintOnce(operationId, carteira, cotas)` com trava de duplicidade, transferência entre carteiras aprovadas e resgate pelo titular. `npm run deploy:testnet` exige a assinatura do implantador, confirma duas vezes e publica metadados sem segredos. O script confere se o assinante corresponde a `TESTNET_OPERATOR_ADDRESS`. **Ainda não foi implantado nem conectado ao fluxo**: `SIMULATED_LOCAL` é um registro persistente local, não uma transação EVM. A rede Sepolia, o RPC, o explorador e o endereço público da carteira estão configurados, mas faltam a aprovação da implantação e as transações on-chain. Até lá, o serviço não apresenta link de explorador nem afirma que as cotas existem em testnet.
- A configuração local já pode conter o endereço público da carteira operadora em `TESTNET_OPERATOR_ADDRESS`; ele é apenas uma referência verificável. A assinatura de implantação/emissão exige uma aprovação separada do titular na carteira. Não envie frase de recuperação ou chave privada ao aplicativo.
- A credencial P-256 do navegador controla a autorização demonstrativa do resgate, mas não é uma carteira EVM, passkey WebAuthn nem conta inteligente. Recuperação por guardiões, gás patrocinado, limites diários e custódia ainda precisam ser implementados na rede escolhida.
- Pix e blockchain não são atomicamente transacionais. A reconciliação demonstra a saga local; uma integração real precisa de confirmação final da rede, tratamento de reorg e operação idempotente no contrato antes de liberar dinheiro de custódia.
- O login mostra o código na tela; para produção, integrar e-mail/passkey e proteção de abuso. O webhook de demonstração usa segredo compartilhado em `.env`, nunca no navegador.
