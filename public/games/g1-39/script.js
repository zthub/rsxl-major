// Initialize canvas
var canvas = document.getElementById("canvas");
var ctx = canvas.getContext("2d");

var startBtn = document.getElementById("start-btn");
var pauseBtn = document.getElementById("pause-btn");
var restartBtn = document.getElementById("restart-btn");
var winOverlay = document.getElementById("winOverlay");
var winTitle = document.getElementById("winTitle");
var winScore = document.getElementById("winScore");
var winTip = document.getElementById("winTip");
var winRestartBtn = document.getElementById("winRestartBtn");
var winBackBtn = document.getElementById("winBackBtn");
var leftScoreEl = document.getElementById("leftScore");
var rightScoreEl = document.getElementById("rightScore");
var scoreStatusEl = document.getElementById("scoreStatus");
var winnerText = "先得 10 分获胜";
var animationId;
var gameRunning = false;

startBtn.addEventListener("click", function () {
  if (!gameRunning) {
    // only start the game if gameRunning is false
    gameRunning = true; // set gameRunning to true when the game starts
    loop();
  }
});

pauseBtn.addEventListener("click", function () {
  gameRunning = false;
  cancelAnimationFrame(animationId);
});

restartBtn.addEventListener("click", function () {
  document.location.reload();
});

addEventListener("load", (event) => {
  draw();
});

// Define ball properties
var ballRadius = 10;
var ballX = canvas.width / 2;
var ballY = canvas.height / 2;
var ballSpeedX = 5;
var ballSpeedY = 5;

// Define paddle properties
var paddleHeight = 80;
var paddleWidth = 10;
var leftPaddleY = canvas.height / 2 - paddleHeight / 2;
var rightPaddleY = canvas.height / 2 - paddleHeight / 2;
var paddleSpeed = 10;

// Define score properties
var leftPlayerScore = 0;
var rightPlayerScore = 0;
var maxScore = 10;

function updateScoreboard(winnerName) {
  leftScoreEl.textContent = leftPlayerScore;
  rightScoreEl.textContent = rightPlayerScore;

  if (winnerName) {
    winnerText = winnerName + "获胜！";
    scoreStatusEl.textContent = winnerText;
    scoreStatusEl.classList.add("winner");
    return;
  }

  scoreStatusEl.classList.remove("winner");
  if (leftPlayerScore === rightPlayerScore) {
    winnerText = "当前平分";
  } else if (leftPlayerScore > rightPlayerScore) {
    winnerText = "左侧玩家领先";
  } else {
    winnerText = "右侧玩家领先";
  }
  scoreStatusEl.textContent = winnerText;
}

updateScoreboard();

// Listen for keyboard events
document.addEventListener("keydown", keyDownHandler);
document.addEventListener("keyup", keyUpHandler);

// Handle key press
var upPressed = false;
var downPressed = false;
let wPressed = false;
let sPressed = false;

function keyDownHandler(e) {
  if (e.key === "ArrowUp") {
    upPressed = true;
  } else if (e.key === "ArrowDown") {
    downPressed = true;
  } else if (e.key === "w") {
    wPressed = true;
  } else if (e.key === "s") {
    sPressed = true;
  }
}

// Handle key release
function keyUpHandler(e) {
  if (e.key === "ArrowUp") {
    upPressed = false;
  } else if (e.key === "ArrowDown") {
    downPressed = false;
  } else if (e.key === "w") {
    wPressed = false;
  } else if (e.key === "s") {
    sPressed = false;
  }
}

// Update game state
function update() {
  // Move paddles
  if (upPressed && rightPaddleY > 0) {
    rightPaddleY -= paddleSpeed;
  } else if (downPressed && rightPaddleY + paddleHeight < canvas.height) {
    rightPaddleY += paddleSpeed;
  }

  // Move right paddle based on "w" and "s" keys
  if (wPressed && leftPaddleY > 0) {
    leftPaddleY -= paddleSpeed;
  } else if (sPressed && leftPaddleY + paddleHeight < canvas.height) {
    leftPaddleY += paddleSpeed;
  }

  // Move right paddle automatically based on ball position
  // if (ballY > rightPaddleY + paddleHeight / 2) {
  //   rightPaddleY += paddleSpeed;
  // } else if (ballY < rightPaddleY + paddleHeight / 2) {
  //   rightPaddleY -= paddleSpeed;
  // }

  // Move ball
  ballX += ballSpeedX;
  ballY += ballSpeedY;

  // 检查 if ball collides with top or bottom of canvas
  if (ballY - ballRadius < 0 || ballY + ballRadius > canvas.height) {
    ballSpeedY = -ballSpeedY;
  }

  // 检查 if ball collides with left paddle
  if (
    ballX - ballRadius < paddleWidth &&
    ballY > leftPaddleY &&
    ballY < leftPaddleY + paddleHeight
  ) {
    ballSpeedX = -ballSpeedX;
  }

  // 检查 if ball collides with right paddle
  if (
    ballX + ballRadius > canvas.width - paddleWidth &&
    ballY > rightPaddleY &&
    ballY < rightPaddleY + paddleHeight
  ) {
    ballSpeedX = -ballSpeedX;
  }

  // 检查 if ball goes out of bounds on left or right side of canvas
  if (ballX < 0) {
    rightPlayerScore++;
    updateScoreboard();
    reset();
  } else if (ballX > canvas.width) {
    leftPlayerScore++;
    updateScoreboard();
    reset();
  }

  // 检查 if a player has won
  if (leftPlayerScore === maxScore) {
    playerWin("Left player");
  } else if (rightPlayerScore === maxScore) {
    playerWin("Right player");
  }
}

function playerWin(player) {
  gameRunning = false;
  cancelAnimationFrame(animationId);
  var playerName = player === "Left player" ? "左侧玩家" : "右侧玩家";
  winTitle.textContent = "恭喜！" + playerName + "获胜";
  winScore.textContent = "左侧得分：" + leftPlayerScore + "　右侧得分：" + rightPlayerScore;
  winTip.textContent = playerName + "以 " + leftPlayerScore + " : " + rightPlayerScore + " 赢得本局！";
  updateScoreboard(playerName);
  winOverlay.classList.remove("hidden");
  if (window.__gameBridge && typeof window.__gameBridge.setScore === "function") {
    window.__gameBridge.setScore(leftPlayerScore * 10);
  }
}

// Reset ball to center of screen
function reset() {
  ballX = canvas.width / 2;
  ballY = canvas.height / 2;
  ballSpeedX = -ballSpeedX;
  ballSpeedY = Math.random() * 10 - 5;
}

// Draw objects on canvas
function draw() {
  // 清空 canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#FFF";
  ctx.font = "15px Arial";

  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.strokeStyle = "#FFF"; // Set line color to white
  ctx.stroke();
  ctx.closePath();

  // Draw ball
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.closePath();

  // Draw left paddle
  ctx.fillRect(0, leftPaddleY, paddleWidth, paddleHeight);

  // Draw right paddle
  ctx.fillRect(
    canvas.width - paddleWidth,
    rightPaddleY,
    paddleWidth,
    paddleHeight
  );

  // Draw scores
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = "14px Arial";
  ctx.fillText("左侧：" + leftPlayerScore, 10, 22);
  ctx.textAlign = "right";
  ctx.fillText("右侧：" + rightPlayerScore, canvas.width - 10, 22);
  ctx.textAlign = "center";
  ctx.fillText(winnerText, canvas.width / 2, 22);
  ctx.textAlign = "left";
}

// Game loop
function loop() {
  if (!gameRunning) return;
  update();
  draw();
  animationId = requestAnimationFrame(loop);
}

winRestartBtn.addEventListener("click", function () {
  document.location.reload();
});

winBackBtn.addEventListener("click", function () {
  if (window.__gameBridge && typeof window.__gameBridge.backToList === "function") {
    window.__gameBridge.backToList();
    return;
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.location.href = "../";
      return;
    }
  } catch (_) {}
  window.location.href = "../../";
});
