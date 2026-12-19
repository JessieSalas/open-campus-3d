import {swingStep} from './plant.mjs'
// Original Spot study. All dimensions are metres. Local +Z is the nose,
// +Y is up. The simulation owns displacement and world heading.
export function makeSpot({pc,app,parent,layer,catalog}){
  const {cos,sin,PI,hypot,sqrt,abs,max,min}=Math, turn=PI*2
  const clamp=t=>min(1,max(0,t)), smooth=t=>(t=clamp(t),t*t*(3-2*t))
  const {Vec3,Quat,Mat4}=pc
  const entity=(name,owner)=>{
    const e=new pc.Entity(name,app)
    owner.addChild(e)
    return e
  }
  const root=entity('Spot',parent)
  const body=entity('Chassis',root)
  const yellow=0xf6b714,amber=0xd4930b,canary=0xffcd28,graphite=0x3e4246
  const carbon=0x26292d,rubber=0x141619,glass=0x101923,silver=0xa3abb0
  const trim=0x676d71,bushing=0x33383d,steel=0x787d82,ceramic=0x524f48
  const dark=0x0c0f12,lens=0x152842,coating=0x1a1d21
  // A small shared wear tile sticks to each moving part. RGB modulates
  // albedo and A softens reflections at scratches and dust specks.
  const grain=new pc.Texture(app.graphicsDevice,{
    name:'Spot | powder coat',width:256,height:256,format:pc.PIXELFORMAT_RGBA8,
    mipmaps:true,anisotropy:4,addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT
  })
  const film=grain.lock()
  let seed=0x75880
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(let i=0;i<film.length;i+=4){
    const dust=rand()<.005
    const luminance=dust?186+rand()*50:245+rand()*10
    film[i]=film[i+1]=film[i+2]=luminance
    film[i+3]=dust?105:223+rand()*32
  }
  for(let j=0;j<52;j++){
    const x=rand()*256,y=rand()*256,sweep=rand()*turn,len=2+rand()*16
    for(let d=0;d<len;d++){
      const i=4*(((x+d*cos(sweep))&255)+256*((y+d*sin(sweep))&255))
      film[i]=film[i+1]=film[i+2]=224+rand()*24
      film[i+3]=140+rand()*42
    }
  }
  grain.unlock()
  // The second UV set indexes metalness independently from the gloss
  // carried by vertex alpha. A link remains a single draw call.
  const alloy=new pc.Texture(app.graphicsDevice,{
    name:'Spot | metalness',width:8,height:1,format:pc.PIXELFORMAT_RGBA8,
    mipmaps:false,minFilter:pc.FILTER_NEAREST,magFilter:pc.FILTER_NEAREST
  })
  const swatch=alloy.lock()
  for(let i=0;i<8;i++)swatch.fill(Math.round(i*255/7),4*i,4*i+4)
  alloy.unlock()
  const finishes=new Map([
    [yellow,[0,.56]],[amber,[0,.46]],[canary,[0,.55]],[graphite,[1,.47]],
    [carbon,[0,.40]],[rubber,[0,.22]],[glass,[0,.93]],[silver,[6,.71]],
    [trim,[4,.56]],[bushing,[1,.37]],[steel,[6,.62]],[ceramic,[1,.41]],
    [dark,[0,.29]],[lens,[1,.97]],[coating,[3,.58]]
  ])
  const standard=[0,.55]
  const paint=new pc.StandardMaterial()
  paint.name='Spot | composite, coated aluminium and elastomer'
  paint.vertexColorGamma=true
  paint.diffuseVertexColor=true
  paint.diffuseMap=grain
  paint.useMetalness=true
  paint.metalness=1
  paint.metalnessMap=alloy
  paint.metalnessMapUv=1
  paint.gloss=1
  paint.glossVertexColor=true
  paint.glossVertexColorChannel='a'
  paint.glossMap=grain
  paint.glossMapChannel='a'
  // A fine clear coat on painted surfaces. Keep elastomer matte by reusing
  // the local gloss texture as a reflectance mask.
  paint.clearCoat=.13
  paint.clearCoatGloss=.58
  paint.clearCoatVertexColor=true
  paint.clearCoatVertexColorChannel='a'
  paint.update()
  const lights=new pc.StandardMaterial()
  lights.name='Spot | camera status'
  lights.vertexColorGamma=true
  lights.useLighting=false
  lights.emissiveVertexColor=true
  lights.emissive=new pc.Color(1,1,1)
  lights.emissiveIntensity=1.2
  lights.update()
  root.once('destroy',()=>{
    paint.destroy();lights.destroy();grain.destroy();alloy.destroy()
  })

  // One batch per rigid link. Loft successive rounded sections along a
  // principal axis. Every cross section is wound CCW towards its positive end.
  let assembly="Chassis"
  function batch(owner,material=paint){
    const xyz=[],colors=[],indices=[],uvs=[],uvs1=[]
    const originU=rand(),originV=rand()
    function vertex(x,y,z,color){
      xyz.push(x,y,z)
      const [metal,gloss]=finishes.get(color)||standard
      colors.push(color>>16,(color>>8)&255,color&255,Math.round(255*gloss))
      uvs.push(originU+(x+.79*z-.29*y)*5.4,originV+(y-.52*z+.17*x)*5.4)
      uvs1.push((metal+.5)/8,.5)
    }
    // Sections are [axis position, U, V, half width, half height, corner radius].
    function loft(axis,color,sections,n=3){
      const count=4*(n+1)
      const start=xyz.length/3,first=indices.length
      for(let row=0;row<sections.length;row++){
        const [w,u,v,a,b,r]=sections[row]
        // Retain a tiny flat between quadrants even on round caps to
        // avoid degenerate indices or alternating black seam normals.
        const radius=min(r,a*.999,b*.999)
        const off=start+count*row
        for(let q=0;q<4;q++)for(let j=0;j<=n;j++){
          const angle=(q+j/n)*PI/2
          const i=u+radius*cos(angle)+(q===1||q===2?-1:1)*(a-radius)
          const k=v+radius*sin(angle)+(q<2?1:-1)*(b-radius)
          if(axis==='x')vertex(w,i,k,color)
          if(axis==='y')vertex(k,w,i,color)
          if(axis==='z')vertex(i,k,w,color)
        }
        for(let i=0;i<count;i++){
          const h=off+i,k=off+(i+1)%count
          if(row)indices.push(h-count,k-count,k,k,h,h-count)
        }
      }
      for(const end of [0,1]){
        const [w,u,v]=sections[end?sections.length-1:0]
        const s=start+(end?sections.length-1:0)*count
        const v0=xyz.length/3
        if(axis==='x')vertex(w,u,v,color)
        if(axis==='y')vertex(v,w,u,color)
        if(axis==='z')vertex(u,v,w,color)
        // Split the cap so wide planes and bezels stay crisp.
        for(let i=0;i<count;i++){
          const t=(s+i)*3
          vertex(xyz[t],xyz[t+1],xyz[t+2],color)
          const h=v0+i+1,k=v0+(i+1)%count+1
          if(end)indices.push(v0,h,k)
          else indices.push(v0,k,h)
        }
      }
      catalog?.({node:owner,material:material.name,assembly,paint:'#'+color.toString(16).padStart(6,'0'),
        start,count:xyz.length/3-start,first,indices:indices.length-first})
    }
    function panel(axis,c,x,y,z,dx,dy,dz,r,bevel=0,n=2){
      let [w,u,v,h,a,b]=axis==='x'?[x,y,z,dx/2,dy/2,dz/2]:
        axis==='y'?[y,z,x,dy/2,dz/2,dx/2]:[z,x,y,dz/2,dx/2,dy/2]
      const d=min(bevel,h*.85,a*.8,b*.8)
      const rim=s=>[w+h*s,u,v,a-d,b-d,max(.0002,r-d)]
      const wall=s=>[w+(h-d)*s,u,v,a,b,r]
      loft(axis,c,d?[rim(-1),wall(-1),wall(1),rim(1)]:[wall(-1),wall(1)],n)
    }
    function disc(axis,c,x,y,z,r,length,edge=0,n=4){
      const d=r*2
      panel(axis,c,x,y,z,axis==='x'?length:d,axis==='y'?length:d,axis==='z'?length:d,r,edge,n)
    }
    function finish(){
      const normals=pc.calculateNormals(xyz,indices)
      if(material===paint){
        // Bake mild occlusion on undersides and at the narrow gap between
        // the shoulder and the central housing, in local link coordinates.
        for(let j=0,i=0;j<xyz.length;j+=3,i+=4){
          let ao=1-.09*max(0,-normals[j+1])
          if(owner===body){
            ao-=.10*clamp((.16-abs(abs(xyz[j+2])-.30))/.08)*clamp((abs(xyz[j])-.105)/.04)
          }
          for(let c=0;c<3;c++)colors[i+c]=Math.round(colors[i+c]*ao)
        }
      }
      const mesh=pc.createMesh(app.graphicsDevice,xyz,{normals,indices,colors,uvs,uvs1})
      const instance=new pc.MeshInstance(mesh,material,owner)
      instance.castShadow=false
      if(owner.render)owner.render.meshInstances=[...owner.render.meshInstances,instance]
      else owner.addComponent('render',{layers:[layer.id],meshInstances:[instance],castShadows:false})
    }
    return {panel,loft,disc,finish}
  }

  // The yellow saddle covers the battery tray. The cameras and payload
  // connections are separate dark recessed castings within that saddle.
  {
    const {panel,loft,disc,finish}=batch(body)
    const led=batch(entity('Indicators',body),lights)
    function fastener(axis,x,y,z,r=.0032){
      disc(axis,steel,x,y,z,r,.002,.00035,2)
      const side=axis==='x'?Math.sign(x):axis==='z'?Math.sign(z):1
      disc(axis,dark,x+Number(axis==='x')*side*.001,y+Number(axis==='y')*side*.001,
        z+Number(axis==='z')*side*.001,r*.47,.0006,0,1)
    }
    function optic(x,y,z,r){
      const d=Math.sign(z)
      disc('z',bushing,x,y,z,r,.003,.001,5)
      disc('z',dark,x,y,z+d*.0017,r*.83,.0024,.0006,4)
      disc('z',lens,x,y,z+d*.003,r*.57,.0018,.0004,4)
      disc('z',glass,x,y,z+d*.004,r*.4,.001,0,4)
      disc('z',0x5e7288,x-r*.24,y+r*.23,z+d*.0046,r*.15,.0004,0,2)
      disc('z',0x9fb8c1,x-r*.32,y+r*.22,z+d*.0049,r*.056,.0002,0,1)
    }
    assembly='lower hull and battery skid'
    panel('z',carbon,0,-.028,0,.242,.152,.961,.046,.021,4)
    panel('y',bushing,0,-.098,0,.221,.026,.448,.022,.006)
    panel('y',carbon,0,-.113,0,.186,.009,.407,.027,.003)
    for(const sign of [-1,1]){
      panel('y',rubber,.094*sign,-.117,0,.024,.016,.34,.011,.005)
      for(let j=0;j<6;j++)panel('y',dark,.05*sign,-.118,.102+j*.012,.058,.004,.004,.002)
    }
    assembly='saddle'
    loft('z',yellow,[
      [-.51,0,.003,.108,.076,.032],[-.496,0,.001,.124,.088,.039],
      [-.442,0,.001,.132,.094,.040],[-.372,0,0,.133,.096,.041],
      [-.29,0,0,.133,.096,.041],[.29,0,0,.133,.096,.041],
      [.382,0,0,.133,.096,.041],[.471,0,.002,.131,.091,.039],
      [.493,0,.005,.121,.085,.037],[.506,0,.006,.112,.076,.032]
    ],6)
    assembly='payload deck and connectors'
    // Pair of slotted metallic rails, centred 166 mm apart.
    panel('y',amber,0,.095,0,.202,.004,.571,.013,.001)
    panel('y',yellow,0,.096,0,.198,.005,.568,.012,.001)
    for(const z of [-.151,.151]){
      panel('y',amber,0,.0985,z,.101,.004,.125,.018,.001)
      panel('y',carbon,0,.101,z,.096,.005,.119,.016,.002)
      panel('y',graphite,0,.104,z,.081,.005,.105,.013,.002)
      panel('y',rubber,0,.106,z,.069,.004,.087,.012,.001)
      panel('y',bushing,0,.109,z,.047,.005,.069,.01,.001)
      for(let i=-2;i<3;i++)panel('y',carbon,0,.111,z+i*.010,.032,.002,.005,.002)
      for(const d of [-1,1])for(const e of [-1,1])fastener('y',.037*d,.103,z+.048*e)
    }
    for(const sign of [-1,1]){
      assembly='payload rails'
      const x=.083*sign
      panel('y',carbon,x,.099,0,.029,.004,.544,.005,.001)
      panel('y',steel,x,.102,0,.023,.008,.538,.003,.0015)
      panel('y',coating,x,.106,0,.015,.003,.528,.002,.001)
      panel('y',dark,x,.107,0,.006,.002,.523,.002)
      for(const z of [-.25,-.167,-.083,0,.083,.167,.25]){
        disc('y',graphite,x,.1076,z,.006,.002,.0005,2)
        fastener('y',x,.1084,z,.0039)
      }
      assembly='service covers'
      // Sculpted service covers at the ends, with split clamshell seams.
      panel('y',amber,0,.094,.356*sign,.156,.005,.118,.021,.002)
      panel('y',yellow,0,.095,.356*sign,.152,.006,.114,.021,.002)
      for(const j of [-1,1])for(const dir of [-1,1])fastener('y',dir*.066,.098,.356*sign+j*.037)
      assembly='side sensor cluster'
      const side=sign*.135
      panel('x',amber,side,-.013,0,.011,.137,.247,.053,.005,4)
      panel('x',carbon,.140*sign,-.013,0,.011,.131,.237,.049,.005,5)
      panel('x',graphite,.146*sign,-.014,0,.009,.116,.215,.045,.004,4)
      panel('x',rubber,.15*sign,-.012,0,.004,.071,.166,.023,.001)
      panel('x',glass,.153*sign,-.012,0,.005,.053,.149,.02,.002)
      for(const j of [-1,1]){
        assembly='side optics and grille'
        disc('x',trim,.156*sign,-.011,.048*j,.015,.005,.001)
        disc('x',carbon,.159*sign,-.011,.048*j,.013,.003)
        disc('x',lens,.161*sign,-.011,.048*j,.008,.002)
        disc('x',0x627e91,.162*sign,-.008,.048*j+.003,.0025,.001,0,2)
        for(let k=0;k<5;k++)panel('x',rubber,.15*sign,-.012,(.089+.005*k)*j,.003,.045,.002,.001,0,1)
        for(const y of [-.055,.027])fastener('x',.151*sign,y,j*.078)
        assembly='hip bearing and dust seal'
        // Two-section pivot with bearing and dust seal.
        panel('x',coating,.128*sign,-.002,.291*j,.022,.168,.238,.068,.008,4)
        disc('x',carbon,.141*sign,0,.3*j,.09,.038,.006,6)
        disc('x',bushing,.157*sign,0,.30*j,.084,.009,.003,6)
        disc('x',steel,.163*sign,0,.30*j,.075,.006,.001,6)
        disc('x',dark,.165*sign,0,.30*j,.069,.01,.002,6)
        panel('x',carbon,.13*sign,-.022,.427*j,.021,.069,.119,.021,.006)
        panel('x',bushing,.139*sign,-.022,.436*j,.009,.041,.080,.015,.004)
        for(let k=-1;k<=1;k++)panel('x',coating,.144*sign,-.022,.436*j+k*.016,.004,.03,.004,.002)
      }
      assembly='side optical insert'
      // Concentric optical insert between the two side apertures. Its
      // geometry is an inferred fitting. No depth image is synthesized.
      disc('x',bushing,.156*sign,-.011,0,.013,.004,.001)
      disc('x',glass,.158*sign,-.011,0,.0108,.002,.0004)
      disc('x',lens,.159*sign,-.011,0,.0078,.0016,.0004)
      disc('x',0x618399,.16*sign,-.007,.003,.0017,.0005,0,2)
      for(const d of [-1,1])for(let i=0;i<6;i++){
        const z=d*(.202+.013*i)
        panel('y',graphite,.018*sign,.0964,z,.019,.002,.0025,.0008,.00045,1)
      }
      assembly='nose optics and end indicators'
      // Front stereo camera modules, outer vertical status strips and
      // recessed center grille. Photo references are listed in SPOT_MODEL.
      const xEye=.063*sign
      panel('z',carbon,xEye,.001,.501,.107,.155,.068,.042,.011,5)
      panel('z',bushing,xEye,.001,.535,.097,.145,.012,.036,.004,6)
      panel('z',coating,xEye,.003,.541,.081,.129,.009,.033,.003,6)
      panel('z',glass,xEye,.009,.546,.063,.101,.003,.028,.0015,6)
      for(const yy of [.032,-.013])optic(xEye,yy,.548,.020)
      disc('z',dark,xEye,-.048,.546,.007,.002,0,3)
      panel('z',rubber,.121*sign,.001,.504,.024,.117,.044,.012,.009,4)
      led.panel('z',0xb1fbbc,.121*sign,.005,.528,.007,.084,.005,.003,.001,3)
      panel('z',carbon,.117*sign,.001,-.505,.032,.132,.057,.014,.007,4)
      panel('z',coating,.117*sign,.005,-.533,.015,.112,.008,.007,.002)
      led.panel('z',0xbdf9b6,.117*sign,.005,-.538,.006,.092,.003,.003,.001)
      for(let i=-3;i<=3;i++){
        panel('z',trim,.121*sign,.005+i*.011,.5305,.008,.001,.0006,.0002,0,1)
        panel('z',trim,.117*sign,.005+i*.012,-.5395,.007,.001,.0006,.0002,0,1)
      }
      assembly='lifting straps'
      // Folded carry webbing with edge stitching and two mounting tabs.
      for(const x of [-.050,.050]){
        panel('y',amber,x,.098,.363*sign,.031,.004,.046,.008,.001)
        panel('y',coating,x,.100,.363*sign,.027,.004,.042,.006,.001)
        fastener('y',x,.103,.377*sign)
      }
      loft('x',carbon,[
        [-.06,.104,.354*sign,.002,.012,.002],
        [-.04,.105,.354*sign,.004,.013,.003],
        [-.03,.111,.354*sign,.004,.013,.003],
        [.03,.111,.354*sign,.004,.013,.003],
        [.04,.105,.354*sign,.004,.013,.003],
        [.06,.104,.354*sign,.002,.012,.002]
      ],2)
      for(const d of [-1,1])panel('y',ceramic,0,.115,(.354+d*.009)*sign,.060,.001,.001,.0005,0,1)
      // Narrow mould split between the painted chassis and the end cap.
      panel('y',amber,0,.095,.427*sign,.180,.0018,.002,.001,0,1)
    }
    assembly='nose grille'
    panel('z',dark,0,0,.504,.051,.139,.055,.016,.008)
    for(let k=-4;k<=4;k++)panel('z',graphite,0,.0115*k,.533,.033,.003,.004,.001)
    assembly='top mounts and webbing'
    // Laminated chassis end, joint gasket and microgrooves on the cable cover.
    for(const sign of [-1,1]){
      for(let k=-7;k<=7;k++){
        panel('y',graphite, .004*k,.1162,.352*sign,.0009,.0011,.015,.00035,0,1)
      }
      for(const rail of [-1,1]){
        panel('y',carbon,rail*.075,.096,sign*.38,.011,.004,.043,.002,.001,2)
        fastener('y',rail*.075,.099,sign*.38,.0033)
      }
    }
    assembly='rear optics and ports'
    // Rear panel. Three optics, two recessed sockets, twin buttons and
    // the ridged elastomer power-port cover identify the trailing end.
    panel('z',coating,0,-.004,-.512,.212,.165,.052,.036,.012,5)
    panel('z',graphite,0,-.004,-.537,.199,.152,.011,.029,.004,5)
    panel('z',dark,0,.035,-.542,.17,.056,.008,.024,.003,6)
    panel('z',glass,0,.035,-.546,.159,.047,.005,.02,.001,5)
    for(const x of [-.055,0,.055])optic(x,.035,-.549,.018)
    for(const x of [-.063,.063]){
      disc('z',dark,x,-.032,-.544,.029,.011,.003)
      disc('z',bushing,x,-.032,-.551,.024,.008,.002)
      if(x<0){
        disc('z',coating,x,-.032,-.556,.019,.004,.001)
        disc('z',carbon,x,-.032,-.559,.013,.005,.001)
        panel('z',trim,x,-.032,-.561,.012,.003,.003,.001)
      }else{
        disc('z',steel,x,-.032,-.556,.02,.004,.001)
        disc('z',dark,x,-.032,-.558,.017,.004,.001)
        for(let i=-1;i<=1;i++)panel('z',trim,x+i*.004,-.032,-.560,.002,.014,.003,.001)
      }
      for(const y of [-.021,-.049]){
        disc('z',dark,x*.35,y,-.544,.012,.005,.001)
        disc('z',silver,x*.35,y,-.548,.009,.004,.001)
        disc('z',carbon,x*.35,y,-.551,.007,.003)
        if((x<0)===(y<-.035))led.disc('z',0xafedab,x*.35,y,-.553,.0025,.001,0,2)
      }
      for(const y of [-.061,.054])fastener('z',x*1.34,y,-.543)
    }
    assembly='power display'
    panel('y',carbon,0,.098,0,.078,.002,.052,.006)
    for(let k=-2;k<=2;k++)led.panel('y',0xa8f390,.011*k,.099,0,.006,.002,.021,.001)
    finish()
    led.finish()
  }
  const upper=.293, lower=.298, hipX=.197, hipZ=.30, base=.495, pad=.032
  const legs=[]
  // Pivoted links are modelled pointing down their local -Y axes.
  for(const end of [1,-1])for(const side of [1,-1]){
    const id=(end===1?'Front ':'Rear ')+(side===1?'left':'right')
    const pivot=entity(id+' abduction',body)
    pivot.setLocalPosition(side*hipX,0,end*hipZ)
    const thigh=entity(id+' upper',pivot)
    const shin=entity(id+' lower',thigh)
    shin.setLocalPosition(0,-upper,0)
    const toe=entity(id+' toe',root)
    const u=batch(thigh),l=batch(shin),p=batch(toe)
    assembly='abduction cover and hip motor'
    // Yellow shoulder bell over the rotating motor, separated from the
    // chassis by a narrow black seal and a stainless bearing carrier.
    u.disc('x',carbon,-.032*side,0,0,.082,.027,.004,7)
    u.disc('x',bushing,-.02*side,0,0,.081,.005,.001,6)
    u.disc('x',yellow,.009*side,0,0,.081,.069,.008,8)
    u.disc('x',amber,.027*side,0,0,.0815,.002,0,7)
    assembly='thigh shell'
    u.loft('y',yellow,[
      [-upper+.004,-.002,.006*side,.036,.025,.016],
      [-upper+.045,.001,.004*side,.045,.029,.021],
      [-.184,.008,.003*side,.055,.034,.024],
      [-.137,.011,.002*side,.061,.038,.028],
      [-.102,.009,.001*side,.069,.041,.03],
      [-.066,.004,0,.076,.043,.031],
      [-.014,0,0,.078,.042,.031],
      [.024,0,0,.067,.04,.025]
    ],5)
    assembly='rotating hub and fasteners'
    u.disc('x',amber,.043*side,0,0,.070,.005,.001,6)
    u.disc('x',yellow,.045*side,0,0,.068,.007,.002,7)
    u.disc('x',graphite,.0485*side,0,0,.052,.0015,0,7)
    u.disc('x',yellow,.0495*side,0,0,.0504,.003,.001,8)
    u.disc('x',amber,.051*side,0,0,.018,.002,0,5)
    u.disc('x',canary,.052*side,0,0,.016,.002,.0007)
    for(let j=0;j<6;j++){
      const y=.058*cos(j*turn/6),z=.058*sin(j*turn/6)
      u.disc('x',amber,.0485*side,y,z,.005,.001,0,2)
      u.disc('x',steel,.0495*side,y,z,.0036,.002,.0006,2)
      u.disc('x',dark,.0506*side,y,z,.0017,.0005,0,1)
    }
    assembly='seam and inspection cover'
    // A split mould line follows the outer tapered panel and runs down
    // to the recessed inspection screw just above the knee.
    const profile=[
      [-.244,.002,.032,.024],[-.188,.008,.036,.033],
      [-.14,.011,.039,.038],[-.083,.007,.042,.049]
    ]
    for(const sign of [-1,1]){
      u.loft('y',amber,profile.map(([y,z,x,w])=>[y,z+sign*w,(x-.0015)*side,.0012,.0013,.0008]),1)
    }
    u.disc('x',amber,.033*side,-.233,0,.006,.003,.001,3)
    u.disc('x',coating,.035*side,-.233,0,.004,.002,.0006,2)
    u.panel('x',amber,.041*side,-.127,.012,.002,.026,.041,.005,.0007)
    u.panel('x',carbon,.042*side,-.127,.012,.002,.022,.037,.003,.0006)
    for(let j=-1;j<=1;j++)u.panel('x',trim,.043*side,-.127+.005*j,.012,.001,.002,.026,.001,0,1)
    assembly='knee box, cap and fasteners'
    u.disc('x',coating,0,-upper,0,.042,.062,.004,6)
    u.disc('x',yellow,.025*side,-upper,0,.038,.024,.004,6)
    u.disc('x',amber,.037*side,-upper,0,.030,.002,0,6)
    u.disc('x',yellow,.038*side,-upper,0,.028,.003,.001,6)
    u.disc('x',coating,.039*side,-upper,0,.012,.005,.001)
    u.disc('x',steel,.042*side,-upper,0,.007,.003,.0005,3)
    u.disc('x',dark,.044*side,-upper,0,.003,.001,0,1)
    // A recessed scalloped retainer around the knee bearing.
    for(let k=0;k<6;k++){
      const a=k*turn/6,y=-upper+.022*sin(a),z=.022*cos(a)
      u.disc('x',amber,.0395*side,y,z,.0029,.001,0,2)
      u.disc('x',coating,.0402*side,y,z,.00175,.001,.0002,2)
    }
    assembly='shank'
    // Chamfered lower link with inboard spine, relieved outer face and
    // flared rubber cuff. The tread contacts local y=-pad.
    l.loft('y',graphite,[
      [-lower,0,0,.013,.012,.011],[-lower+.025,.002,0,.016,.014,.013],
      [-.187,.013,-.010*side,.022,.014,.011],
      [-.110,.019,-.020*side,.026,.015,.011],
      [-.042,.016,-.03*side,.029,.019,.014],[0,0,-.03*side,.026,.019,.016]
    ],4)
    l.loft('y',coating,[
      [-.261,.003,.013*side,.005,.002,.0015],
      [-.187,.013,.004*side,.010,.002,.0015],
      [-.11,.019,-.005*side,.014,.002,.0015],
      [-.042,.016,-.011*side,.015,.002,.0015]
    ],2)
    assembly='knee bearing'
    l.disc('x',carbon,-.032*side,0,0,.034,.037,.006,5)
    l.disc('x',bushing,-.051*side,0,0,.026,.005,.001,4)
    l.disc('x',steel,-.054*side,0,0,.009,.004,.0008,3)
    assembly='distal cuff'
    l.disc('y',carbon,0,-lower+.032,0,.019,.033,.003)
    l.disc('y',trim,0,-lower+.043,0,.0195,.005,.001)
    for(let j=0;j<3;j++)l.disc('y',rubber,0,-lower+.025+j*.006,0,.02,.003,.001,2)
    assembly='paw and tread'
    p.loft('y',rubber,[
      [-pad,0,0,.018,.018,.018],[-.029,0,0,.024,.024,.024],
      [-.021,0,0,.029,.029,.029],[-.009,0,0,.032,.032,.032],
      [.003,0,0,.032,.032,.032],[.015,0,0,.028,.028,.028],
      [.020,0,0,.024,.024,.024]
    ],5)
    p.disc('y',bushing,0,.015,0,.028,.014,.002)
    p.disc('y',carbon,0,.023,0,.022,.004,.001,3)
    for(let j=0;j<3;j++)p.disc('y',carbon,0,-.017+j*.009,0,j===0?.031:.0325,.004,.001,3)
    u.finish();l.finish();p.finish()
    legs.push({side,end,pivot,thigh,shin,toe,x:side*.216,z:end*hipZ,y:pad,
      id:(end>0?'f':'h')+(side>0?'l':'r'),
      hip:new Vec3(side*hipX,0,end*hipZ),group:side===end?0:.5})
  }

  // Exact two-link IK. Abduction rotates each leg's flexion plane about Z,
  // then the law of cosines places the knee behind the hip-to-toe line.
  const localBody=new Mat4(),bodyLocal=new Mat4(),target=new Vec3(),unit=new Vec3(1,1,1)
  const angle=new Quat(),degrees=180/PI
  function solve(leg){
    // Solve in the rotating chassis frame. Body roll and pitch no longer
    // cause the abduction bearing and the thigh to rotate independently.
    bodyLocal.transformPoint(target.set(leg.x,leg.y,leg.z),target)
    const hip=leg.hip
    const dx=target.x-hip.x,dy=target.y-hip.y,dz=target.z-hip.z
    const q=max(.00001,hypot(dx,dy))
    const d=hypot(q,dz),reach=min(d,sqrt(upper*upper+lower*lower+2*upper*lower*cos(14*PI/180)))
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach)
    const h=sqrt(max(0,upper*upper-along*along))
    const drop=(along*q+h*dz)/d, rear=(along*dz-h*q)/d
    leg.roll=Math.atan2(dx,-dy)
    leg.flexion=Math.atan2(-rear,drop)
    const shinPitch=Math.atan2(rear-dz*reach/d,q*reach/d-drop)
    leg.bend=shinPitch-leg.flexion
    leg.pivot.setLocalEulerAngles(0,0,leg.roll*degrees)
    leg.thigh.setLocalEulerAngles(leg.flexion*degrees,0,0)
    leg.shin.setLocalEulerAngles(leg.bend*degrees,0,0)
    target.set(hip.x+dx*reach/d,hip.y+dy*reach/d,hip.z+dz*reach/d)
    leg.toe.setLocalPosition(localBody.transformPoint(target,target))
  }

  // Integrate signed chassis displacement. Two pairs of feet alternate.
  let lastHeading,clock=0,gait=0,wasStepping=false
  function update({dt=0,facing=0,speed=0,lateral=0,travelX=lateral*dt,travelZ=speed*dt}={}){
    clock+=dt
    const delta=facing-(lastHeading??facing)
    lastHeading=facing
    const yaw=Math.atan2(sin(delta),cos(delta))
    const ds=travelZ
    const v=speed,w=dt>0?yaw/dt:0
    const moving=hypot(v,lateral)+.375*abs(w)
    const stepping=moving>.013&&dt>0
    const cadence=1+1.08*moving,stance=.56
    const increment=stepping?dt*cadence:0
    // A completed stop has two planted feet or pairs. Never resume halfway
    // through an old swing, which would teleport the first unweighted foot.
    if(stepping&&!wasStepping&&legs.every(l=>!l.park))gait=.056
    gait=(gait+increment)%1
    const intensity=clamp(moving/.65)
    const x=.012*intensity*sin(turn*gait),z=0
    const y=base+.001*sin(clock*2.7)+.010*intensity*sin(turn*2*gait)
    const pitch=.18*cos(clock*2.7)+1.05*intensity*sin(turn*2*gait)
    const roll=1.65*intensity*cos(turn*gait),pan=0
    body.setLocalPosition(x,y,z)
    angle.setFromEulerAngles(pitch,pan,roll)
    body.setLocalRotation(angle)
    localBody.setTRS(body.getLocalPosition(),angle,unit)
    bodyLocal.copy(localBody).invert()

    // Rotate and translate the previous contacts into the new body frame.
    // During support the foot remains fixed in world space. The opposite
    // diagonal pair follows a smooth swing towards the next predicted plant.
    const c=cos(yaw),s=sin(yaw)
    for(const leg of legs){
      const tx=leg.side*.216,tz=leg.end*hipZ
      const beat=(gait+leg.group)%1
      if(stepping){
        leg.park=null
        const oldX=leg.x,oldZ=leg.z
        leg.x=oldX*c-oldZ*s-travelX
        leg.z=oldX*s+oldZ*c-ds
        if(beat>stance||beat<increment){
          const flight=beat>stance?(beat-stance)/(1-stance):1
          const weight=swingStep(beat,stance,increment)
          // Subtract time already spent on the ground if this step straddles touchdown.
          const lead=(stance/2+(flight===1?-beat:(1-flight)*(1-stance)))/cadence
          const angle=w*lead
          const aimX=tx*cos(angle)+tz*sin(angle)+lateral*lead
          const aimZ=tz*cos(angle)-tx*sin(angle)+v*lead
          leg.x+=(aimX-leg.x)*weight
          leg.z+=(aimZ-leg.z)*weight
          leg.y=pad+(.04+.045*intensity)*sin(PI*flight)**2
        }else leg.y=pad
      }else if((wasStepping||leg.park)){
        // Bring both pairs home in succession instead of sliding every foot
        // to neutral when a command ends. A lifted pair always lands first.
        if(!leg.park)leg.park={t:beat>=.5?0:-.11,x:leg.x,y:leg.y,z:leg.z}
        const start=leg.park
        start.t+=dt
        const returnPhase=clamp(start.t/.135)
        const f=smooth(returnPhase)
        leg.x=start.x+(tx-start.x)*f
        leg.z=start.z+(tz-start.z)*f
        leg.y=start.y+(pad-start.y)*f+.024*sin(PI*returnPhase)**2
        if(returnPhase===1)leg.park=null
      }else{
        leg.park=null
        leg.x=tx
        leg.z=tz
        leg.y=pad
      }
      solve(leg)
    }
    wasStepping=stepping
  }
  // Snapshot only. These angles describe the visual linkage, never firmware.
  function inspect(){
    const p=body.getLocalPosition(),r=body.getLocalRotation()
    return {frame:'spot-local',units:'m,rad',
      body:{position:[p.x,p.y,p.z],rotation:[r.x,r.y,r.z,r.w]},
      legs:legs.map(leg=>{
        const tip=leg.toe.getLocalPosition()
        return {id:leg.id,roll:leg.roll,hip:leg.flexion,knee:leg.bend,
          toe:[tip.x,tip.y,tip.z],contact:tip.y<=pad+.0005}
      })}
  }
  update()
  lastHeading=undefined
  return {root,update,inspect}
}
