
import requests
import secrets
import time

from getpass import getpass


BASE_URL = "http://127.0.0.1:8000"

client = requests.Session()
client.trust_env = False


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


def api(method, path, expected, token=None, body=None):

    headers = {}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    response = client.request(
        method,
        BASE_URL + path,
        headers=headers,
        json=body,
        timeout=60,
        allow_redirects=False
    )

    require(
        response.status_code == expected,
        f"{path}: Expected HTTP {expected}, "
        f"received HTTP {response.status_code}"
    )

    return response.json()


def run_test():

    token = None
    password = None

    print("=" * 50)
    print("NEXUSDRIVE - API AUTHENTICATION TEST")
    print("=" * 50)

    try:

        # TEST 1: Backend availability

        print("\n--- TEST 1: BACKEND CONNECTION ---")

        health = api(
            "GET", "/api/health", 200
        )

        require(
            health["version"] == "0.2.0-dev",
            "Incorrect backend version."
        )

        status = api(
            "GET", "/api/vault/status", 200
        )

        require(
            status["testMode"] is True,
            "Backend is not in temporary vault mode."
        )

        require(
            status["unlocked"] is False,
            "Vault must be locked before testing."
        )

        print("[PASS] Backend connected.")
        print("[PASS] Temporary vault mode verified.")
        print("[PASS] Vault initially locked.")

        # TEST 2: Unauthorized access

        print("\n--- TEST 2: LOCKED ACCESS ---")

        for path in [
            "/api/memories",
            "/api/checkpoints",
            "/api/vault/summary"
        ]:

            api("GET", path, 401)

        print("[PASS] Protected endpoints blocked.")

        # TEST 3: Incorrect password

        print("\n--- TEST 3: INCORRECT PASSWORD ---")

        password = getpass(
            "Enter your correct master password: "
        )

        wrong_password = secrets.token_urlsafe(32)

        while wrong_password == password:
            wrong_password = secrets.token_urlsafe(32)

        api(
            "POST",
            "/api/vault/unlock",
            401,
            body={"password": wrong_password}
        )

        status = api(
            "GET", "/api/vault/status", 200
        )

        require(
            status["unlocked"] is False,
            "Incorrect password unlocked the vault."
        )

        print("[PASS] Incorrect password rejected.")
        print("[PASS] Vault remains locked.")

        # Respect the authentication retry delay

        time.sleep(3)

        # TEST 4: Correct authentication

        print("\n--- TEST 4: VALID AUTHENTICATION ---")

        result = api(
            "POST",
            "/api/vault/unlock",
            200,
            body={"password": password}
        )

        token = result.get("sessionToken")

        require(
            isinstance(token, str) and len(token) >= 32,
            "Valid session token not received."
        )

        require(
            result["unlocked"] is True,
            "Vault did not unlock."
        )

        print("[PASS] Master password authenticated.")
        print("[PASS] Encrypted vault unlocked.")
        print("[PASS] Session token generated.")

        # TEST 5: Token enforcement

        print("\n--- TEST 5: SESSION AUTHORIZATION ---")

        for path in [
            "/api/memories",
            "/api/checkpoints",
            "/api/vault/summary"
        ]:

            api("GET", path, 401)

            api(
                "GET", path, 401,
                token="invalid-test-token"
            )

        api(
            "POST",
            "/api/vault/lock",
            401,
            token="invalid-test-token"
        )

        print("[PASS] Missing session token rejected.")
        print("[PASS] Invalid session token rejected.")
        print("[PASS] Unauthorized locking blocked.")

        # TEST 6: Protected data retrieval

        print("\n--- TEST 6: ENCRYPTED DATA ACCESS ---")

        summary = api(
            "GET",
            "/api/vault/summary",
            200,
            token=token
        )

        memories = api(
            "GET",
            "/api/memories",
            200,
            token=token
        )["memories"]

        checkpoints = api(
            "GET",
            "/api/checkpoints",
            200,
            token=token
        )["checkpoints"]

        require(
            len(memories) == 8,
            "Unexpected memory count."
        )

        require(
            len(checkpoints) == 2,
            "Unexpected checkpoint count."
        )

        expected_counts = {
            "memories": 8,
            "checkpoints": 2,
            "migrations": 5,
            "recovery_runs": 1
        }

        counts = summary["counts"]

        for name, expected in expected_counts.items():

            require(
                counts.get(name) == expected,
                f"Unexpected record count: {name}"
            )

        print("[PASS] Authorized memory retrieval.")
        print("[PASS] Authorized checkpoint retrieval.")
        print("[PASS] Vault record counts verified.")

        print("\n--- ENCRYPTED VAULT SUMMARY ---")

        for name, count in counts.items():
            print(f"{name}: {count}")

        # TEST 7: Lock the vault

        print("\n--- TEST 7: SESSION LOCKING ---")

        old_token = token

        result = api(
            "POST",
            "/api/vault/lock",
            200,
            token=token
        )

        require(
            result["unlocked"] is False,
            "Vault locking failed."
        )

        token = None

        status = api(
            "GET", "/api/vault/status", 200
        )

        require(
            status["unlocked"] is False,
            "Vault is still unlocked."
        )

        api(
            "GET",
            "/api/memories",
            401,
            token=old_token
        )

        print("[PASS] Vault locked successfully.")
        print("[PASS] Previous session access blocked.")

        # TEST 8: Session token rotation

        print("\n--- TEST 8: TOKEN ROTATION ---")

        result = api(
            "POST",
            "/api/vault/unlock",
            200,
            body={"password": password}
        )

        token = result["sessionToken"]

        require(
            token != old_token,
            "Old session token was reused."
        )

        api(
            "GET",
            "/api/memories",
            401,
            token=old_token
        )

        api(
            "GET",
            "/api/memories",
            200,
            token=token
        )

        print("[PASS] New session token generated.")
        print("[PASS] Old token rejected after reopening.")
        print("[PASS] New token authorized.")

        api(
            "POST",
            "/api/vault/lock",
            200,
            token=token
        )

        token = None

        status = api(
            "GET", "/api/vault/status", 200
        )

        require(
            status["unlocked"] is False,
            "Final vault lock failed."
        )

        print("[PASS] Final vault session locked.")

        print("\n" + "=" * 50)
        print("ALL API AUTHENTICATION TESTS PASSED")
        print("=" * 50)

        print("Password was not printed.")
        print("Session tokens were not printed.")
        print("Vault records were not modified.")

    finally:

        if token:

            try:

                api(
                    "POST",
                    "/api/vault/lock",
                    200,
                    token=token
                )

                print("[SECURITY] Cleanup lock completed.")

            except Exception:

                print(
                    "[WARNING] Cleanup lock failed. "
                    "Stop the backend manually."
                )

        del password
        client.close()


if __name__ == "__main__":

    try:

        run_test()

    except KeyboardInterrupt:

        print("\nTest interrupted.")
        raise SystemExit(1)

    except RuntimeError as error:

        print("\nTest failed:", error)
        raise SystemExit(1)

    except Exception as error:

        print("\nTest failed:", type(error).__name__)
        raise SystemExit(1)
