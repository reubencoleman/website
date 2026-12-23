import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const origin = 'https://reubenacoleman.com'
const root = origin + '/'
const env = { ...process.env }
delete env.BASE_URL
delete env.READTHEDOCS_CANONICAL_URL
const out = '_build/html'
const cache = '_build/templates/site/myst/book-theme'
const bundle = 'tools/book-theme.tar.xz'
const digest = createHash('sha256').update(readFileSync(bundle)).digest('hex')
if (digest !== 'ced7f99bfd33e5388e8478cccf0b0208479d89dff0a3729f0953b75e7b37c92a') {
  throw new Error('Unexpected Book Theme archive. Restore the bundled version before building.')
}
// Clear only generated output so old drafts cannot end up in the public site.
for (const dir of ['_build/site', out, cache]) rmSync(dir, { recursive: true, force: true })
mkdirSync(cache, { recursive: true })
execFileSync('tar', ['-xJf',bundle,'-C',cache], {stdio:'inherit'})
execFileSync(process.execPath, ['node_modules/mystmd/dist/myst.cjs','build','--html','--ci','--strict'], {
  stdio: 'inherit', env
})

const paths = readdirSync(out, {recursive:true}).filter(p => p.endsWith('.html') || p.endsWith('.json'))
const urls = []
for (const path of paths) {
  const file = join(out,path)
  let data = readFileSync(file,'utf8').replaceAll('http://pre.render',origin)
  if (path.endsWith('.html')) {
    const route = path.replaceAll('\\','/').replace(/index\.html$/, '')
    const url = root + route
    urls.push(url)
    if (!data.includes('rel="canonical"')) data = data.replace('</head>', '<link rel="canonical" href="' + url + '"/></head>')
    for (const match of data.matchAll(/(?:href|src|poster)="(\/[^"]*)"/g)) {
      const u = new URL(match[1],root)
      if (u.origin !== origin || u.pathname.startsWith('/website/') || u.pathname.startsWith('/reubenacoleman/')) throw Error('Invalid URL '+u.href)
      const target = join(out,decodeURIComponent(u.pathname.slice(1)))
      if (!existsSync(target)) throw Error('Missing URL '+u.href+' in '+path)
    }
  } else JSON.parse(data)
  if (data.includes('chuckcoleman.github.io') || data.includes('_public..')) throw Error('Invalid link in '+path)
  writeFileSync(file,data)
}
for (const route of ['', 'pages/featured/', 'pages/about-me/', 'pages/recording-studio-photos/']) {
  if (!urls.includes(root+route)) throw Error('Missing output for '+root+route)
}
const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls.sort().map(url => '  <url><loc>'+url+'</loc></url>'), '</urlset>', '']
writeFileSync(join(out,'sitemap.xml'),sitemap.join('\n'))
writeFileSync(join(out,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+root+'sitemap.xml\n')
writeFileSync(join(out,'.nojekyll'),'')
console.log('Verified '+urls.length+' pages in '+out+' for '+root)
