import { useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { cleanTag, mergeTagCatalog, renameInList, renameTag, selectCreatedTag, tagSummary, toggleTag } from '../logic/tags';
import { TEMPLATES } from '../logic/templates';
import { WEATHER_STICKERS, selectWeather } from '../logic/pageDetails';
import { useDiary } from '../store/useDiary';
import { holdPage } from '../logic/pageGesture';
import { useTheme } from '../theme/BookTheme';
import { ChoiceMenu } from './ChoiceMenu';

const ACTIVITIES = ['walk', 'friends', 'work', 'rest', 'outside', 'cook'];

export function TagMenu({
  tags,
  activities,
  onChange,
}: {
  tags?: string[];
  activities?: string[];
  onChange: (patch: { tags?: string[]; activities?: string[] }) => void;
}) {
  const theme = useTheme();
  const entries = useDiary((state) => state.entries);
  const savedTags = useDiary((state) => state.settings.savedTags ?? []);
  const patchSettings = useDiary((state) => state.patchSettings);
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const held = useRef(false);
  const chosen = activities ?? [];
  const selected = tags ?? [];
  const catalog = useMemo(() => mergeTagCatalog(savedTags, [...entries, { tags: selected }]), [savedTags, entries, selected]);

  function createTag() {
    const next = selectCreatedTag(selected, catalog, tag);
    if (!cleanTag(tag)) return;
    onChange({ tags: next.tags });
    patchSettings({ savedTags: next.catalog });
    setTag('');
    setEditing(null);
    const name = next.tags[next.tags.length - 1];
    if (typeof document === 'undefined' || !name) return;
    requestAnimationFrame(() => {
      const item = document.querySelector(`[data-tag-name="${CSS.escape(name)}"]`);
      const list = item?.closest('[data-choice-list="1"]') as HTMLElement | null;
      if (!item || !list) return;
      const itemRect = item.getBoundingClientRect();
      const listRect = list.getBoundingClientRect();
      list.scrollTop += itemRect.top - listRect.top - 8;
    });
  }

  function beginRename(name: string) {
    held.current = true;
    setEditing(name);
    setEditValue(name);
  }

  function commitRename() {
    if (!editing) return;
    const next = renameTag(selected, catalog, editing, editValue);
    onChange({ tags: next.tags });
    useDiary.setState((state) => ({
      entries: state.entries.map((entry) => ({ ...entry, tags: renameInList(entry.tags, editing, editValue) })),
      settings: { ...state.settings, savedTags: next.catalog },
    }));
    setEditing(null);
  }

  return (
    <ChoiceMenu label="Tags" open={open} onToggle={() => setOpen((shown) => !shown)} summary={<Text numberOfLines={1} style={{ color: theme.colors.paperInk, fontFamily: theme.body }}>{tagSummary(tags, activities)}</Text>}>
      <View style={{ padding: 8, gap: 8 }}>
        {ACTIVITIES.map((activity) => {
          const on = chosen.includes(activity);
          return (
            <Pressable
              key={activity}
              accessibilityLabel={activity}
              accessibilityState={{ checked: on }}
              onPress={() => onChange({ activities: on ? chosen.filter((item) => item !== activity) : [...chosen, activity] })}
              style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? theme.colors.accent : theme.colors.chip, alignSelf: 'flex-start' }}
            >
              <Text style={{ color: on ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{on ? '✓ ' : ''}{activity}</Text>
            </Pressable>
          );
        })}
        {catalog.map((item) => {
          const on = selected.some((value) => value.toLowerCase() === item.toLowerCase());
          if (editing?.toLowerCase() === item.toLowerCase()) {
            return (
              <View key={item} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TextInput
                  value={editValue}
                  onChangeText={setEditValue}
                  autoFocus
                  accessibilityLabel={`Rename ${item}`}
                  onSubmitEditing={commitRename}
                  style={{ flex: 1, backgroundColor: theme.colors.bg, color: theme.colors.ink, borderRadius: 10, padding: 8, fontFamily: theme.body }}
                />
                <Pressable accessibilityLabel="Save tag name" onPress={commitRename} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.colors.accent }}>
                  <Text style={{ color: theme.colors.onAccent, fontFamily: theme.body }}>Save</Text>
                </Pressable>
              </View>
            );
          }
          return (
            <View key={item} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 999, backgroundColor: on ? theme.colors.accent : theme.colors.chip, borderWidth: on ? 2 : 0, borderColor: theme.colors.paperInk }} {...({ dataSet: { tagName: item } } as object)}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={`Tag ${item}`}
                accessibilityState={{ checked: on }}
                delayLongPress={450}
                onLongPress={() => beginRename(item)}
                onPress={() => {
                  if (held.current) {
                    held.current = false;
                    return;
                  }
                  onChange({ tags: toggleTag(selected, item) });
                }}
                style={{ paddingLeft: 10, paddingRight: 6, paddingVertical: 8 }}
              >
                <Text style={{ color: on ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{on ? '✓ ' : ''}{item}</Text>
              </Pressable>
              <Pressable accessibilityLabel={`Rename ${item}`} onPress={() => beginRename(item)} style={{ paddingRight: 10, paddingVertical: 8 }}>
                <Text style={{ color: on ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>✎</Text>
              </Pressable>
            </View>
          );
        })}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <TextInput
            value={tag}
            onChangeText={setTag}
            placeholder="Add a tag"
            placeholderTextColor={theme.colors.inkSoft}
            onSubmitEditing={createTag}
            returnKeyType="done"
            style={{ flex: 1, backgroundColor: theme.colors.bg, color: theme.colors.ink, borderRadius: 10, padding: 8, fontFamily: theme.body }}
          />
          <Pressable accessibilityLabel="Add tag" onPress={createTag} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.colors.accent }}>
            <Text style={{ color: theme.colors.onAccent, fontFamily: theme.body }}>Add</Text>
          </Pressable>
        </View>
      </View>
    </ChoiceMenu>
  );
}

export function EntryExtras({
  draft,
  onChange,
  isNew,
  onPlaceEditingChange,
}: {
  draft: {
    title: string;
    body: string;
    tags?: string[];
    activities?: string[];
    templateId?: string | null;
    voiceNote?: string | null;
    drawing?: string | null;
    placeLabel?: string | null;
    weather?: string | null;
  };
  onChange: (patch: Partial<{ title: string; body: string; tags: string[]; activities: string[]; templateId: string | null; voiceNote: string | null; drawing: string | null; placeLabel: string | null; weather: string | null }>) => void;
  isNew: boolean;
  onPlaceEditingChange?: (editing: boolean) => void;
}) {
  const theme = useTheme();
  // Keep the old preference keys so existing snapshots and backups remain compatible.
  // They now control only whether the manual fields are expanded on a new page.
  const showPlace = useDiary((state) => state.settings.locationOnEntry);
  const showWeather = useDiary((state) => state.settings.weatherOnEntry);
  const [placeOpen, setPlaceOpen] = useState(isNew && showPlace);
  const [weatherOpen, setWeatherOpen] = useState(isNew && showWeather);
  const weatherSticker = WEATHER_STICKERS.find((sticker) => sticker.label === draft.weather);
  const chip = { maxWidth: '100%' as const, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' as const, borderRadius: 999, backgroundColor: theme.colors.chip };

  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      {isNew && !draft.body ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TEMPLATES.map((template) => (
            <Pressable key={template.id} onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => onChange({ templateId: template.id, title: template.title || draft.title, body: template.body })} style={{ touchAction: 'none', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: theme.colors.chip } as object}>
              <Text style={{ color: theme.colors.chipInk, fontFamily: theme.body }}>{template.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Place label" accessibilityState={{ expanded: placeOpen }} onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => { if (placeOpen) onPlaceEditingChange?.(false); setPlaceOpen((open) => !open); }} style={chip}>
          <Text style={{ color: theme.colors.chipInk, fontFamily: theme.body }}>{draft.placeLabel?.trim() ? `📍 ${draft.placeLabel}` : '📍 Add a place'} {placeOpen ? '▴' : '▾'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Weather stickers" accessibilityState={{ expanded: weatherOpen }} onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => setWeatherOpen((open) => !open)} style={chip}>
          <Text style={{ color: theme.colors.chipInk, fontFamily: theme.body }}>{weatherSticker ? `${weatherSticker.icon} ${weatherSticker.label}` : draft.weather || '☀️ Add weather'} {weatherOpen ? '▴' : '▾'}</Text>
        </Pressable>
      </View>
      {placeOpen ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: theme.colors.paperSoft, fontFamily: theme.body }}>Give this moment a place. Only what you type is saved.</Text>
          <TextInput
            accessibilityLabel="Type a place label"
            value={draft.placeLabel ?? ''}
            onChangeText={(placeLabel) => onChange({ placeLabel: placeLabel || null })}
            onFocus={() => onPlaceEditingChange?.(true)}
            onBlur={() => onPlaceEditingChange?.(false)}
            placeholder="A little café, home, the coast…"
            placeholderTextColor={theme.colors.inkSoft}
            returnKeyType="done"
            maxLength={100}
            style={{ backgroundColor: theme.colors.bg, color: theme.colors.ink, borderRadius: 10, minHeight: 44, padding: 10, fontFamily: theme.body }}
          />
          {draft.placeLabel ? <Pressable accessibilityRole="button" accessibilityLabel="Remove place label" onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => onChange({ placeLabel: null })} style={{ ...chip, alignSelf: 'flex-start' }}><Text style={{ color: theme.colors.chipInk, fontFamily: theme.body }}>Remove place</Text></Pressable> : null}
        </View>
      ) : null}
      {weatherOpen ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: theme.colors.paperSoft, fontFamily: theme.body }}>Choose the sky for this page. No location or internet needed.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {WEATHER_STICKERS.map(({ label, icon }) => {
              const selected = draft.weather === label;
              return (
                <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => onChange({ weather: selectWeather(draft.weather, label) })} style={{ ...chip, backgroundColor: selected ? theme.colors.accent : theme.colors.chip }}>
                  <Text style={{ color: selected ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{selected ? '✓ ' : ''}{icon} {label}</Text>
                </Pressable>
              );
            })}
            {draft.weather ? <Pressable accessibilityRole="button" accessibilityLabel="Remove weather" onPressIn={() => holdPage(true)} onPressOut={() => holdPage(false)} onPress={() => onChange({ weather: null })} style={chip}><Text style={{ color: theme.colors.chipInk, fontFamily: theme.body }}>Remove weather</Text></Pressable> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
