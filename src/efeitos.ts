/** Sons curtos feitos na hora, sem arquivo de áudio. */
let audio: AudioContext | undefined

function tocar(notas: [frequencia: number, inicio: number, duracao: number][], tipo: OscillatorType = 'square') {
  try {
    audio ??= new AudioContext()
    for (const [frequencia, inicio, duracao] of notas) {
      const oscilador = audio.createOscillator()
      const volume = audio.createGain()
      const em = audio.currentTime + inicio
      oscilador.type = tipo
      oscilador.frequency.value = frequencia
      volume.gain.setValueAtTime(0.06, em)
      volume.gain.exponentialRampToValueAtTime(0.0001, em + duracao)
      oscilador.connect(volume).connect(audio.destination)
      oscilador.start(em)
      oscilador.stop(em + duracao)
    }
  } catch { /* sem áudio o jogo segue igual */ }
}

export const som = {
  leu() { tocar([[1320, 0, 0.14]]); navigator.vibrate?.(60) },
  acertou() { tocar([[660, 0, 0.12], [880, 0.1, 0.12], [1320, 0.2, 0.3]], 'triangle'); navigator.vibrate?.([40, 40, 90]) },
  errou() { tocar([[240, 0, 0.18], [170, 0.16, 0.32]], 'triangle'); navigator.vibrate?.(220) },
}
