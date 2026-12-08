import { getSpinner } from '../data/spinner_vehicles.js';
import { HIDDEN_SIGNALS } from '../data/reactive_city.js';

const SAVE_KEY = 'synthcity_progress_v1';
const LEGACY_SIGNALS_KEY = 'synthcity_blackboxes_v1';

export class ProgressSave {
  constructor(onSaveError) {
    this.onSaveError = onSaveError;
    this.saveErrorReported = false;
    this.data = {
      version: 1,
      credits: 0,
      earned: 0,
      spent: 0,
      turnSignals: 0,
      collectedIds: [],
      equipment: [],
      equippedCosmetics: {},
      activeSpinner: 'courier',
      spinnerBuilds: {},
      decodedMemories: [],
      commerceUnlocked: false,
      checkpoint: null,
      sideContract: null,
      sideContractsCompleted: 0,
      signalIntel: {},
      salvagedCargo: 0,
      scrap: 0,
      recordCopies: 0,
      episode: null
    };

    try {
      const saved = JSON.parse(window.localStorage.getItem(SAVE_KEY));
      if (saved?.version === 1) {
        this.data = { ...this.data, ...saved };
        return;
      }
      const legacyIds = JSON.parse(window.localStorage.getItem(LEGACY_SIGNALS_KEY));
      if (Array.isArray(legacyIds)) {
        this.data.collectedIds = HIDDEN_SIGNALS
          .filter(signal => legacyIds.includes(signal.id))
          .map(signal => signal.id);
      }
    } catch {
      // The player can start a session when browser storage is unavailable.
    }
  }

  commit(changes, creditDelta = 0) {
    const credits = this.data.credits + creditDelta;
    if (credits < 0) return false;
    this.data = {
      ...this.data,
      ...changes,
      credits,
      earned: (changes.earned ?? this.data.earned) + Math.max(0, creditDelta),
      spent: (changes.spent ?? this.data.spent) + Math.max(0, -creditDelta)
    };

    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      this.saveErrorReported = false;
    } catch {
      if (!this.saveErrorReported) {
        this.saveErrorReported = true;
        this.onSaveError?.();
      }
    }
    return true;
  }

  collectSignal(id, reward) {
    if (this.data.collectedIds.includes(id)) return false;
    return this.commit({
      collectedIds: [...this.data.collectedIds, id],
      turnSignals: this.data.turnSignals + 1
    }, reward);
  }

  buy(item) {
    if (!this.data.commerceUnlocked || this.hasEquipment(item.id)) return false;
    return this.commit({ equipment: [...this.data.equipment, item.id] }, -item.price);
  }

  spinnerBuild(id = this.data.activeSpinner) {
    const build = this.data.spinnerBuilds[id] || {};
    return {
      equipped: build.equipped || (id === 'courier' ? this.data.equippedCosmetics : {}),
      colors: build.colors || {}
    };
  }

  partKey(partId, vehicleId = this.data.activeSpinner) {
    return vehicleId === 'courier' ? partId : `${vehicleId}:${partId}`;
  }

  selectSpinner(id) {
    const vehicle = getSpinner(id);
    if (!this.data.commerceUnlocked || vehicle.id !== id) return false;
    const owned = !vehicle.price || this.hasEquipment(id);
    return this.commit({
      activeSpinner: id,
      equipment: owned ? this.data.equipment : [...this.data.equipment, id]
    }, owned ? 0 : -vehicle.price);
  }

  equipCosmetic(item, colors) {
    if (!this.data.commerceUnlocked) return false;
    const id = this.data.activeSpinner;
    const build = this.spinnerBuild(id);
    const owned = !item.price || this.hasEquipment(item.id);
    return this.commit({
      equipment: owned ? this.data.equipment : [...this.data.equipment, item.id],
      spinnerBuilds: {
        ...this.data.spinnerBuilds,
        [id]: { equipped: { ...build.equipped, [item.category]: item.id }, colors }
      }
    }, owned ? 0 : -item.price);
  }

  hasEquipment(id) {
    return this.data.equipment.includes(id);
  }
}
