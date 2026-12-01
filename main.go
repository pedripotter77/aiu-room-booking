package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/joho/godotenv"
)

var db *sql.DB

type Message struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

type Room struct {
	ID         int     `json:"id"`
	FloorID    *int    `json:"floor_id"`
	RoomNumber string  `json:"room_number"`
	RoomType   *string `json:"room_type"`
	Capacity   *int    `json:"capacity"`
	Equipment  *string `json:"equipment"`
	Status     *string `json:"status"`
}

type BookingRequest struct {
	RoomID     int    `json:"room_id"`
	UserID     int    `json:"user_id"`
	Discipline string `json:"discipline"`
	StartTime  string `json:"start_time"`
	EndTime    string `json:"end_time"`
}

type BookingRecord struct {
	ID         int    `json:"id"`
	RoomID     int    `json:"room_id"`
	UserID     int    `json:"user_id"`
	RoomNumber string `json:"room_number"`
	UserName   string `json:"user_name"`
	Discipline string `json:"discipline"`
	Status     string `json:"status"`
	StartTime  string `json:"start_time"`
	EndTime    string `json:"end_time"`
}

func main() {
	err := godotenv.Load()
	if err != nil {
		log.Fatal("Error loading .env file")
	}
	connStr := fmt.Sprintf(
		"postgres://%s:%s@%s:%s/%s?sslmode=disable",
		os.Getenv("DB_USER"),
		os.Getenv("DB_PASSWORD"),
		os.Getenv("DB_HOST"),
		os.Getenv("DB_PORT"),
		os.Getenv("DB_NAME"),
	)

	db, err = sql.Open("pgx", connStr)
	if err != nil {
		log.Fatal("Error connecting to the database: %v", err)
	}
	defer db.Close()

	if err = db.Ping(); err != nil {
		log.Fatal("Error pinging the database: %v", err)
	}
	fmt.Println("Successfully connected to the database!")

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}

		w.Header().Set("Content-Type", "application/json")

		response := Message{
			Status:  "success",
			Message: "Бэкенд успешно подключен к базе данных через .env!",
		}

		json.NewEncoder(w).Encode(response)
	})

	http.HandleFunc("/api/rooms", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		rows, err := db.Query("SELECT id, floor_id, room_number, room_type, capacity, equipment, status FROM rooms")
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var rooms []Room

		for rows.Next() {
			var r Room
			err := rows.Scan(&r.ID, &r.FloorID, &r.RoomNumber, &r.RoomType, &r.Capacity, &r.Equipment, &r.Status)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			rooms = append(rooms, r)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(rooms)
	})

	http.HandleFunc("/api/bookings", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			rows, err := db.Query(`
				SELECT b.id, b.room_id, b.user_id, r.room_number, u.name,
					COALESCE(b.discipline, ''), COALESCE(b.status, 'pending'),
					to_char(b.start_time, 'YYYY-MM-DD HH24:MI:SS'),
					to_char(b.end_time, 'YYYY-MM-DD HH24:MI:SS')
				FROM public.bookings b
				JOIN public.rooms r ON r.id = b.room_id
				JOIN public.users u ON u.id = b.user_id
				ORDER BY b.start_time, b.id
			`)
			if err != nil {
				http.Error(w, "Failed to load bookings: "+err.Error(), http.StatusInternalServerError)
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
					&booking.StartTime,
					&booking.EndTime,
				); err != nil {
					http.Error(w, "Failed to read bookings: "+err.Error(), http.StatusInternalServerError)
					return
				}
				bookings = append(bookings, booking)
			}
			if err := rows.Err(); err != nil {
				http.Error(w, "Failed while reading bookings: "+err.Error(), http.StatusInternalServerError)
				return
			}

			w.Header().Set("Content-Type", "application/json")
			if err := json.NewEncoder(w).Encode(bookings); err != nil {
				log.Printf("Failed to encode bookings response: %v", err)
			}
			return
		}

		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req BookingRequest

		err := json.NewDecoder(r.Body).Decode(&req)
		if err != nil {
			http.Error(w, "Invalid input data: "+err.Error(), http.StatusBadRequest)
			return
		}

		startTime, err1 := time.Parse("2006-01-02 15:04:05", req.StartTime)
		endTime, err2 := time.Parse("2006-01-02 15:04:05", req.EndTime)
		if err1 != nil || err2 != nil {
			http.Error(w, "Invalid date format. Use YYYY-MM-DD HH:MM:SS", http.StatusBadRequest)
			return
		}

		if !endTime.After(startTime) {
			http.Error(w, "End time must be after start time", http.StatusBadRequest)
			return
		}

		var existingID int
		checkQuery := `SELECT id FROM bookings WHERE room_id = $1 AND COALESCE(status, 'pending') IN ('pending', 'approved') AND start_time < $2 AND end_time > $3 LIMIT 1;`

		err = db.QueryRow(checkQuery, req.RoomID, endTime, startTime).Scan(&existingID)
		if err == nil {
			http.Error(w, "Room is already booked for the selected time period", http.StatusConflict)
			return
		} else if err != sql.ErrNoRows {
			http.Error(w, "Database error: "+err.Error(), http.StatusInternalServerError)
			return
		}

		insertQuery := `INSERT INTO bookings (room_id, user_id, discipline, start_time, end_time) VALUES ($1, $2, $3, $4, $5) RETURNING id;`

		var bookingID int
		err = db.QueryRow(insertQuery, req.RoomID, req.UserID, req.Discipline, startTime, endTime).Scan(&bookingID)
		if err != nil {
			http.Error(w, "Failed to save booking: "+err.Error(), http.StatusInternalServerError)
			return
		}

		log.Printf("Новая бронь: RoomID=%d, UserID=%d, Discipline=%s, From=%s, To=%s",
			req.RoomID, req.UserID, req.Discipline, req.StartTime, req.EndTime,
		)

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":     "success",
			"message":    "Бронь успешно создана!",
			"booking_id": bookingID,
		})
	})

	fmt.Println("Server is running on http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
