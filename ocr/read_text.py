"""CLI for the same extractor used by the local review screen."""
import argparse
import json
from pathlib import Path
from extractor import BASE, extract_document


def main():
    parser = argparse.ArgumentParser(description="Extract a printed mock PDF page or image to an editable draft.")
    parser.add_argument("image", nargs="?", type=Path, default=BASE / "sample.png")
    parser.add_argument("--layout", choices=("detect", "auto", "block", "table"), default="detect")
    parser.add_argument("--page", type=int, default=1, help="One-based PDF page (default: 1).")
    parser.add_argument("--output-dir", type=Path, default=BASE)
    args = parser.parse_args()
    try:
        draft = extract_document(args.image.read_bytes(), layout=args.layout, page=args.page)
        args.output_dir.mkdir(parents=True, exist_ok=True)
        (args.output_dir / "extracted_text.txt").write_text(draft["rawText"], encoding="utf-8")
        fields = {key: item["value"] for key, item in draft["fields"].items()}
        if "source" in draft:
            fields["source"] = draft["source"]
        if "medicines" in draft:
            fields["medicines"] = [{key: item["value"] for key, item in row.items()} for row in draft["medicines"]]
        for filename, value in (("extracted_fields.json", fields), ("extraction_draft.json", draft)):
            (args.output_dir / filename).write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding="utf-8")
        print(draft["rawText"])
        for issue in draft["issues"]:
            print("Needs review:", issue["message"])
        print("Draft saved. Verify values against the image before confirming.")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"OCR failed: {exc}\n")


if __name__ == "__main__":
    main()
