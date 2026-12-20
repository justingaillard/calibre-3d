/**
 * Capture d'un écran de l'application, canevas WebGL compris, sans panneau d'aperçu (sessions cloud).
 * Lance Vite en développement, ouvre Chromium sans tête avec le rendu logiciel SwiftShader, attend
 * que la scène soit prête et enregistre une image.
 *
 *   node scripts/snap.mjs "#/atelier/chrono-roue-a-colonnes" shots/chrono.png [attente_ms] [largeur] [hauteur]
 *
 * Navigateur : Chromium de Playwright (`npx playwright install --with-deps chromium`, voir CLAUDE.md,
 * « Session cloud ») ou, en local, Chrome installé : SNAP_CHROME=1.
 */
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const [route = '#/', out = 'shots/snap.png', waitMs = '8000', w = '1440', h = '900'] = process.argv.slice(2)
mkdirSync(dirname(out), { recursive: true })

const server = await createServer({ server: { port: 5191 }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.SNAP_CHROME ? 'chrome' : undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
await page.goto(base + route.replace(/^\//, ''))
await page.waitForTimeout(Number(waitMs))
await page.screenshot({ path: out })
await browser.close()
await server.close()
console.log(`capture : ${out}`)
if (errors.length) console.log(`erreurs de la page :\n${errors.slice(0, 10).join('\n')}`)
