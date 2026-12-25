"""Each title's fingerprint: python embed.py <dir of collect.py>. Three vectors (the lead, the story, what was said about
it) from an open sentence model that runs on the job's own machine. Kept by text, so only new or changed ones are worked out."""
import glob, gzip, hashlib, json, os, re, sys, time
import numpy as np

MODEL = "BAAI/bge-base-en-v1.5"
PARTS = (("lead", 1), ("story", 2), ("said", 3))  # (how many 1,600-letter pieces of each are read)


def unnamed(t, name):
    """The text without the title and the actors' names, or Knives Out is like whatever else has a knife in it"""
    name = re.sub(r" \(.*?\)$", "", name or "")
    if len(name) > 2:
        t = re.sub(r"(?<!\w)" + re.escape(name) + r"(?!\w)", "this one", t)
    return re.sub(r" \((?:[A-Z][\w.'’-]+ ){1,3}[A-Z][\w.'’-]+\)", "", t)


def pieces(d):
    """title -> part -> the keys of its pieces, and the text of each piece"""
    keys, text = {}, {}
    for i, t in json.load(gzip.open(os.path.join(d, "texts.json.gz"), "rt")).items():
        for part, n in PARTS:
            whole = unnamed(t.get(part, ""), t.get("name"))
            for c in range(n):
                s = whole[c * 1600:(c + 1) * 1600]
                if len(s) >= 60:
                    k = hashlib.sha1((MODEL + s).encode()).hexdigest()[:16]
                    keys.setdefault(i, {}).setdefault(part, []).append(k)
                    text[k] = s
    return keys, text


def vectors(d):
    out = {}
    for f in sorted(glob.glob(os.path.join(d, "vectors*.npz"))):
        z = np.load(f)
        out.update(zip(z["keys"].tolist(), z["vecs"]))
    return out


def save(path, v):
    np.savez(path, keys=np.array(list(v)), vecs=np.stack(list(v.values())).astype(np.float16))


def share(d):
    """python embed.py <dir> share: how many machines the new pieces need, as the workflow's list of them ('[]': nothing new)"""
    _, text = pieces(d)
    have = vectors(d)
    n = sum(1 for k in text if k not in have)
    print(json.dumps(list(range(min(16, -(-n // 6000))))))


def tidy(d):
    """python embed.py <dir> tidy: one vectors.npz with what is still in use"""
    _, text = pieces(d)
    v = {k: x for k, x in vectors(d).items() if k in text}
    for f in glob.glob(os.path.join(d, "vectors*.npz")):
        os.remove(f)
    save(os.path.join(d, "vectors.npz"), v)
    print(len(v), "of", len(text), "pieces have their fingerprint")
    if len(v) < 0.98 * len(text):
        raise SystemExit("too many are missing")


def main():
    """python embed.py <dir> [this part, of how many]: a first run shares the work between machines (each keeps its own vectors-*.npz)"""
    if sys.argv[2:] in (["share"], ["tidy"]):
        return {"share": share, "tidy": tidy}[sys.argv[2]](sys.argv[1])
    d, me, of = sys.argv[1], int((sys.argv + [0, 0])[2]), int((sys.argv + [0, 0])[3]) or 1
    _, text = pieces(d)
    have, new = vectors(d), {}
    todo = sorted((k for k in text if k not in have and int(k, 16) % of == me), key=lambda k: len(text[k]))
    print(len(text), "pieces,", len(todo), "to read here", flush=True)
    if not todo:
        return
    from sentence_transformers import SentenceTransformer
    m = SentenceTransformer(MODEL, device="cpu")
    m.max_seq_length = 384
    t0 = time.time()
    for a in range(0, len(todo), 2048):
        ks = todo[a:a + 2048]
        new.update(zip(ks, m.encode([text[k] for k in ks], batch_size=32, normalize_embeddings=True, show_progress_bar=False)))
        save(os.path.join(d, f"vectors-{int(t0)}-{me}.npz"), new)
        print(a + len(ks), "read,", round(time.time() - t0), "s", flush=True)


if __name__ == "__main__":
    main()
