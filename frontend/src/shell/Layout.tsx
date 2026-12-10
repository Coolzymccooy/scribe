import React, { useEffect, useRef, useState } from 'react';
import logo from '../assets/scribeai-logo.png';
import type { Theme, ViewState } from '../types';
import { isNavigationActive, navigationIcons, navigationItems } from './navigation';

export type LayoutProps = {
  children: React.ReactNode;
  view: ViewState;
  setView: (view: ViewState) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  toast: { message: string; type: 'success' | 'info' } | null;
  accountLabel?: string;
  onSignOut?: () => void;
  isAuthBusy?: boolean;
  isRecording?: boolean;
};

export function Layout({ children, view, setView, theme, setTheme, searchQuery, setSearchQuery, toast, accountLabel, onSignOut, isAuthBusy = false, isRecording = false }: LayoutProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    root.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (moreOpen && dialog && !dialog.open) dialog.showModal();
    else if (!moreOpen && dialog?.open) dialog.close();
  }, [moreOpen]);
  useEffect(() => { contentRef.current?.scrollTo?.({ top: 0 }); }, [view]);
  const navigate = (target: ViewState) => { setView(target); setMoreOpen(false); };
  const brand = <><img src={logo} alt="" /><span><strong>ScribeAI</strong><small>by Tiwaton</small></span></>;
  const navButton = (item: typeof navigationItems[number]) => <button key={item.view} type="button" aria-current={isNavigationActive(view, item.view) ? 'page' : undefined} onClick={() => navigate(item.view)}><span aria-hidden="true"><img className="premium-nav-icon" src={navigationIcons[item.view]} alt="" /></span>{item.label}</button>;
  return <div className={`machine-shell premium-shell ${isRecording ? 'is-recording' : ''}`}>
    <a className="skip-link" href="#workspace-content">Skip to content</a>
    <aside className="premium-sidebar">
      <button className="premium-brand" onClick={() => navigate('landing')} aria-label="ScribeAI Home">{brand}</button>
      <p className="premium-workspace-label">Your workspace</p>
      <nav className="premium-navigation" aria-label="Workspace navigation">{navigationItems.map(navButton)}</nav>
      <div className="premium-account"><span>{accountLabel || 'Personal workspace'}</span>{onSignOut && <button type="button" onClick={onSignOut} disabled={isAuthBusy}>Sign out</button>}</div>
    </aside>
    <div className="premium-main">
      <header className="premium-topbar">
        <button className="premium-brand mobile-brand" onClick={() => navigate('landing')} aria-label="ScribeAI Home">{brand}</button>
        <span className="premium-breadcrumb">Workspace <span aria-hidden="true">/</span> {view === 'details' ? 'Meeting' : navigationItems.find(i => i.view === view)?.label}</span>
        <label className="premium-search"><span className="sr-only">Search your library</span><input type="search" placeholder="Search your library" value={searchQuery} onChange={e => { setSearchQuery(e.target.value); if (view !== 'dashboard') navigate('dashboard'); }} /><span aria-hidden="true">⌕</span></label>
        <button type="button" className="premium-theme" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀' : '☾'}</button>
        <button type="button" className="premium-record premium-primary" onClick={() => navigate('recorder')}>{isRecording ? 'Return to recording' : 'New recording'}</button>
      </header>
      <main ref={contentRef} tabIndex={-1} id="workspace-content" className="premium-content">{children}</main>
    </div>
    {!isRecording && <nav className="premium-mobile-nav" aria-label="Mobile navigation">{navigationItems.filter(i => ['landing', 'dashboard', 'recorder'].includes(i.view)).map(navButton)}<button ref={openerRef} type="button" aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}><span aria-hidden="true">☰</span>More</button></nav>}
    <dialog ref={dialogRef} className="premium-more" onKeyDown={e => {
      if (e.key !== 'Tab') return;
      const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),a[href]')).filter(el => el.getClientRects().length > 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }} aria-labelledby="more-title" onCancel={() => setMoreOpen(false)} onClose={() => { setMoreOpen(false); openerRef.current?.focus(); }} onClick={e => { if (e.target === e.currentTarget) setMoreOpen(false); }}>
      <div><header><h2 id="more-title">Your workspace</h2><button autoFocus type="button" onClick={() => setMoreOpen(false)}>Close</button></header><nav className="premium-navigation" aria-label="More navigation">{navigationItems.map(navButton)}</nav><p className="premium-account">{accountLabel}</p>{onSignOut && <button type="button" onClick={onSignOut} disabled={isAuthBusy}>Sign out</button>}</div>
    </dialog>
    {toast && <div className="premium-toast" role="status">{toast.message}</div>}
  </div>;
}
