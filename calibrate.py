"""Fit optional view-dependent detail from the Surface Lab archives."""
from pathlib import Path as P
import argparse, json, os, sys, tempfile, zlib, zipfile
import cv2
import numpy as np

ROOT = P(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "common"))
from preview import Renderer
from build import verify, SITES

W,H=1152,768
tags={"berkeley":"b", "stanford":"s", "ucla":"u"}

def load(path):
 return json.loads(P(path).read_bytes())

def write(path, data):
 path.parent.mkdir(parents=True, exist_ok=True)
 path.write_text(json.dumps(data,indent=1), encoding="utf8")

def cal(p):
 K=np.asarray(p['K'])
 return np.array([*p['E'],*np.ravel(p['R']),K[0,0],K[1,1],K[0,2],K[1,2]],'f')
def gray(a):
 return cv2.createCLAHE(clipLimit=2.6,tileGridSize=(12,8)).apply(cv2.cvtColor(a,cv2.COLOR_RGB2GRAY))
def blur(a,r):
 return cv2.GaussianBlur(a,(0,0),r)
def align(tag,base,z):
 X,Y=np.meshgrid(np.arange(W,dtype='f'),np.arange(H,dtype='f'))
 grid=np.dstack([X,Y])
 b=cv2.resize(cv2.imread('new/'+tag+'.png')[:,:,::-1],(W,H),interpolation=cv2.INTER_AREA)
 m=np.load(f'stage/depth/{tag}.npz')
 a=gray(base);g=gray(b)
 def flow(a,b):
  f=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
  f.setFinestScale(1)
  return f.calc(a,b,None)
 f=blur(flow(a,g),1.6)
 sample=lambda im:cv2.remap(im,grid+f,None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
 inv=sample(flow(g,a))
 mono=sample(cv2.resize(m['depth'],(W,H)))
 mag=lambda v:np.sqrt((v*v).sum(-1))
 cycle=mag(f+inv);offset=mag(f)
 ok=(z>.55)&(z<81)&(mono>0)&np.isfinite(mono)
 stable=ok&(cycle<3.5)&(offset<32)
 ratio=np.median(z[stable]/mono[stable])
 estimate=mono*ratio
 err=np.abs(np.log(np.maximum(z,.05)/np.maximum(estimate,.05)))
 registered=sample(b).astype('f')
 delta=registered-base
 dist=mag(blur(delta,2.4))/1.732
 grad=lambda u:np.hypot(*np.gradient(u.astype('f')))
 stretch=grad(f[:,:,0])+grad(f[:,:,1])
 # Neighborhood change, displacement cycle and depth. One camera-wide scale per mono map.
 conf=(ok*np.exp(-((cycle/4.5)**2+(offset/46)**2+(stretch/.86)**2+(err/.36)**2+(dist/66)**2))).astype('f')
 conf[(offset>68)|(cycle>8)|(err>.66)]=0
 # Never transplant a letter, crest or sculpted insert on the gate.
 if tag in ('b0','b1','b2','b9'):conf[Y<H*.76]=0
 # Subtle color across rough surfaces, registered fine detail in luminance only.
 ac=delta-blur(delta,3.4)
 lum=np.clip(cv2.cvtColor(ac,cv2.COLOR_RGB2GRAY),-33,33)
 coarse=np.clip(blur(delta,4.8),-47,47)
 high=grad(cv2.cvtColor(base,cv2.COLOR_RGB2GRAY))
 detail=(lum*(.77/(1+(high/22)**2)))[:,:,None]
 residual=coarse*.58+detail
 stats=dict(tag=tag,scale=float(ratio),observed=int(ok.sum()),trusted=int((conf>.13).sum()),median_cycle=float(np.median(cycle[ok])),median_offset=float(np.median(offset[ok])),median_logdepth=float(np.median(err[ok])))
 return conf,z,residual,stats,registered,estimate
def project(c,P):
 v=(P-c[:3])@c[3:12].reshape(3,3).T
 return v[:,:2]*c[12:14]/np.maximum(v[:,2:],.01)+c[14:16],v[:,2]
def process(site, dest):
 prefix=tags[site];dst=dest/'project'/site;dst.mkdir(parents=True,exist_ok=True)
 names=sorted(x.stem for x in P('new').glob(prefix+'*.png'))
 bank={};stats=[]
 with Renderer(P('scene'),W,H,sky=True) as r:
  for tag in names:
   p=load(f'inputs/{tag}.json')
   a,z,_=r(p)
   conf,z,d,m,b,e=align(tag,a,z)
   bank[tag]=(cal(p),z.copy(),conf,d)
   print(m,flush=True);stats.append(m)
 for tag,m in zip(names,stats):
  c,z,q,d=bank[tag]
  y,x=np.where(q>.015)
  X=(np.column_stack((x,y)).astype('f')+.5-c[14:16])/c[12:14]
  Pts=(np.column_stack((X,np.ones(len(y),'f')))*z[y,x,None])@c[3:12].reshape(3,3)+c[:3]
  support=np.zeros(len(y),'f');oppose=support.copy()
  for other in names:
   if tag==other:continue
   c2,z2,q2,d2=bank[other];xy,depth=project(c2,Pts)
   ix,iy=np.floor(xy).astype(int).T
   k=np.where((depth>.42)&(ix>=0)&(iy>=0)&(ix<W)&(iy<H))[0]
   ok=np.abs(z2[iy[k],ix[k]]-depth[k])<.07+.014*depth[k]
   k=k[ok];u,v=iy[k],ix[k];s=q2[u,v]
   diff=np.mean(abs(d2[u,v]-d[y[k],x[k]]),axis=1)
   support[k]=np.maximum(support[k],s*np.exp(-(diff/21)**2))
   oppose[k]=np.maximum(oppose[k],s*np.clip(diff/35-.43,0,1))
  m['overlap']=int((support>.1).sum())
  r=q.copy();r[y,x]*=(.58+.42*support)*(1-.84*oppose)
  rel=np.clip(np.rint(r*15),0,15).astype('u2')
  m['kept']=int((rel>0).sum());m['weight']=round(float(rel.sum()/max(1,m['observed'])/15),5)
  # log-depth, 12+4 bits. Delta-coded by scanline.
  val=(np.rint((np.log2(np.maximum(z,.125))+3)*394).clip(0,4095).astype('u2')*16+rel)
  val[rel==0]=0
  (dst/(tag+'.bin')).write_bytes(zlib.compress(np.diff(val,axis=1,prepend=np.zeros((H,1),'u2')).astype('<u2').tobytes(),7))
  d=np.clip(d,-55,55)*np.clip(q[:,:,None]*12,0,1)
  cv2.imwrite(str(dst/(tag+'.jpg')),np.clip(np.rint(128+d[:,:,::-1]*2),0,255).astype('u1'),[cv2.IMWRITE_JPEG_QUALITY,96,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
 write(dst/'rays.json',dict(optional=True,residual=True,width=W,height=H,cards=[[t,bank[t][0].tolist()]for t in names]))
 write(dest/'report'/(site+'-views.json'),stats)

def main():
 parser = argparse.ArgumentParser(description=__doc__)
 parser.add_argument('site',choices=SITES)
 parser.add_argument('--assets',type=P,default=ROOT / 'downloads')
 parser.add_argument('--output',type=P,default=ROOT / 'lab-results')
 a = parser.parse_args()
 archives = load(ROOT / 'archives.json')
 archives.update(load(ROOT / 'lab.json'))
 assets, dest = a.assets.resolve(), a.output.resolve()
 name = a.site + '-inputs.zip'
 for k in (name, 'Surface-Lab.zip'):
  verify(assets/k, archives[k])
 if (dest/'project'/a.site.lower()).exists():
  parser.error('Choose a different output directory.')
 old = P.cwd()
 with tempfile.TemporaryDirectory() as scratch:
  try:
   os.chdir(scratch)
   # Both archives have to match the release hashes before extraction.
   with zipfile.ZipFile(assets/name) as z:
    z.extractall('scene')
   with zipfile.ZipFile(assets/'Surface-Lab.zip') as z:
    z.extractall()
   process(a.site.lower(),dest)
  finally:
   os.chdir(old)

if __name__=='__main__':
 main()

