/**
 * SKYFLAME — Admin session gate.
 * Passwords are NOT checked here. Sign-in is handled entirely by Supabase Auth
 * (email + password) through cloud.js; this file only keeps the short-lived
 * browser session, idle timeout and on-device attempt throttle after sign-in.
 */
(function () {
  'use strict';

  var BASE = window.SKYFLAME_AUTH || {};
  var SESSION_KEY = 'skyflame.admin.session';
  var GUARD_KEY = 'skyflame.admin.guard';
  var MAX_ATTEMPTS = 5;
  var LOCK_MS = 5 * 60 * 1000; // 5 minutes
  var memorySession = null;

  function randomHex(bytes) {
    var out = '';
    try {
      var arr = new Uint8Array(bytes);
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) out += ('0' + arr[i].toString(16)).slice(-2);
      return out;
    } catch (e) {
      for (var j = 0; j < bytes * 2; j++) out += Math.floor(Math.random() * 16).toString(16);
      return out;
    }
  }

  /* ---------- attempt throttle (device only) ---------- */

  function readGuard() {
    try {
      var g = JSON.parse(localStorage.getItem(GUARD_KEY) || 'null');
      if (!g || typeof g !== 'object') return { attempts: 0, lockedUntil: 0 };
      return { attempts: Number(g.attempts) || 0, lockedUntil: Number(g.lockedUntil) || 0 };
    } catch (e) { return { attempts: 0, lockedUntil: 0 }; }
  }

  function writeGuard(g) {
    try { localStorage.setItem(GUARD_KEY, JSON.stringify(g)); } catch (e) { /* ignore */ }
  }

  function lockStatus() {
    var g = readGuard();
    var remaining = g.lockedUntil - Date.now();
    if (remaining > 0) return { locked: true, retryAfter: Math.ceil(remaining / 1000), attemptsLeft: 0 };
    return { locked: false, retryAfter: 0, attemptsLeft: Math.max(0, MAX_ATTEMPTS - g.attempts) };
  }

  function recordFailure() {
    var g = readGuard();
    var attempts = Math.max(0, g.lockedUntil > Date.now() ? g.attempts : 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      writeGuard({ attempts: 0, lockedUntil: Date.now() + LOCK_MS });
      return { locked: true, retryAfter: Math.ceil(LOCK_MS / 1000), attemptsLeft: 0 };
    }
    writeGuard({ attempts: attempts, lockedUntil: 0 });
    return { locked: false, retryAfter: 0, attemptsLeft: MAX_ATTEMPTS - attempts };
  }

  function recordSuccess() {
    writeGuard({ attempts: 0, lockedUntil: 0 });
  }

  /* ---------- session ---------- */

  function saveSession(s) {
    memorySession = s;
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* memory fallback */ }
  }

  function clearSession() {
    memorySession = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  function readSessionRaw() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return memorySession;
  }

  function getSession() {
    var s = readSessionRaw();
    if (!s || typeof s !== 'object' || !s.token || !s.expiresAt) return null;
    var now = Date.now();
    var idleMs = (Number(BASE.idleMinutes) || 25) * 60 * 1000;
    if (now >= Number(s.expiresAt) || now - Number(s.lastSeen || 0) > idleMs) {
      clearSession();
      return null;
    }
    return s;
  }

  function touchSession() {
    var s = getSession();
    if (!s) return false;
    s.lastSeen = Date.now();
    saveSession(s);
    return true;
  }

  function grantSession(email) {
    var now = Date.now();
    var hours = Number(BASE.sessionHours) || 8;
    var session = {
      token: randomHex(24),
      username: String(email || ''),
      issuedAt: now,
      lastSeen: now,
      expiresAt: now + hours * 60 * 60 * 1000
    };
    saveSession(session);
    return session;
  }

  function logout() { clearSession(); }
  function isAuthenticated() { return !!getSession(); }

  window.SF_AUTH = {
    lockStatus: lockStatus,
    recordFailure: recordFailure,
    recordSuccess: recordSuccess,
    grantSession: grantSession,
    logout: logout,
    isAuthenticated: isAuthenticated,
    getSession: getSession,
    touchSession: touchSession
  };
})();
