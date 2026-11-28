"use strict";

const League = (() => {
  function standings(state) {
    const rows = state.names.map((name, id) => ({name, id, wins: 0, losses: 0, byes: 0, won: 0, lost: 0}));
    for (const round of state.schedule.slice(0, state.current + 1)) {
      if (round.bye !== null) rows[round.bye].byes++;
      for (const {a, b, score} of round.matches) {
        if (!score) continue;
        const [x, y] = score;
        rows[a].won += x;
        rows[a].lost += y;
        rows[b].won += y;
        rows[b].lost += x;
        rows[x > y ? a : b].wins++;
        rows[x > y ? b : a].losses++;
      }
    }
    const keys = r => [r.wins + (state.mode === "swiss" ? r.byes : 0), r.won - r.lost, r.won];
    const compare = (a, b) => {
      const target = keys(b);
      const values = keys(a);
      for (let i = 0; i < values.length; i++) if (target[i] !== values[i]) return target[i] - values[i];
      return 0;
    };
    return rows.sort(compare).map((row, i, sorted) => {
      row.rank = i && !compare(sorted[i - 1], row) ? sorted[i - 1].rank : i + 1;
      return row;
    });
  }

  const match = (a, b) => ({a, b, score: null});

  function roundRobin(n) {
    const order = Array.from({length: n}, (_, i) => i);
    if (n % 2) order.push(null);
    return Array.from({length: order.length - 1}, () => {
      const round = {bye: null, matches: []};
      for (let i = 0; i < order.length / 2; i++) {
        const a = order[i], b = order[order.length - 1 - i];
        if (a === null || b === null) round.bye = a ?? b;
        else round.matches.push(match(a, b));
      }
      order.splice(1, 0, order.pop());
      return round;
    });
  }

  function swiss(state) {
    const ranked = standings(state);
    const seen = state.names.map(() => state.names.map(() => 0));
    for (const {matches} of state.schedule) {
      for (const {a, b} of matches) {
        seen[a][b]++;
        seen[b][a]++;
      }
    }
    const round = {bye: null, matches: []};
    if (ranked.length % 2) {
      const lowest = Math.min(...ranked.map(r => r.byes));
      const index = ranked.findLastIndex(r => r.byes === lowest);
      round.bye = ranked.splice(index, 1)[0].id;
    }
    const remaining = ranked.map(r => r.id);
    while (remaining.length) {
      const a = remaining.shift();
      let best = 0;
      for (let i = 1; i < remaining.length; i++) {
        if (seen[a][remaining[i]] < seen[a][remaining[best]]) best = i;
      }
      round.matches.push(match(a, remaining.splice(best, 1)[0]));
    }
    return round;
  }

  function validScore(x, y, target) {
    return Number.isInteger(x) && Number.isInteger(y) && Math.min(x, y) >= 0 &&
      Math.max(x, y) === target && x !== y;
  }

  function scoreGames(games, target) {
    if (!Array.isArray(games) || games.length > 2 * target - 1) return null;
    const wins = [0, 0];
    for (const game of games) {
      if (wins.includes(target) || !Array.isArray(game) || game.length !== 2 ||
          !game.every(point => Number.isSafeInteger(point) && point >= 0)) return null;
      const [a, b] = game;
      const high = Math.max(a, b);
      const low = Math.min(a, b);
      if (high !== Math.max(11, low + 2)) return null;
      wins[a > b ? 0 : 1]++;
    }
    return wins.includes(target) ? wins : null;
  }

  function valid(state) {
    if (!state || state.version !== 1 || typeof state.title !== "string" || !state.title.trim() ||
        !["swiss", "roundRobin"].includes(state.mode) || ![1, 2, 3].includes(state.target) ||
        !Array.isArray(state.names) || state.names.length < 2 || state.names.length > 64 ||
        state.names.some(n => typeof n !== "string" || !n.trim() || n.length > 80) ||
        new Set(state.names).size !== state.names.length || !Array.isArray(state.schedule) ||
        !Number.isInteger(state.current) || !Number.isInteger(state.total) || state.total < 1 ||
        state.total > 64 || state.current < 0 || state.current >= state.schedule.length ||
        state.schedule.length > state.total) return false;
    if (state.scoreMode !== undefined && !["points", "total"].includes(state.scoreMode)) return false;
    if (state.finished !== undefined && typeof state.finished !== "boolean") return false;
    if (state.finished && (state.current !== state.total - 1 || !state.scoreMode)) return false;
    const count = state.names.length;
    if (state.mode === "swiss" && state.schedule.length !== state.current + 1) return false;
    const expected = state.mode === "roundRobin" ? roundRobin(count) : null;
    if (expected && (expected.length !== state.total || state.schedule.length !== state.total)) return false;
    return state.schedule.every((round, i) => {
      if (!round || !Array.isArray(round.matches) || round.matches.length !== Math.floor(count / 2)) return false;
      if (count % 2 ? !Number.isInteger(round.bye) : round.bye !== null) return false;
      const ids = round.bye === null ? [] : [round.bye];
      for (const m of round.matches) {
        if (!m || !Number.isInteger(m.a) || !Number.isInteger(m.b)) return false;
        if (m.score === null ? (i < state.current || state.finished) : i > state.current || !Array.isArray(m.score) ||
            m.score.length !== 2 || !validScore(...m.score, state.target)) return false;
        if (m.games !== undefined) {
          const result = scoreGames(m.games, state.target);
          if (!m.score || !result || result.some((wins, side) => wins !== m.score[side])) return false;
        }
        ids.push(m.a, m.b);
      }
      if (expected && (expected[i].bye !== round.bye || round.matches.some((m, j) =>
        m.a !== expected[i].matches[j].a || m.b !== expected[i].matches[j].b))) return false;
      return new Set(ids).size === count && ids.every(id => id >= 0 && id < count);
    });
  }

  return {standings, roundRobin, swiss, validScore, scoreGames, valid};
})();
if (typeof module !== "undefined") module.exports = League;
