
import asyncio
import secrets
import tempfile
import requests

from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from functools import partial
from pathlib import Path
from time import monotonic

from fastapi import (
    FastAPI,
    WebSocket,
    WebSocketDisconnect,
    HTTPException,
    Request,
    Depends
)

from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from pydantic import BaseModel, SecretStr

from database_access import (
    unlock_database,
    lock_database,
    is_database_unlocked,
    get_record_counts,
    get_secure_memories,
    read_rows
)

from vault_manager import VAULT_PATH


LOCAL_MODEL = "qwen2.5:1.5b"
OLLAMA_URL = "http://127.0.0.1:11434"
BACKEND_URL = "http://127.0.0.1:8000"
VERSION = "0.2.0-dev"

ALLOWED_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173"
}

active_websocket_connections = set()

session_token = None
last_failed_attempt = float("-inf")

bearer_scheme = HTTPBearer(auto_error=False)


# ==========================================
# SECURE DATABASE WORKER
# ==========================================

def shutdown_vault():

    global session_token

    try:

        if is_database_unlocked():
            lock_database()

    finally:

        session_token = None

        pending_memory_proposals.clear()


@asynccontextmanager
async def lifespan(app):

    global session_token, last_failed_attempt

    session_token = None
    last_failed_attempt = float("-inf")

    original_bytes = VAULT_PATH.read_bytes()

    # Use a temporary encrypted vault for testing

    with tempfile.TemporaryDirectory(
        prefix="nexus_api_test_"
    ) as folder:

        test_path = (
            Path(folder) / "api_test.nxv"
        )

        test_path.write_bytes(original_bytes)

        app.state.vault_path = test_path

        app.state.database_worker = ThreadPoolExecutor(
            max_workers=1,
            thread_name_prefix="nexus-vault"
        )

        print(
            "[TEST MODE] Temporary encrypted vault.",
            flush=True
        )

        print(
            "[SECURITY] Vault starts locked.",
            flush=True
        )

        try:

            yield

        finally:

            loop = asyncio.get_running_loop()

            try:

                await loop.run_in_executor(
                    app.state.database_worker,
                    shutdown_vault
                )

            finally:

                app.state.database_worker.shutdown(
                    wait=True
                )

            if VAULT_PATH.read_bytes() != original_bytes:

                raise RuntimeError(
                    "Original vault unexpectedly changed."
                )

            print(
                "[TEST] Original vault unchanged.",
                flush=True
            )

            print(
                "[SECURITY] Database worker stopped.",
                flush=True
            )

    print(
        "[TEST] Temporary vault removed.",
        flush=True
    )


app = FastAPI(
    title="NexusDrive Obsidian API",
    version=VERSION,
    lifespan=lifespan
)


# ==========================================
# SECURITY MIDDLEWARE
# ==========================================

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[
        "localhost",
        "127.0.0.1"
    ]
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ALLOWED_ORIGINS),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=[
        "Content-Type",
        "Authorization"
    ]
)


@app.middleware("http")
async def security_middleware(
    request: Request,
    call_next
):

    origin = request.headers.get("origin")

    if (
        origin is not None
        and origin not in ALLOWED_ORIGINS
    ):

        return JSONResponse(
            status_code=403,
            content={
                "detail": "Origin not allowed."
            },
            headers={
                "Cache-Control": "no-store"
            }
        )

    response = await call_next(request)

    response.headers["Cache-Control"] = "no-store"

    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request, exc):

    return JSONResponse(
        status_code=422,
        content={
            "detail": "Invalid request data."
        }
    )


async def run_database(operation, *args):

    loop = asyncio.get_running_loop()

    return await loop.run_in_executor(
        app.state.database_worker,
        partial(operation, *args)
    )


# ==========================================
# VAULT AUTHENTICATION
# ==========================================

class UnlockRequest(BaseModel):

    password: SecretStr


def require_session(token):

    if not is_database_unlocked():

        raise HTTPException(
            status_code=401,
            detail="Vault locked."
        )

    if (
        not token
        or not session_token
        or not secrets.compare_digest(
            token.encode("utf-8"),
            session_token.encode("utf-8")
        )
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid or missing session token."
        )


def get_token(credentials):

    if credentials is None:
        return None

    return credentials.credentials


def vault_status_operation():

    return {
        "unlocked": is_database_unlocked(),
        "testMode": True
    }


def unlock_operation(password):

    global session_token, last_failed_attempt

    if is_database_unlocked():

        raise HTTPException(
            status_code=409,
            detail="Vault already unlocked."
        )

    if monotonic() - last_failed_attempt < 2:

        raise HTTPException(
            status_code=429,
            detail="Please retry authentication shortly."
        )

    try:

        unlock_database(
            password,
            vault_path=app.state.vault_path
        )

    except Exception:

        last_failed_attempt = monotonic()

        raise HTTPException(
            status_code=401,
            detail=(
                "Incorrect password or unavailable vault."
            )
        )

    finally:

        del password

    session_token = secrets.token_urlsafe(32)

    print(
        "[SECURITY] API vault authenticated.",
        flush=True
    )

    return {
        "unlocked": True,
        "sessionToken": session_token,
        "testMode": True
    }


def lock_operation(token):

    require_session(token)

    shutdown_vault()

    print(
        "[SECURITY] API vault locked.",
        flush=True
    )

    return {
        "unlocked": False
    }


def summary_operation(token):

    require_session(token)

    return {
        "unlocked": True,
        "counts": get_record_counts()
    }


def memories_operation(token):

    require_session(token)

    memories = get_secure_memories()

    return {
        "memories": [
            {
                "key": key,
                "value": value
            }
            for key, value in memories.items()
        ]
    }


def checkpoints_operation(token):

    require_session(token)

    rows = read_rows("""
        SELECT id, project_name, created_at
        FROM checkpoints
        ORDER BY id DESC
    """)

    return {
        "checkpoints": [
            {
                "id": row[0],
                "projectName": row[1],
                "createdAt": row[2]
            }
            for row in rows
        ]
    }


# ==========================================
# SECURE API ENDPOINTS
# ==========================================

@app.get("/api/vault/status")
async def vault_status():

    return await run_database(
        vault_status_operation
    )


@app.post("/api/vault/unlock")
async def vault_unlock(body: UnlockRequest):

    return await run_database(
        unlock_operation,
        body.password.get_secret_value()
    )


@app.post("/api/vault/lock")
async def vault_lock(
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(
        lock_operation,
        get_token(credentials)
    )


@app.get("/api/vault/summary")
async def vault_summary(
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(
        summary_operation,
        get_token(credentials)
    )


@app.get("/api/memories")
async def memories(
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(
        memories_operation,
        get_token(credentials)
    )


@app.get("/api/checkpoints")
async def checkpoints(
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(
        checkpoints_operation,
        get_token(credentials)
    )


# ==========================================
# LOCAL AI MODEL DETECTION
# ==========================================

def check_local_model():

    try:

        response = requests.get(
            f"{OLLAMA_URL}/api/tags",
            timeout=3
        )

        response.raise_for_status()

        models = response.json().get("models", [])

        for model in models:

            if model.get("name") == LOCAL_MODEL:

                return True, None

        return False, "Qwen 2.5 1.5B is not installed."

    except requests.RequestException:

        return False, "Ollama service unavailable."

    except ValueError:

        return False, "Invalid Ollama response."


# ==========================================
# EXISTING SYSTEM ENDPOINTS
# ==========================================

@app.get("/")
def root():

    return {
        "system": "NexusDrive AI",
        "interface": "Obsidian",
        "status": "running"
    }


@app.get("/api/health")
def health():

    return {
        "status": "ok",
        "version": VERSION
    }


@app.get("/api/device/status")
def device_status():

    return {
        "state": "disconnected",
        "hardwareId": None,
        "model": None,
        "firmwareVersion": None,
        "transport": "Loopback",
        "endpointUrl": BACKEND_URL,
        "lastHeartbeat": None,
        "errorMessage": (
            "Physical hardware integration pending."
        ),
        "isDemo": False
    }


@app.get("/api/models")
def get_models():

    available, error = check_local_model()

    return {
        "models": [
            {
                "id": "ollama/qwen2.5:1.5b",
                "name": "Qwen 2.5 1.5B",
                "provider": "ollama-local",
                "location": "local",
                "parameterScale": "1.5B",
                "contextWindow": 0,
                "available": available,
                "connectionStatus": (
                    "ready" if available else "offline"
                ),
                "latencyMs": None,
                "errorDetail": error,
                "privacyTier": "on-device",
                "isDemo": False
            }
        ]
    }


@app.get("/api/diagnostics")
def diagnostics():

    available, _ = check_local_model()

    def unavailable(unit):

        return {
            "value": None,
            "unit": unit,
            "status": "unavailable",
            "note": "Telemetry integration pending."
        }

    return {
        "isDemo": False,

        "sampledAt": datetime.now(
            timezone.utc
        ).isoformat(),

        "cpuUsage": unavailable("%"),
        "ramUsage": unavailable("GB"),
        "storageUsage": unavailable("GB"),
        "deviceTemp": unavailable("C"),
        "inferenceSpeed": unavailable("tok/s"),

        "connectivity": {
            "backendHttp": "connected",

            "backendWs": (
                "connected"
                if active_websocket_connections
                else "disconnected"
            ),

            "ollamaLocal": (
                "available"
                if available
                else "unavailable"
            ),

            "openRouter": "unavailable"
        },

        "uptimeSeconds": None,
        "history": []
    }


# ==========================================
# EXISTING WEBSOCKET CONNECTION
# ==========================================

@app.websocket("/ws/events")
async def websocket_events(websocket: WebSocket):

    origin = websocket.headers.get("origin")

    if origin not in ALLOWED_ORIGINS:

        await websocket.close(code=1008)
        return

    await websocket.accept()

    active_websocket_connections.add(websocket)

    print(
        "[NexusDrive] WebSocket client connected."
    )

    try:

        await websocket.send_json({
            "type": "system.log",

            "timestamp": datetime.now(
                timezone.utc
            ).isoformat(),

            "payload": {
                "level": "info",
                "message": (
                    "NexusDrive real-time event "
                    "connection established."
                ),
                "source": "FastAPI"
            }
        })

        while True:

            await websocket.receive_text()

    except WebSocketDisconnect:

        print(
            "[NexusDrive] WebSocket client disconnected."
        )

    finally:

        active_websocket_connections.discard(
            websocket
        )




# ==========================================
# AUTHENTICATED MULTI-TURN LOCAL AI CHAT API
# ==========================================

from typing import Literal

from pydantic import Field, StrictBool, StrictStr

from api_chat import (
    generate_local_chat,
    LocalChatBusy,
    LocalChatUnavailable,
    LOCAL_MODEL_ID
)


# ==========================================
# CONVERSATION HISTORY VALIDATION
# ==========================================

class ConversationMessage(BaseModel):

    role: Literal["user", "assistant"]

    content: StrictStr = Field(
        min_length=1,
        max_length=500
    )


# ==========================================
# CHAT REQUEST STRUCTURE
# ==========================================

class ChatRequest(BaseModel):

    threadId: str = Field(
        min_length=1,
        max_length=128
    )

    modelId: str = Field(
        min_length=1,
        max_length=128
    )

    prompt: str = Field(
        min_length=1,
        max_length=4000
    )

    localOnly: StrictBool = True

    autoRoute: StrictBool = False

    approvedContextIds: list[str] = Field(
        default_factory=list
    )

    # Maximum three complete conversation turns:
    # three user messages and three AI responses.

    history: list[ConversationMessage] = Field(
        default_factory=list,
        max_length=6
    )


# ==========================================
# AUTHENTICATED CONTEXT PREPARATION
# ==========================================

def prepare_chat_operation(token, body):

    # Authenticate before retrieving any
    # personal memory from the encrypted vault.

    require_session(token)


    # Enforce local-only model access.

    if body.modelId != LOCAL_MODEL_ID:

        raise HTTPException(
            status_code=403,
            detail="Only local Qwen is permitted."
        )


    if not body.localOnly:

        raise HTTPException(
            status_code=403,
            detail="Local-only inference is required."
        )


    if body.autoRoute:

        raise HTTPException(
            status_code=403,
            detail="Automatic model routing is disabled."
        )


    if body.approvedContextIds:

        raise HTTPException(
            status_code=403,
            detail="External context transfer is disabled."
        )


    if not body.prompt.strip():

        raise HTTPException(
            status_code=422,
            detail="Prompt cannot be empty."
        )


    # ======================================
    # VALIDATE CONVERSATION HISTORY
    # ======================================

    if len(body.history) % 2 != 0:

        raise HTTPException(
            status_code=422,
            detail=(
                "Conversation history must contain "
                "complete user-assistant turns."
            )
        )


    history = []

    for index, message in enumerate(body.history):

        expected_role = (
            "user"
            if index % 2 == 0
            else "assistant"
        )

        if message.role != expected_role:

            raise HTTPException(
                status_code=422,
                detail="Invalid conversation role order."
            )


        content = message.content.strip()

        if not content:

            raise HTTPException(
                status_code=422,
                detail="History message cannot be empty."
            )


        history.append({
            "role": message.role,
            "content": content
        })


    # Retrieve an authorized memory snapshot.
    # No conversation records are written to disk.

    memories = dict(
        get_secure_memories()
    )

    return memories, history


# ==========================================
# LOCAL INFERENCE WORKER
# ==========================================

def run_chat_inference(
    question,
    memories,
    history
):

    try:

        return generate_local_chat(
            question,
            memories,
            history
        )

    finally:

        # Clear temporary references when the
        # actual inference worker finishes.

        memories.clear()

        history.clear()


# ==========================================
# MULTI-TURN CHAT ENDPOINT
# ==========================================

@app.post("/api/chat/completions")
async def chat_completions(
    body: ChatRequest,
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    token = get_token(credentials)


    # Step 1: Validate session and prepare context.

    memories, history = await run_database(
        prepare_chat_operation,
        token,
        body
    )


    try:

        # Step 2: Run local inference separately
        # from the encrypted database worker.

        result = await asyncio.to_thread(
            run_chat_inference,
            body.prompt.strip(),
            memories,
            history
        )


    except LocalChatBusy:

        raise HTTPException(
            status_code=409,
            detail="Local AI is busy."
        )


    except LocalChatUnavailable:

        raise HTTPException(
            status_code=503,
            detail=(
                "Local Qwen, conversation context, "
                "or embedding service unavailable."
            )
        )


    # Step 3: Revalidate the original session
    # before releasing generated information.

    await run_database(
        require_session,
        token
    )


    # Step 4: Return actual AI response,
    # memory sources and context metadata.

    return result


# ==========================================
# ADAPTIVE MEMORY PROPOSAL AND APPROVAL API
# ==========================================

import hashlib

from database_access import save_secure_memory

from memory_extractor import (
    propose_memories,
    is_memory_candidate,
    MemoryExtractionUnavailable
)

from api_chat import inference_lock


# ==========================================
# PROPOSAL CONFIGURATION
# ==========================================

MEMORY_PROPOSAL_TTL = 300

MAX_PENDING_PROPOSALS = 20

# Temporary in-memory proposals.
# Accessed only through the database worker.

pending_memory_proposals = {}


# ==========================================
# REQUEST MODELS
# ==========================================

class MemoryProposalRequest(BaseModel):

    statement: StrictStr = Field(
        min_length=1,
        max_length=4000
    )


class MemoryDecisionRequest(BaseModel):

    proposalId: StrictStr = Field(
        min_length=1,
        max_length=128
    )


# ==========================================
# SESSION IDENTIFICATION
# ==========================================

def memory_session_owner(token):

    return hashlib.sha256(
        token.encode("utf-8")
    ).digest()


# ==========================================
# EXPIRED PROPOSAL CLEANUP
# ==========================================

def prune_memory_proposals():

    now = monotonic()

    expired_ids = [
        proposal_id

        for proposal_id, proposal
        in pending_memory_proposals.items()

        if proposal["expiresAt"] <= now
    ]

    for proposal_id in expired_ids:

        pending_memory_proposals.pop(
            proposal_id,
            None
        )


# ==========================================
# LOCAL MEMORY EXTRACTION WORKER
# ==========================================

def run_memory_extraction(statement):

    if not is_memory_candidate(statement):

        return {}

    # Share the same inference lock used by
    # the existing local chat engine.

    if not inference_lock.acquire(
        blocking=False
    ):

        raise LocalChatBusy(
            "Local AI is busy."
        )

    try:

        return propose_memories(
            statement
        )

    finally:

        inference_lock.release()


# ==========================================
# REGISTER AUTHENTICATED PROPOSALS
# ==========================================

def register_memory_proposals(
    token,
    extracted_memories
):

    require_session(token)

    prune_memory_proposals()

    owner = memory_session_owner(token)

    existing_memories = get_secure_memories()

    pending_keys = {
        proposal["key"]

        for proposal
        in pending_memory_proposals.values()
    }

    candidates = []

    skipped = []

    for key, value in extracted_memories.items():

        # Never overwrite an existing memory.

        if key in existing_memories:

            if existing_memories[key] == value:

                reason = "already_saved"

            else:

                reason = "existing_key_conflict"

            skipped.append({
                "key": key,
                "reason": reason
            })

            continue

        # Prevent multiple pending proposals
        # for the same memory key.

        if key in pending_keys:

            skipped.append({
                "key": key,
                "reason": "already_pending"
            })

            continue

        candidates.append({
            "key": key,
            "value": value
        })


    if (
        len(pending_memory_proposals)
        + len(candidates)
        > MAX_PENDING_PROPOSALS
    ):

        raise HTTPException(
            status_code=409,
            detail=(
                "Too many pending memory proposals. "
                "Approve or reject existing proposals."
            )
        )


    proposals = []

    for candidate in candidates:

        proposal_id = secrets.token_urlsafe(32)

        pending_memory_proposals[proposal_id] = {

            "owner": owner,

            "key": candidate["key"],

            "value": candidate["value"],

            "expiresAt": (
                monotonic()
                + MEMORY_PROPOSAL_TTL
            )
        }

        proposals.append({

            "proposalId": proposal_id,

            "key": candidate["key"],

            "value": candidate["value"],

            "status": "pending",

            "expiresInSeconds": (
                MEMORY_PROPOSAL_TTL
            )
        })


    # Extraction and registration do not
    # write anything into the encrypted vault.

    return {

        "proposals": proposals,

        "skipped": skipped,

        "approvalRequired": True
    }


# ==========================================
# AUTHORIZED PROPOSAL LOOKUP
# ==========================================

def get_pending_memory_proposal(
    token,
    proposal_id
):

    require_session(token)

    prune_memory_proposals()

    proposal = pending_memory_proposals.get(
        proposal_id
    )

    if proposal is None:

        raise HTTPException(
            status_code=404,
            detail=(
                "Memory proposal is unavailable "
                "or has expired."
            )
        )

    owner = memory_session_owner(token)

    if not secrets.compare_digest(
        proposal["owner"],
        owner
    ):

        raise HTTPException(
            status_code=404,
            detail="Memory proposal unavailable."
        )

    return proposal


# ==========================================
# APPROVE AND SAVE MEMORY
# ==========================================

def approve_memory_operation(
    token,
    proposal_id
):

    proposal = get_pending_memory_proposal(
        token,
        proposal_id
    )

    key = proposal["key"]

    value = proposal["value"]

    existing_memories = get_secure_memories()


    # Check again immediately before writing.
    # A memory may have been created after
    # the original proposal was generated.

    if key in existing_memories:

        pending_memory_proposals.pop(
            proposal_id,
            None
        )

        raise HTTPException(
            status_code=409,
            detail=(
                "Memory key already exists. "
                "Existing memory was not modified."
            )
        )


    try:

        # Use the existing authenticated
        # encrypted storage mechanism.

        save_secure_memory(
            key,
            value
        )

    except Exception:

        raise HTTPException(
            status_code=500,
            detail="Encrypted memory write failed."
        ) from None


    # Remove approved proposal to prevent replay.

    pending_memory_proposals.pop(
        proposal_id,
        None
    )

    print(
        "[MEMORY] Approved record saved.",
        flush=True
    )

    return {

        "saved": True,

        "key": key,

        "status": "approved"
    }


# ==========================================
# REJECT MEMORY PROPOSAL
# ==========================================

def reject_memory_operation(
    token,
    proposal_id
):

    get_pending_memory_proposal(
        token,
        proposal_id
    )

    pending_memory_proposals.pop(
        proposal_id,
        None
    )

    print(
        "[MEMORY] Proposal rejected.",
        flush=True
    )

    return {

        "rejected": True,

        "status": "rejected"
    }


# ==========================================
# MEMORY PROPOSAL ENDPOINT
# ==========================================

@app.post("/api/memories/propose")
async def memory_propose(
    body: MemoryProposalRequest,

    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    token = get_token(credentials)

    # Authenticate before local extraction.

    await run_database(
        require_session,
        token
    )

    statement = body.statement.strip()

    if not statement:

        raise HTTPException(
            status_code=422,
            detail="Statement cannot be empty."
        )

    try:

        extracted = await asyncio.to_thread(
            run_memory_extraction,
            statement
        )

    except LocalChatBusy:

        raise HTTPException(
            status_code=409,
            detail="Local AI is busy."
        )

    except MemoryExtractionUnavailable:

        raise HTTPException(
            status_code=503,
            detail=(
                "Local memory extraction "
                "service unavailable."
            )
        )


    # Revalidate the session after inference.
    # If the user locked the vault during
    # extraction, proposal registration fails.

    return await run_database(
        register_memory_proposals,
        token,
        extracted
    )


# ==========================================
# MEMORY APPROVAL ENDPOINT
# ==========================================

@app.post("/api/memories/approve")
async def memory_approve(
    body: MemoryDecisionRequest,

    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(

        approve_memory_operation,

        get_token(credentials),

        body.proposalId
    )


# ==========================================
# MEMORY REJECTION ENDPOINT
# ==========================================

@app.post("/api/memories/reject")
async def memory_reject(
    body: MemoryDecisionRequest,

    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    )
):

    return await run_database(

        reject_memory_operation,

        get_token(credentials),

        body.proposalId
    )


# ==========================================
# SECURE VAULT SESSION RECOVERY
# ==========================================

from database_access import verify_database_password


def recover_session_operation(password):

    global session_token, last_failed_attempt

    # Recovery is only needed when the
    # encrypted vault is already unlocked.

    if not is_database_unlocked():

        raise HTTPException(
            status_code=409,
            detail=(
                "Vault is locked. "
                "Use normal authentication."
            )
        )


    # Share the existing authentication
    # rate-limiting mechanism.

    if monotonic() - last_failed_attempt < 2:

        raise HTTPException(
            status_code=429,
            detail=(
                "Please retry authentication shortly."
            )
        )


    # Cryptographically verify the password
    # against the current encrypted vault.

    try:

        verified = verify_database_password(
            password
        )

    except Exception:

        last_failed_attempt = monotonic()

        raise HTTPException(
            status_code=503,
            detail=(
                "Vault verification unavailable."
            )
        ) from None

    finally:

        del password


    # Incorrect passwords must not revoke
    # or replace the existing session.

    if not verified:

        last_failed_attempt = monotonic()

        raise HTTPException(
            status_code=401,
            detail="Incorrect master password."
        )


    # Generate a fresh authenticated token.

    new_token = secrets.token_urlsafe(32)


    # Invalidate pending memory proposals
    # belonging to the previous session.

    pending_memory_proposals.clear()


    # Replace the old authentication token.

    session_token = new_token

    last_failed_attempt = float("-inf")


    print(
        "[SECURITY] Vault session recovered. "
        "Previous token revoked.",
        flush=True
    )


    return {

        "unlocked": True,

        "sessionToken": new_token,

        "testMode": True,

        "recovered": True
    }


# ==========================================
# SESSION RECOVERY ENDPOINT
# ==========================================

@app.post("/api/vault/recover")
async def recover_vault_session(
    body: UnlockRequest
):

    return await run_database(

        recover_session_operation,

        body.password.get_secret_value()
    )

