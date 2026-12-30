"""One bounded HTTPS transaction per call. Only used on HA's executor."""

import hashlib
import http.client
import json
import os
import re
import ssl
import stat
from datetime import date
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path

from .const import PAIR_PORT, PORT
from .wallpaper import MAX_BYTES

_LAN = tuple(IPv4Network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
_FLAGS = {"enabled", "locked", "ready", "degraded", "tracking", "calendar", "recovered", "show_remaining"}
_TIMES = {
    "daily_quota_seconds", "session_limit_seconds", "extra_step_seconds", "reset_minute",
    "used_seconds_today", "session_used_seconds", "remaining_seconds", "session_remaining_seconds",
    "available_seconds", "extra_seconds",
}
_BACKGROUNDS = ("mountains", "ocean", "night", "custom")
_LIMITS = {f"{name}_{period}_seconds" for name in ("daily_quota", "session_limit") for period in ("weekday", "weekend")}
_SCHEDULE = _LIMITS | {"sleep_enabled", "sleep_start", "sleep_end", "session_gap_minutes", "bonus_options"}
_PROTECTED = {"none", "other", "system", "home", "launcher", "screensaver", "com.local.tvtimewatch",
              "com.mbs.communityhome", "com.mbs.communityhomehelper",
              "io.github.xrogers.lgtvassist", "com.lginputmapper.app"}


def _app_id(value):
    return isinstance(value, str) and 0 < len(value) <= 64 and bool(
        re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*", value))


def _eligible(value):
    return (_app_id(value) and value.lower() not in _PROTECTED and not re.search(
        r"^(?:com\.(?:webos|palm|lge|lg|webosbrew|homebrew)|(?:org\.)?webos)(?:\.|$)|"
        r"(?:^|[.\-_])(?:screensaver|screen-saver|launcher|openlauncher)(?:[.\-_]|$)", value, re.IGNORECASE))


def _apps(value):
    if not isinstance(value, list) or len(value) > 12:
        return False
    seen = set()
    for app in value:
        if not isinstance(app, dict) or set(app) != {"id", "name", "track"}:
            return False
        name = app["name"]
        if (not _eligible(app["id"]) or app["id"] in seen or type(app["track"]) is not bool
                or not isinstance(name, str) or not name or name.strip() != name
                or re.search(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]", name)
                or (name != app["id"] and len(name.encode("utf-16-le")) > 64)):
            return False
        seen.add(app["id"])
    return True


class PairingError(Exception):
    """A local pairing problem, with a safe translation key only."""


def address(value: str) -> str:
    """No DNS, URLs, ports, implicit integer coercion or non-RFC1918 addresses."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError("invalid_host")
    ip = IPv4Address(value.strip())
    if not any(ip in net and ip not in (net.network_address, net.broadcast_address) for net in _LAN):
        raise ValueError("invalid_host")
    return str(ip)


def _integer(v, low=1, high=86400):
    return type(v) is int and low <= v <= high


def _hex(value, length):
    return isinstance(value, str) and len(value) == length and re.fullmatch(r"[0-9a-f]+", value) is not None


def _date(value):
    if not isinstance(value, str) or not re.fullmatch(r"20[2-9][0-9]-[0-9]{2}-[0-9]{2}", value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _setting(key, value):
    if key == "apps":
        return _apps(value)
    if key in ("enabled", "show_remaining", "sleep_enabled"):
        return type(value) is bool
    if key in _LIMITS or key in ("daily_quota_seconds", "session_limit_seconds"):
        return _integer(value, 0)
    if key in ("sleep_start", "sleep_end"):
        return isinstance(value, str) and bool(re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value))
    if key == "session_gap_minutes":
        return _integer(value, 0, 60)
    if key == "bonus_options":
        return (isinstance(value, list) and 1 <= len(value) <= 8 and all(_integer(v, 1, 1440) for v in value)
                and len(set(value)) == len(value))
    if key == "extra_step_seconds":
        return _integer(value)
    if key == "reset_minute":
        return _integer(value, 0, 1439)
    if key == "background":
        return value in _BACKGROUNDS
    if key == "message":
        # The monitor uses JavaScript UTF-16 code units for its 120 character limit.
        return (isinstance(value, str) and bool(value.strip()) and not re.search(r"[\x00-\x1f\ud800-\udfff]", value)
                and len(value.encode("utf-16-le")) <= 240)
    return False


def valid_command(body) -> bool:
    """Accept the existing monitor protocol, never a raw PIN or an arbitrary URL."""
    if (not isinstance(body, dict) or not _integer(body.get("protocol"), 3, 3)
            or set(body) - {"op", "instance", "version", "value", "protocol"}):
        return False
    if not _hex(body.get("instance"), 24) or not _integer(body.get("version"), 1, 2**53-1):
        return False
    op, value = body.get("op"), body.get("value")
    if op in ("lock", "unlock", "new_session", "reset_bonus", "reset_day", "stop_parent_free"):
        return "value" not in body
    if op == "parent_free":
        return "value" not in body or (type(value) is int and value in (30, 60, 120, 180))
    if op == "grant":
        return _integer(value)
    if op == "configure":
        return (isinstance(value, dict) and bool(value) and all(_setting(k, v) for k, v in value.items())
                and not any(f"{k}_seconds" in value and any(f"{k}_{p}_seconds" in value for p in ("weekday", "weekend"))
                            for k in ("daily_quota", "session_limit")))
    if op == "reset_pin":
        return (isinstance(value, dict) and set(value) == {"salt", "digest"}
                and _hex(value["salt"], 32) and _hex(value["digest"], 64))
    if op == "confirm_date":
        return _date(value)
    return False


def _status(data):
    """Project only typed public fields. Never relay unexpected fields or error text."""
    if not isinstance(data, dict) or not _hex(data.get("instance"), 24) or not _integer(data.get("version"), 0, 2**53-1):
        raise ValueError("invalid_response")
    reason = data.get("lock_reason")
    if reason not in (None, "daily_quota", "session_limit", "manual", "recovery", "sleep"):
        raise ValueError("invalid_response")
    result = {"instance": data["instance"], "version": data["version"], "lock_reason": reason}
    if "protocol" in data and not _integer(data["protocol"], 3, 3):
        raise ValueError("protocol_mismatch")
    if "protocol" in data:
        result["protocol"] = 3
    for key in _FLAGS:
        if type(data.get(key)) is not bool:
            raise ValueError("invalid_response")
        result[key] = data[key]
    if not result["version"]:
        if reason != "recovery" or not result["locked"]:
            raise ValueError("invalid_response")
        return result
    if result.get("protocol") == 3:
        for k in _SCHEDULE:
            if not _setting(k, data.get(k)):
                raise ValueError("invalid_response")
            result[k] = data[k]
        for k in ("parent_free", "paired", "sleep_active", "weekend"):
            if type(data.get(k)) is not bool:
                raise ValueError("invalid_response")
            result[k] = data[k]
        for k, maximum in (("free_remaining_seconds", 10800), ("parent_free_until", 2**53-1), ("warnings", 3)):
            if not _integer(data.get(k), 0, maximum):
                raise ValueError("invalid_response")
            result[k] = data[k]
        if "apps" not in data:
            raise ValueError("invalid_response")
        capabilities = data.get("capabilities")
        if isinstance(capabilities, dict) and _integer(capabilities.get("appCatalog"), 1, 1):
            result["capabilities"] = {"appCatalog": 1}
        for k in ("last_app", "notice", "foreground_name"):
            if _setting("message", data.get(k)):
                result[k] = data[k]
        rest = data.get("session_rest")
        if rest is not None:
            if (not isinstance(rest, dict) or set(rest) != {"state", "remaining_seconds", "until", "blocked_by"}
                    or rest["state"] not in ("disabled", "idle", "resting", "waiting")
                    or not _integer(rest["remaining_seconds"], 0, 3600)
                    or not _integer(rest["until"], 0, 2**53-1)
                    or not isinstance(rest["blocked_by"], list) or len(rest["blocked_by"]) > 7
                    or any(k not in ("calendar", "management_disabled", "manual", "daily_quota", "sleep", "parent_free", "observation")
                           for k in rest["blocked_by"])):
                raise ValueError("invalid_response")
            result["session_rest"] = rest
    if "apps" in data:
        foreground = data.get("foreground")
        if (not _apps(data["apps"]) or (foreground is not None and not _app_id(foreground))
                or type(data.get("selectable")) is not bool or (data["selectable"] and not _eligible(foreground))):
            raise ValueError("invalid_response")
        result.update(apps=data["apps"], foreground=foreground, selectable=data["selectable"])
        if "detected" in data:
            detected = data["detected"]
            if (not isinstance(detected, list) or len(detected) > 6 or not all(map(_eligible, detected))
                    or len(set(detected)) != len(detected)):
                raise ValueError("invalid_response")
            result["detected"] = detected
    for key in _TIMES:
        value = data.get(key)
        maximum = 2**53/1000 if key in ("session_used_seconds", "used_seconds_today") else 172800
        if type(value) not in (int, float) or not 0 <= value <= maximum:
            raise ValueError("invalid_response")
        result[key] = value
    for key in ("background", "message", "daily_quota_seconds", "session_limit_seconds", "extra_step_seconds", "reset_minute"):
        if not _setting(key, data.get(key)):
            raise ValueError("invalid_response")
        result[key] = data[key]
    last_reset = data.get("last_reset_date")
    if type(data.get("manual_lock")) is not bool or not _date(last_reset):
        raise ValueError("invalid_response")
    return {**result, "manual_lock": data["manual_lock"], "last_reset_date": last_reset}


def check_directory(folder: Path) -> None:
    directory = folder.lstat()
    if not stat.S_ISDIR(directory.st_mode) or (os.name == "posix" and directory.st_mode & 0o022):
        raise PairingError("unsafe_files")


def _context(folder: Path) -> ssl.SSLContext:
    try:
        check_directory(folder)
        for name in ("ca.pem", "ha.pem", "ha.key"):
            file = (folder / name).lstat()
            if not stat.S_ISREG(file.st_mode) or file.st_nlink != 1 or not 0 < file.st_size <= 32768:
                raise PairingError("unsafe_files")
            if os.name == "posix" and (file.st_mode & 0o022 or (name == "ha.key" and file.st_mode & 0o077)):
                raise PairingError("unsafe_files")
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.load_verify_locations(cafile=str(folder / "ca.pem"))
        # Passing a callback prevents an interactive OpenSSL passphrase prompt.
        ctx.load_cert_chain(folder / "ha.pem", folder / "ha.key", password=lambda: b"")
        return ctx
    except FileNotFoundError:
        raise PairingError("missing_files") from None
    except (OSError, ValueError):
        raise PairingError("invalid_files") from None


def catalog(data):
    if (not isinstance(data, dict) or set(data) != {"schema", "instance", "items", "ageMs", "cached", "truncated"}
            or not _integer(data["schema"], 1, 1) or not _hex(data["instance"], 24)
            or not _integer(data["ageMs"], 0, 59999) or type(data["cached"]) is not bool or type(data["truncated"]) is not bool
            or not isinstance(data["items"], list) or len(data["items"]) > 128):
        raise ValueError("invalid_catalog")
    seen = set()
    for row in data["items"]:
        if (not isinstance(row, dict) or set(row) != {"id", "title", "hasIcon", "selectable"} or not _eligible(row["id"])
                or row["id"] in seen or type(row["hasIcon"]) is not bool or type(row["selectable"]) is not bool):
            raise ValueError("invalid_catalog")
        title = row["title"]
        if title is None:
            if row["selectable"]:
                raise ValueError("invalid_catalog")
        elif (not isinstance(title, str) or not title or title.strip() != title or len(title.encode("utf-16-le")) > 160
              or re.search(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", title)):
            raise ValueError("invalid_catalog")
        seen.add(row["id"])
    return data


class Client:
    def __init__(self, host, directory, *, pairing=False):
        self.host = address(host)
        self.context = _context(Path(directory))
        self.port = PAIR_PORT if pairing else PORT
        self.latest = None
        try:
            # Bind HA display cache/intents to the existing public trust identity.
            self.binding = hashlib.sha256((Path(directory)/"ca.pem").read_bytes() +
                                          (Path(directory)/"ha.pem").read_bytes()).hexdigest()
        except FileNotFoundError:
            self.binding = None  # Isolated tests may replace _context, never a real paired client.

    def apps(self):
        if self.port != PORT:
            raise ValueError("pairing")
        conn = self._connection()
        try:
            conn.request("GET", "/apps")
            reply = conn.getresponse()
            if reply.status != 200:
                return reply.status if reply.status in (403, 404, 429, 502, 503) else 502, {"error": "unavailable"}
            raw = reply.read(32769)
            if len(raw) > 32768 or reply.headers.get_content_type() != "application/json":
                raise ValueError("invalid_catalog")
            return 200, catalog(json.loads(raw))
        finally:
            conn.close()

    def _connection(self):
        return http.client.HTTPSConnection(self.host, self.port, timeout=5, context=self.context)

    def wallpaper(self, state, raw):
        if (self.port != PORT or not self.latest or len(raw) > MAX_BYTES or state.get("protocol") != 3
                or any(self.latest.get(key) != state.get(key) for key in ("instance", "version", "protocol"))):
            return 409, {"error": "conflict"}
        headers = {"X-TV-" + key: str(state[key]) for key in ("instance", "version", "protocol")}
        headers.update({"Content-Type": "application/octet-stream", "X-TV-Action": "upload" if raw else "remove"})
        conn = self._connection()
        try:
            conn.request("POST", "/wallpaper", raw, headers)
            return self._response(conn, state)
        finally:
            conn.close()

    def request(self, command=None, *, confirm=False):
        conn = self._connection()
        try:
            if confirm:
                if self.port != PAIR_PORT or command is not None:
                    raise ValueError("invalid_request")
                conn.request('POST', '/pairing/confirm', b'{}', {'Content-Type': 'application/json'})
            elif command is None:
                conn.request('GET', '/status')
            else:
                if not valid_command(command):
                    return 400, {'error': 'invalid'}
                payload = json.dumps(command, separators=(',', ':'), ensure_ascii=False).encode()
                if len(payload) > 4096:
                    return 400, {'error': 'invalid'}
                if (self.port != PORT or not self.latest or self.latest.get('protocol') != 3
                        or self.latest['instance'] != command['instance'] or self.latest['version'] != command['version']):
                    return 409, {"error": "conflict"}
                conn.request('POST', '/command', payload, {'Content-Type': 'application/json'})
            return self._response(conn, command)
        finally:
            conn.close()

    def _response(self, conn, command):
        reply = conn.getresponse()
        if reply.status != 200:
            errors = {400: "invalid", 403: "denied", 409: "conflict", 429: "cooldown", 503: "unavailable"}
            return (reply.status, {"error": errors[reply.status]}) if reply.status in errors else (502, {"error":"invalid_response"})
        raw = reply.read(8193)
        if len(raw) > 8192 or reply.headers.get_content_type() != 'application/json':
            raise ValueError('invalid_response')
        result = _status(json.loads(raw))
        if command is not None and (result.get('protocol') != 3 or result['instance'] != command['instance']
                                    or result['version'] <= command['version']):
            raise ValueError('invalid_response')
        self.latest = result
        return 200, result


def connect(host, directory, *, pairing=False):
    """Check the paired endpoint via a read-only request before activation."""
    try:
        client = Client(host, directory, pairing=pairing)
        code, _ = client.request()
        if code != 200:
            raise PairingError("invalid_response")
        return client
    except ssl.SSLError:
        raise PairingError("tls_error") from None
    except (OSError, http.client.HTTPException):
        raise PairingError("cannot_connect") from None
    except (ValueError, RecursionError):
        raise PairingError("invalid_response") from None
