// ============================================================
// Tetris Engine — dynamic cell size, line clear animation
// ============================================================

// roundRect polyfill
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    if (typeof r === 'number') r = { tl: r, tr: r, br: r, bl: r };
    this.beginPath();
    this.moveTo(x + r.tl, y);
    this.lineTo(x + w - r.tr, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r.tr);
    this.lineTo(x + w, y + h - r.br);
    this.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
    this.lineTo(x + r.bl, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r.bl);
    this.lineTo(x, y + r.tl);
    this.quadraticCurveTo(x, y, x + r.tl, y);
    this.closePath();
  };
}

const COLS = 10;
const ROWS = 20;

const PIECE_DEFS = {
  I: { color: '#00e5ff', light: '#80f0ff', dark: '#009faf' },
  O: { color: '#ffd740', light: '#ffe88a', dark: '#c7a000' },
  T: { color: '#b388ff', light: '#d1bfff', dark: '#6d3ec4' },
  S: { color: '#69f0ae', light: '#b9f6ca', dark: '#2e7d32' },
  Z: { color: '#ff5252', light: '#ff8a80', dark: '#c62828' },
  J: { color: '#448aff', light: '#82b1ff', dark: '#004ecb' },
  L: { color: '#ff9100', light: '#ffc947', dark: '#c56000' },
};

const PIECE_NAMES = Object.keys(PIECE_DEFS);

const SHAPES = {
  I: [[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]], [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]], [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]]],
  O: [[[1,1],[1,1]], [[1,1],[1,1]], [[1,1],[1,1]], [[1,1],[1,1]]],
  T: [[[0,1,0],[1,1,1],[0,0,0]], [[0,1,0],[0,1,1],[0,1,0]], [[0,0,0],[1,1,1],[0,1,0]], [[0,1,0],[1,1,0],[0,1,0]]],
  S: [[[0,1,1],[1,1,0],[0,0,0]], [[0,1,0],[0,1,1],[0,0,1]], [[0,0,0],[0,1,1],[1,1,0]], [[1,0,0],[1,1,0],[0,1,0]]],
  Z: [[[1,1,0],[0,1,1],[0,0,0]], [[0,0,1],[0,1,1],[0,1,0]], [[0,0,0],[1,1,0],[0,1,1]], [[0,1,0],[1,1,0],[1,0,0]]],
  J: [[[1,0,0],[1,1,1],[0,0,0]], [[0,1,1],[0,1,0],[0,1,0]], [[0,0,0],[1,1,1],[0,0,1]], [[0,1,0],[0,1,0],[1,1,0]]],
  L: [[[0,0,1],[1,1,1],[0,0,0]], [[0,1,0],[0,1,0],[0,1,1]], [[0,0,0],[1,1,1],[1,0,0]], [[1,1,0],[0,1,0],[0,1,0]]],
};

function createBag() {
  const arr = [...PIECE_NAMES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class TetrisGame {
  constructor(boardCanvas, nextCanvas, cellSize) {
    this.cell = cellSize || 30;

    // Set canvas dimensions
    boardCanvas.width = COLS * this.cell;
    boardCanvas.height = ROWS * this.cell;

    this.boardCtx = boardCanvas.getContext('2d');
    this.nextCtx = nextCanvas.getContext('2d');
    this.boardCanvas = boardCanvas;
    this.nextCanvas = nextCanvas;

    this.board = [];
    this.current = null;
    this.next = null;
    this.bag = [];
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.running = false;
    this.paused = false;
    this.gameOver = false;
    this.dropInterval = 800;
    this.lastDrop = 0;

    this.clearingRows = [];
    this.clearingStart = 0;
    this.clearingPoints = 0;
    this.CLEAR_DURATION = 420;

    this.onUpdate = null;
    this.onLineClear = null;
    this.onGameOver = null;

    this._initBoard();
  }

  resize(newCellSize) {
    this.cell = newCellSize;
    this.boardCanvas.width = COLS * this.cell;
    this.boardCanvas.height = ROWS * this.cell;
    this._draw();
  }

  _initBoard() {
    this.board = Array.from({length: ROWS}, () => Array(COLS).fill(null));
  }

  _nextPieceName() {
    if (this.bag.length === 0) this.bag = createBag();
    return this.bag.pop();
  }

  _createPiece(name) {
    const shape = SHAPES[name][0];
    return { name, rotation: 0, shape, row: 0, col: Math.floor((COLS - shape[0].length) / 2) };
  }

  _collides(shape, row, col) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = row + r, bc = col + c;
        if (bc < 0 || bc >= COLS || br >= ROWS) return true;
        if (br < 0) continue;
        if (this.board[br][bc]) return true;
      }
    }
    return false;
  }

  _lock() {
    const { name, shape, row, col } = this.current;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = row + r, bc = col + c;
        if (br < 0) { this._endGame(); return; }
        this.board[br][bc] = name;
      }
    }

    const fullRows = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      if (this.board[r].every(cell => cell !== null)) {
        fullRows.push(r);
      }
    }

    if (fullRows.length > 0) {
      const points = [0, 100, 300, 500, 800];
      this.clearingRows = fullRows;
      this.clearingStart = performance.now();
      this.clearingPoints = points[fullRows.length] * this.level;
    } else {
      this._spawn();
    }
  }

  _finishClear() {
    const cleared = this.clearingRows.length;
    // Remove from highest index to lowest (so indices don't shift)
    const sorted = [...this.clearingRows].sort((a, b) => b - a);
    for (const r of sorted) {
      this.board.splice(r, 1);
    }
    // Then add empty rows at top
    for (let i = 0; i < cleared; i++) {
      this.board.unshift(Array(COLS).fill(null));
    }

    this.score += this.clearingPoints;
    this.lines += cleared;
    this.level = Math.floor(this.lines / 10) + 1;
    this.dropInterval = Math.max(50, 800 - (this.level - 1) * 60);

    if (this.onLineClear) this.onLineClear(this.clearingPoints, cleared);
    if (this.onUpdate) this.onUpdate();

    this.clearingRows = [];
    this._spawn();
  }

  _spawn() {
    this.current = this._createPiece(this.next === null ? this._nextPieceName() : this.next);
    this.next = this._nextPieceName();
    if (this._collides(this.current.shape, this.current.row, this.current.col)) {
      this._endGame();
    }
  }

  _endGame() {
    this.running = false;
    this.gameOver = true;
    if (this.onGameOver) this.onGameOver(this.score);
  }

  _rotate(dir) {
    const shapes = SHAPES[this.current.name];
    const newRot = (this.current.rotation + dir + 4) % 4;
    const newShape = shapes[newRot];
    const kicks = [0, -1, 1, -2, 2];
    for (const dx of kicks) {
      if (!this._collides(newShape, this.current.row, this.current.col + dx)) {
        this.current.shape = newShape;
        this.current.rotation = newRot;
        this.current.col += dx;
        return;
      }
    }
  }

  // === Public API ===

  start() {
    this._initBoard();
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.dropInterval = 800;
    this.bag = createBag();
    this.current = null;
    this.next = null;
    this.clearingRows = [];
    this.running = true;
    this.paused = false;
    this.gameOver = false;
    this._spawn();
    this.lastDrop = performance.now();
    if (this.onUpdate) this.onUpdate();
    this._draw();
  }

  moveLeft()  { if (this.running && !this.paused && !this.clearingRows.length) this._move(0, -1); }
  moveRight() { if (this.running && !this.paused && !this.clearingRows.length) this._move(0, 1); }
  moveDown()  {
    if (this.running && !this.paused && !this.clearingRows.length) {
      this._move(1, 0);
      this.lastDrop = performance.now();
    }
  }
  rotateCW()  { if (this.running && !this.paused && !this.clearingRows.length) this._rotate(1); }
  rotateCCW() { if (this.running && !this.paused && !this.clearingRows.length) this._rotate(-1); }

  hardDrop() {
    if (!this.running || this.paused || this.clearingRows.length) return;
    while (!this._collides(this.current.shape, this.current.row + 1, this.current.col)) {
      this.current.row++;
    }
    this._lock();
    this._draw();
  }

  _move(dr, dc) {
    if (!this._collides(this.current.shape, this.current.row + dr, this.current.col + dc)) {
      this.current.row += dr;
      this.current.col += dc;
      return true;
    }
    if (dr > 0) this._lock();
    return false;
  }

  togglePause() {
    if (!this.running || this.gameOver) return;
    this.paused = !this.paused;
    if (!this.paused) this.lastDrop = performance.now();
  }

  tick(now) {
    if (!this.running || this.gameOver) return;

    if (this.clearingRows.length > 0) {
      if (now - this.clearingStart >= this.CLEAR_DURATION) {
        this._finishClear();
        this.lastDrop = now;
      }
      this._draw();
      return;
    }

    if (this.paused) { this._draw(); return; }

    if (now - this.lastDrop >= this.dropInterval) {
      this._move(1, 0);
      this.lastDrop = now;
    }
    this._draw();
  }

  // === RENDERING ===

  _draw() {
    this._drawBoard();
    this._drawNext();
  }

  _drawBoard() {
    const ctx = this.boardCtx;
    const C = this.cell;
    const w = COLS * C, h = ROWS * C;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(0, r*C); ctx.lineTo(w, r*C); ctx.stroke(); }
    for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(c*C, 0); ctx.lineTo(c*C, h); ctx.stroke(); }

    const now = performance.now();
    const isFlashing = this.clearingRows.length > 0;
    const flashSet = new Set(this.clearingRows);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!this.board[r][c]) continue;
        if (isFlashing && flashSet.has(r)) {
          const t = (now - this.clearingStart) / this.CLEAR_DURATION;
          const blink = Math.abs(Math.sin(t * Math.PI * 6));
          this._drawBlockFlash(ctx, c, r, this.board[r][c], 0.4 + blink * 0.6);
        } else {
          this._drawBlock(ctx, c, r, this.board[r][c], 1);
        }
      }
    }

    if (this.current && !this.gameOver && !isFlashing) {
      let ghostRow = this.current.row;
      while (!this._collides(this.current.shape, ghostRow + 1, this.current.col)) ghostRow++;
      for (let r = 0; r < this.current.shape.length; r++) {
        for (let c = 0; c < this.current.shape[r].length; c++) {
          if (this.current.shape[r][c]) {
            this._drawBlock(ctx, this.current.col + c, ghostRow + r, this.current.name, 0.25);
          }
        }
      }
      for (let r = 0; r < this.current.shape.length; r++) {
        for (let c = 0; c < this.current.shape[r].length; c++) {
          if (this.current.shape[r][c]) {
            this._drawBlock(ctx, this.current.col + c, this.current.row + r, this.current.name, 1);
          }
        }
      }
    }

    // Score popup on board during clear
    if (isFlashing) {
      const elapsed = now - this.clearingStart;
      const progress = elapsed / this.CLEAR_DURATION;
      const midRow = this.clearingRows[Math.floor(this.clearingRows.length / 2)];

      const comboLabels = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!'];
      const label = comboLabels[this.clearingRows.length] || '';

      ctx.textAlign = 'center';
      const alpha = 1 - progress;
      ctx.globalAlpha = alpha;
      const popY = midRow * C + C / 2 - progress * 30;

      const fontSize = Math.max(14, C * 0.7);
      ctx.font = `bold ${fontSize}px "Fredoka One","PingFang SC",sans-serif`;
      ctx.fillStyle = '#ffd740';
      ctx.fillText(label, w / 2, popY - 4);
      ctx.fillStyle = '#fff';
      ctx.fillText(`+${this.clearingPoints}`, w / 2, popY + fontSize + 4);

      ctx.globalAlpha = 1;
      ctx.textAlign = 'start';
    }
  }

  _drawBlock(ctx, col, row, pieceName, alpha) {
    const C = this.cell;
    const def = PIECE_DEFS[pieceName];
    const x = col * C, y = row * C, s = C;
    const inset = Math.max(1, s * 0.03);
    const radius = Math.max(2, s * 0.1);

    ctx.globalAlpha = alpha;

    const grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, def.light);
    grad.addColorStop(0.35, def.color);
    grad.addColorStop(1, def.dark);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(x + inset, y + inset, s - inset*2, s - inset*2, radius); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.roundRect(x + inset + 2, y + inset + 1, s - inset*2 - 4, s * 0.35, [radius, radius, 0, 0]); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + inset + 2, y + inset + s*0.3, Math.max(2, s*0.1), s*0.5);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.roundRect(x + inset + 2, y + inset + s*0.6, s - inset*2 - 4, s*0.35, [0, 0, radius, radius]); ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = Math.max(0.5, s * 0.03);
    ctx.beginPath(); ctx.roundRect(x + inset + 0.5, y + inset + 0.5, s - inset*2 - 1, s - inset*2 - 1, radius); ctx.stroke();

    ctx.globalAlpha = 1;
  }

  _drawBlockFlash(ctx, col, row, pieceName, whiteMix) {
    const C = this.cell;
    const def = PIECE_DEFS[pieceName];
    const x = col * C, y = row * C, s = C;
    const inset = Math.max(1, s * 0.03);
    const radius = Math.max(2, s * 0.1);

    const rc = parseInt(def.color.slice(1,3), 16);
    const gc = parseInt(def.color.slice(3,5), 16);
    const bc = parseInt(def.color.slice(5,7), 16);

    const mr = Math.min(255, Math.round(rc + (255 - rc) * whiteMix));
    const mg = Math.min(255, Math.round(gc + (255 - gc) * whiteMix));
    const mb = Math.min(255, Math.round(bc + (255 - bc) * whiteMix));
    const flashColor = `rgb(${mr},${mg},${mb})`;
    const lighter = `rgb(${Math.min(255,mr+40)},${Math.min(255,mg+40)},${Math.min(255,mb+40)})`;
    const darker = `rgb(${Math.max(0,mr-60)},${Math.max(0,mg-60)},${Math.max(0,mb-60)})`;

    const grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, lighter);
    grad.addColorStop(0.35, flashColor);
    grad.addColorStop(1, darker);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(x + inset, y + inset, s - inset*2, s - inset*2, radius); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.roundRect(x + inset + 2, y + inset + 1, s - inset*2 - 4, s * 0.35, [radius, radius, 0, 0]); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x + inset + 2, y + inset + s*0.3, Math.max(2, s*0.1), s*0.5);

    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.roundRect(x + inset + 0.5, y + inset + 0.5, s - inset*2 - 1, s - inset*2 - 1, radius); ctx.stroke();
  }

  _drawNext() {
    const ctx = this.nextCtx;
    const cw = this.nextCanvas.width, ch = this.nextCanvas.height;
    ctx.clearRect(0, 0, cw, ch);
    if (!this.next) return;

    const shape = SHAPES[this.next][0];
    const cs = this.cell * 0.73;
    const ox = (cw - shape[0].length * cs) / 2;
    const oy = (ch - shape.length * cs) / 2;

    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const def = PIECE_DEFS[this.next];
        const x = ox + c * cs, y = oy + r * cs;
        const grad = ctx.createLinearGradient(x, y, x + cs, y + cs);
        grad.addColorStop(0, def.light);
        grad.addColorStop(0.4, def.color);
        grad.addColorStop(1, def.dark);
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.roundRect(x + 1, y + 1, cs - 2, cs - 2, 3); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(x + 3, y + 2, cs - 6, 5);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x + 3, y + cs - 7, cs - 6, 5);
      }
    }
  }
}
