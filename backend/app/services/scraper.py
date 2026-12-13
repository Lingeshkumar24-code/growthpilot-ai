"""Web scraping service powered by Bright Data (with safe direct-HTTP fallback)."""

from __future__ import annotations

import html
import ipaddress
import re
from urllib.parse import urlparse

import httpx

from app.core.config import settings

BRIGHTDATA_ENDPOINT = "https://api.brightdata.com/request"
MAX_SCRAPE_CHARS = 10000
SCRIPT_STYLE_RE = re.compile(r"<(script|style|noscript)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")


class ScrapeError(Exception):
    """Raised when a URL cannot be scraped safely."""


def brightdata_configured() -> bool:
    return bool(settings.brightdata_api_key)


def _validate_public_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ScrapeError("URL must start with http:// or https://")
    host = (parsed.hostname or "").lower()
    if host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        raise ScrapeError("Local or private network URLs cannot be scraped")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local:
            raise ScrapeError("Private IP addresses cannot be scraped")
    except ValueError:
        pass
    return parsed.geturl()


def _extract_text(raw_html: str, fallback_title: str) -> tuple[str, str]:
    title_match = TITLE_RE.search(raw_html)
    title = html.unescape(WS_RE.sub(" ", title_match.group(1)).strip()) if title_match else fallback_title
    cleaned = SCRIPT_STYLE_RE.sub(" ", raw_html)
    cleaned = TAG_RE.sub(" ", cleaned)
    cleaned = html.unescape(WS_RE.sub(" ", cleaned)).strip()
    return title[:200] or fallback_title, cleaned[:MAX_SCRAPE_CHARS]


def scrape_url(url: str, transport: httpx.BaseTransport | None = None) -> dict:
    """Scrape a public web page using Bright Data when configured, or direct HTTP otherwise."""
    target = _validate_public_url(url)
    try:
        with httpx.Client(transport=transport, timeout=25.0, follow_redirects=True) as client:
            if brightdata_configured():
                resp = client.post(
                    BRIGHTDATA_ENDPOINT,
                    headers={
                        "Authorization": f"Bearer {settings.brightdata_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={"zone": settings.brightdata_zone, "url": target, "format": "raw"},
                )
                provider = "brightdata"
            else:
                resp = client.get(target, headers={"User-Agent": "GrowthPilotAI-ResearchBot/1.0"})
                provider = "direct_http"
    except httpx.HTTPError as exc:
        raise ScrapeError(f"Network error scraping URL: {type(exc).__name__}") from exc

    if resp.status_code >= 400:
        raise ScrapeError(f"Scraper returned HTTP {resp.status_code}")

    title, text = _extract_text(resp.text, target)
    if not text:
        raise ScrapeError("Page returned no readable text")
    return {"url": target, "title": title, "content": text, "provider": provider}
