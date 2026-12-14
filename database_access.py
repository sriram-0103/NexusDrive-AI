
from contextlib import contextmanager


# One authenticated vault session per process

_session = None


def is_database_unlocked():

    return (
        _session is not None
        and _session.is_unlocked()
    )


def unlock_database(password, vault_path=None):

    global _session

    if is_database_unlocked():

        raise RuntimeError(
            "Database is already unlocked."
        )

    # Delayed imports prevent circular dependencies

    from vault_writer import WritableVault
    from vault_manager import VAULT_PATH

    session = WritableVault(
        VAULT_PATH if vault_path is None
        else vault_path
    )

    session.unlock(password)

    _session = session

    print("[DATABASE] Secure access initialized.")


def lock_database():

    global _session

    if _session is not None:

        _session.lock()
        _session = None

    print("[DATABASE] Secure access disabled.")


@contextmanager
def database_connection():

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    connection = _session._require_unlocked()

    # No plaintext database fallback

    yield connection


@contextmanager
def database_transaction():

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    with _session.write_transaction() as connection:

        yield connection




def read_rows(query, parameters=()):

    with database_connection() as connection:

        cursor = connection.execute(
            query,
            parameters
        )

        try:

            return cursor.fetchall()

        finally:

            cursor.close()


def get_record_counts():

    counts = {}

    tables = (
        "memories",
        "checkpoints",
        "migrations",
        "recovery_runs"
    )

    for table in tables:

        rows = read_rows(
            f"SELECT COUNT(*) FROM {table}"
        )

        counts[table] = rows[0][0]

    return counts


def get_secure_memories():

    rows = read_rows("""
        SELECT memory_key, memory_value
        FROM memories
        ORDER BY memory_key
    """)

    return dict(rows)


def save_secure_memory(key, value):

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    _session.save_memory(key, value)


def get_secure_checkpoint_ids():

    rows = read_rows("""
        SELECT id
        FROM checkpoints
        ORDER BY id
    """)

    return [row[0] for row in rows]


def get_secure_migration_count():

    rows = read_rows("""
        SELECT COUNT(*)
        FROM migrations
    """)

    return rows[0][0]


def get_secure_recovery_count():

    rows = read_rows("""
        SELECT COUNT(*)
        FROM recovery_runs
    """)

    return rows[0][0]


def verify_locked_access():

    try:

        get_secure_memories()

    except PermissionError:

        print("[PASS] Locked database access blocked.")

    else:

        raise RuntimeError(
            "Security failure: database accessible."
        )
def verify_database_password(password):

    if not is_database_unlocked():

        raise PermissionError(
            "Database locked. Authentication required."
        )

    return _session.verify_password(password)