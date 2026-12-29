/**
 * SKYFLAME — Admin session settings.
 * Sign-in is handled by Supabase Auth (email + password). No username,
 * password or hash is stored in this website.
 */
window.SKYFLAME_AUTH = Object.freeze({
  sessionHours: 8,
  idleMinutes: 25
});
