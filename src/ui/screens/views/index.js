import { createViewRegistry } from '../registry.js';
export const viewRegistry = createViewRegistry(import.meta.glob(['./*.js', '!./index.js'], { eager: true }));
