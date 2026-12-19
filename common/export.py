"""Portable glTF 2.0 export of fixed surfaces with camera animation.
Use the WebGL viewer for scene-specific camera models, animated field lighting
and associated robot rigs. The mesh is double-sided and has baked illumination.
"""
from pathlib import Path
from scipy.spatial.transform import Rotation
import numpy as np,json,sys,struct
from PIL import Image
from meshio import parse
def make(root,dest,name,authors=None):
 buf=bytearray()
 d=dict(asset=dict(version="2.0",generator="Open Campus 3D",copyright="Open Campus 3D and credited contributors. See asset credits."),extensionsUsed=["KHR_materials_unlit"],scene=0,scenes=[dict(name=name,nodes=[0])],nodes=[dict(name=name,mesh=0)],meshes=[dict(primitives=[],name=name)],accessors=[],bufferViews=[],materials=[],textures=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],images=[],animations=[],cameras=[])
 d['asset']['extras']=dict(credits=authors or '',description='Fixed surfaces from the remote reconstruction. Guessed surfaces and obsolete details are possible. No collision or survey guarantees. Camera lens metadata in extras.')
 def add(data,tar=None):
  buf.extend(b'\0'*(-len(buf)%4))
  i=len(d['bufferViews'])
  record=dict(buffer=0,byteOffset=len(buf),byteLength=len(data))
  if tar:record.update(target=tar)
  d['bufferViews'].append(record);buf.extend(data)
  return i
 def value(a,shape,bounds=False,target=None):
  a=np.ascontiguousarray(a)
  assert np.all(np.isfinite(a))
  i=len(d['accessors'])
  rec=dict(bufferView=add(a.tobytes(),target),componentType=5126 if a.dtype==np.float32 else 5125,type=shape,count=len(a))
  if bounds:
   b=a.reshape(len(a),-1).astype(float)
   rec.update(min=b.min(0).tolist(),max=b.max(0).tolist())
  d['accessors'].append(rec)
  return i
 catalog={}
 for n,img,v,ix in parse(root):
  if img not in catalog:
   key=len(d['images']);catalog[img]=key
   with Image.open(img) as q:
    f=q.format;mode=q.mode
   assert f in ['JPEG','PNG']
   d['images'].append(dict(name=n,mimeType={'JPEG':'image/jpeg','PNG':'image/png'}[f],bufferView=add(img.read_bytes())))
   d['textures'].append(dict(source=key,sampler=0))
   mat=dict(name=n,pbrMetallicRoughness=dict(baseColorTexture=dict(index=key),metallicFactor=0.,roughnessFactor=1.),extensions={'KHR_materials_unlit':{}},doubleSided=True)
   if mode=='RGBA':mat.update(alphaMode='MASK',alphaCutoff=0.50)
   d['materials'].append(mat)
  pos=v[:,:3].astype('<f4');uv=v[:,3:5].astype('<f4')
  color=np.power(v[:,5:8].clip(0.,1.),2.18).astype('<f4')
  props=dict(POSITION=value(pos,'VEC3',True,34962),TEXCOORD_0=value(uv,'VEC2',False,34962),COLOR_0=value(color,'VEC3',False,34962))
  d['meshes'][0]['primitives'].append(dict(material=catalog[img],attributes=props,indices=value(ix.astype('<u4'),'SCALAR',False,34963)))
 frames=value(np.arange(600,dtype='f4')/24,'SCALAR',True)
 for j in range(1,21):
  tag='' if j==1 else str(j)
  file=root/('route'+tag+'.json');cfg=root/('route'+tag+'-settings.json') if j>1 else root/'settings.json'
  if not file.exists():break
  route=json.loads(file.read_text());assert len(route)==600
  label=(json.loads(cfg.read_text()).get('name') if cfg.exists() else None) or 'Camera '+str(j)
  label=str(j)+'  '+label
  pos=np.array([k['E'] for k in route],'<f4')
  qs=np.stack([np.array(k['R']).T@np.diag([1,-1,-1]) for k in route])
  rot=Rotation.from_matrix(qs).as_quat().astype('<f4')
  for t in range(1,len(rot)):
   if rot[t-1]@rot[t]<0:rot[t]*=-1
  angles=[round(float(2*np.arctan(.5*k.get('height',2*k['K'][1][2])/k['K'][1][1])),7) for k in route]
  d['cameras'].append(dict(name=label,type='perspective',perspective=dict(yfov=angles[0],aspectRatio=1.6,znear=.08,zfar=4096.),extras=dict(yfovPerSample=angles,hz=24)))
  index=len(d['nodes']);d['scenes'][0]['nodes'].append(index)
  d['nodes'].append(dict(name=label,translation=pos[0].tolist(),rotation=rot[0].tolist(),camera=j-1))
  channels=[];samplers=[]
  for path,data in [('translation',pos),('rotation',rot)]:
   channels.append(dict(sampler=len(samplers),target=dict(node=index,path=path)))
   samplers.append(dict(input=frames,output=value(data,'VEC'+str(data.shape[1])),interpolation='LINEAR'))
  d['animations'].append(dict(name=label,samplers=samplers,channels=channels))
 buf.extend(b'\0'*(-len(buf)%4));d.update(buffers=[dict(byteLength=len(buf))])
 hdr=json.dumps(d,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
 hdr+=b' '*(-len(hdr)%4)
 dest.parent.mkdir(parents=True,exist_ok=True)
 with dest.open('wb') as r:
  r.write(struct.pack('<4s4I',b'glTF',2,28+len(hdr)+len(buf),len(hdr),0x4e4f534a))
  r.write(hdr);r.write(struct.pack('<II',len(buf),0x004e4942));r.write(buf)
 print(dest,dest.stat().st_size,'B',len(d['animations']),'cameras',len(d['images']),'images')
if __name__=='__main__':
 src,dest,title=sys.argv[1:4];src=Path(src)
 make(src,Path(dest),title,(src/'credits.md').read_text() if (src/'credits.md').exists() else None)
