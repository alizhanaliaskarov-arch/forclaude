// Cameras around the car. The driving views follow it and can be turned with a drag;
// the free view is a full orbit camera (rotate, pan, zoom) that travels with the car.
import * as THREE from 'three';
import { here } from '../city/here.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export const VIEWS = [
  { id: 'chase', label: 'Сзади', distance: 6.6, pitch: 0.24, aim: 0.95 },
  { id: 'high', label: 'Сверху-сзади', distance: 11, pitch: 0.72, aim: 0.4 },
  { id: 'top', label: 'Сверху', distance: 19, pitch: 1.5, aim: 0 },
  { id: 'cockpit', label: 'Из салона', fov: 66 },
  { id: 'free', label: 'Свободная' },
];
const VAULT = 5.7; // metres: the camera stays below this in the tunnel
const CEILING = 2.55; // the same above the floor of a car park
const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);
const STILL = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, look: 0 };

export class CameraController {
  constructor(camera, el, car, startView = 'chase') {
    this.camera = camera;
    this.car = car;
    this._head = new THREE.Vector3();
    this.wide = 0; // degrees added by speed
    this.under = 0; // 0..1: how much the ceiling of a car park keeps the camera low
    this.room = 1; // share of the wanted distance that is free of buildings
    this.yaw = 0; // offsets from a drag
    this.pitch = 0;
    this.zoom = 1;
    this.idle = 0;
    this.follow = car.position.clone();
    this.behind = 0; // metres of street behind the car to show in the view from above
    this.shake = 0; // metres, after a crash
    this.show = null; // {x, z, yaw, distance, pitch}: a slow turn around a place instead of driving views
    this.heading = 0;
    this.alive = true; // does the driver's head move with the car?

    const c = new OrbitControls(camera, el);
    this.controls = c;
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.minDistance = 3;
    c.maxDistance = 190;
    c.maxPolarAngle = THREE.MathUtils.degToRad(86); // never look from below the ground
    c.screenSpacePanning = false;
    c.rotateSpeed = 0.7;
    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    this.bindDrag(el);
    this.setView(startView);
  }

  bindDrag(el) {
    const pts = new Map();
    let pinch = 0;
    el.addEventListener('pointerdown', (e) => {
      if (this.view.id === 'free' || this.show) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      el.setPointerCapture?.(e.pointerId);
      pinch = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0];
      const dy = e.clientY - p[1];
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      this.idle = 0;
      if (pts.size === 1) {
        this.yaw -= dx * 0.006;
        this.pitch += dy * 0.005;
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomBy(pinch / d);
        pinch = d;
      }
    });
    const end = (e) => pts.delete(e.pointerId);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.view.id === 'free' || this.show) return;
        e.preventDefault();
        this.zoomBy(Math.exp(e.deltaY * 0.001));
      },
      { passive: false },
    );
  }

  zoomBy(k) {
    this.zoom = THREE.MathUtils.clamp(this.zoom * k, 0.6, 2.2);
  }

  /** Another car took the place of the one it was following. */
  setCar(car) {
    this.car = car;
    car.model.setInteriorView(!this.show && this.view.id === 'cockpit');
    this.snap();
  }

  next() {
    const i = VIEWS.indexOf(this.view);
    this.setView(VIEWS[(i + 1) % VIEWS.length].id);
    return this.view;
  }

  setView(id) {
    this.view = VIEWS.find((v) => v.id === id);
    this.yaw = this.pitch = 0;
    this.zoom = 1;
    const free = id === 'free';
    this.controls.enabled = free;
    this.car.model.setInteriorView(id === 'cockpit');
    this.fitFov();
    this.snap();
    if (free) {
      const p = this.car.position;
      this.controls.target.copy(p).setY(p.y + 0.7);
      this.camera.up.copy(UP);
      this.camera.position.set(-5.2, 2.6, 6.2).applyAxisAngle(UP, this.heading).add(p);
      this.controls.update();
    }
  }

  /** Circles around a place while a menu is open; null goes back to the driving view. */
  showcase(place) {
    this.show = place && { ...place, turn: 0 };
    this.car.model.setInteriorView(!place && this.view.id === 'cockpit');
    this.controls.enabled = !place && this.view.id === 'free';
    if (!place) this.setView(this.view.id);
    else this.fitFov();
  }

  /** A finger or the mouse turns the car in the garage. */
  spin(dx, dy) {
    const { show } = this;
    if (!show?.around) return;
    show.idle = 0;
    show.goal = null;
    show.yaw -= dx * 0.008;
    show.pitch = THREE.MathUtils.clamp(show.pitch + dy * 0.004, 0.06, 0.9);
  }

  /** The garage: turns the car so that what was just put on can be seen. @param stay seconds before it begins to turn again */
  face(yaw, pitch = 0.24, stay = 4) {
    const { show } = this;
    if (show?.around) Object.assign(show, { idle: -stay, goal: { yaw: yaw + Math.round((show.yaw - yaw) / (2 * Math.PI)) * 2 * Math.PI, pitch } });
  }

  /** Shifts the picture into the part of the screen that an open panel leaves free. */
  frameBesidePanel() {
    const { camera } = this;
    // the panel covers a part of the screen: put the place into the free part
    const { clientWidth: w, clientHeight: h } = this.controls.domElement;
    const panel = document.querySelector('.menu:not([hidden]) .panel');
    const covered = panel ? [panel.offsetWidth, panel.offsetHeight] : [0, 0];
    const below = covered[0] > w * 0.9; // the panel lies at the bottom
    camera.setViewOffset(w, h, below ? 0 : -covered[0] / 2, below ? Math.min(covered[1], h * 0.8) / 2 : 0, w, h);
  }

  /** On a phone instruments and the sheet for a standing car cover the lower half: the picture moves up a little. */
  frameAboveSheet(dt) {
    const { clientWidth: w, clientHeight: h } = this.controls.domElement;
    const { classList } = document.body;
    const upright = h > w;
    let goal = 0;
    if (classList.contains('touch') && this.view.id !== 'cockpit') goal = classList.contains('caring') ? (upright ? 0.15 : 0.13) : upright ? 0.12 : 0.11;
    this.lift = this.lift === undefined ? goal : this.lift + (goal - this.lift) * (1 - Math.exp(-dt * 7));
    if (this.lift > 0.002) this.camera.setViewOffset(w, h, 0, h * this.lift, w, h);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }

  circle(dt) {
    const { show, camera } = this;
    show.turn += dt * 0.07;
    if (show.around) {
      // the garage: all the way round, and it can be turned by hand
      show.idle = (show.idle ?? 9) + dt;
      if (show.goal) {
        const k = 1 - Math.exp(-dt * 4);
        show.yaw += (show.goal.yaw - show.yaw) * k;
        show.pitch += (show.goal.pitch - show.pitch) * k;
        if (Math.abs(show.goal.yaw - show.yaw) < 0.01) show.goal = null;
      } else if (show.idle > 2.5) show.yaw += dt * 0.16;
    }
    const portrait = camera.aspect < 0.8 ? (show.around ? 1.2 : 1.45) : 1;
    const a = show.yaw + (show.around ? 0 : (show.sway ?? 0.55) * Math.sin(show.turn));
    const target = new THREE.Vector3(show.x, 0.7, show.z);
    const flat = Math.cos(show.pitch) * show.distance * portrait;
    camera.position.set(show.x + Math.sin(a) * flat, 0.7 + Math.sin(show.pitch) * show.distance * portrait, show.z + Math.cos(a) * flat);
    camera.up.copy(UP);
    camera.lookAt(target);
  }

  /** Field of view for this camera; a portrait phone needs a wider vertical one. */
  fitFov() {
    const fov = !this.show && this.view.fov ? this.view.fov + this.wide : 55;
    this.camera.fov = this.camera.aspect < 0.8 ? fov + 13 : fov;
    this.camera.updateProjectionMatrix();
  }

  carHeading() {
    return Math.atan2(this.car.forward.x, this.car.forward.z);
  }

  /** Jump to the car at once (after a respawn or a view change). */
  snap() {
    this.car.calm();
    this.heading = this.carHeading();
    this.follow.copy(this.car.position);
  }

  update(dt) {
    const { car, camera, view } = this;
    if (this.show || document.body.classList.contains('in-menu')) this.frameBesidePanel();
    else this.frameAboveSheet(dt);
    if (this.show) {
      this.circle(dt);
      return;
    }
    this.shake *= Math.exp(-dt * 6);
    if (view.id === 'free') {
      const move = car.position.clone().sub(this.follow);
      this.follow.copy(car.position);
      camera.position.add(move);
      this.controls.target.add(move);
      this.controls.update();
      if (camera.position.y < 0.4) camera.position.y = 0.4;
      if (camera.position.y > VAULT && here.lowRoof(car.position.x, car.position.z) === 1) camera.position.y = VAULT;
      if (here.underDeck(car.position.x, car.position.z, car.position.y)) camera.position.y = Math.min(camera.position.y, car.position.y + CEILING);
      return;
    }

    // drift back behind the car once it is moving and the view is left alone
    this.idle += dt;
    if (this.idle > 1.5 && car.kmh > 4) {
      const k = Math.exp(-dt * 2.5);
      this.yaw *= k;
      this.pitch *= k;
    }

    if (view.id === 'cockpit') {
      this.yaw = THREE.MathUtils.clamp(this.yaw, -2.4, 2.4);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.6, 0.6);
      const h = this.alive ? car.head.at(this.alpha ?? 1) : STILL;
      camera.position.copy(car.model.eye).add(this._head.set(h.x, h.y, h.z)).applyQuaternion(car.quaternion).add(car.position);
      // eyes that follow the road give way to a finger that turns the view
      const yaw = this.yaw + h.yaw + h.look * Math.max(0, 1 - Math.abs(this.yaw) * 2);
      const turned = (v) => v.applyAxisAngle(SIDE, 0.09 + this.pitch + h.pitch).applyAxisAngle(UP, yaw).applyQuaternion(car.quaternion);
      const look = turned(new THREE.Vector3(0, 0, 1));
      turned(camera.up.set(-Math.sin(h.roll), Math.cos(h.roll), 0));
      const wide = this.alive ? car.head.wide : 0;
      if (Math.abs(wide - this.wide) > 0.03) {
        this.wide = wide;
        this.fitFov();
      }
      camera.lookAt(look.add(camera.position));
      return;
    }

    let turn = this.carHeading() - this.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.heading += turn * (1 - Math.exp(-dt * 5));
    // vertical bumps are smoothed; the horizontal position is exact, so the car never lags
    const y = this.follow.y + (car.position.y - this.follow.y) * (1 - Math.exp(-dt * 6));
    this.follow.copy(car.position).setY(y);

    this.pitch = THREE.MathUtils.clamp(this.pitch, 0.04 - view.pitch, 1.5 - view.pitch);
    let pitch = view.pitch + this.pitch;
    const yaw = this.heading + this.yaw;
    const portrait = camera.aspect < 0.8 ? 1.25 : 1;
    let dist = (view.distance + (view.id === 'top' ? this.behind : 0)) * this.zoom * portrait * (1 + Math.min(car.kmh, 160) * 0.0012);
    const inside = here.underDeck(car.position.x, car.position.z, car.position.y);
    this.under += ((inside ? 1 : 0) - this.under) * (1 - Math.exp(-dt * (inside ? 9 : 3)));
    const vault = here.lowRoof(car.position.x, car.position.z);
    const low = Math.max(vault, this.under > 0.01 ? this.under : 0);
    if (low) {
      const [near, top] = vault ? [Math.min(dist, 11), VAULT] : [Math.min(dist, 7.5), this.follow.y + CEILING];
      const flatter = Math.min(pitch, Math.asin(Math.max(0.02, Math.min(1, (top - view.aim - this.follow.y) / near))));
      pitch += (flatter - pitch) * low;
      dist += (near - dist) * low;
    }
    const flat = Math.cos(pitch) * dist;
    const target = new THREE.Vector3(this.follow.x, this.follow.y + view.aim, this.follow.z);
    if (view.id === 'top' && this.behind && !low) {
      target.x -= Math.sin(this.heading) * this.behind;
      target.z -= Math.cos(this.heading) * this.behind;
    }
    camera.position.set(
      target.x - Math.sin(yaw) * flat,
      Math.max(0.5, target.y + Math.sin(pitch) * dist),
      target.z - Math.cos(yaw) * flat,
    );
    // in front of a wall the camera moves in at once and drifts back out slowly
    const free = car.physics.clearView(target, camera.position);
    const room = free < 1 ? Math.max(0.2, free - 0.4 / dist) : 1;
    this.room = Math.min(room, this.room + (1 - this.room) * (1 - Math.exp(-dt * 3)));
    camera.position.lerpVectors(target, camera.position, this.room);
    if (this.shake > 0.004) {
      const jolt = () => (Math.random() - 0.5) * 2 * this.shake;
      camera.position.add(new THREE.Vector3(jolt(), jolt(), jolt()));
    }
    camera.up.copy(UP);
    camera.lookAt(target);
  }
}
