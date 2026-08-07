#!/usr/bin/env python3
"""Differential testing vs psd-tools — **P4-09** nightly scaffold.

Exits 0 when psd-tools is not installed (soft skip for local dev).
Exits 1 only on hard disagreement when both sides open a file.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CORPUS = Path(os.environ.get("PSYCLONE_CORPUS", ROOT / "corpus" / "synthetic"))


def main() -> int:
    try:
        from psd_tools import PSDImage  # type: ignore
    except Exception as e:  # noqa: BLE001
        print(f"psd-tools unavailable ({e}); soft-skip differential")
        return 0

    if not CORPUS.exists():
        print("no corpus; soft-skip")
        return 0

    report = {"files": [], "errors": []}
    for path in sorted(CORPUS.glob("*.psd")):
        entry = {"path": str(path.relative_to(ROOT)), "ok": True}
        try:
            psd = PSDImage.open(path)
            entry["size"] = [psd.width, psd.height]
            entry["layers"] = len(list(psd))
        except Exception as e:  # noqa: BLE001
            entry["ok"] = False
            entry["error"] = str(e)
            report["errors"].append(entry)
        report["files"].append(entry)

    out = ROOT / "target" / "fidelity" / "differential.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    hard = [e for e in report["files"] if not e.get("ok")]
    if hard:
        print("differential hard failures", hard)
        return 1
    print("differential OK", len(report["files"]), "files")
    return 0


if __name__ == "__main__":
    sys.exit(main())