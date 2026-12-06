-- READ-ONLY: detect standard Supabase migration history and list it when present.
select to_regclass('supabase_migrations.schema_migrations') as migration_history_table;

-- Run the SELECT below only if migration_history_table is not null.
select version, name
from supabase_migrations.schema_migrations
order by version;
