import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Pressable, Share, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { StorageCard } from '@/components/StorageCard';
import { SyncCard } from '@/components/SyncCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useData } from '@/data/DataProvider';
import { signOut } from '@/lib/auth';
import { exportCalendar } from '@/lib/exportIcs';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, THEME_ORDER, THEMES } from '@/theme/themes';
import { Alert } from '@/lib/alert';

export default function ReglagesScreen() {
  const { theme, setThemeId } = useTheme();
  const { profile, partner, couple, updateProfile } = useAuth();
  const { store } = useData();
  const c = theme.colors;

  const row = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} color={c.primary} size={22} />
      <Text style={{ flex: 1 }}>{label}</Text>
      <Icon name="chevron-right" color={c.textMuted} size={18} />
    </Pressable>
  );
  const go = (href: Href) => () => router.push(href);

  return (
    <Screen title="Réglages">
      <Card style={{ gap: spacing.md }}>
        <Text variant="subheading" accessibilityRole="header">
          {couple?.name ?? 'Notre espace'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flexDirection: 'row' }}>
            <Avatar name={profile?.display_name} url={profile?.avatar_url} size={44} />
            <View style={{ marginLeft: -12 }}>
              <Avatar name={partner?.display_name} url={partner?.avatar_url} size={44} color={c.primary} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="label">
              {profile?.display_name || 'Moi'}
              {partner ? ` et ${partner.display_name || 'ma moitié'}` : ''}
            </Text>
            <Text variant="caption" tone="muted">
              {partner ? 'Tout est partagé entre vous deux.' : "En attente de l'autre téléphone."}
            </Text>
          </View>
        </View>
        {couple && !partner ? (
          <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
            <Text variant="caption" tone="muted">
              Code d'invitation à saisir sur l'autre téléphone
            </Text>
            <Text
              variant="title"
              center
              selectable
              accessibilityLabel={`Code ${couple.invite_code.split('').join(' ')}`}
              style={{ letterSpacing: 8 }}>
              {couple.invite_code}
            </Text>
            <Button
              title="Envoyer le code"
              kind="secondary"
              small
              icon={<Icon name="share" color={c.text} size={18} />}
              onPress={() =>
                Share.share({ message: `Rejoins-moi sur Tandem avec le code ${couple.invite_code}` }).catch(() => {})
              }
            />
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="subheading" accessibilityRole="header">
          Thème
        </Text>
        <Text variant="caption" tone="muted">
          Chacun choisit le sien, il n'est pas imposé à l'autre.
        </Text>
        <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          {THEME_ORDER.map((id) => {
            const t = THEMES[id];
            const selected = id === theme.id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${t.name}, ${t.description}`}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setThemeId(id);
                  updateProfile({ theme: id }).catch(() => {});
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 2,
                  borderColor: selected ? c.primary : c.border,
                  backgroundColor: selected ? c.surfaceAlt : 'transparent',
                }}>
                <View style={{ flexDirection: 'row' }}>
                  {[t.colors.background, t.colors.primary, t.colors.accent].map((col, i) => (
                    <View
                      key={i}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: col,
                        marginLeft: i === 0 ? 0 : -8,
                        borderWidth: 2,
                        borderColor: c.surface,
                      }}
                    />
                  ))}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{t.name}</Text>
                  <Text variant="caption" tone="muted">
                    {t.description}
                  </Text>
                </View>
                {selected && <Icon name="check" color={c.primary} />}
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ paddingVertical: spacing.sm }}>
        <Text variant="subheading" accessibilityRole="header" style={{ marginTop: spacing.sm }}>
          Calendrier
        </Text>
        {row('bell', 'Rappels et notifications', go('/rappels'))}
        {row('calendar', 'Catégories', go('/categories'))}
        {row('clock', 'Créneaux types de travail', go('/creneaux'))}
        {row('share', 'Exporter en .ics', () =>
          exportCalendar(store, couple?.name ?? 'Tandem').catch(() => Alert.alert('Export impossible', 'Réessayez dans un instant.')),
        )}
      </Card>

      <SyncCard />

      <StorageCard />

      <Button title="Se déconnecter" kind="ghost" onPress={() => signOut()} />
    </Screen>
  );
}
