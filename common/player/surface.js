// Hybrid prepass. The same +z pinholes drive all layers. Mesh depth wins ties,
// then SH Gaussians are sorted at their world-space centres back to front.
const surfaceLayers=[],mirrorBank={}
let batches=null,inspectMode=0
function frustum(f,r,u) {
 const k=lens(),h=k*canvas.width/canvas.height
 return [f,plus(mul(f,h),r),sub(mul(f,h),r),plus(mul(f,k),u),sub(mul(f,k),u)].map(n=>[...n,dot(n,eye)*100])
}
function dispatch(m,planes){
 let start=0,n=0,last=-1
 outer:for(const b of m.chunks){
  const bytes=start;start+=b[0]<<2
  for(let i=0;i<planes.length;i++){
   const a=planes[i]
   if(a[0]*b[a[0]>=0?4:1]+a[1]*b[a[1]>=0?5:2]+a[2]*b[a[2]>=0?6:3]<a[3])continue outer
  }
  if(n&&last===bytes)m.lengths[n-1]+=b[0]
  else{m.offsets[n]=bytes;m.lengths[n++]=b[0]}
  last=start
 }
 if(n>1&&batches)batches.multiDrawElementsWEBGL(gl.TRIANGLES,m.lengths,0,gl.UNSIGNED_INT,m.offsets,0,n)
 else for(let i=0;i<n;i++)gl.drawElements(gl.TRIANGLES,m.lengths[i],gl.UNSIGNED_INT,m.offsets[i])
}
let surfaceProgram, domeProgram, skyTexture, mirrorTexture,showSurface=true,showField=true,showSky=true
function link(vertex,fragment){
 const p=gl.createProgram()
 for(const [src,kind] of [[vertex,gl.VERTEX_SHADER],[fragment,gl.FRAGMENT_SHADER]]){
  const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(p,s);gl.deleteShader(s)
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
 return p
}
const screenBasis='uniform vec3 eye,rightAxis,upAxis,forward;uniform vec2 viewport;uniform float focal;'
const pref='#version 300 es\nprecision highp float;\n'
function surfaceInit(){
 domeProgram=link(pref+
 'void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,1.,1.); }',
 pref+screenBasis+
 'uniform sampler2D dome;out vec4 color;void main(){vec2 xy=(gl_FragCoord.xy-.5*viewport)/focal;vec3 d=normalize(forward+xy.x*rightAxis+xy.y*upAxis);vec2 uv=vec2(.5+.1591549431*atan(d.x,-d.z),.5-.3183098862*asin(clamp(d.y,-1.,1.)));color=vec4(textureLod(dome,uv,0.).rgb,1.);}')
 surfaceProgram=link(pref+screenBasis+
 'layout(location=0) in vec3 pos;layout(location=1) in vec2 uv;layout(location=2) in vec3 tint;out vec2 st;out vec3 light;out vec3 incident; void main(){vec3 p=pos-eye;float z=dot(forward,p);gl_Position=vec4(2.*focal*vec2(dot(p,rightAxis),dot(p,upAxis))/viewport,z-.16,z);st=uv; light=tint*2.;incident=p;}',
 pref+(manifest.rays?donorCode():'vec3 photographic(vec3 p,vec3 c,vec3 n){return c;}')+
 'in vec2 st;in vec3 light;in vec3 incident;uniform int analysisMode,sourceClass;uniform vec4 gloss;uniform vec4 sheen;uniform sampler2D patchMap,mirrorMap;uniform bool reflectEnvironment;uniform bool cutout;out vec4 color;void main(){vec3 n=cross(dFdx(incident),dFdy(incident));vec4 c=texture(patchMap,st,cutout?-.18:-.32);if(c.a<(cutout?.025:.5))discard;float coverage=cutout?clamp((c.a-.48)*2.+.5,0.,1.):1.;if(coverage<=.02)discard;vec3 val=c.rgb*light;if(analysisMode==1){float t=clamp(log2(max(.001,length(incident)))/6.,0.,1.);vec3 a=vec3(.999,.86,.46),b=vec3(.21,.69,.58),c2=vec3(.19,.135,.33);color=vec4(mix(mix(a,b,min(1.,2.*t)),c2,max(0.,2.*t-1.)),coverage);return;}if(analysisMode==2){vec3 dye=sourceClass==1?vec3(.18,.91,.79):sourceClass==2?vec3(1.,.51,.18):vec3(.68,.7,.74);color=vec4(dye*(.38+.65*clamp(dot(val,vec3(.22,.7,.08)),0.,1.)),coverage);return;}if(sheen.a>.0001){float a=abs(dot(normalize(incident),gloss.xyz));vec3 c0=sheen.rgb;if(reflectEnvironment){vec3 e=reflect(normalize(incident),gloss.xyz);c0*=textureLod(mirrorMap,vec2(.5+.1591549431*atan(e.x,-e.z),.5-.3183098862*asin(clamp(e.y,-1.,1.))),0.).rgb;}val=mix(val,c0,sheen.a*pow(max(0.,1.-a),gloss.a));}color=vec4(photographic(incident,val,n),coverage);}')
}
async function imageTexture(id,dome=false){
 const tex=gl.createTexture()
 const blob=new Blob([readBytes(id)])
 const pic=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'})
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,tex)
 if(Math.max(pic.width,pic.height)>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('This GPU cannot fit the local texture atlas.')
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic)
 pic.close()
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,dome?gl.REPEAT:gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,dome?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR)
 if(!dome){
  gl.generateMipmap(gl.TEXTURE_2D)
  const ext=gl.getExtension('EXT_texture_filter_anisotropic')
  if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(16,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
 }
 gl.activeTexture(gl.TEXTURE0)
 return tex
}
async function readSurfaces(){
 surfaceInit();batches=gl.getExtension("WEBGL_multi_draw")
 const textures=new Map()
 for(const key of new Set(Object.values(manifest.mirrors)))mirrorBank[key]=await imageTexture(key,true)
 if(manifest.sky)skyTexture=await imageTexture('dome',true)
 for(const [i,layer] of manifest.layers.entries()){
  $('msg').textContent='Restoring surfaces  '+(i+1)+' / '+manifest.layers.length
  $('p').value=0.35+1.52*(i+.5)/manifest.layers.length
  if(!textures.has(layer.id))textures.set(layer.id,await imageTexture(layer.id))
  const buffer=await decode('surface'+i),vao=gl.createVertexArray()
  if(buffer.byteLength!==layer.vertices*28+layer.elements*4)throw Error('Surface length mismatch')
  gl.bindVertexArray(vao)
  const vbo=gl.createBuffer(),ibo=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
  gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(buffer,0,layer.vertices*28),gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0)
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,28,12)
  gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.UNSIGNED_SHORT,true,28,20)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(buffer,layer.vertices*28),gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  surfaceLayers.push({...layer,tex:textures.get(layer.id),vao,offsets:new Int32Array(layer.chunks.length),lengths:new Int32Array(layer.chunks.length)})
 }
 gl.activeTexture(gl.TEXTURE0);gl.useProgram(program)
}
function basisFor(p,f,r,u){
 gl.useProgram(p)
 const set=name=>gl.getUniformLocation(p,name)
 gl.uniform3fv(set('eye'),eye);gl.uniform3fv(set('rightAxis'),r);gl.uniform3fv(set('upAxis'),u);gl.uniform3fv(set('forward'),f)
 gl.uniform1f(set('focal'),.5*canvas.height/lens())
 gl.uniform2f(set('viewport'),canvas.width,canvas.height)
 return set
}
function paintSurfaces(f,r,u){
 gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);gl.activeTexture(gl.TEXTURE1)
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 if(showSky&&skyTexture){
  const set=basisFor(domeProgram,f,r,u)
  gl.uniform1i(set('dome'),1);gl.bindTexture(gl.TEXTURE_2D,skyTexture)
  gl.drawArrays(gl.TRIANGLES,0,3)
 }
 gl.enable(gl.DEPTH_TEST)
 if(showSurface&&surfaceLayers.length){
  const set=basisFor(surfaceProgram,f,r,u)
  useProjectors(set,f,r,u)
  gl.uniform1i(set('analysisMode'),inspectMode)
  gl.uniform1i(set('patchMap'),1)
  gl.uniform1i(set('mirrorMap'),2)
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,mirrorTexture||skyTexture||surfaceLayers[0].tex);gl.activeTexture(gl.TEXTURE1)
  const multi=gl.getContextAttributes()?.antialias,planes=frustum(f,r,u)
  for(const m of surfaceLayers){
   const v=manifest.sheen?.[m.material]||[0,1,0,0,0,0,0,5]
   if(inspectMode===2){const tag=manifest.origins?.[m.material];gl.uniform1i(set('sourceClass'),tag==='photo'?1:tag==='inferred'?2:0)}
   const local=manifest.mirrors[m.material]
   gl.uniform1i(set('reflectEnvironment'),local?1:0)
   if(local){
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,mirrorBank[local]);gl.activeTexture(gl.TEXTURE1)
   }
   gl.uniform4f(set('gloss'),v[0],v[1],v[2],v[7])
   gl.uniform4f(set('sheen'),v[3],v[4],v[5],v[6])
   gl.bindVertexArray(m.vao);gl.bindTexture(gl.TEXTURE_2D,m.tex)
   gl.uniform1i(set('cutout'),m.cutout&&multi?1:0)
   if(m.cutout&&multi)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
   else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
   dispatch(m,planes)
  }
  gl.bindVertexArray(null);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
 }
 gl.activeTexture(gl.TEXTURE0);gl.depthMask(false);gl.enable(gl.BLEND)
 gl.useProgram(program)
}








