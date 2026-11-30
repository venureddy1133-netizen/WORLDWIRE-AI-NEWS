import asyncio
import hashlib
import json
import logging
import time
from collections import deque
from datetime import datetime, timezone
from typing import Any, Deque, Dict, List, Optional, Tuple

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.entities import AISummary, APIUsageRecord, Article, Event

logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTION = (
    "You are WORLDWIRE AI, a factual global news intelligence analyst. "
    "Ground every statement strictly in the supplied article headlines, descriptions, and publisher names. "
    "Never invent facts, figures, quotes, or dates. "
    "Clearly distinguish confirmed reporting from claims, allegations, or unverified statements. "
    "State uncertainty explicitly when the supplied excerpts are incomplete. "
    "Cite publisher names inline for every key claim. "
    "Do not present AI synthesis as independent verified journalism."
)


class AIServiceError(Exception):
    def __init__(self, message: str, status_code: int = 503, error_code: str = "ai_unavailable"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


class GeminiIntelligenceService:
    """Backend-only Gemini Flash-Lite service with caching, RPM/daily quota caps, and honest failure handling."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self._rpm_window: Deque[float] = deque()

    def _get_daily_usage_count(self, db: Session) -> int:
        day_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        return (
            db.query(APIUsageRecord)
            .filter(
                APIUsageRecord.created_at >= day_start,
                APIUsageRecord.status.in_(["success", "rate_limited", "quota_exhausted", "error"]),
            )
            .count()
        )

    def _record_usage(
        self,
        db: Session,
        *,
        task_type: str,
        status: str,
        prompt_tokens: Optional[int] = None,
        output_tokens: Optional[int] = None,
        error_code: Optional[str] = None,
        error_message: Optional[str] = None,
    ) -> None:
        record = APIUsageRecord(
            provider="gemini",
            model_id=self.settings.gemini_model,
            task_type=task_type,
            status=status,
            prompt_tokens=prompt_tokens,
            output_tokens=output_tokens,
            error_code=error_code,
            error_message=error_message[:500] if error_message else None,
        )
        db.add(record)
        db.commit()

    def get_usage_report(self, db: Session) -> Dict[str, Any]:
        day_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        today_records = (
            db.query(APIUsageRecord)
            .filter(APIUsageRecord.created_at >= day_start)
            .order_by(APIUsageRecord.created_at.desc())
            .all()
        )
        api_calls_today = sum(1 for r in today_records if r.status != "cached" and r.status != "disabled")
        cache_hits_today = sum(1 for r in today_records if r.status == "cached")
        prompt_tokens_today = sum(r.prompt_tokens or 0 for r in today_records)
        output_tokens_today = sum(r.output_tokens or 0 for r in today_records)
        recent_errors = [
            {
                "task_type": r.task_type,
                "status": r.status,
                "error_code": r.error_code,
                "error_message": r.error_message,
                "created_at": r.created_at.isoformat(),
            }
            for r in today_records
            if r.status in {"error", "rate_limited", "quota_exhausted"}
        ][:10]

        now = time.monotonic()
        while self._rpm_window and now - self._rpm_window[0] > 60.0:
            self._rpm_window.popleft()

        return {
            "gemini_enabled": self.settings.gemini_enabled,
            "api_key_configured": bool(self.settings.gemini_api_key.strip()),
            "ai_ready": self.settings.gemini_ready,
            "model_id": self.settings.gemini_model,
            "rpm_limit": self.settings.gemini_max_requests_per_minute,
            "rpm_current": len(self._rpm_window),
            "daily_limit": self.settings.gemini_daily_request_limit,
            "daily_used": api_calls_today,
            "daily_remaining": max(0, self.settings.gemini_daily_request_limit - api_calls_today),
            "cache_hits_today": cache_hits_today,
            "prompt_tokens_today": prompt_tokens_today,
            "output_tokens_today": output_tokens_today,
            "recent_errors": recent_errors,
            "note": (
                "Free-tier limits are controlled by Google AI Studio and may vary by project/region. "
                "Local RPM and daily caps act as protective guardrails."
            ),
        }

    def _check_enabled_and_limits(self, db: Session, task_type: str) -> None:
        if not self.settings.gemini_enabled:
            self._record_usage(db, task_type=task_type, status="disabled", error_code="ai_disabled")
            raise AIServiceError(
                "Gemini AI features are disabled in configuration (GEMINI_ENABLED=false).",
                status_code=503,
                error_code="ai_disabled",
            )
        if not self.settings.gemini_api_key.strip():
            self._record_usage(db, task_type=task_type, status="disabled", error_code="missing_api_key")
            raise AIServiceError(
                "GEMINI_API_KEY is not configured on the backend. News browsing, search, and clustering remain fully functional.",
                status_code=503,
                error_code="missing_api_key",
            )

        now = time.monotonic()
        while self._rpm_window and now - self._rpm_window[0] > 60.0:
            self._rpm_window.popleft()
        if len(self._rpm_window) >= self.settings.gemini_max_requests_per_minute:
            self._record_usage(db, task_type=task_type, status="rate_limited", error_code="local_rpm_limit")
            raise AIServiceError(
                f"Configured per-minute Gemini limit ({self.settings.gemini_max_requests_per_minute} RPM) reached. Retry shortly.",
                status_code=429,
                error_code="local_rpm_limit",
            )

        used_today = self._get_daily_usage_count(db)
        if used_today >= self.settings.gemini_daily_request_limit:
            self._record_usage(db, task_type=task_type, status="quota_exhausted", error_code="local_daily_limit")
            raise AIServiceError(
                f"Configured daily Gemini request limit ({self.settings.gemini_daily_request_limit}) reached for today.",
                status_code=429,
                error_code="local_daily_limit",
            )

    def _invoke_gemini_sync(self, prompt: str) -> Tuple[str, Optional[int], Optional[int]]:
        client = genai.Client(api_key=self.settings.gemini_api_key)
        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    max_output_tokens=self.settings.gemini_max_output_tokens,
                    temperature=0.2,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise AIServiceError("Gemini returned an empty response.", status_code=502, error_code="empty_response")
            usage = getattr(response, "usage_metadata", None)
            p_tok = getattr(usage, "prompt_token_count", None) if usage else None
            o_tok = getattr(usage, "candidates_token_count", None) if usage else None
            return text, p_tok, o_tok
        finally:
            try:
                client.close()
            except Exception:
                pass

    async def _generate_with_cache(
        self,
        db: Session,
        *,
        task_type: str,
        scope_key: str,
        prompt: str,
        source_attributions: List[Dict[str, Any]],
        article_id: Optional[int] = None,
        event_id: Optional[int] = None,
    ) -> Tuple[AISummary, bool]:
        content_hash = hashlib.sha256(
            f"{self.settings.gemini_model}||{task_type}||{prompt}".encode("utf-8")
        ).hexdigest()

        cached = (
            db.query(AISummary)
            .filter(
                AISummary.task_type == task_type,
                AISummary.scope_key == scope_key,
                AISummary.content_hash == content_hash,
            )
            .first()
        )
        if cached:
            self._record_usage(db, task_type=task_type, status="cached")
            return cached, True

        self._check_enabled_and_limits(db, task_type)

        max_attempts = 2
        for attempt in range(max_attempts):
            self._rpm_window.append(time.monotonic())
            try:
                text, p_tok, o_tok = await asyncio.to_thread(self._invoke_gemini_sync, prompt)
                summary = AISummary(
                    article_id=article_id,
                    event_id=event_id,
                    task_type=task_type,
                    scope_key=scope_key,
                    content_hash=content_hash,
                    model_id=self.settings.gemini_model,
                    output_text=text,
                    source_attributions_json=json.dumps(source_attributions),
                    prompt_tokens=p_tok,
                    output_tokens=o_tok,
                )
                db.add(summary)
                if article_id and task_type == "summary":
                    art = db.get(Article, article_id)
                    if art:
                        art.ai_summary = text
                db.commit()
                db.refresh(summary)
                self._record_usage(
                    db,
                    task_type=task_type,
                    status="success",
                    prompt_tokens=p_tok,
                    output_tokens=o_tok,
                )
                return summary, False

            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None) or 500
                msg = str(exc)
                if code == 429 or "RESOURCE_EXHAUSTED" in msg.upper():
                    self._record_usage(
                        db,
                        task_type=task_type,
                        status="quota_exhausted",
                        error_code=str(code),
                        error_message=msg,
                    )
                    raise AIServiceError(
                        "Gemini API quota or rate limit exceeded (HTTP 429). Normal news features remain unaffected.",
                        status_code=429,
                        error_code="gemini_quota_exhausted",
                    ) from exc

                if 400 <= int(code) < 500:
                    self._record_usage(
                        db,
                        task_type=task_type,
                        status="error",
                        error_code=str(code),
                        error_message=msg,
                    )
                    raise AIServiceError(
                        f"Gemini API rejected the request (HTTP {code}). Verify GEMINI_API_KEY and GEMINI_MODEL.",
                        status_code=502,
                        error_code=f"gemini_http_{code}",
                    ) from exc

                if attempt + 1 < max_attempts:
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue

                self._record_usage(
                    db,
                    task_type=task_type,
                    status="error",
                    error_code=str(code),
                    error_message=msg,
                )
                raise AIServiceError(
                    "Gemini API is temporarily unavailable. Try again later.",
                    status_code=503,
                    error_code="gemini_transient_error",
                ) from exc

            except AIServiceError:
                raise
            except Exception as exc:
                logger.exception("Unexpected Gemini failure")
                self._record_usage(
                    db,
                    task_type=task_type,
                    status="error",
                    error_code="unexpected_error",
                    error_message=str(exc),
                )
                raise AIServiceError(
                    "Unexpected AI service error. Check backend logs.",
                    status_code=503,
                    error_code="unexpected_error",
                ) from exc

        raise AIServiceError("AI generation failed after retry.", status_code=503)

    @staticmethod
    def _format_articles_context(articles: List[Article]) -> Tuple[str, List[Dict[str, Any]]]:
        lines: List[str] = []
        attributions: List[Dict[str, Any]] = []
        for idx, art in enumerate(articles, start=1):
            pub_name = art.publisher.name if art.publisher else f"Publisher #{art.publisher_id}"
            lines.append(
                f"[{idx}] Publisher: {pub_name} | Country: {art.country_code} | Region: {art.region_code} | "
                f"Published: {art.published_at.isoformat()}\n"
                f"Headline: {art.original_headline}\n"
                f"Excerpt: {art.description or '(No excerpt available in feed metadata)'}\n"
                f"URL: {art.original_url}"
            )
            attributions.append(
                {
                    "article_id": art.id,
                    "publisher": pub_name,
                    "headline": art.original_headline,
                    "url": art.original_url,
                    "published_at": art.published_at.isoformat(),
                }
            )
        return "\n\n".join(lines), attributions

    async def summarize_article(self, db: Session, article: Article) -> Tuple[AISummary, bool]:
        context, attributions = self._format_articles_context([article])
        prompt = (
            "Provide a concise, factual intelligence summary of this single news item.\n"
            "Structure:\n"
            "- Key Development (2-3 bullet points)\n"
            "- Confirmed vs. Claimed Details\n"
            "- Limitations (note if only headline/excerpt was available)\n\n"
            f"Source Material:\n{context}"
        )
        return await self._generate_with_cache(
            db,
            task_type="summary",
            scope_key=f"article:{article.id}",
            prompt=prompt,
            source_attributions=attributions,
            article_id=article.id,
        )

    async def translate_article(self, db: Session, article: Article, target_language: str) -> Tuple[AISummary, bool]:
        context, attributions = self._format_articles_context([article])
        prompt = (
            f"Translate the headline and excerpt below into {target_language}. "
            "Preserve factual meaning accurately, keep proper nouns recognizable, and include publisher attribution.\n\n"
            f"Source Material:\n{context}"
        )
        return await self._generate_with_cache(
            db,
            task_type="translation",
            scope_key=f"article:{article.id}:lang:{target_language.lower()}",
            prompt=prompt,
            source_attributions=attributions,
            article_id=article.id,
        )

    async def compare_event(self, db: Session, event: Event, articles: List[Article]) -> Tuple[AISummary, bool]:
        context, attributions = self._format_articles_context(articles[:15])
        prompt = (
            "Compare how the listed publishers cover this shared event.\n"
            "Structure:\n"
            "- Shared Core Facts (agreed across sources)\n"
            "- Differences in Framing, Emphasis, or Details\n"
            "- Claims / Unverified Points & Information Gaps\n"
            "Attribute every point to specific publisher names.\n\n"
            f"Event: {event.title}\n\nSource Articles:\n{context}"
        )
        return await self._generate_with_cache(
            db,
            task_type="comparison",
            scope_key=f"event:{event.id}",
            prompt=prompt,
            source_attributions=attributions,
            event_id=event.id,
        )

    async def explain_topic(self, db: Session, topic: str, articles: List[Article]) -> Tuple[AISummary, bool]:
        context, attributions = self._format_articles_context(articles[:12])
        prompt = (
            f"Explain the current developments around the topic '{topic}' based strictly on the collected articles below.\n"
            "Structure:\n"
            "- What Is Happening Now\n"
            "- Key Actors & Regions Mentioned\n"
            "- Open Questions / Uncertainties\n\n"
            f"Collected Articles:\n{context}"
        )
        return await self._generate_with_cache(
            db,
            task_type="topic_explanation",
            scope_key=f"topic:{topic.lower()}",
            prompt=prompt,
            source_attributions=attributions,
        )

    async def generate_briefing(
        self,
        db: Session,
        *,
        scope_label: str,
        scope_key: str,
        articles: List[Article],
    ) -> Tuple[AISummary, bool]:
        context, attributions = self._format_articles_context(articles[:20])
        prompt = (
            f"Prepare a structured intelligence briefing for scope: {scope_label}.\n"
            "Base every point strictly on the retrieved articles below.\n"
            "Structure:\n"
            "1. Executive Overview\n"
            "2. Major Developments (grouped by theme, with inline publisher citations)\n"
            "3. Claims vs. Confirmed Information & Coverage Limitations\n\n"
            f"Retrieved Articles:\n{context}"
        )
        return await self._generate_with_cache(
            db,
            task_type="briefing",
            scope_key=scope_key,
            prompt=prompt,
            source_attributions=attributions,
        )
