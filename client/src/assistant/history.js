import { apiRequest } from '../api';

let guestKey;
function getGuestKey() {
  if (!guestKey) {
    try {
      guestKey = sessionStorage.getItem('astu.chat.session');
    } catch { /* Storage may be blocked. */ }
    if (!guestKey) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      guestKey = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      try {
        sessionStorage.setItem('astu.chat.session', guestKey);
      } catch { /* Keep using this page's session. */ }
    }
  }
  return guestKey;
}

export function chatRequest(user, options = {}, before) {
  const headers = user ? { 'X-Chat-Account': String(user.id) } : { 'X-Chat-Guest': getGuestKey() };
  return apiRequest(before ? '/chat?before=' + before : '/chat', { ...options, headers });
}
