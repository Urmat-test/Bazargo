import { api } from './api';

export function getSessionId() {
  let value = sessionStorage.getItem('bazargo-analytics-session');
  if (!value) {
    value = globalThis.crypto?.randomUUID?.() || `bg-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem('bazargo-analytics-session', value);
  }
  return value;
}

export function trackEvent(eventType, path = window.location.pathname, productId = null) {
  return api('/analytics/events', {
    method: 'POST',
    body: JSON.stringify({ sessionId: getSessionId(), eventType, path, productId })
  }).catch(() => undefined);
}
