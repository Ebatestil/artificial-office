"use client";

import { useEffect, useRef } from "react";

export type MovementKeys = { forward: boolean; backward: boolean; left: boolean; right: boolean; run: boolean };

const KEY_MAP: Record<string, keyof MovementKeys> = {
  KeyW: "forward", ArrowUp: "forward",
  KeyS: "backward", ArrowDown: "backward",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  ShiftLeft: "run", ShiftRight: "run",
};

export function usePlayerControls(gameInputActive: React.RefObject<boolean>) {
  const keys = useRef<MovementKeys>({ forward: false, backward: false, left: false, right: false, run: false });

  useEffect(() => {
    const clear = () => {
      keys.current.forward = false;
      keys.current.backward = false;
      keys.current.left = false;
      keys.current.right = false;
      keys.current.run = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const key = KEY_MAP[event.code];
      if (!key || !gameInputActive.current || event.target instanceof HTMLElement && /INPUT|TEXTAREA|BUTTON/.test(event.target.tagName)) return;
      event.preventDefault();
      keys.current[key] = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = KEY_MAP[event.code];
      if (key) keys.current[key] = false;
    };
    const onVisibilityChange = () => { if (document.hidden) clear(); };
    const onWindowBlur = () => { gameInputActive.current = false; clear(); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("game-input-clear", clear);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("game-input-clear", clear);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [gameInputActive]);

  return keys;
}
