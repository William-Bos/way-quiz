import express, { type NextFunction, type Request, type Response } from 'express'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type {
  CasaCartela, Colocacao, Cor, DadosQuiz, PerguntaAdmin, PerguntaJogador, QuizAdmin, QuizAdminCompleto,
  QuizJogador, Resultados, ResultadoResposta,
} from '../comum/tipos.ts'
import { emTransacao, novoCodigo, type Banco } from './banco.ts'
import { Falha, lerJogador, lerPergunta, lerQuiz } from './validacao.ts'

export interface Opcoes {
  banco: Banco
  senhaAdmin: string
  /** Endereço que os celulares alcançam; vai dentro dos QR codes. */
  enderecoPublico: string
  agora?: () => number
  pastaSite?: string
}

interface LinhaQuiz extends DadosQuiz { id: number; codigo: string }
interface LinhaPergunta {
  id: number; quiz_id: number; codigo: string; ordem: number; enunciado: string; opcoes: string
  correta: number; pontos: number; tempo: number; explicacao: string; dica: string
}
interface LinhaResposta {
  pergunta_id: number; aberta_em: number; respondida_em: number | null; escolha: number | null
  acertou: number; pontos: number
}
interface LinhaJogador { id: number; apelido: string; cor: Cor }

const DOZE_HORAS = 12 * 60 * 60 * 1000
/** Folga para a resposta que saiu do celular no último segundo. */
const FOLGA_REDE = 1500

const hash = (texto: string) => createHash('sha256').update(texto).digest('hex')
const chaveDe = (req: Request) => /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''

export function criarApp({ banco, senhaAdmin, enderecoPublico, agora = Date.now, pastaSite }: Opcoes) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '50kb' }))

  const um = <T>(sql: string, ...v: (string | number)[]) => banco.prepare(sql).get(...v) as T | undefined
  const varios = <T>(sql: string, ...v: (string | number)[]) => banco.prepare(sql).all(...v) as T[]
  const rodar = (sql: string, ...v: (string | number | null)[]) => banco.prepare(sql).run(...v)

  // ---------- consultas compartilhadas ----------

  const perguntasDo = (quizId: number) =>
    varios<LinhaPergunta>('SELECT * FROM pergunta WHERE quiz_id = ? ORDER BY ordem', quizId)

  function ranking(quizId: number, jogadorId = 0): Colocacao[] {
    const linhas = varios<LinhaJogador & { pontos: number; acertos: number; respondidas: number; ms: number }>(
      `SELECT j.id, j.apelido, j.cor, COALESCE(SUM(r.pontos), 0) AS pontos, COALESCE(SUM(r.acertou), 0) AS acertos,
              COUNT(r.respondida_em) AS respondidas, COALESCE(SUM(r.respondida_em - r.aberta_em), 0) AS ms
         FROM participacao p
         JOIN jogador j ON j.id = p.jogador_id
         LEFT JOIN resposta r ON r.jogador_id = j.id AND r.respondida_em IS NOT NULL
              AND r.pergunta_id IN (SELECT id FROM pergunta WHERE quiz_id = p.quiz_id)
        WHERE p.quiz_id = ?
        GROUP BY j.id
        ORDER BY pontos DESC, respondidas DESC, ms ASC, p.entrou_em ASC`, quizId)
    return linhas.map((l, i) => ({
      posicao: i + 1, apelido: l.apelido, cor: l.cor, pontos: l.pontos, acertos: l.acertos,
      respondidas: l.respondidas, segundos: Math.round(l.ms / 1000), voce: l.id === jogadorId,
    }))
  }

  const SQL_QUIZ_ADMIN = `SELECT q.*,
      (SELECT COUNT(*) FROM pergunta WHERE quiz_id = q.id) AS totalPerguntas,
      (SELECT COUNT(*) FROM participacao WHERE quiz_id = q.id) AS jogadores FROM quiz q`

  function quizAdmin(id: number): QuizAdminCompleto {
    const quiz = um<QuizAdmin>(`${SQL_QUIZ_ADMIN} WHERE q.id = ?`, id)
    if (!quiz) throw new Falha(404, 'Esse quiz não existe mais.')
    const contagem = new Map(
      varios<{ pergunta_id: number; total: number }>(
        `SELECT pergunta_id, COUNT(*) AS total FROM resposta WHERE pergunta_id IN
           (SELECT id FROM pergunta WHERE quiz_id = ?) GROUP BY pergunta_id`, id,
      ).map((l) => [l.pergunta_id, l.total]),
    )
    const perguntas = perguntasDo(id).map<PerguntaAdmin>((p) => ({
      id: p.id, codigo: p.codigo, enunciado: p.enunciado, opcoes: JSON.parse(p.opcoes), correta: p.correta,
      pontos: p.pontos, tempo: p.tempo, explicacao: p.explicacao, dica: p.dica, respostas: contagem.get(p.id) ?? 0,
    }))
    return { ...quiz, perguntas }
  }

  function perguntaPorId(id: number): LinhaPergunta {
    const pergunta = um<LinhaPergunta>('SELECT * FROM pergunta WHERE id = ?', id)
    if (!pergunta) throw new Falha(404, 'Essa pergunta não existe mais.')
    return pergunta
  }

  // ---------- admin ----------

  const tentativas = new Map<string, { erros: number; ate: number }>()

  app.post('/api/admin/entrar', (req, res) => {
    const ip = req.ip ?? ''
    const anterior = tentativas.get(ip)
    const registro = anterior && anterior.ate > agora() ? anterior : { erros: 0, ate: agora() + 10 * 60 * 1000 }
    if (registro.erros >= 8) throw new Falha(429, 'Muitas tentativas. Espere 10 minutos e tente de novo.')
    const senha = String(req.body?.senha ?? '')
    if (!timingSafeEqual(Buffer.from(hash(senha)), Buffer.from(hash(senhaAdmin)))) {
      tentativas.set(ip, { ...registro, erros: registro.erros + 1 })
      throw new Falha(401, 'Senha incorreta.')
    }
    tentativas.delete(ip)
    const chave = randomBytes(32).toString('base64url')
    rodar('DELETE FROM sessao_admin WHERE expira_em < ?', agora())
    rodar('INSERT INTO sessao_admin VALUES (?, ?)', hash(chave), agora() + DOZE_HORAS)
    res.json({ chave })
  })

  const admin = express.Router()
  admin.use((req, _res, next) => {
    if (!um('SELECT 1 FROM sessao_admin WHERE chave_hash = ? AND expira_em > ?', hash(chaveDe(req)), agora()))
      throw new Falha(401, 'Entre de novo para continuar.')
    next()
  })

  admin.post('/sair', (req, res) => {
    rodar('DELETE FROM sessao_admin WHERE chave_hash = ?', hash(chaveDe(req)))
    res.status(204).end()
  })
  admin.get('/endereco', (_req, res) => { res.json({ endereco: enderecoPublico }) })
  admin.get('/quizzes', (_req, res) => { res.json(varios<QuizAdmin>(`${SQL_QUIZ_ADMIN} ORDER BY q.id DESC`)) })

  admin.post('/quizzes', (req, res) => {
    const d = lerQuiz(req.body)
    const { lastInsertRowid } = rodar(
      'INSERT INTO quiz (codigo, titulo, descricao, cor, modo, situacao) VALUES (?, ?, ?, ?, ?, ?)',
      novoCodigo(banco), d.titulo, d.descricao, d.cor, d.modo, 'rascunho')
    res.status(201).json(quizAdmin(Number(lastInsertRowid)))
  })
  admin.get('/quizzes/:id', (req, res) => { res.json(quizAdmin(Number(req.params.id))) })
  admin.put('/quizzes/:id', (req, res) => {
    const atual = quizAdmin(Number(req.params.id))
    const d = lerQuiz(req.body)
    if (d.situacao === 'aberto' && !atual.totalPerguntas) throw new Falha(400, 'Crie pelo menos uma pergunta antes de abrir.')
    rodar('UPDATE quiz SET titulo = ?, descricao = ?, cor = ?, modo = ?, situacao = ? WHERE id = ?',
      d.titulo, d.descricao, d.cor, d.modo, d.situacao, atual.id)
    res.json(quizAdmin(atual.id))
  })
  admin.delete('/quizzes/:id', (req, res) => {
    rodar('DELETE FROM quiz WHERE id = ?', Number(req.params.id))
    res.status(204).end()
  })

  admin.post('/quizzes/:id/perguntas', (req, res) => {
    const quiz = quizAdmin(Number(req.params.id))
    const d = lerPergunta(req.body)
    const { proxima } = um<{ proxima: number }>(
      'SELECT COALESCE(MAX(ordem), 0) + 1 AS proxima FROM pergunta WHERE quiz_id = ?', quiz.id)!
    rodar(`INSERT INTO pergunta (quiz_id, codigo, ordem, enunciado, opcoes, correta, pontos, tempo, explicacao, dica)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      quiz.id, novoCodigo(banco), proxima, d.enunciado, JSON.stringify(d.opcoes), d.correta, d.pontos, d.tempo,
      d.explicacao, d.dica)
    res.status(201).json(quizAdmin(quiz.id))
  })
  admin.put('/perguntas/:id', (req, res) => {
    const atual = perguntaPorId(Number(req.params.id))
    const d = lerPergunta(req.body)
    const respondida = um('SELECT 1 FROM resposta WHERE pergunta_id = ?', atual.id)
    if (respondida && JSON.parse(atual.opcoes).length !== d.opcoes.length)
      throw new Falha(409, 'Essa pergunta já tem respostas. Zere os resultados antes de mudar a quantidade de opções.')
    emTransacao(banco, () => {
      rodar(`UPDATE pergunta SET enunciado = ?, opcoes = ?, correta = ?, pontos = ?, tempo = ?, explicacao = ?, dica = ?
              WHERE id = ?`,
        d.enunciado, JSON.stringify(d.opcoes), d.correta, d.pontos, d.tempo, d.explicacao, d.dica, atual.id)
      // Corrigir o gabarito corrige também quem já respondeu.
      rodar(`UPDATE resposta SET acertou = (escolha IS ?), pontos = CASE WHEN escolha IS ? THEN ? ELSE 0 END
              WHERE pergunta_id = ? AND respondida_em IS NOT NULL`, d.correta, d.correta, d.pontos, atual.id)
    })
    res.json(quizAdmin(atual.quiz_id))
  })
  admin.delete('/perguntas/:id', (req, res) => {
    const { id, quiz_id } = perguntaPorId(Number(req.params.id))
    emTransacao(banco, () => {
      rodar('DELETE FROM pergunta WHERE id = ?', id)
      if (!perguntasDo(quiz_id).length) rodar("UPDATE quiz SET situacao = 'rascunho' WHERE id = ?", quiz_id)
    })
    res.json(quizAdmin(quiz_id))
  })
  admin.post('/perguntas/:id/mover', (req, res) => {
    const { id, quiz_id } = perguntaPorId(Number(req.params.id))
    const lista = perguntasDo(quiz_id)
    const de = lista.findIndex((p) => p.id === id)
    const vizinha = lista[req.body?.para === 'cima' ? de - 1 : de + 1]
    if (vizinha) emTransacao(banco, () => {
      rodar('UPDATE pergunta SET ordem = ? WHERE id = ?', vizinha.ordem, id)
      rodar('UPDATE pergunta SET ordem = ? WHERE id = ?', lista[de].ordem, vizinha.id)
    })
    res.json(quizAdmin(quiz_id))
  })

  admin.get('/quizzes/:id/resultados', (req, res) => {
    const quiz = quizAdmin(Number(req.params.id))
    const respostas = varios<{ pergunta_id: number; escolha: number | null }>(
      `SELECT pergunta_id, escolha FROM resposta WHERE respondida_em IS NOT NULL
          AND pergunta_id IN (SELECT id FROM pergunta WHERE quiz_id = ?)`, quiz.id)
    const resultado: Resultados = {
      ranking: ranking(quiz.id),
      perguntas: quiz.perguntas.map(({ id, enunciado, opcoes, correta }) => {
        const daqui = respostas.filter((r) => r.pergunta_id === id)
        return {
          id, enunciado, opcoes, correta,
          escolhas: opcoes.map((_, i) => daqui.filter((r) => r.escolha === i).length),
          semTempo: daqui.filter((r) => r.escolha === null).length,
        }
      }),
    }
    res.json(resultado)
  })
  admin.delete('/quizzes/:id/resultados', (req, res) => {
    const { id } = quizAdmin(Number(req.params.id))
    emTransacao(banco, () => {
      rodar('DELETE FROM resposta WHERE pergunta_id IN (SELECT id FROM pergunta WHERE quiz_id = ?)', id)
      rodar('DELETE FROM participacao WHERE quiz_id = ?', id)
    })
    res.status(204).end()
  })
  app.use('/api/admin', admin)

  // ---------- jogador ----------

  function jogadorDe(req: Request): LinhaJogador {
    const jogador = um<LinhaJogador>('SELECT id, apelido, cor FROM jogador WHERE chave_hash = ?', hash(chaveDe(req)))
    if (!jogador) throw new Falha(401, 'Escolha um apelido para jogar.')
    return jogador
  }

  function entrar(quiz: LinhaQuiz, jogador: LinhaJogador) {
    if (quiz.situacao === 'rascunho') throw new Falha(403, 'Esse quiz ainda não foi aberto. Tente daqui a pouco.')
    if (quiz.situacao === 'aberto')
      rodar('INSERT OR IGNORE INTO participacao VALUES (?, ?, ?)', quiz.id, jogador.id, agora())
  }

  const respostasDo = (quizId: number, jogadorId: number) => new Map(
    varios<LinhaResposta>(
      `SELECT * FROM resposta WHERE jogador_id = ? AND pergunta_id IN (SELECT id FROM pergunta WHERE quiz_id = ?)`,
      jogadorId, quizId).map((r) => [r.pergunta_id, r]))

  function cartela(quiz: LinhaQuiz, jogador: LinhaJogador): QuizJogador {
    const perguntas = perguntasDo(quiz.id)
    const respostas = respostasDo(quiz.id, jogador.id)
    const seguinte = perguntas.find((p) => !respostas.get(p.id)?.respondida_em)
    const casas = perguntas.map<CasaCartela>((p, i) => {
      const r = respostas.get(p.id)
      const estado = r?.respondida_em ? (r.acertou ? 'acertou' : 'errou')
        : r || (quiz.modo === 'sequencia' && p === seguinte) ? 'liberada' : 'escondida'
      return {
        numero: i + 1, estado, pontos: p.pontos,
        codigo: estado === 'escondida' ? null : p.codigo,
        dica: quiz.modo === 'caca' && estado === 'escondida' ? p.dica : '',
      }
    })
    return {
      codigo: quiz.codigo, titulo: quiz.titulo, descricao: quiz.descricao, cor: quiz.cor, modo: quiz.modo,
      situacao: quiz.situacao, casas,
      pontos: [...respostas.values()].reduce((soma, r) => soma + r.pontos, 0),
      pontosPossiveis: perguntas.reduce((soma, p) => soma + p.pontos, 0),
      ranking: ranking(quiz.id, jogador.id),
    }
  }

  function perguntaPorCodigo(codigo: string) {
    const pergunta = um<LinhaPergunta>('SELECT * FROM pergunta WHERE codigo = ?', codigo.toUpperCase())
    if (!pergunta) throw new Falha(404, 'Não achamos nenhuma pergunta com esse código.')
    return { pergunta, quiz: um<LinhaQuiz>('SELECT * FROM quiz WHERE id = ?', pergunta.quiz_id)! }
  }

  const respostaDe = (perguntaId: number, jogadorId: number) =>
    um<LinhaResposta>('SELECT * FROM resposta WHERE pergunta_id = ? AND jogador_id = ?', perguntaId, jogadorId)

  function gravar(pergunta: LinhaPergunta, jogadorId: number, escolha: number | null, quando: number) {
    const acertou = escolha === pergunta.correta
    rodar(`UPDATE resposta SET respondida_em = ?, escolha = ?, acertou = ?, pontos = ?
            WHERE pergunta_id = ? AND jogador_id = ? AND respondida_em IS NULL`,
      quando, escolha, acertou ? 1 : 0, acertou ? pergunta.pontos : 0, pergunta.id, jogadorId)
  }

  const resultadoDe = (pergunta: LinhaPergunta, r: LinhaResposta): ResultadoResposta => ({
    acertou: r.acertou === 1, escolha: r.escolha, correta: pergunta.correta, pontos: r.pontos,
    explicacao: pergunta.explicacao,
  })

  const passouDoTempo = (p: LinhaPergunta, r: LinhaResposta) =>
    p.tempo > 0 && agora() - r.aberta_em > p.tempo * 1000 + FOLGA_REDE

  app.post('/api/jogador', (req, res) => {
    const d = lerJogador(req.body)
    const chave = randomBytes(24).toString('base64url')
    rodar('INSERT INTO jogador (chave_hash, apelido, cor) VALUES (?, ?, ?)', hash(chave), d.apelido, d.cor)
    res.status(201).json({ chave, ...d })
  })
  app.put('/api/jogador', (req, res) => {
    const { id } = jogadorDe(req)
    const d = lerJogador(req.body)
    rodar('UPDATE jogador SET apelido = ?, cor = ? WHERE id = ?', d.apelido, d.cor, id)
    res.json(d)
  })

  app.get('/api/meus-quizzes', (req, res) => {
    const jogador = jogadorDe(req)
    const quizzes = varios<LinhaQuiz>(
      `SELECT q.* FROM quiz q JOIN participacao p ON p.quiz_id = q.id
        WHERE p.jogador_id = ? AND q.situacao <> 'rascunho' ORDER BY p.entrou_em DESC`, jogador.id)
    res.json(quizzes.map((q) => cartela(q, jogador)))
  })

  /** Diz para onde um QR (ou código digitado) leva. */
  app.get('/api/codigo/:codigo', (req, res) => {
    const codigo = req.params.codigo.toUpperCase()
    if (um('SELECT 1 FROM quiz WHERE codigo = ?', codigo)) return void res.json({ tipo: 'quiz', codigo })
    if (um('SELECT 1 FROM pergunta WHERE codigo = ?', codigo)) return void res.json({ tipo: 'pergunta', codigo })
    throw new Falha(404, 'Esse código não é de nenhum quiz daqui.')
  })

  app.get('/api/quiz/:codigo', (req, res) => {
    const jogador = jogadorDe(req)
    const quiz = um<LinhaQuiz>('SELECT * FROM quiz WHERE codigo = ?', req.params.codigo.toUpperCase())
    if (!quiz) throw new Falha(404, 'Não achamos esse quiz.')
    entrar(quiz, jogador)
    res.json(cartela(quiz, jogador))
  })

  app.post('/api/pergunta/:codigo/abrir', (req, res) => {
    const jogador = jogadorDe(req)
    const { pergunta, quiz } = perguntaPorCodigo(req.params.codigo)
    entrar(quiz, jogador)
    let resposta = respostaDe(pergunta.id, jogador.id)
    if (!resposta?.respondida_em && quiz.situacao === 'encerrado') throw new Falha(403, 'Esse quiz já foi encerrado.')
    if (!resposta) {
      rodar('INSERT INTO resposta (pergunta_id, jogador_id, aberta_em) VALUES (?, ?, ?)', pergunta.id, jogador.id, agora())
    } else if (!resposta.respondida_em && passouDoTempo(pergunta, resposta)) {
      gravar(pergunta, jogador.id, null, resposta.aberta_em + pergunta.tempo * 1000)
    }
    resposta = respostaDe(pergunta.id, jogador.id)!
    const lista = perguntasDo(quiz.id)
    const corpo: PerguntaJogador = {
      codigo: pergunta.codigo,
      numero: lista.findIndex((p) => p.id === pergunta.id) + 1,
      total: lista.length,
      quiz: { codigo: quiz.codigo, titulo: quiz.titulo, modo: quiz.modo },
      enunciado: pergunta.enunciado, opcoes: JSON.parse(pergunta.opcoes), pontos: pergunta.pontos, tempo: pergunta.tempo,
      restaMs: pergunta.tempo ? Math.max(0, resposta.aberta_em + pergunta.tempo * 1000 - agora()) : null,
      resultado: resposta.respondida_em ? resultadoDe(pergunta, resposta) : null,
    }
    res.json(corpo)
  })

  app.post('/api/pergunta/:codigo/responder', (req, res) => {
    const jogador = jogadorDe(req)
    const { pergunta, quiz } = perguntaPorCodigo(req.params.codigo)
    const resposta = respostaDe(pergunta.id, jogador.id)
    if (!resposta) throw new Falha(409, 'Escaneie o QR code antes de responder.')
    if (!resposta.respondida_em) {
      if (quiz.situacao !== 'aberto') throw new Falha(403, 'Esse quiz já foi encerrado.')
      const escolha = req.body?.escolha ?? null
      if (escolha !== null && !(Number.isInteger(escolha) && escolha >= 0 && escolha < JSON.parse(pergunta.opcoes).length))
        throw new Falha(400, 'Escolha uma das opções.')
      const tarde = passouDoTempo(pergunta, resposta)
      gravar(pergunta, jogador.id, tarde ? null : escolha,
        tarde ? resposta.aberta_em + pergunta.tempo * 1000 : agora())
    }
    res.json(resultadoDe(pergunta, respostaDe(pergunta.id, jogador.id)!))
  })

  app.use('/api', () => { throw new Falha(404, 'Endereço não encontrado.') })

  // ---------- site ----------

  if (pastaSite && existsSync(pastaSite)) {
    app.use(express.static(pastaSite, {
      setHeaders: (res, arquivo) => {
        if (arquivo.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        else res.setHeader('Cache-Control', 'no-cache')
      },
    }))
    app.use((_req, res) => { res.sendFile(resolve(pastaSite, 'index.html')) })
  }

  app.use((erro: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (erro instanceof Falha) return void res.status(erro.status).json({ erro: erro.message })
    if (erro.status && erro.status < 500) return void res.status(erro.status).json({ erro: 'Pedido inválido.' })
    console.error(erro)
    res.status(500).json({ erro: 'Algo deu errado aqui do nosso lado. Tente de novo.' })
  })

  return app
}
