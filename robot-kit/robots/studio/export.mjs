// Export rigged parts and camera poses for an independent software render.
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import {createRobot} from '../index.mjs'
const require=createRequire(import.meta.url)
const pc=require('../../engine/playcanvas.min.js')
const dir=process.argv[2]||'.'
fs.mkdirSync(dir,{recursive:true})
const gd=new pc.NullGraphicsDevice(),app=new pc.Application(gd.canvas,{graphicsDevice:gd})
const out=fs.openSync(path.join(dir,'sequence.bin'),'w')
const write=a=>fs.writeSync(out,a),uint=(...x)=>write(new Uint32Array(x)),real=(...x)=>write(new Float32Array(x))
const sequence=['g1','spot','tello']
const clips=90
uint(sequence.length,clips)
for(const kind of sequence){
 const bot=createRobot(pc,app,kind,{shadow:false})
 const all=bot.root.findComponents('render').flatMap(r=>r.meshInstances).filter(mi=>mi.material.name!=='Rotor exposure')
 uint(all.length)
 let stats=[0,0]
 for(const mi of all){
   const mesh=mi.mesh,m=mi.material
   const xyz=[],idx=[],normal=[],rgba=[],uv=[]
   mesh.getPositions(xyz);mesh.getNormals(normal);mesh.getIndices(idx)
   mesh.getVertexStream(pc.SEMANTIC_COLOR,rgba)
   mesh.getVertexStream(pc.SEMANTIC_TEXCOORD0,uv)
   const vert=new Float32Array(xyz.length/3*13)
   const useRGB=m.diffuseVertexColor||m.emissiveVertexColor
   const glow=m.emissiveVertexColor||m.emissive.r+m.emissive.g+m.emissive.b>.04
   const print=m.name.includes('smoked polycarbonate')
   let tex
   if(print)tex=m.diffuseMap._levels[0]
   for(let i=0;i<xyz.length/3;i++){
     const o=13*i,j=3*i
     for(let k=0;k<3;k++){
       vert[o+k]=xyz[j+k]
       vert[o+3+k]=normal[j+k]
       let value=useRGB?rgba[4*i+k]/255:[m.diffuse.r,m.diffuse.g,m.diffuse.b][k]
       if(m.aoVertexColor)value*=Math.sqrt(rgba[i*4]/255)
       vert[o+6+k]=value
     }
     vert[o+11]=uv[i*2]||0;vert[o+12]=uv[i*2+1]||0
     vert[o+9]=glow?2:kind==='spot'?rgba[4*i+3]/255:m.gloss
     vert[o+10]=m.name.startsWith('Spot')?.11:m.metalness
   }
   uint(xyz.length/3,idx.length,(m.cull===pc.CULLFACE_NONE?1:0)+(tex?2:0))
   if(tex)write(tex)
   write(vert);write(new Uint32Array(idx))
   stats[0]+=xyz.length/3;stats[1]+=idx.length/3
 }
 console.log(kind,'draws',all.length,'vertices',stats[0],'triangles',stats[1])
 let z=0
 const ease=t=>t*t*(3-2*t)
 for(let i=0;i<clips;i++){
   const u=i/(clips-1),s=ease(u)
   const tq=ease(Math.max(0,Math.min(1,(u-.13)*2.8)))
   const speed=kind==='g1'?.78*tq:kind==='spot'?1.03*tq:0
   z+=speed/30
   const altitude=kind==='tello'?.079*tq:0
   for(let k=0;k<2;k++)bot.update({dt:1/60,speed,altitude})
   const [yaw,tilt,look,range]=kind==='g1'?[.16+1.02*s,.124,.674,1.66]:
    kind==='spot'?[1.48-1.09*s,.239,.27,1.17]:
    [-.58+1.40*s,.55-.35*s,.023+.069*tq,.18+.047*s]
   real(yaw,tilt,look,range,z)
   for(const mi of all)write(new Float32Array(mi.node.getWorldTransform().data))
 }
 bot.destroy()
}
fs.closeSync(out)
app.destroy()
