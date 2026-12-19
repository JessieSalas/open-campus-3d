// Offline bundler, Node 22+. Run study-build.mjs once after regenerating GLBs.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {dirname,posix} from 'node:path'
const source=f=>read(new URL(f,import.meta.url),'utf8')
const modules={}
function include(f){
 if(Object.hasOwn(modules,f))return
 modules[f]=''
 modules[f]=source(f).replace(/(\bfrom\s*|\bimport\s*)['"](\.\.?\/[^'"\n]+\.mjs)['"]/g,(_,k,dep)=>{
   const id=posix.normalize(posix.join(posix.dirname(f),dep))
   include(id)
   return k+JSON.stringify('rig/'+id)
 })
}
include('lab.mjs')
const guard=s=>s.replace(/<\/script/ig,'<\\/script')
const file=process.argv[2]||'Robot-Workbench.html'
const data=Object.assign({},JSON.parse(source('../studies/measurements.json')),JSON.parse(source('../studies/playback.json')),{audit:JSON.parse(source('../studies/audit.json')),sourceCheck:JSON.parse(source('../studies/source-check.json'))})
mkdirSync(dirname(file),{recursive:true})
write(file,source('lab.html').replace('/* STYLE */',()=>source('lab.css')).replace('<!-- BUILD -->',()=>`<script>${guard(source('../engine/playcanvas.min.js'))}</script>
<script>
window.studyData=${guard(JSON.stringify(data))}
window.notices=${guard(JSON.stringify(source('UNITREE-LICENSE.txt')+'\n\n'+source('../engine/PlayCanvas-LICENSE.txt')+'\n\n'+source('../LICENSE')))}
const modules=${guard(JSON.stringify(modules))}
const imports={}
for(const [name,src] of Object.entries(modules))imports['rig/'+name]=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
const m=document.createElement('script');m.type='importmap';m.textContent=JSON.stringify({imports});document.head.appendChild(m)
</script>
<script type="module">import('rig/lab.mjs').catch(e=>{const w=document.getElementById('warning');w.hidden=false;w.textContent='Workbench could not start. A recent browser with WebGL 2 is required. '+e.message;console.error(e)})</script>`))
console.log(file)
