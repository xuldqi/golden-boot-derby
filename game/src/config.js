// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The scoreboard bar across the top of the screen. */
export const HUD = { height: 56 };

/** The pitch: x 48-1232, y 84-696, centre (640, 390). */
export const PITCH = { x: 48, y: 84, width: 1184, height: 612 };
export const PITCH_RIGHT = PITCH.x + PITCH.width;
export const PITCH_BOTTOM = PITCH.y + PITCH.height;
export const PITCH_CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

/** A goal mouth spans y 305-475 on either goal line; the net is 26 deep past the line. */
export const GOAL = { top: 305, bottom: 475, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 2:00 on the clock; a goal pauses it for a 3-second celebration. */
export const MATCH_SECONDS = 120;
export const CELEBRATION_SECONDS = 3;

/** Azure (you) attack the right-hand goal; Crimson attack the left-hand goal. */
export const TEAMS = [
  { name: 'Azure', short: 'AZU', color: '#2f7fe0', dark: '#1d5cb0', light: '#8ec2f7', text: '#bcd9fb' },
  { name: 'Crimson', short: 'CRI', color: '#e04040', dark: '#a82a2a', light: '#f28b8b', text: '#f6c1c1' },
];

/** One goalkeeper, two defenders, one midfielder, one forward — five a side. */
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
export const NUMBERS = [
  [1, 2, 3, 7, 9],
  [1, 4, 5, 8, 10],
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 240,
  sprintSpeed: 340,
  /** A ball carrier runs a little slower than a free player. */
  carrierFactor: 0.85,
  /** An opponent this close to a carrier tackles the ball loose. */
  tackleRange: 24,
  /** A loose ball this close and slower than trapMaxSpeed is trapped. */
  trapRange: 21,
  trapMaxSpeed: 150,
  /** Seconds after receiving during which a carrier cannot be tackled. */
  shieldSeconds: 0.4,
  staminaMax: 100,
  staminaDrain: 30,
  staminaRegen: 18,
  /** Under this much stamina a player cannot sprint. */
  staminaMinSprint: 15,
};

export const BALL = {
  radius: 7,
  /** Exponential friction on a loose ball, per second. */
  friction: 1.6,
  shotSpeed: 640,
  passSpeed: 430,
  /** A shot's aim wanders by up to this many radians each way. */
  aimSpread: 0.06,
  /** How much speed a fast ball keeps when it deflects off a player. */
  deflectKeep: 0.55,
  /** How much speed a ball keeps off a wall. */
  wallKeep: 0.7,
};

export const AI = {
  /** A carrier shoots inside this range of the goal, in the shooting lane. */
  shootRange: 220,
  /** The shooting lane: |dy| under this share of the distance to the goal. */
  shootLane: 0.6,
  /** How far away an opponent must be to count as pressing the carrier. */
  pressRange: 90,
  /** The goalkeeper rushes out when the ball is this close and coming in. */
  gkRushRange: 200,
  /** How many outfielders press the ball when the other team has it. */
  pressCount: 2,
};

export const PALETTE = {
  backdrop: '#0d1117',
  stands: '#171c26',
  pitchA: '#2f9e44',
  pitchB: '#2a8f3d',
  line: '#f2f5f0',
  panel: '#171d29',
  panelEdge: '#2c3648',
  text: '#eef1f5',
  muted: '#9aa5b5',
  gold: '#f2c94c',
  hint: '#8b93a3',
};

/** About 260 fixed dots in the stands around the pitch, bouncing on goals. */
export const CROWD_COUNT = 260;
/** Crowd excitement decays to nothing over about this many seconds. */
export const CROWD_DECAY_SECONDS = 4;

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best winning margin is kept between visits (this browser only). */
export const BEST_KEY = 'golden-boot-derby.best-margin';
