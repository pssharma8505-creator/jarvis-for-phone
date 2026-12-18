import React, { useEffect, useState } from 'react';
import { blendHex, withAlpha, type Palette } from '../lib/theme';

export const LockScreen: React.FC<{
  pal: Palette;
  assistantName: string;
  unlockPin: string;
  onUnlock: () => void;
}> = ({ pal, assistantName, unlockPin, onUnlock }) => {
  const [entry, setEntry] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [failures, setFailures] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [showKeyField, setShowKeyField] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const remainingSec = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const lockedOut = remainingSec > 0;

  const tryUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedOut) return;
    if (!unlockPin || entry.trim() === unlockPin) {
      setEntry('');
      setErrorMsg('');
      setFailures(0);
      onUnlock();
      return;
    }
    const nextFail = failures + 1;
    setFailures(nextFail);
    setEntry('');
    if (nextFail >= 3) {
      const waitSec = Math.min(30, nextFail * 5);
      setCooldownUntil(Date.now() + waitSec * 1000);
      setErrorMsg(`Access denied. Rate limit cooldown active (${waitSec}s).`);
    } else {
      setErrorMsg(`Incorrect PIN (${nextFail}/3).`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 select-none"
      style={{ backgroundColor: withAlpha(pal.BG, 0.98) }}
    >
      {/* Subtle HUD scanlines */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(to bottom, ${withAlpha(pal.PRI, 0.035)} 0px, ${withAlpha(pal.PRI, 0.035)} 1px, transparent 1px, transparent 3px)`,
        }}
      />

      {/* Corner brackets */}
      <div className="relative z-10 w-[380px] max-w-[92vw] p-8 flex flex-col items-center text-center"
        style={{
          backgroundColor: withAlpha(pal.PANEL, 0.92),
          border: `1px solid ${withAlpha(pal.PRI, 0.35)}`,
          boxShadow: `0 0 50px ${withAlpha(pal.PRI, 0.14)}`,
        }}
      >
        <span className="pointer-events-none absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2" style={{ borderColor: pal.RED }} />
        <span className="pointer-events-none absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2" style={{ borderColor: pal.RED }} />
        <span className="pointer-events-none absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2" style={{ borderColor: pal.RED }} />
        <span className="pointer-events-none absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2" style={{ borderColor: pal.RED }} />

        <div
          className="px-3 py-1 text-[9.5px] font-bold tracking-[0.26em] mb-4"
          style={{
            backgroundColor: blendHex(pal.RED, 0.14, pal.BG),
            color: pal.RED,
            border: `1px solid ${withAlpha(pal.RED, 0.6)}`,
          }}
        >
          SECURITY PERIMETER · LOCKED
        </div>

        <h1 className="text-[22px] font-light tracking-[0.24em] mb-1" style={{ color: pal.WHITE }}>
          {assistantName.toUpperCase()}
        </h1>
        <p className="text-[11px] tracking-[0.14em] mb-6" style={{ color: pal.TEXT_MED }}>
          {lockedOut
            ? `COOLDOWN ACTIVE · WAIT ${remainingSec}S`
            : 'ENTER UNLOCK PIN TO RESTORE HUD SESSION'}
        </p>

        {!showKeyField ? (
          <button
            type="button"
            onClick={() => setShowKeyField(true)}
            className="text-[10.5px] underline cursor-pointer"
            style={{ color: pal.TEXT_DIM }}
          >
            Enter unlock key
          </button>
        ) : (
          <form onSubmit={tryUnlock} className="w-full flex flex-col gap-3">
            <input
              type="password"
              autoFocus
              disabled={lockedOut}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              placeholder="ENTER PIN"
              className="w-full px-3 py-2.5 text-center font-hud-mono text-[14px] tracking-[0.28em] outline-none"
              style={{
                backgroundColor: pal.DARK,
                color: pal.WHITE,
                border: `1px solid ${lockedOut ? pal.RED : pal.BORDER_B}`,
              }}
            />
            <button
              type="submit"
              disabled={lockedOut}
              className="w-full py-2.5 text-[11px] font-bold tracking-[0.2em] cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: pal.PRI_GHO,
                color: pal.PRI,
                border: `1px solid ${pal.PRI}`,
              }}
            >
              UNLOCK HUD
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="mt-3 text-[11px] font-medium" style={{ color: pal.RED }}>
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};
