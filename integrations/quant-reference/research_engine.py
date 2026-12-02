"""Reference primitives for next-session return uncertainty and stress research."""
import math
from datetime import datetime, timedelta

import numpy as np
from scipy.stats import norm, t

TARGET = "NEXT_SESSION_SAME_CONTRACT_OPEN_TO_CLOSE_LOG_RETURN_PERCENT"
DECISION = "NO TRADE — EDGE INSUFFICIENT"


def estimate(model, realized_percent, previous_variance, config):
    if model not in {"EWMA","STUDENT_T_GARCH"}:
        raise ValueError("UNKNOWN_MODEL")
    if not math.isfinite(previous_variance) or previous_variance <= 0 or not math.isfinite(realized_percent):
        raise ValueError("INVALID_VARIANCE_INPUT")
    try:
        if model == "EWMA":
            decay = config["decay"]
            if not 0 < decay < 1:
                raise ValueError("INVALID_PARAMETERS")
            variance = decay * previous_variance + (1-decay) * realized_percent**2
        else:
            omega, alpha, beta = (config[x] for x in ("omega","alpha","beta"))
            if not all(map(math.isfinite, (omega,alpha,beta))) or omega <= 0 or min(alpha,beta)<0 or alpha+beta>=1:
                raise ValueError("INVALID_PARAMETERS")
            variance = omega + alpha*realized_percent**2 + beta*previous_variance
    except OverflowError as exc:
        raise ValueError("INVALID_VARIANCE_OUTPUT") from exc
    if not math.isfinite(variance) or variance <= 0:
        raise ValueError("INVALID_VARIANCE_OUTPUT")
    return variance


def return_band(model, variance, nominal):
    if model not in {"EWMA","STUDENT_T_GARCH","EWMA_T7"}:
        raise ValueError("UNKNOWN_MODEL")
    if not math.isfinite(variance) or variance<=0 or not 0<nominal<1:
        raise ValueError("INVALID_BAND_INPUT")
    distribution = norm if model == "EWMA" else t(7,scale=math.sqrt(5/7))
    width = float(distribution.ppf((1+nominal)/2)*math.sqrt(variance))
    return [-width,width]


def research_forecast(product, model, realized, previous, config):
    if product not in ("STANDARD","MINI"):
        raise ValueError("UNKNOWN_PRODUCT")
    variance = estimate(model,realized,previous,config)
    return {"product":product,"model":model,"target":TARGET,"variance_pct2":variance,
            "sigma_pct":math.sqrt(variance),"bands_pct":{str(p):return_band(model,variance,p) for p in (.8,.95)},
            "sizing_lots":None,"decision":DECISION}


def scenario_loss(side, lot, entry, gap_pct, follow_pct, slippage_inr_mmbtu, fees):
    if side not in (-1,1) or lot<=0 or entry<=0 or min(slippage_inr_mmbtu,fees)<0:
        raise ValueError("INVALID_SCENARIO")
    if not all(map(math.isfinite,(lot,entry,gap_pct,follow_pct,slippage_inr_mmbtu,fees))):
        raise ValueError("INVALID_SCENARIO")
    movement = entry*math.expm1((gap_pct+follow_pct)/100)
    return max(0., -side*movement*lot + slippage_inr_mmbtu*lot + fees)


def interval_score(y, low, high, nominal):
    alpha = 1-nominal
    return high-low+2/alpha*(np.maximum(low-y,0)+np.maximum(y-high,0))


def score_outcome(forecast, outcome):
    """Score a previously persisted forecast against its exact target bar."""
    key = ("product","contract_id","target_session")
    if any(not forecast.get(k) or forecast[k] != outcome.get(k) for k in key):
        raise ValueError("OUTCOME_IDENTITY_MISMATCH")
    as_of = datetime.fromisoformat(forecast["as_of"])
    opened = datetime.fromisoformat(outcome["open_at"])
    closed = datetime.fromisoformat(outcome["close_at"])
    available = datetime.fromisoformat(outcome["available_at"])
    if (any(ts.utcoffset() != timedelta(0) for ts in (as_of,opened,closed,available))
            or not as_of < opened < closed <= available):
        raise ValueError("OUTCOME_CLOCK_INVALID")
    open_price, close_price = outcome["open"],outcome["close"]
    if not all(math.isfinite(x) and x>0 for x in (open_price,close_price)):
        raise ValueError("INVALID_OUTCOME")
    outcome_return = 100*(math.log(close_price)-math.log(open_price))
    variance=forecast["variance_pct2"]
    return {"forecast_id":forecast["forecast_id"],"outcome_id":outcome["outcome_id"],
            "return_pct":outcome_return,"qlike":math.log(variance)+outcome_return**2/variance,
            "covered":{k:lo<=outcome_return<=hi for k,(lo,hi) in forecast["bands_pct"].items()}}
