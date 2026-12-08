import {
  Vector2,
  Mesh,
  CylinderGeometry,
  MeshBasicMaterial
} from 'three';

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

    this.cars = [];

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
  constructor(dir, spawn_x, spawn_z) {

    this.dir = dir; // 0, 1, 2, 3

    this.spawn_x = spawn_x;
    this.spawn_z = spawn_z;

    this.x = spawn_x;
    this.z = spawn_z;
    this.alt = 0;
    this.alt_offset = 0;
    this.speed = 1.2;
    this.speed_factor = 1;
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

    // east
    if (this.dir==0) {
      this.v.set(this.speed, 0);
      this.alt = 20;
      this.mesh.rotateY(Math.PI/2);
      this.x -= Math.floor(Math.random()*20)*4;
    }
    // west
    if (this.dir==1) {
      this.v.set(-this.speed, 0);
      this.alt = 60;
      this.mesh.rotateY(-Math.PI/2);
      this.x -= Math.floor(Math.random()*20)*4;
    }
    // north
    if (this.dir==2) {
      this.v.set(0, -this.speed);
      this.alt = 40;
      this.mesh.rotateY(Math.PI);
      this.mesh.position.z = this.mesh.position.z-(Math.random()*2);
      this.z -= Math.floor(Math.random()*20)*4;
    }
    // south
    if (this.dir==3) {
      this.v.set(0, this.speed);
      this.alt = 80;
      this.mesh.position.z = this.mesh.position.z-(Math.random()*2);
      this.z -= Math.floor(Math.random()*20)*4;
    }

    // adjust alt
    if (Math.random()<0.5) this.alt_offset = 200;
    if (Math.random()<0.2) {
      this.alt_offset = 400;
      this.speed_factor = 2;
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