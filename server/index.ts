import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { networkInterfaces } from 'node:os'
import { join, resolve } from 'node:path'
import { generate } from 'selfsigned'
import { criarApp } from './app.ts'
import { abrirEmbutido, abrirPostgres, preparar } from './banco.ts'
import { criarExemplos } from './exemplos.ts'

const raiz = resolve(import.meta.dirname, '..')
const pasta = resolve(process.env.PASTA_DADOS ?? join(raiz, 'dados'))
const porta = Number(process.env.PORT ?? 3000)
const portaSegura = Number(process.env.PORTA_HTTPS ?? 3443)
// Hospedado, o HTTPS vem do provedor e o endereço é conhecido.
const enderecoFixo = process.env.ENDERECO_PUBLICO?.replace(/\/$/, '')

const ip = Object.values(networkInterfaces()).flat()
  .find((r) => r && r.family === 'IPv4' && !r.internal)?.address ?? 'localhost'

/** O navegador só libera a câmera em HTTPS; na rede local usamos um certificado próprio. */
async function certificado() {
  const arquivo = join(pasta, `certificado-${ip}.json`)
  if (existsSync(arquivo)) {
    const salvo = JSON.parse(readFileSync(arquivo, 'utf8'))
    if (salvo.validoAte > Date.now()) return salvo
  }
  const validoAte = Date.now() + 365 * 24 * 60 * 60 * 1000
  const { private: key, cert } = await generate([{ name: 'commonName', value: 'Way Quiz' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: new Date(validoAte),
    extensions: [{
      name: 'subjectAltName',
      altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: ip === 'localhost' ? '127.0.0.1' : ip }],
    }],
  })
  const novo = { key, cert, validoAte }
  writeFileSync(arquivo, JSON.stringify(novo), { mode: 0o600 })
  return novo
}

mkdirSync(pasta, { recursive: true })
const banco = process.env.DATABASE_URL
  ? await abrirPostgres(process.env.DATABASE_URL)
  : await abrirEmbutido(join(pasta, 'banco'))
await preparar(banco, process.env.SEM_EXEMPLOS === '1' ? undefined : criarExemplos)

const senhaAdmin = process.env.SENHA_ADMIN ?? 'way123'
if (enderecoFixo && !process.env.SENHA_ADMIN) throw new Error('Defina SENHA_ADMIN antes de publicar o Way Quiz.')

const app = criarApp({
  banco,
  senhaAdmin,
  enderecoPublico: enderecoFixo ?? `https://${ip}:${portaSegura}`,
  pastaSite: join(raiz, 'dist'),
})

app.listen(porta, () => console.log(`Neste computador:  http://localhost:${porta}`))
if (!enderecoFixo) {
  createServer(await certificado(), app).listen(portaSegura, () =>
    console.log(`No celular (mesmo Wi-Fi): https://${ip}:${portaSegura}`))
}
