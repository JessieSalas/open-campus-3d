"""Bake ground level and approximate direct sunlight for the robots on the walks.
Height is a sampled surface rather than a navigability or collision guarantee."""
import numpy as np,cv2,zlib
from scipy.spatial import cKDTree
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh

def bake(m,triangles,out):
 poses=[(*e[::2],g) for route in [m]+m['routes'] for e,r,f,fov,g in route['samples']]
 poses.extend([(*p['eye'][::2],p['ground']) for p in m['extras']])
 poses=np.float32(poses)
 x,z=(poses[:,:2].min(0)-11).astype(int)
 dx,dz=poses[:,:2].max(0)+12-[x,z]
 spacing=max(.068,np.sqrt(dx*dz/5700000))
 w,h=int(dx/spacing)+1,int(dz/spacing)+1
 assert w*h<7200000
 sun=np.array(m['sun']);sun=sun/np.linalg.norm(sun)
 tree=cKDTree(poses[:,:2])
 scene=rtcore_scene.EmbreeScene()
 objects=[TriangleMesh(scene,V,I) for V,I,alpha,uv in triangles if not alpha]
 # Alpha cutouts use a second ray pass to avoid completely black tree shadows.
 # Evaluate the nearest foliage hit and its actual texture coverage.
 leaves=[(V,I,F,T) for V,I,F,T in triangles if F]
 canopy=rtcore_scene.EmbreeScene()
 if leaves:
  skins=[];px=[];mapping=[]
  for j,(V,I,F,T) in enumerate(leaves):
   px.append(cv2.imread(str(F),-1)[:,:,3])
   skins.append(V[I]);mapping.append(T[I])
  idx=np.repeat(np.arange(len(leaves)),[len(v) for v in skins])
  atlas=np.vstack(mapping)
  backdrop=TriangleMesh(canopy,np.vstack(skins))
 def opacity(direction,r):
  if not leaves:return np.zeros(len(r),'f4')
  hit=canopy.run(r,np.ascontiguousarray(np.broadcast_to(direction,r.shape),'f4'),output=1)
  k=hit['primID'];mask=(k>=0)&(k<len(idx))
  pix=k[mask]
  uv=atlas[pix]
  grid=uv[:,0]+hit['u'][mask,None]*(uv[:,1]-uv[:,0])+hit['v'][mask,None]*(uv[:,2]-uv[:,0])
  tag=idx[pix]
  a=np.zeros(len(pix),'f4')
  for b in np.unique(tag):
   t=tag==b
   c=px[b];h,w=c.shape
   x,y=np.int32(np.clip(grid[t],0,.999999)*[w,h]).T
   a[t]=c[y,x]/255.
  result=np.zeros(len(r),'f4');result[mask]=a
  return result
 bands=[]
 for lo in range(0,h,120):
  j,i=np.mgrid[lo:min(lo+120,h),0:w]
  q=np.stack([i.ravel()*spacing+x,j.ravel()*spacing+z],1)
  d,t=tree.query(q,workers=3)
  floor=poses[t,2]
  eye=np.ascontiguousarray(np.stack([q[:,0],floor+.72,q[:,1]],1),'f4')
  cast=lambda d,r:scene.run(r,np.ascontiguousarray(np.broadcast_to(d,eye.shape),'f4'),query='DISTANCE')
  below=cast([0,-1,0],eye)
  ok=(below<1.48)&(below>.012)&(d<16.)
  eye[:,1]=np.where(ok,eye[:,1]-below,floor)
  blocked=np.zeros(len(q),'f4')
  for v in [.16,.71,1.15]:
   q=eye+np.float32([0,v,0])
   direct=cast(sun,q)
   blocked+=np.maximum((direct<160),opacity(sun,q))
  # Coarse solid clearance. Catch thin vertical walls with lateral rays.
  # This is a robot placement filter, distinct from the shading map.
  obstacle=cast([0,1,0],eye+np.float32([0,.065,0]))<1.45
  for a,b in [(1,0),(-1,0),(0,1),(0,-1)]:
   obstacle|=cast([a,0,b],eye+np.float32([0,.48,0]))<spacing*1.025
  bands.append(np.stack([eye[:,1],1-blocked/3,ok,obstacle],1))
 grid=np.concatenate(bands).reshape(h,w,4)
 ground=cv2.medianBlur(grid[:,:,0],3)
 shadow=cv2.GaussianBlur(grid[:,:,1],(0,0),1.12)
 conf=grid[:,:,2]>0
 data=np.zeros((h,w,2),'<i2')
 data[:,:,0]=np.where(conf,np.clip(np.rint(ground*1000),-32767,32767),-32768)
 data[:,:,1]=np.where(conf,np.rint(shadow*255),210)
 n=np.ones((3,3),'u1')
 stairs=(cv2.dilate(ground,n)-cv2.erode(ground,n))>.074
 free=(grid[:,:,3]<.5) & conf & ~stairs
 clearance=np.maximum(0.,cv2.distanceTransform(free.astype('u1'),cv2.DIST_L2,5)-.60)*spacing
 data[:,:,1]+=np.minimum(127.,np.floor(100*clearance)).astype('<i2')*256
 data[:,:,1].view('<u2')[:]|=np.uint16(grid[:,:,3]>.5)*32768
 m['clearance']=True
 out.write_bytes(zlib.compress(data,6))
 print('ground map',w,h,'valid %.1f%% shading %.2f'%(100*conf.mean(),shadow[conf].mean()))
 m['contact']=dict(x=int(x),z=int(z),step=float(spacing),w=w,h=h)




