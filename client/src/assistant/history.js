import { apiRequest } from '../api';

export function chatRequest(user, options = {}, before) {
  const headers = { 'X-Chat-Account': String(user.id) };
  return apiRequest(before ? '/chat?before=' + before : '/chat', { ...options, headers });
}
