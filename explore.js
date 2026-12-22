// Tìm kiếm và trang cá nhân. Dùng chung cho app và trang tĩnh.
import { avatar, birthdays, daysUntil, dm, familyIndex, familyTree, h, plain } from './family.js';

export const personHash = (p) => `#/nguoi/${p.id}`;

/** Tô đậm phần khớp. plain() đổi từng chữ một nên vị trí trong chuỗi gốc giữ nguyên. */
function highlight(text, words) {
  const s = [...text.normalize('NFC')], flat = s.map((c) => plain(c)[0] ?? ' ').join('');
  const hit = s.map(() => false);
  for (const w of words) for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + 1)) hit.fill(true, i, i + w.length);
  const out = [];
  s.forEach((c, i) => { const l = out.at(-1); if (l && l.on === hit[i]) l.t += c; else out.push({ on: hit[i], t: c }); });
  return out.map((x) => (x.on ? h('mark', {}, x.t) : x.t));
}
const EXTRA = [['nickname', 'Tên ở nhà'], ['occupation', 'Nghề nghiệp'], ['talents', 'Năng khiếu'], ['hobbies', 'Sở thích']];

export function findPeople(people, query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return people.map((p) => {
    const name = plain(p.full_name), parts = name.split(/\s+/);
    const all = [name, ...EXTRA.map(([f]) => plain(p[f] ?? ''))];
    if (!words.every((w) => all.some((t) => t.includes(w)))) return null;
    const inName = words.every((w) => name.includes(w));
    // Tên gọi quan trọng nhất, rồi tới họ và đệm, cuối cùng là nghề nghiệp, sở thích.
    const score = parts.at(-1) === words.at(-1) && inName ? 0 : inName && parts.at(-1).startsWith(words.at(-1)) ? 1 : inName ? 2 : 3;
    const why = inName ? null : EXTRA.find(([f]) => words.some((w) => plain(p[f] ?? '').includes(w)));
    return { p, words, score, why };
  }).filter(Boolean).sort((a, b) => a.score - b.score);
}

function context(p, ix) {
  const names = (ps) => ps.map((x) => x.full_name).join(' và ');
  const parents = ix.parents(p), mates = ix.mates.get(p.id);
  const rel = parents.length ? `Con của ${names(parents)}` : mates.length ? `${{ nu: 'Vợ', nam: 'Chồng' }[p.gender] ?? 'Vợ/chồng'} của ${names(mates)}` : '';
  const g = ix.gen.get(p.id);
  return g ? `Đời ${g}${rel && `, ${rel[0].toLowerCase()}${rel.slice(1)}`}` : rel;
}

export function openFinder(data, photoUrl) {
  if (document.querySelector('dialog[open]')) return;
  const ix = familyIndex(data);
  let rows = [], at = 0;
  const go = (p) => { d.close(); location.hash = personHash(p); };
  const input = h('input', { type: 'search', placeholder: 'Tên, nghề nghiệp, sở thích…', 'aria-label': 'Tìm người thân', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'finder-list' });
  const list = h('div', { id: 'finder-list', role: 'listbox', 'aria-label': 'Kết quả' });
  const note = h('p', { class: 'small mute note', role: 'status' });
  const mark = () => {
    [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === at)));
    const el = list.children[at];
    if (el) { input.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const draw = () => {
    const q = input.value.trim();
    if (q) rows = findPeople(data.people, q);
    else rows = data.people.filter((p) => p.birthday && !p.deceased).sort((a, b) => daysUntil(a.birthday) - daysUntil(b.birthday)).slice(0, 4).map((p) => ({ p, words: [], birthday: true }));
    const total = rows.length;
    rows = rows.slice(0, 30); at = 0;
    note.textContent = !q ? (total ? 'Sắp đến sinh nhật' : 'Gõ để tìm người thân') : !total ? `Chưa thấy ai khớp với “${q}”` : total > rows.length ? `${total} người, đang hiện ${rows.length} người khớp nhất` : `${total} người`;
    list.replaceChildren(...rows.map(({ p, words, why, birthday }, i) => h('div', { class: 'hit', role: 'option', id: `hit-${i}`, onclick: () => go(p), onpointermove: () => { if (at !== i) { at = i; mark(); } } },
      avatar(p, photoUrl), h('span', { class: 'grow' }, h('b', {}, highlight(p.full_name, words)),
        h('small', {}, birthday ? `Sinh nhật ${dm(p.birthday)}` : why ? [`${why[1]}: `, highlight(p[why[0]], words)] : context(p, ix))))));
    mark();
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); }
    if (e.key === 'Enter') { e.preventDefault(); if (rows[at]) go(rows[at].p); }
    if (e.key === 'Escape') { e.preventDefault(); d.close(); } // ô search tự xóa chữ trước, nên đóng luôn
  });
  const d = h('dialog', { class: 'finder', 'aria-label': 'Tìm người thân' }, h('div', { class: 'bar' }, lens(), input, h('button', { class: 'x', 'aria-label': 'Đóng', onclick: () => d.close() }, 'Đóng')), note, list);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal(); input.focus(); draw();
}
function lens() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' })) s.setAttribute(k, v);
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.5 16.5L21 21');
  s.append(p);
  return s;
}
export const finderButton = (open) => h('button', { class: 'findbtn', onclick: open, 'aria-label': 'Tìm người thân' }, lens(), h('span', { class: 'grow' }, 'Tìm người thân'), h('kbd', { 'aria-hidden': 'true' }, '/'));
export function finderShortcut(open) {
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest?.('input,textarea,select,[contenteditable]');
    if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); open(); }
  });
}

export function overview(data, photoUrl, open, find) {
  return [finderButton(find), h('section', { class: 'stack', style: 'min-width:0' }, h('h2', {}, 'Sinh nhật sắp tới'), birthdays(data.people, photoUrl, open)),
    h('div', {}, familyTree(data, photoUrl, open))];
}

/** Trang cá nhân: cây bắt đầu từ đời của người này. */
export function personPage(data, id, photoUrl, open, { find, actions, details }) {
  const ix = familyIndex(data), p = ix.byId.get(Number(id));
  if (!p) return [h('h1', {}, 'Không tìm thấy người này'), h('p', {}, h('a', { href: '#/gia-pha' }, 'Về cả gia đình'))];
  const parents = ix.parents(p);
  const siblings = data.people.filter((x) => x.id !== p.id && parents.some((q) => x.parent1_id === q.id || x.parent2_id === q.id));
  const rel = (label, ps) => ps.length > 0 && h('div', {}, h('h3', {}, label), h('div', { class: 'relatives' }, ps.map((x) => h('a', { class: `person ${x.deceased ? 'gone' : ''}`, href: personHash(x) }, avatar(x, photoUrl), h('b', { class: 'grow' }, x.full_name)))));
  const relatives = [rel('Cha mẹ', parents), rel('Vợ/chồng', ix.mates.get(p.id)), rel('Anh chị em', siblings)].filter(Boolean);
  const hasKids = data.people.some((k) => k.parent1_id === p.id || k.parent2_id === p.id);
  const sub = [ix.gen.has(p.id) && `Đời ${ix.gen.get(p.id)}`, p.nickname, p.occupation].filter(Boolean).join(', ');
  requestAnimationFrame(() => { const c = document.querySelector('.crumbs'); if (c) c.scrollLeft = c.scrollWidth; });
  return [
    h('div', { class: 'row trail' }, h('nav', { class: 'crumbs grow', 'aria-label': 'Các đời trước' }, h('a', { href: '#/gia-pha' }, 'Cả gia đình'),
      ix.ancestors(p).map((x) => h('a', { href: personHash(x) }, x.full_name)), h('span', { 'aria-current': 'page' }, p.full_name)), finderButton(find)),
    h('header', { class: `hero ${p.deceased ? 'gone' : ''}` }, avatar(p, photoUrl, 'big'), h('div', { class: 'grow stack' }, h('div', {}, h('h1', {}, p.full_name), sub && h('p', { class: 'mute' }, sub)), actions?.(p))),
    hasKids && h('section', { class: 'stack' }, h('h2', {}, `Con cháu của ${p.full_name}`), h('div', {}, familyTree(data, photoUrl, open, p))),
    h('div', { class: 'two' }, h('section', { class: 'panel' }, h('h2', {}, 'Thông tin'), details(p)), relatives.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Người thân'), relatives)),
  ].filter(Boolean);
}

/** Mở trang mới thì lên đầu trang; bấm Quay lại thì về đúng chỗ đang xem dở. */
export function onNavigate(render) {
  history.scrollRestoration = 'manual';
  const pos = new Map();
  let key = 0, next = 1;
  history.replaceState({ key }, '');
  addEventListener('hashchange', () => {
    pos.set(key, scrollY);
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    const back = history.state?.key;
    if (back == null) history.replaceState({ key: key = next++ }, ''); else key = back;
    render();
    scrollTo(0, pos.get(key) ?? 0);
  });
}
