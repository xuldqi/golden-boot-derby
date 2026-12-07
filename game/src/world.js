// The game's rules and state, with no drawing and no browser in it: two five-a-side teams,
// the ball, the clock, goals, tackles, saves and the AI. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import {
  AI, BALL, CELEBRATION_SECONDS, CROWD_COUNT, CROWD_DECAY_SECONDS, GOAL, MATCH_SECONDS,
  NUMBERS, PITCH, PITCH_BOTTOM, PITCH_CENTRE, PITCH_RIGHT, PLAYER, ROLES, STEP, TEAMS,
} from './config.js';

export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_SHOT = 4;
export const EVENT_GOAL = 8;
export const EVENT_OVER = 16;
export const EVENT_SAVE = 32;
export const EVENT_BOUNCE = 64;

const HOME = 0;
const AWAY = 1;

/** Kick-off formation: Azure on the left attacking right, Crimson mirrored. */
const FORMATION = [
  // Azure: GK, DF, DF, MF, FW (FW starts on the ball at the centre spot).
  [{ x: 92, y: 390 }, { x: 320, y: 240 }, { x: 320, y: 540 }, { x: 500, y: 390 }, { x: 619, y: 390 }],
  // Crimson (its forward stands on the ball at the centre spot when it kicks off).
  [{ x: 1188, y: 390 }, { x: 960, y: 240 }, { x: 960, y: 540 }, { x: 780, y: 390 }, { x: 661, y: 390 }],
];
const CROWD_COLORS = ['#e8e4da', '#c9ced6', '#e0a458', '#7fa7d6', '#d67f7f', '#9dc08a', '#d6c97f'];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < 5; slot += 1) {
      players.push({
        team, role: ROLES[slot], num: NUMBERS[team][slot],
        x: 0, y: 0, vx: 0, vy: 0, fx: team === HOME ? 1 : -1, fy: 0,
        stamina: PLAYER.staminaMax, shield: 0, sprinting: false,
      });
    }
  }

  const crowd = [];
  for (let i = 0; i < CROWD_COUNT; i += 1) {
    let x;
    let y;
    if (i < 90) { x = 6 + random() * 36; y = 64 + random() * 648; }
    else if (i < 180) { x = 1238 + random() * 36; y = 64 + random() * 648; }
    else { x = 52 + random() * 1176; y = 60 + random() * 20; }
    crowd.push({ x, y, phase: random() * Math.PI * 2, color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)] });
  }

  const ball = {
    x: PITCH_CENTRE.x, y: PITCH_CENTRE.y, vx: 0, vy: 0, rot: 0,
    carrier: -1, lastTouch: -1, lastTouchTeam: -1, wasPass: false, kickedBy: -1,
    passTarget: -1, ignorePlayer: -1, ignoreUntil: 0, possessionSince: 0, trail: [],
  };

  const state = {
    phase: 'play', clock: MATCH_SECONDS, celebration: 0,
    score: [0, 0], shots: [0, 0], passes: [0, 0],
    players, ball, crowd, excitement: 0, time: 0,
    controlled: 4, kickoffTeam: HOME, scorer: null, manualControlUntil: 0,
  };

  /** Put both teams on their kick-off spots; `team` kicks off from the centre. */
  function placeForKickoff(team) {
    for (let index = 0; index < players.length; index += 1) {
      const p = players[index];
      const slot = index % 5;
      p.x = FORMATION[p.team][slot].x;
      p.y = FORMATION[p.team][slot].y;
      p.vx = 0; p.vy = 0;
      p.fx = p.team === HOME ? 1 : -1; p.fy = 0;
      p.stamina = PLAYER.staminaMax; p.shield = 0; p.sprinting = false;
    }
    const kicker = team === HOME ? 4 : 9;
    players[kicker].shield = PLAYER.shieldSeconds;
    ball.possessionSince = state.time;
    ball.x = PITCH_CENTRE.x; ball.y = PITCH_CENTRE.y;
    ball.vx = 0; ball.vy = 0; ball.rot = 0;
    ball.carrier = kicker; ball.lastTouch = kicker; ball.lastTouchTeam = team;
    ball.wasPass = false; ball.kickedBy = -1; ball.passTarget = -1;
    ball.ignorePlayer = -1; ball.ignoreUntil = 0;
    ball.trail.length = 0;
    state.kickoffTeam = team;
    state.scorer = null;
    state.controlled = 4;
    glueBall();
  }

  function reset() {
    state.phase = 'play';
    state.clock = MATCH_SECONDS;
    state.celebration = 0;
    state.score = [0, 0];
    state.shots = [0, 0];
    state.passes = [0, 0];
    state.excitement = 0;
    state.time = 0;
    state.manualControlUntil = 0;
    placeForKickoff(HOME);
  }

  /** The ball rides glued ahead of its carrier, in the carrier's facing direction. */
  function glueBall() {
    const carrier = players[ball.carrier];
    if (!carrier) return;
    const ahead = PLAYER.radius + BALL.radius + 1;
    ball.x = carrier.x + carrier.fx * ahead;
    ball.y = carrier.y + carrier.fy * ahead;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
  }

  /** The goal a team attacks: Azure right, Crimson left. */
  function attackGoalX(team) {
    return team === HOME ? PITCH_RIGHT : PITCH.x;
  }

  function ownGoalX(team) {
    return team === HOME ? PITCH.x : PITCH_RIGHT;
  }

  /** Q cycles control among Azure's outfielders; auto-switch holds off for 2 s after. */
  function cycleControl() {
    const order = [1, 2, 3, 4];
    const at = order.indexOf(state.controlled);
    state.controlled = order[(at + 1) % order.length];
    state.manualControlUntil = state.time + 2;
  }

  /** Control follows the Azure outfielder nearest the ball, unless Q just overrode it. */
  function autoSwitch() {
    if (state.time < state.manualControlUntil) return;
    let best = 4;
    let bestDist = Infinity;
    for (let index = 1; index <= 4; index += 1) {
      const p = players[index];
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestDist) { bestDist = d; best = index; }
    }
    state.controlled = best;
  }

  /** The best-placed teammate to pass to: open, and up the pitch. */
  function bestMate(player) {
    let best = null;
    let bestScore = -Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const mate = players[index];
      if (mate.team !== player.team || mate === player) continue;
      let nearestOpp = Infinity;
      for (let j = 0; j < players.length; j += 1) {
        const opp = players[j];
        if (opp.team === player.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
      }
      const forward = (mate.x - player.x) * (player.team === HOME ? 1 : -1);
      const score = forward * 0.9 + Math.min(nearestOpp, 260) - dist(mate.x, mate.y, player.x, player.y) * 0.25;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  function kickBall(player, targetX, targetY, speed, isPass, targetPlayer = -1) {
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.carrier = -1;
    ball.lastTouch = players.indexOf(player);
    ball.lastTouchTeam = player.team;
    ball.wasPass = isPass;
    ball.kickedBy = players.indexOf(player);
    ball.passTarget = targetPlayer;
    ball.ignorePlayer = players.indexOf(player);
    ball.ignoreUntil = state.time + 0.3;
    ball.trail.length = 0;
  }

  function shoot(player) {
    // Aim inside the mouth, off-centre: the keeper holds the line on the ball's height,
    // so a shot at a corner beats them where one down the middle does not.
    const goalX = attackGoalX(player.team);
    const targetY = PITCH_CENTRE.y + (random() - 0.5) * 110;
    const angle = Math.atan2(targetY - ball.y, goalX - ball.x)
      + (random() - 0.5) * 2 * BALL.aimSpread;
    const speed = BALL.shotSpeed;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.carrier = -1;
    ball.lastTouch = players.indexOf(player);
    ball.lastTouchTeam = player.team;
    ball.wasPass = false;
    ball.kickedBy = players.indexOf(player);
    ball.passTarget = -1;
    ball.ignorePlayer = players.indexOf(player);
    ball.ignoreUntil = state.time + 0.3;
    ball.trail.length = 0;
    state.shots[player.team] += 1;
    return EVENT_SHOT;
  }

  function passBall(player, targetX, targetY, targetPlayer = -1) {
    kickBall(player, targetX, targetY, BALL.passSpeed, true, targetPlayer);
    return EVENT_PASS;
  }

  function passToMate(player) {
    const mate = bestMate(player);
    if (!mate) return 0;
    // Lead the receiver: aim where they will be when the ball gets there.
    const flight = dist(mate.x, mate.y, ball.x, ball.y) / BALL.passSpeed;
    return passBall(player, mate.x + mate.vx * flight, mate.y + mate.vy * flight, players.indexOf(mate));
  }

  /** One AI brain per player: returns the same snapshot shape the human input gives. */
  function think(player) {
    const goalX = attackGoalX(player.team);
    const ownX = ownGoalX(player.team);
    const carrier = ball.carrier === -1 ? null : players[ball.carrier];
    const out = { mx: 0, my: 0, sprint: false, wantShoot: false, wantPass: false };

    const moveToward = (tx, ty, sprint) => {
      const dx = tx - player.x;
      const dy = ty - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) return;
      out.mx = dx / d;
      out.my = dy / d;
      out.sprint = sprint;
    };
    const nearestOpponent = () => {
      let best = Infinity;
      let who = null;
      for (const opp of players) {
        if (opp.team === player.team) continue;
        const d = dist(player.x, player.y, opp.x, opp.y);
        if (d < best) { best = d; who = opp; }
      }
      return { dist: best, who };
    };
    const rankToBall = () => {
      let rank = 0;
      for (const mate of players) {
        if (mate.team !== player.team || mate === player) continue;
        if (dist(mate.x, mate.y, ball.x, ball.y) < dist(player.x, player.y, ball.x, ball.y)) rank += 1;
      }
      return rank;
    };

    if (player.role === 'GK') {
      // A goalkeeper who traps the ball distributes at once, or the match stalls.
      if (carrier === player) {
        out.wantPass = true;
        return out;
      }
      const ballComingIn = player.team === HOME ? ball.vx < -60 : ball.vx > 60;
      const ballClose = dist(player.x, player.y, ball.x, ball.y) < AI.gkRushRange;
      const inThird = player.team === HOME ? ball.x < 420 : ball.x > 860;
      if (carrier === null && ballClose && ballComingIn && inThird) {
        moveToward(ball.x, ball.y, true);
        return out;
      }
      // Hold the line, following the ball's height.
      const lineX = ownX + (player.team === HOME ? 44 : -44);
      moveToward(lineX, clamp(ball.y, GOAL.top + 20, GOAL.bottom - 20), false);
      return out;
    }

    if (carrier === player) {
      const dx = goalX - player.x;
      const dy = PITCH_CENTRE.y - player.y;
      const goalDist = Math.hypot(dx, dy);
      const inLane = Math.abs(dy) < AI.shootLane * Math.abs(dx);
      if (goalDist < AI.shootRange && inLane) {
        out.wantShoot = true;
        return out;
      }
      // Hold the ball a beat after receiving before passing, or the team ping-pongs
      // it between two players and never dribbles or shoots.
      if (nearestOpponent().dist < AI.pressRange && state.time - ball.possessionSince > 0.8) {
        out.wantPass = true;
        return out;
      }
      moveToward(goalX, PITCH_CENTRE.y, goalDist > 300);
      return out;
    }

    if (carrier === null) {
      if (rankToBall() < 2) {
        moveToward(ball.x, ball.y, dist(player.x, player.y, ball.x, ball.y) > 120);
      } else {
        // Hold shape, shading toward the ball.
        const home = FORMATION[player.team][players.indexOf(player) % 5];
        moveToward(home.x + (ball.x - PITCH_CENTRE.x) * 0.2, home.y + (ball.y - PITCH_CENTRE.y) * 0.2, false);
      }
      return out;
    }

    if (carrier.team !== player.team) {
      if (rankToBall() < AI.pressCount) {
        moveToward(carrier.x, carrier.y, true);
      } else {
        // Drop between the ball and our own goal, spread by slot.
        const slot = players.indexOf(player) % 5;
        const tx = ownX + (ball.x - ownX) * 0.3;
        const ty = clamp(ball.y + (slot - 2) * 90, PITCH.y + 30, PITCH_BOTTOM - 30);
        moveToward(tx, ty, false);
      }
      return out;
    }

    // A teammate has the ball: spread up the pitch ahead of it.
    const dir = player.team === HOME ? 1 : -1;
    const ahead = { GK: 0, DF: -140, MF: 40, FW: 170 }[player.role];
    const home = FORMATION[player.team][players.indexOf(player) % 5];
    const tx = clamp(ball.x + dir * ahead, PITCH.x + 30, PITCH_RIGHT - 30);
    const ty = clamp(PITCH_CENTRE.y + (home.y - PITCH_CENTRE.y) * 0.5, PITCH.y + 30, PITCH_BOTTOM - 30);
    moveToward(tx, ty, false);
    return out;
  }

  function movePlayer(player, mx, my, sprint, dt) {
    const wantSprint = sprint && player.stamina > PLAYER.staminaMinSprint;
    let speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (ball.carrier !== -1 && players[ball.carrier] === player) speed *= PLAYER.carrierFactor;
    player.sprinting = wantSprint;
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    const len = Math.hypot(mx, my);
    if (len < 0.01) {
      player.vx = 0; player.vy = 0;
      return;
    }
    const nx = mx / len;
    const ny = my / len;
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.fx = nx;
    player.fy = ny;
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH_RIGHT - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH_BOTTOM - PLAYER.radius);
    if (player.shield > 0) player.shield = Math.max(0, player.shield - dt);
  }

  function goalScored(team) {
    state.score[team] += 1;
    const scorer = ball.lastTouch === -1 ? null : players[ball.lastTouch];
    state.scorer = scorer === null
      ? { team, num: 0, name: `${TEAMS[team].name}` }
      : { team, num: scorer.num, name: `${TEAMS[team].name} #${scorer.num}` };
    state.phase = 'celebration';
    state.celebration = CELEBRATION_SECONDS;
    state.excitement = 1;
    return EVENT_GOAL;
  }

  /**
   * One fixed step. `input` is the human snapshot {mx, my, sprint, shoot, pass, mousePass};
   * every other player is driven by think(), which returns the same shape.
   */
  function step(dt, input) {
    let events = 0;
    state.time += dt;
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - dt / CROWD_DECAY_SECONDS);

    if (state.phase === 'over') return events;
    if (state.phase === 'celebration') {
      state.celebration -= dt;
      if (state.celebration <= 0) {
        // The team that conceded kicks off again.
        const lastScorer = state.scorer === null ? HOME : state.scorer.team;
        placeForKickoff(lastScorer === HOME ? AWAY : HOME);
        state.phase = 'play';
        events |= EVENT_KICK;
      }
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_OVER;
    }

    const controlled = players[state.controlled];
    const snapshots = new Array(players.length);
    for (let index = 0; index < players.length; index += 1) {
      snapshots[index] = index === state.controlled ? input : think(players[index]);
    }

    for (let index = 0; index < players.length; index += 1) {
      const p = players[index];
      const snap = snapshots[index];
      movePlayer(p, snap.mx, snap.my, snap.sprint, dt);
      if (ball.carrier !== -1 && players[ball.carrier] === p) {
        if (snap.wantShoot) events |= shoot(p);
        else if (snap.wantPass) events |= passToMate(p);
      }
    }

    // The controlled carrier's one-shot actions come from the human snapshot.
    if (ball.carrier === state.controlled) {
      if (input.shoot) events |= shoot(controlled);
      else if (input.pass) events |= passToMate(controlled);
      else if (input.mousePass) {
        events |= passBall(controlled, clamp(input.mousePass.x, PITCH.x, PITCH_RIGHT), clamp(input.mousePass.y, PITCH.y, PITCH_BOTTOM));
      }
    }

    // Tackles: an opponent close to an unshielded carrier knocks the ball loose.
    if (ball.carrier !== -1) {
      const carrier = players[ball.carrier];
      if (carrier.shield <= 0) {
        for (const opp of players) {
          if (opp.team === carrier.team) continue;
          if (dist(opp.x, opp.y, carrier.x, carrier.y) < PLAYER.tackleRange) {
            const dx = ball.x - opp.x;
            const dy = ball.y - opp.y;
            const d = Math.hypot(dx, dy) || 1;
            ball.vx = (dx / d) * 200 + opp.vx * 0.3;
            ball.vy = (dy / d) * 200 + opp.vy * 0.3;
            ball.carrier = -1;
            ball.lastTouch = players.indexOf(opp);
            ball.lastTouchTeam = opp.team;
            ball.wasPass = false;
            ball.ignorePlayer = players.indexOf(opp);
            ball.ignoreUntil = state.time + 0.2;
            break;
          }
        }
      }
    }

    if (ball.carrier !== -1) {
      glueBall();
      // A carrier who dribbles the ball over the line scores, same as a loose ball.
      const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
      if (ball.x + BALL.radius > PITCH_RIGHT && inMouth) return goalScored(HOME);
      if (ball.x - BALL.radius < PITCH.x && inMouth) return goalScored(AWAY);
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const speed = Math.hypot(ball.vx, ball.vy);
      const keep = Math.exp(-BALL.friction * dt);
      ball.vx *= keep;
      ball.vy *= keep;
      ball.rot += (speed * dt) / BALL.radius;
      ball.trail.unshift({ x: ball.x, y: ball.y });
      if (ball.trail.length > 10) ball.trail.pop();

      const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
      // A goal: the ball's leading edge crosses a goal line inside the mouth. This is
      // checked before the walls, or the wall would bounce the ball first.
      if (ball.x + BALL.radius > PITCH_RIGHT && inMouth) return goalScored(HOME);
      if (ball.x - BALL.radius < PITCH.x && inMouth) return goalScored(AWAY);
      // Walls bounce (indoor-style), except inside a goal mouth where the net catches it.
      if (ball.y - BALL.radius < PITCH.y) {
        ball.y = PITCH.y + BALL.radius;
        if (Math.abs(ball.vy) > 60) events |= EVENT_BOUNCE;
        ball.vy = Math.abs(ball.vy) * BALL.wallKeep;
      } else if (ball.y + BALL.radius > PITCH_BOTTOM) {
        ball.y = PITCH_BOTTOM - BALL.radius;
        if (Math.abs(ball.vy) > 60) events |= EVENT_BOUNCE;
        ball.vy = -Math.abs(ball.vy) * BALL.wallKeep;
      }
      if (ball.x - BALL.radius < PITCH.x - GOAL.depth && inMouth) {
        ball.x = PITCH.x - GOAL.depth + BALL.radius;
        ball.vx = Math.abs(ball.vx) * BALL.wallKeep;
      } else if (ball.x - BALL.radius < PITCH.x) {
        ball.x = PITCH.x + BALL.radius;
        if (Math.abs(ball.vx) > 60) events |= EVENT_BOUNCE;
        ball.vx = Math.abs(ball.vx) * BALL.wallKeep;
      }
      if (ball.x + BALL.radius > PITCH_RIGHT + GOAL.depth && inMouth) {
        ball.x = PITCH_RIGHT + GOAL.depth - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * BALL.wallKeep;
      } else if (ball.x + BALL.radius > PITCH_RIGHT) {
        ball.x = PITCH_RIGHT - BALL.radius;
        if (Math.abs(ball.vx) > 60) events |= EVENT_BOUNCE;
        ball.vx = -Math.abs(ball.vx) * BALL.wallKeep;
      }

      // Loose-ball collisions: a slow ball is trapped, a fast one deflects,
      // and a goalkeeper's touch on a fast ball is a save.
      const nowSpeed = Math.hypot(ball.vx, ball.vy);
      let nearest = null;
      let nearestDist = Infinity;
      for (let index = 0; index < players.length; index += 1) {
        if (index === ball.ignorePlayer && state.time < ball.ignoreUntil) continue;
        const p = players[index];
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < nearestDist) { nearestDist = d; nearest = index; }
      }
      if (nearest !== null && nearestDist < PLAYER.radius + BALL.radius + 1) {
        const p = players[nearest];
        // A slow ball is trapped; the pass's intended receiver traps it at any speed.
        if (nowSpeed < PLAYER.trapMaxSpeed || nearest === ball.passTarget) {
          ball.carrier = nearest;
          ball.possessionSince = state.time;
          p.shield = PLAYER.shieldSeconds;
          ball.lastTouch = nearest;
          ball.lastTouchTeam = p.team;
          if (ball.wasPass && ball.kickedBy !== -1 && ball.kickedBy !== nearest
            && players[ball.kickedBy].team === p.team) {
            state.passes[p.team] += 1;
          }
          ball.wasPass = false;
          ball.kickedBy = -1;
          ball.passTarget = -1;
          glueBall();
          autoSwitch();
        } else if (p.role === 'GK') {
          ball.carrier = nearest;
          ball.possessionSince = state.time;
          p.shield = PLAYER.shieldSeconds;
          ball.lastTouch = nearest;
          ball.lastTouchTeam = p.team;
          ball.wasPass = false;
          ball.kickedBy = -1;
          ball.passTarget = -1;
          glueBall();
          autoSwitch();
          events |= EVENT_SAVE;
        } else {
          const nx = (ball.x - p.x) / (nearestDist || 1);
          const ny = (ball.y - p.y) / (nearestDist || 1);
          const dot = ball.vx * nx + ball.vy * ny;
          ball.vx = (ball.vx - 2 * dot * nx) * BALL.deflectKeep;
          ball.vy = (ball.vy - 2 * dot * ny) * BALL.deflectKeep;
          ball.x = p.x + nx * (PLAYER.radius + BALL.radius + 1);
          ball.y = p.y + ny * (PLAYER.radius + BALL.radius + 1);
        }
      }
      // A deflection can push the ball past a wall: keep it inside the pitch and the nets.
      if (ball.y <= GOAL.top || ball.y >= GOAL.bottom) {
        ball.x = clamp(ball.x, PITCH.x + BALL.radius, PITCH_RIGHT - BALL.radius);
      }
      ball.x = clamp(ball.x, PITCH.x - GOAL.depth + BALL.radius, PITCH_RIGHT + GOAL.depth - BALL.radius);
      ball.y = clamp(ball.y, PITCH.y + BALL.radius, PITCH_BOTTOM - BALL.radius);
    }

    if (ball.carrier === -1 || players[ball.carrier].team === AWAY) autoSwitch();
    return events;
  }

  reset();
  return { state, reset, step, cycleControl, placeForKickoff, think };
}
