// On-screen overlay: FPS counter, control hints, reset button, loading and error screens.
import { isMobile } from '../core/Quality.js';

export class Hud {
  constructor({ onReset }) {
    this.fpsEl = document.getElementById('fps');
    this.hintEl = document.getElementById('hint');
    this.loadingEl = document.getElementById('loading');
    this.fatalEl = document.getElementById('fatal');
    document.getElementById('btnReset').addEventListener('click', onReset);

    this.hintEl.innerHTML = isMobile
      ? '<b>Один палец</b> — вращать камеру · <b>два пальца</b> — приблизить и сдвинуть'
      : '<b>ЛКМ</b> — вращать · <b>ПКМ</b> или <b>WASD</b> — сдвинуть · <b>колесо</b> — приблизить';
    this.hintTimer = setTimeout(() => this.hintEl.classList.add('faded'), 9000);

    this.acc = 0;
    this.frames = 0;
  }

  ready() {
    this.loadingEl.classList.add('done');
    setTimeout(() => this.loadingEl.remove(), 600);
  }

  update(dt) {
    this.acc += dt;
    this.frames++;
    if (this.acc >= 0.5) {
      this.fpsEl.textContent = `${Math.round(this.frames / this.acc)} FPS`;
      this.acc = 0;
      this.frames = 0;
    }
  }

  fatal(message) {
    this.fatalEl.hidden = false;
    this.fatalEl.textContent = message;
    if (this.loadingEl.isConnected) this.loadingEl.remove();
  }
}
