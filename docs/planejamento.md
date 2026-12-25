# Planejamento

## Pedido (24/12/2026)
PWA de quiz interativo em que a pessoa escaneia QR codes criados pelo admin. Versão admin (cria as perguntas) e versão usuário. Tema colorido.

## Decisões
- **Dois modos**: um QR por pergunta (caça) ou um QR para o quiz inteiro.
- **Servidor com banco**, e não só localStorage: o quiz criado no computador precisa abrir no celular dos outros, e o ranking é compartilhado.
- **HTTPS próprio na rede local**, porque a câmera do navegador exige. Reservas: foto do QR e código digitado.
- **Jogador sem cadastro**: apelido e cor, com chave guardada no aparelho.
- **Visual**: os cantos do QR code viram os olhos do mascote; cada tela tem uma cor cheia; verde só quando acerta.

## Mudanças
- 24/12/2026: primeira versão completa.
- 24/12/2026: banco trocado de SQLite para Postgres (Supabase no ar, PGlite no computador) e API adaptada para a Vercel.
- 24/12/2026: no ar, a senha do organizador é criada no primeiro acesso. Sem banco ligado, o site sobe em modo de teste.

## Ideias para depois
- Imagem na pergunta.
- Vários organizadores, cada um com a sua conta.
- Tela de telão com o ranking ao vivo.
