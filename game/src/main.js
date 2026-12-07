// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?selftest=1 runs the self-test, writes its JSON into #selftest-report and sets
// window.__selftestDone.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_BOUNCE, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_SAVE, EVENT_SHOT } from './world.js';
import { ACTION_CONFIRM, ACTION_CYCLE, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { runSelfTest } from './selftest.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best margin then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runSelftestPage() {
  const report = runSelfTest();
  document.getElementById('selftest-report').textContent = JSON.stringify(report);
  window.__selftestDone = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // One-shot presses, taken once per frame and held until the next fixed step consumes them.
  let pendingShoot = false;
  let pendingPass = false;
  let pendingMousePass = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function playEventSound(events) {
    if (events & EVENT_KICK) audio.whistle('kickoff');
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.horn();
    }
    if (events & EVENT_OVER) audio.whistle('fulltime');
    if (events & EVENT_SHOT) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SAVE) audio.cheer();
    if (events & EVENT_BOUNCE) audio.bounce();
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pendingShoot = false;
    pendingPass = false;
    pendingMousePass = null;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle('kickoff');
    announce('Playing. Azure attack the right goal.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.score[0] - world.state.score[1];
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    const s = world.state.score;
    announce(`Full time. Azure ${s[0]}, Crimson ${s[1]}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CYCLE && screen === SCREEN_PLAY) world.cycleControl();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      // Drain this frame's one-shot presses: the Space or click that started the game
      // must not also shoot on the first kick-off.
      input.takeShoot();
      input.takePass();
      input.takeMousePass();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    const snapshot = {
      mx: dir.mx, my: dir.my, sprint: input.sprinting(),
      shoot: pendingShoot, pass: pendingPass, mousePass: pendingMousePass,
    };
    pendingShoot = false;
    pendingPass = false;
    pendingMousePass = null;
    const events = world.step(STEP, snapshot);
    playEventSound(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_GOAL) {
      const scorer = world.state.scorer;
      announce(`Goal! ${scorer === null ? '' : `${scorer.name} `}${world.state.score[0]}–${world.state.score[1]}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      pendingShoot = pendingShoot || input.takeShoot();
      pendingPass = pendingPass || input.takePass();
      if (pendingMousePass === null) pendingMousePass = input.takeMousePass();
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Golden Boot Derby. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftestPage();
else if (shot) runShot(shot);
else runGame();
