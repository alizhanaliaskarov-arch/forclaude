// What is on the screen while driving: instruments, buttons, the way to the place, messages.
import { isMobile } from '../core/Quality.js';
import { Radar } from './Radar.js';
import { CityMap } from './CityMap.js';
import { here } from '../city/here.js';
import { chainOf } from '../race/track.js';
import { counts } from '../race/events.js';
import { clock } from './Menu.js';
import { lap } from './races.js';
import { LOW } from '../game/upkeep.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  /** @param actions {camera, reset, respawn, lever, pause, restart, map} */
  constructor(actions) {
    this.fpsEl = $('fps');
    this.hintEl = $('hint');
    this.loadingEl = $('loading');
    this.speedEl = $('speed');
    this.gearEl = $('gear');
    this.rpmEl = $('rpmFill');
    this.leverEl = $('btnLever');
    this.compassEl = $('compass');
    this.arrowEl = this.compassEl.querySelector('svg');
    this.distanceEl = $('distance');
    this.statusEl = $('status');
    this.statusText = $('statusText');
    this.holdEl = $('hold');
    this.timerEl = $('timer');
    this.radar = new Radar($('radar'));
    this.map = new CityMap($('minimap'), !isMobile);
    this.streetEl = $('street');
    const press = (id, fn) =>
      $(id).addEventListener('click', (e) => {
        e.currentTarget.blur(); // otherwise the space bar would press it again
        fn();
      });
    press('btnCamera', actions.camera);
    press('btnReset', actions.reset);
    press('btnRespawn', actions.respawn);
    press('btnLever', actions.lever);
    press('btnPause', actions.pause);
    press('btnRestart', actions.restart);
    press('btnMap', actions.map);
    press('btnTrack', actions.reset);
    press('btnLights', actions.lights);
    press('btnLeft', () => actions.turn(1));
    press('btnRight', () => actions.turn(-1));
    press('btnHazard', actions.hazard);
    press('btnDoors', actions.doors);
    press('btnMode', actions.mode);
    // at once and not on release: the other thumb is on the throttle
    for (const [id, dir] of [['btnGearUp', 1], ['btnGearDown', -1]]) {
      const el = $(id);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        actions.gear(dir);
      });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, () => el.classList.remove('pressed'));
    }
    this.lights = $('lights');
    this.fuelEl = $('fuelFill');
    this.doorsEl = $('btnDoors');
    this.slideEl = $('slide');
    this.counterEl = $('counter');
    [this.wayEl, this.nowEl] = this.counterEl.children;
    this.acc = 0;
    this.frames = 0;
    this.shown = {};
    document.body.classList.toggle('touch', isMobile);
  }

  /** @param level the running task, or null for free driving */
  setMode(level) {
    document.body.classList.remove('race-mode');
    this.lights.hidden = this.slideEl.hidden = true;
    this.timerEl.className = '';
    document.body.classList.toggle('task-mode', !!level);
    $('taskName').textContent = level ? (level.number ? `Задание ${level.number}` : level.title) : '';
    this.compassEl.hidden = this.statusEl.hidden = true;
    this.shown = {};
  }

  /** @param contest the running contest */
  setContest(contest) {
    this.setMode({ title: contest.event.title });
    document.body.classList.add('race-mode');
    this.course = contest.layout.arch && { points: chainOf(contest.event.route) };
    this.crowd = contest.event.rivals?.length || 0;
  }

  /** @param cars rivals or traffic, for the small map */
  updateContest(dt, contest, view, pose, cars) {
    const { event, next, state } = contest;
    const drift = counts(event); // points or gates against the clock
    const clock = event.kind === 'clock';
    this.set('timer', this.timerEl, 'text', lap(drift ? Math.max(0, clock ? contest.left : event.limit - contest.time) : contest.total));
    if (clock) this.set('hurry', this.timerEl, 'class', contest.left < 5 ? 'hurry' : '');
    const d = Math.hypot(next.x - pose.x, next.z - pose.z);
    this.point(view, state === 'drive' && d > 7 && { dx: next.x - pose.x, dz: next.z - pose.z, d });
    this.set('place', $('placeNow'), 'text', this.crowd ? `${contest.place} из ${contest.field}` : drift ? String(Math.round(contest.points)) : '');
    const { laps } = contest;
    const part = laps > 1 && laps < 99 ? `Круг ${contest.lap} из ${laps}` : clock ? 'ворот' : drift ? 'очков' : `Ворота ${Math.min(contest.gate + 1, contest.gates.length)} из ${contest.gates.length}`;
    this.set('lap', $('lapNow'), 'text', this.crowd && laps === 1 ? `${Math.max(0, Math.round((contest.layout.line.to - (contest.s ?? 0)) / 10) * 10)} м до финиша` : contest.gates.length ? part : '');
    this.set('race', $('race'), 'hidden', !this.crowd && !drift && !contest.gates.length);
    this.set('street', this.streetEl, 'text', this.course ? here.streetAt(pose.x, pose.z, pose.up) : '');
    this.map.draw(dt, pose, this.course, null, cars);
    // three red lamps go on one by one; all off means go
    const lit = state === 'ready' ? Math.min(3, Math.ceil(3 - contest.wait + 0.001)) : contest.time < 0.9 ? 4 : 0;
    this.set('lights', this.lights, 'hidden', !lit);
    if (lit) this.set('lit', this.lights, 'class', `lights n${lit}`);
    this.set('slide', this.slideEl, 'hidden', !contest.pending);
    if (contest.pending) {
      this.set('slidePoints', $('slidePoints'), 'text', `+${Math.round(contest.pending / 10) * 10}`);
      this.set('slideAngle', $('slideAngle'), 'text', contest.angle ? `${Math.round(contest.angle)}°` : '');
    }
    this.showFit(contest);
  }

  /** Where the current trip in the city goes. */
  setTrip(title) {
    $('taskName').textContent = title;
    this.shown = {};
  }

  /** How to drive; shown until the player has got it. */
  controlsHint(level, manual) {
    const last = level?.kind ? '<b>R</b> — вернуться на трассу' : level ? '<b>R</b> — заново' : '<b>R</b> — поставить на колёса · <b>M</b> — карта · <b>O</b> — двери';
    this.toast(
      isMobile
        ? `<b>Руль</b> слева, <b>педали</b> справа · ${manual ? '<b>стрелки</b> у педалей — передачи' : '<b>D / R</b> — вперёд или назад'} · <b>P</b> — ручник · <b>стрелки над рулём</b> — поворотники`
        : `<b>WASD</b> или <b>стрелки</b> — ехать · ${manual ? '<b>X</b> и <b>Z</b> — передача выше и ниже · ' : ''} <b>пробел</b> — ручник · <b>B</b> — режим · <b>H</b> — сигнал · <b>Q</b> и <b>E</b> — поворотники · <b>V</b> — аварийка · <b>C</b> — камера · ${last} · <b>мышь</b> — осмотреться`,
      9000,
    );
  }

  /** @param share of the tank @param standing may doors be opened now? @param doors is their scheme on the screen? */
  setFuel(share, standing, doors) {
    this.set('fuel', this.fuelEl, 'transform', `scaleX(${share.toFixed(2)})`);
    this.set('low', $('fuel'), 'class', `dash-fuel free-only${share < LOW ? ' low' : ''}`);
    this.set('doors', this.doorsEl, 'hidden', !standing);
    if (this.shown.doorsOn !== doors) this.doorsEl.setAttribute('aria-pressed', (this.shown.doorsOn = doors));
  }

  /** The mode of driving, under the speed. */
  showMode(mode) {
    const el = $('btnMode');
    el.className = `dash-mode mode-${mode.id}`;
    el.textContent = mode.name;
    el.setAttribute('aria-label', `Режим езды ${mode.name}, сменить`);
  }

  /** The button of the headlights. */
  setHeadlights(on) {
    $('btnLights').setAttribute('aria-pressed', on);
  }

  /** The three buttons of the turn signals flash with the lamps. @returns have the lamps just changed? */
  setSignals(s) {
    const { left, right } = s;
    const lit = `${+left}${+right}${s.side}${+s.hazard}`;
    if (lit === this.signalled) return false;
    this.signalled = lit;
    for (const [id, active, on] of [['btnLeft', s.side > 0, left], ['btnRight', s.side < 0, right], ['btnHazard', s.hazard, left && right]]) {
      $(id).setAttribute('aria-pressed', active);
      $(id).classList.toggle('lit', on);
    }
    const before = !!this.blinking;
    this.blinking = left || right;
    return before !== this.blinking;
  }

  /** After a hard hit the view from the cabin is blurred and dark at the edges for a moment. */
  daze(k) {
    if (k === this.dazed) return;
    this.dazed = k;
    const el = $('daze');
    el.hidden = k === 0;
    el.style.setProperty('--k', k.toFixed(3));
  }

  toast(html, ms = 1800) {
    clearTimeout(this.toastTimer);
    this.hintEl.innerHTML = html;
    this.hintEl.classList.remove('faded');
    this.toastTimer = setTimeout(() => this.hintEl.classList.add('faded'), ms);
  }

  ready() {
    this.loadingEl.classList.add('done');
    setTimeout(() => this.loadingEl.remove(), 600);
  }

  set(key, el, prop, value) {
    if (this.shown[key] === value) return; // touch the page only when something changed
    this.shown[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'class') el.className = value;
    else if (prop === 'hidden') el.hidden = value;
    else el.style[prop] = value;
  }

  /**
   * In a slide: where the car goes (the way) and where the front wheels point (now). One on the other, the slide
   * comes to rest. It only shows, the wheels are turned by the driver.
   */
  showCounter(sim, on) {
    const { drift = 0, speed, mode, spec } = sim;
    const much = Math.abs(drift);
    const slides = on && mode.id === 'drift' && speed > 3 && much > (this.counterEl.hidden ? 0.12 : 0.06);
    this.set('counter', this.counterEl, 'hidden', !slides);
    if (!slides) return;
    const lock = Math.max(spec.steer.max, mode.steer.lock[0]) + mode.steer.lock[1];
    const at = (angle) => `translateX(${(Math.max(-1, Math.min(1, -angle / lock)) * 100).toFixed(0)}px)`;
    const now = sim.steer * spec.steer.max;
    this.set('way', this.wayEl, 'transform', at(drift));
    this.set('now', this.nowEl, 'transform', at(now));
    this.set('caught', this.counterEl, 'class', `counter${much > lock ? ' lost' : Math.abs(now - drift) < 0.12 ? ' caught' : ''}`);
  }

  update(dt, car, lever, sensors, session) {
    this.set('speed', this.speedEl, 'text', String(Math.round(car.kmh)));
    this.set('gear', this.gearEl, 'text', car.sim.gearLabel);
    const { rpm } = car.sim.drivetrain;
    const advice = car.sim.drivetrain.advice(car.sim.speed, car.sim.load || 0);
    this.set('advice', this.gearEl, 'class', `dash-gear${advice > 0 ? ' up' : advice < 0 ? ' down' : ''}`);
    if (this.shown.wanted !== advice) {
      this.shown.wanted = advice;
      $('btnGearUp').classList.toggle('wanted', advice > 0);
      $('btnGearDown').classList.toggle('wanted', advice < 0);
    }
    this.set('rpm', this.rpmEl, 'transform', `scaleX(${Math.min(1, rpm / car.spec.engine.redline).toFixed(2)})`);
    this.set('lever', this.leverEl, 'text', lever ? 'R' : 'D');
    this.radar.draw(dt, sensors, session?.fit, session?.target, car.damage, car.rubber);
    this.countFrames(dt);
  }

  /** @param view {yaw: where the camera looks} @param position of the car: {x, z, up} */
  updateTask(session, view, position) {
    this.set('timer', this.timerEl, 'text', clock(session.time));
    this.set('late', this.timerEl, 'class', session.time > session.level.par ? 'late' : '');
    const { next } = session;
    const turn = next === session.target && session.level.way?.(position);
    const dx = next.x - position.x;
    const dz = next.z - position.z;
    const d = Math.hypot(dx, dz);
    const far = d > 7 || turn;
    this.point(view, far && { dx: turn ? turn.x - position.x : dx, dz: turn ? turn.z - position.z : dz, d });
    this.showFit(session);
  }

  /** The same for a trip in the city. @param guide {x, z, d}: next point of the route, metres to go */
  updateTrip(dt, session, view, pose, guide, city) {
    const far = guide.d > 7 && session.state === 'drive';
    this.point(view, far && { dx: guide.x - pose.x, dz: guide.z - pose.z, d: guide.d });
    this.set('street', this.streetEl, 'text', here.streetAt(pose.x, pose.z, pose.up));
    this.map.draw(dt, pose, city.route, city.spot, city.traffic.cars);
    this.showFit(session);
  }

  point(view, to) {
    this.set('compass', this.compassEl, 'hidden', !to);
    if (!to) return;
    this.set('turn', this.arrowEl, 'transform', `rotate(${Math.round(((view.yaw - Math.atan2(to.dx, to.dz)) * 180) / Math.PI)}deg)`);
    const d = to.d > 100 ? Math.round(to.d / 10) * 10 : Math.round(to.d);
    this.set('distance', this.distanceEl, 'text', d < 1000 ? `${d} м` : `${(d / 1000).toFixed(1).replace('.', ',')} км`);
  }

  showFit(session) {
    const { fit } = session;
    let text = '';
    let kind = '';
    if (session.state === 'done' && !session.event) {
      text = 'Приехали';
      kind = ' good';
    } else if (fit?.wrongWay) {
      text = session.level?.mode === 'tail' ? 'Здесь нужно встать задним ходом' : 'Здесь нужно встать передом';
      kind = ' bad';
    } else if (fit?.ok) {
      text = session.hold > 0 ? 'Стойте на месте' : 'Вы на месте, остановитесь';
      kind = ' good';
    }
    this.set('status', this.statusEl, 'hidden', !text);
    if (!text) return;
    this.set('statusText', this.statusText, 'text', text);
    this.set('statusKind', this.statusEl, 'class', 'status' + kind);
    this.set('hold', this.holdEl, 'transform', `scaleX(${session.progress.toFixed(2)})`);
  }

  countFrames(dt) {
    this.acc += dt;
    this.frames++;
    if (this.acc < 0.5) return;
    this.fpsEl.textContent = `${Math.round(this.frames / this.acc)} FPS`;
    this.acc = this.frames = 0;
  }

  fatal(message) {
    const el = $('fatal');
    el.hidden = false;
    el.textContent = message;
    if (this.loadingEl.isConnected) this.loadingEl.remove();
  }
}
