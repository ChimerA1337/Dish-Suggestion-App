import React from 'react';
import { LANGUAGE_NAMES, useI18n } from '../i18n';
import { LANGUAGE_PREFERENCES } from '../models/types';
import { ChipGroup } from './ChipGroup';

export function LanguagePicker() {
  const { t, preference, setPreference } = useI18n();
  return (
    <ChipGroup
      options={LANGUAGE_PREFERENCES}
      selected={[preference]}
      onPress={setPreference}
      label={(p) => (p === 'system' ? t.systemLanguage : LANGUAGE_NAMES[p])}
    />
  );
}
