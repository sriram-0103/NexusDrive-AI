
import tempfile
import uuid

from pathlib import Path
from getpass import getpass

from vault_manager import VAULT_PATH

from database_access import (
    unlock_database,
    lock_database,
    is_database_unlocked,
    verify_database_password,
    get_secure_memories,
    save_secure_memory
)


def check(condition, message):

    if not condition:
        raise RuntimeError("FAILED: " + message)

    print("[PASS]", message)


def run_tests():

    print("=" * 60)
    print("NEXUSDRIVE AI - PASSWORD REVERIFICATION TEST")
    print("=" * 60)

    original_bytes = VAULT_PATH.read_bytes()

    password = getpass("\nEnter master password: ")

    try:

        with tempfile.TemporaryDirectory(
            prefix="nexus_recovery_test_"
        ) as folder:

            test_path = Path(folder) / "recovery_test.nxv"

            test_path.write_bytes(original_bytes)

            # TEST 1: Locked access protection

            try:

                verify_database_password(password)

            except PermissionError:

                print("[PASS] Locked verification blocked.")

            else:

                raise RuntimeError(
                    "Locked verification was accepted."
                )

            try:

                # TEST 2: Authenticate temporary vault

                unlock_database(
                    password,
                    vault_path=test_path
                )

                original_memories = get_secure_memories()

                encrypted_before = test_path.read_bytes()

                check(
                    is_database_unlocked(),
                    "Temporary vault unlocked"
                )

                print(
                    "Initial memory count:",
                    len(original_memories)
                )

                # TEST 3: Correct password

                check(
                    verify_database_password(password) is True,
                    "Correct password accepted"
                )

                # TEST 4: Incorrect password

                check(
                    verify_database_password(
                        password + "-incorrect"
                    ) is False,
                    "Incorrect password rejected"
                )

                # TEST 5: Empty password

                check(
                    verify_database_password("") is False,
                    "Empty password rejected"
                )

                # TEST 6: Existing session preserved

                check(
                    is_database_unlocked(),
                    "Existing session remains active"
                )

                # TEST 7: Memory preservation

                check(
                    get_secure_memories() == original_memories,
                    "Existing memories unchanged"
                )

                # TEST 8: No encrypted file modification

                check(
                    test_path.read_bytes() == encrypted_before,
                    "Password verification did not modify vault"
                )

                # TEST 9: External modification detection

                tampered = bytearray(encrypted_before)
                tampered[-1] ^= 1

                try:

                    test_path.write_bytes(tampered)

                    try:

                        verify_database_password(password)

                    except RuntimeError as error:

                        check(
                            str(error) ==
                            "Vault changed outside this session.",
                            "External vault modification detected"
                        )

                    else:

                        raise RuntimeError(
                            "Modified vault was accepted."
                        )

                finally:

                    test_path.write_bytes(encrypted_before)

                # TEST 10: Save a synthetic memory

                test_key = (
                    "session_recovery_test_"
                    + uuid.uuid4().hex
                )

                test_value = "RECOVERY_TEST_SUCCESS"

                save_secure_memory(
                    test_key,
                    test_value
                )

                check(
                    get_secure_memories().get(test_key)
                    == test_value,
                    "New test memory saved successfully"
                )

                updated_bytes = test_path.read_bytes()

                # TEST 11: Verify updated encrypted vault

                check(
                    verify_database_password(password) is True,
                    "Password accepted after memory update"
                )

                # TEST 12: Verify all memories preserved

                expected_memories = {
                    **original_memories,
                    test_key: test_value
                }

                check(
                    get_secure_memories() == expected_memories,
                    "All memories preserved after reverification"
                )

                # TEST 13: Updated ciphertext unchanged

                check(
                    test_path.read_bytes() == updated_bytes,
                    "Updated encrypted vault unchanged"
                )

                # TEST 14: Persistence after reopening

                lock_database()

                unlock_database(
                    password,
                    vault_path=test_path
                )

                check(
                    get_secure_memories() == expected_memories,
                    "Memories survived vault reopening"
                )

                print(
                    "\nFinal test memory count:",
                    len(get_secure_memories())
                )

            finally:

                lock_database()

            # TEST 15: Final authentication state

            check(
                not is_database_unlocked(),
                "Final vault state locked"
            )

    finally:

        del password

        # TEST 16: Original vault protection

        check(
            VAULT_PATH.read_bytes() == original_bytes,
            "Original encrypted vault unchanged"
        )

    print("\n" + "=" * 60)
    print("ALL 16 PASSWORD REVERIFICATION CHECKS PASSED")
    print("=" * 60)


if __name__ == "__main__":
    run_tests()
