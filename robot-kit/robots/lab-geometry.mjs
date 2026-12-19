// Exact triangle ownership is established by the same preorder and primitive
// filter as export-glb.mjs. Link display names are intentionally not unique.
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
export function allNodes(root){
 const a=[]
 const visit=e=>{a.push(e);for(const c of e.children)visit(c)}
 visit(root)
 return a
}
const scaleOf=kind=>kind==='tello'?1:1000
export function indexRobot(bot,meta,kind){
 const nodes=allNodes(bot.root)
 const xyz=scaleOf(kind)
 if(nodes.length!==meta.frames.length||nodes.some((e,i)=>meta.frames[i].name!==e.name))throw Error('Model frame inventory changed')
 const all=nodes.flatMap(e=>e.render?.meshInstances||[]),streams=new Map()
 const batches=nodes.map(e=>(e.render?.meshInstances||[]).filter(m=>m.material.name!=='Rotor exposure'))
 const items=meta.pieces.map((p,i)=>{
   const mi=batches[p.node][p.primitive],mesh=mi.mesh
   if(mi.node!==nodes[p.node]||mi.material.name!==p.material)throw Error('Piece does not match render frame '+p.id)
   if(!streams.has(mesh)){
     const coords=[],indices=[]
     mesh.getPositions(coords);mesh.getIndices(indices)
     streams.set(mesh,{pos:Float32Array.from(coords),ix:Uint32Array.from(indices)})
   }
   const {pos,ix}=streams.get(mesh)
   if(3*(p.firstVertex+p.vertices)>pos.length||3*(p.firstTriangle+p.triangles)>ix.length)throw Error('Invalid geometry record '+p.id)
   return {p,mi,pos,ix,i,low:p.minMm.map(v=>(v-.0002)/xyz),high:p.maxMm.map(v=>(v+.0002)/xyz)}
 })
 return {nodes,items,all,xyz,kind}
}
function box(low,high,o,d,best){
 let lo=0,hi=best
 for(let j=0;j<3;j++){
   if(Math.abs(d[j])<1e-12){
     if(o[j]<low[j]||o[j]>high[j])return false
     continue
   }
   const a=(low[j]-o[j])/d[j],b=(high[j]-o[j])/d[j]
   lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
   if(hi<lo)return false
 }
 return hi>=lo
}
// Möller–Trumbore triangle test in each rigid local frame. Never normalize
// the transformed ray, so t is the same camera-space distance for every node.
export function pick(pc,model,origin,direction,only=-1,near=0){
 let best=Infinity,hit
 const local=[]
 for(const {low,high,p,pos,ix,i} of model.items){
   if(only>=0&&i!==only)continue
   if(!local[p.node]){
     const m=new pc.Mat4().copy(model.nodes[p.node].getWorldTransform()).invert()
     local[p.node]=[m.transformPoint(origin).toArray(),m.transformVector(direction).toArray()]
   }
   const [o,d]=local[p.node]
   if(!box(low,high,o,d,best))continue
   const [dx,dy,dz]=d
   const end=(p.firstTriangle+p.triangles)*3
   for(let f=3*p.firstTriangle;f<end;f+=3){
    const a=ix[f]*3,b=ix[f+1]*3,c=ix[f+2]*3
    const x=pos[a],y=pos[a+1],z=pos[a+2]
    const e=pos[b]-x,g=pos[b+1]-y,h=pos[b+2]-z,k=pos[c]-x,l=pos[c+1]-y,m=pos[c+2]-z
    const px=dy*m-dz*l,py=dz*k-dx*m,pz=dx*l-dy*k
    const det=e*px+g*py+h*pz
    if(Math.abs(det)<1e-17)continue
    const ax=o[0]-x,ay=o[1]-y,az=o[2]-z
    const u=(ax*px+ay*py+az*pz)/det
    if(u<0||u>1)continue
    const qx=ay*h-az*g,qy=az*e-ax*h,qz=ax*g-ay*e
    const v=(dx*qx+dy*qy+dz*qz)/det
    if(v<0||u+v>1)continue
    const t=(k*qx+l*qy+m*qz)/det
    if(t>near&&t<best){
      best=t
      hit={index:i,piece:p.id,primitiveTriangle:f/3,localTriangle:f/3-p.firstTriangle,depth:t,
       localMm:[o[0]+dx*t,o[1]+dy*t,o[2]+dz*t].map(v=>v*model.xyz),barycentric:[1-u-v,u,v]}
    }
   }
 }
 return hit
}
export function subset(pc,device,item){
 const {mi,p,ix}=item
 const out=new pc.Mesh(device)
 for(const {name,numComponents,dataType,normalize} of mi.mesh.vertexBuffer.format.elements){
   const start=p.firstVertex*numComponents,count=p.vertices*numComponents,data=[]
   mi.mesh.getVertexStream(name,data)
   if(start+count>data.length)throw Error('Vertex attribute truncated for '+p.id)
   if(dataType!==pc.TYPE_UINT8&&dataType!==pc.TYPE_FLOAT32)throw Error('Unknown attribute type')
   const values=dataType===pc.TYPE_UINT8?new Uint8Array(data.slice(start,start+count)):new Float32Array(data.slice(start,start+count))
   out.setVertexStream(name,values,numComponents,p.vertices,dataType,normalize)
 }
 const original=ix.subarray(3*p.firstTriangle,3*(p.firstTriangle+p.triangles))
 out.setIndices(Uint16Array.from(original,j=>j-p.firstVertex))
 out.update(pc.PRIMITIVE_TRIANGLES,true)
 return out
}
export function presentation(pc,app,model){
 const glow=new pc.StandardMaterial()
 glow.useLighting=false;glow.emissive=new pc.Color(1,.53,.075)
 glow.opacity=.38;glow.blendType=pc.BLEND_NORMAL;glow.depthWrite=false
 glow.depthBias=-1;glow.slopeDepthBias=-1;glow.cull=pc.CULLFACE_NONE;glow.update()
 let active=-1,extension,pieceMat
 function clear(){
  extension?.destroy();extension=undefined;pieceMat?.destroy();pieceMat=undefined;active=-1
 }
 function show(index,solo){
   if(active!==index){
    clear()
    if(index>=0){
     const item=model.items[index],mi=item.mi
     active=index
     extension=new pc.Entity('Study of '+item.p.id,app)
     mi.node.addChild(extension)
     const cut=subset(pc,app.graphicsDevice,item)
     if(item.p.material==='Spinning blades'){
       pieceMat=mi.material.clone()
       pieceMat.opacity=1;pieceMat.blendType=pc.BLEND_NONE;pieceMat.depthWrite=true;pieceMat.update()
     }
     extension.addComponent('render',{meshInstances:[new pc.MeshInstance(cut,glow,extension)],castShadows:false})
    }
   }
   for(const mi of model.all)mi.visible=!solo
   if(extension)extension.render.meshInstances[0].material=solo?(pieceMat||model.items[index].mi.material):glow
 }
 return {show,destroy:()=>{clear();glow.destroy()}}
}
export function poses(meta,clip){
 if(!clip.decoded){
   const buffer=Uint8Array.from(atob(clip.poses),c=>c.charCodeAt(0)).buffer
   clip.decoded=new Float32Array(buffer)
   if(clip.decoded.length!==meta.frames.length*clip.samples.length*7)throw Error('Incomplete pose tape')
 }
 return clip.decoded
}
export function apply(model,meta,clip,index){
 const tape=poses(meta,clip)
 for(const [i,e] of model.nodes.entries()){
  const j=7*(index*model.nodes.length+i)
  // Remove horizontal root movement in the view only. Measurements keep it.
  e.setLocalPosition(i?tape[j]:0,tape[j+1],i?tape[j+2]:0)
  e.setLocalRotation(tape[j+3],tape[j+4],tape[j+5],tape[j+6])
 }
 const s=clip.samples[index]
 if(s.alpha){
  const changed=new Set()
  for(const mi of model.all){
   const m=mi.material
   if(changed.has(m))continue
   changed.add(m)
   const j=['Spinning blades','Rotor exposure','Flight status'].indexOf(m.name)
   if(j<0)continue
   const k=j===2?'emissiveIntensity':'opacity'
   if(Math.abs(m[k]-s.alpha[j])>1.e-6){m[k]=s.alpha[j];m.update()}
  }
 }
 return s
}
export function position(pc,model,piece,point=piece.centroidMm){
  const M=model.nodes[piece.node].getWorldTransform()
  return M.transformPoint(new pc.Vec3(...point.map(v=>v/model.xyz)))
}
export function direction(pc,model,a){return model.nodes[a.node].getWorldTransform().transformVector(new pc.Vec3(...a.axis)).normalize()}
export function trajectory(pc,meta,k,clip,piece,pt=piece.centroidMm){
 const tape=poses(meta,clip),ptLocal=new pc.Vec3(...pt.map(v=>v/scaleOf(k)))
 const local=new pc.Mat4(),world=new pc.Mat4()
 const offset=new pc.Vec3(),spin=new pc.Quat(),scale=new pc.Vec3()
 const path=[]
 for(let t=0;t<clip.samples.length;t++){
  world.setIdentity()
  for(const id of piece.ancestry){
   const j=(t*meta.frames.length+id)*7
   offset.set(tape[j],tape[j+1],tape[j+2])
   spin.set(tape[j+3],tape[j+4],tape[j+5],tape[j+6])
   scale.set(...meta.frames[id].scale)
   world.mul(local.setTRS(offset,spin,scale))
  }
  const p=world.transformPoint(ptLocal)
  path.push([1000*p.x,1000*p.y,1000*p.z])
 }
 return path
}
// Return the unsmoothed face geometry, in local millimetres. The reported
// normal follows the winding, even where a material is double sided.
export function triangle(item,localTriangle,scale){
 const {p,pos,ix}=item
 if(!Number.isInteger(localTriangle)||localTriangle<0||localTriangle>=p.triangles)throw RangeError('Unknown triangle for '+p.id)
 const f=p.firstTriangle+localTriangle,ids=Array.from(ix.subarray(3*f,3*f+3))
 const pts=ids.map(i=>[0,1,2].map(j=>pos[3*i+j]*scale))
 const sub=(a,b)=>a.map((x,i)=>x-b[i])
 const [A,B,C]=pts,u=sub(B,A),v=sub(C,A),w=sub(C,B)
 const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
 const twice=Math.hypot(...n)
 return {localTriangle,primitiveTriangle:f,primitiveVertexIds:ids,
    vertexMm:pts,edgeLengthsMm:[Math.hypot(...u),Math.hypot(...w),Math.hypot(...v)],
    centerMm:A.map((x,i)=>(x+B[i]+C[i])/3),areaMm2:twice*.5,
    localNormal:twice<2.e-12?null:n.map(x=>x/twice)}
}
export function sampleSurface(item,localTriangle,weights,scale){
 const face=triangle(item,localTriangle,scale)
 return face.centerMm.map((_,j)=>weights.reduce((s,w,i)=>s+w*face.vertexMm[i][j],0))
}
export function measurement(pc,meta,k,clip,anchors){
 const [first,second]=anchors.map(a=>trajectory(pc,meta,k,clip,meta.pieces[a.index],a.localMm))
 const lengths=first.map((v,j)=>Math.hypot(...v.map((x,i)=>x-second[j][i])))
 return {first,second,lengths,min:Math.min(...lengths),max:Math.max(...lengths)}
}
// Exact displacement telescoping over the linked local transform product. The
// split over links is descriptive. Noncommutativity makes the split nonunique.
// Average two endpoint replacement orders to avoid choosing a single direction.
export function movement(pc,meta,k,clip,piece,frame,pt=piece.centroidMm){
 const pose=poses(meta,clip),lo=Math.max(0,frame-1),hi=Math.min(clip.samples.length-1,frame+1)
 const v=new pc.Vec3(...pt.map(x=>x/scaleOf(k))),ids=piece.ancestry
 const matrices=[lo,hi].map(t=>ids.map(i=>{
   const j=(t*meta.frames.length+i)*7
   return new pc.Mat4().setTRS(new pc.Vec3(...pose.subarray(j,j+3)),new pc.Quat(...pose.subarray(j+3,j+7)),new pc.Vec3(...meta.frames[i].scale))
 }))
 const vec=(head,tail,n)=>{
   const q=v.clone()
   for(let i=ids.length-1;i>=0;i--){
     matrices[i<n?head:tail][i].transformPoint(q,q)
   }
   return q.toArray()
 }
 const speed=1000*60/(hi-lo)
 const a=ids.map((_,j)=>vec(1,0,j)).concat([vec(1,0,ids.length)])
 const b=ids.map((_,j)=>vec(0,1,j)).concat([vec(0,1,ids.length)])
 const terms=ids.map((node,i)=>({node,label:meta.frames[node].name,velocity:a[i].map((v,j)=>speed*.5*((a[i+1][j]-v)+(b[i][j]-b[i+1][j])))}))
 return {lo,hi,velocity:a[0].map((v,j)=>speed*(a.at(-1)[j]-v)),terms}
}
