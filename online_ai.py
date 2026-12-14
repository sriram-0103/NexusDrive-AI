
import os
import requests

from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

API_URL = "https://openrouter.ai/api/v1/chat/completions"

DEFAULT_MODEL = "openrouter/free"


def ask_online_ai(question, model=DEFAULT_MODEL):

    api_key = os.getenv("OPENROUTER_API_KEY")

    if not api_key:
        raise ValueError("OpenRouter API key is missing.")

    response = requests.post(
        API_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        },
        json={
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": question
                }
            ],
            "max_tokens": 500
        },
        timeout=90
    )

    if response.status_code == 429:

        try:
            error = response.json().get("error", {})
            metadata = error.get("metadata") or {}

            print("\nRate limit reached.")
            print("Reason:", error.get("message"))
            print("Limit source:", metadata.get("limit_source"))
            print("Provider:", metadata.get("provider_name"))
            print("Retry after:", response.headers.get(
                "Retry-After",
                metadata.get("retry_after_seconds", "Not specified")
            ))

        except ValueError:
            print("Rate limit reached.")

        raise RuntimeError(
            "Online AI is temporarily rate limited."
        )

    response.raise_for_status()

    data = response.json()

    answer = data["choices"][0]["message"]["content"]

    if not answer:
        raise ValueError("The online model returned no text.")

    return {
        "model": data.get("model", model),
        "answer": answer
    }


if __name__ == "__main__":

    print("=" * 45)
    print("NEXUSDRIVE AI - ONLINE INTELLIGENCE TEST")
    print("=" * 45)

    print("\nConnecting to OpenRouter...")

    try:

        result = ask_online_ai(
            "Say hello to NexusDrive AI in one sentence."
        )

        print("\nConnection successful!")
        print("Online model:", result["model"])
        print("Response:", result["answer"])

    except Exception as error:

        print("Connection failed:", error)
