/**
 * Pure Free Local Browser / PWA Alert Engine (100% Spark-Free — zero Blaze Cloud Functions needed).
 * Dispatches native browser Notification popups when unread in-app/Firestore notifications arrive
 * while the app is open or minimized.
 */

import type { Language, NotificationItem } from '../types';

export const LOCAL_ALERTS_PREF_KEY = 'psms_local_browser_alerts_enabled_v1';

export type LocalNotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function isLocalNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification === 'function';
}

export function getLocalNotificationPermission(): LocalNotificationPermissionState {
  if (!isLocalNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function loadLocalAlertsEnabled(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(LOCAL_ALERTS_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveLocalAlertsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_ALERTS_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / private mode
  }
}

export async function requestLocalNotificationPermission(): Promise<LocalNotificationPermissionState> {
  if (!isLocalNotificationSupported()) return 'unsupported';
  try {
    const result = await window.Notification.requestPermission();
    if (result === 'granted') saveLocalAlertsEnabled(true);
    return result;
  } catch {
    return getLocalNotificationPermission();
  }
}

export function shouldDispatchLocalAlert(params: {
  notification: Pick<NotificationItem, 'id' | 'read'>;
  seenIds: ReadonlySet<string>;
  permission: LocalNotificationPermissionState;
  enabled: boolean;
}): boolean {
  if (!params.enabled) return false;
  if (params.permission !== 'granted') return false;
  if (params.notification.read) return false;
  if (!params.notification.id || params.seenIds.has(params.notification.id)) return false;
  return true;
}

export function buildLocalAlertPayload(
  notification: Pick<NotificationItem, 'id' | 'titleBn' | 'titleEn' | 'messageBn' | 'messageEn'>,
  lang: Language
): { title: string; body: string; tag: string } {
  const title = (lang === 'bn' ? notification.titleBn : notification.titleEn || notification.titleBn)
    .trim()
    .slice(0, 120);
  const body = (lang === 'bn' ? notification.messageBn : notification.messageEn || notification.messageBn)
    .trim()
    .slice(0, 220);
  return {
    title: title || 'PSMS Bangladesh',
    body,
    tag: `psms-alert-${notification.id}`,
  };
}

export function dispatchLocalBrowserNotification(payload: {
  title: string;
  body: string;
  tag: string;
}): boolean {
  if (!isLocalNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }
  try {
    new window.Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: './pwa-192x192.png',
    });
    return true;
  } catch {
    // Some Android WebViews require ServiceWorkerRegistration.showNotification
    return false;
  }
}
