// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// colours and canvas text; the stands, the striped pitch, the goals, the players and the ball
// are all drawn in code — there are no image, audio or font files.
import { FIELD, FONT, GOAL, HUD, PALETTE, PITCH, PITCH_BOTTOM, PITCH_CENTRE, PITCH_RIGHT, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 660, top: 150, line: 32, bottom: 76 };

/** The clock reads 2:00 at kick-off and 0:00 exactly at full time. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '') {
    if (!fonts.has(size + weight)) fonts.set(size + weight, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(size + weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function line(x1, y1, x2, y2) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stands;
    context.fillRect(0, HUD.height, FIELD.width, FIELD.height - HUD.height);
    // The crowd bounces while the excitement of a goal lasts (~4 s).
    for (const dot of state.crowd) {
      const lift = state.excitement * 4 * (0.5 + 0.5 * Math.sin(state.time * 12 + dot.phase));
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y - lift, 2.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // 12 mowing stripes.
    const stripe = PITCH.width / 12;
    for (let i = 0; i < 12; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + i * stripe, PITCH.y, stripe + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    // Boundary, with a gap at each goal mouth.
    line(PITCH.x, PITCH.y, PITCH_RIGHT, PITCH.y);
    line(PITCH.x, PITCH_BOTTOM, PITCH_RIGHT, PITCH_BOTTOM);
    line(PITCH.x, PITCH.y, PITCH.x, GOAL.top);
    line(PITCH.x, GOAL.bottom, PITCH.x, PITCH_BOTTOM);
    line(PITCH_RIGHT, PITCH.y, PITCH_RIGHT, GOAL.top);
    line(PITCH_RIGHT, GOAL.bottom, PITCH_RIGHT, PITCH_BOTTOM);
    // Halfway line, centre circle and spot.
    line(PITCH_CENTRE.x, PITCH.y, PITCH_CENTRE.x, PITCH_BOTTOM);
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 90, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes (150 deep), six-yard boxes (62 deep), penalty spots, corner arcs.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH_RIGHT;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(gx, gx + dir * 150), PITCH_CENTRE.y - 220, 150, 440);
      context.strokeRect(Math.min(gx, gx + dir * 62), PITCH_CENTRE.y - 140, 62, 280);
      context.beginPath();
      context.arc(gx + dir * 110, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
      context.fill();
      for (const cy of [PITCH.y, PITCH_BOTTOM]) {
        context.beginPath();
        context.arc(gx, cy, 16, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 1.5));
        context.stroke();
      }
    }
  }

  function drawGoal(side) {
    const gx = side === 0 ? PITCH.x : PITCH_RIGHT;
    const dir = side === 0 ? -1 : 1;
    const x0 = Math.min(gx, gx + dir * GOAL.depth);
    // Net: a pale mesh 26 deep past the line.
    context.fillStyle = 'rgba(240, 244, 248, 0.10)';
    context.fillRect(x0, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
    context.strokeStyle = 'rgba(240, 244, 248, 0.35)';
    context.lineWidth = 1;
    for (let x = x0; x <= x0 + GOAL.depth; x += 8) line(x, GOAL.top, x, GOAL.bottom);
    for (let y = GOAL.top; y <= GOAL.bottom; y += 8) line(x0, y, x0 + GOAL.depth, y);
    // White posts, crossbar and the goal line across the mouth.
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    line(gx, GOAL.top, gx, GOAL.bottom);
    context.fillStyle = '#ffffff';
    for (const y of [GOAL.top, GOAL.bottom]) {
      context.beginPath();
      context.arc(gx, y, 4.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPlayer(player, isControlled) {
    const team = TEAMS[player.team];
    context.fillStyle = team.color;
    context.beginPath();
    context.arc(player.x, player.y, 13, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#0b0f16';
    context.lineWidth = 2;
    context.stroke();
    // Facing tick.
    context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    context.lineWidth = 2;
    line(player.x, player.y, player.x + player.fx * 13, player.y + player.fy * 13);
    // White shirt number.
    text(String(player.num), player.x, player.y + 4, 12, '#ffffff', 'center', 'bold');
    if (!isControlled) return;
    // The gold ring, the YOU label and the stamina bar under the controlled player.
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(player.x, player.y, 17, 0, Math.PI * 2);
    context.stroke();
    text('YOU', player.x, player.y - 24, 11, PALETTE.gold, 'center', 'bold');
    const barW = 30;
    const bx = player.x - barW / 2;
    const by = player.y + 20;
    context.fillStyle = '#0b0f16';
    context.fillRect(bx, by, barW, 4);
    context.fillStyle = player.stamina > 30 ? '#58c96b' : '#e0a458';
    context.fillRect(bx, by, barW * (player.stamina / 100), 4);
  }

  function drawBall(ball) {
    for (let i = ball.trail.length - 1; i >= 0; i -= 1) {
      const point = ball.trail[i];
      context.fillStyle = `rgba(255, 255, 255, ${0.10 * (1 - i / ball.trail.length)})`;
      context.beginPath();
      context.arc(point.x, point.y, 6, 0, Math.PI * 2);
      context.fill();
    }
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.25)';
    context.beginPath();
    context.ellipse(ball.x + 2, ball.y + 4, 7, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(ball.x, ball.y, 7, 0, Math.PI * 2);
    context.fill();
    // Five spokes turning with the ball, and the black centre dot.
    context.strokeStyle = '#1a1d22';
    context.lineWidth = 1.2;
    for (let i = 0; i < 5; i += 1) {
      const angle = ball.rot + (i * Math.PI * 2) / 5;
      line(ball.x, ball.y, ball.x + Math.cos(angle) * 6, ball.y + Math.sin(angle) * 6);
    }
    context.fillStyle = '#1a1d22';
    context.beginPath();
    context.arc(ball.x, ball.y, 2, 0, Math.PI * 2);
    context.fill();
  }

  function drawScoreboard(state) {
    context.fillStyle = '#101828';
    context.fillRect(0, 0, FIELD.width, HUD.height);
    context.strokeStyle = '#2c3648';
    context.lineWidth = 1;
    line(0, HUD.height, FIELD.width, HUD.height);
    // Team names and colour chips at the ends.
    context.fillStyle = TEAMS[0].color;
    context.fillRect(16, 20, 16, 16);
    text(TEAMS[0].name, 40, 33, 20, TEAMS[0].text, 'left', 'bold');
    context.fillStyle = TEAMS[1].color;
    context.fillRect(FIELD.width - 32, 20, 16, 16);
    text(TEAMS[1].name, FIELD.width - 40, 33, 20, TEAMS[1].text, 'right', 'bold');
    // Big score centre-left, big gold clock centre-right, small lines below.
    text(`${state.score[0]} – ${state.score[1]}`, 540, 34, 30, PALETTE.text, 'center', 'bold');
    text(`Shots ${state.shots[0]}–${state.shots[1]}`, 540, 51, 13, PALETTE.muted, 'center');
    text(formatClock(state.clock), 740, 34, 30, PALETTE.gold, 'center', 'bold');
    text(state.phase === 'over' ? 'FULL TIME' : 'MATCH', 740, 51, 13, PALETTE.muted, 'center');
  }

  function drawHintBar() {
    // The hint bar sits at y = FIELD.height - 12; any lower and its descenders clip.
    text('WASD / Arrows move · Space shoot · X pass · Click to pass · Shift sprint · Q switch · P pause · M mute',
      FIELD.width / 2, FIELD.height - 12, 12, PALETTE.hint, 'center');
  }

  function drawGoalBanner(state) {
    context.fillStyle = 'rgba(13, 17, 23, 0.55)';
    context.fillRect(0, 250, FIELD.width, 220);
    text('GOAL!', FIELD.width / 2, 340, 72, PALETTE.gold, 'center', 'bold');
    if (state.scorer !== null) text(`${state.scorer.name} scores!`, FIELD.width / 2, 388, 28, PALETTE.text, 'center');
    text(`${TEAMS[0].name} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].name}`, FIELD.width / 2, 432, 24, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.gold, 'center');
  }

  /** Paint one frame: the stands and pitch, the players and the ball, then the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    for (let index = 0; index < state.players.length; index += 1) {
      drawPlayer(state.players[index], index === state.controlled && screen !== SCREEN_TITLE);
    }
    drawBall(state.ball);
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Five-a-side arcade football. You are Azure, attacking the right goal.',
        'WASD / Arrows move · Space shoot · X pass · Click to pass · Shift sprint',
        'Q switch player · P pause · M mute — a match lasts 2:00.',
      ];
      if (best > 0) lines.push(`Best winning margin: +${best}`);
      drawPanel('GOLDEN BOOT DERBY', lines, 'Press Space or click to start');
      return;
    }
    if (state.phase === 'celebration') drawGoalBanner(state);
    else if (screen === SCREEN_PLAY) drawHintBar();
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['Take a breath. The match waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const home = state.score[0];
      const away = state.score[1];
      const result = home > away ? 'Azure win!' : home < away ? 'Crimson win' : 'Draw!';
      const lines = [
        `${result}  ${TEAMS[0].name} ${home} – ${away} ${TEAMS[1].name}`,
        `Shots ${state.shots[0]}–${state.shots[1]}  ·  Passes ${state.passes[0]}–${state.passes[1]}`,
      ];
      if (best > 0) lines.push(`Best winning margin: +${best}`);
      drawPanel('FULL TIME', lines, 'Press Space to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
