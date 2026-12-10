package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/joho/godotenv"
)

var db *sql.DB

type Message struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

type Room struct {
	ID         int                `json:"id"`
	FloorID    *int               `json:"floor_id"`
	RoomNumber string             `json:"room_number"`
	RoomType   *string            `json:"room_type"`
	Capacity   *int               `json:"capacity"`
	Equipment  *string            `json:"equipment"`
	Status     *string            `json:"status"`
	Schedule   []RoomScheduleSlot `json:"schedule"`
}

type RoomScheduleSlot struct {
	Slot   string `json:"slot"`
	Start  string `json:"start"`
	End    string `json:"end"`
	Status string `json:"status"`
	Note   string `json:"note"`
}

func main() {
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		log.Fatal("Error loading .env file")
	}

	connStr, err := databaseConnectionString()
	if err != nil {
		log.Fatal(err)
	}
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
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
			return
		}

		rows, err := db.QueryContext(r.Context(), `
			SELECT id, floor_id, room_number, room_type, capacity, equipment, status, schedule
			FROM public.rooms
			ORDER BY room_number
		`)
		if err != nil {
			log.Printf("Failed to load rooms: %v", err)
			writeAPIError(w, http.StatusInternalServerError, "Не удалось загрузить кабинеты")
			return
		}
		defer rows.Close()

		rooms := make([]Room, 0)

		for rows.Next() {
			var room Room
			var schedule []byte
			err := rows.Scan(
				&room.ID,
				&room.FloorID,
				&room.RoomNumber,
				&room.RoomType,
				&room.Capacity,
				&room.Equipment,
				&room.Status,
				&schedule,
			)
			if err != nil {
				log.Printf("Failed to scan room: %v", err)
				writeAPIError(w, http.StatusInternalServerError, "Не удалось прочитать кабинет")
				return
			}
			if err := json.Unmarshal(schedule, &room.Schedule); err != nil {
				log.Printf("Failed to decode schedule for room %s: %v", room.RoomNumber, err)
				writeAPIError(w, http.StatusInternalServerError, "Некорректное расписание кабинета")
				return
			}
			rooms = append(rooms, room)
		}
		if err := rows.Err(); err != nil {
			log.Printf("Failed while reading rooms: %v", err)
			writeAPIError(w, http.StatusInternalServerError, "Не удалось прочитать список кабинетов")
			return
		}

		writeJSON(w, http.StatusOK, rooms)
	})

	http.HandleFunc("/api/auth/login", handleLogin)
	http.HandleFunc("/api/auth/register", handleRegister)
	http.HandleFunc("/api/auth/me", handleCurrentUser)
	http.HandleFunc("/api/auth/logout", handleLogout)
	http.HandleFunc("/api/bookings", handleBookings)
	http.HandleFunc("/api/bookings/", handleBookingDecision)

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}
	if _, err := strconv.Atoi(port); err != nil {
		log.Fatalf("Invalid PORT value %q", port)
	}
	fmt.Printf("Server is running on port %s\n", port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}

func databaseConnectionString() (string, error) {
	if connectionString := strings.TrimSpace(os.Getenv("DATABASE_URL")); connectionString != "" {
		parsed, err := url.Parse(connectionString)
		if err != nil || parsed.Scheme != "postgres" && parsed.Scheme != "postgresql" || parsed.Hostname() == "" {
			return "", fmt.Errorf("DATABASE_URL must be a valid PostgreSQL connection URL")
		}

		host := parsed.Hostname()
		isLocalhost := host == "localhost"
		if ip := net.ParseIP(host); ip != nil {
			isLocalhost = ip.IsLoopback()
		}
		if !isLocalhost {
			query := parsed.Query()
			if query.Get("sslmode") == "" || query.Get("sslmode") == "disable" {
				query.Set("sslmode", "require")
				parsed.RawQuery = query.Encode()
			}
		}
		return parsed.String(), nil
	}

	user := os.Getenv("DB_USER")
	password := os.Getenv("DB_PASSWORD")
	host := os.Getenv("DB_HOST")
	port := os.Getenv("DB_PORT")
	database := os.Getenv("DB_NAME")
	if user == "" || password == "" || host == "" || port == "" || database == "" {
		return "", fmt.Errorf("set DATABASE_URL or all of DB_USER, DB_PASSWORD, DB_HOST, DB_PORT and DB_NAME")
	}

	connectionURL := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(user, password),
		Host:   net.JoinHostPort(host, port),
		Path:   database,
	}
	query := url.Values{}
	query.Set("sslmode", "disable")
	connectionURL.RawQuery = query.Encode()
	return connectionURL.String(), nil
}
