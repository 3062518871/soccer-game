// Harbor Lights Soccer — keyboard and mouse.
// One job: turn raw events into a small state the game polls each frame.
// Keys are polled (not event-driven) so scripted playthroughs can press them too.
export function createInput(canvas) {
  const input = {
    keys: new Set(), // currently held, by KeyboardEvent.key (lower-cased for letters)
    mouseX: 640,
    mouseY: 400,
    clicked: false, // set on mousedown, consumed by the game loop
    anyKey: false, // set on any keydown, consumed by the title screen
  };

  function normKey(event) {
    const k = event.key;
    if (k === ' ') return ' ';
    return k.length === 1 ? k.toLowerCase() : k;
  }

  window.addEventListener('keydown', (event) => {
    const k = normKey(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      event.preventDefault();
    }
    if (!event.repeat) input.anyKey = true;
    input.keys.add(k);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(normKey(event));
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.clicked = true;
    input.anyKey = true;
  });

  return input;
}

// The four movement keys, as a unit vector (or 0,0 when none are held).
export function moveVector(input) {
  const k = input.keys;
  let x = 0;
  let y = 0;
  if (k.has('a') || k.has('ArrowLeft')) x -= 1;
  if (k.has('d') || k.has('ArrowRight')) x += 1;
  if (k.has('w') || k.has('ArrowUp')) y -= 1;
  if (k.has('s') || k.has('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.sqrt(2);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}
