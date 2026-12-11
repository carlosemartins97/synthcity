export const SPINNER_VEHICLES = [
  {
    id: 'courier', name: 'Courier', role: 'ENTREGAS URBANAS',
    description: 'Ágil em corredores apertados e fácil de estabilizar sobre uma doca.',
    price: 0, cruise: 1.2, boost: 2.52, acceleration: 0.04, steering: 0.0022,
    drag: 0.94, impact: 1, autoCruise: 0.8, autoRun: 2.2, autoAcceleration: 0.02,
    turboCapacity: 100, rechargeRate: 19.2,
    combat: { range: 135, recharge: 0.64, hitDamage: 14 }
  },
  {
    id: 'interceptor', name: 'Interceptor', role: 'ALTA VELOCIDADE',
    description: 'Arranca mais forte e ganha velocidade nas retas. Precisa de mais espaço para frear e sofre mais dano em colisões.',
    price: 3200, cruise: 1.55, boost: 3.35, acceleration: 0.06, steering: 0.00185,
    drag: 0.96, impact: 1.2, autoCruise: 0.95, autoRun: 2.6, autoAcceleration: 0.025,
    turboCapacity: 100, rechargeRate: 19.2,
    combat: { range: 145, recharge: 0.60, hitDamage: 15 }
  },
  {
    id: 'kestrel', name: 'Kestrel', role: 'INTERCEPTAÇÃO LEVE',
    description: 'As asas em delta e o casco estreito dão mais precisão nas curvas. Ganha velocidade e autonomia sobre o Interceptor.',
    price: 4600, cruise: 1.7, boost: 3.62, acceleration: 0.068, steering: 0.002,
    drag: 0.954, impact: 1.1, autoCruise: 1, autoRun: 2.68, autoAcceleration: 0.027,
    turboCapacity: 105, rechargeRate: 20.1,
    combat: { range: 150, recharge: 0.55, hitDamage: 14 }
  },
  {
    id: 'aegis', name: 'Aegis', role: 'VOO BLINDADO',
    description: 'Casco largo com placas sobrepostas. Absorve melhor os impactos e mantém velocidade nas rotas longas.',
    price: 6400, cruise: 1.85, boost: 3.92, acceleration: 0.074, steering: 0.00216,
    drag: 0.947, impact: 0.94, autoCruise: 1.05, autoRun: 2.75, autoAcceleration: 0.029,
    turboCapacity: 112, rechargeRate: 22,
    combat: { range: 145, recharge: 0.60, hitDamage: 11 }
  },
  {
    id: 'specter', name: 'Specter', role: 'RESPOSTA RÁPIDA',
    description: 'Naceles separadas nas pontas das asas dão resposta imediata. Retoma a velocidade depressa ao sair de uma curva.',
    price: 8500, cruise: 2.05, boost: 4.25, acceleration: 0.082, steering: 0.0024,
    drag: 0.941, impact: 0.87, autoCruise: 1.12, autoRun: 2.78, autoAcceleration: 0.032,
    turboCapacity: 120, rechargeRate: 24.5,
    combat: { range: 150, recharge: 0.52, hitDamage: 13 }
  },
  {
    id: 'zenith', name: 'Zenith', role: 'PROTÓTIPO DE PONTA',
    description: 'Proa bifurcada e propulsores embutidos em um casco comprido. É o mais rápido da garagem e sustenta o turbo por mais tempo.',
    price: 11000, cruise: 2.25, boost: 4.58, acceleration: 0.092, steering: 0.00265,
    drag: 0.931, impact: 0.8, autoCruise: 1.2, autoRun: 2.8, autoAcceleration: 0.035,
    turboCapacity: 128, rechargeRate: 28,
    combat: { range: 155, recharge: 0.52, hitDamage: 12 }
  }
];

export const TURBO_DRAIN_PER_SECOND = 33;

export function getSpinner(id) {
  return SPINNER_VEHICLES.find(vehicle => vehicle.id === id) || SPINNER_VEHICLES[0];
}

export function getSpinnerTurbo(vehicle, progress, capacityPart, rechargePart) {
  const installed = part => progress.hasEquipment(progress.partKey(part.id, vehicle.id));
  return {
    capacity: vehicle.turboCapacity * (installed(capacityPart) ? capacityPart.multiplier : 1),
    recharge: vehicle.rechargeRate * (installed(rechargePart) ? rechargePart.multiplier : 1)
  };
}
