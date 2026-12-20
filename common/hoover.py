"""Add the Hoover Tower skyline at its measured position in the Quad's local frame.

The station, envelope and crown profile are reduced measurements from the
registered 2020 Santa Clara lidar. In metres, measured upwards from the church
datum, the shaft steps back at 54.6, the carillon at 57.6, the drum at 65.7
and the dome at 67.9. The finial reaches 82.6 in that same coordinate system.
All ornament, materials and illumination are interpretations. See Stanford
credits for the measurements and photographic references.
"""
from math import cos, sin, pi, sqrt, tan, atan, hypot
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh

from data import read, write


CX, CZ = -276.22, 126.87
STONE = (228, 205, 169)
TRIM = (241, 217, 176)
IRON = (53, 48, 44)
GLASS = (68, 78, 92)
DARK = (69, 56, 44)


def taper(y):
    return 8.58 - .0091 * (y - 14)


class Tower:
    """Surface strips in façade coordinates: lateral, height and face offset."""
    def __init__(self):
        self.positions = []
        self.uv = []
        self.colors = []
        self.triangles = []
        self.axis(0)

    def axis(self, theta, x=0., z=0.):
        self.c, self.s, self.x, self.z = cos(theta), sin(theta), x, z

    def patch(self, points, color=STONE, tint=1.):
        a = len(self.positions)
        x, z, c, s = self.x, self.z, self.c, self.s
        for u, y, d in points:
            self.positions.append((x+c*u+s*d, y, z-s*u+c*d))
            # Project the non-periodic stucco grain in a slightly skewed local frame.
            self.uv.append((.5+.023*u+.014*d, .065+.0108*y+.002*d))
        self.colors.extend(np.broadcast_to(color, (len(points), 3)) * np.asarray(tint).reshape(-1, 1))
        self.triangles.append((a, a+1, a+2))
        if len(points) == 4:
            self.triangles.append((a, a+2, a+3))

    def face(self, a, b, lo, hi, d, color=STONE, tint=1.):
        if hi <= lo or b <= a:
            return
        self.patch([(a, lo, d), (b, lo, d), (b, hi, d), (a, hi, d)], color, tint)

    def box(self, a, b, lo, hi, rear, face, color=STONE):
        self.face(a, b, lo, hi, face, color)
        self.face(a, b, lo, hi, rear, color)
        for u in [a, b]:
            self.patch([(u, lo, rear), (u, hi, rear), (u, hi, face), (u, lo, face)], color)
        for y in [lo, hi]:
            self.patch([(a, y, rear), (a, y, face), (b, y, face), (b, y, rear)], color)

    def turn(self, outline, n=32, color=STONE, x=0, z=0):
        """Lathe a profile, including true silhouette changes and pinched caps."""
        for (lo, r), (hi, t) in zip(outline, outline[1:]):
            for i in range(n):
                a, b = i*2*pi/n, (i+1)*2*pi/n
                row = [(x+r*cos(a), lo, z+r*sin(a)), (x+r*cos(b), lo, z+r*sin(b)),
                       (x+t*cos(b), hi, z+t*sin(b)), (x+t*cos(a), hi, z+t*sin(a))]
                self.patch(row[:3] if t == 0 else row[1:] if r == 0 else row, color)

    def arch(self, u, r, lo, spring, hi, d, back, color=STONE, pane=None, n=20):
        """Arched opening with a reveal and optional recessed glazing."""
        arc = [(u+r*cos(pi*i/n), spring+r*sin(pi*i/n)) for i in range(n+1)]
        for (a, h), (b, k) in zip(arc, arc[1:]):
            self.patch([(a, h, d), (a, hi, d), (b, hi, d), (b, k, d)], color)
            self.patch([(a, h, d), (a, h, back), (b, k, back), (b, k, d)], color, [.90,.66,.66,.90])
            if pane:
                self.patch([(a, h, back), (b, k, back), (u, spring, back)], pane)
        for a in [u-r, u+r]:
            self.patch([(a, lo, d), (a, spring, d), (a, spring, back), (a, lo, back)], color, [.95,.86,.57,.72])
        self.patch([(u-r, lo, d), (u+r, lo, d), (u+r, lo, back), (u-r, lo, back)], color)
        if pane:
            self.face(u-r, u+r, lo, spring, back, pane, [1.03, 1.02, .76, .74])

    def lites(self, u, lo, top, width, d):
        """Small deeply recessed punched windows in the shaft."""
        self.face(u-width, u+width, lo, top, d-.50, GLASS, [1., 1., .52, .52])
        for a in (u-width, u+width):
            self.patch([(a, lo, d), (a, top, d), (a, top, d-.50), (a, lo, d-.50)], STONE, [.89,.71,.44,.57])
        for y in [lo, top]:
            self.patch([(u-width, y, d), (u+width, y, d), (u+width, y, d-.50), (u-width, y, d-.50)])
        self.face(u-.022, u+.022, lo, top, d-.47, IRON)
        self.face(u-width, u+width, (lo+top)/2-.022, (lo+top)/2+.022, d-.46, IRON)

    def shaft(self):
        for side in range(4):
            self.axis(side*pi/2)
            # Broad ground storeys step in below the three sunken shafts.
            for lo, top, d in [(-4.25,9.86,9.32),(9.86,12.67,9.14),(12.67,13.16,9.37),
                               (13.16,13.72,8.81)]:
                self.face(-d,d,lo,top,d)
                self.patch([(-d,top,d),(d,top,d),(7.6,top,7.6),(-7.6,top,7.6)],TRIM)
            for y, top in [(13.72,26.),(26.,39.),(39.,46.86)]:
                a,b = taper(y),taper(top)
                for p,q in [(-a,-6.04),(-3.56,-1.24),(1.24,3.56),(6.04,a)]:
                    self.patch([(p,y,a),(q,y,a),(min(q,b),top,b),(max(p,-b),top,b)])
                for center in [-4.8,0.,4.8]:
                    for u in (center-1.24,center+1.24):
                        self.patch([(u,y,a),(u,top,b),(u,top,7.74),(u,y,7.74)],STONE,[.98,.98,.79,.79])
            for x in [-4.8, 0., 4.8]:
                # The west and north elevations have one narrow upper light.
                y=13.72
                if x==0:
                    self.face(-1.24,-.4,y,46.86,7.74)
                    self.face(.4,1.24,y,46.86,7.74)
                    for sill in ([43.77] if side in [0,1] else [17.2,24.37,31.48,38.61,43.77]):
                        self.face(-.4,.4,y,sill,7.74)
                        self.lites(0,sill,sill+1.57,.4,7.74)
                        y=sill+1.57
                    self.face(-.4,.4,y,46.86,7.74)
                else:
                    self.face(x-1.24,x+1.24,y,46.86,7.74)
                # Paired lights in each tall recessed bay.
                self.arch(x,1.24,46.86,49.76,51.58,taper(46.86),7.74,STONE)
                self.face(x-1.24,x+1.24,49.96,51.58,7.74)
                for j in [-1,1]:
                    a=x+j*.64
                    self.arch(a,.524,46.86,49.02,50.08,7.74,7.25,STONE,GLASS,12)
                    for dx in [-.27,0,.27]:
                        self.face(a+dx-.026,a+dx+.026,46.9,49.02+sqrt(.524**2-dx**2),7.29,IRON)
                    for y in [47.34,47.92,48.5,49.02]:
                        self.face(a-.524,a+.524,y-.036,y+.036,7.32,IRON)
                for a,b in [(-1.24,-1.164),(-.116,.116),(1.164,1.24)]:
                    self.face(x+a,x+b,46.86,50.08,7.74)
                self.turn([(46.83,.19),(46.97,.19),(47.12,.145),(48.84,.134),(48.94,.20),
                           (49.05,.20),(49.13,.13)],10,TRIM,x,7.78)
            for p,q in [(-taper(46.86),-6.04),(-3.56,-1.24),(1.24,3.56),(6.04,taper(46.86))]:
                self.face(p,q,46.86,51.58,taper(46.86))
                self.box(p,q,49.67,49.85,8.26,8.40,TRIM)
            # Upper parapet rises at the middle, on axis with an open arch.
            d=taper(46.86)
            for a,b in [(-d,-.92),(-.23,.23),(.92,d)]:
                self.face(a,b,51.58,54.66,d)
            for x in [-.575,.575]:
                self.lites(x,51.58,53.18,.345,d)
                self.face(x-.345,x+.345,53.18,54.66,d)
            self.face(-3.46,3.46,54.66,56.23,d)
            self.box(-3.46,3.46,56.23,56.44,d-.76,d+.06,TRIM)
            self.patch([(-d,54.66,d),(d,54.66,d),(5.,54.66,5.),(-5.,54.66,5.)])
            self.box(-d,d,54.57,54.69,7.97,d+.06,TRIM)
            # Four perforated corner pinnacles and their stepped caps.
            x,z=6.9,6.9
            self.box(x-1.08,x+1.08,54.54,57.57,z-1.08,z+1.08)
            for k in range(2):
                self.axis((side+k)*pi/2, x*self.c+z*self.s, z*self.c-x*self.s)
                self.face(-.22,.22,54.74,57.04,1.09,DARK)
                for j in [-1,1]:
                    for i in range(4):
                        u=j*(.31+.19*i)
                        self.box(u-.07,u+.07,54.77,57.36,1.03,1.13,TRIM)
                self.axis(side*pi/2)
            for i in range(8):
                r=1.01-.091*i
                self.box(x-r,x+r,57.57+i*.47,58.04+i*.47,z-r,z+r,STONE)

    def gallery(self):
        # An octagonal ring with eight open observation arches, fluted piers,
        # ornament above each opening, and an inset bronze grille.
        d=7.26
        w=d*tan(pi/8)
        self.axis(pi/8)
        self.turn([(54.48,8.52),(57.37,8.52),(57.61,8.31),(57.61,0)],8)
        for j in range(8):
            self.axis(pi*j/4)
            self.arch(0.,1.20,57.61,62.43,65.67,d,6.36,STONE)
            for side in [-1,1]:
                left,right=sorted([side*1.20,side*w])
                self.face(left,right,57.61,65.67,d)
                # Inner return of the arch.
                self.face(left,right,57.61,65.67,6.36,DARK)
                # A compact stepped cartouche above each bay.
                self.box(side*.18-.107,side*.18+.107,64.46,65.0,7.24,7.47,TRIM)
            self.turn([(64.25,.08),(64.48,.26),(64.84,.31),(65.03,.18)],10,TRIM,0,7.38)
            self.box(-1.23,1.23,57.65,57.79,d-.22,d+.1,TRIM)
            for u in np.linspace(-1.11,1.11,11):
                self.face(u-.025,u+.025,57.74,62.43+sqrt(1.2**2-u*u),6.88,IRON)
            for y in [58.62,59.64,60.95,62.38]:
                self.face(-1.2,1.2,y-.035,y+.035,6.89,IRON)
            self.axis(pi*(j+.5)/4)
            self.box(-1.21,1.21,57.70,65.69,7.1,8.04)
            for lo,hi,r in [(57.66,57.9,8.22),(57.96,58.12,8.13),(65.4,65.73,8.18)]:
                self.box(-1.24,1.24,lo,hi,7.49,r,TRIM)
            for u in np.linspace(-1.13,1.13,11):
                self.box(u-.082,u+.082,58.12,65.4,8.0,8.19,TRIM)
        self.axis(pi/8)
        self.turn([(65.62,0),(65.62,7.74),(65.82,7.81),(65.96,7.63),(67.55,7.63),
                   (67.68,7.71),(67.77,7.68),(67.87,7.45),(67.87,0)],8)
        # Recessed carillon chamber. The deck is seen only from the Quad.
        self.turn([(57.53,4.86),(65.67,4.86)],16,(39,34,32))
        self.axis(0)

    def roof(self):
        # Segmental cap, radius and height fitted to the outer lidar envelope.
        rng=np.random.default_rng(73)
        rows=38
        ceramic=np.array([179,86,59])
        for i in range(rows):
            a,b = [1.304*k/rows for k in (i,i+1)]
            r,t = 6.67*cos(a),6.67*cos(b)
            lo,hi=67.81+7.92*sin(a),67.81+7.92*sin(b)
            count=round(126*cos(a))
            for j in range(count):
                u,v=[2*pi*(n+.5*(i%2))/count for n in (j,j+1)]
                def ring(y,d,angle):
                    return d*cos(angle),y,d*sin(angle)
                c=ceramic*rng.normal(1,.066)
                self.patch([ring(lo,r+.044,u),ring(lo,r+.044,v),ring(hi,t,v),ring(hi,t,u)],
                           c,[1.13,1.09,.87,.9])
                self.patch([ring(lo,r,u),ring(lo,r,v),ring(lo,r+.044,v),ring(lo,r+.044,u)],
                           c,.66)
        self.turn([(75.15,1.75),(75.55,1.97),(75.81,1.97),(76.02,1.76),
                   (76.18,1.84),(76.37,1.70),(76.56,1.46),(76.56,0)],48)
        self.turn([(76.4,1.2),(79.72,1.2)],24,DARK)
        for j in range(12):
            self.axis(j*pi/6)
            self.box(-.22,.22,76.45,79.68,1.12,1.46)
        self.axis(0)
        self.turn([(79.61,1.49),(79.88,1.49),(80.03,1.31),(80.44,1.25),(80.9,1.02),
                   (81.27,.78),(81.67,.46),(81.8,.14),(81.98,.16),(82.14,.32),
                   (82.38,.29),(82.60,0)],24,TRIM)

    def finish(self):
        pos = np.asarray(self.positions, dtype='f4')
        idx = np.asarray(self.triangles, dtype='u4')
        base = np.asarray(self.colors)
        assert (base>0).all() and np.isfinite(pos).all()
        tri = pos[idx]
        n = np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0])
        assert np.linalg.norm(n,axis=1).min()>1e-8
        # Sample illumination just inside each facet, including self-shadowing
        # from the rim, louvers and finials. Two-sided diffuse materials.
        normals = np.zeros_like(pos)
        centres = np.zeros_like(pos)
        for k in range(3):
            normals[idx[:,k]] = n
            centres[idx[:,k]] = tri.mean(1)
        centres = pos*.96 + centres*.04
        normals /= np.linalg.norm(normals,axis=1,keepdims=True)
        scene = rtcore_scene.EmbreeScene()
        obj = TriangleMesh(scene,pos,idx.astype('i4'))
        def visible(direction, radius):
            ray = np.asarray(np.broadcast_to(direction, pos.shape),dtype='f4').copy()
            return scene.run(centres+.009*ray,ray,query='DISTANCE') > radius
        sun = np.float32([-.879,.257,.402])
        # Leave faces on the shade side to ambient sky light. Flipping a
        # normal on thin, double-sided ornament must not flip sun exposure.
        direct = visible(sun,60) * np.sqrt(np.abs(normals@sun))
        reach = np.zeros(len(pos))
        for i in range(32):
            a = i*2.39996323
            h = (i+.5)/32
            r = sqrt(1-h*h)
            reach += visible([r*cos(a),h,r*sin(a)],1.65)/32.
        # Stabilise occlusion along coplanar stucco joints, especially where
        # smaller reveal panels meet the large wall triangles.
        is_wall=(np.abs(normals[:,1])<.02)&(pos[:,1]<57.)&(np.max(np.abs(pos[:,::2]),axis=1)>8.16)
        reach[is_wall]=.25*reach[is_wall]+.75*.87
        exposed = .87 + .13*np.clip((pos[:,1:2]-15)/40,0.,1.)
        indirect = (.388 + .406*reach[:,None])*np.array([1.065,1.055,1.058])
        color = (indirect + direct[:,None]*[.323,.27,.228])*base*exposed
        # Thin layer of atmospheric perspective across the east side of the Quad.
        color += .124*(np.array([172.,190.,208.])-color)
        pos += np.float32([CX,0.,CZ])
        return np.asarray(np.c_[pos,self.uv,np.clip(color/246.,0.,1.)],dtype='<f4'),idx.ravel()


def finish_stucco(path):
    # Gentle mineral grain on the whole model. The masonry colour, sun, shadow,
    # recesses, ceramic courses and glaze variation come from the mesh.
    rng=np.random.default_rng(234)
    a=np.full((1024,512),246.,dtype=np.float32)
    for side,weight in [(5,3.8),(12,2.4),(42,2.8),(135,2.3),(512,3.6)]:
        b=rng.standard_normal((side*2,side)).astype('f4')
        a+=weight*cv2.resize(b,(512,1024),interpolation=cv2.INTER_CUBIC)
    Image.fromarray(np.repeat(a.clip(0,255).astype('u1')[:,:,None],3,axis=2)).save(path)


def route(src):
    # Stand on the church side of the Quad. This corridor between the palms
    # keeps the bell chamber in view as the lens draws in towards the lantern.
    seq=[]
    for t in np.linspace(0.,1.,600):
        s=t*t*(3-2*t)
        x=7.5-10.5*(.3*t+.7*s)
        z=6.85-.28*x
        ground=float(np.interp(x,[-3,-2,-1,0,1,2,3,4,5,6,7.5],
                                 [.086,.102,.115,.123,.125,.124,.121,.118,.113,.106,.096]))
        eye=np.array([x,ground+1.645,z])
        focus=np.array([CX,52.+12.*s,CZ])
        f=focus-eye
        f/=np.linalg.norm(f)
        right=np.cross(f,[0,1,0])
        right/=np.linalg.norm(right)
        basis=np.stack([right,np.cross(f,right),f])
        length=2400.+1770.*s
        seq.append(dict(E=eye.tolist(),R=basis.tolist(),K=[[length,0,480],[0,length,300],[0,0,1]],
                        w=960,h=600,ground=ground))
    (src/'route7.json').write_text(json.dumps(seq,separators=(',',':')))
    config=dict(name='Hoover Tower',stops=[[0,'Hoover Tower'],[192,'Above the arcade'],
                                         [361,'Observation deck'],[558,'Dome and lantern']])
    (src/'route7-settings.json').write_text(json.dumps(config,indent=2)+'\n')


def add_tower(src):
    """Edit only the temporary, extracted Stanford v1.0 input directory."""
    source = Path(__file__).resolve().parent.parent / 'edition' / 'Models'
    layers = json.loads((src/'mesh.json').read_text())
    if any(name=='HooverTower' for name,_ in layers):
        raise ValueError('The source already includes Hoover Tower.')
    # Retire the sparse old roof and the diffuse shell around this exact
    # footprint. Do not erase foliage or neighbouring lower roofs.
    def footprint(v):
        return (np.abs(v[:,0]-CX)<10.8)&(np.abs(v[:,2]-CZ)<10.8)&(v[:,1]>13.6)
    field=read(src/'field.ply')
    clean=field[~footprint(field)]
    del field
    write(src/'field.ply',clean)
    mesh=src/'district.npz'
    with np.load(mesh) as data:
        v,i = data['v'],data['idx'].reshape(-1,3)
    keep=i[~footprint(v)[i].any(axis=1)]
    ids, remap=np.unique(keep.ravel(),return_inverse=True)
    np.savez_compressed(mesh,v=v[ids],idx=remap.astype('<u4'))
    model=Tower()
    model.shaft()
    model.gallery()
    model.roof()
    vertices,indices=model.finish()
    np.savez_compressed(src/'HooverTower.npz',v=vertices,idx=indices)
    finish_stucco(src/'HooverTower.png')
    layers.append(['HooverTower','HooverTower.npz'])
    (src/'mesh.json').write_text(json.dumps(layers,indent=1)+'\n')
    tags=json.loads((src/'origin.json').read_text())
    tags['HooverTower']='inferred'
    (src/'origin.json').write_text(json.dumps(tags,indent=1)+'\n')
    for suffix in ['credits.md','notes.md']:
        (src/suffix).write_bytes((source/('Stanford-'+suffix)).read_bytes())
    route(src)
    print('Hoover Tower',indices.size//3,'triangles, removed',len(i)-len(keep),
          'old triangles,',len(clean),'remaining splats')
