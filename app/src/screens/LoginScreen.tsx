import React from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
import { makeStyles, useTheme } from '../theme';
import { useAuthState, useLoginViewModel } from '../viewmodels';

interface Props {
  /** Shown as the first screen: the app can be tried without an account. */
  onDemo?: () => void;
  onSignedIn?: () => void;
}

export function LoginScreen({ onDemo, onSignedIn }: Props) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useLoginViewModel();
  const { notice } = useAuthState();

  const signIn = async () => {
    if (await vm.signIn()) onSignedIn?.();
  };

  const button = (label: string, onPress: () => void) => (
    <TouchableOpacity style={styles.button} onPress={onPress} disabled={vm.busy} accessibilityRole="button">
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
  const link = (label: string, onPress: () => void) => (
    <TouchableOpacity style={styles.link} onPress={onPress} disabled={vm.busy} accessibilityRole="button">
      <Text style={styles.linkText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>{t.logIn}</Text>
      {notice && <Text style={styles.error}>{notice === 'accountGone' ? t.authAccountGone : t.authSessionEnded}</Text>}
      {vm.codeSent ? (
        <View>
          <Text style={styles.text}>{t.codeSentTo(vm.email.trim())}</Text>
          <TextInput
            key="code"
            style={styles.input}
            value={vm.code}
            onChangeText={vm.setCode}
            placeholder={t.codePlaceholder}
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={10}
            onSubmitEditing={signIn}
          />
          {button(t.logIn, signIn)}
          {link(t.sendNewCode, vm.sendCode)}
          {link(t.changeEmail, vm.changeEmail)}
        </View>
      ) : (
        <View>
          <Text style={styles.text}>{t.loginIntro}</Text>
          <TextInput
            key="email"
            style={styles.input}
            value={vm.email}
            onChangeText={vm.setEmail}
            placeholder={t.emailPlaceholder}
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={vm.sendCode}
          />
          {button(t.sendCode, vm.sendCode)}
        </View>
      )}
      {vm.error && <Text style={styles.error}>{t[vm.error]}</Text>}
      {onDemo && link(t.tryWithoutAccount, onDemo)}
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  title: { fontSize: 28, fontWeight: '800', color: c.text, marginBottom: 12 },
  text: { fontSize: 15, lineHeight: 22, color: c.textSecondary, marginBottom: 14 },
  input: {
    minHeight: 48,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: c.text,
    marginBottom: 12,
  },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  linkText: { color: c.accent, fontSize: 15, fontWeight: '700' },
  error: { color: c.danger, fontSize: 14, textAlign: 'center', marginVertical: 12 },
}));
