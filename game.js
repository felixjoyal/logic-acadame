(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Tile type constants for JavaScript array-based puzzle maps
  const TILE = {
    EMPTY: ".",
    WALL: "#",
    TARGET: "T",
    BLOCK: "B",
    BLOCK_ON_TARGET: "*",
    PLAYER: "P",
    PLAYER_ON_TARGET: "+",
  };

  // Centralized theme, tile dimensions, and canvas boundary configuration
  const CONFIG = {
    view: {
      width: 1280,
      height: 720,
      margin: 24,
    },
    colors: {
      bgTop: "#080d1a",
      bgMid: "#0b1224",
      bgBottom: "#0f0d22",
      bgGridLine: "rgba(56, 189, 248, 0.045)",
      panelBg: "rgba(13, 21, 38, 0.78)",
      panelBorder: "rgba(56, 189, 248, 0.28)",
      boardBackdrop: "rgba(6, 10, 20, 0.72)",
      boardBoundary: "rgba(56, 189, 248, 0.22)",
      boardBoundaryWon: "rgba(52, 211, 153, 0.65)",
      floor: "rgba(17, 25, 44, 0.92)",
      floorBorder: "rgba(51, 65, 85, 0.35)",
      wallBase: "#24304d",
      wallTop: "#334168",
      wallBorder: "rgba(100, 116, 139, 0.55)",
      targetRing: "rgba(34, 211, 238, 0.8)",
      targetGlow: "rgba(34, 211, 238, 0.2)",
      blockOffTop: "#f59e0b",
      blockOffBottom: "#b45309",
      blockOnTop: "#34d399",
      blockOnBottom: "#059669",
    },
    tiles: {
      minSize: 40,
      maxSize: 92,
      defaultGap: 6,
      compactGap: 4,
      boardPadding: 18,
      cornerRadius: 10,
    },
  };

  const VIEW_W = CONFIG.view.width;
  const VIEW_H = CONFIG.view.height;

  const LAYOUT = {
    titleY: 58,
    playerPanel: { x: 46, y: 118, w: 280, h: 548, r: 18 },
    boardPanel: { x: 358, y: 118, w: 876, h: 548, r: 18 },
  };

  const bounds = {
    canvas: { left: 0, top: 0, right: VIEW_W, bottom: VIEW_H, width: VIEW_W, height: VIEW_H },
    board: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    grid: { x: 0, y: 0, width: 0, height: 0, cols: 7, rows: 7, tileSize: 0, gap: CONFIG.tiles.defaultGap },
  };

  // Handcrafted tile-based puzzle maps with increasing difficulty
  // Legend: # = Wall, . = Empty, T = Target, B = Block, * = Block on Target, P = Player
  const LEVELS = [
    {
      name: "Boot Sector",
      par: 4,
      map: [
        ["#", "#", "#", "#", "#", "#", "#"],
        ["#", ".", ".", ".", ".", ".", "#"],
        ["#", ".", "P", "B", "T", ".", "#"],
        ["#", ".", ".", ".", ".", ".", "#"],
        ["#", ".", ".", "B", "T", ".", "#"],
        ["#", ".", ".", ".", ".", ".", "#"],
        ["#", "#", "#", "#", "#", "#", "#"],
      ],
    },
    {
      name: "Relay Vault",
      par: 10,
      map: [
        ["#", "#", "#", "#", "#", "#", "#"],
        ["#", "T", ".", ".", ".", "T", "#"],
        ["#", ".", "B", "#", "B", ".", "#"],
        ["#", ".", ".", "P", ".", ".", "#"],
        ["#", ".", "B", "#", ".", ".", "#"],
        ["#", ".", ".", ".", "T", ".", "#"],
        ["#", "#", "#", "#", "#", "#", "#"],
      ],
    },
    {
      name: "Twin Corridors",
      par: 14,
      map: [
        ["#", "#", "#", "#", "#", "#", "#", "#"],
        ["#", ".", ".", "#", ".", ".", "T", "#"],
        ["#", ".", "B", ".", ".", "B", ".", "#"],
        ["#", ".", "P", "#", "#", ".", ".", "#"],
        ["#", ".", ".", "B", ".", ".", "T", "#"],
        ["#", ".", ".", ".", "#", "T", ".", "#"],
        ["#", "#", "#", "#", "#", "#", "#", "#"],
      ],
    },
    {
      name: "Core Chamber",
      par: 18,
      map: [
        ["#", "#", "#", "#", "#", "#", "#", "#"],
        ["#", "T", ".", ".", "#", ".", "T", "#"],
        ["#", ".", "B", ".", ".", "B", ".", "#"],
        ["#", ".", "#", "P", "B", ".", ".", "#"],
        ["#", ".", ".", ".", "#", ".", "T", "#"],
        ["#", "T", ".", "B", ".", ".", ".", "#"],
        ["#", "#", "#", "#", "#", "#", "#", "#"],
      ],
    },
    {
      name: "Crosslock Maze",
      par: 22,
      map: [
        ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
        ["#", "T", ".", "#", ".", ".", ".", "T", "#"],
        ["#", ".", "B", "#", ".", "B", "#", ".", "#"],
        ["#", ".", ".", ".", "P", ".", ".", ".", "#"],
        ["#", "#", ".", "#", "#", "#", ".", "#", "#"],
        ["#", ".", ".", "B", ".", "B", ".", ".", "#"],
        ["#", "T", ".", ".", "#", ".", ".", "T", "#"],
        ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
      ],
    },
    {
      name: "Quantum Nexus",
      par: 28,
      map: [
        ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
        ["#", "T", "T", ".", "#", ".", "T", "T", "#"],
        ["#", ".", "B", ".", ".", ".", "B", ".", "#"],
        ["#", ".", "#", "B", "P", "B", "#", ".", "#"],
        ["#", ".", ".", ".", "#", ".", ".", ".", "#"],
        ["#", ".", "B", ".", ".", ".", ".", ".", "#"],
        ["#", ".", ".", "#", "T", "#", ".", ".", "#"],
        ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
      ],
    },
  ];

  // Runtime state
  const state = {
    levelIndex: 0,
    terrain: [], // static layer: WALL, EMPTY, TARGET
    blocks: [], // dynamic layer: boolean per cell (block present)
    targets: [], // list of { r, c }
    moves: 0,
    totalMoves: 0,
    completedLevels: 0,
    elapsedTime: 0,
    score: 0,
    bestScore: 0,
    lastBreakdown: null,
    screen: "playing", // "playing" | "victory" | "gameover"
    won: false,
    paused: false,
    history: [], // stack of { playerRow, playerCol, playerDir, pushedFrom, pushedTo }
    hoverCell: null,
    player: {
      row: 0,
      col: 0,
      x: 0,
      y: 0,
      dir: "right",
      animState: "idle", // "idle" | "move" | "push" | "win"
      stateTimer: 0,
      bobPhase: 0,
    },
    hoverBtn: null,
    buttons: [],
    particles: [],
    ripples: [],
    bgDots: [],
    soundEnabled: true,
    transitionAlpha: 1,
    winOverlayAlpha: 0,
    time: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    input: {
      heldKeys: [], // stack of active direction keys (most recent wins)
      repeatTimer: 0,
      initialDelay: 0.22,
      repeatInterval: 0.12,
    },
  };

  const KEY_DIRS = {
    ArrowUp: [-1, 0],
    w: [-1, 0],
    W: [-1, 0],
    ArrowDown: [1, 0],
    s: [1, 0],
    S: [1, 0],
    ArrowLeft: [0, -1],
    a: [0, -1],
    A: [0, -1],
    ArrowRight: [0, 1],
    d: [0, 1],
    D: [0, 1],
  };

  try {
    const saved = localStorage.getItem("logic_master_best");
    if (saved) state.bestScore = parseInt(saved, 10) || 0;
    const savedSound = localStorage.getItem("logic_master_sound");
    if (savedSound !== null) state.soundEnabled = savedSound === "1";
  } catch {
    // ignore storage errors
  }

  // Lightweight Web Audio API sound effects engine (zero external assets)
  let audioCtx = null;
  function getAudioCtx() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", volume = 0.08, endFreq = null) {
    const ac = getAudioCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const SFX = {
    move: () => playTone(320, 0.06, "sine", 0.05, 420),
    push: () => playTone(165, 0.11, "triangle", 0.09, 105),
    target: () => {
      playTone(523.25, 0.12, "sine", 0.08, 659.25);
      setTimeout(() => playTone(783.99, 0.18, "sine", 0.07), 70);
    },
    bump: () => playTone(110, 0.09, "sawtooth", 0.04, 75),
    click: () => playTone(600, 0.045, "triangle", 0.04, 480),
    win: () => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => playTone(n, 0.28, "triangle", 0.09), i * 85);
      });
    },
  };

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    try {
      localStorage.setItem("logic_master_sound", state.soundEnabled ? "1" : "0");
    } catch {
      // ignore
    }
    if (state.soundEnabled) SFX.click();
  }

  for (let i = 0; i < 42; i++) {
    state.bgDots.push({
      x: Math.random() * VIEW_W,
      y: Math.random() * VIEW_H,
      r: 1 + Math.random() * 2,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 14,
      hue: Math.random() > 0.5 ? 188 : 272,
      alpha: 0.15 + Math.random() * 0.35,
    });
  }

  function restartGame() {
    state.score = 0;
    state.totalMoves = 0;
    state.completedLevels = 0;
    state.screen = "playing";
    loadLevel(0);
  }

  function loadLevel(index) {
    state.levelIndex = (index + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[state.levelIndex];
    const rows = lvl.map.length;
    const cols = lvl.map[0].length;

    state.terrain = [];
    state.blocks = [];
    state.targets = [];

    let startR = 1;
    let startC = 1;

    for (let r = 0; r < rows; r++) {
      const tRow = [];
      const bRow = [];
      for (let c = 0; c < cols; c++) {
        const ch = lvl.map[r][c];
        if (ch === TILE.WALL) {
          tRow.push(TILE.WALL);
          bRow.push(false);
        } else if (ch === TILE.TARGET) {
          tRow.push(TILE.TARGET);
          bRow.push(false);
          state.targets.push({ r, c });
        } else if (ch === TILE.BLOCK) {
          tRow.push(TILE.EMPTY);
          bRow.push(true);
        } else if (ch === TILE.BLOCK_ON_TARGET) {
          tRow.push(TILE.TARGET);
          bRow.push(true);
          state.targets.push({ r, c });
        } else if (ch === TILE.PLAYER) {
          tRow.push(TILE.EMPTY);
          bRow.push(false);
          startR = r;
          startC = c;
        } else if (ch === TILE.PLAYER_ON_TARGET) {
          tRow.push(TILE.TARGET);
          bRow.push(false);
          state.targets.push({ r, c });
          startR = r;
          startC = c;
        } else {
          tRow.push(TILE.EMPTY);
          bRow.push(false);
        }
      }
      state.terrain.push(tRow);
      state.blocks.push(bRow);
    }

    state.moves = 0;
    state.elapsedTime = 0;
    state.lastBreakdown = null;
    state.won = false;
    state.paused = false;
    state.screen = "playing";
    state.winOverlayAlpha = 0;
    state.transitionAlpha = 1;
    state.ripples = [];
    state.history = [];
    computeBoardRect();
    state.player.row = startR;
    state.player.col = startC;
    state.player.dir = "right";
    state.player.animState = "idle";
    const pos = tileCenter(startR, startC);
    state.player.x = pos.x;
    state.player.y = pos.y;
  }

  function computeBoardRect() {
    const lvl = LEVELS[state.levelIndex];
    const rows = lvl.map.length;
    const cols = lvl.map[0].length;
    const panel = LAYOUT.boardPanel;
    const pad = 44;
    const availW = panel.w - pad * 2;
    const availH = panel.h - pad * 2 - 42;
    const gap = cols >= 8 || rows >= 8 ? CONFIG.tiles.compactGap : CONFIG.tiles.defaultGap;

    const rawW = (availW - gap * (cols - 1)) / cols;
    const rawH = (availH - gap * (rows - 1)) / rows;
    const tileSize = Math.max(
      CONFIG.tiles.minSize,
      Math.min(CONFIG.tiles.maxSize, Math.min(rawW, rawH))
    );

    const gridW = tileSize * cols + gap * (cols - 1);
    const gridH = tileSize * rows + gap * (rows - 1);
    const x = panel.x + (panel.w - gridW) / 2;
    const y = panel.y + 52 + (panel.h - 52 - gridH) / 2;
    const bp = CONFIG.tiles.boardPadding;

    bounds.grid = { x, y, width: gridW, height: gridH, cols, rows, tileSize, gap };
    bounds.board = {
      left: x - bp,
      top: y - bp,
      right: x + gridW + bp,
      bottom: y + gridH + bp,
      width: gridW + bp * 2,
      height: gridH + bp * 2,
    };
  }

  function tileCenter(r, c) {
    const { x, y, tileSize, gap } = bounds.grid;
    return {
      x: x + c * (tileSize + gap) + tileSize / 2,
      y: y + r * (tileSize + gap) + tileSize / 2,
    };
  }

  function isSolved() {
    if (state.targets.length === 0) return false;
    return state.targets.every(({ r, c }) => state.blocks[r][c]);
  }

  function countLockedTargets() {
    return state.targets.reduce((acc, { r, c }) => acc + (state.blocks[r][c] ? 1 : 0), 0);
  }

  function calculateLevelScore(moves, par) {
    const base = 300;
    const diff = moves - par;
    const efficiencyBonus =
      diff <= 0 ? 400 + Math.abs(diff) * 50 : Math.max(0, 400 - diff * 25);
    const total = base + efficiencyBonus;
    const rating = diff <= 0 ? "S" : diff <= 3 ? "A" : diff <= 7 ? "B" : "C";
    return { base, efficiencyBonus, total, rating };
  }

  function spawnBurst(cx, cy, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const speed = 70 + Math.random() * 180;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.45,
        size: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }

  function isWithinBounds(r, c) {
    return r >= 0 && r < state.terrain.length && c >= 0 && c < state.terrain[0].length;
  }

  function isWallAt(r, c) {
    return !isWithinBounds(r, c) || state.terrain[r][c] === TILE.WALL;
  }

  function hasBlockAt(r, c) {
    return isWithinBounds(r, c) && state.blocks[r][c];
  }

  function isBlockedTile(r, c) {
    return isWallAt(r, c);
  }

  // Sprite-to-sprite & sprite-to-wall collision check for pushed blocks
  function canPushBlock(br, bc) {
    if (!isWithinBounds(br, bc)) return false;
    if (isWallAt(br, bc)) return false; // block-to-wall collision
    if (hasBlockAt(br, bc)) return false; // block-to-block sprite collision
    return true;
  }

  // Strategic dead-end detector: block wedged in a non-target wall corner
  function isBlockDeadlocked(r, c) {
    if (!hasBlockAt(r, c) || state.terrain[r][c] === TILE.TARGET) return false;
    const up = isWallAt(r - 1, c);
    const down = isWallAt(r + 1, c);
    const left = isWallAt(r, c - 1);
    const right = isWallAt(r, c + 1);
    return (up && left) || (up && right) || (down && left) || (down && right);
  }

  function hasAnyDeadlock() {
    for (let r = 0; r < state.blocks.length; r++) {
      for (let c = 0; c < state.blocks[r].length; c++) {
        if (isBlockDeadlocked(r, c)) return true;
      }
    }
    return false;
  }

  function triggerBump(dr, dc) {
    const p = state.player;
    p.animState = "blocked";
    p.stateTimer = 0.14;
    // Slight visual nudge toward the blocked tile; renderPlayer lerps back to tileCenter
    p.x += dc * 8;
    p.y += dr * 8;
    SFX.bump();
  }

  function pushBlock(fromR, fromC, toR, toC) {
    state.blocks[fromR][fromC] = false;
    state.blocks[toR][toC] = true;
    const pos = tileCenter(toR, toC);
    const onTarget = state.terrain[toR][toC] === TILE.TARGET;
    const color = onTarget ? "#34d399" : "#f59e0b";
    spawnBurst(pos.x, pos.y, color, onTarget ? 16 : 8);
    if (onTarget) SFX.target();
    else SFX.push();
    state.ripples.push({
      x: pos.x,
      y: pos.y,
      r: bounds.grid.tileSize * 0.2,
      maxR: bounds.grid.tileSize * 0.72,
      life: 0.38,
      maxLife: 0.38,
      color,
    });
  }

  function undoMove() {
    if (state.won || state.history.length === 0) return;
    const prev = state.history.pop();
    if (prev.pushedFrom && prev.pushedTo) {
      state.blocks[prev.pushedTo.r][prev.pushedTo.c] = false;
      state.blocks[prev.pushedFrom.r][prev.pushedFrom.c] = true;
    }
    state.player.row = prev.playerRow;
    state.player.col = prev.playerCol;
    state.player.dir = prev.playerDir;
    state.player.animState = "move";
    state.player.stateTimer = 0.16;
    state.moves = Math.max(0, state.moves - 1);
  }

  function togglePause() {
    if (state.won) return;
    state.paused = !state.paused;
    if (state.paused) state.input.heldKeys.length = 0;
  }

  function tryMove(dr, dc) {
    if (state.won || state.paused) return;
    const p = state.player;

    if (dr < 0) p.dir = "up";
    else if (dr > 0) p.dir = "down";
    else if (dc < 0) p.dir = "left";
    else if (dc > 0) p.dir = "right";

    const nr = p.row + dr;
    const nc = p.col + dc;

    // Prevent moving outside game boundaries or through wall tiles
    if (isBlockedTile(nr, nc)) {
      triggerBump(dr, dc);
      return;
    }

    const prevRow = p.row;
    const prevCol = p.col;
    const prevDir = p.dir;
    let pushedFrom = null;
    let pushedTo = null;

    // Check for movable block push (horizontal or vertical)
    if (state.blocks[nr][nc]) {
      const br = nr + dr;
      const bc = nc + dc;
      if (!canPushBlock(br, bc)) {
        triggerBump(dr, dc);
        return;
      }

      pushBlock(nr, nc, br, bc);
      pushedFrom = { r: nr, c: nc };
      pushedTo = { r: br, c: bc };
      p.animState = "push";
      p.stateTimer = 0.24;
    } else {
      p.animState = "move";
      p.stateTimer = 0.18;
      SFX.move();
    }

    state.history.push({
      playerRow: prevRow,
      playerCol: prevCol,
      playerDir: prevDir,
      pushedFrom,
      pushedTo,
    });

    p.row = nr;
    p.col = nc;
    state.moves += 1;
    state.totalMoves += 1;

    if (isSolved()) {
      state.won = true;
      state.completedLevels = Math.max(state.completedLevels, state.levelIndex + 1);
      p.animState = "win";
      p.stateTimer = 999;
      SFX.win();
      const lvl = LEVELS[state.levelIndex];
      const breakdown = calculateLevelScore(state.moves, lvl.par);
      state.lastBreakdown = breakdown;
      state.score += breakdown.total;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        try {
          localStorage.setItem("logic_master_best", String(state.bestScore));
        } catch {
          // ignore
        }
      }
      if (state.levelIndex === LEVELS.length - 1) {
        state.screen = "victory";
      }
      const bx = bounds.grid.x + bounds.grid.width / 2;
      const by = bounds.grid.y + bounds.grid.height / 2;
      spawnBurst(bx, by, "#34d399", 28);
      spawnBurst(bx, by, "#22d3ee", 24);
      return;
    }

    // Trigger game-over screen if move budget is exceeded (generous limit: par * 4 + 20)
    const lvl = LEVELS[state.levelIndex];
    const moveLimit = lvl.par * 4 + 20;
    if (state.moves >= moveLimit) {
      state.screen = "gameover";
      state.input.heldKeys.length = 0;
      SFX.bump();
    }
  }

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    state.scale = Math.min(w / VIEW_W, h / VIEW_H);
    state.offsetX = (w - VIEW_W * state.scale) / 2;
    state.offsetY = (h - VIEW_H * state.scale) / 2;
    bounds.canvas = { left: 0, top: 0, right: VIEW_W, bottom: VIEW_H, width: VIEW_W, height: VIEW_H };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state.terrain.length > 0) computeBoardRect();
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.offsetX) / state.scale,
      y: (clientY - rect.top - state.offsetY) / state.scale,
    };
  }

  function hitTestCell(lx, ly) {
    const { x, y, rows, cols, tileSize, gap } = bounds.grid;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = x + c * (tileSize + gap);
        const cy = y + r * (tileSize + gap);
        if (lx >= cx && lx <= cx + tileSize && ly >= cy && ly <= cy + tileSize) {
          return { r, c };
        }
      }
    }
    return null;
  }

  function hitTestButton(lx, ly) {
    for (const btn of state.buttons) {
      if (lx >= btn.x && lx <= btn.x + btn.w && ly >= btn.y && ly <= btn.y + btn.h) {
        return btn;
      }
    }
    return null;
  }

  function onPointerMove(e) {
    const { x, y } = toLogical(e.clientX, e.clientY);
    state.hoverCell = state.won ? null : hitTestCell(x, y);
    const btn = hitTestButton(x, y);
    state.hoverBtn = btn ? btn.id : null;
    canvas.style.cursor = btn || state.hoverCell ? "pointer" : "default";
  }

  function onPointerDown(e) {
    const { x, y } = toLogical(e.clientX, e.clientY);
    const btn = hitTestButton(x, y);
    if (btn) {
      if (btn.id !== "sound") SFX.click();
      btn.onClick();
      return;
    }
    const cell = hitTestCell(x, y);
    if (cell && !state.won && !state.paused) {
      const dr = cell.r - state.player.row;
      const dc = cell.c - state.player.col;
      if (Math.abs(dr) + Math.abs(dc) === 1) {
        tryMove(dr, dc);
      } else if (Math.abs(dr) >= Math.abs(dc) && dr !== 0) {
        tryMove(Math.sign(dr), 0);
      } else if (dc !== 0) {
        tryMove(0, Math.sign(dc));
      }
    }
  }

  function onKeyDown(e) {
    const dir = KEY_DIRS[e.key];
    if (dir) {
      e.preventDefault();
      if (!e.repeat) {
        const keys = state.input.heldKeys;
        const idx = keys.indexOf(e.key);
        if (idx !== -1) keys.splice(idx, 1);
        keys.push(e.key);
        tryMove(dir[0], dir[1]);
        state.input.repeatTimer = state.input.initialDelay;
      }
      return;
    }

    if (e.key === "Enter" || e.key === " ") {
      if (state.screen === "victory" || state.screen === "gameover") {
        restartGame();
      } else if (state.won) {
        loadLevel(state.levelIndex + 1);
      }
      e.preventDefault();
    } else if (e.key === "r" || e.key === "R") {
      loadLevel(state.levelIndex);
    } else if (e.key === "z" || e.key === "Z" || e.key === "Backspace") {
      undoMove();
      e.preventDefault();
    } else if (e.key === "m" || e.key === "M") {
      toggleSound();
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      togglePause();
    }
  }

  function onKeyUp(e) {
    const keys = state.input.heldKeys;
    const idx = keys.indexOf(e.key);
    if (idx !== -1) keys.splice(idx, 1);
  }

  function onWindowBlur() {
    state.input.heldKeys.length = 0;
  }

  function updateHeldMovement(dt) {
    if (state.won || state.paused || state.input.heldKeys.length === 0) return;
    state.input.repeatTimer -= dt;
    if (state.input.repeatTimer <= 0) {
      const key = state.input.heldKeys[state.input.heldKeys.length - 1];
      const dir = KEY_DIRS[key];
      if (dir) tryMove(dir[0], dir[1]);
      state.input.repeatTimer = state.input.repeatInterval;
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawBackground(dt) {
    ctx.save();
    const bgGrad = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    bgGrad.addColorStop(0, CONFIG.colors.bgTop);
    bgGrad.addColorStop(0.5, CONFIG.colors.bgMid);
    bgGrad.addColorStop(1, CONFIG.colors.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.strokeStyle = CONFIG.colors.bgGridLine;
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = 0; x <= VIEW_W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIEW_H);
      ctx.stroke();
    }
    for (let y = 0; y <= VIEW_H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y);
      ctx.stroke();
    }

    const g1 = ctx.createRadialGradient(220, 140, 20, 220, 140, 420);
    g1.addColorStop(0, "rgba(34, 211, 238, 0.12)");
    g1.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const g2 = ctx.createRadialGradient(1040, 580, 20, 1040, 580, 460);
    g2.addColorStop(0, "rgba(168, 85, 247, 0.14)");
    g2.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    for (const d of state.bgDots) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 0) d.x = VIEW_W;
      if (d.x > VIEW_W) d.x = 0;
      if (d.y < 0) d.y = VIEW_H;
      if (d.y > VIEW_H) d.y = 0;
      ctx.fillStyle = `hsla(${d.hue}, 90%, 68%, ${d.alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTitleBar() {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.4);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.shadowColor = `rgba(34, 211, 238, ${0.45 + pulse * 0.25})`;
    ctx.shadowBlur = 22;
    ctx.font = "800 44px 'Segoe UI', system-ui, sans-serif";
    const titleGrad = ctx.createLinearGradient(VIEW_W / 2 - 200, 0, VIEW_W / 2 + 200, 0);
    titleGrad.addColorStop(0, "#67e8f9");
    titleGrad.addColorStop(0.5, "#f8fafc");
    titleGrad.addColorStop(1, "#c084fc");
    ctx.fillStyle = titleGrad;
    ctx.fillText("LOGIC MASTER", VIEW_W / 2, LAYOUT.titleY - 4);

    ctx.shadowBlur = 0;
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.fillText(
      "PUSH ALL ENERGY BLOCKS ONTO TARGETS  •  WASD / ARROWS OR CLICK",
      VIEW_W / 2,
      LAYOUT.titleY + 30
    );

    const lineGrad = ctx.createLinearGradient(46, 0, VIEW_W - 46, 0);
    lineGrad.addColorStop(0, "rgba(34, 211, 238, 0)");
    lineGrad.addColorStop(0.5, "rgba(34, 211, 238, 0.5)");
    lineGrad.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(46, 102);
    ctx.lineTo(VIEW_W - 46, 102);
    ctx.stroke();
    ctx.restore();
  }

  function drawGlassPanel(p, accentColor = CONFIG.colors.panelBorder) {
    ctx.save();
    roundRect(p.x, p.y, p.w, p.h, p.r);
    ctx.fillStyle = CONFIG.colors.panelBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();
    ctx.restore();
  }

  function drawButton(btn) {
    const hovered = state.hoverBtn === btn.id;
    ctx.save();
    roundRect(btn.x, btn.y, btn.w, btn.h, 10);
    if (btn.primary) {
      const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x + btn.w, btn.y + btn.h);
      grad.addColorStop(0, hovered ? "#22d3ee" : "#0891b2");
      grad.addColorStop(1, hovered ? "#a855f7" : "#7e22ce");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = hovered ? "#e0f2fe" : "rgba(255,255,255,0.2)";
    } else {
      ctx.fillStyle = hovered ? "rgba(30, 41, 59, 0.95)" : "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      ctx.strokeStyle = hovered ? "rgba(34, 211, 238, 0.75)" : "rgba(100, 116, 139, 0.4)";
    }
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = "700 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = btn.primary ? "#ffffff" : hovered ? "#e0f2fe" : "#cbd5e1";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 0.5);
    ctx.restore();
  }

  function drawPlayerArea() {
    const p = LAYOUT.playerPanel;
    const lvl = LEVELS[state.levelIndex];
    drawGlassPanel(p, "rgba(34, 211, 238, 0.3)");

    ctx.save();
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#22d3ee";
    ctx.textAlign = "left";
    ctx.fillText("PLAYER AREA", p.x + 24, p.y + 34);

    // Avatar badge
    const avX = p.x + 56;
    const avY = p.y + 84;
    const avGrad = ctx.createRadialGradient(avX - 6, avY - 6, 4, avX, avY, 32);
    avGrad.addColorStop(0, "#67e8f9");
    avGrad.addColorStop(1, "#6d28d9");
    ctx.fillStyle = avGrad;
    ctx.beginPath();
    ctx.arc(avX, avY, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#0b1224";
    ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LM", avX, avY + 1);

    ctx.textAlign = "left";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Player 01", p.x + 98, p.y + 76);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Pos (${state.player.row}, ${state.player.col}) • ${state.player.dir}`, p.x + 98, p.y + 98);

    const stats = [
      { label: "LEVEL", value: `${state.levelIndex + 1} / ${LEVELS.length}`, color: "#67e8f9" },
      { label: "TIME", value: formatTime(state.elapsedTime), color: "#f8fafc" },
      { label: "MOVES", value: `${state.moves}`, color: "#c084fc" },
      { label: "SCORE", value: `${state.score}`, color: "#34d399" },
    ];

    const cardW = (p.w - 48 - 12) / 2;
    const cardH = 68;
    const startY = p.y + 138;
    stats.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = p.x + 24 + col * (cardW + 12);
      const cy = startY + row * (cardH + 12);
      roundRect(cx, cy, cardW, cardH, 12);
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(s.label, cx + 14, cy + 22);
      ctx.fillStyle = s.color;
      ctx.font = "800 22px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(s.value, cx + 14, cy + 48);
    });

    const bestY = startY + 2 * (cardH + 12) + 8;
    roundRect(p.x + 24, bestY, p.w - 48, 40, 10);
    ctx.fillStyle = "rgba(52, 211, 153, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.28)";
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("BEST SCORE", p.x + 38, bestY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = "#34d399";
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${state.bestScore}`, p.x + p.w - 38, bestY + 21);

    // Real-time Puzzle Completion Status & Game Progress Bar
    const progY = bestY + 54;
    const locked = countLockedTargets();
    const total = Math.max(1, state.targets.length);
    const pct = Math.round((locked / total) * 100);

    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("STATUS:", p.x + 24, progY);
    ctx.fillStyle = state.won ? "#34d399" : "#67e8f9";
    ctx.fillText(state.won ? "SOLVED" : "IN PROGRESS", p.x + 76, progY);

    ctx.textAlign = "right";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${locked}/${total} (${pct}%)`, p.x + p.w - 24, progY);

    const barW = p.w - 48;
    roundRect(p.x + 24, progY + 10, barW, 10, 5);
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fill();
    if (pct > 0) {
      roundRect(p.x + 24, progY + 10, Math.max(10, (barW * pct) / 100), 10, 5);
      ctx.fillStyle = state.won ? "#34d399" : "#22d3ee";
      ctx.fill();
    }

    // Reset & Controls Info
    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Reset: Press R  •  Undo: Press Z", p.x + 24, progY + 38);

    ctx.restore();

    const btnW = p.w - 48;
    const btnX = p.x + 24;
    const btnBaseY = p.y + p.h - 118;
    const buttons = [
      {
        id: "sound",
        x: VIEW_W - 278,
        y: 34,
        w: 110,
        h: 36,
        label: state.soundEnabled ? "SFX: ON" : "SFX: OFF",
        primary: false,
        onClick: toggleSound,
      },
      {
        id: "pause",
        x: VIEW_W - 156,
        y: 34,
        w: 110,
        h: 36,
        label: state.paused ? "RESUME (P)" : "PAUSE (P)",
        primary: state.paused,
        onClick: togglePause,
      },
      {
        id: "undo",
        x: btnX,
        y: btnBaseY,
        w: (btnW - 10) / 2,
        h: 42,
        label: "UNDO (Z)",
        primary: false,
        onClick: undoMove,
      },
      {
        id: "reset",
        x: btnX + (btnW - 10) / 2 + 10,
        y: btnBaseY,
        w: (btnW - 10) / 2,
        h: 42,
        label: "RESET (R)",
        primary: false,
        onClick: () => loadLevel(state.levelIndex),
      },
      {
        id: "next",
        x: btnX,
        y: btnBaseY + 52,
        w: btnW,
        h: 46,
        label:
          state.screen === "victory" || state.screen === "gameover"
            ? "RESTART GAME"
            : state.won
            ? "NEXT SECTOR  →"
            : "SKIP SECTOR  →",
        primary: true,
        onClick: () =>
          state.screen === "victory" || state.screen === "gameover"
            ? restartGame()
            : loadLevel(state.levelIndex + 1),
      },
    ];
    state.buttons = buttons;
    buttons.forEach(drawButton);
  }

  function renderBoundaries() {
    const b = bounds.board;
    ctx.save();
    roundRect(b.left, b.top, b.width, b.height, CONFIG.tiles.cornerRadius + 4);
    ctx.fillStyle = CONFIG.colors.boardBackdrop;
    ctx.fill();
    ctx.strokeStyle = state.won
      ? CONFIG.colors.boardBoundaryWon
      : CONFIG.colors.boardBoundary;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function renderTile(r, c) {
    const { x, y, tileSize, gap } = bounds.grid;
    const cx = x + c * (tileSize + gap);
    const cy = y + r * (tileSize + gap);
    const t = state.terrain[r][c];
    const hasBlock = state.blocks[r][c];
    const isHover = state.hoverCell && state.hoverCell.r === r && state.hoverCell.c === c;

    ctx.save();
    // Wall tile
    if (t === TILE.WALL) {
      roundRect(cx, cy, tileSize, tileSize, CONFIG.tiles.cornerRadius);
      const wg = ctx.createLinearGradient(cx, cy, cx, cy + tileSize);
      wg.addColorStop(0, CONFIG.colors.wallTop);
      wg.addColorStop(1, CONFIG.colors.wallBase);
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = CONFIG.colors.wallBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Inner bevel
      roundRect(cx + 6, cy + 6, tileSize - 12, tileSize - 12, 6);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Floor / Empty tile
    roundRect(cx, cy, tileSize, tileSize, CONFIG.tiles.cornerRadius);
    ctx.fillStyle = CONFIG.colors.floor;
    ctx.fill();
    ctx.strokeStyle = isHover ? "rgba(34, 211, 238, 0.65)" : CONFIG.colors.floorBorder;
    ctx.lineWidth = isHover ? 1.8 : 1;
    ctx.stroke();

    // Target socket location (empty vs. occupied visual indicators)
    if (t === TILE.TARGET) {
      const mx = cx + tileSize / 2;
      const my = cy + tileSize / 2;
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 4 + r + c);
      const tr = tileSize * (hasBlock ? 0.34 : 0.27 + pulse * 0.03);

      // Outer radial glow
      const tg = ctx.createRadialGradient(mx, my, 2, mx, my, tileSize * 0.55);
      if (hasBlock) {
        tg.addColorStop(0, "rgba(52, 211, 153, 0.45)");
        tg.addColorStop(1, "rgba(52, 211, 153, 0)");
      } else {
        tg.addColorStop(0, `rgba(34, 211, 238, ${0.22 + pulse * 0.16})`);
        tg.addColorStop(1, "rgba(34, 211, 238, 0)");
      }
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(mx, my, tileSize * 0.55, 0, Math.PI * 2);
      ctx.fill();

      // Corner bracket indicators
      const bInset = 6;
      const bLen = tileSize * 0.16;
      ctx.strokeStyle = hasBlock
        ? "rgba(52, 211, 153, 0.95)"
        : `rgba(34, 211, 238, ${0.45 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(cx + bInset, cy + bInset + bLen);
      ctx.lineTo(cx + bInset, cy + bInset);
      ctx.lineTo(cx + bInset + bLen, cy + bInset);
      // Top-right
      ctx.moveTo(cx + tileSize - bInset - bLen, cy + bInset);
      ctx.lineTo(cx + tileSize - bInset, cy + bInset);
      ctx.lineTo(cx + tileSize - bInset, cy + bInset + bLen);
      // Bottom-right
      ctx.moveTo(cx + tileSize - bInset, cy + tileSize - bInset - bLen);
      ctx.lineTo(cx + tileSize - bInset, cy + tileSize - bInset);
      ctx.lineTo(cx + tileSize - bInset - bLen, cy + tileSize - bInset);
      // Bottom-left
      ctx.moveTo(cx + bInset + bLen, cy + tileSize - bInset);
      ctx.lineTo(cx + bInset, cy + tileSize - bInset);
      ctx.lineTo(cx + bInset, cy + tileSize - bInset - bLen);
      ctx.stroke();

      // Empty target inner pulsing diamond
      if (!hasBlock) {
        ctx.strokeStyle = `rgba(103, 232, 249, ${0.6 + pulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx, my - tr);
        ctx.lineTo(mx + tr, my);
        ctx.lineTo(mx, my + tr);
        ctx.lineTo(mx - tr, my);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = `rgba(34, 211, 238, ${0.35 + pulse * 0.35})`;
        ctx.beginPath();
        ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Movable energy block
    if (hasBlock) {
      const onTarget = t === TILE.TARGET;
      const deadlocked = isBlockDeadlocked(r, c);
      const inset = tileSize * 0.1;
      const bw = tileSize - inset * 2;
      roundRect(cx + inset, cy + inset, bw, bw, 10);
      const bg = ctx.createLinearGradient(cx, cy + inset, cx, cy + inset + bw);
      bg.addColorStop(
        0,
        onTarget ? CONFIG.colors.blockOnTop : deadlocked ? "#ef4444" : CONFIG.colors.blockOffTop
      );
      bg.addColorStop(
        1,
        onTarget ? CONFIG.colors.blockOnBottom : deadlocked ? "#991b1b" : CONFIG.colors.blockOffBottom
      );
      ctx.fillStyle = bg;
      ctx.shadowColor = onTarget
        ? "rgba(52, 211, 153, 0.55)"
        : deadlocked
        ? "rgba(239, 68, 68, 0.65)"
        : "rgba(245, 158, 11, 0.4)";
      ctx.shadowBlur = onTarget || deadlocked ? 14 : 8;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = onTarget ? "#d1fae5" : deadlocked ? "#fecaca" : "#fef3c7";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Inner crate cross emblem
      const mx = cx + tileSize / 2;
      const my = cy + tileSize / 2;
      const d = bw * 0.2;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mx - d, my - d);
      ctx.lineTo(mx + d, my + d);
      ctx.moveTo(mx + d, my - d);
      ctx.lineTo(mx - d, my + d);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderGrid() {
    const { rows, cols } = bounds.grid;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        renderTile(r, c);
      }
    }
  }

  function renderPlayer(dt) {
    const p = state.player;
    const target = tileCenter(p.row, p.col);
    const lerp = Math.min(1, dt * 15);
    p.x += (target.x - p.x) * lerp;
    p.y += (target.y - p.y) * lerp;
    p.bobPhase += dt * (p.animState === "win" ? 9 : 4.2);

    if (p.animState !== "idle" && p.animState !== "win") {
      p.stateTimer -= dt;
      if (p.stateTimer <= 0) p.animState = "idle";
    }

    const { tileSize } = bounds.grid;
    const r = Math.max(12, tileSize * 0.28);
    const bob =
      p.animState === "win"
        ? -Math.abs(Math.sin(p.bobPhase)) * 7
        : Math.sin(p.bobPhase) * 2.2;
    const scaleBoost = p.animState === "push" ? 1.15 : p.animState === "move" ? 1.06 : 1;

    const dirMap = {
      up: { dx: 0, dy: -1 },
      down: { dx: 0, dy: 1 },
      left: { dx: -1, dy: 0 },
      right: { dx: 1, dy: 0 },
    };
    const { dx, dy } = dirMap[p.dir] || dirMap.right;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92, r * 0.72, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bob);
    ctx.scale(scaleBoost, scaleBoost);

    // Thruster halo
    ctx.strokeStyle =
      p.animState === "win"
        ? "rgba(52, 211, 153, 0.9)"
        : p.animState === "blocked"
        ? "rgba(248, 113, 113, 0.95)"
        : p.animState === "push"
        ? "rgba(250, 204, 21, 0.9)"
        : "rgba(34, 211, 238, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    // Drone body
    const bodyGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.05);
    bodyGrad.addColorStop(0, "#f8fafc");
    bodyGrad.addColorStop(0.55, "#38bdf8");
    bodyGrad.addColorStop(1, "#4c1d95");
    ctx.fillStyle = bodyGrad;
    ctx.shadowColor = "rgba(34, 211, 238, 0.75)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Side antennae
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.25);
    ctx.lineTo(-r * 1.28, -r * 0.6);
    ctx.moveTo(r * 0.85, -r * 0.25);
    ctx.lineTo(r * 1.28, -r * 0.6);
    ctx.stroke();

    // Visor oriented toward movement direction
    const vx = dx * r * 0.28;
    const vy = dy * r * 0.28;
    ctx.fillStyle = "#0b1224";
    ctx.beginPath();
    ctx.ellipse(vx, vy, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eye
    ctx.fillStyle = p.animState === "win" ? "#34d399" : "#22d3ee";
    ctx.beginPath();
    ctx.arc(vx + dx * r * 0.16, vy + dy * r * 0.16, r * 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPuzzleEnvironment(dt) {
    const p = LAYOUT.boardPanel;
    const lvl = LEVELS[state.levelIndex];
    drawGlassPanel(p, "rgba(168, 85, 247, 0.32)");

    ctx.save();
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#c084fc";
    ctx.textAlign = "left";
    ctx.fillText(`PUZZLE MAP  •  ${lvl.name.toUpperCase()}`, p.x + 28, p.y + 34);

    const locked = countLockedTargets();
    const total = state.targets.length;
    const deadlocked = !state.won && hasAnyDeadlock();
    ctx.textAlign = "right";
    ctx.fillStyle = deadlocked ? "#f87171" : locked === total ? "#34d399" : "#cbd5e1";
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      deadlocked
        ? "DEADLOCK DETECTED  •  Z: UNDO  /  R: RESET"
        : `TARGETS LOCKED: ${locked} / ${total}`,
      p.x + p.w - 28,
      p.y + 34
    );
    ctx.restore();

    renderBoundaries();
    renderGrid();
    renderRipples(dt);
    renderPlayer(dt);

    if (state.paused && !state.won) {
      const b = bounds.board;
      ctx.save();
      roundRect(b.left, b.top, b.width, b.height, CONFIG.tiles.cornerRadius + 4);
      ctx.fillStyle = "rgba(7, 13, 26, 0.82)";
      ctx.fill();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#67e8f9";
      ctx.font = "800 32px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("PAUSED", b.left + b.width / 2, b.top + b.height / 2 - 14);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 14px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        "Press P / ESC or click Resume to continue",
        b.left + b.width / 2,
        b.top + b.height / 2 + 22
      );
      ctx.restore();
    }

    if (state.screen === "victory" || state.screen === "gameover") {
      state.winOverlayAlpha = Math.min(1, state.winOverlayAlpha + dt * 4);
      const isVictory = state.screen === "victory";
      const b = bounds.board;
      ctx.save();
      ctx.globalAlpha = state.winOverlayAlpha;
      roundRect(b.left, b.top, b.width, b.height, CONFIG.tiles.cornerRadius + 4);
      ctx.fillStyle = "rgba(7, 13, 26, 0.9)";
      ctx.fill();
      ctx.strokeStyle = isVictory ? "rgba(52, 211, 153, 0.7)" : "rgba(248, 113, 113, 0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();

      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = isVictory ? "rgba(52, 211, 153, 0.7)" : "rgba(248, 113, 113, 0.7)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = isVictory ? "#34d399" : "#f87171";
      ctx.font = "800 38px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(isVictory ? "VICTORY!" : "GAME OVER", cx, cy - 58);

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        `Levels Completed: ${state.completedLevels} / ${LEVELS.length}`,
        cx,
        cy - 10
      );
      ctx.fillText(`Total Moves: ${state.totalMoves}`, cx, cy + 18);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`Final Score: ${state.score}`, cx, cy + 48);

      ctx.fillStyle = "#67e8f9";
      ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Press ENTER or click RESTART GAME", cx, cy + 84);
      ctx.restore();
    } else if (state.won) {
      state.winOverlayAlpha = Math.min(1, state.winOverlayAlpha + dt * 4);
      const b = bounds.board;
      ctx.save();
      ctx.globalAlpha = state.winOverlayAlpha;
      roundRect(b.left, b.top, b.width, b.height, CONFIG.tiles.cornerRadius + 4);
      ctx.fillStyle = "rgba(7, 13, 26, 0.78)";
      ctx.fill();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(52, 211, 153, 0.7)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#34d399";
      ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("SECTOR CLEARED!", b.left + b.width / 2, b.top + b.height / 2 - 22);

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        `Completed in ${state.moves} moves  •  Time ${formatTime(state.elapsedTime)}  •  Par ${lvl.par}`,
        b.left + b.width / 2,
        b.top + b.height / 2 + 16
      );
      if (state.lastBreakdown) {
        const bd = state.lastBreakdown;
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(
          `Rank ${bd.rating}  •  +${bd.total} pts (${bd.base} clear + ${bd.efficiencyBonus} efficiency)`,
          b.left + b.width / 2,
          b.top + b.height / 2 + 42
        );
      }
      ctx.fillStyle = "#67e8f9";
      ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Press ENTER or click Next Sector", b.left + b.width / 2, b.top + b.height / 2 + 70);
      ctx.restore();
    }
  }

  function renderRipples(dt) {
    ctx.save();
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const rp = state.ripples[i];
      rp.life -= dt;
      if (rp.life <= 0) {
        state.ripples.splice(i, 1);
        continue;
      }
      const t = 1 - rp.life / rp.maxLife;
      const radius = rp.r + (rp.maxR - rp.r) * t;
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.5 * (1 - t);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(dt) {
    ctx.save();
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * pt.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    state.time += dt;
    if (!state.won && !state.paused) state.elapsedTime += dt;
    updateHeldMovement(dt);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    ctx.save();
    ctx.translate(state.offsetX, state.offsetY);
    ctx.scale(state.scale, state.scale);

    drawBackground(dt);
    drawTitleBar();
    drawPlayerArea();
    drawPuzzleEnvironment(dt);
    drawParticles(dt);

    // Smooth fade-in transition between levels
    if (state.transitionAlpha > 0.01) {
      state.transitionAlpha = Math.max(0, state.transitionAlpha - dt * 3.5);
      ctx.fillStyle = `rgba(7, 11, 20, ${state.transitionAlpha})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onWindowBlur);

  resize();
  loadLevel(0);
  requestAnimationFrame(frame);
})();
