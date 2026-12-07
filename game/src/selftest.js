// The in-page self-test behind ?selftest=1: 11 checks that play the real rules with fixed
// seeds, each returning a pass/fail and a one-line detail. No browser, no network, no
// localStorage: a fresh world per check, driven by the same snapshots the game uses.
import { GOAL, PITCH, PITCH_BOTTOM, PITCH_RIGHT, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_OVER, EVENT_SAVE } from './world.js';
import { autopilotInput } from './shots.js';

const IDLE = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, mousePass: null };
const RIGHT = { mx: 1, my: 0, sprint: false, shoot: false, pass: false, mousePass: null };
const SPRINT_RIGHT = { mx: 1, my: 0, sprint: true, shoot: false, pass: false, mousePass: null };

function freshWorld() {
  return createWorld(createRandom(7));
}

/** Move every Crimson player behind the ball's path, so a check tests one mechanic, not a tackle. */
function parkOpponents(world) {
  const spots = [[100, 150], [150, 350], [100, 600], [250, 200], [250, 550]];
  for (let i = 0; i < 5; i += 1) {
    world.state.players[5 + i].x = spots[i][0];
    world.state.players[5 + i].y = spots[i][1];
  }
}

function stepFor(world, seconds, input) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let index = 0; index < steps; index += 1) events |= world.step(STEP, input);
  return events;
}

export function runSelfTest() {
  const checks = [];
  function check(name, run) {
    try {
      const result = run();
      checks.push({ name, pass: result.pass, detail: result.detail });
    } catch (err) {
      checks.push({ name, pass: false, detail: `threw: ${err.message}` });
    }
  }

  check('kickoff', () => {
    const world = freshWorld();
    const { ball, phase, clock, score } = world.state;
    const pass = ball.x === 640 && ball.y === 390 && ball.carrier === 4
      && phase === 'play' && clock === 120 && score[0] === 0 && score[1] === 0;
    return { pass, detail: `ball at (${ball.x}, ${ball.y}), carrier Azure #9, clock ${clock}` };
  });

  check('dribble', () => {
    const world = freshWorld();
    parkOpponents(world);
    stepFor(world, 0.5, RIGHT);
    const { ball, players } = world.state;
    const carrier = players[ball.carrier];
    const gap = Math.hypot(ball.x - carrier.x, ball.y - carrier.y);
    const pass = ball.carrier === 4 && ball.x > 700 && Math.abs(gap - 21) < 2;
    return { pass, detail: `ball at x=${Math.round(ball.x)}, ${Math.round(gap)} px ahead of its carrier` };
  });

  check('shoot', () => {
    const world = freshWorld();
    parkOpponents(world);
    world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: true, pass: false, mousePass: null });
    const { ball } = world.state;
    const speed = Math.hypot(ball.vx, ball.vy);
    const pass = ball.carrier === -1 && speed > 600 && speed < 645;
    return { pass, detail: `ball loose at ${Math.round(speed)} px/s after the shot` };
  });

  check('pass', () => {
    const world = freshWorld();
    parkOpponents(world);
    world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: true, mousePass: null });
    let received = false;
    for (let index = 0; index < Math.round(3 / STEP); index += 1) {
      world.step(STEP, IDLE);
      if (world.state.ball.carrier !== -1 && world.state.players[world.state.ball.carrier].team === 0) {
        received = true;
        break;
      }
    }
    const pass = received && world.state.passes[0] === 1;
    return { pass, detail: `pass received by a teammate, passes ${world.state.passes[0]}` };
  });

  check('mouse-pass', () => {
    const world = freshWorld();
    parkOpponents(world);
    world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false, mousePass: { x: 900, y: 200 } });
    const kicked = world.state.ball.carrier === -1 && world.state.ball.vx > 300;
    stepFor(world, 0.5, IDLE);
    const pass = kicked && world.state.ball.x > 700;
    return { pass, detail: `ball kicked toward the click, now at x=${Math.round(world.state.ball.x)}` };
  });

  check('goal', () => {
    const world = freshWorld();
    const gk = world.state.players[5];
    gk.x = 1188;
    gk.y = 200;
    const ball = world.state.ball;
    ball.carrier = -1;
    ball.x = 1150;
    ball.y = 390;
    ball.vx = 640;
    ball.vy = 0;
    ball.lastTouch = 4;
    ball.lastTouchTeam = 0;
    let seen = false;
    for (let index = 0; index < Math.round(1 / STEP); index += 1) {
      if (world.step(STEP, IDLE) & EVENT_GOAL) { seen = true; break; }
    }
    const pass = seen && world.state.score[0] === 1 && world.state.phase === 'celebration';
    return { pass, detail: `Azure 1–0, celebration running, scorer ${world.state.scorer?.name ?? '?'}` };
  });

  check('kickoff-after-goal', () => {
    const world = freshWorld();
    const gk = world.state.players[5];
    gk.x = 1188;
    gk.y = 200;
    const ball = world.state.ball;
    ball.carrier = -1;
    ball.x = 1150;
    ball.y = 390;
    ball.vx = 640;
    ball.vy = 0;
    ball.lastTouch = 4;
    ball.lastTouchTeam = 0;
    for (let index = 0; index < Math.round(1 / STEP); index += 1) {
      if (world.step(STEP, IDLE) & EVENT_GOAL) break;
    }
    // Step until the celebration ends and the conceding team kicks off again.
    for (let index = 0; index < Math.round(4 / STEP); index += 1) {
      world.step(STEP, IDLE);
      if (world.state.phase === 'play') break;
    }
    const pass = world.state.phase === 'play' && world.state.ball.x === 640 && world.state.ball.y === 390
      && world.state.ball.carrier === 9 && world.state.score[0] === 1;
    return { pass, detail: `Crimson kick off again, ball at centre, still Azure 1–0` };
  });

  check('goalkeeper-save', () => {
    const world = freshWorld();
    const ball = world.state.ball;
    ball.carrier = -1;
    ball.x = 1000;
    ball.y = 390;
    ball.vx = 640;
    ball.vy = 0;
    ball.lastTouch = 4;
    ball.lastTouchTeam = 0;
    let saved = false;
    for (let index = 0; index < Math.round(2 / STEP); index += 1) {
      if (world.step(STEP, IDLE) & EVENT_SAVE) { saved = true; break; }
    }
    const keeperHasIt = world.state.ball.carrier === 5;
    stepFor(world, 1, IDLE);
    const distributed = world.state.ball.carrier !== 5;
    const pass = saved && keeperHasIt && distributed;
    return { pass, detail: `save seen=${saved}, keeper held it=${keeperHasIt}, distributed=${distributed}` };
  });

  check('stamina', () => {
    const world = freshWorld();
    // Drive a defender, not the ball carrier: the carrier can score and freeze the
    // match in a 3-second celebration, which would stall the drain mid-check.
    world.state.controlled = 2;
    world.state.manualControlUntil = 9999;
    let drained = false;
    for (let index = 0; index < Math.round(10 / STEP); index += 1) {
      world.step(STEP, SPRINT_RIGHT);
      if (world.state.phase === 'play' && world.state.players[2].stamina < 15) { drained = true; break; }
    }
    // Measure during open play, never inside a celebration freeze.
    for (let index = 0; index < Math.round(4 / STEP) && world.state.phase !== 'play'; index += 1) {
      world.step(STEP, IDLE);
    }
    world.step(STEP, SPRINT_RIGHT);
    const speed = Math.abs(world.state.players[2].vx);
    const pass = drained && speed <= 245;
    return { pass, detail: `stamina drained below 15=${drained}, sprint speed now ${Math.round(speed)} px/s` };
  });

  check('full-match', () => {
    const world = freshWorld();
    let over = false;
    for (let index = 0; index < Math.round(135 / STEP); index += 1) {
      if (world.step(STEP, autopilotInput(world.state)) & EVENT_OVER) { over = true; break; }
    }
    const pass = over && world.state.phase === 'over' && world.state.clock === 0;
    return { pass, detail: `full time ${world.state.score[0]}–${world.state.score[1]}, clock 0:00` };
  });

  check('ball-contained', () => {
    const world = freshWorld();
    let violations = 0;
    for (let index = 0; index < Math.round(135 / STEP); index += 1) {
      world.step(STEP, autopilotInput(world.state));
      const { ball } = world.state;
      const inNet = ball.x < PITCH.x || ball.x > PITCH_RIGHT;
      const ok = ball.x >= PITCH.x - GOAL.depth - 1 && ball.x <= PITCH_RIGHT + GOAL.depth + 1
        && ball.y >= PITCH.y - 1 && ball.y <= PITCH_BOTTOM + 1
        && (!inNet || (ball.y > GOAL.top && ball.y < GOAL.bottom));
      if (!ok) violations += 1;
      if (world.state.phase === 'over') break;
    }
    const pass = violations === 0;
    return { pass, detail: violations === 0 ? 'ball stayed inside the pitch and nets all match' : `${violations} out-of-bounds steps` };
  });

  const passed = checks.filter((c) => c.pass).length;
  return { passed, failed: checks.length - passed, total: checks.length, checks };
}
