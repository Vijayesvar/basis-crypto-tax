"use client";
import { useEffect } from "react";
import { revealInit } from "./revealInit";

/** React doesn't run inline scripts after a client-side navigation, so this runs the same code then. */
export function RevealEffect() {
  useEffect(() => { revealInit(); }, []);
  return null;
}
