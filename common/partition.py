"""Spatial bins for the index buffer. Conservative rejection tests in surface.js."""
import numpy as np
def partition(vertices,idx,limit=2112):
 t=idx.reshape(-1,3);p=vertices[:,:3].astype('f4')
 centers=p[t].mean(axis=1)
 blocks=[];bounds=[]
 def cut(ids):
  if len(ids)<=limit:
   ind=np.sort(ids)
   pts=p[t[ind]].reshape(-1,3)
   a=pts.min(0);b=pts.max(0)
   # integer enclosing box in cm. Round outward by another 2 cm.
   bounds.append([int(len(ids)*3),*[int(x) for x in np.floor(a*100)-2],*[int(x) for x in np.ceil(b*100)+2]])
   blocks.append(ind)
  else:
   q=centers[ids];axis=np.argmax(np.ptp(q,axis=0))
   mid=len(q)//2;sorted_ids=ids[np.argpartition(q[:,axis],mid)]
   cut(sorted_ids[:mid]);cut(sorted_ids[mid:])
 cut(np.arange(len(t)))
 order=np.concatenate(blocks)
 assert (np.sort(order)==np.arange(len(t))).all()
 return t[order].ravel(),bounds

