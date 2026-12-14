
import os
import sys
import sqlite3

from pathlib import Path
from getpass import getpass
from contextlib import closing

from memory import DB_PATH
from vault_crypto import encrypt_data, decrypt_data


VAULT_PATH = Path(__file__).parent / "nexus_memory.nxv"

EXPECTED_TABLES = (
    "memories",
    "checkpoints",
    "migrations",
    "recovery_runs"
)


def check_sqlite_support():

    if not hasattr(sqlite3.Connection, "serialize"):
        raise RuntimeError(
            "SQLite serialization unavailable."
        )

    if not hasattr(sqlite3.Connection, "deserialize"):
        raise RuntimeError(
            "SQLite deserialization unavailable."
        )


def get_database_summary(conn):

    integrity = conn.execute(
        "PRAGMA quick_check"
    ).fetchall()

    if integrity != [("ok",)]:
        raise RuntimeError(
            "Database integrity check failed."
        )

    tables = {
        row[0]
        for row in conn.execute("""
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
        """)
    }

    if "memories" not in tables:
        raise RuntimeError(
            "Memory table not found."
        )

    summary = {}

    for table in EXPECTED_TABLES:

        if table in tables:

            count = conn.execute(
                f"SELECT COUNT(*) FROM {table}"
            ).fetchone()[0]

            summary[table] = count

    return summary


def create_database_snapshot():

    if not DB_PATH.exists():

        raise FileNotFoundError(
            "Original database not found."
        )

    source_uri = (
        DB_PATH.resolve().as_uri() + "?mode=ro"
    )

    with closing(
        sqlite3.connect(source_uri, uri=True)
    ) as source:

        with closing(
            sqlite3.connect(":memory:")
        ) as snapshot:

            source.backup(snapshot)

            summary = get_database_summary(
                snapshot
            )

            data = snapshot.serialize()

    return data, summary


def inspect_database_bytes(data):

    with closing(
        sqlite3.connect(":memory:")
    ) as conn:

        conn.deserialize(data)

        return get_database_summary(conn)


def print_summary(summary):

    print("\n--- DATABASE SUMMARY ---")

    for table, count in summary.items():

        print(f"{table}: {count} records")

    print("------------------------")


def create_vault():

    if VAULT_PATH.exists():

        raise FileExistsError(
            "Vault already exists. Use unlock."
        )

    print("\n--- CREATE NEXUSDRIVE VAULT ---")

    password = getpass(
        "Create master password: "
    )

    if len(password) < 12:

        raise ValueError(
            "Use at least 12 characters."
        )

    confirmation = getpass(
        "Confirm master password: "
    )

    if password != confirmation:

        raise ValueError(
            "Passwords do not match."
        )

    print("\nReading existing database...")

    data, original_summary = (
        create_database_snapshot()
    )

    print("[PASS] Database snapshot created.")

    encrypted = encrypt_data(
        data,
        password
    )

    print("[PASS] Database encrypted.")

    # Verify encryption before saving

    recovered = decrypt_data(
        encrypted,
        password
    )

    if recovered != data:

        raise RuntimeError(
            "Encryption verification failed."
        )

    recovered_summary = (
        inspect_database_bytes(recovered)
    )

    if recovered_summary != original_summary:

        raise RuntimeError(
            "Database record count mismatch."
        )

    # Exclusive creation prevents overwriting
    # an existing encrypted vault.

    with VAULT_PATH.open("xb") as file:

        file.write(encrypted)
        file.flush()
        os.fsync(file.fileno())

    # Verify the actual saved file

    saved = VAULT_PATH.read_bytes()

    if decrypt_data(saved, password) != data:

        raise RuntimeError(
            "Saved vault verification failed."
        )

    print("[PASS] Encrypted vault saved.")
    print("[PASS] Database integrity verified.")

    print_summary(recovered_summary)

    print("\nVAULT CREATION SUCCESSFUL")

    print("Vault:", VAULT_PATH)

    print(
        "Original SQLite database preserved."
    )


def unlock_vault():

    if not VAULT_PATH.exists():

        raise FileNotFoundError(
            "Create the encrypted vault first."
        )

    print("\n--- NEXUSDRIVE AUTHENTICATION ---")

    password = getpass(
        "Enter master password: "
    )

    encrypted = VAULT_PATH.read_bytes()

    data = decrypt_data(
        encrypted,
        password
    )

    summary = inspect_database_bytes(data)

    print("\n[PASS] Authentication successful.")

    print(
        "[PASS] Database recovered in RAM."
    )

    print_summary(summary)

    print("\nVault verification completed.")

    print(
        "No plaintext database file created "
        "by the unlock operation."
    )


if __name__ == "__main__":

    try:

        check_sqlite_support()

        if len(sys.argv) != 2:

            print("Usage:")
            print("python vault_manager.py create")
            print("python vault_manager.py unlock")

            raise SystemExit(1)

        command = sys.argv[1].lower()

        if command == "create":

            create_vault()

        elif command == "unlock":

            unlock_vault()

        else:

            raise ValueError("Invalid command.")

    except Exception as error:

        print("\nVault error:", error)

        raise SystemExit(1)
