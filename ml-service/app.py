import json
import re
from pathlib import Path
import joblib
from fastapi import FastAPI
from pydantic import BaseModel, Field

from preprocess import clean_text

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
METRICS_PATH = BASE_DIR / "metrics.json"

DEPARTMENT_CONFIDENCE_FLOOR = 0.25
KEYWORD_OVERRIDE_THRESHOLD = 0.45
CRITICAL_PROB_BOOST_THRESHOLD = 0.24

CRITICAL_MEDICAL_KEYWORDS = (
    "unconscious",
    "unconsicous",
    "unconcious",
    "not waking",
    "not breathing",
    "breathing difficulty",
    "severe breathing",
    "asthma attack",
    "heavy bleeding",
    "bleading",
    "severe bleeding",
    "vomiting blood",
    "chest pain",
    "cardiac",
    "seizure",
    "epileptic",
    "fainted",
    "collapsed",
    "fracture",
    "broken collarbone",
    "choking",
    "head injury",
    "anaphylactic",
    "throat swelling",
    "snake bite",
    "electric shock burn",
    "electrocuted",
    "ambulance",
)

HIGH_MEDICAL_KEYWORDS = (
    "high fever",
    "103f",
    "104 degree",
    "severe pain",
    "significant injury",
    "deep cut",
    "stitches",
    "food poisoning",
    "dog scratch",
    "rabies",
    "blurred vision",
    "x-ray",
)

HIGH_GENERAL_KEYWORDS = (
    "spark",
    "sparking",
    "short circuit",
    "live wire",
    "live wires",
    "fire",
    "smoke",
    "electric shock",
    "burst",
    "flood",
    "flooding",
    "sewage",
    "no water",
    "stuck inside",
    "jammed from inside",
    "broken glass",
    "emergency",
    "urgent",
    "fight",
    "fights",
    "fighting",
    "unknown person",
    "stranger",
    "intruder",
    "outsider",
    "trespass",
    "trespassing",
    "assault",
    "ragging",
    "harassment",
    "stolen",
    "theft",
)

SANITATION_DISPOSAL_HINTS = ("bin", "disposal", "overflowing", "garbage", "trash", "washroom", "toilet")

FALLBACK_KEYWORDS = [
    ("Medical Department", (
        "medical", "doctor", "clinic", "infirmary", "ambulance", "unconscious", "fainted",
        "bleeding", "breathing", "asthma", "seizure", "chest pain", "fracture", "fever",
        "injury", "burn", "first aid", "pain", "unwell", "sick", "feeling sick",
        "not feeling well", "dizzy", "dizziness", "nausea", "headache", "vomit",
        "vomiting", "weakness", "ill", "period", "periods", "menstrual", "cramps",
        "sanitary pad", "sanitary pads",
    )),
    ("Fire Department", ("fire", "smoke", "flames", "burning", "fire alarm", "fire extinguisher", "smoke detector", "gas leak")),
    ("Security Department", ("security", "fight", "fights", "fighting", "unknown person", "outsider", "intruder", "stranger", "trespass", "trespassing", "ragging", "harassment", "theft", "stolen", "cctv", "guard", "quarrel", "assault")),
    ("IT Department", ("wifi", "internet", "router", "network", "lan", "dns", "erp", "server", "ethernet", "computer", "firewall")),
    ("Electrical Department", ("electric", "electricity", "spark", "sparking", "short circuit", "switchboard", "power", "fan", "light", "wire", "mcb", "bulb", "floodlight")),
    ("Civil Department", ("water", "pipe", "tap", "leak", "leaking", "leakage", "drain", "sewage", "flush", "roof", "plaster")),
    ("Mechanical Department", ("lift", "elevator", "compressor", "lathe", "boiler", "generator", "pump", "motor")),
    ("Transport Department", ("bus", "shuttle", "parking", "driver", "tire", "route", "vehicle")),
    ("Library Department", ("library", "book", "books", "opac", "reading hall", "barcode", "journal")),
    ("Hostel Department", ("hostel", "dorm", "almirah", "mattress", "mess", "warden", "bunk bed")),
    ("Sanitation & Cleanliness", ("clean", "garbage", "trash", "dirty", "smell", "washroom", "toilet", "dust", "mosquito")),
    ("Maintenance Department", ("ac", "air conditioner", "air conditioning", "tile", "tiles", "chair", "bench", "desk", "door", "window", "podium", "whiteboard", "lock", "hinge", "classroom")),
]

app = FastAPI(title="ResolveNow ML Service", version="2.0.0")

department_model = None
medical_urgency_model = None
general_priority_model = None


def load_models():
    global department_model, medical_urgency_model, general_priority_model
    if department_model is None:
        department_model = joblib.load(ARTIFACTS_DIR / "department_model.joblib")
    if medical_urgency_model is None:
        medical_urgency_model = joblib.load(ARTIFACTS_DIR / "medical_urgency_model.joblib")
    if general_priority_model is None:
        general_priority_model = joblib.load(ARTIFACTS_DIR / "general_priority_model.joblib")


class PredictRequest(BaseModel):
    title: str = Field(..., min_length=1)
    description: str = Field(default="")
    location: str = Field(default="")
    is_emergency: bool = Field(default=False)


class PredictResponse(BaseModel):
    department: str
    category: str
    category_confidence: float
    classification_source: str
    department_confident: bool
    priority: str
    priority_confidence: float
    priority_source: str


def has_keyword(cleaned_text: str, word: str) -> bool:
    return bool(re.search(rf"\b{re.escape(word)}\b", cleaned_text))


def any_keyword(cleaned_text: str, words) -> bool:
    return any(has_keyword(cleaned_text, word) for word in words)


def match_fallback_keyword(cleaned_text: str):
    if (
        any_keyword(cleaned_text, ("sanitary pad", "sanitary pads", "period", "periods", "menstrual"))
        and not any_keyword(cleaned_text, SANITATION_DISPOSAL_HINTS)
    ):
        return "Medical Department"

    for dept, words in FALLBACK_KEYWORDS:
        if any_keyword(cleaned_text, words):
            return dept
    return None


def fallback_department(cleaned_text: str) -> str:
    return match_fallback_keyword(cleaned_text) or "Maintenance Department"


def classify_medical_urgency(cleaned_text: str):
    if any_keyword(cleaned_text, CRITICAL_MEDICAL_KEYWORDS):
        return "Critical", 0.96, "rule_override"

    probs = medical_urgency_model.predict_proba([cleaned_text])[0]
    classes = [str(c) for c in medical_urgency_model.classes_]
    prob_map = {cls: float(prob) for cls, prob in zip(classes, probs)}

    # Prioritize recall for Critical medical cases
    if prob_map.get("Critical", 0.0) >= CRITICAL_PROB_BOOST_THRESHOLD:
        return "Critical", round(max(prob_map["Critical"], 0.65), 4), "ml"

    if any_keyword(cleaned_text, HIGH_MEDICAL_KEYWORDS):
        return "High", round(max(prob_map.get("High", 0.0), 0.85), 4), "rule_override"

    best_idx = int(probs.argmax())
    return classes[best_idx], round(float(probs[best_idx]), 4), "ml"


def classify_general_priority(cleaned_text: str):
    if any_keyword(cleaned_text, HIGH_GENERAL_KEYWORDS):
        return "High", 0.92, "rule_override"

    probs = general_priority_model.predict_proba([cleaned_text])[0]
    best_idx = int(probs.argmax())
    return str(general_priority_model.classes_[best_idx]), round(float(probs[best_idx]), 4), "ml"


@app.on_event("startup")
def on_startup():
    load_models()


@app.get("/health")
def health():
    load_models()
    return {"ok": True, "service": "resolvenow-ml", "version": "2.0.0"}


@app.get("/metrics")
def metrics():
    if METRICS_PATH.exists():
        return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return {"error": "metrics.json not found; run train.py first"}


def apply_location_signal(department: str, dept_conf: float, cleaned_text: str, loc_cleaned: str):
    if not loc_cleaned:
        return department

    is_residential = bool(re.search(r"\b(hostel|wing)\b", loc_cleaned))
    is_academic = bool(re.search(r"\bacademic\b", loc_cleaned))

    residential_fixtures = (
        "table", "chair", "bed", "mattress", "almirah", "cupboard", "curtain",
        "door", "latch", "lock", "window", "mirror", "fan", "room", "wardrobe",
    )
    specific_non_hostel = (
        "wifi", "internet", "router", "fire", "smoke", "fight", "unknown person",
        "intruder", "medical", "fever", "unconscious", "pipe", "water", "drain",
        "clean", "garbage", "dirty", "washroom", "ac", "air conditioner",
    )

    if is_residential and any_keyword(cleaned_text, residential_fixtures):
        if not any_keyword(cleaned_text, specific_non_hostel):
            if dept_conf < 0.75 or department in ("Maintenance Department", "Electrical Department"):
                return "Hostel Department"

    if is_academic and department == "Hostel Department":
        if any_keyword(cleaned_text, ("fan", "light", "bulb", "switch", "switchboard", "power", "socket")):
            return "Electrical Department"
        return "Maintenance Department"

    return department


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest):
    load_models()
    raw_combined = f"{payload.title} {payload.description}".strip()
    cleaned = clean_text(raw_combined)
    loc_cleaned = clean_text(payload.location)

    if payload.is_emergency:
        return PredictResponse(
            department="Medical Department",
            category="Medical Department",
            category_confidence=1.0,
            classification_source="user_emergency",
            department_confident=True,
            priority="Critical",
            priority_confidence=1.0,
            priority_source="user_emergency",
        )

    dept_probs = department_model.predict_proba([cleaned])[0]
    dept_classes = [str(c) for c in department_model.classes_]
    dept_idx = int(dept_probs.argmax())
    department = dept_classes[dept_idx]
    dept_conf = round(float(dept_probs[dept_idx]), 4)
    classification_source = "ml"
    dept_confident = True

    is_crit_med = any_keyword(cleaned, CRITICAL_MEDICAL_KEYWORDS)
    is_direct_sanitary_need = (
        any_keyword(cleaned, ("sanitary pad", "sanitary pads"))
        and not any_keyword(cleaned, SANITATION_DISPOSAL_HINTS)
    )

    if is_crit_med:
        department = "Medical Department"
        dept_conf = max(dept_conf, 0.92)
    elif is_direct_sanitary_need and dept_conf < 0.65:
        department = "Medical Department"
        classification_source = "fallback"
        dept_confident = False
        dept_conf = max(round(float(dept_probs[dept_classes.index("Medical Department")]), 4), 0.55)
    elif dept_conf < KEYWORD_OVERRIDE_THRESHOLD:
        matched_dept = match_fallback_keyword(cleaned)
        if matched_dept:
            department = matched_dept
            classification_source = "fallback"
            dept_confident = False
            if department in dept_classes:
                dept_conf = round(max(float(dept_probs[dept_classes.index(department)]), 0.55), 4)
        else:
            department = "Maintenance Department"
            classification_source = "fallback"
            dept_confident = False
            if department in dept_classes:
                dept_conf = round(float(dept_probs[dept_classes.index(department)]), 4)

    if not is_crit_med:
        department = apply_location_signal(department, dept_conf, cleaned, loc_cleaned)

    if department == "Medical Department":
        priority, pri_conf, pri_source = classify_medical_urgency(cleaned)
    else:
        priority, pri_conf, pri_source = classify_general_priority(cleaned)

    return PredictResponse(
        department=department,
        category=department,
        category_confidence=dept_conf,
        classification_source=classification_source,
        department_confident=dept_confident,
        priority=priority,
        priority_confidence=pri_conf,
        priority_source=pri_source,
    )
