// Reactive City Data: Sky-Docks, Hidden Black Boxes (Lore Signals),
// Contextual NORA-7 Reactions, and Synth FM 104.9 Live City Bulletins (pt-BR)
// All voice lines follow the exact { id, speaker, text } schema for scripts/generate_voices.py

import { SPINNER_DEALER_ID } from './spinner_cosmetics.js';
import { PARTS_FACTORY } from './commerce.js';

export const SKY_DOCKS = [
  {
    id: 'dock_core',
    name: 'SKY-DOCK CENTRAL',
    subtitle: 'OFICINA & RAMEN EXPRESS',
    district: 'neon_core',
    gx: 1,
    gz: 2,
    x: 1 * 152 + 64,
    y: 52.5,
    z: 2 * 152 + 64,
    colorHex: 0x00fff7,
    cssColor: '#00fff7',
    foodName: 'RAMEN SINTÉTICO PICANTE',
    foodPrice: 25,
    repairPrice: 40,
    foodLine: {
      id: 'nora_dock_core_food',
      speaker: 'nora',
      text: 'Ramen sintético embarcado! Cheiro de shoyu ionizado no cockpit. Turbina em overclock pelos próximos três minutos.'
    }
  },
  {
    id: 'dock_emerald',
    name: 'EMERALD SKY-CAFE',
    subtitle: 'ESPRESSO QUÂNTICO & DOCA',
    district: 'emerald_spire',
    gx: 1,
    gz: 10,
    x: 1 * 152 + 64,
    y: 52.5,
    z: 10 * 152 + 64,
    colorHex: 0x00ff95,
    cssColor: '#00ff95',
    foodName: 'ESPRESSO QUÂNTICO DUPLO',
    foodPrice: 25,
    repairPrice: 40,
    foodLine: {
      id: 'nora_dock_emerald_food',
      speaker: 'nora',
      text: 'Espresso quântico entregue pela escotilha! Seus reflexos e a recarga do turbo acabam de ganhar um belo empurrão.'
    }
  },
  {
    id: 'dock_crimson',
    name: 'CRIMSON NOODLE BAR',
    subtitle: 'DRIVE-THRU NEON 24H',
    district: 'crimson_sector',
    gx: -10,
    gz: 1,
    x: -10 * 152 + 64,
    y: 52.5,
    z: 1 * 152 + 64,
    colorHex: 0xff2a6d,
    cssColor: '#ff4375',
    foodName: 'YAKISOBA DE NEON',
    foodPrice: 25,
    repairPrice: 40,
    foodLine: {
      id: 'nora_dock_crimson_food',
      speaker: 'nora',
      text: 'O lendário yakisoba do Crimson Sector! Duvido que seja cem por cento orgânico, mas o turbo vai agradecer o gás extra.'
    }
  },
  {
    id: 'dock_violet',
    name: 'VIOLET GARAGE',
    subtitle: 'DOCA INDUSTRIAL & CHÁ',
    district: 'violet_industrial',
    gx: 10,
    gz: -1,
    x: 10 * 152 + 64,
    y: 52.5,
    z: -1 * 152 + 64,
    colorHex: 0xb94dff,
    cssColor: '#c56bff',
    foodName: 'CHÁ VERDE CIBERNÉTICO',
    foodPrice: 25,
    repairPrice: 40,
    foodLine: {
      id: 'nora_dock_violet_food',
      speaker: 'nora',
      text: 'Chá quente na garagem industrial! Nada mal pra enfrentar a neblina pesada daqui. Overclock de turbo ativado.'
    }
  },
  {
    id: PARTS_FACTORY.dockId,
    name: 'FÁBRICA DE PEÇAS',
    subtitle: 'MONTAGEM & BLINDAGEM',
    district: 'violet_industrial',
    gx: 12,
    gz: -3,
    x: 12 * 152 + 64,
    y: 52.5,
    z: -3 * 152 + 64,
    colorHex: 0xffae46,
    cssColor: '#ffae46',
    foodName: 'TÔNICO INDUSTRIAL',
    foodPrice: 25,
    repairPrice: 40,
    industrial: true
  },
  {
    id: SPINNER_DEALER_ID,
    name: 'CONCESSIONÁRIA DE SPINNERS',
    subtitle: 'GALERIA DE CUSTOMIZAÇÃO',
    district: 'neon_core',
    gx: -5,
    gz: -4,
    x: -5 * 152 + 64,
    y: 52.5,
    z: -4 * 152 + 64,
    colorHex: 0xf478ff,
    cssColor: '#f478ff',
    foodName: 'TÔNICO DA GALERIA',
    foodPrice: 25,
    repairPrice: 40,
    showroom: true
  }
];

export function getSkyDockAtBlock(gx, gz) {
  for (let i = 0; i < SKY_DOCKS.length; i++) {
    if (SKY_DOCKS[i].gx === gx && SKY_DOCKS[i].gz === gz) {
      return SKY_DOCKS[i];
    }
  }
  return null;
}

export function isNearSkyDockBlock(gx, gz, radiusBlocks = 1) {
  for (let i = 0; i < SKY_DOCKS.length; i++) {
    if (Math.abs(SKY_DOCKS[i].gx - gx) <= radiusBlocks && Math.abs(SKY_DOCKS[i].gz - gz) <= radiusBlocks) {
      return true;
    }
  }
  return false;
}

// 8 Hidden Black Boxes (2 per district) placed on clear avenue coordinates (ix * 152 - 12, iz * 152 - 12)
// Altitudes strictly under 85m courier ceiling so they can always be collected during missions
export const HIDDEN_SIGNALS = [
  {
    id: 'bb_01',
    code: 'CAIXA-PRETA #01',
    title: 'MEMÓRIA DO ARQUITETO',
    district: 'neon_core',
    x: 4 * 152 - 12,
    y: 66,
    z: 4 * 152 - 12,
    searchOffsetX: 95,
    searchOffsetZ: -80,
    reward: 150,
    line: {
      id: 'nora_bb_01',
      speaker: 'nora',
      text: 'Caixa-preta decodificada! É um registro antigo dos arquitetos do Neon Core: eles projetaram as avenidas expressas para que ninguém nunca precisasse tocar o chão.'
    }
  },
  {
    id: 'bb_02',
    code: 'CAIXA-PRETA #02',
    title: 'TRANSMISSÃO DO PRIMEIRO COURIER',
    district: 'neon_core',
    x: -4 * 152 - 12,
    y: 58,
    z: -3 * 152 - 12,
    searchOffsetX: -110,
    searchOffsetZ: 70,
    reward: 150,
    line: {
      id: 'nora_bb_02',
      speaker: 'nora',
      text: 'Sinal recuperado! Pertencia ao primeiro piloto da CloudLine Express. Ele dizia que a cidade só revela seus segredos pra quem voa abaixo das nuvens.'
    }
  },
  {
    id: 'bb_03',
    code: 'CAIXA-PRETA #03',
    title: 'PROTOCOLO ESMERALDA',
    district: 'emerald_spire',
    x: 5 * 152 - 12,
    y: 74,
    z: 12 * 152 - 12,
    searchOffsetX: 85,
    searchOffsetZ: 105,
    reward: 150,
    line: {
      id: 'nora_bb_03',
      speaker: 'nora',
      text: 'Arquivo do Emerald Spire aberto! Parece um memorando secreto das torres corporativas sobre filtros atmosféricos que drenam a chuva ácida pros bairros vizinhos.'
    }
  },
  {
    id: 'bb_04',
    code: 'CAIXA-PRETA #04',
    title: 'CANÇÃO DOS DRONES',
    district: 'emerald_spire',
    x: -6 * 152 - 12,
    y: 64,
    z: 15 * 152 - 12,
    searchOffsetX: -90,
    searchOffsetZ: -110,
    reward: 150,
    line: {
      id: 'nora_bb_04',
      speaker: 'nora',
      text: 'Curioso... essa caixa-preta contém frequências musicais trocadas entre drones de manutenção durante a madrugada. Até as máquinas gostam de synthwave por aqui.'
    }
  },
  {
    id: 'bb_05',
    code: 'CAIXA-PRETA #05',
    title: 'ROTA CLANDESTINA',
    district: 'crimson_sector',
    x: -13 * 152 - 12,
    y: 62,
    z: 4 * 152 - 12,
    searchOffsetX: 115,
    searchOffsetZ: -75,
    reward: 150,
    line: {
      id: 'nora_bb_05',
      speaker: 'nora',
      text: 'Dados do Crimson Sector recuperados! Um mapa antigo de rotas sem radar usadas por corredores noturnos antes das câmeras da polícia chegarem.'
    }
  },
  {
    id: 'bb_06',
    code: 'CAIXA-PRETA #06',
    title: 'DIÁRIO DE UM MECÂNICO',
    district: 'crimson_sector',
    x: -15 * 152 - 12,
    y: 72,
    z: -11 * 152 - 12,
    searchOffsetX: -85,
    searchOffsetZ: 95,
    reward: 150,
    line: {
      id: 'nora_bb_06',
      speaker: 'nora',
      text: 'Mais uma caixa-preta salva! Um mecânico do Crimson escondia peças raras nos telhados pra montar o spinner mais rápido da metrópole.'
    }
  },
  {
    id: 'bb_07',
    code: 'CAIXA-PRETA #07',
    title: 'ECO DAS FÁBRICAS',
    district: 'violet_industrial',
    x: 12 * 152 - 12,
    y: 60,
    z: -5 * 152 - 12,
    searchOffsetX: -100,
    searchOffsetZ: -90,
    reward: 150,
    line: {
      id: 'nora_bb_07',
      speaker: 'nora',
      text: 'Registro industrial decodificado! As usinas do Violet Industrial nunca desligam há quarenta anos. Toda essa luz neon que ilumina o céu nasce aqui.'
    }
  },
  {
    id: 'bb_08',
    code: 'CAIXA-PRETA #08',
    title: 'FREQUÊNCIA ZERO',
    district: 'violet_industrial',
    x: 6 * 152 - 12,
    y: 76,
    z: -14 * 152 - 12,
    searchOffsetX: 105,
    searchOffsetZ: 85,
    reward: 150,
    line: {
      id: 'nora_bb_08',
      speaker: 'nora',
      text: 'Última frequência anômala registrada! Alguém deixou uma assinatura criptografada dizendo: nos vemos além do perímetro de seis quilômetros. Arrepiante.'
    }
  }
];

// Contextual NORA-7 reactions to districts, weather, blimps, and hull damage
export const NORA_CONTEXT_LINES = {
  district_neon_core: {
    id: 'nora_ctx_core',
    speaker: 'nora',
    text: 'De volta ao Neon Core. O coração elétrico de SynthCity nunca dorme.'
  },
  district_emerald_spire: {
    id: 'nora_ctx_emerald',
    speaker: 'nora',
    text: 'Entrando no Emerald Spire. Torres corporativas, ar filtrado e contratos que pagam bem, se você seguir as regras.'
  },
  district_crimson_sector: {
    id: 'nora_ctx_crimson',
    speaker: 'nora',
    text: 'Bem-vindo ao Crimson Sector. Luzes vermelhas, ramen de madrugada e sirenes em cada esquina. Fique de olho no retrovisor.'
  },
  district_violet_industrial: {
    id: 'nora_ctx_violet',
    speaker: 'nora',
    text: 'Chegando ao Violet Industrial. Neblina densa, usinas pulsando e menos patrulha policial no radar.'
  },
  heavy_storm: {
    id: 'nora_ctx_storm',
    speaker: 'nora',
    text: 'Tempestade elétrica se intensificando! Recomendo manter o farol ligado e cuidado com as rajadas nos cânions.'
  },
  blimp_nearby: {
    id: 'nora_ctx_blimp',
    speaker: 'nora',
    text: 'Olha o tamanho daquele dirigível publicitário logo acima. O holofote dele ilumina o quarteirão inteiro.'
  },
  hull_critical: {
    id: 'nora_ctx_hull_crit',
    speaker: 'nora',
    text: 'Alerta! Integridade do casco crítica! O sistema travou o turbo por segurança. Passe em um Sky-Dock para reparos!'
  },
  hull_repaired: {
    id: 'nora_ctx_hull_ok',
    speaker: 'nora',
    text: 'Casco cem por cento restaurado e turbo recarregado! Estamos prontos pra voltar pras avenidas expressas.'
  }
};

// Synth FM 104.9 Live City News Bulletins
export const RADIO_BULLETINS = {
  storm: {
    id: 'fm_news_storm',
    speaker: 'fm_host',
    text: 'Boletim Synth FM cento e quatro ponto nove: frente elétrica sobre a metrópole! Pilotos noturnos, acendam os faróis e evitem voar acima do teto aéreo.'
  },
  boulevards: {
    id: 'fm_news_boulevard',
    speaker: 'fm_host',
    text: 'Flash de trânsito na Synth FM: fluxo intenso nos dois sentidos das Grand Express Boulevards. Respeitem a divisória holográfica central!'
  },
  night_vibe: {
    id: 'fm_news_night',
    speaker: 'fm_host',
    text: 'Você está na Synth FM, a trilha oficial de quem cruza SynthCity na madrugada. Dica da noite: o Crimson Noodle Bar está servindo yakisoba fresco no drive-thru aéreo.'
  },
  police_alert: {
    id: 'fm_news_police',
    speaker: 'fm_host',
    text: 'Atenção corredores: unidades aéreas da polícia seguem em patrulha reforçada perto do anel viário. Mantenham os transponders limpos.'
  },
  courier_fame: {
    id: 'fm_news_courier',
    speaker: 'fm_host',
    text: 'Rumores na frequência livre dizem que um novo courier da CloudLine está batendo recordes de entrega na cidade. Se estiver ouvindo a gente, bom voo!'
  }
};
