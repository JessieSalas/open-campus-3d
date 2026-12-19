import {swingStep} from './plant.mjs'
// Unitree G1 EDU, rubber-hand variant. One entity per URDF frame.
// +X left, +Y up, +Z forward. Joint values retain the manufacturer's signs.
import {joints, parts, surfaces} from './g1-data.mjs'

const {cos,sin,hypot,atan2,min,max,PI}=Math
const TAU=2*PI, degrees=180/PI, clamp=(v,a,b)=>min(b,max(a,v))
const ease=t=>t*t*(3-2*t)
const vector=([x,y,z])=>[y,z,x]
const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0))
const cache=new Map()
export function geometry(name){
  if(cache.has(name)) return cache.get(name)
  const {lo,step,v,i}=surfaces[name], bytes=decode(v)
  const data=new DataView(bytes.buffer), positions=new Float32Array(bytes.length/3)
  const normals=new Float32Array(positions.length), colors=new Uint8Array(bytes.length/9*4)
  for(let k=0,p=0;k<bytes.length;k+=9,p+=3){
    for(let j=0;j<3;j++){
      const axis=(j+1)%3
      positions[p+j]=lo[axis]+step[axis]*data.getUint16(k+2*axis,true)
      normals[p+j]=data.getInt8(k+6+axis)/127
    }
    const x=positions[p], y=positions[p+1], z=positions[p+2]
    let rgb=parts[name].color==='white'?0xccccd0:0x303137
    if(name.includes('hand')) rgb=0x38393e
    if(name.includes('ankle_roll')) rgb=y<-.024?0x1a1c1f:0x323338
    if(name==='head_link') rgb=(z>.039&&y<.475)?0x142134:0x232531

    if(name==='logo_link')rgb=0x25262d
    if(name.includes('knee')&&z<-.031&&y<-.09)rgb=0x4b4e52
    if(name.includes('hip_roll')&&y<-.119)rgb=0x63656b
    if(name.includes('elbow')&&z>.09)rgb=0x686c70
    const j=p/3*4
    colors[j]=rgb>>16;colors[j+1]=rgb>>8&255;colors[j+2]=rgb&255;colors[j+3]=255
  }
  // Local projection keeps the satin finish fixed to a moving panel.
  // Use the dominant plane of the vertex normal to preserve its scale.
  const uvs=new Float32Array(positions.length/3*2)
  for(let p=0,u=0;p<positions.length;p+=3,u+=2){
    const nx=Math.abs(normals[p]),ny=Math.abs(normals[p+1]),nz=Math.abs(normals[p+2])
    const tangent=nx>ny&&nx>nz?2:0
    const bitangent=ny>nx&&ny>nz?2:1
    uvs[u]=positions[p+tangent]/.096
    uvs[u+1]=positions[p+bitangent]/.096
  }
  const indices=new Uint16Array(decode(i).buffer)
  // Concave edges see less of the sky. Estimate a one-ring horizon
  // angle per vertex in object space so the shading follows each link.
  // Coplanar neighbours and outward-facing ridges add no occlusion.
  const occlusion=new Float32Array(colors.length/4),samples=new Uint16Array(colors.length/4)
  for(let t=0;t<indices.length;t+=3)for(let k=0;k<3;k++){
    const a=indices[t+k],i=a*3,j=indices[t+(k+1)%3]*3
    const x=positions[j]-positions[i],y=positions[j+1]-positions[i+1],z=positions[j+2]-positions[i+2]
    const d=hypot(x,y,z)
    if(d<.00002)continue
    occlusion[a]+=Math.max(0,(normals[i]*x+normals[i+1]*y+normals[i+2]*z)/d-.015)
    samples[a]++
  }
  for(let i=0;i<samples.length;i++){
    const shade=1-min(.24,1.35*occlusion[i]/max(1,samples[i]))-.045*max(0,-normals[i*3+1])
    for(let c=0;c<3;c++)colors[i*4+c]=Math.round(colors[i*4+c]*shade)
  }
  const out={positions,normals,indices,colors,uvs}
  cache.set(name,out)
  return out
}

// Damped least squares, 6x6 normal equations. Each column of the
// geometric Jacobian is a revolute axis crossed into the contact offset.
function solve6(J,e,M,d){
  for(let i=0;i<6;i++){
    const a=i*6,b=i*7
    for(let j=0;j<=6;j++){
      let acc=0
      for(let k=0;k<6;k++)acc+=J[a+k]*(j<6?J[j*6+k]:e[k])
      M[b+j]=acc+(j===i?.000025:0)
    }
  }
  for(let i=0;i<6;i++){
    const a=i*7,scale=1/M[a+i]
    for(let j=i;j<7;j++)M[a+j]*=scale
    for(let k=i+1;k<6;k++){
      const b=k*7,f=M[b+i]
      for(let j=i;j<7;j++)M[b+j]-=f*M[a+j]
    }
  }
  for(let i=5;i>=0;i--){
    let x=M[i*7+6]
    for(let j=i+1;j<6;j++)x-=M[i*7+j]*d[j]
    d[i]=x
  }
}

export function makeG1({pc,app,parent,layer}){
  const {Vec3:V,Quat:Q}=pc
  const node=(name,owner)=>{
    const e=new pc.Entity(name,app)
    owner.addChild(e)
    return e
  }
  const root=node('G1',parent),pelvis=node('pelvis',root)
  const links={pelvis},axes={},materials=[]
  function finish(name,gloss,metalness,coat,color=0xffffff,lum=0){
    const m=new pc.StandardMaterial()
    m.name='G1 / '+name
    m.useMetalness=true;m.metalness=metalness;m.gloss=gloss
    m.clearCoat=coat;m.clearCoatGloss=.83
    const tint=new pc.Color((color>>16)/255,((color>>8)&255)/255,(color&255)/255)
    if(color===0xffffff){m.diffuseVertexColor=true;m.vertexColorGamma=true}
    else m.diffuse=tint
    if(lum){m.emissive=tint;m.emissiveIntensity=lum}
    m.update();materials.push(m)
    return m
  }
  const shell=finish('satin pearl',.64,.33,.24),glass=finish('smoked visor',.84,.27,.57)
  const rubber=finish('elastomer',.29,.02,.015),dark=finish('graphite',.44,.21,.08)
  const light=finish('optic trim',.72,.12,.42,0x0086ff,1.4),status=finish('charge display',.6,.1,.3,0x6fe8a8,.85)
  const satin=new pc.Texture(app.graphicsDevice,{
    name:'G1 | fine satin finish',width:128,height:128,format:pc.PIXELFORMAT_RGBA8,
    mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,
    addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT,anisotropy:4
  })
  const pixels=satin.lock()
  let seed=56123
  for(let i=0;i<pixels.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const value=seed>>>24
    pixels[i]=pixels[i+1]=pixels[i+2]=248+(value>>>5)
    pixels[i+3]=214+(value>>>3)
  }
  satin.unlock()
  for(const material of [shell,dark]){
    material.diffuseMap=satin
    material.glossMap=satin
    material.glossMapChannel='a'
    material.update()
  }
  root.once('destroy',()=>{for(const m of materials)m.destroy();satin.destroy()})
  const axisQ=new Q()
  for(const j of joints){
    const link=links[j.child]=node(j.child,links[j.parent])
    link.setLocalPosition(...vector(j.xyz))
    // URDF fixed-axis roll, pitch, yaw. Compose BEFORE converting basis.
    const f=new Q().setFromEulerAngles(...j.rpy.map(t=>t*degrees))
    const base=new Q(f.y,f.z,f.x,f.w)
    link.setLocalRotation(base)
    if(j.axis){
      const q=0,origin=new V(...vector(j.xyz)),axis=new V(...vector(j.axis)),r=new Q()
      axes[j.name]={link,j,q,origin,axis,base,r,point:new V(),worldAxis:new V()}
    }
  }
  for(const name of Object.keys(surfaces)){
    const link=links[name]
    const {positions,normals,indices,colors,uvs}=geometry(name)
    const mat=name==='head_link'?glass:/rubber|ankle_roll/.test(name)?rubber:parts[name].color==='white'?shell:dark
    const mesh=pc.createMesh(app.graphicsDevice,positions,{normals,indices,colors,uvs})
    const mi=new pc.MeshInstance(mesh,mat,link)
    link.addComponent('render',{meshInstances:[mi],layers:[layer.id],castShadows:false})
  }
  // Lit details follow the fixed head and removable battery, sampled in
  // local millimetres. One integrated ribbon per housing.
  function ribbons(owner,strips,material){
    const positions=[],indices=[]
    for(const path of strips){
      const base=positions.length/3
      for(let i=0;i<path.length;i++){
        const [x,y,z,sx,sy,sz]=path[i]
        for(const s of [-1,1])positions.push(.001*(x+s*sx),.001*(y+s*sy),.001*(z+s*sz))
        const k=base+2*i
        if(i)indices.push(k-2,k-1,k,k,k-1,k+1)
      }
    }
    material.cull=pc.CULLFACE_NONE;material.update()
    const mesh=pc.createMesh(app.graphicsDevice,positions,{indices,normals:pc.calculateNormals(positions,indices)})
    const e=node('Optical accents',owner)
    e.addComponent('render',{layers:[layer.id],meshInstances:[new pc.MeshInstance(mesh,material,e)],castShadows:false})
  }
  const bar=[[-32,459,47.05,0,1.08,0],[0,459,47.05,0,1.08,0],[32,459,47.05,0,1.08,0]]
  const edge=[[0,476,57.8],[20,476,57.8],[31,475,57.6],[39,473,55.5],[44,470,53.5],[46,467,50.8],
    [47,464,49],[47,459,46.2],[47,450,45],[46,441,46.1],[44,430,47.2],
    [42,421,48.1],[39,414,49.2],[34,405,50.8],[29,399,51.7],[24,394,52.3],
    [19,391,53.3],[13,388,53.8],[7,387,53.9],[0,386.8,53.9]]
  const contour=edge.concat(edge.slice(1,-1).reverse().map(([x,y,z])=>[-x,y,z]))
  const stroke=contour.map(([x,y,z],i)=>{
    const prev=contour[(i+contour.length-1)%contour.length],next=contour[(i+1)%contour.length]
    const dx=next[0]-prev[0],dy=next[1]-prev[1],dz=next[2]-prev[2],r=1/hypot(dx,dy)
    return [x,y,z,-dy*r,dx*r,Math.abs(dx*r)>.5?dx*r*.7:0]
  })
  stroke.push(stroke[0]);ribbons(links.head_link,[stroke,bar],light)
  // A separate smoked visor closes the sensor cavity left open by the STL.
  // Keep the URDF mesh unchanged and place the new cover behind the trim.
  const nose=finish('optical cover',.89,.41,.63,0x121823)
  const eyes=finish('depth optics',.95,.23,.51,0x2b425c)
  // Slight compound curvature breaks up the dead-flat reflection of a
  // ruled strip. The same contour locates the bevel and optical surfaces.
  function opticalSurface(name,material,positions,indices){
    const points=positions.map(v=>v*.001)
    const mesh=pc.createMesh(app.graphicsDevice,points,{indices,normals:pc.calculateNormals(points,indices)})
    const e=node(name,links.head_link)
    e.addComponent('render',{layers:[layer.id],meshInstances:[new pc.MeshInstance(mesh,material,e)],castShadows:false})
  }
  const pane=[],tris=[],across=28
  for(let row=0;row<edge.length;row++){
    const [x,y,z]=edge[row]
    for(let col=0;col<=across;col++){
      const t=2*col/across-1
      pane.push(t*(x+.65),y,z-.84+1.34*(1-t*t))
      const a=row*(across+1)+col
      if(row&&col)tris.push(a-across-2,a-1,a,a-across-2,a,a-across-1)
    }
  }
  opticalSurface('Sensor window',nose,pane,tris)
  // Black annulus, blue optical coating, offset glint. Each surface is
  // independently curved, so its highlight follows the viewing direction.
  function lenses(name,material,profile,offsetX=0,offsetY=0){
    const p=[],ix=[],n=28
    for(const x of [-25,0,25]){
      const r=x===0?5.6:3.25
      for(let i=0;i<profile.length;i++){
        const [radius,z]=profile[i],base=p.length/3
        for(let k=0;k<n;k++){
          const t=k*TAU/n
          p.push(x+r*(offsetX+radius*cos(t)),448+r*(offsetY+radius*sin(t)),z-.4*(x!==0))
          const a=base+k,b=base+(k+1)%n
          if(i)ix.push(a-n,b-n,a,a,b-n,b)
        }
      }
    }
    opticalSurface(name,material,p,ix)
  }
  lenses('Lens barrels',finish('barrel rings',.62,.5,.2,0x333944),[[1,44.7],[1,46.6],[.94,46.95],[.8,46.95]])
  lenses('Coated optical elements',eyes,[[.8,46.85],[.6,47.04],[.34,47.27]])
  lenses('Entrance pupils',finish('pupil',.94,.16,.68,0x080e15),[[.35,47.3],[.001,47.31]])
  lenses('Coating flecks',finish('optic glints',.92,.28,.5,0x9ab5c8),[[.103,47.35],[.001,47.44]],-.34,.32)
  // Rear service cassette and recessed charge strip. These are modeled
  // exterior details, kept separate from the unaltered kinematic frames.
  const darkPanels=[],insets=[]
  function rect(dst,x,y,z,w,h){
    dst.push([[x+w/2,y,z,0,h/2,0],[x-w/2,y,z,0,h/2,0]])
  }
  rect(darkPanels,0,129,-67.2,88,127)
  rect(insets,0,129,-67.6,83,121)
  rect(darkPanels,0,172,-68.2,60,15)
  rect(darkPanels,0,91,-68.2,42,10)
  for(let j=0;j<6;j++)rect(darkPanels,0,116+j*5,-68.3,63,2.6)
  for(const sign of [-1,1]){
    rect(darkPanels,sign*43,140,-67.9,8,37)
    for(let j=0;j<6;j++)rect(insets,sign*43,128+j*5,-68,6,2.1)
  }
  ribbons(links.torso_link,darkPanels,finish('cassette gasket',.28,.09,.04,0x181921))
  ribbons(links.torso_link,insets,finish('cassette panel',.42,.13,.08,0x393b43))
  ribbons(links.torso_link,[0,1,2,3].map(i=>[[i*7-12,91,-68.5,0,1.4,0],[i*7-8,91,-68.5,0,1.4,0]]),status)
  const all=Object.values(axes)
  function axisPose(a){
    axisQ.setFromAxisAngle(a.axis,a.q*degrees)
    a.r.mul2(a.base,axisQ)
  }
  function set(name,angle){
    const a=axes[name+'_joint']
    a.q=clamp(angle,a.j.lower,a.j.upper)
    axisPose(a)
  }
  const legs=['left','right'].map((side,i)=>{
    const chain=['hip_pitch','hip_roll','hip_yaw','knee','ankle_pitch','ankle_roll'].map(k=>axes[side+'_'+k+'_joint'])
    const sign=i===0?1:-1
    for(const [i,a] of chain.entries()){
      a.q=[-.20,0,0,.40,-.20,0][i]
      axisPose(a)
    }
    return {side,sign,chain,x:sign*.1185,y:0,z:0,heading:0,park:null,solved:new V(),orientation:new Q()}
  })
  const J=new Float64Array(36),e=new Float64Array(6),M=new Float64Array(42),d=new Float64Array(6)
  const pos=new V(),q=new Q(),target=new Q(),err=new Q(),offset=new V(),arm=new V(),rot=new V()
  function ik(leg){
    // Ankle-roll mesh bottom is 35.4 mm below its pivot. Match the
    // contact frame's orientation as well as its ground position.
    target.setFromAxisAngle(V.UP,leg.heading*degrees)
    for(let iter=0;iter<10;iter++){
      pos.copy(pelvis.getLocalPosition());q.set(0,0,0,1)
      for(const a of leg.chain){
        pos.add(q.transformVector(a.origin,offset))
        q.mul(a.r)
        a.point.copy(pos)
        q.transformVector(a.axis,a.worldAxis)
      }
      e[0]=leg.x-pos.x;e[1]=leg.y+.0354-pos.y;e[2]=leg.z-pos.z
      err.mul2(target,err.copy(q).invert())
      const w=err.w>=0?.48:-.48
      e[3]=err.x*w;e[4]=err.y*w;e[5]=err.z*w
      if(iter===9||hypot(...e)<.000015)break
      for(let i=0;i<6;i++){
        const a=leg.chain[i],j=i*6
        arm.sub2(pos,a.point)
        rot.cross(a.worldAxis,arm)
        J[j]=rot.x;J[j+1]=rot.y;J[j+2]=rot.z
        J[j+3]=.24*a.worldAxis.x;J[j+4]=.24*a.worldAxis.y;J[j+5]=.24*a.worldAxis.z
      }
      solve6(J,e,M,d)
      for(let i=0;i<6;i++){
        const a=leg.chain[i]
        a.q=clamp(a.q+clamp(d[i],-.17,.17),a.j.lower,a.j.upper)
        axisPose(a)
      }
    }
    leg.solved.copy(pos);leg.orientation.copy(q)
    leg.error=hypot(e[0],e[1],e[2])
  }
  let t=0,gait=0,walking=false,lastHeading,danceTime=0,dancing=false,blend=0,energy=0
  const dance=()=>{if(!dancing)danceTime=0;return dancing=!dancing}
  function update({dt=0,facing=0,speed=0,lateral=0,travelX=lateral*dt,travelZ=speed*dt}={}){
    t+=dt
    const diff=facing-(lastHeading??facing),yaw=atan2(sin(diff),cos(diff))
    lastHeading=facing
    const rate=dt>0?yaw/dt:0
    const motion=hypot(speed,lateral)+.16*Math.abs(rate)
    const moving=motion>.015&&dt>0
    if(moving)dancing=false
    if(dancing)danceTime+=dt
    blend+=((dancing?1:0)-blend)*(1-Math.exp(-15*dt))
    energy+=((moving?min(1,motion/.68):0)-energy)*(1-Math.exp(-16*dt))
    const cadence=.75+motion*.84, stance=.555
    const inc=moving?dt*cadence:0
    // A completed stop has two planted feet or pairs. Never resume halfway
    // through an old swing, which would teleport the first unweighted foot.
    if(moving&&!walking&&legs.every(l=>!l.park))gait=0
    gait=(gait+inc)%1
    const c=cos(yaw),s=sin(yaw),a=TAU*gait
    // Original 112 BPM heel taps, lateral sways and alternating arm sweeps.
    const b=danceTime*112/60*PI,step=sin(b),tap=sin(b*2)
    for(const [i,l] of legs.entries()){
      const u=(gait+i*.5)%1
      if(moving){
        l.park=null
        const ox=l.x,oz=l.z
        l.x=c*ox-s*oz-travelX
        l.z=s*ox+c*oz-travelZ
        l.heading=clamp(l.heading-yaw,-.65,.65)
        if(u>stance||u<inc){
          const v=u>stance?(u-stance)/(1-stance):1
          const h=swingStep(u,stance,inc)
          // Subtract time already spent on the ground if this step straddles touchdown.
          const lead=(stance/2+(v===1?-u:(1-v)*(1-stance)))/cadence
          const theta=clamp(lead*rate,-.56,.56)
          l.x+=(l.sign*.1185*cos(theta)+clamp(lateral*lead,-.053,.053)-l.x)*h
          l.z+=(clamp(speed*lead-l.sign*.1185*sin(theta),-.238,.238)-l.z)*h
          l.heading+=(theta-l.heading)*h
          l.y=(.032+.032*energy)*sin(PI*v)**2
        } else l.y=0
        l.x=l.sign*clamp(l.sign*l.x,.067,.175)
        l.z=clamp(l.z,-.235,.235)
      }else if(walking||l.park){
        if(!l.park)l.park={time:u>=.5?0:-.16,x:l.x,y:l.y,z:l.z,h:l.heading}
        const f=l.park
        f.time+=dt
        const v=clamp(f.time/.17,0,1),h=ease(v)
        l.x=f.x+(l.sign*.1185-f.x)*h;l.z=f.z*(1-h);l.y=f.y*(1-h)+.022*sin(v*PI)**2;l.heading=f.h*(1-h)
        if(v===1)l.park=null
      }else{
        const kick=max(0,l.sign*step)**2*blend
        l.x=l.sign*(.1185+.035*kick);l.z=kick*.142;l.y=kick*(.055+.033*cos(b*2))
        l.heading=l.sign*.22*kick
      }
    }
    const sway=.034*energy*sin(a-.1)-blend*.055*step
    const longest=max(...legs.map(l=>hypot(l.z,l.x-l.sign*.1185-sway)))
    const down=max(0,.631-Math.sqrt(max(0,.629**2-longest**2)))
    pelvis.setLocalPosition(sway,.786-down-.006*energy*(1+cos(2*a))-.0015*sin(t*2.2)-blend*(.045+.029*cos(2*b)),0)
    set('waist_yaw',.115*energy*cos(a)+blend*.36*step)
    set('waist_roll',.028*energy*sin(a)+blend*.095*step)
    set('waist_pitch',.039*energy+blend*(.08+.07*tap))
    for(const l of legs){
      ik(l)
      const side=l.sign, swing=cos(a)*side*energy, pump=max(0,side*step)*blend
      const js=(k,v)=>set(l.side+'_'+k,v)
      js('shoulder_pitch',.06+.36*swing-.01*sin(t*2.2)-blend*(.6+side*.66*step))
      js('shoulder_roll',side*(.13+.035*energy+blend*(.45+.32*tap)))
      js('shoulder_yaw',side*(.04+.10*swing-pump*.39))
      js('elbow',1.14-.18*energy+.14*swing-blend*(.71-.53*tap))
      js('wrist_roll',side*(.09+.06*swing+.41*blend*tap))
      js('wrist_pitch',.075*swing+blend*.19*step)
      js('wrist_yaw',side*(.04+.08*swing)+blend*.39*tap)
    }
    for(const joint of all)joint.link.setLocalRotation(joint.r)
    walking=moving
  }
  function inspect(){
    return {units:'m,rad',frame:'g1-local',dancing,phase:gait,
      pelvis:pelvis.getLocalPosition().toArray(),
      joints:Object.fromEntries(all.map(a=>[a.j.name,a.q])),
      feet:legs.map(l=>({side:l.side,ankle:l.solved.toArray(),orientation:l.orientation.toArray(),
        lift:l.y,contact:l.y<.0005,positionError:l.error}))}
  }
  update()
  lastHeading=undefined
  return {root,update,dance,inspect}
}
