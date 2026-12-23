import test from 'node:test';
import assert from 'node:assert/strict';
import { getTickers, initialState, MAX_TICKER_INTERVAL, normalizeTickerInterval, resetInfo, resetScore, resizeTeams, stepTickerInterval, validState } from '../shared/state.js';

test('new rooms start with the requested match and score', () => {
  const { score, info } = initialState();
  assert.equal(info.teamCount, 2);
  assert.deepEqual(info.names, ['チーム名1', 'チーム名2']);
  assert.equal(info.tournament, 'サンプル大会名');
  assert.equal(info.match, '決勝戦');
  assert.equal(info.condition, '3セット先取');
  assert.equal(info.visibleSets, 5);
  for (const team of score.teams) {
    assert.equal(team.sets, 0);
    assert.equal(team.fault, 0);
    assert.deepEqual(team.scores, Array(30).fill(0));
  }
  assert.equal(validState({ score, info }), true);
});

test('default state and empty scores are valid', () => {
  const state = initialState();
  state.score.teams[0].scores = [null, 0, 999];
  state.info.visibleSets = 30;
  state.score.currentSet = 30;
  assert.equal(validState(state), true);
});

test('team count resize adds default teams and preserves existing team data', () => {
  const state = initialState();
  state.score.teams[0].scores[0] = 24;
  state.score.breakTeam = 1;
  const fourTeams = resizeTeams(state, 4);
  assert.equal(validState(fourTeams), true);
  assert.deepEqual(fourTeams.info.names, ['チーム名1', 'チーム名2', 'チーム名3', 'チーム名4']);
  assert.deepEqual(fourTeams.score.teams[0].scores, state.score.teams[0].scores);
  assert.deepEqual(fourTeams.score.teams[3].scores, Array(30).fill(0));
  fourTeams.score.breakTeam = 3;
  const twoTeams = resizeTeams(fourTeams, 2);
  assert.equal(twoTeams.score.breakTeam, 0);
  assert.equal(twoTeams.score.teams.length, 2);
  assert.equal(validState(twoTeams), true);
  assert.equal(validState({ ...twoTeams, info: { ...twoTeams.info, teamCount: 5 } }), false);
  assert.equal(validState({ ...twoTeams, score: { ...twoTeams.score, breakTeam: 2 } }), false);
});

test('set limits accept 30 and reject 31', () => {
  const state = initialState();
  state.info.visibleSets = 30;
  state.score.currentSet = 30;
  state.score.teams[0].scores[29] = 999;
  assert.equal(validState(state), true);
  state.info.visibleSets = 31;
  assert.equal(validState(state), false);
  state.info.visibleSets = 30;
  state.score.currentSet = 31;
  assert.equal(validState(state), false);
  state.score.currentSet = 30;
  state.score.teams[0].scores.push(0);
  assert.equal(validState(state), false);
});

test('faults accept 3 and reject values outside 0 to 3', () => {
  const state = initialState();
  state.score.teams[0].fault = 3;
  assert.equal(validState(state), true);
  for (const fault of [-1, 4, 1.5]) {
    state.score.teams[0].fault = fault;
    assert.equal(validState(state), false);
  }
});

test('invalid ranges and images are rejected', () => {
  const state = initialState();
  state.info.visibleSets = 31;
  assert.equal(validState(state), false);
  state.info.visibleSets = 0;
  state.info.teamImages[0] = 'javascript:alert(1)';
  assert.equal(validState(state), false);
});

test('development asset URLs can be saved without allowing arbitrary paths', () => {
  const state = initialState();
  state.info.teamImages = ['/asset/team/7s.png', '/asset/team/asa.png'];
  state.info.tournamentImage = '/asset/tournament/9.png';
  assert.equal(validState(state), true);
  for (const url of ['/asset/other/image.png', '/asset/team/image.svg', '/asset/team/image.png?x=1', '/asset/team/nested/image.png']) {
    state.info.tournamentImage = url;
    assert.equal(validState(state), false, url);
  }
});

test('image visibility accepts booleans and legacy states without flags', () => {
  const state = initialState();
  state.info.showTeamImages = false;
  state.info.showTournamentImage = false;
  assert.equal(validState(state), true);
  delete state.info.showTeamImages;
  delete state.info.showTournamentImage;
  assert.equal(validState(state), true);
  state.info.showTeamImages = 'false';
  assert.equal(validState(state), false);
});

test('ticker settings validate and preserve legacy single-ticker rooms', () => {
  const state = initialState();
  assert.deepEqual(getTickers(state.info), ['']);
  assert.equal(state.info.tickerInterval, 60);
  state.info.tickers = ['一行目', '', '二行目'];
  state.info.tickerInterval = 10;
  assert.equal(validState(state), true);
  state.info.tickers = [];
  assert.equal(validState(state), true);
  state.info.tickers = ['x'.repeat(151)];
  assert.equal(validState(state), false);
  state.info.tickers = ['OK', 1];
  assert.equal(validState(state), false);
  state.info.tickers = ['OK'];
  for (const interval of [0, -1, 1.5, MAX_TICKER_INTERVAL + 1, '60']) {
    state.info.tickerInterval = interval;
    assert.equal(validState(state), false);
  }
  delete state.info.tickers;
  delete state.info.tickerInterval;
  state.info.ticker = '従来のテロップ';
  assert.equal(validState(state), true);
  assert.deepEqual(getTickers(state.info), ['従来のテロップ']);
});

test('ticker interval uses one second or ten-second steps', () => {
  assert.equal(stepTickerInterval(1, 1), 10);
  assert.equal(stepTickerInterval(10, -1), 1);
  assert.equal(stepTickerInterval(11, 1), 20);
  assert.equal(stepTickerInterval(11, -1), 10);
  assert.equal(stepTickerInterval(MAX_TICKER_INTERVAL, 1), 2147480);
  assert.equal(stepTickerInterval(MAX_TICKER_INTERVAL * 2, -1), 2147480);
  assert.equal(normalizeTickerInterval(1), 1);
  assert.equal(normalizeTickerInterval(2), 10);
  assert.equal(normalizeTickerInterval(11), 10);
  assert.equal(normalizeTickerInterval(16), 20);
  assert.equal(normalizeTickerInterval(MAX_TICKER_INTERVAL), 2147480);
});

test('score reset keeps the first set at zero and clears later sets', () => {
  const score = resetScore();
  assert.equal(score.currentSet, 1);
  assert.equal(score.breakTeam, 0);
  for (const team of score.teams) {
    assert.equal(team.sets, 0);
    assert.equal(team.fault, 0);
    assert.deepEqual(team.scores, [0, ...Array(29).fill(null)]);
  }
  score.teams[0].scores[1] = 1;
  assert.equal(score.teams[1].scores[1], null);
  assert.equal(validState({ ...initialState(), score }), true);
  assert.equal(resetScore(4).teams.length, 4);
});

test('match reset hides images and clears names while preserving other information', () => {
  const info = {
    ...initialState().info,
    teamImages: ['/assets/team-a.png', '/assets/team-b.png'],
    tournamentImage: '/assets/tournament.png',
    tournament: '大会',
    match: '決勝',
    condition: '3セット先取',
    visibleSets: 5,
    ticker: '配信中',
    nameWidth: 350,
  };
  const original = structuredClone(info);
  assert.deepEqual(resetInfo(info), {
    ...original,
    names: ['', ''],
    showTeamImages: false,
    showTournamentImage: false,
  });
  assert.deepEqual(info, original);
});
