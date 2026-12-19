// Analytic outdoor lighting probe. Roughness levels follow the PlayCanvas
// environment atlas layout. No exterior imagery, cubemap files or fetches.
export function createDaylight(pc,app,sun=[10,46.5,-63.2]){
  const data=new Uint8Array(512*512*4)
  const dir=new pc.Vec3()
  if(sun?.up)dir.copy(sun.up)
  else if(sun?.x!==undefined)dir.copy(sun)
  else dir.set(...sun)
  dir.normalize()
  const {sin,cos,PI,exp,max,min,sqrt,abs,round}=Math
  function paint(x0,y0,w,h,r,ambient=false){
    for(let j=0;j<h;j++){
      const t=(.5-(j-.5)/(h-2))*PI,y=sin(t),cy=cos(t)
      for(let i=0;i<w;i++){
        const lon=((i-.5)/(w-2)-.5)*2*PI
        const x=sin(lon)*cy,z=cos(lon)*cy
        const facade=.16+.11*sin(lon*5)+.066*sin(lon*12)+.035*sin(lon*29)
        const sky=max(0,min(1,.5+(y-facade)/(.009+1.1*r)))
        const floor=max(0,min(1,.5+(-y-.12)/(.012+r)))
        const panes=.26+(.12*sin(lon*63)+.065*cos(y*58))*exp(-18*r)
        const horizon=1-.35*abs(y)
        const dot=max(0,-x*dir.x+y*dir.y+z*dir.z)
        const halo=exp((dot-1)/(.013+r*r*.24))*.58+exp((dot-1)/(.00034+.19*r*r))*(15/(1+470*r*r))
        const wall=1-sky-floor
        const probe=ambient ? [.35+.156*y,.37+.186*y,.40+.25*y] :
          [.46*horizon*sky+.33*floor+.73*panes*wall+halo,
           .76*horizon*sky+.29*floor+.87*panes*wall+halo*.933,
           1.22*horizon*sky+.23*floor+.74*panes*wall+halo*.827]
        const a=round(255*(1-(max(1,sqrt(max(...probe)))-1)/7)),k=255/(8-7*a/255)
        const p=((y0+j)*512+x0+i)*4
        for(let c=0;c<3;c++)data[p+c]=min(255,round(k*sqrt(max(0,probe[c]))))
        data[p+3]=a
      }
    }
  }
  for(let l=0;l<=6;l++){
    const side=512>>l
    paint(512-side,512-side,side,side/2,Math.max(0,1/side-.002))
    if(l)paint(0,512-side,side,side/2,(l/6)**2)
  }
  paint(128,384,64,32,1,true)
  return new pc.Texture(app.graphicsDevice,{name:'Outdoor diffuse and specular probe',
    width:512,height:512,format:pc.PIXELFORMAT_RGBA8,type:pc.TEXTURETYPE_RGBP,
    projection:pc.TEXTUREPROJECTION_EQUIRECT,levels:[data],mipmaps:false,
    minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,
    addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE})
}
