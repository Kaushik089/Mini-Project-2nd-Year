import re


def clean_text(text: str) -> str:
    if not text:
        return ""

    text = text.lower().strip()
    text = text.replace("wi-fi", "wifi").replace("wi fi", "wifi")
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


if __name__ == "__main__":
    samples = [
        "Wi-Fi is not working in Block D!!",
        "Sparking switchboard in Hostel Block B (2nd floor)",
    ]
    for s in samples:
        print(f"{s} -> {clean_text(s)}")
