# SynthCity — Documentação de Gameplay

Guia completo de controles, mecânicas de voo, câmera, turbo, colisões, clima/horário, rádio e HUD do **SynthCity**.

---

## 1. Controles (Modo Drive)

| Tecla / Ação | Função |
| --- | --- |
| `X` | Alterna entre **Autopilot** e **Manual** |
| `V` ou `C` | Alterna câmera entre **1ª Pessoa** (cabine) e **3ª Pessoa** (chase) |
| `W` / `S` | Acelera para frente (travado em `MAX`) / Freia e dá ré |
| `A` / `D` | Esterça para esquerda / direita (com *banking*) |
| `Space` / `Ctrl` | Sobe / desce altitude (`15m` a `800m`) |
| `Q` / `E` | Diminui / aumenta o limite de velocidade máxima (`40` a `350`) |
| `1` / `2` / `3` | Presets rápidos de velocidade máxima (`80` / `160` / `280`) |
| `Shift` (segurar) | **Turbo (Nitro)** com recarga, FOV dinâmico, rastro neon e som intenso |
| `Mouse` | 1ª Pessoa: olhar livre pela cabine · 3ª Pessoa: orbitar ao redor do spinner |
| `Scroll` | Zoom (ajuste de FOV base) |
| `T` | Alterna horário ao vivo: **Night → Day → Dynamic** |
| `G` | Alterna clima ao vivo: **Clear → Rain → Storm** |
| `M` | Abre / fecha o **Mapa Geral Tático** (zoom, pan e waypoints) |
| `[` / `]` | Música anterior / próxima faixa no rádio |
| `P` | Pausar / retomar música |
| `+` / `-` | Aumentar / diminuir volume master |
| `Esc` | Abrir terminal / pausar captura do mouse |

---

## 2. Mecânicas de Voo

### Autopilot vs. Manual (`X`)
- **Autopilot (ON):** o veículo voa automaticamente pela cidade. O jogador pode olhar ao redor livremente, acelerar/frear ou acionar o Turbo.
- **Manual (OFF):** controle total em 3D. Ao soltar `W`, `S`, `Space` e `Ctrl`, o carro aplica desaceleração suave (*hover drag*) e **permanece parado pairando no ar**.
- Ao segurar `W`, a velocidade horizontal é **travada** no limite configurado em `MAX` (ajustável com `Q`/`E` ou `1`/`2`/`3`).

### Turbo / Nitro (`Shift`)
- Possui barra de energia de **0% a 100%** exibida no HUD.
- Segurar `Shift` consome energia continuamente para entregar aceleração e velocidade máxima ampliadas (`2.1x`, até o teto de `460`), acompanhadas de:
  - **FOV dinâmico** (ampliação suave de campo de visão durante o boost).
  - **Rastro de luz neon** nos propulsores traseiros do spinner + glow periférico na tela.
  - **Áudio intensificado** (aumento de volume e *pitch* do vento/estresse estrutural).
- Ao soltar `Shift`, a barra recarrega automaticamente. Se esvaziar totalmente (`0%`), entra em breve *cooldown* (barra vermelha) até atingir `20%`.

### Câmera 1ª Pessoa e 3ª Pessoa (`V` / `C`)
- **1ª Pessoa:** visão interna do cockpit com *free-look* via mouse e acompanhamento de curva.
- **3ª Pessoa:** câmera *chase* suave posicionada atrás do spinner (mostrando o modelo 3D externo e os rastros neon dos propulsores), com órbita livre pelo mouse.

### Colisão com Bouncing (Sem Dano / Sem Reset)
- Ao encostar em prédios ou estruturas da cidade, o carro **não reseta** e não interrompe o voo.
- O sistema usa o `Collider` (BVH) para reverter à posição segura anterior, calcular a normal da superfície via *raycast* e aplicar um **ricochete elástico suave (bounce)** com leve tremor de impacto e som de batida (com *cooldown* para evitar repetição contínua).

---

## 3. Clima e Ciclo Dia/Noite

Configurável tanto no terminal inicial (`#settings`) quanto **em tempo real** durante o voo:

- **Horário (`T`):**
  - **Night:** estética cyberpunk clássica com névoa azul-escura, bloom forte (`7.0`), luzes urbanas e janelas acesas.
  - **Day:** céu diurno e névoa alaranjada inspirada em *Blade Runner 2049*, sol intenso e bloom suave (`0.35`).
  - **Dynamic:** transição contínua e suave entre dia e noite (interpolando névoa, iluminação, bloom, luzes da cidade e janelas emissivas).
- **Clima (`G`):**
  - **Clear:** céu limpo com névoa padrão.
  - **Rain:** partículas de chuva infinitas ao redor do jogador com redução moderada de visibilidade.
  - **Storm:** chuva intensa inclinada pelo vento + **relâmpagos periódicos** (flashes duplos que iluminam a cidade e a névoa).

---

## 4. HUD Diegético, Rádio e Mapas

- **Painel Inferior Esquerdo (Telemetria de Voo):**
  - `MODE` (`AUTOPILOT` / `MANUAL`), `CAM` (`1ST PERSON` / `3RD PERSON`), `SPD / MAX`, `ALT` e barra de `TURBO`.
- **Painel Inferior Direito (Ambiente e Rádio):**
  - `TIME` (`NIGHT` / `DAY` / `DYNAMIC`), `WEATHER` (`CLEAR` / `RAIN` / `STORM`), estado do rádio (`PLAYING` / `PAUSED`) e o **título + artista** da faixa synthwave em reprodução.
- **Minimapa Circular (Canto Superior Direito):**
  - Radar *heading-up* (rotaciona acompanhando a frente do carro) com indicador de Norte (`N`), coordenadas do setor (`SEC [X, Z]`), classificação visual dos quarteirões (Megabuildings, Torres, Blocos, Praças) e distância/seta na borda apontando para o Waypoint ativo.
- **Mapa Geral Tático (`M`) & Beacon 3D:**
  - Mapa interativo em tela cheia sobre a cidade infinita: arraste para navegar (*pan*), use o *scroll* para dar zoom e clique em qualquer ponto para criar um **Waypoint**.
  - O Waypoint gera automaticamente um **feixe de luz vertical neon (beacon 3D)** visível de longe na cidade, linha tracejada no mapa geral e seta direcional no minimapa. Ao chegar no destino, o waypoint é concluído com notificação e chime sonoro.
