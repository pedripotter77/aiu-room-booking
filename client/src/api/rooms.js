export async function fetchRooms(signal) {
  const response = await fetch('/api/rooms', { signal });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Не удалось загрузить кабинеты: HTTP ${response.status}`);
  }

  const rooms = await response.json();
  if (!Array.isArray(rooms)) {
    throw new Error('API вернуло некорректный список кабинетов');
  }

  return rooms;
}

export async function fetchBookings(signal) {
  const response = await fetch('/api/bookings', { signal });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Не удалось загрузить бронирования: HTTP ${response.status}`);
  }

  const bookings = await response.json();
  if (!Array.isArray(bookings)) {
    throw new Error('API вернуло некорректный список бронирований');
  }

  return bookings;
}

export async function createBooking(booking) {
  const response = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(booking),
  });

  if (!response.ok) {
    const message = await response.text();
    const error = new Error(message || `Не удалось отправить бронь: HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }

  const result = await response.json();
  if (!Number.isInteger(result.booking_id)) {
    throw new Error('API не вернуло ID созданного бронирования');
  }

  return result;
}
