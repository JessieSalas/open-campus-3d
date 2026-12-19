// Original Tello EDU visual model. Local coordinates are millimetres.
// One millimetre is .001 scene unit. Guard width is included in rendered bounds.
export function makeDrone({pc,app,parent,layer,catalog}){
  const {Vec3,Quat,Color}=pc, TAU=2*Math.PI, rad=Math.PI/180
  const node=(name,host)=>{
    const e=new pc.Entity(name,app)
    host.addChild(e)
    return e
  }
  const root=node('Quadcopter',parent)
  const hull=node('Flight deck',root)
  const scale=.001
  hull.setLocalScale(scale,scale,scale)
  const materials=[]
  const finish=(name,hex,gloss=.4,metalness=0,light=0,opacity=1)=>{
    const m=new pc.StandardMaterial()
    materials.push(m)
    m.name=name
    m.diffuse=new Color().fromString(hex)
    m.useMetalness=true
    m.metalness=metalness
    m.gloss=gloss
    if(light){
      m.emissive=m.diffuse.clone()
      m.emissiveIntensity=light
    }
    if(opacity<1){
      m.opacity=opacity
      m.blendType=pc.BLEND_NORMAL
      m.depthWrite=false
      m.cull=pc.CULLFACE_NONE
    }
    m.update()
    return m
  }
  // A reusable tiled surface in linear RGBA. The first three channels are
  // tangent-space normals. Alpha controls local gloss, preserving the much
  // broader highlights of moulded polymer beside brushed motor sleeves.
  function enamel(brushed){
    const size=128
    const map=new pc.Texture(app.graphicsDevice,{
      name:brushed?'Tello turned metal':'Tello mould grain',
      width:size,height:size,format:pc.PIXELFORMAT_RGBA8,
      mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,
      addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT
    })
    const bytes=map.lock()
    let seed=brushed?6219:4613
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296-.5
    for(let y=0;y<size;y++){
      const band=noise(),scratch=brushed&&noise()<-.47
      for(let x=0;x<size;x++){
        const k=(x+y*size)*4
        const a=brushed?noise()*.045:noise()*.26
        const b=brushed?band*.27+noise()*.055+(scratch ? .11 : 0):noise()*.26
        bytes[k]=Math.round((1+a)*127.5)
        bytes[k+1]=Math.round((1+b)*127.5)
        bytes[k+2]=Math.round((1+Math.sqrt(1-a*a-b*b))*127.5)
        bytes[k+3]=Math.round(brushed?225+band*43+noise()*14-(scratch?38:0):229+noise()*45)
      }
    }
    map.unlock()
    return map
  }
  const grain=enamel(false),brushing=enamel(true)
  const texture=(material,map,strength,coat=0)=>{
    material.normalMap=map
    material.bumpiness=strength
    material.glossMap=map
    material.glossMapChannel='a'
    material.clearCoat=coat
    material.clearCoatGloss=.74
    material.aoVertexColor=true
    material.aoVertexColorChannel='r'
    material.occludeSpecular=pc.SPECOCC_GLOSSDEPENDENT
    material.occludeDirect=true
    material.update()
    return material
  }
  const polymer=texture(finish('Carbon nylon','#464749',.48),grain,.55)
  const dark=texture(finish('Intake and rubber','#1c1d20',.32),grain,.65)
  // Project a printed skin onto the crown of the snap-on EDU shell. Paint
  // the board first, under smoked polycarbonate, then the gold pinstripes and
  // silk-screen type. An opaque composite keeps depth sorting with the
  // propeller exposure correct in both cameras. Coordinates here are mm.
  function eduCover(){
    const width=512,height=256,ppm=width/68
    const map=new pc.Texture(app.graphicsDevice,{
      name:'Tello EDU print and substrate',width,height,format:pc.PIXELFORMAT_SRGBA8,
      mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,
      addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE,anisotropy:4
    })
    const bytes=map.lock()
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const u=(i-width/2)/ppm,v=(j-height/2)/ppm
      const edge=Math.max(Math.abs(u)-26,Math.abs(v)-10,0)
      const smoked=42+edge*2+Math.sin(v*1.86+u*.4)*.7
      const k=(i+j*width)*4
      bytes[k]=smoked
      bytes[k+1]=smoked+3
      bytes[k+2]=smoked+6
      bytes[k+3]=255
    }
    function line(rgb,weight,x,y,u=x,v=y){
      x=x*ppm+width/2; y=y*ppm+height/2
      u=u*ppm+width/2; v=v*ppm+height/2
      const dx=u-x,dy=v-y,l=dx*dx+dy*dy||1,r=weight*ppm/2+.5
      const left=Math.max(0,Math.floor(Math.min(x,u)-r)),right=Math.min(width,Math.ceil(Math.max(x,u)+r))
      const top=Math.max(0,Math.floor(Math.min(y,v)-r)),bottom=Math.min(height,Math.ceil(Math.max(y,v)+r))
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
        const a=i+.5-x,b=j+.5-y,t=Math.max(0,Math.min(1,(a*dx+b*dy)/l))
        const cover=Math.max(0,Math.min(1,r-Math.hypot(a-t*dx,b-t*dy)))
        const k=4*(i+j*width)
        for(let c=0;c<3;c++)bytes[k+c]=Math.round(bytes[k+c]+(rgb[c]-bytes[k+c])*cover)
      }
    }
    const poly=(color,w,pts)=>{
      for(let i=2;i<pts.length;i+=2)line(color,w,pts[i-2],pts[i-1],pts[i],pts[i+1])
    }
    const gold=[237,185,85],ivory=[241,241,235],traces=[64,68,69],resin=[33,37,41]
    for(const sign of [1,-1]){
      // Chips, vias, parallel traces and the dark retaining rail underneath.
      line(resin,2.3,-21,sign*12.4,21,sign*12.4)
      for(let i=0;i<4;i++){
        const h=sign*(5+i*.73),x=-19+i*1.34
        poly(traces,.19,[x,sign*10,x,h+sign*1.4,x+1.4,h,14+i*1.2,h,18+i*1.2,h+sign*4])
        line(traces,.57,x,sign*10)
      }
      for(let i=0;i<8;i++){
        const x=i*4.25-15
        line(resin,1.6,x,sign*8.3,x+1,sign*8.3)
        line(traces,.44,x-.52,sign*8.3)
      }
      for(const x of [-23.8,23.8]){
        line(resin,4.48,x,sign*7.4)
        line(traces,2.82,x,sign*7.4)
        line(resin,1.82,x,sign*7.4)
      }
      // Two thin longitudinal stripes with staggered departures at the ends.
      poly(gold,.38,[-31,sign*8.9,-26.1,sign*11.7,17.7,sign*11.7,21.1,sign*13.5])
      poly(gold,.2,[-29,sign*8.95,-25.4,sign*10.89,-3.25,sign*10.89])
      poly(gold,.24,[9.7,sign*10.89,18.35,sign*10.89,23.1,sign*13.4])
      for(let i=0;i<8;i++)line(gold,.24,i*.68-2,sign*10.82,i*.68-1.47,sign*11.09)
    }
    // Original narrow, rounded lettering. All ink shares the same map so
    // it remains flush even at glancing angles and filters down with distance.
    line([38,40,44],7.5,-14.6,0,14.6,0)
    const glyphs={
      T:[[0,4,4,4],[2,4,2,0]],
      E:[[4,4,0,4,0,0,4,0],[0,2,3.4,2]],
      L:[[0,4,0,0,3.6,0]],
      O:[[.65,0,3.35,0,4,.65,4,3.35,3.35,4,.65,4,0,3.35,0,.65,.65,0]],
      D:[[0,0,0,4,2.9,4,4,3,4,1,2.9,0,0,0]],
      U:[[0,4,0,.82,.82,0,3.18,0,4,.82,4,4]]
    }
    function letters(text,x,size,color){
      for(const char of text){
        for(const path of glyphs[char]){
          poly(color,.78*size,path.map((n,i)=>(i%2?n-2:n)*size+(i%2?0:x)))
        }
        x+=size*5.48
      }
    }
    letters('TELLO',-13.1,.78,ivory)
    letters('EDU',8.1,.39,gold)
    for(const x of [-29.2,-28.4,-27.6])line(gold,.29,x,-2.2,x,2.2)
    for(let i=0;i<6;i++)line(traces,.36,24,2.4-i*.95,28.3,2.4-i*.95)
    map.unlock()
    return map
  }
  const print=eduCover()
  const plate=texture(finish('EDU smoked polycarbonate','#ffffff',.73),grain,.14,.52)
  plate.clearCoatGloss=.86
  plate.diffuseMap=print
  plate.normalMapTiling.set(5,2.5)
  plate.glossMapTiling.set(5,2.5)
  plate.update()
  const alloy=texture(finish('Motor sleeve','#b3b6b6',.72,.86),brushing,.66)
  const trim=texture(finish('Satin graphite','#686b70',.58,.19),grain,.39)
  const wire=finish('Wire insulation','#45658f',.52)
  const lens=finish('Optical coating','#103449',.97,.44)
  lens.clearCoat=.82
  lens.clearCoatGloss=.95
  lens.update()
  const glint=finish('Lens highlight','#b5dce5',.85,.18,.4)
  const led=finish('Flight status','#7ef598',.49,0,1.6)
  const blades=finish('Spinning blades','#24262a',.46,0,0,.998)
  const blur=finish('Rotor exposure','#24252a',.36,0,0,0)
  blur.opacityVertexColor=true
  blur.opacityVertexColorChannel='a'
  blur.update()

  // Store cavity shading at rest in the frame of each part. Main sources of
  // occlusion are the overhanging cover, motor collars and web roots.
  function cavity(x,y,z,ny){
    const ax=Math.abs(x),az=Math.abs(z)
    const d=Math.hypot(ax-45.8,az-42.2)
    const side=Math.max(0,ax-15.9,az-32)
    const nearShell=Math.max(0,1-side/9)
    const nearMotor=Math.max(0,1-Math.abs(d-6)/6)
    const joint=(1-Math.min(1,Math.abs(y-22.3)/6))
    const shell=nearShell*(joint*.26+Math.max(0,1-Math.abs(y-28.5)/2.75)*.27)
    const collar=nearMotor*(joint*.27+Math.max(0,1-Math.abs(y-28.85)/4)*.22)
    const underside=Math.max(0,-ny)*.11
    return Math.round(255*(1-shell-collar-underside))
  }
  // One mesh per material per moving part. No per-frame geometry mutations.
  let assembly='Airframe'
  function batch(target){
    const groups=new Map()
    function add(mat,g,center=[0,0,0],orientation){
      if(!groups.has(mat))groups.set(mat,{positions:[],normals:[],indices:[],colors:[],uvs:[]})
      const {positions,normals,indices,colors,uvs}=groups.get(mat)
      const start=positions.length/3
      const v=new Vec3()
      for(let i=0;i<g.positions.length;i+=3){
        v.set(g.positions[i],g.positions[i+1],g.positions[i+2])
        if(orientation)orientation.transformVector(v,v)
        const x=v.x+center[0],y=v.y+center[1],z=v.z+center[2]
        positions.push(x,y,z)
        v.set(g.normals[i],g.normals[i+1],g.normals[i+2])
        if(orientation)orientation.transformVector(v,v)
        normals.push(v.x,v.y,v.z)
        const shade=target===hull&&mat.aoVertexColor?cavity(x,y,z,v.y):255
        colors.push(shade,shade,shade,g.exposure?.[i/3]??255)
        // A stable object-space projection avoids crawling texture when
        // banking. The motor brushing follows the cylindrical shell.
        if(mat===plate)uvs.push(.5-z/68,.5-x/34)
        else if(mat.normalMap===brushing)uvs.push((x-z*.72)*.1,y*.092+z*.004)
        else uvs.push((x+.64*y-.11*z)*.073,(z-.34*y+.04*x)*.073)
      }
      catalog?.({node:target,material:mat.name,assembly,start,count:g.positions.length/3,
        first:indices.length,indices:g.indices.length})
      for(const j of g.indices)indices.push(j+start)
    }
    function round(mat,center,w,h,d,r=.35,q){
      const halfExtents=new Vec3(w/2,h/2,d/2)
      r=Math.min(r,.49*Math.min(w,h,d))
      add(mat,new pc.RoundedBoxGeometry({halfExtents,radius:r,radiusSegments:r?2:0}),center,q)
    }
    function strut(mat,a,b,w,h){
      const dir=new Vec3(b[0]-a[0],b[1]-a[1],b[2]-a[2])
      const yaw=Math.atan2(dir.x,dir.z)/rad
      const pitch=-Math.atan2(dir.y,Math.hypot(dir.x,dir.z))/rad
      const q=new Quat().setFromEulerAngles(pitch,yaw,0)
      round(mat,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],w,h,dir.length(),Math.min(w,h)*.24,q)
    }
    function drum(mat,center,radius,height,faceFront=false,segments=18){
      const q=faceFront?new Quat().setFromEulerAngles(90,0,0):null
      add(mat,new pc.CylinderGeometry({radius,height,heightSegments:1,capSegments:segments}),center,q)
    }
    // Loft horizontal sections to form the moulded cover and motor supports.
    function mould(mat,center,rings,exponent=.39,n=40){
      const positions=[],indices=[]
      const pw=x=>Math.sign(x)*Math.pow(Math.abs(x),exponent)
      for(let i=0;i<rings.length;i++){
        const [y,w,d=w,offset=0]=rings[i]
        for(let j=0;j<n;j++){
          const a=TAU*j/n
          positions.push(w*pw(Math.sin(a)),y,d*pw(Math.cos(a))+offset)
          if(i){
            const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n
            indices.push(k,l,k+n,k+n,l,l+n)
          }
        }
      }
      const end=n*(rings.length-1)
      for(let k=1;k<n-1;k++)indices.push(0,k+1,k,end,end+k,end+k+1)
      add(mat,{positions,indices,normals:pc.calculateNormals(positions,indices)},center)
    }
    // Radial arc with rectangular cross section. Shared by the bumper and blur.
    function arc(mat,center,start,end,inner,outer,height,steps=36,q){
      const positions=[],indices=[]
      for(let i=0;i<=steps;i++){
        const a=start+(end-start)*i/steps,s=Math.sin(a),c=Math.cos(a)
        for(const [r,y] of [[outer,0],[outer,height],[inner,height],[inner,0]]){
          positions.push(r*s,y,r*c)
        }
        if(!i)continue
        for(let j=0;j<4;j++){
          const k=(i-1)*4+j,l=(i-1)*4+(j+1)%4
          indices.push(k,k+4,l,l,k+4,l+4)
        }
      }
      if(end-start<TAU-.01){
        const e=steps*4
        indices.push(0,1,2,0,2,3,e,e+2,e+1,e,e+3,e+2)
      }
      add(mat,{positions,indices,normals:pc.calculateNormals(positions,indices)},center,q)
    }
    function build(){
      const meshInstances=[]
      for(const [material,geometry] of groups){
        if(material.normalMap)geometry.tangents=pc.calculateTangents(geometry.positions,geometry.normals,geometry.uvs,geometry.indices)
        else delete geometry.uvs
        if(!material.aoVertexColor&&!material.opacityVertexColor)delete geometry.colors
        const mesh=pc.Mesh.fromGeometry(app.graphicsDevice,geometry)
        meshInstances.push(new pc.MeshInstance(mesh,material,target))
      }
      target.addComponent('render',{meshInstances,layers:[layer.id],castShadows:true,receiveShadows:true})
      // Shutter blur is a photographic effect. A shadow from this entire
      // disk would black out the motor and truss even with the power off.
      for(const mi of meshInstances)if(mi.material===blur){
        mi.castShadows=false
        mi.receiveShadows=false
        layer.removeShadowCasters([mi])
      }
    }
    return {add,round,strut,drum,mould,arc,build}
  }
  const deck=batch(hull)
  const alongZ=new Quat().setFromEulerAngles(90,0,0)
  const alongX=new Quat().setFromEulerAngles(0,0,-90)
  function lathe(mat,center,profile,q=alongZ,n=40){
    // Turn a radial profile around the optical axis. A profile returning
    // to the initial radius creates a genuine through-hole for the lens.
    const positions=[],indices=[]
    for(let i=0;i<profile.length;i++){
      const [distance,radius]=profile[i]
      for(let j=0;j<n;j++){
        const a=TAU*j/n
        positions.push(radius*Math.sin(a),distance,radius*Math.cos(a))
        if(i){
          const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n
          indices.push(k,l,k+n,k+n,l,l+n)
        }
      }
    }
    deck.add(mat,{positions,indices,normals:pc.calculateNormals(positions,indices)},center,q)
  }
  function fastener(x,y,z,sign=1,r=.88){
    deck.drum(dark,[x,y,z],r,.29,true,14)
    deck.drum(trim,[x,y,z+sign*.14],r*.8,.16,true,14)
    deck.round(dark,[x,y,z+sign*.235],r*.98,.21,.066,.03)
    deck.round(dark,[x,y,z+sign*.236],.21,r*.98,.066,.03)
  }

  assembly='frame, snap cover and gasket'
  // The EDU cover has a separate gasket and an undercut rim above the
  // graphite battery frame. All sections use the same longitudinal axis.
  deck.mould(polymer,[0,0,0],[
    [6.95,8.3,18.5,.65],[7.25,10,21,.65],[8.75,11.6,23.5,.45],
    [12.15,13.8,27.8,.65],[14,15.2,31.35],[15.7,15.67,31.8],
    [24.7,16,32.3],[27.5,15.98,32.3],[28.35,15.6,32.1]
  ],.42,56)
  deck.mould(dark,[0,0,0],[[27.95,15.66,32.08],[28.92,15.74,32.2]],.42,56)
  deck.mould(plate,[0,0,0],[
    [28.8,15.6,32.1],[28.96,16.04,32.43],[29.38,16.2,32.52],[30.3,16.24,32.53],
    [31.5,16.02,32.3],[33,15.54,31.87],[34.25,14.71,31.31],[35.5,13.18,30.1],
    [36.25,11.9,28.9],[36.9,9.51,26.9],[37.2,7.42,23.2],[37.4,5.44,18.4],
    [37.5,3.1,10.3],[37.54,1.43,4.2]
  ],.395,64)
  assembly='nose and forward optics'
  // Moulded nose, concentric lens housing, retaining ring, coated convex
  // glass and a dark entrance pupil under the glass.
  deck.round(dark,[0,21,31.62],23.2,12.4,2.25,1.09)
  deck.round(polymer,[0,21,32.21],22.66,11.88,1.35,.655)
  const optical=[0,21.53,32.8]
  lathe(trim,optical,[[0,5.53],[.44,5.51],[.63,5.3],[.63,4.79],[.58,4.72],[0,4.72]])
  lathe(dark,optical,[[.22,4.91],[1.21,4.89],[1.43,4.66],[1.43,4.17],[1.3,4.06],[.73,4.06]])
  lathe(alloy,optical,[[1.15,4.22],[1.32,4.2],[1.34,4.08],[1.2,4.01]])
  lathe(lens,optical,[[.82,4.04],[1.18,3.73],[1.57,2.75],[1.62,2.4],[1.59,2.09]])
  deck.drum(dark,[0,21.53,34.27],2.21,.25,true,32)
  deck.drum(glint,[-1.68,23.85,34.41],.53,.095,true,20)
  deck.drum(glint,[-.8,23.38,34.44],.2,.09,true,12)
  deck.drum(dark,[8.18,23.4,32.94],1.33,.62,true,24)
  deck.drum(led,[8.18,23.4,33.23],.85,.15,true,24)
  for(const sign of [-1,1])fastener(sign*8.38,18.5,33.01,1,.72)

  assembly='vent grille and downward sensors'
  // Offset range sensors and the underside camera sit just aft of the
  // vent grille. The grille has a shadowed recess and narrow raised ribs.
  deck.round(dark,[0,7.04,2],16.6,1.36,28,.65)
  for(let k=-4;k<=4;k++)deck.round(polymer,[k*1.5,6.33,6.07],.81,.45,14.33,.18)
  for(let k=-1;k<=1;k++)deck.round(polymer,[0,6.27,6.1+6.9*k],13.43,.66,.62,.25)
  for(const x of [-5.21,0,5.21]){
    deck.drum(trim,[x,6.7,-6.25],2.38,1.14,false,24)
    deck.drum(dark,[x,6.12,-6.25],2.02,.52,false,24)
    deck.drum(lens,[x,5.88,-6.25],x?1.68:1.33,.27,false,24)
  }

  assembly='battery tray and latch'
  // Rear battery latch, removable case, deep finger recess and ribbed grip.
  deck.round(dark,[0,21.05,-31.45],26.86,13.08,2.79,1.38)
  deck.round(trim,[0,21.05,-32.87],25.9,12.34,1.22,.6)
  deck.round(polymer,[0,21.05,-33.38],25.4,11.98,1.3,.64)
  deck.round(dark,[0,22,-34.04],16.3,7.01,.45,.2)
  deck.round(trim,[0,21,-34.19],15.26,4.96,.8,.38)
  for(let i=0;i<3;i++)deck.round(polymer,[0,19.62+1.32*i,-34.69],13.6,.73,.62,.28)
  for(const sign of [-1,1]){
    fastener(sign*10.47,17.04,-34.08,-1,.76)
    for(let k=0;k<3;k++)deck.round(dark,[sign*(9.16+k*1.29),22.97,-34.05],.77,4.68,.21,.095)
    deck.round(trim,[12.68*sign,13.73,-24.45],1.05,2.21,5.89,.47)
    for(let k=-4;k<=4;k++){
      deck.round(dark,[sign*15.91,25.58,k*2.17],.45,3.03,1.14,.22)
    }
  }
  assembly='rear status indicator'
  // Thin rear repeater makes ground/air status visible from the chase view.
  deck.round(led,[0,24.85,-34.29],5.72,.56,.25,.11)
  assembly='charging socket and key'
  // Single micro-USB socket on the aircraft's left, power key opposite.
  deck.round(dark,[15.76,19.64,2.3],1.1,4.89,9.35,.52)
  deck.round(alloy,[16.21,19.64,2.3],.54,3.55,7.8,.25)
  deck.round(dark,[16.5,19.64,2.3],.24,2.55,6.59,.11)
  deck.round(trim,[16.67,19.02,2.3],.22,.56,4.74,.1)
  for(let i=-2;i<=2;i++)deck.round(alloy,[16.72,19.3,2.3+i*.69],.09,.23,.33,.04)
  const key=[-15.74,19.64,2.3]
  lathe(dark,key,[[0,3.59],[.73,3.53],[.79,3.28],[.79,2.9],[0,2.9]],new Quat().setFromEulerAngles(0,0,90),24)
  deck.add(trim,new pc.CylinderGeometry({radius:2.84,height:.96,heightSegments:1,capSegments:24}),[-16.2,19.64,2.3],alongX)
  deck.arc(polymer,[-16.67,19.64,2.3],.45,TAU-.45,1.33,1.65,.1,20,alongX)
  deck.round(polymer,[-16.76,19.64,3.55],.16,.41,2.1,.06)
  // Expose a full stationary disc plus a shorter, rotating shutter trail
  // behind each blade. Radial coverage falls toward the tips. Counter-rotors
  // mirror the shutter direction. No per-frame vertex uploads are needed.
  function exposure(prop,hand,x,z){
    const sections=[[3.04,.15],[5.26,.395],[10,.31],[17,.236],[26,.194],[33,.121],[37.1,.052],[38.08,0]]
    function sheet(target,origin,divisions,start,sweep){
      const positions=[],normals=[],indices=[],alpha=[]
      const width=sections.length,trail=target===prop
      for(let i=0;i<=divisions;i++){
        const t=i/divisions
        for(let j=0;j<width;j++){
          const [radius,amount]=sections[j]
          const theta=start+t*sweep+(trail?(radius-12)/250:0)
          positions.push(Math.cos(theta)*radius,trail ? .07 : 0,hand*Math.sin(theta)*radius)
          normals.push(0,1,0)
          alpha.push(Math.round(255*(trail?amount*(1-t)**2:amount*.85)))
          if(i&&j){
            const k=(i-1)*width+j-1
            indices.push(k,k+width,k+1,k+1,k+width,k+width+1)
          }
        }
      }
      target.add(blur,{positions,normals,indices,exposure:alpha},origin)
    }
    sheet(deck,[x,38.29,z],68,0,TAU)
    sheet(prop,[0,0,0],9,0,-.38)
    sheet(prop,[0,0,0],9,Math.PI,-.38)
  }
  const rotors=[]
  for(const xSide of [-1,1])for(const zSide of [-1,1]){
    const x=xSide*45.8,z=zSide*42.2,hand=xSide*zSide
    const center=[x,0,z]
    const bodyEdge=(y,z)=>[xSide*14.42,y,z*zSide]
    assembly='arm web and wiring'
    // Twin load paths, open channel, narrow cable tray and strain relief.
    deck.strut(polymer,bodyEdge(21.41,12.62),[x,22.13,z],5.1,5.47)
    deck.strut(polymer,bodyEdge(20.34,26.31),[x,22.22,z],3.72,4.07)
    deck.strut(polymer,bodyEdge(18.01,13.65),[x,18.36,z],2.35,2.16)
    deck.strut(trim,bodyEdge(24.13,11.36),[x,24.86,z-zSide*1.4],.85,.61)
    deck.strut(dark,bodyEdge(24.04,13.62),[x,24.92,z+zSide*.46],2.01,.64)
    deck.strut(hand>0?wire:trim,bodyEdge(24.44,13.42),[x-xSide*3.18,25.13,z-zSide*2.35],.72,.65)
    deck.strut(dark,bodyEdge(24.42,14.41),[x-xSide*3.44,25.08,z-zSide*1.46],.6,.72)
    for(const t of [.17,.74]){
      const xx=xSide*(14.42+31.38*t),zz=zSide*(13.48+28.72*t)
      deck.strut(polymer,[xx-xSide*1.57,24.33+.72*t,zz+zSide*1.57],[xx+xSide*1.57,24.33+.72*t,zz-zSide*1.57],1.17,1.1)
    }
    assembly='feet and motor bases'
    // Undercut non-slip foot, retention band, mounting ribs, exposed
    // aluminium motor can, rolled lip and concentric drive shaft.
    deck.mould(dark,center,[[0,3.81],[.32,4.38],[1.9,4.56],[2.58,4.35]],1,28)
    deck.mould(polymer,center,[[2.42,4.41],[2.88,4.94],[13.59,5.21],[17.55,5.38],[19.55,6.08],[22.81,6.17],[25.88,6.31],[26.4,6],[27.11,5.83]],1,32)
    if(hand>0)deck.drum(trim,[x,5.75,z],5.11,1.46,false,28)
    deck.drum(trim,[x,17.65,z],5.69,.76,false,28)
    for(const a of [.26,1.98,3.4,5.12]){
      const xx=x+5.4*Math.sin(a),zz=z+5.4*Math.cos(a)
      deck.strut(polymer,[xx,12.56,zz],[xx,20.17,zz],1.04,1.03)
    }
    assembly='motor housing and shaft'
    deck.mould(alloy,center,[[26.71,4.2],[27.04,4.83],[27.65,4.97],[33.14,4.97],[33.6,4.86],[34.04,4.63],[34.19,4.28]],1,36)
    deck.drum(dark,[x,27.2,z],5.46,.74,false,28)
    deck.drum(trim,[x,32.41,z],5.02,.49,false,28)
    deck.drum(polymer,[x,34.42,z],4.18,.55,false,28)
    deck.drum(alloy,[x,34.83,z],2.75,.82,false,24)
    deck.drum(dark,[x,35.28,z],2.14,.52,false,24)
    deck.drum(alloy,[x,36.39,z],.93,2.85,false,18)
    deck.drum(alloy,[x,40.14,z],.77,.41,false,18)
    // The winding cap has a split ferrule, four vent slots and a pressed ring.
    for(let k=0;k<4;k++){
      const start=k*Math.PI/2
      deck.arc(dark,[x,34.43,z],start+.29,start+.84,3.07,3.77,.42,8)
      deck.arc(trim,[x,33.99,z],start+.02,start+.08,4.2,4.89,.24,3)
    }
    for(let k=0;k<3;k++)deck.arc(trim,[x,28.5+k*.23,z],0,TAU,4.88,5.01,.085,34)
    assembly='propeller guard and mount'
    // Guard with a shallow I section. The rim has a chamfer and a short
    // moulded clip on each end. Maintain original flight clearance.
    const theta=Math.atan2(xSide,zSide)
    const start=theta-1.21,end=theta+1.21
    deck.arc(polymer,[x,36.62,z],start,end,40.79,41.58,4.98,44)
    deck.arc(polymer,[x,36.48,z],start,end,39.71,41.76,.84,44)
    deck.arc(polymer,[x,41.29,z],start,end,39.83,41.9,.84,44)
    deck.arc(trim,[x,42.06,z],start,end,40.82,41.7,.17,44)
    for(const edge of [start,end-.031]){
      deck.arc(polymer,[x,36.58,z],edge,edge+.031,40.17,41.69,5.36,2)
    }
    // The cap, braces and clips form a removable guard subassembly.
    deck.arc(dark,[x,23.17,z],theta-2.05,theta+2.05,5.82,6.83,3.1,26)
    for(const d of [-.55,.55]){
      const a=theta+d
      const p=(r,y)=>[x+r*Math.sin(a),y,z+r*Math.cos(a)]
      deck.strut(polymer,p(4.86,24.85),p(34.65,32.82),2.12,2.58)
      deck.strut(polymer,p(33.21,32.2),p(40.95,38.46),2.25,2.56)
      deck.strut(polymer,p(7.32,24.01),p(33.91,31.21),.85,1.28)
      deck.arc(polymer,[x,36.51,z],a-.034,a+.034,39.73,41.35,4.98,3)
    }
    assembly='rotor hub and markings'
    const rotor=node('Rotor '+(rotors.length+1),hull)
    rotor.setLocalPosition(x,38.34,z)
    const prop=batch(rotor)
    prop.mould(polymer,[0,0,0],[[-1.91,1.65],[-1.64,2.51],[.94,2.63],[1.64,2.31],[1.81,1.73]],1,24)
    // Positive rotation about +Y is CCW from above. Mark the two
    // counterclockwise pairs with recessed grooves at the hub and sleeve.
    if(hand<0)for(const d of [-1,1]){
      prop.round(dark,[d*1.38,1.79,0],.73,.095,.43,.04)
      deck.arc(dark,[x,33.46,z],(d===1?0:Math.PI)-.075,(d===1?0:Math.PI)+.075,4.65,4.94,.47,4)
    }
    assembly='exposure proxy'
    exposure(prop,hand,x,z)
    assembly='twisted blades'
    // Swept airfoil. Width, axial twist and tip rake taper independently.
    const sections=[
      [1.36,1.67,0,1.08],[3.1,1.97,-.27,1.17],[5.24,2.41,-.48,1.21],
      [8.19,2.86,-.53,1.12],[12,3.32,-.41,1.06],[16.5,3.75,-.11,.95],
      [21,3.91,.38,.86],[26.45,3.89,.91,.71],[30,3.46,1.53,.58],
      [33.28,2.97,2.34,.44],[35,2.39,2.78,.37],[36.4,1.89,3.4,.29],
      [37.4,1.24,3.75,.21],[37.79,.65,3.9,.15],[37.92,.1,4,.05]
    ]
    const positions=[],indices=[]
    const section=[[-1,0],[-.87,.18],[-.56,.33],[-.17,.38],[.52,.29],[.86,.15],[1,0],[.62,-.13],[-.29,-.19],[-.83,-.14]]
    for(let i=0;i<sections.length;i++){
      const [r,w,c,twist]=sections[i]
      for(const [side,camber] of section){
        positions.push(r,side*twist+camber,hand*(c+w*side))
      }
      if(i)for(let j=0;j<section.length;j++){
        const k=(i-1)*section.length+j,l=(i-1)*section.length+(j+1)%section.length
        if(hand===1)indices.push(k,l,k+section.length,k+section.length,l,l+section.length)
        else indices.push(k,k+section.length,l,k+section.length,l+section.length,l)
      }
    }
    const wing={positions,indices,normals:pc.calculateNormals(positions,indices)}
    prop.add(blades,wing)
    prop.add(blades,wing,[0,0,0],new Quat().setFromEulerAngles(0,180,0))
    prop.build()
    rotors.push({rotor,hand,angle:[8,72,18,-54][rotors.length],xSide,zSide})
  }
  deck.build()
  let power=0,tilt=0,bank=0,previousFacing,previousSpeed=0,clock=0
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
  const smooth=x=>x*x*(3-2*x)
  let posePitch=0,poseRoll=0,poseYaw=0,previousAltitude=0,previousLateral=0,climb=0,verticalLoad=0
  function update({dt=0,facing=0,speed=0,lateral=0,altitude=0}={}){
    const step=clamp(dt,0,.1)
    clock+=step
    const flying=altitude>.0001
    const throttle=flying?1:0
    const response=step===0?1:1-Math.exp(-step*11)
    power+=(throttle-power)*(step===0?1:1-Math.exp(-step*(throttle?12:7)))
    const turn=previousFacing===undefined?0:facing-previousFacing
    const yawRate=Math.atan2(Math.sin(turn),Math.cos(turn))/Math.max(.001,step)
    const accel=(speed-previousSpeed)/Math.max(.001,step)-lateral*yawRate
    const lateralAccel=(lateral-previousLateral)/Math.max(.001,step)+speed*yawRate
    const vz=step?(altitude-previousAltitude)/step:0
    verticalLoad+=response*(clamp((vz-climb)/Math.max(step,.001)/9.81,-.28,.48)-verticalLoad)
    previousFacing=facing;previousSpeed=speed;previousAltitude=altitude;previousLateral=lateral;climb=vz
    const lift=flying?clamp(altitude/.07,0,1):0
    // Approximate coordinated forward tilt and bank from observed acceleration,
    // using a modest quadratic drag cue. The application owns translation.
    const pitchError=clamp(Math.atan2(accel+.34*speed*Math.abs(speed),9.81)/rad,-22,22)-tilt
    const rollError=clamp(-Math.atan2(lateralAccel+.34*lateral*Math.abs(lateral),9.81)/rad,-22,22)-bank
    tilt+=pitchError*response
    bank+=rollError*response
    const pitch=tilt+Math.sin(clock*3.65)*.47,roll=bank+Math.cos(clock*2.56)*.49
    const yaw=Math.sin(clock*1.27)*.48,heave=.0018*Math.sin(clock*3.8)+.0008*Math.sin(clock*5.7)
    const lateralOffset=0
    // Rotate about the centre of mass. The parent stays at the floor reference.
    const pivot=.023
    posePitch=pitch*lift
    poseYaw=yaw*lift
    poseRoll=roll*lift
    root.setLocalPosition(lateralOffset*lift,pivot+heave*lift,0)
    root.setLocalEulerAngles(posePitch,poseYaw,poseRoll)
    hull.setLocalPosition(0,-pivot,0)
    for(let i=0;i<rotors.length;i++){
      const r=rotors[i]
      // Exposure-compressed visual rate avoids a strobe at common refresh
      // rates. Opposite pairs respond together under a change of heading.
      const torque=clamp(yawRate*19,-93,93)*r.hand
      // r × (0,F,0) = (-z F,0,x F). A nose-down request about +X
      // increases rear loading. Vanishing attitude error removes differential
      // thrust. Normalize by the vertical projection under sustained tilt.
      const loading=clamp((-pitchError*r.zSide+rollError*r.xSide)*4,-92,92)*lift
      const collective=(1+verticalLoad)/(Math.cos(posePitch*rad)*Math.cos(poseRoll*rad))
      r.load=power*power*Math.max(0,collective+(torque+loading)/690)
      r.rate=-r.hand*Math.sqrt(r.load)*(1373+Math.sin(clock*6+i)*19)
      r.angle=(r.angle+step*r.rate)%360
      r.rotor.setLocalEulerAngles(0,r.angle,0)
    }
    if(Math.abs(power-throttle)<.001)power=throttle
    const opacity=.998-.852*smooth(power),exposureOpacity=power*.73
    // Finish the fade exactly. An epsilon test alone can leave visible
    // translucent discs over the powered-down aircraft after landing.
    if(Math.abs(blades.opacity-opacity)>.005||Math.abs(blur.opacity-exposureOpacity)>.01||
        (power===throttle&&blur.opacity!==exposureOpacity)){
      blades.opacity=opacity
      blur.opacity=exposureOpacity
      blades.update()
      blur.update()
    }
    // A low-duty beacon keeps the tiny indicator readable in bright scenes.
    const intensity=.86+power*.68+1.19*Math.max(0,Math.cos(clock*4.9))**4
    if(Math.abs(led.emissiveIntensity-intensity)>.065){
      led.emissiveIntensity=intensity
      led.update()
    }
  }
  update()
  root.once('destroy',()=>{for(const m of materials)m.destroy();grain.destroy();brushing.destroy();print.destroy()})
  const inspect=()=>({pitchDeg:posePitch,rollDeg:poseRoll,yawOffsetDeg:poseYaw,
    visualRotorPower:power,bladeAnglesDeg:rotors.map(r=>r.angle),
    degreesPerSecond:rotors.map(r=>r.rate),relativeLoad:rotors.map(r=>r.load),
    padLocal:rotors.map(r=>[r.xSide*.0458,0,r.zSide*.0422])})
  return {root,update,inspect}
}
