"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AGENT_KIOSK } from "@/lib/game-config";

export function useKioskInteraction(position: [number, number, number], inputActiveRef: React.RefObject<boolean>) {
  const [isOpen, setIsOpen] = useState(false);
  const suspendedRef = useRef(false);
  const interactPressedRef = useRef(false);
  const dx = position[0] - AGENT_KIOSK.position[0];
  const dz = position[2] - AGENT_KIOSK.position[2];
  const nearby = dx * dx + dz * dz <= AGENT_KIOSK.interactionRadius ** 2;

  const open = useCallback(() => {
    if (isOpen || !nearby) return;
    suspendedRef.current = true;
    inputActiveRef.current = false;
    window.dispatchEvent(new Event("game-input-clear"));
    if (document.pointerLockElement) document.exitPointerLock();
    setIsOpen(true);
  }, [inputActiveRef, isOpen, nearby]);
  const close = useCallback(() => {
    if (!isOpen) return;
    suspendedRef.current = false;
    inputActiveRef.current = false;
    window.dispatchEvent(new Event("game-input-clear"));
    setIsOpen(false);
  }, [inputActiveRef, isOpen]);
  const suspend = useCallback((value: boolean) => { suspendedRef.current = value; }, []);

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && isOpen) {
        event.preventDefault();
        close();
        return;
      }
      if (event.code !== "KeyE" || event.repeat || interactPressedRef.current) return;
      interactPressedRef.current = true;
      if (!nearby || isOpen || event.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName)) return;
      event.preventDefault();
      open();
    };
    const keyUp = (event: KeyboardEvent) => { if (event.code === "KeyE") interactPressedRef.current = false; };
    const blur = () => { interactPressedRef.current = false; };
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
    };
  }, [close, isOpen, nearby, open]);

  return { nearby, isOpen, open, close, suspend, suspended: suspendedRef };
}
