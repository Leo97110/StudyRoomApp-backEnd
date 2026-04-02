import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbShape, StudyRoom } from './types.js';
import { makeRoom } from './roomFactory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const defaultRooms: StudyRoom[] = [
  makeRoom('r1', '静思阁 · A区', 5, 6, 101),
  makeRoom('r2', '晨光自习室', 4, 5, 202),
  makeRoom('r3', '深夜食堂旁', 6, 6, 303),
];

function emptyDb(): DbShape {
  return { rooms: [], pomodoros: {} };
}

function load(): DbShape {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return emptyDb();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DbShape;
    if (!Array.isArray(parsed.rooms)) {
      parsed.rooms = [];
    }
    if (!parsed.pomodoros || typeof parsed.pomodoros !== 'object') {
      parsed.pomodoros = {};
    }
    return parsed;
  } catch {
    return emptyDb();
  }
}

let mem = load();

function persist() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(mem, null, 2), 'utf-8');
  } catch (e) {
    console.error('[db] persist failed', e);
  }
}

/** 首次无数据时写入演示房间 */
export function ensureSeed() {
  if (mem.rooms.length === 0) {
    mem.rooms = structuredClone(defaultRooms);
    persist();
  }
}

export function getDb(): DbShape {
  return mem;
}

export function setRooms(rooms: StudyRoom[]) {
  mem.rooms = rooms;
  persist();
}

export function replaceRoom(room: StudyRoom) {
  const i = mem.rooms.findIndex(r => r.id === room.id);
  if (i >= 0) {
    mem.rooms[i] = room;
  } else {
    mem.rooms.push(room);
  }
  persist();
}

export function deleteRoom(id: string) {
  mem.rooms = mem.rooms.filter(r => r.id !== id);
  persist();
}

export function bumpPomodoro(deviceId: string): number {
  const key = new Date().toISOString().slice(0, 10);
  const cur = mem.pomodoros[deviceId];
  if (!cur || cur.date !== key) {
    mem.pomodoros[deviceId] = { date: key, count: 1 };
  } else {
    cur.count += 1;
  }
  persist();
  return mem.pomodoros[deviceId].count;
}

export function getPomodoroToday(deviceId: string): number {
  const key = new Date().toISOString().slice(0, 10);
  const cur = mem.pomodoros[deviceId];
  if (!cur || cur.date !== key) {
    return 0;
  }
  return cur.count;
}

export function recomputeRoomCount(room: StudyRoom) {
  room.currentCount = room.seats.filter(
    s => s.status === 'occupied' || s.status === 'away',
  ).length;
}
