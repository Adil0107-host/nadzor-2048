import { LEVELS, BLOCKED, TILE_KIND } from "./tiles.js";
import { createNewGame, move, DIR, canUseCorrection, useCorrection } from "./gameCore.js";

const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand(); // сразу на весь экран
  if (typeof tg.disableVerticalSwipes === "function") {
    tg.disableVerticalSwipes();
  }
}

const boardEl = document.getElementById("board");
boardEl.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
const movesEl = document.getElementById("moves");
const maxlvlEl = document.getElementById("maxlvl");
const blockedEl = document.getElementById("blocked");
const metaEl = document.getElementById("meta");
const hintEl = document.getElementById("hint");

const newBtn = document.getElementById("newgame");
const corrBtn = document.getElementById("correction");

let state = null;

function tileLabel(tile){
  if (!tile) return "";
  if (tile.kind === TILE_KIND.NORMAL) return LEVELS[tile.levelIndex].label;
  const b = BLOCKED.find(x => x.id === tile.blockedId);
  return b ? b.label : "ТУПИК";
}

function blockedOnFieldCount(){
  let n = 0;
  for (const row of state.grid) for (const t of row) if (t && t.kind === TILE_KIND.BLOCKED) n++;
  return n;
}

function updateStats(){
  movesEl.textContent = String(state.moves);
  maxlvlEl.textContent = LEVELS[state.maxLevelIndex]?.label?.replace("\n"," ") ?? "—";
  blockedEl.textContent = String(blockedOnFieldCount());
  metaEl.textContent = `Сессия: 01`;
}

function updateButtons(){
  corrBtn.disabled = !canUseCorrection(state);
}

function render(){
  boardEl.innerHTML = "";
  for (let r = 0; r < state.size; r++){
    for (let c = 0; c < state.size; c++){
      const t = state.grid[r][c];
      const cell = document.createElement("div");
      cell.className = "cell";

      if (t){
        if (t.kind === TILE_KIND.NORMAL) cell.classList.add(`lvl${t.levelIndex}`);
        else cell.classList.add("blocked");
        cell.textContent = tileLabel(t);
      }

      cell.addEventListener("click", () => {
        if (!canUseCorrection(state)) return;
        const ok = useCorrection(state, [r, c]);
        if (ok){
          hintEl.textContent = "Корректировка применена.";
          render();
        }
      });

      boardEl.appendChild(cell);
    }
  }

  updateStats();
  updateButtons();

  if (state.win) hintEl.textContent = "Цель достигнута: ВОССТАНОВЛЕНИЕ ПРАВ.";
  else if (state.gameOver) hintEl.textContent = "Сессия завершена: ходов больше нет.";
}

function startNewGame(){
  state = createNewGame();
  hintEl.textContent = "Свайпайте в любую сторону.";
  render();
}

newBtn.addEventListener("click", startNewGame);

corrBtn.addEventListener("click", () => {
  if (!canUseCorrection(state)) return;
  hintEl.textContent = "Кликните по тупиковой плитке (1 раз за сессию).";
});

window.addEventListener("keydown", (e) => {
  const map = {
    ArrowLeft: DIR.LEFT,
    ArrowRight: DIR.RIGHT,
    ArrowUp: DIR.UP,
    ArrowDown: DIR.DOWN,
  };
  const dir = map[e.key];
  if (!dir) return;

  const res = move(state, dir);
  if (res.changed) render();
});

let touchStartX = 0, touchStartY = 0;

boardEl.addEventListener("touchstart", (e) => {
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: true });

boardEl.addEventListener("touchend", (e) => {
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;

  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 30) return;

  const dir = ax > ay
    ? (dx > 0 ? DIR.RIGHT : DIR.LEFT)
    : (dy > 0 ? DIR.DOWN : DIR.UP);

  const res = move(state, dir);
  if (res.changed) render();
}, { passive: true });

startNewGame();

