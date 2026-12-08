const root = document.documentElement;
const themeToggle = document.getElementById("themeToggle");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

const statusText = document.getElementById("statusText");
const frontInput = document.getElementById("frontInput");
const profileInput = document.getElementById("profileInput");
const frontBox = document.getElementById("frontBox");
const profileBox = document.getElementById("profileBox");
const frontFileText = document.getElementById("frontFileText");
const profileFileText = document.getElementById("profileFileText");

const analyzeBtn = document.getElementById("analyzeBtn");
const webcamBtn = document.getElementById("webcamBtn");
const captureBtn = document.getElementById("captureBtn");
const resetBtn = document.getElementById("resetBtn");
const copySummaryBtn = document.getElementById("copySummaryBtn");
const viewPills = document.getElementById("viewPills");
const guidesToggle = document.getElementById("guidesToggle");
const jawlineToggle = document.getElementById("jawlineToggle");
const meshToggle = document.getElementById("meshToggle");

const viewCanvas = document.getElementById("viewCanvas");
const ctx = viewCanvas ? viewCanvas.getContext("2d") : null;
const camVideo = document.getElementById("camVideo");
const emptyState = document.getElementById("emptyState");

const scoreValue = document.getElementById("scoreValue");
const tierBadge = document.getElementById("tierBadge");
const poseBadge = document.getElementById("poseBadge");
const viewModeLabel = document.getElementById("viewModeLabel");
const ratiosList = document.getElementById("ratiosList");
const scansList = document.getElementById("scansList");
const clearScansBtn = document.getElementById("clearScansBtn");
const tierEls = document.querySelectorAll(".tier");
const pinLine = document.getElementById("pinLine");
const pinDot = document.getElementById("pinDot");

const SCANS_KEY = "psl_lab_scans_v7";
const THEME_KEY = "psl_lab_theme_v7";

let imageLandmarker = null;
let videoLandmarker = null;

let frontImage = null;
let profileImage = null;
let frontPoints = null;
let profilePoints = null;
let currentView = "front";
let lastSummaryText = "";

let mediaStream = null;
let streaming = false;
let lastFrameTime = -1;
let livePoints = null;

// Theme switcher (Dark / Bright)
function applyTheme(mode) {
  const next = mode === "light" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (_) {}

  if (themeIcon && themeLabel) {
    themeIcon.textContent = next === "dark" ? "☀️" : "🌙";
    themeLabel.textContent = next === "dark" ? "Bright Mode" : "Dark Mode";
  }
  renderViewport();
}

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const cur = root.getAttribute("data-theme") || "dark";
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}

let savedMode = "dark";
try {
  const raw = localStorage.getItem(THEME_KEY);
  if (raw === "light" || raw === "dark") savedMode = raw;
} catch (_) {}
applyTheme(savedMode);

// Bell curve centered near 4.0 on a 0-8 scale
function buildCurve() {
  const line = document.getElementById("curveLine");
  const area = document.getElementById("curveArea");
  if (!line || !area) return;

  const mean = 4.0;
  const sd = 1.25;
  const baseY = 80;
  const height = 64;

  let linePath = "";
  let areaPath = `M 14 ${baseY} `;

  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const xVal = t * 8.0;
    const px = 14 + t * (360 - 28);
    const z = (xVal - mean) / sd;
    const py = baseY - Math.exp(-0.5 * z * z) * height;

    linePath += i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
    areaPath += `L ${px.toFixed(1)} ${py.toFixed(1)} `;
  }

  areaPath += `L ${360 - 14} ${baseY} Z`;
  line.setAttribute("d", linePath);
  area.setAttribute("d", areaPath);
}

function setCurvePin(score) {
  if (!pinLine || !pinDot) return;
  const s = Math.max(0, Math.min(8, score));
  const t = s / 8;
  const px = 14 + t * (360 - 28);
  const z = (s - 4.0) / 1.25;
  const py = 80 - Math.exp(-0.5 * z * z) * 64;

  pinLine.setAttribute("x1", px.toFixed(1));
  pinLine.setAttribute("x2", px.toFixed(1));
  pinLine.setAttribute("opacity", "1");

  pinDot.setAttribute("cx", px.toFixed(1));
  pinDot.setAttribute("cy", py.toFixed(1));
  pinDot.setAttribute("opacity", "1");
}

function hideCurvePin() {
  if (pinLine) pinLine.setAttribute("opacity", "0");
  if (pinDot) pinDot.setAttribute("opacity", "0");
}

// Canvas drawing
function drawScene(source, w, h, lm) {
  if (!ctx || !viewCanvas) return;
  ctx.clearRect(0, 0, viewCanvas.width, viewCanvas.height);
  if (!source || !w || !h) return;

  const scale = Math.min(viewCanvas.width / w, viewCanvas.height / h);
  const dw = w * scale;
  const dh = h * scale;
  const ox = (viewCanvas.width - dw) / 2;
  const oy = (viewCanvas.height - dh) / 2;

  ctx.drawImage(source, ox, oy, dw, dh);
  if (!lm) return;

  const pt = (idx) => ({ x: ox + lm[idx].x * dw, y: oy + lm[idx].y * dh });

  if (meshToggle && meshToggle.checked) {
    ctx.fillStyle = "rgba(34, 211, 238, 0.65)";
    for (let i = 0; i < lm.length; i += 2) {
      const p = pt(i);
      ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    }
  }

  if (guidesToggle && guidesToggle.checked) {
    const top = pt(10);
    const brow = pt(9);
    const nose = pt(2);
    const chin = pt(152);
    const lCheek = pt(234);
    const rCheek = pt(454);
    const lEye = pt(33);
    const rEye = pt(263);

    ctx.save();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#4ade80";
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - 10);
    ctx.lineTo(chin.x, chin.y + 10);
    ctx.stroke();

    ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
    ctx.setLineDash([5, 4]);
    [top, brow, nose, chin].forEach((p) => {
      ctx.beginPath();
      ctx.moveTo(lCheek.x - 10, p.y);
      ctx.lineTo(rCheek.x + 10, p.y);
      ctx.stroke();
    });

    ctx.setLineDash([]);
    ctx.strokeStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(lEye.x, lEye.y);
    ctx.lineTo(rEye.x, rEye.y);
    ctx.stroke();

    ctx.restore();
  }

  if (jawlineToggle && jawlineToggle.checked) {
    const jawIndices = [
      234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152,
      377, 400, 378, 379, 365, 397, 288, 361, 323, 454
    ];

    ctx.save();
    ctx.strokeStyle = "#e879f9";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    jawIndices.forEach((idx, i) => {
      const p = pt(idx);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

function renderViewport() {
  if (!viewCanvas || !ctx) return;

  if (streaming && camVideo) {
    if (emptyState) emptyState.classList.add("hidden");
    drawScene(camVideo, camVideo.videoWidth, camVideo.videoHeight, livePoints);
    return;
  }

  const img = currentView === "profile" && profileImage ? profileImage : frontImage;
  const lm = currentView === "profile" && profilePoints ? profilePoints : frontPoints;

  if (!img) {
    if (emptyState) emptyState.classList.remove("hidden");
    ctx.clearRect(0, 0, viewCanvas.width, viewCanvas.height);
    return;
  }

  if (emptyState) emptyState.classList.add("hidden");
  drawScene(img, img.naturalWidth, img.naturalHeight, lm);
}

function syncPills() {
  if (!viewPills) return;
  viewPills.querySelectorAll(".pill").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === currentView);
  });
}

function syncResetButton() {
  if (!resetBtn) return;
  resetBtn.disabled = !frontImage && !profileImage && !frontPoints && !profilePoints && !streaming;
}

// File upload & drag-and-drop
function applyImageFile(file, textEl, boxEl, isProfile) {
  if (!file) return;
  if (!file.type || !file.type.startsWith("image/")) {
    if (statusText) statusText.textContent = "Please choose a valid image file.";
    return;
  }

  if (textEl) textEl.textContent = file.name;
  if (boxEl) boxEl.classList.add("ready");

  const objUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    if (isProfile) {
      profileImage = img;
      profilePoints = null;
      const profPill = viewPills && viewPills.querySelector('[data-view="profile"]');
      if (profPill) profPill.disabled = false;
    } else {
      frontImage = img;
      frontPoints = null;
      currentView = "front";
      syncPills();
      if (imageLandmarker && analyzeBtn) analyzeBtn.disabled = false;
    }
    syncResetButton();
    renderViewport();
  };
  img.src = objUrl;
}

function wireDropZone(boxEl, inputEl, textEl, isProfile) {
  if (inputEl) {
    inputEl.addEventListener("change", () => {
      const file = inputEl.files && inputEl.files[0];
      applyImageFile(file, textEl, boxEl, isProfile);
    });
  }

  if (!boxEl) return;

  ["dragenter", "dragover"].forEach((evtName) => {
    boxEl.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      boxEl.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((evtName) => {
    boxEl.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      boxEl.classList.remove("drag-over");
    });
  });

  boxEl.addEventListener("drop", (e) => {
    const dt = e.dataTransfer;
    const file = dt && dt.files && dt.files[0];
    if (!file) return;
    if (inputEl && typeof DataTransfer !== "undefined") {
      try {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        inputEl.files = transfer.files;
      } catch (_) {}
    }
    applyImageFile(file, textEl, boxEl, isProfile);
  });
}

wireDropZone(frontBox, frontInput, frontFileText, false);
wireDropZone(profileBox, profileInput, profileFileText, true);

// Geometry & lenient 0-8 PSL estimate
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function gauss(val, ideal, tol) {
  const d = (val - ideal) / tol;
  return Math.max(0, Math.min(100, Math.exp(-0.5 * d * d) * 100));
}

function angleDeg(a, b, c) {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

function calcPsl(frontLm, profLm = null) {
  if (!Array.isArray(frontLm) || frontLm.length < 455) {
    return {
      psl: 4.3,
      items: [],
      hasProfile: Boolean(profLm),
      poseWarning: "Incomplete landmark set"
    };
  }

  const hairlineTop = frontLm[10];
  const glabella = frontLm[9];
  const subnasale = frontLm[2];
  const upperLip = frontLm[13];
  const lowerLip = frontLm[14];
  const menton = frontLm[152];

  const lCheek = frontLm[234];
  const rCheek = frontLm[454];
  const lJaw = frontLm[172];
  const rJaw = frontLm[397];

  const lEyeOut = frontLm[33];
  const lEyeIn = frontLm[133];
  const lUpperLid = frontLm[159];
  const lLowerLid = frontLm[145];
  const lBrowMid = frontLm[105];

  const rEyeIn = frontLm[362];
  const rEyeOut = frontLm[263];
  const rUpperLid = frontLm[386];
  const rLowerLid = frontLm[374];
  const rBrowMid = frontLm[334];

  const noseTip = frontLm[1];
  const nLeft = frontLm[129];
  const nRight = frontLm[358];
  const mLeft = frontLm[61];
  const mRight = frontLm[291];

  const eyeSpanX = rEyeOut.x - lEyeOut.x;
  const eyeSpanY = rEyeOut.y - lEyeOut.y;
  const roll = Math.atan2(eyeSpanY, Math.abs(eyeSpanX) < 1e-4 ? 1e-4 : eyeSpanX);
  const cosR = Math.cos(-roll);
  const sinR = Math.sin(-roll);

  const rot = (pt) => ({
    x: pt.x * cosR - pt.y * sinR,
    y: pt.x * sinR + pt.y * cosR
  });

  const rTop = rot(hairlineTop);
  const rGla = rot(glabella);
  const rSub = rot(subnasale);
  const rULip = rot(upperLip);
  const rLLip = rot(lowerLip);
  const rMen = rot(menton);

  const rLCh = rot(lCheek);
  const rRCh = rot(rCheek);
  const rLJw = rot(lJaw);
  const rRJw = rot(rJaw);

  const rLEOut = rot(lEyeOut);
  const rLEIn = rot(lEyeIn);
  const rREIn = rot(rEyeIn);
  const rREOut = rot(rEyeOut);

  const bizy = Math.max(0.01, dist(lCheek, rCheek));
  const midX = (rGla.x + rSub.x + rMen.x) / 3;

  const noseOffset = Math.abs(noseTip.x - (lCheek.x + rCheek.x) * 0.5);
  const yawProxy = Math.min(1, noseOffset / Math.max(0.01, bizy * 0.5));
  const rollDeg = Math.abs((roll * 180) / Math.PI);
  const poseWarning =
    rollDeg > 11 || yawProxy > 0.3
      ? `Pose skew (roll ${rollDeg.toFixed(0)}°, turn ${Math.round(yawProxy * 100)}%)`
      : null;

  // Gentler penalty for head roll or turn
  const poseFactor = Math.max(
    0.92,
    1 - Math.max(0, rollDeg - 10) * 0.003 - Math.max(0, yawProxy - 0.25) * 0.09
  );

  // 1. Facial Proportions & Harmony (wider tolerances)
  const upperH = Math.max(0.01, Math.abs(rGla.y - rTop.y));
  const midH = Math.max(0.01, Math.abs(rSub.y - rGla.y));
  const lowerH = Math.max(0.01, Math.abs(rMen.y - rSub.y));
  const thirdAvg = (upperH + midH + lowerH) / 3;
  const thirdsBalance =
    1 -
    (Math.abs(upperH - thirdAvg) + Math.abs(midH - thirdAvg) + Math.abs(lowerH - thirdAvg)) /
      Math.max(0.03, thirdAvg * 3);
  const thirdsScore = gauss(Math.max(0.5, Math.min(1, thirdsBalance)), 0.91, 0.13);

  const avgEyeW = Math.max(0.005, (dist(lEyeOut, lEyeIn) + dist(rEyeIn, rEyeOut)) / 2);
  const fifthsRatio = bizy / avgEyeW;
  const fifthsScore = gauss(fifthsRatio, 5.0, 0.85);

  const upperLipH = Math.max(0.01, Math.abs(rULip.y - rGla.y));
  const fwhr = bizy / upperLipH;
  const fwhrScore = gauss(fwhr, 1.88, 0.38);

  const cheekDiff = Math.abs(Math.abs(rLCh.x - midX) - Math.abs(rRCh.x - midX));
  const jawDiff = Math.abs(Math.abs(rLJw.x - midX) - Math.abs(rRJw.x - midX));
  const eyeDiff = Math.abs(Math.abs(rLEOut.x - midX) - Math.abs(rREOut.x - midX));
  const asym = (cheekDiff + jawDiff + eyeDiff * 0.6) / bizy;
  const symPct = Math.max(76, Math.min(99.9, (1 - asym * 1.45) * 100));
  const symScore = gauss(symPct, 97.5, 6.5);

  const mouthW = Math.max(0.005, dist(mLeft, mRight));
  const noseW = Math.max(0.005, dist(nLeft, nRight));
  const phi1 = dist(glabella, menton) / Math.max(0.01, dist(subnasale, menton));
  const phi2 = mouthW / noseW;
  const phiScore = (gauss(phi1, 1.618, 0.34) + gauss(phi2, 1.618, 0.34)) / 2;

  // 2. Bone Structure & Regional Features
  const lDx = Math.max(0.005, Math.abs(rLEOut.x - rLEIn.x));
  const rDx = Math.max(0.005, Math.abs(rREOut.x - rREIn.x));
  const lTiltRaw = (Math.atan2(rLEIn.y - rLEOut.y, lDx) * 180) / Math.PI;
  const rTiltRaw = (Math.atan2(rREIn.y - rREOut.y, rDx) * 180) / Math.PI;
  const tilt = Math.max(-35, Math.min(35, (lTiltRaw + rTiltRaw) / 2));

  const eyeOpenRatio =
    ((dist(lUpperLid, lLowerLid) + dist(rUpperLid, rLowerLid)) / 2) / avgEyeW;
  const browEyeGap =
    ((dist(lBrowMid, lUpperLid) + dist(rBrowMid, rUpperLid)) / 2) / avgEyeW;
  const eyeAreaScore =
    gauss(tilt, 4.5, 7.5) * 0.5 +
    gauss(eyeOpenRatio, 0.34, 0.14) * 0.25 +
    gauss(browEyeGap, 0.38, 0.16) * 0.25;

  const jawSpan = dist(lJaw, rJaw);
  const jawCheek = jawSpan / bizy;
  const jawHeight = Math.max(0.01, Math.abs(rMen.y - (rLJw.y + rRJw.y) / 2));
  const jawTaper = jawSpan / jawHeight;
  const lowerThirdScore =
    gauss(jawCheek, 0.78, 0.16) * 0.55 + gauss(jawTaper, 1.85, 0.52) * 0.45;

  const midCompactness = bizy / midH;
  const midfaceScore = gauss(midCompactness, 1.88, 0.38);

  const lipH = Math.max(0.002, Math.abs(rLLip.y - rULip.y));
  const lipRatio = mouthW / lipH;
  const noseMouthScore =
    gauss(mouthW / noseW, 1.56, 0.34) * 0.65 + gauss(lipRatio, 4.2, 2.0) * 0.35;

  // 3. Dimorphism & Harmony Synthesis
  const dimorphismIndex =
    gauss(jawCheek, 0.79, 0.16) * 0.5 + gauss(fwhr, 1.88, 0.38) * 0.5;

  const coreScores = [
    thirdsScore,
    fifthsScore,
    fwhrScore,
    symScore,
    phiScore,
    eyeAreaScore,
    lowerThirdScore,
    midfaceScore,
    noseMouthScore
  ];
  const harmonyScore = coreScores.reduce((sum, s) => sum + s, 0) / coreScores.length;

  const sortedScores = [...coreScores].sort((a, b) => b - a);
  const topAvg = (sortedScores[0] + sortedScores[1]) / 2;
  const lowAvg = (sortedScores[sortedScores.length - 1] + sortedScores[sortedScores.length - 2]) / 2;
  const haloBoost = Math.max(0, (topAvg - 72) * 0.18);
  const failoDrag = Math.max(0, (42 - lowAvg) * 0.1);

  const items = [
    {
      name: "Facial Harmony",
      val: `${Math.round(harmonyScore)}%`,
      ideal: "Cohesive balance",
      score: harmonyScore,
      weight: 1.55
    },
    {
      name: "Symmetry",
      val: `${symPct.toFixed(1)}%`,
      ideal: "Ideal ~97–99%",
      score: symScore,
      weight: 1.2
    },
    {
      name: "Facial Thirds",
      val: `${(upperH / thirdAvg).toFixed(2)} : ${(midH / thirdAvg).toFixed(2)} : ${(lowerH / thirdAvg).toFixed(2)}`,
      ideal: "Ideal ~1.00 : 1.00 : 1.00",
      score: thirdsScore,
      weight: 1.15
    },
    {
      name: "Facial Fifths",
      val: `${fifthsRatio.toFixed(2)} eyes`,
      ideal: "Ideal ~5.00 eyes",
      score: fifthsScore,
      weight: 0.95
    },
    {
      name: "fWHR",
      val: fwhr.toFixed(2),
      ideal: "Ideal ~1.75–2.00",
      score: fwhrScore,
      weight: 1.15
    },
    {
      name: "Golden Ratio (Phi)",
      val: phi1.toFixed(2),
      ideal: "Ideal ~1.62",
      score: phiScore,
      weight: 0.95
    },
    {
      name: "Eye / Orbital Area",
      val: `${tilt >= 0 ? "+" : ""}${tilt.toFixed(1)}°`,
      ideal: "Flexible tilt & lid balance",
      score: eyeAreaScore,
      weight: 1.3
    },
    {
      name: "Lower Third (Jaw)",
      val: `${jawCheek.toFixed(2)} / ${jawTaper.toFixed(2)}t`,
      ideal: "Jaw/Cheek ~0.78, Taper ~1.85",
      score: lowerThirdScore,
      weight: 1.2
    },
    {
      name: "Midface & Cheekbones",
      val: midCompactness.toFixed(2),
      ideal: "Midface width ~1.88",
      score: midfaceScore,
      weight: 1.05
    },
    {
      name: "Nose & Lips",
      val: `${(mouthW / noseW).toFixed(2)} / ${lipRatio.toFixed(1)}`,
      ideal: "Mouth/Nose ~1.56",
      score: noseMouthScore,
      weight: 0.95
    },
    {
      name: "Dimorphism Balance",
      val: `${Math.round(dimorphismIndex)}%`,
      ideal: "Structural clarity",
      score: dimorphismIndex,
      weight: 1.0
    }
  ];

  if (Array.isArray(profLm) && profLm.length >= 455) {
    const useLeft = profLm[234].x < profLm[454].x;
    const tragus = useLeft ? profLm[234] : profLm[454];
    const gonion = useLeft ? profLm[172] : profLm[397];
    const pogonion = profLm[152];
    const gonial = angleDeg(tragus, gonion, pogonion);
    items.push({
      name: "Profile Gonial Angle",
      val: `${gonial.toFixed(1)}°`,
      ideal: "Ideal ~116°–128°",
      score: gauss(gonial, 122, 14),
      weight: 1.25
    });
  }

  const totalWeight = items.reduce((sum, m) => sum + m.weight, 0);
  const weightedAvg = items.reduce((sum, m) => sum + m.score * m.weight, 0) / totalWeight;
  const netPct = Math.max(0, Math.min(100, (weightedAvg + haloBoost - failoDrag) * poseFactor));

  // Higher floor (2.0) and wider upper range (up to 7.6) on the 0-8 scale
  const psl = Math.max(1.0, Math.min(8.0, 2.0 + (netPct / 100) * 5.6));

  return {
    psl: Number(psl.toFixed(2)),
    items,
    hasProfile: Boolean(profLm),
    poseWarning
  };
}

function getTier(score) {
  if (score >= 6.8) return { label: "Chad (~7.0+)", key: "chad" };
  if (score >= 5.2) return { label: "High Tier (~5.8)", key: "high" };
  if (score >= 3.2) return { label: "Midpoint (~4.2)", key: "mid" };
  return { label: "Lower Tier (<3.2)", key: "sub" };
}

function formatSummary(score, tierLabel, modeLabel, poseNote, items) {
  const lines = [
    `PSL Estimate: ${score.toFixed(2)} / 8 (${tierLabel})`,
    `Mode: ${modeLabel}`,
    `Pose: ${poseNote || "Neutral pose"}`
  ];
  if (items && items.length) {
    lines.push("Metrics:");
    items.forEach((m) => {
      lines.push(`- ${m.name}: ${m.val} (${Math.round(m.score)}%, ${m.ideal})`);
    });
  }
  return lines.join("\n");
}

function renderResults(res) {
  if (scoreValue) scoreValue.textContent = `${res.psl.toFixed(2)} / 8`;
  const t = getTier(res.psl);
  const modeLabel = res.hasProfile ? "Front + Profile" : "Front View";
  if (tierBadge) tierBadge.textContent = t.label;
  if (viewModeLabel) viewModeLabel.textContent = modeLabel;

  if (poseBadge) {
    if (res.poseWarning) {
      poseBadge.textContent = res.poseWarning;
      poseBadge.classList.remove("hidden");
    } else {
      poseBadge.classList.add("hidden");
    }
  }

  tierEls.forEach((el) => {
    el.classList.toggle("active", el.dataset.tier === t.key);
  });
  setCurvePin(res.psl);

  if (ratiosList && res.items && res.items.length) {
    ratiosList.innerHTML = res.items
      .map(
        (m) => `
        <div class="ratio-item">
          <div class="ratio-top">
            <strong>${m.name}</strong>
            <span>${m.val}</span>
          </div>
          <div class="ratio-track">
            <div class="ratio-fill" style="width:${Math.round(m.score)}%"></div>
          </div>
          <div class="ratio-meta">
            <span>${m.ideal}</span>
            <span>${Math.round(m.score)}%</span>
          </div>
        </div>
      `
      )
      .join("");
  }

  lastSummaryText = formatSummary(res.psl, t.label, modeLabel, res.poseWarning, res.items);
  if (copySummaryBtn) {
    copySummaryBtn.disabled = false;
    copySummaryBtn.textContent = "Copy Summary";
  }
}

function loadSavedSnapshot(item) {
  const num = parseFloat(item.score) || 4.0;
  if (scoreValue) scoreValue.textContent = `${num.toFixed(2)} / 8`;
  const t = getTier(num);
  if (tierBadge) tierBadge.textContent = t.label;
  if (viewModeLabel) viewModeLabel.textContent = item.label;
  if (poseBadge) {
    if (item.poseNote) {
      poseBadge.textContent = item.poseNote;
      poseBadge.classList.remove("hidden");
    } else {
      poseBadge.classList.add("hidden");
    }
  }
  tierEls.forEach((el) => {
    el.classList.toggle("active", el.dataset.tier === t.key);
  });
  setCurvePin(num);
  if (ratiosList) {
    ratiosList.innerHTML = `<p class="dim-text">Loaded saved ${item.label} scan from ${item.time}. Run a live or photo scan to recalculate individual metrics.</p>`;
  }

  lastSummaryText = formatSummary(num, t.label, item.label, item.poseNote, null);
  if (copySummaryBtn) {
    copySummaryBtn.disabled = false;
    copySummaryBtn.textContent = "Copy Summary";
  }
}

// Scan history
function recordScan(res, label) {
  try {
    const list = JSON.parse(localStorage.getItem(SCANS_KEY) || "[]");
    list.unshift({
      score: res.psl.toFixed(2),
      label,
      poseNote: res.poseWarning || "Neutral pose",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    localStorage.setItem(SCANS_KEY, JSON.stringify(list.slice(0, 10)));
    renderScans();
  } catch (_) {}
}

function renderScans() {
  if (!scansList) return;
  try {
    const list = JSON.parse(localStorage.getItem(SCANS_KEY) || "[]");
    if (!list.length) {
      scansList.innerHTML = `<p class="dim-text">No saved scans yet.</p>`;
      return;
    }
    scansList.innerHTML = list
      .map(
        (item, idx) => `
        <button type="button" class="scan-row" data-idx="${idx}">
          <div>
            <span>${item.label}</span>
            <small>${item.time} · ${item.poseNote || "Neutral pose"}</small>
          </div>
          <strong>${item.score} / 8</strong>
        </button>
      `
      )
      .join("");

    scansList.querySelectorAll(".scan-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = list[Number(btn.dataset.idx)];
        if (chosen) loadSavedSnapshot(chosen);
      });
    });
  } catch (_) {}
}

// Reset current scan without clearing saved scans
function resetCurrentScan() {
  if (streaming && mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
  }
  streaming = false;
  mediaStream = null;
  livePoints = null;
  lastFrameTime = -1;
  lastSummaryText = "";

  frontImage = null;
  profileImage = null;
  frontPoints = null;
  profilePoints = null;
  currentView = "front";

  if (frontInput) frontInput.value = "";
  if (profileInput) profileInput.value = "";
  if (frontFileText) frontFileText.textContent = "Choose a front photo";
  if (profileFileText) profileFileText.textContent = "Choose a profile photo";
  if (frontBox) frontBox.classList.remove("ready", "drag-over");
  if (profileBox) profileBox.classList.remove("ready", "drag-over");

  if (analyzeBtn) analyzeBtn.disabled = true;
  if (webcamBtn) webcamBtn.textContent = "Start Webcam";
  if (captureBtn) captureBtn.disabled = true;
  if (copySummaryBtn) {
    copySummaryBtn.disabled = true;
    copySummaryBtn.textContent = "Copy Summary";
  }

  const profPill = viewPills && viewPills.querySelector('[data-view="profile"]');
  if (profPill) profPill.disabled = true;
  syncPills();

  if (scoreValue) scoreValue.textContent = "-- / 8";
  if (tierBadge) tierBadge.textContent = "No Scan Yet";
  if (poseBadge) poseBadge.classList.add("hidden");
  if (viewModeLabel) viewModeLabel.textContent = "Front View";
  if (ratiosList) ratiosList.innerHTML = `<p class="dim-text">No scan results yet.</p>`;
  tierEls.forEach((el) => el.classList.remove("active"));
  hideCurvePin();

  if (statusText) {
    statusText.textContent =
      imageLandmarker || videoLandmarker
        ? "Pick a front photo or start the webcam"
        : "Loading face landmarker...";
  }

  syncResetButton();
  renderViewport();
}

// Copy summary
if (copySummaryBtn) {
  copySummaryBtn.addEventListener("click", async () => {
    if (!lastSummaryText) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(lastSummaryText);
      } else {
        const ta = document.createElement("textarea");
        ta.value = lastSummaryText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      copySummaryBtn.textContent = "Copied!";
      setTimeout(() => {
        if (copySummaryBtn && lastSummaryText) copySummaryBtn.textContent = "Copy Summary";
      }, 1500);
    } catch (_) {
      copySummaryBtn.textContent = "Copy Failed";
    }
  });
}

// Actions & webcam
if (analyzeBtn) {
  analyzeBtn.addEventListener("click", () => {
    if (!imageLandmarker || !frontImage) return;
    const fRes = imageLandmarker.detect(frontImage);
    const fLm = fRes.faceLandmarks && fRes.faceLandmarks[0];
    if (!fLm) {
      frontPoints = null;
      if (statusText) {
        statusText.textContent =
          "No face detected in front photo — check lighting, face angle, and visibility.";
      }
      renderViewport();
      return;
    }
    frontPoints = fLm;

    if (profileImage) {
      const pRes = imageLandmarker.detect(profileImage);
      profilePoints = (pRes.faceLandmarks && pRes.faceLandmarks[0]) || null;
      if (!profilePoints && statusText) {
        statusText.textContent =
          "Front analyzed; no face detected in profile photo — using front view.";
      }
    }

    const out = calcPsl(frontPoints, profilePoints);
    renderResults(out);
    recordScan(out, profilePoints ? "Front + Profile" : "Front Photo");
    if (statusText && (!profileImage || profilePoints)) {
      statusText.textContent = "Photo analyzed.";
    }
    syncResetButton();
    renderViewport();
  });
}

if (resetBtn) {
  resetBtn.addEventListener("click", resetCurrentScan);
}

if (viewPills) {
  viewPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn || btn.disabled) return;
    currentView = btn.dataset.view;
    syncPills();
    renderViewport();
  });
}

if (guidesToggle) guidesToggle.addEventListener("change", renderViewport);
if (jawlineToggle) jawlineToggle.addEventListener("change", renderViewport);
if (meshToggle) meshToggle.addEventListener("change", renderViewport);

if (webcamBtn) {
  webcamBtn.addEventListener("click", async () => {
    if (streaming) {
      streaming = false;
      if (mediaStream) mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
      livePoints = null;
      webcamBtn.textContent = "Start Webcam";
      if (captureBtn) captureBtn.disabled = true;
      syncResetButton();
      renderViewport();
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      streaming = true;
      webcamBtn.textContent = "Stop Webcam";
      if (captureBtn) captureBtn.disabled = false;
      if (statusText) statusText.textContent = "Align face with camera for live landmarks.";
      syncResetButton();
      requestAnimationFrame(streamLoop);
    } catch (err) {
      if (statusText) statusText.textContent = "Webcam error: " + err.message;
    }
  });
}

function streamLoop() {
  if (!streaming || !camVideo) return;
  if (videoLandmarker && camVideo.currentTime !== lastFrameTime) {
    lastFrameTime = camVideo.currentTime;
    const out = videoLandmarker.detectForVideo(camVideo, performance.now());
    livePoints = (out.faceLandmarks && out.faceLandmarks[0]) || null;
    if (livePoints) {
      renderResults(calcPsl(livePoints));
      if (statusText) statusText.textContent = "Live face tracking active.";
    } else if (statusText) {
      statusText.textContent = "No face in frame — move closer or improve lighting.";
    }
  }
  renderViewport();
  requestAnimationFrame(streamLoop);
}

if (captureBtn) {
  captureBtn.addEventListener("click", () => {
    if (!livePoints) {
      if (statusText) statusText.textContent = "No face detected — cannot save scan.";
      return;
    }
    const out = calcPsl(livePoints);
    renderResults(out);
    recordScan(out, "Webcam Scan");
    if (statusText) statusText.textContent = "Webcam scan saved.";
  });
}

if (clearScansBtn) {
  clearScansBtn.addEventListener("click", () => {
    try {
      localStorage.removeItem(SCANS_KEY);
    } catch (_) {}
    renderScans();
  });
}

async function setupVision() {
  try {
    const visionMod = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
    const fileset = await visionMod.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    const modelAssetPath =
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

    imageLandmarker = await visionMod.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath },
      runningMode: "IMAGE",
      numFaces: 1
    });
    videoLandmarker = await visionMod.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath },
      runningMode: "VIDEO",
      numFaces: 1
    });

    if (statusText) statusText.textContent = "Pick a front photo or start the webcam";
    if (frontImage && analyzeBtn) analyzeBtn.disabled = false;
  } catch (err) {
    console.error(err);
    if (statusText) statusText.textContent = "Vision load error: " + err.message;
  }
}

buildCurve();
renderScans();
syncResetButton();
setupVision();
