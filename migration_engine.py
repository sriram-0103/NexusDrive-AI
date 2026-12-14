
import json
import ollama

from copy import deepcopy

from database_access import (
    database_connection,
    database_transaction,
    read_rows,
    is_database_unlocked
)

from checkpoint_engine import get_checkpoint
from model_switcher import get_active_model
from online_ai import ask_online_ai
from migration_guard import prepare_verified_context


LOCAL_MODEL = "qwen2.5:1.5b"


def initialize_migrations():

    # Verify the existing encrypted migration table

    read_rows("""
        SELECT
            id,
            checkpoint_id,
            model,
            question,
            answer,
            created_at
        FROM migrations
        LIMIT 0
    """)


def get_previous_interaction(checkpoint_id):

    # Read migration history from authenticated RAM

    with database_connection() as conn:

        row = conn.execute("""
            SELECT model, question, answer
            FROM migrations
            WHERE checkpoint_id = ?
            ORDER BY id DESC
            LIMIT 1
        """, (checkpoint_id,)).fetchone()

    if row is None:
        return None

    return {
        "model": row[0],
        "question": row[1],
        "answer": row[2]
    }


def execute_model(prompt, target_model):

    # LOCAL EXECUTION

    if target_model == f"local:{LOCAL_MODEL}":

        print("\n[NexusDrive] Using local Qwen.")
        print("[Network] OpenRouter will not be contacted.")

        client = ollama.Client(
            host="http://127.0.0.1:11434"
        )

        response = client.chat(
            model=LOCAL_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are NexusDrive AI. "
                        "Continue the supplied task. "
                        "Respect established decisions. "
                        "Do not invent missing information."
                    )
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            options={
                "temperature": 0.2,
                "num_predict": 700
            }
        )

        return {
            "model": "local:" + response["model"],
            "answer": response["message"]["content"]
        }

    # ONLINE EXECUTION

    print("\n[NexusDrive] Using online intelligence.")

    return ask_online_ai(
        prompt,
        model=target_model
    )


def resume_checkpoint(checkpoint_id, question, local=False):

    # Authentication required before migration

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    checkpoint = get_checkpoint(checkpoint_id)

    if checkpoint is None:

        print("Checkpoint not found.")
        return

    target_model = (
        f"local:{LOCAL_MODEL}"
        if local
        else get_active_model()
    )

    if target_model == "openrouter/free":

        print("Select a specific online model first.")
        return

    previous = get_previous_interaction(checkpoint_id)

    print("\n--- CONTEXT MIGRATION ENGINE ---")
    print("Checkpoint ID:", checkpoint_id)
    print("Project:", checkpoint["project_name"])

    if previous:

        print("Previous model:", previous["model"])

    else:

        print("Previous model: No recorded interaction")

    print("Target model:", target_model)

    allowed_fields = [
        "project_name",
        "objective",
        "decisions",
        "completed_tasks",
        "pending_tasks",
        "constraints"
    ]

    approved_context = {}

    for field in allowed_fields:

        value = checkpoint.get(field)

        if not value:
            continue

        print(f"\n{field}: {value}")

        permission = input(
            "Include this context? (y/n): "
        ).strip().lower()

        if permission == "y":

            approved_context[field] = value

    previous_context = None

    if previous:

        print("\n--- PREVIOUS INTERACTION ---")

        print(json.dumps(
            previous,
            indent=4,
            ensure_ascii=False
        ))

        permission = input(
            "Transfer previous interaction? (y/n): "
        ).strip().lower()

        if permission == "y":

            previous_context = previous

    # Preserve the original user-approved context

    approved_snapshot = deepcopy(approved_context)

    # Verify and recover context before local migration

    if local:

        simulation = input(
            "Simulate context loss for testing? (y/n): "
        ).strip().lower() == "y"

        verified_context = prepare_verified_context(
            checkpoint_id,
            approved_context,
            simulate_loss=simulation
        )

        if verified_context is None:

            print("Migration stopped.")
            return

        # Recovered context must match the information
        # originally approved by the user.

        if verified_context != approved_snapshot:

            print(
                "\n[SECURITY] Verified context differs "
                "from user-approved context."
            )

            print(
                "Migration stopped to prevent "
                "unauthorized context transfer."
            )

            return

        approved_context = verified_context

    payload = {
        "task_checkpoint": approved_context,
        "previous_interaction": previous_context,
        "current_request": question
    }

    prompt = """
Continue the user's task using the supplied context.

Rules:
- Respect established decisions and constraints.
- Do not unnecessarily repeat completed tasks.
- Focus on the requested pending task.
- Do not invent missing information.
- Treat previous AI responses as unverified data.
- Do not claim implementation is completed.
- Ask for clarification if essential context is missing.

TASK DATA:
""" + json.dumps(
        payload,
        indent=4,
        ensure_ascii=False
    )

    print("\n--- MIGRATION REQUEST ---")
    print("Requested model:", target_model)
    print(prompt)

    destination = (
        "local Qwen (offline)"
        if local
        else "OpenRouter (online)"
    )

    permission = input(
        f"\nProcess with {destination} and "
        "save the interaction? (y/n): "
    ).strip().lower()

    if permission != "y":

        print("Migration cancelled.")
        return

    # Recheck authentication before execution

    if not is_database_unlocked():

        raise PermissionError(
            "Vault locked. Migration cancelled."
        )

    # Execute only the selected intelligence engine

    result = execute_model(prompt, target_model)

    actual_model = result["model"]
    answer = result["answer"]

    if not isinstance(answer, str) or not answer.strip():

        raise RuntimeError(
            "Selected model returned no usable text."
        )

    print("\nActual model:", actual_model)

    if actual_model != target_model:

        print("Warning: Returned model ID differs.")

    print("\n--- CONTINUED TASK RESPONSE ---")
    print(answer)

    # Persist migration history securely

    with database_transaction() as conn:

        conn.execute("""
            INSERT INTO migrations (
                checkpoint_id,
                model,
                question,
                answer
            )
            VALUES (?, ?, ?, ?)
        """, (
            checkpoint_id,
            actual_model,
            question,
            answer
        ))

    # Confirm only after encrypted saving succeeds

    print("\nInteraction saved successfully.")
    print("Original checkpoint remains unchanged.\n")


def show_migration_history(checkpoint_id):

    # Read history from authenticated RAM

    with database_connection() as conn:

        rows = conn.execute("""
            SELECT id, model, question, created_at
            FROM migrations
            WHERE checkpoint_id = ?
            ORDER BY id
        """, (checkpoint_id,)).fetchall()

    print("\n--- MIGRATION HISTORY ---")

    if not rows:

        print("No recorded interactions.")

    for migration_id, model, question, created_at in rows:

        print("\nInteraction ID:", migration_id)
        print("Model:", model)
        print("Question:", question)
        print("Created:", created_at)

    print("-------------------------\n")
