"""Recreate g1-data.mjs from the pinned public robot description. Python 3.10+, stdlib."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse, base64, hashlib, json, math, struct, urllib.request, xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parent
SHA='42af0795621533717003885bdcbe1c88266a1ce4'
BASE='https://raw.githubusercontent.com/unitreerobotics/unitree_ros/'+SHA+'/'
SOURCE='robots/g1_description/'
def unit(v):
    d=math.hypot(*v) or 1
    return tuple(t/d for t in v)
def vector(e,field):
    return [float(t) for t in e.attrib[field].split()] if e is not None else [0,0,0]
def encode(data):
    return base64.b64encode(data).decode('ascii')
def pack(file):
    # Reindex the binary triangle soup, preserving all facets. A corner split
    # keeps a 45° or larger crease from averaging a panel with its cut edge.
    verts=[]; normals=[]; ids={}; idx=bytearray()
    n=struct.unpack_from('<I',file,80)[0]
    assert len(file)==84+n*50
    for tri in struct.iter_unpack('<12fH',file[84:]):
        normal=unit(tri[:3])
        for k in [3,6,9]:
            pos=tri[k:k+3]
            options=ids.setdefault(pos,[])
            for i in options:
                a,b,c=unit(normals[i])
                if a*normal[0]+b*normal[1]+c*normal[2]>.70710678: break
            else:
                i=len(verts); options.append(i)
                verts.append(pos); normals.append([0.,0.,0.])
            for j in range(3): normals[i][j]+=normal[j]
            idx.extend(struct.pack('<H',i))
    low=[min(c) for c in zip(*verts)]; high=[max(c) for c in zip(*verts)]
    scale=[(b-a)/65535 or 1 for a,b in zip(low,high)]
    buf=bytearray()
    for p,n in zip(verts,normals):
        buf.extend(struct.pack('<3H3b',*(round((p[k]-low[k])/scale[k]) for k in range(3)),*(round(127*v) for v in unit(n))))
    return dict(lo=low,step=scale,v=encode(buf),i=encode(idx))
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path,help='local download and checksum cache')
    parser.add_argument('--offline', action='store_true')
    args=parser.parse_args()
    sources={}
    manifest=ROOT/'g1-sha256.json'
    expected=json.loads(manifest.read_text()) if manifest.exists() else {}
    def load(name):
        p=args.cache/name
        if not p.exists() and not args.offline:
            p.parent.mkdir(parents=True,exist_ok=True)
            with urllib.request.urlopen(BASE+name,timeout=60) as a: p.write_bytes(a.read())
        body=p.read_bytes(); sources[name]=hashlib.sha256(body).hexdigest()
        if expected and sources[name]!=expected[name]: raise ValueError('Checksum mismatch on '+name)
        return body
    license=load('LICENSE').decode()
    (ROOT/'UNITREE-LICENSE.txt').write_text(license)
    xml=ET.fromstring(load(SOURCE+'g1_29dof.urdf'))
    specs=[]; meshes={}; parts={}
    for link in xml.findall('link'):
        name=link.attrib['name']; inertia=link.find('inertial')
        entry=parts[name]={}
        if inertia is not None:
            entry.update(mass=float(inertia.find('mass').attrib['value']),com=vector(inertia.find('origin'),'xyz'),
              inertia={k:float(v) for k,v in inertia.find('inertia').attrib.items()})
        visual=link.find('visual')
        if visual is None: continue
        assert all(t==0 for field in ['xyz','rpy'] for t in vector(visual.find('origin'),field))
        path=visual.find('geometry/mesh').attrib['filename']
        meshes[name]=SOURCE+path
        entry.update(file=path,color=visual.find('material').attrib['name'])
    for j in xml.findall('joint'):
        info=dict(name=j.get('name'),parent=j.find('parent').get('link'),child=j.find('child').get('link'),
                  xyz=vector(j.find('origin'),'xyz'),rpy=vector(j.find('origin'),'rpy'))
        if j.get('type')=='revolute':
            info.update(axis=vector(j.find('axis'),'xyz'),**{k:float(v) for k,v in j.find('limit').attrib.items()})
        else: assert j.get('type')=='fixed'
        specs.append(info)
    with ThreadPoolExecutor(max_workers=4) as pool:
        data=dict(zip(meshes,pool.map(load,meshes.values())))
    if expected: assert sources==expected
    else: manifest.write_text(json.dumps(sources,sort_keys=True,indent=2)+'\n')
    # Include the original license in a runtime export too for bundled releases.
    with (ROOT/'g1-data.mjs').open('w') as out:
        print('/*! Derived from Unitree Robotics unitree_ros@'+SHA+'\n'+license+'\n*/',file=out)
        print('export const unitreeNotice='+json.dumps(license),file=out)
        print("export const joints="+json.dumps(specs,indent=2),file=out)
        print("export const parts="+json.dumps(parts,indent=2),file=out)
        print('export const surfaces={',file=out)
        for k,b in data.items():
            print('  '+json.dumps(k)+':'+json.dumps(pack(b))+',',file=out)
        print('}',file=out)
if __name__=='__main__': main()
