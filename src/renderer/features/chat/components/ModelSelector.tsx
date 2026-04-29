import type { RefObject } from 'react';
import type { ChatProviderConfig } from '../../../types';

type ModelSelectorProps = {
  menuRef: RefObject<HTMLDivElement | null>;
  showModelMenu: boolean;
  setShowModelMenu: (updater: (prev: boolean) => boolean) => void;
  profiles: ChatProviderConfig[];
  activeProfileId: string | null;
  activeProfile: ChatProviderConfig | null;
  onSetActiveProfile: (profileId: string) => Promise<void>;
  onOpenEditModelModal: (profile: ChatProviderConfig) => void;
  onDeleteModelProfile: (profileId: string) => Promise<void>;
  onOpenCreateModelModal: () => void;
};

/**
 * 模型选择区域：下拉入口 + 模型列表 + 新建入口。
 */
export function ModelSelector({
  menuRef,
  showModelMenu,
  setShowModelMenu,
  profiles,
  activeProfileId,
  activeProfile,
  onSetActiveProfile,
  onOpenEditModelModal,
  onDeleteModelProfile,
  onOpenCreateModelModal,
}: ModelSelectorProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '0.75rem',
      }}
    >
      <div style={{ position: 'relative' }} ref={menuRef}>
        <button
          type="button"
          onClick={() => setShowModelMenu((v) => !v)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.5rem 0.75rem',
            fontSize: '0.75rem',
            background: 'var(--color-parchment)',
            border: 'var(--border-standard)',
            borderRadius: '4px',
            cursor: 'pointer',
            color: 'var(--color-ink)',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-amber)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-warm-border)';
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: 'var(--color-amber)' }}
          >
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <line x1="3" y1="9" x2="21" y2="9" />
            <line x1="9" y1="21" x2="9" y2="9" />
          </svg>
          <span style={{ maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeProfile ? activeProfile.name : '选择模型'}
          </span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              transform: showModelMenu ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
            }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {showModelMenu && (
          <div
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 0.5rem)',
              left: 0,
              zIndex: 20,
              minWidth: '260px',
              maxHeight: '300px',
              overflowY: 'auto',
              background: 'var(--color-paper)',
              border: 'var(--border-standard)',
              borderRadius: '6px',
              boxShadow: 'var(--shadow-xl)',
              padding: '0.5rem',
            }}
          >
            {profiles.length === 0 ? (
              <div
                style={{
                  padding: '1rem',
                  textAlign: 'center',
                  fontSize: '0.75rem',
                  color: 'var(--color-graphite)',
                }}
              >
                暂无模型配置
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', marginBottom: '0.5rem' }}>
                {profiles.map((profile) => (
                  <div
                    key={profile.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.375rem',
                      padding: '0.625rem',
                      background: profile.id === activeProfileId ? 'rgba(26, 54, 93, 0.04)' : 'transparent',
                      border: `1px solid ${profile.id === activeProfileId ? 'var(--color-ink)' : 'transparent'}`,
                      borderRadius: '4px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void onSetActiveProfile(profile.id);
                        setShowModelMenu(() => false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                        padding: 0,
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.8125rem',
                          fontWeight: profile.id === activeProfileId ? 600 : 400,
                          color: 'var(--color-ink)',
                        }}
                      >
                        {profile.name}
                      </span>
                      {profile.id === activeProfileId && (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ color: 'var(--color-amber)' }}
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>
                    <div style={{ display: 'flex', gap: '0.375rem', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => onOpenEditModelModal(profile)}
                        style={{
                          padding: '0.25rem 0.5rem',
                          fontSize: '0.6875rem',
                          background: 'var(--color-parchment)',
                          border: 'var(--border-standard)',
                          borderRadius: '3px',
                          cursor: 'pointer',
                          color: 'var(--color-ink)',
                        }}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteModelProfile(profile.id)}
                        style={{
                          padding: '0.25rem 0.5rem',
                          fontSize: '0.6875rem',
                          background: 'rgba(197, 48, 48, 0.08)',
                          border: '1px solid var(--color-rose)',
                          borderRadius: '3px',
                          cursor: 'pointer',
                          color: 'var(--color-rose)',
                        }}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={onOpenCreateModelModal}
              style={{
                width: '100%',
                padding: '0.5rem',
                fontSize: '0.75rem',
                fontWeight: 500,
                background: 'var(--color-ink)',
                color: 'var(--color-paper)',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--color-ink-light)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'var(--color-ink)';
              }}
            >
              + 配置模型
            </button>
          </div>
        )}
      </div>

      <span
        style={{
          fontSize: '0.6875rem',
          color: 'var(--color-graphite)',
        }}
      >
        Ctrl+Enter 发送
      </span>
    </div>
  );
}
