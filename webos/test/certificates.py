"""Create a fresh, single-pair CA, server and client. Never write the CA key."""
from datetime import UTC, datetime, timedelta
from ipaddress import IPv4Address

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID


def issue(folder, address):
    ip = IPv4Address(address)
    now = datetime.now(UTC)
    pem = serialization.Encoding.PEM
    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'TV Time Watch pair CA')])

    def certificate(name, key, authority=False):
        return (x509.CertificateBuilder().issuer_name(ca_name).subject_name(name)
                .public_key(key.public_key()).serial_number(x509.random_serial_number())
                .not_valid_before(now - timedelta(minutes=5)).not_valid_after(now + timedelta(days=365))
                .add_extension(x509.BasicConstraints(ca=authority, path_length=0 if authority else None), True)
                .add_extension(x509.KeyUsage(not authority, False, False, False, False, authority, authority, False, False), True)
                .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), False)
                .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), False))

    def write(path, data):
        with path.open('xb') as f:
            f.write(data)
        path.chmod(0o600)

    ca = certificate(ca_name, ca_key, True).sign(ca_key, hashes.SHA256())
    for role, usage in [('tv', ExtendedKeyUsageOID.SERVER_AUTH), ('ha', ExtendedKeyUsageOID.CLIENT_AUTH)]:
        dest = folder / role
        dest.mkdir(mode=0o700)
        key = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'TV Time Watch ' + role)])
        cert = certificate(name, key).add_extension(x509.ExtendedKeyUsage([usage]), False)
        if role == 'tv':
            cert = cert.add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip)]), False)
            write(dest / 'bind', (str(ip) + '\n').encode('ascii'))
        write(dest / 'ca.pem', ca.public_bytes(pem))
        write(dest / (role + '.pem'), cert.sign(ca_key, hashes.SHA256()).public_bytes(pem))
        write(dest / (role + '.key'), key.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
