import { t } from '../i18n';

const STATUS_LABELS = {
  pending: 'Ожидает решения',
  approved: 'Одобрено',
  rejected: 'Отклонено',
};

function formatBookingDate(date, language) {
  const locale = { KZ: 'kk-KZ', RU: 'ru-RU', EN: 'en-US' }[language] || 'ru-RU';
  return new Date(`${date}T00:00:00`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function BookingCard({ booking, adminView, onApprove, onReject, language }) {
  const handleReject = (event) => {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('rejection-reason');
    onReject(booking.id, String(reason || '').trim());
    event.currentTarget.reset();
  };

  return (
    <article className="booking-record-card">
      <div className="booking-record-heading">
        <div>
          <span className={`booking-status-badge ${booking.status}`}>
            {t(language, STATUS_LABELS[booking.status])}
          </span>
          <h2>{t(language, booking.roomNumber)}</h2>
        </div>
        <span className="booking-record-date">{formatBookingDate(booking.date, language)}</span>
      </div>

      <div className="booking-record-details">
        <div><span>{t(language, 'Время')}</span><strong>{t(language, booking.slot)}</strong></div>
        <div><span>{t(language, 'Цель')}</span><strong>{t(language, booking.purpose)}</strong></div>
        <div><span>{t(language, 'Группа')}</span><strong>{t(language, booking.assignee)}</strong></div>
        {adminView && <div><span>{t(language, 'Преподаватель')}</span><strong>{booking.teacher}</strong></div>}
      </div>

      {booking.status === 'rejected' && (
        <div className="booking-rejection-reason">
          <strong>{t(language, 'Причина отказа')}</strong>
          <p>{t(language, booking.rejectionReason)}</p>
        </div>
      )}

      {adminView && booking.status === 'pending' && booking.databaseId && (
        <p className="booking-data-notice">
          {t(language, 'Эта заявка загружена из PostgreSQL; одобрение и отклонение через API пока не подключены.')}
        </p>
      )}

      {adminView && booking.status === 'pending' && !booking.databaseId && (
        <div className="booking-review-actions">
          <button
            type="button"
            className="booking-approve-btn"
            onClick={() => onApprove(booking.id)}
          >
            {t(language, 'Одобрить заявку')}
          </button>
          <form className="booking-reject-form" onSubmit={handleReject}>
            <label htmlFor={`rejection-reason-${booking.id}`}>
              {t(language, 'Причина отказа (обязательно)')}
            </label>
            <textarea
              id={`rejection-reason-${booking.id}`}
              name="rejection-reason"
              rows="2"
              placeholder={t(language, 'Например: в это время запланирован тренинг или уборка')}
              required
            />
            <button type="submit" className="booking-reject-btn">
              {t(language, 'Отклонить с причиной')}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}

function BookingDashboard({ adminView, bookings, onApprove, onReject, language }) {
  const hasDatabaseBookings = bookings.some((booking) => booking.databaseId);
  const counts = bookings.reduce(
    (result, booking) => ({ ...result, [booking.status]: result[booking.status] + 1 }),
    { pending: 0, approved: 0, rejected: 0 }
  );
  const orderedBookings = [...bookings].sort((first, second) =>
    first.date.localeCompare(second.date) || first.slotIndex - second.slotIndex
  );

  return (
    <section className="booking-dashboard" aria-labelledby="booking-dashboard-title">
      <header className="booking-dashboard-header">
        <span className="info-page-kicker">{t(language, adminView ? 'Панель администратора' : 'Кабинет преподавателя')}</span>
        <h1 id="booking-dashboard-title">
          {t(language, adminView ? 'Управление бронированиями' : 'Мои бронирования')}
        </h1>
        <p>
          {adminView
            ? t(language, 'Проверьте цель и время каждой заявки. При отказе укажите причину — она будет видна преподавателю.')
            : t(language, 'Здесь собраны ваши заявки, решения администратора и причины отклонения.')}
        </p>
        <p className="booking-data-notice">
          {t(
            language,
            hasDatabaseBookings
              ? 'Данные из PostgreSQL доступны для просмотра; управление ими через API пока не подключено.'
              : 'Демо-режим: заявки сохраняются в этом браузере и не синхронизируются между устройствами.'
          )}
        </p>
      </header>

      <div className="booking-summary-grid" aria-label={t(language, 'Сводка бронирований')}>
        <div className="booking-summary-card pending"><span>{t(language, 'Ожидают решения')}</span><strong>{counts.pending}</strong></div>
        <div className="booking-summary-card approved"><span>{t(language, 'Одобрено')}</span><strong>{counts.approved}</strong></div>
        <div className="booking-summary-card rejected"><span>{t(language, 'Отклонено')}</span><strong>{counts.rejected}</strong></div>
      </div>

      <div className="booking-dashboard-list">
        {orderedBookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            adminView={adminView}
            onApprove={onApprove}
            onReject={onReject}
            language={language}
          />
        ))}
        {orderedBookings.length === 0 && (
          <div className="booking-empty-state">
            <h2>{t(language, adminView ? 'Новых заявок пока нет' : 'У вас пока нет бронирований')}</h2>
            <p>
              {adminView
                ? t(language, 'Заявки преподавателей появятся здесь после отправки.')
                : t(language, 'Выберите свободный кабинет и отправьте заявку на бронирование.')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default BookingDashboard;
