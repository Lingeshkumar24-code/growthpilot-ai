"""Deterministic, clearly labeled template generators.

These are not AI. They fill fixed structures from the user's inputs and leave bracketed
placeholders wherever a fact must come from the user, so nothing about products, customers
or results is invented. Replace with a configured LLM provider when one is available.
"""


CONTENT_TYPES = (
    "blog", "website_copy", "product_description", "newsletter", "marketing_email",
    "linkedin_post", "instagram_caption", "facebook_post", "video_script", "ad_copy",
    "landing_page", "promo_message", "press_release",
)

PLATFORMS = ("linkedin", "instagram", "facebook", "x", "youtube")


def content_body(content_type: str, title: str, audience: str | None, tone: str | None,
                 keywords: str | None, objective: str | None, cta: str | None, business: str) -> str:
    who = audience or "[describe your audience]"
    voice = tone or "clear and friendly"
    topics = keywords or "[add keywords]"
    goal = objective or "[state the goal]"
    action = cta or "[add a call to action]"
    head = f"{title} — {business}"
    if content_type in ("linkedin_post", "facebook_post"):
        return (f"{title}\n\nFor {who}: [one sentence on the problem you solve].\n\n"
                f"[Two or three sentences in a {voice} voice about {topics}.]\n\nGoal: {goal}\n{action}")
    if content_type == "instagram_caption":
        return f"[Hook for {who}] ✨\n\n[Short line on {topics}].\n\n{action}\n\n#{(topics.split(',')[0].strip() or 'business').replace(' ', '')}"
    if content_type == "ad_copy":
        return f"Headline: [benefit for {who}]\nBody: [one concrete benefit about {topics}]\nCTA: {action}"
    if content_type == "video_script":
        return (f"HOOK (0-5s): [attention-grabbing line for {who}]\n"
                f"PROBLEM (5-15s): [the problem {who} faces]\n"
                f"SOLUTION (15-40s): [how you help, in a {voice} tone, about {topics}]\n"
                f"CTA (40-50s): {action}")
    if content_type == "press_release":
        return (f"{head}\n\nFOR IMMEDIATE RELEASE\n\n[City, date] — [Announcement about {topics}].\n"
                f"[Quote from a named spokesperson — to be approved by them].\n\nAbout {business}: [boilerplate].")
    if content_type == "promo_message":
        return f"[Offer for {who}]: {topics}. {action}. [Terms and end date]."
    if content_type == "newsletter":
        return f"{head}\n\nHello {who},\n\n[Update on {topics}.]\n\n{action}"
    if content_type == "marketing_email":
        return f"Hello,\n\n[Why {who} should care about {topics}].\n\n{action}\n\n— {business}"
    if content_type == "product_description":
        return f"{title}\n\n[What it is]\n[Who it is for: {who}]\nKey features: [list features you can verify]\n{action}"
    if content_type == "landing_page":
        return (f"Headline: [outcome for {who}]\nSubheadline: [how {business} helps with {topics}]\n"
                f"Section: [three benefits]\nCTA: {action}")
    # blog, website_copy and anything else
    return (f"{head}\n\nIntroduction: [why {who} cares about {topics}].\n\n"
            f"Body: [explain {topics} in a {voice} tone; cite sources for any statistic].\n\n"
            f"Conclusion: {goal}. {action}")


def followup_draft(lead_name: str, company: str | None, business: str, purpose: str | None) -> tuple[str, str]:
    subject = f"Following up{' on ' + company if company else ''}"
    body = (
        f"Hi {lead_name.split()[0] if lead_name.strip() else 'there'},\n\n"
        f"{purpose or '[Reason for following up — e.g., the conversation we had last week]'}.\n\n"
        f"[Specific next step you are proposing, with a date].\n\n"
        f"Best,\n{business}\n\n"
        f"[Reply STOP or use the unsubscribe link to opt out — add your real footer before sending.]"
    )
    return subject, body


def campaign_strategy(name: str, product: str | None, audience: str | None, objective: str | None,
                      channels: list[dict], duration_days: int) -> dict:
    channel_names = [c["name"] for c in channels]
    half = max(duration_days // 2, 1)
    return {
        "source": "template",
        "note": "Template strategy. Replace the bracketed placeholders with verified facts before use.",
        "personas": [{
            "name": "Primary audience",
            "description": f"{audience or '[define the audience]'} who need {product or '[your product]'}",
        }],
        "value_proposition": "[State the specific benefit customers get, in your own words]",
        "funnel": [
            {"stage": "Awareness", "channels": channel_names},
            {"stage": "Consideration", "channels": channel_names[:2] or channel_names},
            {"stage": "Conversion", "channels": channel_names[:1] or channel_names},
        ],
        "email_sequence": [
            {"day": 0, "purpose": "Introduce the offer"},
            {"day": half, "purpose": "Share a proof point"},
            {"day": duration_days, "purpose": "Clear call to action"},
        ],
        "kpis": ["Leads created", "Qualified leads", "Cost per lead", "Conversion rate"],
        "ab_tests": [f"Compare two subject lines for the first email in '{name}'"],
        "goal": objective or "[state the business objective]",
    }
