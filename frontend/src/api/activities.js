import api from './axios';

// Активності: приєднання, заявки, «запізнююсь», результати, kudos, безпека.
export const getOpenNearby = (lat, lng, radius) =>
  api.get('/activities/open/nearby/', { params: { lat, lng, radius } });
export const joinActivity = (id) => api.post(`/activities/${id}/join/`);
export const joinByCode = (code) => api.post('/activities/join-by-code/', { code });
export const decideRequest = (id, userId, decision) =>
  api.post(`/activities/${id}/requests/${userId}/${decision}/`);
export const reportLate = (id, minutes) => api.post(`/activities/${id}/late/`, { minutes });
export const getResults = (id) => api.get(`/activities/${id}/results/`);
export const giveKudos = (id, toUser) => api.post(`/activities/${id}/kudos/`, { to_user: toUser });
export const createSafetyLink = (id) => api.post(`/activities/${id}/safety-link/`);
export const revokeSafetyLink = (id) => api.delete(`/activities/${id}/safety-link/`);
export const getActivity = (id) => api.get(`/activities/${id}/`);
export const getSuggestions = () => api.get('/users/me/suggestions/');
export const getLeaderboard = () => api.get('/users/me/leaderboard/');
