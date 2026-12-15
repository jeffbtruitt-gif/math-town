// Cloud save through Supabase RPC functions, with a localStorage cache
// so the game keeps working if the network drops.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const LS_FAMILY = 'mathtown.family';
const LS_PROFILE = (id) => `mathtown.profile.${id}`;
const LS_LOCAL_PROFILES = 'mathtown.localProfiles';

export function getFamilyCode() {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get('family');
  if (fromUrl) {
    localStorage.setItem(LS_FAMILY, fromUrl.trim().toUpperCase());
    url.searchParams.delete('family');
    history.replaceState(null, '', url.toString());
  }
  return localStorage.getItem(LS_FAMILY);
}
export function setFamilyCode(code) {
  if (code) localStorage.setItem(LS_FAMILY, code.trim().toUpperCase());
  else localStorage.removeItem(LS_FAMILY);
}

async function rpc(fn, args) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error((body && body.message) || `HTTP ${res.status}`);
  return body;
}

export async function createFamilyCode() { return rpc('mt_create_family', {}); }
// Grown-up-only buttons: the database checks the parent password (nothing about it is in this code).
export async function checkParentPassword(pw) { try { return (await rpc('mt_parent_check', { p_pw: pw })) === true; } catch { return false; } }

export function newSave() {
  return {
    version: 1,
    coins: 0,
    totalEarned: 0,
    activeCar: 'compact',
    cars: { compact: { engine: 0, tires: 0, nitro: 0, paint: null } },
    house: { tier: 0, color: '#f4e1c1', addons: { stall: 0, treehouse: 0, pool: 0 } },
    math: { eqLevel: 1, streak: 0, bestStreak: 0, skills: {}, misses: { answer: 0, check: 0, hint: 0 }, log: [] },
    stats: { questions: 0, correct: 0, checks: 0, pickups: 0, playSeconds: 0 },
    garages: [],
  };
}

// Fill in anything missing from an older save.
export function migrate(data) {
  const base = newSave();
  const d = Object.assign({}, base, data || {});
  d.cars = Object.assign({}, base.cars, d.cars);
  d.house = Object.assign({}, base.house, d.house);
  d.house.addons = Object.assign({}, base.house.addons, d.house.addons);
  d.math = Object.assign({}, base.math, d.math);
  d.math.misses = Object.assign({}, base.math.misses, d.math.misses);
  d.stats = Object.assign({}, base.stats, d.stats);
  d.garages = Array.isArray(d.garages) ? d.garages : [];
  return d;
}

// Old-copy check (the database does the same check on every save): a copy is ahead only if none of
// these ever-growing numbers is behind and at least one is ahead.
const progress = (d) => [d?.adminRev || 0, d?.stats?.playSeconds || 0, d?.totalEarned || 0];
export function isAhead(mine, theirs) {
  const a = progress(mine), b = progress(theirs);
  return a.every((v, i) => v >= b[i]) && a.some((v, i) => v > b[i]);
}

export const store = {
  online: true,
  async listProfiles(code) {
    if (!this.online || code === 'OFFLINE') { this.online = false; return JSON.parse(localStorage.getItem(LS_LOCAL_PROFILES) || '[]'); }
    try {
      const rows = await rpc('mt_list_profiles', { p_code: code });
      this.online = true;
      return rows;
    } catch (e) {
      if (/bad family code/.test(e.message)) throw e;
      this.online = false;
      return JSON.parse(localStorage.getItem(LS_LOCAL_PROFILES) || '[]');
    }
  },
  async createProfile(code, name, avatar, color) {
    if (this.online) {
      try { return await rpc('mt_create_profile', { p_code: code, p_name: name, p_avatar: avatar, p_color: color }); }
      catch (e) { if (/bad family code|too many/.test(e.message)) throw e; this.online = false; }
    }
    const list = JSON.parse(localStorage.getItem(LS_LOCAL_PROFILES) || '[]');
    const id = 'local-' + Math.random().toString(36).slice(2, 10);
    list.push({ id, name, avatar, color, coins: 0 });
    localStorage.setItem(LS_LOCAL_PROFILES, JSON.stringify(list));
    return id;
  },
  async load(code, id) {
    const cached = JSON.parse(localStorage.getItem(LS_PROFILE(id)) || 'null');
    if (this.online && !String(id).startsWith('local-')) {
      try {
        const row = await rpc('mt_load_profile', { p_code: code, p_id: id });
        if (row) {
          // Use this computer's copy only if it is truly further along (a save that never reached
          // the cloud). Judged by numbers that only go up, never by clock time: a forgotten tab can
          // write an old copy here with a fresh time stamp. A parent fix (adminRev) always wins.
          if (cached && isAhead(cached.data, row.data)) {
            return { ...row, data: migrate(cached.data) };
          }
          return { ...row, data: migrate(row.data) };
        }
      } catch (e) { this.online = false; }
    }
    if (cached) return { id, name: cached.name, avatar: cached.avatar, color: cached.color, data: migrate(cached.data) };
    return null;
  },
  async save(code, profile) {
    const savedAt = Date.now();
    localStorage.setItem(LS_PROFILE(profile.id), JSON.stringify({
      name: profile.name, avatar: profile.avatar, color: profile.color, data: profile.data, savedAt,
    }));
    if (String(profile.id).startsWith('local-')) {
      const list = JSON.parse(localStorage.getItem(LS_LOCAL_PROFILES) || '[]');
      const row = list.find((r) => r.id === profile.id);
      if (row) { row.coins = profile.data.coins; localStorage.setItem(LS_LOCAL_PROFILES, JSON.stringify(list)); }
      return 'local';
    }
    try {
      await rpc('mt_save_profile', { p_code: code, p_id: profile.id, p_data: profile.data });
      this.online = true;
      return 'cloud';
    } catch (e) {
      // The cloud has a newer copy (played on another computer or tab, or a parent fix): this copy is old.
      if (/stale save/.test(e.message)) { localStorage.removeItem(LS_PROFILE(profile.id)); return 'stale'; }
      this.online = false;
      return 'local';
    }
  },
};
