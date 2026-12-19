// Optional automated browser checks on the standalone HTML, including file://
// loading, double-sided surface picking, direction linkage, pose and CSV export.
// Provide Playwright Core and a Chromium executable as described in WORKBENCH.md.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs')
const {strict:assert}=require('node:assert')
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const url=pathToFileURL(path.resolve('Robot-Workbench.html')).href
const captures=process.env.CAMPUS_SCREENSHOTS
const errors=[],network=[]
const audit={html:hash(readFileSync('Robot-Workbench.html')),browser:null,offline:true,models:{},viewports:[],downloads:0}
const opts={headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']}
if(process.env.CAMPUS_CHROMIUM)opts.executablePath=process.env.CAMPUS_CHROMIUM
if(process.env.CAMPUS_GPU)opts.args.push('--use-angle='+process.env.CAMPUS_GPU)
async function verify(){
 const browser=await chromium.launch(opts)
 try{
  audit.browser=browser.version()
  const p=await browser.newPage({viewport:{width:1420,height:900},offline:true,reducedMotion:'reduce',acceptDownloads:true})
  p.setDefaultTimeout(11000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  const state=()=>p.evaluate(()=>workbench.state)
  const cap=async label=>{
   if(!captures)return
   mkdirSync(captures,{recursive:true})
   await p.mouse.move(1,1)
   await p.waitForTimeout(160)
   await p.screenshot({path:path.join(captures,label+'.jpg'),quality:93})
  }
  const frame=n=>p.locator('#time').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))},n)
  const retrieve=async action=>{
    const [file]=await Promise.all([p.waitForEvent('download'),p.click('#dialog [data-do="'+action+'"]')])
    const text=readFileSync(await file.path(),'utf8')
    const isJSON=file.suggestedFilename().endsWith('.json')
    await file.delete()
    audit.downloads++
    if(isJSON)return JSON.parse(text)
    const rows=text.trim().split(/\r?\n/).map(s=>s.split(',').map(q=>q.slice(1,-1)))
    assert.equal(rows.length,242)
    assert(rows.every(r=>r.length===rows[0].length&&!r.some(x=>x==='NaN'||x==='undefined')))
    return rows
  }
  const pick=async fraction=>{
   await p.waitForTimeout(110)
   const found=await p.evaluate(f=>{
     const c=document.querySelector('#stage'),r=c.getBoundingClientRect()
     const X=Math.round(r.left+r.width*f[0]),Y=Math.round(r.top+r.height*f[1])
     for(let i=0;i<13;i++)for(const d of i?[[-i,0],[i,0],[0,-i],[0,i],[-i,i],[i,i],[-i,-i],[i,-i]]:[[0,0]]){
       const x=X+d[0]*13,y=Y+d[1]*13
       if(document.elementFromPoint(x,y)!==c)continue
       const hit=workbench.locate(x-r.left,y-r.top)
       if(hit)return {x,y,hit}
     }
    },fraction)
    assert(found,'No visible point near '+fraction)
    await p.mouse.click(found.x,found.y)
    return found.hit
  }
  await p.goto(url)
  await p.waitForFunction(()=>window.workbench||!document.getElementById('warning').hidden)
  assert.equal(await p.locator('#warning').isVisible(),false,await p.locator('#warning').textContent())
  assert(await p.evaluate(()=>!!document.querySelector('#stage').getContext('webgl2')))
  for(const [kind,total,axes] of [['g1',45,29],['spot',762,12],['tello',322,4]]){
   const summary=audit.models[kind]={total,axes}
   console.log('Checking '+kind)
   await p.locator('[data-id="'+kind+'"]').click()
   await frame(79)
   let q=await state()
   assert.equal(q.kind,kind)
   assert.equal(q.running,false)
   assert.equal(q.pieces,total)
   assert.equal(q.instant,79)
   assert.equal(q.axes,axes)
   assert.equal(await p.locator('[data-axis]').count(),axes)
   await cap(kind)
   await p.click('#trail')
   assert((await state()).trail)
   await cap(kind+'-trail')
   await p.click('#trail')
   await p.click('#mechanics')
   await cap(kind+'-mechanics')
   const frameRows=await retrieve('mechanicsExport')
   assert.equal(+frameRows[80][3],q.entry.shape.low[1])
   if(kind!=='tello'){
    const t=kind==='g1'?38:202
    await p.locator('#dialog [data-do="seek/'+t+'"]').last().click()
    assert.equal((await state()).instant,t)
    assert.equal(await p.locator('#mechanics').evaluate(x=>x.classList.contains('flag')),true)
    await cap(kind+'-event')
    await frame(79)
   }else await p.click('#close')
   const pass=await p.evaluate(()=>{
     const rows=document.querySelectorAll('[data-axis]'),m=studyData.files[workbench.state.kind]
     return Array.from(rows,(b,i)=>{
       b.click()
       const state=workbench.state,a=m.axes[i]
       const ok=state.axis===i&&b.title.includes(a.lo.toFixed(1))&&b.title.includes(a.hi.toFixed(1))&&
         b.getAttribute('aria-pressed')==='true'&&document.getElementById('value').textContent===state.entry.q[i].toFixed(1)+a.unit
       document.getElementById('axisMore').click()
       const info=document.getElementById('article').innerText
       const linked=document.querySelector('[data-do^="axisPieces/"]')?.dataset.do==='axisPieces/'+i
       document.getElementById('close').click()
       return ok&&linked&&info.includes(a.label)&&!/(NaN|undefined|Infinity)/.test(info)
     })
   })
   assert(pass.every(Boolean),'Invalid axis values at '+pass.map((x,i)=>x?'':i).filter(x=>x!=='').join(','))
   summary.validatedAxes=pass.length
   await p.locator('[data-axis="'+q.axis+'"]').click()
   await p.click('#axisMore')
   await cap(kind+'-axis')
   await p.click('[data-do="axisPieces/'+q.axis+'"]')
   assert.equal((await state()).tab,'pieces')
   assert((await p.locator('#index [data-piece]').count())<total)
   await p.click('#clear')
   assert.equal(await p.locator('#index [data-piece]').count(),total)
   await cap(kind+'-index')
   await p.click('#solo')
   await p.click('#measure')
   await cap(kind+'-only')
   q=await state()
   assert(q.solo&&q.focused&&q.measure)
   await p.click('#pieceMore')
   assert(!/(NaN|undefined|Infinity)/.test(await p.innerText('#article')))
   await cap(kind+'-details')
   await p.locator('#faceNext').click()
   assert.equal(await p.inputValue('#faceIndex'),'1')
   const max=await p.locator('#faceIndex').getAttribute('max')
   await p.fill('#faceIndex',max)
   await p.press('#faceIndex','Enter')
   await cap(kind+'-triangle')
   assert(await p.locator('#faceNext').isDisabled())
   await p.click('#close')
   await p.click('#measure')
   await p.click('#home')
   if(kind==='g1'){
     await p.fill('#find','g1-0017')
     await p.click('[data-piece="16"]')
     await p.click('#pieceMore')
     await p.locator('[data-face]').first().click()
     assert((await p.textContent('#face')).includes('Degenerate'))
     await p.click('#close')
   }
   assert(!(await state()).solo)
   await p.fill('#find','no results for this token')
   assert.equal(await p.locator('[data-piece]').count(),0)
   await p.fill('#find',kind+'-'+String(total).padStart(4,'0'))
   assert.equal(await p.locator('[data-piece]').count(),1)
   await p.click('[data-piece="'+(total-1)+'"]')
   assert.equal((await state()).piece,total-1)
   await p.click('#clear')
   await p.click('#soloPiece')
   await p.selectOption('#view','left')
   await cap(kind+'-last')
   await p.click('#home')
   await p.click('#motion')
   await frame(79)
   const actual=await pick([.5,.48])
   const record=await p.evaluate(()=>workbench.selected())
   assert.equal(record.click.primitiveTriangle,actual.primitiveTriangle)
   assert.equal(record.piece.id,actual.piece)
   assert.equal(record.face.primitiveTriangle,actual.primitiveTriangle)
   assert.equal((await state()).running,false)
   summary.selected=record.piece.id
   await p.click('#focus')
   assert((await state()).focused)
   await p.click('#home')
   await p.click('#export')
   const rec=await retrieve('pieceExport'),pathCSV=await retrieve('pathExport'),axesCSV=await retrieve('signalExport'),model=await retrieve('modelExport')
   assert.equal(model.pieces.length,total)
   assert.equal(rec.piece.id,actual.piece)
   assert.equal(rec.sampleIndex,79)
   assert.equal(+axesCSV[80][0],79)
   for(let j=0;j<3;j++)assert(Math.abs(+pathCSV[80][j+3]-rec.worldCentroidMm[j])<.001)
   await p.click('#close')
   await p.click('#motion')
   await p.click('#calipers')
   assert((await state()).calipers)
   const first=await pick([.50,.35])
   const second=await pick([.43,.68])
   q=await state()
   assert.equal(q.pins.length,2)
   assert.equal(q.pins[0].piece,first.piece)
   assert.equal(q.pins[1].piece,second.piece)
   assert(q.distanceMm>.01)
   await cap(kind+'-pair')
   await p.click('#pairReport')
   await cap(kind+'-pairTrace')
   const trace=await retrieve('spanExport'),anchor=await retrieve('anchorExport')
   assert.equal(anchor.anchors[0].piece,first.piece)
   assert.equal(anchor.anchors[1].piece,second.piece)
   assert(Math.abs(+trace[80].at(-1)-q.distanceMm)<.00001)
   summary.distanceMm=+trace[80].at(-1)
   await p.click('#close')
   await frame(114)
   q=await state()
   assert(Math.abs(+trace[115].at(-1)-q.distanceMm)<.00001)
   await p.click('#pairReset')
   assert.equal((await state()).pins.length,0)
   await p.click('#pairClose')
   await p.click('#step')
   assert.equal((await state()).instant,115)
   await p.click('#previous')
   assert.equal((await state()).instant,114)
   await p.click('#graph')
   assert(Math.abs((await state()).instant-120)<=1)
   await p.selectOption('#rate','2')
   await p.click('#loop')
   await frame(239)
   await p.click('#play')
   await p.waitForFunction(()=>!workbench.state.running)
   assert.equal((await state()).instant,240)
   await p.click('#loop')
   for(const j of [1,2,0]){
    await p.locator('[data-mode="'+j+'"]').click()
    await frame(34)
    assert.equal((await state()).instant,34)
    assert.equal(await p.locator('[data-mode="'+j+'"]').getAttribute('aria-pressed'),'true')
   }
   await p.selectOption('#rate','1')
   await p.click('#specs')
   await cap(kind+'-specs')
   await p.click('[data-do="frames"]')
   assert((await p.textContent('#article')).includes('Local')||await p.locator('#article pre').count())
   await p.click('#close')
   await p.click('#sources')
   const src=await p.textContent('#article')
   assert(src.includes('PlayCanvas')&&src.includes('Unitree')&&src.includes('Redistribution'))
   assert.equal(await p.locator('#article a[href^="https://"]').count()>=9,true)
   await p.click('#close')
   assert.equal(errors.length,0,errors.join(' '))
  }
  await p.keyboard.press('1')
  await p.locator('#stage').focus()
  await p.keyboard.type(['s','o','c','k'].join(''))
  await frame(66)
  assert.equal((await state()).mode,'Variation')
  await p.locator('#stage').focus()
  await p.keyboard.press('ArrowRight')
  assert.equal((await state()).instant,67)
  await p.keyboard.press('Space')
  await p.waitForFunction(()=>workbench.state.instant>68)
  await p.keyboard.press('Space')
  assert(!(await state()).running)
  for(const [width,height] of [[1440,900],[1024,720],[840,680],[390,840],[360,780]]){
    await p.setViewportSize({width,height})
    for(const id of ['g1','spot','tello']){
      await p.locator('[data-id="'+id+'"]').click()
      await frame(79)
      await p.evaluate(()=>scrollTo(0,0))
      if(width===390||width===1024)await cap(id+'-'+width)
      for(const sel of ['motion','pieces','specs']){
        await p.click('#'+sel)
        const d=await p.evaluate(()=>{
          const stage=document.getElementById('stage').getBoundingClientRect()
          const button=document.getElementById('play').getBoundingClientRect()
          const s=document.querySelector('section.pane:not([hidden])')
          return {w:document.documentElement.scrollWidth,sw:Math.round(stage.width),sh:Math.round(stage.height),x:Math.round(button.right),columns:s.scrollWidth-s.clientWidth}
        })
        assert(d.w<=width&&d.sw>310&&d.sh>315&&d.x<width&&d.columns<=1,JSON.stringify([id,sel,width,d]))
      }
    }
    audit.viewports.push([width,height])
  }
  assert.equal(errors.length,0,errors.join(' '))
  assert.equal(network.length,0,'Unexpected network use')
  audit.errors=errors.length;audit.networkRequests=network.length
  console.log('All checks passed. '+audit.downloads+' local downloads verified.')
  if(process.argv.includes('--write'))writeFileSync('studies/browser-tests.json',JSON.stringify(audit,null,2)+'\n')
 }finally{
   if(errors.length)console.error(errors.slice(0,5))
   await browser.close()
 }
}
verify().catch(e=>{console.error(e);process.exitCode=1})
