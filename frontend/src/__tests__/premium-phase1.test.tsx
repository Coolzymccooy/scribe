// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout, type LayoutProps } from '../shell/Layout';
import { navigationItems, isNavigationActive } from '../shell/navigation';
import { HomeView, type HomeViewProps } from '../features/HomeView';
import { RecorderView, type RecorderViewProps } from '../features/RecorderView';
import AuthScreen from '../components/AuthScreen';
import { IntegrationsView } from '../features/IntegrationsView';
import { MeetingType, type MeetingNote } from '../types';
import { DashboardView, type DashboardViewProps } from '../features/DashboardView';

let container: HTMLDivElement;
let root: Root;
const noOp = vi.fn();
const asyncNoOp = vi.fn(async () => { });
function render(node: React.ReactNode) { act(() => root.render(node)); }
function button(text: string) { const found = [...container.querySelectorAll('button')].find(b => b.textContent?.trim() === text); if (!found) throw new Error(`Missing button: ${text}`); return found; }
function click(text: string) { act(() => button(text).click()); }
function input(element: HTMLInputElement, value: string) { act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); }); }
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function() { this.open = true; };
  HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new Event('close')); };
});
afterEach(() => { act(() => root.unmount()); container.remove(); });
const shellProps = (): LayoutProps => ({ children: <p>Actual content</p>, view: 'landing', setView: vi.fn(), theme: 'light', setTheme: vi.fn(), searchQuery: '', setSearchQuery: vi.fn(), toast: null, accountLabel: 'fixture@example.test', onSignOut: vi.fn() });
const meeting: MeetingNote = { id: 'fixture', title: 'Synthetic regression meeting', date: '2026-01-01T12:00:00Z', duration: 60, type: MeetingType.STAND_UP, transcript: [], tags: [], accentPreference: 'standard', chatHistory: [], syncStatus: 'local' };

describe('premium navigation and shell', () => {
  it('lists all real top-level views and no proposed destinations', () => {
    expect(navigationItems.map(i => i.view)).toEqual(['landing', 'dashboard', 'recorder', 'team', 'integrations', 'analytics', 'help', 'settings']);
    expect(isNavigationActive('details', 'dashboard')).toBe(true);
    expect(isNavigationActive('details', 'landing')).toBe(false);
  });
  it('routes every desktop destination through the real setView callback', () => {
    const props = shellProps(); render(<Layout {...props} />);
    for (const item of navigationItems) {
      const target = [...container.querySelectorAll('.premium-sidebar nav button')].find(b => b.textContent?.includes(item.label)) as HTMLButtonElement;
      act(() => target.click()); expect(props.setView).toHaveBeenLastCalledWith(item.view);
    }
  });
  it('provides mobile More with every destination, closes on selection and returns focus', () => {
    const props = shellProps(); render(<Layout {...props} />); click('☰More');
    const dialog = container.querySelector('dialog')!; expect(dialog.open).toBe(true);
    const item = [...dialog.querySelectorAll('button')].find(b => b.textContent?.includes('Settings'))!;
    act(() => item.click()); expect(props.setView).toHaveBeenCalledWith('settings'); expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(container.querySelector('[aria-haspopup=dialog]'));
  });
  it('preserves mobile search, routes results to Library and applies both theme classes', () => {
    const props = shellProps(); render(<Layout {...props} />);
    input(container.querySelector('input[type=search]')!, 'design review');
    expect(props.setSearchQuery).toHaveBeenCalledWith('design review'); expect(props.setView).toHaveBeenCalledWith('dashboard');
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Switch to dark theme"]')!.click()); expect(props.setTheme).toHaveBeenCalledWith('dark');
    render(<Layout {...props} theme="dark" />); expect(document.documentElement.classList.contains('dark')).toBe(true); expect(document.documentElement.classList.contains('light')).toBe(false);
  });
  it('keeps recording return reachable and hides the mobile navigation while capturing', () => {
    render(<Layout {...shellProps()} view="recorder" isRecording />); expect(container.querySelector('.premium-mobile-nav')).toBeNull(); expect(button('Return to recording')).toBeTruthy();
  });
  it('preserves sign-out busy gating and announces real toast messages', () => {
    const props = shellProps(); render(<Layout {...props} isAuthBusy toast={{ message: 'Upload failed', type: 'info' }} />);
    expect(button('Sign out').disabled).toBe(true); expect(container.querySelector('[role=status]')?.textContent).toBe('Upload failed');
    render(<Layout {...props} />); click('Sign out'); expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('real-data home', () => {
  function props(): HomeViewProps { return { meetings: [meeting], setView: vi.fn(), onOpenMeeting: vi.fn(), recoveryCount: 0, recoverySessionId: null, restoringSessionId: null, onRecover: vi.fn(async () => { }), onDiscardRecovery: vi.fn(async () => { }) }; }
  it('uses actual meeting identity and does not invent records for an empty library', () => {
    const p = props(); render(<HomeView {...p} />); act(() => container.querySelector<HTMLButtonElement>('.premium-meeting-row')!.click()); expect(p.onOpenMeeting).toHaveBeenCalledWith('fixture');
    render(<HomeView {...p} meetings={[]} />); expect(container.querySelector('.premium-meeting-row')).toBeNull(); expect(container.textContent).toContain('Your first conversation');
  });
  it('retains capture/upload/help entry points and exact recovery IDs', () => {
    const p = props(); render(<HomeView {...p} recoveryCount={1} recoverySessionId="session_fixture" />);
    click('New recording'); expect(p.setView).toHaveBeenLastCalledWith('recorder'); click('Upload audio'); expect(p.setView).toHaveBeenLastCalledWith('recorder');
    click('Recover'); expect(p.onRecover).toHaveBeenCalledWith('session_fixture'); click('Dismiss'); expect(p.onDiscardRecovery).toHaveBeenCalledWith('session_fixture');
  });
});

function libraryProps(): DashboardViewProps { return { cloudMeetings: [], filteredTeamFeed: [], formatDurationHMS: () => '1 min', formatRecordedAt: () => '1 Jan', formatTime: () => '01:00', isOnline: true, personalMeetings: [{ ...meeting, status: 'failed' }], retryRecording: vi.fn(async () => { }), setEnterpriseDetail: noOp, setMeetings: vi.fn(), setSelectedMeetingId: vi.fn(), setTeamFeedDateRange: noOp, setTeamFeedFilter: noOp, setView: vi.fn(), setWorkspaceTab: vi.fn(), showToast: vi.fn(), syncToCloud: vi.fn(async () => { }), teamFeedDateRange: 'all', teamFeedFilter: '', teamFeedMeetings: [], Tooltip: () => null, workspaceTab: 'personal' }; }
describe('extracted Library actions', () => {
  it('pins the actual record without opening it or dropping its fields', () => {
    const p = libraryProps(); render(<DashboardView {...p} />); act(() => container.querySelector<HTMLButtonElement>('[aria-label="Pin recording"]')!.click());
    expect(p.setSelectedMeetingId).not.toHaveBeenCalled(); const updater = (p.setMeetings as ReturnType<typeof vi.fn>).mock.calls[0][0] as (ms: MeetingNote[]) => MeetingNote[];
    expect(updater([meeting])).toEqual([{ ...meeting, starred: true }]);
  });
  it('retains lifecycle tabs and offline retry refusal, then retries the actual record online', async () => {
    const p = libraryProps(); render(<DashboardView {...p} isOnline={false} />); click('Retry'); expect(p.retryRecording).not.toHaveBeenCalled(); expect(p.showToast).toHaveBeenCalled();
    render(<DashboardView {...p} />); await act(async () => button('Retry').click()); expect(p.retryRecording).toHaveBeenCalledWith(p.personalMeetings[0]);
    click('Completed'); expect(p.setWorkspaceTab).toHaveBeenCalledWith('cloud');
  });
  it('does not imply transcription completion is backup, and keyboard opening keeps the record ID', () => {
    const p = libraryProps(); render(<DashboardView {...p} workspaceTab="cloud" cloudMeetings={[{ ...meeting, status: 'completed', audioUploaded: false }]} />);
    expect(container.textContent).toContain('Upload not confirmed'); expect(container.textContent).not.toContain('Verified');
    act(() => container.querySelector('[role=group]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); expect(p.setSelectedMeetingId).toHaveBeenCalledWith('fixture'); expect(p.setView).toHaveBeenCalledWith('details');
  });
});

const phases: RecorderViewProps['PROCESSING_PHASES'] = [
  { key: 'finalize', label: 'Finalizing audio', detail: 'Sealing capture chunks and preparing payload.' },
  { key: 'transcribe', label: 'Transcribing speech', detail: 'Converting conversation audio into speaker text.' },
  { key: 'summarize', label: 'Generating summary', detail: 'Extracting decisions, actions, and key points.' },
  { key: 'publish', label: 'Publishing result', detail: 'Saving your meeting note and opening details.' },
];
function recorderProps(): RecorderViewProps {
  return {
    accentMode: 'standard', activeProcessingIndex: 0, activeProcessingPhase: null, analyserRef: { current: null }, audioInputDevices: [], clearDisplayStream: vi.fn(), diagnosticsEnabled: false, diagnosticsLoading: false, diagnosticsNote: null, discardRecoverySession: asyncNoOp, finalCaptions: [], formatTime: () => '00:00', gateSensitivity: 45, getBadgeClass: () => 'border-slate-500/40 bg-slate-500/20 text-slate-300', handleShareMeetingAudio: vi.fn(async () => { }), handleUploadAudio: vi.fn(async () => { }), hasSystemDiagnosticsInput: false, inputSource: 'Studio Mic', interimCaption: '', isOnline: true, isProcessing: false, isRecording: false, latestRecoverySessionId: null, liveTranscriptSupported: true, micConfidenceState: 'idle', micLevel: 0, PROCESSING_PHASES: phases, processingProgressPercent: 0, recordingTime: 0, recoverSession: asyncNoOp, refreshAudioInputs: asyncNoOp, restoringSessionId: null, selectedMicDeviceId: 'default', setAccentMode: noOp, setGateSensitivity: noOp, setInputSource: noOp, setSelectedMicDeviceId: noOp, shareMeetingAudio: false, sortedRecoverySessions: [], startDiagnostics: vi.fn(async () => { }), startRecording: vi.fn(async () => { }), stopDiagnostics: vi.fn(), stopRecording: vi.fn(async () => { }), systemConfidenceState: 'idle', systemLevel: 0,
  };
}
describe('extracted capture controls', () => {
  it('forwards recording, mic diagnostics and separate system audio actions', () => {
    const p = recorderProps(); render(<RecorderView {...p} />); click('Test mic'); expect(p.startDiagnostics).toHaveBeenCalledTimes(1);
    const share = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Share meeting audio'))!; act(() => share.click()); expect(p.handleShareMeetingAudio).toHaveBeenCalledTimes(1);
    const record = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Record') && !b.textContent?.includes('Recover'))!; act(() => record.click()); expect(p.startRecording).toHaveBeenCalledTimes(1);
  });
  it('keeps Stop wired while capturing, with browser captions and no fake pause', () => {
    const p = recorderProps(); render(<RecorderView {...p} isRecording finalCaptions={['Synthetic caption']} interimCaption="Current words" />);
    const stop = container.querySelector<HTMLButtonElement>('[aria-label="Stop recording"]') || [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Stop Recording'));
    expect(stop).toBeTruthy(); act(() => stop!.click()); expect(p.stopRecording).toHaveBeenCalledTimes(1); expect(container.textContent).toContain('Current words'); expect(container.textContent).not.toContain('Pause');
  });
  it('both file inputs forward the original File object, not specimen data', async () => {
    const p = recorderProps(); render(<RecorderView {...p} />); const file = new File(['synthetic bytes'], 'fixture.webm', { type: 'audio/webm' });
    for (const field of container.querySelectorAll('input[type=file]')) { Object.defineProperty(field, 'files', { value: [file], configurable: true }); await act(async () => field.dispatchEvent(new Event('change', { bubbles: true }))); }
    expect(p.handleUploadAudio).toHaveBeenCalledTimes(2); expect(p.handleUploadAudio).toHaveBeenCalledWith(file);
  });
});

describe('authentication and connection boundaries', () => {
  const authProps = () => ({ isBusy: false, error: null, notice: null, firebaseConfigured: true, onGoogleSignIn: vi.fn(), onEmailSignIn: vi.fn(async () => { }), onEmailSignUp: asyncNoOp, onResetPassword: asyncNoOp, onResendVerification: asyncNoOp });
  it('submits real sign-in callbacks and retains Google and password reset', async () => {
    const p = authProps(); render(<AuthScreen {...p} />); input(container.querySelector('input[type=email]')!, 'fixture@example.test'); input(container.querySelector('input[type=password]')!, 'synthetic-test-only');
    await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); expect(p.onEmailSignIn).toHaveBeenCalledWith('fixture@example.test', 'synthetic-test-only');
    click('Continue with Google'); expect(p.onGoogleSignIn).toHaveBeenCalledTimes(1); click('Reset'); expect(button('Send reset email')).toBeTruthy(); expect(container.textContent).toContain('automatic cloud upload');
  });
  it('keeps signup validation and verification controls without provider calls', () => {
    render(<AuthScreen {...authProps()} verificationHint="Verify your email" />); expect(button("I've verified - continue").disabled).toBe(true); expect(button('Re-send verification').disabled).toBe(true);
    click('Create account'); expect(container.querySelector('input[autocomplete=new-password]')).toBeTruthy();
  });
  it('does not claim fake connector success; real calendar OAuth remains wired', () => {
    const oauth = vi.fn(async () => { }), toast = vi.fn(); render(<IntegrationsView calendarProviders={[{ id: 'google', name: 'Google', icon: '', description: 'Calendar', connected: false }]} integrations={[{ id: 'slack', name: 'Slack', icon: '', connected: false }, { id: 'zoom', name: 'Zoom', icon: '', connected: false }]} setIntegrations={noOp} showToast={toast} startOAuth={oauth} Tooltip={() => null} />);
    click('Connect'); expect(oauth).toHaveBeenCalledWith('google'); click('Setup guidance'); expect(toast).toHaveBeenCalled(); expect(noOp).not.toHaveBeenCalled(); expect(button('Not available').disabled).toBe(true);
  });
});
