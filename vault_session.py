
import sqlite3

from getpass import getpass

from vault_crypto import decrypt_data

from vault_manager import (
    VAULT_PATH,
    get_database_summary,
    check_sqlite_support
)


class VaultSession:

    def __init__(self):

        self._connection = None

    def is_unlocked(self):

        return self._connection is not None

    def unlock(self, password):

        if self.is_unlocked():

            raise RuntimeError(
                "Vault is already unlocked."
            )

        check_sqlite_support()

        if not VAULT_PATH.exists():

            raise FileNotFoundError(
                "Encrypted vault not found."
            )

        encrypted_data = VAULT_PATH.read_bytes()

        database_data = decrypt_data(
            encrypted_data,
            password
        )

        connection = sqlite3.connect(":memory:")

        try:

            connection.deserialize(database_data)

            connection.execute(
                "PRAGMA temp_store = MEMORY"
            )

            get_database_summary(connection)

            # Read-only access for initial testing

            connection.execute(
                "PRAGMA query_only = ON"
            )

        except Exception:

            connection.close()
            raise

        self._connection = connection

        print("[PASS] Vault unlocked.")
        print("[PASS] Database loaded into RAM.")

    def _require_unlocked(self):

        if not self.is_unlocked():

            raise PermissionError(
                "Vault is locked. Authentication required."
            )

        return self._connection

    def get_summary(self):

        connection = self._require_unlocked()

        return get_database_summary(connection)

    def get_memories(self):

        connection = self._require_unlocked()

        rows = connection.execute("""
            SELECT memory_key, memory_value
            FROM memories
            ORDER BY memory_key
        """).fetchall()

        return dict(rows)

    def get_checkpoint_ids(self):

        connection = self._require_unlocked()

        rows = connection.execute("""
            SELECT id
            FROM checkpoints
            ORDER BY id
        """).fetchall()

        return [row[0] for row in rows]

    def lock(self):

        if self._connection is not None:

            self._connection.close()
            self._connection = None

        print("[PASS] Vault session locked.")


# Independent security session test

if __name__ == "__main__":

    print("=" * 45)
    print("NEXUSDRIVE - SECURE SESSION TEST")
    print("=" * 45)

    session = VaultSession()

    try:

        # Test 1: Access before authentication

        print("\n--- TEST 1: LOCKED ACCESS ---")

        try:

            session.get_memories()

        except PermissionError:

            print("[PASS] Unauthorized access blocked.")

        else:

            raise RuntimeError(
                "Locked vault allowed memory access."
            )

        # Test 2: Authenticate and unlock

        print("\n--- TEST 2: AUTHENTICATION ---")

        password = getpass(
            "Enter your master password: "
        )

        try:

            session.unlock(password)

        finally:

            del password

        # Test 3: Read actual stored information

        print("\n--- TEST 3: MEMORY ACCESS ---")

        summary = session.get_summary()

        for table, count in summary.items():

            print(f"{table}: {count} records")

        memories = session.get_memories()

        print(
            "[PASS] Memories retrieved from RAM:",
            len(memories)
        )

        checkpoint_ids = (
            session.get_checkpoint_ids()
        )

        print(
            "[PASS] Checkpoint IDs:",
            checkpoint_ids
        )

        # Test 4: Verify read-only protection

        print("\n--- TEST 4: READ-ONLY PROTECTION ---")

        connection = session._require_unlocked()

        try:

            connection.execute("""
                CREATE TABLE vault_write_test (
                    id INTEGER
                )
            """)

        except sqlite3.OperationalError as error:

            if "readonly" not in str(error).lower():
                raise

            print("[PASS] Database write blocked.")

        else:

            raise RuntimeError(
                "Read-only protection failed."
            )

        # Test 5: Lock session

        print("\n--- TEST 5: SESSION LOCKING ---")

        session.lock()

        # Test 6: Access after locking

        print("\n--- TEST 6: POST-LOCK ACCESS ---")

        try:

            session.get_memories()

        except PermissionError:

            print("[PASS] Memory access blocked.")

        else:

            raise RuntimeError(
                "Memory accessible after locking."
            )

        print("\n========================================")
        print("ALL SECURE SESSION TESTS PASSED")
        print("========================================")

        print("Original database unchanged.")
        print("Encrypted vault unchanged.")

    except Exception as error:

        print("\nSession error:", error)
        raise SystemExit(1)

    finally:

        if session.is_unlocked():

            session.lock()
