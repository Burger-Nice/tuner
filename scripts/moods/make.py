"""titles.json, what the app reads (app/tv/js/alike.js): the moods' lists, how much of each mood a title has, and the
titles most like it (design/ui-v1/browse/SPEC.md, "How Rapt knows a mood").

python make.py <pack.py's file> <picks.json> <names.json> <out>

A mood is learned from the films picked for it by hand (scripts/moods.txt) and the answers checked since (checked.txt); a
title gets in when the model is sure. Documentaries, Short and good and Hidden gems follow a rule first."""
import base64, json, os, re, sys, time, warnings
import numpy as np
from sklearn.linear_model import LogisticRegression

warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ("movie", "series")
NEAR = 20
SURE = 0.5          # the score a new title needs (the blind check on this one: SPEC)
STRICT = {"movie feel": 1.0, "movie mind": 0.7, "series feel": 0.7, "series dark": 0.7, "series who": 0.7}
RATED = {"movie": 60, "series": 68}      # what the app would still put in front of someone
VOTES = {"movie": 8000, "series": 4000}
MOST = {"movie": 400, "series": 250}     # titles in a mood
NOW = time.gmtime().tm_year
NOT_A_KIND = re.compile(r"direct|produc|shot (in|at|on)|filmed|scores? by|screenplay|written by|-language|distribut|studio|pictures|entertainment|award|winn|winner|"
                        r"imax|dolby|3d films|warner|universal|paramount|columbia|disney|netflix|amazon|hulu|hbo|bbc|itv|channel|network|abc |nbc|cbs|fox|sky |"
                        r"debut|endings|premi|cancel|syndicat|television (series )?by|films by|series by|box office|razzie|registry|cinematography|edited|lgbtq-related films|"
                        r"mgm|metro-goldwyn|miramax|lionsgate|a24|criterion|two-part|multi-camera|single-camera|foreign films|works by|albums|soundtrack|articles|wikipedia", re.I)
PLACES = r"(american|british|english|canadian|australian|french|german|italian|spanish|japanese|south korean|korean|indian|chinese|hong kong|irish|swedish|danish|norwegian|finnish|turkish|mexican|brazilian|russian|polish|dutch|belgian|new zealand|hindi|tamil|telugu|malayalam|united states|taiwanese|thai|israeli|iranian|argentine|czech|hungarian|austrian|icelandic)"


def kinds_of(cats):
    """'2010s American heist films' -> 'heist films'; what says who made it, where and when is left out"""
    out = set()
    for c in cats:
        if NOT_A_KIND.search(c):
            continue
        c = re.sub(r"^(early |mid-|late )?\d{4}s?[- ]*(century)?\s*", "", c.lower())
        for _ in range(3):
            c = re.sub(r"^" + PLACES + r"[- ]", "", c)
            c = re.sub(r"^\d{4}s\s+", "", c)
        c = re.sub(r"\b(television|tv) (series|shows?|programs?|programmes?)\b", "films", c)
        if c not in ("films", "", "film") and not re.fullmatch(r"(films|series|shows)? ?(from|in) .*|.*\b\d{4}\b.*", c):
            out.add(c)
    return out


def unit(X):
    return X / np.linalg.norm(X, axis=1, keepdims=True).clip(1e-6)


class Kind:
    """A kind's titles as numbers"""

    def __init__(self, kind, z, info, genres):
        ids = [i for i in z["ids"].tolist()]
        at = np.array([n for n, i in enumerate(ids) if info[i]["kind"] == kind])
        self.kind, self.ids, V = kind, [ids[n] for n in at], z["V"][at].astype(np.float32)
        T = [info[i] for i in self.ids]
        self.T, self.pos = T, {i: n for n, i in enumerate(self.ids)}
        self.r, self.votes, self.year = (np.array([t[k] for t in T], np.float32) for k in ("r", "votes", "year"))
        self.G = np.array([[g in t["g"] for g in genres] for t in T], np.float32)
        n = len(T)
        B = np.stack([np.ones(n), self.r / 100, np.log10(self.votes), (self.year - 2000) / 20, ((self.year - 2000) / 20) ** 2], 1).astype(np.float32)
        self.has = np.linalg.norm(V, axis=2) > 0
        self.X, self.flat = [], []       # each part as it is; and with fame, rating and age taken out (two hits aren't alike for being hits)
        for p in range(V.shape[1]):
            x, h = V[:, p].copy(), self.has[:, p]
            x[h] -= x[h].mean(0)
            f = x.copy()
            f[h] -= B[h] @ np.linalg.lstsq(B[h], f[h], rcond=None)[0]
            self.X.append(unit(x) * h[:, None]); self.flat.append(unit(f) * h[:, None])
        # the articles' categories: people's own words for what it is, the rarer the more they say
        k = [kinds_of(t.get("cats") or []) for t in T]
        count = {}
        for s in k:
            for c in s:
                count[c] = count.get(c, 0) + 1
        voc = {c: j for j, c in enumerate(sorted(c for c, m in count.items() if 3 <= m <= 0.25 * n))}
        C = np.zeros((n, len(voc)), np.float32)
        for i, s in enumerate(k):
            for c in s:
                if c in voc:
                    C[i, voc[c]] = np.log(n / count[c])
        self.voc, self.C, self.nc = voc, unit(C), (C > 0).sum(1)
        if len(voc) > 64:                # (the same in 96 numbers, for the moods' models)
            _, S, Vt = np.linalg.svd(self.C.T @ self.C, hermitian=True)
            self.Cs = unit(self.C @ Vt[:96].T) * (self.nc > 0)[:, None]
        else:
            self.Cs = np.zeros((n, 1), np.float32)
        num = np.stack([(self.r / 10 - 7) * .15, (np.log10(self.votes) - 4.5) * .15, (self.year - 2005) / 20 * .15], 1)
        self.F = np.hstack([self.X[0], self.X[1], self.X[2] * 1.3, self.Cs * 1.0, self.G * .35, num]).astype(np.float32)


def checked():
    out, m = {}, None
    for l in open(os.path.join(HERE, "checked.txt")):
        if l.startswith("## "):
            m = out.setdefault(l[3:].strip(), {})
        elif l[:2] in ("+ ", "- "):
            m[l.split()[1]] = l[0] == "+"
    return out


def learn(K, hand, lab, extra_no=()):
    """Every title's score for a mood. What nobody checked counts as a weak no."""
    y, w = np.zeros(len(K.ids)), np.full(len(K.ids), .03)
    for i in hand:
        if i in K.pos:
            y[K.pos[i]], w[K.pos[i]] = 1, 1
    for i, v in lab.items():
        if i in K.pos:
            y[K.pos[i]], w[K.pos[i]] = v, 1
    ww = w.copy()
    ww[y == 1] *= ww[y == 0].sum() / ww[y == 1].sum() * .5
    m = LogisticRegression(C=1, max_iter=400).fit(K.F, y, sample_weight=ww)
    return m.decision_function(K.F), y, w


SMALL = set("the a an of and in to on for at part chapter movie film with my is it from ii iii iv vs".split())


def words(s):
    return [w for w in re.sub(r"[^\w ]", " ", re.sub(r"\(.*?\)", "", s).lower()).split() if w not in SMALL and not w.isdigit()]


def same_series(A, B):
    """Two of one series of films, by their names"""
    if not A or not B:
        return False
    if A[0] == B[0] and (len(A[0]) > 4 or A[:2] == B[:2]):
        return True
    s = set(A) & set(B)
    return len(s) >= 2 and len(s) >= min(len(set(A)), len(set(B)))


def alike(K, S, family, names, wm=.3, wg=.25, wc=.6, wq=.035, wy=.05, spread=.25):
    """-> for each title a function: the NEAR titles most like it, not more than two of its own series, not all the same"""
    P = [(K.flat[0], 1.0), (K.flat[1], 1.0), (K.flat[2], .7)]
    W = [K.has[:, p] * w for p, (_, w) in enumerate(P)]
    S = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), .3)
    g = unit(K.G * np.sqrt(np.log(len(K.ids) / K.G.sum(0).clip(1))))
    q = np.clip(K.r / 10 - (6.3 if K.kind == "movie" else 7.2), -2, 1.7) + .5 * np.clip(np.log10(K.votes) - 4.3, -1, 1.5)
    ok = (K.r >= (56 if K.kind == "movie" else 64)) & (sum(W) > 1)
    w3 = [words(x) for x in names]

    def text(a, b):
        num, den = 0, 1e-6
        for (X, _), w in zip(P, W):
            both = w[a] * w[b]
            num, den = num + (X[a] @ X[b].T) * both, den + both
        return num / den

    def one(j):
        s = text(slice(None), j) + wm * (S @ S[j]) + wg * (g @ g[j]) + wq * q - wy * np.abs(K.year - K.year[j]) / 20
        if K.nc[j]:
            s = s + wc * (K.C @ K.C[j])
        # nothing for grown-ups under a film for the children, and not much the other way round
        s = s - .35 * np.maximum(0, family[j] - family - .25) - .17 * np.maximum(0, family - family[j] - .6)
        s[~ok] = -9; s[j] = -9
        c = np.argpartition(-s, 90)[:90]
        c = c[np.argsort(-s[c])]
        out, own, close = [], 0, np.zeros(len(c))
        free = s[c] > -5
        while len(out) < NEAR and free.any():
            b = int(np.argmax(np.where(free, s[c] - spread * close, -99)))
            free[b] = False
            x = c[b]
            if same_series(w3[x], w3[j]):
                if own >= 2:
                    continue
                own += 1
            elif any(same_series(w3[x], w3[o]) for o in out):
                continue
            out.append(int(x))
            close = np.maximum(close, np.array([float(v) for v in text(c, x)]))
        return out
    return one


def build(pack, picks, names, only=None):
    z = np.load(pack)
    info = json.loads(str(z["info"]))
    genres = sorted({g for t in info.values() for g in t["g"]})
    lab, tt = checked(), lambda n: "tt%07d" % n
    KS = {k: Kind(k, z, info, genres) for k in KINDS}
    name = lambda i: names.get(str(int(i[2:])), [re.sub(r" \(.*", "", info[i]["name"]), 0])
    out = {"v": 1, "at": int(time.time() * 1000), "genres": genres}
    for kind, K in KS.items():
        hand = {m: [tt(n) for n in l] for m, l in picks["moods"][kind].items()}
        fit = (K.r >= RATED[kind]) & (K.votes >= VOTES[kind]) & (K.has.sum(1) >= 2)
        prob, moods, scores = {}, {}, {}
        for m, l in hand.items():
            sure = {i for i in l if i in K.pos}
            if m == "quick":     # (a rule: under an hour and forty, and good)
                mins = np.array([name(i)[1] for i in K.ids])
                order = K.r / 10 + .4 * np.log10(K.votes)
                new = (mins >= 60) & (mins <= 98) & (K.r >= 74) & (K.votes >= 25000) & fit & (K.G[:, genres.index("Documentary")] == 0)
            else:
                s, y, w = learn(K, l, lab.get(kind + " " + m, {}))
                scores[m], order = s, s
                new = (s >= STRICT.get(kind + " " + m, SURE)) & fit
                if m == "real":
                    new &= (K.G[:, genres.index("Documentary")] == 1) & (K.r >= 74)
                elif m == "gem":  # (a rule first: very good, few have seen it, not new; then only what is like the ones picked)
                    new = (s >= SURE) & fit & (K.r >= (72 if kind == "movie" else 76)) & (K.r <= 84) & (K.votes <= 70000) & (K.year <= NOW - 2) & K.has[:, 2]
                else:
                    prob[m] = 1 / (1 + np.exp(-1.3 * s))
            no = {i for i, v in lab.get(kind + " " + m, {}).items() if not v}
            yes = {i for i, v in lab.get(kind + " " + m, {}).items() if v and i in K.pos and fit[K.pos[i]]}
            got = (sure | yes | {K.ids[n] for n in np.where(new)[0]}) - (no - sure)
            order = {i: (2 if i in sure else 0) + float(order[K.pos[i]]) for i in got}
            moods[m] = sorted(got, key=lambda i: -order[i])[:max(MOST[kind], len(sure))]
        S = np.stack(list(prob.values()), 1).astype(np.float32)
        # the other kind's moods too (a film can be a whodunnit)
        o = KS[KINDS[1 - KINDS.index(kind)]]
        d = K.F.shape[1]
        cross = []
        if o.F.shape[1] == d:
            for m in ("who", "world", "anime", "dark", "edge", "mind", "epic", "date", "scary"):
                l = picks["moods"][o.kind].get(m)
                if l:
                    X = np.hstack(o.X[:3]); Y = np.hstack(K.X[:3])
                    y = np.zeros(len(o.ids)); w = np.full(len(o.ids), .03)
                    for i, v in {**{tt(n): True for n in l}, **lab.get(o.kind + " " + m, {})}.items():
                        if i in o.pos:
                            y[o.pos[i]], w[o.pos[i]] = v, 1
                    w[y == 1] *= w[y == 0].sum() / w[y == 1].sum() * .5
                    c = LogisticRegression(C=1, max_iter=400).fit(X, y, sample_weight=w)
                    cross.append(1 / (1 + np.exp(-1.3 * c.decision_function(Y))))
        SS = np.hstack([S] + [np.stack(cross, 1).astype(np.float32)] if cross else [S])
        near = alike(K, SS, prob["family"], [info[i]["name"] for i in K.ids])
        if only:
            yield kind, K, moods, scores, near, prob
            continue
        N = np.full((len(K.ids), NEAR), 65535, np.uint16)
        for j in range(len(K.ids)):
            l = near(j)
            N[j, :len(l)] = l
        hands = {tt(int(n)): x for n, x in picks["names"][kind].items()}
        out[kind] = {
            "t": [[int(i[2:]), hands.get(i, name(i)[0]), int(K.year[n]), int(K.r[n]), [j for j in range(len(genres)) if K.G[n, j]]] for n, i in enumerate(K.ids)],
            "keys": list(prob), "k": NEAR, "near": base64.b64encode(N.astype("<u2").tobytes()).decode(),
            "feel": base64.b64encode((S * 255).round().astype(np.uint8).tobytes()).decode(),
            "moods": {m: [K.pos[i] for i in l] for m, l in moods.items()},
        }
        print(kind, len(K.ids), "titles;", ", ".join(f"{m} {len(l)}" for m, l in moods.items()), flush=True)
    if not only:
        yield out


# What has to be true before a new file replaces last week's: every mood long enough, and films everyone can place in theirs
KNOWN = [("movie", "laugh", 829482, 1), ("movie", "scary", 1457767, 1), ("movie", "date", 332280, 1), ("movie", "epic", 1160419, 1), ("movie", "gem", 1160419, 0),
         ("movie", "gem", 3521164, 0), ("movie", "family", 3521164, 1), ("movie", "laugh", 114369, 0), ("movie", "feel", 114369, 0), ("movie", "family", 114369, 0),
         ("series", "laugh", 386676, 1), ("series", "dark", 903747, 1), ("series", "anime", 903747, 0), ("series", "world", 944947, 1), ("series", "family", 944947, 0)]


def wrong(d):
    out = [f"{k} {m}: only {len(l)}" for k in KINDS for m, l in d[k]["moods"].items() if len(l) < 60]
    for k, m, n, there in KNOWN:
        t = [i for i, x in enumerate(d[k]["t"]) if x[0] == n]
        if t and (t[0] in d[k]["moods"][m]) != bool(there):
            out.append(f"{k} {m}: {d[k]['t'][t[0]][1]} {'is missing' if there else 'is in it'}")
    if len(d["movie"]["t"]) < 12000 or len(d["series"]["t"]) < 4000:
        out.append("too few titles")
    return out


if __name__ == "__main__":
    pack, picks, names, dest = sys.argv[1:5]
    d = next(build(pack, json.load(open(picks)), json.load(open(names))))
    bad = wrong(d)
    if bad:
        raise SystemExit("not published: " + "; ".join(bad))
    json.dump(d, open(dest, "w"), ensure_ascii=False, separators=(",", ":"))
    print(os.path.getsize(dest) // 1000, "kB")
