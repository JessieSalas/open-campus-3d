// Sample the existing visual solvers on the exact animation schedule used by export-glb.mjs.
// Run from the bundle root with Node 22+. No browser or network required.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {frameObserver,frameSummary} from './frame-study.mjs'
import {createRobot} from './index.mjs'
import {axisTable,deg,models,stem,nframes,fps,about,sources,nice,round,compact,parents,chain,describe,bodyGroup,classOf} from './study.mjs'
const pc=createRequire(import.meta.url)('../engine/playcanvas.min.js')
const gd=new pc.NullGraphicsDevice(),app=new pc.Application(gd.canvas,{graphicsDevice:gd})
const sha=raw=>createHash('sha256').update(raw).digest('hex')
const write=(path,v)=>writeFileSync('studies/'+path,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n')
// Record the actual authoring call path, even when a loop has repeated
// the same visual feature. Use only package-relative file names and line numbers.
Error.stackTraceLimit=35
const sourceFiles=Object.fromEntries(models.map(k=>[k,readFileSync('robots/'+k+'.mjs','utf8')]))
function address(k,p,frame,entities,traces){
 const code=sourceFiles[k]
 let lines=[]
 if(k==='g1'){
   const look={
    'G1 / optic trim':'ribbons(links.head_link,',
    'G1 / cassette gasket':'ribbons(links.torso_link,darkPanels,',
    'G1 / cassette panel':'ribbons(links.torso_link,insets,',
    'G1 / charge display':'ribbons(links.torso_link,[0,1,2,3]'
   }
   const pattern=frame.urdfLink?.file?'const {positions,normals,indices,colors,uvs}=geometry(name)':look[p.assembly]||"'"+p.assembly+"',"
   const line=code.split('\n').findIndex(s=>s.includes(pattern))
   assert(line>=0)
   lines.push(line+1)
 }else{
   const rows=traces.filter(t=>t.node===entities[p.node]&&t.material===p.material&&t.start===p.firstVertex)
   assert.equal(rows.length,1,p.id+' authoring call')
   const t=rows[0]
   assert.equal(t.assembly,p.assembly)
   assert.equal(t.indices,3*p.triangles)
   lines=t.entries
 }
 assert(lines.length>0)
 return {file:'robots/'+k+'.mjs',sha256:sha(code),callsInnermostFirst:lines}
}
const revision='42af0795621533717003885bdcbe1c88266a1ce4'
const hashes=JSON.parse(readFileSync('robots/g1-sha256.json','utf8'))
const audit={method:'Rigid display measurements, metric scene. Local geometric areas use the indexed triangle soup. No hardware measurements.',engine:pc.version,models:{}}
const files={},dynamic={}
const norm=a=>Math.hypot(...a)
const minus=(a,b)=>a.map((v,i)=>v-b[i])
const csv=s=>'"'+String(s??'').replaceAll('"','""')+'"'
const table=[['piece','group','assembly','member','link','node','primitive','material','evidence','triangles','vertices','extent_x_mm','extent_y_mm','extent_z_mm','drawn_area_mm2','centroid_x_mm','centroid_y_mm','centroid_z_mm','axis_chain','notes','paired_axes','origin_file','source_lines_innermost_first']]
const studies=[['piece','clip','trajectory_mm','peak_sample_speed_mm_per_s','peak_rotation_deg_per_s','min_height_mm','max_height_mm']]
const legend={
 axes:'Angle in degrees for G1 and Spot. Signed drawn rotation rate in degrees per second for Tello. Tello rate bounds are a graph scale.',
 geometry:'Area-weighted centroid and summed area in local millimetres computed from rendered triangles, including overlap and back surfaces. The centroid is independent of material density.',
 path:'Each path follows the local surface centroid through full rigid transforms with root motion. Speed is center displacement divided by the 1/60 s sample interval. Rotation is shortest orientation distance over the same interval.',
 poses:'All transforms are parent-relative, ordered by glTF frame ID. XYZ translation, XYZW quaternion. Scale is fixed in each frame definition. Translation units follow the original model JSON.',
 tape:'Base64 little-endian float32 pose matrix. Reshape to [sample, frameID, 7]. Rows in samples use the same first index. Per-sample root is [x,y,z] metres, yaw is radians.',
 basis:'Right-handed world. At heading zero, X left, Y up, Z forward. A G1 native vector (X,Y,Z) maps to display (Y,Z,X). The source URDF fields retain native coordinates.',
 provenance:'See the cited manufacturer descriptions. Geometric records can denote a single visual surface or a collection. They are not a parts order list.'
}
function readGLB(study) {
 const raw=readFileSync(study.file)
 assert.equal(sha(raw),study.sha256)
 const n=raw.readUInt32LE(12),json=JSON.parse(raw.toString('utf8',20,20+n)),bin=raw.subarray(28+n)
 const read=i=>{
   const a=json.accessors[i],b=json.bufferViews[a.bufferView],off=(a.byteOffset||0)+(b.byteOffset||0)
   assert.equal(a.componentType,5126)
   return new Float32Array(bin.buffer,bin.byteOffset+off,a.count*({VEC3:3,VEC4:4,SCALAR:1}[a.type]))
 }
 return json.animations.map(anim=>anim.channels.map(c=>({node:c.target.node,type:c.target.path,
    values:read(anim.samplers[c.sampler].output),times:read(anim.samplers[c.sampler].input)})))
}
function flatten(e){
 const rows=[]
 function visit(e){rows.push(e);for(const child of e.children)visit(child)}
 visit(e);return rows
}
function analyze(k,study,entities,traces) {
 const links=study.frames,par=parents(links)
 const map=new Map(),counts={},occ={}
 let triangles=0,area=0,zero=0,boundError=0
 for(const p of study.pieces){
  const grp=p.assembly+'@'+p.node
  counts[grp]=(counts[grp]||0)+1
 }
 for(const p of study.pieces){
  const link=links[p.node],grp=p.assembly+'@'+p.node
  p.geometryClass=classOf(k,p,link);p.group=bodyGroup(k,p)
  p.comment=describe(k,p,link)
  assert(p.comment.length>15,p.assembly)
  p.member=(occ[grp]=(occ[grp]||0)+1);p.of=counts[grp]
  const mi=entities[p.node].render.meshInstances.filter(mi=>mi.material.name!=='Rotor exposure')[p.primitive]
  assert.equal(mi.material.name,p.material)
  if(!map.has(mi)){
   const pts=[],ix=[]
   mi.mesh.getPositions(pts);mi.mesh.getIndices(ix)
   map.set(mi,{pts,ix})
  }
  const {pts,ix}=map.get(mi),s=k==='tello'?1:1000
  const point=i=>[pts[3*i]*s,pts[3*i+1]*s,pts[3*i+2]*s]
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let j=p.firstVertex;j<p.firstVertex+p.vertices;j++){
   const pos=point(j);pos.forEach((v,i)=>{lo[i]=Math.min(lo[i],v);hi[i]=Math.max(hi[i],v)})
  }
  for(let j=0;j<3;j++)boundError=Math.max(boundError,Math.abs(lo[j]-p.minMm[j]),Math.abs(hi[j]-p.maxMm[j]))
  let A=0,m=[0,0,0],n0=0
  p.zeroAreaFaces=[]
  for(let f=p.firstTriangle;f<p.firstTriangle+p.triangles;f++){
   const j=f*3
   for(let t=j;t<j+3;t++)assert(ix[t]>=p.firstVertex&&ix[t]<p.firstVertex+p.vertices)
   const a=point(ix[j]),b=point(ix[j+1]),c=point(ix[j+2])
   const [u,v,w]=minus(b,a),[r,q,t]=minus(c,a)
   const weight=Math.hypot(v*t-w*q,w*r-u*t,u*q-v*r)/2
   if(weight<1e-12){n0++;p.zeroAreaFaces.push(f-p.firstTriangle)}
   for(let i=0;i<3;i++)m[i]+=weight*(a[i]+b[i]+c[i])/3
   A+=weight
  }
  assert(A>0,p.id)
  triangles+=p.triangles;area+=A;zero+=n0
  p.areaMm2=round(A,7);p.centroidMm=compact(m.map(v=>v/A),7);p.extentMm=compact(minus(hi,lo),5)
  p.ancestry=chain(par,p.node)
  p.axes=study.axes.filter(a=>p.ancestry.includes(a.node)).map(a=>a.id)
  p.pairedAxes=k==='spot'&&p.link.endsWith(' toe')?study.axes.filter(a=>a.group===p.group).map(a=>a.id):[]
  p.origin=address(k,p,link,entities,traces)
  p.source=k==='g1'&&link.urdfLink?.file?'g1-meshes':k==='spot'?'spot-outside':k==='tello'?'tello-body':'local'
  if(k==='g1'&&link.urdfLink?.file)p.sourceSha256=hashes['robots/g1_description/'+link.urdfLink.file]
  if(k==='g1'&&link.urdfLink?.file)assert(p.sourceSha256)
  if(p.sourceSha256)p.stl='https://github.com/unitreerobotics/unitree_ros/blob/'+revision+'/robots/g1_description/'+link.urdfLink.file
  table.push([p.id,p.group,p.assembly,p.member+'/'+p.of,p.link,p.node,p.primitive,p.material,p.geometryClass,p.triangles,p.vertices,...p.extentMm,p.areaMm2,...p.centroidMm,p.axes.map(i=>study.axes[i].tag).join(' / '),p.comment,p.pairedAxes.map(i=>study.axes[i].tag).join(' / '),p.origin.file,p.origin.callsInnermostFirst.join(' / ')])
 }
 assert(boundError<.000051)
 return {file:study.file,sha256:study.sha256,geometry:study.pieces.length,frames:links.length,axes:study.axes.length,
   totalIndexedAreaMm2:round(area,4),triangles,zeroAreaTriangles:zero,maxBoundErrorMm:boundError,trackedSamples:0,maxGLBComponentDifference:0,profiles:[]}
}
function motion(k,study,track,clip,trial,entities){
 const check=audit.models[k]
 const observe=frameObserver(pc,k,study,entities)
 const gu=study.frames.length
 const pose=new Float32Array(nframes*gu*7),samples=[],P=study.pieces
 const centers=P.map(p=>new pc.Vec3(...p.centroidMm.map(v=>k==='tello'?v:v*.001)))
 const positions=P.map(()=>new pc.Vec3()),tmp=new pc.Vec3(),orientations=entities.map(()=>new pc.Quat())
 const trajectory=P.map(()=>[0,0,0,Infinity,-Infinity])
 let x=0,z=0,yaw=0
 const ramp=(t,a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)}
 const rotorMat=[]
 if(k==='tello')for(const mi of entities.flatMap(e=>e.render?.meshInstances||[])) rotorMat[mi.material.name]=mi.material
 if(clip===3)trial.dance()
 const driven=clip===1
 for(let i=0;i<nframes;i++){
  const t=i/fps,dt=i?1/fps:0
  let altitude=0,v=0,lateral=0
  if(clip<2){
   const moving=ramp(t,.15,.58)*(1-ramp(t,2.8,3.3))
   if(k==='tello'){
    altitude=.18*ramp(t,.2,1)*(1-ramp(t,2.5,3.0))
    if(driven){lateral=.19*Math.sin((t-1)*Math.PI*2/1.5)*(t>1&&t<2.5);yaw=.33*ramp(t,1.1,1.6)*(1-ramp(t,2,2.45))}
   }else if(driven)yaw=1.25*ramp(t,.3,2.9)
   else v=(k==='g1'?.88:.96)*moving
  }
  x+=dt*(v*Math.sin(yaw)+lateral*Math.cos(yaw))
  z+=dt*(v*Math.cos(yaw)-lateral*Math.sin(yaw))
  trial.update({dt,x,z,yaw,speed:v,lateral,altitude})
  const s=trial.inspect()
  const q=k==='g1'?study.axes.map(a=>s.joints[a.tag]*deg):k==='spot'?s.legs.flatMap(l=>[l.roll*deg,l.hip*deg,l.knee*deg]):s.degreesPerSecond
  assert(q.length===study.axes.length&&q.every(Number.isFinite))
  const row={root:compact([x,altitude,z],8),yaw:round(yaw,8),speed:round(v),lateral:round(lateral),q:compact(q)}
  if(k==='g1')row.feet=s.feet.map(f=>({ankle:compact(f.ankle,8),orientation:compact(f.orientation,8),contact:f.contact,lift:round(f.lift,8),errorMm:round(f.positionError*1000,8)}))
  if(k==='spot')row.legs=s.legs.map(l=>({toe:compact(l.toe,8),contact:l.contact}))
  if(k==='tello')Object.assign(row,{pitch:round(s.pitchDeg),roll:round(s.rollDeg),yawOffset:round(s.yawOffsetDeg),power:round(s.visualRotorPower),phase:compact(s.bladeAnglesDeg),mix:compact(s.relativeLoad),alpha:[rotorMat['Spinning blades'].opacity,rotorMat['Rotor exposure'].opacity,rotorMat['Flight status'].emissiveIntensity]})
  row.shape=observe(row)
  samples.push(row)
  const angular=[]
  entities.forEach((e,n)=>{
    const j=(i*gu+n)*7
    pose.set(e.getLocalPosition().toArray(),j)
    const r=e.getLocalRotation().toArray(),s=norm(r)
    pose.set(r.map(x=>x/s),j+3)
    const prev=orientations[n],now=e.getRotation()
    const x=now.x*prev.w-prev.x*now.w-now.y*prev.z+now.z*prev.y
    const y=now.y*prev.w-prev.y*now.w-now.z*prev.x+now.x*prev.z
    const z=now.z*prev.w-prev.z*now.w-now.x*prev.y+now.y*prev.x
    const w=prev.w*now.w+prev.x*now.x+prev.y*now.y+prev.z*now.z
    angular.push(i?2*fps*deg*Math.atan2(Math.hypot(x,y,z),Math.abs(w)):0)
    prev.copy(now)
  })
  for(const c of track||[]){
    const width=c.type==='rotation'?4:3,start=(i*gu+c.node)*7+(width===4?3:0)
    assert(Math.abs(c.times[i]-t)<1.e-6)
    let dot=0
    for(let k=0;k<width;k++)dot+=pose[start+k]*c.values[i*width+k]
    const sign=width===4&&dot<0?-1:1
    for(let k=0;k<width;k++)check.maxGLBComponentDifference=Math.max(check.maxGLBComponentDifference,Math.abs(sign*pose[start+k]-c.values[i*width+k]))
    check.trackedSamples++
  }
  P.forEach((p,j)=>{
    const vec=entities[p.node].getWorldTransform().transformPoint(centers[j],tmp)
    const old=positions[j],d=i?1000*old.distance(vec):0,values=trajectory[j]
    values[0]+=d;values[1]=Math.max(values[1],fps*d);values[2]=Math.max(values[2],angular[p.node])
    values[3]=Math.min(values[3],1000*vec.y);values[4]=Math.max(values[4],1000*vec.y)
    old.copy(vec)
  })
 }
 const paths=trajectory.map(a=>compact(a,5))
 const bands=study.axes.map(a=>{
   const series=samples.map(row=>row.q[a.id]),v=series.slice(1).map((x,j)=>(x-series[j])*fps)
   return {min:Math.min(...series),max:Math.max(...series),fastestChange:round(Math.max(...v.map(Math.abs)),5),
           outside:series.filter(x=>x<a.lo-1e-5||x>a.hi+1e-5).length}
 })
 const shape=frameSummary(k,samples)
 const name=about[k].labels[clip]
 if(clip<2){
   check.profiles.push({name,shape,tracks:track.length,samples:samples.length,fullPoseTravelMm:paths.map(r=>r[0]).reduce((a,b)=>Math.max(a,b)),outsideSamples:bands.map(r=>r.outside).reduce((a,b)=>a+b)})
   P.forEach((p,i)=>studies.push([p.id,name,...paths[i]]))
 }
 return {samples,paths,bands,shape,poses:Buffer.from(pose.buffer).toString('base64')}
}
mkdirSync('studies',{recursive:true})
for(const k of models){
 const study=JSON.parse(readFileSync(stem[k]+'.json'));files[k]=study
 const tracks=readGLB(study)
 study.axes=axisTable(k,study.frames);study.parents=parents(study.frames)
 const rows=[]
 for(let clip=0;clip<(k==='g1'?4:3);clip++){
  const traces=[]
  const catalog=t=>{
   const entries=new Error().stack.split('\n').map(line=>line.replaceAll('\\','/').split('/'+k+'.mjs:')[1]).filter(Boolean).map(t=>parseInt(t,10))
   traces.push({...t,entries})
  }
  const trial=createRobot(pc,app,k,{shadow:false,catalog:clip===0?catalog:undefined})
  if(clip===0)trial.update()
  const entities=flatten(trial.root)
  assert.deepEqual(entities.map(e=>e.name),study.frames.map(f=>f.name))
  if(clip===0)audit.models[k]=analyze(k,study,entities,traces)
  rows.push(motion(k,study,tracks[clip],clip,trial,entities))
  trial.destroy()
 }
 dynamic[k]=rows
 const summary=audit.models[k]
 assert(summary.maxGLBComponentDifference<1e-5,JSON.stringify(summary))
 console.log(k,summary.geometry,summary.axes,summary.trackedSamples,summary.maxGLBComponentDifference)
}
app.destroy()
write('measurements.json',{legend,about,sources,revision,hashes,files})
write('audit.json',audit)
write('pieces.csv',table.map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n')
write('paths.csv',studies.map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n')
write('playback.json',JSON.stringify({legend,format:{paths:['pathMm','peakSpeedMm_s','peakRotationDeg_s','minHeightMm','maxHeightMm'],samplesPerClip:nframes,framesPerSecond:fps},dynamic})+'\n')
