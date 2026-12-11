import { MathUtils, Vector3 } from 'three';
import { CITY_HALF_BLOCKS, CITY_HALF_SIZE } from '../data/districts.js';

const SCAN_INTERVAL = 0.16;
const TRACKING_RANGE = 400;
const COVER_SCAN_RANGE = 460;
const REPLAN_INTERVAL = 1.25;
const SEARCH_AFTER = 7;
const WAYPOINT_RADIUS = 7;
const DRONE_RADIUS = 4;
const REFERENCE_FRAME = 1 / 60;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const STEERING_OFFSETS = [0, 0.55, -0.55, 1.2, -1.2, 2.15];
const ROUTE_ALTITUDES = [0, -22, 25];

export class DuelPursuit {
  constructor(map, collider) {
    this.map = map;
    this.collider = collider;
    this.direction = new Vector3();
    this.side = new Vector3();
    this.rayOrigin = new Vector3();
    this.probe = new Vector3();
    this.probeEnd = new Vector3();
  }

  createState() {
    return {
      lastSeen: new Vector3(), heading: new Vector3(),
      searchPoint: new Vector3(), target: new Vector3(),
      route: [], routeIndex: 0, retryIn: 0, routeAttempt: 0,
      searchIndex: -1, unseenFor: 0, tracking: true
    };
  }

  reset(drone, player) {
    const state = drone.pursuit;
    state.lastSeen.copy(player);
    state.heading.set(0, 0, 0);
    state.searchIndex = -1;
    state.unseenFor = 0;
    state.tracking = true;
    this.clearRoute(state);
    drone.lineOfSight = true;
    drone.inCover = false;
    drone.scanIn = (drone.id - 1) * SCAN_INTERVAL * 0.5;
  }

  clearRoute(state) {
    state.route.length = 0;
    state.routeIndex = 0;
    state.retryIn = 0;
    state.routeAttempt = 0;
  }

  update(drone, player, hostiles, dt, markerRange, coverRange) {
    const state = drone.pursuit;
    state.retryIn -= dt;
    drone.scanIn -= dt;
    if (!state.tracking) state.unseenFor += dt;

    if (drone.scanIn <= 0) {
      drone.scanIn += SCAN_INTERVAL;
      const distance = drone.position.distanceTo(player);
      // Cover is checked from the spinner so nearby buildings count even after
      // the drone's sensor loses range across several blocks.
      const clear = this.hasLine(player, drone.position, COVER_SCAN_RANGE);
      const tracking = clear && distance <= TRACKING_RANGE;
      drone.lineOfSight = clear && distance <= markerRange;
      drone.inCover = !clear && distance >= coverRange;

      if (tracking) {
        if (!state.tracking) this.clearRoute(state);
        if (state.lastSeen.distanceToSquared(player) > 1) {
          state.heading.subVectors(player, state.lastSeen).setY(0).normalize();
        }
        state.lastSeen.copy(player);
        state.searchIndex = -1;
        state.unseenFor = 0;
      } else if (state.tracking) {
        this.clearRoute(state);
      }
      state.tracking = tracking;
      this.updateCourse(drone, hostiles);
    }

    // Manual flight moves the spinner once per rendered frame. Keep drones from
    // gaining ground solely because the renderer dropped below 60 FPS.
    drone.position.addScaledVector(drone.velocity, Math.min(dt, REFERENCE_FRAME));
    const turn = Math.atan2(Math.sin(drone.courseYaw - drone.body.rotation.y),
      Math.cos(drone.courseYaw - drone.body.rotation.y));
    drone.body.rotation.y += turn * (1 - Math.exp(-5 * dt));
  }

  updateCourse(drone, hostiles) {
    const state = drone.pursuit;
    const enemy = drone.position;
    const targetY = MathUtils.clamp(state.lastSeen.y + 2 + (drone.id - 1) * 7, 23, 115);
    let goal = state.target.copy(state.lastSeen).setY(targetY);
    let speed = 55;
    let orbit = 0;
    if (state.tracking) {
      const horizontalDistance = Math.hypot(goal.x - enemy.x, goal.z - enemy.z);
      if (horizontalDistance < 68 && Math.abs(targetY - enemy.y) < 22) {
        speed = 33;
        orbit = drone.orbitSide * (horizontalDistance < 36 ? 1.88 : 0.98);
      }
    } else {
      speed = 48;
      if (state.searchIndex < 0 && (enemy.distanceToSquared(goal) < 18 ** 2 || state.unseenFor >= SEARCH_AFTER)) {
        this.nextSearchPoint(drone, targetY);
      } else if (state.searchIndex >= 0 && (enemy.distanceToSquared(state.searchPoint) < 18 ** 2 ||
          state.unseenFor >= SEARCH_AFTER * (state.searchIndex + 2))) {
        this.nextSearchPoint(drone, targetY);
      }
      if (state.searchIndex >= 0) goal = state.searchPoint;
    }

    const yaw = Math.atan2(goal.x - enemy.x, goal.z - enemy.z);
    const direct = this.hasLine(enemy, goal);
    if (direct && this.steer(drone, goal, speed, orbit, hostiles, 2)) {
      if (state.route.length) this.clearRoute(state);
      if (state.tracking) drone.courseYaw = yaw;
      return;
    }

    while (state.routeIndex < state.route.length &&
        enemy.distanceToSquared(state.route[state.routeIndex]) < WAYPOINT_RADIUS ** 2) {
      state.routeIndex++;
    }
    if (state.routeIndex >= state.route.length && state.retryIn <= 0) {
      this.replan(state, enemy, goal);
    }
    const waypoint = state.route[state.routeIndex];
    if (waypoint && this.steer(drone, waypoint, speed, 0, hostiles, STEERING_OFFSETS.length)) return;
    if (waypoint) {
      state.route.length = 0;
      state.routeIndex = 0;
    }
    // Stay clear of the wall while waiting to try another route.
    this.steer(drone, goal, 22, orbit, hostiles, STEERING_OFFSETS.length);
    if (state.tracking) drone.courseYaw = yaw;
  }

  nextSearchPoint(drone, y) {
    const state = drone.pursuit;
    state.searchIndex++;
    this.clearRoute(state);
    const heading = state.heading;
    const base = heading.lengthSq() > 0 ? Math.atan2(heading.x, heading.z) : drone.body.rotation.y;
    const angle = base + drone.orbitSide * (Math.PI / 4 + (state.searchIndex % 4) * Math.PI / 2);
    const reach = this.map.cellSize * 0.9;
    const limit = CITY_HALF_SIZE - 8;
    const leadX = MathUtils.clamp(state.lastSeen.x + Math.sin(angle) * reach, -limit, limit);
    const leadZ = MathUtils.clamp(state.lastSeen.z + Math.cos(angle) * reach, -limit, limit);
    const { ix, iz } = this.map.worldToIntersection(leadX, leadZ);
    const point = this.map.intersectionToWorld(ix, iz);
    state.searchPoint.set(point.x, y, point.z);
  }

  hasLine(from, to, maxDistance = Infinity) {
    this.direction.subVectors(to, from);
    const distance = this.direction.length();
    if (distance < 0.01) return true;
    const limit = Math.min(distance, maxDistance);
    const hit = this.collider.raycastFirst(from, this.direction.divideScalar(distance), limit);
    return !hit || hit.distance >= limit;
  }

  steer(drone, goal, speed, orbit, hostiles, attempts) {
    const enemy = drone.position;
    const distance = Math.hypot(goal.x - enemy.x, goal.z - enemy.z);
    const course = Math.atan2(goal.x - enemy.x, goal.z - enemy.z) + orbit;
    const forwardSpeed = orbit ? speed : Math.min(speed, distance * 3);
    const climbSpeed = MathUtils.clamp((goal.y - enemy.y) * 1.8, -25, 25);
    drone.velocity.set(0, 0, 0);
    for (let i = 0; i < attempts; i++) {
      const angle = course + STEERING_OFFSETS[i] * drone.orbitSide;
      this.probe.set(Math.sin(angle) * forwardSpeed, climbSpeed, Math.cos(angle) * forwardSpeed);
      // Every probe covers more than one steering interval. Side rays keep the
      // hull off façades even when the centre ray would pass a corner.
      this.probeEnd.copy(enemy).addScaledVector(this.probe, 0.32);
      if (Math.abs(this.probeEnd.x) > CITY_HALF_SIZE || Math.abs(this.probeEnd.z) > CITY_HALF_SIZE) continue;
      if (hostiles.some(other => other !== drone &&
          this.probeEnd.distanceToSquared(other.position) < 12 ** 2 &&
          this.probeEnd.distanceToSquared(other.position) < enemy.distanceToSquared(other.position))) continue;
      if (!this.hasLine(enemy, this.probeEnd)) continue;
      this.side.set(Math.cos(angle) * DRONE_RADIUS, 0, -Math.sin(angle) * DRONE_RADIUS);
      const leftClear = this.hasLine(this.rayOrigin.copy(enemy).add(this.side), this.probeEnd.add(this.side));
      this.probeEnd.sub(this.side);
      if (!leftClear) continue;
      const rightClear = this.hasLine(this.rayOrigin.copy(enemy).sub(this.side), this.probeEnd.sub(this.side));
      this.probeEnd.add(this.side);
      if (!rightClear || this.collider.intersectsSphere(this.probeEnd, DRONE_RADIUS)) continue;
      drone.velocity.copy(this.probe);
      if (forwardSpeed > 1) drone.courseYaw = angle;
      return true;
    }
    return false;
  }

  replan(state, start, goal) {
    const map = this.map;
    const cell = map.cellSize;
    const altitude = MathUtils.clamp(goal.y + ROUTE_ALTITUDES[state.routeAttempt % ROUTE_ALTITUDES.length], 23, 115);
    state.routeAttempt++;
    state.retryIn = REPLAN_INTERVAL;
    state.route.length = 0;
    state.routeIndex = 0;
    const { ix, iz } = map.worldToIntersection(start.x, start.z);
    const open = [];
    const best = new Map();
    let probes = 0;
    const add = (x, z, parent) => {
      if (x < -CITY_HALF_BLOCKS + 1 || x > CITY_HALF_BLOCKS ||
          z < -CITY_HALF_BLOCKS + 1 || z > CITY_HALF_BLOCKS ||
          map.isIntersectionBlockedByMega(x, z)) return;
      const key = x + ',' + z;
      const world = map.intersectionToWorld(x, z);
      const point = new Vector3(world.x, altitude, world.z);
      const from = parent ? parent.point : start;
      const cost = (parent?.cost ?? 0) + from.distanceTo(point);
      if (cost >= (best.get(key) ?? Infinity) || probes >= 24) return;
      probes++;
      if (!this.hasLine(from, point)) return;
      best.set(key, cost);
      open.push({ x, z, point, key, cost, parent, score: cost + point.distanceTo(goal) });
    };

    // Connect to nearby street centres, even when the drone is off the grid.
    add(ix, iz, null);
    for (const [dx, dz] of NEIGHBORS) add(ix + dx, iz + dz, null);
    while (open.length && probes < 24) {
      open.sort((a, b) => b.score - a.score);
      const node = open.pop();
      if (node.cost !== best.get(node.key)) continue;
      if (node.point.distanceToSquared(goal) <= (cell * 1.45) ** 2) {
        probes++;
        if (this.hasLine(node.point, goal)) {
          state.route.push(goal.clone());
          for (let leg = node; leg; leg = leg.parent) state.route.push(leg.point);
          state.route.reverse();
          return;
        }
      }
      for (const [dx, dz] of NEIGHBORS) add(node.x + dx, node.z + dz, node);
    }
  }
}
