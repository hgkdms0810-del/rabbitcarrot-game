const DIFFICULTIES = {
  rookie: { label: "작은 밭", rows: 6, cols: 6, mines: 5, golden: 2 },
  hacker: { label: "보통 밭", rows: 8, cols: 8, mines: 8, golden: 4 },
  elite: { label: "큰 밭", rows: 10, cols: 10, mines: 12, golden: 6 }
};

const STORAGE_KEY = "carrotPullingRankings";
const comboLevels = [
  { streak: 45, value: 10 },
  { streak: 25, value: 5 },
  { streak: 12, value: 3 },
  { streak: 5, value: 2 },
  { streak: 0, value: 1 }
];

const els = {
  board: document.querySelector("#board"),
  particles: document.querySelector("#particles"),
  menu: document.querySelector("#menuScreen"),
  info: document.querySelector("#infoScreen"),
  result: document.querySelector("#resultScreen"),
  difficulty: document.querySelector("#difficultySelect"),
  start: document.querySelector("#startBtn"),
  how: document.querySelector("#howBtn"),
  ranking: document.querySelector("#rankingBtn"),
  settings: document.querySelector("#settingsBtn"),
  closeInfo: document.querySelector("#closeInfoBtn"),
  infoTitle: document.querySelector("#infoTitle"),
  infoBody: document.querySelector("#infoBody"),
  resultTitle: document.querySelector("#resultTitle"),
  resultText: document.querySelector("#resultText"),
  resultKicker: document.querySelector("#resultKicker"),
  resultRestart: document.querySelector("#resultRestartBtn"),
  resultMenu: document.querySelector("#resultMenuBtn"),
  pause: document.querySelector("#pauseBtn"),
  virus: document.querySelector("#virusCount"),
  time: document.querySelector("#timeCount"),
  score: document.querySelector("#scoreCount"),
  combo: document.querySelector("#comboCount"),
  difficultyLabel: document.querySelector("#difficultyLabel"),
  console: document.querySelector("#consoleText"),
  scan: document.querySelector("#scanBtn"),
  shield: document.querySelector("#shieldBtn"),
  emp: document.querySelector("#empBtn"),
  flash: document.querySelector("#flash")
};

const state = {
  status: "MENU",
  difficultyKey: "rookie",
  rows: 9,
  cols: 9,
  mines: 10,
  golden: 2,
  cells: [],
  firstClick: true,
  flags: 0,
  revealed: 0,
  score: 0,
  streak: 0,
  combo: 1,
  startTime: 0,
  elapsed: 0,
  timer: null,
  activeSkill: null,
  sound: true,
  skills: {
    scan: false,
    shield: false,
    emp: false
  },
  shieldArmed: false,
  particles: []
};

const audio = {
  context: null,
  play(type) {
    if (!state.sound) return;
    if (!this.context) {
      this.context = new (window.AudioContext || window.webkitAudioContext)();
    }
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const sounds = {
      click: [620, 0.06, "sine", 0.04],
      flag: [760, 0.08, "triangle", 0.05],
      explosion: [120, 0.28, "triangle", 0.08],
      win: [920, 0.28, "sine", 0.08],
      lose: [180, 0.34, "triangle", 0.08],
      skill: [840, 0.12, "sine", 0.06]
    };
    const [freq, duration, wave, volume] = sounds[type] || sounds.click;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.55), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
};

function setStatus(status) {
  state.status = status;
  els.pause.textContent = status === "PAUSE" ? "계속" : "멈춤";
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function writeConsole(message) {
  els.console.textContent = message;
}

function getRankings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveRanking(entry) {
  const rankings = getRankings();
  rankings.push(entry);
  rankings.sort((a, b) => (b.carrots || 0) - (a.carrots || 0) || b.score - a.score || a.time - b.time);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rankings.slice(0, 10)));
}

function updateHud() {
  els.virus.textContent = Math.max(0, state.mines - state.flags);
  els.time.textContent = formatTime(state.elapsed);
  els.score.textContent = state.score;
  els.combo.textContent = state.revealed;
  els.difficultyLabel.textContent = DIFFICULTIES[state.difficultyKey].label;
}

function setCombo() {
  state.combo = comboLevels.find((level) => state.streak >= level.streak).value;
}

function createCells() {
  state.cells = [];
  for (let row = 0; row < state.rows; row += 1) {
    for (let col = 0; col < state.cols; col += 1) {
      state.cells.push({
        row,
        col,
        mine: false,
        golden: false,
        adjacent: 0,
        revealed: false,
        flag: 0,
        scoredFlag: false,
        hint: false
      });
    }
  }
}

function indexOf(row, col) {
  if (row < 0 || col < 0 || row >= state.rows || col >= state.cols) return -1;
  return row * state.cols + col;
}

function neighbors(cell) {
  const list = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const idx = indexOf(cell.row + dr, cell.col + dc);
      if (idx >= 0) list.push(state.cells[idx]);
    }
  }
  return list;
}

function generateMines(safeCell) {
  const blocked = new Set([state.cells.indexOf(safeCell)]);
  for (const cell of neighbors(safeCell)) {
    blocked.add(state.cells.indexOf(cell));
  }

  const available = state.cells
    .map((cell, index) => ({ cell, index }))
    .filter((item) => !blocked.has(item.index));

  for (let i = available.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }

  for (const item of available.slice(0, state.mines)) {
    item.cell.mine = true;
  }

  const goldenPool = available.filter((item) => !item.cell.mine);
  for (let i = goldenPool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [goldenPool[i], goldenPool[j]] = [goldenPool[j], goldenPool[i]];
  }

  for (const item of goldenPool.slice(0, state.golden)) {
    item.cell.golden = true;
  }

  for (const cell of state.cells) {
    cell.adjacent = neighbors(cell).filter((near) => near.mine).length;
  }
}

function renderBoard() {
  els.board.innerHTML = "";
  els.board.style.setProperty("--cols", state.cols);
  els.board.style.setProperty("--board-ratio", state.cols / state.rows);

  for (const cell of state.cells) {
    const button = document.createElement("button");
    button.className = getCellClass(cell);
    button.type = "button";
    button.dataset.row = cell.row;
    button.dataset.col = cell.col;
    button.dataset.n = cell.adjacent;
    button.textContent = getCellText(cell);
    button.addEventListener("click", () => handleCellClick(cell));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      cycleFlag(cell);
    });
    els.board.appendChild(button);
  }
}

function getCellClass(cell) {
  const classes = ["cell"];
  if (cell.revealed) classes.push("scanned");
  else classes.push("closed");
  if (cell.flag === 1) classes.push("flagged");
  if (cell.flag === 2) classes.push("suspect");
  if (cell.mine && (state.status === "GAME_OVER" || cell.revealed)) classes.push("virus");
  if (cell.golden && cell.revealed) classes.push("golden");
  if (cell.hint) classes.push("hint");
  return classes.join(" ");
}

function getCellText(cell) {
  if (cell.revealed && cell.mine) return "🥀";
  if (cell.revealed && cell.golden) return "🥇";
  if (cell.revealed) return "🥕";
  if (cell.flag === 1) return "🚩";
  if (cell.flag === 2) return "?";
  if (cell.hint) return getHintText(cell.adjacent);
  return "";
}

function getHintText(adjacent) {
  if (adjacent === 0) return "🌿";
  if (adjacent <= 2) return "🐶";
  return "⚠";
}

function startTimer() {
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    if (state.status !== "PLAYING") return;
    state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
    updateHud();
  }, 250);
}

function resetGame() {
  const difficulty = DIFFICULTIES[state.difficultyKey];
  state.rows = difficulty.rows;
  state.cols = difficulty.cols;
  state.mines = difficulty.mines;
  state.golden = difficulty.golden;
  state.firstClick = true;
  state.flags = 0;
  state.revealed = 0;
  state.score = 0;
  state.streak = 0;
  state.combo = 1;
  state.elapsed = 0;
  state.activeSkill = null;
  state.skills = { scan: false, shield: false, emp: false };
  state.shieldArmed = false;
  state.particles = [];
  createCells();
  setStatus("READY");
  updateHud();
  updateSkillButtons();
  renderBoard();
  writeConsole("당근 잎만 보고 뽑아보세요. 황금 당근은 보너스, 썩은 당근은 무서운 토끼가 나와요!");
}

function beginPlayIfNeeded(cell) {
  if (state.status === "READY") {
    generateMines(cell);
    state.firstClick = false;
    state.startTime = Date.now();
    setStatus("PLAYING");
    startTimer();
  }
}

function handleCellClick(cell) {
  if (!["READY", "PLAYING"].includes(state.status)) return;
  if (state.activeSkill === "scan") {
    useScan(cell);
    return;
  }
  if (cell.flag === 1 || cell.revealed) return;

  beginPlayIfNeeded(cell);
  openCell(cell, true);
  renderBoard();
  checkWin();
}

function openCell(cell, isDirectClick) {
  if (cell.revealed || cell.flag === 1) return 0;

  if (cell.mine) {
    if (state.shieldArmed) {
      state.shieldArmed = false;
      cell.flag = 1;
      state.flags += 1;
      state.streak = 0;
      setCombo();
      audio.play("explosion");
      flash();
      writeConsole("울타리 방패가 무서운 토끼를 한 번 막았어요. 그 칸은 조심 표시했어요.");
      updateHud();
      updateSkillButtons();
      return 0;
    }
    cell.revealed = true;
    loseGame();
    return 0;
  }

  const queue = [cell];
  let opened = 0;
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.revealed || current.flag === 1 || current.mine) continue;
    current.revealed = true;
    current.hint = false;
    opened += 1;
    state.revealed += 1;
    state.streak += 1;
    setCombo();
    state.score += (current.golden ? 120 : 10) + 5 * state.combo;

  }

  if (opened > 0) {
    audio.play(isDirectClick ? "click" : "skill");
    const goldenOpened = opened === 1 && cell.golden;
    writeConsole(goldenOpened ? "황금 당근 발견! 보너스 점수를 얻었어요." : `당근 ${opened}개를 뽑았어요. 콤보 x${state.combo}`);
    updateHud();
  }
  return opened;
}

function cycleFlag(cell) {
  if (!["READY", "PLAYING"].includes(state.status)) return;
  if (cell.revealed) return;

  if (cell.flag === 0) {
    cell.flag = 1;
    state.flags += 1;
    if (cell.mine && !cell.scoredFlag && !state.firstClick) {
      cell.scoredFlag = true;
      state.score += 30;
    }
  } else if (cell.flag === 1) {
    cell.flag = 2;
    state.flags -= 1;
  } else {
    cell.flag = 0;
  }

  audio.play("flag");
  updateHud();
  renderBoard();
  checkWin();
}

function useScan(cell) {
  if (state.skills.scan || !["READY", "PLAYING"].includes(state.status)) return;
  if (state.status === "READY") beginPlayIfNeeded(cell);

  let count = 0;
  const area = [cell, ...neighbors(cell)];
  for (const target of area) {
    if (target.mine) count += 1;
    if (!target.revealed) target.hint = true;
  }

  state.skills.scan = true;
  state.activeSkill = null;
  audio.play("skill");
  updateSkillButtons();
  renderBoard();
  const mood = count === 0 ? "깨끗한 흙냄새가 나요" : count <= 2 ? "살짝 이상한 냄새가 나요" : "강아지가 크게 짖고 있어요";
  writeConsole(`강아지가 킁킁! ${mood}.`);

  window.setTimeout(() => {
    for (const target of area) target.hint = false;
    renderBoard();
  }, 2600);
}

function useShield() {
  if (state.skills.shield || !["READY", "PLAYING"].includes(state.status)) return;
  state.skills.shield = true;
  state.shieldArmed = true;
  state.activeSkill = null;
  audio.play("skill");
  updateSkillButtons();
  writeConsole("울타리 방패 준비 완료. 다음 무서운 토끼를 한 번 막아줘요.");
}

function useEmp() {
  if (state.skills.emp || !["READY", "PLAYING"].includes(state.status)) return;

  if (state.status === "READY") {
    const center = state.cells[Math.floor(state.cells.length / 2)];
    beginPlayIfNeeded(center);
  }

  const safe = state.cells.filter((cell) => !cell.mine && !cell.revealed && cell.flag !== 1);
  if (safe.length === 0) return;
  const pick = safe[Math.floor(Math.random() * safe.length)];
  state.skills.emp = true;
  state.activeSkill = null;
  audio.play("skill");
  openCell(pick, false);
  updateSkillButtons();
  renderBoard();
  writeConsole(`병아리가 콕 찍었어요. 좋은 당근 [${pick.row + 1}, ${pick.col + 1}]를 뽑았어요.`);
  checkWin();
}

function updateSkillButtons() {
  const skills = [
    ["scan", els.scan],
    ["shield", els.shield],
    ["emp", els.emp]
  ];

  for (const [name, button] of skills) {
    button.disabled = state.skills[name] || !["READY", "PLAYING"].includes(state.status);
    button.classList.toggle("is-used", state.skills[name]);
    button.classList.toggle("is-active", state.activeSkill === name || (name === "shield" && state.shieldArmed));
  }
}

function checkWin() {
  const safeCount = state.rows * state.cols - state.mines;
  if (state.revealed >= safeCount && state.status === "PLAYING") {
    winGame();
  }
}

function getRank() {
  const ratio = state.score / Math.max(1, state.elapsed + 1);
  if (ratio >= 70) return "S";
  if (ratio >= 45) return "A";
  if (ratio >= 25) return "B";
  return "C";
}

function winGame() {
  setStatus("WIN");
  clearInterval(state.timer);
  state.score += 1000;
  state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
  updateHud();
  audio.play("win");
  spawnWinParticles();

  const nickname = window.prompt("당근 뽑기 기록에 남길 이름을 입력하세요.", "꼬마농부") || "꼬마농부";
  saveRanking({
    nickname: nickname.slice(0, 16),
    score: state.score,
    carrots: state.revealed,
    time: state.elapsed,
    difficulty: DIFFICULTIES[state.difficultyKey].label,
    result: "수확 성공",
    date: new Date().toLocaleDateString("ko-KR")
  });

  showResult(
    "당근 수확 완료",
    `최종 점수 : ${state.score}<br>뽑은 당근 : ${state.revealed}개<br>걸린 시간 : ${formatTime(state.elapsed)}<br>수확 등급 : ${getRank()}`,
    "HAPPY HARVEST"
  );
}

function loseGame() {
  setStatus("GAME_OVER");
  clearInterval(state.timer);
  state.elapsed = state.startTime ? Math.floor((Date.now() - state.startTime) / 1000) : state.elapsed;
  state.streak = 0;
  setCombo();
  for (const cell of state.cells) {
    if (cell.mine || cell.golden) cell.revealed = true;
  }
  updateHud();
  renderBoard();
  audio.play("lose");
  flash();
  showResult(
    "무서운 토끼 등장",
    `<div class="scary-rabbit" aria-hidden="true"><div class="ear left"></div><div class="ear right"></div><div class="face"><div class="eye left"></div><div class="eye right"></div><div class="snout"></div><div class="mouth"><span></span><span></span><span></span><span></span></div></div><b>와앙!</b></div><strong>GAME OVER</strong><br>썩은 당근 냄새를 맡은 토끼가 튀어나와 꼬마 농부를 덥석 잡아먹었어요.<br>잡히기 전까지 뽑은 당근 : ${state.revealed}개`,
    "ROTTEN CARROT"
  );
  window.setTimeout(() => {
    const nickname = window.prompt("토끼에게 잡히기 전까지 뽑은 당근 수를 기록할 이름을 입력하세요.", "꼬마농부") || "꼬마농부";
    saveRanking({
      nickname: nickname.slice(0, 16),
      score: state.score,
      carrots: state.revealed,
      time: state.elapsed,
      difficulty: DIFFICULTIES[state.difficultyKey].label,
      result: "토끼 등장",
      date: new Date().toLocaleDateString("ko-KR")
    });
  }, 450);
}

function showResult(title, text, kicker) {
  els.resultKicker.textContent = kicker;
  els.resultTitle.textContent = title;
  els.resultText.innerHTML = text;
  els.result.classList.add("is-visible");
}

function flash() {
  els.flash.classList.remove("is-active");
  void els.flash.offsetWidth;
  els.flash.classList.add("is-active");
}

function pauseGame() {
  if (state.status === "MENU" || state.status === "WIN" || state.status === "GAME_OVER") return;
  if (state.status === "PAUSE") {
    state.startTime = Date.now() - state.elapsed * 1000;
    setStatus("PLAYING");
    writeConsole("농장 돌보기를 다시 시작했어요.");
  } else if (state.status === "PLAYING") {
    setStatus("PAUSE");
    writeConsole("잠깐 쉬는 중이에요. 계속 버튼이나 P 키로 다시 시작해요.");
  }
  updateSkillButtons();
}

function showMenu() {
  setStatus("MENU");
  clearInterval(state.timer);
  els.menu.classList.add("is-visible");
  els.result.classList.remove("is-visible");
  updateSkillButtons();
}

function showHowToPlay() {
  els.infoTitle.textContent = "놀이 방법";
  els.infoBody.innerHTML = `
    <p>왼쪽 클릭: 당근 뽑기<br>오른쪽 클릭: 조심 표시 꽂기</p>
    <p>🥕 일반 당근은 점수, 🥇 황금 당근은 큰 보너스예요. 둘 다 뽑기 전에는 보이지 않아요.</p>
    <p>🥀 썩은 당근을 뽑으면 무서운 토끼가 나타나서 게임이 끝나요.</p>
    <p>랭킹은 사람별로 저장되고, 토끼에게 잡히기 전까지 뽑은 당근 수가 높은 순서로 올라가요.</p>
    <p>S: 강아지 킁킁, D: 울타리 방패, F: 병아리 콕콕. 각 도구는 한 판에 1번만 쓸 수 있어요.</p>
  `;
  els.info.classList.add("is-visible");
}

function showRanking() {
  const rankings = getRankings();
  els.infoTitle.textContent = "당근 랭킹";
  if (rankings.length === 0) {
    els.infoBody.innerHTML = "<p>아직 저장된 당근 기록이 없어요.</p>";
  } else {
    els.infoBody.innerHTML = `
      <div class="ranking-list">
        ${rankings.map((rank, index) => `
          <div class="rank-row">
            <strong>#${index + 1}</strong>
            <span>${rank.nickname}<br><small>${rank.result || "기록"} / ${rank.difficulty} / ${formatTime(rank.time)} / ${rank.date}</small></span>
            <strong>${rank.carrots ?? 0}개<br><small>${rank.score}점</small></strong>
          </div>
        `).join("")}
      </div>
    `;
  }
  els.info.classList.add("is-visible");
}

function showSettings() {
  els.infoTitle.textContent = "설정";
  els.infoBody.innerHTML = `
    <p>소리: <button id="soundToggle" type="button">${state.sound ? "ON" : "OFF"}</button></p>
    <p>테마: 당근 밭 뽑기</p>
  `;
  els.info.classList.add("is-visible");
  document.querySelector("#soundToggle").addEventListener("click", () => {
    state.sound = !state.sound;
    document.querySelector("#soundToggle").textContent = state.sound ? "ON" : "OFF";
  });
}

function resizeParticles() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  els.particles.width = Math.floor(window.innerWidth * dpr);
  els.particles.height = Math.floor(window.innerHeight * dpr);
  const ctx = els.particles.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function spawnWinParticles() {
  state.particles = Array.from({ length: 130 }, () => ({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    vx: (Math.random() - 0.5) * 720,
    vy: (Math.random() - 0.8) * 620,
    life: 1.6 + Math.random() * 0.9,
    color: Math.random() > 0.5 ? "#ff9f43" : "#6dbb5d"
  }));
}

function animateParticles() {
  const ctx = els.particles.getContext("2d");
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (const p of state.particles) {
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    p.vy += 9;
    p.life -= 1 / 60;
    ctx.globalAlpha = Math.max(0, p.life / 2.5);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 4, 12);
  }
  ctx.globalAlpha = 1;
  state.particles = state.particles.filter((p) => p.life > 0);
  requestAnimationFrame(animateParticles);
}

els.start.addEventListener("click", () => {
  state.difficultyKey = els.difficulty.value;
  els.menu.classList.remove("is-visible");
  resetGame();
});

els.how.addEventListener("click", showHowToPlay);
els.ranking.addEventListener("click", showRanking);
els.settings.addEventListener("click", showSettings);
els.closeInfo.addEventListener("click", () => els.info.classList.remove("is-visible"));
els.pause.addEventListener("click", pauseGame);
els.resultRestart.addEventListener("click", () => {
  els.result.classList.remove("is-visible");
  resetGame();
});
els.resultMenu.addEventListener("click", showMenu);

els.scan.addEventListener("click", () => {
  if (!state.skills.scan) {
    state.activeSkill = state.activeSkill === "scan" ? null : "scan";
    updateSkillButtons();
    writeConsole(state.activeSkill === "scan" ? "강아지가 냄새 맡을 당근 잎을 골라주세요." : "강아지 킁킁을 취소했어요.");
  }
});

els.shield.addEventListener("click", useShield);
els.emp.addEventListener("click", useEmp);

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "s") {
    els.scan.click();
  } else if (key === "d") {
    useShield();
  } else if (key === "f") {
    useEmp();
  } else if (key === "p" || event.key === "Escape") {
    pauseGame();
  }
});

window.addEventListener("resize", resizeParticles);

createCells();
renderBoard();
updateHud();
updateSkillButtons();
resizeParticles();
animateParticles();
