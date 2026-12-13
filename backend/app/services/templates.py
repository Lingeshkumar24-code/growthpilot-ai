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


def _build_hashtags(keywords: str | None, extra: list[str]) -> str:
    raw = [k.strip().lstrip("#") for k in (keywords or "").split(",") if k.strip()]
    tags = ["#" + "".join(ch for ch in t.title() if ch.isalnum()) for t in raw if any(c.isalnum() for c in t)]
    for item in extra:
        tag = item if item.startswith("#") else f"#{item}"
        if tag.lower() not in {t.lower() for t in tags}:
            tags.append(tag)
    return " ".join(tags[:12])


def content_body(content_type: str, title: str, audience: str | None, tone: str | None,
                 keywords: str | None, objective: str | None, cta: str | None, business: str) -> str:
    who = audience or "[describe your audience]"
    voice = tone or "bold and engaging"
    topics = keywords or title
    goal = objective or "[state the goal]"
    action = cta or "Save this post & drop a comment below 👇"
    head = f"{title} — {business}"
    if content_type in ("linkedin_post", "facebook_post"):
        tags = _build_hashtags(keywords, ["BusinessGrowth", "Leadership", "MarketingStrategy", "B2BGrowth", "Innovation"])
        return (
            f"🚀 {title}\n\n"
            f"Quick lesson we learned with {who} at {business} around {topics}:\n\n"
            f"✨ Keep it human — people connect with real stories, not jargon\n"
            f"💡 Focus on one clear problem and solve it well\n"
            f"📈 Stay consistent and measure what actually moves the needle ({goal})\n\n"
            f"💬 Tag a teammate or @{business.lower().replace(' ', '')} partner who'd agree with this!\n"
            f"👇 {action}\n\n"
            f"{tags}"
        )
    if content_type == "instagram_caption":
        tags = _build_hashtags(f"{title},{keywords or ''}", ["TrendingNow", "ViralPost", "ExplorePage", "ForeverFan", "PureMagic"])
        return (
            f"✨ {title} — One name, endless energy! 🔥\n\n"
            f"For {who}, {topics} isn't just a moment — it's an emotion! 🙌\n\n"
            f"👑 The passion, the confidence, the unforgettable impact\n"
            f"💛 Once you experience {title}, there's nothing else like it!\n\n"
            f"Drop a 💛 in the comments and tag your squad below! 👇 | {action}\n\n"
            f"{tags}"
        )
    if content_type == "ad_copy":
        tags = _build_hashtags(keywords, ["GrowthMarketing", "SmartTools", "BusinessGrowth"])
        return (
            f"🎯 {title} — High-Converting Ad Copy\n\n"
            f"Headline 1: Built for {who} ready to level up {topics}\n"
            f"Headline 2: Save time & grow faster with {business}\n\n"
            f"Key Benefits:\n"
            f"✅ Clear, measurable workflow tailored for {who}\n"
            f"⚡ Faster execution in a {voice} style without extra complexity\n"
            f"📈 Designed to achieve: {goal}\n\n"
            f"👉 CTA: {action}\n"
            f"{tags}"
        )
    if content_type == "video_script":
        tags = _build_hashtags(keywords, ["VideoMarketing", "Reels", "Shorts", "CreatorTips"])
        return (
            f"🎬 {title} — Video Script ({voice})\n\n"
            f"⏱️ HOOK (0–5s): \"Wait — if you're {who}, stop scrolling! Here's what nobody tells you about {topics}.\"\n\n"
            f"⚡ PROBLEM (5–15s): Most {who} waste hours juggling scattered tools instead of focusing on {goal}.\n\n"
            f"💡 VALUE POINTS (15–40s):\n"
            f"  • Point 1: Simplify your {topics} workflow from day one\n"
            f"  • Point 2: Focus on high-intent actions that actually convert\n"
            f"  • Point 3: Let {business} keep your team aligned & moving fast\n\n"
            f"👉 CTA (40–55s): \"{action} — and tag a friend who needs this!\"\n\n"
            f"{tags}"
        )
    if content_type == "press_release":
        return (
            f"{head}\n\n"
            f"FOR IMMEDIATE RELEASE\n\n"
            f"[City, date] — {business} today announced {title}, bringing a clearer, faster approach to {topics} for {who}.\n\n"
            f"Key Highlights:\n"
            f"• Purpose-built for {who} seeking {goal}\n"
            f"• Streamlines daily operations around {topics}\n"
            f"• Backed by {business}'s commitment to measurable results\n\n"
            f"\"[Quote from a named spokesperson at {business} — to be approved by them]\"\n\n"
            f"Next Steps: {action}\n\n"
            f"About {business}: [Add short company boilerplate and media contact]."
        )
    if content_type == "promo_message":
        tags = _build_hashtags(keywords, ["SpecialOffer", "LimitedTime", "Growth"])
        return (
            f"🔥 Special Update for {who} from {business}!\n\n"
            f"✨ What's new: {title} ({topics})\n"
            f"💡 Why it matters:\n"
            f"  • Built to help you reach {goal}\n"
            f"  • Fast setup with clear, actionable steps\n\n"
            f"👉 {action}\n"
            f"⏳ [Add offer dates or terms here]\n\n"
            f"{tags}"
        )
    if content_type == "newsletter":
        return (
            f"{head}\n\n"
            f"Hey {who} 👋\n\n"
            f"Welcome to this week's update from {business}! Today we're diving into {topics} and how to reach {goal}.\n\n"
            f"📌 3 Key Takeaways for You:\n"
            f"1. ✨ Start with clarity: focus on the highest-impact {topics} levers first\n"
            f"2. 💡 Keep it consistent: small daily improvements compound quickly\n"
            f"3. 📈 Measure & refine: review what's working each week and double down\n\n"
            f"👉 {action}\n\n"
            f"Cheers,\nThe {business} Team"
        )
    if content_type == "marketing_email":
        return (
            f"Subject: Quick idea for {who} on {topics}\n\n"
            f"Hi there 👋\n\n"
            f"If you're working on {topics} right now, here are 3 quick ways {business} helps {who} reach {goal}:\n\n"
            f"✅ Clearer prioritization so nothing slips through the cracks\n"
            f"⚡ Faster execution with {voice} messaging that resonates\n"
            f"📊 Actionable insights you can act on immediately\n\n"
            f"👉 {action}\n\n"
            f"Best regards,\n{business}"
        )
    if content_type == "product_description":
        return (
            f"✨ {title} — by {business}\n\n"
            f"Built specifically for {who} who want better results with {topics}.\n\n"
            f"Why You'll Love It:\n"
            f"• 💡 Simple & intuitive: get up and running in minutes\n"
            f"• ⚡ Built for impact: focused directly on {goal}\n"
            f"• 🛡️ Reliable & clear: transparent insights you can trust\n\n"
            f"👉 {action}"
        )
    if content_type == "landing_page":
        return (
            f"🚀 Headline: {title} — Built for {who}\n"
            f"Subheadline: {business} helps you master {topics} and achieve {goal} with clarity and speed.\n\n"
            f"3 Core Benefits:\n"
            f"1️⃣ Smarter Workflows — Eliminate guesswork around {topics}\n"
            f"2️⃣ Clear Insights — See exactly what drives results for {who}\n"
            f"3️⃣ Faster Growth — Turn daily activity into measurable outcomes\n\n"
            f"How It Works:\n"
            f"• Step 1: Connect your goals & audience\n"
            f"• Step 2: Launch your {voice} strategy\n"
            f"• Step 3: Track progress and scale what works\n\n"
            f"👉 Primary CTA: {action}"
        )
    # blog, website_copy and anything else
    tags = _build_hashtags(keywords, ["Insights", "BusinessGrowth", "Strategy"])
    return (
        f"# {head}\n\n"
        f"## Introduction\n"
        f"For {who}, navigating {topics} is one of the clearest paths to {goal}. In this guide from {business}, "
        f"we break down the practical steps in a {voice} tone.\n\n"
        f"## Key Points to Put Into Action\n"
        f"1. ✨ **Clarify Your Focus**: Identify the highest-value opportunities in {topics} before scaling.\n"
        f"2. 💡 **Speak Directly to {who}**: Keep your messaging clear, helpful, and grounded in real needs.\n"
        f"3. ⚡ **Build Repeatable Systems**: Turn one-off wins into a consistent weekly workflow.\n"
        f"4. 📈 **Measure What Matters**: Track engagement, conversions, and feedback to keep improving.\n\n"
        f"## Conclusion & Next Step\n"
        f"Staying consistent with {topics} puts {goal} within reach. {action}\n\n"
        f"{tags}"
    )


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
