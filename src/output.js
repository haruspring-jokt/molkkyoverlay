export function getOutputVisibility(search) {
  const view = new URLSearchParams(search).get('view');
  if (view === null) return { score: true, ticker: true };
  if (view === 'score') return { score: true, ticker: false };
  if (view === 'ticker') return { score: false, ticker: true };
  return null;
}
