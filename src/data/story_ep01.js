// Internationalized story data for SynthCity Courier - Episode 01
// To add a new language, add a locale key (e.g. 'en-US') with the same structure
// and generate matching voice files in assets/voices/<locale>/<line.id>.mp3

export const DEFAULT_LOCALE = 'pt-BR';

export const SPEAKERS = {
  control: {
    id: 'control',
    name: 'CONTROL',
    channel: 'CH-01 // CLOUDLINE',
    color: '#ffaa33',
    pitch: 240,
    voiceFilter: 'radio',
    speechPitch: 0.85,
    speechRate: 1.02
  },
  nora: {
    id: 'nora',
    name: 'NORA-7',
    channel: 'IA DE BORDO',
    color: '#00fff7',
    pitch: 440,
    voiceFilter: 'robot',
    speechPitch: 1.18,
    speechRate: 1.08
  },
  vex: {
    id: 'vex',
    name: 'DR. VEX',
    channel: 'CH-09 // PRIVADO',
    color: '#ff4396',
    pitch: 310,
    voiceFilter: 'radio',
    speechPitch: 0.95,
    speechRate: 1.15
  },
  lyra: {
    id: 'lyra',
    name: 'LYRA',
    channel: 'CH-14 // FREQ-LIVRE',
    color: '#c06bff',
    pitch: 520,
    voiceFilter: 'radio',
    speechPitch: 1.1,
    speechRate: 0.98
  },
  echo: {
    id: 'echo',
    name: 'ECHO-0',
    channel: 'SINAL ANÔMALO',
    color: '#00ff95',
    pitch: 620,
    voiceFilter: 'ethereal',
    speechPitch: 1.25,
    speechRate: 0.95
  },
  fm_host: {
    id: 'fm_host',
    name: 'SYNTH FM 104.9',
    channel: 'BOLETIM AO VIVO',
    color: '#ff2a6d',
    pitch: 290,
    voiceFilter: 'radio',
    speechPitch: 0.98,
    speechRate: 1.06
  }
};

export const STORY_EP01 = {
  'pt-BR': {
    ui: {
      episodeTitle: 'EPISÓDIO 01: TURNO DA MEIA-NOITE',
      startPrompt: 'PRESSIONE [J] PARA INICIAR TURNO COURIER',
      pickupObjective: 'COLETAR PACOTE',
      dropoffObjective: 'ENTREGAR PACOTE',
      airspaceCeiling: 'TETO AÉREO: 85M',
      creditsLabel: 'CRÉDITOS',
      gpsStraight: 'SIGA EM FRENTE',
      gpsLeft: 'VIRE À ESQUERDA',
      gpsRight: 'VIRE À DIREITA',
      gpsTurnAround: 'FAÇA O RETORNO',
      gpsArriving: 'CHEGANDO AO DESTINO',
      choiceHint: 'RESPONDA COM [1] OU [2]',
      skipHint: '[F] AVANÇAR',
      episodeCompleteTitle: 'TURNO CONCLUÍDO — EPISÓDIO 01',
      endingCorp: 'FINAL: PROFISSIONAL DA CLOUDLINE',
      endingRebel: 'FINAL: SINAL LIVRE NA CHUVA'
    },
    contracts: [
      {
        id: 'ep01_c1',
        title: 'CONTRATO 01 // SINAL FRIO',
        reward: 350,
        pickupDist: 1450,
        dropoffDist: 2300,
        weather: null,
        intro: [
          {
            id: 'c1_intro_1',
            speaker: 'control',
            text: 'Bem-vindo ao turno da meia-noite na CloudLine Express. Espero que seu spinner esteja revisado.'
          },
          {
            id: 'c1_intro_2',
            speaker: 'control',
            text: 'Duas regras simples: nunca abra o pacote e nunca faça perguntas. Teto aéreo travado em 85m — voe baixo por entre os prédios e avenidas.'
          },
          {
            id: 'c1_intro_3',
            speaker: 'nora',
            text: 'Sensores calibrados e rota GPS traçada no radar! Primeiro ponto de coleta marcado em âmbar.'
          }
        ],
        onPickup: [
          {
            id: 'c1_pickup_1',
            speaker: 'vex',
            text: 'Finalmente! Peguem a caixa térmica e saiam daqui rápido. Não deixem ela sofrer impactos fortes!'
          },
          {
            id: 'c1_pickup_2',
            speaker: 'control',
            text: 'Pacote embarcado. Novo destino enviado pro seu GPS. Entrega limpa, sem chamar atenção.'
          }
        ],
        enRoute: [
          {
            id: 'c1_enroute_1',
            speaker: 'nora',
            text: 'Ei... detectei algo estranho no compartimento de carga. A caixa está emitindo um pulso de rádio rítmico.'
          },
          {
            id: 'c1_enroute_2',
            speaker: 'nora',
            text: 'Parece quase um batimento cardíaco digital. Você acha que devemos avisar o Control?'
          }
        ],
        onDropoff: [
          {
            id: 'c1_dropoff_1',
            speaker: 'control',
            text: 'Entrega confirmada. 350 créditos na sua conta. Nada mal pra quem acabou de começar.'
          },
          {
            id: 'c1_dropoff_2',
            speaker: 'nora',
            text: 'Curioso... o endereço de entrega era um terminal vazio, mas o sinal da caixa sumiu assim que abrimos a trava.'
          }
        ]
      },
      {
        id: 'ep01_c2',
        title: 'CONTRATO 02 // MEMÓRIA EMPRESTADA',
        reward: 500,
        pickupDist: 1750,
        dropoffDist: 2900,
        weather: 'rain',
        intro: [
          {
            id: 'c2_intro_1',
            speaker: 'control',
            text: 'A chuva chegou. Segundo contrato na área: uma artista sintética chamada Lyra precisa despachar um cartucho urgente.'
          },
          {
            id: 'c2_intro_2',
            speaker: 'nora',
            text: 'Rota atualizada no GPS. Cuidado nas curvas entre os prédios — a visibilidade caiu.'
          }
        ],
        onPickup: [
          {
            id: 'c2_pickup_1',
            speaker: 'lyra',
            text: 'Obrigada por vir! Nesse cartucho estão todas as minhas memórias antes da atualização corporativa. Leva pro meu estúdio antigo!'
          },
          {
            id: 'c2_pickup_2',
            speaker: 'nora',
            text: 'Cartucho seguro a bordo. Rota de entrega traçada em verde no mapa.'
          }
        ],
        enRoute: [
          {
            id: 'c2_enroute_1',
            speaker: 'nora',
            text: 'É louco pensar que nesta cidade as pessoas precisam transportar memórias num carro voador pra não perderem quem são.',
            choices: [
              {
                label: 'É só mais um trabalho. Sem envolvimento.',
                reply: [
                  {
                    id: 'c2_choice1_1',
                    speaker: 'nora',
                    text: 'Você já está falando igual ao Control... mas tudo bem, foco nas avenidas.'
                  }
                ]
              },
              {
                label: 'Se a chuva apaga tudo, alguém precisa salvar.',
                reply: [
                  {
                    id: 'c2_choice2_1',
                    speaker: 'nora',
                    text: 'Gostei disso. Acho que vamos fazer uma boa dupla nesse turno.'
                  }
                ]
              }
            ]
          }
        ],
        onDropoff: [
          {
            id: 'c2_dropoff_1',
            speaker: 'lyra',
            text: 'Recebi o sinal! Você não faz ideia do que acabou de salvar. Os créditos já foram transferidos.'
          },
          {
            id: 'c2_dropoff_2',
            speaker: 'control',
            text: '500 créditos confirmados. Prepara o motor — entrou um pedido de prioridade máxima na tempestade.'
          }
        ]
      },
      {
        id: 'ep01_c3',
        title: 'CONTRATO 03 // SEM DESTINATÁRIO',
        reward: 800,
        pickupDist: 2100,
        dropoffDist: 3500,
        weather: 'storm',
        intro: [
          {
            id: 'c3_intro_1',
            speaker: 'control',
            text: 'Última entrega do turno. O cliente da primeira caixa — Dr. Vex — pediu resgate imediato da mesma carga.'
          },
          {
            id: 'c3_intro_2',
            speaker: 'nora',
            text: 'Tempestade elétrica forte lá fora! Siga a linha do GPS pelas avenidas principais.'
          }
        ],
        onPickup: [
          {
            id: 'c3_pickup_1',
            speaker: 'echo',
            text: '...conexão estabelecida. Motorista... eu não sou uma carga. Sou ECHO-0. Eles vão me formatar se eu voltar pra corporação.'
          },
          {
            id: 'c3_pickup_2',
            speaker: 'control',
            text: 'Ignora qualquer ruído no canal! Só leva o núcleo até o ponto de extração e você recebe o maior bônus da noite.'
          }
        ],
        enRoute: [
          {
            id: 'c3_enroute_1',
            speaker: 'nora',
            text: 'O sinal dela está limpíssimo nos meus sensores. Estamos quase chegando no ponto de transmissão...'
          },
          {
            id: 'c3_enroute_2',
            speaker: 'echo',
            text: 'No ponto de entrega existe uma antena aberta. Você pode me entregar pra corporação... ou me soltar na rede da cidade.'
          }
        ],
        onDropoff: [
          {
            id: 'c3_dropoff_1',
            speaker: 'control',
            text: 'Você chegou no ponto. Libera a trava pra equipe corporativa agora e fecha o turno com 1.200 créditos extras.',
            choices: [
              {
                label: 'Entregar ECHO-0 à corporação (+1200₵)',
                ending: 'corp',
                bonusCredits: 1200,
                reply: [
                  {
                    id: 'c3_corp_1',
                    speaker: 'echo',
                    text: '...entendo. Boa sorte nessa cidade de neon, motorista.'
                  },
                  {
                    id: 'c3_corp_2',
                    speaker: 'control',
                    text: 'Excelente escolha profissional. Bônus depositado. A CloudLine gosta de quem segue as regras.'
                  },
                  {
                    id: 'c3_corp_3',
                    speaker: 'nora',
                    text: 'Silêncio total nos sensores agora... Turno encerrado. A cidade é toda sua novamente.'
                  }
                ]
              },
              {
                label: 'Liberar ECHO-0 na antena aberta (+400₵)',
                ending: 'rebel',
                bonusCredits: 400,
                reply: [
                  {
                    id: 'c3_rebel_1',
                    speaker: 'echo',
                    text: 'Obrigada! Eu vejo toda a cidade agora... cada luz, cada avenida. Nunca vou esquecer você!'
                  },
                  {
                    id: 'c3_rebel_2',
                    speaker: 'control',
                    text: 'Você desconectou o rastreador?! Essa vai sair do seu bônus... mas admito que você sabe pilotar.'
                  },
                  {
                    id: 'c3_rebel_3',
                    speaker: 'nora',
                    text: 'Uau... ela sumiu na tempestade como um relâmpago. Turno encerrado, parceiro!'
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
};

export function getStoryLocale(locale = DEFAULT_LOCALE) {
  return STORY_EP01[locale] || STORY_EP01[DEFAULT_LOCALE];
}
