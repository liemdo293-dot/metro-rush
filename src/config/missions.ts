export type StatKey =
  | 'coins'
  | 'distance'
  | 'jumps'
  | 'rolls'
  | 'dodges'
  | 'powerups'
  | 'score'
  | 'hoverboards'
  | 'roofs'
  | 'runs';

export type MissionScope = 'run' | 'total';

export interface MissionTemplate {
  id: string;
  stat: StatKey;
  scope: MissionScope;
  /** Zielwert in Missionsset 1; wächst pro Set */
  base: number;
  growth: number;
  round: number;
  text: (target: number) => string;
}

const fmt = (n: number) => n.toLocaleString('de-DE');

export const MISSION_TEMPLATES: MissionTemplate[] = [
  { id: 'coins_total', stat: 'coins', scope: 'total', base: 500, growth: 1.35, round: 50, text: (n) => `Sammle ${fmt(n)} Münzen` },
  { id: 'coins_run', stat: 'coins', scope: 'run', base: 150, growth: 1.25, round: 10, text: (n) => `Sammle ${fmt(n)} Münzen in einem Lauf` },
  { id: 'distance_run', stat: 'distance', scope: 'run', base: 2000, growth: 1.2, round: 100, text: (n) => `Laufe ${fmt(n)} m in einem Lauf` },
  { id: 'distance_total', stat: 'distance', scope: 'total', base: 5000, growth: 1.3, round: 500, text: (n) => `Laufe insgesamt ${fmt(n)} m` },
  { id: 'jumps_total', stat: 'jumps', scope: 'total', base: 20, growth: 1.3, round: 5, text: (n) => `Springe ${fmt(n)}-mal` },
  { id: 'rolls_total', stat: 'rolls', scope: 'total', base: 15, growth: 1.3, round: 5, text: (n) => `Rolle ${fmt(n)}-mal` },
  { id: 'dodges_total', stat: 'dodges', scope: 'total', base: 30, growth: 1.3, round: 5, text: (n) => `Weiche ${fmt(n)} Hindernissen aus` },
  { id: 'powerups_run', stat: 'powerups', scope: 'run', base: 3, growth: 1.15, round: 1, text: (n) => `Sammle ${fmt(n)} Power-ups in einem Lauf` },
  { id: 'powerups_total', stat: 'powerups', scope: 'total', base: 8, growth: 1.3, round: 1, text: (n) => `Sammle insgesamt ${fmt(n)} Power-ups` },
  { id: 'score_run', stat: 'score', scope: 'run', base: 5000, growth: 1.35, round: 500, text: (n) => `Erreiche ${fmt(n)} Punkte in einem Lauf` },
  { id: 'roofs_total', stat: 'roofs', scope: 'total', base: 5, growth: 1.3, round: 1, text: (n) => `Erklimme ${fmt(n)}-mal einen Zug` },
  { id: 'hoverboard_total', stat: 'hoverboards', scope: 'total', base: 1, growth: 1.2, round: 1, text: (n) => `Benutze ${fmt(n)} Hoverboard${n === 1 ? '' : 's'}` },
];

export function missionTarget(t: MissionTemplate, set: number): number {
  const raw = t.base * Math.pow(t.growth, Math.max(0, set - 1));
  return Math.max(t.round, Math.round(raw / t.round) * t.round);
}

export function missionReward(set: number, index: number): number {
  return 150 + set * 50 + index * 50;
}

/** Tägliche Herausforderungen – deterministisch aus dem Datum gewählt */
export interface DailyChallengeTemplate {
  id: string;
  stat: StatKey;
  target: number;
  reward: number;
  text: string;
}

export const DAILY_CHALLENGES: DailyChallengeTemplate[] = [
  { id: 'dc_coins', stat: 'coins', target: 300, reward: 750, text: 'Sammle 300 Münzen in einem Lauf' },
  { id: 'dc_distance', stat: 'distance', target: 3000, reward: 800, text: 'Laufe 3.000 m in einem Lauf' },
  { id: 'dc_jumps', stat: 'jumps', target: 35, reward: 600, text: 'Springe 35-mal in einem Lauf' },
  { id: 'dc_rolls', stat: 'rolls', target: 25, reward: 600, text: 'Rolle 25-mal in einem Lauf' },
  { id: 'dc_dodges', stat: 'dodges', target: 50, reward: 800, text: 'Weiche 50 Hindernissen in einem Lauf aus' },
  { id: 'dc_score', stat: 'score', target: 12000, reward: 900, text: 'Erreiche 12.000 Punkte in einem Lauf' },
  { id: 'dc_powerups', stat: 'powerups', target: 4, reward: 700, text: 'Sammle 4 Power-ups in einem Lauf' },
  { id: 'dc_roofs', stat: 'roofs', target: 6, reward: 700, text: 'Erklimme 6-mal einen Zug in einem Lauf' },
];
