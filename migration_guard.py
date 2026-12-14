
from copy import deepcopy

from database_access import is_database_unlocked

from verification_engine import (
    verify_checkpoint,
    collect_facts,
    normalize,
    SCALAR_FIELDS
)


MAX_ATTEMPTS = 2


def prepare_verified_context(
    checkpoint_id,
    approved_context,
    simulate_loss=False
):

    # Require an authenticated vault session

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    # Only user-approved information is trusted

    reference = deepcopy(approved_context)

    context = deepcopy(reference)

    trusted_facts = collect_facts(reference)

    if not trusted_facts:

        print("No approved facts available.")
        return None

    print("\n--- MIGRATION VERIFICATION GUARD ---")

    print("Approved facts:", len(trusted_facts))

    # Optional controlled context-loss experiment

    if simulate_loss:

        for field in ["decisions", "completed_tasks"]:

            if context.get(field):

                removed = context[field].pop()

                print(
                    f"[SIMULATED LOSS] "
                    f"{field}: {removed}"
                )

    focus_fields = []

    for attempt in range(MAX_ATTEMPTS + 1):

        print(
            f"\nVerification round: {attempt + 1}"
        )

        # Pass independent copies to prevent
        # modification of trusted reference data

        report = verify_checkpoint(
            checkpoint_id,
            mode="recovery",
            context_override=deepcopy(context),
            focus_fields=focus_fields,
            reference_override=deepcopy(reference)
        )

        if report is None:

            print("Verification failed.")
            return None

        # Detect facts in the actual supplied context

        supplied_facts = collect_facts(context)

        # Block unauthorized facts in context

        unauthorized_keys = (
            set(supplied_facts)
            - set(trusted_facts)
        )

        if unauthorized_keys:

            print(
                "\n[SECURITY] Unauthorized context detected."
            )

            print("Task continuation blocked.")

            return None

        # Detect facts missing from supplied context

        missing_keys = (
            set(trusted_facts)
            - set(supplied_facts)
        )

        # Detect facts the model failed to reconstruct

        for item in report["missing"]:

            missing_keys.add((
                item["field"],
                normalize(item["value"])
            ))

        unexpected = report["unexpected"]

        # Allow continuation only after verification

        if not missing_keys and not unexpected:

            # Final exact comparison against
            # the original approved information

            if context != reference:

                print(
                    "\n[SECURITY] Context differs "
                    "from approved information."
                )

                print("Task continuation blocked.")

                return None

            print("\n[MIGRATION GUARD] PASSED")

            print(
                "Verified context retention:",
                f"{report['accuracy']:.2f}%"
            )

            print("Recovery attempts:", attempt)

            print("Task continuation authorized.")

            return deepcopy(context)

        # Stop after maximum recovery attempts

        if attempt == MAX_ATTEMPTS:

            break

        focus = set()

        print(
            "\n--- ADAPTIVE MIGRATION RECOVERY ---"
        )

        # Recover only previously approved facts

        for field, key in sorted(missing_keys):

            fact_key = (field, key)

            if fact_key not in trusted_facts:

                continue

            value = trusted_facts[fact_key]

            focus.add(field)

            if field in SCALAR_FIELDS:

                context[field] = value

            else:

                values = context.setdefault(
                    field, []
                )

                existing = {
                    normalize(v)
                    for v in values
                }

                if normalize(value) not in existing:

                    values.append(value)

            print(
                f"[RECOVERY] {field}: {value}"
            )

        # Restore original approved list ordering

        for field in focus:

            if (
                field not in SCALAR_FIELDS
                and isinstance(reference.get(field), list)
            ):

                available = {
                    normalize(value)
                    for value in context.get(field, [])
                }

                context[field] = [
                    value
                    for value in reference[field]
                    if normalize(value) in available
                ]

        # Review unexpected model outputs

        for item in unexpected:

            focus.add(item["field"])

            print(
                "[UNSUPPORTED OUTPUT]",
                item["value"]
            )

        focus_fields = sorted(focus)

    print("\n[MIGRATION GUARD] FAILED")

    print("Task continuation blocked.")

    print("Manual context review required.")

    return None
