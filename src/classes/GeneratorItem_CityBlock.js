import {
  Group,
  Mesh,
  TorusGeometry,
  BoxGeometry,
  MeshBasicMaterial,
  MeshPhongMaterial
} from 'three';

import { GeneratorUtils } from './GeneratorUtils.js';
import {
  getDistrictAt,
  isBlockInsideCity,
  isBoulevardBlock,
  isBoulevardX,
  isBoulevardZ
} from '../data/districts.js';
import { getSkyDockAtBlock, isNearSkyDockBlock } from '../data/reactive_city.js';

// Fast 100% deterministic spatial hash in [0, 1) so every building, billboard, topper, spotlight & smoke
// around Sky-Docks and across SynthCity ALWAYS looks identical whenever you leave and return!
function hashCoord(x, z, salt = 0) {
  let h = (Math.imul(Math.round(x), 374761393) ^ Math.imul(Math.round(z), 668265263) ^ Math.imul(salt + 9746, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Shared geometry & per-district materials for Skyway & Grand Boulevard neon signage arches
let sharedSkywayArchGeo = null;
let sharedMegaArchGeo = null;
let sharedLaneDashGeo = null;
const skywayArchMaterials = {};
const laneDividerMaterials = {};

function getSkywayArchAssets(district) {
  if (!sharedSkywayArchGeo) {
    sharedSkywayArchGeo = new TorusGeometry(13.2, 0.32, 6, 20, Math.PI);
  }
  if (!sharedMegaArchGeo) {
    sharedMegaArchGeo = new TorusGeometry(54, 0.58, 6, 28, Math.PI);
  }
  if (!sharedLaneDashGeo) {
    sharedLaneDashGeo = new BoxGeometry(0.7, 0.28, 22);
  }
  if (!skywayArchMaterials[district.id]) {
    skywayArchMaterials[district.id] = new MeshBasicMaterial({
      color: district.primaryHex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
  }
  if (!laneDividerMaterials[district.id]) {
    laneDividerMaterials[district.id] = new MeshBasicMaterial({
      color: district.secondaryHex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
  }
  return {
    geo: sharedSkywayArchGeo,
    megaGeo: sharedMegaArchGeo,
    dashGeo: sharedLaneDashGeo,
    mat: skywayArchMaterials[district.id],
    dashMat: laneDividerMaterials[district.id]
  };
}

// Shared GeneratorUtils + persistent block cache for the finite 40x40 canonical city!
// Once any block (gx, gz) is built, revisiting it costs 0.00ms, 0 Perlin calls, and 0 GC allocations!
const sharedUtils = new GeneratorUtils();
let cachedBlockMap = new Map();
let cachedBlockScene = null;

class GeneratorItem_CityBlock {
  constructor(x,z) {
    if (cachedBlockScene !== window.game.scene) {
      cachedBlockMap.clear();
      cachedBlockScene = window.game.scene;
    }

    this.x = x;
    this.z = z;

    this.utils = sharedUtils;

    this.cityBlockSize = window.game.cityBlockSize;
    this.roadWidth = window.game.roadWidth;
    this.noise = window.game.cityBlockNoise;
    this.noiseFactor = window.game.cityBlockNoiseFactor;

    const cellStepInit = this.cityBlockSize + this.roadWidth;
    const gxInit = Math.round(this.x / cellStepInit);
    const gzInit = Math.round(this.z / cellStepInit);

    // Check finite-city block cache first: instant O(1) reactivation with zero allocations!
    const cacheKey = gxInit + ',' + gzInit;
    const cached = cachedBlockMap.get(cacheKey);
    if (cached) {
      cached.reactivate();
      return cached;
    }

    this.meshes = []; // no collision
    this.meshesCollid = [];
    this.updateables = [];
    this.hasUpdates = false;
    this.group = null;

    if (!isBlockInsideCity(gxInit, gzInit)) {
      cachedBlockMap.set(cacheKey, this);
      return;
    }

    // Sky-Dock blocks are permanently anchored in the world by SkyDockBuilder/CityReactivity — never overwrite!
    if (getSkyDockAtBlock(gxInit, gzInit)) {
      cachedBlockMap.set(cacheKey, this);
      return;
    }
    const nearSkyDock = isNearSkyDockBlock(gxInit, gzInit, 1);
    const inSkyDockNeighborhood = isNearSkyDockBlock(gxInit, gzInit, 3);
    this.group = new Group();
    window.game.scene.add(this.group);
    cachedBlockMap.set(cacheKey, this);

    // Grand Express Boulevard: keep block completely free of buildings & add wide neon arches + lane dividers!
    if (isBoulevardBlock(gxInit, gzInit)) {
      const district = getDistrictAt(this.x + this.cityBlockSize * 0.5, this.z + this.cityBlockSize * 0.5);
      const { megaGeo, dashGeo, mat, dashMat } = getSkywayArchAssets(district);

      // Ground plane
      let groundMesh = new Mesh(window.game.assets.getModel('ground'), window.game.assets.getMaterial('ground'));
      groundMesh.rotateX(-Math.PI / 2);
      groundMesh.position.set(this.x + (this.cityBlockSize / 2), 0, this.z + (this.cityBlockSize / 2));
      this.meshes.push(groundMesh);

      const bX = isBoulevardX(gxInit);
      const bZ = isBoulevardZ(gzInit);
      const centerX = this.x + this.cityBlockSize * 0.5;
      const centerZ = this.z + this.cityBlockSize * 0.5;

      // Wide neon Grand Boulevard arches + floating holographic 2-way center lane dividers (skip exact cross intersections)
      if (bX && !bZ) {
        if (Math.abs(gzInit) % 2 === 1) {
          const arch = new Mesh(megaGeo, mat);
          arch.position.set(centerX, 34, centerZ);
          this.meshes.push(arch);
        }
        // Two floating holographic center-divider dashes separating northbound & southbound lanes
        for (let d = -1; d <= 1; d += 2) {
          const dash = new Mesh(dashGeo, dashMat);
          dash.position.set(centerX, 46, centerZ + d * 36);
          this.meshes.push(dash);
        }
      } else if (bZ && !bX) {
        if (Math.abs(gxInit) % 2 === 1) {
          const arch = new Mesh(megaGeo, mat);
          arch.position.set(centerX, 34, centerZ);
          arch.rotateY(Math.PI / 2);
          this.meshes.push(arch);
        }
        for (let d = -1; d <= 1; d += 2) {
          const dash = new Mesh(dashGeo, dashMat);
          dash.position.set(centerX + d * 36, 46, centerZ);
          dash.rotateY(Math.PI / 2);
          this.meshes.push(dash);
        }
      }

      for (var i = 0; i < this.meshes.length; i++) {
        this.group.add(this.meshes[i]);
      }
      return;
    }

    // buildings

    let typeNoise = this.utils.fixNoise(this.noise.noise((this.x)*this.noiseFactor, (this.z)*this.noiseFactor));
    let subtypeNoise = this.utils.fixNoise(this.noise.noise(this.x*5, this.z*5));

    // rare mega building (never adjacent to a Sky-Dock so approach airspace stays clear & unchanged)
    if (typeNoise<0.2 && !nearSkyDock) {
      if ( this.x % ((this.cityBlockSize+this.roadWidth)*6) == 0 && this.z % ((this.cityBlockSize+this.roadWidth)*6) == 0 ) {

        let xOff = this.cityBlockSize/2;
        let zOff = this.cityBlockSize/2;

        // don't place too close to path of player car
        if ( !(this.x+xOff<128 && this.x+xOff>-128)) {

          let rotateNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*5, (this.z+zOff)*5));
          let rotate = this.utils.getBuildingRotation(rotateNoise);

          let scale = 0.75+(rotateNoise*0.25);

          let type = null;
          if (subtypeNoise<0.16) type = 'mega_01';
          else if (subtypeNoise<0.32) type = 'mega_02';
          else if (subtypeNoise<0.48) type = 'mega_03';
          else if (subtypeNoise<0.64) type = 'mega_04';
          else if (subtypeNoise<0.8) type = 'mega_05';
          else type = 'mega_06';

          let mesh = new Mesh( window.game.assets.getModel(type), window.game.assets.getMaterial('mega_building_01') );
          mesh.position.set( this.x+xOff, 0, this.z+zOff );
          mesh.scale.set(1, scale, 1);
          mesh.rotateY(rotate*Math.PI/180);
          this.meshesCollid.push(mesh);

        }
      }
    }

    if (typeNoise<0.1) {
      // nothing
    }
    else if (typeNoise<0.8) {
      for (let i=0; i<2; i++) {
        for (let j=0; j<2; j++) {

          let xOff = (i*(this.cityBlockSize/2))+this.cityBlockSize/4;
          let zOff = (j*(this.cityBlockSize/2))+this.cityBlockSize/4;

          let rotateNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*5, (this.z+zOff)*5));
          let rotate = this.utils.getBuildingRotation(rotateNoise);

          let scale = 0.75+(rotateNoise*0.45);

          let topper = false;
          let smoke = false;

          typeNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*this.noiseFactor, (this.z+zOff)*this.noiseFactor)); // update to subdivided location
          subtypeNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*5, (this.z+zOff)*5));
          let type = null;
          let adsType = null;
          if (typeNoise<0.267) {
            if (subtypeNoise<0.33) type = 's_01_01';
            else if (subtypeNoise<0.66) type = 's_01_02';
            else type = 's_01_03';
            adsType = (Math.round(typeNoise*100)%2==0) ? 'ads_s_01_01' : 'ads_s_01_02';
          }
          else if (typeNoise<0.534) {
            if (subtypeNoise<0.33) type = 's_02_01';
            else if (subtypeNoise<0.66) type = 's_02_02';
            else type = 's_02_03';
            adsType = (Math.round(typeNoise*100)%2==0) ? 'ads_s_02_01' : 'ads_s_02_02';
          }
          else {
            if (subtypeNoise<0.33) type = 's_03_01';
            else if (subtypeNoise<0.66) type = 's_03_02';
            else type = 's_03_03';
            adsType = (Math.round(typeNoise*100)%2==0) ? 'ads_s_03_01' : 'ads_s_03_02';
            // topper
            let topperNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*6, (this.z+zOff)*6));
            topper = (topperNoise>0.998);
            // spotlight (100% deterministic per coordinate)
            if (window.game.environment.spotLights) {
              if (hashCoord(this.x + xOff, this.z + zOff, 1) < 0.1 && subtypeNoise>0.8 && !topper) {
                this.updateables.push(new Spotlight(this.x+xOff, 160*scale, this.z+zOff, this.group));
              }
            }
          }

          // remove ads
          if (typeNoise>0.33 && typeNoise<0.66) adsType = null;

          let matNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*-3, (this.z+zOff)*-3));
          let mat = this.utils.getBuildingMat(matNoise);

          // topper
          if (topper && adsType!=null) this.updateables.push(new Topper(this.x+xOff, 190*scale, this.z+zOff, this.group));

          // smoke (100% deterministic per coordinate)
          if (hashCoord(this.x + xOff, this.z + zOff, 2) < 0.05) {
            this.updateables.push(new Smoke(this.x+xOff, 190*scale, this.z+zOff, this.group));
          }

          let mesh = new Mesh( window.game.assets.getModel(type), mat );
          mesh.position.set( this.x+xOff, 0, this.z+zOff );
          mesh.scale.set(1, scale, 1);
          mesh.rotateY(rotate*Math.PI/180);
          this.meshesCollid.push(mesh);

          if (adsType!=null) {
            let ad = new Advert( this.x+xOff, 0, this.z+zOff, window.game.assets.getModel(adsType), false, !inSkyDockNeighborhood, this.group );
            ad.mesh.scale.set(1, scale, 1);
            ad.mesh.rotateY(-rotate*Math.PI/180);
            this.updateables.push(ad);
          }

        }
      }
    }
    else {

      let isTower = typeNoise>0.975;

      var xOff = this.cityBlockSize/2;
      var zOff = this.cityBlockSize/2;

      let subtypeNoise = this.utils.fixNoise(this.noise.noise((this.x)*4, (this.z)*4));
      let type = null;

      if (isTower) {
        if (subtypeNoise<0.33) type = 's_05_01';
        else if (subtypeNoise<0.66) type = 's_05_02';
        else type = 's_05_03';
      }
      else {
        if (subtypeNoise<0.33) type = 's_04_01';
        else if (subtypeNoise<0.66) type = 's_04_02';
        else type = 's_04_03';
      }

      let matNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*-3, (this.z+zOff)*-3));
      let mat = this.utils.getBigBuildingMat(matNoise, subtypeNoise>0.9);

      let rotateNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*4, (this.z+zOff)*4));
      let rotate = this.utils.getBuildingRotation(rotateNoise);

      // maybe have ads
      let adsType = null;
      let adsTypes;
      if ((Math.round(rotateNoise*100)%2==0)) {
        let adsNoise = this.utils.fixNoise(this.noise.noise((this.x+xOff)*6, (this.z+zOff)*6));
        if (isTower) {
          adsTypes = ['ads_s_05_01','ads_s_05_02','ads_s_05_03','ads_s_05_04'];
        }
        else {
          adsTypes = ['ads_s_04_01','ads_s_04_02','ads_s_04_03','ads_s_04_04'];
        }
        adsType = adsTypes[Math.floor(adsNoise*adsTypes.length)];
      }

      let scale = 1+(rotateNoise*0.5);

      let mesh = new Mesh( window.game.assets.getModel(type), mat );
      mesh.position.set( this.x+xOff, 0, this.z+zOff );
      mesh.scale.set(1, scale, 1);
      mesh.rotateY(rotate*Math.PI/180);
      this.meshesCollid.push(mesh);

      if (adsType!=null) {
        let ad = new Advert( this.x+xOff, 0, this.z+zOff, window.game.assets.getModel(adsType), isTower, !inSkyDockNeighborhood, this.group );
        ad.mesh.scale.set(1, scale, 1);
        ad.mesh.rotateY(-rotate*Math.PI/180);
        this.updateables.push(ad);
      }

    }

    // ground plane
    let groundMesh = new Mesh( window.game.assets.getModel('ground'), window.game.assets.getMaterial('ground') );
    groundMesh.rotateX(-Math.PI/2);
    groundMesh.position.set( this.x+(this.cityBlockSize/2), 0, this.z+(this.cityBlockSize/2) );
    this.meshes.push(groundMesh);

    // storefronts and tramways (skip immediately adjacent to Sky-Docks so approach terrace is never blocked)
    if ( !nearSkyDock && x % ((this.cityBlockSize+this.roadWidth)*2) == 0 && z % ((this.cityBlockSize+this.roadWidth)*2) == 0 ) {
      let mats = ['storefronts','building_02','building_03','building_07'];
      let mat = mats[Math.floor(subtypeNoise*mats.length)];
      if (!mat) mat = 'storefronts';
      var mesh = new Mesh( window.game.assets.getModel('storefronts'), window.game.assets.getMaterial(mat) );
      mesh.position.set( this.x+this.cityBlockSize+this.roadWidth/2, 0, this.z+this.cityBlockSize+this.roadWidth/2);
      this.meshesCollid.push(mesh);
    }

    // Skyway neon signage arches along major arterial corridors (every 6th avenue)
    const cellStep = this.cityBlockSize + this.roadWidth;
    const skywayStep = cellStep * 6;
    const isSkywayX = (this.x % skywayStep === 0);
    const isSkywayZ = (this.z % skywayStep === 0);
    if ((isSkywayX && Math.abs(Math.round(this.z / cellStep)) % 2 === 1) ||
        (isSkywayZ && Math.abs(Math.round(this.x / cellStep)) % 2 === 1)) {
      const district = getDistrictAt(this.x, this.z);
      const { geo, mat } = getSkywayArchAssets(district);
      if (isSkywayX && Math.abs(Math.round(this.z / cellStep)) % 2 === 1) {
        const arch = new Mesh(geo, mat);
        arch.position.set(this.x - this.roadWidth * 0.5, 68, this.z + this.cityBlockSize * 0.5);
        this.meshes.push(arch);
      }
      if (isSkywayZ && Math.abs(Math.round(this.x / cellStep)) % 2 === 1) {
        const arch = new Mesh(geo, mat);
        arch.position.set(this.x + this.cityBlockSize * 0.5, 68, this.z - this.roadWidth * 0.5);
        arch.rotateY(Math.PI / 2);
        this.meshes.push(arch);
      }
    }

    // add meshes to block group & register colliders
    for (var i=0; i<this.meshes.length; i++) {
      this.group.add(this.meshes[i]);
    }
    for (var i=0; i<this.meshesCollid.length; i++) {
      this.group.add(this.meshesCollid[i]);
      window.game.collider.add(this.meshesCollid[i]);
    }
    // Filter updateables to ONLY items that actually animate (skip static Adverts!)
    this.activeUpdaters = this.updateables.filter(u => u.switches !== false);
    this.hasUpdates = this.activeUpdaters.length > 0;

  }
  reactivate() {
    if (!this.group) return;
    if (!this.group.visible) {
      this.group.visible = true;
      for (let i = 0; i < this.meshesCollid.length; i++) {
        window.game.collider.add(this.meshesCollid[i]);
      }
    }
  }
  remove() {
    if (!this.group) return;
    this.group.visible = false;
    for (var i=0; i<this.meshesCollid.length; i++) {
      window.game.collider.remove(this.meshesCollid[i]);
    }
  }
  update() {
    if (!this.hasUpdates || !this.group || !this.group.visible) return;
    for (var i=0; i<this.activeUpdaters.length; i++) {
      this.activeUpdaters[i].update();
    }
  }
}

// building decorations

class Advert {
  constructor(x, y, z, geo, is_tower, allowSwitch = true, parent = null) {

    if (is_tower) {
      this.adsMats = ['ads_large_01','ads_large_02','ads_large_03','ads_large_04','ads_large_05'];
    }
    else {
      this.adsMats = ['ads_01','ads_02','ads_04','ads_03','ads_05'];
    }
    this.matIdx = Math.floor(hashCoord(x, z, 10) * this.adsMats.length);
    let mat = window.game.assets.getMaterial(this.adsMats[this.matIdx]);

    this.mesh = new Mesh( geo, mat );
    this.mesh.position.set(x,y,z);
    (parent || window.game.scene).add( this.mesh );

    this.interval = 350 + hashCoord(x, z, 11) * 700;
    this.counter = hashCoord(x, z, 12) * this.interval;
    // In Sky-Dock neighborhoods, signs stay 100% locked to their canonical billboard forever
    this.switches = allowSwitch && (hashCoord(x, z, 13) < 0.4);

  }
  remove() {
    window.game.scene.remove(this.mesh);
  }
  update(){
    if (this.switches) {
      this.counter++;
      if (this.counter>this.interval) {
        this.counter=0;
        this.matIdx = (this.matIdx + 1) % this.adsMats.length;
        this.mesh.material = window.game.assets.getMaterial(this.adsMats[this.matIdx]);
      }
    }
  }
}

class Topper {
  constructor(x, y, z, parent = null) {

    let topperGeos = [
      'topper_01',
      'topper_02',
      'topper_03',
      'topper_04',
      'topper_05',
      'topper_06',
      'topper_07',
      'topper_08',
      'topper_09',
      'topper_10',
      'topper_11',
      'topper_12'
    ];

    let mats = ['ads_large_01','ads_large_02','ads_large_03','ads_large_04','ads_large_05'];
    let mat = window.game.assets.getMaterial(mats[Math.floor(hashCoord(x, z, 20) * mats.length)]);

    let geo = window.game.assets.getModel(topperGeos[Math.floor(hashCoord(x, z, 21) * topperGeos.length)]);

    this.mesh = new Mesh( geo, mat );
    this.mesh.position.set(x,y,z);
    let s = 0.8 + hashCoord(x, z, 22);
    this.mesh.scale.set(s,s,s);
    (parent || window.game.scene).add( this.mesh );

    const rmag = hashCoord(x, z, 23) * 0.01;
    this.rdir = hashCoord(x, z, 24) <= 0.5 ? rmag : -rmag;

  }
  remove() {
    window.game.scene.remove(this.mesh);
  }
  update(){
    this.mesh.rotation.y = this.mesh.rotation.y+this.rdir;
  }
}

class Smoke {
  constructor(x, y, z, parent = null) {
    let mats = ['smoke_01','smoke_02','smoke_03'];
    let mat = window.game.assets.getMaterial(mats[Math.floor(hashCoord(x, z, 30) * mats.length)]);
    this.mesh = new Mesh( window.game.assets.getModel('smoke'), mat );
    this.mesh.position.set(x,y,z);
    var s = 1 + hashCoord(x, z, 31) * 8;
    var sy = s * (1 + hashCoord(x, z, 32) * 0.5);
    this.mesh.scale.set(s,sy,s);
    (parent || window.game.scene).add( this.mesh );
    this.rstep = hashCoord(x, z, 33) * 7;
  }
  remove() {}
  update(){
    this.rstep+=0.0025;
    this.mesh.lookAt(window.game.player.camera.position);
    this.mesh.rotation.x += Math.cos(this.rstep)*0.25;
  }
}

class Spotlight {
  constructor(x, y, z, parent = null) {
    let mats = ['spotlight_01','spotlight_02','spotlight_03','spotlight_04'];
    let mat = window.game.assets.getMaterial(mats[Math.floor(hashCoord(x, z, 40) * mats.length)]);
    this.mesh = new Mesh( window.game.assets.getModel('spotlight'), mat );
    this.mesh.position.set(x,y,z);
    var s = 10 + hashCoord(x, z, 41) * 10;
    this.mesh.scale.set(s,s,s);
    (parent || window.game.scene).add( this.mesh );
    this.rstep = hashCoord(x, z, 42) * 7;
  }
  remove() {
    window.game.scene.remove(this.mesh);
  }
  update(){
    this.rstep+=0.01;
    this.mesh.lookAt(window.game.player.camera.position);
    this.mesh.rotation.x += Math.cos(this.rstep)*0.4;
  }
}

export { GeneratorItem_CityBlock }