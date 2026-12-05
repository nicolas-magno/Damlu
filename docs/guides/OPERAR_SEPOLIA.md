# Operar no mercado secundário

Acesso: Carteira → Mercado secundário → Operar em Sepolia. A página retorna à Carteira pelo cabeçalho. Ela negocia unidades de EUR, GBP e USD e créditos BRL do contrato `DamluMarket`; não negocia as cotas de investimento do catálogo.

## Fluxo do cliente

1. Conectar a MetaMask. A aplicação verifica Sepolia, bytecode e identificador `DAMLU_MARKET_V1`. O endereço vem da implantação pública/configuração ou da implantação salva neste navegador. Sem endereço, a tela explica como obtê-lo; não cria saldos ou ofertas locais para substituir o contrato.
2. Consultar saldo disponível, reservas e condições da carteira. A aprovação e a jurisdição são lidas do contrato. A carência usa o horário do bloco consultado.
3. Comprar: escolher uma oferta visível e informar preço em reais. Vender: escolher moeda, quantidade inteira, preço pedido e validade. Transferir: informar moeda, endereço e quantidade. Os créditos BRL continuam em centavos no contrato; a interface os apresenta em reais.
4. Revisar antes de assinar: uma chamada de leitura executa a operação sem gravá-la, e a estimativa de gás acompanha quantidade, preço, spread, penalidade e valor líquido. Essa etapa não solicita uma transação.
5. Confirmar na MetaMask. A aplicação confere novamente conta, rede e regras. O contrato revalida na execução; confirmação da interface não garante liquidação se uma regra mudar antes da mineração. Aguarda duas confirmações e oferece o comprovante no explorador.
6. Acompanhar: o vendedor pode aceitar uma proposta ou cancelar sua oferta; o comprador pode retirar a própria proposta. Ofertas expiradas não recebem propostas nem aceite. O vendedor pode cancelar uma oferta expirada para liberar as unidades reservadas.

As consultas mostram até 60 ofertas e 60 propostas recentes. Eventos de liquidação são consultados desde o bloco de implantação salvo, ou nos últimos 1.000 blocos se ele for desconhecido, com até oito comprovantes exibidos. Não é um indexador histórico completo.

## Regras econômicas e permissões

O preço pedido é a referência da oferta, sem representar uma cotação comercial em tempo real. A revisão compara o preço proposto com esse pedido. Spread e penalidade vêm do contrato, com arredondamento inteiro idêntico à EVM. O desconto não é uma taxa; ele reduz o preço negociado. O comprador paga o bruto e o vendedor recebe bruto menos spread e eventual penalidade.

O exemplo de 30 unidades a R$ 5,06, spread de 1% e penalidade de 2% resulta em R$ 151,80 brutos, R$ 1,51 de spread, R$ 3,03 de penalidade e R$ 147,26 líquidos. A penalidade deixa de incidir quando o horário do bloco alcança `penaltyUntil`. Publicar oferta reserva unidades; propor compra não reserva créditos BRL. O aceite troca os dois lados atomicamente.

O cliente compara esse líquido com as condições de resgate do produto. A página não presume um custo de resgate nem garante comprador. O mercado transfere moedas existentes, sem substituir emissões primárias.

Administração fica recolhida e só aparece aos papéis lidos do contrato: gestor para aprovação/revogação, jurisdições e taxas; atestador para custódia; proprietário para emissão. O contrato continua sendo a autoridade de acesso. A tela não recebe dados pessoais nem chaves privadas.

Lastro mostra custódia declarada, quantidade emitida, validade da atestação e pausa de emissão. A declaração manual não é uma prova independente de custódia. Uma tentativa bloqueada normalmente fica apenas na interface; o teste técnico de bloqueio, optativo, pede confirmação explícita antes de enviar uma transação que pode reverter e gastar gás de teste.

## Verificação

- `npm run build:testnet-market` gera o bundle a partir de `src/testnet-market.js` e dos módulos de cálculo e apresentação.
- `npm test` cobre regras do contrato, conservação de saldos, revogação, expiração, lastro e o cálculo exato de custos da interface.
- `node tests/testnet-market-browser.mjs` usa o contrato compilado em Ganache com chain ID de Sepolia e uma ponte EIP-1193 de teste. Verifica seleção de oferta, revisão sem envio, revogação entre revisão e assinatura, proposta, aceite, publicação/cancelamento, transferência bloqueada, papéis e layout móvel.

O teste local não comprova uma implantação pública nem transações em Sepolia. Estas dependem de contrato implantado, carteira autorizada e ETH de teste, com assinatura do titular.
