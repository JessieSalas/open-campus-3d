"""Small OBJ reader and writer for a restricted, deterministic exchange format."""
from pathlib import Path
import numpy as np, cv2, re, os
def picture(root,name):
 for ext in ['.jpg','.png','.jpeg','.webp','']:
  p=root/(name+ext)
  if p.is_file():return p
 raise FileNotFoundError('Expected image named after '+name+' in '+str(root))
def parse(root):
 """Emit material, texture, unique vertices [x,y,z,u,1-v], flattened indices."""
 if (root/'mesh.json').exists():
  import json
  for name,file in json.loads((root/'mesh.json').read_text()):
   with np.load(root/file) as b:v=b['v'];idx=b['idx']
   assert v.shape[1]==8 and idx.max()<len(v)
   yield name,picture(root,name),v,idx.ravel()
  return
 file=root/'mesh.obj'
 if not file.exists():return
 data=file.read_text()
 def array(prefix,k):
  parts=re.findall('^'+prefix+r'[ \t]+([^\n]+)',data,re.M)
  a=np.fromstring(' '.join(parts),sep=' ',dtype='f4')
  if prefix=='v' and len(a)==6*len(parts):return a.reshape(-1,6)
  assert len(a)==k*len(parts)
  return a.reshape(-1,k)
 verts=array('v',3);uv=array('vt',2)
 uv[:,1]=1-uv[:,1]
 groups={}
 segs=re.split('^usemtl[ \t]+(\\S+).*$',data,flags=re.M)
 for name,entry in zip(segs[1::2],segs[2::2]):
  groups.setdefault(name,[]).extend(re.findall(r'^f[ \t]+([^\n]+)',entry,re.M))
 for m,parts in groups.items():
  if not parts:continue
  a=np.fromstring(' '.join(parts).replace('/',' '),dtype='i4',sep=' ')
  if len(a)!=6*len(parts):raise ValueError('Use textured triangles, f 1/1 2/2 3/3')
  a=a.reshape(-1,2)-1
  if a.min()<0 or a[:,0].max()>=len(verts) or a[:,1].max()>=len(uv):raise ValueError('Bad index in '+m)
  code=(a[:,0].astype('u8')<<32)|a[:,1].astype('u8')
  pair,ids=np.unique(code,return_inverse=True)
  pos=verts[pair>>32];c=pos[:,3:] if pos.shape[1]==6 else np.ones_like(pos)
  vert=np.c_[pos[:,:3],uv[pair&4294967295],c].astype('f4')
  if not np.isfinite(vert).all():raise ValueError('Invalid vertex')
  yield m,picture(root,m),vert,ids.astype('<u4')
def meshbin(f,root,mesh=True,sky=True):
 def texture(path):
  if path is None:f.write(np.int32([0,0]).tobytes());return
  im=cv2.imread(os.fspath(path),-1)
  if im.ndim==2:im=cv2.cvtColor(im,cv2.COLOR_GRAY2BGRA)
  elif im.shape[2]==3:im=cv2.cvtColor(im,cv2.COLOR_BGR2BGRA)
  assert im.dtype==np.uint8
  f.write(np.int32(im.shape[:2][::-1]).tobytes());f.write(im.tobytes())
 texture(root/'sky.jpg' if sky and (root/'sky.jpg').exists() else None)
 if mesh:
  import json
  opts=json.loads((root/'settings.json').read_text()) if (root/'settings.json').exists() else {}
  gloss=opts.get('sheen',{})
  seen=set()
  tags=[""]+list(map(str,range(2,9)))
  for name,img,v,t in parse(root):
   h=gloss.get(name)
   slot=next((j for j,tag in enumerate(tags) if h and name in opts.get('reflections'+tag,[]) and (root/f'reflection{tag}.jpg').is_file()),-1)
   reflect=slot>=0
   f.write(np.int32([-len(v) if h else len(v),-len(t)-slot*100000000 if reflect else len(t)]).tobytes())
   if h:
    assert len(h)==8 and np.isfinite(h).all()
    f.write(np.float32(h).tobytes())
   if reflect and slot not in seen:
    texture(root/f'reflection{tags[slot]}.jpg');seen.add(slot)
   f.write(v.tobytes());f.write(t.tobytes());texture(img)
 f.write(bytes(8));f.flush()
def write_obj(root,parts):
 """parts contains tuples of (name, Nx3 positions, Nx2 UV with v=1 top, Mx3 triangles)."""
 import io
 with open(root/'mesh.obj','w') as f,open(root/'mesh.mtl','w') as mt:
  f.write('mtllib mesh.mtl\n');i=1;seen=set()
  for name,V,UV,T in parts:
   if not len(T):continue
   if name not in seen:
    img=picture(root,name)
    mt.write('newmtl '+name+'\nKd 1 1 1\nillum 0\nmap_Kd '+img.name+'\n\n')
    seen.add(name)
   assert len(UV)==len(V)
   np.savetxt(f,V,'v %.6f %.6f %.6f');np.savetxt(f,UV,'vt %.7f %.7f')
   f.write('usemtl '+name+'\n')
   np.savetxt(f,np.repeat(T+i,2,axis=1),'f %d/%d %d/%d %d/%d')
   i+=len(V)




