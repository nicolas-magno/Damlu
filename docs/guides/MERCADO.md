# Transferência permissionada e mercado fictício

Fonte: `docs/contexto/HACKLAB_GLINA_2026_DOSSIE.md`, seção “Desafio 09 — Transferência que só passa se puder”; contratos de API e segurança em `docs/contexto/API_CONTRACTS.md` e `docs/contexto/SECURITY.md`.

## Executar e conferir

```bash
npm install
npm test
npm run serve
```

Abra `http://127.0.0.1:4173/#market`. A interface permite tentar enviar 5 EUR fictícios a uma carteira não aprovada, aprová-la e repetir a transferência. Os controles também alternam carência de 12 dias, jurisdição e limite do comprador para reproduzir cada bloqueio. É possível publicar uma oferta de 30 EUR, propor R$ 5,06 por unidade, revogar a aprovação do comprador entre proposta e aceite, reaprovar, liquidar, cancelar e reiniciar. Cada decisão aparece no histórico local com motivo e ação sugerida. Os dados da página são sintéticos. O painel consulta a prova de lastro na Sepolia quando o RPC público e o contrato estão configurados.

O contrato independente `contracts/DamluMarket.sol` é compilado para `artifacts/DamluMarket.json`. Os testes `tests/market-contract.test.js` executam o bytecode em Ganache, chamando diretamente `transfer`, `transferFrom`, `openOffer`, `placeBid` e `acceptBid`. `tests/market-demo.test.js` confere o cenário da interface. `npm test` também executa os demais testes da plataforma.

## Política on-chain

Ordem de avaliação para `transfer` e `transferFrom`: (1) carteira de origem aprovada; (2) jurisdição da origem habilitada; (3) carência da origem encerrada, no instante `block.timestamp >= unlockAt`; (4) destino aprovado; (5) jurisdição do destino habilitada; (6) saldo do destino após a operação dentro de `maxBalance`; (7) saldo disponível da origem, descontadas ofertas abertas. O contrato usa erros nomeados para que a interface traduza cada motivo. `transferFrom` exige ainda autorização de gasto e aplica a mesma função interna; não há rota de contorno pelo delegado. O contrato não grava nome, CPF, documento nem vínculo entre endereço e pessoa.

`openOffer` reserva unidades do vendedor sem transferi-las a um custodiante. `placeBid` cria proposta sem bloquear créditos BRL; saldo e elegibilidade são conferidos de novo em `acceptBid`. A proposta registra a versão das taxas e o prazo de penalidade do vendedor; se mudarem, exige nova proposta. O aceite é atômico em uma única transação EVM: EUR passa ao comprador, créditos BRL fictícios passam ao vendedor e a taxa à carteira operadora. Oferta fecha antes dos lançamentos; a EVM reverte tudo se qualquer condição falhar. Uma oferta não liquida duas vezes. Cancelamento e expiração impedem aceite. Propostas não aceitas não transferem valor.

O gestor pode atualizar aprovação, jurisdição, carência, concentração e taxas; o proprietário pode trocar gestor e atestador. A aprovação on-chain é só um sinal técnico de elegibilidade de um endereço, não uma certificação regulatória. Mudanças de política são eventos. Não há upgrade de código nem exceção administrativa silenciosa para transferir saldo.

## Preço e lastro

Unidades EUR/GBP/USD são inteiras; créditos BRL usam centavos. Exemplo fictício:

| Componente | Conta | Resultado |
|---|---:|---:|
| Cotação de tela | 30 × R$ 5,10 | R$ 153,00 |
| Proposta do comprador | 30 × R$ 5,06 | R$ 151,80 |
| Spread da estrutura | piso(1% × 15.180 centavos) | R$ 1,51 |
| Saída antecipada após a carência de transferência | piso(2% × 15.180 centavos) | R$ 3,03 |
| Vendedor recebe | 151,80 − 1,51 − 3,03 | **R$ 147,26** |

O comprador obtém deságio de R$ 0,04/EUR frente à cotação indicativa. O vendedor escolhe a venda se preferir liquidez imediata e esse valor líquido ao resgate. Como comparação **hipotética**, um resgate com custo de 5% sobre R$ 153,00 deixaria R$ 145,35. O mercado secundário só troca unidades já existentes; nova entrada primária continua necessária para criar oferta de unidades. O spread e a penalidade são configuráveis, com tetos de 10% e 20%. A carência para permitir transferência (`unlockAt`) é distinta do prazo de penalidade (`penaltyUntil`).

Na EVM local com otimizador Solidity ativado, uma execução de referência consumiu 150.823 gás para abrir oferta, 146.174 para propor e 153.054 para liquidar. São medidas da fixture e podem mudar em Sepolia com compilador, estado e tarifa de rede.

O atestador publica `custodyUnits`, validade e hash da posição de origem por ativo em `attest`; o endereço do atestador e a data ficam na própria transação. Se a posição atestada cai abaixo de `totalSupply`, `mintPaused` liga automaticamente. Mesmo se o proprietário desligar a pausa, `mint` exige atestação válida e cobertura após a emissão. Transferências existentes continuam possíveis. A fonte de custódia é **simulada e declarada pelo atestador**; o hash permite conferir qual snapshot foi usado, mas não representa custódia real nem prova independente. Testes cobrem divergência e tentativa de contorno.

O serviço em `server/reserve-attestor.mjs` valida rede, contrato, quatro ativos, prazo e quantidades, lê `totalSupply` antes de publicar cada atestação e confere a pausa resultante. O comando `npm run attest:reserves -- data/reserves.json` usa a chave **local** `TESTNET_ATTESTOR_PRIVATE_KEY`, separada da carteira do usuário e ignorada pelo Git. Requer `TESTNET_MARKET_CONTRACT` no `.env` e um JSON local com `chainId`, `contractAddress`, `validUntil` (segundos Unix, até 24 horas) e `assets: [{asset:0,custodyUnits:...},...,{asset:3,custodyUnits:...}]`. O script nunca é executado automaticamente nem presume lastro real.

## Invariantes testadas

- Transferência e liquidação preservam `totalSupply` e a soma dos saldos; nenhuma cota vai para endereço não aprovado.
- Saldo reservado por oferta aberta não pode ser transferido por fora, inclusive via delegado.
- Revogação entre proposta e aceite bloqueia a liquidação sem alterar saldos.
- Expiração, cancelamento e segundo aceite não liquidam uma oferta.
- Sem atestação válida e cobertura suficiente, não há emissão.
- O serviço rejeita posição incompleta, contrato/rede errados e validade inválida; em EVM local, uma atestação menor que o emitido pausa a emissão.
- Sequência pseudoaleatória determinística de 24 transferências verifica conservação e destino elegível após cada operação.

## Sepolia

A página `http://127.0.0.1:4173/testnet-setup.html` prepara a implantação pela **MetaMask da carteira operadora** em Sepolia. Ela confere o endereço público configurado e a rede, mostra o pedido de assinatura da própria MetaMask e aguarda duas confirmações. O usuário decide se assina; nenhuma chave privada entra no projeto. É necessário ETH de teste para gás. A página salva endereço e hash no navegador e oferece links ao explorador.

Depois da implantação, `http://127.0.0.1:4173/testnet-market.html` lê o contrato em Sepolia e oferece ações reais de testnet com assinatura na MetaMask: aprovação/revogação de carteiras pelo gestor, atestação pelo atestador, emissão pelo proprietário, transferência pelo titular, oferta, proposta, aceite e cancelamento. A tela confere o identificador do contrato, mostra saldos, regras, ofertas/propostas recentes e link da última transação no explorador. Para demonstrar uma troca, use contas **de teste distintas** controladas no navegador e selecione a conta correspondente antes de cada ação. O titular precisa confirmar cada transação; o aplicativo não importa frase de recuperação.

Uma tentativa proibida normalmente é rejeitada na estimativa de gás e por isso não aparece no explorador. Na tela técnica, a caixa “Registrar tentativa bloqueada” informa o custo e fixa um limite de gás para permitir que a MetaMask ofereça o envio mesmo se a execução reverter. Se o usuário confirmar e a rede incluir a transação, o link exibirá o status de falha no explorador. Este recurso deve ser usado somente com ETH de teste.

**Estado atual:** contrato compilado e validado em EVM local. Uma carteira de teste com ETH de Sepolia pode usar a tela técnica ou os comandos documentados no [README](../../README.md) para implantar, aprovar, atestar e negociar em Sepolia. O roteiro grava os hashes confirmados no manifesto público.

## Limites

O mercado é um cenário reduzido, com aprovação por endereço e custódia simulada. O oráculo de valor diário das cotas funciona em um contrato separado. O gestor/atestador são endereços únicos, sem timelock ou governança de múltiplas assinaturas. Ganache é dependência de desenvolvimento para testes locais e não participa da aplicação publicada.
