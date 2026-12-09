/**
 * Engine arcade estilo Mario — Dê o Start na sua Carreira (Unifeso)
 */
(function (global) {
  const TILE = 40;
  const GRAVITY = 0.55;
  const JUMP = -12.4;
  const MOVE = 4.2;
  const FRICTION = 0.82;

  // Mapa ~280 tiles (~1 min de percurso com combate/plataformas)
  // # chão, ? mistério, ^ espinho, E inimigo, B boss, F bandeira, P/H/A marcadores
  function buildLevel(themeId) {
    const W = 280;
    const H = 15;
    const g = H - 2;
    const rows = Array.from({ length: H }, () => Array(W).fill("."));

    function put(r, c, ch) {
      if (r >= 0 && r < H && c >= 0 && c < W) rows[r][c] = ch;
    }
    function fillGround(c0, c1) {
      for (let c = c0; c < c1; c++) {
        put(g, c, "#");
        put(g + 1, c, "#");
      }
    }
    function plat(r, c, len) {
      for (let i = 0; i < len; i++) put(r, c + i, "#");
    }

    fillGround(0, W);

    // Fossos ao longo da fase (exceto arena do boss)
    const pits = [
      [48, 51],
      [92, 95],
      [138, 142],
      [185, 188],
      [220, 223],
    ];
    pits.forEach(([a, b]) => {
      for (let c = a; c < b; c++) {
        put(g, c, ".");
        put(g + 1, c, ".");
      }
    });

    // Plataformas elevadas
    // Alturas alcançáveis com pulo duplo (máx. g-5)
    const plats = [
      [g - 3, 12, 4],
      [g - 4, 28, 4],
      [g - 3, 40, 3],
      [g - 4, 58, 5],
      [g - 5, 72, 3],
      [g - 3, 85, 4],
      [g - 4, 105, 4],
      [g - 3, 118, 5],
      [g - 5, 132, 3],
      [g - 4, 150, 4],
      [g - 3, 165, 5],
      [g - 4, 178, 3],
      [g - 4, 198, 5],
      [g - 5, 210, 3],
      [g - 3, 230, 4],
    ];
    plats.forEach(([r, c, len]) => plat(r, c, len));

    // Blocos mistério (altura alcançável)
    [18, 35, 64, 88, 112, 145, 170, 195, 215, 238].forEach((c, i) => {
      put(g - (i % 2 === 0 ? 4 : 5), c, "?");
    });

    // Espinhos
    [22, 67, 110, 160, 205, 235].forEach((c) => put(g - 1, c, "^"));

    // Inimigos espalhados (~1 min de combate)
    const enemyCols = [
      20, 34, 45, 56, 70, 82, 98, 108, 125, 135, 148, 158, 172, 182, 196, 208, 218, 232, 242,
    ];
    enemyCols.forEach((c) => put(g - 1, c, "E"));
    // Alguns no ar / plataforma
    put(g - 4, 30, "E");
    put(g - 5, 74, "E");
    put(g - 4, 120, "E");
    put(g - 4, 168, "E");
    put(g - 4, 200, "E");

    // Variações por tema (marcadores / densidade)
    if (themeId === "saude") {
      put(g - 5, 55, "H");
      put(g - 5, 155, "H");
    }
    if (themeId === "humanas") {
      put(g - 5, 60, "A");
      put(g - 5, 160, "A");
    }
    if (themeId === "ead") {
      put(g - 5, 50, "P");
      put(g - 5, 100, "P");
      put(g - 5, 175, "P");
    }
    if (themeId === "tech") {
      put(g - 1, 76, "E");
      put(g - 1, 190, "E");
      plat(g - 5, 95, 3);
      plat(g - 5, 188, 3);
    }

    // Arena do boss (últimos ~28 tiles limpos + boss + bandeira)
    const arenaStart = W - 28;
    for (let c = arenaStart; c < W; c++) {
      put(g, c, "#");
      put(g + 1, c, "#");
      for (let r = 0; r < g; r++) {
        if (rows[r][c] === "E" || rows[r][c] === "^" || rows[r][c] === "?") {
          put(r, c, ".");
        }
      }
    }
    plat(g - 4, arenaStart + 4, 3);
    plat(g - 4, arenaStart + 18, 3);
    put(g - 1, arenaStart + 12, "B");
    put(g - 1, W - 6, "F");

    return rows.map((r) => r.join(""));
  }

  function Game(canvas, playerData, theme) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.playerData = playerData;
    this.theme = theme;
    this.heroId = playerData.hero === "girl" ? "girl" : "boy";
    this.skin =
      playerData.pele === "pardo" || playerData.pele === "negro"
        ? playerData.pele
        : "branco";
    this.keys = Object.create(null);
    this.pad = { left: false, right: false, jump: false, attack: false };
    this._padPauseHeld = false;
    this._gamepadConnected = false;
    this.paused = false;
    this.ended = false;
    this.won = false;
    this.score = 0;
    this.maxEnergy = 4;
    this.energy = 4;
    this.lives = 4; // espelha energia (HUD)
    this.items = 0;
    this.eventTimer = 0;
    this.eventText = "";
    this.cameraX = 0;
    this.frame = 0;
    this.invuln = 0;
    this.godMode = false;
    this.shieldTimer = 0;
    this.powerups = [];
    this.attackCooldown = 0;
    this.particles = [];
    this.fireworks = [];
    this.winFx = 0;
    this._winResult = null;
    this.projectiles = [];
    this.bgImg = null;
    this.enemySprites = Object.create(null);
    this.itemVitamina = null;
    this.shotSprite = null;
    this.flagSprite = null;
    this.onHud = null;
    this.onEnd = null;
    this._raf = null;
    this._boundLoop = this.loop.bind(this);
    this.loadThemeBackground();
    this.loadEnemySprites();
    this.loadItemVitamina();
    this.loadShotSprite();
    this.loadHazardSprite();
    this.loadFlagSprite();
    this.resetLevel();
  }

  Game.prototype.loadThemeBackground = function () {
    const src = this.theme && this.theme.bgImage;
    this.bgImg = null;
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      this.bgImg = img;
    };
    img.src = src + (src.indexOf("?") >= 0 ? "&" : "?") + "v=12";
  };

  Game.prototype.loadEnemySprites = function () {
    this.enemySprites = Object.create(null);
    const list = ((this.theme && this.theme.enemies) || []).slice();
    if (this.theme && this.theme.boss) list.push(this.theme.boss);
    list.forEach((en) => {
      if (!en.sprite) return;
      const img = new Image();
      img.onload = () => {
        this.enemySprites[en.name] = img;
      };
          img.src = en.sprite + (en.sprite.indexOf("?") >= 0 ? "&" : "?") + "v=13";
    });
  };

  Game.prototype.loadItemVitamina = function () {
    const img = new Image();
    img.onload = () => {
      this.itemVitamina = img;
    };
    img.src = "assets/items/diploma.png?v=2";
  };

  Game.prototype.loadShotSprite = function () {
    const img = new Image();
    img.onload = () => {
      this.shotSprite = img;
    };
    img.src = "assets/items/tiro.png?v=2";
  };

  Game.prototype.loadHazardSprite = function () {
    const img = new Image();
    img.onload = () => {
      this.hazardSprite = img;
      // Spritesheet do fogo animado (GIF convertido)
      this.hazardSheetCols = 9;
      this.hazardSheetRows = 1;
    };
    img.src = "assets/obstacles/espinhos-sheet.png?v=2";
  };

  Game.prototype.loadFlagSprite = function () {
    const img = new Image();
    img.onload = () => {
      this.flagSprite = img;
    };
    img.src = "assets/estandarte-vitoria.png?v=1";
  };

  /**
   * Fundo contínuo dentro do canvas do jogo:
   * - cobre 100% da tela (cover)
   * - tile horizontal sem buracos
   * - leve transparência sem perder nitidez da arte
   */
  Game.prototype.getUiBands = function (H) {
    const groundTop = (this.mapH - 2) * TILE;
    // Tarja verde Feso abaixo do chão (mesma cor do título)
    const footH = 44;
    const groundBottom = groundTop + TILE;
    // Sobe o mundo para o chão ficar acima da tarja de controles
    const shiftY = H - footH - groundBottom;
    const footY = H - footH;
    const viewH = footY;
    return { headH: 0, footH, footY, groundTop, groundBottom, shiftY, viewH };
  };

  Game.prototype.drawContinuousBackground = function (ctx, W, H, cam) {
    const img = this.bgImg;
    const t = this.theme;
    const bands = this.getUiBands(H);
    this._uiBands = bands;
    const shiftY = bands.shiftY;
    const groundScreen = bands.groundTop + shiftY;

    // Céu só na área de jogo (acima do chão)
    ctx.fillStyle = "#6EC8F0";
    ctx.fillRect(0, 0, W, bands.viewH);

    if (img && img.complete && img.naturalWidth) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      // Preenche toda a área até o chão verde (cover + base no chão)
      const targetH = Math.max(1, groundScreen);
      const scale = Math.max(W / iw, targetH / ih);
      const drawW = Math.ceil(iw * scale);
      const drawH = Math.ceil(ih * scale);
      const y = Math.floor(groundScreen - drawH);

      const parallax = t.bgParallax != null ? t.bgParallax : 0.85;
      const alpha = t.bgAlpha != null ? t.bgAlpha : 1;
      const step = drawW;
      const scroll = cam * parallax;
      const startX = -(((scroll % step) + step) % step);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, bands.viewH);
      ctx.clip();

      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = true;
      for (let x = Math.floor(startX) - 1; x < W + drawW; x += step) {
        ctx.drawImage(img, 0, 0, iw, ih, x, y, drawW, drawH);
      }
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
      ctx.restore();
    }

    // Tarja verde Feso (igual ao título) — controles abaixo do chão
    ctx.fillStyle = "#007864";
    ctx.fillRect(0, bands.footY, W, bands.footH);
  };

  Game.prototype.resetLevel = function () {
    this.map = buildLevel(this.theme.id);
    this.mapH = this.map.length;
    this.mapW = this.map[0].length;
    this.worldW = this.mapW * TILE;
    this.worldH = this.mapH * TILE;
    this.platforms = [];
    this.enemies = [];
    this.collectibles = [];
    this.hazards = [];
    this.lavaPits = [];
    this.flag = null;
    this.boss = null;
    this.bossDefeated = false;
    this._bossAnnounced = false;
    this._bossCountdownStarted = false;
    this.bossCountdown = 0;
    this.markers = [];
    this.projectiles = [];
    this.powerups = [];
    this.parseMap();
    this.player = {
      x: 80,
      y: 160,
      w: 40,
      h: 52,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
      attacking: 0,
      anim: 0,
      shootFrame: 0,
      state: "idle",
      jumpsLeft: 2,
    };
    this._jumpHeld = false;
    this.cameraX = 0;
    this.ended = false;
    this.won = false;
    this.winFx = 0;
    this._winResult = null;
    this.fireworks = [];
    this.invuln = 0;
    this.shieldTimer = 0;
    this.maxEnergy = 4;
    this.energy = 4;
    this.lives = 4;
    this.eventTimer = 180;
    this.eventText = this.theme.story;
    this.emitHud();
  };

  Game.prototype.parseMap = function () {
    const enemyPool = this.theme.enemies;
    const itemPool = this.theme.collectibles;
    let enemyIdx = 0;
    let itemIdx = 0;

    for (let r = 0; r < this.mapH; r++) {
      for (let c = 0; c < this.mapW; c++) {
        const ch = this.map[r][c];
        const x = c * TILE;
        const y = r * TILE;
        if (ch === "#" || ch === "=") {
          this.platforms.push({ x, y, w: TILE, h: TILE, solid: true, type: "ground" });
        } else if (ch === ".") {
          // empty
        } else if (ch === "?") {
          this.platforms.push({ x, y, w: TILE, h: TILE, solid: true, type: "mystery", hit: false });
        } else if (ch === "^") {
          // Faixa de fogo animado (GIF → sheet)
          const hw = 96;
          const hh = 40;
          this.hazards.push({
            x: x + (TILE - hw) / 2,
            y: y + TILE - hh + 4,
            w: hw,
            h: hh,
          });
        } else if (ch === "E") {
          const proto = enemyPool[enemyIdx % enemyPool.length];
          enemyIdx++;
          const dir = proto.preferLeft ? -1 : Math.random() > 0.5 ? 1 : -1;
          const groundY = (this.mapH - 2) * TILE;
          // Medo: faixa de voo do chão até acima das plataformas (g-5)
          const flyMax = groundY - proto.h - 6;
          const flyMin = groundY - TILE * 5.5 - proto.h;
          const baseY = proto.fly ? (flyMin + flyMax) / 2 : y + (TILE - proto.h);
          this.enemies.push({
            ...proto,
            x: x + 4,
            y: baseY,
            homeY: baseY,
            flyMin: flyMin,
            flyMax: flyMax,
            vx: proto.speed * dir,
            vy: 0,
            zigPhase: Math.random() * Math.PI * 2,
            facing: dir,
            anim: Math.random() * 6,
            alive: true,
            flash: 0,
            isBoss: false,
          });
        } else if (ch === "B") {
          const proto = this.theme.boss || enemyPool[enemyPool.length - 1];
          const bw = proto.w || 100;
          const bh = proto.h || 100;
          const bossVx = (proto.speed || 1.2) * (Math.random() > 0.5 ? 1 : -1);
          const boss = {
            ...proto,
            w: bw,
            h: bh,
            maxHp: proto.hp || 14,
            hp: proto.hp || 14,
            x: x + 4,
            y: y + (TILE - bh),
            vx: 0,
            _vxReady: bossVx,
            facing: Math.sign(bossVx) || 1,
            anim: 0,
            alive: true,
            active: false,
            flash: 0,
            isBoss: true,
            shootCd: 40,
            shootInterval: proto.shootInterval || 70,
            points: proto.points || 1500,
          };
          this.enemies.push(boss);
          this.boss = boss;
        } else if (ch === "F") {
          const fw = 168;
          const fh = Math.round(fw * (682 / 1024));
          // Base do estandarte no topo do chão (tile abaixo de F)
          this.flag = {
            x: x - fw * 0.35,
            y: y + TILE - fh + 2,
            w: fw,
            h: fh,
            locked: true,
          };
        } else if (ch === "P" || ch === "H" || ch === "A") {
          this.markers.push({ x, y, kind: ch });
          const item = itemPool[itemIdx % itemPool.length];
          itemIdx++;
          this.collectibles.push({
            ...item,
            x: x + 4,
            y: y + 4,
            w: 32,
            h: 32,
            taken: false,
            bob: Math.random() * Math.PI * 2,
            pickable: true,
          });
        }
      }
    }

    // Fossos = lava (espaço azul da queda)
    this.lavaPits = [];
    const gRow = this.mapH - 2;
    const bRow = this.mapH - 1;
    let col = 0;
    while (col < this.mapW) {
      if (this.map[gRow][col] === "." && this.map[bRow][col] === ".") {
        const start = col;
        while (
          col < this.mapW &&
          this.map[gRow][col] === "." &&
          this.map[bRow][col] === "."
        ) {
          col++;
        }
        this.lavaPits.push({
          x: start * TILE,
          y: gRow * TILE,
          w: (col - start) * TILE,
          h: TILE * 2,
        });
      } else {
        col++;
      }
    }

    // Diplomas altos só perto de plataformas andáveis (acima delas)
    this.placeDiplomasNearPlatforms(itemPool);
  };

  Game.prototype.placeDiplomasNearPlatforms = function (itemPool) {
    const groundY = this.worldH - TILE * 2;
    // Plataformas elevadas (não são o chão contínuo)
    const walkPlats = this.platforms.filter(function (pl) {
      if (pl.type === "mystery") return false;
      if (pl.y >= groundY - 4) return false;
      return pl.w >= TILE && pl.h >= TILE;
    });

    // Agrupa tiles vizinhos da mesma altura em segmentos contínuos
    const byRow = Object.create(null);
    walkPlats.forEach(function (pl) {
      const key = String(pl.y);
      if (!byRow[key]) byRow[key] = [];
      byRow[key].push(pl);
    });

    const segments = [];
    Object.keys(byRow).forEach(function (key) {
      const row = byRow[key].slice().sort(function (a, b) {
        return a.x - b.x;
      });
      let start = row[0];
      let end = row[0];
      for (let i = 1; i < row.length; i++) {
        if (row[i].x <= end.x + end.w + 2) {
          end = row[i];
        } else {
          segments.push({
            x: start.x,
            y: start.y,
            w: end.x + end.w - start.x,
          });
          start = row[i];
          end = row[i];
        }
      }
      segments.push({
        x: start.x,
        y: start.y,
        w: end.x + end.w - start.x,
      });
    });

    let n = 0;
    const self = this;
    segments.forEach(function (seg, si) {
      // 1–2 diplomas por plataforma, flutuando logo acima (alcançável andando/pulando)
      const count = seg.w >= TILE * 4 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const t = count === 1 ? 0.5 : (k + 1) / (count + 1);
        const cx = seg.x + seg.w * t - 16;
        const cy = seg.y - 40 - (si % 2) * 6;
        if (cx < 40 || cx > self.worldW - 1200) continue;
        if (self.overlapsSolid(cx, cy, 32, 32)) continue;
        const item = itemPool[n % itemPool.length];
        n++;
        self.collectibles.push({
          ...item,
          x: cx,
          y: cy,
          w: 32,
          h: 32,
          taken: false,
          bob: n * 0.7,
          pickable: true,
        });
      }
    });

    // Alguns no chão no começo (baixos, fáceis de pegar) — não altos no vazio
    const startLow = [
      { x: 120, y: groundY - 48 },
      { x: 200, y: groundY - 48 },
      { x: 280, y: groundY - 48 },
    ];
    startLow.forEach(function (pos, i) {
      if (self.overlapsSolid(pos.x, pos.y, 32, 32)) return;
      const item = itemPool[(n + i) % itemPool.length];
      self.collectibles.push({
        ...item,
        x: pos.x,
        y: pos.y,
        w: 32,
        h: 32,
        taken: false,
        bob: i,
        pickable: true,
      });
    });
  };

  Game.prototype.overlapsSolid = function (x, y, w, h) {
    return this.platforms.some(
      (p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y
    );
  };

  Game.prototype.setKey = function (key, down) {
    const k = key.length === 1 ? key.toLowerCase() : key;
    this.keys[k] = down;
    if (k === "ArrowLeft" || k === "a") this.keys.left = down;
    if (k === "ArrowRight" || k === "d") this.keys.right = down;
    if (k === "ArrowUp" || k === "w" || k === " " || k === "Space") this.keys.jump = down;
    if (k === "z" || k === "Z" || k === "x" || k === "Control") this.keys.attack = down;
  };

  /** Joystick / gamepad (API padrão: Xbox, DualSense via Chromium, etc.) */
  Game.prototype.pollGamepad = function () {
    const pad = this.pad;
    pad.left = pad.right = pad.jump = pad.attack = false;
    if (!navigator.getGamepads) return;

    const pads = navigator.getGamepads();
    let gp = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]) {
        gp = pads[i];
        break;
      }
    }
    if (!gp) {
      this._padPauseHeld = false;
      return;
    }

    if (!this._gamepadConnected) {
      this._gamepadConnected = true;
      this.eventText = "JOYSTICK CONECTADO!";
      this.eventTimer = 100;
    }

    const btns = gp.buttons || [];
    const axes = gp.axes || [];
    const pressed = (i) => !!(btns[i] && (btns[i].pressed || btns[i].value > 0.45));
    const axisX = axes[0] != null ? axes[0] : 0;
    const dead = 0.32;

    if (axisX < -dead || pressed(14)) pad.left = true;
    if (axisX > dead || pressed(15)) pad.right = true;
    // A / Cross / South = pulo; também eixo cima / D-pad up
    if (pressed(0) || pressed(12) || (axes[1] != null && axes[1] < -0.55)) {
      pad.jump = true;
    }
    // B / X / East / West = atacar
    if (pressed(1) || pressed(2) || pressed(5) || pressed(7)) {
      pad.attack = true;
    }

    // Start / Options = pausa (borda de subida)
    const pauseNow = pressed(9) || pressed(8);
    if (pauseNow && !this._padPauseHeld && !this.ended && this.onPauseRequest) {
      this.onPauseRequest();
    }
    this._padPauseHeld = pauseNow;
  };

  Game.prototype.readInput = function () {
    this.pollGamepad();
    // Touch já escreve em this.keys; teclado + joystick se combinam
    return {
      left: !!(this.keys.left || this.pad.left),
      right: !!(this.keys.right || this.pad.right),
      jump: !!(this.keys.jump || this.pad.jump),
      attack: !!(this.keys.attack || this.pad.attack),
    };
  };

  function wantsTouchPads() {
    try {
      if (window.matchMedia("(pointer: coarse)").matches) return true;
    } catch (_) {}
    return "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;
  }

  Game.prototype.touchLayout = function () {
    const W = this.canvas.width;
    const H = this.canvas.height;
    return {
      stick: { x: 118, y: H - 92, r: 62 },
      jump: { x: W - 82, y: H - 82, r: 46 },
      attack: { x: W - 178, y: H - 108, r: 38 },
    };
  };

  Game.prototype.canvasPointerPos = function (e) {
    const rect = this.canvas.getBoundingClientRect();
    const rw = rect.width || 1;
    const rh = rect.height || 1;
    return {
      x: ((e.clientX - rect.left) / rw) * this.canvas.width,
      y: ((e.clientY - rect.top) / rh) * this.canvas.height,
    };
  };

  Game.prototype.hitTouchRole = function (x, y) {
    const L = this.touchLayout();
    const dJump = Math.hypot(x - L.jump.x, y - L.jump.y);
    if (dJump <= L.jump.r + 8) return "jump";
    const dAtk = Math.hypot(x - L.attack.x, y - L.attack.y);
    if (dAtk <= L.attack.r + 8) return "attack";
    // Zona esquerda = analógico (andar)
    if (x < this.canvas.width * 0.46 && y > this.canvas.height * 0.35) return "move";
    return null;
  };

  Game.prototype.syncTouchKeys = function () {
    if (!this.touchPads) return;
    let left = false;
    let right = false;
    let jump = false;
    let attack = false;
    this._ptrs.forEach((p) => {
      if (p.role === "move") {
        if (p.dx < -12) left = true;
        if (p.dx > 12) right = true;
      } else if (p.role === "jump") jump = true;
      else if (p.role === "attack") attack = true;
    });
    this.keys.left = left;
    this.keys.right = right;
    this.keys.jump = jump;
    this.keys.attack = attack;
  };

  Game.prototype.bindTouchControls = function () {
    this.unbindTouchControls();
    this.touchPads = wantsTouchPads();
    this._ptrs = new Map();
    if (!this.touchPads) return;

    const canvas = this.canvas;
    const self = this;

    this._onPtrDown = function (e) {
      if (self.paused || self.ended) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const pos = self.canvasPointerPos(e);
      const role = self.hitTouchRole(pos.x, pos.y);
      if (!role) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      const L = self.touchLayout();
      const entry = { role: role, dx: 0, dy: 0 };
      if (role === "move") {
        entry.dx = pos.x - L.stick.x;
        entry.dy = pos.y - L.stick.y;
      }
      self._ptrs.set(e.pointerId, entry);
      self.syncTouchKeys();
    };

    this._onPtrMove = function (e) {
      const p = self._ptrs.get(e.pointerId);
      if (!p || p.role !== "move") return;
      e.preventDefault();
      const pos = self.canvasPointerPos(e);
      const L = self.touchLayout();
      p.dx = pos.x - L.stick.x;
      p.dy = pos.y - L.stick.y;
      self.syncTouchKeys();
    };

    this._onPtrUp = function (e) {
      if (!self._ptrs.has(e.pointerId)) return;
      e.preventDefault();
      self._ptrs.delete(e.pointerId);
      self.syncTouchKeys();
    };

    canvas.addEventListener("pointerdown", this._onPtrDown, { passive: false });
    canvas.addEventListener("pointermove", this._onPtrMove, { passive: false });
    canvas.addEventListener("pointerup", this._onPtrUp, { passive: false });
    canvas.addEventListener("pointercancel", this._onPtrUp, { passive: false });
    canvas.style.touchAction = "none";
  };

  Game.prototype.unbindTouchControls = function () {
    const canvas = this.canvas;
    if (this._onPtrDown) {
      canvas.removeEventListener("pointerdown", this._onPtrDown);
      canvas.removeEventListener("pointermove", this._onPtrMove);
      canvas.removeEventListener("pointerup", this._onPtrUp);
      canvas.removeEventListener("pointercancel", this._onPtrUp);
    }
    this._onPtrDown = this._onPtrMove = this._onPtrUp = null;
    if (this._ptrs) this._ptrs.clear();
    this.keys.left = this.keys.right = this.keys.jump = this.keys.attack = false;
  };

  Game.prototype.drawTouchPads = function (ctx) {
    if (!this.touchPads || this.ended) return;
    const L = this.touchLayout();
    let moveActive = false;
    let jumpActive = false;
    let attackActive = false;
    let knobDx = 0;
    let knobDy = 0;
    this._ptrs.forEach((p) => {
      if (p.role === "move") {
        moveActive = true;
        const max = L.stick.r * 0.55;
        const len = Math.hypot(p.dx, p.dy) || 1;
        const scale = Math.min(1, max / len);
        knobDx = p.dx * scale;
        knobDy = p.dy * scale;
      }
      if (p.role === "jump") jumpActive = true;
      if (p.role === "attack") attackActive = true;
    });

    function ring(x, y, r, fill, stroke, active) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = active ? fill : "rgba(255,255,255,.14)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = active ? stroke : "rgba(255,255,255,.45)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,.25)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Analógico
    ring(L.stick.x, L.stick.y, L.stick.r, "rgba(63,163,169,.45)", "#9fe7eb", moveActive);
    ctx.beginPath();
    ctx.arc(L.stick.x + knobDx, L.stick.y + knobDy, L.stick.r * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = moveActive ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.4)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.font = "9px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillText("◀ ▶", L.stick.x, L.stick.y + L.stick.r + 16);

    // Pulo
    ring(L.jump.x, L.jump.y, L.jump.r, "rgba(46,204,113,.5)", "#2ecc71", jumpActive);
    ctx.fillStyle = "#fff";
    ctx.font = "8px 'Press Start 2P', monospace";
    ctx.fillText("PULO", L.jump.x, L.jump.y + 4);

    // Tiro
    ring(L.attack.x, L.attack.y, L.attack.r, "rgba(231,76,60,.5)", "#e74c3c", attackActive);
    ctx.fillText("TIRO", L.attack.x, L.attack.y + 4);
    ctx.textAlign = "left";
  };

  Game.prototype.start = function () {
    this.paused = false;
    this.bindTouchControls();
    cancelAnimationFrame(this._raf);
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._boundLoop);
  };

  Game.prototype.stop = function () {
    this.clearGodMode();
    this.unbindTouchControls();
    cancelAnimationFrame(this._raf);
    this._raf = null;
  };

  Game.prototype.pause = function (v) {
    this.paused = v;
    if (v && this._ptrs) {
      this._ptrs.clear();
      this.keys.left = this.keys.right = this.keys.jump = this.keys.attack = false;
    }
    if (!v && !this.ended) this.start();
  };

  Game.prototype.syncLivesHud = function () {
    this.lives = this.energy;
  };

  Game.prototype.healEnergy = function (amount) {
    const add = amount == null ? 1 : amount;
    const before = this.energy;
    this.energy = Math.min(this.maxEnergy, this.energy + add);
    this.syncLivesHud();
    if (this.energy > before) {
      this.burst(this.player.x + 14, this.player.y + 8, "#2ecc71");
    }
    this.emitHud();
  };

  Game.prototype.emitHud = function () {
    this.syncLivesHud();
    if (this.onHud) {
      this.onHud({
        score: this.score,
        lives: this.energy,
        energy: this.energy,
        maxEnergy: this.maxEnergy,
        items: this.items,
        tema: this.theme.label,
        nome: this.playerData.nome,
      });
    }
  };

  Game.prototype.triggerEvent = function () {
    const ev = this.theme.events[Math.floor(Math.random() * this.theme.events.length)];
    this.eventText = ev.msg;
    this.eventTimer = 120;
    this.score += ev.bonus;
    this.emitHud();
    this.burst(this.player.x + 14, this.player.y, this.theme.accent);
  };

  Game.prototype.burst = function (x, y, color) {
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6 - 2,
        life: 30 + Math.random() * 20,
        color,
      });
    }
  };

  const FW_COLORS = [
    "#e74c3c",
    "#f4c542",
    "#3fa3a9",
    "#fff",
    "#e67e22",
    "#9b59b6",
    "#2ecc71",
    "#3498db",
  ];

  /** Fogos: foguete sobe e estoura em faíscas */
  Game.prototype.launchFirework = function (x, y) {
    const color = FW_COLORS[(Math.random() * FW_COLORS.length) | 0];
    this.fireworks.push({
      kind: "rocket",
      x,
      y,
      vx: (Math.random() - 0.5) * 1.2,
      vy: -(5.5 + Math.random() * 3.5),
      life: 28 + ((Math.random() * 18) | 0),
      color,
      size: 3 + Math.random() * 2,
    });
  };

  Game.prototype.burstFirework = function (x, y, color) {
    const n = 28 + ((Math.random() * 18) | 0);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.2;
      const sp = 2.2 + Math.random() * 4.5;
      this.fireworks.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 35 + ((Math.random() * 25) | 0),
        color: Math.random() < 0.25
          ? FW_COLORS[(Math.random() * FW_COLORS.length) | 0]
          : color,
        size: 2 + Math.random() * 3,
      });
    }
  };

  Game.prototype.updateFireworks = function () {
    const next = [];
    for (let i = 0; i < this.fireworks.length; i++) {
      const fw = this.fireworks[i];
      fw.x += fw.vx;
      fw.y += fw.vy;
      fw.life--;
      if (fw.kind === "rocket") {
        fw.vy += 0.12;
        if (fw.life <= 0 || fw.vy >= -0.5) {
          this.burstFirework(fw.x, fw.y, fw.color);
          continue;
        }
        next.push(fw);
      } else {
        fw.vy += 0.08;
        fw.vx *= 0.98;
        if (fw.life > 0) next.push(fw);
      }
    }
    this.fireworks = next;
  };

  Game.prototype.loop = function (now) {
    const dt = Math.min(32, now - (this._last || now));
    this._last = now;
    if (this.winFx > 0) {
      this.winFx--;
      const p = this.player;
      const hx = p.x + p.w / 2;
      const hy = p.y + p.h / 2;
      // Fogos explodindo em volta do herói
      if (this.winFx % 7 === 0) {
        this.launchFirework(
          hx + (Math.random() - 0.5) * 90,
          hy + 10 + Math.random() * 50
        );
      }
      if (this.winFx % 15 === 0) {
        this.burst(hx, hy, FW_COLORS[(Math.random() * FW_COLORS.length) | 0]);
      }
      this.updateFireworks();
      this.particles = this.particles.filter((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.2;
        pt.life--;
        return pt.life > 0;
      });
      this.draw();
      if (this.winFx <= 0 && this._winResult) {
        const result = this._winResult;
        this._winResult = null;
        // Encerra fogos do herói antes do card
        this.fireworks = [];
        this.particles = [];
        if (this.onEnd) this.onEnd(result);
      }
    } else if (!this.paused && !this.ended) {
      this.update(dt / 16.67);
      this.draw();
    } else if (this.paused) {
      this.pollGamepad(); // Start/Options para despausar
      this.draw();
    }
    this._raf = requestAnimationFrame(this._boundLoop);
  };

  Game.prototype.isShielded = function () {
    return !!this.godMode || this.shieldTimer > 0;
  };

  Game.prototype.activateShield = function (seconds) {
    const frames = Math.round((seconds || 5) * 60);
    this.shieldTimer = Math.max(this.shieldTimer || 0, frames);
    this.eventText = "ESCUDO GOD " + (seconds || 5) + "s!";
    this.eventTimer = 100;
    this.burst(this.player.x + 14, this.player.y + 10, "#f4c542");
  };

  Game.prototype.hitMystery = function (pl) {
    if (!pl || pl.type !== "mystery" || pl.hit) return false;
    pl.hit = true;
    this.score += 30;
    this.items++;
    this.burst(pl.x + 20, pl.y, this.theme.accent || "#f4c542");
    this.powerups.push({
      type: "shield",
      x: pl.x + 6,
      y: pl.y - 12,
      w: 28,
      h: 28,
      vx: (Math.random() - 0.5) * 2.4,
      vy: -5.5,
      onGround: false,
      taken: false,
      bob: 0,
    });
    this.emitHud();
    return true;
  };

  Game.prototype.update = function (scale) {
    this.frame++;
    if (this.eventTimer > 0) this.eventTimer--;
    if (this.invuln > 0) this.invuln--;
    if (this.shieldTimer > 0) this.shieldTimer--;
    if (this.attackCooldown > 0) this.attackCooldown--;
    this.updateBossCountdown();

    const p = this.player;
    const input = this.readInput();
    let ax = 0;
    if (input.left) {
      ax = -MOVE;
      p.facing = -1;
    }
    if (input.right) {
      ax = MOVE;
      p.facing = 1;
    }
    if (ax !== 0) {
      p.vx = ax;
    } else {
      p.vx *= FRICTION;
      if (Math.abs(p.vx) < 0.1) p.vx = 0;
    }

    // Pulo + duplo pulo (só no instante em que a tecla/botão é pressionada)
    if (input.jump && !this._jumpHeld) {
      if (p.onGround) {
        p.vy = JUMP;
        p.onGround = false;
        p.jumpsLeft = 1;
        p.state = "jump";
        this.burst(p.x + p.w / 2, p.y + p.h, "#9fe7eb");
      } else if (p.jumpsLeft > 0) {
        p.vy = JUMP * 0.92;
        p.jumpsLeft -= 1;
        p.state = "jump";
        this.burst(p.x + p.w / 2, p.y + p.h, "#9fe7eb");
      }
    }
    this._jumpHeld = !!input.jump;

    if (input.attack && this.attackCooldown <= 0) {
      p.attacking = 18;
      p.shootFrame = 0;
      this.attackCooldown = 26;
      this.projectiles.push({
        x: p.facing > 0 ? p.x + p.w - 4 : p.x - 36,
        y: p.y + 18,
        w: 36,
        h: 14,
        vx: p.facing * 7.5,
        life: 55,
        fromPlayer: true,
      });
    }

    p.vy += GRAVITY * scale;
    if (p.vy > 14) p.vy = 14;

    const wasGrounded = p.onGround;
    this.moveActor(p, p.vx * scale, 0);
    p.onGround = false;
    this.moveActor(p, 0, p.vy * scale);
    // Saiu da plataforma sem pular → ainda pode 1 pulo no ar
    if (wasGrounded && !p.onGround && p.jumpsLeft > 1) {
      p.jumpsLeft = 1;
    }

    // Estado de animação do herói
    if (p.attacking > 0) {
      p.state = "shoot";
      p.shootFrame += 0.35 * scale;
      p.attacking--;
    } else if (!p.onGround) {
      p.state = "jump";
    } else if (Math.abs(p.vx) > 0.4) {
      p.state = "walk";
      p.anim += 0.28 * scale;
    } else {
      p.state = "idle";
      p.anim += 0.12 * scale;
    }

    // Projéteis
    this.projectiles = this.projectiles.filter((pr) => {
      pr.x += pr.vx * scale;
      pr.y += (pr.vy || 0) * scale;
      pr.life--;
      if (pr.life <= 0) return false;

      if (pr.fromPlayer) {
        let hitSomething = false;
        this.enemies.forEach((e) => {
          if (!e.alive || hitSomething) return;
          if (e.isBoss && !e.active) return;
          if (rects(pr, e)) {
            this.damageEnemy(e, 1, Math.sign(pr.vx) * 3);
            hitSomething = true;
          }
        });
        if (!hitSomething) {
          this.platforms.forEach((pl) => {
            if (hitSomething || pl.type !== "mystery" || pl.hit) return;
            if (rects(pr, pl)) {
              this.hitMystery(pl);
              hitSomething = true;
            }
          });
        }
        if (hitSomething) return false;
      } else if (!this.isShielded() && this.invuln <= 0 && rects(pr, p)) {
        this.hurt();
        return false;
      }

      if (this.solidAt(pr.x + pr.w / 2, pr.y + pr.h / 2, "full")) return false;
      return true;
    });

    // Inimigos + boss
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      // Boss só age depois do countdown
      if (e.isBoss && !e.active) return;
      if (e.flash > 0) e.flash--;

      if (e.isBoss) {
        e.vy = (e.vy || 0) + GRAVITY * 0.9 * scale;
        this.moveEnemy(e, e.vx * scale, 0);
        this.moveEnemy(e, 0, (e.vy || 0) * scale);
        this.updateBoss(e, p, scale);
      } else if (e.fly && e.zigzag) {
        // Medo: voa em zigue-zague (direita→esquerda), do chão até acima das plataformas
        e.zigPhase = (e.zigPhase || 0) + (e.zigzagSpeed || 0.07) * scale;
        const yMin = e.flyMin != null ? e.flyMin : 80;
        const yMax = e.flyMax != null ? e.flyMax : this.worldH - TILE * 3;
        const mid = (yMin + yMax) / 2;
        const amp = (yMax - yMin) / 2;
        const targetY = mid + Math.sin(e.zigPhase) * amp;
        e.vy = (targetY - e.y) * 0.28;
        // Mantém tendência da direita para a esquerda
        if (Math.abs(e.vx) < 0.2) e.vx = -(e.speed || 1.65);
        this.moveEnemy(e, e.vx * scale, 0);
        e.y += e.vy * scale;
        if (e.y < yMin) e.y = yMin;
        if (e.y > yMax) e.y = yMax;
        if (
          this.solidAt(e.x + (e.vx > 0 ? e.w + 1 : -1), e.y + e.h * 0.45, "full") ||
          e.x < 8 ||
          e.x + e.w > this.worldW - 8
        ) {
          e.vx *= -1;
        }
        if (e.vx) e.facing = Math.sign(e.vx);
        e.anim = (e.anim || 0) + 0.24 * scale;
      } else {
        e.vy = (e.vy || 0) + GRAVITY * 0.9 * scale;
        this.moveEnemy(e, e.vx * scale, 0);
        this.moveEnemy(e, 0, (e.vy || 0) * scale);
        const footX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
        const footY = e.y + e.h + 2;
        if (
          !this.solidAt(footX, footY) ||
          this.solidAt(e.x + (e.vx > 0 ? e.w + 1 : -1), e.y + e.h / 2, "full")
        ) {
          e.vx *= -1;
        }
        if (e.vx) e.facing = Math.sign(e.vx);
        e.anim = (e.anim || 0) + 0.18 * scale;
      }

      if (!this.isShielded() && this.invuln <= 0 && rects(p, e)) {
        const stompH = e.isBoss ? 22 : 16;
        if (p.vy > 0 && p.y + p.h - e.y < stompH) {
          this.damageEnemy(e, e.isBoss ? 1 : 1, 0);
          p.vy = JUMP * 0.65;
        } else {
          this.hurt();
        }
      }
    });

    // Coletáveis (diplomas)
    this.collectibles.forEach((c) => {
      if (c.taken) return;
      c.bob += 0.08 * scale;
      if (c.pickable === false) return;
      if (rects(p, c)) {
        c.taken = true;
        this.items++;
        this.score += c.points || 50;
        this.burst(c.x + 12, c.y + 12, c.color || "#f4c542");
        // Diploma restaura 1/4 da barra de energia
        this.healEnergy(1);
        if (this.items % 3 === 0) this.triggerEvent();
      }
    });

    // Espinhos
    this.hazards.forEach((h) => {
      if (!this.isShielded() && this.invuln <= 0 && rects(p, h)) this.hurt();
    });

    // Lava nos fossos
    (this.lavaPits || []).forEach((lp) => {
      if (!this.isShielded() && this.invuln <= 0 && rects(p, lp)) this.hurt(true);
    });

    // Power-ups (escudo que cai do ?)
    this.powerups.forEach((pu) => {
      if (pu.taken) return;
      pu.vy = (pu.vy || 0) + GRAVITY * 0.85 * scale;
      if (pu.vy > 10) pu.vy = 10;
      pu.x += (pu.vx || 0) * scale;
      pu.y += pu.vy * scale;
      pu.vx *= 0.98;
      pu.onGround = false;
      this.platforms.forEach((pl) => {
        if (!pl.solid) return;
        if (
          pu.x + pu.w > pl.x &&
          pu.x < pl.x + pl.w &&
          pu.y + pu.h > pl.y &&
          pu.y + pu.h < pl.y + 18 &&
          pu.vy >= 0
        ) {
          pu.y = pl.y - pu.h;
          pu.vy = 0;
          pu.vx *= 0.7;
          pu.onGround = true;
        }
      });
      pu.bob += 0.12 * scale;
      if (rects(p, pu)) {
        pu.taken = true;
        if (pu.type === "shield") this.activateShield(5);
      }
    });
    this.powerups = this.powerups.filter((pu) => !pu.taken && pu.y < this.worldH + 80);

    // Bandeira / vitória (só após derrotar o boss)
    if (this.flag && !this.flag.locked && rects(p, this.flag)) {
      this.win();
    }

    // Queda
    if (p.y > this.worldH + 40) this.hurt(true);

    // Câmera
    const target = p.x - this.canvas.width * 0.35;
    this.cameraX += (target - this.cameraX) * 0.12;
    this.cameraX = Math.max(0, Math.min(this.cameraX, this.worldW - this.canvas.width));

    // Partículas
    this.particles = this.particles.filter((pt) => {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.2;
      pt.life--;
      return pt.life > 0;
    });
  };

  /** Plataformas altas: sobe atravessando; chão/blocos ? continuam sólidos */
  Game.prototype.isOneWay = function (pl) {
    if (!pl || pl.type === "mystery") return false;
    return pl.type === "ground" && pl.y < this.worldH - TILE * 2;
  };

  Game.prototype.solidAt = function (x, y, mode) {
    return this.platforms.some((p) => {
      if (!(x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)) return false;
      if (mode === "full" && this.isOneWay(p)) return false;
      return true;
    });
  };

  /** One-way: aterrissa ao cruzar o topo ou com os pés na faixa superior */
  Game.prototype.canLandOnOneWay = function (a, pl, dy) {
    const prevBottom = a.y - dy + a.h;
    const feet = a.y + a.h;
    const crossedTop = prevBottom <= pl.y + 10;
    const nearTop = feet <= pl.y + 16;
    return crossedTop || nearTop;
  };

  Game.prototype.moveActor = function (a, dx, dy) {
    a.x += dx;
    for (const pl of this.platforms) {
      if (!pl.solid) continue;
      if (this.isOneWay(pl)) continue; // atravessa pelas laterais
      if (rects(a, pl)) {
        if (dx > 0) a.x = pl.x - a.w;
        else if (dx < 0) a.x = pl.x + pl.w;
      }
    }
    a.y += dy;
    for (const pl of this.platforms) {
      if (!pl.solid) continue;
      if (rects(a, pl)) {
        if (dy > 0) {
          if (this.isOneWay(pl) && !this.canLandOnOneWay(a, pl, dy)) continue;
          a.y = pl.y - a.h;
          a.vy = 0;
          a.onGround = true;
          if (a.jumpsLeft != null) a.jumpsLeft = 2;
        } else if (dy < 0) {
          if (this.isOneWay(pl)) continue; // sobe pulando por baixo
          // Cabeçada de baixo → cima (ativa bloco ?)
          a.y = pl.y + pl.h;
          a.vy = 0;
          if (a === this.player && pl.type === "mystery" && !pl.hit) {
            this.hitMystery(pl);
          }
        }
      }
    }
    if (a.x < 0) a.x = 0;
    if (a.x + a.w > this.worldW) a.x = this.worldW - a.w;
  };

  Game.prototype.moveEnemy = function (e, dx, dy) {
    e.x += dx;
    for (const pl of this.platforms) {
      if (!pl.solid) continue;
      if (this.isOneWay(pl)) continue;
      if (rects(e, pl)) {
        if (dx > 0) {
          e.x = pl.x - e.w;
          e.vx *= -1;
        } else if (dx < 0) {
          e.x = pl.x + pl.w;
          e.vx *= -1;
        }
      }
    }
    e.y += dy;
    e.onGround = false;
    for (const pl of this.platforms) {
      if (!pl.solid) continue;
      if (rects(e, pl)) {
        if (dy > 0) {
          if (this.isOneWay(pl) && !this.canLandOnOneWay(e, pl, dy)) continue;
          e.y = pl.y - e.h;
          e.vy = 0;
          e.onGround = true;
        } else if (dy < 0) {
          if (this.isOneWay(pl)) continue;
          e.y = pl.y + pl.h;
          e.vy = 0;
        }
      }
    }
  };

  Game.prototype.damageEnemy = function (e, dmg, knock) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 8;
    if (knock) e.vx = knock;
    this.burst(e.x + e.w / 2, e.y + e.h * 0.3, e.color || this.theme.accent);
    if (e.hp <= 0) {
      e.alive = false;
      this.score += e.points || 100;
      this.emitHud();
      if (e.isBoss) {
        this.onBossDefeated(e);
      } else if (Math.random() < 0.35) {
        this.triggerEvent();
      }
    }
  };

  Game.prototype.onBossDefeated = function (e) {
    this.bossDefeated = true;
    if (this.flag) this.flag.locked = false;
    this.eventText = "BOSS DERROTADO! Pegue a bandeira!";
    this.eventTimer = 180;
    this.score += 500;
    this.emitHud();
    this.burst(e.x + e.w / 2, e.y + e.h / 2, "#f4c542");
    this.burst(e.x + e.w / 2, e.y + e.h / 2, this.theme.accent);
  };

  Game.prototype.updateBoss = function (e, p, scale) {
    // Persegue o jogador horizontalmente e vira nas bordas da arena
    const arenaMin = this.worldW - 28 * TILE;
    const arenaMax = this.worldW - 40;
    const dir = p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1;
    const spd = Math.abs(e.speed || 1.3);
    e.vx = dir * spd;

    if (e.x < arenaMin) {
      e.x = arenaMin;
      e.vx = Math.abs(e.vx);
    }
    if (e.x + e.w > arenaMax) {
      e.x = arenaMax - e.w;
      e.vx = -Math.abs(e.vx);
    }

    // Olha para o jogador + anima spritesheet
    e.facing = dir;
    e.anim = (e.anim || 0) + 0.14 * scale;

    // Atira periodicamente quando o jogador está perto
    e.shootCd = (e.shootCd || 0) - scale;
    const dist = Math.abs(p.x - e.x);
    if (e.shootCd <= 0 && dist < 520) {
      e.shootCd = e.shootInterval || 70;
      const bx = dir > 0 ? e.x + e.w - 8 : e.x - 14;
      const by = e.y + e.h * 0.35;
      this.projectiles.push({
        x: bx,
        y: by,
        w: 16,
        h: 12,
        vx: dir * 5.2,
        vy: (p.y - e.y) * 0.012,
        life: 90,
        fromPlayer: false,
        hostile: true,
        color: e.color || "#e74c3c",
      });
    }

    // Salto ocasional do boss
    if (e.onGround && Math.random() < 0.008) {
      e.vy = JUMP * 0.55;
      e.onGround = false;
    }
  };

  Game.prototype.updateBossCountdown = function () {
    const p = this.player;
    if (!this.boss || !this.boss.alive) return;

    // Inicia regressiva ao se aproximar da arena
    if (
      !this._bossCountdownStarted &&
      p.x > this.worldW - 40 * TILE
    ) {
      this._bossCountdownStarted = true;
      this.bossCountdown = 180; // ~3s (3, 2, 1) tela cheia
      this.boss.active = false;
      this.boss.vx = 0;
      this.eventText = "";
      this.eventTimer = 0;
    }

    if (this.bossCountdown <= 0) return;

    this.bossCountdown--;
    if (this.bossCountdown > 0) return;

    // Fim da contagem → boss aparece
    this.boss.active = true;
    this.boss.vx = this.boss._vxReady || 1.2;
    this.boss.shootCd = 30;
    this._bossAnnounced = true;
    this.eventText = "BOSS: " + (this.boss.name || "VILÃO").toUpperCase() + "!";
    this.eventTimer = 150;
    this.burst(this.boss.x + this.boss.w / 2, this.boss.y + this.boss.h / 2, this.theme.accent || "#e74c3c");
  };

  Game.prototype.setGodMode = function (on) {
    this.godMode = !!on;
    this.eventText = this.godMode ? "MODO GOD ON — INVENCÍVEL" : "MODO GOD OFF";
    this.eventTimer = 100;
    if (this.godMode) this.invuln = 0;
  };

  Game.prototype.clearGodMode = function () {
    this.godMode = false;
  };

  Game.prototype.hurt = function (fell) {
    if (this.isShielded()) {
      if (fell) {
        this.player.x = Math.max(40, this.cameraX + 80);
        this.player.y = 100;
        this.player.vx = 0;
        this.player.vy = 0;
      }
      return;
    }
    if (this.invuln > 0 && !fell) return;
    this.energy = Math.max(0, this.energy - 1);
    this.syncLivesHud();
    this.invuln = 90;
    this.emitHud();
    this.burst(this.player.x + 14, this.player.y + 10, "#e74c3c");
    if (this.energy <= 0) {
      this.lose();
      return;
    }
    if (fell) {
      this.player.x = Math.max(40, this.cameraX + 80);
      this.player.y = 100;
      this.player.vx = 0;
      this.player.vy = 0;
    } else {
      this.player.vy = JUMP * 0.5;
      this.player.vx = -this.player.facing * 4;
    }
  };

  Game.prototype.win = function () {
    if (this.ended) return;
    this.ended = true;
    this.won = true;
    this.score += 500;
    this.emitHud();
    const p = this.player;
    const hx = p.x + p.w / 2;
    const hy = p.y + p.h / 2;
    for (let i = 0; i < 10; i++) {
      this.launchFirework(hx + (Math.random() - 0.5) * 50, hy + 20 + Math.random() * 40);
    }
    this.burst(hx, hy, this.theme.accent || "#f4c542");
    this.burst(hx, hy - 20, "#e74c3c");
    // ~2s de fogos no herói; depois abre o card da bolsa
    this.winFx = 120;
    this._winResult = {
      won: true,
      score: this.score,
      items: this.items,
      msg: "Você já está pronto para começar a sua nova fase! 50% de bolsa — não acumulável.",
    };
  };

  Game.prototype.lose = function () {
    if (this.ended) return;
    this.ended = true;
    this.won = false;
    if (this.onEnd) {
      this.onEnd({
        won: false,
        score: this.score,
        items: this.items,
        msg: "Game Over! Estude, respire e dê o start de novo.",
      });
    }
  };

  /* ========== DRAW ========== */
  Game.prototype.draw = function () {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cam = this.cameraX;
    const t = this.theme;

    // Fundo do tema (imagem contínua até o chão + tarja Feso embaixo)
    if (t.bgImage && t.bgContinuous) {
      this.drawContinuousBackground(ctx, W, H, cam);
    } else {
      const bands = this.getUiBands(H);
      this._uiBands = bands;
      ctx.fillStyle = "#6EC8F0";
      ctx.fillRect(0, 0, W, bands.viewH);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, bands.viewH);
      ctx.clip();
      ctx.translate(-cam * 0.3, bands.shiftY);
      this.drawDecor(ctx, W + cam);
      ctx.restore();

      ctx.fillStyle = "#007864";
      ctx.fillRect(0, bands.footY, W, bands.footH);
    }

    const bands = this._uiBands || this.getUiBands(H);
    this._uiBands = bands;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, bands.viewH);
    ctx.clip();
    ctx.translate(-cam, bands.shiftY);

    if (!(t.bgImage && t.bgContinuous)) {
      this.drawCampus(ctx, this.worldW - 280, 120);
    }

    // Plataformas
    this.platforms.forEach((pl) => this.drawTile(ctx, pl));

    // Lava com fogo subindo nos fossos (antes azul)
    (this.lavaPits || []).forEach((lp) => this.drawLavaPit(ctx, lp));

    // Fogo animado (ex-espinhos)
    this.hazards.forEach((h) => {
      const spr = this.hazardSprite;
      if (spr && spr.complete && spr.naturalWidth) {
        const cols = this.hazardSheetCols || 9;
        const fw = Math.floor(spr.naturalWidth / cols);
        const fh = spr.naturalHeight;
        const frame = Math.floor((this.frame || 0) / 5) % cols;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(spr, frame * fw, 0, fw, fh, h.x, h.y, h.w, h.h);
        ctx.imageSmoothingEnabled = false;
      } else {
        ctx.fillStyle = "#c0392b";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(h.x + i * 10, h.y + h.h);
          ctx.lineTo(h.x + i * 10 + 5, h.y);
          ctx.lineTo(h.x + i * 10 + 10, h.y + h.h);
          ctx.fill();
        }
      }
    });

    // Coletáveis = Diplomas Unifeso
    this.collectibles.forEach((c) => {
      if (c.taken) return;
      const by = c.y + Math.sin(c.bob) * 4;
      const spr = this.itemVitamina;
      const size = 44;
      const dx = c.x + (c.w - size) / 2;
      const dy = by + (c.h - size) / 2;
      if (spr && spr.complete && spr.naturalWidth) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(spr, dx, dy, size, size);
        ctx.imageSmoothingEnabled = false;
      } else {
        ctx.fillStyle = "#f4c542";
        ctx.beginPath();
        ctx.ellipse(c.x + c.w / 2, by + c.h / 2, 12, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1a3a5c";
        ctx.font = "6px 'Press Start 2P', monospace";
        ctx.fillText("DIP", c.x + 2, by + 16);
      }
    });

    // Marcadores de polo / área
    this.markers.forEach((m) => {
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(m.x, m.y - 18, 72, 14);
      ctx.fillStyle = "#fff";
      ctx.font = "8px 'Press Start 2P', monospace";
      let label = "ÁREA";
      if (m.kind === "P" && t.polos) label = t.polos[Math.floor(m.x / 400) % t.polos.length];
      if (m.kind === "H") label = "SAÚDE";
      if (m.kind === "A") label = "DIREITO";
      ctx.fillText(label.slice(0, 10), m.x + 2, m.y - 7);
    });

    // Inimigos
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      if (e.isBoss && !e.active) return; // aparece só após o countdown
      this.drawEnemy(ctx, e);
    });

    // Power-ups (escudo)
    this.powerups.forEach((pu) => {
      if (pu.taken) return;
      this.drawShieldPickup(ctx, pu);
    });

    // Estandarte de vitória Unifeso (travado até derrotar o boss)
    if (this.flag) {
      const f = this.flag;
      const img = this.flagSprite;
      if (img && img.complete && img.naturalWidth) {
        ctx.save();
        if (f.locked) {
          ctx.globalAlpha = 0.5;
          ctx.filter = "grayscale(0.85) brightness(0.9)";
        }
        ctx.drawImage(img, f.x, f.y, f.w, f.h);
        ctx.restore();
        if (f.locked) {
          ctx.fillStyle = "rgba(0,0,0,.55)";
          ctx.fillRect(f.x + f.w * 0.22, f.y + f.h * 0.38, f.w * 0.56, 22);
          ctx.fillStyle = "#fff";
          ctx.font = "bold 10px 'Press Start 2P', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("BOSS", f.x + f.w / 2, f.y + f.h * 0.38 + 11);
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
        }
      } else {
        // Fallback simples se a arte ainda não carregou
        ctx.fillStyle = f.locked ? "#7f8c8d" : t.accent || "#e74c3c";
        ctx.fillRect(f.x + 20, f.y + 10, f.w - 40, f.h - 20);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 10px 'Press Start 2P', monospace";
        ctx.fillText(f.locked ? "BOSS" : "VITÓRIA", f.x + 28, f.y + f.h * 0.55);
      }
    }

    // Projéteis + Player
    this.drawProjectiles(ctx);
    this.drawPlayer(ctx, this.player);

    // Partículas
    this.particles.forEach((pt) => {
      ctx.globalAlpha = Math.min(1, pt.life / 20);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 4, 4);
      ctx.globalAlpha = 1;
    });

    // Fogos de artifício
    this.fireworks.forEach((fw) => {
      const alpha = fw.kind === "rocket"
        ? 1
        : Math.min(1, fw.life / 18);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fw.color;
      const s = fw.size || 3;
      if (fw.kind === "rocket") {
        ctx.fillRect(fw.x - 2, fw.y - 6, 4, 10);
        ctx.fillStyle = "#ffe566";
        ctx.fillRect(fw.x - 1, fw.y + 4, 2, 5);
      } else {
        ctx.beginPath();
        ctx.arc(fw.x, fw.y, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });

    ctx.restore();

    // Garante tarja Feso abaixo do chão (controles)
    ctx.fillStyle = "#007864";
    ctx.fillRect(0, bands.footY, W, bands.footH);

    // Contagem regressiva do boss (3 · 2 · 1) — tela cheia + imagem do tema
    if (this.bossCountdown > 0) {
      const sec = Math.max(1, Math.ceil(this.bossCountdown / 60));
      const pulse = 1 + 0.08 * Math.sin(this.frame * 0.35);
      const bname = (this.boss && this.boss.name ? this.boss.name : "VILÃO").toUpperCase();
      const spr =
        (this.boss && this.enemySprites && this.enemySprites[this.boss.name]) ||
        null;

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";

      ctx.fillStyle = "#fff";
      ctx.font = "14px 'Press Start 2P', monospace";
      ctx.fillText("BOSS EM", W / 2, H * 0.14);

      // Imagem do boss do tema (Saúde=Vírus, Humanas=Corrupção, Exatas=Stack Overflow, EaD=Prazo)
      const imgSize = Math.min(168, Math.floor(H * 0.34));
      const imgY = H * 0.2;
      if (spr && spr.complete && spr.naturalWidth) {
        ctx.save();
        ctx.translate(W / 2, imgY + imgSize / 2);
        ctx.scale(pulse, pulse);
        ctx.imageSmoothingEnabled = true;
        const b = this.boss;
        const cols = (b && b.sheetCols) || 0;
        const rows = (b && b.sheetRows) || 0;
        if (cols > 0 && rows > 0) {
          const fw = Math.floor(spr.naturalWidth / cols);
          const fh = Math.floor(spr.naturalHeight / rows);
          const row = (b && b.walkRow) || 0;
          ctx.drawImage(spr, 0, row * fh, fw, fh, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
        } else {
          ctx.drawImage(spr, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
        }
        ctx.restore();
      } else {
        ctx.fillStyle = (this.boss && this.boss.color) || this.theme.accent || "#e74c3c";
        ctx.fillRect(W / 2 - imgSize / 2, imgY, imgSize, imgSize);
      }

      ctx.save();
      ctx.translate(W / 2, imgY + imgSize + 56);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = this.theme.accent || "#e74c3c";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 6;
      ctx.font = "64px 'Press Start 2P', monospace";
      ctx.strokeText(String(sec), 0, 0);
      ctx.fillText(String(sec), 0, 0);
      ctx.restore();

      ctx.fillStyle = "#f4c542";
      ctx.font = "11px 'Press Start 2P', monospace";
      ctx.fillText(bname.slice(0, 18), W / 2, imgY + imgSize + 92);

      ctx.fillStyle = "#fff";
      ctx.font = "10px 'Press Start 2P', monospace";
      ctx.fillText("vou te derrotar!!!!!", W / 2, imgY + imgSize + 118);

      ctx.textAlign = "left";
      ctx.restore();
    }

    // Barra de vida do boss (só após aparecer)
    if (this.boss && this.boss.alive && this.boss.active) {
      const nearBoss = this.player.x > this.worldW - 36 * TILE;
      if (nearBoss || this.player.x + W > this.boss.x - 80) {
        const barW = Math.min(420, W * 0.7);
        const barX = (W - barW) / 2;
        const barY = 12;
        const pct = Math.max(0, this.boss.hp / (this.boss.maxHp || 14));
        ctx.fillStyle = "rgba(0,0,0,.65)";
        ctx.fillRect(barX - 4, barY - 4, barW + 8, 28);
        ctx.fillStyle = "#3d0000";
        ctx.fillRect(barX, barY + 10, barW, 10);
        ctx.fillStyle = this.theme.accent || "#e74c3c";
        ctx.fillRect(barX, barY + 10, barW * pct, 10);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.strokeRect(barX, barY + 10, barW, 10);
        ctx.fillStyle = "#fff";
        ctx.font = "9px 'Press Start 2P', monospace";
        ctx.textAlign = "center";
        ctx.fillText("BOSS " + (this.boss.name || "").toUpperCase(), W / 2, barY + 8);
        ctx.textAlign = "left";
      }
    }

    // Event banner — abaixo do título HTML para não cortar o texto
    if (this.eventTimer > 0 && this.eventText && this.bossCountdown <= 0) {
      const banY = 88;
      const banH = 36;
      ctx.fillStyle = "rgba(26,58,92,.85)";
      ctx.fillRect(W * 0.1, banY, W * 0.8, banH);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeRect(W * 0.1, banY, W * 0.8, banH);
      ctx.fillStyle = "#fff";
      ctx.font = "10px 'Press Start 2P', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.eventText.slice(0, 42), W / 2, banY + banH / 2);
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
    }

    // Controles centralizados na tarja verde Feso (abaixo do chão)
    const tipY = bands.footY + bands.footH / 2;
    if (this.touchPads) {
      this.drawTouchPads(ctx);
    } else {
      const tip = this._gamepadConnected
        ? "ANALÓGICO ANDAR  A PULAR×2  X/B ATACAR  START PAUSA"
        : "←→ ANDAR  ESPAÇO PULAR×2  Z ATACAR  ·  JOYSTICK OK";
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.font = "8px 'Press Start 2P', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tip, W / 2, tipY);
      ctx.restore();
    }

    if (this.godMode || this.shieldTimer > 0) {
      const label = this.godMode
        ? "GOD ∞"
        : "ESCUDO " + String(Math.max(1, Math.ceil(this.shieldTimer / 60)));
      const bw = this.godMode ? 78 : 110;
      ctx.fillStyle = this.godMode
        ? "rgba(231,76,60,.95)"
        : "rgba(244,197,66,.92)";
      ctx.fillRect(W - bw - 8, tipY - 10, bw, 20);
      ctx.fillStyle = this.godMode ? "#fff" : "#1a3a5c";
      ctx.font = "8px 'Press Start 2P', monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, W - bw, tipY);
      ctx.textBaseline = "alphabetic";
    }
  };

  Game.prototype.drawShieldPickup = function (ctx, pu) {
    const bob = Math.sin(pu.bob || 0) * 3;
    const cx = pu.x + pu.w / 2;
    const cy = pu.y + pu.h / 2 + bob;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // escudo dourado
    ctx.fillStyle = "#f4c542";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 11, cy - 6);
    ctx.lineTo(cx + 11, cy + 4);
    ctx.quadraticCurveTo(cx, cy + 14, cx, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 14, cx - 11, cy + 4);
    ctx.lineTo(cx - 11, cy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "10px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillText("G", cx, cy + 4);
    ctx.textAlign = "left";
    ctx.restore();
  };

  Game.prototype.drawDecor = function (ctx, width) {
    ctx.fillStyle = "rgba(255,255,255,.55)";
    for (let i = 0; i < 8; i++) {
      const x = i * 180 + 40;
      const y = 40 + (i % 3) * 28;
      ctx.fillRect(x, y, 48, 14);
      ctx.fillRect(x + 12, y - 10, 36, 14);
    }
    // blocos pixel estilo key visual
    ctx.fillStyle = "#000";
    ctx.fillRect(60, 100, 8, 8);
    ctx.fillRect(68, 108, 8, 8);
    ctx.fillRect(76, 100, 8, 8);
    ctx.fillRect(200, 70, 8, 8);
    ctx.fillRect(208, 78, 16, 8);
  };

  Game.prototype.drawCampus = function (ctx, x, y) {
    // Prédio pixel inspirado no key visual
    ctx.fillStyle = "#4a6741";
    ctx.fillRect(x - 40, y + 160, 40, 80);
    ctx.fillRect(x + 160, y + 150, 50, 90);
    ctx.fillStyle = "#8a9aa0";
    ctx.fillRect(x, y, 160, 240);
    ctx.fillStyle = "#6d7c82";
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? "#dfe6e9" : "#74b9ff";
        ctx.fillRect(x + 16 + c * 34, y + 20 + r * 34, 22, 22);
      }
    }
    ctx.fillStyle = "#1a3a5c";
    ctx.fillRect(x + 60, y + 200, 40, 40);
    ctx.fillStyle = "#fff";
    ctx.font = "8px 'Press Start 2P', monospace";
    ctx.fillText("UNIFESO", x + 40, y - 8);
  };

  Game.prototype.drawLavaPit = function (ctx, pit) {
    const t = this.frame || 0;
    const x = pit.x;
    const y = pit.y;
    const w = pit.w;
    const h = pit.h;

    // Poço escuro
    ctx.fillStyle = "#1a0500";
    ctx.fillRect(x, y, w, h);

    // Magma profundo
    ctx.fillStyle = "#7a1000";
    ctx.fillRect(x + 1, y + 10, w - 2, h - 10);
    ctx.fillStyle = "#c0392b";
    ctx.fillRect(x + 2, y + 18, w - 4, h - 18);
    ctx.fillStyle = "#e74c3c";
    ctx.fillRect(x + 3, y + Math.floor(h * 0.55), w - 6, h - Math.floor(h * 0.55) - 2);

    // Superfície ondulante
    for (let i = 0; i < w; i += 6) {
      const wave = Math.sin((i + t * 4) * 0.22) * 3.5;
      ctx.fillStyle = "#f39c12";
      ctx.fillRect(x + i, y + 6 + wave, 6, 8);
      ctx.fillStyle = "#f1c40f";
      ctx.fillRect(x + i + 1, y + 4 + wave, 4, 4);
      ctx.fillStyle = "#ffeaa7";
      if ((i / 6 + Math.floor(t / 8)) % 3 === 0) {
        ctx.fillRect(x + i + 2, y + 3 + wave, 2, 2);
      }
    }

    // Fogo subindo
    const flames = Math.max(3, Math.floor(w / 10));
    for (let i = 0; i < flames; i++) {
      const phase = (t * 0.55 + i * 11) % 48;
      const rise = phase * 1.15;
      const fx = x + 4 + ((i * 13 + Math.sin(t * 0.12 + i) * 4) % Math.max(8, w - 12));
      const fy = y + 14 - rise;
      const fh = 12 + Math.sin(t * 0.35 + i) * 5;
      const fw = 5 + (i % 3);
      const alpha = Math.max(0, 1 - phase / 48);
      if (alpha <= 0.05 || fy + fh < y - 30) continue;

      ctx.globalAlpha = alpha;
      // núcleo amarelo
      ctx.fillStyle = "#ffe566";
      ctx.beginPath();
      ctx.moveTo(fx + fw / 2, fy);
      ctx.lineTo(fx + fw + 2, fy + fh);
      ctx.lineTo(fx - 2, fy + fh);
      ctx.closePath();
      ctx.fill();
      // borda laranja/vermelha
      ctx.fillStyle = i % 2 === 0 ? "#ff6b35" : "#e74c3c";
      ctx.beginPath();
      ctx.moveTo(fx + fw / 2, fy + 3);
      ctx.lineTo(fx + fw, fy + fh);
      ctx.lineTo(fx, fy + fh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Brasas
    for (let i = 0; i < 5; i++) {
      const px = x + ((t * 2 + i * 17) % Math.max(4, w - 4));
      const py = y + 8 + ((t * 3 + i * 9) % Math.max(8, h - 12));
      ctx.fillStyle = i % 2 ? "#ffcc66" : "#ff9f43";
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 0.4 + i);
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype.drawTile = function (ctx, pl) {
    const t = this.theme;
    if (pl.type === "mystery") {
      ctx.fillStyle = "#000";
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = pl.hit ? "#7f8c8d" : "#f4c542";
      ctx.fillRect(pl.x + 2, pl.y + 2, pl.w - 4, pl.h - 4);
      if (!pl.hit) {
        ctx.fillStyle = "#000";
        ctx.font = "16px 'Press Start 2P', monospace";
        ctx.fillText("?", pl.x + 12, pl.y + 28);
      }
      return;
    }

    // Fundo ilustrado: chão bem visível (grama + terra), plataformas altas também
    if (t.bgContinuous && t.bgImage) {
      const isGroundRow = pl.y >= this.worldH - TILE * 2;
      // contorno
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);

      if (isGroundRow) {
        // faixa de grama
        ctx.fillStyle = "#4caf50";
        ctx.fillRect(pl.x + 1, pl.y + 1, pl.w - 2, 12);
        ctx.fillStyle = "#81c784";
        ctx.fillRect(pl.x + 2, pl.y + 2, pl.w - 4, 4);
        // terra
        ctx.fillStyle = "#8d6e63";
        ctx.fillRect(pl.x + 1, pl.y + 13, pl.w - 2, pl.h - 14);
        ctx.fillStyle = "#6d4c41";
        ctx.fillRect(pl.x + 1, pl.y + pl.h - 10, pl.w - 2, 9);
        // detalhes
        ctx.fillStyle = "rgba(255,255,255,.2)";
        ctx.fillRect(pl.x + 6, pl.y + 4, 8, 3);
        ctx.fillStyle = "rgba(0,0,0,.18)";
        ctx.fillRect(pl.x + 14, pl.y + 20, 10, 6);
      } else {
        ctx.fillStyle = "#43a047";
        ctx.fillRect(pl.x + 1, pl.y + 1, pl.w - 2, 10);
        ctx.fillStyle = "#a5d6a7";
        ctx.fillRect(pl.x + 2, pl.y + 2, pl.w - 4, 3);
        ctx.fillStyle = "#795548";
        ctx.fillRect(pl.x + 1, pl.y + 11, pl.w - 2, pl.h - 12);
        ctx.fillStyle = "#5d4037";
        ctx.fillRect(pl.x + 1, pl.y + pl.h - 8, pl.w - 2, 7);
      }
      return;
    }

    ctx.fillStyle = "#000";
    ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
    ctx.fillStyle = t.ground;
    ctx.fillRect(pl.x + 1, pl.y + 1, pl.w - 2, pl.h - 2);
    ctx.fillStyle = t.groundDark;
    ctx.fillRect(pl.x + 1, pl.y + pl.h - 10, pl.w - 2, 9);
    ctx.fillStyle = "rgba(255,255,255,.15)";
    ctx.fillRect(pl.x + 4, pl.y + 4, 10, 6);
  };

  Game.prototype.drawEnemy = function (ctx, e) {
    const flash = e.flash > 0 && e.flash % 2 === 0;
    const spr = e.sprite && this.enemySprites[e.name];
    const faceLeft = (e.facing != null ? e.facing : Math.sign(e.vx || 1)) < 0;

    if (spr && spr.complete && spr.naturalWidth) {
      const pad = e.isBoss ? 16 : 10;
      const drawW = e.w + pad;
      const drawH = e.h + pad;
      const dx = e.x + (e.w - drawW) / 2;
      const dy = e.y + e.h - drawH;
      const cols = e.sheetCols || 0;
      const rows = e.sheetRows || 0;
      const isSheet = cols > 0 && rows > 0;

      ctx.save();
      if (flash) ctx.globalAlpha = 0.45;
      ctx.imageSmoothingEnabled = true;

      if (isSheet) {
        const fw = Math.floor(spr.naturalWidth / cols);
        const fh = Math.floor(spr.naturalHeight / rows);
        const walkFrames = e.walkFrames || cols;
        const fi = Math.floor(e.anim || 0) % walkFrames;
        let row = e.walkRow || 0;
        let flip = faceLeft;
        if (faceLeft && e.walkRowLeft != null) {
          row = e.walkRowLeft;
          flip = false;
        }
        const sx = fi * fw;
        const sy = row * fh;
        if (flip) {
          ctx.translate(dx + drawW, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(spr, sx, sy, fw, fh, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(spr, sx, sy, fw, fh, dx, dy, drawW, drawH);
        }
      } else if (faceLeft) {
        ctx.translate(dx + drawW, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(spr, 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(spr, dx, dy, drawW, drawH);
      }

      ctx.restore();
      ctx.fillStyle = e.isBoss ? "rgba(192,57,43,.9)" : "rgba(26,58,92,.75)";
      ctx.font = e.isBoss ? "9px 'Press Start 2P', monospace" : "7px 'Press Start 2P', monospace";
      const label = (e.isBoss ? "BOSS " : "") + e.name.slice(0, e.isBoss ? 12 : 10);
      ctx.fillText(label, e.x - 2, e.y - 6);
      return;
    }

    ctx.fillStyle = "#000";
    ctx.fillRect(e.x - 1, e.y - 1, e.w + 2, e.h + 2);
    ctx.fillStyle = flash ? "#fff" : e.color;
    ctx.fillRect(e.x, e.y, e.w, e.h);
    const eye = Math.max(6, Math.floor(e.w * 0.12));
    ctx.fillStyle = e.eyes || "#fff";
    ctx.fillRect(e.x + eye, e.y + eye + 2, eye, eye);
    ctx.fillRect(e.x + e.w - eye * 2 - 2, e.y + eye + 2, eye, eye);
    ctx.fillStyle = "#000";
    ctx.fillRect(e.x + eye + 2, e.y + eye + 4, eye / 2, eye / 2);
    ctx.fillRect(e.x + e.w - eye * 2, e.y + eye + 4, eye / 2, eye / 2);
    ctx.fillStyle = e.isBoss ? "rgba(192,57,43,.9)" : "rgba(0,0,0,.5)";
    ctx.font = e.isBoss ? "9px 'Press Start 2P', monospace" : "7px 'Press Start 2P', monospace";
    const label = (e.isBoss ? "BOSS " : "") + e.name.slice(0, e.isBoss ? 12 : 8);
    ctx.fillText(label, e.x - 2, e.y - 4);
  };

  Game.prototype.drawPlayer = function (ctx, p) {
    const blink =
      !this.isShielded() && this.invuln > 0 && Math.floor(this.frame / 3) % 2 === 0;

    if (!blink) {
      if (this.isShielded()) {
        ctx.save();
        ctx.globalAlpha = 0.3 + 0.22 * Math.sin(this.frame * 0.22);
        ctx.fillStyle = "#f4c542";
        ctx.beginPath();
        ctx.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w * 0.78, p.h * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.frame * 0.3);
        ctx.stroke();
        ctx.restore();
      }

      // Escala inteira (64px) a partir do atlas 128px → nitidez pixel art
      const drawW = 64;
      const drawH = 64;
      const dx = p.x + (p.w - drawW) / 2;
      const dy = p.y + p.h - drawH + 2;

      // sombra
      ctx.fillStyle = "rgba(0,0,0,.22)";
      ctx.beginPath();
      ctx.ellipse(p.x + p.w / 2, p.y + p.h - 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      let anim = "idle";
      let fi = Math.floor(p.anim) % 4;
      if (p.state === "shoot") {
        anim = "shoot";
        fi = Math.min(5, Math.floor(p.shootFrame));
      } else if (p.state === "jump") {
        anim = "jump";
        fi = window.HeroSprites
          ? window.HeroSprites.jumpFrame(p.vy, p.onGround)
          : 2;
      } else if (p.state === "walk") {
        anim = "walk";
        fi = Math.floor(p.anim) % 6;
      }

      const ok =
        window.HeroSprites &&
        window.HeroSprites.drawHero(
          ctx,
          this.heroId,
          anim,
          fi,
          dx,
          dy,
          drawW,
          drawH,
          p.facing,
          this.skin
        );

      if (!ok) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }
    }

    // nome + barra de vida (sempre visível, mesmo no blink de dano)
    this.drawPlayerHud(ctx, p);
  };

  Game.prototype.drawPlayerHud = function (ctx, p) {
    const nome = (this.playerData.nome || "Aluno").split(" ")[0].slice(0, 10);
    const nameX = p.x + p.w / 2;
    const nameY = p.y - 14;
    ctx.fillStyle = "rgba(26,58,92,.9)";
    ctx.font = "7px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillText(nome, nameX, nameY);

    const maxE = this.maxEnergy || 4;
    const hp = Math.max(0, Math.min(maxE, this.energy != null ? this.energy : this.lives));
    const barW = 48;
    const barH = 6;
    const barX = nameX - barW / 2;
    const barY = nameY + 4;
    const segW = barW / maxE;
    ctx.fillStyle = "rgba(0,0,0,.65)";
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    for (let i = 0; i < maxE; i++) {
      const sx = barX + i * segW;
      ctx.fillStyle = i < hp ? (hp > maxE * 0.66 ? "#2ecc71" : hp > maxE * 0.33 ? "#f1c40f" : "#e74c3c") : "#3d0000";
      ctx.fillRect(sx + 0.5, barY, segW - 1, barH);
    }
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);
    ctx.textAlign = "left";
  };

  Game.prototype.drawProjectiles = function (ctx) {
    this.projectiles.forEach((pr) => {
      const cx = pr.x + pr.w / 2;
      const cy = pr.y + pr.h / 2;
      if (pr.hostile || pr.fromPlayer === false) {
        // Tiro do boss — orb escura
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pr.color || "#e74c3c";
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(cx - 2, cy - 2, 2, 2);
        return;
      }
      // Projétil do herói = lápis (folha: [direita, esquerda])
      const spr = this.shotSprite;
      const drawW = 40;
      const drawH = 16;
      const dx = pr.x + (pr.w - drawW) / 2;
      const dy = pr.y + (pr.h - drawH) / 2;
      if (spr && spr.complete && spr.naturalWidth) {
        const cols = 2;
        const fw = Math.floor(spr.naturalWidth / cols);
        const fh = spr.naturalHeight;
        const fi = pr.vx < 0 ? 1 : 0;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(spr, fi * fw, 0, fw, fh, dx, dy, drawW, drawH);
        ctx.restore();
        ctx.imageSmoothingEnabled = false;
      } else {
        ctx.fillStyle = "#f1c40f";
        ctx.fillRect(pr.x, pr.y + 4, pr.w, 8);
        ctx.fillStyle = "#e74c3c";
        ctx.fillRect(pr.vx < 0 ? pr.x + pr.w - 6 : pr.x, pr.y + 2, 6, 12);
      }
    });
  };

  function rects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  global.UnifesoGame = Game;
})(window);
