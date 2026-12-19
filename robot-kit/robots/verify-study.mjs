// Numeric regression, no network or window. Run from the package root on Node 22+.
import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {createRobot} from './index.mjs'
import {models,principal,movingAxes,fps} from './study.mjs'
import {indexRobot,triangle,subset,position,apply,pick,sampleSurface,trajectory,measurement,movement,direction} from './lab-geometry.mjs'
const pc=createRequire(import.meta.url)('../engine/playcanvas.min.js')
const device=new pc.NullGraphicsDevice(),app=new pc.Application(device.canvas,{graphicsDevice:device})
const load=name=>JSON.parse(readFileSync('studies/'+name+'.json'))
const {dynamic}=load('playback'),{files}=load('measurements'),{models:checks}=load('audit')
const report={description:'Offline drawing geometry and sampled motion. All coordinates and distances here are model measurements.',models:{}}
const norm=(v,w)=>Math.hypot(...v.map((x,i)=>w[i]-x))
const sum=a=>a.reduce((x,y)=>x+y,0)
const v=(x,y,z)=>new pc.Vec3(x,y,z)
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
function glb(path){
 const raw=readFileSync(path),n=raw.readUInt32LE(12),json=JSON.parse(raw.toString('utf8',20,20+n))
 function read(i){
  const a=json.accessors[i],b=json.bufferViews[a.bufferView]
  const off=28+n+(a.byteOffset||0)+(b.byteOffset||0)
  assert.equal(b.byteStride,undefined)
  return a.componentType===5126?new Float32Array(raw.buffer,raw.byteOffset+off,a.count*3):new Uint16Array(raw.buffer,raw.byteOffset+off,a.count)
 }
 return (node,primitive)=>{
  const m=json.meshes[json.nodes[node].mesh].primitives[primitive]
  return {pos:read(m.attributes.POSITION),ix:read(m.indices)}
 }
}
for(const k of models){
 const bank=files[k],expected=checks[k],clips=dynamic[k]
 const strict=glb(bank.file)
 const bot=createRobot(pc,app,k,{shadow:false})
 bot.update()
 const state=indexRobot(bot,bank,k)
 assert.equal(sha(bank.file),bank.sha256)
 assert.equal(state.items.length,expected.geometry)
 assert.equal(state.nodes.length,expected.frames)
 assert.equal(bank.axes.length,expected.axes)
 for(const a of bank.axes){
  assert(a.lo<a.hi)
  assert(Number.isFinite(a.lo+a.hi))
  assert(principal(bank,a.id).p.axes.includes(a.id))
 }
 const data={triangles:0,pieces:0,axes:bank.axes.length,rayHits:0,zero:0,clonedScalars:0,checkedPaths:0,summedTracks:0}
 report.models[k]=data
 const max=(tag,x)=>{assert(Number.isFinite(x));data[tag]=Math.max(data[tag]||0,x)}
 const filesig=sha('robots/'+k+'.mjs')
 const vertexBuffers=new Map(),primitives=new Map()
 const clip=clips[0],anchors=[]
 apply(state,bank,clip,80)
 for(const item of state.items){
  const {p,i,mi,ix,pos}=item
  assert.equal(p.origin.sha256,filesig)
  assert(p.origin.callsInnermostFirst.every(x=>Number.isInteger(x)&&x>0))
  if(k==='g1'&&p.source==='g1-meshes')assert(p.stl.endsWith(bank.frames[p.node].urdfLink.file))
  if(k==='spot'&&p.link.endsWith(' toe'))assert.equal(movingAxes(p).length,3)
  data.pieces++
  // Test the actual GPU-accessible attribute streams used by the isolated view.
  const cut=subset(pc,device,item)
  const cutIndices=[]
  cut.getIndices(cutIndices)
  assert.equal(cutIndices.length,3*p.triangles)
  const srcKey=p.node+'/'+p.primitive
  if(!primitives.has(srcKey))primitives.set(srcKey,strict(p.node,p.primitive))
  const src=primitives.get(srcKey)
  for(let j=0;j<cutIndices.length;j++){
    const z=j+3*p.firstTriangle
    assert.equal(cutIndices[j],ix[z]-p.firstVertex)
    assert.equal(src.ix[z],ix[z])
  }
  data.clonedScalars+=cutIndices.length
  for(const {name,numComponents} of mi.mesh.vertexBuffer.format.elements){
    const from=srcKey+'/'+name
    if(!vertexBuffers.has(from)){
      const values=[];mi.mesh.getVertexStream(name,values)
      vertexBuffers.set(from,values)
    }
    const original=vertexBuffers.get(from),slice=[]
    cut.getVertexStream(name,slice)
    assert.equal(slice.length,p.vertices*numComponents)
    for(let j=0;j<slice.length;j++){
      const z=j+p.firstVertex*numComponents
      assert.equal(slice[j],original[z])
      if(name===pc.SEMANTIC_POSITION){
       assert.equal(src.pos[z],pos[z])
       assert.equal(pos[z],slice[j])
      }
    }
    data.clonedScalars+=slice.length
  }
  cut.destroy()
  // Index and measure every face. A normal ray at the largest face provides
  // a known non-grazing first-hit test in each isolated record.
  let best=null,A=0
  for(let j=0;j<p.triangles;j++){
    const f=triangle(item,j,state.xyz)
    if(!f.localNormal)data.zero++
    if(!best||f.areaMm2>best.areaMm2)best=f
    data.triangles++
    A+=f.areaMm2
  }
  assert(best?.localNormal)
  max('summedAreaErrorMm2',Math.abs(A-p.areaMm2))
  const base=position(pc,state,p,best.centerMm)
  const normal=state.nodes[p.node].getWorldTransform().transformVector(v(...best.localNormal)).normalize()
  const origin=base.clone().add(normal.clone().mulScalar(.000002))
  const hit=pick(pc,state,origin,normal.clone().mulScalar(-1),i)
  assert(hit,'Ray missed '+p.id)
  assert.equal(hit.index,i)
  assert.equal(hit.piece,p.id)
  assert(Math.abs(sum(hit.barycentric)-1)<1.e-10)
  const pt=sampleSurface(item,hit.localTriangle,hit.barycentric,state.xyz)
  max('barycentricErrorMm',norm(pt,hit.localMm))
  max('normalRayErrorMm',norm(pt,best.centerMm))
  data.rayHits++
  anchors.push(hit)
 }
 assert.equal(data.triangles,expected.triangles)
 assert.equal(data.zero,expected.zeroAreaTriangles)
 assert(data.summedAreaErrorMm2<1.e-6&&data.barycentricErrorMm<.00001&&data.normalRayErrorMm<.003)
 // Every exported path must agree with reconstruction from the compact local
 // transform tape, without stepping the solver or reading any saved GLB motion.
 for(const [z,clip] of clips.entries()){
  for(const inst of [0,9,54,109,117,201,240]){
   apply(state,bank,clip,inst)
   for(const a of bank.axes)max('axisNormError',Math.abs(1-direction(pc,state,a).length()))
  }
  if(z>1)continue
  const t=z===0?89:195,root=apply(state,bank,clip,t).root
  const p=anchors.filter((_,i)=>i%Math.ceil(anchors.length/24)===0)
  for(const [i,a] of p.entries()){
   const b=p[(i+1)%p.length]
   const pair=measurement(pc,bank,k,clip,[a,b])
   assert.equal(pair.lengths.length,241)
   const actual=[a,b].map(h=>position(pc,state,bank.pieces[h.index],h.localMm))
   max('distanceErrorMm',Math.abs(1000*actual[0].distance(actual[1])-pair.lengths[t]))
  }
  for(const p of bank.pieces){
   const path=trajectory(pc,bank,k,clip,p)
   const steps=path.slice(1).map((row,j)=>norm(row,path[j]))
   const m=position(pc,state,p).toArray().map((x,i)=>1000*(x+(i===1?0:root[i])))
   max('pointErrorMm',norm(m,path[t]))
   const [total,speed,ang,lo,hi]=clip.paths[data.checkedPaths%bank.pieces.length]
   max('pathErrorMm',Math.abs(sum(steps)-total))
   max('speedErrorMm_s',Math.abs(Math.max(...steps)*fps-speed))
   max('heightErrorMm',Math.abs(Math.min(...path.map(q=>q[1]))-lo))
   max('heightErrorMm',Math.abs(Math.max(...path.map(q=>q[1]))-hi))
   data.checkedPaths++
   const sm=movement(pc,bank,k,clip,p,t)
   const expected=path[t+1].map((x,i)=>fps*.5*(x-path[t-1][i]))
   const measured=[0,1,2].map(i=>sum(sm.terms.map(c=>c.velocity[i])))
   max('sumErrorMm_s',norm(sm.velocity,measured))
   max('tapeVelocityErrorMm_s',norm(expected,measured))
   data.summedTracks++
  }
 }
 assert(data.sumErrorMm_s<1.e-7&&data.tapeVelocityErrorMm_s<.06)
 assert(data.pointErrorMm<.001&&data.distanceErrorMm<.001&&data.pathErrorMm<.05&&data.speedErrorMm_s<.06&&data.heightErrorMm<.001)
 console.log(k,JSON.stringify(data))
 bot.destroy()
}
app.destroy()
if(process.argv.includes('--write'))writeFileSync('studies/verification.json',JSON.stringify(report,null,2)+'\n')
