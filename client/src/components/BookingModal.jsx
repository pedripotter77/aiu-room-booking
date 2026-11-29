import { t } from '../i18n';

function BookingModal({
  selectedRoom,
  selectableRooms,
  role,
  setRole,
  selectedSlotIndex,
  setSelectedSlotIndex,
  purpose,
  setPurpose,
  assigneeOrGroup,
  setAssigneeOrGroup,
  onSubmit,
  onClose,
  onSelectRoom,
  language,
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <form
        className="modal-content booking-modal-card"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
        onSubmit={onSubmit}
      >
        <div className="booking-modal-top">
          <div>
            <h2>{t(language, 'Бронирование аудитории')}</h2>
            <p className="booking-meta">
              <span className="dot green"></span> {t(language, selectedRoom.statusLabel)} • {selectedRoom.floor} {t(language, 'этаж')} ({t(language, 'вместимость')} {selectedRoom.capacity} {t(language, 'чел.')})
            </p>
          </div>
          <button type="button" className="close-modal-btn" aria-label={t(language, 'Закрыть')} onClick={onClose}>
            ×
          </button>
        </div>

        <div className="room-tabs-row">
          {selectableRooms.map((room) => (
            <button
              key={room.id}
              type="button"
              className={`room-tab-btn ${room.id === selectedRoom.id ? 'active' : ''}`}
              onClick={() => onSelectRoom(room.id)}
            >
              {t(language, room.number)} ({t(language, room.type)})
            </button>
          ))}
        </div>

        <div className="role-switcher-row">
          <span className="role-label">{t(language, 'Роль в системе:')}</span>
          <div className="role-segmented">
            <button
              type="button"
              className={role === 'student' ? 'active' : ''}
              onClick={() => setRole('student')}
            >
              {t(language, 'Студент')}
            </button>
            <button
              type="button"
              className={role === 'teacher' ? 'active' : ''}
              onClick={() => setRole('teacher')}
            >
              {t(language, 'Преподаватель')}
            </button>
            <button
              type="button"
              className={role === 'admin' ? 'active' : ''}
              onClick={() => setRole('admin')}
            >
              {t(language, 'Админ')}
            </button>
          </div>
        </div>

        {role === 'student' && (
          <div className="student-notice-box">
            <strong>{t(language, 'ⓘ Режим просмотра (Студент)')}</strong>
            <p>
              {t(language, 'Студентам доступен только просмотр расписания. Прямое бронирование закрыто. Если вам нужна аудитория для кружка или проекта, обратитесь к преподавателю или куратору.')}
            </p>
          </div>
        )}

        {role === 'teacher' && (
          <div className="role-info-banner">
            <p>{t(language, 'Режим преподавателя: Подача заявки на бронирование к администратору')}</p>
            <strong>{t(language, 'Режим преподавателя')}</strong>
          </div>
        )}

        {role === 'admin' && (
          <div className="role-info-banner">
            <p>
              {t(language, 'Режим администратора: Прямое мгновенное закрепление кабинета и управление расписанием без согласования с диспетчерской.')}
            </p>
            <strong>{t(language, 'Режим администратора')}</strong>
          </div>
        )}

        <div className="schedule-section">
          <div className="schedule-header-row">
            <strong>
              {role === 'student'
                ? t(language, 'Расписание на сегодня:')
                : t(language, 'Расписание на сегодня (выберите доступную пару):')}
            </strong>
            <span>{t(language, 'Корпус')} 7 • Жиембет Жырау 2</span>
          </div>

          <div className="schedule-list">
            {selectedRoom.schedule.map((item, index) => {
              const isFree = item.status === 'free';
              const canSelectSlot = isFree && (role === 'teacher' || role === 'admin');
              const isChecked = canSelectSlot && selectedSlotIndex === index;

              return (
                <div
                  key={item.slot}
                  className={`schedule-row ${isFree ? 'is-free' : ''} ${
                    canSelectSlot ? 'clickable-slot' : ''
                  }`}
                  onClick={() => {
                    if (canSelectSlot) setSelectedSlotIndex(index);
                  }}
                >
                  <div className="slot-left">
                    {canSelectSlot && (
                      <input
                        type="radio"
                        name={`slot-${selectedRoom.id}`}
                        checked={isChecked}
                        onChange={() => setSelectedSlotIndex(index)}
                        className="slot-radio"
                      />
                    )}
                    <span className={`slot-time ${isFree ? 'bold' : ''}`}>{t(language, item.slot)}</span>
                  </div>

                  <span
                    className={`slot-badge ${
                      item.status === 'busy'
                        ? 'badge-busy'
                        : item.status === 'booked' || item.status === 'pending'
                        ? 'badge-booked'
                        : 'badge-free-view'
                    }`}
                  >
                    {t(language, item.note)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {(role === 'teacher' || role === 'admin') && (
          <div className="booking-form-grid">
            <div className="form-field">
              <label htmlFor="purpose-input">
                {role === 'teacher' ? t(language, 'Цель / Предмет') : t(language, 'Цель / Мероприятие')}
              </label>
              <input
                id="purpose-input"
                type="text"
                value={t(language, purpose)}
                onChange={(event) => setPurpose(event.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="assignee-input">
                {role === 'teacher'
                  ? t(language, 'Академическая группа')
                  : t(language, 'Ответственный / Преподаватель или Кафедра')}
              </label>
              <input
                id="assignee-input"
                type="text"
                value={t(language, assigneeOrGroup)}
                onChange={(event) => setAssigneeOrGroup(event.target.value)}
              />
            </div>
          </div>
        )}

        <div className="booking-modal-footer">
          <span className="footer-caption">{t(language, 'Система расписания AIU')}</span>
          {role === 'student' ? (
            <button type="button" className="secondary-close-btn" onClick={onClose}>
              {t(language, 'Понятно / Закрыть')}
            </button>
          ) : (
            <div className="footer-actions-group">
              <button type="button" className="secondary-close-btn" onClick={onClose}>
                {t(language, 'Отмена')}
              </button>
              <button type="submit" className="primary-submit-btn">
                {role === 'teacher'
                  ? t(language, 'Подать заявку на бронирование')
                  : t(language, 'Мгновенно забронировать кабинет')}
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

export default BookingModal;