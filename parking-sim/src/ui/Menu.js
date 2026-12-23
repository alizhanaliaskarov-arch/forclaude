// The screens over the scene: start, list of tasks, task card, pause, crash, result.
import { CHAPTERS, LEVELS } from '../game/levels.js';
import { PRECISE } from '../game/Session.js';
import { CARS, PAINTS, RIMS, RIM_COLORS, SEDAN, carById, power, turningCircle } from '../vehicle/specs.js';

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

const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const comma = (n, digits = 1) => n.toFixed(digits).replace('.', ',');
const DRIVE = { rear: 'задний', front: 'передний', all: 'полный' };

/** A rim from the front, drawn with the same number of arms as the 3D one. */
function rimSvg(id) {
  const arm = (a, d, w) => `<path d="${d}" transform="rotate(${a})" stroke-width="${w}"/>`;
  const ring = (n, d, w, shift = 0) => Array.from({ length: n }, (_, i) => arm((i * 360) / n + shift, d, w)).join('');
  const straight = 'M0-3V-16';
  const arms = {
    twin: () => ring(5, straight, 1.9, -8) + ring(5, straight, 1.9, 8),
    star: () => ring(5, straight, 4.6),
    aero: () => '<circle r="16" fill="currentColor" stroke="none"/>' + ring(10, 'M0-7V-14.500', 1.1).replaceAll('<path', '<path class="gap"'),
    multi: () => ring(15, straight, 1.2),
    turbine: () => ring(10, 'M0-3Q0-9 5.500-15', 2.4),
    mesh: () => ring(10, 'M0-3Q0-8 4.500-15.400', 1.1) + ring(10, 'M0-3Q0-8-4.500-15.400', 1.1),
  }[id]();
  return `<svg class="wheel" viewBox="-20 -20 40 40" aria-hidden="true"><circle class="behind" r="19.500"/><g fill="none" stroke="currentColor">${arms}<circle r="16" stroke-width="1.300"/></g><circle r="3.600" fill="currentColor"/></svg>`;
}
const plural = (n, [one, few, many]) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const forStars = (n) => `${n} ${plural(n, ['звезду', 'звезды', 'звёзд'])}`;

const star = (on) => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.300l2.950 6.200 6.750.86-4.970 4.660 1.290 6.700L12 17.430 5.980 20.720l1.290-6.700L2.300 9.360l6.750-.86z"/></svg>`;
const stars = (n) => `<span class="stars" role="img" aria-label="Звёзды: ${n} из 3">${[1, 2, 3].map((i) => star(i <= n)).join('')}</span>`;
const button = (act, text, kind = '') => `<button type="button" class="act ${kind}" data-act="${act}">${text}</button>`;

export class Menu {
  /** @param progress Progress @param on {act: fn} called with the value after the colon in data-act */
  constructor(progress, on) {
    this.progress = progress;
    this.root = document.getElementById('menu');
    this.root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (e.target.id === 'bigmap') return on.place(e.clientX, e.clientY);
      if (!el || el.getAttribute('aria-disabled') === 'true') return;
      const [act, value] = el.dataset.act.split(':');
      on.any();
      on[act]?.(value);
    });
    // the free part of the garage screen turns the car
    let held = null;
    this.root.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'garage' || e.target !== this.root) return;
      held = [e.clientX, e.clientY];
      this.root.setPointerCapture?.(e.pointerId);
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
    return `<div class="switches">${one('sound', 'Звук')}${one('sensors', 'Сигналы парктроника')}${one('fps', 'Счётчик кадров')}</div>`;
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
      <p class="lead">${first ? '30 заданий от первого заезда до полной стоянки. Заденете что-нибудь — начнёте сначала.' : `Собрано звёзд: ${p.stars} из ${LEVELS.length * 3}`}</p>
      <div class="acts">${main}${finished ? '' : button('levels', 'Все задания')}${button('random', 'Случайное место')}${button('free', 'Кататься по городу')}${button('garage', `Гараж: ${carById(p.car).name.toLowerCase()}`)}</div>
      ${this.switches()}<p class="notice" role="status" hidden></p></div>`);
  }

  /** @param id the car on show; it is the chosen one only when it is open */
  garage(id) {
    const p = this.progress;
    const car = carById(id);
    const open = p.has(car);
    const look = p.looks[id];
    const old = this.screen === 'garage' && this.root.querySelector('.panel');
    const scroll = old ? old.scrollTop : 0;
    const focus = old && this.root.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    const paint = (c) => css(PAINTS.find((x) => x.id === p.looks[c.id].paint).color);
    const stall = (c) => `<button type="button" class="stall ${c.id === id ? 'next' : ''} ${p.has(c) ? '' : 'locked'}" data-act="car:${c.id}" aria-pressed="${c.id === id}" aria-label="${c.name}${p.has(c) ? '' : `, закрыт, нужно ${forStars(c.stars)}`}">
        <span class="stop"></span><span class="bay">${carSvg(p.has(c) ? paint(c) : '#6a6e73', c)}</span>
        <span class="need">${p.has(c) ? '' : `${star(true)}${c.stars}`}</span></button>`;
    const fact = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
    const dot = (key, c) => `<button type="button" class="dot" data-act="${key}:${c.id}" aria-pressed="${look[key] === c.id}" aria-label="${c.name}" title="${c.name}" style="--c:${css(c.color)}"></button>`;
    const metal = css(RIM_COLORS.find((c) => c.id === look.rimColor).color);
    const rim = (r) => `<button type="button" class="rimpick" data-act="rim:${r.id}" aria-pressed="${look.rim === r.id}" ${p.has(r) ? '' : 'aria-disabled="true"'} aria-label="${r.name}${p.has(r) ? '' : `, закрыты, нужно ${forStars(r.stars)}`}" title="${r.name}">${rimSvg(r.id)}${p.has(r) ? '' : `<span class="need">${star(true)}${r.stars}</span>`}</button>`;
    this.show('garage', `<div class="panel">
      <header>${button('home', 'Назад', 'small')}<h1>Гараж</h1><span class="total">${star(true)}${p.stars}</span></header>
      <div class="row">${CARS.map(stall).join('')}</div>
      <h2>${car.name}</h2><p class="lead">${car.about}</p>
      ${open ? `<h3>Цвет кузова</h3><div class="dots">${PAINTS.map((c) => dot('paint', c)).join('')}</div>
      <h3>Диски</h3><div class="rims${look.rimColor === 'black' ? ' dark' : ''}" style="color:${metal}">${RIMS.map(rim).join('')}</div>
      <div class="dots">${RIM_COLORS.map((c) => dot('rimColor', c)).join('')}</div>`
      : `<p class="shut">${star(true)}<span>Откроется за ${forStars(car.stars)}. У вас ${p.stars}, осталось собрать ${car.stars - p.stars}.</span></p><div class="acts">${button(`level:${p.next}`, `К заданию ${p.next}`, 'main')}</div>`}
      <dl class="facts">${fact('Длина', `${comma(car.length, 2)} м`)}${fact('Разворот', `${comma(turningCircle(car))} м`)}${fact('Мощность', `${power(car)} л. с.`)}${fact('До 100 км/ч', `${comma(car.zeroToHundred)} с`)}${fact('Масса', `${car.mass} кг`)}${fact('Привод', DRIVE[car.drive])}</dl>
      <p class="notice" role="status" hidden></p></div>`);
    this.root.querySelector('.panel').scrollTop = scroll;
    if (focus) this.root.querySelector(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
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

  /** How the car is, when it is not as good as new. */
  condition(health) {
    return health < 100 ? `<p class="condition${health < 50 ? ' bad' : ''}"><span>Состояние машины</span><b>${health}%</b><i style="--v:${health}%"></i></p>` : '';
  }

  /** @param city CityDrive: where to and how far @param draw paints the canvas @param health of the car, percent */
  map(city, draw, health = 100) {
    const t = this.progress.trips;
    this.show('map', `<div class="panel"><h1>Карта города</h1>
      <p class="where">${city.place.title}</p><p class="lead">${city.place.about} По улицам ${Math.round(city.route.length / 10) * 10} м.</p>
      <div class="acts">${button('resume', 'Поехали', 'main')}${button('address', 'Другой адрес')}${health < 100 && !city.toService ? button('service', 'В автосервис') : ''}</div>
      ${this.condition(health)}<p class="lead">Нажмите на карту, чтобы выбрать место самому.</p>
      ${t.done ? `<p class="lead">Поездок: ${t.done}. Без нарушений подряд: ${t.clean}, лучший результат ${t.best}.</p>` : ''}</div>
      <canvas id="bigmap" role="img" aria-label="Карта города. Нажмите, чтобы выбрать, куда ехать."></canvas>`);
    draw(this.root.querySelector('#bigmap'));
  }

  goals(level, r) {
    const row = (ok, text, value) => `<li class="${r ? (ok ? 'got' : 'missed') : ''}">${star(r ? ok : true)}<span>${text}</span>${value ? `<b>${value}</b>` : ''}</li>`;
    const way = level.mode === 'tail' ? 'Припарковаться задним ходом' : 'Припарковаться передом';
    return `<ul class="goals">
      ${row(true, way)}
      ${row(r?.precise, `Встать ровно: до ${Math.round(PRECISE.offset * 100)} см от середины и до&nbsp;${PRECISE.angle}°`, r && `${Math.round(r.offset * 100)} см, ${r.angle.toFixed(1).replace('.', ',')}°`)}
      ${row(r?.quick, `Уложиться в ${clock(level.par)}`, r && clock(r.time))}</ul>`;
  }

  intro(level) {
    this.show('card intro', `<div class="panel"><p class="where">${level.chapterTitle}</p><h1>${level.number ? `${level.number}. ` : ''}${level.title}</h1>
      <p class="lead">${level.tip}</p>${this.goals(level)}
      <div class="acts">${button('go', 'Поехали', 'main')}${button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'intro';
  }

  /** @param opened cars and rims that this result has opened */
  result(level, r, opened = []) {
    const last = level.number === LEVELS.length;
    const next = !level.number ? button('random', 'Ещё одно место', 'main') : last ? button('levels', 'Все задания', 'main') : button(`level:${level.number + 1}`, `Дальше: ${LEVELS[level.number].title}`, 'main');
    this.show('card result', `<div class="panel">${stars(r.stars)}<h1>${r.stars === 3 ? 'Идеально' : 'Припарковано'}</h1>${this.goals(level, r)}
      ${opened.length ? `<p class="opened">${star(true)}<span>В гараже открыто: ${opened.map((x) => (RIMS.includes(x) ? `диски «${x.name}»` : x.name.toLowerCase())).join(', ')}</span></p>` : ''}
      <div class="acts">${next}${opened.length ? button('garage', 'Открыть гараж') : ''}${button('restart', 'Ещё раз')}${last ? '' : button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'result';
  }

  crash(level, hit) {
    this.show('card crash', `<div class="panel"><h1>Авария</h1><p class="lead">${CRASH[hit] || CRASH.object}</p>
      <div class="acts">${button('restart', 'Заново', 'main')}${button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'crash';
  }

  /** @param city true while driving around the city @param health of the car, percent */
  pause(level, city, health = 100) {
    this.show('card pause', `<div class="panel"><h1>Пауза</h1>${level ? `<p class="lead">${level.number ? `${level.number}. ` : ''}${level.title}</p>` : ''}${city ? this.condition(health) : ''}
      <div class="acts">${button('resume', 'Продолжить', 'main')}${level ? button('restart', 'Начать заново') + button('levels', 'Все задания') : ''}${city ? button('map', 'Карта города') : ''}${city && health < 100 ? button('tow', 'Эвакуатор в автосервис') : ''}${button('home', 'Главное меню')}</div>${this.switches()}</div>`);
    this.screen = 'pause';
  }
}
