# SynthCity — Documentação de Gameplay

Guia completo de controles, mecânicas de voo, câmera, turbo, colisões, clima/horário, rádio e HUD do **SynthCity**.

---

## 1. Controles (Modo Drive)

| Tecla / Ação | Função |
| --- | --- |
| `X` | Alterna entre **Autopilot** e **Manual** |
| `V` ou `C` | Alterna câmera entre **1ª Pessoa** (cabine) e **3ª Pessoa** (chase) |
| `W` / `S` | Acelera para frente (velocidade padrão) / Freia e dá ré |
| `A` / `D` | Esterça para esquerda / direita. Enquanto `S` estiver pressionado e o spinner estiver em ré, a traseira vai para o lado pressionado. Ao soltar `S`, a direção normal volta imediatamente. |
| `Space` / `Ctrl` | Sobe / desce altitude (`15m` a `800m`, ou teto `85m` em entregas) |
| `Shift` (segurar) | **Turbo (Nitro)** com recarga, FOV dinâmico, rastro neon e som intenso |
| `L` | Liga / desliga o **Farol** volumétrico do spinner |
| `Mouse` | Na 1ª pessoa, aponta a proa e define a inclinação do voo sob impulso. Na 3ª pessoa, orbita o spinner. |
| `Alt esquerdo` (segurar) | Libera o olhar na 1ª pessoa. Solte para voltar à frente do spinner. |
| `Scroll` | Zoom (ajuste de FOV base) |
| `M` | Abre / fecha o **Mapa Geral Tático** (zoom, pan, marcar/mover Pin único) |
| `N` | Alterna a rota ativa do GPS e Autopilot entre **Missão**, **Contrato extra** e **Pin personalizado**, quando disponíveis |
| `J` | Inicia o **Modo Entrega — Episódio 01 (Turno da Meia-Noite)** |
| `F` | Avança / completa a fala atual no rádio (comms) |
| `1` / `2` | Seleciona resposta em diálogos ou usa reparo e comida no **Sky-Dock** |
| `3` | Registra o retorno na **Cápsula** |
| `4` / `5` | Usa as opções comerciais da **Cloudline Supply** ou do **Corretor** |
| `4` a `7` | Usa as opções do local. A última linha do painel sempre fecha o atendimento |
| `B` | Alterna estação de rádio (**ALL MIX → NIGHT DRIVE → CHILL WAVE**) |
| `[` / `]` | Música anterior / próxima faixa no rádio |
| `P` | Pausar / retomar música |
| `+` / `-` | Aumentar / diminuir **volume apenas da Rádio** (sincronizado com o Mixer em `Esc`) |
| `Esc` | Abrir **Menu de Configurações** (Mixer de Áudio, Qualidade **`Leve` / `Médio` / `Ultra`** e Atalhos) |

---

## 2. Mecânicas de Voo

### Autopilot Guiado por GPS vs. Manual (`X`)
- **Autopilot (ON):**
  - Segue a rota GPS A\* ativa usando *Pure Pursuit* sem cortar esquinas (entra no cruzamento antes de girar 90°) + **desvio 3D de obstáculos via raycast BVH** (pontes, vigas, passarelas e fachadas).
  - **Parada automática na chegada:** assim que alcança qualquer objetivo (coleta, entrega ou pin), o autopilot desliga automaticamente, freia até pairar parado e entrega o controle no **Modo Manual**.
  - Quando há **Missão ativa + 1 Pin personalizado**, aperte **`N`** (voando ou no mapa `M`) ou clique no marcador no mapa para escolher qual rota o GPS e o Autopilot devem seguir!
  - Sem missão nem pin, voa em modo cruzeiro livre pela cidade.
  - Na primeira pessoa, mover o mouse para apontar a proa assume o controle manual. Segure **Alt esquerdo** para olhar ao redor enquanto o Autopilot continua no controle.
- **Manual (OFF):** controle total em 3D. Ao soltar `W`, `S`, `Space` e `Ctrl`, o carro aplica desaceleração suave (*hover drag*) e **permanece parado pairando no ar**.
- A velocidade de cruzeiro manual segue o padrão calibrado para as avenidas da cidade (use **`Shift`** para ativar o Turbo).

### Turbo / Nitro (`Shift`)
- Possui barra de energia de **0% a 100%** exibida no HUD.
- Segurar `Shift` consome energia continuamente para entregar aceleração e velocidade máxima ampliadas (`2.1x`, até o teto de `460`), acompanhadas de:
  - **FOV dinâmico** (ampliação suave de campo de visão durante o boost).
  - **Rastro de luz neon** nos propulsores traseiros do spinner + glow periférico na tela.
  - **Áudio intensificado** (aumento de volume e *pitch* do vento/estresse estrutural).
- Ao soltar `Shift`, a barra recarrega automaticamente. Se esvaziar totalmente (`0%`), entra em breve *cooldown* (barra vermelha) até atingir `20%`.

### Câmera 1ª Pessoa e 3ª Pessoa (`V` / `C`)
- **1ª Pessoa:** a câmera e a cruz acompanham a proa. Com **Alt esquerdo** pressionado, mova o mouse para olhar pela cabine, inclusive para trás.
- **3ª Pessoa:** mova o mouse para orbitar o spinner, inclusive para olhar por trás durante o turbo. Use **A/D** para virar e **Espaço/Ctrl** para subir ou descer.

### Colisão, Integridade do Casco (Hull) & Faróis (`L`)
- **Sem Game Over / Sem Reset:** ao encostar em prédios, o `Collider` (BVH) aplica ricochete suave (*bounce*), tremor de impacto, **faíscas 3D** e reduz a barra de **`CASCO`** no HUD.
- Se o casco cair para **`<= 15%`** (estado crítico), o Turbo é bloqueado, a velocidade cai 25% e a `NORA-7` avisa para procurar um **Sky-Dock** para reparo.
- **Farol Volumétrico (`L`):** ativa um `SpotLight` frontal suave + cones volumétricos com shader Fresnel que se adaptam naturalmente ao ciclo dia/noite e à chuva.

---

## 3. Clima e Ciclo Dia/Noite (Dinâmico Padrão)

A simulação atmosférica roda continuamente em modo **Dynamic** padrão:

- **Ciclo Dia/Noite:** o jogo começa de noite. Cada ciclo tem 8 a 10 minutos de noite plena, 30 segundos de amanhecer, 1 a 1,5 minuto de dia e 30 segundos de entardecer. As transições suavizam a luz, a névoa e o bloom.
- **Clima Contínuo:** no modo dinâmico, o céu começa limpo e fica assim por 5 a 8 minutos entre pancadas de 25 a 40 segundos. Cada pancada tem 20% de chance de virar tempestade. Contratos podem pedir chuva ou tempestade por 50 segundos. Depois, o clima volta gradualmente ao limpo e começa um novo intervalo.

---

## 4. HUD Diegético, Rádio e Mapas

- **Painel Inferior Esquerdo (Telemetria de Voo):**
  - `MODE` (`AUTOPILOT` / `MANUAL`), `CAM` (`1ST PERSON` / `3RD PERSON`), `SPD`, `ALT`, barra de `TURBO`, barra de `CASCO` e estado do `FAROL` (`ON` / `OFF`) + timer de `⚡ OVERCLOCK`.
- **Painel Inferior Direito (Ambiente e Rádio):**
  - `TIME` (`DYNAMIC` / `NIGHT` / `DAY`), `WEATHER` (`DYNAMIC` / `CLEAR` / `RAIN` / `STORM`), **equalizador neon animado**, estação FM (`ALL MIX` / `NIGHT DRIVE` / `CHILL WAVE`), estado (`ON AIR` / `PAUSED`), título + artista e barra visual de volume (`VOL`).
- **Minimapa Circular (Canto Superior Direito):**
  - Radar *heading-up* (rotaciona acompanhando a frente do carro) com indicador de Norte (`N`) e coordenadas do setor (`SEC [X, Z]`). Usa as mesmas faixas ciano para expressas, rota âmbar e losangos violetas para Sky-Docks do mapa geral, com prédios simplificados para leitura durante o voo. A seta na borda aponta para o destino quando ele sai do círculo.
- **Mapa Geral Tático (`M`) & Beacon 3D:**
  - O mapa ocupa toda a área entre os controles e a legenda. Use a roda do mouse para dar zoom e arraste para explorar. O limite de zoom mantém a cidade preenchendo a área visível. Clique para marcar um pin manual e use **Limpar pin** para removê-lo.
  - As ruas locais são corredores estreitos entre os prédios. A cruz central e o anel do Neon Core aparecem como vias expressas contínuas em ciano. Ao aproximar, os quarteirões ganham detalhes de telhado. As praças têm fundo verde discreto, os Sky-Docks são losangos violetas e a rota ativa é âmbar. O indicador de norte e a escala mostram a orientação e as distâncias.
  - Cada ponto gera um **beacon holográfico 3D** (com fade ao se aproximar para não ofuscar o carro) e o GPS A\* traça a rota pelas avenidas priorizando a missão ativa.

---

## 5. Modo Entrega — Episódio 01 (*Turno da Meia-Noite*)

Inspirado em **Cloudpunk**, o modo de entregas traz narrativa pelo rádio com legendas e navegação obrigatória por dentro da cidade:

- **Como iniciar:** ao carregar a página, o jogo já entra direto na cidade com o **Contrato 01** ativo (basta 1 clique na tela para assumir o controle e ativar áudio/vozes; **`J`** reinicia o turno após concluir).
- **Teto Aéreo Urbano (`85m`):** durante os contratos de entrega, a altitude máxima é travada em **85m** (abaixo da altura de todos os prédios e galerias), forçando o jogador a navegar pelos corredores neon das avenidas e fazer curvas reais pelo GPS em vez de voar por cima dos telhados.
- **Beacon Holográfico com Fade de Proximidade:** visível de longe como um laser vertical fino e suave, o feixe desaparece gradualmente ao se aproximar (evitando ofuscar o carro no bloom noturno) e revela anéis holográficos giratórios + losango central no ponto de coleta/entrega.
- **GPS Turn-by-Turn:** o algoritmo A\* calcula a rota pelas avenidas (priorizando as *Skyways* a cada 6 blocos), desenha o trajeto brilhante no minimapa circular e no mapa geral, e exibe instruções de curva em tempo real (`SIGA EM FRENTE`, `VIRE À ESQUERDA`, `VIRE À DIREITA`) no painel superior esquerdo.
- **Diálogos, Vozes Neurais & Comms (i18n):**
  - Caixa de rádio na parte inferior com onda sonora animada por personagem, efeito *typewriter* e **vozes neurais em `pt-BR`** pré-geradas gratuitamente via `edge-tts` (`assets/voices/pt-BR/`) com filtros **Web Audio API** em tempo real:
    - **`NORA-7` (IA de bordo):** filtro robótico metálico (comb delay + highpass).
    - **`CONTROL`, `DR. VEX`, `LYRA`:** filtro passa-banda de rádio comunicador (`320Hz–3300Hz`).
    - **`ECHO-0`:** eco espacial etéreo.
  - Redução automática (*ducking*) da música do rádio enquanto algum personagem fala, e *fallback* automático para Web Speech API caso um idioma futuro não tenha `.mp3`.
  - Todo o texto fica estruturado por idioma em [src/data/story_ep01.js](../src/data/story_ep01.js) e o gerador de vozes em [scripts/generate_voices.py](../scripts/generate_voices.py).
- **Arco de 3 Contratos Conectados:**
  1. **Sinal Frio** (`DR. VEX`) — coleta em âmbar e entrega em verde neon.
  2. **Memória Emprestada** (`LYRA`) — puxa chuva na cidade e inclui escolha de diálogo com `NORA-7`.
  3. **Sem Destinatário** (`ECHO-0`) — tempestade com relâmpagos e **escolha final** entre entregar o núcleo à corporação (`+1200₵`) ou liberá-lo na antena aberta (`+400₵`).

---

## 6. Cidade Viva, Distritos Fixos & Eventos Dinâmicos

- **Cidade Finita Canônica (`6km × 6km`, Seed `#9746`) & 4 Distritos Delimitados:** metrópole fechada de `40 × 40` quarteirões (`[-3040m, +3040m]`) com limite de espaço aéreo e divisões de distritos claramente desenhadas no Mapa Geral (`M`):
  - **NEON CORE** (Centro — Ciano & Magenta, `2.1km × 2.1km`)
  - **EMERALD SPIRE** (Faixa Norte — Verde Esmeralda & Azul-petróleo)
  - **CRIMSON SECTOR** (Leste — Vermelho & Âmbar)
  - **VIOLET INDUSTRIAL** (Sul/Oeste — Roxo & Laranja)
  - Ao cruzar de um bairro para outro, a névoa, as luzes urbanas e os arcos neon mudam suavemente de cor, com aviso no topo e identificação no HUD (`SECTOR`). No mapa geral (`M`), cada distrito tem um fundo levemente colorido e o cabeçalho mostra o distrito atual.
- **Vida Visual:**
  - **Grandes Boulevards Expressos (`152m` de largura):** cruz central + anel viário ao redor do `NEON CORE` livres de prédios, com **tráfego em mão dupla** (múltiplas faixas indo e voltando com rios de luz vermelhos e ciano), **faixas holográficas centrais**, **mega arcos neon** na cor do distrito e **prioridade no GPS A\***!
  - **Rios de Luz no Tráfego:** carros voadores deixam rastros vermelhos (traseiros) e ciano/brancos (faróis) pelas avenidas.
  - **Arcos de Sinalização nas *Skyways*:** portais neon marcando as grandes avenidas arteriais na cor do distrito.
  - **Dirigíveis Publicitários (*Blimps*):** dirigíveis gigantes com painéis neon e holofotes varrendo o horizonte.
- **Eventos Dinâmicos no Mundo:**
  - **Perseguição Policial Aérea:** periodicamente, um carro fugitivo passa em alta velocidade perseguido por 2 viaturas com giroflex azul/vermelho piscando e sirene espacial (Web Audio).
  - **Carga Perdida (Sinal S.O.S. Opcional):** um contêiner flutuante com beacon azul/dourado surge perto de você no radar (losango dourado) com timer; desviar para coletar rende `+250₵` sem interromper a missão ativa.

---

## 7. Sky-Docks Fixos, Sinais Ocultos & Cidade Reativa

- **6 Sky-Docks Fixos nos Terraços (`[H]`):**
  - Posicionados fora das avenidas em prédios baixos dedicados (`52m`, abaixo do teto de `85m`), com vizinhança 100% fixa/determinística e visual detalhado de lojinha cyberpunk (placas neon exclusivas, vitrine iluminada, lanternas, máquina de bebidas e heliponto pintado):
    - `SKY-DOCK CENTRAL` e `CONCESSIONÁRIA DE SPINNERS` (*NEON CORE*), `EMERALD SKY-CAFE` (*EMERALD SPIRE*), `CRIMSON NOODLE BAR` (*CRIMSON SECTOR*) e `VIOLET GARAGE` e `FÁBRICA DE PEÇAS` (*VIOLET INDUSTRIAL*).
  - Ao desacelerar/pairar sobre o heliponto, abre o painel centralizado:
    - **`[1]`** Reparar Casco 100% + Turbo (`40₵`, ou cortesia se estiver com casco cheio/sem créditos).
    - **`[2]`** Comprar comida/bebida local (`25₵`) → ativa **⚡ OVERCLOCK** (recarga +40% e menor consumo de turbo por 3 minutos) + diálogo exclusivo da `NORA-7`.
    - **`[3]`** Registrar retorno na Cápsula. A última opção fecha o painel.
- **8 Caixas-Pretas / Sinais Ocultos (Lore + Créditos):**
  - 2 por distrito, exibidas como círculos tracejados **`? SINAL`** no Mapa (`M`).
  - Ao chegar a menos de `360m`, surge o **Radar de Proximidade** no topo da tela acompanhado de sonar sonoro; coletar rende **`+150₵`**, salva no `localStorage` e reproduz a memória dublada pela `NORA-7`.
- **NORA-7 Contextual & `SYNTH FM 104.9`:**
  - `NORA-7` reage ao entrar em novos distritos, tempestades elétricas, aproximação de dirigíveis e estado crítico do casco; a locutora da `SYNTH FM 104.9` entra entre músicas com boletins ao vivo sobre clima, trânsito e entregas.


## 8. Cápsula, Carteira e Cloudline Supply

- **Cápsula (`3`):** paire sobre qualquer Sky-Dock aberto para registrar o ponto de retorno e o casco. O painel mostra saldo, ganhos, gastos e Caixas-Pretas encontradas no turno. Ao reabrir o jogo no mesmo navegador, o spinner volta a essa doca com a etapa atual do contrato. Antes de escolher uma Cápsula, o retorno é no Sky-Dock Central.
- **Carteira local:** entregas, S.O.S. e Caixas-Pretas depositam créditos no mesmo saldo. Compras e etapas do episódio são gravadas automaticamente. Recomeçar o episódio com `J` reinicia o resumo do turno e mantém saldo, coleção e equipamento.
- **Cloudline Supply (`4`):** fica no Sky-Dock Central e abre depois da primeira entrega. O Radar custa **250₵** e é equipado na hora. O sonar de Caixas-Pretas passa de **360 m para 600 m**. O alcance do indicador de S.O.S. no minimapa passa de **1.200 m para 2.400 m**. O mapa geral continua mostrando o S.O.S. ativo.

## 9. Contratos Extras e Corretor

- **Scanner de Contratos (`5`):** custa **300₵** na Cloudline Supply do Sky-Dock Central e abre após a primeira entrega. Depois de instalar, pressione `5` novamente para aceitar a oferta exibida. Há um contrato extra ativo por vez, entre quatro rotas que voltam ao catálogo em sequência.
- **Rota extra:** siga o marcador ciano e chegue ao ponto de coleta e ao ponto de entrega a até **85 m de altitude**. Use `N` ou clique nos marcadores do mapa para alternar entre o extra, o episódio e o pin pessoal. A Cápsula preserva a etapa do contrato extra. Ao concluir, o pagamento entra na carteira e a rota do episódio volta a ficar ativa, se houver.
- **Corretor de Informações:** funciona no **Violet Garage** após a primeira entrega. Pressione `4` para reduzir a área de busca da Caixa oferecida a **90 m** por **30₵**, ou `5` para revelar a posição por **65₵**. Se você já comprou a pista daquela Caixa, a revelação custa os **35₵** restantes. Abra `M` e clique no marcador roxo para usar a posição revelada como pin do GPS. O mapa guarda a informação comprada até a coleta.

## 10. Salvamento, Penhor e Fábrica de Peças

- **Salvamento:** siga um S.O.S. até a carga e aproxime-se do contêiner a cerca de **52 m de altitude**, antes de o sinal expirar. Cada resgate rende **250₵** e **2 sucatas**. A cada três resgates, o jogador também recupera uma **cópia de registro**. O inventário é salvo junto com o crédito.
- **Penhor:** depois da primeira entrega, paire sobre o **Crimson Noodle Bar** e pressione `4` para vender o lote por **35₵ por sucata** e **60₵ por cópia**. O painel mostra o total antes da venda. As Caixas-Pretas permanecem na coleção. Use `5` para sair.
- **Fábrica de Peças:** o heliponto próprio fica no **Violet Industrial**. Depois da primeira entrega, use `4` para comprar a **Célula de Turbo** (**450₵**, +30% de autonomia), `5` para **Recarga Rápida** (**500₵**, +25% na taxa de recarga) e `6` para **Blindagem** (**550₵**, −25% de dano de colisão). As peças equipam na hora e permanecem instaladas ao voltar pela Cápsula. Use `7` para sair.

## 11. Concessionária de Spinners e Terminal de Lore

- **Garagem da Concessionária:** encontre o Sky-Dock magenta no **Neon Core** e pressione `4` ao pairar no heliponto após a primeira entrega. Compare os seis modelos na aba Spinners. O catálogo vai do **Courier** de fábrica ao **Zenith**, com **Interceptor** (3.200₵), **Kestrel** (4.600₵), **Aegis** (6.400₵), **Specter** (8.500₵) e **Zenith** (11.000₵). Os carros de categoria superior ganham velocidade, aceleração, proteção e autonomia. A ficha compara os limites manuais na escala do HUD, usando as peças instaladas em cada modelo.
- **Personalização:** em Visual, escolha pintura e neon. As opções **Pintura sob medida** e **Neon sob medida** liberam cores livres e permitem aplicar novas cores sem outro débito. Na aba Áudio, ouça o motor em marcha lenta e sob turbo. Cosméticos adquiridos ficam disponíveis para todos os spinners, que mantêm conjuntos equipados separados. As peças da Fábrica são compradas para o spinner atualmente em uso.
- **Inspeção e voo:** arraste a prévia para girar, use a roda do mouse para aproximar e alterne o modo noturno para ver a cor do turbo. Volte ao voo pelo botão ou com `Esc`. Se necessário, clique na tela para retomar o controle. Em voo, use `V` para ver a carroceria e `I` para abrir ou fechar o diagnóstico do spinner.
- **Terminal de Lore:** fica no **Emerald Sky-Cafe** e abre após a primeira entrega. Pressione `4` no heliponto, depois use `1` e `2` para navegar pelas oito Caixas-Pretas. Para uma Caixa já coletada, pressione `3` para decodificar a memória por **90₵**. O texto integral fica disponível para reler no Terminal sempre que voltar. Use `4` para sair do catálogo.


### Cabines em primeira pessoa

Os cinco modelos acima do Courier têm cabines próprias. Use `V` ou `C` para alternar a câmera. O painel dentro do carro mostra velocidade, altitude, casco, turbo e modo de voo. Segure **Alt esquerdo** e mova o mouse para olhar pelas laterais da cabine e para trás. O Courier mantém a cabine original.


| Spinner | Cabine | Carroceria |
|---|---|---|
| Courier | Interior original do carro de entregas | Dois módulos de carga na traseira |
| Interceptor | Manche aberto e dois mostradores circulares | Cupê de capô longo, aerofólio e barra luminosa no teto |
| Kestrel | Volante compacto e faixa de luzes de corrida | Fuselagem estreita, asas em delta e deriva dorsal |
| Aegis | Painel centrado no casco e comandos protegidos | Ponte elevada, para-brisa estreito e blindagem segmentada |
| Specter | Dois manches laterais e painel deslocado | Cabine assimétrica e motores espaçados em braços laterais |
| Zenith | Painel panorâmico e seletores circulares | Cúpula oval, turbinas anelares e proa bifurcada |


## 12. Duelo experimental em Violet Industrial

1. Entre no modo Drive e pressione **H** para marcar a zona de teste no GPS. O atalho usa o pin personalizado do mapa.
2. Siga o GPS até o cruzamento em Violet, a sudeste do Violet Garage. Entre no raio de 105 m do pin, voe entre 30 e 85 m de altitude e pressione **H** novamente. O teste exige casco acima de 15% e começa em voo manual, com o spinner equipado. Dois drones numerados entram no duelo e atacam em sequência.
3. Use **V/C** para alternar entre as duas câmeras e dispare com o **clique esquerdo**. Em primeira pessoa, a cruz acompanha a proa também fora do duelo. Mire com o mouse e segure **Alt esquerdo** para olhar ao redor com o disparo em espera. Em terceira pessoa, use **A/D** para apontar a proa enquanto o mouse orbita o spinner. A cruz indica a proa durante o duelo. O quadro ciano **EM MIRA** indica o alvo adquirido. Cada drone tem quatro segmentos de casco. Desative os dois para vencer.
4. Quando aparecer **ATAQUE EM**, o painel mostra o drone, a direção relativa à proa e a barra até o disparo. Mude de direção ou altitude, use o turbo ou passe atrás de um prédio. Ao perderem contato, os drones seguem até a última posição em que viram o spinner e depois vasculham saídas diferentes. **DRONES EM BUSCA** indica que nenhum deles está rastreando você. Eles podem recuperar contato ao virarem um quarteirão ou se você reaparecer em uma avenida.
5. Para despistar os drones, use os prédios como cobertura e abra 200 m de todos os que ainda estiverem ativos. A barra enche em quatro segundos enquanto você estiver encoberto e a pelo menos 160 m de cada um. Se a cobertura sumir ou algum drone chegar perto demais, a barra perde progresso. Use o minimapa para escolher a próxima curva.
6. **H** encerra o duelo imediatamente. Se o casco chegar a zero, o spinner volta à última Cápsula, ou ao Central se ainda não houver checkpoint. O duelo não concede créditos e não pode começar com um contrato ativo.

O acerto mostra **−25** ao lado do alvo, vira a cruz da mira em um X âmbar, solta faíscas e toca um impacto metálico. O painel informa quanto casco você perdeu se for atingido. O último acerto desativa o drone com um clarão breve, destroços e fumaça, acompanhado por uma explosão grave. O preset **Leve** usa menos partículas. Pulso, carga inimiga, disparo inimigo e dano no próprio casco têm sons distintos que seguem o canal de efeitos em **Esc**.

### Comparação de combate na garagem

Os seis spinners desativam cada drone com quatro acertos. A garagem compara alcance, recarga e dano por tiro de drone com o spinner equipado. A peça de blindagem da Fábrica reduz dano de colisão.

| Spinner | Alcance do pulso | Recarga | Casco perdido por tiro de drone |
| --- | ---: | ---: | ---: |
| Courier | 135 m | 0,64 s | 14 |
| Interceptor | 145 m | 0,60 s | 15 |
| Kestrel | 150 m | 0,55 s | 14 |
| Aegis | 145 m | 0,60 s | 11 |
| Specter | 150 m | 0,52 s | 13 |
| Zenith | 155 m | 0,52 s | 12 |

Durante o duelo, o minimapa aproxima a área ao redor do spinner e acompanha cada drone com um losango vermelho numerado. A faixa **COMBATE** mostra a distância e a altura relativa do drone mais próximo, inclusive atrás de prédios. Abra o mapa com **M** para ver a posição e a altitude de cada drone enquanto o duelo está pausado. O contato de um drone desaparece quando ele é desativado ou quando o encontro termina.
