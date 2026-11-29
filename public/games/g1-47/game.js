// Game state
let level = 1;
let currentGrid = [];
let catPosition = { x: 0, y: 0 };
let platePosition = { x: 4, y: 4 };
let commands = [];
let isExecuting = false;
let totalMoves = 0;
let currentSelection = { direction: null, count: null };

// Level configurations
const levels = {
    1: {
        gridSize: 5,
        cat: { x: 0, y: 0 },
        plate: { x: 4, y: 4 },
        obstacles: []
    },
    2: {
        gridSize: 6,
        cat: { x: 0, y: 0 },
        plate: { x: 5, y: 5 },
        obstacles: [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }]
    },
    3: {
        gridSize: 6,
        cat: { x: 0, y: 2 },
        plate: { x: 5, y: 2 },
        obstacles: [{ x: 2, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }, { x: 2, y: 4 }]
    },
    4: {
        gridSize: 7,
        cat: { x: 0, y: 0 },
        plate: { x: 6, y: 6 },
        obstacles: [
            { x: 1, y: 3 }, { x: 2, y: 3 }, { x: 3, y: 3 },
            { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }
        ]
    },
    5: {
        gridSize: 8,
        cat: { x: 0, y: 3 },
        plate: { x: 7, y: 3 },
        obstacles: [
            { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }, { x: 2, y: 4 }, { x: 2, y: 5 },
            { x: 5, y: 1 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 5, y: 4 }, { x: 5, y: 5 }
        ]
    }
};

// Direction icons & Chinese labels
const directionIcons = {
    'up': '⬆️',
    'down': '⬇️',
    'left': '⬅️',
    'right': '➡️'
};

const directionLabels = {
    'up': '上',
    'down': '下',
    'left': '左',
    'right': '右'
};

const STEP_DELAY_MS = 520; // 小猫每步停顿时间（调慢便于看清路径）

// Initialize game
function init() {
    loadLevel(level);
    setupEventListeners();
}

// Setup event listeners
function setupEventListeners() {
    // Direction buttons
    document.querySelectorAll('.dir-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isExecuting) {
                selectDirection(btn.dataset.direction);
                // Highlight selected direction
                document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
            }
        });
    });

    // Number buttons
    document.querySelectorAll('.num-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isExecuting) {
                selectNumber(parseInt(btn.dataset.number));
            }
        });
    });

    // Action buttons
    document.getElementById('executeBtn').addEventListener('click', executeCommands);
    document.getElementById('clearBtn').addEventListener('click', clearCommands);
    document.getElementById('undoBtn').addEventListener('click', undoLastCommand);
    window.addEventListener('resize', renderPathPreview);
}

// Select direction
function selectDirection(direction) {
    currentSelection.direction = direction;
    updateSelectionDisplay();
}

// Select number and add command
function selectNumber(count) {
    if (!currentSelection.direction) {
        // Flash feedback if no direction selected
        const selectionDisplay = document.getElementById('currentSelection');
        selectionDisplay.style.animation = 'shake 0.5s';
        setTimeout(() => {
            selectionDisplay.style.animation = '';
        }, 500);
        return;
    }

    currentSelection.count = count;
    addCommand(currentSelection.direction, currentSelection.count);

    // Reset selection
    currentSelection = { direction: null, count: null };
    document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('selected'));
    updateSelectionDisplay();
}

// Update selection display
function updateSelectionDisplay() {
    const selectionValue = document.getElementById('selectionValue');

    if (!currentSelection.direction) {
        selectionValue.textContent = '请选择方向和步数';
        selectionValue.className = 'selection-value';
    } else if (!currentSelection.count) {
        const icon = directionIcons[currentSelection.direction];
        const label = directionLabels[currentSelection.direction] || currentSelection.direction;
        selectionValue.textContent = `${icon} 向${label} - 请选择步数`;
        selectionValue.className = 'selection-value active';
    }
}

// Load a level
function loadLevel(levelNum) {
    if (!levels[levelNum]) {
        // All levels complete!
        showVictory(true);
        return;
    }

    const levelData = levels[levelNum];

    // Reset state
    commands = [];
    isExecuting = false;
    totalMoves = 0;
    catPosition = { ...levelData.cat };
    platePosition = { ...levelData.plate };
    currentSelection = { direction: null, count: null };

    // Update UI
    document.getElementById('level').textContent = levelNum;
    document.getElementById('moveCount').textContent = totalMoves;
    document.getElementById('feedback').textContent = '';
    document.getElementById('feedback').className = 'feedback';

    // Clear command display and selection
    updateCommandDisplay();
    updateSelectionDisplay();
    document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('selected'));

    // Generate grid
    generateGrid(levelData);
    renderPathPreview();
}

// Generate game grid
function generateGrid(levelData) {
    const grid = document.getElementById('gameGrid');
    grid.innerHTML = '';
    grid.style.gridTemplateColumns = `repeat(${levelData.gridSize}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${levelData.gridSize}, 1fr)`;

    currentGrid = [];

    for (let y = 0; y < levelData.gridSize; y++) {
        currentGrid[y] = [];
        for (let x = 0; x < levelData.gridSize; x++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            cell.dataset.x = x;
            cell.dataset.y = y;

            // Check if obstacle
            if (levelData.obstacles.some(obs => obs.x === x && obs.y === y)) {
                cell.classList.add('obstacle');
                cell.innerHTML = '🌳';
            }
            // Check if cat position
            else if (x === catPosition.x && y === catPosition.y) {
                cell.classList.add('cat-cell');
                cell.innerHTML = '<img src="images/cat.png" class="cat-sprite" id="catSprite">';
            }
            // Check if plate position
            else if (x === platePosition.x && y === platePosition.y) {
                cell.classList.add('plate-cell');
                cell.innerHTML = '<img src="images/cat_plate.png" class="plate-sprite">';
            }

            grid.appendChild(cell);
            currentGrid[y][x] = cell;
        }
    }
}

// Add command to queue
function addCommand(direction, count) {
    commands.push({ direction, count });
    updateCommandDisplay();
    renderPathPreview();
}

// Update command display
function updateCommandDisplay() {
    const display = document.getElementById('commandDisplay');

    if (commands.length === 0) {
        display.innerHTML = '<div class="command-placeholder">请先选择方向和步数添加指令...</div>';
    } else {
        display.innerHTML = '';
        commands.forEach((cmd, index) => {
            const commandItem = document.createElement('div');
            commandItem.className = 'command-item';

            const icon = directionIcons[cmd.direction];
            const label = directionLabels[cmd.direction] || cmd.direction;

            commandItem.innerHTML = `
                <span class="command-number">${index + 1}.</span>
                <span class="command-dir">${icon} 向${label}</span>
                <span class="command-count">${cmd.count}步</span>
            `;
            display.appendChild(commandItem);
        });
        display.scrollTop = display.scrollHeight;
    }
}

// 在左侧网格上绘制虚拟预览路径（不覆盖小猫格，每段独立虚线 + 独立循环方向箭头）
function renderPathPreview() {
    const grid = document.getElementById('gameGrid');
    const levelData = levels[level];
    if (!grid || !levelData || !currentGrid.length) return;

    // 清除旧的预览高亮与 SVG 连线
    const oldSvg = grid.querySelector('.path-preview-svg');
    if (oldSvg) oldSvg.remove();
    grid.querySelectorAll('.grid-cell').forEach(cell => {
        cell.classList.remove('path-preview-cell', 'path-preview-end', 'path-preview-blocked');
    });

    if (commands.length === 0) return;

    // 按每条指令拆分成独立线段（每段记录起点格、终点格、方向、是否受阻）
    let x = levelData.cat.x;
    let y = levelData.cat.y;
    const segments = [];
    let hitBlocked = false;
    let lastValidPt = null;

    for (let cmdIdx = 0; cmdIdx < commands.length; cmdIdx++) {
        if (hitBlocked) break;
        const cmd = commands[cmdIdx];
        const segCells = [];
        const prevAnchor = { x, y };
        let segBlocked = false;

        for (let s = 0; s < cmd.count; s++) {
            let nx = x;
            let ny = y;
            if (cmd.direction === 'up') ny--;
            else if (cmd.direction === 'down') ny++;
            else if (cmd.direction === 'left') nx--;
            else if (cmd.direction === 'right') nx++;

            // 越界判断
            if (nx < 0 || nx >= levelData.gridSize || ny < 0 || ny >= levelData.gridSize) {
                if (currentGrid[y] && currentGrid[y][x]) {
                    currentGrid[y][x].classList.add('path-preview-blocked');
                }
                segBlocked = true;
                hitBlocked = true;
                break;
            }

            // 撞树判断
            const isObs = levelData.obstacles.some(obs => obs.x === nx && obs.y === ny);
            if (isObs) {
                segCells.push({ x: nx, y: ny, blocked: true });
                if (currentGrid[ny] && currentGrid[ny][nx]) {
                    currentGrid[ny][nx].classList.add('path-preview-blocked');
                }
                segBlocked = true;
                hitBlocked = true;
                break;
            }

            x = nx;
            y = ny;
            segCells.push({ x, y, blocked: false });
            lastValidPt = { x, y };
            if (currentGrid[y] && currentGrid[y][x]) {
                currentGrid[y][x].classList.add('path-preview-cell');
            }
        }

        if (segCells.length > 0) {
            segments.push({
                isFirst: cmdIdx === 0,
                direction: cmd.direction,
                prevAnchor,
                cells: segCells,
                blocked: segBlocked
            });
        }
    }

    // 标记预测终点格
    if (lastValidPt && !hitBlocked && currentGrid[lastValidPt.y] && currentGrid[lastValidPt.y][lastValidPt.x]) {
        currentGrid[lastValidPt.y][lastValidPt.x].classList.add('path-preview-end');
    }

    if (segments.length === 0) return;

    const gridRect = grid.getBoundingClientRect();
    if (!gridRect.width || !gridRect.height) return;

    const getCellCenter = (gx, gy) => {
        const cell = currentGrid[gy][gx];
        const r = cell.getBoundingClientRect();
        return {
            cx: r.left - gridRect.left + r.width / 2,
            cy: r.top - gridRect.top + r.height / 2,
            w: r.width,
            h: r.height
        };
    };

    const dirVec = {
        right: { dx: 1, dy: 0, angle: 0 },
        down:  { dx: 0, dy: 1, angle: 90 },
        left:  { dx: -1, dy: 0, angle: 180 },
        up:    { dx: 0, dy: -1, angle: -90 }
    };

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'path-preview-svg');
    svg.setAttribute('viewBox', `0 0 ${gridRect.width} ${gridRect.height}`);

    segments.forEach((seg, segIdx) => {
        const vec = dirVec[seg.direction] || dirVec.right;
        const firstCell = seg.cells[0];
        const lastCell = seg.cells[seg.cells.length - 1];
        const firstC = getCellCenter(firstCell.x, firstCell.y);
        const lastC = getCellCenter(lastCell.x, lastCell.y);

        // 第一段从小猫的下一格开始（绝不压在小猫身上）；后续段从上一段的终点拐角衔接
        let x1, y1, x2, y2;
        if (seg.isFirst) {
            if (seg.cells.length === 1) {
                // 仅走 1 格时，在该格内沿移动方向画一段短线与箭头
                x1 = firstC.cx - vec.dx * firstC.w * 0.34;
                y1 = firstC.cy - vec.dy * firstC.h * 0.34;
                x2 = firstC.cx + vec.dx * firstC.w * 0.28;
                y2 = firstC.cy + vec.dy * firstC.h * 0.28;
            } else {
                x1 = firstC.cx;
                y1 = firstC.cy;
                x2 = lastC.cx;
                y2 = lastC.cy;
            }
        } else {
            const anchorC = getCellCenter(seg.prevAnchor.x, seg.prevAnchor.y);
            x1 = anchorC.cx;
            y1 = anchorC.cy;
            x2 = lastC.cx;
            y2 = lastC.cy;
        }

        const segColor = seg.blocked ? '#ef4444' : '#0284c7';

        // 本段独立虚线
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', x1.toFixed(1));
        line.setAttribute('y1', y1.toFixed(1));
        line.setAttribute('x2', x2.toFixed(1));
        line.setAttribute('y2', y2.toFixed(1));
        line.setAttribute('stroke', segColor);
        line.setAttribute('stroke-width', '4');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('stroke-dasharray', '7 6');
        line.setAttribute('opacity', '0.88');
        svg.appendChild(line);

        // 本段途经格圆点
        seg.cells.forEach((cellPt, idx) => {
            const c = getCellCenter(cellPt.x, cellPt.y);
            const isOverallLast = segIdx === segments.length - 1 && idx === seg.cells.length - 1;
            const dot = document.createElementNS(svgNS, 'circle');
            dot.setAttribute('cx', c.cx.toFixed(1));
            dot.setAttribute('cy', c.cy.toFixed(1));
            dot.setAttribute('r', isOverallLast ? '6.5' : '3.5');
            dot.setAttribute('fill', cellPt.blocked ? '#ef4444' : isOverallLast ? '#0ea5e9' : '#38bdf8');
            dot.setAttribute('stroke', '#ffffff');
            dot.setAttribute('stroke-width', '2');
            svg.appendChild(dot);
        });

        // 本段独立循环移动的方向箭头（到线头后自动回到本段起点重新移动）
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        if (segLen > 4) {
            const dur = Math.max(0.9, Math.min(2.6, segLen / 95)).toFixed(2) + 's';
            const arrowGroup = document.createElementNS(svgNS, 'g');

            const arrowPoly = document.createElementNS(svgNS, 'polygon');
            arrowPoly.setAttribute('points', '9,0 -6,-6.5 -2.5,0 -6,6.5');
            arrowPoly.setAttribute('fill', seg.blocked ? '#dc2626' : '#0369a1');
            arrowPoly.setAttribute('stroke', '#ffffff');
            arrowPoly.setAttribute('stroke-width', '1.8');
            arrowPoly.setAttribute('stroke-linejoin', 'round');
            arrowPoly.setAttribute('transform', `rotate(${vec.angle})`);
            arrowGroup.appendChild(arrowPoly);

            const anim = document.createElementNS(svgNS, 'animateMotion');
            anim.setAttribute('dur', dur);
            anim.setAttribute('repeatCount', 'indefinite');
            anim.setAttribute('path', `M ${x1.toFixed(1)},${y1.toFixed(1)} L ${x2.toFixed(1)},${y2.toFixed(1)}`);
            arrowGroup.appendChild(anim);

            svg.appendChild(arrowGroup);
        }
    });

    grid.appendChild(svg);
}

// Clear all commands
function clearCommands() {
    if (isExecuting) return;
    commands = [];
    currentSelection = { direction: null, count: null };
    updateCommandDisplay();
    updateSelectionDisplay();
    document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('selected'));
    renderPathPreview();
}

// Undo last command
function undoLastCommand() {
    if (isExecuting) return;
    if (commands.length > 0) {
        commands.pop();
        updateCommandDisplay();
        renderPathPreview();
    }
}

// Execute commands
async function executeCommands() {
    if (commands.length === 0 || isExecuting) return;

    isExecuting = true;
    totalMoves++;
    document.getElementById('moveCount').textContent = totalMoves;

    // Reset cat position
    const levelData = levels[level];
    catPosition = { ...levelData.cat };

    // Execute each command with animation
    for (let i = 0; i < commands.length; i++) {
        const command = commands[i];

        // Highlight current command
        const commandItems = document.querySelectorAll('.command-item');
        commandItems.forEach((item, idx) => {
            item.classList.remove('executing');
            if (idx === i) {
                item.classList.add('executing');
                item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        });

        // Execute the command count times
        for (let step = 0; step < command.count; step++) {
            // Calculate new position
            let newPos = { ...catPosition };
            switch (command.direction) {
                case 'up':
                    newPos.y--;
                    break;
                case 'down':
                    newPos.y++;
                    break;
                case 'left':
                    newPos.x--;
                    break;
                case 'right':
                    newPos.x++;
                    break;
            }

            // Check bounds
            if (newPos.x < 0 || newPos.x >= levelData.gridSize ||
                newPos.y < 0 || newPos.y >= levelData.gridSize) {
                await showError('小猫撞到墙壁啦！💥');
                await resetToStart();
                isExecuting = false;
                return;
            }

            // Check obstacles
            if (levelData.obstacles.some(obs => obs.x === newPos.x && obs.y === newPos.y)) {
                await showError('小猫撞到大树啦！🌳');
                await resetToStart();
                isExecuting = false;
                return;
            }

            // Move cat
            catPosition = newPos;
            await moveCatSprite();
            await sleep(STEP_DELAY_MS);
        }
    }

    // Clear command highlighting
    document.querySelectorAll('.command-item').forEach(item => {
        item.classList.remove('executing');
    });

    // Check if reached plate
    if (catPosition.x === platePosition.x && catPosition.y === platePosition.y) {
        await showVictory(false);
    } else {
        await showError('小猫还没走到盘子那里，再试一次吧！🐱');
        await resetToStart();
    }

    isExecuting = false;
}

// Move cat sprite on grid
function moveCatSprite() {
    return new Promise(resolve => {
        // Remove cat from old position
        document.querySelectorAll('.cat-cell').forEach(cell => {
            cell.classList.remove('cat-cell');
            cell.innerHTML = '';
        });

        // Add cat to new position
        const newCell = currentGrid[catPosition.y][catPosition.x];

        // Check if it's the plate position
        if (catPosition.x === platePosition.x && catPosition.y === platePosition.y) {
            newCell.innerHTML = '<img src="images/eating_cat.png" class="cat-sprite eating" id="catSprite">';
        } else {
            newCell.classList.add('cat-cell');
            newCell.innerHTML = '<img src="images/cat.png" class="cat-sprite" id="catSprite">';
        }

        setTimeout(resolve, 160);
    });
}

// Show error message
function showError(message) {
    return new Promise(resolve => {
        const feedback = document.getElementById('feedback');
        feedback.textContent = message;
        feedback.className = 'feedback wrong';
        setTimeout(resolve, 1500);
    });
}

// Show victory
async function showVictory(allComplete) {
    const feedback = document.getElementById('feedback');

    if (allComplete) {
        feedback.textContent = '👑 恭喜通关全部关卡！你是小猫路径大师！';
        feedback.className = 'feedback correct';
    } else {
        feedback.textContent = '🎉 小猫成功吃到猫粮啦！干得漂亮！';
        feedback.className = 'feedback correct';

        // Wait then advance level
        await sleep(2000);

        if (level < Object.keys(levels).length) {
            feedback.textContent = '⭐ 即将进入下一关！';
            await sleep(1500);
            level++;
            document.getElementById('level').textContent = level;
            loadLevel(level);
        } else {
            feedback.textContent = '👑 恭喜你完成了全部关卡！';
        }
    }
}

// Reset cat to start position
async function resetToStart() {
    await sleep(1000);
    const levelData = levels[level];
    catPosition = { ...levelData.cat };
    await moveCatSprite();

    // Clear command highlighting
    document.querySelectorAll('.command-item').forEach(item => {
        item.classList.remove('executing');
    });
}

// Sleep utility
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Start game when page loads
window.onload = init;
