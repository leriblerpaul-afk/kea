import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, SectionList, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoImage } from '@/components/photos/PhotoImage';
import { PhotoViewer } from '@/components/photos/PhotoViewer';
import { SyncBadge } from '@/components/SyncBadge';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { useLiveQuery } from '@/data/hooks';
import { groupByMonth, memoryTimeline, type MemoryCard } from '@/data/memories';
import { galleryPhotos, type GalleryPhoto } from '@/data/photos';
import { capitalize, formatLongDate, fromKey, MONTHS } from '@/lib/dates';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

type Mode = 'frise' | 'galerie';
const TABLES = ['memories', 'memory_photos', 'wishes', 'wish_categories'] as const;

function monthTitle(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${capitalize(MONTHS[m - 1])} ${y}`;
}

/** Vignettes d'un souvenir : 3 au plus, la dernière indique combien il en reste. */
function Mosaic({ card }: { card: MemoryCard }) {
  const shown = card.photos.slice(0, 3);
  const extra = card.photos.length - shown.length;
  if (shown.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 4, height: shown.length === 1 ? 180 : 110 }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ flex: 1 }}>
          <PhotoImage photo={p} showStatus style={{ flex: 1, borderRadius: radius.md }} />
          {i === shown.length - 1 && extra > 0 ? (
            <View style={{ position: 'absolute', inset: 0, borderRadius: radius.md, backgroundColor: '#00000080', alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="subheading" tone="onPrimary">
                +{extra}
              </Text>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function MemoryRow({ card }: { card: MemoryCard }) {
  const c = useColors();
  const title = card.wishTitle ?? 'Souvenir';
  const date = formatLongDate(fromKey(card.memory.happened_on));
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/souvenir', params: { id: card.memory.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${date}${card.photos.length ? `, ${card.photos.length} photo${card.photos.length > 1 ? 's' : ''}` : ''}`}>
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 20 }} maxFontSizeMultiplier={1.2}>
              {card.emoji ?? '✨'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="subheading" numberOfLines={2}>
              {title}
            </Text>
            <Text variant="caption" tone="muted">
              {date}
            </Text>
          </View>
        </View>
        {card.memory.notes ? (
          <Text numberOfLines={3} style={{ fontStyle: 'italic' }}>
            « {card.memory.notes} »
          </Text>
        ) : null}
        <Mosaic card={card} />
      </Card>
    </Pressable>
  );
}

export default function SouvenirsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('frise');
  const [viewer, setViewer] = useState<number | null>(null);
  const cards = useLiveQuery<MemoryCard[]>([...TABLES], memoryTimeline, [], []);
  const photos = useLiveQuery<GalleryPhoto[]>([...TABLES], galleryPhotos, [], []);
  const sections = useMemo(() => groupByMonth(cards).map((g) => ({ key: g.key, title: monthTitle(g.key), data: g.data })), [cards]);

  const header = (
    <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
          Souvenirs
        </Text>
        <SyncBadge />
      </View>
      {cards.length > 0 ? (
        <>
          <Text tone="muted">
            {cards.length} aventure{cards.length > 1 ? 's' : ''} · {photos.length} photo{photos.length > 1 ? 's' : ''}
          </Text>
          <Segmented
            accessibilityLabel="Affichage"
            options={[
              { value: 'frise', label: 'Frise' },
              { value: 'galerie', label: 'Galerie' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </>
      ) : null}
    </View>
  );

  const padding = { paddingTop: insets.top + spacing.lg, paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_SPACE + spacing.xxl };
  const empty = (
    <EmptyState
      title="Pas encore de souvenir"
      message="Dans l'onglet 10 000, cochez une envie comme faite : un souvenir sera créé ici, avec vos notes et vos photos."
      mood="sleepy"
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {mode === 'frise' || cards.length === 0 ? (
        <SectionList
          sections={sections}
          keyExtractor={(x) => x.memory.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          contentContainerStyle={padding}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <Text variant="label" tone="muted" style={{ marginTop: spacing.md, marginBottom: spacing.sm }} accessibilityRole="header">
              {section.title}
            </Text>
          )}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => (
            <Animated.View entering={FadeIn}>
              <MemoryRow card={item} />
            </Animated.View>
          )}
        />
      ) : (
        <FlatList
          data={photos}
          numColumns={3}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={header}
          ListEmptyComponent={<EmptyState title="Aucune photo" message="Ouvrez un souvenir pour y ajouter vos photos." mood="curious" />}
          contentContainerStyle={padding}
          columnWrapperStyle={{ gap: 4 }}
          ItemSeparatorComponent={() => <View style={{ height: 4 }} />}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => setViewer(index)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${item.wish_title ?? 'Photo'}, ${formatLongDate(fromKey(item.happened_on))}`}
              style={{ flex: 1 / 3, aspectRatio: 1 }}>
              <PhotoImage photo={item} showStatus style={{ flex: 1, borderRadius: radius.sm }} />
            </Pressable>
          )}
        />
      )}
      <PhotoViewer
        photos={photos}
        index={viewer}
        onClose={() => setViewer(null)}
        caption={(p) => {
          const g = p as GalleryPhoto;
          return `${g.wish_title ?? 'Souvenir'} · ${formatLongDate(fromKey(g.happened_on))}`;
        }}
      />
    </View>
  );
}
