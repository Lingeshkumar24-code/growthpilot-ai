import pytest

from app.services.lead_scoring import classify, score_lead, validate_weights


def all_factors(value: float) -> dict:
    return {k: value for k in ["profile_fit", "engagement", "purchase_intent", "budget_suitability", "recent_activity"]}


def test_uniform_factors_return_same_score():
    result = score_lead(all_factors(60))
    assert result["score"] == 60.0
    assert result["classification"] == "warm"


def test_weighted_score_matches_hand_calculation():
    factors = {"profile_fit": 80, "engagement": 60, "purchase_intent": 90, "budget_suitability": 50, "recent_activity": 40}
    # 0.25*80 + 0.25*60 + 0.30*90 + 0.10*50 + 0.10*40 = 20 + 15 + 27 + 5 + 4 = 71
    result = score_lead(factors)
    assert result["score"] == 71.0
    assert result["classification"] == "warm"


@pytest.mark.parametrize(
    "score, expected",
    [(100, "hot"), (75, "hot"), (74.9, "warm"), (45, "warm"), (44.9, "cold"), (0, "cold")],
)
def test_classification_boundaries(score, expected):
    assert classify(score) == expected


def test_missing_factors_are_renormalized_and_reported():
    result = score_lead({"purchase_intent": 80, "engagement": None})
    assert result["score"] == 80.0
    assert "engagement" in result["missing_factors"]
    assert "profile_fit" in result["missing_factors"]


def test_no_factors_raises():
    with pytest.raises(ValueError):
        score_lead({})


def test_out_of_range_factor_raises():
    with pytest.raises(ValueError):
        score_lead({"profile_fit": 120})


def test_custom_weights_are_normalized():
    weights = {"profile_fit": 2, "engagement": 2, "purchase_intent": 4, "budget_suitability": 1, "recent_activity": 1}
    normalized = validate_weights(weights)
    assert pytest.approx(sum(normalized.values())) == 1.0
    assert pytest.approx(normalized["purchase_intent"]) == 0.4


def test_invalid_weights_raise():
    with pytest.raises(ValueError):
        validate_weights({"profile_fit": 1})
    with pytest.raises(ValueError):
        validate_weights({k: 0 for k in ["profile_fit", "engagement", "purchase_intent", "budget_suitability", "recent_activity"]})


def test_calibrated_probability_is_not_claimed():
    assert score_lead(all_factors(50))["calibrated_probability"] is None
