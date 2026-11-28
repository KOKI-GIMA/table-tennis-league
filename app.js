"use strict";

const byId = id => document.getElementById(id);
const form = byId("create");
const key = "table-tennis-league.v1";
let state = null;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function message(value = "") {
  byId("notice").textContent = value;
}

function save(next, redraw = true) {
  try {
    if (next) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
  } catch {
    message("ブラウザに保存できませんでした。記録を書き出して保管してください。");
    return false;
  }
  state = next;
  message();
  if (redraw) render();
  return true;
}

function makeTable(headers, rows) {
  const wrap = element("div");
  wrap.className = "scroll";
  const table = element("table");
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const th = element("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of row) tr.insertCell().textContent = value;
  }
  wrap.append(table);
  return wrap;
}

function renderStandings(finished) {
  const rows = League.standings(state).map(r => [r.rank, r.name, r.wins, r.losses, r.byes,
    r.won, r.lost, r.won - r.lost, r.wins + (state.mode === "swiss" ? r.byes : 0)]);
  const rule = state.mode === "swiss"
    ? "順位は勝数＋不戦勝、ゲーム得失差、獲得ゲーム数の順で決定します。すべて同じ場合は同順位です。"
    : "順位は勝数、ゲーム得失差、獲得ゲーム数の順で決定します。すべて同じ場合は同順位です。";
  byId("standings").replaceChildren(element("h2", finished ? "最終順位" : "暫定順位"),
    element("p", rule), makeTable(["順位", "選手", "勝", "敗",
      state.mode === "swiss" ? "不戦勝" : "休み", "獲得ゲーム", "失ゲーム", "得失差", "順位点"], rows));
}

function scoreField(name, value) {
  const label = element("label", name);
  const input = element("input");
  input.type = "number";
  input.min = 0;
  input.step = 1;
  if (value !== undefined) input.value = value;
  label.append(input);
  return {label, input};
}

function matchForm(match, index, roundIndex = state.current, onSaved) {
  const historical = roundIndex < state.current;
  const entry = element("form");
  entry.className = "match";
  const players = [state.names[match.a], state.names[match.b]];
  const heading = element("strong", `第 ${index + 1} 試合　${players.join(" 対 ")}`);
  const button = element("button", match.score ? "修正を保存" : "結果を保存");
  const feedback = element("p");
  feedback.setAttribute("role", "status");
  const showSaved = score => {
    feedback.textContent = score ? `試合結果　${score.join(" – ")}（ゲーム数）` : "";
  };
  showSaved(match.score);
  entry.append(heading);
  const totalsOnly = state.scoreMode === "total";
  const rowCount = totalsOnly ? 1 : 2 * state.target - 1;
  const fields = Array.from({length: rowCount}, (_, i) => {
    const row = element("fieldset");
    row.className = "game-score";
    row.append(element("legend", totalsOnly ? "試合のゲーム数" : `第 ${i + 1} ゲーム`));
    const values = totalsOnly ? match.score : match.games?.[i];
    const inputs = players.map((name, side) => scoreField(name, values?.[side]));
    row.append(...inputs.map(field => field.label));
    entry.append(row);
    return inputs.map(field => field.input);
  });
  if (historical) entry.append(element("p", "保存済みのゲーム数と一致する点数を入力してください。"));
  entry.append(button, feedback);
  entry.addEventListener("input", event => {
    if (event.target instanceof HTMLInputElement) entry.dataset.unsaved = "true";
  });
  entry.addEventListener("submit", event => {
    event.preventDefault();
    const games = fields.map(row => row.map(input => input.valueAsNumber));
    while (!totalsOnly && games.length && fields[games.length - 1].every(input => input.value === "")) games.pop();
    const score = totalsOnly ? games[0] : League.scoreGames(games, state.target);
    if (!score || !League.validScore(...score, state.target)) {
      feedback.textContent = totalsOnly ? `勝者は ${state.target} ゲーム、敗者は ${state.target - 1} ゲーム以下を入力してください。` : "第1ゲームから順に両選手の点数を入力してください。11点先取で、10対10以降は2点差で終了します。試合終了後の行は空欄にしてください。";
      return;
    }
    const next = structuredClone(state);
    const updated = next.schedule[roundIndex].matches[index];
    if (historical && score.some((wins, side) => wins !== updated.score[side])) {
      feedback.textContent = `入力した点数のゲーム数は ${score.join(" – ")} です。保存済みの ${updated.score.join(" – ")} と一致させてください。`;
      return;
    }
    if (!totalsOnly) updated.games = games;
    else if (updated.games && score.some((wins, side) => wins !== updated.score[side])) delete updated.games;
    updated.score = score;
    if (save(next, false)) {
      delete entry.dataset.unsaved;
      button.textContent = "修正を保存";
      showSaved(score);
      if (onSaved) onSaved(games);
      else updateRoundStatus();
    }
  });
  return entry;
}

function renderMatches() {
  const round = state.schedule[state.current];
  const section = byId("matches");
  section.replaceChildren(element("h2", `第 ${state.current + 1} 回の試合`),
    element("p", `上から対戦順に表示しています。各試合は ${state.target} ゲーム先取です。`));
  if (round.bye !== null) section.append(element("p",
    `${state.mode === "swiss" ? "不戦勝" : "休み"}　${state.names[round.bye]}`));
  for (const [index, match] of round.matches.entries()) section.append(matchForm(match, index));
  const last = state.current === state.total - 1;
  const nextButton = element("button", last ? "大会を終了する" : "次の試合を作成");
  nextButton.id = "next-round";
  nextButton.style.marginTop = "16px";
  nextButton.addEventListener("click", () => {
    const next = structuredClone(state);
    if (!next.schedule[next.current].matches.every(m => m.score)) return;
    if (document.querySelector("#board [data-unsaved]")) {
      message("入力・変更したスコアを保存してから進んでください。");
      return;
    }
    if (last) {
      next.finished = true;
      if (save(next)) byId("standings").scrollIntoView({block:"start"});
      return;
    }
    if (next.mode === "swiss") next.schedule.push(League.swiss(next));
    next.current++;
    if (save(next)) byId("matches").scrollIntoView({block:"nearest"});
  });
  section.append(nextButton);
  updateRoundStatus();
}

function updateRoundStatus() {
  const round = state.schedule[state.current];
  const recorded = round.matches.filter(m => m.score).length;
  const complete = recorded === round.matches.length;
  byId("progress").textContent = state.finished ? "大会終了" :
    `全 ${state.total} 回中、第 ${state.current + 1} 回の試合・${recorded} / ${round.matches.length} 試合記録済み`;
  const next = byId("next-round");
  if (next) next.disabled = !complete;
  renderStandings(Boolean(state.finished));
}

function formatGames(games) {
  return games?.map(game => game.join("–")).join(" / ") ?? "";
}

function renderHistory() {
  const section = byId("history");
  section.hidden = state.schedule.length === 1 && !state.finished;
  section.replaceChildren(element("h2", "対戦表・対戦記録"));
  for (const [index, round] of state.schedule.entries()) {
    if (index === state.current && !state.finished) continue;
    const details = element("details");
    const table = makeTable(["対戦順", "選手", "ゲーム数", "選手", "各ゲームの点数"],
      round.matches.map(({a, b, score, games}, i) => [i + 1, state.names[a],
        score?.join(" – ") ?? "未対戦", state.names[b], formatGames(games)]));
    details.append(element("summary", `第 ${index + 1} 回の試合（${index <= state.current ? "終了" : "予定"}）`), table);
    if (index < state.current && !state.finished && state.scoreMode === "points") {
      const rows = table.querySelector("tbody").rows;
      for (const [matchIndex, match] of round.matches.entries()) {
        const editor = element("details");
        editor.append(element("summary", `第 ${matchIndex + 1} 試合の点数を入力・修正`),
          matchForm(match, matchIndex, index, games => {
            rows[matchIndex].cells[4].textContent = formatGames(games);
          }));
        details.append(editor);
      }
    }
    if (round.bye !== null) details.append(element("p",
      `${state.mode === "swiss" ? "不戦勝" : "休み"}　${state.names[round.bye]}`));
    section.append(details);
  }
}

function render() {
  byId("setup").hidden = Boolean(state);
  byId("board").hidden = !state;
  if (!state) return;
  byId("title").textContent = state.title;
  byId("score-settings").hidden = Boolean(state.scoreMode || state.finished);
  byId("matches").hidden = Boolean(!state.scoreMode || state.finished);
  if (!byId("matches").hidden) renderMatches();
  else {
    byId("matches").replaceChildren();
    updateRoundStatus();
  }
  renderHistory();
}

byId("score-settings").addEventListener("submit", event => {
  event.preventDefault();
  if (!state || state.scoreMode || state.finished) return;
  save({...state, scoreMode: event.currentTarget.elements.scoreMode.value});
});

for (let count = 1; count <= 10; count++) {
  const option = element("option", `${count}回`);
  option.value = String(count);
  option.defaultSelected = count === 5;
  form.elements.rounds.append(option);
}

form.elements.mode.addEventListener("change", () => {
  const swiss = form.elements.mode.value === "swiss";
  byId("round-field").hidden = !swiss;
  form.elements.rounds.disabled = !swiss;
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const {title, names, mode, target, rounds, scoreMode} = form.elements;
  const roster = names.value.split(/\r?\n/).map(n => n.trim()).filter(Boolean);
  if (!title.value.trim() || roster.length < 2 || roster.length > 64 || roster.some(n => n.length > 80)) {
    message("大会名と、80文字以内の選手名を2〜64人分入力してください。");
    return;
  }
  if (new Set(roster).size !== roster.length) {
    message("同じ名前が含まれています。名前に番号を付けるなどして区別してください。");
    return;
  }
  const next = {version: 1, title: title.value.trim(), names: roster, mode: mode.value,
    scoreMode: scoreMode.value, target: Number(target.value), current: 0, total: Number(rounds.value), schedule: []};
  if (next.mode === "swiss") next.schedule.push(League.swiss(next));
  else {
    next.schedule = League.roundRobin(roster.length);
    next.total = next.schedule.length;
  }
  save(next);
});

byId("reset").addEventListener("click", () => {
  if (confirm("このブラウザの大会記録を削除して、新しい大会を作りますか？")) save(null);
});

byId("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type:"application/json"}));
  const link = element("a");
  link.href = url;
  link.download = "table-tennis-league.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

byId("import").addEventListener("change", async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 1_000_000) throw new Error("File too large");
    const loaded = JSON.parse(await file.text());
    if (!League.valid(loaded)) throw new Error("Invalid record");
    if (!state || confirm("現在の大会記録を読み込んだ記録で置き換えますか？")) save(loaded);
  } catch {
    message("記録を読み込めませんでした。このツールから書き出したJSONファイルを選んでください。");
  }
});

try {
  const raw = localStorage.getItem(key);
  if (raw) {
    const loaded = JSON.parse(raw);
    if (!League.valid(loaded)) throw new Error("Invalid record");
    state = loaded;
  }
} catch {
  message("保存されている大会記録を読み込めませんでした。");
}
render();
