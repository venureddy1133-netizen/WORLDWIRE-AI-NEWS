import hashlib
import html
import re
from collections import Counter
from typing import List, Set, Tuple
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from bs4 import BeautifulSoup

TRACKING_PARAMS = {
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "fbclid", "gclid", "mc_cid", "mc_eid", "ocid", "ref", "src", "sref",
    "at_medium", "at_campaign", "ns_mchannel", "ns_source",
}

STOPWORDS: Set[str] = {
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of",
    "with", "by", "from", "up", "about", "into", "over", "after", "under",
    "is", "are", "was", "were", "be", "been", "being", "has", "have", "had",
    "do", "does", "did", "will", "would", "shall", "should", "can", "could",
    "may", "might", "must", "that", "this", "these", "those", "it", "its",
    "as", "not", "no", "says", "said", "new", "news", "report", "reports",
    "update", "updates", "live", "watch", "video", "more", "than", "who",
    "what", "when", "where", "why", "how", "amid", "before",
    "their", "they", "them", "his", "her", "he", "she", "we", "our", "you",
}

BREAKING_KEYWORDS = (
    "breaking", "urgent", "just in", "developing", "earthquake", "tsunami",
    "missile strike", "state of emergency", "ceasefire", "coup", "evacuation",
)

CATEGORY_KEYWORDS = {
    "artificial-intelligence": ("artificial intelligence", "openai", "anthropic", "deepmind", "llm", "generative ai", "gemini", "chatgpt", "neural network", "ai model"),
    "technology": ("software", "semiconductor", "chipmaker", "apple", "google", "microsoft", "cyber", "startup", "tech", "smartphone", "cloud computing"),
    "space": ("nasa", "spacex", "astronaut", "satellite", "orbit", "lunar", "mars", "rocket launch", "telescope", "esa"),
    "finance": ("central bank", "federal reserve", "inflation", "interest rate", "stock market", "wall street", "bond yield", "imf", "cryptocurrency", "gdp"),
    "business": ("earnings", "merger", "acquisition", "ceo", "supply chain", "retail", "airline", "automaker", "quarterly revenue", "tariff"),
    "science": ("study finds", "researchers", "scientists", "quantum", "genome", "fossil", "physics", "biology", "laboratory"),
    "health": ("vaccine", "hospital", "who", "disease", "outbreak", "clinical trial", "cancer", "medical", "public health", "fda"),
    "environment": ("climate", "emissions", "wildfire", "renewable", "solar", "carbon", "flood", "drought", "biodiversity", "cop"),
    "security": ("defense", "military", "nato", "cyberattack", "ransomware", "intelligence", "terrorism", "sanctions", "espionage", "nuclear"),
    "politics": ("election", "parliament", "senate", "president", "prime minister", "diplomacy", "treaty", "legislation", "minister", "summit"),
    "sports": ("championship", "tournament", "world cup", "olympic", "cricket", "football", "soccer", "nba", "tennis", "formula 1"),
    "entertainment": ("film", "cinema", "box office", "music", "album", "festival", "actor", "streaming", "television", "awards"),
}


def sanitize_html(raw: str | None) -> str:
    if not raw:
        return ""
    unescaped = html.unescape(raw)
    soup = BeautifulSoup(unescaped, "html.parser")
    for tag in soup(["script", "style", "iframe", "object"]):
        tag.decompose()
    text = soup.get_text(separator=" ", strip=True)
    return re.sub(r"\s+", " ", text).strip()


def normalize_url(url: str) -> str:
    parsed = urlparse(url.strip())
    scheme = parsed.scheme.lower() or "https"
    netloc = parsed.netloc.lower()
    if netloc.startswith("www."):
        netloc = netloc[4:]
    path = re.sub(r"/{2,}", "/", parsed.path).rstrip("/")
    query_pairs = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in TRACKING_PARAMS and not k.lower().startswith("utm_")
    ]
    query_pairs.sort()
    query = urlencode(query_pairs)
    return urlunparse((scheme, netloc, path, "", query, ""))


def normalize_text(text: str) -> str:
    cleaned = sanitize_html(text).lower()
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def compute_content_hash(headline: str, description: str | None) -> str:
    payload = f"{normalize_text(headline)}||{normalize_text(description or '')}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def tokenize_significant(text: str) -> List[str]:
    norm = normalize_text(text)
    return [tok for tok in norm.split() if len(tok) >= 3 and tok not in STOPWORDS]


def slugify(text: str, max_length: int = 120) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return (base or "item")[:max_length].strip("-")


def infer_category(headline: str, description: str | None, fallback: str = "world") -> str:
    combined = f"{headline} {description or ''}".lower()
    for slug, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in combined for kw in keywords):
            return slug
    return fallback


def is_breaking_candidate(headline: str, description: str | None, age_hours: float) -> bool:
    if age_hours > 6.0:
        return False
    combined = f"{headline} {description or ''}".lower()
    return any(kw in combined for kw in BREAKING_KEYWORDS)


def extract_topics(headline: str, description: str | None, max_topics: int = 4) -> List[Tuple[str, str]]:
    """Extract clean noun-like topic phrases/tokens from headline and description."""
    raw_text = f"{headline}. {description or ''}"
    phrases = re.findall(r"\b(?:[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){1,2})\b", raw_text)
    counts: Counter = Counter()
    for p in phrases:
        if p.lower() not in STOPWORDS and len(p) <= 60:
            counts[p] += 2

    for tok in tokenize_significant(headline):
        if len(tok) >= 4 and not tok.isdigit():
            counts[tok.title()] += 1

    results: List[Tuple[str, str]] = []
    seen_slugs: Set[str] = set()
    for label, _ in counts.most_common(max_topics * 2):
        s = slugify(label, max_length=70)
        if s and s not in seen_slugs:
            seen_slugs.add(s)
            results.append((label, s))
        if len(results) >= max_topics:
            break
    return results
