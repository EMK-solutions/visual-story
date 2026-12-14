import { z } from 'zod';

/** Schemas of the fields that steps of a story script share. */

export const id = z.string().min(1);
export const ids = z.array(id).min(1);
export const line = z.string().min(1);
/** Every snapshot the step makes is an interim snapshot (the storyboard spec marks the steps leading to a key snapshot). */
export const interim = z.boolean().optional();
export const seconds = z.number().positive().max(10);
export const ease = z.enum(['linear', 'arrive', 'settle', 'depart']);
export const why = z.string().max(500).optional();
