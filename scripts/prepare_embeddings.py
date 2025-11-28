#!/usr/bin/env python3
"""
Prepare a browser-friendly embeddings JSON from GloVe 6B (100d).

Usage:
  python scripts/prepare_embeddings.py \
      --glove-txt path/to/glove.6B.100d.txt \
      --top-n 5000 \
      --min-len 3 \
      --out data/embeddings-5k.json

The output format is:
{
  "dim": 100,
  "vocab": [
    {"word": "the", "vector": [0.418, 0.24968, ...] },
    ... (top N words)
  ]
}

Notes:
- You can download GloVe 6B from https://nlp.stanford.edu/projects/glove/
  (extract glove.6B.100d.txt).
- This script keeps the first N lines (top frequency order in GloVe 6B files).
- The produced JSON works directly with the demo pages.
- Filters to keep only words made of letters (Unicode letters only),
  and with length >= min-len (default: 3).
"""
import argparse
import json
import os


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument('--glove-txt', required=True, help='Path to glove.6B.100d.txt')
    p.add_argument('--top-n', type=int, default=5000, help='How many words to keep')
    p.add_argument('--min-len', type=int, default=3, help='Minimum letters per word (letters-only)')
    p.add_argument('--out', required=True, help='Output JSON path')
    return p.parse_args()


def main():
    args = parse_args()
    in_path = args.glove_txt
    out_path = args.out
    top_n = args.top_n

    if not os.path.isfile(in_path):
        raise FileNotFoundError(in_path)

    dim = None
    vocab = []
    with open(in_path, 'r', encoding='utf-8') as f:
        for idx, line in enumerate(f):
            if idx >= top_n:
                break
            parts = line.rstrip().split(' ')
            if len(parts) < 2:
                continue
            word = parts[0]
            vec = [float(x) for x in parts[1:] if x]
            if dim is None:
                dim = len(vec)
            if len(vec) != dim:
                continue
            # Keep only words made exclusively of letters (Unicode) and min length
            if not word.isalpha() or len(word) < args.min_len:
                continue
            vocab.append({"word": word, "vector": vec})

    if dim is None or not vocab:
        raise RuntimeError('Failed to parse embeddings; check the input file format.')

    os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as out_f:
        json.dump({"dim": dim, "vocab": vocab}, out_f)
    print(f'Wrote {len(vocab)} words with dim={dim} to {out_path}')


if __name__ == '__main__':
    main()
