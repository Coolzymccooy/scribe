import help from '../assets/icons/circle-help.svg';
import analytics from '../assets/icons/history.svg';
import home from '../assets/icons/house.svg';
import library from '../assets/icons/library.svg';
import mic from '../assets/icons/mic.svg';
import settings from '../assets/icons/settings.svg';
import integrations from '../assets/icons/sliders-horizontal.svg';
import team from '../assets/icons/users.svg';
import type { ViewState } from '../types';
export const navigationIcons: Partial<Record<ViewState, string>> = { landing: home, dashboard: library, recorder: mic, team, integrations, analytics, help, settings };

// Only destinations implemented by the real application belong in navigation.
export const navigationItems: ReadonlyArray<{ view: ViewState; label: string; symbol: string }> = [
  { view: 'landing', label: 'Home', symbol: '⌂' },
  { view: 'dashboard', label: 'Library', symbol: '▤' },
  { view: 'recorder', label: 'Record', symbol: '♩' },
  { view: 'team', label: 'Organisation', symbol: '♧' },
  { view: 'integrations', label: 'Integrations', symbol: '⇄' },
  { view: 'analytics', label: 'Analytics', symbol: '▥' },
  { view: 'help', label: 'Help & support', symbol: '?' },
  { view: 'settings', label: 'Settings', symbol: '⚙' },
];
export function isNavigationActive(current: ViewState, target: ViewState): boolean {
  return current === target || (current === 'details' && target === 'dashboard');
}
