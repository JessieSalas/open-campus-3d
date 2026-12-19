// Portion of the remaining swing to consume during this substep. Reserve
// the ends of the vertical arc for toe-off and touchdown. Even with the
// lowest arc (32 mm), a 0.5 mm ground tolerance spans <4.1% of that arc.
// The quintic's factored tail avoids subtracting nearly equal values.
const liftFraction=.043
const progress=u=>Math.max(0,Math.min(1,(u-liftFraction)/(1-2*liftFraction)))
const tail=u=>(1-u)**3*(1+3*u+6*u*u)
export function swingStep(beat,stance,increment){
  const v=(beat+(beat<stance?1:0)-stance)/(1-stance)
  const previous=progress(v-increment/(1-stance)),now=progress(v)
  return previous===1?0:1-tail(now)/tail(previous)
}
