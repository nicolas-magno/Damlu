# Documentação

Este índice separa os guias executáveis, as evidências de qualidade e o material de contexto do protótipo.

## Guias

- [Hospedagem na Azure](guides/HOSPEDAGEM_AZURE.md)
- [Landing 3D e Lina](guides/LANDING_3D.md)
- [Pix fictício e emissão de cotas](guides/PIX_COTA.md)
- [Mercado secundário e Sepolia](guides/MERCADO.md)
- [Limites jurídicos da sucessão](guides/LIMITES_JURIDICOS_SUCESSAO.md)

## Qualidade e planejamento

- [Matriz de cobertura D01–D10](quality/COBERTURA.md)
- [Verificação das extensões de inteligência](quality/VERIFICACAO_INTELIGENCIA.md)
- [Roteiro de validação com usuários](quality/VALIDACAO_USUARIOS.md)
- [Plano de implementação](IMPLEMENTATION.md)

## Contexto e serviços opcionais

- [Dossiê do Hacklab](contexto/HACKLAB_GLINA_2026_DOSSIE.md)
- [Proposta arquitetural](contexto/DAMLU_ARCHITECTURE.md)
- [Contratos de API propostos](contexto/API_CONTRACTS.md)

Para executar o orquestrador de leitura com Python 3.11 ou superior:

```bash
python3 -m venv .venv
.venv/bin/pip install -r services/ai-orchestrator/requirements.txt
.venv/bin/uvicorn app:app --app-dir services/ai-orchestrator --host 127.0.0.1 --port 8174 --no-access-log
```

Para os cenários quantitativos opcionais com Julia 1.10:

```bash
julia --project=services/quant-engine -e 'using Pkg; Pkg.instantiate()'
julia --project=services/quant-engine services/quant-engine/server.jl
```

As verificações adicionais são `.venv/bin/python -m pytest -q services/ai-orchestrator`, `julia --project=services/quant-engine -e 'using Pkg; Pkg.test()'` e `(cd formal && lake build)`, quando essas ferramentas estiverem instaladas.
