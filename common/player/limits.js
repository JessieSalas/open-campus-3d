// Distances in the three native scene frames are metres. These envelopes
// describe where the reconstruction supports exploration, not campus access.
// Intersect them with the baked floor because it also contains off-route
// slabs, scenery and interiors. Keep deliberate margins at the map edges.
function createCampusLimits(manifest, groundQuery) {
  const profiles = {
    berkeley: {
      // Bridge, gate, Upper Sproul, portico, avenue, steps and Lower Sproul.
      // Each box is [minX, minZ, maxX, maxZ] in local X,Z coordinates.
      boxes: [
        [-8.1, -23, 8.1, 31], [-15, 30, 10, 60], [-20, 59, 13, 86],
        [10.5, 77, 24, 88.4], [-8.5, 85, 11.4, 100], [-4.25, 99, 3.75, 154],
        [-42, 79.7, -19, 83.7], [-64, 77, -41, 86], [-96, 82, -63, 87],
        [-98, 86, -64, 113], [-98, 112, -74, 120.4]
      ],
      stairs: [[-40, 78, -24, 85], [11, 77, 23, 87.8]],
      // Keep out of the fountain, hollow piers and enclosed objects.
      exclude: (x,z) => (x+11.6)**2+(z-74.32)**2 < 4.95**2 ||
        (Math.abs(Math.abs(x)-4.92)<.65 && Math.abs(z)<.37) ||
        (Math.abs(x+92.1)<1.4 && Math.abs(z-89)<1.5) ||
        (Math.abs(x+12.5)<.54 && (Math.abs(z-31)<1.55 || Math.abs(z-49.4)<1.7 || Math.abs(z-55.4)<1.5)) ||
        (Math.abs(x+5.1)<.7 && Math.abs(z-23.6)<.72),
      // The bronze screens above the narrower side openings hang lower.
      roof: (x,z) => 2.55 + Math.max(0, Math.abs(z)-.65) +
        Math.min(1.75, Math.max(0, 4.4-Math.abs(x)))
    },
    stanford: {
      // South arcade, church threshold, central paving, west passage,
      // north gateway and Memorial Court. The skyline is scenery only.
      boxes: [
        [-19, 1.4, 46, 11.8], [-1.35, -1.95, 1.35, 2.2], [11.2, -4.2, 46, 2.2],
        [-12.5, 11, 12.5, 32.5], [-13, 32, 79, 43],
        [-10.6, 42, 9, 74], [-10, 73, 9, 85.6]
      ],
      stairs: [[11.2, -.3, 46, 1.9]],
      exclude: (x,z) => Math.abs(Math.abs(x)-4.35)<.57 && Math.abs(Math.abs(z-78.6)-2.65)<.6,
      roof: (x,z) => Math.min(
        2.45 + Math.max(0, z-1.3),
        2.45 + Math.max(0, Math.abs(z-78.7)-4.5)
      )
    },
    ucla: {
      // The paved axis between Royce and Powell, the steps and the loggia.
      boxes: [[-8.7, 2.8, 8.7, 54.2], [-7, -5.2, 7, 3.6]],
      stairs: [[-7, -.5, 7, 3.1]],
      exclude: (x,z) => Math.abs(Math.abs(x)-2.64)<.8 && Math.abs(z+.88)<.7,
      roof: (x,z) => 3.15 + Math.max(0, z-.7)
    }
  }
  const area = profiles[manifest.model]
  const radii = {camera:.25, follow:.12, spot:.40, g1:.24, tello:.18}
  const heights = {camera:[.85,6.5], follow:[.24,9], spot:[0,0], g1:[0,0], tello:[0,7]}
  const stride = manifest.contact.step / 2
  const probes = Array.from({length:12}, (_,i) => [Math.cos(i*Math.PI/6), Math.sin(i*Math.PI/6)])

  function inside(boxes, x, z) {
    return boxes.some(([x0,z0,x1,z1]) => x>=x0 && x<=x1 && z>=z0 && z<=z1)
  }
  function floor(x,z) {
    const [y,,known] = groundQuery(x,z,0)
    return known ? y : NaN
  }
  function allows(x,z,kind='camera') {
    if (!area || !inside(area.boxes,x,z) || area.exclude(x,z)) return false
    const [y,,known,room,solid] = groundQuery(x,z,0)
    if (!known || solid > .1) return false
    const radius = radii[kind]
    if (room >= radius) return true
    // The clearance texture also marks the lip of every stair as blocked.
    // Only at the modeled flights permit a step, with solid, void and
    // elevation checks around the body. No blanket exemption for stairs.
    if (!inside(area.stairs,x,z)) return false
    for (const r of radius === radii.follow ? [radius] : [radii.follow, radius]) {
      for (const [dx,dz] of probes) {
        const [h,,ok,,wall] = groundQuery(x+dx*r,z+dz*r,0)
        if (!ok || wall > .1 || Math.abs(h-y) > .24+.35*r) return false
      }
    }
    return true
  }
  function range(x,z,kind='camera') {
    const [low,high] = heights[kind]
    const y = floor(x,z)
    return [y+low, y+Math.min(high,area.roof(x,z))]
  }
  function constrain(x,y,z,kind) {
    const [low,high] = range(x,z,kind)
    return [x, Math.min(high,Math.max(low,y)), z]
  }
  // Reposition only on spawn or switching views. Ordinary movement never
  // searches past a wall for the next good position.
  function place([x,y,z],kind='camera') {
    if (allows(x,z,kind)) return constrain(x,y,z,kind)
    for (let i=1; i<=18; i++) {
      for (const [dx,dz] of probes) {
        const a=x+dx*.12*i, b=z+dz*.12*i
        if (allows(a,b,kind)) return constrain(a,y,b,kind)
      }
    }
    let nearest, best=Infinity
    for (const path of [manifest,...manifest.routes]) {
      for (const [[a,h,b]] of path.samples) {
        const d=(a-x)**2+(b-z)**2
        if (d < best && allows(a,b,kind)) {
          nearest=constrain(a,h,b,kind)
          best=d
        }
      }
    }
    if (!nearest) throw new Error('No traversable terrain for this campus.')
    return nearest
  }
  function move(from,to,kind='camera') {
    let [x,y,z]=from
    if (!allows(x,z,kind)) return place(from,kind)
    if (!to.every(Number.isFinite)) return constrain(x,y,z,kind)
    // Sweep even large wheel/pinch deltas at half a terrain cell per test.
    // Project blocked diagonals onto the remaining axis to slide along walls.
    const length=Math.hypot(to[0]-x,to[2]-z)
    const steps=Math.max(1,Math.ceil(length/stride))
    const dx=(to[0]-x)/steps, dz=(to[2]-z)/steps
    const dy=(to[1]-y)/steps
    let ground=floor(x,z)
    const [low,high]=heights[kind]
    function advance(a,b) {
      if (!allows(a,b,kind)) return false
      const level=floor(a,b)
      if (Math.abs(level-ground)>.24) return false
      // Follow slopes on foot. Keep drones at absolute altitude. Accumulate
      // ceiling corrections so a long gesture cannot jump through a roof.
      if (kind==='camera') y+=level-ground
      x=a; z=b; ground=level
      return true
    }
    for (let n=0; n<steps && n<8192; n++) {
      let moved=advance(x+dx,z+dz)
      if (!moved && dx && dz) {
        moved=Math.abs(dx)>=Math.abs(dz)
          ? advance(x+dx,z) || advance(x,z+dz)
          : advance(x,z+dz) || advance(x+dx,z)
      }
      if (!moved) return constrain(x,y+dy*(steps-n),z,kind)
      y=Math.min(ground+Math.min(high,area.roof(x,z)),Math.max(ground+low,y+dy))
    }
    return [x,y,z]
  }
  return Object.freeze({allows,floor,range,place,move})
}
