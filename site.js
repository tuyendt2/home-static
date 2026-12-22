import { avatar, dm, h, info, modal } from './family.js';
import { finderShortcut, onNavigate, openFinder, overview, personHash, personPage } from './explore.js';

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function unlock(password) {
  if (!crypto.subtle) throw new Error('Hãy mở trang bằng địa chỉ https');
  const r = await fetch('data.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('Không tải được dữ liệu, hãy thử lại');
  const f = await r.json();
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(f.salt), iterations: f.iter }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let out;
  try { out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(f.iv) }, key, bytes(f.data)); } catch { throw new Error('Mật khẩu không đúng'); }
  return JSON.parse(new TextDecoder().decode(out));
}
const photo = (p) => p.photo;
const details = (p) => {
  const rows = [['Tên ở nhà', p.nickname], ['Sinh nhật', p.birthday && dm(p.birthday)], ['Nghề nghiệp', p.occupation], ['Sở thích', p.hobbies], ['Năng khiếu', p.talents]];
  return rows.some(([, v]) => v) ? info(rows) : h('p', { class: 'mute' }, 'Chưa có thông tin.');
};
function show(d) {
  const root = document.getElementById('app');
  const find = () => openFinder(d, photo);
  const open = (p) => {
    const box = modal('Hồ sơ', h('div', { class: 'row' }, avatar(p, photo, 'big'), h('h1', { class: 'grow' }, p.full_name)), details(p),
      location.hash !== personHash(p) && h('div', { class: 'row' }, h('button', { class: 'btn main', onclick: () => { box.close(); location.hash = personHash(p); } }, 'Xem trang cá nhân')));
  };
  const render = () => {
    const id = location.hash.match(/^#\/nguoi\/(\d+)$/)?.[1];
    root.replaceChildren(h('main', {}, id ? personPage(d, id, photo, open, { find, details }) : [
      h('div', {}, h('h1', {}, 'Nhà Mình'), h('p', { class: 'mute' }, `Cập nhật ngày ${new Date(d.updated_at).toLocaleDateString('vi-VN')}`)), overview(d, photo, open, find)]));
  };
  document.title = 'Nhà Mình';
  render(); onNavigate(render); finderShortcut(find);
}
const form = document.querySelector('form'), err = form.querySelector('.err'), btn = form.querySelector('button');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Đang mở…';
  try { show(await unlock(form.password.value)); } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Mở trang'; }
});
