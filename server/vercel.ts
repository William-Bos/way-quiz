import type { IncomingMessage, ServerResponse } from 'node:http'
import { criarApp } from './app.ts'
import { abrirEmbutido, abrirPostgres, preparar } from './banco.ts'
import { criarExemplos } from './exemplos.ts'

async function iniciar() {
  const { DATABASE_URL, POSTGRES_URL, SENHA_ADMIN, ENDERECO_PUBLICO, SEM_EXEMPLOS, VERCEL_PROJECT_PRODUCTION_URL } = process.env
  // POSTGRES_URL é o nome que a integração do Supabase com a Vercel preenche sozinha.
  const conexao = DATABASE_URL || POSTGRES_URL
  // Sem banco ligado, sobe um na memória só para dar para ver o app: os dados somem quando a função dorme.
  const banco = conexao ? await abrirPostgres(conexao) : await abrirEmbutido()
  try {
    await preparar(banco, SEM_EXEMPLOS === '1' ? undefined : criarExemplos)
  } catch (erro) {
    await banco.fechar().catch(() => {})
    throw erro
  }
  const app = criarApp({
    banco,
    senhaAdmin: SENHA_ADMIN || (conexao ? undefined : 'way123'),
    modoTeste: !conexao && !SENHA_ADMIN,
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
    res.end(JSON.stringify({ erro: 'O banco de dados não respondeu. Confira a conexão e tente de novo.' }))
  }
}
