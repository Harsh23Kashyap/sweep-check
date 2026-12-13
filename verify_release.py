import hashlib
import json
from pathlib import Path
root=Path(__file__).parent
for name,digest in json.loads((root/'EVIDENCE_SEAL.json').read_text()).items():
    assert hashlib.sha256((root/name).read_bytes()).hexdigest()==digest,name
expected={name:json.loads((root/path).read_text()) for name,path in [('records','results/first/records.json'),('summary','results/first/summary.json'),('cohort','inputs/cohort.json')]}
assert json.loads((root/'website/study.json').read_text())==expected
actual={str(p.relative_to(root/'website')):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((root/'website').rglob('*')) if p.is_file()}
assert actual==json.loads((root/'WEBSITE_RELEASE.json').read_text())
print('9 science seals, complete saved projection and all runtime hashes verified')
