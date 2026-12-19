import { AlertTriangle, Menu, MoreHorizontal, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { CreatorProfile, PageId } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import {
  getNavItem,
  MOBILE_PRIMARY_TABS,
  NAV_GROUPS,
  NAV_ITEMS,
} from './navigationConfig';

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  profile: CreatorProfile;
  userEmail?: string | null;
  headerAction?: ReactNode;
  remoteStatusBanner?: ReactNode;
  storageWarning?: string | null;
  onDismissStorageWarning?: () => void;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  profile,
  userEmail,
  headerAction,
  remoteStatusBanner,
  storageWarning,
  onDismissStorageWarning,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentItem = getNavItem(activePage);
  const isMoreActive = !MOBILE_PRIMARY_TABS.includes(activePage);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSelectPage = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen w-full bg-[#0B0D10] text-[#F1F3F6]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[248px] lg:flex-col border-r border-[#232833] bg-[#0D1015]">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-[#232833]">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E5483A] text-white">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <path d="M8 6.5v11l9-5.5-9-5.5Z" />
            </svg>
          </div>
          <span className="font-display text-[15px] font-semibold tracking-tight text-[#F1F3F6] whitespace-nowrap truncate">
            Growth Partner
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group);
            return (
              <div key={group}>
                <div className="px-3 pb-2 text-[11px] font-medium text-[#768195]">
                  {group}
                </div>
                <ul className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = item.id === activePage;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectPage(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex w-full min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5483A] cursor-pointer ${
                            active
                              ? 'bg-[#171B22] text-[#F1F3F6]'
                              : 'text-[#A3ADBD] hover:bg-[#12151B] hover:text-[#F1F3F6]'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[#E5483A]' : 'text-[#768195]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[#232833] p-4">
          <button
            type="button"
            onClick={() => handleSelectPage('settings')}
            className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-[#12151B] focus-visible:outline-2 focus-visible:outline-[#E5483A] cursor-pointer"
          >
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              sizeClass="h-9 w-9 text-xs"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-[#F1F3F6]">
                {profile.displayName}
              </div>
              <div className="truncate text-xs text-[#768195]">
                {userEmail ?? 'Local workspace · Phase 2.1'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        {/* Top Bar (compact 52px on mobile, 64px on desktop) */}
        <header className="sticky top-0 z-30 flex h-[52px] lg:h-16 items-center justify-between gap-4 border-b border-[#232833] bg-[#0B0D10]/95 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-lg text-[#A3ADBD] transition-colors hover:bg-[#171B22] hover:text-[#F1F3F6] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden sm:inline text-[#768195] whitespace-nowrap">
                YouTube AI Growth Partner
              </span>
              <span className="hidden sm:inline text-[#3F485A]" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-base sm:text-[17px] font-semibold text-[#F1F3F6] whitespace-nowrap">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={() => handleSelectPage('settings')}
              aria-label="Open workspace settings"
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:opacity-90 lg:hidden cursor-pointer"
            >
              <Avatar
                src={profile.avatarUrl}
                name={profile.displayName}
                sizeClass="h-9 w-9 text-xs"
              />
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          {remoteStatusBanner}
          {storageWarning && (
            <div
              role="status"
              className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-[#4A381C] bg-[#1A1610] px-4 py-3 text-xs text-[#FCD34D]"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">{storageWarning}</p>
              </div>
              {onDismissStorageWarning && (
                <button
                  type="button"
                  onClick={onDismissStorageWarning}
                  aria-label="Dismiss storage warning"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#FCD34D] hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (56px fixed height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-5 items-center border-t border-[#232833] bg-[#0D1015]/95 backdrop-blur-md lg:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((pageId) => {
          const item = getNavItem(pageId);
          const Icon = item.icon;
          const active = activePage === pageId;
          return (
            <button
              key={pageId}
              type="button"
              onClick={() => handleSelectPage(pageId)}
              aria-current={active ? 'page' : undefined}
              className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-[#E5483A]' : 'text-[#8C96A8] hover:text-[#F1F3F6]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-expanded={mobileMenuOpen}
          className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            isMoreActive ? 'text-[#E5483A]' : 'text-[#8C96A8] hover:text-[#F1F3F6]'
          }`}
        >
          <MoreHorizontal className="h-[19px] w-[19px]" aria-hidden="true" />
          <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
            More
          </span>
        </button>
      </nav>

      {/* Mobile Full Navigation Drawer Sheet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="All workspace pages"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[85vh] flex-col rounded-t-2xl border-t border-[#232833] bg-[#0F1217]">
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#2F3645]" aria-hidden="true" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#232833]">
              <div>
                <div className="font-display text-base font-semibold text-[#F1F3F6]">
                  YouTube AI Growth Partner
                </div>
                <div className="truncate text-xs text-[#768195]">
                  {userEmail ?? 'Local workspace · Phase 2.1'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {NAV_GROUPS.map((group) => {
                const items = NAV_ITEMS.filter((item) => item.group === group);
                return (
                  <div key={group}>
                    <div className="px-2 pb-2 text-xs font-medium text-[#768195]">
                      {group}
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activePage;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectPage(item.id)}
                            className={`flex w-full min-h-[48px] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#171B22] text-[#F1F3F6]'
                                : 'text-[#A3ADBD] hover:bg-[#12151B] hover:text-[#F1F3F6]'
                            }`}
                          >
                            <Icon
                              className={`h-5 w-5 shrink-0 ${
                                active ? 'text-[#E5483A]' : 'text-[#768195]'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-medium">{item.label}</div>
                              <div className="truncate text-xs text-[#768195]">
                                {item.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
