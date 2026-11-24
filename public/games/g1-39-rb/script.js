// Initialize canvas
var canvas = document.getElementById("canvas");
var ctx = canvas.getContext("2d");

var startBtn = document.getElementById("start-btn");
var pauseBtn = document.getElementById("pause-btn");
var restartBtn = document.getElementById("restart-btn");
var winOverlay = document.getElementById("winOverlay");
var winTitle = document.getElementById("winTitle");
var winPointer = document.getElementById("winPointer");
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

var RED = "#EF4444";
var BLUE = "#3c6fff";
var BG = "#e15ad9";
var GRID = "rgba(64, 16, 79, 0.28)";
var INK = "#40104f";

startBtn.addEventListener("click", function () {
  if (!gameRunning) {
    gameRunning = true;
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
var ballSpeedX = 3;
var ballSpeedY = 2.2;
var maxBallSpeedX = 6;
var maxBallSpeedY = 4.5;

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
    if (winnerName === "左侧玩家") winnerText = "👈 " + winnerName + "获胜！";
    else if (winnerName === "右侧玩家") winnerText = winnerName + "获胜！ 👉";
    else winnerText = winnerName + "获胜！";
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

  // Move left paddle based on "w" and "s" keys
  if (wPressed && leftPaddleY > 0) {
    leftPaddleY -= paddleSpeed;
  } else if (sPressed && leftPaddleY + paddleHeight < canvas.height) {
    leftPaddleY += paddleSpeed;
  }

  // Move ball
  ballX += ballSpeedX;
  ballY += ballSpeedY;

  // Check top/bottom collision
  if (ballY - ballRadius < 0 || ballY + ballRadius > canvas.height) {
    ballSpeedY = -ballSpeedY;
  }

  // Check left paddle collision
  if (
    ballX - ballRadius < paddleWidth &&
    ballY > leftPaddleY &&
    ballY < leftPaddleY + paddleHeight
  ) {
    bounceOffPaddle();
  }

  // Check right paddle collision
  if (
    ballX + ballRadius > canvas.width - paddleWidth &&
    ballY > rightPaddleY &&
    ballY < rightPaddleY + paddleHeight
  ) {
    bounceOffPaddle();
  }

  // Check out of bounds
  if (ballX < 0) {
    rightPlayerScore++;
    updateScoreboard();
    reset();
  } else if (ballX > canvas.width) {
    leftPlayerScore++;
    updateScoreboard();
    reset();
  }

  // Check win
  if (leftPlayerScore === maxScore) {
    playerWin("Left player");
  } else if (rightPlayerScore === maxScore) {
    playerWin("Right player");
  }
}

function playerWin(player) {
  gameRunning = false;
  cancelAnimationFrame(animationId);
  var isLeft = player === "Left player";
  var playerName = isLeft ? "左侧玩家" : "右侧玩家";
  var pointer = isLeft ? "👈" : "👉";
  winPointer.textContent = pointer;
  winTitle.textContent = isLeft
    ? pointer + " 恭喜！" + playerName + "获胜"
    : "恭喜！" + playerName + "获胜 " + pointer;
  winScore.innerHTML = isLeft
    ? '<span class="winner-score">左侧得分：' + leftPlayerScore + '</span>　右侧得分：' + rightPlayerScore
    : '左侧得分：' + leftPlayerScore + '　<span class="winner-score">右侧得分：' + rightPlayerScore + '</span>';
  winTip.textContent = playerName + "以 " + leftPlayerScore + " : " + rightPlayerScore + " 赢得本局！";
  updateScoreboard(playerName);
  winOverlay.classList.remove("hidden");
  if (window.__gameBridge && typeof window.__gameBridge.setScore === "function") {
    window.__gameBridge.setScore(leftPlayerScore * 10);
  }
}

function bounceOffPaddle() {
  ballSpeedX = -ballSpeedX * 1.03;
  ballSpeedY *= 1.02;
  if (Math.abs(ballSpeedX) > maxBallSpeedX) {
    ballSpeedX = Math.sign(ballSpeedX) * maxBallSpeedX;
  }
  if (Math.abs(ballSpeedY) > maxBallSpeedY) {
    ballSpeedY = Math.sign(ballSpeedY) * maxBallSpeedY;
  }
}

// Reset ball to center of screen
function reset() {
  ballX = canvas.width / 2;
  ballY = canvas.height / 2;
  ballSpeedX = -ballSpeedX;
  ballSpeedY = Math.random() * 4.4 - 2.2;
  if (Math.abs(ballSpeedY) < 0.8) {
    ballSpeedY = ballSpeedY >= 0 ? 0.8 : -0.8;
  }
}

// Draw objects on canvas
function draw() {
  // 粉色背景（参考红蓝贪吃蛇）
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 网格线
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  for (var gx = 40; gx < canvas.width; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, canvas.height);
    ctx.stroke();
  }
  for (var gy = 40; gy < canvas.height; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(canvas.width, gy);
    ctx.stroke();
  }

  // 中线
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.strokeStyle = "rgba(64, 16, 79, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 球：左半场红色，右半场蓝色
  ctx.fillStyle = ballX < canvas.width / 2 ? RED : BLUE;
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
  ctx.fill();

  // 高光
  ctx.beginPath();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.arc(ballX - ballRadius * 0.3, ballY - ballRadius * 0.3, ballRadius * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // 左挡板：红色
  ctx.fillStyle = RED;
  ctx.fillRect(0, leftPaddleY, paddleWidth, paddleHeight);

  // 右挡板：蓝色
  ctx.fillStyle = BLUE;
  ctx.fillRect(canvas.width - paddleWidth, rightPaddleY, paddleWidth, paddleHeight);

  // 分数文字
  ctx.fillStyle = INK;
  ctx.font = "bold 14px Arial";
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
