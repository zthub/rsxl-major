Math.minmax = (value, limit) => {
  return Math.max(Math.min(value, limit), -limit);
};

const distance2D = (p1, p2) => {
  return Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
};

// Angle between two points
const getAngle = (p1, p2) => {
  return Math.atan2(p2.y - p1.y, p2.x - p1.x);
};

// The closest a ball and a wall cap can be
const closestItCanBe = (cap, ball) => {
  const angle = getAngle(cap, ball);

  const deltaX = Math.cos(angle) * (wallW / 2 + ballSize / 2);
  const deltaY = Math.sin(angle) * (wallW / 2 + ballSize / 2);

  return { x: cap.x + deltaX, y: cap.y + deltaY };
};

// Roll the ball around the wall cap
const rollAroundCap = (cap, ball) => {
  // The direction the ball can't move any further because the wall holds it back
  const impactAngle = getAngle(ball, cap);

  // The direction the ball wants to move based on its velocity
  const heading = getAngle(
    { x: 0, y: 0 },
    { x: ball.velocityX, y: ball.velocityY }
  );

  // The angle between the impact direction and the ball's desired direction
  const impactHeadingAngle = impactAngle - heading;

  // Velocity distance if not hit would have occurred
  const velocityMagnitude = distance2D(
    { x: 0, y: 0 },
    { x: ball.velocityX, y: ball.velocityY }
  );
  // Velocity component diagonal to the impact
  const velocityMagnitudeDiagonalToTheImpact =
    Math.sin(impactHeadingAngle) * velocityMagnitude;

  // How far should the ball be from the wall cap
  const closestDistance = wallW / 2 + ballSize / 2;

  const rotationAngle = Math.atan(
    velocityMagnitudeDiagonalToTheImpact / closestDistance
  );

  const deltaFromCap = {
    x: Math.cos(impactAngle + Math.PI - rotationAngle) * closestDistance,
    y: Math.sin(impactAngle + Math.PI - rotationAngle) * closestDistance,
  };

  const x = ball.x;
  const y = ball.y;
  const velocityX = ball.x - (cap.x + deltaFromCap.x);
  const velocityY = ball.y - (cap.y + deltaFromCap.y);
  const nextX = x + velocityX;
  const nextY = y + velocityY;

  return { x, y, velocityX, velocityY, nextX, nextY };
};

// Decreases the absolute value of a number but keeps its sign, doesn't go below abs 0
const slow = (number, difference) => {
  if (Math.abs(number) <= difference) return 0;
  if (number > difference) return number - difference;
  return number + difference;
};

const pathW = 25; // Path width
const wallW = 10; // Wall width
const ballSize = 10; // Width and height of the ball
const holeSize = 18;
const MAZE_WIDTH = 350;
const MAZE_HEIGHT = 315;
const END_RADIUS = 65 / 2;
const debugMode = false;

const BORDER_WALLS = [
  { column: 0, row: 0, horizontal: true, length: 10 },
  { column: 0, row: 0, horizontal: false, length: 9 },
  { column: 0, row: 9, horizontal: true, length: 10 },
  { column: 10, row: 0, horizontal: false, length: 9 },
];

/**
 * Convert ASCII horizontal/vertical wall strings into merged grid wall segments.
 * hLines: 8 strings of length 10 for rows 1..8 ('-' = wall, ' ' = open)
 * vLines: 9 strings of length 9 for cols 1..9 ('|' = wall, ' ' = open)
 */
function gridToWalls(hLines, vLines) {
  const result = BORDER_WALLS.map((w) => ({ ...w }));
  for (let r = 1; r <= 8; r++) {
    const line = hLines[r - 1];
    let c = 0;
    while (c < 10) {
      if (line[c] === "-") {
        let len = 0;
        while (c + len < 10 && line[c + len] === "-") len++;
        result.push({ column: c, row: r, horizontal: true, length: len });
        c += len;
      } else {
        c++;
      }
    }
  }
  for (let c = 1; c <= 9; c++) {
    let r = 0;
    while (r < 9) {
      if (vLines[r][c - 1] === "|") {
        let len = 0;
        while (r + len < 9 && vLines[r + len][c - 1] === "|") len++;
        result.push({ column: c, row: r, horizontal: false, length: len });
        r += len;
      } else {
        r++;
      }
    }
  }
  return result;
}

const MAPS = [
  {
    id: "classic",
    name: "经典迷宫",
    balls: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
    ],
    walls: [
      // Border
      ...BORDER_WALLS.map((w) => ({ ...w })),

      // Horizontal lines starting in 1st column
      { column: 0, row: 6, horizontal: true, length: 1 },
      { column: 0, row: 8, horizontal: true, length: 1 },

      // Horizontal lines starting in 2nd column
      { column: 1, row: 1, horizontal: true, length: 2 },
      { column: 1, row: 7, horizontal: true, length: 1 },

      // Horizontal lines starting in 3rd column
      { column: 2, row: 2, horizontal: true, length: 2 },
      { column: 2, row: 4, horizontal: true, length: 1 },
      { column: 2, row: 5, horizontal: true, length: 1 },
      { column: 2, row: 6, horizontal: true, length: 1 },

      // Horizontal lines starting in 4th column
      { column: 3, row: 3, horizontal: true, length: 1 },
      { column: 3, row: 8, horizontal: true, length: 3 },

      // Horizontal lines starting in 5th column
      { column: 4, row: 6, horizontal: true, length: 1 },

      // Horizontal lines starting in 6th column
      { column: 5, row: 2, horizontal: true, length: 2 },
      { column: 5, row: 7, horizontal: true, length: 1 },

      // Horizontal lines starting in 7th column
      { column: 6, row: 1, horizontal: true, length: 1 },
      { column: 6, row: 6, horizontal: true, length: 2 },

      // Horizontal lines starting in 8th column
      { column: 7, row: 3, horizontal: true, length: 2 },
      { column: 7, row: 7, horizontal: true, length: 2 },

      // Horizontal lines starting in 9th column
      { column: 8, row: 1, horizontal: true, length: 1 },
      { column: 8, row: 2, horizontal: true, length: 1 },
      { column: 8, row: 4, horizontal: true, length: 2 },
      { column: 8, row: 8, horizontal: true, length: 2 },

      // Vertical lines after the 1st column
      { column: 1, row: 1, horizontal: false, length: 2 },
      { column: 1, row: 4, horizontal: false, length: 2 },

      // Vertical lines after the 2nd column
      { column: 2, row: 2, horizontal: false, length: 2 },
      { column: 2, row: 5, horizontal: false, length: 1 },
      { column: 2, row: 7, horizontal: false, length: 2 },

      // Vertical lines after the 3rd column
      { column: 3, row: 0, horizontal: false, length: 1 },
      { column: 3, row: 4, horizontal: false, length: 1 },
      { column: 3, row: 6, horizontal: false, length: 2 },

      // Vertical lines after the 4th column
      { column: 4, row: 1, horizontal: false, length: 2 },
      { column: 4, row: 6, horizontal: false, length: 1 },

      // Vertical lines after the 5th column
      { column: 5, row: 0, horizontal: false, length: 2 },
      { column: 5, row: 6, horizontal: false, length: 1 },
      { column: 5, row: 8, horizontal: false, length: 1 },

      // Vertical lines after the 6th column
      { column: 6, row: 4, horizontal: false, length: 1 },
      { column: 6, row: 6, horizontal: false, length: 1 },

      // Vertical lines after the 7th column
      { column: 7, row: 1, horizontal: false, length: 4 },
      { column: 7, row: 7, horizontal: false, length: 2 },

      // Vertical lines after the 8th column
      { column: 8, row: 2, horizontal: false, length: 1 },
      { column: 8, row: 4, horizontal: false, length: 2 },

      // Vertical lines after the 9th column
      { column: 9, row: 1, horizontal: false, length: 1 },
      { column: 9, row: 5, horizontal: false, length: 2 },
    ],
    holes: [
      { column: 0, row: 5 },
      { column: 2, row: 0 },
      { column: 2, row: 4 },
      { column: 4, row: 6 },
      { column: 6, row: 2 },
      { column: 6, row: 8 },
      { column: 8, row: 1 },
      { column: 8, row: 2 },
    ],
  },
  {
    id: "spiral",
    name: "螺旋回廊",
    balls: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
    ],
    walls: gridToWalls(
      [
        " -------- ",
        "  ------  ",
        "   ---  - ",
        " -        ",
        "        - ",
        " -  ---   ",
        "  ------  ",
        " -------- ",
      ],
      [
        "    |    ",
        "| |      ",
        "| |   | |",
        "| |     |",
        "| |   | |",
        "|     | |",
        "| |   | |",
        "      | |",
        "    |    ",
      ]
    ),
    holes: [
      { column: 4, row: 0 },
      { column: 5, row: 8 },
      { column: 1, row: 1 },
      { column: 8, row: 7 },
      { column: 1, row: 4 },
      { column: 8, row: 4 },
      { column: 2, row: 2 },
      { column: 7, row: 6 },
    ],
  },
  {
    id: "courtyard",
    name: "四方城门",
    balls: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
    ],
    walls: gridToWalls(
      [
        " -- -- -- ",
        "--- -- ---",
        "  -----   ",
        "-       - ",
        " -       -",
        "   -----  ",
        "--- -- ---",
        " -- -- -- ",
      ],
      [
        "  | | |  ",
        "    |    ",
        " |     | ",
        "|  | |  |",
        "  |   |  ",
        "|  | |  |",
        " |     | ",
        "    |    ",
        "  | | |  ",
      ]
    ),
    holes: [
      { column: 3, row: 0 },
      { column: 6, row: 0 },
      { column: 0, row: 3 },
      { column: 9, row: 3 },
      { column: 0, row: 5 },
      { column: 9, row: 5 },
      { column: 3, row: 8 },
      { column: 6, row: 8 },
    ],
  },
  {
    id: "serpentine",
    name: "曲折蛇道",
    balls: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
    ],
    walls: gridToWalls(
      [
        "--- -- ---",
        " ---  --- ",
        "--- -- ---",
        " --    -- ",
        " --    -- ",
        "--- -- ---",
        " ---  --- ",
        "--- -- ---",
      ],
      [
        "    |    ",
        "   | |   ",
        "    |    ",
        "   | |   ",
        "  |   |  ",
        "   | |   ",
        "    |    ",
        "   | |   ",
        "    |    ",
      ]
    ),
    holes: [
      { column: 4, row: 0 },
      { column: 5, row: 0 },
      { column: 4, row: 2 },
      { column: 5, row: 2 },
      { column: 0, row: 4 },
      { column: 9, row: 4 },
      { column: 4, row: 6 },
      { column: 5, row: 6 },
      { column: 4, row: 8 },
      { column: 5, row: 8 },
    ],
  },
  {
    id: "diamond",
    name: "菱形要塞",
    balls: [
      { column: 0, row: 4 },
      { column: 9, row: 4 },
      { column: 4, row: 0 },
      { column: 5, row: 8 },
    ],
    walls: gridToWalls(
      [
        " -- -- -- ",
        " -  -   - ",
        " - -  - - ",
        " --    -  ",
        "  -    -- ",
        " - -  - - ",
        " -   -  - ",
        " -- -- -- ",
      ],
      [
        " |  |  | ",
        "|       |",
        " | | | | ",
        "| |   | |",
        " |     | ",
        "| |   | |",
        " | | | | ",
        "|       |",
        " |  |  | ",
      ]
    ),
    holes: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
      { column: 4, row: 2 },
      { column: 5, row: 6 },
      { column: 1, row: 3 },
      { column: 8, row: 5 },
    ],
  },
  {
    id: "citadel",
    name: "双环玄阵",
    balls: [
      { column: 0, row: 0 },
      { column: 9, row: 0 },
      { column: 0, row: 8 },
      { column: 9, row: 8 },
    ],
    walls: gridToWalls(
      [
        " --- ---- ",
        "  --  --  ",
        "   -  -   ",
        " -      - ",
        "  -    -  ",
        "  --  --  ",
        " -- -- -- ",
        " ---- --- ",
      ],
      [
        "  |  |   ",
        "|   |   |",
        "| |   |  ",
        "  |   | |",
        "| |   | |",
        "| |   |  ",
        "  |   | |",
        "|   |   |",
        "   |  |  ",
      ]
    ),
    holes: [
      { column: 2, row: 0 },
      { column: 7, row: 8 },
      { column: 5, row: 0 },
      { column: 4, row: 8 },
      { column: 3, row: 2 },
      { column: 6, row: 6 },
      { column: 2, row: 2 },
      { column: 7, row: 6 },
      { column: 2, row: 5 },
      { column: 7, row: 3 },
    ],
  },
];

window.MAPS = MAPS;

const mazeElement = document.getElementById("maze");
const joystickElement = document.getElementById("joystick");
const joystickHeadElement = document.getElementById("joystick-head");
const noteTextElement = document.getElementById("noteText");
const noteActionsElement = document.getElementById("noteActions");
const prevMapBtn = document.getElementById("prevMapBtn");
const nextMapBtn = document.getElementById("nextMapBtn");
const mapBadgeElement = document.getElementById("mapBadge");
const mapNameElement = document.getElementById("mapName");
const mapDotsElement = document.getElementById("mapDots");
const easyModeBtn = document.getElementById("easyModeBtn");
const hardModeBtn = document.getElementById("hardModeBtn");

const MODE_STORAGE_KEY = "rsxl_tilting_maze_hard_mode";
const MAP_STORAGE_KEY = "rsxl_tilting_maze_map_index";
const CLEARED_STORAGE_KEY = "rsxl_tilting_maze_cleared";

function readSavedHardMode() {
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function saveHardMode(value) {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, value ? "1" : "0");
  } catch (_) {}
}

function readSavedMapIndex() {
  try {
    const raw = parseInt(localStorage.getItem(MAP_STORAGE_KEY) || "0", 10);
    if (!Number.isFinite(raw) || raw < 0 || raw >= MAPS.length) return 0;
    return raw;
  } catch (_) {
    return 0;
  }
}

function saveMapIndex(index) {
  try {
    localStorage.setItem(MAP_STORAGE_KEY, String(index));
  } catch (_) {}
}

function readClearedState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLEARED_STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveClearedState(state) {
  try {
    localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

let currentMapIndex = readSavedMapIndex();
let hardMode = readSavedHardMode();
let clearedState = readClearedState();
let gameStatus = "ready"; // "ready" | "playing" | "won" | "lost"
let animationFrameId = null;

let previousTimestamp;
let gameInProgress = false;
let mouseStartX;
let mouseStartY;
let accelerationX;
let accelerationY;
let frictionX;
let frictionY;

let walls = [];
let wallElements = [];
let holes = [];
let holeElements = [];
let balls = [];
let ballElements = [];

function setMode(nextHardMode) {
  hardMode = Boolean(nextHardMode);
  saveHardMode(hardMode);
  resetGame();
}

function setMap(nextIndex) {
  currentMapIndex = ((nextIndex % MAPS.length) + MAPS.length) % MAPS.length;
  saveMapIndex(currentMapIndex);
  resetGame();
}

function updateTopControlsUI() {
  const currentMap = MAPS[currentMapIndex];
  mapBadgeElement.textContent = `地图 ${currentMapIndex + 1}/${MAPS.length}`;
  mapNameElement.textContent = currentMap.name;

  easyModeBtn.classList.toggle("is-active", !hardMode);
  easyModeBtn.setAttribute("aria-pressed", String(!hardMode));
  hardModeBtn.classList.toggle("is-active", hardMode);
  hardModeBtn.setAttribute("aria-pressed", String(hardMode));

  mapDotsElement.innerHTML = "";
  MAPS.forEach((map, index) => {
    const status = clearedState[map.id] || {};
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "map-dot-btn";
    if (index === currentMapIndex) btn.classList.add("is-active");
    if (status.easy) btn.classList.add("cleared-easy");
    if (status.hard) btn.classList.add("cleared-hard");
    btn.textContent = String(index + 1);
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(index === currentMapIndex));

    const parts = [];
    if (status.easy) parts.push("简单已通关");
    if (status.hard) parts.push("困难已通关");
    const label = `地图 ${index + 1}：${map.name}${parts.length ? `（${parts.join(" / ")}）` : ""}`;
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.addEventListener("click", () => setMap(index));
    mapDotsElement.appendChild(btn);
  });
}

function renderNoteActions(buttons) {
  noteActionsElement.innerHTML = "";
  buttons.forEach(({ label, className, onClick }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `note-action-btn ${className || "btn-secondary"}`;
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    noteActionsElement.appendChild(btn);
  });
}

function rebuildMapElements() {
  wallElements.forEach((el) => {
    if (el.parentNode === mazeElement) mazeElement.removeChild(el);
  });
  wallElements = [];

  ballElements.forEach((el) => {
    if (el.parentNode === mazeElement) mazeElement.removeChild(el);
  });
  ballElements = [];

  holeElements.forEach((el) => {
    if (el.parentNode === mazeElement) mazeElement.removeChild(el);
  });
  holeElements = [];

  const currentMap = MAPS[currentMapIndex];

  walls = currentMap.walls.map((wall) => ({
    x: wall.column * (pathW + wallW),
    y: wall.row * (pathW + wallW),
    horizontal: wall.horizontal,
    length: wall.length * (pathW + wallW),
  }));

  walls.forEach(({ x, y, horizontal, length }) => {
    const wall = document.createElement("div");
    wall.setAttribute("class", "wall");
    wall.style.cssText = `
      left: ${x}px;
      top: ${y}px;
      width: ${wallW}px;
      height: ${length}px;
      transform: rotate(${horizontal ? -90 : 0}deg);
    `;
    mazeElement.appendChild(wall);
    wallElements.push(wall);
  });

  holes = currentMap.holes.map((hole) => ({
    x: hole.column * (wallW + pathW) + (wallW / 2 + pathW / 2),
    y: hole.row * (wallW + pathW) + (wallW / 2 + pathW / 2),
  }));

  if (hardMode) {
    holes.forEach(({ x, y }) => {
      const hole = document.createElement("div");
      hole.setAttribute("class", "black-hole");
      hole.style.cssText = `left: ${x}px; top: ${y}px;`;
      mazeElement.appendChild(hole);
      holeElements.push(hole);
    });
  }

  balls = currentMap.balls.map((ball) => ({
    x: ball.column * (wallW + pathW) + (wallW / 2 + pathW / 2),
    y: ball.row * (wallW + pathW) + (wallW / 2 + pathW / 2),
    velocityX: 0,
    velocityY: 0,
  }));

  balls.forEach(({ x, y }) => {
    const ball = document.createElement("div");
    ball.setAttribute("class", "ball");
    ball.style.cssText = `left: ${x}px; top: ${y}px;`;
    mazeElement.appendChild(ball);
    ballElements.push(ball);
  });
}

function getNextMapLabel() {
  return currentMapIndex < MAPS.length - 1 ? "下一张地图 ▶" : "回到地图 1 ▶";
}

function resetGame() {
  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }

  previousTimestamp = undefined;
  gameInProgress = false;
  gameStatus = "ready";
  mouseStartX = undefined;
  mouseStartY = undefined;
  accelerationX = undefined;
  accelerationY = undefined;
  frictionX = undefined;
  frictionY = undefined;

  mazeElement.style.cssText = "transform: rotateY(0deg) rotateX(0deg);";
  joystickHeadElement.style.cssText = `
    left: 0;
    top: 0;
    animation: glow;
    cursor: grab;
  `;

  rebuildMapElements();
  updateTopControlsUI();

  const currentMap = MAPS[currentMapIndex];
  if (hardMode) {
    noteTextElement.innerHTML = `点击摇杆开始！
      <p>🔥 ${currentMap.name} · 困难模式：避开黑洞并将所有小球移到中心。</p>`;
  } else {
    noteTextElement.innerHTML = `点击摇杆开始！
      <p>🌿 ${currentMap.name} · 简单模式：把所有小球移到中心，顶部可切换模式与地图。</p>`;
  }
  noteTextElement.style.opacity = 1;

  renderNoteActions([
    {
      label: "🔄 重玩",
      className: "btn-secondary",
      onClick: () => resetGame(),
    },
  ]);
}

function startJoystick(clientX, clientY) {
  if (gameInProgress) return;
  if (gameStatus === "won" || gameStatus === "lost") {
    resetGame();
  }

  mouseStartX = clientX;
  mouseStartY = clientY;
  gameInProgress = true;
  gameStatus = "playing";
  noteTextElement.style.opacity = 0;
  joystickHeadElement.style.cssText = `
    animation: none;
    cursor: grabbing;
  `;

  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId);
  }
  animationFrameId = window.requestAnimationFrame(main);
}

function moveJoystick(clientX, clientY) {
  if (!gameInProgress) return;

  const mouseDeltaX = -Math.minmax(mouseStartX - clientX, 15);
  const mouseDeltaY = -Math.minmax(mouseStartY - clientY, 15);

  joystickHeadElement.style.cssText = `
    left: ${mouseDeltaX}px;
    top: ${mouseDeltaY}px;
    animation: none;
    cursor: grabbing;
  `;

  const rotationY = mouseDeltaX * 0.8; // Max rotation = 12
  const rotationX = mouseDeltaY * 0.8;

  mazeElement.style.cssText = `
    transform: rotateY(${rotationY}deg) rotateX(${-rotationX}deg);
  `;

  const gravity = 2;
  const friction = 0.01;

  accelerationX = gravity * Math.sin((rotationY / 180) * Math.PI);
  accelerationY = gravity * Math.sin((rotationX / 180) * Math.PI);
  frictionX = gravity * Math.cos((rotationY / 180) * Math.PI) * friction;
  frictionY = gravity * Math.cos((rotationX / 180) * Math.PI) * friction;
}

function stepSimulation(timeElapsed) {
  if (!gameInProgress) return false;

  const maxVelocity = 1.5;
  let hitHoleIndex = -1;

  if (accelerationX !== undefined && accelerationY !== undefined) {
    const velocityChangeX = accelerationX * timeElapsed;
    const velocityChangeY = accelerationY * timeElapsed;
    const frictionDeltaX = frictionX * timeElapsed;
    const frictionDeltaY = frictionY * timeElapsed;

    for (let bi = 0; bi < balls.length; bi++) {
      const ball = balls[bi];

      if (velocityChangeX === 0) {
        ball.velocityX = slow(ball.velocityX, frictionDeltaX);
      } else {
        ball.velocityX = ball.velocityX + velocityChangeX;
        ball.velocityX = Math.max(Math.min(ball.velocityX, maxVelocity), -maxVelocity);
        ball.velocityX =
          ball.velocityX - Math.sign(velocityChangeX) * frictionDeltaX;
        ball.velocityX = Math.minmax(ball.velocityX, maxVelocity);
      }

      if (velocityChangeY === 0) {
        ball.velocityY = slow(ball.velocityY, frictionDeltaY);
      } else {
        ball.velocityY = ball.velocityY + velocityChangeY;
        ball.velocityY =
          ball.velocityY - Math.sign(velocityChangeY) * frictionDeltaY;
        ball.velocityY = Math.minmax(ball.velocityY, maxVelocity);
      }

      ball.nextX = ball.x + ball.velocityX;
      ball.nextY = ball.y + ball.velocityY;

      if (debugMode) console.log("tick", ball);

      walls.forEach((wall, wi) => {
        if (wall.horizontal) {
          if (
            ball.nextY + ballSize / 2 >= wall.y - wallW / 2 &&
            ball.nextY - ballSize / 2 <= wall.y + wallW / 2
          ) {
            const wallStart = { x: wall.x, y: wall.y };
            const wallEnd = { x: wall.x + wall.length, y: wall.y };

            if (
              ball.nextX + ballSize / 2 >= wallStart.x - wallW / 2 &&
              ball.nextX < wallStart.x
            ) {
              const distance = distance2D(wallStart, {
                x: ball.nextX,
                y: ball.nextY,
              });
              if (distance < ballSize / 2 + wallW / 2) {
                if (debugMode && wi > 4)
                  console.warn("too close h head", distance, ball);
                const closest = closestItCanBe(wallStart, {
                  x: ball.nextX,
                  y: ball.nextY,
                });
                const rolled = rollAroundCap(wallStart, {
                  x: closest.x,
                  y: closest.y,
                  velocityX: ball.velocityX,
                  velocityY: ball.velocityY,
                });
                Object.assign(ball, rolled);
              }
            }

            if (
              ball.nextX - ballSize / 2 <= wallEnd.x + wallW / 2 &&
              ball.nextX > wallEnd.x
            ) {
              const distance = distance2D(wallEnd, {
                x: ball.nextX,
                y: ball.nextY,
              });
              if (distance < ballSize / 2 + wallW / 2) {
                if (debugMode && wi > 4)
                  console.warn("too close h tail", distance, ball);
                const closest = closestItCanBe(wallEnd, {
                  x: ball.nextX,
                  y: ball.nextY,
                });
                const rolled = rollAroundCap(wallEnd, {
                  x: closest.x,
                  y: closest.y,
                  velocityX: ball.velocityX,
                  velocityY: ball.velocityY,
                });
                Object.assign(ball, rolled);
              }
            }

            if (ball.nextX >= wallStart.x && ball.nextX <= wallEnd.x) {
              if (ball.nextY < wall.y) {
                ball.nextY = wall.y - wallW / 2 - ballSize / 2;
              } else {
                ball.nextY = wall.y + wallW / 2 + ballSize / 2;
              }
              ball.y = ball.nextY;
              ball.velocityY = -ball.velocityY / 3;

              if (debugMode && wi > 4)
                console.error("crossing h line, HIT", ball);
            }
          }
        } else {
          if (
            ball.nextX + ballSize / 2 >= wall.x - wallW / 2 &&
            ball.nextX - ballSize / 2 <= wall.x + wallW / 2
          ) {
            const wallStart = { x: wall.x, y: wall.y };
            const wallEnd = { x: wall.x, y: wall.y + wall.length };

            if (
              ball.nextY + ballSize / 2 >= wallStart.y - wallW / 2 &&
              ball.nextY < wallStart.y
            ) {
              const distance = distance2D(wallStart, {
                x: ball.nextX,
                y: ball.nextY,
              });
              if (distance < ballSize / 2 + wallW / 2) {
                if (debugMode && wi > 4)
                  console.warn("too close v head", distance, ball);
                const closest = closestItCanBe(wallStart, {
                  x: ball.nextX,
                  y: ball.nextY,
                });
                const rolled = rollAroundCap(wallStart, {
                  x: closest.x,
                  y: closest.y,
                  velocityX: ball.velocityX,
                  velocityY: ball.velocityY,
                });
                Object.assign(ball, rolled);
              }
            }

            if (
              ball.nextY - ballSize / 2 <= wallEnd.y + wallW / 2 &&
              ball.nextY > wallEnd.y
            ) {
              const distance = distance2D(wallEnd, {
                x: ball.nextX,
                y: ball.nextY,
              });
              if (distance < ballSize / 2 + wallW / 2) {
                if (debugMode && wi > 4)
                  console.warn("too close v tail", distance, ball);
                const closest = closestItCanBe(wallEnd, {
                  x: ball.nextX,
                  y: ball.nextY,
                });
                const rolled = rollAroundCap(wallEnd, {
                  x: closest.x,
                  y: closest.y,
                  velocityX: ball.velocityX,
                  velocityY: ball.velocityY,
                });
                Object.assign(ball, rolled);
              }
            }

            if (ball.nextY >= wallStart.y && ball.nextY <= wallEnd.y) {
              if (ball.nextX < wall.x) {
                ball.nextX = wall.x - wallW / 2 - ballSize / 2;
              } else {
                ball.nextX = wall.x + wallW / 2 + ballSize / 2;
              }
              ball.x = ball.nextX;
              ball.velocityX = -ball.velocityX / 3;

              if (debugMode && wi > 4)
                console.error("crossing v line, HIT", ball);
            }
          }
        }
      });

      if (hardMode) {
        for (let hi = 0; hi < holes.length; hi++) {
          const distance = distance2D(holes[hi], {
            x: ball.nextX,
            y: ball.nextY,
          });
          if (distance <= holeSize / 2) {
            hitHoleIndex = hi;
            ball.x = holes[hi].x;
            ball.y = holes[hi].y;
            break;
          }
        }
      }

      if (hitHoleIndex !== -1) break;

      ball.x = ball.x + ball.velocityX;
      ball.y = ball.y + ball.velocityY;
    }

    balls.forEach(({ x, y }, index) => {
      ballElements[index].style.cssText = `left: ${x}px; top: ${y}px;`;
    });
  }

  if (hitHoleIndex !== -1) {
    if (holeElements[hitHoleIndex]) {
      holeElements[hitHoleIndex].classList.add("triggered");
    }
    gameStatus = "lost";
    gameInProgress = false;
    animationFrameId = null;
    noteTextElement.innerHTML = `💥 小球掉进黑洞！
      <p>点击重玩或按空格键再试，也可切换简单模式。</p>`;
    noteTextElement.style.opacity = 1;
    renderNoteActions([
      {
        label: "🔄 重新开始",
        className: "btn-primary",
        onClick: () => resetGame(),
      },
      {
        label: "🌿 切回简单模式",
        className: "btn-easy",
        onClick: () => setMode(false),
      },
    ]);
    if (
      window.__gameBridge &&
      typeof window.__gameBridge.gameOver === "function"
    ) {
      window.__gameBridge.gameOver();
    }
    return false;
  }

  const currentMap = MAPS[currentMapIndex];
  const won = balls.every(
    (ball) =>
      distance2D(ball, { x: MAZE_WIDTH / 2, y: MAZE_HEIGHT / 2 }) < END_RADIUS
  );

  if (won) {
    gameStatus = "won";
    gameInProgress = false;
    animationFrameId = null;

    if (!hardMode) {
      clearedState[currentMap.id] = {
        ...(clearedState[currentMap.id] || {}),
        easy: true,
      };
      saveClearedState(clearedState);
      updateTopControlsUI();

      noteTextElement.innerHTML = `🎉 通关「${currentMap.name}」简单模式！
        <p>可挑战本图困难模式，或进入下一张地图。</p>`;
      noteTextElement.style.opacity = 1;
      renderNoteActions([
        {
          label: "🔥 挑战困难模式",
          className: "btn-hard",
          onClick: () => setMode(true),
        },
        {
          label: getNextMapLabel(),
          className: "btn-primary",
          onClick: () => setMap(currentMapIndex + 1),
        },
        {
          label: "🔄 重玩",
          className: "btn-secondary",
          onClick: () => resetGame(),
        },
      ]);
      if (window.__gameBridge) window.__gameBridge.score(100);
    } else {
      clearedState[currentMap.id] = {
        ...(clearedState[currentMap.id] || {}),
        hard: true,
      };
      saveClearedState(clearedState);
      updateTopControlsUI();

      const allHardCleared = MAPS.every(
        (m) => clearedState[m.id] && clearedState[m.id].hard
      );
      noteTextElement.innerHTML = allHardCleared
        ? `🏆 恭喜！全部 ${MAPS.length} 张地图困难模式已通关！`
        : `🏆 通关「${currentMap.name}」困难模式！<p>点击继续挑战下一张地图！</p>`;
      noteTextElement.style.opacity = 1;
      renderNoteActions([
        {
          label: getNextMapLabel(),
          className: "btn-primary",
          onClick: () => setMap(currentMapIndex + 1),
        },
        {
          label: "🔄 重玩",
          className: "btn-secondary",
          onClick: () => resetGame(),
        },
      ]);
      if (window.__gameBridge) window.__gameBridge.score(200);
    }
    return false;
  }

  return true;
}

function main(timestamp) {
  if (!gameInProgress) {
    animationFrameId = null;
    return;
  }

  if (previousTimestamp === undefined) {
    previousTimestamp = timestamp;
    animationFrameId = window.requestAnimationFrame(main);
    return;
  }

  const timeElapsed = Math.min((timestamp - previousTimestamp) / 16, 2.5);
  previousTimestamp = timestamp;

  const shouldContinue = stepSimulation(timeElapsed);
  if (shouldContinue && gameInProgress) {
    animationFrameId = window.requestAnimationFrame(main);
  }
}

easyModeBtn.addEventListener("click", () => setMode(false));
hardModeBtn.addEventListener("click", () => setMode(true));
prevMapBtn.addEventListener("click", () => setMap(currentMapIndex - 1));
nextMapBtn.addEventListener("click", () => setMap(currentMapIndex + 1));

joystickElement.addEventListener("mousedown", function (event) {
  event.preventDefault();
  startJoystick(event.clientX, event.clientY);
});

window.addEventListener("mousemove", function (event) {
  moveJoystick(event.clientX, event.clientY);
});

joystickElement.addEventListener(
  "touchstart",
  function (event) {
    event.preventDefault();
    const touch = event.changedTouches[0];
    if (touch) startJoystick(touch.clientX, touch.clientY);
  },
  { passive: false }
);

window.addEventListener(
  "touchmove",
  function (event) {
    if (!gameInProgress) return;
    if (
      event.target &&
      event.target.closest &&
      event.target.closest("#top-controls, #note")
    ) {
      return;
    }
    event.preventDefault();
    const touch = event.changedTouches[0];
    if (touch) moveJoystick(touch.clientX, touch.clientY);
  },
  { passive: false }
);

window.addEventListener("keydown", function (event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (
    ![" ", "H", "h", "E", "e", "[", "]", ",", ".", "1", "2", "3", "4", "5", "6"].includes(
      event.key
    )
  ) {
    return;
  }

  event.preventDefault();

  if (event.key === " ") {
    resetGame();
    return;
  }

  if (event.key === "H" || event.key === "h") {
    setMode(true);
    return;
  }

  if (event.key === "E" || event.key === "e") {
    setMode(false);
    return;
  }

  if (event.key === "[" || event.key === ",") {
    setMap(currentMapIndex - 1);
    return;
  }

  if (event.key === "]" || event.key === ".") {
    setMap(currentMapIndex + 1);
    return;
  }

  const num = Number(event.key);
  if (num >= 1 && num <= MAPS.length) {
    setMap(num - 1);
  }
});

window.render_game_to_text = () =>
  JSON.stringify({
    mapIndex: currentMapIndex,
    mapId: MAPS[currentMapIndex].id,
    mapName: MAPS[currentMapIndex].name,
    mapCount: MAPS.length,
    mode: hardMode ? "hard" : "easy",
    status: gameStatus,
    gameInProgress,
    balls: balls.map((b) => ({
      x: Number(b.x.toFixed(1)),
      y: Number(b.y.toFixed(1)),
      vx: Number(b.velocityX.toFixed(2)),
      vy: Number(b.velocityY.toFixed(2)),
    })),
    holesCount: hardMode ? holes.length : 0,
    wallsCount: walls.length,
    cleared: clearedState,
  });

window.advanceTime = (ms) => {
  if (!gameInProgress) return;
  const steps = Math.max(1, Math.round(ms / 16));
  for (let i = 0; i < steps && gameInProgress; i++) {
    stepSimulation(1);
  }
};

resetGame();
