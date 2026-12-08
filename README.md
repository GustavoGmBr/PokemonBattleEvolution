# Pokémon Evolution Battle

Combate em tempo real, com o jogador no corpo do Pokémon. Parte do Pokémon Simulator Evolution 1.15.4 (commit 9e439c6). O nome é provisório.

**Estado atual:** as lutas contra **selvagens, treinadores, ginásios, chefes e na Torre** são em tempo real. A **Arena de teste** (botão na tela inicial ou `#/arena`) permite testar equipe, golpes, captura, hordas, ginásios, chefes e as formas de batalha sem mexer no save.

**Lutas em tempo real no jogo** (`apps/web/src/lib/arena-wild.ts`; telas `screens/game/realtime-battle.tsx`, `opponent-battle.tsx` e `battle-shell.tsx`): o jogador se transforma no 1º Pokémon de pé da equipe. Nível, atributos, golpes, HP, status, mochila e formas são os do save, e prêmios, insígnias, capturas e derrotas são gravados pelas mesmas regras do jogo por turnos.

- **Obstáculos** (`packages/engine/src/walls.ts`): contra selvagens e chefes, árvores, pedras, água e cercas barram a passagem de todos; árvores e pedras também barram projéteis. A quadra de treinadores é livre.
- **Mega e G-Max** (`forms.ts`): botão ou V, uma vez por Pokémon em cada luta.
- **Status:** queimadura, veneno e paralisia continuam depois da luta até serem curados; sono e congelamento só se ainda estiverem ativos no fim.
- **Fuga:** só contra selvagens, com a fórmula do jogo; se falhar, há uma espera de 3 s.
- **Chefes:** a captura é tentada na tela de resultado. **Treinadores** com mais habilidade usam uma poção.

**Cenários** (`lib/arena-scenery.ts`): selvagens usam a área do mapa, ginásios uma quadra com arquibancada e chefes uma arena no tema do tipo. A animação de transformação está em `lib/arena-intro.ts`, e a tela de luta compartilhada com a arena de teste em `screens/arena-view.tsx`.

**Animações de golpes:** completas, os 782 golpes do catálogo, nos 18 tipos. Cada golpe novo precisa do formato em `packages/engine/src/movesets/` e da receita visual em `apps/web/src/lib/arena-fx/`; os testes cobram os dois.

**Efeitos dos golpes** (`packages/engine/src/effects.ts`), todos com tempo: buffs e debuffs duram 20 s; queimadura e veneno 10 s; paralisia 8 s (anda na metade da velocidade); sono 4 s; congelamento 3 s. Precisão baixada ou esquiva aumentada fazem errar. Também funcionam cura, dreno, recuo, proteções, Reflect/Light Screen, substituto e confusão. Clima e terreno reforçam por 30 s os golpes do tipo correspondente (+50%); armadilhas ficam 15 s no chão; Whirlwind e Roar fazem fugir por 5 s; Disable trava o último golpe (15 s), Taunt trava os de status (15 s) e Encore trava todos (6 s); Metronome, Copycat e Transform funcionam. Na arena de teste o inimigo tem quatro golpes da própria espécie e os usa com "Inimigo revida" marcado.

**Mira:** os golpes do jogador vão na direção do mouse sobre o campo; com o mouse fora dele, os golpes fracos miram sozinhos.

**Arena de teste:** campo de 28 × 16 tiles. No painel da direita, "Equipe" monta até 6 Pokémon com 4 golpes cada (salvo no navegador; o editado começa a luta) e "Ver animações" demonstra um golpe sem alterar a equipe. O modo é escolhido no alto: Treino, Selvagem, Horda, Ginásio/Elite ou Chefe.

**Troca** (`team.ts`): Q e E, teclas 5 a 0 ou clique. Leva 2 s (anda devagar, sem atacar) e depois há 3 s de espera. Cada um guarda HP, status e recargas; as recargas correm no banco. Quando o Pokémon cai, o próximo entra em 1,5 s.

**Esquiva** (`dodge.ts`): Shift dá um impulso de 3,5 tiles na direção em que se anda (parado, recua do inimigo), com 5 s de recarga para a equipe toda. Durante o impulso (0,22 s) golpes, projéteis, armadilhas e círculos de chefe não acertam; dano por tempo continua. Dormindo, congelado ou preso não dá para esquivar; a paralisia encurta o impulso.

**Captura** (`capture.ts`): o selvagem desmaiado fica no chão, sem limite de tempo, até acabarem as tentativas (3, ou até 7 com a pesquisa Persistência) (F lança, G troca a bola; vai no desmaiado mais perto do mouse, a até 9 tiles). A chance usa a fórmula do jogo (`lib/battle/capture.ts`), sem contar o HP. No teste as bolas são ilimitadas e os capturados só aparecem numa lista.

**Itens** (`items.ts`): Z usa a poção que melhor enche o HP (25%, 45% ou 70%) e X o remédio do efeito atual; também dá para clicar. Max Potion e Restauração Total (que também tira os efeitos) enchem todo o HP, e o Max Reviver levanta com o HP cheio. Poções recarregam em 12 s e remédios em 6 s. O remédio de um efeito protege dele por 6 s; a Cura Total tira todos (e a confusão) e protege por 3 s. C usa o Reviver (2 por luta, recarga de 20 s): levanta o primeiro caído do banco com metade do HP. O estoque volta ao recomeçar.

**Auto battle** (`auto.ts`): caixa no alto ou tecla T. A IA anda, escolhe o golpe e mira, sai dos avisos (e usa a esquiva em cima da hora), toma poção abaixo de 40% do HP, usa remédio, troca quando está para cair e sem poção. Não lança bolas. Teclas apertadas pelo jogador têm prioridade.

**Golpes com regra própria:** Perish Song dá 10 s de contagem a quem canta e a quem está no raio; quem não sair de campo cai (chefe perde 25% do HP). Rapid Spin e Mortal Spin limpam as armadilhas do outro lado e soltam quem usa; Defog e Tidy Up limpam as dos dois lados. Dream Eater só pega quem está dormindo.

**Cura por golpe** (`healing.ts`): cura 70% do que curava; a recarga é 1,6× nos golpes só de cura e 1,4× nos que drenam HP. Explosion e Self-Destruct tiram 50% do HP máximo de quem usa.

**Hordas** (`foes.ts`): 3 a 6 da mesma espécie, com um líder maior; os outros são 15 níveis mais fracos. No máximo 2 atacam ao mesmo tempo, e quando o líder cai os outros fogem por 5 s.

**Ginásios e chefes** (`boss.ts`): os times e níveis vêm do catálogo das 9 regiões (a sua equipe luta no nível do líder). O líder ou chefe solta, além dos golpes, círculos avisados no chão (chuva, cruz e anel) que dá para desviar, em três fases cada vez mais rápidas.

**Inimigo** (`packages/engine/src/ai.ts`): escolhe o golpe pelo dano esperado e pela situação (cura com pouco HP, não repete status já aplicado), mira à frente de quem anda, mantém a distância do golpe que vai usar e desvia depois de um tempo de reação.

**Alcance:** segurar a tecla ou o botão do golpe mostra no chão onde ele pega (amarelo quando o alvo está dentro); soltar ataca.

**Golpes múltiplos:** o número de acertos vem do catálogo (`minHits`/`maxHits`). **Tamanho dos efeitos:** `SIZE`, em `apps/web/src/lib/arena-fx/index.ts`.

**Área:** há golpes de área ao redor do usuário e projéteis que explodem em área; cone e área pegam vários inimigos, corpo a corpo pega o mais perto.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `packages/engine/src/` | Motor do combate em tempo real: laço de passo fixo, recargas e golpes. Sem DOM nem React. |
| `packages/data/` | Catálogos de espécies, golpes, tipos e itens. Mantidos iguais aos do jogo original. |
| `apps/web/src/` | Telas e apresentação. `lib/battle/` é o combate por turnos, a substituir aos poucos. |
| `apps/server/src/` | API local e saves em SQLite. |
| `launcher/` | Launcher do Windows (Go). |
| `recursos/` | Sprites e sons. Fora do git; em desenvolvimento é um atalho para a pasta do jogo original. |

## Diferenças de identidade em relação ao original

Porta 34700 (dev: 5180), executável e pasta de logs `PokemonEvolutionBattle`, atualizador apontando para `GustavoGmBr/PokemonBattleEvolution`. O formato dos saves não mudou: backups do jogo original podem ser importados.

## Rodar a interface

No Windows, execute `iniciar-teste.bat` para iniciar o Vite e abrir o navegador.

Com Node.js 22.12 ou mais recente, execute na raiz do projeto:

```powershell
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite. Use `npm run typecheck` para checar os tipos e `npm run build` para gerar a versão de produção.

## Executável para Windows (bandeja)

O pacote do Windows segue o mesmo esquema do Pokémon Simulator Remake: um **launcher** pequeno, o **Node.js embutido** e o servidor do jogo, com os saves num banco **SQLite**.

```
PokemonEvolutionBattle/
  PokemonEvolutionBattle.exe   launcher (bandeja do Windows; Go, em launcher/)
  runtime/node.exe                Node.js do pacote (o jogador não instala nada)
  app/server.mjs                  servidor do jogo (apps/server, empacotado com esbuild)
  app/web/                        interface (apps/web compilada)
  recursos/                       imagens e músicas (fora da main; vêm da branch "recursos")
  saves/game.db                   banco SQLite com saves e preferências (+ saves/backups/)
  LEIAME.md, distribution.json
```

- **Launcher:** inicia `runtime\node.exe app\server.mjs` sem janela, espera a linha `Jogo pronto: http://127.0.0.1:PORTA/`, abre o navegador e fica na bandeja. A porta é **34700** (se estiver ocupada, usa a próxima livre). Ao sair, pede ao servidor que feche o banco (`stop` na entrada padrão).
- **Atualização:** ao abrir procura uma versão mais nova nas Releases (SHA-256 conferido), baixa `PokemonEvolutionBattle-vX.Y.Z-update-win-x64.zip`, troca `app\` e o `.exe` e reinicia. Saves, `recursos\` e `runtime\` não são tocados. Depois verifica a cada 6 horas e avisa na bandeja.
- **Primeira abertura sem o jogo:** o `.exe` solto da release (usado pela atualização da linha 1.0.x) não traz o Node.js nem `app/`; ao abrir ele baixa o pacote completo da release mais nova, confere o SHA-256 e instala `runtime/` e `app/` (e `recursos/`, só se a pasta ainda não existir). Código em `launcher/bootstrap.go`.
- **Menu da bandeja:** abrir o jogo, verificar/instalar atualização, iniciar com o Windows, abrir as pastas de recursos, saves e logs (`%AppData%\PokemonEvolutionBattle`), sair.
- **Linha de comando:** `--background` (não abre o navegador), `--no-update`, `--stop` (encerra o jogo aberto), `--recursos=`.
- **Saves em SQLite:** `apps/server` grava em `saves/game.db` (`node:sqlite`, migrações em `db.ts`; uma linha por jornada em `saves`, preferências em `settings`). A cada início o servidor faz um backup consistente em `saves/backups/` (os 5 últimos). A interface (`lib/game-storage.ts`) lê o banco ao abrir e envia só o que mudou (`POST /api/saves` para as jornadas); se a gravação falha, nada é descartado: ela é repetida e um aviso fica na tela; na primeira abertura envia uma única vez o que o navegador já guardava (`localStorage`), então saves da versão 1.0.0 não se perdem. Sem servidor (`npm run dev`) ela volta a usar o `localStorage`.
- **Rodar a partir do código:** `npm start` compila a interface e sobe o servidor em http://127.0.0.1:34700 (banco em `apps/server/data/`, recursos em `./recursos`). Variáveis: `POKESIM_HOME`, `POKESIM_PORT`, `DB_PATH`, `RECURSOS_DIR`, `WEB_DIST`.
- **Gerar os pacotes:** com Node 22+ e Go 1.24+, `npm run build:release -- --recursos=./recursos` cria em `dist/release/` o `full` (pasta do jogo completa) e o `update`, cada um com `.sha256`. O launcher é compilado para Windows de qualquer sistema; o `node.exe` é baixado (e conferido) da mesma versão do Node que roda o script, ou use `--node=CAMINHO\node.exe`. Testes: `npm test` (interface + servidor) e `npm run test:launcher`.
- **Publicar uma versão:** aumente `version` em `package.json` (e `apps/web/package.json`), escreva `RELEASE_NOTES.md` e envie para a `main`. O GitHub Actions (`.github/workflows/release.yml`) testa, monta os pacotes (lendo `recursos` da branch `recursos`) e cria a release `vX.Y.Z`.
- O ícone e o manifesto do `.exe` vêm de `launcher/rsrc_windows_amd64.syso` (gerado por `go run ./tools/winres` dentro de `launcher/`).

## Níveis

- **Teto:** é o nível do próximo líder, membro da Elite ou Campeão (`lib/levels.ts`). Vale para batalhas, treino, doces, Expedições e selvagens.
- **Líderes:** Kanto usa os níveis do catálogo (15 a 100). Dali em diante cada adversário sobe um pouco mais, de 101 no primeiro ginásio de Johto a 200 no último Campeão.
- **Novo Jogo+:** sem limite (o teto técnico é 100.000). Acima de 100, a experiência necessária cresce pelo cubo do nível.

## Batalhas

Treinadores e adversários de torneio usam nomes e sprites sorteados da mesma categoria de gênero. Na criação da jornada, a escolha de gênero filtra os sprites identificados e também permite os sprites sem categoria. O gênero acompanha os backups.

Ginásios usam os times do catálogo do Remake, com circuitos liberados após vencer o campeão anterior. Torneios individuais têm oito rodadas e retomam da rodada salva. Chefes são sorteados em grupos de seis a cada dez minutos. Os quatro modos usam a mesma tela de combate dos selvagens.

## Novo Jogo+ e modos de jogo

- **Novo Jogo+:** ao derrotar todos os campeões aparece o aviso "Jogo zerado!" (`progress.restart`, guardado no save: se a aba fechar antes da escolha, o aviso volta). O jogador escolhe um novo inicial entre os de **todas as gerações** e o save recomeça **do zero**: Pokémon, itens, dinheiro, missões, insígnias, ginásios e estatísticas são reiniciados (`restartJourney` em `lib/journey-saves.ts`). Ficam o modo de jogo, o tempo de jogo e `progress.cycle`, que conta quantas vezes o jogo foi zerado. Com o ciclo acima de 0 o limite de nível dos Pokémon some (selvagens, doces e evoluções liberados).
- **Iniciais:** numa jornada nova só os de Kanto (Gen 1) ficam disponíveis; os iniciais de todas as gerações são exclusivos do Novo Jogo+ (`firstJourneyGenerations` em `screens/starter-picker.tsx`; saves antigos mantêm a geração do inicial que já tinham).
- **Iniciais sempre 4★:** todo inicial nasce com IV 31 em tudo (100%); saves antigos têm o inicial corrigido ao carregar.
- **Escala pela média da equipe:** no Novo Jogo+ treinadores, ginásios (líder, Elite e campeão), chefes e a nova **Copa Evolution** (acima da Copa Prime) usam a média de nível da equipe somada a um ajuste (`scaleOffsets` em `lib/battle/challenges.ts`): treinadores por dificuldade (−10 a +5), líderes +0, Elite +3, campeão +6, chefes −10 a +15 conforme as estrelas, Copa Evolution +5.
- **Morte permanente:** modo escolhido ao criar a jornada (`progress.mode`). No fim da batalha, todo Pokémon derrotado é apagado; se a equipe ficar vazia, entra o de maior nível do PC. Sem nenhum Pokémon (equipe + PC) o save é excluído e aparece a tela de fim de jogo. Quem está em expedição só é promovido à equipe se não houver outro.

## Torre de Batalha

Abre com 4 insígnias (menu Batalhas). O jogador leva uma cópia de 3 Pokémon de espécies diferentes e encadeia lutas niveladas (do nível 50 ao 100), sem itens, XP, dinheiro ou perdas. O HP e os status continuam entre as lutas, a cada 7ª há um Chefe da Torre (depois dele a equipe é curada), e uma derrota, a desistência ou fechar o jogo no meio da luta encerram a corrida. Os Pontos de Batalha (PB) compram itens na Loja da Torre. Regras em `lib/tower.ts` (formato salvo em `lib/tower-save.ts`).

## Expedições

Abrem com 1 insígnia (menu Pokémons). Um grupo do PC (até 50 nos destinos maiores) sai por 10 a 60 minutos, contados mesmo com o jogo fechado, e volta com dinheiro, itens e às vezes Pokémon novos. Cada destino pede nível, tipo e poder de fogo; brilhantes só vêm da Ilha das Marés em diante e Shadows da Torre Assombrada em diante. Uma expedição por vez, com coleta manual. O saque é sorteado na partida, então recarregar não muda o resultado. Regras em `lib/expedition.ts` (formato salvo em `lib/expedition-save.ts`; `lib/expedition-lock.ts` impede mexer em quem está fora).

O cassino saiu na versão 1.8.0: as fichas guardadas viram ₽ 5 cada uma ao carregar o save (`lib/casino-conversion.ts`).

## Folhas das formas

As formas sem folha desenhada à mão (lista em `apps/web/src/lib/hd-form-sheets.json`) usam folhas em alta resolução que vão dentro do pacote, em `apps/web/public/formas/`, geradas por `python3 scripts/gerar-formas.py` (precisa de Pillow) a partir da arte da PokéAPI. Para trocar uma por uma folha definitiva, tire o nome da lista, apague os dois PNGs de `public/formas/` e coloque o arquivo em `recursos/Pokemons` e `recursos/Shinys`.

## Opções

A área **Opções** reúne as preferências, guardadas neste navegador e valendo para todos os saves:

- **Tema:** Automático (segue o claro/escuro do sistema), Floresta, Oceano, Vulcão, Elétrico e Noturno. As cores de `globals.css` são variáveis; as dos demais arquivos de estilo são trocadas em tempo de build pelo plugin PostCSS `theme-css.ts`, que envolve cada cor (hexadecimal ou `rgb()`/`rgba()`) em `var(--c-…)` e gera as variações de cada tema (os `.css` continuam escritos com cores normais). Uma regra com `--theme-keep: 1` mantém as próprias cores (a legenda sobre a foto da capa) e um `.css` que começa com o comentário `theme-css: off` não muda de tema (a cena da batalha).
- **Velocidade do texto** (Lenta, Normal, Rápida, Instantânea: o texto das batalhas é digitado letra por letra e o próximo aviso espera o anterior terminar) e **velocidade das animações** (afeta os golpes na batalha e, pelo mesmo plugin, as transições e animações CSS).
- **Rádio:** toca em ordem aleatória, sem repetir a faixa anterior, as músicas de `recursos/Sons/Musicas` (arquivos menores que ~100 KB são tratados como vinhetas e ficam de fora). Tem volume e "Próxima". O navegador só libera o som depois do primeiro clique ou tecla.
- **Efeitos sonoros:** liga/desliga e volume dos sons de `recursos/Sons/Efeitos`: música de abertura da batalha, captura de um Pokémon e nascimento de um brilhante (shiny). Durante a batalha a rádio cai para 10% (ou menos, se o volume dela já for menor) e volta ao normal quando a batalha acaba.
- **Player de vídeo:** painel do YouTube no canto da tela (links de vídeo, live, short ou playlist), ligado e desligado aqui.
- **Controles:** teclas de andar/interagir/capturar nos Selvagens, teclas da batalha e atalhos Ctrl/⌘ do menu. Clique na tecla e aperte a nova; se ela já tinha dono, as duas ações trocam. `Ctrl T/W/N/C/V/Z` são recusadas (reservadas pelo navegador ou pelo texto). Setas e Enter continuam funcionando ao explorar.

`npm test` roda os testes unitários da interface e do servidor (`node --test`).
