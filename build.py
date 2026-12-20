"""Build the offline edition and portable GLBs from four pinned archives."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
BASE = 'https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/'
SITES = ('Berkeley', 'UCLA', 'Stanford')
sys.path.insert(0, str(ROOT / 'common'))


def verify(path, digest):
    with path.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != digest:
            raise ValueError(f'Checksum mismatch for {path}. Move the file aside before retrying.')


def fetch(folder, name, digest):
    target = folder / name
    if not target.exists():
        folder.mkdir(exist_ok=True, parents=True)
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            temp = Path(tmp) / name
            print('Downloading', name, flush=True)
            with urlopen(BASE + name, timeout=120) as src, temp.open('wb') as dst:
                shutil.copyfileobj(src, dst)
            verify(temp, digest)
            temp.replace(target)
    verify(target, digest)
    print('Verified', name, flush=True)


def compile_scene(site, src, out):
    from page import build
    from export import make
    name = site.lower()
    if name == 'stanford':
        from hoover import add_tower
        add_tower(src)
    models = out / 'Models'
    world = out / 'Worlds' / (site + '.html')
    glb = models / (site + '.glb')
    labels = src / 'origin.json'
    if labels.exists():
        provenance = json.loads(labels.read_bytes())
        materials = {n for n, _ in json.loads((src / 'mesh.json').read_bytes())}
        if set(provenance.values()) - {'photo', 'inferred'} or provenance.keys() - materials:
            raise ValueError(f'Unrecognized provenance in {site}')
        shutil.copyfile(labels, models / (site + '-origins.json'))
    build(name, src, world, lights=ROOT / 'project' / name)
    make(src, glb, site, (src / 'credits.md').read_text(encoding='utf-8'))
    if (src / 'field.ply').exists():
        shutil.copyfile(src / 'field.ply', models / (site + '-detail.ply'))
    paths = [json.loads((src / 'settings.json').read_bytes())]
    while (src / f'route{len(paths)+1}.json').is_file():
        paths.append(json.loads((src / f'route{len(paths)+1}-settings.json').read_bytes()))
    meta = dict(title=site, world=world.stat().st_size, model=glb.stat().st_size, paths=paths)
    (models / (site + '-walks.json')).write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets', type=Path, default=ROOT / 'downloads', help='Existing ZIPs or cache destination')
    parser.add_argument('--offline', action='store_true', help='Require all archives locally')
    parser.add_argument('--check', action='store_true', help='Only verify the input archives')
    parser.add_argument('--output', type=Path, default=ROOT / 'out', help='New directory for the edition')
    args = parser.parse_args()
    inputs, target = args.assets.resolve(), args.output.resolve()
    for name, digest in json.loads((ROOT / 'archives.json').read_bytes()).items():
        if args.offline and not (inputs / name).is_file():
            parser.error('Missing archive ' + name)
        fetch(inputs, name, digest)
    if args.check:
        return
    if target.exists():
        parser.error('Output exists. Choose a new directory with --output.')
    os.chdir(ROOT)
    target.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as scratch:
        tmp = Path(scratch)
        out = tmp / 'out'
        shutil.copytree(ROOT / 'edition', out)
        (out / 'Worlds').mkdir()
        robots = out / 'Robots'
        robots.mkdir()
        kit = inputs / 'Robot-Models.zip'
        shutil.copyfile(kit, robots / kit.name)
        with ZipFile(kit) as z:
            for name in ('Robot-Workbench.html', 'NOTICE.md', 'LICENSE', 'UNITREE-LICENSE.txt',
                         'PlayCanvas-LICENSE.txt', 'AUDIT.md', 'TIMING.md'):
                (robots / name).write_bytes(z.read(name))
        notice = robots / 'NOTICE.md'
        links = notice.read_text(encoding='utf-8')
        links = links.replace('(source/README.md)', '(Robot-Models.zip)')
        links = links.replace('(robots/UNITREE-LICENSE.txt)', '(UNITREE-LICENSE.txt)')
        links = links.replace('(engine/PlayCanvas-LICENSE.txt)', '(PlayCanvas-LICENSE.txt)')
        notice.write_text(links, encoding='utf-8')
        for site in SITES:
            src = tmp / site
            src.mkdir()
            with ZipFile(inputs / (site + '-inputs.zip')) as z:
                for name in z.namelist():
                    if Path(name).name != name or name in ('.', '..') or '\\' in name:
                        raise ValueError('Unexpected archive entry')
                    with z.open(name) as source, (src / name).open('xb') as dest:
                        shutil.copyfileobj(source, dest)
            compile_scene(site, src, out)
        out.rename(target)
    print('Open', target / 'index.html')


if __name__ == '__main__':
    main()

