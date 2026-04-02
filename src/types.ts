/** 与客户端对齐的座位状态 */
export type SeatStatus = 'empty' | 'occupied' | 'away';

export interface Seat {
  id: string;
  row: number;
  col: number;
  status: SeatStatus;
  /** 占用者设备 id；NPC 为 npc-* */
  occupiedBy: string | null;
}

export interface StudyRoom {
  id: string;
  name: string;
  capacity: number;
  currentCount: number;
  seats: Seat[];
}

export interface DbShape {
  rooms: StudyRoom[];
  /** 设备 id -> 当日番茄计数 */
  pomodoros: Record<string, { date: string; count: number }>;
}
