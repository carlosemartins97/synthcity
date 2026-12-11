import { PARTS_FACTORY } from '../data/commerce.js';
import { getSpinnerLoadout, SPINNER_COSMETICS } from '../data/spinner_cosmetics.js';
import { getSpinner, getSpinnerTurbo, SPINNER_VEHICLES, TURBO_DRAIN_PER_SECOND } from '../data/spinner_vehicles.js';
import { EngineAudition } from './EngineAudition.js';
import { SpinnerPreview } from './SpinnerPreview.js';

const money = value => value.toLocaleString('pt-BR') + '₵';
const hexField = color => '#' + color.toString(16).padStart(6, '0');

export class SpinnerGarage {
  constructor({ progress, player, onOpen, onClose, onPurchase }) {
    this.progress = progress;
    this.player = player;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onPurchase = onPurchase;
    this.panel = document.getElementById('spinnerGarage');
    this.canvas = document.getElementById('garagePreview');
    this.preview = new SpinnerPreview(this.canvas, player);
    this.status = document.getElementById('garageStatus');
    this.engine = new EngineAudition(player, message => this.status.textContent = message);
    this.isOpen = false;
    this.previewFrame = null;
    this.tabs = [...this.panel.querySelectorAll('[data-tab]')];

    this.panel.addEventListener('click', event => this.handleClick(event));
    this.panel.addEventListener('input', event => this.handleColor(event));
    document.addEventListener('keydown', event => {
      if (!this.isOpen || event.code !== 'Escape') return;
      event.preventDefault();
      this.close();
    });
    this.canvas.addEventListener('pointerdown', event => {
      this.pointer = event.pointerId;
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== this.pointer) return;
      this.view.yaw -= event.movementX * 0.009;
      this.view.pitch = Math.max(0.05, Math.min(1.28, this.view.pitch + event.movementY * 0.008));
      this.schedulePreview();
    });
    this.canvas.addEventListener('lostpointercapture', () => { this.pointer = null; });
    this.canvas.addEventListener('wheel', event => {
      event.preventDefault();
      this.zoom(Math.sign(event.deltaY) * 0.8);
    }, { passive: false });
  }

  open() {
    this.isOpen = true;
    this.tab = 'vehicles';
    this.vehicleId = this.progress.data.activeSpinner;
    this.selected = null;
    this.view = { yaw: -2.32, pitch: 0.36, distance: 12, night: false };
    if (!this.preview.target) {
      const ultra = window.game.settings.renderScaling >= 1.35;
      this.canvas.width = ultra ? 1056 : 768;
      this.canvas.height = ultra ? 660 : 480;
    }
    this.panel.hidden = false;
    this.status.textContent = '';
    this.onOpen();
    this.render();
    this.panel.querySelector('[data-command="close"]').focus();
  }

  close(lockPointer = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.hidden = true;
    this.engine.stop();
    if (this.previewFrame !== null) cancelAnimationFrame(this.previewFrame);
    this.previewFrame = null;
    this.onClose(lockPointer);
  }

  handleClick(event) {
    const button = event.target.closest('button');
    if (!button || !this.isOpen) return;
    const { tab, item, command } = button.dataset;
    if (tab) {
      this.engine.stop();
      this.tab = tab;
      this.vehicleId = this.progress.data.activeSpinner;
      this.selected = null;
      this.status.textContent = '';
      this.render();
      return;
    }
    if (item) {
      this.engine.stop();
      if (this.tab === 'vehicles') this.vehicleId = item;
      else this.selectItem(item);
      this.status.textContent = '';
      this.render();
      this.panel.querySelector(`[data-item="${item}"]`)?.focus();
      return;
    }

    switch (command) {
      case 'close': this.close(true); break;
      case 'left': this.view.yaw -= Math.PI / 8; this.schedulePreview(); break;
      case 'right': this.view.yaw += Math.PI / 8; this.schedulePreview(); break;
      case 'in': this.zoom(-0.8); break;
      case 'out': this.zoom(0.8); break;
      case 'night':
        this.view.night = !this.view.night;
        button.setAttribute('aria-pressed', this.view.night);
        this.schedulePreview();
        break;
      case 'audition': if (this.selected) this.engine.play(this.selected.pitch); break;
      case 'audition-boost': if (this.selected) this.engine.play(this.selected.pitch * 1.24); break;
      case 'apply': this.applySelection(); break;
    }
  }

  zoom(delta) {
    this.view.distance = Math.max(7.5, Math.min(18, this.view.distance + delta));
    this.schedulePreview();
  }

  selectItem(id) {
    this.selected = SPINNER_COSMETICS.find(item => item.id === id) || null;
    const build = this.progress.spinnerBuild();
    this.draftColors = { ...build.colors };
  }

  handleColor(event) {
    const channel = event.target.dataset.colorField;
    if (!channel || !this.selected?.custom) return;
    const kind = this.selected.category;
    this.draftColors[kind] = { ...this.draftColors[kind], [channel]: Number.parseInt(event.target.value.slice(1), 16) };
    this.schedulePreview();
  }

  applySelection() {
    const item = this.selected;
    let applied;
    if (this.tab === 'vehicles') {
      applied = this.progress.selectSpinner(this.vehicleId);
    } else if (item) {
      applied = this.progress.equipCosmetic(item, this.draftColors);
    } else {
      return;
    }

    if (!applied) {
      this.status.textContent = 'Créditos insuficientes para esta compra.';
      return;
    }

    this.engine.stop();
    this.player.applySpinnerBuild(this.progress);
    this.onPurchase();
    this.status.textContent = this.tab === 'vehicles' ? `${getSpinner(this.vehicleId).name} pronto para decolar.` : `${item.name} equipado.`;
    this.render();
  }

  schedulePreview() {
    if (this.previewFrame !== null) return;
    this.previewFrame = requestAnimationFrame(() => {
      this.previewFrame = null;
      if (!this.isOpen) return;
      try {
        const build = this.progress.spinnerBuild(this.vehicleId);
        const equipped = this.selected ? { ...build.equipped, [this.selected.category]: this.selected.id } : build.equipped;
        const loadout = getSpinnerLoadout(equipped, this.selected ? this.draftColors : build.colors);
        this.preview.render(loadout, this.vehicleId, this.view);
      } catch {
        this.status.textContent = 'A prévia 3D está indisponível.';
      }
    });
  }

  render() {
    const vehicle = getSpinner(this.vehicleId);
    const active = getSpinner(this.progress.data.activeSpinner);
    document.getElementById('garageBalance').textContent = money(this.progress.data.credits);
    document.getElementById('garageActive').textContent = `EM USO · ${active.name.toUpperCase()}`;
    document.getElementById('garageVehicleName').textContent = vehicle.name;
    document.getElementById('garageVehicleRole').textContent = vehicle.role;
    this.panel.querySelector('[data-command="night"]').setAttribute('aria-pressed', this.view.night);
    this.tabs.forEach(button => button.setAttribute('aria-pressed', button.dataset.tab === this.tab));
    const items = document.getElementById('garageItems');
    const details = document.getElementById('garageDetails');
    const action = this.panel.querySelector('[data-command="apply"]');
    const auditions = this.panel.querySelectorAll('[data-command^="audition"]');
    auditions.forEach(button => { button.hidden = this.selected?.category !== 'engine'; });
    action.hidden = this.tab === 'parts';
    let options = [];
    if (this.tab === 'vehicles') {
      options = SPINNER_VEHICLES;
      details.replaceChildren(this.description(vehicle.description), this.statList(vehicle, active));
      const owned = !vehicle.price || this.progress.hasEquipment(vehicle.id);
      action.disabled = vehicle.id === active.id;
      action.textContent = action.disabled ? 'Spinner em uso' : owned ? 'Selecionar spinner' : `Comprar por ${money(vehicle.price)}`;
    } else if (this.tab === 'parts') {
      details.replaceChildren(...PARTS_FACTORY.upgrades.map(part => {
        const installed = this.progress.hasEquipment(this.progress.partKey(part.id, vehicle.id));
        return this.description(`${part.name} · ${part.effect} · ${installed ? 'Instalada' : 'Disponível na Fábrica'}`);
      }));
    } else {
      const build = this.progress.spinnerBuild();
      const loadout = getSpinnerLoadout(build.equipped, build.colors);
      options = SPINNER_COSMETICS.filter(item => this.tab === 'audio' ? item.category === 'engine' : item.category !== 'engine');
      if (!this.selected) this.selectItem(this.tab === 'audio' ? loadout.engine.id : loadout.neon.id);
      const item = this.selected;
      const owned = !item.price || this.progress.hasEquipment(item.id);
      const activeItem = loadout[item.category].id === item.id;
      details.replaceChildren(this.description(activeItem ? 'Equipado neste spinner.' : owned ? 'Adquirido. Pronto para equipar.' : 'Em prévia.'));
      if (item.custom) this.renderColors(details, item);
      action.disabled = activeItem && !item.custom;
      action.textContent = action.disabled ? 'Em uso' : !owned ? `Comprar e equipar · ${money(item.price)}` : 'Aplicar ao spinner';
      auditions.forEach(button => { button.hidden = item.category !== 'engine'; });
    }

    items.hidden = options.length === 0;
    items.replaceChildren(...options.map(option => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.item = option.id;
      button.textContent = option.name;
      if (this.tab === 'vehicles') {
        const status = document.createElement('small');
        status.className = 'garage-item-status';
        status.textContent = option.id === active.id ? 'EM USO'
          : !option.price || this.progress.hasEquipment(option.id) ? 'NA GARAGEM'
          : money(option.price);
        button.append(status);
      }
      button.setAttribute('aria-pressed', option.id === (this.selected?.id ?? this.vehicleId));
      return button;
    }));
    this.schedulePreview();
  }

  description(text) {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }

  statList(vehicle, active) {
    const list = document.createElement('dl');
    const compared = vehicle.id !== active.id;
    const metrics = [
      ['Cruzeiro manual', Math.round(vehicle.cruise * 100), Math.round(active.cruise * 100)],
      ['Velocidade com turbo', Math.round(vehicle.boost * 100), Math.round(active.boost * 100)],
      ['Aceleração', Math.round(vehicle.acceleration / SPINNER_VEHICLES[0].acceleration * 100), Math.round(active.acceleration / SPINNER_VEHICLES[0].acceleration * 100), '%'],
      ['Agilidade', Math.round(vehicle.steering / SPINNER_VEHICLES[0].steering * 100), Math.round(active.steering / SPINNER_VEHICLES[0].steering * 100), '%'],
      ['Dano de colisão', this.damageScale(vehicle), this.damageScale(active), '%', true]
    ];
    const [capacity, recharge] = PARTS_FACTORY.upgrades;
    const turbo = getSpinnerTurbo(vehicle, this.progress, capacity, recharge);
    const activeTurbo = getSpinnerTurbo(active, this.progress, capacity, recharge);
    const seconds = (energy, rate) => Number((energy / rate).toFixed(1));
    metrics.push(
      ['Autonomia do turbo', seconds(turbo.capacity, TURBO_DRAIN_PER_SECOND), seconds(activeTurbo.capacity, TURBO_DRAIN_PER_SECOND), ' s'],
      ['Recarga completa', seconds(turbo.capacity, turbo.recharge), seconds(activeTurbo.capacity, activeTurbo.recharge), ' s', true],
      ['Alcance do pulso', vehicle.combat.range, active.combat.range, ' m'],
      ['Recarga do pulso', vehicle.combat.recharge, active.combat.recharge, ' s', true],
      ['Dano por tiro de drone', vehicle.combat.hitDamage, active.combat.hitDamage, ' pts', true]
    );
    for (const [label, value, base, unit = '', lowerIsBetter = false] of metrics) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      const delta = Number((value - base).toFixed(2));
      dd.textContent = value.toLocaleString('pt-BR') + unit;
      if (compared && delta) {
        const change = document.createElement('small');
        change.className = (delta > 0) !== lowerIsBetter ? 'garage-stat-better' : 'garage-stat-worse';
        const deltaUnit = unit === '%' ? ' p.p.' : unit;
        change.textContent = ` ${delta > 0 ? '+' : ''}${delta.toLocaleString('pt-BR')}${deltaUnit}`;
        dd.append(change);
      }
      list.append(dt, dd);
    }
    return list;
  }

  damageScale(spinner) {
    const armor = PARTS_FACTORY.upgrades[2];
    const installed = this.progress.hasEquipment(this.progress.partKey(armor.id, spinner.id));
    return Math.round(spinner.impact * (installed ? armor.multiplier : 1) * 100);
  }

  renderColors(parent, item) {
    const fields = item.category === 'neon'
      ? [['cruise', 'Neon em cruzeiro'], ['boost', 'Neon em turbo']]
      : [['paint', 'Cor da pintura']];
    for (const [channel, label] of fields) {
      const field = document.createElement('label');
      field.className = 'garage-color';
      field.textContent = label;
      const input = document.createElement('input');
      input.type = 'color';
      input.dataset.colorField = channel;
      input.value = hexField(this.draftColors[item.category]?.[channel] ?? item[channel]);
      field.append(input);
      parent.append(field);
    }
  }
}
