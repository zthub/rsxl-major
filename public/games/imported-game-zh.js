(function () {
  'use strict';

  var match = location.pathname.match(/\/games\/(g1-\d+)\//);
  var gameId = match ? match[1] : '';

  var titles = {
    'g1-45': '集合大小·动物',
    'g1-46': '规律侦探',
    'g1-47': '小猫路径任务',
    'g1-48': '颜色顺序记忆',
    'g1-49': '海战棋',
    'g1-50': '数织·逻辑填格',
    'g1-51': '麻将连连看',
    'g1-52': '策略塔防',
    'g1-53': '别踩白块',
    'g1-54': '叠高楼',
    'g1-55': '糖果三消',
    'g1-56': '形状点击挑战',
    'g1-58': '射箭挑战',
    'g1-59': '井字棋'
  };
  if (titles[gameId]) document.title = titles[gameId];

  var exact = {
    'Versuche, mit einem Blick zu sehen, wieviele Tiere vorbeilaufen.': '试着一眼看出有多少只动物经过。',
    'Es ist praktisch, sie mit den Augen in kleine Gruppen aufzuteilen.': '用眼睛把它们分成小组会更容易。',
    'Für jede richtige Antwort bekommst Du Punkte.': '每答对一次就能得分。',
    'Mit Stopp beendest Du das Spiel vorzeitig.': '点击“停止”可以提前结束游戏。',
    'Mit': '点击',
    'beendest Du das Spiel vorzeitig.': '可以提前结束游戏。',
    '7 Runden, wenige': '7 轮 · 少量',
    '15 Runden, einige': '15 轮 · 中量',
    '23 Runden, viele': '23 轮 · 大量',
    'Stopp': '停止',
    'Bis zum nächsten Mal.': '下次再见。',
    'zu spät': '太慢',
    'richtig': '正确',
    'falsch': '错误',
    'Tuna copyright © Rachel Nabors ': '素材来源：Tuna，作者 Rachel Nabors，',
    'http://rachelnabors.com': '查看原作者网站',
    'used with permission': '经授权使用',

    '← Back to Menu': '← 返回菜单',
    'Score:': '得分：',
    'Level:': '关卡：',
    'Moves:': '步数：',
    'What comes next in the pattern?': '接下来应该出现什么？',
    'Drag the answer here': '把答案拖到这里',
    'Choose from:': '从下面选择：',
    '💡 Hint': '💡 提示',
    '🎉 Excellent! You found the pattern!': '🎉 太棒了！你找出了规律！',
    '⭐ Level Up! Great job!': '⭐ 升级啦！做得好！',
    '🤔 Not quite! Try again!': '🤔 不太对，再试试！',

    'Help the cat reach the plate!': '帮助小猫走到盘子那里！',
    '1. Choose Direction:': '1. 选择方向：',
    '2. Choose Steps:': '2. 选择步数：',
    '⬆️ Up': '⬆️ 上',
    '⬅️ Left': '⬅️ 左',
    '⬇️ Down': '⬇️ 下',
    '➡️ Right': '➡️ 右',
    '🚀 GO!': '🚀 出发！',
    '🗑️ Clear': '🗑️ 清空',
    '↩️ Undo': '↩️ 撤销',
    'Your Commands:': '已选指令：',
    'Add commands below...': '在下方添加指令…',
    'Building:': '正在组合：',
    'Choose direction and steps': '请选择方向和步数',
    'Now choose steps': '现在选择步数',
    '🔄 Restart Level': '🔄 重新开始本关',
    'Cat hit the wall! 💥': '小猫撞到墙了！💥',
    'Cat hit a tree! 🌳': '小猫撞到树了！🌳',
    "Cat didn't reach the plate! Try again! 🐱": '小猫没走到盘子，再试试！🐱',
    '👑 You completed all levels! You are a Cat Quest Master!': '👑 你完成了所有关卡！真是路径小达人！',
    '🎉 Cat reached the plate! Well done!': '🎉 小猫到达盘子了！做得好！',
    '⭐ Next Level!': '⭐ 下一关！',
    '👑 You completed all levels!': '👑 你完成了所有关卡！',
    'UP': '上',
    'LEFT': '左',
    'DOWN': '下',
    'RIGHT': '右',

    'Simon Says Game': '颜色顺序记忆',
    'Current Sequence:': '当前顺序：',
    'Click Count:': '点击次数：',
    'Game Status:': '游戏状态：',
    'Waiting...': '等待中…',
    'Start Game': '开始游戏',
    'Game Over!': '游戏结束！',
    'GREEN': '绿色',
    'RED': '红色',
    'YELLOW': '黄色',
    'BLUE': '蓝色',

    'Battleship': '海战棋',
    'How to play': '玩法说明',
    'Close': '关闭',
    'Choose difficulty': '选择难度',
    'Easy': '简单',
    'Medium': '中等',
    'Hard': '困难',
    'Random fire · no hunt': '随机射击 · 不追踪',
    'Hunt after hit': '命中后追踪',
    'Hunt + target adjacency': '追踪 + 相邻目标',
    'Place your fleet': '布置舰队',
    'Change Level': '切换难度',
    'New Game': '新游戏',
    'Rotate': '旋转',
    'Ready': '准备就绪',
    'Your Fleet': '己方舰队',
    'Enemy Waters': '敌方海域',
    'Play Again': '再玩一次',
    'Carrier': '航母',
    'Battleship (4)': '战列舰（4格）',
    'Cruiser': '巡洋舰',
    'Submarine': '潜艇',
    'Destroyer': '驱逐舰',
    'Victory!': '胜利！',
    'You sank the enemy fleet. The seas are yours.': '你击沉了敌方舰队，海域归你了。',
    'Defeat': '失败',
    'Your fleet has been destroyed. Better luck next time.': '你的舰队已被摧毁，下次加油。',
    'Select a ship and place it on your board': '选择一艘战舰并放到棋盘上',
    'Could not place enemy fleet — try Ready again': '敌方舰队放置失败，请再次点击准备就绪',
    'Your turn — fire on enemy waters': '轮到你了，向敌方海域开火',
    'Miss': '未命中',
    'Hit!': '命中！',

    'Defender': '策略塔防',
    'Select an option': '请选择操作',
    'Select a Map': '选择地图',
    'Select the level difficulty': '选择关卡难度',
    'Difficulty': '难度选择',
    'Last Map': '继续上次地图',
    'Controls': '操作说明',
    'Game Controls': '操作说明',
    'Continue': '继续',
    'Restart': '重新开始',
    'Quit': '退出',
    'Back': '返回',
    'Start': '开始进攻',
    'Next': '下一波',
    'Pause': '暂停',
    'Mute': '静音',
    'Towers': '防御塔',
    'Sell All': '全部出售',
    'Blocking': '不可封路',
    'Normal': '普通',
    'Game Mode': '游戏模式',
    'Player vs Player': '双人对战',
    'Player vs AI': '人机对战',
    'Statistics': '战绩统计',
    'X Wins': 'X 胜场',
    'O Wins': 'O 胜场',
    'Player Wins': '玩家胜场',
    'AI Wins': '电脑胜场',
    'Draws': '平局',
    'Reset Stats': '重置战绩',
    'Current Turn:': '当前回合：',
    "Player X's turn": '轮到 X 落子',
    "Player O's turn": '轮到 O 落子',
    "Your turn": '轮到你落子',
    "AI is thinking...": '电脑思考中…',
    'Player X Wins!': 'X 获胜！',
    'Player O Wins!': 'O 获胜！',
    'You Win!': '你赢了！',
    'AI Wins!': '电脑获胜！',
    "It's a Draw!": '平局！',
    'Congratulations on your victory!': '恭喜获得胜利！',
    'Better luck next time!': '再接再厉！',
    'Connect three in a row to win!': '连成三个即可获胜！',
    'Enemy targeting…': '敌方瞄准中…',
    'Enemy missed': '敌方未命中',
    'Invalid placement — try another cell or rotate': '放置无效，请换格子或旋转',
    'Fleet ready — press Ready to battle': '舰队已布置好，点击准备就绪开始战斗',
    'Orientation: horizontal': '方向：横向',
    'Orientation: vertical': '方向：纵向',

    'Nonogram': '数织',
    'Choose difficulty — paint by numbers': '选择难度 — 按数字填色',
    '5×5 · hints': '5×5 · 有提示',
    '10×10 · no hints': '10×10 · 无提示',
    '15×15 · no hints': '15×15 · 无提示',
    'Hint': '提示',
    'Fill cells to match the clues': '按照提示填充格子',
    'Puzzle complete!': '谜题完成！',
    'You win!': '你赢了！',
    'No more cells to hint': '没有可提示的格子了',
    'Hint: one cell revealed': '提示：已揭示一个格子',
    'Nonogram (Picross) is a logic puzzle. Numbers on each row and column show consecutive blocks of filled cells. Solve the picture by filling the right cells.': '数织是一种逻辑拼图。每行和每列旁边的数字表示连续填充格子的数量，填对格子就能显现图案。',
    'Left-click / tap': '点击 / 轻触',
    'toggle empty ↔ fill. Clears a mark first.': '切换空白 ↔ 填充；会先清除标记。',
    'Right-click / long-press': '右键 / 长按',
    'toggle empty ↔ X mark (known empty).': '切换空白 ↔ × 标记（确定为空）。',
    'Marks are notes only; they do not count toward the solution.': '标记只是笔记，不计入答案。',
    'You win when every filled cell matches the solution (extras fail).': '所有填充格都与答案一致时获胜，多填会失败。',
    'includes Hint: reveals one correct unfilled cell.': '包含提示：可揭示一个正确的未填格。',
    'Desktop & mobile supported. Long-press ≥400ms to mark on touch.': '支持电脑和手机；触屏长按 400 毫秒可标记。',

    'Mahjong Solitaire': '麻将连连看',
    'Match free tile pairs. Clear the board to win.': '配对可自由选取的相同牌，清空牌阵即可获胜。',
    '72 tiles · Hint 5s CD · Undo ∞ · Reshuffle ×2 · No timer': '72 张牌 · 提示冷却 5 秒 · 无限撤销 · 重排 2 次 · 无计时',
    '144 tiles · Hint ×3 · Undo ×5 · Reshuffle ×1 · 12 min warn': '144 张牌 · 提示 3 次 · 撤销 5 次 · 重排 1 次 · 12 分钟提醒',
    '144 tiles · No Hint · No Undo · No Reshuffle · 8 min': '144 张牌 · 无提示 · 无撤销 · 无重排 · 8 分钟',
    'Tiles: 0': '剩余牌数：0',
    'E': '东',
    'S': '南',
    'W': '西',
    'N': '北',
    'R': '红',
    'G': '绿',
    'Reshuffle': '重排',
    'Time warning: 12 minutes have passed. Keep playing — no auto-lose.': '时间提醒：已过去 12 分钟。可以继续玩，不会自动失败。',
    "Time's up": '时间到',
    "The 8-minute limit ran out. Try again or pick an easier level.": '8 分钟限制已用完，请重试或选择更简单的难度。',
    'Time left': '剩余时间',
    'Time': '用时',
    'All tiles cleared. Great match.': '所有牌都已消除，配对得很棒。',
    'No moves left': '没有可配对的牌了',
    'No free matching pairs. You can reshuffle remaining tiles or start over.': '没有可配对的自由牌，可以重排剩余牌或重新开始。',
    'Stuck': '卡住了',
    'No free matching pairs and no reshuffles left.': '没有可配对的自由牌，也没有重排次数了。',
    'Clear the board by matching pairs of identical tiles. A tile is free if nothing covers it and at least one side (left or right) is open.': '通过配对相同牌来清空牌阵。牌上方没有遮挡且左右至少一侧开放时，这张牌是自由牌。',
    'Tap a free tile to select it, then tap its matching free partner to remove both.': '轻触一张自由牌选中，再轻触另一张相同的自由牌即可一起消除。',
    'Tap a different free tile to change selection.': '轻触另一张自由牌可以改选。',
    'Hint highlights a valid pair (limited by level).': '提示会高亮一组有效配对，次数按难度限制。',
    'Undo restores the last removed pair (limited by level).': '撤销会恢复上一对已消除的牌，次数按难度限制。',
    'Reshuffle redistributes remaining tiles on the same slots.': '重排会在相同位置重新分配剩余牌。'
  };

  var patterns = [
    [/^Du hast (\d+) Punkte?\.$/, '你得了 $1 分。'],
    [/^Zu spät\. Es waren (\d+)\.$/, '太慢了，正确答案是 $1。'],
    [/^Richtig! (\d+) Punkte?\.$/, '答对了！$1 分。'],
    [/^(\d+) ist falsch\. Es waren (\d+)\.$/, '$1 错了，正确答案是 $2。'],
    [/^Score:\s*(\d+)$/, '得分：$1'],
    [/^Level:\s*(\d+)$/, '关卡：$1'],
    [/^Moves:\s*(\d+)$/, '步数：$1'],
    [/^Current Sequence:\s*(.*)$/, '当前顺序：$1'],
    [/^Click Count:\s*(\d+)$/, '点击次数：$1'],
    [/^Game Status:\s*(.*)$/, '游戏状态：$1'],
    [/^Level (\d+)$/, '第 $1 关'],
    [/^Congrats! You passed level (\d+)!$/, '恭喜！你通过了第 $1 关！'],
    [/^Game Over! Correct color was (GREEN|RED|YELLOW|BLUE)\.$/, '游戏结束！正确颜色是 $1。'],
    [/^Place (Carrier|Battleship|Cruiser|Submarine|Destroyer)$/, '放置 $1'],
    [/^Reposition (Carrier|Battleship|Cruiser|Submarine|Destroyer)$/, '重新放置 $1'],
    [/^(Carrier|Battleship|Cruiser|Submarine|Destroyer) \((\d+)\)$/, '$1（$2格）'],
    [/^Your fleet (\d+),(\d+)$/, '己方舰队 第$1行第$2列'],
    [/^Enemy waters (\d+),(\d+)$/, '敌方海域 第$1行第$2列'],
    [/^You sank the enemy (.+)!$/, '你击沉了敌方$1！'],
    [/^Enemy hit your (.+)!$/, '敌方击中你的$1！'],
    [/^Enemy sank your (.+)!$/, '敌方击沉你的$1！'],
    [/^Hint \((\d+s|\d+)\)$/, '提示（$1）'],
    [/^Undo \((\d+)\)$/, '撤销（$1）'],
    [/^Reshuffle \((\d+)\)$/, '重排（$1）'],
    [/^Tiles: (\d+)$/, '剩余牌数：$1'],
    [/^Row (\d+) column (\d+)$/, '第$1行第$2列'],
    [/^Solved the (\w+) (\d+×\d+) nonogram\.$/, '已完成$1难度 $2 数织。'],
    [/^(\d+)\s*\/\s*(\d+)$/, '$1 / $2']
  ];

  var wordMap = [
    ['Right-click', '右键'], ['long-press', '长按'], ['Left-click', '左键'],
    ['Choose difficulty', '选择难度'], ['How to play', '玩法说明'], ['New Game', '新游戏'],
    ['Change Level', '切换难度'], ['Play Again', '再玩一次'], ['Your Fleet', '己方舰队'],
    ['Enemy Waters', '敌方海域'], ['Start Game', '开始游戏'], ['Game Status', '游戏状态'],
    ['Current Sequence', '当前顺序'], ['Click Count', '点击次数'], ['Back to Menu', '返回菜单'],
    ['Excellent', '太棒了'], ['Great job', '做得好'], ['Not quite', '不太对'], ['Try again', '再试试'],
    ['Help the cat', '帮助小猫'], ['Choose Direction', '选择方向'], ['Choose Steps', '选择步数'],
    ['Your Commands', '已选指令'], ['Restart Level', '重新开始本关'], ['Next Level', '下一关'],
    ['Levels', '关卡'], ['Level', '关卡'], ['Score', '得分'], ['Moves', '步数'], ['Hint', '提示'],
    ['Undo', '撤销'], ['Reshuffle', '重排'], ['Rotate', '旋转'], ['Ready', '准备就绪'],
    ['Waiting', '等待中'], ['Battleship', '战列舰'], ['Carrier', '航母'], ['Cruiser', '巡洋舰'],
    ['Submarine', '潜艇'], ['Destroyer', '驱逐舰'], ['Easy', '简单'], ['Medium', '中等'], ['Hard', '困难'],
    ['tiles', '张牌'], ['timer', '计时'], ['hints', '提示'], ['no hints', '无提示'], ['warn', '提醒'],
    ['Green', '绿色'], ['Red', '红色'], ['Yellow', '黄色'], ['Blue', '蓝色'],
    ['GREEN', '绿色'], ['RED', '红色'], ['YELLOW', '黄色'], ['BLUE', '蓝色'],
    ['Up', '上'], ['Left', '左'], ['Down', '下'], ['Right', '右'],
    ['Miss', '未命中'], ['Hit', '命中'], ['Victory', '胜利'], ['Defeat', '失败'],
    ['Stopp', '停止'], ['Runden', '轮'], ['Punkte', '分'], ['Punkt', '分'],
    ['richtig', '正确'], ['falsch', '错误'], ['zu spät', '太慢']
  ];

  function translate(raw) {
    if (typeof raw !== 'string') return raw;
    var s = raw;
    var trimmed = s.trim();

    for (var i = 0; i < patterns.length; i++) {
      if (patterns[i][0].test(trimmed)) {
        return s.replace(trimmed, trimmed.replace(patterns[i][0], patterns[i][1]));
      }
    }
    if (Object.prototype.hasOwnProperty.call(exact, trimmed)) {
      return s.replace(trimmed, exact[trimmed]);
    }
    if (/[A-Za-zäöüÄÖÜß]/.test(s)) {
      for (var j = 0; j < wordMap.length; j++) {
        var zh = wordMap[j][1];
        var re = new RegExp(wordMap[j][0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
        s = s.replace(re, zh);
      }
    }
    return s;
  }

  var attrs = ['title', 'aria-label', 'placeholder', 'alt'];
  var translating = false;

  function processText(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && /^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) continue;
      var next = translate(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
  }

  function processAttrs(root) {
    if (!root) return;
    var all = [root];
    if (root.querySelectorAll) all = all.concat([].slice.call(root.querySelectorAll('*')));
    all.forEach(function (el) {
      if (!el.attributes) return;
      attrs.forEach(function (name) {
        var value = el.getAttribute(name);
        if (!value) return;
        var next = translate(value);
        if (next !== value) el.setAttribute(name, next);
      });
    });
  }

  function apply() {
    if (translating) return;
    translating = true;
    if (document.body && gameId) document.body.setAttribute('data-game', gameId);
    processAttrs(document.documentElement);
    processText(document.body || document.documentElement);
    translating = false;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  } else {
    apply();
  }

  var observer = new MutationObserver(function () {
    apply();
  });
  observer.observe(document.documentElement, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    attributeFilter: attrs
  });
})();
