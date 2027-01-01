#!/usr/bin/env python3
"""Smoke test read-only untuk EazZy Apps.

Aman dijalankan ke production karena hanya melakukan GET (plus login/logout
bila kredensial disediakan) dan tidak membuat atau mengubah data aplikasi.

Pemakaian:
    python3 scripts/smoke_test.py
    SMOKE_BASE_URL=https://apps.eaz-zy.site python3 scripts/smoke_test.py

Uji terautentikasi (opsional, read-only):
    SMOKE_EMAIL=... SMOKE_PASSWORD=... python3 scripts/smoke_test.py

Kredensial hanya dibaca dari environment dan tidak pernah dicetak.
Exit code 0 jika semua cek lulus, 1 jika ada yang gagal.
"""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

DEFAULT_BASE_URL = "https://apps.eaz-zy.site"
USER_AGENT = "EazZyAppsSmokeTest/1.0"
FORBIDDEN_PUSH_KEYS = {
    "private_key",
    "privateKey",
    "client_email",
    "clientEmail",
    "service_account",
    "serviceAccount",
}


class SmokeFailure(Exception):
    pass


class Client:
    def __init__(self, base_url: str, timeout: float, opener=None):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.opener = opener or urllib.request.build_opener()

    def request(
        self,
        method: str,
        path: str,
        *,
        json_body: dict | None = None,
        headers: dict | None = None,
        expected: int | tuple[int, ...] = 200,
    ):
        url = self.base_url + path
        data = None
        req_headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
        if json_body is not None:
            data = json.dumps(json_body).encode("utf-8")
            req_headers["Content-Type"] = "application/json"
        if headers:
            req_headers.update(headers)
        req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
        try:
            with self.opener.open(req, timeout=self.timeout) as resp:
                status = resp.getcode()
                resp_headers = dict(resp.headers.items())
                body = resp.read()
        except urllib.error.HTTPError as exc:
            status = exc.code
            resp_headers = dict(exc.headers.items()) if exc.headers else {}
            body = exc.read()
        except urllib.error.URLError as exc:
            raise SmokeFailure(f"{method} {path}: koneksi gagal ({exc.reason})") from exc
        except TimeoutError as exc:
            raise SmokeFailure(f"{method} {path}: timeout") from exc
        allowed = expected if isinstance(expected, tuple) else (expected,)
        if status not in allowed:
            detail = body.decode("utf-8", errors="replace")[:200].replace("\n", " ")
            raise SmokeFailure(
                f"{method} {path}: status {status}, diharapkan {allowed}: {detail}"
            )
        return status, resp_headers, body

    def json(self, method: str, path: str, *, expected=200, json_body=None, headers=None):
        _, _, body = self.request(
            method,
            path,
            json_body=json_body,
            headers=headers,
            expected=expected,
        )
        try:
            return json.loads(body.decode("utf-8"))
        except Exception as exc:
            raise SmokeFailure(f"{method} {path}: respons bukan JSON valid") from exc


class Runner:
    def __init__(self, client: Client):
        self.client = client
        self.results: list[tuple[str, str, str]] = []
        self.store_slug: str | None = None

    def run(self, name: str, fn):
        started = time.perf_counter()
        try:
            detail = fn() or ""
            elapsed = (time.perf_counter() - started) * 1000
            self.results.append(("PASS", name, f"{detail} ({elapsed:.0f} ms)" if detail else f"{elapsed:.0f} ms"))
        except SmokeFailure as exc:
            elapsed = (time.perf_counter() - started) * 1000
            self.results.append(("FAIL", name, f"{exc} ({elapsed:.0f} ms)"))
        except Exception as exc:  # pragma: no cover - jaring pengaman
            elapsed = (time.perf_counter() - started) * 1000
            self.results.append(("FAIL", name, f"{type(exc).__name__}: {exc} ({elapsed:.0f} ms)"))

    # ---------- Public / static checks ----------

    def check_health(self):
        data = self.client.json("GET", "/api/health")
        if data.get("status") != "ok":
            raise SmokeFailure(f"status health tidak ok: {data.get('status')!r}")
        if data.get("database") != "ok":
            raise SmokeFailure(f"database health tidak ok: {data.get('database')!r}")
        return f"database={data.get('database')}"

    def check_public_discover(self):
        data = self.client.json("GET", "/api/public/discover")
        stores = data.get("stores")
        stats = data.get("stats")
        if not isinstance(stores, list) or not isinstance(stats, dict):
            raise SmokeFailure("bentuk respons discover tidak sesuai")
        for key in ("stores", "products", "categories"):
            if key not in stats:
                raise SmokeFailure(f"statistik discover tidak memuat '{key}'")
        if stores and isinstance(stores[0], dict) and stores[0].get("slug"):
            self.store_slug = str(stores[0]["slug"])
        return f"toko={stats.get('stores')} produk={stats.get('products')}"

    def check_public_store(self):
        if not self.store_slug:
            return "SKIP: belum ada toko online"
        slug = urllib.parse.quote(self.store_slug, safe="")
        data = self.client.json("GET", f"/api/public/stores/{slug}?limit=1")
        store = data.get("store")
        if not isinstance(store, dict) or store.get("slug") != self.store_slug:
            raise SmokeFailure("detail toko publik tidak sesuai slug")
        if not isinstance(data.get("products"), list):
            raise SmokeFailure("daftar produk toko publik tidak valid")
        _, store_headers, body = self.client.request("GET", f"/toko/{slug}")
        lowered_store_headers = {k.lower(): v for k, v in store_headers.items()}
        if "content-security-policy" not in lowered_store_headers:
            raise SmokeFailure("header CSP tidak ada pada /toko/{slug}")
        html = body.decode("utf-8", errors="replace")
        if "<title>" not in html or 'property="og:title"' not in html:
            raise SmokeFailure("meta SEO toko tidak diinjeksi pada /toko/{slug}")
        if f'/toko/{slug}"' not in html or 'rel="canonical"' not in html:
            raise SmokeFailure("canonical toko tidak sesuai slug")
        if "application/ld+json" not in html:
            raise SmokeFailure("JSON-LD toko tidak ditemukan")
        return f"slug={self.store_slug}"

    def check_sitemap(self):
        _, headers, body = self.client.request("GET", "/sitemap.xml")
        ctype = {k.lower(): v for k, v in headers.items()}.get("content-type", "")
        if "xml" not in ctype:
            raise SmokeFailure(f"content-type sitemap tidak sesuai: {ctype!r}")
        text = body.decode("utf-8", errors="replace")
        if "<urlset" not in text:
            raise SmokeFailure("sitemap tidak memuat urlset")
        if self.store_slug:
            loc = f"/toko/{urllib.parse.quote(self.store_slug, safe='')}"
            if loc not in text:
                raise SmokeFailure("sitemap tidak memuat URL toko online")
        return f"urls={text.count('<url>')}"

    def check_push_config(self):
        data = self.client.json("GET", "/api/push/config")
        if not isinstance(data.get("enabled"), bool) or not isinstance(data.get("server_enabled"), bool):
            raise SmokeFailure("flag enabled/server_enabled harus boolean")
        config = data.get("config")
        if data["enabled"]:
            if not isinstance(config, dict):
                raise SmokeFailure("enabled=true tetapi config null")
            required = ("apiKey", "authDomain", "projectId", "messagingSenderId", "appId", "vapidKey")
            missing = [key for key in required if not str(config.get(key) or "").strip()]
            if missing:
                raise SmokeFailure("config push tidak lengkap: " + ", ".join(missing))
        elif config is not None:
            raise SmokeFailure("enabled=false tetapi config tidak null")
        if isinstance(config, dict):
            leaked = FORBIDDEN_PUSH_KEYS.intersection(config.keys())
            if leaked:
                raise SmokeFailure("config push membocorkan field rahasia: " + ", ".join(sorted(leaked)))
        state = "aktif" if data["enabled"] else "nonaktif"
        return f"web={state} server={'aktif' if data['server_enabled'] else 'nonaktif'}"

    def check_public_chat_context(self):
        data = self.client.json("GET", "/api/public/chat/context")
        target = data.get("target") or {}
        if target.get("scope") != "platform":
            raise SmokeFailure("konteks platform tidak mengarah ke platform")
        if data.get("total_unread") != 0:
            raise SmokeFailure("konteks tanpa token seharusnya total_unread=0")

        if self.store_slug:
            slug = urllib.parse.quote(self.store_slug, safe="")
            store_ctx = self.client.json("GET", f"/api/public/chat/context?store_slug={slug}")
            store_target = store_ctx.get("target") or {}
            store = store_target.get("store") or {}
            if store_target.get("scope") != "store" or store.get("slug") != self.store_slug:
                raise SmokeFailure("konteks toko tidak mengarah ke toko yang benar")

        missing_ref = f"SMOKE-TIDAK-ADA-{uuid.uuid4().hex[:12]}"
        fallback = self.client.json(
            "GET",
            "/api/public/chat/context?order_query=" + urllib.parse.quote(missing_ref, safe=""),
        )
        fb_target = fallback.get("target") or {}
        if fb_target.get("scope") != "platform" or fb_target.get("order_number"):
            raise SmokeFailure("order/resi tidak dikenal seharusnya fallback ke platform")

        self.client.request("GET", "/api/public/chat/context?visitor_token=pendek", expected=422)
        return "platform/toko/fallback valid"

    def check_public_frontend_assets(self):
        _, headers, body = self.client.request("GET", "/")
        html = body.decode("utf-8", errors="replace")
        lowered = {k.lower(): v for k, v in headers.items()}
        for header in ("x-content-type-options", "x-frame-options", "referrer-policy", "content-security-policy"):
            if not lowered.get(header):
                raise SmokeFailure(f"header keamanan '{header}' tidak ada")
        csp = lowered.get("content-security-policy", "")
        if "default-src 'self'" not in csp:
            raise SmokeFailure("kebijakan CSP tidak memuat default-src 'self'")
        if "script-src 'self' https://static.cloudflareinsights.com" not in csp:
            raise SmokeFailure("kebijakan CSP script-src tidak sesuai")
        if "object-src 'none'" not in csp or "frame-ancestors 'self'" not in csp:
            raise SmokeFailure("kebijakan CSP object-src/frame-ancestors tidak sesuai")
        script_directive = ""
        for part in csp.split(";"):
            part = part.strip()
            if part.startswith("script-src "):
                script_directive = part
        if "'unsafe-inline'" in script_directive or "'unsafe-eval'" in script_directive:
            raise SmokeFailure("kebijakan CSP script-src membolehkan inline/eval")
        hsts = lowered.get("strict-transport-security", "")
        if "max-age=31536000" not in hsts or "includeSubDomains" not in hsts:
            raise SmokeFailure(f"header HSTS tidak sesuai: {hsts!r}")
        permissions = lowered.get("permissions-policy", "")
        if "camera=(self)" not in permissions:
            raise SmokeFailure(f"header Permissions-Policy tidak sesuai: {permissions!r}")
        if 'id="app"' not in html:
            raise SmokeFailure("halaman utama tidak memuat elemen #app")
        match = re.search(r"/js/main\.js\?v=([A-Za-z0-9_-]+)", html)
        if not match:
            raise SmokeFailure("versi main.js tidak ditemukan di index.html")
        version = match.group(1)
        if f"/css/apps.css?v={version}" not in html:
            raise SmokeFailure("versi apps.css tidak sinkron dengan main.js")
        quoted_version = urllib.parse.quote(version, safe="")
        assets = [
            f"/js/main.js?v={quoted_version}",
            f"/css/apps.css?v={quoted_version}",
            f"/js/pages-dashboard.js?v={quoted_version}",
            f"/js/chat-widget.js?v={quoted_version}",
            f"/js/notifications.js?v={quoted_version}",
            f"/js/theme.js?v={quoted_version}",
            "/firebase-messaging-sw.js",
            "/assets/vendor/firebase/firebase-app-compat.js",
        ]
        asset_bodies = {}
        asset_headers = {}
        for path in assets:
            _, asset_headers[path], asset_body = self.client.request("GET", path)
            if not asset_body.strip():
                raise SmokeFailure(f"aset kosong: {path}")
            asset_bodies[path] = asset_body
        versioned_js_headers = {k.lower(): v for k, v in asset_headers[f"/js/main.js?v={quoted_version}"].items()}
        cache_control = versioned_js_headers.get("cache-control", "")
        if "immutable" not in cache_control or "max-age=31536000" not in cache_control:
            raise SmokeFailure(f"cache aset berversi tidak immutable: {cache_control!r}")
        css_body = asset_bodies[f"/css/apps.css?v={quoted_version}"]
        dash_body = asset_bodies[f"/js/pages-dashboard.js?v={quoted_version}"]
        if b"--fab-inset:" not in css_body:
            raise SmokeFailure("token --fab-inset tidak ditemukan di apps.css")
        if b".sidebar-subgroup-toggle" not in css_body:
            raise SmokeFailure("style menu level 2 tidak ditemukan di apps.css")
        if b"sidebar-subgroup-toggle" not in dash_body or b"sidebarStorageKey" not in dash_body:
            raise SmokeFailure("penanda menu/FAB dashboard tidak ditemukan di pages-dashboard.js")
        if b"dash-fab-search" not in dash_body or b"dash-fab-search" not in css_body:
            raise SmokeFailure("penanda pencarian FAB tidak ditemukan di CSS/JS")
        _, sw_headers, _ = self.client.request("GET", "/firebase-messaging-sw.js")
        ctype = {k.lower(): v for k, v in sw_headers.items()}.get("content-type", "")
        if "javascript" not in ctype:
            raise SmokeFailure(f"content-type service worker tidak sesuai: {ctype!r}")
        return f"versi={version} aset={len(assets)}"

    def check_public_stage3_routes(self):
        providers = self.client.json("GET", "/api/auth/providers")
        if not isinstance(providers.get("google"), bool):
            raise SmokeFailure("respons /api/auth/providers tidak memuat boolean google")
        _, reset_headers, reset_body = self.client.request("GET", "/reset-password")
        lowered = {k.lower(): v for k, v in reset_headers.items()}
        if "content-security-policy" not in lowered:
            raise SmokeFailure("header CSP tidak ada pada /reset-password")
        if 'id="app"' not in reset_body.decode("utf-8", errors="replace"):
            raise SmokeFailure("halaman reset-password tidak memuat elemen #app")
        missing_ref = f"SMOKE-TIDAK-ADA-{uuid.uuid4().hex[:12]}"
        self.client.request(
            "GET",
            "/api/public/track?q=" + urllib.parse.quote(missing_ref, safe="") + "&contact=smoke%40example.com",
            expected=404,
        )
        self.client.request("GET", "/api/public/track?q=ab&contact=smoke%40example.com", expected=422)
        self.client.request(
            "GET",
            "/api/public/track?q=" + urllib.parse.quote(missing_ref, safe=""),
            expected=422,
        )
        return "providers/reset-password/track-contact valid"

    def check_public_auth_guards(self):
        endpoints = [
            "/api/auth/me",
            "/api/chat/unread",
            "/api/chat/platform/conversations?limit=1",
            "/api/chat/store/conversations?limit=1",
            "/api/analytics/summary?days=7",
            "/api/notifications/settings",
            "/api/notifications/activity",
        ]
        for path in endpoints:
            self.client.request("GET", path, expected=401)
        return f"{len(endpoints)} endpoint tertutup tanpa sesi"

    # ---------- Optional authenticated checks (read-only) ----------

    def check_authenticated(self):
        email = os.getenv("SMOKE_EMAIL", "").strip().lower()
        password = os.getenv("SMOKE_PASSWORD", "")
        if not email or not password:
            return "SKIP: set SMOKE_EMAIL dan SMOKE_PASSWORD untuk mengaktifkan"

        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        client = Client(self.client.base_url, self.client.timeout, opener=opener)
        login = client.json(
            "POST",
            "/api/auth/login",
            json_body={"email": email, "password": password},
        )
        user = login.get("user") or {}
        if str(user.get("email", "")).lower() != email:
            raise SmokeFailure("respons login tidak cocok dengan email uji")
        if "token" in login or "token_type" in login:
            raise SmokeFailure("respons login tidak boleh memuat token sesi")
        role = user.get("role")

        me = client.json("GET", "/api/auth/me")
        if str((me.get("user") or {}).get("email", "")).lower() != email:
            raise SmokeFailure("sesi /auth/me tidak valid setelah login")

        unread = client.json("GET", "/api/chat/unread")
        for key in ("store_unread", "platform_unread", "store_enabled", "platform_enabled"):
            if key not in unread:
                raise SmokeFailure(f"ringkasan unread tidak memuat '{key}'")

        notify_settings = client.json("GET", "/api/notifications/settings")
        settings = notify_settings.get("settings") or {}
        for key in ("chat_enabled", "order_enabled", "sound_enabled"):
            if not isinstance(settings.get(key), bool):
                raise SmokeFailure(f"pengaturan notifikasi tidak memuat boolean '{key}'")
        caps = notify_settings.get("capabilities") or {}
        for key in ("chat", "orders"):
            if not isinstance(caps.get(key), bool):
                raise SmokeFailure(f"kapabilitas notifikasi tidak memuat boolean '{key}'")
        activity = client.json("GET", "/api/notifications/activity")
        if not isinstance((activity.get("chat") or {}), dict) or not isinstance(activity.get("orders"), list):
            raise SmokeFailure("aktivitas notifikasi respons tidak valid")

        if unread.get("platform_enabled"):
            inbox = client.json("GET", "/api/chat/platform/conversations?limit=1")
            if not isinstance(inbox.get("conversations"), list):
                raise SmokeFailure("inbox platform respons tidak valid")
        elif role in ("admin", "master"):
            raise SmokeFailure("admin/master seharusnya memiliki akses platform chat")

        if unread.get("store_enabled"):
            inbox = client.json("GET", "/api/chat/store/conversations?limit=1")
            if not isinstance(inbox.get("conversations"), list):
                raise SmokeFailure("inbox toko respons tidak valid")
        elif role in ("owner", "staff"):
            raise SmokeFailure("owner/staff seharusnya memiliki akses chat toko")

        if role in ("owner", "staff"):
            client.request("GET", "/api/chat/platform/conversations?limit=1", expected=403)
        if role in ("admin", "master") and not user.get("store_id"):
            client.request("GET", "/api/chat/store/conversations?limit=1", expected=403)

        try:
            client.json("POST", "/api/auth/logout", json_body={})
        except SmokeFailure:
            pass
        return f"role={role} platform={bool(unread.get('platform_enabled'))} toko={bool(unread.get('store_enabled'))}"

    def print_results(self) -> int:
        failures = 0
        for status, name, detail in self.results:
            if status == "FAIL":
                failures += 1
            suffix = f" — {detail}" if detail else ""
            print(f"[{status}] {name}{suffix}")
        passed = len(self.results) - failures
        print(f"\nRingkasan: {passed} lulus, {failures} gagal, total {len(self.results)} cek.")
        return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Smoke test read-only EazZy Apps")
    parser.add_argument(
        "--base-url",
        default=os.getenv("SMOKE_BASE_URL", DEFAULT_BASE_URL),
        help=f"URL aplikasi (default: {DEFAULT_BASE_URL})",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=float(os.getenv("SMOKE_TIMEOUT", "15")),
        help="Timeout request dalam detik (default: 15)",
    )
    parser.add_argument(
        "--skip-auth",
        action="store_true",
        help="Lewati cek terautentikasi meskipun SMOKE_EMAIL/SMOKE_PASSWORD tersedia",
    )
    parser.add_argument(
        "--email-on-fail",
        action="store_true",
        help="Kirim email notifikasi ke ALERT_EMAIL bila ada cek yang gagal",
    )
    args = parser.parse_args()

    client = Client(args.base_url, args.timeout)
    runner = Runner(client)
    print(f"Smoke test EazZy Apps — {client.base_url}")

    runner.run("health API + database", runner.check_health)
    runner.run("discover publik", runner.check_public_discover)
    runner.run("detail toko publik", runner.check_public_store)
    runner.run("sitemap.xml publik", runner.check_sitemap)
    runner.run("konfigurasi push/FCM", runner.check_push_config)
    runner.run("konteks chat publik (platform/toko/fallback)", runner.check_public_chat_context)
    runner.run("aset frontend + header keamanan", runner.check_public_frontend_assets)
    runner.run("route reset sandi & lacak publik", runner.check_public_stage3_routes)
    runner.run("proteksi endpoint tanpa login", runner.check_public_auth_guards)
    if args.skip_auth:
        runner.results.append(("PASS", "login + chat terautentikasi", "SKIP: --skip-auth"))
    else:
        runner.run("login + chat terautentikasi", runner.check_authenticated)

    exit_code = runner.print_results()
    if exit_code and args.email_on_fail:
        failures = [
            f"- {name}: {detail}" for status, name, detail in runner.results if status == "FAIL"
        ]
        body = (
            f"Smoke test EazZy Apps gagal.\n"
            f"URL: {client.base_url}\n"
            f"Jumlah gagal: {len(failures)} dari {len(runner.results)} cek.\n\n"
            "Detail kegagalan:\n"
            + "\n".join(failures)
            + "\n\nLihat log lengkap: journalctl -u eazzy-apps-smoke.service -n 50"
        )
        try:
            from alert_mail import send_alert

            recipients = send_alert("Smoke test gagal", body)
            print(f"[INFO] Email notifikasi kegagalan terkirim ke {', '.join(recipients)}")
        except Exception as exc:
            print(
                f"[WARN] Email notifikasi kegagalan gagal dikirim: {type(exc).__name__}: {exc}",
                file=sys.stderr,
            )
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
