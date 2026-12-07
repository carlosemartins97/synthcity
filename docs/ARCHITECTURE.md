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
├── webpack.config.js           # Entry: ./src/index.js -> Output: ./dist/main.[contenthash].js
├── package.json                # Dependências e script `npm run build`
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
│   └── music/                  # 16 faixas synthwave (.mp3) tocadas pela classe Radio
├── dist/                       # Bundle de produção gerado pelo Webpack
├── docs/                       # Documentação de arquitetura e roadmap
└── src/
    ├── index.js                # Classe Game: inicialização, loop principal, cena, luzes e eventos
    └── classes/
        ├── AssetManager.js             # Carregamento centralizado de texturas, .obj e materiais
        ├── Collider.js                 # Gerenciador de colisão BVH com filtro espacial
        ├── Generator.js                # Grid circular infinito que acompanha a câmera
        ├── GeneratorItem_CityBlock.js  # Prédios, megabuildings, anúncios, toppers, fumaça, holofotes
        ├── GeneratorItem_CityLight.js  # Pool de 10 PointLights coloridas distribuídas pela cidade
        ├── GeneratorItem_Traffic.js    # Carros voadores circulando em camadas de altitude
        ├── GeneratorUtils.js           # Helpers de ruído, rotação e seleção de materiais
        ├── PlayerController.js         # Captura de teclado, mouse e scroll (com reset ao destravar)
        ├── PlayerCar.js                # Modo Drive: física do spinner, autopilot, voo manual e HUD
        ├── Player.js                   # Modo Freeroam: câmera livre
        ├── Radio.js                    # Playlist embaralhada com metadados, prev/next, pause e HUD
        ├── Weather.js                  # Ciclo dia/noite dinâmico, chuva e tempestade com relâmpagos
        ├── MapSystem.js                # Minimapa circular, mapa tático infinito (M) e beacon 3D
        └── Shaders.js                  # Shaders auxiliares
```

---

## 3. Ciclo de Vida e Loop Principal

1. **Boot da UI (`js/ui-v3.js`)**
   - No `window.onload`, o terminal imprime o logo e as informações do sistema, exibe o painel `#settings` e chama `window.game.load()`.
2. **Carregamento de Assets (`AssetManager`)**
   - Carrega texturas, modelos `.obj` (computando `boundsTree` nos prédios colidíveis) e constrói os materiais.
   - Ao concluir, chama `window.game.onLoad()`, que exibe o botão `>>Launch<<` (`#enterBtn`).
3. **Início do Jogo (`Game.onEnterClick`)**
   - Chama `Game.init()` (cria `WebGLRenderer`, `Scene`, `PointerLockControls`, `PlayerCar` ou `Player`, `EffectComposer`, iluminação e os 3 `Generator`s).
   - Chama `Game.initAudio()` (inicia `Radio` e efeitos sonoros ambientes/do carro).
   - Ativa `PointerLockControls.lock()` e oculta o `#blocker`, liberando o `#hud` no modo Drive.
4. **Loop de Animação (`Game.animate`)**
   - A cada frame via `requestAnimationFrame`:
     1. Faz fade-in inicial do canvas e volume master (`+`/`-`).
     2. Atualiza `player.update()`, `radio.update()` e limpa pulsos de tecla em `playerController.update()`.
     3. Atualiza os 3 geradores (`generatorCityBlock`, `generatorCityLights`, `generatorTraffic`).
     4. Renderiza a cena via `this.composer.render()`.

---

## 4. Geração Procedural Infinita (`Generator`)

A classe [Generator.js](../src/classes/Generator.js) mantém um grid 2D (`cell_count × cell_count`) centralizado na célula atual da câmera (`Math.floor(pos / cell_size)`):

- Quando a câmera cruza para uma nova célula:
  1. `remove_items()` chama `.remove()` nos itens que saíram do raio.
  2. `shift_grid()` desloca a matriz mantendo os itens ainda visíveis.
  3. `add_items()` instancia novos `spawn_obj(x, z)` apenas nas células dentro do raio circular `rad = Math.ceil(cell_count / 2)`.
- Existem **3 instâncias** rodando em paralelo:
  - **CityBlock** (`cell_size = 152`, `cell_count = 40`): gera quarteirões com prédios pequenos/médios, torres, megabuildings raros, lojas/tramways, anúncios neon animados, toppers giratórios, fumaça e holofotes.
  - **CityLights** (`cell_size = 608`, `cell_count = 8`): reutiliza um pool fixo de 10 `PointLight`s para iluminar áreas da cidade à noite.
  - **Traffic** (`cell_size = 152`, `cell_count = 12`): gera carros voadores em 4 direções e múltiplas altitudes (`20..80`, `+200`, `+400`).

---

## 5. Controles, Câmera e Física do Veículo

### `PlayerController`
Escuta eventos de teclado e mouse quando o Pointer Lock está ativo (`enabled = true`):
- Diferencia **estado contínuo** (segurar tecla: `key_up`, `key_down`, `key_left`, `key_right`, `key_space`, `key_ctrl`, `key_shift`, etc.) de **pulso único** por frame (`key_pressed_x`, `key_pressed_q`, `key_pressed_e`, `key_pressed_1/2/3`, `key_pressed_p`, `key_pressed_right_bracket`).
- Possui `reset()` chamado no `unlock` do Pointer Lock para evitar teclas presas ao abrir o menu (`Esc`).

### `PlayerCar` (Modo Drive)
Possui dois modos alternáveis com **`X`**, câmera 1ª/3ª pessoa com **`V`/`C`** e sistema de Turbo com **`Shift`**:
- **Autopilot (ON):** o spinner segue voando de forma autônoma pela avenida; `W` acelera, `S` reduz a velocidade, `Shift` ativa Turbo e o mouse olha/orbita livremente.
- **Manual (OFF):**
  - **Hover parado:** ao soltar `W`/`S`/`Space`/`Ctrl`, o veículo desacelera suavemente até parar no ar (`manual_drag = 0.94`).
  - **`W` / `S`:** acelera para frente / freia e dá ré na direção do carro, sempre **travado no limite `manual_max_speed`**.
  - **`A` / `D`:** gira o carro suavemente (com inclinação lateral / *banking*) e rotaciona o yaw da câmera na 1ª pessoa mantendo o **mouse livre** para olhar ao redor.
  - **`Space` / `Ctrl`:** sobe e desce verticalmente (limites entre `15m` e `800m`).
  - **`Q` / `E` e `1` / `2` / `3`:** ajustam `manual_max_speed` (`0.4` a `3.5`, ou presets `0.8` / `1.6` / `2.8`).
  - **Turbo (`Shift`):** energia `0–100%` com recarga automática, FOV dinâmico, rastros luminosos neon nos propulsores traseiros e som mais intenso.
  - **Câmera (`V` / `C`):** alterna entre cockpit (1ª pessoa) e chase camera orbitável (3ª pessoa).
  - **HUD (`#hud`):** exibe telemetria de voo (esquerda) e clima/horário/rádio (direita).

---

## 6. Colisão (`Collider`)

- Todos os prédios e lojas têm sua geometria pré-processada com `computeBoundsTree()` no `AssetManager`.
- `Collider.intersectsSphere(pos, rad)` filtra primeiro os meshes dentro de `maxDist = 600` (atualizando `meshesInRange` a cada `160` unidades) e testa interseção esfera-BVH.
- Ao colidir no modo Drive, `PlayerCar.handleBounceCollision()` reverte à posição segura anterior, calcula a normal do impacto via `Collider.raycast()` e aplica um **bouncing elástico** sem dano e sem resetar o veículo.

---

## 7. Ambientes, Clima e Pós-Processamento (`WeatherSystem`)

- Em [src/classes/Weather.js](../src/classes/Weather.js), `WeatherSystem` gerencia:
  - **Horário (`night`, `day`, `dynamic` — tecla `T`):** interpola suavemente `scene.background`, `scene.fog`, `sunLight`, `ambientLight`, `bloomPass.strength`, `cityLights` e a emissividade das janelas dos prédios.
  - **Clima (`clear`, `rain`, `storm` — tecla `G`):** gera até 1.600 partículas de chuva (`LineSegments`) centralizadas no jogador e, no modo `storm`, adiciona vento mais forte e relâmpagos periódicos via `DirectionalLight`.

---

## 8. Mapa Infinito e Waypoints (`MapSystem`)

- Em [src/classes/MapSystem.js](../src/classes/MapSystem.js), o mapa consulta o mesmo `cityBlockNoise` e `GeneratorUtils.fixNoise()` usados por `GeneratorItem_CityBlock`, com cache determinístico por célula `(gx, gz)`.
- Renderiza em **Canvas 2D**:
  - **Minimapa circular** (*heading-up* no canto superior direito) com indicador de Norte (`N`), coordenadas do setor e seta de borda para waypoints distantes.
  - **Mapa geral (`M`)** (*north-up* em tela cheia) com *pan* (arrastar), *zoom* (scroll) e clique para posicionar waypoints.
- **Beacon 3D:** cada waypoint ativa um feixe vertical neon (`CylinderGeometry` + anel `TorusGeometry` pulsante com `fog: false`) na cena Three.js e detecta chegada automática no raio de `65` unidades — servindo de base direta para o futuro modo de entregas.

---

## 9. Fluxo de Desenvolvimento e Build

1. Instale dependências (se necessário):
   ```bash
   npm install
   ```
2. Após alterar qualquer arquivo em `src/`, gere o bundle:
   ```bash
   npm run build
   ```
3. Atualize o nome do arquivo `dist/main.<hash>.js` na tag `<script>` em `index.html`.
4. Sirva a raiz do projeto (`synthcity/`) via servidor HTTP local (ex.: `python3 -m http.server 8080` ou `npx http-server`).
