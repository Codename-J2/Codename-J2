// A weekly contribution graph for the profile, drawn from GitHub's calendar.
// The initial offline version only links to the repositories, without sample metrics.
import { writeFileSync } from 'node:fs'

export function panel(calendar) {
  const counts = calendar?.weeks.map(week =>
    week.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0))
  const peak = counts && Math.max(1, ...counts)
  const label = counts ? calendar.totalContributions.toLocaleString('en-US') + ' contributions' : 'More on GitHub'
  const caption = counts ? 'PAST YEAR  /  BY WEEK' : 'PUBLIC REPOSITORIES'
  const bars = Array.from({ length: counts?.length ?? 53 }, (_, i) => {
    const x = 374 + i * 8.2
    const h = counts ? 2 + 36 * counts[i] / peak : 3 + 29 * Math.abs(Math.sin(i / 5) * Math.cos(i / 3.4))
    const colour = counts ? (counts[i] ? '#ff4055' : '#5a575f') : 'url(#pulse)'
    return '<path d="M' + x.toFixed(1) + ' ' + (68 - h).toFixed(1) + 'v' + (2*h).toFixed(1) + '" stroke="' + colour + '"/>'
  }).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="136" viewBox="0 0 900 136" role="img">
<title>${label} · ${caption}</title>
<defs><linearGradient id="pulse" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 37) scale(63)">
<stop stop-color="#ffd3d5"/><stop offset=".5" stop-color="#ff334b"/><stop offset="1" stop-color="#760014"/></linearGradient></defs>
<rect width="900" height="136" rx="11" fill="#0c0c0f"/>
<text x="34" y="62" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="31" letter-spacing="-.9" fill="#fafafa">${label}</text>
<text x="35" y="96" font-family="monospace" font-size="18" letter-spacing="1.4" fill="#c2bfc6">${caption}</text>
<g stroke-width="4.8" stroke-linecap="round">${bars}</g>
<path d="M837 80l25 -25m-24 0h24v24" stroke="#ff4054" stroke-width="4" fill="none"/>
</svg>\n`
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
