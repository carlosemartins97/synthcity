import {
  Group,
  Mesh,
  CylinderGeometry,
  TorusGeometry,
  BoxGeometry,
  OctahedronGeometry,
  MeshBasicMaterial,
  PointLight,
  AudioContext as ThreeAudioContext,
  DoubleSide
} from 'three';

import {
  SKY_DOCKS,
  HIDDEN_SIGNALS,
  NORA_CONTEXT_LINES,
  RADIO_BULLETINS
} from '../data/reactive_city.js';
import { buildSkyDockShop } from './SkyDockBuilder.js';
import { DockCatalog } from './DockCatalog.js';
import { SpinnerGarage } from './SpinnerGarage.js';
import { LORE_TERMINAL } from '../data/blackbox_memories.js';
import { SPINNER_DEALER_ID } from '../data/spinner_cosmetics.js';

import { BASE_SIGNAL_RANGE, CONTRACT_SCANNER, LONG_RANGE_RADAR, PARTS_FACTORY, PAWN_SHOP, SIGNAL_BROKER } from '../data/commerce.js';

class CityReactivity {

  constructor(params) {
    this.progress = params.progress;
    this.sideContracts = params.sideContracts;
    this.scene = params.scene;
    this.player = params.player;
    this.dialogue = params.dialogue;
    this.courier = params.courier;
    this.mapSystem = params.mapSystem;
    this.weather = params.weather;
    this.worldEvents = params.worldEvents;

    this.pulseTime = 0;

    // 1. Sky-Docks (Neon Drive-Thrus & Repair Pads)
    this.skyDocks = [];
    this.activeDock = null;
    this.dismissedDockId = null;
    this.lastRenderedMenuSig = '';
    this.dockPanelEl = document.getElementById('skydockPanel');
    this.dockTitleEl = document.getElementById('skydockTitle');
    this.dockSubEl = document.getElementById('skydockSub');
    this.dockStatusEl = document.getElementById('skydockStatus');
    this.dockOpt1El = document.getElementById('skydockOpt1');
    this.dockOpt2El = document.getElementById('skydockOpt2');
    this.dockExitKeyEl = document.getElementById('skydockExitKey');
    this.dockOptionsEl = document.getElementById('skydockOptions');
    this.dockCatalogOptionEl = document.getElementById('skydockCatalogOption');
    this.dockCatalogLabelEl = document.getElementById('skydockCatalogLabel');
    this.dockCatalogStatusEl = document.getElementById('skydockCatalogStatus');
    this.catalog = new DockCatalog({
      progress: this.progress, mapSystem: this.mapSystem, courier: this.courier,
      onBack: () => this.closeCatalog()
    });
    this.garage = new SpinnerGarage({
      progress: this.progress,
      player: this.player,
      onOpen: () => {
        this.dismissedDockId = this.activeDock.id;
        this.closeDockMenu();
        this.player.disengageAutopilotAndHover();
        this.player.velocity.set(0, 0, 0);
        window.game.controls.unlock();
      },
      onClose: lockPointer => {
        const game = window.game;
        if (game.clickToEngage) game.clickToEngage.style.display = 'block';
        if (lockPointer) game.controls.lock();
      },
      onPurchase: () => this.courier.updateCreditsHud()
    });
    this.pawnPanelEl = document.getElementById('skydockPawn');
    this.pawnInventoryEl = document.getElementById('skydockPawnInventory');
    this.pawnValueEl = document.getElementById('skydockPawnValue');
    this.factoryPanelEl = document.getElementById('skydockFactory');
    this.factoryRows = PARTS_FACTORY.upgrades.map((part, index) => {
      const row = document.createElement('div');
      row.className = 'skydock-opt';
      const key = document.createElement('span');
      key.className = 'skydock-key';
      key.textContent = index + 4;
      const label = document.createElement('span');
      label.textContent = `${part.name} · ${part.effect}`;
      const status = document.createElement('span');
      status.className = 'skydock-price';
      row.append(key, label, status);
      this.factoryPanelEl.append(row);
      return status;
    });
    this.dockRadarEl = document.getElementById('skydockRadar');
    this.dockRadarStatusEl = document.getElementById('skydockRadarStatus');
    this.dockScannerEl = document.getElementById('skydockScanner');
    this.dockScannerLabelEl = document.getElementById('skydockScannerLabel');
    this.dockScannerStatusEl = document.getElementById('skydockScannerStatus');
    this.dockBrokerEl = document.getElementById('skydockBroker');
    this.dockBrokerTargetEl = document.getElementById('skydockBrokerTarget');
    this.dockBrokerLeadPriceEl = document.getElementById('skydockBrokerLeadPrice');
    this.dockBrokerRevealPriceEl = document.getElementById('skydockBrokerRevealPrice');
    this.capsuleSummaryEl = document.getElementById('skydockCapsuleSummary');
    this.capsuleSummaryOpen = false;
    this.initSkyDocks();

    // 2. Hidden Signals / Black Boxes (8 collectible lore beacons)

    this.hiddenSignals = [];
    this.sonarCtx = null;
    this.sonarTimer = 0;
    this.radarEl = document.getElementById('signalRadar');
    this.radarValEl = document.getElementById('signalRadarVal');
    this.radarBarEl = document.getElementById('signalRadarBar');
    this.initHiddenSignals();

    // 3. Contextual NORA-7 Reaction tracking
    this.visitedDistricts = new Set(['neon_core']);
    this.lastContextTime = -60;
    this.stormReacted = false;
    this.blimpReacted = false;
    this.contextCooldown = 36; // seconds between ambient NORA-7 remarks

    // 4. Radio FM Live City Bulletins
    this.bulletinTimer = 75 + Math.random() * 30;
    this.lastBulletinKey = null;
  }

  /* =========================================================
     1. SKY-DOCKS / DRIVE-THRUS NEON
     ========================================================= */

  initSkyDocks() {
    // ONE single permanent PointLight for all Sky-Docks (visible=true ALWAYS, intensity=0 when far)
    // Guarantees NUM_POINT_LIGHTS in WebGL NEVER changes during flight -> ZERO shader recompilation stutters!
    this.sharedDockLight = new PointLight(0xffcf88, 0, 42, 1.5);
    this.sharedDockLight.position.set(0, -999, 0);
    this.scene.add(this.sharedDockLight);

    for (let i = 0; i < SKY_DOCKS.length; i++) {
      const cfg = SKY_DOCKS[i];
      const dockObj = buildSkyDockShop(cfg);
      if (dockObj.baseAnchorGroup) {
        this.scene.add(dockObj.baseAnchorGroup);
      }
      if (dockObj.baseColliderMesh) {
        this.scene.add(dockObj.baseColliderMesh);
        if (window.game && window.game.collider) {
          window.game.collider.add(dockObj.baseColliderMesh);
        }
      }
      this.scene.add(dockObj.group);
      this.skyDocks.push(dockObj);
    }
  }

  isMenuOpen() {
    return this.activeDock !== null;
  }

  updateSkyDocks(dt, playerPos, controller, allowDock) {
    let hoveredDock = null;
    let nearestLightDock = null;
    let nearestLightDist = Infinity;

    for (let i = 0; i < this.skyDocks.length; i++) {
      const dock = this.skyDocks[i];
      const padX = dock.cfg.x;
      const padZ = dock.cfg.z + 14;
      const dist2D = Math.hypot(padX - playerPos.x, padZ - playerPos.z);

      if (dist2D < nearestLightDist) {
        nearestLightDist = dist2D;
        nearestLightDock = dock;
      }

      const nearDetail = dist2D < 950;
      if (dock.factoryDetail) {
        dock.factoryDetail.visible = dist2D < 500 && window.game.settings.renderScaling >= 1.35;
      }
      if (dock.detailGroup && dock.detailGroup.visible !== nearDetail) {
        dock.detailGroup.visible = nearDetail;
      }

      if (nearDetail) {
        if (dock.strobeMats) {
          const pulse = 0.16 + (Math.sin(this.pulseTime * 2.8 + i) * 0.5 + 0.5) * 0.24;
          for (let s = 0; s < dock.strobeMats.length; s++) {
            dock.strobeMats[s].opacity = pulse;
          }
        }
        if (dock.lanterns) {
          for (let l = 0; l < dock.lanterns.length; l++) {
            dock.lanterns[l].rotation.z = Math.sin(this.pulseTime * 1.9 + l * 0.8 + i) * 0.08;
          }
        }
      }
      if (dock.haloRing && dist2D < 1500) {
        dock.haloRing.rotation.z += dt * 0.9;
        dock.haloRing.rotation.y += dt * 0.6;
      }

      if (dist2D < 44 && playerPos.y >= dock.cfg.y - 2 && playerPos.y <= dock.cfg.y + 26) {
        hoveredDock = dock.cfg;
      }
    }

    // Move shared permanent PointLight to nearest Sky-Dock smoothly by intensity (NEVER toggles .visible!)
    if (this.sharedDockLight) {
      if (nearestLightDock && nearestLightDist < 180) {
        const fade = Math.max(0, Math.min(1, 1 - (nearestLightDist - 70) / 110));
        this.sharedDockLight.position.set(nearestLightDock.cfg.x - 1.5, 58.25, nearestLightDock.cfg.z - 12.5);
        this.sharedDockLight.intensity = 5.5 * fade;
      } else {
        this.sharedDockLight.intensity = 0;
      }
    }

    if (!allowDock) return;

    // Clear dismissed lock once player leaves the dock perimeter
    if (!hoveredDock) {
      this.dismissedDockId = null;
      if (this.activeDock) {
        this.closeDockMenu();
      }
      return;
    }

    if (this.dismissedDockId === hoveredDock.id) {
      return;
    }

    // Open interactive mini menu when player slows down / hovers near the pad
    const speed = this.player ? this.player.velocity.length() : 0;
    if (!this.activeDock && speed < 1.35) {
      this.openDockMenu(hoveredDock);
    }

    if (this.activeDock && controller) {
      // Refresh prices/hull label dynamically
      this.renderDockMenuText();

      const dialogueChoiceOpen = this.dialogue && this.dialogue.hasActiveChoice();
      if (!dialogueChoiceOpen) {
        const dockId = this.activeDock.id;
        const exitKey = this.dockExitKey(dockId);
        if (this.catalog.isOpen) {
          this.catalog.update(controller);
        } else if (controller.key_pressed_1) {
          this.handleDockRepair();
        } else if (controller.key_pressed_2) {
          this.handleDockFood();
        } else if (controller.key_pressed_3) {
          this.saveCheckpoint();
        } else if (controller[`key_pressed_${exitKey}`]) {
          this.dismissedDockId = dockId;
          this.closeDockMenu();
        } else if (dockId === PARTS_FACTORY.dockId) {
          const index = PARTS_FACTORY.upgrades.findIndex((_, idx) => controller[`key_pressed_${idx + 4}`]);
          if (index >= 0) this.buyPart(PARTS_FACTORY.upgrades[index]);
        } else if (controller.key_pressed_4) {
          if (this.catalogMode(dockId)) this.openCatalog(dockId);
          else if (dockId === PAWN_SHOP.dockId) this.sellSalvage();
          else if (dockId === SIGNAL_BROKER.dockId) this.buySignalIntel('area');
          else this.buyRadar();
        } else if (controller.key_pressed_5) {
          if (dockId === SIGNAL_BROKER.dockId) this.buySignalIntel('exact');
          else this.useScanner();
        }
      }
    }
  }

  dockExitKey(dockId) {
    if (dockId === PARTS_FACTORY.dockId) return 4 + PARTS_FACTORY.upgrades.length;
    if (dockId === PAWN_SHOP.dockId || this.catalogMode(dockId)) return 5;
    return dockId === CONTRACT_SCANNER.dockId || dockId === SIGNAL_BROKER.dockId ? 6 : 4;
  }

  catalogMode(dockId) {
    if (dockId === SPINNER_DEALER_ID) return 'spinner';
    if (dockId === LORE_TERMINAL.dockId) return 'lore';
    return null;
  }

  openCatalog(dockId) {
    if (!this.progress.data.commerceUnlocked) {
      this.mapSystem.showToast('>> ATENDIMENTO LIBERADO APÓS A PRIMEIRA ENTREGA <<');
      return;
    }
    if (this.catalogMode(dockId) === 'spinner') {
      this.garage.open();
      return;
    }
    this.dockOptionsEl.hidden = true;
    this.capsuleSummaryEl.hidden = true;
    this.catalog.open();
  }

  closeCatalog() {
    this.catalog.close();
    this.dockOptionsEl.hidden = false;
    this.lastRenderedMenuSig = '';
    this.renderDockMenuText();
  }

  openDockMenu(dockCfg) {
    this.activeDock = dockCfg;
    this.capsuleSummaryOpen = false;
    this.lastRenderedMenuSig = '';
    this.dockExitKeyEl.textContent = this.dockExitKey(dockCfg.id);
    if (this.dockPanelEl) {
      this.dockPanelEl.style.display = 'block';
      this.dockPanelEl.style.borderColor = dockCfg.cssColor;
    }
    this.renderDockMenuText();
  }

  renderDockMenuText() {
    if (!this.activeDock) return;
    const cfg = this.activeDock;
    const hull = this.player ? Math.round(this.player.hull) : 100;
    const credits = this.courier ? this.courier.credits : 0;

    // Most frames have no panel changes. Use the snapshot as the progress change signal.
    const data = this.progress.data;
    const { commerceUnlocked, earned, spent, turnSignals } = data;
    const radarOwned = this.progress.hasEquipment(LONG_RANGE_RADAR.id);
    const sig = `${cfg.id}|${hull}|${this.capsuleSummaryOpen}`;
    if (sig === this.lastRenderedMenuSig && data === this.lastRenderedProgress) return;
    this.lastRenderedProgress = data;
    this.lastRenderedMenuSig = sig;

    const needsRepair = hull < 98;
    const repairCost = (!needsRepair || credits < cfg.repairPrice) ? 0 : cfg.repairPrice;

    if (this.dockTitleEl) {
      this.dockTitleEl.textContent = cfg.name;
      this.dockTitleEl.style.color = cfg.cssColor;
    }
    if (this.dockSubEl) {
      this.dockSubEl.textContent = cfg.subtitle;
    }
    if (this.dockStatusEl) {
      this.dockStatusEl.textContent = `CASCO: ${hull}%  ·  CRÉDITOS: ${credits}₵`;
    }
    if (this.dockRadarEl) {
      this.dockRadarEl.hidden = cfg.id !== LONG_RANGE_RADAR.dockId;
      this.dockRadarStatusEl.textContent = radarOwned ? 'ATIVO'
        : commerceUnlocked ? `${LONG_RANGE_RADAR.price}₵` : 'APÓS 1ª ENTREGA';
    }
    this.renderCommerce(cfg, commerceUnlocked);
    if (this.capsuleSummaryEl) {
      this.capsuleSummaryEl.hidden = !!this.catalog.isOpen || !this.capsuleSummaryOpen;
      if (this.capsuleSummaryOpen) {
        this.capsuleSummaryEl.textContent = `TURNO · +${earned}₵ / −${spent}₵ · CAIXAS-PRETAS: ${turnSignals} · ${this.progress.saveErrorReported ? 'NESTA SESSÃO' : 'RETORNO REGISTRADO'}`;
      }
    }
    if (this.dockOpt1El) {
      const costText = repairCost === 0 ? 'GRÁTIS' : `${repairCost}₵`;
      this.dockOpt1El.innerHTML = `<span class="skydock-key">1</span><span>REPARAR CASCO 100% + TURBO</span><span class="skydock-price">${costText}</span>`;
    }
    if (this.dockOpt2El) {
      this.dockOpt2El.innerHTML = `<span class="skydock-key">2</span><span>${cfg.foodName} (+TURBO 3M)</span><span class="skydock-price">${cfg.foodPrice}₵</span>`;
    }
  }

  renderCommerce(dock, unlocked) {
    const catalogMode = this.catalogMode(dock.id);
    this.dockCatalogOptionEl.hidden = !catalogMode;
    if (catalogMode) {
      this.dockCatalogLabelEl.textContent = catalogMode === 'lore' ? 'ABRIR TERMINAL DE LORE' : 'ABRIR GARAGEM';
      this.dockCatalogStatusEl.textContent = unlocked ? '' : 'APÓS 1ª ENTREGA';
    }

    const cloudline = dock.id === CONTRACT_SCANNER.dockId;
    this.dockScannerEl.hidden = !cloudline;
    if (cloudline) {
      const owned = this.progress.hasEquipment(CONTRACT_SCANNER.id);
      const active = this.sideContracts.active;
      this.dockScannerLabelEl.textContent = owned && !active
        ? `ACEITAR · ${this.sideContracts.offer.name}`
        : 'CLOUDLINE SUPPLY · SCANNER';
      this.dockScannerStatusEl.textContent = !unlocked ? 'APÓS 1ª ENTREGA'
        : !owned ? `${CONTRACT_SCANNER.price}₵`
        : active ? 'EM ANDAMENTO' : `+${this.sideContracts.offer.reward}₵`;
    }

    const pawn = dock.id === PAWN_SHOP.dockId;
    this.pawnPanelEl.hidden = !pawn;
    if (pawn) {
      const { scrap, recordCopies } = this.progress.data;
      this.pawnInventoryEl.textContent = `PENHOR · SUCATA: ${scrap} · CÓPIAS DE REGISTROS: ${recordCopies}`;
      const value = this.salvageValue();
      this.pawnValueEl.textContent = !unlocked ? 'APÓS 1ª ENTREGA' : value ? `+${value}₵` : 'SEM MATERIAL';
    }

    const factory = dock.id === PARTS_FACTORY.dockId;
    this.factoryPanelEl.hidden = !factory;
    if (factory) {
      PARTS_FACTORY.upgrades.forEach((part, index) => {
        this.factoryRows[index].textContent = !unlocked ? 'BLOQUEADO'
          : this.progress.hasEquipment(this.progress.partKey(part.id)) ? 'INSTALADA' : `${part.price}₵`;
      });
    }

    const broker = dock.id === SIGNAL_BROKER.dockId;
    this.dockBrokerEl.hidden = !broker;
    if (!broker) return;

    const offer = unlocked ? this.getSignalIntelOffer() : null;
    this.dockBrokerTargetEl.textContent = offer
      ? `CORRETOR DE INFORMAÇÕES · ${offer.signal.cfg.code}`
      : this.getBrokerAvailabilityMessage();
    this.dockBrokerLeadPriceEl.textContent = !offer ? 'INDISPONÍVEL'
      : offer.hasLead ? 'COMPRADA' : `${SIGNAL_BROKER.leadPrice}₵`;
    this.dockBrokerRevealPriceEl.textContent = offer ? `${offer.revealPrice}₵` : 'INDISPONÍVEL';
  }

  salvageValue() {
    const { scrap, recordCopies } = this.progress.data;
    return scrap * PAWN_SHOP.scrapPrice + recordCopies * PAWN_SHOP.recordPrice;
  }

  sellSalvage() {
    if (!this.progress.data.commerceUnlocked) {
      this.mapSystem.showToast('>> PENHOR ABRE APÓS A PRIMEIRA ENTREGA <<');
      return;
    }
    const value = this.salvageValue();
    if (!value) {
      this.mapSystem.showToast('>> SEM MATERIAL PARA VENDA · PROCURE CARGAS S.O.S. <<');
      return;
    }

    this.progress.commit({ scrap: 0, recordCopies: 0 }, value);
    this.courier.updateCreditsHud();
    this.renderDockMenuText();
    this.playChime();
    this.mapSystem.showToast(`>> LOTE VENDIDO NO PENHOR (+${value}₵) <<`);
  }

  buyPart(part) {
    if (!this.progress.data.commerceUnlocked) {
      this.mapSystem.showToast('>> FÁBRICA ABRE APÓS A PRIMEIRA ENTREGA <<');
      return;
    }
    if (this.progress.hasEquipment(this.progress.partKey(part.id))) {
      this.mapSystem.showToast(`>> ${part.name} JÁ INSTALADA <<`);
      return;
    }
    if (!this.progress.buy({ ...part, id: this.progress.partKey(part.id) })) {
      this.mapSystem.showToast(`>> CRÉDITOS INSUFICIENTES (${part.price}₵) <<`);
      return;
    }

    this.player.applyPartUpgrades(this.progress);
    this.courier.updateCreditsHud();
    this.renderDockMenuText();
    this.playChime();
    this.mapSystem.showToast(`>> ${part.name} · ${part.effect} (−${part.price}₵) <<`);
  }

  getBrokerAvailabilityMessage() {
    if (!this.progress.data.commerceUnlocked) return 'CORRETOR · ABRE APÓS A PRIMEIRA ENTREGA';
    return this.hiddenSignals.every(signal => signal.collected)
      ? 'CORRETOR · TODAS AS CAIXAS-PRETAS JÁ FORAM COLETADAS'
      : 'CORRETOR · POSIÇÕES RESTANTES JÁ REVELADAS NO MAPA';
  }

  getSignalIntelOffer() {
    const intel = this.progress.data.signalIntel;
    const signal = this.hiddenSignals.find(item => !item.collected && intel[item.cfg.id] !== 'exact');
    if (!signal) return null;
    const hasLead = intel[signal.cfg.id] === 'area';
    const revealPrice = SIGNAL_BROKER.revealPrice - (hasLead ? SIGNAL_BROKER.leadPrice : 0);
    return { signal, hasLead, revealPrice };
  }

  buySignalIntel(level) {
    if (this.activeDock?.id !== SIGNAL_BROKER.dockId) return;

    const offer = this.progress.data.commerceUnlocked ? this.getSignalIntelOffer() : null;
    if (!offer) {
      this.mapSystem.showToast(`>> ${this.getBrokerAvailabilityMessage()} <<`);
      return;
    }
    if (level === 'area' && offer.hasLead) {
      this.mapSystem.showToast('>> PISTA JÁ COMPRADA · CONFIRA A ÁREA NO MAPA <<');
      return;
    }

    const cost = level === 'area' ? SIGNAL_BROKER.leadPrice : offer.revealPrice;
    const { id, code } = offer.signal.cfg;
    const signalIntel = { ...this.progress.data.signalIntel, [id]: level };
    if (!this.progress.commit({ signalIntel }, -cost)) {
      this.mapSystem.showToast(`>> CRÉDITOS INSUFICIENTES (${cost}₵) <<`);
      return;
    }

    this.courier.updateCreditsHud();
    this.renderDockMenuText();
    this.playChime();
    const result = level === 'area' ? 'BUSCA REDUZIDA A 90M' : 'POSIÇÃO EXATA · CLIQUE NO MARCADOR NO MAPA';
    this.mapSystem.showToast(`>> ${code}: ${result} (−${cost}₵) <<`);
  }

  useScanner() {
    if (this.activeDock.id !== CONTRACT_SCANNER.dockId) return;

    let message;
    if (!this.progress.data.commerceUnlocked) {
      message = 'CLOUDLINE SUPPLY ABRE APÓS A PRIMEIRA ENTREGA';
    } else if (!this.progress.hasEquipment(CONTRACT_SCANNER.id)) {
      if (!this.progress.buy(CONTRACT_SCANNER)) {
        this.mapSystem.showToast(`>> CRÉDITOS INSUFICIENTES (${CONTRACT_SCANNER.price}₵) <<`);
        return;
      }
      message = `SCANNER INSTALADO (−${CONTRACT_SCANNER.price}₵) · [5] ACEITAR CONTRATO`;
      this.courier.updateCreditsHud();
      this.playChime();
    } else if (this.sideContracts.accept()) {
      message = 'CONTRATO EXTRA ACEITO · SIGA A ROTA CIANO ABAIXO DE 85M';
      this.dismissedDockId = this.activeDock.id;
      this.closeDockMenu();
      this.playChime();
    } else {
      this.mapSystem.selectRoute('side');
      message = 'CONTRATO EXTRA EM ANDAMENTO · ROTA CIANO ATIVA';
      this.dismissedDockId = this.activeDock.id;
      this.closeDockMenu();
    }

    this.renderDockMenuText();
    this.mapSystem.showToast(`>> ${message} <<`);
  }

  restoreCheckpoint() {
    const checkpoint = this.progress.data.checkpoint;
    const dock = SKY_DOCKS.find(cfg => cfg.id === checkpoint?.dockId) || SKY_DOCKS[0];
    this.player.disengageAutopilotAndHover();
    this.player.velocity.set(0, 0, 0);
    this.player.body.position.set(dock.x, dock.y + 10, dock.z + 14);
    this.player.prevPosition.copy(this.player.body.position);
    this.player.hull = checkpoint?.hull ?? this.player.hullMax;
    this.player.repairHull(0);
    this.dismissedDockId = dock.id;
  }

  saveCheckpoint() {
    const dockId = this.activeDock.id;
    this.progress.commit({ checkpoint: { dockId, hull: this.player.hull } });
    this.capsuleSummaryOpen = true;
    this.renderDockMenuText();
    this.playChime();
  }

  buyRadar() {
    if (this.activeDock.id !== LONG_RANGE_RADAR.dockId) return;

    let message;
    if (!this.progress.data.commerceUnlocked) {
      message = 'CLOUDLINE SUPPLY ABRE APÓS A PRIMEIRA ENTREGA';
    } else if (this.progress.hasEquipment(LONG_RANGE_RADAR.id)) {
      message = 'RADAR DE LONGO ALCANCE JÁ INSTALADO';
    } else if (!this.progress.buy(LONG_RANGE_RADAR)) {
      message = `CRÉDITOS INSUFICIENTES (${LONG_RANGE_RADAR.price}₵)`;
    } else {
      message = `RADAR DE LONGO ALCANCE INSTALADO (−${LONG_RANGE_RADAR.price}₵)`;
      this.courier.updateCreditsHud();
      this.renderDockMenuText();
      this.playChime();
    }
    this.mapSystem.showToast(`>> ${message} <<`);
  }

  closeDockMenu() {
    this.activeDock = null;
    this.closeCatalog();
    if (this.dockPanelEl) {
      this.dockPanelEl.style.display = 'none';
    }
  }

  handleDockRepair() {
    if (!this.activeDock || !this.player) return;
    const cfg = this.activeDock;
    const needsRepair = this.player.hull < 98;
    const credits = this.courier ? this.courier.credits : 0;
    const cost = (!needsRepair || credits < cfg.repairPrice) ? 0 : cfg.repairPrice;

    if (cost > 0 && this.courier) {
      this.progress.commit({}, -cost);
      this.courier.updateCreditsHud();
    }

    this.player.repairHull(100);
    this.player.refillTurbo();
    this.playChime();

    if (this.mapSystem) {
      this.mapSystem.showToast(cost > 0
        ? `>> CASCO 100% + TURBO RECARREGADO (-${cost}₵) <<`
        : '>> CASCO 100% + TURBO RECARREGADO (CORTESIA) <<'
      );
    }

    this.speakContextual(NORA_CONTEXT_LINES.hull_repaired, true);
    this.dismissedDockId = cfg.id;
    this.closeDockMenu();
  }

  handleDockFood() {
    if (!this.activeDock || !this.player) return;
    const cfg = this.activeDock;
    const credits = this.courier ? this.courier.credits : 0;

    if (credits < cfg.foodPrice) {
      if (this.mapSystem) {
        this.mapSystem.showToast(`>> CRÉDITOS INSUFICIENTES (${cfg.foodPrice}₵) <<`);
      }
      return;
    }

    if (this.courier) {
      this.progress.commit({}, -cfg.foodPrice);
      this.courier.updateCreditsHud();
    }

    this.player.refillTurbo();
    this.player.applyTurboBuff(180); // 3 minutes turbo overclock
    this.playChime();

    if (this.mapSystem) {
      this.mapSystem.showToast(`>> ${cfg.foodName} (-${cfg.foodPrice}₵) · TURBO OVERCLOCK 3:00 <<`);
    }

    this.speakContextual(cfg.foodLine, true);
    this.dismissedDockId = cfg.id;
    this.closeDockMenu();
  }

  /* =========================================================
     2. HIDDEN SIGNALS / BLACK BOXES (LORE + PROXIMITY RADAR)
     ========================================================= */

  initHiddenSignals() {
    const coreGeo = new OctahedronGeometry(2.6, 0);
    const ringGeo = new TorusGeometry(6.5, 0.22, 8, 28);
    ringGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < HIDDEN_SIGNALS.length; i++) {
      const cfg = HIDDEN_SIGNALS[i];
      const collected = this.progress.data.collectedIds.includes(cfg.id);

      const group = new Group();
      group.position.set(cfg.x, cfg.y, cfg.z);

      const core = new Mesh(
        coreGeo,
        new MeshBasicMaterial({ color: 0xc56bff, wireframe: true })
      );
      group.add(core);

      const inner = new Mesh(
        new OctahedronGeometry(1.4, 0),
        new MeshBasicMaterial({ color: 0x00ff95, transparent: true, opacity: 0.65 })
      );
      group.add(inner);

      const ring = new Mesh(
        ringGeo,
        new MeshBasicMaterial({ color: 0x00ff95, transparent: true, opacity: 0.42, depthWrite: false })
      );
      group.add(ring);

      group.visible = !collected;
      this.scene.add(group);

      this.hiddenSignals.push({
        cfg,
        collected,
        group,
        core,
        ring,
        searchX: cfg.x + cfg.searchOffsetX,
        searchZ: cfg.z + cfg.searchOffsetZ,
        searchRadius: 270
      });
    }
  }

  updateHiddenSignals(dt, playerPos) {
    let nearestDist = Infinity;
    let nearestSig = null;

    for (let i = 0; i < this.hiddenSignals.length; i++) {
      const sig = this.hiddenSignals[i];
      if (sig.collected) continue;

      sig.core.rotation.y += dt * 1.6;
      sig.core.rotation.x += dt * 0.7;
      sig.ring.rotation.y -= dt * 1.2;
      sig.group.position.y = sig.cfg.y + Math.sin(this.pulseTime * 2.5 + i) * 1.8;

      const d = Math.hypot(sig.cfg.x - playerPos.x, sig.cfg.z - playerPos.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestSig = sig;
      }

      // Collect Black Box when flying within 34m!
      if (d < 34 && Math.abs(sig.cfg.y - playerPos.y) < 30) {
        this.collectBlackBox(sig);
        return;
      }
    }

    const range = this.progress.hasEquipment(LONG_RANGE_RADAR.id)
      ? LONG_RANGE_RADAR.signalRange : BASE_SIGNAL_RANGE;
    if (nearestSig && nearestDist <= range) {
      const strength = Math.max(5, Math.min(100, Math.round((1 - nearestDist / range) * 100)));
      if (this.radarEl) this.radarEl.style.display = 'flex';
      if (this.radarValEl) this.radarValEl.textContent = `${strength}% (${Math.round(nearestDist)}M)`;
      if (this.radarBarEl) this.radarBarEl.style.width = `${strength}%`;

      const pingInterval = Math.max(0.32, 1.85 - (strength / 100) * 1.5);
      this.sonarTimer -= dt;
      if (this.sonarTimer <= 0) {
        this.sonarTimer = pingInterval;
        this.playSonarPing(strength);
      }
    } else {
      if (this.radarEl) this.radarEl.style.display = 'none';
      this.sonarTimer = 0.2;
    }
  }

  collectBlackBox(sig) {
    if (!this.progress.collectSignal(sig.cfg.id, sig.cfg.reward)) return;
    sig.collected = true;
    sig.group.visible = false;
    if (this.mapSystem.customWaypoint?.signalId === sig.cfg.id) this.mapSystem.clearCustomWaypoint();
    this.courier.updateCreditsHud();
    this.playChime();
    const totalFound = this.progress.data.collectedIds.length;
    if (this.mapSystem) {
      this.mapSystem.showToast(`>> ${sig.cfg.code}: ${sig.cfg.title} (${totalFound}/${HIDDEN_SIGNALS.length}) +${sig.cfg.reward}₵ <<`);
    }

    // Always play NORA-7 lore transmission for collected black boxes
    this.speakContextual(sig.cfg.line, true);
  }

  playSonarPing(strength) {
    if (!window.game || !window.game.audioInitialized || !window.game.settings.soundFx) return;
    try {
      if (!this.sonarCtx) {
        this.sonarCtx = ThreeAudioContext.getContext();
      }
      if (this.sonarCtx.state === 'suspended') {
        this.sonarCtx.resume().catch(() => {});
      }
      const sfxGain = typeof window.game.getSfxGain === 'function' ? window.game.getSfxGain() : 0.5;
      const vol = 0.045 * (0.4 + (strength / 100) * 0.6) * sfxGain;
      if (vol <= 0.0005) return;

      const now = this.sonarCtx.currentTime;
      const osc = this.sonarCtx.createOscillator();
      const gain = this.sonarCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760 + strength * 5.2, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.sonarCtx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch (e) {}
  }

  /* =========================================================
     3. CONTEXTUAL NORA-7 & SYNTH FM 104.9 LIVE BULLETINS
     ========================================================= */

  canSpeakAmbient() {
    if (!this.dialogue) return false;
    if (!window.game || !window.game.audioInitialized) return false;
    // Never interrupt active story dialogues or player choices
    if (this.dialogue.currentLine || this.dialogue.queue.length > 0 || this.dialogue.waitingForChoice) {
      return false;
    }
    return true;
  }

  speakContextual(line, force = false) {
    if (!line || !this.dialogue) return;
    if (!window.game || !window.game.audioInitialized) return;

    if (!force) {
      if (!this.canSpeakAmbient()) return;
      if (this.pulseTime - this.lastContextTime < this.contextCooldown) return;
    } else if (this.dialogue.waitingForChoice) {
      return;
    }

    this.lastContextTime = this.pulseTime;
    this.dialogue.enqueue([line]);
  }

  onDistrictChanged(districtId) {
    const key = 'district_' + districtId;
    const line = NORA_CONTEXT_LINES[key];
    if (!line) return;

    // Speak on first discovery of a district (or occasionally when returning later)
    if (!this.visitedDistricts.has(districtId)) {
      this.visitedDistricts.add(districtId);
      this.speakContextual(line, false);
    }
  }

  onHullCritical() {
    this.speakContextual(NORA_CONTEXT_LINES.hull_critical, true);
  }

  updateAmbientReactions(dt, playerPos) {
    if (!this.canSpeakAmbient()) return;

    // React when a heavy electrical storm ramps up
    if (this.weather && this.weather.stormIntensity > 0.65 && !this.stormReacted) {
      this.stormReacted = true;
      this.speakContextual(NORA_CONTEXT_LINES.heavy_storm, false);
      return;
    }
    if (this.weather && this.weather.stormIntensity < 0.2) {
      this.stormReacted = false;
    }

    // React when flying close beneath an advertising blimp
    if (!this.blimpReacted && this.worldEvents && this.worldEvents.blimps) {
      for (let i = 0; i < this.worldEvents.blimps.length; i++) {
        const b = this.worldEvents.blimps[i];
        const d = Math.hypot(b.group.position.x - playerPos.x, b.group.position.z - playerPos.z);
        if (d < 155) {
          this.blimpReacted = true;
          this.speakContextual(NORA_CONTEXT_LINES.blimp_nearby, false);
          return;
        }
      }
    }

    // Periodic Synth FM 104.9 Live City News Bulletins
    this.bulletinTimer -= dt;
    if (this.bulletinTimer <= 0) {
      this.bulletinTimer = 105 + Math.random() * 45;
      if (window.game && window.game.radio && !window.game.radio.paused) {
        this.triggerRadioBulletin();
      }
    }
  }

  triggerRadioBulletin() {
    if (!this.canSpeakAmbient()) return;

    const candidates = ['boulevards', 'night_vibe', 'police_alert'];
    if (this.weather && (this.weather.rainIntensity > 0.45 || this.weather.stormIntensity > 0.35)) {
      candidates.unshift('storm');
    }
    if (this.courier && this.courier.completedCount > 0) {
      candidates.unshift('courier_fame');
    }

    // Pick one different from the last bulletin
    let chosenKey = candidates[Math.floor(Math.random() * candidates.length)];
    if (chosenKey === this.lastBulletinKey && candidates.length > 1) {
      chosenKey = candidates.find(k => k !== this.lastBulletinKey) || chosenKey;
    }
    this.lastBulletinKey = chosenKey;
    this.speakContextual(RADIO_BULLETINS[chosenKey], false);
  }

  playChime() {
    if (this.player && this.player.soundChimeUp) {
      const s = this.player.soundChimeUp;
      if (s.isPlaying) s.stop();
      s.play();
    }
  }

  update(delta, playerPos, controller, allowDock = true) {
    const dt = Math.min(delta || 0.016, 0.1);
    this.pulseTime += dt;

    this.updateSkyDocks(dt, playerPos, controller, allowDock);
    this.updateHiddenSignals(dt, playerPos);
    this.updateAmbientReactions(dt, playerPos);
  }

}

export { CityReactivity };
