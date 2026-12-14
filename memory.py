from database_access import (
    is_database_unlocked,
    get_secure_memories,
    save_secure_memory
)
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "nexus_memory.db"


def initialize_memory():

    if not is_database_unlocked():

        raise PermissionError(
            "Unlock NexusDrive before initializing memory."
        )

    get_secure_memories()


def save_memory(key, value):

    save_secure_memory(key, value)


def get_memories():

    return get_secure_memories()


def get_memory_context():
    memories = get_memories()

    if not memories:
        return "No saved user memories yet."

    return "\n".join(
        f"{key}: {value}"
        for key, value in memories.items()
    )
