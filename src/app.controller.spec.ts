import { describe, expect, it } from 'vitest';
import { AppController } from './app.controller.js';

describe('AppController', () => {
  it('returns health status', () => {
    expect(new AppController().health()).toMatchObject({ status: 'ok' });
  });
});
