import { Platform } from 'react-native';

type HapticsModule = typeof import('expo-haptics');

async function haptics(): Promise<HapticsModule | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-haptics');
  } catch {
    return null;
  }
}

export async function lightTap(): Promise<void> {
  try {
    const Haptics = await haptics();
    await Haptics?.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Haptics are optional.
  }
}

/** The faint click of a wheel or picker passing a notch. */
export async function selectionTap(): Promise<void> {
  try {
    const Haptics = await haptics();
    await Haptics?.selectionAsync();
  } catch {
    // Haptics are optional.
  }
}

export async function successTap(): Promise<void> {
  try {
    const Haptics = await haptics();
    await Haptics?.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Haptics are optional.
  }
}

export async function warningTap(): Promise<void> {
  try {
    const Haptics = await haptics();
    await Haptics?.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Haptics are optional.
  }
}
