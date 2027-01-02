// The screens over the scene: start, list of tasks, task card, pause, crash, result.
import { CHAPTERS, LEVELS } from '../game/levels.js';
import { PRECISE } from '../game/Session.js';
import { TOWING, repairCost, roubles } from '../game/money.js';
import { CARS, PAINTS, RIM_COLORS, SEDAN, TINTS, carById, power, rimsOf, turningCircle } from '../vehicle/specs.js';
import { DELIVERY, CAN, PETROL, WASH, clean } from '../game/upkeep.js';
import { eventCard, eventResult, stageResult, eventsScreen } from './races.js';
import { TIMES, WEATHERS, hardship } from '../world/atmosphere.js';
import { VIEWS } from './CityMap.js';
import { BANNERS, SPOILERS, WRAPS, WRAP_COLORS, nameOn } from '../vehicle/styling.js';
import { SETUP, STEPS, UPGRADES, presetsOf, rangeOf, sprint, stopping, tune } from '../vehicle/tuning.js';
import { DEGREE, DRIFT, DRIFTS, MODES, TAIL, modeById } from '../vehicle/modes.js';
import { COMPOUNDS, compoundById } from '../vehicle/compounds.js';
import { KINDS, DIGITS, LETTERS, REGIONS, codesOf, isPlate, kindOf, paintPreview, randomPlate, recast, regionOf, spaced } from '../vehicle/plates.js';
import { Rubber } from '../vehicle/Rubber.js';
import { manners } from '../vehicle/Suspension.js';

const CRASH = {
  car: 'Вы задели припаркованную машину.',
  pole: 'Вы задели столб или дерево.',
  cone: 'Вы сбили конус.',
  barrier: 'Вы задели ограждение.',
  wall: 'Вы врезались в стену.',
  object: 'Вы врезались в препятствие.',
};
const STALL_PAINT = ['#b01822', '#2a5d93', '#dfe1e2', '#54585d', '#24402f', '#8f8167'];

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const points = (pts) => pts.map(([x, z]) => `${(x * 10).toFixed(1)},${(-z * 10).toFixed(1)}`).join(' ');
/** The car from above, nose up. */
export const carSvg = (color, { outline, glass: [a, b, c, d] } = SEDAN) => {
  const body = [...outline.map(([z, w]) => [w, z]), ...[...outline].reverse().map(([z, w]) => [-w, z])];
  const nose = outline[0][0] * 10;
  return `<svg class="car" viewBox="-11 -25 22 50" aria-hidden="true">
  <polygon points="${points(body)}" fill="${color}" stroke="rgba(0,0,0,.45)" stroke-width=".6"/>
  <polygon points="${points([[-0.72, a], [0.72, a], [0.6, b], [-0.6, b]])}" fill="#12161b"/>
  <polygon points="${points([[-0.56, c], [0.56, c], [0.66, d], [-0.66, d]])}" fill="#12161b"/>
  <rect x="-6" y="${-b * 10 + 0.5}" width="12" height="${(b - c) * 10 - 1}" rx="1.500" fill="rgba(0,0,0,.16)"/>
  <path d="M-7.500 ${1.8 - nose}l3.200-1M7.500 ${1.8 - nose}l-3.200-1" stroke="#fff" stroke-width="1.400" stroke-linecap="round"/>
</svg>`;
};

/** "ночь, дождь" */
const skyWords = ({ time, weather }) => `${nameOf(TIMES, time)}, ${nameOf(WEATHERS, weather)}`;

const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const comma = (n, digits = 1) => n.toFixed(digits).replace('.', ',');
const DRIVE = { rear: 'задний', front: 'передний', all: 'полный' };

/** Pictures of the cars, made by tools/photos.mjs. */
const PHOTOS = import.meta.glob('./photos/*.webp', { eager: true, query: '?inline', import: 'default' });

/** A rim from the front, drawn with the same number of arms as the 3D one. */
function rimSvg(id) {
  const arm = (a, d, w) => `<path d="${d}" transform="rotate(${a})" stroke-width="${w}"/>`;
  const ring = (n, d, w, shift = 0) => Array.from({ length: n }, (_, i) => arm((i * 360) / n + shift, d, w)).join('');
  const straight = 'M0-3V-16';
  const arms = {
    m4: () => ring(5, 'M-1.400-3L-2.700-10L-6-14.800M-2.700-10L-.800-15.800M1.400-3L2.700-10L6-14.800M2.700-10L.800-15.800', 1.3),
    e: () => ring(5, 'M-1.800-3L-3.600-15.600M1.800-3L3.600-15.600', 2.3) + ring(5, 'M0-4V-9', 1, 36),
    lc: () => ring(5, 'M-2.200-3L-2.900-15.700M2.200-3L2.900-15.700M-2.500-9H2.500', 2.1),
    turbo: () => ring(5, 'M-1-3L-4.200-15.200M1-3L-.600-15.900', 1.9),
    gt: () => ring(5, 'M-1.600-3L-3.900-15.400L0-8L3.900-15.400L1.600-3', 1.7),
    amg: () => ring(5, 'M-1.600-3L-4.600-15.100M1.600-3L4.600-15.100M0-5V-15.900', 1.5),
    gtx: () => ring(5, 'M-1.400-3L-6.200-14.200L-1.500-15.800L1.400-3', 1.6),
    comb: () => ring(9, 'M0-4V-16', 1.6),
    disc: () => '<circle r="12.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle r="5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    zenix: () => ring(5, 'M-1.500-3L-3.800-15.400M1.500-3L3.800-15.400M0-6V-15.900', 1.7),
    six: () => ring(6, 'M-1.500-3L-2.800-16L2.800-16L1.500-3', 1.7),
    magnum: () => ring(5, 'M-2.200-3.500L-3.400-15.600L3.400-15.600L2.200-3.500', 2.6),
    supra: () => ring(5, 'M-1.700-3L-3-15.600L3-15.600L1.700-3', 1.9),
    cross: () => ring(10, 'M0-3L-3.400-15.600M0-3L3.400-15.600', 1.2),
    facet: () => ring(5, 'M-1.400-3L-4.600-15.100M1.400-3L4.600-15.100M-3.400-9.600L0-15.900L3.400-9.600', 1.5),
    fan: () => ring(15, 'M0-3V-15.800', 0.9),
    twelve: () => ring(12, 'M0-3V-15.800', 1),
    blade: () => ring(7, 'M-2-3L-3.200-15.700M2-3L3.200-15.700', 1.6),
    duo: () => ring(6, 'M-2.200-3L-3-15.600M2.200-3L3-15.600', 1.8),
    sline: () => ring(5, 'M-2.400-3L-5.200-14.600L-1.200-15.700M2.400-3L.800-11', 1.8),
    twin: () => ring(5, straight, 1.9, -8) + ring(5, straight, 1.9, 8),
    star: () => ring(5, straight, 4.6),
    eight: () => ring(8, straight, 2.6),
    steel: () => '<circle r="15.500" fill="currentColor" stroke="none"/>' + ring(16, 'M0-10.500V-13.500', 1.7).replaceAll('<path', '<path class="gap"') + '<circle class="gap" r="6.500" stroke-width=".8"/>',
    aero: () => '<circle r="16" fill="currentColor" stroke="none"/>' + ring(10, 'M0-7V-14.500', 1.1).replaceAll('<path', '<path class="gap"'),
    multi: () => ring(15, straight, 1.2),
    turbine: () => ring(10, 'M0-3Q0-9 5.500-15', 2.4),
    mesh: () => ring(10, 'M0-3Q0-8 4.500-15.400', 1.1) + ring(10, 'M0-3Q0-8-4.500-15.400', 1.1),
  }[id]();
  return `<svg class="wheel" viewBox="-20 -20 40 40" aria-hidden="true"><circle class="behind" r="19.500"/><g fill="none" stroke="currentColor">${arms}<circle r="16" stroke-width="1.300"/></g><circle r="3.600" fill="currentColor"/></svg>`;
}
/** Little pictures for the hours and the weather. */
const SKIES = {
  day: '<circle class="sun" cx="24" cy="18" r="7"/>',
  sunset: '<circle class="sun" cx="24" cy="29" r="8"/><path class="land" d="M4 29.500h40"/>',
  night: '<path class="moon" d="M29 9a11 11 0 1 0 6 18.500A12.500 12.500 0 0 1 29 9z"/><circle class="moon" cx="10" cy="11" r="1.200"/><circle class="moon" cx="38" cy="13" r="1.500"/>',
  clear: '<circle class="sun" cx="24" cy="19" r="7"/><path class="ray" d="M24 4v4M24 30v4M9 19h4M35 19h4M13.500 8.500l2.800 2.800M31.700 26.700l2.800 2.800M34.500 8.500l-2.800 2.800M16.300 26.700l-2.800 2.800"/>',
  cloudy: '<path class="cloud" d="M14 29a7 7 0 0 1 .8-13.900A10 10 0 0 1 34 14.200a7.500 7.500 0 0 1 .5 14.800z"/>',
  rain: '<path class="cloud" d="M14 23a6.500 6.500 0 0 1 .8-12.900A10 10 0 0 1 34 9.200a7 7 0 0 1 .5 13.800z"/><path class="drop" d="M16 27l-2 6M25 27l-2 6M34 27l-2 6"/>',
  fog: '<path class="mist" d="M9 11h22M15 18h25M7 25h27M17 32h20"/>',
};
const skyPic = (id) => `<svg class="skypic" viewBox="0 0 48 38" aria-hidden="true">${SKIES[id]}</svg>`;
const nameOf = (list, id) => list.find((x) => x.id === id).name.toLowerCase();

const lower = (t) => t[0].toLowerCase() + t.slice(1);

const star = (on) => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.300l2.950 6.200 6.750.86-4.970 4.660 1.290 6.700L12 17.430 5.980 20.720l1.290-6.700L2.300 9.360l6.750-.86z"/></svg>`;
const stars = (n) => `<span class="stars" role="img" aria-label="Звёзды: ${n} из 3">${[1, 2, 3].map((i) => star(i <= n)).join('')}</span>`;
const button = (act, text, kind = '') => `<button type="button" class="act ${kind}" data-act="${act}">${text}</button>`;

/** How the car slides, by its driven wheels. */
const DRIVES = {
  rear: 'Привод задний: резкий газ в повороте срывает корму.',
  front: 'Привод передний: под газом машину тянет наружу, в занос её пускает ручник.',
  all: 'Привод полный: держится дольше всех, в занос идёт с ручника и под полным газом.',
};

export class Menu {
  /** @param progress Progress @param on {act: fn} called with the value after the colon in data-act */
  constructor(progress, on) {
    this.progress = progress;
    this.tab = 'look'; // of the garage: 'look', 'style', 'springs', 'tuning' or 'plate'
    this.root = document.getElementById('menu');
    this.root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (e.target.id === 'bigmap') return on.place(e.clientX, e.clientY);
      if (!el || el.getAttribute('aria-disabled') === 'true') return;
      const [act, value] = el.dataset.act.split(':');
      on.any();
      on[act]?.(value);
    });
    this.root.addEventListener('change', (e) => {
      const act = e.target.dataset?.pick;
      if (act) on[act]?.(e.target.value);
    });
    // the free part of the garage screen turns the car
    let held = null;
    let still = null; // where the finger came down: a tap opens a door
    this.root.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'garage' || e.target !== this.root) return;
      held = [e.clientX, e.clientY];
      still = { at: e.timeStamp, x: e.clientX, y: e.clientY };
      this.root.setPointerCapture?.(e.pointerId);
    });
    this.root.addEventListener('pointerup', (e) => {
      if (held && e.timeStamp - still.at < 400 && Math.hypot(e.clientX - still.x, e.clientY - still.y) < 9) on.tap(e.clientX, e.clientY);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (!held) return;
      on.spin(e.clientX - held[0], e.clientY - held[1]);
      held = [e.clientX, e.clientY];
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) this.root.addEventListener(t, () => (held = null));
  }

  get open() {
    return this.screen || null;
  }

  show(screen, html) {
    this.screen = screen;
    this.root.className = `menu ${screen}`;
    this.root.innerHTML = html;
    this.root.hidden = false;
    this.root.scrollTop = 0;
    document.body.classList.add('in-menu');
    this.root.querySelector('.main')?.focus({ preventScroll: true });
  }

  hide() {
    this.screen = null;
    this.root.hidden = true;
    this.root.innerHTML = '';
    document.body.classList.remove('in-menu');
  }

  switches() {
    const s = this.progress.settings;
    const one = (key, text) => `<button type="button" class="switch" role="switch" aria-checked="${s[key]}" data-act="toggle:${key}"><i></i>${text}</button>`;
    return `<details class="settings"><summary>Настройки</summary><div class="switches">${one('sound', 'Звук')}${one('manual', 'Механическая коробка')}${one('sensors', 'Парктроник')}${one('counter', 'Подсказка руля в DRIFT')}${one('head', 'Живая камера в салоне')}${one('dice', 'Кубики на зеркале')}${one('effects', 'Мягкие тени и свечение')}${one('fps', 'Счётчик кадров')}</div></details>`;
  }

  /** The mode of driving, and how easily the tail of this car lets go. */
  modes() {
    const { car, setup } = this.progress;
    const set = setup[car];
    const row = (act, name, n, far, ends) => {
      const step = (d) => `<button type="button" class="act small nudge" data-act="${act}${d}" ${Math.abs(n + d) > far ? 'disabled' : ''} aria-label="${name} ${ends[d < 0 ? 0 : 1]}">${d < 0 ? '−' : '+'}</button>`;
      const value = !n ? 'обычно' : `${ends[n > 0 ? 1 : 0]}, ${n > 0 ? '+' : '−'}${Math.abs(n)}`;
      return `<li><b>${name}</b><span class="value" role="status">${value}</span>
        <div class="scale">${step(-1)}<span class="ticks" aria-hidden="true">${Array.from({ length: 2 * far + 1 }, (_, i) => `<i class="${i - far === n ? 'on' : i === far ? 'zero' : ''}"></i>`).join('')}</span>${step(1)}</div></li>`;
    };
    const tail = row('tail:', 'Корма срывается', set.tail, TAIL, ['труднее', 'легче']);
    const same = (d) => Object.entries(d.set).every(([k, v]) => set[k] === v);
    const drift = set.mode !== 'drift' ? '' : `<div class="tints presets drifts">${DRIFTS.map((d) => `<button type="button" class="tint" data-act="drifts:${d.id}" aria-pressed="${same(d)}">${d.name}</button>`).join('')}</div>`;
    const rows = set.mode !== 'drift' ? '' : DRIFT.map((d) => row(`drift:${d.id}.`, d.name, set[d.id], DEGREE, d.ends)).join('');
    return `<div class="tints pairs modes">${MODES.map((m) => `<button type="button" class="tint" data-act="mode:${m.id}" aria-pressed="${m.id === set.mode}">${m.name}</button>`).join('')}</div>
      <p class="lead" role="status">${modeById(set.mode).about}.</p>${drift}
      <ul class="tuning springs">${tail}${rows}</ul>`;
  }

  /** Shows the new numbers without rebuilding the screen. */
  refreshModes() {
    const box = this.root.querySelector('.slides');
    if (!box) return;
    const act = document.activeElement?.dataset?.act;
    box.innerHTML = this.modes();
    if (act) box.querySelector(`[data-act="${act}"]`)?.focus({ preventScroll: true });
  }

  /** Shows the new state of a switch without rebuilding the screen. */
  refreshSwitch(key) {
    this.root.querySelector(`[data-act="toggle:${key}"]`)?.setAttribute('aria-checked', this.progress.settings[key]);
  }

  home() {
    const p = this.progress;
    const n = p.next;
    const finished = !!p.levels[LEVELS.length];
    const first = !Object.keys(p.levels).length;
    const main = finished ? button('levels', 'Выбрать задание', 'main') : button(`level:${n}`, first ? 'Начать с первого задания' : `Продолжить: ${n}. ${LEVELS[n - 1].title}`, 'main');
    this.show('home', `<div class="panel">
      <h1>Парковка</h1>
      <p class="lead">${first ? `${LEVELS.length} заданий от первого заезда до ночного экзамена в дождь. Заденете что-нибудь — начнёте сначала.` : `Собрано звёзд: ${p.stars} из ${LEVELS.length * 3}`}</p>
      <p class="wallet">${roubles(p.money)}</p>
      <div class="acts">${main}${finished ? '' : button('levels', 'Все задания')}${button('random', 'Случайное место')}${button('events', 'Испытания и гонки')}${button('free', 'Кататься по городу')}${button('garage', `Гараж: ${carById(p.car).name}`)}${button('sky', `Погода: ${this.skyName()}`)}</div>
      ${this.switches()}<p class="notice" role="status" hidden></p></div>`);
  }

  skyName() {
    return this.progress.sky.vary ? 'меняется' : skyWords(this.progress.sky);
  }

  /** The hour and the weather; the scene behind the panel changes at once. */
  sky() {
    const s = this.progress.sky;
    const old = this.screen === 'sky' && this.root.querySelector('.panel');
    const scroll = old ? old.scrollTop : 0;
    const focus = old && document.activeElement?.dataset?.act;
    const pick = (act, list, now) => `<div class="skies ${act}">${list.map((x) => `<button type="button" class="tint ${x.id}" data-act="${act}:${x.id}" aria-pressed="${x.id === now}">${skyPic(x.id)}${x.name}</button>`).join('')}</div>`;
    const extra = Math.round(hardship(s) * 100);
    const notes = [];
    if (s.weather === 'rain') notes.push('Дорога мокрая: тормозной путь длиннее, а время на медали в испытаниях дано с запасом.');
    if (s.weather === 'fog') notes.push('Видно метров на сто.');
    if (extra) notes.push(`За поездки по городу платят на ${extra}% больше.`);
    this.show('sky', `<div class="panel"><h1>Погода</h1>
      <h3>Время суток</h3>${pick('time', TIMES, s.time)}
      <h3>За окном</h3>${pick('weather', WEATHERS, s.weather)}
      <p class="lead" role="status">${notes.join(' ') || 'Сухая дорога и хорошая видимость.'}</p>
      <div class="switches"><button type="button" class="switch" role="switch" aria-checked="${s.vary}" data-act="vary"><i></i>Менять перед каждым заездом</button></div>
      <div class="acts">${button('skydone', 'Готово', 'main')}</div></div>`);
    if (old) {
      this.root.querySelector('.panel').scrollTop = scroll;
      if (focus) this.root.querySelector(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
    }
  }

  /** @param id the car on show; it is the chosen one only when it is owned */
  garage(id) {
    const p = this.progress;
    const car = carById(id);
    const own = p.has(car);
    const old = this.screen === 'garage' && this.root.querySelector('.panel');
    const scroll = old && this.shownTab === this.tab ? old.scrollTop : 0;
    const along = (old && old.querySelector('.cars')?.scrollLeft) || null;
    const focus = old && this.root.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    // who is who at a glance: a photo, the make and the model
    const card = (c) => {
      const [make, ...model] = c.name.split(' ');
      return `<button type="button" class="pickcar ${p.has(c) ? '' : 'locked'}" data-act="car:${c.id}" aria-pressed="${c.id === id}" aria-label="${c.name}${p.has(c) ? '' : `, стоит ${roubles(c.price)}`}">
        <img src="${PHOTOS[`./photos/${c.id}.webp`]}" alt="" width="320" height="160" draggable="false"><span>${make}</span><b>${model.join(' ')}</b>${p.has(c) ? '' : `<i>${c.price / 1000} тыс.</i>`}</button>`;
    };
    const fact = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
    const tab = (name, text) => `<button type="button" class="tab" data-act="tab:${name}" aria-pressed="${this.tab === name}">${text}</button>`;
    const spec = p.specOf(id);
    const page = { springs: () => this.springs(car, spec), tuning: () => this.tuning(car), style: () => this.styling(id), look: () => this.wardrobe(id), plate: () => `<div class="plates">${this.plate(id)}</div>` };
    this.show('garage', `<div class="panel">
      <header>${button('home', 'Назад', 'small')}<h1>Гараж</h1><span class="total">${roubles(p.money)}</span></header>
      ${CARS.length > 1 ? `<div class="cars">${CARS.map(card).join('')}</div>` : ''}
      <h2>${car.name}</h2>
      ${own ? `<div class="tabs">${tab('look', 'Вид')}${tab('style', 'Стайлинг')}${tab('springs', 'Ходовая')}${tab('tuning', 'Тюнинг')}${tab('plate', 'Номер')}</div>${page[this.tab]()}` : `<p class="lead">${car.about}</p>${this.offer(car.price, `buycar:${id}`, 'Купить')}`}
      ${own ? `<p class="lead story">${car.about}</p>` : ''}
      <dl class="facts">${fact('Длина', `${comma(car.length, 2)} м`)}${fact('Разворот', `${comma(turningCircle(car))} м`)}${fact('Мощность', `${power(spec)} л. с.`)}${fact('До 100 км/ч', `${comma(sprint(spec))} с`)}${fact('Масса', `${spec.mass} кг`)}${fact('Привод', DRIVE[car.drive])}</dl>
      ${car.credit ? `<p class="credit">${car.credit}</p>` : ''}
      <p class="notice" role="status" hidden></p></div><div class="openall"><span>Нажмите на дверь, капот или багажник</span><div>${button('rev', 'Завести', 'small')}${button('panels', this.ajar ? 'Закрыть всё' : 'Открыть всё', 'small')}</div></div>`);
    this.shownTab = this.tab;
    this.paintPlate();
    this.root.querySelector('.panel').scrollTop = scroll;
    // on a phone the cars stand in two long rows: keep the chosen one in view
    const row = this.root.querySelector('.cars');
    if (row) {
      const { offsetLeft, offsetWidth } = row.querySelector('[aria-pressed="true"]');
      const middle = offsetLeft - row.offsetLeft + offsetWidth / 2 - row.clientWidth / 2;
      row.scrollLeft = along ?? middle;
      if (along !== null) row.scrollTo({ left: middle, behavior: 'smooth' });
    }
    if (focus) this.root.querySelector(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** The editor of the number plate: what is typed here goes onto the car with the button. */
  plate(id) {
    const now = this.progress.plates[id];
    if (this.draft?.car !== id) this.draft = { car: id, number: now, slot: 2 };
    const { number, slot } = this.draft;
    const kind = kindOf(number);
    const region = regionOf(number);
    const good = isPlate(number);
    const letter = kind.slots[slot - 2] === 'L';
    const key = (act, value, on, label = value) => `<button type="button" class="key" data-act="${act}:${value}" aria-pressed="${on}" ${label === value ? '' : `aria-label="${label}"`}>${value}</button>`;
    const box = (i) => `<button type="button" class="slot" data-act="slot:${i}" aria-pressed="${i === slot}" aria-label="${kind.slots[i - 2] === 'L' ? 'Буква' : 'Цифра'} ${number[i]}, изменить">${number[i]}</button>`;
    let at = 2;
    const boxes = kind.groups.map((n) => `<span>${Array.from({ length: n }, () => box(at++)).join('')}</span>`).join('');
    return `<div class="mount"><canvas width="1040" height="220" role="img" aria-label="Номер ${spaced(number)}"></canvas></div>
      <p class="lead" role="status">${!good ? 'Номера 000 не бывает, поставьте другие цифры.' : number === now ? 'Этот номер стоит на машине.' : `На машине сейчас ${spaced(now)}.`}</p>
      <h3>Чья машина</h3><div class="tints pairs">${KINDS.map((k) => `<button type="button" class="tint" data-act="platekind:${k.id}" aria-pressed="${k === kind}">${k.name}<small>${k.sample}</small></button>`).join('')}</div>
      <h3><label for="region">Регион</label></h3>
      <select id="region" data-pick="region">${REGIONS.map((r) => `<option value="${r.id}" ${r === region ? 'selected' : ''}>${r.name}, ${codesOf(r)[0]}–${codesOf(r).at(-1)}</option>`).join('')}</select>
      <div class="keys codes">${codesOf(region).map((c) => key('code', c, c === number.slice(0, 2), `Код ${c}`)).join('')}</div>
      <h3>Буквы и цифры</h3><div class="slots">${boxes}</div>
      <div class="keys ${letter ? 'letters' : 'digits'}">${[...(letter ? LETTERS : DIGITS)].map((c) => key('symbol', c, c === number[slot])).join('')}</div>
      <div class="acts twin">${good && number !== now ? button('plateset', 'Установить номер', 'main') : `<button type="button" class="act main" aria-disabled="true">${good ? 'Номер установлен' : 'Установить номер'}</button>`}${button('platenew', 'Случайный')}${button('plateside', this.rear ? 'Показать спереди' : 'Показать сзади')}</div>`;
  }

  paintPlate() {
    const canvas = this.root.querySelector('.mount canvas');
    if (canvas) paintPreview(canvas, this.draft.number);
  }

  /** Something was changed in the editor. */
  redraft(change) {
    Object.assign(this.draft, change);
    const box = this.root.querySelector('.plates');
    if (!box) return;
    const el = document.activeElement;
    const find = !box.contains(el) ? null : el.dataset.act ? `[data-act="${el.dataset.act}"]` : el.id && `#${el.id}`;
    box.innerHTML = this.plate(this.draft.car);
    this.paintPlate();
    if (find) box.querySelector(find)?.focus({ preventScroll: true });
  }

  /** Puts a letter or a digit where the cursor stands and goes on to the next place. */
  symbol(c) {
    const { number, slot } = this.draft;
    const list = kindOf(number).slots[slot - 2] === 'L' ? LETTERS : DIGITS;
    if (!list.includes(c)) return false;
    this.redraft({ number: number.slice(0, slot) + c + number.slice(slot + 1), slot: Math.min(7, slot + 1) });
    return true;
  }

  plateKind(id) {
    this.redraft({ number: recast(this.draft.number, id), slot: 2 });
  }

  plateRegion(id) {
    this.redraft({ number: codesOf(REGIONS.find((r) => r.id === id))[0] + this.draft.number.slice(2) });
  }

  plateCode(code) {
    this.redraft({ number: code + this.draft.number.slice(2) });
  }

  plateRandom() {
    const { number } = this.draft;
    this.redraft({ number: randomPlate(Math.random, { kind: kindOf(number).id, code: number.slice(0, 2) }) });
  }

  /** The keyboard in the editor. @returns true when the key meant something here */
  typed(e) {
    if (this.screen !== 'garage' || !this.root.querySelector('.plates') || e.target.tagName === 'SELECT') return false;
    const { slot } = this.draft;
    const key = /^(?:Key|Digit|Numpad)([A-Z0-9])$/.exec(e.code);
    if (key) return this.symbol(key[1]);
    if (e.code === 'ArrowLeft' || e.code === 'Backspace') return this.redraft({ slot: Math.max(2, slot - 1) }), true;
    if (e.code === 'ArrowRight') return this.redraft({ slot: Math.min(7, slot + 1) }), true;
    return false;
  }

  /** Is something on the car in the garage open? */
  setAjar(on) {
    this.ajar = on;
    const el = this.root.querySelector('[data-act="panels"]');
    if (el) el.textContent = on ? 'Закрыть всё' : 'Открыть всё';
  }

  /** A price with a button, or what is missing and where to earn it. */
  offer(price, act, verb) {
    const p = this.progress;
    if (p.money >= price) return `<div class="acts">${button(act, `${verb} за ${roubles(price)}`, 'main')}</div>`;
    return `<p class="short">Стоит ${roubles(price)}, не хватает ${roubles(price - p.money)}. Деньги платят за задания, гонки и поездки по городу.</p>
      <div class="acts">${p.levels[LEVELS.length] ? button('levels', 'К заданиям', 'main') : button(`level:${p.next}`, `К заданию ${p.next}`, 'main')}</div>`;
  }

  wardrobe(id) {
    const look = this.progress.looks[id];
    const dot = (key, c) => `<button type="button" class="dot" data-act="${key}:${c.id}" aria-pressed="${look[key] === c.id}" aria-label="${c.name}" title="${c.name}" style="--c:${css(c.color)}"></button>`;
    const label = (x) => `aria-label="${x.name}" title="${x.name}"`;
    const metal = css(RIM_COLORS.find((c) => c.id === look.rimColor).color);
    const rim = (r) => `<button type="button" class="rimpick" data-act="rim:${r.id}" aria-pressed="${look.rim === r.id}" ${label(r)}>${rimSvg(r.id)}</button>`;
    const tint = (t) => `<button type="button" class="tint" data-act="tint:${t.id}" aria-pressed="${look.tint === t.id}" ${label(t)}>${t.name}</button>`;
    return `<p class="free">Цвета, диски и тонировка бесплатные</p><h3>Цвет кузова</h3><div class="dots">${PAINTS.map((c) => dot('paint', c)).join('')}</div>
      <h3>Диски</h3><div class="rims${look.rimColor === 'black' ? ' dark' : ''}" style="color:${metal}">${rimsOf(id).map(rim).join('')}</div>
      <div class="dots">${RIM_COLORS.map((c) => dot('rimColor', c)).join('')}</div>
      <h3>Стёкла</h3><div class="tints">${TINTS.map(tint).join('')}</div>`;
  }

  /** Spoilers and stickers. */
  styling(id) {
    const look = this.progress.looks[id];
    const part = (key, title, list) => {
      const pick = (x) => `<button type="button" class="tint" data-act="${key}:${x.id}" aria-pressed="${look[key] === x.id}" aria-label="${title}: ${nameOn(id, x)}">${nameOn(id, x)}</button>`;
      return `<h3>${title}</h3><div class="tints${list.length === 4 ? ' pairs' : ''}">${list.map(pick).join('')}</div>`;
    };
    const dots = WRAP_COLORS.map((c) => `<button type="button" class="dot" data-act="wrapColor:${c.id}" aria-pressed="${look.wrapColor === c.id}" aria-label="Цвет наклеек: ${c.name}" title="${c.name}" style="--c:${css(c.color)}"></button>`).join('');
    return `<p class="free">Весь стайлинг бесплатный</p>
      ${part('spoiler', 'Спойлер', SPOILERS)}
      ${part('wrap', 'Рисунок на кузове', WRAPS)}
      ${part('banner', 'Надпись на стёклах', BANNERS)}
      <h3>Цвет наклеек</h3><div class="dots">${dots}</div>`;
  }

  /** Height, springs and dampers; what they do to the car stands below. */
  springs(car, spec) {
    const set = this.progress.setup[car.id];
    const { roll, dive } = manners(spec, modeById(set.mode));
    const sign = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    const row = ({ id, name, ends }) => {
      const [low, high] = rangeOf(car.id, id);
      const n = set[id];
      const value = !n ? 'как с завода' : id === 'height' ? `${n < 0 ? 'ниже' : 'выше'} на ${Math.abs(n)} см` : `${ends[n < 0 ? 0 : 1]}, ${sign(n)}`;
      const step = (d, text) => `<button type="button" class="act small nudge" data-act="setup:${id}.${d}" ${n + d < low || n + d > high ? 'disabled' : ''} aria-label="${name}: ${ends[d < 0 ? 0 : 1]}">${text}</button>`;
      return `<li><b>${name}</b><span class="value" role="status">${value}</span>
        <div class="scale">${step(-1, '−')}<span class="ticks" aria-hidden="true">${Array.from({ length: high - low + 1 }, (_, i) => `<i class="${low + i === n ? 'on' : low + i === 0 ? 'zero' : ''}"></i>`).join('')}</span>${step(1, '+')}</div></li>`;
    };
    const same = (p) => SETUP.every((s) => p.set[s.id] === set[s.id]);
    return `<h3>Режим езды</h3>
      <div class="slides">${this.modes()}</div>
      <h3>Подвеска</h3>
      <div class="tints pairs presets">${presetsOf(car.id).map((p) => `<button type="button" class="tint" data-act="preset:${p.id}" aria-pressed="${same(p)}">${p.name}</button>`).join('')}</div>
      <ul class="tuning springs">${SETUP.map(row).join('')}</ul>
      <p class="lead">В крутом повороте кузов кренится на ${comma(roll)}°, при резком торможении клюёт на ${comma(dive)}°.</p>
      <div class="acts">${button('sway', 'Качнуть машину')}</div>
      <h3>Шины</h3>
      <div class="tints pairs tyres">${COMPOUNDS.map((c) => `<button type="button" class="tint" data-act="tyres:${c.id}" aria-pressed="${c.id === set.tyres}">${c.name}</button>`).join('')}</div>
      <p class="lead" role="status">${compoundById(set.tyres).about}. ${DRIVES[car.drive]}</p>
      ${this.rubber(car.id)}`;
  }

  /** What is left of the tyres of a car, and another set. */
  rubber(id) {
    const r = new Rubber();
    r.load(this.progress.state[id].tyres);
    const left = Math.round((1 - r.worst) * 100);
    return `<p class="condition${left < 45 || r.flat >= 0 ? ' bad' : ''}"><span>${r.flat >= 0 ? 'Одно колесо пробито' : 'Протектор'}</span><b>${left}%</b><i style="--v:${left}%"></i></p>
      <div class="acts">${left < 100 || r.flat >= 0 ? button('newtyres', 'Поставить новые шины') : '<button type="button" class="act" aria-disabled="true">Шины новые</button>'}</div>`;
  }

  tuning(car) {
    const p = this.progress;
    const levels = p.tuning[car.id];
    const now = p.specOf(car.id);
    const what = {
      engine: (s) => `${power(s)} л. с., до сотни за ${comma(sprint(s))} с`,
      brakes: (s) => `Со 100 км/ч до остановки ${Math.round(stopping(s))} м`,
      chassis: (s, n) => (n ? `Ниже на ${n} см, меньше крены, крепче держит дорогу` : 'Заводские пружины и шины'),
      weight: (s) => `Масса ${s.mass} кг`,
    };
    const row = (u) => {
      const n = levels[u.id];
      const next = n < STEPS && tune(car, { ...levels, [u.id]: n + 1 }, p.setup[car.id]);
      return `<li><b>${u.name}</b><span class="steps" role="img" aria-label="Ступень ${n} из ${STEPS}">${Array.from({ length: STEPS }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>
        <p>${what[u.id](now, n)}${next ? `<br><span class="after">Станет: ${lower(what[u.id](next, n + 1))}</span>` : ''}</p>
        <div class="work">${next ? `<button type="button" class="act small" data-act="upgrade:${u.id}" aria-label="${u.name}: улучшить">Улучшить</button>` : '<span class="full">Максимум</span>'}
        ${n ? `<button type="button" class="act small" data-act="stock:${u.id}" aria-label="${u.name}: вернуть заводское">Сбросить</button>` : ''}</div></li>`;
    };
    return `<p class="free">Все доработки бесплатные</p><ul class="tuning">${UPGRADES.map(row).join('')}</ul>`;
  }

  /** A line at the bottom of the garage or start screen; empty text takes it away. */
  notice(text) {
    const el = this.root.querySelector('.notice');
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  levels() {
    const p = this.progress;
    const stall = (l) => {
      const n = l.number;
      const done = p.levels[n];
      const open = p.isOpen(n);
      const state = done ? 'done' : open ? 'next' : 'locked';
      const what = done ? `звёзд ${done.stars} из 3, лучшее время ${clock(done.time)}` : open ? 'открыто' : 'закрыто, сначала пройдите предыдущее';
      return `<button type="button" class="stall ${state}" data-act="level:${n}" ${open ? '' : 'aria-disabled="true"'} aria-label="${n}. ${l.title}: ${what}">
        <span class="stop"></span>
        <span class="bay ${l.mode === 'tail' ? 'tail' : ''}">${done ? carSvg(STALL_PAINT[(n * 5) % STALL_PAINT.length]) : open ? '<b class="go">P</b>' : ''}</span>
        <span class="no">${n}</span>${done ? stars(done.stars) : '<span class="stars"></span>'}</button>`;
    };
    const name = this.progress.isOpen(this.progress.next) ? LEVELS[this.progress.next - 1] : null;
    this.show('plan', `<header><button type="button" class="act small" data-act="home">Назад</button><h1>Задания</h1><span class="total">${star(true)}${p.stars} из ${LEVELS.length * 3}</span></header>
      <div class="rows">${CHAPTERS.map((c, i) => `<section><h2>${c.title}</h2><p>${c.about}</p><div class="row">${LEVELS.filter((l) => l.chapter === i).map(stall).join('')}</div></section>`).join('')}
      <section class="about"><h2>${p.levels[LEVELS.length] ? 'Все места заняты' : `Следующее: ${name.number}. ${name.title}`}</h2><p>${p.levels[LEVELS.length] ? 'Все задания пройдены. Можно добрать звёзды или поехать на случайное место.' : 'Каждое пройденное задание ставит машину на место и открывает следующее.'}</p>
      <div class="acts">${p.levels[LEVELS.length] ? button('random', 'Случайное место', 'main') : button(`level:${name.number}`, 'Начать', 'main')}</div></section></div>`);
    if (this.progress.next > 6) this.root.querySelector('.stall.next')?.scrollIntoView({ block: 'center' });
  }

  // ---------------------------------------------------------------- contests
  events() {
    this.show('plan contests-screen', eventsScreen(this.progress));
    this.screen = 'events';
  }

  event(event, cup) {
    this.show('card intro', eventCard(event, this.progress, carById(this.progress.car), cup));
    this.screen = 'intro';
  }

  eventResult(event, result, standings, pay) {
    this.show('card result', eventResult(event, result, standings, pay, this.progress));
    this.screen = 'result';
  }

  /** After a race of a cup. @param pay only after the last one */
  stageResult(cup, result, standings, total, pay) {
    this.show('card result', stageResult(cup, result, standings, total, pay, this.progress));
    this.screen = 'result';
  }

  /** What a repair takes from the wallet. */
  bill(health, extra = 0) {
    return roubles(Math.min(this.progress.money, repairCost(health) + extra));
  }

  /** How the car is, when it is not as good as new. */
  condition(health, repair = false) {
    return health < 100 ? `<p class="condition${health < 50 ? ' bad' : ''}"><span>Состояние машины</span><b>${health}%</b><i style="--v:${health}%"></i>${repair ? `<span>Ремонт в сервисе или при выходе в меню</span><b>${this.bill(health)}</b>` : ''}</p>` : '';
  }

  /** Petrol and dirt. @param care {fuel, tank, reach, dirt} */
  /** How the tyres are, in words. */
  tyreWords(rubber) {
    if (rubber.flat >= 0) return 'пробито колесо';
    const { worst } = rubber;
    return worst < 0.2 ? 'шины как новые' : worst < 0.5 ? 'шины немного стёрлись' : worst < 0.8 ? 'шины сильно стёрлись' : 'шины почти лысые';
  }

  upkeep({ words: w, fuel, tank, reach, dirt, rubber }) {
    const words = clean(dirt) ? 'чистая' : dirt < 0.6 ? 'пыльная' : 'грязная';
    return `<p class="condition"><span>${w.name}, хватит на ${comma(reach)} км</span><b>${Math.round(fuel)} из ${tank} ${w.unit}</b><i style="--v:${Math.round((fuel / tank) * 100)}%"></i><span>Машина ${words}, ${this.tyreWords(rubber)}</span></p>`;
  }

  /** @param city CityDrive: where to and how far @param draw paints the canvas @param health of the car, percent @param care see upkeep() */
  map(city, draw, health, care, shown) {
    const t = this.progress.trips;
    this.show('map', `<div class="panel"><h1>Карта города</h1>
      <p class="where">${city.place.title}</p><p class="lead">${city.place.about} По улицам ${Math.round(city.route.length / 10) * 10} м.${city.errand || city.session.state === 'done' ? '' : ` Заплатят <b>${roubles(this.progress.tripPay(city.metres, !city.faults))}</b>${city.faults ? ', нарушение уже есть' : ', если без нарушений'}.`}</p>
      <div class="acts">${button('resume', 'Поехали', 'main')}${button('address', 'Другой адрес')}${button('across', 'В другой район')}${city.errand === 'drift' ? '' : button('errand:drift', 'На аэродром, дрифт')}${city.errand === 'fuel' ? '' : button('errand:fuel', 'На заправку')}${city.errand === 'wash' ? '' : button('errand:wash', `На мойку, ${roubles(WASH)}`)}${(health < 100 || care.rubber.tired) && city.errand !== 'service' ? button('errand:service', health < 100 ? `В автосервис, ремонт ${this.bill(health)}` : 'В автосервис, новые шины', 'wide') : ''}</div>
      ${this.upkeep(care)}${this.condition(health)}<p class="lead">Нажмите на карту, чтобы выбрать место самому.</p>
      ${t.done ? `<p class="lead">Поездок: ${t.done}. Без нарушений подряд: ${t.clean}, лучший результат ${t.best}.</p>` : ''}</div>
      <div class="chart"><div class="views" role="group" aria-label="Что показать">${VIEWS.map((v, i) => `<button type="button" data-act="view:${i}" aria-pressed="${i === shown}">${v}</button>`).join('')}</div>
      <canvas id="bigmap" role="img" aria-label="Карта города. Нажмите, чтобы выбрать, куда ехать."></canvas></div>`);
    draw(this.root.querySelector('#bigmap'));
  }

  goals(level, r) {
    const row = (ok, text, value) => `<li class="${r ? (ok ? 'got' : 'missed') : ''}">${star(r ? ok : true)}<span>${text}</span>${value ? `<b>${value}</b>` : ''}</li>`;
    const way = { tail: 'Припарковаться задним ходом', nose: 'Припарковаться передом', any: 'Припарковаться любой стороной' }[level.mode];
    return `<ul class="goals">
      ${row(true, way)}
      ${row(r?.precise, `Встать ровно: до ${Math.round(PRECISE.offset * 100)} см от середины и до&nbsp;${PRECISE.angle}°`, r && `${Math.round(r.offset * 100)} см, ${r.angle.toFixed(1).replace('.', ',')}°`)}
      ${row(r?.quick, `Уложиться в ${clock(level.par)}`, r && clock(r.time))}</ul>`;
  }

  /** What is different in this task: its weather, the view from the cabin. */
  terms({ sky, view }) {
    const list = [sky && `Погода: ${skyWords(sky)}`, view && 'Только вид из салона'].filter(Boolean);
    return list.length ? `<p class="conditions">${list.map((t) => `<span>${t}</span>`).join('')}</p>` : '';
  }

  intro(level) {
    this.show('card intro', `<div class="panel"><p class="where">${level.chapterTitle}</p><h1>${level.number ? `${level.number}. ` : ''}${level.title}</h1>
      <p class="lead">${level.tip}</p>${this.terms(level)}${this.goals(level)}
      <div class="acts">${button('go', 'Поехали', 'main')}${button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'intro';
  }

  /** @param pay roubles for this result @param within cars that there is now enough money for */
  result(level, r, { pay, within }) {
    const last = level.number === LEVELS.length;
    const next = !level.number ? button('random', 'Ещё одно место', 'main') : last ? button('levels', 'Все задания', 'main') : button(`level:${level.number + 1}`, `Дальше: ${LEVELS[level.number].title}`, 'main');
    this.show('card result', `<div class="panel">${stars(r.stars)}<h1>${r.stars === 3 ? 'Идеально' : 'Припарковано'}</h1>${this.goals(level, r)}
      <p class="earned"><b>+${roubles(pay)}</b><span>Всего ${roubles(this.progress.money)}${within.length ? `, хватает на ${within.map((c) => c.name).join(' и ')}` : ''}</span></p>
      <div class="acts">${next}${within.length ? button(`car:${within.at(-1).id}`, 'Посмотреть в гараже') : ''}${button('restart', 'Ещё раз')}${last ? '' : button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'result';
  }

  crash(level, hit) {
    this.show('card crash', `<div class="panel"><h1>Авария</h1><p class="lead">${CRASH[hit] || CRASH.object}</p>
      <div class="acts">${button('restart', 'Заново', 'main')}${button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'crash';
  }

  /** @param city true while driving around the city @param health of the car, percent @param care see upkeep() */
  pause(level, city, health, care) {
    this.show('card pause', `<div class="panel"><h1>Пауза</h1>${level ? `<p class="lead">${level.number ? `${level.number}. ` : ''}${level.title}</p>` : ''}${city ? this.upkeep(care) + this.condition(health, true) : ''}
      <div class="acts">${button('resume', 'Продолжить', 'main')}${level ? button('restart', 'Начать заново') + (level.kind ? button('events', 'Все испытания') : button('levels', 'Все задания')) : ''}${city ? button('map', 'Карта города') : ''}${city && care.low ? button('deliver', `${care.words.what ? `Привезти ${CAN} л бензина` : `Подзарядить на ${CAN} ${care.words.unit}`}: ${roubles(Math.min(this.progress.money, CAN * PETROL + DELIVERY))}`) : ''}${city && (health < 100 || care.rubber.flat >= 0) ? button('tow', `Эвакуатор и ремонт: ${this.bill(health, TOWING)}`) : ''}${level?.kind || level?.sky ? '' : button('sky', `Погода: ${this.skyName()}`)}${button('home', 'Главное меню')}</div><h3>Режим езды</h3><div class="slides">${this.modes()}</div>${this.switches()}</div>`);
    this.screen = 'pause';
  }
}
