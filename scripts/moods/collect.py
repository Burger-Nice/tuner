"""What Wikipedia says about each film and series, for the moods (design/ui-v1/browse/SPEC.md).

python collect.py <ratings.json> <picks.json> <out dir>

Wikidata tells which article belongs to an IMDb id, the articles come 50 at a time (CC BY-SA; only numbers made from them
are published, never their text). What is already in the out dir is kept, so a weekly run only asks for what is new or old.
"""
import gzip, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

UA = "title-moods-batch/1.0 (weekly job, one request at a time)"
MIN_VOTES = {"movie": 5000, "series": 3000}
SKIP = re.compile(r"^(cast|voice cast|main cast|references|external links|see also|notes|soundtrack|track listing|home media|episodes?|"
                  r"accolades|awards.*|further reading|bibliography|box office|release|broadcast|ratings|music|international.*|footnotes|citations|sources)$", re.I)


def ask(url, data=None, tries=6):
    for i in range(tries):
        try:
            r = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(r, timeout=90) as f:
                b = f.read()
                return json.loads(gzip.decompress(b) if f.headers.get("Content-Encoding") == "gzip" else b)
        except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError) as e:
            wait = int(getattr(e, "headers", None) and e.headers.get("Retry-After") or 0) or 5 * 2 ** i
            print("again in", wait, "s:", e, flush=True)
            time.sleep(min(wait, 120))
    raise SystemExit("no answer from " + url.split("?")[0])


def articles(ids):
    """IMDb id -> the English article's title"""
    out = {}
    for i in range(0, len(ids), 400):
        q = "SELECT ?i ?t WHERE { VALUES ?i { %s } ?f wdt:P345 ?i. ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t. }" % " ".join('"%s"' % x for x in ids[i:i + 400])
        r = ask("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": q, "format": "json"}).encode())
        for b in r["results"]["bindings"]:
            out.setdefault(b["i"]["value"], b["t"]["value"])
        time.sleep(0.5)
    return out


def plain(w):
    """Wikitext -> { 'lead': …, 'story': …, 'said': … }"""
    w = re.sub(r"<!--.*?-->", "", w, flags=re.S)
    w = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", w, flags=re.S)
    w = re.sub(r"\{\{(?:cvt|nihongo|lang\|[\w-]+)\|([^{}|]*)[^{}]*\}\}", r"\1", w, flags=re.I)
    w = re.sub(r"\{\{(?:quote|blockquote|cquote)\|([^{}]*)\}\}", r"\1", w, flags=re.I)
    for _ in range(8):
        n = re.sub(r"\{\{[^{}]*\}\}|\{\|(?:(?!\{\||\|\}).)*\|\}", "", w, flags=re.S)
        if n == w:
            break
        w = n
    w = re.sub(r"\[\[(?:File|Image|Category):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "", w, flags=re.I)
    w = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", w)
    w = re.sub(r"\[https?:\S*\s?([^\]]*)\]", r"\1", w)
    w = re.sub(r"<[^>]+>|'{2,}|&nbsp;", " ", w)
    out = {"lead": "", "story": "", "said": ""}
    parts = re.split(r"^(={2,4})\s*(.*?)\s*\1\s*$", w, flags=re.M)
    out["lead"] = parts[0]
    top = ""
    for lvl, name, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        if len(lvl) == 2:
            top = name.lower()
        if SKIP.match(name.strip()):
            continue
        if re.search(r"plot|premise|synopsis|summary|story|overview|format", top):
            out["story"] += " " + body
        elif re.search(r"recept|review|critic|response|legacy|themes|analysis|style", top):
            out["said"] += " " + body
    return {k: re.sub(r"\s+", " ", v).strip()[:n] for (k, v), n in zip(out.items(), (1500, 5000, 5000))}


def filed(w):
    """The article's categories ('2010s heist films', 'Films about time travel'): people's own words for what a title is"""
    return sorted({x.strip().replace("_", " ") for x in re.findall(r"\[\[\s*Category\s*:\s*([^|\]]+)", re.sub(r"<!--.*?-->", "", w, flags=re.S), flags=re.I)})


def main():
    ratings, picks, outdir = sys.argv[1:4]
    os.makedirs(outdir, exist_ok=True)
    d, picked = json.load(open(ratings)), json.load(open(picks))
    path = os.path.join(outdir, "texts.json.gz")
    have = json.load(gzip.open(path, "rt")) if os.path.exists(path) else {}
    want = {}
    for kind, rows in (("movie", d["movies"]), ("series", d["series"])):
        mine = set(picked[kind])
        for key, year, r10, votes, g, alt, n in rows:
            if n in mine or (votes >= MIN_VOTES[kind] and year >= 1950 and r10 >= 55):
                want["tt%07d" % n] = dict(kind=kind, key=key, year=year, r=r10, votes=votes, g=[d["genres"][x] for x in g], alt=alt)
    now, month = time.time(), 30 * 86400
    # (a new title's article still grows: read again after a month, for its first two years)
    ids = [i for i in want if i not in have or ("name" in have[i] and "cats" not in have[i]) or (want[i]["year"] >= time.gmtime().tm_year - 1 and now - have[i]["at"] > month)]
    print(len(want), "titles,", len(ids), "to read", flush=True)
    t = articles(ids)
    print(len(t), "have an article", flush=True)
    by = {}
    for i, name in t.items():
        by.setdefault(name, []).append(i)
    names = list(by)
    for i in ids:
        if i not in t:
            have[i] = dict(at=now)
    for i in range(0, len(names), 50):
        r = ask("https://en.wikipedia.org/w/api.php", urllib.parse.urlencode({
            "action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "redirects": 1, "format": "json",
            "formatversion": 2, "maxlag": 5, "titles": "|".join(names[i:i + 50])}).encode())
        if "query" not in r:
            print("skipped a page:", str(r)[:200], flush=True)
            time.sleep(10)
            continue
        back = {x["to"]: x["from"] for x in r["query"].get("redirects", [])}
        for p in r["query"]["pages"]:
            name = p["title"] if p["title"] in by else back.get(p["title"], "")
            if p.get("revisions") and name in by:
                w = p["revisions"][0]["slots"]["main"]["content"]
                for x in by[name]:
                    have[x] = dict(at=now, name=name, cats=filed(w), **plain(w))
        if i % 2000 == 0:
            print(i, "of", len(names), flush=True)
            json.dump(have, gzip.open(path, "wt", 1))
        time.sleep(6)   # (Wikipedia lets a visitor without an account ask 10 times a minute)
    json.dump({k: v for k, v in have.items() if k in want}, gzip.open(path, "wt"))
    json.dump(want, open(os.path.join(outdir, "titles.json"), "w"))
    x = [v for k, v in have.items() if k in want]
    print(len(x), "titles;", sum(1 for v in x if v.get("lead")), "with an article,", sum(1 for v in x if len(v.get("story", "")) > 200), "a story,", sum(1 for v in x if len(v.get("said", "")) > 200), "what critics said")


if __name__ == "__main__":
    main()
