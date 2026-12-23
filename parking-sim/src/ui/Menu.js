// The screens over the scene: start, list of tasks, task card, pause, crash, result.
import { CHAPTERS, LEVELS } from '../game/levels.js';
import { PRECISE } from '../game/Session.js';
import { SEDAN } from '../vehicle/specs.js';

const CRASH = {
  car: 'Вы задели припаркованную машину.',
  pole: 'Вы задели столб или дерево.',
  cone: 'Вы сбили конус.',
  barrier: 'Вы задели ограждение.',
  wall: 'Вы врезались в стену.',
  object: 'Вы врезались в препятствие.',
};
const PAINT = ['#b01822', '#2a5d93', '#dfe1e2', '#54585d', '#24402f', '#8f8167'];

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const outline = [...SEDAN.outline.map(([z, w]) => [w, z]), ...[...SEDAN.outline].reverse().map(([z, w]) => [-w, z])];
const points = (pts) => pts.map(([x, z]) => `${(x * 10).toFixed(1)},${(-z * 10).toFixed(1)}`).join(' ');
/** The car from above, nose up. */
export const carSvg = (color) => `<svg class="car" viewBox="-11 -25 22 50" aria-hidden="true">
  <polygon points="${points(outline)}" fill="${color}" stroke="rgba(0,0,0,.45)" stroke-width=".6"/>
  <polygon points="-7.2,-9.5 7.2,-9.5 6,-3.5 -6,-3.5 M" fill="#12161b"/>
  <polygon points="-5.6,12 5.6,12 6.6,17 -6.6,17" fill="#12161b"/>
  <rect x="-6" y="-3" width="12" height="14.500" rx="1.500" fill="rgba(0,0,0,.16)"/>
  <path d="M-7.500-21.800l3.200-1M7.500-21.800l-3.200-1" stroke="#fff" stroke-width="1.400" stroke-linecap="round"/>
</svg>`.replace(' M"', '"');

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
      if (!el || el.getAttribute('aria-disabled') === 'true') return;
      const [act, value] = el.dataset.act.split(':');
      on.any();
      on[act]?.(value);
    });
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
      <div class="acts">${main}${finished ? '' : button('levels', 'Все задания')}${button('random', 'Случайное место')}${button('free', 'Свободная езда')}</div>
      ${this.switches()}</div>`);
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
        <span class="bay ${l.mode === 'tail' ? 'tail' : ''}">${done ? carSvg(PAINT[(n * 5) % PAINT.length]) : open ? '<b class="go">P</b>' : ''}</span>
        <span class="no">${n}</span>${done ? stars(done.stars) : '<span class="stars"></span>'}</button>`;
    };
    const name = this.progress.isOpen(this.progress.next) ? LEVELS[this.progress.next - 1] : null;
    this.show('plan', `<header><button type="button" class="act small" data-act="home">Назад</button><h1>Задания</h1><span class="total">${star(true)}${p.stars} из ${LEVELS.length * 3}</span></header>
      <div class="rows">${CHAPTERS.map((c, i) => `<section><h2>${c.title}</h2><p>${c.about}</p><div class="row">${LEVELS.filter((l) => l.chapter === i).map(stall).join('')}</div></section>`).join('')}
      <section class="about"><h2>${p.levels[LEVELS.length] ? 'Все места заняты' : `Следующее: ${name.number}. ${name.title}`}</h2><p>${p.levels[LEVELS.length] ? 'Все задания пройдены. Можно добрать звёзды или поехать на случайное место.' : 'Каждое пройденное задание ставит машину на место и открывает следующее.'}</p>
      <div class="acts">${p.levels[LEVELS.length] ? button('random', 'Случайное место', 'main') : button(`level:${name.number}`, 'Начать', 'main')}</div></section></div>`);
    if (this.progress.next > 6) this.root.querySelector('.stall.next')?.scrollIntoView({ block: 'center' });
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

  result(level, r) {
    const last = level.number === LEVELS.length;
    const next = !level.number ? button('random', 'Ещё одно место', 'main') : last ? button('levels', 'Все задания', 'main') : button(`level:${level.number + 1}`, `Дальше: ${LEVELS[level.number].title}`, 'main');
    this.show('card result', `<div class="panel">${stars(r.stars)}<h1>${r.stars === 3 ? 'Идеально' : 'Припарковано'}</h1>${this.goals(level, r)}
      <div class="acts">${next}${button('restart', 'Ещё раз')}${last ? '' : button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'result';
  }

  crash(level, hit) {
    this.show('card crash', `<div class="panel"><h1>Авария</h1><p class="lead">${CRASH[hit] || CRASH.object}</p>
      <div class="acts">${button('restart', 'Заново', 'main')}${button(level.number ? 'levels' : 'home', level.number ? 'Все задания' : 'В меню')}</div></div>`);
    this.screen = 'crash';
  }

  pause(level) {
    this.show('card pause', `<div class="panel"><h1>Пауза</h1>${level ? `<p class="lead">${level.number ? `${level.number}. ` : ''}${level.title}</p>` : ''}
      <div class="acts">${button('resume', 'Продолжить', 'main')}${level ? button('restart', 'Начать заново') + button('levels', 'Все задания') : ''}${button('home', 'Главное меню')}</div>${this.switches()}</div>`);
    this.screen = 'pause';
  }
}
