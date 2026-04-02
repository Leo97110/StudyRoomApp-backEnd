import type { Seat, SeatStatus, StudyRoom } from './types.js';

/** 生成网格座位（含 NPC 占用，模拟真实自习室） */
export function buildSeats(rows: number, cols: number, seed: number): Seat[] {
  const seats: Seat[] = [];
  let n = seed;
  const nextRand = () => {
    n = (n * 9301 + 49297) % 233280;
    return n / 233280;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const roll = nextRand();
      let status: SeatStatus = 'empty';
      let occupiedBy: string | null = null;
      if (roll < 0.45) {
        status = 'occupied';
        occupiedBy = `npc-${r}-${c}`;
      } else if (roll < 0.55) {
        status = 'away';
        occupiedBy = `npc-away-${r}-${c}`;
      }
      seats.push({
        id: `s-${r}-${c}`,
        row: r,
        col: c,
        status,
        occupiedBy,
      });
    }
  }
  return seats;
}

function recomputeCount(seats: Seat[]): number {
  return seats.filter(s => s.status === 'occupied' || s.status === 'away').length;
}

export function makeRoom(
  id: string,
  name: string,
  rows: number,
  cols: number,
  seed: number,
): StudyRoom {
  const seats = buildSeats(rows, cols, seed);
  const capacity = rows * cols;
  return {
    id,
    name,
    capacity,
    currentCount: recomputeCount(seats),
    seats,
  };
}
