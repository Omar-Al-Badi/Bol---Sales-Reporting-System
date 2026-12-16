#!/usr/bin/env python3
"""Seed demo documents via POST /api/documents for admin Bills of Lading list UI testing."""

from __future__ import annotations

import argparse
import datetime as dt
import getpass
import http.cookiejar
import json
import sqlite3
import struct
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_IMAGE = ROOT / "bol-example.png"
FALLBACK_IMAGE = ROOT / "src/Portal.Web/wwwroot/generic_logo.jpg"
DEFAULT_SQLITE_DB = ROOT / "src/Portal.Web/data/portal_dev.db"
DEFAULT_BILLS_DIR = ROOT / "src/Portal.Web/data/uploads/documents"
SEED_SHIPMENT_START = 100000001
SEED_SHIPMENT_SLOT_COUNT = 10_000
DEFAULT_STATIONS = [
    ("101", "Al Khuwair Station"),
    ("102", "Ruwi Central"),
    ("103", "Sohar Industrial"),
    ("104", "Salalah Corniche Fuel Station"),
    ("105", "Nizwa Old Town — Long Name For Column Wrap Testing"),
    ("106", "Barka Highway"),
    ("107", "Ibri West"),
    ("108", "Sur Coastal Depot And Distribution Hub"),
    ("109", "Muscat Airport"),
    ("110", "Qurum Heights"),
]
SEED_SUPERVISORS = [
    ("Rahim Uddin", "91110001"),
    ("Abdul Karim", "91110002"),
    ("Shahidul Islam", "91110003"),
    ("Kamal Hossain", "91110004"),
]
TEST_OTP = "0000"


def seed_shipment_no(i: int) -> str:
    return f"{SEED_SHIPMENT_START + i - 1:09d}"


def seed_index_from_shipment(ship: str) -> int | None:
    if not isinstance(ship, str) or not ship.isdigit() or len(ship) != 9:
        return None
    n = int(ship)
    if n < SEED_SHIPMENT_START or n >= SEED_SHIPMENT_START + SEED_SHIPMENT_SLOT_COUNT:
        return None
    return n - SEED_SHIPMENT_START + 1


def seed_range_sql() -> tuple[str, tuple]:
    start = str(SEED_SHIPMENT_START)
    end = str(SEED_SHIPMENT_START + SEED_SHIPMENT_SLOT_COUNT - 1)
    return (
        "("
        "shipment_no LIKE 'SEED-%' OR ("
        "length(shipment_no) = 9 AND shipment_no GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]' "
        "AND shipment_no >= ? AND shipment_no <= ?"
        ")"
        ")",
        (start, end),
    )


def png_size(data: bytes) -> tuple[int, int]:
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        return 1600, 2200
    return struct.unpack(">II", data[16:24])


def image_content_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext in {".jpg", ".jpeg"}:
        return "image/jpeg"
    if ext == ".webp":
        return "image/webp"
    return "image/jpeg"


def resolve_image_path(cli_path: Path) -> Path:
    path = cli_path.expanduser().resolve()
    if path.is_file():
        return path
    fallback = FALLBACK_IMAGE.resolve()
    if fallback.is_file():
        print(f"Image not found at {path}; using {fallback}")
        return fallback
    raise SystemExit(f"Image not found: {path} (also missing {fallback})")


def encode_multipart(
    fields: dict[str, str],
    files: list[tuple[str, str, bytes, str]],
) -> tuple[bytes, str]:
    boundary = f"----BolSeedBoundary{uuid.uuid4().hex}"
    body = bytearray()
    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        body.extend(value.encode())
        body.extend(b"\r\n")
    for name, filename, content, ctype in files:
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(
            f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'.encode()
        )
        body.extend(f"Content-Type: {ctype}\r\n\r\n".encode())
        body.extend(content)
        body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode())
    return bytes(body), f"multipart/form-data; boundary={boundary}"


class Api:
    def __init__(self, base_url: str) -> None:
        self.base = base_url.rstrip("/")
        jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def request(
        self,
        method: str,
        path: str,
        *,
        data: bytes | None = None,
        headers: dict[str, str] | None = None,
        query: dict[str, str] | None = None,
        timeout: int = 120,
    ) -> tuple[int, object]:
        url = self.base + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
        try:
            with self.opener.open(req, timeout=timeout) as res:
                raw = res.read()
                status = res.status
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            status = exc.code
        except urllib.error.URLError as exc:
            raise SystemExit(
                f"Cannot reach {self.base} ({exc.reason}). Start the web app first."
            ) from exc
        if not raw:
            return status, None
        try:
            return status, json.loads(raw.decode())
        except json.JSONDecodeError:
            return status, raw.decode(errors="replace")

    def json(self, method: str, path: str, payload: dict | None = None, query: dict[str, str] | None = None):
        headers = {"Accept": "application/json"}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        return self.request(method, path, data=data, headers=headers, query=query)


def shortages_for(products: list[dict], i: int) -> list[dict]:
    rows = []
    for j, p in enumerate(products):
        received = 1000 + (i * 17 + j * 50) % 4000
        shortage = "0" if (i + j) % 4 else str((i * 3 + j * 11) % 80)
        if j == 0:
            received = max(received, 1)
        rows.append(
            {
                "productId": p["id"],
                "fuel": p.get("name") or "",
                "received": str(received),
                "shortage": shortage,
            }
        )
    if not rows:
        rows.append({"productId": 1, "fuel": "91", "received": "1000", "shortage": "0"})
    return rows


def find_bill_id(api: Api, shipment_no: str) -> int | None:
    status, data = api.json(
        "GET",
        "/api/admin/documents",
        query={"page": "1", "page_size": "10", "search": shipment_no},
    )
    if status != 200 or not isinstance(data, dict):
        return None
    for row in data.get("documents") or []:
        if row.get("shipment_no") == shipment_no:
            return int(row["id"])
    return None


def ensure_stations(api: Api) -> list[dict]:
    status, data = api.json("GET", "/api/admin/platforms")
    if status != 200 or not isinstance(data, dict):
        raise SystemExit(f"Failed to list fuel stations ({status}): {data}")
    stations = list(data.get("platforms") or [])
    by_no = {(s.get("no") or "").strip(): s for s in stations}
    for no, name in DEFAULT_STATIONS:
        if no in by_no:
            continue
        st, body = api.json("POST", "/api/admin/platforms", {"name": name, "no": no})
        if st not in (200, 201) or not isinstance(body, dict) or not body.get("platform"):
            raise SystemExit(f"Failed to create fuel station {no} ({st}): {body}")
        station = body["platform"]
        stations.append(station)
        by_no[no] = station
        print(f"Created fuel station {no} {name}")
    if not stations:
        raise SystemExit("No fuel stations available after seed.")
    return stations


def list_users(api: Api) -> list[dict]:
    status, data = api.json("GET", "/api/admin/users")
    if status != 200 or not isinstance(data, dict):
        raise SystemExit(f"Failed to list users ({status}): {data}")
    return list(data.get("users") or [])


def phone_matches(stored: str, local: str) -> bool:
    digits = "".join(ch for ch in (stored or "") if ch.isdigit())
    local_digits = "".join(ch for ch in local if ch.isdigit())
    return digits == local_digits or digits.endswith(local_digits)


def ensure_supervisors(api: Api, stations: list[dict]) -> list[dict]:
    station_ids = [int(s["id"]) for s in stations if s.get("id") is not None]
    users = list_users(api)
    result: list[dict] = []
    for display_name, phone in SEED_SUPERVISORS:
        existing = next(
            (
                u
                for u in users
                if u.get("role") == "operator" and phone_matches(u.get("phone_number") or "", phone)
            ),
            None,
        )
        if existing:
            assigned = {int(s["id"]) for s in (existing.get("assigned_platforms") or []) if s.get("id") is not None}
            name_changed = (existing.get("display_name") or "").strip() != display_name
            if name_changed or set(station_ids) - assigned:
                st, body = api.json(
                    "PUT",
                    "/api/admin/users",
                    {
                        "id": existing["id"],
                        "display_name": display_name,
                        "phone_number": existing.get("phone_number") or phone,
                        "role": "operator",
                        "platform_ids": station_ids,
                    },
                )
                if st != 200 or not isinstance(body, dict) or not body.get("user"):
                    raise SystemExit(f"Failed to assign stations to {display_name} ({st}): {body}")
                existing = body["user"]
                print(f"Updated supervisor {display_name} station assignments")
            result.append(existing)
            continue
        st, body = api.json(
            "POST",
            "/api/admin/users",
            {
                "role": "operator",
                "display_name": display_name,
                "phone_number": phone,
                "platform_ids": station_ids,
            },
        )
        if st not in (200, 201) or not isinstance(body, dict) or not body.get("user"):
            raise SystemExit(f"Failed to create supervisor {display_name} ({st}): {body}")
        user = body["user"]
        result.append(user)
        users.append(user)
        print(f"Created supervisor {display_name} ({user.get('phone_number') or phone})")
    return result


def supervisor_login(base_url: str, phone: str) -> Api:
    api = Api(base_url)
    st, body = api.json("POST", "/api/login/operator/request-otp", {"phone_number": phone})
    if st != 200:
        raise SystemExit(f"OTP request failed for {phone} ({st}): {body}")
    st, body = api.json(
        "POST",
        "/api/login/operator/verify-otp",
        {"phone_number": phone, "otp": TEST_OTP},
    )
    if st != 200:
        raise SystemExit(f"OTP verify failed for {phone} ({st}): {body}")
    return api


def crop_corners_json(width: int, height: int, *, offset: int = 0) -> str:
    inset = max(0, offset)
    return json.dumps(
        {
            "topLeftCorner": {"x": inset, "y": inset},
            "topRightCorner": {"x": max(inset + 1, width - inset), "y": inset},
            "bottomRightCorner": {"x": max(inset + 1, width - inset), "y": max(inset + 1, height - inset)},
            "bottomLeftCorner": {"x": inset, "y": max(inset + 1, height - inset)},
        }
    )


def _safe_unlink(bills_dir: Path, relative: str | None) -> None:
    if not relative:
        return
    rel = relative.replace("\\", "/").lstrip("/")
    if ".." in Path(rel).parts:
        return
    path = (bills_dir / rel).resolve()
    try:
        path.relative_to(bills_dir.resolve())
    except ValueError:
        return
    if path.is_file():
        path.unlink()


def purge_seed_bills(db_path: Path, bills_dir: Path) -> int:
    where, params = seed_range_sql()
    conn = sqlite3.connect(str(db_path))
    try:
        rows = conn.execute(
            f"SELECT original_image_path, pdf_file_name FROM documents WHERE {where}",
            params,
        ).fetchall()
        for original, pdf_name in rows:
            _safe_unlink(bills_dir, original)
            _safe_unlink(bills_dir, pdf_name)
        cur = conn.execute(f"DELETE FROM documents WHERE {where}", params)
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()


def apply_sqlite_patch(db_path: Path) -> int:
    where, params = seed_range_sql()
    conn = sqlite3.connect(str(db_path))
    try:
        rows = conn.execute(
            f"SELECT id, shipment_no FROM documents WHERE {where} ORDER BY shipment_no",
            params,
        ).fetchall()
        now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
        updated = 0
        for bill_id, ship in rows:
            n = seed_index_from_shipment(ship) or bill_id
            submitted = now - dt.timedelta(days=(n % 10), hours=(n % 13), minutes=(n % 50))
            submitted_at = submitted.strftime("%Y-%m-%dT%H:%M:%SZ")
            cycle = n % 3
            if cycle == 0:
                email_sent, email_error = 1, None
            elif cycle == 1:
                email_sent, email_error = 0, "Unable to send bill notification email."
            else:
                email_sent, email_error = 0, None
            conn.execute(
                "UPDATE documents SET submitted_at = ?, email_sent = ?, email_error = ? WHERE id = ?",
                (submitted_at, email_sent, email_error, bill_id),
            )
            updated += 1
        conn.commit()
        return updated
    finally:
        conn.close()


def main() -> None:
    p = argparse.ArgumentParser(description="Seed bills through the running web app.")
    p.add_argument("--base-url", default=None, help="Defaults to a prompt (http://localhost:5275)")
    p.add_argument("--count", type=int, default=30)
    p.add_argument("--user", default="superadmin")
    p.add_argument("--password", default=None, help="Defaults to a hidden prompt")
    p.add_argument("--image", type=Path, default=DEFAULT_IMAGE)
    p.add_argument("--sqlite-db", type=Path, default=None)
    p.add_argument("--skip-sqlite", action="store_true")
    args = p.parse_args()
    if args.count < 1:
        raise SystemExit("--count must be at least 1")

    interactive = sys.stdin.isatty()
    if args.base_url is None:
        if interactive:
            entered = input("Base URL [http://localhost:5275]: ").strip()
            args.base_url = entered or "http://localhost:5275"
        else:
            args.base_url = "http://localhost:5275"
    if args.password is None:
        args.password = getpass.getpass(f"Password for {args.user}: ") if interactive else "pass"

    image_path = resolve_image_path(args.image)
    image = image_path.read_bytes()
    ctype = image_content_type(image_path)
    filename = "bill" + image_path.suffix.lower()
    orig_name = "original" + image_path.suffix.lower()
    width, height = png_size(image)
    crop = crop_corners_json(width, height)
    crop_adjusted = crop_corners_json(width, height, offset=12)

    admin = Api(args.base_url)
    status, body = admin.json("POST", "/api/login", {"username": args.user, "password": args.password})
    if status != 200:
        raise SystemExit(f"Login failed ({status}): {body}")

    stations = ensure_stations(admin)
    supervisors = ensure_supervisors(admin, stations)
    status, prod_body = admin.json("GET", "/api/public/products")
    if status != 200 or not isinstance(prod_body, dict):
        raise SystemExit(f"Failed to list products ({status}): {prod_body}")
    products = list(prod_body.get("products") or [])

    sqlite_path: Path | None = None
    if args.skip_sqlite:
        print("SQLite skipped: existing SEED- rows will not be deleted.")
    else:
        sqlite_path = (args.sqlite_db or DEFAULT_SQLITE_DB).expanduser().resolve()
        if sqlite_path.is_file():
            deleted = purge_seed_bills(sqlite_path, DEFAULT_BILLS_DIR)
            print(f"Removed {deleted} previous seed bill(s) from {sqlite_path}")
        elif args.sqlite_db is not None:
            raise SystemExit(f"SQLite database not found: {sqlite_path}")
        else:
            print(f"SQLite purge skipped (no database at {sqlite_path})")

    sessions: dict[str, Api] = {}
    inserted = failed = 0
    new_ships: list[str] = []

    for i in range(1, args.count + 1):
        ship = seed_shipment_no(i)
        station = stations[(i - 1) % len(stations)]
        supervisor = supervisors[(i - 1) % len(supervisors)]
        phone = supervisor.get("phone_number") or ""
        if not phone:
            failed += 1
            print(f"{ship}: failed (supervisor has no phone)")
            continue
        if phone not in sessions:
            sessions[phone] = supervisor_login(args.base_url, phone)
        session = sessions[phone]
        platform_no = station.get("no") or ""
        fields = {
            "shipmentNo": ship,
            "platformNo": platform_no,
            "cropCorners": crop,
            "shortages": json.dumps(shortages_for(products, i)),
        }
        files = [
            ("document", filename, image, ctype),
            ("originalImage", orig_name, image, ctype),
        ]
        payload, content_type = encode_multipart(fields, files)
        status, resp = session.request(
            "POST",
            "/api/documents",
            data=payload,
            headers={"Content-Type": content_type, "Accept": "application/json"},
        )
        if status == 200:
            inserted += 1
            new_ships.append(ship)
            who = supervisor.get("display_name") or phone
            print(f"{ship}: ok ({who}, station {platform_no})")
        else:
            failed += 1
            print(f"{ship}: failed ({status}) {resp}")

    cropped = 0
    for idx, ship in enumerate(new_ships):
        if idx % 3 != 0:
            continue
        bill_id = find_bill_id(admin, ship)
        if bill_id is None:
            print(f"{ship}: crop skipped (id not found)")
            continue
        fields = {"cropCorners": crop_adjusted}
        files = [("document", filename, image, ctype)]
        payload, content_type = encode_multipart(fields, files)
        status, resp = admin.request(
            "PUT",
            f"/api/admin/documents/{bill_id}/crop",
            data=payload,
            headers={"Content-Type": content_type, "Accept": "application/json"},
        )
        if status == 200:
            cropped += 1
            print(f"{ship}: crop corrected")
        else:
            print(f"{ship}: crop failed ({status}) {resp}")

    sqlite_updated = 0
    if not args.skip_sqlite:
        sqlite_path = (args.sqlite_db or DEFAULT_SQLITE_DB).expanduser().resolve()
        if sqlite_path.is_file():
            sqlite_updated = apply_sqlite_patch(sqlite_path)
            print(f"SQLite patch: updated {sqlite_updated} seed rows in {sqlite_path}")
        elif args.sqlite_db is not None:
            raise SystemExit(f"SQLite database not found: {sqlite_path}")
        else:
            print(f"SQLite patch skipped (no database at {sqlite_path})")

    print(
        f"Base: {admin.base}\nInserted {inserted}, "
        f"failed {failed}, crop-corrected {cropped} (requested {args.count})."
    )
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
