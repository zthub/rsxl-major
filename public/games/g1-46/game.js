// 规律侦探（Pattern Detective）
// 相对原版的重构：
// 1) 10 个可选关卡，周期长度与维度逐级变难，玩家可自由选关；
// 2) 序列长度由每个关卡的 length 决定，generatePattern 真正按 length 生成；
// 3) 答对通过 __gameBridge 上报父页面（原来从不调用，导致训练得分恒为 0）；
// 4) 提示改为三层递进：规律说明 + 节奏演示 + 排除干扰项；
// 5) 修复答对后重复点击同一选项可反复加分的漏洞。
(function () {
    'use strict';

    /* ---------------- 关卡配置 ---------------- */

    // cycles 里同一维度的 A/B/C 会在运行时映射成互不相同的具体取值（随机），
    // size 直接写 small/medium/large。
    // length：给出的图形个数（不含问号）；答案取周期序列的第 length 项。
    // choiceCount：可选项数量。
    const LEVELS = [
        // 1 单维度、周期 2：颜色交替
        { length: 4, choiceCount: 4, cycles: { shape: ['A'], color: ['A', 'B'], size: ['medium'] } },
        // 2 单维度、周期 2：形状交替
        { length: 4, choiceCount: 4, cycles: { shape: ['A', 'B'], color: ['A'], size: ['medium'] } },
        // 3 单维度、周期 3：颜色三色循环
        { length: 5, choiceCount: 5, cycles: { shape: ['A'], color: ['A', 'B', 'C'], size: ['medium'] } },
        // 4 单维度、周期 3：形状三形循环
        { length: 5, choiceCount: 5, cycles: { shape: ['A', 'B', 'C'], color: ['A'], size: ['medium'] } },
        // 5 新增“大小”维度、周期 2
        { length: 6, choiceCount: 5, cycles: { shape: ['A'], color: ['A'], size: ['small', 'large'] } },
        // 6 颜色与形状同时交替（双维度同步）
        { length: 6, choiceCount: 5, cycles: { shape: ['A', 'B'], color: ['A', 'B'], size: ['medium'] } },
        // 7 周期 4：A-A-B-B
        { length: 7, choiceCount: 6, cycles: { shape: ['A', 'A', 'B', 'B'], color: ['A'], size: ['medium'] } },
        // 8 双周期交叉：形状 2 × 颜色 3
        { length: 8, choiceCount: 6, cycles: { shape: ['A', 'B'], color: ['A', 'B', 'C'], size: ['medium'] } },
        // 9 三维度交叉：形状 3 × 颜色 3 × 大小 2
        { length: 9, choiceCount: 6, cycles: { shape: ['A', 'A', 'B'], color: ['A', 'B', 'C'], size: ['small', 'large'] } },
        // 10 长周期：形状 3 × 颜色 5
        { length: 11, choiceCount: 6, cycles: { shape: ['A', 'B', 'C'], color: ['A', 'B', 'C', 'D', 'E'], size: ['medium'] } }
    ];

    const MAX_LEVEL = LEVELS.length;
    const HINT_LIMIT = 3;          // 每题最多提示次数
    const BASE_POINTS = 2;         // 不用提示答对得 2 分，每用 1 次提示少得 1 分
    const QUESTIONS_PER_LEVEL = 5;   // 本关答对多少题算过关，过关后自动进入下一关

    /* ---------------- 基础数据 ---------------- */

    const shapes = ['circle', 'square', 'triangle', 'star', 'heart'];
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#FF85B3'];
    const sizes = ['small', 'medium', 'large'];

    /* ---------------- 游戏状态 ---------------- */

    let score = 0;
    let level = 1;
    let currentPattern = null;
    let hintsUsed = 0;
    let answered = false;
    let levelCorrect = 0;
    let nextPatternTimer = null;

    /* ---------------- 工具函数 ---------------- */

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function shuffle(list) {
        const arr = list.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    function gcd(a, b) {
        return b === 0 ? a : gcd(b, a % b);
    }

    function lcm(a, b) {
        return a / gcd(a, b) * b;
    }

    // 把 ['A','A','B'] 这类符号序列映射为互不相同的具体取值
    function resolveSymbols(symbols, pool) {
        const map = {};
        const candidates = shuffle(pool);
        let index = 0;
        symbols.forEach(function (symbol) {
            if (!Object.prototype.hasOwnProperty.call(map, symbol)) {
                map[symbol] = candidates[index % candidates.length];
                index += 1;
            }
        });
        return symbols.map(function (symbol) { return map[symbol]; });
    }

    function resolveCycles(cycles) {
        return {
            shape: resolveSymbols(cycles.shape, shapes),
            color: resolveSymbols(cycles.color, colors),
            size: cycles.size.slice()
        };
    }

    /* ---------------- 规律生成 ---------------- */

    // 按 length 生成序列：每个维度各自按自己的周期循环，答案取序列的第 length 项
    function generatePattern(levelIndex) {
        const cfg = LEVELS[levelIndex - 1];
        const cycles = resolveCycles(cfg.cycles);

        function valueAt(dim, index) {
            const cycle = cycles[dim];
            return cycle[index % cycle.length];
        }

        function itemAt(index) {
            return {
                shape: valueAt('shape', index),
                color: valueAt('color', index),
                size: valueAt('size', index)
            };
        }

        const sequence = [];
        for (let i = 0; i < cfg.length; i++) sequence.push(itemAt(i));

        return {
            sequence: sequence,
            answer: itemAt(cfg.length),
            cycles: cycles,
            length: cfg.length,
            choiceCount: cfg.choiceCount
        };
    }

    /* ---------------- 渲染 ---------------- */

    function createPatternItem(shape, color, size, isAnswer) {
        const item = document.createElement('div');
        item.className = 'pattern-item ' + (size || 'medium');

        const shapeElement = document.createElement('div');
        shapeElement.className = 'pattern-shape ' + shape;
        shapeElement.style.backgroundColor = color;

        if (shape === 'star') {
            shapeElement.innerHTML = '★';
            // 星星/爱心是文字字形，颜色靠 color 显示。
            // 共享刺激样式用 `color:#fff !important` 把所有文字刷成白色，
            // 普通内联样式会被它覆盖，必须用内联 !important 保住图形颜色。
            shapeElement.style.setProperty('color', color, 'important');
            shapeElement.style.backgroundColor = 'transparent';
        } else if (shape === 'heart') {
            shapeElement.innerHTML = '♥';
            shapeElement.style.setProperty('color', color, 'important');
            shapeElement.style.backgroundColor = 'transparent';
        } else if (shape === 'triangle') {
            shapeElement.style.backgroundColor = 'transparent';
            shapeElement.style.borderBottomColor = color;
        }

        item.appendChild(shapeElement);

        if (isAnswer) {
            item.draggable = true;
            item.dataset.shape = shape;
            item.dataset.color = color;
            item.dataset.size = size;
        }

        return item;
    }

    function displayPattern() {
        const container = document.getElementById('patternSequence');
        container.innerHTML = '';

        currentPattern.sequence.forEach(function (item, index) {
            const element = createPatternItem(item.shape, item.color, item.size, false);
            element.style.animationDelay = (index * 0.1) + 's';
            container.appendChild(element);
        });

        const questionMark = document.createElement('div');
        questionMark.className = 'pattern-item question-item';
        questionMark.innerHTML = '<div class="pattern-shape question-mark">?</div>';
        questionMark.style.animationDelay = (currentPattern.sequence.length * 0.1) + 's';
        container.appendChild(questionMark);
    }

    /* ---------------- 选项生成 ---------------- */

    function choiceKey(choice) {
        return [choice.shape, choice.color, choice.size].join('|');
    }

    function generateChoices() {
        const choicesArea = document.getElementById('choicesArea');
        choicesArea.innerHTML = '';
        choicesArea.classList.remove('locked');

        const answer = currentPattern.answer;
        const total = currentPattern.choiceCount;
        const sizeVaries = currentPattern.cycles.size.length > 1;
        const sameSize = answer.size;

        const list = [answer];
        const used = {};
        used[choiceKey(answer)] = true;

        function add(choice) {
            if (list.length >= total) return;
            const key = choiceKey(choice);
            if (used[key]) return;
            used[key] = true;
            list.push(choice);
        }

        const otherColors = shuffle(colors.filter(function (c) { return c !== answer.color; }));
        const otherShapes = shuffle(shapes.filter(function (s) { return s !== answer.shape; }));

        // 优先给“最像”的干扰项：先只换颜色、再只换形状，交替补齐
        const round = Math.max(otherColors.length, otherShapes.length);
        for (let i = 0; i < round && list.length < total; i++) {
            if (otherColors[i]) add({ shape: answer.shape, color: otherColors[i], size: sameSize });
            if (otherShapes[i]) add({ shape: otherShapes[i], color: answer.color, size: sameSize });
        }

        // 形状与颜色都换
        for (let i = 0; i < otherShapes.length && list.length < total; i++) {
            for (let j = 0; j < otherColors.length && list.length < total; j++) {
                add({ shape: otherShapes[i], color: otherColors[j], size: sameSize });
            }
        }

        // 只有大小不同：仅当“大小”本身参与规律时才有迷惑性，否则一眼假，不放进来
        if (sizeVaries) {
            sizes.forEach(function (size) {
                if (size !== answer.size) add({ shape: answer.shape, color: answer.color, size: size });
            });
        }

        // 兜底，保证选项数量
        let guard = 0;
        while (list.length < total && guard < 200) {
            guard += 1;
            add({
                shape: shapes[randomInt(0, shapes.length - 1)],
                color: colors[randomInt(0, colors.length - 1)],
                size: sameSize
            });
        }

        shuffle(list).forEach(function (choice) {
            const choiceElement = createPatternItem(choice.shape, choice.color, choice.size, true);
            choiceElement.classList.add('choice-item');
            choicesArea.appendChild(choiceElement);
        });
    }

    /* ---------------- 关卡选择 ---------------- */

    function updateLevelUI() {
        const el = document.getElementById('level');
        if (el) el.textContent = String(level);
    }

    function renderLevelButtons() {
        const wrap = document.getElementById('levelButtons');
        if (!wrap) return;
        wrap.innerHTML = '';

        for (let i = 1; i <= MAX_LEVEL; i++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'level-btn' + (i === level ? ' active' : '');
            btn.textContent = String(i);
            btn.title = '第 ' + i + ' 关';
            btn.addEventListener('click', (function (target) {
                return function () { selectLevel(target); };
            })(i));
            wrap.appendChild(btn);
        }
    }

    function selectLevel(nextLevel) {
        if (nextLevel < 1 || nextLevel > MAX_LEVEL || nextLevel === level) return;
        level = nextLevel;
        levelCorrect = 0;
        updateLevelUI();
        renderLevelButtons();
        generateNewPattern();
    }

    /* ---------------- 分数与桥接 ---------------- */

    function updateScoreUI() {
        const el = document.getElementById('score');
        if (el) el.textContent = String(score);
    }

    function reportScore(delta) {
        if (delta <= 0) return;
        if (window.__gameBridge && typeof window.__gameBridge.score === 'function') {
            window.__gameBridge.score(delta);
        }
    }

    function syncBridgeScore() {
        if (window.__gameBridge && typeof window.__gameBridge.setScore === 'function') {
            window.__gameBridge.setScore(score);
        }
    }

    /* ---------------- 提示系统 ---------------- */

    function updateHintButton() {
        const btn = document.getElementById('hintButton');
        if (!btn) return;
        const left = Math.max(0, HINT_LIMIT - hintsUsed);
        btn.textContent = left > 0 ? '💡 提示（剩 ' + left + ' 次）' : '💡 提示已用完';
        btn.disabled = left === 0 || answered;
    }

    function setRuleHint(text) {
        const el = document.getElementById('ruleHint');
        if (el) el.textContent = text;
    }

    function describeRule(cycles) {
        const parts = [];
        if (cycles.shape.length > 1) parts.push('形状每 ' + cycles.shape.length + ' 个循环');
        if (cycles.color.length > 1) parts.push('颜色每 ' + cycles.color.length + ' 个循环');
        if (cycles.size.length > 1) parts.push('大小每 ' + cycles.size.length + ' 个循环');
        return '线索：' + parts.join('，') + '。按这个节奏往后数一格就是答案。';
    }

    // 按顺序逐个抖动，演示“节奏”
    function playRhythm() {
        const items = document.querySelectorAll('#patternSequence .pattern-item');
        Array.prototype.forEach.call(items, function (item, index) {
            setTimeout(function () {
                item.classList.add('wiggle');
                setTimeout(function () { item.classList.remove('wiggle'); }, 450);
            }, index * 400);
        });
    }

    // 在每一轮周期的起点做标记，帮助看出分组
    function markCycleStarts() {
        const cycles = currentPattern.cycles;
        const period = lcm(lcm(cycles.shape.length, cycles.color.length), cycles.size.length);
        if (period <= 1 || period >= currentPattern.sequence.length) return;
        const items = document.querySelectorAll('#patternSequence .pattern-item');
        Array.prototype.forEach.call(items, function (item, index) {
            if (item.classList.contains('question-item')) return;
            if (index % period === 0) item.classList.add('cycle-start');
        });
    }

    function matchesAnswer(element) {
        const answer = currentPattern.answer;
        return element.dataset.shape === answer.shape &&
            element.dataset.color === answer.color &&
            element.dataset.size === answer.size;
    }

    function eliminateWrongChoice() {
        const all = document.querySelectorAll('#choicesArea .choice-item:not(.eliminated)');
        const wrongs = Array.prototype.filter.call(all, function (item) {
            return !matchesAnswer(item);
        });
        if (wrongs.length <= 1) return false;
        wrongs[randomInt(0, wrongs.length - 1)].classList.add('eliminated');
        return true;
    }

    function useHint() {
        if (answered || hintsUsed >= HINT_LIMIT) return;

        hintsUsed += 1;
        updateHintButton();

        if (hintsUsed === 1) {
            setRuleHint(describeRule(currentPattern.cycles));
            playRhythm();
            markCycleStarts();
            return;
        }

        const removed = eliminateWrongChoice();
        const excluded = document.querySelectorAll('#choicesArea .choice-item.eliminated').length;
        if (removed) {
            setRuleHint('已帮你排除 ' + excluded + ' 个错误选项，剩下的再对比一下规律。');
        } else {
            setRuleHint('只剩两个选项了，仔细看看最后一组的开头是什么。');
        }
    }

    /* ---------------- 出题流程 ---------------- */

    function generateNewPattern() {
        if (nextPatternTimer) {
            clearTimeout(nextPatternTimer);
            nextPatternTimer = null;
        }
        hintsUsed = 0;
        answered = false;
        currentPattern = generatePattern(level);

        displayPattern();
        generateChoices();

        const feedback = document.getElementById('feedback');
        feedback.textContent = '';
        feedback.className = 'feedback';

        const dropZone = document.getElementById('dropZone');
        dropZone.innerHTML = '<div class="drop-placeholder">把答案拖到这里</div>';
        dropZone.classList.remove('correct', 'wrong');

        setRuleHint('');
        updateHintButton();
        updateLevelUI();
        document.getElementById('patternSequence').scrollTop = 0;
    }

    /* ---------------- 交互 ---------------- */

    function checkAnswer(element) {
        if (answered) return;

        const dropZone = document.getElementById('dropZone');
        const feedback = document.getElementById('feedback');

        if (matchesAnswer(element)) {
            answered = true;
            document.getElementById('choicesArea').classList.add('locked');
            updateHintButton();

            dropZone.innerHTML = '';
            dropZone.appendChild(element.cloneNode(true));
            dropZone.classList.add('correct');

            const gained = Math.max(0, BASE_POINTS - hintsUsed);
            score += gained;
            levelCorrect += 1;
            updateScoreUI();
            reportScore(gained);

            let message = '🎉 太棒了！你找到了规律！（+' + gained + ' 分）';

            // 本关答对足够题目即过关，自动进入下一关
            if (levelCorrect >= QUESTIONS_PER_LEVEL) {
                levelCorrect = 0;
                if (level < MAX_LEVEL) {
                    level += 1;
                    updateLevelUI();
                    renderLevelButtons();
                    message += ' ⭐ 本关完成！自动进入第 ' + level + ' 关。';
                } else {
                    message += ' 👑 恭喜通关全部 ' + MAX_LEVEL + ' 关！可以点关卡按钮重玩任意一关。';
                }
            }
            feedback.textContent = message;
            feedback.className = 'feedback correct';

            nextPatternTimer = setTimeout(generateNewPattern, 2500);
        } else {
            dropZone.classList.add('wrong');
            feedback.textContent = '🤔 不太对，再试试！';
            feedback.className = 'feedback wrong';

            setTimeout(function () {
                dropZone.classList.remove('wrong');
                if (!answered) {
                    feedback.textContent = '';
                    feedback.className = 'feedback';
                }
            }, 1500);
        }
    }

    function setupDragAndDrop() {
        let draggedElement = null;

        document.addEventListener('dragstart', function (e) {
            if (e.target.classList && e.target.classList.contains('choice-item') &&
                !e.target.classList.contains('eliminated')) {
                draggedElement = e.target;
                e.target.style.opacity = '0.5';
            }
        });

        document.addEventListener('dragend', function (e) {
            if (e.target.classList && e.target.classList.contains('choice-item')) {
                e.target.style.opacity = '';
            }
        });

        const dropZone = document.getElementById('dropZone');

        dropZone.addEventListener('dragover', function (e) {
            e.preventDefault();
            dropZone.classList.add('drag-over');
        });

        dropZone.addEventListener('dragleave', function () {
            dropZone.classList.remove('drag-over');
        });

        dropZone.addEventListener('drop', function (e) {
            e.preventDefault();
            dropZone.classList.remove('drag-over');
            if (draggedElement) checkAnswer(draggedElement);
        });

        // 移动端：点选即作答
        document.addEventListener('click', function (e) {
            const choiceItem = e.target.closest ? e.target.closest('.choice-item') : null;
            if (choiceItem) checkAnswer(choiceItem);
        });
    }

    /* ---------------- 启动 ---------------- */

    function init() {
        renderLevelButtons();
        updateLevelUI();
        updateScoreUI();
        setupDragAndDrop();
        syncBridgeScore();

        const hintButton = document.getElementById('hintButton');
        hintButton.addEventListener('click', useHint);

        generateNewPattern();
    }

    window.onload = init;
})();
