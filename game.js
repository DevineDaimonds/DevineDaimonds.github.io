document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);

  const area = $("game-area");
  if (!area) return;

  const player = $("game-player");
  const overlay = $("game-overlay");
  const startButton = $("game-start");
  const message = $("game-message");
  const description = $("game-description");

  const scoreDisplay = $("game-score");
  const bestDisplay = $("game-best");
  const livesDisplay = $("game-lives");
  const comboDisplay = $("game-combo");
  const shieldDisplay = $("game-shield");

  const leftButton = $("game-left");
  const rightButton = $("game-right");
  const pauseButton = $("game-pause");
  const quitButton = $("game-quit");
  const soundButton = $("game-sound");
  const difficultySelect = $("game-difficulty");

  const PLAYER_WIDTH = 54;
  const OBJECT_SIZE = 32;
  const PLAYER_SPEED = 360;

  const SETTINGS = {
    easy: { speed: 0.75, spawn: 1.1, bomb: 0.14 },
    normal: { speed: 1, spawn: 0.85, bomb: 0.24 },
    hard: { speed: 1.4, spawn: 0.55, bomb: 0.35 }
  };

  const ICONS = {
    diamond: "💎",
    gold: "💛",
    shield: "🛡️",
    heart: "❤️",
    bomb: "💣"
  };

  let score = 0;
  let lives = 3;
  let combo = 0;
  let shield = false;
  let best = 0;

  try {
    const saved = Number(localStorage.getItem("diamond-catcher-best"));
    best = Number.isFinite(saved) && saved > 0 ? saved : 0;
  } catch (error) {
    best = 0;
  }

  let state = "ready"; // ready, playing, paused, over
  let soundEnabled = true;
  let audioContext = null;

  let playerX = 0;
  let objects = [];
  let keys = { left: false, right: false };

  let lastTime = 0;
  let spawnTimer = 0;
  let animationId = null;

  function width() {
    return area.clientWidth;
  }

  function height() {
    return area.clientHeight;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function settings() {
    return SETTINGS[difficultySelect.value] || SETTINGS.normal;
  }

  async function activateAudio() {
    if (!soundEnabled) return false;

    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return false;

      if (!audioContext) {
        audioContext = new AudioContextClass();
      }

      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      return audioContext.state === "running";
    } catch (error) {
      console.warn("Audio unavailable:", error);
      return false;
    }
  }

  function playSound(frequency = 500, duration = 0.12) {
    if (!soundEnabled || !audioContext ||
        audioContext.state !== "running") return;

    try {
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now);

      gain.gain.setValueAtTime(0.10, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      oscillator.start(now);
      oscillator.stop(now + duration);
    } catch (error) {
      console.warn("Sound playback failed:", error);
    }
  }

  function saveBest() {
    if (score <= best) return;

    best = score;

    try {
      localStorage.setItem("diamond-catcher-best", String(best));
    } catch (error) {}
  }

  function updateStats() {
    scoreDisplay.textContent = score;
    bestDisplay.textContent = best;
    livesDisplay.textContent = lives;
    comboDisplay.textContent = combo;
    shieldDisplay.textContent = shield ? "On" : "Off";
    player.classList.toggle("has-shield", shield);
  }

  function drawPlayer() {
    player.style.left = playerX + "px";
  }

  function clearObjects() {
    objects.forEach(object => object.element.remove());
    objects = [];
    area.querySelectorAll(".game-popup").forEach(el => el.remove());
  }

  function popup(text, x, y) {
    const element = document.createElement("div");
    element.className = "game-popup";
    element.textContent = text;

    element.style.left = clamp(x, 0, Math.max(0, width() - 50)) + "px";
    element.style.top = clamp(y, 0, Math.max(0, height() - 35)) + "px";

    area.appendChild(element);
    setTimeout(() => element.remove(), 700);
  }

  function chooseType() {
    const random = Math.random();
    const bombChance = settings().bomb;

    if (random < bombChance) return "bomb";
    if (random < bombChance + 0.05) return "gold";
    if (random < bombChance + 0.08) return "shield";
    if (random < bombChance + 0.11) return "heart";

    return "diamond";
  }

  function spawnObject() {
    const type = chooseType();
    const element = document.createElement("div");

    element.className = "game-object";
    element.textContent = ICONS[type];
    element.setAttribute("aria-hidden", "true");

    const x = Math.random() * Math.max(0, width() - OBJECT_SIZE);

    objects.push({
      element,
      type,
      x,
      y: -OBJECT_SIZE,
      speed: (
        140 +
        Math.min(score * 0.5, 140) +
        Math.random() * 70
      ) * settings().speed
    });

    area.appendChild(element);
  }

  function removeObject(index) {
    objects[index].element.remove();
    objects.splice(index, 1);
  }

  function collect(object) {
    const { type, x, y } = object;

    if (type === "bomb") {
      combo = 0;

      if (shield) {
        shield = false;
        popup("🛡️ BLOCKED!", x, y);
        playSound(300, 0.15);
      } else {
        lives--;
        popup("-1 ❤️", x, y);
        playSound(160, 0.2);
      }
    } else if (type === "heart") {
      lives = Math.min(lives + 1, 5);
      popup("+1 ❤️", x, y);
      playSound(700);
    } else if (type === "shield") {
      shield = true;
      popup("🛡️ SHIELD!", x, y);
      playSound(850);
    } else {
      combo++;

      const multiplier = Math.min(
        5,
        1 + Math.floor((combo - 1) / 5)
      );

      const points = (type === "gold" ? 50 : 10) * multiplier;

      score += points;
      saveBest();

      popup("+" + points + " ✨", x, y);
      playSound(type === "gold" ? 950 : 550 + multiplier * 70);
    }

    updateStats();

    if (lives <= 0) {
      endGame();
    }
  }

  function endGame() {
    state = "over";
    cancelAnimationFrame(animationId);
    animationId = null;

    keys.left = false;
    keys.right = false;

    saveBest();
    updateStats();

    pauseButton.disabled = true;
    quitButton.disabled = true;
    pauseButton.textContent = "⏸ Pause";
    difficultySelect.disabled = false;

    message.textContent = "Game Over!";
    description.textContent =
      "You scored " + score + " points. Best score: " + best + ".";

    startButton.textContent = "🔄 Play Again";
    overlay.hidden = false;
  }

  function quitGame() {
  if (state !== "playing" && state !== "paused") return;

  // Stop the animation loop
  state = "ready";
  cancelAnimationFrame(animationId);
  animationId = null;

  // Save the best score
  saveBest();

  // Remove falling objects
  clearObjects();

  // Reset the game
  score = 0;
  lives = 3;
  combo = 0;
  shield = false;
  spawnTimer = 0;

  keys.left = false;
  keys.right = false;

  playerX = width() / 2;
  drawPlayer();

  // Reset controls
  pauseButton.disabled = true;
  pauseButton.textContent = "⏸ Pause";
  quitButton.disabled = true;
  difficultySelect.disabled = false;

  // Return to welcome screen
  message.textContent = "Diamond Catcher 💎";
  description.textContent = "Ready for another adventure?";
  startButton.textContent = "▶ Start Game";
  overlay.hidden = false;

  updateStats();
}

  function update(delta) {
    const direction =
      (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    playerX = clamp(
      playerX + direction * PLAYER_SPEED * delta,
      PLAYER_WIDTH / 2,
      Math.max(PLAYER_WIDTH / 2, width() - PLAYER_WIDTH / 2)
    );

    drawPlayer();

    spawnTimer += delta;

    const interval = Math.max(
      0.3,
      settings().spawn - score / 2000
    );

    if (spawnTimer >= interval) {
      spawnTimer = 0;
      spawnObject();
    }

    const basketTop = height() - 65;
    const basketBottom = height() - 8;

    for (let i = objects.length - 1; i >= 0; i--) {
      const object = objects[i];

      object.y += object.speed * delta;

      object.element.style.transform =
        "translate(" + object.x + "px, " + object.y + "px)";

      const objectCenter = object.x + OBJECT_SIZE / 2;

      const horizontallyAligned =
        Math.abs(objectCenter - playerX) < PLAYER_WIDTH / 2 + 9;

      const verticallyAligned =
        object.y + OBJECT_SIZE >= basketTop &&
        object.y <= basketBottom;

      if (horizontallyAligned && verticallyAligned) {
        collect(object);
        removeObject(i);

        if (state !== "playing") return;
        continue;
      }

      if (object.y > height()) {
        if (object.type === "diamond" || object.type === "gold") {
          combo = 0;
          updateStats();
        }

        removeObject(i);
      }
    }
  }

  function gameLoop(timestamp) {
    if (state !== "playing") return;

    const delta = Math.min(
      Math.max((timestamp - lastTime) / 1000, 0),
      0.05
    );

    lastTime = timestamp;
    update(delta);

    if (state === "playing") {
      animationId = requestAnimationFrame(gameLoop);
    }
  }

  function startGame() {
    cancelAnimationFrame(animationId);
    clearObjects();

    score = 0;
    lives = 3;
    combo = 0;
    shield = false;
    spawnTimer = 0;

    keys.left = false;
    keys.right = false;

    playerX = width() / 2;
    drawPlayer();

    state = "playing";

    pauseButton.disabled = false;
    quitButton.disabled = false;
    pauseButton.textContent = "⏸ Pause";
    difficultySelect.disabled = true;

    overlay.hidden = true;

    updateStats();
    area.focus();

    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
  }

  function pauseGame() {
    if (state !== "playing") return;

    state = "paused";
    cancelAnimationFrame(animationId);
    animationId = null;

    keys.left = false;
    keys.right = false;

    message.textContent = "Game Paused ⏸️";
    description.textContent = "Your score is safe. Ready to continue?";
    startButton.textContent = "▶ Resume Game";

    overlay.hidden = false;
    pauseButton.textContent = "▶ Resume";
  }

  function resumeGame() {
    if (state !== "paused") return;

    state = "playing";
    overlay.hidden = true;
    pauseButton.textContent = "⏸ Pause";

    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
    area.focus();
  }

  function togglePause() {
    if (state === "playing") {
      pauseGame();
    } else if (state === "paused") {
      resumeGame();
    }
  }

  startButton.addEventListener("click", () => {
    activateAudio();

    if (state === "paused") {
      resumeGame();
    } else {
      startGame();
    }
  });

  pauseButton.addEventListener("click", togglePause);
  quitButton.addEventListener("click", quitGame);

  soundButton.addEventListener("click", async () => {
    soundEnabled = !soundEnabled;

    soundButton.textContent = soundEnabled
      ? "🔊 Sound On"
      : "🔇 Sound Off";

    soundButton.setAttribute("aria-pressed", String(soundEnabled));

    if (soundEnabled) {
      const activated = await activateAudio();
      if (activated) playSound(750, 0.15);
    }
  });

  document.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    const target = event.target;
    const typing = target instanceof Element &&
      target.matches("input, textarea, select, [contenteditable='true']");

    if (typing) return;

    if (key === "p" && !event.repeat &&
        (state === "playing" || state === "paused")) {
      event.preventDefault();
      togglePause();
      return;
    }

    if (state !== "playing") return;

    if (["arrowleft", "arrowright", "a", "d"].includes(key)) {
      event.preventDefault();

      if (key === "arrowleft" || key === "a") keys.left = true;
      if (key === "arrowright" || key === "d") keys.right = true;
    }
  });

  document.addEventListener("keyup", event => {
    const key = event.key.toLowerCase();

    if (key === "arrowleft" || key === "a") keys.left = false;
    if (key === "arrowright" || key === "d") keys.right = false;
  });

  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
  });

  function bindDirection(button, direction) {
    button.addEventListener("pointerdown", event => {
      event.preventDefault();

      if (state === "playing") {
        keys[direction] = true;
      }

      button.setPointerCapture(event.pointerId);
    });

    ["pointerup", "pointercancel", "lostpointercapture"].forEach(name => {
      button.addEventListener(name, () => {
        keys[direction] = false;
      });
    });
  }

  bindDirection(leftButton, "left");
  bindDirection(rightButton, "right");

  function moveToPointer(event) {
    if (state !== "playing") return;

    const bounds = area.getBoundingClientRect();

    playerX = clamp(
      event.clientX - bounds.left,
      PLAYER_WIDTH / 2,
      Math.max(PLAYER_WIDTH / 2, width() - PLAYER_WIDTH / 2)
    );

    drawPlayer();
  }

  area.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    moveToPointer(event);
  });

  area.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" && event.buttons) {
      moveToPointer(event);
    }
  });

  window.addEventListener("resize", () => {
    playerX = clamp(
      playerX,
      PLAYER_WIDTH / 2,
      Math.max(PLAYER_WIDTH / 2, width() - PLAYER_WIDTH / 2)
    );

    drawPlayer();
  });

  playerX = width() / 2;
  drawPlayer();
  updateStats();
});