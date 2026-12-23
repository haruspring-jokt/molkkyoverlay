export const MAX_SETS = 30;
export const MAX_FAULTS = 3;
export const MAX_TICKER_INTERVAL = 2147483;
export const getTickers = info => info.tickers ?? [info.ticker];

export const normalizeTickerInterval = value => value <= 1
  ? 1
  : Math.min(Math.floor(MAX_TICKER_INTERVAL / 10) * 10, Math.max(10, Math.round(value / 10) * 10));

export const stepTickerInterval = (value, direction) => {
  const bounded = Math.min(MAX_TICKER_INTERVAL, Math.max(1, value));
  return direction > 0
    ? Math.min(Math.floor(MAX_TICKER_INTERVAL / 10) * 10, Math.max(10, (Math.floor(bounded / 10) + 1) * 10))
    : Math.max(1, bounded <= 10 ? 1 : (Math.ceil(bounded / 10) - 1) * 10);
};

const createTeamScore = laterScore => ({ sets: 0, fault: 0, scores: [0, ...Array(MAX_SETS - 1).fill(laterScore)] });

const createScore = (laterScore, teamCount = 2) => ({
  currentSet: 1,
  breakTeam: 0,
  teams: Array.from({ length: teamCount }, () => createTeamScore(laterScore)),
});

export const resetScore = (teamCount = 2) => createScore(null, teamCount);
export const initialScore = () => createScore(0);

export const initialInfo = () => ({
  teamCount: 2,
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
  tickers: [''],
  tickerInterval: 60,
  nameWidth: 270,
});

export const initialState = () => ({ score: initialScore(), info: initialInfo() });

export const resetInfo = info => ({
  ...info,
  names: Array(info.teamCount ?? info.names.length).fill(''),
  showTeamImages: false,
  showTournamentImage: false,
});

export const resizeTeams = (state, teamCount) => {
  const names = Array.from({ length: teamCount }, (_, index) => state.info.names[index] ?? `チーム名${index + 1}`);
  const teamImages = Array.from({ length: teamCount }, (_, index) => state.info.teamImages[index] ?? '');
  const teams = Array.from({ length: teamCount }, (_, index) => state.score.teams[index] ?? createTeamScore(0));
  return {
    ...state,
    score: { ...state.score, breakTeam: state.score.breakTeam < teamCount ? state.score.breakTeam : 0, teams },
    info: { ...state.info, teamCount, names, teamImages },
  };
};

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isImage = value => isText(value, 245000) && (!value || /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value) || /^\/assets\/[^/?#]+$/.test(value) || /^\/asset\/(?:team|tournament)\/[^/?#]+\.(?:png|jpe?g|webp|gif)$/.test(value));

export function validState(state) {
  const { score, info } = state ?? {};
  const teamCount = info?.teamCount ?? info?.names?.length;
  return Boolean(score && info
    && isInt(teamCount, 2, 4)
    && isInt(score.currentSet, 1, MAX_SETS) && isInt(score.breakTeam, 0, teamCount - 1)
    && Array.isArray(score.teams) && score.teams.length === teamCount
    && score.teams.every(team => team && isInt(team.sets, 0, 99) && isInt(team.fault, 0, MAX_FAULTS)
      && Array.isArray(team.scores) && team.scores.length <= MAX_SETS
      && team.scores.every(value => value === null || isInt(value, 0, 999)))
    && Array.isArray(info.names) && info.names.length === teamCount && info.names.every(value => isText(value, 100))
    && Array.isArray(info.teamImages) && info.teamImages.length === teamCount && info.teamImages.every(isImage)
    && isImage(info.tournamentImage)
    && ['showTeamImages', 'showTournamentImage'].every(key => info[key] === undefined || typeof info[key] === 'boolean')
    && ['tournament', 'match', 'condition', 'ticker'].every(key => isText(info[key], 150))
    && (info.tickers === undefined || (Array.isArray(info.tickers) && info.tickers.every(value => isText(value, 150))))
    && (info.tickerInterval === undefined || isInt(info.tickerInterval, 1, MAX_TICKER_INTERVAL))
    && isInt(info.visibleSets, 0, MAX_SETS) && isInt(info.nameWidth, 120, 500));
}
