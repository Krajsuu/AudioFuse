ALTER TABLE flag ADD COLUMN created_at timestamp(6) with time zone;

UPDATE flag f
SET created_at = coalesce(r.analyzed_at, r.created_at)
FROM recording r
WHERE r.id = f.recording_id;

UPDATE flag SET created_at = now() WHERE created_at IS NULL;

ALTER TABLE flag ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE flag ALTER COLUMN created_at SET NOT NULL;

CREATE INDEX idx_flag_created_at ON flag (created_at);
