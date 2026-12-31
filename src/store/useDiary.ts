import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { hasInlineBase64Photos, migrateBookPhotos } from '../logic/photoRefs';
import { Platform } from 'react-native';

import { pruneUnusedPhotos, savePhotoDataUrl } from '../services/photoStorage';
import { pruneUnusedVoiceNotes, saveVoiceNote } from '../services/voiceStorage';
import { applyVoiceReplacements, storeVoiceNotes, voiceNeedsStoring } from '../logic/voiceRefs';
import { vaultStorage } from '../services/vault';

import { canEquipOutfit, getOutfit } from '../buddies/catalog';
import { addDays, todayKey } from '../logic/dates';
import { uid } from '../logic/id';
import { DEFAULT_MUSIC, DEFAULT_MUSIC_VOLUME } from '../logic/writingMusic';
import { applyPackPurchase, rewardPoolFor } from '../logic/packs';
import { mergeDiaryData } from '../logic/syncMerge';
import { LOGIN_REWARDS, resolveReward, streakOutfitIds, writingBonus, type ResolvedReward } from '../logic/rewards';
import { birthdayFrom, isSeasonalPack, packOnSale, shopToday } from '../logic/seasons';
import { loginProgress } from '../logic/streak';
import { streakDates, writingStreak } from '../logic/streak';
import type { DiaryEntry, Settings, Snapshot, Wallet } from '../models/types';
import { restoreSavedDesigns } from '../logic/savedDesigns';
import { defaultRoom } from '../room/edit';
import type { ColorDesign } from '../theme/designs';
import { getProduct } from '../services/purchases';
import { STICKERS, getPack, getSticker } from '../stickers/catalog';
import type { ThemeId } from '../theme/themes';

export type DiaryData = {
  settings: Settings;
  entries: DiaryEntry[];
  wallet: Wallet;
};

function seedEntries(): DiaryEntry[] {
  const today = todayKey();
  const free = STICKERS.filter((sticker) => sticker.unlock === 'free');
  const place = (index: number, x: number, y: number, rotation: number) => {
    const sticker = free[index];
    if (!sticker) return [];
    return [{ id: uid('stk'), stickerId: sticker.id, x, y, scale: 0.95, rotation }];
  };
  const page = (partial: Omit<DiaryEntry, 'photos' | 'createdAt' | 'updatedAt' | 'sample'> & { photos?: string[] }): DiaryEntry => ({
    photos: partial.photos ?? [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sample: true,
    ...partial,
  });
  return [
    page({
      id: 'sample-home',
      date: addDays(today, -1),
      title: 'The long way home',
      body: 'I took the street with the trees even though it was longer. The light was doing that late-afternoon thing where everything looks forgiven.',
      mood: 'grateful',
      tags: ['walk', 'home'],
      stickers: place(0, 0.82, 0.62, -8),
      themeOverride: null,
    }),
    page({
      id: 'sample-rain',
      date: addDays(today, -2),
      title: 'Rain on the window',
      body: 'Worked at the table while the glass went silver. I did not solve anything. I did drink the tea while it was still hot.',
      mood: 'calm',
      tags: ['tea'],
      stickers: place(2, 0.18, 0.72, 6),
      themeOverride: 'ocean',
    }),
    page({
      id: 'sample-room',
      date: addDays(today, -4),
      title: 'A page with room',
      body: 'Left the bottom half blank on purpose. Not every day needs to be filled to the edge to count.',
      mood: 'hopeful',
      tags: ['quiet'],
      stickers: place(4, 0.72, 0.62, 4),
      themeOverride: 'cottagecore',
    }),
    page({
      id: 'sample-good',
      date: addDays(today, -6),
      title: 'Small good things',
      body: 'A song in the kitchen. A text that was only a joke. The feeling of starting a book that is actually mine.',
      mood: 'happy',
      tags: ['friends'],
      stickers: place(5, 0.24, 0.58, -12),
      themeOverride: null,
    }),
    page({
      id: 'sample-fired',
      date: addDays(today, -8),
      title: 'Up before the alarm',
      body: 'The day started loud and I kept up with it. Coffee, a fast walk, and a list that actually got shorter.',
      mood: 'fired',
      tags: ['walk'],
      stickers: place(1, 0.7, 0.4, 8),
      themeOverride: null,
    }),
    page({
      id: 'sample-year',
      date: `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`,
      title: 'The long way home',
      body: 'A year ago the long street still felt like the right one.',
      mood: 'grateful',
      tags: ['walk'],
      stickers: [],
      themeOverride: null,
    }),
  ];
}

export function defaultSettings(): Settings {
  return {
    bookTitle: 'My Diary',
    ownerName: '',
    themeId: 'cutesy',
    reminderEnabled: true,
    reminderHour: 20,
    reminderMinute: 30,
    lockEnabled: false,
    biometricsEnabled: false,
    buddyId: 'mochi',
    outfitIds: ['ribbon'],
    dismissedNudgeDate: null,
    soundEnabled: true,
    buddySounds: true,
    pageSounds: true,
    bookOpenMusic: true,
    soundVolume: 0.7,
    ambienceScene: 'rainy-window',
    ambienceVolume: 0.35,
    musicTrack: DEFAULT_MUSIC,
    musicVolume: DEFAULT_MUSIC_VOLUME,
    lockOnOpen: true,
    books: [{ id: 'daily', title: 'Daily', themeId: 'cutesy' }],
    activeBookId: 'daily',
    lastBackupAt: null,
    backupReminderDays: 14,
    encryptAtRest: false,
    locationOnEntry: false,
    weatherOnEntry: false,
    healthCorrelation: false,
    palNotifications: true,
    quietStart: 22,
    quietEnd: 7,
    lastSayingId: null,
    seenWelcome: false,
    widgetShowWords: false,
    checkInMoods: {},
    shakeToOpen: true,
    birthdayMonth: null,
    birthdayDay: null,
    debugDate: null,
    seasonAnnounced: [],
    fontId: null,
    inkColor: null,
    deepWriting: false,
    savedTags: [],
    writingPrompts: true,
    room: defaultRoom(),
    photosMigrated: false,
  };
}

function defaultWallet(): Wallet {
  return {
    coins: 60,
    ownedStickerIds: STICKERS.filter((sticker) => sticker.unlock === 'free').map((sticker) => sticker.id),
    ownedPackIds: ['spark', 'desk'],
    ownedOutfitIds: ['ribbon'],
    premium: false,
    loginStreak: 0,
    lastLoginDate: null,
    writingBonusDates: [],
    lastSpinDate: null,
    dropDates: {},
    purchases: [],
  };
}

function initialData(): DiaryData {
  return { settings: defaultSettings(), entries: seedEntries(), wallet: defaultWallet() };
}

type Result = { ok: true; message?: string; reward?: ResolvedReward; bonus?: number } | { ok: false; message: string };

type DiaryStore = DiaryData & {
  upsertEntry: (entry: DiaryEntry) => number;
  deleteEntry: (id: string) => void;
  patchSettings: (patch: Partial<Settings>) => void;
  setBuddy: (buddyId: string) => void;
  toggleOutfit: (outfitId: string) => Result;
  buySticker: (stickerId: string) => Result;
  buyPack: (packId: string) => Result;
  buyOutfit: (outfitId: string) => Result;
  grantReward: (reward: ResolvedReward, game?: 'memory' | 'catch') => void;
  claimLogin: () => Result;
  peekLoginReward: () => Result;
  collectLoginReward: (reward: ResolvedReward) => Result;
  markSpin: (date: string) => void;
  applyPurchase: (productId: string) => Result;
  restorePremium: () => boolean;
  removeSamples: () => void;
  dismissNudge: (date: string) => void;
  importSnapshot: (raw: unknown) => Result;
  resetBook: () => void;
  snapshot: () => Snapshot;
  setActiveBook: (bookId: string) => void;
  addBook: (title: string) => void;
  markBackup: (iso: string) => void;
  setBookDesign: (design: ColorDesign | null) => void;
  rememberPageDesign: (design: ColorDesign | null) => void;
  offerPageDesign: (entryId: string, design: ColorDesign | null) => void;
  pageDesignSeed: ColorDesign | null;
  pageDesignTicket: { token: number; entryId: string; design: ColorDesign | null } | null;
  migratePhotos: () => Promise<void>;
  /** Stores voice notes a backup carried inline, and old recordings still in a phone's cache, behind `diary-voice://` references. */
  migrateVoiceNotes: () => Promise<void>;
};

function asSnapshot(value: unknown): Snapshot | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Snapshot;
  if ((record.version !== 1 && record.version !== 2) || !record.settings || !record.wallet || !Array.isArray(record.entries)) return null;
  return record;
}

let inflightPhotoMigration: Promise<void> | null = null;
let inflightVoiceMigration: Promise<void> | null = null;

export const useDiary = create<DiaryStore>()(
  persist(
    (set, get) => ({
      ...initialData(),
      pageDesignSeed: null,
      pageDesignTicket: null,
      upsertEntry: (entry) => {
        let bonus = 0;
        set((state) => {
          const exists = state.entries.some((item) => item.id === entry.id);
          const entries = exists ? state.entries.map((item) => (item.id === entry.id ? entry : item)) : [entry, ...state.entries];
          let wallet = state.wallet;
          if (!wallet.writingBonusDates.includes(entry.date)) {
            const streak = writingStreak(streakDates(entries));
            bonus = writingBonus(streak);
            const outfits = streakOutfitIds(streak);
            wallet = {
              ...wallet,
              coins: wallet.coins + bonus,
              writingBonusDates: [...wallet.writingBonusDates, entry.date],
              ownedOutfitIds: Array.from(new Set([...wallet.ownedOutfitIds, ...outfits])),
            };
          }
          return { entries, wallet };
        });
        return bonus;
      },
      deleteEntry: (id) => {
        set((state) => ({ entries: state.entries.filter((entry) => entry.id !== id) }));
        const next = get();
        void pruneUnusedPhotos(next.entries, next.settings.room);
        void pruneUnusedVoiceNotes(next.entries);
      },
      patchSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),
      setBuddy: (buddyId) => set((state) => ({ settings: { ...state.settings, buddyId } })),
      toggleOutfit: (outfitId) => {
        const outfit = getOutfit(outfitId);
        const { settings, wallet } = get();
        if (!outfit) return { ok: false, message: 'That accessory does not exist.' };
        if (!canEquipOutfit(outfit, wallet)) return { ok: false, message: outfit.hint };
        const equipped = settings.outfitIds.includes(outfitId);
        const next = equipped
          ? settings.outfitIds.filter((id) => id !== outfitId)
          : [...settings.outfitIds.filter((id) => getOutfit(id)?.slot !== outfit.slot), outfitId];
        set({ settings: { ...settings, outfitIds: next } });
        return { ok: true, message: equipped ? `Put away the ${outfit.name}.` : `${outfit.name} is on.` };
      },
      buySticker: (stickerId) => {
        const sticker = getSticker(stickerId);
        const wallet = get().wallet;
        const settings = get().settings;
        if (!sticker || sticker.unlock !== 'coins') return { ok: false, message: 'This one is not sold for coins.' };
        if (wallet.ownedStickerIds.includes(sticker.id)) return { ok: false, message: 'Already in the album.' };
        const pack = getPack(sticker.packId);
        if (pack?.premium && !wallet.premium && !wallet.ownedPackIds.includes(pack.id)) return { ok: false, message: 'That pack is Diary Plus.' };
        if (isSeasonalPack(sticker.packId) && !wallet.ownedPackIds.includes(sticker.packId)) {
          const birthday = birthdayFrom(settings.birthdayMonth, settings.birthdayDay);
          if (!packOnSale(sticker.packId, shopToday(settings.debugDate), birthday)) return { ok: false, message: 'That pack is between seasons.' };
        }
        if (wallet.coins < sticker.price) return { ok: false, message: `You need ${sticker.price} coins.` };
        set({
          wallet: {
            ...wallet,
            coins: wallet.coins - sticker.price,
            ownedStickerIds: [...wallet.ownedStickerIds, sticker.id],
          },
        });
        return { ok: true, message: `${sticker.name} is yours.` };
      },
      buyPack: (packId) => {
        const wallet = get().wallet;
        const settings = get().settings;
        const birthday = birthdayFrom(settings.birthdayMonth, settings.birthdayDay);
        const result = applyPackPurchase(packId, wallet, { today: shopToday(settings.debugDate), birthday });
        if (!result.ok) return { ok: false, message: result.message };
        set({ wallet: result.wallet });
        return { ok: true, message: result.message };
      },
      buyOutfit: (outfitId) => {
        const outfit = getOutfit(outfitId);
        const wallet = get().wallet;
        if (!outfit || outfit.unlock !== 'coins' || !outfit.price) return { ok: false, message: 'This one is not for sale.' };
        if (wallet.ownedOutfitIds.includes(outfit.id)) return { ok: false, message: 'Already in the wardrobe.' };
        if (wallet.coins < outfit.price) return { ok: false, message: `You need ${outfit.price} coins.` };
        set({
          wallet: {
            ...wallet,
            coins: wallet.coins - outfit.price,
            ownedOutfitIds: [...wallet.ownedOutfitIds, outfit.id],
          },
        });
        return { ok: true, message: `${outfit.name} is in the wardrobe.` };
      },
      grantReward: (reward, game) =>
        set((state) => {
          const ownedStickerIds = reward.stickerId
            ? Array.from(new Set([...state.wallet.ownedStickerIds, reward.stickerId]))
            : state.wallet.ownedStickerIds;
          const ownedOutfitIds = reward.outfitId
            ? Array.from(new Set([...state.wallet.ownedOutfitIds, reward.outfitId]))
            : state.wallet.ownedOutfitIds;
          const dropDates = game ? { ...state.wallet.dropDates, [game]: todayKey() } : state.wallet.dropDates;
          return {
            wallet: {
              ...state.wallet,
              coins: state.wallet.coins + reward.coins,
              ownedStickerIds,
              ownedOutfitIds,
              dropDates,
            },
          };
        }),
      peekLoginReward: () => {
        // Shows the gift without granting it: the coins and sticker land only
        // when the reader taps Collect (collectLoginReward).
        const today = todayKey();
        const wallet = get().wallet;
        const settings = get().settings;
        const progress = loginProgress(wallet.lastLoginDate, wallet.loginStreak, today);
        if (progress.claimed) return { ok: false, message: 'Today’s visit gift is already open.' };
        const draft = LOGIN_REWARDS[progress.dayIndex];
        const birthday = birthdayFrom(settings.birthdayMonth, settings.birthdayDay);
        const reward = resolveReward(draft, rewardPoolFor(settings.debugDate, birthday), wallet.ownedStickerIds, wallet.ownedOutfitIds);
        return { ok: true, reward, message: reward.detail };
      },
      collectLoginReward: (reward) => {
        const today = todayKey();
        const wallet = get().wallet;
        const progress = loginProgress(wallet.lastLoginDate, wallet.loginStreak, today);
        if (progress.claimed) return { ok: false, message: 'Today’s visit gift is already open.' };
        set({
          wallet: {
            ...wallet,
            coins: wallet.coins + reward.coins,
            loginStreak: progress.nextStreak,
            lastLoginDate: today,
            ownedStickerIds: reward.stickerId ? Array.from(new Set([...wallet.ownedStickerIds, reward.stickerId])) : wallet.ownedStickerIds,
            ownedOutfitIds: reward.outfitId ? Array.from(new Set([...wallet.ownedOutfitIds, reward.outfitId])) : wallet.ownedOutfitIds,
          },
        });
        return { ok: true, reward, message: reward.detail };
      },
      claimLogin: () => {
        const peeked = get().peekLoginReward();
        if (!peeked.ok || !peeked.reward) return peeked;
        return get().collectLoginReward(peeked.reward);
      },
      markSpin: (date) => set((state) => ({ wallet: { ...state.wallet, lastSpinDate: date } })),
      applyPurchase: (productId) => {
        const product = getProduct(productId);
        if (!product) return { ok: false, message: 'Unknown product.' };
        const wallet = get().wallet;
        set({
          wallet: {
            ...wallet,
            premium: product.kind === 'premium' ? true : wallet.premium,
            coins: wallet.coins + (product.coins ?? 0),
            purchases: [...wallet.purchases, { productId, at: Date.now(), mock: true }],
          },
        });
        return { ok: true, message: product.kind === 'premium' ? 'Diary Plus is unlocked on this device.' : `${product.coins} coins added.` };
      },
      restorePremium: () => {
        const wallet = get().wallet;
        const premium = wallet.purchases.some((purchase) => getProduct(purchase.productId)?.kind === 'premium') || wallet.premium;
        if (premium && !wallet.premium) set({ wallet: { ...wallet, premium: true } });
        return premium;
      },
      removeSamples: () => set((state) => ({ entries: state.entries.filter((entry) => !entry.sample) })),
      dismissNudge: (date) => set((state) => ({ settings: { ...state.settings, dismissedNudgeDate: date } })),
      importSnapshot: (raw) => {
        const snapshot = asSnapshot(raw);
        if (!snapshot) return { ok: false, message: 'That file is not a Diary App backup.' };
        const restored = restoreSavedDesigns(snapshot.settings, snapshot.entries, snapshot.books ?? snapshot.settings.books);
        set({
          settings: { ...defaultSettings(), ...restored.settings, photosMigrated: false },
          entries: restored.entries,
          wallet: { ...defaultWallet(), ...snapshot.wallet },
        });
        void get().migratePhotos();
        void get().migrateVoiceNotes();
        return { ok: true, message: 'Backup restored on this device.' };
      },
      resetBook: () => {
        set(initialData());
        const next = get();
        void pruneUnusedPhotos(next.entries, next.settings.room);
        void pruneUnusedVoiceNotes(next.entries);
      },
      setActiveBook: (bookId) =>
        set((state) => {
          const book = state.settings.books.find((item) => item.id === bookId);
          if (!book) return state;
          return { settings: { ...state.settings, activeBookId: book.id, themeId: book.themeId } };
        }),
      addBook: (title) =>
        set((state) => {
          const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `book-${Date.now()}`;
          if (state.settings.books.some((book) => book.id === id)) return state;
          const book = { id, title: title.trim() || 'New book', themeId: state.settings.themeId };
          return { settings: { ...state.settings, books: [...state.settings.books, book], activeBookId: id } };
        }),
      markBackup: (iso) => set((state) => ({ settings: { ...state.settings, lastBackupAt: iso } })),
      setBookDesign: (design) =>
        set((state) => ({
          settings: {
            ...state.settings,
            books: state.settings.books.map((book) => (book.id === state.settings.activeBookId ? { ...book, design } : book)),
          },
        })),
      rememberPageDesign: (design) => set({ pageDesignSeed: design }),
      offerPageDesign: (entryId, design) =>
        set((state) => ({
          pageDesignTicket: { token: Date.now(), entryId, design },
          entries: state.entries.some((entry) => entry.id === entryId)
            ? state.entries.map((entry) => (entry.id === entryId ? { ...entry, design: design ?? undefined, updatedAt: Date.now() } : entry))
            : state.entries,
        })),
      migratePhotos: async () => {
        if (inflightPhotoMigration) return inflightPhotoMigration;
        inflightPhotoMigration = (async () => {
          const current = get();
          const needsScan = !current.settings.photosMigrated || hasInlineBase64Photos(current.entries, current.settings.room);
          if (!needsScan) return;
          if (!hasInlineBase64Photos(current.entries, current.settings.room)) {
            set((state) => ({ settings: { ...state.settings, photosMigrated: true } }));
            return;
          }
          const replacements = new Map<string, string>();
          const result = await migrateBookPhotos(
            { entries: current.entries, room: current.settings.room },
            async (dataUrl) => {
              const ref = await savePhotoDataUrl(dataUrl);
              replacements.set(dataUrl, ref);
              return ref;
            },
          );
          set((state) => {
            if (replacements.size === 0) {
              return result.failedCount === 0 ? { settings: { ...state.settings, photosMigrated: true } } : state;
            }
            const mapUri = (uri: string) => replacements.get(uri) ?? uri;
            const entries = state.entries.map((entry) => {
              const hasMatch =
                entry.photos.some((uri) => replacements.has(uri)) ||
                Boolean(entry.photoPlacements?.some((photo) => replacements.has(photo.uri)));
              if (!hasMatch) return entry;
              return {
                ...entry,
                photos: entry.photos.map(mapUri),
                ...(entry.photoPlacements
                  ? {
                      photoPlacements: entry.photoPlacements.map((photo) => ({
                        ...photo,
                        uri: mapUri(photo.uri),
                      })),
                    }
                  : {}),
              };
            });
            const room = {
              ...state.settings.room,
              items: state.settings.room.items.map((item) =>
                item.photo && replacements.has(item.photo) ? { ...item, photo: mapUri(item.photo) } : item,
              ),
            };
            return {
              entries,
              settings: {
                ...state.settings,
                room,
                photosMigrated: result.failedCount === 0,
              },
            };
          });
        })().finally(() => {
          inflightPhotoMigration = null;
        });
        return inflightPhotoMigration;
      },
      migrateVoiceNotes: async () => {
        if (inflightVoiceMigration) return inflightVoiceMigration;
        inflightVoiceMigration = (async () => {
          const entries = get().entries;
          if (!entries.some((entry) => voiceNeedsStoring(entry.voiceNote, Platform.OS))) return;
          const { replacements } = await storeVoiceNotes(entries, Platform.OS, saveVoiceNote);
          if (replacements.size > 0) set((state) => ({ entries: applyVoiceReplacements(state.entries, replacements) }));
        })().finally(() => {
          inflightVoiceMigration = null;
        });
        return inflightVoiceMigration;
      },
      snapshot: () => {
        const { settings, entries, wallet } = get();
        return { version: 2, exportedAt: new Date().toISOString(), settings, entries, wallet, books: settings.books };
      },
    }),
    {
      name: 'diary-app-v1',
      storage: createJSONStorage(() => vaultStorage),
      version: 1,
      partialize: (state) => ({ settings: state.settings, entries: state.entries, wallet: state.wallet }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<DiaryData>;
        return {
          ...current,
          settings: { ...defaultSettings(), ...saved.settings },
          entries: saved.entries ?? current.entries,
          wallet: { ...defaultWallet(), ...saved.wallet },
        };
      },
    },
  ),
);

/**
 * Cross-tab sync (web): zustand/persist writes the whole diary on every
 * change, so a second open tab used to silently overwrite the first tab's
 * coins, purchases and pal choice with its stale copy. When another tab
 * writes, merge its snapshot into this tab instead of clobbering or being
 * clobbered. Encrypted-at-rest snapshots (`enc1:`) are skipped — the other
 * tab's own copy is already correct there.
 */
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (event) => {
    if (event.key !== 'diary-app-v1' || !event.newValue || event.newValue.startsWith('enc1:')) return;
    try {
      const parsed = JSON.parse(event.newValue) as { state?: Partial<DiaryData> };
      const incoming = parsed.state;
      if (!incoming || !incoming.settings || !incoming.wallet || !Array.isArray(incoming.entries)) return;
      const current = useDiary.getState();
      const local: DiaryData = { settings: current.settings, entries: current.entries, wallet: current.wallet };
      if (JSON.stringify(local) === JSON.stringify(incoming)) return;
      const merged = mergeDiaryData(local, {
        settings: { ...defaultSettings(), ...incoming.settings },
        entries: incoming.entries,
        wallet: { ...defaultWallet(), ...incoming.wallet },
      });
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        useDiary.setState(merged);
      }
    } catch {
      // A half-written or foreign value is not worth disturbing the diary for.
    }
  });
}

export function useHydrated(): boolean {
  const [ready, setReady] = useState(useDiary.persist.hasHydrated());
  useEffect(() => {
    const unsub = useDiary.persist.onFinishHydration(() => setReady(true));
    if (useDiary.persist.hasHydrated()) setReady(true);
    return unsub;
  }, []);
  return ready;
}

export function entriesOn(entries: DiaryEntry[], date: string): DiaryEntry[] {
  return entries.filter((entry) => entry.date === date).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function setTheme(themeId: ThemeId) {
  useDiary.getState().patchSettings({ themeId });
}
