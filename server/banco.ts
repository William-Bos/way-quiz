import { randomInt } from 'node:crypto'

type Valor = string | number | null

export interface Consultas {
  um<T>(sql: string, ...valores: Valor[]): Promise<T | undefined>
  varios<T>(sql: string, ...valores: Valor[]): Promise<T[]>
  rodar(sql: string, ...valores: Valor[]): Promise<void>
}

export interface Banco extends Consultas {
  transacao<T>(acao: (dentro: Consultas) => Promise<T>): Promise<T>
  fechar(): Promise<void>
}

type Executor = (sql: string, valores: Valor[]) => Promise<unknown[]>

/** Os comandos usam `?`; o Postgres espera $1, $2… */
function consultas(executar: Executor): Consultas {
  const varios = async <T>(sql: string, ...valores: Valor[]) => {
    let n = 0
    return (await executar(sql.replace(/\?/g, () => `$${++n}`), valores)) as T[]
  }
  return {
    varios,
    um: async <T>(sql: string, ...valores: Valor[]) => (await varios<T>(sql, ...valores))[0],
    rodar: async (sql, ...valores) => { await varios(sql, ...valores) },
  }
}

/** Postgres de verdade (Supabase), usado no ar. */
export async function abrirPostgres(url: string): Promise<Banco> {
  const { default: pg } = await import('pg')
  // BIGINT vem como texto; aqui só guarda horário em milissegundos, que cabe em number.
  pg.types.setTypeParser(pg.types.builtins.INT8, Number)
  const endereco = new URL(url)
  const local = ['localhost', '127.0.0.1'].includes(endereco.hostname)
  // O certificado do Supabase é assinado por eles mesmos: a conexão é criptografada, sem conferir o emissor.
  endereco.searchParams.delete('sslmode')
  const pool = new pg.Pool({
    connectionString: endereco.href, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000,
    ssl: local ? false : { rejectUnauthorized: false },
  })
  pool.on('error', (erro) => console.error('Conexão com o banco caiu:', erro.message))
  return {
    ...consultas(async (sql, valores) => (await pool.query(sql, valores)).rows),
    async transacao(acao) {
      const cliente = await pool.connect()
      try {
        await cliente.query('BEGIN')
        const retorno = await acao(consultas(async (sql, valores) => (await cliente.query(sql, valores)).rows))
        await cliente.query('COMMIT')
        return retorno
      } catch (erro) {
        await cliente.query('ROLLBACK').catch(() => {})
        throw erro
      } finally {
        cliente.release()
      }
    },
    fechar: () => pool.end(),
  }
}

/** Postgres embutido, para rodar no computador sem instalar banco. Sem pasta, fica só na memória. */
export async function abrirEmbutido(pasta?: string): Promise<Banco> {
  const { PGlite } = await import('@electric-sql/pglite')
  const pglite = await PGlite.create(pasta)
  return {
    ...consultas(async (sql, valores) => (await pglite.query(sql, valores)).rows),
    transacao: (acao) => pglite.transaction((tx) =>
      acao(consultas(async (sql, valores) => (await tx.query(sql, valores)).rows))) as ReturnType<typeof acao>,
    fechar: () => pglite.close(),
  }
}

// Tudo fica no schema way_quiz: convive com outros projetos no mesmo banco e fora da API pública do Supabase.
const TABELAS = [
  `CREATE TABLE IF NOT EXISTS way_quiz.quiz (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo TEXT NOT NULL UNIQUE,
    titulo TEXT NOT NULL,
    descricao TEXT NOT NULL,
    cor TEXT NOT NULL,
    modo TEXT NOT NULL,
    situacao TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS way_quiz.pergunta (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    quiz_id INTEGER NOT NULL REFERENCES way_quiz.quiz(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL UNIQUE,
    ordem INTEGER NOT NULL,
    enunciado TEXT NOT NULL,
    opcoes TEXT NOT NULL,
    correta INTEGER NOT NULL,
    pontos INTEGER NOT NULL,
    tempo INTEGER NOT NULL,
    explicacao TEXT NOT NULL,
    dica TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS pergunta_do_quiz ON way_quiz.pergunta(quiz_id, ordem)',
  `CREATE TABLE IF NOT EXISTS way_quiz.jogador (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chave_hash TEXT NOT NULL UNIQUE,
    apelido TEXT NOT NULL,
    cor TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS way_quiz.participacao (
    quiz_id INTEGER NOT NULL REFERENCES way_quiz.quiz(id) ON DELETE CASCADE,
    jogador_id INTEGER NOT NULL REFERENCES way_quiz.jogador(id) ON DELETE CASCADE,
    entrou_em BIGINT NOT NULL,
    PRIMARY KEY (quiz_id, jogador_id)
  )`,
  `CREATE TABLE IF NOT EXISTS way_quiz.resposta (
    pergunta_id INTEGER NOT NULL REFERENCES way_quiz.pergunta(id) ON DELETE CASCADE,
    jogador_id INTEGER NOT NULL REFERENCES way_quiz.jogador(id) ON DELETE CASCADE,
    aberta_em BIGINT NOT NULL,
    respondida_em BIGINT,
    escolha INTEGER,
    acertou INTEGER NOT NULL DEFAULT 0,
    pontos INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (pergunta_id, jogador_id)
  )`,
  'CREATE INDEX IF NOT EXISTS resposta_do_jogador ON way_quiz.resposta(jogador_id)',
  `CREATE TABLE IF NOT EXISTS way_quiz.sessao_admin (
    chave_hash TEXT PRIMARY KEY,
    expira_em BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS way_quiz.tentativa_login (
    origem TEXT PRIMARY KEY,
    erros INTEGER NOT NULL,
    ate BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS way_quiz.senha_admin (
    unica INTEGER PRIMARY KEY DEFAULT 1 CHECK (unica = 1),
    sal TEXT NOT NULL,
    hash TEXT NOT NULL
  )`,
  'CREATE TABLE IF NOT EXISTS way_quiz.preparo (feito_em BIGINT NOT NULL)',
]

/** Cria o que faltar e, só na primeira vez da vida do banco, chama `naPrimeiraVez`. */
export async function preparar(banco: Banco, naPrimeiraVez?: (dentro: Consultas) => Promise<void>) {
  await banco.transacao(async (dentro) => {
    // Duas instâncias podem acordar juntas; uma espera a outra.
    await dentro.rodar('SELECT pg_advisory_xact_lock(727274)')
    await dentro.rodar('CREATE SCHEMA IF NOT EXISTS way_quiz')
    for (const tabela of TABELAS) await dentro.rodar(tabela)
    if (await dentro.um('SELECT 1 FROM way_quiz.preparo')) return
    await naPrimeiraVez?.(dentro)
    await dentro.rodar('INSERT INTO way_quiz.preparo VALUES (?)', Date.now())
  })
}

// Sem 0/O, 1/I/L: o código também pode ser digitado à mão.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export async function novoCodigo(banco: Consultas): Promise<string> {
  for (;;) {
    const codigo = Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join('')
    const usado = await banco.um(
      'SELECT 1 FROM way_quiz.quiz WHERE codigo = ? UNION SELECT 1 FROM way_quiz.pergunta WHERE codigo = ?', codigo, codigo)
    if (!usado) return codigo
  }
}
