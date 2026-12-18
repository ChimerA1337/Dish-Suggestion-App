import React from 'react';
import { Alert, Share, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
import { makeStyles, useTheme } from '../theme';
import { useAccountViewModel, useAuthState } from '../viewmodels';

/** "Konto" in Profil. Renders nothing while login is not configured. */
export function AccountSection({ onLogIn }: { onLogIn: () => void }) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const { configured, status, email } = useAuthState();
  const vm = useAccountViewModel();

  if (!configured) return null;

  const link = (label: string, onPress: () => void, danger = false) => (
    <TouchableOpacity style={styles.link} onPress={onPress} disabled={vm.busy} accessibilityRole="button">
      <Text style={[styles.linkText, danger && styles.danger]}>{label}</Text>
    </TouchableOpacity>
  );

  const download = async () => {
    const data = await vm.exportData();
    // The share sheet lets the user save or send the file's contents.
    if (data) await Share.share({ message: data, title: t.downloadData });
  };

  const askSignOut = () =>
    Alert.alert(t.logOut, t.logOutRemoves, [
      { text: t.cancel, style: 'cancel' },
      { text: t.logOut, style: 'destructive', onPress: () => void vm.signOut() },
    ]);

  return (
    <View>
      <Text style={styles.title}>{t.account}</Text>
      {status !== 'signedIn' ? (
        link(t.logIn, onLogIn)
      ) : (
        <View>
          <Text style={styles.text}>{t.signedInAs(email!)}</Text>
          <Text style={styles.text}>{t.notSyncedYet}</Text>
          {link(t.downloadData, download)}
          {link(t.logOut, askSignOut)}
          {vm.deleteStep === 'closed' && link(t.deleteAccount, vm.askDelete, true)}
          {vm.deleteStep !== 'closed' && (
            <View style={styles.box}>
              <Text style={styles.text}>{t.deleteExplanation}</Text>
              {vm.deleteStep === 'explain' ? (
                link(t.sendDeleteCode, vm.sendDeleteCode, true)
              ) : (
                <View>
                  <Text style={styles.text}>{t.codeSentTo(email!)}</Text>
                  <TextInput
                    style={styles.input}
                    value={vm.code}
                    onChangeText={vm.setCode}
                    placeholder={t.codePlaceholder}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    maxLength={10}
                  />
                  {link(t.confirmDelete, vm.confirmDelete, true)}
                </View>
              )}
              {link(t.cancel, vm.cancelDelete)}
            </View>
          )}
          {vm.error && <Text style={[styles.text, styles.danger]}>{t[vm.error]}</Text>}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  title: { fontSize: 16, fontWeight: '800', color: c.text, marginTop: 24, marginBottom: 8 },
  text: { fontSize: 14, lineHeight: 20, color: c.textSecondary, marginBottom: 8 },
  link: { minHeight: 48, justifyContent: 'center' },
  linkText: { color: c.accent, fontSize: 15, fontWeight: '700' },
  danger: { color: c.danger },
  box: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.danger, borderRadius: 12, padding: 14 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: c.text,
    backgroundColor: c.background,
  },
}));
