
import json
import re
import requests


# ==========================================
# LOCAL MEMORY EXTRACTION CONFIGURATION
# ==========================================

MODEL = "qwen2.5:1.5b"

OLLAMA_URL = "http://127.0.0.1:11434"

MAX_INPUT_CHARS = 4000

MAX_VALUE_CHARS = 500

MAX_CANDIDATES = 5


class MemoryExtractionUnavailable(Exception):
    pass


# ==========================================
# INPUT FILTERS
# ==========================================

QUESTION_PATTERN = re.compile(
    r"^(what|which|who|where|when|why|how|"
    r"can|could|would|should|do|does|did|"
    r"is|are|am|have|has|will)\b",
    re.IGNORECASE
)


TASK_PATTERN = re.compile(
    r"^(?:please\s+)?"
    r"(write|generate|create|build|develop|"
    r"implement|design|explain|summarize|"
    r"compare|analyze|analyse|debug|fix|"
    r"show|give|tell|recommend|help)\b",
    re.IGNORECASE
)


INDIRECT_TASK_PATTERN = re.compile(
    r"\b(i|we)\s+"
    r"(want|need|would like)\s+"
    r"you\s+to\b",
    re.IGNORECASE
)


STATEMENT_PATTERN = re.compile(
    r"^(i|my|we|our|remember that)\b",
    re.IGNORECASE
)


SENSITIVE_PATTERN = re.compile(
    r"\b("
    r"password|passphrase|"
    r"api[\s_-]*key|"
    r"secret[\s_-]*key|"
    r"access[\s_-]*token|"
    r"refresh[\s_-]*token|"
    r"session[\s_-]*token|"
    r"private[\s_-]*key|"
    r"credit[\s_-]*card|"
    r"bank[\s_-]*account|"
    r"aadhaar|otp|pin[\s_-]*code|"
    r"recovery[\s_-]*phrase|"
    r"credentials"
    r")\b",
    re.IGNORECASE
)


# ==========================================
# LAYER 1: MEMORY ELIGIBILITY
# ==========================================

def is_memory_candidate(user_input):

    if not isinstance(user_input, str):
        return False

    text = user_input.strip()

    if not text:
        return False

    if len(text) > MAX_INPUT_CHARS:
        return False

    if "?" in text:
        return False

    if QUESTION_PATTERN.match(text):
        return False

    if TASK_PATTERN.match(text):
        return False

    if INDIRECT_TASK_PATTERN.search(text):
        return False

    if not STATEMENT_PATTERN.match(text):
        return False

    if SENSITIVE_PATTERN.search(text):
        return False

    return True


# ==========================================
# LAYER 2: SOURCE EVIDENCE VALIDATION
# ==========================================

def find_source_value(value, user_input):

    if not isinstance(value, str):
        return None

    value = value.strip()

    if not value:
        return None

    if len(value) > MAX_VALUE_CHARS:
        return None

    if SENSITIVE_PATTERN.search(value):
        return None

    # Match against the original statement.
    # Preserve the original spelling and case.

    pattern = (
        r"(?<!\w)"
        + re.escape(value)
        + r"(?!\w)"
    )

    match = re.search(
        pattern,
        user_input,
        re.IGNORECASE
    )

    if match is None:
        return None

    return match.group(0)


def validate_extracted_memories(
    result,
    user_input
):

    if not isinstance(result, dict):

        raise MemoryExtractionUnavailable(
            "Invalid extraction response."
        )

    valid_memories = {}

    for key, value in result.items():

        if len(valid_memories) >= MAX_CANDIDATES:
            break

        if not isinstance(key, str):
            continue

        # Only accept short snake_case keys.

        if not re.fullmatch(
            r"[a-z][a-z0-9_]{0,63}",
            key
        ):
            continue

        if SENSITIVE_PATTERN.search(
            key.replace("_", " ")
        ):
            continue

        evidence = find_source_value(
            value,
            user_input
        )

        if evidence is None:
            continue

        valid_memories[key] = evidence

    return valid_memories


# ==========================================
# LAYER 3: LOCAL AI MEMORY EXTRACTION
# ==========================================

def propose_memories(user_input):

    if not is_memory_candidate(user_input):
        return {}

    user_input = user_input.strip()

    system_prompt = """
You are the memory extraction engine
of NexusDrive AI.

Extract only explicit, reusable personal
facts stated directly by the user.

Allowed information:

- Personal preferences
- Interests and skills
- Project details
- Established decisions
- Career goals
- Completed and pending tasks

Strict rules:

1. Never invent personal information.
2. Never extract ordinary questions.
3. Never convert instructions into facts.
4. Never extract passwords or credentials.
5. Every extracted value must appear
   verbatim in the original user statement.
6. Preserve the meaning of the statement.
7. Do not convert hypothetical, uncertain
   or negative statements into positive facts.
8. Use short snake_case keys.
9. All values must be JSON strings.
10. Return only a valid JSON object.
11. Return {} if no reusable fact exists.
12. Extract no more than five facts.

Examples:

Input:
I prefer Python for backend development.

Output:
{"preferred_backend_language": "Python"}

Input:
My project is NexusDrive AI.

Output:
{"project_name": "NexusDrive AI"}

Input:
I prefer PostgreSQL for database development.

Output:
{"preferred_database": "PostgreSQL"}

Input:
Write a calculator program.

Output:
{}

Input:
I want you to create a website.

Output:
{}

Input:
I do not prefer Python.

Output:
{}

Input:
I might use Java in the future.

Output:
{}
"""

    try:

        with requests.Session() as session:

            # Prevent environment-configured
            # proxies or external AI routing.

            session.trust_env = False

            response = session.post(
                f"{OLLAMA_URL}/api/chat",

                json={
                    "model": MODEL,

                    "messages": [
                        {
                            "role": "system",
                            "content": system_prompt
                        },
                        {
                            "role": "user",
                            "content": user_input
                        }
                    ],

                    "format": "json",

                    "stream": False,

                    "options": {
                        "temperature": 0,
                        "num_ctx": 4096,
                        "num_predict": 256
                    }
                },

                timeout=(3, 90),

                allow_redirects=False
            )

            if response.status_code != 200:

                raise MemoryExtractionUnavailable(
                    "Local extraction service unavailable."
                )

            payload = response.json()

            content = payload["message"]["content"]

            result = json.loads(content)

            return validate_extracted_memories(
                result,
                user_input
            )

    except (
        requests.RequestException,
        ValueError,
        TypeError,
        KeyError
    ):

        # Never print raw AI responses,
        # personal statements or credentials.

        raise MemoryExtractionUnavailable(
            "Local memory extraction failed."
        ) from None


# ==========================================
# LEGACY CLI COMPATIBILITY
# ==========================================

def extract_memories(user_input):

    try:

        return propose_memories(user_input)

    except MemoryExtractionUnavailable:

        print(
            "[MEMORY] Local extraction unavailable."
        )

        return {}
