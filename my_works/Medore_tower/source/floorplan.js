// Tooltip of the floor that is pointed at in the Lakefront view (floor number, Floor plan button) and the plan itself.
// Each room that has a 3D model is a button: the picture zooms into it and its walk starts. The other rooms are only part of the picture.
import plan from './tex/floorplan.webp';
// name, place on the picture (left, top, right, bottom of 1774 x 887), walk
const ROOMS = [['Office', 105, 90, 650, 412, 'office'], ['Game room', 676, 92, 1115, 415, 'billiards'], ['Gym', 1140, 90, 1660, 415, 'gym'],
  ['Bath', 515, 512, 790, 745, 'bath'], ['Sauna', 792, 515, 1078, 745, 'sauna']];
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
export function floorUI({ visit, opened }) {
  const tip = document.createElement('div'); tip.id = 'ftip'; tip.inert = true; tip.innerHTML = '<b><small>Floor</small><i></i></b><button type="button">Floor plan <span aria-hidden="true">&rarr;</span></button>';
  const box = document.createElement('div'); box.id = 'fplan'; box.inert = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Floor plan');
  box.innerHTML = `<div class="sheet"><h2></h2><div class="stage"><div class="zoom"><img src="${plan}" alt="Plan of the floor">${ROOMS.map(([n, l, t, r, b]) => `<button type="button" class="room" style="left:${l / 17.74}%;top:${t / 8.87}%;width:${(r - l) / 17.74}%;height:${(b - t) / 8.87}%"><span>${n}</span></button>`).join('')}</div></div><p></p><button type="button" class="shut">Close</button></div>`;
  const veil = document.createElement('div'); veil.id = 'fveil'; // black over everything while the plan gives way to the room
  document.body.append(tip, box, veil);
  const zoom = box.querySelector('.zoom'), note = box.querySelector('p'), shut = box.querySelector('.shut'), HELP = 'Pick a room to walk through it', name = n => 'Floor ' + (n - 4); // 5 = the first floor above the lobby
  let spot = null, timer = 0, going = 0;
  const hide = () => { clearTimeout(timer); timer = 0; spot = null; tip.classList.remove('on'); tip.inert = true; };
  const leave = () => { if (spot && !timer && box.inert) timer = setTimeout(hide, 700); }; // time to get from the tower to the button
  const stay = () => { clearTimeout(timer); timer = 0; };
  function show(s, x, y) { stay(); if (spot && spot.floor === s.floor) return; const was = tip.classList.contains('on') ? spot.floor : 0, num = tip.querySelector('i'); spot = s; num.textContent = s.floor - 4; tip.classList.toggle('glide', !!was); tip.classList.add('on');
    if (was && !CALM) num.animate([{ transform: `translateY(${s.floor > was ? -70 : 70}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); // from floor to floor the label glides along and its number rolls
    tip.inert = false;
    const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, x + 28 + w > innerWidth ? x - 28 - w : x + 28) + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2)) + 'px'; }
  const reset = () => { zoom.style.transition = 'none'; zoom.style.transform = ''; box.classList.remove('going'); note.textContent = HELP; void zoom.offsetWidth; zoom.style.transition = ''; }; // at once, before it opens again
  const close = () => { clearTimeout(going); going = 0; box.classList.remove('on'); box.inert = true; }; // the picture stays as it is while it fades
  function open() { if (!spot) return; opened?.(); stay(); reset(); box.querySelector('h2').textContent = name(spot.floor) + ' plan'; box.classList.add('on'); box.inert = false; tip.classList.remove('on'); tip.inert = true; shut.focus(); }
  box.querySelectorAll('.room').forEach((b, i) => { b.onclick = () => { const [n, l, t, r, bottom, walk] = ROOMS[i], cx = (l + r) / 2 / 17.74, cy = (t + bottom) / 2 / 8.87, k = Math.min(3.2, 1500 / (r - l)); if (going) return; b.blur();
    // the middle of the room moves to the middle of the picture while it grows
    zoom.style.transformOrigin = cx + '% ' + cy + '%'; zoom.style.transform = `translate(${50 - cx}%,${50 - cy}%) scale(${k})`;
    note.textContent = 'Opening the ' + n.toLowerCase(); box.classList.add('going'); veil.classList.add('on'); going = setTimeout(() => { const s = spot; going = 0; close(); hide(); if (s) visit(walk, s.floor);
      requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('on'))); }, 1300); }; }); // the black lifts once the room has been drawn
  tip.addEventListener('pointerenter', stay); tip.addEventListener('pointerleave', leave); tip.querySelector('button').onclick = open;
  shut.onclick = () => { veil.classList.remove('on'); close(); hide(); }; box.addEventListener('click', e => { if (e.target === box) shut.click(); }); addEventListener('keydown', e => { if (e.key === 'Escape' && !box.inert) shut.click(); });
  return { show, leave, hide() { close(); hide(); }, get planOpen() { return !box.inert; }, get floor() { return spot ? spot.floor : 0; } };
}
