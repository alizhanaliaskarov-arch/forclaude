// Keyboard and on-screen controls, merged into one driving input.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', KeyH: 'horn',
};
const WHEEL_LOCK = 130; // degrees the on-screen wheel turns each way, unless the mode says less

/** How far an on-screen pedal is pressed: the lower edge is a light touch, the upper half is all of it. */
function pressure(el, e) {
  const r = el.getBoundingClientRect();
  return clamp(0.3 + (0.7 * ((r.bottom - e.clientY) / r.height - 0.12)) / 0.5, 0.3, 1);
}

export class DriveInput {
  /** @param actions {camera, reset, respawn} called on key presses */
  constructor(actions, touch) {
    this.held = new Set();
    this.touch = touch; // true while the on-screen controls are in charge
    this.pedals = { gas: 0, brake: 0, hand: false };
    this.button = false; // the horn in the middle of the on-screen wheel
    this.wheel = 0; // -1..1, + = left
    this.travel = WHEEL_LOCK;
    this.lever = false; // on-screen selector: true = reverse
    this.throttle = 0;
    this.brake = 0;
    this.keys = 0; // the wheel as the keys have turned it, -1..1

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (k) {
        if (document.body.classList.contains('in-menu')) return; // there the keys move the focus
        e.preventDefault();
        this.touch = false;
        this.held.add(k);
      } else if (!e.repeat) {
        if (e.code === 'KeyC') actions.camera();
        if (e.code === 'KeyR') actions.reset();
        if (e.code === 'KeyT') actions.respawn();
        if (e.code === 'KeyM') actions.map();
        if (e.code === 'KeyL') actions.lights();
        if (e.code === 'KeyQ') actions.turn(1);
        if (e.code === 'KeyE') actions.turn(-1);
        if (e.code === 'KeyV') actions.hazard();
        if (e.code === 'KeyX') actions.gear(1);
        if (e.code === 'KeyZ') actions.gear(-1);
        if (e.code === 'KeyB') actions.mode();
        if (e.code === 'KeyO') actions.doors();
        if (e.code === 'KeyF') actions.main();
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(KEYS[e.code]));
    const release = () => this.releaseAll();
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', () => document.hidden && release());

    this.bindPedal('pedGas', (v) => (this.pedals.gas = v));
    this.bindPedal('pedBrake', (v) => (this.pedals.brake = v));
    this.bindPedal('btnHand', (v) => (this.pedals.hand = v > 0));
    this.bindPedal('btnHorn', (v) => (this.button = v > 0));
    this.bindWheel(document.getElementById('steer'));
  }

  /** Is somebody leaning on the horn? */
  get horn() {
    return this.button || this.held.has('horn');
  }

  /** How far the on-screen wheel turns in this mode. */
  setTravel(degrees = WHEEL_LOCK) {
    this.travel = degrees;
  }

  releaseAll() {
    this.button = false;
    this.held.clear();
    this.pedals = { gas: 0, brake: 0, hand: false };
    document.querySelectorAll('.pressed').forEach((el) => el.classList.remove('pressed'));
    this.dropWheel?.();
  }

  bindPedal(id, set) {
    const el = document.getElementById(id);
    const on = (e) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      this.touch = true;
      el.classList.add('pressed');
      move(e);
    };
    const move = (e) => {
      if (!el.classList.contains('pressed')) return;
      const v = pressure(el, e);
      el.style.setProperty('--fill', `${Math.round(v * 100)}%`);
      set(v);
    };
    const off = () => {
      el.classList.remove('pressed');
      set(0);
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, off);
  }

  bindWheel(el) {
    const rim = el.querySelector('.rim');
    let id = null;
    let last = 0;
    let turned = 0; // degrees, + = clockwise
    const angleOf = (e) => {
      const r = el.getBoundingClientRect();
      return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    };
    const show = () => {
      this.wheel = clamp(-turned / this.travel, -1, 1);
      rim.style.transform = `rotate(${turned}deg)`;
    };
    el.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      el.setPointerCapture?.(id);
      this.touch = true;
      rim.classList.remove('returning');
      last = angleOf(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const a = angleOf(e);
      let d = a - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      last = a;
      turned = clamp(turned + d, -this.travel, this.travel);
      show();
    });
    this.dropWheel = () => {
      id = null;
      turned = 0;
      rim.classList.add('returning');
      show();
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      el.addEventListener(t, (e) => e.pointerId === id && this.dropWheel());
    }
  }

  /** @param manual gears are changed by hand: then S only brakes @param mode of driving: how fast the keys press the gas and turn the wheel @returns the input for VehiclePhysics.step */
  read(dt, reversing, manual, { quick, steer: { hands } }) {
    const carReverse = reversing && !manual;
    const h = this.held;
    const ease = (v, goal, up) => v + clamp(goal - v, -6 * dt, up * dt);
    // a key is either up or down, so time does the dosing: a tap creeps, holding it speeds up
    const dose = (v) => (this.touch ? 6 : (v < 0.32 ? 2.6 : 0.65) * quick);
    if (carReverse !== this.wasReverse) {
      // on the keyboard S brakes and then reverses: start that from a closed throttle
      if (!this.touch) this.throttle = this.brake = 0;
      this.wasReverse = carReverse;
    }
    const swapped = !this.touch && carReverse; // then the "brake" key is the accelerator
    const gas = this.touch ? this.pedals.gas : +h.has('up');
    const brk = this.touch ? this.pedals.brake : +h.has('down');
    this.throttle = ease(this.throttle, gas, swapped ? 3.2 : dose(this.throttle));
    this.brake = ease(this.brake, brk, swapped ? dose(this.brake) : 3.2);
    // a key turns the wheel the way two hands do: not at once, and a short tap is a small correction
    const wanted = +h.has('left') - +h.has('right');
    const on = wanted * this.keys >= 0 && wanted;
    this.keys += clamp(wanted - this.keys, -hands[on ? 0 : 1] * dt, hands[on ? 0 : 1] * dt);
    if (this.touch) this.keys = this.wheel;
    if (!this.touch) this.lever = reversing; // hand the current gear over when switching devices
    return {
      throttle: this.throttle,
      brake: this.brake,
      steer: this.keys,
      handbrake: this.touch ? this.pedals.hand : h.has('hand'),
      autoReverse: !this.touch && !manual,
      reverse: this.lever,
    };
  }
}
