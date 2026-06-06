const fs = require('fs');
const vm = require('vm');

// Mock HTML structure
const htmlContent = fs.readFileSync('public/index.html', 'utf8');

// Basic DOM element mock
class MockElement {
  constructor(id, tagName = 'div') {
    this.id = id;
    this.tagName = tagName;
    this.classList = {
      classes: new Set(),
      add: (c) => this.classList.classes.add(c),
      remove: (c) => this.classList.classes.delete(c),
      contains: (c) => this.classList.classes.has(c)
    };
    this.style = {};
    this.textContent = '';
    this.innerHTML = '';
    this.children = [];
    this.getContext = () => ({
      clearRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      moveTo: () => {},
      lineTo: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} })
    });
  }
  
  querySelector(sel) {
    return new MockElement('sub-' + sel);
  }
  
  appendChild(child) {
    this.children.push(child);
  }
}

// Extract IDs from index.html to populate document mock
const idRegex = /id=["']([^"']+)["']/g;
const ids = new Set();
let match;
while ((match = idRegex.exec(htmlContent)) !== null) {
  ids.add(match[1]);
}

const elements = {};
ids.forEach(id => {
  elements[id] = new MockElement(id);
});

// Mock document
const documentMock = {
  body: new MockElement('body'),
  getElementById: (id) => {
    if (!elements[id]) {
      // Create dynamically if not found
      elements[id] = new MockElement(id);
    }
    return elements[id];
  },
  querySelectorAll: (selector) => {
    return [];
  },
  createElement: (tagName) => {
    return new MockElement('dynamic-' + Math.random(), tagName);
  },
  addEventListener: (event, callback) => {
    if (event === 'DOMContentLoaded') {
      documentMock.domContentLoadedCallback = callback;
    }
  }
};

// Mock localStorage
const localStorageMock = {
  store: {},
  getItem: (key) => localStorageMock.store[key] || null,
  setItem: (key, val) => { localStorageMock.store[key] = String(val); },
  removeItem: (key) => { delete localStorageMock.store[key]; }
};

// Mock window
const windowMock = {
  innerWidth: 1024,
  innerHeight: 768,
  addEventListener: (event, callback) => {},
  document: documentMock,
  localStorage: localStorageMock
};

// Load app.js code
let appCode = fs.readFileSync('public/app.js', 'utf8');

// Run context
const context = vm.createContext({
  window: windowMock,
  document: documentMock,
  localStorage: localStorageMock,
  console: {
    log: (...args) => console.log('[Browser Console Log]', ...args),
    error: (...args) => console.error('[Browser Console Error]', ...args),
    warn: (...args) => console.warn('[Browser Console Warn]', ...args)
  },
  Event: class {
    constructor(type, init) {}
  },
  setInterval: (fn, delay) => {},
  setTimeout: (fn, delay) => { fn(); },
  requestAnimationFrame: (fn) => {},
  documentMock: documentMock
});

try {
  console.log('Running app.js in mock sandbox...');
  vm.runInContext(appCode, context);
  console.log('app.js loaded successfully. Invoking DOMContentLoaded callback...');
  
  if (documentMock.domContentLoadedCallback) {
    documentMock.domContentLoadedCallback();
    console.log('DOMContentLoaded execution succeeded without throwing.');
    
    // Check state of overlay and container
    const authOverlay = elements['auth-overlay'];
    const appContainer = elements['app-container'];
    console.log('Auth Overlay classes:', Array.from(authOverlay.classList.classes));
    console.log('App Container classes:', Array.from(appContainer.classList.classes));
  } else {
    console.log('No DOMContentLoaded callback registered.');
  }
} catch (err) {
  console.error('CRASH DETECTED in app.js:', err);
}
