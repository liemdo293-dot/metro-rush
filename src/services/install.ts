import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  available: boolean;
  installed: boolean;
}

export const useInstallStore = create<InstallState>()(() => ({
  available: false,
  installed: typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches,
}));

let deferred: BeforeInstallPromptEvent | null = null;
let listening = false;

export const installPrompt = {
  listen() {
    if (listening) return;
    listening = true;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferred = e as BeforeInstallPromptEvent;
      useInstallStore.setState({ available: true });
    });
    window.addEventListener('appinstalled', () => {
      deferred = null;
      useInstallStore.setState({ available: false, installed: true });
    });
  },
  async prompt(): Promise<boolean> {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    deferred = null;
    useInstallStore.setState({ available: false });
    return choice.outcome === 'accepted';
  },
};

export const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
