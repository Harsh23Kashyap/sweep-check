import json
from pathlib import Path
root=Path(__file__).parent
projection={name:json.loads((root/path).read_text()) for name,path in [('records','results/first/records.json'),('summary','results/first/summary.json'),('cohort','inputs/cohort.json')]}
(root/'website/study.json').write_text(json.dumps(projection,separators=(',',':'))+'\n')
