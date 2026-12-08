export const LONG_RANGE_RADAR = {
  id: 'long_range_radar',
  name: 'RADAR DE LONGO ALCANCE',
  price: 250,
  dockId: 'dock_core',
  signalRange: 600,
  cargoRange: 2400
};

export const BASE_SIGNAL_RANGE = 360;
export const BASE_CARGO_RANGE = 1200;

export const CONTRACT_SCANNER = {
  id: 'contract_scanner',
  name: 'SCANNER DE CONTRATOS',
  price: 300,
  dockId: 'dock_core'
};

// Avenue intersection coordinates in the canonical city.
export const SIDE_CONTRACTS = [
  { id: 'relay', name: 'RETRANSMISSOR DE EMERGÊNCIA', pickup: [3, 5], dropoff: [5, 11], reward: 220 },
  { id: 'filters', name: 'FILTROS DE CHUVA', pickup: [-2, 8], dropoff: [-9, 4], reward: 260 },
  { id: 'parts', name: 'PEÇAS DE REPOSIÇÃO', pickup: [-8, -3], dropoff: [3, -7], reward: 300 },
  { id: 'batteries', name: 'BATERIAS DE RESERVA', pickup: [8, -4], dropoff: [4, 4], reward: 270 }
];

export const SIGNAL_BROKER = {
  dockId: 'dock_violet',
  leadPrice: 30,
  revealPrice: 65,
  leadRadius: 90
};

export const SALVAGE = {
  scrapPerCargo: 2,
  recoveriesPerRecord: 3
};

export const PAWN_SHOP = {
  dockId: 'dock_crimson',
  scrapPrice: 35,
  recordPrice: 60
};

export const PARTS_FACTORY = {
  dockId: 'parts_factory',
  upgrades: [
    { id: 'extended_turbo', name: 'CÉLULA DE TURBO', effect: '+30% AUTONOMIA', price: 450, multiplier: 1.3 },
    { id: 'fast_recharge', name: 'RECARGA RÁPIDA', effect: '+25% TAXA DE RECARGA', price: 500, multiplier: 1.25 },
    { id: 'impact_armor', name: 'BLINDAGEM', effect: '−25% DANO DE COLISÃO', price: 550, multiplier: 0.75 }
  ]
};
