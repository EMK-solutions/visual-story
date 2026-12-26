'use client';

import { useEffect, useState } from 'react';
import { isHandAnswerId } from './speaker-demos';

export type FrameAreaAnswer = { status: 'none' } | { status: 'loading' } | { status: 'ready'; answer: unknown } | { status: 'failed' };

interface Held {
  id: string | null;
  answer: FrameAreaAnswer;
}

const NONE: FrameAreaAnswer = Object.freeze({ status: 'none' });
const LOADING: FrameAreaAnswer = Object.freeze({ status: 'loading' });
const FAILED: FrameAreaAnswer = Object.freeze({ status: 'failed' });

const hasAnswer = (body: unknown): body is { answer: unknown } => typeof body === 'object' && body !== null && 'answer' in body;

/** The v3 answer of a story written by hand (`HandAnswerId`) from `/api/frame-areas`; `none` for null or another id (no request). */
export function useFrameAreaAnswer(id: string | null): FrameAreaAnswer {
  const [held, setHeld] = useState<Held>({ id: null, answer: NONE });

  useEffect(() => {
    if (id === null || !isHandAnswerId(id)) {
      setHeld({ id, answer: NONE });
      return;
    }
    let live = true;
    const settle = (answer: FrameAreaAnswer) => {
      if (live) setHeld({ id, answer });
    };
    setHeld({ id, answer: LOADING });
    fetch(`/api/frame-areas?id=${encodeURIComponent(id)}`)
      .then(async (response) => {
        const body: unknown = response.ok ? await response.json() : null;
        settle(hasAnswer(body) ? { status: 'ready', answer: body.answer } : FAILED);
      })
      .catch(() => settle(FAILED));
    return () => {
      live = false;
    };
  }, [id]);

  if (held.id === id) return held.answer;
  return id !== null && isHandAnswerId(id) ? LOADING : NONE;
}
