package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestPasswordHashVerification(t *testing.T) {
	password := "local-demo-password-2026"
	encodedHash, err := hashPassword(password)
	if err != nil {
		t.Fatalf("hashPassword() error = %v", err)
	}
	if encodedHash == password {
		t.Fatal("password hash must not contain the plaintext password")
	}
	if !verifyPassword(password, encodedHash) {
		t.Fatal("verifyPassword() rejected the correct password")
	}
	if verifyPassword("different-password", encodedHash) {
		t.Fatal("verifyPassword() accepted an incorrect password")
	}
}

func TestNormalizeRole(t *testing.T) {
	for input, expected := range map[string]string{
		"Teacher": "teacher",
		"ADMIN":   "admin",
		"Student": "student",
	} {
		role, ok := normalizeRole(input)
		if !ok || role != expected {
			t.Errorf("normalizeRole(%q) = %q, %t; want %q, true", input, role, ok, expected)
		}
	}
	if _, ok := normalizeRole("visitor"); ok {
		t.Fatal("normalizeRole() accepted an unsupported role")
	}
}

func TestBookingDecisionRequiresAdmin(t *testing.T) {
	cookie := addTestSession(t, AuthenticatedUser{ID: 2, Role: "teacher"})
	request := httptest.NewRequest(http.MethodPatch, "/api/bookings/1", nil)
	request.AddCookie(cookie)
	response := httptest.NewRecorder()

	handleBookingDecision(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("handleBookingDecision() status = %d, want %d", response.Code, http.StatusForbidden)
	}
}

func TestCreateBookingRequiresTeacherSession(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/api/bookings", nil)
	response := httptest.NewRecorder()

	createBooking(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("createBooking() without a session status = %d, want %d", response.Code, http.StatusUnauthorized)
	}

	cookie := addTestSession(t, AuthenticatedUser{ID: 3, Role: "admin"})
	request = httptest.NewRequest(http.MethodPost, "/api/bookings", nil)
	request.AddCookie(cookie)
	response = httptest.NewRecorder()

	createBooking(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("createBooking() as admin status = %d, want %d", response.Code, http.StatusForbidden)
	}
}

func addTestSession(t *testing.T, user AuthenticatedUser) *http.Cookie {
	t.Helper()
	token := "auth-handler-test-session"
	authSessions.Lock()
	authSessions.values[token] = authSession{user: user, expiresAt: time.Now().Add(time.Minute)}
	authSessions.Unlock()
	t.Cleanup(func() {
		authSessions.Lock()
		delete(authSessions.values, token)
		authSessions.Unlock()
	})
	return &http.Cookie{Name: sessionCookieName, Value: token}
}
