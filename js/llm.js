// Optional on-device language model. Nothing you type or play is sent anywhere: the model runs in the browser.
//   chrome : the model built into desktop Chrome (Prompt API)
//   webllm : a small open model (Qwen) downloaded once and run on the phone's GPU (WebGPU)
import { get, set } from './store.js';

export const MODELS = { // sizes are approximate downloads
  light: ['Light', 'Qwen3-0.6B', 'Qwen3-0.6B', '~0.4 GB'],
  mid: ['Balanced', 'Qwen3.5-0.8B', 'Qwen3.5-0.8B', '~0.5 GB'],
  strong: ['Strong', 'Qwen3.5-2B', 'Qwen3.5-2B', '~1.2 GB'],
};
export const pref = () => Object.assign({ on: false, kind: null, model: 'light' }, get('llm', {}));
const S = { state: 'off', pct: 0, err: '' }; // off | loading | ready | error
let eng = null, worker = null, web = null, loading = null, idle = 0, chain = Promise.resolve(), listener = () => { };
export const status = () => ({ ...S });
export const onChange = f => { listener = f; };
const put = o => { Object.assign(S, o); listener(status()); };
const CHROME = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

// What can this device run?
export async function detect() {
  let chrome = 'unavailable', gpu = false, f16 = false;
  try { if ('LanguageModel' in self) chrome = await self.LanguageModel.availability(CHROME); } catch (e) { }
  try { const a = navigator.gpu && await navigator.gpu.requestAdapter(); gpu = !!a; f16 = !!a && a.features.has('shader-f16'); } catch (e) { }
  return { chrome: chrome !== 'unavailable', gpu, f16 };
}
export const ready = () => pref().on && S.state !== 'error' && (S.state === 'ready' || S.state === 'off');

export async function enable(kind, model) { set('llm', { on: true, kind, model: model || pref().model }); await unload(); return load(); }
export function load() {
  if (S.state === 'ready') return Promise.resolve(true);
  if (loading) return loading;
  const p = pref();
  put({ state: 'loading', pct: 0, err: '' });
  loading = (async () => {
    if (p.kind === 'chrome') {
      const s = await self.LanguageModel.create({ ...CHROME, monitor(m) { m.addEventListener('downloadprogress', e => put({ pct: e.loaded })); } });
      s.destroy();
      eng = async (sys, user, o) => {
        const x = await self.LanguageModel.create({ ...CHROME, initialPrompts: [{ role: 'system', content: sys }] });
        try { return await x.prompt(user, { signal: o.signal, ...(o.schema ? { responseConstraint: o.schema } : {}) }); } finally { x.destroy(); }
      };
    } else {
      const { f16, gpu } = await detect(); if (!gpu) throw new Error('This browser has no WebGPU, so it cannot run a language model.');
      const { WebWorkerMLCEngine } = await import('../vendor/web-llm.js');
      worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
      const failed = new Promise((_, no) => { worker.onerror = e => no(new Error(e.message || 'The model worker could not start.')); });
      web = new WebWorkerMLCEngine(worker, { initProgressCallback: r => put({ pct: r.progress || 0 }) });
      const id = `${(MODELS[p.model] || MODELS.light)[1]}-q4${f16 ? 'f16' : 'f32'}_1-MLC`;
      await Promise.race([web.reload(id, { context_window_size: 2048 }), failed]);
      eng = async (sys, user, o) => {
        const stop = () => { try { web.interruptGenerate(); } catch (e) { } }; o.signal.addEventListener('abort', stop);
        const r = await web.chat.completions.create({ messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], max_tokens: o.max || 160, temperature: .3,
          extra_body: { enable_thinking: false }, ...(o.schema ? { response_format: { type: 'json_object', schema: JSON.stringify(o.schema) } } : {}) });
        return r.choices[0].message.content || '';
      };
    }
    put({ state: 'ready', pct: 1 }); return true;
  })().catch(async e => { await unload(); put({ state: 'error', err: /fetch|network/i.test(String(e && e.message)) ? 'the model could not be downloaded. Check your connection and try again.' : String(e && e.message || e).slice(0, 160) }); return false; }).finally(() => { loading = null; });
  return loading;
}
// Free the GPU memory (the downloaded model stays on the device).
export async function unload() { clearTimeout(idle); const w = web, k = worker; eng = web = worker = null; try { if (w) await Promise.race([w.unload(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) { } if (k) k.terminate(); put({ state: 'off', pct: 0 }); }
export async function disable(remove) {
  const p = pref(); set('llm', { ...p, on: false }); await unload();
  if (remove && p.kind === 'webllm') { try { const m = await import('../vendor/web-llm.js'); for (const q of ['f16', 'f32']) await m.deleteModelAllInfoInCache(`${MODELS[p.model][1]}-q4${q}_1-MLC`).catch(() => { }); } catch (e) { } }
}
// One question at a time. Rejects after `timeout` ms so the app never waits for a slow phone.
export function ask(sys, user, o = {}) {
  const job = async () => {
    if (S.state !== 'ready' && !await load()) throw new Error(S.err || 'model unavailable');
    clearTimeout(idle); const ctl = new AbortController(); let t;
    try { return await Promise.race([eng(sys, user, { ...o, signal: ctl.signal }), new Promise((_, no) => { t = setTimeout(() => { ctl.abort(); no(new Error('timeout')); }, o.timeout || 25000); })]); }
    finally { clearTimeout(t); idle = setTimeout(unload, 5 * 60000); }
  };
  const p = chain.then(job); chain = p.catch(() => { }); return p;
}
