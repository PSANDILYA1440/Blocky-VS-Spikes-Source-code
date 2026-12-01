(() => {
  // DOM Elements
  const game = document.querySelector("#game");
  const blocky = document.querySelector("#blocky");
  const scoreDisplay = document.querySelector("#score");
  const bestDisplay = document.querySelector("#best-score");
  const finalScore = document.querySelector("#final-score");
  const startScreen = document.querySelector("#start-screen");
  const gameOverScreen = document.querySelector("#game-over-screen");
  const startButton = document.querySelector("#start-button");
  const restartButton = document.querySelector("#restart-button");
  const soundButton = document.querySelector("#sound-button");
  
  // Menu & UI Elements
  const menuButton = document.querySelector("#menu-button");
  const menuPanel = document.querySelector("#menu-panel");
  const closeMenu = document.querySelector("#close-menu");
  const aboutBtn = document.querySelector("#about-btn");
  const aboutOverlay = document.querySelector("#about-overlay");
  const closeAbout = document.querySelector("#close-about");
  const leaderboardList = document.querySelector("#leaderboard-list");
  const playerName = document.querySelector("#player-name");
  const submitScoreBtn = document.querySelector("#submit-score-btn");
  const submitStatus = document.querySelector("#submit-status");
  const shareButton = document.querySelector("#share-button");
  const shareFallbacks = document.querySelector("#share-fallbacks");
  const shareWa = document.querySelector("#share-wa");
  const shareStatus = document.querySelector("#share-status");
  const shareDiscord = document.querySelector("#share-discord");
  const shareSignal = document.querySelector("#share-signal");

  if (!game || !blocky) return;

  // State
  const bestKey = "blocky-vs-spikes-best";
  const nameKey = "blocky-vs-spikes-name";
  let running = false;
  let jumping = false;
  let score = 0;
  let startedAt = 0;
  let frameId = 0;
  let muted = localStorage.getItem("blocky-sound-muted") === "true";
  let audioContext;
  let spikes = [];
  let nextSpawnTime = 0;
  let baseSpeed = 7; // Pixels per frame

  // Load Saved Data
  const storedBest = Number.parseInt(localStorage.getItem(bestKey), 10) || 0;
  bestDisplay.textContent = storedBest;
  updateSoundButton();
  const savedName = localStorage.getItem(nameKey);
  if (savedName) playerName.value = savedName;

  // --- Audio ---
  function getAudioContext() {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }
  function playTone(frequency, duration, type = "square", volume = 0.08, slideTo) {
    if (muted || !window.AudioContext && !window.webkitAudioContext) return;
    const context = getAudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(now); oscillator.stop(now + duration + 0.03);
  }
  const playJumpSound = () => playTone(330, 0.12, "square", 0.055, 660);
  const playScoreSound = () => playTone(740, 0.08, "square", 0.045, 880);
  const playCrashSound = () => playTone(160, 0.22, "sawtooth", 0.07, 70);

  function updateSoundButton() {
    soundButton.textContent = muted ? "OFF" : "ON";
    soundButton.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
  }

  // --- Hitboxes & Collision ---
  function getBlockyHitBox() {
    const rect = blocky.getBoundingClientRect();
    return {
      left: rect.left + rect.width * 0.2, 
      right: rect.right - rect.width * 0.2,
      top: rect.top + rect.height * 0.2, 
      bottom: rect.bottom - rect.height * 0.1,
    };
  }

  function getSpikeHitBox(el) {
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left + rect.width * 0.25, 
      right: rect.right - rect.width * 0.25,
      top: rect.top + rect.height * 0.6, 
      bottom: rect.bottom - rect.height * 0.1,
    };
  }

  function checkCollision() {
    const bBox = getBlockyHitBox();
    for (let sp of spikes) {
      const sBox = getSpikeHitBox(sp);
      if (bBox.left < sBox.right && bBox.right > sBox.left && bBox.top < sBox.bottom && bBox.bottom > sBox.top) {
        return true;
      }
    }
    return false;
  }

  // --- Game Logic ---
  function jump() {
    if (!running || jumping) return;
    jumping = true;
    blocky.classList.remove("is-jumping");
    void blocky.offsetWidth; // Force reflow
    blocky.classList.add("is-jumping");
    playJumpSound();
    setTimeout(() => { jumping = false; }, 800);
  }

  function spawnSpike() {
    const count = Math.random() > 0.8 ? 2 : 1; 
    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      el.className = "spikes";
      el.innerHTML = "<span></span>";
      
      // Start perfectly at the right edge of the screen, plus offset for doubles
      const startX = game.offsetWidth + 20 + (i * 100);
      el.dataset.x = startX;
      el.style.transform = `translateX(${startX}px)`;
      
      game.appendChild(el);
      spikes.push(el);
    }
  }

  function update(time) {
    if (!running) return;

    // Update Score & Speed
    score = Math.floor((performance.now() - startedAt) / 120);
    scoreDisplay.textContent = score;
    const currentSpeed = baseSpeed + (score * 0.015);

    // Spawn logic
    if (time > nextSpawnTime) {
      spawnSpike();
      nextSpawnTime = time + 1000 + Math.random() * 1200; // Random spawn gap
    }

    // Move Spikes
    for (let i = spikes.length - 1; i >= 0; i--) {
      const sp = spikes[i];
      let x = parseFloat(sp.dataset.x);
      x -= currentSpeed;
      sp.dataset.x = x;
      sp.style.transform = `translateX(${x}px)`;

      // If it goes off the left side, delete it
      if (x < -200) {
        sp.remove();
        spikes.splice(i, 1);
      }
    }

    // Check Collision
    if (checkCollision()) {
      endGame();
      return;
    }

    frameId = requestAnimationFrame(update);
  }

  function startGame() {
    getAudioContext();
    cancelAnimationFrame(frameId);
    running = true;
    jumping = false;
    score = 0;
    startedAt = performance.now();
    scoreDisplay.textContent = "0";
    startScreen.classList.add("is-hidden");
    gameOverScreen.classList.add("is-hidden");
    shareFallbacks.classList.add("is-hidden");
    submitStatus.textContent = "";
    blocky.classList.remove("is-jumping");
    
    // Clean up old spikes
    spikes.forEach(s => s.remove());
    spikes = [];
    nextSpawnTime = performance.now() + 800; 

    playTone(440, 0.08, "square", 0.045, 660);
    frameId = requestAnimationFrame(update);
  }

  function endGame() {
    running = false;
    cancelAnimationFrame(frameId);
    finalScore.textContent = score;
    playCrashSound();

    if (score > Number.parseInt(bestDisplay.textContent, 10)) {
      bestDisplay.textContent = score;
      localStorage.setItem(bestKey, String(score));
    }

    gameOverScreen.classList.remove("is-hidden");
    submitScoreBtn.disabled = false;
    submitScoreBtn.textContent = "Submit Score";
  }

  // --- API Calls ---
  async function submitScore() {
    const name = playerName.value.trim();
    if (!name) {
      submitStatus.textContent = "Please enter a name.";
      return;
    }
    if (score === 0) {
      submitStatus.textContent = "Score too low to submit.";
      return;
    }

    localStorage.setItem(nameKey, name);
    submitScoreBtn.disabled = true;
    submitScoreBtn.textContent = "Submitting...";
    submitStatus.textContent = "";

    try {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, score })
      });
      if (!res.ok) throw new Error();
      
      submitStatus.textContent = "Score submitted!";
      submitStatus.style.color = "#25c24a";
      submitScoreBtn.textContent = "Submitted";
    } catch (e) {
      submitStatus.textContent = "Error submitting score.";
      submitStatus.style.color = "#f72585";
      submitScoreBtn.disabled = false;
      submitScoreBtn.textContent = "Try Again";
    }
  }

  async function fetchLeaderboard() {
    leaderboardList.innerHTML = '<li class="loading">Loading...</li>';
    try {
      const res = await fetch("/api/leaderboard");
      if (!res.ok) throw new Error();
      const data = await res.json();
      
      leaderboardList.innerHTML = "";
      if (data.length === 0) {
        leaderboardList.innerHTML = '<li class="loading">No scores yet.</li>';
        return;
      }
      
      data.forEach((row, idx) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${idx + 1}. ${row.name}</span> <span>${row.score}</span>`;
        leaderboardList.appendChild(li);
      });
    } catch (e) {
      leaderboardList.innerHTML = '<li class="loading">Failed to load.</li>';
    }
  }

  // --- Sharing ---
  function shareScore() {
    const text = `I scored ${score} in Blocky VS The Spikes! Best: ${bestDisplay.textContent}. Can you beat me? Play here: https://blocky-vs-spikes.pages.dev`;
    const url = "https://blocky-vs-spikes.pages.dev";

    if (navigator.share) {
      navigator.share({ title: "Blocky VS The Spikes", text, url }).catch(() => {
        shareFallbacks.classList.remove("is-hidden");
      });
    } else {
      shareFallbacks.classList.remove("is-hidden");
    }

    const encoded = encodeURIComponent(text);
    shareWa.href = `https://wa.me/?text=${encoded}`;
    shareStatus.href = `https://wa.me/?text=${encoded}`;
    
    shareDiscord.onclick = () => {
      navigator.clipboard.writeText(text);
      alert("Copied! Paste into Discord.");
    };
    shareSignal.onclick = () => {
      navigator.clipboard.writeText(text);
      alert("Copied! Paste into Signal.");
    };
  }

  // --- Event Listeners ---
  startButton.addEventListener("click", startGame);
  restartButton.addEventListener("click", startGame);
  
  soundButton.addEventListener("click", (event) => {
    event.stopPropagation();
    muted = !muted;
    localStorage.setItem("blocky-sound-muted", String(muted));
    updateSoundButton();
    if (!muted) playTone(520, 0.08, "square", 0.045, 720);
  });
  
  game.addEventListener("pointerdown", (event) => {
    if (event.target.tagName !== "BUTTON" && !event.target.closest('.overlay')) handleAction(event);
  });
  
  window.addEventListener("keydown", (event) => {
    if ((event.code === "Space" || event.code === "ArrowUp") && document.activeElement.tagName !== "INPUT") {
      handleAction(event);
    }
  });

  function handleAction(event) {
    if (event) event.preventDefault();
    if (!running) startGame();
    else jump();
  }

  // Menu Logic
  menuButton.addEventListener("click", () => {
    const isHidden = menuPanel.classList.contains("is-hidden");
    menuPanel.classList.toggle("is-hidden");
    menuButton.setAttribute("aria-expanded", isHidden);
    if (isHidden) fetchLeaderboard();
  });

  closeMenu.addEventListener("click", () => {
    menuPanel.classList.add("is-hidden");
    menuButton.setAttribute("aria-expanded", "false");
  });

  aboutBtn.addEventListener("click", () => {
    menuPanel.classList.add("is-hidden");
    aboutOverlay.classList.remove("is-hidden");
  });

  closeAbout.addEventListener("click", () => {
    aboutOverlay.classList.add("is-hidden");
  });

  submitScoreBtn.addEventListener("click", submitScore);
  shareButton.addEventListener("click", shareScore);

})();
