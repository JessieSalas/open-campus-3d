// A reader independent of the PlayCanvas exporter. Confirm that the catalog
// round-trips to the actual stored float buffers and covers every triangle.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {createRequire} from 'node:module'
const dir=process.argv[2]||'dist/robot-models'
const validator=process.argv.includes('--khronos')?createRequire(import.meta.url)('gltf-validator'):null
const reports=[]
const input=f=>readFileSync(join(dir,f))
for(const name of ['Unitree-G1','Spot','Tello-EDU']){
 const catalog=JSON.parse(input(name+'.json')),raw=input(name+'.glb')
 assert.equal(catalog.sha256,createHash('sha256').update(raw).digest('hex'))
 assert.equal(raw.toString('ascii',0,4),'glTF')
 assert.equal(raw.readUInt32LE(4),2)
 assert.equal(raw.readUInt32LE(8),raw.length)
 const end=20+raw.readUInt32LE(12)
 const gltf=JSON.parse(raw.toString('utf8',20,end))
 const bin=raw.subarray(end+8)
 assert.equal(bin.length,gltf.buffers[0].byteLength)
 assert.equal(gltf.animations.length,2)
 assert.equal(gltf.nodes.length,catalog.frames.length)
 function array(id){
   const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView],start=v.byteOffset+(a.byteOffset||0)
   const read=a.componentType===5126?Float32Array:Uint16Array
   return new read(bin.buffer,bin.byteOffset+start,v.byteLength/read.BYTES_PER_ELEMENT)
 }
 for(const anim of gltf.animations){
   for(const channel of anim.channels){
     const {input,output}=anim.samplers[channel.sampler],times=array(input),values=array(output)
     const quaternion=channel.target.path==='rotation',width=quaternion?4:3
     assert.equal(times.length,241)
     assert.equal(values.length,width*times.length)
     for(let i=0;i<times.length;i++){
       assert(Math.abs(times[i]-i/60)<1e-6)
       const v=values.subarray(i*width,(i+1)*width)
       assert(v.every(Number.isFinite))
       if(quaternion){
         assert(Math.abs(Math.hypot(...v)-1)<1e-6)
         if(i)assert(v.reduce((a,x,k)=>a+x*values[(i-1)*4+k],0)>0)
       }
     }
   }
 }
 const remaining=new Set(catalog.pieces.map(p=>p.id))
 let triangles=0,rotorRadius=0
 for(const [n,node] of gltf.nodes.entries()){
   if(node.mesh===undefined)continue
   for(const [k,primitive] of gltf.meshes[node.mesh].primitives.entries()){
     const pos=array(primitive.attributes.POSITION),ix=array(primitive.indices)
     let tri=0
     for(const part of catalog.pieces.filter(p=>p.node===n&&p.primitive===k)){
       assert(remaining.delete(part.id));assert.equal(part.firstTriangle,tri)
       assert.equal(part.material,gltf.materials[primitive.material].name)
       tri+=part.triangles
       const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v)
       for(let i=3*part.firstTriangle;i<3*tri;i++){
         const j=ix[i]
         assert(j>=part.firstVertex&&j<part.firstVertex+part.vertices)
         if(part.material==='Spinning blades')rotorRadius=Math.max(rotorRadius,Math.hypot(pos[3*j],pos[3*j+2]))
         for(let a=0;a<3;a++){
           const value=pos[3*j+a]*(name==='Tello-EDU'?1:1000)
           min[a]=Math.min(min[a],value);max[a]=Math.max(max[a],value)
         }
       }
       for(let a=0;a<3;a++)assert(Math.max(Math.abs(part.minMm[a]-min[a]),Math.abs(part.maxMm[a]-max[a]))<.0001)
     }
     assert.equal(tri*3,ix.length);triangles+=tri
   }
 }
 assert.equal(remaining.size,0)
 console.log(name,triangles,'triangles linked to',catalog.pieces.length,'catalog entries')
 if(rotorRadius){
   const axes=gltf.nodes.filter(n=>n.name.startsWith('Rotor ')).map(n=>n.translation)
   assert.equal(axes.length,4)
   let clearance=Infinity
   for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)clearance=Math.min(clearance,Math.hypot(...axes[i].map((x,k)=>x-axes[j][k]))-2*rotorRadius)
   console.log('Tello propeller diameter',2*rotorRadius,'mm. Minimum gap between adjacent swept discs',clearance,'mm.')
   assert(clearance>0&&Math.abs(2*rotorRadius-76.2)<.2)
 }
 if(validator){
   const report=await validator.validateBytes(raw,{uri:catalog.file,writeTimestamp:false})
   reports.push(report)
   assert.equal(report.issues.numErrors+report.issues.numWarnings,0)
 }
}
if(validator)writeFileSync(join(dir,'validation.json'),JSON.stringify(reports,null,2)+'\n')
