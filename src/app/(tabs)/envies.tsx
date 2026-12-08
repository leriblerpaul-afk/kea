import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { SyncBadge } from '@/components/SyncBadge';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { ProgressCard } from '@/components/wishes/ProgressCard';
import { SurpriseModal } from '@/components/wishes/SurpriseModal';
import { WishRow } from '@/components/wishes/WishRow';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { Wish, WishCategory } from '@/data/tables';
import { allWishes, linkedEvents, markWishTodo, plannedDays, wishCategories } from '@/data/wishes';
import { DEFAULT_FILTER, filterWishes, progress, sortWishes, type SortKey, type StatusFilter, type WishFilter } from '@/lib/wishFilters';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'categorie', label: 'Par catégorie' },
  { value: 'titre', label: 'A → Z' },
  { value: 'recent', label: 'Récentes' },
  { value: 'budget', label: 'Budget' },
  { value: 'favoris', label: 'Favoris' },
];
const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'todo', label: 'À faire' },
  { value: 'done', label: 'Faites' },
  { value: 'tout', label: 'Toutes' },
];

const EMPTY = { wishes: [] as Wish[], cats: [] as WishCategory[], planned: new Map<string, string>() };

export default function EnviesScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { store } = useData();
  const { wishes, cats, planned } = useLiveQuery(
    ['wishes', 'wish_categories', 'events'],
    async (s) => ({ wishes: await allWishes(s), cats: await wishCategories(s), planned: await plannedDays(s) }),
    [],
    EMPTY,
  );
  const [filter, setFilter] = useState<WishFilter>(DEFAULT_FILTER);
  const [surprise, setSurprise] = useState(false);
  const [showSort, setShowSort] = useState(false);

  const categoryById = useMemo(() => new Map(cats.map((x) => [x.id, x])), [cats]);
  const stats = useMemo(() => progress(wishes, cats), [wishes, cats]);
  const visible = useMemo(() => sortWishes(filterWishes(wishes, filter), filter.sort, cats), [wishes, filter, cats]);
  const todo = useMemo(() => wishes.filter((w) => w.status === 'todo'), [wishes]);

  const sections = useMemo(() => {
    if (filter.sort !== 'categorie') return [{ key: 'all', title: '', data: visible }];
    const groups = new Map<string, Wish[]>();
    for (const w of visible) {
      const k = w.category_id && categoryById.has(w.category_id) ? w.category_id : 'none';
      const list = groups.get(k);
      if (list) list.push(w);
      else groups.set(k, [w]);
    }
    return [...groups.entries()].map(([k, data]) => {
      const cat = categoryById.get(k);
      return { key: k, title: cat ? `${cat.emoji}  ${cat.name}` : 'Sans catégorie', data };
    });
  }, [visible, filter.sort, categoryById]);

  const set = (patch: Partial<WishFilter>) => setFilter((f) => ({ ...f, ...patch }));

  const toggleDone = async (w: Wish) => {
    if (w.status === 'todo') {
      router.push({ pathname: '/envie-faite', params: { id: w.id } });
      return;
    }
    const events = await linkedEvents(store, w.id);
    if (events.length === 0) {
      await markWishTodo(store, { wish: w, deleteEvents: false });
      return;
    }
    Alert.alert('Remettre à faire ?', `« ${w.title} » a ${events.length > 1 ? `${events.length} événements` : 'un événement'} dans le calendrier.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: "Garder l'événement", onPress: () => markWishTodo(store, { wish: w, deleteEvents: false }) },
      { text: "Supprimer l'événement", style: 'destructive', onPress: () => markWishTodo(store, { wish: w, deleteEvents: true }) },
    ]);
  };

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            10 000 choses
          </Text>
          <Text tone="muted">à faire à deux</Text>
        </View>
        <SyncBadge />
      </View>

      <ProgressCard done={stats.done} total={stats.total} byCategory={stats.byCategory} />

      <Pressable
        onPress={() => setSurprise(true)}
        accessibilityRole="button"
        accessibilityLabel="Surprends-nous : tirer une envie au hasard"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          paddingVertical: spacing.md,
          borderRadius: radius.pill,
          backgroundColor: c.accent,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        })}>
        <Icon name="dice" color={c.onAccent} />
        <Text variant="label" tone="onAccent" style={{ fontSize: 16 }}>
          Surprends-nous !
        </Text>
      </Pressable>

      <TextField placeholder="Rechercher une envie, un lieu…" value={filter.search} onChangeText={(search) => set({ search })} accessibilityLabel="Rechercher" returnKeyType="search" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.lg }}>
        {STATUSES.map((s) => (
          <FilterChip key={s.value} label={s.label} selected={filter.status === s.value} onPress={() => set({ status: s.value })} />
        ))}
        <FilterChip label="♥ Favoris" selected={filter.favoritesOnly} onPress={() => set({ favoritesOnly: !filter.favoritesOnly })} />
        <FilterChip label={`Trier : ${SORTS.find((s) => s.value === filter.sort)?.label}`} selected={showSort} onPress={() => setShowSort((v) => !v)} />
      </ScrollView>
      {showSort && (
        <Animated.View entering={FadeIn} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {SORTS.map((s) => (
            <FilterChip
              key={s.value}
              label={s.label}
              selected={filter.sort === s.value}
              onPress={() => {
                set({ sort: s.value });
                setShowSort(false);
              }}
            />
          ))}
        </Animated.View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.lg }}>
        <FilterChip label="Toutes catégories" selected={!filter.categoryId} onPress={() => set({ categoryId: null })} />
        {cats.map((x) => (
          <FilterChip key={x.id} label={`${x.emoji} ${x.name}`} selected={filter.categoryId === x.id} onPress={() => set({ categoryId: filter.categoryId === x.id ? null : x.id })} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <SectionList
        sections={sections}
        keyExtractor={(w) => w.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_SPACE + spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        renderSectionHeader={({ section }) =>
          section.title ? (
            <Text variant="subheading" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }} accessibilityRole="header">
              {section.title}
            </Text>
          ) : null
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        renderItem={({ item }) => (
          <WishRow
            wish={item}
            category={item.category_id ? categoryById.get(item.category_id) : undefined}
            showCategory={filter.sort !== 'categorie'}
            plannedOn={planned.get(item.id)}
            onPress={() => router.push({ pathname: '/envie', params: { id: item.id } })}
            onToggleDone={() => toggleDone(item)}
            onToggleFavorite={() => store.save('wishes', [{ id: item.id, is_favorite: !item.is_favorite }])}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            title={wishes.length === 0 ? 'La liste est vide' : 'Aucune envie ne correspond'}
            message={wishes.length === 0 ? 'Ajoutez votre première envie avec le bouton +.' : 'Essayez un autre filtre ou une autre recherche.'}
          />
        }
      />

      <Pressable
        onPress={() => router.push('/envie')}
        accessibilityRole="button"
        accessibilityLabel="Ajouter une envie"
        style={({ pressed }) => ({
          position: 'absolute',
          right: spacing.xl,
          bottom: TAB_BAR_SPACE + spacing.sm,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: c.primary,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.94 : 1 }],
          shadowColor: c.shadow,
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        })}>
        <Icon name="plus" color={c.onPrimary} size={28} strokeWidth={2.6} />
      </Pressable>

      <SurpriseModal
        visible={surprise}
        wishes={todo}
        categoryById={categoryById}
        onClose={() => setSurprise(false)}
        onOpen={(w) => {
          setSurprise(false);
          router.push({ pathname: '/envie', params: { id: w.id } });
        }}
      />
    </View>
  );
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radius.pill,
        backgroundColor: selected ? c.primary : c.surface,
        borderWidth: 1,
        borderColor: selected ? c.primary : c.border,
      }}>
      <Text variant="caption" maxFontSizeMultiplier={1.3} style={{ fontWeight: '600', color: selected ? c.onPrimary : c.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
