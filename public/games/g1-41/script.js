(function () {
  "use strict";

  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  const LEVELS = {
    easy: { chips: 1000, minBet: 10, hints: true },
    medium: { chips: 500, minBet: 25, hints: false },
    hard: { chips: 200, minBet: 50, hints: false },
  };

  let state = {
    level: "easy",
    chips: 1000,
    bet: 10,
    deck: [],
    player: [],
    dealer: [],
    phase: "betting",
    hide庄家: true,
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  function cfg() {
    return LEVELS[state.level];
  }

  function createDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) deck.push({ suit, rank });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function ensureDeck() {
    if (state.deck.length < 20) state.deck = createDeck();
  }

  function draw() {
    ensureDeck();
    return state.deck.pop();
  }

  function cardValue(rank) {
    if (rank === "A") return 11;
    if (["K", "Q", "J"].includes(rank)) return 10;
    return parseInt(rank, 10);
  }

  function handValue(hand) {
    let total = 0;
    let aces = 0;
    for (const c of hand) {
      total += cardValue(c.rank);
      if (c.rank === "A") aces++;
    }
    while (total > 21 && aces > 0) {
      total -= 10;
      aces--;
    }
    return total;
  }

  function is二十一点(hand) {
    return hand.length === 2 && handValue(hand) === 21;
  }

  function isRed(suit) {
    return suit === "♥" || suit === "♦";
  }

  function cardEl(card, faceDown) {
    const d = document.createElement("div");
    if (faceDown) {
      d.className = "card face-down";
      return d;
    }
    d.className = "card " + (isRed(card.suit) ? "red" : "black");
    d.innerHTML = '<span class="rank">' + card.rank + '</span><span class="suit">' + card.suit + "</span>";
    return d;
  }

  function renderHands() {
    const dh = $("#dealerHand");
    const ph = $("#playerHand");
    dh.innerHTML = "";
    ph.innerHTML = "";
    state.dealer.forEach((c, i) => {
      dh.appendChild(cardEl(c, state.hide庄家 && i === 0));
    });
    state.player.forEach((c) => ph.appendChild(cardEl(c)));
    $("#playerTotal").textContent = state.player.length ? "(" + handValue(state.player) + ")" : "";
    if (state.hide庄家 && state.dealer.length) {
      $("#dealerTotal").textContent = "(?)";
    } else {
      $("#dealerTotal").textContent = state.dealer.length ? "(" + handValue(state.dealer) + ")" : "";
    }
  }

  function updateChips() {
    $("#chipCount").textContent = "筹码： " + state.chips;
    $("#betDisplay").textContent = String(state.bet);
  }

  function setPhase(phase) {
    state.phase = phase;
    $("#betPanel").classList.toggle("hidden", phase !== "betting");
    $("#actionPanel").classList.toggle("hidden", phase !== "playing");
    $("#hintBtn").classList.toggle("hidden", !cfg().hints || phase !== "playing");
    $("#hintText").classList.add("hidden");
    $("#doubleBtn").disabled = !(phase === "playing" && state.player.length === 2 && state.chips >= state.bet);
  }

  function basicHint() {
    const p = handValue(state.player);
    const up = state.hide庄家 ? cardValue(state.dealer[1].rank) : handValue(state.dealer);
    if (p >= 17) return "停牌";
    if (p <= 11) return "要牌";
    if (p >= 12 && p <= 16 && up >= 7) return "要牌";
    if (p >= 12 && p <= 16 && up <= 6) return "停牌";
    return p < 17 ? "要牌" : "停牌";
  }

  function deal() {
    if (state.chips < state.bet) {
      $("#statusText").textContent = "Not enough chips.";
      return;
    }
    state.chips -= state.bet;
    state.player = [draw(), draw()];
    state.dealer = [draw(), draw()];
    state.hide庄家 = true;
    updateChips();
    renderHands();
    $("#statusText").textContent = "";
    $("#resultOverlay").classList.add("hidden");

    if (is二十一点(state.player) || is二十一点(state.dealer)) {
      settle(true);
      return;
    }
    setPhase("playing");
  }

  function hit() {
    if (state.phase !== "playing") return;
    state.player.push(draw());
    renderHands();
    $("#doubleBtn").disabled = true;
    if (handValue(state.player) > 21) settle(false);
  }

  function stand() {
    if (state.phase !== "playing") return;
    play庄家();
  }

  function doubleDown() {
    if (state.phase !== "playing" || state.player.length !== 2 || state.chips < state.bet) return;
    state.chips -= state.bet;
    state.bet *= 2;
    updateChips();
    state.player.push(draw());
    renderHands();
    if (handValue(state.player) > 21) settle(false);
    else play庄家();
  }

  function play庄家() {
    state.hide庄家 = false;
    while (handValue(state.dealer) < 17) state.dealer.push(draw());
    renderHands();
    settle(false);
  }

  function speakResult(text) {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      utterance.rate = 1;
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    } catch (_) {}
  }

  function settle(checkNatural) {
    state.hide庄家 = false;
    renderHands();
    setPhase("settled");

    const pv = handValue(state.player);
    const dv = handValue(state.dealer);
    const pBJ = is二十一点(state.player);
    const dBJ = is二十一点(state.dealer);
    let title = "";
    let msg = "";
    let payout = 0;
    let voiceText = "平局";

    if (checkNatural) {
      if (pBJ && dBJ) {
        title = '<span class="result-avatar">🤝</span> 平局';
        msg = "双方都是二十一点。";
        payout = state.bet;
      } else if (pBJ) {
        title = '<span class="result-avatar">🙂</span> 二十一点！';
        msg = "按 3:2 赔付。";
        payout = state.bet + Math.floor(state.bet * 1.5);
        voiceText = "你获胜";
      } else if (dBJ) {
        title = '<span class="result-avatar">🤖</span> 专家获胜';
        msg = "专家拿到二十一点。";
        payout = 0;
        voiceText = "专家获胜";
      }
    } else if (pv > 21) {
      title = '<span class="result-avatar">🤖</span> 爆牌 · 专家获胜';
      msg = "你的点数超过 21。";
      payout = 0;
      voiceText = "专家获胜";
    } else if (dv > 21) {
      title = '<span class="result-avatar">🙂</span> 你获胜！';
      msg = "专家爆牌。";
      payout = state.bet * 2;
      voiceText = "你获胜";
    } else if (pv > dv) {
      title = '<span class="result-avatar">🙂</span> 你获胜！';
      msg = pv + " 点大于 " + dv + " 点。";
      payout = state.bet * 2;
      voiceText = "你获胜";
    } else if (pv < dv) {
      title = '<span class="result-avatar">🤖</span> 专家获胜';
      msg = dv + " 点大于 " + pv + " 点。";
      payout = 0;
      voiceText = "专家获胜";
    } else {
      title = '<span class="result-avatar">🤝</span> 平局';
      msg = "双方都是 " + pv + " 点。";
      payout = state.bet;
    }

    state.chips += payout;
    updateChips();
    $("#resultTitle").innerHTML = title;
    $("#resultMsg").textContent = msg;
    $("#resultOverlay").classList.remove("hidden");
    speakResult(voiceText);

    if (state.chips < cfg().minBet) {
      $("#resultMsg").textContent += " 本难度的筹码已不足。";
      $("#nextRoundBtn").textContent = "新游戏";
    } else {
      $("#nextRoundBtn").textContent = "下一局";
    }
  }

  function resetRound() {
    const c = cfg();
    if (state.chips < c.minBet) {
      state.chips = c.chips;
      state.bet = c.minBet;
    }
    state.bet = Math.min(Math.max(state.bet, c.minBet), state.chips);
    // restore bet if doubled
    if (state.bet > state.chips) state.bet = c.minBet;
    state.player = [];
    state.dealer = [];
    state.hide庄家 = true;
    updateChips();
    renderHands();
    setPhase("betting");
    $("#statusText").textContent = "";
    $("#resultOverlay").classList.add("hidden");
  }

  function startSession() {
    const c = cfg();
    state.chips = c.chips;
    state.bet = c.minBet;
    state.deck = createDeck();
    resetRound();
  }

  function startGame(level) {
    state.level = level;
    $("#levelScreen").classList.add("hidden");
    $("#gameScreen").classList.remove("hidden");
    const levelLabels = { easy: "简单", medium: "中等", hard: "困难" };
    $("#levelBadge").textContent = levelLabels[level] || level;
    startSession();
  }

  function goTo难度Screen() {
    $("#gameScreen").classList.add("hidden");
    $("#resultOverlay").classList.add("hidden");
    $("#levelScreen").classList.remove("hidden");
  }

  function showHelp() {
    $("#helpOverlay").classList.remove("hidden");
  }
  function hideHelp() {
    $("#helpOverlay").classList.add("hidden");
  }

  document.addEventListener("DOMContentLoaded", () => {
    $$(".level-btn").forEach((btn) => btn.addEventListener("click", () => startGame(btn.dataset.level)));
    $("#newGameBtn").addEventListener("click", startSession);
    $("#changeLevelBtn").addEventListener("click", goTo难度Screen);
    $("#dealBtn").addEventListener("click", deal);
    $("#hitBtn").addEventListener("click", hit);
    $("#standBtn").addEventListener("click", stand);
    $("#doubleBtn").addEventListener("click", doubleDown);
    $("#hintBtn").addEventListener("click", () => {
      $("#hintText").textContent = "建议：" + basicHint();
      $("#hintText").classList.remove("hidden");
    });
    $("#betPlus").addEventListener("click", () => {
      const step = cfg().minBet;
      state.bet = Math.min(state.bet + step, state.chips);
      updateChips();
    });
    $("#betMinus").addEventListener("click", () => {
      const step = cfg().minBet;
      state.bet = Math.max(state.bet - step, cfg().minBet);
      updateChips();
    });
    $("#nextRoundBtn").addEventListener("click", () => {
      if (state.chips < cfg().minBet) startSession();
      else {
        // reset bet to min if it was doubled
        const half = Math.floor(state.bet / 2);
        if (half >= cfg().minBet && half * 2 === state.bet) state.bet = Math.max(half, cfg().minBet);
        state.bet = Math.min(Math.max(state.bet, cfg().minBet), state.chips);
        resetRound();
      }
    });
    $("#changeLevelFromResultBtn").addEventListener("click", goTo难度Screen);
    $("#helpBtnLevel").addEventListener("click", showHelp);
    $("#helpBtnGame").addEventListener("click", showHelp);
    $("#helpClose").addEventListener("click", hideHelp);
    $("#helpOverlay").addEventListener("click", (e) => {
      if (e.target.id === "helpOverlay") hideHelp();
    });
  });
})();


/* === 父窗口桥接：分数/结束 === */

(function(){
  var t=setInterval(function(){ var c=document.getElementById('chipCount'); if(c){var m=c.textContent.match(/\d+/); if(m)window.__gameBridge.setScore(parseInt(m[0],10)||0);} var ov=document.getElementById('gameOverOverlay'); if(ov && getComputedStyle(ov).display!=='none'){window.__gameBridge.gameOver();clearInterval(t);} },600);
})();
