-- A round's optional deadline. The service's clock closes the round when it
-- is reached: state stays 'open' and reads treat it as closed at closes_at,
-- so no job has to run. Closing, extending and reopening keep every record.
ALTER TABLE rounds ADD COLUMN closes_at TEXT;
ALTER TABLE rounds ADD COLUMN reopened_at TEXT;
