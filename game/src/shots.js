// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed always gives the
// same frame. The autopilot drives the controlled player with the same snapshot shape the
// human input gives, so the self-test plays the real rules too.
import { PITCH_RIGHT, STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 32;
const GOAL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 140;
const IDLE = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, mousePass: null };

function norm(dx, dy) {
  const len = Math.hypot(dx, dy) || 1;
  return { mx: dx / len, my: dy / len };
}

/**
 * Steer the controlled Azure player: chase the ball, dribble at the goal, shoot inside
 * 240 px and inside the shooting lane, pass when pressed, sprint when far away.
 */
export function autopilotInput(state) {
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  const out = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, mousePass: null };
  const goalX = PITCH_RIGHT;
  const goalY = 390;

  if (ball.carrier !== -1 && state.players[ball.carrier] === controlled) {
    const dx = goalX - controlled.x;
    const dy = goalY - controlled.y;
    const goalDist = Math.hypot(dx, dy);
    const inLane = Math.abs(dy) < 0.6 * Math.abs(dx);
    if (goalDist < 240 && inLane) {
      out.shoot = true;
      return out;
    }
    let nearestOpp = Infinity;
    for (const opp of state.players) {
      if (opp.team === controlled.team) continue;
      nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - controlled.x, opp.y - controlled.y));
    }
    // Hold the ball a beat after receiving before passing, or the team ping-pongs
    // it between two players and never dribbles or shoots.
    if (nearestOpp < 90 && state.time - ball.possessionSince > 0.8) {
      out.pass = true;
      return out;
    }
    const dir = norm(dx, dy);
    out.mx = dir.mx;
    out.my = dir.my;
    out.sprint = goalDist > 300;
    return out;
  }

  const dir = norm(ball.x - controlled.x, ball.y - controlled.y);
  out.mx = dir.mx;
  out.my = dir.my;
  out.sprint = Math.hypot(ball.x - controlled.x, ball.y - controlled.y) > 150;
  return out;
}

/** Step `seconds` of play with the autopilot, stopping early on full time. */
function playFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilotInput(world.state));
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    playFor(world, PLAY_SECONDS);
    // Step past any goal celebration at the end of the window, then add ~1.5 s of
    // open play, or the shot is a GOAL! banner instead of open play.
    let guard = 0;
    while (world.state.phase === 'celebration' && guard < 600) {
      world.step(STEP, IDLE);
      guard += 1;
    }
    if (world.state.phase === 'play') playFor(world, 1.5);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    let goalAt = -1;
    const limit = Math.round(GOAL_LIMIT_SECONDS / STEP);
    for (let index = 0; index < limit; index += 1) {
      const events = world.step(STEP, autopilotInput(world.state));
      if (events & EVENT_GOAL) { goalAt = index; break; }
      if (events & EVENT_OVER) break;
    }
    if (goalAt === -1) {
      // No goal in open play: a set-piece shot, finished by the real goal detection.
      world.reset();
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
      for (let index = 0; index < 120; index += 1) {
        if (world.step(STEP, IDLE) & EVENT_GOAL) break;
      }
    }
    // Sit ~1.2 s into the celebration: the GOAL! banner shows and the ball is in the net.
    for (let index = 0; index < Math.round(1.2 / STEP); index += 1) world.step(STEP, IDLE);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    const limit = Math.round(END_LIMIT_SECONDS / STEP);
    for (let index = 0; index < limit; index += 1) {
      if (world.step(STEP, autopilotInput(world.state)) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
