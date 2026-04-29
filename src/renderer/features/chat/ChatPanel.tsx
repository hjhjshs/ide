import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChatStore } from '../../stores/chatStore';
import type { ChatProviderConfig } from '../../types';
import { ChatComposer } from './components/ChatComposer';
import { MessageViewport } from './components/MessageViewport';
import { ModelConfigModal } from './components/ModelConfigModal';
import { useChatAutoScroll } from './hooks/useChatAutoScroll';
import { useChatComposer } from './hooks/useChatComposer';
import { useClickOutside } from './hooks/useClickOutside';

/**
 * 简洁的 AI 聊天面板 - 参考原型设计
 */
export function ChatPanel() {
  const DEFAULT_CONTEXT_TOKEN_LIMIT = 1_000_000;
  const {
    profiles,
    activeProfileId,
    sessions,
    activeSessionId,
    messagesBySession,
    isBootstrapping,
    isSending,
    lastError,
    runtimeNotice,
    permissionMode,
    pendingPermission,
    bootstrap,
    upsertProfile,
    setActiveProfile,
    deleteProfile,
    createSession,
    switchSession,
    renameSession,
    sendMessage,
    abortCurrentStream,
    clearRuntimeNotice,
    setPermissionMode,
    decidePermission,
  } = useChatStore();

  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showSessionMenu, setShowSessionMenu] = useState(false);
  const [showModelModal, setShowModelModal] = useState(false);
  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState('');
  const [baseURL, setBaseURL] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');

  const {
    draft,
    setDraft,
    pendingAttachments,
    setPendingAttachments,
    isDraggingFile,
    setIsDraggingFile,
    handleSend,
    handleDropFilesToInput,
  } = useChatComposer(sendMessage);

  const listRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const sessionMenuRef = useRef<HTMLDivElement | null>(null);

  const currentMessages = useMemo(
    () => (activeSessionId ? messagesBySession[activeSessionId] ?? [] : []),
    [activeSessionId, messagesBySession]
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId]
  );
  const contextUsage = useMemo(() => {
    const totalChars = currentMessages.reduce((sum, msg) => sum + (msg.content?.length ?? 0), 0);
    // 轻量估算：中英文混合场景按约 4 字符 ≈ 1 token 估算，仅用于 UI 提示。
    const estimatedTokens = Math.ceil(totalChars / 4);
    const ratio = Math.min(1, estimatedTokens / DEFAULT_CONTEXT_TOKEN_LIMIT);
    return {
      estimatedTokens,
      ratio,
      percent: Math.max(0, Math.min(100, Math.round(ratio * 100))),
    };
  }, [currentMessages]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useChatAutoScroll(listRef, currentMessages, isSending);

  const handleCloseModelMenu = useCallback(() => {
    setShowModelMenu(false);
  }, []);

  const handleCloseSessionMenu = useCallback(() => {
    setShowSessionMenu(false);
  }, []);

  useClickOutside(menuRef, showModelMenu, handleCloseModelMenu);
  useClickOutside(sessionMenuRef, showSessionMenu, handleCloseSessionMenu);

  const resetModalFields = () => {
    setEditingModelId(null);
    setProfileName('');
    setBaseURL('');
    setApiKey('');
    setModel('');
  };

  const openCreateModelModal = () => {
    resetModalFields();
    setShowModelModal(true);
    setShowModelMenu(false);
  };

  const openEditModelModal = (profile: ChatProviderConfig) => {
    setEditingModelId(profile.id);
    setProfileName(profile.name);
    setBaseURL(profile.baseURL);
    setApiKey(profile.apiKey);
    setModel(profile.model);
    setShowModelModal(true);
    setShowModelMenu(false);
  };

  const handleSaveModelProfile = async () => {
    const next: Partial<ChatProviderConfig> = {
      id: editingModelId ?? undefined,
      name: profileName.trim() || model.trim(),
      baseURL,
      apiKey,
      model,
    };
    await upsertProfile(next);
    setShowModelModal(false);
    resetModalFields();
  };

  const handleDeleteModelProfile = async (profileId: string) => {
    await deleteProfile(profileId);
  };

  const handleCreateSession = async () => {
    await createSession();
  };

  const handleSwitchSession = async (sessionId: string) => {
    await switchSession(sessionId);
    setShowSessionMenu(false);
  };

  const handleRenameSession = async (sessionId: string, currentName: string) => {
    const nextName = window.prompt('请输入新的会话名称', currentName);
    if (!nextName || nextName === currentName) return;
    await renameSession(sessionId, nextName);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--color-paper)',
      }}
    >
      {/* 简洁的头部 */}
      <div
        style={{
          height: '48px',
          padding: '0 1rem',
          borderBottom: '1px solid var(--color-warm-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--color-paper)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#22c55e',
            }}
          />
          <span
            style={{
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--color-ink)',
            }}
          >
            AI 助手
          </span>
          <select
            value={permissionMode}
            onChange={(e) =>
              void setPermissionMode(
                e.target.value as
                  | 'readOnly'
                  | 'planOnly'
                  | 'askBeforeWrite'
                  | 'askBeforeShell'
                  | 'workspaceScoped',
              )
            }
            style={{
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '6px',
              border: '1px solid var(--color-warm-border)',
              background: 'var(--color-paper)',
              color: 'var(--color-ink)',
            }}
            title="权限模式"
          >
            <option value="readOnly">readOnly</option>
            <option value="planOnly">planOnly</option>
            <option value="askBeforeWrite">askBeforeWrite</option>
            <option value="askBeforeShell">askBeforeShell</option>
            <option value="workspaceScoped">workspaceScoped</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {/* 新建会话按钮 */}
          <button
            type="button"
            onClick={() => void handleCreateSession()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '6px',
              background: 'transparent',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              color: 'var(--color-graphite)',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(26, 54, 93, 0.06)';
              e.currentTarget.style.color = 'var(--color-ink)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--color-graphite)';
            }}
            title="新建会话"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>

          {/* 历史会话按钮 */}
          <div style={{ position: 'relative' }} ref={sessionMenuRef}>
            <button
              type="button"
              onClick={() => setShowSessionMenu((v) => !v)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '6px',
                background: showSessionMenu ? 'rgba(26, 54, 93, 0.08)' : 'transparent',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                color: showSessionMenu ? 'var(--color-ink)' : 'var(--color-graphite)',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (!showSessionMenu) {
                  e.currentTarget.style.background = 'rgba(26, 54, 93, 0.06)';
                  e.currentTarget.style.color = 'var(--color-ink)';
                }
              }}
              onMouseLeave={(e) => {
                if (!showSessionMenu) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--color-graphite)';
                }
              }}
              title="历史会话"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="1 4 1 10 7 10" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
            </button>

            {/* 历史会话下拉菜单 */}
            {showSessionMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  right: 0,
                  zIndex: 20,
                  minWidth: '240px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                  background: 'var(--color-paper)',
                  border: '1px solid var(--color-warm-border)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(26, 54, 93, 0.12)',
                  padding: '0.5rem',
                }}
              >
                {sessions.length === 0 ? (
                  <div
                    style={{
                      padding: '1rem',
                      textAlign: 'center',
                      fontSize: '12px',
                      color: 'var(--color-graphite)',
                    }}
                  >
                    暂无历史会话
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px',
                          background:
                            session.id === activeSessionId
                              ? 'rgba(26, 54, 93, 0.04)'
                              : 'transparent',
                          border: `1px solid ${session.id === activeSessionId ? 'var(--color-ink)' : 'transparent'}`,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                        onClick={() => void handleSwitchSession(session.id)}
                        onMouseEnter={(e) => {
                          if (session.id !== activeSessionId) {
                            e.currentTarget.style.background = 'var(--color-parchment)';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (session.id !== activeSessionId) {
                            e.currentTarget.style.background = 'transparent';
                          }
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
                          style={{
                            color:
                              session.id === activeSessionId ? 'var(--color-ink)' : 'var(--color-graphite)',
                            flexShrink: 0,
                          }}
                        >
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '13px',
                              fontWeight: session.id === activeSessionId ? 600 : 400,
                              color: 'var(--color-ink)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {session.name}
                          </div>
                          <div
                            style={{
                              fontSize: '10px',
                              color: 'var(--color-graphite)',
                            }}
                          >
                            {new Date(session.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRenameSession(session.id, session.name);
                          }}
                          style={{
                            padding: '2px 6px',
                            fontSize: '10px',
                            background: 'var(--color-parchment)',
                            border: '1px solid var(--color-warm-border)',
                            borderRadius: '3px',
                            cursor: 'pointer',
                            color: 'var(--color-ink)',
                            flexShrink: 0,
                          }}
                          title="重命名"
                        >
                          重命名
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 错误提示 */}
      {lastError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.625rem 1rem',
            background: 'var(--color-rose-light)',
            borderBottom: '1px solid var(--color-rose)',
            fontSize: '12px',
            color: 'var(--color-rose)',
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
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {lastError}
        </div>
      )}

      {runtimeNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '0.625rem 1rem',
            background: 'rgba(45, 55, 72, 0.08)',
            borderBottom: '1px solid var(--color-warm-border)',
            fontSize: '12px',
            color: 'var(--color-ink)',
          }}
        >
          <span>{runtimeNotice}</span>
          <button
            type="button"
            onClick={clearRuntimeNotice}
            style={{
              padding: '2px 8px',
              borderRadius: '6px',
              border: '1px solid var(--color-warm-border)',
              background: 'var(--color-paper)',
              color: 'var(--color-ink)',
              cursor: 'pointer',
              fontSize: '11px',
            }}
          >
            知道了
          </button>
        </div>
      )}

      {pendingPermission && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '0.625rem 1rem',
            background: 'rgba(214, 158, 46, 0.12)',
            borderBottom: '1px solid var(--color-amber)',
            fontSize: '12px',
            color: 'var(--color-ink)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontWeight: 600 }}>
              权限请求：{pendingPermission.toolName}（{pendingPermission.safetyLevel}）
            </span>
            <span>{pendingPermission.summary}</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => void decidePermission(false)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid var(--color-rose)',
                background: 'rgba(197, 48, 48, 0.08)',
                color: 'var(--color-rose)',
                cursor: 'pointer',
              }}
            >
              拒绝
            </button>
            <button
              type="button"
              onClick={() => void decidePermission(true)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid var(--color-ink)',
                background: 'var(--color-ink)',
                color: 'var(--color-paper)',
                cursor: 'pointer',
              }}
            >
              允许
            </button>
          </div>
        </div>
      )}

      {/* 消息视图 */}
      <MessageViewport
        listRef={listRef}
        isBootstrapping={isBootstrapping}
        currentMessages={currentMessages}
      />

      {/* 输入区 */}
      <div
        style={{
          borderTop: '1px solid var(--color-warm-border)',
          background: 'var(--color-parchment)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.75rem 1rem 0.25rem',
            gap: '0.75rem',
          }}
        >
          <div
            title={`上下文估算占用 ${contextUsage.percent}%（约 ${contextUsage.estimatedTokens.toLocaleString()} / ${DEFAULT_CONTEXT_TOKEN_LIMIT.toLocaleString()} tokens）`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: 'var(--color-graphite)',
              fontSize: '12px',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="var(--color-warm-border)" strokeWidth="2" />
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="var(--color-ink)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={`${contextUsage.ratio * 50.265} 50.265`}
                transform="rotate(-90 10 10)"
              />
            </svg>
            <span>{contextUsage.percent}% 上下文</span>
          </div>

          <div style={{ position: 'relative' }} ref={menuRef}>
            <button
              type="button"
              onClick={() =>
                setShowModelMenu((v) => {
                  const next = !v;
                  // 记录模型菜单显隐，便于排查输入区交互问题。
                  console.info('[ChatPanel] toggle model menu', { next });
                  return next;
                })
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                fontSize: '12px',
                background: 'var(--color-paper)',
                border: '1px solid var(--color-warm-border)',
                borderRadius: '6px',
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
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <line x1="3" y1="9" x2="21" y2="9" />
                <line x1="9" y1="21" x2="9" y2="9" />
              </svg>
              <span
                style={{
                  maxWidth: '120px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeProfile ? activeProfile.name : '选择模型'}
              </span>
              <svg
                width="10"
                height="10"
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
                  bottom: 'calc(100% + 6px)',
                  right: 0,
                  zIndex: 20,
                  minWidth: '220px',
                  maxHeight: '280px',
                  overflowY: 'auto',
                  background: 'var(--color-paper)',
                  border: '1px solid var(--color-warm-border)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(26, 54, 93, 0.12)',
                  padding: '0.5rem',
                }}
              >
                {profiles.length === 0 ? (
                  <div
                    style={{
                      padding: '1rem',
                      textAlign: 'center',
                      fontSize: '12px',
                      color: 'var(--color-graphite)',
                    }}
                  >
                    暂无模型配置
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      marginBottom: '0.5rem',
                    }}
                  >
                    {profiles.map((profile) => (
                      <div
                        key={profile.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          padding: '8px',
                          background:
                            profile.id === activeProfileId
                              ? 'rgba(26, 54, 93, 0.04)'
                              : 'transparent',
                          border: `1px solid ${profile.id === activeProfileId ? 'var(--color-ink)' : 'transparent'}`,
                          borderRadius: '6px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            // 记录模型切换，方便对照会话行为。
                            console.info('[ChatPanel] switch model profile', {
                              profileId: profile.id,
                              profileName: profile.name,
                            });
                            void setActiveProfile(profile.id);
                            setShowModelMenu(false);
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
                              fontSize: '13px',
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
                              stroke="#22c55e"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </button>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => openEditModelModal(profile)}
                            style={{
                              padding: '2px 6px',
                              fontSize: '10px',
                              background: 'var(--color-parchment)',
                              border: '1px solid var(--color-warm-border)',
                              borderRadius: '3px',
                              cursor: 'pointer',
                              color: 'var(--color-ink)',
                            }}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteModelProfile(profile.id)}
                            style={{
                              padding: '2px 6px',
                              fontSize: '10px',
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
                  onClick={openCreateModelModal}
                  style={{
                    width: '100%',
                    padding: '8px',
                    fontSize: '12px',
                    fontWeight: 500,
                    background: 'var(--color-ink)',
                    color: 'var(--color-paper)',
                    border: 'none',
                    borderRadius: '6px',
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
        </div>

        <ChatComposer
          pendingAttachments={pendingAttachments}
          setPendingAttachments={setPendingAttachments}
          draft={draft}
          setDraft={setDraft}
          isDraggingFile={isDraggingFile}
          setIsDraggingFile={setIsDraggingFile}
          onDropFilesToInput={handleDropFilesToInput}
          onSend={handleSend}
          isSending={isSending}
          onAbort={abortCurrentStream}
        />
      </div>

      {/* 模型配置弹窗 */}
      <ModelConfigModal
        open={showModelModal}
        editingModelId={editingModelId}
        profileName={profileName}
        setProfileName={setProfileName}
        baseURL={baseURL}
        setBaseURL={setBaseURL}
        apiKey={apiKey}
        setApiKey={setApiKey}
        model={model}
        setModel={setModel}
        onClose={() => {
          setShowModelModal(false);
          resetModalFields();
        }}
        onSave={handleSaveModelProfile}
      />

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
