# The MovieLens tag genome, only to compare with (CC BY-NC: never published, never in the app)
set -e
# The site leaves out its certificate's middle link: fetched from the address the certificate names, and used only if it
# checks out against the machine's own roots
H=files.grouplens.org
openssl s_client -connect $H:443 -servername $H </dev/null 2>/dev/null | openssl x509 > /tmp/leaf.pem
curl -sSf "$(openssl x509 -in /tmp/leaf.pem -noout -ext authorityInfoAccess | sed -n 's/.*CA Issuers - URI://p' | head -1)" -o /tmp/mid.der
openssl x509 -inform der -in /tmp/mid.der -out /tmp/mid.pem 2>/dev/null || cp /tmp/mid.der /tmp/mid.pem
openssl verify -CAfile /etc/ssl/certs/ca-certificates.crt /tmp/mid.pem
cat /etc/ssl/certs/ca-certificates.crt /tmp/mid.pem > /tmp/ca.pem
curl --cacert /tmp/ca.pem -sSfL --retry 3 https://files.grouplens.org/datasets/movielens/ml-25m.zip -o /tmp/g.zip
unzip -q -o -j /tmp/g.zip '*/links.csv' '*/genome-scores.csv' '*/genome-tags.csv' -d /tmp/genome
python - <<'E'
import csv, numpy as np
link = {r['movieId']: int(r['imdbId']) for r in csv.DictReader(open('/tmp/genome/links.csv'))}
raw = {}
for r in list(csv.reader(open('/tmp/genome/genome-scores.csv')))[1:]: raw.setdefault(link[r[0]], []).append(float(r[2]))
np.savez_compressed('genome.npz', ids=np.array(list(raw)), G=np.array(list(raw.values()), np.float16), tags=np.array([r['tag'] for r in csv.DictReader(open('/tmp/genome/genome-tags.csv'))]))
E
