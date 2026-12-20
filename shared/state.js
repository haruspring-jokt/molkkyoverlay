export const initialScore = () => ({
  currentSet: 1,
  breakTeam: 0,
  teams: [
    { sets: 5, fault: 2, scores: [50, 50, 50, 50, 50, 48, 6, 27] },
    { sets: 2, fault: 2, scores: [19, 0, 22, 38, 4, 50, 50, 27] },
  ],
});

export const initialInfo = () => ({
  names: ['チーム名 A', '長いチーム名の表示'],
  teamImages: ['', ''],
  showTeamImages: true,
  tournamentImage: '',
  showTournamentImage: true,
  tournament: '大会名をここに入力する',
  match: 'ベスト32',
  condition: '6セット先取',
  visibleSets: 8,
  ticker: '',
  nameWidth: 270,
});

export const initialState = () => ({ score: initialScore(), info: initialInfo() });

export const resetScore = () => ({
  currentSet: 1,
  breakTeam: 0,
  teams: Array.from({ length: 2 }, () => ({ sets: 0, fault: 0, scores: Array(20).fill(0) })),
});

export const resetInfo = info => ({
  ...info,
  names: ['', ''],
  showTeamImages: false,
  showTournamentImage: false,
});

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isImage = value => isText(value, 245000) && (!value || /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value) || /^\/assets\/[^/?#]+$/.test(value));

export function validState(state) {
  const { score, info } = state ?? {};
  return Boolean(score && info
    && isInt(score.currentSet, 1, 20) && isInt(score.breakTeam, 0, 1)
    && Array.isArray(score.teams) && score.teams.length === 2
    && score.teams.every(team => team && isInt(team.sets, 0, 99) && isInt(team.fault, 0, 2)
      && Array.isArray(team.scores) && team.scores.length <= 20
      && team.scores.every(value => value === null || isInt(value, 0, 999)))
    && Array.isArray(info.names) && info.names.length === 2 && info.names.every(value => isText(value, 100))
    && Array.isArray(info.teamImages) && info.teamImages.length === 2 && info.teamImages.every(isImage)
    && isImage(info.tournamentImage)
    && ['showTeamImages', 'showTournamentImage'].every(key => info[key] === undefined || typeof info[key] === 'boolean')
    && ['tournament', 'match', 'condition', 'ticker'].every(key => isText(info[key], 150))
    && isInt(info.visibleSets, 0, 20) && isInt(info.nameWidth, 120, 500));
}
