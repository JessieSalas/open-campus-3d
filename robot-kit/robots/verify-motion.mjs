// Independent binary glTF motion check. This file does not import PlayCanvas,
// the visual kinematics, the HTML inspector, or the studio geometry helpers.
import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'

function load(file){
 const raw=readFileSync(file)
 const n=raw.readUInt32LE(12),g=JSON.parse(raw.toString('utf8',20,20+n))
 assert.equal(g.animations.length,2)
 const get=id=>{
   const a=g.accessors[id],b=g.bufferViews[a.bufferView]
   assert.equal(a.componentType,5126)
   assert(!a.sparse&&!b.byteStride)
   const channels=({SCALAR:1,VEC3:3,VEC4:4})[a.type]
   const index=raw.byteOffset+28+n+(a.byteOffset||0)+(b.byteOffset||0)
   return new Float32Array(raw.buffer,index,channels*a.count)
 }
 const data=g.nodes.map(n=>n.mesh===undefined?[]:g.meshes[n.mesh].primitives.map(m=>get(m.attributes.POSITION)))
 const parents=g.nodes.map(()=>-1)
 g.nodes.forEach((n,i)=>{for(const j of n.children||[]){assert(j>i);parents[j]=i}})
 const animations=g.animations.map(a=>a.channels.map(c=>{
   const samp=a.samplers[c.sampler],times=get(samp.input),values=get(samp.output)
   assert.equal(times.length,241)
   assert(times.every((x,i)=>Math.abs(x-i/60)<1.e-6))
   const width=values.length/times.length
   assert.equal(width,c.target.path==='rotation'?4:3)
   return {node:c.target.node,key:c.target.path,width,values}
 }))
 const sha256=createHash('sha256').update(raw).digest('hex')
 return {sha256,g,data,parents,animations}
}
// Binary64 3 x 4 affine matrices in row-major storage.
function tr({translation:[a,b,c],rotation,scale:[i,j,k]}){
 const n=Math.hypot(...rotation),[x,y,z,w]=rotation.map(t=>t/n)
 return [
    (1-2*(y*y+z*z))*i, 2*(x*y-w*z)*j, 2*(x*z+w*y)*k,a,
    2*(x*y+w*z)*i, (1-2*(x*x+z*z))*j, 2*(y*z-w*x)*k,b,
    2*(x*z-w*y)*i, 2*(y*z+w*x)*j, (1-2*(x*x+y*y))*k,c]
}
function multiply(a,b){
 let out=[]
 for(let row=0;row<12;row+=4)for(let col=0;col<4;col++){
    out.push(a[row]*b[col]+a[row+1]*b[col+4]+a[row+2]*b[col+8]+(col===3?a[row+3]:0))
 }
 return out
}
function vertexRange(f,coords,lo,hi){
 let yMin=Infinity
 for(const p of coords)for(let j=0;j<p.length;j+=3){
   const x=p[j],y=p[j+1],z=p[j+2]
   const u=f[0]*x+f[1]*y+f[2]*z+f[3]
   const v=f[4]*x+f[5]*y+f[6]*z+f[7]
   const w=f[8]*x+f[9]*y+f[10]*z+f[11]
   if(u<lo[0])lo[0]=u;if(u>hi[0])hi[0]=u
   if(v<lo[1])lo[1]=v;if(v>hi[1])hi[1]=v
   if(w<lo[2])lo[2]=w;if(w>hi[2])hi[2]=w
   if(v<yMin)yMin=v
 }
 return yMin*1000
}
function report(doc,kind,j,meta){
 const {g,data,parents,animations}=doc
 const nodes=structuredClone(g.nodes)
 const air=kind==='tello',g1=kind==='g1'
 const names=g1?['left_ankle_roll_link','right_ankle_roll_link']:air?['Rotor 1','Rotor 2','Rotor 3','Rotor 4']:
  ['Front left toe','Front right toe','Rear left toe','Rear right toe']
 const ids=names.map(name=>nodes.findIndex(n=>n.name===name))
 assert(ids.every(i=>i>=0))
 const sole=[]
 const trial={clip:g.animations[j].name,frames:241,vertexVisits:0,maxBoundDeltaMm:0,maxPivotDeltaMm:0,maxBottomDeltaMm:0}
 const visits=data.flatMap(s=>s).reduce((a,b)=>a+b.length/3,0)
 const residual=(label,a,b)=>{
    const err=Math.abs(a-b)
    if(!Number.isFinite(err))throw Error('Undefined '+label)
    trial[label]=Math.max(trial[label]||0,err)
 }
 for(let t=0;t<=240;t++){
  for(const {node,key,width,values} of animations[j])nodes[node][key]=Array.from(values.subarray(t*width,(t+1)*width))
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  const m=[],lows=[]
  for(const [i,node] of nodes.entries()){
    const B=tr(node)
    m.push(parents[i]<0?B:multiply(m[parents[i]],B))
    lows.push(vertexRange(m[i],data[i],lo,hi))
  }
  const row=meta.samples[t],ref=row.shape
  for(let i=0;i<3;i++){
    residual('maxBoundDeltaMm',1000*lo[i],ref.low[i])
    residual('maxBoundDeltaMm',1000*hi[i],ref.high[i])
  }
  trial.vertexVisits+=visits
  const points=ids.map((id,h)=>{
   const X=m[id],p=[X[3]*1000,X[7]*1000,X[11]*1000]
   for(let i=0;i<3;i++)residual('maxPivotDeltaMm',p[i],ref.pivots[h][i])
   residual('maxBottomDeltaMm',lows[id],ref.bottoms[h])
   if(air){
    const R=nodes[id].rotation
    const phase=Math.atan2(R[1],R[3])*360/Math.PI
    const a=phase-row.phase[h]
    residual('maxPhaseDeltaDeg',a-360*Math.round(a/360),0)
   }
   return {p,y:lows[id],name:names[h],low:lows[id]<=.5}
  })
  if(g1){
   const center=[0,0,0]
   let total=0
   for(const [id,node] of nodes.entries()){
     const link=node.extras?.urdfLink
     if(!link?.mass)continue
     total+=link.mass
     const [f,l,u]=link.com
     for(let i=0;i<3;i++){
       const r=4*i,A=m[id]
       center[i]+=link.mass*(l*A[r]+u*A[r+1]+f*A[r+2]+A[r+3])
     }
   }
   center.forEach((x,i)=>residual('maxMassCenterDeltaMm',1000*x/total,ref.urdfCenter[i]))
  }
  sole.push(points)
 }
 if(!air){
   trial.noFootBelowBand=[]
   trial.lowPairs=0;trial.flagDisagreements=0;trial.peak={horizontalMm:0}
   for(const [t,links] of sole.entries()){
     const src=meta.samples[t]
     if(!links.some(x=>x.low))trial.noFootBelowBand.push({sample:t,lowestMm:Math.min(...links.map(q=>q.y))})
     for(const [i,a] of links.entries()){
       if(a.low!==(src.legs||src.feet)[i].contact)trial.flagDisagreements++
       if(!a.low||!t||!sole[t-1][i].low)continue
       trial.lowPairs++
       const b=sole[t-1][i]
       const d=Math.hypot(a.p[0]-b.p[0],a.p[2]-b.p[2])
       if(d>trial.peak.horizontalMm)trial.peak={horizontalMm:d,link:a.name,samples:[t-1,t],pivotsMm:[b.p,a.p]}
     }
   }
   assert.equal(trial.flagDisagreements,0)
   assert.equal(trial.lowPairs,meta.shape.stationary)
   assert.deepEqual(trial.noFootBelowBand.map(x=>x.sample),meta.shape.empty)
   assert(Math.abs(trial.peak.horizontalMm-meta.shape.peakStepXZmm)<.001)
 }
 for(const [label,value] of Object.entries(trial))if(label.startsWith('max'))assert(value<.001,label+' mismatch '+value)
 return trial
}
const audit={description:'Independent glTF 2.0 geometry evaluation at exported samples. The floor test compares the lowest attached foot vertex with 0.5 mm. Horizontal distance uses the corresponding pivot between adjacent low samples. Deliberately independent of contact flags at measurement time.',models:{}}
const playback=JSON.parse(readFileSync('studies/playback.json'))
for(const [k,file] of Object.entries({g1:'Unitree-G1.glb',spot:'Spot.glb',tello:'Tello-EDU.glb'})){
 const doc=load(file)
 const trials=[0,1].map(i=>report(doc,k,i,playback.dynamic[k][i]))
 audit.models[k]={sha256:doc.sha256,file,trials}
 for(const t of trials)console.log(k,t.clip,'samples',t.frames,'bounds δ mm',t.maxBoundDeltaMm.toFixed(7),'peak low displacement mm',t.peak?.horizontalMm.toFixed(5)||'n/a')
}
if(process.argv.includes('--write'))writeFileSync('studies/glb-check.json',JSON.stringify(audit,null,2)+'\n')
