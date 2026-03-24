/**
 * Jest setup file to mock import.meta for CommonJS compatibility
 */

// Mock import.meta.url
Object.defineProperty(globalThis, 'import', {
  value: {
    meta: {
      url: 'file://' + __filename.replace(/\\/g, '/'),
    },
  },
  configurable: true,
});