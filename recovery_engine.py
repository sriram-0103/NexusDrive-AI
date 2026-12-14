
import json

from copy import deepcopy

from database_access import (
    database_transaction,
    is_database_unlocked
)

from checkpoint_engine import get_checkpoint

from verification_engine import (
    verify_checkpoint,
    collect_facts,
    normalize,
    SCALAR_FIELDS
)


MAX_RECOVERY_ATTEMPTS = 2


def fact_keys(items):

    return {
        (item["field"], normalize(item["value"]))
        for item in items
    }


def save_recovery_result(result):

    # Require an authenticated database session

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    # Save recovery results through encrypted storage

    with database_transaction() as conn:

        cursor = conn.execute("""
            INSERT INTO recovery_runs (
                checkpoint_id,
                payload
            )
            VALUES (?, ?)
        """, (
            result["checkpoint_id"],
            json.dumps(
                result,
                ensure_ascii=False
            )
        ))

        run_id = cursor.lastrowid

    # Return only after encrypted persistence succeeds

    return run_id


def recover_checkpoint(checkpoint_id):

    # Block recovery while the vault is locked

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    checkpoint = get_checkpoint(checkpoint_id)

    if checkpoint is None:

        print("Checkpoint not found.")
        return

    print("\n========================================")
    print("NEXUSDRIVE ADAPTIVE RECOVERY ENGINE")
    print("========================================")

    # Stage 1: Initial context verification

    initial = verify_checkpoint(
        checkpoint_id,
        mode="partial"
    )

    if initial is None:

        print("Initial verification failed.")
        return

    trusted_facts = collect_facts(checkpoint)

    recovered_context = deepcopy(
        initial["context"]
    )

    current = initial
    reports = [initial]
    attempts = 0

    initial_missing = fact_keys(
        initial["missing"]
    )

    # Stage 2: Adaptive recovery loop

    while (
        current["missing"] or current["unexpected"]
    ) and attempts < MAX_RECOVERY_ATTEMPTS:

        attempts += 1

        print(
            f"\n--- RECOVERY ATTEMPT "
            f"{attempts} ---"
        )

        focus_fields = set()

        # Retrieve missing facts from trusted storage

        for item in current["missing"]:

            field = item["field"]

            key = (
                field,
                normalize(item["value"])
            )

            if key not in trusted_facts:

                continue

            value = trusted_facts[key]

            focus_fields.add(field)

            if field in SCALAR_FIELDS:

                recovered_context[field] = value

            else:

                values = recovered_context.setdefault(
                    field, []
                )

                existing = {
                    normalize(v) for v in values
                }

                if normalize(value) not in existing:

                    values.append(value)

            print(
                f"[RECOVERY] {field}: {value}"
            )

        # Identify fields with unexpected information

        for item in current["unexpected"]:

            focus_fields.add(item["field"])

            print(
                "[REVIEW] Unsupported model output:",
                item["field"],
                item["value"]
            )

        # Stage 3: Reverify corrected context

        print(
            "\n[NexusDrive] Reverification started..."
        )

        updated = verify_checkpoint(
            checkpoint_id,
            mode="recovery",
            context_override=recovered_context,
            focus_fields=sorted(focus_fields)
        )

        if updated is None:

            print("Recovery verification failed.")

            print(
                "No final recovery score calculated."
            )

            return

        current = updated

        reports.append(updated)

    # Stage 4: Calculate recovery performance

    final_correct = fact_keys(
        current["correct"]
    )

    recovered_count = len(
        initial_missing & final_correct
    )

    recovery_rate = (
        recovered_count / len(initial_missing) * 100
        if initial_missing
        else None
    )

    improvement = (
        current["accuracy"] - initial["accuracy"]
    )

    passed = (
        not current["missing"]
        and not current["unexpected"]
    )

    # Stage 5: Display the recovery report

    print("\n========================================")
    print("ADAPTIVE RECOVERY FINAL REPORT")
    print("========================================")

    print("Checkpoint ID:", checkpoint_id)
    print("Recovery attempts:", attempts)

    print(
        f"Initial retention: "
        f"{initial['accuracy']:.2f}%"
    )

    print(
        f"Final retention: "
        f"{current['accuracy']:.2f}%"
    )

    print(
        f"Improvement: {improvement:.2f} "
        "percentage points"
    )

    print(
        "Initially missing:",
        len(initial_missing)
    )

    print(
        "Recovered facts:",
        recovered_count
    )

    print(
        "Remaining missing:",
        len(current["missing"])
    )

    print(
        "Unexpected facts:",
        len(current["unexpected"])
    )

    if recovery_rate is None:

        print("Recovery effectiveness: N/A")

    else:

        print(
            f"Recovery effectiveness: "
            f"{recovery_rate:.2f}%"
        )

    status = (
        "SUCCESSFUL"
        if passed
        else "INCOMPLETE"
    )

    print("Recovery status:", status)

    result = {
        "checkpoint_id": checkpoint_id,
        "target_model": "local:qwen2.5:1.5b",
        "experiment": "controlled_context_loss",
        "initial_accuracy": initial["accuracy"],
        "final_accuracy": current["accuracy"],
        "improvement": improvement,
        "initially_missing": len(initial_missing),
        "recovered_count": recovered_count,
        "recovery_effectiveness": recovery_rate,
        "attempts": attempts,
        "status": status,
        "verification_reports": reports
    }

    # Stage 6: Encrypted persistence

    run_id = save_recovery_result(result)

    print("Recovery experiment saved securely.")
    print("Recovery run ID:", run_id)

    print(
        "Original checkpoint remains unchanged.\n"
    )

    return result
