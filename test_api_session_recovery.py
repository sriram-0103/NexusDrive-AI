
import requests
import getpass
import time


BASE_URL = "http://127.0.0.1:8000"

session = requests.Session()
session.trust_env = False

token = None
password = None
passed = 0


def request(method, path, auth=None, **kwargs):

    headers = {}

    if auth:
        headers["Authorization"] = f"Bearer {auth}"

    return session.request(
        method,
        BASE_URL + path,
        headers=headers,
        timeout=150,
        allow_redirects=False,
        **kwargs
    )


def check(condition, message):

    global passed

    if not condition:

        raise RuntimeError(
            "FAILED: " + message
        )

    passed += 1

    print("[PASS]", message)


def get_memories(auth):

    response = request(
        "GET",
        "/api/memories",
        auth
    )

    if response.status_code != 200:

        raise RuntimeError(
            "Memory retrieval failed."
        )

    return {
        item["key"]: item["value"]
        for item in response.json()["memories"]
    }


def unlock(password):

    response = request(
        "POST",
        "/api/vault/unlock",
        json={"password": password}
    )

    if response.status_code != 200:

        raise RuntimeError(
            "Vault authentication failed."
        )

    return response.json()["sessionToken"]


def recover(password):

    return request(
        "POST",
        "/api/vault/recover",
        json={"password": password}
    )


def propose(statement, auth):

    response = request(
        "POST",
        "/api/memories/propose",
        auth,
        json={"statement": statement}
    )

    if response.status_code != 200:

        raise RuntimeError(
            "Memory proposal request failed."
        )

    return response.json()["proposals"]


def decide(action, proposal_id, auth):

    return request(
        "POST",
        f"/api/memories/{action}",
        auth,
        json={"proposalId": proposal_id}
    )


print("=" * 60)
print("NEXUSDRIVE AI - SECURE SESSION RECOVERY TEST")
print("=" * 60)

failed = False


try:

    # ======================================
    # BACKEND VERIFICATION
    # ======================================

    response = request(
        "GET",
        "/api/health"
    )

    check(
        response.status_code == 200,
        "FastAPI backend available"
    )

    response = request(
        "GET",
        "/openapi.json"
    )

    paths = response.json()["paths"]

    check(
        "post" in paths.get(
            "/api/vault/recover", {}
        ),
        "Session recovery endpoint registered"
    )

    response = request(
        "GET",
        "/api/vault/status"
    )

    status = response.json()

    check(
        status["testMode"] is True
        and status["unlocked"] is False,
        "Temporary test vault starts locked"
    )


    # ======================================
    # PASSWORD AUTHENTICATION
    # ======================================

    password = getpass.getpass(
        "\nEnter master password: "
    )

    response = recover(password)

    check(
        response.status_code == 409,
        "Recovery blocked while vault is locked"
    )

    token = unlock(password)

    check(
        bool(token),
        "Original session authenticated"
    )

    initial_memories = get_memories(token)

    print(
        "\nInitial memory count:",
        len(initial_memories)
    )


    # ======================================
    # CREATE A NEW APPROVED TEST MEMORY
    # ======================================

    print("\nCreating test memory...")

    proposals = propose(
        "I prefer PostgreSQL for database development.",
        token
    )

    check(
        len(proposals) == 1
        and proposals[0]["key"] == "preferred_database"
        and proposals[0]["value"] == "PostgreSQL",
        "New test memory proposal generated"
    )

    response = decide(
        "approve",
        proposals[0]["proposalId"],
        token
    )

    check(
        response.status_code == 200
        and response.json()["saved"] is True,
        "Test memory approved and saved"
    )

    expected_memories = {
        **initial_memories,
        "preferred_database": "PostgreSQL"
    }

    check(
        get_memories(token) == expected_memories,
        "New memory available before recovery"
    )


    # ======================================
    # CREATE A PENDING PROPOSAL
    # ======================================

    proposals = propose(
        "I prefer Visual Studio Code for code editing.",
        token
    )

    check(
        bool(proposals),
        "Pending memory proposal generated"
    )

    pending_id = proposals[0]["proposalId"]


    # ======================================
    # INCORRECT PASSWORD RECOVERY
    # ======================================

    print("\nTesting incorrect password...")

    response = recover(
        password + "-incorrect"
    )

    check(
        response.status_code == 401,
        "Incorrect recovery password rejected"
    )

    response = recover(password)

    check(
        response.status_code == 429,
        "Immediate recovery retry rate limited"
    )

    check(
        get_memories(token) == expected_memories,
        "Incorrect password did not revoke original session"
    )

    time.sleep(3)


    # ======================================
    # SUCCESSFUL SESSION RECOVERY
    # ======================================

    print("\nTesting correct password recovery...")

    old_token = token

    response = recover(password)

    check(
        response.status_code == 200,
        "Correct recovery password accepted"
    )

    result = response.json()

    token = result.get("sessionToken")

    check(
        bool(token)
        and token != old_token
        and result.get("recovered") is True
        and result.get("unlocked") is True
        and result.get("testMode") is True,
        "New authenticated session token issued"
    )


    # ======================================
    # OLD SESSION REVOCATION
    # ======================================

    response = request(
        "GET",
        "/api/memories",
        old_token
    )

    check(
        response.status_code == 401,
        "Old token cannot retrieve memories"
    )

    response = request(
        "POST",
        "/api/vault/lock",
        old_token
    )

    check(
        response.status_code == 401,
        "Old token cannot lock recovered vault"
    )

    response = decide(
        "approve",
        pending_id,
        old_token
    )

    check(
        response.status_code == 401,
        "Old token cannot approve memories"
    )


    # ======================================
    # NEW SESSION VERIFICATION
    # ======================================

    check(
        get_memories(token) == expected_memories,
        "New token retrieves all existing memories"
    )

    response = decide(
        "approve",
        pending_id,
        token
    )

    check(
        response.status_code == 404,
        "Previous session proposals invalidated"
    )

    check(
        get_memories(token) == expected_memories,
        "Recovery preserved all memory records"
    )


    # ======================================
    # LOCK AND REOPEN VERIFICATION
    # ======================================

    response = request(
        "POST",
        "/api/vault/lock",
        token
    )

    check(
        response.status_code == 200
        and response.json()["unlocked"] is False,
        "Recovered session can lock vault"
    )

    revoked_token = token

    token = None

    response = request(
        "GET",
        "/api/memories",
        revoked_token
    )

    check(
        response.status_code == 401,
        "Recovered token revoked after locking"
    )

    token = unlock(password)

    check(
        get_memories(token) == expected_memories,
        "Newly learned memory survived reopening"
    )

    print("\nInitial memory count:", len(initial_memories))

    print("Final memory count:", len(expected_memories))

    print("Session recovery without restart: VERIFIED")

    print("Memory preservation: VERIFIED")


except Exception as error:

    failed = True

    print("\nTEST INTERRUPTED")

    if isinstance(error, RuntimeError):
        print(str(error))
    else:
        print(type(error).__name__)


finally:

    password = None

    if token:

        try:

            request(
                "POST",
                "/api/vault/lock",
                token
            )

        except Exception:

            print("Vault cleanup request failed.")

        token = None

    try:

        response = request(
            "GET",
            "/api/vault/status"
        )

        locked = (
            response.status_code == 200
            and response.json().get("unlocked") is False
        )

        print("\nFinal vault locked:", locked)

        if not locked:
            failed = True

    except Exception:

        failed = True

        print("Final vault status unavailable.")

    session.close()


print("\n" + "=" * 60)

print("TOTAL PASSED CHECKS:", passed)

if failed:

    print("SESSION RECOVERY TEST FAILED")

else:

    print("ALL SESSION RECOVERY CHECKS PASSED")

print("=" * 60)

raise SystemExit(1 if failed else 0)
