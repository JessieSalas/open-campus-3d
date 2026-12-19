import {createRobot,createDaylight} from './index.mjs'
import {shadows} from './shadow.mjs'
import {clamp,indexRobot,pick,presentation,apply,position,direction,measurement,trajectory} from './lab-geometry.mjs'
import {nice,chain} from './study.mjs'
const $=id=>document.getElementById(id),TAU=2*Math.PI
const {sin,cos,hypot,max,min}=Math
const fixed={
 g1:{yaw:.61,tilt:.159,dist:2.75,y:.658,diameter:.79,r:.435,step:.1,detail:.76,clear:.4},
 spot:{yaw:1.037,tilt:.295,dist:1.88,y:.312,diameter:1.375,r:.757,step:.1,detail:.644,clear:.405},
 tello:{yaw:.61,tilt:.57,dist:.295,y:.022,diameter:.192,r:.128,step:.02,detail:.123,clear:.091}
}
const V3=(x=0,y=0,z=0)=>new pc.Vec3(x,y,z)
export function createStage(callbacks){
 const stage=$('stage'),floor=$('floor'),overlay=$('overlay')
 const app=new pc.Application(stage,{graphicsDeviceOptions:{antialias:true,alpha:true,preserveDrawingBuffer:false}})
 app.autoRender=false
 const camera=new pc.Entity('Inspection camera',app)
 camera.addComponent('camera',{clearColor:new pc.Color(0,0,0,0),fov:35,nearClip:.0002,farClip:20})
 camera.camera.layers=camera.camera.layers.filter(id=>id!==pc.LAYERID_SKYBOX)
 app.root.addChild(camera)
 function daylight(name,aim,amp,rgb){
   const lamp=new pc.Entity(name,app)
   lamp.addComponent('light',{type:'directional',color:new pc.Color(...rgb),intensity:amp})
   app.root.addChild(lamp);lamp.setRotation(new pc.Quat().setFromDirections(pc.Vec3.UP,V3(...aim).normalize()))
   return lamp
 }
 const sun=daylight('Main softbox',[-.69,1,.6],1.62,[1,.949,.887])
 daylight('Rim',[.75,.57,-.69],.83,[.79,.894,1])
 app.scene.ambientLight=new pc.Color(.298,.342,.385)
 app.scene.envAtlas=createDaylight(pc,app,sun)
 app.scene.skyboxIntensity=.81
 let width=1,height=1,pixelRatio=1,dirty=true,glue,bot,bank,kind,clip,instant=0,geom,glow
 let az=.61,el=.18,zoom=1,focused=false,solo=false,marker=true,measure=false,autorotate=false
 let axis=-1,piece=-1,entry,frameInfo,hit
 let calipers=false,pins=[],spanData,trail=false,pathPoints=null
 let target=V3(),eye=V3(),distance=1,focal=1,basis,flKey=''
 const request=()=>{dirty=true}
 function resize(){
   width=stage.clientWidth;height=stage.clientHeight
   if(!width||!height)return
   pixelRatio=min(2,Math.max(1,window.devicePixelRatio||1),Math.sqrt(3400000/(width*height)))
   const w=Math.round(width*pixelRatio),h=Math.round(height*pixelRatio)
   app.graphicsDevice.resizeCanvas(w,h)
   for(const x of [floor,overlay]){x.width=w;x.height=h;x.getContext('2d').setTransform(pixelRatio,0,0,pixelRatio,0,0)}
   focal=.5*height/Math.tan(Math.PI*camera.camera.fov/360)
   flKey='';request()
 }
 function bind(){
   if(!solo&&!glue)glue=shadows(pc,app,app.scene.layers.getLayerById(pc.LAYERID_WORLD),bot.root,kind,1,sun,0)
 }
 function model(k,study){
   glue?.destroy();glue=undefined
   glow?.destroy();bot?.destroy()
   kind=k;bank=study
   bot=createRobot(pc,app,k,{shadow:false});geom=indexRobot(bot,study,k)
   glow=presentation(pc,app,geom)
   pathPoints=null;trail=solo=focused=autorotate=measure=calipers=false;piece=axis=-1;hit=undefined
   pins=[];spanData=undefined;$('pair').hidden=true;stage.classList.remove('picking')
   bind();reset();request()
 }
 function pose(tape,i){
   if(clip!==tape)pathPoints=null
   if(clip!==tape&&pins.length===2)spanData=measurement(pc,bank,kind,tape,pins)
   clip=tape;instant=i;entry=apply(geom,bank,tape,i)
   request()
 }
 function buttons(){
   for(const [id,flag] of Object.entries({focus:focused,solo,measure,calipers,trail,tags:marker,turntable:autorotate}))$(id).setAttribute('aria-pressed',String(flag))
   $('pathKey').hidden=!trail||calipers
   $('help').hidden=trail||calipers
   $('solo').disabled=piece<0
   $('focus').disabled=solo
   $('focus').dataset.tip=focused?'Full view':'Focus'
   $('solo').dataset.tip=solo?'Show robot':'Isolate'
   $('turntable').dataset.tip=autorotate?'Stop orbit':'Orbit'
 }
 function select(part,ax,intersection){
   const wasPart=piece>=0
   if(part!==piece&&focused)zoom=1
   hit=intersection;piece=part;axis=ax;pathPoints=null
   if(part<0&&solo){glow.show(-1,false);solo=focused=false;bind()}
   if(wasPart!== (part>=0))zoom=1
   glow.show(piece,solo)
   buttons();request()
 }
 function setSolo(flag){
   if((piece<0&&flag)||flag===solo)return
   solo=flag;focused=flag;zoom=1
   if(solo){glue?.destroy();glue=undefined}
   else{glow.show(-1,false);bind()}
   glow.show(piece,solo);buttons();request()
 }
 function reset(){
    if(calipers)closePair()
    setSolo(false);focused=false;autorotate=false;trail=false
    const f=fixed[kind];az=f.yaw;el=f.tilt;zoom=1
    $('view').value='orbit'
    buttons();request()
 }
 function toggleFocus(){
   if(solo)setSolo(false)
   else{focused=!focused;zoom=1;request();buttons()}
 }
 function coord(local){return position(pc,geom,bank.pieces[piece],local)}
 function pivot(){
   if(piece<0)return geom.nodes[bank.axes[axis].node].getPosition().clone()
   const p=bank.pieces[piece]
   if(!solo&&!focused)return coord(hit?.localMm||p.centroidMm)
   return coord(p.minMm.map((x,i)=>(x+p.maxMm[i])*.5))
 }
 function projection(q){
   const v=V3().sub2(q,eye),z=v.dot(basis.f)
   if(z<camera.camera.nearClip)return null
   return [width*.5+focal*v.dot(basis.r)/z,height*.5-focal*v.dot(basis.u)/z,z]
 }
 function originRay(x,y){
   const d=basis.f.clone()
   d.add(basis.r.clone().mulScalar((x-width*.5)/focal))
   d.add(basis.u.clone().mulScalar((height*.5-y)/focal))
   return d
 }
 function locate(x,y){
   if(!geom||!basis)return
   return pick(pc,geom,eye,originRay(x,y),solo?piece:-1,camera.camera.nearClip)
 }
 function line(c,a,b,color,w=1,dash=[]){
   if(!a||!b)return
   c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash)
   c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();c.setLineDash([])
 }
 function ground(){
   const code=[kind,az,el,zoom,target.y,focused,solo].join(',')
   if(flKey===code)return
   flKey=code
   const c=floor.getContext('2d')
   c.clearRect(0,0,width,height)
   if(focused||solo||el<.01||zoom<.68)return
   const f=fixed[kind],R=f.r
   // Arc rings are world-space contact references around the horizontal root.
   for(const m of [.585,1,1.13]){
     c.beginPath()
     for(let k=0;k<=160;k++){
       const a=k/160*TAU,u=projection(V3(R*m*cos(a),0,R*m*sin(a)))
       if(!u)continue
       if(!k)c.moveTo(...u.slice(0,2));else c.lineTo(...u.slice(0,2))
     }
     c.strokeStyle=m===1?'#57756d64':'#718e842d'
     c.lineWidth=.8;c.stroke()
   }
   for(let i=0;i<96;i++){
     const a=i*TAU/96
     const tx=m=>projection(V3(R*m*cos(a),0,R*m*sin(a)))
     line(c,tx(1),tx(i%8?1.024:1.068),i%8?'#425f574f':'#3c64568a',.8)
   }
   for(let i=0;i<4;i++){
      const a=i*TAU/4
      line(c,projection(V3()),projection(V3(cos(a)*R,0,sin(a)*R)),'#6f888050',.7,[3,5])
   }
 }
 function closePair(){
   calipers=false;pins=[];spanData=undefined
   stage.classList.remove('picking');$('pair').hidden=true
   buttons();request()
 }
 function pairInput(q){
   if(pins.length===2){pins=[];spanData=undefined}
   if(q){
     callbacks.stop()
     pins.push({...q,sampleIndex:instant,motion:callbacks.mode()})
     if(pins.length===2)spanData=measurement(pc,bank,kind,clip,pins)
   }
   $('pins').textContent=pins.length===0?'Orbit to inspect hidden surfaces.':
     pins.map((q,i)=>'AB'[i]+' · '+q.piece.toUpperCase()).join('    ')
   $('pairActions').hidden=!pins.length
   $('pairReport').hidden=pins.length!==2
   request()
 }
 function beginPair(){
   callbacks.stop()
   autorotate=measure=false;calipers=true
   pins=[];spanData=undefined;stage.classList.add('picking')
   $('pair').hidden=false
   pairInput();buttons()
 }
 function drawPair(c){
   const projected=pins.map(q=>projection(position(pc,geom,bank.pieces[q.index],q.localMm)))
   $('length').textContent=spanData?spanData.lengths[instant].toFixed(2)+' mm':pins.length?'Select point B':'Select point A'
   const [a,b]=projected
   if(a&&b){
     line(c,a,b,'#fdfff6',4.4)
     line(c,a,b,'#163933',2,[7,4])
   }
   for(const [j,x] of projected.entries()){
     if(!x)continue
     c.fillStyle=j?'#c94c12':'#08695c';c.strokeStyle='white';c.lineWidth=1.8
     c.beginPath();c.arc(x[0],x[1],5,0,TAU);c.fill();c.stroke()
     const dx=j?13:-13,dy=j?13:-13
     const tx=x[0]+dx,ty=x[1]+dy
     c.beginPath();c.arc(tx,ty,10.5,0,TAU);c.fill();c.stroke()
     c.fillStyle='white';c.textAlign='center';c.font='600 12px ui-monospace,monospace';c.fillText('AB'[j],tx,ty+4)
   }
 }
 function drawTrail(c){
   if(!pathPoints){
     const a=bank.axes[axis]
     const p=piece<0?{ancestry:chain(bank.parents,a.node),centroidMm:[0,0,0]}:bank.pieces[piece]
     const data=trajectory(pc,bank,kind,clip,p,hit?.localMm||p.centroidMm)
     pathPoints=data.map(([x,y,z],j)=>V3(.001*x-clip.samples[j].root[0],.001*y,.001*z-clip.samples[j].root[2]))
   }
   const points=pathPoints.map(projection)
   // A projected overlay remains legible through the body. It always follows
   // horizontal-root-centered coordinates, exactly like the studio geometry.
   for(let i=1;i<points.length;i++)line(c,points[i-1],points[i],'#fbf8efdd',3.7)
   for(let i=1;i<points.length;i++){
     const color=i<=instant?'#086457':'#cc5a22bc'
     line(c,points[i-1],points[i],color,1.95)
     if(i%15===0&&points[i]){
       const [x,y]=points[i]
       c.fillStyle=color;c.beginPath();c.arc(x,y,i%60?2.3:3.25,0,TAU);c.fill()
     }
   }
   const q=points[instant]
   if(q){
     c.fillStyle='#162e2c';c.strokeStyle='white';c.lineWidth=1.8
     c.beginPath();c.arc(q[0],q[1],4.6,0,TAU);c.fill();c.stroke()
   }
 }
 function annot(){
   const c=overlay.getContext('2d')
   c.clearRect(0,0,width,height)
   if(calipers){drawPair(c);return}
   if(trail)drawTrail(c)
   if(measure&&piece>=0){
     const p=bank.pieces[piece],a=[]
     for(let k=0;k<8;k++)a.push(projection(coord(p.minMm.map((low,j)=>k&(1<<j)?p.maxMm[j]:low))))
     for(let k=0;k<8;k++)for(const j of [1,2,4])if(!(k&j))line(c,a[k],a[k|j],'#0e756da1',1.2,[4,3])
     const t=p.extentMm.map(x=>x.toFixed(x<1?3:x<10?2:1)).join(' × ')+' mm'
     c.font='12px ui-monospace,monospace';c.textAlign='center'
     const w=c.measureText(t).width+18,u=width*.5
     c.fillStyle='#12362fe8';c.beginPath();c.roundRect(u-w/2,13,w,28,5);c.fill()
     c.fillStyle='white';c.fillText(t,u,31)
   }
   const q=piece<0?pivot():coord(hit?.localMm||bank.pieces[piece].centroidMm),uv=projection(q)
   if(!uv)return
   const [x,y]=uv
   const f=fixed[kind]
   if(measure&&piece<0){
     const a=bank.axes[axis],v=direction(pc,geom,a),vec=f.r*.33
     const tip=projection(q.clone().add(v.clone().mulScalar(vec))),back=projection(q.clone().add(v.clone().mulScalar(-vec)))
     const e1=V3().cross(v,Math.abs(v.y)<.88?pc.Vec3.UP:pc.Vec3.RIGHT).normalize()
     const e2=V3().cross(v,e1)
     const ring=t=>projection(q.clone().add(e1.clone().mulScalar(vec*.6*cos(t))).add(e2.clone().mulScalar(vec*.6*sin(t))))
     for(let i=0;i<96;i++)line(c,ring(i*TAU/96),ring((i+1)*TAU/96),'#bc5d21b8',1.45)
     line(c,back,tip,'#cf5217',2)
     if(tip){c.fillStyle='#a9420d';c.beginPath();c.arc(tip[0],tip[1],4,0,TAU);c.fill()}
   }
   if(x<0||y<0||x>width||y>height||!marker||solo)return
   const txt=piece>=0?bank.pieces[piece].id.toUpperCase():bank.axes[axis].label+'  '+entry.q[axis].toFixed(1)+bank.axes[axis].unit
   c.font='600 12px -apple-system,system-ui,sans-serif'
   const w=c.measureText(txt).width+23
   const left=(x>width*.54||x+w+116>width)&&x-w>14
   const dy=y>height-97?-34:28
   const ex=clamp(x+(left?-1:1)*min(90,width*.126),left?w+12:12,left?width-12:width-w-12)
   const ey=clamp(y+dy,30,height-55)
   const xx=left?ex-w:ex
   line(c,uv,[ex,ey],'#193932de',1.1)
   c.fillStyle='#122e29ef';c.beginPath();c.roundRect(xx,ey-14,w,28,6);c.fill()
   c.textAlign='left';c.fillStyle='#fffdf8';c.fillText(txt,xx+11,ey+4)
   c.fillStyle='#d96426';c.strokeStyle='white';c.lineWidth=2
   c.beginPath();c.arc(x,y,5.5,0,TAU);c.fill();c.stroke()
 }
 function update(){
   if(!geom||!entry||!dirty)return
   dirty=false
   const f=fixed[kind],p=bank.pieces[piece]
   const size=p?hypot(...p.extentMm)*.001:0
   let dist=max(f.dist,f.diameter*(width<510&&kind==='tello'?2.37:2.09)*height/width)
   if(focused){
     dist=piece<0?f.detail:max(solo?.00025:f.clear,size*2.54*max(1,height/width))
     target=pivot()
   }else target=V3(0,f.y+(kind==='tello'?entry.root[1]:0),0)
   distance=dist*zoom
   eye=target.clone().add(V3(sin(az)*cos(el),sin(el),cos(az)*cos(el)).mulScalar(distance))
   camera.camera.nearClip=Math.max(.000003,Math.min(.007,distance*.009))
   camera.setPosition(eye);camera.lookAt(target)
   basis={f:camera.forward.clone(),r:camera.right.clone(),u:camera.up.clone()}
   const holder=kind==='tello'?{padLocal:[[-.0458,0,-.0422],[-.0458,0,.0422],[.0458,0,-.0422],[.0458,0,.0422]]}:entry
   glue?.update({x:0,y:0,z:0,altitude:entry.root[1],light:1},holder)
   const mm=distance*1000/focal,wanted=mm*76
   const decade=10**Math.floor(Math.log10(wanted))
   const niceMM=[1,2,5,10].map(x=>x*decade).filter(x=>x<=wanted).at(-1)||decade
   $('line').style.width=(niceMM/mm)+'px'
   $('metric').lastElementChild.textContent=Number(niceMM.toPrecision(2))+' mm'
   $('metric').title='Screen scale at the orbit center'
   $('hero').hidden=focused||solo||calipers||zoom<.79||measure&&piece>=0
   ground();annot()
   app.renderNextFrame=true
 }
 const points=new Map()
 let gesture=0,origin=null,travel=0
 function span(){const [a,b]=[...points.values()];return hypot(a.x-b.x,a.y-b.y)}
 stage.onpointerdown=e=>{
   if(e.button!==0)return
   stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(points.size===1){origin=[e.clientX,e.clientY];travel=0}
   if(points.size===2){gesture=span();travel=40}
   autorotate=false;buttons()
 }
 stage.onpointermove=e=>{
   const old=points.get(e.pointerId)
   if(!old)return
   const x=e.clientX,y=e.clientY
   points.set(e.pointerId,{x,y})
   if(points.size===2){
    const d=span()
    if(d>1&&gesture>1)zoom=clamp(zoom*gesture/d,.23,3.6)
    gesture=d
   }else if(points.size===1){
    travel=max(travel,hypot(x-origin[0],y-origin[1]))
    if(travel>3){
     az-=(x-old.x)*.008
     el=clamp(el+(y-old.y)*.008,-1.50,1.54)
     $('view').value='orbit'
    }
   }
   request()
 }
 stage.onpointerup=e=>{
   if(points.size===1&&travel<4&&points.has(e.pointerId)){
     const box=stage.getBoundingClientRect(),q=locate(e.clientX-box.left,e.clientY-box.top)
     if(q){
       if(calipers)pairInput(q)
       else callbacks.piece(q.index,q)
     }else if(calipers)callbacks.tell('Click the model to place a surface point.')
   }
   points.delete(e.pointerId)
 }
 stage.onlostpointercapture=e=>points.delete(e.pointerId)
 stage.onpointercancel=e=>points.delete(e.pointerId)
 stage.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(clamp(e.deltaY,-250,250)*.0017),.23,3.6);request()},{passive:false})
 $('view').onchange=e=>{
   const angles={orbit:[fixed[kind].yaw,fixed[kind].tilt],front:[0,.025],back:[Math.PI,.025],left:[Math.PI*.5,.025],right:[-Math.PI*.5,.025],top:[0,Math.PI*.5-.002]}
   ;[az,el]=angles[e.target.value];autorotate=false;buttons();request()
 }
 $('home').onclick=reset
 $('focus').onclick=toggleFocus
 $('solo').onclick=()=>setSolo(!solo)
 $('measure').onclick=()=>{if(calipers)closePair();measure=!measure;buttons();request()}
 $('calipers').onclick=()=>calipers?closePair():beginPair()
 $('pairClose').onclick=closePair
 $('pairReset').onclick=beginPair
 $('trail').onclick=()=>{if(calipers)closePair();trail=!trail;buttons();request()}
 $('tags').onclick=()=>{marker=!marker;buttons();request()}
 $('turntable').onclick=()=>{autorotate=!autorotate;$('view').value='orbit';buttons()}
 const resizeObserver=new ResizeObserver(resize)
 resizeObserver.observe(stage);resize()
 app.on('update',dt=>{
   if(document.hidden)return
   callbacks.tick(dt)
   if(autorotate&&!$('dialog').open){az+=min(dt,.1)*.38;request()}
   update()
 })
 const state=()=>({geom,entry,bank,kind,instant,axis,piece,solo,focused,measure,marker,autorotate,trail,calipers,pins,spanData,hit,clip,eye,projection,target,distance,width,height})
 return {model,pose,select,reset,toggleFocus,setSolo,update,locate,state,start:()=>app.start()}
}
