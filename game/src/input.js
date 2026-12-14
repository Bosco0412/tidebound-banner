// Mouse + keyboard folded into logical 1280x720 coordinates.
import { VIEW_W, VIEW_H } from './render.js';

export function attachInput(canvas, handlers) {
  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * VIEW_W,
      y: (event.clientY - rect.top) / rect.height * VIEW_H,
    };
  };
  canvas.addEventListener('mousemove', (e) => handlers.onMove(toLogical(e)));
  canvas.addEventListener('mousedown', (e) => {
    const p = toLogical(e);
    if (e.button === 2) handlers.onRightClick(p); else handlers.onClick(p);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
    if (keys.includes(e.key)) e.preventDefault();
    handlers.onKey(e.key);
  });
}
