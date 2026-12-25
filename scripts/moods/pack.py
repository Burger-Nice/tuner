"""One file with every title's vectors (lead, story, said), for trying things on another machine: python pack.py <dir> <out>"""
import gzip, json, os, sys
import numpy as np
import embed

d, out = sys.argv[1:3]
titles, (keys, _), vec = json.load(open(d + "/titles.json")), embed.pieces(d), embed.vectors(d)
texts = json.load(gzip.open(os.path.join(d, "texts.json.gz"), "rt"))
dim = len(next(iter(vec.values())))
ids = [i for i in titles if i in keys]
V = np.zeros((len(ids), len(embed.PARTS), dim), np.float16)
for n, i in enumerate(ids):
    for p, (part, _) in enumerate(embed.PARTS):
        l = [vec[k] for k in keys[i].get(part, []) if k in vec]
        if l:
            V[n, p] = np.mean(np.stack(l).astype(np.float32), 0)
info = {i: dict(titles[i], name=texts[i].get("name", "")) for i in ids}
np.savez_compressed(out, ids=np.array(ids), V=V, info=json.dumps(info))
print(V.shape, os.path.getsize(out) // 1000000, "MB")
