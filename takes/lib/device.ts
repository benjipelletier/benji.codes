// Recordings kept on this device until they're safely saved on the site. Sound is written
// here every few seconds while recording, so a crash or a closed tab loses almost nothing.

export interface Kept {
  id: string;
  name: string;
  recordedAt: string;
  type: string;
  /** Seconds in, for each bookmark made while recording. */
  bookmarks?: number[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('takes', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('recordings', { keyPath: 'id' });
      r.result.createObjectStore('sound', { autoIncrement: true }).createIndex('id', 'id');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['recordings', 'sound'], mode);
      const r = work(tx);
      tx.oncomplete = () => resolve(r.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const keep = (k: Kept) => run('readwrite', (tx) => tx.objectStore('recordings').put(k));
// Bytes rather than Blobs: Safari has lost Blobs kept in IndexedDB.
export const addSound = async (id: string, sound: Blob) => {
  const bytes = await sound.arrayBuffer();
  await run('readwrite', (tx) => tx.objectStore('sound').add({ id, bytes }));
};
export const kept = () => run<Kept[]>('readonly', (tx) => tx.objectStore('recordings').getAll());
export async function soundOf(k: Kept): Promise<Blob> {
  const rows = await run<{ bytes: ArrayBuffer }[]>('readonly', (tx) => tx.objectStore('sound').index('id').getAll(k.id));
  return new Blob(rows.map((r) => r.bytes), { type: k.type });
}
export const forget = (id: string) =>
  run('readwrite', (tx) => {
    const sound = tx.objectStore('sound').index('id').openCursor(IDBKeyRange.only(id));
    sound.onsuccess = () => {
      sound.result?.delete();
      sound.result?.continue();
    };
    return tx.objectStore('recordings').delete(id);
  });
