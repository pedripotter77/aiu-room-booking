package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type BookingRequest struct {
	RoomID     int    `json:"room_id"`
	Discipline string `json:"discipline"`
	StartTime  string `json:"start_time"`
	EndTime    string `json:"end_time"`
}

type BookingRecord struct {
	ID              int    `json:"id"`
	RoomID          int    `json:"room_id"`
	UserID          int    `json:"user_id"`
	RoomNumber      string `json:"room_number"`
	UserName        string `json:"user_name"`
	Discipline      string `json:"discipline"`
	Status          string `json:"status"`
	RejectionReason string `json:"rejection_reason"`
	StartTime       string `json:"start_time"`
	EndTime         string `json:"end_time"`
}

func handleBookings(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		listBookings(w, r)
	case http.MethodPost:
		createBooking(w, r)
	default:
		w.Header().Set("Allow", "GET, POST")
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
	}
}

func listBookings(w http.ResponseWriter, r *http.Request) {
	user, authenticated := currentUser(r)
	rows, err := db.QueryContext(r.Context(), `
		SELECT b.id, b.room_id, b.user_id, r.room_number, u.name,
			COALESCE(b.discipline, ''), COALESCE(b.status, 'pending'),
			COALESCE(b.rejection_reason, ''),
			to_char(b.start_time, 'YYYY-MM-DD HH24:MI:SS'),
			to_char(b.end_time, 'YYYY-MM-DD HH24:MI:SS')
		FROM public.bookings b
		JOIN public.rooms r ON r.id = b.room_id
		JOIN public.users u ON u.id = b.user_id
		ORDER BY b.start_time, b.id
	`)
	if err != nil {
		log.Printf("Failed to load bookings: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось загрузить бронирования")
		return
	}
	defer rows.Close()

	bookings := make([]BookingRecord, 0)
	for rows.Next() {
		var booking BookingRecord
		if err := rows.Scan(
			&booking.ID,
			&booking.RoomID,
			&booking.UserID,
			&booking.RoomNumber,
			&booking.UserName,
			&booking.Discipline,
			&booking.Status,
			&booking.RejectionReason,
			&booking.StartTime,
			&booking.EndTime,
		); err != nil {
			log.Printf("Failed to scan booking: %v", err)
			writeAPIError(w, http.StatusInternalServerError, "Не удалось прочитать бронирования")
			return
		}
		if !authenticated || user.Role != "admin" && user.ID != booking.UserID {
			booking.UserID = 0
			booking.UserName = ""
			booking.Discipline = ""
			booking.RejectionReason = ""
		}
		bookings = append(bookings, booking)
	}
	if err := rows.Err(); err != nil {
		log.Printf("Failed while reading bookings: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось прочитать бронирования")
		return
	}
	writeJSON(w, http.StatusOK, bookings)
}

func createBooking(w http.ResponseWriter, r *http.Request) {
	user, ok := requireUser(w, r)
	if !ok {
		return
	}
	if user.Role != "teacher" {
		writeAPIError(w, http.StatusForbidden, "Подавать заявки может только преподаватель")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var request BookingRequest
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		writeAPIError(w, http.StatusBadRequest, "Некорректные данные бронирования")
		return
	}
	if request.RoomID < 1 || strings.TrimSpace(request.Discipline) == "" || len(request.Discipline) > 150 {
		writeAPIError(w, http.StatusBadRequest, "Укажите кабинет и цель бронирования (не более 150 символов)")
		return
	}

	startTime, err := time.Parse("2006-01-02 15:04:05", request.StartTime)
	if err != nil {
		writeAPIError(w, http.StatusBadRequest, "Некорректное время начала")
		return
	}
	endTime, err := time.Parse("2006-01-02 15:04:05", request.EndTime)
	if err != nil || !endTime.After(startTime) {
		writeAPIError(w, http.StatusBadRequest, "Время окончания должно быть позже времени начала")
		return
	}

	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		log.Printf("Failed to begin booking transaction: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось создать заявку")
		return
	}
	defer tx.Rollback()

	var lockAcquired bool
	if err := tx.QueryRowContext(r.Context(),
		`SELECT pg_advisory_xact_lock($1) IS NULL`, int64(request.RoomID),
	).Scan(&lockAcquired); err != nil {
		log.Printf("Failed to lock room for booking: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось проверить доступность кабинета")
		return
	}

	var scheduleJSON []byte
	err = tx.QueryRowContext(r.Context(), `
		SELECT schedule
		FROM public.rooms
		WHERE id = $1
		FOR UPDATE
	`, request.RoomID).Scan(&scheduleJSON)
	if err == sql.ErrNoRows {
		writeAPIError(w, http.StatusNotFound, "Кабинет не найден")
		return
	}
	if err != nil {
		log.Printf("Failed to load schedule for booking: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось проверить расписание кабинета")
		return
	}
	var schedule []RoomScheduleSlot
	if err := json.Unmarshal(scheduleJSON, &schedule); err != nil {
		log.Printf("Failed to decode schedule for room %d: %v", request.RoomID, err)
		writeAPIError(w, http.StatusInternalServerError, "Некорректное расписание кабинета")
		return
	}
	if !hasFreeScheduleSlot(schedule, startTime.Format("15:04"), endTime.Format("15:04")) {
		writeAPIError(w, http.StatusConflict, "Выбранное время отсутствует или недоступно в расписании кабинета")
		return
	}

	var existingID int
	err = tx.QueryRowContext(r.Context(), `
		SELECT id
		FROM bookings
		WHERE room_id = $1
			AND COALESCE(status, 'pending') IN ('pending', 'approved')
			AND start_time < $2
			AND end_time > $3
		LIMIT 1
	`, request.RoomID, endTime, startTime).Scan(&existingID)
	if err == nil {
		writeAPIError(w, http.StatusConflict, "Кабинет уже занят на выбранное время")
		return
	}
	if err != sql.ErrNoRows {
		log.Printf("Failed to check booking overlap: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось проверить доступность кабинета")
		return
	}

	var bookingID int
	err = tx.QueryRowContext(r.Context(), `
		INSERT INTO bookings (room_id, user_id, discipline, status, start_time, end_time)
		VALUES ($1, $2, $3, 'pending', $4, $5)
		RETURNING id
	`, request.RoomID, user.ID, strings.TrimSpace(request.Discipline), startTime, endTime).Scan(&bookingID)
	if err != nil {
		log.Printf("Failed to insert booking: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось сохранить заявку")
		return
	}
	if err := tx.Commit(); err != nil {
		log.Printf("Failed to commit booking: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось сохранить заявку")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"status":     "success",
		"booking_id": bookingID,
	})
}

func hasFreeScheduleSlot(schedule []RoomScheduleSlot, start, end string) bool {
	for _, slot := range schedule {
		if slot.Start == start && slot.End == end && slot.Status == "free" {
			return true
		}
	}
	return false
}

func handleBookingDecision(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPatch {
		w.Header().Set("Allow", http.MethodPatch)
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	user, ok := requireUser(w, r)
	if !ok {
		return
	}
	if user.Role != "admin" {
		writeAPIError(w, http.StatusForbidden, "Решать заявки может только администратор")
		return
	}

	idPart := strings.TrimPrefix(r.URL.Path, "/api/bookings/")
	bookingID, err := strconv.Atoi(idPart)
	if err != nil || bookingID < 1 || strings.Contains(idPart, "/") {
		writeAPIError(w, http.StatusNotFound, "Заявка не найдена")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var request struct {
		Status          string `json:"status"`
		RejectionReason string `json:"rejection_reason"`
	}
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		writeAPIError(w, http.StatusBadRequest, "Некорректные данные решения")
		return
	}
	request.Status = strings.ToLower(strings.TrimSpace(request.Status))
	request.RejectionReason = strings.TrimSpace(request.RejectionReason)
	if request.Status != "approved" && request.Status != "rejected" {
		writeAPIError(w, http.StatusBadRequest, "Решение должно быть approved или rejected")
		return
	}
	if request.Status == "rejected" && request.RejectionReason == "" {
		writeAPIError(w, http.StatusBadRequest, "Укажите причину отказа")
		return
	}
	if len(request.RejectionReason) > 1000 {
		writeAPIError(w, http.StatusBadRequest, "Причина отказа не должна превышать 1000 символов")
		return
	}

	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		log.Printf("Failed to begin decision transaction: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось сохранить решение")
		return
	}
	defer tx.Rollback()

	var roomID int
	var startTime, endTime time.Time
	var currentStatus string
	err = tx.QueryRowContext(r.Context(), `
		SELECT room_id, start_time, end_time, COALESCE(status, 'pending')
		FROM bookings
		WHERE id = $1
		FOR UPDATE
	`, bookingID).Scan(&roomID, &startTime, &endTime, &currentStatus)
	if err == sql.ErrNoRows {
		writeAPIError(w, http.StatusNotFound, "Заявка не найдена")
		return
	}
	if err != nil {
		log.Printf("Failed to read booking for decision: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось прочитать заявку")
		return
	}
	if currentStatus != "pending" {
		writeAPIError(w, http.StatusConflict, "Заявка уже рассмотрена")
		return
	}

	var lockAcquired bool
	if err := tx.QueryRowContext(r.Context(),
		`SELECT pg_advisory_xact_lock($1) IS NULL`, int64(roomID),
	).Scan(&lockAcquired); err != nil {
		log.Printf("Failed to lock room for decision: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось проверить доступность кабинета")
		return
	}

	if request.Status == "approved" {
		var conflictingID int
		err = tx.QueryRowContext(r.Context(), `
			SELECT id
			FROM bookings
			WHERE room_id = $1
				AND id <> $2
				AND COALESCE(status, 'pending') = 'approved'
				AND start_time < $3
				AND end_time > $4
			LIMIT 1
		`, roomID, bookingID, endTime, startTime).Scan(&conflictingID)
		if err == nil {
			writeAPIError(w, http.StatusConflict, "На это время уже одобрено другое бронирование")
			return
		}
		if err != sql.ErrNoRows {
			log.Printf("Failed to check approval overlap: %v", err)
			writeAPIError(w, http.StatusInternalServerError, "Не удалось проверить доступность кабинета")
			return
		}
	}

	_, err = tx.ExecContext(r.Context(), `
		UPDATE bookings
		SET status = $1, rejection_reason = $2
		WHERE id = $3 AND COALESCE(status, 'pending') = 'pending'
	`, request.Status, request.RejectionReason, bookingID)
	if err != nil {
		log.Printf("Failed to update booking decision: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось сохранить решение")
		return
	}
	if err := tx.Commit(); err != nil {
		log.Printf("Failed to commit booking decision: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось сохранить решение")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":               bookingID,
		"status":           request.Status,
		"rejection_reason": request.RejectionReason,
	})
}
