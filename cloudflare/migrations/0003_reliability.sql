CREATE TABLE saves (
  workspace TEXT NOT NULL,
  actor TEXT NOT NULL,
  request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  PRIMARY KEY (workspace, actor, request_id)
);

CREATE TABLE photo_cleanup (
  key TEXT PRIMARY KEY NOT NULL,
  due INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX cleanup_due ON photo_cleanup(due);
INSERT INTO photo_cleanup(key,due) SELECT substr(key,7),0 FROM records WHERE key GLOB 'purge:*';
DELETE FROM records WHERE key GLOB 'purge:*';

CREATE INDEX photo_before ON records(json_extract(body,'$.photos[0]')) WHERE json_extract(body,'$.kind')='report';
CREATE INDEX photo_after ON records(json_extract(body,'$.photos[1]')) WHERE json_extract(body,'$.kind')='report';
CREATE INDEX job_tech ON records(json_extract(body,'$.technician')) WHERE json_extract(body,'$.kind')='job';
CREATE INDEX job_supervisor ON records(json_extract(body,'$.supervisor')) WHERE json_extract(body,'$.kind')='job';
CREATE INDEX record_job ON records(json_extract(body,'$.job'));
CREATE INDEX record_kind ON records(json_extract(body,'$.kind'));
