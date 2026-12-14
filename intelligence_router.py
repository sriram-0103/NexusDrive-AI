
import re


def decide_intelligence(question):

    text = question.lower().strip()

    complex_patterns = [
        r"\b(write|generate|develop|implement)\b.*\b(code|program|application|algorithm|api)\b",
        r"\b(debug|troubleshoot|optimize)\b",
        r"\b(system architecture|technical architecture)\b",
        r"\b(research paper|literature survey)\b",
        r"\b(detailed analysis|complex reasoning)\b",
        r"\b(compare|evaluate|analyse|analyze)\b",
        r"\b(step.by.step implementation)\b"
    ]

    for pattern in complex_patterns:

        if re.search(pattern, text):

            return {
                "route": "online",
                "reason": (
                    "This task may benefit from "
                    "advanced online intelligence."
                )
            }

    return {
        "route": "local",
        "reason": (
            "This task can be attempted "
            "using local intelligence."
        )
    }


# Independent router testing

if __name__ == "__main__":

    test_questions = [
        "What is my project name?",
        "Who are my team members?",
        "What is artificial intelligence?",
        "Write a Python program for a REST API.",
        "Design a system architecture.",
        "Analyze the performance of this algorithm."
    ]

    for question in test_questions:

        result = decide_intelligence(question)

        print("\nQuestion:", question)
        print("Selected route:", result["route"])
        print("Reason:", result["reason"])
