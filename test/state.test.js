import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, resetInfo, resetScore, validState } from '../shared/state.js';

test('new rooms start with the requested match and score', () => {
  const { score, info } = initialState();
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

test('invalid ranges and images are rejected', () => {
  const state = initialState();
  state.score.teams[0].fault = 3;
  assert.equal(validState(state), false);
  state.score.teams[0].fault = 0;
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

test('score reset clears all sets and returns the break to team one', () => {
  const score = resetScore();
  assert.equal(score.currentSet, 1);
  assert.equal(score.breakTeam, 0);
  for (const team of score.teams) {
    assert.equal(team.sets, 0);
    assert.equal(team.fault, 0);
    assert.deepEqual(team.scores, Array(30).fill(0));
  }
  score.teams[0].scores[0] = 1;
  assert.equal(score.teams[1].scores[0], 0);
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
