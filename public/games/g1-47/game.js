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

// Direction icons
const directionIcons = {
    'up': '⬆️',
    'down': '⬇️',
    'left': '⬅️',
    'right': '➡️'
};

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
        selectionValue.textContent = 'Choose direction and steps';
        selectionValue.className = 'selection-value';
    } else if (!currentSelection.count) {
        const icon = directionIcons[currentSelection.direction];
        selectionValue.textContent = `${icon} ${currentSelection.direction.toUpperCase()} - Now choose steps`;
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
}

// Update command display
function updateCommandDisplay() {
    const display = document.getElementById('commandDisplay');

    if (commands.length === 0) {
        display.innerHTML = '<div class="command-placeholder">Add commands below...</div>';
    } else {
        display.innerHTML = '';
        commands.forEach((cmd, index) => {
            const commandItem = document.createElement('div');
            commandItem.className = 'command-item';

            const icon = directionIcons[cmd.direction];

            commandItem.innerHTML = `
                <span class="command-number">${index + 1}.</span>
                ${icon} ${cmd.direction.toUpperCase()}
                <span class="command-count">x${cmd.count}</span>
            `;
            display.appendChild(commandItem);
        });
    }
}

// Clear all commands
function clearCommands() {
    commands = [];
    currentSelection = { direction: null, count: null };
    updateCommandDisplay();
    updateSelectionDisplay();
    document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('selected'));
}

// Undo last command
function undoLastCommand() {
    if (commands.length > 0) {
        commands.pop();
        updateCommandDisplay();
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
            if (idx === i) item.classList.add('executing');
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
                await showError('Cat hit the wall! 💥');
                await resetToStart();
                isExecuting = false;
                return;
            }

            // Check obstacles
            if (levelData.obstacles.some(obs => obs.x === newPos.x && obs.y === newPos.y)) {
                await showError('Cat hit a tree! 🌳');
                await resetToStart();
                isExecuting = false;
                return;
            }

            // Move cat
            catPosition = newPos;
            await moveCatSprite();
            await sleep(300);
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
        await showError('Cat didn\'t reach the plate! Try again! 🐱');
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

        setTimeout(resolve, 100);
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
        feedback.textContent = '👑 You completed all levels! You are a Cat Quest Master!';
        feedback.className = 'feedback correct';
    } else {
        feedback.textContent = '🎉 Cat reached the plate! Well done!';
        feedback.className = 'feedback correct';

        // Wait then advance level
        await sleep(2000);

        if (level < Object.keys(levels).length) {
            feedback.textContent = '⭐ Next Level!';
            await sleep(1500);
            level++;
            document.getElementById('level').textContent = level;
            loadLevel(level);
        } else {
            feedback.textContent = '👑 You completed all levels!';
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
