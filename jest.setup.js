/**
 * Jest setup file to handle import.meta for CommonJS transforms
 */

// Polyfill import.meta for CommonJS environment
if (typeof import.meta === 'undefined') {
  (globalThis as any).import.meta = {
    url: 'file://' + __filename.replace(/\\/g, '/'),
  };
}