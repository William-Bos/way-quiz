/** Monta a pasta que a Vercel publica (Build Output API): o site e uma função só com a API. */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const saida = '.vercel/output'
const funcao = `${saida}/functions/api.func`
const json = (arquivo: string, dados: unknown) => writeFileSync(arquivo, JSON.stringify(dados, null, 2))

rmSync(saida, { recursive: true, force: true })
mkdirSync(funcao, { recursive: true })
cpSync('dist', `${saida}/static`, { recursive: true })

await build({
  entryPoints: ['server/vercel.ts'],
  outfile: `${funcao}/index.mjs`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  // O banco embutido vai copiado abaixo, porque carrega arquivos próprios; o outro é opcional do pg.
  external: ['@electric-sql/pglite', 'pg-native'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
})
cpSync('node_modules/@electric-sql/pglite', `${funcao}/node_modules/@electric-sql/pglite`, {
  recursive: true,
  filter: (arquivo) => !/\.(map|cjs|d\.ts|d\.cts)$/.test(arquivo),
})
json(`${funcao}/.vc-config.json`, { runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false })
json(`${saida}/config.json`, {
  version: 3,
  routes: [
    { src: '/assets/.*', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/api(/.*)?', dest: '/api' },
    { handle: 'filesystem' },
  ],
})
