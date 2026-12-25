import type { IncomingMessage, ServerResponse } from 'node:http'
import { criarApp } from './app.ts'
import { abrirPostgres, preparar } from './banco.ts'
import { criarExemplos } from './exemplos.ts'

/** Problema de configuração que o dono do site resolve no painel da Vercel. */
class Configuracao extends Error {}

async function iniciar() {
  const { DATABASE_URL, SENHA_ADMIN, ENDERECO_PUBLICO, SEM_EXEMPLOS, VERCEL_PROJECT_PRODUCTION_URL } = process.env
  const faltam = Object.entries({ DATABASE_URL, SENHA_ADMIN }).filter(([, valor]) => !valor).map(([nome]) => nome)
  if (faltam.length) throw new Configuracao(`Falta configurar ${faltam.join(' e ')} na Vercel e publicar de novo.`)
  const banco = await abrirPostgres(DATABASE_URL!)
  try {
    await preparar(banco, SEM_EXEMPLOS === '1' ? undefined : criarExemplos)
  } catch (erro) {
    await banco.fechar().catch(() => {})
    throw erro
  }
  const app = criarApp({
    banco,
    senhaAdmin: SENHA_ADMIN!,
    enderecoPublico: ENDERECO_PUBLICO?.replace(/\/$/, '') ?? `https://${VERCEL_PROJECT_PRODUCTION_URL}`,
  })
  // A Vercel fica na frente e informa o IP de quem chamou.
  app.set('trust proxy', 1)
  return app
}

let pronto: ReturnType<typeof iniciar> | undefined

export default async function atender(req: IncomingMessage, res: ServerResponse) {
  try {
    pronto ??= iniciar()
    ;(await pronto)(req, res)
  } catch (erro) {
    // Banco pausado ou fora do ar: a próxima visita tenta de novo.
    pronto = undefined
    console.error(erro)
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({
      erro: erro instanceof Configuracao ? erro.message : 'O banco de dados não respondeu. Confira a DATABASE_URL e tente de novo.',
    }))
  }
}
