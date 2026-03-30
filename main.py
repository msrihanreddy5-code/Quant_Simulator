from fastapi import FastAPI, HTTPException
from typing import Dict, Any
from models import SimulationRequest, OptionRequest
import finance

app = FastAPI(title="Finance Simulation API")

@app.get("/")
def health_check() -> Dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}

@app.post("/simulate")
def simulate(request: SimulationRequest) -> Dict[str, Any]:
    """Simulate GBM from historical ticker data."""
    try:
        prices = finance.fetch_historical_prices(request.ticker, request.period)
        log_returns = finance.calculate_log_returns(prices)
        vol = finance.estimate_annualized_volatility(log_returns)
        drift = finance.estimate_annualized_drift(log_returns)
        initial_price = prices[-1]

        paths = finance.simulate_gbm(
            initial_price=initial_price,
            drift=drift,
            volatility=vol,
            days=request.days,
            paths=request.paths,
            seed=request.seed
        )
        final_prices = paths[:, -1]
        
        return {
            "mean_final_price": float(final_prices.mean()),
            "std_deviation": float(final_prices.std()),
            "min_final_price": float(final_prices.min()),
            "max_final_price": float(final_prices.max())
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/option-price")
def option_price(request: OptionRequest) -> Dict[str, float]:
    """Price option using Monte Carlo."""
    try:
        price = finance.price_monte_carlo_option(
            initial_price=request.initial_price,
            strike=request.strike,
            risk_free_rate=request.risk_free_rate,
            volatility=request.sigma,
            time_to_maturity=request.time_to_maturity,
            option_type=request.option_type,
            paths=request.paths,
            seed=request.seed
        )
        return {"price": price}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/black-scholes")
def black_scholes(request: OptionRequest) -> Dict[str, float]:
    """Price option using Black-Scholes."""
    try:
        price = finance.price_black_scholes(
            initial_price=request.initial_price,
            strike=request.strike,
            risk_free_rate=request.risk_free_rate,
            volatility=request.sigma,
            time_to_maturity=request.time_to_maturity,
            option_type=request.option_type
        )
        return {"price": price}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
