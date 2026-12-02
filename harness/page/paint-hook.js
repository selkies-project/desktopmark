// Runs in the page's own world, as a canvas the stream paints can only be watched from there: when the measurement
// (harness/page/measure.js, in a world of its own) asks for one canvas with a `desktopmark-hook` event on it, the
// drawing methods of that canvas's own 2D context are wrapped, and each frame that drew on it ends with a
// `desktopmark-paint` event on the canvas. Nothing else is kept here: what is counted and measured lives in the
// measurement's world, which the page cannot reach, so a page that tampers with this hook can only take frames away
// or add paint notifications, never change a marker, a crop or a result.
(() => {
  const hooked = new WeakSet();
  document.addEventListener('desktopmark-hook', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLCanvasElement) || hooked.has(el)) return;
    let c;
    try { c = el.getContext('2d'); } catch { return; }
    if (!c) return;
    hooked.add(el);
    let pending = false;
    for (const m of ['drawImage', 'putImageData', 'fillRect', 'clearRect', 'fill']) {
      const orig = c[m].bind(c);
      c[m] = (...a) => {
        const r = orig(...a);
        if (!pending) {
          pending = true;
          requestAnimationFrame(() => { pending = false; el.dispatchEvent(new Event('desktopmark-paint')); });
        }
        return r;
      };
    }
  }, true);
})();
