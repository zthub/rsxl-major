const colors = ["green", "red", "yellow", "blue"];
const COLOR_CN = { green: "绿色", red: "红色", yellow: "黄色", blue: "蓝色" };
const MAX_LEVEL = 10;

let gamePattern = [];
let userPattern = [];
let level = 0;
let clickCount = 0;
let gameStarted = false;
// 失败后“重新开始”要回到的关卡；全部通关时回到第 1 关
let retryLevel = 1;

const els = {
  startScreen: document.getElementById("startScreen"),
  levelBtn: document.getElementById("levelBtn"),
  levelPanel: document.getElementById("levelPanel"),
  levelClose: document.getElementById("levelClose"),
  levelButtons: document.getElementById("levelButtons"),
  startBtn: document.getElementById("start-btn"),
  sequenceDisplay: document.getElementById("sequence-display"),
  clickCount: document.getElementById("click-count"),
  status: document.getElementById("status"),
  levelMessage: document.getElementById("level-message"),
  resultPanel: document.getElementById("resultPanel"),
  resultTitle: document.getElementById("resultTitle"),
  answerSeq: document.getElementById("answerSeq"),
  userSeq: document.getElementById("userSeq"),
  resultNote: document.getElementById("resultNote"),
  retryBtn: document.getElementById("retry-btn"),
};

// 生成关卡按钮（1 ~ MAX_LEVEL）
function buildLevelButtons() {
  els.levelButtons.innerHTML = "";
  for (let i = 1; i <= MAX_LEVEL; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level-btn";
    btn.textContent = String(i);
    btn.setAttribute("aria-label", `第 ${i} 关`);
    btn.addEventListener("click", function () {
      closeLevelPanel();
      startGame(i);
    });
    els.levelButtons.appendChild(btn);
  }
}

// 生成一段随机颜色序列，长度为 len，且相邻两个颜色不相同
function randomSequence(len) {
  const seq = [];
  for (let i = 0; i < len; i++) {
    let color = colors[Math.floor(Math.random() * colors.length)];
    if (seq.length && color === seq[seq.length - 1]) {
      color = colors[(colors.indexOf(color) + 1) % colors.length];
    }
    seq.push(color);
  }
  return seq;
}

// 从指定关卡开始（startLevel 为空时从第 1 关开始）
function startGame(startLevel) {
  const target = Math.min(Math.max(startLevel || 1, 1), MAX_LEVEL);
  level = target - 1;
  gamePattern = [];
  userPattern = [];
  clickCount = 0;
  gameStarted = true;

  // 开始后隐藏关卡选择与“开始游戏”按钮
  els.startScreen.hidden = true;
  els.resultPanel.hidden = true;
  closeLevelPanel();
  els.levelMessage.classList.remove("show");
  els.levelMessage.style.display = "none";

  els.clickCount.textContent = clickCount;
  els.sequenceDisplay.textContent = "-";
  showMyTexts();
  nextSequence();
}

function nextSequence() {
  userPattern = [];
  clickCount = 0;
  els.clickCount.textContent = clickCount;
  level++;
  if (level > MAX_LEVEL) {
    finishAllLevels();
    return;
  }
  els.status.textContent = `第 ${level} 关`;

  // Clear the sequence display at the start of each level
  els.sequenceDisplay.textContent = "-";

  // 每关都重新随机生成一整段序列（长度 = 当前关卡数），
  // 避免前面几关的颜色顺序被固定下来、后面几关只是在末尾追加。
  gamePattern = randomSequence(level);

  animateSequence();
}

function animateSequence() {
  let i = 0;
  const interval = setInterval(() => {
    flashButton(gamePattern[i]);
    i++;
    if (i === gamePattern.length) {
      clearInterval(interval);
      enableUserInput();
    }
  }, 700);
}

function flashButton(color) {
  const button = document.getElementById(color);
  if (!button) return;
  button.classList.add("active");
  setTimeout(() => {
    button.classList.remove("active");
  }, 450);
}

function enableUserInput() {
  colors.forEach((color) => {
    // 先解绑再绑定，避免每关叠加监听器导致一次点击被记录多次
    document.getElementById(color).removeEventListener("click", handleUserClick);
    document.getElementById(color).addEventListener("click", handleUserClick);
  });
}

function disableUserInput() {
  colors.forEach((color) => {
    document
      .getElementById(color)
      .removeEventListener("click", handleUserClick);
  });
}

function handleUserClick(event) {
  const clickedColor = event.target.id;
  userPattern.push(clickedColor);
  flashButton(clickedColor);
  clickCount++;
  els.clickCount.textContent = clickCount;

  // Update the current sequence display and set the text color to the box clicked
  const sequenceDisplay = els.sequenceDisplay;
  sequenceDisplay.innerHTML = ""; // Clear the previous content

  // Iterate through the userPattern and display each color with its own color
  userPattern.forEach((color) => {
    const span = document.createElement("span");
    span.style.color = color; // Set the color of the span to match the button color
    span.textContent = color.toUpperCase() + " "; // Convert the color name to uppercase
    sequenceDisplay.appendChild(span); // Append the span to the display
  });

  checkAnswer(userPattern.length - 1);
}

function checkAnswer(currentIndex) {
  if (userPattern[currentIndex] === gamePattern[currentIndex]) {
    if (userPattern.length === gamePattern.length) {
      disableUserInput();
      setTimeout(() => {
        // Show the congrats message when the level is passed
        showCongratsMessage();
        setTimeout(() => {
          hideCongratsMessage();
          nextSequence();
        }, 2000);
      }, 800);
    }
  } else {
    handleFailure(currentIndex);
  }
}

// 失败：展示正确答案与玩家的回答，并提供“重新开始本关”
function handleFailure(wrongIndex) {
  // 失败后立刻停止接收输入，避免继续点击重复触发失败流程
  disableUserInput();
  gameStarted = false;

  const correctColor = gamePattern[wrongIndex];
  els.status.textContent = "游戏结束";

  retryLevel = level;
  els.retryBtn.textContent = "重新开始本关";
  els.resultTitle.textContent = "游戏结束";
  renderSeq(els.answerSeq, gamePattern);
  renderSeq(els.userSeq, userPattern);
  els.resultNote.textContent = `第 ${wrongIndex + 1} 个颜色答错了，正确答案是${
    COLOR_CN[correctColor] || "未知"
  }。`;
  els.resultPanel.hidden = false;
}

// 全部关卡通过
function finishAllLevels() {
  disableUserInput();
  gameStarted = false;
  els.status.textContent = "全部通关";
  retryLevel = 1;
  els.retryBtn.textContent = "从第 1 关重新开始";
  els.resultTitle.textContent = "太棒了！全部关卡都通过了";
  renderSeq(els.answerSeq, []);
  renderSeq(els.userSeq, []);
  els.resultNote.textContent = `你完成了全部 ${MAX_LEVEL} 关，继续挑战吧！`;
  els.resultPanel.hidden = false;
}

// 把颜色序列渲染成一排色块
function renderSeq(container, seq) {
  container.innerHTML = "";
  if (!seq || !seq.length) {
    container.textContent = "—";
    return;
  }
  seq.forEach(function (color) {
    const item = document.createElement("span");
    item.className = "seq-item seq-" + color;
    item.title = COLOR_CN[color] || color;
    container.appendChild(item);
  });
}

function showCongratsMessage() {
  const message = `恭喜！你通过了第 ${level} 关！`;
  const congratsMessageElement = els.levelMessage;
  congratsMessageElement.textContent = message;
  congratsMessageElement.style.color = "#4ade80";
  congratsMessageElement.style.display = "block"; // Ensure it's displayed
  setTimeout(() => {
    congratsMessageElement.classList.add("show"); // Show the message with animation
  }, 50); // Small delay to trigger the animation
}

function hideCongratsMessage() {
  const congratsMessageElement = els.levelMessage;
  congratsMessageElement.classList.remove("show"); // Remove animation class
  setTimeout(() => {
    congratsMessageElement.style.display = "none"; // Hide the message after animation
  }, 1000); // Delay hiding it after the fade-out effect
}

function showMyTexts() {
  const texts = document.getElementsByClassName("my-text");

  for (let i = 0; i < texts.length; i++) {
    texts[i].style.display = "block";
    texts[i].classList.add("show");
  }
}

function hideMyTexts() {
  const texts = document.getElementsByClassName("my-text");

  for (let i = 0; i < texts.length; i++) {
    texts[i].classList.remove("show");
    texts[i].style.display = "none";
  }
}

buildLevelButtons();

// 关卡选择面板：按钮始终保留，随时可以打开切换关卡
function openLevelPanel() {
  els.levelPanel.hidden = false;
}

function closeLevelPanel() {
  els.levelPanel.hidden = true;
}

els.levelBtn.addEventListener("click", openLevelPanel);
els.levelClose.addEventListener("click", closeLevelPanel);
els.levelPanel.addEventListener("click", function (event) {
  if (event.target === els.levelPanel) closeLevelPanel();
});

els.startBtn.addEventListener("click", function () {
  startGame(1);
});

els.retryBtn.addEventListener("click", function () {
  startGame(retryLevel);
});
