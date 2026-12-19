"""Canonical in-memory profile = float32 [xyz,nxyz,dc3,sh24,log-odds,logscale3,quat-wxyz]."""
from pathlib import Path
from plyfile import PlyData,PlyElement
from scipy.spatial import cKDTree
import numpy as np,zlib,json
def read(f):
 a=PlyData.read(f)['vertex'].data
 assert len(a.dtype.names)==41
 return a.view('f4').reshape(len(a),41)
def write(f,b):
 profile=['x','y','z','nx','ny','nz']+[f'f_dc_{i}' for i in range(3)]+[f'f_rest_{i}' for i in range(24)]+['opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3']
 v=np.ascontiguousarray(b,'<f4').view([(k,'<f4') for k in profile]).ravel()
 PlyData([PlyElement.describe(v,'vertex')],text=False,byte_order='<').write(str(f))
def make(x,color,sigma,opacity=.93,q=None):
 b=np.zeros((len(x),41),'f4')
 b[:,:3]=x;b[:,6:9]=(color.astype('f4')/255.-.5)*3.54490770
 b[:,33]=np.log(np.maximum(1e-4,opacity)/np.maximum(.0001,1-opacity))
 b[:,34:37]=np.log(np.maximum(.00001,sigma));b[:,37]=1.
 if q is not None:b[:,37:]=q
 return b
def pack(B,ext=True):
 N=len(B);b=np.zeros((N,48 if ext else 24),'u1')
 b[:,:12]=np.ascontiguousarray(B[:,:3],'<f4').view('u1').reshape(-1,12)
 b[:,12:15]=np.rint((B[:,6:9]*.28209479+.75)*170).clip(0,255)
 b[:,15]=np.rint(255/(1+np.exp(-B[:,33].clip(-20,20))))
 b[:,16:19]=np.rint((B[:,34:37]+11)*17).clip(0,255)
 q=B[:,37:41];q=q/np.linalg.norm(q,axis=1,keepdims=True).clip(min=.0001)
 b[:,20:24]=np.rint(128+q*127).clip(1,255)
 # Preserve the original orientation if the clamped denominator erased all four bytes.
 missing=(b[:,20:24]==128).all(1)
 if missing.any():
  v=B[missing,37:41]
  norms=np.linalg.norm(v,axis=1,keepdims=True)
  if (norms==0).any():raise ValueError('zero source quaternion')
  b[missing,20:24]=np.rint(128+127*v/norms).clip(1,255)
 assert not (b[:,20:24]==128).all(1).any()
 if ext:
  # signed, full second order harmonics, with a per-primitive range
  val=B[:,9:33]
  scale=np.abs(val).max(axis=1,keepdims=True)
  code=np.ceil(scale*96).clip(1,255)
  b[:,19:20]=code
  b[:,24:]=np.rint(128+val*(96*127)/code).clip(1,255)
 return b
def write_compact(f,B,ext=True):
 B=B[np.isfinite(B).all(1)]
 with open(f,'wb') as fd:
  z=zlib.compressobj(3)
  for k in range(0,len(B),200000):fd.write(z.compress(pack(B[k:k+200000],ext).tobytes()))
  fd.write(z.flush())
 return {'count':len(B),'sh':ext,'file':str(f)}
def unpack(buf):
 d=zlib.decompress(Path(buf).read_bytes());a=np.frombuffer(d,np.uint8).reshape(-1,48)
 b=np.zeros((len(a),41),'f4');b[:,:3]=a[:,:12].copy().view('<f4').reshape(-1,3)
 b[:,6:9]=(a[:,12:15]/170.-.75)*3.5449077
 b[:,9:33]=(a[:,24:].astype('f4')-128)*a[:,19:20]/(96*127)
 b[:,33]=np.log(a[:,15].astype('f4').clip(.01,254.99)/(255.-a[:,15]).clip(.01,255))
 b[:,34:37]=a[:,16:19]/17.-11.
 q=a[:,20:24].astype('f4')-128;b[:,37:41]=q/np.linalg.norm(q,axis=1,keepdims=True)
 return b
def prune(b,low=.03,limit=.3,maxx=200,skip=0):
 ok=np.isfinite(b).all(1)&(b[:,33]>np.log(low/(1-low)))&(np.max(b[:,34:37],1)<np.log(limit))&(np.max(np.abs(b[:,:3]),1)<maxx)
 return b[ok].copy()
def compact(b,budget):
 if len(b)<=budget:return b
 alpha=1/(1+np.exp(-b[:,33].clip(-15,15)))
 size=np.exp(np.sort(b[:,34:37],axis=1)[:,1]).clip(.002,.055)
 metric=alpha*size**.34
 return b[np.argpartition(-metric,budget)[:budget]]
def environment():
 rng=np.random.default_rng(741)
 X=np.load('remote/cloud.npy');color=np.load('remote/rgb-aligned.npy').astype('f4')
 T=np.asarray(json.load(open('remote/camera.json'))['cloud_xyz_to_uyv'])
 pt=(X[:,:3]@T.T).astype('f4');u,h,v=pt.T;cl=X[:,5]
 # Keep measured positions outside the modeled grounds. Use airborne color and
 # broad tangent kernels to suggest distant canopy and open park ground.
 keep=(np.abs(u)>20.2)|(v< -14.2)|(v>40)
 keep|=(np.abs(u)>16.)&(v<9.)
 mask=keep&(np.abs(u)<72)&(v<68)&(v> -69)
 pt=pt[mask];cl=cl[mask];color=color[mask]
 crown=(cl==3)|(cl==4)|(cl==5)|(pt[:,1]>1.2)
 flat=~crown
 dist=np.hypot(pt[:,0],pt[:,2]-12)
 levels=np.where(crown,.89,1.12)*rng.uniform(.87,1.23,len(pt))
 colors=(color*levels[:,None]+np.array([3,3,1])).clip(2,255)
 scales=np.where(crown,.18,.235)+np.minimum(.16,dist*.0018)
 sigma=np.stack([scales,np.where(flat,.045,scales*.9),scales],axis=1)
 return make(pt,colors,sigma,np.where(crown,.84,.97))
def mask_prune(b,filename,thresh):
 src=PlyData.read(filename)['vertex'].data
 tree=cKDTree(np.column_stack([src[k] for k in 'xyz']))
 dist=tree.query(b[:,:3],workers=6,distance_upper_bound=thresh*2.7)[0]
 return b[dist<thresh+np.minimum(thresh,1.1*np.exp(b[:,34:37].max(1)))]

