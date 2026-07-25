import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface NafenDB extends DBSchema {
  pdfs: {
    key: string;
    value: {
      $id: string;
      userId: string;
      fileName: string;
      storageFileId: string;
      uploadedAt: string;
      lastModified?: string;
      annotations?: any[]; // Added annotations field
      pageRotations?: Record<number, number>;
    };
    indexes: { 'by-user': string };
  };
  files: {
    key: string;
    value: Blob;
  };
}

let dbPromise: Promise<IDBPDatabase<NafenDB>> | null = null;

export const initDB = () => {
  if (!dbPromise) {
    dbPromise = openDB<NafenDB>('nafen-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pdfs')) {
          const pdfStore = db.createObjectStore('pdfs', { keyPath: '$id' });
          pdfStore.createIndex('by-user', 'userId');
        }
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      },
    });
  }
  return dbPromise;
};

export const savePdfLocal = async (userId: string, file: File) => {
  const db = await initDB();
  const id = crypto.randomUUID();
  const storageFileId = crypto.randomUUID();

  // Save the blob
  await db.put('files', file, storageFileId);

  // Save the metadata
  const metadata = {
    $id: id,
    userId,
    fileName: file.name,
    storageFileId,
    uploadedAt: new Date().toISOString(),
  };
  await db.put('pdfs', metadata);

  return metadata;
};

export const listPdfsLocal = async (userId: string) => {
  const db = await initDB();
  const tx = db.transaction('pdfs', 'readonly');
  const index = tx.store.index('by-user');
  let pdfs = await index.getAll(userId);

  // Most recently opened/edited first, then upload time
  pdfs.sort((a, b) => {
    const aTime = new Date(a.lastModified || a.uploadedAt).getTime();
    const bTime = new Date(b.lastModified || b.uploadedAt).getTime();
    return bTime - aTime;
  });

  return pdfs;
};

/** Bump lastModified so the dashboard “recent” list reflects opens. */
export const touchPdfOpenedLocal = async (id: string) => {
  const db = await initDB();
  const metadata = await db.get('pdfs', id);
  if (!metadata) return;
  metadata.lastModified = new Date().toISOString();
  await db.put('pdfs', metadata);
};

export const getPdfLocal = async (id: string) => {
  const db = await initDB();
  const metadata = await db.get('pdfs', id);
  if (!metadata) throw new Error('PDF metadata not found');
  return metadata;
};

export const savePdfAnnotationsLocal = async (
  id: string,
  annotations: any[],
  pageRotations?: Record<number, number>
) => {
  const db = await initDB();
  const metadata = await db.get('pdfs', id);
  if (metadata) {
    metadata.annotations = annotations;
    if (pageRotations) metadata.pageRotations = pageRotations;
    metadata.lastModified = new Date().toISOString();
    await db.put('pdfs', metadata);
  }
};

export const getPdfFileLocal = async (storageFileId: string) => {
  const db = await initDB();
  const blob = await db.get('files', storageFileId);
  if (!blob) throw new Error('PDF file not found');
  return blob;
};

export const deletePdfLocal = async (id: string, storageFileId: string) => {
  const db = await initDB();
  const tx = db.transaction(['pdfs', 'files'], 'readwrite');
  await tx.objectStore('pdfs').delete(id);
  await tx.objectStore('files').delete(storageFileId);
  await tx.done;
};
