from pydantic import BaseModel, Field
from typing import Optional

class SimulationRequest(BaseModel):
    ticker: str = "AAPL"
    period: str = "5y"
    days: int = 252
    paths: int = 10000
    seed: Optional[int] = None

class OptionRequest(BaseModel):
    initial_price: float
    strike: float
    risk_free_rate: float
    sigma: float
    time_to_maturity: float
    option_type: str = Field(default="call", pattern="^(call|put)$")
    paths: int = 10000
    seed: Optional[int] = None
