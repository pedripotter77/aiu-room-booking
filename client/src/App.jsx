import { useEffect, useMemo, useState } from 'react';
import './App.css';
import './styles/theme.css';
import BookingModal from './components/BookingModal';
import Header from './components/Header';
import { ContactsPage, RulesPage } from './components/InfoPages';
import RoomsBoard from './components/RoomsBoard';
import StatusPanel from './components/StatusPanel';
import { INITIAL_BOOKINGS } from './data/bookingsData';
import {
  createInitialRoomInventory,
  createRoomSchedule,
  ROOM_TYPES,
} from './data/roomInventory';
import ROOMS_DATA from './data/roomsData';
import BookingDashboard from './components/BookingDashboard';
import ProfileModal from './components/ProfileModal';
import RoomManagement from './components/RoomManagement';
import UserProfilePage from './components/UserProfilePage';
import SettingsModal from './components/SettingsModal';
import { t } from './i18n';
import {
  createBooking,
  fetchBookings,
  fetchCurrentUser,
  fetchRooms,
  login,
  logout,
  register,
  updateBookingDecision,
} from './api/rooms';

const BOOKINGS_STORAGE_KEY = 'aiu-room-booking-bookings';
const ROOMS_STORAGE_KEY = 'aiu-room-booking-inventory';
const ROOM_REQUESTS_STORAGE_KEY = 'aiu-room-change-requests';
const SETTINGS_STORAGE_KEY = 'aiu-room-booking-settings';
const DEFAULT_SETTINGS = {
  language: 'RU',
  theme: 'light',
  compact: false,
  notifications: true,
};

function loadSettings() {
  try {
    const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
  } catch (error) {
    console.error('Не удалось прочитать настройки интерфейса:', error);
    return DEFAULT_SETTINGS;
  }
}

function readStoredArray(key, fallback) {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) return fallback;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Stored value must be an array');
    return parsed;
  } catch (error) {
    console.error(`Не удалось прочитать данные "${key}" из браузера:`, error);
    return fallback;
  }
}

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMinutesFromTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function mapApiBooking(booking, apiRoomsByNumber) {
  const roomId = Number(booking.room_number);
  const room =
    apiRoomsByNumber.get(String(booking.room_number)) ||
    ROOMS_DATA.find((item) => item.id === roomId);
  const schedule = Array.isArray(room?.schedule) ? room.schedule : [];
  const bookingDate = booking.start_time.slice(0, 10);
  const startTime = booking.start_time.slice(11, 16);
  const endTime = booking.end_time.slice(11, 16);
  const bookingStart = getMinutesFromTime(startTime);
  const bookingEnd = getMinutesFromTime(endTime);
  const slotIndices = schedule.reduce((indices, slot, index) => {
    if (
      slot.start &&
      slot.end &&
      getMinutesFromTime(slot.start) < bookingEnd &&
      getMinutesFromTime(slot.end) > bookingStart
    ) {
      indices.push(index);
    }
    return indices;
  }, []);
  const exactSlot = slotIndices
    .map((index) => schedule[index])
    .find((slot) => slot.start === startTime && slot.end === endTime);
  const discipline =
    booking.discipline || (booking.status === 'pending' ? 'Заявка на бронирование' : 'Забронировано');
  const [purpose, ...assigneeParts] = discipline.split(' — ');

  return {
    id: `database-booking-${booking.id}`,
    databaseId: booking.id,
    userId: booking.user_id,
    teacher: booking.user_name,
    roomId,
    roomNumber: `Кабинет ${booking.room_number}`,
    date: bookingDate,
    slotIndex: slotIndices[0] ?? -1,
    slotIndices,
    slot: exactSlot ? exactSlot.slot : `${startTime} – ${endTime}`,
    purpose,
    assignee: assigneeParts.join(' — ') || '—',
    status: booking.status,
    rejectionReason: booking.rejection_reason || '',
    previousSlotStatus: 'free',
    previousSlotNote: 'СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)',
    createdAt: '',
  };
}

function loadRoomInventory() {
  const storedRooms = readStoredArray(ROOMS_STORAGE_KEY, null);
  if (!storedRooms) return createInitialRoomInventory();

  const originalRooms = new Map(ROOMS_DATA.map((room) => [room.id, room]));
  return storedRooms.filter((room) => room.id !== 1010 && room.id !== 1110).map((room) => {
    const originalRoom = originalRooms.get(room.id);
    if (originalRoom && (room.deleted || room.lastDirective)) {
      return { ...originalRoom, configured: true, deleted: false };
    }
    if (room.deleted) {
      return {
        ...room,
        type: room.id % 10 === 6 ? 'Лекционный класс' : 'Не указано',
        category: 'unconfigured',
        statusLabel: 'Не добавлен',
        status: 'Нет данных о состоянии кабинета',
        schedule: [],
        configured: false,
        deleted: false,
        lastDirective: undefined,
      };
    }
    if (room.lastDirective) {
      return {
        ...room,
        type: room.id % 10 === 6 ? 'Лекционный класс' : 'Не указано',
        lastDirective: undefined,
      };
    }
    if (originalRoom) {
      const storedSchedule = Array.isArray(room.schedule) ? room.schedule : [];
      return {
        ...room,
        schedule: originalRoom.schedule.map((slot, index) => ({
          ...slot,
          status: room.id === 404 ? storedSchedule[index]?.status ?? slot.status : slot.status,
          note: room.id === 404 ? storedSchedule[index]?.note ?? slot.note : slot.note,
        })),
      };
    }
    return room;
  });
}

function applyBookingToRooms(rooms, booking, status) {
  if (booking.date !== getLocalDate()) return rooms;
  const slotIndices = booking.slotIndices || [booking.slotIndex];
  return rooms.map((room) => {
    if (room.id !== booking.roomId || !Array.isArray(room.schedule)) return room;
    const schedule = room.schedule.map((slot, index) => {
      if (!slotIndices.includes(index)) return slot;
      if (status === 'rejected') {
        return {
          ...slot,
          status: booking.previousSlotStatus || 'free',
          note: booking.previousSlotNote || 'СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)',
        };
      }
      return {
        ...slot,
        status: status === 'approved' ? 'booked' : 'pending',
        note: `${status === 'approved' ? 'Одобрено' : 'Ожидает решения'}: ${booking.purpose}`,
      };
    });
    return { ...room, schedule };
  });
}

function App() {
  const [activeModal, setActiveModal] = useState(null);
  const [activePage, setActivePage] = useState('rooms');
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [statusPanelPosition, setStatusPanelPosition] = useState(null);
  const [profilePosition, setProfilePosition] = useState({ top: 0, left: 0, maxHeight: 0 });
  const [settings, setSettings] = useState(loadSettings);
  const [bookingRoomId, setBookingRoomId] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const role = authUser?.role || 'student';
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(null);
  const [purpose, setPurpose] = useState('Открытая лекция / Высшая математика');
  const [assigneeOrGroup, setAssigneeOrGroup] = useState('ИС 24-А');
  const [toast, setToast] = useState(null);
  const [apiRooms, setApiRooms] = useState([]);
  const [apiError, setApiError] = useState(null);
  const [bookings, setBookings] = useState(() =>
    readStoredArray(BOOKINGS_STORAGE_KEY, INITIAL_BOOKINGS)
  );
  const [roomInventory, setRoomInventory] = useState(() =>
    loadRoomInventory()
  );
  const [roomRequests, setRoomRequests] = useState(() =>
    readStoredArray(ROOM_REQUESTS_STORAGE_KEY, [])
  );
  const apiRoomsByNumber = useMemo(
    () => new Map(apiRooms.map((room) => [String(room.room_number), room])),
    [apiRooms]
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchRooms(controller.signal)
      .then((loadedRooms) => {
        setApiRooms(loadedRooms);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Не удалось загрузить кабинеты из API:', error);
        setApiError(error.message);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentUser(controller.signal)
      .then(setAuthUser)
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Не удалось восстановить сессию:', error);
        setAuthError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAuthLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchBookings(controller.signal)
      .then((loadedBookings) => {
        const apiRoomNumbers = new Set(apiRooms.map((room) => String(room.room_number)));
        const mappedBookings = loadedBookings.map((booking) =>
          mapApiBooking(booking, apiRoomsByNumber)
        );
        setBookings((previousBookings) => [
          ...previousBookings.filter((booking) => !apiRoomNumbers.has(String(booking.roomId))),
          ...mappedBookings,
        ]);
        console.info(`Загружено из API: ${loadedBookings.length} бронирований`);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Не удалось загрузить бронирования из API:', error);
        setApiError(error.message);
      });

    return () => controller.abort();
  }, [apiRooms, apiRoomsByNumber, authUser]);

  const managedRooms = useMemo(
    () =>
      roomInventory.map((room) => {
        const apiRoom = apiRoomsByNumber.get(String(room.id));
        const roomWithApiData = apiRoom
          ? {
              ...room,
              databaseId: apiRoom.id,
              type: apiRoom.room_type || room.type,
              capacity: apiRoom.capacity || room.capacity,
              schedule: Array.isArray(apiRoom.schedule) ? apiRoom.schedule : room.schedule,
            }
          : room;
        const pendingManagementRequest = roomRequests.find(
          (request) => request.roomId === room.id && request.status === 'pending'
        );
        const currentRoom =
          !roomWithApiData.configured || roomWithApiData.deleted
            ? roomWithApiData
            : bookings.reduce(
                (currentRooms, booking) =>
                  booking.status === 'pending' || booking.status === 'approved'
                    ? applyBookingToRooms(currentRooms, booking, booking.status)
                    : currentRooms,
                [roomWithApiData]
              )[0];
        return { ...currentRoom, pendingManagementRequest: Boolean(pendingManagementRequest) };
      }),
    [roomInventory, apiRoomsByNumber, bookings, roomRequests]
  );
  const rooms = useMemo(
    () => managedRooms.filter((room) => room.configured && !room.deleted),
    [managedRooms]
  );
  const teacherBookings = bookings.filter((booking) =>
    booking.databaseId
      ? booking.userId === authUser?.id
      : authUser && booking.teacher === authUser.name
  );
  const bookingCounts = (role === 'admin' ? bookings : teacherBookings).reduce(
    (counts, booking) => ({ ...counts, [booking.status]: counts[booking.status] + 1 }),
    { pending: 0, approved: 0, rejected: 0 }
  );

  const freeRooms = rooms.filter((room) => room.category === 'free');
  const busyRooms = rooms.filter((room) => room.category === 'busy');
  const bookedRooms = rooms.filter((room) => room.category === 'booked');
  const selectableRooms = rooms.filter(
    (room) => Array.isArray(room.schedule) && room.schedule.length > 0
  );
  const selectedRoom = rooms.find((room) => room.id === bookingRoomId) || null;
  const currentStatusRooms =
    activeModal === 'free'
      ? freeRooms
      : activeModal === 'busy'
      ? busyRooms
      : activeModal === 'booked'
      ? bookedRooms
      : [];

  const toggleMenu = (event) => {
    if (activeModal === 'menu') {
      setActiveModal(null);
      return;
    }

    const buttonBounds = event.currentTarget.getBoundingClientRect();
    setMenuPosition({
      top: buttonBounds.bottom + 8,
      left: Math.max(16, Math.min(buttonBounds.left, window.innerWidth - 436)),
    });
    setActiveModal('menu');
  };

  const openProfile = (event) => {
    const iconBounds = event.currentTarget.getBoundingClientRect();
    const width = Math.min(460, window.innerWidth - 32);
    const top = Math.min(iconBounds.bottom + 8, window.innerHeight - 16);
    setProfilePosition({
      top,
      left: Math.max(16, Math.min(iconBounds.right - width, window.innerWidth - width - 16)),
      maxHeight: Math.max(120, window.innerHeight - top - 16),
    });
    setActiveModal('profile');
  };

  useEffect(() => {
    if (!activeModal && !bookingRoomId) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActiveModal(null);
        setBookingRoomId(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, bookingRoomId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        BOOKINGS_STORAGE_KEY,
        JSON.stringify(bookings.filter((booking) => !booking.databaseId))
      );
    } catch (error) {
      console.error('Не удалось сохранить бронирования в браузере:', error);
      showToast(t(settings.language, 'Не удалось сохранить бронирования в этом браузере'));
    }
  }, [bookings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(roomInventory));
    } catch (error) {
      console.error('Не удалось сохранить каталог кабинетов в браузере:', error);
      showToast(t(settings.language, 'Не удалось сохранить изменения каталога в этом браузере'));
    }
  }, [roomInventory]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ROOM_REQUESTS_STORAGE_KEY, JSON.stringify(roomRequests));
    } catch (error) {
      console.error('Не удалось сохранить запросы на изменение кабинетов:', error);
      showToast(t(settings.language, 'Не удалось сохранить запросы в этом браузере'));
    }
  }, [roomRequests]);

  useEffect(() => {
    document.documentElement.lang = { KZ: 'kk', RU: 'ru', EN: 'en' }[settings.language] || 'ru';
    document.title = t(settings.language, 'documentTitle');
  }, [settings.language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('Не удалось сохранить настройки интерфейса:', error);
    }
  }, [settings]);

  useEffect(() => {
    if (role === 'teacher') {
      setPurpose('Открытая лекция / Высшая математика');
      setAssigneeOrGroup('ИС 24-А');
    } else if (role === 'admin') {
      setPurpose('Открытая лекция / Спецкурс');
      setAssigneeOrGroup('Кафедра ИТ - Проф. Ибрагимов');
    }
  }, [role]);

  useEffect(() => {
    if (!selectedRoom || !Array.isArray(selectedRoom.schedule)) {
      setSelectedSlotIndex(null);
      return;
    }
    const firstFreeIdx = selectedRoom.schedule.findIndex((item) => item.status === 'free');
    setSelectedSlotIndex(firstFreeIdx !== -1 ? firstFreeIdx : null);
  }, [bookingRoomId, selectedRoom]);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => {
      setToast((previousToast) => (previousToast === message ? null : previousToast));
    }, 3200);
  };

  const replaceDatabaseBookings = (loadedBookings) => {
    const apiRoomNumbers = new Set(apiRooms.map((room) => String(room.room_number)));
    setBookings((previousBookings) => [
      ...previousBookings.filter((booking) => !apiRoomNumbers.has(String(booking.roomId))),
      ...loadedBookings.map((booking) => mapApiBooking(booking, apiRoomsByNumber)),
    ]);
  };

  const handleLogin = async (credentials) => {
    setAuthError(null);
    try {
      const user = await login(credentials.username, credentials.password);
      setAuthUser(user);
      showToast(`${t(settings.language, 'Вход выполнен')}: ${user.name}`);
      return true;
    } catch (error) {
      console.error('Не удалось выполнить вход:', error);
      setAuthError(error.message);
      return false;
    }
  };

  const handleRegister = async (details) => {
    setAuthError(null);
    try {
      const user = await register(details.name, details.username, details.password);
      setAuthUser(user);
      showToast(`${t(settings.language, 'Аккаунт создан')}: ${user.name}`);
      return true;
    } catch (error) {
      console.error('Не удалось создать аккаунт:', error);
      setAuthError(error.message);
      return false;
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    try {
      await logout();
      setAuthUser(null);
      replaceDatabaseBookings(await fetchBookings());
      if (activePage === 'booking-management' || activePage === 'my-bookings' || activePage === 'room-management') {
        setActivePage('rooms');
      }
      showToast(t(settings.language, 'Вы вышли из системы'));
    } catch (error) {
      console.error('Не удалось выйти из системы:', error);
      setAuthError(error.message);
    }
  };

  const handleActivateRoom = (roomId, type) => {
    if (role !== 'admin') return;
    if (!ROOM_TYPES.includes(type)) {
      showToast(t(settings.language, 'Выберите допустимое предназначение кабинета'));
      return;
    }
    if (roomId % 10 === 6 && type !== 'Лекционный класс') {
      showToast(t(settings.language, 'Кабинеты с номером на 6 добавляются как лекционные'));
      return;
    }

    const room = roomInventory.find((item) => item.id === roomId);
    if (!room || room.configured || room.deleted) {
      showToast(t(settings.language, 'Этот кабинет нельзя добавить повторно'));
      return;
    }

    setRoomInventory((previousRooms) =>
      previousRooms.map((item) =>
        item.id === roomId
          ? {
              ...item,
              type,
              category: 'free',
              statusLabel: 'Свободен',
              status: 'Не забронирован',
              capacity: 30,
              schedule: createRoomSchedule(),
              configured: true,
            }
          : item
      )
    );
    showToast(`${t(settings.language, room.number)} ${t(settings.language, 'добавлен в каталог корпуса 7')}`);
  };

  const handleRequestRoomChange = (
    roomId,
    action,
    requestedType,
    directiveNumber,
    directiveDate,
    reason
  ) => {
    if (role !== 'admin') return false;
    const room = roomInventory.find((item) => item.id === roomId && item.configured);
    if (!room) {
      showToast(t(settings.language, 'Кабинет не найден или уже удалён'));
      return false;
    }
    if (!/^\d+$/.test(String(directiveNumber || ''))) {
      showToast(t(settings.language, 'Номер документа должен содержать только цифры'));
      return false;
    }
    const parsedDirectiveDate = new Date(`${directiveDate}T00:00:00`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(directiveDate) ||
      Number.isNaN(parsedDirectiveDate.getTime()) ||
      directiveDate > getLocalDate()
    ) {
      showToast(t(settings.language, 'Укажите корректную дату документа не позднее сегодняшнего дня'));
      return false;
    }
    if (!String(reason || '').trim()) {
      showToast(t(settings.language, 'Укажите основание запроса'));
      return false;
    }
    if (action === 'change-type' && (!ROOM_TYPES.includes(requestedType) || requestedType === room.type)) {
      showToast(t(settings.language, 'Выберите новое предназначение кабинета'));
      return false;
    }
    if (action !== 'change-type' && action !== 'delete') {
      showToast(t(settings.language, 'Неизвестный тип запроса'));
      return false;
    }
    if (roomRequests.some((request) => request.roomId === roomId && request.status === 'pending')) {
      showToast(t(settings.language, 'Для этого кабинета уже есть запрос на рассмотрении'));
      return false;
    }
    if (
      action === 'delete' &&
      bookings.some(
        (booking) =>
          booking.roomId === roomId &&
          booking.date >= getLocalDate() &&
          (booking.status === 'pending' || booking.status === 'approved')
      )
    ) {
      showToast(t(settings.language, 'Нельзя запросить удаление: у кабинета есть ожидающее или одобренное бронирование'));
      return false;
    }

    const request = {
      id: `room-request-${roomId}-${Date.now()}`,
      roomId,
      roomNumber: room.number,
      action,
      previousType: room.type,
      requestedType: action === 'change-type' ? requestedType : null,
      directiveNumber,
      directiveDate,
      reason: String(reason).trim(),
      status: 'pending',
      submittedAt: new Date().toISOString(),
    };
    setRoomRequests((previousRequests) => [request, ...previousRequests]);
    showToast(t(settings.language, 'Запрос отправлен высшему руководству. Кабинет пока не изменён.'));
    return true;
  };

  const openBookingModal = (roomId) => {
    const target = rooms.find((room) => room.id === roomId);
    const selectedRoomId = target ? target.id : selectableRooms[0]?.id ?? null;

    setActiveModal(null);
    setBookingRoomId(selectedRoomId);
  };

  const handleSubmitBooking = async (event) => {
    event.preventDefault();
    if (!selectedRoom || selectedSlotIndex === null) {
      showToast(t(settings.language, 'Выберите свободную пару'));
      return;
    }

    const chosenSlot = selectedRoom.schedule[selectedSlotIndex];
    if (!chosenSlot || chosenSlot.status !== 'free') {
      showToast(t(settings.language, 'Выбранная пара недоступна'));
      return;
    }

    if (role !== 'teacher') {
      showToast(
        role === 'admin'
          ? t(settings.language, 'Прямое бронирование администратора через API пока не подключено')
          : t(settings.language, 'Для отправки заявки войдите как преподаватель')
      );
      return;
    }
    if (!selectedRoom.databaseId) {
      showToast(t(settings.language, 'Этот кабинет пока не подключён к API'));
      return;
    }
    if (!chosenSlot.start || !chosenSlot.end) {
      showToast(t(settings.language, 'У выбранной пары не заданы точные границы времени'));
      return;
    }

    const bookingDate = getLocalDate();
    const purposeValue = purpose.trim() || 'Не указана';
    const assigneeValue = assigneeOrGroup.trim() || 'Не указана';

    let databaseBookingId;
    try {
      const apiResult = await createBooking({
        room_id: selectedRoom.databaseId,
        discipline: `${purposeValue} — ${assigneeValue}`,
        start_time: `${bookingDate} ${chosenSlot.start}:00`,
        end_time: `${bookingDate} ${chosenSlot.end}:00`,
      });
      databaseBookingId = apiResult.booking_id;
    } catch (error) {
      console.error('Не удалось создать бронирование через API:', error);
      showToast(
        error.status === 409
          ? t(settings.language, 'Кабинет уже занят на выбранное время')
          : `${t(settings.language, 'Не удалось отправить заявку')}: ${error.message}`
      );
      return;
    }

    const booking = {
      id: `database-booking-${databaseBookingId}`,
      databaseId: databaseBookingId,
      userId: authUser.id,
      teacher: authUser.name,
      roomId: selectedRoom.id,
      roomNumber: selectedRoom.number,
      date: bookingDate,
      slotIndex: selectedSlotIndex,
      slot: chosenSlot.slot,
      purpose: purposeValue,
      assignee: assigneeValue,
      status: 'pending',
      rejectionReason: '',
      previousSlotStatus: chosenSlot.status,
      previousSlotNote: chosenSlot.note,
      createdAt: new Date().toISOString(),
    };

    setBookings((previousBookings) => [booking, ...previousBookings]);

    showToast(
      `${t(settings.language, 'Заявка на')} ${t(settings.language, selectedRoom.number)} (${t(settings.language, chosenSlot.slot)}) ${t(settings.language, 'отправлена администратору')}`
    );
  };

  const handleApproveBooking = async (bookingId) => {
    const booking = bookings.find((item) => item.id === bookingId);
    if (!booking || booking.status !== 'pending') return false;
    if (booking.databaseId) {
      try {
        const result = await updateBookingDecision(booking.databaseId, 'approved');
        setBookings((previousBookings) =>
          previousBookings.map((item) =>
            item.databaseId === booking.databaseId
              ? { ...item, status: result.status, rejectionReason: '' }
              : item
          )
        );
        showToast(`${t(settings.language, 'Заявка преподавателя')} ${booking.teacher} ${t(settings.language, 'одобрена')}`);
        return true;
      } catch (error) {
        console.error('Не удалось одобрить заявку:', error);
        showToast(error.message);
        return false;
      }
    }

    setBookings((previousBookings) =>
      previousBookings.map((item) =>
        item.id === bookingId ? { ...item, status: 'approved' } : item
      )
    );
    showToast(`${t(settings.language, 'Заявка преподавателя')} ${booking.teacher} ${t(settings.language, 'одобрена')}`);
    return true;
  };

  const handleRejectBooking = async (bookingId, reason) => {
    const booking = bookings.find((item) => item.id === bookingId);
    if (!booking || booking.status !== 'pending') return false;
    if (!reason.trim()) {
      showToast(t(settings.language, 'Укажите обязательную причину отказа'));
      return false;
    }
    if (booking.databaseId) {
      try {
        const result = await updateBookingDecision(booking.databaseId, 'rejected', reason.trim());
        setBookings((previousBookings) =>
          previousBookings.map((item) =>
            item.databaseId === booking.databaseId
              ? { ...item, status: result.status, rejectionReason: result.rejection_reason }
              : item
          )
        );
        showToast(t(settings.language, 'Заявка отклонена. Причина будет видна преподавателю.'));
        return true;
      } catch (error) {
        console.error('Не удалось отклонить заявку:', error);
        showToast(error.message);
        return false;
      }
    }

    setBookings((previousBookings) =>
      previousBookings.map((item) =>
        item.id === bookingId
          ? { ...item, status: 'rejected', rejectionReason: reason.trim() }
          : item
      )
    );
    showToast(t(settings.language, 'Заявка отклонена. Причина будет видна преподавателю.'));
    return true;
  };

  const openBookingsPage = (page) => {
    setActivePage(page);
    setActiveModal(null);
  };

  const openStatusPanel = (category, event) => {
    if (activeModal === category) {
      setActiveModal(null);
      return;
    }

    const buttonBounds = event.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - buttonBounds.bottom - 16;
    const spaceAbove = buttonBounds.top - 16;
    const opensAbove = spaceBelow < 360 && spaceAbove > spaceBelow;

    setStatusPanelPosition({
      top: opensAbove ? buttonBounds.top - 8 : buttonBounds.bottom + 8,
      left: Math.max(10, Math.min(buttonBounds.left, window.innerWidth - 576)),
      placement: opensAbove ? 'above' : 'below',
      maxHeight: Math.max(
        120,
        Math.min(
          Math.round(window.innerHeight * 0.75),
          (opensAbove ? spaceAbove : spaceBelow) - 8
        )
      ),
    });
    setActiveModal(category);
  };

  const handleNavigate = (page) => {
    setActivePage(page);
    setActiveModal(null);
  };

  const handleHome = () => {
    setActivePage('rooms');
    setActiveModal(null);
    setBookingRoomId(null);
  };

  return (
    <div
      className={[
        'app-layout',
        settings.theme === 'dark' ? 'theme-dark' : '',
        settings.compact ? 'compact-mode' : '',
      ].filter(Boolean).join(' ')}
    >
      {toast ? (
        <div className="toast-banner">{toast}</div>
      ) : apiError ? (
        <div className="toast-banner" role="alert">
          Не удалось загрузить данные из API: {apiError}
        </div>
      ) : null}

      <main className="content-area">
        <Header
          activeModal={activeModal}
          activePage={activePage}
          menuPosition={menuPosition}
          onHome={handleHome}
          onMenuToggle={toggleMenu}
          onNavigate={handleNavigate}
          onCloseMenu={() => setActiveModal(null)}
          onOpenProfile={openProfile}
          language={settings.language}
          onLanguageChange={(language) => setSettings((current) => ({ ...current, language }))}
          notificationsEnabled={settings.notifications}
          onNotificationClick={() => {
            showToast(settings.notifications
              ? t(settings.language, 'notificationTitle')
              : t(settings.language, 'notificationsDisabled'));
          }}
        />

        {activePage === 'rooms' && (
          <RoomsBoard
            freeRooms={freeRooms}
            busyRooms={busyRooms}
            bookedRooms={bookedRooms}
            activeModal={activeModal}
            onOpenStatusPanel={openStatusPanel}
            onBook={openBookingModal}
            language={settings.language}
          />
        )}
        {activePage === 'rules' && <RulesPage onBackToRooms={() => setActivePage('rooms')} language={settings.language} />}
        {activePage === 'contacts' && <ContactsPage onBackToRooms={() => setActivePage('rooms')} language={settings.language} />}
        {activePage === 'my-profile' && <UserProfilePage role={role} language={settings.language} />}
        {activePage === 'my-bookings' && role === 'teacher' && (
          <BookingDashboard bookings={teacherBookings} language={settings.language} />
        )}
        {activePage === 'booking-management' && role === 'admin' && (
          <BookingDashboard
            adminView
            bookings={bookings}
            onApprove={handleApproveBooking}
            onReject={handleRejectBooking}
            language={settings.language}
          />
        )}
        {activePage === 'room-management' && role === 'admin' && (
          <RoomManagement
            rooms={managedRooms}
            bookings={bookings}
            requests={roomRequests}
            onActivateRoom={handleActivateRoom}
            onRequestChange={handleRequestRoomChange}
            language={settings.language}
          />
        )}

        {['free', 'busy', 'booked'].includes(activeModal) && (
          <StatusPanel
            key={activeModal}
            category={activeModal}
            rooms={currentStatusRooms}
            totalRooms={rooms.length}
            position={statusPanelPosition}
            onClose={() => setActiveModal(null)}
            onBook={openBookingModal}
            language={settings.language}
          />
        )}

        {selectedRoom && (
          <BookingModal
            selectedRoom={selectedRoom}
            selectableRooms={selectableRooms}
            role={role}
            selectedSlotIndex={selectedSlotIndex}
            setSelectedSlotIndex={setSelectedSlotIndex}
            purpose={purpose}
            setPurpose={setPurpose}
            assigneeOrGroup={assigneeOrGroup}
            setAssigneeOrGroup={setAssigneeOrGroup}
            onSubmit={handleSubmitBooking}
            onClose={() => setBookingRoomId(null)}
            onSelectRoom={setBookingRoomId}
            language={settings.language}
          />
        )}

         {activeModal === 'profile' && (
           <ProfileModal
             user={authUser}
             authLoading={authLoading}
             loginError={authError}
             onLogin={handleLogin}
             onRegister={handleRegister}
             onLogout={handleLogout}
             position={profilePosition}
             bookingCounts={bookingCounts}
             onOpenMyProfile={() => openBookingsPage('my-profile')}
             onOpenMyBookings={() => openBookingsPage('my-bookings')}
             onOpenBookingManagement={() => openBookingsPage('booking-management')}
             onOpenRoomManagement={() => openBookingsPage('room-management')}
             onOpenSettings={() => setActiveModal('settings')}
             currentLanguage={settings.language}
             language={settings.language}
             onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'settings' && (
          <SettingsModal
            settings={settings}
            onChange={setSettings}
            onReset={() => setSettings(DEFAULT_SETTINGS)}
            onClose={() => setActiveModal(null)}
          />
        )}
      </main>
    </div>
  );
}

export default App;
