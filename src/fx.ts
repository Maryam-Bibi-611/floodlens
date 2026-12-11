// Decorative pointer effects only. No application state is read or changed.
export function installPointerFx() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let frame = 0;
  document.addEventListener(
    'pointermove',
    (event) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const card = (event.target as Element | null)?.closest?.<HTMLElement>(
          '.fl-spot, .fl-views button.rounded-2xl'
        );
        if (!card) return;
        const box = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${event.clientX - box.left}px`);
        card.style.setProperty('--my', `${event.clientY - box.top}px`);
      });
    },
    { passive: true }
  );

  document.addEventListener('pointerdown', (event) => {
    const button = (event.target as Element | null)?.closest?.<HTMLElement>('button.bg-blue-700');
    if (!button) return;
    const box = button.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * 2.2;
    const ripple = document.createElement('span');
    ripple.className = 'fl-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - box.left - size / 2}px`;
    ripple.style.top = `${event.clientY - box.top - size / 2}px`;
    button.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 600);
  });
}
