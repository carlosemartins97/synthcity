import {
  DirectionalLight, HemisphereLight, CylinderGeometry, TorusGeometry, MeshStandardMaterial, BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion,
  Scene, SRGBColorSpace, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SHAPES = {
  interceptor: { eye: [0, 0.43, -0.51], span: 1.23, rake: 0.37, reach: 1.32, bottom: -0.13, accent: '#69e4ff', trim: 0x17627a, layout: 'dual' },
  kestrel: { eye: [0, 0.49, -0.48], span: 1.02, rake: 0.53, reach: 1.44, bottom: -0.13, accent: '#6bf0b1', trim: 0x1a6649, layout: 'delta' },
  aegis: { eye: [0, 0.54, -0.64], span: 1.46, rake: 0.24, reach: 1.38, bottom: -0.12, accent: '#ffc989', trim: 0x835732, layout: 'armored' },
  specter: { eye: [0, 0.46, -0.54], span: 1.28, rake: 0.59, reach: 1.41, bottom: -0.14, accent: '#dcb0ff', trim: 0x62428e, layout: 'split' },
  zenith: { eye: [0, 0.53, -0.62], span: 1.39, rake: 0.44, reach: 1.58, bottom: -0.13, accent: '#9edbff', trim: 0x446691, layout: 'wide' }
};

const up = new Vector3(0, 1, 0);

function rail(from, to, width, depth) {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const axis = end.clone().sub(start);
  const beam = new BoxGeometry(width, axis.length(), depth);
  beam.applyQuaternion(new Quaternion().setFromUnitVectors(up, axis.normalize()));
  beam.translate(...start.lerp(end, 0.5).toArray());
  return beam;
}

function buildMesh(parts, material) {
  const geometry = mergeGeometries(parts, false);
  parts.forEach(part => part.dispose());
  return new Mesh(geometry, material);
}

export class SpinnerCockpit {
  constructor() {
    this.root = new Group();
    this.root.visible = false;
    this.root.name = 'Spinner cockpit';
    this.scene = new Scene();
    this.scene.add(this.root);
    this.scene.add(new HemisphereLight(0xd6e6ff, 0x8e6f68, 1.6));
    const light = new DirectionalLight(0xe0eeff, 2.1);
    light.position.set(-3, 4, 2);
    this.root.add(light, light.target);
    this.active = null;
    this.cached = new Map();
    this.eye = new Vector3();
    this.elapsed = 0;
    this.lastReadout = '';
  }

  select(vehicleId) {
    if (this.active) this.active.group.visible = false;
    const shape = SHAPES[vehicleId];
    this.active = null;
    this.lastReadout = '';
    this.elapsed = 0;
    if (!shape) {
      this.root.visible = false;
      return;
    }
    if (!this.cached.has(vehicleId)) this.cached.set(vehicleId, this.build(shape));
    this.active = { shape, group: this.cached.get(vehicleId) };
    this.active.group.visible = true;
    this.eye.fromArray(shape.eye);
  }

  build(shape) {
    if (!this.texture) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 112;
      this.ctx = canvas.getContext('2d');
      this.texture = new CanvasTexture(canvas);
      this.texture.colorSpace = SRGBColorSpace;
      this.displayMaterial = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    }

    const group = new Group();
    const { span, layout, accent } = shape;
    const [ex, ey, ez] = shape.eye;
    // Preserve the original UVs, baked panel markings, upholstery and normal maps.
    // The OBJ loader expands faces, so a draw range can share the stock buffers.
    if (!this.liner) {
      const source = window.game.assets.getModel('spinner');
      this.liner = source.clone();
      const interior = source.groups.find(part => part.materialIndex === 0);
      this.liner.clearGroups();
      this.liner.setDrawRange(interior.start, interior.count);
    }
    const liner = new Mesh(this.liner, window.game.assets.getMaterial('spinner_interior'));
    liner.scale.set(span / 1.22, layout === 'armored' ? 0.92 : 1.04, shape.reach / 1.4);
    liner.position.set(ex, ey, ez);
    group.add(liner);

    const controls = [], bezels = [], accents = [];
    const block = (w,h,d,x,y,z) => new BoxGeometry(w,h,d).translate(x,y,z);
    const cylinder = (r,h,x,y,z) => new CylinderGeometry(r,r,h,16).rotateX(Math.PI/2).translate(x,y,z);
    const ring = (r,t,x,y,z) => new TorusGeometry(r,t,6,32).translate(x,y,z);
    const panel = new Group();
    panel.position.set(ex, ey, ez);
    group.add(panel);
    const z = 0.94;
    const y = -0.34;
    let displayX = 0, displayWidth = 0.77;
    if (layout === 'dual') {
      // Patrol interceptor: twin instrument pods and a cutaway steering yoke.
      for (const side of [-1,1]) {
        bezels.push(cylinder(0.12,0.09,side*0.52,y,z), ring(0.112,0.012,side*0.52,y,z-0.05));
        for (let tick = 0; tick <= 12; tick++) {
          const angle = (tick / 12 * 1.5 - 0.75) * Math.PI;
          const mark = block(0.0035, tick % 3 === 0 ? 0.017 : 0.009, 0.003, 0, 0, 0);
          accents.push(mark.rotateZ(-angle).translate(side*0.52+Math.sin(angle)*0.092,y+Math.cos(angle)*0.092,z-0.054));
        }
        accents.push(rail([side*0.52,y,z-0.056],[side*0.58,y+0.06,z-0.056],0.012,0.014));
        controls.push(rail([side*0.1,-0.48,0.66],[side*0.3,-0.39,0.68],0.054,0.068),
          block(0.066,0.16,0.08,side*0.30,-0.34,0.68));
      }
    } else if (layout === 'delta') {
      // Racing tub: shift lamps, compact cluster and a flat-bottom wheel.
      displayWidth = 0.57;
      controls.push(ring(0.197,0.026,0,-0.463,0.69),block(0.32,0.055,0.045,0,-0.485,0.69));
      bezels.push(block(0.13,0.085,0.05,0,-0.482,0.655));
      for(let i=-3;i<=3;i++) accents.push(block(0.035,0.016,0.018,i*0.045,y+0.086,z));
    } else if (layout === 'armored') {
      // Armored bridge: protected switch banks and grab handles.
      displayX = 0.12;
      for (const side of [-1,1]) {
        controls.push(block(0.19,0.25,0.09,side*0.68,y,z),
          rail([side*0.78,-0.43,0.88],[side*0.78,-0.22,0.94],0.047,0.05));
        for(let i=0;i<3;i++){
          bezels.push(cylinder(0.025,0.053,side*0.68,y-0.067+i*0.067,z-0.06));
          accents.push(block(0.028,0.011,0.01,side*0.63,y-0.067+i*0.067,z-0.049));
        }
      }
    } else if (layout === 'split') {
      // Offset avionics and independent side sticks leave the nose exposed.
      displayX = -0.29;
      displayWidth = 0.66;
      for(const side of [-1,1]){
        controls.push(rail([side*0.55,-0.53,0.72],[side*0.47,-0.31,0.74],0.065,0.08));
        bezels.push(block(0.105,0.075,0.085,side*0.47,-0.31,0.74));
        accents.push(cylinder(0.019,0.012,side*0.47,-0.3,0.69));
      }
    } else {
      // Touring bridge: panoramic binnacle with polished concentric selectors.
      displayWidth = 1.02;
      for(const side of [-1,1]){
        bezels.push(cylinder(0.09,0.055,side*0.62,y,z));
        accents.push(ring(0.069,0.007,side*0.62,y,z-0.035));
        controls.push(rail([side*0.09,-0.46,0.67],[side*0.38,-0.38,0.72],0.046,0.064));
      }
    }
    controls.push(block(displayWidth+0.055,0.18,0.08,displayX,y,z+0.055));
    bezels.push(block(displayWidth+0.075,0.025,0.12,displayX,y+0.092,z+0.035));
    const finish = (color,metalness,roughness) => new MeshStandardMaterial({color,metalness,roughness});
    panel.add(buildMesh(controls,finish(0x232a30,0.2,0.68)),
      buildMesh(bezels,finish(shape.trim,0.45,0.37)),
      buildMesh(accents,new MeshBasicMaterial({color:accent})));
    const display = new Mesh(new PlaneGeometry(displayWidth,0.145),this.displayMaterial);
    display.position.set(displayX,y,z+0.009);
    display.rotation.y = Math.PI;
    panel.add(display);
    this.root.add(group);
    return group;
  }

  render(renderer, camera) {
    if (!this.root.visible) return;
    // Draw the instruments after the city bloom so the text stays legible.
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.clearDepth();
      renderer.render(this.scene, camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  update(player, elapsed) {
    this.root.position.copy(player.body.position);
    this.root.rotation.set(-player.car_pitch, player.car_dir, 0, 'YXZ');
    this.elapsed += elapsed;
    if (this.elapsed < 0.125 && this.lastReadout) return;
    this.elapsed = 0;

    const speed = Math.round(player.velocity.length() * 100);
    const altitude = Math.round(player.body.position.y);
    const hull = Math.round(player.hull);
    const turbo = Math.round(player.turbo / player.turboMax * 100);
    const mode = player.hullCritical ? 'CASCO CRÍTICO' : player.turboCooldown ? 'RECARREGANDO'
      : player.turboActive ? 'TURBO ATIVO' : player.autopilot ? 'PILOTO AUTO' : 'VOO MANUAL';
    const signature = [speed, altitude, hull, turbo, mode].join('|');
    if (signature === this.lastReadout) return;
    this.lastReadout = signature;
    this.draw(player.vehicle.name.toUpperCase(), speed, altitude, hull, turbo, mode);
  }

  draw(name, speed, altitude, hull, turbo, mode) {
    const ctx = this.ctx;
    const { accent, layout } = this.active.shape;
    ctx.fillStyle = '#081019';
    ctx.fillRect(0, 0, 640, 112);
    ctx.fillStyle = '#182739';
    ctx.fillRect(0, 0, 640, 25);
    ctx.fillStyle = accent;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(name, 14, 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = hull <= 15 ? '#ff848a' : accent;
    ctx.fillText(mode, 626, 18);

    // Different instrument hierarchies suit pursuit, racing, freight and touring.
    if (layout === 'delta' || layout === 'split' || layout === 'wide') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#edfaff';
      ctx.font = 'bold 52px monospace';
      ctx.fillText(String(speed), 16, 82);
      ctx.font = '13px monospace';
      ctx.fillText('VELOCIDADE', 17, 103);
      const metrics = [['ALT', altitude + ' m'], ['CASCO', hull + '%'], ['TURBO', turbo + '%']];
      metrics.forEach(([label,value],i) => {
        const x = 190 + i*148;
        ctx.fillStyle = accent;
        ctx.fillText(label, x, 49);
        ctx.font = 'bold 25px monospace';
        ctx.fillStyle = '#edfaff';
        ctx.fillText(value, x, 81);
        ctx.font = '13px monospace';
        if (layout === 'delta') {
          for (let j=0; j<9; j++) {
            ctx.fillStyle = j < (i === 1 ? hull : i === 2 ? turbo : altitude) / 100 * 9 ? accent : '#253842';
            ctx.fillRect(x+j*11,91,8,6);
          }
        } else if (layout === 'wide') {
          ctx.fillStyle = '#49626d';
          ctx.fillRect(x-13,37,1,63);
        } else {
          ctx.strokeStyle = accent;
          ctx.beginPath();
          ctx.moveTo(x,97);
          ctx.lineTo(x+78,97);
          ctx.lineTo(x+86,89);
          ctx.stroke();
        }
      });
      this.texture.needsUpdate = true;
      return;
    }
    const gauges = [['VELOCIDADE', String(speed)], ['ALTITUDE', altitude + ' m'], ['CASCO', hull + '%'], ['TURBO', turbo + '%']];
    if (layout === 'armored') gauges.unshift(gauges.splice(2,1)[0]);
    for (const [index, [label, value]] of gauges.entries()) {
      const left = index * 160 + 13;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a8bdcc';
      ctx.font = '14px monospace';
      ctx.fillText(label, left, 44);
      ctx.fillStyle = label === 'CASCO' && hull <= 15 ? '#ff848a' : '#e2f4fa';
      ctx.font = 'bold 30px monospace';
      ctx.fillText(value, left, 77);
      if (label === 'CASCO' || label === 'TURBO') {
        ctx.fillStyle = '#263547';
        ctx.fillRect(left, 91, 123, 6);
        ctx.fillStyle = label === 'CASCO' && hull <= 15 ? '#ff848a' : accent;
        ctx.fillRect(left, 91, 123 * (label === 'CASCO' ? hull : turbo) / 100, 6);
      }
    }
    this.texture.needsUpdate = true;
  }
}
