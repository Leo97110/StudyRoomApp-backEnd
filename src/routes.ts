import type { Express, Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import {
  deleteRoom,
  ensureSeed,
  getDb,
  getPomodoroToday,
  bumpPomodoro,
  replaceRoom,
  recomputeRoomCount,
} from './db.js';
import { makeRoom } from './roomFactory.js';
import type { StudyRoom } from './types.js';

function roomById(id: string) {
  return getDb().rooms.find(r => r.id === id);
}

function getSeatForOwner(
  roomId: string,
  seatId: string,
  deviceId: string,
): { room: StudyRoom; seat: StudyRoom['seats'][number] } | null {
  const room = roomById(roomId);
  if (!room) {
    return null;
  }
  const seat = room.seats.find(s => s.id === seatId);
  if (!seat || seat.occupiedBy !== deviceId) {
    return null;
  }
  return { room, seat };
}

/** 注册 REST 路由 */
export function registerRoutes(app: Express) {
  ensureSeed();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, ts: Date.now() });
  });

  app.get('/api/rooms', (_req: Request, res: Response) => {
    res.json(getDb().rooms);
  });

  app.get('/api/rooms/:id', (req: Request, res: Response) => {
    const room = roomById(req.params.id);
    if (!room) {
      res.status(404).json({ error: 'room_not_found' });
      return;
    }
    res.json(room);
  });

  app.post('/api/rooms', (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim() || '未命名自习室';
    const rows = Math.min(12, Math.max(3, Number(req.body?.rows) || 5));
    const cols = Math.min(12, Math.max(3, Number(req.body?.cols) || 6));
    const id = `r-${Date.now()}-${randomBytes(3).toString('hex')}`;
    const room = makeRoom(id, name, rows, cols, Date.now() % 100000);
    replaceRoom(room);
    res.status(201).json(room);
  });

  app.patch('/api/rooms/:id', (req: Request, res: Response) => {
    const room = roomById(req.params.id);
    if (!room) {
      res.status(404).json({ error: 'room_not_found' });
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'invalid_name' });
      return;
    }
    const next: StudyRoom = { ...room, name };
    replaceRoom(next);
    res.json(next);
  });

  app.delete('/api/rooms/:id', (req: Request, res: Response) => {
    if (!roomById(req.params.id)) {
      res.status(404).json({ error: 'room_not_found' });
      return;
    }
    deleteRoom(req.params.id);
    res.status(204).send();
  });

  /** 认领空座 */
  app.post('/api/rooms/:id/claim', (req: Request, res: Response) => {
    const deviceId = String(req.body?.deviceId ?? '');
    const seatId = String(req.body?.seatId ?? '');
    if (!deviceId || !seatId) {
      res.status(400).json({ error: 'deviceId_and_seatId_required' });
      return;
    }
    const room = roomById(req.params.id);
    if (!room) {
      res.status(404).json({ error: 'room_not_found' });
      return;
    }
    const already = room.seats.some(
      s => s.occupiedBy === deviceId && (s.status === 'occupied' || s.status === 'away'),
    );
    if (already) {
      res.status(409).json({ error: 'already_seated', room });
      return;
    }
    const seat = room.seats.find(s => s.id === seatId);
    if (!seat || seat.status !== 'empty') {
      res.status(409).json({ error: 'seat_not_available', room });
      return;
    }
    seat.status = 'occupied';
    seat.occupiedBy = deviceId;
    recomputeRoomCount(room);
    replaceRoom(room);
    res.json({ room });
  });

  /** 离座（仅本人） */
  app.post('/api/rooms/:id/release', (req: Request, res: Response) => {
    const deviceId = String(req.body?.deviceId ?? '');
    const seatId = String(req.body?.seatId ?? '');
    if (!deviceId || !seatId) {
      res.status(400).json({ error: 'deviceId_and_seatId_required' });
      return;
    }
    const room = roomById(req.params.id);
    if (!room) {
      res.status(404).json({ error: 'room_not_found' });
      return;
    }
    const seat = room.seats.find(s => s.id === seatId);
    if (!seat) {
      res.status(404).json({ error: 'seat_not_found' });
      return;
    }
    if (seat.occupiedBy !== deviceId) {
      res.status(403).json({ error: 'not_your_seat', room });
      return;
    }
    seat.status = 'empty';
    seat.occupiedBy = null;
    recomputeRoomCount(room);
    replaceRoom(room);
    res.json({ room });
  });

  /** 暂离（仅本人已占座位） */
  app.post('/api/rooms/:id/away', (req: Request, res: Response) => {
    const deviceId = String(req.body?.deviceId ?? '');
    const seatId = String(req.body?.seatId ?? '');
    if (!deviceId || !seatId) {
      res.status(400).json({ error: 'deviceId_and_seatId_required' });
      return;
    }
    const hit = getSeatForOwner(req.params.id, seatId, deviceId);
    if (!hit) {
      res.status(403).json({ error: 'not_your_seat' });
      return;
    }
    if (hit.seat.status !== 'occupied') {
      res.status(409).json({ error: 'seat_not_occupied', room: hit.room });
      return;
    }
    hit.seat.status = 'away';
    recomputeRoomCount(hit.room);
    replaceRoom(hit.room);
    res.json({ room: hit.room });
  });

  /** 回座（仅本人暂离座位） */
  app.post('/api/rooms/:id/back', (req: Request, res: Response) => {
    const deviceId = String(req.body?.deviceId ?? '');
    const seatId = String(req.body?.seatId ?? '');
    if (!deviceId || !seatId) {
      res.status(400).json({ error: 'deviceId_and_seatId_required' });
      return;
    }
    const hit = getSeatForOwner(req.params.id, seatId, deviceId);
    if (!hit) {
      res.status(403).json({ error: 'not_your_seat' });
      return;
    }
    if (hit.seat.status !== 'away') {
      res.status(409).json({ error: 'seat_not_away', room: hit.room });
      return;
    }
    hit.seat.status = 'occupied';
    recomputeRoomCount(hit.room);
    replaceRoom(hit.room);
    res.json({ room: hit.room });
  });

  /** 同步番茄完成（服务端累计） */
  app.post('/api/stats/pomodoro', (req: Request, res: Response) => {
    const deviceId = String(req.body?.deviceId ?? '');
    if (!deviceId) {
      res.status(400).json({ error: 'deviceId_required' });
      return;
    }
    const count = bumpPomodoro(deviceId);
    res.json({ count });
  });

  app.get('/api/stats/pomodoro', (req: Request, res: Response) => {
    const deviceId = String(req.query.deviceId ?? '');
    if (!deviceId) {
      res.status(400).json({ error: 'deviceId_required' });
      return;
    }
    res.json({ count: getPomodoroToday(deviceId) });
  });
}
