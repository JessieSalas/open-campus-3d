import {icon} from './lab-icons.mjs'
import {createStage} from './lab-stage.mjs'
import {clamp,position} from './lab-geometry.mjs'
import {dialogAction,delta,specs,scaleNote,pieceRecord} from './lab-report.mjs'
import {about,nice,models,fps,unitOf,movingAxes,principal} from './study.mjs'
const $=id=>document.getElementById(id)
for(const node of document.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon)
const data=globalThis.studyData
let kind,study,clip,tape,mode=0,t=0,index=0,active=0,part=-1,tab='motion',running=true,repeat=true,rate=1,searchAxis=-1
let buttons=[],pieceButtons=[],renderedAxis=-1,counts=[],keys='',displayed=-1
const prefersSlow=matchMedia('(prefers-reduced-motion: reduce)').matches
const stage=createStage({piece:choosePiece,tick,stop:()=>play(false),mode:modeName,tell:message=>tell(message)})
const enter=(node,v)=>node.setAttribute('aria-pressed',String(!!v))
const tell=(()=>{let h;return text=>{clearTimeout(h);$('live').textContent=text;h=setTimeout(()=>$('live').textContent='',2100)}})()
function play(flag){
 running=flag
 if(flag&&index>=240)seek(0)
 const name=flag?'Pause':'Play'
 $('play').setAttribute('aria-label',name)
 $('play').title=name+' (space)'
 $('play').innerHTML=icon(flag?'pause':'play',21)
}
function jump(i){
 index=clamp(Math.round(i),0,240)
 if(index!==displayed){
   displayed=index;stage.pose(clip,index);updateUI()
 }
}
function seek(i){t=clamp(Math.round(i),0,240)/fps;jump(i)}
function paused(i){play(false);seek(i)}
function tick(dt){
 if(!running||$('dialog').open||!study||!clip)return
 t+=Math.min(.10,dt)*rate
 if(t>=4+1/fps){
   if(repeat)t%=4+1/fps
   else{t=4;play(false)}
 }
 jump(Math.floor(t*fps+.000001))
}
function modeName(){return about[kind].labels[mode]||'Variation'}
function setMode(m,start=true){
 mode=m;clip=tape[mode];displayed=-1
 $('modes').replaceChildren(...about[kind].labels.map((label,j)=>{
   const b=document.createElement('button');b.textContent=label;b.dataset.mode=String(j)
   b.onclick=()=>setMode(j,true);enter(b,mode===j);return b
 }))
 if(m===3){
  const b=document.createElement('button');b.textContent='✳';b.title='Variation';b.onclick=()=>setMode(2);enter(b,true);$('modes').append(b)
 }
 for(const [j,b] of buttons.entries()){
  const a=study.axes[j],h=clip.bands[j]
  const map=v=>clamp((v-a.lo)/(a.hi-a.lo)*100,0,100)
  b.style.setProperty('--low',map(h.min)+'%')
  b.style.setProperty('--span',(map(h.max)-map(h.min))+'%')
 }
 seek(0);play(start);headerAxis();if(tab==='pieces')card()
}
function selectModel(id){
 kind=id;study=data.files[id];tape=data.dynamic[id]
 part=-1;active=about[id].home;searchAxis=-1
 $('find').value='';$('group').replaceChildren(new Option('All groups',''))
 for(const g of new Set(study.pieces.map(p=>p.group)))$('group').add(new Option(g,g))
 $('type').textContent=about[id].number+'   /   '+about[id].type
 $('modelName').textContent=about[id].title
 $('byline').textContent=about[id].profile
 $('count').textContent=study.pieces.length
 for(const b of document.querySelectorAll('[data-id]'))enter(b,b.dataset.id===id)
 stage.model(id,study);stage.select(-1,active)
 $('rackTitle').textContent=(id==='tello'?'Rotors':'Joint axes')+' · '+study.axes.length
 $('units').textContent=about[id].band+' '+(id==='tello'?'(°/s)':'(°)')
 $('units').title=scaleNote(id)
 $('indicatorLabel').textContent=id==='tello'?'Attitude':'Feet'
 $('axes').replaceChildren()
 let last=''
 buttons=study.axes.map(({label,lo,hi,group,unit},i)=>{
   if(group!==last){
    const h=document.createElement('div');h.className='axis-section';h.textContent=group
    $('axes').append(h);last=group
   }
   const b=document.createElement('button')
   b.dataset.axis=i
   const short=id==='g1'?label.replace(/^(Left |Right )/,''):id==='spot'?label.slice(group.length+1):label
   b.innerHTML='<span>'+nice(short)+'</span><i class="track"><b></b></i><em></em>'
   b.title=label+' · '+lo.toFixed(1)+' to '+hi.toFixed(1)+unit+' · '+scaleNote(id)
   b.setAttribute('aria-label',label)
   b.onclick=()=>chooseAxis(i)
   $('axes').append(b)
   return b
 })
 counts=(id==='g1'?['L','R']:id==='spot'?['FL','FR','HL','HR']:[]).map(tag=>{
   const b=document.createElement('b');b.textContent=tag;return b
 })
 $('pads').replaceChildren(...counts)
 $('tp-specs').innerHTML=specs(id,study)
 selectTab('motion')
 setMode(0,!prefersSlow);$('axes').scrollTop=0
 $('tp-specs').scrollTop=0
 stage.update()
}
function headerAxis(){
 const a=study.axes[active],b=clip.bands[active]
 if(!a)return
 $('axisCaption').textContent='Axis '+String(a.id+1).padStart(2,'0')+'  /  '+a.group
 $('axisName').textContent=a.label
 $('changeLabel').textContent=kind==='tello'?'Rate change':'Angle rate'
 $('axisMin').textContent=b.min.toFixed(1)+a.unit
 $('axisMax').textContent=b.max.toFixed(1)+a.unit
 for(const [i,b] of buttons.entries())enter(b,i===active)
 renderedAxis=active
 updateUI()
}
function ensureVisible(scroller,b){
 if(!b)return
 const r=b.getBoundingClientRect(),s=scroller.getBoundingClientRect()
 if(r.top<s.top||r.bottom>s.bottom)scroller.scrollTop+=r.top-s.top-(s.height-r.height)/2
}
function chooseAxis(j){
 if(!study.axes[j])return
 active=j;part=-1
 if(tab!=='motion')selectTab('motion')
 else{stage.select(-1,j);headerAxis()}
 ensureVisible($('axes'),buttons[j])
}
function filterPieces(){
 const query=$('find').value.trim().toLowerCase().replaceAll('_',' ').split(/\s+/),group=$('group').value
 const fragment=document.createDocumentFragment()
 const count=study.pieces.length
 let total=0
 pieceButtons=study.pieces.map((p,i)=>{
  const searchText=[p.id,p.link,p.assembly,p.material,p.geometryClass,p.group,p.color].join(' ').replaceAll('_',' ').toLowerCase()
  if(group&&p.group!==group||!query.every(s=>searchText.includes(s))||searchAxis>=0&&!p.axes.includes(searchAxis))return null
  const b=document.createElement('button')
  b.dataset.piece=i
  b.title=p.id+' · '+p.assembly+' · '+p.link+' · '+p.triangles+' triangles'
  b.innerHTML='<small>'+p.id.split('-').at(-1)+'</small><span><strong>'+nice(p.assembly)+'</strong><em>'+nice(p.link)+(p.of>1?'  ·  '+p.member+' of '+p.of:'')+'</em></span><span class="number">'+p.vertices.toLocaleString('en-US')+' v</span>'
  enter(b,i===part)
  b.onclick=()=>choosePiece(i)
  fragment.append(b);total++
  return b
 })
 $('resultCount').textContent=(searchAxis>=0?study.axes[searchAxis].label+' · ':'')+total+' of '+count+' pieces'
 if(!total){
  const p=document.createElement('p')
  p.style.padding='15px';p.textContent='No matching geometry. Try a different name, ID or group.'
  fragment.append(p)
 }
 $('index').replaceChildren(fragment)
 $('index').scrollTop=0
}
function clearFilters(){
 searchAxis=-1;$('group').value='';$('find').value='';filterPieces()
}
function card(){
 if(part<0)return
 const p=study.pieces[part],s=stage.state(),values=clip.paths[part]
 const title=nice(p.assembly)
 const unit=p.extentMm.some(x=>x<1)?2:1
 $('card').innerHTML=
   '<div class="caption"><small>'+p.id+' · '+p.geometryClass+'</small><button class="subtle" data-do="details" id="pieceMore">Details '+icon('arrow')+'</button></div>'+
   '<h2>'+title+'</h2><p>'+nice(p.link)+(p.of>1?' · Member '+p.member+' of '+p.of:'')+' · '+p.triangles.toLocaleString('en-US')+' triangles</p>'+
   '<div class="numbers">'+['Width X','Height Y','Depth Z'].map((label,j)=>'<div><span>'+label+'</span><b>'+p.extentMm[j].toFixed(unit)+' mm</b></div>').join('')+'</div>'+
   '<div class="footline"><label>Centroid height</label><span id="heightNow" class="number"></span><span class="number">Path '+values[0].toFixed(1)+' mm</span></div>'+
   '<div class="actionrow" style="margin-top:12px"><button data-do="solo" id="soloPiece" class="primary">'+icon('cube',15)+(s.solo?'Show robot':'Isolate')+'</button>'+
   (movingAxes(p).length?'<button data-do="axis/'+(movingAxes(p).includes(active)?active:movingAxes(p).at(-1))+'">View axis</button>':'')+
   '<button data-do="pathExport">Path CSV '+icon('down',14)+'</button></div>'
 updateUI()
}
function choosePiece(i,hit){
 if(!study.pieces[i])return
 if(hit)clearFilters()
 if(hit){play(false);hit.sampleIndex=index;hit.motion=modeName()}
 const old=part
 part=i
 const p=study.pieces[i]
 if(movingAxes(p).length&&!movingAxes(p).includes(active))active=movingAxes(p).at(-1)
 if(tab!=='pieces')selectTab('pieces',hit)
 else{
   stage.select(i,active,hit)
   if(pieceButtons[old])enter(pieceButtons[old],false)
   if(pieceButtons[i])enter(pieceButtons[i],true)
   card()
 }
 ensureVisible($('index'),pieceButtons[i])
}
function selectTab(next,hit){
 tab=next
 for(const b of document.querySelectorAll('[data-tab]')){
   const yes=b.dataset.tab===tab
   enter(b,yes);$('tp-'+b.dataset.tab).hidden=!yes
 }
 if(next==='motion'){
  stage.select(-1,active)
  if(clip&&study===data.files[kind]&&clip===tape[mode])headerAxis()
 }else if(next==='pieces'){
  if(part<0){
    part=principal(study,active)?.i||0
  }
  stage.select(part,active,hit)
  card();filterPieces();ensureVisible($('index'),pieceButtons[part])
 }
}
function graph(){
 const c=$('graph'),w=c.clientWidth,h=c.clientHeight
 if(w<10||h<20||!clip||!study)return
 const r=Math.min(2,window.devicePixelRatio||1)
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){
  c.width=Math.round(w*r);c.height=Math.round(h*r)
 }
 const g=c.getContext('2d')
 g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
 const xs=x=>4+(w-8)*x/240
 const b=clip.bands[active],mid=(b.max+b.min)/2,diff=Math.max(kind==='tello'?20:.5,b.max-b.min)
 const ys=v=>(h-18)/2-(h-38)*(v-mid)/diff
 g.lineWidth=1;g.strokeStyle='#d8e2dc';g.fillStyle='#69817c';g.font='10px ui-monospace,monospace'
 for(let k=0;k<=4;k++){
   const x=xs(k*60)
   g.textAlign=k===0?'left':k===4?'right':'center'
   g.fillText(k+'s',x,h-4);g.beginPath();g.moveTo(x,4);g.lineTo(x,h-20);g.stroke()
 }
 const zero=ys(0)
 if(zero>2&&zero<h-21){
   g.setLineDash([3,3]);g.beginPath();g.moveTo(4,zero);g.lineTo(w-4,zero);g.strokeStyle='#98aba4';g.stroke();g.setLineDash([])
 }
 const line=new Path2D()
 clip.samples.forEach((s,i)=>line.lineTo(xs(i),ys(s.q[active])))
 const haze=new Path2D(line)
 haze.lineTo(xs(240),h-20);haze.lineTo(xs(0),h-20);haze.closePath()
 const grad=g.createLinearGradient(0,0,0,h)
 grad.addColorStop(0,'#53a99049');grad.addColorStop(1,'#53a99006')
 g.fillStyle=grad;g.fill(haze);g.lineWidth=1.9;g.lineJoin='round';g.strokeStyle='#086d5c';g.stroke(line)
 const x=xs(index),y=ys(clip.samples[index].q[active])
 g.lineWidth=1;g.beginPath();g.moveTo(x,2);g.lineTo(x,h-19);g.strokeStyle='#c9581a';g.stroke()
 g.beginPath();g.arc(x,y,4.8,0,2*Math.PI);g.fillStyle='#e36e30';g.fill();g.lineWidth=1.7;g.strokeStyle='white';g.stroke()
}
function updateUI(){
 const s=clip.samples[index],air=kind==='tello'
 $('time').value=index
 $('time').style.setProperty('--pos',index*100/240+'%')
 $('frame').textContent='F '+String(index).padStart(3,'0')
 $('now').textContent=(index/60).toFixed(2)
 if(tab==='pieces'){
   const p=study.pieces[part]
   if(p&&$('heightNow')){
    $('heightNow').textContent=(position(pc,stage.state().geom,p).y*1000).toFixed(2)+' mm'
    const b=$('soloPiece')
    if(b)b.lastChild.nodeValue=stage.state().solo?'Show robot':'Isolate'
   }
   return
 }
 if(tab!=='motion')return
 const u=unitOf(kind)
 $('value').textContent=s.q[active].toFixed(1)+u
 $('axisRate').textContent=delta(clip.samples,index,active).toFixed(1)+(air?'°/s²':'°/s')
 if(air){
   $('mechanics').classList.remove('flag')
   $('pads').textContent='P '+s.pitch.toFixed(1)+'° · R '+s.roll.toFixed(1)+'°'
   $('distance').textContent=Math.round(s.root[1]*1000)+' mm lift'
 }else{
   const feet=s.feet||s.legs
   for(const [j,b] of counts.entries()){
    const on=feet[j].contact
    b.classList.toggle('on',on);b.title=(on?'Near floor':'Swing')+' · 0.5 mm band'
   }
   $('mechanics').classList.toggle('flag',!feet.some(x=>x.contact)||clip.shape.stepOverHalfMm.some(j=>j.sample===index))
   $('distance').textContent=mode===1?(s.yaw*180/Math.PI).toFixed(1)+'° turn':s.speed.toFixed(2)+' m/s'
 }
 for(const [j,b] of buttons.entries()){
  const a=study.axes[j],v=s.q[j]
  b.style.setProperty('--q',100*clamp((v-a.lo)/(a.hi-a.lo),0,1)+'%')
  b.lastElementChild.textContent=v.toFixed(1)
 }
 graph()
}
for(const b of document.querySelectorAll('[data-id]'))b.onclick=()=>selectModel(b.dataset.id)
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>selectTab(b.dataset.tab)
$('time').oninput=e=>paused(+e.target.value)
$('play').onclick=()=>play(!running)
$('step').onclick=()=>paused(index+1)
$('previous').onclick=()=>paused(index-1)
$('rate').onchange=e=>{rate=Number(e.target.value)}
enter($('loop'),repeat)
$('loop').onclick=()=>{repeat=!repeat;enter($('loop'),repeat)}
$('find').oninput=filterPieces;$('group').onchange=filterPieces;$('clear').onclick=clearFilters
$('solo').addEventListener('click',updateUI)
$('home').addEventListener('click',updateUI)
for(const [name,action] of [['axisMore','axisDetails'],['sources','sources'],['export','export'],['keys','keys']]){
 $(name).onclick=()=>dialogAction(stage.state(),action,modeName())
}
$('close').onclick=()=>$('dialog').close()
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]');if(!b)return
 const [action,detail]=b.dataset.do.split('/')
 if(action==='seek'){$('dialog').close();paused(+detail)}
 else if(['axis','piece','axisPieces'].includes(action)){
   $('dialog').close()
   if(action==='axis')chooseAxis(+detail)
   else if(action==='piece'){clearFilters();choosePiece(+detail)}
   else{
     clearFilters();searchAxis=+detail
     const j=principal(study,+detail).i
     choosePiece(j)
     filterPieces();ensureVisible($('index'),pieceButtons[j])
   }
 }else if(action==='solo'){$('solo').click()}
 else dialogAction(stage.state(),action,modeName())
})
const plot=$('graph')
function scrub(e){
 const rect=plot.getBoundingClientRect()
 paused((e.clientX-rect.left-4)/(rect.width-8)*240)
}
plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e)}
plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e)}
new ResizeObserver(()=>{if(tab==='motion')graph()}).observe(plot)
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||$('dialog').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
 const c=e.key.toLowerCase()
 if(c===' '||c==='arrowright'||c==='arrowleft'){
  if(c===' '&&e.target.tagName==='BUTTON')return
  e.preventDefault()
  if(c===' ')play(!running)
  else paused(index+(c==='arrowright'?1:-1))
  return
 }
 if(e.repeat)return
 if('123'.includes(c)&&c.length===1){selectModel(models[+c-1]);return}
 if(kind==='g1'&&/^[a-z]$/.test(c)){
   keys=(keys+c).slice(-4)
   if(keys==='sock'){stage.reset();setMode(mode===3?0:3);keys='';return}
 }
 const cmd={i:'solo',l:'tags',m:'measure',f:'home',c:'focus',t:'trail',d:'calipers',escape:'home'}[c]
 if(cmd)$(cmd).click()
})
selectModel('g1')
stage.start()
// Read-only observations for local regression tests and reproducible screenshots.
window.workbench={
 get state(){
  const {entry,piece,axis,instant,solo,measure,focused,hit,trail,calipers,pins,spanData}=stage.state()
  return {kind,tab,mode:modeName(),running,rate,instant,piece,axis,solo,measure,focused,hit,entry,trail,calipers,pins,distanceMm:spanData?.lengths[instant],pieces:study.pieces.length,axes:study.axes.length}
 },
 locate(x,y){return stage.locate(x,y)},
 selected(){const s=stage.state();return s.piece>=0?pieceRecord(s,s.piece):null}
}
