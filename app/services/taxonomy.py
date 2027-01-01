"""Katalog kategori usaha standar dan template kategori produk awal."""

from __future__ import annotations

from app.services.util import slugify


def _category(name: str, slug: str, description: str, subcategories: list[str], products: list[str]) -> dict:
    return {
        "slug": slug,
        "name": name,
        "description": description,
        "subcategories": subcategories,
        "product_categories": products,
    }


BUSINESS_CATEGORIES: list[dict] = [
    _category(
        "Kuliner & F&B",
        "kuliner-fnb",
        "Usaha makanan, minuman, katering, dan produk kuliner siap saji atau kemasan.",
        ["Restoran", "Warung", "Kafe", "Katering", "Bakery", "Frozen Food", "Jajanan"],
        ["Makanan", "Minuman", "Snack", "Paket & Katering", "Bahan Mentah", "Frozen Food"],
    ),
    _category(
        "Sembako & Kelontong",
        "sembako-kelontong",
        "Toko kebutuhan pokok, kelontong, minimarket, dan penjualan bahan sehari-hari.",
        ["Sembako", "Kelontong", "Minimarket", "Grosir Bahan Pokok"],
        ["Sembako", "Minuman", "Makanan Ringan", "Kebutuhan Rumah", "Grosir"],
    ),
    _category(
        "Fashion & Aksesoris",
        "fashion-aksesoris",
        "Pakaian, hijab, sepatu, tas, perhiasan, jam, dan aksesoris fashion.",
        ["Pakaian Pria", "Pakaian Wanita", "Hijab", "Sepatu", "Tas", "Perhiasan", "Jam"],
        ["Atasan", "Bawahan", "Dress & Gamis", "Hijab", "Sepatu", "Tas", "Aksesoris"],
    ),
    _category(
        "Kecantikan & Perawatan Diri",
        "kecantikan-perawatan-diri",
        "Produk skincare, kosmetik, parfum, perawatan rambut, dan perawatan tubuh.",
        ["Skincare", "Kosmetik", "Parfum", "Perawatan Rambut", "Perawatan Tubuh"],
        ["Skincare", "Kosmetik", "Parfum", "Perawatan Rambut", "Perawatan Tubuh", "Alat Kecantikan"],
    ),
    _category(
        "Kesehatan & Herbal",
        "kesehatan-herbal",
        "Suplemen, produk herbal, alat kesehatan, dan kebutuhan perawatan kesehatan.",
        ["Suplemen", "Herbal", "Alat Kesehatan", "Perawatan Luka", "Kebutuhan Lansia"],
        ["Suplemen", "Herbal", "Alat Kesehatan", "Perawatan Luka", "Kebutuhan Lansia"],
    ),
    _category(
        "Elektronik & Gadget",
        "elektronik-gadget",
        "Ponsel, komputer, audio, kamera, komponen, dan aksesoris elektronik.",
        ["HP & Tablet", "Laptop & Komputer", "Audio", "Kamera", "Aksesoris", "Komponen"],
        ["HP & Tablet", "Laptop & Komputer", "Audio", "Kamera", "Aksesoris", "Komponen"],
    ),
    _category(
        "Rumah Tangga & Furnitur",
        "rumah-tangga-furnitur",
        "Furnitur, dekorasi, peralatan dapur, kebersihan, dan perlengkapan rumah.",
        ["Furnitur", "Dekorasi", "Dapur", "Kebersihan", "Perlengkapan Kamar", "Lampu"],
        ["Furnitur", "Dekorasi", "Dapur", "Kebersihan", "Perlengkapan Kamar", "Lampu"],
    ),
    _category(
        "Bayi & Anak",
        "bayi-anak",
        "Perlengkapan bayi, pakaian anak, mainan, susu, dan kebutuhan sekolah anak.",
        ["Perlengkapan Bayi", "Pakaian Anak", "Mainan", "Susu & Makanan Bayi", "Perlengkapan Sekolah"],
        ["Perlengkapan Bayi", "Pakaian Anak", "Mainan", "Susu & Makanan Bayi", "Perlengkapan Sekolah"],
    ),
    _category(
        "Olahraga & Outdoor",
        "olahraga-outdoor",
        "Alat fitness, sepeda, pakaian olahraga, perlengkapan camping, dan outdoor.",
        ["Alat Fitness", "Sepeda", "Pakaian Olahraga", "Sepatu Olahraga", "Camping & Outdoor", "Aksesoris"],
        ["Alat Fitness", "Sepeda", "Pakaian Olahraga", "Sepatu Olahraga", "Camping & Outdoor", "Aksesoris"],
    ),
    _category(
        "Hobi, Buku & Koleksi",
        "hobi-buku-koleksi",
        "Buku, alat tulis, musik, mainan koleksi, tanaman, dan barang hobi.",
        ["Buku", "Alat Tulis", "Musik", "Mainan Koleksi", "Tanaman", "Kerajinan Tangan"],
        ["Buku", "Alat Tulis", "Musik", "Mainan Koleksi", "Tanaman", "Kerajinan Tangan"],
    ),
    _category(
        "Kerajinan & Souvenir",
        "kerajinan-souvenir",
        "Produk handmade, ukiran, souvenir, merchandise custom, dan kerajinan etnik.",
        ["Handmade", "Ukiran", "Souvenir", "Custom Merchandise", "Aksesoris Etnik"],
        ["Handmade", "Ukiran", "Souvenir", "Custom Merchandise", "Aksesoris Etnik"],
    ),
    _category(
        "Otomotif & Aksesoris",
        "otomotif-aksesoris",
        "Sparepart, aksesoris motor dan mobil, helm, oli, dan perawatan kendaraan.",
        ["Sparepart", "Aksesoris Motor", "Aksesoris Mobil", "Helm", "Oli & Cairan", "Perawatan Kendaraan"],
        ["Sparepart", "Aksesoris Motor", "Aksesoris Mobil", "Helm", "Oli & Cairan", "Perawatan Kendaraan"],
    ),
    _category(
        "Pertanian & Bahan Baku",
        "pertanian-bahan-baku",
        "Hasil pertanian, bibit, pupuk, pakan ternak, alat pertanian, dan bahan produksi.",
        ["Hasil Tani", "Bibit & Benih", "Pupuk", "Pakan Ternak", "Alat Pertanian", "Bahan Produksi"],
        ["Hasil Tani", "Bibit & Benih", "Pupuk", "Pakan Ternak", "Alat Pertanian", "Bahan Produksi"],
    ),
    _category(
        "Hewan & Pet Shop",
        "hewan-pet-shop",
        "Pakan hewan, aksesoris, perawatan, kandang, dan kebutuhan hewan peliharaan.",
        ["Pakan Hewan", "Aksesoris Hewan", "Grooming", "Kandang", "Hewan Peliharaan"],
        ["Pakan Hewan", "Aksesoris Hewan", "Perawatan & Grooming", "Kandang", "Hewan Peliharaan"],
    ),
    _category(
        "Percetakan & Fotografi",
        "percetakan-fotografi",
        "Cetak, undangan, fotografi, frame, merchandise custom, dan layanan desain.",
        ["Cetak & Print", "Undangan", "Fotografi", "Frame & Dekorasi", "Custom Merchandise"],
        ["Cetak & Print", "Undangan", "Fotografi", "Frame & Dekorasi", "Custom Merchandise", "Layanan Desain"],
    ),
    _category(
        "Grosir & B2B",
        "grosir-b2b",
        "Distributor, reseller, pembelian jumlah besar, dan kebutuhan usaha.",
        ["Distributor", "Reseller", "Grosir", "Bahan Baku Usaha"],
        ["Produk Grosir", "Paket Reseller", "Bahan Baku", "Kebutuhan Usaha", "Paket Karton"],
    ),
    _category(
        "Jasa",
        "jasa",
        "Usaha jasa seperti servis, konsultasi, perbaikan, pendidikan, event, dan layanan lain.",
        ["Servis", "Konsultasi", "Perbaikan", "Les & Kursus", "Event & Fotografi"],
        ["Jasa Utama", "Paket Layanan", "Konsultasi", "Perbaikan", "Tambahan"],
    ),
    _category(
        "Digital & Kreatif",
        "digital-kreatif",
        "Produk digital, desain, voucher, kursus online, dan layanan kreatif.",
        ["Produk Digital", "Desain Grafis", "Kursus Online", "Voucher", "Jasa Kreatif"],
        ["Produk Digital", "Desain Grafis", "Kursus Online", "Voucher", "Jasa Kreatif"],
    ),
    _category(
        "Properti & Sewa",
        "properti-sewa",
        "Sewa properti, sewa alat, paket liburan, dan layanan terkait properti.",
        ["Sewa Properti", "Sewa Alat", "Paket Liburan", "Jasa Properti"],
        ["Sewa Properti", "Sewa Alat", "Paket Liburan", "Jasa Properti", "Lainnya"],
    ),
    _category(
        "Lainnya",
        "lainnya",
        "Usaha di luar kategori yang tersedia.",
        ["Umum", "Lainnya"],
        ["Produk Utama", "Paket & Bundling", "Aksesoris", "Layanan", "Lainnya"],
    ),
]

# Alias untuk data lama/free-text agar tetap kompatibel dan dipetakan ke kategori standar.
_BUSINESS_ALIASES: dict[str, str] = {
    "makanan": "Kuliner & F&B",
    "minuman": "Kuliner & F&B",
    "food": "Kuliner & F&B",
    "kuliner": "Kuliner & F&B",
    "pakaian": "Fashion & Aksesoris",
    "fashion": "Fashion & Aksesoris",
    "elektronik": "Elektronik & Gadget",
    "gadget": "Elektronik & Gadget",
    "kesehatan": "Kesehatan & Herbal",
    "kecantikan": "Kecantikan & Perawatan Diri",
    "kecantikan & perawatan diri": "Kecantikan & Perawatan Diri",
    "kerajinan": "Kerajinan & Souvenir",
    "jasa": "Jasa",
    "lainnya": "Lainnya",
    "sembako": "Sembako & Kelontong",
    "kelontong": "Sembako & Kelontong",
    "otomotif": "Otomotif & Aksesoris",
    "pet shop": "Hewan & Pet Shop",
    "hewan": "Hewan & Pet Shop",
    "grosir": "Grosir & B2B",
    "b2b": "Grosir & B2B",
    "pertanian": "Pertanian & Bahan Baku",
    "digital": "Digital & Kreatif",
    "properti": "Properti & Sewa",
    "percetakan": "Percetakan & Fotografi",
    "fotografi": "Percetakan & Fotografi",
    "rumah tangga": "Rumah Tangga & Furnitur",
    "furnitur": "Rumah Tangga & Furnitur",
    "bayi": "Bayi & Anak",
    "anak": "Bayi & Anak",
    "olahraga": "Olahraga & Outdoor",
    "outdoor": "Olahraga & Outdoor",
    "hobi": "Hobi, Buku & Koleksi",
    "buku": "Hobi, Buku & Koleksi",
}

_BY_NAME = {item["name"].lower(): item for item in BUSINESS_CATEGORIES}
_BY_SLUG = {item["slug"].lower(): item for item in BUSINESS_CATEGORIES}


def get_business_category(value: str | None) -> dict | None:
    if not value:
        return None
    key = value.strip().lower()
    if not key:
        return None
    if key in _BY_SLUG:
        return _BY_SLUG[key]
    if key in _BY_NAME:
        return _BY_NAME[key]
    alias = _BUSINESS_ALIASES.get(key)
    if alias:
        return _BY_NAME.get(alias.lower())
    return None


def normalize_business_category(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    found = get_business_category(cleaned)
    if not found:
        raise ValueError("Kategori usaha tidak valid")
    return found["name"]


def normalize_business_subcategory(category: str | None, subcategory: str | None) -> str | None:
    if subcategory is None:
        return None
    cleaned = str(subcategory).strip()
    if not cleaned:
        return None
    found = get_business_category(category)
    if not found:
        raise ValueError("Pilih kategori usaha terlebih dahulu")
    lowered = cleaned.lower()
    for item in found["subcategories"]:
        if item.lower() == lowered:
            return item
    raise ValueError("Subkategori usaha tidak sesuai dengan kategori usaha")


def business_categories_payload() -> list[dict]:
    return [
        {
            "slug": item["slug"],
            "name": item["name"],
            "description": item["description"],
            "subcategories": list(item["subcategories"]),
            "product_categories": list(item["product_categories"]),
        }
        for item in BUSINESS_CATEGORIES
    ]


def product_category_template(value: str | None) -> list[tuple[str, str]]:
    found = get_business_category(value) or _BY_NAME["lainnya"]
    result: list[tuple[str, str]] = []
    seen: set[str] = set()
    for name in found["product_categories"]:
        slug = slugify(name, fallback="kategori")
        if slug in seen:
            continue
        seen.add(slug)
        result.append((name, slug))
    return result
