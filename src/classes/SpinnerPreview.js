import {
  AmbientLight, Box3, Color, DirectionalLight, GridHelper, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget
} from 'three';

export class SpinnerPreview {
  constructor(canvas, player) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.player = player;
    this.target = null;
  }

  init() {
    if (!this.ctx) return false;
    const { width, height } = this.canvas;
    this.target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace });
    this.pixels = new Uint8Array(width * height * 4);
    this.frame = this.ctx.createImageData(width, height);

    this.scene = new Scene();
    this.scene.background = new Color(0x090f22);
    const camera = new PerspectiveCamera(32, width / height, 0.1, 100);
    const stock = this.player.getSpinnerModel('courier');
    const materials = [stock.materials[0], stock.materials[1].clone()];
    this.skin = materials[1];
    const model = new Mesh(stock.body, materials);
    this.fittings = new Mesh(stock.fittings, stock.fittingMaterial);
    model.add(this.fittings);
    this.model = model;
    this.scene.add(model);

    const windows = new Mesh(
      stock.canopy,
      new MeshBasicMaterial({ color: 0x344767, transparent: true, opacity: 0.70 })
    );
    model.add(windows);
    this.windows = windows;
    this.neon = this.player.thrusterMat.clone();
    this.neon.opacity = 0.95;
    this.trails = [this.player.thrusterLeft, this.player.thrusterRight].map(source => {
      const trail = new Mesh(source.geometry, this.neon);
      trail.scale.set(1.5, 1.5, 2.3);
      model.add(trail);
      return trail;
    });

    const key = new DirectionalLight(0xffd5f5, 2.35);
    key.position.set(-6, 9, 4);
    const rim = new DirectionalLight(0x69eaff, 1.8);
    rim.position.set(5, 2, -7);
    const floorGrid = new GridHelper(16, 16, 0x665576, 0x374461);
    floorGrid.position.y = -1.16;
    this.scene.add(new AmbientLight(0xb3bce8, 1.3), key, rim, floorGrid);

    this.key = key;
    this.rim = rim;
    this.camera = camera;
    this.center = new Vector3();
    return true;
  }

  render({ neon, skin }, vehicleId, view) {
    if (!this.target && !this.init()) return;
    if (vehicleId !== this.vehicleId) {
      const variant = this.player.getSpinnerModel(vehicleId);
      this.skin.map = variant.materials[1].map;
      this.skin.needsUpdate = true;
      this.model.material[0] = variant.materials[0];
      this.model.geometry = variant.body;
      this.windows.geometry = variant.canopy;
      this.fittings.geometry = variant.fittings;
      this.fittings.material = variant.fittingMaterial;
      this.trails.forEach((trail, index) => trail.position.fromArray(variant.thrusters[index]));
      new Box3().setFromObject(this.model).getCenter(this.center);
      this.vehicleId = vehicleId;
    }
    this.skin.color.setHex(skin.paint);
    this.skin.shininess = skin.gloss;
    this.neon.color.setHex(view.night ? neon.boost : neon.cruise);
    this.scene.background.setHex(view.night ? 0x08091a : 0x131c2c);
    this.key.intensity = view.night ? 0.95 : 2.35;
    this.rim.intensity = view.night ? 2.4 : 1.8;

    const radius = view.distance * Math.cos(view.pitch);
    this.camera.position.set(radius * Math.sin(view.yaw), view.distance * Math.sin(view.pitch), radius * Math.cos(view.yaw));
    this.camera.position.add(this.center);
    this.camera.lookAt(this.center);
    const { renderer } = this.player;
    const previousTarget = renderer.getRenderTarget();
    const { width, height } = this.canvas;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, width, height, this.pixels);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }

    // Render-target rows are bottom-up, while Canvas2D rows start at the top.
    const stride = width * 4;
    for (let row = 0; row < height; row++) {
      const offset = (height - row - 1) * stride;
      this.frame.data.set(this.pixels.subarray(offset, offset + stride), row * stride);
    }
    this.ctx.putImageData(this.frame, 0, 0);
  }
}
