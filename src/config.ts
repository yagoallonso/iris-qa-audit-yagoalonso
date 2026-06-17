import dotenv from 'dotenv';

dotenv.config();

export const BASE_URL = process.env.BASE_URL ?? 'https://iris.revelarautomation.com';
export const API_BASE = process.env.API_BASE ?? `${BASE_URL}/api`;
export const CASE_TOKEN = process.env.CASE_TOKEN ?? '';

/** Header every request must carry — the case token scopes your environment. */
export const tokenHeaders = (): Record<string, string> =>
  CASE_TOKEN ? { 'X-Case-Token': CASE_TOKEN } : {};
