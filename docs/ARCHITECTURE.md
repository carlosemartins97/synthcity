# SynthCity — Arquitetura e Funcionamento do Projeto

Este documento descreve como o **SynthCity** (fork de [jeffbeene/synthcity](https://github.com/jeffbeene/synthcity)) é estruturado, como seus módulos interagem e como estender o projeto com novas funcionalidades.

---

## 1. Stack Tecnológica

- **Renderização 3D:** [Three.js](https://threejs.org/) (`0.159.0`) com `WebGLRenderer`, `ACESFilmicToneMapping` e pós-processamento (`EffectComposer`, `RenderPass`, `FXAAShader`, `UnrealBloomPass`).
- **Colisão acelerada:** [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (`0.6.8`) para interseção esfera-malha e raycast em tempo real contra prédios.
- **Geração procedural:** Ruído Perlin (`js/proc-noise.js`) + gerador determinístico `Alea` (`js/alea.js`) semeado por `worldSeed`.
- **Áudio:** Web Audio API via `AudioListener`, `Audio` e `AudioLoader` do Three.js.
- **Bundler:** Webpack 5 (`webpack.config.js`), gerando `dist/main.[contenthash].js`.
- **UI de Terminal:** HTML/CSS (`index.html`, `css/style-v6.css`) + jQuery 3.7.1 + script `js/ui-v3.js`.

---

## 2. Estrutura de Diretórios

```text
synthcity/
├── index.html                  # Entrada HTML, terminal de boot, configurações, HUD e <canvas>
├── vercel.json                 # Configuração de deploy estático na Vercel (outputDirectory: ".")
├── webpack.config.js           # Entry: ./src/index.js -> Output: ./dist/main.[contenthash].js + auto-sync HTML
├── package.json                # Dependências e scripts `npm run dev` / `npm run build`
├── scripts/
│   └── generate_voices.py      # Gerador gratuito (edge-tts) das vozes neurais pt-BR dos personagens
├── css/
│   └── style-v6.css            # Tema cyberpunk/terminal + estilos do HUD
├── js/
│   ├── ui-v3.js                # Animação do terminal, leitura das configurações e lista de controles
│   ├── alea.js                 # PRNG determinístico
│   └── proc-noise.js           # Implementação de Perlin Noise usada nos blocos e turbulência
├── assets/
│   ├── models/                 # Modelos .obj (spinner, prédios, megabuildings, ads, toppers, tráfego)
│   ├── textures/               # Texturas PBR, mapas emissivos, céus (sky_night/sky_day) e vidro
│   ├── sounds/                 # Efeitos sonoros (vento, estresse, ambiente, chimes, colisão)
│   ├── voices/                 # Vozes neurais pré-geradas por idioma (ex.: pt-BR/*.mp3)
│   └── music/                  # 16 faixas synthwave (.mp3) tocadas pela classe Radio
├── dist/                       # Bundle de produção gerado pelo Webpack
├── docs/                       # Documentação de arquitetura, gameplay e roadmap
└── src/
    ├── index.js                # Classe Game: inicialização, loop principal, cena, luzes e eventos
    ├── data/
    │   ├── districts.js                # Mapa finito 6km x 6km (seed #9746), 4 distritos e Grand Boulevards (152m)
    │   ├── reactive_city.js            # 4 Sky-Docks fixos, 8 Caixas-Pretas, NORA-7 contextual e boletins Synth FM
    │   └── story_ep01.js               # Roteiro i18n (pt-BR) e definição de personagens do Episódio 01
    └── classes/
        ├── AssetManager.js             # Carregamento centralizado de texturas, .obj e materiais (+ progresso de boot)
        ├── CityReactivity.js           # Sky-Docks interativos, radar/sonar de Caixas-Pretas, NORA-7 e Synth FM 104.9
        ├── Collider.js                 # Gerenciador de colisão BVH O(1) (swap-and-pop, zero alocação por frame)
        ├── Generator.js                # Grid circular sob demanda com streaming incremental por frame
        ├── GeneratorItem_CityBlock.js  # Quarteirões em cache (40x40), hash determinístico, megabuildings e arcos Skyway
        ├── GeneratorItem_CityLight.js  # Pool de 5 PointLights coloridas pela paleta do distrito
        ├── GeneratorItem_Traffic.js    # Carros voadores (mão dupla nas Boulevards) + pool InstancedMesh (2 draw calls)
        ├── GeneratorUtils.js           # Helpers de ruído, rotação e seleção de materiais
        ├── PlayerController.js         # Captura de teclado, mouse e scroll (com reset ao destravar)
        ├── PlayerCar.js                # Modo Drive: física, farol volumétrico Fresnel (L), casco/faíscas, autopilot 90° BVH
        ├── Player.js                   # Modo Freeroam: câmera livre
        ├── Radio.js                    # 3 estações FM (B), volume independente (+/-), EQ, ducking e boletins ao vivo
        ├── SkyDockBuilder.js           # Lojinhas 3D detalhadas nos terraços (CanvasTexture, mergeGeometries, bloom calibrado)
        ├── Weather.js                  # Ciclo dia/noite e clima dinâmicos + áudio procedural chuva/trovão + setDrawRange
        ├── MapSystem.js                # Minimapa 24 FPS, mapa 6km com distritos/Sky-Docks/Sinais (M), GPS A* e beacons 3D
        ├── WorldEvents.js              # Dirigíveis (holofotes volumétricos), perseguição policial em pool e Carga S.O.S.
        ├── DialogueSystem.js           # Caixa de comms estilo Cloudpunk, vozes neurais e filtros Web Audio
        ├── CourierSystem.js            # Orquestrador do Episódio 01, teto aéreo (85m) e HUD de missão/GPS
        └── Shaders.js                  # Shaders auxiliares
```

---

## 3. Ciclo de Vida, Tela de Boot e Otimizações de Performance

1. **Carregamento em Etapas (`#bootLoader` & `runStagedBoot`)**
   - `0%–56%`: `AssetManager` baixa modelos `.obj`, texturas e áudios exibindo o arquivo atual na barra de progresso.
   - `58%–88%`: `runStagedBoot()` pré-constrói **todos os 1.600 quarteirões (`40 × 40`)** da metrópole `6km × 6km` em cache assincronamente por frame. Durante o voo, o `Generator` apenas alterna `group.visible` em `O(1)` — zero cálculo de *Perlin noise* ou alocação de prédios durante o gameplay.
   - `91%–100%`: `prewarmGpu()` sobe 100% das texturas (incluindo `CanvasTexture` dos Sky-Docks) para a VRAM via `renderer.initTexture()`, compila 100% dos shaders via `renderer.compile()` e executa um passe inicial do `UnrealBloomPass` antes de liberar o botão `[ INICIAR VOO ]`.
2. **Garantia Zero-Stutter & Otimização de GPU/CPU**
   - **Contagem fixa de luzes na cena:** `5` `cityLights` + `1` `PointLight` compartilhada entre os 4 Sky-Docks (controlada por `intensity` sem alterar `.visible`) + `1` `SpotLight` do farol (mantido `visible = true`, `intensity = 0` de dia/desligado) + halos aditivos nas viaturas policiais. Isso garante que `NUM_POINT_LIGHTS` e `NUM_SPOT_LIGHTS` nunca mudem no GLSL, eliminando recompilações de shaders em voo.
   - **Draw Calls:** rastros luminosos de todo o tráfego consolidados em **2 `InstancedMesh` globais** (`GeneratorItem_Traffic.js`); geometria estática de cada lojinha Sky-Dock unificada com `mergeGeometries` + *distance culling* acima de `950m`.
   - **CPU & Memória:** `Collider` em `O(1)` (*swap-and-pop*) com `Matrix4`/`Sphere` pré-alocados; raycasts do Autopilot reduzidos e cacheados a cada 2 frames; minimapa limitado a ~24 FPS sem `shadowBlur`; partículas de chuva usando `setDrawRange`; e áudio unificado no `AudioContext` global do Three.js.
   - **Escala de Render (DPR):** cap automático do `devicePixelRatio` base em `1.5` com seletor ao vivo no menu `Esc` (`Leve`, `Médio`, `Ultra`) salvo em `localStorage`.

---

## 4. Geração da Cidade & Determinismo (`Generator`)

A classe [Generator.js](../src/classes/Generator.js) mantém um grid 2D (`cell_count × cell_count`) centralizado na célula atual da câmera (`Math.floor(pos / cell_size)`):

- **CityBlock** (`cell_size = 152`, `cell_count = 34`): ativa quarteirões pré-construídos do cache (`12` reativações/frame). Toda a decoração (`Advert`, `Topper`, `Smoke`, `Spotlight`) usa **hash espacial determinístico da coordenada `(x, z)`**, garantindo que cada região da cidade — especialmente o entorno dos 4 Sky-Docks — mantenha sempre a exata mesma aparência.
- **CityLights** (`cell_size = 608`, `cell_count = 8`): reutiliza o pool fixo de `5` `PointLight`s para iluminar áreas da cidade à noite.
- **Traffic** (`cell_size = 152`, `cell_count = 12`, `max_spawns_per_frame = 4`): gera carros voadores em mão dupla organizada nas *Grand Express Boulevards* e em 4 direções nas avenidas secundárias.

---

## 5. Controles, Câmera e Física do Veículo

### `PlayerController`
Escuta eventos de teclado e mouse quando o Pointer Lock está ativo (`enabled = true`):
- Diferencia **estado contínuo** (segurar tecla: `key_up`, `key_down`, `key_left`, `key_right`, `key_space`, `key_ctrl`, `key_shift`, etc.) de **pulso único** por frame (`key_pressed_x`, `key_pressed_q`, `key_pressed_e`, `key_pressed_1/2/3`, `key_pressed_p`, `key_pressed_right_bracket`).
- Possui `reset()` chamado no `unlock` do Pointer Lock para evitar teclas presas ao abrir o menu (`Esc`).

### `PlayerCar` (Modo Drive)
Possui dois modos alternáveis com **`X`**, câmera 1ª/3ª pessoa com **`V`/`C`** e sistema de Turbo com **`Shift`**:
- **Autopilot (ON):** o spinner segue a rota autônoma, `W` acelera, `S` reduz a velocidade e `Shift` ativa o Turbo. Na primeira pessoa, segure `Alt esquerdo` para olhar ao redor. Mover o mouse para orientar a proa assume a pilotagem manual.
- **Manual (OFF):**
  - **Hover parado:** ao soltar `W`/`S`/`Space`/`Ctrl`, o veículo desacelera suavemente até parar no ar (`manual_drag = 0.94`).
  - **`W` / `S`:** acelera para frente / freia e dá ré na direção do carro, sempre **travado no limite `manual_max_speed`**.
  - **Mouse e `A` / `D`:** o mouse orienta a proa nos eixos horizontal e vertical em primeira pessoa e orbita a câmera em terceira pessoa. `A` e `D` esterçam com inclinação lateral.
  - **`Space` / `Ctrl`:** sobe e desce verticalmente (limites entre `15m` e `800m`, ou `85m` durante contratos).
  - **Faróis (`L`):** `SpotLight` frontal suave + 2 cones de shader volumétrico Fresnel adaptados ao ciclo dia/noite e chuva.
  - **Casco (Hull):** colisões reduzem integridade e soltam faíscas 3D; abaixo de `15%` o turbo trava até reparar num Sky-Dock.
  - **Turbo (`Shift`):** energia `0–100%` com recarga automática, FOV dinâmico, rastros luminosos neon nos propulsores traseiros e som mais intenso.
  - **Câmera (`V` / `C`):** alterna entre cockpit (1ª pessoa) e chase camera orbitável (3ª pessoa).
  - **HUD (`#hud`):** exibe telemetria de voo (esquerda) e clima/horário/rádio (direita).

---

## 6. Colisão (`Collider`)

- Todos os prédios e lojas têm sua geometria pré-processada com `computeBoundsTree()` no `AssetManager`.
- `Collider.intersectsSphere(pos, rad)` filtra primeiro os meshes dentro de `maxDist = 600` (atualizando `meshesInRange` a cada `160` unidades) e testa interseção esfera-BVH.
- Ao colidir no modo Drive, `PlayerCar.handleBounceCollision()` reverte à posição segura anterior, calcula a normal do impacto via `Collider.raycast()` e aplica um **bouncing elástico** sem dano e sem resetar o veículo.

---

## 7. Ambientes, Clima e Áudio Procedural (`WeatherSystem` + `Radio`)

- Em [src/classes/Weather.js](../src/classes/Weather.js), `WeatherSystem` gerencia:
  - **Horário (`dynamic`, `night`, `day` — tecla `T`):** interpola suavemente `scene.background`, `scene.fog` (com névoa de crepúsculo + paleta do distrito atual), `sunLight`, `ambientLight`, `bloomPass.strength`, `cityLights` e janelas emissivas.
  - **Clima (`dynamic`, `clear`, `rain`, `storm` — tecla `G`):** interpola continuamente `rainIntensity` e `stormIntensity`, controlando até 1.600 partículas de chuva, visibilidade, **áudio contínuo de chuva** e **relâmpagos com som de trovão sincronizado** via Web Audio API.
  - O relógio de luz percorre noite, amanhecer, dia e entardecer, com duração própria para cada fase. O clima usa um relógio independente: intercala períodos secos longos com pancadas breves. Pedidos de chuva de um contrato têm duração limitada e, ao acabar, reiniciam o intervalo seco.
- Em [src/classes/Radio.js](../src/classes/Radio.js): 3 estações FM (`ALL MIX`, `NIGHT DRIVE`, `CHILL WAVE` com `B`), equalizador animado e **faixa de volume 100% independente (`+`/`-`)** com `setDucking()` para não afetar vozes, clima ou efeitos sonoros.

---

## 8. Metrópole Finita (`6km × 6km`), Distritos, Eventos e Mapa (`MapSystem` + `WorldEvents`)

- **[src/data/districts.js](../src/data/districts.js):** trava a seed canônica `#9746` e define a metrópole finita de `40 × 40` blocos (`[-3040m, +3040m]`) dividida em **4 distritos geométricos** (`NEON CORE`, `EMERALD SPIRE`, `CRIMSON SECTOR`, `VIOLET INDUSTRIAL`).
- **[src/classes/MapSystem.js](../src/classes/MapSystem.js):** renderiza em Canvas 2D o **minimapa circular** e os elementos dinâmicos do **mapa geral (`M`)**. Gerencia marcadores do episódio, do contrato extra e do pin pessoal (alternância com `N`), **GPS A\*** persistente que desvia de megabuildings e **beacons holográficos 3D** com fade de proximidade.
- **[src/classes/MapCity.js](../src/classes/MapCity.js):** compartilha a geometria das ruas, vias expressas e volumes esquemáticos dos prédios entre os dois mapas. No mapa geral, a base é reaproveitada enquanto centro, zoom e dimensões permanecem iguais. O minimapa usa volumes compactos e mantém o limite de atualização de 24 FPS.
- **[src/classes/WorldEvents.js](../src/classes/WorldEvents.js):** gerencia **dirigíveis publicitários** com holofotes no céu, **perseguições policiais aéreas** (giroflex vermelho/azul + sirene espacial Web Audio) e eventos opcionais de **Carga Perdida (S.O.S.)** exibidos no radar e no mapa.

---

## 9. Sistema Narrativo & Modo Entrega (`DialogueSystem` + `CourierSystem`)

- **[src/data/story_ep01.js](../src/data/story_ep01.js):** armazena os diálogos estruturados por `locale` (`'pt-BR'` por padrão), facilitando a adição de novos idiomas sem tocar na lógica.
- **[src/classes/DialogueSystem.js](../src/classes/DialogueSystem.js):** gerencia fila de falas, animação *typewriter*, reprodução de vozes neurais (`assets/voices/<locale>/<id>.mp3`) através de cadeias de filtros **Web Audio API** (`robot`, `radio`, `ethereal`), *ducking* automático da música do rádio, fallback para `window.speechSynthesis` e escolhas interativas `[1]`/`[2]`.
- **[scripts/generate_voices.py](../scripts/generate_voices.py):** script Python gratuito usando `edge-tts` para gerar os `.mp3` de todos os personagens a partir do roteiro em `story_ep01.js`.
- **[src/classes/CourierSystem.js](../src/classes/CourierSystem.js):** orquestra o Episódio 01 (3 contratos coleta→entrega em cruzamentos de avenida de `1,4km` a `3,5km`), ativa o teto aéreo urbano (`player.maxAltitude = 85`), dispara diálogos *en-route* no meio do voo, controla transições climáticas (chuva/tempestade) e exibe o HUD de missão + GPS no canto superior esquerdo.

---

## 10. Fluxo de Desenvolvimento e Build (DX Automatizado)

1. Instale dependências (se necessário):
   ```bash
   npm install
   ```
2. Para desenvolvimento contínuo com rebuild automático ao salvar:
   ```bash
   npm run dev
   ```
3. Para build de produção:
   ```bash
   npm run build
   ```
   - O plugin `UpdateIndexHtmlPlugin` em `webpack.config.js` atualiza automaticamente o hash `dist/main.<hash>.js` dentro de `index.html` a cada build (sem edição manual!).
4. Sirva a raiz do projeto (`synthcity/`) via servidor HTTP local (ex.: `python3 -m http.server 8080` ou `npx http-server`).


## 11. Progresso, comércio e atividades opcionais

| Módulo | Responsabilidade |
|---|---|
| [ProgressSave](../src/classes/ProgressSave.js) | Centraliza saldo, totais do turno, inventário, equipamentos, memória, episódio, rota extra, ponto de retorno e configuração por spinner em `localStorage` (`synthcity_progress_v1`). Completa saves da versão 1 com os valores padrão e importa IDs de Caixas-Pretas do formato legado quando necessário. |
| [CityReactivity](../src/classes/CityReactivity.js) | Abre o painel ao pairar no heliponto, despacha ações por doca e calcula a tecla de saída depois da última ação. A Cápsula grava doca e casco e mostra o resumo do turno. A primeira entrega do episódio libera o comércio. |
| [Commerce](../src/data/commerce.js) | Centraliza preços, alcances, rotas extras e definições do radar, scanner, corretor, penhor, peças e Terminal de Lore. |
| [SideContracts](../src/classes/SideContracts.js) | Controla uma rota extra de coleta e entrega por vez, com estado próprio salvo e navegação no MapSystem. A conclusão credita a recompensa e devolve a seleção à rota do episódio quando aplicável. |
| [CityReactivity](../src/classes/CityReactivity.js) e [MapSystem](../src/classes/MapSystem.js) | Aplicam os alcances do radar às Caixas-Pretas e ao S.O.S., respectivamente. O corretor grava a informação comprada no save e o mapa a usa até o jogador coletar a Caixa. |
| [WorldEvents](../src/classes/WorldEvents.js) e [DockCatalog](../src/classes/DockCatalog.js) | O resgate de S.O.S. alimenta o inventário que o penhor liquida. O catálogo da doca Emerald lista as memórias e libera o texto integral das Caixas coletadas mediante decodificação. |

Na retomada em [index.js](../src/index.js), o jogo aplica o spinner e seus equipamentos, restaura o retorno da Cápsula e o episódio, depois recompõe a rota extra. As compras e recompensas passam por `ProgressSave.commit`, que rejeita débitos acima do saldo.

## 12. Garagem, spinners e cabines

- [SpinnerGarage](../src/classes/SpinnerGarage.js) controla as abas de veículos, visual e áudio, incluindo a prévia de pintura e neon e a audição do motor via [EngineAudition](../src/classes/EngineAudition.js). [SpinnerPreview](../src/classes/SpinnerPreview.js) reutiliza o renderer do jogo e atualiza a prévia quando há interação.
- [spinner_vehicles.js](../src/data/spinner_vehicles.js) define os seis veículos e suas características de voo. [spinner_cosmetics.js](../src/data/spinner_cosmetics.js) define os cosméticos compartilhados. O save guarda a seleção visual e as peças instaladas por veículo. [PlayerCar](../src/classes/PlayerCar.js) aplica esse conjunto ao trocar de spinner.
- [SpinnerModels](../src/classes/SpinnerModels.js) produz e agrupa as geometrias externas dos cinco modelos compráveis e o suporte de carga do Courier. A garagem e o carro em voo compartilham os modelos mantidos em cache pelo PlayerCar. Casco e acabamento usam lotes por material, com luzes agrupadas numa malha e canopy separado.
- [SpinnerCockpit](../src/classes/SpinnerCockpit.js) define o ponto de vista, os comandos e os instrumentos dos cinco modelos compráveis. Reutiliza as texturas internas do Courier. A telemetria usa uma textura Canvas compartilhada e só é redesenhada em primeira pessoa quando os dados mudam, até 8 Hz. A cabine é renderizada depois do bloom da cidade.


## 13. Protótipo de duelo entre spinners

- [SpinnerDuel](../src/classes/SpinnerDuel.js) coordena o encontro em Violet, o aviso de ataque e os resultados de desativação, fuga, cancelamento e derrota. O protótipo é acionado pelo jogador e não grava progresso. O encontro usa o perfil de combate do spinner equipado em [spinner_vehicles.js](../src/data/spinner_vehicles.js), a mesma fonte usada na comparação da garagem.
- [DuelPursuit](../src/classes/DuelPursuit.js) guarda a posição e a direção observadas por cada drone antes de perder contato. Cada aeronave segue a última posição observada e depois busca ao redor dela pelas avenidas. As consultas de visão e de direção são alternadas entre os drones, a cada 160 ms por drone. O sensor alcança 400 m e a verificação de cobertura para a fuga usa até 460 m a partir do spinner.
- Se a linha direta estiver bloqueada, a perseguição usa os cruzamentos do mapa como pontos de passagem. Cada cálculo tem limite de 24 raios, intervalo mínimo entre tentativas e alturas alternativas para contornar obstáculos. Raios laterais e uma esfera à frente verificam o espaço para o casco em movimento. O deslocamento máximo por quadro dos drones acompanha o passo de referência do voo manual a 60 FPS. As rotas do GPS do jogador são independentes.
- Em primeira pessoa, [PlayerCar](../src/classes/PlayerCar.js) orienta a proa com o mouse e usa a inclinação para calcular a subida ou a descida sob impulso. A cruz usa a direção da proa e `Alt esquerdo` libera a câmera enquanto suspende o disparo. Em terceira pessoa, o duelo usa a direção horizontal da proa e a câmera orbita com o mouse. O disparo confirma a linha de visão do spinner no momento do clique. Os drones compartilham geometria e materiais e mantêm casco, rota e tempo de ataque próprios. Há uma carga de ataque inimigo por vez.
- O dano de combate usa o casco e os efeitos de [PlayerCar](../src/classes/PlayerCar.js). As peças que reduzem dano de colisão seguem aplicadas às colisões. O retorno por derrota usa o checkpoint já existente em [CityReactivity](../src/classes/CityReactivity.js).
- O mapa lê as posições dos drones ativos enquanto o duelo está ativo. O minimapa mantém seu limite de atualização e usa escala mais próxima durante o combate. O marcador no mundo mostra os segmentos de casco e os atualiza a cada acerto.
- Os corpos dos drones compartilham três malhas agrupadas por material. O [Collider](../src/classes/Collider.js) consulta só o primeiro acerto por malha no BVH e devolve a interseção mais próxima. [DuelImpactEffects](../src/classes/DuelImpactEffects.js) reaproveita buffers de acertos e explosões, com menos partículas no preset Leve. O último efeito termina após a vitória. [DuelAudio](../src/classes/DuelAudio.js) sintetiza os sons no contexto já usado pelo jogo e aplica o volume de efeitos.
