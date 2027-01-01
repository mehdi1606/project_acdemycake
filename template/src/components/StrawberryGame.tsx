/**
 * StrawberryGame — played on the maintenance screen while visitors wait.
 * Jewelled strawberries fall from the coulis; the rose-gold coupe follows the finger, the mouse or the arrow keys.
 * Ruby 1 point, rose 2, gold 3. Ten points fill a coupe. Three lost rubies end the round.
 * Runs entirely in the browser (the server is closed): the best score stays on this device.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './strawberry-game.css';

const IMG = `${process.env.PUBLIC_URL}/assets/img/fraise/`;
const BEST = 'sl-berry-best';
const FRAMES = 24, LIVES = 3, COUPE = 10;
type Kind = 'ruby' | 'rose' | 'gold';
const KINDS: Kind[] = ['ruby', 'rose', 'gold'];
const POINTS: Record<Kind, number> = { ruby: 1, rose: 2, gold: 3 };
interface Item { k: Kind; x: number; y: number; v: number; a: number; w: number; f: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; c: string }
interface Note { x: number; y: number; t: number; s: string }
const GLINT: Record<Kind, string> = { ruby: '#B5122F', rose: '#F2889C', gold: '#E9B25E' };

const readBest = () => { try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; } };
const load = (f: string) => { const i = new Image(); i.src = `${IMG}${f}.webp`; return i; };

const StrawberryGame: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pan = useRef<HTMLImageElement>(null);
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [over, setOver] = useState(false);
  const [best, setBest] = useState(readBest);
  const [hint, setHint] = useState(true);
  const again = useCallback(() => { setScore(0); setLives(LIVES); setOver(false); setHint(true); setRound((r) => r + 1); }, []);

  useEffect(() => {
    const el = box.current, cv = canvas.current, g = cv?.getContext('2d'), pot = pan.current;
    if (!el || !cv || !g || !pot) return undefined;
    const art = { ruby: load('ruby-turn'), rose: load('rose-turn'), gold: load('gold-turn') };
    let W = 0, H = 0, size = 0, panW = 0;
    const fit = () => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      size = Math.max(54, Math.min(82, W * 0.14)); panW = Math.max(138, Math.min(216, W * 0.36)); pot.style.width = `${panW}px`;
    };
    fit(); window.addEventListener('resize', fit);

    let x = W / 2, aim = x, key = 0, pts = 0, left = LIVES, next = 0.7, time = 0, bump = 0, raf = 0, last = performance.now(), done = false;
    const items: Item[] = [], drops: Drop[] = [], notes: Note[] = [];
    const splash = (px: number, py: number, n: number, c: string) => {
      for (let i = 0; i < n; i++) drops.push({ x: px, y: py, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 240, r: 2 + Math.random() * 5, t: 0, c });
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
      aim = Math.max(panW * 0.36, Math.min(W - panW * 0.36, aim));
      x += (aim - x) * Math.min(1, dt * 16); bump = Math.max(0, bump - dt * 5);
      const rim = H - panW * 0.62 - 14; // where the coulis sits inside the coupe

      next -= dt;
      if (next <= 0 && !done) {
        const q = Math.random(), k: Kind = time > 6 && q < 0.09 ? 'gold' : time > 6 && q < 0.22 ? 'rose' : 'ruby';
        // Always within reach of the previous fruit, so a good player never loses to bad luck.
        const from = items.length ? items[items.length - 1].x : x, reach = Math.min(W * 0.62, 520), m = size * 0.7;
        const nx = Math.max(m, Math.min(W - m, from + (Math.random() * 2 - 1) * reach));
        items.push({ k, x: nx, y: -size * 0.7, v: H * (0.3 + Math.min(0.42, pts * 0.005)) * (0.92 + Math.random() * 0.16), a: Math.random() * 0.6 - 0.3, w: (Math.random() - 0.5) * 1.4, f: Math.random() * FRAMES });
        next = Math.max(0.46, 1.15 - pts * 0.012);
      }

      g.clearRect(0, 0, W, H);
      for (let i = items.length - 1; i >= 0; i--) {
        const o = items[i], was = o.y; o.y += o.v * dt; o.a += o.w * dt; o.f += dt * 14;
        if (!done && was < rim && o.y >= rim && Math.abs(o.x - x) < panW * 0.42) {
          items.splice(i, 1); pts += POINTS[o.k]; setScore(pts); bump = 1; splash(o.x, rim, o.k === 'gold' ? 20 : 10, GLINT[o.k]);
          notes.push({ x: o.x, y: rim - 26, t: 0, s: `+${POINTS[o.k]}` }); continue;
        }
        if (o.y > H - size * 0.3) {
          items.splice(i, 1); splash(o.x, H - 8, 12, GLINT[o.k]);
          if (o.k === 'ruby' && !done) {
            left -= 1; setLives(left);
            if (left <= 0) {
              done = true; setOver(true);
              setBest((b) => { const n = Math.max(b, pts); try { localStorage.setItem(BEST, String(n)); } catch { /* private mode */ } return n; });
            }
          }
          continue;
        }
        const im = art[o.k]; if (!im.complete || !im.naturalWidth) continue;
        g.save(); g.translate(o.x, o.y); g.rotate(o.a);
        const c = im.naturalWidth / FRAMES, h = (size * im.naturalHeight) / c;
        g.drawImage(im, (Math.floor(o.f) % FRAMES) * c, 0, c, im.naturalHeight, -size / 2, -h / 2, size, h);
        g.restore();
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]; d.t += dt; d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.t > 0.8) { drops.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, (0.8 - d.t) * 3); g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,246,238,.85)'; g.beginPath(); g.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.28, 0, 7); g.fill();
      }
      g.fillStyle = '#8E0B2A'; g.font = "italic 500 34px 'EB Garamond', Georgia, serif"; g.textAlign = 'center';
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i]; n.t += dt; if (n.t > 0.8) { notes.splice(i, 1); continue; }
        g.globalAlpha = 1 - n.t / 0.8; g.fillText(n.s, n.x, n.y - n.t * 70);
      }
      g.globalAlpha = 1;
      pot.style.transform = `translateX(${x - panW / 2}px) rotate(${Math.max(-9, Math.min(9, (aim - x) * 0.05))}deg) scale(${1 + bump * 0.05}, ${1 - bump * 0.06})`;
      if (!done || items.length || drops.length) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const h = window.setTimeout(() => setHint(false), 4500);
    return () => {
      cancelAnimationFrame(raf); window.clearTimeout(h); window.removeEventListener('resize', fit);
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
    };
  }, [round, onExit]);

  const jars = Math.floor(score / COUPE);
  return (
    <div className={`sl-bg${over ? ' is-over' : ''}`} ref={box}>
      <canvas ref={canvas} className="sl-bg__field" aria-hidden="true" />
      <img ref={pan} className="sl-bg__pan" src={`${IMG}coupe.webp`} alt="" draggable={false} />
      <div className="sl-bg__hud">
        <span className="sl-bg__lives" role="img" aria-label={t('berryGame.lives', '{{n}} lives left', { n: lives })}>
          {Array.from({ length: LIVES }, (_, i) => <img key={i} src={`${IMG}ruby.webp`} alt="" className={i < lives ? '' : 'is-lost'} />)}
        </span>
        <span className="sl-bg__score"><b>{score}</b><span className="sl-bg__tube" aria-hidden="true"><i style={{ width: `${(score % COUPE) * 10}%` }} /></span></span>
        <span className="sl-bg__jars" title={t('berryGame.jars', 'Coupes filled')}><img src={`${IMG}coupe.webp`} alt={t('berryGame.jars', 'Coupes filled')} /><b>{jars}</b></span>
        <button type="button" className="sl-bg__close" onClick={onExit} aria-label={t('berryGame.exit', 'Leave the game')}>×</button>
      </div>
      {hint && !over && (
        <div className="sl-bg__hint">
          <p>{t('berryGame.rule', 'Catch the strawberries in the coupe. Lose three ruby ones and the round is over.')}</p>
          <span aria-hidden="true">{KINDS.map((k) => <i key={k}><img src={`${IMG}${k}.webp`} alt="" />+{POINTS[k]}</i>)}</span>
        </div>
      )}
      {over && (
        <div className="sl-bg__over" role="alertdialog" aria-labelledby="sl-bg-over">
          <h2 id="sl-bg-over">{t('berryGame.over', 'What a harvest!')}</h2>
          <p className="sl-bg__final">{score}</p>
          <p>{t('berryGame.result', 'Coupes filled: {{jars}}. Your best score: {{best}}.', { jars, best })}</p>
          <button type="button" className="sl-mnt__btn" onClick={again} autoFocus>{t('berryGame.again', 'Play again')}</button>
          <button type="button" className="sl-bg__link" onClick={onExit}>{t('berryGame.exit', 'Leave the game')}</button>
        </div>
      )}
    </div>
  );
};

export default StrawberryGame;
