// Standalone audit, run with Node 22+. No web requests or hardware interfaces.
import assert from 'node:assert/strict'
import {writeFileSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {joints,parts,surfaces,unitreeNotice} from './g1-data.mjs'
import {createRobot,createDaylight} from './index.mjs'
import {shadows} from './shadow.mjs'
const pc=createRequire(import.meta.url)('../engine/playcanvas.min.js')
const gd=new pc.NullGraphicsDevice(),app=new pc.Application(gd.canvas,{graphicsDevice:gd})
const out=[]
const line=(value='')=>out.push(value)
const table=(header,rows)=>{
 line('| '+header.join(' | ')+' |')
 line('|'+header.map(()=>'---').join('|')+'|')
 for(const row of rows)line('| '+row.map(x=>String(x).replaceAll('|','&#124;')).join(' | ')+' |')
 line()
}
assert.equal(unitreeNotice,readFileSync(new URL('./UNITREE-LICENSE.txt',import.meta.url),'utf8'))
const links=joints.filter(j=>j.axis)
assert.equal(links.length,29)
assert.equal(Object.keys(parts).length,40)
assert.equal(Object.keys(surfaces).length,36)
const probe=createDaylight(pc,app,[.21,1,-.32])
assert.equal(probe.width,512)
probe.destroy()
line('# Robot geometry and motion audit')
line()
line('Generated with `node robots/audit.mjs --write` from the distribution root. This is a repeatable test of emitted meshes, transforms and state. It does not measure a physical robot. Coordinates below use the viewer frame unless specified.')
line()
line('## Geometry')
line()
line('The first pose is at zero elapsed time, unit scale and zero yaw. Bounds enclose transformed vertices in metres. All draws include auxiliary geometry, including the translucent rotor exposure discs even at zero opacity. The draw count excludes shadow passes. Vertices shared by multiple surfaces are counted in each draw.')
line()
const extent=()=>({lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]})
const fmt=(vec,n=5)=>vec.map(x=>x.toFixed(n)).join(', ')
const inventory={},summary=[]
function geometry(kind,bot) {
 const whole=extent(),components=[]
 let v=0,t=0
 for(const r of bot.root.findComponents('render'))for(const mi of r.meshInstances){
  const p=[],i=[],box=extent(),m=mi.node.getWorldTransform(),pt=new pc.Vec3()
  mi.mesh.getPositions(p)
  mi.mesh.getIndices(i)
  assert.equal(i.length%3,0)
  assert(i.every(index=>index>=0&&index<p.length/3))
  for(let j=0;j<p.length;j+=3){
   pt.set(p[j],p[j+1],p[j+2]);m.transformPoint(pt,pt)
   const xyz=pt.toArray()
   for(let k=0;k<3;k++){
    assert(Number.isFinite(xyz[k]))
    for(const b of [box,whole]){
     b.lo[k]=Math.min(b.lo[k],xyz[k]); b.hi[k]=Math.max(b.hi[k],xyz[k])
    }
   }
  }
  v+=p.length/3;t+=i.length/3
  components.push([mi.node.name,mi.material.name,p.length/3,i.length/3,fmt(box.lo),fmt(box.hi)])
 }
 inventory[kind]=components
 const dims=whole.hi.map((p,k)=>p-whole.lo[k])
 summary.push([kind,components.length,v,t,fmt(dims),whole.lo[1].toFixed(6)])
 assert(Math.abs(whole.lo[1])<.01)
}
const dt=1/60
const residuals=[],range=x=>Math.max(0,...x)
const norm=(a,b)=>Math.hypot(...a.map((t,i)=>t-b[i]))
const world=(node,v)=>node.getWorldTransform().transformPoint(new pc.Vec3(...v)).toArray()
const spotLinks=[]
for(const end of ['Front','Rear'])for(const side of ['left','right'])spotLinks.push(end+' '+side)
const values=new Map(links.map(j=>[j.name,[Infinity,-Infinity,0]]))
const ranges={}
for(const kind of ['g1','spot','tello']){
 const bot=createRobot(pc,app,kind)
 bot.update()
 geometry(kind,bot)
 const layers=app.scene.layers,layerCount=layers.layerList.length
 const shadow=shadows(pc,app,layers.getLayerById(pc.LAYERID_WORLD),bot.root,kind,1,[.21,1,-.32],.003)
 shadow.update({x:0,y:0,z:0,altitude:0,light:1},bot.inspect())
 assert.equal(layers.layerList.length,layerCount+1)
 shadow.destroy()
 assert.equal(layers.layerList.length,layerCount)
 if(kind==='tello'){
   const state=()=>bot.inspect()
   const accel=(speed=0,lateral=0,yaw=0)=>{
     const test=createRobot(pc,app,'tello',{shadow:false})
     for(let i=0;i<120;i++)test.update({dt,altitude:.55})
     test.update({dt,altitude:.55,speed,lateral,yaw})
     const {relativeLoad:r,degreesPerSecond:w}=test.inspect()
     assert.deepEqual(w.map(Math.sign),[-1,1,1,-1])
     // Model torque signs for a positive pitch, left acceleration or yaw.
     const moments=[r[0]-r[1]+r[2]-r[3],-r[0]-r[1]+r[2]+r[3],r[0]-r[1]-r[2]+r[3]]
     for(let i=0;i<120;i++)test.update({dt,altitude:.55,speed,lateral,yaw})
     const loads=test.inspect().relativeLoad
     assert(Math.max(...loads)-Math.min(...loads)<1e-6)
     test.destroy()
     return moments
   }
   assert(accel(1)[0]>0)
   assert(accel(0,1)[1]<0)
   assert(accel(0,0,.025)[2]>0)
   assert(accel(-1)[0]<0)
   assert(accel(0,-1)[1]>0)
   assert(accel(0,0,-.025)[2]<0)
   for(let i=0;i<120;i++)bot.update({dt,altitude:Math.min(.7,i*dt),speed:1.5,lateral:.9,yaw:.4*i*dt})
   assert.equal(state().visualRotorPower,1)
   assert(state().pitchDeg>0&&state().rollDeg<0)
   const r=state().degreesPerSecond
   assert.equal(r.filter(v=>v>0).length,2)
   assert.equal(r.filter(v=>v<0).length,2)
   for(let i=0;i<240;i++)bot.update({dt,altitude:Math.max(0,.7-i*dt)})
   assert.equal(state().visualRotorPower,0)
   assert(state().degreesPerSecond.every(x=>x===0))
   assert.equal(state().pitchDeg+state().rollDeg,0)
 }else{
  const tracks=[['Forward',1,0,0],['Reverse',-.65,0,0],['Curve',.8,0,.5],['Turn',0,0,1],['Diagonal',.65,.22,0]]
  const fast=kind==='g1'?1.45:1.55
  tracks.push(['Fast',fast,0,0],['Fast turn',fast,0,1.94],['Tight turn',0,0,1.94],['Retreat',-fast,0,-1.94])
  if(kind==='g1')tracks.push(['Dance',0,0,0])
  let x=0,z=0,yaw=0
  for(const [name,speed,lateral,rate] of tracks){
    for(let i=0;i<30;i++)bot.update({dt,x,z,yaw})
    if(name==='Dance')assert(bot.dance())
    const planted=[],slip=[],error=[],fk=[],lifts=[]
    let prev={},last=bot.inspect()
    for(let i=0;i<360;i++){
     yaw+=rate*dt
     x+=(speed*Math.sin(yaw)+lateral*Math.cos(yaw))*dt
     z+=(speed*Math.cos(yaw)-lateral*Math.sin(yaw))*dt
     bot.update({dt,x,z,yaw,speed,lateral})
     const s=bot.inspect(),feet={}
     if(kind==='g1'){
       for(const j of links){
         const q=s.joints[j.name],v=values.get(j.name)
         assert(q>=j.lower&&q<=j.upper)
         v[0]=Math.min(v[0],q);v[1]=Math.max(v[1],q)
         v[2]=Math.max(v[2],Math.abs(q-last.joints[j.name])/dt)
       }
       for(const foot of s.feet){
         const pos=bot.root.findByName(foot.side+'_ankle_roll_link').getPosition().toArray()
         fk.push(norm(pos,world(bot.root,foot.ankle)))
         error.push(foot.positionError)
         if(foot.contact)feet[foot.side]=pos
         lifts.push(foot.ankle[1]-.0354)
       }
     }else {
       for(const [k,leg] of s.legs.entries()){
        assert(Math.abs(leg.roll)<=Math.PI/4)
        assert(Math.abs(leg.hip-50*Math.PI/180)<=91*Math.PI/180)
        assert(-leg.knee>=14*Math.PI/180-1e-6&&-leg.knee<=160*Math.PI/180)
        const rec=ranges[leg.id]??=Array.from({length:3},()=>[Infinity,-Infinity,0])
        for(const [a,field] of ['roll','hip','knee'].entries()){
          const r=rec[a],angle=leg[field]
          r[0]=Math.min(r[0],angle);r[1]=Math.max(r[1],angle)
          r[2]=Math.max(r[2],Math.abs(angle-last.legs[k][field])/dt)
        }
        const nodes=['upper','lower','toe'].map(id=>bot.root.findByName(spotLinks[k]+' '+id))
        assert.equal(nodes[1].parent,nodes[0])
        assert.equal(nodes[0].parent.parent.name,'Chassis')
        fk.push(norm(world(nodes[0],[0,-.293,0]),nodes[1].getPosition().toArray()))
        fk.push(norm(world(nodes[1],[0,-.298,0]),nodes[2].getPosition().toArray()))
        if(leg.contact)feet[leg.id]=world(bot.root,leg.toe)
        lifts.push(leg.toe[1]-.032)
       }
     }
     planted.push(Object.keys(feet).length)
     if(i>=60)for(const id in feet)if(prev[id])slip.push(norm(feet[id],prev[id]))
     prev=feet;last=s
    }
    const mm=x=>(x*1000).toFixed(4)
    const p95=x=>x.sort((a,b)=>a-b)[Math.floor(.95*x.length)]
    const row=[kind,name,Math.min(...planted),mm(range(lifts)),mm(range(fk)),error.length?mm(range(error)):'—',mm(p95(slip)),mm(range(slip))]
    residuals.push(row)
    assert(Math.min(...planted)>0)
    assert(range(lifts)>.01)
    assert(range(fk)<.00001)
    assert(range(error)<.001)
    assert(slip.length>200)
    assert(p95(slip)<.0005&&range(slip)<(name==='Dance'?.001:.00051),kind+' / '+name+' drift')
  }
  bot.update({dt,speed:.4})
  if(kind==='g1')assert(!bot.inspect().dancing)
  for(let i=0;i<35;i++)bot.update({dt})
  const state=bot.inspect()
  assert((state.feet||state.legs).every(p=>p.contact))
 }
 bot.destroy();bot.destroy()
}
app.destroy()
table(['Model','Draws','Vertices','Triangles','Width, height, length','Lowest Y'],summary)
line('## Scripted trials')
line()
line('Each segment runs for six seconds at 60 frames/s, preceded by half a second at rest. In order, the trials use 1 m/s forward, 0.65 m/s backward, 0.8 m/s with 0.5 rad/s yaw, 1 rad/s in place, then 0.65 m/s forward with 0.22 m/s lateral. The next four profiles use maximum viewer speed (1.45 m/s G1, 1.55 m/s Spot) straight ahead, maximum speed with 1.94 rad/s yaw, a stationary 1.94 rad/s turn, then maximum reverse speed with −1.94 rad/s yaw. Only G1 has the final stationary dance segment. Additional Tello trials verify alternating rotor directions, differential loading during pitch, roll and yaw transients, equalized loading during steady translation, and zero power, tilt and blade rates on landing. Layer creation and teardown run against a null graphics device. GPU shaders are not evaluated here.')
line()
line('Support is the minimum simultaneous near-ground foot count. A support sample is within 0.5 mm of the planned contact height. Lift is the largest vertical excursion of an ankle or paw above its resting height. Chain error compares the runtime transform of the endpoint to the solved position. For Spot it includes both upper and lower endpoints. IK error compares the solved G1 ankle with its requested position. Drift measures the 3D displacement of a supporting pivot between successive contact frames, after a 1 s warm-up, without subtracting residual lift. Values are rounded to expose small solver differences. A zero drift score does not imply physical balance.')
line()
table(['Robot','Trial','Support','Peak lift mm','Max chain mm','Max IK mm','p95 drift mm/frame','Max drift mm/frame'],residuals)
line('## Spot leg angle traces')
line()
line('Observed minimum and maximum in radians followed by the peak sampled absolute angular speed in rad/s. The hip pivots follow the rotating chassis. Hip roll is measured about the chassis fore–aft axis. Pitch is measured about the resulting local lateral axis. The knee is relative to the thigh. These are drawing coordinates. For both Spot and G1, angular speeds use two successive 60 Hz frames within each six-second trial and include the first step from rest. Inter-trial resets are excluded.')
line()
table(['Leg','Hip roll','Hip pitch','Knee pitch'],Object.entries(ranges).map(([k,r])=>[k,...r.map(v=>fmt(v))]))
for(const j of links)assert(values.get(j.name)[2]<=j.velocity,j.name+' exceeds the trajectory speed envelope')
line('## G1 axes')
line()
line('The next three tables use original Unitree URDF coordinates and joint names. Positive X points forward, Y left, Z upward. Offsets are metres. Roll, pitch and yaw, angular limits and observed simulation extrema are radians. Speeds in rad/s and efforts in N m are URDF metadata. Only position limits are enforced.')
line()
table(['Joint','Axis','Limits','Speed','Effort','Observed min, max, peak speed'],links.map(j=>[j.name,j.axis.join(', '),[j.lower,j.upper].join(', '),j.velocity,j.effort,fmt(values.get(j.name))]))
line('## G1 frame graph')
line()
table(['Parent','Child','XYZ','RPY','Joint'],joints.map(j=>[j.parent,j.child,j.xyz.join(', '),j.rpy.join(', '),j.axis?j.name:'Fixed ('+j.name+')']))
line('## G1 link masses and centres')
line()
line('The URDF link masses sum to '+Object.values(parts).reduce((a,b)=>a+(b.mass||0),0).toFixed(8)+' kg. This sum describes the selected asset variant. An em dash marks an omitted field. Inertia coefficients are in kg m², ordered xx, xy, xz, yy, yz, zz.')
line()
table(['Link','Mass kg','COM m','Inertia'],Object.entries(parts).map(([k,v])=>[k,v.mass??'—',v.com?.join(', ')||'—',v.inertia?['ixx','ixy','ixz','iyy','iyz','izz'].map(c=>v.inertia[c]).join(', '):'—']))
for(const [k,v] of Object.entries(inventory)){
 line('## '+k+' emitted surfaces')
 line()
 table(['Node','Finish','Vertices','Triangles','Minimum XYZ m','Maximum XYZ m'],v)
}
if(process.argv.includes('--write'))writeFileSync(new URL('./AUDIT.md',import.meta.url),out.join('\n'))
console.table(summary);console.table(residuals)
