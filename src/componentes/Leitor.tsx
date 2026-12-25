import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

const LADO = 640

function lerQuadro(fonte: CanvasImageSource, largura: number, altura: number, lado: number): string | null {
  const escala = Math.min(1, lado / Math.max(largura, altura))
  const tela = document.createElement('canvas')
  tela.width = Math.round(largura * escala)
  tela.height = Math.round(altura * escala)
  const pincel = tela.getContext('2d', { willReadFrequently: true })!
  pincel.drawImage(fonte, 0, 0, tela.width, tela.height)
  const { data } = pincel.getImageData(0, 0, tela.width, tela.height)
  return jsQR(data, tela.width, tela.height, { inversionAttempts: 'dontInvert' })?.data || null
}

/** Plano B para quando a câmera ao vivo não abre: a pessoa tira uma foto do QR. */
export async function lerFoto(arquivo: File): Promise<string | null> {
  const imagem = await createImageBitmap(arquivo)
  // Foto grande às vezes só é lida reduzida, e a pequena só no tamanho original.
  for (const lado of [LADO, 1200, 2000]) {
    const texto = lerQuadro(imagem, imagem.width, imagem.height, lado)
    if (texto) return texto
  }
  return null
}

function motivo(erro: unknown): string {
  const nome = (erro as DOMException)?.name
  if (nome === 'NotAllowedError') return 'A câmera está bloqueada. Libere nas permissões do navegador ou tire uma foto do QR.'
  if (nome === 'NotFoundError') return 'Este aparelho não tem câmera. Digite o código que está embaixo do QR.'
  return 'Não deu para abrir a câmera ao vivo. Tire uma foto do QR ou digite o código.'
}

/** Câmera ao vivo procurando QR code. Chama `aoLer` uma vez por texto diferente. */
export function Leitor({ aoLer, aoFalhar }: { aoLer: (texto: string) => void; aoFalhar: (motivo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [pronta, setPronta] = useState(false)
  const avisos = useRef({ aoLer, aoFalhar })
  useEffect(() => { avisos.current = { aoLer, aoFalhar } })

  useEffect(() => {
    let vivo = true
    let camera: MediaStream | undefined
    let relogio: ReturnType<typeof setTimeout>
    let ultimo = ''

    const procurar = () => {
      const v = video.current
      if (!vivo || !v) return
      if (v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth) {
        const texto = lerQuadro(v, v.videoWidth, v.videoHeight, LADO)
        if (texto && texto !== ultimo) { ultimo = texto; avisos.current.aoLer(texto) }
      }
      relogio = setTimeout(procurar, 160)
    }

    void (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('sem câmera ao vivo fora do HTTPS')
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!vivo || !video.current) return camera.getTracks().forEach((t) => t.stop())
        video.current.srcObject = camera
        await video.current.play()
        setPronta(true)
        procurar()
      } catch (erro) {
        if (vivo) avisos.current.aoFalhar(motivo(erro))
      }
    })()

    return () => { vivo = false; clearTimeout(relogio); camera?.getTracks().forEach((t) => t.stop()) }
  }, [])

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-[2rem] bg-black">
      <video ref={video} muted playsInline className="size-full object-cover" />
      {!pronta && <p role="status" className="absolute inset-0 grid place-items-center font-semibold text-white">Abrindo a câmera…</p>}
      {/* A mira imita os três cantos de um QR code. */}
      {['left-6 top-6', 'right-6 top-6', 'left-6 bottom-6'].map((canto) => (
        <span key={canto} className={`absolute size-16 rounded-2xl border-[7px] border-amarelo ${canto}`} />
      ))}
      {pronta && <span className="absolute inset-x-8 h-1 animate-varrer rounded-full bg-amarelo" />}
    </div>
  )
}
