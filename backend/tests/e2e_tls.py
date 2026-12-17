"""Short-lived test certificate in a disposable Docker volume; never production."""

import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

if os.environ.get("E2E_TEST_RUN") != "1":
    raise RuntimeError("Disposable E2E certificate generator only")

root = Path("/certs/live/aziin-shop.ir")
root.mkdir(parents=True, exist_ok=True)
key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "edge")])
certificate = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(x509.random_serial_number())
    .not_valid_before(datetime.now(UTC) - timedelta(minutes=5))
    .not_valid_after(datetime.now(UTC) + timedelta(days=1))
    .add_extension(x509.SubjectAlternativeName([x509.DNSName("edge")]), critical=False)
    .sign(key, hashes.SHA256())
)
(root / "privkey.pem").write_bytes(
    key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
)
(root / "privkey.pem").chmod(0o600)
(root / "fullchain.pem").write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
