'use client';

import { atom, useAtom } from 'jotai';

export interface FileUploadResult {
  file_id: string;
  file_unique_id: string;
  file_name: string;
  file_size: number;
  message_id: number;
  telegram_bot_index?: number;
}

export interface FileUploadState {
  id?: string;
  fileName: string;
  progress: number;
  status: 'idle' | 'uploading' | 'success' | 'error';
  message?: string;
  result?: FileUploadResult;
}

const uploadsAtom = atom<FileUploadState[]>([]);

export function useGlobalUploads() {
  const [uploads, setUploads] = useAtom(uploadsAtom);

  const addUpload = (upload: FileUploadState) => {
    setUploads((prev) => [...prev, upload]);
  };

  const updateUpload = (index: number, patch: Partial<FileUploadState>) => {
    setUploads((prev) => {
      const updated = [...prev];
      if (updated[index]) {
        updated[index] = { ...updated[index], ...patch };
      }
      return updated;
    });
  };

  const clearUploads = () => setUploads([]);
  const removeUpload = (index: number) => setUploads((prev) => prev.filter((_, i) => i !== index));

  return { uploads, setUploads, addUpload, updateUpload, clearUploads, removeUpload };
}
