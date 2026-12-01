-- GET /files scopes by account and pages by (created_at DESC, id DESC).
create index file_objects_account_cursor
  on files.file_objects (account_id, created_at desc, id desc);
