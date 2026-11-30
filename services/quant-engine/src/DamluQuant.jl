module DamluQuant
using Agents, ForwardDiff, Random, Statistics, StochasticDiffEq
import Optimization, OptimizationOptimJL
using Distributions: Poisson

export diversification, optimize, regime, stability

# Scaling of absolute increments of the cumulative log-return process.
function scaling(x, q)
    price = cumsum(vcat(0.0, x))
    lags = [1, 2, 4, 8]
    moments = [mean(abs.(price[1+k:end] .- price[1:end-k]).^q) for k in lags]
    any(iszero, moments) && return nothing
    cov(log.(lags), log.(moments)) / var(log.(lags)) / q
end

# Binomial multiplicative cascade defines the synthetic trading clock of an
# MMAR reference. Conditional Gaussian innovations are scaled by trading time.
function cascade_returns(n, rng)
    mass = [1.0]
    while length(mass) < n
        children = Float64[]
        for parent in mass
            weight = rand(rng,Bool) ? 0.32 : 0.68
            push!(children, parent*weight, parent*(1-weight))
        end
        mass = children
    end
    sqrt.(mass[1:n]) .* randn(rng,n)
end

function regime(returns::AbstractVector)
    32 <= length(returns) <= 4096 &&
        all(x -> x isa Real && !(x isa Bool) && isfinite(x), returns) ||
        throw(ArgumentError("returns"))
    # The scaling exponent and standardized moments are invariant under rescaling.
    samples = Float64.(returns)
    scale = maximum(abs, samples)
    iszero(scale) || (samples ./= scale)
    width = min(64,length(returns))
    reference = cascade_returns(length(returns),Xoshiro(619))
    endpoints = unique(vcat(collect(width:8:length(returns)),length(returns)))
    windows = map(endpoints) do last
        x = samples[last-width+1:last]
        h = scaling(x,2)
        h1, h4 = scaling(x,1), scaling(x,4)
        sigma = std(x; corrected=false)
        benchmark = reference[last-width+1:last]
        (; last, hurstExponent=h, mmarReferenceH=scaling(benchmark,2), regime=isnothing(h) ? "indeterminate" :
            h > 0.5 ? "persistent" : h < 0.5 ? "reverting" : "neutral",
            multifractalSpread=isnothing(h1) || isnothing(h4) ? nothing : h1-h4,
            excessKurtosis=iszero(sigma) ? nothing : mean(((x .- mean(x))./sigma).^4)-3)
    end
    (; windows, fictional=true, sourceId="scaling-demo-v1")
end

function diversification(initialBRL::Real, years::Int, model::String)
    0 < initialBRL <= 1e8 && 1 <= years <= 10 && model in ("gbm","heston_jump") || throw(ArgumentError("scenario"))
    # Log FX and mean-reverting variance, independent Brownian innovations.
    drift(u,p,t) = [0.03-max(u[2],0)/2, 1.8*(0.04-u[2])]
    noise(u,p,t) = [sqrt(max(u[2],0)), model == "gbm" ? 0.0 : 0.25sqrt(max(u[2],0))]
    problem = SDEProblem(drift,noise,[0.0,0.04],(0.0,Float64(years)))
    values = Float64[]
    rng = Xoshiro(2026)
    sampleH = nothing
    for trajectory in 1:1000
        path = StochasticDiffEq.solve(problem,EM(); dt=1/52,adaptive=false,seed=trajectory,saveat=1/52)
        increments = diff(Array(path)[1,:])
        if model == "heston_jump"
            # Conditional sum of N independent normal log jumps.
            for i in eachindex(increments)
                n = rand(rng,Poisson(0.15/52))
                increments[i] += -0.12*n + 0.08sqrt(n)*randn(rng)
            end
        end
        trajectory == 1 && (sampleH = scaling(increments,2))
        push!(values,initialBRL*exp(sum(increments))/1.06^years)
    end
    real = initialBRL/1.06^years
    mixed = (real .+ values)./2
    gains = sort(mixed .- initialBRL)
    p10,p50,p90 = quantile(gains,[.1,.5,.9])
    (; real, dollar=median(values), mixed=median(mixed), percentiles=(;p10,p50,p90),
       cvar95=-mean(gains[1:50]), hurstExponent=sampleH, paths=1000, currency="BRL",
       fictional=true,sourceId="mc-v1-"*model)
end

function optimize(amount::Real)
    0 < amount <= 1e8 || throw(ArgumentError("initialBRL"))
    rng = Xoshiro(73)
    domestic = 0.02 .+ 0.12randn(rng,1000)
    foreign = 0.04 .+ 0.16randn(rng,1000)
    # One FX purchase. The all-domestic corner incurs no conversion charge.
    conversion = .99/1.02
    fee = 10*5/amount
    loss(w) = 1 .- ((1-w).*(1 .+ domestic) .+ (w*conversion-fee).*(1 .+ foreign))
    cvar(x) = mean(sort(x;rev=true)[1:50])
    baseline = cvar(-domestic)
    w, risk = 0.0, baseline
    if fee < conversion
        objective(x,p) = x[2] + mean(max.(loss(x[1]) .- x[2],0))/0.05
        f = Optimization.OptimizationFunction(objective,Optimization.AutoForwardDiff())
        lower = fee/conversion
        prob = Optimization.OptimizationProblem(f,[(1+lower)/2,0.2],lb=[lower,-2.0],ub=[1.0,2.0])
        sol = Optimization.solve(prob,OptimizationOptimJL.Fminbox(OptimizationOptimJL.LBFGS()))
        candidate = clamp(sol.u[1],lower,1)
        if cvar(loss(candidate)) < baseline
            w, risk = candidate, cvar(loss(candidate))
        end
    end
    (; usdWeight=w, brlWeight=1-w, cvar95=risk*amount, currency="BRL",
       fictional=true, sourceId="cvar-demo-fees-v1")
end

@agent struct Holder(NoSpaceAgent)
    cluster::Int
    units::Int
end

function escape(spread, penalty, shock, seed)
    rng = Xoshiro(seed)
    # Shared cluster shocks synchronize redemptions. Forced sales consume a
    # liquidity buffer through price impact; redemption burns the same units.
    model = StandardABM(Holder; rng, agent_step! = (a,m)->nothing)
    for i in 1:80
        add_agent!(model, rand(rng,1:8), 10)
    end
    supply, custody = 800, 820.0
    for day in 1:30
        panic = rand(rng,8) .< shock/(1+penalty/200)
        units = 0
        for holder in allagents(model)
            if holder.units > 0 && panic[holder.cluster]
                units += holder.units
                holder.units = 0
            end
        end
        impact = (units/800)^2 * units * (1+spread/100)
        custody -= units*(1-penalty/10000) + impact
        supply -= units
        custody < supply && return day
    end
    nothing
end

function stability(spread::Int, penalty::Int, shock::Real)
    0 <= spread <= 4990 && 0 <= penalty <= 4990 && 0 <= shock <= 1 || throw(ArgumentError("stress"))
    grid = map(Iterators.product(unique([max(0,spread-10),spread,spread+10]),
                                 unique([max(0,penalty-10),penalty,penalty+10]))) do pair
        s,p = pair
        times = [escape(s,p,shock,seed) for seed in 1:32]
        hits = collect(skipmissing([isnothing(t) ? missing : t for t in times]))
        (; spreadBps=s, earlyExitBps=p, mintPausedRisk=length(hits)/32,
           firstEscape=isempty(hits) ? nothing : minimum(hits), stable=isempty(hits))
    end
    (; grid=vec(grid), fictional=true, sourceId="cluster-stress-v1")
end
end
