import { CONTRACT_SCANNER, SIDE_CONTRACTS } from '../data/commerce.js';

export class SideContracts {
  constructor({ progress, mapSystem, player, courier }) {
    this.progress = progress;
    this.mapSystem = mapSystem;
    this.player = player;
    this.courier = courier;
    this.mapSystem.onSideWaypointReached = () => this.reachObjective();
  }

  get active() {
    return this.progress.data.sideContract;
  }

  get offer() {
    return SIDE_CONTRACTS[this.progress.data.sideContractsCompleted % SIDE_CONTRACTS.length];
  }

  accept() {
    if (!this.progress.hasEquipment(CONTRACT_SCANNER.id) || this.active) return false;

    const offer = this.offer;
    this.progress.commit({ sideContract: { id: offer.id, stage: 'pickup' } });
    this.restoreRoute();
    return true;
  }

  restoreRoute() {
    if (!this.active) return;
    const contract = SIDE_CONTRACTS.find(item => item.id === this.active.id);
    if (!contract) return;
    const pickup = this.active.stage === 'pickup';
    const { x, z } = this.mapSystem.intersectionToWorld(...(pickup ? contract.pickup : contract.dropoff));
    const action = pickup ? 'COLETAR' : 'ENTREGAR';
    this.mapSystem.setSideWaypoint(x, z, `EXTRA · ${action} · ${contract.name}`);
  }

  reachObjective() {
    if (!this.active) return;
    const contract = SIDE_CONTRACTS.find(item => item.id === this.active.id);
    if (!contract) return;
    this.player.disengageAutopilotAndHover();

    if (this.active.stage === 'pickup') {
      this.progress.commit({ sideContract: { id: contract.id, stage: 'dropoff' } });
      this.restoreRoute();
      this.mapSystem.showToast('>> CARGA EXTRA A BORDO · SIGA PARA A ENTREGA <<');
      return;
    }

    this.progress.commit({
      sideContract: null,
      sideContractsCompleted: this.progress.data.sideContractsCompleted + 1
    }, contract.reward);
    this.mapSystem.clearSideWaypoint();
    this.courier.updateCreditsHud();
    this.mapSystem.showToast(`>> CONTRATO EXTRA CONCLUÍDO (+${contract.reward}₵) <<`);
  }
}
