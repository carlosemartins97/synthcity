import {
  Vector2,
  Vector3,
  Quaternion,
  Matrix4,
  Mesh,
  InstancedMesh,
  DynamicDrawUsage,
  CylinderGeometry,
  MeshBasicMaterial
} from 'three';

import {
  isBlockInsideCity,
  isBoulevardBlock,
  isBoulevardX,
  isBoulevardZ
} from '../data/districts.js';

// Global 2-draw-call InstancedMesh pool for all traffic tail & head light streaks!
// Replaces ~600-900 individual transparent Mesh draw calls with just 2 instanced draw calls.
const MAX_TRAFFIC_STREAKS = 640;
let streakPool = null;

function getTrafficStreakPool() {
  if (streakPool && streakPool.scene === window.game.scene) {
    return streakPool;
  }

  const tailGeo = new CylinderGeometry(0.14, 0.02, 18, 5, 1, true);
  tailGeo.rotateX(Math.PI / 2);
  const headGeo = new CylinderGeometry(0.10, 0.01, 7, 5, 1, true);
  headGeo.rotateX(Math.PI / 2);

  const tailMat = new MeshBasicMaterial({
    color: 0xff1e4d,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  const headMat = new MeshBasicMaterial({
    color: 0xc8f6ff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });

  const tailInst = new InstancedMesh(tailGeo, tailMat, MAX_TRAFFIC_STREAKS);
  const headInst = new InstancedMesh(headGeo, headMat, MAX_TRAFFIC_STREAKS);
  tailInst.instanceMatrix.setUsage(DynamicDrawUsage);
  headInst.instanceMatrix.setUsage(DynamicDrawUsage);
  tailInst.frustumCulled = false;
  headInst.frustumCulled = false;

  const zeroMat = new Matrix4().makeScale(0, 0, 0);
  const freeSlots = [];
  for (let i = MAX_TRAFFIC_STREAKS - 1; i >= 0; i--) {
    tailInst.setMatrixAt(i, zeroMat);
    headInst.setMatrixAt(i, zeroMat);
    freeSlots.push(i);
  }
  tailInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;

  window.game.scene.add(tailInst);
  window.game.scene.add(headInst);

  const yAxis = new Vector3(0, 1, 0);
  const tmpPos = new Vector3();
  const tmpQuat = new Quaternion();
  const tmpScale = new Vector3(1, 1, 1);
  const tmpMat = new Matrix4();

  streakPool = {
    scene: window.game.scene,
    tailInst,
    headInst,
    freeSlots,
    zeroMat,
    alloc() {
      return this.freeSlots.length > 0 ? this.freeSlots.pop() : -1;
    },
    free(slot) {
      if (slot < 0) return;
      this.tailInst.setMatrixAt(slot, this.zeroMat);
      this.headInst.setMatrixAt(slot, this.zeroMat);
      this.tailInst.instanceMatrix.needsUpdate = true;
      this.headInst.instanceMatrix.needsUpdate = true;
      this.freeSlots.push(slot);
    },
    updateSlot(slot, x, y, z, yaw, sinY, cosY) {
      if (slot < 0) return;
      tmpQuat.setFromAxisAngle(yAxis, yaw);

      tmpPos.set(x - sinY * 10.5, y, z - cosY * 10.5);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      this.tailInst.setMatrixAt(slot, tmpMat);

      tmpPos.set(x + sinY * 5.2, y, z + cosY * 5.2);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      this.headInst.setMatrixAt(slot, tmpMat);

      this.tailInst.instanceMatrix.needsUpdate = true;
      this.headInst.instanceMatrix.needsUpdate = true;
    }
  };
  return streakPool;
}

class GeneratorItem_Traffic {
  constructor(x, z) {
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

    // Grand Express Boulevard: organized 2-way multi-lane rivers of flying cars
    if (isBoulevardBlock(gx, gz)) {
      const centerX = this.x + this.cityBlockSize * 0.5;
      const centerZ = this.z + this.cityBlockSize * 0.5;
      const nsAlts = [34, 52, 72];
      const ewAlts = [42, 62, 82];

      if (isBoulevardX(gx)) {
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
    for (let j = 0; j < 3; j++) {
      const count = Math.floor(Math.random() * 3);
      for (let k = 0; k < count; k++) {
        this.cars.push(new Car(j, this.x - this.roadWidth / 2, this.z - this.roadWidth / 2));
      }
    }
  }

  remove() {
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].remove();
    }
  }

  update() {
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].update();
    }
  }
}

const CAR_GEOS = ['car_01', 'car_02', 'car_03', 'car_04', 'car_05', 'car_06', 'car_07', 'car_08'];

class Car {
  constructor(dir, spawn_x, spawn_z, opts = null) {
    this.dir = dir; // 0 (+X), 1 (-X), 2 (-Z), 3 (+Z)
    this.x = spawn_x;
    this.z = spawn_z;
    this.alt = (opts && opts.alt !== undefined) ? opts.alt : 0;
    this.alt_offset = 0;
    this.speed = (opts && opts.speed !== undefined) ? opts.speed : 1.2;
    this.speed_factor = 1;
    this.isExpress = !!(opts && opts.isExpress);
    this.v = new Vector2();

    // Pre-roll turnaround distance squared so update() uses zero sqrt and zero Math.random()!
    const maxDist = 1000 + Math.random() * 500;
    this.maxDistSq = maxDist * maxDist;

    const geo = window.game.assets.getModel(CAR_GEOS[Math.floor(Math.random() * 8)]);
    const mat = window.game.assets.getMaterial('cars');

    this.mesh = new Mesh(geo, mat);
    this.yaw = 0;

    if (this.dir === 0) {
      this.v.set(this.speed, 0);
      if (!this.isExpress) {
        this.alt = 20;
        this.x -= Math.floor(Math.random() * 20) * 4;
      }
      this.yaw = Math.PI / 2;
    } else if (this.dir === 1) {
      this.v.set(-this.speed, 0);
      if (!this.isExpress) {
        this.alt = 60;
        this.x -= Math.floor(Math.random() * 20) * 4;
      }
      this.yaw = -Math.PI / 2;
    } else if (this.dir === 2) {
      this.v.set(0, -this.speed);
      if (!this.isExpress) {
        this.alt = 40;
        this.z -= Math.floor(Math.random() * 20) * 4;
      }
      this.yaw = Math.PI;
    } else if (this.dir === 3) {
      this.v.set(0, this.speed);
      if (!this.isExpress) {
        this.alt = 80;
        this.z -= Math.floor(Math.random() * 20) * 4;
      }
      this.yaw = 0;
    }

    if (!this.isExpress) {
      if (Math.random() < 0.5) this.alt_offset = 200;
      if (Math.random() < 0.2) {
        this.alt_offset = 400;
        this.speed_factor = 2;
      }
    }

    this.sinY = Math.sin(this.yaw);
    this.cosY = Math.cos(this.yaw);
    this.y = this.alt + this.alt_offset;

    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.yaw;
    window.game.scene.add(this.mesh);

    this.pool = getTrafficStreakPool();
    this.streakSlot = this.pool.alloc();
    this.pool.updateSlot(this.streakSlot, this.x, this.y, this.z, this.yaw, this.sinY, this.cosY);
  }

  remove() {
    if (this.pool && this.streakSlot >= 0) {
      this.pool.free(this.streakSlot);
      this.streakSlot = -1;
    }
    if (this.mesh) {
      window.game.scene.remove(this.mesh);
    }
  }

  update() {
    if (!this.mesh) return;

    this.x += this.v.x * this.speed_factor;
    this.z += this.v.y * this.speed_factor;
    this.mesh.position.set(this.x, this.y, this.z);

    const pPos = window.game.player.body.position;
    const dx = this.x - pPos.x;
    const dz = this.z - pPos.z;
    if (dx * dx + dz * dz > this.maxDistSq) {
      this.v.multiplyScalar(-1);
      this.yaw += Math.PI;
      this.sinY = -this.sinY;
      this.cosY = -this.cosY;
      this.mesh.rotation.y = this.yaw;
    }

    this.pool.updateSlot(this.streakSlot, this.x, this.y, this.z, this.yaw, this.sinY, this.cosY);
  }
}

export { GeneratorItem_Traffic };
