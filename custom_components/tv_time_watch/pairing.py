"""Pair by comparing public certificates on two trusted screens. No shared PIN."""

import base64
import hashlib
import http.client
import json
import os
import re
import secrets
import stat
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from ipaddress import IPv4Address
from pathlib import Path

from cryptography import x509
from cryptography.exceptions import UnsupportedAlgorithm
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

from . import client
from .client import PairingError, address, check_directory
from .const import PAIR_PORT

_LOCK = threading.RLock()
_FILES = ("ca.pem", "ha.pem", "ha.key")
_PEM = serialization.Encoding.PEM
_DER = serialization.Encoding.DER


@dataclass(frozen=True, repr=False, slots=True)
class Offer:
    host: str
    code: str
    files: tuple[bytes, bytes, bytes]
    expires: float


def _certificate(subject_name, public_key, issuer_name, issuer_key, usage=None, san_ip=None):
    authority = usage is None

    now = datetime.now(UTC)
    builder = (
        x509.CertificateBuilder()
        .issuer_name(issuer_name)
        .subject_name(subject_name)
        .public_key(public_key)
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=365))
        .add_extension(x509.BasicConstraints(ca=authority, path_length=0 if authority else None), True)
        .add_extension(
            x509.KeyUsage(not authority, False, False, False, False, authority, authority, False, False),
            True,
        )
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(public_key), False)
        .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(issuer_key.public_key()), False)
    )
    if usage is not None:
        builder = builder.add_extension(x509.ExtendedKeyUsage([usage]), False)
    if san_ip is not None:
        builder = builder.add_extension(x509.SubjectAlternativeName([x509.IPAddress(san_ip)]), False)
    return builder.sign(issuer_key, hashes.SHA256())


def _issue(host, public_key):
    """The CA signs exactly one client and the TV's public key, then goes away."""
    if not isinstance(public_key, ec.EllipticCurvePublicKey) or not isinstance(public_key.curve, ec.SECP256R1):
        raise PairingError("pair_failed")

    def name(role):
        return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "TV Time Watch " + role)])

    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca = _certificate(name("pair CA"), ca_key.public_key(), name("pair CA"), ca_key)
    key = ec.generate_private_key(ec.SECP256R1())
    ha = _certificate(name("ha"), key.public_key(), ca.subject, ca_key, ExtendedKeyUsageOID.CLIENT_AUTH)
    tv = _certificate(name("tv"), public_key, ca.subject, ca_key, ExtendedKeyUsageOID.SERVER_AUTH, IPv4Address(host))
    ca_der, tv_der = ca.public_bytes(_DER), tv.public_bytes(_DER)
    digest = hashlib.sha256(ca_der + tv_der).hexdigest()[:32].upper()
    code = " ".join(digest[i:i+4] for i in range(0, 32, 4))
    files = (ca.public_bytes(_PEM), ha.public_bytes(_PEM),
             key.private_bytes(_PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    public = {"ca": base64.b64encode(ca_der).decode(), "tv": base64.b64encode(tv_der).decode()}
    return Offer(host, code, files, time.monotonic() + 90), public


def _exchange(host, public=None):
    # Untrusted discovery only. Neither the code nor any secret is sent here.
    conn = http.client.HTTPConnection(host, PAIR_PORT, timeout=5)
    try:
        if public is None:
            conn.request("GET", "/pairing/key")
        else:
            conn.request("POST", "/pairing/offer", json.dumps(public).encode(), {"Content-Type": "application/json"})
        reply = conn.getresponse()
        raw = reply.read(1025)
        if reply.status != 200 or len(raw) > 1024 or reply.headers.get_content_type() != "application/json":
            raise PairingError("pair_failed")
        response = json.loads(raw)
        if not isinstance(response, dict):
            raise PairingError("pair_failed")
        return response
    except (ValueError, TypeError, RecursionError):
        raise PairingError("pair_failed") from None
    except (OSError, http.client.HTTPException):
        raise PairingError("pair_unavailable") from None
    finally:
        conn.close()


def begin(host: str) -> Offer:
    host = address(host)
    try:
        discovery = _exchange(host)
        if discovery.get("bind") != host:
            raise PairingError("pair_address")
        key = base64.b64decode(discovery["key"], validate=True)
        offer, public = _issue(host, serialization.load_der_public_key(key))
        if _exchange(host, public) != {"ok": True}:
            raise PairingError("pair_failed")
        return offer
    except (OSError, ValueError, KeyError, TypeError, RecursionError, UnsupportedAlgorithm):
        raise PairingError("pair_failed") from None


def _sync(folder):
    if os.name == "posix":
        fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def _write(path, data):
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(path, flags, 0o600), "wb") as file:
        file.write(data)
        file.flush()
        os.fsync(file.fileno())


def _profile(root, marker):
    """Select only a managed child of a safe root, never an arbitrary path."""
    try:
        check_directory(root)
        info = (root / marker).lstat()
    except FileNotFoundError:
        return None
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > 64
            or (os.name == "posix" and info.st_mode & 0o077)):
        raise PairingError("unsafe_files")
    name = (root / marker).read_bytes()
    if not re.fullmatch(rb"pair-[a-f0-9]{32}", name):
        raise PairingError("invalid_files")
    return root / name.decode("ascii")


def _activate(root):
    os.replace(root / "pending", root / "active")
    _sync(root)


def connect(host, directory):
    """Resolve an interrupted commit by authenticated read, never replay a write."""
    root = Path(directory)
    with _LOCK:
        try:
            active = _profile(root, "active")
            pending = _profile(root, "pending")
            if pending:
                try:
                    verified = client.connect(host, pending)
                except PairingError:
                    if not active and not (root / "ca.pem").exists():
                        raise PairingError("missing_files") from None
                else:
                    _activate(root)
                    return verified
            return client.connect(host, active or root)
        except OSError:
            raise PairingError("unsafe_files") from None


def offline_client(host, directory):
    """Load existing credentials without network access or changing pairing pointers."""
    root = Path(directory)
    with _LOCK:
        if _profile(root, "pending"):
            raise PairingError("pair_incomplete")
        return client.Client(host, _profile(root, "active") or root)


def finish(offer: Offer, directory) -> None:
    """Stage a complete generation, prove both keys, commit, then switch one pointer."""
    root = Path(directory)
    folder = root / ("pair-" + secrets.token_hex(16))
    with _LOCK:
        created = pending = False
        try:
            if time.monotonic() >= offer.expires:
                raise PairingError("pair_expired")
            root.mkdir(mode=0o700, exist_ok=True)
            _profile(root, "active")
            _profile(root, "pending")
            folder.mkdir(mode=0o700)
            created = True
            for name, content in zip(_FILES, offer.files, strict=True):
                _write(folder / name, content)
            _sync(folder)
            candidate = client.connect(offer.host, folder, pairing=True)
            # Save a recoverable pointer *before* asking the TV to switch trust.
            pointer = folder / "pointer"
            _write(pointer, folder.name.encode("ascii"))
            os.replace(pointer, root / "pending")
            pending = True
            _sync(root)
            try:
                status, _ = candidate.request(confirm=True)
                if status != 200:
                    raise PairingError("pair_failed")
            except (OSError, http.client.HTTPException, ValueError, RecursionError):
                # The TV may have committed despite a lost reply. Check over
                # the normal port; retain pending if this read also fails.
                pass
            client.connect(offer.host, folder)
            _activate(root)
        except OSError:
            raise PairingError("unsafe_files") from None
        finally:
            if created and not pending:
                try:
                    for name in (*_FILES, "pointer"):
                        (folder / name).unlink(missing_ok=True)
                    folder.rmdir()
                except OSError:
                    raise PairingError("unsafe_files") from None
