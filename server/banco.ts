import { DatabaseSync } from 'node:sqlite'
import { randomInt } from 'node:crypto'

const ESQUEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS quiz (
  id INTEGER PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  cor TEXT NOT NULL,
  modo TEXT NOT NULL,
  situacao TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pergunta (
  id INTEGER PRIMARY KEY,
  quiz_id INTEGER NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL UNIQUE,
  ordem INTEGER NOT NULL,
  enunciado TEXT NOT NULL,
  opcoes TEXT NOT NULL,
  correta INTEGER NOT NULL,
  pontos INTEGER NOT NULL,
  tempo INTEGER NOT NULL,
  explicacao TEXT NOT NULL,
  dica TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS pergunta_do_quiz ON pergunta(quiz_id, ordem);
CREATE TABLE IF NOT EXISTS jogador (
  id INTEGER PRIMARY KEY,
  chave_hash TEXT NOT NULL UNIQUE,
  apelido TEXT NOT NULL,
  cor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS participacao (
  quiz_id INTEGER NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
  jogador_id INTEGER NOT NULL REFERENCES jogador(id) ON DELETE CASCADE,
  entrou_em INTEGER NOT NULL,
  PRIMARY KEY (quiz_id, jogador_id)
);
CREATE TABLE IF NOT EXISTS resposta (
  pergunta_id INTEGER NOT NULL REFERENCES pergunta(id) ON DELETE CASCADE,
  jogador_id INTEGER NOT NULL REFERENCES jogador(id) ON DELETE CASCADE,
  aberta_em INTEGER NOT NULL,
  respondida_em INTEGER,
  escolha INTEGER,
  acertou INTEGER NOT NULL DEFAULT 0,
  pontos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (pergunta_id, jogador_id)
);
CREATE TABLE IF NOT EXISTS sessao_admin (
  chave_hash TEXT PRIMARY KEY,
  expira_em INTEGER NOT NULL
);
`

export type Banco = DatabaseSync

export function abrirBanco(caminho: string): Banco {
  const banco = new DatabaseSync(caminho)
  banco.exec(ESQUEMA)
  return banco
}

export function emTransacao<T>(banco: Banco, acao: () => T): T {
  banco.exec('BEGIN')
  try {
    const retorno = acao()
    banco.exec('COMMIT')
    return retorno
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
}

// Sem 0/O, 1/I/L: o código também pode ser digitado à mão.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function novoCodigo(banco: Banco): string {
  for (;;) {
    const codigo = Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join('')
    const usado = banco
      .prepare('SELECT 1 FROM quiz WHERE codigo = ? UNION SELECT 1 FROM pergunta WHERE codigo = ?')
      .get(codigo, codigo)
    if (!usado) return codigo
  }
}
