import { useEffect, useMemo, useState } from 'react';
import logo from '../assets/aiu.png';
import icon from '../assets/profile_icon.png';
import notificationIcon from '../assets/notification.png';
import './Header.css';
import { t } from '../i18n';

function Header({
  activeModal,
  activePage,
  menuPosition,
  onHome,
  onMenuToggle,
  onNavigate,
  onCloseMenu,
  onOpenProfile,
  language,
  onLanguageChange,
  notificationsEnabled,
  onNotificationClick,
}) {
  const [now, setNow] = useState(() => new Date());
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(
        { KZ: 'kk-KZ', RU: 'ru-RU', EN: 'en-US' }[language] || 'ru-RU',
        {
          timeZone: 'Asia/Almaty',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }
      ),
    [language]
  );
  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(
        { KZ: 'kk-KZ', RU: 'ru-RU', EN: 'en-US' }[language] || 'ru-RU',
        {
          timeZone: 'Asia/Almaty',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
        }
      ),
    [language]
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="top-header">
      <div className="logo-search-container">
        <button className="home-logo-btn" type="button" aria-label={t(language, 'home')} onClick={onHome}>
          <img src={logo} alt="AIU" className="aiu-logo-img" />
        </button>
        <div className={`menu-trigger ${activeModal === 'menu' ? 'menu-open' : ''}`}>
          <button
            className="burger-menu-btn"
            type="button"
            aria-label={t(language, 'openMenu')}
            aria-haspopup="dialog"
            aria-expanded={activeModal === 'menu'}
            aria-controls="navigation-menu"
            onClick={onMenuToggle}
          >
            <span></span><span></span><span></span>
          </button>
          {activeModal === 'menu' && (
            <>
              <div className="navigation-backdrop" onClick={onCloseMenu} />
              <div
                className="navigation-modal"
                id="navigation-menu"
                style={{ top: menuPosition.top, left: menuPosition.left }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="navigation-title"
              >
                <div className="navigation-modal-header">
                  <h2 id="navigation-title">{t(language, 'navigation')}</h2>
                  <span className="building-badge">{t(language, 'building')}</span>
                </div>
                <nav className="navigation-menu" aria-label={t(language, 'Основная навигация')}>
                  <button
                    className={`navigation-menu-item ${activePage === 'rooms' ? 'active' : ''}`}
                    type="button"
                    onClick={() => onNavigate('rooms')}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 21V4h18v17M1 21h22M7 8h2m6 0h2M7 12h2m6 0h2M7 16h2m6 0h2M11 21v-3h2v3" />
                    </svg>
                    <span>{t(language, 'rooms')}</span>
                  </button>
                  <button
                    className={`navigation-menu-item ${activePage === 'rules' ? 'active' : ''}`}
                    type="button"
                    onClick={() => onNavigate('rules')}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 3h9l5 5v13H6zM14 3v6h6M9 13h8m-8 4h8" />
                    </svg>
                    <span>{t(language, 'rules')}</span>
                  </button>
                  <button
                    className={`navigation-menu-item ${activePage === 'contacts' ? 'active' : ''}`}
                    type="button"
                    onClick={() => onNavigate('contacts')}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <circle cx="9" cy="11" r="2" />
                      <path d="M5.5 17c.7-2 2-3 3.5-3s2.8 1 3.5 3m4-7h2m-2 4h2" />
                    </svg>
                    <span>{t(language, 'contacts')}</span>
                  </button>
                </nav>
              </div>
            </>
          )}
        </div>
        <input type="text" placeholder={t(language, 'searchPlaceholder')} className="search-input" />
      </div>

      <div className="header-title">
        <h1>{t(language, 'headerTitle')}<br />{t(language, 'headerAddress')}</h1>
        <div className="header-clock" aria-label={`${dateFormatter.format(now)}, ${timeFormatter.format(now)}, ${t(language, 'Астана')}`}>
          <span>{dateFormatter.format(now)}</span>
          <strong>{timeFormatter.format(now)} · {t(language, 'Астана')}</strong>
        </div>
      </div>

      <div className="header-right-actions">
        <button
          className="notification-btn"
          aria-label={t(language, 'notifications')}
          title={notificationsEnabled ? t(language, 'notificationsEnabled') : t(language, 'notificationsDisabled')}
          onClick={onNotificationClick}
        >
          <img src={notificationIcon} alt="" />
        </button>
        <div className="lang-switcher">
          {['KZ', 'RU', 'EN'].map((item, index) => (
            <span key={item}>
              {index > 0 && ' | '}
              {language === item ? (
                <strong>{item}</strong>
              ) : (
                <button type="button" onClick={() => onLanguageChange(item)}>{item}</button>
              )}
            </span>
          ))}
        </div>
        <button className="profile-icon" type="button" aria-label={t(language, 'Открыть профиль')} onClick={onOpenProfile}>
          <img src={icon} alt="" className="profile-icon-img" />
        </button>
      </div>
    </header>
  );
}

export default Header;