// The screens of the contests: the list with the drawn courses, the card before the start, the result.
import { EVENTS, RIVAL_NAMES } from '../race/events.js';
import { CONE, TOUCH } from '../race/Contest.js';
import { chainOf } from '../race/track.js';
import { roubles } from '../game/money.js';

const NAMES = ['', 'Бронза', 'Серебро', 'Золото'];
const comma = (n) => n.toFixed(1).replace('.', ',');
/** Seconds as people say them in sport: 58,3 or 1:23,4. */
export const lap = (s) => {
  const t = Math.round(s * 10) / 10;
  return t < 60 ? comma(t) : `${Math.floor(t / 60)}:${comma(t % 60).padStart(4, '0')}`;
};
export const medal = (n) => `<svg class="medal m${n}" viewBox="0 0 24 24" role="img" aria-label="${n ? NAMES[n] : 'Без медали'}"><path d="M7 2h4l2.500 7h-4zM17 2h-4l-2.500 7h4z"/><circle cx="12" cy="15" r="7.500"/>${n ? `<text x="12" y="18.800">${4 - n}</text>` : ''}</svg>`;
const button = (act, text, kind = '') => `<button type="button" class="act ${kind}" data-act="${act}">${text}</button>`;
const mark = (e, v) => (e.kind === 'drift' ? `${v} очков` : lap(v));
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many);

/** The course from above, drawn like on a map, with the start marked. */
export function courseSvg(e) {
  const pts = e.route ? chainOf(e.route) : [[e.start.x, e.start.z], ...e.gates.map((g) => [g.x, g.z]), e.target ? [e.target.x, e.target.z] : [e.finish.x, e.finish.z]];
  const dots = e.route ? [] : e.cones;
  const all = [...pts, ...dots];
  // exercises on one street are long and thin: their width is drawn larger than it is
  const [kx, kz] = e.route ? [1, 1] : [1, 3.4];
  const xs = all.map((p) => p[0] * kx);
  const zs = all.map((p) => p[1] * kz);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = Math.min(104 / (x1 - x0 || 1), 56 / (z1 - z0 || 1));
  const at = ([x, z]) => [60 + (x * kx - (x0 + x1) / 2) * k, 36 + (z * kz - (z0 + z1) / 2) * k];
  const line = pts.map(at);
  let d = `M${line[0].map((v) => v.toFixed(1)).join(' ')}`;
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    if (e.route) d += `L${q.map((v) => v.toFixed(1)).join(' ')}`;
    else d += `C${((p[0] + q[0]) / 2).toFixed(1)} ${p[1].toFixed(1)} ${((p[0] + q[0]) / 2).toFixed(1)} ${q[1].toFixed(1)} ${q.map((v) => v.toFixed(1)).join(' ')}`;
  }
  const [s, n] = [line[0], line[1]];
  const a = (Math.atan2(n[1] - s[1], n[0] - s[0]) * 180) / Math.PI;
  return `<svg class="course" viewBox="0 0 120 72" aria-hidden="true"><path class="road" d="${d}"/>${dots.map((p) => at(p)).map(([x, y]) => `<circle class="cone" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.800"/>`).join('')}<path class="go" transform="translate(${s.map((v) => v.toFixed(1)).join(' ')}) rotate(${a.toFixed(0)})" d="M7 0L-4 5.500V-5.500z"/></svg>`;
}

/** What each medal takes, best first. */
const steps = (e) => (e.kind === 'race' ? ['1-е место', '2-е место', '3-е место'] : e.medals.map((m) => (e.kind === 'drift' ? `от ${m}` : `до ${lap(m).replace(',0', '')}${m < 60 ? ' с' : ''}`)));

export function eventsScreen(p) {
  const card = (e) => {
    const r = p.events[e.id];
    return `<button type="button" class="event" data-act="event:${e.id}" aria-label="${e.title}. ${r?.medal ? NAMES[r.medal] : 'Медали пока нет'}">
      ${courseSvg(e)}<b>${e.title}</b>${medal(r?.medal || 0)}
      <span>${r ? `Лучший результат: ${mark(e, r.best)}` : `За золото ${roubles(e.prize)}`}</span></button>`;
  };
  const group = (title, about, kinds) => `<section><h2>${title}</h2><p>${about}</p><div class="events">${EVENTS.filter((e) => kinds.includes(e.kind)).map(card).join('')}</div></section>`;
  const golds = Object.values(p.events).filter((r) => r.medal === 3).length;
  return `<header>${button('home', 'Назад', 'small')}<h1>Испытания и гонки</h1><span class="total">${roubles(p.money)}</span></header>
    <div class="contests">${group('Испытания', 'Улицы закрыты, на трассе только вы.', ['trial', 'drift'])}
    ${group('Гонки', 'Трое соперников, медали за первые три места. В «Часе пик» вместо соперников обычные машины.', ['race', 'rush'])}
    <p class="lead">Медалей ${p.medals} из ${EVENTS.length}, золотых ${golds}. После заезда машину чинят бесплатно.</p></div>`;
}

export function eventCard(e, p, car) {
  const best = p.events[e.id];
  const what = { race: 'Трое соперников', rush: 'Без соперников', trial: 'На время', drift: `${e.limit} секунд` }[e.kind];
  return `<div class="panel"><p class="where">${e.where}</p><h1>${e.title}</h1><p class="lead">${e.tip}</p>
    <div class="terms">${courseSvg(e)}<ol>${steps(e).map((s, i) => `<li>${medal(3 - i)}<span>${s}</span><b>${roubles(Math.round((e.prize * [1, 0.6, 0.3][i]) / 50) * 50)}</b></li>`).join('')}</ol></div>
    <p class="lead">${what}${e.laps > 1 ? `, ${e.laps} ${plural(e.laps, 'круг', 'круга', 'кругов')}` : ''}. Едете на машине «${car.name}»${best ? `, ваш рекорд ${mark(e, best.best)}` : ''}.${e.kind === 'drift' ? ' На неё поставят скользкие задние шины.' : ''}</p>
    <div class="acts">${button('go', 'На старт', 'main')}${button('garage', 'Сменить машину')}${button('events', 'Все испытания')}</div></div>`;
}

/** @param standings [{name, me, time, left}] of a race @param pay {pay, within, record} */
export function eventResult(e, r, standings, { pay, within, record }, p) {
  const title = e.kind === 'race' ? (r.place === 1 ? 'Победа' : `${r.place}-е место`) : r.medal ? NAMES[r.medal] : 'Без медали';
  const next = EVENTS.slice(EVENTS.indexOf(e) + 1).find((x) => !p.events[x.id]?.medal);
  const list = standings.length
    ? `<ol class="standings">${standings.map((s, i) => `<li class="${s.me ? 'me' : ''}"><b>${i + 1}</b><span>${s.name}</span><b>${s.time ? lap(s.time) : `ещё ${Math.max(10, Math.round(s.left / 10) * 10)} м`}</b></li>`).join('')}</ol>`
    : `<dl class="marks"><div><dt>${e.kind === 'drift' ? 'Очки' : 'Время'}</dt><dd>${e.kind === 'drift' ? r.points : lap(r.time)}</dd></div>
      ${r.cones ? `<div><dt>Сбито конусов: ${r.cones}</dt><dd>+${r.cones * CONE} с</dd></div>` : ''}${r.touches ? `<div><dt>Задето машин: ${r.touches}</dt><dd>+${r.touches * TOUCH} с</dd></div>` : ''}
      ${r.medal < 3 ? `<div><dt>${['До бронзы', 'До серебра', 'До золота'][r.medal]}</dt><dd>${e.kind === 'drift' ? e.medals[2 - r.medal] - r.points : `${comma(Math.max(0.1, r.time - e.medals[2 - r.medal]))} с`}</dd></div>` : ''}</dl>`;
  return `<div class="panel">${medal(r.medal)}<h1>${title}</h1>${list}
    ${record ? '<p class="lead">Новый личный рекорд.</p>' : ''}
    <p class="earned">${pay ? `<b>+${roubles(pay)}</b>` : ''}<span>${pay ? '' : 'Приз дают за медаль. '}Всего ${roubles(p.money)}${within.length ? `, хватает на ${within.map((c) => c.name.toLowerCase()).join(' и ')}` : ''}</span></p>
    <div class="acts">${r.medal === 3 && next ? button(`event:${next.id}`, `Дальше: ${next.title}`, 'main') + button('restart', 'Ещё раз') : button('restart', 'Ещё раз', 'main')}${within.length ? button(`car:${within.at(-1).id}`, 'Посмотреть в гараже') : ''}${button('events', 'Все испытания')}</div></div>`;
}

/** Everybody in the order of arrival, those on the way by the metres they have left. */
export function standingsOf(contest, rivals) {
  if (!rivals.cars.length) return [];
  const list = rivals.cars.map((c) => ({ name: RIVAL_NAMES[c.id], time: c.done, left: rivals.distance - c.distance }));
  list.push({ name: 'Вы', me: true, time: contest.result.time, left: 0 });
  return list.sort((a, b) => (a.time ?? 1e5 + a.left) - (b.time ?? 1e5 + b.left));
}
