// Link-aware measurements on the exported, indexed geometry. No internals inferred.
export const deg=180/Math.PI
export const models=['g1','spot','tello']
export const stem={g1:'Unitree-G1',spot:'Spot',tello:'Tello-EDU'}
export const nframes=241,fps=60
export const about={
 g1:{number:'01',title:'Unitree G1',type:'Humanoid',profile:'29-axis description · rigid hands',dimensions:[470.18,1314.57,239.37],
  reference:'Unitree quotes 1,320 mm tall, 450 mm wide and 200 mm thick when standing. The base product has 23 axes. The source here is a 29-axis description within the broader EDU range.',
  fit:'The manufacturer supplied the link geometry and frame definitions. Finishes, optical accents, rear service details and joint trajectories are original additions.',
  dynamics:'Six axes in each leg, three in the waist and seven per arm. The legs use iterative inverse kinematics for a prescribed foot path. Shoulder motion and trunk sway follow gait phase. The hands are rigid.',
  note:'The 35.115 kg sum belongs to this model description. Effort and inertia fields are metadata. They do not establish attainable torque or balance.',
  home:3,key:'g1-description',labels:['Walk','Turn','Stand'],band:'URDF interval'},
 spot:{number:'02',title:'Spot',type:'Quadruped',profile:'Four legs · independent exterior',dimensions:[501.90,612.88,1115.72],
  reference:'Boston Dynamics gives 500 mm width, 610 mm default walking height and 1,100 mm length. The production reference weighs 33.8 kg with battery. The SDK also documents an older Spot Gamma with different values.',
  fit:'The shell, bearings, camera clusters and legs are independent geometric fits. The body envelope is close to the production walking reference. Small dimensions are uncalibrated.',
  dynamics:'Each leg has hip roll, hip pitch and knee flexion. The solver rotates the target into the chassis frame, solves a two-segment linkage and positions a separate upright paw. Opposite diagonal pairs alternate.',
  note:'The joint bands adapt SDK reference angles to the drawing convention. The signs, frame origins and offsets have no hardware calibration.',
  home:2,key:'spot-geometry',labels:['Trot','Turn','Stand'],band:'Reference band'},
 tello:{number:'03',title:'Tello EDU',type:'Quadcopter',profile:'Four rotors · guarded airframe',dimensions:[175.39,42.23,168.19],
  reference:'Ryze lists a 98 × 92.5 × 41 mm body, 76.2 mm propellers and 87 g including propellers and battery. The larger modeled span includes fitted guards.',
  fit:'The hull, guards, lens, shafts and surface finishes are independent exterior drawings. The modeled blade span is about 76.3 mm. Hub locations are fitted.',
  dynamics:'Opposite rotors share a spin direction. A visual mixer varies each rate with the climb and attitude cues. Blade exposure fades with the drawn spin. The altitude and translation are prescribed.',
  note:'The displayed rotor rates are deliberately slow. They cannot be converted to a physical RPM, thrust or battery estimate.',
  home:3,key:'tello-body',labels:['Rise','Bank','Rest'],band:'Display scale'}
}
export const sources=[
 ['g1-description','g1','Pinned model and limits','Unitree / g1_29dof.urdf','https://github.com/unitreerobotics/unitree_ros/blob/42af0795621533717003885bdcbe1c88266a1ce4/robots/g1_description/g1_29dof.urdf','Robot description, native axes and inertia fields. The release records the hash of the description and each source STL.'],
 ['g1-meshes','g1','Original surfaces','Unitree / STL meshes at 42af079','https://github.com/unitreerobotics/unitree_ros/tree/42af0795621533717003885bdcbe1c88266a1ce4/robots/g1_description/meshes','Original surfaces, re-encoded and quantized for display. Every source triangle retains a corresponding face. BSD 3-Clause terms accompany the files.'],
 ['g1-product','g1','Product reference','Unitree / G1 parameters','https://www.unitree.com/g1/','Standing envelope and configurations. The product family spans multiple axis counts.'],
 ['spot-geometry','spot','Production envelope','Boston Dynamics / Spot specifications','https://support.bostondynamics.com/s/article/spot-specifications','Walking-height reference, physical dimensions, mass with battery and imaging coverage.'],
 ['spot-sdk','spot','Joint conventions','Boston Dynamics / About Spot','https://dev.bostondynamics.com/docs/concepts/about_spot.html','Hip and knee reference intervals. This SDK page includes a separate Spot Gamma profile.'],
 ['spot-outside','spot','Exterior landmarks','Boston Dynamics / Exterior reference','https://support.bostondynamics.com/s/article/clean-and-maintain-spot','Payload rails, ports and exterior treads. No service, control or repair procedure is simulated.'],
 ['tello-body','tello','Aircraft reference','Ryze / Tello EDU specifications','https://www.ryzerobotics.com/tello-edu/specs','Body size, 3-inch propellers, battery, mass and camera. Guard coverage and spin rates here are fitted.'],
 ['tello-layout','tello','Airframe family','Ryze / Tello manual v1.2','https://dl-cdn.ryzerobotics.com/downloads/Tello/20180404/Tello_User_Manual_V1.2_EN.pdf','Family layout and propeller pairing. The document covers the base Tello, so EDU-specific details require separate measurement.']
]
export const nice=name=>name.replace(/^(G1 \/ )/,'').replace(/_(joint|link)$/,'').replaceAll('_',' ').replace(/^./,s=>s.toUpperCase())
export const round=(v,k=6)=>+v.toFixed(k)
export const compact=(a,k)=>a.map(x=>round(x,k))
export const digest=f=>f.map(x=>x?.id)
export const unitOf=(id)=>id==='tello'?'°/s':'°'
export function parents(frames){
 const by=frames.map(()=>-1)
 frames.forEach(f=>{for(const i of f.children||[])by[i]=f.id})
 return by
}
export function chain(parent,k){
 const a=[]
 while(k>=0){a.unshift(k);k=parent[k]}
 return a
}
export function axisTable(k,frames){
 const list=[]
 const add=(label,group,node,lo,hi,axis,note,source,tag)=>{
  const frame=frames.find(f=>f.name===node)
  if(!frame||!(lo<hi))throw Error('Invalid axis '+label)
  list.push({id:list.length,label,group,node:frame.id,lo,hi,axis,note,source,tag,unit:unitOf(k)})
 }
 if(k==='g1'){
  for(const f of frames)if(f.urdfJoint?.axis){
   const j=f.urdfJoint,n=j.name,which=n.startsWith('left_')?'Left ':n.startsWith('right_')?'Right ':''
   const group=which?which+(/hip|ankle|knee/.test(n)?'leg':'arm'):'Trunk'
   const comment=/ankle/.test(n)?'The ankle counters the rest of the leg to orient the sole.':
       /knee/.test(n)?'The calf bends below this pivot to meet the ankle path.':
       /hip/.test(n)?'One of three serial hip rotations feeding the knee and ankle.':
       /waist/.test(n)?'The torso follows three serial waist rotations above the pelvis.':
       /wrist/.test(n)?'The wrist rotates a fixed rubber hand. There are no finger joints in this variant.':
       /elbow/.test(n)?'The forearm bends relative to the upper arm during the prescribed swing.':
       'One of three shoulder rotations. The arm follows a prescribed swing.'
   add(nice(n),group,j.child,j.lower*deg,j.upper*deg,[j.axis[1],j.axis[2],j.axis[0]],comment,'g1-description',n)
  }
 }else if(k==='spot'){
  for(const [i,leg] of ['Front left','Front right','Rear left','Rear right'].entries()){
   const a=['fl','fr','hl','hr'][i]
   add(leg+' hip roll',leg,leg+' abduction',-45,45,[0,0,1],'Hip abduction rotates the pitch chain about local forward. The two hip pivots coincide in this fitted rig.','spot-sdk',a+'.hx')
   add(leg+' hip pitch',leg,leg+' upper',-41,141,[1,0,0],'The 293 mm upper segment swings around local X. Its endpoint carries the knee pivot.','spot-sdk',a+'.hy')
   add(leg+' knee',leg,leg+' lower',-160,-14,[1,0,0],'The 298 mm shank rotates about local X. Negative angles denote flexion. The separate 32 mm paw offset stays upright.','spot-sdk',a+'.kn')
  }
 }else{
  for(const [i,label] of ['Rear right','Front right','Rear left','Front left'].entries()){
   const spin=i===0||i===3?'clockwise':'counterclockwise'
   add(label,'View from above','Rotor '+(i+1),-1800,1800,[0,1,0],'Blade and hub turn '+spin+' about local Y as viewed from above. The guard remains on the deck. Speed is compressed for display.','tello-layout','rotor.'+(i+1))
  }
 }
 return list
}
const groupNotes={
 'lower hull and battery skid':'The lower chassis and its skid move rigidly with the body. Battery removal and latch travel are outside the model.',
 'saddle':'The upper shell follows the moving chassis. The shell does not deform.',
 'payload deck and connectors':'The top plate and connector shapes follow the body. No payload or electrical behavior is attached.',
 'payload rails':'The longitudinal mounting strips, holes and recesses are fixed to the chassis.',
 'service covers':'Fitted cosmetic covers stay closed throughout each clip.',
 'side sensor cluster':'A fixed housing represents a side-facing optical cluster. It supplies no measurements.',
 'side optics and grille':'The painted pupil, recess and ventilation shapes travel with the hull.',
 'hip bearing and dust seal':'The frame-side bearing stays with the chassis while the leg rotates below it.',
 'side optical insert':'A recessed optical insert is fixed on the body. Its finish is illustrative.',
 'nose optics and end indicators':'Front-facing apertures and status details share the chassis transform. There is no optical simulation.',
 'lifting straps':'The strap shape stays rigid. Its flexibility and loading are unmodeled.',
 'nose grille':'The front grille is a fixed cosmetic inset.',
 'top mounts and webbing':'The mounting detail and straps remain fixed to the chassis.',
 'rear optics and ports':'Rear-facing optics and ports occupy the back of the moving hull.',
 'power display':'The drawn display follows the chassis. Its illumination does not encode measured charge.',
 'abduction cover and hip motor':'An exterior bell and seal rotate with the upper link. The name describes the housing area, with no internal drive geometry.',
 'thigh shell':'The upper shell moves through hip roll and pitch. The knee pivot is 293 mm below the hip in the modeled neutral frame.',
 'rotating hub and fasteners':'The hub detail follows the thigh as one rigid group. Fasteners have no independent spin.',
 'seam and inspection cover':'A fixed thigh seam and cover rotate with the upper leg.',
 'knee box, cap and fasteners':'The cap is attached to the upper segment. Its paired lower bearing follows the shank.',
 'shank':'The lower link follows the knee. The fitted distance from knee pivot to paw center is 298 mm.',
 'knee bearing':'This lower bearing turns with the shank around the knee pivot.',
 'distal cuff':'The tapered cover follows the end of the shank. The paw uses a separate upright frame.',
 'paw and tread':'The solver positions this paw at the shank endpoint. It keeps an upright orientation relative to the root and has no simulated rubber compression.',
 'frame, snap cover and gasket':'The central frame and top cover are attached to the flight deck. The gasket has no simulated compression.',
 'nose and forward optics':'The forward aperture follows the banked flight deck. There is no camera or stabilization simulation.',
 'vent grille and downward sensors':'These apertures rotate with the deck. The model produces no ranging, optical flow or barometer readings.',
 'battery tray and latch':'The aft tray and rails are fixed visual elements. No battery insertion, latch movement or discharge is simulated.',
 'charging socket and key':'The port and key are fixed to the airframe. They carry no electrical behavior.',
 'arm web and wiring':'The fork and cable detail follow the flight deck without flexing.',
 'feet and motor bases':'These supports move with the deck and remain fixed relative to the guard. No impacts are solved.',
 'motor housing and shaft':'The cylindrical exterior surrounds the rotor pivot. The housing stays with the deck.',
 'propeller guard and mount':'The ring and radial support stay fixed around the moving blade pair.',
 'rotor hub and markings':'The center cap and engraved markings turn with the corresponding blade pair.',
 'rear status indicator':'A periodic brightness cue changes while the lens follows the deck. It is independent of hardware status.',
 'twisted blades':'The two modeled airfoils rotate together. The workbench adds a transparent shutter cue in motion. It omits that artistic layer from the GLB and component inventory.'
}
export function describe(kind,p,frame){
 if(kind!=='g1')return groupNotes[p.assembly]||''
 const n=p.link
 if(!frame.urdfLink)return /cassette|charge/.test(p.assembly)?'An added service-panel detail follows the torso. Its shape and finish are fitted.':'This optical accent moves with the host frame. Lens appearance is illustrative.'
 if(n.includes('rubber_hand'))return 'The closed rubber hand is fixed to the wrist. This variant has no independent finger motion.'
 if(n==='head_link')return 'A fixed head shell follows the torso. Added optical details have separate piece records.'
 if(n.includes('pelvis'))return 'The pelvis follows the gait trajectory and anchors both legs and the waist chain.'
 if(n.includes('ankle_roll'))return 'This last foot link carries the sole. Its orientation is part of the leg inverse-kinematics objective.'
 if(frame.urdfJoint?.axis){
  if(n.includes('hip_pitch'))return 'Hip pitch moves the complete leg chain forward and back around the native lateral axis. The next two hip joints carry the thigh beneath it.'
  if(n.includes('hip_roll'))return 'The second hip joint rolls the leg away from or toward the pelvis. The axis rotates with the pitch joint.'
  if(n.includes('hip_yaw'))return 'The thigh turns about this local axis before applying knee flexion. Heading and reach are coupled by the foot target.'
  if(n.includes('knee'))return 'The lower leg swings around the knee pivot. The leg solver estimates knee bend with the three hip and two ankle angles to preserve foot position and orientation.'
  if(n.includes('ankle_pitch'))return 'The first ankle pivot changes toe pitch. The roll joint beneath it carries the sole.'
  if(n.includes('wrist_roll'))return 'The first wrist pivot rolls the wrist frame after the elbow joint. The pitch and yaw pivots inherit this rotation.'
  if(n.includes('wrist_pitch'))return 'This wrist link bends relative to the forearm. Its yaw child carries the fixed hand.'
  if(n.includes('wrist_yaw'))return 'Yaw positions the last wrist link before the rigid hand. There is no independent grasp motion.'
  if(n.includes('elbow'))return 'The elbow bends the forearm and wrist relative to the upper arm. Its prescribed phase is coupled to shoulder swing.'
  if(n.includes('shoulder'))return 'This is one stage of the three-axis shoulder. All three rotations feed the elbow and wrist. Shoulder angles follow the selected movement.'
  if(n.includes('waist_yaw'))return 'The first waist joint turns the upper body with respect to the pelvis and carries two more waist pivots.'
  if(n.includes('waist_roll'))return 'The waist roll pivot tips the torso and its fixed head and sensor mounts. The pitch link above it carries both arms.'
  if(n.includes('torso'))return 'The third waist pivot sets torso pitch. Both arms, the fixed head, optical covers and several reference sensor frames follow this torso.'
  return 'This surface follows the named joint and its parent chain. Separate link inertia data are available in the source coordinate system.'
 }
 return 'The vendor description attaches this component to its parent through a fixed transform.'
}
export function bodyGroup(k,p){
 const n=p.link
 if(k==='g1')return /cassette|charge/.test(p.assembly)?'Trunk':/ankle|knee|hip/.test(n)?'Legs and feet':/wrist|shoulder|elbow|rubber_hand/.test(n)?'Arms and hands':/pelvis|torso|waist|logo/.test(n)?'Trunk':'Head and accents'
 if(k==='spot')return /^(Front|Rear)/.test(n)?n.split(' ').slice(0,2).join(' '):'Chassis'
 return n
}
export function classOf(k,p,frame){
 if(k==='g1'&&frame.urdfLink?.file)return 'Vendor surface'
 return k==='g1'?'Fitted accent':'Original estimate'
}
// Prefer a large, directly attached surface. Some frames (such as a hip roll)
// have no direct drawing. Fall back to the largest rendered descendant.
export function principal(bank,index){
 const axis=bank.axes[index]
 const matching=bank.pieces.map((p,i)=>({p,i})).filter(r=>r.p.axes.includes(index))
 matching.sort((a,b)=>Number(b.p.node===axis.node)-Number(a.p.node===axis.node)||b.p.areaMm2-a.p.areaMm2||a.i-b.i)
 return matching[0]
}
export const movingAxes=p=>p.axes.length?p.axes:p.pairedAxes||[]
