import { useState } from 'react';
import icon from '../assets/profile_icon.png';
import './ProfileModal.css';
import { t } from '../i18n';

const PROFILE_DATA = {
    student: {
        name: 'Ералы Куанышкали',
        role: 'student',
        handle: '@eraly_kuanyshkali',
        badge: null,
        onlineDot: false,
        meta: [
            { label: 'Курс:', value: '2 курс' },
            { label: 'Высшая школа:', value: 'Информационных технологий и инженерии' },
            { label: 'Группа:', value: 'ВТиПО 25-Б' },
            { label: 'Почта:', value: 'e•••••••••••••••@aiu.edu.kz' },
        ], 
    },
    teacher: {
        name: 'Сергей Сергеев',
    handle: '@sergey_aiu',
    badge: null,
    onlineDot: false,
    meta: [
      { label: 'Роль:', value: 'Преподаватель' },
      { label: 'Высшая школа:', value: 'Педагогический институт' },
      { label: 'Кафедра:', value: 'Естественно-научные дисциплины' },
    ],
    },
    admin: {
    name: 'Администратор AIU',
    handle: '@admin_corp7',
    badge: 'ADMIN',
    onlineDot: true,
    meta: [
      { label: 'Роль:', value: 'Администратор системы' },
      { label: 'Доступ:', value: 'Управление корпусом 7' },
      { label: 'Подразделение:', value: 'Департамент диспетчеризации и расписания' },
    ],
  },
};

function ProfileModal({
  user,
  authLoading,
  loginError,
  onLogin,
  onRegister,
  onLogout,
  position,
  bookingCounts,
  onOpenMyProfile,
  onOpenMyBookings,
  onOpenBookingManagement,
  onOpenRoomManagement,
  onOpenSettings,
  currentLanguage,
  language,
  onClose,
}) {
    const [username, setUsername] = useState('');
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const role = user?.role || 'student';
    const current = user
      ? {
          ...(PROFILE_DATA[role] || {}),
          name: user.name,
          handle: `@${user.username}`,
          onlineDot: true,
        }
      : {
          name: 'Гость',
          handle: 'Вход не выполнен',
          badge: null,
          onlineDot: false,
          meta: [{ label: 'Доступ:', value: 'Войдите в аккаунт для бронирования' }],
        };
    const roleLabel = {
      admin: 'Администратор системы',
      teacher: 'Преподаватель',
      student: 'Студент',
    }[role];

    const handleSubmit = async (event) => {
      event.preventDefault();
      setSubmitting(true);
      try {
        const succeeded = isRegistering
          ? await onRegister({ name, username, password })
          : await onLogin({ username, password });
        if (succeeded) {
          setName('');
          setUsername('');
          setPassword('');
        }
      } finally {
        setSubmitting(false);
      }
    };

    return (
        <div className="profile-overlay" onClick={onClose}>
            <div 
              className="modal-content profile-modal-card"
              style={{ top: position.top, left: position.left, maxHeight: position.maxHeight }}
              role="dialog"
              aria-modal="true"
              onClick={(event) => event.stopPropagation()}
              >
                <div className="profile-modal-header">
          <span className="profile-modal-title">{t(language, 'ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ')}</span>
          <button
            type="button"
            className="close-modal-btn"
            aria-label={t(language, 'Закрыть')}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="profile-role-section">
          <div className="profile-role-caption">{t(language, 'Роль в системе')}</div>
          <strong>{t(language, user ? roleLabel : 'Гость')}</strong>
        </div>

        <div className="profile-user-block">
          <div className="profile-avatar-box">
            <img src={icon} alt="" className="profile-modal-avatar" />
            {current.onlineDot && <span className="profile-online-dot" />}
          </div>
          <div>
            <div className="profile-name-row">
              <h3>{current.name}</h3>
              {current.badge && <span className="profile-admin-badge">{current.badge}</span>}
            </div>
            <p className="profile-handle">{current.handle}</p>
          </div>
        </div>

        <div className="profile-meta-list">
          {current.meta.map((row) => (
            <div className="profile-meta-row" key={row.label}>
              <span>{t(language, row.label)}</span>
              <strong>{t(language, row.value)}</strong>
            </div>
          ))}
        </div>

        {!user && (
          <form className="profile-login-form" onSubmit={handleSubmit}>
            {isRegistering && (
              <label>
                {t(language, 'Имя')}
                <input
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            )}
            <label>
              {t(language, 'Логин')}
              <input
                autoComplete="username"
                minLength={isRegistering ? 3 : undefined}
                maxLength={isRegistering ? 32 : undefined}
                pattern={isRegistering ? '[A-Za-z0-9._-]+' : undefined}
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label>
              {t(language, 'Пароль')}
              <input
                type="password"
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                minLength={isRegistering ? 12 : undefined}
                maxLength={isRegistering ? 128 : undefined}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {isRegistering && (
              <p className="profile-login-hint">
                {t(language, 'Логин: 3–32 символа (латинские буквы, цифры, точка, дефис или подчёркивание). Пароль: не менее 12 символов.')}
              </p>
            )}
            {loginError && <p className="profile-login-error" role="alert">{loginError}</p>}
            <button type="submit" className="profile-login-btn" disabled={submitting || authLoading}>
              {t(language, authLoading ? 'Проверяем сессию...' : submitting
                ? (isRegistering ? 'Регистрация...' : 'Вход...')
                : (isRegistering ? 'Создать аккаунт' : 'Войти'))}
            </button>
            <button
              type="button"
              className="profile-auth-toggle"
              disabled={submitting || authLoading}
              onClick={() => setIsRegistering((registering) => !registering)}
            >
              {t(language, isRegistering ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться')}
            </button>
          </form>
        )}

        <div className="profile-actions-list">
          <button type="button" className="profile-action-row" onClick={onOpenMyProfile}>
            <span>{t(language, 'Мой профиль')}</span>
            {role !== 'student' && <span className="chevron">›</span>}
          </button>

          {!user && (
            <div className="profile-action-row disabled">
              <div>
                <div className="profile-disabled-title">{t(language, '🔒 Мои бронирования')}</div>
                <div className="profile-disabled-sub">
                  {t(language, 'Недоступно студентам (бронирование закрыто)')}
                </div>
              </div>
            </div>
          )}

          {role === 'teacher' && (
            <button type="button" className="profile-action-row" onClick={onOpenMyBookings}>
              <span className="profile-row-left">
                <span>📅</span>
                <span>{t(language, 'Мои бронирования')}</span>
              </span>
              <span className="profile-row-right">
                <span className="profile-pill-blue">{bookingCounts.pending} {t(language, 'ожидают')}</span>
                <span className="chevron">›</span>
              </span>
            </button>
          )}

          {role === 'admin' && (
            <>
              <button type="button" className="profile-action-row" onClick={onOpenBookingManagement}>
                <div>
                  <div className="profile-row-left">
                    <span>🔒</span>
                    <strong>{t(language, 'Управление бронированиями')}</strong>
                  </div>
                  <div className="profile-disabled-sub">
                    {t(language, 'Рассмотрение заявок преподавателей')}
                  </div>
                </div>
                <span className="profile-pill-green">{bookingCounts.pending} {t(language, 'новых')}</span>
              </button>

              <button type="button" className="profile-action-row" onClick={onOpenRoomManagement}>
                <span className="profile-row-left">
                  <span>🖥️</span>
                  <strong>{t(language, 'Управление аудиториями')}</strong>
                </span>
                <span className="profile-row-right">
                  <span className="profile-muted-right">{t(language, 'Корпус')} 7</span>
                  <span className="chevron">›</span>
                </span>
              </button>
            </>
          )}

          <button type="button" className="profile-action-row" onClick={onOpenSettings}>
            <span>{t(language, 'settings')}</span>
            {role !== 'student' && <span className="chevron">›</span>}
          </button>
        </div>

        <div className="profile-footer-row">
          <span>
            {t(language, 'Язык:')} <strong>{currentLanguage}</strong>
          </span>
          {user && (
            <button type="button" className="profile-logout-btn" onClick={onLogout}>
              {t(language, 'Выйти')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProfileModal;