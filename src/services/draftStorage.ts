/**
 * DraftStorage: Auto-saves editing state into IndexedDB with a 2-second debounce.
 */

const DB_NAME = 'pdf_editor_drafts';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';

class DraftStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private debounceTimer: any = null;

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return this.dbPromise;
  }

  public scheduleAutoSave(docName: string, buffer: ArrayBuffer) {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(async () => {
      try {
        await this.saveDraft(docName, buffer);
        console.log(`💾 Draft auto-saved for: ${docName}`);
      } catch (err) {
        console.warn('Failed to auto-save draft to IndexedDB:', err);
      }
    }, 2000);
  }

  public async saveDraft(docName: string, buffer: ArrayBuffer): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record = {
        id: docName || 'last_session_draft',
        timestamp: Date.now(),
        buffer: buffer.slice(0),
      };
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async loadDraft(docName: string): Promise<ArrayBuffer | null> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(docName || 'last_session_draft');
        req.onsuccess = () => {
          if (req.result && req.result.buffer) {
            resolve(req.result.buffer);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  public async clearDraft(docName: string): Promise<void> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(docName || 'last_session_draft');
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      // Ignore
    }
  }
}

export const draftStorage = new DraftStorage();
