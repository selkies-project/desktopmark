import { readFileSync } from 'node:fs';

// The measurement (harness/page/measure.js) runs in an isolated world of the viewer page, made over CDP: the page's
// script shares the DOM with it but cannot read or replace its state, so the frames, markers, crops and results it
// returns are its own. The canvas paint hook (harness/page/paint-hook.js) stays in the page's world, where a stream
// canvas's drawing is, and only tells the measurement that a frame was drawn.
const WORLD = 'desktopmark';
const sessions = new WeakMap();

// Adds the paint hook to `context`'s pages; call it before the page is made.
export async function hookPaints(context, hookPath) {
  await context.addInitScript({ path: hookPath });
}

// Installs the measurement in the isolated world of `page` and every document it navigates to.
export async function instrument(context, page, measurePath) {
  const cdp = await context.newCDPSession(page);
  const state = { cdp, id: null, frame: null };
  cdp.on('Runtime.executionContextCreated', ({ context: c }) => {
    if (c.name === WORLD && c.auxData && !c.auxData.isDefault && c.auxData.frameId === state.frame) state.id = c.id;
  });
  cdp.on('Runtime.executionContextDestroyed', ({ executionContextId }) => {
    if (executionContextId === state.id) state.id = null;
  });
  cdp.on('Runtime.executionContextsCleared', () => { state.id = null; });
  await cdp.send('Page.enable');
  state.frame = (await cdp.send('Page.getFrameTree')).frameTree.frame.id;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(measurePath, 'utf8'), worldName: WORLD });
  await cdp.send('Runtime.enable');
  sessions.set(page, state);
}

// Calls `fn(arg)` in the measurement's world of `page`, as page.evaluate calls it in the page's.
export async function measure(page, fn, arg) {
  const state = sessions.get(page);
  if (!state || state.id == null) throw new Error('the measurement is not in the page yet');
  const call = `(${fn})(${arg === undefined ? '' : JSON.stringify(arg)})`;
  const r = await state.cdp.send('Runtime.evaluate', { expression: call, contextId: state.id, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
