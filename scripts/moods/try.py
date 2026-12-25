"""How well can a title's mood be worked out? python try.py <dir> <picks.json> [genome dir]: hides a fifth of the hand-picked
titles at a time and asks for them back."""
import csv, json, sys
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

d, picks = sys.argv[1], json.load(open(sys.argv[2]))
titles, pieces = json.load(open(d + "/titles.json")), json.load(open(d + "/pieces.json"))
z = np.load(d + "/vectors.npz")
vec = dict(zip(z["keys"].tolist(), z["vecs"].astype(np.float32)))
GEN = sorted({g for t in titles.values() for g in t["g"]})
DIM = next(iter(vec.values())).shape[0]


def fp(i):
    p = pieces.get(i, {})
    out = []
    for part in ("lead", "story", "said"):
        l = [vec[k] for k in p.get(part, [])]
        out.append(np.mean(l, 0) if l else np.zeros(DIM, np.float32))
    return np.concatenate(out)


def facts(i):
    t = titles[i]
    return np.array([g in t["g"] for g in GEN] + [t["r"] / 10 - 7, np.log10(t["votes"]) - 4.5, (t["year"] - 2000) / 20], np.float32)


genome = {}
if len(sys.argv) > 3:
    g = sys.argv[3]
    link = {r["movieId"]: "tt%07d" % int(r["imdbId"]) for r in csv.DictReader(open(g + "/links.csv"))}
    raw = {}
    for r in csv.reader(open(g + "/genome-scores.csv")):
        if r[0] in link:
            raw.setdefault(link[r[0]], []).append(float(r[2]))
    genome = {k: np.array(v, np.float32) for k, v in raw.items() if len(v) == 1128}
    print("genome:", len(genome), "films")


def scores(X, y, C):
    out = np.zeros(len(y))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(X, y):
        s = StandardScaler().fit(X[a])
        out[b] = LogisticRegression(C=C, class_weight="balanced", max_iter=400).fit(s.transform(X[a]), y[a]).decision_function(s.transform(X[b]))
    return out


for kind in ("movie", "series"):
    ids = [i for i, t in titles.items() if t["kind"] == kind and pieces.get(i, {}).get("lead")]
    V, F = np.stack([fp(i) for i in ids]), np.stack([facts(i) for i in ids])
    allp = {("tt%07d" % n) for m in picks["moods"][kind].values() for n in m}
    print(f"\n==== {kind}: {len(ids)} titles with an article, {len([i for i in ids if i in allp])} of {len(allp)} picks")
    G = np.array([i in genome for i in ids])
    for mood, l in picks["moods"][kind].items():
        if mood in ("gem", "quick"):
            continue
        mine = {"tt%07d" % n for n in l}
        y = np.array([i in mine for i in ids])
        P = np.array([i in allp for i in ids])  # (against the other moods' picks: titles somebody looked at)
        res, best = [], None
        for name, X, C in (("facts", F, 0.1), ("text", V, 0.003), ("both", np.hstack([V, F * 1.0]), 0.003)):
            s = scores(X, y, C)
            res.append(f"{name} AUC {roc_auc_score(y[P], s[P]):.3f} AP {average_precision_score(y[P], s[P]):.2f}")
            best = s
        if genome and kind == "movie":
            q = G & P
            GX = np.stack([genome[i] for i in np.array(ids)[q]])
            s2 = scores(GX, y[q], 0.003)
            both = np.zeros(len(ids)); both[P] = scores(np.hstack([V, F])[P], y[P], 0.003)
            res.append(f"| on the genome's {q.sum()}: genome AP {average_precision_score(y[q], s2):.2f}, ours {average_precision_score(y[q], both[q]):.2f}")
        print(f"\n## {kind} {mood}: {y.sum()} picks. " + " · ".join(res))
        nm = lambda i: f"{titles[i]['key']} {titles[i]['year']}"
        order = np.argsort(-best)
        print("  not picked, scored highest:", "; ".join(nm(ids[j]) for j in [j for j in order if not y[j] and titles[ids[j]]["r"] >= 65][:40]))
        print("  new ones:", "; ".join(f"{nm(ids[j])[:-5]} {best[j]:.1f}" for j in [j for j in order if not y[j] and titles[ids[j]]["year"] >= 2024 and titles[ids[j]]["r"] >= 62][:30]))
        print("  picks scored lowest:", "; ".join(nm(ids[j]) for j in [j for j in order[::-1] if y[j]][:8]))
        for cut in (0, 1, 2, 3):
            print(f"  over {cut}: {np.mean(best[y] > cut):.0%} of the picks found, {np.sum(best[~y] > cut)} others in", end=";")
        print(flush=True)
