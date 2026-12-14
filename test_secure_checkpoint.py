
import sqlite3
import tempfile

from pathlib import Path
from getpass import getpass
from unittest.mock import patch

from database_access import (
    unlock_database,
    lock_database,
    is_database_unlocked,
    database_transaction,
    read_rows
)

from checkpoint_engine import (
    initialize_checkpoints,
    create_checkpoint,
    list_checkpoints,
    get_checkpoint
)

from automatic_checkpoint import (
    create_automatic_checkpoint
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
        "Locked vault allowed access."
    )


def get_checkpoint_rows():

    return read_rows("""
        SELECT *
        FROM checkpoints
        ORDER BY id
    """)


def get_other_records():

    return {
        table: read_rows(
            f"SELECT * FROM {table} ORDER BY rowid"
        )
        for table in (
            "memories",
            "migrations",
            "recovery_runs"
        )
    }


def run_test():

    print("=" * 48)
    print("NEXUSDRIVE - SECURE CHECKPOINT TEST")
    print("=" * 48)

    password = getpass(
        "\nEnter master password: "
    )

    original_bytes = VAULT_PATH.read_bytes()
    original_connect = sqlite3.connect

    # Block all disk-backed SQLite connections
    # during the experiment.

    def memory_only_connect(
        database, *args, **kwargs
    ):

        if database != ":memory:":

            raise RuntimeError(
                "Plaintext database access detected."
            )

        return original_connect(
            database, *args, **kwargs
        )

    try:

        with tempfile.TemporaryDirectory(
            prefix="nexus_checkpoint_test_"
        ) as folder:

            test_path = (
                Path(folder) / "checkpoint_test.nxv"
            )

            test_path.write_bytes(original_bytes)

            try:

                with patch(
                    "sqlite3.connect",
                    side_effect=memory_only_connect
                ):

                    # TEST 1

                    print("\n--- TEST 1: LOCKED ACCESS ---")

                    verify_blocked(
                        lambda: get_checkpoint(2)
                    )

                    verify_blocked(
                        lambda: create_automatic_checkpoint([])
                    )

                    print(
                        "[PASS] Unauthorized checkpoint access blocked."
                    )

                    # TEST 2

                    print("\n--- TEST 2: AUTHENTICATION ---")

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    initialize_checkpoints()

                    original_rows = get_checkpoint_rows()
                    original_other = get_other_records()

                    require(
                        get_checkpoint(2) is not None,
                        "Original checkpoint not found."
                    )

                    print(
                        "Original checkpoints:",
                        len(original_rows)
                    )

                    print(
                        "[PASS] Existing checkpoint retrieved."
                    )

                    # TEST 3

                    print("\n--- TEST 3: MANUAL CHECKPOINT ---")

                    manual_inputs = [
                        "Secure Inventory API",
                        "manage inventory records",
                        "Python; SQLite",
                        "database schema",
                        "authentication; CRUD endpoints",
                        "no external database",
                        "Manual security test",
                        "y"
                    ]

                    with patch(
                        "builtins.input",
                        side_effect=manual_inputs
                    ):

                        create_checkpoint()

                    manual_rows = get_checkpoint_rows()

                    require(
                        len(manual_rows)
                        == len(original_rows) + 1,
                        "Manual checkpoint not saved."
                    )

                    manual_id = manual_rows[-1][0]

                    manual_checkpoint = get_checkpoint(
                        manual_id
                    )

                    require(
                        manual_checkpoint["project_name"]
                        == "Secure Inventory API",
                        "Manual checkpoint content mismatch."
                    )

                    print(
                        "[PASS] Manual checkpoint saved securely."
                    )

                    print(
                        "Manual checkpoint ID:",
                        manual_id
                    )

                    # TEST 4

                    print(
                        "\n--- TEST 4: AUTOMATIC CHECKPOINT ---"
                    )

                    statements = [
                        "My current project is Secure Student API.",
                        "Our objective is to manage student records.",
                        "We have decided to use Python and SQLite.",
                        "We have completed the database schema.",
                        "Our pending tasks are authentication and CRUD endpoints.",
                        "Our constraint is no external database."
                    ]

                    history = [
                        {
                            "role": "user",
                            "content": statement
                        }
                        for statement in statements
                    ]

                    # Run the real local Qwen model.
                    # Only user approval is simulated.

                    with patch(
                        "builtins.input",
                        return_value="y"
                    ):

                        create_automatic_checkpoint(history)

                    automatic_rows = get_checkpoint_rows()

                    require(
                        len(automatic_rows)
                        == len(original_rows) + 2,
                        "Automatic checkpoint not saved."
                    )

                    automatic_id = automatic_rows[-1][0]

                    automatic_checkpoint = get_checkpoint(
                        automatic_id
                    )

                    expected = {
                        "project_name": "Secure Student API",
                        "objective": "manage student records",
                        "decisions": ["Python", "SQLite"],
                        "completed_tasks": ["database schema"],
                        "pending_tasks": [
                            "authentication",
                            "CRUD endpoints"
                        ],
                        "constraints": [
                            "no external database"
                        ]
                    }

                    for field, value in expected.items():

                        require(
                            automatic_checkpoint.get(field)
                            == value,
                            f"Incorrect extracted field: {field}"
                        )

                    require(
                        automatic_checkpoint.get(
                            "creation_method"
                        ) == "automatic_extraction",
                        "Automatic checkpoint metadata missing."
                    )

                    require(
                        bool(automatic_checkpoint.get(
                            "source_evidence"
                        )),
                        "Source evidence missing."
                    )

                    print(
                        "[PASS] Automatic checkpoint saved securely."
                    )

                    print(
                        "[PASS] All 8 essential facts verified."
                    )

                    print(
                        "[PASS] Source evidence retained."
                    )

                    print(
                        "Automatic checkpoint ID:",
                        automatic_id
                    )

                    # TEST 5

                    print("\n--- TEST 5: PERSISTENCE ---")

                    lock_database()

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    require(
                        get_checkpoint(manual_id)
                        == manual_checkpoint,
                        "Manual checkpoint lost."
                    )

                    require(
                        get_checkpoint(automatic_id)
                        == automatic_checkpoint,
                        "Automatic checkpoint lost."
                    )

                    require(
                        get_checkpoint_rows() == automatic_rows,
                        "Checkpoint records changed."
                    )

                    require(
                        automatic_rows[:len(original_rows)]
                        == original_rows,
                        "Original checkpoints changed."
                    )

                    print(
                        "[PASS] Both checkpoints survived reopening."
                    )

                    print(
                        "[PASS] Original checkpoints preserved."
                    )

                    print(
                        "Total checkpoints:",
                        len(get_checkpoint_rows())
                    )

                    # TEST 6

                    print("\n--- TEST 6: READ-ONLY LISTING ---")

                    before_listing = test_path.read_bytes()

                    list_checkpoints()

                    require(
                        test_path.read_bytes()
                        == before_listing,
                        "Listing unexpectedly modified vault."
                    )

                    print(
                        "[PASS] Listing does not rewrite vault."
                    )

                    # TEST 7

                    print("\n--- TEST 7: STORAGE FAILURE ---")

                    before_failure = test_path.read_bytes()

                    try:

                        with patch(
                            "os.replace",
                            side_effect=OSError(
                                "Simulated storage failure"
                            )
                        ):

                            with database_transaction() as conn:

                                conn.execute("""
                                    DELETE FROM checkpoints
                                    WHERE id = ?
                                """, (automatic_id,))

                    except OSError:

                        print(
                            "[PASS] Storage failure detected."
                        )

                    else:

                        raise RuntimeError(
                            "Storage failure was not detected."
                        )

                    require(
                        get_checkpoint_rows() == automatic_rows,
                        "Checkpoint lost after failed write."
                    )

                    require(
                        test_path.read_bytes()
                        == before_failure,
                        "Vault changed after failed write."
                    )

                    print(
                        "[PASS] Checkpoint records preserved."
                    )

                    print(
                        "[PASS] Encrypted vault preserved."
                    )

                    # TEST 8

                    print("\n--- TEST 8: FINAL SECURITY CHECK ---")

                    require(
                        get_other_records() == original_other,
                        "Other database records changed."
                    )

                    lock_database()

                    verify_blocked(
                        lambda: get_checkpoint(manual_id)
                    )

                    require(
                        VAULT_PATH.read_bytes()
                        == original_bytes,
                        "Original vault changed."
                    )

                    require(
                        set(Path(folder).iterdir())
                        == {test_path},
                        "Unexpected temporary files remain."
                    )

                    print(
                        "[PASS] Other database records unchanged."
                    )

                    print(
                        "[PASS] Locked checkpoint access blocked."
                    )

                    print(
                        "[PASS] Original vault unchanged."
                    )

                    print(
                        "[PASS] No disk-backed SQLite connection."
                    )

            finally:

                if is_database_unlocked():

                    lock_database()

        print("\n" + "=" * 48)

        print(
            "ALL SECURE CHECKPOINT TESTS PASSED"
        )

        print("=" * 48)

        print("Temporary encrypted test vault removed.")
        print("Original checkpoints preserved.")

    finally:

        del password


if __name__ == "__main__":

    try:

        run_test()

    except Exception as error:

        print("\nCheckpoint integration error:", error)

        raise SystemExit(1)
