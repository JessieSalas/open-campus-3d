// Run with node verify_limits.cjs [edition directory]. No browser or dependencies.
// Read only the manifest and compressed terrain data from each finished world.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const {inflateSync} = require('node:zlib')
const worldDir = path.resolve(process.argv[2] || path.join(__dirname,'out'), 'Worlds')
const player = name => fs.readFileSync(path.join(__dirname,'common','player',name+'.js'),'utf8')
const kinds = ['camera','follow','spot','g1','tello']
const cases = {
  Berkeley: {
    backdrop: [[-86,125],[0,160],[-11.6,74.4],[11.1,21]],
    wall: [[-18,74.32],[-5,74.32]]
  },
  Stanford: {
    backdrop: [[0,93],[0,-9],[84,38],[66,24]],
    wall: [[0,80],[8,82.5]]
  },
  UCLA: {
    backdrop: [[12,21],[14,-3],[0,-6]],
    wall: [[0,-.88],[5,-.88]]
  }
}

for (const [name, checks] of Object.entries(cases)) {
  const html = fs.readFileSync(path.join(worldDir,name+'.html'),'utf8')
  assert.ok(html.includes(player('limits')),name+' movement code is stale. Rebuild this world.')
  const data = id => html.split('id="'+id+'">',2)[1].split('</script>',1)[0]
  const manifest = JSON.parse(data('manifest'))
  const bytes = inflateSync(Buffer.from(data('terrain'),'base64'))
  assert.equal(bytes.length,manifest.contact.w*manifest.contact.h*4)
  const field = new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
  const limits = vm.runInNewContext(
    player('occlusion')+'\n'+player('limits')+'\nlandData=field;createCampusLimits(manifest,groundQuery)',
    {manifest,field}
  )
  const valid = ([x,y,z],kind) => {
    assert.ok(limits.allows(x,z,kind), name+' '+kind+' blocked at '+[x,z])
    assert.ok(limits.allows(x,z,'follow'), name+' follow blocked at '+[x,z])
    const [low,high] = limits.range(x,z,kind)
    assert.ok(Number.isFinite(y) && y>=low-1e-6 && y<=high+1e-6)
    assert.ok(y>=limits.floor(x,z)-1e-6)
  }
  let poses = 0
  for (const {samples} of [manifest,...manifest.routes]) {
    let from = samples[0][0]
    for (const [to] of samples) {
      poses++
      valid(to,'camera')
      for (const kind of kinds) {
        const result = limits.move(from,to,kind)
        valid(result,kind)
        assert.ok(Math.hypot(result[0]-to[0],result[2]-to[2])<1e-6,
                  name+' '+kind+' stopped short at '+to)
      }
      from = to
    }
  }
  for (const {eye} of manifest.extras) valid(eye,'camera')
  for (const [x,z] of checks.backdrop) {
    assert.ok(Number.isFinite(limits.floor(x,z)), 'expected baked terrain outside walkable region')
    for (const kind of kinds) {
      assert.ok(!limits.allows(x,z,kind))
      valid(limits.place([x,1.6,z],kind),kind)
    }
  }
  // One large input must not teleport through a wall, even if both endpoints
  // have usable ground. Permit the controller to slide along the obstruction.
  const [[x,z],[xx,zz]] = checks.wall
  for (const kind of kinds) {
    assert.ok(limits.allows(x,z,kind) && limits.allows(xx,zz,kind), name+' wall endpoints '+kind)
    const moved = limits.move([x,1.6,z],[xx,1.6,zz],kind)
    assert.ok(moved[0]<xx-.5, name+' '+kind+' crossed a wall')
    valid(moved,kind)
    const origin = manifest.samples[0][0]
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6
      const camera=limits.move(origin,[500*Math.cos(a),-300,500*Math.sin(a)],kind)
      valid(camera,kind)
      const [u,,v] = camera
      const [floor,ceiling] = limits.range(u,v,kind)
      assert.equal(limits.move(camera,[u,-200,v],kind)[1],floor)
      assert.equal(limits.move(camera,[u,200,v],kind)[1],ceiling)
    }
  }
  if (name==='UCLA') {
    // Cross all seven steps. Walking keeps eye height relative to the floor.
    // A flying vehicle stays level until limited by terrain or a ceiling.
    const a=[0,1.65,4], b=[0,1.65,-1]
    const person=limits.move(a,b), drone=limits.move(a,b,'tello')
    assert.ok(Math.abs(person[2]-b[2])<1e-6 && Math.abs(drone[2]-b[2])<1e-6)
    const climb=limits.floor(0,-1)-limits.floor(0,4)
    assert.ok(climb>.7 && Math.abs(person[1]-a[1]-climb)<1e-6)
    assert.equal(drone[1],a[1])
    const slide=limits.move([8.6,1.7,21],[14,1.7,25])
    assert.ok(slide[0]<=8.7 && slide[2]>24.99)
  }
  console.log(name, poses, 'poses and connecting sweeps verified for', kinds.length,
              'roles, including floor, ceiling, obstruction and backdrop checks')
}
