import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import type { PerguntaJogador, QuizAdminCompleto, QuizJogador, Resultados } from '../comum/tipos.ts'
import { criarApp } from './app.ts'
import { abrirEmbutido, abrirPostgres, preparar } from './banco.ts'
import { criarExemplos } from './exemplos.ts'

let relogio = 1_000_000
let base = ''
let admin = ''
// Com TESTE_DATABASE_URL roda contra um Postgres de verdade; sem ela, no embutido.
const banco = process.env.TESTE_DATABASE_URL ? await abrirPostgres(process.env.TESTE_DATABASE_URL) : await abrirEmbutido()
await preparar(banco)
const servidor = criarApp({ banco, senhaAdmin: 'segredo', enderecoPublico: 'https://x', agora: () => relogio }).listen(0)

async function api<T = any>(metodo: string, caminho: string, chave = '', corpo?: unknown) {
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return { status: r.status, corpo: (r.status === 204 ? null : await r.json()) as T }
}

const QUIZ = { titulo: 'Teste', descricao: '', cor: 'azul', modo: 'caca', situacao: 'rascunho' }
const PERGUNTA = {
  enunciado: 'Dois mais dois?', opcoes: ['3', '4', '5'], correta: 1, pontos: 100, tempo: 10, explicacao: 'Conta.', dica: 'Na porta',
}
const jogador = async (apelido: string) =>
  (await api('POST', '/api/jogador', '', { apelido, cor: 'rosa' })).corpo.chave as string

async function quizAberto(extra = {}, quantas = 2): Promise<QuizAdminCompleto> {
  const { id } = (await api('POST', '/api/admin/quizzes', admin, { ...QUIZ, ...extra })).corpo
  for (let i = 0; i < quantas; i++) await api('POST', `/api/admin/quizzes/${id}/perguntas`, admin, PERGUNTA)
  return (await api('PUT', `/api/admin/quizzes/${id}`, admin, { ...QUIZ, ...extra, situacao: 'aberto' })).corpo
}

before(async () => {
  base = `http://localhost:${(servidor.address() as AddressInfo).port}`
  admin = (await api('POST', '/api/admin/entrar', '', { senha: 'segredo' })).corpo.chave
})
after(async () => { servidor.close(); await banco.fechar() })

test('área do admin exige senha', async () => {
  assert.equal((await api('GET', '/api/admin/quizzes')).status, 401)
  assert.equal((await api('POST', '/api/admin/entrar', '', { senha: 'errada' })).status, 401)
  assert.equal((await api('GET', '/api/admin/quizzes', await jogador('Intruso'))).status, 401)
})

test('quiz sem pergunta não abre e pergunta mal preenchida é recusada', async () => {
  const { id } = (await api('POST', '/api/admin/quizzes', admin, QUIZ)).corpo
  assert.equal((await api('PUT', `/api/admin/quizzes/${id}`, admin, { ...QUIZ, situacao: 'aberto' })).status, 400)
  for (const ruim of [{ opcoes: ['só uma'] }, { correta: 3 }, { opcoes: ['a', 'A'], correta: 0 }, { enunciado: ' ' }, { pontos: 1.5 }])
    assert.equal((await api('POST', `/api/admin/quizzes/${id}/perguntas`, admin, { ...PERGUNTA, ...ruim })).status, 400)
})

test('jogador não recebe a resposta certa antes de responder', async () => {
  const quiz = await quizAberto()
  const chave = await jogador('Ana')
  const codigo = quiz.perguntas[0].codigo
  assert.equal((await api('POST', `/api/pergunta/${codigo}/responder`, chave, { escolha: 1 })).status, 409)
  const aberta = await api<PerguntaJogador>('POST', `/api/pergunta/${codigo}/abrir`, chave)
  assert.equal(aberta.corpo.resultado, null)
  assert.ok(!/correta|explicacao/.test(JSON.stringify(aberta.corpo)))
  const certo = await api('POST', `/api/pergunta/${codigo}/responder`, chave, { escolha: 1 })
  assert.deepEqual(certo.corpo, { acertou: true, escolha: 1, correta: 1, pontos: 100, explicacao: 'Conta.' })
  // Responder de novo não muda nada.
  assert.equal((await api('POST', `/api/pergunta/${codigo}/responder`, chave, { escolha: 0 })).corpo.escolha, 1)
})

test('na caça, o código só aparece depois de escaneado', async () => {
  const quiz = await quizAberto()
  const chave = await jogador('Ana')
  await api('POST', `/api/pergunta/${quiz.perguntas[1].codigo}/abrir`, chave)
  const { casas } = (await api<QuizJogador>('GET', `/api/quiz/${quiz.codigo}`, chave)).corpo
  assert.deepEqual(casas.map((c) => [c.estado, c.codigo, c.dica]),
    [['escondida', null, 'Na porta'], ['liberada', quiz.perguntas[1].codigo, '']])
})

test('na sequência, uma pergunta é liberada por vez', async () => {
  const quiz = await quizAberto({ modo: 'sequencia' })
  const chave = await jogador('Ana')
  const estados = async () =>
    (await api<QuizJogador>('GET', `/api/quiz/${quiz.codigo}`, chave)).corpo.casas.map((c) => c.estado)
  assert.deepEqual(await estados(), ['liberada', 'escondida'])
  await api('POST', `/api/pergunta/${quiz.perguntas[0].codigo}/abrir`, chave)
  await api('POST', `/api/pergunta/${quiz.perguntas[0].codigo}/responder`, chave, { escolha: 0 })
  assert.deepEqual(await estados(), ['errou', 'liberada'])
})

test('o servidor controla o tempo, mesmo se a pessoa fechar e voltar', async () => {
  const quiz = await quizAberto()
  const chave = await jogador('Ana')
  const [a, b] = quiz.perguntas.map((p) => `/api/pergunta/${p.codigo}`)
  await api('POST', `${a}/abrir`, chave)
  relogio += 4000
  assert.equal((await api('POST', `${a}/abrir`, chave)).corpo.restaMs, 6000)
  relogio += 60_000
  const atrasada = (await api('POST', `${a}/responder`, chave, { escolha: 1 })).corpo
  assert.deepEqual([atrasada.acertou, atrasada.escolha, atrasada.pontos], [false, null, 0])
  await api('POST', `${b}/abrir`, chave)
  relogio += 60_000
  assert.equal((await api('POST', `${b}/abrir`, chave)).corpo.resultado.escolha, null)
})

test('ranking desempata por tempo e gabarito corrigido refaz a nota', async () => {
  const quiz = await quizAberto({}, 1)
  const url = `/api/pergunta/${quiz.perguntas[0].codigo}`
  for (const [nome, demora, escolha] of [['Lento', 8000, 1], ['Rápido', 2000, 1], ['Errou', 1000, 0]] as const) {
    const chave = await jogador(nome)
    await api('POST', `${url}/abrir`, chave)
    relogio += demora
    await api('POST', `${url}/responder`, chave, { escolha })
  }
  const ver = async () => (await api<Resultados>('GET', `/api/admin/quizzes/${quiz.id}/resultados`, admin)).corpo
  assert.deepEqual((await ver()).ranking.map((r) => r.apelido), ['Rápido', 'Lento', 'Errou'])
  assert.deepEqual((await ver()).perguntas[0].escolhas, [1, 2, 0])

  const editar = (extra: object) => api('PUT', `/api/admin/perguntas/${quiz.perguntas[0].id}`, admin, { ...PERGUNTA, ...extra })
  assert.equal((await editar({ opcoes: ['3', '4'] })).status, 409)
  await editar({ correta: 0, pontos: 50 })
  assert.deepEqual((await ver()).ranking.map((r) => [r.apelido, r.pontos]), [['Errou', 50], ['Rápido', 0], ['Lento', 0]])

  await api('DELETE', `/api/admin/quizzes/${quiz.id}/resultados`, admin)
  assert.equal((await ver()).ranking.length, 0)
})

test('quiz em rascunho ou encerrado não aceita resposta', async () => {
  const quiz = await quizAberto()
  const chave = await jogador('Ana')
  const mudar = (situacao: string) => api('PUT', `/api/admin/quizzes/${quiz.id}`, admin, { ...QUIZ, situacao })
  await mudar('rascunho')
  assert.equal((await api('GET', `/api/quiz/${quiz.codigo}`, chave)).status, 403)
  await mudar('encerrado')
  assert.equal((await api('POST', `/api/pergunta/${quiz.perguntas[0].codigo}/abrir`, chave)).status, 403)
})

test('mover e apagar perguntas; apagar a última volta o quiz para rascunho', async () => {
  const quiz = await quizAberto()
  const [a, b] = quiz.perguntas.map((p) => p.id)
  const movido = (await api<QuizAdminCompleto>('POST', `/api/admin/perguntas/${b}/mover`, admin, { para: 'cima' })).corpo
  assert.deepEqual(movido.perguntas.map((p) => p.id), [b, a])
  await api('DELETE', `/api/admin/perguntas/${a}`, admin)
  assert.equal((await api('DELETE', `/api/admin/perguntas/${b}`, admin)).corpo.situacao, 'rascunho')
})

test('os exemplos são criados', async () => {
  await criarExemplos(banco)
  const lista = (await api('GET', '/api/admin/quizzes', admin)).corpo as { titulo: string }[]
  assert.ok(lista.some((q) => q.titulo.includes('Feira de Ciências')))
})

test('preparar de novo não repete a primeira vez nem apaga dados', async () => {
  let vezes = 0
  await preparar(banco, async () => { vezes++ })
  assert.equal(vezes, 0)
  assert.ok((await api('GET', '/api/admin/quizzes', admin)).corpo.length)
})

test('senha errada muitas vezes bloqueia por um tempo', async () => {
  for (let i = 0; i < 8; i++) await api('POST', '/api/admin/entrar', '', { senha: 'errada' })
  assert.equal((await api('POST', '/api/admin/entrar', '', { senha: 'segredo' })).status, 429)
  relogio += 11 * 60 * 1000
  assert.equal((await api('POST', '/api/admin/entrar', '', { senha: 'segredo' })).status, 200)
})

test('sem senha configurada, o primeiro acesso cria a senha uma vez só', async () => {
  const outro = criarApp({ banco, enderecoPublico: 'https://x', agora: () => relogio }).listen(0)
  const url = `http://localhost:${(outro.address() as AddressInfo).port}/api/admin`
  const enviar = (caminho: string, senha: string) => fetch(url + caminho, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha }),
  })
  const precisa = async () => ((await (await fetch(`${url}/primeiro-acesso`)).json()) as { precisaCriar: boolean }).precisaCriar
  try {
    assert.equal(await precisa(), true)
    assert.equal((await enviar('/entrar', 'qualquer')).status, 409)
    assert.equal((await enviar('/primeiro-acesso', 'curta')).status, 400)
    assert.equal((await enviar('/primeiro-acesso', 'minha senha')).status, 200)
    assert.equal(await precisa(), false)
    assert.equal((await enviar('/primeiro-acesso', 'de outra pessoa')).status, 409)
    assert.equal((await enviar('/entrar', 'de outra pessoa')).status, 401)
    assert.equal((await enviar('/entrar', 'minha senha')).status, 200)
  } finally {
    outro.close()
  }
  // Com SENHA_ADMIN definida, ninguém cria senha pela tela.
  assert.equal((await api('POST', '/api/admin/primeiro-acesso', '', { senha: 'invasor123' })).status, 409)
})
