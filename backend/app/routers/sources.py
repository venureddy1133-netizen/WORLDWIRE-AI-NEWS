from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.analytics.intelligence import build_coverage_disclosure
from app.database import get_db
from app.models.entities import Category, Country, Publisher, Region, SourceHealth
from app.schemas.api import PublisherOut, SourceCreate, SourceUpdate
from app.utils.security import require_admin_key, validate_safe_external_url
from app.utils.text import slugify

router = APIRouter(prefix="/api/sources", tags=["Sources"])


@router.get("")
def list_sources(active_only: bool = False, db: Session = Depends(get_db)) -> Dict[str, Any]:
    query = db.query(Publisher).options(joinedload(Publisher.health))
    if active_only:
        query = query.filter(Publisher.is_active.is_(True))
    pubs = query.order_by(Publisher.region_code.asc(), Publisher.name.asc()).all()
    return {
        "sources": [PublisherOut.model_validate(p).model_dump() for p in pubs],
        "coverage": build_coverage_disclosure(db),
    }


@router.post("", response_model=PublisherOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin_key)])
def create_source(payload: SourceCreate, db: Session = Depends(get_db)):
    try:
        homepage = validate_safe_external_url(payload.homepage_url)
        feed_url = validate_safe_external_url(payload.feed_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not db.get(Country, payload.country_code.upper()):
        raise HTTPException(status_code=400, detail=f"Unknown country_code '{payload.country_code}'.")
    if not db.get(Region, payload.region_code.lower()):
        raise HTTPException(status_code=400, detail=f"Unknown region_code '{payload.region_code}'.")
    if not db.get(Category, payload.default_category_slug.lower()):
        raise HTTPException(status_code=400, detail=f"Unknown category '{payload.default_category_slug}'.")

    if db.query(Publisher).filter(Publisher.feed_url == feed_url).first():
        raise HTTPException(status_code=409, detail="A source with this feed_url already exists.")

    base_slug = slugify(payload.name)
    slug = base_slug
    idx = 2
    while db.query(Publisher).filter(Publisher.slug == slug).first():
        slug = f"{base_slug}-{idx}"
        idx += 1

    pub = Publisher(
        name=payload.name.strip(),
        slug=slug,
        homepage_url=homepage,
        feed_url=feed_url,
        feed_type=payload.feed_type,
        country_code=payload.country_code.upper(),
        region_code=payload.region_code.lower(),
        default_category_slug=payload.default_category_slug.lower(),
        language=payload.language.lower(),
        is_active=payload.is_active,
        rate_limit_seconds=payload.rate_limit_seconds,
        attribution_note=payload.attribution_note,
    )
    db.add(pub)
    db.flush()
    db.add(SourceHealth(publisher_id=pub.id, status="unknown"))
    db.commit()
    db.refresh(pub)
    return PublisherOut.model_validate(pub)


@router.put("/{source_id}", response_model=PublisherOut, dependencies=[Depends(require_admin_key)])
def update_source(source_id: int, payload: SourceUpdate, db: Session = Depends(get_db)):
    pub = db.query(Publisher).options(joinedload(Publisher.health)).filter(Publisher.id == source_id).first()
    if not pub:
        raise HTTPException(status_code=404, detail="Source not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "homepage_url" in updates:
        try:
            updates["homepage_url"] = validate_safe_external_url(updates["homepage_url"])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    if "feed_url" in updates:
        try:
            updates["feed_url"] = validate_safe_external_url(updates["feed_url"])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    if "country_code" in updates:
        updates["country_code"] = updates["country_code"].upper()
        if not db.get(Country, updates["country_code"]):
            raise HTTPException(status_code=400, detail="Unknown country_code.")
    if "region_code" in updates:
        updates["region_code"] = updates["region_code"].lower()
        if not db.get(Region, updates["region_code"]):
            raise HTTPException(status_code=400, detail="Unknown region_code.")
    if "default_category_slug" in updates:
        updates["default_category_slug"] = updates["default_category_slug"].lower()
        if not db.get(Category, updates["default_category_slug"]):
            raise HTTPException(status_code=400, detail="Unknown default_category_slug.")

    for field, value in updates.items():
        setattr(pub, field, value)

    db.commit()
    db.refresh(pub)
    return PublisherOut.model_validate(pub)


@router.delete("/{source_id}", status_code=status.HTTP_200_OK, dependencies=[Depends(require_admin_key)])
def delete_source(source_id: int, db: Session = Depends(get_db)):
    pub = db.get(Publisher, source_id)
    if not pub:
        raise HTTPException(status_code=404, detail="Source not found.")
    db.delete(pub)
    db.commit()
    return {"deleted": True, "source_id": source_id}
