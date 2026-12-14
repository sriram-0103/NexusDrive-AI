

AVAILABLE_MODELS = {
    "auto": "openrouter/free",
    "nemotron": "nvidia/nemotron-3-ultra-550b-a55b:free",
    "gemma": "google/gemma-4-31b-it:free",
    "ernie": "baidu/ernie-5.5-flash-preview:free",
    "liquid": "liquid/lfm-3-1.7b:free"
}

current_model = "auto"


def list_models():

    print("\n--- AVAILABLE ONLINE MODELS ---")

    for name, model_id in AVAILABLE_MODELS.items():

        status = ""

        if name == current_model:
            status = " [ACTIVE]"

        print(f"{name}: {model_id}{status}")

    print("-------------------------------\n")


def switch_model(name):

    global current_model

    name = name.strip().lower()

    if name not in AVAILABLE_MODELS:

        print("Invalid model selection.")
        print("Use /models to view available models.")

        return False

    previous_model = current_model

    current_model = name

    print("\n[Model Switcher]")
    print("Previous model:", previous_model)
    print("Current model:", current_model)
    print("Model ID:", AVAILABLE_MODELS[current_model])
    print("Local personalized memory remains unchanged.\n")

    return True


def get_active_model():

    return AVAILABLE_MODELS[current_model]
