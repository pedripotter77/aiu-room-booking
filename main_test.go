package main

import (
	"net/url"
	"testing"
)

func TestDatabaseConnectionStringEnforcesTLSForRemoteURLs(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://user:pass@ep.example.neon.tech/booking?sslmode=disable")
	connectionString, err := databaseConnectionString()
	if err != nil {
		t.Fatalf("databaseConnectionString() error = %v", err)
	}

	parsed, err := url.Parse(connectionString)
	if err != nil {
		t.Fatalf("url.Parse() error = %v", err)
	}
	if got := parsed.Query().Get("sslmode"); got != "require" {
		t.Errorf("sslmode = %q, want require", got)
	}
}

func TestDatabaseConnectionStringKeepsLocalDatabaseSettings(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://user:pass@localhost:5432/booking?sslmode=disable")
	connectionString, err := databaseConnectionString()
	if err != nil {
		t.Fatalf("databaseConnectionString() error = %v", err)
	}

	parsed, err := url.Parse(connectionString)
	if err != nil {
		t.Fatalf("url.Parse() error = %v", err)
	}
	if got := parsed.Query().Get("sslmode"); got != "disable" {
		t.Errorf("sslmode = %q, want disable for local database", got)
	}
}
