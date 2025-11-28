import argparse
import json
import os
import re
import sys

def load_embeddings(path):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    dim = int(data.get("dim", 0))
    vocab = data.get("vocab", [])
    if dim <= 0 or not isinstance(vocab, list) or len(vocab) == 0:
        raise ValueError("Fichier d'embeddings invalide")
    words = []
    vectors = []
    pattern = re.compile(r'^[a-z]+$')
    for item in vocab:
        w = item.get("word")
        v = item.get("vector")
        if (
            isinstance(w, str)
            and pattern.fullmatch(w) is not None
            and isinstance(v, list)
            and len(v) == dim
        ):
            words.append(w)
            # stocke en float (pas besoin de numpy)
            vectors.append([float(x) for x in v])
    return words, vectors

def iter_negative_pairs(words, vectors):
    n = len(words)
    for i in range(n):
        if i%100 == 0 :
            print(f"en train de tester avec {words[i]}")
        vi = vectors[i]
        for j in range(i + 1, n):
            vj = vectors[j]
            dp = sum(a * b for a, b in zip(vi, vj))
            if dp < 0:
                yield i, j, dp

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", default=os.path.join("data", "embeddings-5k.json"))
    parser.add_argument("--out")
    args = parser.parse_args()

    words, vectors = load_embeddings(args.file)

    if args.out:
        out_path = args.out
    else:
        base = os.path.splitext(os.path.basename(args.file))[0]
        out_dir = os.path.dirname(args.file) or "."
        out_path = os.path.join(out_dir, f"{base}-ps-negatifs.txt")

    found_any = False
    with open(out_path, "w", encoding="utf-8") as out_f:
        for i, j, dp in iter_negative_pairs(words, vectors):
            found_any = True
            line = f"{words[i]}(Mot {i}) . {words[j]}(Mot {j})= {dp}"
            print(line)
            out_f.write(line + "\n")
            out_f.flush()

    if not found_any:
        print("Aucune paire avec produit scalaire négatif trouvée.")
        sys.exit(1)

if __name__ == "__main__":
    main()
