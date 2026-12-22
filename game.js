(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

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
      boardBackdrop: "rgba(6, 10, 20, 0.68)",
      boardBoundary: "rgba(56, 189, 248, 0.22)",
      boardBoundaryWon: "rgba(52, 211, 153, 0.65)",
      tileOff: "rgba(22, 33, 56, 0.92)",
      tileOffBorder: "rgba(71, 85, 105, 0.45)",
      tileOnCore: "rgba(103, 232, 249, 0.95)",
      tileOnMid: "rgba(14, 165, 233, 0.85)",
      tileOnEdge: "rgba(109, 40, 217, 0.75)",
      tileOnBorder: "rgba(165, 243, 252, 0.75)",
      tileHoverBorder: "#f8fafc",
      tileAdjBorder: "rgba(192, 132, 252, 0.7)",
      tileFocusBorder: "rgba(34, 211, 238, 0.75)",
      tileHintBorder: "rgba(250, 204, 21, 0.95)",
    },
    tiles: {
      minSize: 44,
      maxSize: 120,
      defaultGap: 14,
      compactGap: 10,
      boardPadding: 18,
      cornerRadius: 14,
    },
  };

  // Logical reference layout scaled cleanly to fit any single screen
  const VIEW_W = CONFIG.view.width;
  const VIEW_H = CONFIG.view.height;

  // Layout regions in logical coordinates
  const LAYOUT = {
    titleY: 58,
    playerPanel: { x: 46, y: 118, w: 280, h: 548, r: 18 },
    boardPanel: { x: 358, y: 118, w: 876, h: 548, r: 18 },
  };

  // Computed canvas & grid boundaries (updated responsively on resize / level load)
  const bounds = {
    canvas: { left: 0, top: 0, right: VIEW_W, bottom: VIEW_H, width: VIEW_W, height: VIEW_H },
    board: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    grid: { x: 0, y: 0, size: 0, cols: 3, rows: 3, tileSize: 0, gap: CONFIG.tiles.defaultGap },
  };

  // Handcrafted solvable levels (1 = powered ON, 0 = OFF).
  // Goal: Power ON all nodes (or align the circuit grid).
  const LEVELS = [
    {
      name: "Boot Sector",
      size: 3,
      par: 3,
      solution: [
        [0, 0],
        [2, 2],
        [1, 1],
      ],
      grid: [
        [1, 1, 0],
        [1, 0, 1],
        [0, 1, 1],
      ],
    },
    {
      name: "Relay Matrix",
      size: 4,
      par: 4,
      solution: [
        [0, 0],
        [0, 3],
        [3, 0],
        [3, 3],
      ],
      grid: [
        [0, 0, 0, 0],
        [0, 1, 1, 0],
        [0, 1, 1, 0],
        [0, 0, 0, 0],
      ],
    },
    {
      name: "Pulse Core",
      size: 4,
      par: 5,
      solution: [
        [0, 1],
        [1, 0],
        [1, 2],
        [2, 3],
        [3, 1],
      ],
      grid: [
        [1, 0, 0, 1],
        [0, 0, 0, 0],
        [1, 1, 1, 0],
        [0, 0, 1, 0],
      ],
    },
    {
      name: "Quantum Grid",
      size: 5,
      par: 5,
      solution: [
        [0, 0],
        [0, 4],
        [2, 2],
        [4, 0],
        [4, 4],
      ],
      grid: [
        [0, 0, 1, 0, 0],
        [0, 1, 0, 1, 0],
        [1, 0, 0, 0, 1],
        [0, 1, 0, 1, 0],
        [0, 0, 1, 0, 0],
      ],
    },
  ];

  // Runtime state
  const state = {
    levelIndex: 0,
    grid: [],
    anim: [], // visual glow interpolation per cell [0..1]
    pulse: [], // click ripple intensity [0..1]
    moves: 0,
    score: 0,
    bestScore: 0,
    won: false,
    hoverCell: null, // { r, c }
    focusCell: { r: 0, c: 0 },
    player: {
      row: 0,
      col: 0,
      x: 0,
      y: 0,
      dir: "right", // "up" | "down" | "left" | "right"
      animState: "idle", // "idle" | "move" | "act" | "win"
      stateTimer: 0,
      bobPhase: 0,
    },
    hintCell: null, // { r, c }
    hintTimer: 0,
    hoverBtn: null,
    buttons: [],
    particles: [],
    bgDots: [],
    time: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    boardRect: { x: 0, y: 0, size: 0, cellSize: 0, gap: 12 },
  };

  // Load best score safely
  try {
    const saved = localStorage.getItem("logic_master_best");
    if (saved) state.bestScore = parseInt(saved, 10) || 0;
  } catch {
    // ignore storage errors
  }

  // Initialize ambient background particles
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

  function cloneGrid(grid) {
    return grid.map((row) => row.slice());
  }

  function applyToggle(grid, r, c) {
    const n = grid.length;
    const dirs = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
        grid[nr][nc] = grid[nr][nc] ? 0 : 1;
      }
    }
  }

  function buildLevelGrid(lvl) {
    // Start from solved state (all 1s) and apply the solution clicks
    // so every level is mathematically guaranteed solvable.
    const g = Array.from({ length: lvl.size }, () => Array(lvl.size).fill(1));
    for (const [r, c] of lvl.solution) {
      applyToggle(g, r, c);
    }
    return g;
  }

  function loadLevel(index) {
    state.levelIndex = (index + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[state.levelIndex];
    state.grid = buildLevelGrid(lvl);
    state.anim = state.grid.map((row) => row.map((v) => v));
    state.pulse = state.grid.map((row) => row.map(() => 0));
    state.moves = 0;
    state.won = false;
    state.hintCell = null;
    state.hintTimer = 0;
    state.focusCell = { r: 0, c: 0 };
    computeBoardRect();
    syncPlayerToGrid(0, 0, true);
    state.player.animState = "idle";
    state.player.dir = "right";
  }

  function tileCenter(r, c) {
    const { x, y, tileSize, gap } = bounds.grid;
    return {
      x: x + c * (tileSize + gap) + tileSize / 2,
      y: y + r * (tileSize + gap) + tileSize / 2,
    };
  }

  function syncPlayerToGrid(r, c, snap = false) {
    const p = state.player;
    const dr = r - p.row;
    const dc = c - p.col;
    if (Math.abs(dr) > Math.abs(dc)) {
      if (dr < 0) p.dir = "up";
      else if (dr > 0) p.dir = "down";
    } else if (dc !== 0) {
      if (dc < 0) p.dir = "left";
      else if (dc > 0) p.dir = "right";
    }
    p.row = r;
    p.col = c;
    state.focusCell = { r, c };
    const target = tileCenter(r, c);
    if (snap) {
      p.x = target.x;
      p.y = target.y;
    } else if (!state.won) {
      p.animState = "move";
      p.stateTimer = 0.22;
    }
  }

  function computeBoardRect() {
    const lvl = LEVELS[state.levelIndex];
    const n = lvl.size;
    const panel = LAYOUT.boardPanel;
    const pad = 42;
    const availW = panel.w - pad * 2;
    const availH = panel.h - pad * 2 - 42; // reserve space for header line
    const gap = n >= 5 ? CONFIG.tiles.compactGap : CONFIG.tiles.defaultGap;

    // Compute responsive tile dimensions clamped within CONFIG.tiles min/max
    const maxBoard = Math.min(availW, availH, 420);
    const rawTile = (maxBoard - gap * (n - 1)) / n;
    const tileSize = Math.max(CONFIG.tiles.minSize, Math.min(CONFIG.tiles.maxSize, rawTile));
    const size = tileSize * n + gap * (n - 1);

    const x = panel.x + (panel.w - size) / 2;
    const y = panel.y + 52 + (panel.h - 52 - size) / 2;
    const bp = CONFIG.tiles.boardPadding;

    // Sync legacy boardRect and explicit boundary descriptors
    state.boardRect = { x, y, size, cellSize: tileSize, gap };
    bounds.grid = { x, y, size, cols: n, rows: n, tileSize, gap };
    bounds.board = {
      left: x - bp,
      top: y - bp,
      right: x + size + bp,
      bottom: y + size + bp,
      width: size + bp * 2,
      height: size + bp * 2,
    };
  }

  function isSolved() {
    for (let r = 0; r < state.grid.length; r++) {
      for (let c = 0; c < state.grid[r].length; c++) {
        if (state.grid[r][c] === 0) return false;
      }
    }
    return true;
  }

  function spawnBurst(cx, cy, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const speed = 70 + Math.random() * 190;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1,
        size: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }

  function handleMove(r, c) {
    if (state.won) return;
    const lvl = LEVELS[state.levelIndex];
    if (r < 0 || c < 0 || r >= lvl.size || c >= lvl.size) return;

    applyToggle(state.grid, r, c);
    state.moves += 1;
    state.hintCell = null;
    state.hintTimer = 0;
    syncPlayerToGrid(r, c, false);
    state.player.animState = "act";
    state.player.stateTimer = 0.28;

    // Ripple pulse on affected nodes
    const dirs = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    const { x, y, cellSize, gap } = state.boardRect;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < lvl.size && nc >= 0 && nc < lvl.size) {
        state.pulse[nr][nc] = 1;
      }
    }

    const cx = x + c * (cellSize + gap) + cellSize / 2;
    const cy = y + r * (cellSize + gap) + cellSize / 2;
    spawnBurst(cx, cy, state.grid[r][c] ? "#22d3ee" : "#a855f7", 10);

    if (isSolved()) {
      state.won = true;
      state.player.animState = "win";
      state.player.stateTimer = 999;
      const bonus = Math.max(100, 500 - Math.max(0, state.moves - lvl.par) * 45);
      state.score += bonus;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        try {
          localStorage.setItem("logic_master_best", String(state.bestScore));
        } catch {
          // ignore
        }
      }
      // Celebration burst across the board center
      const bx = state.boardRect.x + state.boardRect.size / 2;
      const by = state.boardRect.y + state.boardRect.size / 2;
      spawnBurst(bx, by, "#22d3ee", 28);
      spawnBurst(bx, by, "#c084fc", 24);
    }
  }

  function triggerHint() {
    if (state.won) return;
    const lvl = LEVELS[state.levelIndex];
    // Highlight one solution cell (visual guide for the player)
    const idx = state.moves % lvl.solution.length;
    const [r, c] = lvl.solution[idx];
    state.hintCell = { r, c };
    state.hintTimer = 2.6;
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
    bounds.canvas = {
      left: 0,
      top: 0,
      right: VIEW_W,
      bottom: VIEW_H,
      width: VIEW_W,
      height: VIEW_H,
    };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state.grid.length > 0) computeBoardRect();
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - state.offsetX) / state.scale;
    const y = (clientY - rect.top - state.offsetY) / state.scale;
    return { x, y };
  }

  function hitTestCell(lx, ly) {
    const lvl = LEVELS[state.levelIndex];
    const { x, y, cellSize, gap } = state.boardRect;
    for (let r = 0; r < lvl.size; r++) {
      for (let c = 0; c < lvl.size; c++) {
        const cx = x + c * (cellSize + gap);
        const cy = y + r * (cellSize + gap);
        if (lx >= cx && lx <= cx + cellSize && ly >= cy && ly <= cy + cellSize) {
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
      btn.onClick();
      return;
    }
    const cell = hitTestCell(x, y);
    if (cell) {
      handleMove(cell.r, cell.c);
    }
  }

  function onKeyDown(e) {
    const lvl = LEVELS[state.levelIndex];
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      syncPlayerToGrid((state.player.row - 1 + lvl.size) % lvl.size, state.player.col);
      e.preventDefault();
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      syncPlayerToGrid((state.player.row + 1) % lvl.size, state.player.col);
      e.preventDefault();
    } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      syncPlayerToGrid(state.player.row, (state.player.col - 1 + lvl.size) % lvl.size);
      e.preventDefault();
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      syncPlayerToGrid(state.player.row, (state.player.col + 1) % lvl.size);
      e.preventDefault();
    } else if (e.key === "Enter" || e.key === " ") {
      if (state.won) {
        loadLevel(state.levelIndex + 1);
      } else {
        handleMove(state.focusCell.r, state.focusCell.c);
      }
      e.preventDefault();
    } else if (e.key === "r" || e.key === "R") {
      loadLevel(state.levelIndex);
    } else if (e.key === "h" || e.key === "H") {
      triggerHint();
    }
  }

  // Drawing helpers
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
    // Base deep gaming navy
    const bgGrad = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    bgGrad.addColorStop(0, CONFIG.colors.bgTop);
    bgGrad.addColorStop(0.5, CONFIG.colors.bgMid);
    bgGrad.addColorStop(1, CONFIG.colors.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Subtle tactical grid lines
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

    // Soft ambient radial glows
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

    // Floating ambient nodes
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
    // Accent bar behind title
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.4);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Title glow
    ctx.shadowColor = `rgba(34, 211, 238, ${0.45 + pulse * 0.25})`;
    ctx.shadowBlur = 22;
    ctx.font = "800 44px 'Segoe UI', system-ui, sans-serif";
    const titleGrad = ctx.createLinearGradient(VIEW_W / 2 - 200, 0, VIEW_W / 2 + 200, 0);
    titleGrad.addColorStop(0, "#67e8f9");
    titleGrad.addColorStop(0.5, "#f8fafc");
    titleGrad.addColorStop(1, "#c084fc");
    ctx.fillStyle = titleGrad;
    ctx.fillText("LOGIC MASTER", VIEW_W / 2, LAYOUT.titleY - 4);

    // Subtitle
    ctx.shadowBlur = 0;
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.fillText(
      "POWER ON ALL CIRCUIT NODES  •  CLICK OR USE ARROWS + ENTER",
      VIEW_W / 2,
      LAYOUT.titleY + 30
    );

    // Divider line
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

  function drawGlassPanel(p, accentColor = "rgba(56, 189, 248, 0.28)") {
    ctx.save();
    roundRect(p.x, p.y, p.w, p.h, p.r);
    ctx.fillStyle = "rgba(13, 21, 38, 0.78)";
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
    // Section label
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

    // Stylized geometric emblem inside avatar
    ctx.fillStyle = "#0b1224";
    ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LM", avX, avY + 1);

    // Player name & rank
    ctx.textAlign = "left";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Player 01", p.x + 98, p.y + 76);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Sector ${state.levelIndex + 1} • ${lvl.name}`, p.x + 98, p.y + 98);

    // Stat cards
    const stats = [
      { label: "LEVEL", value: `${state.levelIndex + 1} / ${LEVELS.length}`, color: "#67e8f9" },
      { label: "MOVES", value: `${state.moves}`, color: "#f8fafc" },
      { label: "PAR", value: `${lvl.par}`, color: "#c084fc" },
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

    // Best Score bar
    const bestY = startY + 2 * (cardH + 12) + 8;
    roundRect(p.x + 24, bestY, p.w - 48, 44, 10);
    ctx.fillStyle = "rgba(52, 211, 153, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.28)";
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("BEST SCORE", p.x + 38, bestY + 23);
    ctx.textAlign = "right";
    ctx.fillStyle = "#34d399";
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${state.bestScore}`, p.x + p.w - 38, bestY + 23);

    // Objective note
    const objY = bestY + 72;
    ctx.textAlign = "left";
    ctx.fillStyle = "#67e8f9";
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("OBJECTIVE", p.x + 24, objY);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "400 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Clicking a node toggles it and its", p.x + 24, objY + 22);
    ctx.fillText("adjacent neighbors. Light up the", p.x + 24, objY + 40);
    ctx.fillText("entire circuit grid to clear.", p.x + 24, objY + 58);

    ctx.restore();

    // Control buttons registered for hit testing
    const btnW = p.w - 48;
    const btnX = p.x + 24;
    const btnBaseY = p.y + p.h - 134;
    const buttons = [
      {
        id: "hint",
        x: btnX,
        y: btnBaseY,
        w: (btnW - 10) / 2,
        h: 44,
        label: "HINT (H)",
        primary: false,
        onClick: triggerHint,
      },
      {
        id: "reset",
        x: btnX + (btnW - 10) / 2 + 10,
        y: btnBaseY,
        w: (btnW - 10) / 2,
        h: 44,
        label: "RESET (R)",
        primary: false,
        onClick: () => loadLevel(state.levelIndex),
      },
      {
        id: "next",
        x: btnX,
        y: btnBaseY + 56,
        w: btnW,
        h: 46,
        label: state.won ? "NEXT SECTOR  →" : "SKIP SECTOR  →",
        primary: true,
        onClick: () => loadLevel(state.levelIndex + 1),
      },
    ];
    state.buttons = buttons;
    buttons.forEach(drawButton);
  }

  function renderBoundaries() {
    const b = bounds.board;
    ctx.save();
    roundRect(b.left, b.top, b.width, b.height, CONFIG.tiles.cornerRadius + 2);
    ctx.fillStyle = CONFIG.colors.boardBackdrop;
    ctx.fill();
    ctx.strokeStyle = state.won
      ? CONFIG.colors.boardBoundaryWon
      : CONFIG.colors.boardBoundary;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function renderTile(r, c, dt) {
    const { x, y, tileSize, gap } = bounds.grid;
    const target = state.grid[r][c];
    state.anim[r][c] += (target - state.anim[r][c]) * Math.min(1, dt * 12);
    state.pulse[r][c] = Math.max(0, state.pulse[r][c] - dt * 2.8);

    const a = state.anim[r][c];
    const pl = state.pulse[r][c];
    const cx = x + c * (tileSize + gap);
    const cy = y + r * (tileSize + gap);

    const isHover =
      state.hoverCell && state.hoverCell.r === r && state.hoverCell.c === c;
    const isAdjHover =
      state.hoverCell &&
      Math.abs(state.hoverCell.r - r) + Math.abs(state.hoverCell.c - c) === 1;
    const isFocus = state.focusCell.r === r && state.focusCell.c === c && !state.won;
    const isHint =
      state.hintCell && state.hintCell.r === r && state.hintCell.c === c;

    ctx.save();
    const pad = -pl * 3;
    roundRect(
      cx + pad,
      cy + pad,
      tileSize - pad * 2,
      tileSize - pad * 2,
      CONFIG.tiles.cornerRadius
    );

    ctx.fillStyle = CONFIG.colors.tileOff;
    ctx.fill();

    if (a > 0.01) {
      const grad = ctx.createRadialGradient(
        cx + tileSize * 0.35,
        cy + tileSize * 0.3,
        tileSize * 0.05,
        cx + tileSize * 0.5,
        cy + tileSize * 0.5,
        tileSize * 0.85
      );
      grad.addColorStop(0, `rgba(103, 232, 249, ${0.95 * a})`);
      grad.addColorStop(0.55, `rgba(14, 165, 233, ${0.85 * a})`);
      grad.addColorStop(1, `rgba(109, 40, 217, ${0.75 * a})`);
      ctx.fillStyle = grad;
      ctx.shadowColor = `rgba(34, 211, 238, ${0.65 * a})`;
      ctx.shadowBlur = 18 * a;
      ctx.fill();
    }

    ctx.shadowBlur = 0;
    if (isHint) {
      const blink = 0.5 + 0.5 * Math.sin(state.time * 10);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + blink * 0.45})`;
      ctx.lineWidth = 3.5;
    } else if (isHover) {
      ctx.strokeStyle = CONFIG.colors.tileHoverBorder;
      ctx.lineWidth = 2.5;
    } else if (isAdjHover) {
      ctx.strokeStyle = CONFIG.colors.tileAdjBorder;
      ctx.lineWidth = 2;
    } else if (isFocus) {
      ctx.strokeStyle = CONFIG.colors.tileFocusBorder;
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle =
        a > 0.5 ? CONFIG.colors.tileOnBorder : CONFIG.colors.tileOffBorder;
      ctx.lineWidth = 1.5;
    }
    ctx.stroke();

    // Inner circuit diamond core
    const midX = cx + tileSize / 2;
    const midY = cy + tileSize / 2;
    const innerR = tileSize * (0.14 + a * 0.05);
    ctx.beginPath();
    ctx.moveTo(midX, midY - innerR);
    ctx.lineTo(midX + innerR, midY);
    ctx.lineTo(midX, midY + innerR);
    ctx.lineTo(midX - innerR, midY);
    ctx.closePath();
    ctx.fillStyle = a > 0.5 ? "rgba(255, 255, 255, 0.9)" : "rgba(100, 116, 139, 0.35)";
    ctx.fill();

    ctx.restore();
  }

  function renderGrid(dt) {
    const { rows, cols } = bounds.grid;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        renderTile(r, c, dt);
      }
    }
  }

  function drawPuzzleEnvironment(dt) {
    const p = LAYOUT.boardPanel;
    const lvl = LEVELS[state.levelIndex];
    drawGlassPanel(p, "rgba(168, 85, 247, 0.32)");

    // Header inside puzzle environment
    ctx.save();
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#c084fc";
    ctx.textAlign = "left";
    ctx.fillText("PUZZLE ENVIRONMENT", p.x + 28, p.y + 34);

    // Progress counter
    let litCount = 0;
    const total = lvl.size * lvl.size;
    for (let r = 0; r < lvl.size; r++) {
      for (let c = 0; c < lvl.size; c++) {
        if (state.grid[r][c] === 1) litCount++;
      }
    }
    ctx.textAlign = "right";
    ctx.fillStyle = litCount === total ? "#34d399" : "#cbd5e1";
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`NODES ONLINE: ${litCount} / ${total}`, p.x + p.w - 28, p.y + 34);
    ctx.restore();

    const { x, y, size } = bounds.grid;

    renderBoundaries();

    // Update hint timer
    if (state.hintTimer > 0) {
      state.hintTimer -= dt;
      if (state.hintTimer <= 0) state.hintCell = null;
    }

    renderGrid(dt);
    renderPlayer(dt);

    // Win overlay inside the puzzle panel
    if (state.won) {
      ctx.save();
      roundRect(x - 18, y - 18, size + 36, size + 36, 16);
      ctx.fillStyle = "rgba(7, 13, 26, 0.76)";
      ctx.fill();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(52, 211, 153, 0.7)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#34d399";
      ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("SECTOR CLEARED!", x + size / 2, y + size / 2 - 22);

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        `Completed in ${state.moves} moves  •  Par ${lvl.par}`,
        x + size / 2,
        y + size / 2 + 18
      );
      ctx.fillStyle = "#67e8f9";
      ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Press ENTER or click Next Sector", x + size / 2, y + size / 2 + 48);
      ctx.restore();
    }
  }

  function renderPlayer(dt) {
    const p = state.player;
    const target = tileCenter(p.row, p.col);
    const lerp = Math.min(1, dt * 14);
    p.x += (target.x - p.x) * lerp;
    p.y += (target.y - p.y) * lerp;
    p.bobPhase += dt * (p.animState === "win" ? 9 : 4.2);

    if (p.animState !== "idle" && p.animState !== "win") {
      p.stateTimer -= dt;
      if (p.stateTimer <= 0) {
        p.animState = "idle";
      }
    }

    const { tileSize } = bounds.grid;
    const r = Math.max(12, tileSize * 0.22);
    const bob =
      p.animState === "win"
        ? -Math.abs(Math.sin(p.bobPhase)) * 7
        : Math.sin(p.bobPhase) * 2.5;
    const scaleBoost = p.animState === "act" ? 1.18 : p.animState === "move" ? 1.07 : 1;

    // Direction vector for visor & thruster
    const dirMap = {
      up: { dx: 0, dy: -1 },
      down: { dx: 0, dy: 1 },
      left: { dx: -1, dy: 0 },
      right: { dx: 1, dy: 0 },
    };
    const { dx, dy } = dirMap[p.dir] || dirMap.right;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Grounded hover shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.95, r * 0.72, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bob);
    ctx.scale(scaleBoost, scaleBoost);

    // Outer thruster halo
    ctx.strokeStyle =
      p.animState === "win"
        ? "rgba(52, 211, 153, 0.85)"
        : p.animState === "act"
        ? "rgba(250, 204, 21, 0.9)"
        : "rgba(34, 211, 238, 0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    // Main drone chassis (rounded diamond/hex silhouette)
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

    // Side antennae / fins
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.25);
    ctx.lineTo(-r * 1.28, -r * 0.6);
    ctx.moveTo(r * 0.85, -r * 0.25);
    ctx.lineTo(r * 1.28, -r * 0.6);
    ctx.stroke();

    // Dark visor plate oriented toward movement direction
    const vx = dx * r * 0.28;
    const vy = dy * r * 0.28;
    ctx.fillStyle = "#0b1224";
    ctx.beginPath();
    ctx.ellipse(vx, vy, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eye core inside visor
    ctx.fillStyle = p.animState === "win" ? "#34d399" : "#22d3ee";
    ctx.beginPath();
    ctx.arc(vx + dx * r * 0.16, vy + dy * r * 0.16, r * 0.16, 0, Math.PI * 2);
    ctx.fill();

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

    // Clear full physical viewport
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    // Scale into logical 1280x720 single-screen coordinate space
    ctx.save();
    ctx.translate(state.offsetX, state.offsetY);
    ctx.scale(state.scale, state.scale);

    drawBackground(dt);
    drawTitleBar();
    drawPlayerArea();
    drawPuzzleEnvironment(dt);
    drawParticles(dt);

    ctx.restore();

    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("keydown", onKeyDown);

  resize();
  loadLevel(0);
  requestAnimationFrame(frame);
})();
