"""Render a textured surface, sky and/or an SH2 Gaussian field without a network, GPU or browser."""
from pathlib import Path
import sys, os, subprocess, json, argparse, time
import numpy as np,cv2
from meshio import meshbin
cv2.setNumThreads(2)
host=Path(__file__).resolve().parent
def compile():
 exe=host/('hybrid.exe' if os.name=='nt' else 'hybrid')
 if not exe.exists() or any((host/item).stat().st_mtime>exe.stat().st_mtime for item in ['hybrid.cpp','surface.hpp']):
  tmp=host/(str(os.getpid())+exe.name)
  subprocess.run([os.getenv('CXX','c++'),'-std=c++17','-O3',str(host/'hybrid.cpp'),'-o',str(tmp)],check=True)
  os.replace(tmp,exe)
 return exe
def params(p,w,h):
 K=np.array(p['K'],dtype='f8')
 K[0]*=w/p.get('width',p.get('w',2*K[0,2]));K[1]*=h/p.get('height',p.get('h',2*K[1,2]))
 return [*p['E'],0,0,0,0,K[0,0],K[1,1],K[0,2],K[1,2],*np.ravel(p['R'])]
class Renderer:
 def __init__(self,root,w=960,h=600,sky=True,mesh=True,splats=True,bias=None,gradient=None,field=None):
  root=Path(root);exe=compile();self.w,self.h=w,h
  path=Path(field) if field else root/'field.ply'
  settings=json.loads((root/'settings.json').read_text()) if (root/'settings.json').exists() else {}
  b=settings.get('bias',.04) if bias is None else bias;g=settings.get('gradient',.007) if gradient is None else gradient
  self.proc=subprocess.Popen([exe,path if splats and path.is_file() else '-',str(w),str(h),str(b),str(g),str(settings.get('residual',0) if mesh else 0),str(settings.get('prior',.35)),str(settings.get('far',1280))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=4<<20)
  meshbin(self.proc.stdin,root,mesh=mesh,sky=sky)
 def __call__(self,p):
  self.proc.stdin.write(('img '+' '.join(map(str,params(p,self.w,self.h)))+'\n').encode());self.proc.stdin.flush()
  read=self.proc.stdout.read
  pix=np.frombuffer(read(4*self.w*self.h),'u1').reshape(self.h,self.w,4)
  z=np.frombuffer(read(4*self.w*self.h),'f4').reshape(self.h,self.w)
  return pix[:,:,:3].copy(),z,pix[:,:,3]
 def close(self):
  self.proc.stdin.close();assert self.proc.wait()==0
 def __enter__(self):return self
 def __exit__(self,*exc):self.close()
def main():
 ap=argparse.ArgumentParser(description=__doc__)
 ap.add_argument('root',type=Path);ap.add_argument('out',type=Path)
 ap.add_argument('--cameras',type=Path);ap.add_argument('--field',type=Path)
 ap.add_argument('--width',type=int,default=960);ap.add_argument('--height',type=int,default=600)
 ap.add_argument('--ss',type=int,default=1,choices=[1,2,3])
 ap.add_argument('--ids',type=int,nargs='+',default=[0,150,300,450,599])
 ap.add_argument('--every',type=int)
 ap.add_argument('--fps',type=float,default=24)
 for t in ['mesh','splats','sky']:ap.add_argument('--no-'+t,action='store_true')
 ap.add_argument('--depth',action='store_true');ap.add_argument('--bias',type=float);ap.add_argument('--gradient',type=float)
 a=ap.parse_args();route=json.loads((a.cameras or a.root/'route.json').read_text())
 w,h=a.width,a.height;movie=a.out.suffix.lower()=='.mp4'
 ids=range(0,len(route),a.every) if a.every else range(len(route)) if movie else a.ids
 if movie:
  a.out.parent.mkdir(parents=True,exist_ok=True)
  enc=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(a.fps),'-i','-','-an','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-threads','3','-preset','fast','-crf','14','-movflags','+faststart',str(a.out)],stdin=subprocess.PIPE)
 else:a.out.mkdir(parents=True,exist_ok=True)
 start=time.time()
 with Renderer(a.root,w*a.ss,h*a.ss,not a.no_sky,not a.no_mesh,not a.no_splats,a.bias,a.gradient,a.field) as r:
  for i in ids:
   rgb,z,alpha=r(route[i])
   if a.ss>1:rgb=cv2.resize(rgb,(w,h),interpolation=cv2.INTER_AREA)
   if movie:enc.stdin.write(rgb.tobytes())
   else:
    cv2.imwrite(str(a.out/('%03d.png'%i)),rgb[:,:,::-1])
    if a.depth:np.savez_compressed(a.out/('%03d.npz'%i),z=z,alpha=alpha)
   if i%30==0 or not movie:print(i,round(time.time()-start,2),'s',flush=True)
 if movie:enc.stdin.close();assert enc.wait()==0
if __name__=='__main__':main()


