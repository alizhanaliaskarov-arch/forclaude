// On-screen overlay: instruments, buttons, hints, loading and error screens.
import { isMobile } from '../core/Quality.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  /** @param actions {camera, reset, respawn, lever} */
  constructor(actions) {
    this.fpsEl = $('fps');
    this.hintEl = $('hint');
    this.loadingEl = $('loading');
    this.speedEl = $('speed');
    this.gearEl = $('gear');
    this.rpmEl = $('rpmFill');
    this.leverEl = $('btnLever');
    const press = (id, fn) =>
      $(id).addEventListener('click', (e) => {
        e.currentTarget.blur(); // otherwise the space bar would press it again
        fn();
      });
    press('btnCamera', actions.camera);
    press('btnReset', actions.reset);
    press('btnRespawn', actions.respawn);
    press('btnLever', actions.lever);

    this.hintEl.innerHTML = isMobile
      ? '<b>Руль</b> слева, <b>педали</b> справа · <b>D / R</b> — вперёд или назад · <b>P</b> — ручник · ведите пальцем по экрану, чтобы осмотреться'
      : '<b>WASD</b> или <b>стрелки</b> — ехать · <b>пробел</b> — ручник · <b>C</b> — камера · <b>R</b> — поставить на колёса · <b>T</b> — на старт · <b>мышь</b> — осмотреться';
    this.toastTimer = setTimeout(() => this.hintEl.classList.add('faded'), 11000);
    this.acc = 0;
    this.frames = 0;
    this.shown = {};
    this.setTouch(isMobile);
  }

  setTouch(on) {
    document.body.classList.toggle('touch', on);
  }

  toast(text) {
    clearTimeout(this.toastTimer);
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('faded');
    this.toastTimer = setTimeout(() => this.hintEl.classList.add('faded'), 1600);
  }

  ready() {
    this.loadingEl.classList.add('done');
    setTimeout(() => this.loadingEl.remove(), 600);
  }

  set(key, el, prop, value) {
    if (this.shown[key] === value) return; // touch the page only when something changed
    this.shown[key] = value;
    if (prop === 'text') el.textContent = value;
    else el.style[prop] = value;
  }

  update(dt, car, lever) {
    this.set('speed', this.speedEl, 'text', String(Math.round(car.kmh)));
    this.set('gear', this.gearEl, 'text', car.sim.gearLabel);
    const { rpm } = car.sim.drivetrain;
    this.set('rpm', this.rpmEl, 'transform', `scaleX(${Math.min(1, rpm / car.spec.engine.redline).toFixed(2)})`);
    this.set('lever', this.leverEl, 'text', lever ? 'R' : 'D');
    this.acc += dt;
    this.frames++;
    if (this.acc >= 0.5) {
      this.fpsEl.textContent = `${Math.round(this.frames / this.acc)} FPS`;
      this.acc = 0;
      this.frames = 0;
    }
  }

  fatal(message) {
    const el = $('fatal');
    el.hidden = false;
    el.textContent = message;
    if (this.loadingEl.isConnected) this.loadingEl.remove();
  }
}
