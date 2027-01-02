// Everything the player does with a standing car: doors, petrol, the car wash.
import * as THREE from 'three';
import { here } from '../city/here.js';
import { Hose } from '../city/Hose.js';
import { roubles } from '../game/money.js';
import { CAN, DELIVERY, Filling, LOW, NEAT, PETROL, WASH, Washing, burn, clean, soiled, wordsOf } from '../game/upkeep.js';
import { isDoor, roomFor } from '../vehicle/Panels.js';
import { WHEELS } from '../vehicle/Rubber.js';
import { CareSheet } from '../ui/CareSheet.js';

const STANDING = 0.3; // m/s
const DRIVING = 1.2; // from here on whatever is open falls shut
const comma = (n) => n.toFixed(1).replace('.', ',');
const SPARE = 4.4; // seconds to change a wheel
const JACK = 0.075; // metres that the corner is lifted
const PASS = ['Пена', 'Щётки', 'Чистая вода'];

export class Care {
  /** @param game Game */
  constructor(game) {
    this.game = game;
    this.hose = new Hose();
    game.scene.add(this.hose.group);
    this.sheet = new CareSheet((act) => !game.paused && this.act(act));
    this.ray = new THREE.Raycaster();
    this.doors = false; // is the scheme with the doors asked for?
    this.bindTap(game.canvas);
  }

  get car() {
    return this.game.car;
  }

  /** Petrol and dirt of the car that is driven. */
  get state() {
    return this.game.progress.now;
  }

  get panels() {
    return this.car.model.panels;
  }

  get standing() {
    return Math.abs(this.car.sim.speed) < STANDING;
  }

  /** Kilometres that are left in the tank. */
  get reach() {
    const { tank, range } = this.car.spec;
    return (this.state.fuel / tank) * range;
  }

  // ---------------------------------------------------------------- doors, bonnet, boot

  /** A tap on the car itself opens what was tapped. */
  bindTap(canvas) {
    let from = null;
    canvas.addEventListener('pointerdown', (e) => (from = e.isPrimary ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null));
    canvas.addEventListener('pointerup', (e) => {
      if (!from || e.timeStamp - from.at > 400 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) return;
      const { game } = this;
      if (!game.paused && game.mode === 'free' && this.standing && game.cameraController.view.id !== 'cockpit') this.tap(e.clientX, e.clientY);
    });
  }

  tap(clientX, clientY) {
    const { canvas, camera } = this.game;
    const r = canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), camera);
    const name = this.car.model.panelAt(this.ray);
    if (name) this.toggle(name);
  }

  /** @returns true when it moves */
  toggle(name, quiet = false) {
    const p = this.panels.get(name);
    if (!p || this.washing) return false;
    if (p.goal) return this.panels.set(name, false);
    const ok = this.panels.set(name, true, roomFor(p, this.car.spec, this.car.sim));
    if (!ok && !quiet) this.say(isDoor(name) ? 'Дверь не открыть: рядом нет места' : 'Багажник не открыть: сзади нет места');
    return ok;
  }

  /** Opens everything, or shuts it when something is open. */
  toggleAll() {
    if (this.panels.anyOpen) this.panels.shutAll();
    else for (const n of this.panels.names) this.toggle(n, true);
  }

  say(text) {
    if (this.game.menu.open) this.game.menu.notice(text);
    else this.game.hud.toast(text, 2600);
  }

  /** The button and the key: the scheme of the car comes and goes. */
  toggleSheet() {
    const { game } = this;
    if (game.mode !== 'free' || this.washing) return;
    if (!this.standing) return game.hud.toast('Сначала остановитесь');
    this.doors = !this.doors;
  }

  // ---------------------------------------------------------------- what the sheet offers

  act(act) {
    const { game } = this;
    game.sound.unlock();
    if (act === 'all') this.toggleAll();
    else if (act === 'shut') this.toggleSheet();
    else if (act === 'full') this.fill(Infinity);
    else if (act === 'can') this.fill(CAN);
    else if (act === 'stop') this.endFilling();
    else if (act === 'wash') this.wash();
    else if (act === 'spare') this.changeWheel();
    else if (act === 'next' || act === 'prev') this.game.changeCar(act === 'next' ? 1 : -1);
    else this.toggle(act);
  }

  /** The key for whatever the sheet offers first. */
  main() {
    const act = this.sheet.first;
    if (act) this.act(act);
  }

  /** What to show now: [kind, data], or null. */
  offer() {
    const { game, state, car } = this;
    if (game.mode !== 'free') return null;
    if (this.washing) return ['washing', { title: PASS[Math.min(2, this.washing.pass.i)], share: this.washing.progress }];
    const { tank } = car.spec;
    if (this.filling) return ['filling', { words: wordsOf(car.spec), litres: comma(this.filling.litres), cost: roubles(this.filling.cost), share: state.fuel / tank }];
    if (this.changing) return ['spare', { title: `${WHEELS[this.changing.i]} колесо`, share: this.changing.time / SPARE }];
    if (!this.standing) return null;
    const { flat } = car.rubber;
    if (flat >= 0) return ['flat', { title: 'Колесо пробито', which: WHEELS[flat] }];
    if (this.doors) return ['doors', { spec: car.spec, names: this.panels.names, open: this.panels.names.filter((n) => this.panels.isOpen(n)) }];
    const pose = car.sim.pose();
    const { money } = game.progress;
    if (game.city.atSalon(pose)) {
      const own = game.progress.mine;
      return ['salon', { name: car.spec.name, at: `${own.indexOf(car.spec.id) + 1}\u00a0из\u00a0${own.length}`, off: !!game.swapping || own.length < 2 }];
    }
    if (game.city.atWash(pose) && state.dirt > 0.02) return ['wash', { price: roubles(WASH), can: money >= WASH, dirty: !clean(state.dirt) }];
    if (game.city.atPump(pose) && tank - state.fuel > 0.5) {
      const cost = (want) => new Filling(car.spec, state.fuel, want, money).goal;
      const [full, can] = [cost(Infinity), cost(CAN)];
      return ['pump', { words: wordsOf(car.spec), fuel: Math.round(state.fuel), tank, share: state.fuel / tank, full: { litres: full, all: full > tank - state.fuel - 0.1, cost: roubles(Math.min(money, Math.round(full * PETROL))) }, can: full - can > 1 && { litres: can, cost: roubles(Math.min(money, Math.round(can * PETROL))) } }];
    }
    return null;
  }

  // ---------------------------------------------------------------- tyres

  /** In the city every car keeps its tyres; tasks and contests are driven on new ones. */
  fitTyres() {
    const { game, car } = this;
    const kept = game.mode === 'free' || game.mode === 'menu';
    if (this.fitted === car.sim && this.kept === kept) return;
    this.fitted = car.sim;
    this.kept = kept;
    car.rubber.load(kept ? game.progress.state[car.spec.id].tyres : null);
    car.rubber.fit(car.sim);
  }

  /** New tyres all round. @param id of a car in the garage */
  renewTyres(id) {
    const { game, car } = this;
    delete game.progress.state[id].tyres;
    if (car.spec.id === id) {
      car.rubber.renew();
      car.rubber.fit(car.sim);
    }
    this.worn = false;
    game.progress.save();
  }

  changeWheel() {
    const i = this.car.rubber.flat;
    if (i < 0 || this.changing || !this.standing) return;
    this.changing = { i, time: 0 };
    this.game.input.releaseAll();
    this.game.sound.gear();
  }

  /** Once per step: the jack lifts the corner, the wheel comes off and another one goes on. */
  jack(h) {
    const { changing, car, game } = this;
    const { i } = changing;
    const before = changing.time;
    changing.time += h;
    const at = (t) => before < t && changing.time >= t;
    for (const t of [0.9, 1.3, 2.9, 3.3]) if (at(t)) game.sound.gear();
    if (at(2.2)) car.rubber.change(i);
    car.model.wheels[i].spin.visible = changing.time < 1.6 || changing.time > 2.3;
    const k = Math.min(1, changing.time / 0.8, Math.max(0, (SPARE - changing.time) / 0.8));
    const s = k * k * (3 - 2 * k);
    car.sim.suspension.sink[i] += (-JACK - car.sim.suspension.sink[i]) * s;
    if (Math.abs(car.sim.speed) > 0.8) return this.endChange(); // somebody drives off
    if (changing.time < SPARE) return;
    this.endChange();
    this.keepTyres();
    game.sound.repaired();
    if (car.rubber.flat < 0) game.hud.toast('Запаска стоит, можно ехать', 2600);
  }

  endChange() {
    if (!this.changing) return;
    this.car.model.wheels[this.changing.i].spin.visible = true;
    this.changing = null;
    this.car.rubber.fit(this.car.sim);
  }

  keepTyres() {
    this.state.tyres = this.car.rubber.save();
  }

  /** Wear and punctures, once per step. */
  drive(h) {
    const { game, car } = this;
    const { rubber, sim } = car;
    const hurt = rubber.step(h, sim, (x, z) => game.debris.prick(x, z));
    if (this.changing) this.jack(h);
    if (hurt) {
      const wheel = `${WHEELS[hurt.i].toLowerCase()} колесо`;
      const what = { kerb: `Пробито ${wheel}`, nail: `Осколок в шине: ${wheel} спускает`, worn: `Шина стёрлась до дыр: лопнуло ${wheel}` }[hurt.why];
      game.hud.toast(`${what}. Остановитесь, чтобы поставить <b>запаску</b>`, 4600);
      if (hurt.why === 'nail') game.sound.hiss(0.5, 1.6);
      else game.sound.burst();
    }
    // a flat tyre slaps the road once in every turn
    for (let i = 0; i < 4; i++) {
      if (sim.tyres.limp[i] < 0.5 || Math.abs(sim.speed) < 1) continue;
      const turns = Math.floor(sim.spin[i] / (2 * Math.PI));
      if (turns !== this.slap) game.sound.thump(Math.min(0.6, 0.2 + Math.abs(sim.speed) * 0.02), !!car.model.interior, false);
      this.slap = turns;
      break;
    }
    if (!this.worn && rubber.worst > 0.75) {
      this.worn = true;
      game.hud.toast('Шины почти стёрлись, машина скользит. Новые ставят в <b>автосервисе</b> и в гараже', 4600);
    }
    if ((this.sinceKept = (this.sinceKept || 0) + h) > 1) {
      this.sinceKept = 0;
      this.keepTyres();
    }
  }

  // ---------------------------------------------------------------- petrol

  fill(want) {
    const { game, car } = this;
    const pump = game.city.atPump(car.sim.pose())?.pump;
    if (!pump || this.filling) return;
    this.filling = new Filling(car.spec, this.state.fuel, want, game.progress.money);
    const { outline, length, flap } = car.spec;
    const half = Math.max(...outline.map(([, w]) => w));
    const local = new THREE.Vector3(-half + 0.02, flap[1], length / 2 - flap[0]);
    const place = local.applyQuaternion(car.quaternion).add(car.position);
    const out = new THREE.Vector3(-1, 0, 0).applyQuaternion(car.quaternion);
    const over = (pump.x - car.position.x) * out.x + (pump.z - car.position.z) * out.z < 0;
    this.hose.connect(pump, place, out, over);
    game.sound.door(true, 0.5);
  }

  endFilling() {
    const { filling, game } = this;
    if (!filling) return;
    this.filling = null;
    this.hose.away();
    game.sound.door(false, 0.5);
    this.warned = 0;
    if (filling.litres < 0.05) return;
    const paid = game.progress.pay(filling.cost);
    if (game.mode === 'free') game.hud.toast(`${wordsOf(this.car.spec).poured} ${comma(filling.litres)} ${wordsOf(this.car.spec).unit}: <b>−${roubles(paid)}</b>`, 2800);
  }

  /** Petrol brought to the car. */
  deliver() {
    const { game, state, car } = this;
    const litres = Math.min(CAN, car.spec.tank - state.fuel);
    state.fuel += litres;
    this.warned = 0;
    const paid = game.progress.pay(Math.round(litres * PETROL) + DELIVERY);
    game.sound.gate();
    game.hud.toast(`${wordsOf(car.spec).brought} ${comma(litres)} ${wordsOf(car.spec).unit}${wordsOf(car.spec).what}: <b>−${roubles(paid)}</b>`, 3200);
  }

  get needsDelivery() {
    return this.state.fuel < this.car.spec.tank * LOW;
  }

  // ---------------------------------------------------------------- the car wash

  wash() {
    const { game, car, state } = this;
    if (this.washing || game.progress.money < WASH || !game.city.atWash(car.sim.pose())) return;
    this.panels.shutAll();
    this.doors = false;
    const { outline, length, glass: [a, b], levels, roof } = car.spec;
    const { x, yaw } = car.sim.pose();
    this.washing = new Washing(state.dirt, length / 2 + 0.45);
    const [low, high] = [levels[3], roof.y + roof.half[1] + 0.1];
    this.job = {
      washing: this.washing, x, yaw,
      half: Math.max(...outline.map(([, w]) => w)),
      height: (z) => low + (high - low) * THREE.MathUtils.smoothstep(-z, -a, -b),
    };
    state.dirt = 0; // paid for: leaving early does not bring the dirt back
    game.progress.pay(WASH);
    game.input.releaseAll();
    if (game.cameraController.view.id !== 'cockpit') game.cameraController.showcase({ x, z: car.position.z, yaw: yaw + Math.PI, distance: 9.4, pitch: 0.2, sway: 0.13 });
  }

  endWashing() {
    const { game } = this;
    this.washing = this.job = null;
    if (game.cameraController.show) game.cameraController.showcase(null);
    game.sound.gate();
    game.hud.toast(`Машина чистая. Пока она такая, за поездки платят на <b>${NEAT * 100}% больше</b>`, 4200);
  }

  // ---------------------------------------------------------------- the clock

  /** The car in use was changed, moved or left: everything shut, nothing in progress. */
  reset() {
    this.endFilling();
    this.endChange();
    this.washing = this.job = null;
    this.doors = false;
    this.panels.reset();
    this.panels.sounds.length = 0;
    this.warned = 0;
    this.car.sim.dry = false;
    this.sheet.show(null);
    this.showDirt();
  }

  showDirt() {
    const { progress } = this.game;
    this.shown = progress.state[this.car.spec.id].dirt;
    this.car.model.setDirt(this.shown);
  }

  /** Once per physics step while driving around the city. */
  step(h) {
    const { game, car, state } = this;
    const { sim } = car;
    const metres = Math.abs(sim.speed) * h;
    if (!this.filling && !this.washing) state.fuel = Math.max(0, state.fuel - burn(car.spec, metres, sim.load || 0, h));
    sim.dry = state.fuel <= 0;
    if (!this.washing) this.drive(h);
    if (metres > 0.002 && !this.washing) {
      const { x, z } = car.position;
      state.dirt = soiled(state.dirt, metres, { rain: game.air.rain, grass: here.onGrass(x, z) });
    }
    const level = state.fuel <= 0 ? 2 : state.fuel < car.spec.tank * LOW ? 1 : 0;
    if (level > (this.warned || 0)) {
      this.warned = level;
      game.hud.toast(level === 2 ? `${wordsOf(car.spec).empty}, машина еле ползёт. Доберитесь до <b>заправки</b> или закажите ${car.spec.electric ? 'зарядку' : 'бензин'} на паузе` : `${wordsOf(car.spec).left} осталось на ${comma(this.reach)} км. <b>Заправка</b> есть на карте`, 5200);
    }
    if (Math.abs(sim.speed) > DRIVING && this.panels.anyOpen) this.panels.shutAll();
    if (Math.abs(sim.speed) > DRIVING) this.doors = false;
  }

  /** Every frame, paused or not. */
  frame(dt) {
    const { game } = this;
    const running = !game.paused && game.mode === 'free';
    this.fitTyres();
    if (running && this.filling) {
      this.state.fuel = this.filling.update(dt);
      if (this.filling.done || !this.standing) this.endFilling();
    }
    if (running && this.washing) {
      this.washing.update(dt);
      const [dirt, foam] = this.washing.look();
      this.car.model.setDirt(dirt, foam);
      if (this.washing.done) this.endWashing();
    } else if (!this.washing && Math.abs((this.shown ?? 0) - game.progress.state[this.car.spec.id].dirt) > 0.004) this.showDirt();
    const { washes } = game.world;
    const busy = this.job && washes.reduce((a, b) => (Math.abs(b.place.x - this.job.x) < Math.abs(a.place.x - this.job.x) ? b : a));
    for (const w of washes) w.update(running ? dt : 0, w === busy ? this.job : null, game.camera.position);
    for (const { name, open } of this.panels.sounds.splice(0)) game.sound.door(open, isDoor(name) ? 1 : 0.7);
    game.sound.works(running && this.filling ? 1 : 0, running && this.washing ? (this.washing.pass.i === 1 ? 0.6 : 1) : 0);
    if (running) {
      this.sheet.show(this.offer());
      this.car.fuel = this.state.fuel / this.car.spec.tank;
      game.hud.setFuel(this.state.fuel / this.car.spec.tank, this.standing && !this.washing, this.doors);
    }
  }
}
