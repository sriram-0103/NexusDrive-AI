
import json

from database_access import (
    database_connection,
    database_transaction,
    read_rows
)


def initialize_checkpoints():

    read_rows("""
        SELECT id, project_name, payload, created_at
        FROM checkpoints
        LIMIT 0
    """)


def split_items(text):

    return [
        item.strip()
        for item in text.split(";")
        if item.strip()
    ]


def create_checkpoint():

    print("\n--- CREATE TASK CHECKPOINT ---")
    print("Separate multiple items using semicolons.\n")

    project = input("Project name: ").strip()

    if not project:
        print("Project name is required.")
        return

    objective = input("Project objective: ").strip()

    if not objective:
        print("Project objective is required.")
        return

    decisions = split_items(
        input("Established decisions: ")
    )

    completed = split_items(
        input("Completed tasks: ")
    )

    pending = split_items(
        input("Pending tasks: ")
    )

    constraints = split_items(
        input("Project constraints: ")
    )

    source_model = input(
        "Source model used (if known): "
    ).strip()

    checkpoint = {
        "project_name": project,
        "objective": objective,
        "decisions": decisions,
        "completed_tasks": completed,
        "pending_tasks": pending,
        "constraints": constraints,
        "source_model": source_model or "not_recorded"
    }

    print("\n--- CHECKPOINT PREVIEW ---")

    print(json.dumps(
        checkpoint,
        indent=4,
        ensure_ascii=False
    ))

    permission = input(
        "\nSave this checkpoint? (y/n): "
    ).strip().lower()

    if permission != "y":
        print("Checkpoint cancelled.")
        return

    # Save through the encrypted transaction engine

    with database_transaction() as conn:

        cursor = conn.execute("""
            INSERT INTO checkpoints (
                project_name,
                payload
            )
            VALUES (?, ?)
        """, (
            project,
            json.dumps(
                checkpoint,
                ensure_ascii=False
            )
        ))

        checkpoint_id = cursor.lastrowid

    # Confirm only after encrypted saving succeeds

    print("\nCheckpoint saved successfully.")
    print("Checkpoint ID:", checkpoint_id)
    print()


def list_checkpoints():

    # Read from the authenticated database in RAM

    with database_connection() as conn:

        rows = conn.execute("""
            SELECT id, project_name, created_at
            FROM checkpoints
            ORDER BY id DESC
        """).fetchall()

    print("\n--- SAVED CHECKPOINTS ---")

    if not rows:
        print("No checkpoints saved.")

    for checkpoint_id, project, created_at in rows:

        print(
            f"ID: {checkpoint_id} | "
            f"Project: {project} | "
            f"Created: {created_at}"
        )

    print("-------------------------\n")


def get_checkpoint(checkpoint_id):

    # Retrieve from the encrypted vault session

    with database_connection() as conn:

        row = conn.execute("""
            SELECT payload, created_at
            FROM checkpoints
            WHERE id = ?
        """, (checkpoint_id,)).fetchone()

    if row is None:
        return None

    checkpoint = json.loads(row[0])

    checkpoint["id"] = checkpoint_id
    checkpoint["created_at"] = row[1]

    return checkpoint


def show_checkpoint(checkpoint_id):

    checkpoint = get_checkpoint(checkpoint_id)

    if checkpoint is None:
        print("Checkpoint not found.")
        return

    print("\n--- TASK CHECKPOINT ---")

    print(json.dumps(
        checkpoint,
        indent=4,
        ensure_ascii=False
    ))

    print("-----------------------\n")
