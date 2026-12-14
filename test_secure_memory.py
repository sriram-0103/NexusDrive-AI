
import sqlite3
import tempfile
import uuid

from pathlib import Path
from getpass import getpass
from unittest.mock import patch

from memory import (
    initialize_memory,
    save_memory,
    get_memories
)

from database_access import (
    unlock_database,
    lock_database,
    is_database_unlocked
)

from vault_manager import VAULT_PATH


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


def verify_blocked(operation):

    try:

        operation()

    except PermissionError:

        return

    raise RuntimeError(
        "Locked database allowed access."
    )


def run_test():

    print("=" * 45)
    print("NEXUSDRIVE - SECURE MEMORY INTEGRATION")
    print("=" * 45)

    password = getpass(
        "\nEnter master password: "
    )

    original_bytes = VAULT_PATH.read_bytes()

    original_connect = sqlite3.connect

    # Reject every disk-backed SQLite connection
    # during this integration test.

    def memory_only_connect(database, *args, **kwargs):

        if database != ":memory:":

            raise RuntimeError(
                "Plaintext SQLite access detected."
            )

        return original_connect(
            database, *args, **kwargs
        )

    try:

        with tempfile.TemporaryDirectory(
            prefix="nexus_memory_integration_"
        ) as folder:

            test_path = (
                Path(folder) / "integration_test.nxv"
            )

            test_path.write_bytes(original_bytes)

            key = "integration_test_" + uuid.uuid4().hex

            value = "NEXUS-SECURE-MEMORY-829"

            try:

                with patch(
                    "sqlite3.connect",
                    side_effect=memory_only_connect
                ):

                    print(
                        "\n--- TEST 1: LOCKED ACCESS ---"
                    )

                    verify_blocked(get_memories)

                    verify_blocked(
                        lambda: save_memory(key, value)
                    )

                    print("[PASS] Locked reading blocked.")
                    print("[PASS] Locked writing blocked.")

                    print(
                        "\n--- TEST 2: AUTHENTICATION ---"
                    )

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    initialize_memory()

                    original_memories = get_memories()

                    print(
                        "[PASS] Original memory engine connected."
                    )

                    print(
                        "Existing memories:",
                        len(original_memories)
                    )

                    print(
                        "\n--- TEST 3: MEMORY SAVE ---"
                    )

                    save_memory(key, value)

                    updated = get_memories()

                    expected = dict(original_memories)
                    expected[key] = value

                    require(
                        updated == expected,
                        "Memory verification failed."
                    )

                    print(
                        "[PASS] Memory saved through memory.py."
                    )

                    print(
                        "Updated memories:",
                        len(updated)
                    )

                    print(
                        "\n--- TEST 4: PERSISTENCE ---"
                    )

                    lock_database()

                    verify_blocked(get_memories)

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    initialize_memory()

                    require(
                        get_memories() == expected,
                        "Memory persistence failed."
                    )

                    print(
                        "[PASS] Memory retained after reopening."
                    )

                    print(
                        "[PASS] Previous memory values preserved."
                    )

                    print(
                        "\n--- TEST 5: MEMORY UPDATE ---"
                    )

                    new_value = "NEXUS-MEMORY-UPDATED"

                    save_memory(key, new_value)

                    expected[key] = new_value

                    lock_database()

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    require(
                        get_memories() == expected,
                        "Memory update verification failed."
                    )

                    print(
                        "[PASS] Existing memory updated securely."
                    )

                    print(
                        "[PASS] No duplicate memory created."
                    )

                    print(
                        "\n--- TEST 6: FINAL SECURITY CHECK ---"
                    )

                    lock_database()

                    verify_blocked(get_memories)

                    require(
                        VAULT_PATH.read_bytes()
                        == original_bytes,
                        "Original vault changed."
                    )

                    print(
                        "[PASS] Original vault unchanged."
                    )

                    print(
                        "[PASS] No disk-backed SQLite connection."
                    )

                    print(
                        "[PASS] Database session locked."
                    )

            finally:

                if is_database_unlocked():
                    lock_database()

        print("\n========================================")
        print("ALL SECURE MEMORY INTEGRATION TESTS PASSED")
        print("========================================")

        print("Temporary encrypted vault removed.")
        print("Original memory records preserved.")

    finally:

        del password


if __name__ == "__main__":

    try:

        run_test()

    except Exception as error:

        print("\nIntegration error:", error)
        raise SystemExit(1)
