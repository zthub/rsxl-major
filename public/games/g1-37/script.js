var ctx = myCanvas.getContext("2d");
var FPS = 40;
var jump_amount = -7.6;
var max_fall_speed = 6.5;
var acceleration = 0.72;
var pipe_speed = -1.6;
var game_mode = "prestart";
var time_game_last_running;
var bottom_bar_offset = 0;
var pipes = [];

function MySprite(img_url) {
  this.x = 0;
  this.y = 0;
  this.visible = true;
  this.velocity_x = 0;
  this.velocity_y = 0;
  this.MyImg = new Image();
  this.MyImg.src = img_url || "";
  this.angle = 0;
  this.flipV = false;
  this.flipH = false;
}
MySprite.prototype.Do_Frame_Things = function () {
  ctx.save();
  ctx.translate(this.x + this.MyImg.width / 2, this.y + this.MyImg.height / 2);
  ctx.rotate((this.angle * Math.PI) / 180);
  if (this.flipV) ctx.scale(1, -1);
  if (this.flipH) ctx.scale(-1, 1);
  if (this.visible) {
    if (typeof this.draw === "function") this.draw(this);
    else ctx.drawImage(this.MyImg, -this.MyImg.width / 2, -this.MyImg.height / 2);
  }
  this.x = this.x + this.velocity_x;
  this.y = this.y + this.velocity_y;
  ctx.restore();
};
function spriteWidth(sprite) {
  return sprite.MyImg ? sprite.MyImg.width : sprite.width;
}
function spriteHeight(sprite) {
  return sprite.MyImg ? sprite.MyImg.height : sprite.height;
}
function getHitbox(sprite) {
  var w = sprite.hitW || spriteWidth(sprite);
  var h = sprite.hitH || spriteHeight(sprite);
  return {
    x: sprite.x + (spriteWidth(sprite) - w) / 2,
    y: sprite.y + (spriteHeight(sprite) - h) / 2,
    w: w,
    h: h,
  };
}
function ImagesTouching(thing1, thing2) {
  if (!thing1.visible || !thing2.visible) return false;
  var a = getHitbox(thing1);
  var b = getHitbox(thing2);
  if (a.x >= b.x + b.w || a.x + a.w <= b.x) return false;
  if (a.y >= b.y + b.h || a.y + a.h <= b.y) return false;
  return true;
}
function Got_Player_Input(MyEvent) {
  switch (game_mode) {
    case "prestart": {
      game_mode = "running";
      break;
    }
    case "running": {
      bird.velocity_y = jump_amount;
      break;
    }
    case "over":
      if (new Date() - time_game_last_running > 1000) {
        reset_game();
        game_mode = "running";
        break;
      }
  }
  MyEvent.preventDefault();
}
addEventListener("touchstart", Got_Player_Input);
addEventListener("mousedown", Got_Player_Input);
addEventListener("keydown", Got_Player_Input);
function make_bird_slow_and_fall() {
  if (bird.velocity_y < max_fall_speed) {
    bird.velocity_y = bird.velocity_y + acceleration;
  }
  if (bird.y > myCanvas.height - bird.height) {
    bird.velocity_y = 0;
    game_mode = "over";
  }
  if (bird.y < 0 - bird.height) {
    bird.velocity_y = 0;
    game_mode = "over";
  }
}

function drawPipe(sprite) {
  var w = sprite.MyImg.width;
  var h = sprite.MyImg.height;
  var grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  grad.addColorStop(0, "#14532d");
  grad.addColorStop(0.25, "#22c55e");
  grad.addColorStop(0.6, "#16a34a");
  grad.addColorStop(1, "#14532d");
  ctx.fillStyle = grad;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(-w / 2 + 7, -h / 2 + 4, 8, h - 8);
  ctx.fillStyle = "#14532d";
  ctx.fillRect(-w / 2 - 5, h / 2 - 18, w + 10, 18);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fillRect(-w / 2 - 5, h / 2 - 18, w + 10, 4);
}

function add_pipe(x_pos, top_of_gap, gap_width) {
  var top_pipe = new MySprite();
  top_pipe.MyImg = pipe_piece;
  top_pipe.draw = drawPipe;
  top_pipe.x = x_pos;
  top_pipe.y = top_of_gap - pipe_piece.height;
  top_pipe.velocity_x = pipe_speed;
  pipes.push(top_pipe);
  var bottom_pipe = new MySprite();
  bottom_pipe.MyImg = pipe_piece;
  bottom_pipe.draw = drawPipe;
  bottom_pipe.flipV = true;
  bottom_pipe.x = x_pos;
  bottom_pipe.y = top_of_gap + gap_width;
  bottom_pipe.velocity_x = pipe_speed;
  pipes.push(bottom_pipe);
}
function make_bird_tilt_appropriately() {
  if (bird.velocity_y < 0) {
    bird.angle = -15;
  } else if (bird.angle < 70) {
    bird.angle = bird.angle + 4;
  }
}
function show_the_pipes() {
  for (var i = 0; i < pipes.length; i++) {
    pipes[i].Do_Frame_Things();
  }
}
function check_for_end_game() {
  for (var i = 0; i < pipes.length; i++)
    if (ImagesTouching(bird, pipes[i])) game_mode = "over";
}
function display_intro_instructions() {
  ctx.font = "25px Arial";
  ctx.fillStyle = "red";
  ctx.textAlign = "center";
  ctx.fillText(
    "按任意键或点击开始",
    myCanvas.width / 2,
    myCanvas.height / 4
  );
}
function display_game_over() {
  var score = 0;
  for (var i = 0; i < pipes.length; i++)
    if (pipes[i].x < bird.x) score = score + 0.5;
  ctx.font = "30px Arial";
  ctx.fillStyle = "red";
  ctx.textAlign = "center";
  ctx.fillText("游戏结束", myCanvas.width / 2, 100);
  ctx.fillText("得分： " + score, myCanvas.width / 2, 150);
  ctx.font = "20px Arial";
  ctx.fillText("点击或按键再玩一次", myCanvas.width / 2, 300);
}
function display_bar_running_along_bottom() {
  if (bottom_bar_offset < -23) bottom_bar_offset = 0;
  ctx.drawImage(
    bottom_bar,
    bottom_bar_offset,
    myCanvas.height - bottom_bar.height
  );
}
function reset_game() {
  bird.y = myCanvas.height / 2;
  bird.angle = 0;
  pipes = []; // erase all the pipes from the array
  add_all_my_pipes(); // and load them back in their starting positions
}
function add_all_my_pipes() {
  add_pipe(520, 120, 175);
  add_pipe(880, 80, 170);
  add_pipe(1240, 245, 170);
  add_pipe(1600, 160, 165);
  add_pipe(1960, 110, 165);
  add_pipe(2320, 185, 160);
  add_pipe(2680, 245, 160);
  add_pipe(3040, 70, 155);
  add_pipe(3400, 160, 155);
  add_pipe(3760, 230, 150);
  add_pipe(4120, 115, 150);
  var finish_line = new MySprite("http://s2js.com/img/etc/flappyend.png");
  finish_line.x = 4500;
  finish_line.velocity_x = pipe_speed;
  pipes.push(finish_line);
}
var pipe_piece = { width: 54, height: 600 };
add_all_my_pipes();
function Do_a_Frame() {
  ctx.clearRect(0, 0, myCanvas.width, myCanvas.height);
  bird.Do_Frame_Things();
  display_bar_running_along_bottom();
  switch (game_mode) {
    case "prestart": {
      display_intro_instructions();
      break;
    }
    case "running": {
      time_game_last_running = new Date();
      bottom_bar_offset = bottom_bar_offset + pipe_speed;
      show_the_pipes();
      make_bird_tilt_appropriately();
      make_bird_slow_and_fall();
      check_for_end_game();
      break;
    }
    case "over": {
      make_bird_slow_and_fall();
      display_game_over();
      break;
    }
  }
}
var bottom_bar = new Image();
bottom_bar.src = "http://s2js.com/img/etc/flappybottom.png";

function drawCuteBird() {
  var w = bird.width;
  var h = bird.height;
  var flap = Math.sin(bird.flapTime / 3) * 0.5;
  ctx.save();
  ctx.translate(bird.x + w / 2, bird.y + h / 2);
  ctx.rotate((bird.angle * Math.PI) / 180);

  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.moveTo(-16, 1);
  ctx.lineTo(-27, -9);
  ctx.lineTo(-25, 9);
  ctx.closePath();
  ctx.fill();

  var body = ctx.createLinearGradient(-16, -14, 16, 14);
  body.addColorStop(0, "#ffe08a");
  body.addColorStop(1, "#fb923c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fff7ed";
  ctx.beginPath();
  ctx.ellipse(4, 5, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(-4, -2);
  ctx.rotate(flap + (bird.velocity_y < 0 ? -0.45 : 0.2));
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(9, -5, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(11, -5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(11.8, -5.8, 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(16, -1);
  ctx.lineTo(27, 2);
  ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(244, 63, 94, 0.45)";
  ctx.beginPath();
  ctx.arc(3, 4, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

var bird = {
  x: myCanvas.width / 3,
  y: myCanvas.height / 2,
  visible: true,
  velocity_x: 0,
  velocity_y: 0,
  width: 44,
  height: 34,
  hitW: 26,
  hitH: 22,
  angle: 0,
  flapTime: 0,
  Do_Frame_Things: function () {
    drawCuteBird();
    this.x += this.velocity_x;
    this.y += this.velocity_y;
    this.flapTime += 1;
  },
};

setInterval(Do_a_Frame, 1000 / FPS);


/* === 父窗口桥接：分数/结束 === */

(function(){
  window.alert=function(m){ window.__gameBridge.gameOver(); };
})();
