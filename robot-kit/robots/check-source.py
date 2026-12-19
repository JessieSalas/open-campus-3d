"""Independent local audit of 36 binary STLs and metadata against the shipped GLB.
Run with Python 3.10+ from the archive root. Uses only the standard library."""
from __future__ import annotations
import argparse, hashlib, json, math, struct
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT=Path('source/unitree')
G1=ROOT/'robots/g1_description'
def vec(node,key):
    if node is None: return [0.,0.,0.]
    return list(map(float,node.get(key).split()))
def parse(path):
    return json.loads(Path(path).read_bytes())
def read_glb(path):
    raw=Path(path).read_bytes()
    magic,version,length,n,typ=struct.unpack_from('<4sIII4s',raw)
    assert magic==b'glTF' and version==2 and length==len(raw) and typ==b'JSON'
    gltf=json.loads(raw[20:20+n])
    def read(k,fmt,component,ty):
        a=gltf['accessors'][k]
        b=gltf['bufferViews'][a['bufferView']]
        assert 'byteStride' not in b and a['componentType']==component and a['type']==ty
        assert b.get('buffer')==0 and 'sparse' not in a
        start=28+n+b.get('byteOffset',0)+a.get('byteOffset',0)
        seq=struct.iter_unpack(fmt,raw[start:start+struct.calcsize(fmt)*a['count']])
        return list(seq)
    def primitive(node,j):
        p=gltf['meshes'][gltf['nodes'][node]['mesh']]['primitives'][j]
        positions=read(p['attributes']['POSITION'],'<fff',5126,'VEC3')
        indexes=read(p['indices'],'<H',5123,'SCALAR')
        return positions,[r[0] for r in indexes]
    return primitive,hashlib.sha256(raw).hexdigest()

def area(A,B,C):
    a,b,c=B[0]-A[0],B[1]-A[1],B[2]-A[2]
    x,y,z=C[0]-A[0],C[1]-A[1],C[2]-A[2]
    v=(b*z-c*y,c*x-a*z,a*y-b*x)
    return v,500000*math.hypot(*v)

def xyz(v):
    return (v[1],v[2],v[0])

def main():
    opt=argparse.ArgumentParser(description=__doc__)
    opt.add_argument('--write',action='store_true')
    flags=opt.parse_args()
    checks=parse('robots/g1-sha256.json')
    for key,expected in checks.items():
        assert hashlib.sha256((ROOT/key).read_bytes()).hexdigest()==expected
    glb=parse('Unitree-G1.json')
    read,digest=read_glb(glb['file'])
    assert digest==glb['sha256']
    doc=ET.parse(G1/'g1_29dof.urdf').getroot()
    links={f['name']:f for f in glb['frames'] if 'urdfLink' in f}
    joints={f['urdfJoint']['name']:f['urdfJoint'] for f in glb['frames'] if 'urdfJoint' in f}
    assert set(links)=={a.get('name') for a in doc.findall('link')}
    assert set(joints)=={a.get('name') for a in doc.findall('joint')}
    totals={'frames':len(links),'movingJoints':0,'fixedJoints':0,'massKg':0.,'linksWithMass':0}
    for joint in doc.findall('joint'):
        q=joints[joint.get('name')]
        for k in ('parent','child'):
            assert q[k]==joint.find(k).get('link')
        assert links[q['child']]['id'] in links[q['parent']]['children']
        for k in ('xyz','rpy'):
            assert q[k]==vec(joint.find('origin'),k)
        if joint.get('type')=='revolute':
            totals['movingJoints']+=1
            assert q['axis']==vec(joint.find('axis'),'xyz')
            for field in ('lower','upper','effort','velocity'):
                assert q[field]==float(joint.find('limit').get(field))
        else:
            totals['fixedJoints']+=1
            assert joint.get('type')=='fixed' and 'axis' not in q
    rows={}
    diff2=0.
    for link in doc.findall('link'):
        f=links[link.get('name')]
        state=f['urdfLink']
        if (mass:=link.find('inertial')) is not None:
            assert state['mass']==float(mass.find('mass').get('value'))
            assert state['com']==vec(mass.find('origin'),'xyz')
            assert vec(mass.find('origin'),'rpy')==[0.,0.,0.]
            assert state['inertia']=={k:float(v) for k,v in mass.find('inertia').items()}
            totals['massKg']+=state['mass']
            totals['linksWithMass']+=1
        else:
            assert 'mass' not in state
        if (visual:=link.find('visual')) is None:
            assert 'file' not in state
            continue
        assert len(link.findall('visual'))==1
        assert vec(visual.find('origin'),'xyz')==[0.,0.,0.]
        assert vec(visual.find('origin'),'rpy')==[0.,0.,0.]
        assert state['file']==visual.find('geometry/mesh').get('filename')
        [p]=[r for r in glb['pieces'] if r['node']==f['id']]
        raw=(G1/state['file']).read_bytes()
        count=struct.unpack_from('<I',raw,80)[0]
        assert count==p['triangles'] and len(raw)==84+50*count
        positions,indexes=read(p['node'],p['primitive'])
        src=dst=dt=high=0.
        n0=n1=turned=0
        zeros=[];turns=[];thinArea=0.
        # Each binary32 value is a multiple of 2^-149. Comparing the squared
        # displacement after exact integer scaling makes the bound independent
        # of rounding in the separate RMS report or the stated maximum.
        units=1<<149
        cache=set()
        def certify(Q,q):
            if (Q,q) in cache: return
            cache.add((Q,q))
            delta2=sum((int(x*units)-int(y*units))**2 for x,y in zip(Q,q))
            assert delta2*10**14 < 31**2*units**2
        for j,v in enumerate(struct.iter_unpack('<12fH',raw[84:])):
            A=xyz(v[3:6]);B=xyz(v[6:9]);C=xyz(v[9:12])
            loc=3*(j+p['firstTriangle'])
            a,b,c=[positions[indexes[i]] for i in range(loc,loc+3)]
            # Max error over corresponding corners bounds the distance between
            # every corresponding barycentric pair, including collapsed faces.
            certify(A,a);certify(B,b);certify(C,c)
            for err in (math.dist(A,a),math.dist(B,b),math.dist(C,c)):
                dt+=err*err
                high=max(high,err)
            n,S=area(A,B,C)
            m,T=area(a,b,c)
            n0+=int(S<1.e-12)
            n1+=int(T<1.e-12)
            if T<1.e-12:
                zeros.append(j);thinArea+=S
            if min(S,T)>=1.e-12 and (n[0]*m[0]+n[1]*m[1]+n[2]*m[2])<0:
                turned+=1;turns.append(j);thinArea+=S
            src+=S
            dst+=T
        diff2+=dt
        rows[p['id']]=dict(file=state['file'],faces=count,sourceAreaMm2=src,glbAreaMm2=dst,
            sourceDegenerate=n0,glbDegenerate=n1,glbDegenerateIds=zeros,
            obtuseNormalChange=turned,obtuseFaceIds=turns,affectedSourceAreaMm2=thinArea,maxCornerMm=1000*high,rmsCornerMm=1000*math.sqrt(dt/(3*count)))
    totals['sourceSurfaces']=len(rows)
    for key in ('faces','sourceDegenerate','glbDegenerate','obtuseNormalChange','sourceAreaMm2','glbAreaMm2','affectedSourceAreaMm2'):
        totals[key]=sum(r[key] for r in rows.values())
    totals['strictBoundMm']=0.0031
    totals['cornerCount']=3*totals['faces']
    totals['maxCornerMm']=max(r['maxCornerMm'] for r in rows.values())
    totals['rmsCornerMm']=1000*math.sqrt(diff2/totals['cornerCount'])
    assert totals['sourceSurfaces']==36 and totals['movingJoints']==29
    assert totals['maxCornerMm']<.01
    out=dict(model=glb['file'],sha256=digest,method='Paired STL and GLB corners after native XYZ to display YZX. Both areas use ordered geometric faces including overlaps. A face below 1e-12 square millimetres is counted as degenerate.',totals=totals,byPiece=rows)
    print(json.dumps(totals,indent=2))
    if flags.write:
        Path('studies/source-check.json').write_text(json.dumps(out,indent=2)+'\n')

if __name__=='__main__':
    main()
