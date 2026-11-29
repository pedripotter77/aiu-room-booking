import './SettingsModal.css';
import { t } from '../i18n';

function SettingsModal({
  settings,
  onChange,
  onReset,
  onClose,
}) {
  const updateSetting = (key, value) => onChange({ ...settings, [key]: value });

  return (
    <div className="settings-overlay" onMouseDown={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div>
            <span className="settings-kicker">{t(settings.language, 'settingsInterface')}</span>
            <h2 id="settings-title">{t(settings.language, 'settings')}</h2>
          </div>
          <button type="button" className="close-modal-btn" aria-label={t(settings.language, 'Закрыть')} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="settings-section">
          <div className="settings-section-heading">
            <strong>{t(settings.language, 'language')}</strong>
            <span>{t(settings.language, 'languageHint')}</span>
          </div>
          <div className="settings-language-list" role="radiogroup" aria-label={t(settings.language, 'language')}>
            {[
              ['KZ', t(settings.language, 'Қазақша')],
              ['RU', t(settings.language, 'Русский')],
              ['EN', t(settings.language, 'English')],
            ].map(([code, label]) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={settings.language === code}
                className={settings.language === code ? 'active' : ''}
                onClick={() => updateSetting('language', code)}
              >
                <strong>{code}</strong>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-heading">
            <strong>{t(settings.language, 'appearance')}</strong>
            <span>{t(settings.language, 'appearanceHint')}</span>
          </div>
          <div className="settings-theme-list" role="radiogroup" aria-label={t(settings.language, 'Тема оформления')}>
            {[
              ['light', t(settings.language, 'light')],
              ['dark', t(settings.language, 'dark')],
            ].map(([theme, label]) => (
              <button
                key={theme}
                type="button"
                role="radio"
                aria-checked={settings.theme === theme}
                className={settings.theme === theme ? 'active' : ''}
                onClick={() => updateSetting('theme', theme)}
              >
                <span className={`settings-theme-preview ${theme}`} aria-hidden="true">
                  <i /><i /><i />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="settings-section settings-options">
          <label className="settings-option-row">
            <span>
              <strong>{t(settings.language, 'compact')}</strong>
              <small>{t(settings.language, 'compactHint')}</small>
            </span>
            <input
              type="checkbox"
              checked={settings.compact}
              onChange={(event) => updateSetting('compact', event.target.checked)}
            />
          </label>
          <label className="settings-option-row">
            <span>
              <strong>{t(settings.language, 'notificationSetting')}</strong>
              <small>{t(settings.language, 'notificationSettingHint')}</small>
            </span>
            <input
              type="checkbox"
              checked={settings.notifications}
              onChange={(event) => updateSetting('notifications', event.target.checked)}
            />
          </label>
        </div>

        <div className="settings-modal-footer">
          <button type="button" className="settings-reset-btn" onClick={onReset}>
            {t(settings.language, 'reset')}
          </button>
          <button type="button" className="settings-save-btn" onClick={onClose}>
            {t(settings.language, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
