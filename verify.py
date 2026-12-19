"""Check the surface maps, calibration replay and published Sunnyvale arithmetic."""
import argparse
import json
from pathlib import Path
import zlib

ROOT = Path(__file__).resolve().parent


def read_json(path):
    return json.loads(path.read_bytes())


def require(condition, description):
    if not condition:
        raise ValueError(description)


def check_site(site, calibration):
    folder = ROOT / 'project' / site
    manifest = read_json(folder / 'rays.json')
    names = [name for name, _ in manifest['cards']]
    require(len(set(names)) == len(names) == 10, site)
    for name, pose in manifest['cards']:
        require(len(pose) == 16 and pose[12] > 0 and pose[13] > 0, name)
        z = zlib.decompress((folder / (name + '.bin')).read_bytes())
        require(len(z) == manifest['width'] * manifest['height'] * 2, name)
        require((folder / (name + '.jpg')).read_bytes()[:2] == b'\xff\xd8', name)
    if calibration:
        replay = calibration / 'project' / site
        require(read_json(replay / 'rays.json') == manifest, site + ' camera matrices')
        for name in names:
            for ext in ('.jpg', '.bin'):
                file = name + ext
                require((folder / file).read_bytes() == (replay / file).read_bytes(), file)
        print(site, '10 texture and 10 depth maps match byte for byte')
    else:
        print(site, '10 camera records and map pairs checked')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--calibration', type=Path, help='Compare the output of calibrate.py')
    args = parser.parse_args()
    for name in ('berkeley', 'ucla', 'stanford'):
        check_site(name, args.calibration)
    changes = read_json(ROOT / 'docs' / 'Changes.json')['new']
    far = read_json(ROOT / 'docs' / 'Statistics.json')['new']['far']
    n = changes['farPixels']
    require(changes['finalHits'] - changes['v5Hits'] == changes['gains'] -
            changes['losses'] == changes['net'], 'hit counts')
    for key in ('v5', 'final'):
        require(abs(far[key] - changes[key + 'Hits'] / n) < 1e-12, key)
    print(f"Sunnyvale far depth {far['v5']:.3%} to {far['final']:.3%}")
    print(f"Fixed patch difference {100*(far['matchedVote']-far['matchedGeometry']):+.3f} pp")


if __name__ == '__main__':
    main()
