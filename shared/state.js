export const MAX_SETS = 30;

export const resetScore = () => ({
  currentSet: 1,
  breakTeam: 0,
  teams: Array.from({ length: 2 }, () => ({ sets: 0, fault: 0, scores: Array(MAX_SETS).fill(0) })),
});

export const initialScore = () => resetScore();

export const initialInfo = () => ({
  names: ['チーム名1', 'チーム名2'],
  teamImages: ['', ''],
  showTeamImages: true,
  tournamentImage: '',
  showTournamentImage: true,
  tournament: 'サンプル大会名',
  match: '決勝戦',
  condition: '3セット先取',
  visibleSets: 5,
  ticker: '',
  nameWidth: 270,
});

export const initialState = () => ({ score: initialScore(), info: initialInfo() });

export const resetInfo = info => ({
  ...info,
  names: ['', ''],
  showTeamImages: false,
  showTournamentImage: false,
});

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isImage = value => isText(value, 245000) && (!value || /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value) || /^\/assets\/[^/?#]+$/.test(value) || /^\/asset\/(?:team|tournament)\/[^/?#]+\.(?:png|jpe?g|webp|gif)$/.test(value));

export function validState(state) {
  const { score, info } = state ?? {};
  return Boolean(score && info
    && isInt(score.currentSet, 1, MAX_SETS) && isInt(score.breakTeam, 0, 1)
    && Array.isArray(score.teams) && score.teams.length === 2
    && score.teams.every(team => team && isInt(team.sets, 0, 99) && isInt(team.fault, 0, 2)
      && Array.isArray(team.scores) && team.scores.length <= MAX_SETS
      && team.scores.every(value => value === null || isInt(value, 0, 999)))
    && Array.isArray(info.names) && info.names.length === 2 && info.names.every(value => isText(value, 100))
    && Array.isArray(info.teamImages) && info.teamImages.length === 2 && info.teamImages.every(isImage)
    && isImage(info.tournamentImage)
    && ['showTeamImages', 'showTournamentImage'].every(key => info[key] === undefined || typeof info[key] === 'boolean')
    && ['tournament', 'match', 'condition', 'ticker'].every(key => isText(info[key], 150))
    && isInt(info.visibleSets, 0, MAX_SETS) && isInt(info.nameWidth, 120, 500));
}
