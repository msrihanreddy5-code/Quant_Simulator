import yfinance as yf
import numpy as np
from scipy.stats import norm
from typing import List, Optional

def fetch_historical_prices(ticker: str, period: str = "5y") -> List[float]:
    """Fetch closing prices from yfinance."""
    data = yf.download(tickers=[ticker], period=period, progress=False)
    if data.empty or "Close" not in data:
        raise RuntimeError(f"Data not found for ticker: {ticker}")
    return data["Close"].dropna().values.flatten().tolist()

def calculate_log_returns(prices: List[float]) -> List[float]:
    """Compute daily logarithmic returns from prices."""
    arr = np.array(prices)
    return np.log(arr[1:] / arr[:-1]).tolist()

def estimate_annualized_volatility(log_returns: List[float], days_per_year: int = 252) -> float:
    """Calculate annualized volatility from daily log returns."""
    return float(np.std(log_returns, ddof=1) * np.sqrt(days_per_year))

def estimate_annualized_drift(log_returns: List[float], days_per_year: int = 252) -> float:
    """Calculate annualized drift from daily log returns."""
    return float(np.mean(log_returns) * days_per_year)

def simulate_gbm(
    initial_price: float,
    drift: float,
    volatility: float,
    days: int = 252,
    paths: int = 10000,
    seed: Optional[int] = None
) -> np.ndarray:
    """Simulate Geometric Brownian Motion paths vectorized."""
    rng = np.random.default_rng(seed)
    dt = 1.0 / 252.0
    z = rng.standard_normal((paths, days))
    growth_factors = np.exp((drift - 0.5 * volatility**2) * dt + volatility * np.sqrt(dt) * z)
    return initial_price * np.cumprod(growth_factors, axis=1)

def price_monte_carlo_option(
    initial_price: float,
    strike: float,
    risk_free_rate: float,
    volatility: float,
    time_to_maturity: float,
    option_type: str = "call",
    paths: int = 10000,
    seed: Optional[int] = None
) -> float:
    """Price European option using Monte Carlo simulation."""
    days = max(1, int(time_to_maturity * 252))
    sim_paths = simulate_gbm(initial_price, risk_free_rate, volatility, days, paths, seed)
    final_prices = sim_paths[:, -1]
    
    payoffs = np.maximum(final_prices - strike, 0) if option_type == "call" else np.maximum(strike - final_prices, 0)
    return float(np.exp(-risk_free_rate * time_to_maturity) * np.mean(payoffs))

def price_black_scholes(
    initial_price: float,
    strike: float,
    risk_free_rate: float,
    volatility: float,
    time_to_maturity: float,
    option_type: str = "call"
) -> float:
    """Price European option using Black-Scholes formula."""
    if time_to_maturity <= 0:
        return float(max(initial_price - strike, 0) if option_type == "call" else max(strike - initial_price, 0))
        
    d1 = (np.log(initial_price / strike) + (risk_free_rate + 0.5 * volatility**2) * time_to_maturity) / (volatility * np.sqrt(time_to_maturity))
    d2 = d1 - volatility * np.sqrt(time_to_maturity)
    
    if option_type == "call":
        price = initial_price * norm.cdf(d1) - strike * np.exp(-risk_free_rate * time_to_maturity) * norm.cdf(d2)
    else:
        price = strike * np.exp(-risk_free_rate * time_to_maturity) * norm.cdf(-d2) - initial_price * norm.cdf(-d1)
    
    return float(price)
