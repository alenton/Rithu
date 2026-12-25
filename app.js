(() => {
  const DIFFICULTY_CLUES = {
    easy: 38,
    medium: 31,
    hard: 25,
  };

  const state = {
    difficulty: "medium",
    puzzle: [],
    solution: [],
    board: [],
    notes: [],
    hinted: [],
    selected: { row: 0, col: 0 },
    notesMode: false,
    autoCheck: true,
    mistakes: 0,
    maxMistakes: 3,
    history: [],
    seconds: 0,
    timerId: null,
    finished: false,
  };

  const boardEl = document.getElementById("sudoku-board");
  const difficultyEl = document.getElementById("difficulty-select");
  const mistakesEl = document.getElementById("mistakes-count");
  const timerEl = document.getElementById("timer");
  const messageEl = document.getElementById("message-banner");
  const notesBtn = document.getElementById("btn-notes");
  const notesStateEl = document.getElementById("notes-state");
  const autoCheckEl = document.getElementById("auto-check-toggle");
  const numButtons = Array.from(document.querySelectorAll(".num-btn"));

  function createEmptyGrid(fillValue = 0) {
    return Array.from({ length: 9 }, () => Array(9).fill(fillValue));
  }

  function createEmptyNotes() {
    return Array.from({ length: 9 }, () =>
      Array.from({ length: 9 }, () => new Set())
    );
  }

  function cloneGrid(grid) {
    return grid.map((row) => [...row]);
  }

  function cloneNotes(notes) {
    return notes.map((row) => row.map((cellNotes) => new Set(cellNotes)));
  }

  function shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function isValidPlacement(grid, row, col, num) {
    for (let i = 0; i < 9; i++) {
      if (grid[row][i] === num || grid[i][col] === num) {
        return false;
      }
    }
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        if (grid[r][c] === num) {
          return false;
        }
      }
    }
    return true;
  }

  function findBestEmptyCell(grid) {
    let best = null;
    let minCandidates = 10;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] !== 0) continue;
        const candidates = [];
        for (let num = 1; num <= 9; num++) {
          if (isValidPlacement(grid, r, c, num)) {
            candidates.push(num);
          }
        }
        if (candidates.length === 0) {
          return { row: r, col: c, candidates: [] };
        }
        if (candidates.length < minCandidates) {
          minCandidates = candidates.length;
          best = { row: r, col: c, candidates };
          if (minCandidates === 1) return best;
        }
      }
    }
    return best;
  }

  function fillBoardRandomly(grid) {
    const next = findBestEmptyCell(grid);
    if (!next) return true;
    if (next.candidates.length === 0) return false;

    const nums = shuffle(next.candidates);
    for (const num of nums) {
      grid[next.row][next.col] = num;
      if (fillBoardRandomly(grid)) {
        return true;
      }
      grid[next.row][next.col] = 0;
    }
    return false;
  }

  function countSolutions(grid, limit = 2) {
    const next = findBestEmptyCell(grid);
    if (!next) return 1;
    if (next.candidates.length === 0) return 0;

    let count = 0;
    for (const num of next.candidates) {
      grid[next.row][next.col] = num;
      count += countSolutions(grid, limit);
      grid[next.row][next.col] = 0;
      if (count >= limit) return count;
    }
    return count;
  }

  function generatePuzzle(difficulty) {
    const solution = createEmptyGrid(0);
    fillBoardRandomly(solution);

    const puzzle = cloneGrid(solution);
    const targetClues = DIFFICULTY_CLUES[difficulty] ?? DIFFICULTY_CLUES.medium;
    const positions = shuffle(
      Array.from({ length: 81 }, (_, idx) => [Math.floor(idx / 9), idx % 9])
    );

    let clues = 81;
    for (const [r, c] of positions) {
      if (clues <= targetClues) break;
      const backup = puzzle[r][c];
      puzzle[r][c] = 0;

      const copy = cloneGrid(puzzle);
      if (countSolutions(copy, 2) !== 1) {
        puzzle[r][c] = backup;
      } else {
        clues--;
      }
    }

    return { puzzle, solution };
  }

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, "0");
    const secs = (totalSeconds % 60).toString().padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function setMessage(text, type = "") {
    messageEl.textContent = text;
    messageEl.className = "message-banner" + (type ? ` ${type}` : "");
  }

  function startTimer() {
    stopTimer();
    state.timerId = setInterval(() => {
      if (!state.finished) {
        state.seconds++;
        timerEl.textContent = formatTime(state.seconds);
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function pushHistory() {
    state.history.push({
      board: cloneGrid(state.board),
      notes: cloneNotes(state.notes),
      hinted: state.hinted.map((row) => [...row]),
    });
    if (state.history.length > 100) {
      state.history.shift();
    }
  }

  function clearPeerNotes(row, col, num) {
    for (let i = 0; i < 9; i++) {
      state.notes[row][i].delete(num);
      state.notes[i][col].delete(num);
    }
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        state.notes[r][c].delete(num);
      }
    }
  }

  function isCellWrong(row, col) {
    const val = state.board[row][col];
    if (val === 0 || state.puzzle[row][col] !== 0) return false;
    return val !== state.solution[row][col];
  }

  function isBoardSolved() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.board[r][c] !== state.solution[r][c]) {
          return false;
        }
      }
    }
    return true;
  }

  function updateNumberPadState() {
    const counts = Array(10).fill(0);
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = state.board[r][c];
        if (val !== 0 && val === state.solution[r][c]) {
          counts[val]++;
        }
      }
    }
    numButtons.forEach((btn) => {
      const num = Number(btn.dataset.num);
      btn.classList.toggle("completed", counts[num] >= 9);
    });
  }

  function renderBoard(forceShowErrors = false) {
    boardEl.innerHTML = "";
    const { row: selR, col: selC } = state.selected;
    const selectedVal = state.board[selR][selC];
    const selBoxR = Math.floor(selR / 3);
    const selBoxC = Math.floor(selC / 3);

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", `Row ${r + 1}, Column ${c + 1}`);

        const val = state.board[r][c];
        const isGiven = state.puzzle[r][c] !== 0;
        const isHinted = state.hinted[r][c];
        const isSelected = r === selR && c === selC;
        const isPeer =
          !isSelected &&
          (r === selR ||
            c === selC ||
            (Math.floor(r / 3) === selBoxR && Math.floor(c / 3) === selBoxC));
        const isSameVal = selectedVal !== 0 && val === selectedVal && !isSelected;

        if (isPeer) cell.classList.add("peer");
        if (isSameVal) cell.classList.add("same-value");
        if (isSelected) cell.classList.add("selected");

        if (isGiven) {
          cell.classList.add("given");
        } else if (isHinted) {
          cell.classList.add("hinted");
        } else if (val !== 0) {
          cell.classList.add("user-entry");
        }

        if ((state.autoCheck || forceShowErrors) && isCellWrong(r, c)) {
          cell.classList.add("error");
        }

        if (val !== 0) {
          cell.textContent = String(val);
        } else if (state.notes[r][c].size > 0) {
          const notesGrid = document.createElement("div");
          notesGrid.className = "notes-grid";
          for (let n = 1; n <= 9; n++) {
            const noteEl = document.createElement("span");
            noteEl.className = "note-num";
            noteEl.textContent = state.notes[r][c].has(n) ? String(n) : "";
            notesGrid.appendChild(noteEl);
          }
          cell.appendChild(notesGrid);
        }

        cell.addEventListener("click", () => {
          state.selected = { row: r, col: c };
          renderBoard();
        });

        boardEl.appendChild(cell);
      }
    }

    mistakesEl.textContent = `${state.mistakes} / ${state.maxMistakes}`;
    updateNumberPadState();
  }

  function handleWin() {
    state.finished = true;
    stopTimer();
    setMessage(
      `Puzzle solved in ${formatTime(state.seconds)} with ${state.mistakes} mistake${
        state.mistakes === 1 ? "" : "s"
      }!`,
      "success"
    );
  }

  function placeNumber(num) {
    if (state.finished) return;
    const { row, col } = state.selected;
    if (state.puzzle[row][col] !== 0) {
      setMessage("That starting clue cannot be changed.");
      return;
    }

    if (state.notesMode) {
      if (state.board[row][col] !== 0) return;
      pushHistory();
      if (state.notes[row][col].has(num)) {
        state.notes[row][col].delete(num);
      } else {
        state.notes[row][col].add(num);
      }
      renderBoard();
      return;
    }

    if (state.board[row][col] === num) return;

    pushHistory();
    state.board[row][col] = num;
    state.notes[row][col].clear();
    state.hinted[row][col] = false;

    if (num !== state.solution[row][col]) {
      if (state.autoCheck) {
        state.mistakes++;
        if (state.mistakes >= state.maxMistakes) {
          setMessage(
            `3 mistakes reached — you can erase, use Hint, or Reset Board to keep going.`,
            "error"
          );
        } else {
          setMessage(`Not quite! ${num} doesn't belong in that cell.`, "error");
        }
      }
    } else {
      clearPeerNotes(row, col, num);
      setMessage("Nice move! Keep going.");
    }

    renderBoard();

    if (isBoardSolved()) {
      handleWin();
    }
  }

  function eraseSelected() {
    if (state.finished) return;
    const { row, col } = state.selected;
    if (state.puzzle[row][col] !== 0) return;
    if (state.board[row][col] === 0 && state.notes[row][col].size === 0) return;

    pushHistory();
    state.board[row][col] = 0;
    state.notes[row][col].clear();
    state.hinted[row][col] = false;
    setMessage("Cell cleared.");
    renderBoard();
  }

  function undoMove() {
    if (state.finished || state.history.length === 0) return;
    const prev = state.history.pop();
    state.board = prev.board;
    state.notes = prev.notes;
    state.hinted = prev.hinted;
    setMessage("Undid last move.");
    renderBoard();
  }

  function giveHint() {
    if (state.finished) return;
    let target = null;
    const { row, col } = state.selected;

    if (
      state.puzzle[row][col] === 0 &&
      state.board[row][col] !== state.solution[row][col]
    ) {
      target = { row, col };
    } else {
      const candidates = [];
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (
            state.puzzle[r][c] === 0 &&
            state.board[r][c] !== state.solution[r][c]
          ) {
            candidates.push({ row: r, col: c });
          }
        }
      }
      if (candidates.length > 0) {
        target = candidates[Math.floor(Math.random() * candidates.length)];
      }
    }

    if (!target) return;

    pushHistory();
    const answer = state.solution[target.row][target.col];
    state.board[target.row][target.col] = answer;
    state.notes[target.row][target.col].clear();
    state.hinted[target.row][target.col] = true;
    state.selected = { row: target.row, col: target.col };
    clearPeerNotes(target.row, target.col, answer);
    setMessage(`Hint placed ${answer} at row ${target.row + 1}, col ${target.col + 1}.`);
    renderBoard();

    if (isBoardSolved()) {
      handleWin();
    }
  }

  function checkAnswers() {
    if (state.finished) return;
    let wrongCount = 0;
    let emptyCount = 0;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.board[r][c] === 0) {
          emptyCount++;
        } else if (state.board[r][c] !== state.solution[r][c]) {
          wrongCount++;
        }
      }
    }

    renderBoard(true);

    if (wrongCount === 0 && emptyCount === 0) {
      handleWin();
    } else if (wrongCount > 0) {
      setMessage(
        `Found ${wrongCount} incorrect cell${wrongCount === 1 ? "" : "s"} (highlighted in red) and ${emptyCount} empty.`,
        "error"
      );
    } else {
      setMessage(
        `Everything filled so far is correct! ${emptyCount} cell${
          emptyCount === 1 ? "" : "s"
        } left.`,
        "success"
      );
    }
  }

  function showFullSolution() {
    pushHistory();
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.puzzle[r][c] === 0 && state.board[r][c] !== state.solution[r][c]) {
          state.hinted[r][c] = true;
        }
        state.board[r][c] = state.solution[r][c];
        state.notes[r][c].clear();
      }
    }
    state.finished = true;
    stopTimer();
    setMessage("Full solution revealed. Start a New Game anytime!", "success");
    renderBoard();
  }

  function resetBoard() {
    state.board = cloneGrid(state.puzzle);
    state.notes = createEmptyNotes();
    state.hinted = createEmptyGrid(false);
    state.history = [];
    state.mistakes = 0;
    state.seconds = 0;
    state.finished = false;
    timerEl.textContent = "00:00";
    startTimer();
    setMessage("Board reset to the starting puzzle.");
    renderBoard();
  }

  function startNewGame(difficulty = state.difficulty) {
    state.difficulty = difficulty;
    const { puzzle, solution } = generatePuzzle(difficulty);
    state.puzzle = puzzle;
    state.solution = solution;
    state.board = cloneGrid(puzzle);
    state.notes = createEmptyNotes();
    state.hinted = createEmptyGrid(false);
    state.selected = { row: 0, col: 0 };
    state.history = [];
    state.mistakes = 0;
    state.seconds = 0;
    state.finished = false;

    timerEl.textContent = "00:00";
    startTimer();
    setMessage("Select a cell and enter a number 1–9 to begin.");
    renderBoard();
  }

  function toggleNotesMode() {
    state.notesMode = !state.notesMode;
    notesBtn.setAttribute("aria-pressed", String(state.notesMode));
    notesStateEl.textContent = state.notesMode ? "ON" : "OFF";
  }

  function moveSelection(dr, dc) {
    state.selected = {
      row: (state.selected.row + dr + 9) % 9,
      col: (state.selected.col + dc + 9) % 9,
    };
    renderBoard();
  }

  // Event listeners
  numButtons.forEach((btn) => {
    btn.addEventListener("click", () => placeNumber(Number(btn.dataset.num)));
  });

  document.getElementById("btn-erase").addEventListener("click", eraseSelected);
  document.getElementById("btn-undo").addEventListener("click", undoMove);
  document.getElementById("btn-hint").addEventListener("click", giveHint);
  notesBtn.addEventListener("click", toggleNotesMode);
  document.getElementById("btn-check").addEventListener("click", checkAnswers);
  document.getElementById("btn-solve").addEventListener("click", showFullSolution);
  document.getElementById("btn-reset").addEventListener("click", resetBoard);
  document
    .getElementById("btn-new-game")
    .addEventListener("click", () => startNewGame(difficultyEl.value));

  difficultyEl.addEventListener("change", (e) => {
    startNewGame(e.target.value);
  });

  autoCheckEl.addEventListener("change", (e) => {
    state.autoCheck = e.target.checked;
    renderBoard();
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "SELECT") return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undoMove();
      return;
    }

    if (e.key >= "1" && e.key <= "9") {
      e.preventDefault();
      placeNumber(Number(e.key));
    } else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") {
      e.preventDefault();
      eraseSelected();
    } else if (e.key.toLowerCase() === "n") {
      e.preventDefault();
      toggleNotesMode();
    } else if (e.key.toLowerCase() === "h") {
      e.preventDefault();
      giveHint();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSelection(-1, 0);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSelection(1, 0);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveSelection(0, -1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      moveSelection(0, 1);
    }
  });

  startNewGame("medium");
})();
