#!/usr/bin/env python3
"""
Convert fastText .vec (e.g., cc.fr.300.vec or wiki.fr.vec) to a browser-friendly JSON
keeping only the top-N entries.

Usage (examples):
  python scripts/prepare_fasttext_vec.py \
      --vec D:\path\to\cc.fr.300.vec \
      --top-n 5000 \
      --out data/embeddings-fr-5k.json

  # Works with gzipped files as well
  python scripts/prepare_fasttext_vec.py \
      --vec D:\path\to\cc.fr.300.vec.gz \
      --top-n 5000 \
      --out data/embeddings-fr-5k.json

Output JSON format (compatible with the demo pages):
{
  "dim": 300,
  "vocab": [ {"word": "bonjour", "vector": [ ... 300 floats ... ]}, ... ]
}

Notes:
- The first line of .vec usually contains: "num_words dim" (header). This script skips it.
- Words are kept in their original form; the web app lowercases keys on load.
"""
import argparse
import json
import os
import gzip
from typing import Tuple


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument('--vec', required=True, help='Path to fastText .vec or .vec.gz')
    p.add_argument('--top-n', type=int, default=5000, help='How many words to keep')
    p.add_argument('--min-len', type=int, default=3, help='Minimum letters per word (letters-only)')
    p.add_argument('--out', required=True, help='Output JSON path')
    return p.parse_args()


def _open_text(path: str):
    if path.endswith('.gz'):
        return gzip.open(path, 'rt', encoding='utf-8', errors='ignore')
    return open(path, 'r', encoding='utf-8', errors='ignore')


def _maybe_header(line: str) -> Tuple[bool, int]:
    """Return (is_header, dim_if_known)."""
    parts = line.strip().split()
    if len(parts) == 2:
        try:
            int(parts[0])
            dim = int(parts[1])
            return True, dim
        except Exception:
            return False, 0
    return False, 0


def main():
    args = parse_args()
    in_path = args.vec
    out_path = args.out
    top_n = args.top_n

    if not os.path.isfile(in_path):
        raise FileNotFoundError(in_path)

    dim = None
    vocab = []

    with _open_text(in_path) as f:
        first = f.readline()
        if not first:
            raise RuntimeError('Empty .vec file')
        is_header, dim_hdr = _maybe_header(first)
        if is_header:
            dim = dim_hdr
        else:
            # first line is a word vector row
            parts = first.rstrip().split(' ')
            if len(parts) < 2:
                raise RuntimeError('Malformed first line in .vec file')
            word = parts[0]
            vec = [float(x) for x in parts[1:] if x]
            dim = len(vec)
            if len(vec) != dim:
                raise RuntimeError('Inconsistent dimension in first line')
            # Keep only words made exclusively of letters (Unicode) and min length
            if word.isalpha() and len(word) >= args.min_len:
                vocab.append({"word": word, "vector": vec})

        for line in f:
            if len(vocab) >= top_n:
                break
            parts = line.rstrip().split(' ')
            if len(parts) < 2:
                continue
            word = parts[0]
            try:
                vec = [float(x) for x in parts[1:] if x]
            except ValueError:
                # Skip malformed rows
                continue
            if dim is None:
                dim = len(vec)
            if len(vec) != dim:
                continue
            if word.isalpha() and len(word) >= args.min_len:
                vocab.append({"word": word, "vector": vec})

    if dim is None or not vocab:
        raise RuntimeError('Failed to parse any vectors; check the input file format.')

    os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as out_f:
        json.dump({"dim": dim, "vocab": vocab}, out_f)
    print(f'Wrote {len(vocab)} words with dim={dim} to {out_path}')


if __name__ == '__main__':
    main()
