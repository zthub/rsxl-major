const imgEls = document.querySelectorAll("img");
const resultEl = document.querySelector(".result");
const userChoiceEl = document.querySelector(".user-choice");
const computerChoiceEl = document.querySelector(".computer-choice");
const userPointsEl = document.querySelector(".user-points");
const computerPointsEl = document.querySelector(".computer-points");

const CHOICE_CN = { rock: '石头', paper: '布', scissor: '剪刀' };

let userPoints= 0;
let computerPoints = 0;

imgEls.forEach((img) => {
  img.addEventListener("click", () => {
    const computerTurn = computerChoice();
    const result = gamePlay(img.id, computerTurn);
    userChoiceEl.textContent = CHOICE_CN[img.id] || img.id;
    computerChoiceEl.textContent = CHOICE_CN[computerTurn] || computerTurn;
    resultEl.textContent = result;
  });
});

// Computer randomly pick one choice from the given choices
function computerChoice() {
  const choices = ["rock", "paper", "scissor"];
  const randomChoice = Math.floor(Math.random() * choices.length);
  return choices[randomChoice];
}

// it return result by checking user and computer selection
function gamePlay(userSelection, computerSelection) {
  if (userSelection === computerSelection) {
    return "平局！";
  } else if (
    (userSelection === "rock" && computerSelection === "scissor") ||
    (userSelection === "paper" && computerSelection === "rock") ||
    (userSelection === "scissor" && computerSelection === "paper")
  ) {
    userPoints++;
    userPointsEl.textContent = userPoints;
    return "哇！你赢了！" + CHOICE_CN[userSelection] + "打败" + CHOICE_CN[computerSelection];
  } else {
    computerPoints++;
    computerPointsEl.textContent = computerPoints;
    return "哎呀！你输了…" + CHOICE_CN[computerSelection] + "打败" + CHOICE_CN[userSelection];
  }
}

/* === 父窗口桥接：分数/结束 === */

(function(){
  var t=setInterval(function(){ var u=document.querySelector('.user-points'); if(u){window.__gameBridge.setScore((parseInt(u.textContent,10)||0)*10);} },600);
})();
