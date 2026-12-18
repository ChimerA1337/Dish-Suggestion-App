import type { Language } from '../models/types';
import { en } from './en';
import { sv } from './sv';

export type Messages = typeof sv;

/** Keys of plain texts, for view models to return instead of finished strings. */
export type TextKey = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];

export const MESSAGES: Record<Language, Messages> = { sv, en };

/** Each language is named in itself, in every version. */
export const LANGUAGE_NAMES: Record<Language, string> = { sv: 'Svenska', en: 'English' };
export const LANGUAGE_HEADING = 'Språk / Language';
