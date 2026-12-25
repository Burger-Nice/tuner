# The MovieLens tag genome, only to compare with (CC BY-NC: never published, never in the app)
curl -sSfL --retry 3 https://files.grouplens.org/datasets/movielens/ml-25m.zip -o /tmp/g.zip
unzip -q -o -j /tmp/g.zip '*/links.csv' '*/genome-scores.csv' '*/genome-tags.csv' -d /tmp/genome
python - <<'E'
import csv, numpy as np
link = {r['movieId']: int(r['imdbId']) for r in csv.DictReader(open('/tmp/genome/links.csv'))}
raw = {}
for r in list(csv.reader(open('/tmp/genome/genome-scores.csv')))[1:]: raw.setdefault(link[r[0]], []).append(float(r[2]))
np.savez_compressed('genome.npz', ids=np.array(list(raw)), G=np.array(list(raw.values()), np.float16), tags=np.array([r['tag'] for r in csv.DictReader(open('/tmp/genome/genome-tags.csv'))]))
E
