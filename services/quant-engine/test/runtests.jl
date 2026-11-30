using Test, DamluQuant
@test isempty(filter(w -> w.hurstExponent !== nothing, regime(zeros(64)).windows))
@test_throws ArgumentError regime([1.0])
@test_throws ArgumentError regime(fill(true, 64))
@test optimize(10).usdWeight == 0
o = optimize(10000)
@test o.usdWeight + o.brlWeight ≈ 1
@test all(p->p.stable, stability(100,200,0.0).grid)
r = diversification(1000,10,"heston_jump")
@test r.paths == 1000
@test r.percentiles.p10 <= r.percentiles.p50 <= r.percentiles.p90
@test r.cvar95 >= -r.percentiles.p10
include(joinpath(@__DIR__,"..","server.jl"))
stressRequest = HTTP.Request("POST", "/quant/market-stability", [], """{"spreadBps":100,"earlyExitBps":200,"shock":0}""")
stressResponse = handle(stressRequest)
@test stressResponse.status == 200
@test length(JSON3.read(stressResponse.body).grid) == 9
@test handle(HTTP.Request("POST","/quant/portfolio-optimize",[],"{}")).status == 422
@test handle(HTTP.Request("POST","/quant/portfolio-optimize",[],"null")).status == 422
@test handle(HTTP.Request("GET","/quant/portfolio-optimize")).status == 404
