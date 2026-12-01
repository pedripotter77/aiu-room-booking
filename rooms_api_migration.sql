BEGIN;

ALTER TABLE public.rooms
    ADD COLUMN IF NOT EXISTS schedule JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS rooms_room_number_unique
    ON public.rooms (room_number);

INSERT INTO public.floors (floor_number)
VALUES (3), (4), (5), (7), (8), (9), (11)
ON CONFLICT (floor_number) DO NOTHING;

WITH room_seed (room_number, room_type, capacity) AS (
    VALUES
        ('404',  'Обычный класс',       32),
        ('706',  'Лекционный класс',    60),
        ('302',  'Компьютерный класс',  25),
        ('501',  'Обычный класс',       30),
        ('707',  'Обычный класс',       30),
        ('1104', 'Компьютерный класс',  25),
        ('909',  'Компьютерный класс',  25),
        ('1102', 'Лекционный класс',    50),
        ('1106', 'Лекционный класс',    50),
        ('1105', 'Обычный класс',       30),
        ('506',  'Компьютерный класс',  25),
        ('902',  'Обычный класс',       28),
        ('1103', 'Компьютерный класс',  25),
        ('1107', 'Обычный класс',       30),
        ('809',  'Обычный класс',       30),
        ('306',  'Лекционный класс',    50)
),
schedule_data (schedule) AS (
    -- Demo schedule copied from room 404; replace with verified campus timetables before real use.
    VALUES (
        '[
          {"slot":"1 пара (08:00 – 08:50)","start":"08:00","end":"08:50","status":"busy","note":"Занято (Высшая математика)"},
          {"slot":"2 пара (08:55 – 09:45)","start":"08:55","end":"09:45","status":"busy","note":"Занято (Информатика)"},
          {"slot":"3 пара (09:50 – 10:40)","start":"09:50","end":"10:40","status":"busy","note":"Занято"},
          {"slot":"4 пара (10:55 – 11:45)","start":"10:55","end":"11:45","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"5 пара (11:50 – 12:40)","start":"11:50","end":"12:40","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"6 пара (12:45 – 13:35)","start":"12:45","end":"13:35","status":"busy","note":"Занято"},
          {"slot":"7 пара (13:50 – 14:40)","start":"13:50","end":"14:40","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"8 пара (14:45 – 15:35)","start":"14:45","end":"15:35","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"9 пара (15:40 – 16:30)","start":"15:40","end":"16:30","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"10 пара (16:35 – 17:25)","start":"16:35","end":"17:25","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"11 пара (17:30 – 18:20)","start":"17:30","end":"18:20","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"12 пара (18:25 – 19:15)","start":"18:25","end":"19:15","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"},
          {"slot":"13 пара (19:30 – 20:20)","start":"19:30","end":"20:20","status":"free","note":"СВОБОДНО (ДОСТУПНО К ЗАКРЕПЛЕНИЮ)"}
        ]'::jsonb
    )
)
INSERT INTO public.rooms (floor_id, room_number, room_type, capacity, equipment, status, schedule)
SELECT
    floors.id,
    room_seed.room_number,
    room_seed.room_type,
    room_seed.capacity,
    NULL,
    'free',
    schedule_data.schedule
FROM room_seed
JOIN public.floors AS floors
    ON floors.floor_number = left(room_seed.room_number, length(room_seed.room_number) - 2)::integer
CROSS JOIN schedule_data
ON CONFLICT (room_number) DO UPDATE
SET floor_id = EXCLUDED.floor_id,
    room_type = EXCLUDED.room_type,
    capacity = EXCLUDED.capacity,
    equipment = EXCLUDED.equipment,
    schedule = EXCLUDED.schedule;

COMMIT;
