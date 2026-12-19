// A separate unlit silhouette pass sees only the moving chassis. Foot occlusion
// is evaluated analytically under each pad on the same local receiver plane.
export function shadows(pc,app,layer,root,kind,scale,sun,bias){
  const {Vec3,Color}=pc
  const cast=new pc.Layer({name:'Robot silhouette'})
  app.scene.layers.pushOpaque(cast)
  const silhouette=new pc.StandardMaterial()
  silhouette.useLighting=false
  silhouette.emissive=new Color(1,1,1)
  silhouette.update()
  const instances=root.findComponents('render').flatMap(r=>r.meshInstances)
    .filter(mi=>mi.material.name!=='Rotor exposure'&&mi.material.name!=='Spinning blades')
    .map(mi=>new pc.MeshInstance(mi.mesh,silhouette,mi.node))
  cast.addMeshInstances(instances,true)
  const texture=new pc.Texture(app.graphicsDevice,{
    name:'Link silhouettes',width:384,height:384,format:pc.PIXELFORMAT_RGBA8,
    mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,
    addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE
  })
  const target=new pc.RenderTarget({colorBuffer:texture,depth:true,origin:'bottom'})
  const view=new pc.Entity('Penumbra light',app)
  app.root.addChild(view)
  const [elevation,extent,radius]=({g1:[.65,1.94,.075],spot:[.33,1.49,.047],tello:[.022,.29,.009]})[kind]
  const size=extent*scale
  view.addComponent('camera',{priority:-1000,layers:[cast.id],renderTarget:target,
    projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:size*.5,aspectRatioMode:pc.ASPECT_MANUAL,aspectRatio:1,
    nearClip:.01,farClip:20,clearColor:new Color(0,0,0,0),clearColorBuffer:true,clearDepthBuffer:true})
  // PlayCanvas extracts the built-in view block one declaration at a time.
  // Joining matrix_model and matrix_viewProjection duplicates the latter.
  const mat=new pc.ShaderMaterial({
    uniqueName:'CommonsPenumbra',attributes:{vertex_position:pc.SEMANTIC_POSITION},
    vertexGLSL:`
      attribute vec3 vertex_position;
      uniform mat4 matrix_model;
      uniform mat4 matrix_viewProjection;
      uniform vec3 uRight;
      uniform vec3 uUp;
      uniform float uSize;
      varying vec2 vShadow;
      varying vec2 vLocal;
      void main(void){
        vec3 local=(matrix_model * vec4(vertex_position,0.0)).xyz;
        vLocal=local.xz;
        vShadow=vec2(.5)+vec2(dot(local,uRight),dot(local,uUp))/uSize;
        gl_Position=matrix_viewProjection * matrix_model * vec4(vertex_position,1.0);
      }`,
    fragmentGLSL:`
      varying vec2 vShadow;
      varying vec2 vLocal;
      uniform sampler2D uMask;
      uniform float uStrength;
      uniform float uPenumbra;
      uniform vec4 uA;
      uniform vec4 uB;
      uniform vec4 uC;
      uniform vec4 uD;
      float occlusion(vec4 pad){
        vec2 p=(vLocal-pad.xy)*pad.z;
        return pad.w*exp2(-dot(p,p));
      }
      float tap(vec2 p){
        vec2 uv=vShadow+p*uPenumbra;
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return 0.;
        return texture2D(uMask,uv).a;
      }
      void main(void){
        float a=4.0*tap(vec2(0.0));
        a+=2.0*(tap(vec2(1.,0.))+tap(vec2(-1.,0.))+tap(vec2(0.,1.))+tap(vec2(0.,-1.)));
        a+=tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.));
        float o=occlusion(uA)+occlusion(uB)+occlusion(uC)+occlusion(uD);
        float alpha=1.-(1.-uStrength*a/16.)*(1.-min(.65,o));
        gl_FragColor=vec4(.053,.058,.079,alpha);
      }`
  })
  mat.setParameter('uMask',texture)
  mat.setParameter('uSize',size)
  mat.blendType=pc.BLEND_NORMAL;mat.cull=pc.CULLFACE_NONE;mat.depthWrite=false;mat.update()
  const plane=new pc.Entity('Ground interception',app)
  app.root.addChild(plane)
  plane.addComponent('render',{type:'plane',layers:[layer.id],material:mat,castShadows:false,receiveShadows:false})
  const pads=Array.from({length:4},()=>new Float32Array(4))
  const names=['uA','uB','uC','uD']
  const V=new Vec3(),right=new Float32Array(3),up=new Float32Array(3)
  function update({x,y,z,altitude,light},state){
    // The receiver and orthographic camera are siblings of the rig so
    // they can stay aligned with world axes when the robot turns.
    view.enabled=plane.enabled=root.enabled
    if(!root.enabled)return
    if(sun?.up) V.copy(sun.up)
    else if(sun?.x!==undefined)V.copy(sun)
    else V.set(...(sun||[10,46.5,-63.2]))
    V.normalize();V.y=Math.max(V.y,.24);V.normalize()
    if(Math.abs(V.y)>.9999){V.x=.015;V.normalize()}
    const h=altitude+scale*elevation
    const dx=-h*V.x/V.y,dz=-h*V.z/V.y
    const falloff=kind==='tello'?Math.exp(-altitude*.41):1
    mat.setParameter('uStrength',(.105+.41*light)*falloff)
    mat.setParameter('uPenumbra',Math.min(.035,.0025+.004*(h/size)))
    plane.setPosition(x+dx,y+bias,z+dz)
    plane.setLocalScale(size/V.y*1.08,1,size/V.y*1.08)
    view.setPosition(x+V.x*8,y+h+V.y*8,z+V.z*8)
    view.lookAt(x,y+h,z)
    right.set(view.right.toArray());up.set(view.up.toArray())
    mat.setParameter('uRight',right);mat.setParameter('uUp',up)
    let i=0
    const contact=(a,b,c,r=radius)=>{
      const v=pads[i++]
      const point=root.getWorldTransform().transformPoint(new Vec3(a,b,c))
      v[0]=point.x-x-dx;v[1]=point.z-z-dz
      const height=Math.max(0,b*scale+altitude)
      v[2]=1/(scale*r+height*.62)
      v[3]=.47*Math.exp(-height/(r*scale*.84))
    }
    if(kind==='tello')for(const pad of state.padLocal)contact(...pad)
    else if(kind==='spot')for(const {toe} of state.legs)contact(toe[0],toe[1]-.032,toe[2])
    else for(const {ankle,orientation} of state.feet){
      // Follow heel and forefoot in the solved ankle frame even when a
      // planted foot holds its heading through a turn.
      const q=new pc.Quat(...orientation)
      for(const [z,r] of [[-.02,.059],[.089,.065]]){
        const off=q.transformVector(new Vec3(0,-.0354,z))
        contact(ankle[0]+off.x,ankle[1]+off.y,ankle[2]+off.z,r)
      }
    }
    for(let k=0;k<4;k++)mat.setParameter(names[k],pads[k])
  }
  function destroy(){
    view.destroy();plane.destroy()
    cast.removeMeshInstances(instances,true);app.scene.layers.remove(cast)
    for(const mi of instances)mi.destroy()
    silhouette.destroy();mat.destroy();target.destroy();texture.destroy()
  }
  return {update,destroy}
}
