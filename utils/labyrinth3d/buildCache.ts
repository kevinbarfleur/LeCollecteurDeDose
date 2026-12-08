// The results of the deterministic builds of the 3D scenes (carved maps, stone surfaces, walls and
// floors of blocks, grime), computed once. They are kept for the visit (memory) and in the browser
// for the next visits (IndexedDB), so that a scene is put together from ready pieces instead of
// computing them again: the Temple's door went from 2.3 s to a few hundred milliseconds.
//
// The stored pieces belong to one version of the code that builds them (`configureBuildCache`):
// a new version of the site starts an empty store. This module never loads three.js: the codec of
// geometries lives with them (utils/labyrinth3d/masonry.ts).

export type Codec<T> = { encode(value: T): Promise<unknown>, decode(stored: unknown): Promise<T> };

const memory = new Map<string, Promise<unknown>>();
const settled = new Map<string, unknown>();
let version: Promise<string | null> = Promise.resolve(null);
let database: Promise<IDBDatabase | null> | null = null;

const DB = 'collecteur-scenes', STORE = 'builds';

/**
 * Called once at start (plugins/scene-cache.client.ts): the version of the builders, or null to
 * keep the pieces in memory only. It may come later (a promise): the store waits for it, the page
 * never does.
 */
export function configureBuildCache(options: { version: string | null | Promise<string | null> }) {
  version = Promise.resolve(options.version);
  database = null;
}

function open(): Promise<IDBDatabase | null> {
  database ??= version.then(current => current && typeof indexedDB !== 'undefined' ? connect(current) : null);
  return database;
}

function connect(version: string): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      // Pieces of another version of the builders are of no use: the store starts again.
      const check = db.transaction(STORE, 'readonly').objectStore(STORE).get('version');
      check.onsuccess = () => {
        if (check.result === version) return resolve(db);
        const reset = db.transaction(STORE, 'readwrite');
        reset.objectStore(STORE).clear();
        reset.objectStore(STORE).put(version, 'version');
        reset.oncomplete = () => resolve(db);
        reset.onerror = () => resolve(null);
      };
      check.onerror = () => resolve(null);
    };
  });
}

async function read(key: string): Promise<unknown> {
  const db = await open();
  if (!db) return undefined;
  return new Promise(resolve => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
  });
}

async function write(key: string, value: unknown) {
  const db = await open();
  if (!db) return;
  await new Promise<void>(resolve => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
  });
}

/**
 * The piece `key`: from memory, else from the browser's store, else computed (then kept in both).
 * Without a `codec`, the piece is kept in memory only.
 */
export function remember<T>(key: string, compute: () => Promise<T>, codec?: Codec<T>): Promise<T> {
  let pending = memory.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = (async () => {
      if (codec) {
        const stored = await read(key).catch(() => undefined);
        if (stored !== undefined) {
          try { return await codec.decode(stored); } catch { /* a broken piece: computed again */ }
        }
      }
      const value = await compute();
      if (codec) void codec.encode(value).then(encoded => write(key, encoded)).catch(() => undefined);
      return value;
    })();
    memory.set(key, pending);
    pending.then(value => settled.set(key, value), () => memory.delete(key));
  }
  return pending;
}

/** The piece `key` if it is already in memory (for the builders that run at once). */
export function recall<T>(key: string): T | undefined {
  return settled.get(key) as T | undefined;
}
/** Keeps a piece computed at once, for the next asks. */
export function keep<T>(key: string, value: T) {
  settled.set(key, value);
  memory.set(key, Promise.resolve(value));
}

// ---- Fingerprints ----

/** Two 32-bit FNV-1a running over the same data: a 64-bit fingerprint, as 16 hex digits. */
export function fingerprint() {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  const api = {
    text(value: string) {
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
      }
      return api;
    },
    words(data: Uint32Array) {
      for (let i = 0; i < data.length; i++) {
        const c = data[i]!;
        a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
      }
      return api;
    },
    canvas(canvas: HTMLCanvasElement) {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      api.text(`${canvas.width}x${canvas.height}`);
      return api.words(new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2));
    },
    get value() { return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); },
  };
  return api;
}

// ---- Codecs ----

/** A canvas, stored as a lossless PNG. */
export async function encodeCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('canvas')), 'image/png'));
}
export async function decodeCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}
export const canvasCodec: Codec<HTMLCanvasElement> = { encode: encodeCanvas, decode: stored => decodeCanvas(stored as Blob) };
