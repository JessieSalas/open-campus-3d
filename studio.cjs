// Offline smoke test & deterministic movie capture from the actual WebGL player.
const {chromium}=require("playwright-core"),{pathToFileURL}=require("node:url"),path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict"),{spawn}=require('node:child_process'),{once}=require('node:events')
const root='out', [site,...movie]=process.argv.slice(2)
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM,args:['--use-angle=metal','--enable-webgl','--ignore-gpu-blocklist']})
 try{
 const p=await browser.newPage({offline:true,viewport:{width:1344,height:840}})
 let errors=[];p.on('pageerror',e=>{console.error(e);errors.push(String(e))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 const dir='stage/'+site;fs.mkdirSync(dir,{recursive:true})
 let f=root+'/Worlds/'+site+'.html'
 await p.goto(pathToFileURL(path.resolve(f)).href,{timeout:120000})
 const settle=()=>p.waitForFunction(()=>window.field?.status.drawn&&!field.status.sorting,null,{timeout:40000})
 await settle();await p.waitForTimeout(580)
 let paths=await p.evaluate(()=>field.paths);console.log(site,paths,await p.evaluate(()=>field.status))
 const take=async(i,k,jpg=.934)=>p.evaluate(async([i,k,jpg])=>{
  if(field.path!==i)field.changePath(i); field.seek(k)
  for(let n=0;n<500;n++){
   await new Promise(ok=>requestAnimationFrame(ok))
   let s=field.status
   if(s.err)throw Error('WebGL '+s.err)
   if(s.drawn&&!s.sorting&&s.path!==-1&&Math.abs(s.head-k)<.1)return document.getElementById('screen').toDataURL('image/jpeg',jpg).split(',')[1]
  }
  throw Error('capture stalled')
 },[i,k,jpg])
 if(!process.env.MOVIE_ONLY){
  await p.screenshot({path:dir+'/open.jpg',quality:94})
  await p.evaluate(()=>field.setUI(false))
  for(let i=0;i<paths.length;i++){
   const frames=i<2||site=='Sunnyvale'?[0,85,164,246,325,402,486,561,599]:[0,145,300,465,599]
   for(let k of frames){
    const data=Buffer.from(await take(i,k),'base64')
    assert(data.length>13000);fs.writeFileSync(dir+'/'+(i+1)+'-'+k+'.jpg',data)
   }
  }
  await p.evaluate(()=>{field.setUI(true);field.changePath(0);field.seek(130)})
  for(const opt of ['depth','source','all']){
   await p.locator('#layer').selectOption(opt);await settle()
   assert.equal(await p.locator('#keyline').isVisible(),opt!=='all')
   assert.equal((await p.evaluate(()=>field.status)).err,0)
   await p.screenshot({path:dir+'/'+opt+'.jpg',quality:95})
  }
  await p.locator('#detailMode').click()
  assert.equal(await p.locator('#detailMode').getAttribute('aria-pressed'),'false')
  await p.locator('#detailMode').click()
  await p.locator('#play').click();await p.waitForTimeout(1050);const s=await p.evaluate(()=>field.status);console.log('play',s.head,s.frames,s.err);assert(s.head>0)
  await p.evaluate(()=>field.stop())
  await p.setViewportSize({width:390,height:844});await settle();await p.waitForTimeout(160)
  await p.screenshot({path:dir+'/phone.jpg',quality:90})
  await p.locator('#info').click()
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await p.locator('#close').click()
  await p.setViewportSize({width:1344,height:840})
  assert.equal(errors.length,0)
  console.log('CHECKED',site,new Date().toISOString())
 }
 await p.evaluate(()=>field.setUI(false))
 for(let j of movie.map(Number)){
  let out=root+'/Films/'+site+'-'+j+'.mp4'
  const proc=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','-','-vf','scale=1600:1000:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-crf','16','-preset','fast','-threads','4','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['pipe','ignore','inherit']})
  let t=Date.now()
  try{
   for(let k=0;k<600;k++){
    const a=await take(j-1,k,.968)
    if(!proc.stdin.write(Buffer.from(a,'base64')))await once(proc.stdin,'drain')
    if(k%100===0)console.log(j,k,Math.round((Date.now()-t)/1000))
   }
  }finally{proc.stdin.end()}
  let exit=await once(proc,'close');assert(!exit[0]);console.log('FILM',site,j,new Date().toISOString())
 }
 assert.equal(errors.length,0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

