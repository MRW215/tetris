// ============================================================
// App: Background, Flow, API, Responsive Sizing
// ============================================================

const API_BASE = window.location.origin;

// --- DOM refs ---
const $landing = document.getElementById('landingView');
const $game = document.getElementById('gameView');
const $playBtn = document.getElementById('playBtn');
const $boardCanvas = document.getElementById('boardCanvas');
const $nextCanvas = document.getElementById('nextCanvas');
const $score = document.getElementById('score');
const $level = document.getElementById('level');
const $lines = document.getElementById('lines');
const $pauseOverlay = document.getElementById('pauseOverlay');
const $pauseScore = document.getElementById('pauseScore');
const $gameOverModal = document.getElementById('gameOverModal');
const $leaderboardModal = document.getElementById('leaderboardModal');
const $finalScore = document.getElementById('finalScore');
const $nameInput = document.getElementById('nameInput');
const $saveScoreBtn = document.getElementById('saveScoreBtn');
const $skipBtn = document.getElementById('skipBtn');
const $saveMsg = document.getElementById('saveMsg');
const $playAgainBtn = document.getElementById('playAgainBtn');
const $lbBody = document.getElementById('lbBody');
const $liveLB = document.getElementById('liveLeaderboard');
const $bgCanvas = document.getElementById('bgCanvas');
const $landingStats = document.getElementById('landingStats');

let lastScore = 0;
let lastLines = 0;
let lastLevel = 0;

// ============================================================
// RESPONSIVE CELL SIZE
// ============================================================

function calcCellSize() {
  const w = window.innerWidth;
  if (w > 780) return 36;                        // Desktop: larger board
  return Math.min(30, Math.floor((w - 24) / 10)); // Mobile: fill width
}

// ============================================================
// BACKGROUND ANIMATION
// ============================================================

(function initBackground() {
  const ctx = $bgCanvas.getContext('2d');
  let w, h;

  function resize() {
    w = $bgCanvas.width = window.innerWidth;
    h = $bgCanvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const shapes = PIECE_NAMES.map(n => SHAPES[n][0]);
  const particles = [];

  for (let i = 0; i < 35; i++) {
    particles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      shape: shapes[Math.floor(Math.random() * shapes.length)],
      name: PIECE_NAMES[Math.floor(Math.random() * PIECE_NAMES.length)],
      size: 8 + Math.random() * 16,
      speed: 0.15 + Math.random() * 0.5,
      drift: (Math.random() - 0.5) * 0.3,
      opacity: 0.08 + Math.random() * 0.12,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.005,
    });
  }

  function drawBg() {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, Math.max(w,h)*0.7);
    grad.addColorStop(0, 'rgba(30, 20, 60, 0.3)');
    grad.addColorStop(1, 'rgba(10, 5, 20, 0.8)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const s = p.size;
      const def = PIECE_DEFS[p.name];
      for (let r = 0; r < p.shape.length; r++) {
        for (let c = 0; c < p.shape[r].length; c++) {
          if (!p.shape[r][c]) continue;
          ctx.fillStyle = def.color;
          ctx.fillRect(c * s, r * s, s - 1, s - 1);
        }
      }
      ctx.restore();

      p.y += p.speed;
      p.x += p.drift;
      p.rotation += p.rotSpeed;

      if (p.y > h + 60) { p.y = -60; p.x = Math.random() * w; }
      if (p.x > w + 60) p.x = -60;
      if (p.x < -60) p.x = w + 60;
    }

    requestAnimationFrame(drawBg);
  }

  drawBg();
})();

// ============================================================
// LANDING PAGE STATS
// ============================================================

async function loadLandingStats() {
  try {
    const res = await fetch(`${API_BASE}/api/stats`);
    const data = await res.json();
    $landingStats.textContent = `${data.players} players · ${data.games} games`;
  } catch {
    $landingStats.textContent = '';
  }
}

// ============================================================
// LIVE LEADERBOARD
// ============================================================

async function loadLiveLeaderboard() {
  try {
    const res = await fetch(`${API_BASE}/api/scores`);
    const data = await res.json();
    $liveLB.innerHTML = data.slice(0, 8).map(e => `
      <li>
        <span class="lb-mini-name" title="${esc(e.name)}">${esc(e.name)}</span>
        <span class="lb-mini-score">${e.score.toLocaleString()}</span>
      </li>
    `).join('') || '<li style="justify-content:center;color:#555;">No records yet</li>';
  } catch {
    $liveLB.innerHTML = '<li style="justify-content:center;color:#555;">Offline</li>';
  }
}

// ============================================================
// FULL LEADERBOARD MODAL
// ============================================================

async function showLeaderboardModal(highlightName) {
  try {
    const [scoresRes, statsRes] = await Promise.all([
      fetch(`${API_BASE}/api/scores`),
      fetch(`${API_BASE}/api/stats`),
    ]);
    const scores = await scoresRes.json();
    const stats = await statsRes.json();

    document.getElementById('totalPlayers').textContent = stats.players;
    document.getElementById('totalGames').textContent = stats.games;

    $lbBody.innerHTML = scores.map((e, i) => {
      let rankClass = '';
      if (i === 0) rankClass = 'top1';
      else if (i === 1) rankClass = 'top2';
      else if (i === 2) rankClass = 'top3';

      const isMe = highlightName && e.name === highlightName;
      return `
        <tr style="${isMe ? 'background:rgba(103,84,249,0.2);' : ''}">
          <td class="rank-col ${rankClass}">${i + 1}</td>
          <td class="name-col">${isMe ? '⭐ ' : ''}${esc(e.name)}</td>
          <td class="score-col">${e.score.toLocaleString()}</td>
          <td class="level-col">Lv.${e.level}</td>
        </tr>
      `;
    }).join('');

    $leaderboardModal.classList.remove('hidden');
  } catch {
    $lbBody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:24px;">Could not reach server</td></tr>';
    $leaderboardModal.classList.remove('hidden');
  }
}

// ============================================================
// GAME OVER
// ============================================================

function onGameOver(score) {
  lastScore = score;
  lastLines = game.lines;
  lastLevel = game.level;
  $finalScore.textContent = score.toLocaleString();
  $nameInput.value = '';
  $saveMsg.textContent = '';
  $saveMsg.className = 'msg';
  $gameOverModal.classList.remove('hidden');
  setTimeout(() => $nameInput.focus(), 500);
}

// ============================================================
// SAVE SCORE
// ============================================================

async function saveScore() {
  const name = $nameInput.value.trim();
  if (!name) {
    $saveMsg.textContent = 'Please enter your name';
    $saveMsg.className = 'msg error';
    return;
  }
  if (name.length > 30) {
    $saveMsg.textContent = 'Name must be 1-30 characters';
    $saveMsg.className = 'msg error';
    return;
  }

  $saveScoreBtn.disabled = true;
  $saveScoreBtn.textContent = 'Submitting...';

  try {
    const res = await fetch(`${API_BASE}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score: lastScore, lines: lastLines, level: lastLevel }),
    });
    if (!res.ok) throw new Error('Failed');
    $gameOverModal.classList.add('hidden');
    showLeaderboardModal(name);
  } catch {
    $saveMsg.textContent = 'Failed to submit. Check your connection.';
    $saveMsg.className = 'msg error';
  }

  $saveScoreBtn.disabled = false;
  $saveScoreBtn.textContent = 'Save & View Leaderboard';
}

// ============================================================
// GAME INIT
// ============================================================

const initialCell = calcCellSize();
const game = new TetrisGame($boardCanvas, $nextCanvas, initialCell);

game.onUpdate = () => {
  $score.textContent = game.score.toLocaleString();
  $level.textContent = game.level;
  $lines.textContent = game.lines;
};

game.onLineClear = (points, count) => {
  const popup = document.getElementById('scorePopup');
  const labels = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!'];
  popup.textContent = `+${points}`;
  if (count >= 3) {
    popup.textContent = `${labels[count] || ''} +${points}`;
  }
  popup.classList.remove('pop');
  void popup.offsetWidth;
  popup.classList.add('pop');
};

game.onGameOver = (score) => {
  onGameOver(score);
};

// Keyboard
document.addEventListener('keydown', (e) => {
  if ($game.classList.contains('hidden')) return;
  if (!$gameOverModal.classList.contains('hidden')) return;
  if (!$leaderboardModal.classList.contains('hidden')) return;

  if (e.key === 'ArrowLeft')       { e.preventDefault(); game.moveLeft(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); game.moveRight(); }
  else if (e.key === 'ArrowDown')  { e.preventDefault(); game.moveDown(); }
  else if (e.key === 'ArrowUp')    { e.preventDefault(); game.rotateCW(); }
  else if (e.key === ' ')          { e.preventDefault(); game.hardDrop(); }
  else if (e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    game.togglePause();
    if (game.paused) {
      $pauseScore.textContent = game.score.toLocaleString();
    }
    $pauseOverlay.classList.toggle('hidden', !game.paused);
  }
});

// Game loop
function gameLoop(timestamp) {
  game.tick(timestamp);
  requestAnimationFrame(gameLoop);
}

// ============================================================
// EVENT BINDINGS
// ============================================================

// Landing: Play button
$playBtn.addEventListener('click', () => {
  $landing.classList.add('hidden');
  $game.classList.remove('hidden');
  game.start();
  $score.textContent = '0';
  $level.textContent = '1';
  $lines.textContent = '0';
  $pauseOverlay.classList.add('hidden');
  loadLiveLeaderboard();
  window._lbInterval = setInterval(loadLiveLeaderboard, 15000);
});

// Pause: Resume button
document.getElementById('resumeBtn').addEventListener('click', () => {
  game.togglePause();
  $pauseOverlay.classList.add('hidden');
});

// Game over: Save
$saveScoreBtn.addEventListener('click', saveScore);

// Game over: name input enter key
$nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveScore();
});

// Game over: Skip
$skipBtn.addEventListener('click', () => {
  $gameOverModal.classList.add('hidden');
  showLeaderboardModal(null);
});

// Leaderboard: Play again
$playAgainBtn.addEventListener('click', () => {
  $leaderboardModal.classList.add('hidden');
  game.start();
  $score.textContent = '0';
  $level.textContent = '1';
  $lines.textContent = '0';
  $pauseOverlay.classList.add('hidden');
});

// ============================================================
// MOBILE TOUCH CONTROLS
// ============================================================

function bindTouch(id, action, repeatDelay) {
  const btn = document.getElementById(id);
  if (!btn) return;

  let interval = null;

  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    action();
    if (repeatDelay) {
      interval = setInterval(action, repeatDelay);
    }
  });

  btn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    if (interval) { clearInterval(interval); interval = null; }
  });

  btn.addEventListener('pointerleave', () => {
    if (interval) { clearInterval(interval); interval = null; }
  });

  btn.addEventListener('touchstart', (e) => e.preventDefault());
}

bindTouch('tbLeft',     () => game.moveLeft(),  60);
bindTouch('tbRight',    () => game.moveRight(), 60);
bindTouch('tbDown',     () => game.moveDown(),  40);
bindTouch('tbRotate',   () => game.rotateCW(),  null);
bindTouch('tbHardDrop', () => game.hardDrop(),  null);

// ============================================================
// RESPONSIVE RESIZE
// ============================================================

let resizeTimeout;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(() => {
    const newCell = calcCellSize();
    if (newCell !== game.cell) {
      game.resize(newCell);
    }
  }, 250);
});

// ============================================================
// STARTUP
// ============================================================

loadLandingStats();
requestAnimationFrame(gameLoop);

function esc(s) {
  const el = document.createElement('span');
  el.textContent = s;
  return el.innerHTML;
}
