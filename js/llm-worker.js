// The language model runs in its own worker, so the board stays smooth while it writes.
import { WebWorkerMLCEngineHandler } from '../vendor/web-llm.js';
const h = new WebWorkerMLCEngineHandler();
self.onmessage = m => h.onmessage(m);
