'use strict'
const $=id=>document.getElementById(id), canvas=$('screen')
const manifest=JSON.parse($('manifest').textContent),{extras}=manifest
const itineraries=[{name:manifest.routeName,samples:manifest.samples,views:manifest.views},...manifest.routes]
let active=0,views=manifest.views
const plus=(x,y)=>x.map((v,i)=>v+y[i]), sub=(x,y)=>x.map((v,i)=>v-y[i])
const mul=(v,a)=>v.map(x=>x*a),norm=v=>Math.hypot(...v),unit=v=>mul(v,1/(norm(v)||1))
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const mix=(a,b,t)=>a.map((x,i)=>x*(1-t)+b[i]*t),clamp=(a,b,c)=>Math.min(c,Math.max(a,b))
const D=Math.PI/180
let gl,program,texture,orderBuffer,worker,n=0,visible=0,lastSort=null,sorting=false,copyPending=true,dirty=true
let index=0,eye=[0,0,0],yaw=0,pitch=0,fov=50,playing=false,startTime=0,model=null,loaded=false,token=0,onLoad=null,hq=true,sortDone=0
const crew=window.crew=createCampusCrew({canvas,select:$('robot')})
const key=new Set(),pointers=new Map()
function fail(e){
  console.error(e);$('guide').style.opacity=1;$('msg').textContent='Cannot display this scene. '+e.message
  $('p').hidden=true
}
function init(){
 gl=canvas.getContext('webgl2',{alpha:false,stencil:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 if(!gl)throw Error('Use a browser with WebGL2 hardware acceleration.')
 program=gl.createProgram()
 for(const [id,kind] of [['vs',gl.VERTEX_SHADER],['fs',gl.FRAGMENT_SHADER]]){
   const s=gl.createShader(kind);gl.shaderSource(s,$(id).textContent);gl.compileShader(s)
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
   gl.attachShader(program,s)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE)
 gl.clearColor(.19,.24,.28,1.)
 orderBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,orderBuffer)
 gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0);gl.vertexAttribDivisor(0,1)
 canvas.onwebglcontextlost=e=>{e.preventDefault();fail(Error('The graphics context was lost. Close other graphics tabs and reload.'))}
 const route=$('route')
 route.hidden=itineraries.length<2
 for(let i=0;i<itineraries.length;i++){
   route.add(new Option('Walk '+(i+1)+'  /  '+itineraries[i].name,i))
 }
 route.onchange=()=>changePath(Number(route.value))
 const query=new URLSearchParams(location.hash.slice(1))
 setPath(clamp(Math.floor(Number(query.get('walk'))||1)-1,0,itineraries.length-1))
 const layer=$('layer')
 if(!manifest.core)layer.querySelector('[value="field"]').remove()
 if(!manifest.layers.length){
  layer.querySelector('[value="mesh"]').remove()
  if(manifest.core){
   layer.querySelector('[value="field"]').remove()
   layer.options[0].textContent='Gaussian scene'
   document.querySelector('.brand .sub').textContent='Walk    /    Gaussian'
  }
 }
 if(manifest.rays){
  layer.options[0].textContent=manifest.rays.optional?'Surface detail':'Daylight'
  layer.add(new Option('Base scene','base'),layer.options[1])
 }
 layer.onchange=()=>{
  inspectMode=layer.value==='depth'?1:layer.value==='source'?2:0
  $('keyline').hidden=!inspectMode
  $('keyline').innerHTML=inspectMode===2?'<b style="color:#53e9c8">● Photo-derived</b> &nbsp; <b style="color:#ffa15e">● Inferred</b> &nbsp; ● Mixed or unclassified<br>Material source only. Geometry may be approximate.':'1 <i></i> 64+ &nbsp; Radial distance · local units'
  showSurface=layer.value!=='field';showField=!inspectMode&&layer.value!=='mesh'
  showSky=['all','base'].includes(layer.value)
  lighting=layer.value!=='base';resize();dirty=true;canvas.focus()
 }
 if(['source','depth','mesh','raw'].includes(query.get('mode'))){layer.value=query.get('mode');layer.onchange()}
 if(manifest.rays&&(query.has('base')||manifest.baseDefault)){layer.value='base';layer.onchange()}
 $('wireCount').textContent=manifest.layers.reduce((a,b)=>a+b.elements/3,0).toLocaleString('en-US')+' triangles · '+(manifest.core?manifest.core.toLocaleString('en-US')+' Gaussians · ':'')+(manifest.rays?manifest.rays.cards.length+' projectors':'static light')
 
 $('detailMode').onclick=()=>{hq=!hq;$('detailMode').setAttribute('aria-pressed',String(hq));$('detailMode').textContent=hq?'High detail':'Economy';dirty=true;resize();canvas.focus()}
 rate=manifest.rate;if(![.25,.5,1,2].includes(rate))$('speed').add(new Option(rate+'×',rate))
 $('speed').value=String(rate)
 $('speed').onchange=()=>{rate=Number($('speed').value);startTime=performance.now()-head/(.024*rate);canvas.focus()}
 if($('edge'))$('edge').onclick=()=>{
  edge=!edge;$('edge').setAttribute('aria-pressed',String(edge))
  $('edge').textContent=edge?'Hide extended survey':'Show extended survey'
  lastSort=null;sync();dirty=true;$('notes').hidden=true
 }
 if($('day'))$('day').onclick=()=>{
  const show=$('day').getAttribute('aria-pressed')==='false'
  canvas.style.filter=show?'url(#sunCurve)':''
  $('day').setAttribute('aria-pressed',String(show));$('day').textContent=show?'Show raw colors':'Preview daylight'
  $('notes').hidden=true
 }
}
const U=k=>gl.getUniformLocation(program,k)
const url=URL.createObjectURL(new Blob([$('worker').textContent],{type:'text/javascript'}))
function readBytes(id){
 const text=$(id).textContent.trim()
 let bytes
 if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(text)
 else{
   const b=atob(text);bytes=new Uint8Array(b.length)
   for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i)
 }
 $(id).remove();return bytes
}
async function decode(id){
 let bytes=readBytes(id)
 let stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
 return await new Response(stream).arrayBuffer()
}
function setPath(i){
 active=i
 samples=itineraries[i].samples;views=itineraries[i].views
 $('route').value=String(i)
 const selector=$('place')
 selector.replaceChildren();$('ticks').replaceChildren()
 const group=label=>{const o=document.createElement('optgroup');o.label=label;selector.add(o);return o}
 const route=group(itineraries[i].name)
 views.forEach((v,j)=>{
  route.appendChild(new Option(String(j+1).padStart(2,'0')+'   '+v.name,j))
  const tick=document.createElement('i')
  tick.style.left=100*v.frame/599+'%';$('ticks').appendChild(tick)
 })
 if(extras.length){
  const spots=group('Off the route')
  extras.forEach((v,j)=>spots.appendChild(new Option(v.name,j+views.length)))
 }
 index=0;lastPhase=-1
}
function changePath(i){
 if(!(i>=0&&i<itineraries.length))return
 stop();setPath(i);seek(0);canvas.focus({preventScroll:true})
}
let samples=manifest.samples
let head=0,manual=false,lastPhase=-1,roll=0,ground=0,frameTimer=0,queueDraw=false
function viewdir(){
 const c=Math.cos(pitch),f=[c*Math.sin(yaw),Math.sin(pitch),-c*Math.cos(yaw)],r0=[Math.cos(yaw),0,Math.sin(yaw)]
 const up0=cross(r0,f),r=plus(mul(r0,Math.cos(roll)),mul(up0,Math.sin(roll)))
 return {f,r,u:cross(r,f)}
}
function orient(f,r){
 yaw=Math.atan2(f[0],-f[2]);pitch=Math.asin(clamp(f[1],-.999,.999))
 const y=[Math.cos(yaw),0,Math.sin(yaw)]
 roll=Math.atan2(dot(r,cross(y,f)),dot(r,y))
 dirty=true
}
function poseAt(time){
 head=clamp(time,0,samples.length-1)
 const a=samples[Math.floor(head)],b=samples[Math.min(Math.floor(head)+1,samples.length-1)]
 const u=head%1
 eye=mix(a[0],b[0],u)
 const f=unit(mix(a[2],b[2],u)),r=unit(mix(a[1],b[1],u))
 orient(f,r)
 fov=a[3]*(1-u)+b[3]*u
 ground=a[4]*(1-u)+b[4]*u
 manual=false;sync()
}
function sync(){
 let i=0
 while(i+1<views.length&&views[i+1].frame<=head+.001)i++
 if(index!==i||lastPhase<0){index=i;$('place').value=i}
 const text=manual?'Free camera':views[i].name
 $('stats').textContent=text+'   ·   '+manifest.tag
 $('scrub').value=Math.floor(head)
 $('scrub').setAttribute('aria-valuetext',text+' · '+Math.floor(head/24)+' seconds')
 $('clock').textContent='00:'+String(head>=599?25:Math.floor(head/24)).padStart(2,'0')
 lastPhase=i
}
function resize(){
 const dpr=Math.min(hq?Math.max(1.4,Math.min(devicePixelRatio||1,2)):1,Math.sqrt((hq?(playing?2580000:4750000):1080000)/(innerWidth*innerHeight)))
 const w=Math.max(4,Math.round(innerWidth*dpr)),h=Math.max(4,Math.round(innerHeight*dpr))
 if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;lastSort=null;dirty=true}
}
function lens(){return Math.tan(D*fov*.5)*Math.min(Math.max(1,1.18*canvas.height/canvas.width),2.35*canvas.height/canvas.width)}
function needUpdate(){
 if(!lastSort)return true
 return 1-dot(viewdir().f,lastSort.f)>.000001||norm(sub(eye,lastSort.e))>.08||Math.abs(lastSort.fov-fov)>.35
}
function requestOrder(points){
 if(sorting||!worker)return
 const {f,r,u}=viewdir(),aspect=canvas.width/canvas.height,tany=lens()
 sorting=true;lastSort={f,e:eye.slice(),fov}
 worker.postMessage({f,r,u,e:eye,tanx:1.32*tany*aspect+.13,tany:1.32*tany+.13,t:token,limit:edge?n:manifest.core,points},points?[points]:[])
}
async function start(){
 const ticket=++token,view=views[0]
 model=manifest.model;resize()
 n=manifest.data[model].count;poseAt(clamp(parseInt(new URLSearchParams(location.hash.slice(1)).get('frame'))||0,0,599))
 await readSurfaces()
 if(manifest.rays)await loadProjectors()
 if(manifest.contact)landData=new Int16Array(await decode("terrain"))
 if(n===0){
  loaded=true;dirty=true;$('guide').style.opacity=0;$('p').value=4;canvas.focus({preventScroll:true})
  return
 }
 $('p').value=2;$('msg').textContent='Decoding local field'
 const h=Math.ceil(n*3/4096)
 if(h>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Scene exceeds this device’s texture limit.')
 const rect=new Uint32Array(h*4096*4),xyz=new Float32Array(3*n)
 let raw=await decode(model)
 if(raw.byteLength!==48*n)throw Error('Scene length did not match the manifest.')
 rect.set(new Uint32Array(raw));const floats=new Float32Array(raw)
 for(let j=0;j<n;j++){
  const b=j*12,k=j*3
  xyz[k]=floats[b];xyz[k+1]=floats[b+1];xyz[k+2]=floats[b+2]
 }
 $('p').value=2;$('msg').textContent='Uploading '+n.toLocaleString('en-US')+' Gaussians'
 texture=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D,texture)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32UI,4096,h,0,gl.RGBA_INTEGER,gl.UNSIGNED_INT,rect)
 gl.uniform1i(U('scene'),0);gl.uniform1i(U('sh'),1)
 worker=new Worker(url)
 worker.onerror=e=>fail(Error(e.message||'A worker did not start'))
 worker.onmessage=({data:{order,t}})=>{
  if(t!==token)return
  sorting=false;visible=order.length
  gl.bindBuffer(gl.ARRAY_BUFFER,orderBuffer);gl.bufferData(gl.ARRAY_BUFFER,order,gl.DYNAMIC_DRAW)
  if(!loaded){
   loaded=true
   $('guide').style.opacity=0;$('p').value=4;canvas.focus({preventScroll:true})
  }
  dirty=true;sortDone++;if(needUpdate())requestOrder()
 }
 $('p').value=3;requestOrder(xyz.buffer)
}
function draw(){
 const {f,r,u}=viewdir(),w=canvas.width,h=canvas.height
 gl.viewport(0,0,w,h);paintSurfaces(f,r,u)
 gl.uniform3fv(U('eye'),eye);gl.uniform3fv(U('rightAxis'),r);gl.uniform3fv(U('upAxis'),u);gl.uniform3fv(U('forward'),f)
 gl.uniform1f(U('focal'),.5*h/lens())
 gl.uniform2f(U('viewport'),w,h);gl.uniform1f(U('expand'),manifest.expand||1.)
 gl.uniform2f(U('bias'),manifest.bias,manifest.gradient)
 if(showField&&visible)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,visible)
 const horizon=50+50*Math.tan(pitch)/lens()
 document.body.style.background='linear-gradient(180deg,#3865ab '+(horizon-64)+'%,#a6c4df '+horizon+'%,#8b9389 '+(horizon+6)+'%,#ada18a 100%)'
 dirty=false
}
let last=0,frames=0,rate=1,edge=true
const limits=createCampusLimits(manifest,groundQuery)
function moveCamera(delta){
 if(!loaded)return
 eye=limits.move(eye,plus(eye,delta))
 ground=limits.floor(eye[0],eye[2])
 dirty=true
}
const crewView={limits,ground:0,scale:manifest.scale,light:manifest.light||.8,sun:manifest.sun||[.34,1,-1.17]}
function animate(t){
 const dt=clamp((t-last)*.001,0,.075);last=t;frames++
 if(loaded){
  if(playing){
   const v=(t-startTime)*.024*rate
   poseAt(v)
   if(v>=599)stop()
  }else if(key.size&&!crew.active){
   const {r,f}=viewdir(),down=k=>key.has(k)?1:0
   const d=plus(mul(r,down('d')-down('a')),mul(f,down('w')-down('s')))
   d[1]+=down('e')-down('q')
   moveCamera(mul(d,dt*(down('shift')?5.6:1.78)*manifest.scale))
  }
  if(dirty||crew.active){if(needUpdate())requestOrder();draw()}
 }
 crewView.check=!!manifest.clearance;crewView.ground=ground;crewView.query=groundQuery;crewView.merge=gl.getContextAttributes()?.stencil?mergeVisitor:null
 crew.frame({dt,eye,...viewdir(),fov:2*Math.atan(lens())/D,view:crewView,keys:key,loaded,playing})
 requestAnimationFrame(animate)
}
function stop(){
 if(!playing)return
 playing=false;$('play').textContent=head>=599?'↻   Replay':'▶   Walk';resize()
}
function play(){
 if(!loaded)return
 if(playing)return stop()
 if(head>=599)head=0
 poseAt(head);crew.reset();playing=true;startTime=performance.now()-head/(.024*rate)
 $('play').textContent='Ⅱ   Pause';resize()
}
function free(){stop();manual=true;sync()}
function hide(){document.body.classList.toggle('hidden');$('notes').hidden=true}
function seek(frame){stop();poseAt(frame);lastSort=null;crew.reset();$('play').textContent=head>=599?'↻   Replay':'▶   Walk'}
function go(i){
 const count=views.length+extras.length
 i=(i+count)%count
 if(i<views.length)seek(views[i].frame)
 else{
  const a=extras[i-views.length]
  stop();index=i;eye=a.eye.slice();fov=a.fov;ground=a.ground;orient(a.f,a.r)
  manual=true;lastSort=null;crew.reset()
  $('place').value=i
  $('stats').textContent=a.name+'   ·   Off the route   ·   '+manifest.tag
 }
 canvas.focus({preventScroll:true})
}
function reset(){seek(manual?head:0)}
$('place').onchange=e=>go(+e.target.value);$('reset').onclick=reset
$('scrub').oninput=e=>seek(+e.target.value)
$('info').onclick=()=>{stop();$('notes').hidden=!$('notes').hidden}
$('close').onclick=()=>{$('notes').hidden=true;canvas.focus()}
$('next').onclick=()=>go(index+1);$('prev').onclick=()=>go(index-1)
$('play').onclick=()=>{play();canvas.focus()};$('hide').onclick=hide;canvas.ondblclick=hide
if(!document.fullscreenEnabled)$('fullscreen').hidden=true
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>$('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen'
function slide(length){
 free()
 const step=clamp(length,-2,2)
 // Telephoto viewpoints change focal length from the same observation point.
 // Walking still uses the regular terrain controls.
 if(!crew.active&&index<views.length&&samples[0][3]<20){
  fov=clamp(fov*Math.exp(-.28*step),5,52)
  dirty=true
 }else moveCamera(mul(viewdir().f,step*manifest.scale))
}
canvas.addEventListener('wheel',e=>{e.preventDefault();slide(-clamp(e.deltaY,-120,120)*.005)},{passive:false})
canvas.onpointerdown=e=>{stop();canvas.focus();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])}
canvas.onpointermove=e=>{
 const x=pointers.get(e.pointerId);if(!x)return
 free()
 const next=[e.clientX,e.clientY]
 if(pointers.size===1){
  const sensitivity=.0028*Math.min(1,fov/42)
  yaw-=(next[0]-x[0])*sensitivity
  pitch=clamp(pitch+(next[1]-x[1])*sensitivity,-1.46,1.46)
 }
 else{const o=[...pointers.values()].find(p=>p!==x);if(o)slide((norm(sub(next,o))-norm(sub(x,o)))*.012)}
 pointers.set(e.pointerId,next);dirty=true
}
canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>pointers.delete(e.pointerId)
window.onkeydown=e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||['SELECT','INPUT'].includes(e.target.tagName))return
 const k=e.key.toLowerCase()
 if(['w','s','a','d','q','e','shift'].includes(k)){key.add(k);if(!crew.active)free();else stop()}
 if(e.repeat)return
 if(k==='v')$('detailMode').click();if(k==='h')hide();if(k==='t'&&itineraries.length>1)changePath((active+1)%itineraries.length);if(k==='r')reset()
 if(k==='escape'){$('notes').hidden=true;document.body.classList.remove('hidden')}
 if(k==='arrowleft')go(index-1);if(k==='arrowright')go(index+1)
 if(k===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play()}
}
window.onkeyup=e=>key.delete(e.key.toLowerCase());window.onblur=()=>key.clear()
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
$('robot').addEventListener('change',()=>{stop();dirty=true;visitorDrop();canvas.focus({preventScroll:true});if(crew.active&&pitch>.09){pitch=.06;dirty=true;manual=true;sync()}})
window.onresize=resize
window.field={go,seek,play,stop,changePath,limits,get paths(){return itineraries.map(o=>o.name)},get path(){return active}, get status(){return {occludedFrames:crewFrames,rigLinks:visitor?.parts?.length||0,triangles:manifest.layers.reduce((a,b)=>a+b.elements/3,0),sky:!!skyTexture,index,loaded,sorting,n,visible,frames,eye:eye.slice(),fov,forward:viewdir().f,drawn:loaded&&!dirty,sortDone,err:gl?.getError(),head,playing}},
 setUI(show){document.body.classList.toggle('hidden',!show)},get views(){return views}}
try{init();start().catch(fail);requestAnimationFrame(animate)}catch(e){fail(e)}









