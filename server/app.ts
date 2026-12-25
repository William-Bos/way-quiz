import express, { type NextFunction, type Request, type Response } from 'express'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type {
  CasaCartela, Colocacao, Cor, DadosQuiz, PerguntaAdmin, PerguntaJogador, QuizAdmin, QuizAdminCompleto,
  QuizJogador, Resultados, ResultadoResposta,
} from '../comum/tipos.ts'
import { novoCodigo, type Banco } from './banco.ts'
import { Falha, lerJogador, lerPergunta, lerQuiz } from './validacao.ts'

export interface Opcoes {
  banco: Banco
  /** Sem ela, quem abre a área do organizador pela primeira vez cria a senha. */
  senhaAdmin?: string
  /** Sem banco ligado: a tela de entrada mostra a senha e avisa que os dados somem. */
  modoTeste?: boolean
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

export function criarApp({ banco, senhaAdmin, modoTeste = false, enderecoPublico, agora = Date.now, pastaSite }: Opcoes) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '50kb' }))

  const { um, varios, rodar } = banco

  // ---------- consultas compartilhadas ----------

  const perguntasDo = (quizId: number) =>
    varios<LinhaPergunta>('SELECT * FROM way_quiz.pergunta WHERE quiz_id = ? ORDER BY ordem', quizId)

  async function ranking(quizId: number, jogadorId = 0): Promise<Colocacao[]> {
    const linhas = await varios<LinhaJogador & { pontos: number; acertos: number; respondidas: number; ms: number }>(
      `SELECT j.id, j.apelido, j.cor, COALESCE(SUM(r.pontos), 0)::int AS pontos, COALESCE(SUM(r.acertou), 0)::int AS acertos,
              COUNT(r.respondida_em)::int AS respondidas, COALESCE(SUM(r.respondida_em - r.aberta_em), 0)::bigint AS ms
         FROM way_quiz.participacao p
         JOIN way_quiz.jogador j ON j.id = p.jogador_id
         LEFT JOIN way_quiz.resposta r ON r.jogador_id = j.id AND r.respondida_em IS NOT NULL
              AND r.pergunta_id IN (SELECT id FROM way_quiz.pergunta WHERE quiz_id = p.quiz_id)
        WHERE p.quiz_id = ?
        GROUP BY j.id, p.entrou_em
        ORDER BY pontos DESC, respondidas DESC, ms ASC, p.entrou_em ASC`, quizId)
    return linhas.map((l, i) => ({
      posicao: i + 1, apelido: l.apelido, cor: l.cor, pontos: l.pontos, acertos: l.acertos,
      respondidas: l.respondidas, segundos: Math.round(l.ms / 1000), voce: l.id === jogadorId,
    }))
  }

  const SQL_QUIZ_ADMIN = `SELECT q.*,
      (SELECT COUNT(*)::int FROM way_quiz.pergunta WHERE quiz_id = q.id) AS "totalPerguntas",
      (SELECT COUNT(*)::int FROM way_quiz.participacao WHERE quiz_id = q.id) AS jogadores FROM way_quiz.quiz q`

  async function quizAdmin(id: number): Promise<QuizAdminCompleto> {
    const quiz = await um<QuizAdmin>(`${SQL_QUIZ_ADMIN} WHERE q.id = ?`, id)
    if (!quiz) throw new Falha(404, 'Esse quiz não existe mais.')
    const contagem = new Map((
      await varios<{ pergunta_id: number; total: number }>(
        `SELECT pergunta_id, COUNT(*)::int AS total FROM way_quiz.resposta WHERE pergunta_id IN
           (SELECT id FROM way_quiz.pergunta WHERE quiz_id = ?) GROUP BY pergunta_id`, id)
      ).map((l) => [l.pergunta_id, l.total]),
    )
    const perguntas = (await perguntasDo(id)).map<PerguntaAdmin>((p) => ({
      id: p.id, codigo: p.codigo, enunciado: p.enunciado, opcoes: JSON.parse(p.opcoes), correta: p.correta,
      pontos: p.pontos, tempo: p.tempo, explicacao: p.explicacao, dica: p.dica, respostas: contagem.get(p.id) ?? 0,
    }))
    return { ...quiz, perguntas }
  }

  async function perguntaPorId(id: number): Promise<LinhaPergunta> {
    const pergunta = await um<LinhaPergunta>('SELECT * FROM way_quiz.pergunta WHERE id = ?', id)
    if (!pergunta) throw new Falha(404, 'Essa pergunta não existe mais.')
    return pergunta
  }

  // ---------- admin ----------

  const senhaGuardada = () => um<{ sal: string; hash: string }>('SELECT sal, hash FROM way_quiz.senha_admin')
  const embaralhar = (senha: string, sal: string) => scryptSync(senha, sal, 32).toString('hex')

  async function abrirSessao(res: Response) {
    const chave = randomBytes(32).toString('base64url')
    await rodar('DELETE FROM way_quiz.sessao_admin WHERE expira_em < ?', agora())
    await rodar('INSERT INTO way_quiz.sessao_admin VALUES (?, ?)', hash(chave), agora() + DOZE_HORAS)
    res.json({ chave })
  }

  app.get('/api/admin/primeiro-acesso', async (_req, res) => {
    res.json({ precisaCriar: !senhaAdmin && !(await senhaGuardada()), senhaTeste: modoTeste ? senhaAdmin : undefined })
  })
  app.post('/api/admin/primeiro-acesso', async (req, res) => {
    const senha = String(req.body?.senha ?? '')
    if (senha.length < 8 || senha.length > 200) throw new Falha(400, 'Use uma senha com pelo menos 8 caracteres.')
    const sal = randomBytes(16).toString('hex')
    const criou = !senhaAdmin && await um(
      'INSERT INTO way_quiz.senha_admin (sal, hash) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING unica', sal, embaralhar(senha, sal))
    if (!criou) throw new Falha(409, 'A senha do organizador já foi criada. Entre com ela.')
    await abrirSessao(res)
  })

  app.post('/api/admin/entrar', async (req, res) => {
    const origem = hash(req.ip ?? '')
    await rodar('DELETE FROM way_quiz.tentativa_login WHERE ate < ?', agora())
    const anterior = await um<{ erros: number }>('SELECT erros FROM way_quiz.tentativa_login WHERE origem = ?', origem)
    if (anterior && anterior.erros >= 8) throw new Falha(429, 'Muitas tentativas. Espere 10 minutos e tente de novo.')
    const senha = String(req.body?.senha ?? '')
    const guardada = senhaAdmin ? undefined : await senhaGuardada()
    if (!senhaAdmin && !guardada) throw new Falha(409, 'Crie a senha do organizador primeiro.')
    const [dada, certa] = guardada ? [embaralhar(senha, guardada.sal), guardada.hash] : [hash(senha), hash(senhaAdmin!)]
    if (!timingSafeEqual(Buffer.from(dada), Buffer.from(certa))) {
      await rodar(`INSERT INTO way_quiz.tentativa_login AS t VALUES (?, 1, ?) ON CONFLICT (origem) DO UPDATE SET erros = t.erros + 1`,
        origem, agora() + 10 * 60 * 1000)
      throw new Falha(401, 'Senha incorreta.')
    }
    await rodar('DELETE FROM way_quiz.tentativa_login WHERE origem = ?', origem)
    await abrirSessao(res)
  })

  const admin = express.Router()
  admin.use(async (req, _res, next) => {
    if (!await um('SELECT 1 FROM way_quiz.sessao_admin WHERE chave_hash = ? AND expira_em > ?', hash(chaveDe(req)), agora()))
      throw new Falha(401, 'Entre de novo para continuar.')
    next()
  })

  admin.post('/sair', async (req, res) => {
    await rodar('DELETE FROM way_quiz.sessao_admin WHERE chave_hash = ?', hash(chaveDe(req)))
    res.status(204).end()
  })
  admin.get('/endereco', async (_req, res) => { res.json({ endereco: enderecoPublico }) })
  admin.get('/quizzes', async (_req, res) => { res.json(await varios<QuizAdmin>(`${SQL_QUIZ_ADMIN} ORDER BY q.id DESC`)) })

  admin.post('/quizzes', async (req, res) => {
    const d = lerQuiz(req.body)
    const { id } = (await um<{ id: number }>(
      'INSERT INTO way_quiz.quiz (codigo, titulo, descricao, cor, modo, situacao) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      await novoCodigo(banco), d.titulo, d.descricao, d.cor, d.modo, 'rascunho'))!
    res.status(201).json(await quizAdmin(id))
  })
  admin.get('/quizzes/:id', async (req, res) => { res.json(await quizAdmin(Number(req.params.id))) })
  admin.put('/quizzes/:id', async (req, res) => {
    const atual = await quizAdmin(Number(req.params.id))
    const d = lerQuiz(req.body)
    if (d.situacao === 'aberto' && !atual.totalPerguntas) throw new Falha(400, 'Crie pelo menos uma pergunta antes de abrir.')
    await rodar('UPDATE way_quiz.quiz SET titulo = ?, descricao = ?, cor = ?, modo = ?, situacao = ? WHERE id = ?',
      d.titulo, d.descricao, d.cor, d.modo, d.situacao, atual.id)
    res.json(await quizAdmin(atual.id))
  })
  admin.delete('/quizzes/:id', async (req, res) => {
    await rodar('DELETE FROM way_quiz.quiz WHERE id = ?', Number(req.params.id))
    res.status(204).end()
  })

  admin.post('/quizzes/:id/perguntas', async (req, res) => {
    const quiz = await quizAdmin(Number(req.params.id))
    const d = lerPergunta(req.body)
    const { proxima } = (await um<{ proxima: number }>(
      'SELECT COALESCE(MAX(ordem), 0) + 1 AS proxima FROM way_quiz.pergunta WHERE quiz_id = ?', quiz.id))!
    await rodar(`INSERT INTO way_quiz.pergunta (quiz_id, codigo, ordem, enunciado, opcoes, correta, pontos, tempo, explicacao, dica)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      quiz.id, await novoCodigo(banco), proxima, d.enunciado, JSON.stringify(d.opcoes), d.correta, d.pontos, d.tempo,
      d.explicacao, d.dica)
    res.status(201).json(await quizAdmin(quiz.id))
  })
  admin.put('/perguntas/:id', async (req, res) => {
    const atual = await perguntaPorId(Number(req.params.id))
    const d = lerPergunta(req.body)
    const respondida = await um('SELECT 1 FROM way_quiz.resposta WHERE pergunta_id = ?', atual.id)
    if (respondida && JSON.parse(atual.opcoes).length !== d.opcoes.length)
      throw new Falha(409, 'Essa pergunta já tem respostas. Zere os resultados antes de mudar a quantidade de opções.')
    await banco.transacao(async ({ rodar }) => {
      await rodar(`UPDATE way_quiz.pergunta SET enunciado = ?, opcoes = ?, correta = ?, pontos = ?, tempo = ?, explicacao = ?, dica = ?
              WHERE id = ?`,
        d.enunciado, JSON.stringify(d.opcoes), d.correta, d.pontos, d.tempo, d.explicacao, d.dica, atual.id)
      // Corrigir o gabarito corrige também quem já respondeu.
      await rodar(`UPDATE way_quiz.resposta SET acertou = CASE WHEN escolha = ? THEN 1 ELSE 0 END, pontos = CASE WHEN escolha = ? THEN ?::int ELSE 0 END
              WHERE pergunta_id = ? AND respondida_em IS NOT NULL`, d.correta, d.correta, d.pontos, atual.id)
    })
    res.json(await quizAdmin(atual.quiz_id))
  })
  admin.delete('/perguntas/:id', async (req, res) => {
    const { id, quiz_id } = await perguntaPorId(Number(req.params.id))
    await banco.transacao(async ({ rodar }) => {
      await rodar('DELETE FROM way_quiz.pergunta WHERE id = ?', id)
      await rodar(`UPDATE way_quiz.quiz SET situacao = 'rascunho'
                    WHERE id = ? AND NOT EXISTS (SELECT 1 FROM way_quiz.pergunta WHERE quiz_id = quiz.id)`, quiz_id)
    })
    res.json(await quizAdmin(quiz_id))
  })
  admin.post('/perguntas/:id/mover', async (req, res) => {
    const { id, quiz_id } = await perguntaPorId(Number(req.params.id))
    const lista = await perguntasDo(quiz_id)
    const de = lista.findIndex((p) => p.id === id)
    const vizinha = lista[req.body?.para === 'cima' ? de - 1 : de + 1]
    if (vizinha) await banco.transacao(async ({ rodar }) => {
      await rodar('UPDATE way_quiz.pergunta SET ordem = ? WHERE id = ?', vizinha.ordem, id)
      await rodar('UPDATE way_quiz.pergunta SET ordem = ? WHERE id = ?', lista[de].ordem, vizinha.id)
    })
    res.json(await quizAdmin(quiz_id))
  })

  admin.get('/quizzes/:id/resultados', async (req, res) => {
    const quiz = await quizAdmin(Number(req.params.id))
    const respostas = await varios<{ pergunta_id: number; escolha: number | null }>(
      `SELECT pergunta_id, escolha FROM way_quiz.resposta WHERE respondida_em IS NOT NULL
          AND pergunta_id IN (SELECT id FROM way_quiz.pergunta WHERE quiz_id = ?)`, quiz.id)
    const resultado: Resultados = {
      ranking: await ranking(quiz.id),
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
  admin.delete('/quizzes/:id/resultados', async (req, res) => {
    const { id } = await quizAdmin(Number(req.params.id))
    await banco.transacao(async ({ rodar }) => {
      await rodar('DELETE FROM way_quiz.resposta WHERE pergunta_id IN (SELECT id FROM way_quiz.pergunta WHERE quiz_id = ?)', id)
      await rodar('DELETE FROM way_quiz.participacao WHERE quiz_id = ?', id)
    })
    res.status(204).end()
  })
  app.use('/api/admin', admin)

  // ---------- jogador ----------

  async function jogadorDe(req: Request): Promise<LinhaJogador> {
    const jogador = await um<LinhaJogador>('SELECT id, apelido, cor FROM way_quiz.jogador WHERE chave_hash = ?', hash(chaveDe(req)))
    if (!jogador) throw new Falha(401, 'Escolha um apelido para jogar.')
    return jogador
  }

  async function entrar(quiz: LinhaQuiz, jogador: LinhaJogador) {
    if (quiz.situacao === 'rascunho') throw new Falha(403, 'Esse quiz ainda não foi aberto. Tente daqui a pouco.')
    if (quiz.situacao === 'aberto')
      await rodar('INSERT INTO way_quiz.participacao VALUES (?, ?, ?) ON CONFLICT DO NOTHING', quiz.id, jogador.id, agora())
  }

  const respostasDo = async (quizId: number, jogadorId: number) => new Map((
    await varios<LinhaResposta>(
      `SELECT * FROM way_quiz.resposta WHERE jogador_id = ? AND pergunta_id IN (SELECT id FROM way_quiz.pergunta WHERE quiz_id = ?)`,
      jogadorId, quizId)).map((r) => [r.pergunta_id, r]))

  async function cartela(quiz: LinhaQuiz, jogador: LinhaJogador): Promise<QuizJogador> {
    const perguntas = await perguntasDo(quiz.id)
    const respostas = await respostasDo(quiz.id, jogador.id)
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
      ranking: await ranking(quiz.id, jogador.id),
    }
  }

  async function perguntaPorCodigo(codigo: string) {
    const pergunta = await um<LinhaPergunta>('SELECT * FROM way_quiz.pergunta WHERE codigo = ?', codigo.toUpperCase())
    if (!pergunta) throw new Falha(404, 'Não achamos nenhuma pergunta com esse código.')
    return { pergunta, quiz: (await um<LinhaQuiz>('SELECT * FROM way_quiz.quiz WHERE id = ?', pergunta.quiz_id))! }
  }

  const respostaDe = (perguntaId: number, jogadorId: number) =>
    um<LinhaResposta>('SELECT * FROM way_quiz.resposta WHERE pergunta_id = ? AND jogador_id = ?', perguntaId, jogadorId)

  async function gravar(pergunta: LinhaPergunta, jogadorId: number, escolha: number | null, quando: number) {
    const acertou = escolha === pergunta.correta
    await rodar(`UPDATE way_quiz.resposta SET respondida_em = ?, escolha = ?, acertou = ?, pontos = ?
            WHERE pergunta_id = ? AND jogador_id = ? AND respondida_em IS NULL`,
      quando, escolha, acertou ? 1 : 0, acertou ? pergunta.pontos : 0, pergunta.id, jogadorId)
  }

  const resultadoDe = (pergunta: LinhaPergunta, r: LinhaResposta): ResultadoResposta => ({
    acertou: r.acertou === 1, escolha: r.escolha, correta: pergunta.correta, pontos: r.pontos,
    explicacao: pergunta.explicacao,
  })

  const passouDoTempo = (p: LinhaPergunta, r: LinhaResposta) =>
    p.tempo > 0 && agora() - r.aberta_em > p.tempo * 1000 + FOLGA_REDE

  app.post('/api/jogador', async (req, res) => {
    const d = lerJogador(req.body)
    const chave = randomBytes(24).toString('base64url')
    await rodar('INSERT INTO way_quiz.jogador (chave_hash, apelido, cor) VALUES (?, ?, ?)', hash(chave), d.apelido, d.cor)
    res.status(201).json({ chave, ...d })
  })
  app.put('/api/jogador', async (req, res) => {
    const { id } = await jogadorDe(req)
    const d = lerJogador(req.body)
    await rodar('UPDATE way_quiz.jogador SET apelido = ?, cor = ? WHERE id = ?', d.apelido, d.cor, id)
    res.json(d)
  })

  app.get('/api/meus-quizzes', async (req, res) => {
    const jogador = await jogadorDe(req)
    const quizzes = await varios<LinhaQuiz>(
      `SELECT q.* FROM way_quiz.quiz q JOIN way_quiz.participacao p ON p.quiz_id = q.id
        WHERE p.jogador_id = ? AND q.situacao <> 'rascunho' ORDER BY p.entrou_em DESC`, jogador.id)
    res.json(await Promise.all(quizzes.map((q) => cartela(q, jogador))))
  })

  /** Diz para onde um QR (ou código digitado) leva. */
  app.get('/api/codigo/:codigo', async (req, res) => {
    const codigo = req.params.codigo.toUpperCase()
    if (await um('SELECT 1 FROM way_quiz.quiz WHERE codigo = ?', codigo)) return void res.json({ tipo: 'quiz', codigo })
    if (await um('SELECT 1 FROM way_quiz.pergunta WHERE codigo = ?', codigo)) return void res.json({ tipo: 'pergunta', codigo })
    throw new Falha(404, 'Esse código não é de nenhum quiz daqui.')
  })

  app.get('/api/quiz/:codigo', async (req, res) => {
    const jogador = await jogadorDe(req)
    const quiz = await um<LinhaQuiz>('SELECT * FROM way_quiz.quiz WHERE codigo = ?', req.params.codigo.toUpperCase())
    if (!quiz) throw new Falha(404, 'Não achamos esse quiz.')
    await entrar(quiz, jogador)
    res.json(await cartela(quiz, jogador))
  })

  app.post('/api/pergunta/:codigo/abrir', async (req, res) => {
    const jogador = await jogadorDe(req)
    const { pergunta, quiz } = await perguntaPorCodigo(req.params.codigo)
    await entrar(quiz, jogador)
    let resposta = await respostaDe(pergunta.id, jogador.id)
    if (!resposta?.respondida_em && quiz.situacao === 'encerrado') throw new Falha(403, 'Esse quiz já foi encerrado.')
    if (!resposta) {
      await rodar('INSERT INTO way_quiz.resposta (pergunta_id, jogador_id, aberta_em) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', pergunta.id, jogador.id, agora())
    } else if (!resposta.respondida_em && passouDoTempo(pergunta, resposta)) {
      await gravar(pergunta, jogador.id, null, resposta.aberta_em + pergunta.tempo * 1000)
    }
    resposta = (await respostaDe(pergunta.id, jogador.id))!
    const lista = await perguntasDo(quiz.id)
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

  app.post('/api/pergunta/:codigo/responder', async (req, res) => {
    const jogador = await jogadorDe(req)
    const { pergunta, quiz } = await perguntaPorCodigo(req.params.codigo)
    const resposta = await respostaDe(pergunta.id, jogador.id)
    if (!resposta) throw new Falha(409, 'Escaneie o QR code antes de responder.')
    if (!resposta.respondida_em) {
      if (quiz.situacao !== 'aberto') throw new Falha(403, 'Esse quiz já foi encerrado.')
      const escolha = req.body?.escolha ?? null
      if (escolha !== null && !(Number.isInteger(escolha) && escolha >= 0 && escolha < JSON.parse(pergunta.opcoes).length))
        throw new Falha(400, 'Escolha uma das opções.')
      const tarde = passouDoTempo(pergunta, resposta)
      await gravar(pergunta, jogador.id, tarde ? null : escolha,
        tarde ? resposta.aberta_em + pergunta.tempo * 1000 : agora())
    }
    res.json(resultadoDe(pergunta, (await respostaDe(pergunta.id, jogador.id))!))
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
