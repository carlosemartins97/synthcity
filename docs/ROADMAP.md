# SynthCity — Roadmap de Funcionalidades

Registro das melhorias planejadas e implementadas neste fork para tornar o **SynthCity** mais divertido, interativo e fácil de evoluir.

---

## Concluído

### Controle Manual Completo por Teclado + Mini-HUD
- [x] Alternância entre **Autopilot** e **Manual** com a tecla `X`.
- [x] No modo manual, o carro permanece **parado em hover** quando nenhuma tecla de movimento está pressionada.
- [x] Movimentação com `W`/`S` (frente/ré) e esterçamento com `A`/`D` (com *banking* e acompanhamento de câmera mantendo o mouse livre para olhar ao redor).
- [x] Controle vertical com `Space` (subir) e `Ctrl` (descer) com feedback de inclinação.
- [x] Trava de velocidade máxima ao pressionar `W`, com ajuste dinâmico via `Q`/`E`, presets `1`/`2`/`3` e boost temporário no `Shift`.
- [x] Mini-HUD cyberpunk exibindo modo atual, velocidade, limite de velocidade máxima e altitude.
- [x] Atualização da lista de controles no terminal (`js/ui-v3.js`) e reset seguro de teclas ao sair do Pointer Lock (`Esc`).
- [x] Documentação de arquitetura ([ARCHITECTURE.md](./ARCHITECTURE.md)) e roadmap ([ROADMAP.md](./ROADMAP.md)).

---

### Experiência de Voo, HUD, Clima e Colisão
- [x] **HUD diegético cyberpunk completo:** velocímetro, limite `MAX`, altitude, modo (`AUTOPILOT`/`MANUAL`), câmera (`1ST`/`3RD`), barra de Turbo, horário/clima e nome da música/artista tocando no rádio.
- [x] **Rádio aprimorado:** exibição de título/artista no HUD + tecla `[` para faixa anterior (`]` próxima, `P` pausa).
- [x] **Turbo (Nitro) com recarga (`Shift`):** barra de energia 0–100% com cooldown, FOV dinâmico, rastros de luz neon nos propulsores traseiros, overlay de velocidade e áudio intensificado.
- [x] **Câmera 1ª e 3ª pessoa (`V` / `C`):** alternância entre cockpit e câmera *chase* orbitável atrás do spinner.
- [x] **Seletor de Clima e Horário (`T` / `G` e `#settings`):** modos `Night`, `Day`, `Dynamic` (ciclo contínuo) e climas `Clear`, `Rain` (partículas infinitas) e `Storm` (chuva intensa + relâmpagos).
- [x] **Colisão com Bouncing:** ricochete suave ao bater em prédios com perda de integridade do casco e possibilidade de reparo na doca.
- [x] **Minimapa Circular + Mapa Geral (`M`) + Beacon 3D + GPS A\*:** mapa procedural infinito em estilo Cloudpunk/blueprint com rota GPS pelas avenidas, *turn-by-turn* e beacon 3D colorido por fase.
- [x] **Modo Entrega — Episódio 01 (*Turno da Meia-Noite*):** sistema de diálogos estilo Cloudpunk com **vozes neurais gratuitas em `pt-BR`** + filtros Web Audio (voz robótica na `NORA-7`, rádio nos NPCs, eco etéreo na `ECHO-0` + *ducking* musical), teto aéreo de `85m`, pins customizados independentes da missão ativa e 3 contratos narrativos com 2 finais.
- [x] **Clima & Horário Dinâmicos com Transição Suave:** modo `Dynamic` ativo por padrão tanto para horário (com névoa de crepúsculo/amanhecer) quanto para clima (interpolação contínua de chuva, vento, visibilidade e relâmpagos).
- [x] **Autopilot Guiado por GPS + Seleção de Pins (`N` / clique no mapa):** o piloto automático segue a rota A\* da missão ativa ou do pin customizado selecionado pelo jogador, com curvas puras de 90°, desvio 3D de pontes/vigas e parada automática em Modo Manual ao chegar.
- [x] **Áudio Climático Procedural:** som contínuo de chuva proporcional à intensidade e som de trovão sincronizado com os relâmpagos via Web Audio API.
- [x] **Rádio Aprimorado & Menu de Configurações de Áudio (`Esc`):** 3 estações temáticas (`ALL MIX`, `NIGHT DRIVE`, `CHILL WAVE`), equalizador neon animado e **Audio Mixer ao vivo** salvo em `localStorage` com sliders independentes para **Geral (Master)**, **Rádio/Música**, **Vozes/Falas** e **Efeitos/Clima**, além de `[MUTE ALL]` e `[RESET PADRÃO]`.
- [x] **Dev Experience (DX) & Deploy:** `UpdateIndexHtmlPlugin` no Webpack atualizando `index.html` automaticamente a cada build, script `npm run dev` com `--watch` e `vercel.json` pronto para deploy estático gratuito.
- [x] **Cidade Viva & Metrópole Finita (`6km × 6km`, Seed `#9746`):** 4 Distritos geometricamente delimitados e desenhados com bordas/rótulos no Mapa Geral (`M`) (`NEON CORE`, `EMERALD SPIRE`, `CRIMSON SECTOR`, `VIOLET INDUSTRIAL`), limite de espaço aéreo, rios de luz no tráfego, arcos neon nas *Skyways*, dirigíveis publicitários, perseguições policiais aéreas e eventos de **Carga Perdida (S.O.S.)**.
- [x] **Grandes Boulevards Expressos (`152m`) + Tráfego em Mão Dupla:** cruz expressa central + anel viário ao redor do `NEON CORE` com múltiplas faixas indo e voltando, divisores holográficos, mega arcos neon, destaque no mapa (`M`) e prioridade no GPS A\*.
- [x] **Cidade Reativa & Atrações (Sky-Docks Fixos, Caixas-Pretas, NORA-7 & Synth FM):**
  - **Sky-Docks** fixos no topo de prédios baixos dedicados (`52m`, fora das ruas), construídos como lojinhas cyberpunk detalhadas (`SkyDockBuilder.js`) com placas neon exclusivas, vitrine iluminada, lanternas, heliponto pintado e menu centralizado (`[1]` Reparar Casco/Turbo, `[2]` Comida/Bebida com buff de Overclock 3m, `[3]` Cápsula, saída após a última opção da doca).
  - **8 Caixas-Pretas** (2 por distrito) com círculos de busca (`? SINAL`) no Mapa (`M`), radar visual de proximidade e sonar sonoro, rendendo `+150₵` e memórias dubladas em `pt-BR`.
  - **NORA-7 Contextual + Boletins da `SYNTH FM 104.9`:** 25 novas falas dubladas em `pt-BR` reagindo a distritos, tempestades, dirigíveis e estado do casco, além de flashes de rádio entre músicas.
  - **Farol Volumétrico (`L`) & Integridade do Casco (Hull):** `SpotLight` + shader Fresnel reativos ao ciclo dia/noite e chuva, faíscas 3D em colisões e bloqueio de turbo em estado crítico (`<= 15%`).
- [x] **Overhaul de Performance & Boot em Etapas:** tela de loading cyberpunk (`#bootLoader`), pré-construção em cache dos 1.600 quarteirões, `prewarmGpu()` de texturas/shaders/Bloom, contagem fixa de luzes (zero recompilação em voo), `InstancedMesh` no tráfego, `Collider` em `O(1)`, minimapa a 24 FPS, seletor ao vivo de `Qualidade / Escala` no `Esc`, holofotes volumétricos nos dirigíveis e remoção dos controles manuais de velocidade (`Q/E/1-3`) e dia/clima (`T/G`).
- [x] **Documentação de Gameplay:** atualizado [GAMEPLAY.md](./GAMEPLAY.md) com tabela completa de controles e mecânicas.

---

### Progressão, exploração e garagem

- [x] **Cápsula e carteira persistente**, com resumo do turno e retomada do episódio.
- [x] **Cloudline Supply**, com radar de longo alcance e scanner de contratos extras independentes do episódio.
- [x] **Corretor de Informações**, com pista de busca e revelação de Caixas-Pretas no mapa.
- [x] **Resgate de S.O.S., Penhor e Fábrica de Peças**, com inventário e upgrades por spinner.
- [x] **Terminal de Lore**, com decodificação das memórias coletadas.
- [x] **Concessionária**, com seis modelos, prévia 3D, pintura, neon, áudio e configurações por veículo.
- [x] **Cabines e carrocerias**, com instrumentos próprios nos cinco modelos compráveis e traços externos distintos nos seis.

## Em validação

- Duelo opcional em Violet Industrial com dois drones, pulso frontal e desfechos de desativação ou fuga. A perseguição usa a malha de avenidas e a última posição avistada do jogador. Validar curvas, cobertura, retomada de contato e custo no preset Leve.

## Próximas Sugestões (Priorização Aberta)

### Sistema de encontros

- **Objetivos reutilizáveis de combate:** transformar fuga, desativação e escolta em objetivos que poderão ser usados pela narrativa.
- **Balanceamento dos seis spinners:** validar a viabilidade do Courier inicial, a diferença entre os veículos e o desempenho dos encontros no preset Leve.

### 1. Expansão de Gameplay e Pontuação
- **Entregas Infinitas (Pós-Episódio 01):** contratos procedurais contínuos após o final da história para continuar acumulando créditos (`₵`).
- **Corridas aéreas e checkpoints neon:** percurso contra o relógio com anéis luminosos. O formato do minijogo e sua relação com a economia ainda estão em aberto.
- **Sistema de Near-Miss:** pontuar quando o jogador passa raspando em prédios ou tráfego aéreo em alta velocidade.
- **Recordes locais:** registrar melhores pontuações quando houver atividades com placar.

### 2. Alertas e Feedback de Voo
- **Indicador de proximidade / radar:** usar `Collider.raycast` para mostrar alerta visual antes de encostar em um prédio.
- **História:** expandir a narrativa depois das próximas atividades opcionais.

### 3. Developer Experience (DX)
- Automatizar a atualização do bundle em `index.html` (ex.: `html-webpack-plugin` ou script de build/dev com `webpack-dev-server` e live reload).
