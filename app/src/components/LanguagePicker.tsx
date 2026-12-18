import React from 'react';
import { LANGUAGE_HEADING, LANGUAGE_NAMES, useI18n } from '../i18n';
import { LANGUAGE_PREFERENCES, LanguagePreference } from '../models/types';
import { ChipGroup } from './ChipGroup';

export function LanguagePicker() {
  const { t, preference, setPreference } = useI18n();
  const name = (p: LanguagePreference) => (p === 'system' ? t.systemLanguage : LANGUAGE_NAMES[p]);
  return (
    <ChipGroup
      options={LANGUAGE_PREFERENCES}
      selected={[preference]}
      onPress={setPreference}
      label={name}
      accessibilityLabel={(p) => `${LANGUAGE_HEADING}: ${name(p)}`}
    />
  );
}
