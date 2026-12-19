// A stable counting sort of alpha-composited Gaussian centers in view space.
// Bucket widths grow with distance so thin rails survive a long camera frustum.
let xyz,bins,ids
const n=65536,counts=new Uint32Array(n)
self.onmessage=({data:d})=>{
 if(d.points){
   xyz=new Float32Array(d.points);bins=new Uint16Array(xyz.length/3);ids=new Uint32Array(xyz.length/3)
 }
 const {f,e,r,u,tanx,tany,t}=d
 let m=0
 counts.fill(0)
 for(let k=0,i=0;k<(d.limit*3);k+=3,i++){
   const x=xyz[k]-e[0],y=xyz[k+1]-e[1],z=xyz[k+2]-e[2]
   const depth=x*f[0]+y*f[1]+z*f[2]
   if(depth<=.12)continue
   if(Math.abs(x*r[0]+y*r[1]+z*r[2])>depth*tanx+.56 || Math.abs(x*u[0]+y*u[1]+z*u[2])>depth*tany+.56)continue
   const bucket=Math.min(65535,(65536*depth/(depth+19))|0)
   ids[m]=i;bins[m++]=bucket;counts[bucket]++
 }
 let used=0
 for(let k=n-1;k>=0;k--){const count=counts[k];counts[k]=used;used+=count}
 const order=new Uint32Array(m)
 for(let k=0;k<m;k++)order[counts[bins[k]]++]=ids[k]
 self.postMessage({order,t},[order.buffer])
}
