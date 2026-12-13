def allocate_budget(budget_cents: int, weights: list[int]) -> list[int]:
    """Split a budget across channels in whole cents. The parts always sum to the budget.

    Uses the largest-remainder method: each channel gets its floor share, then the leftover
    cents go to the channels with the largest fractional parts.
    """
    if budget_cents < 0:
        raise ValueError("budget must be zero or positive")
    if not weights or any(w <= 0 for w in weights):
        raise ValueError("every channel needs a positive weight")
    total = sum(weights)
    shares = [(budget_cents * w) // total for w in weights]
    leftover = budget_cents - sum(shares)
    order = sorted(range(len(weights)), key=lambda i: -((budget_cents * weights[i]) % total))
    for index in order[:leftover]:
        shares[index] += 1
    assert sum(shares) == budget_cents
    return shares
