
// PlayCanvas lights and animates each rigid link in its own transparent buffer.
// Replay its joint matrices in the scene depth buffer as a stencil. This keeps
// camera projection and MSAA geometry consistent across both WebGL contexts.
let landData=null,visitor=null,crewFrames=0
function groundQuery(x,z,base){
 const m=manifest.contact
 if(!m||!landData)return [base,.80,false,0]
 const a=(x-m.x)/m.step,b=(z-m.z)/m.step
 if(a<0||b<0||a>=m.w-1||b>=m.h-1)return [base,.80,false,0]
 const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j
 let y=0,s=0,den=0,room=0,solid=0
 for(let r=0;r<2;r++)for(let c=0;c<2;c++){
  const n=2*((j+r)*m.w+i+c),w=(r?v:1-v)*(c?u:1-u)
  if(landData[n]===-32768)continue
  y+=landData[n]*.001*w;s+=(landData[n+1]&255)/255*w;solid+=(landData[n+1]<0?w:0);room+=((landData[n+1]>>8)&127)*.01*w;den+=w
 }
 return den>.45?[y/den,s/den,true,room,solid]:[base,.80,false,0]
}
function visitorInit(){
 const mark=link(pref+screenBasis+
 'uniform mat4 model;layout(location=0) in vec3 pos; void main(){vec3 p=(model*vec4(pos,1.)).xyz-eye;float z=dot(p,forward);gl_Position=vec4(2.*focal*vec2(dot(p,rightAxis),dot(p,upAxis))/viewport,z-.16-.00013,z);}',
 pref+'out vec4 color;void main(){color=vec4(1.);}')
 const merge=link(pref+'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}',pref+screenBasis+
 'uniform sampler2D visitorMap;uniform bool plane;uniform float floorY;out vec4 color;void main(){vec2 uv=gl_FragCoord.xy/viewport;vec4 px=texture(visitorMap,vec2(uv.x,1.-uv.y));if(px.a<.0039)discard;if(plane){if(px.a>.81)discard;vec2 ray=(gl_FragCoord.xy-.5*viewport)/focal;float dy=forward.y+rightAxis.y*ray.x+upAxis.y*ray.y;float t=(floorY+.03-eye.y)/dy;if(t<.08||abs(dy)<.000001)discard;gl_FragDepth=1.-.08/t;}else gl_FragDepth=0.;color=px;}')
 const tex=gl.createTexture()
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.activeTexture(gl.TEXTURE0)
 visitor={mark,merge,tex,root:null,parts:[],cache:new Map()}
}
function visitorDrop(){
 if(!visitor)return
 for(const {vbo,ibo,vao} of visitor.cache.values()){
  gl.deleteVertexArray(vao);gl.deleteBuffer(vbo);gl.deleteBuffer(ibo)
 }
 visitor.cache.clear();visitor.parts=[];visitor.root=null
}
function visitorGeometry(root){
 visitorDrop()
 visitor.root=root
 for(const item of root.findComponents('render'))for(const instance of item.meshInstances){
  const mesh=instance.mesh
  if(!mesh)continue
  if(!visitor.cache.has(mesh)){
   const p=[],idx=[]
   mesh.getPositions(p);mesh.getIndices(idx)
   const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer()
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(p),gl.STATIC_DRAW)
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo)
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(idx),gl.STATIC_DRAW)
   visitor.cache.set(mesh,{vbo,ibo,vao,count:idx.length,vertices:p.length/3})
  }
  visitor.parts.push({instance,...visitor.cache.get(mesh)})
 }
 gl.bindVertexArray(null)
}
function mergeVisitor(stage,root,y){
 if(!visitor)visitorInit()
 if(root!==visitor.root)visitorGeometry(root)
 const {mark,merge,tex,parts}=visitor,{f,r,u}=viewdir()
 gl.enable(gl.STENCIL_TEST);gl.stencilMask(255);gl.clear(gl.STENCIL_BUFFER_BIT)
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.stencilFunc(gl.ALWAYS,1,255)
 gl.colorMask(false,false,false,false);gl.depthMask(false)
 const model=basisFor(mark,f,r,u)('model')
 for(const {instance,vao,count,vertices} of parts){
  if(!instance.node.enabled||!instance.visible)continue
  gl.bindVertexArray(vao)
  gl.uniformMatrix4fv(model,false,instance.node.getWorldTransform().data)
  if(count)gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0)
  else gl.drawArrays(gl.TRIANGLES,0,vertices)
 }
 gl.bindVertexArray(null)
 gl.colorMask(true,true,true,true);gl.stencilMask(0)
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,stage)
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
 const set=basisFor(merge,f,r,u)
 gl.uniform1i(set('visitorMap'),3);gl.uniform1f(set('floorY'),y)
 gl.stencilFunc(gl.EQUAL,1,255);gl.uniform1i(set('plane'),0)
 gl.drawArrays(gl.TRIANGLES,0,3)
 gl.stencilFunc(gl.EQUAL,0,255);gl.uniform1i(set('plane'),1)
 gl.drawArrays(gl.TRIANGLES,0,3)
 gl.disable(gl.STENCIL_TEST);gl.stencilMask(255)
 gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);crewFrames++
}



