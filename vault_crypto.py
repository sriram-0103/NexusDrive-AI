
import os
import json

from getpass import getpass
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from cryptography.exceptions import InvalidTag


MAGIC = b"NDXV1"
SALT_SIZE = 16
NONCE_SIZE = 12
KEY_SIZE = 32


def derive_key(password, salt):

    kdf = Scrypt(
        salt=salt,
        length=KEY_SIZE,
        n=2**17,
        r=8,
        p=1
    )

    return kdf.derive(
        password.encode("utf-8")
    )


def encrypt_data(data, password):

    if not password:
        raise ValueError("Password is required.")

    salt = os.urandom(SALT_SIZE)
    nonce = os.urandom(NONCE_SIZE)

    key = derive_key(password, salt)

    aes = AESGCM(key)

    header = MAGIC + salt + nonce

    ciphertext = aes.encrypt(
        nonce,
        data,
        header
    )

    return header + ciphertext


def decrypt_data(encrypted_data, password):

    header_size = (
        len(MAGIC) + SALT_SIZE + NONCE_SIZE
    )

    if len(encrypted_data) < header_size + 16:
        raise ValueError("Invalid vault format.")

    if not encrypted_data.startswith(MAGIC):
        raise ValueError("Unsupported vault format.")

    salt_start = len(MAGIC)
    salt_end = salt_start + SALT_SIZE
    nonce_end = salt_end + NONCE_SIZE

    salt = encrypted_data[salt_start:salt_end]
    nonce = encrypted_data[salt_end:nonce_end]

    header = encrypted_data[:nonce_end]
    ciphertext = encrypted_data[nonce_end:]

    key = derive_key(password, salt)

    aes = AESGCM(key)

    try:

        return aes.decrypt(
            nonce,
            ciphertext,
            header
        )

    except InvalidTag:

        raise ValueError(
            "Incorrect password or damaged vault."
        ) from None


# Independent security test

if __name__ == "__main__":

    print("=" * 45)
    print("NEXUSDRIVE AI - ENCRYPTION TEST")
    print("=" * 45)

    password = getpass(
        "\nCreate a test master password: "
    )

    if len(password) < 12:

        print("Use at least 12 characters.")
        raise SystemExit(1)

    confirmation = getpass(
        "Confirm master password: "
    )

    if password != confirmation:

        print("Passwords do not match.")
        raise SystemExit(1)

    # Synthetic data only

    test_memory = {
        "project": "Encryption Test",
        "preference": "Python",
        "test_code": "NEXUS-SECURE-829"
    }

    original_data = json.dumps(
        test_memory
    ).encode("utf-8")

    encrypted = encrypt_data(
        original_data,
        password
    )

    print("\n[PASS] Encryption completed.")

    vault_path = Path(__file__).parent / "vault_test.nxv"

    vault_path.write_bytes(encrypted)

    print("[PASS] Encrypted test file created.")

    # Read and decrypt the saved file

    saved_data = vault_path.read_bytes()

    decrypted = decrypt_data(
        saved_data,
        password
    )

    if decrypted != original_data:

        raise RuntimeError("Decryption test failed.")

    print("[PASS] Decryption successful.")

    print("\nRecovered test memory:")
    print(decrypted.decode("utf-8"))

    # Wrong password test

    try:

        decrypt_data(
            saved_data,
            password + "-incorrect"
        )

    except ValueError:

        print("\n[PASS] Incorrect password rejected.")

    else:

        raise RuntimeError(
            "Wrong password was accepted."
        )

    # Tampering detection test

    tampered = bytearray(saved_data)
    tampered[-1] ^= 1

    try:

        decrypt_data(
            bytes(tampered),
            password
        )

    except ValueError:

        print("[PASS] Modified ciphertext rejected.")

    else:

        raise RuntimeError(
            "Tampered ciphertext was accepted."
        )

    print("\n========================================")
    print("ALL ENCRYPTION TESTS PASSED")
    print("========================================")

    print("Test vault:", vault_path)
    print("Existing SQLite database unchanged.")
