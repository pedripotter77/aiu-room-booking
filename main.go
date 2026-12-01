package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"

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
		log.Fatalf("Error connecting to the database: %v", err)
	}
	defer db.Close()

	if err = db.Ping(); err != nil {
		log.Fatalf("Error pinging the database: %v", err)
	}
	fmt.Println("Successfully connected to the database!")

	if len(os.Args) > 1 {
		if err := runAccountCommand(os.Args[1:]); err != nil {
			log.Fatal(err)
		}
		return
	}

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

	http.HandleFunc("/api/auth/login", handleLogin)
	http.HandleFunc("/api/auth/me", handleCurrentUser)
	http.HandleFunc("/api/auth/logout", handleLogout)
	http.HandleFunc("/api/bookings", handleBookings)
	http.HandleFunc("/api/bookings/", handleBookingDecision)

	fmt.Println("Server is running on http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
