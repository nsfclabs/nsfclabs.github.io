const menu = document.querySelector('.menu-toggle');
const links = document.getElementById('links');
if (menu && links) {
  function closeMenu() {
    menu.setAttribute('aria-expanded', 'false');
  }
  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('focusin', event => {
    if (!links.contains(event.target) && event.target !== menu) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
}

const contents = [...document.querySelectorAll('.contents a')];
if (contents.length) {
  const sections = contents.map(link => document.querySelector(link.hash)).filter(Boolean);
  function markSection() {
    if (!sections.length) return;
    const atEnd = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    let active = sections.findLastIndex(heading => heading.getBoundingClientRect().top <= 130);
    if (atEnd) {
      const target = contents.findIndex(link => link.hash === location.hash);
      active = target >= 0 && sections[target] && sections[target].getBoundingClientRect().top >= 75
        ? target : sections.length - 1;
    }
    contents.forEach((link, i) => {
      if (i === Math.max(0, active)) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  markSection();
  window.addEventListener('scroll', markSection, { passive: true });
  window.addEventListener('resize', markSection);
  window.addEventListener('hashchange', markSection);
}

// Project two ribbons of points onto a curved axis. Redraw only on resize.
const canvas = document.querySelector('.helix');
const ctx = canvas ? canvas.getContext('2d') : null;
function drawHelix() {
  if (!canvas || !ctx) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * scale;
  canvas.height = canvas.clientHeight * scale;
  ctx.scale(canvas.width / 800, canvas.height / 260);
  const colors = ctx.createLinearGradient(0, 0, 800, 0);
  colors.addColorStop(0, '#a291ff');
  colors.addColorStop(.32, '#8dacf9');
  colors.addColorStop(.56, '#77f4ea');
  colors.addColorStop(.78, '#a9adff');
  colors.addColorStop(1, '#e7baff');
  ctx.fillStyle = ctx.strokeStyle = colors;
  function point(x, angle, radius) {
    const axis = 181 - x * .08 - 13 * Math.pow(x / 800, 5);
    const y = Math.cos(angle) * radius;
    return [x + .21 * y, axis + y, Math.sin(angle)];
  }
  function dot(x, y, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let x = -25; x <= 835; x += 3) {
    const phase = x / 83 + .25;
    const radius = 63 + x * .025;
    if (x % 12 === 2) {
      const a = point(x, phase, radius);
      const b = point(x, phase + Math.PI, radius);
      ctx.globalAlpha = .36;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      for (const [u, v] of [a,b]) dot(u, v, 2.2, .98);
    }
    for (const angle of [phase, phase + Math.PI]) {
      for (let i = -9; i <= 9; i++) {
        const [u, v, z] = point(x + i * .9, angle + i * .043, radius + i * 1.1);
        const depth = .68 + z * .28;
        dot(u, v, .55 + depth * .82, depth * (1 - Math.abs(i) * .072));
      }
    }
  }
  for (let i = 1; i < 600; i++) {
    const x = (i * 379.3) % 800;
    const y = (Math.sin(i * i) * 1111 + 1300) % 260;
    dot(x, y, .55 + (i % 7) * .13, .57 * y / 260);
  }
}
if (ctx) new ResizeObserver(drawHelix).observe(canvas);

