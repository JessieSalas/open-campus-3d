// Additional diagnostics during offline sampling. Everything is in rendering
// coordinates. The original solvers still own the contact flags and animation.
import {round,compact} from './study.mjs'
export function frameObserver(pc,k,meta,entities){
 const g1=k==='g1',air=k==='tello'
 const labels=g1?['left','right']:air?['Rotor 1','Rotor 2','Rotor 3','Rotor 4']:['Front left','Front right','Rear left','Rear right']
 const links=labels.map(t=>g1?t+'_ankle_roll_link':air?t:t+' toe')
 const names=links.map(x=>meta.frames.findIndex(e=>e.name===x))
 const pairs=labels.map(s=>meta.frames.findIndex(e=>e.name===s+' lower'))
 const masses=meta.frames.filter(f=>f.urdfLink?.mass!==undefined).map(f=>{
    const {mass,com:[x,y,z]}=f.urdfLink
    return {link:entities[f.id],mass,center:new pc.Vec3(y,z,x)}
 })
 const streams=[]
 for(const [node,e] of entities.entries())for(const mi of e.render?.meshInstances||[]){
   if(mi.material.name==='Rotor exposure')continue
   const pos=[]
   mi.mesh.getPositions(pos)
   streams.push({link:e,node,foot:names.indexOf(node),raw:Float32Array.from(pos)})
 }
 const v=new pc.Vec3()
 return sample=>{
   const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
   const floors=names.map(()=>Infinity)
   for(const {link,raw,foot} of streams){
    const f=link.getWorldTransform().data
    let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,g=-Infinity
    for(let i=0;i<raw.length;i+=3){
      const x=raw[i],y=raw[i+1],z=raw[i+2]
      const X=f[0]*x+f[4]*y+f[8]*z+f[12]
      const Y=f[1]*x+f[5]*y+f[9]*z+f[13]
      const Z=f[2]*x+f[6]*y+f[10]*z+f[14]
      if(X<a)a=X;if(X>d)d=X
      if(Y<b)b=Y;if(Y>e)e=Y
      if(Z<c)c=Z;if(Z>g)g=Z
    }
    low[0]=Math.min(low[0],a);low[1]=Math.min(low[1],b);low[2]=Math.min(low[2],c)
    high[0]=Math.max(high[0],d);high[1]=Math.max(high[1],e);high[2]=Math.max(high[2],g)
    if(foot>=0)floors[foot]=Math.min(floors[foot],b*1000)
   }
   const r={low:compact(low.map(x=>1000*x),5),high:compact(high.map(x=>1000*x),5),
     bottoms:compact(floors,5),pivots:names.map(n=>compact(entities[n].getPosition().toArray().map(x=>1000*x),5))}
   if(g1){
    const weighted=new pc.Vec3()
    let total=0
    for(const {link,mass,center} of masses){
     v.copy(center)
     link.getWorldTransform().transformPoint(v,v)
     weighted.add(v.mulScalar(mass))
     total+=mass
    }
    r.urdfCenter=compact(weighted.mulScalar(1000/total).toArray(),5)
    r.nominal=sample.feet.map(q=>round(q.lift*1000,5))
   }else if(!air){
    r.closure=names.map((n,j)=>{
     const tip=entities[pairs[j]].getWorldTransform().transformPoint(v.set(0,-.298,0))
     return round(1000*tip.distance(entities[n].getPosition()),7)
    })
    r.nominal=sample.legs.map(q=>round(1000*q.toe[1]-32,5))
   }
   if(![...r.low,...r.high,...r.bottoms].every(Number.isFinite))throw Error('Incomplete frame data')
   return r
 }
}
export function frameSummary(k,samples){
 const bottom=samples.map(r=>r.shape.low[1])
 const spans=[0,1,2].map(i=>samples.map(r=>r.shape.high[i]-r.shape.low[i]))
 const interval=a=>compact([Math.min(...a),Math.max(...a)],6)
 const base={envelopeMm:spans.map(interval),lowMm:interval(bottom)}
 if(k==='tello'){
  base.worstRate=Math.max(...samples.flatMap(r=>r.q.map(v=>Math.abs(v))))
  base.rotorBottomMm=interval(samples.flatMap(r=>r.shape.bottoms))
 }else{
  base.linkSampleCount=0
  base.disagree=0
  base.stationary=0
  let maxSlip=-1
  base.empty=[]
  base.peakByLink=samples[0].shape.bottoms.map(()=>({mm:-1,sample:null}))
  base.stepOverHalfMm=[]
  const offsets=[],residual=[]
  for(const [t,s] of samples.entries()){
    const feet=s.feet||s.legs
    if(!feet.some(q=>q.contact))base.empty.push(t)
    const prev=samples[t-1]
    feet.forEach((foot,j)=>{
      base.linkSampleCount++
      offsets.push(s.shape.bottoms[j]-s.shape.nominal[j])
      residual.push(k==='g1'?foot.errorMm:s.shape.closure[j])
      if(foot.contact!==(s.shape.bottoms[j]<=.5))base.disagree++
      if(foot.contact&&t&&(prev.feet||prev.legs)[j].contact){
        const p=s.shape.pivots[j],q=prev.shape.pivots[j]
        base.stationary++
        const d=Math.hypot(p[0]-q[0],p[2]-q[2])
        if(d>maxSlip){
         maxSlip=d
         base.peakSample=t
         base.peakIndex=j
        }
        if(d>base.peakByLink[j].mm)base.peakByLink[j]={mm:d,sample:t}
        if(d>.5)base.stepOverHalfMm.push({sample:t,index:j,shiftMm:round(d,6)})
      }
    })
  }
  base.peakByLink=base.peakByLink.map(r=>r.sample===null?null:({mm:round(r.mm,6),sample:r.sample}))
  base.peakStepXZmm=maxSlip<0?null:round(maxSlip,6)
  base.lowMinusNominalMm=interval(offsets)
  base.endpointErrorMm=interval(residual)
  if(k==='g1')base.descriptionMassCenterYmm=interval(samples.map(s=>s.shape.urdfCenter[1]))
 }
 return base
}
