export {createDaylight} from "./daylight.mjs"

import {makeG1} from './g1.mjs'
import {makeSpot} from './spot.mjs'
import {makeDrone} from './tello.mjs'
import {shadows} from './shadow.mjs'
export {unitreeNotice} from './g1-data.mjs'

// Visual paving inlays can sit up to 12 mm above the collision plane.
export function createRobot(pc,app,kind,{layer=app.scene.layers.getLayerById(pc.LAYERID_WORLD),scale=1,sun,shadow=true,bias=.015,catalog}={}){
  const build={g1:makeG1,spot:makeSpot,tello:makeDrone}[kind]
  if(!build||!Number.isFinite(scale)||scale<=0)throw Error('Invalid robot or scale')
  const root=new pc.Entity(kind+' origin',app)
  app.root.addChild(root)
  root.setLocalScale(scale,scale,scale)
  const model=build({pc,app,parent:root,layer,catalog})
  const contact=shadow&&app.systems.camera&&app.graphicsDevice.deviceType!==pc.DEVICETYPE_NULL?
    shadows(pc,app,layer,root,kind,scale,sun,bias):null
  const height=scale*({g1:1.318,tello:.042,spot:.61})[kind]
  let lastYaw,lastAltitude,disposed=false
  function update({dt=0,x=0,y=0,z=0,yaw=0,speed=0,lateral=0,altitude=0,light=1}={}){
    if(disposed)return
    const h=kind==='tello'?Math.max(0,altitude):0
    root.setPosition(x,y+h,z)
    root.setEulerAngles(0,yaw*180/Math.PI,0)
    const t=Math.min(.16,Math.max(0,dt))
    const steps=Math.max(1,Math.ceil(t*90))
    const d=yaw-(lastYaw??yaw)
    const dy=Math.atan2(Math.sin(d),Math.cos(d))
    // The collision step uses the *final* heading for the whole frame. Rotate
    // its translation into each interpolated frame before planting the feet.
    // Using the final-frame components at intermediate headings produces a
    // spurious sideways slide even on level terrain.
    for(let k=1;k<=steps;k++){
      const d=(1-k/steps)*dy,c=Math.cos(d),s=Math.sin(d)
      model.update({dt:t/steps,facing:yaw-d,speed:speed/scale,lateral:lateral/scale,
        travelX:(lateral*c+speed*s)*t/(steps*scale),travelZ:(speed*c-lateral*s)*t/(steps*scale),
        altitude:((lastAltitude??h)*(1-k/steps)+h*(k/steps))/scale})
    }
    lastYaw=yaw;lastAltitude=h
    contact?.update({x,y,z,altitude:h,light:Math.min(1,Math.max(0,light))},model.inspect())
  }
  function destroy(){
    if(disposed)return
    disposed=true;contact?.destroy();root.destroy()
  }
  return {root,height,update,destroy,inspect:model.inspect,dance:()=>model.dance?.()??false}
}
