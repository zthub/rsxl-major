const inputEl = document.querySelector("input");
const guessEl = document.querySelector(".guess");
const checkBtnEl = document.querySelector("button");
const remainingChancesTextEl = document.querySelector(".次机会");
const remainingChancesEl = document.querySelector(".chance");

let randomNumber = Math.floor(Math.random() * 100);

totalChances = 10;

checkBtnEl.addEventListener("click", () => {
    
    totalChances--;
    let inputValue = inputEl.value;
   
    if (totalChances === 0) {
        inputValue = "";
        inputEl.disabled = true;
        guessEl.textContent = "哎呀，运气不好😥，你输了。"
        guessEl.style.color = "red";
        checkBtnEl.textContent = "再来一局...😉";
        remainingChancesTextEl.textContent = "没有机会了"
    }
    else if (totalChances < 0) {
        window.location.reload();
    }
    else if (inputValue == randomNumber) {
        inputEl.disabled = true;
        guessEl.textContent = "太棒了😍，你赢了！"
        guessEl.style.color = "green";
        checkBtnEl.textContent = "再来一局...😉";
        totalChances = 0;
    } else if (inputValue > randomNumber && inputValue < 100) {
        guessEl.textContent = "猜大了👍。";
        remainingChancesEl.textContent = totalChances;
        guessEl.style.color = "#1446a0";
    } else if (inputValue < randomNumber && inputValue > 0) {
        guessEl.textContent = "猜小了👎。";
        remainingChancesEl.textContent = totalChances;
        guessEl.style.color = "#1446a0";
    } else {
        guessEl.textContent = "输入的数字无效。";
        remainingChancesEl.textContent = totalChances;
        guessEl.style.color = "red";
    }
});


/* === 父窗口桥接：分数/结束 === */

(function(){
   window.alert=function(m){ var s=String(m); window.__gameBridge.gameOver(); };
})();
