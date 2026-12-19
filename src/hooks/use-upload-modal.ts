'use client';

import { atom, useAtom } from 'jotai';

export type UploadType = 'document' | 'video' | null;

export interface BackgroundUploadState {
  active: boolean;
  minimized: boolean;
  title: string;
  fileName: string;
  progress: number;
  status: 'idle' | 'uploading' | 'success' | 'error';
  message: string;
  errorReason?: string;
}

const INITIAL_BG_UPLOAD: BackgroundUploadState = {
  active: false,
  minimized: false,
  title: '',
  fileName: '',
  progress: 0,
  status: 'idle',
  message: '',
};

const uploadModalAtom = atom(false);
const uploadTypeAtom = atom<UploadType>(null);
const backgroundUploadAtom = atom<BackgroundUploadState>(INITIAL_BG_UPLOAD);

export function notifyNotificationsRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('hup-notifications-refresh'));
  }
}

export function useUploadModal() {
  const [isOpen, setIsOpen] = useAtom(uploadModalAtom);
  const [uploadType, setUploadType] = useAtom(uploadTypeAtom);
  const [bgUpload, setBgUpload] = useAtom(backgroundUploadAtom);

  const openModal = (type?: UploadType) => {
    if (bgUpload.active && bgUpload.status === 'uploading') {
      // Restore the active document upload dialog without resetting it
      setUploadType('document');
      setBgUpload((prev) => ({ ...prev, minimized: false }));
      setIsOpen(true);
      return;
    }
    setUploadType(type ?? null);
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
    if (bgUpload.active && bgUpload.status === 'uploading') {
      setBgUpload((prev) => ({ ...prev, minimized: true }));
    } else {
      setUploadType(null);
    }
  };

  return { isOpen, openModal, closeModal, uploadType, setUploadType };
}

export function useBackgroundUpload() {
  const [bgUpload, setBgUpload] = useAtom(backgroundUploadAtom);

  const updateBackgroundUpload = (patch: Partial<BackgroundUploadState>) => {
    setBgUpload((prev) => ({ ...prev, ...patch }));
  };

  const resetBackgroundUpload = () => {
    setBgUpload(INITIAL_BG_UPLOAD);
  };

  return { bgUpload, setBgUpload, updateBackgroundUpload, resetBackgroundUpload };
}
