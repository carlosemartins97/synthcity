import { BLACKBOX_MEMORIES, LORE_TERMINAL } from '../data/blackbox_memories.js';
import { HIDDEN_SIGNALS } from '../data/reactive_city.js';

export class DockCatalog {
  constructor({ progress, mapSystem, courier, onBack }) {
    this.progress = progress;
    this.mapSystem = mapSystem;
    this.courier = courier;
    this.onBack = onBack;
    this.isOpen = false;

    this.panel = document.getElementById('dockCatalog');
    this.position = document.getElementById('dockCatalogPosition');
    this.itemTitle = document.getElementById('dockCatalogItem');
    this.ownership = document.getElementById('dockCatalogOwnership');
    this.memory = document.getElementById('dockCatalogMemory');
    this.action = document.getElementById('dockCatalogAction');
  }

  open() {
    this.isOpen = true;
    this.index = Math.max(0, HIDDEN_SIGNALS.findIndex(signal => this.progress.data.collectedIds.includes(signal.id)));
    this.panel.hidden = false;
    this.render();
  }

  close() {
    this.isOpen = false;
    this.panel.hidden = true;
  }

  update(controller) {
    if (controller.key_pressed_1 || controller.key_pressed_2) {
      const step = controller.key_pressed_1 ? -1 : 1;
      const count = HIDDEN_SIGNALS.length;
      this.index = (this.index + step + count) % count;
      this.render();
    } else if (controller.key_pressed_3) {
      this.decodeMemory();
    } else if (controller.key_pressed_4) {
      this.onBack();
    }
  }

  render() {
    const signal = HIDDEN_SIGNALS[this.index];
    const found = this.progress.data.collectedIds.includes(signal.id);
    const decoded = this.progress.data.decodedMemories.includes(signal.id);
    this.position.textContent = `${this.index + 1} / ${HIDDEN_SIGNALS.length}`;
    this.itemTitle.textContent = `${signal.code} · ${found ? signal.title : 'SINAL NÃO COLETADO'}`;
    this.ownership.textContent = decoded ? 'MEMÓRIA DECODIFICADA' : found ? 'TRECHO RECUPERADO' : 'ARQUIVO INDISPONÍVEL';
    this.action.textContent = decoded ? 'MEMÓRIA LIBERADA' : found ? `DECODIFICAR · ${LORE_TERMINAL.price}₵` : 'COLETE A CAIXA-PRETA';
    const paragraphs = decoded ? BLACKBOX_MEMORIES[signal.id] : found ? [signal.line.text] : [];
    this.memory.replaceChildren(...paragraphs.map(text => {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      return paragraph;
    }));
  }

  decodeMemory() {
    const signal = HIDDEN_SIGNALS[this.index];
    const { collectedIds, decodedMemories } = this.progress.data;
    if (!collectedIds.includes(signal.id) || decodedMemories.includes(signal.id)) return;
    if (!this.progress.commit({ decodedMemories: [...decodedMemories, signal.id] }, -LORE_TERMINAL.price)) {
      this.mapSystem.showToast(`>> CRÉDITOS INSUFICIENTES (${LORE_TERMINAL.price}₵) <<`);
      return;
    }
    this.courier.updateCreditsHud();
    this.render();
  }
}
