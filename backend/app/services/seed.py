from sqlalchemy.orm import Session

from app.ingestion.sources_catalog import (
    CATEGORIES_CATALOG,
    COUNTRIES_CATALOG,
    DEFAULT_SOURCES,
    REGIONS_CATALOG,
)
from app.models.entities import Category, Country, Publisher, Region, SourceHealth


def seed_reference_data(db: Session) -> None:
    """Idempotently populate regions, countries, categories, and default public feeds."""
    for code, name, desc in REGIONS_CATALOG:
        if not db.get(Region, code):
            db.add(Region(code=code, name=name, description=desc))
    db.flush()

    for code, name, region_code, lat, lon, supported in COUNTRIES_CATALOG:
        if not db.get(Country, code):
            db.add(
                Country(
                    code=code,
                    name=name,
                    region_code=region_code,
                    latitude=lat,
                    longitude=lon,
                    supported_by_default=supported,
                )
            )
    db.flush()

    for slug, name, desc in CATEGORIES_CATALOG:
        if not db.get(Category, slug):
            db.add(Category(slug=slug, name=name, description=desc))
    db.flush()

    for src in DEFAULT_SOURCES:
        existing = db.query(Publisher).filter(Publisher.slug == src["slug"]).first()
        if not existing:
            pub = Publisher(**src)
            db.add(pub)
            db.flush()
            db.add(SourceHealth(publisher_id=pub.id, status="unknown"))

    db.commit()
