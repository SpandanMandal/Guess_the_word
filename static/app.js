const canvas = document.getElementById("chalkboard");
const ctx = canvas.getContext("2d");
const boardHint = document.getElementById("board-hint");
const chalkSizeInput = document.getElementById("chalk-size");
const chalkSizeValue = document.getElementById("chalk-size-value");
const chalkDot = document.getElementById("chalk-dot");
const clearBtn = document.getElementById("clear-btn");
const predictBtn = document.getElementById("predict-btn");
const feedbackBanner = document.getElementById("feedback-banner");

const stageCard = document.getElementById("stage-card");
const heroOrb = document.getElementById("hero-orb");
const heroDigit = document.getElementById("hero-digit");
const reactionBadge = document.getElementById("reaction-badge");
const confidencePill = document.getElementById("confidence-pill");
const snapshotImg = document.getElementById("snapshot-img");
const snapshotPlaceholder = document.getElementById("snapshot-placeholder");
const spotlightStrip = document.getElementById("spotlight-strip");

const confettiCanvas = document.getElementById("confetti-canvas");
const confettiCtx = confettiCanvas.getContext("2d");

let isDrawing = false;
let hasInk = false;
let lastPoint = null;
let chalkSize = Number(chalkSizeInput.value) || 18;
let isPredicting = false;
let confettiParticles = [];
let confettiFrameId = null;

// Build 0-9 spotlight tiles once on load
const spotlightTiles = [];
for (let d = 0; d <= 9; d += 1) {
  const tile = document.createElement("div");
  tile.className = "digit-tile";
  tile.dataset.digit = String(d);
  tile.innerHTML = `
    <div class="tile-top">
      <span class="tile-digit">${d}</span>
      <span class="tile-pct">0.0%</span>
    </div>
    <div class="tile-bar-track">
      <div class="tile-bar-fill"></div>
    </div>
  `;
  spotlightStrip.appendChild(tile);
  spotlightTiles.push({
    tile,
    pctEl: tile.querySelector(".tile-pct"),
    barEl: tile.querySelector(".tile-bar-fill"),
  });
}

function updateChalkPreview() {
  chalkSize = Number(chalkSizeInput.value) || 18;
  chalkSizeValue.textContent = `${chalkSize}px`;
  const dotSize = Math.max(8, Math.round(chalkSize * 0.72));
  chalkDot.style.width = `${dotSize}px`;
  chalkDot.style.height = `${dotSize}px`;
}

function getCanvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

function drawChalkDot(point) {
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(point.x, point.y, chalkSize / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawChalkSegment(from, to) {
  ctx.save();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = chalkSize;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

function startStroke(clientX, clientY) {
  hideFeedback();
  isDrawing = true;
  if (!hasInk) {
    hasInk = true;
    boardHint.classList.add("hidden");
  }
  const point = getCanvasPoint(clientX, clientY);
  lastPoint = point;
  drawChalkDot(point);
}

function moveStroke(clientX, clientY) {
  if (!isDrawing || !lastPoint) return;
  const nextPoint = getCanvasPoint(clientX, clientY);
  drawChalkSegment(lastPoint, nextPoint);
  lastPoint = nextPoint;
}

function endStroke() {
  isDrawing = false;
  lastPoint = null;
}

// Mouse listeners
canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  startStroke(e.clientX, e.clientY);
});

canvas.addEventListener("mousemove", (e) => {
  moveStroke(e.clientX, e.clientY);
});

canvas.addEventListener("mouseup", endStroke);
canvas.addEventListener("mouseleave", endStroke);

// Touch listeners (prevent page scroll while drawing)
canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      startStroke(touch.clientX, touch.clientY);
    }
  },
  { passive: false }
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault();
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      moveStroke(touch.clientX, touch.clientY);
    }
  },
  { passive: false }
);

canvas.addEventListener(
  "touchend",
  (e) => {
    e.preventDefault();
    endStroke();
  },
  { passive: false }
);

function showFeedback(message) {
  feedbackBanner.textContent = message;
  feedbackBanner.classList.remove("hidden");
}

function hideFeedback() {
  feedbackBanner.textContent = "";
  feedbackBanner.classList.add("hidden");
}

function resetStage() {
  stageCard.classList.add("is-idle");
  heroDigit.textContent = "?";
  heroOrb.classList.remove("pop", "tone-high", "tone-mid", "tone-low");
  reactionBadge.className = "reaction-badge tone-idle";
  reactionBadge.innerHTML = 'Chalk up a digit on the slate and hit <strong>Predict</strong>!';
  confidencePill.textContent = "Waiting for chalk";

  snapshotImg.classList.add("hidden");
  snapshotImg.removeAttribute("src");
  snapshotPlaceholder.classList.remove("hidden");

  spotlightTiles.forEach(({ tile, pctEl, barEl }) => {
    tile.classList.remove("is-winner");
    pctEl.textContent = "0.0%";
    barEl.style.width = "0%";
  });
}

function clearBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  hasInk = false;
  boardHint.classList.remove("hidden");
  hideFeedback();
  resetStage();
}

function exportBlackboardPngBlob() {
  // Composite the transparent white-chalk drawing over solid black (#000000)
  // so backend preprocessing sees crisp white strokes on a pure dark slate.
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const exportCtx = exportCanvas.getContext("2d");
  exportCtx.fillStyle = "#000000";
  exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  exportCtx.drawImage(canvas, 0, 0);

  return new Promise((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Unable to export canvas image."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

function renderPrediction(data) {
  const { digit, confidence, probabilities, processed_image_base64: b64 } = data;

  stageCard.classList.remove("is-idle");
  heroDigit.textContent = String(digit);

  // Trigger pop animation cleanly on repeat predictions
  heroOrb.classList.remove("pop", "tone-high", "tone-mid", "tone-low");
  void heroOrb.offsetWidth;
  heroOrb.classList.add("pop");

  let toneClass = "tone-low";
  let reactionHtml = `Hmm, tricky handwriting... my best guess is <strong>${digit}</strong>`;

  if (confidence >= 95) {
    toneClass = "tone-high";
    reactionHtml = `Spot on! That's unmistakably a <strong>${digit}</strong>`;
  } else if (confidence >= 75) {
    toneClass = "tone-mid";
    reactionHtml = `Looks like a <strong>${digit}</strong> to me!`;
  }

  heroOrb.classList.add(toneClass);
  reactionBadge.className = `reaction-badge ${toneClass}`;
  reactionBadge.innerHTML = reactionHtml;
  confidencePill.textContent = `${confidence.toFixed(2)}% confidence`;

  // Update 28x28 mini-lens snapshot
  snapshotImg.src = b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;
  snapshotImg.classList.remove("hidden");
  snapshotPlaceholder.classList.add("hidden");

  // Update 0-9 spotlight strip
  spotlightTiles.forEach(({ tile, pctEl, barEl }, idx) => {
    const pct = Math.max(0, Math.min(100, (probabilities[idx] || 0) * 100));
    tile.classList.toggle("is-winner", idx === digit);
    pctEl.textContent = `${pct.toFixed(1)}%`;
    barEl.style.width = `${pct.toFixed(2)}%`;
  });

  if (confidence >= 90) {
    launchConfettiBurst();
  }
}

function resizeConfettiCanvas() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
}

function launchConfettiBurst() {
  resizeConfettiCanvas();
  const rect = heroOrb.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;
  const colors = ["#34d399", "#38bdf8", "#fde68a", "#f472b6", "#ffffff"];

  for (let i = 0; i < 65; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.5 + Math.random() * 6.5;
    confettiParticles.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.2,
      size: 4 + Math.random() * 5,
      color: colors[i % colors.length],
      alpha: 1,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
    });
  }

  if (!confettiFrameId) {
    confettiFrameId = requestAnimationFrame(stepConfetti);
  }
}

function stepConfetti() {
  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  confettiParticles = confettiParticles.filter((p) => p.alpha > 0.02);
  for (const p of confettiParticles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.18;
    p.vx *= 0.99;
    p.rotation += p.vr;
    p.alpha -= 0.016;

    confettiCtx.save();
    confettiCtx.globalAlpha = Math.max(0, p.alpha);
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate(p.rotation);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    confettiCtx.restore();
  }

  if (confettiParticles.length > 0) {
    confettiFrameId = requestAnimationFrame(stepConfetti);
  } else {
    confettiFrameId = null;
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
}

async function handlePredict() {
  if (isPredicting) return;
  hideFeedback();
  isPredicting = true;
  predictBtn.disabled = true;
  const labelEl = predictBtn.querySelector(".btn-label");
  labelEl.textContent = "Reading...";

  try {
    const blob = await exportBlackboardPngBlob();
    const formData = new FormData();
    formData.append("file", blob, "digit.png");

    const response = await fetch("/predict", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json();
    if (!response.ok) {
      showFeedback(payload.detail || "Something went wrong while reading the board.");
      return;
    }

    renderPrediction(payload);
  } catch (err) {
    showFeedback("Could not reach the prediction server. Make sure uvicorn is running.");
  } finally {
    isPredicting = false;
    predictBtn.disabled = false;
    labelEl.textContent = "Predict";
  }
}

chalkSizeInput.addEventListener("input", updateChalkPreview);
clearBtn.addEventListener("click", clearBoard);
predictBtn.addEventListener("click", handlePredict);

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    handlePredict();
  }
});

window.addEventListener("resize", resizeConfettiCanvas);

updateChalkPreview();
resetStage();
resizeConfettiCanvas();
