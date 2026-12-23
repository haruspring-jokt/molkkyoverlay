import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'bulma/css/bulma.min.css';
import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/700.css';
import { getTickers, MAX_FAULTS, MAX_SETS, MAX_TICKER_INTERVAL, normalizeTickerInterval, resetInfo, resetScore, resizeTeams, stepTickerInterval } from '../shared/state.js';
import { edgeColors } from './image-colors.js';
import { getOutputVisibility } from './output.js';
import './style.css';

const teamAssets = import.meta.glob('../asset/team/*.{png,jpg,jpeg,webp,gif}', { eager: true, query: '?url', import: 'default' });
const tournamentAssets = import.meta.glob('../asset/tournament/*.{png,jpg,jpeg,webp,gif}', { eager: true, query: '?url', import: 'default' });
const isOutput = window.location.pathname.replace(/\/$/, '') === '/output';
const outputVisibility = isOutput ? getOutputVisibility(location.search) : null;
const panelToken = isOutput ? null : new URLSearchParams(location.search).get('token');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const FAULT_WIDTH = 28.8;

async function request(path, options) {
  const headers = new Headers(options?.headers);
  if (!isOutput && options?.method && options.method !== 'GET') headers.set('X-Panel-Token', panelToken ?? '');
  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    const error = new Error(`通信エラー (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function useRoom() {
  const [room, setRoom] = useState(null);
  const [state, setState] = useState(null);
  const [status, setStatus] = useState('接続中…');
  const [missingRoom, setMissingRoom] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const stateRef = useRef(null);
  const revision = useRef(0);
  const saved = useRef(0);

  useEffect(() => {
    let active = true;
    async function connect() {
      let lookingUpRoom = false;
      try {
        let id, key;
        if (isOutput) {
          id = new URLSearchParams(location.search).get('room');
          if (!id) throw new Error('表示用URLにルームIDがありません');
        } else {
          const hash = location.hash.slice(1);
          const stored = hash || localStorage.getItem('molkky-room');
          if (stored) {
            [id, key] = stored.split('.');
            if (!/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{64}$/.test(key ?? '')) {
              throw new Error('操作用URLが正しくありません');
            }
          } else {
            ({ id, key } = await request('/api/rooms', { method: 'POST' }));
          }
        }
        lookingUpRoom = true;
        const data = await request(`/api/rooms/${id}`);
        if (!active) return;
        if (!isOutput) {
          localStorage.setItem('molkky-room', `${id}.${key}`);
          history.replaceState(null, '', `/${location.search}#${id}.${key}`);
        }
        stateRef.current = data.state;
        setState(data.state);
        setRoom({ id, key });
        setStatus('同期済み');
      } catch (error) {
        if (active) {
          if (!isOutput && lookingUpRoom && error.status === 404) {
            setMissingRoom(true);
            setStatus('ルームが見つかりません。同期サーバーの再起動などで削除された可能性があります。');
          } else {
            setStatus(error.message);
          }
        }
      }
    }
    connect();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!room) return;
    let active = true;
    let timer;
    async function sync() {
      try {
        if (!isOutput && saved.current < revision.current) {
          const saving = revision.current;
          await request(`/api/rooms/${room.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'X-Edit-Key': room.key },
            body: JSON.stringify(stateRef.current),
          });
          saved.current = saving;
        } else {
          const data = await request(`/api/rooms/${room.id}`);
          if (active && saved.current === revision.current) {
            stateRef.current = data.state;
            setState(data.state);
          }
        }
        if (active) setStatus(saved.current < revision.current ? '保存中…' : '同期済み');
      } catch (error) {
        if (active) setStatus(`${error.message} — 再接続中`);
      } finally {
        if (active) timer = setTimeout(sync, 1200);
      }
    }
    timer = setTimeout(sync, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [room]);

  function update(transform) {
    const next = transform(stateRef.current);
    stateRef.current = next;
    revision.current += 1;
    setState(next);
    setStatus('保存中…');
  }
  function createNewRoom() {
    try {
      localStorage.removeItem('molkky-room');
      history.replaceState(null, '', `/${location.search}`);
      setMissingRoom(false);
      setStatus('接続中…');
      setAttempt(value => value + 1);
    } catch (error) {
      setStatus(`新しいルームを準備できません: ${error.message}`);
    }
  }
  return { room, state, status, update, missingRoom, createNewRoom };
}

function FitName({ name }) {
  const container = useRef(null);
  const text = useRef(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const measure = () => {
      if (container.current && text.current) {
        const style = getComputedStyle(container.current);
        const available = container.current.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        setScale(Math.min(1, available / (text.current.scrollWidth || 1)));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container.current);
    document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, [name]);
  return <div className="team-name" ref={container}><span ref={text} style={{ transform: `scaleX(${scale})` }}>{name || '\u00a0'}</span></div>;
}

function AnimatedValue({ value }) {
  const text = value ?? '';
  const previous = useRef(text);
  const [display, setDisplay] = useState({ previous: null, sequence: 0 });
  useLayoutEffect(() => {
    if (previous.current === text) return;
    const old = previous.current;
    previous.current = text;
    setDisplay(current => ({ previous: old, sequence: current.sequence + 1 }));
    const timer = setTimeout(() => setDisplay(current => ({ ...current, previous: null })), 500);
    return () => clearTimeout(timer);
  }, [text]);
  return <span className="animated-value">
    {display.previous !== null && <span key={`old-${display.sequence}`} className="animated-value-old" aria-hidden="true">{display.previous}</span>}
    <span key={`new-${display.sequence}`} className={display.previous !== null ? 'animated-value-new' : ''}>{text}</span>
  </span>;
}

function TournamentImage({ src, fillEdges }) {
  const image = useRef(null);
  const [colors, setColors] = useState(null);
  function sampleEdges(element) {
    if (!fillEdges || !element.naturalWidth || !element.naturalHeight) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 120;
      canvas.height = 120;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas context unavailable');
      context.drawImage(element, 0, 0, canvas.width, canvas.height);
      setColors({ src, value: edgeColors(context.getImageData(0, 0, canvas.width, canvas.height)) });
    } catch (error) {
      console.error('大会画像の背景色を取得できませんでした。', error);
      setColors(null);
    }
  }
  useEffect(() => {
    if (fillEdges && image.current?.complete) sampleEdges(image.current);
  }, [src, fillEdges]);
  const edges = fillEdges && colors?.src === src ? colors.value : null;
  return <div className="tournament-image" style={edges ? { '--tournament-top': edges.top, '--tournament-bottom': edges.bottom } : undefined}>
    <img ref={image} src={src} alt="" onLoad={event => sampleEdges(event.currentTarget)} onError={() => console.error('大会画像を読み込めませんでした。')} />
  </div>;
}

function Scoreboard({ data, boardRef }) {
  const { score, info } = data;
  const hasTeamImages = info.showTeamImages !== false && info.teamImages.some(Boolean);
  const hasTournamentImage = info.showTournamentImage !== false && Boolean(info.tournamentImage);
  const compactOutput = isOutput && score.teams.length >= 3;
  // Match the fixed CSS cell widths and leave 50px margins on a 1920px canvas.
  const availableScoreWidth = 1820 - info.nameWidth - 26 - FAULT_WIDTH - 72
    - (hasTeamImages ? (compactOutput ? 48 : 60) : 0) - (hasTournamentImage ? 120 : 0);
  const scoreWidth = info.visibleSets ? Math.min(60, Math.floor(availableScoreWidth / info.visibleSets)) : 60;
  return (
    <div className="scoreboard" ref={boardRef} style={{ '--name-width': `${info.nameWidth}px`, '--score-width': `${scoreWidth}px`, '--fault-width': `${FAULT_WIDTH}px` }}>
      <div className="board-heading">{info.tournament || '\u00a0'}</div>
      <div className="board-body">
        {hasTournamentImage && <TournamentImage src={info.tournamentImage} fillEdges={score.teams.length >= 3} />}
        <div className="teams">
          {score.teams.map((team, index) => (
            <div className={`team-row team-row-${index + 1}${team.fault === MAX_FAULTS ? ' disqualified' : ''}`} key={index}>
              {hasTeamImages && <div className="team-image">{info.teamImages[index] && <img src={info.teamImages[index]} alt="" />}</div>}
              <FitName name={info.names[index]} />
              <div className={`break-cell ${score.breakTeam === index ? 'active' : ''}`}>{score.breakTeam === index ? 'B' : ''}</div>
              <div className={`fault-cell fault-${team.fault}`}>{Array.from({ length: team.fault }, (_, i) => <span key={i}>×</span>)}</div>
              <div className="set-cell"><AnimatedValue value={team.sets} /></div>
              <div className="scores">{Array.from({ length: info.visibleSets }, (_, i) => {
                const value = team.scores[i];
                return <div className={`score-cell ${value === 50 ? 'winner' : ''} ${value >= 100 ? 'three-digits' : ''} ${scoreWidth < 56 ? 'compact' : ''} ${scoreWidth < 45 ? 'tight' : ''}`} key={i}><AnimatedValue value={value} /></div>;
              })}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="board-footer"><span>{info.match}</span><span>{info.condition}</span></div>
    </div>
  );
}

function Preview({ data }) {
  const viewport = useRef(null);
  const board = useRef(null);
  const [size, setSize] = useState({ width: 900, height: 160, scale: 1 });
  useLayoutEffect(() => {
    const measure = () => {
      if (!viewport.current || !board.current) return;
      const width = board.current.offsetWidth;
      const height = board.current.offsetHeight;
      setSize({ width, height, scale: Math.min(1, viewport.current.clientWidth / width) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport.current);
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);
  return <div className="preview-viewport" ref={viewport} style={{ height: size.height * size.scale }}>
    <div style={{ width: size.width, transform: `scale(${size.scale})`, transformOrigin: 'top left' }}><Scoreboard data={data} boardRef={board} /></div>
  </div>;
}

function StepButton({ label, disabled, onStep, repeat, children }) {
  const timer = useRef(null);
  const latestStep = useRef(onStep);
  latestStep.current = onStep;
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => {
    if (disabled) stop();
    return stop;
  }, [disabled]);
  function start(event) {
    if (event.button !== 0 || disabled) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    latestStep.current();
    if (repeat) {
      const startTime = performance.now();
      const tick = () => {
        latestStep.current();
        const elapsed = performance.now() - startTime;
        timer.current = setTimeout(tick, Math.max(45, 180 - (elapsed - 400) * 0.07));
      };
      timer.current = setTimeout(tick, 400);
    }
  }
  return <button className="button step-button" type="button" aria-label={label} disabled={disabled}
    onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
    onClick={event => { if (event.detail === 0) latestStep.current(); }}>{children}</button>;
}

function Stepper({ label, value, min, max, onChange, reset, step = 1, repeat = false }) {
  return <div className="stepper-row">
    <span className="field-label-text">{label}</span>
    <div className="stepper">
      {reset && <button className="button reset-small" type="button" onClick={reset} aria-label={`${label}を空欄にする`} title="空欄にする">↺</button>}
      <StepButton label={`${label}を減らす`} onStep={() => onChange(clamp((value ?? 0) - step, min, max))} disabled={value !== null && value <= min} repeat={repeat}>−</StepButton>
      <input className="input step-value" aria-label={label} type="number" min={min} max={max} value={value ?? ''} onChange={event => {
        const raw = event.target.value;
        if (raw !== '') onChange(clamp(Math.trunc(Number(raw)), min, max));
        else if (reset) onChange(null);
      }} />
      <StepButton label={`${label}を増やす`} onStep={() => onChange(clamp(value === null ? 0 : value + step, min, max))} disabled={value !== null && value >= max} repeat={repeat}>＋</StepButton>
    </div>
  </div>;
}

function TickerInterval({ value, onChange }) {
  const [draft, setDraft] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(String(value));
  }, [value]);
  const inputValue = () => draft !== '' && Number.isFinite(Number(draft)) ? Number(draft) : value;
  function commit(next) {
    setDraft(String(next));
    if (next !== value) onChange(next);
  }
  return <div className="stepper-row">
    <span className="field-label-text">表示間隔（秒）</span>
    <div className="stepper">
      <StepButton label="表示間隔（秒）を減らす" onStep={() => commit(stepTickerInterval(inputValue(), -1))} disabled={inputValue() <= 1}>−</StepButton>
      <input className="input step-value" aria-label="表示間隔（秒）" type="number" min={1} max={MAX_TICKER_INTERVAL} value={draft}
        onFocus={() => { editing.current = true; }} onChange={event => setDraft(event.target.value)}
        onBlur={() => { editing.current = false; commit(normalizeTickerInterval(inputValue())); }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      <StepButton label="表示間隔（秒）を増やす" onStep={() => commit(stepTickerInterval(inputValue(), 1))} disabled={inputValue() >= Math.floor(MAX_TICKER_INTERVAL / 10) * 10}>＋</StepButton>
    </div>
  </div>;
}

function ImagePicker({ label, accessibleLabel = label, showLabel = true, value, assets, onChange, onError }) {
  const fileRef = useRef(null);
  const dialogRef = useRef(null);
  const images = Object.entries(assets).map(([path, url]) => ({ name: path.split('/').pop(), url }));
  if (value.startsWith('data:image/')) images.unshift({ name: 'アップロード画像', url: value });
  function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 180000) {
      onError('画像は PNG / JPEG / WebP / GIF の180KB以下にしてください。');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { onChange(reader.result); onError(''); };
    reader.onerror = () => onError('画像を読み込めませんでした。');
    reader.readAsDataURL(file);
    event.target.value = '';
  }
  return <div className="field image-picker">
    {showLabel && <span className="label">{label}</span>}
    {value && <div className="image-preview"><img src={value} alt={`${accessibleLabel}のプレビュー`} /></div>}
    <div className="image-actions">
      <button className="button is-small image-select-button" type="button" aria-label={`${accessibleLabel}を選択`} onClick={() => dialogRef.current.showModal()}>画像を選択</button>
      <button className="button is-small" type="button" aria-label={`${accessibleLabel}をアップロード`} onClick={() => fileRef.current.click()}>アップロード</button>
      <button className="button is-small" type="button" aria-label={`${accessibleLabel}を削除`} onClick={() => onChange('')} disabled={!value}>削除</button>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} />
    </div>
    <dialog ref={dialogRef} className="image-dialog" aria-label={`${accessibleLabel}を選択`} onClick={event => {
      if (event.target === event.currentTarget) dialogRef.current.close();
    }} onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dialogRef.current.close();
      }
    }}>
      <div className="image-dialog-heading">
        <h3>{accessibleLabel}を選択</h3>
        <button className="button is-small" type="button" aria-label="画像選択を閉じる" onClick={() => dialogRef.current.close()}>×</button>
      </div>
      <div className="image-grid">
        {images.map(({ name, url }) => <button className="image-option" type="button" key={url} aria-label={`${name}を選択`} aria-pressed={value === url} title={name} onClick={() => {
          dialogRef.current.close();
          onChange(url);
        }}>
          <span className="image-thumbnail"><img src={url} alt="" /></span>
          <span className="image-filename">{name}</span>
        </button>)}
      </div>
    </dialog>
  </div>;
}

function TextField({ label, accessibleLabel = label, maxLength = 150, inline = false, value, onChange }) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  const dirty = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  return <div className={`field${inline ? ' inline-text-field' : ''}`}><label className="label">{label}<input className="input" aria-label={accessibleLabel} type="text" maxLength={maxLength} value={draft} onFocus={() => { editing.current = true; dirty.current = false; }} onChange={event => { dirty.current = true; setDraft(event.target.value); }} onBlur={() => {
    editing.current = false;
    if (dirty.current && draft !== value) onChange(draft);
    else setDraft(value);
    dirty.current = false;
  }} /></label></div>;
}

function ImageVisibility({ label, visible, onChange }) {
  return <div className="image-visibility">
    <span className="field-label-text">{label}</span>
    <button className={`button is-small ${visible ? 'is-visible' : ''}`} type="button" aria-label={`${label}の表示`} aria-pressed={visible} onClick={() => onChange(!visible)}>
      {visible ? '表示中' : '非表示'}
    </button>
  </div>;
}

function ControlPanel({ data, room, status, update }) {
  const [error, setError] = useState('');
  const [pendingScores, setPendingScores] = useState(() => new Map());
  const scoreTimers = useRef(new Map());
  useEffect(() => () => {
    for (const timer of scoreTimers.current.values()) clearTimeout(timer);
    scoreTimers.current.clear();
  }, []);
  const { score, info } = data;
  const setScore = patch => update(old => ({ ...old, score: { ...old.score, ...patch } }));
  const setInfo = patch => update(old => ({ ...old, info: { ...old.info, ...patch } }));
  const setTeam = (index, patch) => update(old => ({
    ...old,
    score: { ...old.score, teams: old.score.teams.map((team, i) => i === index ? { ...team, ...patch } : team) },
  }));
  const setTeamValue = (key, index, value) => update(old => ({
    ...old,
    info: { ...old.info, [key]: old.info[key].map((item, i) => i === index ? value : item) },
  }));
  const setTickers = transform => update(old => {
    const tickers = transform(getTickers(old.info));
    return { ...old, info: { ...old.info, tickers, ticker: tickers[0] ?? '' } };
  });
  function setDelayedScore(teamIndex, setIndex, value) {
    const key = `${teamIndex}:${setIndex}`;
    clearTimeout(scoreTimers.current.get(key));
    setPendingScores(old => new Map(old).set(key, value));
    scoreTimers.current.set(key, setTimeout(() => {
      scoreTimers.current.delete(key);
      update(old => ({
        ...old,
        score: { ...old.score, teams: old.score.teams.map((team, i) => {
          if (i !== teamIndex) return team;
          const scores = Array.from({ length: Math.max(team.scores.length, setIndex + 1) }, (_, n) => team.scores[n] ?? null);
          scores[setIndex] = value;
          return { ...team, scores };
        }) },
      }));
      setPendingScores(old => {
        const next = new Map(old);
        next.delete(key);
        return next;
      });
    }, 300));
  }
  function resetAllScores() {
    for (const timer of scoreTimers.current.values()) clearTimeout(timer);
    scoreTimers.current.clear();
    setPendingScores(new Map());
    update(old => ({ ...old, score: resetScore(old.info.teamCount ?? old.info.names.length) }));
  }
  function changeTeamCount(teamCount) {
    for (const [key, timer] of scoreTimers.current) {
      if (Number(key.slice(0, key.indexOf(':'))) >= teamCount) {
        clearTimeout(timer);
        scoreTimers.current.delete(key);
      }
    }
    setPendingScores(current => new Map([...current].filter(([key]) => Number(key.slice(0, key.indexOf(':'))) < teamCount)));
    update(old => resizeTeams(old, teamCount));
  }
  const outputUrl = `${location.origin}/output?room=${room.id}`;
  const scoreOutputUrl = `${outputUrl}&view=score`;
  const tickerOutputUrl = `${outputUrl}&view=ticker`;
  const controlUrl = `${location.origin}/${location.search}#${room.id}.${room.key}`;
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">M</span><div><strong>MÖLKKY <em>SCORE</em></strong><small>STREAM OVERLAY CONTROL</small></div></div><span className="live-badge"><i /> LIVE</span></header>
    <div className="sticky-preview">
      <div className="preview-heading"><div><span className="eyebrow">LIVE PREVIEW</span><span className="preview-title"></span></div><span className="sync-status"><i /> {pendingScores.size && status === '同期済み' ? '得点の反映待ち…' : status}</span></div>
      <div className="preview-background"><Preview data={data} /></div>
    </div>
    <main className="panel-content">
      <section className="control-card">
        <div className="card-title"><div><span className="section-number">01</span><h2>得点操作</h2></div><button className="reset-link" type="button" onClick={resetAllScores}>↺ リセット</button></div>
        <div className="score-controls">
          <Stepper label="現在セット" value={score.currentSet} min={1} max={MAX_SETS} onChange={currentSet => setScore({ currentSet })} />
          <div className="break-select">
            <span className="field-label-text">ブレーク</span>
            <div className="segmented">{score.teams.map((_, i) => <button key={i} type="button" aria-label={`チーム${i + 1}を先攻にする`} aria-pressed={score.breakTeam === i} className={score.breakTeam === i ? 'selected' : ''} onClick={() => setScore({ breakTeam: i })}>{i + 1}</button>)}</div>
          </div>
        </div>
        {score.teams.map((team, index) => <div className="team-control" key={index}>
          <div className="team-control-title"><span className={`team-dot team-dot-${index + 1}`} /> TEAM <span>{info.names[index]}</span></div>
          <div className="team-stats">
            <Stepper label="セット" value={team.sets} min={0} max={99} repeat onChange={sets => setTeam(index, { sets })} />
            <Stepper label="フォルト" value={team.fault} min={0} max={MAX_FAULTS} onChange={fault => setTeam(index, { fault })} />
            <Stepper label={`得点(${score.currentSet})`} value={pendingScores.has(`${index}:${score.currentSet - 1}`) ? pendingScores.get(`${index}:${score.currentSet - 1}`) : team.scores[score.currentSet - 1] ?? null} min={0} max={999} repeat onChange={value => setDelayedScore(index, score.currentSet - 1, value)} reset={() => setDelayedScore(index, score.currentSet - 1, null)} />
          </div>
        </div>)}
      </section>
      <section className="control-card">
        <div className="card-title"><div><span className="section-number">02</span><h2>対戦情報</h2><div className="select is-small team-count-select"><select aria-label="チーム数" value={info.teamCount ?? info.names.length} onChange={event => changeTeamCount(Number(event.target.value))}>{[2, 3, 4].map(count => <option key={count} value={count}>{count}チーム</option>)}</select></div></div><button className="reset-link" type="button" onClick={() => update(old => ({ ...old, info: resetInfo(old.info) }))}>↺ リセット</button></div>
        <ImageVisibility label="チーム画像" visible={info.showTeamImages !== false} onChange={showTeamImages => setInfo({ showTeamImages })} />
        {info.names.map((_, index) => <div className="info-team" key={index}>
          <div className="team-control-title"><span className={`team-dot team-dot-${index + 1}`} /> TEAM</div>
          <TextField label="名前" accessibleLabel={`チーム${index + 1}名前`} maxLength={100} inline value={info.names[index]} onChange={value => setTeamValue('names', index, value)} />
          <ImagePicker label="画像" accessibleLabel={`チーム${index + 1}画像`} value={info.teamImages[index]} assets={teamAssets} onChange={value => setTeamValue('teamImages', index, value)} onError={setError} />
        </div>)}
        <TextField label="大会名" inline value={info.tournament} onChange={tournament => setInfo({ tournament })} />
        <TextField label="試合名" inline value={info.match} onChange={match => setInfo({ match })} />
        <TextField label="勝利条件" inline value={info.condition} onChange={condition => setInfo({ condition })} />
        <Stepper label="表示セット数" value={info.visibleSets} min={0} max={MAX_SETS} onChange={visibleSets => setInfo({ visibleSets })} />
        <ImageVisibility label="大会画像" visible={info.showTournamentImage !== false} onChange={showTournamentImage => setInfo({ showTournamentImage })} />
        <ImagePicker label="大会画像" showLabel={false} value={info.tournamentImage} assets={tournamentAssets} onChange={tournamentImage => setInfo({ tournamentImage })} onError={setError} />
        <Stepper label="チーム名の幅（px）" value={info.nameWidth} min={120} max={500} step={10} onChange={nameWidth => setInfo({ nameWidth })} />
        {error && <p className="error-message" role="alert">{error}</p>}
      </section>
      <section className="control-card">
        <div className="card-title"><div><span className="section-number">03</span><h2>右上テロップ</h2></div></div>
        <div className="ticker-fields">
          {getTickers(info).map((ticker, index) => <div className="ticker-field" key={index}>
            <TextField label="" accessibleLabel={`右上テロップ ${index + 1}`} value={ticker} onChange={value => setTickers(items => items.map((item, i) => i === index ? value : item))} />
            <button className="button ticker-button" type="button" aria-label={`右上テロップ ${index + 1}を削除`} onClick={() => setTickers(items => items.filter((_, i) => i !== index))}>−</button>
          </div>)}
          <button className="button ticker-button" type="button" aria-label="右上テロップを追加" onClick={() => setTickers(items => [...items, ''])}>＋</button>
          <TickerInterval value={info.tickerInterval ?? 60} onChange={tickerInterval => setInfo({ tickerInterval })} />
        </div>
      </section>
      <section className="control-card link-card">
        <div className="card-title"><div><span className="section-number">04</span><h2>配信に表示</h2></div></div>
        <p>配信ソフトのブラウザソースに設定してください。</p>
        <label className="label">スコア表示用 URL<input className="input" readOnly value={scoreOutputUrl} onFocus={event => event.target.select()} /></label>
        <a className="button open-output" href={scoreOutputUrl} target="_blank" rel="noreferrer">スコアのアウトプットを開く ↗</a>
        <label className="label output-url">テロップ表示用 URL<input className="input" readOnly value={tickerOutputUrl} onFocus={event => event.target.select()} /></label>
        <a className="button open-output" href={tickerOutputUrl} target="_blank" rel="noreferrer">テロップのアウトプットを開く ↗</a>
        <label className="label control-url">操作用 URL <small>※編集権限が含まれます。他人に共有しないでください。</small><input className="input" readOnly value={controlUrl} onFocus={event => event.target.select()} /></label>
      </section>
      <footer>MADE FOR MÖLKKY STREAMS <span>●</span> SCORE OVERLAY</footer>
    </main>
  </div>;
}

function Ticker({ info }) {
  const texts = getTickers(info).filter(text => text.trim());
  const textKey = JSON.stringify(texts);
  const interval = info.tickerInterval ?? 60;
  const [display, setDisplay] = useState({ index: 0, previous: null, sequence: 0 });

  useEffect(() => {
    const items = JSON.parse(textKey);
    setDisplay({ index: 0, previous: null, sequence: 0 });
    if (items.length < 2) return;
    let cleanup;
    const timer = setInterval(() => {
      setDisplay(current => ({
        index: (current.index + 1) % items.length,
        previous: items[current.index % items.length],
        sequence: current.sequence + 1,
      }));
      cleanup = setTimeout(() => setDisplay(current => ({ ...current, previous: null })), 500);
    }, interval * 1000);
    return () => { clearInterval(timer); clearTimeout(cleanup); };
  }, [textKey, interval]);

  if (!texts.length) return null;
  return <div className="ticker">
    {display.previous !== null && <span key={`old-${display.sequence}`} className="ticker-old">{display.previous}</span>}
    <span key={`new-${display.sequence}`} className={display.previous !== null ? 'ticker-new' : ''}>{texts[display.index % texts.length]}</span>
  </div>;
}

function App() {
  const { room, state, status, update, missingRoom, createNewRoom } = useRoom();
  if (isOutput && !outputVisibility) return <div className="output-error" role="alert">表示用URLの種類が正しくありません。</div>;
  if (!state || !room) return <div className={isOutput ? 'output-error' : 'loading'} role="status">
    <p>{status}</p>
    {missingRoom && <button className="button open-output" type="button" onClick={createNewRoom}>新しいルームを作成</button>}
  </div>;
  if (isOutput) return <div className="output-canvas">
    {status !== '同期済み' && <div className="output-error" role="alert">{status}</div>}
    {outputVisibility.ticker && <Ticker info={state.info} />}
    {outputVisibility.score && <div className="output-board"><Scoreboard data={state} /></div>}
  </div>;
  return <ControlPanel data={state} room={room} status={status} update={update} />;
}

createRoot(document.getElementById('root')).render(<App />);
