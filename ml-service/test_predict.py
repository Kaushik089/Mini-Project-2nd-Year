from app import PredictRequest, health, metrics, predict

TEST_CASES = [
    ("Unconsious student", "Student fainted and brething weakly near hostel gate", "", False, "Medical Department", "Critical"),
    ("High faver in Hostel B", "Student has 103F fever and severe stomach pain", "", False, "Medical Department", "High"),
    ("Minor cut on finger", "Need sterile bandage and dressing for minor scrape", "", False, "Medical Department", "Medium"),
    ("Medical certificate", "Requesting routine medical fitness certificate for sports", "", False, "Medical Department", "Low"),
    ("Emergency medical help", "Need help in room 105", "", True, "Medical Department", "Critical"),
    ("Wify down in Block D", "Intenet router not wrking since morning", "", False, "IT Department", "High"),
    ("Sparking switchboard", "Live wire sparking near Academic Block staircase", "", False, "Electrical Department", "High"),
    ("Pipe burst near canteen", "Water pipe burst flooding corridor", "", False, "Civil Department", "High"),
    ("Elavator stuck", "Lift stopped working on 3rd floor Block B", "", False, "Mechanical Department", "High"),
    ("Bus tire punctured", "Shuttle bus stuck near gate 2 with flat tire", "", False, "Transport Department", "High"),
    ("Missing ML textbook", "Reference book unavailable in library shelf", "", False, "Library Department", "Medium"),
    ("Wobbly hostel table", "Study table in hostel room 308 needs repair", "Hostel Block B", False, "Hostel Department", "Low"),
    ("Wobbly hostel table", "Study table in classroom needs repair", "Academic Block 1", False, "Maintenance Department", None),
    ("Broken bench leg", "Notice board frame and classroom chair loose", "", False, "Maintenance Department", None),
    ("Unclean washroom", "2nd floor washrom dirty with garbage overflowing", "", False, "Sanitation & Cleanliness", "High"),
    ("Fights in clg", "Two student groups fighting near college canteen", "", False, "Security Department", "High"),
    ("Unknown person in clg", "Stranger without ID entered Academic Block 2", "", False, "Security Department", "High"),
    ("fire", "", "", False, "Fire Department", "High"),
    ("unconsicous", "", "", False, "Medical Department", "Critical"),
    ("unwell", "", "", False, "Medical Department", "Medium"),
    ("ac not working", "", "", False, "Maintenance Department", "Medium"),
    ("periods in girl", "", "", False, "Medical Department", None),
    ("sanitary pads needed", "", "", False, "Medical Department", None),
    ("Sanitary pad disposal bin overflowing in washroom", "", "", False, "Sanitation & Cleanliness", None),
    ("Sparkling water bottle in office", "", "", False, "Civil Department", "Medium"),
    ("Firewall blocking erp portal", "", "", False, "IT Department", None),
]


def main():
    status = health()
    assert status["ok"] is True, "Health check failed"

    m = metrics()
    assert "medical_urgency_model" in m, "Metrics missing medical_urgency_model"

    for title, desc, loc, is_emg, exp_dept, exp_pri in TEST_CASES:
        res = predict(PredictRequest(title=title, description=desc, location=loc, is_emergency=is_emg))
        print(
            f"[{title} | loc={loc or '-'}] -> {res.department} ({res.category_confidence}, {res.classification_source}) "
            f"| {res.priority} ({res.priority_confidence}, {res.priority_source})"
        )
        assert res.department == exp_dept, f"{title}: expected {exp_dept}, got {res.department}"
        if exp_pri is not None and exp_pri in ("Critical", "High", "Low", "Medium"):
            assert res.priority == exp_pri, f"{title}: expected {exp_pri}, got {res.priority}"

    # Verify unrelated gibberish/non-medical input does not falsely trigger Critical Medical
    non_med = predict(PredictRequest(title="my feelings were hurt"))
    assert non_med.priority != "Critical", f"Unexpected Critical priority for non-medical input: {non_med}"

    print(f"All {len(TEST_CASES) + 1} v2 ML smoke tests passed.")


if __name__ == "__main__":
    main()
