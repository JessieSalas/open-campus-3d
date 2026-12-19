"""Check every distributed byte against SHA256SUMS. No network or dependencies."""
import hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
manifest=root/'SHA256SUMS'
count=total=0
errors=[]
for line in manifest.read_text(encoding='utf-8').splitlines():
    digest,name=line.split('  ',1)
    path=root/name
    if not path.resolve().is_relative_to(root) or not path.is_file() or path.is_symlink():
        errors.append('Missing or unexpected file '+name)
        continue
    sha=hashlib.sha256()
    with path.open('rb') as stream:
        while data:=stream.read(1<<20):
            sha.update(data)
            total+=len(data)
    if sha.hexdigest()!=digest:
        errors.append('Mismatch '+name)
    count+=1
if errors:
    raise SystemExit('\n'.join(errors))
print(f'Verified {count} files and {total:,} bytes against SHA256SUMS')
