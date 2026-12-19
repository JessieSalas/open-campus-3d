// Sample-local observables in the studio. Motion is a prerecorded visual trace.
const small=(x,n=3)=>x.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n})
const fmt=(a,n)=>a.map(x=>small(x,n)).join('  ·  ')
const row=(label,value)=>'<div class="metricline"><span>'+label+'</span><b>'+value+'</b></div>'
const button=(id,label)=>'<button data-do="'+id+'">'+label+'</button>'
const jumps=(list)=>'<div class="actionrow">'+list.map(([t,label])=>button('seek/'+t,label)).join('')+'</div>'
const group=k=>k==='g1'?['Left','Right']:k==='spot'?['Front left','Front right','Rear left','Rear right']:['Rear right','Front right','Rear left','Front left']
function strips(s,air){
 const names=group(s.kind)
 const {samples}=s.clip
 const block=()=>'<path d="M0 0H240" stroke="#d4ded9" stroke-width="2"/>'
 const bars=names.map((name,i)=>{
   const values=samples.map(r=>air?r.q[i]:(r.feet||r.legs)[i].contact)
   let path=block()
   if(air)path+='<polyline points="'+values.map((v,j)=>j+','+(-v/1800*9).toFixed(3)).join(' ')+'" stroke="#086456" fill="none"/>'
   else{
    let start=-1
    for(let j=0;j<=values.length;j++){
      if(values[j]&&start===-1)start=j
      if(!values[j]&&start>=0){
        path+='<path d="M'+(start-.5)+' 0H'+(j-.5)+'" stroke="#086456" stroke-width="9"/>'
        start=-1
      }
    }
   }
   path+='<path d="M'+s.instant+' -12v24" stroke="#c35418" stroke-width="1.2"/>'
   const text=air?small(values[s.instant],0)+'°/s':(values[s.instant]?'Low':'Lifted')
   return '<div class="statusRow"><b>'+name+'</b><svg viewBox="-.5 -12 241 24" role="img" aria-label="'+name+' · '+text+'">'+path+'</svg><span>'+text+'</span></div>'
 })
 return '<div class="statusRows">'+bars.join('')+'</div>'
}
function ankle(s){
 const {kind,entry}=s
 const shape=s.clip.shape,names=group(kind),g1=kind==='g1'
 const feet=entry.feet||entry.legs
 let report='<h3>Feet near the floor</h3><p>The strips run from 0 to 4 seconds. Green follows the solver’s 0.5 mm height threshold. Orange marks the current sample. These flags describe a pose. They cannot establish load, grip or balance.</p>'+strips(s,false)
 const compare=names.map((name,i)=>{
  const v=shape.peakByLink[i],current=entry.shape
  return '<details><summary>'+name+(g1?' ankle':' paw')+'  ·  lowest vertex '+small(current.bottoms[i],4)+' mm</summary>'+
    row('Pivot XYZ, mm',fmt(current.pivots[i],3))+row('Nominal lift, mm',small(current.nominal[i],4))+
    row('Lowest drawn vertex Y, mm',small(current.bottoms[i],4))+
    row(g1?'Ankle solver residual':'Shank endpoint discrepancy',small(g1?feet[i].errorMm:current.closure[i],6)+' mm')+
    (v?row('Largest flagged horizontal step',small(v.mm,4)+' mm')+jumps([[v.sample,'Review sample '+v.sample]]):'')+'</details>'
 }).join('')
 report+=compare+'<h3>Adjacent flagged samples</h3><p>For each foot, take consecutive samples with the low flag set at both endpoints. Measure the ankle or paw pivot’s horizontal displacement in the moving clip, including root translation.</p>'+
   row('Foot samples',shape.linkSampleCount)+row('Flagged pairs',shape.stationary)+
   row('Largest step in XZ',small(shape.peakStepXZmm,4)+' mm')+
   row('Pairs above 0.5 mm horizontal',shape.stepOverHalfMm.length)+
   row('Frames with no low foot',shape.empty.length)+
   row('Flag vs. drawn vertex disagreements',shape.disagree)+
   row('Lowest Y minus nominal lift, mm',fmt(shape.lowMinusNominalMm,5))+
   '<p style="margin-top:11px">The vertical and horizontal 0.5 mm thresholds serve different purposes. A low flag says nothing about the step’s horizontal length.</p>'
 if(g1&&shape.peakStepXZmm>8)report+='<p class="callout">The left ankle reaches the drawing’s −235 mm local travel limit as walking starts. It moves '+small(shape.peakStepXZmm,3)+' mm horizontally while nominal lift is zero. Review both endpoints.</p>'
 if(shape.empty.length)report+='<p class="callout">During settling the lowest paw reaches '+small(s.clip.samples[shape.empty[0]].shape.low[1],3)+' mm, just over the flag threshold. All four indicators switch off for this sample.</p>'
 const t=shape.peakSample
 if(t)report+=jumps([[t-1,'Before · '+(t-1)],[t,names[shape.peakIndex]+' peak · '+t],...shape.empty.map(j=>[j,'No flag · '+j])])
 if(g1)report+='<h3>Mass center from the description</h3>'+
   row('Current world XYZ, mm',fmt(entry.shape.urdfCenter,3))+
   row('Y interval, mm',fmt(shape.descriptionMassCenterYmm,2))+
   '<p style="margin-top:10px">Transform each of the 36 link centers with a mass entry into the world frame, multiply by that mass, sum and divide by 35.11514202 kg. Four frames have no mass entry. Cosmetic additions have no assigned mass. This diagnostic does not measure a physical robot.</p>'
 return report
}
function rotor(s){
 const {entry:e,clip}=s
 return '<h3>Rotor animation</h3><p>Each line shows signed display rate during the four seconds, relative to a ±1,800°/s scale. The orange mark selects the current sample. The speed is deliberately compressed for readability.</p>'+strips(s,true)+
   group('tello').map((name,i)=>'<details><summary>Rotor '+(i+1)+' · '+name+'</summary>'+
     row('World hub XYZ, mm',fmt(e.shape.pivots[i],4))+
     row('Lowest rotating vertex, mm',small(e.shape.bottoms[i],4))+
     row('Local phase',small(e.phase[i],2)+'°')+
     row('Signed display rate',small(e.q[i],2)+'°/s')+
     row('Visual mixer value',small(e.mix[i],6))+'</details>').join('')+
   '<h3>Airframe</h3>'+row('Pitch · roll · local yaw, °',fmt([e.pitch,e.roll,e.yawOffset],3))+
   row('Root height, mm',small(e.root[1]*1000,3))+row('Lowest rendered vertex, mm',small(e.shape.low[1],3))+
   row('Peak drawn rate in clip',small(clip.shape.worstRate,2)+'°/s')+
   row('Animation intensity',small(e.power,4))+row('Blades · exposure opacity',fmt(e.alpha.slice(0,2),4))+
   '<p class="callout">The flight deck banks about a fitted pivot. The guards inherit that pose. The four hub frames add their own phase rotations. The height is a prescribed input. The mixer supplies a visual cue, independent of physical thrust, battery and endurance.</p>'
}
export function mechanics(s,mode){
 const {kind,entry,instant}=s,air=kind==='tello',a=entry.shape
 const span=a.high.map((x,i)=>x-a.low[i])
 return '<h2>'+(air?'Airframe &amp; rotors':'Foot placement')+'</h2><p>'+mode+' · sample '+instant+' of 0 … 240 · '+small(instant/60,4)+' seconds</p>'+
   (air?rotor(s):ankle(s))+
   '<h3>Model bounds in this pose</h3>'+
   row('Lower XYZ, mm',fmt(a.low,3))+row('Upper XYZ, mm',fmt(a.high,3))+row('Extent XYZ, mm',fmt(span,3))+
   row('Root position XYZ, mm',fmt(entry.root.map(x=>x*1000),3))+row('Root heading',small(entry.yaw*180/Math.PI,2)+'°')+
   '<p style="margin-top:10px">These world-axis bounds include each transformed vertex of the modeled pieces at this sample. The rotor exposure effect is omitted. The studio camera cancels horizontal root travel for display.</p>'+
   '<div class="actionrow">'+button('mechanicsExport','Save 241 samples · CSV')+'</div>'
}
export function mechanicsCSV(s){
 const air=s.kind==='tello',g1=s.kind==='g1'
 const header=['sample','time_s','lower_x_mm','lower_y_mm','lower_z_mm','upper_x_mm','upper_y_mm','upper_z_mm']
 if(g1)header.push('mass_center_x_mm','mass_center_y_mm','mass_center_z_mm')
 const suffixes=air?['phase_deg','drawn_deg_s','mix']:['solver_low','nominal_lift_mm','endpoint_error_mm']
 for(const n of group(s.kind))for(const key of ['pivot_x_mm','pivot_y_mm','pivot_z_mm','lowest_y_mm',...suffixes])header.push(n.toLowerCase().replaceAll(' ','_')+'_'+key)
 const samples=s.clip.samples.map((q,j)=>{
  const a=q.shape
  const values=[j,+(j/60).toFixed(8),...a.low,...a.high,...(g1?a.urdfCenter:[])]
  for(let i=0;i<a.pivots.length;i++){
    values.push(...a.pivots[i],a.bottoms[i])
    if(air)values.push(q.phase[i],q.q[i],q.mix[i])
    else values.push(Number((q.feet||q.legs)[i].contact),a.nominal[i],g1?q.feet[i].errorMm:a.closure[i])
  }
  return values
 })
 return [header,...samples]
}
