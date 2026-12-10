#!/usr/bin/env python3
"""Embed site-ai/index/chunks.jsonl and insert the vectors into the
jonathanmccallum-posts Vectorize index, via the custom.cloudflare
credential (surrogate — the real token never appears here).

Usage: python3 embed-and-insert.py [--dry-run]
"""
import json
import os
import sys
from pathlib import Path

# cf.py lives in the maintainer's connector folder, next to this repo:
# <workspace>/custom-connectors/custom.cloudflare/bin. Resolve it
# relative to this script, never a hardcoded home path.
sys.path.insert(
    0,
    str(Path(__file__).resolve().parents[3] / "custom-connectors" / "custom.cloudflare" / "bin"),
)
from cf import call  # noqa: E402

ACCOUNT_ID = os.environ.get("CF_ACCOUNT_ID")
if not ACCOUNT_ID:
    raise SystemExit("Set CF_ACCOUNT_ID (Cloudflare account id) before running.")
INDEX_NAME = "jonathanmccallum-posts"
EMBED_MODEL = "@cf/baai/bge-m3"
CHUNKS_FILE = Path(__file__).resolve().parent.parent / "index" / "chunks.jsonl"


def main():
    dry_run = "--dry-run" in sys.argv
    chunks = [json.loads(line) for line in CHUNKS_FILE.read_text().splitlines() if line.strip()]
    print(f"chunks to index: {len(chunks)}")
    if dry_run:
        print("Dry run — no API calls made.")
        return 0
    # bge-m3 has a 60k-token context window; 230 chunks at once is ~96k
    # tokens and fails with HTTP 413. Embed in small batches of 20, like
    # the .mjs version, and insert in batches of 100. (50-chunk batches
    # also failed: the API's token estimate for one 50-chunk batch came
    # back at 90k tokens, far above the words in it, so keep batches small.)
    embedded = 0
    for i in range(0, len(chunks), 20):
        batch = chunks[i:i + 20]
        result = call("POST", f"/accounts/{ACCOUNT_ID}/ai/run/{EMBED_MODEL}",
                      body={"text": [c["text"] for c in batch]})
        vectors = result["result"]["data"]
        assert len(vectors) == len(batch), f"expected {len(batch)} embeddings, got {len(vectors)}"
        payload = {"vectors": [
            {"id": c["id"], "values": v, "metadata": {**c.get("metadata", {}), "text": c["text"]}}
            for c, v in zip(batch, vectors)
        ]}
        for k in range(0, len(payload["vectors"]), 100):
            call("POST", f"/accounts/{ACCOUNT_ID}/vectorize/v2/indexes/{INDEX_NAME}/insert",
                 body={"vectors": payload["vectors"][k:k + 100]})
        embedded += len(batch)
        print(f"embedded + inserted {embedded}/{len(chunks)}")
    print(f"Done. {len(chunks)} chunks live in the \"{INDEX_NAME}\" index.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
