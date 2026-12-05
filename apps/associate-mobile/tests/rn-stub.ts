import { createElement, type ReactNode } from 'react';

function sanitizeProps(
  rnTag: string,
  {
    children,
    style: _style,
    onPress: _onPress,
    accessibilityRole,
    accessibilityLabel,
    numberOfLines: _numberOfLines,
    activeOpacity: _activeOpacity,
    ...rest
  }: {
    children?: ReactNode;
    accessibilityRole?: string;
    accessibilityLabel?: string;
    [k: string]: unknown;
  },
) {
  return {
    'data-rn': rnTag,
    ...(accessibilityRole ? { role: accessibilityRole } : {}),
    ...(accessibilityLabel ? { 'aria-label': accessibilityLabel } : {}),
    ...rest,
  };
}

export const View = (props: { children?: ReactNode; [k: string]: unknown }) =>
  createElement('div', sanitizeProps('View', props), props.children);

export const Text = (props: { children?: ReactNode; [k: string]: unknown }) =>
  createElement('span', sanitizeProps('Text', props), props.children);

export const Pressable = (props: { children?: ReactNode; [k: string]: unknown }) =>
  createElement('button', sanitizeProps('Pressable', props), props.children);

export const ActivityIndicator = () => createElement('span', { 'data-rn': 'ActivityIndicator' }, 'Loading...');

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
};

export const Platform = {
  OS: 'ios',
};

export const NativeModules: Record<string, unknown> = {};

export class NativeEventEmitter {
  addListener() {
    return { remove() {} };
  }
  removeAllListeners() {}
}
