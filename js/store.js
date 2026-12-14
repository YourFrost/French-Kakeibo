// Stockage local — toutes les données restent sur l'appareil.
// Double écriture : localStorage (lecture synchrone rapide) + IndexedDB (copie de secours).
import { migrate } from './calc.js';

const KEY = 'kakeibo.v1';
const blank = () => ({
  v: 3, onboarded: false, name: '',
  salary: { label: 'Salaire', amount: 0 },        // salaire habituel : pré-rempli à chaque nouveau mois
  fixed: [], budgets: [], goals: [],               // « modèles » : servent de point de départ aux mois à venir
  months: [],                                      // un enregistrement par mois (commence à chaque salaire saisi)
  expenses: [],
  reminder: { on: false, time: '20:00', skip: '' },
  lastBackup: '', backupSnooze: '',
});

let migrated = false;   // vrai quand des données de l'ancien format viennent d'être converties (à enregistrer)

/** Remet des données (récentes ou anciennes) au format courant ; migre les anciennes sauvegardes. */
function normalize(raw) {
  if (!raw || typeof raw !== 'object') return blank();
  const base = { ...blank(), ...raw, v: raw.v || 0 };
  let st = base;
  if (base.v < 3) {
    // Filet de sécurité : on garde une copie de l'ancien format avant la conversion.
    try { if (!localStorage.getItem(KEY + '.pre-v3')) localStorage.setItem(KEY + '.pre-v3', JSON.stringify(raw)); } catch { /* stockage indisponible */ }
    st = migrate(base);
    migrated = true;
  }
  st.months = st.months || [];
  return st;
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return raw ? normalize(raw) : blank();
  } catch { return blank(); }
}

let state = load();

/* --- IndexedDB (copie de secours) --- */
const openDB = () => new Promise((res, rej) => {
  const r = indexedDB.open('kakeibo', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function idbSet(v) {
  try { const db = await openDB(); db.transaction('kv', 'readwrite').objectStore('kv').put(JSON.parse(JSON.stringify(v)), 'state'); } catch { /* indisponible */ }
}
async function idbGet() {
  try {
    const db = await openDB();
    return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
  } catch { return null; }
}

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
  idbSet(state);
};

/** À appeler au démarrage : demande un stockage persistant et restaure la copie de secours si besoin. */
export async function init() {
  try { await navigator.storage?.persist?.(); } catch { /* non supporté */ }
  if (migrated) { save(); migrated = false; }   // enregistre tout de suite le nouveau format
  if (!localStorage.getItem(KEY)) {
    const backup = await idbGet();
    if (backup && backup.onboarded) { state = normalize(backup); save(); return 'restored'; }
  }
  idbSet(state);
  return null;
}
export const isPersisted = async () => { try { return (await navigator.storage?.persisted?.()) ?? false; } catch { return false; } };

export const get = () => state;
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function update(fn) { fn(state); save(); }
export function replace(next) { state = normalize(next); save(); migrated = false; }
export const reset = () => replace(blank());
export const exportJSON = () => JSON.stringify(state, null, 2);
