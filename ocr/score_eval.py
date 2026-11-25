"""Score untouched extraction drafts against the fixed 20-document answer key."""
import argparse
import csv
import hashlib
import itertools
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path
import time
import unicodedata

from extractor import BASE, extract_document

CRITICAL = {"strength", "dose", "frequency", "duration"}


def norm(value):
    # Case/whitespace only: digits, punctuation and unit symbols remain significant.
    if value is None:
        return ""
    return " ".join(unicodedata.normalize("NFC", str(value)).casefold().split())


def align(expected, actual):
    """One-to-one name matching; reject weak matches, never match by dose."""
    scores = [[SequenceMatcher(None, norm(e["name"]), norm(a.get("name", {}).get("value"))).ratio()
               for a in actual] for e in expected]
    # This pack has at most three rows; enumerate assignments including missing rows.
    best, best_score = None, -1
    for choice in itertools.product(range(-1, len(actual)), repeat=len(expected)):
        assigned = [i for i in choice if i >= 0]
        if len(set(assigned)) != len(assigned):
            continue
        if any(j >= 0 and scores[i][j] < .65 for i, j in enumerate(choice)):
            continue
        score = sum(scores[i][j] for i, j in enumerate(choice) if j >= 0)
        if score > best_score:
            best, best_score = choice, score
    return list(best or []), scores


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = BASE / "printed-english-eval-20"
    key_bytes = (root / "expected-fields.json").read_bytes()
    records = json.loads(key_bytes)
    if args.output.exists():
        parser.error("Choose a new output directory; evaluation results are immutable.")
    args.output.mkdir(parents=True)
    (args.output / "drafts").mkdir()
    detail, documents, alignment = [], [], []
    per_field, per_layout, per_area = defaultdict(Counter), defaultdict(Counter), defaultdict(Counter)
    totals = Counter()

    def compare(expected, actual, *, record, area, row=None, actual_row=None, issues=()):
        for key, answer in expected.items():
            raw = actual.get(key, {}).get("value")
            if not norm(answer):
                status = "unexpected" if norm(raw) else "blank"
            else:
                status = "correct" if norm(raw) == norm(answer) else "missing" if not norm(raw) else "incorrect"
            applicable = any(
                (issue.get("row") == actual_row and actual_row is not None and issue.get("field") in (key, "dosage"))
                or (area == "header" and issue.get("row") is None and issue.get("field") == key)
                for issue in issues
                if issue.get("code") not in ("notes_review",)
            )
            entry = dict(file=record["file"], layout=record["documentType"], area=area,
                         expected_row="" if row is None else row + 1,
                         extracted_row="" if actual_row is None else actual_row + 1,
                         field=key, expected=answer, actual=raw, status=status,
                         critical=key in CRITICAL, flagged=applicable)
            detail.append(entry)
            totals[status] += 1
            per_field[f"{area}.{key}"][status] += 1
            per_layout[record["documentType"]][status] += 1
            per_area[area][status] += 1
            if key in CRITICAL and norm(answer):
                totals["critical_" + status] += 1
                if status == "incorrect" and not applicable:
                    totals["unflagged_critical_errors"] += 1

    for record in records:
        path = root / record["file"]
        began = time.perf_counter()
        try:
            draft = extract_document(path.read_bytes())
            failure = None
        except Exception as exc:
            draft = {"fields": {}, "medicines": [], "issues": [], "documentType": "failed"}
            failure = f"{type(exc).__name__}: {exc}"
        duration = round((time.perf_counter() - began) * 1000)
        (args.output / "drafts" / (path.stem + ".json")).write_text(
            json.dumps(draft, indent=2, ensure_ascii=False), encoding="utf-8")
        compare(record["fields"], draft["fields"], record=record, area="header", issues=draft["issues"])
        expected, actual = record["medicines"], draft.get("medicines", [])
        pairing, similarities = align(expected, actual)
        used = set()
        for i, j in enumerate(pairing):
            if j >= 0:
                used.add(j)
            alignment.append(dict(file=record["file"], expected_row=i+1,
                expected_name=expected[i]["name"], extracted_row=j+1 if j >= 0 else "",
                extracted_name=actual[j]["name"]["value"] if j >= 0 else "",
                similarity=round(similarities[i][j], 4) if j >= 0 else 0))
            compare(expected[i], actual[j] if j >= 0 else {}, record=record, area="medicine",
                    row=i, actual_row=j if j >= 0 else None, issues=draft["issues"])
        totals["expected_rows"] += len(expected)
        totals["extracted_rows"] += len(actual)
        totals["matched_rows"] += len(used)
        documents.append(dict(file=record["file"], expected_layout=record["documentType"],
            actual_layout=draft["documentType"], expected_rows=len(expected), extracted_rows=len(actual),
            matched_rows=len(used), elapsed_ms=duration, error=failure,
            image_sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        print(record["file"], draft["documentType"], f"rows {len(used)}/{len(expected)}", flush=True)

    def ratio(counts, prefix=""):
        correct = counts[prefix+"correct"]
        denominator = sum(counts[prefix+s] for s in ("correct", "missing", "incorrect"))
        return dict(correct=correct, expected_nonempty=denominator,
                    percent=round(100*correct/denominator, 2) if denominator else None)

    summary = dict(
        timestamp_utc=datetime.now(timezone.utc).isoformat(),
        answer_key_sha256=hashlib.sha256(key_bytes).hexdigest(),
        source_sha256={p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in
                      (BASE/"extractor.py", BASE/"prescription_fields.py", BASE/"prescription_notes.py", BASE/"prescription_table.py")},
        documents=documents, totals=dict(totals), field_accuracy=ratio(totals),
        critical_accuracy=ratio(totals, "critical_"),
        by_layout={k: {**ratio(v), **dict(v)} for k, v in per_layout.items()},
        by_area={k: {**ratio(v), **dict(v)} for k, v in per_area.items()},
        by_field={k: {**ratio(v), **dict(v)} for k, v in per_field.items()},
        method="Exact comparison after NFC/case/whitespace normalization only. Answer key unchanged. Newly added unannotated fields excluded. Row alignment uses one-to-one name similarity >=0.65; see alignment.csv for audit. Warnings on the same medicine row or field count as flagged, except general review messages.",
    )
    (args.output / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    for name, rows in (("field-results.csv", detail), ("alignment.csv", alignment), ("document-results.csv", documents)):
        with (args.output / name).open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    a, c = summary["field_accuracy"], summary["critical_accuracy"]
    critical_misses = [r for r in detail if r["critical"] and r["status"] == "missing"]
    summary["critical_missing_unflagged"] = sum(not r["flagged"] for r in critical_misses)
    summary["unflagged_incorrect_full_instructions"] = sum(
        r["area"] == "medicine" and r["field"] == "dosage" and r["status"] == "incorrect" and not r["flagged"]
        for r in detail)
    (args.output / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    text = [
        "# CareGuide: 20 printed English mock prescriptions",
        "", f"Run: {summary['timestamp_utc']}", "",
        f"- Field accuracy: {a['correct']}/{a['expected_nonempty']} ({a['percent']}%).",
        f"- Critical field accuracy: {c['correct']}/{c['expected_nonempty']} ({c['percent']}%).",
        f"- Medicine rows matched: {totals['matched_rows']}/{totals['expected_rows']}; extracted rows: {totals['extracted_rows']}.",
        f"- Incorrect populated critical values without an applicable warning: {totals['unflagged_critical_errors']}.",
        f"- Unexpectedly populated annotated blanks: {totals['unexpected']}.",
        f"- Missing critical field values: {len(critical_misses)}; unflagged: {summary['critical_missing_unflagged']}.",
        f"- Incorrect full-instruction fields without a warning: {summary['unflagged_incorrect_full_instructions']}.",
        "", "| Layout | Correct / expected fields | Accuracy |", "|---|---:|---:|",
        *[f"| {k} | {v['correct']}/{v['expected_nonempty']} | {v['percent']}% |" for k,v in summary["by_layout"].items()],
        "", "## Scoring method", summary["method"], "",
        "## Limits", "These are synthetic clean English PNGs generated for this app. No claim about real-world prescriptions, handwriting, scans, PDF extraction, clinical correctness or newly added unannotated fields follows from this score.",
        "Raw drafts and per-field outcomes are retained. No predictions or answers were corrected during this run.",
    ]
    (args.output / "REPORT.md").write_text("\n".join(text)+"\n", encoding="utf-8")
    print(json.dumps({k:summary[k] for k in ("field_accuracy","critical_accuracy","totals")}), flush=True)


if __name__ == "__main__":
    main()
