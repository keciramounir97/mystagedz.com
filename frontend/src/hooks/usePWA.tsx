import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface PWAInstallResult {
  isInstallable: boolean;
  isInstalled: boolean;
  isOffline: boolean;
  install: () => Promise<void>;
  showInstallPrompt: () => Promise<boolean>;
}

type NavigatorWithStandalone = Navigator & {
  standalone?: boolean;
};

export const usePWA = (): PWAInstallResult => {
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // Check if app is already installed
    const checkInstalled = () => {
      const isInStandaloneMode = window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as NavigatorWithStandalone).standalone === true ||
        document.referrer.includes('android-app://');
      setIsInstalled(isInStandaloneMode);
    };

    // Listen for beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };

    // Listen for appinstalled event
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setDeferredPrompt(null);
      console.log('PWA installed successfully');
    };

    // Listen for online/offline events
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    // Initial checks
    checkInstalled();

    // Add event listeners
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Cleanup
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const install = async (): Promise<void> => {
    if (!deferredPrompt) {
      throw new Error('PWA installation prompt not available');
    }

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setIsInstallable(false);
        setDeferredPrompt(null);
        console.log('PWA installation accepted');
      } else {
        console.log('PWA installation dismissed');
      }
    } catch (error) {
      console.error('Error during PWA installation:', error);
      throw error;
    }
  };

  const showInstallPrompt = async (): Promise<boolean> => {
    if (!isInstallable) {
      return false;
    }

    try {
      await install();
      return true;
    } catch (error) {
      console.error('Failed to show install prompt:', error);
      return false;
    }
  };

  return {
    isInstallable,
    isInstalled,
    isOffline,
    install,
    showInstallPrompt
  };
};

// Service Worker registration hook
export const useServiceWorker = () => {
  const [swSupported, setSwSupported] = useState(false);
  const [swRegistered, setSwRegistered] = useState(false);
  const [swUpdated, setSwUpdated] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      setSwSupported(true);

      navigator.serviceWorker.getRegistrations()
        .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
        .then(() => {
          setRegistration(null);
          setSwRegistered(false);
          setSwUpdated(false);
        })
        .catch((error) => {
          console.error('Service Worker cleanup failed:', error);
        });
    }
  }, []);

  const updateSW = async (): Promise<void> => {
    if (registration && registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      setSwUpdated(false);
    }
  };

  const unregisterSW = async (): Promise<boolean> => {
    if (registration) {
      const result = await registration.unregister();
      setSwRegistered(false);
      setRegistration(null);
      return result;
    }
    return false;
  };

  return {
    swSupported,
    swRegistered,
    swUpdated,
    updateSW,
    unregisterSW
  };
};

// Push notifications hook
export const usePushNotifications = () => {
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [supported, setSupported] = useState(false);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);

  useEffect(() => {
    // Check if push notifications are supported
    const isSupported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    setSupported(isSupported);

    if (isSupported) {
      // Get current permission
      setPermission(Notification.permission);

      // Get existing subscription
      navigator.serviceWorker.ready.then((reg) => {
        return reg.pushManager.getSubscription();
      }).then((sub) => {
        setSubscription(sub);
      }).catch((error) => {
        console.error('Error getting push subscription:', error);
      });
    }
  }, []);

  const requestPermission = async (): Promise<NotificationPermission> => {
    if (!supported) {
      throw new Error('Push notifications not supported');
    }

    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  };

  const subscribe = async (serverPublicKey: string): Promise<PushSubscription | null> => {
    if (!supported) {
      throw new Error('Push notifications not supported');
    }

    if (permission !== 'granted') {
      const result = await requestPermission();
      if (result !== 'granted') {
        throw new Error('Push notification permission denied');
      }
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(serverPublicKey)
      });

      setSubscription(sub);
      console.log('Push subscription created:', sub);
      return sub;
    } catch (error) {
      console.error('Error creating push subscription:', error);
      throw error;
    }
  };

  const unsubscribe = async (): Promise<boolean> => {
    if (subscription) {
      try {
        const result = await subscription.unsubscribe();
        setSubscription(null);
        console.log('Push unsubscribed:', result);
        return result;
      } catch (error) {
        console.error('Error unsubscribing from push:', error);
        return false;
      }
    }
    return true;
  };

  return {
    supported,
    permission,
    subscription,
    requestPermission,
    subscribe,
    unsubscribe
  };
};

// Helper function to convert base64 to Uint8Array
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  
  return outputArray;
}

export default usePWA;
