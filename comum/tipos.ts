/** Formatos trocados entre o servidor e as telas. */

export const CORES = ['amarelo', 'rosa', 'azul', 'verde', 'laranja', 'roxo'] as const
export type Cor = (typeof CORES)[number]

/** caca: cada pergunta tem seu QR espalhado pelo lugar. sequencia: um QR só abre o quiz inteiro. */
export type Modo = 'caca' | 'sequencia'
export type Situacao = 'rascunho' | 'aberto' | 'encerrado'

export interface DadosQuiz {
  titulo: string
  descricao: string
  cor: Cor
  modo: Modo
  situacao: Situacao
}

export interface DadosPergunta {
  enunciado: string
  opcoes: string[]
  correta: number
  pontos: number
  /** Segundos para responder; 0 = sem limite. */
  tempo: number
  explicacao: string
  /** Pista de onde está o QR, mostrada ao jogador no modo caça. */
  dica: string
}

export interface PerguntaAdmin extends DadosPergunta {
  id: number
  codigo: string
  respostas: number
}

export interface QuizAdmin extends DadosQuiz {
  id: number
  codigo: string
  totalPerguntas: number
  jogadores: number
}

export interface QuizAdminCompleto extends QuizAdmin {
  perguntas: PerguntaAdmin[]
}

export interface Colocacao {
  posicao: number
  apelido: string
  cor: Cor
  pontos: number
  acertos: number
  respondidas: number
  segundos: number
  voce: boolean
}

export interface Resultados {
  ranking: Colocacao[]
  perguntas: { id: number; enunciado: string; opcoes: string[]; correta: number; escolhas: number[]; semTempo: number }[]
}

export interface Jogador {
  apelido: string
  cor: Cor
}

/** O que o jogador vê de cada pergunta. O código só vem quando ele já pode abri-la. */
export interface CasaCartela {
  numero: number
  estado: 'escondida' | 'liberada' | 'acertou' | 'errou'
  codigo: string | null
  dica: string
  pontos: number
}

export interface QuizJogador {
  codigo: string
  titulo: string
  descricao: string
  cor: Cor
  modo: Modo
  situacao: Situacao
  casas: CasaCartela[]
  pontos: number
  pontosPossiveis: number
  ranking: Colocacao[]
}

export interface ResultadoResposta {
  acertou: boolean
  /** null quando o tempo acabou. */
  escolha: number | null
  correta: number
  pontos: number
  explicacao: string
}

export interface PerguntaJogador {
  codigo: string
  numero: number
  total: number
  quiz: { codigo: string; titulo: string; modo: Modo }
  enunciado: string
  opcoes: string[]
  pontos: number
  tempo: number
  /** Milissegundos que ainda restam; null = sem limite. */
  restaMs: number | null
  resultado: ResultadoResposta | null
}
