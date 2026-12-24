import gsap from 'gsap';

export function animateSuccessCheckmark(target: string | Element | null) {
  if (!target) return;
  const elements = typeof target === 'string' ? document.querySelectorAll(target) : [target];
  elements.forEach((el) => {
    if (!el) return;
    gsap.fromTo(
      el,
      { scale: 0, opacity: 0, rotation: -90 },
      { scale: 1, opacity: 1, rotation: 0, duration: 0.6, ease: 'back.out(1.7)', overwrite: 'auto' }
    );
  });
}

export function animateReceiptBadge(target: string | Element | null) {
  if (!target) return;
  const elements = typeof target === 'string' ? document.querySelectorAll(target) : [target];
  elements.forEach((el) => {
    if (!el) return;
    gsap.fromTo(
      el,
      { y: 15, opacity: 0, scale: 0.95 },
      { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out', overwrite: 'auto' }
    );
    // Add subtle glow pulse
    gsap.to(el, {
      boxShadow: '0 0 20px rgba(16, 185, 129, 0.4)',
      duration: 0.8,
      yoyo: true,
      repeat: 1,
      ease: 'sine.inOut',
    });
  });
}
