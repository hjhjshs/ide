import type { Dispatch, FocusEvent, SetStateAction } from 'react';

type ModelConfigModalProps = {
  open: boolean;
  editingModelId: string | null;
  profileName: string;
  setProfileName: Dispatch<SetStateAction<string>>;
  baseURL: string;
  setBaseURL: Dispatch<SetStateAction<string>>;
  apiKey: string;
  setApiKey: Dispatch<SetStateAction<string>>;
  model: string;
  setModel: Dispatch<SetStateAction<string>>;
  onClose: () => void;
  onSave: () => Promise<void>;
};

/**
 * 模型配置弹窗：抽离复杂表单 JSX，减少 ChatPanel 体积。
 */
export function ModelConfigModal(props: ModelConfigModalProps) {
  const {
    open,
    editingModelId,
    profileName,
    setProfileName,
    baseURL,
    setBaseURL,
    apiKey,
    setApiKey,
    model,
    setModel,
    onClose,
    onSave,
  } = props;
  if (!open) {
    return null;
  }
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(26, 54, 93, 0.4)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--color-paper)',
          border: 'var(--border-standard)',
          borderRadius: '8px',
          boxShadow: '0 20px 25px -5px rgba(26, 54, 93, 0.15), 0 10px 10px -5px rgba(26, 54, 93, 0.08)',
          maxWidth: '420px',
          width: '100%',
          padding: '1.5rem',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.125rem',
            fontWeight: 600,
            color: 'var(--color-ink)',
            marginBottom: '0.25rem',
          }}
        >
          {editingModelId ? '编辑模型配置' : '新增模型配置'}
        </h3>
        <p
          style={{
            fontSize: '0.8125rem',
            color: 'var(--color-graphite)',
            marginBottom: '1.25rem',
          }}
        >
          配置 OpenAI 兼容的 API 端点
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          <div>
            <label style={labelStyle}>显示名称</label>
            <input
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="例如：OpenAI GPT-4"
              style={inputStyle('var(--font-body)', '0.875rem')}
              onFocus={focusInput}
              onBlur={blurInput}
            />
          </div>
          <div>
            <label style={labelStyle}>API 地址</label>
            <input
              value={baseURL}
              onChange={(e) => setBaseURL(e.target.value)}
              placeholder="https://api.openai.com/v1"
              style={inputStyle('var(--font-mono)', '0.8125rem')}
              onFocus={focusInput}
              onBlur={blurInput}
            />
          </div>
          <div>
            <label style={labelStyle}>API 密钥</label>
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              type="password"
              placeholder="sk-..."
              style={inputStyle('var(--font-mono)', '0.8125rem')}
              onFocus={focusInput}
              onBlur={blurInput}
            />
          </div>
          <div>
            <label style={labelStyle}>模型名称</label>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gpt-4o-mini"
              style={inputStyle('var(--font-mono)', '0.8125rem')}
              onFocus={focusInput}
              onBlur={blurInput}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.625rem',
            marginTop: '1.5rem',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.5rem 1rem',
              fontSize: '0.8125rem',
              fontWeight: 500,
              background: 'var(--color-parchment)',
              border: 'var(--border-standard)',
              borderRadius: '4px',
              cursor: 'pointer',
              color: 'var(--color-charcoal)',
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void onSave()}
            style={{
              padding: '0.5rem 1rem',
              fontSize: '0.8125rem',
              fontWeight: 500,
              background: 'var(--color-ink)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              color: 'var(--color-paper)',
            }}
          >
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.6875rem',
  fontWeight: 600,
  textTransform: 'uppercase' as const,
  letterSpacing: '0.05em',
  color: 'var(--color-ink)',
  marginBottom: '0.375rem',
};

function inputStyle(fontFamily: string, fontSize: string) {
  return {
    width: '100%',
    padding: '0.625rem 0.75rem',
    fontFamily,
    fontSize,
    background: 'var(--color-paper)',
    border: 'var(--border-standard)',
    borderRadius: '4px',
    color: 'var(--color-charcoal)',
    outline: 'none',
    transition: 'all 0.2s ease',
  };
}

function focusInput(e: FocusEvent<HTMLInputElement>) {
  e.currentTarget.style.borderColor = 'var(--color-amber)';
  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(214, 158, 46, 0.15)';
}

function blurInput(e: FocusEvent<HTMLInputElement>) {
  e.currentTarget.style.borderColor = 'var(--color-warm-border)';
  e.currentTarget.style.boxShadow = 'none';
}
