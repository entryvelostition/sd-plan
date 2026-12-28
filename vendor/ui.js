// Preact 10.29.8 + htm 3.1.1 (MIT), без сборки.
import { h, render } from './preact.module.js';
import htm from './htm.module.js';
export const html = htm.bind(h);
export { render };
export * from './hooks.module.js';
