async function getErrorMessage(response, fallback) {
  const body = await response.text();
  if (!body) return fallback;
  try {
    const parsed = JSON.parse(body);
    return parsed.error || parsed.message || fallback;
  } catch {
    return body;
  }
}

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

export async function fetchCurrentUser(signal) {
  const response = await fetch('/api/auth/me', { signal });
  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error(await response.text() || `Не удалось проверить вход: HTTP ${response.status}`);
  }
  return response.json();
}

export async function login(username, password) {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Не удалось войти: HTTP ${response.status}`));
  }
  return response.json();
}

export async function register(name, username, password) {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, username, password }),
  });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Не удалось создать аккаунт: HTTP ${response.status}`));
  }
  return response.json();
}

export async function logout() {
  const response = await fetch('/api/auth/logout', { method: 'POST' });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Не удалось выйти: HTTP ${response.status}`));
  }
}

export async function createBooking(booking) {
  const response = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(booking),
  });

  if (!response.ok) {
    const message = await getErrorMessage(response, `Не удалось отправить бронь: HTTP ${response.status}`);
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

export async function updateBookingDecision(bookingId, status, rejectionReason = '') {
  const response = await fetch(`/api/bookings/${bookingId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, rejection_reason: rejectionReason }),
  });
  if (!response.ok) {
    const message = await getErrorMessage(response, `Не удалось сохранить решение: HTTP ${response.status}`);
    const error = new Error(message || `Не удалось сохранить решение: HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}
