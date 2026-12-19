// A weekly contribution graph for the profile, drawn from GitHub's calendar.
// The initial offline version only links to the repositories, without sample metrics.
import { writeFileSync } from 'node:fs'

let seed=152
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
const pick=s=>s[Math.floor(random()*s.length)]
const alphabet='0XF45312A9067BCDEF01/01*<>{}01'.replace('<','+').replace('>','1')

function rain(n,d,w,op){
 seed=152
 let out='<g font-family="monospace" font-weight="bold">'
 for(let i=0;i<n;i++){
  let s=pick([15,16,18,19,21]),x=Math.round((i+.45)*w/n), y=Math.round(random()*d)
  let a=op(x)*(.48+random()*.67)
  const len=Math.min(Math.floor(d/s)-1,Math.round(6+random()*18))
  const letters=Array.from({length:len},()=>pick(alphabet))
  const col=letters.map((ch,j)=>`<tspan x="0" y="${s*j}" opacity="${(.07+.93*((j+1)/len)**2.4).toFixed(2)}"${j===len-1?' fill="#c2ffe6"':j>=len-3?' fill="#46ffad"':''}>${ch}</tspan>`).join('')
  const speed=((4+random()*8)*(d/960)).toFixed(2)
  out+=`<g transform="translate(${x} ${y})" opacity="${a.toFixed(2)}"><g style="animation:fall ${speed}s -${(random()*12).toFixed(2)}s linear infinite"><text id="s${i}" font-size="${s}" fill="#08ef91">${col}</text><use xlink:href="#s${i}" y="-${d}"/><use xlink:href="#s${i}" y="-${d*2}"/></g></g>\n`
 }
 return out+'</g>'
}
const css=d=>`@keyframes fall{to{transform:translateY(${d}px)}} @media(prefers-reduced-motion:reduce){*{animation:none!important}}`

export function panel(calendar) {
  const counts = calendar?.weeks.map(week =>
    week.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0))
  const peak = counts && Math.max(1, ...counts)
  const label = counts ? calendar.totalContributions.toLocaleString('en-US') + ' contributions' : 'More on GitHub'
  const caption = counts ? 'LAST 12 MONTHS  /  WEEKLY' : 'PUBLIC REPOSITORIES'
  const bars = Array.from({ length: counts?.length ?? 53 }, (_, i) => {
    const x = 374 + i * 8.2
    const h = counts ? 2 + 36 * counts[i] / peak : 3 + 29 * Math.abs(Math.sin(i / 5) * Math.cos(i / 3.4))
    const colour = counts ? (counts[i] ? '#27efa6' : '#1e403b') : 'url(#pulse)'
    return '<path d="M' + x.toFixed(1) + ' ' + (68 - h).toFixed(1) + 'v' + (2*h).toFixed(1) + '" stroke="' + colour + '"/>'
  }).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="210" viewBox="0 0 1600 210" role="img">
<title>${label} · ${caption}</title>
<defs><linearGradient id="pulse" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 37) scale(63)">
<stop stop-color="#ccffeb"/><stop offset=".5" stop-color="#32ffac"/><stop offset="1" stop-color="#046754"/></linearGradient></defs>
<style>${css(540)}</style>
<rect width="1600" height="210" fill="#010a08"/>
${rain(88,540,1600,x=>x<70||x>1535?.58:.17)}
<path d="M0 1H1600" stroke="#144331" stroke-width="2"/>
<g transform="translate(39 -10) scale(1.69)">
<text x="34" y="62" font-family="monospace" font-weight="700" font-size="27" letter-spacing="-.9" fill="#effff7">${label}</text>
<text x="35" y="96" font-family="monospace" font-size="18" letter-spacing="1.4" fill="#83bfa8">${caption}</text>
<g stroke-width="4.8" stroke-linecap="round">${bars}</g>
<path d="M837 80l25 -25m-24 0h24v24" stroke="#31f2ac" stroke-width="4" fill="none"/>
</g></svg>\n`
}

async function update() {
  const token = process.env.GITHUB_TOKEN
  const repo = process.env.GITHUB_REPOSITORY
  const owner = repo.split('/')[0]
  const api = 'https://api.github.com'
  async function request(path, body, method = 'POST') {
    const response = await fetch(api + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!response.ok) throw new Error(method + ' ' + path + ' failed with ' + response.status)
    const result = await response.json()
    if (result.errors) throw new Error('Could not read the GitHub contribution calendar')
    return result
  }
  const { data } = await request('/graphql', {
    query: `query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } }
        }
      }
    }`,
    variables: { login: owner }
  })
  const calendar = data.user.contributionsCollection.contributionCalendar
  if (!Number.isSafeInteger(calendar.totalContributions) || !calendar.weeks.length) throw new Error('Invalid calendar')
  const path = '/repos/' + repo + '/contents/assets/activity.svg'
  const file = await request(path, undefined, 'GET')
  const svg = panel(calendar)
  if (Buffer.from(file.content, 'base64').toString() === svg) return
  await request(path, {
    message: 'Refresh the weekly contribution graph',
    sha: file.sha,
    content: Buffer.from(svg).toString('base64')
  }, 'PUT')
}

if (process.argv.includes('--preview')) writeFileSync('assets/activity.svg', panel())
else if (process.argv.includes('--update')) await update()
