import Anthropic from '@anthropic-ai/sdk';
import { ApiError } from '@google/genai';
import OpenAI from 'openai';
import { describe, expect, it } from 'vitest';
import { anthropicError } from '../anthropic';
import { googleError } from '../google';
import { openAiError } from '../openai';
import { ModelError } from '../types';

const headers = new Headers();

describe('error mapping', () => {
  it('maps Anthropic errors by type', () => {
    expect(anthropicError(new Anthropic.AuthenticationError(401, undefined, 'bad key', headers)).kind).toBe('no-key');
    expect(anthropicError(new Anthropic.RateLimitError(429, undefined, 'slow down', headers)).kind).toBe('rate-limit');
    expect(anthropicError(new Anthropic.APIConnectionError({ message: 'offline' })).kind).toBe('unreachable');
    expect(anthropicError(new Anthropic.APIConnectionTimeoutError())).toMatchObject({ kind: 'unreachable', message: 'The model did not answer in time. Try again.' });
    expect(anthropicError(new Error('other')).kind).toBe('failed');
  });

  it('maps OpenAI errors by type', () => {
    expect(openAiError(new OpenAI.AuthenticationError(401, undefined, 'bad key', headers)).kind).toBe('no-key');
    expect(openAiError(new OpenAI.RateLimitError(429, undefined, 'quota', headers)).kind).toBe('rate-limit');
    expect(openAiError(new OpenAI.APIConnectionError({ message: 'offline' })).kind).toBe('unreachable');
    expect(openAiError(new OpenAI.APIConnectionTimeoutError())).toMatchObject({ kind: 'unreachable', message: 'The model did not answer in time. Try again.' });
  });

  it('tells an empty OpenAI account from a rate limit', () => {
    expect(openAiError(new OpenAI.RateLimitError(429, { code: 'insufficient_quota' }, 'quota', headers)).message).toBe('The OpenAI account has no quota left. Check its plan and billing.');
    expect(openAiError(new OpenAI.RateLimitError(429, { code: 'rate_limit_exceeded' }, 'slow', headers)).message).toBe('OpenAI rate limit reached. Try again in a moment.');
  });

  it('maps Gemini errors by status', () => {
    expect(googleError(new ApiError({ message: 'denied', status: 403 })).kind).toBe('no-key');
    expect(googleError(new ApiError({ message: 'quota', status: 429 })).kind).toBe('rate-limit');
    expect(googleError(new ApiError({ message: 'oops', status: 500 })).kind).toBe('failed');
  });

  it('passes a ModelError through unchanged', () => {
    const error = new ModelError('refused', 'declined');
    expect(anthropicError(error)).toBe(error);
    expect(openAiError(error)).toBe(error);
    expect(googleError(error)).toBe(error);
  });

  it('never puts provider details in the message', () => {
    const mapped = openAiError(new OpenAI.APIError(500, { secret: 'internal' }, 'internal trace', headers));
    expect(mapped.message).not.toContain('internal');
  });
});
