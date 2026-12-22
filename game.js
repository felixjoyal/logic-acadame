(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Logical reference layout scaled cleanly to fit any single screen
  const VIEW_W = 1280;
  const VIEW_H = 720;

  // Layout regions in logical coordinates
  const LAYOUT = {
    titleY: 58,
    playerPanel: { x: 46, y: 118, w: 280, h: 548, r: 18 },
    boardPanel: { x: 358, y: 118, w: 876, h: 548, r: 18 },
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
  }

  function computeBoardRect() {
    const lvl = LEVELS[state.levelIndex];
    const n = lvl.size;
    const panel = LAYOUT.boardPanel;
    const pad = 42;
    const availW = panel.w - pad * 2;
    const availH = panel.h - pad * 2 - 42; // reserve space for header line
    const size = Math.min(availW, availH, 420);
    const gap = n >= 5 ? 10 : 14;
    const cellSize = (size - gap * (n - 1)) / n;
    const x = panel.x + (panel.w - size) / 2;
    const y = panel.y + 52 + (panel.h - 52 - size) / 2;
    state.boardRect = { x, y, size, cellSize, gap };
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
    state.focusCell = { r, c };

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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      state.focusCell.r = (state.focusCell.r - 1 + lvl.size) % lvl.size;
      e.preventDefault();
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      state.focusCell.r = (state.focusCell.r + 1) % lvl.size;
      e.preventDefault();
    } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      state.focusCell.c = (state.focusCell.c - 1 + lvl.size) % lvl.size;
      e.preventDefault();
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      state.focusCell.c = (state.focusCell.c + 1) % lvl.size;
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
    bgGrad.addColorStop(0, "#080d1a");
    bgGrad.addColorStop(0.5, "#0b1224");
    bgGrad.addColorStop(1, "#0f0d22");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Subtle tactical grid lines
    ctx.strokeStyle = "rgba(56, 189, 248, 0.045)";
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

    const { x, y, size, cellSize, gap } = state.boardRect;

    // Subtle frame around the grid
    ctx.save();
    roundRect(x - 18, y - 18, size + 36, size + 36, 16);
    ctx.fillStyle = "rgba(6, 10, 20, 0.65)";
    ctx.fill();
    ctx.strokeStyle = state.won ? "rgba(52, 211, 153, 0.6)" : "rgba(56, 189, 248, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Update hint timer
    if (state.hintTimer > 0) {
      state.hintTimer -= dt;
      if (state.hintTimer <= 0) state.hintCell = null;
    }

    // Draw nodes
    for (let r = 0; r < lvl.size; r++) {
      for (let c = 0; c < lvl.size; c++) {
        const target = state.grid[r][c];
        state.anim[r][c] += (target - state.anim[r][c]) * Math.min(1, dt * 12);
        state.pulse[r][c] = Math.max(0, state.pulse[r][c] - dt * 2.8);

        const a = state.anim[r][c];
        const pl = state.pulse[r][c];
        const cx = x + c * (cellSize + gap);
        const cy = y + r * (cellSize + gap);

        const isHover =
          state.hoverCell && state.hoverCell.r === r && state.hoverCell.c === c;
        const isAdjHover =
          state.hoverCell &&
          Math.abs(state.hoverCell.r - r) + Math.abs(state.hoverCell.c - c) === 1;
        const isFocus = state.focusCell.r === r && state.focusCell.c === c && !state.won;
        const isHint =
          state.hintCell && state.hintCell.r === r && state.hintCell.c === c;

        ctx.save();
        // Slight scale bump on pulse
        const pad = -pl * 3;
        roundRect(cx + pad, cy + pad, cellSize - pad * 2, cellSize - pad * 2, 14);

        // Interpolated fill between dark off node and glowing cyan on node
        const offFill = `rgba(22, 33, 56, 0.92)`;
        ctx.fillStyle = offFill;
        ctx.fill();

        if (a > 0.01) {
          const grad = ctx.createRadialGradient(
            cx + cellSize * 0.35,
            cy + cellSize * 0.3,
            cellSize * 0.05,
            cx + cellSize * 0.5,
            cy + cellSize * 0.5,
            cellSize * 0.85
          );
          grad.addColorStop(0, `rgba(103, 232, 249, ${0.95 * a})`);
          grad.addColorStop(0.55, `rgba(14, 165, 233, ${0.85 * a})`);
          grad.addColorStop(1, `rgba(109, 40, 217, ${0.75 * a})`);
          ctx.fillStyle = grad;
          ctx.shadowColor = `rgba(34, 211, 238, ${0.65 * a})`;
          ctx.shadowBlur = 18 * a;
          ctx.fill();
        }

        // Border highlight
        ctx.shadowBlur = 0;
        if (isHint) {
          const blink = 0.5 + 0.5 * Math.sin(state.time * 10);
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + blink * 0.45})`;
          ctx.lineWidth = 3.5;
        } else if (isHover) {
          ctx.strokeStyle = "#f8fafc";
          ctx.lineWidth = 2.5;
        } else if (isAdjHover) {
          ctx.strokeStyle = "rgba(192, 132, 252, 0.65)";
          ctx.lineWidth = 2;
        } else if (isFocus) {
          ctx.strokeStyle = "rgba(34, 211, 238, 0.7)";
          ctx.lineWidth = 2;
        } else {
          ctx.strokeStyle =
            a > 0.5 ? "rgba(165, 243, 252, 0.7)" : "rgba(71, 85, 105, 0.45)";
          ctx.lineWidth = 1.5;
        }
        ctx.stroke();

        // Inner circuit diamond core
        const midX = cx + cellSize / 2;
        const midY = cy + cellSize / 2;
        const innerR = cellSize * (0.14 + a * 0.05);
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
    }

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
