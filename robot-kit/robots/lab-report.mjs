import {mechanics,mechanicsCSV} from './lab-motion.mjs'
import {about,sources,nice,stem,compact,round,unitOf,models,fps,principal,movingAxes} from './study.mjs'
import {direction,position,poses,trajectory,triangle,clamp,movement} from './lab-geometry.mjs'
import {icon} from './lab-icons.mjs'
const $=id=>document.getElementById(id)
const fmt=(v,d=2)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d})
const val=(a,d=2)=>a.map(v=>fmt(v,d)).join('  ·  ')
const row=(label,value)=>'<div class="metricline"><span>'+label+'</span><b>'+value+'</b></div>'
const block=(name,body)=>'<h3>'+name+'</h3><p>'+body+'</p>'
const key=(id,label)=>'<button data-do="'+id+'">'+label+'</button>'
const actions=buttons=>'<div class="actionrow">'+buttons+'</div>'
const external=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' '+icon('link')+'</a>'
function raw(id,obj){
 return '<details><summary>'+id+'</summary><pre>'+JSON.stringify(obj,null,2).replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></details>'
}
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"'
const sheet=rows=>rows.map(line=>line.map(quote).join(',')).join('\r\n')+'\r\n'
export function delta(values,i,j){
 const a=Math.max(i-1,0),b=Math.min(i+1,values.length-1)
 return (values[b].q[j]-values[a].q[j])*(fps/(b-a))
}
export const scaleNote=(k)=>k==='g1'?'The interval comes from the pinned URDF. The effort and velocity fields are descriptive values. They are independent of the animation.':
 k==='spot'?'The band represents Boston Dynamics’ SDK interval in the local drawing convention. The modeled frame signs and origin are unverified.':
 'The ±1,800°/s interval is a visual graph scale. Signed rates belong to the animation only.'
function open(kind,html){
 $('modalKind').textContent=kind
 $('article').innerHTML=html
 if(!$('dialog').open)$('dialog').showModal()
 $('dialog').scrollTop=0
}
function panel(id){
 const a=sources.find(x=>x[0]===id)
 if(!a)return ''
 return '<div class="source"><small>'+a[2]+'</small>'+external(a[4],a[3])+'<p>'+a[5]+'</p></div>'
}
export function credits(k){
 const all=sources.filter(s=>s[1]===k)
 open('References · '+about[k].title,
  '<h2>Sources &amp; rights</h2><p>Open Campus 3D contributors, 2026. All assets for this study are stored locally. These source links are optional and require a connection.</p>'+
  all.map(x=>panel(x[0])).join('')+
  '<h3>How to read the evidence</h3><p>Physical product values are references. Rendered dimensions and motion traces come from the displayed models. Individual geometry groups can represent a surface, cosmetic detail or batch of similar features. The assembly labels describe the drawing.</p>'+
  '<p>The manufacturers have not endorsed this work. Original visual contributions are offered under '+external('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')+' to the extent rights apply. The Unitree geometry and model data retain BSD 3-Clause terms. PlayCanvas and original project code have their own notices. Retain the source credits and license text.</p>'+
  '<h3>All source notices</h3><details><summary>Unitree, PlayCanvas and project licenses</summary><pre id="license"></pre></details>'+
  '<details><summary>References for the other models</summary>'+sources.filter(x=>x[1]!==k).map(x=>panel(x[0])).join('')+'</details>')
 $('license').textContent=globalThis.notices
}
function inertial(frame){
 const a=frame.urdfLink
 if(!a||!a.com)return ''
 const I=a.inertia
 return '<h3>Native inertial frame</h3>'+
    '<p>The original link frame is X forward, Y left and Z up. The values below describe this linked body as a whole. They cannot be divided among surface triangles.</p>'+
    row('Mass',fmt(a.mass,7)+' kg')+row('Center, mm',val(a.com.map(x=>x*1000),4))+
    (I?'<p style="margin-top:12px">Symmetric inertia tensor in kg·m²</p><pre>'+[[I.ixx,I.ixy,I.ixz],[I.ixy,I.iyy,I.iyz],[I.ixz,I.iyz,I.izz]].map(a=>a.map(x=>x.toPrecision(8).padStart(16,' ')).join('  ')).join('\n')+'</pre>':'')
}
export function specs(k,study,clip,entry){
 const m=about[k],a=globalThis.studyData.audit.models[k]
 const native=k==='g1',air=k==='tello'
 const extra=native?
  row('Native links','40')+row('Source meshes','36')+row('Added records','9')+row('Link mass sum','35.11514202 kg'):
  air?row('Fitted hub spacing X / Z','91.6 / 84.4 mm')+row('Blade span','≈ 76.3 mm')+row('Guard rings','4')+row('Lens housing','Fixed'):
  row('Upper link','293 mm')+row('Lower link','298 mm')+row('Paw center height','32 mm')+row('Hip spacing X / Z','394 / 600 mm')
 return '<small>Model measurements</small><h2>'+m.title+'</h2>'+
   row('Width × height × length',m.dimensions.map(v=>fmt(v,2)).join(' × ')+' mm')+
   row('Visual pieces',fmt(a.geometry,0))+row('Indexed triangles',fmt(a.triangles,0))+
   row('Transform frames',a.frames)+row(air?'Drawn rotors':'Moving axes',a.axes)+extra+
   '<p style="margin-top:10px">Bounds are measured on the render mesh in the audit pose. X points left, Y up and Z forward at zero heading.</p>'+
   block('Construction',m.fit)+block('Physical reference',m.reference)+block('Movement',m.dynamics)+
   '<p class="callout">'+m.note+'</p>'+
   '<h3>Clip verification</h3>'+
   row('GLB sample rate','60 Hz')+row('Duration','4.00 s each')+
   row('Channel samples checked',fmt(a.trackedSamples,0))+
   row('Maximum component error',a.maxGLBComponentDifference)+
   row('Zero-area triangles',a.zeroAreaTriangles)+
   (native?manufacturer():'')+
   '<p style="margin-top:10px">Two exported clips were sampled again from the same solver. The comparison checks translations and normalized quaternions after resolving equivalent signs. It establishes agreement between files.</p>'+
   actions(key('sources','Sources and licenses')+key('frames','Frame hierarchy'))+
   '<h3>Measurement scope</h3><p>These are visual kinematics. Ground contact is a geometric threshold. Forces, impacts, electronics and sensor readings are outside this model. There is no device connection.</p>'
}
function hierarchy(s){
 const {bank,kind}=s
 const lines=bank.frames.map(f=>{
  let k=f.id,depth=0
  while(bank.parents[k]>=0){depth++;k=bank.parents[k]}
  return '  '.repeat(depth)+String(f.id).padStart(2,'0')+'  '+f.name
 })
 open('Local transforms · '+bank.frames.length+' frames','<h2>'+about[kind].title+'</h2><p>Each indented frame inherits the transform immediately above it at the previous level. Frame numbers follow the GLB. Some pivots and mount frames have no geometry.</p>'+
     '<pre>'+lines.join('\n')+'</pre>'+raw('All local transforms and attached metadata',bank.frames))
}
function nativeAxisInfo(j){
 if(!j)return ''
 return '<h3>Manufacturer description</h3>'+
    row('Parent',j.parent)+row('Joint',j.name)+row('Child',j.child)+
    row('Axis in source frame',val(j.axis,0))+row('Origin XYZ, mm',val(j.xyz.map(x=>x*1000),4))+
    row('Roll, pitch, yaw in radians',val(j.rpy,5))+row('Bounds, radians',fmt(j.lower,6)+' to '+fmt(j.upper,6))+
    row('Effort field',j.effort+' N·m')+row('Velocity field',j.velocity+' rad/s')+
    (/knee/.test(j.name)?'<p style="margin-top:9px">The URDF knee field is 139 N·m. Unitree quotes 90 N·m for G1 and 120 N·m for EDU in the product table. Only the URDF field belongs to this description.</p>':'')
}
function axisReport(s,index){
 const {entry,bank,geom,kind,clip,instant}=s,a=bank.axes[index],u=a.unit,frame=bank.frames[a.node]
 const pivot=geom.nodes[a.node].getPosition().toArray().map((x,i)=>1000*(x+(i===1?0:entry.root[i])))
 const candidates=bank.pieces.map((p,i)=>({p,i})).filter(t=>t.p.axes.includes(index))
 const paired=bank.pieces.filter(p=>p.pairedAxes.includes(index))
 const first=principal(bank,index)
 const band=clip.bands[index],der=delta(clip.samples,instant,index)
 open('Axis '+(index+1)+' / '+bank.axes.length+' · '+about[kind].title,
   '<h2>'+a.label+'</h2><p>'+a.note+'</p>'+
   row('Frame',frame.id+' · '+frame.name)+row('Drawing axis in local XYZ',val(a.axis,0))+
   row('Axis in world XYZ',val(direction(pc,geom,a).toArray(),5))+row('World pivot XYZ, mm',val(pivot,3))+
   row('Selected time',fmt(instant/fps,4)+' s')+row(kind==='tello'?'Visual rate':'Angle',fmt(entry.q[index],4)+u)+
   row(kind==='tello'?'Rate derivative':'Angle derivative',fmt(der,3)+(kind==='tello'?'°/s²':'°/s'))+
   row('Observed clip range',fmt(band.min,3)+' to '+fmt(band.max,3)+u)+
   row(about[kind].band,fmt(a.lo,4)+' to '+fmt(a.hi,4)+u)+
   row('Max. one-step change / s',fmt(band.fastestChange,3)+(kind==='tello'?'°/s²':'°/s'))+
   row('Drawn pieces downstream',candidates.length)+(paired.length?row('Linked by the foot solver',paired.length):'')+
   (kind==='tello'?row('Wrapped blade angle',fmt(entry.phase[index],3)+'°')+row('Unitless visual load',fmt(entry.mix[index],5)):'')+
   '<p class="callout">'+scaleNote(kind)+'</p>'+
   (first?actions(key('piece/'+first.i,'Inspect '+first.p.id)+key('axisPieces/'+index,'Show linked pieces')):'')+
   nativeAxisInfo(frame.urdfJoint)+inertial(frame)+
   block('About the derivative','A centered difference spans two 1/60 s steps. Endpoints use one step. The maximum uses adjacent pairs. All values belong to the sampled drawing.')+
   panel(a.source)+raw('Original frame definition',frame))
}
export function pieceRecord(s,index){
 const {entry,bank,geom,kind,clip,instant,hit}=s,p=bank.pieces[index],frame=bank.frames[p.node]
 const v=position(pc,geom,p).toArray()
 const c=geom.nodes[p.node].getWorldTransform()
 const world=Array.from(c.data)
 world[12]+=entry.root[0];world[14]+=entry.root[2]
 return {model:bank.file,modelSha256:bank.sha256,piece:p,frame,axisChain:p.axes.map(i=>bank.axes[i]),linkedSolverAxes:p.pairedAxes.map(i=>bank.axes[i]),
    centroidVelocityMmPerSecond:movement(pc,bank,kind,clip,p,instant),
    timeSeconds:instant/fps,sampleIndex:instant,worldMatrixColumnMajor:world,
    matrixInput:kind==='tello'?'local millimetres':'local metres',
    matrixOutput:'world metres, including root motion',
    worldCentroidMm:compact(v.map((x,i)=>1000*(x+(i===1?0:entry.root[i]))),5),
    measuredPath:Object.fromEntries(globalThis.studyData.format.paths.map((name,i)=>[name,clip.paths[index][i]])),
    click:hit?.index===index?{...hit,note:'Barycentric surface hit at time of selection, independent of subsequent pose.'}:null,
    face:hit?.index===index?triangle(geom.items[index],hit.localTriangle,geom.xyz):null,
    source:p.stl||sources.find(x=>x[0]===p.source)?.[4]||'Original fitted detail',
    credit:'Open Campus 3D contributors, 2026. Preserve source notices. Unitree link data BSD 3-Clause. Original visual contributions offered under CC BY-SA 4.0.'}
}
function detail(s,index){
 const item=pieceRecord(s,index),{piece:p,frame:f,click}=item
 const {bank,kind}=s
 const [travel,peak,rate,hmin,hmax]=s.clip.paths[index]
 let evidence=p.source==='g1-meshes'?'Source mesh '+f.urdfLink.file:p.source==='local'?'Additional optical or panel geometry authored for this rig.':'Original model fit. The linked source identifies the design or assembly family, with no measured component dimensions.'
 const title=nice(p.assembly)
 const comparison=globalThis.studyData.sourceCheck.byPiece[p.id]
 const ranges=row('GLB node / primitive',p.node+' / '+p.primitive)+row('Triangle interval',p.firstTriangle+' … '+(p.firstTriangle+p.triangles-1))+
   row('Vertex interval',p.firstVertex+' … '+(p.firstVertex+p.vertices-1))
 const driving=(p.pairedAxes.length?'<p>The foot solver couples this paw to the following three axes. Its transform sits on a separate branch.</p>':'')+(movingAxes(p).length?actions(movingAxes(p).map(i=>key('axis/'+i,bank.axes[i].label)).join('')):
   '<p>This record inherits the body pose. It has no independent revolute joint.</p>')
 const transformPath=p.ancestry.map(i=>bank.frames[i].name).join(' → ')
 open(p.id+' · '+p.geometryClass,'<h2>'+title+'</h2><p>'+p.comment+'</p>'+
   row('Member on link',p.member+' of '+p.of)+row('Render material',p.material)+(p.color?row('Base color',p.color):'')+row('Attached to',p.link)+
   row('Local extent XYZ, mm',val(p.extentMm,4))+row('Summed area, mm²',fmt(p.areaMm2,4))+
   (p.zeroAreaFaces.length?row('Zero-area faces',p.zeroAreaFaces.length):'')+
   row('Surface centroid XYZ, mm',val(p.centroidMm,4))+row('World centroid XYZ, mm',val(item.worldCentroidMm,3))+
   '<h3>Rigid motion in this clip</h3>'+row('Centroid path',fmt(travel,3)+' mm')+row('Height interval',fmt(hmin,3)+' to '+fmt(hmax,3)+' mm')+
   row('Peak sampled center speed',fmt(peak,2)+' mm/s')+row('Peak orientation rate',fmt(rate,3)+'°/s')+
   '<p style="margin-top:11px">The measurements include the clip’s root translation. The centered studio view removes horizontal travel. Each centroid is area-weighted over the drawn faces. It is independent of the mass distribution.</p>'+
   splitVelocity(s,p)+
   '<h3>Transform chain</h3><p>'+transformPath+'</p>'+driving+
   '<h3>Mesh address</h3>'+ranges+row('Indexed triangles',fmt(p.triangles,0))+row('Vertices',fmt(p.vertices,0))+
   (click?row('Selected triangle',click.primitiveTriangle)+row('Selected local point, mm',val(click.localMm,4))+row('Barycentric coordinates',val(click.barycentric,5)):'')+
   '<p style="margin-top:10px">Indices are zero-based, including both endpoints. Click selection uses the first two-sided triangle intersection. The transparent exposure pass is excluded.</p>'+
   actions(key('pieceExport','Save record')+key('pathExport','Save trajectory'))+
   '<h3>Examine a face</h3><p>Choose a triangle within this piece. The sketch shows its true proportions in its own plane. Coordinates are local XYZ in mm. The orange point marks a surface click.</p>'+
   '<div class="facePicker"><button id="facePrev" aria-label="Previous triangle">'+icon('prev')+'</button><label for="faceIndex">Face</label><input id="faceIndex" aria-label="Triangle number" type="number" step="1" min="0" max="'+(p.triangles-1)+'"><span>of 0 … '+(p.triangles-1)+'</span><button id="faceNext" aria-label="Next triangle">'+icon('next')+'</button></div>'+
   '<div id="face"></div>'+
   (p.zeroAreaFaces.length?'<div class="actionrow"><button data-face="'+p.zeroAreaFaces[0]+'">First degenerate face</button></div>':'')+
   (comparison?.obtuseNormalChange?'<div class="actionrow"><button data-face="'+comparison.obtuseFaceIds[0]+'">First tilted face</button></div>':'')+
   inertial(f)+
   '<h3>Evidence</h3><p>'+evidence+'</p>'+(p.sourceSha256?'<p class="code">STL SHA-256 · '+p.sourceSha256+'</p>':'')+
   (comparison?row('Source triangles',comparison.faces)+row('Max. corner change',fmt(comparison.maxCornerMm*1000,4)+' µm')+
       row('RMS corner change',fmt(comparison.rmsCornerMm*1000,4)+' µm')+
       row('Normals tilted past 90°',comparison.obtuseNormalChange)+
       '<p class="callout">These differences compare the source STL and GLB in one local frame. Physical discrepancies are unknown.</p>':'')+
   (p.stl?'<p>'+external(p.stl,'Open this source mesh')+'</p>':'')+
   row('Drawing source',p.origin.file)+row('Source lines, inner to outer',p.origin.callsInnermostFirst.join(' → '))+
   '<p style="margin-top:11px">The lines refer to the model files in the archive. Repeated shapes in a loop can share the same lines.</p>'+
   panel(p.source)+raw('Geometry, transform and provenance',item))
 facePanel(s,p)
}
function csvAxes(s){
 const {bank,clip,kind}=s
 const headers=['sample','time_s','x_m','y_m','z_m','yaw_rad','forward_m_s','lateral_m_s',...bank.axes.map(a=>a.tag+(kind==='tello'?'_display_deg_s':'_deg'))]
 if(kind==='g1')headers.push('left_support','right_support','left_error_mm','right_error_mm')
 if(kind==='spot')headers.push('fl_support','fr_support','hl_support','hr_support')
 if(kind==='tello')headers.push('pitch_deg','roll_deg','yaw_offset_deg','visual_power',...bank.axes.map(a=>a.tag+'_phase_deg'),...bank.axes.map(a=>a.tag+'_load'))
 return sheet([headers,...clip.samples.map((r,i)=>[i,round(i/fps,8),...r.root,r.yaw,r.speed,r.lateral,...r.q,
   ...(r.feet?[...r.feet.map(f=>+f.contact),...r.feet.map(f=>f.errorMm)]:r.legs?r.legs.map(f=>+f.contact):[r.pitch,r.roll,r.yawOffset,r.power,...r.phase,...r.mix])])])
}
function csvPath(s,j){
 const p=s.bank.pieces[j]
 const path=trajectory(pc,s.bank,s.kind,s.clip,p)
 return sheet([['piece','sample','time_s','world_x_mm','world_y_mm','world_z_mm','step_speed_mm_s'],
 ...path.map((v,i)=>[p.id,i,round(i/fps,8),...compact(v,5),i?round(fps*Math.hypot(...v.map((x,j)=>x-path[i-1][j])),4):''])])
}
function download(file,raw){
 const json=file.endsWith('.json')
 const b=new Blob([json?JSON.stringify(raw,null,2)+'\n':raw],{type:json?'application/json':'text/csv;charset=utf-8'})
 const url=URL.createObjectURL(b),a=document.createElement('a')
 a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)
}
function exportMenu(s,mode){
 const {kind,bank,piece}=s
 const opt=(key,title,note)=>'<button data-do="'+key+'"><span>'+title+'<em>'+note+'</em></span>'+icon('down')+'</button>'
 const item=piece>=0?opt('pieceExport','Selected piece · JSON','Frame, dimensions, triangle span and pose for '+bank.pieces[piece].id)+opt('pathExport','Surface trajectory · CSV','World centroid and one-step speed at all 241 samples'):''
 const pair=s.spanData?opt('spanExport','Two-point trace · CSV','Both world positions and their 3D separation at all 241 samples')+opt('anchorExport','Two-point selection · JSON','Local anchors, weights and triangle references'):''
 open('Export · '+about[kind].title,'<h2>Save measurements</h2><p>All files are assembled locally from the displayed model and selected motion.</p><div class="files">'+pair+item+
    opt('signalExport','Axis traces · CSV',mode+' · '+bank.axes.length+' channels, root motion and state at 60 Hz')+
    opt('mechanicsExport','Movement study · CSV',mode+' · world bounds, pivots and '+(kind==='tello'?'rotor details':'foot samples'))+
    opt('modelExport','Model inventory · JSON',bank.pieces.length+' geometry records with the complete frame hierarchy and source metadata')+
    '</div><p style="margin-top:15px">Use the paired GLB in the full archive to resolve each index interval. A component can include multiple visual features. The exported values describe drawing geometry and sampled motion.</p>')
}
function shortcuts(){
 open('Keyboard and pointer','<h2>Inspect the model</h2><dl>'+
   [['Drag','Orbit around the model'],['Click','Find the closest indexed surface'],['Wheel or pinch','Zoom'],['Space','Play or pause'],['← / →','Step through exact samples'],['F','Fit full model'],['C','Follow selection'],['I','Isolate a selected piece'],['M','Show bounds or axis'],['D','Measure between two points'],['T','Show the motion trail'],['L','Toggle callout'],['1 / 2 / 3','Select robot'],['Escape','Close panel or return to full view']].map(([a,b])=>'<dt><kbd>'+a+'</kbd></dt><dd>'+b+'</dd>').join('')+
   '</dl><p>Use the motion graph or scrubber to seek. In the piece inventory, enter a link, name, material, group or piece ID. Hidden surfaces remain available through the list.</p><p>The trail follows the selected pivot, surface click or piece centroid. Anchors are projected over the model, including hidden portions of the path. Horizontal travel is removed in this view. Quarter seconds use small dots and whole seconds use larger dots. Exported CSV positions include the original travel.</p>')
}
export function dialogAction(s,action,mode){
 const {kind,bank,piece,axis}=s,p=bank.pieces[piece]
 switch(action){
  case 'sources':credits(kind);break
  case 'mechanics':open('Kinematics · '+about[kind].title,mechanics(s,mode));break
  case 'mechanicsExport':download(stem[kind]+'-'+mode+'-frame-study.csv',sheet(mechanicsCSV(s)));break
  case 'measureReport':trace(s,mode);break
  case 'spanExport':download(stem[kind]+'-'+mode+'-distance.csv',csvSpan(s));break
  case 'anchorExport':download(stem[kind]+'-'+mode+'-anchors.json',{file:bank.file,sha256:bank.sha256,clip:mode,method:'Two model-space surface anchors. The first hit along each double-sided camera ray is used.',anchors:s.pins,faces:s.pins.map(q=>triangle(s.geom.items[q.index],q.localTriangle,s.geom.xyz))});break
  case 'details':detail(s,piece);break
  case 'frames':hierarchy(s);break
  case 'axisDetails':axisReport(s,axis);break
  case 'keys':shortcuts();break
  case 'export':exportMenu(s,mode);break
  case 'signalExport':download(stem[kind]+'-'+mode+'-signals.csv',csvAxes(s));break
  case 'modelExport':download(stem[kind]+'-inventory.json',{about:about[kind],legend:globalThis.studyData.legend,references:sources.filter(a=>a[1]===kind),...bank});break
  case 'pieceExport':download(p.id+'-'+mode+'-'+s.instant+'.json',{clip:mode,...pieceRecord(s,piece)});break
  case 'pathExport':download(p.id+'-'+mode+'-centroid.csv',csvPath(s,piece));break
 }
}

function trace(s,mode){
 const {spanData,pins,instant,bank}=s
 if(!spanData)return
 const {first,second,lengths,min,max}=spanData
 const width=590,height=117
 const xs=i=>8+(width-16)*i/(lengths.length-1)
 const ys=x=>height/2-(height-19)*(x-(max+min)/2)/Math.max(.0001,max-min)
 const points=lengths.map((d,i)=>xs(i).toFixed(3)+','+ys(d).toFixed(3)).join(' ')
 const x=xs(instant),y=ys(lengths[instant])
 const graph='<svg class="diagram" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Distance by sample">'+
  [0,60,120,180,240].map(f=>'<path d="M'+xs(f)+' 3v111" stroke="#cad9d1"/>').join('')+
  '<polyline fill="none" stroke="#006657" stroke-width="2" stroke-linejoin="round" points="'+points+'"/>'+
  '<path d="M'+x+' 3v111" stroke="#c84514"/><circle cx="'+x+'" cy="'+y+'" r="5" fill="#cc541b" stroke="white"/></svg>'
 const records=pins.map((a,j)=>{
   const p=bank.pieces[a.index],point=[first,second][j][instant]
   return '<h3>Point '+'AB'[j]+' · '+nice(p.assembly)+'</h3>'+
    row('Piece ID',p.id)+row('Link',p.link)+row('Local XYZ, mm',val(a.localMm,5))+
    row('World XYZ, mm',val(point,5))+row('Triangle in primitive',a.primitiveTriangle)+
    row('Barycentric weights',val(a.barycentric,7))+
    row('Picked at',a.motion+' · sample '+a.sampleIndex)
 }).join('')
 open('Two-point model distance · '+mode,'<h2>'+fmt(lengths[instant],3)+' mm</h2>'+
   '<p>The line joins two stored locations on the drawn surfaces. The short distance through space can cross other surfaces. Both markers stay visible through the model.</p>'+
   graph+'<div class="caption"><small>0 seconds</small><small>4 seconds</small></div>'+
   row('Selected sample',instant+' / 240')+row('Smallest sampled distance',fmt(min,4)+' mm')+
   row('Largest sampled distance',fmt(max,4)+' mm')+row('Change in range',fmt(max-min,4)+' mm')+
   actions(key('spanExport','Save trace · CSV')+key('anchorExport','Save anchors · JSON'))+
   records+
   '<p class="callout">The same two local coordinates follow the moving links. Their distance can differ between poses, even after you switch clips. Float rounding can cause small variations on a rigid link. Precision here describes the calculation only.</p>')
}
function csvSpan(s){
 const {first,second,lengths}=s.spanData
 return sheet([['sample','time_s','piece_a','piece_b','ax_mm','ay_mm','az_mm','bx_mm','by_mm','bz_mm','separation_mm'],
  ...lengths.map((x,i)=>[i,round(i/fps,8),...s.pins.map(a=>a.piece),...compact(first[i],6),...compact(second[i],6),round(x,6)])])
}
function splitVelocity(s,p){
 const result=movement(pc,s.bank,s.kind,s.clip,p,s.instant)
 const v=result.terms.filter(r=>Math.hypot(...r.velocity)>1.e-6)
 return '<h3>What moves this point?</h3><p>World velocity of the surface centroid, estimated from samples '+result.lo+' and '+result.hi+'. Vectors below use XYZ in mm/s.</p>'+
   row('Total velocity',val(result.velocity,3))+
   (v.length?v.map(a=>row(nice(a.label),val(a.velocity,3))).join(''):'<p>This point stays fixed across these samples.</p>')+
   '<details><summary>How link contributions add up</summary><p>Start with every local transform at the earlier sample and replace one transform at a time with its later value. Each replacement moves the centroid. Average the two orders, from root to tip and from tip to root, and divide by the time interval. These vectors sum to the measured velocity before rounding. Different replacement orders can allocate motion differently. A stationary local frame can still inherit motion. The split does not indicate force or power.</p></details>'
}
function facePanel(s,p){
 const el=$('face'),num=$('faceIndex')
 const apply=value=>{
   const j=clamp(Math.trunc(value)||0,0,p.triangles-1)
   num.value=j
   $('facePrev').disabled=j===0
   $('faceNext').disabled=j===p.triangles-1
   const t=triangle(s.geom.items[s.piece],j,s.geom.xyz)
   const pts=t.vertexMm
   const [a,b,c]=t.edgeLengthsMm
   let drawing=''
   if(t.localNormal){
    // Rotate the face into its own plane and put the longest edge along X.
    const d=t.edgeLengthsMm,j=d.indexOf(Math.max(...d)),u=d[j],v=d[(j+1)%3],w=d[(j+2)%3]
    const x=(w*w+u*u-v*v)/(2*u),y=t.areaMm2*2/u
    const scale=Math.min(360/u,99/y)
    const tri=[[205-u*scale/2,79+y*scale/2],[205+u*scale/2,79+y*scale/2],[205+(x-u*.5)*scale,79-y*scale/2]]
    const selected=s.hit?.localTriangle===t.localTriangle?s.hit:null
    const hitCoord=c=>tri.reduce((z,q,i)=>z+q[c]*selected.barycentric[(j+i)%3],0)
    drawing='<svg class="diagram" viewBox="0 0 410 160" role="img" aria-label="True shape of the indexed face">'+
     '<polygon points="'+tri.map(z=>z.join(',')).join(' ')+'" fill="#9ed0c3" stroke="#006457" stroke-width="1.25"/>'+
     tri.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="#146856"/><text x="'+x+'" y="'+(y+(i===2?-8:16))+'" font-size="11" fill="#203632" text-anchor="middle">'+'ABC'[(j+i)%3]+'</text>').join('')+
     (selected?'<circle cx="'+hitCoord(0)+'" cy="'+hitCoord(1)+'" r="4" fill="#d6561b" stroke="white"/>':'')+'</svg>'
   }
   const flipped=globalThis.studyData.sourceCheck.byPiece[p.id]?.obtuseFaceIds.includes(j)
   el.innerHTML=drawing+(flipped?'<p class="callout">This face is narrow enough that quantizing the coordinates changed its geometric normal by over 90° relative to the source.</p>':'')+row('Triangle in primitive',t.primitiveTriangle)+row('Area, mm²',fmt(t.areaMm2,6))+
    row('Edges AB · BC · CA, mm',val([a,b,c],5))+
    row('Normal by winding',t.localNormal?val(t.localNormal,5):'Degenerate')+
    pts.map((x,i)=>row('ABC'[i]+' · vertex '+t.primitiveVertexIds[i],val(x,5))).join('')+
    (t.localNormal?'':'<p class="callout">This face has effectively zero area. Its plane is undefined.</p>')
 }
 $('facePrev').onclick=()=>apply(+num.value-1)
 $('faceNext').onclick=()=>apply(+num.value+1)
 num.onchange=()=>apply(num.value)
 num.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply(num.value)}}
 for(const b of $('article').querySelectorAll('[data-face]'))b.onclick=()=>{apply(+b.dataset.face);$('face').scrollIntoView({block:'center'})}
 apply(s.hit?.localTriangle||0)
}


function manufacturer(){
 const a=globalThis.studyData.sourceCheck.totals
 return '<h3>Against the original digital surfaces</h3>'+
   row('Vendor triangles',fmt(a.faces,0))+
   row('Corners compared',fmt(a.cornerCount,0))+
   row('Worst corner deviation',fmt(a.maxCornerMm*1000,4)+' µm')+
   row('RMS corner deviation',fmt(a.rmsCornerMm*1000,4)+' µm')+
   row('Collapsed during quantization',a.glbDegenerate)+
   row('Normals tilted beyond 90°',a.obtuseNormalChange)+
   '<p class="callout">The 36 STL surfaces agree to within 3.1 µm at matched points on corresponding faces, after converting coordinate axes. That bound compares digital files alone. It gives no physical tolerance. Quantization can still collapse thin faces. Two more degenerate faces belong to the fitted sensor window.</p>'
}
