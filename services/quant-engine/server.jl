using DamluQuant, HTTP, JSON3
const routes = Dict(
    "/quant/diversification-mc" => ([:initialBRL,:years,:model], x->diversification(x.initialBRL,x.years,String(x.model))),
    "/quant/portfolio-optimize" => ([:initialBRL], x->optimize(x.initialBRL)),
    "/quant/regime-hurst" => ([:returns], x->regime(collect(x.returns))),
    "/quant/market-stability" => ([:spreadBps,:earlyExitBps,:shock], x->stability(x.spreadBps,x.earlyExitBps,x.shock)))
function handle(req)
    req.method == "POST" && haskey(routes,req.target) || return HTTP.Response(404)
    length(req.body) <= 100000 || return HTTP.Response(413)
    fields, compute = routes[req.target]
    try
        x = JSON3.read(req.body)
        x isa JSON3.Object || return HTTP.Response(422)
        Set(keys(x)) == Set(fields) || return HTTP.Response(422)
        any(v->v isa Bool,values(x)) && return HTTP.Response(422)
        return HTTP.Response(200,["Content-Type"=>"application/json"],JSON3.write(compute(x)))
    catch err
        err isa InterruptException && rethrow()
        if err isa ArgumentError || err isa MethodError || err isa DomainError
            return HTTP.Response(422)
        end
        @error "Quantitative scenario failed" exception=typeof(err)
        return HTTP.Response(500)
    end
end
if abspath(PROGRAM_FILE) == @__FILE__
    HTTP.serve(handle,"127.0.0.1",8175)
end
