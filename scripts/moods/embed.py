"""Each title's fingerprint: python embed.py <dir of collect.py>. Three vectors (the lead, the story, what was said about
it) from an open sentence model that runs on the job's own machine. Kept by text, so only new or changed ones are worked out."""
import gzip, hashlib, json, os, sys
import numpy as np
from sentence_transformers import SentenceTransformer

MODEL = "BAAI/bge-small-en-v1.5"
PARTS = (("lead", 1), ("story", 2), ("said", 3))  # (how many 1,600-letter pieces of each are read)


def main():
    d = sys.argv[1]
    texts = json.load(gzip.open(os.path.join(d, "texts.json.gz"), "rt"))
    path = os.path.join(d, "vectors.npz")
    old = {}
    if os.path.exists(path):
        z = np.load(path)
        old = dict(zip(z["keys"].tolist(), z["vecs"]))
    todo, keys = {}, {}
    for i, t in texts.items():
        for part, n in PARTS:
            for c in range(n):
                s = t.get(part, "")[c * 1600:(c + 1) * 1600]
                if len(s) < 60:
                    continue
                k = hashlib.sha1((MODEL + s).encode()).hexdigest()[:16]
                keys.setdefault(i, {}).setdefault(part, []).append(k)
                if k not in old:
                    todo[k] = s
    print(len(todo), "pieces to read", flush=True)
    if todo:
        m = SentenceTransformer(MODEL, device="cpu")
        m.max_seq_length = 384
        ks = list(todo)
        v = m.encode([todo[k] for k in ks], batch_size=64, normalize_embeddings=True, show_progress_bar=False)
        old.update(zip(ks, v.astype(np.float16)))
    used = {k for x in keys.values() for l in x.values() for k in l}
    ks = [k for k in old if k in used]
    np.savez(path, keys=np.array(ks), vecs=np.stack([old[k] for k in ks]))
    json.dump(keys, open(os.path.join(d, "pieces.json"), "w"))


if __name__ == "__main__":
    main()
