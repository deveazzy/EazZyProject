import html as html_lib
import json
import re
import uuid
from pathlib import Path
from urllib.parse import quote
from xml.sax.saxutils import escape as xml_escape

from fastapi import APIRouter, Depends, Request
from fastapi.responses import HTMLResponse, Response
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.models import Product, ProductReview, Store

router = APIRouter(tags=["seo"])

DEFAULT_TITLE = "EazZy Apps — Toko Online & Manajemen Bisnis UMKM"
DEFAULT_DESCRIPTION = (
    "EazZy Apps membantu UMKM membuat toko online, mengelola produk, pesanan, "
    "stok, pegawai, dan laporan penjualan — gratis, cepat, dan mudah."
)
DEFAULT_OG_DESCRIPTION = (
    "Toko online, katalog, pesanan, stok, dan laporan dalam satu aplikasi gratis untuk UMKM."
)
DEFAULT_IMAGE_PATH = "/assets/images/og-home.png?v=20270102c"
DONATION_TITLE_ID = "Donasi — EazZy Apps"
DONATION_DESCRIPTION_ID = (
    "Dukung EazZy Apps melalui Saweria, Trakteer, PayPal, atau GitHub Sponsors. Setiap "
    "donasi membantu kami menjaga produk gratis, terbuka, dan bermanfaat untuk UMKM."
)
DONATION_TITLE_EN = "Donation — EazZy Apps"
DONATION_DESCRIPTION_EN = (
    "Support EazZy Apps via Saweria, Trakteer, PayPal, or GitHub Sponsors. Every donation "
    "helps us keep our products free, open, and useful for small businesses."
)


def _public_root() -> Path:
    candidates = [
        Path(__file__).resolve().parents[3] / "public" / "index.html",
        Path.cwd() / "public" / "index.html",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return candidates[0]


def _read_index() -> str:
    try:
        return _public_root().read_text(encoding="utf-8")
    except OSError:
        return "<!DOCTYPE html><html lang=\"id\"><head><meta charset=\"UTF-8\"><title>EazZy Apps</title></head><body><div id=\"app\"></div></body></html>"


def _base_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    cf_visitor = (request.headers.get("cf-visitor") or "").replace(" ", "")
    if '"scheme":"https"' in cf_visitor:
        proto = "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    if not host:
        return "https://apps.eaz-zy.site"
    return f"{proto.split(',')[0].strip()}://{host.split(',')[0].strip()}"


def _plain_text(value: str | None, limit: int = 160) -> str:
    if not value:
        return ""
    text = re.sub(r"<[^>]+>", " ", value)
    text = html_lib.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        text = text[: limit - 1].rstrip() + "…"
    return text


def _absolute(url: str | None, base: str) -> str:
    if not url:
        return f"{base}{DEFAULT_IMAGE_PATH}"
    if url.startswith("http://") or url.startswith("https://"):
        return url
    if not url.startswith("/"):
        url = "/" + url
    return f"{base}{url}"


def _json_ld(data: dict) -> str:
    raw = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    return f'<script type="application/ld+json">{raw}</script>'


def _inject_seo(index_html: str, tags: str) -> str:
    html = re.sub(r"<title>.*?</title>\s*", "", index_html, count=1, flags=re.I | re.S)
    html = re.sub(r'<meta\s+name="description"[^>]*>\s*', "", html, count=1, flags=re.I)
    html = re.sub(
        r'<meta\s+property="og:(?:title|description|image|type)"[^>]*>\s*',
        "",
        html,
        flags=re.I,
    )
    return html.replace("</head>", tags + "\n</head>", 1)


def _seo_tags(
    *,
    title: str,
    description: str,
    canonical: str,
    base: str,
    image: str,
    og_type: str = "website",
    robots: str | None = None,
    json_ld_blocks: list[dict] | None = None,
) -> str:
    esc = html_lib.escape
    lines = [
        f"<title>{esc(title)}</title>",
        f'<meta name="description" content="{esc(description)}">',
        f'<link rel="canonical" href="{esc(canonical)}">',
        f'<meta property="og:title" content="{esc(title)}">',
        f'<meta property="og:description" content="{esc(description)}">',
        f'<meta property="og:image" content="{esc(image)}">',
        f'<meta property="og:type" content="{esc(og_type)}">',
        f'<meta property="og:url" content="{esc(canonical)}">',
        '<meta property="og:site_name" content="EazZy Apps">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{esc(title)}">',
        f'<meta name="twitter:description" content="{esc(description)}">',
        f'<meta name="twitter:image" content="{esc(image)}">',
    ]
    if robots:
        lines.append(f'<meta name="robots" content="{esc(robots)}">')
    for block in json_ld_blocks or []:
        lines.append(_json_ld(block))
    return "\n  ".join(lines)


@router.get("/robots.txt", include_in_schema=False)
async def robots_txt(request: Request) -> Response:
    base = _base_url(request)
    body = "\n".join(
        [
            "User-agent: *",
            "Allow: /",
            "Disallow: /app/",
            "Disallow: /api/",
            "Disallow: /media/",
            "",
            f"Sitemap: {base}/sitemap.xml",
            "",
        ]
    )
    return Response(content=body, media_type="text/plain; charset=utf-8")


@router.get("/donasi", include_in_schema=False)
async def donation_html(request: Request) -> HTMLResponse:
    base = _base_url(request)
    index_html = _read_index()
    lang = (request.query_params.get("lang") or "").strip().lower()
    if lang == "en":
        title = DONATION_TITLE_EN
        description = DONATION_DESCRIPTION_EN
        index_html = index_html.replace(
            '<html lang="id" data-theme="light">',
            '<html lang="en" data-theme="light">',
            1,
        )
    else:
        title = DONATION_TITLE_ID
        description = DONATION_DESCRIPTION_ID
    canonical = f"{base}/donasi"
    tags = _seo_tags(
        title=title,
        description=description,
        canonical=canonical,
        base=base,
        image=f"{base}{DEFAULT_IMAGE_PATH}",
        json_ld_blocks=[
            {
                "@context": "https://schema.org",
                "@type": "WebPage",
                "name": title,
                "description": description,
                "url": canonical,
            }
        ],
    )
    return HTMLResponse(_inject_seo(index_html, tags))


@router.get("/sitemap.xml", include_in_schema=False)
async def sitemap_xml(request: Request, db: AsyncSession = Depends(get_db)) -> Response:
    base = _base_url(request)
    entries: list[tuple[str, str | None, str | None]] = [
        (f"{base}/", None, "daily"),
        (f"{base}/jelajah", None, "daily"),
        (f"{base}/donasi", "2027-01-02", "monthly"),
    ]
    stores = (
        await db.execute(
            select(Store.id, Store.slug, Store.updated_at)
            .where(Store.is_active.is_(True), Store.is_online.is_(True))
            .order_by(Store.updated_at.desc())
            .limit(5000)
        )
    ).all()
    store_slugs: dict[uuid.UUID, str] = {}
    for row in stores:
        store_slugs[row.id] = row.slug
        entries.append(
            (
                f"{base}/toko/{quote(row.slug, safe='')}",
                row.updated_at.isoformat() if row.updated_at else None,
                "daily",
            )
        )
    if store_slugs:
        products = (
            await db.execute(
                select(Product.store_id, Product.slug, Product.updated_at)
                .join(Store, Store.id == Product.store_id)
                .where(
                    Store.is_active.is_(True),
                    Store.is_online.is_(True),
                    Product.is_active.is_(True),
                    Product.deleted_at.is_(None),
                )
                .order_by(Product.updated_at.desc())
                .limit(5000)
            )
        ).all()
        for row in products:
            slug = store_slugs.get(row.store_id)
            if not slug or not row.slug:
                continue
            entries.append(
                (
                    f"{base}/toko/{quote(slug, safe='')}?product={quote(row.slug, safe='')}",
                    row.updated_at.isoformat() if row.updated_at else None,
                    "weekly",
                )
            )
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, lastmod, changefreq in entries:
        lines.append("  <url>")
        lines.append(f"    <loc>{xml_escape(loc)}</loc>")
        if lastmod:
            lines.append(f"    <lastmod>{xml_escape(lastmod)}</lastmod>")
        if changefreq:
            lines.append(f"    <changefreq>{changefreq}</changefreq>")
        lines.append("    <priority>0.7</priority>")
        lines.append("  </url>")
    lines.append("</urlset>")
    return Response(
        content="\n".join(lines) + "\n",
        media_type="application/xml; charset=utf-8",
        headers={"Cache-Control": "public, max-age=900"},
    )


@router.get("/toko/{slug}", include_in_schema=False)
async def storefront_html(
    slug: str,
    request: Request,
    product: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> HTMLResponse:
    base = _base_url(request)
    index_html = _read_index()
    store = await db.scalar(
        select(Store)
        .options(selectinload(Store.layout))
        .where(Store.slug == slug)
    )
    if not store or not store.is_active or not store.is_online:
        tags = _seo_tags(
            title="Toko tidak ditemukan — EazZy Apps",
            description=DEFAULT_DESCRIPTION,
            canonical=f"{base}/toko/{quote(slug, safe='')}",
            base=base,
            image=f"{base}{DEFAULT_IMAGE_PATH}",
            robots="noindex, nofollow",
        )
        return HTMLResponse(_inject_seo(index_html, tags), status_code=404)

    layout = store.layout
    matched: Product | None = None
    product_ref = (product or "").strip()
    if product_ref:
        try:
            product_uuid = uuid.UUID(product_ref)
            id_cond = Product.id == product_uuid
        except ValueError:
            id_cond = cast(Product.id, String) == product_ref
        matched = await db.scalar(
            select(Product)
            .options(selectinload(Product.images))
            .where(
                Product.store_id == store.id,
                Product.is_active.is_(True),
                Product.deleted_at.is_(None),
                or_(Product.slug == product_ref, id_cond),
            )
            .limit(1)
        )

    store_url = f"{base}/toko/{quote(store.slug, safe='')}"
    store_desc = (
        _plain_text(getattr(layout, "hero_subtitle", None) if layout else None)
        or _plain_text(store.description)
        or f"Belum ada deskripsi untuk {store.name}."
    )
    store_image = _absolute(store.banner_url or store.logo_url, base)
    store_ld: dict = {
        "@context": "https://schema.org",
        "@type": "Store",
        "name": store.name,
        "description": store_desc,
        "url": store_url,
        "image": store_image,
    }
    tags_label = " • ".join(part for part in [store.category, store.subcategory] if part)
    if tags_label:
        store_ld["keywords"] = tags_label
    if store.phone:
        store_ld["telephone"] = store.phone
    if store.email:
        store_ld["email"] = store.email
    address = {
        "@type": "PostalAddress",
        "streetAddress": store.address or "",
        "addressLocality": store.city or "",
        "addressRegion": store.province or "",
        "postalCode": store.postal_code or "",
        "addressCountry": "ID",
    }
    if any(address[k] for k in ("streetAddress", "addressLocality", "addressRegion", "postalCode")):
        store_ld["address"] = address

    if matched:
        images = sorted(
            list(matched.images or []),
            key=lambda im: (not im.is_primary, im.sort_order or 0),
        )
        image_urls = [
            _absolute(img.url, base)
            for img in images
            if img.url
        ]
        product_image = image_urls[0] if image_urls else store_image
        product_canonical = f"{store_url}?product={quote(matched.slug or str(matched.id), safe='')}"
        title = f"{matched.name} — {store.name} | EazZy Apps"
        description = (
            _plain_text(matched.description)
            or f"{matched.name} tersedia di {store.name}. Pesan langsung melalui halaman toko resmi."
        )
        rating_avg, rating_count = (
            await db.execute(
                select(func.avg(ProductReview.rating), func.count(ProductReview.id)).where(
                    ProductReview.product_id == matched.id,
                    ProductReview.is_visible.is_(True),
                )
            )
        ).one()
        product_ld: dict = {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": matched.name,
            "description": _plain_text(matched.description, 500) or matched.name,
            "image": image_urls or [store_image],
            "sku": matched.sku or matched.slug or str(matched.id),
            "brand": {"@type": "Brand", "name": store.name},
            "offers": {
                "@type": "Offer",
                "url": product_canonical,
                "price": f"{float(matched.price or 0):.2f}",
                "priceCurrency": "IDR",
                "availability": "https://schema.org/InStock"
                if (matched.stock or 0) > 0
                else "https://schema.org/OutOfStock",
            },
        }
        if rating_count:
            product_ld["aggregateRating"] = {
                "@type": "AggregateRating",
                "ratingValue": round(float(rating_avg or 0), 2),
                "reviewCount": int(rating_count),
            }
        tags = _seo_tags(
            title=title,
            description=description,
            canonical=product_canonical,
            base=base,
            image=product_image,
            og_type="product",
            json_ld_blocks=[store_ld, product_ld],
        )
        html = _inject_seo(index_html, tags)
        return HTMLResponse(html)

    category_label = " • ".join(part for part in [store.category, store.subcategory] if part) or "Toko Online"
    title = f"{store.name} — {category_label} | EazZy Apps"
    description = (
        _plain_text(getattr(layout, "hero_subtitle", None) if layout else None)
        or _plain_text(store.description)
        or f"Kunjungi {store.name} untuk melihat katalog produk dan informasi pembayaran."
    )
    tags = _seo_tags(
        title=title,
        description=description,
        canonical=store_url,
        base=base,
        image=store_image,
        json_ld_blocks=[store_ld],
    )
    return HTMLResponse(_inject_seo(index_html, tags))
