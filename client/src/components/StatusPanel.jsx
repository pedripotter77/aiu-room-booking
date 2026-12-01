import { useState } from 'react';
import { t } from '../i18n';

function StatusPanel({ category, rooms, totalRooms, position, onClose, onBook, language }) {
  const [statusSearch, setStatusSearch] = useState('');
  const [showAllRooms, setShowAllRooms] = useState(false);

  const filteredRooms = rooms.filter((room) =>
    `${room.number} ${room.type} ${room.status} ${t(language, room.number)} ${t(language, room.type)} ${t(language, room.status)}`
      .toLowerCase()
      .includes(statusSearch.trim().toLowerCase())
  );
  const visibleRooms = showAllRooms ? filteredRooms : filteredRooms.slice(0, 6);
  const statusHeading = `${t(language, {
    free: 'ВСЕ СВОБОДНЫЕ',
    busy: 'ВСЕ ЗАНЯТЫЕ',
    booked: 'ВСЕ ЗАБРОНИРОВАННЫЕ',
  }[category])} (${rooms.length})`;
  const dotColor = { free: 'green', busy: 'red', booked: 'yellow' }[category];

  return (
    <div className="status-panel-overlay" onClick={onClose}>
      <section
        className={`status-panel status-panel-${category}`}
        data-placement={position?.placement || 'below'}
        style={{
          top: position?.top ?? 64,
          left: position?.left ?? 16,
          maxHeight: position?.maxHeight ?? 'calc(100vh - 88px)',
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-panel-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="status-panel-header">
          <div className="status-panel-heading">
            <h2 id="status-panel-title">
              <span className={`dot ${dotColor}`} />
              {statusHeading}
            </h2>
            {category === 'busy' && (
              <>
                <p>{t(language, 'Главный корпус (А)')} <span>•</span> {rooms.length} {t(language, 'кабинетов сейчас заняты')}</p>
                <div
                  className="occupancy-progress"
                  role="progressbar"
                  aria-label={t(language, 'Доля занятых кабинетов в списке')}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={Math.round((rooms.length / totalRooms) * 100)}
                >
                  <span style={{ width: `${(rooms.length / totalRooms) * 100}%` }} />
                </div>
              </>
            )}
          </div>
          <button className="close-modal-btn" type="button" aria-label={t(language, 'Закрыть')} onClick={onClose}>×</button>
        </header>

        <label className="status-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={statusSearch}
            onChange={(event) => {
              setStatusSearch(event.target.value);
              setShowAllRooms(false);
            }}
            placeholder={t(language, 'Поиск по кабинету или описанию...')}
            aria-label={t(language, 'Поиск по кабинету или описанию...')}
          />
        </label>

        <div className="status-panel-rooms">
          {visibleRooms.map((room) => (
            <article className="status-room-card" key={room.id}>
              <div className="status-room-info">
                <div className="status-room-title">
                  <h3>{t(language, room.number)}</h3>
                  <span className="room-type-badge">{t(language, room.type)}</span>
                </div>
                <p>{t(language, room.status)}</p>
              </div>
              <div className="room-status-actions">
                {category !== 'free' && (
                  <span className={`room-status-pill ${category === 'busy' ? 'busy' : 'booked'}`}>
                    <span className="dot" />
                    {category === 'busy' ? t(language, 'Занято') : t(language, 'Забронировано')}
                  </span>
                )}
                <button className="modal-action-btn" type="button" onClick={() => onBook(room.id)}>
                  {t(language, category === 'free' ? 'Забронировать' : 'Посмотреть расписание')}
                </button>
              </div>
            </article>
          ))}
          {visibleRooms.length === 0 && (
            <p className="status-empty-state">{t(language, 'По вашему запросу кабинеты не найдены.')}</p>
          )}
        </div>

        <footer className="status-panel-footer">
          <span>
            {t(language, 'Показано')} {visibleRooms.length} {t(language, 'из')} {filteredRooms.length} {t(language, 'кабинетов')} • {t(language, 'Корпус')} 7
          </span>
          {filteredRooms.length > 6 && (
            <button type="button" onClick={() => setShowAllRooms((isShowingAll) => !isShowingAll)}>
              {showAllRooms ? t(language, 'Свернуть') : `${t(language, 'Все')} (${filteredRooms.length})`}
              <span aria-hidden="true">{showAllRooms ? '↑' : '→'}</span>
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

export default StatusPanel;