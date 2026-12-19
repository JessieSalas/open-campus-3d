const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM,args:['--use-angle=metal','--enable-webgl','--ignore-gpu-blocklist']})
const [file,dir,...list]=process.argv.slice(2)
fs.mkdirSync(dir,{recursive:true})
try{
 const p=await b.newPage({offline:true,viewport:{width:1248,height:780}})
 let errors=[],http=[],warn=0
 p.on('pageerror',e=>{errors.push(String(e));console.log('error',e)})
 p.on('request',e=>{if(e.url().startsWith('http'))http.push(e.url())})
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&warn++<8)console.log(m.text().slice(0,380))})
 await p.goto(pathToFileURL(path.resolve(file)).href,{timeout:90000})
 const settled=()=>p.waitForFunction(()=>window.field?.status.drawn&&!field.status.sorting,null,{timeout:37000})
 await settled();await p.waitForTimeout(700)
 await p.screenshot({path:dir+'/open.jpg',quality:95})
 console.log('initial',await p.evaluate(()=>[field.paths,field.status]))
 await p.evaluate(()=>field.setUI(false))
 for (const q of list){
  const [name,k,t]=q.split('-')
  await p.evaluate(async ([id,k])=>{field.seek(+k);await crew.select(id)},[name,k])
  await settled();await p.waitForTimeout(620)
  const [s,c]=await p.evaluate(()=>[field.status,crew.status])
  console.log('actor',q,JSON.stringify({s,c}));assert(!s.err&&!c.error&&c.ready&&s.rigLinks&&s.occludedFrames)
  await p.screenshot({path:dir+'/'+q+'.png'})
  if(t){
    await p.keyboard.down(t);await p.waitForTimeout(740);await p.keyboard.up(t)
    await p.waitForTimeout(150)
    const [s1,c1]=await p.evaluate(()=>[field.status,crew.status])
    console.log('move',s1.occludedFrames-s.occludedFrames,JSON.stringify(c1));assert(Math.hypot(c1.x-c.x,c1.z-c.z,c1.altitude-c.altitude)>.05)
    await p.screenshot({path:dir+'/'+q+'move.png'})
  }
  if(name==='g1'){
    await p.keyboard.type('sock');await p.waitForTimeout(490)
    assert(await p.evaluate(()=>crew.status.dancing))
    await p.keyboard.type('sock')
  }
 }
 await p.evaluate(()=>{crew.select('off');field.setUI(true);field.seek(0)})
 await settled()
 assert(!errors.length&&!http.length)
 console.log({errors,http},'pass')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
