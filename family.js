// Dùng chung cho app và trang tĩnh. Mọi nội dung đều đi qua textContent nên an toàn.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}
export const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
export const given = (name) => name.trim().split(/\s+/).at(-1);

export function avatar(p, photoUrl, cls = '') {
  const src = photoUrl(p);
  return h('span', { class: `av ${p.gender ?? ''} ${cls}`, 'aria-hidden': 'true' }, src ? h('img', { src, alt: '', loading: 'lazy' }) : given(p.full_name)[0].toUpperCase());
}
export function daysUntil(mmdd, now = new Date()) {
  const [m, d] = mmdd.split('-').map(Number);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const on = (y) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 ? x : new Date(y, m, 0); }; // 29/2 -> 28/2
  let next = on(now.getFullYear());
  if (next < start) next = on(now.getFullYear() + 1);
  return Math.round((next - start) / 86400000);
}
export const dm = (mmdd) => { const [m, d] = mmdd.split('-').map(Number); return `${d}/${m}`; };

export function birthdays(people, photoUrl, open, within = 45) {
  const soon = people.filter((p) => p.birthday && !p.deceased).map((p) => ({ p, n: daysUntil(p.birthday) }))
    .filter((x) => x.n <= within).sort((a, b) => a.n - b.n);
  if (!soon.length) return h('p', { class: 'mute' }, `Không có sinh nhật nào trong ${within} ngày tới.`);
  return h('div', { class: 'bdays' }, soon.map(({ p, n }) => h('button', { class: `bday ${n === 0 ? 'now' : ''}`, onclick: () => open(p) },
    avatar(p, photoUrl), h('span', {}, h('b', {}, p.full_name),
      h('span', { class: 'small' }, `${dm(p.birthday)}, ${n === 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : `còn ${n} ngày`}`)))));
}

/** Tra cứu quan hệ: cha mẹ, vợ chồng, số đời tính từ cặp ông bà đứng đầu cây chính. */
export function familyIndex({ people, spouses }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const mates = new Map(people.map((p) => [p.id, []]));
  for (const [a, b] of spouses) if (byId.has(a) && byId.has(b)) { mates.get(a).push(byId.get(b)); mates.get(b).push(byId.get(a)); }
  const kidsOf = new Map(people.map((p) => [p.id, []]));
  for (const k of people) for (const q of [k.parent1_id, k.parent2_id]) kidsOf.get(q)?.push(k);
  const parents = (p) => [byId.get(p.parent1_id), byId.get(p.parent2_id)].filter(Boolean);

  function build(p, seen, own = false) {
    seen.add(p.id);
    const ms = mates.get(p.id).filter((m) => !seen.has(m.id));
    ms.forEach((m) => seen.add(m.id));
    const from = own ? [p] : [p, ...ms];
    const kids = people.filter((k) => !seen.has(k.id) && from.some((x) => x.id === k.parent1_id || x.id === k.parent2_id));
    kids.forEach((k) => seen.add(k.id)); // giữ chỗ, tránh lặp khi anh em họ lấy nhau
    const nodes = kids.map((k) => build(k, seen));
    return { people: [p, ...ms], kids: nodes, count: nodes.reduce((n, x) => n + 1 + x.count, 0) };
  }
  const depths = new Map();
  const depth = (p) => {
    if (!depths.has(p.id)) depths.set(p.id, Math.max(0, ...kidsOf.get(p.id).map((k) => 1 + depth(k))));
    return depths.get(p.id);
  };
  const size = (p) => { const all = new Set(), add = (x) => kidsOf.get(x.id).forEach((k) => { if (!all.has(k.id)) { all.add(k.id); add(k); } }); add(p); return all.size; };
  const roots = people.filter((p) => !parents(p).length && !mates.get(p.id).some((m) => parents(m).length))
    .sort((a, b) => depth(b) - depth(a) || size(b) - size(a)); // cây nhiều đời nhất đứng đầu, bằng nhau thì cây đông hơn
  const seen = new Set(), forest = [];
  for (const r of [...roots, ...people]) if (!seen.has(r.id)) forest.push(build(r, seen));
  const gen = new Map();
  const number = (node, n) => { node.people.forEach((p) => gen.set(p.id, n)); node.kids.forEach((k) => number(k, n + 1)); };
  if (forest[0]?.kids.length) number(forest[0], 1);
  function ancestors(p) {
    const up = [];
    for (let x = p; ;) {
      const ps = parents(x);
      x = ps.find((q) => parents(q).length) ?? ps[0];
      if (!x) return up;
      up.unshift(x);
    }
  }
  return { byId, mates, parents, gen, forest, ancestors, from: (p) => build(p, new Set(), true) };
}

const LEVELS = 3; // số đời hiện sẵn
const opened = new Set(); // nhánh đang mở, giữ lại khi vẽ lại trang
/** Vẽ cả cây, hoặc chỉ từ một người trở xuống nếu có `from`. */
export function familyTree(data, photoUrl, open, from) {
  const ix = familyIndex(data);
  const card = (p) => h('button', { class: `person ${p.gender ?? ''} ${p.deceased ? 'gone' : ''}`, onclick: () => open(p) }, avatar(p, photoUrl),
    h('span', { class: 'grow' }, h('b', {}, p.full_name), h('small', {}, [p.nickname, p.occupation].filter(Boolean).join(', ') || (p.birthday && !p.deceased ? `Sinh nhật ${dm(p.birthday)}` : ''))));
  const label = (node) => { const g = ix.gen.get(node?.people[0].id); return g && h('span', { class: 'gen' }, `Đời ${g}`); };
  const branch = (node, level, limit) => [node.people.map(card), node.kids.length > 0 && kids(node, level + 1, limit)];
  function kids(node, level, limit) {
    const list = (max) => h('ul', { class: 'kids' }, ix.gen.has(node.kids[0].people[0].id) && h('li', {}, label(node.kids[0])), node.kids.map((k) => h('li', {}, branch(k, level, max))));
    if (level <= limit) return list(limit);
    const id = node.people[0].id, box = h('div', {});
    const draw = () => {
      const on = opened.has(id);
      box.replaceChildren(h('button', { class: 'unfold', 'aria-expanded': String(on), onclick: () => { if (on) opened.delete(id); else opened.add(id); draw(); box.firstChild.focus(); } }, on ? 'Thu gọn' : `Xem ${node.count} con cháu`), ...(on ? [list(level + 1)] : []));
    };
    draw();
    return box;
  }
  return (from ? [ix.from(from)] : ix.forest).map((t) => h('section', { class: 'tree' }, h('div', { class: 'root' }, label(t), t.people.map(card)),
    t.kids.length > 0 && [h('div', { class: 'stem' }), h('div', { class: 'branches' }, h('div', { class: 'genline' }, label(t.kids[0])), t.kids.map((k) => h('div', { class: 'branch' }, branch(k, 2, LEVELS))))]));
}
export function modal(title, ...content) {
  const d = h('dialog', { 'aria-label': title }, h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('h2', { class: 'grow' }, title), h('button', { class: 'btn', onclick: () => d.close() }, 'Đóng')), content));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export const info = (rows) => h('dl', { class: 'info' }, rows.filter(([, v]) => v).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
