import { useMemo, useState } from 'react';
import { BUILDING_FLOORS, ROOM_TYPES } from '../data/roomInventory';
import { t } from '../i18n';

function getToday() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function RoomCard({ room, onRequestChange, language }) {
  const [editingType, setEditingType] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const submitTypeChange = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submitted = onRequestChange(
      room.id,
      'change-type',
      String(formData.get('type')),
      String(formData.get('directive-number') || '').trim(),
      String(formData.get('directive-date') || ''),
      String(formData.get('reason') || '').trim()
    );
    if (submitted) {
      event.currentTarget.reset();
      setEditingType(false);
    }
  };

  const submitDeletion = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submitted = onRequestChange(
      room.id,
      'delete',
      null,
      String(formData.get('directive-number') || '').trim(),
      String(formData.get('directive-date') || ''),
      String(formData.get('reason') || '').trim()
    );
    if (submitted) {
      event.currentTarget.reset();
      setDeleting(false);
    }
  };

  return (
    <article className={`managed-room-card ${room.deleted ? 'is-deleted' : ''}`}>
      <div className="managed-room-heading">
        <div>
          <span className={`managed-room-status ${room.configured ? 'configured' : room.deleted ? 'deleted' : 'unconfigured'}`}>
            {t(language, room.deleted ? 'Удалён по распоряжению' : room.configured ? room.statusLabel : 'Не добавлен в систему')}
          </span>
          <h2>{t(language, room.number)}</h2>
        </div>
        <span className="managed-room-floor">{room.floor ? `${room.floor} ${t(language, 'этаж')}` : t(language, 'Этаж не указан')}</span>
      </div>

      <div className="managed-room-summary">
        <div>
          <span>{t(language, 'Предназначение')}</span>
          <strong>{t(language, room.type || 'Не указано')}</strong>
        </div>
        <div>
          <span>{t(language, 'Вместимость')}</span>
          <strong>{room.configured ? `${room.capacity} ${t(language, 'мест')}` : '—'}</strong>
        </div>
        <div>
          <span>{t(language, 'Текущее состояние')}</span>
          <strong>{t(language, room.deleted ? 'Не используется' : room.status)}</strong>
        </div>
      </div>

      {room.legacyNumber && (
        <p className="managed-room-warning">
          {t(language, 'Номер сохранён из каталога, хотя не входит в диапазон 201–1109 по 9 кабинетов на этаж.')}
        </p>
      )}

      {room.lastDirective && (
        <p className="managed-room-directive">
          {t(language, 'Последнее распоряжение:')} <strong>{room.lastDirective}</strong>
        </p>
      )}

      {room.pendingManagementRequest && (
        <p className="managed-room-pending">
          {t(language, 'Есть запрос на рассмотрении высшего руководства. Кабинет пока не изменён.')}
        </p>
      )}

      {room.configured && (
        <>
          <details className="managed-room-schedule">
            <summary>{t(language, 'Посмотреть расписание')}</summary>
            {room.schedule.length > 0 ? (
              <div className="managed-schedule-list">
                {room.schedule.map((slot) => (
                  <div className="managed-schedule-row" key={slot.slot}>
                    <strong>{t(language, slot.slot)}</strong>
                    <span className={`managed-schedule-status ${slot.status}`}>{t(language, slot.note)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="managed-schedule-empty">
                {t(language, 'Расписание для кабинета пока не загружено.')}
              </p>
            )}
          </details>

          <div className="managed-room-actions">
            <button type="button" className="managed-room-secondary-btn" onClick={() => {
              setEditingType((current) => !current);
              setDeleting(false);
            }} disabled={room.pendingManagementRequest}>
              {t(language, 'Запросить смену предназначения')}
            </button>
            <button type="button" className="managed-room-delete-btn" onClick={() => {
              setDeleting((current) => !current);
              setEditingType(false);
            }} disabled={room.pendingManagementRequest}>
              {t(language, 'Запросить удаление')}
            </button>
          </div>

          {editingType && (
            <form className="managed-room-directive-form" onSubmit={submitTypeChange}>
              <label htmlFor={`room-type-${room.id}`}>{t(language, 'Новое предназначение')}</label>
              <select id={`room-type-${room.id}`} name="type" defaultValue={room.type} required>
                {ROOM_TYPES.map((type) => <option key={type} value={type}>{t(language, type)}</option>)}
              </select>
              <label htmlFor={`type-directive-${room.id}`}>
                {t(language, 'Номер документа')} <span>{t(language, '(только цифры)')}</span>
              </label>
              <input
                id={`type-directive-${room.id}`}
                name="directive-number"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                title={t(language, 'Введите номер, состоящий только из цифр')}
                placeholder={t(language, 'Например, 172026')}
                required
              />
              <label htmlFor={`type-date-${room.id}`}>{t(language, 'Дата документа')} <span>{t(language, '(обязательно)')}</span></label>
              <input
                id={`type-date-${room.id}`}
                name="directive-date"
                type="date"
                max={getToday()}
                required
              />
              <label htmlFor={`type-reason-${room.id}`}>{t(language, 'Основание запроса')} <span>{t(language, '(обязательно)')}</span></label>
              <textarea
                id={`type-reason-${room.id}`}
                name="reason"
                rows="2"
                placeholder={t(language, 'Например, оборудование в кабинете заменено')}
                required
              />
              <button type="submit" className="managed-room-primary-btn">
                {t(language, 'Отправить на рассмотрение')}
              </button>
            </form>
          )}

          {deleting && (
            <form className="managed-room-directive-form delete-form" onSubmit={submitDeletion}>
              <p>{t(language, 'Кабинет не будет удалён до решения высшего руководства.')}</p>
              <label htmlFor={`delete-directive-${room.id}`}>
                {t(language, 'Номер документа')} <span>{t(language, '(только цифры)')}</span>
              </label>
              <input
                id={`delete-directive-${room.id}`}
                name="directive-number"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                title={t(language, 'Введите номер, состоящий только из цифр')}
                placeholder={t(language, 'Например, 242026')}
                required
              />
              <label htmlFor={`delete-date-${room.id}`}>{t(language, 'Дата документа')} <span>{t(language, '(обязательно)')}</span></label>
              <input
                id={`delete-date-${room.id}`}
                name="directive-date"
                type="date"
                max={getToday()}
                required
              />
              <label htmlFor={`delete-reason-${room.id}`}>{t(language, 'Основание запроса')} <span>{t(language, '(обязательно)')}</span></label>
              <textarea
                id={`delete-reason-${room.id}`}
                name="reason"
                rows="2"
                placeholder={t(language, 'Кратко опишите причину удаления')}
                required
              />
              <button type="submit" className="managed-room-delete-btn">
                {t(language, 'Отправить на рассмотрение')}
              </button>
            </form>
          )}
        </>
      )}
    </article>
  );
}

function RoomManagement({ rooms, bookings, requests, onActivateRoom, onRequestChange, language }) {
  const [query, setQuery] = useState('');
  const [floorFilter, setFloorFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const roomTypes = useMemo(
    () => [...new Set(rooms.map((room) => room.type).filter(Boolean))].sort(),
    [rooms]
  );
  const visibleRooms = rooms.filter((room) => {
    const matchesQuery = room.number.toLowerCase().includes(query.trim().toLowerCase());
    const matchesFloor = floorFilter === 'all' || room.floor === Number(floorFilter);
    const matchesType = typeFilter === 'all' || room.type === typeFilter;
    return matchesQuery && matchesFloor && matchesType;
  });
  const activeCount = rooms.filter((room) => room.configured).length;
  const standardRoomCount = rooms.filter((room) => !room.legacyNumber).length;
  const legacyRoomCount = rooms.filter((room) => room.legacyNumber).length;
  const waitingDirectives = bookings.filter((booking) => booking.status === 'pending').length;
  const pendingRequests = requests.filter((request) => request.status === 'pending');

  return (
    <section className="room-management-page" aria-labelledby="room-management-title">
      <header className="room-management-header">
        <span className="info-page-kicker">{t(language, 'Корпус 7 · Доступ администратора')}</span>
        <h1 id="room-management-title">{t(language, 'Управление аудиториями')}</h1>
        <p>
          {t(language, 'Каталог 2–11 этажей. Запросы на изменение предназначения и удаление отправляются высшему руководству и не применяются до его решения.')}
        </p>
        <p className="room-management-demo-note">
          {t(language, 'Демо-режим: запросы хранятся только в этом браузере. До подключения сервера руководство их не получит.')}
        </p>
      </header>

      <div className="room-management-summary">
        <div><span>{t(language, 'Кабинетов по схеме этажей 2–11')}</span><strong>{standardRoomCount}</strong></div>
        <div><span>{t(language, 'Добавлено в систему')}</span><strong>{activeCount}</strong></div>
        <div><span>{t(language, 'Ожидают решения по броням')}</span><strong>{waitingDirectives}</strong></div>
      </div>
      {legacyRoomCount > 0 && (
        <p className="room-management-legacy-note">
          {t(language, 'В исходном каталоге есть')} {legacyRoomCount} {t(language, 'кабинет вне принятой нумерации. Он сохранён отдельно.')}
        </p>
      )}

      <section className="room-requests-panel" aria-labelledby="room-requests-title">
        <div className="room-requests-heading">
          <div>
            <h2 id="room-requests-title">{t(language, 'На рассмотрении высшего руководства')}</h2>
            <p>{t(language, 'До одобрения данные кабинетов остаются без изменений.')}</p>
          </div>
          <span>{pendingRequests.length}</span>
        </div>
        {pendingRequests.length > 0 ? (
          <div className="room-requests-list">
            {pendingRequests.map((request) => (
              <article className="room-request-card" key={request.id}>
                <div>
                  <strong>{t(language, request.roomNumber)}</strong>
                  <span>{request.action === 'delete' ? t(language, 'Запрос на удаление') : `${t(language, 'Смена типа:')} ${t(language, request.previousType)} → ${t(language, request.requestedType)}`}</span>
                </div>
                <p>{request.reason}</p>
                <small>{t(language, 'Документ №')} {request.directiveNumber} {t(language, 'от')} {request.directiveDate}</small>
                <span className="room-request-status">{t(language, 'Ожидает решения')}</span>
              </article>
            ))}
          </div>
        ) : (
          <p className="room-requests-empty">{t(language, 'Запросов на рассмотрении пока нет.')}</p>
        )}
      </section>

      <section className="room-add-panel" aria-labelledby="room-add-title">
        <div>
          <h2 id="room-add-title">{t(language, 'Добавить аудиторию')}</h2>
          <p>{t(language, 'На этажах 2–11 предусмотрены кабинеты с номерами от 1 до 9.')}</p>
        </div>
        <RoomAddForm rooms={rooms} onActivateRoom={onActivateRoom} language={language} />
      </section>

      <div className="room-management-filters">
        <label className="room-search-field">
          <span>{t(language, 'Поиск по номеру')}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(language, 'Например, 706')}
          />
        </label>
        <label>
          <span>{t(language, 'Этаж')}</span>
          <select value={floorFilter} onChange={(event) => setFloorFilter(event.target.value)}>
            <option value="all">{t(language, 'Все этажи')}</option>
            {BUILDING_FLOORS.map((floor) => <option key={floor} value={floor}>{floor} {t(language, 'этаж')}</option>)}
          </select>
        </label>
        <label>
          <span>{t(language, 'Предназначение')}</span>
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="all">{t(language, 'Все типы')}</option>
            {roomTypes.map((type) => <option key={type} value={type}>{t(language, type)}</option>)}
          </select>
        </label>
      </div>

      <div className="managed-room-list" aria-live="polite">
        {visibleRooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            onRequestChange={onRequestChange}
            language={language}
          />
        ))}
        {visibleRooms.length === 0 && (
          <p className="managed-room-empty">{t(language, 'По заданным фильтрам аудитории не найдены.')}</p>
        )}
      </div>
    </section>
  );
}

function RoomAddForm({ rooms, onActivateRoom, language }) {
  const [floor, setFloor] = useState(String(BUILDING_FLOORS[0]));
  const [roomNumber, setRoomNumber] = useState('1');

  const roomId = Number(floor) * 100 + Number(roomNumber);
  const room = rooms.find((item) => item.id === roomId);
  const unavailable = !room || room.configured || room.deleted;
  const suggestedType = ROOM_TYPES.includes(room?.type)
    ? room.type
    : roomId % 10 === 6
    ? 'Лекционный класс'
    : 'Обычный класс';
  const selectableTypes = roomId % 10 === 6 ? ['Лекционный класс'] : ROOM_TYPES;
  const [type, setType] = useState(suggestedType);

  const handleFloorChange = (value) => {
    const nextId = Number(value) * 100 + Number(roomNumber);
    const nextRoom = rooms.find((item) => item.id === nextId);
    setFloor(value);
    setType(
      ROOM_TYPES.includes(nextRoom?.type)
        ? nextRoom.type
        : nextId % 10 === 6
        ? 'Лекционный класс'
        : 'Обычный класс'
    );
  };

  const handleNumberChange = (value) => {
    const nextId = Number(floor) * 100 + Number(value);
    const nextRoom = rooms.find((item) => item.id === nextId);
    setRoomNumber(value);
    setType(
      ROOM_TYPES.includes(nextRoom?.type)
        ? nextRoom.type
        : nextId % 10 === 6
        ? 'Лекционный класс'
        : 'Обычный класс'
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!unavailable) onActivateRoom(roomId, type);
  };

  return (
    <form className="room-add-form" onSubmit={handleSubmit}>
      <label>
        <span>{t(language, 'Этаж')}</span>
        <select value={floor} onChange={(event) => handleFloorChange(event.target.value)}>
          {BUILDING_FLOORS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label>
        <span>{t(language, 'Кабинет')}</span>
        <select value={roomNumber} onChange={(event) => handleNumberChange(event.target.value)}>
          {Array.from({ length: 9 }, (_, index) => String(index + 1)).map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        <span>{t(language, 'Тип')}</span>
        <select value={type} onChange={(event) => setType(event.target.value)}>
          {selectableTypes.map((item) => <option key={item} value={item}>{t(language, item)}</option>)}
        </select>
      </label>
      <button type="submit" className="managed-room-primary-btn" disabled={unavailable}>
        {t(language, room?.deleted ? 'Кабинет удалён' : room?.configured ? 'Уже добавлен' : 'Добавить кабинет')}
      </button>
    </form>
  );
}

export default RoomManagement;
