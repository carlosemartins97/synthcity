// Incremental, stutter-free spatial grid generator
// Supports synchronous initial boot fill + amortized max_spawns_per_frame streaming while moving!

class Generator {

  constructor(options) {
    const defaults = {
      camera: false,
      cell_size: 1,
      cell_count: 10,
      max_spawns_per_frame: 4,
      debug: false,
      spawn_obj: false
    };

    this.camera = options.camera || defaults.camera;
    this.cell_size = options.cell_size || defaults.cell_size;
    this.cell_count = options.cell_count || defaults.cell_count;
    this.max_spawns_per_frame = options.max_spawns_per_frame || defaults.max_spawns_per_frame;
    this.debug = options.debug || defaults.debug;
    this.noise = options.noise || false;
    this.noise_scale = options.noise_scale || false;
    this.spawn_obj = options.spawn_obj || defaults.spawn_obj;

    this.rad = Math.ceil(this.cell_count / 2);
    this.radSq = this.rad * this.rad;
    this.halfSpan = Math.floor((this.cell_count * this.cell_size) / 2);

    this.x = Math.floor(this.camera.position.x / this.cell_size);
    this.z = Math.floor(this.camera.position.z / this.cell_size);
    this.px = this.x;
    this.pz = this.z;

    this.grid = new Array(this.cell_count);
    for (let i = 0; i < this.cell_count; i++) {
      this.grid[i] = new Array(this.cell_count).fill(null);
    }
    this.temp_grid = new Array(this.cell_count);
    for (let i = 0; i < this.cell_count; i++) {
      this.temp_grid[i] = new Array(this.cell_count).fill(null);
    }

    this.hasPendingSpawns = true;

    // Immediate full fill on initial load so the skyline is 100% populated on frame 1
    this.add_items(true);
  }

  update() {
    this.px = this.x;
    this.pz = this.z;
    this.x = Math.floor(this.camera.position.x / this.cell_size);
    this.z = Math.floor(this.camera.position.z / this.cell_size);

    if (this.px !== this.x || this.pz !== this.z) {
      this.remove_items(this.px - this.x, this.pz - this.z);
      this.shift_grid(this.px - this.x, this.pz - this.z);
      this.hasPendingSpawns = true;
    }

    // Amortize newhorizon cell spawns across frames (eliminates 152m boundary frame spikes!)
    if (this.hasPendingSpawns) {
      this.add_items(false);
    }

    this.update_items();
  }

  remove_items(x, y) {
    let i, j;
    if (x < 0) {
      const lim = Math.min(this.cell_count, -x);
      for (i = 0; i < this.grid.length; i++) {
        for (j = 0; j < lim; j++) {
          if (this.grid[i][j] !== null) {
            if (typeof this.grid[i][j].remove === 'function') this.grid[i][j].remove();
            this.grid[i][j] = null;
          }
        }
      }
    }
    if (x > 0) {
      const start = Math.max(0, this.cell_count - x);
      for (i = 0; i < this.grid.length; i++) {
        for (j = start; j < this.cell_count; j++) {
          if (this.grid[i][j] !== null) {
            if (typeof this.grid[i][j].remove === 'function') this.grid[i][j].remove();
            this.grid[i][j] = null;
          }
        }
      }
    }
    if (y < 0) {
      const lim = Math.min(this.cell_count, -y);
      for (i = 0; i < lim; i++) {
        for (j = 0; j < this.cell_count; j++) {
          if (this.grid[i][j] !== null) {
            if (typeof this.grid[i][j].remove === 'function') this.grid[i][j].remove();
            this.grid[i][j] = null;
          }
        }
      }
    }
    if (y > 0) {
      const start = Math.max(0, this.cell_count - y);
      for (i = start; i < this.cell_count; i++) {
        for (j = 0; j < this.cell_count; j++) {
          if (this.grid[i][j] !== null) {
            if (typeof this.grid[i][j].remove === 'function') this.grid[i][j].remove();
            this.grid[i][j] = null;
          }
        }
      }
    }
  }

  shift_grid(x, y) {
    const len = this.cell_count;
    for (let i = 0; i < len; i++) {
      const srcRow = this.grid[i];
      const dstRow = this.temp_grid[i];
      for (let j = 0; j < len; j++) {
        dstRow[j] = srcRow[j];
      }
    }
    for (let i = 0; i < len; i++) {
      const si = i - y;
      const row = this.grid[i];
      const validI = (si >= 0 && si < len);
      for (let j = 0; j < len; j++) {
        const sj = j - x;
        row[j] = (validI && sj >= 0 && sj < len) ? this.temp_grid[si][sj] : null;
      }
    }
  }

  add_items(immediate = false) {
    const baseX = this.x * this.cell_size - this.halfSpan;
    const baseZ = this.z * this.cell_size - this.halfSpan;
    const budget = immediate ? Infinity : this.max_spawns_per_frame;
    let spawned = 0;
    let stillPending = false;

    for (let i = 0; i < this.cell_count; i++) {
      const di = i - this.rad;
      const diSq = di * di;
      const row = this.grid[i];
      for (let j = 0; j < this.cell_count; j++) {
        const dj = j - this.rad;
        if (diSq + dj * dj <= this.radSq && row[j] === null) {
          if (spawned >= budget) {
            stillPending = true;
            this.hasPendingSpawns = true;
            return;
          }
          const xx = baseX + j * this.cell_size;
          const zz = baseZ + i * this.cell_size;
          row[j] = new this.spawn_obj(xx, zz);
          spawned++;
        }
      }
    }

    this.hasPendingSpawns = stillPending;
  }

  update_items() {
    for (let i = 0; i < this.cell_count; i++) {
      const row = this.grid[i];
      for (let j = 0; j < this.cell_count; j++) {
        const item = row[j];
        if (item !== null && item.hasUpdates !== false && typeof item.update === 'function') {
          item.update();
        }
      }
    }
  }

}

export { Generator };
