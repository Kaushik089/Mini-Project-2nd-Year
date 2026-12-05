import re

TYPO_MAP = {
    "wi-fi": "wifi",
    "wi fi": "wifi",
    "wify": "wifi",
    "wifii": "wifi",
    "intenet": "internet",
    "internt": "internet",
    "electrcity": "electricity",
    "electic": "electric",
    "sparkng": "sparking",
    "hostle": "hostel",
    "libary": "library",
    "librry": "library",
    "unconsious": "unconscious",
    "unconcious": "unconscious",
    "unconsicous": "unconscious",
    "unconscous": "unconscious",
    "unconshus": "unconscious",
    "brething": "breathing",
    "breathng": "breathing",
    "bleading": "bleeding",
    "bleedng": "bleeding",
    "faver": "fever",
    "faintng": "fainting",
    "dizzynes": "dizziness",
    "dizzyness": "dizziness",
    "ambulence": "ambulance",
    "medicne": "medicine",
    "plumbng": "plumbing",
    "elavator": "elevator",
    "elevater": "elevator",
    "vehcle": "vehicle",
    "maintanance": "maintenance",
    "maintenence": "maintenance",
    "mainternance": "maintenance",
    "washrom": "washroom",
    "wrking": "working",
    "securty": "security",
    "strangr": "stranger",
    "intrudr": "intruder",
    "harrassment": "harassment",
    "airconditioner": "air conditioner",
    "a/c": "ac",
}


def clean_text(text: str) -> str:
    if not text:
        return ""

    text = text.lower().strip()
    text = re.sub(r"\bclg\b", "college", text)
    for wrong, right in TYPO_MAP.items():
        text = text.replace(wrong, right)

    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


if __name__ == "__main__":
    samples = [
        "Wify not wrking in computer lab!!",
        "Unconsious student brething weakly near hostle",
    ]
    for s in samples:
        print(f"{s} -> {clean_text(s)}")
