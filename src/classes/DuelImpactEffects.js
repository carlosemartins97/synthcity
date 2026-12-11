import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh,
  MeshBasicMaterial, Points, RingGeometry, ShaderMaterial
} from 'three';

const MAX_PARTICLES = 38;
const RING = new RingGeometry(0.84, 1, 22);

const vertexShader = /* glsl */ `
  attribute float particleSize;
  attribute float opacity;
  attribute float solid;
  attribute vec3 tint;
  varying float vOpacity;
  varying float vSolid;
  varying vec3 vTint;

  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(particleSize * 570.0 / max(10.0, -view.z), 1.0, 100.0);
    vOpacity = opacity;
    vSolid = solid;
    vTint = tint;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vOpacity;
  varying float vSolid;
  varying vec3 vTint;

  void main() {
    vec2 uv = abs(gl_PointCoord * 2.0 - 1.0);
    float radial = length(uv);
    float softEdge = 1.0 - smoothstep(0.12, 1.0, radial);
    float shard = 1.0 - smoothstep(0.53, 0.96, uv.x + uv.y);
    float alpha = mix(softEdge * softEdge, shard, vSolid) * vOpacity;
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(vTint, alpha);
    #include <colorspace_fragment>
  }
`;

const TYPES = {
  flash: { tint: [1, 0.82, 0.43], solid: 0, opacity: 0.98, gravity: 0 },
  spark: { tint: [1, 0.55, 0.13], solid: 1, opacity: 0.95, gravity: 12 },
  debris: { tint: [0.36, 0.14, 0.06], solid: 1, opacity: 0.9, gravity: 24 },
  smoke: { tint: [0.19, 0.17, 0.18], solid: 0, opacity: 0.58, gravity: 0 }
};

export class DuelImpactEffects {
  constructor(scene) {
    this.geometry = new BufferGeometry();
    const attribute = (name, size) => {
      const buffer = new Float32Array(MAX_PARTICLES * size);
      this.geometry.setAttribute(name, new BufferAttribute(buffer, size).setUsage(DynamicDrawUsage));
      return buffer;
    };
    this.positions = attribute('position', 3);
    this.sizes = attribute('particleSize', 1);
    this.opacity = attribute('opacity', 1);
    this.solid = attribute('solid', 1);
    this.tint = attribute('tint', 3);
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({}));
    this.points = new Points(this.geometry, new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);

    this.ring = new Mesh(RING, new MeshBasicMaterial({
      color: 0xffb664, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, toneMapped: false
    }));
    this.ring.visible = false;
    scene.add(this.ring);
    this.count = 0;
    this.age = 0;
  }

  clear() {
    this.count = 0;
    this.points.visible = false;
    this.ring.visible = false;
  }

  emit(type, lifetime, initialSize, finalSize, vx, vy, vz, delay = 0) {
    const index = this.count++;
    const p = this.particles[index];
    p.type = type;
    p.lifetime = lifetime;
    p.initialSize = initialSize;
    p.finalSize = finalSize;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.delay = delay;
    this.tint.set(type.tint, index * 3);
    this.solid[index] = type.solid;
  }

  burst(origin, velocity, direction, destroyed, light) {
    this.count = 0;
    this.age = 0;
    this.points.position.copy(origin);
    this.ring.position.copy(origin);
    this.driftX = velocity.x * 0.33;
    this.driftY = velocity.y * 0.33;
    this.driftZ = velocity.z * 0.33;
    this.ringDuration = destroyed ? 0.4 : 0;
    this.emit(TYPES.flash, destroyed ? 0.19 : 0.12, destroyed ? 6 : 2.6, destroyed ? 16 : 4.8, 0, 0, 0);

    const sparkCount = destroyed ? (light ? 12 : 20) : (light ? 6 : 10);
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (destroyed ? 12 : 6) + Math.random() * (destroyed ? 26 : 13);
      const kick = destroyed ? 0 : -5;
      this.emit(TYPES.spark, 0.18 + Math.random() * (destroyed ? 0.66 : 0.17),
        0.25 + Math.random() * 0.35, 0.08,
        Math.cos(angle) * speed + direction.x * kick, (Math.random() - 0.3) * speed, Math.sin(angle) * speed + direction.z * kick);
    }

    if (destroyed) {
      const debrisCount = light ? 5 : 9;
      const smokeCount = light ? 3 : 8;
      for (let i = 0; i < debrisCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 6 + Math.random() * 13;
        this.emit(TYPES.debris, 0.72 + Math.random() * 0.34, 0.7 + Math.random() * 0.5,
          0.4, Math.cos(angle) * speed, 3 + Math.random() * 9, Math.sin(angle) * speed);
      }
      for (let i = 0; i < smokeCount; i++) {
        this.emit(TYPES.smoke, 0.78 + Math.random() * 0.32, 3.5, 12,
          (Math.random() - 0.5) * 12, 2.5 + Math.random() * 5,
          (Math.random() - 0.5) * 12, i * 0.036);
      }
    }

    this.geometry.setDrawRange(0, this.count);
    this.geometry.attributes.tint.needsUpdate = true;
    this.geometry.attributes.solid.needsUpdate = true;
    this.ring.visible = false;
    this.ring.material.opacity = 0;
    this.advance(0);
  }

  advance(dt, camera) {
    if (this.count === 0) return;
    this.age += dt;
    let alive = false;

    for (let i = 0; i < this.count; i++) {
      const particle = this.particles[i];
      const t = this.age - particle.delay;
      const progress = t / particle.lifetime;
      this.opacity[i] = 0;
      if (progress >= 1) continue;
      alive = true;
      if (t < 0) continue;

      const j = i * 3;
      this.positions[j] = particle.vx * t + this.driftX * this.age;
      this.positions[j + 1] = particle.vy * t + this.driftY * this.age - particle.type.gravity * t * t * 0.5;
      this.positions[j + 2] = particle.vz * t + this.driftZ * this.age;
      this.sizes[i] = particle.initialSize + (particle.finalSize - particle.initialSize) * progress;
      const fade = 1 - progress;
      this.opacity[i] = particle.type.opacity * (particle.type === TYPES.smoke ? fade * Math.min(1, t * 16) : fade * fade);
    }

    this.points.visible = alive;
    if (!alive) {
      this.clear();
      return;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.particleSize.needsUpdate = true;
    this.geometry.attributes.opacity.needsUpdate = true;

    this.ring.visible = !!camera && this.age < this.ringDuration;
    if (this.ring.visible) {
      const fade = 1 - this.age / this.ringDuration;
      this.ring.quaternion.copy(camera.quaternion);
      this.ring.scale.setScalar(2.8 + 28 * this.age);
      this.ring.material.opacity = 0.62 * fade * fade;
    }
  }
}
