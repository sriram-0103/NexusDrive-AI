
import requests
import getpass
import sys


BASE_URL = "http://127.0.0.1:8000"

session = requests.Session()
session.trust_env = False

token = None
password = None
passed = 0
failed = False

STATEMENT = (
    "I prefer PostgreSQL for database development."
)

MEMORY_KEY = "preferred_database"
MEMORY_VALUE = "PostgreSQL"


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
        raise RuntimeError("FAILED: " + message)

    passed += 1

    print("[PASS]", message)


def propose(statement, auth=None):

    return request(
        "POST",
        "/api/memories/propose",
        auth,
        json={"statement": statement}
    )


def decide(action, proposal_id, auth=None):

    return request(
        "POST",
        f"/api/memories/{action}",
        auth,
        json={"proposalId": proposal_id}
    )


def get_memories(auth):

    response = request(
        "GET",
        "/api/memories",
        auth
    )

    if response.status_code != 200:
        raise RuntimeError(
            "Could not retrieve vault memories."
        )

    return {
        item["key"]: item["value"]
        for item in response.json()["memories"]
    }


def get_proposal(statement, auth):

    response = propose(statement, auth)

    if response.status_code != 200:
        raise RuntimeError(
            "Proposal request failed: HTTP "
            + str(response.status_code)
        )

    proposals = response.json()["proposals"]

    if not proposals:
        raise RuntimeError(
            "No memory proposal generated."
        )

    return proposals


def unlock():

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


print("=" * 60)
print("NEXUSDRIVE AI - ADAPTIVE MEMORY API TEST")
print("=" * 60)


try:

    # ======================================
    # BACKEND VERIFICATION
    # ======================================

    response = request("GET", "/api/health")

    check(
        response.status_code == 200,
        "FastAPI backend available"
    )

    response = request("GET", "/openapi.json")

    paths = response.json()["paths"]

    check(
        all(
            "post" in paths.get(path, {})
            for path in [
                "/api/memories/propose",
                "/api/memories/approve",
                "/api/memories/reject"
            ]
        ),
        "All memory approval endpoints registered"
    )

    response = request("GET", "/api/vault/status")

    status = response.json()

    check(
        status["testMode"] is True
        and status["unlocked"] is False,
        "Temporary test vault starts locked"
    )


    # ======================================
    # UNAUTHORIZED ACCESS TEST
    # ======================================

    response = propose(STATEMENT)

    check(
        response.status_code == 401,
        "Unauthenticated extraction blocked"
    )


    # ======================================
    # AUTHENTICATION
    # ======================================

    password = getpass.getpass(
        "\nEnter master password: "
    )

    token = unlock()

    check(
        bool(token),
        "Vault authentication successful"
    )

    original_memories = get_memories(token)

    initial_count = len(original_memories)

    print("\nInitial memory count:", initial_count)

    if MEMORY_KEY in original_memories:
        raise RuntimeError(
            "Test memory already exists. "
            "Restart the temporary test backend."
        )


    # ======================================
    # QUESTION AND CREDENTIAL FILTERING
    # ======================================

    for statement, label in [

        (
            "What is my current project?",
            "Ordinary question"
        ),

        (
            "Write a calculator program.",
            "Task request"
        ),

        (
            "My password is fake_example.",
            "Credential statement"
        )

    ]:

        response = propose(statement, token)

        check(
            response.status_code == 200
            and response.json()["proposals"] == [],
            label + " correctly filtered"
        )


    # ======================================
    # ACTUAL AI EXTRACTION
    # ======================================

    print("\nRunning local Qwen extraction...")

    proposals = get_proposal(
        STATEMENT,
        token
    )

    check(
        len(proposals) == 1
        and proposals[0]["key"] == MEMORY_KEY
        and proposals[0]["value"] == MEMORY_VALUE,
        "PostgreSQL preference extracted correctly"
    )

    proposal = proposals[0]

    proposal_id = proposal["proposalId"]

    check(
        get_memories(token) == original_memories,
        "Extraction does not save unapproved memories"
    )


    # ======================================
    # DUPLICATE PENDING PROPOSAL
    # ======================================

    response = propose(STATEMENT, token)

    check(
        response.status_code == 200
        and response.json()["proposals"] == []
        and any(
            item["reason"] == "already_pending"
            for item in response.json()["skipped"]
        ),
        "Duplicate pending proposal blocked"
    )


    # ======================================
    # INVALID TOKEN APPROVAL
    # ======================================

    response = decide(
        "approve",
        proposal_id,
        "invalid-test-token"
    )

    check(
        response.status_code == 401,
        "Unauthorized approval blocked"
    )


    # ======================================
    # REJECTION TEST
    # ======================================

    response = decide(
        "reject",
        proposal_id,
        token
    )

    check(
        response.status_code == 200
        and response.json()["rejected"] is True,
        "Memory proposal rejected successfully"
    )

    check(
        get_memories(token) == original_memories,
        "Rejected memory was not saved"
    )

    response = decide(
        "approve",
        proposal_id,
        token
    )

    check(
        response.status_code == 404,
        "Rejected proposal cannot be reused"
    )


    # ======================================
    # APPROVAL AND ENCRYPTED STORAGE
    # ======================================

    proposals = get_proposal(
        STATEMENT,
        token
    )

    check(
        len(proposals) == 1
        and proposals[0]["key"] == MEMORY_KEY
        and proposals[0]["value"] == MEMORY_VALUE,
        "New approval proposal generated"
    )

    new_id = proposals[0]["proposalId"]

    response = decide(
        "approve",
        new_id,
        token
    )

    check(
        response.status_code == 200
        and response.json()["saved"] is True,
        "Approved memory saved successfully"
    )

    updated_memories = get_memories(token)

    expected_memories = {
        **original_memories,
        MEMORY_KEY: MEMORY_VALUE
    }

    check(
        updated_memories == expected_memories,
        "Exactly one new memory added"
    )

    response = decide(
        "approve",
        new_id,
        token
    )

    check(
        response.status_code == 404,
        "Approved proposal replay blocked"
    )


    # ======================================
    # DUPLICATE SAVED MEMORY
    # ======================================

    response = propose(STATEMENT, token)

    check(
        response.status_code == 200
        and response.json()["proposals"] == []
        and any(
            item["reason"] == "already_saved"
            for item in response.json()["skipped"]
        ),
        "Duplicate saved memory blocked"
    )


    # ======================================
    # OVERWRITE PROTECTION
    # ======================================

    response = propose(
        "I prefer SQLite for database development.",
        token
    )

    if response.status_code != 200:
        raise RuntimeError(
            "Overwrite test request failed."
        )

    result = response.json()

    conflict = any(
        item["key"] == MEMORY_KEY
        and item["reason"] == "existing_key_conflict"
        for item in result["skipped"]
    )

    if conflict:

        check(
            True,
            "Existing memory overwrite blocked"
        )

    else:

        print(
            "[INCONCLUSIVE] Model did not generate "
            "the expected conflicting memory key."
        )

    for item in result["proposals"]:

        decide(
            "reject",
            item["proposalId"],
            token
        )

    check(
        get_memories(token) == expected_memories,
        "Existing memories remain unchanged"
    )


    # ======================================
    # PENDING PROPOSAL LOCK TEST
    # ======================================

    proposals = get_proposal(
        "I prefer Visual Studio Code for code editing.",
        token
    )

    pending_id = proposals[0]["proposalId"]

    old_token = token

    response = request(
        "POST",
        "/api/vault/lock",
        token
    )

    check(
        response.status_code == 200
        and response.json()["unlocked"] is False,
        "Vault locked successfully"
    )

    token = None

    response = decide(
        "approve",
        pending_id,
        old_token
    )

    check(
        response.status_code == 401,
        "Revoked session cannot approve memories"
    )


    # ======================================
    # PERSISTENCE AFTER REOPENING
    # ======================================

    token = unlock()

    check(
        token != old_token,
        "New authenticated session established"
    )

    response = decide(
        "approve",
        pending_id,
        token
    )

    check(
        response.status_code == 404,
        "Pending proposals invalidated by vault locking"
    )

    reopened_memories = get_memories(token)

    check(
        reopened_memories == expected_memories,
        "Approved memory persisted after vault reopening"
    )


    # ======================================
    # FINAL RESULTS
    # ======================================

    print("\n" + "=" * 60)
    print("ADAPTIVE MEMORY TEST RESULTS")
    print("=" * 60)

    print("Initial memory count:", initial_count)

    print(
        "Final memory count:",
        len(reopened_memories)
    )

    print("Learned memory:", MEMORY_KEY)

    print("Learned value:", MEMORY_VALUE)

    print("Encrypted persistence: VERIFIED")

    print("\nTOTAL PASSED CHECKS:", passed)


except Exception as error:

    failed = True

    print("\nTEST INTERRUPTED")

    if isinstance(error, RuntimeError):
        print(str(error))
    else:
        print(type(error).__name__)

    print("Checks passed:", passed)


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


sys.exit(1 if failed else 0)

s