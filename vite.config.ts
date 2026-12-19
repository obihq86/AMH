import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function firebaseStub() {
  return {
    name: 'firebase-stub',
    resolveId(id) {
      if (id.startsWith('firebase/')) {
        return '\0firebase-stub:' + id;
      }
    },
    load(id) {
      if (id.startsWith('\0firebase-stub:')) {
        const module = id.replace('\0firebase-stub:', '');
        const stubs = {
          'firebase/app': `
            export function initializeApp() { return { name: '[DEFAULT]', options: {} }; }
            export function getApps() { return []; }
            export function getApp() { return { name: '[DEFAULT]', options: {} }; }
          `,
          'firebase/auth': `
            export function getAuth() { return { currentUser: null }; }
            export function signInAnonymously() { return Promise.resolve({ user: null }); }
            export function signInWithCustomToken() { return Promise.resolve({ user: null }); }
            export function onAuthStateChanged(auth, callback) { callback(null); return () => {}; }
            export class GoogleAuthProvider { constructor() {} }
            export function signInWithPopup() { return Promise.resolve({ user: null }); }
          `,
          'firebase/firestore': `
            export function getFirestore() { return {}; }
            export function doc() { return { id: '', path: '' }; }
            export function setDoc() { return Promise.resolve(); }
            export function getDoc() { return Promise.resolve({ exists: () => false, data: () => ({}) }); }
            export function onSnapshot(docRef, callback) { callback({ exists: () => false, data: () => ({}) }); return () => {}; }
          `
        };
        return stubs[module] || 'export {};';
      }
    }
  };
}

export default defineConfig({
  plugins: [firebaseStub(), react(), tailwindcss()],
  build: {
    outDir: 'dist',
    cssCodeSplit: false, // Fix for html-inline-proxy error
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'icons': ['lucide-react']
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: ['.trycloudflare.com']
  }
});
