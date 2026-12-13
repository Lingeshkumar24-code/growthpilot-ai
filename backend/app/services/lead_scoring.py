"""Deterministic, explainable lead scoring (rule-based baseline).

Each factor is an input value in [0, 100]. The score is a weighted average of
the factors that are present. Missing factors are excluded and the remaining
weights are renormalized, so the result is never silently biased toward zero.
"""

from typing import Mapping, Optional

DEFAULT_WEIGHTS: dict[str, float] = {
    "profile_fit": 0.25,
    "engagement": 0.25,
    "purchase_intent": 0.30,
    "budget_suitability": 0.10,
    "recent_activity": 0.10,
}


def validate_weights(weights: Mapping[str, float]) -> dict[str, float]:
    """Return weights normalized to sum to 1. Raises ValueError on bad input."""
    if set(weights) != set(DEFAULT_WEIGHTS):
        raise ValueError(f"weights must contain exactly: {sorted(DEFAULT_WEIGHTS)}")
    if any(w < 0 for w in weights.values()):
        raise ValueError("weights must be non-negative")
    total = sum(weights.values())
    if total <= 0:
        raise ValueError("weights must sum to a positive value")
    return {k: v / total for k, v in weights.items()}


def classify(score: float) -> str:
    """Hot 75-100, warm 45-74.x, cold below 45."""
    if score >= 75:
        return "hot"
    if score >= 45:
        return "warm"
    return "cold"


def score_lead(
    factors: Mapping[str, Optional[float]],
    weights: Optional[Mapping[str, float]] = None,
) -> dict:
    """Score one lead. Returns score, classification, contributions and missing factors."""
    w = validate_weights(weights or DEFAULT_WEIGHTS)

    present: dict[str, float] = {}
    missing: list[str] = []
    for name in DEFAULT_WEIGHTS:
        value = factors.get(name)
        if value is None:
            missing.append(name)
            continue
        value = float(value)
        if not 0.0 <= value <= 100.0:
            raise ValueError(f"factor '{name}' must be between 0 and 100")
        present[name] = value

    if not present:
        raise ValueError("at least one scoring factor is required")

    present_weight = sum(w[name] for name in present)
    contributions = {
        name: round((w[name] / present_weight) * value, 2) for name, value in present.items()
    }
    score = round(sum(contributions.values()), 1)

    return {
        "score": score,
        "classification": classify(score),
        "method": "weighted_rules_v1",
        "contributions": contributions,
        "missing_factors": missing,
        "calibrated_probability": None,  # heuristic score; not a statistical probability
    }
