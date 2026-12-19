// A weekly contribution graph for the profile, drawn from GitHub's calendar.
// The initial offline version only links to the repositories, without sample metrics.
import { writeFileSync } from 'node:fs'

// Use a single, static dot-matrix pattern behind the weekly chart.
// Each column is a mask of six five-bit rows, like the rain in the banner.
function matrix() {
  const glyphs = [
    [14, 19, 21, 25, 17, 14], [4, 12, 4, 4, 4, 14],
    [14, 17, 1, 6, 8, 31], [31, 16, 30, 16, 16, 16],
    [17, 10, 4, 4, 10, 17], [14, 17, 17, 31, 17, 17],
    [14, 17, 14, 17, 17, 14], [15, 16, 14, 1, 1, 30]
  ]
  const dots = glyphs.map((rows, i) => {
    let d = ''
    rows.forEach((mask, y) => {
      for (let x = 0; x < 5; x++)
        if (mask & (16 >> x)) d += 'M' + x*4 + ' ' + y*4 + 'h.02'
    })
    return '<path id="digit' + i + '" d="' + d + '"/>'
  }).join('')
  let columns = ''
  for (let col = 0; col < 10; col++) {
    for (let j = 0; j < 7; j++) {
      const y = ((col * col * 17 + j * 32) % 256) - 23
      const level = ((j + col * 3) % 7 + 1) * 0.022
      columns += '<use xlink:href="#digit' + ((j * 7 + col * 3 + j * col) % glyphs.length) +
        '" x="' + (10 + col*40) + '" y="' + y + '" opacity="' + level.toFixed(2) + '"/>'
    }
  }
  return '<defs>' + dots + '<pattern id="matrix" width="400" height="256" patternUnits="userSpaceOnUse">' +
    '<g stroke="#46ffab" stroke-linecap="round" stroke-width="3">' + columns + '</g></pattern></defs>' +
    '<rect width="1600" height="210" fill="url(#matrix)"/>'
}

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

<rect width="1600" height="210" fill="#010a08"/>
${matrix()}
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
  const path = '/repos/' + repo + '/contents/assets/weekly.svg'
  const file = await request(path, undefined, 'GET')
  const svg = panel(calendar)
  if (Buffer.from(file.content, 'base64').toString() === svg) return
  await request(path, {
    message: 'Refresh the weekly contribution graph',
    sha: file.sha,
    content: Buffer.from(svg).toString('base64')
  }, 'PUT')
}

if (process.argv.includes('--preview')) writeFileSync('assets/weekly.svg', panel())
else if (process.argv.includes('--update')) await update()
