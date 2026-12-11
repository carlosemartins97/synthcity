import {
  Raycaster,
  Object3D,
  Matrix4,
  Vector2,
  Vector3,
  Sphere,
  MeshBasicMaterial
} from 'three';

class Collider {

  constructor() {

    this.enabled = false;

    this.debug = false;

    this.meshes = [];

    this.rayCaster = new Raycaster();
    this.rayCaster.firstHitOnly = true;
    this.rayHits = [];

    // distance optimization

    this.maxDist = 600;
    this.updateDist = 160;

    this.meshesInRange = [];
    this.vectorFromPrev = null;
    
    this.vectorFrom = new Vector2();
    this.vectorTo = new Vector2();

    // Pre-allocated temporaries for zero-GC collision checks every frame
    this._tempObj = new Object3D();
    this._tempMatrix = new Matrix4();
    this._tempSphere = new Sphere();
    this._zeroCenter = new Vector3(0, 0, 0);

  }

  add(mesh) {
    if (mesh._colliderIdx !== undefined && mesh._colliderIdx >= 0) return;
    mesh._colliderIdx = this.meshes.length;
    this.meshes.push(mesh);
    this._dirtyRange = true;
  }

  remove(uuidOrMesh) {
    let index = -1;
    if (typeof uuidOrMesh === 'object' && uuidOrMesh !== null) {
      index = uuidOrMesh._colliderIdx !== undefined ? uuidOrMesh._colliderIdx : -1;
    } else {
      index = this.meshes.findIndex(e => e.uuid === uuidOrMesh);
    }
    if (index < 0 || index >= this.meshes.length) return;

    const removed = this.meshes[index];
    const last = this.meshes.pop();
    if (index < this.meshes.length) {
      this.meshes[index] = last;
      last._colliderIdx = index;
    }
    removed._colliderIdx = -1;
    this._dirtyRange = true;
  }

  intersectsSphere(pos, rad) {

    if (!this.enabled) return false;

    this.updateMeshesInRange(pos);

    this._tempObj.position.set(pos.x, pos.y, pos.z);
    this._tempObj.updateMatrixWorld();

    for (let i = 0; i < this.meshesInRange.length; i++) {
      this._tempMatrix.copy(this.meshesInRange[i].matrixWorld).invert().multiply(this._tempObj.matrixWorld);
      this._tempSphere.center.copy(this._zeroCenter);
      this._tempSphere.radius = rad;
      this._tempSphere.applyMatrix4(this._tempMatrix);
      if (this.meshesInRange[i].geometry.boundsTree.intersectsSphere(this._tempSphere)) {
        return true;
      }
    }

    return false;

  }

  raycastFirst(origin, dir, maxDistance = Infinity) {

    if (!this.enabled) return null;

    // update meshes
    this.updateMeshesInRange(origin);

    this.rayCaster.set(origin, dir);
    this.rayCaster.far = maxDistance;
    this.rayCaster.intersectObjects(this.meshesInRange, false, this.rayHits);
    const first = this.rayHits[0] ?? null;
    this.rayHits.length = 0;
    return first;

	}

  updateMeshesInRange(pos) {

    // determine whether to update meshesInRange
    let updateMeshesInRange = !!this._dirtyRange;
    if (this.vectorFromPrev===null) {
      this.vectorFromPrev = new Vector2(pos.x, pos.z);
      updateMeshesInRange = true;
    }
    else {
      if (Math.round(pos.x/this.updateDist)*this.updateDist != Math.round(this.vectorFromPrev.x/this.updateDist)*this.updateDist ||
          Math.round(pos.z/this.updateDist)*this.updateDist != Math.round(this.vectorFromPrev.y/this.updateDist)*this.updateDist)
      {
        this.vectorFromPrev.set(pos.x, pos.z);
        updateMeshesInRange = true;
      }
    }

    // update meshesInRange using squared distance (zero sqrt overhead)
    if (updateMeshesInRange) {
      this._dirtyRange = false;
      this.meshesInRange = [];
      const maxDistSq = this.maxDist * this.maxDist;
      for (let i = 0; i < this.meshes.length; i++) {
        const dx = pos.x - this.meshes[i].position.x;
        const dz = pos.z - this.meshes[i].position.z;
        if (dx * dx + dz * dz < maxDistSq) {
          this.meshesInRange.push(this.meshes[i]);
        }
      }
    }

  }

}

export { Collider }
