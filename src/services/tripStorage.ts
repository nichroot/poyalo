import Dexie, { Table } from 'dexie';
import { SavedTrip } from '../types/itinerary';

interface AppStateEntry {
  key: string;
  value: string;
}

class PoyaloTripsDatabase extends Dexie {
  trips!: Table<SavedTrip, string>;
  appState!: Table<AppStateEntry, string>;

  constructor() {
    super('PoyaloTripsDB');
    this.version(1).stores({
      trips: 'id, city, updatedAt',
      appState: 'key'
    });
  }
}

const LS_TRIPS_KEY = 'poyalo_saved_trips_v1';
const LS_ACTIVE_KEY = 'poyalo_active_trip_id';

let dbInstance: PoyaloTripsDatabase | null = null;

function getDb(): PoyaloTripsDatabase | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbInstance) {
    try {
      dbInstance = new PoyaloTripsDatabase();
    } catch {
      return null;
    }
  }
  return dbInstance;
}

function readLocalTrips(): SavedTrip[] {
  try {
    const raw = localStorage.getItem(LS_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalTrips(trips: SavedTrip[]): void {
  try {
    localStorage.setItem(LS_TRIPS_KEY, JSON.stringify(trips.slice(0, 25)));
  } catch {}
}

export async function saveTrip(trip: SavedTrip): Promise<void> {
  const updated: SavedTrip = { ...trip, updatedAt: Date.now() };

  // Always mirror to localStorage as synchronous safety backup
  const local = readLocalTrips().filter((t) => t.id !== updated.id);
  writeLocalTrips([updated, ...local]);
  try {
    localStorage.setItem(LS_ACTIVE_KEY, updated.id);
  } catch {}

  const db = getDb();
  if (!db) return;
  try {
    await db.trips.put(updated);
    await db.appState.put({ key: 'activeTripId', value: updated.id });
  } catch {
    // localStorage mirror already succeeded
  }
}

export async function setActiveTripId(id: string | null): Promise<void> {
  try {
    if (id) localStorage.setItem(LS_ACTIVE_KEY, id);
    else localStorage.removeItem(LS_ACTIVE_KEY);
  } catch {}

  const db = getDb();
  if (!db) return;
  try {
    if (id) {
      await db.appState.put({ key: 'activeTripId', value: id });
    } else {
      await db.appState.delete('activeTripId');
    }
  } catch {}
}

export async function listSavedTrips(): Promise<SavedTrip[]> {
  const db = getDb();
  if (db) {
    try {
      const items = await db.trips.orderBy('updatedAt').reverse().toArray();
      if (items.length > 0) return items;
    } catch {}
  }
  return readLocalTrips().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function loadActiveTrip(): Promise<SavedTrip | null> {
  const db = getDb();
  if (db) {
    try {
      const activeEntry = await db.appState.get('activeTripId');
      if (activeEntry?.value) {
        const found = await db.trips.get(activeEntry.value);
        if (found) return found;
      }
      const latest = await db.trips.orderBy('updatedAt').reverse().first();
      if (latest) return latest;
    } catch {}
  }

  const local = readLocalTrips();
  if (local.length === 0) return null;
  try {
    const activeId = localStorage.getItem(LS_ACTIVE_KEY);
    if (activeId) {
      const match = local.find((t) => t.id === activeId);
      if (match) return match;
    }
  } catch {}
  return local[0] || null;
}

export async function deleteTrip(id: string): Promise<void> {
  const local = readLocalTrips().filter((t) => t.id !== id);
  writeLocalTrips(local);
  try {
    if (localStorage.getItem(LS_ACTIVE_KEY) === id) {
      localStorage.removeItem(LS_ACTIVE_KEY);
    }
  } catch {}

  const db = getDb();
  if (!db) return;
  try {
    await db.trips.delete(id);
    const activeEntry = await db.appState.get('activeTripId');
    if (activeEntry?.value === id) {
      await db.appState.delete('activeTripId');
    }
  } catch {}
}
