
import json
import sqlite3
import tempfile
import ollama

from pathlib import Path
from copy import deepcopy
from getpass import getpass
from unittest.mock import patch

from database_access import (
    unlock_database,
    lock_database,
    is_database_unlocked,
    read_rows
)

from checkpoint_engine import get_checkpoint

from migration_engine import (
    initialize_migrations,
    resume_checkpoint,
    get_previous_interaction
)

from recovery_engine import recover_checkpoint

from verification_engine import (
    verify_checkpoint,
    validate_context,
    collect_facts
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


def get_migrations():

    return read_rows("""
        SELECT *
        FROM migrations
        ORDER BY id
    """)


def get_recovery_runs():

    return read_rows("""
        SELECT id, checkpoint_id, payload
        FROM recovery_runs
        ORDER BY id
    """)


def run_test():

    print("=" * 50)
    print("NEXUSDRIVE - SECURE MIGRATION TEST")
    print("=" * 50)

    password = getpass(
        "\nEnter master password: "
    )

    original_bytes = VAULT_PATH.read_bytes()

    original_connect = sqlite3.connect

    original_chat = ollama.Client.chat

    verification_requests = []
    continuation_requests = []

    # Block disk-backed SQLite connections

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
            prefix="nexus_migration_test_"
        ) as folder:

            test_path = (
                Path(folder) / "migration_test.nxv"
            )

            test_path.write_bytes(original_bytes)

            try:

                with patch(
                    "sqlite3.connect",
                    side_effect=memory_only_connect
                ), patch(
                    "migration_engine.ask_online_ai",
                    side_effect=RuntimeError(
                        "Unexpected online AI request."
                    )
                ):

                    # TEST 1

                    print("\n--- TEST 1: LOCKED ACCESS ---")

                    verify_blocked(
                        lambda: resume_checkpoint(
                            2,
                            "Security test",
                            local=True
                        )
                    )

                    verify_blocked(
                        lambda: recover_checkpoint(2)
                    )

                    verify_blocked(
                        lambda: get_previous_interaction(2)
                    )

                    print(
                        "[PASS] Unauthorized migration blocked."
                    )

                    print(
                        "[PASS] Unauthorized recovery blocked."
                    )

                    # TEST 2

                    print("\n--- TEST 2: AUTHENTICATION ---")

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    initialize_migrations()

                    checkpoint = get_checkpoint(2)

                    require(
                        checkpoint is not None,
                        "Checkpoint 2 not found."
                    )

                    original_checkpoint = deepcopy(
                        checkpoint
                    )

                    original_migrations = get_migrations()

                    original_recoveries = (
                        get_recovery_runs()
                    )

                    original_other = {
                        table: read_rows(
                            f"SELECT * FROM {table} "
                            "ORDER BY rowid"
                        )
                        for table in (
                            "memories",
                            "checkpoints"
                        )
                    }

                    print(
                        "[PASS] Existing checkpoint retrieved."
                    )

                    print(
                        "Initial migration records:",
                        len(original_migrations)
                    )

                    print(
                        "Initial recovery records:",
                        len(original_recoveries)
                    )

                    # TEST 3

                    print(
                        "\n--- TEST 3: ADAPTIVE RECOVERY ---"
                    )

                    recovery = recover_checkpoint(2)

                    require(
                        recovery is not None,
                        "Recovery experiment failed."
                    )

                    require(
                        recovery["status"] == "SUCCESSFUL",
                        "Context recovery incomplete."
                    )

                    require(
                        recovery["final_accuracy"] == 100.0,
                        "Final retention below 100%."
                    )

                    updated_recoveries = (
                        get_recovery_runs()
                    )

                    require(
                        len(updated_recoveries)
                        == len(original_recoveries) + 1,
                        "Recovery result was not saved."
                    )

                    require(
                        updated_recoveries[:-1]
                        == original_recoveries,
                        "Previous recovery records changed."
                    )

                    require(
                        json.loads(
                            updated_recoveries[-1][2]
                        ) == recovery,
                        "Recovery payload mismatch."
                    )

                    print(
                        "[PASS] Adaptive recovery completed."
                    )

                    print(
                        "[PASS] Recovery result saved securely."
                    )

                    # TEST 4

                    print(
                        "\n--- TEST 4: CONTEXT AUTHORIZATION ---"
                    )

                    approved = {
                        field: deepcopy(checkpoint[field])
                        for field in (
                            "project_name",
                            "objective",
                            "decisions",
                            "completed_tasks",
                            "pending_tasks"
                        )
                        if checkpoint.get(field)
                    }

                    withheld = checkpoint.get(
                        "constraints", []
                    )

                    require(
                        bool(withheld),
                        "No constraints available for test."
                    )

                    unauthorized = deepcopy(approved)

                    unauthorized["constraints"] = (
                        deepcopy(withheld)
                    )

                    # Confirm that unauthorized information
                    # is blocked before any model request.

                    with patch.object(
                        ollama.Client,
                        "chat",
                        side_effect=RuntimeError(
                            "Unexpected model request."
                        )
                    ) as blocked_chat:

                        report = verify_checkpoint(
                            2,
                            mode="recovery",
                            context_override=unauthorized,
                            reference_override=approved
                        )

                        require(
                            report is None,
                            "Unauthorized context accepted."
                        )

                        require(
                            blocked_chat.call_count == 0,
                            "Unauthorized data reached model."
                        )

                    print(
                        "[PASS] Unapproved context blocked "
                        "before inference."
                    )

                    # TEST 5

                    print(
                        "\n--- TEST 5: SECURE LOCAL MIGRATION ---"
                    )

                    question = (
                        "Explain the first unfinished "
                        "implementation step in 80 words."
                    )

                    # Approve five fields, deny constraints.

                    decisions = iter([
                        "y", "y", "y", "y", "y", "n"
                    ])

                    def approval_input(prompt):

                        if "Include this context?" in prompt:

                            return next(decisions)

                        if "Transfer previous interaction?" in prompt:

                            return "n"

                        if "Simulate context loss" in prompt:

                            return "y"

                        if "Process with" in prompt:

                            return "y"

                        raise RuntimeError(
                            "Unexpected approval prompt: "
                            + prompt
                        )

                    # Inspect actual model requests while
                    # still running real local Qwen inference.

                    def audited_chat(client, *args, **kwargs):

                        messages = kwargs["messages"]

                        require(
                            kwargs.get("model")
                            == "qwen2.5:1.5b",
                            "Unexpected model selected."
                        )

                        user_message = next(
                            item["content"]
                            for item in messages
                            if item["role"] == "user"
                        )

                        serialized_messages = json.dumps(
                            messages,
                            ensure_ascii=False
                        ).casefold()

                        for value in withheld:

                            require(
                                value.casefold()
                                not in serialized_messages,
                                "Withheld information reached model."
                            )

                        if "TASK DATA:" in user_message:

                            payload = json.loads(
                                user_message.split(
                                    "TASK DATA:", 1
                                )[1]
                            )

                            require(
                                payload["task_checkpoint"]
                                == approved,
                                "Migrated context differs "
                                "from approved context."
                            )

                            require(
                                payload["previous_interaction"]
                                is None,
                                "Unapproved history transferred."
                            )

                            require(
                                payload["current_request"]
                                == question,
                                "Unexpected task request."
                            )

                            continuation_requests.append(
                                deepcopy(payload)
                            )

                        else:

                            context = json.loads(
                                user_message
                            )

                            validate_context(
                                context,
                                approved
                            )

                            verification_requests.append(
                                deepcopy(context)
                            )

                        return original_chat(
                            client, *args, **kwargs
                        )

                    with patch(
                        "builtins.input",
                        side_effect=approval_input
                    ), patch.object(
                        ollama.Client,
                        "chat",
                        new=audited_chat
                    ):

                        resume_checkpoint(
                            2,
                            question,
                            local=True
                        )

                    require(
                        len(verification_requests) >= 2,
                        "Context recovery was not observed."
                    )

                    require(
                        len(collect_facts(
                            verification_requests[0]
                        )) < len(collect_facts(approved)),
                        "Context loss was not simulated."
                    )

                    require(
                        verification_requests[-1]
                        == approved,
                        "Approved context was not restored."
                    )

                    require(
                        len(continuation_requests) == 1,
                        "Task continuation did not complete."
                    )

                    updated_migrations = get_migrations()

                    require(
                        len(updated_migrations)
                        == len(original_migrations) + 1,
                        "Migration record was not saved."
                    )

                    require(
                        updated_migrations[:-1]
                        == original_migrations,
                        "Previous migration records changed."
                    )

                    interaction = (
                        get_previous_interaction(2)
                    )

                    require(
                        interaction["model"]
                        == "local:qwen2.5:1.5b",
                        "Unexpected execution model."
                    )

                    require(
                        interaction["question"] == question,
                        "Saved question mismatch."
                    )

                    require(
                        bool(interaction["answer"].strip()),
                        "Empty task continuation."
                    )

                    print(
                        "[PASS] Approved context restored."
                    )

                    print(
                        "[PASS] Withheld context not transferred."
                    )

                    print(
                        "[PASS] Previous interaction not transferred."
                    )

                    print(
                        "[PASS] Local task continuation completed."
                    )

                    print(
                        "[PASS] Migration saved securely."
                    )

                    # TEST 6

                    print(
                        "\n--- TEST 6: ENCRYPTED PERSISTENCE ---"
                    )

                    lock_database()

                    unlock_database(
                        password,
                        vault_path=test_path
                    )

                    require(
                        get_migrations() == updated_migrations,
                        "Migration records changed after reopening."
                    )

                    require(
                        get_recovery_runs()
                        == updated_recoveries,
                        "Recovery records changed after reopening."
                    )

                    require(
                        get_checkpoint(2)
                        == original_checkpoint,
                        "Original checkpoint changed."
                    )

                    for table, rows in original_other.items():

                        require(
                            read_rows(
                                f"SELECT * FROM {table} "
                                "ORDER BY rowid"
                            ) == rows,
                            f"Original {table} changed."
                        )

                    print(
                        "[PASS] Migration history retained."
                    )

                    print(
                        "[PASS] Recovery history retained."
                    )

                    print(
                        "[PASS] Original memories and checkpoints preserved."
                    )

                    # TEST 7

                    print(
                        "\n--- TEST 7: FINAL SECURITY CHECK ---"
                    )

                    lock_database()

                    verify_blocked(
                        lambda: get_previous_interaction(2)
                    )

                    require(
                        VAULT_PATH.read_bytes()
                        == original_bytes,
                        "Original encrypted vault changed."
                    )

                    require(
                        set(Path(folder).iterdir())
                        == {test_path},
                        "Unexpected temporary files remain."
                    )

                    print(
                        "[PASS] Post-lock access blocked."
                    )

                    print(
                        "[PASS] No online AI execution."
                    )

                    print(
                        "[PASS] No disk-backed SQLite connection."
                    )

                    print(
                        "[PASS] Original vault unchanged."
                    )

                    print("\n--- EXPERIMENT SUMMARY ---")

                    print(
                        "Initial retention:",
                        recovery["initial_accuracy"]
                    )

                    print(
                        "Final retention:",
                        recovery["final_accuracy"]
                    )

                    print(
                        "Recovery effectiveness:",
                        recovery["recovery_effectiveness"]
                    )

                    print(
                        "Verification requests audited:",
                        len(verification_requests)
                    )

                    print(
                        "Migration records:",
                        len(original_migrations),
                        "->",
                        len(updated_migrations)
                    )

                    print(
                        "Recovery records:",
                        len(original_recoveries),
                        "->",
                        len(updated_recoveries)
                    )

            finally:

                if is_database_unlocked():
                    lock_database()

        print("\n" + "=" * 50)

        print(
            "ALL SECURE MIGRATION TESTS PASSED"
        )

        print("=" * 50)

        print("Temporary encrypted vault removed.")
        print("Original research data preserved.")

    finally:

        del password


if __name__ == "__main__":

    try:

        run_test()

    except Exception as error:

        print("\nMigration integration error:", error)

        raise SystemExit(1)
