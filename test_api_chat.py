
import requests
import getpass
import time


BASE_URL = "http://127.0.0.1:8000"

LOCAL_MODEL = "ollama/qwen2.5:1.5b"

CHAT_ENDPOINT = "/api/chat/completions"


session = requests.Session()
session.trust_env = False

token = None
passed = 0


def request(method, path, **kwargs):

    return session.request(
        method,
        BASE_URL + path,
        timeout=240,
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


def chat(payload, auth_token=None):

    headers = {}

    if auth_token:

        headers["Authorization"] = (
            f"Bearer {auth_token}"
        )

    return request(
        "POST",
        CHAT_ENDPOINT,
        json=payload,
        headers=headers
    )


payload = {
    "threadId": "local-chat-test",
    "modelId": LOCAL_MODEL,
    "prompt": "What is my current project?",
    "localOnly": True,
    "autoRoute": False,
    "approvedContextIds": []
}


print("=" * 55)
print("NEXUSDRIVE AI - LOCAL CHAT API TEST")
print("=" * 55)


try:

    # TEST 1: Backend availability

    response = request("GET", "/api/health")

    check(
        response.status_code == 200,
        "FastAPI backend available"
    )


    # TEST 2: Chat endpoint registration

    response = request("GET", "/openapi.json")

    check(
        response.status_code == 200
        and CHAT_ENDPOINT in response.json()["paths"],
        "Chat endpoint registered"
    )


    # TEST 3: Confirm locked test vault

    response = request("GET", "/api/vault/status")
    status = response.json()

    check(
        response.status_code == 200
        and status["testMode"] is True
        and status["unlocked"] is False,
        "Temporary test vault starts locked"
    )


    # TEST 4: Reject unauthenticated chat

    response = chat(payload)

    check(
        response.status_code == 401,
        "Unauthenticated chat rejected"
    )


    # TEST 5: Authenticate vault

    password = getpass.getpass(
        "\nEnter master password: "
    )

    try:

        response = request(
            "POST",
            "/api/vault/unlock",
            json={"password": password}
        )

    finally:

        del password

    if response.status_code == 200:

        token = response.json().get(
            "sessionToken"
        )

    check(
        bool(token),
        "Vault authentication successful"
    )

    headers = {
        "Authorization": f"Bearer {token}"
    }

    before = request(
        "GET",
        "/api/vault/summary",
        headers=headers
    )

    before.raise_for_status()

    original_counts = before.json()["counts"]


    # TEST 6: Reject invalid token

    response = chat(
        payload,
        "invalid-test-token"
    )

    check(
        response.status_code == 401,
        "Invalid session token rejected"
    )


    # TEST 7: Reject external model

    external_payload = {
        **payload,
        "modelId": "openrouter/free"
    }

    response = chat(
        external_payload,
        token
    )

    check(
        response.status_code == 403,
        "External AI model blocked"
    )


    # TEST 8: Reject disabled local-only mode

    response = chat(
        {
            **payload,
            "localOnly": False
        },
        token
    )

    check(
        response.status_code == 403,
        "Local-only policy enforced"
    )


    # TEST 9: Reject automatic routing

    response = chat(
        {
            **payload,
            "autoRoute": True
        },
        token
    )

    check(
        response.status_code == 403,
        "Automatic model routing blocked"
    )


    # TEST 10: Reject external context sharing

    response = chat(
        {
            **payload,
            "approvedContextIds": [
                "current_project"
            ]
        },
        token
    )

    check(
        response.status_code == 403,
        "External context transfer blocked"
    )


    # TEST 11: Actual local inference

    print("\nRunning real Qwen inference...")

    start = time.perf_counter()

    response = chat(payload, token)

    elapsed = time.perf_counter() - start

    check(
        response.status_code == 200,
        f"Local inference returned HTTP "
        f"{response.status_code}"
    )

    result = response.json()

    answer = result.get("content", "")
    sources = result.get("memorySources", [])

    check(
        bool(answer.strip())
        and result.get("modelId") == LOCAL_MODEL,
        "Actual local Qwen response received"
    )


    # TEST 13: Semantic memory retrieval

    check(
        any(
            source.get("id") == "current_project"
            for source in sources
        ),
        "Relevant project memory retrieved"
    )


    # TEST 14: Personalized answer accuracy

    check(
        "inventory api" in answer.lower(),
        "AI correctly recalled current project"
    )


    print("\n" + "=" * 55)
    print("LOCAL AI INFERENCE RESULT")
    print("=" * 55)

    print("Model:", result["modelId"])
    print("Inference time:", round(elapsed, 2), "seconds")
    print("Retrieved memories:", len(sources))

    print("\nMemory similarity scores:")

    for index, source in enumerate(sources, 1):

        print(
            f"Memory {index}:",
            source.get("score")
        )

    print("\nExpected project recalled: YES")


    # TEST 15: Verify records remain unchanged

    after = request(
        "GET",
        "/api/vault/summary",
        headers=headers
    )

    after.raise_for_status()

    check(
        after.json()["counts"] == original_counts,
        "Vault record counts unchanged"
    )


    # TEST 16: Lock vault

    response = request(
        "POST",
        "/api/vault/lock",
        headers=headers
    )

    check(
        response.status_code == 200
        and response.json()["unlocked"] is False,
        "Vault locked successfully"
    )


    # TEST 17: Reject revoked token

    response = chat(payload, token)

    check(
        response.status_code == 401,
        "Revoked token cannot access AI"
    )

    token = None

    print("\n" + "=" * 55)
    print(f"ALL {passed} CHAT API CHECKS PASSED")
    print("=" * 55)


except Exception as error:

    print("\nTEST INTERRUPTED")

    # Do not print raw requests or credentials.

    if isinstance(error, RuntimeError):
        print(str(error))
    else:
        print(type(error).__name__)

    print("Checks passed:", passed)


finally:

    if token:

        try:

            request(
                "POST",
                "/api/vault/lock",
                headers={
                    "Authorization": f"Bearer {token}"
                }
            )

        except Exception:

            print(
                "Cleanup request failed. "
                "Check backend vault status."
            )

    try:

        response = request(
            "GET",
            "/api/vault/status"
        )

        print(
            "\nFinal vault locked:",
            response.status_code == 200
            and response.json().get("unlocked") is False
        )

    except Exception:

        print("Final vault status unavailable.")

    session.close()
