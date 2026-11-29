/** Lenient accessors: Stips sends numbers as strings, fields come and go. Port of JsonAccess.kt. */
import { decodeEntities } from './text';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: unknown };

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asObject(value: unknown): JsonObject | null {
  return isObject(value) ? value : null;
}

export function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

export function obj(value: unknown, key: string): JsonObject | null {
  return isObject(value) ? asObject(value[key]) : null;
}

export function arr(value: unknown, key: string): unknown[] | null {
  return isObject(value) ? asArray(value[key]) : null;
}

function primitive(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
}

export function str(value: unknown, key: string): string | null {
  return isObject(value) ? primitive(value[key]) : null;
}

export function text(value: unknown, key: string): string | null {
  const raw = str(value, key);
  return raw === null ? null : decodeEntities(raw);
}

export function decodedText(value: unknown): string | null {
  const raw = primitive(value);
  return raw === null ? null : decodeEntities(raw);
}

export function long(value: unknown, key: string): number | null {
  const raw = str(value, key)?.trim();
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function int(value: unknown, key: string): number | null {
  return long(value, key);
}

export function bool(value: unknown, key: string): boolean | null {
  const raw = str(value, key)?.trim().toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return null;
}
