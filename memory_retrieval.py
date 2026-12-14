
import math
import ollama

from memory import get_memories

EMBEDDING_MODEL = "all-minilm:l6-v2"


def generate_embeddings(texts):

    response = ollama.embed(
        model=EMBEDDING_MODEL,
        input=texts
    )

    return response["embeddings"]


def cosine_similarity(vector_a, vector_b):

    dot_product = sum(
        a * b for a, b in zip(vector_a, vector_b)
    )

    norm_a = math.sqrt(
        sum(a * a for a in vector_a)
    )

    norm_b = math.sqrt(
        sum(b * b for b in vector_b)
    )

    if norm_a == 0 or norm_b == 0:
        return 0.0

    return dot_product / (norm_a * norm_b)


def retrieve_relevant_memories(
    query,
    top_k=3,
    min_score=0.20
):

    memories = get_memories()

    if not memories:
        return []

    items = list(memories.items())

    memory_texts = [
        f"{key.replace('_', ' ')}: {value}"
        for key, value in items
    ]

    embeddings = generate_embeddings(
        [query] + memory_texts
    )

    query_embedding = embeddings[0]

    results = []

    for index, (key, value) in enumerate(items):

        score = cosine_similarity(
            query_embedding,
            embeddings[index + 1]
        )

        if score >= min_score:

            results.append({
                "key": key,
                "value": value,
                "score": score
            })

    results.sort(
        key=lambda item: item["score"],
        reverse=True
    )

    return results[:top_k]


def get_relevant_context(query):

    results = retrieve_relevant_memories(query)

    if not results:
        return "No relevant saved memories found."

    return "\n".join(
        f"{item['key']}: {item['value']}"
        for item in results
    )
