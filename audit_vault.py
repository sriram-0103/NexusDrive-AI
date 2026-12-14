
import sqlite3

from collections import Counter
from contextlib import closing
from getpass import getpass

from memory import DB_PATH
from vault_manager import VAULT_PATH
from vault_crypto import decrypt_data


def get_schema(connection):

    return connection.execute("""
        SELECT type, name, tbl_name, sql
        FROM sqlite_master
        ORDER BY type, name
    """).fetchall()


def get_tables(connection):

    return {
        row[0]
        for row in connection.execute("""
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
        """)
    }


def get_records(connection, table):

    safe_name = '"' + table.replace('"', '""') + '"'

    return Counter(
        connection.execute(
            f"SELECT * FROM {safe_name}"
        ).fetchall()
    )


def run_audit():

    print("=" * 50)
    print("NEXUSDRIVE - VAULT TRANSITION AUDIT")
    print("=" * 50)

    if not DB_PATH.exists():
        raise FileNotFoundError(
            "Original database not found."
        )

    if not VAULT_PATH.exists():
        raise FileNotFoundError(
            "Encrypted vault not found."
        )

    password = getpass(
        "\nEnter master password: "
    )

    try:

        data = decrypt_data(
            VAULT_PATH.read_bytes(),
            password
        )

    finally:

        del password

    source_uri = (
        DB_PATH.resolve().as_uri() + "?mode=ro"
    )

    matched = True

    with closing(
        sqlite3.connect(source_uri, uri=True)
    ) as original:

        original.execute("PRAGMA query_only = ON")
        original.execute("BEGIN")

        with closing(
            sqlite3.connect(":memory:")
        ) as vault:

            vault.deserialize(data)

            vault.execute("PRAGMA query_only = ON")
            vault.execute("PRAGMA temp_store = MEMORY")

            print("\n[PASS] Both databases opened.")

            for connection in (original, vault):

                integrity = connection.execute(
                    "PRAGMA quick_check"
                ).fetchall()

                if integrity != [("ok",)]:

                    raise RuntimeError(
                        "Database integrity check failed."
                    )

            print("[PASS] Database integrity verified.")

            if get_schema(original) == get_schema(vault):

                print("[PASS] Database schemas match.")

            else:

                print("[FAIL] Database schemas differ.")
                matched = False

            original_tables = get_tables(original)
            vault_tables = get_tables(vault)

            print("\n--- RECORD COMPARISON ---")

            for table in sorted(
                original_tables | vault_tables
            ):

                if (
                    table not in original_tables
                    or table not in vault_tables
                ):

                    print(f"[FAIL] Missing table: {table}")
                    matched = False
                    continue

                original_rows = get_records(
                    original, table
                )

                vault_rows = get_records(
                    vault, table
                )

                print(f"\nTable: {table}")
                print(
                    "Original records:",
                    sum(original_rows.values())
                )
                print(
                    "Encrypted records:",
                    sum(vault_rows.values())
                )

                if original_rows == vault_rows:

                    print("[PASS] Record contents match.")

                else:

                    print("[FAIL] Record contents differ.")
                    matched = False

    print("\n" + "=" * 50)

    if matched:

        print("ALL VAULT TRANSITION CHECKS PASSED")
        print("Database contents match.")

    else:

        print("VAULT TRANSITION AUDIT INCOMPLETE")
        print("Database differences require review.")

    print("=" * 50)
    print("No database records modified.")

    return 0 if matched else 1


if __name__ == "__main__":

    try:

        raise SystemExit(run_audit())

    except Exception as error:

        print("\nAudit error:", error)
        raise SystemExit(1)
