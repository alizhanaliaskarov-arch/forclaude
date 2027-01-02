// The small sheet over the instruments while the car stands: doors, petrol pump, car wash.
const FIRST = { flat: 'spare', pump: 'full', filling: 'stop', wash: 'wash', doors: 'all', salon: 'next' };
const button = (act, text, kind = '', off = false) => `<button type="button" class="act small ${kind}" data-care="${act}"${off ? ' disabled' : ''}>${text}</button>`;
const bar = (share) => `<i class="bar"><i style="transform:scaleX(${share.toFixed(3)})"></i></i>`;
const NAMES = { hood: 'Капот', boot: 'Багажник', door_fl: 'Передняя левая дверь', door_fr: 'Передняя правая дверь', door_rl: 'Задняя левая дверь', door_rr: 'Задняя правая дверь' };

/** The car from above, nose to the left; every part that opens is a button. */
function scheme({ outline, glass: [a, b, c, d] }, names, open) {
  const K = 44;
  const at = (z, x) => `${(-z * K).toFixed(1)},${(x * K).toFixed(1)}`; // the car's left side (+x) lies at the bottom
  const poly = (pts) => pts.map(([z, x]) => at(z, x)).join(' ');
  const body = [...outline, ...[...outline].reverse().map(([z, w]) => [z, -w])];
  const widest = Math.max(...outline.map(([, w]) => w));
  const [nose, tail] = [outline[0][0], outline.at(-1)[0]];
  const coupe = !names.includes('door_rl');
  const mid = coupe ? c + 0.25 : (b + c) / 2 + 0.05;
  const part = (name, pts, ajar) => {
    const on = open.includes(name);
    return `<g role="button" tabindex="0" data-care="${name}" aria-pressed="${on}" aria-label="${NAMES[name]}"><polygon class="part" points="${poly(on ? ajar : pts)}"/><polygon class="touch" points="${poly(pts)}"/></g>`;
  };
  const door = (name, z0, z1, s) => {
    const w = widest * s;
    const o = w + 0.55 * s;
    // open: a leaf that stands off the body, hinged at the front
    return part(name, [[z0, w * 0.52], [z0, w], [z1, w], [z1, w * 0.52]], [[z0, w - 0.1 * s], [z0 + 0.05, w], [z0 - (z0 - z1) * 0.62, o], [z0 - (z0 - z1) * 0.7, o - 0.12 * s]]);
  };
  const lid = (name, z0, z1) => part(name, [[z0, -0.72], [z0, 0.72], [z1, 0.72], [z1, -0.72]], [[z0, -0.72], [z0, 0.72], [z1, 0.72], [z1, -0.72]]);
  const doors = [1, -1].flatMap((s) => [door(s > 0 ? 'door_fl' : 'door_fr', b + 0.35, mid, s), ...(coupe ? [] : [door(s > 0 ? 'door_rl' : 'door_rr', mid - 0.05, c + 0.05, s)])]);
  return `<svg class="scheme" viewBox="${-nose * K - 8} -68 ${(nose - tail) * K + 16} 136" role="group" aria-label="Что открыть">
    <polygon class="body" points="${poly(body)}"/>
    ${lid('hood', nose - 0.12, a + 0.05)}${lid('boot', Math.min(c - 0.2, tail + 0.95), tail + 0.08)}
    <polygon class="window" points="${poly([[a, -0.7], [a, 0.7], [b, 0.58], [b, -0.58]])}"/>
    ${doors.join('')}</svg>`;
}

const SHEET = {
  doors: ({ spec, names, open }) => `<div class="care-doors">${scheme(spec, names, open)}<div class="care-row">${button('all', open.length ? 'Закрыть всё' : 'Открыть всё', 'main')}${button('shut', 'Готово')}</div></div>`,
  pump: ({ words, fuel, tank, share, full, can }) => `<p><b>${words.at}</b><span>${words.holds} ${fuel} из ${tank} ${words.unit}</span></p>${bar(share)}<div class="care-row">${button('full', `${full.all ? words.full : `${Math.floor(full.litres)} ${words.unit}`}<small>${full.cost}</small>`, 'main')}${can ? button('can', `${Math.round(can.litres)} ${words.unit}<small>${can.cost}</small>`) : ''}</div>`,
  filling: ({ words, litres, cost, share }) => `<p><b class="count">${litres} ${words.unit}</b><span class="count">${cost}</span></p>${bar(share)}<div class="care-row">${button('stop', 'Хватит', 'main')}</div>`,
  wash: ({ price, can, dirty }) => `<p><b>Автомойка</b><span>${dirty ? 'Машина грязная' : 'Машина почти чистая'}</span></p><div class="care-row">${button('wash', `${can ? 'Помыть' : 'Не хватает денег'}<small>${price}</small>`, 'main', !can)}</div>`,
  salon: ({ name, at, off }) => `<p><b>Автосалон</b><span>${name}, ${at}</span></p><div class="care-row">${button('prev', 'Предыдущая', '', off)}${button('next', 'Следующая', 'main', off)}</div>`,
  flat: ({ title, which }) => `<p><b>${title}</b><span>${which}</span></p><div class="care-row">${button('spare', 'Поставить запаску', 'main')}</div>`,
  spare: ({ title, share }) => `<p><b>${title}</b><span>Меняем</span></p>${bar(share)}`,
  washing: ({ title, share }) => `<p><b>${title}</b></p>${bar(share)}`,
};

export class CareSheet {
  /** @param act called with the name of what was pressed */
  constructor(act) {
    this.root = document.getElementById('care');
    const press = (e) => {
      const el = e.target.closest('[data-care]');
      if (!el || el.disabled) return;
      act(el.dataset.care);
      el.blur();
    };
    this.root.addEventListener('click', press);
    this.root.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' || e.target.tagName === 'BUTTON') return;
      press(e);
    });
  }

  /** The action of the yellow button. */
  get first() {
    return this.kind && !this.root.querySelector('.main')?.disabled ? FIRST[this.kind] : null;
  }

  /** @param offer [kind, data] or null; the page is touched only when something changed */
  show(offer) {
    const html = offer ? SHEET[offer[0]](offer[1]) : '';
    if (html === this.html) return;
    const same = this.kind === offer?.[0];
    this.kind = offer?.[0] || null;
    // while petrol flows only the numbers change: the button under the finger has to stay
    if (same && ['filling', 'washing', 'spare'].includes(this.kind)) {
      const t = document.createElement('template');
      t.innerHTML = html;
      for (const q of ['p', '.bar']) this.root.querySelector(q).replaceWith(t.content.querySelector(q));
    } else this.root.innerHTML = html;
    this.html = html;
    this.root.hidden = !offer;
    document.body.classList.toggle('caring', !!offer);
  }
}
