package main

import "testing"

func TestHasFreeScheduleSlot(t *testing.T) {
	schedule := []RoomScheduleSlot{
		{Start: "08:00", End: "08:50", Status: "busy"},
		{Start: "10:55", End: "11:45", Status: "free"},
	}

	tests := []struct {
		name  string
		start string
		end   string
		want  bool
	}{
		{name: "free exact slot", start: "10:55", end: "11:45", want: true},
		{name: "busy exact slot", start: "08:00", end: "08:50", want: false},
		{name: "partial overlap", start: "10:55", end: "11:40", want: false},
		{name: "unknown slot", start: "12:45", end: "13:35", want: false},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := hasFreeScheduleSlot(schedule, test.start, test.end); got != test.want {
				t.Errorf("hasFreeScheduleSlot(%q, %q) = %t, want %t", test.start, test.end, got, test.want)
			}
		})
	}
}
