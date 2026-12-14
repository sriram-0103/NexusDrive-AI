
import os
import sqlite3
import tempfile
import uuid

from pathlib import Path
from getpass import getpass
from unittest.mock import patch
from contextlib import contextmanager

from vault_crypto import (
    encrypt_data,
    decrypt_data
)

from vault_manager import (
    VAULT_PATH,
    get_database_summary,
    check_sqlite_support
)


def atomic_replace(path, encrypted_data):

    path = Path(path)

    fd, temp_name = tempfile.mkstemp(
        prefix=".nexus_",
        suffix=".nxv.tmp",
        dir=path.parent
    )

    temp_path = Path(temp_name)

    try:

        with os.fdopen(fd, "wb") as file:

            file.write(encrypted_data)
            file.flush()
            os.fsync(file.fileno())

        # Replace only after encrypted data is written

        os.replace(temp_path, path)

    except BaseException:

        temp_path.unlink(missing_ok=True)
        raise


def open_memory_database(data):

    connection = sqlite3.connect(":memory:")

    try:

        connection.deserialize(data)

        connection.execute(
            "PRAGMA temp_store = MEMORY"
        )

        get_database_summary(connection)

        return connection

    except Exception:

        connection.close()
        raise


class WritableVault:

    def __init__(self, vault_path):

        self.path = Path(vault_path)
        self._connection = None
        self._password = None
        self._encrypted_snapshot = None

    def is_unlocked(self):

        return self._connection is not None

    def unlock(self, password):

        if self.is_unlocked():

            raise RuntimeError(
                "Vault already unlocked."
            )

        check_sqlite_support()

        encrypted = self.path.read_bytes()

        data = decrypt_data(
            encrypted,
            password
        )

        connection = open_memory_database(data)

        connection.execute(
            "PRAGMA query_only = ON"
        )

        self._connection = connection
        self._password = password
        self._encrypted_snapshot = encrypted

    def _require_unlocked(self):

        if not self.is_unlocked():

            raise PermissionError(
                "Vault locked. Authentication required."
            )

        return self._connection

    def verify_password(self, password):
        self._require_unlocked()
        if not isinstance(password, str) or not password:
            return False
        encrypted = self.path.read_bytes()
        if encrypted != self._encrypted_snapshot:
            raise RuntimeError('Vault changed outside this session.')
        try:
            decrypted = decrypt_data(encrypted, password)
        except ValueError:
            return False
        del decrypted
        return True

    def get_memory(self, key):

        connection = self._require_unlocked()

        row = connection.execute("""
            SELECT memory_value
            FROM memories
            WHERE memory_key = ?
        """, (key,)).fetchone()

        return row[0] if row else None

    def get_summary(self):

        connection = self._require_unlocked()

        return get_database_summary(connection)





    @contextmanager
    def write_transaction(self):

        current = self._require_unlocked()

        if getattr(self, "_write_in_progress", False):

            raise RuntimeError(
                "Nested write transactions are not allowed."
            )

        self._write_in_progress = True
        candidate = None

        try:

            candidate = open_memory_database(
                current.serialize()
            )

            candidate.execute(
                "PRAGMA query_only = OFF"
            )

            with candidate:

                yield candidate

            get_database_summary(candidate)

            updated_data = candidate.serialize()

            encrypted = encrypt_data(
                updated_data,
                self._password
            )

            recovered = decrypt_data(
                encrypted,
                self._password
            )

            if recovered != updated_data:

                raise RuntimeError(
                    "Encryption verification failed."
                )

            candidate.execute(
                "PRAGMA query_only = ON"
            )

            if (
                self.path.read_bytes()
                != self._encrypted_snapshot
            ):

                raise RuntimeError(
                    "Vault changed outside this session."
                )

            atomic_replace(
                self.path,
                encrypted
            )

            self._connection = candidate
            self._encrypted_snapshot = encrypted

            candidate = None

            current.close()

        finally:

            if candidate is not None:

                candidate.close()

            self._write_in_progress = False


    def save_memory(self, key, value):

        self._require_unlocked()

        if not isinstance(key, str) or not key.strip():

            raise ValueError("Invalid memory key.")

        if not isinstance(value, str) or not value.strip():

            raise ValueError("Invalid memory value.")

        with self.write_transaction() as connection:

            connection.execute("""
                INSERT INTO memories (
                    memory_key,
                    memory_value,
                    updated_at
                )

                VALUES (?, ?, CURRENT_TIMESTAMP)

                ON CONFLICT(memory_key)
                DO UPDATE SET
                    memory_value = excluded.memory_value,
                    updated_at = CURRENT_TIMESTAMP

            """, (key, value))



    def lock(self):

        if self._connection is not None:

            self._connection.close()

        self._connection = None
        self._password = None
        self._encrypted_snapshot = None


# Independent encrypted writing experiment

if __name__ == "__main__":

    print("=" * 45)
    print("NEXUSDRIVE - ENCRYPTED WRITING TEST")
    print("=" * 45)

    password = getpass(
        "\nEnter master password: "
    )

    try:

        # Preserve the actual vault.
        # All writes use a temporary encrypted copy.

        original_vault = VAULT_PATH.read_bytes()

        with tempfile.TemporaryDirectory(
            prefix="nexus_vault_test_"
        ) as folder:

            test_path = (
                Path(folder) / "test_memory.nxv"
            )

            test_path.write_bytes(original_vault)

            vault = WritableVault(test_path)

            key = "security_test_" + uuid.uuid4().hex
            value = "NEXUS-PERSISTENCE-829"

            try:

                print("\n--- TEST 1: LOCKED WRITE ---")

                try:

                    vault.save_memory(key, value)

                except PermissionError:

                    print(
                        "[PASS] Unauthorized write blocked."
                    )

                else:

                    raise RuntimeError(
                        "Locked vault accepted a write."
                    )

                print("\n--- TEST 2: UNLOCK ---")

                vault.unlock(password)

                before = vault.get_summary()

                print(
                    "[PASS] Authenticated vault opened."
                )

                print(
                    "Initial memories:",
                    before["memories"]
                )

                print(
                    "\n--- TEST 3: ENCRYPTED SAVE ---"
                )

                vault.save_memory(key, value)

                if vault.get_memory(key) != value:

                    raise RuntimeError(
                        "Saved memory not found."
                    )

                after = vault.get_summary()

                expected = dict(before)
                expected["memories"] += 1

                if after != expected:

                    raise RuntimeError(
                        "Unexpected record count change."
                    )

                print(
                    "[PASS] Memory saved into encrypted vault."
                )

                print(
                    "Updated memories:",
                    after["memories"]
                )

                print(
                    "\n--- TEST 4: PERSISTENCE ---"
                )

                vault.lock()

                vault.unlock(password)

                if vault.get_memory(key) != value:

                    raise RuntimeError(
                        "Memory lost after reopening."
                    )

                print(
                    "[PASS] Memory survived lock and reopen."
                )

                print(
                    "[PASS] Encrypted persistence verified."
                )

                print(
                    "\n--- TEST 5: SAVE FAILURE RECOVERY ---"
                )

                saved_bytes = test_path.read_bytes()

                try:

                    with patch(
                        "os.replace",
                        side_effect=OSError(
                            "Simulated storage failure"
                        )
                    ):

                        vault.save_memory(
                            key,
                            "SHOULD-NOT-BE-SAVED"
                        )

                except OSError:

                    print(
                        "[PASS] Storage failure detected."
                    )

                else:

                    raise RuntimeError(
                        "Simulated failure not detected."
                    )

                if vault.get_memory(key) != value:

                    raise RuntimeError(
                        "Active memory changed after failure."
                    )

                if test_path.read_bytes() != saved_bytes:

                    raise RuntimeError(
                        "Vault changed after failed save."
                    )

                print(
                    "[PASS] Previous memory preserved."
                )

                print(
                    "[PASS] Previous encrypted vault preserved."
                )

                print(
                    "\n--- TEST 6: FINAL VERIFICATION ---"
                )

                vault.lock()
                vault.unlock(password)

                if vault.get_memory(key) != value:

                    raise RuntimeError(
                        "Final persistence verification failed."
                    )

                if vault.get_summary() != expected:

                    raise RuntimeError(
                        "Database record count mismatch."
                    )

                if VAULT_PATH.read_bytes() != original_vault:

                    raise RuntimeError(
                        "Original vault unexpectedly changed."
                    )

                if set(Path(folder).iterdir()) != {test_path}:

                    raise RuntimeError(
                        "Unexpected temporary files remain."
                    )

                print(
                    "[PASS] All previous record counts preserved."
                )

                print(
                    "[PASS] Original vault unchanged."
                )

                print(
                    "[PASS] No extra database files created."
                )

            finally:

                vault.lock()

        print("\n========================================")
        print("ALL ENCRYPTED WRITING TESTS PASSED")
        print("========================================")

        print("Temporary encrypted test copy removed.")
        print("Original database not accessed.")
        print("Original vault unchanged.")

    except Exception as error:

        print("\nEncrypted writing error:", error)
        raise SystemExit(1)

    finally:

        del password
