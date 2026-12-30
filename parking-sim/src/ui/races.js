// The screens of the contests: the list with the drawn courses, the card before the start, the result.
import { CUP_POINTS, EVENTS, RIVAL_NAMES, counts } from '../race/events.js';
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
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many);

const unit = (e, n) => (e.kind === 'clock' ? plural(n, 'ворота', 'ворот', 'ворот') : plural(n, 'очко', 'очка', 'очков'));
const mark = (e, v) => (counts(e) ? `${v} ${unit(e, v)}` : lap(v));
const PLACES = ['1-е место', '2-е место', '3-е место'];

/** The course from above, drawn like on a map, with the start marked. */
export function courseSvg(e) {
  if (e.stages) return `<span class="trio">${e.stages.map(courseSvg).join('')}</span>`;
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
const steps = (e) => (e.gaps ? ['Победа', ...e.gaps.map((g) => `До ${comma(g).replace(',0', '')} с позади`)] : !e.medals ? PLACES : e.medals.map((m) => (counts(e) ? `от ${m}${e.kind === 'clock' ? ` ${unit(e, m)}` : ''}` : `до ${lap(m).replace(',0', '')}${m < 60 ? ' с' : ''}`)));

export function eventsScreen(p) {
  const card = (e) => {
    const r = p.events[e.id];
    return `<button type="button" class="event" data-act="event:${e.id}" aria-label="${e.title}. ${r?.medal ? NAMES[r.medal] : 'Медали пока нет'}">
      ${courseSvg(e)}<b>${e.title}</b>${medal(r?.medal || 0)}
      <span>${r ? `Лучший результат: ${mark(e, r.best)}` : `За золото ${roubles(e.prize)}`}</span></button>`;
  };
  const group = (title, about, which) => `<section><h2>${title}</h2><p>${about}</p><div class="events">${EVENTS.filter(which).map(card).join('')}</div></section>`;
  const golds = Object.values(p.events).filter((r) => r.medal === 3).length;
  return `<header>${button('home', 'Назад', 'small')}<h1>Испытания и гонки</h1><span class="total">${roubles(p.money)}</span></header>
    <div class="contests">${group('Испытания', 'Улицы закрыты, на трассе только вы.', (e) => e.kind === 'trial' || e.kind === 'drift')}
    ${group('Особые правила', 'Соперники подстраиваются под вашу машину, поэтому победить можно на любой.', (e) => e.match || e.kind === 'clock')}
    ${group('Гонки', 'Медали за первые три места. В «Часе пик» вместо соперников обычные машины.', (e) => (e.kind === 'race' && !e.match) || e.kind === 'rush')}
    ${group('Кубок', 'Три трассы подряд, очки складываются.', (e) => e.kind === 'cup')}
    <p class="lead">Медалей ${p.medals} из ${EVENTS.length}, золотых ${golds}. После заезда машину чинят бесплатно.</p></div>`;
}

/** How a cup stands. @param table from score() */
const cupTable = (table, won) => `<ol class="standings">${table.map((r, i) => `<li class="${r.id === 'me' ? 'me' : ''}"><b>${i + 1}</b><span>${r.id === 'me' ? 'Вы' : RIVAL_NAMES[r.id]}${won ? ` <small>+${r.won}</small>` : ''}</span><b>${r.points} ${plural(r.points, 'очко', 'очка', 'очков')}</b></li>`).join('')}</ol>`;

/** @param cup {event, stage, table} for a race of a cup */
export function eventCard(e, p, car, cup) {
  const best = p.events[e.id];
  const n = e.rivals?.length;
  const crowd = n === 1 ? 'Один соперник' : n === 5 ? 'Пять соперников' : n === 4 ? 'Четыре соперника' : 'Трое соперников';
  const what = { race: crowd, knockout: crowd, clock: 'Без соперников', rush: 'Без соперников', trial: 'На время', drift: `${e.limit} секунд` }[e.kind];
  if (cup) {
    const { stages } = cup.event;
    return `<div class="panel"><p class="where">${cup.event.title}, этап ${cup.stage + 1} из ${stages.length}</p><h1>${e.title}</h1>${cup.stage ? `<div class="terms">${courseSvg(e)}<p class="lead">${e.tip}</p></div>${cupTable(cup.table)}` : `<p class="lead">${cup.event.tip} Первый этап: ${e.tip.toLowerCase()}</p>
    <div class="terms">${courseSvg(e)}<ol>${PLACES.map((s, i) => `<li>${medal(3 - i)}<span>${s}</span><b>${roubles(cup.event.prize * [1, 0.6, 0.3][i])}</b></li>`).join('')}</ol></div>`}
    <p class="lead">${crowd}${e.laps > 1 ? `, ${e.laps} круга` : ''}. Едете на машине «${car.name}»${best && !cup.stage ? `, ваш рекорд ${mark(cup.event, best.best)}` : ''}.</p>
    <div class="acts">${button('go', 'На старт', 'main')}${cup.stage ? '' : button('garage', 'Сменить машину')}${button('events', cup.stage ? 'Выйти из кубка' : 'Все испытания')}</div></div>`;
  }
  return `<div class="panel"><p class="where">${e.where}</p><h1>${e.title}</h1><p class="lead">${e.tip}</p>
    <div class="terms">${courseSvg(e)}<ol>${steps(e).map((s, i) => `<li>${medal(3 - i)}<span>${s}</span><b>${roubles(Math.round((e.prize * [1, 0.6, 0.3][i]) / 50) * 50)}</b></li>`).join('')}</ol></div>
    <p class="lead">${what}${e.laps > 1 ? `, ${e.laps} ${plural(e.laps, 'круг', 'круга', 'кругов')}` : ''}. Едете на машине «${car.name}»${best ? `, ваш рекорд ${mark(e, best.best)}` : ''}.${e.kind === 'drift' ? ' Включите режим DRIFT кнопкой под спидометром и ловите занос рулём сами.' : ''}</p>
    <div class="acts">${button('go', 'На старт', 'main')}${button('garage', 'Сменить машину')}${button('events', 'Все испытания')}</div></div>`;
}

/** @param standings [{name, me, time, left}] of a race @param pay {pay, within, record} */
export function eventResult(e, r, standings, { pay, within, record }, p) {
  const placed = e.kind === 'race' || e.kind === 'knockout';
  const title = placed ? (r.place === 1 ? 'Победа' : `${r.place}-е место`) : r.medal ? NAMES[r.medal] : 'Без медали';
  const next = EVENTS.slice(EVENTS.indexOf(e) + 1).find((x) => !p.events[x.id]?.medal);
  const list = standings.length
    ? `<ol class="standings">${standings.map((s, i) => `<li class="${s.me ? 'me' : ''}"><b>${i + 1}</b><span>${s.name}</span><b>${s.note || (s.time ? lap(s.time) : `ещё ${Math.max(10, Math.round(s.left / 10) * 10)} м`)}</b></li>`).join('')}</ol>`
    : `<dl class="marks"><div><dt>${e.kind === 'clock' ? 'Ворота' : e.kind === 'drift' ? 'Очки' : 'Время'}</dt><dd>${counts(e) ? r.points : lap(r.time)}</dd></div>
      ${r.cones ? `<div><dt>Сбито конусов: ${r.cones}</dt><dd>+${r.cones * CONE} с</dd></div>` : ''}${r.touches ? `<div><dt>Задето машин: ${r.touches}</dt><dd>+${r.touches * TOUCH} с</dd></div>` : ''}
      ${r.medal < 3 ? `<div><dt>${['До бронзы', 'До серебра', 'До золота'][r.medal]}</dt><dd>${counts(e) ? e.medals[2 - r.medal] - r.points : `${comma(Math.max(0.1, r.time - e.medals[2 - r.medal]))} с`}</dd></div>` : ''}</dl>`;
  return `<div class="panel">${medal(r.medal)}<h1>${title}</h1>${list}
    ${record ? '<p class="lead">Новый личный рекорд.</p>' : ''}
    <p class="earned">${pay ? `<b>+${roubles(pay)}</b>` : ''}<span>${pay ? '' : 'Приз дают за медаль. '}Всего ${roubles(p.money)}${within.length ? `, хватает на ${within.map((c) => c.name).join(' и ')}` : ''}</span></p>
    <div class="acts">${r.medal === 3 && next ? button(`event:${next.id}`, `Дальше: ${next.title}`, 'main') + button('restart', 'Ещё раз') : button('restart', 'Ещё раз', 'main')}${within.length ? button(`car:${within.at(-1).id}`, 'Посмотреть в гараже') : ''}${button('events', 'Все испытания')}</div></div>`;
}

/** After a race of a cup. @param total {place, points, medal} so far @param pay after the last race, otherwise null */
export function stageResult(cup, r, standings, total, pay, p) {
  const { event, stage, table } = cup;
  const place = r.place === 1 ? 'Победа на этапе' : `${r.place}-е место на этапе`;
  if (!pay) {
    return `<div class="panel"><p class="where">${event.title}, этап ${stage + 1} из ${event.stages.length}</p><h1>${place}</h1><p class="lead">Ваше время ${lap(r.time)}, очков за этап: ${CUP_POINTS[r.place - 1]}.</p>${cupTable(table, true)}
      <div class="acts">${button('stage', `Дальше: ${event.stages[stage + 1].title}`, 'main')}${button('events', 'Выйти из кубка')}</div></div>`;
  }
  return `<div class="panel">${medal(total.medal)}<h1>${total.place === 1 ? 'Кубок ваш' : `${total.place}-е место в кубке`}</h1><p class="lead">Последний этап: ${r.place === 1 ? 'победа' : `${r.place}-е место`}, время ${lap(r.time)}.</p>${cupTable(table, true)}
    <p class="earned">${pay.pay ? `<b>+${roubles(pay.pay)}</b>` : ''}<span>${pay.pay ? '' : 'Приз дают за медаль. '}Всего ${roubles(p.money)}</span></p>
    <div class="acts">${button(`event:${event.id}`, 'Кубок ещё раз', 'main')}${button('events', 'Все испытания')}</div></div>`;
}

/** Everybody in the order of arrival, those on the way by the metres they have left. */
export function standingsOf(contest, rivals) {
  const { event, result, round } = contest;
  if (!event.rivals) return [];
  if (event.kind === 'knockout') {
    // who is still in the race, then the others from the last to the first that went
    const racing = rivals.cars.filter((c) => c.id !== contest.gone).sort((a, b) => b.distance - a.distance).map((c) => ({ id: c.id, name: RIVAL_NAMES[c.id], note: 'в гонке' }));
    const gone = [...rivals.gone, ...(rivals.cars.some((c) => c.id === contest.gone) ? [{ id: contest.gone, lap: round - 1 }] : [])].reverse().map((g) => ({ id: g.id, name: RIVAL_NAMES[g.id], note: `до круга ${g.lap}` }));
    const me = { id: 'me', name: 'Вы', me: true, note: result.place === 1 ? lap(result.time) : `до круга ${round - 1}` };
    return result.place === 1 ? [me, ...racing.map((r) => ({ ...r, note: `до круга ${contest.laps}` })), ...gone] : [...racing, me, ...gone];
  }
  const list = rivals.cars.map((c) => ({ id: c.id, name: RIVAL_NAMES[c.id], time: c.done, left: rivals.distance - c.distance }));
  list.push({ id: 'me', name: 'Вы', me: true, time: contest.result.time, left: 0 });
  return list.sort((a, b) => (a.time ?? 1e5 + a.left) - (b.time ?? 1e5 + b.left));
}
