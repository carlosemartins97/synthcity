import {
  Vector2,
  Mesh,
  CylinderGeometry,
  MeshBasicMaterial
} from 'three';

import {
  isBlockInsideCity,
  isBoulevardBlock,
  isBoulevardX,
  isBoulevardZ
} from '../data/districts.js';

// Shared lightweight geometries/materials for Blade Runner rivers-of-light traffic trails
let sharedTailGeo = null;
let sharedHeadGeo = null;
let sharedTailMat = null;
let sharedHeadMat = null;

function ensureTrafficTrailAssets() {
  if (sharedTailGeo) return;
  sharedTailGeo = new CylinderGeometry(0.14, 0.02, 18, 5, 1, true);
  sharedTailGeo.rotateX(Math.PI / 2);
  sharedHeadGeo = new CylinderGeometry(0.10, 0.01, 7, 5, 1, true);
  sharedHeadGeo.rotateX(Math.PI / 2);

  sharedTailMat = new MeshBasicMaterial({
    color: 0xff1e4d,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  sharedHeadMat = new MeshBasicMaterial({
    color: 0xc8f6ff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });
}

class GeneratorItem_Traffic {
  constructor(x,z) {

    this.x = x;
    this.z = z;

    this.roadWidth = window.game.roadWidth;
    this.cityBlockSize = window.game.cityBlockSize;
    const cellSize = this.cityBlockSize + this.roadWidth;
    const gx = Math.round(this.x / cellSize);
    const gz = Math.round(this.z / cellSize);

    this.cars = [];

    if (!isBlockInsideCity(gx, gz)) {
      return;
    }

    // Grand Express Boulevard: organized 2-way multi-lane rivers of flying cars!
    if (isBoulevardBlock(gx, gz)) {
      const centerX = this.x + this.cityBlockSize * 0.5;
      const centerZ = this.z + this.cityBlockSize * 0.5;
      const nsAlts = [34, 52, 72];
      const ewAlts = [42, 62, 82];

      if (isBoulevardX(gx)) {
        // Northbound (+Z, dir 3) on right side, Southbound (-Z, dir 2) on left side
        const laneOffsets = [20, 38];
        for (let l = 0; l < laneOffsets.length; l++) {
          const alt = nsAlts[(l + Math.abs(gz)) % nsAlts.length];
          this.cars.push(new Car(3, centerX - laneOffsets[l], centerZ + (Math.random() - 0.5) * 90, {
            alt,
            speed: 2.1 + l * 0.45,
            isExpress: true
          }));
          this.cars.push(new Car(2, centerX + laneOffsets[l], centerZ + (Math.random() - 0.5) * 90, {
            alt,
            speed: 2.1 + l * 0.45,
            isExpress: true
          }));
        }
      }

      if (isBoulevardZ(gz)) {
        // Eastbound (-X, dir 1) & Westbound (+X, dir 0) in opposing parallel lanes
        const laneOffsets = [20, 38];
        for (let l = 0; l < laneOffsets.length; l++) {
          const alt = ewAlts[(l + Math.abs(gx)) % ewAlts.length];
          this.cars.push(new Car(0, centerX + (Math.random() - 0.5) * 90, centerZ - laneOffsets[l], {
            alt,
            speed: 2.1 + l * 0.45,
            isExpress: true
          }));
          this.cars.push(new Car(1, centerX + (Math.random() - 0.5) * 90, centerZ + laneOffsets[l], {
            alt,
            speed: 2.1 + l * 0.45,
            isExpress: true
          }));
        }
      }
      return;
    }

    // Standard secondary avenue traffic
    for (let j=0; j<3; j++) {
      for (let k=0; k<(Math.floor(Math.random()*3)); k++) 
        this.cars.push( new Car(j, this.x-this.roadWidth/2, this.z-this.roadWidth/2) );
    }

  }
  remove() {
    for (var i=0; i<this.cars.length; i++) {
      this.cars[i].remove();
    }
  }
  update() {
    for (var i=0; i<this.cars.length; i++) {
      this.cars[i].update();
    }
  }
}

class Car {
  constructor(dir, spawn_x, spawn_z, opts = null) {

    this.dir = dir; // 0 (+X), 1 (-X), 2 (-Z), 3 (+Z)

    this.spawn_x = spawn_x;
    this.spawn_z = spawn_z;

    this.x = spawn_x;
    this.z = spawn_z;
    this.alt = (opts && opts.alt !== undefined) ? opts.alt : 0;
    this.alt_offset = 0;
    this.speed = (opts && opts.speed !== undefined) ? opts.speed : 1.2;
    this.speed_factor = 1;
    this.isExpress = !!(opts && opts.isExpress);
    this.v = new Vector2();

    // create mesh

    let carGeos = ['car_01','car_02','car_03','car_04','car_05','car_06','car_07','car_08'];
    let geo = window.game.assets.getModel(carGeos[Math.floor(Math.random()*8)]);
    let mat = window.game.assets.getMaterial('cars');

    this.mesh = new Mesh( geo, mat );
    this.mesh.position.set(this.spawn_x, this.alt, this.spawn_z);

    // Attach neon red tail-light streak & cyan/white headlight streak
    ensureTrafficTrailAssets();
    const tailStreak = new Mesh(sharedTailGeo, sharedTailMat);
    tailStreak.position.set(0, 0, -10.5);
    this.mesh.add(tailStreak);

    const headStreak = new Mesh(sharedHeadGeo, sharedHeadMat);
    headStreak.position.set(0, 0, 5.2);
    this.mesh.add(headStreak);

    window.game.scene.add( this.mesh );

    // +X (west on map)
    if (this.dir==0) {
      this.v.set(this.speed, 0);
      if (!this.isExpress) {
        this.alt = 20;
        this.x -= Math.floor(Math.random()*20)*4;
      }
      this.mesh.rotateY(Math.PI/2);
    }
    // -X (east on map)
    if (this.dir==1) {
      this.v.set(-this.speed, 0);
      if (!this.isExpress) {
        this.alt = 60;
        this.x -= Math.floor(Math.random()*20)*4;
      }
      this.mesh.rotateY(-Math.PI/2);
    }
    // -Z (south on map)
    if (this.dir==2) {
      this.v.set(0, -this.speed);
      if (!this.isExpress) {
        this.alt = 40;
        this.mesh.position.z = this.mesh.position.z-(Math.random()*2);
        this.z -= Math.floor(Math.random()*20)*4;
      }
      this.mesh.rotateY(Math.PI);
    }
    // +Z (north on map)
    if (this.dir==3) {
      this.v.set(0, this.speed);
      if (!this.isExpress) {
        this.alt = 80;
        this.mesh.position.z = this.mesh.position.z-(Math.random()*2);
        this.z -= Math.floor(Math.random()*20)*4;
      }
    }

    // adjust alt (only for secondary traffic; express lanes stay on clean layered decks)
    if (!this.isExpress) {
      if (Math.random()<0.5) this.alt_offset = 200;
      if (Math.random()<0.2) {
        this.alt_offset = 400;
        this.speed_factor = 2;
      }
    }

  }
  remove() {
    window.game.scene.remove(this.mesh);
  }
  update(){

    if (this.mesh!=null) {

      this.x += this.v.x * this.speed_factor;
      this.z += this.v.y * this.speed_factor;

      this.mesh.position.set(this.x, this.alt+this.alt_offset, this.z);

      // destroy
      if (this.mesh.position.distanceTo(window.game.player.body.position) > (1000+Math.random()*500)) {
        // remove
        // if (this.mesh) {
        //   scene.remove(this.mesh);
        //   this.mesh = null;
        // }
        // reverse direction and flip mesh so red tail trails always stay behind
        this.v.multiplyScalar(-1);
        this.mesh.rotateY(Math.PI);
      }

    }
  }
}

export { GeneratorItem_Traffic }