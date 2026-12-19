// Depth-conditioned, view-dependent materials. Reconstructed colors are
// never used to decide whether a world-space ray has hit the building.
let lighting=true,bankColor,bankDepth,projectors=false
const donorCode=()=>`
uniform highp sampler2DArray donors;
uniform highp usampler2DArray tests;
uniform vec3 eye;
uniform float focal;
uniform vec4 cams[96];
uniform vec2 dimensions;
uniform int ncam;
// The segmented material branch uses a pointwise version of the
// distortion test. Occlusion and finite chart continuity are separate.
const bool localTest=${manifest.rays?.optional?'true':'false'};
float sq(float x){return x*x;}
vec3 photographic(vec3 ray,vec3 base,vec3 normal) {
 if(ncam==0)return base;
 float D=inversesqrt(max(1e-6,dot(ray,ray)));
 if(D<.0111)return base;
 vec3 c=localTest?base:base*(1.+.288*(1.-clamp(dot(base,vec3(.22,.69,.09))*1.143,0.,1.)));
 vec3 total=vec3(0.);
 float weight=.0;
 for(int k=0;k<24;k++){
  if(k>=ncam)break;
  int b=k*4;
  vec3 v=ray+cams[b].xyz;
  float z=dot(v,cams[b+3].xyz);
  if(z<.425)continue;
  vec2 xy=dimensions*.5+vec2(dot(v,cams[b+1].xyz),dot(v,cams[b+2].xyz))/z;
  vec2 edge=min(xy,dimensions-xy);
  float dist=min(edge.x,edge.y);
  if(dist<1.1)continue;
  float inv=inversesqrt(dot(v,v)),cs=dot(v,ray)*D*inv;
  if(cs<.51)continue;
  float diag=inv/D;
  float score=1./(1.+16.*max(0.,1.-cs)+6.8*sq((diag-1.)/(diag+1.)));
  int index=int(cams[b].w);
  float important=sq(score)*smoothstep(0.,dimensions.y*.092,dist)*(.34+.66*min(1.,.93*diag*cams[b+1].w/focal));
  if(important<.006)continue;
  if(localTest){
   // Physical offset in the donor axes, depth ratio d, gradient
   // n.xy / (n dot X). All stored intrinsics here have square pixels.
   vec3 offset=cams[b].xyz;
   float h=dot(offset,cams[b+3].xyz);
   float d=1.-h/z;
   float den=d*dot(normal,v);
   if(d<=0.||abs(den)<1e-12)continue;
   mat2x3 axis=mat2x3(cams[b+1].xyz,cams[b+2].xyz)/cams[b+1].w;
   vec2 p=offset*axis-(xy-dimensions*.5)*(h/cams[b+1].w);
   vec2 g=normal*axis/den;
   float det=1.-dot(p,g);
   if(det<=0.)continue;
   float q2=dot(p,p)*dot(g,g);
   float smax=.5*(sqrt(q2)+sqrt(q2+4.*det));
   float M=smax/min(1.,det);
   important*=1.-smoothstep(1.22,2.35,M);
   if(important<.006)continue;
  }
  ivec3 loc=ivec3(ivec2(xy),index);
  uint data=texelFetch(tests,loc,0).r;
  float dz=exp2(float(data>>4u)/394.-3.);
  float error=abs(dz-z)/(.008+z*.0051);
  if(error>3.2)continue;
  float reliability=float(data&15u)/15.;
  float q=(localTest?reliability:.077+.923*reliability)/(1.+sq(error));
  if(q<.0001)continue;
  float lod=max(.0,log2(max(.1,diag*cams[b+1].w/focal))-.22);
  vec3 sampleColor=textureLod(donors,vec3(xy/dimensions,float(index)),lod).rgb;
  vec3 delta=(sampleColor-vec3(128./255.))*.5;
  float gate=.11+.89/(1.+dot(delta,delta)*3.32);
  float a=q*sq(important*gate)*cams[b+2].w;
  total+=a*delta;
  weight+=a;
 }
 float kappa=weight/(weight+.068);
 return clamp(c+total/(weight+.068),0.,1.);
}
`
async function loadProjectors(){
 const spec=manifest.rays
 if(!spec)return
 const {cards,width:w,height:h}=spec
 const array=gl.TEXTURE_2D_ARRAY
 if(cards.length>gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS))return
 function allocate(unit,depth){
  gl.activeTexture(gl.TEXTURE0+unit)
  const tex=gl.createTexture()
  gl.bindTexture(array,tex)
  const levels=depth?1:1+Math.floor(Math.log2(Math.max(w,h)))
  gl.texStorage3D(array,levels,depth?gl.R16UI:gl.RGBA8,w,h,cards.length)
  gl.texParameteri(array,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(array,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(array,gl.TEXTURE_MIN_FILTER,depth?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(array,gl.TEXTURE_MAG_FILTER,depth?gl.NEAREST:gl.LINEAR)
  return tex
 }
 bankColor=allocate(4,false);bankDepth=allocate(5,true)
 const invalid=gl.getError()
 if(invalid!==0)throw Error('GPU memory limit. Try the compact version.')
 for(let i=0;i<cards.length;i++){
  $('msg').textContent='Restoring light  '+(i+1)+' / '+cards.length
  $('p').value=1.88+1.94*(i+.5)/cards.length
  const pic=await createImageBitmap(new Blob([readBytes('lum'+i)]),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
  gl.activeTexture(gl.TEXTURE4)
  gl.texSubImage3D(array,0,0,0,i,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,pic)
  pic.close()
  const pixels=new Uint16Array(await decode('geo'+i))
  if(pixels.length!==w*h)throw Error('Depth atlas shape')
  for(let j=0;j<pixels.length;j+=w)for(let x=j+1;x<j+w;x++)pixels[x]+=pixels[x-1]
  gl.activeTexture(gl.TEXTURE5)
  gl.texSubImage3D(array,0,0,0,i,w,h,1,gl.RED_INTEGER,gl.UNSIGNED_SHORT,pixels)
  const err=gl.getError()
  if(err)throw Error('Could not load lighting '+i+' ('+err+')')
 }
 gl.activeTexture(gl.TEXTURE4);gl.generateMipmap(array)
 gl.activeTexture(gl.TEXTURE0)
 projectors=true
}
function rankSensors(f,r,u){
 const {width:w,height:h,cards}=manifest.rays
 const tan=lens(),aspect=canvas.width/canvas.height
 const grid=[]
 for(const z of (manifest.rays.optional?[3.,7.,16.,30.,55.]:[1.8,4.,8.6,18.7,35.]))for(const y of [-.55,0,.55])for(const x of [-.78,-.4,0,.4,.78]){
  let ray=plus(plus(f,mul(r,x*aspect*tan)),mul(u,y*tan))
  grid.push([mul(ray,z),unit(ray),z])
 }
 const choices=cards.map(([tag,c],i)=>{
  const o=sub(eye,c.slice(0,3)),a=mul(c.slice(3,6),c[12]),b=mul(c.slice(6,9),c[13]),t=c.slice(9,12)
  let score=0,peak=0
  for(const [ray,dir,dist] of grid){
   const v=plus(ray,o),z=dot(t,v)
   if(z<.4)continue
   const bound=Math.min(.5-Math.abs(dot(a,v)/(w*z)),.5-Math.abs(dot(b,v)/(h*z)))
   if(bound<-.23)continue
   const m=norm(v),cs=dot(v,dir)/m
   const s=clamp((bound+.23)/.35,0,1)/(1+21*Math.max(0,1-cs)+8*((m-dist)/(m+dist))**2)
   score+=s*s;peak=Math.max(peak,s*s)
  }
  return {o,c,i,a,b,t,score:score/grid.length+.13*peak}
 })
 choices.sort((a,b)=>b.score-a.score)
 const cap=playing?12:(key.size||crew.active?14:24),cut=choices[cap]?.score||0
 const list=[]
 for(const {o,c,i,a,b,t,score} of choices.slice(0,cap)){
  if(score<.00001)continue
  const weight=clamp((score-cut)/(.0001+.84*cut),0,1)
  list.push(...o,i,...a,c[12],...b,weight,...t,0)
 }
 return list
}
function useProjectors(set,f,r,u){
 if(!manifest.rays)return
 gl.uniform1i(set('donors'),4);gl.uniform1i(set('tests'),5)
 const list=lighting&&projectors&&showField?rankSensors(f,r,u):[]
 gl.uniform1i(set('ncam'),list.length/16)
 gl.uniform2f(set('dimensions'),manifest.rays.width,manifest.rays.height)
 if(list.length)gl.uniform4fv(set('cams[0]'),list)
}


