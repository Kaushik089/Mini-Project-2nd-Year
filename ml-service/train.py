import json
from pathlib import Path
import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from preprocess import clean_text

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "complaints.csv"
ARTIFACTS_DIR = BASE_DIR / "artifacts"
METRICS_PATH = BASE_DIR / "metrics.json"


def build_vectorizer():
    return FeatureUnion([
        ("word", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, max_features=5000)),
        ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, max_features=5000)),
    ])


def evaluate(y_true, y_pred):
    acc = accuracy_score(y_true, y_pred)
    precision, recall, f1, _ = precision_recall_fscore_support(
        y_true, y_pred, average="weighted", zero_division=0
    )
    return {
        "accuracy": round(float(acc), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "f1_score": round(float(f1), 4),
    }


def main():
    raw_df = pd.read_csv(DATA_PATH)
    raw_rows = int(len(raw_df))

    df = raw_df.dropna(subset=["text", "department", "priority"]).copy()
    null_dropped = raw_rows - int(len(df))

    df["clean_text"] = df["text"].astype(str).apply(clean_text)
    df = df[df["clean_text"].str.len() > 0].copy()

    before_dedup = int(len(df))
    df = df.drop_duplicates(subset=["clean_text"]).reset_index(drop=True)
    dup_dropped = before_dedup - int(len(df))

    # 1. Department Classifier (balanced across all departments so Medical doesn't dominate priors)
    min_dept_count = min(int(df["department"].value_counts().min()), 100)
    dept_frames = []
    for dept_name, group in df.groupby("department"):
        if len(group) > min_dept_count:
            dept_frames.append(group.sample(n=min_dept_count, random_state=42))
        else:
            dept_frames.append(group)
    dept_df = pd.concat(dept_frames, ignore_index=True)

    X_train, X_test, y_dept_train, y_dept_test = train_test_split(
        dept_df["clean_text"],
        dept_df["department"],
        test_size=0.2,
        random_state=42,
        stratify=dept_df["department"],
    )

    dept_candidates = {
        "logistic_regression": Pipeline([
            ("features", build_vectorizer()),
            ("clf", LogisticRegression(C=3.0, class_weight="balanced", max_iter=1500)),
        ]),
        "calibrated_linear_svc": Pipeline([
            ("features", build_vectorizer()),
            ("clf", CalibratedClassifierCV(LinearSVC(C=1.2, class_weight="balanced"), cv=3)),
        ]),
        "naive_bayes": Pipeline([
            ("features", build_vectorizer()),
            ("clf", MultinomialNB(alpha=0.5)),
        ]),
    }

    dept_results = {}
    best_name = None
    best_f1 = -1.0
    best_dept_model = None
    best_dept_preds = None

    for name, pipe in dept_candidates.items():
        pipe.fit(X_train, y_dept_train)
        preds = pipe.predict(X_test)
        scores = evaluate(y_dept_test, preds)
        dept_results[name] = scores
        if scores["f1_score"] > best_f1:
            best_f1 = scores["f1_score"]
            best_name = name
            best_dept_model = pipe
            best_dept_preds = preds

    dept_report = classification_report(y_dept_test, best_dept_preds, output_dict=True, zero_division=0)
    dept_per_class = {
        label: {
            "precision": round(float(vals["precision"]), 4),
            "recall": round(float(vals["recall"]), 4),
            "f1_score": round(float(vals["f1-score"]), 4),
            "support": int(vals["support"]),
        }
        for label, vals in dept_report.items()
        if isinstance(vals, dict) and label not in ("macro avg", "weighted avg")
    }

    dept_labels = sorted(dept_df["department"].unique().tolist())
    cm = confusion_matrix(y_dept_test, best_dept_preds, labels=dept_labels)
    misclassifications = []
    for i, actual_lbl in enumerate(dept_labels):
        for j, pred_lbl in enumerate(dept_labels):
            if i != j and int(cm[i][j]) > 0:
                misclassifications.append({
                    "actual": actual_lbl,
                    "predicted": pred_lbl,
                    "count": int(cm[i][j]),
                })
    misclassifications.sort(key=lambda x: x["count"], reverse=True)

    # 2. Separate Medical Urgency Classifier (Critical / High / Medium / Low, prioritizing Critical recall)
    med_df = df[df["department"] == "Medical Department"].copy()
    Xm_train, Xm_test, ym_train, ym_test = train_test_split(
        med_df["clean_text"],
        med_df["priority"],
        test_size=0.25,
        random_state=42,
        stratify=med_df["priority"],
    )

    medical_model = Pipeline([
        ("features", build_vectorizer()),
        (
            "clf",
            LogisticRegression(
                C=3.0,
                max_iter=1500,
                class_weight={"Critical": 3.5, "High": 1.5, "Medium": 1.0, "Low": 1.0},
            ),
        ),
    ])
    medical_model.fit(Xm_train, ym_train)
    med_preds = medical_model.predict(Xm_test)
    med_scores = evaluate(ym_test, med_preds)
    med_report = classification_report(ym_test, med_preds, output_dict=True, zero_division=0)

    med_per_class = {
        label: {
            "precision": round(float(vals["precision"]), 4),
            "recall": round(float(vals["recall"]), 4),
            "f1_score": round(float(vals["f1-score"]), 4),
            "support": int(vals["support"]),
        }
        for label, vals in med_report.items()
        if isinstance(vals, dict) and label not in ("macro avg", "weighted avg")
    }

    critical_metrics = med_per_class.get("Critical", {"precision": 0.0, "recall": 0.0, "f1_score": 0.0})
    med_scores["critical_recall"] = critical_metrics["recall"]
    med_scores["critical_precision"] = critical_metrics["precision"]
    med_scores["critical_f1"] = critical_metrics["f1_score"]
    med_scores["test_rows"] = int(len(ym_test))
    med_scores["per_class"] = med_per_class

    # 3. General Non-Medical Priority Classifier (High / Medium / Low)
    gen_df = df[df["department"] != "Medical Department"].copy()
    Xg_train, Xg_test, yg_train, yg_test = train_test_split(
        gen_df["clean_text"],
        gen_df["priority"],
        test_size=0.2,
        random_state=42,
        stratify=gen_df["priority"],
    )

    general_priority_model = Pipeline([
        ("features", build_vectorizer()),
        ("clf", LogisticRegression(C=2.5, class_weight="balanced", max_iter=1500)),
    ])
    general_priority_model.fit(Xg_train, yg_train)
    gen_scores = evaluate(yg_test, general_priority_model.predict(Xg_test))

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_dept_model, ARTIFACTS_DIR / "department_model.joblib")
    joblib.dump(medical_model, ARTIFACTS_DIR / "medical_urgency_model.joblib")
    joblib.dump(general_priority_model, ARTIFACTS_DIR / "general_priority_model.joblib")

    summary = {
        "dataset_audit": {
            "raw_rows": raw_rows,
            "null_rows_dropped": null_dropped,
            "duplicate_rows_dropped": dup_dropped,
            "usable_rows": int(len(df)),
            "data_sources": {str(k): int(v) for k, v in df["source"].value_counts().items()},
            "department_counts": {str(k): int(v) for k, v in df["department"].value_counts().items()},
        },
        "train_test_split": {
            "department": "80/20 stratified",
            "medical_urgency": "75/25 stratified",
            "general_priority": "80/20 stratified",
        },
        "selected_department_model": best_name,
        "department_comparison": dept_results,
        "department_per_class": dept_per_class,
        "department_labels": dept_labels,
        "department_confusion_matrix": cm.tolist(),
        "top_misclassifications": misclassifications[:12],
        "medical_urgency_model": med_scores,
        "general_priority_model": gen_scores,
    }

    METRICS_PATH.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print("Dataset usable rows:", len(df), "| Duplicates dropped:", dup_dropped)
    print("Department comparison:", json.dumps(dept_results, indent=2))
    print(f"Selected department model: {best_name}")
    print("Medical urgency metrics:", json.dumps({k: v for k, v in med_scores.items() if k != "per_class"}, indent=2))
    print("General priority metrics:", json.dumps(gen_scores, indent=2))


if __name__ == "__main__":
    main()
