/**
 * StrawberryGame — played on the maintenance screen while visitors wait.
 * Strawberries fall several at a time and only one is the right one: the jewel shown at the top.
 * The rose-gold coupe follows the finger, the mouse or the arrow keys. Catching a wrong one, or letting
 * the right one go, costs a life (one per row at most); three and it is over. The rows get fast quickly up to
 * about ten points, an average round, then only slowly: a very good player can pass a hundred.
 * Every ten points give a lost life back.
 * The player's own best stays on this device; the highest score of all players is kept by the server
 * (the one thing it still answers while closed). Without a connection the game works all the same.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import boutiqueService from '../services/api/boutique.service';
import './strawberry-game.css';

const IMG = `${process.env.PUBLIC_URL}/assets/img/fraise/`;
const BEST = 'sl-berry-best';
const FRAMES = 24, LIVES = 3, GIFT = 10;
type Kind = 'ruby' | 'rose' | 'gold';
const KINDS: Kind[] = ['ruby', 'rose', 'gold'];
const GLINT: Record<Kind, string> = { ruby: '#B5122F', rose: '#F2889C', gold: '#E9B25E' };
interface Item { k: Kind; good: boolean; x: number; y: number; a: number; w: number; f: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; c: string }
interface Note { x: number; y: number; t: number; s: string }

/** Seconds a row takes to cross the screen: 1.75 at first, about 0.95 at ten points, 0.66 at a hundred. */
const fall = (pts: number) => Math.max(0.6, 0.72 + 1.03 * 0.86 ** pts - 0.0006 * pts);

const readBest = () => { try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; } };
const load = (f: string) => { const i = new Image(); i.src = `${IMG}${f}.webp`; return i; };
const pick = (not?: Kind): Kind => { const l = KINDS.filter((k) => k !== not); return l[Math.floor(Math.random() * l.length)]; };

const StrawberryGame: React.FC<{ onExit: () => void; record: number; onRecord: (n: number) => void }> = ({ onExit, record, onRecord }) => {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), cup = useRef<HTMLImageElement>(null);
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [order, setOrder] = useState<{ k: Kind; n: number }>({ k: 'ruby', n: 0 });
  const [over, setOver] = useState(false);
  const [best, setBest] = useState(readBest);
  const [hint, setHint] = useState(true);
  const [top, setTop] = useState(false); // this round set the highest score of all players
  const again = useCallback(() => { setScore(0); setLives(LIVES); setOver(false); setTop(false); setRound((r) => r + 1); }, []);

  useEffect(() => {
    const el = box.current, cv = canvas.current, g = cv?.getContext('2d'), pot = cup.current;
    if (!el || !cv || !g || !pot) return undefined;
    const art = { ruby: load('ruby-turn'), rose: load('rose-turn'), gold: load('gold-turn') };
    KINDS.forEach(load); // the order at the top must never appear late
    let W = 0, H = 0, size = 0, cupW = 0;
    const fit = () => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      size = Math.max(50, Math.min(82, W * 0.135)); cupW = Math.max(104, Math.min(176, W * 0.28)); pot.style.width = `${cupW}px`;
    };
    fit(); window.addEventListener('resize', fit);

    let ticket: Promise<string | null> | null = boutiqueService.gameStart().then((s) => { onRecord(s.best); return s.ticket; }).catch(() => null);
    const send = () => { // once per round, also when the player leaves in the middle of it
      const mine = ticket; ticket = null; if (!mine || pts < 1) return;
      const total = pts;
      mine.then((id) => (id ? boutiqueService.gameFinish(id, total) : null)).then((r) => { if (r) { onRecord(r.best); setTop(r.top); } }).catch(() => undefined);
    };
    const first = round === 0;
    let x = W / 2, aim = x, key = 0, pts = 0, left = LIVES, time = 0, bump = 0, shake = 0, raf = 0, last = performance.now(), done = false;
    let row: Item[] = [], want: Kind = pick(), n = 1, wait = first ? 3.6 : 1.3, spent = false, speed = 0, sway = 0, phase = 0;
    const drops: Drop[] = [], notes: Note[] = [];
    setOrder({ k: want, n });
    const splash = (px: number, py: number, many: number, c: string) => {
      for (let i = 0; i < many; i++) drops.push({ x: px, y: py, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 240, r: 2 + Math.random() * 5, t: 0, c });
    };
    const end = () => {
      done = true; setOver(true); setHint(false); send();
      setBest((b) => { const m = Math.max(b, pts); try { localStorage.setItem(BEST, String(m)); } catch { /* private mode */ } return m; });
    };
    const lose = () => {
      if (spent || done) return; // one life per row, even for a wrong catch and a miss together
      spent = true; shake = 1; left -= 1; setLives(left); if (left <= 0) end();
    };
    const launch = () => {
      const most = W < 560 ? 4 : W < 900 ? 5 : 6, many = Math.min(most, 3 + Math.floor(pts / 3));
      const wide = Math.min(W - size * 1.3, many * 230), gap = wide / (many - 1), from = (W - wide) / 2, lucky = Math.floor(Math.random() * many);
      speed = H / fall(pts); phase = Math.random() * 6.28; spent = false;
      sway = pts < 4 ? 0 : Math.min(gap * 0.34, 46); // the whole row swings, so the gaps stay fair
      row = Array.from({ length: many }, (_, i) => ({
        k: i === lucky ? want : pick(want), good: i === lucky, x: from + gap * i, y: -size * (0.7 + Math.random() * 1.9), a: Math.random() * 0.6 - 0.3, w: (Math.random() - 0.5) * 1.6, f: Math.random() * FRAMES,
      }));
    };
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); aim = ((e.clientX - r.left) / r.width) * W; };
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') key = -1; else if (e.key === 'ArrowRight') key = 1; else if (e.key === 'Escape') onExit(); else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if ((e.key === 'ArrowLeft' && key < 0) || (e.key === 'ArrowRight' && key > 0)) key = 0; };
    el.addEventListener('pointermove', move); el.addEventListener('pointerdown', move);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
      if (key) aim = x + key * W * 0.16;
      aim = Math.max(cupW * 0.3, Math.min(W - cupW * 0.3, aim));
      x += (aim - x) * Math.min(1, dt * 16); bump = Math.max(0, bump - dt * 5); shake = Math.max(0, shake - dt * 2.4);
      const rim = H - cupW * 0.62 - 14; // where the coulis sits inside the coupe

      if (!row.length && !done) { wait -= dt; if (wait <= 0) launch(); }

      g.clearRect(0, 0, W, H);
      for (let i = row.length - 1; i >= 0; i--) {
        const o = row[i], was = o.y; o.y += speed * dt; o.a += o.w * dt; o.f += dt * 14;
        const ox = o.x + Math.sin(time * 3.4 + phase) * sway;
        if (!done && was < rim && o.y >= rim && Math.abs(ox - x) < cupW * 0.34) {
          row.splice(i, 1); bump = 1; splash(ox, rim, o.good ? 16 : 8, GLINT[o.k]);
          if (!o.good) { notes.push({ x: ox, y: rim - 26, t: 0, s: '×' }); lose(); }
          else if (!spent) { spent = true; pts += 1; setScore(pts); notes.push({ x: ox, y: rim - 26, t: 0, s: '+1' }); if (pts % GIFT === 0 && left < LIVES) { left += 1; setLives(left); } }
          continue;
        }
        if (o.y > H - size * 0.3) { row.splice(i, 1); splash(ox, H - 8, o.good ? 14 : 5, GLINT[o.k]); if (o.good) lose(); continue; }
        const im = art[o.k]; if (!im.complete || !im.naturalWidth) continue;
        const c = im.naturalWidth / FRAMES, h = (size * im.naturalHeight) / c;
        g.save(); g.translate(ox, o.y); g.rotate(o.a); g.globalAlpha = done ? 0.35 : 1;
        g.drawImage(im, (Math.floor(o.f) % FRAMES) * c, 0, c, im.naturalHeight, -size / 2, -h / 2, size, h);
        g.restore();
      }
      // the row has passed: show the next order, then let it fall
      if (speed && !row.length && !done && wait <= 0) { want = pick(Math.random() < 0.7 ? want : undefined); n += 1; setOrder({ k: want, n }); wait = Math.max(0.3, 0.62 - pts * 0.035); }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]; d.t += dt; d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.t > 0.8) { drops.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, (0.8 - d.t) * 3); g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,246,238,.85)'; g.beginPath(); g.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.28, 0, 7); g.fill();
      }
      g.fillStyle = '#8E0B2A'; g.font = "italic 500 44px 'EB Garamond', Georgia, serif"; g.textAlign = 'center';
      for (let i = notes.length - 1; i >= 0; i--) {
        const q = notes[i]; q.t += dt; if (q.t > 0.8) { notes.splice(i, 1); continue; }
        g.globalAlpha = 1 - q.t / 0.8; g.fillText(q.s, q.x, q.y - q.t * 70);
      }
      g.globalAlpha = 1;
      pot.style.transform = `translateX(${x - cupW / 2 + Math.sin(shake * 26) * shake * 12}px) rotate(${Math.max(-9, Math.min(9, (aim - x) * 0.05))}deg) scale(${1 + bump * 0.05}, ${1 - bump * 0.06})`;
      if (!done || row.length || drops.length || notes.length) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const h = window.setTimeout(() => setHint(false), 4200);
    return () => {
      send(); cancelAnimationFrame(raf); window.clearTimeout(h); window.removeEventListener('resize', fit);
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
    };
  }, [round, onExit, onRecord]);

  return (
    <div className={`sl-bg${over ? ' is-over' : ''}`} ref={box}>
      <canvas ref={canvas} className="sl-bg__field" aria-hidden="true" />
      <img ref={cup} className="sl-bg__pan" src={`${IMG}coupe.webp`} alt="" draggable={false} />
      <div className="sl-bg__hud">
        <div className="sl-bg__tally">
          <span className="sl-bg__score"><b>{score}</b></span>
          <span className="sl-bg__lives" role="img" aria-label={t('berryGame.lives', '{{n}} lives left', { n: lives })}>
            {Array.from({ length: LIVES }, (_, i) => <i key={i} className={i < lives ? '' : 'is-lost'} />)}
          </span>
          {record > 0 && <span className="sl-bg__record">{t('berryGame.record', 'Highest score')} {Math.max(record, score)}</span>}
        </div>
        <div className="sl-bg__order" key={`${round}-${order.n}`}>
          <img src={`${IMG}${order.k}.webp`} alt="" data-kind={order.k} />
        </div>
        <button type="button" className="sl-bg__close" onClick={onExit} aria-label={t('berryGame.exit', 'Leave the game')}>×</button>
      </div>
      {hint && !over && <p className="sl-bg__hint">{t('berryGame.rule', 'Catch only the strawberry shown above. A wrong one, or a missed one, costs a life.')}</p>}
      {over && (
        <div className="sl-bg__over" role="alertdialog" aria-labelledby="sl-bg-over">
          <h2 id="sl-bg-over">{top ? t('berryGame.top', 'The new highest score!') : t('berryGame.over', 'So close!')}</h2>
          <p className="sl-bg__final">{score}</p>
          <dl className="sl-bg__bests">
            <div><dt>{t('berryGame.mine', 'Your best')}</dt><dd>{best}</dd></div>
            {record > 0 && <div><dt>{t('berryGame.record', 'Highest score')}</dt><dd>{Math.max(record, top ? score : 0)}</dd></div>}
          </dl>
          <p>{t('berryGame.result', 'Every 10 points give a life back.')}</p>
          <button type="button" className="sl-mnt__btn" onClick={again} autoFocus>{t('berryGame.again', 'Play again')}</button>
          <button type="button" className="sl-bg__link" onClick={onExit}>{t('berryGame.exit', 'Leave the game')}</button>
        </div>
      )}
    </div>
  );
};

export default StrawberryGame;
