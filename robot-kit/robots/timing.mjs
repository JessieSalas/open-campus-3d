// Vary only the update schedule. Inspect consecutive contact samples using
// the public API in a yawing robot frame that translates across a level plane.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createRobot} from './index.mjs'
const pc=createRequire(import.meta.url)('../engine/playcanvas.min.js')
const gd=new pc.NullGraphicsDevice(),app=new pc.Application(gd.canvas,{graphicsDevice:gd})
const lines=['# Foot contact under different display schedules','',
  'Each row below starts with a new model. I hold it still for half a second, then run the indicated profile for six seconds on level ground. I score consecutive supporting pivot samples after a one-second warm-up. Horizontal displacement uses only world X and Z. Three-dimensional displacement also includes vertical lift inside the 0.5 mm contact band. All values are millimetres per displayed interval. Longer intervals generally contain more travel. No measurement comes from physical hardware.','',
  'The variable schedule repeats intervals of 8, 17, 13, 29, 9, 42, 12 and 20 ms. The fast profiles use 1.45 m/s for G1 and 1.55 m/s for Spot. Turning profiles use 1.94 rad/s and a wrapped heading. Each foot contributes a separate sample. A different phase at touchdown changes which samples enter the statistic. Constant frame rates alone cannot establish robustness to abrupt stops or terrain changes.','',
  '| Robot | Profile | Schedule | Samples | Min support | p95 horizontal | Max horizontal | Max 3D |',
  '|---|---|---|---:|---:|---:|---:|---:|']
const rates={'30 Hz':[1/30],'60 Hz':[1/60],'90 Hz':[1/90],'120 Hz':[1/120],variable:[8,17,13,29,9,42,12,20].map(v=>v/1000)}
for(const kind of ['g1','spot'])for(const [name,speed,rate] of [['Straight',1,0],['Spin',0,1.94],['Fast turn',kind==='g1'?1.45:1.55,1.94]]){
 for(const [schedule,steps] of Object.entries(rates)){
   const bot=createRobot(pc,app,kind,{shadow:false}),planar=[],space=[]
   let x=0,z=0,yaw=0,t=0,index=0,min=4,last={}
   for(let i=0;i<30;i++)bot.update({dt:1/60})
   while(t<6-1e-9){
     const dt=Math.min(6-t,steps[index++%steps.length]);t+=dt
     yaw+=dt*rate
     x+=dt*speed*Math.sin(yaw);z+=dt*speed*Math.cos(yaw)
     bot.update({x,z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),dt,speed})
     const s=bot.inspect(),now={}
     for(const foot of s.feet||s.legs){
       if(!foot.contact)continue
       const [a,b,c]=foot.toe||foot.ankle
       const key=foot.id||foot.side
       const p=now[key]=[x+a*Math.cos(yaw)+c*Math.sin(yaw),b,z+c*Math.cos(yaw)-a*Math.sin(yaw)]
       if(last[key]&&t>1+1e-9){
         const d=p.map((v,j)=>1000*(v-last[key][j]))
         planar.push(Math.hypot(d[0],d[2]));space.push(Math.hypot(...d))
       }
     }
     min=Math.min(min,Object.keys(now).length);last=now
   }
   planar.sort((a,b)=>a-b)
   assert(min>=(kind==='spot'?2:1))
   assert(planar.length>90&&space.every(Number.isFinite))
   const values=[planar[Math.floor(.95*planar.length)],planar.at(-1),Math.max(...space)].map(x=>x.toFixed(5))
   lines.push('| '+[kind,name,schedule,space.length,min,...values].join(' | ')+' |')
   bot.destroy()
 }
}
app.destroy()
lines.push('','Recreate with `node robots/timing.mjs --write` from the source root. This diagnostic uses full-precision model state transformed by the supplied heading and displacement. The main audit instead reads transformed render frames for G1 and applies the render transform to Spot paw centres. Last-digit differences are expected.','')
if(process.argv.includes('--write'))writeFileSync(new URL('TIMING.md',import.meta.url),lines.join('\n'))
console.log(lines.join('\n'))
