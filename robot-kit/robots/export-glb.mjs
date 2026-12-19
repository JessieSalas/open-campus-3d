// Emit portable binary glTF and a component-to-triangle index from the live
// robot factory. Run with Node 22+. Neither a GPU nor network access is needed.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32,deflateSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createRobot,unitreeNotice} from './index.mjs'
import {joints,parts} from './g1-data.mjs'
const pc=createRequire(import.meta.url)('../engine/playcanvas.min.js')
const gd=new pc.NullGraphicsDevice(),app=new pc.Application(gd.canvas,{graphicsDevice:gd})
const dir=process.argv[2]||'dist/robot-models'
mkdirSync(dir,{recursive:true})
const write=(file,bytes)=>writeFileSync(join(dir,file),bytes)
const record=(file,data)=>write(file,JSON.stringify(data,null,2)+'\n')
const filenames={g1:'Unitree-G1',spot:'Spot',tello:'Tello-EDU'}
const speed={g1:.88,spot:.96}
const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4
const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)}
const pad=(b,padding=0)=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,padding)])
const u32=(...n)=>Buffer.from(new Uint32Array(n).buffer)
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const bounds=(a,w)=>{
 const min=Array(w).fill(Infinity),max=Array(w).fill(-Infinity)
 for(let i=0;i<a.length;i++){const k=i%w;assert(Number.isFinite(a[i]));min[k]=Math.min(min[k],a[i]);max[k]=Math.max(max[k],a[i])}
 return {min,max}
}
function png(w,h,pixel){
 const head=Buffer.alloc(13),raw=Buffer.alloc((3*w+1)*h)
 head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=2
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.set(pixel(x,y),(3*w+1)*y+1+x*3)
 function chunk(name,data){
   const b=Buffer.concat([Buffer.from(name),data]),n=Buffer.alloc(4),crc=Buffer.alloc(4)
   n.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(b))
   return Buffer.concat([n,b,crc])
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
const target={vertex:34962,index:34963}
function model(kind){
 const pieces=[],name=filenames[kind]
 const bot=createRobot(pc,app,kind,{shadow:false,catalog:part=>pieces.push(part)})
 bot.update()
 const credit='Open Campus 3D contributors. Original visual contributions licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).'
 const gltf={asset:{generator:'Open Campus 3D • rigid link exporter',version:'2.0',
   copyright:credit+(kind==='g1'?'\n\n'+unitreeNotice:'')},
   scene:0,scenes:[{name,nodes:[0]}],nodes:[],materials:[],meshes:[],animations:[],
   buffers:[{byteLength:0}],bufferViews:[],accessors:[],
   extras:{units:'metres, seconds',basis:'right handed, +X left, +Y up, +Z forward',scope:'Visual approximation. No flight, force or control model.'}}
 const bin=[],body=gltf.buffers[0],materials=new Map(),inventory=[],entities=[]
 function view(bytes,target){
   const section={buffer:0,byteOffset:body.byteLength,byteLength:bytes.length,target}
   const stored=pad(bytes);bin.push(stored);body.byteLength+=stored.length
   return gltf.bufferViews.push(section)-1
 }
 function data(values,w,role='animation',isBound=false){
   assert.equal(values.length%w,0)
   const array=role==='index'?new Uint16Array(values):new Float32Array(values)
   const type=['','SCALAR','VEC2','VEC3','VEC4'][w]
   const acc={bufferView:view(Buffer.from(array.buffer),target[role]),componentType:role==='index'?5123:5126,
     count:array.length/w,type}
   if(isBound)Object.assign(acc,bounds(array,w))
   return gltf.accessors.push(acc)-1
 }
 function texture(bytes){
   gltf.images??=[];gltf.textures??=[]
   gltf.samplers??=[{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071}]
   const source=gltf.images.push({bufferView:view(bytes),mimeType:'image/png'})-1
   return {index:gltf.textures.push({sampler:0,source})-1}
 }
 function surface(m){
   if(materials.has(m))return materials.get(m)
   const vertex=m.diffuseVertexColor||m.emissiveVertexColor
   const paint=kind==='spot'&&m.diffuseVertexColor,print=m.name==='EDU smoked polycarbonate'
   const rgb=vertex?[1,1,1]:[m.diffuse.r,m.diffuse.g,m.diffuse.b].map(linear)
   const pbr={baseColorFactor:[...rgb,1],metallicFactor:paint?1:m.metalness,roughnessFactor:paint?1:Math.max(.07,1-m.gloss)}
   if(paint)pbr.metallicRoughnessTexture=texture(png(8,256,(x,y)=>[255,Math.max(12,255-y),Math.round(255*x/7)]))
   if(print){
     const bytes=m.diffuseMap._levels[0]
     pbr.baseColorTexture=texture(png(512,256,(x,y)=>{const i=4*(512*y+x);return bytes.subarray(i,i+3)}))
   }
   const mat={name:m.name,pbrMetallicRoughness:pbr,doubleSided:m.cull===pc.CULLFACE_NONE}
   if(m.emissiveVertexColor)mat.emissiveFactor=[.18,.55,.19]
   else if(m.emissive.r+m.emissive.g+m.emissive.b>0)mat.emissiveFactor=[m.emissive.r,m.emissive.g,m.emissive.b].map(linear).map(v=>Math.min(1,v*m.emissiveIntensity))
   if(m.clearCoat>0){
     gltf.extensionsUsed=['KHR_materials_clearcoat']
     mat.extensions={KHR_materials_clearcoat:{clearcoatFactor:m.clearCoat,clearcoatRoughnessFactor:1-m.clearCoatGloss}}
   }
   const id=gltf.materials.push(mat)-1
   materials.set(m,id);return id
 }
 function primitive(mi,id,slot){
   const m=mi.material,mesh=mi.mesh,p=[],n=[],ix=[],rgba=[],uv=[]
   mesh.getPositions(p);mesh.getNormals(n);mesh.getIndices(ix)
   assert.equal(p.length,n.length)
   assert(p.length/3<=65535&&ix.every(x=>x>=0&&x<p.length/3))
   for(let i=0;i<n.length;i+=3){
     const d=Math.hypot(n[i],n[i+1],n[i+2])
     if(d>1e-8)for(let j=0;j<3;j++)n[i+j]/=d
     else {n[i]=0;n[i+1]=1;n[i+2]=0}
   }
   const attributes={POSITION:data(p,3,'vertex',true),NORMAL:data(n,3,'vertex')}
   if(m.diffuseVertexColor||m.emissiveVertexColor||m.aoVertexColor){
     mesh.getVertexStream(pc.SEMANTIC_COLOR,rgba)
     const col=[]
     for(let i=0;i<rgba.length;i+=4)for(let c=0;c<3;c++)col.push(m.aoVertexColor?rgba[i]/255:linear(rgba[i+c]/255))
     assert.equal(col.length,p.length)
     attributes.COLOR_0=data(col,3,'vertex')
   }
   if(kind==='spot'&&m.diffuseVertexColor){
     mesh.getVertexStream(pc.SEMANTIC_TEXCOORD1,uv)
     for(let i=0;i<uv.length;i+=2)uv[i+1]=(rgba[2*i+3]+.5)/256
   }
   if(m.name==='EDU smoked polycarbonate')mesh.getVertexStream(pc.SEMANTIC_TEXCOORD0,uv)
   if(uv.length){assert.equal(uv.length/2,p.length/3);attributes.TEXCOORD_0=data(uv,2,'vertex')}
   const group=pieces.filter(b=>b.node===mi.node&&b.material===m.name)
   if(kind==='g1')group.push({assembly:mi.node.name==='Optical accents'?m.name:mi.node.name,start:0,count:p.length/3,first:0,indices:ix.length})
   let end=0,total=0
   for(const b of group){
     assert.equal(b.first,end);assert.equal(b.start,total)
     for(let j=b.first;j<b.first+b.indices;j++)assert(ix[j]>=b.start&&ix[j]<b.start+b.count)
     end+=b.indices;total+=b.count
     const {min,max}=bounds(p.slice(b.start*3,total*3),3)
     const mm=v=>v.map(a=>+(a*(kind==='tello'?1:1000)).toFixed(4))
     inventory.push({id:kind+'-'+String(inventory.length+1).padStart(4,'0'),node:id,link:mi.node.name,primitive:slot,
       assembly:b.assembly,material:m.name,color:b.paint,firstTriangle:b.first/3,triangles:b.indices/3,
       firstVertex:b.start,vertices:b.count,minMm:mm(min),maxMm:mm(max)})
   }
   assert.equal(end,ix.length);assert.equal(total,p.length/3)
   return {attributes,indices:data(ix,1,'index'),material:surface(m)}
 }
 function visit(e){
   const id=entities.push(e)-1
   const node={name:e.name,translation:e.getLocalPosition().toArray(),rotation:norm(e.getLocalRotation().toArray()),scale:e.getLocalScale().toArray()}
   gltf.nodes.push(node)
   if(kind==='g1'&&parts[e.name])node.extras={sourceBasis:'URDF X forward, Y left, Z up',urdfJoint:joints.find(j=>j.child===e.name),urdfLink:parts[e.name]}
   const draws=(e.render?.meshInstances||[]).filter(x=>x.material.name!=='Rotor exposure')
   if(draws.length)node.mesh=gltf.meshes.push({name:e.name,primitives:draws.map((mi,k)=>primitive(mi,id,k))})-1
   if(e.children.length)node.children=e.children.map(visit)
   return id
 }
 visit(bot.root)
 const frames=241,fps=60
 const times=data(Array.from({length:frames},(_,i)=>i/fps),1,'animation',true)
 function clip(label,trial,run){
   const animation={name:label,channels:[],samplers:[]}
   const objects=[]
   function walk(e){objects.push(e);for(const c of e.children)walk(c)}
   walk(trial.root)
   assert.deepEqual(objects.map(x=>x.name),entities.map(x=>x.name))
   const tracks=objects.map(()=>({translation:[],rotation:[]}))
   let x=0,z=0,yaw=0
   const ramp=(t,a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)}
   for(let i=0;i<frames;i++){
     const t=i/fps,dt=i?1/fps:0
     const moving=ramp(t,.15,.58)*(1-ramp(t,2.8,3.3))
     let altitude=0,v=0,lateral=0
     if(kind==='tello'){
       altitude=.18*ramp(t,.2,1)*(1-ramp(t,2.5,3.0))
       if(run){lateral=.19*Math.sin((t-1)*Math.PI*2/1.5)*(t>1&&t<2.5);yaw=.33*ramp(t,1.1,1.6)*(1-ramp(t,2,2.45))}
     }else if(run)yaw=1.25*ramp(t,.3,2.9)
     else v=speed[kind]*moving
     x+=dt*(v*Math.sin(yaw)+lateral*Math.cos(yaw))
     z+=dt*(v*Math.cos(yaw)-lateral*Math.sin(yaw))
     trial.update({dt,x,z,yaw,speed:v,lateral,altitude})
     for(const [k,e] of objects.entries()){
       const track=tracks[k]
       track.translation.push(...e.getLocalPosition().toArray())
       const q=norm(e.getLocalRotation().toArray()),a=track.rotation
       // Prevent a file reader from interpolating through the antipode.
       const sign=i&&q.reduce((s,v,j)=>s+v*a[a.length-4+j],0)<0?-1:1
       a.push(...q.map(v=>v*sign))
     }
   }
   for(const [node,track] of tracks.entries())for(const [path,values] of Object.entries(track)){
     const w=path==='rotation'?4:3
     if(values.every((x,i)=>Math.abs(x-values[i%w])<1e-8))continue
     const sampler=animation.samplers.push({input:times,output:data(values,w),interpolation:'LINEAR'})-1
     animation.channels.push({sampler,target:{node,path}})
   }
   assert(animation.channels.length>=5)
   gltf.animations.push(animation);trial.destroy()
 }
 clip(kind==='tello'?'Rise and settle':'Walk with root motion',bot,false)
 clip(kind==='tello'?'Bank, yaw and land':'Turn in place',createRobot(pc,app,kind,{shadow:false}),true)
 const json=pad(Buffer.from(JSON.stringify(gltf)),32),binary=Buffer.concat(bin)
 const bytes=Buffer.concat([u32(0x46546c67,2,28+json.length+binary.length,json.length,0x4e4f534a),json,u32(binary.length,0x004e4942),binary])
 write(name+'.glb',bytes)
 const info={file:name+'.glb',sha256:hash(bytes),bytes:bytes.length,
   units:'Local component bounds in mm. Zero-based glTF node and primitive indices, triangle offsets within each primitive.',
   pose:'Mesh coordinates before joint or world transforms. Rigid subpieces share a material batch.',
   frames:gltf.nodes.map(({name,translation,rotation,scale,children,extras},id)=>({id,name,translation,rotation,scale,children,...extras})),
   animations:gltf.animations.map(({name,channels})=>({name,channels:channels.length,fps,frames})),
   unitsOfTranslation:kind==='tello'?'metres, except rotor children of Flight deck in mm due to its scale of 0.001':'metres',
   definitions:'Quaternion order x,y,z,w. G1 urdfJoint and urdfLink use the original Unitree basis. Auxiliary optics are independent fittings.',
   pieces:inventory}
 record(name+'.json',info)
 console.log(name,bytes.length,'bytes,',inventory.length,'pieces,',inventory.reduce((s,p)=>s+p.triangles,0),'triangles,',info.animations)
}
for(const kind of Object.keys(filenames))model(kind)
app.destroy()
