export function puzzle(round, kind = round % 2 ? 'digits' : 'tiles') {
  const bag = Array.from({length:16}, (_,i)=>i)
  const size = Math.min(12, 4 + round)
  const target = Array.from({length:size}, () => kind === 'digits'
    ? Math.floor(Math.random()*10)
    : bag.splice(Math.floor(Math.random()*bag.length),1)[0])
  return {kind, target, size, study:Math.max(1500, 4300-round*300), recall:10000}
}

export function score({kind,target}, input) {
  return target.reduce((sum,x,i)=>sum + Number(kind === 'digits' ? input[i] === x : input.includes(x)),0)
}
