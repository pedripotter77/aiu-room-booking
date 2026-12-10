package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/term"
)

const (
	passwordIterations = 310000
	sessionCookieName  = "aiu_room_session"
	sessionDuration    = 8 * time.Hour
)

type AuthenticatedUser struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

type authSession struct {
	user      AuthenticatedUser
	expiresAt time.Time
}

var authSessions = struct {
	sync.Mutex
	values map[string]authSession
}{values: make(map[string]authSession)}

func normalizeRole(role string) (string, bool) {
	switch {
	case strings.EqualFold(role, "teacher"):
		return "teacher", true
	case strings.EqualFold(role, "admin"):
		return "admin", true
	case strings.EqualFold(role, "student"):
		return "student", true
	default:
		return "", false
	}
}

func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("generate password salt: %w", err)
	}

	key, err := pbkdf2.Key(sha256.New, password, salt, passwordIterations, 32)
	if err != nil {
		return "", fmt.Errorf("derive password hash: %w", err)
	}

	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s",
		passwordIterations,
		hex.EncodeToString(salt),
		hex.EncodeToString(key),
	), nil
}

func verifyPassword(password, encodedHash string) bool {
	parts := strings.Split(encodedHash, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2-sha256" {
		return false
	}

	iterations, err := strconv.Atoi(parts[1])
	if err != nil || iterations < 100000 || iterations > 1000000 {
		return false
	}
	salt, err := hex.DecodeString(parts[2])
	if err != nil || len(salt) < 16 {
		return false
	}
	expected, err := hex.DecodeString(parts[3])
	if err != nil || len(expected) != 32 {
		return false
	}

	actual, err := pbkdf2.Key(sha256.New, password, salt, iterations, len(expected))
	if err != nil {
		return false
	}
	return subtle.ConstantTimeCompare(actual, expected) == 1
}

func currentUser(r *http.Request) (AuthenticatedUser, bool) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil {
		return AuthenticatedUser{}, false
	}

	authSessions.Lock()
	defer authSessions.Unlock()
	session, exists := authSessions.values[cookie.Value]
	if !exists {
		return AuthenticatedUser{}, false
	}
	if time.Now().After(session.expiresAt) {
		delete(authSessions.values, cookie.Value)
		return AuthenticatedUser{}, false
	}
	return session.user, true
}

func setSessionCookie(w http.ResponseWriter, r *http.Request, user AuthenticatedUser) error {
	token := make([]byte, 32)
	if _, err := rand.Read(token); err != nil {
		return fmt.Errorf("generate session token: %w", err)
	}
	tokenString := hex.EncodeToString(token)

	authSessions.Lock()
	now := time.Now()
	for key, session := range authSessions.values {
		if now.After(session.expiresAt) {
			delete(authSessions.values, key)
		}
	}
	authSessions.values[tokenString] = authSession{
		user:      user,
		expiresAt: now.Add(sessionDuration),
	}
	authSessions.Unlock()

	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    tokenString,
		Path:     "/",
		HttpOnly: true,
		Secure:   r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https",
		SameSite: http.SameSiteStrictMode,
		MaxAge:   int(sessionDuration.Seconds()),
	})
	return nil
}

func clearSession(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookieName); err == nil {
		authSessions.Lock()
		delete(authSessions.values, cookie.Value)
		authSessions.Unlock()
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https",
		SameSite: http.SameSiteStrictMode,
		MaxAge:   -1,
	})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Printf("Failed to encode JSON response: %v", err)
	}
}

func writeAPIError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func normalizeUsername(username string) (string, bool) {
	username = strings.ToLower(strings.TrimSpace(username))
	if len(username) < 3 || len(username) > 32 {
		return "", false
	}
	for _, character := range username {
		isLetter := character >= 'a' && character <= 'z'
		isDigit := character >= '0' && character <= '9'
		if !isLetter && !isDigit && character != '.' && character != '_' && character != '-' {
			return "", false
		}
	}
	return username, true
}

func validateRegistration(name, password string) (string, bool) {
	name = strings.TrimSpace(name)
	passwordLength := utf8.RuneCountInString(password)
	if name == "" || utf8.RuneCountInString(name) > 100 ||
		passwordLength < 12 || passwordLength > 128 {
		return "", false
	}
	return name, true
}

func handleRegister(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var request struct {
		Name     string `json:"name"`
		Username string `json:"username"`
		Password string `json:"password"`
	}
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		writeAPIError(w, http.StatusBadRequest, "Некорректные данные для регистрации")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		writeAPIError(w, http.StatusBadRequest, "Некорректные данные для регистрации")
		return
	}

	username, validUsername := normalizeUsername(request.Username)
	name, validRegistration := validateRegistration(request.Name, request.Password)
	if !validUsername || !validRegistration {
		writeAPIError(w, http.StatusBadRequest, "Проверьте имя, логин и пароль (пароль — от 12 до 128 символов)")
		return
	}

	passwordHash, err := hashPassword(request.Password)
	if err != nil {
		log.Printf("Failed to hash registration password: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось создать аккаунт")
		return
	}
	var user AuthenticatedUser
	err = db.QueryRowContext(r.Context(), `
		INSERT INTO users (name, role, username, password_hash)
		VALUES ($1, 'student', $2, $3)
		ON CONFLICT (username) WHERE username IS NOT NULL DO NOTHING
		RETURNING id, name, username, role
	`, name, username, passwordHash).Scan(&user.ID, &user.Name, &user.Username, &user.Role)
	if err != nil {
		if err == sql.ErrNoRows {
			writeAPIError(w, http.StatusConflict, "Этот логин уже занят")
			return
		}
		log.Printf("Failed to create registration account: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось создать аккаунт")
		return
	}
	normalizedRole, allowed := normalizeRole(user.Role)
	if !allowed || normalizedRole != "student" {
		log.Printf("Newly registered account %d has unexpected role %q", user.ID, user.Role)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось создать сессию")
		return
	}
	user.Role = normalizedRole
	if err := setSessionCookie(w, r, user); err != nil {
		log.Printf("Failed to create registration session: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Аккаунт создан, но не удалось войти")
		return
	}
	writeJSON(w, http.StatusCreated, user)
}

func requireUser(w http.ResponseWriter, r *http.Request) (AuthenticatedUser, bool) {
	user, ok := currentUser(r)
	if !ok {
		writeAPIError(w, http.StatusUnauthorized, "Войдите в систему")
		return AuthenticatedUser{}, false
	}
	return user, true
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var request struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		writeAPIError(w, http.StatusBadRequest, "Некорректные данные для входа")
		return
	}
	request.Username = strings.TrimSpace(request.Username)
	if request.Username == "" || request.Password == "" {
		writeAPIError(w, http.StatusBadRequest, "Введите логин и пароль")
		return
	}

	var user AuthenticatedUser
	var role string
	var passwordHash sql.NullString
	err := db.QueryRow(`
		SELECT id, name, username, role, password_hash
		FROM users
		WHERE username = $1
	`, request.Username).Scan(&user.ID, &user.Name, &user.Username, &role, &passwordHash)
	if err != nil {
		if err != sql.ErrNoRows {
			log.Printf("Failed to read login account: %v", err)
			writeAPIError(w, http.StatusInternalServerError, "Не удалось выполнить вход")
			return
		}
		writeAPIError(w, http.StatusUnauthorized, "Неверный логин или пароль")
		return
	}

	normalizedRole, allowed := normalizeRole(role)
	if !allowed || !passwordHash.Valid || !verifyPassword(request.Password, passwordHash.String) {
		writeAPIError(w, http.StatusUnauthorized, "Неверный логин или пароль")
		return
	}
	user.Role = normalizedRole
	if err := setSessionCookie(w, r, user); err != nil {
		log.Printf("Failed to create login session: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "Не удалось создать сессию")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func handleCurrentUser(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	user, ok := currentUser(r)
	if !ok {
		writeAPIError(w, http.StatusUnauthorized, "Сессия не найдена")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func handleLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeAPIError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	clearSession(w, r)
	writeJSON(w, http.StatusOK, map[string]string{"status": "signed_out"})
}

func runAccountCommand(args []string) error {
	var username, name, role string
	switch args[0] {
	case "create-user":
		if len(args) != 4 {
			return fmt.Errorf("использование: go run . create-user <логин> <имя> <teacher|student|admin>")
		}
		username, name, role = args[1], args[2], args[3]
	case "set-password":
		if len(args) != 3 {
			return fmt.Errorf("использование: go run . set-password <id-пользователя> <логин>")
		}
		userID, err := strconv.Atoi(args[1])
		if err != nil || userID < 1 {
			return fmt.Errorf("ID пользователя должен быть положительным числом")
		}
		username = args[2]
		return setExistingUserPassword(userID, username)
	default:
		return fmt.Errorf("неизвестная команда %q", args[0])
	}

	normalizedRole, ok := normalizeRole(role)
	if !ok {
		return fmt.Errorf("роль должна быть teacher, student или admin")
	}
	if strings.TrimSpace(username) == "" || strings.TrimSpace(name) == "" {
		return fmt.Errorf("логин и имя не должны быть пустыми")
	}
	password, err := readNewPassword()
	if err != nil {
		return err
	}
	passwordHash, err := hashPassword(password)
	if err != nil {
		return err
	}
	_, err = db.Exec(`
		INSERT INTO users (name, role, username, password_hash)
		VALUES ($1, $2, $3, $4)
	`, strings.TrimSpace(name), normalizedRole, strings.TrimSpace(username), passwordHash)
	if err != nil {
		return fmt.Errorf("создать пользователя: %w", err)
	}
	fmt.Println("Пользователь создан. Пароль хранится в базе в виде хеша.")
	return nil
}

func setExistingUserPassword(userID int, username string) error {
	if strings.TrimSpace(username) == "" {
		return fmt.Errorf("логин не должен быть пустым")
	}
	password, err := readNewPassword()
	if err != nil {
		return err
	}
	passwordHash, err := hashPassword(password)
	if err != nil {
		return err
	}
	result, err := db.Exec(`
		UPDATE users
		SET username = $1, password_hash = $2
		WHERE id = $3
	`, strings.TrimSpace(username), passwordHash, userID)
	if err != nil {
		return fmt.Errorf("обновить пользователя: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("проверить обновление пользователя: %w", err)
	}
	if affected != 1 {
		return fmt.Errorf("пользователь с ID %d не найден", userID)
	}
	fmt.Println("Пароль пользователя обновлён.")
	return nil
}

func readNewPassword() (string, error) {
	fmt.Print("Новый пароль (минимум 12 символов): ")
	passwordBytes, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Println()
	if err != nil {
		return "", fmt.Errorf("прочитать пароль: %w", err)
	}
	password := string(passwordBytes)
	if len(password) < 12 {
		return "", fmt.Errorf("пароль должен содержать не менее 12 символов")
	}

	fmt.Print("Повторите пароль: ")
	confirmationBytes, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Println()
	if err != nil {
		return "", fmt.Errorf("прочитать подтверждение пароля: %w", err)
	}
	if subtle.ConstantTimeCompare(passwordBytes, confirmationBytes) != 1 {
		return "", fmt.Errorf("пароли не совпадают")
	}
	return password, nil
}
