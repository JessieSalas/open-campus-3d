"""Create a single-file WebGL2 hybrid player. Independent of the working tree."""
from pathlib import Path
import json,os,re,base64,sys,html,zlib,tempfile,argparse
from meshio import parse
from partition import partition
from data import read,write_compact
from PIL import Image
import numpy as np
host=Path(__file__).resolve().parent/'player'
def info(x):
 return {
 'sunnyvale':('01','Sunnyvale Heritage Park','Sunnyvale, California','Museum & orchard', [[0,'Beside the planters'],[110,'Museum front'],[231,'Porch steps'],[318,'Turn in the court'],[430,'Garden gate'],[538,'Orchard side']]),
 'ucla':('02','Dickson Plaza','University of California, Los Angeles','Royce Hall', [[0,'Dickson Plaza'],[150,'Across the court'],[300,'Royce Hall'],[480,'Portico'],[575,'At the steps']]),
 'stanford':('03','Main Quad','Stanford University','Memorial Church',[[0,'Main Quad'],[140,'Courtyard'],[310,'Toward the church'],[470,'Mosaic'],[570,'Entry']]),
 'berkeley':('01','Sproul Plaza','University of California, Berkeley','Upper & Lower Sproul', [[0,'Zellerbach Hall'],[77,'Golden Bear'],[108,'Lower Sproul'],[145,'Student Center'],[227,'Connecting stairs'],[318,'Sproul Hall'],[447,'Upper Sproul'],[561,'Sather Gate']])
 }[x]
def fmt(s):
 s=re.sub(r'\[([^\]]+)\]\((https?://(?:[^()\s]|\([^()]*\))+)\)',r'<a target="_blank" rel="noopener" href="\2">\1</a>',html.escape(s))
 s=re.sub(r'\*\*([^\n]+?)\*\*',r'<b>\1</b>',s)
 s=re.sub(r'`([^`\n]+)`',r'<code>\1</code>',s)
 def paragraph(t):
  if t.startswith('|'):
   lines=[i.strip().strip('|').split('|') for i in t.splitlines() if not re.fullmatch(r'[\s|:-]+',i)]
   return '<table>'+''.join('<tr>'+''.join(f'<{k}>{c.strip()}</{k}>' for c in r)+'</tr>' for j,r in enumerate(lines) for k in ['td' if j else 'th'])+'</table>'
  if t.startswith('#'):return '<h3>'+t.lstrip('# ')+'</h3>'
  if re.match(r'[-*] ',t):return '<ul>'+''.join('<li>'+x+'</li>' for x in re.split(r'\n[-*] ',t[2:]))+'</ul>'
  return '<p>'+t.replace('\n','<br>')+'</p>'
 return ''.join(paragraph(t.strip()) for t in re.split(r'\n\n+',s) if t.strip())
def config(root,key):
 num,title,kind,tag,stops=info(key)
 load=lambda name,default:json.loads((root/name).read_text()) if (root/name).is_file() else default
 exact=load('settings.json',{})
 route=load('route.json',[])
 assert len(route)==600
 stops=exact.get('stops',stops)
 views=[dict(frame=int(i),name=n) for i,n in stops]
 def sample(v):
  R,K=np.array(v['R']),np.array(v['K'])
  assert np.max(abs(R@R.T-np.eye(3)))<.001
  deg=np.rad2deg(2*np.arctan(.5*v.get('height',2*K[1,2])/K[1,1]))
  return [v['E'],v['R'][0],v['R'][2],round(float(deg),5),v.get('ground',v['E'][1]-(1.15934 if key=='sunnyvale' else 1.62))]
 pts=load('postcards.json',[])
 extras=[]
 for v in pts:
  eye,r,f,fov,g=sample(v)
  extras.append(dict(eye=eye,r=r,f=f,fov=fov,ground=g,name=v['name']))
 m=dict(model=key,reflections=exact.get('reflections',[]) if (root/'reflection.jpg').is_file() else [],sheen=exact.get('sheen',{}),scale=1.,views=views,tag=tag,samples=[sample(v) for v in route],extras=extras,data={},core=0,layers=[],sky=(root/'sky.jpg').is_file(),bias=exact.get('bias',.04),gradient=exact.get('gradient',.007),light=exact.get('light',.86),sun=exact.get('sun',[-.69,.89,-.78] if key=='sunnyvale' else [.34,1,-1.17]))
 m['origins']=load('origin.json',{})
 m['mirrors']={}
 for k in ['']+list(map(str,range(2,9))):
  if (root/f'reflection{k}.jpg').is_file():
   for mat in exact.get('reflections'+k,[]):m['mirrors'].setdefault(mat,'mirror'+k)
 # A single field can contain several independent camera walks.
 m['routeName']=exact.get('name',dict(sunnyvale='Museum approach',berkeley='Across Sproul',stanford='Memorial Church',ucla='Royce Hall')[key])
 m['routes']=[]
 for r in range(2,21):
  a=load('route%d.json'%r,[])
  if not a:break
  opts=load('route%d-settings.json'%r,{})
  assert len(a)==600
  path=[dict(frame=int(i),name=n) for i,n in opts.get('stops',[[0,'Start'],[599,'End']])]
  assert path and path[0]['frame']==0 and all(path[j-1]['frame']<k['frame']<600 for j,k in enumerate(path) if j)
  m['routes'].append(dict(name=opts.get('name','Walk '+str(r)),samples=[sample(v) for v in a],views=path))
 m['rate']=exact.get('rate',.25 if key=='berkeley' else .5 if key in ['stanford','ucla'] else 1.)
 def content(name,default=''):
  return fmt((root/name).read_text().strip()) if (root/name).is_file() else default
 labels=dict(NO=num,TITLE=title,KIND=kind,DETAIL=content('notes.md','Local research preview.'),CREDIT=content('credits.md'))
 return m,labels
def encode(v,t):
 v=np.asarray(v,'<f4');t=np.asarray(t,'<u4').ravel()
 assert len(t)%3==0 and t.max()<len(v) and np.isfinite(v).all()
 x=np.zeros((len(v),7),'<f4')
 x[:,:5]=v[:,:5]
 x.view('<u2')[:,10:13]=np.rint(np.clip(v[:,5:],0,2)*32767.5)
 buf=zlib.compressobj(5)
 return buf.compress(x.tobytes())+buf.compress(t.tobytes())+buf.flush()
def build(key,root,path,lights=None,base=False):
 m,labels=config(root,key)
 path.parent.mkdir(exist_ok=True,parents=True)
 with tempfile.TemporaryDirectory() as tempo:
  temp=Path(tempo);blobs={}
  for tag in sorted(set(m['mirrors'].values())):blobs[tag]=root/('reflection'+tag[6:]+'.jpg')
  if m['sky']:blobs['dome']=root/'sky.jpg'
  folder=lights or root
  if (folder/'rays.json').is_file():
   m['rays']=json.loads((folder/'rays.json').read_text())
   m['baseDefault']=base
   if m['rays'].get('optional'):
    count=len(m['rays']['cards'])
    labels['DETAIL']=f'<p><b>Surface detail</b> uses {count} new synthetic views. Only bounded local color and texture differences are projected onto the geometry after camera, depth and optical flow checks. Choose Base scene to remove that finish. Sky, unobserved details and lighting are estimates.</p>'+labels['DETAIL']
    labels['CREDIT']+=f'<p>Additional lighting study by Open Campus 3D contributors with OpenAI image generation. {count} images directed by camera and surface renders of this model, filtered with Depth Anything 3 Base and bidirectional flow. Sources and attribution for these derivatives are listed above.</p>'
   for j,(n,meta) in enumerate(m['rays']['cards']):
    blobs['lum'+str(j)]=folder/(n+'.jpg')
    blobs['geo'+str(j)]=folder/(n+'.bin')
  terrain=[]
  for i,(n,img,v,idx) in enumerate(parse(root)):
   name='surface'+str(i)
   dest=temp/(name+'.bin')
   id='image-'+img.stem
   assert re.fullmatch('[a-zA-Z0-9._+-]+',id),id
   with Image.open(img) as im:cutout=im.mode=='RGBA'
   terrain.append((np.ascontiguousarray(v[:,:3],'f4'),np.ascontiguousarray(idx.reshape(-1,3),'i4'),img if cutout else None,np.ascontiguousarray(v[:,3:5],'f4') if cutout else None))
   idx,chunks=partition(v,idx)
   m['layers'].append(dict(id=id,material=n,vertices=len(v),elements=int(idx.size),cutout=cutout,chunks=chunks))
   blobs[name]=dest;blobs[id]=img
   dest.write_bytes(encode(v,idx))
  if terrain:
   from contact import bake
   blobs['terrain']=temp/'terrain'
   bake(m,terrain,blobs['terrain'])
   terrain.clear()
  points=root/'field.ply'
  if points.is_file():
   target=temp/'model.z';b=read(points)
   assert np.isfinite(b).all()
   x=write_compact(target,b);m['core']=x['count'];blobs[key]=target
  m['data'][key]=dict(count=m['core'])
  html=(host/'studio.html').read_text()
  for label,item in labels.items():html=html.replace('__'+label+'__',item)
  def script(n):return (host/n).read_text()
  for label,text in [('VERTEX',script('gauss.vert')),('FRAGMENT',script('gauss.frag')),('SORT',script('sort.js')),('APP',"'use strict'\n"+script('projector.js')+'\n'+script('surface.js')+'\n'+script('occlusion.js')+'\n'+script('limits.js')+'\n'+script('app.js')),('MANIFEST',json.dumps(m,separators=(',',':'),ensure_ascii=False,allow_nan=False).replace('</','<\\/'))]:
   html=html.replace('__'+label+'__',text)
  head,tail=html.split('__BLOBS__')
  with path.open('wb') as f:
   f.write(head.encode('utf-8'))
   for name,item in blobs.items():
    f.write(f'<script type="application/octet-stream" id="{name}">'.encode())
    with item.open('rb') as b:
     while chunk:=b.read(3<<20):f.write(base64.b64encode(chunk))
    f.write(b'</script>\n')
   f.write(tail.replace('__CREW__',script('crew.js')).encode('utf-8'))
 print(str(path),sum(l['elements']//3 for l in m['layers']),'triangles',m['core'],'splats',path.stat().st_size,'bytes',flush=True)
if __name__=='__main__':
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('key');ap.add_argument('root',type=Path);ap.add_argument('out',type=Path)
 ap.add_argument('--lights',type=Path);ap.add_argument('--base',action='store_true')
 a=ap.parse_args();build(a.key,a.root,a.out,a.lights,a.base)












